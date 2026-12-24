"""
Reports Service Part A (RGR110, RGR310/311, RGR320) for Registration System (System 10).
"""
from collections import defaultdict
from typing import Any, Dict, List, Optional, Tuple
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.api.registration.reg_common import (
    f,
    fmt_doc,
    fmt_ymd,
    gregorian_ymd_today,
    i,
    load_bikcde_map,
    load_customer_cache,
    load_product_map,
    parse_dmy_to_ymd_greg,
    s,
)


def _match_search(item: Dict[str, Any], search: str, keys: Tuple[str, ...]) -> bool:
    if not search:
        return True
    q = search.strip().lower()
    if not q:
        return True
    return any(q in str(item.get(k, "")).lower() for k in keys)


def _load_bikom5_cache(
    db: Session,
    branch_code: Optional[str] = None,
) -> Tuple[Dict[Tuple[int, str, str, str, int], Dict[str, Any]], Dict[Tuple[str, str, str], Dict[str, Any]]]:
    by_ord: Dict[Tuple[int, str, str, str, int], Dict[str, Any]] = {}
    by_ser: Dict[Tuple[str, str, str], Dict[str, Any]] = {}
    conds = ['COALESCE("SEQOM5", 0) = 0']
    params: Dict[str, Any] = {}
    if branch_code and branch_code not in ("ALL", ""):
        conds.append('TRIM("BRNOM5") = :brn')
        params["brn"] = branch_code.strip()
    rows = db.execute(text(f"""
        SELECT "YAROM5", TRIM(COALESCE("CMPOM5", '')), TRIM(COALESCE("BRNOM5", '')),
               TRIM(COALESCE("DCDOM5", '')), "ORDOM5", "ODTOM5",
               TRIM(COALESCE("CNOOM5", '')), TRIM(COALESCE("PRDOM5", '')),
               TRIM(COALESCE("SEROM5", '')), TRIM(COALESCE("STYOM5", '')),
               TRIM(COALESCE("APPOM5", '')), "APNOM5", "APDOM5", "SMNOM5"
        FROM iszdta."BIKOM5"
        WHERE {" AND ".join(conds)}
        ORDER BY "ODTOM5" DESC, "ORDOM5" DESC
    """), params).fetchall()
    for r in rows:
        info = {
            "yar": i(r[0]), "cmp": s(r[1]), "brn": s(r[2]), "dcd": s(r[3]), "ord": i(r[4]),
            "odt": i(r[5]), "cno": s(r[6]), "prd": s(r[7]), "ser": s(r[8]), "sty": s(r[9]),
            "app": s(r[10]), "apn": i(r[11]), "apd": i(r[12]), "smn": i(r[13]),
        }
        by_ord[(info["yar"], info["cmp"], info["brn"], info["dcd"], info["ord"])] = info
        if info["ser"] and (info["cmp"], info["brn"], info["ser"]) not in by_ser:
            by_ser[(info["cmp"], info["brn"], info["ser"])] = info
    return by_ord, by_ser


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


def get_rgr110_report(
    db: Session,
    branch_code: Optional[str] = "ALL",
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """RGR110C: รายงานรหัสเริ่มต้นของระบบทะเบียน (PAYCDE CDEFMT='1', grouped by CDECID)."""
    bn_map = load_bikcde_map(db, "BN")
    conditions = [
        'TRIM(COALESCE("CDEFMT", \'\')) = \'1\'',
        'TRIM(COALESCE("CDESTS", \'A\')) != \'I\'',
    ]
    params: Dict[str, Any] = {}
    if branch_code and branch_code not in ("ALL", ""):
        conditions.append('TRIM("CDECID") = :brn')
        params["brn"] = branch_code.strip()

    where_sql = " AND ".join(conditions)
    rows = db.execute(
        text(f"""
            SELECT TRIM("CDECID") AS brn, TRIM("CDECNO") AS code_no,
                   TRIM(COALESCE("CDEENM", '')) AS product_code,
                   TRIM(COALESCE("CDETNM", '')) AS thai_name,
                   COALESCE("CDEVA1", 0) AS reg_amt,
                   COALESCE("CDEVA2", 0) AS other_amt,
                   COALESCE("CDEPCT", 0) AS extra_other_amt
            FROM iszdta."PAYCDE"
            WHERE {where_sql}
            ORDER BY TRIM("CDECID") ASC,
                (CASE WHEN TRIM("CDECNO") ~ '^[0-9]+$' THEN 0 ELSE 1 END),
                (CASE WHEN TRIM("CDECNO") ~ '^[0-9]+$' THEN CAST(TRIM("CDECNO") AS INTEGER) ELSE 999999 END),
                TRIM("CDECNO") ASC
        """),
        params,
    ).mappings().fetchall()

    items: List[Dict[str, Any]] = []
    q = (search or "").strip()
    for r in rows:
        brn = s(r["brn"])
        bname = bn_map.get(f"99{brn}", {}).get("tnm") or bn_map.get(f"88{brn}", {}).get("tnm") or brn
        item = {
            "branch_code": brn,
            "branch_name": bname,
            "code_no": s(r["code_no"]),
            "product_code": s(r["product_code"]),
            "thai_name": s(r["thai_name"]),
            "reg_amt": f(r["reg_amt"]),
            "other_amt": f(r["other_amt"]),
            "extra_other_amt": f(r["extra_other_amt"]),
            "group_key": brn,
        }
        if _match_search(item, q, ("branch_code", "branch_name", "code_no", "product_code", "thai_name")):
            items.append(item)

    grp_totals: Dict[str, Dict[str, Any]] = {}
    for it in items:
        g = grp_totals.setdefault(
            it["group_key"],
            {
                "label": f"รวมสาขา {it['branch_code']} — {it['branch_name']}",
                "units": 0,
                "reg_amt": 0.0,
                "other_amt": 0.0,
                "total_amt": 0.0,
            },
        )
        g["units"] += 1
        g["reg_amt"] += it["reg_amt"]
        g["other_amt"] += it["other_amt"]
        g["total_amt"] += it["reg_amt"] + it["other_amt"]

    grp_idx = -1
    prev_grp = None
    for idx, it in enumerate(items):
        if it["group_key"] != prev_grp:
            grp_idx += 1
            prev_grp = it["group_key"]
            it["is_first_in_group"] = True
        else:
            it["is_first_in_group"] = False
        it["group_index"] = grp_idx
        is_last = idx == len(items) - 1 or items[idx + 1]["group_key"] != it["group_key"]
        it["is_last_in_group"] = is_last
        if is_last:
            g = grp_totals[it["group_key"]]
            it["group_subtotals"] = g
            it["group_net_total"] = g["total_amt"]
        else:
            it["group_subtotals"] = None
            it["group_net_total"] = None

    return {
        "items": items,
        "total": len(items),
        "summary": {
            "total_records": len(items),
            "total_reg_amt": sum(it["reg_amt"] for it in items),
            "total_other_amt": sum(it["other_amt"] for it in items),
        },
    }


def get_rgr310_report(
    db: Session,
    company_code: Optional[str] = "ALL",
    branch_code: Optional[str] = "ALL",
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    as_of_date: Optional[str] = None,
    reg_type: Optional[str] = "ALL",
    select_mode: Optional[str] = "1",
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """
    RGR310C: ค่าทะเบียนที่ยังไม่คืนเงินทดรองจ่าย
    mode '1' = RGR310 (Outstanding advances not cleared in BIKAM7 as of date)
    mode '2' = RGR311 (Statement pairing ADV 423- vs PAY 424-)
    """
    f_ymd = parse_dmy_to_ymd_greg(date_from)
    t_ymd = parse_dmy_to_ymd_greg(date_to)
    as_ymd = parse_dmy_to_ymd_greg(as_of_date) or gregorian_ymd_today()
    mode_norm = (select_mode or "1").strip().upper()
    if mode_norm not in ("1", "2", "ALL"):
        mode_norm = "1"

    bn_map = load_bikcde_map(db, "BN")
    prd_map = load_product_map(db)
    by_ord, _ = _load_bikom5_cache(db, branch_code=branch_code)
    resolve_cust = load_customer_cache(db)

    conds = [
        'TRIM(COALESCE("TYPAM6", \'\')) != \'3\'',
        'TRIM(COALESCE("STSAM6", \'A\')) != \'I\'',
    ]
    params: Dict[str, Any] = {}
    if company_code and company_code not in ("ALL", ""):
        conds.append('TRIM("CMPAM6") = :cmp')
        params["cmp"] = company_code.strip()
    if branch_code and branch_code not in ("ALL", ""):
        conds.append('TRIM("BRNAM6") = :brn')
        params["brn"] = branch_code.strip()
    if reg_type and reg_type in ("1", "2"):
        conds.append('TRIM(COALESCE("TYPAM6", \'\')) = :rtype')
        params["rtype"] = reg_type
    if f_ymd:
        conds.append('"IDTAM6" >= :f_ymd')
        params["f_ymd"] = f_ymd
    if t_ymd:
        conds.append('"IDTAM6" <= :t_ymd')
        params["t_ymd"] = t_ymd

    am6_rows = db.execute(
        text(f"""
            SELECT "YARAM6", TRIM(COALESCE("CMPAM6", '')), TRIM(COALESCE("BRNAM6", '')),
                   TRIM(COALESCE("DCDAM6", '423')), "DNOAM6", "SEQAM6", "IDTAM6",
                   TRIM(COALESCE("RCDAM6", '')), "RDNAM6", "RDTAM6",
                   TRIM(COALESCE("CNOAM6", '')), TRIM(COALESCE("SERAM6", '')),
                   TRIM(COALESCE("STYAM6", '')), TRIM(COALESCE("TYPAM6", '')),
                   COALESCE("ARGAM6", 0), COALESCE("AOTAM6", 0), COALESCE("ABLAM6", 0)
            FROM iszdta."BIKAM6"
            WHERE {" AND ".join(conds)}
            ORDER BY "YARAM6" ASC, TRIM("CMPAM6") ASC, TRIM("BRNAM6") ASC,
                     "IDTAM6" ASC, "DNOAM6" ASC, "SEQAM6" ASC
        """),
        params,
    ).fetchall()

    am7_conds = [
        'TRIM(COALESCE("STSAM7", \'A\')) != \'I\'',
        'TRIM(COALESCE("RCDAM7", \'\')) = \'423\'',
    ]
    am7_params: Dict[str, Any] = {}
    if branch_code and branch_code not in ("ALL", ""):
        am7_conds.append('TRIM("BRNAM7") = :brn')
        am7_params["brn"] = branch_code.strip()
    if as_ymd:
        am7_conds.append('"IDTAM7" <= :as_ymd')
        am7_params["as_ymd"] = as_ymd

    am7_rows = db.execute(text(f"""
        SELECT TRIM(COALESCE("CMPAM7", '')), TRIM(COALESCE("BRNAM7", '')),
               TRIM(COALESCE("RCDAM7", '')), "RDNAM7", "RDTAM7",
               TRIM(COALESCE("SERAM7", '')), "DNOAM7", "IDTAM7",
               COALESCE("ARGAM7", 0), COALESCE("AOTAM7", 0)
        FROM iszdta."BIKAM7"
        WHERE {" AND ".join(am7_conds)}
        ORDER BY "IDTAM7" ASC, "DNOAM7" ASC
    """), am7_params).fetchall()

    am7_by_ser: set = set()
    am7_by_doc: Dict[Tuple[str, str, int, int], List[Dict[str, Any]]] = defaultdict(list)
    for r7 in am7_rows:
        c7, b7, _, rdn7, rdt7, ser7, dno7, idt7, arg7, aot7 = (
            s(r7[0]), s(r7[1]), s(r7[2]), i(r7[3]), i(r7[4]), s(r7[5]), i(r7[6]), i(r7[7]), f(r7[8]), f(r7[9])
        )
        if as_ymd and idt7 > as_ymd:
            continue
        am7_by_ser.add((c7, b7, rdn7, rdt7, ser7))
        am7_by_doc[(c7, b7, rdn7, rdt7)].append({
            "dno": dno7, "idt": idt7, "amt": arg7 + aot7,
        })

    q = (search or "").strip()

    def _build_rgr311() -> Dict[str, Any]:
        # RGR311 (BIKAM652): ordered by YARAM6, CMPAM6, BRNAM6, DCDAM6, DNOAM6, SEQAM6
        am6_sorted_311 = sorted(
            am6_rows,
            key=lambda x: (i(x[0]), s(x[1]), s(x[2]), s(x[3]), i(x[4]), i(x[5])),
        )
        grouped: Dict[Tuple[int, str, str, str, int, int], List[Any]] = defaultdict(list)
        for r in am6_sorted_311:
            grouped[(i(r[0]), s(r[1]), s(r[2]), s(r[3]), i(r[4]), i(r[6]))].append(r)

        m2_items: List[Dict[str, Any]] = []
        brn_subs: Dict[str, Dict[str, Any]] = {}
        cmp_subs: Dict[str, Dict[str, Any]] = {}
        tot_adv_units = 0
        tot_pay_units = 0
        tot_dr = 0.0
        tot_cr = 0.0
        gidx = -1
        for (yar, cmpc, brnc, dcd6, dno6, idt6), grp in grouped.items():
            adv_units = len(grp)
            adv_amt = sum(f(x[14]) + f(x[15]) for x in grp)
            rtyp = s(grp[0][13])
            bname = bn_map.get(f"{cmpc}{brnc}", {}).get("tnm") or bn_map.get(f"99{brnc}", {}).get("tnm") or brnc
            gkey = f"{yar}-{cmpc}-{brnc}-{dno6}"
            bkey = f"{cmpc}-{brnc}"

            pays_raw = am7_by_doc.get((cmpc, brnc, dno6, idt6), [])
            pay_by_dno: Dict[int, Dict[str, Any]] = {}
            for p in pays_raw:
                entry = pay_by_dno.setdefault(p["dno"], {"idt": p["idt"], "units": 0, "cr": 0.0})
                entry["units"] += 1
                entry["cr"] += p["amt"]

            pay_sum_u = sum(v["units"] for v in pay_by_dno.values())
            pay_sum_c = sum(v["cr"] for v in pay_by_dno.values())
            bal_u = adv_units - pay_sum_u
            bal_c = adv_amt - pay_sum_c
            sub_meta = {
                "label": f"คงเหลือใบเบิก 423-{fmt_doc(dno6)}",
                "debit_amt": adv_amt,
                "credit_amt": pay_sum_c,
                "bal_units": bal_u,
                "bal_amt": bal_c,
            }

            grp_rows: List[Dict[str, Any]] = [{
                "group_key": gkey,
                "branch_group_key": bkey,
                "company_code": cmpc,
                "branch_code": brnc,
                "branch_name": bname,
                "row_kind": "ADV",
                "doc_code": "เบิกทดรอง",
                "doc_no": f"423-{fmt_doc(dno6)}",
                "doc_date": fmt_ymd(idt6),
                "units": adv_units,
                "debit_amt": adv_amt,
                "credit_amt": 0.0,
                "bal_units": bal_u if not pay_by_dno else None,
                "bal_amt": bal_c if not pay_by_dno else None,
                "reg_type": rtyp,
                "reg_type_label": "บริษัทจ่าย" if rtyp == "1" else "ลูกค้าจ่าย" if rtyp == "2" else "-",
                "is_first_in_group": True,
                "is_last_in_group": len(pay_by_dno) == 0,
                "group_subtotals": sub_meta if len(pay_by_dno) == 0 else None,
                "group_net_total": bal_c if len(pay_by_dno) == 0 else None,
            }]
            sorted_pays = sorted(pay_by_dno.items(), key=lambda kv: (kv[1]["idt"], kv[0]))
            for pidx, (pdno, pinfo) in enumerate(sorted_pays):
                is_last = pidx == len(sorted_pays) - 1
                grp_rows.append({
                    "group_key": gkey,
                    "branch_group_key": bkey,
                    "company_code": cmpc,
                    "branch_code": brnc,
                    "branch_name": bname,
                    "row_kind": "PAY",
                    "doc_code": "เคลียร์ยอด",
                    "doc_no": f"424-{fmt_doc(pdno)}",
                    "doc_date": fmt_ymd(pinfo["idt"]),
                    "units": pinfo["units"],
                    "debit_amt": 0.0,
                    "credit_amt": pinfo["cr"],
                    "bal_units": bal_u if is_last else None,
                    "bal_amt": bal_c if is_last else None,
                    "reg_type": rtyp,
                    "reg_type_label": "บริษัทจ่าย" if rtyp == "1" else "ลูกค้าจ่าย" if rtyp == "2" else "-",
                    "is_first_in_group": False,
                    "is_last_in_group": is_last,
                    "group_subtotals": sub_meta if is_last else None,
                    "group_net_total": bal_c if is_last else None,
                })
            if not q or any(_match_search(rw, q, ("doc_no", "branch_name", "reg_type_label")) for rw in grp_rows):
                gidx += 1
                for rw in grp_rows:
                    rw["group_index"] = gidx
                m2_items.extend(grp_rows)
                tot_adv_units += adv_units
                tot_pay_units += pay_sum_u
                tot_dr += adv_amt
                tot_cr += pay_sum_c
                bs = brn_subs.setdefault(bkey, {"company_code": cmpc, "branch_code": brnc, "branch_name": bname, "bal_units": 0, "bal_amt": 0.0, "debit_amt": 0.0, "credit_amt": 0.0})
                bs["bal_units"] += bal_u
                bs["bal_amt"] += bal_c
                bs["debit_amt"] += adv_amt
                bs["credit_amt"] += pay_sum_c
                cs = cmp_subs.setdefault(cmpc, {"company_code": cmpc, "bal_units": 0, "bal_amt": 0.0, "debit_amt": 0.0, "credit_amt": 0.0})
                cs["bal_units"] += bal_u
                cs["bal_amt"] += bal_c
                cs["debit_amt"] += adv_amt
                cs["credit_amt"] += pay_sum_c

        return {
            "items": m2_items,
            "total": len(m2_items),
            "branch_subtotals": brn_subs,
            "company_subtotals": cmp_subs,
            "summary": {
                "total_records": len(m2_items),
                "total_debit": tot_dr,
                "total_credit": tot_cr,
                "total_balance": tot_dr - tot_cr,
                "total_units_balance": tot_adv_units - tot_pay_units,
            },
        }

    def _build_rgr310() -> Dict[str, Any]:
        m1_items: List[Dict[str, Any]] = []
        for r in am6_rows:
            yar, cmpc, brnc, _, dno6, seq6, idt6 = i(r[0]), s(r[1]), s(r[2]), s(r[3]), i(r[4]), i(r[5]), i(r[6])
            _, rdn6, rdt6, cno6, ser6, sty6, rtyp = s(r[7]), i(r[8]), i(r[9]), s(r[10]), s(r[11]), s(r[12]), s(r[13])
            if (cmpc, brnc, dno6, idt6, ser6) in am7_by_ser:
                continue
            om5 = _find_om5(by_ord, rdt6, "99", brnc, "102", rdn6)
            prd_code = om5["prd"] if om5 else ""
            cust = resolve_cust(cno6, brnc)
            reg_amt, oth_amt, co_amt = f(r[14]), f(r[15]), f(r[16])
            bname = bn_map.get(f"{cmpc}{brnc}", {}).get("tnm") or bn_map.get(f"99{brnc}", {}).get("tnm") or brnc
            row_obj = {
                "group_key": f"{yar}-{cmpc}-{brnc}-{idt6}-{dno6}",
                "branch_group_key": f"{cmpc}-{brnc}",
                "company_code": cmpc,
                "branch_code": brnc,
                "branch_name": bname,
                "doc_date": fmt_ymd(idt6),
                "doc_no": fmt_doc(dno6),
                "seq_no": seq6,
                "co_no": fmt_doc(om5["ord"] if om5 else rdn6),
                "tax_inv_no": fmt_doc(om5["apn"]) if om5 and om5["apn"] > 0 else "",
                "tax_inv_date": fmt_ymd(om5["apd"]) if om5 else "",
                "product_name": prd_map.get(prd_code, prd_code),
                "engine_no": sty6,
                "chassis_no": ser6,
                "customer_code": cno6,
                "customer_name": cust["name"] or cno6,
                "reg_type": rtyp,
                "reg_type_label": "บริษัทจ่าย" if rtyp == "1" else "ลูกค้าจ่าย" if rtyp == "2" else rtyp,
                "reg_amt": reg_amt,
                "other_amt": oth_amt,
                "advance_amt": reg_amt + oth_amt,
                "co_amt": co_amt,
            }
            if _match_search(row_obj, q, ("doc_no", "co_no", "chassis_no", "engine_no", "customer_name", "customer_code", "product_name")):
                m1_items.append(row_obj)

        grp_subs: Dict[str, Dict[str, Any]] = {}
        brn_subs: Dict[str, Dict[str, Any]] = {}
        for it in m1_items:
            g = grp_subs.setdefault(
                it["group_key"],
                {"label": f"รวมใบเบิกทดรอง ADV-{it['doc_no']}", "units": 0, "reg_amt": 0.0, "other_amt": 0.0, "advance_amt": 0.0, "co_amt": 0.0},
            )
            g["units"] += 1
            g["reg_amt"] += it["reg_amt"]
            g["other_amt"] += it["other_amt"]
            g["advance_amt"] += it["advance_amt"]
            g["co_amt"] += it["co_amt"]

            b = brn_subs.setdefault(
                it["branch_group_key"],
                {"company_code": it["company_code"], "branch_code": it["branch_code"], "branch_name": it["branch_name"], "units": 0, "reg_amt": 0.0, "other_amt": 0.0, "advance_amt": 0.0, "co_amt": 0.0},
            )
            b["units"] += 1
            b["reg_amt"] += it["reg_amt"]
            b["other_amt"] += it["other_amt"]
            b["advance_amt"] += it["advance_amt"]
            b["co_amt"] += it["co_amt"]

        grp_idx = -1
        prev_grp = None
        for idx, it in enumerate(m1_items):
            if it["group_key"] != prev_grp:
                grp_idx += 1
                prev_grp = it["group_key"]
                it["is_first_in_group"] = True
            else:
                it["is_first_in_group"] = False
            it["group_index"] = grp_idx
            is_last = idx == len(m1_items) - 1 or m1_items[idx + 1]["group_key"] != it["group_key"]
            it["is_last_in_group"] = is_last
            it["group_subtotals"] = grp_subs[it["group_key"]] if is_last else None
            it["group_net_total"] = grp_subs[it["group_key"]]["advance_amt"] if is_last else None

        return {
            "items": m1_items,
            "total": len(m1_items),
            "branch_subtotals": brn_subs,
            "summary": {
                "total_records": len(m1_items),
                "total_reg_amt": sum(it["reg_amt"] for it in m1_items),
                "total_other_amt": sum(it["other_amt"] for it in m1_items),
                "total_advance_amt": sum(it["advance_amt"] for it in m1_items),
                "total_co_amt": sum(it["co_amt"] for it in m1_items),
            },
        }

    if mode_norm == "2":
        return _build_rgr311()
    if mode_norm == "ALL":
        sec1 = _build_rgr310()
        sec2 = _build_rgr311()
        return {
            "mode": "ALL",
            "sections": [
                {"mode": "1", "title": "ยอดค้างคืนเงินทดรอง", **sec1},
                {"mode": "2", "title": "ความเคลื่อนไหวเบิก-เคลียร์", **sec2},
            ],
            "items": sec1["items"],
            "total": sec1["total"],
            "summary": sec1["summary"],
        }
    return _build_rgr310()


def get_rgr320_report(
    db: Session,
    company_code: Optional[str] = "ALL",
    branch_code: Optional[str] = "ALL",
    as_of_date: Optional[str] = None,
    reg_type: Optional[str] = "ALL",
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """
    RGR320C: รายงานสถานะค่าจดทะเบียน (2 สถานะ: 1-รอเบิกเงินทดรอง / 2-รอเคลียร์เงินทดรอง).
    """
    as_ymd = parse_dmy_to_ymd_greg(as_of_date) or gregorian_ymd_today()
    bn_map = load_bikcde_map(db, "BN")
    prd_map = load_product_map(db)
    by_ord, _ = _load_bikom5_cache(db, branch_code=branch_code)
    resolve_cust = load_customer_cache(db)

    # Preload BIKST3 (153 & 115) for RTNAM4 delivery cutoff
    st3_153: Dict[Tuple[str, str, str], int] = {}
    st3_115: Dict[Tuple[str, str, str, str], int] = {}
    for r in db.execute(text("""
        SELECT TRIM(COALESCE("CMPST3", '')), TRIM(COALESCE("BRNST3", '')),
               TRIM(COALESCE("SERST3", '')), TRIM(COALESCE("DCDST3", '')),
               TRIM(COALESCE("CNOST3", '')), "IDTST3"
        FROM iszdta."BIKST3"
        WHERE TRIM(COALESCE("DCDST3", '')) IN ('153', '115')
          AND TRIM(COALESCE("STSST3", 'A')) != 'I'
    """)).fetchall():
        c3, b3, ser3, dcd3, cno3, idt3 = s(r[0]), s(r[1]), s(r[2]), s(r[3]), s(r[4]), i(r[5])
        if dcd3 == "153" and (c3, b3, ser3) not in st3_153:
            st3_153[(c3, b3, ser3)] = idt3
        elif dcd3 == "115" and (c3, b3, ser3, cno3) not in st3_115:
            st3_115[(c3, b3, ser3, cno3)] = idt3

    # Preload BIKAM6 and BIKAM7 lookup sets
    am6_by_ref: set = set()
    am6_rows = db.execute(text("""
        SELECT "YARAM6", TRIM(COALESCE("CMPAM6", '')), TRIM(COALESCE("BRNAM6", '')),
               TRIM(COALESCE("DCDAM6", '')), "DNOAM6", "SEQAM6", "IDTAM6",
               TRIM(COALESCE("RCDAM6", '')), "RDNAM6", "RDTAM6",
               TRIM(COALESCE("CNOAM6", '')), TRIM(COALESCE("SERAM6", '')),
               TRIM(COALESCE("STYAM6", '')), TRIM(COALESCE("TYPAM6", '')),
               COALESCE("ARGAM6", 0), COALESCE("AOTAM6", 0), COALESCE("ABLAM6", 0)
        FROM iszdta."BIKAM6"
        WHERE TRIM(COALESCE("TYPAM6", '')) != '3'
          AND TRIM(COALESCE("STSAM6", 'A')) != 'I'
        ORDER BY "YARAM6" ASC, TRIM("CMPAM6") ASC, TRIM("BRNAM6") ASC, "IDTAM6" ASC, "DNOAM6" ASC
    """)).fetchall()
    for r6 in am6_rows:
        if i(r6[6]) <= as_ymd:
            am6_by_ref.add((s(r6[1]), s(r6[2]), s(r6[7]), i(r6[8]), i(r6[9])))

    am7_cleared: set = set()
    for r7 in db.execute(text("""
        SELECT TRIM(COALESCE("CMPAM7", '')), TRIM(COALESCE("BRNAM7", '')),
               TRIM(COALESCE("RCDAM7", '')), "RDNAM7", "RDTAM7",
               TRIM(COALESCE("SERAM7", '')), "IDTAM7"
        FROM iszdta."BIKAM7"
        WHERE TRIM(COALESCE("STSAM7", 'A')) != 'I'
    """)).fetchall():
        if i(r7[6]) <= as_ymd:
            am7_cleared.add((s(r7[0]), s(r7[1]), s(r7[2]), i(r7[3]), i(r7[4]), s(r7[5])))

    raw_items: List[Dict[str, Any]] = []
    brn_filter = branch_code.strip() if branch_code and branch_code not in ("ALL", "") else None

    def _add_row(
        sts_code: str, rtyp: str, yar_val: int, cmpc: str, brnc: str, co_no: int, co_date: int,
        seq_no: int, om5: Optional[Dict[str, Any]], cno: str, eng: str, ser: str,
        reg_amt: float, oth_amt: float, co_amt: float
    ) -> None:
        # Per AS/400 RGR320.src: Status 1 always queries CMP='99' and Status 2 always queries CMP='88'
        prd_code = om5["prd"] if om5 else ""
        cust = resolve_cust(cno, brnc)
        bname = bn_map.get(f"{cmpc}{brnc}", {}).get("tnm") or bn_map.get(f"99{brnc}", {}).get("tnm") or brnc
        raw_items.append({
            "yar": yar_val,
            "status_code": sts_code,
            "status_label": "รอเบิกเงินทดรอง" if sts_code == "1" else "รอเคลียร์เงินทดรอง",
            "reg_type": rtyp,
            "reg_type_label": "บริษัทจ่าย" if rtyp == "1" else "ลูกค้าจ่าย",
            "company_code": cmpc,
            "branch_code": brnc,
            "branch_name": bname,
            "branch_group_key": f"{cmpc}-{brnc}",
            "co_no": fmt_doc(co_no),
            "co_date": fmt_ymd(co_date),
            "seq_no": seq_no,
            "tax_inv_no": fmt_doc(om5["apn"]) if om5 and om5["apn"] > 0 else "",
            "tax_inv_date": fmt_ymd(om5["apd"]) if om5 else "",
            "product_name": prd_map.get(prd_code, prd_code),
            "engine_no": eng or (om5["sty"] if om5 else ""),
            "chassis_no": ser or (om5["ser"] if om5 else ""),
            "customer_code": cno,
            "customer_name": cust["name"] or cno,
            "reg_amt": reg_amt,
            "other_amt": oth_amt,
            "total_amt": reg_amt + oth_amt,
            "co_amt": co_amt,
            "group_key": f"{sts_code}-{rtyp}-{brnc}",
        })

    # Section 1: Status '1' Waiting Advance, Type '1' Company Expense (BIKEXP)
    if reg_type in ("ALL", "1", None, ""):
        for r in db.execute(text("""
            SELECT "YAREXP", TRIM(COALESCE("CMPEXP", '')), TRIM(COALESCE("BRNEXP", '')),
                   TRIM(COALESCE("DCDEXP", '')), "ORDEXP", "SEQEXP", COALESCE("AMTEXP", 0)
            FROM iszdta."BIKEXP"
            WHERE "YAREXP" >= 12
              AND TRIM(COALESCE("CMPEXP", '')) = '99'
              AND TRIM(COALESCE("DCDEXP", '')) = '102'
              AND TRIM(COALESCE("TP1EXP", '')) = '2'
              AND TRIM(COALESCE("CDCEXP", '')) = '002'
              AND TRIM(COALESCE("DCREXP", '')) != '*'
            ORDER BY TRIM("BRNEXP") ASC, "ORDEXP" ASC
        """)).fetchall():
            yar, cmpc, brnc, dcd, ordn, seqn, amt = i(r[0]), s(r[1]), s(r[2]), s(r[3]), i(r[4]), i(r[5]), f(r[6])
            if brn_filter and brnc != brn_filter:
                continue
            om5 = by_ord.get((yar, cmpc, brnc, dcd, ordn))
            if not om5 or om5["app"] != "Y" or om5["apd"] > as_ymd:
                continue
            if ("88", brnc, "102", ordn, om5["odt"]) in am6_by_ref:
                continue
            _add_row("1", "1", yar, cmpc, brnc, ordn, om5["odt"], seqn, om5, om5["cno"], om5["sty"], om5["ser"], 0.0, 0.0, amt)

    # Section 2: Status '1' Waiting Advance, Type '2' Customer Expense (BIKAM4)
    if reg_type in ("ALL", "2", None, ""):
        for r in db.execute(text("""
            SELECT "YARAM4", TRIM(COALESCE("CMPAM4", '')), TRIM(COALESCE("BRNAM4", '')),
                   TRIM(COALESCE("DCDAM4", '')), "DNOAM4", "SEQAM4", "IDTAM4",
                   TRIM(COALESCE("CNOAM4", '')), TRIM(COALESCE("SERAM4", '')), COALESCE("AMTAM4", 0)
            FROM iszdta."BIKAM4"
            WHERE "YARAM4" >= 12
              AND TRIM(COALESCE("CMPAM4", '')) = '99'
              AND TRIM(COALESCE("DCDAM4", '')) = '102'
              AND "SEQAM4" = 2
              AND TRIM(COALESCE("PRTAM4", '')) != '*'
              AND "IDTAM4" <= :as_ymd
            ORDER BY TRIM("BRNAM4") ASC, "DNOAM4" ASC
        """), {"as_ymd": as_ymd}).fetchall():
            yar, cmpc, brnc, dcd, ordn, seqn, idt4, cno4, ser4, amt4 = (
                i(r[0]), s(r[1]), s(r[2]), s(r[3]), i(r[4]), i(r[5]), i(r[6]), s(r[7]), s(r[8]), f(r[9])
            )
            if brn_filter and brnc != brn_filter:
                continue
            om5 = by_ord.get((yar, cmpc, brnc, dcd, ordn))
            if not om5 or not om5["ser"]:
                continue
            cridt = st3_153.get((om5["cmp"], om5["brn"], om5["ser"]))
            if cridt is None:
                if not (om5["app"] == "Y" and om5["apd"] <= as_ymd):
                    continue
            else:
                dt115 = st3_115.get((om5["cmp"], om5["brn"], om5["ser"], om5["cno"]))
                if dt115 is not None and dt115 > as_ymd:
                    continue
                if not (om5["app"] == "Y" and om5["apd"] <= as_ymd) and cridt <= as_ymd:
                    continue
            if ("88", brnc, "102", ordn, idt4) in am6_by_ref or ("99", brnc, "102", ordn, idt4) in am6_by_ref:
                continue
            # Per AS/400 RGR320.src L486-492 (RTNAM4): DOCDT@ uses IDTAM4
            _add_row("1", "2", yar, cmpc, brnc, ordn, idt4, seqn, om5, cno4 or om5["cno"], om5["sty"], ser4 or om5["ser"], 0.0, 0.0, amt4)

    # Section 3: Status '2' Waiting Clear Advance (BIKAM6 minus BIKAM7)
    for r6 in am6_rows:
        yar, cmpc, brnc, dcd6, dno6, seq6, idt6 = i(r6[0]), s(r6[1]), s(r6[2]), s(r6[3]), i(r6[4]), i(r6[5]), i(r6[6])
        _, rdn6, rdt6, cno6, ser6, sty6, rtyp = s(r6[7]), i(r6[8]), i(r6[9]), s(r6[10]), s(r6[11]), s(r6[12]), s(r6[13])
        if yar < 12 or cmpc != "88" or dcd6 != "423" or idt6 > as_ymd:
            continue
        if brn_filter and brnc != brn_filter:
            continue
        if reg_type in ("1", "2") and rtyp != reg_type:
            continue
        if (cmpc, brnc, "423", dno6, idt6, ser6) in am7_cleared:
            continue
        om5 = _find_om5(by_ord, rdt6, "99", brnc, "102", rdn6)
        _add_row(
            "2", rtyp or "1", yar, cmpc, brnc, om5["ord"] if om5 else rdn6,
            om5["odt"] if om5 else rdt6, seq6, om5, cno6, sty6, ser6,
            f(r6[14]), f(r6[15]), f(r6[16]),
        )

    q = (search or "").strip()
    items = [
        it for it in raw_items
        if _match_search(it, q, ("co_no", "chassis_no", "engine_no", "customer_name", "customer_code", "product_name", "tax_inv_no"))
    ]
    items.sort(key=lambda x: (x["status_code"], x["reg_type"], x["branch_code"], x["yar"], x["co_no"]))

    grp_totals: Dict[str, Dict[str, Any]] = {}
    sts_totals: Dict[str, Dict[str, Any]] = {}
    for it in items:
        g = grp_totals.setdefault(
            it["group_key"],
            {
                "label": f"รวมย่อย {it['status_label']} ({it['reg_type_label']}) สาขา {it['branch_code']}",
                "units": 0,
                "reg_amt": 0.0,
                "other_amt": 0.0,
                "total_amt": 0.0,
                "co_amt": 0.0,
            },
        )
        g["units"] += 1
        g["reg_amt"] += it["reg_amt"]
        g["other_amt"] += it["other_amt"]
        g["total_amt"] += it["total_amt"]
        g["co_amt"] += it["co_amt"]

        st = sts_totals.setdefault(
            it["status_code"],
            {
                "status_code": it["status_code"],
                "label": f"รวมตามสถานะ — {it['status_label']}",
                "units": 0,
                "reg_amt": 0.0,
                "other_amt": 0.0,
                "total_amt": 0.0,
                "co_amt": 0.0,
            },
        )
        st["units"] += 1
        st["reg_amt"] += it["reg_amt"]
        st["other_amt"] += it["other_amt"]
        st["total_amt"] += it["total_amt"]
        st["co_amt"] += it["co_amt"]

    grp_idx = -1
    prev_grp = None
    for idx, it in enumerate(items):
        if it["group_key"] != prev_grp:
            grp_idx += 1
            prev_grp = it["group_key"]
            it["is_first_in_group"] = True
        else:
            it["is_first_in_group"] = False
        it["group_index"] = grp_idx
        is_last = idx == len(items) - 1 or items[idx + 1]["group_key"] != it["group_key"]
        it["is_last_in_group"] = is_last
        if is_last:
            g = grp_totals[it["group_key"]]
            it["group_subtotals"] = g
            it["group_net_total"] = g["co_amt"] if it["status_code"] == "1" else g["total_amt"]
        else:
            it["group_subtotals"] = None
            it["group_net_total"] = None

    return {
        "items": items,
        "total": len(items),
        "status_subtotals": sts_totals,
        "summary": {
            "total_records": len(items),
            "waiting_advance_count": sum(1 for it in items if it["status_code"] == "1"),
            "waiting_clear_count": sum(1 for it in items if it["status_code"] == "2"),
            "total_reg_amt": sum(it["reg_amt"] for it in items),
            "total_other_amt": sum(it["other_amt"] for it in items),
            "total_amt": sum(it["total_amt"] for it in items),
            "total_co_amt": sum(it["co_amt"] for it in items),
        },
    }
