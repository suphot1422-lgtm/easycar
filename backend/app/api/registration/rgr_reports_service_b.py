"""
Reports Service Part B (RGR330, RGR340/341/342) for Registration System (System 10).
"""
from collections import defaultdict
from typing import Any, Dict, List, Optional, Tuple
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.api.registration.reg_common import (
    f,
    fmt_dmy6,
    fmt_doc,
    fmt_ymd,
    i,
    load_bikcde_map,
    load_customer_cache,
    load_product_map,
    load_salesman_map,
    parse_dmy_to_ymd_greg,
    s,
)
from app.api.registration.rgr_reports_service import _find_om5, _load_bikom5_cache, _match_search


def get_rgr330_report(
    db: Session,
    company_code: Optional[str] = "ALL",
    branch_code: Optional[str] = "ALL",
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    as_of_date: Optional[str] = None,
    reg_type: Optional[str] = "ALL",
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """
    RGR330C: รายงานเคลื่อนไหวจดทะเบียนตามใบสั่งขาย (Master-Detail: Order -> Rec/Adv/Pay).
    """
    f_ymd = parse_dmy_to_ymd_greg(date_from)
    t_ymd = parse_dmy_to_ymd_greg(date_to)
    as_ymd = parse_dmy_to_ymd_greg(as_of_date)

    bn_map = load_bikcde_map(db, "BN")
    prd_map = load_product_map(db)
    resolve_cust = load_customer_cache(db)

    # Index movements across CMP '88' & '99' with SQL filter push-down
    brn_filter = branch_code.strip() if branch_code and branch_code not in ("ALL", "") else None
    exp_conds = ['TRIM(COALESCE("CDCEXP", \'\')) = \'002\'', 'TRIM(COALESCE("TP1EXP", \'\')) IN (\'1\', \'2\')']
    exp_params: Dict[str, Any] = {}
    if brn_filter:
        exp_conds.append('TRIM("BRNEXP") = :brn')
        exp_params["brn"] = brn_filter
    exp_map: Dict[Tuple[int, str, str, str, int], Tuple[str, float]] = {}
    for r in db.execute(text(f"""
        SELECT "YAREXP", TRIM(COALESCE("CMPEXP", '')), TRIM(COALESCE("BRNEXP", '')),
               TRIM(COALESCE("DCDEXP", '')), "ORDEXP",
               TRIM(COALESCE("TP1EXP", '')), COALESCE("AMTEXP", 0)
        FROM iszdta."BIKEXP"
        WHERE {" AND ".join(exp_conds)}
    """), exp_params).fetchall():
        key = (i(r[0]), s(r[1]), s(r[2]), s(r[3]), i(r[4]))
        exp_map[key] = (s(r[5]), f(r[6]))

    am5_conds = [
        'TRIM(COALESCE("DCDAM5", \'\')) = \'171\'',
        'TRIM(COALESCE("STSAM5", \'A\')) != \'I\'',
        'TRIM(COALESCE("CMPAM5", \'\')) IN (\'88\', \'99\')',
        '"RSQAM5" = 2',
    ]
    am5_params: Dict[str, Any] = {}
    if brn_filter:
        am5_conds.append('TRIM("BRNAM5") = :brn')
        am5_params["brn"] = brn_filter
    if as_ymd:
        am5_conds.append('"IDTAM5" <= :as_ymd')
        am5_params["as_ymd"] = as_ymd
    am5_map: Dict[Tuple[str, str, str, int], List[Dict[str, Any]]] = defaultdict(list)
    for r in db.execute(text(f"""
        SELECT TRIM(COALESCE("CMPAM5", '')), TRIM(COALESCE("BRNAM5", '')),
               TRIM(COALESCE("CNOAM5", '')), TRIM(COALESCE("RDCAM5", '')),
               TRIM(COALESCE("RDNAM5", '')), "RSQAM5", "IDTAM5",
               "DNOAM5", COALESCE("AMTAM5", 0), TRIM(COALESCE("ATPAM5", ''))
        FROM iszdta."BIKAM5"
        WHERE {" AND ".join(am5_conds)}
        ORDER BY "IDTAM5" ASC, "DNOAM5" ASC
    """), am5_params).fetchall():
        idt5 = i(r[6])
        rdn_str = s(r[4])[:6].strip()
        if not rdn_str.isdigit():
            continue
        am5_map[(s(r[1]), s(r[2]), s(r[3]), int(rdn_str))].append({
            "cmp": s(r[0]), "dno": i(r[7]), "idt": idt5, "amt": f(r[8]), "atp": s(r[9]),
        })

    am6_conds = [
        'TRIM(COALESCE("DCDAM6", \'\')) = \'423\'',
        'TRIM(COALESCE("STSAM6", \'A\')) != \'I\'',
        'TRIM(COALESCE("CMPAM6", \'\')) IN (\'88\', \'99\')',
        '"RSQAM6" = 2',
    ]
    am6_params: Dict[str, Any] = {}
    if brn_filter:
        am6_conds.append('TRIM("BRNAM6") = :brn')
        am6_params["brn"] = brn_filter
    if as_ymd:
        am6_conds.append('"IDTAM6" <= :as_ymd')
        am6_params["as_ymd"] = as_ymd
    am6_map: Dict[Tuple[str, str, str, int], List[Dict[str, Any]]] = defaultdict(list)
    for r in db.execute(text(f"""
        SELECT TRIM(COALESCE("CMPAM6", '')), TRIM(COALESCE("BRNAM6", '')),
               TRIM(COALESCE("CNOAM6", '')), TRIM(COALESCE("RCDAM6", '')),
               "RDNAM6", "RSQAM6", "IDTAM6", "DNOAM6",
               COALESCE("ARGAM6", 0), COALESCE("AOTAM6", 0),
               TRIM(COALESCE("ATPAM6", '')), TRIM(COALESCE("SERAM6", ''))
        FROM iszdta."BIKAM6"
        WHERE {" AND ".join(am6_conds)}
        ORDER BY "IDTAM6" ASC, "DNOAM6" ASC
    """), am6_params).fetchall():
        idt6 = i(r[6])
        am6_map[(s(r[1]), s(r[2]), s(r[3]), i(r[4]))].append({
            "cmp": s(r[0]), "dno": i(r[7]), "idt": idt6,
            "amt": f(r[8]) + f(r[9]), "atp": s(r[10]), "ser": s(r[11]),
        })

    am7_conds = [
        'TRIM(COALESCE("DCDAM7", \'\')) = \'424\'',
        'TRIM(COALESCE("STSAM7", \'A\')) != \'I\'',
        'TRIM(COALESCE("CMPAM7", \'\')) IN (\'88\', \'99\')',
    ]
    am7_params: Dict[str, Any] = {}
    if brn_filter:
        am7_conds.append('TRIM("BRNAM7") = :brn')
        am7_params["brn"] = brn_filter
    if as_ymd:
        am7_conds.append('"IDTAM7" <= :as_ymd')
        am7_params["as_ymd"] = as_ymd
    am7_by_adv: Dict[Tuple[str, str, int, int, str], List[Dict[str, Any]]] = defaultdict(list)
    am7_direct: Dict[Tuple[str, str, str, int], List[Dict[str, Any]]] = defaultdict(list)
    for r in db.execute(text(f"""
        SELECT TRIM(COALESCE("CMPAM7", '')), TRIM(COALESCE("BRNAM7", '')),
               TRIM(COALESCE("CNOAM7", '')), TRIM(COALESCE("RCDAM7", '')),
               "RDNAM7", "RSQAM7", "RDTAM7", "IDTAM7", "DNOAM7",
               COALESCE("ARAAM7", 0), COALESCE("AOAAM7", 0),
               TRIM(COALESCE("ATPAM7", '')), TRIM(COALESCE("SERAM7", '')),
               TRIM(COALESCE("RCNAM7", '')), TRIM(COALESCE("RNOAM7", '')),
               TRIM(COALESCE("PRVAM7", ''))
        FROM iszdta."BIKAM7"
        WHERE {" AND ".join(am7_conds)}
        ORDER BY "IDTAM7" ASC, "DNOAM7" ASC
    """), am7_params).fetchall():
        idt7 = i(r[7])
        plate = "-".join(p for p in (s(r[13]), s(r[14])) if p)
        rec = {
            "cmp": s(r[0]), "dno": i(r[8]), "idt": idt7,
            "amt": f(r[9]) + f(r[10]), "atp": s(r[11]),
            "plate": plate, "prv": s(r[15]),
        }
        if s(r[3]) == "423":
            am7_by_adv[(s(r[0]), s(r[1]), i(r[4]), i(r[6]), s(r[12]))].append(rec)
        elif i(r[5]) == 2:
            am7_direct[(s(r[1]), s(r[2]), s(r[3]), i(r[4]))].append(rec)

    om_conds = ['COALESCE("SEQOM5", 0) = 0']
    om_params: Dict[str, Any] = {}
    if branch_code and branch_code not in ("ALL", ""):
        om_conds.append('TRIM("BRNOM5") = :brn')
        om_params["brn"] = branch_code.strip()
    if f_ymd:
        om_conds.append('"ODTOM5" >= :f_ymd')
        om_params["f_ymd"] = f_ymd
    if t_ymd:
        om_conds.append('"ODTOM5" <= :t_ymd')
        om_params["t_ymd"] = t_ymd

    om_rows = db.execute(text(f"""
        SELECT "YAROM5", TRIM(COALESCE("CMPOM5", '')), TRIM(COALESCE("BRNOM5", '')),
               TRIM(COALESCE("DCDOM5", '')), "ORDOM5", "ODTOM5",
               TRIM(COALESCE("CNOOM5", '')), TRIM(COALESCE("PRDOM5", '')),
               TRIM(COALESCE("STYOM5", '')), TRIM(COALESCE("SEROM5", ''))
        FROM iszdta."BIKOM5"
        WHERE {" AND ".join(om_conds)}
        ORDER BY TRIM("CMPOM5") ASC, TRIM("BRNOM5") ASC, TRIM("DCDOM5") ASC, "ORDOM5" ASC
    """), om_params).fetchall()

    q = (search or "").strip()
    items: List[Dict[str, Any]] = []
    tot_dr = 0.0
    tot_cr = 0.0
    gidx = -1

    for r in om_rows:
        yar, cmpc, brnc, dcd, ordn, odt = i(r[0]), s(r[1]), s(r[2]), s(r[3]), i(r[4]), i(r[5])
        cno, prd, sty, ser = s(r[6]), s(r[7]), s(r[8]), s(r[9])
        exp = exp_map.get((yar, cmpc, brnc, dcd, ordn))
        if not exp:
            continue
        tp1, amt_exp = exp
        rtyp = "1" if tp1 == "2" else "2"
        if reg_type in ("1", "2") and rtyp != reg_type:
            continue
        # Per AS/400 RGR330.src: BIKOM5 primary file is always CMPOM5='99'; do not drop when user selects CMP='88'

        cust = resolve_cust(cno, brnc)
        bname = bn_map.get(f"{cmpc}{brnc}", {}).get("tnm") or bn_map.get(f"99{brnc}", {}).get("tnm") or brnc
        recs = am5_map.get((brnc, cno, dcd, ordn), [])
        advs = am6_map.get((brnc, cno, dcd, ordn), [])
        dirs = am7_direct.get((brnc, cno, dcd, ordn), [])

        plate_no, prv_cd = "", ""
        for a in advs:
            for p in am7_by_adv.get((a["cmp"], brnc, a["dno"], a["idt"], a["ser"]), []):
                if p["plate"]:
                    plate_no, prv_cd = p["plate"], p["prv"]
                    break
        if not plate_no and dirs:
            plate_no, prv_cd = dirs[0]["plate"], dirs[0]["prv"]

        grp_rows: List[Dict[str, Any]] = []
        gkey = f"{cmpc}-{brnc}-{dcd}-{ordn}"
        bal = amt_exp
        g_dr = amt_exp
        g_cr = 0.0

        grp_rows.append({
            "group_key": gkey,
            "row_kind": "ORDER",
            "company_code": cmpc,
            "branch_code": brnc,
            "branch_name": bname,
            "branch_group_key": f"{cmpc}-{brnc}",
            "customer_code": cno,
            "customer_name": cust["name"] or cno,
            "co_no": fmt_doc(ordn),
            "co_date": fmt_ymd(odt),
            "product_name": prd_map.get(prd, prd),
            "engine_no": sty,
            "chassis_no": ser,
            "plate_no": plate_no,
            "province_code": prv_cd,
            "reg_type": rtyp,
            "reg_type_label": "บริษัทจ่าย" if rtyp == "1" else "ลูกค้าจ่าย",
            "move_code": "",
            "move_doc_no": "",
            "move_date": "",
            "dr_amt": amt_exp,
            "cr_amt": 0.0,
            "balance_amt": None,
            "is_first_in_group": True,
        })

        for m in recs:
            cr = m["amt"] if m["atp"] == "C" else 0.0
            bal -= cr
            g_cr += cr
            grp_rows.append({
                "group_key": gkey, "row_kind": "Rec",
                "company_code": cmpc, "branch_code": brnc, "branch_name": bname,
                "branch_group_key": f"{cmpc}-{brnc}",
                "customer_code": cno, "customer_name": cust["name"] or cno,
                "co_no": fmt_doc(ordn), "co_date": fmt_ymd(odt),
                "product_name": prd_map.get(prd, prd), "engine_no": sty, "chassis_no": ser,
                "plate_no": plate_no, "province_code": prv_cd,
                "reg_type": rtyp, "reg_type_label": "บริษัทจ่าย" if rtyp == "1" else "ลูกค้าจ่าย",
                "move_code": "รับเงิน", "move_doc_no": f"421-{fmt_doc(m['dno'])}", "move_date": fmt_ymd(m["idt"]),
                "dr_amt": 0.0, "cr_amt": cr, "balance_amt": None, "is_first_in_group": False,
            })

        for a in advs:
            dr = a["amt"] if a["atp"] == "C" else 0.0
            g_dr += dr
            bal = 0.0 if a["atp"] == "C" else bal
            grp_rows.append({
                "group_key": gkey, "row_kind": "Adv",
                "company_code": cmpc, "branch_code": brnc, "branch_name": bname,
                "branch_group_key": f"{cmpc}-{brnc}",
                "customer_code": cno, "customer_name": cust["name"] or cno,
                "co_no": fmt_doc(ordn), "co_date": fmt_ymd(odt),
                "product_name": prd_map.get(prd, prd), "engine_no": sty, "chassis_no": ser,
                "plate_no": plate_no, "province_code": prv_cd,
                "reg_type": rtyp, "reg_type_label": "บริษัทจ่าย" if rtyp == "1" else "ลูกค้าจ่าย",
                "move_code": "เบิกทดรอง", "move_doc_no": f"423-{fmt_doc(a['dno'])}", "move_date": fmt_ymd(a["idt"]),
                "dr_amt": dr, "cr_amt": 0.0, "balance_amt": None, "is_first_in_group": False,
            })
            adv_pays = am7_by_adv.get((a["cmp"], brnc, a["dno"], a["idt"], a["ser"]), [])
            adv_running_bal = dr
            for p in adv_pays:
                cr = p["amt"] if a["atp"] == "C" else 0.0
                g_cr += cr
                if a["atp"] == "C":
                    adv_running_bal -= cr
                    bal = adv_running_bal
                grp_rows.append({
                    "group_key": gkey, "row_kind": "Pay",
                    "company_code": cmpc, "branch_code": brnc, "branch_name": bname,
                    "branch_group_key": f"{cmpc}-{brnc}",
                    "customer_code": cno, "customer_name": cust["name"] or cno,
                    "co_no": fmt_doc(ordn), "co_date": fmt_ymd(odt),
                    "product_name": prd_map.get(prd, prd), "engine_no": sty, "chassis_no": ser,
                    "plate_no": plate_no, "province_code": prv_cd,
                    "reg_type": rtyp, "reg_type_label": "บริษัทจ่าย" if rtyp == "1" else "ลูกค้าจ่าย",
                    "move_code": "เคลียร์ยอด", "move_doc_no": f"424-{fmt_doc(p['dno'])}", "move_date": fmt_ymd(p["idt"]),
                    "dr_amt": 0.0, "cr_amt": cr, "balance_amt": None, "is_first_in_group": False,
                })

        for d in dirs:
            cr = d["amt"] if d["atp"] == "C" else 0.0
            g_cr += cr
            bal = 0.0 if d["atp"] == "C" else bal
            grp_rows.append({
                "group_key": gkey, "row_kind": "Pay",
                "company_code": cmpc, "branch_code": brnc, "branch_name": bname,
                "branch_group_key": f"{cmpc}-{brnc}",
                "customer_code": cno, "customer_name": cust["name"] or cno,
                "co_no": fmt_doc(ordn), "co_date": fmt_ymd(odt),
                "product_name": prd_map.get(prd, prd), "engine_no": sty, "chassis_no": ser,
                "plate_no": plate_no, "province_code": prv_cd,
                "reg_type": rtyp, "reg_type_label": "บริษัทจ่าย" if rtyp == "1" else "ลูกค้าจ่าย",
                "move_code": "เคลียร์ยอด", "move_doc_no": f"424-{fmt_doc(d['dno'])}", "move_date": fmt_ymd(d["idt"]),
                "dr_amt": 0.0, "cr_amt": cr, "balance_amt": None, "is_first_in_group": False,
            })

        if q and not any(_match_search(rw, q, ("co_no", "customer_code", "customer_name", "chassis_no", "engine_no", "plate_no", "move_doc_no")) for rw in grp_rows):
            continue

        gidx += 1
        for idx2, rw in enumerate(grp_rows):
            rw["group_index"] = gidx
            is_last = idx2 == len(grp_rows) - 1
            rw["is_last_in_group"] = is_last
            rw["balance_amt"] = bal if is_last else None
            rw["group_subtotals"] = (
                {
                    "label": f"สรุปใบสั่งขาย {fmt_doc(ordn)}",
                    "dr_amt": g_dr,
                    "cr_amt": g_cr,
                    "balance_amt": bal,
                }
                if is_last
                else None
            )
            rw["group_net_total"] = bal if is_last else None
        items.extend(grp_rows)
        tot_dr += g_dr
        tot_cr += g_cr

    brn_subs: Dict[str, Dict[str, Any]] = {}
    cmp_subs: Dict[str, Dict[str, Any]] = {}
    for rw in items:
        bk = rw["branch_group_key"]
        b = brn_subs.setdefault(
            bk,
            {"company_code": rw["company_code"], "branch_code": rw["branch_code"], "branch_name": rw["branch_name"], "dr_amt": 0.0, "cr_amt": 0.0, "balance_amt": 0.0},
        )
        b["dr_amt"] += rw["dr_amt"]
        b["cr_amt"] += rw["cr_amt"]
        b["balance_amt"] = b["dr_amt"] - b["cr_amt"]
        ck = rw["company_code"]
        c = cmp_subs.setdefault(ck, {"company_code": ck, "dr_amt": 0.0, "cr_amt": 0.0, "balance_amt": 0.0})
        c["dr_amt"] += rw["dr_amt"]
        c["cr_amt"] += rw["cr_amt"]
        c["balance_amt"] = c["dr_amt"] - c["cr_amt"]

    return {
        "items": items,
        "total": len(items),
        "branch_subtotals": brn_subs,
        "company_subtotals": cmp_subs,
        "summary": {
            "total_records": len(items),
            "total_orders": gidx + 1,
            "total_dr": tot_dr,
            "total_cr": tot_cr,
            "total_balance": tot_dr - tot_cr,
        },
    }


def _finalize_rgr340_items(mode: str, m_items: List[Dict[str, Any]]) -> Dict[str, Any]:
    grp_totals: Dict[str, Dict[str, Any]] = {}
    brn_totals: Dict[str, Dict[str, Any]] = {}
    cmp_totals: Dict[str, Dict[str, Any]] = {}
    for it in m_items:
        g = grp_totals.setdefault(
            it["group_key"],
            {
                "label": (
                    f"รวมสาขา {it['branch_code']} — {it['branch_name']}"
                    if mode == "3"
                    else f"รวมจังหวัด {it['province_code']} {it['province_name']}".strip()
                ),
                "units": 0,
                "receipt_amt": 0.0,
                "other_amt": 0.0,
                "total_amt": 0.0,
            },
        )
        g["units"] += 1
        g["receipt_amt"] += it["receipt_amt"]
        g["other_amt"] += it["other_amt"]
        g["total_amt"] += it["total_amt"]

        bk = it["branch_group_key"]
        b = brn_totals.setdefault(
            bk,
            {
                "company_code": it["company_code"],
                "branch_code": it["branch_code"],
                "branch_name": it["branch_name"],
                "units": 0,
                "receipt_amt": 0.0,
                "other_amt": 0.0,
                "total_amt": 0.0,
            },
        )
        b["units"] += 1
        b["receipt_amt"] += it["receipt_amt"]
        b["other_amt"] += it["other_amt"]
        b["total_amt"] += it["total_amt"]

        ck = it["company_code"]
        c = cmp_totals.setdefault(
            ck,
            {"company_code": ck, "units": 0, "receipt_amt": 0.0, "other_amt": 0.0, "total_amt": 0.0},
        )
        c["units"] += 1
        c["receipt_amt"] += it["receipt_amt"]
        c["other_amt"] += it["other_amt"]
        c["total_amt"] += it["total_amt"]

    grp_idx = -1
    prev_grp = None
    for idx, it in enumerate(m_items):
        if it["group_key"] != prev_grp:
            grp_idx += 1
            prev_grp = it["group_key"]
            it["is_first_in_group"] = True
        else:
            it["is_first_in_group"] = False
        it["group_index"] = grp_idx
        is_last = idx == len(m_items) - 1 or m_items[idx + 1]["group_key"] != it["group_key"]
        it["is_last_in_group"] = is_last
        # Mode 3 (RGR341): branch grouping only (TBRN), no per-chassis subtotal row
        if is_last and mode != "3":
            it["group_subtotals"] = grp_totals[it["group_key"]]
            it["group_net_total"] = grp_totals[it["group_key"]]["total_amt"]
        elif is_last and mode == "3":
            it["group_subtotals"] = grp_totals[it["group_key"]]
            it["group_net_total"] = grp_totals[it["group_key"]]["total_amt"]
        else:
            it["group_subtotals"] = None
            it["group_net_total"] = None

    return {
        "items": m_items,
        "total": len(m_items),
        "branch_subtotals": brn_totals,
        "company_subtotals": cmp_totals,
        "summary": {
            "total_records": len(m_items),
            "total_receipt_amt": sum(it["receipt_amt"] for it in m_items),
            "total_other_amt": sum(it["other_amt"] for it in m_items),
            "total_amt": sum(it["total_amt"] for it in m_items),
        },
    }


def get_rgr340_report(
    db: Session,
    company_code: Optional[str] = "ALL",
    branch_code: Optional[str] = "ALL",
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    select_mode: Optional[str] = "1",
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """
    RGR340C: รายงานการจดทะเบียน ประจำเดือน
    select_mode '1' = RGR340 (แยกตามจังหวัด)
    select_mode '2' = RGR342 (แยกตามจังหวัด พร้อมที่อยู่และพนักงานขาย)
    select_mode '3' = RGR341 (เรียงตามเลขตัวถัง)
    """
    f_ymd = parse_dmy_to_ymd_greg(date_from)
    t_ymd = parse_dmy_to_ymd_greg(date_to)
    mode_norm = (select_mode or "1").strip().upper()
    if mode_norm not in ("1", "2", "3", "ALL"):
        mode_norm = "1"

    bn_map = load_bikcde_map(db, "BN")
    ac_map = load_bikcde_map(db, "AC")
    prd_map = load_product_map(db)
    by_ord, by_ser = _load_bikom5_cache(db)
    resolve_cust = load_customer_cache(db)
    salesman_map = load_salesman_map(db) if mode_norm in ("2", "ALL") else {}

    conds = ['TRIM(COALESCE("STSAM7", \'A\')) != \'I\'']
    params: Dict[str, Any] = {}
    if company_code and company_code not in ("ALL", ""):
        conds.append('TRIM("CMPAM7") = :cmp')
        params["cmp"] = company_code.strip()
    if branch_code and branch_code not in ("ALL", ""):
        conds.append('TRIM("BRNAM7") = :brn')
        params["brn"] = branch_code.strip()
    if f_ymd:
        conds.append('"IDTAM7" >= :f_ymd')
        params["f_ymd"] = f_ymd
    if t_ymd:
        conds.append('"IDTAM7" <= :t_ymd')
        params["t_ymd"] = t_ymd

    rows = db.execute(
        text(f"""
            SELECT TRIM(COALESCE("CMPAM7", '')), TRIM(COALESCE("BRNAM7", '')),
                   "DNOAM7", "SEQAM7", "IDTAM7", "RDNAM7", "RDTAM7",
                   TRIM(COALESCE("CNOAM7", '')), TRIM(COALESCE("SERAM7", '')),
                   TRIM(COALESCE("STYAM7", '')), TRIM(COALESCE("PRVAM7", '')),
                   TRIM(COALESCE("RCNAM7", '')), TRIM(COALESCE("RNOAM7", '')),
                   COALESCE("ARGAM7", 0), COALESCE("AOTAM7", 0),
                   COALESCE("ARAAM7", 0), COALESCE("AOAAM7", 0),
                   "RVDAM7"
            FROM iszdta."BIKAM7"
            WHERE {" AND ".join(conds)}
            ORDER BY TRIM("CMPAM7") ASC, TRIM("BRNAM7") ASC,
                     TRIM(COALESCE("PRVAM7", '')) ASC, "DNOAM7" ASC, "SEQAM7" ASC
        """),
        params,
    ).fetchall()

    q = (search or "").strip()

    def _build_mode(m: str) -> Dict[str, Any]:
        ordered_rows = (
            sorted(rows, key=lambda x: (s(x[0]), s(x[1]), s(x[8]), i(x[2]), i(x[3])))
            if m == "3"
            else rows
        )
        m_items: List[Dict[str, Any]] = []
        for r in ordered_rows:
            cmpc, brnc, dno7, seq7, idt7 = s(r[0]), s(r[1]), i(r[2]), i(r[3]), i(r[4])
            rdn7, rdt7, cno7, ser7, sty7 = i(r[5]), i(r[6]), s(r[7]), s(r[8]), s(r[9])
            prv, rcn, rno = s(r[10]), s(r[11]), s(r[12])
            arg7, aot7, _, _, rvd7 = f(r[13]), f(r[14]), f(r[15]), f(r[16]), i(r[17])
            receipt_amt = arg7
            other_amt = aot7
            total_amt = receipt_amt + other_amt
            om5 = by_ser.get(("99", brnc, ser7)) if ser7 else None
            if not om5 and rdn7 > 0:
                om5 = _find_om5(by_ord, rdt7, "99", brnc, "102", rdn7)
            prd_code = om5["prd"] if om5 else ""
            cust = resolve_cust(cno7, brnc)
            prv_name = ac_map.get(prv, {}).get("tnm", "")
            bname = bn_map.get(f"{cmpc}{brnc}", {}).get("tnm") or bn_map.get(f"99{brnc}", {}).get("tnm") or brnc
            smn_code = om5["smn"] if om5 else 0
            smn_name = ""
            if m == "2" and smn_code > 0:
                smn_name = salesman_map.get(f"99:{smn_code}") or salesman_map.get(f":{smn_code}") or ""
            plate_no = "-".join(p for p in (rcn, rno) if p)
            # RGR341 (mode 3) groups by Branch (L2 TBRN only; no per-chassis subtotal)
            gkey = f"{cmpc}-{brnc}" if m == "3" else f"{cmpc}-{brnc}-{prv}"
            item = {
                "group_key": gkey,
                "branch_group_key": f"{cmpc}-{brnc}",
                "company_code": cmpc,
                "branch_code": brnc,
                "branch_name": bname,
                "province_code": prv,
                "province_name": prv_name or prv,
                "plate_no": plate_no,
                "reg_date_actual": fmt_dmy6(rvd7),
                "receipt_no": fmt_doc(dno7),
                "seq_no": seq7,
                "receipt_date": fmt_ymd(idt7),
                "chassis_no": ser7,
                "engine_no": sty7,
                "product_name": prd_map.get(prd_code, prd_code),
                "tax_inv_no": fmt_doc(om5["apn"]) if om5 and om5["apn"] > 0 else "",
                "tax_inv_date": fmt_ymd(om5["apd"]) if om5 else "",
                "customer_code": cno7,
                "customer_name": cust["name"] or cno7,
                "telephone": cust["phone"],
                "address": cust["address"],
                "salesman_code": str(smn_code) if smn_code > 0 else "",
                "salesman_name": smn_name,
                "receipt_amt": receipt_amt,
                "other_amt": other_amt,
                "total_amt": total_amt,
            }
            if _match_search(
                item,
                q,
                ("receipt_no", "plate_no", "chassis_no", "engine_no", "customer_code", "customer_name", "province_name", "product_name"),
            ):
                m_items.append(item)
        return _finalize_rgr340_items(m, m_items)

    if mode_norm == "ALL":
        sec1 = _build_mode("1")
        sec2 = _build_mode("2")
        sec3 = _build_mode("3")
        return {
            "mode": "ALL",
            "sections": [
                {"mode": "1", "title": "แยกตามจังหวัด", **sec1},
                {"mode": "2", "title": "แยกตามจังหวัด พร้อมที่อยู่และพนักงานขาย", **sec2},
                {"mode": "3", "title": "เรียงตามเลขตัวถัง", **sec3},
            ],
            "items": sec1["items"],
            "total": sec1["total"],
            "summary": sec1["summary"],
        }
    return _build_mode(mode_norm)
