"""
GLM310C Business Logic Service (607 Internal Asset Transfer Voucher)
Replicates AS/400 GLM310 (RTN001-006, UPDIT2, UP1AS2, UP2AS2, CALBAF, UPDGT1, RETIT2, RETFAS, RETTAS).
"""
from decimal import Decimal, ROUND_HALF_UP
from typing import Any, Dict, List, Optional
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.api.assets.assets_common import (
    RCD_TRANSFER,
    format_as400_date,
    parse_date_to_as400,
    load_branch_names,
    load_company_names,
    load_department_names,
)
from app.api.assets.glm190_service import (
    sub_one_day_yymmdd,
    expected_asset_prefix,
    compute_depreciation_schedule,
    count_days_duedte,
)
from app.api.assets.asset_voucher_common import (
    _d2,
    branch_code_from_abbr,
    parse_asset_barcode,
    build_transfer_barcode,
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


def _fetch_source_asset_snapshot(db: Session, cmp: str, brn: str, grp: str, typ: str, ser: int) -> Optional[Dict[str, Any]]:
    row = db.execute(text("""
        SELECT "CMPAS1", "BRNAS1", "DEPAS1", "ASBAS1", "ASTAS1", "SERAS1",
               "STDAS1", "ENDAS1", "YARAS1", "TYPAS1", "CSTAS1", "ADPAS1", "ADTAS1", "SALAS1",
               "PD1AS1", "PD2AS1", "RCDAS1", "RNOAS1", "RSQAS1", "RDVAS1", "SDTAS1", "EDTAS1", "VNOAS1", "BARAS1"
        FROM iszdta."BIKAS1"
        WHERE "CMPAS1"=:cmp AND "BRNAS1"=:brn AND "ASBAS1"=:grp AND "ASTAS1"=:typ AND "SERAS1"=:ser
          AND COALESCE(NULLIF(TRIM("STSAS1"), ''), 'A') = 'A'
        ORDER BY "YPSAS1" DESC
        LIMIT 1
    """), {"cmp": cmp, "brn": brn, "grp": grp, "typ": typ, "ser": ser}).mappings().fetchone()
    if not row:
        return None

    as2 = db.execute(text("""
        SELECT * FROM iszdta."BIKAS2"
        WHERE "CMPAS2"=:cmp AND "ASBAS2"=:grp AND "ASTAS2"=:typ AND "SERAS2"=:ser
          AND ("RCDAS2"='603' OR ("RCDAS2"='607' AND "AMPAS2"='RC'))
        ORDER BY "RDVAS2" DESC, "RSQAS2" DESC
        LIMIT 1
    """), {"cmp": cmp, "grp": grp, "typ": typ, "ser": ser}).mappings().fetchone()

    disposed = db.execute(text("""
        SELECT 1 FROM iszdta."BIKAS2"
        WHERE "CMPAS2"=:cmp AND "ASBAS2"=:grp AND "ASTAS2"=:typ AND "SERAS2"=:ser
          AND COALESCE(TRIM("VUPAS2"), 'N') IN ('T', 'S')
        LIMIT 1
    """), {"cmp": cmp, "grp": grp, "typ": typ, "ser": ser}).fetchone()

    return {
        "as1": dict(row),
        "as2": dict(as2) if as2 else None,
        "is_disposed": bool(disposed),
        "end_date_num": int((as2["FDTAS2"] if as2 and as2["FDTAS2"] else None) or row["EDTAS1"] or row["ENDAS1"] or 0),
        "start_date_num": int((as2["RDVAS2"] if as2 and as2["RDVAS2"] else None) or row["SDTAS1"] or row["RDVAS1"] or 0),
        "acc_dep_date_num": int((as2["ADTAS2"] if as2 and as2["ADTAS2"] else None) or row["ADTAS1"] or sub_one_day_yymmdd(int(row["SDTAS1"] or row["RDVAS1"] or 260101))),
        "cost": float(_d2(row["CSTAS1"])),
        "acc_dep_bf": float(_d2(row["ADPAS1"])),
        "salvage": float(_d2(row["SALAS1"] or 1)),
        "years": int(row["YARAS1"] or 5),
        "dep_type": str(row["TYPAS1"] or "101").strip(),
        "desc1": str(row["PD1AS1"] or "").strip(),
        "desc2": str(row["PD2AS1"] or "").strip(),
        "dept_code": str(row["DEPAS1"] or "00").strip(),
        "vendor_no": str(row["VNOAS1"] or "").strip(),
        "barcode": str((as2["BARAS2"] if as2 else None) or row["BARAS1"] or "").strip(),
        "rcd": str((as2["RCDAS2"] if as2 else None) or row["RCDAS1"] or "603").strip(),
        "rno": str((as2["RNOAS2"] if as2 else None) or row["RNOAS1"] or "").strip(),
        "rsq": int((as2["RSQAS2"] if as2 else None) or row["RSQAS1"] or 1),
    }


def list_glm310_vouchers(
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
    params: Dict[str, Any] = {"cmp": company_code, "dcd": RCD_TRANSFER}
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
        where.append('(CAST(t."DNOIT2" AS TEXT) LIKE :s OR LOWER(t."DESIT2") LIKE :s OR LOWER(t."ITNIT2") LIKE :s OR LOWER(t."SERIT2") LIKE :s)')

    where_sql = " AND ".join(where)
    grouped_sql = f"""
        SELECT t."CMPIT2" AS cmp, t."BRNIT2" AS brn, t."DNOIT2" AS dno,
               MAX(t."IDTIT2") AS doc_date, MAX(TRIM(t."DESIT2")) AS description,
               COUNT(*) AS line_count, COALESCE(SUM(t."CT1IT2"), 0) AS total_cost,
               MAX(CASE WHEN t."STSIT2" = 'A' THEN 'A' ELSE 'I' END) AS status,
               STRING_AGG(DISTINCT TRIM(t."FWHIT2"), ', ') AS to_branches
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
        "to_branches": str(r["to_branches"] or "").strip(),
        "status": str(r["status"] or "A").strip(),
    } for r in rows]

    return {"company_code": company_code, "total": total, "page": page, "limit": limit, "items": items}


def get_glm310_voucher_detail(db: Session, company_code: str, branch_code: str, doc_no: int) -> Dict[str, Any]:
    rows = db.execute(text("""
        SELECT t.*, TRIM(a1."PD1AS1") AS asset_name,
               COALESCE(a2."ADPAS2", 0) AS transfer_acc_dep
        FROM iszdta."BIKIT2" t
        LEFT JOIN LATERAL (
            SELECT "PD1AS1" FROM iszdta."BIKAS1" a
            WHERE a."CMPAS1" = t."CMPIT2" AND TRIM(a."BARAS1") IN (TRIM(t."ITNIT2"), TRIM(t."SERIT2"))
            LIMIT 1
        ) a1 ON TRUE
        LEFT JOIN iszdta."BIKAS2" a2
            ON a2."CMPAS2" = t."CMPIT2" AND a2."BRNAS2" = t."BRNIT2"
           AND a2."RCDAS2" = :dcd AND a2."AMPAS2" = 'RC'
           AND a2."RDNAS2" = t."DNOIT2" AND a2."RSQAS2" = (t."SEQIT2" + 1)
        WHERE t."CMPIT2"=:cmp AND t."BRNIT2"=:brn AND TRIM(t."DCDIT2")=:dcd AND t."DNOIT2"=:dno
          AND MOD(CAST(t."SEQIT2" AS INTEGER), 10) = 0
        ORDER BY t."SEQIT2" ASC
    """), {"cmp": company_code, "brn": branch_code, "dcd": RCD_TRANSFER, "dno": doc_no}).mappings().fetchall()
    if not rows:
        raise HTTPException(status_code=404, detail="ไม่พบใบโอนย้ายทรัพย์สินที่ระบุ")

    first = rows[0]
    raw_date = int(first["IDTIT2"] or 0)
    yar = raw_date // 10000
    prd = (raw_date % 10000) // 100
    branch_names = load_branch_names(db, company_code)
    dept_names = load_department_names(db, company_code)
    company_names = load_company_names(db)

    lines = []
    for idx, r in enumerate(rows, start=1):
        to_brn = str(r["FWHIT2"] or "").strip()
        to_dep = str(r["TWHIT2"] or "").strip()
        cst = float(_d2(r["CT1IT2"]))
        dep = float(_d2(r["transfer_acc_dep"]))
        lines.append({
            "rrn": idx,
            "seq": int(r["SEQIT2"] or 0),
            "status": str(r["STSIT2"] or "A").strip(),
            "from_barcode": str(r["ITNIT2"] or "").strip(),
            "to_barcode": str(r["SERIT2"] or "").strip(),
            "to_branch": to_brn,
            "to_branch_name": branch_names.get(to_brn, ""),
            "to_dept": to_dep,
            "to_dept_name": dept_names.get(to_dep, ""),
            "asset_name": str(r["asset_name"] or r["ITNIT2"] or "").strip(),
            "cost": cst,
            "acc_dep": dep,
            "nbv": round(max(0.0, cst - dep), 2),
            "from_serial": int(r["UP1IT2"] or 0),
            "to_serial": int(r["UP2IT2"] or 0),
        })

    gl_lines = load_gl_voucher_lines(db, yar, company_code, branch_code, prd, doc_no, ref_dcd=RCD_TRANSFER)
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


def _validate_and_preview_lines(
    db: Session,
    req: Any,
    allocate_serials: bool = False,
    existing_serial_map: Optional[Dict[Any, int]] = None,
) -> Dict[str, Any]:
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
        raise HTTPException(status_code=400, detail={"message": "ไม่พบรหัสสาขาต้นทาง", "field": "branch_code"})

    dept_names = load_department_names(db, cmp_c)
    seen_barcodes = set()
    preview_serial_offsets: Dict[Any, int] = {}
    computed_lines: List[Dict[str, Any]] = []
    gl_lines: List[Dict[str, Any]] = []
    narr_base = ((req.description or "").strip() or "โอนย้ายทรัพย์สินระหว่างสาขา")[:60]

    for idx, ln in enumerate(req.lines, start=1):
        parsed = parse_asset_barcode(ln.from_barcode)
        grp, typ, ser = parsed["group_code"], parsed["type_code"], parsed["serial_no"]
        if not grp or not typ or ser <= 0:
            raise HTTPException(status_code=400, detail={"message": f"รายการที่ {idx}: รูปแบบรหัสทรัพย์สินไม่ถูกต้อง", "field": "lines"})
        if parsed["barcode"] in seen_barcodes:
            raise HTTPException(status_code=400, detail={"message": f"รายการที่ {idx}: พบรหัสทรัพย์สินซ้ำในใบเดียวกัน", "field": "lines"})
        seen_barcodes.add(parsed["barcode"])

        from_brn = branch_code_from_abbr(cmp_c, parsed["branch_abbr"])
        if from_brn != brn_c:
            raise HTTPException(status_code=400, detail={"message": f"รายการที่ {idx}: ทรัพย์สินไม่ได้สังกัดสาขา {brn_c}", "field": "lines"})

        to_brn = (ln.to_branch or "").strip()
        to_dep = (ln.to_dept or "").strip().zfill(2)
        if not to_brn or to_brn not in branch_names:
            raise HTTPException(status_code=400, detail={"message": f"รายการที่ {idx}: ไม่พบรหัสสาขาปลายทาง", "field": "lines"})
        if not to_dep or to_dep not in dept_names:
            raise HTTPException(status_code=400, detail={"message": f"รายการที่ {idx}: ไม่พบรหัสแผนกปลายทาง", "field": "lines"})

        snap = _fetch_source_asset_snapshot(db, cmp_c, brn_c, grp, typ, ser)
        if not snap:
            raise HTTPException(status_code=400, detail={"message": f"รายการที่ {idx}: ไม่พบทรัพย์สิน {parsed['barcode']} ที่ใช้งานอยู่", "field": "lines"})
        if snap.get("is_disposed") or (snap["as2"] and str(snap["as2"].get("VUPAS2") or "N").strip() in ("T", "S")):
            raise HTTPException(status_code=400, detail={"message": f"รายการที่ {idx}: ทรัพย์สินนี้ถูกโอนย้ายหรือจำหน่ายไปแล้ว", "field": "lines"})

        to_abbr = expected_asset_prefix(cmp_c, to_brn) or "RY"
        to_typ = f"{to_abbr}{parsed['sub_mat']}"
        cde = db.execute(text("""
            SELECT COALESCE("VA1CDE", 0) AS va1, COALESCE("VA2CDE", 0) AS va2
            FROM iszdta."BIKCDE"
            WHERE TRIM("CIDCDE") = :grp AND TRIM("CNOCDE") = :typ
            LIMIT 1
        """), {"grp": grp, "typ": to_typ}).mappings().fetchone()
        if not cde:
            raise HTTPException(status_code=400, detail={"message": f"รายการที่ {idx}: ไม่พบรหัสประเภทย่อยปลายทาง ({grp}-{to_typ})", "field": "lines"})

        reuse_key = (parsed["barcode"], to_brn, to_typ)
        reused_ser = (existing_serial_map or {}).get(reuse_key)
        if reused_ser is not None and int(reused_ser) > 0:
            to_ser = int(reused_ser)
        elif allocate_serials:
            upd = db.execute(text("""
                UPDATE iszdta."BIKCDE" SET "VA1CDE" = COALESCE("VA1CDE", 0) + 1
                WHERE TRIM("CIDCDE") = :grp AND TRIM("CNOCDE") = :typ
                RETURNING "VA1CDE"
            """), {"grp": grp, "typ": to_typ}).fetchone()
            to_ser = int(upd[0])
        else:
            serial_key = (grp, to_typ)
            offset = preview_serial_offsets.get(serial_key, 0) + 1
            preview_serial_offsets[serial_key] = offset
            to_ser = int(cde["va1"] or 0) + offset

        to_barcode = build_transfer_barcode(grp, to_abbr, to_dep, parsed["sub_mat"], to_ser, parsed["mmyy"])
        if to_barcode == parsed["barcode"]:
            raise HTTPException(status_code=400, detail={"message": f"รายการที่ {idx}: สาขา/แผนกปลายทางซ้ำกับต้นทางเดิม", "field": "lines"})

        wdepr = float(simulate_accumulated_depreciation(db, cmp_c, brn_c, grp, typ, ser, eidt_num))
        cost = float(snap["cost"])
        g_d, s_d = grp[0], grp[1]
        from_dep = parsed["dept_code"].zfill(2)[:2]

        # 4 GL lines per GLM310 UPDGT1
        acc_cost = f"{g_d}{s_d}0000"
        acc_dep_code = f"{g_d}{s_d}0001"
        acc_cost_name = lookup_account_name(db, cmp_c, acc_cost)
        acc_dep_name = lookup_account_name(db, cmp_c, acc_dep_code)

        if cost > 0:
            gl_lines.append({"seq": len(gl_lines) + 1, "status": "A", "prefix": f"{to_brn}{to_dep}", "account_code": acc_cost, "account_name": acc_cost_name, "debit": cost, "credit": 0.0, "narration": narr_base, "ref_vendor": snap["vendor_no"], "cheque_no": ""})
        if wdepr > 0:
            gl_lines.append({"seq": len(gl_lines) + 1, "status": "A", "prefix": f"{from_brn}00", "account_code": acc_dep_code, "account_name": acc_dep_name, "debit": wdepr, "credit": 0.0, "narration": narr_base, "ref_vendor": snap["vendor_no"], "cheque_no": ""})
        if cost > 0:
            gl_lines.append({"seq": len(gl_lines) + 1, "status": "A", "prefix": f"{from_brn}{from_dep}", "account_code": acc_cost, "account_name": acc_cost_name, "debit": 0.0, "credit": cost, "narration": narr_base, "ref_vendor": snap["vendor_no"], "cheque_no": ""})
        if wdepr > 0:
            gl_lines.append({"seq": len(gl_lines) + 1, "status": "A", "prefix": f"{to_brn}00", "account_code": acc_dep_code, "account_name": acc_dep_name, "debit": 0.0, "credit": wdepr, "narration": narr_base, "ref_vendor": snap["vendor_no"], "cheque_no": ""})

        computed_lines.append({
            "rrn": idx,
            "from_barcode": parsed["barcode"],
            "to_barcode": to_barcode,
            "group_code": grp,
            "from_type": typ,
            "from_serial": ser,
            "from_dept": from_dep,
            "to_branch": to_brn,
            "to_branch_name": branch_names.get(to_brn, ""),
            "to_dept": to_dep,
            "to_dept_name": dept_names.get(to_dep, ""),
            "to_type": to_typ,
            "to_serial": to_ser,
            "to_years": int(cde["va2"] or snap["years"] or 5),
            "asset_name": snap["desc1"] or typ,
            "cost": cost,
            "acc_dep": wdepr,
            "nbv": round(cost - wdepr, 2),
            "snap": snap,
        })

    return {
        "yar": yar,
        "prd": prd,
        "doc_date_num": doc_date_num,
        "eidt_num": eidt_num,
        "next_doc_no": peek_monthly_doc_no(db, yar, cmp_c, brn_c, RCD_TRANSFER, prd),
        "lines": computed_lines,
        "gl_lines": gl_lines,
    }


def _load_existing_transfer_serial_map(
    db: Session, company_code: str, branch_code: str, doc_no: int
) -> Dict[Any, int]:
    """Preserve destination serial numbers for unchanged lines when editing an existing voucher."""
    rows = db.execute(text("""
        SELECT "ITNIT2", "FWHIT2", "SERIT2"
        FROM iszdta."BIKIT2"
        WHERE "CMPIT2"=:cmp AND "BRNIT2"=:brn AND TRIM("DCDIT2")=:dcd AND "DNOIT2"=:dno
          AND "STSIT2"='A' AND MOD(CAST("SEQIT2" AS INTEGER), 10) = 0
    """), {"cmp": company_code, "brn": branch_code, "dcd": RCD_TRANSFER, "dno": doc_no}).mappings().fetchall()
    serial_map: Dict[Any, int] = {}
    for r in rows:
        from_p = parse_asset_barcode(str(r["ITNIT2"] or ""))
        to_p = parse_asset_barcode(str(r["SERIT2"] or ""))
        to_brn = str(r["FWHIT2"] or "").strip()
        if from_p["barcode"] and to_brn and to_p["type_code"] and to_p["serial_no"] > 0:
            serial_map[(from_p["barcode"], to_brn, to_p["type_code"])] = int(to_p["serial_no"])
    return serial_map


def preview_glm310_voucher(db: Session, req: Any) -> Dict[str, Any]:
    edit_doc_no = getattr(req, "edit_doc_no", None)
    if edit_doc_no:
        cmp_c = (req.company_code or "99").strip()
        brn_c = (req.branch_code or "00").strip()
        try:
            existing_map = _load_existing_transfer_serial_map(db, cmp_c, brn_c, int(edit_doc_no))
            _reverse_glm310_voucher_in_tx(db, cmp_c, brn_c, int(edit_doc_no), mark_inactive=False)
            db.flush()
            res = _validate_and_preview_lines(db, req, allocate_serials=False, existing_serial_map=existing_map)
            res["next_doc_no"] = int(edit_doc_no)
        finally:
            db.rollback()
    else:
        res = _validate_and_preview_lines(db, req, allocate_serials=False)
    clean_lines = [{k: v for k, v in ln.items() if k != "snap"} for ln in res["lines"]]
    return {
        "next_doc_no": res["next_doc_no"],
        "doc_date": format_as400_date(res["doc_date_num"]),
        "lines": clean_lines,
        "gl_lines": res["gl_lines"],
        "total_cost": round(sum(l["cost"] for l in clean_lines), 2),
        "total_acc_dep": round(sum(l["acc_dep"] for l in clean_lines), 2),
    }


def _build_transferred_bikas1_schedule(
    cost: float,
    wacdp: float,
    salvage: float,
    eidt_num: int,
    transfer_date_num: int,
    orig_end_date_num: int,
    years_life: int,
) -> Dict[str, Any]:
    """Generates destination BIKAS1 rows per GLM310 CALAS1 + CALBAF (lifetime dep == cost - salvage)."""
    if orig_end_date_num <= transfer_date_num:
        return compute_depreciation_schedule(cost, wacdp, salvage, eidt_num, transfer_date_num, 0)

    wdays, _ = count_days_duedte(transfer_date_num, orig_end_date_num)
    if wdays <= 0 or years_life <= 0:
        return compute_depreciation_schedule(cost, wacdp, salvage, eidt_num, orig_end_date_num, 0)

    sched = compute_depreciation_schedule(cost, wacdp, salvage, eidt_num, orig_end_date_num, years_life)
    # Enforce CALBAF exact balance plug so wacdp + sum(tatas1) == cost - salvage
    if sched["rows"]:
        active_rows = [r for r in sched["rows"] if not r["is_calsal"]]
        if active_rows:
            last_row = active_rows[-1]
            tot_new = sum(Decimal(str(r["tatas1"])) for r in active_rows)
            target = _d2(Decimal(str(cost)) - Decimal(str(salvage)) - Decimal(str(wacdp)))
            plug = _d2(target - tot_new)
            if plug != Decimal("0.00"):
                m_idx = max((i for i, m in enumerate(last_row["months"]) if m > 0), default=0)
                last_row["months"][m_idx] = float(_d2(Decimal(str(last_row["months"][m_idx])) + plug))
                last_row["tatas1"] = float(_d2(Decimal(str(last_row["tatas1"])) + plug))
                sched["total_scheduled_dep"] = float(_d2(target))
    return sched


def _write_glm310_voucher_rows(db: Session, req: Any, res: Dict[str, Any], dno: int) -> List[Dict[str, Any]]:
    cmp_c = (req.company_code or "99").strip()
    brn_c = (req.branch_code or "00").strip()
    yar, prd = res["yar"], res["prd"]
    doc_date_num, eidt_num = res["doc_date_num"], res["eidt_num"]
    rno_as2 = f"{yar:02d}/{dno}"
    desc = (req.description or "").strip()[:30]

    gl_to_write = req.gl_lines if getattr(req, "gl_lines", None) else res["gl_lines"]
    saved_gl = write_gl_voucher_lines(db, yar, cmp_c, brn_c, prd, dno, doc_date_num, RCD_TRANSFER, gl_to_write)

    for ln in res["lines"]:
        rrn = ln["rrn"]
        snap = ln["snap"]
        # 1. Insert 2 BIKIT2 rows (SEQ = RRN*10+0 MOV='01', SEQ = RRN*10+1 MOV='02')
        for seq_off, mov, itn, ser_bar, u1, u2 in (
            (0, "01", ln["from_barcode"], ln["to_barcode"], ln["from_serial"], ln["to_serial"]),
            (1, "02", ln["to_barcode"], ln["from_barcode"], ln["to_serial"], ln["from_serial"]),
        ):
            db.execute(text("""
                INSERT INTO iszdta."BIKIT2" (
                    "STSIT2", "CMPIT2", "BRNIT2", "ITNIT2", "SERIT2", "IDTIT2", "MOVIT2",
                    "DCDIT2", "DNOIT2", "SEQIT2", "DESIT2", "FWHIT2", "TWHIT2",
                    "QT1IT2", "QT2IT2", "CT1IT2", "UC1IT2", "UP1IT2", "UP2IT2", "PRTIT2", "USRIT2"
                ) VALUES (
                    'A', :cmp, :brn, :itn, :ser, :idt, :mov,
                    :dcd, :dno, :seq, :des, :to_brn, :to_dep,
                    1, 0, :cst, :cst, :u1, :u2, 'N', 'WEBUSER'
                )
            """), {
                "cmp": cmp_c, "brn": brn_c, "itn": itn, "ser": ser_bar, "idt": doc_date_num, "mov": mov,
                "dcd": RCD_TRANSFER, "dno": dno, "seq": rrn * 10 + seq_off, "des": desc,
                "to_brn": ln["to_branch"], "to_dep": ln["to_dept"], "cst": ln["cost"], "u1": u1, "u2": u2,
            })

        # 2. Mark source BIKAS2 as transferred ('T') & truncate source BIKAS1
        db.execute(text("""
            UPDATE iszdta."BIKAS2" SET "VUPAS2" = 'T'
            WHERE "CMPAS2"=:cmp AND "ASBAS2"=:grp AND "ASTAS2"=:typ AND "SERAS2"=:ser
              AND ("RCDAS2"='603' OR ("RCDAS2"='607' AND "AMPAS2"='RC'))
        """), {"cmp": cmp_c, "grp": ln["group_code"], "typ": ln["from_type"], "ser": ln["from_serial"]})

        wacdp = float(truncate_old_asset_bikas1(
            db, cmp_c, brn_c, ln["group_code"], ln["from_type"], ln["from_serial"], eidt_num
        ))

        # 3. Insert BIKAS2 607 IS (source) & 607 RC (destination)
        for rsq, amp, brn_abb, dep_c, typ_c, ser_c, bar_c, std_c, end_c, adp_c, vup_c in (
            (rrn * 10, "IS", brn_c, ln["from_dept"], ln["from_type"], ln["from_serial"], ln["from_barcode"], doc_date_num, doc_date_num, 0.0, "T"),
            (rrn * 10 + 1, "RC", ln["to_branch"], ln["to_dept"], ln["to_type"], ln["to_serial"], ln["to_barcode"], doc_date_num, snap["end_date_num"], wacdp, "N"),
        ):
            db.execute(text("""
                INSERT INTO iszdta."BIKAS2" (
                    "STSAS2", "CMPAS2", "BRNAS2", "DEPAS2", "RCDAS2", "RNOAS2", "RSQAS2", "RDVAS2",
                    "VNOAS2", "AMPAS2", "RDCAS2", "RDNAS2", "RSEAS2", "RDTAS2",
                    "ASBAS2", "ASTAS2", "SERAS2", "BARAS2", "STDAS2", "ENDAS2", "FDTAS2",
                    "YARAS2", "TYPAS2", "CSTAS2", "ADPAS2", "ADTAS2", "SALAS2", "PD1AS2", "PD2AS2", "VUPAS2", "ABBAS2"
                ) VALUES (
                    'A', :cmp, :brn, :dep, :rcd, :rno, :rsq, :rdv,
                    :vno, :amp, '429', :dno, 1, :rdv,
                    :grp, :typ, :ser, :bar, :std, :end, :fdt,
                    :yar, :tde, :cst, :adp, :adt, :sal, :pd1, :pd2, :vup, :abb
                )
            """), {
                "cmp": cmp_c, "brn": brn_c, "dep": dep_c, "rcd": RCD_TRANSFER, "rno": rno_as2, "rsq": rsq, "rdv": doc_date_num,
                "vno": snap["vendor_no"], "amp": amp, "dno": dno, "grp": ln["group_code"], "typ": typ_c, "ser": ser_c,
                "bar": bar_c, "std": std_c, "end": end_c, "fdt": snap["end_date_num"], "yar": ln["to_years"],
                "tde": snap["dep_type"], "cst": ln["cost"], "adp": adp_c, "adt": eidt_num, "sal": snap["salvage"],
                "pd1": snap["desc1"][:50], "pd2": snap["desc2"][:50], "vup": vup_c, "abb": brn_abb,
            })

        # 4. Generate destination BIKAS1 schedule under to_branch
        new_sched = _build_transferred_bikas1_schedule(
            ln["cost"], wacdp, snap["salvage"], eidt_num, doc_date_num, snap["end_date_num"], ln["to_years"]
        )
        for row in new_sched["rows"]:
            m = row["months"]
            db.execute(text("""
                INSERT INTO iszdta."BIKAS1" (
                    "STSAS1", "CMPAS1", "BRNAS1", "DEPAS1", "ASBAS1", "ASTAS1", "SERAS1", "YPSAS1",
                    "STDAS1", "ENDAS1", "YARAS1", "TYPAS1", "CSTAS1", "ADPAS1", "ADTAS1", "SALAS1",
                    "PD1AS1", "PD2AS1", "RCDAS1", "RNOAS1", "RSQAS1", "RDVAS1",
                    "A01AS1", "A02AS1", "A03AS1", "A04AS1", "A05AS1", "A06AS1",
                    "A07AS1", "A08AS1", "A09AS1", "A10AS1", "A11AS1", "A12AS1",
                    "TATAS1", "SDTAS1", "EDTAS1", "VNOAS1", "BARAS1"
                ) VALUES (
                    'A', :cmp, :brn, :dep, :grp, :typ, :ser, :yps,
                    :std, :end, :yrs, :tde, :cst, :adp, :adt, :sal,
                    :pd1, :pd2, :rcd, :rno, :rsq, :rdv,
                    :m01, :m02, :m03, :m04, :m05, :m06,
                    :m07, :m08, :m09, :m10, :m11, :m12,
                    :tat, :sdt, :edt, :vno, :bar
                )
            """), {
                "cmp": cmp_c, "brn": ln["to_branch"], "dep": ln["to_dept"], "grp": ln["group_code"],
                "typ": ln["to_type"], "ser": ln["to_serial"], "yps": row["ypsas1"],
                "std": row["stdas1"], "end": row["endas1"], "yrs": ln["to_years"], "tde": snap["dep_type"],
                "cst": ln["cost"], "adp": wacdp, "adt": eidt_num, "sal": snap["salvage"],
                "pd1": snap["desc1"][:50], "pd2": snap["desc2"][:50], "rcd": RCD_TRANSFER, "rno": rno_as2,
                "rsq": rrn * 10 + 1, "rdv": doc_date_num,
                "m01": m[0], "m02": m[1], "m03": m[2], "m04": m[3], "m05": m[4], "m06": m[5],
                "m07": m[6], "m08": m[7], "m09": m[8], "m10": m[9], "m11": m[10], "m12": m[11],
                "tat": row["tatas1"], "sdt": doc_date_num, "edt": snap["end_date_num"],
                "vno": snap["vendor_no"], "bar": ln["to_barcode"],
            })

    return saved_gl


def create_glm310_voucher(db: Session, req: Any) -> Dict[str, Any]:
    res = _validate_and_preview_lines(db, req, allocate_serials=True)
    cmp_c = (req.company_code or "99").strip()
    brn_c = (req.branch_code or "00").strip()
    dno = allocate_monthly_doc_no(db, res["yar"], cmp_c, brn_c, RCD_TRANSFER, res["prd"])
    saved_gl = _write_glm310_voucher_rows(db, req, res, dno)
    db.commit()
    return {
        "status": "success",
        "doc_no": dno,
        "message": f"บันทึกใบสำคัญโอนย้ายทรัพย์สินเลขที่ {dno} ({len(res['lines'])} รายการ) และลงบัญชีแยกประเภทเรียบร้อยแล้ว",
        "gl_lines": saved_gl,
    }


def _reverse_glm310_voucher_in_tx(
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
    """), {"cmp": company_code, "brn": branch_code, "dcd": RCD_TRANSFER, "dno": doc_no}).mappings().fetchall()
    if not rows:
        raise HTTPException(status_code=404, detail="ไม่พบใบโอนย้ายทรัพย์สินที่ระบุ")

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
        """), {"cmp": company_code, "brn": branch_code, "dcd": RCD_TRANSFER, "dno": doc_no})
    else:
        db.execute(text("""
            DELETE FROM iszdta."BIKIT2"
            WHERE "CMPIT2"=:cmp AND "BRNIT2"=:brn AND TRIM("DCDIT2")=:dcd AND "DNOIT2"=:dno
        """), {"cmp": company_code, "brn": branch_code, "dcd": RCD_TRANSFER, "dno": doc_no})

    delete_gl_voucher_lines(db, yar, company_code, branch_code, prd, doc_no, ref_dcd=RCD_TRANSFER)

    for r in active_rows:
        from_p = parse_asset_barcode(str(r["ITNIT2"] or ""))
        to_p = parse_asset_barcode(str(r["SERIT2"] or ""))
        to_brn = str(r["FWHIT2"] or "").strip()

        db.execute(text("""
            DELETE FROM iszdta."BIKAS1"
            WHERE "CMPAS1"=:cmp AND "BRNAS1"=:brn AND "ASBAS1"=:grp AND "ASTAS1"=:typ AND "SERAS1"=:ser
        """), {"cmp": company_code, "brn": to_brn, "grp": to_p["group_code"], "typ": to_p["type_code"], "ser": to_p["serial_no"]})

        db.execute(text("""
            DELETE FROM iszdta."BIKAS2"
            WHERE "CMPAS2"=:cmp AND "BRNAS2"=:brn AND "RCDAS2"=:rcd AND TRIM("RNOAS2")=:rno
        """), {"cmp": company_code, "brn": branch_code, "rcd": RCD_TRANSFER, "rno": rno_as2})

        db.execute(text("""
            UPDATE iszdta."BIKAS2" SET "VUPAS2" = 'N', "ENDAS2" = "FDTAS2", "NDYAS2" = 0
            WHERE "CMPAS2"=:cmp AND "ASBAS2"=:grp AND "ASTAS2"=:typ AND "SERAS2"=:ser
              AND ("RCDAS2"='603' OR ("RCDAS2"='607' AND "AMPAS2"='RC'))
        """), {"cmp": company_code, "grp": from_p["group_code"], "typ": from_p["type_code"], "ser": from_p["serial_no"]})

        snap = _fetch_source_asset_snapshot(db, company_code, branch_code, from_p["group_code"], from_p["type_code"], from_p["serial_no"])
        if snap:
            rebuild_asset_bikas1_schedule(db, company_code, branch_code, from_p["group_code"], from_p["type_code"], from_p["serial_no"], {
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


def update_glm310_voucher(db: Session, doc_no: int, req: Any) -> Dict[str, Any]:
    cmp_c = (req.company_code or "99").strip()
    brn_c = (req.branch_code or "00").strip()
    existing_map = _load_existing_transfer_serial_map(db, cmp_c, brn_c, doc_no)
    _reverse_glm310_voucher_in_tx(db, cmp_c, brn_c, doc_no, mark_inactive=False)
    db.flush()
    res = _validate_and_preview_lines(db, req, allocate_serials=True, existing_serial_map=existing_map)
    saved_gl = _write_glm310_voucher_rows(db, req, res, doc_no)
    db.commit()
    return {
        "status": "success",
        "doc_no": doc_no,
        "message": f"แก้ไขใบสำคัญโอนย้ายทรัพย์สินเลขที่ {doc_no} ({len(res['lines'])} รายการ) และอัปเดตรายการบัญชีเรียบร้อยแล้ว",
        "gl_lines": saved_gl,
    }


def cancel_glm310_voucher(db: Session, company_code: str, branch_code: str, doc_no: int) -> Dict[str, Any]:
    _reverse_glm310_voucher_in_tx(db, company_code, branch_code, doc_no, mark_inactive=True)
    db.commit()
    return {"status": "success", "message": f"ยกเลิกใบสำคัญโอนย้ายทรัพย์สินเลขที่ {doc_no} และคืนสถานะทรัพย์สินพร้อมลบรายการบัญชีเรียบร้อยแล้ว"}
