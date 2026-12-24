"""
Service layer for RPM220C — Red Plate Advance Payment (BIKAM6 '423', BIKYM4 '120',
BIKNB1 '423', GSKGT1/GSKGMM '423', BIKYM5 '175', RPR220P & APR271PT print).
"""
from datetime import datetime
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
    load_product_map,
    lookup_gskac1,
    next_biknb1_doc_no,
    peek_biknb1_doc_no,
    s,
    thai_baht_text,
    validate_yymmdd,
    void_dual_gl,
    yymmdd_to_ddmmyy,
)

_THAI_MONTHS_FALLBACK = {
    1: "มกราคม", 2: "กุมภาพันธ์", 3: "มีนาคม", 4: "เมษายน",
    5: "พฤษภาคม", 6: "มิถุนายน", 7: "กรกฎาคม", 8: "สิงหาคม",
    9: "กันยายน", 10: "ตุลาคม", 11: "พฤศจิกายน", 12: "ธันวาคม",
}


def _parse_filter_date(raw: Optional[str]) -> Optional[int]:
    if not raw or not str(raw).strip():
        return None
    t = str(raw).strip()
    if "/" in t or "-" in t:
        return ddmmyy_to_yymmdd(t)
    digits = "".join(ch for ch in t if ch.isdigit())
    if len(digits) == 6:
        yy, mm, dd = int(digits[0:2]), int(digits[2:4]), int(digits[4:6])
        if 15 <= yy <= 49 and 1 <= mm <= 12 and 1 <= dd <= 31:
            return int(digits)
    return ddmmyy_to_yymmdd(t)


def _load_om5_st3_rt7_maps(db: Session) -> Tuple[
    Dict[Tuple[str, str, str], Dict[str, Any]],
    Dict[Tuple[str, str, str, int], Dict[str, Any]],
    Dict[Tuple[str, str, str], Tuple[int, int]],
    Dict[Tuple[int, str, str, int], str],
]:
    """Build lookup maps for BIKOM5, BIKST3('115'), and BIKRT7('171')."""
    om_by_ser: Dict[Tuple[str, str, str], Dict[str, Any]] = {}
    om_by_ord: Dict[Tuple[str, str, str, int], Dict[str, Any]] = {}
    for r in db.execute(text("""
        SELECT TRIM(COALESCE("CMPOM5", '')), TRIM(COALESCE("BRNOM5", '')),
               TRIM(COALESCE("CNOOM5", '')), COALESCE("ORDOM5", 0),
               TRIM(COALESCE("SEROM5", '')), TRIM(COALESCE("STYOM5", '')),
               TRIM(COALESCE("PRDOM5", '')), COALESCE("APNOM5", 0), COALESCE("APDOM5", 0)
        FROM iszdta."BIKOM5"
        WHERE TRIM(COALESCE("DCDOM5", '')) = '102' AND COALESCE("SEQOM5", 0) = 0
        ORDER BY "YAROM5" DESC
    """)).fetchall():
        info = {
            "ord_no": i(r[3]), "chassis_no": s(r[4]), "engine_no": s(r[5]),
            "product_code": s(r[6]), "ap_no": i(r[7]), "ap_dt": i(r[8]),
        }
        k_ser = (s(r[0]), s(r[1]), s(r[4]))
        if s(r[4]) and k_ser not in om_by_ser:
            om_by_ser[k_ser] = info
        k_ord = (s(r[0]), s(r[1]), s(r[2]), i(r[3]))
        if i(r[3]) > 0 and k_ord not in om_by_ord:
            om_by_ord[k_ord] = info

    st3_map: Dict[Tuple[str, str, str], Tuple[int, int]] = {}
    for r in db.execute(text("""
        SELECT TRIM(COALESCE("CMPST3", '')), TRIM(COALESCE("BRNST3", '')),
               TRIM(COALESCE("SERST3", '')), COALESCE("DNOST3", 0), COALESCE("IDTST3", 0)
        FROM iszdta."BIKST3"
        WHERE TRIM(COALESCE("DCDST3", '')) = '115'
          AND COALESCE(TRIM("STSST3"), '') != 'I'
        ORDER BY "IDTST3" DESC
    """)).fetchall():
        k = (s(r[0]), s(r[1]), s(r[2]))
        if s(r[2]) and k not in st3_map:
            st3_map[k] = (i(r[3]), i(r[4]))

    rt7_plate_map: Dict[Tuple[int, str, str, int], str] = {}
    for r in db.execute(text("""
        SELECT "YARRT7", TRIM(COALESCE("CMPRT7", '')), TRIM(COALESCE("BRNRT7", '')),
               "DNORT7", TRIM(COALESCE("REGRT7", '')), COALESCE("RGNRT7", 0)
        FROM iszdta."BIKRT7"
        WHERE TRIM(COALESCE("DCDRT7", '')) = '171'
          AND COALESCE("SEQRT7", 1) = 1
          AND COALESCE(TRIM("STSRT7"), '') != 'I'
    """)).fetchall():
        reg_s, rgn_val = s(r[4]), i(r[5])
        if reg_s and rgn_val > 0:
            plate = f"{reg_s}-{rgn_val:04d}"
        elif rgn_val > 0:
            plate = f"{rgn_val:04d}"
        else:
            plate = reg_s
        if plate:
            rt7_plate_map[(i(r[0]), s(r[1]), s(r[2]), i(r[3]))] = plate

    return om_by_ser, om_by_ord, st3_map, rt7_plate_map


def _load_ym5_175_map(db: Session) -> Dict[Tuple[int, str, str, int], Dict[str, Any]]:
    """Map (yar, cmp, brn, dno) -> BIKYM5 cheque info for DCD='175', SEQ=1."""
    res: Dict[Tuple[int, str, str, int], Dict[str, Any]] = {}
    for r in db.execute(text("""
        SELECT "YARYM5", TRIM(COALESCE("CMPYM5", '')), TRIM(COALESCE("BRNYM5", '')),
               "DNOYM5", "CDTYM5", TRIM(COALESCE("BNKYM5", '')),
               TRIM(COALESCE("NTEYM5", '')), TRIM(COALESCE("PAYYM5", '')),
               COALESCE("AMTYM5", 0), TRIM(COALESCE("PRTYM5", '')),
               TRIM(COALESCE("PRCYM5", ''))
        FROM iszdta."BIKYM5"
        WHERE TRIM(COALESCE("DCDYM5", '')) = '175'
          AND COALESCE("SEQYM5", 1) = 1
          AND COALESCE(TRIM("STSYM5"), '') != 'I'
    """)).fetchall():
        res[(i(r[0]), s(r[1]), s(r[2]), i(r[3]))] = {
            "cheque_date": yymmdd_to_ddmmyy(r[4]),
            "cheque_date_ymd": i(r[4]),
            "bank_code": s(r[5]),
            "cheque_no": s(r[6]),
            "pay_in_type": s(r[7]),
            "amount": round(f(r[8]), 2),
            "prt_flag": s(r[9]),
            "prc_flag": s(r[10]),
        }
    return res


def list_advances(
    db: Session,
    *,
    company_code: Optional[str] = "ALL",
    branch_code: Optional[str] = "ALL",
    department: Optional[str] = "ALL",
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    status_filter: Optional[str] = "ALL",
    action_filter: Optional[str] = "ALL",
    search: Optional[str] = None,
    limit: int = 500,
    offset: int = 0,
) -> Dict[str, Any]:
    """List advance vouchers from BIKAM6 (DCD='423', TYP='3') grouped by voucher."""
    st_f = s(status_filter).upper() or "ALL"
    act_f = s(action_filter).upper() or "ALL"
    conds = [
        'TRIM(COALESCE("DCDAM6", \'\')) = \'423\'',
        'TRIM(COALESCE("TYPAM6", \'\')) = \'3\'',
    ]
    if st_f in ("ACTIVE", "A", "EDITABLE", "PENDING", "Y", "CLEARED", "N", "WITH_CHEQUE", "NO_CHEQUE"):
        conds.append('COALESCE(TRIM("STSAM6"), \'\') != \'I\'')
    elif st_f in ("CANCELLED", "I"):
        conds.append('TRIM(COALESCE("STSAM6", \'\')) = \'I\'')

    params: Dict[str, Any] = {}
    if company_code and company_code.upper() not in ("ALL", ""):
        conds.append('TRIM("CMPAM6") = :cmp')
        params["cmp"] = s(company_code)
    if branch_code and branch_code.upper() not in ("ALL", ""):
        conds.append('TRIM("BRNAM6") = :brn')
        params["brn"] = s(branch_code)
    if department and department.upper() not in ("ALL", ""):
        conds.append('TRIM(COALESCE("DEPAM6", \'01\')) = :dep')
        params["dep"] = s(department)
    f_ymd = _parse_filter_date(date_from)
    t_ymd = _parse_filter_date(date_to)
    if f_ymd:
        conds.append('"IDTAM6" >= :f_ymd')
        params["f_ymd"] = f_ymd
    if t_ymd:
        conds.append('"IDTAM6" <= :t_ymd')
        params["t_ymd"] = t_ymd

    rows = db.execute(text(f"""
        SELECT "YARAM6" AS yar, TRIM("CMPAM6") AS cmp, TRIM("BRNAM6") AS brn,
               TRIM("DCDAM6") AS dcd, "DNOAM6" AS dno, "SEQAM6" AS seq,
               "IDTAM6" AS idt, TRIM(COALESCE("DEPAM6", '01')) AS dep,
               TRIM(COALESCE("PRTAM6", '')) AS prt, TRIM(COALESCE("CNOAM6", '')) AS cno,
               "RDNAM6" AS rdn, "RDTAM6" AS rdt, COALESCE("ARGAM6", "ARSAM6", 0) AS amt,
               TRIM(COALESCE("SERAM6", '')) AS ser, TRIM(COALESCE("STYAM6", '')) AS sty,
               "ORDAM6" AS ord_no, COALESCE(TRIM("STSAM6"), '') AS sts
        FROM iszdta."BIKAM6"
        WHERE {" AND ".join(conds)}
        ORDER BY "IDTAM6" DESC, "DNOAM6" DESC, "SEQAM6" ASC
    """), params).mappings().fetchall()

    grouped: Dict[Tuple[int, str, str, int], List[Any]] = {}
    for r in rows:
        grouped.setdefault((i(r["yar"]), s(r["cmp"]), s(r["brn"]), i(r["dno"])), []).append(r)

    cm_map = load_bikcde_map(db, "CM")
    bn_map = load_bikcde_map(db, "BN")
    dp_map = load_bikcde_map(db, "DP")
    bk_map = load_bikcde_map(db, "BK")
    resolve_cust = load_customer_cache(db)
    _, _, _, rt7_plate_map = _load_om5_st3_rt7_maps(db)
    ym5_map = _load_ym5_175_map(db)

    q = s(search).lower()
    all_items: List[Dict[str, Any]] = []
    edit_cnt = cleared_cnt = chq_cnt = 0
    tot_amt = 0.0

    for (yar, cmp_c, brn_c, dno), grp in grouped.items():
        active_rows = [x for x in grp if s(x["sts"]) != "I"]
        is_active = len(active_rows) > 0
        calc_grp = active_rows if is_active else grp
        h = calc_grp[0]
        ym5 = ym5_map.get((yar, cmp_c, brn_c, dno))
        has_cheque = ym5 is not None
        chq_cleared = has_cheque and (s(ym5["prt_flag"]) != "Y" or s(ym5["prc_flag"]) != "U")
        is_editable = is_active and all(s(x["prt"]) == "Y" for x in calc_grp) and not chq_cleared
        is_cancellable = is_editable
        if st_f in ("EDITABLE", "PENDING", "Y") and not is_editable:
            continue
        if st_f in ("CLEARED", "N") and is_editable:
            continue
        if st_f == "WITH_CHEQUE" and not has_cheque:
            continue
        if st_f == "NO_CHEQUE" and has_cheque:
            continue
        if act_f == "EDITABLE" and not is_editable:
            continue
        if act_f == "VIEW_ONLY" and is_editable:
            continue

        plates: List[str] = []
        cust_names: List[str] = []
        search_parts: List[str] = [str(dno), fmt_doc(dno)]
        sum_amt = 0.0
        for x in calc_grp:
            sum_amt = round(sum_amt + f(x["amt"]), 2)
            rdt_yar = i(x["rdt"]) // 10000 if i(x["rdt"]) > 0 else yar
            pl = rt7_plate_map.get((rdt_yar, cmp_c, brn_c, i(x["rdn"])), "")
            if pl and pl not in plates:
                plates.append(pl)
            cno = s(x["cno"])
            cname = resolve_cust(cno, brn_c).get("name", "") or cno
            if cname and cname not in cust_names:
                cust_names.append(cname)
            search_parts.extend([cno, cname, s(x["ser"]), s(x["sty"]), str(i(x["rdn"])), pl])

        plate_summary = ", ".join(plates) if plates else "-"
        customer_summary = cust_names[0] if len(cust_names) == 1 else (
            f"{cust_names[0]} (+{len(cust_names) - 1})" if cust_names else "-"
        )
        chq_no = ym5["cheque_no"] if ym5 else ""
        chq_dt = ym5["cheque_date"] if ym5 else ""
        bnk_c = ym5["bank_code"] if ym5 else ""
        if chq_no:
            search_parts.append(chq_no)
        if q and q not in " ".join(search_parts).lower():
            continue

        if is_editable:
            edit_cnt += 1
        else:
            cleared_cnt += 1
        if has_cheque:
            chq_cnt += 1
        tot_amt = round(tot_amt + sum_amt, 2)

        chq_editable = (not has_cheque) or (s(ym5["prc_flag"]) == "U")
        if not has_cheque:
            chq_lbl = "ยังไม่ออกเช็ค"
        elif s(ym5["prt_flag"]) == "Y":
            chq_lbl = "ออกเช็คแล้ว (รอหักบัญชี)"
        else:
            chq_lbl = "หักบัญชีแล้ว"

        dep = s(h["dep"]) or "01"
        all_items.append({
            "yar": yar,
            "company_code": cmp_c,
            "company_name": cm_map.get(cmp_c, {}).get("tnm", cmp_c),
            "branch_code": brn_c,
            "branch_name": bn_map.get(f"{cmp_c}{brn_c}", {}).get("tnm", brn_c),
            "doc_no": dno,
            "doc_no_fmt": fmt_doc(dno),
            "doc_date": yymmdd_to_ddmmyy(h["idt"]),
            "doc_date_ymd": i(h["idt"]),
            "department": dep,
            "department_name": dp_map.get(dep, {}).get("tnm", dep),
            "item_count": len(calc_grp),
            "plate_summary": plate_summary,
            "customer_summary": customer_summary,
            "total_amount": sum_amt,
            "status_flag": "A" if is_active else "I",
            "status_text": "ปกติ" if is_active else "ยกเลิก",
            "status_label": "ปกติ" if is_active else "ยกเลิก",
            "process_label": "ยังไม่คืนทดรอง" if is_editable else ("ยกเลิก" if not is_active else ("เช็คหักบัญชีแล้ว" if chq_cleared else "คืนทดรองแล้ว")),
            "is_editable": is_editable,
            "is_cancellable": is_cancellable,
            "has_cheque": has_cheque,
            "cheque_no": chq_no,
            "cheque_date": chq_dt,
            "bank_code": bnk_c,
            "bank_name": bk_map.get(bnk_c, {}).get("tnm", bnk_c) if bnk_c else "",
            "pay_in_type": ym5["pay_in_type"] if ym5 else "",
            "cheque_editable": chq_editable,
            "cheque_status_label": chq_lbl,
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
            "editable_count": edit_cnt,
            "cleared_count": cleared_cnt,
            "cheque_issued_count": chq_cnt,
            "total_amount": tot_amt,
        },
        "limit": limit,
        "offset": offset,
    }


def get_next_doc(
    db: Session,
    company_code: str,
    branch_code: str,
    doc_date: Optional[str] = None,
) -> Dict[str, Any]:
    """Peek next monthly BIKNB1('423') doc number and check lock/future date."""
    cmp_c = s(company_code) or "99"
    brn_c = s(branch_code) or "00"
    today_ymd = gregorian_ymd_today()
    doc_ymd = ddmmyy_to_yymmdd(doc_date) if doc_date else today_ymd
    if not validate_yymmdd(doc_ymd):
        raise HTTPException(status_code=400, detail="วันที่เอกสารไม่ถูกต้อง (รูปแบบ วว/ดด/ปป)")
    yy = doc_ymd // 10000
    mm = (doc_ymd // 100) % 100
    lock_ymd, lock_str = get_lock_date_ymd(db, dcd="423")
    is_locked = bool(lock_ymd is not None and doc_ymd < lock_ymd)
    is_future = doc_ymd > today_ymd
    err = ""
    if is_locked:
        err = f"วันที่เอกสารอยู่ในงวดที่ปิดการบันทึกแล้ว (วันที่ปิดงวด {lock_str})"
    elif is_future:
        err = "ไม่สามารถระบุวันที่ล่วงหน้าเกินวันปัจจุบันได้"

    try:
        nxt = peek_biknb1_doc_no(db, yy, cmp_c, brn_c, "423", mm)
    except HTTPException as exc:
        nxt = 999999
        if not err:
            err = str(exc.detail)
    return {
        "doc_no": nxt,
        "doc_no_fmt": fmt_doc(nxt),
        "period_mm": mm,
        "period_yy": yy,
        "doc_date": yymmdd_to_ddmmyy(doc_ymd),
        "doc_date_ymd": doc_ymd,
        "lock_date": lock_str,
        "lock_date_ymd": lock_ymd or 0,
        "is_locked": is_locked,
        "is_future": is_future,
        "error_message": err,
    }


def list_pending_deposits(
    db: Session,
    *,
    company_code: Optional[str] = "ALL",
    branch_code: Optional[str] = "ALL",
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """List pending red plate deposits from BIKYM4 (PRCYM4='U', SEQ=0, DCD='120', STS!='I')."""
    conds = [
        'TRIM(COALESCE("PRCYM4", \'\')) = \'U\'',
        'COALESCE("SEQYM4", 0) = 0',
        'COALESCE(TRIM("STSYM4"), \'\') != \'I\'',
        'TRIM(COALESCE("DCDYM4", \'\')) = \'120\'',
    ]
    params: Dict[str, Any] = {}
    if company_code and company_code.upper() not in ("ALL", ""):
        conds.append('TRIM("CMPYM4") = :cmp')
        params["cmp"] = s(company_code)
    if branch_code and branch_code.upper() not in ("ALL", ""):
        conds.append('TRIM("BRNYM4") = :brn')
        params["brn"] = s(branch_code)

    rows = db.execute(text(f"""
        SELECT "YARYM4" AS yar, TRIM("CMPYM4") AS cmp, TRIM("BRNYM4") AS brn,
               TRIM("DCDYM4") AS dcd, "DNOYM4" AS dno, COALESCE("SEQYM4", 0) AS seq,
               "IDTYM4" AS idt, COALESCE("ORDYM4", 0) AS ord_no,
               TRIM(COALESCE("CNOYM4", '')) AS cno, TRIM(COALESCE("SERYM4", '')) AS ser,
               COALESCE("AMTYM4", 0) AS amt, COALESCE("BALYM4", 0) AS bal
        FROM iszdta."BIKYM4"
        WHERE {" AND ".join(conds)}
        ORDER BY "YARYM4" DESC, "DNOYM4" DESC
    """), params).mappings().fetchall()

    om_by_ser, om_by_ord, _, rt7_plate_map = _load_om5_st3_rt7_maps(db)
    prd_map = load_product_map(db)
    resolve_cust = load_customer_cache(db)
    q = s(search).lower()
    items: List[Dict[str, Any]] = []

    for r in rows:
        yar, cmp_c, brn_c, dno = i(r["yar"]), s(r["cmp"]), s(r["brn"]), i(r["dno"])
        cno, ser, ord_no = s(r["cno"]), s(r["ser"]), i(r["ord_no"])
        om = om_by_ord.get((cmp_c, brn_c, cno, ord_no)) or om_by_ser.get((cmp_c, brn_c, ser)) or {}
        eng = om.get("engine_no", "")
        chs = ser or om.get("chassis_no", "")
        prd_c = om.get("product_code", "")
        prd_nm = prd_map.get(prd_c, prd_c)
        cust_nm = resolve_cust(cno, brn_c).get("name", "") or cno
        idt_yar = i(r["idt"]) // 10000 if i(r["idt"]) > 0 else yar
        full_plate = rt7_plate_map.get((idt_yar, cmp_c, brn_c, dno)) or rt7_plate_map.get((yar, cmp_c, brn_c, dno), "")
        pfx, pno = ("", 0)
        if "-" in full_plate:
            p0, p1 = full_plate.split("-", 1)
            pfx, pno = p0.strip(), i(p1)

        item = {
            "yar": yar,
            "company_code": cmp_c,
            "branch_code": brn_c,
            "dcd": s(r["dcd"]),
            "doc_no": dno,
            "doc_no_fmt": fmt_doc(dno),
            "seq": i(r["seq"]),
            "receipt_date": yymmdd_to_ddmmyy(r["idt"]),
            "receipt_date_ymd": i(r["idt"]),
            "order_year": yar,
            "order_no": ord_no,
            "order_no_fmt": fmt_doc(ord_no) if ord_no > 0 else "",
            "engine_no": eng,
            "chassis_no": chs,
            "product_code": prd_c,
            "product_name": prd_nm,
            "customer_code": cno,
            "customer_name": cust_nm,
            "plate_prefix": pfx,
            "plate_no": pno,
            "full_plate": full_plate or "-",
            "deposit_amount": round(f(r["amt"]), 2),
            "balance_amount": round(f(r["bal"]), 2),
        }
        if q:
            hay = " ".join(
                str(item[k]) for k in (
                    "doc_no_fmt", "order_no_fmt", "engine_no", "chassis_no",
                    "customer_code", "customer_name", "full_plate", "product_name"
                )
            ).lower()
            if q not in hay:
                continue
        items.append(item)

    return {
        "items": items,
        "total": len(items),
        "total_amount": round(sum(it["balance_amount"] for it in items), 2),
    }


def _enrich_advance_rows(
    db: Session,
    rows: List[Any],
    yar: int,
    cmp_c: str,
    brn_c: str,
    include_ym4_bal: bool = False,
) -> List[Dict[str, Any]]:
    """Enrich BIKAM6 rows with BIKOM5, BIKST3('115'), BIKRT7('171'), BIKPM1, and customer names."""
    om_by_ser, om_by_ord, st3_map, rt7_plate_map = _load_om5_st3_rt7_maps(db)
    prd_map = load_product_map(db)
    resolve_cust = load_customer_cache(db)
    enriched: List[Dict[str, Any]] = []

    for r in rows:
        cno = s(r["cno"])
        ser = s(r["ser"])
        ord_no = i(r["ord_no"])
        rdn = i(r["rdn"])
        rdt = i(r["rdt"])
        om = om_by_ser.get((cmp_c, brn_c, ser)) or om_by_ord.get((cmp_c, brn_c, cno, ord_no)) or {}
        prd_c = om.get("product_code", "")
        prd_nm = prd_map.get(prd_c, prd_c)
        eng = s(r["sty"]) or om.get("engine_no", "")
        chs = ser or om.get("chassis_no", "")
        if not ord_no:
            ord_no = i(om.get("ord_no"))

        ap_no = i(om.get("ap_no"))
        ap_dt = i(om.get("ap_dt"))
        if ap_no <= 0 and chs:
            st3 = st3_map.get((cmp_c, brn_c, chs))
            if st3:
                ap_no, ap_dt = st3

        rdt_yar = rdt // 10000 if rdt > 0 else yar
        plate = rt7_plate_map.get((rdt_yar, cmp_c, brn_c, rdn)) or rt7_plate_map.get((yar, cmp_c, brn_c, rdn), "")
        cust_nm = resolve_cust(cno, brn_c).get("name", "") or cno
        amt = round(f(r["amt"]), 2)
        ym4_bal = 0.0
        ym4_dep = amt
        if include_ym4_bal and rdn > 0:
            ym4_row = db.execute(text("""
                SELECT COALESCE("BALYM4", 0), COALESCE("AMTYM4", 0)
                FROM iszdta."BIKYM4"
                WHERE "YARYM4" = :yar AND TRIM("CMPYM4") = :cmp AND TRIM("BRNYM4") = :brn
                  AND TRIM("DCDYM4") = :dcd AND "DNOYM4" = :dno AND COALESCE("SEQYM4", 0) = :seq
                LIMIT 1
            """), {
                "yar": rdt_yar, "cmp": cmp_c, "brn": brn_c,
                "dcd": s(r["rcd"]) or "120", "dno": rdn, "seq": i(r["rsq"]),
            }).fetchone()
            if ym4_row:
                ym4_bal = round(f(ym4_row[0]), 2)
                ym4_dep = round(f(ym4_row[1]), 2)
        enriched.append({
            "seq": i(r["seq"]),
            "adv_rec_yar": rdt_yar,
            "adv_rec_dcd": s(r["rcd"]) or "120",
            "adv_rec_no": rdn,
            "adv_rec_no_fmt": fmt_doc(rdn),
            "adv_rec_seq": i(r["rsq"]),
            "adv_rec_date": yymmdd_to_ddmmyy(rdt),
            "adv_rec_date_ymd": rdt,
            "product_code": prd_c,
            "product_name": prd_nm,
            "order_no": ord_no,
            "order_no_fmt": fmt_doc(ord_no) if ord_no > 0 else "",
            "engine_no": eng,
            "chassis_no": chs,
            "customer_code": cno,
            "customer_name": cust_nm,
            "tax_inv_no": fmt_doc(ap_no) if ap_no > 0 else "",
            "tax_inv_date": yymmdd_to_ddmmyy(ap_dt) if ap_dt > 0 else "",
            "red_plate": plate or "-",
            "amount": amt,
            "ym4_balance": ym4_bal,
            "ym4_deposit_amount": ym4_dep,
            "prt_flag": s(r["prt"]),
        })
    return enriched


def get_advance_detail(
    db: Session,
    yar: int,
    cmp_c: str,
    brn_c: str,
    dno: int,
) -> Dict[str, Any]:
    """Fetch full RPM220C advance voucher detail: items, cheque info, GL lines, lock state."""
    cmp_c, brn_c = s(cmp_c), s(brn_c)
    rows = db.execute(text("""
        SELECT "YARAM6" AS yar, TRIM("CMPAM6") AS cmp, TRIM("BRNAM6") AS brn,
               TRIM("DCDAM6") AS dcd, "DNOAM6" AS dno, "SEQAM6" AS seq,
               "IDTAM6" AS idt, TRIM(COALESCE("DEPAM6", '01')) AS dep,
               TRIM(COALESCE("PRTAM6", '')) AS prt, TRIM(COALESCE("CNOAM6", '')) AS cno,
               TRIM(COALESCE("RCDAM6", '120')) AS rcd, "RDNAM6" AS rdn,
               COALESCE("RSQAM6", 0) AS rsq, "RDTAM6" AS rdt,
               COALESCE("ARGAM6", "ARSAM6", 0) AS amt,
               TRIM(COALESCE("SERAM6", '')) AS ser, TRIM(COALESCE("STYAM6", '')) AS sty,
               "ORDAM6" AS ord_no, COALESCE(TRIM("STSAM6"), '') AS sts
        FROM iszdta."BIKAM6"
        WHERE "YARAM6" = :yar AND TRIM("CMPAM6") = :cmp AND TRIM("BRNAM6") = :brn
          AND TRIM("DCDAM6") = '423' AND "DNOAM6" = :dno
        ORDER BY "SEQAM6" ASC
    """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno}).mappings().fetchall()
    if not rows:
        raise HTTPException(status_code=404, detail="ไม่พบใบเบิกเงินทดรองจ่ายในระบบ")

    active_rows = [x for x in rows if s(x["sts"]) != "I"]
    is_active = len(active_rows) > 0
    show_rows = active_rows if is_active else rows
    h = show_rows[0]
    idt_ymd = i(h["idt"])
    idt_yy = idt_ymd // 10000 if idt_ymd > 0 else yar
    idt_mm = (idt_ymd // 100) % 100 if idt_ymd > 0 else 1

    cm_map = load_bikcde_map(db, "CM")
    bn_map = load_bikcde_map(db, "BN")
    dp_map = load_bikcde_map(db, "DP")
    bk_map = load_bikcde_map(db, "BK")

    items = _enrich_advance_rows(db, show_rows, yar, cmp_c, brn_c, include_ym4_bal=is_active)
    tot_amt = round(sum(it["amount"] for it in items), 2)
    ym5 = _load_ym5_175_map(db).get((yar, cmp_c, brn_c, dno))
    chq_cleared = ym5 is not None and (s(ym5["prt_flag"]) != "Y" or s(ym5["prc_flag"]) != "U")
    is_editable = is_active and all(s(x["prt"]) == "Y" for x in show_rows) and not chq_cleared
    is_cancellable = is_editable
    if not is_active:
        lock_reason = "เอกสารนี้ถูกยกเลิกแล้ว ไม่สามารถแก้ไขหรือยกเลิกได้"
    elif chq_cleared:
        lock_reason = "เช็คของใบเบิกนี้ถูกหักบัญชีแล้ว ไม่สามารถแก้ไขหรือยกเลิกได้"
    elif not is_editable:
        lock_reason = "เอกสารนี้ถูกนำไปคืนเงินทดรองหรือตัดยอดแล้ว ไม่สามารถแก้ไขหรือยกเลิกได้"
    else:
        lock_reason = ""
    cheque = None
    if ym5:
        bnk = ym5["bank_code"]
        cheque = {
            **ym5,
            "bank_name": bk_map.get(bnk, {}).get("tnm", bnk),
            "is_editable": s(ym5["prc_flag"]) == "U",
        }

    gl_rows = db.execute(text("""
        SELECT g."SEQGT1" AS seq, TRIM(COALESCE(g."PFXGT1", '')) AS pfx,
               TRIM(COALESCE(g."AGPGT1", '')) || TRIM(COALESCE(g."ASGGT1", '')) ||
               TRIM(COALESCE(g."ATPGT1", '')) || TRIM(COALESCE(g."ARNGT1", '')) AS acct_code,
               TRIM(COALESCE(g."DCRGT1", 'D')) AS dcr, COALESCE(g."AMTGT1", 0) AS amt,
               TRIM(COALESCE(g."NARGT1", '')) AS nar, TRIM(COALESCE(g."STSGT1", 'A')) AS sts
        FROM iszdta."GSKGT1" g
        WHERE g."YARGT1" = :yar AND TRIM(g."CMPGT1") = :cmp AND TRIM(g."BRNGT1") = :brn
          AND g."PRDGT1" = :prd AND TRIM(g."DCDGT1") = '423' AND g."DNOGT1" = :dno
          AND COALESCE(TRIM(g."STSGT1"), '') != 'I'
        ORDER BY g."SEQGT1" ASC
    """), {"yar": idt_yy, "cmp": cmp_c, "brn": brn_c, "prd": idt_mm, "dno": dno}).mappings().fetchall()

    gl_lines = []
    for g in gl_rows:
        ac = s(g["acct_code"])
        ac_info = lookup_gskac1(db, cmp_c, ac)
        dcr = s(g["dcr"]).upper() or "D"
        amt_v = round(f(g["amt"]), 2)
        gl_lines.append({
            "seq": i(g["seq"]),
            "prefix": s(g["pfx"]),
            "acct_code": ac,
            "acct_name": ac_info["thai_name"] if ac_info else ac,
            "dcr": dcr,
            "debit_amount": amt_v if dcr == "D" else 0.0,
            "credit_amount": amt_v if dcr == "C" else 0.0,
            "narration": s(g["nar"]),
            "status": s(g["sts"]) or "A",
        })

    dep = s(h["dep"]) or "01"
    return {
        "yar": yar,
        "company_code": cmp_c,
        "company_name": cm_map.get(cmp_c, {}).get("tnm", cmp_c),
        "branch_code": brn_c,
        "branch_name": bn_map.get(f"{cmp_c}{brn_c}", {}).get("tnm", brn_c),
        "doc_no": dno,
        "doc_no_fmt": fmt_doc(dno),
        "doc_date": yymmdd_to_ddmmyy(idt_ymd),
        "doc_date_ymd": idt_ymd,
        "department": dep,
        "department_name": dp_map.get(dep, {}).get("tnm", dep),
        "item_count": len(items),
        "total_amount": tot_amt,
        "status_flag": "A" if is_active else "I",
        "status_text": "ปกติ" if is_active else "ยกเลิก",
        "status_label": "ปกติ" if is_active else "ยกเลิก",
        "is_editable": is_editable,
        "is_cancellable": is_cancellable,
        "lock_reason": lock_reason,
        "items": items,
        "cheque": cheque,
        "gl_lines": gl_lines,
    }


def _validate_header_and_date(
    db: Session,
    company_code: str,
    branch_code: str,
    department: str,
    doc_date: str,
) -> Tuple[str, str, str, int, int, int]:
    cmp_c = s(company_code)
    brn_c = s(branch_code)
    dep = s(department) or "01"
    if cmp_c not in load_bikcde_map(db, "CM"):
        raise HTTPException(status_code=400, detail="ไม่พบรหัสบริษัทในระบบ")
    if f"{cmp_c}{brn_c}" not in load_bikcde_map(db, "BN"):
        raise HTTPException(status_code=400, detail="ไม่พบรหัสสาขาของบริษัทนี้ในระบบ")
    if dep not in load_bikcde_map(db, "DP"):
        raise HTTPException(status_code=400, detail="ไม่พบรหัสแผนกในระบบ")
    doc_ymd = ddmmyy_to_yymmdd(doc_date)
    if not validate_yymmdd(doc_ymd):
        raise HTTPException(status_code=400, detail="วันที่เอกสารไม่ถูกต้อง (รูปแบบ วว/ดด/ปป)")
    check_lock_date(db, doc_ymd, dcd="423", inclusive=False)
    if doc_ymd > gregorian_ymd_today():
        raise HTTPException(status_code=400, detail="ไม่สามารถระบุวันที่ล่วงหน้าเกินวันปัจจุบันได้")
    return cmp_c, brn_c, dep, doc_ymd, doc_ymd // 10000, (doc_ymd // 100) % 100


def _reverse_advance_voucher(
    db: Session,
    yar: int,
    cmp_c: str,
    brn_c: str,
    dno: int,
    *,
    soft_void: bool = False,
) -> None:
    """
    AS/400 RETAM6 + RETGT1 + RETGMM reversal:
    Restore BIKYM4 (PRCYM4='U', BALYM4 += ARSAM6, BCYYM4 = BALYM4 — fixing AS/400 double-add bug).
    When soft_void=True (cancel): mark BIKAM6/GSKGT1/GSKGMM STS='I'.
    When soft_void=False (F5 edit rebuild): delete BIKAM6/GSKGT1/GSKGMM.
    """
    am6_rows = db.execute(text("""
        SELECT "IDTAM6", TRIM(COALESCE("RCDAM6", '120')), "RDNAM6", COALESCE("RSQAM6", 0),
               "RDTAM6", COALESCE("ARSAM6", 0)
        FROM iszdta."BIKAM6"
        WHERE "YARAM6" = :yar AND TRIM("CMPAM6") = :cmp AND TRIM("BRNAM6") = :brn
          AND TRIM("DCDAM6") = '423' AND "DNOAM6" = :dno
          AND COALESCE(TRIM("STSAM6"), '') != 'I'
        FOR UPDATE
    """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno}).fetchall()

    gl_periods = set()
    for r in am6_rows:
        idt_ymd = i(r[0])
        if idt_ymd > 0:
            gl_periods.add((idt_ymd // 10000, (idt_ymd // 100) % 100))
        rcd, rdn, rsq, rdt, arsam6 = s(r[1]), i(r[2]), i(r[3]), i(r[4]), round(f(r[5]), 2)
        ym4_yar = rdt // 10000 if rdt > 0 else yar
        ym4 = db.execute(text("""
            SELECT COALESCE("BALYM4", 0) FROM iszdta."BIKYM4"
            WHERE "YARYM4" = :yar AND TRIM("CMPYM4") = :cmp AND TRIM("BRNYM4") = :brn
              AND TRIM("DCDYM4") = :dcd AND "DNOYM4" = :dno AND COALESCE("SEQYM4", 0) = :seq
            FOR UPDATE
        """), {"yar": ym4_yar, "cmp": cmp_c, "brn": brn_c, "dcd": rcd, "dno": rdn, "seq": rsq}).fetchone()
        if ym4:
            new_bal = round(f(ym4[0]) + arsam6, 2)
            db.execute(text("""
                UPDATE iszdta."BIKYM4"
                SET "PRCYM4" = 'U', "BALYM4" = :bal, "BCYYM4" = :bal
                WHERE "YARYM4" = :yar AND TRIM("CMPYM4") = :cmp AND TRIM("BRNYM4") = :brn
                  AND TRIM("DCDYM4") = :dcd AND "DNOYM4" = :dno AND COALESCE("SEQYM4", 0) = :seq
            """), {"bal": new_bal, "yar": ym4_yar, "cmp": cmp_c, "brn": brn_c, "dcd": rcd, "dno": rdn, "seq": rsq})

    if soft_void:
        db.execute(text("""
            UPDATE iszdta."BIKAM6"
            SET "STSAM6" = 'I'
            WHERE "YARAM6" = :yar AND TRIM("CMPAM6") = :cmp AND TRIM("BRNAM6") = :brn
              AND TRIM("DCDAM6") = '423' AND "DNOAM6" = :dno
              AND COALESCE(TRIM("STSAM6"), '') != 'I'
        """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno})
        for gl_yy, gl_mm in (gl_periods or {(yar, 1)}):
            void_dual_gl(db, yar=gl_yy, cmp_code=cmp_c, brn_code=brn_c, prd=gl_mm, dcd="423", dno=dno)
    else:
        db.execute(text("""
            DELETE FROM iszdta."BIKAM6"
            WHERE "YARAM6" = :yar AND TRIM("CMPAM6") = :cmp AND TRIM("BRNAM6") = :brn
              AND TRIM("DCDAM6") = '423' AND "DNOAM6" = :dno
        """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno})
        for gl_yy, gl_mm in (gl_periods or {(yar, 1)}):
            delete_dual_gl(db, yar=gl_yy, cmp_code=cmp_c, brn_code=brn_c, prd=gl_mm, dcd="423", dno=dno)


def _write_advance_voucher(
    db: Session,
    *,
    dno: int,
    cmp_c: str,
    brn_c: str,
    dep: str = "01",
    doc_ymd: int,
    doc_yy: int,
    doc_mm: int,
    items: List[Dict[str, Any]],
) -> Tuple[float, int, str, str]:
    """Lock selected BIKYM4 rows, write BIKAM6('423'), update BIKYM4, and post Dual GL."""
    if not items:
        raise HTTPException(status_code=400, detail="กรุณาเลือกรายการรับเงินมัดจำอย่างน้อย 1 รายการ")

    om_by_ser, om_by_ord, _, _ = _load_om5_st3_rt7_maps(db)
    seen = set()
    tot_amt = 0.0
    last_rdn = 0
    last_idt = doc_ymd
    first_cno = ""
    first_ser = ""
    cnt = 0

    for seq_idx, item in enumerate(items, start=1):
        y_yar = i(item.get("yar"))
        y_cmp = s(item.get("company_code") or cmp_c)
        y_brn = s(item.get("branch_code") or brn_c)
        y_dcd = s(item.get("dcd") or "120")
        y_dno = i(item.get("doc_no"))
        y_seq = i(item.get("seq") or 0)
        if y_cmp != cmp_c or y_brn != brn_c:
            raise HTTPException(status_code=400, detail="ไม่สามารถเบิกรายการข้ามบริษัทหรือสาขาได้")
        key = (y_yar, y_cmp, y_brn, y_dcd, y_dno, y_seq)
        if key in seen:
            raise HTTPException(status_code=400, detail=f"เลือกรายการเลขที่ {fmt_doc(y_dno)} ซ้ำกัน")
        seen.add(key)

        ym4 = db.execute(text("""
            SELECT "IDTYM4", TRIM(COALESCE("CNOYM4", '')), COALESCE("ORDYM4", 0),
                   TRIM(COALESCE("SERYM4", '')), COALESCE("BALYM4", 0),
                   TRIM(COALESCE("PRCYM4", '')), COALESCE(TRIM("STSYM4"), '')
            FROM iszdta."BIKYM4"
            WHERE "YARYM4" = :yar AND TRIM("CMPYM4") = :cmp AND TRIM("BRNYM4") = :brn
              AND TRIM("DCDYM4") = :dcd AND "DNOYM4" = :dno AND COALESCE("SEQYM4", 0) = :seq
            FOR UPDATE
        """), {"yar": y_yar, "cmp": y_cmp, "brn": y_brn, "dcd": y_dcd, "dno": y_dno, "seq": y_seq}).fetchone()
        if not ym4 or s(ym4[6]) == "I":
            raise HTTPException(status_code=404, detail=f"ไม่พบรายการรับเงินมัดจำเลขที่ {fmt_doc(y_dno)}")
        if s(ym4[5]) != "U":
            raise HTTPException(status_code=400, detail=f"ใบรับเงินมัดจำเลขที่ {fmt_doc(y_dno)} ถูกเบิกทดรองไปแล้ว")

        bal_amt = round(f(ym4[4]), 2)
        if bal_amt <= 0:
            raise HTTPException(status_code=400, detail=f"ใบรับเงินมัดจำเลขที่ {fmt_doc(y_dno)} มียอดคงเหลือ 0")

        req_pay = item.get("pay_amount")
        pay_amt = bal_amt if req_pay is None else round(f(req_pay), 2)
        if pay_amt <= 0 or pay_amt > bal_amt:
            raise HTTPException(
                status_code=400,
                detail=f"ยอดเบิกทดรองของใบรับเงินมัดจำเลขที่ {fmt_doc(y_dno)} ต้องมากกว่า 0 และไม่เกินยอดคงเหลือ ({bal_amt:,.2f} บาท)",
            )
        rem_amt = round(bal_amt - pay_amt, 2)
        next_prc = "P" if rem_amt == 0 else "U"

        idt_ym4 = i(ym4[0])
        cno = s(ym4[1])
        ord_no = i(ym4[2])
        ser_ym4 = s(ym4[3])
        om = om_by_ord.get((cmp_c, brn_c, cno, ord_no)) or om_by_ser.get((cmp_c, brn_c, ser_ym4)) or {}
        ser_val = ser_ym4 or om.get("chassis_no", "")
        sty_val = om.get("engine_no", "")
        if seq_idx == 1:
            first_cno = cno
            first_ser = ser_val

        db.execute(text("""
            INSERT INTO iszdta."BIKAM6" (
                "STSAM6","YARAM6","CNOAM6","CMPAM6","BRNAM6","IDTAM6","DCDAM6","DNOAM6","SEQAM6",
                "RCDAM6","RDNAM6","RSQAM6","RDTAM6","DEPAM6","PRTAM6","PRCAM6","ATPAM6",
                "CYTAM6","CYRAM6","ARSAM6","AOSAM6","ARGAM6","AOTAM6","ABLAM6","CPDAM6",
                "FLGAM6","ORDAM6","ABBAM6","SERAM6","STYAM6","TYPAM6"
            ) VALUES (
                'A', :yar, :cno, :cmp, :brn, :idt, '423', :dno, :seq,
                :rcd, :rdn, :rsq, :rdt, :dep, 'Y', 'U', 'C',
                'BHT', 1, :amt, :rem, :amt, :rem, 0, 0,
                'N', :ord, '', :ser, :sty, '3'
            )
        """), {
            "yar": doc_yy, "cno": cno[:7], "cmp": cmp_c[:2], "brn": brn_c[:2],
            "idt": doc_ymd, "dno": dno, "seq": seq_idx,
            "rcd": y_dcd[:3], "rdn": y_dno, "rsq": y_seq, "rdt": idt_ym4,
            "dep": (dep or "01")[:2], "amt": pay_amt, "rem": rem_amt,
            "ord": ord_no, "ser": ser_val[:20], "sty": sty_val[:20],
        })

        db.execute(text("""
            UPDATE iszdta."BIKYM4"
            SET "BALYM4" = :rem, "BCYYM4" = :rem, "PRCYM4" = :prc
            WHERE "YARYM4" = :yar AND TRIM("CMPYM4") = :cmp AND TRIM("BRNYM4") = :brn
              AND TRIM("DCDYM4") = :dcd AND "DNOYM4" = :dno AND COALESCE("SEQYM4", 0) = :seq
        """), {"rem": rem_amt, "prc": next_prc, "yar": y_yar, "cmp": y_cmp, "brn": y_brn, "dcd": y_dcd, "dno": y_dno, "seq": y_seq})

        tot_amt = round(tot_amt + pay_amt, 2)
        last_rdn = y_dno
        last_idt = idt_ym4
        cnt = seq_idx

    if tot_amt != 0:
        nar = f"เบิกเงินทดรองจ่าย เงินมัดจำป้ายแดง {cnt:>3d} คัน"
        pfx = f"{brn_c}01"
        for seq_gl, acct_code, dcr in ((1, "091700 ", "D"), (2, "091710 ", "C")):
            insert_dual_gl(
                db,
                yar=doc_yy,
                cmp_code=cmp_c,
                brn_code=brn_c,
                prd=doc_mm,
                dcd="423",
                dno=dno,
                seq=seq_gl,
                ddt=doc_ymd,
                pfx=pfx,
                acct_code=acct_code,
                dcr=dcr,
                amt=tot_amt,
                nar=nar,
                rvc="49995  ",
                rcd="115",
                rno=fmt_doc(last_rdn),
                rsq=seq_gl,
                rdt=last_idt,
                chq="",
                vat="N",
                lnk="N",
            )
    return tot_amt, cnt, first_cno, first_ser


def create_advance(
    db: Session,
    *,
    company_code: str,
    branch_code: str,
    department: str,
    doc_date: str,
    items: List[Dict[str, Any]],
) -> Dict[str, Any]:
    """Create new RPM220C advance voucher with BIKNB1('423') monthly numbering."""
    cmp_c, brn_c, dep, doc_ymd, doc_yy, doc_mm = _validate_header_and_date(
        db, company_code, branch_code, department, doc_date
    )
    if not items:
        raise HTTPException(status_code=400, detail="กรุณาเลือกรายการรับเงินมัดจำอย่างน้อย 1 รายการ")
    dno = next_biknb1_doc_no(db, doc_yy, cmp_c, brn_c, "423", doc_mm, commit_increment=True)
    tot_amt, cnt, _, _ = _write_advance_voucher(
        db, dno=dno, cmp_c=cmp_c, brn_c=brn_c, dep=dep,
        doc_ymd=doc_ymd, doc_yy=doc_yy, doc_mm=doc_mm, items=items,
    )
    db.commit()
    return {
        "success": True,
        "yar": doc_yy,
        "company_code": cmp_c,
        "branch_code": brn_c,
        "doc_no": dno,
        "doc_no_fmt": fmt_doc(dno),
        "total_amount": tot_amt,
        "item_count": cnt,
        "message": f"บันทึกเบิกเงินทดรองจ่ายมัดจำป้ายแดงเลขที่ {fmt_doc(dno)} เรียบร้อยแล้ว",
    }


def update_advance(
    db: Session,
    *,
    yar: int,
    cmp_c: str,
    brn_c: str,
    dno: int,
    company_code: str,
    branch_code: str,
    department: str,
    doc_date: str,
    items: List[Dict[str, Any]],
) -> Dict[str, Any]:
    """Edit RPM220C advance voucher: block if PRTAM6!='Y', run RETAM6 reversal, re-write same DNO."""
    cmp_c, brn_c = s(cmp_c), s(brn_c)
    if s(company_code) != cmp_c or s(branch_code) != brn_c:
        raise HTTPException(status_code=400, detail="ไม่สามารถเปลี่ยนบริษัทหรือสาขาของเอกสารเดิมได้")
    if not items:
        raise HTTPException(status_code=400, detail="กรุณาเลือกรายการรับเงินมัดจำอย่างน้อย 1 รายการ")

    existing = db.execute(text("""
        SELECT "IDTAM6", TRIM(COALESCE("PRTAM6", ''))
        FROM iszdta."BIKAM6"
        WHERE "YARAM6" = :yar AND TRIM("CMPAM6") = :cmp AND TRIM("BRNAM6") = :brn
          AND TRIM("DCDAM6") = '423' AND "DNOAM6" = :dno
          AND COALESCE(TRIM("STSAM6"), '') != 'I'
        FOR UPDATE
    """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno}).fetchall()
    if not existing:
        raise HTTPException(status_code=404, detail="ไม่พบใบเบิกเงินทดรองจ่ายที่ต้องการแก้ไข")
    if any(s(r[1]) != "Y" for r in existing):
        raise HTTPException(status_code=400, detail="เอกสารนี้ถูกนำไปคืนเงินทดรองหรือตัดยอดแล้ว ไม่สามารถแก้ไขได้")

    ym5_row = db.execute(text("""
        SELECT TRIM(COALESCE("PRTYM5", '')), TRIM(COALESCE("PRCYM5", ''))
        FROM iszdta."BIKYM5"
        WHERE "YARYM5" = :yar AND TRIM("CMPYM5") = :cmp AND TRIM("BRNYM5") = :brn
          AND TRIM("DCDYM5") = '175' AND "DNOYM5" = :dno AND COALESCE("SEQYM5", 1) = 1
          AND COALESCE(TRIM("STSYM5"), '') != 'I'
        FOR UPDATE
    """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno}).fetchone()
    if ym5_row and (s(ym5_row[0]) != "Y" or s(ym5_row[1]) != "U"):
        raise HTTPException(status_code=400, detail="เช็คของใบเบิกนี้ถูกหักบัญชีแล้ว ไม่สามารถแก้ไขใบเบิกได้")

    orig_ymd = i(existing[0][0])
    use_date = yymmdd_to_ddmmyy(orig_ymd) if orig_ymd > 0 else doc_date
    _, _, dep, doc_ymd, doc_yy, doc_mm = _validate_header_and_date(
        db, cmp_c, brn_c, department, use_date
    )
    if doc_yy != yar:
        raise HTTPException(status_code=400, detail="ไม่สามารถแก้ไขเอกสารข้ามปีบัญชีได้")

    _reverse_advance_voucher(db, yar, cmp_c, brn_c, dno)
    tot_amt, cnt, first_cno, first_ser = _write_advance_voucher(
        db, dno=dno, cmp_c=cmp_c, brn_c=brn_c, dep=dep,
        doc_ymd=doc_ymd, doc_yy=doc_yy, doc_mm=doc_mm, items=items,
    )
    if ym5_row:
        db.execute(text("""
            UPDATE iszdta."BIKYM5"
            SET "CNOYM5" = :cno, "DEPYM5" = :dep, "SERYM5" = :ser,
                "ACYYM5" = :amt, "BCYYM5" = :amt, "AMTYM5" = :amt, "BALYM5" = :amt
            WHERE "YARYM5" = :yar AND TRIM("CMPYM5") = :cmp AND TRIM("BRNYM5") = :brn
              AND TRIM("DCDYM5") = '175' AND "DNOYM5" = :dno AND COALESCE("SEQYM5", 1) = 1
        """), {
            "cno": first_cno[:7], "dep": dep[:2], "ser": first_ser[:20], "amt": tot_amt,
            "yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno,
        })
    db.commit()
    return {
        "success": True,
        "yar": yar,
        "company_code": cmp_c,
        "branch_code": brn_c,
        "doc_no": dno,
        "doc_no_fmt": fmt_doc(dno),
        "total_amount": tot_amt,
        "item_count": cnt,
        "message": f"แก้ไขใบเบิกเงินทดรองจ่ายเลขที่ {fmt_doc(dno)} เรียบร้อยแล้ว",
    }


def cancel_advance(
    db: Session,
    *,
    yar: int,
    cmp_c: str,
    brn_c: str,
    dno: int,
    reason: str = "",
) -> Dict[str, Any]:
    """Cancel RPM220C advance voucher: block if PRTAM6!='Y' or cheque cleared, restore BIKYM4, soft-void BIKAM6+GL."""
    cmp_c, brn_c = s(cmp_c), s(brn_c)
    existing = db.execute(text("""
        SELECT "IDTAM6", TRIM(COALESCE("PRTAM6", ''))
        FROM iszdta."BIKAM6"
        WHERE "YARAM6" = :yar AND TRIM("CMPAM6") = :cmp AND TRIM("BRNAM6") = :brn
          AND TRIM("DCDAM6") = '423' AND "DNOAM6" = :dno
          AND COALESCE(TRIM("STSAM6"), '') != 'I'
        FOR UPDATE
    """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno}).fetchall()
    if not existing:
        raise HTTPException(status_code=404, detail="ไม่พบใบเบิกเงินทดรองจ่ายที่ต้องการยกเลิก")
    if any(s(r[1]) != "Y" for r in existing):
        raise HTTPException(status_code=400, detail="เอกสารนี้ถูกนำไปคืนเงินทดรองหรือตัดยอดแล้ว ไม่สามารถยกเลิกได้")
    if i(existing[0][0]) > 0:
        check_lock_date(db, i(existing[0][0]), dcd="423", inclusive=False)

    ym5_row = db.execute(text("""
        SELECT TRIM(COALESCE("PRTYM5", '')), TRIM(COALESCE("PRCYM5", ''))
        FROM iszdta."BIKYM5"
        WHERE "YARYM5" = :yar AND TRIM("CMPYM5") = :cmp AND TRIM("BRNYM5") = :brn
          AND TRIM("DCDYM5") = '175' AND "DNOYM5" = :dno AND COALESCE("SEQYM5", 1) = 1
          AND COALESCE(TRIM("STSYM5"), '') != 'I'
        FOR UPDATE
    """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno}).fetchone()
    if ym5_row:
        if s(ym5_row[0]) != "Y" or s(ym5_row[1]) != "U":
            raise HTTPException(status_code=400, detail="เช็คของใบเบิกนี้ถูกหักบัญชีแล้ว ไม่สามารถยกเลิกใบเบิกได้")
        db.execute(text("""
            UPDATE iszdta."BIKYM5" SET "STSYM5" = 'I'
            WHERE "YARYM5" = :yar AND TRIM("CMPYM5") = :cmp AND TRIM("BRNYM5") = :brn
              AND TRIM("DCDYM5") = '175' AND "DNOYM5" = :dno AND COALESCE("SEQYM5", 1) = 1
        """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno})

    _reverse_advance_voucher(db, yar, cmp_c, brn_c, dno, soft_void=True)
    db.commit()
    return {
        "success": True,
        "doc_no": dno,
        "doc_no_fmt": fmt_doc(dno),
        "message": f"ยกเลิกใบเบิกเงินทดรองจ่ายเลขที่ {fmt_doc(dno)} และคืนยอดรับเงินมัดจำเรียบร้อยแล้ว",
    }


def _resolve_thai_month(db: Session, month_num: int) -> str:
    row = db.execute(text("""
        SELECT TRIM(COALESCE("TABTNM", ''))
        FROM iszdta."PAYTAB"
        WHERE TRIM(COALESCE("TABFMT", '')) = '1'
          AND TRIM(COALESCE("TABCID", '')) = 'MTH'
          AND TRIM(COALESCE("TABCNO", '')) = :cno
          AND COALESCE("TABSEQ", 0) = 0
        LIMIT 1
    """), {"cno": f"{month_num:02d}"}).scalar()
    return s(row) or _THAI_MONTHS_FALLBACK.get(month_num, "")


def _upsert_cheque_ym5(
    db: Session,
    *,
    yar: int,
    cmp_c: str,
    brn_c: str,
    dno: int,
    doc_ymd: int,
    dep: str,
    last_cno: str,
    last_ser: str,
    tot_amt: float,
    cheque_date: str,
    pay_in_type: str,
    bank_code: str,
    cheque_no: str,
) -> None:
    """AS/400 UPDYM5: insert or update BIKYM5('175', SEQ=1) when PRCYM5 == 'U'."""
    chq_ymd = ddmmyy_to_yymmdd(cheque_date)
    if not validate_yymmdd(chq_ymd):
        raise HTTPException(status_code=400, detail="วันที่เช็คไม่ถูกต้อง (รูปแบบ วว/ดด/ปป)")
    pin = s(pay_in_type).upper()
    if pin not in ("L", "U"):
        raise HTTPException(status_code=400, detail="ประเภทเช็คต้องเป็น L (ในเขต) หรือ U (ต่างจังหวัด)")
    bnk = s(bank_code).upper()
    if not bnk or bnk not in load_bikcde_map(db, "BK"):
        raise HTTPException(status_code=400, detail="ไม่พบรหัสธนาคารในระบบ")
    cqno = s(cheque_no)[:8]

    existing = db.execute(text("""
        SELECT TRIM(COALESCE("PRCYM5", '')), COALESCE(TRIM("STSYM5"), '')
        FROM iszdta."BIKYM5"
        WHERE "YARYM5" = :yar AND TRIM("CMPYM5") = :cmp AND TRIM("BRNYM5") = :brn
          AND TRIM("DCDYM5") = '175' AND "DNOYM5" = :dno AND COALESCE("SEQYM5", 1) = 1
        FOR UPDATE
    """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno}).fetchone()

    params = {
        "yar": yar, "cmp": cmp_c[:2], "brn": brn_c[:2], "dno": dno,
        "cno": last_cno[:7], "idt": doc_ymd, "dep": (dep or "01")[:2],
        "amt": tot_amt, "cdt": chq_ymd, "bnk": bnk[:3], "nte": cqno,
        "pay": pin[:1], "ser": last_ser[:20],
    }
    if existing:
        if s(existing[1]) != "I" and s(existing[0]) != "U":
            raise HTTPException(status_code=400, detail="เช็คใบนี้ถูกหักบัญชีแล้ว ไม่สามารถแก้ไขข้อมูลเช็คได้")
        db.execute(text("""
            UPDATE iszdta."BIKYM5"
            SET "STSYM5" = 'A', "CNOYM5" = :cno, "IDTYM5" = :idt, "DEPYM5" = :dep,
                "CQPYM5" = 'U', "CQSYM5" = 'O', "ATPYM5" = 'C', "CYTYM5" = 'BHT', "CYRYM5" = 1,
                "ACYYM5" = :amt, "BCYYM5" = :amt, "AMTYM5" = :amt, "BALYM5" = :amt,
                "CDTYM5" = :cdt, "CPDYM5" = :cdt, "BNKYM5" = :bnk, "NTEYM5" = :nte,
                "PAYYM5" = :pay, "NTYYM5" = '3', "ABBYM5" = 'CHQ', "SERYM5" = :ser,
                "PRTYM5" = 'Y', "PRCYM5" = 'U', "FLGYM5" = 'N'
            WHERE "YARYM5" = :yar AND TRIM("CMPYM5") = :cmp AND TRIM("BRNYM5") = :brn
              AND TRIM("DCDYM5") = '175' AND "DNOYM5" = :dno AND COALESCE("SEQYM5", 1) = 1
        """), params)
    else:
        db.execute(text("""
            INSERT INTO iszdta."BIKYM5" (
                "STSYM5","YARYM5","CNOYM5","CMPYM5","IDTYM5","DCDYM5","DNOYM5","SEQYM5",
                "BRNYM5","DEPYM5","PRTYM5","PRCYM5","CQPYM5","CQSYM5","ATPYM5","CYTYM5",
                "CYRYM5","ACYYM5","BCYYM5","AMTYM5","BALYM5","CDTYM5","BNKYM5","NTEYM5",
                "PAYYM5","NTYYM5","CPDYM5","FLGYM5","ABBYM5","SERYM5"
            ) VALUES (
                'A', :yar, :cno, :cmp, :idt, '175', :dno, 1,
                :brn, :dep, 'Y', 'U', 'U', 'O', 'C', 'BHT',
                1, :amt, :amt, :amt, :amt, :cdt, :bnk, :nte,
                :pay, '3', :cdt, 'N', 'CHQ', :ser
            )
        """), params)
    db.commit()


def build_print_payload(
    db: Session,
    *,
    yar: int,
    cmp_c: str,
    brn_c: str,
    dno: int,
    cheque_date: Optional[str] = None,
    pay_in_type: Optional[str] = None,
    bank_code: Optional[str] = None,
    cheque_no: Optional[str] = None,
) -> Dict[str, Any]:
    """Build RPR220P approval listing payload and optional APR271PT cheque payload."""
    cmp_c, brn_c = s(cmp_c), s(brn_c)
    rows = db.execute(text("""
        SELECT "YARAM6" AS yar, TRIM("CMPAM6") AS cmp, TRIM("BRNAM6") AS brn,
               TRIM("DCDAM6") AS dcd, "DNOAM6" AS dno, "SEQAM6" AS seq,
               "IDTAM6" AS idt, TRIM(COALESCE("DEPAM6", '01')) AS dep,
               TRIM(COALESCE("PRTAM6", '')) AS prt, TRIM(COALESCE("CNOAM6", '')) AS cno,
               TRIM(COALESCE("RCDAM6", '120')) AS rcd, "RDNAM6" AS rdn,
               COALESCE("RSQAM6", 0) AS rsq, "RDTAM6" AS rdt,
               COALESCE("ARGAM6", "ARSAM6", 0) AS amt,
               TRIM(COALESCE("SERAM6", '')) AS ser, TRIM(COALESCE("STYAM6", '')) AS sty,
               "ORDAM6" AS ord_no
        FROM iszdta."BIKAM6"
        WHERE "YARAM6" = :yar AND TRIM("CMPAM6") = :cmp AND TRIM("BRNAM6") = :brn
          AND TRIM("DCDAM6") = '423' AND "DNOAM6" = :dno
          AND COALESCE(TRIM("STSAM6"), '') != 'I'
        ORDER BY "SEQAM6" ASC
    """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno}).mappings().fetchall()
    if not rows:
        raise HTTPException(status_code=404, detail="ไม่พบใบเบิกเงินทดรองจ่ายในระบบ")

    items = _enrich_advance_rows(db, rows, yar, cmp_c, brn_c)
    tot_amt = round(sum(it["amount"] for it in items), 2)
    h = rows[0]
    first_item = items[0]
    last_item = items[-1]

    if cheque_date and s(cheque_date):
        if tot_amt == 0:
            raise HTTPException(status_code=400, detail="ยอดเงินรวมเป็น 0 ไม่สามารถออกเช็คได้")
        _upsert_cheque_ym5(
            db, yar=yar, cmp_c=cmp_c, brn_c=brn_c, dno=dno,
            doc_ymd=i(h["idt"]), dep=s(h["dep"]) or "01",
            last_cno=first_item["customer_code"], last_ser=first_item["chassis_no"],
            tot_amt=tot_amt, cheque_date=cheque_date,
            pay_in_type=pay_in_type or "L", bank_code=bank_code or "",
            cheque_no=cheque_no or "",
        )

    cm_map = load_bikcde_map(db, "CM")
    bn_map = load_bikcde_map(db, "BN")
    bk_map = load_bikcde_map(db, "BK")
    resolve_cust = load_customer_cache(db)
    ym5 = _load_ym5_175_map(db).get((yar, cmp_c, brn_c, dno))

    cheque_payload = None
    if ym5 and i(ym5["cheque_date_ymd"]) > 0:
        c_ymd = i(ym5["cheque_date_ymd"])
        c_yy = c_ymd // 10000
        c_mm = (c_ymd // 100) % 100
        c_dd = c_ymd % 100
        m_name = _resolve_thai_month(db, c_mm)
        thai_date = f"{c_dd} {m_name} {2500 + c_yy + 43}" if m_name else ym5["cheque_date"]
        c_info = resolve_cust(last_item["customer_code"], brn_c)
        raw_payee = (
            c_info.get("short_name") if last_item["customer_code"].startswith("1") else c_info.get("name")
        ) or last_item["customer_name"] or last_item["customer_code"]
        bnk = ym5["bank_code"]
        cheque_payload = {
            "has_cheque": True,
            "cheque_date": ym5["cheque_date"],
            "thai_cheque_date": thai_date,
            "pay_in_type": ym5["pay_in_type"],
            "bank_code": bnk,
            "bank_name": bk_map.get(bnk, {}).get("tnm", bnk),
            "cheque_no": ym5["cheque_no"],
            "raw_payee_name": raw_payee,
            "payee_name": f"{raw_payee}////",
            "amount": tot_amt,
            "amount_masked": f"{tot_amt:,.2f}**",
            "thai_baht_text": thai_baht_text(tot_amt),
            "is_ac_payee_only": True,
            "is_editable": s(ym5["prc_flag"]) == "U",
        }

    now = datetime.now()
    return {
        "form_type": "RPR220P",
        "report_title": "รายงานขออนุมัติเบิกเงินทดรองจ่ายเงินมัดจำป้ายแดง",
        "company_code": cmp_c,
        "company_name": cm_map.get(cmp_c, {}).get("tnm", cmp_c),
        "branch_code": brn_c,
        "branch_name": bn_map.get(f"{cmp_c}{brn_c}", {}).get("tnm", brn_c),
        "doc_no": dno,
        "doc_no_fmt": fmt_doc(dno),
        "voucher_no_display": f"ADV-{fmt_doc(dno)}",
        "doc_date": yymmdd_to_ddmmyy(h["idt"]),
        "print_date": now.strftime("%d/%m/") + f"{now.year % 100:02d}",
        "print_time": now.strftime("%H:%M:%S"),
        "items": [
            {
                "seq": it["seq"],
                "adv_rec_no": it["adv_rec_no_fmt"],
                "adv_rec_date": it["adv_rec_date"],
                "product_name": it["product_name"],
                "cust_order": it["order_no_fmt"],
                "engine_no": it["engine_no"],
                "chassis_no": it["chassis_no"],
                "customer_name": it["customer_name"],
                "tax_inv_no": it["tax_inv_no"],
                "tax_inv_date": it["tax_inv_date"],
                "red_plate": it["red_plate"],
                "amount": it["amount"],
            }
            for it in items
        ],
        "total_amount": tot_amt,
        "thai_baht_text": thai_baht_text(tot_amt),
        "cheque": cheque_payload,
    }
