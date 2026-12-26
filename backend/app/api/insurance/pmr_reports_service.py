"""
PMR110-PMR150 & PMQ110 Service — รายงานและสอบถาม ระบบติดตามต่อประกัน (PMTSRC)
Blueprint: AS/400 ISZLIB/PMTSRC (PMR110, PMR120, PMR130, PMR140, PMR150, PMQ110)
"""
from typing import Any, Dict, List, Optional
from sqlalchemy import text
from sqlalchemy.orm import Session
from .pmm110_service import STATUS_LABELS, _fmt_yymmdd_to_ddmmyy, _parse_ddmmyy_to_yymmdd


def _resolve_customer(db: Session, cno: str, cm1_name: str = "") -> tuple[str, str]:
    cno = (cno or "").strip()
    if cno.startswith("1") and len(cno) >= 2 and cno[1:].isdigit():
        m = db.execute(
            text('SELECT TRIM(COALESCE("FNMMAS", \'\')) AS f, TRIM(COALESCE("LNMMAS", \'\')) AS l, TRIM(COALESCE("PHNMAS", \'\')) AS ph FROM iszdta."BIKMAS" WHERE "EPNMAS" = :epn LIMIT 1'),
            {"epn": int(cno[1:])},
        ).mappings().first()
        if m:
            return f"{m['f']} {m['l']}".strip() or cm1_name or cno, m["ph"]
    return cm1_name or cno, ""


def get_pmr110_report(
    db: Session,
    company_code: str = "99",
    branch_code: str = "ALL",
    from_date: Optional[str] = None,
    to_date: Optional[str] = None,
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """PMR110 — รายงานข้อมูลประกันภัย (รถใหม่) ตามใบกำกับภาษีขาย (BIKOM5 SEQOM5=0)."""
    conds = ['COALESCE(o."SEQOM5", 0) = 0']
    params: Dict[str, Any] = {}
    if company_code and company_code != "ALL":
        conds.append('TRIM(COALESCE(o."CMPOM5", \'\')) = :cmp')
        params["cmp"] = company_code.strip()
    if branch_code and branch_code != "ALL":
        conds.append('TRIM(COALESCE(o."BRNOM5", \'\')) = :brn')
        params["brn"] = branch_code.strip()
    f_ymd = _parse_ddmmyy_to_yymmdd(from_date)
    t_ymd = _parse_ddmmyy_to_yymmdd(to_date)
    if f_ymd > 0:
        conds.append('COALESCE(o."APDOM5", 0) >= :fdt')
        params["fdt"] = f_ymd
    if t_ymd > 0:
        conds.append('COALESCE(o."APDOM5", 0) <= :tdt')
        params["tdt"] = t_ymd

    rows = db.execute(
        text(f'''
            SELECT
                TRIM(COALESCE(o."CMPOM5", '')) AS cmp,
                TRIM(COALESCE(o."BRNOM5", '')) AS brn,
                COALESCE(o."APNOM5", 0) AS inv_no,
                COALESCE(o."APDOM5", 0) AS inv_date,
                COALESCE(o."ORDOM5", 0) AS ord_no,
                COALESCE(o."ODTOM5", 0) AS ord_date,
                TRIM(COALESCE(o."CNOOM5", '')) AS cno,
                TRIM(COALESCE(o."PRDOM5", '')) AS prd_code,
                TRIM(COALESCE(p."TN1PM1", '')) AS prd_name,
                TRIM(COALESCE(o."SEROM5", '')) AS chassis_no,
                TRIM(COALESCE(o."STYOM5", '')) AS engine_no,
                TRIM(COALESCE(o."ICDOM5", '')) AS ins_code,
                TRIM(COALESCE(ic."TNMCM1", '')) AS ins_name,
                COALESCE(o."IVSOM5", 0) AS sum_insured,
                COALESCE(o."INTOM5", 0) AS premium,
                COALESCE(o."ITSOM5", 0) AS prb_amt,
                COALESCE(o."BDTOM5", 0) AS start_date,
                COALESCE(o."FDTOM5", 0) AS end_date,
                TRIM(COALESCE(c."TNMCM1", '')) AS cm1_name
            FROM iszdta."BIKOM5" o
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(p."ITNPM1") = TRIM(o."PRDOM5")
            LEFT JOIN iszdta."BIKCM1" ic ON TRIM(ic."CNOCM1") = TRIM(o."ICDOM5")
            LEFT JOIN iszdta."BIKCM1" c ON TRIM(c."CNOCM1") = TRIM(o."CNOOM5")
            WHERE {" AND ".join(conds)}
            ORDER BY o."APDOM5" DESC, o."APNOM5" DESC
            LIMIT 300
        '''),
        params,
    ).mappings().fetchall()

    items = []
    for r in rows:
        cname, tel = _resolve_customer(db, r["cno"], r["cm1_name"])
        items.append({
            "company_code": r["cmp"],
            "branch_code": r["brn"],
            "inv_no": int(r["inv_no"]),
            "inv_date": _fmt_yymmdd_to_ddmmyy(r["inv_date"]),
            "order_no": int(r["ord_no"]),
            "order_date": _fmt_yymmdd_to_ddmmyy(r["ord_date"]),
            "customer_code": r["cno"],
            "customer_name": cname,
            "phone": tel,
            "model_code": r["prd_code"],
            "model_name": r["prd_name"] or r["prd_code"],
            "chassis_no": r["chassis_no"],
            "engine_no": r["engine_no"],
            "insurer_name": r["ins_name"] or r["ins_code"],
            "sum_insured": float(r["sum_insured"]),
            "premium": float(r["premium"]),
            "prb_amount": float(r["prb_amt"]),
            "start_date": _fmt_yymmdd_to_ddmmyy(r["start_date"]),
            "end_date": _fmt_yymmdd_to_ddmmyy(r["end_date"]),
        })
    if search and search.strip():
        q = search.strip().lower()
        items = [it for it in items if q in it["customer_name"].lower() or q in it["customer_code"].lower() or q in it["chassis_no"].lower() or q in str(it["inv_no"])]
    return {"items": items, "total": len(items)}


def get_pmr120_report(
    db: Session,
    company_code: str = "99",
    branch_code: str = "ALL",
    sale_month: Optional[int] = None,
    sale_year: Optional[int] = None,
    track_year: Optional[int] = None,
    status_filter: str = "ALL",
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """PMR120 — รายงานสถานะต่อประกัน (BIKPMT grouped by STSPMT) & PMQ110 read-only inquiry."""
    conds = ["1=1"]
    params: Dict[str, Any] = {}
    if company_code and company_code != "ALL":
        conds.append('TRIM(COALESCE(p."CMPPMT", \'\')) = :cmp')
        params["cmp"] = company_code.strip()
    if branch_code and branch_code != "ALL":
        conds.append('TRIM(COALESCE(p."BRNPMT", \'\')) = :brn')
        params["brn"] = branch_code.strip()
    if sale_year:
        conds.append('p."YARPMT" = :yar')
        params["yar"] = int(sale_year)
    if sale_month:
        conds.append('p."PRDPMT" = :prd')
        params["prd"] = int(sale_month)
    if track_year:
        conds.append('p."YPMPMT" = :ypm')
        params["ypm"] = int(track_year)
    if status_filter and status_filter != "ALL":
        conds.append('TRIM(COALESCE(p."STSPMT", \'\')) = :sts')
        params["sts"] = status_filter.strip()

    rows = db.execute(
        text(f'''
            SELECT
                TRIM(COALESCE(p."CMPPMT", '')) AS cmp,
                TRIM(COALESCE(p."BRNPMT", '')) AS brn,
                TRIM(COALESCE(p."STSPMT", '')) AS sts,
                COALESCE(p."APNPMT", 0) AS inv_no,
                COALESCE(p."APDPMT", 0) AS inv_date,
                COALESCE(p."ORDPMT", 0) AS ord_no,
                COALESCE(p."ODTPMT", 0) AS ord_date,
                TRIM(COALESCE(p."CNOPMT", '')) AS cno,
                TRIM(COALESCE(p."FNMPMT", '')) AS fnm,
                TRIM(COALESCE(p."SERPMT", '')) AS chassis_no,
                TRIM(COALESCE(sty."SNOSTY", '')) AS engine_no,
                TRIM(COALESCE(p."ISDPMT", '')) AS ins_code,
                TRIM(COALESCE(ic."TNMCM1", '')) AS ins_name,
                COALESCE(p."IVSPMT", 0) AS sum_insured,
                COALESCE(p."INTPMT", 0) AS premium,
                COALESCE(p."IT3PMT", 0) AS prb_amt,
                COALESCE(p."BDTPMT", 0) AS start_date,
                COALESCE(p."FDTPMT", 0) AS end_date,
                TRIM(COALESCE(p."DESPMT", '')) AS remark,
                TRIM(COALESCE(c."TNMCM1", '')) AS cm1_name
            FROM iszdta."BIKPMT" p
            LEFT JOIN iszdta."BIKSTY" sty ON TRIM(sty."SERSTY") = TRIM(p."SERPMT")
            LEFT JOIN iszdta."BIKCM1" ic ON TRIM(ic."CNOCM1") = TRIM(p."ISDPMT")
            LEFT JOIN iszdta."BIKCM1" c ON TRIM(c."CNOCM1") = TRIM(p."CNOPMT")
            WHERE {" AND ".join(conds)}
            ORDER BY p."CMPPMT" ASC, p."BRNPMT" ASC, p."STSPMT" ASC, p."SEQPMT" ASC
            LIMIT 300
        '''),
        params,
    ).mappings().fetchall()

    items = []
    for r in rows:
        cname, tel = _resolve_customer(db, r["cno"], r["cm1_name"] or r["fnm"])
        items.append({
            "company_code": r["cmp"],
            "branch_code": r["brn"],
            "status": r["sts"],
            "status_name": STATUS_LABELS.get(r["sts"], "รอดำเนินการ"),
            "inv_no": int(r["inv_no"]),
            "inv_date": _fmt_yymmdd_to_ddmmyy(r["inv_date"]),
            "order_no": int(r["ord_no"]),
            "order_date": _fmt_yymmdd_to_ddmmyy(r["ord_date"]),
            "customer_code": r["cno"],
            "customer_name": cname,
            "phone": tel,
            "chassis_no": r["chassis_no"],
            "engine_no": r["engine_no"],
            "insurer_code": r["ins_code"],
            "insurer_name": r["ins_name"] or r["ins_code"],
            "sum_insured": float(r["sum_insured"]),
            "premium": float(r["premium"]),
            "prb_amount": float(r["prb_amt"]),
            "start_date": _fmt_yymmdd_to_ddmmyy(r["start_date"]),
            "end_date": _fmt_yymmdd_to_ddmmyy(r["end_date"]),
            "remark": r["remark"],
        })
    if search and search.strip():
        q = search.strip().lower()
        items = [it for it in items if q in it["customer_name"].lower() or q in it["customer_code"].lower() or q in it["chassis_no"].lower() or q in str(it["inv_no"])]
    return {"items": items, "total": len(items)}


def get_pmr130_report(
    db: Session,
    company_code: str = "88",
    branch_code: str = "ALL",
    from_date: Optional[str] = None,
    to_date: Optional[str] = None,
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """PMR130 — รายงานรับเงินค่าต่อประกัน ปีถัดไป (BIKRT4 + BIKAM4 + BIKPMT)."""
    conds = ['COALESCE(TRIM(r."STSRT4"), \'A\') <> \'I\'', 'TRIM(COALESCE(r."DCDRT4", \'\')) IN (\'171\', \'176\')']
    params: Dict[str, Any] = {}
    if company_code and company_code != "ALL":
        conds.append('TRIM(COALESCE(r."CMPRT4", \'\')) = :cmp')
        params["cmp"] = company_code.strip()
    if branch_code and branch_code != "ALL":
        conds.append('TRIM(COALESCE(r."BRNRT4", \'\')) = :brn')
        params["brn"] = branch_code.strip()
    f_ymd = _parse_ddmmyy_to_yymmdd(from_date)
    t_ymd = _parse_ddmmyy_to_yymmdd(to_date)
    if f_ymd > 0:
        conds.append('COALESCE(r."IDTRT4", 0) >= :fdt')
        params["fdt"] = f_ymd
    if t_ymd > 0:
        conds.append('COALESCE(r."IDTRT4", 0) <= :tdt')
        params["tdt"] = t_ymd

    rows = db.execute(
        text(f'''
            SELECT
                TRIM(COALESCE(r."CMPRT4", '')) AS cmp,
                TRIM(COALESCE(r."BRNRT4", '')) AS brn,
                COALESCE(r."IDTRT4", 0) AS rec_date,
                COALESCE(r."DNORT4", 0) AS doc_no,
                TRIM(COALESCE(r."CNORT4", '')) AS cno,
                TRIM(COALESCE(r."BAKRT4", '')) AS bank_code,
                TRIM(COALESCE(r."NOTRT4", '')) AS cheque_no,
                TRIM(COALESCE(r."RGCRT4", '')) AS ref_dcd,
                COALESCE(r."RGDRT4", 0) AS ref_dno,
                COALESCE(r."AMTRT4", 0) AS amount,
                TRIM(COALESCE(c."TNMCM1", '')) AS cm1_name
            FROM iszdta."BIKRT4" r
            LEFT JOIN iszdta."BIKCM1" c ON TRIM(c."CNOCM1") = TRIM(r."CNORT4")
            WHERE {" AND ".join(conds)}
            ORDER BY r."CMPRT4" ASC, r."BRNRT4" ASC, r."IDTRT4" DESC, r."DNORT4" DESC
            LIMIT 300
        '''),
        params,
    ).mappings().fetchall()

    items = []
    grand_total = 0.0
    for r in rows:
        cname, _ = _resolve_customer(db, r["cno"], r["cm1_name"])
        amt = float(r["amount"])
        grand_total += amt
        items.append({
            "company_code": r["cmp"],
            "branch_code": r["brn"],
            "rec_date": _fmt_yymmdd_to_ddmmyy(r["rec_date"]),
            "doc_no": int(r["doc_no"]),
            "customer_code": r["cno"],
            "customer_name": cname,
            "bank_code": r["bank_code"],
            "cheque_no": r["cheque_no"],
            "ref_doc": f"{r['ref_dcd']}-{int(r['ref_dno'])}" if int(r["ref_dno"] or 0) > 0 else "-",
            "amount": amt,
        })
    if search and search.strip():
        q = search.strip().lower()
        items = [it for it in items if q in it["customer_name"].lower() or q in it["customer_code"].lower() or q in str(it["doc_no"])]
        grand_total = sum(it["amount"] for it in items)
    return {"items": items, "total": len(items), "grand_total": round(grand_total, 2)}


def get_pmr140_report(
    db: Session,
    company_code: str = "88",
    branch_code: str = "ALL",
    from_date: Optional[str] = None,
    to_date: Optional[str] = None,
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """PMR140 — รายงานเคลื่อนไหว / ยอดค้างชำระต่อประกัน รายลูกค้า (BIKAM4 + BIKAM5)."""
    conds = ['COALESCE(TRIM(a."PRTAM4"), \'Y\') <> \'N\'', 'TRIM(COALESCE(a."DCDAM4", \'\')) IN (\'123\', \'124\')']
    params: Dict[str, Any] = {}
    if company_code and company_code != "ALL":
        conds.append('TRIM(COALESCE(a."CMPAM4", \'\')) = :cmp')
        params["cmp"] = company_code.strip()
    if branch_code and branch_code != "ALL":
        conds.append('TRIM(COALESCE(a."BRNAM4", \'\')) = :brn')
        params["brn"] = branch_code.strip()
    f_ymd = _parse_ddmmyy_to_yymmdd(from_date)
    t_ymd = _parse_ddmmyy_to_yymmdd(to_date)
    if f_ymd > 0:
        conds.append('COALESCE(a."IDTAM4", 0) >= :fdt')
        params["fdt"] = f_ymd
    if t_ymd > 0:
        conds.append('COALESCE(a."IDTAM4", 0) <= :tdt')
        params["tdt"] = t_ymd

    rows = db.execute(
        text(f'''
            SELECT
                TRIM(COALESCE(a."CMPAM4", '')) AS cmp,
                TRIM(COALESCE(a."BRNAM4", '')) AS brn,
                TRIM(COALESCE(a."CNOAM4", '')) AS cno,
                TRIM(COALESCE(a."DEPAM4", '01')) AS dep,
                COALESCE(a."IDTAM4", 0) AS doc_date,
                TRIM(COALESCE(a."DCDAM4", '')) AS dcd,
                COALESCE(a."DNOAM4", 0) AS dno,
                COALESCE(a."ORDAM4", 0) AS ord_no,
                COALESCE(a."AMTAM4", 0) AS debit_amt,
                COALESCE(a."BALAM4", 0) AS balance_amt,
                TRIM(COALESCE(a."SERAM4", '')) AS chassis_no,
                TRIM(COALESCE(a."PRCAM4", 'U')) AS pay_status,
                TRIM(COALESCE(c."TNMCM1", '')) AS cm1_name
            FROM iszdta."BIKAM4" a
            LEFT JOIN iszdta."BIKCM1" c ON TRIM(c."CNOCM1") = TRIM(a."CNOAM4")
            WHERE {" AND ".join(conds)}
            ORDER BY a."CMPAM4" ASC, a."BRNAM4" ASC, a."CNOAM4" ASC, a."IDTAM4" DESC
            LIMIT 300
        '''),
        params,
    ).mappings().fetchall()

    items = []
    for r in rows:
        cname, _ = _resolve_customer(db, r["cno"], r["cm1_name"])
        dr = float(r["debit_amt"])
        bal = float(r["balance_amt"])
        cr = max(0.0, round(dr - bal, 2))
        items.append({
            "company_code": r["cmp"],
            "branch_code": r["brn"],
            "customer_code": r["cno"],
            "customer_name": cname,
            "dept_code": r["dep"],
            "doc_date": _fmt_yymmdd_to_ddmmyy(r["doc_date"]),
            "doc_ref": f"{r['dcd']}-{int(r['dno'])}",
            "order_no": int(r["ord_no"]),
            "chassis_no": r["chassis_no"],
            "debit_amount": dr,
            "paid_amount": cr,
            "balance_amount": bal,
            "pay_status": "ชำระครบ" if r["pay_status"] == "P" or bal == 0 else "ค้างชำระ",
        })
    if search and search.strip():
        q = search.strip().lower()
        items = [it for it in items if q in it["customer_name"].lower() or q in it["customer_code"].lower() or q in it["chassis_no"].lower() or q in it["doc_ref"].lower()]
    return {
        "items": items,
        "total": len(items),
        "total_debit": round(sum(i["debit_amount"] for i in items), 2),
        "total_paid": round(sum(i["paid_amount"] for i in items), 2),
        "total_balance": round(sum(i["balance_amount"] for i in items), 2),
    }


def get_pmr150_report(
    db: Session,
    company_code: str = "88",
    branch_code: str = "ALL",
    from_date: Optional[str] = None,
    to_date: Optional[str] = None,
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """PMR150 — รายงานผลกำไรขาดทุนค่าบริการ / ต่อประกันภัย (Exact AS/400 PAYCDE53 + BIKPMT formulas)."""
    conds = ['COALESCE(TRIM(r."STSRT4"), \'A\') <> \'I\'', 'TRIM(COALESCE(r."DCDRT4", \'\')) IN (\'171\', \'176\')']
    params: Dict[str, Any] = {}
    if company_code and company_code != "ALL":
        conds.append('TRIM(COALESCE(r."CMPRT4", \'\')) = :cmp')
        params["cmp"] = company_code.strip()
    if branch_code and branch_code != "ALL":
        conds.append('TRIM(COALESCE(r."BRNRT4", \'\')) = :brn')
        params["brn"] = branch_code.strip()
    f_ymd = _parse_ddmmyy_to_yymmdd(from_date)
    t_ymd = _parse_ddmmyy_to_yymmdd(to_date)
    if f_ymd > 0:
        conds.append('COALESCE(r."IDTRT4", 0) >= :fdt')
        params["fdt"] = f_ymd
    if t_ymd > 0:
        conds.append('COALESCE(r."IDTRT4", 0) <= :tdt')
        params["tdt"] = t_ymd

    # Preload PAYCDE53 discounts (CDEFMT='2', CDECID='00')
    disc_rows = db.execute(
        text('SELECT TRIM(COALESCE("CDEENM", \'\')) AS code, COALESCE("CDEVA1", 0) AS v1, COALESCE("CDEVA2", 0) AS v2 FROM iszdta."PAYCDE" WHERE TRIM(COALESCE("CDEFMT", \'\')) = \'2\' AND TRIM(COALESCE("CDECID", \'\')) = \'00\'')
    ).mappings().fetchall()
    disc_map = {d["code"]: (float(d["v1"]), float(d["v2"])) for d in disc_rows if d["code"]}

    rows = db.execute(
        text(f'''
            SELECT
                TRIM(COALESCE(r."CMPRT4", '')) AS cmp,
                TRIM(COALESCE(r."BRNRT4", '')) AS brn,
                COALESCE(r."DNORT4", 0) AS rec_no,
                COALESCE(r."IDTRT4", 0) AS rec_date,
                TRIM(COALESCE(r."CNORT4", '')) AS cno,
                COALESCE(r."AMTRT4", 0) AS amt_rt4,
                TRIM(COALESCE(c."TNMCM1", '')) AS cm1_name,
                TRIM(COALESCE(p."ISDPMT", '')) AS isd1,
                TRIM(COALESCE(p."IS1PMT", '')) AS isd2,
                TRIM(COALESCE(ic."TNMCM1", '')) AS ins_name,
                TRIM(COALESCE(p."SMNPMT", '')) AS sal_name,
                TRIM(COALESCE(sty."SNOSTY", '')) AS eng_no,
                COALESCE(p."IVSPMT", 0) AS ivs,
                COALESCE(p."INTPMT", 0) AS int1,
                COALESCE(p."ST1PMT", 0) AS st1,
                COALESCE(p."PC1PMT", 0) AS pc1,
                COALESCE(p."IT3PMT", 0) AS it3,
                COALESCE(p."ST2PMT", 0) AS st2,
                COALESCE(p."PC2PMT", 0) AS pc2,
                CASE WHEN p."SEQPMT" IS NOT NULL THEN 1 ELSE 0 END AS has_pmt
            FROM iszdta."BIKRT4" r
            LEFT JOIN iszdta."BIKCM1" c ON TRIM(c."CNOCM1") = TRIM(r."CNORT4")
            LEFT JOIN iszdta."BIKAM4" a ON TRIM(a."CMPAM4") = TRIM(r."CMPRT4") AND TRIM(a."BRNAM4") = TRIM(r."BRNRT4") AND TRIM(a."CNOAM4") = TRIM(r."CNORT4") AND TRIM(a."DCDAM4") = TRIM(r."RGCRT4") AND a."DNOAM4" = r."RGDRT4"
            LEFT JOIN iszdta."BIKPMT" p ON TRIM(p."CMPPMT") = '99' AND TRIM(p."BRNPMT") = TRIM(a."BRNAM4") AND TRIM(p."CNOPMT") = TRIM(a."CNOAM4") AND TRIM(p."SERPMT") = TRIM(a."SERAM4")
            LEFT JOIN iszdta."BIKSTY" sty ON TRIM(sty."SERSTY") = TRIM(p."SERPMT")
            LEFT JOIN iszdta."BIKCM1" ic ON TRIM(ic."CNOCM1") = TRIM(p."ISDPMT")
            WHERE {" AND ".join(conds)}
            ORDER BY r."CMPRT4" ASC, r."BRNRT4" ASC, r."IDTRT4" DESC, r."DNORT4" DESC
            LIMIT 300
        '''),
        params,
    ).mappings().fetchall()

    items = []
    for r in rows:
        cname, _ = _resolve_customer(db, r["cno"], r["cm1_name"])
        amt_rt4 = float(r["amt_rt4"])
        if int(r["has_pmt"] or 0) == 1:
            rc1 = amt_rt4
            rc2 = 0.0 if float(r["pc2"]) == 100 else float(r["it3"])
            rec_tot = round(rc1 + rc2, 2)
            recat1 = round((float(r["int1"]) + float(r["st1"])) * 1.07, 2)
            recat2 = round((float(r["it3"]) + float(r["st2"])) * 1.07, 2)
            if r["isd1"] in disc_map:
                ds1 = round(round(float(r["int1"]) * disc_map[r["isd1"]][0], 2) / 100.0, 2)
                py1 = round(recat1 - ds1, 2)
            else:
                py1 = 0.0
            if r["isd2"] in disc_map:
                ds2 = round(round(float(r["it3"]) * disc_map[r["isd2"]][1], 2) / 100.0, 2)
                py2 = round(recat2 - ds2, 2)
                if py2 <= 0:
                    py2 = abs(py2)
            else:
                py2 = 0.0
            pay_tot = round(py1 + py2, 2)
        else:
            rc1, rc2, rec_tot = 0.0, 0.0, amt_rt4
            py1, py2, pay_tot = 0.0, 0.0, amt_rt4

        items.append({
            "company_code": r["cmp"],
            "branch_code": r["brn"],
            "customer_code": r["cno"],
            "customer_name": cname,
            "salesman": r["sal_name"],
            "engine_no": r["eng_no"],
            "insurer_name": r["ins_name"] or r["isd1"],
            "sum_insured": float(r["ivs"]),
            "discount_pct": float(r["pc1"]),
            "rec_no": int(r["rec_no"]),
            "rec_date": _fmt_yymmdd_to_ddmmyy(r["rec_date"]),
            "rc1_amt": rc1,
            "rc2_amt": rc2,
            "rec_total": rec_tot,
            "py1_amt": py1,
            "py2_amt": py2,
            "pay_total": pay_tot,
            "net1_amt": round(rc1 - py1, 2),
            "net2_amt": round(rc2 - py2, 2),
            "net_total": round(rec_tot - pay_tot, 2),
        })
    if search and search.strip():
        q = search.strip().lower()
        items = [it for it in items if q in it["customer_name"].lower() or q in it["customer_code"].lower() or q in str(it["rec_no"])]
    return {
        "items": items,
        "total": len(items),
        "total_rec": round(sum(i["rec_total"] for i in items), 2),
        "total_pay": round(sum(i["pay_total"] for i in items), 2),
        "total_net": round(sum(i["net_total"] for i in items), 2),
    }
