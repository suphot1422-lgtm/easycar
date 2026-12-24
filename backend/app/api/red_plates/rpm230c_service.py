"""
Service layer for RPM230C — Red Plate Advance Return / Clearance
(RPM230 >=2019 VAT/CN + RPM232 <=2018 pre-VAT, BIKAM7 '424' TYPAM7='3',
BIKAM6 '423', BIKRM1, BIKRM2 '424', BIKSV1, Dual GL GSKGT1/GSKGMM, RPR230P & RPM231P).
"""
from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.api.red_plates.red_common import (
    check_lock_date,
    ddmmyy_to_yymmdd,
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
    resolve_customer,
    s,
    thai_baht_text,
    validate_yymmdd,
    void_dual_gl,
    yymmdd_to_ddmmyy,
)
from app.api.red_plates.rpm220c_service import _load_om5_st3_rt7_maps


def _normalize_year_mode(raw: Optional[str], default: str = "ge19") -> str:
    val = s(raw).lower()
    if val in ("all", ""):
        return "ALL" if default == "ALL" else default
    if val in ("ge19", "2019_plus", ">=19", "19"):
        return "ge19"
    if val in ("le18", "pre_2019", "pre_2018", "<=18", "18"):
        return "le18"
    return default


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


def _load_rt7_detail_map(db: Session) -> Tuple[
    Dict[Tuple[int, str, str, int], Dict[str, Any]],
    Dict[Tuple[str, str, str, str, int], Dict[str, Any]],
]:
    """Load BIKRT7('171') keyed by (yar,cmp,brn,dno) and by (cmp,brn,cno,reg,rgn)."""
    by_doc: Dict[Tuple[int, str, str, int], Dict[str, Any]] = {}
    by_plate: Dict[Tuple[str, str, str, str, int], Dict[str, Any]] = {}
    rows = db.execute(text("""
        SELECT "YARRT7", TRIM(COALESCE("CMPRT7", '')), TRIM(COALESCE("BRNRT7", '')),
               "DNORT7", "IDTRT7", TRIM(COALESCE("CNORT7", '')),
               TRIM(COALESCE("REGRT7", '')), COALESCE("RGNRT7", 0),
               TRIM(COALESCE("PRVRT7", '')), TRIM(COALESCE("NARRT7", ''))
        FROM iszdta."BIKRT7"
        WHERE TRIM(COALESCE("DCDRT7", '')) = '171'
          AND COALESCE("SEQRT7", 1) = 1
          AND COALESCE(TRIM("STSRT7"), '') != 'I'
        ORDER BY "IDTRT7" DESC
    """)).fetchall()
    for r in rows:
        info = {
            "yar": i(r[0]), "cmp": s(r[1]), "brn": s(r[2]), "dno": i(r[3]),
            "idt": i(r[4]), "cno": s(r[5]), "reg": s(r[6]), "rgn": i(r[7]),
            "prv": s(r[8]) or "01", "nar": s(r[9]),
        }
        kd = (info["yar"], info["cmp"], info["brn"], info["dno"])
        if kd not in by_doc:
            by_doc[kd] = info
        kp = (info["cmp"], info["brn"], info["cno"], info["reg"], info["rgn"])
        if kp not in by_plate:
            by_plate[kp] = info
    return by_doc, by_plate


def _load_am6_map(db: Session) -> Dict[Tuple[int, str, str, str, int, int], Dict[str, Any]]:
    rows = db.execute(text("""
        SELECT "YARAM6", TRIM(COALESCE("CMPAM6", '')), TRIM(COALESCE("BRNAM6", '')),
               TRIM(COALESCE("DCDAM6", '423')), "DNOAM6", "SEQAM6",
               "IDTAM6", "RDNAM6", "RDTAM6", "ORDAM6",
               TRIM(COALESCE("CNOAM6", '')), TRIM(COALESCE("SERAM6", '')),
               TRIM(COALESCE("STYAM6", '')), COALESCE("ARGAM6", "ARSAM6", 0),
               TRIM(COALESCE("PRTAM6", ''))
        FROM iszdta."BIKAM6"
        WHERE TRIM(COALESCE("DCDAM6", '')) = '423'
          AND TRIM(COALESCE("TYPAM6", '')) = '3'
          AND COALESCE(TRIM("STSAM6"), '') != 'I'
    """)).fetchall()
    return {
        (i(r[0]), s(r[1]), s(r[2]), s(r[3]), i(r[4]), i(r[5])): {
            "yar": i(r[0]), "cmp": s(r[1]), "brn": s(r[2]), "dcd": s(r[3]),
            "dno": i(r[4]), "seq": i(r[5]), "idt": i(r[6]), "rdn": i(r[7]),
            "rdt": i(r[8]), "ord_no": i(r[9]), "cno": s(r[10]),
            "ser": s(r[11]), "sty": s(r[12]), "amt": round(f(r[13]), 2), "prt": s(r[14]),
        }
        for r in rows
    }


def _get_vat_rate(db: Session) -> float:
    val = db.execute(text("""
        SELECT "VA2CDE" FROM iszdta."BIKCDE"
        WHERE TRIM(COALESCE("FMTCDE", '')) = '1'
          AND TRIM(COALESCE("CIDCDE", '')) = 'VA'
          AND TRIM(COALESCE("CNOCDE", '')) = '5'
        LIMIT 1
    """)).scalar()
    rate = f(val)
    return rate if rate > 0 else 7.0


def _infer_year_mode(rdt_val: int, yar_val: int) -> str:
    if rdt_val > 0:
        return "ge19" if rdt_val >= 190000 else "le18"
    return "ge19" if yar_val >= 19 else "le18"


def _fmt_plate(reg: str, rno_raw: Any) -> str:
    rg = s(reg)
    rn = s(rno_raw)
    if not rg and not rn:
        return ""
    if rn.isdigit():
        rn_val = int(rn)
        rn_disp = f"{rn_val:04d}" if rn_val > 0 else ""
    else:
        rn_disp = rn
    return f"{rg}-{rn_disp}" if rg and rn_disp else (rg or rn_disp)


def _load_vat_posted_set(db: Session) -> set:
    """Load (yar, cmp, brn, rno) keys from BIKSV1 where VUPSV1='Y' (VAT posted)."""
    rows = db.execute(text("""
        SELECT "YARSV1", TRIM(COALESCE("CMPSV1", '')), TRIM(COALESCE("BRNSV1", '')),
               TRIM(COALESCE("RNOSV1", ''))
        FROM iszdta."BIKSV1"
        WHERE TRIM(COALESCE("RCDSV1", '')) = '115'
          AND TRIM(COALESCE("VUPSV1", '')) = 'Y'
          AND COALESCE(TRIM("STSSV1"), '') != 'I'
    """)).fetchall()
    return {(i(r[0]), s(r[1]), s(r[2]), s(r[3])) for r in rows}


def list_returns(
    db: Session,
    *,
    company_code: Optional[str] = "ALL",
    branch_code: Optional[str] = "ALL",
    department: Optional[str] = "ALL",
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    year_mode: Optional[str] = "ALL",
    status_filter: Optional[str] = "ALL",
    action_filter: Optional[str] = "ALL",
    search: Optional[str] = None,
    limit: int = 500,
    offset: int = 0,
) -> Dict[str, Any]:
    """List RPM230C return vouchers from BIKAM7 (DCD='424', TYP='3') grouped per voucher."""
    st_f = s(status_filter).upper() or "ALL"
    act_f = s(action_filter).upper() or "ALL"
    conds = [
        'TRIM(COALESCE("DCDAM7", \'\')) = \'424\'',
        'TRIM(COALESCE("TYPAM7", \'\')) = \'3\'',
    ]
    if st_f in ("ACTIVE", "A"):
        conds.append('COALESCE(TRIM("STSAM7"), \'\') != \'I\'')
    elif st_f in ("CANCELLED", "I"):
        conds.append('TRIM(COALESCE("STSAM7", \'\')) = \'I\'')

    params: Dict[str, Any] = {}
    if company_code and company_code.upper() not in ("ALL", ""):
        conds.append('TRIM("CMPAM7") = :cmp')
        params["cmp"] = s(company_code)
    if branch_code and branch_code.upper() not in ("ALL", ""):
        conds.append('TRIM("BRNAM7") = :brn')
        params["brn"] = s(branch_code)
    if department and department.upper() not in ("ALL", ""):
        conds.append('TRIM(COALESCE("DEPAM7", \'01\')) = :dep')
        params["dep"] = s(department)
    f_ymd = _parse_filter_date(date_from)
    t_ymd = _parse_filter_date(date_to)
    if f_ymd:
        conds.append('"IDTAM7" >= :f_ymd')
        params["f_ymd"] = f_ymd
    if t_ymd:
        conds.append('"IDTAM7" <= :t_ymd')
        params["t_ymd"] = t_ymd

    rows = db.execute(text(f"""
        SELECT "YARAM7" AS yar, TRIM("CMPAM7") AS cmp, TRIM("BRNAM7") AS brn,
               TRIM("DCDAM7") AS dcd, "DNOAM7" AS dno, "SEQAM7" AS seq,
               "IDTAM7" AS idt, TRIM(COALESCE("DEPAM7", '01')) AS dep,
               "RDNAM7" AS rdn, COALESCE("RSQAM7", 0) AS rsq, "RDTAM7" AS rdt,
               TRIM(COALESCE("CNOAM7", '')) AS cno, TRIM(COALESCE("SERAM7", '')) AS ser,
               TRIM(COALESCE("STYAM7", '')) AS sty, TRIM(COALESCE("RCNAM7", '')) AS rcn,
               TRIM(COALESCE("RNOAM7", '')) AS rno,
               COALESCE("ARAAM7", "ARGAM7", "ABLAM7", "ARSAM7", 0) AS amt,
               COALESCE(TRIM("STSAM7"), '') AS sts
        FROM iszdta."BIKAM7"
        WHERE {" AND ".join(conds)}
        ORDER BY "IDTAM7" DESC, "DNOAM7" DESC, "SEQAM7" ASC
    """), params).mappings().fetchall()

    grouped: Dict[Tuple[int, str, str, int], List[Any]] = {}
    for r in rows:
        grouped.setdefault((i(r["yar"]), s(r["cmp"]), s(r["brn"]), i(r["dno"])), []).append(r)

    cm_map = load_bikcde_map(db, "CM")
    bn_map = load_bikcde_map(db, "BN")
    am6_map = _load_am6_map(db)
    vat_posted_set = _load_vat_posted_set(db)
    resolve_cust = load_customer_cache(db)
    ym_filter = _normalize_year_mode(year_mode, default="ALL")
    q = s(search).lower()

    all_items: List[Dict[str, Any]] = []
    ge19_cnt = le18_cnt = 0
    tot_amt = 0.0

    for (yar, cmp_c, brn_c, dno), grp in grouped.items():
        active_rows = [x for x in grp if s(x["sts"]) != "I"]
        raw_sts = "A" if active_rows else "I"
        calc_rows = active_rows if active_rows else grp
        h = calc_rows[0]

        rdt_val = i(h["rdt"])
        am6 = am6_map.get((rdt_val // 10000 if rdt_val > 0 else yar, cmp_c, brn_c, "423", i(h["rdn"]), i(h["rsq"])))
        v_ym = _infer_year_mode(i(am6["rdt"]) if am6 else rdt_val, yar)
        if ym_filter in ("ge19", "le18") and v_ym != ym_filter:
            continue

        plates: List[str] = []
        custs: List[str] = []
        search_parts = [str(dno), fmt_doc(dno), str(i(h["rdn"])), fmt_doc(i(h["rdn"]))]
        sum_amt = 0.0
        for x in calc_rows:
            sum_amt = round(sum_amt + f(x["amt"]), 2)
            pl = _fmt_plate(s(x["rcn"]), s(x["rno"]))
            if pl and pl not in plates:
                plates.append(pl)
            cno = s(x["cno"])
            cname = resolve_cust(cno, brn_c).get("name", "") or cno
            if cname and cname not in custs:
                custs.append(cname)
            search_parts.extend([cno, cname, s(x["ser"]), s(x["sty"]), pl])

        if q and q not in " ".join(search_parts).lower():
            continue

        is_active = raw_sts == "A"
        vat_posted = (yar, cmp_c, brn_c, f"424/{fmt_doc(dno)}") in vat_posted_set
        is_editable = is_active and not vat_posted
        is_cancellable = is_editable
        lock_reason = (
            "เอกสารนี้ถูกยกเลิกแล้ว ไม่สามารถแก้ไขได้"
            if not is_active
            else ("ใบลดหนี้ถูกโอนยื่นภาษีขายแล้ว ไม่สามารถแก้ไขหรือยกเลิกได้" if vat_posted else "")
        )
        if act_f == "EDITABLE" and not is_editable:
            continue
        if act_f == "VIEW_ONLY" and is_editable:
            continue
        if v_ym == "ge19":
            ge19_cnt += 1
        else:
            le18_cnt += 1
        if is_active:
            tot_amt = round(tot_amt + sum_amt, 2)

        adv_no = i(h["rdn"])
        adv_yar = rdt_val // 10000 if rdt_val > 0 else yar
        cust_sum = custs[0] if len(custs) == 1 else (f"{custs[0]} (+{len(custs) - 1})" if custs else "-")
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
            "department": s(h["dep"]) or "01",
            "adv_doc_yar": adv_yar,
            "adv_doc_no": adv_no,
            "adv_doc_no_fmt": fmt_doc(adv_no),
            "adv_doc_date": yymmdd_to_ddmmyy(rdt_val),
            "adv_doc_date_ymd": rdt_val,
            "year_mode": v_ym,
            "item_count": len(calc_rows),
            "customer_summary": cust_sum,
            "plate_summary": ", ".join(plates) if plates else "-",
            "chassis_preview": s(h["ser"]),
            "total_amount": sum_amt,
            "has_credit_note": v_ym == "ge19",
            "status_flag": raw_sts,
            "status_text": "ปกติ" if is_active else "ยกเลิก",
            "status_label": "ปกติ" if is_active else "ยกเลิก",
            "vat_posted": vat_posted,
            "lock_reason": lock_reason,
            "is_editable": is_editable,
            "is_cancellable": is_cancellable,
            "can_reprint": is_active,
        })

    total = len(all_items)
    sliced = all_items[offset: offset + limit]
    return {
        "items": sliced,
        "total": total,
        "total_amount": tot_amt,
        "summary": {
            "total_count": total,
            "ge19_count": ge19_cnt,
            "le18_count": le18_cnt,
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
    """Peek next monthly BIKNB1('424') doc number and check DA/423 lock/future date."""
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
        nxt = peek_biknb1_doc_no(db, yy, cmp_c, brn_c, "424", mm)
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


def list_pending_advances(
    db: Session,
    *,
    company_code: Optional[str] = "ALL",
    branch_code: Optional[str] = "ALL",
    year_mode: Optional[str] = "ge19",
    adv_year: Optional[int] = None,
    adv_no: Optional[int] = None,
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """List pending BIKAM6 (DCD='423', TYP='3', PRTAM6='Y', STS!='I') filtered by RPM230/232 year_mode."""
    ym = _normalize_year_mode(year_mode, default="ge19")
    conds = [
        'TRIM(COALESCE("DCDAM6", \'\')) = \'423\'',
        'TRIM(COALESCE("TYPAM6", \'\')) = \'3\'',
        'TRIM(COALESCE("PRTAM6", \'\')) = \'Y\'',
        'COALESCE(TRIM("STSAM6"), \'\') != \'I\'',
    ]
    params: Dict[str, Any] = {}
    if ym == "ge19":
        conds.append('COALESCE("RDTAM6", 0) >= 190000')
    elif ym == "le18":
        conds.append('COALESCE("RDTAM6", 0) < 190000')

    if company_code and company_code.upper() not in ("ALL", ""):
        conds.append('TRIM("CMPAM6") = :cmp')
        params["cmp"] = s(company_code)
    if branch_code and branch_code.upper() not in ("ALL", ""):
        conds.append('TRIM("BRNAM6") = :brn')
        params["brn"] = s(branch_code)
    if adv_year is not None and adv_year > 0:
        conds.append('"YARAM6" = :adv_yar')
        params["adv_yar"] = adv_year
    if adv_no is not None and adv_no > 0:
        conds.append('"DNOAM6" = :adv_no')
        params["adv_no"] = adv_no

    rows = db.execute(text(f"""
        SELECT "YARAM6" AS yar, TRIM("CMPAM6") AS cmp, TRIM("BRNAM6") AS brn,
               TRIM("DCDAM6") AS dcd, "DNOAM6" AS dno, "SEQAM6" AS seq,
               "IDTAM6" AS idt, TRIM(COALESCE("DEPAM6", '01')) AS dep,
               TRIM(COALESCE("RCDAM6", '120')) AS rcd, "RDNAM6" AS rdn,
               COALESCE("RSQAM6", 0) AS rsq, "RDTAM6" AS rdt,
               COALESCE("ORDAM6", 0) AS ord_no, TRIM(COALESCE("CNOAM6", '')) AS cno,
               TRIM(COALESCE("SERAM6", '')) AS ser, TRIM(COALESCE("STYAM6", '')) AS sty,
               COALESCE("ARGAM6", "ARSAM6", 0) AS amt
        FROM iszdta."BIKAM6"
        WHERE {" AND ".join(conds)}
        ORDER BY "IDTAM6" DESC, "DNOAM6" DESC, "SEQAM6" ASC
    """), params).mappings().fetchall()

    om_by_ser, om_by_ord, st3_map, _ = _load_om5_st3_rt7_maps(db)
    rt7_by_doc, _ = _load_rt7_detail_map(db)
    prd_map = load_product_map(db)
    ac_map = load_bikcde_map(db, "AC")
    resolve_cust = load_customer_cache(db)
    q = s(search).lower()

    items: List[Dict[str, Any]] = []
    vouchers_map: Dict[Tuple[int, str, str, int], Dict[str, Any]] = {}

    for r in rows:
        yar, cmp_c, brn_c, dno = i(r["yar"]), s(r["cmp"]), s(r["brn"]), i(r["dno"])
        cno, ser, ord_no = s(r["cno"]), s(r["ser"]), i(r["ord_no"])
        rdn, rdt = i(r["rdn"]), i(r["rdt"])
        rdt_yar = rdt // 10000 if rdt > 0 else yar

        om = om_by_ser.get((cmp_c, brn_c, ser)) or om_by_ord.get((cmp_c, brn_c, cno, ord_no)) or {}
        if not ord_no:
            ord_no = i(om.get("ord_no"))
        prd_c = om.get("product_code", "")
        prd_nm = prd_map.get(prd_c, prd_c)
        eng = s(r["sty"]) or om.get("engine_no", "")
        chs = ser or om.get("chassis_no", "")
        ap_no = i(om.get("ap_no"))
        ap_dt = i(om.get("ap_dt"))
        if ap_no <= 0 and chs:
            st3 = st3_map.get((cmp_c, brn_c, chs))
            if st3:
                ap_no, ap_dt = st3

        rt7 = rt7_by_doc.get((rdt_yar, cmp_c, brn_c, rdn)) or rt7_by_doc.get((yar, cmp_c, brn_c, rdn)) or {}
        pfx = rt7.get("reg", "")
        pno = i(rt7.get("rgn"))
        prv = rt7.get("prv", "01") or "01"
        red_plate = _fmt_plate(pfx, pno) or "-"
        cust_nm = resolve_cust(cno, brn_c).get("name", "") or cno
        amt = round(f(r["amt"]), 2)

        item = {
            "yar": yar,
            "company_code": cmp_c,
            "branch_code": brn_c,
            "dcd": s(r["dcd"]) or "423",
            "adv_no": dno,
            "adv_no_fmt": fmt_doc(dno),
            "seq": i(r["seq"]),
            "adv_date": yymmdd_to_ddmmyy(r["idt"]),
            "adv_date_ymd": i(r["idt"]),
            "adv_rec_yar": rdt_yar,
            "adv_rec_dcd": s(r["rcd"]) or "120",
            "adv_rec_no": rdn,
            "adv_rec_no_fmt": fmt_doc(rdn),
            "adv_rec_seq": i(r["rsq"]),
            "adv_rec_date": yymmdd_to_ddmmyy(rdt),
            "adv_rec_date_ymd": rdt,
            "year_mode": _infer_year_mode(rdt, yar),
            "customer_code": cno,
            "customer_name": cust_nm,
            "order_year": rdt_yar,
            "order_no": ord_no,
            "order_no_fmt": fmt_doc(ord_no) if ord_no > 0 else "",
            "engine_no": eng,
            "chassis_no": chs,
            "product_code": prd_c,
            "product_name": prd_nm,
            "tax_inv_no": fmt_doc(ap_no) if ap_no > 0 else "",
            "tax_inv_date": yymmdd_to_ddmmyy(ap_dt) if ap_dt > 0 else "",
            "plate_prefix": pfx,
            "plate_no": pno,
            "province_code": prv,
            "province_name": ac_map.get(prv, {}).get("tnm", prv),
            "red_plate": red_plate,
            "amount": amt,
        }
        if q:
            hay = " ".join(str(item[k]) for k in (
                "adv_no_fmt", "adv_rec_no_fmt", "customer_code", "customer_name",
                "order_no_fmt", "engine_no", "chassis_no", "red_plate", "product_name"
            )).lower()
            if q not in hay:
                continue
        items.append(item)

        vk = (yar, cmp_c, brn_c, dno)
        if vk not in vouchers_map:
            vouchers_map[vk] = {
                "yar": yar, "company_code": cmp_c, "branch_code": brn_c,
                "adv_no": dno, "adv_no_fmt": fmt_doc(dno),
                "adv_date": item["adv_date"], "item_count": 0, "total_amount": 0.0,
            }
        vouchers_map[vk]["item_count"] += 1
        vouchers_map[vk]["total_amount"] = round(vouchers_map[vk]["total_amount"] + amt, 2)

    return {
        "items": items,
        "vouchers": list(vouchers_map.values()),
        "total": len(items),
        "total_amount": round(sum(it["amount"] for it in items), 2),
    }


def _enrich_return_rows(
    db: Session,
    rows: List[Any],
    yar: int,
    cmp_c: str,
    brn_c: str,
) -> List[Dict[str, Any]]:
    """Enrich BIKAM7 rows with BIKAM6, BIKOM5, BIKPM1, BIKST3('115'), BIKRT7('171'), customer names."""
    om_by_ser, om_by_ord, st3_map, _ = _load_om5_st3_rt7_maps(db)
    rt7_by_doc, rt7_by_plate = _load_rt7_detail_map(db)
    am6_map = _load_am6_map(db)
    prd_map = load_product_map(db)
    ac_map = load_bikcde_map(db, "AC")
    resolve_cust = load_customer_cache(db)
    enriched: List[Dict[str, Any]] = []

    for r in rows:
        cno = s(r["cno"])
        ser = s(r["ser"])
        rdn = i(r["rdn"])
        rsq = i(r["rsq"])
        rdt = i(r["rdt"])
        rcd = s(r["rcd"]) or "423"
        rdt_yar = rdt // 10000 if rdt > 0 else yar
        am6 = am6_map.get((rdt_yar, cmp_c, brn_c, rcd, rdn, rsq)) or {}

        ord_no = i(r["ord_no"]) or i(am6.get("ord_no"))
        om = om_by_ser.get((cmp_c, brn_c, ser)) or om_by_ord.get((cmp_c, brn_c, cno, ord_no)) or {}
        if not ord_no:
            ord_no = i(om.get("ord_no"))
        prd_c = om.get("product_code", "")
        prd_nm = prd_map.get(prd_c, prd_c)
        eng = s(r["sty"]) or om.get("engine_no", "")
        chs = ser or om.get("chassis_no", "")

        ap_no = i(om.get("ap_no"))
        ap_dt = i(om.get("ap_dt"))
        if ap_no <= 0 and chs:
            st3 = st3_map.get((cmp_c, brn_c, chs))
            if st3:
                ap_no, ap_dt = st3

        reg = s(r["rcn"])
        rno_raw = s(r["rno"])
        pno = i(rno_raw) if rno_raw.isdigit() else 0
        prv = s(r["prv"]) or "01"

        adv_rec_no = i(am6.get("rdn"))
        adv_rec_dt = i(am6.get("rdt"))
        rt7 = (
            rt7_by_doc.get((adv_rec_dt // 10000 if adv_rec_dt > 0 else rdt_yar, cmp_c, brn_c, adv_rec_no))
            if adv_rec_no > 0 else None
        ) or rt7_by_plate.get((cmp_c, brn_c, cno, reg, pno)) or {}
        if adv_rec_no <= 0 and rt7:
            adv_rec_no = i(rt7.get("dno"))
            adv_rec_dt = i(rt7.get("idt"))
        elif adv_rec_no <= 0:
            adv_rec_no = rdn
            adv_rec_dt = rdt

        plate_disp = _fmt_plate(reg, rno_raw) or (
            _fmt_plate(rt7.get("reg", ""), rt7.get("rgn", 0)) if rt7 else "-"
        )
        cust_nm = resolve_cust(cno, brn_c).get("name", "") or cno
        amt = round(f(r["amt"]), 2)
        enriched.append({
            "seq": i(r["seq"]),
            "adv_doc_yar": rdt_yar,
            "adv_doc_no": rdn,
            "adv_doc_no_fmt": fmt_doc(rdn),
            "adv_doc_seq": rsq,
            "adv_doc_date": yymmdd_to_ddmmyy(rdt),
            "adv_doc_date_ymd": rdt,
            "adv_rec_no": adv_rec_no,
            "adv_rec_no_fmt": fmt_doc(adv_rec_no),
            "adv_rec_date": yymmdd_to_ddmmyy(adv_rec_dt),
            "adv_rec_date_ymd": adv_rec_dt,
            "customer_code": cno,
            "customer_name": cust_nm,
            "order_no": ord_no,
            "order_no_fmt": fmt_doc(ord_no) if ord_no > 0 else "",
            "engine_no": eng,
            "chassis_no": chs,
            "product_code": prd_c,
            "product_name": prd_nm,
            "tax_inv_no": fmt_doc(ap_no) if ap_no > 0 else "",
            "tax_inv_date": yymmdd_to_ddmmyy(ap_dt) if ap_dt > 0 else "",
            "province_code": prv,
            "province_name": ac_map.get(prv, {}).get("tnm", prv),
            "plate_prefix": reg,
            "plate_no": pno,
            "red_plate": plate_disp or "-",
            "amount": amt,
            "status": s(r["sts"]) or "A",
            "rt7_yar": i(rt7.get("yar")),
            "rt7_dno": i(rt7.get("dno")),
            "rt7_idt": i(rt7.get("idt")),
            "rt7_nar": s(rt7.get("nar")),
        })
    return enriched


def get_return_detail(
    db: Session,
    yar: int,
    cmp_c: str,
    brn_c: str,
    dno: int,
) -> Dict[str, Any]:
    """Fetch full RPM230C return voucher detail: BIKAM7 items, GSKGT1 GL lines, BIKSV1 VAT lines."""
    cmp_c, brn_c = s(cmp_c), s(brn_c)
    rows = db.execute(text("""
        SELECT "YARAM7" AS yar, TRIM("CMPAM7") AS cmp, TRIM("BRNAM7") AS brn,
               TRIM("DCDAM7") AS dcd, "DNOAM7" AS dno, "SEQAM7" AS seq,
               "IDTAM7" AS idt, TRIM(COALESCE("DEPAM7", '01')) AS dep,
               TRIM(COALESCE("RCDAM7", '423')) AS rcd, "RDNAM7" AS rdn,
               COALESCE("RSQAM7", 0) AS rsq, "RDTAM7" AS rdt,
               COALESCE("ORDAM7", 0) AS ord_no, TRIM(COALESCE("CNOAM7", '')) AS cno,
               TRIM(COALESCE("SERAM7", '')) AS ser, TRIM(COALESCE("STYAM7", '')) AS sty,
               TRIM(COALESCE("PRVAM7", '')) AS prv, TRIM(COALESCE("RCNAM7", '')) AS rcn,
               TRIM(COALESCE("RNOAM7", '')) AS rno,
               COALESCE("ARAAM7", "ARGAM7", "ABLAM7", "ARSAM7", 0) AS amt,
               COALESCE(TRIM("STSAM7"), '') AS sts
        FROM iszdta."BIKAM7"
        WHERE "YARAM7" = :yar AND TRIM("CMPAM7") = :cmp AND TRIM("BRNAM7") = :brn
          AND TRIM(COALESCE("DCDAM7", '')) = '424'
          AND TRIM(COALESCE("TYPAM7", '')) = '3'
          AND "DNOAM7" = :dno
        ORDER BY "SEQAM7" ASC
    """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno}).mappings().fetchall()
    if not rows:
        raise HTTPException(status_code=404, detail="ไม่พบใบคืนเงินทดรองจ่ายมัดจำป้ายแดงในระบบ")

    active_rows = [r for r in rows if s(r["sts"]) != "I"]
    is_active = len(active_rows) > 0
    show_rows = active_rows if is_active else rows
    h = show_rows[0]
    idt_ymd = i(h["idt"])
    idt_yy = idt_ymd // 10000 if idt_ymd > 0 else yar
    idt_mm = (idt_ymd // 100) % 100 if idt_ymd > 0 else 1

    items = _enrich_return_rows(db, show_rows, yar, cmp_c, brn_c)
    tot_amt = round(sum(it["amount"] for it in items), 2)
    rec_dt_ref = items[0]["adv_rec_date_ymd"] if items else i(h["rdt"])
    v_ym = _infer_year_mode(rec_dt_ref or i(h["rdt"]), yar)
    vat_rate = _get_vat_rate(db)
    vat_base = round(tot_amt / (1.0 + vat_rate / 100.0), 2) if v_ym == "ge19" else tot_amt
    vat_amt = round(tot_amt - vat_base, 2) if v_ym == "ge19" else 0.0

    gl_rows = db.execute(text("""
        SELECT g."SEQGT1" AS seq, TRIM(COALESCE(g."PFXGT1", '')) AS pfx,
               TRIM(COALESCE(g."AGPGT1", '')) || TRIM(COALESCE(g."ASGGT1", '')) ||
               TRIM(COALESCE(g."ATPGT1", '')) || TRIM(COALESCE(g."ARNGT1", '')) AS acct_code,
               TRIM(COALESCE(g."DCRGT1", 'D')) AS dcr, COALESCE(g."AMTGT1", 0) AS amt,
               TRIM(COALESCE(g."NARGT1", '')) AS nar, COALESCE(TRIM(g."STSGT1"), '') AS sts
        FROM iszdta."GSKGT1" g
        WHERE g."YARGT1" = :yar AND TRIM(g."CMPGT1") = :cmp AND TRIM(g."BRNGT1") = :brn
          AND g."PRDGT1" = :prd AND TRIM(g."DCDGT1") = '424' AND g."DNOGT1" = :dno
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

    sv1_rows = db.execute(text("""
        SELECT "RSQSV1" AS seq, TRIM(COALESCE("CNOSV1", '')) AS cno,
               TRIM(COALESCE("SERSV1", '')) AS ser, "RDNSV1" AS rdn, "RDTSV1" AS rdt,
               COALESCE("AC1SV1", 0) AS base_amt, COALESCE("VAMSV1", 0) AS vat_amt,
               COALESCE("VPCSV1", 7) AS vpc, TRIM(COALESCE("TNMSV1", '')) AS tnm,
               TRIM(COALESCE("VUPSV1", '')) AS vup
        FROM iszdta."BIKSV1"
        WHERE "YARSV1" = :yar AND TRIM("CMPSV1") = :cmp AND TRIM("BRNSV1") = :brn
          AND TRIM(COALESCE("RCDSV1", '')) = '115'
          AND TRIM(COALESCE("RNOSV1", '')) = :rno
          AND COALESCE(TRIM("STSSV1"), '') != 'I'
        ORDER BY "RSQSV1" ASC
    """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "rno": f"424/{fmt_doc(dno)}"}).mappings().fetchall()
    vat_posted = any(s(sv["vup"]) == "Y" for sv in sv1_rows)
    is_editable = is_active and not vat_posted
    is_cancellable = is_editable
    lock_reason = (
        "เอกสารนี้ถูกยกเลิกแล้ว ไม่สามารถแก้ไขได้"
        if not is_active
        else ("ใบลดหนี้ถูกโอนยื่นภาษีขายแล้ว ไม่สามารถแก้ไขหรือยกเลิกได้" if vat_posted else "")
    )

    cm_map = load_bikcde_map(db, "CM")
    bn_map = load_bikcde_map(db, "BN")
    dp_map = load_bikcde_map(db, "DP")
    dep = s(h["dep"]) or "01"
    adv_no = i(h["rdn"])
    rdt_val = i(h["rdt"])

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
        "adv_doc_yar": rdt_val // 10000 if rdt_val > 0 else yar,
        "adv_doc_no": adv_no,
        "adv_doc_no_fmt": fmt_doc(adv_no),
        "adv_doc_date": yymmdd_to_ddmmyy(rdt_val),
        "adv_doc_date_ymd": rdt_val,
        "year_mode": v_ym,
        "has_credit_note": v_ym == "ge19",
        "item_count": len(items),
        "total_amount": tot_amt,
        "vat_base_amount": vat_base,
        "vat_amount": vat_amt,
        "status_flag": "A" if is_active else "I",
        "status_text": "ปกติ" if is_active else "ยกเลิก",
        "status_label": "ปกติ" if is_active else "ยกเลิก",
        "vat_posted": vat_posted,
        "is_editable": is_editable,
        "is_cancellable": is_cancellable,
        "lock_reason": lock_reason,
        "items": items,
        "gl_lines": gl_lines,
        "vat_lines": [
            {
                "seq": i(sv["seq"]),
                "customer_code": s(sv["cno"]),
                "chassis_no": s(sv["ser"]),
                "adv_rec_no": fmt_doc(sv["rdn"]),
                "adv_rec_date": yymmdd_to_ddmmyy(sv["rdt"]),
                "base_amount": round(f(sv["base_amt"]), 2),
                "vat_amount": round(f(sv["vat_amt"]), 2),
                "vat_rate": f(sv["vpc"]),
                "description": s(sv["tnm"]),
                "vat_posted": s(sv["vup"]) == "Y",
                "vat_status_label": "โอนยื่นภาษีขายแล้ว" if s(sv["vup"]) == "Y" else "รอโอนยื่นภาษีขาย",
            }
            for sv in sv1_rows
        ],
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


def _reverse_return_voucher(
    db: Session,
    yar: int,
    cmp_c: str,
    brn_c: str,
    dno: int,
) -> None:
    """
    AS/400 RETAM7 + RETRM2 + RETGT1 + RETGMM rollback:
    Restore BIKAM6.PRTAM6='Y', delete BIKSV1('424/<dno>'), mark BIKAM7.STSAM7='I',
    restore BIKRM1.AVLRM1='N', mark BIKRM2.STSRM2='I', mark GSKGT1/GSKGMM STS='I'.
    """
    am7_rows = db.execute(text("""
        SELECT "IDTAM7", TRIM(COALESCE("RCDAM7", '423')), "RDNAM7",
               COALESCE("RSQAM7", 0), "RDTAM7"
        FROM iszdta."BIKAM7"
        WHERE "YARAM7" = :yar AND TRIM("CMPAM7") = :cmp AND TRIM("BRNAM7") = :brn
          AND TRIM(COALESCE("DCDAM7", '')) = '424'
          AND TRIM(COALESCE("TYPAM7", '')) = '3'
          AND "DNOAM7" = :dno
          AND COALESCE(TRIM("STSAM7"), '') != 'I'
        FOR UPDATE
    """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno}).fetchall()

    gl_periods = set()
    for r in am7_rows:
        idt_ymd = i(r[0])
        if idt_ymd > 0:
            gl_periods.add((idt_ymd // 10000, (idt_ymd // 100) % 100))
        rcd, rdn, rsq, rdt = s(r[1]), i(r[2]), i(r[3]), i(r[4])
        am6_yar = rdt // 10000 if rdt > 0 else yar
        db.execute(text("""
            UPDATE iszdta."BIKAM6"
            SET "PRTAM6" = 'Y'
            WHERE "YARAM6" = :yar AND TRIM("CMPAM6") = :cmp AND TRIM("BRNAM6") = :brn
              AND TRIM("DCDAM6") = :dcd AND "DNOAM6" = :dno AND COALESCE("SEQAM6", 0) = :seq
        """), {"yar": am6_yar, "cmp": cmp_c, "brn": brn_c, "dcd": rcd, "dno": rdn, "seq": rsq})

    db.execute(text("""
        UPDATE iszdta."BIKAM7"
        SET "STSAM7" = 'I'
        WHERE "YARAM7" = :yar AND TRIM("CMPAM7") = :cmp AND TRIM("BRNAM7") = :brn
          AND TRIM(COALESCE("DCDAM7", '')) = '424'
          AND TRIM(COALESCE("TYPAM7", '')) = '3'
          AND "DNOAM7" = :dno
          AND COALESCE(TRIM("STSAM7"), '') != 'I'
    """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno})

    db.execute(text("""
        DELETE FROM iszdta."BIKSV1"
        WHERE "YARSV1" = :yar AND TRIM("CMPSV1") = :cmp AND TRIM("BRNSV1") = :brn
          AND TRIM(COALESCE("RCDSV1", '')) = '115'
          AND TRIM(COALESCE("RNOSV1", '')) = :rno
    """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "rno": f"424/{fmt_doc(dno)}"})

    rm2_rows = db.execute(text("""
        SELECT TRIM(COALESCE("PRVRM2", '')), TRIM(COALESCE("REGRM2", '')), COALESCE("RGNRM2", 0)
        FROM iszdta."BIKRM2"
        WHERE "YARRM2" = :yar AND TRIM("CMPRM2") = :cmp AND TRIM("BRNRM2") = :brn
          AND TRIM(COALESCE("DCDRM2", '')) = '424' AND "DNORM2" = :dno
          AND COALESCE(TRIM("STSRM2"), '') != 'I'
        FOR UPDATE
    """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno}).fetchall()

    for prv, reg, rgn in rm2_rows:
        if reg or i(rgn) > 0:
            res = db.execute(text("""
                UPDATE iszdta."BIKRM1" SET "AVLRM1" = 'N'
                WHERE TRIM("CMPRM1") = :cmp AND TRIM("BRNRM1") = :brn
                  AND TRIM(COALESCE("PRVRM1", '')) = :prv
                  AND TRIM(COALESCE("REGRM1", '')) = :reg AND "RGNRM1" = :rgn
            """), {"cmp": cmp_c, "brn": brn_c, "prv": prv, "reg": reg, "rgn": i(rgn)})
            if res.rowcount == 0:
                db.execute(text("""
                    UPDATE iszdta."BIKRM1" SET "AVLRM1" = 'N'
                    WHERE TRIM("CMPRM1") = :cmp AND TRIM("BRNRM1") = :brn
                      AND TRIM(COALESCE("REGRM1", '')) = :reg AND "RGNRM1" = :rgn
                """), {"cmp": cmp_c, "brn": brn_c, "reg": reg, "rgn": i(rgn)})

    db.execute(text("""
        UPDATE iszdta."BIKRM2" SET "STSRM2" = 'I'
        WHERE "YARRM2" = :yar AND TRIM("CMPRM2") = :cmp AND TRIM("BRNRM2") = :brn
          AND TRIM(COALESCE("DCDRM2", '')) = '424' AND "DNORM2" = :dno
          AND COALESCE(TRIM("STSRM2"), '') != 'I'
    """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno})

    for gl_yy, gl_mm in (gl_periods or {(yar, 1)}):
        void_dual_gl(db, yar=gl_yy, cmp_code=cmp_c, brn_code=brn_c, prd=gl_mm, dcd="424", dno=dno)


def _write_return_voucher(
    db: Session,
    *,
    dno: int,
    cmp_c: str,
    brn_c: str,
    dep: str,
    doc_ymd: int,
    doc_yy: int,
    doc_mm: int,
    year_mode: str,
    items: List[Dict[str, Any]],
) -> Tuple[float, int]:
    """Commit BIKRM1('Y'), BIKAM7('424'), BIKRM2('424'), BIKAM6('N'), BIKSV1(ge19), Dual GL."""
    if not items:
        raise HTTPException(status_code=400, detail="กรุณาเลือกรายการใบเบิกเงินทดรองอย่างน้อย 1 รายการ")

    om_by_ser, om_by_ord, _, _ = _load_om5_st3_rt7_maps(db)
    rt7_by_doc, _ = _load_rt7_detail_map(db)
    resolve_cust = load_customer_cache(db)
    vat_rate = _get_vat_rate(db)

    max_am7_seq = i(db.execute(text("""
        SELECT COALESCE(MAX("SEQAM7"), 0) FROM iszdta."BIKAM7"
        WHERE "YARAM7" = :yar AND TRIM("CMPAM7") = :cmp AND TRIM("BRNAM7") = :brn
          AND TRIM(COALESCE("DCDAM7", '')) = '424' AND "DNOAM7" = :dno
    """), {"yar": doc_yy, "cmp": cmp_c, "brn": brn_c, "dno": dno}).scalar())
    max_rm2_seq = i(db.execute(text("""
        SELECT COALESCE(MAX("SEQRM2"), 0) FROM iszdta."BIKRM2"
        WHERE "YARRM2" = :yar AND TRIM("CMPRM2") = :cmp AND TRIM("BRNRM2") = :brn
          AND TRIM(COALESCE("DCDRM2", '')) = '424' AND "DNORM2" = :dno
    """), {"yar": doc_yy, "cmp": cmp_c, "brn": brn_c, "dno": dno}).scalar())
    max_gl_seq = i(db.execute(text("""
        SELECT COALESCE(MAX("SEQGT1"), 0) FROM iszdta."GSKGT1"
        WHERE "YARGT1" = :yar AND TRIM("CMPGT1") = :cmp AND TRIM("BRNGT1") = :brn
          AND "PRDGT1" = :prd AND TRIM(COALESCE("DCDGT1", '')) = '424' AND "DNOGT1" = :dno
    """), {"yar": doc_yy, "cmp": cmp_c, "brn": brn_c, "prd": doc_mm, "dno": dno}).scalar())

    seen = set()
    ref_adv_voucher: Optional[Tuple[int, str, str, str, int]] = None
    tot_amt = 0.0
    last_reg_disp = ""
    last_cno = ""
    last_cust_name = ""
    last_inv_ref = ""
    cnt = 0

    for idx, item in enumerate(items, start=1):
        a_yar = i(item.get("yar"))
        a_cmp = s(item.get("company_code") or cmp_c)
        a_brn = s(item.get("branch_code") or brn_c)
        a_dcd = s(item.get("dcd") or "423")
        a_dno = i(item.get("doc_no"))
        a_seq = i(item.get("seq") or 1)
        if a_cmp != cmp_c or a_brn != brn_c:
            raise HTTPException(status_code=400, detail="ไม่สามารถคืนเงินทดรองข้ามบริษัทหรือสาขาได้")
        adv_voucher_key = (a_yar, a_cmp, a_brn, a_dcd, a_dno)
        if ref_adv_voucher is None:
            ref_adv_voucher = adv_voucher_key
        elif ref_adv_voucher != adv_voucher_key:
            raise HTTPException(
                status_code=400,
                detail="ใบคืนเงินทดรองจ่าย 1 ใบ สามารถเลือกอ้างอิงได้เฉพาะรายการจากใบเบิกทดรองเลขที่เดียวกันเท่านั้น",
            )
        key = (a_yar, a_cmp, a_brn, a_dcd, a_dno, a_seq)
        if key in seen:
            raise HTTPException(status_code=400, detail=f"เลือกรายการใบเบิกทดรอง {fmt_doc(a_dno)} ลำดับ {a_seq} ซ้ำกัน")
        seen.add(key)

        am6 = db.execute(text("""
            SELECT "IDTAM6", TRIM(COALESCE("CNOAM6", '')), "RDNAM6", "RDTAM6",
                   COALESCE("ORDAM6", 0), TRIM(COALESCE("SERAM6", '')), TRIM(COALESCE("STYAM6", '')),
                   COALESCE("ARGAM6", "ARSAM6", 0), TRIM(COALESCE("PRTAM6", '')),
                   COALESCE(TRIM("STSAM6"), '')
            FROM iszdta."BIKAM6"
            WHERE "YARAM6" = :yar AND TRIM("CMPAM6") = :cmp AND TRIM("BRNAM6") = :brn
              AND TRIM("DCDAM6") = :dcd AND "DNOAM6" = :dno AND "SEQAM6" = :seq
            FOR UPDATE
        """), {"yar": a_yar, "cmp": a_cmp, "brn": a_brn, "dcd": a_dcd, "dno": a_dno, "seq": a_seq}).fetchone()
        if not am6 or s(am6[9]) == "I":
            raise HTTPException(status_code=404, detail=f"ไม่พบรายการใบเบิกเงินทดรองเลขที่ {fmt_doc(a_dno)}")
        if s(am6[8]) != "Y":
            raise HTTPException(status_code=400, detail=f"ใบเบิกทดรองเลขที่ {fmt_doc(a_dno)} ลำดับ {a_seq} ถูกคืนเงินทดรองไปแล้ว")

        idt_am6 = i(am6[0])
        cno = s(am6[1])
        rdn_am6 = i(am6[2])
        rdt_am6 = i(am6[3])
        ord_no = i(am6[4])
        ser = s(am6[5])
        sty = s(am6[6])
        amt = round(f(am6[7]), 2)
        if year_mode == "ge19" and rdt_am6 < 190000:
            raise HTTPException(
                status_code=400,
                detail=f"ใบเบิกทดรอง {fmt_doc(a_dno)} เป็นรายการปี พ.ศ. 2561 ลงไป ไม่ตรงกับช่วงปี พ.ศ. 2562 เป็นต้นไป",
            )
        if year_mode == "le18" and rdt_am6 >= 190000:
            raise HTTPException(
                status_code=400,
                detail=f"ใบเบิกทดรอง {fmt_doc(a_dno)} เป็นรายการตั้งแต่ปี พ.ศ. 2562 ไม่ตรงกับช่วงปี พ.ศ. 2561 ลงไป",
            )

        rdt_yar = rdt_am6 // 10000 if rdt_am6 > 0 else a_yar
        rt7 = rt7_by_doc.get((rdt_yar, cmp_c, brn_c, rdn_am6)) or rt7_by_doc.get((a_yar, cmp_c, brn_c, rdn_am6)) or {}
        reg = s(rt7.get("reg"))
        rgn = i(rt7.get("rgn"))
        prv = s(item.get("province_code")) or s(rt7.get("prv")) or "01"
        rno_str = f"{rgn:04d}" if rgn > 0 else ""

        pat_amt = 0.0
        if reg or rgn > 0:
            rm1 = db.execute(text("""
                SELECT COALESCE("PATRM1", 0) FROM iszdta."BIKRM1"
                WHERE TRIM("CMPRM1") = :cmp AND TRIM("BRNRM1") = :brn
                  AND TRIM(COALESCE("PRVRM1", '')) = :prv
                  AND TRIM(COALESCE("REGRM1", '')) = :reg AND "RGNRM1" = :rgn
                LIMIT 1
            """), {"cmp": cmp_c, "brn": brn_c, "prv": prv, "reg": reg, "rgn": rgn}).fetchone()
            if rm1:
                pat_amt = round(f(rm1[0]), 2)
                db.execute(text("""
                    UPDATE iszdta."BIKRM1" SET "AVLRM1" = 'Y'
                    WHERE TRIM("CMPRM1") = :cmp AND TRIM("BRNRM1") = :brn
                      AND TRIM(COALESCE("PRVRM1", '')) = :prv
                      AND TRIM(COALESCE("REGRM1", '')) = :reg AND "RGNRM1" = :rgn
                """), {"cmp": cmp_c, "brn": brn_c, "prv": prv, "reg": reg, "rgn": rgn})
            else:
                rm1_fb = db.execute(text("""
                    SELECT COALESCE("PATRM1", 0) FROM iszdta."BIKRM1"
                    WHERE TRIM("CMPRM1") = :cmp AND TRIM("BRNRM1") = :brn
                      AND TRIM(COALESCE("REGRM1", '')) = :reg AND "RGNRM1" = :rgn
                    LIMIT 1
                """), {"cmp": cmp_c, "brn": brn_c, "reg": reg, "rgn": rgn}).fetchone()
                if rm1_fb:
                    pat_amt = round(f(rm1_fb[0]), 2)
                db.execute(text("""
                    UPDATE iszdta."BIKRM1" SET "AVLRM1" = 'Y'
                    WHERE TRIM("CMPRM1") = :cmp AND TRIM("BRNRM1") = :brn
                      AND TRIM(COALESCE("REGRM1", '')) = :reg AND "RGNRM1" = :rgn
                """), {"cmp": cmp_c, "brn": brn_c, "reg": reg, "rgn": rgn})

        am7_seq = max_am7_seq + idx
        rm2_seq = max_rm2_seq + idx
        db.execute(text("""
            INSERT INTO iszdta."BIKAM7" (
                "STSAM7","YARAM7","CNOAM7","CMPAM7","BRNAM7","IDTAM7","DCDAM7","DNOAM7","SEQAM7",
                "RCDAM7","RDNAM7","RSQAM7","RDTAM7","DEPAM7","PRTAM7","PRCAM7","ATPAM7",
                "CYTAM7","CYRAM7","ARSAM7","AOSAM7","ARGAM7","AOTAM7","ARAAM7","AOAAM7","ABLAM7",
                "CPDAM7","FLGAM7","ORDAM7","ABBAM7","SERAM7","STYAM7","TYPAM7","PRVAM7","RCNAM7","RNOAM7"
            ) VALUES (
                'A', :yar, :cno, :cmp, :brn, :idt, '424', :dno, :seq,
                :rcd, :rdn, :rsq, :rdt, :dep, 'Y', 'U', 'C',
                'BHT', 1, :amt, 0, :amt, 0, :amt, 0, :amt,
                0, 'N', :ord, '', :ser, :sty, '3', :prv, :rcn, :rno
            )
        """), {
            "yar": doc_yy, "cno": cno[:7], "cmp": cmp_c[:2], "brn": brn_c[:2],
            "idt": doc_ymd, "dno": dno, "seq": am7_seq,
            "rcd": a_dcd[:3], "rdn": a_dno, "rsq": a_seq, "rdt": idt_am6,
            "dep": dep[:2], "amt": amt, "ord": ord_no, "ser": ser[:20],
            "sty": sty[:20], "prv": prv[:2], "rcn": reg[:2], "rno": rno_str[:4],
        })

        whs = f"W{brn_c}"[:3]
        db.execute(text("""
            INSERT INTO iszdta."BIKRM2" (
                "STSRM2","YARRM2","CMPRM2","BRNRM2","REGRM2","RGNRM2","PRVRM2",
                "IDTRM2","MOVRM2","DCDRM2","DNORM2","SEQRM2","DEPRM2","DESRM2",
                "FWHRM2","TWHRM2","CSTRM2","AMTRM2","RORRM2","CNORM2"
            ) VALUES (
                'A', :yar, :cmp, :brn, :reg, :rgn, :prv,
                :idt, '', '424', :dno, :seq, :dep, '',
                :whs, :whs, :cst, :amt, :ord, :cno
            )
        """), {
            "yar": doc_yy, "cmp": cmp_c[:2], "brn": brn_c[:2], "reg": reg[:2],
            "rgn": rgn, "prv": prv[:2], "idt": doc_ymd, "dno": dno, "seq": rm2_seq,
            "dep": dep[:2], "whs": whs, "cst": pat_amt, "amt": amt,
            "ord": fmt_doc(ord_no) if ord_no > 0 else "", "cno": cno[:7],
        })

        db.execute(text("""
            UPDATE iszdta."BIKAM6" SET "PRTAM6" = 'N'
            WHERE "YARAM6" = :yar AND TRIM("CMPAM6") = :cmp AND TRIM("BRNAM6") = :brn
              AND TRIM("DCDAM6") = :dcd AND "DNOAM6" = :dno AND "SEQAM6" = :seq
        """), {"yar": a_yar, "cmp": a_cmp, "brn": a_brn, "dcd": a_dcd, "dno": a_dno, "seq": a_seq})

        om = om_by_ser.get((cmp_c, brn_c, ser)) or om_by_ord.get((cmp_c, brn_c, cno, ord_no)) or {}
        prd_c = s(om.get("product_code"))[:20]
        if year_mode == "ge19":
            base_i = round(amt / (1.0 + vat_rate / 100.0), 2)
            vat_i = round(amt - base_i, 2)
            db.execute(text("""
                INSERT INTO iszdta."BIKSV1" (
                    "STSSV1","YARSV1","CMPSV1","BRNSV1","DEPSV1","RCDSV1","RNOSV1","RSQSV1",
                    "RDVSV1","SERSV1","CNOSV1","SDTSV1","CRTSV1","TTPSV1","RDCSV1","RDNSV1",
                    "RSESV1","RDTSV1","DDTSV1","SHPSV1","SBNSV1","PRDSV1","CYTSV1","CYRSV1",
                    "AC1SV1","AC2SV1","AT1SV1","AT2SV1","VATSV1","VTESV1","VPCSV1","VAMSV1",
                    "VDNSV1","VUPSV1","VTMSV1","PRTSV1","VPRSV1","TNMSV1"
                ) VALUES (
                    'A', :yar, :cmp, :brn, :dep, '115', :rno, :rsq,
                    :rdv, :ser, :cno, :rdv, 0, 'C', '421', :rdn,
                    0, :rdt, :rdt, :brn, :brn, :prd, 'BHT', 1,
                    :neg_base, 0, :neg_base, 0, 'Y', '5', :vpc, :neg_vat,
                    0, 'N', 0, 'N', 0, 'คืนเงินมัดจำป้ายแดง'
                )
            """), {
                "yar": doc_yy, "cmp": cmp_c[:2], "brn": brn_c[:2], "dep": dep[:2],
                "rno": f"424/{fmt_doc(dno)}", "rsq": am7_seq, "rdv": doc_ymd,
                "ser": ser[:20], "cno": cno[:7], "rdn": rdn_am6, "rdt": rdt_am6,
                "prd": prd_c, "neg_base": -base_i, "vpc": vat_rate, "neg_vat": -vat_i,
            })

        tot_amt = round(tot_amt + amt, 2)
        last_reg_disp = _fmt_plate(reg, rno_str) or ""
        last_cno = cno
        last_cust_name = resolve_cust(cno, brn_c).get("short_name", "") or resolve_cust(cno, brn_c).get("name", "") or cno
        last_inv_ref = f"{rdt_yar:02d}-{fmt_doc(ord_no)}" if ord_no > 0 else ""
        cnt = idx

    if tot_amt != 0:
        nar = f"{last_reg_disp},{last_cno},{last_cust_name}"[:60]
        pfx_01 = f"{brn_c}01"
        pfx_00 = f"{brn_c}00"
        gl_entries: List[Tuple[str, str, str, float]] = [
            ("091710 ", "D", pfx_01, tot_amt),
            ("091700 ", "C", pfx_01, tot_amt),
        ]
        if year_mode == "ge19":
            base_tot = round(tot_amt / (1.0 + vat_rate / 100.0), 2)
            vat_tot = round(tot_amt - base_tot, 2)
            gl_entries.append(("586000 ", "D", pfx_01, base_tot))
            gl_entries.append(("542000 ", "D", pfx_01, vat_tot))
        else:
            gl_entries.append(("586000 ", "D", pfx_01, tot_amt))
        gl_entries.append(("028000 ", "C", pfx_00, tot_amt))

        for g_idx, (acct_code, dcr, pfx, g_amt) in enumerate(gl_entries, start=1):
            seq_gl = max_gl_seq + g_idx
            insert_dual_gl(
                db,
                yar=doc_yy, cmp_code=cmp_c, brn_code=brn_c, prd=doc_mm,
                dcd="424", dno=dno, seq=seq_gl, ddt=doc_ymd,
                pfx=pfx, acct_code=acct_code, dcr=dcr, amt=g_amt, nar=nar,
                rvc="49995  ", rcd="115", rno=last_inv_ref, rsq=seq_gl, rdt=0,
                chq="", vat="N", lnk="N",
            )
    return tot_amt, cnt


def create_return(
    db: Session,
    *,
    company_code: str,
    branch_code: str,
    department: str,
    doc_date: str,
    year_mode: str = "ge19",
    items: List[Dict[str, Any]],
) -> Dict[str, Any]:
    """Create new RPM230C advance return voucher using BIKNB1('424') monthly numbering."""
    ym = _normalize_year_mode(year_mode, default="ge19")
    cmp_c, brn_c, dep, doc_ymd, doc_yy, doc_mm = _validate_header_and_date(
        db, company_code, branch_code, department, doc_date
    )
    if not items:
        raise HTTPException(status_code=400, detail="กรุณาเลือกรายการใบเบิกเงินทดรองอย่างน้อย 1 รายการ")
    dno = next_biknb1_doc_no(db, doc_yy, cmp_c, brn_c, "424", doc_mm, commit_increment=True)
    tot_amt, cnt = _write_return_voucher(
        db, dno=dno, cmp_c=cmp_c, brn_c=brn_c, dep=dep,
        doc_ymd=doc_ymd, doc_yy=doc_yy, doc_mm=doc_mm,
        year_mode=ym, items=items,
    )
    db.commit()
    return {
        "success": True,
        "yar": doc_yy,
        "company_code": cmp_c,
        "branch_code": brn_c,
        "doc_no": dno,
        "doc_no_fmt": fmt_doc(dno),
        "year_mode": ym,
        "has_credit_note": ym == "ge19",
        "total_amount": tot_amt,
        "item_count": cnt,
        "message": f"บันทึกคืนเงินทดรองจ่ายมัดจำป้ายแดงเลขที่ {fmt_doc(dno)} เรียบร้อยแล้ว",
    }


def update_return(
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
    year_mode: Optional[str] = None,
    items: List[Dict[str, Any]],
) -> Dict[str, Any]:
    """Edit RPM230C voucher: reverse previous lines (RETAM7/RETRM2/RETGT1/RETGMM) & re-insert under same DNO."""
    cmp_c, brn_c = s(cmp_c), s(brn_c)
    if s(company_code) != cmp_c or s(branch_code) != brn_c:
        raise HTTPException(status_code=400, detail="ไม่สามารถเปลี่ยนบริษัทหรือสาขาของเอกสารเดิมได้")
    if not items:
        raise HTTPException(status_code=400, detail="กรุณาเลือกรายการใบเบิกเงินทดรองอย่างน้อย 1 รายการ")

    existing = db.execute(text("""
        SELECT "IDTAM7", "RDTAM7", "RDNAM7", COALESCE("RSQAM7", 1)
        FROM iszdta."BIKAM7"
        WHERE "YARAM7" = :yar AND TRIM("CMPAM7") = :cmp AND TRIM("BRNAM7") = :brn
          AND TRIM(COALESCE("DCDAM7", '')) = '424'
          AND TRIM(COALESCE("TYPAM7", '')) = '3'
          AND "DNOAM7" = :dno
          AND COALESCE(TRIM("STSAM7"), '') != 'I'
        FOR UPDATE
    """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno}).fetchall()
    if not existing:
        raise HTTPException(status_code=404, detail="ไม่พบใบคืนเงินทดรองจ่ายที่ต้องการแก้ไข")
    sv1_posted = db.execute(text("""
        SELECT COUNT(*) FROM iszdta."BIKSV1"
        WHERE "YARSV1" = :yar AND TRIM("CMPSV1") = :cmp AND TRIM("BRNSV1") = :brn
          AND TRIM(COALESCE("RCDSV1", '')) = '115'
          AND TRIM(COALESCE("RNOSV1", '')) = :rno
          AND TRIM(COALESCE("VUPSV1", '')) = 'Y'
          AND COALESCE(TRIM("STSSV1"), '') != 'I'
    """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "rno": f"424/{fmt_doc(dno)}"}).scalar() or 0
    if sv1_posted > 0:
        raise HTTPException(status_code=400, detail="ใบลดหนี้ถูกโอนยื่นภาษีขายแล้ว ไม่สามารถแก้ไขหรือยกเลิกได้")

    orig_ymd = i(existing[0][0])
    use_date = yymmdd_to_ddmmyy(orig_ymd) if orig_ymd > 0 else doc_date
    _, _, dep, doc_ymd, doc_yy, doc_mm = _validate_header_and_date(
        db, cmp_c, brn_c, department, use_date
    )
    if doc_yy != yar:
        raise HTTPException(status_code=400, detail="ไม่สามารถแก้ไขเอกสารข้ามปีบัญชีได้")

    am6_ref_yar = i(existing[0][1]) // 10000 if i(existing[0][1]) > 0 else yar
    am6_rdt = db.execute(text("""
        SELECT "RDTAM6" FROM iszdta."BIKAM6"
        WHERE "YARAM6" = :yar AND TRIM("CMPAM6") = :cmp AND TRIM("BRNAM6") = :brn
          AND TRIM("DCDAM6") = '423' AND "DNOAM6" = :dno AND "SEQAM6" = :seq
        LIMIT 1
    """), {"yar": am6_ref_yar, "cmp": cmp_c, "brn": brn_c, "dno": i(existing[0][2]), "seq": i(existing[0][3])}).scalar()
    ym = _normalize_year_mode(year_mode, default=_infer_year_mode(i(am6_rdt) or i(existing[0][1]), yar))
    _reverse_return_voucher(db, yar, cmp_c, brn_c, dno)
    tot_amt, cnt = _write_return_voucher(
        db, dno=dno, cmp_c=cmp_c, brn_c=brn_c, dep=dep,
        doc_ymd=doc_ymd, doc_yy=doc_yy, doc_mm=doc_mm,
        year_mode=ym, items=items,
    )
    db.commit()
    return {
        "success": True,
        "yar": yar,
        "company_code": cmp_c,
        "branch_code": brn_c,
        "doc_no": dno,
        "doc_no_fmt": fmt_doc(dno),
        "year_mode": ym,
        "has_credit_note": ym == "ge19",
        "total_amount": tot_amt,
        "item_count": cnt,
        "message": f"แก้ไขใบคืนเงินทดรองจ่ายเลขที่ {fmt_doc(dno)} เรียบร้อยแล้ว",
    }


def cancel_return(
    db: Session,
    *,
    yar: int,
    cmp_c: str,
    brn_c: str,
    dno: int,
    reason: str = "",
) -> Dict[str, Any]:
    """Cancel RPM230C voucher: restore BIKAM6('Y'), delete BIKSV1, restore BIKRM1('N'), mark STS='I'."""
    cmp_c, brn_c = s(cmp_c), s(brn_c)
    existing = db.execute(text("""
        SELECT "IDTAM7"
        FROM iszdta."BIKAM7"
        WHERE "YARAM7" = :yar AND TRIM("CMPAM7") = :cmp AND TRIM("BRNAM7") = :brn
          AND TRIM(COALESCE("DCDAM7", '')) = '424'
          AND TRIM(COALESCE("TYPAM7", '')) = '3'
          AND "DNOAM7" = :dno
          AND COALESCE(TRIM("STSAM7"), '') != 'I'
        FOR UPDATE
    """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno}).fetchall()
    if not existing:
        raise HTTPException(status_code=404, detail="ไม่พบใบคืนเงินทดรองจ่ายที่ต้องการยกเลิก")
    if i(existing[0][0]) > 0:
        check_lock_date(db, i(existing[0][0]), dcd="423", inclusive=False)
    sv1_posted = db.execute(text("""
        SELECT COUNT(*) FROM iszdta."BIKSV1"
        WHERE "YARSV1" = :yar AND TRIM("CMPSV1") = :cmp AND TRIM("BRNSV1") = :brn
          AND TRIM(COALESCE("RCDSV1", '')) = '115'
          AND TRIM(COALESCE("RNOSV1", '')) = :rno
          AND TRIM(COALESCE("VUPSV1", '')) = 'Y'
          AND COALESCE(TRIM("STSSV1"), '') != 'I'
    """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "rno": f"424/{fmt_doc(dno)}"}).scalar() or 0
    if sv1_posted > 0:
        raise HTTPException(status_code=400, detail="ใบลดหนี้ถูกโอนยื่นภาษีขายแล้ว ไม่สามารถแก้ไขหรือยกเลิกได้")

    _reverse_return_voucher(db, yar, cmp_c, brn_c, dno)
    db.commit()
    return {
        "success": True,
        "doc_no": dno,
        "doc_no_fmt": fmt_doc(dno),
        "message": f"ยกเลิกใบคืนเงินทดรองจ่ายเลขที่ {fmt_doc(dno)} และคืนสถานะใบเบิกทดรองเรียบร้อยแล้ว",
    }


def _build_rpr230p_balance_items(
    db: Session,
    *,
    cmp_c: str,
    brn_c: str,
    adv_yar: int,
    adv_no: int,
    as_of_ymd: int,
) -> List[Dict[str, Any]]:
    """AS/400 RTNPR1 + CALAM6: remaining BIKAM6 items not cleared with IDTAM7 <= as_of_ymd."""
    if adv_no <= 0:
        return []
    am6_rows = db.execute(text("""
        SELECT "YARAM6" AS yar, TRIM("CMPAM6") AS cmp, TRIM("BRNAM6") AS brn,
               "DNOAM6" AS dno, "SEQAM6" AS seq, "IDTAM6" AS idt,
               "RDNAM6" AS rdn, "RDTAM6" AS rdt, COALESCE("ORDAM6", 0) AS ord_no,
               TRIM(COALESCE("CNOAM6", '')) AS cno, TRIM(COALESCE("SERAM6", '')) AS ser,
               TRIM(COALESCE("STYAM6", '')) AS sty, COALESCE("ARGAM6", "ARSAM6", 0) AS amt
        FROM iszdta."BIKAM6"
        WHERE "YARAM6" = :yar AND TRIM("CMPAM6") = :cmp AND TRIM("BRNAM6") = :brn
          AND TRIM(COALESCE("DCDAM6", '')) = '423' AND "DNOAM6" = :dno
          AND COALESCE(TRIM("STSAM6"), '') != 'I'
        ORDER BY "SEQAM6" ASC
    """), {"yar": adv_yar, "cmp": cmp_c, "brn": brn_c, "dno": adv_no}).mappings().fetchall()
    if not am6_rows:
        return []

    cleared_keys = set()
    for r7 in db.execute(text("""
        SELECT "RDTAM7", TRIM(COALESCE("CNOAM7", '')), TRIM(COALESCE("SERAM7", '')), "IDTAM7"
        FROM iszdta."BIKAM7"
        WHERE TRIM("CMPAM7") = :cmp AND TRIM("BRNAM7") = :brn
          AND TRIM(COALESCE("RCDAM7", '')) = '423' AND "RDNAM7" = :rdn
          AND TRIM(COALESCE("TYPAM7", '')) = '3'
          AND COALESCE(TRIM("STSAM7"), '') != 'I'
    """), {"cmp": cmp_c, "brn": brn_c, "rdn": adv_no}).fetchall():
        if as_of_ymd <= 0 or i(r7[3]) <= as_of_ymd:
            cleared_keys.add((i(r7[0]), s(r7[1]), s(r7[2])))

    om_by_ser, om_by_ord, st3_map, rt7_plate_map = _load_om5_st3_rt7_maps(db)
    prd_map = load_product_map(db)
    resolve_cust = load_customer_cache(db)
    balance: List[Dict[str, Any]] = []
    for r in am6_rows:
        cno, ser = s(r["cno"]), s(r["ser"])
        if (i(r["idt"]), cno, ser) in cleared_keys:
            continue
        ord_no = i(r["ord_no"])
        om = om_by_ser.get((cmp_c, brn_c, ser)) or om_by_ord.get((cmp_c, brn_c, cno, ord_no)) or {}
        if not ord_no:
            ord_no = i(om.get("ord_no"))
        prd_c = om.get("product_code", "")
        ap_no, ap_dt = i(om.get("ap_no")), i(om.get("ap_dt"))
        if ap_no <= 0 and ser:
            st3 = st3_map.get((cmp_c, brn_c, ser))
            if st3:
                ap_no, ap_dt = st3
        rdn, rdt = i(r["rdn"]), i(r["rdt"])
        rdt_yar = rdt // 10000 if rdt > 0 else adv_yar
        plate = rt7_plate_map.get((rdt_yar, cmp_c, brn_c, rdn)) or rt7_plate_map.get((adv_yar, cmp_c, brn_c, rdn), "")
        balance.append({
            "seq": i(r["seq"]),
            "product_name": prd_map.get(prd_c, prd_c),
            "cust_order": fmt_doc(ord_no) if ord_no > 0 else "",
            "engine_no": s(r["sty"]) or om.get("engine_no", ""),
            "chassis_no": ser,
            "customer_name": resolve_cust(cno, brn_c).get("name", "") or cno,
            "tax_inv_no": fmt_doc(ap_no) if ap_no > 0 else "",
            "tax_inv_date": yymmdd_to_ddmmyy(ap_dt) if ap_dt > 0 else "",
            "adv_rec_no": fmt_doc(rdn),
            "adv_rec_date": yymmdd_to_ddmmyy(rdt),
            "red_plate": plate or "-",
            "amount": round(f(r["amt"]), 2),
        })
    return balance


def _build_rpm231p_payload(
    db: Session,
    *,
    cmp_c: str,
    brn_c: str,
    dno: int,
    idt_ymd: int,
    items: List[Dict[str, Any]],
    tot_amt: float,
    vat_rate: float,
) -> Dict[str, Any]:
    """Build RPM231P Credit Note Voucher payload (ge19 only)."""
    if brn_c == "01":
        prefix, branch_label = "PD-", "สาขา 00001"
        comp_nm = "บริษัท ระยองอีซูซุเซลส์ จำกัด สาขา 00001"
        comp_addr = "เลขที่ 988 ม.6 ต.มาบยางพร อ.ปลวกแดง จ.ระยอง 21140"
    elif brn_c == "02":
        prefix, branch_label = "RY-", "สำนักงานใหญ่"
        comp_nm = "บริษัท ระยองอีซูซุเซลส์ จำกัด สำนักงานใหญ่"
        comp_addr = "เลขที่ 54/7 ม.3 ต.ทับมา อ.เมือง จ.ระยอง 21000"
    else:
        prefix, branch_label = "RY-", "สำนักงานใหญ่"
        comp_nm = "บริษัท ระยองอีซูซุเซลส์ จำกัด สำนักงานใหญ่"
        comp_addr = "เลขที่ 54/3 ม.3 ต.ทับมา อ.เมือง จ.ระยอง 21000"

    first_it = items[0]
    cno = s(first_it.get("customer_code"))
    cust_info = resolve_customer(db, cno, brn_c)
    cust_name = cust_info.get("name") or first_it.get("customer_name") or cno
    if cno.startswith("2"):
        am3 = db.execute(text("""
            SELECT COALESCE("BFIAM3", 0), TRIM(COALESCE("AMPAM3", ''))
            FROM iszdta."BIKAM3"
            WHERE TRIM("CNOAM3") = :cno AND TRIM(COALESCE("ACCAM3", '')) = '0000'
            LIMIT 1
        """), {"cno": cno}).fetchone()
        if am3:
            if i(am3[0]) > 0:
                cust_name = f"{cust_name} สาขาที่ {i(am3[0]):05d}".strip()
            elif s(am3[1]):
                cq = db.execute(text("""
                    SELECT TRIM(COALESCE("TNMCDE", '')) FROM iszdta."BIKCDE"
                    WHERE TRIM("FMTCDE")='1' AND TRIM("CIDCDE")='CQ' AND TRIM("CNOCDE")=:amp LIMIT 1
                """), {"amp": s(am3[1])}).scalar() or ""
                if cq:
                    cust_name = f"{cust_name} {s(cq)}".strip()

    sty_map: Dict[str, str] = {}
    sers = [s(it.get("chassis_no")) for it in items if s(it.get("chassis_no"))]
    if sers:
        for r in db.execute(text("""
            SELECT TRIM("SERSTY"), TRIM(COALESCE("SNOSTY", ''))
            FROM iszdta."BIKSTY" WHERE TRIM("SERSTY") = ANY(:sers)
        """), {"sers": sers}).fetchall():
            if s(r[0]):
                sty_map[s(r[0])] = s(r[1])

    cn_items: List[Dict[str, Any]] = []
    orig_ex_vat = 0.0
    for it in items:
        ex_vat = round(f(it["amount"]) / (1.0 + vat_rate / 100.0), 2)
        orig_ex_vat = round(orig_ex_vat + ex_vat, 2)
        ref_inv = f"{it['rt7_yar']}/{fmt_doc(it['rt7_dno'])}" if i(it.get("rt7_dno")) > 0 else ""
        chs = s(it.get("chassis_no"))
        cn_items.append({
            "seq": it["seq"],
            "frame_no": chs,
            "engine_no": s(it.get("engine_no")),
            "chassis_no": chs,
            "serial_no": sty_map.get(chs, ""),
            "description": f"คืนเงินมัดจำป้ายแดง หมายเลข {it['red_plate']}",
            "qty": 1,
            "unit_price": 0.0,
            "amount_ex_vat": ex_vat,
            "ref_invoice": ref_inv,
        })

    vat_amt = round(tot_amt - orig_ex_vat, 2)
    rdno = i(first_it.get("rt7_dno")) or i(first_it.get("adv_rec_no"))
    rdt_str = yymmdd_to_ddmmyy(i(first_it.get("rt7_idt")) or i(first_it.get("adv_rec_date_ymd")))
    return {
        "form_type": "RPM231P",
        "title": "CREDIT NOTE VOUCHER",
        "title_th": "ใบลดหนี้คืนเงินมัดจำป้ายแดง",
        "doc_no": dno,
        "doc_no_fmt": fmt_doc(dno),
        "doc_no_display": f"{prefix}424-C-{fmt_doc(dno)}",
        "doc_date": yymmdd_to_ddmmyy(idt_ymd),
        "warehouse": f"W{brn_c}",
        "company_name_th": comp_nm,
        "company_address_th": comp_addr,
        "company_tax_id": "0215546000153",
        "branch_label": branch_label,
        "customer_code": cno,
        "customer_name": cust_name,
        "customer_address": cust_info.get("address", ""),
        "customer_tax_id": cust_info.get("id_card", ""),
        "items": cn_items,
        "totals": {
            "orig_invoice_amount": orig_ex_vat,
            "correct_amount": 0.0,
            "diff_amount": orig_ex_vat,
            "vat_rate": int(vat_rate),
            "vat_amount": vat_amt,
            "grand_total": tot_amt,
            "thai_baht_text": thai_baht_text(tot_amt),
        },
        "reason": f"คืนเงินมัดจำป้ายแดง เลขที่ RP {prefix}{fmt_doc(rdno)} วันที่ {rdt_str}".strip(),
    }


def build_print_payload(
    db: Session,
    *,
    yar: int,
    cmp_c: str,
    brn_c: str,
    dno: int,
) -> Dict[str, Any]:
    """Build both RPR230P clearing listing and RPM231P Credit Note (ge19 only)."""
    detail = get_return_detail(db, yar, cmp_c, brn_c, dno)
    items = detail["items"]
    if not items:
        raise HTTPException(status_code=404, detail="ไม่พบรายการในใบคืนเงินทดรองจ่าย")

    now = datetime.now()
    clearing_items = [
        {
            "seq": it["seq"],
            "product_name": it["product_name"],
            "cust_order": it["order_no_fmt"],
            "engine_no": it["engine_no"],
            "chassis_no": it["chassis_no"],
            "customer_name": it["customer_name"],
            "tax_inv_no": it["tax_inv_no"],
            "tax_inv_date": it["tax_inv_date"],
            "adv_rec_no": it["adv_rec_no_fmt"],
            "adv_rec_date": it["adv_rec_date"],
            "red_plate": it["red_plate"],
            "amount": it["amount"],
        }
        for it in items
    ]
    balance_items = _build_rpr230p_balance_items(
        db, cmp_c=detail["company_code"], brn_c=detail["branch_code"],
        adv_yar=detail["adv_doc_yar"], adv_no=detail["adv_doc_no"],
        as_of_ymd=detail["doc_date_ymd"],
    )
    rpr230p = {
        "form_type": "RPR230P",
        "report_title": "รายการจ่ายคืนเงินทดรองจ่ายค่ามัดจำป้ายแดง (อนุมัติ)",
        "as_date": detail["doc_date"],
        "company_code": detail["company_code"],
        "company_name": detail["company_name"],
        "branch_code": detail["branch_code"],
        "branch_name": detail["branch_name"],
        "doc_no": detail["doc_no"],
        "doc_no_fmt": detail["doc_no_fmt"],
        "adv_doc_no": detail["adv_doc_no"],
        "adv_doc_no_fmt": detail["adv_doc_no_fmt"],
        "print_date": now.strftime("%d/%m/") + f"{now.year % 100:02d}",
        "print_time": now.strftime("%H:%M:%S"),
        "clearing_items": clearing_items,
        "clearing_total": detail["total_amount"],
        "balance_items": balance_items,
        "balance_total": round(sum(b["amount"] for b in balance_items), 2),
        "thai_baht_text": thai_baht_text(detail["total_amount"]),
    }

    rpm231p = None
    if detail["year_mode"] == "ge19":
        rpm231p = _build_rpm231p_payload(
            db, cmp_c=detail["company_code"], brn_c=detail["branch_code"],
            dno=detail["doc_no"], idt_ymd=detail["doc_date_ymd"],
            items=items, tot_amt=detail["total_amount"], vat_rate=_get_vat_rate(db),
        )
    return {"rpr230p": rpr230p, "rpm231p": rpm231p}
