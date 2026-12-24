"""
Reports Service Part A (RPR310, RPR320, RPR330) for Red Plates Management (System 11).
"""
from collections import defaultdict
from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.api.red_plates.red_common import (
    ddmmyy_to_yymmdd,
    f,
    fmt_doc,
    gregorian_ymd_today,
    i,
    load_bikcde_map,
    load_customer_cache,
    load_product_map,
    s,
    yymmdd_to_ddmmyy,
)


def _require_ymd(raw: Optional[str], label: str = "วันที่") -> int:
    ymd = ddmmyy_to_yymmdd(raw) if raw and str(raw).strip() else None
    if not ymd:
        raise HTTPException(status_code=400, detail="กรุณาระบุวันที่ให้ครบถ้วน")
    return ymd


def _load_salesman_no_prefix(db: Session, cmp_code: Optional[str] = None) -> Dict[str, str]:
    """Load PAYMAS salesman name (MASFNM + MASLNM, NO MASPRE title prefix)."""
    cmp_filter = s(cmp_code) if cmp_code and cmp_code not in ("ALL", "") else ""
    params: Dict[str, Any] = {}
    where_sql = 'WHERE "MASEPN" IS NOT NULL'
    if cmp_filter:
        params["cmp"] = cmp_filter
    rows = db.execute(text(f"""
        SELECT TRIM(COALESCE("MASCMP", '')), "MASEPN",
               TRIM(COALESCE("MASFNM", '')), TRIM(COALESCE("MASLNM", ''))
        FROM iszdta."PAYMAS"
        {where_sql}
        ORDER BY (CASE WHEN TRIM(COALESCE("MASCMP", '')) = :cmp THEN 0 ELSE 1 END) ASC
    """ if cmp_filter else f"""
        SELECT TRIM(COALESCE("MASCMP", '')), "MASEPN",
               TRIM(COALESCE("MASFNM", '')), TRIM(COALESCE("MASLNM", ''))
        FROM iszdta."PAYMAS"
        {where_sql}
    """), params).fetchall()
    res: Dict[str, str] = {}
    for r in rows:
        epn = i(r[1])
        full = " ".join(p for p in (s(r[2]), s(r[3])) if p).strip()
        if full:
            res[f"{s(r[0])}:{epn}"] = full
            if f":{epn}" not in res:
                res[f":{epn}"] = full
    return res


def _fmt_plate(reg: str, rgn: int) -> str:
    reg_s = s(reg)
    if rgn > 0:
        rgn_s = f"{rgn:04d}"
        return f"{reg_s}-{rgn_s}" if reg_s else rgn_s
    return reg_s


def _match_search(item: Dict[str, Any], search: str, keys: Tuple[str, ...]) -> bool:
    if not search:
        return True
    q = search.strip().lower()
    if not q:
        return True
    return any(q in str(item.get(k, "")).lower() for k in keys)


def _finalize_groups(items: List[Dict[str, Any]]) -> None:
    grp_idx = -1
    prev_grp = None
    seq_in_grp = 0
    for idx, it in enumerate(items):
        if it["group_key"] != prev_grp:
            grp_idx += 1
            prev_grp = it["group_key"]
            seq_in_grp = 1
            it["is_first_in_group"] = True
        else:
            seq_in_grp += 1
            it["is_first_in_group"] = False
        it["group_index"] = grp_idx
        it["seq_in_group"] = seq_in_grp
        it["is_last_in_group"] = idx == len(items) - 1 or items[idx + 1]["group_key"] != it["group_key"]


def _load_bikom5_cache(db: Session) -> Tuple[
    Dict[Tuple[int, str, str, str, int], Dict[str, Any]],
    Dict[Tuple[str, str, str, int], Dict[str, Any]],
    Dict[Tuple[str, str, str], Dict[str, Any]],
]:
    by_ord: Dict[Tuple[int, str, str, str, int], Dict[str, Any]] = {}
    by_cno_ord: Dict[Tuple[str, str, str, int], Dict[str, Any]] = {}
    by_ser: Dict[Tuple[str, str, str], Dict[str, Any]] = {}
    rows = db.execute(text("""
        SELECT "YAROM5", TRIM(COALESCE("CMPOM5", '')), TRIM(COALESCE("BRNOM5", '')),
               TRIM(COALESCE("DCDOM5", '')), "ORDOM5", "ODTOM5",
               TRIM(COALESCE("DEPOM5", '')), TRIM(COALESCE("CNOOM5", '')),
               TRIM(COALESCE("PRDOM5", '')), TRIM(COALESCE("COLOM5", '')),
               TRIM(COALESCE("SEROM5", '')), TRIM(COALESCE("STYOM5", '')),
               TRIM(COALESCE("APPOM5", '')), "APNOM5", "APDOM5", "SMNOM5"
        FROM iszdta."BIKOM5"
        WHERE COALESCE("SEQOM5", 0) = 0
        ORDER BY "ODTOM5" DESC, "ORDOM5" DESC
    """)).fetchall()
    for r in rows:
        info = {
            "yar": i(r[0]), "cmp": s(r[1]), "brn": s(r[2]), "dcd": s(r[3]), "ord": i(r[4]),
            "odt": i(r[5]), "dep": s(r[6]), "cno": s(r[7]), "prd": s(r[8]), "col": s(r[9]),
            "ser": s(r[10]), "sty": s(r[11]), "app": s(r[12]), "apn": i(r[13]), "apd": i(r[14]),
            "smn": i(r[15]),
        }
        by_ord[(info["yar"], info["cmp"], info["brn"], info["dcd"], info["ord"])] = info
        if info["cno"] and (info["cmp"], info["brn"], info["cno"], info["ord"]) not in by_cno_ord:
            by_cno_ord[(info["cmp"], info["brn"], info["cno"], info["ord"])] = info
        if info["ser"] and (info["cmp"], info["brn"], info["ser"]) not in by_ser:
            by_ser[(info["cmp"], info["brn"], info["ser"])] = info
    return by_ord, by_cno_ord, by_ser


def _find_om5(
    by_ord: Dict[Tuple[int, str, str, str, int], Dict[str, Any]],
    ref_date: int,
    cmp_code: str,
    brn: str,
    dcd: str,
    ord_no: int,
) -> Optional[Dict[str, Any]]:
    if ord_no <= 0:
        return None
    yar = i(str(ref_date).zfill(6)[:2]) if ref_date > 0 else 0
    for y in (yar, yar - 1):
        hit = by_ord.get((y, cmp_code, brn, dcd, ord_no))
        if hit:
            return hit
    for (_, c, b, d, o), v in by_ord.items():
        if c == cmp_code and b == brn and d == dcd and o == ord_no:
            return v
    return None


def _days_between_ymd(start_ymd: int, end_ymd: int) -> int:
    if start_ymd <= 0 or end_ymd <= 0:
        return 0
    try:
        s1 = str(start_ymd).zfill(6)
        s2 = str(end_ymd).zfill(6)
        d1 = datetime(2000 + int(s1[0:2]), int(s1[2:4]), int(s1[4:6]))
        d2 = datetime(2000 + int(s2[0:2]), int(s2[2:4]), int(s2[4:6]))
        return max(0, (d2 - d1).days)
    except ValueError:
        return 0


def get_rpr310_report(
    db: Session,
    company_code: Optional[str] = "ALL",
    branch_code: Optional[str] = "ALL",
    as_of_date: Optional[str] = None,
    option: Optional[str] = "1",
    show_address: Optional[str] = "N",
    lang: Optional[str] = "1",
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """
    RPR310C: ทะเบียนป้ายแดงคงเหลือ ณ วันที่ (Dynamic calculation from BIKRM1 + BIKRM2).
    """
    as_ymd = _require_ymd(as_of_date, "ณ วันที่")
    opt = s(option) or "1"
    show_addr = s(show_address).upper() == "Y"
    lang_code = s(lang) if s(lang) in ("1", "2", "3") else "1"
    use_en = lang_code == "2"

    bn_map = load_bikcde_map(db, "BN")
    ac_map = load_bikcde_map(db, "AC")
    _, by_cno_ord, _ = _load_bikom5_cache(db)
    resolve_cust = load_customer_cache(db)
    salesman_map = _load_salesman_no_prefix(db, company_code)

    # White plate registration clear lookup (AS/400 RPR310.src:240 chains BIKAM7 with CMPAM7='88')
    am7_white: Dict[Tuple[str, str], Tuple[int, str]] = {}
    for r in db.execute(text("""
        SELECT TRIM(COALESCE("BRNAM7", '')), TRIM(COALESCE("SERAM7", '')),
               "DNOAM7", TRIM(COALESCE("RCNAM7", '')), TRIM(COALESCE("RNOAM7", ''))
        FROM iszdta."BIKAM7"
        WHERE TRIM(COALESCE("STSAM7", '')) != 'I'
          AND TRIM(COALESCE("CMPAM7", '')) = '88'
          AND TRIM(COALESCE("SERAM7", '')) != ''
        ORDER BY "IDTAM7" DESC, "DNOAM7" DESC
    """)).fetchall():
        key = (s(r[0]), s(r[1]))
        if key not in am7_white:
            rno_w = s(r[4]).zfill(4) if s(r[4]).isdigit() else s(r[4])
            reg_white = "-".join(p for p in (s(r[3]), rno_w) if p)
            am7_white[key] = (i(r[2]), reg_white)

    # Movements <= as_ymd ordered chronologically
    rm2_by_plate: Dict[Tuple[str, str, str, str, int], List[Tuple[int, str, int, str, str]]] = defaultdict(list)
    for r in db.execute(text("""
        SELECT TRIM(COALESCE("CMPRM2", '')), TRIM(COALESCE("BRNRM2", '')),
               TRIM(COALESCE("PRVRM2", '')), TRIM(COALESCE("REGRM2", '')), "RGNRM2",
               "IDTRM2", TRIM(COALESCE("DCDRM2", '')), "DNORM2",
               TRIM(COALESCE("RORRM2", '')), TRIM(COALESCE("CNORM2", ''))
        FROM iszdta."BIKRM2"
        WHERE COALESCE(TRIM("STSRM2"), '') != 'I'
          AND "IDTRM2" <= :as_ymd
        ORDER BY "IDTRM2" ASC, "DCDRM2" ASC, "DNORM2" ASC, "SEQRM2" ASC
    """), {"as_ymd": as_ymd}).fetchall():
        rm2_by_plate[(s(r[0]), s(r[1]), s(r[2]), s(r[3]), i(r[4]))].append(
            (i(r[5]), s(r[6]), i(r[7]), s(r[8]), s(r[9]))
        )

    conds = ['COALESCE(TRIM("STSRM1"), \'\') != \'I\'']
    params: Dict[str, Any] = {}
    if company_code and company_code not in ("ALL", ""):
        conds.append('TRIM("CMPRM1") = :cmp')
        params["cmp"] = s(company_code)
    if branch_code and branch_code not in ("ALL", ""):
        conds.append('TRIM("BRNRM1") = :brn')
        params["brn"] = s(branch_code)

    rm1_rows = db.execute(text(f"""
        SELECT TRIM(COALESCE("CMPRM1", '')), TRIM(COALESCE("BRNRM1", '')),
               TRIM(COALESCE("DEPRM1", '')), TRIM(COALESCE("REGRM1", '')), "RGNRM1",
               TRIM(COALESCE("PRVRM1", ''))
        FROM iszdta."BIKRM1"
        WHERE {" AND ".join(conds)}
        ORDER BY TRIM("CMPRM1") ASC, TRIM("BRNRM1") ASC, TRIM("REGRM1") ASC, "RGNRM1" ASC
    """), params).fetchall()

    q = (search or "").strip()
    items: List[Dict[str, Any]] = []
    for r in rm1_rows:
        cmpc, brnc, dep1, reg, rgn, prv = s(r[0]), s(r[1]), s(r[2]), s(r[3]), i(r[4]), s(r[5])
        moves = rm2_by_plate.get((cmpc, brnc, prv, reg, rgn), [])
        avl = "1"
        last_no = 0
        last_dt = 0
        ror_str = ""
        cno = ""
        for idt2, dcd2, dno2, ror2, cno2 in moves:
            if dcd2 == "171":
                avl = "2"
                last_no = dno2
                last_dt = idt2
            else:
                avl = "1"
            ror_str = ror2
            cno = cno2

        bn_info = bn_map.get(f"{cmpc}{brnc}", {})
        ac_info = ac_map.get(prv, {})
        b_th, b_en = bn_info.get("tnm", ""), bn_info.get("enm", "")
        p_th, p_en = ac_info.get("tnm", ""), ac_info.get("enm", "")
        bname = (b_en or b_th) if use_en else (b_th or b_en)
        pname = (p_en or p_th) if use_en else (p_th or p_en)
        bname_en = b_en or b_th
        pname_en = p_en or p_th

        # RPR313.src:285-291 always shows BIKRM1.DEPRM1 (master dept), while RPR310 shows DEPOM5 when used
        eng, ser, col, dep_used, co_no_str, co_date_str = "", "", "", (dep1 if (opt == "3" and not show_addr) else ""), "", ""
        cust_code, cust_name, id_card, addr, tel = "", "", "", "", ""
        smn_name, clr_adv_no, reg_white = "", "", ""

        if avl == "2":
            ror_num = int(ror_str) if ror_str.isdigit() else 0
            om5 = by_cno_ord.get((cmpc, brnc, cno, ror_num))
            if om5:
                eng = om5["sty"]
                ser = om5["ser"]
                col = om5["col"]
                if not (opt == "3" and not show_addr):
                    dep_used = om5["dep"] or dep1
                co_no_str = fmt_doc(om5["ord"])
                co_date_str = yymmdd_to_ddmmyy(om5["odt"])
                smn_code = om5["smn"]
                if smn_code > 0:
                    smn_name = salesman_map.get(f"{cmpc}:{smn_code}") or salesman_map.get(f":{smn_code}") or ""
                if ser and (brnc, ser) in am7_white:
                    w_dno, w_reg = am7_white[(brnc, ser)]
                    clr_adv_no = fmt_doc(w_dno)
                    reg_white = w_reg
            cust = resolve_cust(cno, brnc)
            cust_code = cno
            cust_name = cust["name"] or cno
            id_card = cust["id_card"]
            addr = cust["address"]
            tel = cust["phone"]

        plate_full = _fmt_plate(reg, rgn)
        sts_lbl_th = "พร้อมใช้งาน" if avl == "1" else "กำลังใช้งาน"
        sts_lbl_en = "ON HAND" if avl == "1" else "USED"
        sts_lbl = sts_lbl_en if use_en else sts_lbl_th
        row_obj = {
            "group_key": f"{cmpc}-{brnc}-{avl}",
            "company_code": cmpc,
            "branch_code": brnc,
            "branch_name": bname or brnc,
            "branch_name_en": bname_en or brnc,
            "status_code": avl,
            "status_label": sts_lbl,
            "status_label_en": sts_lbl_en,
            "plate_prefix": reg,
            "plate_no": f"{rgn:04d}" if rgn > 0 else "",
            "plate_no_num": rgn,
            "plate_no_full": plate_full,
            "province_code": prv,
            "province_name": pname or prv,
            "province_name_en": pname_en or prv,
            "last_use_no": fmt_doc(last_no),
            "last_use_date": yymmdd_to_ddmmyy(last_dt),
            "_last_dt_num": last_dt,
            "department": dep_used,
            "engine_no": eng,
            "chassis_no": ser,
            "color_code": col,
            "co_no": co_no_str,
            "co_date": co_date_str,
            "customer_code": cust_code,
            "customer_name": cust_name,
            "id_card": id_card,
            "address": addr if show_addr else "",
            "telephone": tel if show_addr else "",
            "salesman_name": smn_name,
            "clear_adv_no": clr_adv_no,
            "reg_white_no": reg_white,
        }
        if _match_search(
            row_obj,
            q,
            ("plate_no_full", "province_name", "customer_code", "customer_name", "salesman_name", "engine_no", "chassis_no", "last_use_no"),
        ):
            items.append(row_obj)

    if show_addr or opt == "1":
        items.sort(key=lambda x: (x["company_code"], x["branch_code"], x["status_code"], x["plate_prefix"], x["plate_no_num"], x["province_code"]))
    elif opt == "2":
        items.sort(key=lambda x: (x["company_code"], x["branch_code"], x["status_code"], x["salesman_name"] == "", x["salesman_name"], x["_last_dt_num"], x["plate_prefix"], x["plate_no_num"]))
    else:
        items.sort(key=lambda x: (x["company_code"], x["branch_code"], x["status_code"], x["_last_dt_num"], x["last_use_no"], x["plate_prefix"], x["plate_no_num"]))

    for it in items:
        it.pop("_last_dt_num", None)
    _finalize_groups(items)

    return {
        "items": items,
        "total": len(items),
        "summary": {
            "total_records": len(items),
            "on_hand_count": sum(1 for it in items if it["status_code"] == "1"),
            "used_count": sum(1 for it in items if it["status_code"] == "2"),
            "total_branches": len({(it["company_code"], it["branch_code"]) for it in items}),
        },
    }


def _norm_plate_bound(raw: Optional[str], is_upper: bool = False) -> Optional[Tuple[str, int]]:
    if not raw or not raw.strip():
        return None
    t = raw.strip().replace(" ", "-")
    if "-" in t:
        pfx, num_s = t.split("-", 1)
        num = int(num_s) if num_s.strip().isdigit() else (9999 if is_upper else 0)
        return pfx.strip(), num
    digits = "".join(c for c in t if c.isdigit())
    chars = "".join(c for c in t if not c.isdigit()).strip()
    return chars, (int(digits) if digits else (9999 if is_upper else 0))


def get_rpr320_report(
    db: Session,
    company_code: Optional[str] = "ALL",
    branch_code: Optional[str] = "ALL",
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    plate_from: Optional[str] = None,
    plate_to: Optional[str] = None,
    show_address: Optional[str] = "N",
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """
    RPR320C: รายงานประวัติการใช้งาน ทะเบียนป้ายแดง (BIKRT7 DCD='171' + BIKRM2 DCD='424').
    """
    f_ymd = _require_ymd(date_from, "วันที่เริ่มต้น")
    t_ymd = _require_ymd(date_to, "วันที่สิ้นสุด")
    p_from = _norm_plate_bound(plate_from, is_upper=False)
    p_to = _norm_plate_bound(plate_to, is_upper=True)
    show_addr = s(show_address).upper() == "Y"

    bn_map = load_bikcde_map(db, "BN")
    ac_map = load_bikcde_map(db, "AC")
    by_ord, _, _ = _load_bikom5_cache(db)
    resolve_cust = load_customer_cache(db)
    salesman_map = _load_salesman_no_prefix(db, company_code)

    # Preload BIKRM2 DCD='424' return records — keep LAST matching record per AS/400 RPR320.src:312-322
    ret_map: Dict[Tuple[str, str, str, str, int, int], Tuple[int, int]] = {}
    for r2 in db.execute(text("""
        SELECT TRIM(COALESCE("CMPRM2", '')), TRIM(COALESCE("BRNRM2", '')),
               TRIM(COALESCE("PRVRM2", '')), TRIM(COALESCE("REGRM2", '')), "RGNRM2",
               TRIM(COALESCE("RORRM2", '')), "IDTRM2", "DNORM2"
        FROM iszdta."BIKRM2"
        WHERE COALESCE(TRIM("STSRM2"), '') != 'I'
          AND TRIM(COALESCE("DCDRM2", '')) = '424'
        ORDER BY "IDTRM2" ASC, "DNORM2" ASC
    """)).fetchall():
        idt2 = i(r2[6])
        if t_ymd and idt2 > t_ymd:
            continue
        ror2 = int(s(r2[5])) if s(r2[5]).isdigit() else 0
        key = (s(r2[0]), s(r2[1]), s(r2[2]), s(r2[3]), i(r2[4]), ror2)
        ret_map[key] = (idt2, i(r2[7]))

    conds = ['COALESCE(TRIM("STSRT7"), \'\') != \'I\'', 'TRIM(COALESCE("DCDRT7", \'\')) = \'171\'']
    params: Dict[str, Any] = {}
    if company_code and company_code not in ("ALL", ""):
        conds.append('TRIM("CMPRT7") = :cmp')
        params["cmp"] = s(company_code)
    if branch_code and branch_code not in ("ALL", ""):
        conds.append('TRIM("BRNRT7") = :brn')
        params["brn"] = s(branch_code)
    if f_ymd:
        conds.append('"IDTRT7" >= :f_ymd')
        params["f_ymd"] = f_ymd
    if t_ymd:
        conds.append('"IDTRT7" <= :t_ymd')
        params["t_ymd"] = t_ymd

    rows = db.execute(text(f"""
        SELECT "YARRT7", TRIM(COALESCE("CMPRT7", '')), TRIM(COALESCE("BRNRT7", '')),
               TRIM(COALESCE("REGRT7", '')), "RGNRT7", TRIM(COALESCE("PRVRT7", '')),
               "IDTRT7", "DNORT7", "RORRT7", TRIM(COALESCE("CNORT7", '')),
               COALESCE("AMTRT7", 0)
        FROM iszdta."BIKRT7"
        WHERE {" AND ".join(conds)}
        ORDER BY TRIM("CMPRT7") ASC, TRIM("BRNRT7") ASC,
                 TRIM("REGRT7") ASC, "RGNRT7" ASC, TRIM("PRVRT7") ASC,
                 "IDTRT7" ASC, "DNORT7" ASC
    """), params).fetchall()

    q = (search or "").strip()
    today_ymd = gregorian_ymd_today()
    eff_end_ymd = min(t_ymd, today_ymd) if t_ymd else today_ymd
    last_ret_by_plate: Dict[Tuple[str, str, str, str, int], int] = {}
    items: List[Dict[str, Any]] = []
    tot_amt = 0.0
    for r in rows:
        yar, cmpc, brnc, reg, rgn, prv = i(r[0]), s(r[1]), s(r[2]), s(r[3]), i(r[4]), s(r[5])
        idt7, dno7, ror7, cno7, amt7 = i(r[6]), i(r[7]), i(r[8]), s(r[9]), f(r[10])

        if p_from and (reg, rgn) < p_from:
            continue
        if p_to and (reg, rgn) > p_to:
            continue

        om5 = _find_om5(by_ord, idt7, cmpc, brnc, "102", ror7)
        cust = resolve_cust(cno7, brnc)
        smn_code = om5["smn"] if om5 else 0
        smn_name = (salesman_map.get(f"{cmpc}:{smn_code}") or salesman_map.get(f":{smn_code}") or "") if smn_code > 0 else ""

        plate_key = (cmpc, brnc, prv, reg, rgn)
        ret = ret_map.get((cmpc, brnc, prv, reg, rgn, ror7))
        if ret:
            ref_ymd, ref_dno = ret
            last_ret_by_plate[plate_key] = max(last_ret_by_plate.get(plate_key, 0), ref_ymd)
            p_status = "ON HAND"
            p_status_label = "คืนป้ายแล้ว"
            days_used = _days_between_ymd(idt7, ref_ymd)
        else:
            ref_ymd, ref_dno = 0, 0
            # AS/400 RPR320.src:259-262: ERROR if unreturned row has prior INDT# > OUTDT#
            if last_ret_by_plate.get(plate_key, 0) > idt7:
                p_status = "ERROR"
                p_status_label = "ข้อมูลไม่สมบูรณ์"
            else:
                p_status = "ON USED"
                p_status_label = "กำลังใช้งาน"
            days_used = _days_between_ymd(idt7, eff_end_ymd)

        plate_full = _fmt_plate(reg, rgn)
        row_obj = {
            "group_key": f"{cmpc}-{brnc}-{reg}-{rgn:04d}-{prv}",
            "company_code": cmpc,
            "branch_code": brnc,
            "branch_name": bn_map.get(f"{cmpc}{brnc}", {}).get("tnm", brnc),
            "plate_prefix": reg,
            "plate_no": f"{rgn:04d}" if rgn > 0 else "",
            "plate_no_full": plate_full,
            "province_code": prv,
            "province_name": ac_map.get(prv, {}).get("tnm", prv),
            "doc_date": yymmdd_to_ddmmyy(idt7),
            "doc_no": fmt_doc(dno7),
            "co_no": fmt_doc(ror7),
            "co_date": yymmdd_to_ddmmyy(om5["odt"]) if om5 else "",
            "customer_code": cno7,
            "customer_name": cust["name"] or cno7,
            "address": cust["address"] if show_addr else "",
            "salesman_name": smn_name,
            "engine_no": om5["sty"] if om5 else "",
            "chassis_no": om5["ser"] if om5 else "",
            "refund_date": yymmdd_to_ddmmyy(ref_ymd),
            "refund_no": fmt_doc(ref_dno),
            "days_used": days_used,
            "amount": amt7,
            "plate_status": p_status,
            "plate_status_label": p_status_label,
        }
        if _match_search(
            row_obj,
            q,
            ("plate_no_full", "province_name", "doc_no", "co_no", "customer_code", "customer_name", "salesman_name", "engine_no", "chassis_no", "refund_no"),
        ):
            items.append(row_obj)
            tot_amt += amt7

    _finalize_groups(items)
    # Count unique plates' final status on last row in group (RPR320.src:246-254 includes ERROR in used_count & total_plates)
    last_rows = [it for it in items if it["is_last_in_group"]]
    on_hand_cnt = sum(1 for it in last_rows if it["plate_status"] == "ON HAND")
    error_cnt = sum(1 for it in last_rows if it["plate_status"] == "ERROR")
    used_cnt = sum(1 for it in last_rows if it["plate_status"] in ("ON USED", "ERROR"))
    return {
        "items": items,
        "total": len(items),
        "summary": {
            "total_records": len(items),
            "total_plates": len(last_rows),
            "on_hand_count": on_hand_cnt,
            "used_count": used_cnt,
            "error_count": error_cnt,
        },
    }


def get_rpr330_report(
    db: Session,
    company_code: Optional[str] = "ALL",
    branch_code: Optional[str] = "ALL",
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    as_of_date: Optional[str] = None,
    select_mode: Optional[str] = "1",
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """
    RPR330C: เงินมัดจำป้ายแดงที่ยังไม่คืนเงินทดรองจ่าย
    mode '1' = RPR330 (Outstanding by Pay Date)
    mode '2' = RPR331 (Statement by Advance No.)
    mode '3' = RPR332 (Statement Short Form by Advance No.)
    """
    f_ymd = _require_ymd(date_from, "วันที่เริ่มต้น")
    t_ymd = _require_ymd(date_to, "วันที่สิ้นสุด")
    as_ymd = ddmmyy_to_yymmdd(as_of_date) or max(t_ymd, gregorian_ymd_today())
    raw_mode = s(select_mode).upper()
    mode = "ALL" if raw_mode in ("", "ALL") else raw_mode

    if mode == "ALL":
        s1 = get_rpr330_report(db, company_code, branch_code, date_from, date_to, as_of_date, "1", search)
        s2 = get_rpr330_report(db, company_code, branch_code, date_from, date_to, as_of_date, "2", search)
        s3 = get_rpr330_report(db, company_code, branch_code, date_from, date_to, as_of_date, "3", search)
        return {
            "mode": "ALL",
            "sections": [
                {"mode": "1", "title": "1 — รายการคงค้าง", **s1},
                {"mode": "2", "title": "2 — รายการเคลื่อนไหว (แบบเต็ม)", **s2},
                {"mode": "3", "title": "3 — รายการเคลื่อนไหว (แบบย่อ)", **s3},
            ],
            "items": s1["items"],
            "total": s1["total"],
            "summary": s1["summary"],
        }

    bn_map = load_bikcde_map(db, "BN")
    ac_map = load_bikcde_map(db, "AC")
    prd_map = load_product_map(db)
    _, _, by_ser = _load_bikom5_cache(db)
    resolve_cust = load_customer_cache(db)

    # Preload Red Plate lookup from BIKRT7 (DCD='171', SEQ=1)
    rt7_plate: Dict[Tuple[str, str, int], Tuple[str, str]] = {}
    rt7_by_yar: Dict[Tuple[int, str, str, int], Tuple[str, str]] = {}
    for r7 in db.execute(text("""
        SELECT "YARRT7", TRIM(COALESCE("CMPRT7", '')), TRIM(COALESCE("BRNRT7", '')),
               "DNORT7", TRIM(COALESCE("REGRT7", '')), "RGNRT7", TRIM(COALESCE("PRVRT7", ''))
        FROM iszdta."BIKRT7"
        WHERE COALESCE(TRIM("STSRT7"), '') != 'I'
          AND TRIM(COALESCE("DCDRT7", '')) = '171'
          AND COALESCE("SEQRT7", 1) = 1
    """)).fetchall():
        plate = _fmt_plate(s(r7[4]), i(r7[5]))
        prv = s(r7[6])
        rt7_by_yar[(i(r7[0]), s(r7[1]), s(r7[2]), i(r7[3]))] = (plate, prv)
        if (s(r7[1]), s(r7[2]), i(r7[3])) not in rt7_plate:
            rt7_plate[(s(r7[1]), s(r7[2]), i(r7[3]))] = (plate, prv)

    conds = [
        'TRIM(COALESCE("TYPAM6", \'\')) = \'3\'',
        'COALESCE(TRIM("STSAM6"), \'\') != \'I\'',
    ]
    params: Dict[str, Any] = {}
    if company_code and company_code not in ("ALL", ""):
        conds.append('TRIM("CMPAM6") = :cmp')
        params["cmp"] = s(company_code)
    if branch_code and branch_code not in ("ALL", ""):
        conds.append('TRIM("BRNAM6") = :brn')
        params["brn"] = s(branch_code)
    if f_ymd:
        conds.append('"IDTAM6" >= :f_ymd')
        params["f_ymd"] = f_ymd
    if t_ymd:
        conds.append('"IDTAM6" <= :t_ymd')
        params["t_ymd"] = t_ymd

    order_sql = (
        '"YARAM6" ASC, TRIM("CMPAM6") ASC, TRIM("BRNAM6") ASC, "IDTAM6" ASC, "DNOAM6" ASC, "SEQAM6" ASC'
        if mode == "1"
        else '"YARAM6" ASC, TRIM("CMPAM6") ASC, TRIM("BRNAM6") ASC, TRIM("DCDAM6") ASC, "DNOAM6" ASC, "SEQAM6" ASC'
    )
    am6_rows = db.execute(text(f"""
        SELECT "YARAM6", TRIM(COALESCE("CMPAM6", '')), TRIM(COALESCE("BRNAM6", '')),
               TRIM(COALESCE("DCDAM6", '423')), "DNOAM6", "SEQAM6", "IDTAM6",
               "RDNAM6", "RDTAM6", TRIM(COALESCE("CNOAM6", '')),
               TRIM(COALESCE("SERAM6", '')), TRIM(COALESCE("STYAM6", '')),
               COALESCE("ARSAM6", 0), COALESCE("ARGAM6", 0), COALESCE("AOTAM6", 0),
               COALESCE("ORDAM6", 0)
        FROM iszdta."BIKAM6"
        WHERE {" AND ".join(conds)}
        ORDER BY {order_sql}
    """), params).fetchall()

    am7_by_ser: set = set()
    am7_by_doc: Dict[Tuple[str, str, int, int], List[Dict[str, Any]]] = defaultdict(list)
    for r7 in db.execute(text("""
        SELECT TRIM(COALESCE("CMPAM7", '')), TRIM(COALESCE("BRNAM7", '')),
               "RDNAM7", "RDTAM7", TRIM(COALESCE("SERAM7", '')), "DNOAM7", "IDTAM7",
               COALESCE("ARGAM7", 0), COALESCE("AOTAM7", 0),
               TRIM(COALESCE("CNOAM7", '')), TRIM(COALESCE("STYAM7", '')),
               TRIM(COALESCE("RCNAM7", '')), TRIM(COALESCE("RNOAM7", '')), TRIM(COALESCE("PRVAM7", ''))
        FROM iszdta."BIKAM7"
        WHERE COALESCE(TRIM("STSAM7"), '') != 'I'
          AND TRIM(COALESCE("RCDAM7", '')) = '423'
          AND "IDTAM7" <= :as_ymd
        ORDER BY "IDTAM7" ASC, "DNOAM7" ASC, "SEQAM7" ASC
    """), {"as_ymd": as_ymd}).fetchall():
        c7, b7, rdn7, rdt7, ser7, dno7, idt7 = s(r7[0]), s(r7[1]), i(r7[2]), i(r7[3]), s(r7[4]), i(r7[5]), i(r7[6])
        amt7 = f(r7[7]) + f(r7[8])
        rno7_s = s(r7[12]).zfill(4) if s(r7[12]).isdigit() else s(r7[12])
        plate7 = f"{s(r7[11])}-{rno7_s}" if s(r7[11]) else rno7_s
        am7_by_ser.add((c7, b7, rdn7, rdt7, ser7))
        am7_by_doc[(c7, b7, rdn7, rdt7)].append({
            "dno": dno7, "idt": idt7, "amt": amt7, "cno": s(r7[9]),
            "ser": ser7, "sty": s(r7[10]), "plate": plate7, "prv": s(r7[13]),
        })

    q = (search or "").strip()
    items: List[Dict[str, Any]] = []

    if mode in ("2", "3"):
        grouped: Dict[Tuple[int, str, str, str, int, int], List[Any]] = defaultdict(list)
        for r in am6_rows:
            grouped[(i(r[0]), s(r[1]), s(r[2]), s(r[3]), i(r[4]), i(r[6]))].append(r)

        tot_adv_u, tot_pay_u = 0, 0
        tot_dr, tot_cr = 0.0, 0.0
        for (yar, cmpc, brnc, dcd6, dno6, idt6), grp in grouped.items():
            adv_units = len(grp)
            adv_amt = sum((f(x[13]) + f(x[14])) or f(x[12]) for x in grp)
            bname = bn_map.get(f"{cmpc}{brnc}", {}).get("tnm", brnc)
            gkey = f"{yar}-{cmpc}-{brnc}-{dno6}"

            # Representative details for ADV row (handle multi-car advances cleanly)
            first_r = grp[0]
            rdn_first = i(first_r[7])
            rdt_first = i(first_r[8])
            cno_first = s(first_r[9])
            ser_first = s(first_r[10])
            sty_first = s(first_r[11])
            cust_first = resolve_cust(cno_first, brnc)
            rdt_y = i(str(rdt_first).zfill(6)[:2]) if rdt_first > 0 else yar
            plate_list: List[str] = []
            prv_f = ""
            for gx in grp:
                g_rdn, g_rdt = i(gx[7]), i(gx[8])
                g_y = i(str(g_rdt).zfill(6)[:2]) if g_rdt > 0 else yar
                gp, gpv = rt7_by_yar.get((g_y, cmpc, brnc, g_rdn)) or rt7_plate.get((cmpc, brnc, g_rdn)) or ("", "")
                if gp and gp not in plate_list:
                    plate_list.append(gp)
                if not prv_f and gpv:
                    prv_f = gpv
            plate_f = ", ".join(plate_list)

            pays_raw = am7_by_doc.get((cmpc, brnc, dno6, idt6), [])
            pay_by_dno: Dict[int, Dict[str, Any]] = {}
            for p in pays_raw:
                entry = pay_by_dno.setdefault(p["dno"], {
                    "idt": p["idt"], "units": 0, "cr": 0.0,
                    "plate": p["plate"], "prv": p["prv"], "cno": p["cno"], "ser": p["ser"], "sty": p["sty"],
                })
                entry["units"] += 1
                entry["cr"] += p["amt"]

            pay_sum_u = sum(v["units"] for v in pay_by_dno.values())
            pay_sum_c = sum(v["cr"] for v in pay_by_dno.values())
            bal_u = adv_units - pay_sum_u
            bal_c = round(adv_amt - pay_sum_c, 2)

            rec_no_str = f"{rdt_y:02d}/{fmt_doc(rdn_first)}" if rdn_first > 0 else ""
            # AS/400 RPR331/RPR332: ADV row leaves right-side vehicle/customer/plate blank
            grp_rows: List[Dict[str, Any]] = [{
                "group_key": gkey,
                "company_code": cmpc,
                "branch_code": brnc,
                "branch_name": bname,
                "row_kind": "ADV",
                "doc_code": "ADV",
                "doc_no": f"423-{fmt_doc(dno6)}",
                "doc_date": yymmdd_to_ddmmyy(idt6),
                "units": adv_units,
                "debit_amt": round(adv_amt, 2),
                "credit_amt": 0.0,
                "bal_units": None,
                "bal_amt": None,
                "plate_no": "",
                "province_code": "",
                "province_name": "",
                "receipt_no": "",
                "customer_code": "",
                "customer_name": "",
                "chassis_no": "",
                "engine_no": "",
            }]
            if not pay_by_dno:
                grp_rows.append({
                    "group_key": gkey,
                    "company_code": cmpc,
                    "branch_code": brnc,
                    "branch_name": bname,
                    "row_kind": "BAL",
                    "doc_code": "",
                    "doc_no": "",
                    "doc_date": "",
                    "units": None,
                    "debit_amt": 0.0,
                    "credit_amt": 0.0,
                    "bal_units": bal_u,
                    "bal_amt": bal_c,
                    "plate_no": "",
                    "province_code": "",
                    "province_name": "",
                    "receipt_no": rec_no_str,
                    "customer_code": cno_first,
                    "customer_name": cust_first["name"] or cno_first,
                    "chassis_no": ser_first,
                    "engine_no": sty_first,
                })
            sorted_pays = sorted(pay_by_dno.items(), key=lambda kv: (kv[1]["idt"], kv[0]))
            for pidx, (pdno, pinfo) in enumerate(sorted_pays):
                is_last = pidx == len(sorted_pays) - 1
                # AS/400 RPR331.src:291-319: pull customer/chassis/engine from BIKAM6, plate/province from BIKAM7
                grp_rows.append({
                    "group_key": gkey,
                    "company_code": cmpc,
                    "branch_code": brnc,
                    "branch_name": bname,
                    "row_kind": "PAY",
                    "doc_code": "PAY",
                    "doc_no": f"424-{fmt_doc(pdno)}",
                    "doc_date": yymmdd_to_ddmmyy(pinfo["idt"]),
                    "units": pinfo["units"],
                    "debit_amt": 0.0,
                    "credit_amt": round(pinfo["cr"], 2),
                    "bal_units": bal_u if is_last else None,
                    "bal_amt": bal_c if is_last else None,
                    "plate_no": pinfo["plate"],
                    "province_code": pinfo["prv"],
                    "province_name": ac_map.get(pinfo["prv"], {}).get("tnm", ""),
                    "receipt_no": rec_no_str,
                    "customer_code": cno_first,
                    "customer_name": cust_first["name"] or cno_first,
                    "chassis_no": ser_first,
                    "engine_no": sty_first,
                })

            if not q or any(_match_search(rw, q, ("doc_no", "branch_name", "plate_no", "customer_name", "chassis_no", "engine_no", "receipt_no")) for rw in grp_rows):
                items.extend(grp_rows)
                tot_adv_u += adv_units
                tot_pay_u += pay_sum_u
                tot_dr += adv_amt
                tot_cr += pay_sum_c

        _finalize_groups(items)
        bal_units_total = tot_adv_u - tot_pay_u
        bal_amt_total = round(tot_dr - tot_cr, 2)
        summary_out: Dict[str, Any] = {
            "total_records": len(items),
            "total_advance_amt": round(tot_dr, 2),
            "total_debit": round(tot_dr, 2),
            "total_credit": round(tot_cr, 2),
            "total_balance": bal_amt_total,
            "total_units_balance": bal_units_total,
            "balance_units": bal_units_total,
            "balance_amt": bal_amt_total,
        }
        if mode == "3":
            # RPR332.src:435-439: totals accumulate total advance units & amount
            summary_out["total_adv_units"] = tot_adv_u
            summary_out["total_adv_amt"] = round(tot_dr, 2)
        return {
            "items": items,
            "total": len(items),
            "summary": summary_out,
        }

    # Mode '1': RPR330 Outstanding Advances
    for r in am6_rows:
        yar, cmpc, brnc, _, dno6, seq6, idt6 = i(r[0]), s(r[1]), s(r[2]), s(r[3]), i(r[4]), i(r[5]), i(r[6])
        rdn6, rdt6, cno6, ser6, sty6 = i(r[7]), i(r[8]), s(r[9]), s(r[10]), s(r[11])
        ord6 = i(r[15])
        if (cmpc, brnc, dno6, idt6, ser6) in am7_by_ser:
            continue
        om5 = by_ser.get((cmpc, brnc, ser6)) if ser6 else None
        prd_code = om5["prd"] if om5 else ""
        cust = resolve_cust(cno6, brnc)
        rdt_y = i(str(rdt6).zfill(6)[:2]) if rdt6 > 0 else yar
        plate_no, prv_cd = rt7_by_yar.get((rdt_y, cmpc, brnc, rdn6)) or rt7_plate.get((cmpc, brnc, rdn6)) or ("", "")
        adv_amt = f(r[12]) or (f(r[13]) + f(r[14]))
        bname = bn_map.get(f"{cmpc}{brnc}", {}).get("tnm", brnc)
        # C-4: co_no comes from BIKOM5.ORDOM5 (fallback BIKAM6.ORDAM6), NEVER RDNAM6 (120 receipt no.)
        co_no_val = om5["ord"] if (om5 and om5["ord"] > 0) else ord6
        row_obj = {
            "group_key": f"{yar}-{cmpc}-{brnc}-{idt6}-{dno6}",
            "company_code": cmpc,
            "branch_code": brnc,
            "branch_name": bname,
            "doc_date": yymmdd_to_ddmmyy(idt6),
            "doc_no": fmt_doc(dno6),
            "seq_no": seq6,
            "co_no": fmt_doc(co_no_val),
            "tax_inv_no": fmt_doc(om5["apn"]) if om5 and om5["apn"] > 0 else "",
            "tax_inv_date": yymmdd_to_ddmmyy(om5["apd"]) if om5 else "",
            "product_name": prd_map.get(prd_code, prd_code),
            "engine_no": sty6 or (om5["sty"] if om5 else ""),
            "chassis_no": ser6,
            "customer_code": cno6,
            "customer_name": cust["name"] or cno6,
            "plate_no": plate_no,
            "province_code": prv_cd,
            "province_name": ac_map.get(prv_cd, {}).get("tnm", prv_cd),
            "advance_amt": round(adv_amt, 2),
        }
        if _match_search(row_obj, q, ("doc_no", "co_no", "chassis_no", "engine_no", "customer_code", "customer_name", "plate_no", "product_name")):
            items.append(row_obj)

    grp_sums: Dict[str, float] = defaultdict(float)
    for it in items:
        grp_sums[it["group_key"]] += it["advance_amt"]
    _finalize_groups(items)
    for it in items:
        it["group_net_total"] = round(grp_sums[it["group_key"]], 2) if it["is_last_in_group"] else None

    tot_adv = round(sum(it["advance_amt"] for it in items), 2)
    return {
        "items": items,
        "total": len(items),
        "summary": {
            "total_records": len(items),
            "total_advance_amt": tot_adv,
            "total_debit": tot_adv,
            "total_credit": 0.0,
            "total_balance": tot_adv,
            "total_units_balance": len(items),
        },
    }
