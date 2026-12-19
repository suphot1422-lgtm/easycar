"""
Car Sales Reports — Batch B Service:
  - CRR270C: รายงานค่าคอมมิสชั่น ตามพนักงานขาย (BIKOM5 + BIKOT5 + CALCOM)
  - CRR280C: รายงานสถานะใบรับเงินล่วงหน้า ก่อนอนุมัติขาย (BIKRT4 + BIKOM5 + BIKST3 + BIKAM5/YM1/YM2)
  - CRR281C: รายงานสถานะใบรับเงินล่วงหน้า หลังอนุมัติขาย (BIKOM5 + BIKRT4)
  - CRR290C: รายงานตรวจสอบบันทึกการขายรถยนต์ (BIKOM5 + BIKCDE 'RP' + GSKAC1 + GSKGT1)
  - CRR200C: รายงานสถานะแคมเปญคงค้าง (BIKOM5 + BIKRT2/BIKRT4)
  - CRR330C: รายงานของแถมจากศูนย์บริการ / การจ่ายคูปอง (BIKCPN + BIKOM5)
"""
from typing import Any, Dict, List, Optional, Tuple
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.car_sales.crr_report_common import (
    CarLookupCache, apply_sql_search, f, fmt_doc, fmt_ymd, i, parse_dmy_to_ymd, s,
    sql_cust_search, sql_doc6, sql_salesman_search, sql_tr_name_search,
)

CALCOM_PREFIXES = {
    "RUA20", "RUA30", "RUC20", "RUC30", "RUE20", "RUE30",
    "RUD20", "RUD30", "RUF20", "RUF30", "RUG20", "RUG30",
    "RUQ20", "RUQ30", "RUR20", "RUR30", "RUS20", "RUS30",
}

COM_BUCKETS = {
    "COM-OUT": "com_out",
    "COM-SALE": "com_sale",
    "COM-LINE": "com_line",
    "COM-CAMP": "com_camp",
    "COM-DUMP": "com_dump",
    "COM-FIN.": "com_fin",
    "COM-TIS": "com_tis",
    "COM-SPEC": "com_spec",
    "COM-SSI": "com_ssi",
    "COM-TEAM": "com_team",
}


def list_crr270_commission(
    db: Session,
    *,
    company_code: Optional[str] = "99",
    branch_code: Optional[str] = None,
    department_code: Optional[str] = None,
    salesman_from: Optional[str] = None,
    salesman_to: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    option: str = "1",   # 1=ตามพนักงานขาย (รวมโบนัส CALCOM), 2=ตามเลขที่อนุมัติ
    select: str = "1",   # 1=แบบ 2 บรรทัด, 2=แบบ 1 บรรทัด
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
    if s(salesman_from) and s(salesman_from).isdigit():
        where.append('COALESCE("SMNOM5", 0) >= :sf')
        params["sf"] = int(s(salesman_from))
    if s(salesman_to) and s(salesman_to).isdigit():
        where.append('COALESCE("SMNOM5", 0) <= :st')
        params["st"] = int(s(salesman_to))

    apn_doc6 = sql_doc6('"APNOM5"')
    apply_sql_search(where, params, search, [
        *sql_salesman_search('"SMNOM5"'),
        f"LOWER({apn_doc6}) LIKE :q_like",
        *sql_cust_search('"CMPOM5"', '"BRNOM5"', '"CNOOM5"'),
        'LOWER(TRIM(COALESCE("SEROM5",\'\'))) LIKE :q_like',
        'LOWER(TRIM(COALESCE("PRDOM5",\'\'))) LIKE :q_like',
    ])

    order_sql = '"CMPOM5","BRNOM5","DCDOM5","APNOM5","APDOM5","SMNOM5"' if option == "2" else '"CMPOM5","BRNOM5","SMNOM5","APDOM5","DCDOM5","APNOM5"'
    rows = db.execute(
        text(f"""
            SELECT "YAROM5","CMPOM5","BRNOM5","DCDOM5","ORDOM5","ODTOM5",
                   "APNOM5","APDOM5","SMNOM5","CNOOM5","PRDOM5","STYOM5","SEROM5",
                   "QO1OM5","QO2OM5","STSOM5"
            FROM iszdta."BIKOM5"
            WHERE {' AND '.join(where)}
            ORDER BY {order_sql}
            LIMIT :limit
        """),
        params,
    ).mappings().all()

    # Load commission lines from BIKOT5 scoped to selected orders
    ot5_map: Dict[tuple, Dict[str, float]] = {}
    ord_vals = sorted({i(r["ORDOM5"]) for r in rows})
    if ord_vals:
        for ot in db.execute(
            text("""
                SELECT "YAROT5","CMPOT5","BRNOT5","DCDOT5","ORDOT5","FPDOT5","FU1OT5"
                FROM iszdta."BIKOT5"
                WHERE TRIM(COALESCE("STSOT5",'A')) = 'A'
                  AND UPPER(TRIM(COALESCE("FPDOT5",''))) LIKE 'COM-%'
                  AND "ORDOT5" = ANY(:ords)
            """),
            {"ords": ord_vals},
        ).mappings().all():
            key = (i(ot["YAROT5"]), s(ot["CMPOT5"]), s(ot["BRNOT5"]), s(ot["DCDOT5"]), i(ot["ORDOT5"]))
            fpd8 = s(ot["FPDOT5"])[:8].strip().upper()
            bucket = COM_BUCKETS.get(fpd8)
            if bucket:
                d = ot5_map.setdefault(key, {v: 0.0 for v in COM_BUCKETS.values()})
                d[bucket] = round(d[bucket] + f(ot["FU1OT5"]), 2)

    # CALCOM bonus per (CMP, BRN, SMN) when option == '1'
    calcom_bonus: Dict[tuple, float] = {}
    if option == "1":
        qty_by_smn: Dict[tuple, float] = {}
        for r in rows:
            if s(r["STSOM5"]) != "A":
                continue
            if s(r["PRDOM5"])[:5].upper() in CALCOM_PREFIXES:
                sk = (s(r["CMPOM5"]), s(r["BRNOM5"]), i(r["SMNOM5"]))
                qty_by_smn[sk] = qty_by_smn.get(sk, 0.0) + f(r["QO1OM5"]) + f(r["QO2OM5"])
        for sk, qty in qty_by_smn.items():
            if qty > 1:
                calcom_bonus[sk] = round((qty - 1.0) * 1000.0, 2)

    applied_bonus = set()
    items: List[Dict[str, Any]] = []
    for r in rows:
        cmp_v, brn_v, cno_v = s(r["CMPOM5"]), s(r["BRNOM5"]), s(r["CNOOM5"])
        smn_n = i(r["SMNOM5"])
        sk = (cmp_v, brn_v, smn_n)
        key = (i(r["YAROM5"]), cmp_v, brn_v, s(r["DCDOM5"]), i(r["ORDOM5"]))
        coms = dict(ot5_map.get(key, {v: 0.0 for v in COM_BUCKETS.values()}))
        row_bonus = 0.0
        if option == "1" and sk not in applied_bonus and coms["com_sale"] > 0:
            row_bonus = calcom_bonus.get(sk, 0.0)
            coms["com_sale"] = round(coms["com_sale"] + row_bonus, 2)
            applied_bonus.add(sk)
        com_other = round(coms["com_spec"] + coms["com_ssi"] + coms["com_team"], 2)

        # ALLAMT excludes COM-OUT per AS/400 CRR270.src
        all_amt = round(
            coms["com_sale"] + coms["com_line"] + coms["com_camp"] + coms["com_dump"]
            + coms["com_fin"] + coms["com_tis"] + com_other,
            2,
        )
        cname, _, _ = cache.customer_info(cmp_v, brn_v, cno_v)
        item = {
            "company_code": cmp_v,
            "branch_code": brn_v,
            "branch_name": cache.branch_name(cmp_v, brn_v),
            "salesman_code": str(smn_n) if smn_n else "",
            "salesman_name": cache.salesman_name(smn_n),
            "approve_no": fmt_doc(r["APNOM5"]),
            "approve_date": fmt_ymd(r["APDOM5"]),
            "customer_code": cno_v,
            "customer_name": cname,
            "product_code": s(r["PRDOM5"]),
            "product_name": cache.product_name(s(r["PRDOM5"])),
            "engine_no": s(r["STYOM5"]),
            "chassis_no": s(r["SEROM5"]),
            **coms,
            "com_other": com_other,
            "calcom_bonus": row_bonus,
            "total_comm": all_amt,
        }
        items.append(item)

    return {
        "total": len(items),
        "select": select,
        "items": items,
        "summary": {
            "total_units": len(items),
            "total_com_out": round(sum(x["com_out"] for x in items), 2),
            "total_com_sale": round(sum(x["com_sale"] for x in items), 2),
            "total_com_line": round(sum(x["com_line"] for x in items), 2),
            "total_com_camp": round(sum(x["com_camp"] for x in items), 2),
            "total_com_dump": round(sum(x["com_dump"] for x in items), 2),
            "total_com_fin": round(sum(x["com_fin"] for x in items), 2),
            "total_com_tis": round(sum(x["com_tis"] for x in items), 2),
            "total_com_spec": round(sum(x["com_spec"] for x in items), 2),
            "total_com_ssi": round(sum(x["com_ssi"] for x in items), 2),
            "total_com_team": round(sum(x["com_team"] for x in items), 2),
            "total_com_other": round(sum(x["com_other"] for x in items), 2),
            "total_calcom_bonus": round(sum(x["calcom_bonus"] for x in items), 2),
            "total_comm": round(sum(x["total_comm"] for x in items), 2),
        },
    }


def list_crr280_advance_before(
    db: Session,
    *,
    company_code: Optional[str] = "99",
    branch_code: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    as_of_date: Optional[str] = None,
    receive_type: Optional[str] = None,
    show_remark: bool = False,
    search: Optional[str] = None,
    limit: int = 2000,
) -> Dict[str, Any]:
    """CRR280C: เงินรับล่วงหน้าคงค้างก่อนอนุมัติขาย (BIKRT4 + BIKOM5 + BIKST3 + BIKAM5/YM1/YM2)."""
    cache = CarLookupCache(db)
    where = [
        "TRIM(COALESCE(r.\"STSRT4\", '')) <> 'S'",
        "TRIM(COALESCE(r.\"DCDRT4\", '')) NOT IN ('175','176','177')",
        'FLOOR(COALESCE(r."RDTRT4", 0) / 10000) >= 5',
        """NOT EXISTS (
            SELECT 1 FROM iszdta."BIKRT4" v
            WHERE TRIM(COALESCE(v."DCDRT4",'')) = '176'
              AND COALESCE(v."SEQRT4",0) = 1
              AND TRIM(COALESCE(v."STSRT4",'')) = 'S'
              AND TRIM(COALESCE(v."CMPRT4",'')) = TRIM(COALESCE(r."CMPRT4",''))
              AND TRIM(COALESCE(v."BRNRT4",'')) = TRIM(COALESCE(r."BRNRT4",''))
              AND COALESCE(v."DNORT4",0) = COALESCE(r."DNORT4",0)
              AND COALESCE(v."IDTRT4",0) = COALESCE(r."IDTRT4",0)
        )""",
    ]
    params: Dict[str, Any] = {"limit": limit}

    cmp_c, brn_c, rt = s(company_code), s(branch_code), s(receive_type)
    if cmp_c and cmp_c.upper() != "ALL":
        where.append('TRIM(COALESCE(r."CMPRT4", \'\')) = :cmp')
        params["cmp"] = cmp_c
    if brn_c and brn_c.upper() != "ALL":
        where.append('TRIM(COALESCE(r."BRNRT4", \'\')) = :brn')
        params["brn"] = brn_c
    if rt and rt.upper() != "ALL":
        where.append('TRIM(COALESCE(r."TYPRT4", \'\')) = :rt')
        params["rt"] = rt

    d_from, d_to, dod = parse_dmy_to_ymd(date_from), parse_dmy_to_ymd(date_to), parse_dmy_to_ymd(as_of_date)
    if d_from is not None:
        where.append('COALESCE(r."IDTRT4", 0) >= :d_from')
        params["d_from"] = d_from
    if d_to is not None:
        where.append('COALESCE(r."IDTRT4", 0) <= :d_to')
        params["d_to"] = d_to
    if dod is not None:
        where.append('COALESCE(r."IDTRT4", 0) <= :dod')
        params["dod"] = dod

    if dod is not None:
        app_cond = '(om."ORDOM5" IS NOT NULL AND (TRIM(COALESCE(om."APPOM5",\'\')) <> \'Y\' OR COALESCE(om."APDOM5",0) > :dod))'
    else:
        app_cond = '(om."ORDOM5" IS NOT NULL AND TRIM(COALESCE(om."APPOM5",\'\')) <> \'Y\')'
    where.append(f"""(
        (COALESCE(NULLIF(TRIM(COALESCE(r."STSRT4",'')),''),'A') = 'A' AND {app_cond})
        OR (TRIM(COALESCE(r."STSRT4",'')) = 'I' AND EXISTS (
            SELECT 1 FROM iszdta."BIKAM5" a5
            WHERE TRIM(COALESCE(a5."DCDAM5",'')) = '172'
              AND TRIM(COALESCE(a5."CMPAM5",'')) = TRIM(COALESCE(r."CMPRT4",''))
              AND TRIM(COALESCE(a5."BRNAM5",'')) = TRIM(COALESCE(r."BRNRT4",''))
              AND TRIM(COALESCE(a5."CNOAM5",'')) = TRIM(COALESCE(r."CNORT4",''))
              AND TRIM(COALESCE(a5."RDCAM5",'')) = TRIM(COALESCE(r."RDCRT4",''))
              AND COALESCE(NULLIF(LTRIM(SUBSTRING(TRIM(COALESCE(a5."RDNAM5",'')),1,6),'0'),''),'0') = CAST(CAST(COALESCE(r."RDNRT4",0) AS BIGINT) AS TEXT)
              AND COALESCE(a5."RDTAM5",0) = COALESCE(r."RDTRT4",0)
              AND COALESCE(a5."RSQAM5",0) = COALESCE(r."RSQRT4",0)
        ))
    )""")
    rdn_doc6 = sql_doc6('r."RDNRT4"')
    dno_doc6 = sql_doc6('r."DNORT4"')
    apply_sql_search(where, params, search, [
        *sql_cust_search('r."CMPRT4"', 'r."BRNRT4"', 'r."CNORT4"'),
        f"LOWER({rdn_doc6}) LIKE :q_like",
        f"LOWER({dno_doc6}) LIKE :q_like",
        *sql_salesman_search('om."SMNOM5"'),
        sql_tr_name_search('r."TYPRT4"'),
    ])

    rows = db.execute(
        text(f"""
            SELECT r."YARRT4",r."CMPRT4",r."BRNRT4",r."DCDRT4",r."DNORT4",r."SEQRT4",r."IDTRT4",
                   r."CNORT4",r."RDCRT4",r."RDNRT4",r."RDTRT4",r."RSQRT4",r."TYPRT4",r."AMTRT4",
                   r."STSRT4",r."NARRT4",om."SMNOM5"
            FROM iszdta."BIKRT4" r
            LEFT JOIN iszdta."BIKOM5" om
              ON COALESCE(om."SEQOM5",0) = 0
             AND COALESCE(om."YAROM5",0) = FLOOR(COALESCE(r."RDTRT4",0) / 10000)
             AND TRIM(COALESCE(om."CMPOM5",'')) = TRIM(COALESCE(r."CMPRT4",''))
             AND TRIM(COALESCE(om."BRNOM5",'')) = TRIM(COALESCE(r."BRNRT4",''))
             AND TRIM(COALESCE(om."DCDOM5",'')) = TRIM(COALESCE(r."RDCRT4",''))
             AND COALESCE(om."ORDOM5",0) = COALESCE(r."RDNRT4",0)
            WHERE {' AND '.join(where)}
            ORDER BY r."CMPRT4",r."BRNRT4",r."DCDRT4",r."DNORT4",r."SEQRT4"
            LIMIT :limit
        """),
        params,
    ).mappings().all()

    items: List[Dict[str, Any]] = []
    for r in rows:
        cmp_v, brn_v, cno_v = s(r["CMPRT4"]), s(r["BRNRT4"]), s(r["CNORT4"])
        dno_n, idt_n = i(r["DNORT4"]), i(r["IDTRT4"])
        sts = s(r["STSRT4"]) or "A"
        rdt_n, rdn_n = i(r["RDTRT4"]), i(r["RDNRT4"])
        smn_n = i(r["SMNOM5"])
        cname, phone, id_no = cache.customer_info(cmp_v, brn_v, cno_v)
        typ_c = s(r["TYPRT4"])
        item = {
            "company_code": cmp_v,
            "branch_code": brn_v,
            "branch_name": cache.branch_name(cmp_v, brn_v),
            "customer_code": cno_v,
            "customer_name": cname,
            "id_no": id_no,
            "phone": phone,
            "order_no": fmt_doc(rdn_n),
            "order_date": fmt_ymd(rdt_n),
            "salesman_code": str(smn_n) if smn_n else "",
            "salesman_name": cache.salesman_name(smn_n) if smn_n else "",
            "receipt_no": fmt_doc(dno_n),
            "receipt_date": fmt_ymd(idt_n),
            "receive_type_code": typ_c,
            "receive_type_name": cache.cde_name("TR", typ_c) or typ_c,
            "amount": round(f(r["AMTRT4"]), 2),
            "remark": s(r["NARRT4"]) if show_remark else "",
            "status": sts,
        }
        items.append(item)

    return {
        "total": len(items),
        "items": items,
        "summary": {
            "total_records": len(items),
            "total_amount": round(sum(x["amount"] for x in items), 2),
        },
    }


def list_crr281_advance_after(
    db: Session,
    *,
    company_code: Optional[str] = "99",
    branch_code: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    receive_type: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = 2000,
) -> Dict[str, Any]:
    """CRR281C: เงินรับล่วงหน้าหลังอนุมัติขาย (BIKOM5 INNER JOIN BIKRT4 by APDOM5)."""
    cache = CarLookupCache(db)
    where = [
        'COALESCE(m."SEQOM5", 0) = 0',
        'COALESCE(m."APDOM5", 0) > 0',
        "TRIM(COALESCE(r.\"DCDRT4\", '')) NOT IN ('175','176','177')",
        "COALESCE(NULLIF(TRIM(COALESCE(r.\"STSRT4\", '')), ''), 'A') = 'A'",
    ]
    params: Dict[str, Any] = {"limit": limit}

    cmp_c, brn_c, rt = s(company_code), s(branch_code), s(receive_type)
    if cmp_c and cmp_c.upper() != "ALL":
        where.append('TRIM(COALESCE(m."CMPOM5", \'\')) = :cmp')
        params["cmp"] = cmp_c
    if brn_c and brn_c.upper() != "ALL":
        where.append('TRIM(COALESCE(m."BRNOM5", \'\')) = :brn')
        params["brn"] = brn_c
    if rt and rt.upper() != "ALL":
        where.append('TRIM(COALESCE(r."TYPRT4", \'\')) = :rt')
        params["rt"] = rt
    d_from, d_to = parse_dmy_to_ymd(date_from), parse_dmy_to_ymd(date_to)
    if d_from is not None:
        where.append('COALESCE(m."APDOM5", 0) >= :d_from')
        params["d_from"] = d_from
    if d_to is not None:
        where.append('COALESCE(m."APDOM5", 0) <= :d_to')
        params["d_to"] = d_to

    apn_doc6 = sql_doc6('m."APNOM5"')
    rdn_doc6 = sql_doc6('r."RDNRT4"')
    dno_doc6 = sql_doc6('r."DNORT4"')
    apply_sql_search(where, params, search, [
        f"LOWER({apn_doc6}) LIKE :q_like",
        f"LOWER({rdn_doc6}) LIKE :q_like",
        f"LOWER({dno_doc6}) LIKE :q_like",
        *sql_cust_search('m."CMPOM5"', 'm."BRNOM5"', 'r."CNORT4"'),
        *sql_salesman_search('m."SMNOM5"'),
    ])

    rows = db.execute(
        text(f"""
            SELECT m."CMPOM5",m."BRNOM5",m."APNOM5",m."APDOM5",m."SMNOM5",
                   r."CNORT4",r."RDNRT4",r."RDTRT4",r."DNORT4",r."IDTRT4",
                   r."TYPRT4",r."AMTRT4"
            FROM iszdta."BIKOM5" m
            INNER JOIN iszdta."BIKRT4" r
              ON TRIM(COALESCE(r."CMPRT4",'')) = TRIM(COALESCE(m."CMPOM5",''))
             AND TRIM(COALESCE(r."BRNRT4",'')) = TRIM(COALESCE(m."BRNOM5",''))
             AND TRIM(COALESCE(r."CNORT4",'')) = TRIM(COALESCE(m."CNOOM5",''))
             AND TRIM(COALESCE(r."RDCRT4",'')) = TRIM(COALESCE(m."DCDOM5",''))
             AND COALESCE(r."RDNRT4",0) = COALESCE(m."ORDOM5",0)
             AND COALESCE(r."RDTRT4",0) = COALESCE(m."ODTOM5",0)
            WHERE {' AND '.join(where)}
            ORDER BY m."CMPOM5",m."BRNOM5",m."APDOM5",m."APNOM5",r."DNORT4"
            LIMIT :limit
        """),
        params,
    ).mappings().all()

    items: List[Dict[str, Any]] = []
    for r in rows:
        cmp_v, brn_v, cno_v = s(r["CMPOM5"]), s(r["BRNOM5"]), s(r["CNORT4"])
        cname, phone, id_no = cache.customer_info(cmp_v, brn_v, cno_v)
        typ_c = s(r["TYPRT4"])
        item = {
            "company_code": cmp_v,
            "branch_code": brn_v,
            "branch_name": cache.branch_name(cmp_v, brn_v),
            "approve_no": fmt_doc(r["APNOM5"]),
            "approve_date": fmt_ymd(r["APDOM5"]),
            "customer_code": cno_v,
            "customer_name": cname,
            "id_no": id_no,
            "phone": phone,
            "order_no": fmt_doc(r["RDNRT4"]),
            "order_date": fmt_ymd(r["RDTRT4"]),
            "salesman_code": str(i(r["SMNOM5"])) if i(r["SMNOM5"]) else "",
            "salesman_name": cache.salesman_name(r["SMNOM5"]),
            "receipt_no": fmt_doc(r["DNORT4"]),
            "receipt_date": fmt_ymd(r["IDTRT4"]),
            "receive_type_code": typ_c,
            "receive_type_name": cache.cde_name("TR", typ_c) or typ_c,
            "amount": round(f(r["AMTRT4"]), 2),
        }
        items.append(item)

    return {
        "total": len(items),
        "items": items,
        "summary": {
            "total_records": len(items),
            "total_amount": round(sum(x["amount"] for x in items), 2),
        },
    }


def list_crr290_cross_check(
    db: Session,
    *,
    company_code: Optional[str] = "99",
    branch_code: Optional[str] = None,
    year_code: Optional[str] = None,
    order_from: Optional[str] = None,
    order_to: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = 200,
) -> Dict[str, Any]:
    """CRR290C: ตรวจสอบการบันทึกบัญชีขายรถแยกตามใบจอง (BIKCDE 'RP' + GSKAC1 + GSKGT1 3 ขั้น)."""
    cache = CarLookupCache(db)
    where = ['COALESCE("SEQOM5", 0) = 0']
    params: Dict[str, Any] = {"limit": limit}

    cmp_c, brn_c = s(company_code), s(branch_code)
    if cmp_c and cmp_c.upper() != "ALL":
        where.append('TRIM(COALESCE("CMPOM5", \'\')) = :cmp')
        params["cmp"] = cmp_c
    if brn_c and brn_c.upper() != "ALL":
        where.append('TRIM(COALESCE("BRNOM5", \'\')) = :brn')
        params["brn"] = brn_c
    if s(year_code) and s(year_code).isdigit():
        where.append('COALESCE("YAROM5", 0) = :yr')
        params["yr"] = int(s(year_code))
    if s(order_from) and s(order_from).isdigit():
        where.append('COALESCE("ORDOM5", 0) >= :of')
        params["of"] = int(s(order_from))
    if s(order_to) and s(order_to).isdigit():
        where.append('COALESCE("ORDOM5", 0) <= :ot')
        params["ot"] = int(s(order_to))

    ord_doc6 = sql_doc6('"ORDOM5"')
    apply_sql_search(where, params, search, [
        f"LOWER({ord_doc6}) LIKE :q_like",
        *sql_cust_search('"CMPOM5"', '"BRNOM5"', '"CNOOM5"'),
        'LOWER(TRIM(COALESCE("STYOM5",\'\'))) LIKE :q_like',
    ])

    orders = db.execute(
        text(f"""
            SELECT "YAROM5","CMPOM5","BRNOM5","DCDOM5","ORDOM5","ODTOM5",
                   "CNOOM5","STYOM5","APNOM5","APDOM5"
            FROM iszdta."BIKOM5"
            WHERE {' AND '.join(where)}
            ORDER BY "YAROM5","CMPOM5","BRNOM5","ORDOM5"
            LIMIT :limit
        """),
        params,
    ).mappings().all()

    rp_rows = db.execute(
        text("""
            SELECT TRIM("CNOCDE") AS seq, TRIM(COALESCE("TNMCDE",'')) AS label,
                   TRIM(COALESCE("ENMCDE",'')) AS acc_code
            FROM iszdta."BIKCDE"
            WHERE TRIM("FMTCDE")='1' AND TRIM("CIDCDE")='RP'
            ORDER BY TRIM("CNOCDE")
        """)
    ).mappings().all()

    ac1_map: Dict[Tuple[str, str], str] = {}
    for a in db.execute(
        text("""
            SELECT TRIM("CMPAC1"),
                   TRIM("AGPAC1")||TRIM("ASGAC1")||TRIM("ATPAC1")||TRIM("ARNAC1") AS acc,
                   TRIM(COALESCE("TNMAC1", COALESCE("ENMAC1",''))) AS nm
            FROM iszdta."GSKAC1"
        """)
    ).fetchall():
        ac1_map[(s(a[0]), s(a[1]))] = s(a[2])

    # Scope BIKRT4, BIKRT2, and GSKGT1 to selected orders
    cmp_vals = sorted({s(o["CMPOM5"]) for o in orders})
    brn_vals = sorted({s(o["BRNOM5"]) for o in orders})
    ord_vals = sorted({i(o["ORDOM5"]) for o in orders})
    apn_vals = sorted({str(i(o["APNOM5"])) for o in orders if i(o["APNOM5"]) > 0})

    rt4_by_ord: Dict[tuple, set] = {}
    gl_dnos = {i(o["APNOM5"]) for o in orders if i(o["APNOM5"]) > 0}
    gl_yars = {i(o["APDOM5"]) // 10000 for o in orders if i(o["APNOM5"]) > 0}
    if orders:
        for r4 in db.execute(
            text("""
                SELECT "CMPRT4","BRNRT4","RDCRT4","RDNRT4","RDTRT4","YARRT4","RGCRT4","RGDRT4"
                FROM iszdta."BIKRT4"
                WHERE COALESCE("RGDRT4",0) > 0
                  AND TRIM(COALESCE("CMPRT4",'')) = ANY(:cmps)
                  AND TRIM(COALESCE("BRNRT4",'')) = ANY(:brns)
                  AND COALESCE("RDNRT4",0) = ANY(:ords)
            """),
            {"cmps": cmp_vals, "brns": brn_vals, "ords": ord_vals},
        ).fetchall():
            k = (s(r4[0]), s(r4[1]), s(r4[2]), i(r4[3]), i(r4[4]))
            rt4_by_ord.setdefault(k, set()).add((i(r4[5]), s(r4[0]), s(r4[1]), s(r4[6]), i(r4[7])))
            gl_yars.add(i(r4[5])); gl_dnos.add(i(r4[7]))

    rt2_by_apn: Dict[tuple, set] = {}
    if apn_vals:
        for r2 in db.execute(
            text("""
                SELECT "CMPRT2","BRNRT2","RDNRT2","RDTRT2","IDTRT2","RGCRT2","RGDRT2"
                FROM iszdta."BIKRT2"
                WHERE TRIM(COALESCE("DCDRT2",''))='171' AND TRIM(COALESCE("RDCRT2",''))='115' AND COALESCE("RGDRT2",0)>0
                  AND TRIM(COALESCE("CMPRT2",'')) = ANY(:cmps)
                  AND TRIM(COALESCE("BRNRT2",'')) = ANY(:brns)
                  AND COALESCE(NULLIF(LTRIM(SUBSTRING(TRIM(COALESCE("RDNRT2",'')),1,6),'0'),''),'0') = ANY(:apns)
            """),
            {"cmps": cmp_vals, "brns": brn_vals, "apns": apn_vals},
        ).fetchall():
            apn6 = s(r2[2])[:6].lstrip("0") or "0"
            k = (s(r2[0]), s(r2[1]), apn6, i(r2[3]))
            rt2_by_apn.setdefault(k, set()).add((i(r2[4]) // 10000, s(r2[0]), s(r2[1]), s(r2[5]), i(r2[6])))
            gl_yars.add(i(r2[4]) // 10000); gl_dnos.add(i(r2[6]))

    # Load GSKGT1 scoped by selected orders' GL doc keys
    gt1_by_doc: Dict[tuple, List[Tuple[str, str, float, str]]] = {}
    if gl_dnos and gl_yars:
        for g in db.execute(
            text("""
                SELECT "YARGT1","CMPGT1","BRNGT1","DCDGT1","DNOGT1",
                       TRIM(COALESCE("AGPGT1",''))||TRIM(COALESCE("ASGGT1",''))||
                       TRIM(COALESCE("ATPGT1",''))||TRIM(COALESCE("ARNGT1",'')) AS acc,
                       TRIM(COALESCE("DCRGT1",'')) AS dcr,
                       COALESCE("AMTGT1",0) AS amt,
                       TRIM(COALESCE("PFXGT1",'')) AS pfx
                FROM iszdta."GSKGT1"
                WHERE TRIM(COALESCE("CMPGT1",'')) = ANY(:cmps)
                  AND TRIM(COALESCE("BRNGT1",'')) = ANY(:brns)
                  AND COALESCE("YARGT1",0) = ANY(:yars)
                  AND COALESCE("DNOGT1",0) = ANY(:dnos)
            """),
            {"cmps": cmp_vals, "brns": brn_vals, "yars": sorted(gl_yars), "dnos": sorted(gl_dnos)},
        ).fetchall():
            k = (i(g[0]), s(g[1]), s(g[2]), s(g[3]), i(g[4]))
            gt1_by_doc.setdefault(k, []).append((s(g[5]), s(g[6]), f(g[7]), s(g[8])))

    def _sum_gl(doc_keys: List[tuple], waccd: str) -> Tuple[float, float, str]:
        dr, cr, pfx_set = 0.0, 0.0, set()
        exact = len(waccd) > 4
        for dk in doc_keys:
            for acc, dcr, amt, pfx in gt1_by_doc.get(dk, []):
                if (exact and acc == waccd) or (not exact and acc[:4] == waccd[:4]):
                    if dcr == "D":
                        dr += amt
                    else:
                        cr += amt
                    if pfx:
                        pfx_set.add(pfx)
        pfx_out = "" if not pfx_set else (next(iter(pfx_set)) if len(pfx_set) == 1 else "Error")
        return (round(dr, 2), round(cr, 2), pfx_out)

    items: List[Dict[str, Any]] = []
    for o in orders:
        cmp_v, brn_v, cno_v = s(o["CMPOM5"]), s(o["BRNOM5"]), s(o["CNOOM5"])
        cname, _, _ = cache.customer_info(cmp_v, brn_v, cno_v)
        ord_no_str = fmt_doc(o["ORDOM5"])

        bef_keys = list(rt4_by_ord.get((cmp_v, brn_v, s(o["DCDOM5"]), i(o["ORDOM5"]), i(o["ODTOM5"])), set()))
        apn_n, apd_n = i(o["APNOM5"]), i(o["APDOM5"])
        app_keys = [(apd_n // 10000, cmp_v, brn_v, "416", apn_n)] if apn_n > 0 else []
        aft_keys = list(rt2_by_apn.get((cmp_v, brn_v, str(apn_n), apd_n), set())) if apn_n > 0 else []

        lines: List[Dict[str, Any]] = []
        tot_bef_dr = tot_bef_cr = tot_app_dr = tot_app_cr = tot_aft_dr = tot_aft_cr = 0.0
        for rp in rp_rows:
            waccd = s(rp["acc_code"])
            if not waccd or waccd.upper() == "LINE":
                continue
            b_dr, b_cr, p1 = _sum_gl(bef_keys, waccd)
            a_dr, a_cr, p2 = _sum_gl(app_keys, waccd)
            f_dr, f_cr, p3 = _sum_gl(aft_keys, waccd)
            if b_dr == 0 and b_cr == 0 and a_dr == 0 and a_cr == 0 and f_dr == 0 and f_cr == 0:
                continue
            var = round((b_dr - b_cr) + (a_dr - a_cr) + (f_dr - f_cr), 2)
            pfxs = {p for p in (p1, p2, p3) if p}
            pfx = "Error" if ("Error" in pfxs or len(pfxs) > 1) else (next(iter(pfxs)) if pfxs else "")
            fmt_acc = f"{waccd[0]}-{waccd[1]}-{waccd[2:4]}-{waccd[4:]}" if len(waccd) > 4 else waccd
            lines.append({
                "account_code": fmt_acc,
                "account_name": ac1_map.get((cmp_v, waccd)) or s(rp["label"]),
                "prefix": pfx,
                "bef_dr": b_dr, "bef_cr": b_cr,
                "app_dr": a_dr, "app_cr": a_cr,
                "aft_dr": f_dr, "aft_cr": f_cr,
                "balance": var,
            })
            tot_bef_dr += b_dr; tot_bef_cr += b_cr
            tot_app_dr += a_dr; tot_app_cr += a_cr
            tot_aft_dr += f_dr; tot_aft_cr += f_cr

        tot_var = round((tot_bef_dr - tot_bef_cr) + (tot_app_dr - tot_app_cr) + (tot_aft_dr - tot_aft_cr), 2)
        items.append({
            "year_code": str(i(o["YAROM5"])),
            "company_code": cmp_v,
            "branch_code": brn_v,
            "branch_name": cache.branch_name(cmp_v, brn_v),
            "order_no": ord_no_str,
            "order_date": fmt_ymd(o["ODTOM5"]),
            "approve_no": fmt_doc(apn_n),
            "approve_date": fmt_ymd(apd_n),
            "customer_code": cno_v,
            "customer_name": cname,
            "engine_no": s(o["STYOM5"]),
            "bef_dr": round(tot_bef_dr, 2), "bef_cr": round(tot_bef_cr, 2),
            "app_dr": round(tot_app_dr, 2), "app_cr": round(tot_app_cr, 2),
            "aft_dr": round(tot_aft_dr, 2), "aft_cr": round(tot_aft_cr, 2),
            "balance": tot_var,
            "line_count": len(lines),
            "lines": lines,
        })

    return {
        "total": len(items),
        "items": items,
        "summary": {
            "total_orders": len(items),
            "total_bef_dr": round(sum(x["bef_dr"] for x in items), 2),
            "total_app_dr": round(sum(x["app_dr"] for x in items), 2),
            "total_aft_dr": round(sum(x["aft_dr"] for x in items), 2),
            "total_balance": round(sum(x["balance"] for x in items), 2),
        },
    }


def list_crr200_campaign_outstanding(
    db: Session,
    *,
    company_code: Optional[str] = "99",
    branch_code: Optional[str] = None,
    as_of_date: Optional[str] = None,
    select: str = "1",   # 1=ประกันแถมก่อนอนุมัติ, 2=ประกันแถมหลังอนุมัติ, 3=แคมเปญอื่นๆ
    search: Optional[str] = None,
    limit: int = 2000,
) -> Dict[str, Any]:
    """CRR200C: รายงานสถานะแคมเปญคงค้าง (BIKOM5 SEQ<>0 + BIKRT2/BIKRT4)."""
    cache = CarLookupCache(db)
    where = ['COALESCE(o."SEQOM5", 0) <> 0']
    params: Dict[str, Any] = {"limit": limit}

    cmp_c, brn_c = s(company_code), s(branch_code)
    if cmp_c and cmp_c.upper() != "ALL":
        where.append('TRIM(COALESCE(o."CMPOM5", \'\')) = :cmp')
        params["cmp"] = cmp_c
    if brn_c and brn_c.upper() != "ALL":
        where.append('TRIM(COALESCE(o."BRNOM5", \'\')) = :brn')
        params["brn"] = brn_c

    end_dte = parse_dmy_to_ymd(as_of_date)
    if end_dte is not None:
        params["end_dte"] = end_dte

    if select in ("1", "2"):
        where.append("UPPER(SUBSTRING(TRIM(COALESCE(o.\"FPDOM5\",'')),1,7)) IN ('PD-0001','PD-0002')")
        r2_dt = 'AND COALESCE(r2."IDTRT2",0) <= :end_dte' if end_dte is not None else ""
        where.append(f"""NOT EXISTS (
            SELECT 1 FROM iszdta."BIKRT2" r2
            WHERE TRIM(COALESCE(r2."RDCRT2",'')) = '115'
              AND TRIM(COALESCE(r2."CMPRT2",'')) = TRIM(COALESCE(o."CMPOM5",''))
              AND TRIM(COALESCE(r2."BRNRT2",'')) = TRIM(COALESCE(o."BRNOM5",''))
              AND COALESCE(NULLIF(LTRIM(SUBSTRING(TRIM(COALESCE(r2."RDNRT2",'')),1,6),'0'),''),'0') = CAST(CAST(COALESCE(o."APNOM5",0) AS BIGINT) AS TEXT)
              AND COALESCE(r2."IDTRT2",0) > 0 {r2_dt}
        )""")
        if select == "1":
            where.append('(COALESCE(o."APDOM5",0) = 0 OR COALESCE(o."APDOM5",0) > :end_dte)' if end_dte is not None else 'COALESCE(o."APDOM5",0) = 0')
        else:
            where.append('(COALESCE(o."APDOM5",0) > 0 AND COALESCE(o."APDOM5",0) <= :end_dte)' if end_dte is not None else 'COALESCE(o."APDOM5",0) > 0')
    else:
        if end_dte is not None:
            where.append('COALESCE(o."ODTOM5",0) <= :end_dte')
        where.append("UPPER(SUBSTRING(TRIM(COALESCE(o.\"FPDOM5\",'')),1,7)) NOT IN ('PD-0001','PD-0002')")
        where.append("""EXISTS (
            SELECT 1 FROM iszdta."BIKCDE" tr
            WHERE TRIM(tr."FMTCDE")='1' AND TRIM(tr."CIDCDE")='TR'
              AND TRIM(tr."CNOCDE") = TRIM(COALESCE(o."ABBOM5",''))
              AND TRIM(COALESCE(tr."ABBCDE",'')) = 'CPN'
        )""")
        r4_cond = "(TRIM(COALESCE(r4.\"CPSRT4\",'')) <> 'CPN' OR COALESCE(r4.\"IDTRT4\",0) <= :end_dte)" if end_dte is not None else "1=1"
        where.append(f"""NOT EXISTS (
            SELECT 1 FROM iszdta."BIKRT4" r4
            WHERE COALESCE(r4."RDTRT4",0) = COALESCE(o."ODTOM5",0)
              AND TRIM(COALESCE(r4."CMPRT4",'')) = TRIM(COALESCE(o."CMPOM5",''))
              AND TRIM(COALESCE(r4."BRNRT4",'')) = TRIM(COALESCE(o."BRNOM5",''))
              AND TRIM(COALESCE(r4."CNORT4",'')) = TRIM(COALESCE(o."CNOOM5",''))
              AND TRIM(COALESCE(r4."RDCRT4",'')) = TRIM(COALESCE(o."DCDOM5",''))
              AND COALESCE(r4."RDNRT4",0) = COALESCE(o."ORDOM5",0)
              AND TRIM(COALESCE(r4."TYPRT4",'')) = TRIM(COALESCE(o."ABBOM5",''))
              AND {r4_cond}
        )""")

    ord_doc6 = sql_doc6('o."ORDOM5"')
    apply_sql_search(where, params, search, [
        f"LOWER({ord_doc6}) LIKE :q_like",
        *sql_cust_search('o."CMPOM5"', 'o."BRNOM5"', 'o."CNOOM5"'),
        'LOWER(TRIM(COALESCE(o."FPDOM5",\'\'))) LIKE :q_like',
        'LOWER(TRIM(COALESCE(o."SEROM5",\'\'))) LIKE :q_like',
        """EXISTS (SELECT 1 FROM iszdta."BIKPM1" pm
            WHERE TRIM(pm."ITNPM1") = TRIM(COALESCE(o."FPDOM5",''))
              AND LOWER(TRIM(COALESCE(pm."TN1PM1", COALESCE(pm."EN1PM1",'')))) LIKE :q_like)""",
    ])

    rows = db.execute(
        text(f"""
            SELECT o."YAROM5",o."CMPOM5",o."BRNOM5",o."DCDOM5",o."ORDOM5",o."ODTOM5",o."SEQOM5",
                   o."CNOOM5",o."PRDOM5",o."COLOM5",o."STYOM5",o."SEROM5",o."APNOM5",o."APDOM5",
                   o."FPDOM5",o."FQ1OM5",o."FU1OM5",o."FQ2OM5",o."FU2OM5",o."ABBOM5"
            FROM iszdta."BIKOM5" o
            WHERE {' AND '.join(where)}
            ORDER BY o."CMPOM5",o."BRNOM5",o."ODTOM5",o."DCDOM5",o."ORDOM5",o."SEQOM5"
            LIMIT :limit
        """),
        params,
    ).mappings().all()

    items: List[Dict[str, Any]] = []
    for r in rows:
        cmp_v, brn_v, cno_v = s(r["CMPOM5"]), s(r["BRNOM5"]), s(r["CNOOM5"])
        apd_n, apn_n, odt_n = i(r["APDOM5"]), i(r["APNOM5"]), i(r["ODTOM5"])

        fq1, fu1, fq2, fu2 = f(r["FQ1OM5"]), f(r["FU1OM5"]), f(r["FQ2OM5"]), f(r["FU2OM5"])
        qty = round(fq1 + fq2, 2)
        unit_price = fu1 if fu1 != 0 else fu2
        amount = round(fq1 * fu1 + fq2 * fu2, 2)
        cname, _, _ = cache.customer_info(cmp_v, brn_v, cno_v)
        fpd = s(r["FPDOM5"])
        item = {
            "company_code": cmp_v,
            "branch_code": brn_v,
            "branch_name": cache.branch_name(cmp_v, brn_v),
            "order_no": fmt_doc(r["ORDOM5"]),
            "order_date": fmt_ymd(odt_n),
            "approve_no": fmt_doc(apn_n),
            "approve_date": fmt_ymd(apd_n),
            "customer_code": cno_v,
            "customer_name": cname,
            "product_code": s(r["PRDOM5"]),
            "product_name": cache.product_name(s(r["PRDOM5"])),
            "color_name": cache.cde_name("IC", s(r["COLOM5"])) or s(r["COLOM5"]),
            "engine_no": s(r["STYOM5"]),
            "chassis_no": s(r["SEROM5"]),
            "campaign_code": fpd,
            "campaign_name": cache.product_name(fpd) or fpd,
            "qty": qty,
            "unit_price": round(unit_price, 2),
            "amount": amount,
        }
        items.append(item)

    return {
        "total": len(items),
        "items": items,
        "summary": {
            "total_records": len(items),
            "total_qty": round(sum(x["qty"] for x in items), 2),
            "total_amount": round(sum(x["amount"] for x in items), 2),
        },
    }


def list_crr330_coupon_payment(
    db: Session,
    *,
    company_code: Optional[str] = "99",
    branch_code: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    engine_no: Optional[str] = None,
    select: str = "1",   # 1=เรียงตามเลขที่คูปอง, 2=เรียงตามแผนก
    search: Optional[str] = None,
    limit: int = 2000,
) -> Dict[str, Any]:
    """CRR330C: รายงานการจ่ายคูปอง/ของแถมจากศูนย์บริการ (BIKCPN + BIKOM5)."""
    cache = CarLookupCache(db)
    where = ["1=1"]
    params: Dict[str, Any] = {"limit": limit}

    cmp_c, brn_c = s(company_code), s(branch_code)
    if cmp_c and cmp_c.upper() != "ALL":
        where.append('TRIM(COALESCE("CMPCPN", \'\')) = :cmp')
        params["cmp"] = cmp_c
    if brn_c and brn_c.upper() != "ALL":
        where.append('TRIM(COALESCE("BRNCPN", \'\')) = :brn')
        params["brn"] = brn_c
    d_from, d_to = parse_dmy_to_ymd(date_from), parse_dmy_to_ymd(date_to)
    if d_from is not None:
        where.append('COALESCE("DATCPN", 0) >= :d_from')
        params["d_from"] = d_from
    if d_to is not None:
        where.append('COALESCE("DATCPN", 0) <= :d_to')
        params["d_to"] = d_to
    if s(engine_no):
        where.append('UPPER(TRIM(COALESCE("STYCPN", \'\'))) LIKE :eng')
        params["eng"] = f"%{s(engine_no).upper()}%"

    ord_doc6 = sql_doc6('"ORDCPN"')
    apply_sql_search(where, params, search, [
        'LOWER(TRIM(COALESCE("DNOCPN",\'\'))) LIKE :q_like',
        f"LOWER({ord_doc6}) LIKE :q_like",
        *sql_cust_search('"CMPCPN"', '"BRNCPN"', '"CNOCPN"'),
        'LOWER(TRIM(COALESCE("SERCPN",\'\'))) LIKE :q_like',
        'LOWER(TRIM(COALESCE("STYCPN",\'\'))) LIKE :q_like',
        """EXISTS (SELECT 1 FROM iszdta."BIKCDE" dp
            WHERE TRIM(dp."FMTCDE")='1' AND TRIM(dp."CIDCDE")='DP'
              AND TRIM(dp."CNOCDE")=TRIM(COALESCE("DEPCPN",''))
              AND LOWER(TRIM(COALESCE(dp."TNMCDE",''))) LIKE :q_like)""",
    ])

    order_sql = '"CMPCPN","BRNCPN","DEPCPN","DNOCPN"' if select == "2" else '"CMPCPN","BRNCPN","DNOCPN"'
    rows = db.execute(
        text(f"""
            SELECT "CMPCPN","BRNCPN","DCDCPN","ORDCPN","ODTCPN","DEPCPN",
                   "CNOCPN","SERCPN","STYCPN","FPDCPN","FQ1CPN","FU1CPN",
                   "DNOCPN","DATCPN","STSCPN"
            FROM iszdta."BIKCPN"
            WHERE {' AND '.join(where)}
            ORDER BY {order_sql}
            LIMIT :limit
        """),
        params,
    ).mappings().all()

    om5_map: Dict[tuple, Tuple[int, int]] = {}
    ord_vals = sorted({i(r["ORDCPN"]) for r in rows if i(r["ORDCPN"]) > 0})
    if ord_vals:
        for om in db.execute(
            text("""
                SELECT "YAROM5","CMPOM5","BRNOM5","DCDOM5","ORDOM5","APNOM5","APDOM5"
                FROM iszdta."BIKOM5"
                WHERE COALESCE("SEQOM5",0)=0 AND "ORDOM5" = ANY(:ords)
            """),
            {"ords": ord_vals},
        ).fetchall():
            om5_map[(i(om[0]), s(om[1]), s(om[2]), s(om[3]), i(om[4]))] = (i(om[5]), i(om[6]))

    items: List[Dict[str, Any]] = []
    for r in rows:
        cmp_v, brn_v, cno_v = s(r["CMPCPN"]), s(r["BRNCPN"]), s(r["CNOCPN"])
        odt_n = i(r["ODTCPN"])
        apn_n, apd_n = om5_map.get((odt_n // 10000, cmp_v, brn_v, s(r["DCDCPN"]), i(r["ORDCPN"])), (0, 0))
        cname, _, _ = cache.customer_info(cmp_v, brn_v, cno_v)
        qty, price = f(r["FQ1CPN"]), f(r["FU1CPN"])
        amt = round(qty * price, 2)
        dep_c = s(r["DEPCPN"])
        item = {
            "company_code": cmp_v,
            "branch_code": brn_v,
            "branch_name": cache.branch_name(cmp_v, brn_v),
            "department_code": dep_c,
            "department_name": cache.cde_name("DP", dep_c) or dep_c,
            "coupon_no": s(r["DNOCPN"]),
            "coupon_date": fmt_ymd(r["DATCPN"]),
            "order_no": fmt_doc(r["ORDCPN"]),
            "order_date": fmt_ymd(odt_n),
            "approve_no": fmt_doc(apn_n),
            "approve_date": fmt_ymd(apd_n),
            "customer_code": cno_v,
            "customer_name": cname,
            "chassis_no": s(r["SERCPN"]),
            "engine_no": s(r["STYCPN"]),
            "item_code": s(r["FPDCPN"]),
            "item_name": cache.product_name(s(r["FPDCPN"])) or s(r["FPDCPN"]),
            "qty": qty,
            "unit_price": price,
            "amount": amt,
            "status": s(r["STSCPN"]) or "A",
        }
        items.append(item)

    return {
        "total": len(items),
        "items": items,
        "summary": {
            "total_records": len(items),
            "total_qty": round(sum(x["qty"] for x in items), 2),
            "total_amount": round(sum(x["amount"] for x in items), 2),
        },
    }
