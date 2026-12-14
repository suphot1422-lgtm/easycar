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
    CarLookupCache, f, fmt_doc, fmt_ymd, i, parse_dmy_to_ymd, s,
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
    if select == "2":
        for fr in db.execute(
            text("""
                SELECT "YAROT5","CMPOT5","BRNOT5","DCDOT5","ORDOT5",
                       "FPDOT5","FQ1OT5","FU1OT5","FQ2OT5","FU2OT5"
                FROM iszdta."BIKOT5"
                WHERE COALESCE("SEQOT5", 0) <> 0 AND TRIM(COALESCE("STSOT5",'A')) = 'A'
            """)
        ).mappings().all():
            key = (i(fr["YAROT5"]), s(fr["CMPOT5"]), s(fr["BRNOT5"]), s(fr["DCDOT5"]), i(fr["ORDOT5"]))
            amt = f(fr["FQ1OT5"]) * f(fr["FU1OT5"]) + f(fr["FQ2OT5"]) * f(fr["FU2OT5"])
            freebie_map.setdefault(key, []).append({
                "code": s(fr["FPDOT5"]),
                "name": cache.product_name(s(fr["FPDOT5"])) or s(fr["FPDOT5"]),
                "qty": f(fr["FQ1OT5"]) + f(fr["FQ2OT5"]),
                "amount": round(amt, 2),
            })

    q_low = s(search).lower()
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
        if q_low and q_low not in " ".join([
            item["order_no"], item["customer_code"], item["customer_name"],
            item["salesman_name"], item["chassis_no"], item["engine_no"], item["product_code"],
        ]).lower():
            continue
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

    if select == "2":
        where.append("TRIM(COALESCE(\"STSRT4\", '')) = 'I'")
    elif select == "3":
        where.append("TRIM(COALESCE(\"RDCRT4\", '')) = '999'")
    elif select == "4":
        where.append("TRIM(COALESCE(\"DCDRT4\", '')) = '171'")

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

    # Load active BIKOM5 header map for model/color/engine/salesman lookup
    om5_map: Dict[tuple, Dict[str, Any]] = {}
    for om in db.execute(
        text("""
            SELECT "YAROM5","CMPOM5","BRNOM5","DCDOM5","ORDOM5",
                   "PRDOM5","COLOM5","SEROM5","STYOM5","SMNOM5"
            FROM iszdta."BIKOM5"
            WHERE COALESCE("SEQOM5", 0) = 0
        """)
    ).mappings().all():
        om5_map[(i(om["YAROM5"]), s(om["CMPOM5"]), s(om["BRNOM5"]), s(om["DCDOM5"]), i(om["ORDOM5"]))] = dict(om)

    # Load active BIKAM5 keys for cancelled STSRT4='I' verification
    am5_active = {
        (i(a[0]), s(a[1]), s(a[2]), s(a[3]), i(a[4]), i(a[5]))
        for a in db.execute(
            text("""
                SELECT "YARAM5","CMPAM5","BRNAM5","DCDAM5","DNOAM5","SEQAM5"
                FROM iszdta."BIKAM5"
                WHERE TRIM(COALESCE("STSAM5", '')) = 'A'
            """)
        ).fetchall()
    }

    q_low = s(search).lower()
    items: List[Dict[str, Any]] = []
    pay_summary = {"1": 0.0, "2": 0.0, "3": 0.0, "4": 0.0}
    type_summary: Dict[str, Dict[str, Any]] = {}
    cancel_count = 0

    for r in rows:
        sts = s(r["STSRT4"]) or "A"
        is_refund = False
        if sts == "I" and select == "1":
            key_am5 = (i(r["YARRT4"]), s(r["CMPRT4"]), s(r["BRNRT4"]), s(r["DCDRT4"]), i(r["DNORT4"]), i(r["SEQRT4"]))
            if key_am5 not in am5_active:
                continue
            is_refund = True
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
        if q_low and q_low not in " ".join([
            item["receipt_no"], item["customer_code"], item["customer_name"],
            item["ref_order_no"], item["cheque_no"], item["narration"], item["receive_type_name"],
        ]).lower():
            continue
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
    select: str = "1",   # 1=เรียงตามเลขที่อนุมัติ, 3=เรียงตามไฟแนนซ์, 4=เรียงตามลูกค้า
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

    # Sum freebie amount from BIKOT5 per order
    freamt_map: Dict[tuple, float] = {}
    for fr in db.execute(
        text("""
            SELECT "YAROT5","CMPOT5","BRNOT5","DCDOT5","ORDOT5",
                   SUM(COALESCE("FQ1OT5",0)*COALESCE("FU1OT5",0) + COALESCE("FQ2OT5",0)*COALESCE("FU2OT5",0)) AS amt
            FROM iszdta."BIKOT5"
            WHERE COALESCE("SEQOT5", 0) <> 0
            GROUP BY 1,2,3,4,5
        """)
    ).fetchall():
        freamt_map[(i(fr[0]), s(fr[1]), s(fr[2]), s(fr[3]), i(fr[4]))] = f(fr[5])

    # Purchase Tax Inv from BIKPT1 by (CMP, PRD, COL, SER)
    pt1_map: Dict[tuple, str] = {}
    for pt in db.execute(
        text('SELECT "CMPPT1","PRDPT1","COLPT1","SERPT1","RNOPT1" FROM iszdta."BIKPT1" WHERE TRIM(COALESCE("SERPT1",\'\')) <> \'\'')
    ).fetchall():
        pt1_map[(s(pt[0]), s(pt[1]), s(pt[2]), s(pt[3]))] = s(pt[4])

    q_low = s(search).lower()
    items: List[Dict[str, Any]] = []
    for r in rows:
        cmp_v, brn_v, cno_v = s(r["CMPOM5"]), s(r["BRNOM5"]), s(r["CNOOM5"])
        cname, phone, tax_id = cache.customer_info(cmp_v, brn_v, cno_v)
        fcd = s(r["FCDOM5"])
        net_amt, down_amt = f(r["NETOM5"]), f(r["DWTOM5"])
        fin_amt = round(net_amt - down_amt, 2) if fcd else 0.0
        key = (i(r["YAROM5"]), cmp_v, brn_v, s(r["DCDOM5"]), i(r["ORDOM5"]))
        pur_inv = pt1_map.get((cmp_v, s(r["PRDOM5"]), s(r["COLOM5"]), s(r["SEROM5"])), "")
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
        }
        if q_low and q_low not in " ".join([
            item["approve_no"], item["order_no"], item["customer_code"], item["customer_name"],
            item["chassis_no"], item["engine_no"], item["finance_name"],
        ]).lower():
            continue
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

    q_low = s(search).lower()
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
        if q_low and q_low not in " ".join([
            item["doc_no"], item["order_no"], item["customer_name"],
            item["engine_no"], item["chassis_no"], item["inv_no"],
        ]).lower():
            continue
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
    limit: int,
):
    where = ["1=1"]
    params: Dict[str, Any] = {"limit": limit}
    cmp_c, brn_c = s(company_code), s(branch_code)
    if cmp_c and cmp_c.upper() != "ALL":
        where.append('TRIM(COALESCE("CMPAM4", \'\')) = :cmp')
        params["cmp"] = cmp_c
    if brn_c and brn_c.upper() != "ALL":
        where.append('TRIM(COALESCE("BRNAM4", \'\')) = :brn')
        params["brn"] = brn_c
    d_from, d_to = parse_dmy_to_ymd(date_from), parse_dmy_to_ymd(date_to)
    if d_from is not None:
        where.append('COALESCE("IDTAM4", 0) >= :d_from')
        params["d_from"] = d_from
    if d_to is not None:
        where.append('COALESCE("IDTAM4", 0) <= :d_to')
        params["d_to"] = d_to
    if s(cust_from):
        where.append('TRIM(COALESCE("CNOAM4", \'\')) >= :cf')
        params["cf"] = s(cust_from)
    if s(cust_to):
        where.append('TRIM(COALESCE("CNOAM4", \'\')) <= :ct')
        params["ct"] = s(cust_to)

    order_sql = '"CMPAM4","BRNAM4","DNOAM4","SEQAM4"' if sort_by == "2" else '"CMPAM4","BRNAM4","CNOAM4","DEPAM4","IDTAM4","DCDAM4","DNOAM4","SEQAM4"'
    am4_rows = db.execute(
        text(f"""
            SELECT "YARAM4","CMPAM4","BRNAM4","CNOAM4","DEPAM4","IDTAM4",
                   "DCDAM4","DNOAM4","SEQAM4","DDTAM4","ORDAM4","ATPAM4","AMTAM4"
            FROM iszdta."BIKAM4"
            WHERE {' AND '.join(where)}
            ORDER BY {order_sql}
            LIMIT :limit
        """),
        params,
    ).mappings().all()

    om5_map: Dict[tuple, Dict[str, Any]] = {}
    for om in db.execute(
        text('SELECT "YAROM5","CMPOM5","BRNOM5","DCDOM5","ORDOM5","APPOM5","APNOM5","APDOM5","DWTOM5" FROM iszdta."BIKOM5" WHERE COALESCE("SEQOM5",0)=0')
    ).mappings().all():
        om5_map[(i(om["YAROM5"]), s(om["CMPOM5"]), s(om["BRNOM5"]), s(om["DCDOM5"]), i(om["ORDOM5"]))] = dict(om)

    am5_by_ref: Dict[tuple, List[Dict[str, Any]]] = {}
    for a5 in db.execute(
        text("""
            SELECT "YARAM5","CMPAM5","BRNAM5","CNOAM5","RDCAM5","RDNAM5","RSQAM5",
                   "DCDAM5","DNOAM5","IDTAM5","CDTAM5","PAYAM5","BNKAM5","NTEAM5",
                   "NTPAM5","TYPAM5","ATPAM5","AMTAM5"
            FROM iszdta."BIKAM5"
            WHERE TRIM(COALESCE("DCDAM5",'')) <> '175'
        """)
    ).mappings().all():
        ref6 = s(a5["RDNAM5"])[:6].lstrip("0") or "0"
        k = (s(a5["CMPAM5"]), s(a5["BRNAM5"]), s(a5["CNOAM5"]), s(a5["RDCAM5"]), ref6)
        am5_by_ref.setdefault(k, []).append(dict(a5))

    am2_by_apn: Dict[tuple, List[Dict[str, Any]]] = {}
    for a2 in db.execute(
        text("""
            SELECT "CMPAM2","BRNAM2","RDCAM2","RDNAM2","RDTAM2",
                   "DCDAM2","DNOAM2","IDTAM2","CDTAM2","PAYAM2","BNKAM2","NTEAM2",
                   "NTPAM2","ATPAM2","AMTAM2"
            FROM iszdta."BIKAM2"
            WHERE TRIM(COALESCE("DCDAM2",'')) <> '175' AND TRIM(COALESCE("RDCAM2",'')) = '115'
        """)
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
        exclude_approved=True, sort_by=select, limit=limit,
    )
    q_low = s(search).lower()
    items: List[Dict[str, Any]] = []
    for r in am4_rows:
        cmp_v, brn_v, cno_v = s(r["CMPAM4"]), s(r["BRNAM4"]), s(r["CNOAM4"])
        dcd_v, dno_n, seq_n = s(r["DCDAM4"]), i(r["DNOAM4"]), i(r["SEQAM4"])
        om = om5_map.get((i(r["YARAM4"]), cmp_v, brn_v, dcd_v, dno_n))
        if om and s(om.get("APPOM5")) == "Y":
            continue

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
        if q_low and q_low not in " ".join([
            item["customer_code"], item["customer_name"], item["order_no"],
        ]).lower():
            continue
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
        exclude_approved=False, sort_by="1", limit=limit,
    )
    q_low = s(search).lower()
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
        if q_low and q_low not in " ".join([
            item["customer_code"], item["customer_name"], item["order_no"],
        ]).lower():
            continue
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
