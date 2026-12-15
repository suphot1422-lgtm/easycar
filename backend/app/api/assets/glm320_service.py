"""
GLM320C Business Logic Service (605 Asset Write-Off / Damage Voucher)
Replicates AS/400 GLM320 (RTN001-006, UPDIT2, UP1AS2, UPDGT1, RETIT2, RETFAS, CALAS2).
"""
from typing import Any, Dict, List, Optional
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.api.assets.assets_common import (
    RCD_WRITE_OFF,
    format_as400_date,
    parse_date_to_as400,
    load_branch_names,
    load_company_names,
)
from app.api.assets.glm190_service import sub_one_day_yymmdd
from app.api.assets.asset_voucher_common import (
    _d2,
    branch_code_from_abbr,
    parse_asset_barcode,
    check_asset_lock_date,
    validate_period_matches_date,
    peek_monthly_doc_no,
    allocate_monthly_doc_no,
    simulate_accumulated_depreciation,
    truncate_old_asset_bikas1,
    rebuild_asset_bikas1_schedule,
    lookup_account_name,
    write_gl_voucher_lines,
    delete_gl_voucher_lines,
    load_gl_voucher_lines,
)
from app.api.assets.glm310_service import _fetch_source_asset_snapshot


def list_glm320_vouchers(
    db: Session,
    company_code: str = "99",
    branch_code: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    search: Optional[str] = None,
    page: int = 1,
    limit: int = 10,
) -> Dict[str, Any]:
    where = ['t."CMPIT2" = :cmp', 'TRIM(t."DCDIT2") = :dcd', 'MOD(CAST(t."SEQIT2" AS INTEGER), 10) = 0']
    params: Dict[str, Any] = {"cmp": company_code, "dcd": RCD_WRITE_OFF}
    if branch_code:
        where.append('t."BRNIT2" = :brn')
        params["brn"] = branch_code
    if date_from:
        where.append('t."IDTIT2" >= :df')
        params["df"] = parse_date_to_as400(date_from)
    if date_to:
        where.append('t."IDTIT2" <= :dt')
        params["dt"] = parse_date_to_as400(date_to)
    if search and search.strip():
        params["s"] = f"%{search.strip().lower()}%"
        where.append('(CAST(t."DNOIT2" AS TEXT) LIKE :s OR LOWER(t."DESIT2") LIKE :s OR LOWER(t."ITNIT2") LIKE :s)')

    where_sql = " AND ".join(where)
    grouped_sql = f"""
        SELECT t."CMPIT2" AS cmp, t."BRNIT2" AS brn, t."DNOIT2" AS dno,
               MAX(t."IDTIT2") AS doc_date, MAX(TRIM(t."DESIT2")) AS description,
               COUNT(*) AS line_count, COALESCE(SUM(t."CT1IT2"), 0) AS total_cost,
               MAX(CASE WHEN t."STSIT2" = 'A' THEN 'A' ELSE 'I' END) AS status
        FROM iszdta."BIKIT2" t
        WHERE {where_sql}
        GROUP BY t."CMPIT2", t."BRNIT2", t."DNOIT2"
    """
    total = db.execute(text(f"SELECT COUNT(*) FROM ({grouped_sql}) g"), params).scalar() or 0
    params["limit"] = limit
    params["offset"] = (page - 1) * limit
    rows = db.execute(text(f"""
        {grouped_sql}
        ORDER BY MAX(t."IDTIT2") DESC, t."DNOIT2" DESC
        LIMIT :limit OFFSET :offset
    """), params).mappings().fetchall()

    branch_names = load_branch_names(db, company_code)
    items = [{
        "doc_no": int(r["dno"] or 0),
        "branch_code": str(r["brn"] or "").strip(),
        "branch_name": branch_names.get(str(r["brn"] or "").strip(), ""),
        "doc_date": format_as400_date(r["doc_date"]),
        "raw_date": int(r["doc_date"] or 0),
        "description": str(r["description"] or "").strip(),
        "line_count": int(r["line_count"] or 0),
        "total_cost": float(_d2(r["total_cost"])),
        "status": str(r["status"] or "A").strip(),
    } for r in rows]

    return {"company_code": company_code, "total": total, "page": page, "limit": limit, "items": items}


def get_glm320_voucher_detail(db: Session, company_code: str, branch_code: str, doc_no: int) -> Dict[str, Any]:
    rows = db.execute(text("""
        SELECT t.*, TRIM(a1."PD1AS1") AS asset_name,
               COALESCE(a2."ADPAS2", 0) AS write_off_acc_dep
        FROM iszdta."BIKIT2" t
        LEFT JOIN LATERAL (
            SELECT "PD1AS1" FROM iszdta."BIKAS1" a
            WHERE a."CMPAS1" = t."CMPIT2" AND TRIM(a."BARAS1") = TRIM(t."ITNIT2")
            LIMIT 1
        ) a1 ON TRUE
        LEFT JOIN iszdta."BIKAS2" a2
            ON a2."CMPAS2" = t."CMPIT2" AND a2."BRNAS2" = t."BRNIT2"
           AND a2."RCDAS2" = :dcd AND a2."RSQAS2" = t."SEQIT2" AND a2."RDNAS2" = t."DNOIT2"
        WHERE t."CMPIT2"=:cmp AND t."BRNIT2"=:brn AND TRIM(t."DCDIT2")=:dcd AND t."DNOIT2"=:dno
          AND MOD(CAST(t."SEQIT2" AS INTEGER), 10) = 0
        ORDER BY t."SEQIT2" ASC
    """), {"cmp": company_code, "brn": branch_code, "dcd": RCD_WRITE_OFF, "dno": doc_no}).mappings().fetchall()
    if not rows:
        raise HTTPException(status_code=404, detail="ไม่พบใบตัดจำหน่ายทรัพย์สินเสียหายที่ระบุ")

    first = rows[0]
    raw_date = int(first["IDTIT2"] or 0)
    yar, prd = raw_date // 10000, (raw_date % 10000) // 100
    branch_names = load_branch_names(db, company_code)
    company_names = load_company_names(db)

    lines = []
    for idx, r in enumerate(rows, start=1):
        cst = float(_d2(r["CT1IT2"]))
        dep = float(_d2(r["write_off_acc_dep"]))
        lines.append({
            "rrn": idx,
            "seq": int(r["SEQIT2"] or 0),
            "status": str(r["STSIT2"] or "A").strip(),
            "barcode": str(r["ITNIT2"] or "").strip(),
            "asset_name": str(r["asset_name"] or r["ITNIT2"] or "").strip(),
            "cost": cst,
            "acc_dep": dep,
            "loss_amount": round(max(0.0, cst - dep), 2),
        })

    gl_lines = load_gl_voucher_lines(db, yar, company_code, branch_code, prd, doc_no, ref_dcd=RCD_WRITE_OFF)
    return {
        "header": {
            "doc_no": doc_no,
            "company_code": company_code,
            "company_name": company_names.get(company_code, ""),
            "branch_code": branch_code,
            "branch_name": branch_names.get(branch_code, ""),
            "doc_date": format_as400_date(raw_date),
            "period": f"{prd:02d}/{yar:02d}",
            "description": str(first["DESIT2"] or "").strip(),
            "status": "A" if any(l["status"] == "A" for l in lines) else "I",
        },
        "lines": lines,
        "gl_lines": gl_lines,
    }


def _validate_and_preview_lines(db: Session, req: Any) -> Dict[str, Any]:
    cmp_c = (req.company_code or "99").strip()
    brn_c = (req.branch_code or "00").strip()
    doc_date_num = parse_date_to_as400(req.doc_date)
    check_asset_lock_date(db, doc_date_num)
    yar, prd = validate_period_matches_date(req.period, doc_date_num)
    eidt_num = sub_one_day_yymmdd(doc_date_num)

    if not req.lines:
        raise HTTPException(status_code=400, detail={"message": "กรุณาเลือกรายการทรัพย์สินอย่างน้อย 1 รายการ", "field": "lines"})
    if len(req.lines) > 20:
        raise HTTPException(status_code=400, detail={"message": "บันทึกได้สูงสุด 20 รายการต่อ 1 ใบสำคัญ", "field": "lines"})

    branch_names = load_branch_names(db, cmp_c)
    if brn_c not in branch_names:
        raise HTTPException(status_code=400, detail={"message": "ไม่พบรหัสสาขา", "field": "branch_code"})

    seen = set()
    computed_lines: List[Dict[str, Any]] = []
    gl_lines: List[Dict[str, Any]] = []
    narr_base = ((req.description or "").strip() or "ตัดจำหน่ายทรัพย์สินชำรุดเสียหาย")[:60]

    for idx, ln in enumerate(req.lines, start=1):
        parsed = parse_asset_barcode(ln.barcode)
        grp, typ, ser = parsed["group_code"], parsed["type_code"], parsed["serial_no"]
        if not grp or not typ or ser <= 0:
            raise HTTPException(status_code=400, detail={"message": f"รายการที่ {idx}: รูปแบบรหัสทรัพย์สินไม่ถูกต้อง", "field": "lines"})
        if parsed["barcode"] in seen:
            raise HTTPException(status_code=400, detail={"message": f"รายการที่ {idx}: พบรหัสทรัพย์สินซ้ำในใบเดียวกัน", "field": "lines"})
        seen.add(parsed["barcode"])

        from_brn = branch_code_from_abbr(cmp_c, parsed["branch_abbr"])
        if from_brn != brn_c:
            raise HTTPException(status_code=400, detail={"message": f"รายการที่ {idx}: ทรัพย์สินไม่ได้สังกัดสาขา {brn_c}", "field": "lines"})

        snap = _fetch_source_asset_snapshot(db, cmp_c, brn_c, grp, typ, ser)
        if not snap:
            raise HTTPException(status_code=400, detail={"message": f"รายการที่ {idx}: ไม่พบทรัพย์สิน {parsed['barcode']} ที่ใช้งานอยู่", "field": "lines"})
        if snap.get("is_disposed") or (snap["as2"] and str(snap["as2"].get("VUPAS2") or "N").strip() in ("T", "S")):
            raise HTTPException(status_code=400, detail={"message": f"รายการที่ {idx}: ทรัพย์สินนี้ถูกโอนย้ายหรือตัดจำหน่ายไปแล้ว", "field": "lines"})

        wdepr = float(simulate_accumulated_depreciation(db, cmp_c, brn_c, grp, typ, ser, eidt_num))
        cost = float(snap["cost"])
        loss = round(max(0.0, cost - wdepr), 2)
        g_d, s_d = grp[0], grp[1]
        from_dep = parsed["dept_code"].zfill(2)[:2]

        # 3 GL lines per GLM320 UPDGT1: DR 2-X-00-01, DR 9-6-14-00, CR 2-X-00-00
        acc_dep_code = f"{g_d}{s_d}0001"
        acc_loss_code = "961400"
        acc_cost_code = f"{g_d}{s_d}0000"
        acc_dep_name = lookup_account_name(db, cmp_c, acc_dep_code)
        acc_loss_name = lookup_account_name(db, cmp_c, acc_loss_code)
        acc_cost_name = lookup_account_name(db, cmp_c, acc_cost_code)

        if wdepr > 0:
            gl_lines.append({"seq": len(gl_lines) + 1, "status": "A", "prefix": f"{from_brn}00", "account_code": acc_dep_code, "account_name": acc_dep_name, "debit": wdepr, "credit": 0.0, "narration": narr_base, "ref_vendor": snap["vendor_no"], "cheque_no": ""})
        if loss > 0:
            gl_lines.append({"seq": len(gl_lines) + 1, "status": "A", "prefix": f"{from_brn}00", "account_code": acc_loss_code, "account_name": acc_loss_name, "debit": loss, "credit": 0.0, "narration": narr_base, "ref_vendor": snap["vendor_no"], "cheque_no": ""})
        if cost > 0:
            gl_lines.append({"seq": len(gl_lines) + 1, "status": "A", "prefix": f"{from_brn}{from_dep}", "account_code": acc_cost_code, "account_name": acc_cost_name, "debit": 0.0, "credit": cost, "narration": narr_base, "ref_vendor": snap["vendor_no"], "cheque_no": ""})

        computed_lines.append({
            "rrn": idx,
            "barcode": parsed["barcode"],
            "group_code": grp,
            "type_code": typ,
            "serial_no": ser,
            "dept_code": from_dep,
            "asset_name": snap["desc1"] or typ,
            "cost": cost,
            "acc_dep": wdepr,
            "loss_amount": loss,
            "snap": snap,
        })

    return {
        "yar": yar,
        "prd": prd,
        "doc_date_num": doc_date_num,
        "eidt_num": eidt_num,
        "next_doc_no": peek_monthly_doc_no(db, yar, cmp_c, brn_c, RCD_WRITE_OFF, prd),
        "lines": computed_lines,
        "gl_lines": gl_lines,
    }


def preview_glm320_voucher(db: Session, req: Any) -> Dict[str, Any]:
    edit_doc_no = getattr(req, "edit_doc_no", None)
    if edit_doc_no:
        cmp_c = (req.company_code or "99").strip()
        brn_c = (req.branch_code or "00").strip()
        try:
            _reverse_glm320_voucher_in_tx(db, cmp_c, brn_c, int(edit_doc_no), mark_inactive=False)
            db.flush()
            res = _validate_and_preview_lines(db, req)
            res["next_doc_no"] = int(edit_doc_no)
        finally:
            db.rollback()
    else:
        res = _validate_and_preview_lines(db, req)
    clean_lines = [{k: v for k, v in ln.items() if k != "snap"} for ln in res["lines"]]
    return {
        "next_doc_no": res["next_doc_no"],
        "doc_date": format_as400_date(res["doc_date_num"]),
        "lines": clean_lines,
        "gl_lines": res["gl_lines"],
        "total_cost": round(sum(l["cost"] for l in clean_lines), 2),
        "total_acc_dep": round(sum(l["acc_dep"] for l in clean_lines), 2),
        "total_loss": round(sum(l["loss_amount"] for l in clean_lines), 2),
    }


def _write_glm320_voucher_rows(db: Session, req: Any, res: Dict[str, Any], dno: int) -> List[Dict[str, Any]]:
    cmp_c = (req.company_code or "99").strip()
    brn_c = (req.branch_code or "00").strip()
    yar, prd = res["yar"], res["prd"]
    doc_date_num, eidt_num = res["doc_date_num"], res["eidt_num"]
    rno_as2 = f"{yar:02d}/{dno}"
    desc = (req.description or "").strip()[:30]

    gl_to_write = req.gl_lines if getattr(req, "gl_lines", None) else res["gl_lines"]
    saved_gl = write_gl_voucher_lines(db, yar, cmp_c, brn_c, prd, dno, doc_date_num, RCD_WRITE_OFF, gl_to_write)

    for ln in res["lines"]:
        rrn = ln["rrn"]
        snap = ln["snap"]
        for seq_off, mov in ((0, "01"), (1, "02")):
            db.execute(text("""
                INSERT INTO iszdta."BIKIT2" (
                    "STSIT2", "CMPIT2", "BRNIT2", "ITNIT2", "SERIT2", "IDTIT2", "MOVIT2",
                    "DCDIT2", "DNOIT2", "SEQIT2", "DESIT2", "QT1IT2", "QT2IT2",
                    "CT1IT2", "UC1IT2", "UP1IT2", "UP2IT2", "PRTIT2", "USRIT2"
                ) VALUES (
                    'A', :cmp, :brn, :itn, :ser_bar, :idt, :mov,
                    :dcd, :dno, :seq, :des, 1, 0,
                    :cst, :cst, :ser, :ser, 'N', 'WEBUSER'
                )
            """), {
                "cmp": cmp_c, "brn": brn_c, "itn": ln["barcode"], "ser_bar": ln["barcode"] if seq_off == 1 else "",
                "idt": doc_date_num, "mov": mov, "dcd": RCD_WRITE_OFF, "dno": dno,
                "seq": rrn * 10 + seq_off, "des": desc, "cst": ln["cost"], "ser": ln["serial_no"],
            })

        db.execute(text("""
            UPDATE iszdta."BIKAS2" SET "VUPAS2" = 'S'
            WHERE "CMPAS2"=:cmp AND "ASBAS2"=:grp AND "ASTAS2"=:typ AND "SERAS2"=:ser
              AND ("RCDAS2"='603' OR ("RCDAS2"='607' AND "AMPAS2"='RC'))
        """), {"cmp": cmp_c, "grp": ln["group_code"], "typ": ln["type_code"], "ser": ln["serial_no"]})

        wdepr = float(truncate_old_asset_bikas1(
            db, cmp_c, brn_c, ln["group_code"], ln["type_code"], ln["serial_no"], eidt_num, new_status="D"
        ))

        db.execute(text("""
            INSERT INTO iszdta."BIKAS2" (
                "STSAS2", "CMPAS2", "BRNAS2", "DEPAS2", "RCDAS2", "RNOAS2", "RSQAS2", "RDVAS2",
                "VNOAS2", "AMPAS2", "RDCAS2", "RDNAS2", "RSEAS2", "RDTAS2",
                "ASBAS2", "ASTAS2", "SERAS2", "BARAS2", "STDAS2", "ENDAS2", "FDTAS2",
                "YARAS2", "TYPAS2", "CSTAS2", "ADPAS2", "ADTAS2", "SALAS2", "PD1AS2", "PD2AS2", "VUPAS2", "ABBAS2"
            ) VALUES (
                'A', :cmp, :brn, :dep, :rcd, :rno, :rsq, :rdv,
                :vno, 'IS', '429', :dno, 1, :rdt,
                :grp, :typ, :ser, :bar, :eidt, :eidt, :eidt,
                :yar, :tde, :cst, :adp, :adt, :sal, :pd1, :pd2, 'S', :abb
            )
        """), {
            "cmp": cmp_c, "brn": brn_c, "dep": ln["dept_code"], "rcd": RCD_WRITE_OFF, "rno": rno_as2,
            "rsq": rrn * 10, "rdv": eidt_num, "vno": snap["vendor_no"], "dno": dno, "rdt": doc_date_num,
            "grp": ln["group_code"], "typ": ln["type_code"], "ser": ln["serial_no"], "bar": ln["barcode"],
            "eidt": eidt_num, "yar": snap["years"], "tde": snap["dep_type"], "cst": ln["cost"],
            "adp": wdepr, "adt": eidt_num, "sal": snap["salvage"],
            "pd1": snap["desc1"][:50], "pd2": snap["desc2"][:50], "abb": brn_c,
        })
    return saved_gl


def create_glm320_voucher(db: Session, req: Any) -> Dict[str, Any]:
    res = _validate_and_preview_lines(db, req)
    cmp_c = (req.company_code or "99").strip()
    brn_c = (req.branch_code or "00").strip()
    dno = allocate_monthly_doc_no(db, res["yar"], cmp_c, brn_c, RCD_WRITE_OFF, res["prd"])
    saved_gl = _write_glm320_voucher_rows(db, req, res, dno)
    db.commit()
    return {
        "status": "success",
        "doc_no": dno,
        "message": f"บันทึกใบสำคัญตัดทรัพย์สินเสียหายเลขที่ {dno} ({len(res['lines'])} รายการ) และลงบัญชีแยกประเภทเรียบร้อยแล้ว",
        "gl_lines": saved_gl,
    }


def _reverse_glm320_voucher_in_tx(
    db: Session,
    company_code: str,
    branch_code: str,
    doc_no: int,
    mark_inactive: bool = True,
) -> None:
    rows = db.execute(text("""
        SELECT * FROM iszdta."BIKIT2"
        WHERE "CMPIT2"=:cmp AND "BRNIT2"=:brn AND TRIM("DCDIT2")=:dcd AND "DNOIT2"=:dno
          AND MOD(CAST("SEQIT2" AS INTEGER), 10) = 0
        ORDER BY "SEQIT2" ASC
    """), {"cmp": company_code, "brn": branch_code, "dcd": RCD_WRITE_OFF, "dno": doc_no}).mappings().fetchall()
    if not rows:
        raise HTTPException(status_code=404, detail="ไม่พบใบตัดจำหน่ายทรัพย์สินเสียหายที่ระบุ")

    active_rows = [r for r in rows if str(r["STSIT2"] or "A").strip() == "A"]
    if not mark_inactive and not active_rows:
        raise HTTPException(status_code=400, detail="ไม่สามารถแก้ไขเอกสารที่ถูกยกเลิกแล้ว")

    raw_date = int(rows[0]["IDTIT2"] or 0)
    if not mark_inactive:
        check_asset_lock_date(db, raw_date)
    yar, prd = raw_date // 10000, (raw_date % 10000) // 100
    rno_as2 = f"{yar:02d}/{doc_no}"

    if mark_inactive:
        db.execute(text("""
            UPDATE iszdta."BIKIT2" SET "STSIT2" = 'I'
            WHERE "CMPIT2"=:cmp AND "BRNIT2"=:brn AND TRIM("DCDIT2")=:dcd AND "DNOIT2"=:dno
        """), {"cmp": company_code, "brn": branch_code, "dcd": RCD_WRITE_OFF, "dno": doc_no})
    else:
        db.execute(text("""
            DELETE FROM iszdta."BIKIT2"
            WHERE "CMPIT2"=:cmp AND "BRNIT2"=:brn AND TRIM("DCDIT2")=:dcd AND "DNOIT2"=:dno
        """), {"cmp": company_code, "brn": branch_code, "dcd": RCD_WRITE_OFF, "dno": doc_no})

    delete_gl_voucher_lines(db, yar, company_code, branch_code, prd, doc_no, ref_dcd=RCD_WRITE_OFF)

    for r in active_rows:
        p = parse_asset_barcode(str(r["ITNIT2"] or ""))

        db.execute(text("""
            DELETE FROM iszdta."BIKAS2"
            WHERE "CMPAS2"=:cmp AND "BRNAS2"=:brn AND "RCDAS2"=:rcd AND TRIM("RNOAS2")=:rno
        """), {"cmp": company_code, "brn": branch_code, "rcd": RCD_WRITE_OFF, "rno": rno_as2})

        db.execute(text("""
            UPDATE iszdta."BIKAS2" SET "VUPAS2" = 'N', "ENDAS2" = "FDTAS2", "NDYAS2" = 0
            WHERE "CMPAS2"=:cmp AND "ASBAS2"=:grp AND "ASTAS2"=:typ AND "SERAS2"=:ser
              AND ("RCDAS2"='603' OR ("RCDAS2"='607' AND "AMPAS2"='RC'))
        """), {"cmp": company_code, "grp": p["group_code"], "typ": p["type_code"], "ser": p["serial_no"]})

        db.execute(text("""
            UPDATE iszdta."BIKAS1" SET "STSAS1" = 'A'
            WHERE "CMPAS1"=:cmp AND "BRNAS1"=:brn AND "ASBAS1"=:grp AND "ASTAS1"=:typ AND "SERAS1"=:ser
        """), {"cmp": company_code, "brn": branch_code, "grp": p["group_code"], "typ": p["type_code"], "ser": p["serial_no"]})

        snap = _fetch_source_asset_snapshot(db, company_code, branch_code, p["group_code"], p["type_code"], p["serial_no"])
        if snap:
            rebuild_asset_bikas1_schedule(db, company_code, branch_code, p["group_code"], p["type_code"], p["serial_no"], {
                "cost": snap["cost"],
                "acc_dep": snap["acc_dep_bf"],
                "salvage_value": snap["salvage"],
                "acc_dep_date_num": snap["acc_dep_date_num"],
                "end_date_num": snap["end_date_num"],
                "years": snap["years"],
                "dep_type": snap["dep_type"],
                "desc1": snap["desc1"],
                "desc2": snap["desc2"],
                "dept_code": snap["dept_code"],
                "vendor_no": snap["vendor_no"],
                "barcode": snap["barcode"],
                "rcd": snap["rcd"],
                "rno": snap["rno"],
                "rsq": snap["rsq"],
                "rdv": snap["start_date_num"],
            })


def update_glm320_voucher(db: Session, doc_no: int, req: Any) -> Dict[str, Any]:
    cmp_c = (req.company_code or "99").strip()
    brn_c = (req.branch_code or "00").strip()
    _reverse_glm320_voucher_in_tx(db, cmp_c, brn_c, doc_no, mark_inactive=False)
    db.flush()
    res = _validate_and_preview_lines(db, req)
    saved_gl = _write_glm320_voucher_rows(db, req, res, doc_no)
    db.commit()
    return {
        "status": "success",
        "doc_no": doc_no,
        "message": f"แก้ไขใบสำคัญตัดทรัพย์สินเสียหายเลขที่ {doc_no} ({len(res['lines'])} รายการ) และอัปเดตรายการบัญชีเรียบร้อยแล้ว",
        "gl_lines": saved_gl,
    }


def cancel_glm320_voucher(db: Session, company_code: str, branch_code: str, doc_no: int) -> Dict[str, Any]:
    _reverse_glm320_voucher_in_tx(db, company_code, branch_code, doc_no, mark_inactive=True)
    db.commit()
    return {"status": "success", "message": f"ยกเลิกใบสำคัญตัดทรัพย์สินเสียหายเลขที่ {doc_no} และคืนสถานะทรัพย์สินพร้อมลบรายการบัญชีเรียบร้อยแล้ว"}
