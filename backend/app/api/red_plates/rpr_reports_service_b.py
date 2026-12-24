"""
Reports Service Part B (RPR340, RPR350, RPR370) for Red Plates Management (System 11).
"""
from collections import defaultdict
from typing import Any, Dict, List, Optional, Tuple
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
    load_salesman_map,
    s,
    yymmdd_to_ddmmyy,
)
from app.api.red_plates.rpr_reports_service import (
    _finalize_groups,
    _find_om5,
    _fmt_plate,
    _load_bikom5_cache,
    _match_search,
    _require_ymd,
)


def _find_om5_strict(
    by_ord: Dict[Tuple[int, str, str, str, int], Dict[str, Any]],
    yar: int,
    cmp_code: str,
    brn: str,
    dcd: str,
    ord_no: int,
) -> Optional[Dict[str, Any]]:
    """Strict AS/400 SRNOM5 key: (YAR or YAR-1, CMP, BRN, '102', ORDYM4, 0)."""
    if ord_no <= 0:
        return None
    for y in (yar, yar - 1):
        hit = by_ord.get((y, cmp_code, brn, dcd, ord_no))
        if hit:
            return hit
    return None


def _load_rt7_plate_maps(db: Session) -> Tuple[
    Dict[Tuple[int, str, str, int], Tuple[str, str]],
    Dict[Tuple[str, str, int], Tuple[str, str]],
]:
    by_yar: Dict[Tuple[int, str, str, int], Tuple[str, str]] = {}
    by_doc: Dict[Tuple[str, str, int], Tuple[str, str]] = {}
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
        by_yar[(i(r7[0]), s(r7[1]), s(r7[2]), i(r7[3]))] = (plate, prv)
        if (s(r7[1]), s(r7[2]), i(r7[3])) not in by_doc:
            by_doc[(s(r7[1]), s(r7[2]), i(r7[3]))] = (plate, prv)
    return by_yar, by_doc


def get_rpr340_report(
    db: Session,
    company_code: Optional[str] = "ALL",
    branch_code: Optional[str] = "ALL",
    as_of_date: Optional[str] = None,
    status_filter: Optional[str] = "ALL",
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """
    RPR340C: รายงานสถานะใบรับเงินมัดจำป้ายแดง ณ วันที่
    Pass 1 ('1'): รอเบิกเงินทดรอง (BIKYM4 120 without BIKAM6 <= as_ymd)
    Pass 2 ('2'): รอเคลียร์เงินทดรอง (BIKOM5 APPOM5='Y' <= as_ymd & BIKAM6 <= as_ymd without BIKAM7 <= as_ymd)
    """
    as_ymd = _require_ymd(as_of_date, "ณ วันที่")
    sts_flt = s(status_filter) or "ALL"

    bn_map = load_bikcde_map(db, "BN")
    ac_map = load_bikcde_map(db, "AC")
    prd_map = load_product_map(db)
    by_ord, _, by_ser = _load_bikom5_cache(db)
    resolve_cust = load_customer_cache(db)
    rt7_by_yar, rt7_by_doc = _load_rt7_plate_maps(db)

    # Active branches from BIKCDE('1','BN') + distinct BRNYM4 in BIKYM4 (not empty PAYCDE)
    branch_pairs: set = set()
    for fc in bn_map.keys():
        if len(fc) >= 4:
            branch_pairs.add((fc[:2], fc[2:4]))
    for r in db.execute(text("""
        SELECT DISTINCT TRIM(COALESCE("CMPYM4", '')), TRIM(COALESCE("BRNYM4", ''))
        FROM iszdta."BIKYM4"
        WHERE TRIM(COALESCE("DCDYM4", '')) = '120'
    """)).fetchall():
        if s(r[0]) and s(r[1]):
            branch_pairs.add((s(r[0]), s(r[1])))

    if company_code and company_code not in ("ALL", ""):
        branch_pairs = {p for p in branch_pairs if p[0] == s(company_code)}
    if branch_code and branch_code not in ("ALL", ""):
        branch_pairs = {p for p in branch_pairs if p[1] == s(branch_code)}

    # Preload BIKAM6 (TYPAM6='3', <= as_ymd) & BIKAM7 (TYPAM7='3', <= as_ymd)
    am6_by_ref: Dict[Tuple[str, str, int, int], List[Dict[str, Any]]] = defaultdict(list)
    for r6 in db.execute(text("""
        SELECT TRIM(COALESCE("CMPAM6", '')), TRIM(COALESCE("BRNAM6", '')),
               TRIM(COALESCE("RCDAM6", '')), "RDNAM6", "RDTAM6",
               "DNOAM6", "IDTAM6", TRIM(COALESCE("SERAM6", ''))
        FROM iszdta."BIKAM6"
        WHERE COALESCE(TRIM("STSAM6"), '') != 'I'
          AND TRIM(COALESCE("TYPAM6", '')) = '3'
          AND TRIM(COALESCE("RCDAM6", '')) = '120'
          AND "IDTAM6" <= :as_ymd
    """), {"as_ymd": as_ymd}).fetchall():
        am6_by_ref[(s(r6[0]), s(r6[1]), i(r6[3]), i(r6[4]))].append({
            "dno": i(r6[5]), "idt": i(r6[6]), "ser": s(r6[7]),
        })

    am7_cleared: set = set()
    for r7 in db.execute(text("""
        SELECT TRIM(COALESCE("CMPAM7", '')), TRIM(COALESCE("BRNAM7", '')),
               "RDNAM7", "RDTAM7", TRIM(COALESCE("SERAM7", ''))
        FROM iszdta."BIKAM7"
        WHERE COALESCE(TRIM("STSAM7"), '') != 'I'
          AND TRIM(COALESCE("TYPAM7", '')) = '3'
          AND TRIM(COALESCE("RCDAM7", '')) = '423'
          AND "IDTAM7" <= :as_ymd
    """), {"as_ymd": as_ymd}).fetchall():
        am7_cleared.add((s(r7[0]), s(r7[1]), i(r7[2]), i(r7[3]), s(r7[4])))

    ym4_rows = db.execute(text("""
        SELECT "YARYM4", TRIM(COALESCE("CMPYM4", '')), TRIM(COALESCE("BRNYM4", '')),
               "DNOYM4", "SEQYM4", "IDTYM4", TRIM(COALESCE("CNOYM4", '')),
               "ORDYM4", TRIM(COALESCE("SERYM4", '')), COALESCE("AMTYM4", 0)
        FROM iszdta."BIKYM4"
        WHERE COALESCE(TRIM("STSYM4"), '') != 'I'
          AND TRIM(COALESCE("PRTYM4", '')) != '*'
          AND TRIM(COALESCE("DCDYM4", '')) = '120'
          AND "IDTYM4" <= :as_ymd
        ORDER BY "YARYM4" ASC, TRIM("CMPYM4") ASC, TRIM("BRNYM4") ASC, "DNOYM4" ASC, "SEQYM4" ASC
    """), {"as_ymd": as_ymd}).fetchall()

    q = (search or "").strip()
    by_brn_p1: Dict[Tuple[str, str], List[Dict[str, Any]]] = defaultdict(list)
    by_brn_p2: Dict[Tuple[str, str], List[Dict[str, Any]]] = defaultdict(list)

    for r in ym4_rows:
        yar, cmpc, brnc, dno4, seq4, idt4 = i(r[0]), s(r[1]), s(r[2]), i(r[3]), i(r[4]), i(r[5])
        cno4, ord4, ser4, amt4 = s(r[6]), i(r[7]), s(r[8]), f(r[9])
        if (cmpc, brnc) not in branch_pairs:
            continue

        om5 = _find_om5_strict(by_ord, yar, cmpc, brnc, "102", ord4)
        prd_code = om5["prd"] if om5 else ""
        cust = resolve_cust(cno4, brnc)
        plate_no, prv_cd = rt7_by_yar.get((yar, cmpc, brnc, dno4)) or rt7_by_doc.get((cmpc, brnc, dno4)) or ("", "")
        bname = bn_map.get(f"{cmpc}{brnc}", {}).get("tnm", brnc)
        advs = am6_by_ref.get((cmpc, brnc, dno4, idt4), [])

        base_row = {
            "company_code": cmpc,
            "branch_code": brnc,
            "branch_name": bname,
            "receipt_no": fmt_doc(dno4),
            "receipt_date": yymmdd_to_ddmmyy(idt4),
            "seq_no": seq4,
            "co_no": fmt_doc(ord4),
            "co_date": yymmdd_to_ddmmyy(om5["odt"]) if om5 else "",
            "product_name": prd_map.get(prd_code, prd_code),
            "engine_no": om5["sty"] if om5 else "",
            "chassis_no": ser4 or (om5["ser"] if om5 else ""),
            "customer_code": cno4,
            "customer_name": cust["name"] or cno4,
            "plate_no": plate_no,
            "province_code": prv_cd,
            "province_name": ac_map.get(prv_cd, {}).get("tnm", prv_cd),
            "amount": round(amt4, 2),
        }
        if not _match_search(base_row, q, ("receipt_no", "co_no", "chassis_no", "engine_no", "customer_code", "customer_name", "plate_no", "product_name")):
            continue

        if not advs and sts_flt in ("ALL", "1"):
            by_brn_p1[(cmpc, brnc)].append({
                **base_row,
                "status_code": "1",
                "status_label": "รอเบิกเงินทดรอง",
                "group_key": f"{cmpc}-{brnc}-1",
            })
        elif advs and sts_flt in ("ALL", "2"):
            if om5 and om5["app"] == "Y" and om5["apd"] <= as_ymd:
                has_unclear = any((cmpc, brnc, a["dno"], a["idt"], a["ser"] or base_row["chassis_no"]) not in am7_cleared for a in advs)
                if has_unclear:
                    by_brn_p2[(cmpc, brnc)].append({
                        **base_row,
                        "status_code": "2",
                        "status_label": "รอเคลียร์เงินทดรอง",
                        "group_key": f"{cmpc}-{brnc}-2",
                    })

    # C-7: Order per-branch Status 1 -> Status 2 per AS/400 RPR340.src:204-215
    items: List[Dict[str, Any]] = []
    pass1_rows: List[Dict[str, Any]] = []
    pass2_rows: List[Dict[str, Any]] = []
    for bk in sorted(set(by_brn_p1.keys()) | set(by_brn_p2.keys())):
        p1 = by_brn_p1.get(bk, [])
        p2 = by_brn_p2.get(bk, [])
        pass1_rows.extend(p1)
        pass2_rows.extend(p2)
        items.extend(p1)
        items.extend(p2)

    grp_sums: Dict[str, float] = defaultdict(float)
    for it in items:
        grp_sums[it["group_key"]] += it["amount"]
    _finalize_groups(items)
    for it in items:
        it["group_net_total"] = round(grp_sums[it["group_key"]], 2) if it["is_last_in_group"] else None
    w_adv_amt = round(sum(it["amount"] for it in pass1_rows), 2)
    w_clr_amt = round(sum(it["amount"] for it in pass2_rows), 2)
    return {
        "items": items,
        "total": len(items),
        "summary": {
            "total_records": len(items),
            "waiting_advance_count": len(pass1_rows),
            "waiting_clear_count": len(pass2_rows),
            "waiting_advance_amt": w_adv_amt,
            "waiting_clear_amt": w_clr_amt,
            "total_amt": round(w_adv_amt + w_clr_amt, 2),
        },
    }


def get_rpr350_report(
    db: Session,
    company_code: Optional[str] = "ALL",
    branch_code: Optional[str] = "ALL",
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    as_of_date: Optional[str] = None,
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """
    RPR350C: รายงานเคลื่อนไหวเงินมัดจำป้ายแดง (3-tier: BIKYM4 120 -> BIKAM6 423 -> BIKAM7 424).
    Tracks Debit (R.V.), Advance (informational, no double-counting), and Credit (Pay) cleanly.
    """
    f_ymd = _require_ymd(date_from, "วันที่เริ่มต้น")
    t_ymd = _require_ymd(date_to, "วันที่สิ้นสุด")
    as_ymd = ddmmyy_to_yymmdd(as_of_date) or max(t_ymd, gregorian_ymd_today())

    bn_map = load_bikcde_map(db, "BN")
    ac_map = load_bikcde_map(db, "AC")
    prd_map = load_product_map(db)
    by_ord, _, by_ser = _load_bikom5_cache(db)
    resolve_cust = load_customer_cache(db)
    rt7_by_yar, rt7_by_doc = _load_rt7_plate_maps(db)

    # Index BIKAM6 (DCD='423', TYP='3', <= as_ymd) by (CMP, BRN, CNO, RDN)
    am6_map: Dict[Tuple[str, str, str, int], List[Dict[str, Any]]] = defaultdict(list)
    for r6 in db.execute(text("""
        SELECT TRIM(COALESCE("CMPAM6", '')), TRIM(COALESCE("BRNAM6", '')),
               TRIM(COALESCE("CNOAM6", '')), "RDNAM6", "DNOAM6", "IDTAM6",
               TRIM(COALESCE("SERAM6", '')), TRIM(COALESCE("ATPAM6", '')),
               COALESCE("ARGAM6", 0), COALESCE("AOTAM6", 0), COALESCE("ARSAM6", 0)
        FROM iszdta."BIKAM6"
        WHERE COALESCE(TRIM("STSAM6"), '') != 'I'
          AND TRIM(COALESCE("TYPAM6", '')) = '3'
          AND TRIM(COALESCE("DCDAM6", '')) = '423'
          AND TRIM(COALESCE("RCDAM6", '')) = '120'
          AND "IDTAM6" <= :as_ymd
        ORDER BY "IDTAM6" ASC, "DNOAM6" ASC
    """), {"as_ymd": as_ymd}).fetchall():
        amt6 = (f(r6[8]) + f(r6[9])) if s(r6[7]) == "C" else 0.0
        am6_map[(s(r6[0]), s(r6[1]), s(r6[2]), i(r6[3]))].append({
            "dno": i(r6[4]), "idt": i(r6[5]), "ser": s(r6[6]), "atp": s(r6[7]), "amt": amt6,
        })

    # Index BIKAM7 (DCD='424', TYP='3', RCD='423', <= as_ymd) by (CMP, BRN, RDN, RDT, SER)
    am7_map: Dict[Tuple[str, str, int, int, str], List[Dict[str, Any]]] = defaultdict(list)
    for r7 in db.execute(text("""
        SELECT TRIM(COALESCE("CMPAM7", '')), TRIM(COALESCE("BRNAM7", '')),
               "RDNAM7", "RDTAM7", TRIM(COALESCE("SERAM7", '')),
               "DNOAM7", "IDTAM7",
               COALESCE("ARAAM7", 0), COALESCE("AOAAM7", 0),
               COALESCE("ARGAM7", 0), COALESCE("AOTAM7", 0)
        FROM iszdta."BIKAM7"
        WHERE COALESCE(TRIM("STSAM7"), '') != 'I'
          AND TRIM(COALESCE("TYPAM7", '')) = '3'
          AND TRIM(COALESCE("DCDAM7", '')) = '424'
          AND TRIM(COALESCE("RCDAM7", '')) = '423'
          AND "IDTAM7" <= :as_ymd
        ORDER BY "IDTAM7" ASC, "DNOAM7" ASC
    """), {"as_ymd": as_ymd}).fetchall():
        amt7 = (f(r7[7]) + f(r7[8])) if (f(r7[7]) + f(r7[8])) != 0 else (f(r7[9]) + f(r7[10]))
        am7_map[(s(r7[0]), s(r7[1]), i(r7[2]), i(r7[3]), s(r7[4]))].append({
            "dno": i(r7[5]), "idt": i(r7[6]), "amt": amt7,
        })

    conds = [
        'COALESCE(TRIM("STSYM4"), \'\') != \'I\'',
        'TRIM(COALESCE("DCDYM4", \'\')) = \'120\'',
        'COALESCE("SEQYM4", 0) = 0',
    ]
    params: Dict[str, Any] = {}
    if company_code and company_code not in ("ALL", ""):
        conds.append('TRIM("CMPYM4") = :cmp')
        params["cmp"] = s(company_code)
    if branch_code and branch_code not in ("ALL", ""):
        conds.append('TRIM("BRNYM4") = :brn')
        params["brn"] = s(branch_code)
    if f_ymd:
        conds.append('"IDTYM4" >= :f_ymd')
        params["f_ymd"] = f_ymd
    if t_ymd:
        conds.append('"IDTYM4" <= :t_ymd')
        params["t_ymd"] = t_ymd

    ym4_rows = db.execute(text(f"""
        SELECT "YARYM4", TRIM(COALESCE("CMPYM4", '')), TRIM(COALESCE("BRNYM4", '')),
               "DNOYM4", "IDTYM4", TRIM(COALESCE("CNOYM4", '')),
               "ORDYM4", TRIM(COALESCE("SERYM4", '')), COALESCE("AMTYM4", 0)
        FROM iszdta."BIKYM4"
        WHERE {" AND ".join(conds)}
        ORDER BY TRIM("CMPYM4") ASC, TRIM("BRNYM4") ASC, TRIM("DCDYM4") ASC, "ORDYM4" ASC, "DNOYM4" ASC
    """), params).fetchall()

    q = (search or "").strip()
    items: List[Dict[str, Any]] = []
    tot_dr, tot_adv, tot_cr, tot_var, tot_receipts = 0.0, 0.0, 0.0, 0.0, 0

    for r in ym4_rows:
        yar, cmpc, brnc, dno4, idt4 = i(r[0]), s(r[1]), s(r[2]), i(r[3]), i(r[4])
        cno4, ord4, ser4, amt4 = s(r[5]), i(r[6]), s(r[7]), f(r[8])

        om5 = by_ser.get((cmpc, brnc, ser4)) if ser4 else None
        if not om5 and ord4 > 0:
            om5 = _find_om5(by_ord, idt4, cmpc, brnc, "102", ord4)
        prd_code = om5["prd"] if om5 else ""
        cust = resolve_cust(cno4, brnc)
        plate_no, prv_cd = rt7_by_yar.get((yar, cmpc, brnc, dno4)) or rt7_by_doc.get((cmpc, brnc, dno4)) or ("", "")
        bname = bn_map.get(f"{cmpc}{brnc}", {}).get("tnm", brnc)
        prv_name = ac_map.get(prv_cd, {}).get("tnm", prv_cd)
        gkey = f"{yar}-{cmpc}-{brnc}-{dno4}"

        base_info = {
            "group_key": gkey,
            "company_code": cmpc,
            "branch_code": brnc,
            "branch_name": bname,
            "receipt_no": fmt_doc(dno4),
            "receipt_date": yymmdd_to_ddmmyy(idt4),
            "customer_code": cno4,
            "customer_name": cust["name"] or cno4,
            "co_no": fmt_doc(ord4 if ord4 > 0 else (om5["ord"] if om5 else 0)),
            "co_date": yymmdd_to_ddmmyy(om5["odt"]) if om5 else "",
            "product_name": prd_map.get(prd_code, prd_code),
            "engine_no": om5["sty"] if om5 else "",
            "chassis_no": ser4 or (om5["ser"] if om5 else ""),
            "plate_no": plate_no,
            "province_code": prv_cd,
            "province_name": prv_name,
        }

        grp_rows: List[Dict[str, Any]] = [{
            **base_info,
            "row_kind": "RV",
            "move_code": "",
            "move_doc_no": "",
            "move_date": "",
            "adv_amt": 0.0,
            "dr_amt": round(amt4, 2),
            "cr_amt": 0.0,
            "balance_amt": None,
            "variance_amt": None,
        }]
        g_dr = amt4
        g_adv = 0.0
        g_cr = 0.0

        for a in am6_map.get((cmpc, brnc, cno4, dno4), []):
            if a["atp"] != "C":
                continue
            g_adv += a["amt"]
            grp_rows.append({
                **base_info,
                "row_kind": "Adv",
                "move_code": "Adv",
                "move_doc_no": f"423-{fmt_doc(a['dno'])}",
                "move_date": yymmdd_to_ddmmyy(a["idt"]),
                "adv_amt": round(a["amt"], 2),
                "dr_amt": 0.0,
                "cr_amt": 0.0,
                "balance_amt": None,
                "variance_amt": None,
            })
            for p in am7_map.get((cmpc, brnc, a["dno"], a["idt"], a["ser"] or base_info["chassis_no"]), []):
                cr = p["amt"]
                g_cr += cr
                grp_rows.append({
                    **base_info,
                    "row_kind": "Pay",
                    "move_code": "Pay",
                    "move_doc_no": f"424-{fmt_doc(p['dno'])}",
                    "move_date": yymmdd_to_ddmmyy(p["idt"]),
                    "adv_amt": 0.0,
                    "dr_amt": 0.0,
                    "cr_amt": round(cr, 2),
                    "balance_amt": None,
                    "variance_amt": None,
                })

        if q and not any(_match_search(rw, q, ("receipt_no", "co_no", "customer_code", "customer_name", "chassis_no", "engine_no", "plate_no", "move_doc_no")) for rw in grp_rows):
            continue

        g_var = round(g_adv - g_cr, 2) if g_cr > 0 else 0.0
        grp_rows[-1]["balance_amt"] = round(g_dr - g_cr, 2)
        grp_rows[-1]["variance_amt"] = g_var
        items.extend(grp_rows)
        tot_receipts += 1
        tot_dr += g_dr
        tot_adv += g_adv
        tot_cr += g_cr
        tot_var += g_var

    _finalize_groups(items)
    return {
        "items": items,
        "total": len(items),
        "summary": {
            "total_records": len(items),
            "total_receipts": tot_receipts,
            "total_dr": round(tot_dr, 2),
            "total_adv": round(tot_adv, 2),
            "total_cr": round(tot_cr, 2),
            "total_balance": round(tot_dr - tot_cr, 2),
            "total_variance": round(tot_var, 2),
        },
    }


def get_rpr370_report(
    db: Session,
    company_code: Optional[str] = "ALL",
    branch_code: Optional[str] = "ALL",
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    select_mode: Optional[str] = "1",
    bank_code: Optional[str] = "ALL",
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """
    RPR370C: รายงานการเคลื่อนไหวเอกสาร เช็คหักบัญชีธนาคาร
    mode '1' = RPR370 (เอกสารการเคลียร์ 991, แสดงเลขที่เคลียร์ RGDRT7)
    mode '2' = RPR371 (เรียงตามเลขที่เอกสารเบิกทดรองจ่าย)
    """
    f_ymd = _require_ymd(date_from, "วันที่เริ่มต้น")
    t_ymd = _require_ymd(date_to, "วันที่สิ้นสุด")
    raw_mode = s(select_mode).upper()
    mode = "ALL" if raw_mode in ("", "ALL") else raw_mode

    if mode == "ALL":
        s1 = get_rpr370_report(db, company_code, branch_code, date_from, date_to, "1", bank_code, search)
        s2 = get_rpr370_report(db, company_code, branch_code, date_from, date_to, "2", bank_code, search)
        return {
            "mode": "ALL",
            "sections": [
                {"mode": "1", "title": "1 — เอกสารการเคลียร์ 991", **s1},
                {"mode": "2", "title": "2 — เอกสารเบิกเงินทดรองจ่าย", **s2},
            ],
            "items": s1["items"],
            "total": s1["total"],
            "summary": s1["summary"],
        }

    bn_map = load_bikcde_map(db, "BN")
    bk_map = load_bikcde_map(db, "BK")
    _, _, by_ser = _load_bikom5_cache(db)
    resolve_cust = load_customer_cache(db)
    salesman_map = load_salesman_map(db)

    # C-6: Preload BIKAM6 (DCD='423', SEQ=1) without extra TYPAM6='3' filter + cross-year fallback
    am6_map: Dict[Tuple[int, str, str, int], Dict[str, Any]] = {}
    am6_fallback: Dict[Tuple[str, str, int], Dict[str, Any]] = {}
    for r6 in db.execute(text("""
        SELECT "YARAM6", TRIM(COALESCE("CMPAM6", '')), TRIM(COALESCE("BRNAM6", '')),
               "DNOAM6", "IDTAM6", "RDNAM6", "RDTAM6",
               TRIM(COALESCE("SERAM6", '')), TRIM(COALESCE("STYAM6", ''))
        FROM iszdta."BIKAM6"
        WHERE COALESCE(TRIM("STSAM6"), '') != 'I'
          AND TRIM(COALESCE("DCDAM6", '')) = '423'
          AND COALESCE("SEQAM6", 1) = 1
        ORDER BY "YARAM6" DESC, "IDTAM6" DESC
    """)).fetchall():
        info6 = {
            "dno": i(r6[3]), "idt": i(r6[4]), "rdn": i(r6[5]), "rdt": i(r6[6]),
            "ser": s(r6[7]), "sty": s(r6[8]),
        }
        am6_map[(i(r6[0]), s(r6[1]), s(r6[2]), i(r6[3]))] = info6
        fb_key = (s(r6[1]), s(r6[2]), i(r6[3]))
        if fb_key not in am6_fallback:
            am6_fallback[fb_key] = info6

    conds = ['COALESCE(TRIM("STSRT7"), \'\') != \'I\'', 'TRIM(COALESCE("DCDRT7", \'\')) = \'175\'']
    params: Dict[str, Any] = {}
    if company_code and company_code not in ("ALL", ""):
        conds.append('TRIM("CMPRT7") = :cmp')
        params["cmp"] = s(company_code)
    if branch_code and branch_code not in ("ALL", ""):
        conds.append('TRIM("BRNRT7") = :brn')
        params["brn"] = s(branch_code)
    if bank_code and bank_code not in ("ALL", ""):
        conds.append('TRIM(COALESCE("BAKRT7", \'\')) = :bnk')
        params["bnk"] = s(bank_code)
    if f_ymd:
        conds.append('"IDTRT7" >= :f_ymd')
        params["f_ymd"] = f_ymd
    if t_ymd:
        conds.append('"IDTRT7" <= :t_ymd')
        params["t_ymd"] = t_ymd

    order_sql = (
        '"YARRT7" ASC, TRIM("CMPRT7") ASC, TRIM("BRNRT7") ASC, "IDTRT7" ASC, "RGDRT7" ASC, "DNORT7" ASC'
        if mode == "1"
        else '"YARRT7" ASC, TRIM("CMPRT7") ASC, TRIM("BRNRT7") ASC, "IDTRT7" ASC, "DNORT7" ASC'
    )
    rows = db.execute(text(f"""
        SELECT "YARRT7", TRIM(COALESCE("CMPRT7", '')), TRIM(COALESCE("BRNRT7", '')),
               "IDTRT7", "RGDRT7", "DNORT7", TRIM(COALESCE("CNORT7", '')),
               TRIM(COALESCE("BAKRT7", '')), TRIM(COALESCE("NOTRT7", '')),
               COALESCE("AMTRT7", 0), "DDTRT7"
        FROM iszdta."BIKRT7"
        WHERE {" AND ".join(conds)}
        ORDER BY {order_sql}
    """), params).fetchall()

    q = (search or "").strip()
    items: List[Dict[str, Any]] = []
    tot_amt = 0.0

    for r in rows:
        yar, cmpc, brnc, idt7, rgd7, dno7 = i(r[0]), s(r[1]), s(r[2]), i(r[3]), i(r[4]), i(r[5])
        cno7, bak7, not7, amt7, ddt7 = s(r[6]), s(r[7]), s(r[8]), f(r[9]), i(r[10])

        am6 = am6_map.get((yar, cmpc, brnc, dno7)) or am6_fallback.get((cmpc, brnc, dno7))
        ser = am6["ser"] if am6 else ""
        om5 = by_ser.get((cmpc, brnc, ser)) if ser else None
        eng = om5["sty"] if om5 else (am6["sty"] if am6 else "")
        smn_code = om5["smn"] if om5 else 0
        smn_name = (salesman_map.get(f"{cmpc}:{smn_code}") or salesman_map.get(f":{smn_code}") or "") if smn_code > 0 else ""
        cust = resolve_cust(cno7, brnc)
        bname = bn_map.get(f"{cmpc}{brnc}", {}).get("tnm", brnc)
        bk_name = bk_map.get(bak7, {}).get("tnm", "")

        # C-2: group_key includes clear_date (idt7) so hideOnRepeat ONLY hides duplicate clear dates
        row_obj = {
            "group_key": f"{cmpc}-{brnc}-{idt7}",
            "branch_group_key": f"{cmpc}-{brnc}",
            "company_code": cmpc,
            "branch_code": brnc,
            "branch_name": bname,
            "clear_date": yymmdd_to_ddmmyy(idt7),
            "due_date": yymmdd_to_ddmmyy(ddt7),
            "clear_no": fmt_doc(rgd7) if mode == "1" and rgd7 > 0 else "",
            "adv_no": fmt_doc(am6["dno"] if am6 else dno7),
            "adv_date": yymmdd_to_ddmmyy(am6["idt"]) if am6 else "",
            "customer_code": cno7,
            "customer_name": cust["name"] or cno7,
            "salesman_name": smn_name,
            "engine_no": eng,
            "chassis_no": ser,
            "bank_code": bak7,
            "bank_name": bk_name,
            "cheque_no": not7,
            "amount": round(amt7, 2),
            "receipt_no": fmt_doc(am6["rdn"]) if am6 else "",
            "receipt_date": yymmdd_to_ddmmyy(am6["rdt"]) if am6 else "",
        }
        if _match_search(
            row_obj,
            q,
            ("clear_no", "adv_no", "customer_code", "customer_name", "salesman_name", "engine_no", "chassis_no", "bank_code", "bank_name", "cheque_no", "receipt_no"),
        ):
            items.append(row_obj)
            tot_amt += amt7

    grp_sums: Dict[str, float] = defaultdict(float)
    brn_sums: Dict[str, float] = defaultdict(float)
    for it in items:
        grp_sums[it["group_key"]] += it["amount"]
        brn_sums[it["branch_group_key"]] += it["amount"]
    _finalize_groups(items)
    for idx, it in enumerate(items):
        it["group_net_total"] = round(grp_sums[it["group_key"]], 2) if it["is_last_in_group"] else None
        is_last_brn = idx == len(items) - 1 or items[idx + 1]["branch_group_key"] != it["branch_group_key"]
        it["is_last_in_branch"] = is_last_brn
        it["branch_net_total"] = round(brn_sums[it["branch_group_key"]], 2) if is_last_brn else None

    return {
        "items": items,
        "total": len(items),
        "summary": {
            "total_records": len(items),
            "total_amount": round(tot_amt, 2),
        },
    }
