"""
GLM330C Business Logic Service (604 Fixed Asset Sale Voucher)
Replicates AS/400 GLM330 (RTN001-007, UPDIT2, UP1AS2, UPDGT1, UPDAM1, UPDSV1, RTNFAS, CALAS2).
"""
from decimal import Decimal, ROUND_HALF_UP
from typing import Any, Dict, List, Optional, Tuple
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.api.assets.assets_common import (
    RCD_SALE,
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
    resolve_org_prefix,
    get_asset_vat_rate,
    write_gl_voucher_lines,
    delete_gl_voucher_lines,
    load_gl_voucher_lines,
)
from app.api.assets.glm310_service import _fetch_source_asset_snapshot

GL_DCD_SALE = "428"


def _check_sale_cancel_locks(
    db: Session, yar: int, cmp: str, brn: str, doc_no: int
) -> Tuple[bool, Optional[str]]:
    dno_ref = f"604-{doc_no:06d}"
    am1 = db.execute(text("""
        SELECT COALESCE("AMTAM1", 0) AS amt, COALESCE("BALAM1", 0) AS bal
        FROM iszdta."BIKAM1"
        WHERE "YARAM1"=:yar AND "CMPAM1"=:cmp AND "BRNAM1"=:brn AND "DCDAM1"='112'
          AND TRIM("DNOAM1")=:dno AND "SEQAM1"=0
        LIMIT 1
    """), {"yar": yar, "cmp": cmp, "brn": brn, "dno": dno_ref}).mappings().fetchone()
    if am1 and _d2(am1["amt"]) != _d2(am1["bal"]):
        return False, "ไม่สามารถแก้ไข/ยกเลิกได้ เนื่องจากลูกหนี้มีการรับชำระเงินแล้ว"

    sv_brn = "00" if brn == "02" else brn
    sv1 = db.execute(text("""
        SELECT TRIM(COALESCE("VUPSV1", 'N')) AS vup
        FROM iszdta."BIKSV1"
        WHERE "YARSV1"=:yar AND "CMPSV1"=:cmp AND "BRNSV1" IN (:brn, :sv_brn)
          AND "RCDSV1"='112' AND TRIM("RNOSV1")=:dno AND "RSQSV1"=1
        LIMIT 1
    """), {"yar": yar, "cmp": cmp, "brn": brn, "sv_brn": sv_brn, "dno": dno_ref}).mappings().fetchone()
    if sv1 and sv1["vup"] == "Y":
        return False, "ไม่สามารถแก้ไข/ยกเลิกได้ เนื่องจากรายการถูกยื่นภาษีขายแล้ว"
    return True, None


def list_glm330_vouchers(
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
    params: Dict[str, Any] = {"cmp": company_code, "dcd": RCD_SALE}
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
        where.append('(CAST(t."DNOIT2" AS TEXT) LIKE :s OR LOWER(t."DESIT2") LIKE :s OR LOWER(t."ITNIT2") LIKE :s OR LOWER(t."WSTIT2") LIKE :s)')

    where_sql = " AND ".join(where)
    grouped_sql = f"""
        SELECT t."CMPIT2" AS cmp, t."BRNIT2" AS brn, t."DNOIT2" AS dno,
               MAX(t."IDTIT2") AS doc_date, MAX(TRIM(COALESCE(t."WSTIT2", ''))) AS cus_code,
               MAX(TRIM(COALESCE(c."TNMCM1", ''))) AS cus_name,
               MAX(TRIM(COALESCE(t."DESIT2", ''))) AS description,
               COUNT(*) AS line_count, COALESCE(SUM(t."AT1IT2"), 0) AS total_price,
               COALESCE(SUM(t."CT1IT2"), 0) AS total_cost,
               MAX(CASE WHEN t."STSIT2" = 'A' THEN 'A' ELSE 'I' END) AS status
        FROM iszdta."BIKIT2" t
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(c."CNOCM1") = TRIM(t."WSTIT2")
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

    vat_rate = get_asset_vat_rate(db)
    branch_names = load_branch_names(db, company_code)
    items = []
    for r in rows:
        tp = _d2(r["total_price"])
        tv = (tp * vat_rate / Decimal("100")).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        items.append({
            "doc_no": int(r["dno"] or 0),
            "branch_code": str(r["brn"] or "").strip(),
            "branch_name": branch_names.get(str(r["brn"] or "").strip(), ""),
            "doc_date": format_as400_date(r["doc_date"]),
            "raw_date": int(r["doc_date"] or 0),
            "customer_code": str(r["cus_code"] or "").strip(),
            "customer_name": str(r["cus_name"] or "").strip(),
            "description": str(r["description"] or "").strip(),
            "line_count": int(r["line_count"] or 0),
            "total_price": float(tp),
            "total_vat": float(tv),
            "total_cost": float(_d2(r["total_cost"])),
            "status": str(r["status"] or "A").strip(),
        })
    return {"company_code": company_code, "total": total, "page": page, "limit": limit, "items": items}


def get_glm330_voucher_detail(db: Session, company_code: str, branch_code: str, doc_no: int) -> Dict[str, Any]:
    rows = db.execute(text("""
        SELECT t.*, TRIM(a1."PD1AS1") AS asset_name,
               COALESCE(a2."ADPAS2", 0) AS sale_acc_dep,
               TRIM(COALESCE(c."TNMCM1", '')) AS cus_name,
               TRIM(COALESCE(c."TA1CM1", '')) AS cus_addr1,
               TRIM(COALESCE(c."TA2CM1", '')) AS cus_addr2
        FROM iszdta."BIKIT2" t
        LEFT JOIN LATERAL (
            SELECT "PD1AS1" FROM iszdta."BIKAS1" a
            WHERE a."CMPAS1" = t."CMPIT2" AND TRIM(a."BARAS1") = TRIM(t."ITNIT2")
            LIMIT 1
        ) a1 ON TRUE
        LEFT JOIN iszdta."BIKAS2" a2
            ON a2."CMPAS2" = t."CMPIT2" AND a2."BRNAS2" = t."BRNIT2"
           AND a2."RCDAS2" = :dcd AND a2."RSQAS2" = t."SEQIT2" AND a2."RDNAS2" = t."DNOIT2"
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(c."CNOCM1") = TRIM(t."WSTIT2")
        WHERE t."CMPIT2"=:cmp AND t."BRNIT2"=:brn AND TRIM(t."DCDIT2")=:dcd AND t."DNOIT2"=:dno
          AND MOD(CAST(t."SEQIT2" AS INTEGER), 10) = 0
        ORDER BY t."SEQIT2" ASC
    """), {"cmp": company_code, "brn": branch_code, "dcd": RCD_SALE, "dno": doc_no}).mappings().fetchall()
    if not rows:
        raise HTTPException(status_code=404, detail="ไม่พบใบสำคัญขายทรัพย์สินที่ระบุ")

    first = rows[0]
    raw_date = int(first["IDTIT2"] or 0)
    yar, prd = raw_date // 10000, (raw_date % 10000) // 100
    branch_names = load_branch_names(db, company_code)
    company_names = load_company_names(db)
    vat_rate = get_asset_vat_rate(db)

    lines = []
    tot_price = Decimal("0.00")
    for idx, r in enumerate(rows, start=1):
        cst = float(_d2(r["CT1IT2"]))
        dep = float(_d2(r["sale_acc_dep"]))
        price = float(_d2(r["AT1IT2"]))
        nbv = round(max(0.0, cst - dep), 2)
        tot_price += _d2(price)
        lines.append({
            "rrn": idx,
            "seq": int(r["SEQIT2"] or 0),
            "status": str(r["STSIT2"] or "A").strip(),
            "barcode": str(r["ITNIT2"] or "").strip(),
            "asset_name": str(r["asset_name"] or r["ITNIT2"] or "").strip(),
            "cost": cst,
            "acc_dep": dep,
            "nbv": nbv,
            "sale_price": price,
            "gain_loss": round(price - nbv, 2),
        })

    tot_vat = (tot_price * vat_rate / Decimal("100")).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    can_cancel, cancel_reason = _check_sale_cancel_locks(db, yar, company_code, branch_code, doc_no)
    is_active = any(l["status"] == "A" for l in lines)
    gl_lines = load_gl_voucher_lines(db, yar, company_code, branch_code, prd, doc_no, ref_dcd=RCD_SALE, gl_dcd=GL_DCD_SALE)

    return {
        "header": {
            "doc_no": doc_no,
            "company_code": company_code,
            "company_name": company_names.get(company_code, ""),
            "branch_code": branch_code,
            "branch_name": branch_names.get(branch_code, ""),
            "doc_date": format_as400_date(raw_date),
            "period": f"{prd:02d}/{yar:02d}",
            "customer_code": str(first["WSTIT2"] or "").strip(),
            "customer_name": str(first["cus_name"] or "").strip(),
            "customer_address1": str(first["cus_addr1"] or "").strip(),
            "customer_address2": str(first["cus_addr2"] or "").strip(),
            "description": str(first["DESIT2"] or "").strip(),
            "description1": str(first["NA1IT2"] or "").strip(),
            "description2": str(first["NA2IT2"] or "").strip(),
            "vat_rate": float(vat_rate),
            "total_price": float(tot_price),
            "total_vat": float(tot_vat),
            "grand_total": float(tot_price + tot_vat),
            "status": "A" if is_active else "I",
            "can_cancel": can_cancel and is_active,
            "cancel_block_reason": cancel_reason if is_active else "เอกสารถูกยกเลิกแล้ว",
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

    cus_c = (req.customer_code or "").strip()
    if not cus_c:
        raise HTTPException(status_code=400, detail={"message": "กรุณาระบุรหัสผู้ซื้อ / ลูกค้า", "field": "customer_code"})
    cus_row = db.execute(text("""
        SELECT TRIM("CNOCM1") AS code, TRIM("TNMCM1") AS name,
               COALESCE("REGCM1", '') AS reg, COALESCE("ARECM1", '') AS are,
               COALESCE("SUBCM1", '') AS sub, COALESCE("AMPCM1", '') AS amp,
               COALESCE("CTPCM1", '') AS ctp, COALESCE("CPSCM1", '') AS cps
        FROM iszdta."BIKCM1" WHERE TRIM("CNOCM1") = :c LIMIT 1
    """), {"c": cus_c}).mappings().fetchone()
    if not cus_row:
        raise HTTPException(status_code=400, detail={"message": f"ไม่พบรหัสผู้ซื้อ / ลูกค้า ({cus_c})", "field": "customer_code"})

    if not req.lines:
        raise HTTPException(status_code=400, detail={"message": "กรุณาเลือกรายการทรัพย์สินอย่างน้อย 1 รายการ", "field": "lines"})
    if len(req.lines) > 20:
        raise HTTPException(status_code=400, detail={"message": "บันทึกได้สูงสุด 20 รายการต่อ 1 ใบสำคัญ", "field": "lines"})

    branch_names = load_branch_names(db, cmp_c)
    if brn_c not in branch_names:
        raise HTTPException(status_code=400, detail={"message": "ไม่พบรหัสสาขา", "field": "branch_code"})

    vat_rate = get_asset_vat_rate(db)
    seen = set()
    computed_lines: List[Dict[str, Any]] = []
    gl_lines: List[Dict[str, Any]] = []
    d1 = (req.description or "").strip()[:30]
    d2 = (getattr(req, "description1", "") or "").strip()[:30]
    narr_base = (f"{d1} {d2}".strip() or "ขายทรัพย์สินถาวร")[:60]

    acc_ar = "051900"
    acc_gain = "860700"
    acc_vat = "542000"
    acc_loss = "960502"
    acc_ar_name = lookup_account_name(db, cmp_c, acc_ar)
    acc_gain_name = lookup_account_name(db, cmp_c, acc_gain)
    acc_vat_name = lookup_account_name(db, cmp_c, acc_vat)
    acc_loss_name = lookup_account_name(db, cmp_c, acc_loss)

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

        sale_price_d = _d2(ln.sale_price)
        if sale_price_d < Decimal("0.00"):
            raise HTTPException(status_code=400, detail={"message": f"รายการที่ {idx}: ราคาขายต้องไม่ติดลบ", "field": "lines"})

        wdepr_d = simulate_accumulated_depreciation(db, cmp_c, brn_c, grp, typ, ser, eidt_num)
        cost_d = _d2(snap["cost"])
        if sale_price_d == Decimal("0.00") and cost_d == Decimal("0.00"):
            raise HTTPException(status_code=400, detail={"message": f"รายการที่ {idx}: ราคาขายและราคาทุนต้องไม่เป็น 0 พร้อมกัน", "field": "lines"})

        vat_d = (sale_price_d * vat_rate / Decimal("100")).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        gross_d = sale_price_d + vat_d
        nbv_d = cost_d - wdepr_d
        gain_loss = float(sale_price_d - nbv_d)

        from_dep = parsed["dept_code"].zfill(2)[:2]
        pfx_dep = resolve_org_prefix(db, cmp_c, f"{brn_c}{from_dep}", f"{brn_c}00").strip()
        pfx_hq = resolve_org_prefix(db, cmp_c, f"{brn_c}00", "0000").strip()

        g_d, s_d = grp[0], grp[1]
        acc_dep_code = f"{g_d}{s_d}0001"
        acc_cost_code = f"{g_d}{s_d}0000"
        acc_dep_name = lookup_account_name(db, cmp_c, acc_dep_code)
        acc_cost_name = lookup_account_name(db, cmp_c, acc_cost_code)

        # 6 GL lines per AS/400 GLM330 UPDGT1
        if gross_d > 0:
            gl_lines.append({"seq": len(gl_lines) + 1, "status": "A", "prefix": pfx_dep, "account_code": acc_ar, "account_name": acc_ar_name, "debit": float(gross_d), "credit": 0.0, "narration": narr_base, "ref_vendor": cus_c, "cheque_no": ""})
        if sale_price_d > 0:
            gl_lines.append({"seq": len(gl_lines) + 1, "status": "A", "prefix": pfx_hq, "account_code": acc_gain, "account_name": acc_gain_name, "debit": 0.0, "credit": float(sale_price_d), "narration": narr_base, "ref_vendor": cus_c, "cheque_no": ""})
        if vat_d > 0:
            gl_lines.append({"seq": len(gl_lines) + 1, "status": "A", "prefix": pfx_dep, "account_code": acc_vat, "account_name": acc_vat_name, "debit": 0.0, "credit": float(vat_d), "narration": narr_base, "ref_vendor": cus_c, "cheque_no": ""})

        # L4903-4905: if wdepr == 0 and cost >= 1, floor GL acc_dep to 1.00
        dep_gl = Decimal("1.00") if (wdepr_d == Decimal("0.00") and cost_d >= Decimal("1.00")) else wdepr_d
        loss_gl = max(Decimal("0.00"), cost_d - dep_gl)
        if dep_gl > cost_d:
            dep_gl = cost_d
            loss_gl = Decimal("0.00")
        if dep_gl > 0:
            gl_lines.append({"seq": len(gl_lines) + 1, "status": "A", "prefix": pfx_dep, "account_code": acc_dep_code, "account_name": acc_dep_name, "debit": float(dep_gl), "credit": 0.0, "narration": narr_base, "ref_vendor": cus_c, "cheque_no": ""})
        if loss_gl > 0:
            gl_lines.append({"seq": len(gl_lines) + 1, "status": "A", "prefix": pfx_hq, "account_code": acc_loss, "account_name": acc_loss_name, "debit": float(loss_gl), "credit": 0.0, "narration": narr_base, "ref_vendor": cus_c, "cheque_no": ""})
        if cost_d > 0:
            gl_lines.append({"seq": len(gl_lines) + 1, "status": "A", "prefix": pfx_hq, "account_code": acc_cost_code, "account_name": acc_cost_name, "debit": 0.0, "credit": float(cost_d), "narration": narr_base, "ref_vendor": cus_c, "cheque_no": ""})

        computed_lines.append({
            "rrn": idx,
            "barcode": parsed["barcode"],
            "group_code": grp,
            "type_code": typ,
            "serial_no": ser,
            "dept_code": from_dep,
            "asset_name": snap["desc1"] or typ,
            "cost": float(cost_d),
            "acc_dep": float(wdepr_d),
            "nbv": float(max(Decimal("0.00"), nbv_d)),
            "sale_price": float(sale_price_d),
            "vat_amount": float(vat_d),
            "gross_amount": float(gross_d),
            "gain_loss": round(gain_loss, 2),
            "snap": snap,
        })

    return {
        "yar": yar,
        "prd": prd,
        "doc_date_num": doc_date_num,
        "eidt_num": eidt_num,
        "vat_rate": float(vat_rate),
        "cus_row": dict(cus_row),
        "next_doc_no": peek_monthly_doc_no(db, yar, cmp_c, brn_c, RCD_SALE, prd),
        "lines": computed_lines,
        "gl_lines": gl_lines,
    }


def preview_glm330_voucher(db: Session, req: Any) -> Dict[str, Any]:
    edit_doc_no = getattr(req, "edit_doc_no", None)
    if edit_doc_no:
        cmp_c = (req.company_code or "99").strip()
        brn_c = (req.branch_code or "00").strip()
        try:
            _reverse_glm330_voucher_in_tx(db, cmp_c, brn_c, int(edit_doc_no), mark_inactive=False)
            db.flush()
            res = _validate_and_preview_lines(db, req)
            res["next_doc_no"] = int(edit_doc_no)
        finally:
            db.rollback()
    else:
        res = _validate_and_preview_lines(db, req)
    clean_lines = [{k: v for k, v in ln.items() if k != "snap"} for ln in res["lines"]]
    tot_price = round(sum(l["sale_price"] for l in clean_lines), 2)
    tot_vat = round(sum(l["vat_amount"] for l in clean_lines), 2)
    return {
        "next_doc_no": res["next_doc_no"],
        "doc_date": format_as400_date(res["doc_date_num"]),
        "vat_rate": res["vat_rate"],
        "lines": clean_lines,
        "gl_lines": res["gl_lines"],
        "total_cost": round(sum(l["cost"] for l in clean_lines), 2),
        "total_acc_dep": round(sum(l["acc_dep"] for l in clean_lines), 2),
        "total_price": tot_price,
        "total_vat": tot_vat,
        "grand_total": round(tot_price + tot_vat, 2),
        "total_gain_loss": round(sum(l["gain_loss"] for l in clean_lines), 2),
    }


def _write_glm330_voucher_rows(db: Session, req: Any, res: Dict[str, Any], dno: int) -> List[Dict[str, Any]]:
    cmp_c = (req.company_code or "99").strip()
    brn_c = (req.branch_code or "00").strip()
    yar, prd = res["yar"], res["prd"]
    doc_date_num, eidt_num = res["doc_date_num"], res["eidt_num"]
    cus_c = res["cus_row"]["code"]
    cus = res["cus_row"]
    rno_as2 = f"{yar:02d}/{dno}"
    dno_ref = f"604-{dno:06d}"
    desc = (req.description or "").strip()[:30]
    desc1 = (getattr(req, "description1", "") or "").strip()[:30]
    desc2 = (getattr(req, "description2", "") or "").strip()[:30]

    gl_to_write = req.gl_lines if getattr(req, "gl_lines", None) else res["gl_lines"]
    saved_gl = write_gl_voucher_lines(
        db, yar, cmp_c, brn_c, prd, dno, doc_date_num, RCD_SALE, gl_to_write, gl_dcd=GL_DCD_SALE
    )

    tot_price = Decimal("0.00")
    last_line = res["lines"][-1]
    for ln in res["lines"]:
        rrn = ln["rrn"]
        snap = ln["snap"]
        tot_price += _d2(ln["sale_price"])
        for seq_off, mov in ((0, "01"), (1, "02")):
            db.execute(text("""
                INSERT INTO iszdta."BIKIT2" (
                    "STSIT2", "CMPIT2", "BRNIT2", "ITNIT2", "SERIT2", "IDTIT2", "MOVIT2",
                    "DCDIT2", "DNOIT2", "SEQIT2", "DESIT2", "NA1IT2", "NA2IT2", "WSTIT2",
                    "QT1IT2", "QT2IT2", "AT1IT2", "AT2IT2", "CT1IT2", "UC1IT2", "UP1IT2", "UP2IT2", "PRTIT2", "USRIT2"
                ) VALUES (
                    'A', :cmp, :brn, :itn, :ser_bar, :idt, :mov,
                    :dcd, :dno, :seq, :des, :na1, :na2, :cus,
                    1, 0, :at1, 0, :cst, :cst, :ser, :ser, 'N', 'WEBUSER'
                )
            """), {
                "cmp": cmp_c, "brn": brn_c, "itn": ln["barcode"], "ser_bar": ln["barcode"] if seq_off == 1 else "",
                "idt": doc_date_num, "mov": mov, "dcd": RCD_SALE, "dno": dno,
                "seq": rrn * 10 + seq_off, "des": desc, "na1": desc1, "na2": desc2, "cus": cus_c,
                "at1": ln["sale_price"], "cst": ln["cost"], "ser": ln["serial_no"],
            })

        db.execute(text("""
            UPDATE iszdta."BIKAS2" SET "VUPAS2" = 'S'
            WHERE "CMPAS2"=:cmp AND "ASBAS2"=:grp AND "ASTAS2"=:typ AND "SERAS2"=:ser
              AND ("RCDAS2"='603' OR ("RCDAS2"='607' AND "AMPAS2"='RC'))
        """), {"cmp": cmp_c, "grp": ln["group_code"], "typ": ln["type_code"], "ser": ln["serial_no"]})

        wdepr = float(truncate_old_asset_bikas1(
            db, cmp_c, brn_c, ln["group_code"], ln["type_code"], ln["serial_no"], eidt_num, new_status=None
        ))

        db.execute(text("""
            INSERT INTO iszdta."BIKAS2" (
                "STSAS2", "CMPAS2", "BRNAS2", "DEPAS2", "RCDAS2", "RNOAS2", "RSQAS2", "RDVAS2",
                "VNOAS2", "AMPAS2", "RDCAS2", "RDNAS2", "RSEAS2", "RDTAS2",
                "ASBAS2", "ASTAS2", "SERAS2", "BARAS2", "STDAS2", "ENDAS2", "FDTAS2",
                "YARAS2", "TYPAS2", "CSTAS2", "ADPAS2", "ADTAS2", "SALAS2", "PD1AS2", "PD2AS2", "VUPAS2", "ABBAS2"
            ) VALUES (
                'A', :cmp, :brn, :dep, :rcd, :rno, :rsq, :rdv,
                :vno, 'IS', '428', :dno, 1, :rdt,
                :grp, :typ, :ser, :bar, :sdt, :eidt, :eidt,
                :yar, :tde, :cst, :adp, :adt, :sal, :pd1, :pd2, 'S', :abb
            )
        """), {
            "cmp": cmp_c, "brn": brn_c, "dep": "00", "rcd": RCD_SALE, "rno": rno_as2,
            "rsq": rrn * 10, "rdv": doc_date_num, "vno": snap["vendor_no"], "dno": dno, "rdt": doc_date_num,
            "grp": ln["group_code"], "typ": ln["type_code"], "ser": ln["serial_no"], "bar": ln["barcode"],
            "sdt": snap["start_date_num"] or doc_date_num, "eidt": eidt_num, "yar": snap["years"],
            "tde": snap["dep_type"], "cst": ln["cost"], "adp": wdepr, "adt": eidt_num, "sal": snap["salvage"],
            "pd1": snap["desc1"][:50], "pd2": snap["desc2"][:50], "abb": brn_c,
        })

    tot_vat = (tot_price * Decimal(str(res["vat_rate"])) / Decimal("100")).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    tot_ar = float(tot_price + tot_vat)

    # AR Receivable BIKAM1 (DCDAM1 = '112')
    db.execute(text("""
        INSERT INTO iszdta."BIKAM1" (
            "STSAM1", "YARAM1", "CNOAM1", "CMPAM1", "IDTAM1", "DCDAM1", "DNOAM1", "SEQAM1",
            "BRNAM1", "DEPAM1", "PRTAM1", "PRCAM1", "ATPAM1", "CYTAM1", "CYRAM1",
            "ACYAM1", "BCYAM1", "AMTAM1", "BALAM1", "REGAM1", "AREAM1", "SUBAM1", "AMPAM1", "CTPAM1",
            "SDTAM1", "FLGAM1", "ORDAM1", "DDTAM1"
        ) VALUES (
            'A', :yar, :cno, :cmp, :ddt, '112', :dno_ref, 0,
            :brn, '00', 'Y', 'U', 'D', 'BHT', 1,
            :ar, :ar, :ar, :ar, :reg, :are, :sub, :amp, :ctp,
            :ddt, 'Y', :dno, :ddt
        )
    """), {
        "yar": yar, "cno": cus_c, "cmp": cmp_c, "ddt": doc_date_num, "dno_ref": dno_ref,
        "brn": brn_c, "ar": tot_ar, "reg": cus["reg"][:1], "are": cus["are"][:1],
        "sub": cus["sub"][:1], "amp": cus["amp"][:2], "ctp": cus["ctp"][:2], "dno": dno,
    })

    # Sales VAT BIKSV1 (RCDSV1 = '112', BRN '02' -> '00')
    sv_brn = "00" if brn_c == "02" else brn_c
    db.execute(text("""
        INSERT INTO iszdta."BIKSV1" (
            "STSSV1", "YARSV1", "CMPSV1", "BRNSV1", "DEPSV1", "RCDSV1", "RNOSV1", "RSQSV1", "RDVSV1",
            "CNOSV1", "REGSV1", "ARESV1", "SUBSV1", "AMPSV1", "CTPSV1", "CPSSV1",
            "AGPSV1", "ASGSV1", "ATPSV1", "ARNSV1", "TNMSV1",
            "SDTSV1", "TTPSV1", "RDCSV1", "RDNSV1", "RSESV1", "RDTSV1", "DDTSV1",
            "SHPSV1", "SBNSV1", "PRDSV1", "CYTSV1", "CYRSV1",
            "AC1SV1", "AC2SV1", "AT1SV1", "AT2SV1", "VATSV1", "VTESV1", "VPCSV1", "VAMSV1", "VUPSV1", "PRTSV1"
        ) VALUES (
            'A', :yar, :cmp, :sv_brn, '00', '112', :dno_ref, 1, :ddt,
            :cno, :reg, :are, :sub, :amp, :ctp, :cps,
            '5', '4', '20', '00 ', :tnm,
            :ddt, 'C', '604', :dno, 1, :ddt, :ddt,
            :cmp, :brn, :prd_bar, 'BHT', 1,
            :tp, 0, :tp, 0, 'Y', '5', :vpc, :tvat, 'N', 'N'
        )
    """), {
        "yar": yar, "cmp": cmp_c, "sv_brn": sv_brn, "dno_ref": dno_ref, "ddt": doc_date_num,
        "cno": cus_c, "reg": cus["reg"][:1], "are": cus["are"][:1], "sub": cus["sub"][:1],
        "amp": cus["amp"][:2], "ctp": cus["ctp"][:2], "cps": cus["cps"][:4],
        "tnm": last_line["asset_name"][:40], "dno": dno, "brn": brn_c, "prd_bar": last_line["barcode"][:20],
        "tp": float(tot_price), "vpc": float(res["vat_rate"]), "tvat": float(tot_vat),
    })

    return saved_gl


def create_glm330_voucher(db: Session, req: Any) -> Dict[str, Any]:
    res = _validate_and_preview_lines(db, req)
    cmp_c = (req.company_code or "99").strip()
    brn_c = (req.branch_code or "00").strip()
    dno = allocate_monthly_doc_no(db, res["yar"], cmp_c, brn_c, RCD_SALE, res["prd"])
    saved_gl = _write_glm330_voucher_rows(db, req, res, dno)
    db.commit()
    return {
        "status": "success",
        "doc_no": dno,
        "message": f"บันทึกใบสำคัญขายทรัพย์สินเลขที่ {dno} ({len(res['lines'])} รายการ) และลงบัญชีแยกประเภทเรียบร้อยแล้ว",
        "gl_lines": saved_gl,
    }


def _reverse_glm330_voucher_in_tx(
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
    """), {"cmp": company_code, "brn": branch_code, "dcd": RCD_SALE, "dno": doc_no}).mappings().fetchall()
    if not rows:
        raise HTTPException(status_code=404, detail="ไม่พบใบสำคัญขายทรัพย์สินที่ระบุ")

    active_rows = [r for r in rows if str(r["STSIT2"] or "A").strip() == "A"]
    if not mark_inactive and not active_rows:
        raise HTTPException(status_code=400, detail="ไม่สามารถแก้ไขเอกสารที่ถูกยกเลิกแล้ว")

    raw_date = int(rows[0]["IDTIT2"] or 0)
    if not mark_inactive:
        check_asset_lock_date(db, raw_date)
    yar, prd = raw_date // 10000, (raw_date % 10000) // 100
    can_cancel, reason = _check_sale_cancel_locks(db, yar, company_code, branch_code, doc_no)
    if not can_cancel:
        raise HTTPException(status_code=400, detail=reason or "ไม่สามารถแก้ไขหรือยกเลิกใบขายทรัพย์สินได้")

    rno_as2 = f"{yar:02d}/{doc_no}"
    dno_ref = f"604-{doc_no:06d}"
    sv_brn = "00" if branch_code == "02" else branch_code

    if mark_inactive:
        db.execute(text("""
            UPDATE iszdta."BIKIT2" SET "STSIT2" = 'I'
            WHERE "CMPIT2"=:cmp AND "BRNIT2"=:brn AND TRIM("DCDIT2")=:dcd AND "DNOIT2"=:dno
        """), {"cmp": company_code, "brn": branch_code, "dcd": RCD_SALE, "dno": doc_no})
    else:
        db.execute(text("""
            DELETE FROM iszdta."BIKIT2"
            WHERE "CMPIT2"=:cmp AND "BRNIT2"=:brn AND TRIM("DCDIT2")=:dcd AND "DNOIT2"=:dno
        """), {"cmp": company_code, "brn": branch_code, "dcd": RCD_SALE, "dno": doc_no})

    delete_gl_voucher_lines(db, yar, company_code, branch_code, prd, doc_no, ref_dcd=RCD_SALE, gl_dcd=GL_DCD_SALE)

    db.execute(text("""
        DELETE FROM iszdta."BIKAM1"
        WHERE "YARAM1"=:yar AND "CMPAM1"=:cmp AND "BRNAM1"=:brn AND "DCDAM1"='112'
          AND TRIM("DNOAM1")=:dno_ref AND "SEQAM1"=0
    """), {"yar": yar, "cmp": company_code, "brn": branch_code, "dno_ref": dno_ref})

    db.execute(text("""
        DELETE FROM iszdta."BIKSV1"
        WHERE "YARSV1"=:yar AND "CMPSV1"=:cmp AND "BRNSV1" IN (:brn, :sv_brn)
          AND "RCDSV1"='112' AND TRIM("RNOSV1")=:dno_ref AND "RSQSV1"=1
    """), {"yar": yar, "cmp": company_code, "brn": branch_code, "sv_brn": sv_brn, "dno_ref": dno_ref})

    for r in active_rows:
        p = parse_asset_barcode(str(r["ITNIT2"] or ""))

        db.execute(text("""
            DELETE FROM iszdta."BIKAS2"
            WHERE "CMPAS2"=:cmp AND "BRNAS2"=:brn AND "RCDAS2"=:rcd AND TRIM("RNOAS2")=:rno
        """), {"cmp": company_code, "brn": branch_code, "rcd": RCD_SALE, "rno": rno_as2})

        db.execute(text("""
            UPDATE iszdta."BIKAS2" SET "VUPAS2" = 'N', "ENDAS2" = "FDTAS2", "NDYAS2" = 0
            WHERE "CMPAS2"=:cmp AND "ASBAS2"=:grp AND "ASTAS2"=:typ AND "SERAS2"=:ser
              AND ("RCDAS2"='603' OR ("RCDAS2"='607' AND "AMPAS2"='RC'))
        """), {"cmp": company_code, "grp": p["group_code"], "typ": p["type_code"], "ser": p["serial_no"]})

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


def update_glm330_voucher(db: Session, doc_no: int, req: Any) -> Dict[str, Any]:
    cmp_c = (req.company_code or "99").strip()
    brn_c = (req.branch_code or "00").strip()
    _reverse_glm330_voucher_in_tx(db, cmp_c, brn_c, doc_no, mark_inactive=False)
    db.flush()
    res = _validate_and_preview_lines(db, req)
    saved_gl = _write_glm330_voucher_rows(db, req, res, doc_no)
    db.commit()
    return {
        "status": "success",
        "doc_no": doc_no,
        "message": f"แก้ไขใบสำคัญขายทรัพย์สินเลขที่ {doc_no} ({len(res['lines'])} รายการ) และอัปเดตรายการบัญชีเรียบร้อยแล้ว",
        "gl_lines": saved_gl,
    }


def cancel_glm330_voucher(db: Session, company_code: str, branch_code: str, doc_no: int) -> Dict[str, Any]:
    _reverse_glm330_voucher_in_tx(db, company_code, branch_code, doc_no, mark_inactive=True)
    db.commit()
    return {"status": "success", "message": f"ยกเลิกใบสำคัญขายทรัพย์สินเลขที่ {doc_no} และคืนสถานะทรัพย์สินพร้อมลบลูกหนี้ ภาษีขาย และรายการบัญชีเรียบร้อยแล้ว"}
