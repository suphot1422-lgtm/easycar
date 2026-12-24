"""
RGM210C / RGM280C: บันทึก/แก้ไข และ ยกเลิก เบิกเงินทดรองจ่ายค่าจดทะเบียน
AS/400 Blueprint: ISZLIB/REGSRC (RGM210C, RGM210, RGR210P, APR271PT, RGM280C, RGM280)
Tables: BIKAM6 (423), BIKEXP (TYP=1), BIKAM4 (TYP=2), BIKOM5, BIKPM1, PAYCDE,
        BIKNB1 (423), BIKYM5 (174), BIKVM1, PAYTAB, GSKGT1, GSKGMM
"""
from typing import Any, Dict, List, Optional
from fastapi import HTTPException
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session
from .reg_common import (
    f, fmt_doc, fmt_ymd, get_lock_date_ymd, gregorian_ymd_today,
    i, load_bikcde_map, load_customer_cache, load_product_map,
    next_biknb1_doc_no, number_to_thai_baht, parse_dmy_to_ymd_greg, s,
)

REG_TYPE_LABELS = {"1": "บริษัทจ่าย", "2": "ลูกค้าจ่าย", "3": "เบิกทดรองทั่วไป"}
PLACE_LABELS = {"1": "ระยอง", "2": "ชลบุรี", "3": "กรุงเทพ"}
PLACE_PAYEE_VNO = {"1": "84161", "2": "84162", "3": "84134"}


class Rgm210VehicleItem(BaseModel):
    ref_year: int
    ref_cmp: str = "99"
    ref_brn: str
    ref_dcd: str
    ref_ord: int
    ref_seq: int
    ref_date: str = ""  # DD/MM/YY
    ref_date_num: int = 0
    customer_code: str = ""
    engine_no: str = ""
    chassis_no: str = ""
    std_reg_amt: float = 0.0
    std_oth_amt: float = 0.0
    reg_amt: float = 0.0
    oth_amt: float = 0.0
    actual_amt: float = 0.0


class Rgm210SaveRequest(BaseModel):
    is_edit: bool = False
    doc_no: Optional[int] = None
    company_code: str = "88"
    branch_code: str = "00"
    department: str = "01"
    reg_type: str = "1"  # 1=บริษัทจ่าย, 2=ลูกค้าจ่าย
    place: str = "1"  # 1=ระยอง, 2=ชลบุรี, 3=กรุงเทพ
    as_date: str  # DD/MM/YY
    items: List[Rgm210VehicleItem]


class Rgm210ChequeRequest(BaseModel):
    place: str = "1"
    cheque_date: str  # DD/MM/YY
    pay_in_type: str = "L"  # L or U
    bank_code: str
    cheque_no: str


class Rgm280CancelRequest(BaseModel):
    reason: str = ""


def _load_paycde_reg_map(db: Session) -> Dict[str, Dict[str, float]]:
    """PAYCDE93: CDEFMT='1', keyed by (CDECID=branch, CDEENM=model)."""
    rows = db.execute(text("""
        SELECT TRIM(COALESCE("CDECID", '')), TRIM(COALESCE("CDEENM", '')),
               COALESCE("CDEVA1", 0), COALESCE("CDEVA2", 0)
        FROM iszdta."PAYCDE"
        WHERE TRIM(COALESCE("CDEFMT", '')) = '1'
          AND TRIM(COALESCE("CDESTS", '')) != 'I'
    """)).fetchall()
    return {
        f"{s(r[0])}:{s(r[1])}": {"std_reg": f(r[2]), "std_oth": f(r[3])}
        for r in rows
        if s(r[0]) and s(r[1])
    }


def get_rgm210_options(db: Session) -> Dict[str, Any]:
    cm_map = load_bikcde_map(db, "CM")
    bn_map = load_bikcde_map(db, "BN")
    dp_map = load_bikcde_map(db, "DP")
    bk_map = load_bikcde_map(db, "BK")
    _, lock_display = get_lock_date_ymd(db, "423")

    companies = [{"code": c, "name": cm_map.get(c, {}).get("tnm", c)} for c in ("88", "99")]
    branches = [
        {"company_code": fc[:2], "code": fc[2:4], "name": v["tnm"]}
        for fc, v in sorted(bn_map.items())
        if len(fc) >= 4 and fc[:2] in ("88", "99")
    ]
    departments = [{"code": k, "name": v["tnm"]} for k, v in sorted(dp_map.items())]
    banks = [{"code": k, "name": v["tnm"]} for k, v in sorted(bk_map.items())]
    return {
        "companies": companies,
        "branches": branches,
        "departments": departments,
        "banks": banks,
        "reg_types": [{"code": "1", "name": "บริษัทจ่าย"}, {"code": "2", "name": "ลูกค้าจ่าย"}],
        "places": [{"code": k, "name": v} for k, v in PLACE_LABELS.items()],
        "lock_date": lock_display,
    }


def list_rgm210_vouchers(
    db: Session,
    *,
    company_code: str = "ALL",
    branch_code: str = "ALL",
    reg_type: str = "ALL",
    from_date: Optional[str] = None,
    to_date: Optional[str] = None,
    status: str = "ALL",
    action_mode: str = "ALL",
    cancellable_only: bool = False,
    search: Optional[str] = None,
) -> Dict[str, Any]:
    conds = ['TRIM(COALESCE(a."DCDAM6", \'\')) = \'423\'']
    params: Dict[str, Any] = {}
    if company_code and company_code.upper() != "ALL":
        conds.append('TRIM(COALESCE(a."CMPAM6", \'\')) = :cmp')
        params["cmp"] = company_code.strip()
    if branch_code and branch_code.upper() != "ALL":
        conds.append('TRIM(COALESCE(a."BRNAM6", \'\')) = :brn')
        params["brn"] = branch_code.strip()
    if reg_type and reg_type.upper() != "ALL":
        conds.append('TRIM(COALESCE(a."TYPAM6", \'\')) = :rtp')
        params["rtp"] = reg_type.strip()
    f_ymd = parse_dmy_to_ymd_greg(from_date)
    t_ymd = parse_dmy_to_ymd_greg(to_date)
    if f_ymd:
        conds.append('a."IDTAM6" >= :f_ymd')
        params["f_ymd"] = f_ymd
    if t_ymd:
        conds.append('a."IDTAM6" <= :t_ymd')
        params["t_ymd"] = t_ymd
    if status.upper() in ("ACTIVE", "A"):
        conds.append('COALESCE(TRIM(a."STSAM6"), \'\') != \'I\'')
    elif status.upper() in ("CANCELLED", "I"):
        conds.append('TRIM(COALESCE(a."STSAM6", \'\')) = \'I\'')
    if cancellable_only:
        conds.append('COALESCE(TRIM(a."STSAM6"), \'\') != \'I\'')
        conds.append('TRIM(COALESCE(a."PRTAM6", \'\')) = \'Y\'')

    rows = db.execute(text(f"""
        SELECT a."YARAM6", TRIM(a."CMPAM6"), TRIM(a."BRNAM6"), a."DNOAM6",
               MAX(a."IDTAM6") AS idt,
               MAX(TRIM(COALESCE(a."TYPAM6", ''))) AS rtp,
               COUNT(*) AS cnt,
               SUM(COALESCE(a."ARSAM6", 0)) AS std_reg,
               SUM(COALESCE(a."AOSAM6", 0)) AS std_oth,
               SUM(COALESCE(a."ARGAM6", 0)) AS reg_tot,
               SUM(COALESCE(a."AOTAM6", 0)) AS oth_tot,
               SUM(COALESCE(a."ABLAM6", 0)) AS act_tot,
               MAX(TRIM(COALESCE(a."PRTAM6", ''))) AS prt_flag,
               MAX(TRIM(COALESCE(a."PRCAM6", ''))) AS prc_flag,
               MIN(COALESCE(NULLIF(TRIM(a."STSAM6"), ''), 'A')) AS sts_flag,
               STRING_AGG(DISTINCT TRIM(COALESCE(a."SERAM6", '')), ', ') AS chassis_list,
               STRING_AGG(DISTINCT TRIM(COALESCE(a."CNOAM6", '')), ', ') AS cust_list
        FROM iszdta."BIKAM6" a
        WHERE {" AND ".join(conds)}
        GROUP BY a."YARAM6", TRIM(a."CMPAM6"), TRIM(a."BRNAM6"), a."DNOAM6"
        ORDER BY MAX(a."IDTAM6") DESC, a."DNOAM6" DESC
    """), params).fetchall()

    resolve_cust = load_customer_cache(db)
    q = (search or "").strip().lower()
    items = []
    total_amt = 0.0
    cancellable_cnt = 0
    cleared_cnt = 0
    cancelled_cnt = 0

    for r in rows:
        dno = i(r[3])
        brn_c = s(r[2])
        first_cno = (s(r[16]).split(",")[0] or "").strip()
        first_cname = resolve_cust(first_cno, brn_c).get("name", first_cno)
        hay = f"{dno:06d} {dno} {s(r[15])} {s(r[16])} {first_cname}".lower()
        if q and q not in hay:
            continue
        reg_tot, oth_tot, act_tot = f(r[9]), f(r[10]), f(r[11])
        tot = round(reg_tot + oth_tot, 2)
        sts = s(r[14])
        prt = s(r[12])
        rtp = s(r[5])
        is_cancelled = sts == "I"
        can_edit_cancel = (not is_cancelled) and (prt == "Y") and (rtp != "3")
        is_cleared = (not is_cancelled) and (not can_edit_cancel)
        am = (action_mode or "ALL").strip().lower()
        if am in ("editable", "cancellable") and not can_edit_cancel:
            continue
        if am == "readonly" and can_edit_cancel:
            continue
        if is_cancelled:
            cancelled_cnt += 1
        elif can_edit_cancel:
            cancellable_cnt += 1
            total_amt += tot
        else:
            cleared_cnt += 1
            total_amt += tot
        items.append({
            "yar": i(r[0]),
            "company_code": s(r[1]),
            "branch_code": brn_c,
            "doc_no": dno,
            "doc_no_fmt": fmt_doc(dno),
            "doc_date": fmt_ymd(r[4]),
            "reg_type": rtp,
            "reg_type_label": REG_TYPE_LABELS.get(rtp, rtp),
            "vehicle_count": i(r[6]),
            "std_reg_total": f(r[7]),
            "std_oth_total": f(r[8]),
            "reg_total": reg_tot,
            "oth_total": oth_tot,
            "total_amount": tot,
            "actual_total": act_tot,
            "variance_total": round(tot - act_tot, 2),
            "can_edit_cancel": can_edit_cancel,
            "is_cancelled": is_cancelled,
            "is_cleared": is_cleared,
            "status_text": "ยกเลิก" if is_cancelled else "ปกติ",
            "status_label": "ยกเลิก" if is_cancelled else ("รอเคลียร์ (แก้ไข/ยกเลิกได้)" if can_edit_cancel else "ดำเนินการแล้ว"),
            "chassis_preview": s(r[15]),
            "customer_preview": first_cname,
        })
    return {
        "items": items,
        "total": len(items),
        "total_amount": round(total_amt, 2),
        "cancellable_count": cancellable_cnt,
        "cleared_count": cleared_cnt,
        "cancelled_count": cancelled_cnt,
    }


def get_rgm210_eligible_vehicles(
    db: Session,
    *,
    branch_code: str = "00",
    reg_type: str = "1",
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """SFL03: Load unclaimed vehicles for RGM210C (TYP=1 -> BIKEXP; TYP=2 -> BIKAM4)."""
    brn = branch_code.strip()
    rtp = reg_type.strip()
    if rtp == "1":
        rows = db.execute(text("""
            SELECT e."YAREXP", TRIM(e."CMPEXP"), TRIM(e."BRNEXP"), TRIM(e."DCDEXP"),
                   e."ORDEXP", e."SEQEXP", COALESCE(o."ODTOM5", 0),
                   TRIM(COALESCE(o."CNOOM5", '')), TRIM(COALESCE(o."STYOM5", '')),
                   TRIM(COALESCE(o."SEROM5", '')), TRIM(COALESCE(o."BRNOM5", e."BRNEXP")),
                   TRIM(COALESCE(o."PRDOM5", '')), COALESCE(e."AMTEXP", 0)
            FROM iszdta."BIKEXP" e
            LEFT JOIN iszdta."BIKOM5" o
              ON o."YAROM5" = e."YAREXP" AND TRIM(o."CMPOM5") = '99'
             AND TRIM(o."BRNOM5") = TRIM(e."BRNEXP") AND TRIM(o."DCDOM5") = TRIM(e."DCDEXP")
             AND o."ORDOM5" = e."ORDEXP" AND COALESCE(o."SEQOM5", 0) = 0
            WHERE e."YAREXP" >= 12 AND TRIM(e."CMPEXP") = '99' AND TRIM(e."BRNEXP") = :brn
              AND TRIM(COALESCE(e."TP1EXP", '')) = '2' AND TRIM(COALESCE(e."CDCEXP", '')) = '002'
              AND COALESCE(TRIM(e."DCREXP"), '') = ''
            ORDER BY e."YAREXP" DESC, e."ORDEXP" DESC
        """), {"brn": brn}).fetchall()
    else:
        rows = db.execute(text("""
            SELECT a."YARAM4", TRIM(a."CMPAM4"), TRIM(a."BRNAM4"), TRIM(a."DCDAM4"),
                   COALESCE(a."ORDAM4", a."DNOAM4"), a."SEQAM4", COALESCE(a."IDTAM4", 0),
                   TRIM(COALESCE(o."CNOOM5", a."CNOAM4", '')), TRIM(COALESCE(o."STYOM5", '')),
                   TRIM(COALESCE(o."SEROM5", a."SERAM4", '')), TRIM(COALESCE(o."BRNOM5", a."BRNAM4")),
                   TRIM(COALESCE(o."PRDOM5", '')), COALESCE(a."AMTAM4", 0), a."DNOAM4"
            FROM iszdta."BIKAM4" a
            LEFT JOIN iszdta."BIKOM5" o
              ON o."YAROM5" = a."YARAM4" AND TRIM(o."CMPOM5") = '99'
             AND TRIM(o."BRNOM5") = TRIM(a."BRNAM4") AND TRIM(o."DCDOM5") = TRIM(a."DCDAM4")
             AND o."ORDOM5" = a."ORDAM4" AND COALESCE(o."SEQOM5", 0) = 0
            WHERE a."YARAM4" >= 14 AND TRIM(a."CMPAM4") = '99' AND TRIM(a."BRNAM4") = :brn
              AND a."SEQAM4" = 2 AND TRIM(COALESCE(a."PRTAM4", '')) = 'Y'
              AND COALESCE(a."BALAM4", 0) <= 0
              AND COALESCE(TRIM(a."STSAM4"), '') != 'I'
            ORDER BY a."YARAM4" DESC, a."ORDAM4" DESC
        """), {"brn": brn}).fetchall()

    resolve_cust = load_customer_cache(db)
    pay_map = _load_paycde_reg_map(db)
    prod_map = load_product_map(db)
    q = (search or "").strip().lower()
    items = []
    for r in rows:
        yar_v, ord_no = i(r[0]), i(r[4])
        disp_ord = i(r[13]) if len(r) > 13 and i(r[13]) > 0 else ord_no
        cno, eng, chs, om_brn, prd = s(r[7]), s(r[8]), s(r[9]), s(r[10]), s(r[11])
        cname = resolve_cust(cno, brn).get("name", cno)
        ord_ref = f"{yar_v:02d}-{disp_ord:06d}"
        if q:
            hay = f"{ord_ref} {ord_no} {disp_ord} {eng} {chs} {cno} {cname}".lower()
            if q not in hay:
                continue
        pay_std = pay_map.get(f"{om_brn}:{prd}", {})
        std_reg = pay_std.get("std_reg", 0.0)
        std_oth = pay_std.get("std_oth", 0.0)
        act_amt = f(r[12])
        items.append({
            "ref_year": yar_v,
            "ref_cmp": s(r[1]),
            "ref_brn": s(r[2]),
            "ref_dcd": s(r[3]),
            "ref_ord": ord_no,
            "ref_seq": i(r[5]),
            "ref_date": fmt_ymd(r[6]),
            "ref_date_num": i(r[6]),
            "order_ref": ord_ref,
            "engine_no": eng[:10],
            "chassis_no": chs,
            "customer_code": cno,
            "customer_name": cname,
            "model_code": prd,
            "model_name": prod_map.get(prd, prd),
            "std_reg_amt": std_reg,
            "std_oth_amt": std_oth,
            "std_total": round(std_reg + std_oth, 2),
            "actual_amt": act_amt,
            "reg_amt": std_reg if std_reg > 0 else act_amt,
            "oth_amt": std_oth,
        })
    return {"items": items, "total": len(items)}


def get_rgm210_voucher_detail(db: Session, yar: int, cmp_c: str, brn_c: str, dno: int) -> Dict[str, Any]:
    rows = db.execute(text("""
        SELECT a."YARAM6", TRIM(a."CMPAM6"), TRIM(a."BRNAM6"), a."DNOAM6", a."SEQAM6",
               a."IDTAM6", TRIM(COALESCE(a."CNOAM6", '')), TRIM(COALESCE(a."RCDAM6", '')),
               a."RDNAM6", a."RSQAM6", a."RDTAM6", TRIM(COALESCE(a."DEPAM6", '01')),
               TRIM(COALESCE(a."PRTAM6", '')), TRIM(COALESCE(a."PRCAM6", '')),
               COALESCE(a."ARSAM6", 0), COALESCE(a."AOSAM6", 0),
               COALESCE(a."ARGAM6", 0), COALESCE(a."AOTAM6", 0), COALESCE(a."ABLAM6", 0),
               TRIM(COALESCE(a."SERAM6", '')), TRIM(COALESCE(a."STYAM6", '')),
               TRIM(COALESCE(a."TYPAM6", '')), TRIM(COALESCE(a."STSAM6", ''))
        FROM iszdta."BIKAM6" a
        WHERE a."YARAM6" = :yar AND TRIM(a."CMPAM6") = :cmp AND TRIM(a."BRNAM6") = :brn
          AND TRIM(a."DCDAM6") = '423' AND a."DNOAM6" = :dno
        ORDER BY CASE WHEN COALESCE(TRIM(a."STSAM6"), '') = 'I' THEN 1 ELSE 0 END, a."SEQAM6" ASC
    """), {"yar": yar, "cmp": cmp_c.strip(), "brn": brn_c.strip(), "dno": dno}).fetchall()
    if not rows:
        raise HTTPException(status_code=404, detail="ไม่พบใบเบิกเงินทดรองจ่าย")

    active_rows = [r for r in rows if s(r[22]) != "I"]
    display_rows = active_rows if active_rows else rows
    is_cancelled = len(active_rows) == 0

    resolve_cust = load_customer_cache(db)
    prod_map = load_product_map(db)
    pay_map = _load_paycde_reg_map(db)
    cm_map = load_bikcde_map(db, "CM")
    bn_map = load_bikcde_map(db, "BN")

    items = []
    tot_std_reg = tot_std_oth = tot_reg = tot_oth = tot_act = 0.0
    for r in display_rows:
        rdt_num = i(r[10])
        ref_yar = rdt_num // 10000 if rdt_num > 0 else yar
        rdc, rdn = s(r[7]), i(r[8])
        om = db.execute(text("""
            SELECT "ORDOM5", TRIM(COALESCE("PRDOM5", '')), "APNOM5", "APDOM5", TRIM(COALESCE("BRNOM5", ''))
            FROM iszdta."BIKOM5"
            WHERE TRIM("BRNOM5") = :brn AND TRIM("DCDOM5") = :rdc AND "ORDOM5" = :rdn AND COALESCE("SEQOM5", 0) = 0
            ORDER BY CASE WHEN "YAROM5" = :ryar THEN 0 ELSE 1 END LIMIT 1
        """), {"brn": brn_c.strip(), "rdc": rdc or "102", "rdn": rdn, "ryar": ref_yar}).fetchone()
        prd = s(om[1]) if om else ""
        om_brn = s(om[4]) if om else brn_c.strip()
        std_info = pay_map.get(f"{om_brn}:{prd}", {})
        arg, aot, abl = f(r[16]), f(r[17]), f(r[18])
        ars, aos = f(r[14]), f(r[15])
        row_tot = round(arg + aot, 2)
        tot_std_reg += ars
        tot_std_oth += aos
        tot_reg += arg
        tot_oth += aot
        tot_act += abl
        has_var = (
            bool(std_info)
            and (abs(std_info["std_reg"] - arg) >= 0.01 or abs(std_info["std_oth"] - aot) >= 0.01)
        ) or (
            (ars > 0 or aos > 0)
            and (abs(ars - arg) >= 0.01 or abs(aos - aot) >= 0.01)
        )
        cno = s(r[6])
        items.append({
            "seq": i(r[4]),
            "ref_year": ref_yar,
            "ref_dcd": rdc,
            "ref_ord": rdn,
            "ref_seq": i(r[9]),
            "ref_date": fmt_ymd(rdt_num),
            "ref_date_num": rdt_num,
            "cust_order_no": i(om[0]) if om else rdn,
            "model_name": prod_map.get(prd, prd),
            "tax_inv_no": i(om[2]) if om else 0,
            "tax_inv_date": fmt_ymd(om[3]) if om else "",
            "customer_code": cno,
            "customer_name": resolve_cust(cno, brn_c).get("name", cno),
            "engine_no": s(r[20]),
            "chassis_no": s(r[19]),
            "std_reg_amt": ars,
            "std_oth_amt": aos,
            "reg_amt": arg,
            "oth_amt": aot,
            "total_amt": row_tot,
            "actual_amt": abl,
            "variance_amt": round(row_tot - abl, 2),
            "has_variance_flag": has_var,
        })

    ym5 = db.execute(text("""
        SELECT "CDTYM5", TRIM(COALESCE("PAYYM5", '')), TRIM(COALESCE("BNKYM5", '')),
               TRIM(COALESCE("NTEYM5", '')), COALESCE("AMTYM5", 0),
               TRIM(COALESCE("PRCYM5", 'U'))
        FROM iszdta."BIKYM5"
        WHERE "YARYM5" = :yar AND TRIM("CMPYM5") = :cmp AND TRIM("BRNYM5") = :brn
          AND TRIM("DCDYM5") = '174' AND "DNOYM5" = :dno AND COALESCE(TRIM("STSYM5"), '') != 'I'
        LIMIT 1
    """), {"yar": yar, "cmp": cmp_c.strip(), "brn": brn_c.strip(), "dno": dno}).fetchone()

    grand_total = round(tot_reg + tot_oth, 2)
    first = display_rows[0]
    rtp = s(first[21])
    prt = s(first[12])
    can_edit_cancel = (not is_cancelled) and (prt == "Y") and (rtp != "3")
    bk_map = load_bikcde_map(db, "BK") if ym5 else {}
    chq_print = (
        _build_cheque_print(
            db, place="1", chq_ymd=i(ym5[0]), amount=f(ym5[4]) or grand_total,
            bank_code=s(ym5[2]), cheque_no=s(ym5[3]), bk_map=bk_map,
        )
        if ym5 and i(ym5[0]) > 0 else None
    )
    return {
        "yar": yar,
        "company_code": cmp_c.strip(),
        "company_name": cm_map.get(cmp_c.strip(), {}).get("tnm", cmp_c),
        "branch_code": brn_c.strip(),
        "branch_name": bn_map.get(f"{cmp_c.strip()}{brn_c.strip()}", {}).get("tnm", brn_c),
        "department": s(first[11]) or "01",
        "doc_no": dno,
        "doc_no_fmt": fmt_doc(dno),
        "doc_date": fmt_ymd(first[5]),
        "reg_type": rtp,
        "reg_type_label": REG_TYPE_LABELS.get(rtp, rtp),
        "can_edit_cancel": can_edit_cancel,
        "is_cancelled": is_cancelled,
        "status_text": "ยกเลิก" if is_cancelled else "ปกติ",
        "status_label": "ยกเลิก" if is_cancelled else ("รอเคลียร์ (แก้ไข/ยกเลิกได้)" if can_edit_cancel else "ดำเนินการแล้ว"),
        "items": items,
        "totals": {
            "vehicle_count": len(items),
            "std_reg_total": round(tot_std_reg, 2),
            "std_oth_total": round(tot_std_oth, 2),
            "reg_total": round(tot_reg, 2),
            "oth_total": round(tot_oth, 2),
            "grand_total": grand_total,
            "actual_total": round(tot_act, 2),
            "variance_total": round(grand_total - tot_act, 2),
            "thai_baht": number_to_thai_baht(grand_total),
        },
        "cheque": {
            "cheque_date": fmt_ymd(ym5[0]),
            "pay_in_type": s(ym5[1]),
            "bank_code": s(ym5[2]),
            "bank_name": bk_map.get(s(ym5[2]), {}).get("tnm", s(ym5[2])),
            "cheque_no": s(ym5[3]),
            "amount": f(ym5[4]),
            "is_posted": s(ym5[5]) != "U",
        } if ym5 else None,
        "cheque_print": chq_print,
    }


def _execute_retam6(db: Session, yar: int, cmp_c: str, brn_c: str, dno: int) -> int:
    """RETAM6 + RETGT1 + RETGMM: restore BIKAM4/BIKEXP flags and mark BIKAM6/GSKGT1/GSKGMM 'I'."""
    rows = db.execute(text("""
        SELECT "SEQAM6", "RDTAM6", TRIM(COALESCE("RCDAM6", '')), "RDNAM6", "RSQAM6",
               TRIM(COALESCE("PRTAM6", '')), TRIM(COALESCE("STSAM6", '')), "IDTAM6"
        FROM iszdta."BIKAM6"
        WHERE "YARAM6" = :yar AND TRIM("CMPAM6") = :cmp AND TRIM("BRNAM6") = :brn
          AND TRIM("DCDAM6") = '423' AND "DNOAM6" = :dno
    """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno}).fetchall()
    active = [r for r in rows if s(r[6]) != "I"]
    if not active:
        raise HTTPException(status_code=404, detail="ไม่พบใบเบิกเงินทดรองจ่ายที่ใช้งานอยู่")
    if any(s(r[5]) != "Y" for r in active):
        raise HTTPException(status_code=400, detail="ใบเบิกเงินทดรองจ่ายนี้ถูกเคลียร์หรือดำเนินการแล้ว ไม่สามารถแก้ไข/ยกเลิกได้")

    for r in active:
        rdt_yar = i(r[1]) // 10000 if i(r[1]) > 0 else yar
        rdc, rdn, rsq = s(r[2]), i(r[3]), i(r[4])
        db.execute(text("""
            UPDATE iszdta."BIKAM4" SET "PRTAM4" = 'Y'
            WHERE ("YARAM4" = :ryar OR "YARAM4" = :yar) AND TRIM("CMPAM4") = '99'
              AND TRIM("BRNAM4") = :brn AND TRIM("DCDAM4") = :rdc
              AND "ORDAM4" = :rdn AND "SEQAM4" = :rsq
        """), {"ryar": rdt_yar, "yar": yar, "brn": brn_c, "rdc": rdc, "rdn": rdn, "rsq": rsq})
        db.execute(text("""
            UPDATE iszdta."BIKEXP" SET "DCREXP" = ' '
            WHERE ("YAREXP" = :ryar OR "YAREXP" = :yar OR "YAREXP" = :ryar_prev) AND TRIM("CMPEXP") = '99'
              AND TRIM("BRNEXP") = :brn AND TRIM("DCDEXP") = :rdc
              AND "ORDEXP" = :rdn AND "SEQEXP" = :rsq
        """), {"ryar": rdt_yar, "yar": yar, "ryar_prev": max(0, rdt_yar - 1), "brn": brn_c, "rdc": rdc, "rdn": rdn, "rsq": rsq})

    db.execute(text("""
        UPDATE iszdta."BIKAM6" SET "STSAM6" = 'I'
        WHERE "YARAM6" = :yar AND TRIM("CMPAM6") = :cmp AND TRIM("BRNAM6") = :brn
          AND TRIM("DCDAM6") = '423' AND "DNOAM6" = :dno
    """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno})

    idt = i(active[0][7])
    mm = (idt // 100) % 100
    for gl_tbl, sfx in (("GSKGT1", "GT1"), ("GSKGMM", "GMM")):
        db.execute(text(f"""
            UPDATE iszdta."{gl_tbl}" SET "STS{sfx}" = 'I'
            WHERE "YAR{sfx}" = :yar AND TRIM("CMP{sfx}") = :cmp AND TRIM("BRN{sfx}") = :brn
              AND "PRD{sfx}" = :prd AND TRIM("DCD{sfx}") = '423' AND "DNO{sfx}" = :dno
        """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "prd": mm, "dno": dno})

    return max(i(r[0]) for r in rows)


def save_rgm210_voucher(db: Session, req: Rgm210SaveRequest) -> Dict[str, Any]:
    cmp_c = req.company_code.strip()
    brn_c = req.branch_code.strip()
    rtp = req.reg_type.strip()
    if cmp_c not in ("88", "99"):
        raise HTTPException(status_code=400, detail="รหัสบริษัทไม่ถูกต้อง")
    if f"{cmp_c}{brn_c}" not in load_bikcde_map(db, "BN"):
        raise HTTPException(status_code=400, detail="รหัสสาขาไม่ถูกต้อง")
    if req.department.strip().zfill(2) not in load_bikcde_map(db, "DP"):
        raise HTTPException(status_code=400, detail="รหัสแผนกไม่ถูกต้อง")
    if rtp not in ("1", "2"):
        raise HTTPException(status_code=400, detail="ประเภทค่าใช้จ่ายต้องเป็น 1 (บริษัทจ่าย) หรือ 2 (ลูกค้าจ่าย)")
    if req.place.strip() not in PLACE_LABELS:
        raise HTTPException(status_code=400, detail="สถานที่จดทะเบียนไม่ถูกต้อง")
    if not req.items:
        raise HTTPException(status_code=400, detail="กรุณาเลือกรถอย่างน้อย 1 คันเพื่อสร้างใบเบิก")

    as_ymd = parse_dmy_to_ymd_greg(req.as_date)
    if not as_ymd or as_ymd <= 0:
        raise HTTPException(status_code=400, detail="วันที่เอกสารไม่ถูกต้อง")
    lock_ymd, lock_disp = get_lock_date_ymd(db, "423")
    if lock_ymd and as_ymd < lock_ymd:
        raise HTTPException(status_code=400, detail=f"ไม่สามารถบันทึกย้อนหลังก่อนวันที่ปิดงวด ({lock_disp}) ได้")
    if as_ymd > gregorian_ymd_today():
        raise HTTPException(status_code=400, detail="ไม่อนุญาตให้กรอกวันที่ล่วงหน้าเกินวันปัจจุบัน")

    as_yy, as_mm = as_ymd // 10000, (as_ymd // 100) % 100
    if req.is_edit:
        if not req.doc_no:
            raise HTTPException(status_code=400, detail="ไม่พบเลขที่ใบเบิกที่ต้องการแก้ไข")
        max_seq = _execute_retam6(db, as_yy, cmp_c, brn_c, int(req.doc_no))
        dno = int(req.doc_no)
        start_seq = max_seq + 1
    else:
        dno = next_biknb1_doc_no(db, as_yy, cmp_c, brn_c, "423", as_mm, commit_increment=True)
        start_seq = 1

    for offset, item in enumerate(req.items):
        seq = start_seq + offset
        rdt_num = item.ref_date_num if item.ref_date_num > 0 else (parse_dmy_to_ymd_greg(item.ref_date) or as_ymd)
        db.execute(text("""
            INSERT INTO iszdta."BIKAM6" (
                "STSAM6","YARAM6","CNOAM6","CMPAM6","BRNAM6","IDTAM6","DCDAM6","DNOAM6","SEQAM6",
                "RCDAM6","RDNAM6","RSQAM6","RDTAM6","DEPAM6","PRTAM6","PRCAM6","ATPAM6",
                "CYTAM6","CYRAM6","ARSAM6","AOSAM6","ARGAM6","AOTAM6","ABLAM6",
                "CPDAM6","FLGAM6","ORDAM6","ABBAM6","SERAM6","STYAM6","TYPAM6"
            ) VALUES (
                'A', :yar, :cno, :cmp, :brn, :idt, '423', :dno, :seq,
                :rcd, :rdn, :rsq, :rdt, '01', 'Y', 'U', 'C',
                'BHT', 1, :ars, :aos, :arg, :aot, :abl,
                0, 'N', :dno, '', :ser, :sty, :typ
            )
        """), {
            "yar": as_yy, "cno": item.customer_code.strip()[:7], "cmp": cmp_c,
            "brn": brn_c, "idt": as_ymd, "dno": dno, "seq": seq,
            "rcd": item.ref_dcd.strip()[:3], "rdn": item.ref_ord, "rsq": item.ref_seq,
            "rdt": rdt_num, "ars": item.std_reg_amt, "aos": item.std_oth_amt,
            "arg": item.reg_amt, "aot": item.oth_amt, "abl": item.actual_amt,
            "ser": item.chassis_no.strip()[:20], "sty": item.engine_no.strip()[:20], "typ": rtp,
        })
        if rtp == "1":
            db.execute(text("""
                UPDATE iszdta."BIKEXP" SET "DCREXP" = 'N'
                WHERE "YAREXP" = :ryar AND TRIM("CMPEXP") = :rcmp AND TRIM("BRNEXP") = :rbrn
                  AND TRIM("DCDEXP") = :rdcd AND "ORDEXP" = :rord AND "SEQEXP" = :rseq
            """), {"ryar": item.ref_year, "rcmp": item.ref_cmp.strip(), "rbrn": item.ref_brn.strip(), "rdcd": item.ref_dcd.strip(), "rord": item.ref_ord, "rseq": item.ref_seq})
        else:
            db.execute(text("""
                UPDATE iszdta."BIKAM4" SET "PRTAM4" = 'N'
                WHERE "YARAM4" = :ryar AND TRIM("CMPAM4") = :rcmp AND TRIM("BRNAM4") = :rbrn
                  AND TRIM("DCDAM4") = :rdcd AND "ORDAM4" = :rord AND "SEQAM4" = :rseq
            """), {"ryar": item.ref_year, "rcmp": item.ref_cmp.strip(), "rbrn": item.ref_brn.strip(), "rdcd": item.ref_dcd.strip(), "rord": item.ref_ord, "rseq": item.ref_seq})

    db.commit()
    return {
        "success": True,
        "yar": as_yy,
        "company_code": cmp_c,
        "branch_code": brn_c,
        "doc_no": dno,
        "doc_no_fmt": fmt_doc(dno),
        "message": f"{'แก้ไข' if req.is_edit else 'บันทึก'}ใบเบิกเงินทดรองจ่ายเลขที่ {dno:06d} สำเร็จ ({len(req.items)} คัน)",
    }


def cancel_rgm280_voucher(db: Session, yar: int, cmp_c: str, brn_c: str, dno: int) -> Dict[str, Any]:
    """RGM280: Cancel Advance Payment Voucher (F5 only)."""
    doc_date = db.execute(text("""
        SELECT MAX("IDTAM6") FROM iszdta."BIKAM6"
        WHERE "YARAM6" = :yar AND TRIM("CMPAM6") = :cmp AND TRIM("BRNAM6") = :brn
          AND TRIM("DCDAM6") = '423' AND "DNOAM6" = :dno AND COALESCE(TRIM("STSAM6"), '') != 'I'
    """), {"yar": yar, "cmp": cmp_c.strip(), "brn": brn_c.strip(), "dno": dno}).scalar()
    if not doc_date:
        raise HTTPException(status_code=404, detail="ไม่พบใบเบิกเงินทดรองจ่ายที่ใช้งานอยู่")
    lock_ymd, lock_disp = get_lock_date_ymd(db, "423")
    if lock_ymd and i(doc_date) < lock_ymd:
        raise HTTPException(status_code=400, detail=f"ไม่สามารถยกเลิกเอกสารก่อนวันที่ปิดงวด ({lock_disp}) ได้")

    ym5_rows = db.execute(text("""
        SELECT TRIM(COALESCE("PRCYM5", 'U')) FROM iszdta."BIKYM5"
        WHERE "YARYM5" = :yar AND TRIM("CMPYM5") = :cmp AND TRIM("BRNYM5") = :brn
          AND TRIM("DCDYM5") = '174' AND "DNOYM5" = :dno AND COALESCE(TRIM("STSYM5"), '') != 'I'
    """), {"yar": yar, "cmp": cmp_c.strip(), "brn": brn_c.strip(), "dno": dno}).fetchall()
    if any(s(r[0]) != "U" for r in ym5_rows):
        raise HTTPException(status_code=400, detail="ใบเบิกนี้มีการผ่านรายการเช็คจ่ายแล้ว ไม่สามารถยกเลิกได้")

    _execute_retam6(db, yar, cmp_c.strip(), brn_c.strip(), dno)
    if ym5_rows:
        db.execute(text("""
            UPDATE iszdta."BIKYM5" SET "STSYM5" = 'I'
            WHERE "YARYM5" = :yar AND TRIM("CMPYM5") = :cmp AND TRIM("BRNYM5") = :brn
              AND TRIM("DCDYM5") = '174' AND "DNOYM5" = :dno AND TRIM(COALESCE("PRCYM5", 'U')) = 'U'
        """), {"yar": yar, "cmp": cmp_c.strip(), "brn": brn_c.strip(), "dno": dno})
    db.commit()
    return {
        "success": True,
        "doc_no": dno,
        "message": f"ยกเลิกใบเบิกเงินทดรองจ่ายเลขที่ {dno:06d} และคืนสถานะรถค้างเบิกเรียบร้อยแล้ว",
    }


def _build_cheque_print(
    db: Session,
    *,
    place: str,
    chq_ymd: int,
    amount: float,
    bank_code: str,
    cheque_no: str,
    bk_map: Optional[Dict[str, Dict[str, str]]] = None,
) -> Dict[str, Any]:
    """APR271PT cheque print payload (payee from BIKVM1, BE Thai month/year from PAYTAB 'MTH')."""
    if bk_map is None:
        bk_map = load_bikcde_map(db, "BK")
    vno = PLACE_PAYEE_VNO.get(place.strip(), "84161")
    payee = s(
        db.execute(
            text('SELECT TRIM(COALESCE("TNMVM1", \'\')) FROM iszdta."BIKVM1" WHERE TRIM("VNOVM1") = :v LIMIT 1'),
            {"v": vno},
        ).scalar()
    ) or f"สำนักงานขนส่งจังหวัด{PLACE_LABELS.get(place.strip(), '')}".strip()
    chq_yy, chq_mm, chq_dd = chq_ymd // 10000, (chq_ymd // 100) % 100, chq_ymd % 100
    mth_name = s(
        db.execute(
            text("""
                SELECT TRIM(COALESCE("TABTNM", '')) FROM iszdta."PAYTAB"
                WHERE TRIM("TABFMT") = '1' AND TRIM("TABCID") = 'MTH' AND TRIM("TABCNO") = :m LIMIT 1
            """),
            {"m": f"{chq_mm:02d}"},
        ).scalar()
    ) or f"{chq_mm:02d}"
    return {
        "payee_name": payee,
        "cheque_day": f"{chq_dd:02d}",
        "cheque_month_year_be": f"{mth_name} {2543 + chq_yy}",
        "amount": round(amount, 2),
        "thai_baht": number_to_thai_baht(amount),
        "bank_code": bank_code.strip(),
        "bank_name": bk_map.get(bank_code.strip(), {}).get("tnm", bank_code.strip()),
        "cheque_no": cheque_no.strip(),
    }


def save_rgm210_cheque(db: Session, yar: int, cmp_c: str, brn_c: str, dno: int, req: Rgm210ChequeRequest) -> Dict[str, Any]:
    """UPDYM5 (PLACE#='1' only) + APR271PT: Upsert BIKYM5 '174' and return cheque print data."""
    detail = get_rgm210_voucher_detail(db, yar, cmp_c, brn_c, dno)
    if detail["is_cancelled"]:
        raise HTTPException(status_code=400, detail="ใบเบิกถูกยกเลิกแล้ว ไม่สามารถออกเช็คได้")
    tot_amt = detail["totals"]["grand_total"]
    if tot_amt <= 0:
        raise HTTPException(status_code=400, detail="ยอดเบิกต้องมากกว่า 0")
    chq_ymd = parse_dmy_to_ymd_greg(req.cheque_date)
    if not chq_ymd or chq_ymd <= 0:
        raise HTTPException(status_code=400, detail="วันที่หน้าเช็คไม่ถูกต้อง")
    if req.pay_in_type not in ("L", "U"):
        raise HTTPException(status_code=400, detail="กรุณาระบุประเภทในเขต (L) หรือต่างจังหวัด (U)")
    bk_map = load_bikcde_map(db, "BK")
    if req.bank_code.strip() not in bk_map:
        raise HTTPException(status_code=400, detail="รหัสธนาคารไม่ถูกต้อง")
    if not req.cheque_no.strip():
        raise HTTPException(status_code=400, detail="กรุณาระบุเลขที่เช็ค")

    place_c = req.place.strip()
    saved_ym5 = False
    if place_c == "1":
        first = detail["items"][0]
        idt_ymd = parse_dmy_to_ymd_greg(detail["doc_date"]) or chq_ymd
        existing_prc = db.execute(text("""
            SELECT TRIM(COALESCE("PRCYM5", 'U')) FROM iszdta."BIKYM5"
            WHERE "YARYM5" = :yar AND TRIM("CMPYM5") = :cmp AND TRIM("BRNYM5") = :brn
              AND TRIM("DCDYM5") = '174' AND "DNOYM5" = :dno AND "SEQYM5" = 1 LIMIT 1
        """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno}).scalar()

        if existing_prc is None:
            db.execute(text("""
                INSERT INTO iszdta."BIKYM5" (
                    "STSYM5","YARYM5","CMPYM5","BRNYM5","DCDYM5","DNOYM5","SEQYM5",
                    "CNOYM5","IDTYM5","DEPYM5","SERYM5","CQPYM5","CQSYM5","ATPYM5",
                    "CYTYM5","CYRYM5","ACYYM5","BCYYM5","AMTYM5","BALYM5",
                    "CDTYM5","CPDYM5","BNKYM5","NTEYM5","PAYYM5","NTYYM5","ABBYM5",
                    "PRTYM5","PRCYM5","FLGYM5"
                ) VALUES (
                    'A', :yar, :cmp, :brn, '174', :dno, 1,
                    :cno, :idt, '01', :ser, 'U', 'O', 'C',
                    'BHT', 1, :amt, :amt, :amt, :amt,
                    :cdt, :cdt, :bnk, :chq, :pin, '3', 'CHQ',
                    'Y', 'U', 'N'
                )
            """), {
                "yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno,
                "cno": first["customer_code"][:7], "idt": idt_ymd, "ser": first["chassis_no"][:20],
                "amt": tot_amt, "cdt": chq_ymd, "bnk": req.bank_code.strip()[:3],
                "chq": req.cheque_no.strip()[:8], "pin": req.pay_in_type,
            })
            saved_ym5 = True
        elif s(existing_prc) == "U":
            db.execute(text("""
                UPDATE iszdta."BIKYM5"
                SET "STSYM5" = 'A', "CDTYM5" = :cdt, "CPDYM5" = :cdt, "BNKYM5" = :bnk,
                    "NTEYM5" = :chq, "PAYYM5" = :pin, "AMTYM5" = :amt,
                    "BALYM5" = :amt, "ACYYM5" = :amt, "BCYYM5" = :amt
                WHERE "YARYM5" = :yar AND TRIM("CMPYM5") = :cmp AND TRIM("BRNYM5") = :brn
                  AND TRIM("DCDYM5") = '174' AND "DNOYM5" = :dno AND "SEQYM5" = 1
            """), {
                "cdt": chq_ymd, "bnk": req.bank_code.strip()[:3], "chq": req.cheque_no.strip()[:8],
                "pin": req.pay_in_type, "amt": tot_amt, "yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno,
            })
            saved_ym5 = True
        else:
            raise HTTPException(status_code=400, detail="เช็คจ่ายใบนี้ผ่านรายการแล้ว ไม่สามารถแก้ไขข้อมูลเช็คได้")
        db.commit()

    return {
        "success": True,
        "saved_to_bikym5": saved_ym5,
        "cheque_print": _build_cheque_print(
            db, place=place_c, chq_ymd=chq_ymd, amount=tot_amt,
            bank_code=req.bank_code, cheque_no=req.cheque_no, bk_map=bk_map,
        ),
    }
