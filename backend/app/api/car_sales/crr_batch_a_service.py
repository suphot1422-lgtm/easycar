"""
Car Sales Reports — Batch A Service:
  - CRR210C: รายงานใบขอซื้อรถยนต์ประจำวัน (BIKOM5 + BIKOT5)
  - CRR220C: รายงานการรับ/ยกเลิก เงินมัดจำประจำวัน (BIKRT4 + BIKAM5 + BIKOM5)
  - CRR240C: รายงานการอนุมัติขายรถยนต์ประจำวัน (BIKOM5 + BIKOT5 + BIKPT1)
  - CRR310C: รายงานใบแจ้งหนี้/ใบกำกับภาษี ศูนย์บริการประจำวัน (BIKSEV)
  - CRR250C: รายงานใบขอซื้อรถยนต์คงค้าง (BIKAM4 - BIKAM5 - BIKAM2)
  - CRR260C: รายงานการเคลื่อนไหวใบขอซื้อรถยนต์ (BIKAM4 + BIKAM5 + BIKAM2)
"""
from typing import Any, Dict, List, Optional
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.car_sales.crr_report_common import (
    CarLookupCache, apply_sql_search, f, fmt_doc, fmt_ymd, i, parse_dmy_to_ymd, s,
    sql_cust_search, sql_doc6, sql_salesman_search, sql_tr_name_search,
)

PAY_METHOD_MAP = {"1": "เงินสด", "2": "เงินโอน", "3": "เช็ค", "4": "บัตรเครดิต"}


def list_crr210_daily_orders(
    db: Session,
    *,
    company_code: Optional[str] = "99",
    branch_code: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    product_from: Optional[str] = None,
    product_to: Optional[str] = None,
    chassis_from: Optional[str] = None,
    chassis_to: Optional[str] = None,
    freebie_from: Optional[str] = None,
    freebie_to: Optional[str] = None,
    option: str = "1",   # 1=ทั้งหมด, 2=ยังไม่อนุมัติขาย, 3=อนุมัติขายแล้ว
    select: str = "1",   # 1=ไม่แสดงของแถม, 2=แสดงของแถม
    search: Optional[str] = None,
    limit: int = 2000,
) -> Dict[str, Any]:
    cache = CarLookupCache(db)
    where = ['COALESCE("SEQOM5", 0) = 0']
    params: Dict[str, Any] = {"limit": limit}

    cmp_c = s(company_code)
    if cmp_c and cmp_c.upper() != "ALL":
        where.append('TRIM(COALESCE("CMPOM5", \'\')) = :cmp')
        params["cmp"] = cmp_c
    brn_c = s(branch_code)
    if brn_c and brn_c.upper() != "ALL":
        where.append('TRIM(COALESCE("BRNOM5", \'\')) = :brn')
        params["brn"] = brn_c

    d_from, d_to = parse_dmy_to_ymd(date_from), parse_dmy_to_ymd(date_to)
    if d_from is not None:
        where.append('COALESCE("ODTOM5", 0) >= :d_from')
        params["d_from"] = d_from
    if d_to is not None:
        where.append('COALESCE("ODTOM5", 0) <= :d_to')
        params["d_to"] = d_to
    if s(product_from):
        where.append('TRIM(COALESCE("PRDOM5", \'\')) >= :p_from')
        params["p_from"] = s(product_from)
    if s(product_to):
        where.append('TRIM(COALESCE("PRDOM5", \'\')) <= :p_to')
        params["p_to"] = s(product_to)
    if s(chassis_from):
        where.append('TRIM(COALESCE("SEROM5", \'\')) >= :s_from')
        params["s_from"] = s(chassis_from)
    if s(chassis_to):
        where.append('TRIM(COALESCE("SEROM5", \'\')) <= :s_to')
        params["s_to"] = s(chassis_to)

    if option == "2":
        where.append("TRIM(COALESCE(\"APPOM5\", '')) <> 'Y'")
    elif option == "3":
        where.append("TRIM(COALESCE(\"APPOM5\", '')) = 'Y'")

    fp_from, fp_to = s(freebie_from), s(freebie_to)
    if select == "2" and (fp_from or fp_to):
        fb_conds = [
            'ot."YAROT5" = "YAROM5"', 'TRIM(ot."CMPOT5") = TRIM("CMPOM5")',
            'TRIM(ot."BRNOT5") = TRIM("BRNOM5")', 'TRIM(ot."DCDOT5") = TRIM("DCDOM5")',
            'ot."ORDOT5" = "ORDOM5"', 'COALESCE(ot."SEQOT5", 0) <> 0',
            "TRIM(COALESCE(ot.\"STSOT5\",'A')) = 'A'",
        ]
        if fp_from:
            fb_conds.append('TRIM(COALESCE(ot."FPDOT5",\'\')) >= :fp_from')
            params["fp_from"] = fp_from
        if fp_to:
            fb_conds.append('TRIM(COALESCE(ot."FPDOT5",\'\')) <= :fp_to')
            params["fp_to"] = fp_to
        where.append(f'EXISTS (SELECT 1 FROM iszdta."BIKOT5" ot WHERE {" AND ".join(fb_conds)})')

    ord_doc6 = sql_doc6('"ORDOM5"')
    apply_sql_search(where, params, search, [
        f"LOWER({ord_doc6}) LIKE :q_like",
        *sql_cust_search('"CMPOM5"', '"BRNOM5"', '"CNOOM5"'),
        *sql_salesman_search('"SMNOM5"'),
        'LOWER(TRIM(COALESCE("SEROM5",\'\'))) LIKE :q_like',
        'LOWER(TRIM(COALESCE("STYOM5",\'\'))) LIKE :q_like',
        'LOWER(TRIM(COALESCE("PRDOM5",\'\'))) LIKE :q_like',
    ])

    rows = db.execute(
        text(f"""
            SELECT "YAROM5","CMPOM5","BRNOM5","DCDOM5","ORDOM5","ODTOM5",
                   "CNOOM5","SMNOM5","STYOM5","SEROM5","PRDOM5","COLOM5",
                   "UP1OM5","PDAOM5","NETOM5","FCDOM5","DWTOM5","NLEOM5",
                   "RATOM5","PMMOM5","CM1OM5","CM2OM5","NT1OM5","APPOM5","STSOM5"
            FROM iszdta."BIKOM5"
            WHERE {' AND '.join(where)}
            ORDER BY "CMPOM5","BRNOM5","ODTOM5","DCDOM5","ORDOM5"
            LIMIT :limit
        """),
        params,
    ).mappings().all()

    freebie_map: Dict[tuple, List[Dict[str, Any]]] = {}
    if select == "2" and rows:
        fb_where = ['COALESCE("SEQOT5", 0) <> 0', "TRIM(COALESCE(\"STSOT5\",'A')) = 'A'"]
        fb_params: Dict[str, Any] = {}
        ord_vals = sorted({i(r["ORDOM5"]) for r in rows})
        fb_where.append('"ORDOT5" = ANY(:fb_ords)')
        fb_params["fb_ords"] = ord_vals
        if cmp_c and cmp_c.upper() != "ALL":
            fb_where.append('TRIM(COALESCE("CMPOT5",\'\')) = :fb_cmp')
            fb_params["fb_cmp"] = cmp_c
        if brn_c and brn_c.upper() != "ALL":
            fb_where.append('TRIM(COALESCE("BRNOT5",\'\')) = :fb_brn')
            fb_params["fb_brn"] = brn_c
        if fp_from:
            fb_where.append('TRIM(COALESCE("FPDOT5",\'\')) >= :fp_from')
            fb_params["fp_from"] = fp_from
        if fp_to:
            fb_where.append('TRIM(COALESCE("FPDOT5",\'\')) <= :fp_to')
            fb_params["fp_to"] = fp_to
        for fr in db.execute(
            text(f"""
                SELECT "YAROT5","CMPOT5","BRNOT5","DCDOT5","ORDOT5",
                       "FPDOT5","FQ1OT5","FU1OT5","FQ2OT5","FU2OT5"
                FROM iszdta."BIKOT5"
                WHERE {' AND '.join(fb_where)}
            """),
            fb_params,
        ).mappings().all():
            key = (i(fr["YAROT5"]), s(fr["CMPOT5"]), s(fr["BRNOT5"]), s(fr["DCDOT5"]), i(fr["ORDOT5"]))
            amt = f(fr["FQ1OT5"]) * f(fr["FU1OT5"]) + f(fr["FQ2OT5"]) * f(fr["FU2OT5"])
            freebie_map.setdefault(key, []).append({
                "code": s(fr["FPDOT5"]),
                "name": cache.product_name(s(fr["FPDOT5"])) or s(fr["FPDOT5"]),
                "qty": f(fr["FQ1OT5"]) + f(fr["FQ2OT5"]),
                "amount": round(amt, 2),
            })

    items: List[Dict[str, Any]] = []
    for r in rows:
        cmp_v, brn_v, cno_v = s(r["CMPOM5"]), s(r["BRNOM5"]), s(r["CNOOM5"])
        cname, _, _ = cache.customer_info(cmp_v, brn_v, cno_v)
        fcd = s(r["FCDOM5"])
        net_amt, down_amt = f(r["NETOM5"]), f(r["DWTOM5"])
        fin_amt = round(net_amt - down_amt, 2) if fcd else 0.0
        key = (i(r["YAROM5"]), cmp_v, brn_v, s(r["DCDOM5"]), i(r["ORDOM5"]))
        item = {
            "company_code": cmp_v,
            "branch_code": brn_v,
            "branch_name": cache.branch_name(cmp_v, brn_v),
            "order_no": fmt_doc(r["ORDOM5"]),
            "order_date": fmt_ymd(r["ODTOM5"]),
            "customer_code": cno_v,
            "customer_name": cname,
            "salesman_code": str(i(r["SMNOM5"])) if i(r["SMNOM5"]) else "",
            "salesman_name": cache.salesman_name(r["SMNOM5"]),
            "engine_no": s(r["STYOM5"]),
            "chassis_no": s(r["SEROM5"]),
            "product_code": s(r["PRDOM5"]),
            "product_name": cache.product_name(s(r["PRDOM5"])),
            "color_code": s(r["COLOM5"]),
            "color_name": cache.cde_name("IC", s(r["COLOM5"])),
            "price_amt": f(r["UP1OM5"]),
            "discount_amt": f(r["PDAOM5"]),
            "net_amt": net_amt,
            "finance_code": fcd,
            "finance_name": cache.cm1.get(fcd, "") if fcd else "",
            "down_amt": down_amt,
            "finance_amt": fin_amt,
            "installments": i(r["NLEOM5"]),
            "interest_rate": f(r["RATOM5"]),
            "monthly_payment": f(r["PMMOM5"]),
            "comm_1": f(r["CM1OM5"]),
            "comm_2": f(r["CM2OM5"]),
            "note": s(r["NT1OM5"]),
            "approved": s(r["APPOM5"]) == "Y",
            "status": s(r["STSOM5"]) or "A",
            "freebies": freebie_map.get(key, []) if select == "2" else [],
        }
        items.append(item)

    return {
        "total": len(items),
        "items": items,
        "summary": {
            "total_units": len(items),
            "total_price": round(sum(x["price_amt"] for x in items), 2),
            "total_discount": round(sum(x["discount_amt"] for x in items), 2),
            "total_net": round(sum(x["net_amt"] for x in items), 2),
            "total_down": round(sum(x["down_amt"] for x in items), 2),
            "total_finance": round(sum(x["finance_amt"] for x in items), 2),
        },
    }


def list_crr220_daily_receipts(
    db: Session,
    *,
    company_code: Optional[str] = "99",
    branch_code: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    cust_from: Optional[str] = None,
    cust_to: Optional[str] = None,
    select: str = "1",          # 1=เงินมัดจำ, 2=ยกเลิก, 3=ถอนจอง, 4=ใบกำกับภาษี (171)
    receive_type: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = 2000,
) -> Dict[str, Any]:
    cache = CarLookupCache(db)
    where = ["TRIM(COALESCE(\"DCDRT4\", '')) NOT IN ('175','176','177')"]
    params: Dict[str, Any] = {"limit": limit}

    cmp_c, brn_c = s(company_code), s(branch_code)
    if cmp_c and cmp_c.upper() != "ALL":
        where.append('TRIM(COALESCE("CMPRT4", \'\')) = :cmp')
        params["cmp"] = cmp_c
    if brn_c and brn_c.upper() != "ALL":
        where.append('TRIM(COALESCE("BRNRT4", \'\')) = :brn')
        params["brn"] = brn_c
    d_from, d_to = parse_dmy_to_ymd(date_from), parse_dmy_to_ymd(date_to)
    if d_from is not None:
        where.append('COALESCE("IDTRT4", 0) >= :d_from')
        params["d_from"] = d_from
    if d_to is not None:
        where.append('COALESCE("IDTRT4", 0) <= :d_to')
        params["d_to"] = d_to
    if s(cust_from):
        where.append('TRIM(COALESCE("CNORT4", \'\')) >= :cf')
        params["cf"] = s(cust_from)
    if s(cust_to):
        where.append('TRIM(COALESCE("CNORT4", \'\')) <= :ct')
        params["ct"] = s(cust_to)
    rt = s(receive_type)
    if rt and rt.upper() != "ALL":
        where.append('TRIM(COALESCE("TYPRT4", \'\')) = :rt')
        params["rt"] = rt

    if select == "1":
        where.append("TRIM(COALESCE(\"STSRT4\", '')) <> 'S'")
        where.append("""(TRIM(COALESCE("STSRT4", '')) <> 'I' OR EXISTS (
            SELECT 1 FROM iszdta."BIKAM5" a5
            WHERE COALESCE(a5."YARAM5", 0) = COALESCE("YARRT4", 0)
              AND TRIM(COALESCE(a5."CMPAM5", '')) = TRIM(COALESCE("CMPRT4", ''))
              AND TRIM(COALESCE(a5."BRNAM5", '')) = TRIM(COALESCE("BRNRT4", ''))
              AND TRIM(COALESCE(a5."DCDAM5", '')) = TRIM(COALESCE("DCDRT4", ''))
              AND COALESCE(a5."DNOAM5", 0) = COALESCE("DNORT4", 0)
              AND COALESCE(a5."SEQAM5", 0) = COALESCE("SEQRT4", 0)
              AND TRIM(COALESCE(a5."STSAM5", '')) = 'A'
        ))""")
    elif select == "2":
        where.append("TRIM(COALESCE(\"STSRT4\", '')) = 'I'")
    elif select == "3":
        where.append("TRIM(COALESCE(\"RDCRT4\", '')) = '999'")
    elif select == "4":
        where.append("TRIM(COALESCE(\"DCDRT4\", '')) = '171'")

    dno_doc6 = sql_doc6('"DNORT4"')
    rdn_doc6 = sql_doc6('"RDNRT4"')
    apply_sql_search(where, params, search, [
        f"LOWER({dno_doc6}) LIKE :q_like",
        f"LOWER({rdn_doc6}) LIKE :q_like",
        *sql_cust_search('"CMPRT4"', '"BRNRT4"', '"CNORT4"'),
        'LOWER(TRIM(COALESCE("NOTRT4",\'\'))) LIKE :q_like',
        'LOWER(TRIM(COALESCE(CASE WHEN TRIM(COALESCE("TYPRT4",\'\'))=\'27\' THEN "REFRT4" ELSE "NARRT4" END,\'\'))) LIKE :q_like',
        sql_tr_name_search('"TYPRT4"'),
    ])

    rows = db.execute(
        text(f"""
            SELECT "YARRT4","CMPRT4","BRNRT4","DCDRT4","DNORT4","SEQRT4",
                   "IDTRT4","CNORT4","RDCRT4","RDNRT4","RDTRT4","TYPRT4",
                   "ATPRT4","AMTRT4","CPSRT4","NTYRT4","BAKRT4","NOTRT4",
                   "NARRT4","REFRT4","STSRT4"
            FROM iszdta."BIKRT4"
            WHERE {' AND '.join(where)}
            ORDER BY "YARRT4","CMPRT4","BRNRT4","DCDRT4","DNORT4","SEQRT4"
            LIMIT :limit
        """),
        params,
    ).mappings().all()

    # Load active BIKOM5 header map scoped to referenced orders
    om5_map: Dict[tuple, Dict[str, Any]] = {}
    rdn_vals = sorted({i(r["RDNRT4"]) for r in rows if i(r["RDNRT4"]) > 0})
    if rdn_vals:
        om_where = ['COALESCE("SEQOM5", 0) = 0', '"ORDOM5" = ANY(:rdns)']
        om_params: Dict[str, Any] = {"rdns": rdn_vals}
        if cmp_c and cmp_c.upper() != "ALL":
            om_where.append('TRIM(COALESCE("CMPOM5",\'\')) = :om_cmp')
            om_params["om_cmp"] = cmp_c
        if brn_c and brn_c.upper() != "ALL":
            om_where.append('TRIM(COALESCE("BRNOM5",\'\')) = :om_brn')
            om_params["om_brn"] = brn_c
        for om in db.execute(
            text(f"""
                SELECT "YAROM5","CMPOM5","BRNOM5","DCDOM5","ORDOM5",
                       "PRDOM5","COLOM5","SEROM5","STYOM5","SMNOM5"
                FROM iszdta."BIKOM5"
                WHERE {' AND '.join(om_where)}
            """),
            om_params,
        ).mappings().all():
            om5_map[(i(om["YAROM5"]), s(om["CMPOM5"]), s(om["BRNOM5"]), s(om["DCDOM5"]), i(om["ORDOM5"]))] = dict(om)

    items: List[Dict[str, Any]] = []
    pay_summary = {"1": 0.0, "2": 0.0, "3": 0.0, "4": 0.0}
    type_summary: Dict[str, Dict[str, Any]] = {}
    cancel_count = 0

    for r in rows:
        sts = s(r["STSRT4"]) or "A"
        is_refund = sts == "I" and select == "1"
        if is_refund:
            cancel_count += 1

        cmp_v, brn_v, cno_v = s(r["CMPRT4"]), s(r["BRNRT4"]), s(r["CNORT4"])
        cname, phone, _ = cache.customer_info(cmp_v, brn_v, cno_v)
        if is_refund and cname:
            cname = f"{cname} (คืน)"

        rdt_n = i(r["RDTRT4"])
        om_key = (rdt_n // 10000 if rdt_n > 0 else i(r["YARRT4"]), cmp_v, brn_v, s(r["RDCRT4"]), i(r["RDNRT4"]))
        om = om5_map.get(om_key, {})

        typ_c = s(r["TYPRT4"])
        amt = f(r["AMTRT4"])
        if s(r["CPSRT4"]) == "CPN" and typ_c not in {"12", "13", "14", "15", "16", "17", "22", "25"}:
            amt = -amt
        if s(r["ATPRT4"]) == "D":
            amt = -abs(amt) if amt > 0 else amt

        nty = s(r["NTYRT4"])
        nar = s(r["REFRT4"]) if typ_c == "27" else s(r["NARRT4"])
        typ_name = cache.cde_name("TR", typ_c) or typ_c

        item = {
            "company_code": cmp_v,
            "branch_code": brn_v,
            "branch_name": cache.branch_name(cmp_v, brn_v),
            "doc_code": s(r["DCDRT4"]),
            "receipt_no": fmt_doc(r["DNORT4"]),
            "receipt_date": fmt_ymd(r["IDTRT4"]),
            "customer_code": cno_v,
            "customer_name": cname,
            "phone": phone,
            "salesman_name": cache.salesman_name(om.get("SMNOM5")),
            "product_code": s(om.get("PRDOM5")),
            "color_code": s(om.get("COLOM5")),
            "engine_no": s(om.get("STYOM5")),
            "pay_method_code": nty,
            "pay_method_label": PAY_METHOD_MAP.get(nty, nty or "-"),
            "receive_type_code": typ_c,
            "receive_type_name": typ_name,
            "bank_code": s(r["BAKRT4"]),
            "cheque_no": s(r["NOTRT4"]),
            "ref_order_no": fmt_doc(r["RDNRT4"]),
            "ref_order_date": fmt_ymd(r["RDTRT4"]),
            "narration": nar,
            "amount": round(amt, 2),
            "status": sts,
        }
        items.append(item)
        if nty in pay_summary:
            pay_summary[nty] = round(pay_summary[nty] + amt, 2)
        ts = type_summary.setdefault(typ_c, {"code": typ_c, "name": typ_name, "count": 0, "amount": 0.0})
        ts["count"] += 1
        ts["amount"] = round(ts["amount"] + amt, 2)

    return {
        "total": len(items),
        "items": items,
        "summary": {
            "total_records": len(items),
            "cancel_records": cancel_count,
            "total_amount": round(sum(x["amount"] for x in items), 2),
            "cash_amount": pay_summary["1"],
            "transfer_amount": pay_summary["2"],
            "cheque_amount": pay_summary["3"],
            "credit_amount": pay_summary["4"],
            "by_type": sorted(type_summary.values(), key=lambda x: x["code"]),
        },
    }


def list_crr240_daily_approvals(
    db: Session,
    *,
    company_code: Optional[str] = "99",
    branch_code: Optional[str] = None,
    department_code: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    product_from: Optional[str] = None,
    product_to: Optional[str] = None,
    chassis_from: Optional[str] = None,
    chassis_to: Optional[str] = None,
    freebie_from: Optional[str] = None,
    freebie_to: Optional[str] = None,
    select: str = "1",   # 1=เลขที่อนุมัติ, 2=แสดงของแถม, 3=ไฟแนนซ์, 4=ลูกค้า, 5=กำไร/ขาดทุน
    search: Optional[str] = None,
    limit: int = 2000,
) -> Dict[str, Any]:
    cache = CarLookupCache(db)
    where = ['COALESCE("SEQOM5", 0) = 0', 'COALESCE("APDOM5", 0) > 0']
    params: Dict[str, Any] = {"limit": limit}

    cmp_c, brn_c, dep_c = s(company_code), s(branch_code), s(department_code)
    if cmp_c and cmp_c.upper() != "ALL":
        where.append('TRIM(COALESCE("CMPOM5", \'\')) = :cmp')
        params["cmp"] = cmp_c
    if brn_c and brn_c.upper() != "ALL":
        where.append('TRIM(COALESCE("BRNOM5", \'\')) = :brn')
        params["brn"] = brn_c
    if dep_c and dep_c.upper() != "ALL":
        where.append('TRIM(COALESCE("DEPOM5", \'\')) = :dep')
        params["dep"] = dep_c
    d_from, d_to = parse_dmy_to_ymd(date_from), parse_dmy_to_ymd(date_to)
    if d_from is not None:
        where.append('COALESCE("APDOM5", 0) >= :d_from')
        params["d_from"] = d_from
    if d_to is not None:
        where.append('COALESCE("APDOM5", 0) <= :d_to')
        params["d_to"] = d_to
    if s(product_from):
        where.append('TRIM(COALESCE("PRDOM5", \'\')) >= :p_from')
        params["p_from"] = s(product_from)
    if s(product_to):
        where.append('TRIM(COALESCE("PRDOM5", \'\')) <= :p_to')
        params["p_to"] = s(product_to)
    if s(chassis_from):
        where.append('TRIM(COALESCE("SEROM5", \'\')) >= :s_from')
        params["s_from"] = s(chassis_from)
    if s(chassis_to):
        where.append('TRIM(COALESCE("SEROM5", \'\')) <= :s_to')
        params["s_to"] = s(chassis_to)

    fp_from, fp_to = s(freebie_from), s(freebie_to)
    if select == "2" and (fp_from or fp_to):
        fb_conds = [
            'ot."YAROT5" = "YAROM5"', 'TRIM(ot."CMPOT5") = TRIM("CMPOM5")',
            'TRIM(ot."BRNOT5") = TRIM("BRNOM5")', 'TRIM(ot."DCDOT5") = TRIM("DCDOM5")',
            'ot."ORDOT5" = "ORDOM5"', 'COALESCE(ot."SEQOT5", 0) <> 0',
        ]
        if fp_from:
            fb_conds.append('TRIM(COALESCE(ot."FPDOT5",\'\')) >= :fp_from')
            params["fp_from"] = fp_from
        if fp_to:
            fb_conds.append('TRIM(COALESCE(ot."FPDOT5",\'\')) <= :fp_to')
            params["fp_to"] = fp_to
        where.append(f'EXISTS (SELECT 1 FROM iszdta."BIKOT5" ot WHERE {" AND ".join(fb_conds)})')

    apn_doc6 = sql_doc6('"APNOM5"')
    ord_doc6 = sql_doc6('"ORDOM5"')
    apply_sql_search(where, params, search, [
        f"LOWER({apn_doc6}) LIKE :q_like",
        f"LOWER({ord_doc6}) LIKE :q_like",
        *sql_cust_search('"CMPOM5"', '"BRNOM5"', '"CNOOM5"'),
        'LOWER(TRIM(COALESCE("SEROM5",\'\'))) LIKE :q_like',
        'LOWER(TRIM(COALESCE("STYOM5",\'\'))) LIKE :q_like',
        """EXISTS (SELECT 1 FROM iszdta."BIKCM1" fc
            WHERE TRIM(COALESCE(fc."CNOCM1",'')) = TRIM(COALESCE("FCDOM5",''))
              AND LOWER(TRIM(COALESCE(fc."TNMCM1",'')) || ' ' || TRIM(COALESCE(fc."ENMCM1",''))) LIKE :q_like)""",
    ])

    order_by = '"CMPOM5","BRNOM5","APDOM5","DCDOM5","APNOM5"'
    if select == "3":
        order_by = '"CMPOM5","BRNOM5","FCDOM5","APDOM5","APNOM5"'
    elif select == "4":
        order_by = '"CMPOM5","BRNOM5","CNOOM5","APDOM5","APNOM5"'

    rows = db.execute(
        text(f"""
            SELECT "YAROM5","CMPOM5","BRNOM5","DEPOM5","DCDOM5","ORDOM5","APNOM5","APDOM5",
                   "CNOOM5","SMNOM5","PRDOM5","COLOM5","STYOM5","SEROM5","FCDOM5",
                   "UP1OM5","DWTOM5","NLEOM5","RATOM5","PMMOM5","PDAOM5","NETOM5",
                   "CM1OM5","CM2OM5","CM3OM5","CM4OM5","CM5OM5"
            FROM iszdta."BIKOM5"
            WHERE {' AND '.join(where)}
            ORDER BY {order_by}
            LIMIT :limit
        """),
        params,
    ).mappings().all()

    # Purchase Tax Inv & unit cost from BIKPT1 by (CMP, PRD, COL, SER)
    pt1_map: Dict[tuple, tuple] = {}
    ser_vals = sorted({s(r["SEROM5"]) for r in rows if s(r["SEROM5"])})
    if ser_vals:
        for pt in db.execute(
            text("""
                SELECT "CMPPT1","PRDPT1","COLPT1","SERPT1","RNOPT1","UC1PT1","UC2PT1","VATPT1"
                FROM iszdta."BIKPT1"
                WHERE TRIM(COALESCE("SERPT1",'')) = ANY(:sers)
            """),
            {"sers": ser_vals},
        ).fetchall():
            pt1_map[(s(pt[0]), s(pt[1]), s(pt[2]), s(pt[3]))] = (s(pt[4]), f(pt[5]), f(pt[6]), s(pt[7]))

    pm1_cost: Dict[str, tuple] = {}
    if select == "5":
        for pm in db.execute(
            text('SELECT TRIM("ITNPM1"), COALESCE("UC1PM1",0), COALESCE("UC2PM1",0), COALESCE("UP1PM1",0), COALESCE("UP2PM1",0) FROM iszdta."BIKPM1"')
        ).fetchall():
            pm1_cost[s(pm[0])] = (f(pm[1]), f(pm[2]), f(pm[3]), f(pm[4]))

    # Freebies & totals from BIKOT5 scoped to selected orders
    freamt_map: Dict[tuple, float] = {}
    freebie_map: Dict[tuple, List[Dict[str, Any]]] = {}
    fb_cost_map: Dict[tuple, float] = {}
    fb_sale_map: Dict[tuple, float] = {}
    ord_vals = sorted({i(r["ORDOM5"]) for r in rows})
    if ord_vals:
        ot_where = ['COALESCE("SEQOT5", 0) <> 0', '"ORDOT5" = ANY(:ords)']
        ot_params: Dict[str, Any] = {"ords": ord_vals}
        if select == "2" and fp_from:
            ot_where.append('TRIM(COALESCE("FPDOT5",\'\')) >= :fp_from')
            ot_params["fp_from"] = fp_from
        if select == "2" and fp_to:
            ot_where.append('TRIM(COALESCE("FPDOT5",\'\')) <= :fp_to')
            ot_params["fp_to"] = fp_to
        for fr in db.execute(
            text(f"""
                SELECT "YAROT5","CMPOT5","BRNOT5","DCDOT5","ORDOT5","FPDOT5","FCLOT5","SEROT5",
                       "FQ1OT5","FU1OT5","FQ2OT5","FU2OT5"
                FROM iszdta."BIKOT5"
                WHERE {' AND '.join(ot_where)}
            """),
            ot_params,
        ).mappings().all():
            k = (i(fr["YAROT5"]), s(fr["CMPOT5"]), s(fr["BRNOT5"]), s(fr["DCDOT5"]), i(fr["ORDOT5"]))
            fpd, fcl, ser = s(fr["FPDOT5"]), s(fr["FCLOT5"]), s(fr["SEROT5"])
            fq1, fu1, fq2, fu2 = f(fr["FQ1OT5"]), f(fr["FU1OT5"]), f(fr["FQ2OT5"]), f(fr["FU2OT5"])
            sale_amt = fq1 * fu1 + fq2 * fu2
            freamt_map[k] = round(freamt_map.get(k, 0.0) + sale_amt, 2)
            pt_fb = pt1_map.get((s(fr["CMPOT5"]), fpd, fcl, ser))
            if pt_fb:
                fc_amt = (fq1 * pt_fb[1] + fq2 * pt_fb[2]) * (1.07 if pt_fb[3] == "Y" else 1.0)
            else:
                pmc = pm1_cost.get(fpd, (0.0, 0.0, 0.0, 0.0))
                fc_amt = (fq1 * pmc[0] + fq2 * pmc[1]) * 1.07 if select == "5" else 0.0
                if select == "5" and sale_amt == 0:
                    sale_amt = fq1 * pmc[2] + fq2 * pmc[3]
            fb_cost_map[k] = round(fb_cost_map.get(k, 0.0) + fc_amt, 2)
            fb_sale_map[k] = round(fb_sale_map.get(k, 0.0) + sale_amt, 2)
            if select == "2":
                freebie_map.setdefault(k, []).append({
                    "code": fpd, "name": cache.product_name(fpd) or fpd,
                    "qty": round(fq1 + fq2, 2), "unit_price": round(fu1 if fu1 != 0 else fu2, 2),
                    "amount": round(sale_amt, 2), "cost_amt": round(fc_amt, 2),
                })

    items: List[Dict[str, Any]] = []
    for r in rows:
        cmp_v, brn_v, cno_v = s(r["CMPOM5"]), s(r["BRNOM5"]), s(r["CNOOM5"])
        cname, phone, tax_id = cache.customer_info(cmp_v, brn_v, cno_v)
        fcd = s(r["FCDOM5"])
        net_amt, down_amt = f(r["NETOM5"]), f(r["DWTOM5"])
        fin_amt = round(net_amt - down_amt, 2) if fcd else 0.0
        key = (i(r["YAROM5"]), cmp_v, brn_v, s(r["DCDOM5"]), i(r["ORDOM5"]))
        pt_car = pt1_map.get((cmp_v, s(r["PRDOM5"]), s(r["COLOM5"]), s(r["SEROM5"])))
        pur_inv = pt_car[0] if pt_car else ""
        car_cost = round(pt_car[1], 2) if (select == "5" and pt_car) else 0.0
        fb_cost = round(fb_cost_map.get(key, 0.0), 2) if select == "5" else 0.0
        fb_sale = round(fb_sale_map.get(key, 0.0), 2) if select == "5" else 0.0
        profit = round(net_amt + fb_sale - car_cost - fb_cost, 2) if select == "5" else 0.0
        item = {
            "company_code": cmp_v,
            "branch_code": brn_v,
            "branch_name": cache.branch_name(cmp_v, brn_v),
            "approve_no": fmt_doc(r["APNOM5"]),
            "approve_date": fmt_ymd(r["APDOM5"]),
            "order_no": fmt_doc(r["ORDOM5"]),
            "customer_code": cno_v,
            "customer_name": cname,
            "phone": phone,
            "tax_id": tax_id,
            "salesman_name": cache.salesman_name(r["SMNOM5"]),
            "product_code": s(r["PRDOM5"]),
            "product_name": cache.product_name(s(r["PRDOM5"])),
            "color_code": s(r["COLOM5"]),
            "engine_no": s(r["STYOM5"]),
            "chassis_no": s(r["SEROM5"]),
            "finance_code": fcd,
            "finance_name": cache.cm1.get(fcd, "") if fcd else "",
            "purchase_inv": pur_inv,
            "price_amt": f(r["UP1OM5"]),
            "down_amt": down_amt,
            "finance_amt": fin_amt,
            "installments": i(r["NLEOM5"]),
            "interest_rate": f(r["RATOM5"]),
            "monthly_payment": f(r["PMMOM5"]),
            "freebie_amt": round(freamt_map.get(key, 0.0), 2),
            "add_insurance": f(r["CM2OM5"]),
            "add_wheel": f(r["CM3OM5"]),
            "add_subdown": f(r["CM4OM5"]),
            "add_reg": f(r["CM5OM5"]),
            "add_other": f(r["CM1OM5"]),
            "discount_amt": f(r["PDAOM5"]),
            "net_amt": net_amt,
            "car_cost_amt": car_cost,
            "freebie_cost_amt": fb_cost,
            "freebie_sale_amt": fb_sale,
            "profit_amt": profit,
            "freebies": freebie_map.get(key, []) if select == "2" else [],
        }
        items.append(item)

    return {
        "total": len(items),
        "items": items,
        "summary": {
            "total_units": len(items),
            "total_price": round(sum(x["price_amt"] for x in items), 2),
            "total_discount": round(sum(x["discount_amt"] for x in items), 2),
            "total_freebie": round(sum(x["freebie_amt"] for x in items), 2),
            "total_net": round(sum(x["net_amt"] for x in items), 2),
            "total_car_cost": round(sum(x["car_cost_amt"] for x in items), 2),
            "total_freebie_cost": round(sum(x["freebie_cost_amt"] for x in items), 2),
            "total_freebie_sale": round(sum(x["freebie_sale_amt"] for x in items), 2),
            "total_profit": round(sum(x["profit_amt"] for x in items), 2),
        },
    }


def list_crr310_service_invoices(
    db: Session,
    *,
    company_code: Optional[str] = "99",
    branch_code: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = 2000,
) -> Dict[str, Any]:
    cache = CarLookupCache(db)
    where = ["1=1"]
    params: Dict[str, Any] = {"limit": limit}

    cmp_c, brn_c = s(company_code), s(branch_code)
    if cmp_c and cmp_c.upper() != "ALL":
        where.append('TRIM(COALESCE("CMPSEV", \'\')) = :cmp')
        params["cmp"] = cmp_c
    if brn_c and brn_c.upper() != "ALL":
        where.append('TRIM(COALESCE("BRNSEV", \'\')) = :brn')
        params["brn"] = brn_c
    d_from, d_to = parse_dmy_to_ymd(date_from), parse_dmy_to_ymd(date_to)
    if d_from is not None:
        where.append('COALESCE("IDTSEV", 0) >= :d_from')
        params["d_from"] = d_from
    if d_to is not None:
        where.append('COALESCE("IDTSEV", 0) <= :d_to')
        params["d_to"] = d_to

    dno_doc6 = sql_doc6('"DNOSEV"')
    rdn_doc6 = sql_doc6('"RDNSEV"')
    apply_sql_search(where, params, search, [
        f"LOWER({dno_doc6}) LIKE :q_like",
        f"LOWER({rdn_doc6}) LIKE :q_like",
        *sql_cust_search('"CMPSEV"', '"BRNSEV"', '"CNOSEV"'),
        'LOWER(TRIM(COALESCE("STYSEV",\'\'))) LIKE :q_like',
        'LOWER(TRIM(COALESCE("SERSEV",\'\'))) LIKE :q_like',
        'LOWER(TRIM(COALESCE("INVSEV",\'\'))) LIKE :q_like',
    ])

    rows = db.execute(
        text(f"""
            SELECT "CMPSEV","BRNSEV","DCDSEV","DNOSEV","IDTSEV","RDNSEV",
                   "CNOSEV","PRDSEV","STYSEV","SERSEV","INVSEV","VDTSEV",
                   "SPASEV","WGESEV","ACRSEV","OTHSEV"
            FROM iszdta."BIKSEV"
            WHERE {' AND '.join(where)}
            ORDER BY "CMPSEV","BRNSEV","IDTSEV","DCDSEV","DNOSEV"
            LIMIT :limit
        """),
        params,
    ).mappings().all()

    items: List[Dict[str, Any]] = []
    for r in rows:
        cmp_v, brn_v, cno_v = s(r["CMPSEV"]), s(r["BRNSEV"]), s(r["CNOSEV"])
        cname, _, _ = cache.customer_info(cmp_v, brn_v, cno_v)
        spa, wge, acr, oth = f(r["SPASEV"]), f(r["WGESEV"]), f(r["ACRSEV"]), f(r["OTHSEV"])
        item = {
            "company_code": cmp_v,
            "branch_code": brn_v,
            "branch_name": cache.branch_name(cmp_v, brn_v),
            "doc_no": fmt_doc(r["DNOSEV"]),
            "doc_date": fmt_ymd(r["IDTSEV"]),
            "order_no": fmt_doc(r["RDNSEV"]),
            "customer_code": cno_v,
            "customer_name": cname,
            "product_code": s(r["PRDSEV"]),
            "product_name": cache.product_name(s(r["PRDSEV"])),
            "engine_no": s(r["STYSEV"]),
            "chassis_no": s(r["SERSEV"]),
            "inv_no": s(r["INVSEV"]),
            "inv_date": fmt_ymd(r["VDTSEV"]),
            "parts_amt": spa,
            "labor_amt": wge,
            "accessory_amt": acr,
            "other_amt": oth,
            "total_amt": round(spa + wge + acr + oth, 2),
        }
        items.append(item)

    return {
        "total": len(items),
        "items": items,
        "summary": {
            "total_records": len(items),
            "total_parts": round(sum(x["parts_amt"] for x in items), 2),
            "total_labor": round(sum(x["labor_amt"] for x in items), 2),
            "total_accessory": round(sum(x["accessory_amt"] for x in items), 2),
            "total_amount": round(sum(x["total_amt"] for x in items), 2),
        },
    }


def _load_am4_and_payments(
    db: Session,
    *,
    company_code: Optional[str],
    branch_code: Optional[str],
    date_from: Optional[str],
    date_to: Optional[str],
    cust_from: Optional[str],
    cust_to: Optional[str],
    exclude_approved: bool,
    sort_by: str,
    search: Optional[str],
    limit: int,
):
    where = ["1=1"]
    params: Dict[str, Any] = {"limit": limit}
    cmp_c, brn_c = s(company_code), s(branch_code)
    if cmp_c and cmp_c.upper() != "ALL":
        where.append('TRIM(COALESCE(a4."CMPAM4", \'\')) = :cmp')
        params["cmp"] = cmp_c
    if brn_c and brn_c.upper() != "ALL":
        where.append('TRIM(COALESCE(a4."BRNAM4", \'\')) = :brn')
        params["brn"] = brn_c
    d_from, d_to = parse_dmy_to_ymd(date_from), parse_dmy_to_ymd(date_to)
    if d_from is not None:
        where.append('COALESCE(a4."IDTAM4", 0) >= :d_from')
        params["d_from"] = d_from
    if d_to is not None:
        where.append('COALESCE(a4."IDTAM4", 0) <= :d_to')
        params["d_to"] = d_to
    if s(cust_from):
        where.append('TRIM(COALESCE(a4."CNOAM4", \'\')) >= :cf')
        params["cf"] = s(cust_from)
    if s(cust_to):
        where.append('TRIM(COALESCE(a4."CNOAM4", \'\')) <= :ct')
        params["ct"] = s(cust_to)
    if exclude_approved:
        where.append("TRIM(COALESCE(om.\"APPOM5\", '')) <> 'Y'")
    dno_doc6 = sql_doc6('a4."DNOAM4"')
    apply_sql_search(where, params, search, [
        f"LOWER({dno_doc6}) LIKE :q_like",
        *sql_cust_search('a4."CMPAM4"', 'a4."BRNAM4"', 'a4."CNOAM4"'),
    ])

    order_sql = 'a4."CMPAM4",a4."BRNAM4",a4."DNOAM4",a4."SEQAM4"' if sort_by == "2" else 'a4."CMPAM4",a4."BRNAM4",a4."CNOAM4",a4."DEPAM4",a4."IDTAM4",a4."DCDAM4",a4."DNOAM4",a4."SEQAM4"'
    am4_rows = db.execute(
        text(f"""
            SELECT a4."YARAM4",a4."CMPAM4",a4."BRNAM4",a4."CNOAM4",a4."DEPAM4",a4."IDTAM4",
                   a4."DCDAM4",a4."DNOAM4",a4."SEQAM4",a4."DDTAM4",a4."ORDAM4",a4."ATPAM4",a4."AMTAM4",
                   om."APPOM5",om."APNOM5",om."APDOM5",om."DWTOM5"
            FROM iszdta."BIKAM4" a4
            LEFT JOIN iszdta."BIKOM5" om
              ON COALESCE(om."SEQOM5", 0) = 0
             AND COALESCE(om."YAROM5", 0) = COALESCE(a4."YARAM4", 0)
             AND TRIM(COALESCE(om."CMPOM5", '')) = TRIM(COALESCE(a4."CMPAM4", ''))
             AND TRIM(COALESCE(om."BRNOM5", '')) = TRIM(COALESCE(a4."BRNAM4", ''))
             AND TRIM(COALESCE(om."DCDOM5", '')) = TRIM(COALESCE(a4."DCDAM4", ''))
             AND COALESCE(om."ORDOM5", 0) = COALESCE(a4."DNOAM4", 0)
            WHERE {' AND '.join(where)}
            ORDER BY {order_sql}
            LIMIT :limit
        """),
        params,
    ).mappings().all()

    om5_map: Dict[tuple, Dict[str, Any]] = {}
    cmp_vals = set()
    brn_vals = set()
    cno_vals = set()
    apn_vals = set()
    for r in am4_rows:
        cmp_v, brn_v, cno_v = s(r["CMPAM4"]), s(r["BRNAM4"]), s(r["CNOAM4"])
        cmp_vals.add(cmp_v)
        if i(r["SEQAM4"]) == 2:
            cmp_vals.add("88")
        brn_vals.add(brn_v)
        cno_vals.add(cno_v)
        if r["APNOM5"] is not None:
            k = (i(r["YARAM4"]), cmp_v, brn_v, s(r["DCDAM4"]), i(r["DNOAM4"]))
            om5_map[k] = {"APPOM5": r["APPOM5"], "APNOM5": r["APNOM5"], "APDOM5": r["APDOM5"], "DWTOM5": r["DWTOM5"]}
            if i(r["APNOM5"]) > 0:
                apn_vals.add(str(i(r["APNOM5"])))

    am5_by_ref: Dict[tuple, List[Dict[str, Any]]] = {}
    if cmp_vals and brn_vals and cno_vals:
        for a5 in db.execute(
            text("""
                SELECT "YARAM5","CMPAM5","BRNAM5","CNOAM5","RDCAM5","RDNAM5","RSQAM5",
                       "DCDAM5","DNOAM5","IDTAM5","CDTAM5","PAYAM5","BNKAM5","NTEAM5",
                       "NTPAM5","TYPAM5","ATPAM5","AMTAM5"
                FROM iszdta."BIKAM5"
                WHERE TRIM(COALESCE("DCDAM5",'')) <> '175'
                  AND TRIM(COALESCE("CMPAM5",'')) = ANY(:cmps)
                  AND TRIM(COALESCE("BRNAM5",'')) = ANY(:brns)
                  AND TRIM(COALESCE("CNOAM5",'')) = ANY(:cnos)
            """),
            {"cmps": sorted(cmp_vals), "brns": sorted(brn_vals), "cnos": sorted(cno_vals)},
        ).mappings().all():
            ref6 = s(a5["RDNAM5"])[:6].lstrip("0") or "0"
            k = (s(a5["CMPAM5"]), s(a5["BRNAM5"]), s(a5["CNOAM5"]), s(a5["RDCAM5"]), ref6)
            am5_by_ref.setdefault(k, []).append(dict(a5))

    am2_by_apn: Dict[tuple, List[Dict[str, Any]]] = {}
    if apn_vals:
        for a2 in db.execute(
            text("""
                SELECT "CMPAM2","BRNAM2","RDCAM2","RDNAM2","RDTAM2",
                       "DCDAM2","DNOAM2","IDTAM2","CDTAM2","PAYAM2","BNKAM2","NTEAM2",
                       "NTPAM2","ATPAM2","AMTAM2"
                FROM iszdta."BIKAM2"
                WHERE TRIM(COALESCE("DCDAM2",'')) <> '175' AND TRIM(COALESCE("RDCAM2",'')) = '115'
                  AND TRIM(COALESCE("CMPAM2",'')) = ANY(:cmps)
                  AND TRIM(COALESCE("BRNAM2",'')) = ANY(:brns)
                  AND COALESCE(NULLIF(LTRIM(SUBSTRING(TRIM(COALESCE("RDNAM2",'')),1,6),'0'),''),'0') = ANY(:apns)
            """),
            {"cmps": sorted(cmp_vals), "brns": sorted(brn_vals), "apns": sorted(apn_vals)},
        ).mappings().all():
            apn6 = s(a2["RDNAM2"])[:6].lstrip("0") or "0"
            k = (s(a2["CMPAM2"]), s(a2["BRNAM2"]), apn6, i(a2["RDTAM2"]))
            am2_by_apn.setdefault(k, []).append(dict(a2))

    return am4_rows, om5_map, am5_by_ref, am2_by_apn, d_to


def list_crr250_outstanding_orders(
    db: Session,
    *,
    company_code: Optional[str] = "99",
    branch_code: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    cust_from: Optional[str] = None,
    cust_to: Optional[str] = None,
    select: str = "1",   # 1=ตามรหัสลูกค้า, 2=ตามเลขที่เอกสาร
    search: Optional[str] = None,
    limit: int = 2000,
) -> Dict[str, Any]:
    cache = CarLookupCache(db)
    am4_rows, om5_map, am5_by_ref, am2_by_apn, d_to = _load_am4_and_payments(
        db, company_code=company_code, branch_code=branch_code,
        date_from=date_from, date_to=date_to, cust_from=cust_from, cust_to=cust_to,
        exclude_approved=True, sort_by=select, search=search, limit=limit,
    )
    items: List[Dict[str, Any]] = []
    for r in am4_rows:
        cmp_v, brn_v, cno_v = s(r["CMPAM4"]), s(r["BRNAM4"]), s(r["CNOAM4"])
        dcd_v, dno_n, seq_n = s(r["DCDAM4"]), i(r["DNOAM4"]), i(r["SEQAM4"])
        om = om5_map.get((i(r["YARAM4"]), cmp_v, brn_v, dcd_v, dno_n))

        sum_dr, sum_cr = 0.0, 0.0
        for a5 in am5_by_ref.get((cmp_v, brn_v, cno_v, dcd_v, str(dno_n)), []):
            rsq = i(a5["RSQAM5"])
            if seq_n == 0:
                if rsq > 1 or s(a5["TYPAM5"]) == "06":
                    continue
            elif rsq != seq_n:
                continue
            if s(a5["ATPAM5"]) == "D":
                sum_dr += f(a5["AMTAM5"])
            elif s(a5["ATPAM5"]) == "C":
                sum_cr += f(a5["AMTAM5"])

        if om and i(om.get("APNOM5")) > 0:
            for a2 in am2_by_apn.get((cmp_v, brn_v, str(i(om["APNOM5"])), i(om["APDOM5"])), []):
                if d_to is not None and i(a2["IDTAM2"]) > d_to:
                    continue
                suf = s(a2["RDNAM2"])[6:8]
                if seq_n == 0 and suf == "/1":
                    continue
                if seq_n == 1 and suf != "/3":
                    continue
                if seq_n in (2, 3) and suf != "/4":
                    continue
                if s(a2["ATPAM2"]) == "D":
                    sum_dr += f(a2["AMTAM2"])
                elif s(a2["ATPAM2"]) == "C":
                    sum_cr += f(a2["AMTAM2"])

        doc_amt = f(r["AMTAM4"])
        if s(r["ATPAM4"]) == "D":
            sum_dr += doc_amt
        elif s(r["ATPAM4"]) == "C":
            sum_cr -= doc_amt
        bal = round(sum_dr - sum_cr, 2)

        cname, _, _ = cache.customer_info(cmp_v, brn_v, cno_v)
        item = {
            "company_code": cmp_v,
            "branch_code": brn_v,
            "branch_name": cache.branch_name(cmp_v, brn_v),
            "customer_code": cno_v,
            "customer_name": cname,
            "department_code": s(r["DEPAM4"]),
            "doc_code": "SAL",
            "order_no": fmt_doc(dno_n),
            "doc_date": fmt_ymd(r["IDTAM4"]),
            "due_date": fmt_ymd(r["DDTAM4"]),
            "doc_amount": doc_amt,
            "paid_amount": round(sum_cr, 2),
            "balance": bal,
        }
        items.append(item)

    return {
        "total": len(items),
        "items": items,
        "summary": {
            "total_units": len(items),
            "total_doc_amount": round(sum(x["doc_amount"] for x in items), 2),
            "total_paid_amount": round(sum(x["paid_amount"] for x in items), 2),
            "total_balance": round(sum(x["balance"] for x in items), 2),
        },
    }


def list_crr260_order_statement(
    db: Session,
    *,
    company_code: Optional[str] = "99",
    branch_code: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    cust_from: Optional[str] = None,
    cust_to: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = 2000,
) -> Dict[str, Any]:
    cache = CarLookupCache(db)
    am4_rows, om5_map, am5_by_ref, am2_by_apn, _ = _load_am4_and_payments(
        db, company_code=company_code, branch_code=branch_code,
        date_from=date_from, date_to=date_to, cust_from=cust_from, cust_to=cust_to,
        exclude_approved=False, sort_by="1", search=search, limit=limit,
    )
    items: List[Dict[str, Any]] = []
    for r in am4_rows:
        cmp_v, brn_v, cno_v = s(r["CMPAM4"]), s(r["BRNAM4"]), s(r["CNOAM4"])
        dcd_v, dno_n, seq_n, yar_n = s(r["DCDAM4"]), i(r["DNOAM4"]), i(r["SEQAM4"]), i(r["YARAM4"])
        om = om5_map.get((yar_n, cmp_v, brn_v, dcd_v, dno_n))
        down_pay = f(om.get("DWTOM5")) if (om and seq_n == 0) else 0.0

        sum_dr, sum_cr = 0.0, 0.0
        payments: List[Dict[str, Any]] = []

        eff_cmp_am5 = "88" if seq_n == 2 else cmp_v
        for a5 in am5_by_ref.get((eff_cmp_am5, brn_v, cno_v, dcd_v, str(dno_n)), []):
            if i(a5["YARAM5"]) < yar_n or i(a5["RSQAM5"]) != seq_n:
                continue
            if cache.cde_abbr("TR", s(a5["TYPAM5"])) == "CPN":
                continue
            amt = f(a5["AMTAM5"])
            dr = amt if s(a5["ATPAM5"]) == "D" else 0.0
            cr = amt if s(a5["ATPAM5"]) == "C" else 0.0
            sum_dr += dr
            sum_cr += cr
            payments.append({
                "stage": "P#1",
                "doc_no": fmt_doc(a5["DNOAM5"]),
                "doc_date": fmt_ymd(a5["IDTAM5"]),
                "cheque_date": fmt_ymd(a5["CDTAM5"]),
                "pay_type": s(a5["PAYAM5"]),
                "bank_code": s(a5["BNKAM5"]),
                "cheque_no": s(a5["NTEAM5"]),
                "receive_type": cache.cde_name("TR", s(a5["TYPAM5"])) or s(a5["TYPAM5"]),
                "dr_amt": round(dr, 2),
                "cr_amt": round(cr, 2),
            })

        if om and i(om.get("APNOM5")) > 0:
            for a2 in am2_by_apn.get((cmp_v, brn_v, str(i(om["APNOM5"])), i(om["APDOM5"])), []):
                suf = s(a2["RDNAM2"])[6:8]
                if suf == "/5":
                    continue
                if seq_n == 0 and suf in ("/1", "/4"):
                    continue
                if seq_n == 1 and suf != "/3":
                    continue
                if seq_n in (2, 3) and suf != "/4":
                    continue
                amt = f(a2["AMTAM2"])
                dr = amt if s(a2["ATPAM2"]) == "D" else 0.0
                cr = amt if s(a2["ATPAM2"]) == "C" else 0.0
                sum_dr += dr
                sum_cr += cr
                payments.append({
                    "stage": "P#2",
                    "doc_no": fmt_doc(a2["DNOAM2"]),
                    "doc_date": fmt_ymd(a2["IDTAM2"]),
                    "cheque_date": fmt_ymd(a2["CDTAM2"]),
                    "pay_type": s(a2["PAYAM2"]),
                    "bank_code": s(a2["BNKAM2"]),
                    "cheque_no": s(a2["NTEAM2"]),
                    "receive_type": "รับชำระหลังขาย",
                    "dr_amt": round(dr, 2),
                    "cr_amt": round(cr, 2),
                })

        doc_amt = f(r["AMTAM4"])
        if s(r["ATPAM4"]) == "D":
            sum_dr += doc_amt
        elif s(r["ATPAM4"]) == "C":
            sum_cr -= doc_amt
        bal = round(sum_dr - sum_cr, 2)

        cname, _, _ = cache.customer_info(cmp_v, brn_v, cno_v)
        item = {
            "company_code": cmp_v,
            "branch_code": brn_v,
            "branch_name": cache.branch_name(cmp_v, brn_v),
            "customer_code": cno_v,
            "customer_name": cname,
            "department_code": s(r["DEPAM4"]),
            "doc_code": cache.cde_abbr("DC", dcd_v) or dcd_v,
            "order_no": fmt_doc(dno_n),
            "doc_date": fmt_ymd(r["IDTAM4"]),
            "due_date": fmt_ymd(r["DDTAM4"]),
            "doc_amount": doc_amt,
            "down_payment": round(down_pay, 2),
            "total_paid": round(sum_cr, 2),
            "balance": bal,
            "payment_count": len(payments),
            "payments": payments,
        }
        items.append(item)

    return {
        "total": len(items),
        "items": items,
        "summary": {
            "total_documents": len(items),
            "total_doc_amount": round(sum(x["doc_amount"] for x in items), 2),
            "total_down_payment": round(sum(x["down_payment"] for x in items), 2),
            "total_paid": round(sum(x["total_paid"] for x in items), 2),
            "total_balance": round(sum(x["balance"] for x in items), 2),
        },
    }
