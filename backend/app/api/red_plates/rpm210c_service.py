"""
Service layer for RPM210C — Red Plate Deposit Receipt.
Writes atomically across BIKNB1('421'), BIKRT7('176'/'171'), BIKRT4('176'/'171'),
BIKYM4('120'/'175'), BIKRM1, BIKRM2('171'), BIKSV1('115'), GSKGT1/GSKGMM('421'),
and BIKYM1('602' on cancel) / BIKAM1('112' optional Tax Link).
"""
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional, Tuple
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.api.red_plates.red_common import (
    check_lock_date,
    ddmmyy_to_yymmdd,
    delete_dual_gl,
    f,
    fmt_doc,
    get_lock_date_ymd,
    gregorian_ymd_today,
    i,
    insert_dual_gl,
    load_bikcde_map,
    load_customer_cache,
    lookup_gskac1,
    next_biknb1_doc_no,
    peek_biknb1_doc_no,
    s,
    validate_yymmdd,
    yymmdd_to_ddmmyy,
)
from app.api.red_plates.rpm210c_print_service import (
    build_crm222_payload,
    parse_filter_date,
    resolve_customer_extended,
    resolve_order_vehicle,
    select_latest_rt7_batch,
)
from app.api.red_plates.rpm210c_schemas import (
    PAYMENT_METHOD_LABELS,
    Rpm210GlPreviewRequest,
    Rpm210SaveRequest,
)


def _fetch_ym4_120_map(db: Session) -> Dict[Tuple[int, str, str, int], Tuple[float, float]]:
    """Map (yar, cmp, brn, dno) -> (AMTYM4, BALYM4) for active BIKYM4 DCD='120' SEQ=0."""
    rows = db.execute(text("""
        SELECT "YARYM4", TRIM("CMPYM4"), TRIM("BRNYM4"), "DNOYM4",
               COALESCE("AMTYM4", 0), COALESCE("BALYM4", 0)
        FROM iszdta."BIKYM4"
        WHERE TRIM("DCDYM4") = '120' AND COALESCE("SEQYM4", 0) = 0
          AND COALESCE(TRIM("STSYM4"), '') != 'I'
    """)).fetchall()
    return {(i(r[0]), s(r[1]), s(r[2]), i(r[3])): (round(f(r[4]), 2), round(f(r[5]), 2)) for r in rows}


def list_receipts(
    db: Session,
    *,
    company_code: Optional[str] = "ALL",
    branch_code: Optional[str] = "ALL",
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    status_filter: Optional[str] = "ALL",
    action_filter: Optional[str] = "ALL",
    payment_method: Optional[str] = "ALL",
    search: Optional[str] = None,
    limit: int = 500,
    offset: int = 0,
) -> Dict[str, Any]:
    """List Red Plate Deposit Receipts from BIKRT7('176'/'171') + BIKYM4('120')."""
    conds = ['TRIM("DCDRT7") IN (\'176\', \'171\')']
    params: Dict[str, Any] = {}
    if company_code and company_code.upper() not in ("ALL", ""):
        conds.append('TRIM("CMPRT7") = :cmp')
        params["cmp"] = s(company_code)
    if branch_code and branch_code.upper() not in ("ALL", ""):
        conds.append('TRIM("BRNRT7") = :brn')
        params["brn"] = s(branch_code)
    f_ymd = parse_filter_date(date_from)
    t_ymd = parse_filter_date(date_to)
    if f_ymd:
        conds.append('"IDTRT7" >= :f_ymd')
        params["f_ymd"] = f_ymd
    if t_ymd:
        conds.append('"IDTRT7" <= :t_ymd')
        params["t_ymd"] = t_ymd
    if payment_method and payment_method.upper() not in ("ALL", ""):
        conds.append('TRIM(COALESCE("NTYRT7", \'\')) = :pm')
        params["pm"] = s(payment_method)

    rows = db.execute(text(f"""
        SELECT TRIM(COALESCE("STSRT7", '')) AS sts, "YARRT7" AS yar,
               TRIM("CMPRT7") AS cmp, TRIM("BRNRT7") AS brn,
               TRIM(COALESCE("CNORT7", '')) AS cno, TRIM(COALESCE("REGRT7", '')) AS reg,
               "RGNRT7" AS rgn, TRIM(COALESCE("PRVRT7", '')) AS prv,
               "RORRT7" AS ror, TRIM(COALESCE("DEPRT7", '01')) AS dep,
               "IDTRT7" AS idt, TRIM("DCDRT7") AS dcd,
               "DNORT7" AS dno, "SEQRT7" AS seq, COALESCE("AMTRT7", 0) AS amt,
               "DDTRT7" AS ddt, TRIM(COALESCE("PINRT7", '')) AS pin,
               TRIM(COALESCE("BAKRT7", '')) AS bak, TRIM(COALESCE("NOTRT7", '')) AS not_no,
               TRIM(COALESCE("NTYRT7", '1')) AS nty, TRIM(COALESCE("NARRT7", '')) AS nar
        FROM iszdta."BIKRT7"
        WHERE {" AND ".join(conds)}
        ORDER BY "IDTRT7" DESC, "DNORT7" DESC, "DCDRT7" DESC, "SEQRT7" ASC
    """), params).mappings().fetchall()

    grouped: Dict[Tuple[int, str, str, int], List[Any]] = {}
    for r in rows:
        grouped.setdefault((i(r["yar"]), s(r["cmp"]), s(r["brn"]), i(r["dno"])), []).append(r)

    ym4_map = _fetch_ym4_120_map(db)
    cm_map = load_bikcde_map(db, "CM")
    bn_map = load_bikcde_map(db, "BN")
    bk_map = load_bikcde_map(db, "BK")
    resolve_cust = load_customer_cache(db)
    ser_rows = db.execute(text("""
        SELECT "YARYM4", TRIM("CMPYM4"), TRIM("BRNYM4"), "DNOYM4", TRIM(COALESCE("SERYM4", ''))
        FROM iszdta."BIKYM4" WHERE TRIM("DCDYM4") = '120' AND COALESCE("SEQYM4", 0) = 0
    """)).fetchall()
    ser_map = {(i(r[0]), s(r[1]), s(r[2]), i(r[3])): s(r[4]) for r in ser_rows}
    om_yr_rows = db.execute(text("""
        SELECT TRIM("CMPOM5"), TRIM("BRNOM5"), "ORDOM5", MAX("YAROM5")
        FROM iszdta."BIKOM5"
        WHERE TRIM("DCDOM5") = '102' AND COALESCE("SEQOM5", 0) = 0
        GROUP BY 1, 2, 3
    """)).fetchall()
    om_yr_map = {(s(r[0]), s(r[1]), i(r[2])): i(r[3]) for r in om_yr_rows}

    q = s(search).lower()
    st_f = s(status_filter).upper() or "ALL"
    act_f = s(action_filter).upper() or "ALL"
    all_items: List[Dict[str, Any]] = []
    act_cnt = can_cnt = edit_cnt = 0
    tot_amt = act_amt = 0.0

    for key, grp in grouped.items():
        yar, cmp_c, brn_c, dno = key
        active_rows = [r for r in grp if s(r["sts"]) != "I"]
        is_active = len(active_rows) > 0
        if st_f == "A" and not is_active:
            continue
        if st_f == "I" and is_active:
            continue
        use_rows = select_latest_rt7_batch(grp)
        hdrs = [r for r in use_rows if s(r["dcd"]) == "176"]
        dtls = [r for r in use_rows if s(r["dcd"]) == "171"]
        h = hdrs[0] if hdrs else use_rows[0]

        cno = s(h["cno"])
        cust_nm = resolve_cust(cno, brn_c).get("name", "") or cno
        plates = [f"{s(d['reg'])}-{i(d['rgn'])}" for d in (dtls or [h]) if s(d["reg"]) or i(d["rgn"])]
        plates_summary = ", ".join(plates) if plates else "-"
        chassis = ser_map.get(key, "")
        ror = i(h["ror"])
        not_no = s(h["not_no"])
        hay = f"{dno} {dno:06d} {cno} {cust_nm} {ror} {ror:06d} {not_no} {plates_summary} {chassis}".lower()
        if q and q not in hay:
            continue

        amt = round(f(h["amt"]), 2)
        ym4_val = ym4_map.get(key)
        bal = ym4_val[1] if ym4_val is not None else 0.0
        is_editable = is_active and ym4_val is not None and abs(ym4_val[0] - ym4_val[1]) < 0.005
        is_cancellable = is_editable
        if act_f == "EDITABLE" and not is_editable:
            continue
        if act_f == "VIEW_ONLY" and is_editable:
            continue
        nty = s(h["nty"]) or "1"
        bak = s(h["bak"])
        status_flag = "A" if is_active else "I"
        status_text = "ปกติ" if is_active else "ยกเลิก"
        status_label = "ยกเลิก" if not is_active else ("ปกติ (ยังไม่คืนมัดจำ)" if is_editable else "ปกติ (คืน/ตัดยอดแล้ว)")

        tot_amt = round(tot_amt + amt, 2)
        if is_active:
            act_cnt += 1
            act_amt = round(act_amt + amt, 2)
            if is_editable:
                edit_cnt += 1
        else:
            can_cnt += 1

        all_items.append({
            "yar": yar,
            "company_code": cmp_c,
            "company_name": cm_map.get(cmp_c, {}).get("tnm", cmp_c),
            "branch_code": brn_c,
            "branch_name": bn_map.get(f"{cmp_c}{brn_c}", {}).get("tnm", brn_c),
            "department": s(h["dep"]) or "01",
            "doc_no": dno,
            "doc_no_fmt": fmt_doc(dno),
            "receipt_date": yymmdd_to_ddmmyy(h["idt"]),
            "receipt_date_ymd": i(h["idt"]),
            "order_year": om_yr_map.get((cmp_c, brn_c, ror), yar),
            "order_no": ror,
            "order_no_fmt": fmt_doc(ror) if ror > 0 else "",
            "customer_code": cno,
            "customer_name": cust_nm,
            "chassis_no": chassis,
            "payment_method": nty,
            "payment_method_label": PAYMENT_METHOD_LABELS.get(nty, nty),
            "bank_code": bak,
            "bank_name": bk_map.get(bak, {}).get("tnm", bak),
            "cheque_no": not_no,
            "cheque_date": yymmdd_to_ddmmyy(h["ddt"]) if nty in ("2", "3") else "",
            "pay_in_type": s(h["pin"]),
            "amount": amt,
            "balance_amount": bal,
            "remark": s(h["nar"]),
            "status_flag": status_flag,
            "status_text": status_text,
            "status_label": status_label,
            "plates_summary": plates_summary,
            "plate_count": len(dtls) if dtls else (1 if plates else 0),
            "is_editable": is_editable,
            "is_cancellable": is_cancellable,
            "can_reprint": True,
        })

    total = len(all_items)
    sliced = all_items[offset: offset + limit]
    return {
        "items": sliced,
        "total": total,
        "total_amount": tot_amt,
        "summary": {
            "total_count": total,
            "active_count": act_cnt,
            "cancelled_count": can_cnt,
            "editable_count": edit_cnt,
            "total_amount": tot_amt,
            "active_amount": act_amt,
        },
        "limit": limit,
        "offset": offset,
    }



def get_next_doc(
    db: Session,
    company_code: str,
    branch_code: str,
    period_mm: int,
    period_yy: int,
) -> Dict[str, Any]:
    """Peek next monthly doc number from BIKNB1 (DCD='421') without incrementing."""
    nxt = peek_biknb1_doc_no(db, period_yy, s(company_code), s(branch_code), "421", period_mm)
    lock_ymd, lock_str = get_lock_date_ymd(db, dcd="421")
    return {
        "doc_no": nxt,
        "doc_no_fmt": fmt_doc(nxt),
        "period_mm": period_mm,
        "period_yy": period_yy,
        "lock_date": lock_str,
        "lock_date_ymd": lock_ymd or 0,
    }


def get_receipt_detail(
    db: Session,
    yar: int,
    cmp_c: str,
    brn_c: str,
    dno: int,
) -> Dict[str, Any]:
    """Load full receipt header, plates, GL lines, customer/vehicle info, and lock flags."""
    cmp_c, brn_c = s(cmp_c), s(brn_c)
    rows = db.execute(text("""
        SELECT TRIM(COALESCE("STSRT7", '')) AS sts, "YARRT7" AS yar,
               TRIM("CMPRT7") AS cmp, TRIM("BRNRT7") AS brn,
               TRIM(COALESCE("CNORT7", '')) AS cno, TRIM(COALESCE("REGRT7", '')) AS reg,
               "RGNRT7" AS rgn, TRIM(COALESCE("PRVRT7", '')) AS prv,
               "RORRT7" AS ror, TRIM(COALESCE("DEPRT7", '01')) AS dep,
               "IDTRT7" AS idt, TRIM("DCDRT7") AS dcd, "DNORT7" AS dno, "SEQRT7" AS seq,
               COALESCE("AMTRT7", 0) AS amt, "DDTRT7" AS ddt,
               TRIM(COALESCE("PINRT7", '')) AS pin, TRIM(COALESCE("BAKRT7", '')) AS bak,
               TRIM(COALESCE("NOTRT7", '')) AS not_no, TRIM(COALESCE("NTYRT7", '1')) AS nty,
               TRIM(COALESCE("NARRT7", '')) AS nar
        FROM iszdta."BIKRT7"
        WHERE "YARRT7" = :yar AND TRIM("CMPRT7") = :cmp AND TRIM("BRNRT7") = :brn
          AND "DNORT7" = :dno AND TRIM("DCDRT7") IN ('176', '171')
        ORDER BY "SEQRT7" ASC
    """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno}).mappings().fetchall()
    if not rows:
        raise HTTPException(status_code=404, detail="ไม่พบใบรับเงินมัดจำป้ายแดง")

    active_rows = [r for r in rows if s(r["sts"]) != "I"]
    is_active = len(active_rows) > 0
    use_rows = select_latest_rt7_batch(rows)
    hdrs = [r for r in use_rows if s(r["dcd"]) == "176"]
    dtls = [r for r in use_rows if s(r["dcd"]) == "171"]
    h = hdrs[0] if hdrs else use_rows[0]

    ym4_row = db.execute(text("""
        SELECT COALESCE("AMTYM4", 0), COALESCE("BALYM4", 0), TRIM(COALESCE("SERYM4", ''))
        FROM iszdta."BIKYM4"
        WHERE "YARYM4" = :yar AND TRIM("CMPYM4") = :cmp AND TRIM("BRNYM4") = :brn
          AND TRIM("DCDYM4") = '120' AND "DNOYM4" = :dno AND COALESCE("SEQYM4", 0) = 0
          AND COALESCE(TRIM("STSYM4"), '') != 'I'
        LIMIT 1
    """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno}).fetchone()

    ym4_ok = ym4_row is not None and abs(round(f(ym4_row[0]), 2) - round(f(ym4_row[1]), 2)) < 0.005
    is_editable = is_active and ym4_ok
    is_cancellable = is_editable
    lock_reason = ""
    if not is_active:
        lock_reason = "เอกสารนี้ถูกยกเลิกแล้ว"
    elif not ym4_row:
        lock_reason = "ไม่พบยอดคงเหลือเงินมัดจำที่ใช้งานได้ ไม่สามารถแก้ไขหรือยกเลิกได้"
    elif not ym4_ok:
        lock_reason = "ยอดเงินมัดจำถูกคืนหรือนำไปตัดยอดแล้ว ไม่สามารถแก้ไขหรือยกเลิกได้"

    cm_map = load_bikcde_map(db, "CM")
    bn_map = load_bikcde_map(db, "BN")
    bk_map = load_bikcde_map(db, "BK")
    ac_map = load_bikcde_map(db, "AC")
    dp_map = load_bikcde_map(db, "DP")

    cno = s(h["cno"])
    cust = resolve_customer_extended(db, cno, brn_c)
    ov = resolve_order_vehicle(db, cmp_c, brn_c, yar, i(h["ror"]), cno)

    plates = []
    for d in (dtls or [h]):
        dep = s(d["dep"]) or "01"
        prv = s(d["prv"]) or "01"
        pfx = s(d["reg"])
        pno = i(d["rgn"])
        plates.append({
            "seq": i(d["seq"]),
            "department": dep,
            "department_name": dp_map.get(dep, {}).get("tnm", dep),
            "province_code": prv,
            "province_name": ac_map.get(prv, {}).get("tnm", prv),
            "plate_prefix": pfx,
            "plate_no": pno,
            "full_plate": f"{pfx}-{pno}" if pfx or pno else "-",
            "amount": round(f(d["amt"]), 2),
        })

    idt_ymd = i(h["idt"])
    idt_yy = idt_ymd // 10000 if idt_ymd > 0 else yar
    idt_mm = (idt_ymd // 100) % 100 if idt_ymd > 0 else 1
    gl_rows_clean = db.execute(text("""
        SELECT g."SEQGT1" AS seq, TRIM(COALESCE(g."PFXGT1", '')) AS pfx,
               TRIM(COALESCE(g."AGPGT1", '')) || TRIM(COALESCE(g."ASGGT1", '')) ||
               TRIM(COALESCE(g."ATPGT1", '')) || TRIM(COALESCE(g."ARNGT1", '')) AS acct_code,
               TRIM(COALESCE(g."CHQGT1", '')) AS chq, TRIM(COALESCE(g."DCRGT1", 'D')) AS dcr,
               COALESCE(g."AMTGT1", 0) AS amt, TRIM(COALESCE(g."NARGT1", '')) AS nar,
               TRIM(COALESCE(g."STSGT1", 'A')) AS sts, TRIM(COALESCE(g."LNKGT1", 'N')) AS lnk
        FROM iszdta."GSKGT1" g
        WHERE g."YARGT1" = :yar AND TRIM(g."CMPGT1") = :cmp AND TRIM(g."BRNGT1") = :brn
          AND g."PRDGT1" = :prd AND TRIM(g."DCDGT1") = '421' AND g."DNOGT1" = :dno
          AND COALESCE(TRIM(g."STSGT1"), '') != 'I'
        ORDER BY g."SEQGT1" ASC
    """), {"yar": idt_yy, "cmp": cmp_c, "brn": brn_c, "prd": idt_mm, "dno": dno}).mappings().fetchall()

    gl_lines = []
    for g in gl_rows_clean:
        ac = s(g["acct_code"])
        ac_info = lookup_gskac1(db, cmp_c, ac)
        dcr = s(g["dcr"]).upper() or "D"
        amt_v = round(f(g["amt"]), 2)
        gl_lines.append({
            "seq": i(g["seq"]),
            "prefix": s(g["pfx"]),
            "acct_code": ac,
            "acct_name": ac_info["thai_name"] if ac_info else ac,
            "cheque_no": s(g["chq"]),
            "dcr": dcr,
            "debit_amount": amt_v if dcr == "D" else 0.0,
            "credit_amount": amt_v if dcr == "C" else 0.0,
            "narration": s(g["nar"]),
            "status": s(g["sts"]) or "A",
            "tax_link": s(g["lnk"]) or "N",
        })

    tl_row = db.execute(text("""
        SELECT TRIM(COALESCE("BRNSV1", '')) AS brn, TRIM(COALESCE("DEPSV1", '')) AS dep,
               TRIM(COALESCE("RCDSV1", '')) AS rcd, TRIM(COALESCE("RNOSV1", '')) AS rno,
               "RDVSV1" AS rdv, TRIM(COALESCE("SERSV1", '')) AS ser,
               TRIM(COALESCE("CNOSV1", '')) AS cno,
               TRIM(COALESCE("AGPSV1", '')) || TRIM(COALESCE("ASGSV1", '')) ||
               TRIM(COALESCE("ATPSV1", '')) || TRIM(COALESCE("ARNSV1", '')) AS acct_code,
               TRIM(COALESCE("TNMSV1", '')) AS tnm,
               TRIM(COALESCE("CYTSV1", 'BHT')) AS cyt, COALESCE("CYRSV1", 1) AS cyr,
               COALESCE("AC1SV1", 0) AS ac1, TRIM(COALESCE("VATSV1", 'Y')) AS vat_f,
               TRIM(COALESCE("VTESV1", '1')) AS vte, COALESCE("VAMSV1", 0) AS vam
        FROM iszdta."BIKSV1"
        WHERE "YARSV1" = :yar AND TRIM("CMPSV1") = :cmp
          AND TRIM(COALESCE("RDCSV1", '')) = '421' AND "RDNSV1" = :dno
          AND COALESCE(TRIM("STSSV1"), '') != 'I'
        ORDER BY "RSQSV1" ASC
        LIMIT 1
    """), {"yar": yar, "cmp": cmp_c, "dno": dno}).mappings().first()
    tax_link_item = None
    if tl_row:
        rcd_v = s(tl_row["rcd"])
        pur_rev = {"602": "1", "231": "2", "251": "3", "601": "4"}
        sal_rev = {"112": "1", "131": "2", "151": "3", "111": "4"}
        is_pur = rcd_v in pur_rev
        l_type = "1" if is_pur else "2"
        rec_c = pur_rev.get(rcd_v, sal_rev.get(rcd_v, "4"))
        tax_link_item = {
            "link_type": l_type, "tax_type": l_type, "record_code": rec_c,
            "tax_inv_no": s(tl_row["rno"]), "tax_inv_date": yymmdd_to_ddmmyy(tl_row["rdv"]),
            "vendor_or_cust": s(tl_row["cno"]), "division": s(tl_row["brn"]) or brn_c,
            "department": s(tl_row["dep"]) or "01", "acct_code": s(tl_row["acct_code"]),
            "acct_name": s(tl_row["tnm"]), "currency_code": s(tl_row["cyt"]) or "BHT",
            "currency_rate": round(f(tl_row["cyr"]) or 1.0, 4),
            "amount": round(f(tl_row["ac1"]), 2), "vat_flag": s(tl_row["vat_f"]) or "Y",
            "vat_type": s(tl_row["vte"]) or "1", "vat_amount": round(f(tl_row["vam"]), 2),
            "description": s(tl_row["tnm"]), "chassis_no": s(tl_row["ser"]),
        }

    nty = s(h["nty"]) or "1"
    bak = s(h["bak"])
    return {
        "yar": yar,
        "company_code": cmp_c,
        "company_name": cm_map.get(cmp_c, {}).get("tnm", cmp_c),
        "branch_code": brn_c,
        "branch_name": bn_map.get(f"{cmp_c}{brn_c}", {}).get("tnm", brn_c),
        "doc_no": dno,
        "doc_no_fmt": fmt_doc(dno),
        "receipt_date": yymmdd_to_ddmmyy(idt_ymd),
        "receipt_date_ymd": idt_ymd,
        "period_mm": idt_mm,
        "period_yy": idt_yy,
        "order_year": ov.get("order_year", yar),
        "order_no": i(h["ror"]),
        "order_no_fmt": fmt_doc(h["ror"]) if i(h["ror"]) > 0 else "",
        "order_date": ov.get("order_date", ""),
        "customer_code": cno,
        "customer_name": cust["name"] or cno,
        "customer_short_name": cust["short_name"] or cust["name"],
        "customer_address": cust["address"],
        "customer_present_address": cust["present_address"],
        "customer_reg_address": cust["reg_address"],
        "customer_phone": cust["phone"],
        "customer_tax_id": cust["tax_id"],
        "salesman_code": ov.get("salesman_code", 0),
        "salesman_name": ov.get("salesman_name", ""),
        "chassis_no": ov.get("chassis_no", "") or (s(ym4_row[2]) if ym4_row else ""),
        "engine_no": ov.get("engine_no", ""),
        "product_code": ov.get("product_code", ""),
        "product_name": ov.get("product_name", ""),
        "brand_name": ov.get("brand_name", ""),
        "color_name": ov.get("color_name", ""),
        "payment_method": nty,
        "payment_method_label": PAYMENT_METHOD_LABELS.get(nty, nty),
        "bank_code": bak,
        "bank_name": bk_map.get(bak, {}).get("tnm", bak),
        "pay_in_type": s(h["pin"]),
        "cheque_no": s(h["not_no"]),
        "cheque_date": yymmdd_to_ddmmyy(h["ddt"]) if nty in ("2", "3") else "",
        "amount": round(f(h["amt"]), 2),
        "balance_amount": round(f(ym4_row[1]), 2) if ym4_row else 0.0,
        "remark": s(h["nar"]),
        "status_flag": "A" if is_active else "I",
        "status_text": "ปกติ" if is_active else "ยกเลิก",
        "status_label": "ยกเลิก" if not is_active else ("ปกติ (ยังไม่คืนมัดจำ)" if is_editable else "ปกติ (คืน/ตัดยอดแล้ว)"),
        "cancel_date": yymmdd_to_ddmmyy(h["ddt"]) if not is_active else "",
        "is_editable": is_editable,
        "is_cancellable": is_cancellable,
        "can_reprint": True,
        "lock_reason": lock_reason,
        "plates": plates,
        "gl_lines": gl_lines,
        "tax_link_item": tax_link_item,
    }



def _build_gl_lines_from_request(
    db: Session,
    *,
    cmp_code: str,
    brn_code: str,
    customer_code: str,
    customer_short_name: str,
    bank_code: str,
    cheque_no: str,
    amount: float,
    plates: List[Dict[str, Any]],
) -> List[Dict[str, Any]]:
    """Build balanced default GL lines per AS/400 RPM210 (Dr Bank, Cr 586000, Cr 542000)."""
    bk_map = load_bikcde_map(db, "BK")
    bk_info = bk_map.get(s(bank_code))
    if not bk_info:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสธนาคาร {s(bank_code)} ในระบบ")
    va1_int = i(bk_info.get("va1"))
    bank_acct = str(va1_int).zfill(6) if va1_int > 0 else ""
    if not bank_acct:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสบัญชีของธนาคาร {s(bank_code)}")

    short_nm = s(customer_short_name)
    if not short_nm and s(customer_code):
        short_nm = resolve_customer_extended(db, customer_code, brn_code).get("short_name", "")

    first_plate = ""
    if plates:
        p0 = plates[0]
        first_plate = f"{s(p0['plate_prefix'])}-{i(p0['plate_no'])}"
    nar_parts = [x for x in (first_plate, s(customer_code), short_nm) if x]
    narration = "-".join(nar_parts)[:60] if nar_parts else "รับเงินมัดจำป้ายแดง"

    bank_ac_info = lookup_gskac1(db, cmp_code, bank_acct)
    dep_ac_info = lookup_gskac1(db, cmp_code, "586000")
    vat_ac_info = lookup_gskac1(db, cmp_code, "542000")

    total_amt = round(f(amount), 2)
    chq = s(cheque_no)[:12]
    lines: List[Dict[str, Any]] = [
        {
            "seq": 1,
            "prefix": f"{brn_code}00",
            "acct_code": bank_acct,
            "acct_name": bank_ac_info["thai_name"] if bank_ac_info else bk_info.get("tnm", bank_acct),
            "cheque_no": chq,
            "dcr": "D",
            "debit_amount": total_amt,
            "credit_amount": 0.0,
            "narration": narration,
            "status": "A",
            "tax_link": "N",
        }
    ]
    va_map = load_bikcde_map(db, "VA")
    vat_pct = f(va_map.get("5", {}).get("va2")) or 7.0
    vat_div = 1.0 + (vat_pct / 100.0)
    sum_ex_vat = 0.0
    seq = 2
    last_dep = "01"
    for p in plates:
        p_amt = round(f(p["amount"]), 2)
        ex_vat = round(p_amt / vat_div, 2)
        sum_ex_vat = round(sum_ex_vat + ex_vat, 2)
        dep = s(p.get("department")) or "01"
        last_dep = dep
        lines.append({
            "seq": seq,
            "prefix": f"{brn_code}{dep}",
            "acct_code": "586000",
            "acct_name": dep_ac_info["thai_name"] if dep_ac_info else "เงินฝาก-เงินมัดจำป้ายแดง",
            "cheque_no": chq,
            "dcr": "C",
            "debit_amount": 0.0,
            "credit_amount": ex_vat,
            "narration": narration,
            "status": "A",
            "tax_link": "N",
        })
        seq += 1

    vat_amt = round(total_amt - sum_ex_vat, 2)
    if vat_amt > 0:
        lines.append({
            "seq": seq,
            "prefix": f"{brn_code}{last_dep}",
            "acct_code": "542000",
            "acct_name": vat_ac_info["thai_name"] if vat_ac_info else "ภาษีมูลค่าเพิ่ม - ภาษีขาย",
            "cheque_no": chq,
            "dcr": "C",
            "debit_amount": 0.0,
            "credit_amount": vat_amt,
            "narration": narration,
            "status": "A",
            "tax_link": "N",
        })
    return lines


def preview_gl_lines(db: Session, req: Rpm210GlPreviewRequest) -> Dict[str, Any]:
    """Generate balanced GL preview lines for RPM210C."""
    cmp_c = s(req.company_code) or "99"
    brn_c = s(req.branch_code) or "00"
    plate_dicts = [p.model_dump() for p in req.plates]
    if not plate_dicts and round(f(req.amount), 2) > 0:
        plate_dicts = [{"department": "01", "province_code": "01", "plate_prefix": "", "plate_no": 0, "amount": req.amount}]
    lines = _build_gl_lines_from_request(
        db,
        cmp_code=cmp_c,
        brn_code=brn_c,
        customer_code=req.customer_code,
        customer_short_name=req.customer_short_name,
        bank_code=req.bank_code,
        cheque_no=req.cheque_no,
        amount=req.amount,
        plates=plate_dicts,
    )
    tot_dr = round(sum(l["debit_amount"] for l in lines), 2)
    tot_cr = round(sum(l["credit_amount"] for l in lines), 2)
    diff = round(tot_dr - tot_cr, 2)
    return {
        "lines": lines,
        "total_debit": tot_dr,
        "total_credit": tot_cr,
        "difference": diff,
        "is_balanced": abs(diff) < 0.005,
    }


def _resolve_gskpm5_acct(db: Session, cmp_c: str, cno: str, prd_code: str) -> str:
    """Resolve AR/Sales GL account from GSKPM5 matching customer & product range."""
    rows = db.execute(text("""
        SELECT TRIM(COALESCE("FVNPM5", '')), TRIM(COALESCE("TVNPM5", '')),
               TRIM(COALESCE("FTNPM5", '')), TRIM(COALESCE("TTNPM5", '')),
               TRIM(COALESCE("ACCPM5", ''))
        FROM iszdta."GSKPM5"
        WHERE TRIM(COALESCE("CMPPM5", '')) = :cmp AND COALESCE(TRIM("STSPM5"), '') != 'I'
        ORDER BY "LVLPM5" ASC
    """), {"cmp": cmp_c}).fetchall()
    c_key = s(cno)
    p_key = s(prd_code)
    for r in rows:
        fvn, tvn, ftn, ttn, acc = s(r[0]), s(r[1]), s(r[2]), s(r[3]), s(r[4])
        if acc and (not fvn or fvn <= c_key <= tvn) and (not ftn or ftn <= p_key <= ttn):
            return acc
    return "810100"



def _validate_and_prepare(
    db: Session,
    req: Rpm210SaveRequest,
    *,
    edit_dno: Optional[int] = None,
    edit_old_plates: Optional[List[Tuple[str, int, str]]] = None,
) -> Dict[str, Any]:
    """Validate all RPM210C header, payment, plate, and GL rules before committing."""
    cmp_c = s(req.company_code)
    brn_c = s(req.branch_code)
    if cmp_c not in load_bikcde_map(db, "CM"):
        raise HTTPException(status_code=400, detail="ไม่พบรหัสบริษัทในระบบ")
    if f"{cmp_c}{brn_c}" not in load_bikcde_map(db, "BN"):
        raise HTTPException(status_code=400, detail="ไม่พบรหัสสาขาของบริษัทนี้ในระบบ")

    doc_ymd = ddmmyy_to_yymmdd(req.receipt_date)
    if not validate_yymmdd(doc_ymd):
        raise HTTPException(status_code=400, detail="วันที่รับเงินไม่ถูกต้อง (รูปแบบ วว/ดด/ปป)")
    doc_yy = doc_ymd // 10000
    doc_mm = (doc_ymd // 100) % 100
    prd_mm = i(req.period_mm) or doc_mm
    prd_yy = i(req.period_yy) or doc_yy
    if prd_mm < 1 or prd_mm > 12 or prd_yy <= 0 or prd_yy > 41:
        raise HTTPException(status_code=400, detail="งวดบัญชี (เดือน/ปี) ไม่ถูกต้อง")
    if doc_yy != prd_yy or doc_mm != prd_mm:
        raise HTTPException(status_code=400, detail=f"วันที่รับเงินต้องอยู่ในงวดบัญชี {prd_mm:02d}/{prd_yy:02d}")
    check_lock_date(db, doc_ymd, dcd="421", inclusive=False)

    ov = resolve_order_vehicle(
        db, cmp_c, brn_c, i(req.order_year), i(req.order_no), req.customer_code, strict_year=True
    )
    if not ov:
        raise HTTPException(status_code=400, detail="ไม่พบเลขที่ใบคำขอขายรถยนต์ในระบบ")
    cno = ov["customer_code"]
    if s(req.customer_code) and s(req.customer_code) != cno:
        raise HTTPException(status_code=400, detail="รหัสลูกค้าไม่ตรงกับใบคำขอขายรถยนต์")

    dup_params: Dict[str, Any] = {"cmp": cmp_c, "brn": brn_c, "cno": cno, "ord": i(req.order_no)}
    excl_sql = ""
    if edit_dno is not None:
        excl_sql = ' AND "DNORT7" != :ex_dno'
        dup_params["ex_dno"] = edit_dno
    dup = db.execute(text(f"""
        SELECT "DNORT7" FROM iszdta."BIKRT7"
        WHERE TRIM("CMPRT7") = :cmp AND TRIM("BRNRT7") = :brn
          AND TRIM("CNORT7") = :cno AND "RORRT7" = :ord
          AND TRIM(COALESCE("DCDRT7", '')) IN ('171', '176')
          AND COALESCE(TRIM("STSRT7"), '') != 'I' {excl_sql}
        LIMIT 1
    """), dup_params).scalar()
    if dup is not None:
        raise HTTPException(status_code=400, detail=f"ใบคำขอนี้มีใบรับเงินมัดจำป้ายแดงที่ใช้งานอยู่แล้ว (เลขที่ {fmt_doc(dup)})")

    cust = resolve_customer_extended(db, cno, brn_c)
    if not cno:
        raise HTTPException(status_code=400, detail="ไม่พบรหัสลูกค้าในใบคำขอขายรถยนต์")

    pm = s(req.payment_method)
    if pm not in ("1", "2", "3", "4"):
        raise HTTPException(status_code=400, detail="แบบการจ่ายต้องเป็น 1 (เงินสด), 2 (เงินโอน), 3 (เช็ค) หรือ 4 (บัตรเครดิต)")
    bkcd = s(req.bank_code).upper()
    if not bkcd or bkcd not in load_bikcde_map(db, "BK"):
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสธนาคารให้ถูกต้อง")
    if cmp_c == "99" and bkcd == "SCS":
        raise HTTPException(status_code=400, detail="ห้ามใช้รหัสธนาคาร SCS สำหรับบริษัท 99")

    pin = s(req.pay_in_type).upper()
    cqno = s(req.cheque_no)
    chq_ymd = 0
    if pm in ("1", "4"):
        if pin or cqno or s(req.cheque_date):
            raise HTTPException(status_code=400, detail="กรณีชำระเงินสดหรือบัตรเครดิต ต้องไม่ระบุประเภทเช็ค เลขที่เช็ค และวันที่ครบกำหนด")
    else:
        if pin not in ("L", "U"):
            raise HTTPException(status_code=400, detail="กรุณาระบุประเภทในเขต (L) หรือต่างจังหวัด (U)")
        if not cqno:
            raise HTTPException(status_code=400, detail="กรุณาระบุเลขที่เช็ค / เลขที่อ้างอิง")
        chq_ymd_opt = ddmmyy_to_yymmdd(req.cheque_date)
        if not validate_yymmdd(chq_ymd_opt):
            raise HTTPException(status_code=400, detail="กรุณาระบุวันที่ครบกำหนดเช็ค / โอนให้ถูกต้อง")
        chq_ymd = chq_ymd_opt or 0

    tot_amt = round(f(req.amount), 2)
    if tot_amt <= 0:
        raise HTTPException(status_code=400, detail="กรุณาระบุจำนวนเงินรับมัดจำมากกว่า 0")
    if not req.plates:
        raise HTTPException(status_code=400, detail="กรุณาเลือกป้ายแดงอย่างน้อย 1 ป้าย")

    dp_map = load_bikcde_map(db, "DP")
    ac_map = load_bikcde_map(db, "AC")
    old_set = set(edit_old_plates or [])
    seen_plates = set()
    prepared_plates: List[Dict[str, Any]] = []
    sum_plates = 0.0

    for idx, p in enumerate(req.plates, start=1):
        dep = s(p.department) or "01"
        prv = s(p.province_code) or "01"
        pfx = s(p.plate_prefix)
        pno = i(p.plate_no)
        pamt = round(f(p.amount), 2)
        if dep not in dp_map:
            raise HTTPException(status_code=400, detail=f"ไม่พบรหัสแผนก {dep} ในระบบ")
        if prv not in ac_map:
            raise HTTPException(status_code=400, detail=f"ไม่พบรหัสจังหวัด {prv} ในระบบ")
        if len(pfx) > 2:
            raise HTTPException(status_code=400, detail=f"หมวดอักษรป้ายแดงรายการที่ {idx} ต้องไม่เกิน 2 ตัวอักษร")
        if not pfx or pno <= 0:
            raise HTTPException(status_code=400, detail=f"กรุณาระบุหมวดและเลขป้ายแดงรายการที่ {idx}")
        if pamt <= 0:
            raise HTTPException(status_code=400, detail=f"จำนวนเงินป้าย {pfx}-{pno} ต้องมากกว่า 0")
        pkey = (prv, pno, pfx)
        if pkey in seen_plates:
            raise HTTPException(status_code=400, detail=f"ป้ายแดง {pfx}-{pno} ซ้ำกันในรายการเดียว")
        seen_plates.add(pkey)

        rm1 = db.execute(text("""
            SELECT TRIM(COALESCE("STSRM1", '')), TRIM(COALESCE("AVLRM1", 'Y')), COALESCE("PATRM1", 0)
            FROM iszdta."BIKRM1"
            WHERE TRIM("CMPRM1") = :cmp AND TRIM("BRNRM1") = :brn
              AND TRIM("PRVRM1") = :prv AND TRIM("REGRM1") = :pfx AND "RGNRM1" = :pno
            LIMIT 1
        """), {"cmp": cmp_c, "brn": brn_c, "prv": prv, "pfx": pfx, "pno": pno}).fetchone()
        if not rm1 or s(rm1[0]) == "I":
            raise HTTPException(status_code=400, detail=f"ไม่พบทะเบียนป้ายแดง {pfx}-{pno} ในสาขานี้")
        if s(rm1[1]) == "N" and pkey not in old_set:
            raise HTTPException(status_code=400, detail=f"ทะเบียนป้ายแดง {pfx}-{pno} ถูกใช้งานอยู่ ไม่สามารถเลือกซ้ำได้")

        sum_plates = round(sum_plates + pamt, 2)
        prepared_plates.append({
            "department": dep, "province_code": prv, "plate_prefix": pfx,
            "plate_no": pno, "amount": pamt, "cost": round(f(rm1[2]), 2),
        })

    if abs(sum_plates - tot_amt) >= 0.01:
        raise HTTPException(status_code=400, detail=f"ยอดรวมเงินมัดจำรายป้าย ({sum_plates:,.2f}) ไม่เท่ากับจำนวนเงินรับรวม ({tot_amt:,.2f})")

    short_nm = cust["short_name"] or cust["name"]
    remark = s(req.remark) or f"รับเงินมัดจำป้ายแดง {short_nm}".strip()

    if req.gl_lines:
        active_gl = [g for g in req.gl_lines if s(g.status).upper() != "I"]
        if not active_gl:
            raise HTTPException(status_code=400, detail="กรุณาระบุรายการลงบัญชีอย่างน้อย 1 รายการ")
        gl_prepared: List[Dict[str, Any]] = []
        sum_dr = sum_cr = 0.0
        for g_idx, g in enumerate(active_gl, start=1):
            dr = round(f(g.debit_amount), 2)
            cr = round(f(g.credit_amount), 2)
            if dr <= 0 and cr <= 0:
                raise HTTPException(status_code=400, detail=f"รายการบัญชีแถวที่ {g_idx} ต้องระบุยอดเดบิตหรือเครดิต")
            if dr > 0 and cr > 0:
                raise HTTPException(status_code=400, detail=f"รายการบัญชีแถวที่ {g_idx} ห้ามกรอกเดบิตและเครดิตพร้อมกัน")
            ac = s(g.acct_code)
            if not lookup_gskac1(db, cmp_c, ac):
                raise HTTPException(status_code=400, detail=f"ไม่พบรหัสบัญชี {ac} ในผังบัญชี")
            pfx_gl = (s(g.prefix) or f"{brn_c}00").replace("-", "")[:6]
            pfx_pad = pfx_gl.ljust(6)
            org_ok = db.execute(text("""
                SELECT 1 FROM iszdta."GSKORG"
                WHERE TRIM(COALESCE("CMPORG", '')) = :cmp
                  AND TRIM(COALESCE("DIVORG", '')) = :div
                  AND TRIM(COALESCE("DEPORG", '')) = :dep
                  AND TRIM(COALESCE("SECORG", '')) = :sec
                LIMIT 1
            """), {
                "cmp": cmp_c,
                "div": pfx_pad[0:2].strip(),
                "dep": pfx_pad[2:4].strip(),
                "sec": pfx_pad[4:6].strip(),
            }).scalar()
            if not org_ok:
                raise HTTPException(
                    status_code=400,
                    detail=f"รายการบัญชีแถวที่ {g_idx}: ไม่พบรหัสหน่วยงาน ({pfx_gl}) ในโครงสร้างหน่วยงาน",
                )
            dcr = "D" if dr > 0 else "C"
            amt_v = dr if dr > 0 else cr
            sum_dr = round(sum_dr + dr, 2)
            sum_cr = round(sum_cr + cr, 2)
            gl_prepared.append({
                "seq": g_idx, "prefix": pfx_gl, "acct_code": ac,
                "cheque_no": s(g.cheque_no) or cqno, "dcr": dcr, "amount": amt_v,
                "narration": s(g.narration) or remark, "tax_link": s(g.tax_link) or "N",
            })
        if abs(sum_dr - sum_cr) >= 0.005:
            raise HTTPException(status_code=400, detail=f"ยอดเดบิต ({sum_dr:,.2f}) และเครดิต ({sum_cr:,.2f}) ไม่สมดุลกัน")
    else:
        auto_gl = _build_gl_lines_from_request(
            db, cmp_code=cmp_c, brn_code=brn_c, customer_code=cno,
            customer_short_name=short_nm, bank_code=bkcd, cheque_no=cqno,
            amount=tot_amt, plates=prepared_plates,
        )
        gl_prepared = [
            {
                "seq": g["seq"], "prefix": g["prefix"], "acct_code": g["acct_code"],
                "cheque_no": g["cheque_no"], "dcr": g["dcr"],
                "amount": g["debit_amount"] if g["dcr"] == "D" else g["credit_amount"],
                "narration": g["narration"], "tax_link": g["tax_link"],
            }
            for g in auto_gl
        ]

    return {
        "cmp": cmp_c, "brn": brn_c, "doc_ymd": doc_ymd, "doc_yy": doc_yy, "doc_mm": doc_mm,
        "ov": ov, "cno": cno, "pm": pm, "bkcd": bkcd, "pin": pin, "cqno": cqno,
        "chq_ymd": chq_ymd, "tot_amt": tot_amt, "remark": remark,
        "plates": prepared_plates, "gl_lines": gl_prepared,
    }



def _run_rtnold(
    db: Session,
    yar: int,
    cmp_c: str,
    brn_c: str,
    dno: int,
    *,
    is_cancel: bool,
) -> Dict[str, Any]:
    """Execute AS/400 RTNOLD reversal across BIKRT7, BIKRT4, BIKRM1, BIKRM2, BIKYM4, BIKSV1, GSKGT1/GMM."""
    active_rows = db.execute(text("""
        SELECT "SEQRT7" AS seq, "IDTRT7" AS idt, "DDTRT7" AS ddt, TRIM("DCDRT7") AS dcd,
               TRIM(COALESCE("PRVRT7", '')) AS prv, TRIM(COALESCE("REGRT7", '')) AS reg,
               "RGNRT7" AS rgn, COALESCE("AMTRT7", 0) AS amt,
               TRIM(COALESCE("DEPRT7", '01')) AS dep, TRIM(COALESCE("RGCRT7", '421')) AS rgc,
               "RGDRT7" AS rgd
        FROM iszdta."BIKRT7"
        WHERE "YARRT7" = :yar AND TRIM("CMPRT7") = :cmp AND TRIM("BRNRT7") = :brn
          AND "DNORT7" = :dno AND TRIM("DCDRT7") IN ('176', '171')
          AND COALESCE(TRIM("STSRT7"), '') != 'I'
    """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno}).mappings().fetchall()
    if not active_rows:
        raise HTTPException(status_code=404, detail="ไม่พบใบรับเงินมัดจำป้ายแดงที่ใช้งานอยู่")

    today_ymd = gregorian_ymd_today()
    hdrs = [r for r in active_rows if s(r["dcd"]) == "176"]
    dtls = [r for r in active_rows if s(r["dcd"]) == "171"]
    h = hdrs[0] if hdrs else active_rows[0]
    orig_ddt = i(h["ddt"])
    old_idt = i(h["idt"])
    old_yy = old_idt // 10000 if old_idt > 0 else yar
    old_mm = (old_idt // 100) % 100 if old_idt > 0 else 1

    for d in dtls:
        db.execute(text("""
            UPDATE iszdta."BIKRM1" SET "AVLRM1" = 'Y'
            WHERE TRIM("CMPRM1") = :cmp AND TRIM("BRNRM1") = :brn
              AND TRIM("PRVRM1") = :prv AND TRIM("REGRM1") = :reg AND "RGNRM1" = :rgn
        """), {"cmp": cmp_c, "brn": brn_c, "prv": s(d["prv"]), "reg": s(d["reg"]), "rgn": i(d["rgn"])})

    db.execute(text("""
        UPDATE iszdta."BIKRT7" SET "STSRT7" = 'I', "TCFRT7" = 'Y', "DDTRT7" = :ddt
        WHERE "YARRT7" = :yar AND TRIM("CMPRT7") = :cmp AND TRIM("BRNRT7") = :brn
          AND "DNORT7" = :dno AND TRIM("DCDRT7") IN ('176', '171')
          AND COALESCE(TRIM("STSRT7"), '') != 'I'
    """), {"ddt": today_ymd, "yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno})

    db.execute(text("""
        UPDATE iszdta."BIKRT4" SET "STSRT4" = 'I', "TCFRT4" = 'Y', "DDTRT4" = :ddt
        WHERE "YARRT4" = :yar AND TRIM("CMPRT4") = :cmp AND TRIM("BRNRT4") = :brn
          AND "DNORT4" = :dno AND TRIM("DCDRT4") IN ('176', '171')
          AND COALESCE(TRIM("STSRT4"), '') != 'I'
    """), {"ddt": today_ymd, "yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno})

    db.execute(text("""
        UPDATE iszdta."BIKRM2" SET "STSRM2" = 'I'
        WHERE "YARRM2" = :yar AND TRIM("CMPRM2") = :cmp AND TRIM("BRNRM2") = :brn
          AND TRIM("DCDRM2") = '171' AND "DNORM2" = :dno
          AND COALESCE(TRIM("STSRM2"), '') != 'I'
    """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno})

    db.execute(text("""
        DELETE FROM iszdta."BIKYM4"
        WHERE "YARYM4" = :yar AND TRIM("CMPYM4") = :cmp AND TRIM("BRNYM4") = :brn
          AND TRIM("DCDYM4") IN ('120', '175') AND "DNOYM4" = :dno
    """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno})

    linked_sv1 = db.execute(text("""
        SELECT TRIM(COALESCE("RNOSV1", '')), TRIM(COALESCE("CNOSV1", ''))
        FROM iszdta."BIKSV1"
        WHERE "YARSV1" = :yar AND TRIM("CMPSV1") = :cmp
          AND TRIM(COALESCE("RDCSV1", '')) = '421' AND "RDNSV1" = :dno
    """), {"yar": yar, "cmp": cmp_c, "dno": dno}).fetchall()
    for l_rno, l_cno in linked_sv1:
        if s(l_rno):
            db.execute(text("""
                DELETE FROM iszdta."BIKAM1"
                WHERE "YARAM1" = :yar AND TRIM("CMPAM1") = :cmp
                  AND TRIM("DCDAM1") = '112' AND TRIM("DNOAM1") = :rno
                  AND (:cno = '' OR TRIM("CNOAM1") = :cno)
            """), {"yar": yar, "cmp": cmp_c, "rno": s(l_rno), "cno": s(l_cno)})

    db.execute(text("""
        DELETE FROM iszdta."BIKSV1"
        WHERE "YARSV1" = :yar AND TRIM("CMPSV1") = :cmp
          AND TRIM(COALESCE("RDCSV1", '')) = '421' AND "RDNSV1" = :dno
    """), {"yar": yar, "cmp": cmp_c, "dno": dno})

    db.execute(text("""
        DELETE FROM iszdta."BIKSV1"
        WHERE "YARSV1" = :yar AND TRIM("CMPSV1") = :cmp AND TRIM("BRNSV1") = :brn
          AND TRIM("RCDSV1") = '115' AND TRIM("RNOSV1") = :rno
    """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "rno": f"421/{dno:06d}"})

    delete_dual_gl(db, yar=old_yy, cmp_code=cmp_c, brn_code=brn_c, prd=old_mm, dcd="421", dno=dno)

    if is_cancel:
        tot_amt = round(sum(f(d["amt"]) for d in dtls), 2) if dtls else round(f(h["amt"]), 2)
        dep = s(h["dep"]) or "01"
        ym1_dno = f"{brn_c}/421-{dno:06d}"[:15]
        dc_map = load_bikcde_map(db, "DC")
        abb_ym1 = dc_map.get("421", {}).get("abb", "")[:3]
        existing_ym1 = db.execute(text("""
            SELECT ctid FROM iszdta."BIKYM1"
            WHERE "YARYM1" = :yar AND TRIM("CMPYM1") = :cmp AND TRIM("BRNYM1") = :brn
              AND TRIM("VNOYM1") = '49995' AND TRIM("DCDYM1") = '602'
              AND TRIM("DNOYM1") = :dno AND COALESCE("SEQYM1", 0) = 0
            LIMIT 1
        """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": ym1_dno}).fetchone()
        ym1_params = {
            "yar": yar, "cmp": cmp_c, "brn": brn_c, "idt": today_ymd, "ddt": orig_ddt,
            "dno": ym1_dno, "dep": dep[:2], "amt": tot_amt, "abb": abb_ym1,
        }
        if existing_ym1:
            db.execute(text("""
                UPDATE iszdta."BIKYM1"
                SET "STSYM1" = 'A', "DEPYM1" = :dep, "IDTYM1" = :idt, "DDTYM1" = :ddt,
                    "PRTYM1" = 'Y', "PRCYM1" = 'U', "ATPYM1" = 'D', "CYTYM1" = 'BHT',
                    "CYRYM1" = 1, "CRTYM1" = 0, "FLGYM1" = 'N', "ABBYM1" = :abb,
                    "ACYYM1" = :amt, "BCYYM1" = :amt, "AVCYM1" = :amt,
                    "BALYM1" = :amt, "AMTYM1" = :amt, "AVBYM1" = :amt, "AP1YM1" = ''
                WHERE ctid = :rid
            """), {**ym1_params, "rid": existing_ym1[0]})
        else:
            db.execute(text("""
                INSERT INTO iszdta."BIKYM1" (
                    "STSYM1","YARYM1","VNOYM1","CMPYM1","BRNYM1","IDTYM1","DCDYM1","DNOYM1",
                    "SEQYM1","DEPYM1","PRTYM1","PRCYM1","ATPYM1","CYTYM1","CYRYM1",
                    "CRTYM1","FLGYM1","DDTYM1","ABBYM1",
                    "ACYYM1","BCYYM1","AVCYM1","BALYM1","AMTYM1","AVBYM1","AP1YM1"
                ) VALUES (
                    'A', :yar, '49995', :cmp, :brn, :idt, '602', :dno,
                    0, :dep, 'Y', 'U', 'D', 'BHT', 1,
                    0, 'N', :ddt, :abb,
                    :amt, :amt, :amt, :amt, :amt, :amt, ''
                )
            """), ym1_params)

    max_rt7_seq = db.execute(text("""
        SELECT COALESCE(MAX("SEQRT7"), 0) FROM iszdta."BIKRT7"
        WHERE "YARRT7" = :yar AND TRIM("CMPRT7") = :cmp AND TRIM("BRNRT7") = :brn
          AND "DNORT7" = :dno AND TRIM("DCDRT7") IN ('176', '171')
    """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno}).scalar() or 0

    return {
        "max_seq": i(max_rt7_seq),
        "old_plates": [(s(d["prv"]), i(d["rgn"]), s(d["reg"])) for d in dtls],
        "today_ymd": today_ymd,
    }



def _write_receipt_tables(
    db: Session,
    data: Dict[str, Any],
    *,
    dno: int,
    start_seq: int,
    tax_link_item: Optional[Any] = None,
) -> None:
    """Write BIKRT7, BIKRT4, BIKYM4, BIKRM1, BIKRM2, BIKSV1, GSKGT1+GSKGMM (+ BIKAM1)."""
    cmp_c = data["cmp"]
    brn_c = data["brn"]
    doc_yy = data["doc_yy"]
    doc_mm = data["doc_mm"]
    doc_ymd = data["doc_ymd"]
    ov = data["ov"]
    cno = data["cno"]
    pm = data["pm"]
    bkcd = data["bkcd"]
    pin = data["pin"]
    cqno = data["cqno"]
    chq_ymd = data["chq_ymd"]
    tot_amt = data["tot_amt"]
    remark = data["remark"]
    plates = data["plates"]
    gl_lines = data["gl_lines"]
    ord_no = i(ov["order_no"])
    p0 = plates[0]
    ddt_val = chq_ymd if pm in ("2", "3") and chq_ymd > 0 else 0

    def _upsert_rt7_rt4(dcd: str, seq: int, ptp: str, dep: str, prv: str, pfx: str, pno: int, amt: float) -> None:
        base_params = {
            "yar": doc_yy, "cmp": cmp_c, "brn": brn_c, "cno": cno[:7],
            "reg": pfx[:2], "rgn": pno, "prv": prv[:2], "ror": ord_no,
            "dep": dep[:2], "ptp": ptp[:1], "idt": doc_ymd, "dcd": dcd,
            "dno": dno, "seq": seq, "amt": amt, "ddt": ddt_val,
            "pin": pin[:1], "bak": bkcd[:3], "not_no": cqno[:8],
            "nty": pm[:1], "nar": remark[:60],
        }
        ex_rt7 = db.execute(text("""
            SELECT ctid FROM iszdta."BIKRT7"
            WHERE "YARRT7" = :yar AND TRIM("CMPRT7") = :cmp AND TRIM("BRNRT7") = :brn
              AND TRIM("DCDRT7") = :dcd AND "DNORT7" = :dno AND "SEQRT7" = :seq
            LIMIT 1
        """), base_params).fetchone()
        if ex_rt7:
            db.execute(text("""
                UPDATE iszdta."BIKRT7"
                SET "STSRT7" = 'A', "CNORT7" = :cno, "REGRT7" = :reg, "RGNRT7" = :rgn,
                    "PRVRT7" = :prv, "RORRT7" = :ror, "DEPRT7" = :dep, "PTPRT7" = :ptp,
                    "IDTRT7" = :idt, "CYTRT7" = 'BHT', "CYRRT7" = 1, "TYPRT7" = '',
                    "ATPRT7" = 'C', "CATRT7" = :amt, "AMTRT7" = :amt, "CTPRT7" = '',
                    "CPSRT7" = '', "DDTRT7" = :ddt, "PINRT7" = :pin, "BAKRT7" = :bak,
                    "NOTRT7" = :not_no, "NTYRT7" = :nty, "TGLRT7" = 'N', "RGCRT7" = '421',
                    "RGDRT7" = :dno, "RGSRT7" = 1, "TCFRT7" = 'N', "NARRT7" = :nar
                WHERE ctid = :rid
            """), {**base_params, "rid": ex_rt7[0]})
        else:
            db.execute(text("""
                INSERT INTO iszdta."BIKRT7" (
                    "STSRT7","YARRT7","CMPRT7","BRNRT7","CNORT7","REGRT7","RGNRT7","PRVRT7",
                    "RORRT7","DEPRT7","PTPRT7","IDTRT7","DCDRT7","DNORT7","SEQRT7","CYTRT7",
                    "CYRRT7","TYPRT7","ATPRT7","CATRT7","AMTRT7","CTPRT7","CPSRT7","DDTRT7",
                    "PINRT7","BAKRT7","NOTRT7","NTYRT7","TGLRT7","RGCRT7","RGDRT7","RGSRT7",
                    "TCFRT7","NARRT7"
                ) VALUES (
                    'A', :yar, :cmp, :brn, :cno, :reg, :rgn, :prv,
                    :ror, :dep, :ptp, :idt, :dcd, :dno, :seq, 'BHT',
                    1, '', 'C', :amt, :amt, '', '', :ddt,
                    :pin, :bak, :not_no, :nty, 'N', '421', :dno, 1,
                    'N', :nar
                )
            """), base_params)
        ex_rt4 = db.execute(text("""
            SELECT ctid FROM iszdta."BIKRT4"
            WHERE "YARRT4" = :yar AND TRIM("CMPRT4") = :cmp AND TRIM("BRNRT4") = :brn
              AND TRIM("DCDRT4") = :dcd AND "DNORT4" = :dno AND "SEQRT4" = :seq
            LIMIT 1
        """), base_params).fetchone()
        if ex_rt4:
            db.execute(text("""
                UPDATE iszdta."BIKRT4"
                SET "STSRT4" = 'A', "CNORT4" = :cno, "RDCRT4" = '999', "RDNRT4" = 0,
                    "RSQRT4" = 0, "RDTRT4" = 0, "DEPRT4" = :dep, "PTPRT4" = :ptp,
                    "IDTRT4" = :idt, "CYTRT4" = 'BHT', "CYRRT4" = 1, "TYPRT4" = '98',
                    "ATPRT4" = 'C', "CATRT4" = :amt, "AMTRT4" = :amt, "CTPRT4" = '',
                    "CPSRT4" = '', "DDTRT4" = :ddt, "PINRT4" = :pin, "BAKRT4" = :bak,
                    "NOTRT4" = :not_no, "NTYRT4" = :nty, "TGLRT4" = 'N', "RGCRT4" = '421',
                    "RGDRT4" = :dno, "RGSRT4" = 1, "TCFRT4" = 'N', "NARRT4" = :nar
                WHERE ctid = :rid
            """), {**base_params, "rid": ex_rt4[0]})
        else:
            db.execute(text("""
                INSERT INTO iszdta."BIKRT4" (
                    "STSRT4","YARRT4","CMPRT4","BRNRT4","CNORT4","RDCRT4","RDNRT4","RSQRT4",
                    "RDTRT4","DEPRT4","PTPRT4","IDTRT4","DCDRT4","DNORT4","SEQRT4","CYTRT4",
                    "CYRRT4","TYPRT4","ATPRT4","CATRT4","AMTRT4","CTPRT4","CPSRT4","DDTRT4",
                    "PINRT4","BAKRT4","NOTRT4","NTYRT4","TGLRT4","RGCRT4","RGDRT4","RGSRT4",
                    "RADRT4","TCFRT4","PTYRT4","REFRT4","NARRT4"
                ) VALUES (
                    'A', :yar, :cmp, :brn, :cno, '999', 0, 0,
                    0, :dep, :ptp, :idt, :dcd, :dno, :seq, 'BHT',
                    1, '98', 'C', :amt, :amt, '', '', :ddt,
                    :pin, :bak, :not_no, :nty, 'N', '421', :dno, 1,
                    '', 'N', '', '', :nar
                )
            """), base_params)

    # 2 & 3. BIKRT7 + BIKRT4 ('176' header + '171' plate rows)
    _upsert_rt7_rt4(
        "176", start_seq, "P", p0["department"], p0["province_code"],
        p0["plate_prefix"], p0["plate_no"], tot_amt,
    )
    for idx, p in enumerate(plates):
        seq = start_seq + idx
        _upsert_rt7_rt4(
            "171", seq, "C", p["department"], p["province_code"],
            p["plate_prefix"], p["plate_no"], p["amount"],
        )
        # 5. BIKRM1 mark plate unavailable
        db.execute(text("""
            UPDATE iszdta."BIKRM1" SET "AVLRM1" = 'N'
            WHERE TRIM("CMPRM1") = :cmp AND TRIM("BRNRM1") = :brn
              AND TRIM("PRVRM1") = :prv AND TRIM("REGRM1") = :pfx AND "RGNRM1" = :pno
        """), {"cmp": cmp_c, "brn": brn_c, "prv": p["province_code"], "pfx": p["plate_prefix"], "pno": p["plate_no"]})
        # 6. BIKRM2 movement log (upsert by KRT7 slot matching AS/400 UPDRM2; 6-digit RORRM2)
        whs = f"W{brn_c}"[:3]
        rm2_params = {
            "yar": doc_yy, "cmp": cmp_c, "brn": brn_c, "reg": p["plate_prefix"][:2],
            "rgn": p["plate_no"], "prv": p["province_code"][:2], "idt": doc_ymd,
            "dno": dno, "seq": seq, "dep": p["department"][:2], "des": remark[:30],
            "whs": whs, "cst": p["cost"], "amt": p["amount"],
            "ror": f"{ord_no:06d}"[:6], "cno": cno[:7],
        }
        ex_rm2 = db.execute(text("""
            SELECT ctid FROM iszdta."BIKRM2"
            WHERE "YARRM2" = :yar AND TRIM("CMPRM2") = :cmp AND TRIM("BRNRM2") = :brn
              AND TRIM("DCDRM2") = '171' AND "DNORM2" = :dno AND "SEQRM2" = :seq
            LIMIT 1
        """), rm2_params).fetchone()
        if ex_rm2:
            db.execute(text("""
                UPDATE iszdta."BIKRM2"
                SET "STSRM2" = 'A', "REGRM2" = :reg, "RGNRM2" = :rgn, "PRVRM2" = :prv,
                    "IDTRM2" = :idt, "MOVRM2" = '99', "DEPRM2" = :dep, "DESRM2" = :des,
                    "FWHRM2" = :whs, "TWHRM2" = :whs, "CSTRM2" = :cst, "AMTRM2" = :amt,
                    "RORRM2" = :ror, "CNORM2" = :cno
                WHERE ctid = :rid
            """), {**rm2_params, "rid": ex_rm2[0]})
        else:
            db.execute(text("""
                INSERT INTO iszdta."BIKRM2" (
                    "STSRM2","YARRM2","CMPRM2","BRNRM2","REGRM2","RGNRM2","PRVRM2","IDTRM2",
                    "MOVRM2","DCDRM2","DNORM2","SEQRM2","DEPRM2","DESRM2","FWHRM2","TWHRM2",
                    "CSTRM2","AMTRM2","RORRM2","CNORM2"
                ) VALUES (
                    'A', :yar, :cmp, :brn, :reg, :rgn, :prv, :idt,
                    '99', '171', :dno, :seq, :dep, :des, :whs, :whs,
                    :cst, :amt, :ror, :cno
                )
            """), rm2_params)

    # 4. BIKYM4 ('120' seq 0 always; + '175' seq 1 if pm in ('2','3'))
    # AS/400 UPDYM4/UPDRM1: CDTYM4=0, CPDYM4=IDTYM4, DDTYM4=IDTYM4
    ym4_base = {
        "yar": doc_yy, "cno": cno[:7], "cmp": cmp_c, "idt": doc_ymd, "dno": dno,
        "brn": brn_c, "dep": p0["department"][:2], "amt": tot_amt,
        "dtl": str(i(ov["salesman_code"])).zfill(4)[:4] if i(ov["salesman_code"]) > 0 else "",
        "cdt": 0, "bnk": bkcd[:3], "nte": cqno[:8], "pay": pin[:1],
        "nty": pm[:1], "cpd": doc_ymd, "ord": ord_no, "ser": s(ov["chassis_no"])[:20],
    }
    ym4_sql = text("""
        INSERT INTO iszdta."BIKYM4" (
            "STSYM4","YARYM4","CNOYM4","CMPYM4","IDTYM4","DCDYM4","DNOYM4","SEQYM4",
            "BRNYM4","DEPYM4","PRTYM4","PRCYM4","CQPYM4","CQSYM4","ATPYM4","CYTYM4",
            "CYRYM4","ACYYM4","BCYYM4","AMTYM4","BALYM4","DTLYM4","SDTYM4","CDTYM4",
            "BNKYM4","NTEYM4","PAYYM4","NTYYM4","CPDYM4","FLGYM4","ORDYM4","DDTYM4","SERYM4"
        ) VALUES (
            'A', :yar, :cno, :cmp, :idt, :dcd, :dno, :seq,
            :brn, :dep, 'Y', 'U', 'U', 'E', 'D', 'BHT',
            1, :amt, :amt, :amt, :amt, :dtl, :idt, :cdt,
            :bnk, :nte, :pay, :nty, :cpd, 'Y', :ord, :cpd, :ser
        )
    """)
    db.execute(ym4_sql, {**ym4_base, "dcd": "120", "seq": 0})
    if pm in ("2", "3"):
        db.execute(ym4_sql, {**ym4_base, "dcd": "175", "seq": 1})


    # 7. BIKSV1 Sales VAT Register ('115', '421/' + zfill6(dno)) — AS/400 WRTSV1
    va_map = load_bikcde_map(db, "VA")
    vat_pct = f(va_map.get("5", {}).get("va2")) or 7.0
    ex_vat = round(tot_amt / (1.0 + vat_pct / 100.0), 2)
    vat_amt = round(tot_amt - ex_vat, 2)
    sv1_acct = _resolve_gskpm5_acct(db, cmp_c, cno, s(ov["product_code"])).ljust(7)
    cm1_area = db.execute(text("""
        SELECT TRIM(COALESCE("REGCM1", '')), TRIM(COALESCE("ARECM1", '')),
               TRIM(COALESCE("SUBCM1", '')), TRIM(COALESCE("AMPCM1", '')),
               TRIM(COALESCE("CTPCM1", '')), TRIM(COALESCE("CPSCM1", ''))
        FROM iszdta."BIKCM1" WHERE TRIM("CNOCM1") = :cno LIMIT 1
    """), {"cno": cno}).fetchone()
    db.execute(text("""
        INSERT INTO iszdta."BIKSV1" (
            "STSSV1","YARSV1","CMPSV1","BRNSV1","DEPSV1","RCDSV1","RNOSV1","RSQSV1",
            "RDVSV1","SERSV1","CNOSV1","REGSV1","ARESV1","SUBSV1","AMPSV1","CTPSV1","CPSSV1",
            "AGPSV1","ASGSV1","ATPSV1","ARNSV1","TNMSV1",
            "SDTSV1","CRTSV1","TTPSV1","RDCSV1","RDNSV1","RSESV1","RDTSV1","DDTSV1","SHPSV1",
            "SBNSV1","PRDSV1","COLSV1","CYTSV1","CYRSV1","AC1SV1","AC2SV1","AT1SV1","AT2SV1",
            "VATSV1","VTESV1","VPCSV1","VAMSV1","VDNSV1","VUPSV1","PRTSV1","VPRSV1","VTMSV1"
        ) VALUES (
            'A', :yar, :cmp, :brn, :dep, '115', :rno, 1,
            :rdv, :ser, :cno, :reg, :are, :sub, :amp, :ctp, :cps,
            :agp, :asg, :atp, :arn, :tnm,
            :rdv, 0, 'C', '102', :ord, 0, :rdt, :rdv, :brn,
            :brn, :prd, :col, 'BHT', 1, :ex_vat, 0, :ex_vat, 0,
            'Y', '5', :vpc, :vat, 0, 'N', 'N', 0, 0
        )
    """), {
        "yar": doc_yy, "cmp": cmp_c, "brn": brn_c, "dep": p0["department"][:2],
        "rno": f"421/{dno:06d}"[:15], "rdv": doc_ymd, "ser": s(ov["chassis_no"])[:20],
        "cno": cno[:7],
        "reg": s(cm1_area[0])[:1] if cm1_area else "",
        "are": s(cm1_area[1])[:1] if cm1_area else "",
        "sub": s(cm1_area[2])[:1] if cm1_area else "",
        "amp": s(cm1_area[3])[:2] if cm1_area else "",
        "ctp": s(cm1_area[4])[:2] if cm1_area else "",
        "cps": s(cm1_area[5])[:4] if cm1_area else "",
        "agp": sv1_acct[0:1], "asg": sv1_acct[1:2],
        "atp": sv1_acct[2:4], "arn": sv1_acct[4:7], "tnm": remark[:40],
        "ord": ord_no, "rdt": i(ov["order_date_ymd"]) or doc_ymd,
        "prd": s(ov["product_code"])[:20], "col": s(ov["color_code"])[:4],
        "ex_vat": ex_vat, "vpc": int(round(vat_pct)), "vat": vat_amt,
    })

    # Optional Tax Link metadata (AS/400 R011/R012 + CHGVAT)
    has_tl = bool(tax_link_item and s(tax_link_item.tax_inv_no))
    gl_ref_rcd = "171"
    gl_ref_rno = f"{dno:06d}"
    gl_ref_rdt = doc_ymd
    tl_type = "1"
    tl_rcd = ""
    tl_ymd = doc_ymd
    if has_tl:
        tl_type = s(getattr(tax_link_item, "link_type", "") or getattr(tax_link_item, "tax_type", "1")) or "1"
        tl_ymd = ddmmyy_to_yymmdd(tax_link_item.tax_inv_date) or doc_ymd
        tl_rcd_map = (
            {"1": "602", "2": "231", "3": "251", "4": "601", "5": "601"}
            if tl_type == "1"
            else {"1": "112", "2": "131", "3": "151", "4": "111"}
        )
        tl_rcd = tl_rcd_map.get(s(tax_link_item.record_code), "601" if tl_type == "1" else "111")
        gl_ref_rcd = tl_rcd
        gl_ref_rno = s(tax_link_item.tax_inv_no)[:15]
        gl_ref_rdt = tl_ymd

    # 8. GSKGT1 + GSKGMM Dual GL Posting (DCD='421') with CHGVAT ref update
    for g in gl_lines:
        insert_dual_gl(
            db,
            yar=doc_yy,
            cmp_code=cmp_c,
            brn_code=brn_c,
            prd=doc_mm,
            dcd="421",
            dno=dno,
            seq=g["seq"],
            ddt=doc_ymd,
            pfx=g["prefix"][:6],
            acct_code=g["acct_code"],
            dcr=g["dcr"],
            amt=g["amount"],
            nar=g["narration"][:60],
            rvc=cno[:7],
            rcd=gl_ref_rcd,
            rno=gl_ref_rno,
            rsq=1,
            rdt=gl_ref_rdt,
            chq=g["cheque_no"][:12],
            vat="N",
            lnk=g["tax_link"][:1],
        )

    # Optional BIKSV1 + BIKAM1 ('112') if Tax Link ('1'/'2') is supplied (AS/400 R011/R012)
    if has_tl:
        tl_amt = round(f(tax_link_item.amount) or tot_amt, 2)
        tl_vat = round(f(tax_link_item.vat_amount), 2)
        tl_tot = round(tl_amt + tl_vat, 2)
        tl_brn = s(tax_link_item.division) or brn_c
        tl_dep = s(tax_link_item.department) or "01"
        tl_cno = (s(tax_link_item.vendor_or_cust) or cno)[:7]
        tl_acc = (s(tax_link_item.acct_code) or sv1_acct).ljust(7)
        tl_cyt = (s(tax_link_item.currency_code) or "BHT").upper()[:3]
        tl_cyr = f(tax_link_item.currency_rate) or 1.0
        tl_cm1 = cm1_area if tl_cno == cno else db.execute(text("""
            SELECT TRIM(COALESCE("REGCM1", '')), TRIM(COALESCE("ARECM1", '')),
                   TRIM(COALESCE("SUBCM1", '')), TRIM(COALESCE("AMPCM1", '')),
                   TRIM(COALESCE("CTPCM1", '')), TRIM(COALESCE("CPSCM1", ''))
            FROM iszdta."BIKCM1" WHERE TRIM("CNOCM1") = :cno LIMIT 1
        """), {"cno": tl_cno}).fetchone()
        db.execute(text("""
            INSERT INTO iszdta."BIKSV1" (
                "STSSV1","YARSV1","CMPSV1","BRNSV1","DEPSV1","RCDSV1","RNOSV1","RSQSV1",
                "RDVSV1","SERSV1","CNOSV1","REGSV1","ARESV1","SUBSV1","AMPSV1","CTPSV1","CPSSV1",
                "AGPSV1","ASGSV1","ATPSV1","ARNSV1","TNMSV1",
                "ORTSV1","SDTSV1","CRTSV1","TTPSV1","RDCSV1","RDNSV1","RSESV1","RDTSV1",
                "CYTSV1","CYRSV1","AC1SV1","AT1SV1","VATSV1","VTESV1","VAMSV1","VUPSV1","PRTSV1"
            ) VALUES (
                'A', :yar, :cmp, :brn, :dep, :rcd, :rno, 1,
                :rdv, :ser, :cno, :reg, :are, :sub, :amp, :ctp, :cps,
                :agp, :asg, :atp, :arn, :tnm,
                'T', :rdv, 0, 'C', '421', :dno, 1, :doc_ymd,
                :cyt, :cyr, :amt, :amt, :vat_f, :vte, :vam, 'N', 'N'
            )
        """), {
            "yar": doc_yy, "cmp": cmp_c, "brn": tl_brn[:2], "dep": tl_dep[:2],
            "rcd": tl_rcd, "rno": s(tax_link_item.tax_inv_no)[:15], "rdv": tl_ymd,
            "ser": s(tax_link_item.chassis_no or ov["chassis_no"])[:20], "cno": tl_cno,
            "reg": s(tl_cm1[0])[:1] if tl_cm1 else "",
            "are": s(tl_cm1[1])[:1] if tl_cm1 else "",
            "sub": s(tl_cm1[2])[:1] if tl_cm1 else "",
            "amp": s(tl_cm1[3])[:2] if tl_cm1 else "",
            "ctp": s(tl_cm1[4])[:2] if tl_cm1 else "",
            "cps": s(tl_cm1[5])[:4] if tl_cm1 else "",
            "agp": tl_acc[0:1], "asg": tl_acc[1:2], "atp": tl_acc[2:4], "arn": tl_acc[4:7],
            "tnm": (s(tax_link_item.description) or s(tax_link_item.acct_name) or remark)[:40],
            "dno": dno, "doc_ymd": doc_ymd,
            "cyt": tl_cyt, "cyr": tl_cyr,
            "amt": tl_amt, "vat_f": (s(tax_link_item.vat_flag) or "Y")[:1],
            "vte": (s(tax_link_item.vat_type) or "1")[:1], "vam": tl_vat,
        })
        if tl_type == "1" and s(tax_link_item.record_code) >= "4":
            dc_map = load_bikcde_map(db, "DC")
            abb_112 = dc_map.get("112", {}).get("abb", "")[:3]
            crt_row = db.execute(text("""
                SELECT COALESCE("CRTAM3", 0) FROM iszdta."BIKAM3"
                WHERE TRIM("CNOAM3") = :cno
                  AND TRIM(COALESCE("ACCAM3", '')) IN (:acc_brn, '0000')
                ORDER BY (CASE WHEN TRIM(COALESCE("ACCAM3", '')) = :acc_brn THEN 0 ELSE 1 END) ASC
                LIMIT 1
            """), {"cno": tl_cno, "acc_brn": f"0{tl_brn[:2]}"}).scalar()
            crt_days = i(crt_row)
            ddt_am1 = tl_ymd
            if crt_days > 0 and validate_yymmdd(tl_ymd):
                s6 = str(tl_ymd).zfill(6)
                base_dt = datetime(2000 + int(s6[0:2]), int(s6[2:4]), int(s6[4:6]))
                due_dt = base_dt + timedelta(days=crt_days)
                ddt_am1 = (due_dt.year % 100) * 10000 + due_dt.month * 100 + due_dt.day
            is_bht = tl_cyt == "BHT"
            acy_val = 0.0 if is_bht else tl_tot
            bht_tot = tl_tot if is_bht else round(tl_tot * tl_cyr, 2)
            db.execute(text("""
                INSERT INTO iszdta."BIKAM1" (
                    "STSAM1","YARAM1","CNOAM1","CMPAM1","IDTAM1","DCDAM1","DNOAM1","SEQAM1",
                    "BRNAM1","DEPAM1","PRTAM1","PRCAM1","ATPAM1","CYTAM1","CYRAM1",
                    "REGAM1","AREAM1","SUBAM1","AMPAM1","CTPAM1","DTLAM1",
                    "ACYAM1","BCYAM1","AMTAM1","BALAM1","CRTAM1","FLGAM1","DDTAM1","ABBAM1","SERAM1"
                ) VALUES (
                    'A', :yar, :cno, :cmp, :idt, '112', :dno, 0,
                    :brn, :dep, 'Y', 'U', 'D', :cyt, :cyr,
                    :reg, :are, :sub, :amp, :ctp, :dtl,
                    :acy, :acy, :tot, :tot, :crt, 'N', :ddt, :abb, :ser
                )
            """), {
                "yar": doc_yy, "cno": tl_cno, "cmp": cmp_c, "idt": tl_ymd,
                "dno": s(tax_link_item.tax_inv_no)[:30], "brn": tl_brn[:2], "dep": tl_dep[:2],
                "cyt": tl_cyt, "cyr": tl_cyr,
                "reg": s(tl_cm1[0])[:1] if tl_cm1 else "",
                "are": s(tl_cm1[1])[:1] if tl_cm1 else "",
                "sub": s(tl_cm1[2])[:1] if tl_cm1 else "",
                "amp": s(tl_cm1[3])[:2] if tl_cm1 else "",
                "ctp": s(tl_cm1[4])[:2] if tl_cm1 else "",
                "dtl": s(tl_cm1[5])[:4] if tl_cm1 else "",
                "acy": acy_val, "tot": bht_tot, "crt": crt_days, "ddt": ddt_am1,
                "abb": abb_112, "ser": s(tax_link_item.chassis_no or ov["chassis_no"])[:20],
            })


def create_receipt(db: Session, req: Rpm210SaveRequest) -> Dict[str, Any]:
    """Create new Red Plate Deposit Receipt atomically across all 8 tables."""
    data = _validate_and_prepare(db, req)
    dno = next_biknb1_doc_no(
        db, data["doc_yy"], data["cmp"], data["brn"], "421", data["doc_mm"], commit_increment=True
    )
    _write_receipt_tables(db, data, dno=dno, start_seq=1, tax_link_item=req.tax_link_item)
    db.commit()
    return {
        "success": True,
        "yar": data["doc_yy"],
        "company_code": data["cmp"],
        "branch_code": data["brn"],
        "doc_no": dno,
        "doc_no_fmt": fmt_doc(dno),
        "message": f"บันทึกรับเงินมัดจำป้ายแดงเลขที่ {fmt_doc(dno)} เรียบร้อยแล้ว",
    }


def update_receipt(
    db: Session,
    yar: int,
    cmp_c: str,
    brn_c: str,
    dno: int,
    req: Rpm210SaveRequest,
) -> Dict[str, Any]:
    """Edit existing receipt: verify AMTYM4==BALYM4, run RTNOLD, re-write under same doc_no."""
    cmp_c, brn_c = s(cmp_c), s(brn_c)
    if s(req.company_code) != cmp_c or s(req.branch_code) != brn_c:
        raise HTTPException(status_code=400, detail="ไม่สามารถเปลี่ยนบริษัทหรือสาขาของเอกสารเดิมได้")

    ym4_row = db.execute(text("""
        SELECT COALESCE("AMTYM4", 0), COALESCE("BALYM4", 0)
        FROM iszdta."BIKYM4"
        WHERE "YARYM4" = :yar AND TRIM("CMPYM4") = :cmp AND TRIM("BRNYM4") = :brn
          AND TRIM("DCDYM4") = '120' AND "DNOYM4" = :dno AND COALESCE("SEQYM4", 0) = 0
          AND COALESCE(TRIM("STSYM4"), '') != 'I'
        LIMIT 1
    """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno}).fetchone()
    if not ym4_row:
        raise HTTPException(status_code=400, detail="ไม่พบยอดคงเหลือเงินมัดจำที่ใช้งานได้ ไม่สามารถแก้ไขเอกสารนี้ได้")
    if abs(round(f(ym4_row[0]), 2) - round(f(ym4_row[1]), 2)) >= 0.005:
        raise HTTPException(status_code=400, detail="ไม่สามารถแก้ไขได้ เนื่องจากยอดเงินมัดจำถูกคืนหรือใช้งานไปแล้ว")

    orig_hdr = db.execute(text("""
        SELECT TRIM(COALESCE("NTYRT7", '1')), COALESCE("AMTRT7", 0)
        FROM iszdta."BIKRT7"
        WHERE "YARRT7" = :yar AND TRIM("CMPRT7") = :cmp AND TRIM("BRNRT7") = :brn
          AND "DNORT7" = :dno AND TRIM("DCDRT7") = '176'
          AND COALESCE(TRIM("STSRT7"), '') != 'I'
        ORDER BY "SEQRT7" ASC LIMIT 1
    """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno}).fetchone()
    if orig_hdr:
        if s(req.payment_method) != s(orig_hdr[0]):
            raise HTTPException(status_code=400, detail="ไม่สามารถเปลี่ยนแบบการจ่ายเงินในโหมดแก้ไขเอกสารเดิมได้")
        if abs(round(f(req.amount), 2) - round(f(orig_hdr[1]), 2)) >= 0.005:
            raise HTTPException(status_code=400, detail="ไม่สามารถเปลี่ยนจำนวนเงินรับรวมในโหมดแก้ไขเอกสารเดิมได้")

    old_plate_rows = db.execute(text("""
        SELECT TRIM(COALESCE("PRVRT7", '')), "RGNRT7", TRIM(COALESCE("REGRT7", ''))
        FROM iszdta."BIKRT7"
        WHERE "YARRT7" = :yar AND TRIM("CMPRT7") = :cmp AND TRIM("BRNRT7") = :brn
          AND "DNORT7" = :dno AND TRIM("DCDRT7") = '171'
          AND COALESCE(TRIM("STSRT7"), '') != 'I'
    """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno}).fetchall()
    if not old_plate_rows:
        raise HTTPException(status_code=404, detail="ไม่พบใบรับเงินมัดจำป้ายแดงที่ใช้งานอยู่")

    old_plates = [(s(r[0]), i(r[1]), s(r[2])) for r in old_plate_rows]
    data = _validate_and_prepare(db, req, edit_dno=dno, edit_old_plates=old_plates)
    if data["doc_yy"] != yar:
        raise HTTPException(status_code=400, detail="ไม่สามารถแก้ไขเอกสารข้ามปีบัญชีได้")

    _run_rtnold(db, yar, cmp_c, brn_c, dno, is_cancel=False)
    _write_receipt_tables(db, data, dno=dno, start_seq=1, tax_link_item=req.tax_link_item)
    db.commit()
    return {
        "success": True,
        "yar": yar,
        "company_code": cmp_c,
        "branch_code": brn_c,
        "doc_no": dno,
        "doc_no_fmt": fmt_doc(dno),
        "message": f"แก้ไขใบรับเงินมัดจำป้ายแดงเลขที่ {fmt_doc(dno)} เรียบร้อยแล้ว",
    }


def cancel_receipt(
    db: Session,
    yar: int,
    cmp_c: str,
    brn_c: str,
    dno: int,
    reason: str = "",
) -> Dict[str, Any]:
    """Cancel receipt: verify active + AMTYM4==BALYM4, run RTNOLD, write BIKYM1('602'), return CRM222P."""
    cmp_c, brn_c = s(cmp_c), s(brn_c)
    ym4_row = db.execute(text("""
        SELECT COALESCE("AMTYM4", 0), COALESCE("BALYM4", 0)
        FROM iszdta."BIKYM4"
        WHERE "YARYM4" = :yar AND TRIM("CMPYM4") = :cmp AND TRIM("BRNYM4") = :brn
          AND TRIM("DCDYM4") = '120' AND "DNOYM4" = :dno AND COALESCE("SEQYM4", 0) = 0
          AND COALESCE(TRIM("STSYM4"), '') != 'I'
        LIMIT 1
    """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno}).fetchone()
    if not ym4_row:
        raise HTTPException(status_code=400, detail="ไม่พบยอดคงเหลือเงินมัดจำที่ใช้งานได้ ไม่สามารถยกเลิกเอกสารนี้ได้")
    if abs(round(f(ym4_row[0]), 2) - round(f(ym4_row[1]), 2)) >= 0.005:
        raise HTTPException(status_code=400, detail="ไม่สามารถยกเลิกได้ เนื่องจากยอดเงินมัดจำถูกคืนหรือใช้งานไปแล้ว")

    _run_rtnold(db, yar, cmp_c, brn_c, dno, is_cancel=True)
    db.commit()
    print_data = build_crm222_payload(db, yar, cmp_c, brn_c, dno)
    return {
        "success": True,
        "doc_no": dno,
        "doc_no_fmt": fmt_doc(dno),
        "message": f"ยกเลิกใบรับเงินมัดจำป้ายแดงเลขที่ {fmt_doc(dno)} และคืนสถานะป้ายแดงเรียบร้อยแล้ว",
        "print_data": print_data,
    }
