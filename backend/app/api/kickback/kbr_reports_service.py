"""
Kickback Reports Service (Menus 3, 5, 8, 10, 11):
- KBR110 (KBR110-115): Before-Update Monthly Report (APPKB3='N')
- KBR120 (KBR120-125): After-Update Confirm Monthly Report (APPKB3='Y')
- KBR210: Monthly K.B. Invoice By Receive Voucher
- KBR310: K/B Outstanding Customer By K/B Type
- KBR320 & KBR321: Month-End A/R Statement (Standard 2300010/2300020 & Campaign 2400020)
"""
from collections import defaultdict
from typing import Any, Dict, List, Optional
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.kickback.kb_common import KB_BY_CODE, KB_BY_DCD_AR, KB_BY_DCD_KB3, parse_date_to_yymmdd, today_yymmdd, yymmdd_to_dmy


def report_kbr110_120(
    db: Session,
    mode: str = "before",
    company_code: str = "99",
    branch_code: Optional[str] = None,
    mm: int = 1,
    yy: int = 26,
    sel_type: Optional[str] = None,
    lang: str = "th",
) -> Dict[str, Any]:
    if mm < 1 or mm > 12:
        raise HTTPException(status_code=400, detail="งวดเดือนต้องอยู่ระหว่าง 01–12")
    app_target = "N" if mode == "before" else "Y"

    # KBP999 pre-normalization when running KBR110 before-update
    if mode == "before":
        db.execute(
            text('''
                UPDATE iszdta."BIKKB3" k
                SET "BRNKB3" = '01'
                WHERE "YARKB3" = :yar AND "PRDKB3" = :prd AND TRIM("CMPKB3") = :cmp
                  AND TRIM("BRNKB3") = '00' AND TRIM(COALESCE("TWHKB3", '')) = 'W01'
                  AND COALESCE(TRIM("APPKB3"), 'N') = 'N'
                  AND NOT EXISTS (
                      SELECT 1 FROM iszdta."BIKKB3" d
                      WHERE d."YARKB3"=k."YARKB3" AND d."PRDKB3"=k."PRDKB3"
                        AND TRIM(d."CMPKB3")=TRIM(k."CMPKB3") AND TRIM(d."BRNKB3")='01'
                        AND TRIM(d."DCDKB3")=TRIM(k."DCDKB3") AND TRIM(d."LCKB3")=TRIM(k."LCKB3")
                        AND d."SEQKB3"=k."SEQKB3"
                  )
            '''),
            {"yar": int(yy) % 100, "prd": int(mm), "cmp": company_code.strip()},
        )
        db.commit()

    conds = [
        'k."YARKB3" = :yar',
        'k."PRDKB3" = :prd',
        'COALESCE(TRIM(k."APPKB3"), \'N\') = :app',
    ]
    params: Dict[str, Any] = {"yar": int(yy) % 100, "prd": int(mm), "app": app_target}
    if company_code and company_code.strip():
        conds.append('TRIM(k."CMPKB3") = :cmp')
        params["cmp"] = company_code.strip()
    if branch_code and branch_code.strip():
        conds.append('TRIM(k."BRNKB3") = :brn')
        params["brn"] = branch_code.strip()
    if sel_type and sel_type.strip() in KB_BY_CODE and KB_BY_CODE[sel_type.strip()]["dcd_kb3"]:
        conds.append('TRIM(k."DCDKB3") = :dcd')
        params["dcd"] = KB_BY_CODE[sel_type.strip()]["dcd_kb3"]

    rows = db.execute(
        text(f'''
            SELECT TRIM(k."CMPKB3") AS cmp_code,
                   TRIM(k."BRNKB3") AS brn_code,
                   TRIM(k."DCDKB3") AS dcd_code,
                   TRIM(k."ITNKB3") AS product_code,
                   COALESCE(TRIM(p."TN1PM1"), '') AS product_th,
                   COALESCE(TRIM(p."EN1PM1"), '') AS product_en,
                   COALESCE(TRIM(p."UT1PM1"), 'คัน') AS unit_th,
                   COALESCE(TRIM(p."UE1PM1"), 'PCS') AS unit_en,
                   TRIM(COALESCE(k."STYKB3", '')) AS engine_no,
                   TRIM(COALESCE(k."SERKB3", '')) AS serial_no,
                   TRIM(COALESCE(k."LCKB3", '')) AS lc_no,
                   k."ODTKB3" AS doc_date,
                   COALESCE(k."QO1KB3", 1) AS qty,
                   COALESCE(k."UC1KB3", 0) AS unit_cost_vat,
                   COALESCE(k."AMTKB3", 0) AS kb_amount,
                   COALESCE(TRIM(cm."TNMCDE"), '') AS cmp_th,
                   COALESCE(TRIM(cm."ENMCDE"), '') AS cmp_en,
                   COALESCE(TRIM(bn."TNMCDE"), '') AS brn_th,
                   COALESCE(TRIM(bn."ENMCDE"), '') AS brn_en
            FROM iszdta."BIKKB3" k
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(k."ITNKB3") = TRIM(p."ITNPM1")
            LEFT JOIN iszdta."BIKCDE" cm ON TRIM(cm."FMTCDE")='1' AND TRIM(cm."CIDCDE")='CM' AND TRIM(cm."CNOCDE")=TRIM(k."CMPKB3")
            LEFT JOIN iszdta."BIKCDE" bn ON TRIM(bn."FMTCDE")='1' AND TRIM(bn."CIDCDE")='BN' AND TRIM(bn."CNOCDE")=TRIM(k."CMPKB3")||TRIM(k."BRNKB3")
            WHERE {" AND ".join(conds)}
            ORDER BY TRIM(k."CMPKB3"), TRIM(k."BRNKB3"), TRIM(k."DCDKB3"), TRIM(k."ITNKB3"), TRIM(k."STYKB3")
        '''),
        params,
    ).mappings().fetchall()

    is_en = (lang or "th").lower() == "en"
    groups_map: Dict[tuple, Dict[str, Any]] = {}
    grand_qty = 0.0
    grand_cost = 0.0
    grand_kb = 0.0

    for r in rows:
        cost_excl = round(float(r["unit_cost_vat"] or 0) / 1.07, 2)
        kb_amt = round(float(r["kb_amount"] or 0), 2)
        qty = float(r["qty"] or 1)
        dcd = r["dcd_code"]
        info = KB_BY_DCD_KB3.get(dcd, {})
        g_key = (r["cmp_code"], r["brn_code"], dcd, r["product_code"])
        if g_key not in groups_map:
            groups_map[g_key] = {
                "company_code": r["cmp_code"],
                "company_name": (r["cmp_en"] if is_en else r["cmp_th"]) or r["cmp_code"],
                "branch_code": r["brn_code"],
                "branch_name": (r["brn_en"] if is_en else r["brn_th"]) or r["brn_code"],
                "doc_code": dcd,
                "doc_label": info.get("label", dcd),
                "product_code": r["product_code"],
                "product_name": (r["product_en"] if is_en else r["product_th"]) or r["product_code"],
                "rows": [],
                "subtotal_qty": 0.0,
                "subtotal_cost": 0.0,
                "subtotal_kb": 0.0,
            }
        grp = groups_map[g_key]
        grp["rows"].append({
            "product_code": r["product_code"],
            "product_name": (r["product_en"] if is_en else r["product_th"]) or r["product_code"],
            "engine_no": r["engine_no"],
            "serial_no": r["serial_no"],
            "unit_name": (r["unit_en"] if is_en else r["unit_th"]) or "คัน",
            "lc_no": r["lc_no"][:10],
            "doc_date_dmy": yymmdd_to_dmy(r["doc_date"]),
            "qty": qty,
            "cost_amount": cost_excl,
            "kb_amount": kb_amt,
        })
        grp["subtotal_qty"] += qty
        grp["subtotal_cost"] = round(grp["subtotal_cost"] + cost_excl, 2)
        grp["subtotal_kb"] = round(grp["subtotal_kb"] + kb_amt, 2)
        grand_qty += qty
        grand_cost = round(grand_cost + cost_excl, 2)
        grand_kb = round(grand_kb + kb_amt, 2)

    return {
        "mode": mode,
        "period_label": f"{str(mm).zfill(2)}/{str(yy % 100).zfill(2)}",
        "groups": list(groups_map.values()),
        "grand_totals": {
            "row_count": len(rows),
            "qty": grand_qty,
            "cost_amount": grand_cost,
            "kb_amount": grand_kb,
        },
    }


def report_kbr210(
    db: Session,
    company_code: Optional[str] = "99",
    branch_code: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    sel_type: Optional[str] = None,
    lang: str = "th",
) -> Dict[str, Any]:
    df = parse_date_to_yymmdd(date_from)
    dt = parse_date_to_yymmdd(date_to)
    if df <= 0 or dt <= 0:
        raise HTTPException(status_code=400, detail="กรุณาระบุช่วงวันที่เอกสารให้ครบถ้วน")

    conds = ['TRIM(r."DCDRT6") = \'171\'', 'COALESCE(TRIM(r."STSRT6"), \'A\') = \'A\'', 'r."IDTRT6" >= :df', 'r."IDTRT6" <= :dt']
    params: Dict[str, Any] = {"df": df, "dt": dt}
    if company_code and company_code.strip():
        conds.append('TRIM(r."CMPRT6") = :cmp')
        params["cmp"] = company_code.strip()
    if branch_code and branch_code.strip():
        conds.append('TRIM(r."BRNRT6") = :brn')
        params["brn"] = branch_code.strip()
    if sel_type and sel_type.strip() in KB_BY_CODE:
        conds.append('TRIM(r."RDCRT6") = :rdc')
        params["rdc"] = KB_BY_CODE[sel_type.strip()]["dcd_ar"]

    rows = db.execute(
        text(f'''
            SELECT r."YARRT6" AS year_yy, TRIM(r."CMPRT6") AS cmp_code, TRIM(r."BRNRT6") AS brn_code,
                   r."DNORT6" AS rv_no, r."IDTRT6" AS rv_date, TRIM(r."CNORT6") AS cust_code,
                   COALESCE(TRIM(c."TNMCM1"), '') AS cust_th, COALESCE(TRIM(c."ENMCM1"), '') AS cust_en,
                   TRIM(COALESCE(r."PINRT6", '')) AS payin_type, TRIM(COALESCE(r."BAKRT6", '')) AS bank_code,
                   COALESCE(TRIM(bk."TNMCDE"), '') AS bank_th, COALESCE(TRIM(bk."ENMCDE"), '') AS bank_en,
                   r."DDTRT6" AS due_date, TRIM(r."RDCRT6") AS ref_dcd, TRIM(r."RDNRT6") AS inv_no,
                   r."RDTRT6" AS inv_date, COALESCE(r."AMTRT6", 0) AS kb_amount,
                   COALESCE(TRIM(kb."ITNKB3"), TRIM(st."PRDST3"), '') AS product_code,
                   COALESCE(TRIM(kb."STYKB3"), '') AS engine_no,
                   COALESCE(kb."UC1KB3", st."UP1ST3", 0) AS cost_amount,
                   COALESCE(TRIM(p."TN1PM1"), '') AS product_th, COALESCE(TRIM(p."EN1PM1"), '') AS product_en
            FROM iszdta."BIKRT6" r
            LEFT JOIN iszdta."BIKCM1" c ON TRIM(r."CNORT6") = TRIM(c."CNOCM1")
            LEFT JOIN iszdta."BIKCDE" bk ON TRIM(bk."FMTCDE")='1' AND TRIM(bk."CIDCDE")='BK' AND TRIM(bk."CNOCDE")=TRIM(r."BAKRT6")
            LEFT JOIN LATERAL (
                SELECT "ITNKB3", "STYKB3", "UC1KB3" FROM iszdta."BIKKB3" k
                WHERE TRIM(k."CMPKB3")=TRIM(r."CMPRT6") AND TRIM(k."BRNKB3")=TRIM(r."BRNRT6")
                  AND TRIM(k."LCKB3")=TRIM(r."RDNRT6") AND TRIM(r."RDCRT6") <> '112'
                LIMIT 1
            ) kb ON TRUE
            LEFT JOIN LATERAL (
                SELECT "PRDST3", "UP1ST3" FROM iszdta."BIKST3" s
                WHERE TRIM(s."CMPST3")=TRIM(r."CMPRT6") AND TRIM(s."BRNST3")=TRIM(r."BRNRT6")
                  AND TRIM(s."DCDST3")='112' AND CAST(s."DNOST3" AS TEXT)=TRIM(r."RDNRT6")
                  AND TRIM(r."RDCRT6") = '112'
                LIMIT 1
            ) st ON TRUE
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(p."ITNPM1") = COALESCE(TRIM(kb."ITNKB3"), TRIM(st."PRDST3"), '')
            WHERE {" AND ".join(conds)}
            ORDER BY r."YARRT6", TRIM(r."CMPRT6"), TRIM(r."BRNRT6"), r."DNORT6", r."SEQRT6"
        '''),
        params,
    ).mappings().fetchall()

    is_en = (lang or "th").lower() == "en"
    rv_groups: Dict[tuple, Dict[str, Any]] = {}
    grand_kb = 0.0
    for r in rows:
        key = (r["year_yy"], r["cmp_code"], r["brn_code"], r["rv_no"])
        if key not in rv_groups:
            rv_groups[key] = {
                "year_yy": int(r["year_yy"]), "company_code": r["cmp_code"], "branch_code": r["brn_code"],
                "rv_no": int(r["rv_no"]), "rv_date_dmy": yymmdd_to_dmy(r["rv_date"]),
                "customer_code": r["cust_code"], "customer_name": (r["cust_en"] if is_en else r["cust_th"]) or r["cust_code"],
                "payin_type": r["payin_type"], "bank_code": r["bank_code"],
                "bank_name": (r["bank_en"] if is_en else r["bank_th"]) or r["bank_code"],
                "due_date_dmy": yymmdd_to_dmy(r["due_date"]),
                "items": [], "subtotal_kb": 0.0,
            }
        amt = round(float(r["kb_amount"] or 0), 2)
        info = KB_BY_DCD_AR.get(r["ref_dcd"], {})
        rv_groups[key]["items"].append({
            "ref_doc_code": r["ref_dcd"], "ref_doc_label": info.get("label", r["ref_dcd"]),
            "inv_no": r["inv_no"][:14], "inv_date_dmy": yymmdd_to_dmy(r["inv_date"]),
            "product_code": r["product_code"], "product_name": (r["product_en"] if is_en else r["product_th"]) or r["product_code"],
            "engine_no": r["engine_no"], "cost_amount": round(float(r["cost_amount"] or 0), 2), "kb_amount": amt,
        })
        rv_groups[key]["subtotal_kb"] = round(rv_groups[key]["subtotal_kb"] + amt, 2)
        grand_kb = round(grand_kb + amt, 2)

    return {
        "date_from_dmy": yymmdd_to_dmy(df), "date_to_dmy": yymmdd_to_dmy(dt),
        "groups": list(rv_groups.values()),
        "grand_totals": {"rv_count": len(rv_groups), "row_count": len(rows), "kb_amount": grand_kb},
    }


def _calc_am5_coupon_deduction(db: Session, cmp_c: str, brn_c: str, cno: str, ser: str, dno: str, check_cpn: bool = True) -> float:
    """AS/400 BALCAL: BIKOM5 (STPOM5='S') + BIKAM5 (DCDAM5='171', RDCAM5='102', TYPAM5 in 01,02)."""
    if not ser or len(dno) >= 7 and dno[6:8].strip():
        return 0.0
    om5 = db.execute(
        text('SELECT "ORDOM5", TRIM(COALESCE("STPOM5",\'\')) AS stp FROM iszdta."BIKOM5" WHERE TRIM("CMPOM5")=:cmp AND TRIM("BRNOM5")=:brn AND TRIM("SEROM5")=:ser LIMIT 1'),
        {"cmp": cmp_c, "brn": brn_c, "ser": ser},
    ).mappings().first()
    if not om5 or om5["stp"] != "S":
        return 0.0
    cpn_filter = 'AND COALESCE(TRIM(cd."ABBCDE"),\'\') <> \'CPN\'' if check_cpn else ''
    val = db.execute(
        text(f'''
            SELECT COALESCE(SUM(m."AMTAM5"), 0)
            FROM iszdta."BIKAM5" m
            LEFT JOIN iszdta."BIKCDE" cd ON TRIM(cd."FMTCDE")='1' AND TRIM(cd."CIDCDE")='TR' AND TRIM(cd."CNOCDE")=TRIM(m."TYPAM5")
            WHERE TRIM(m."CMPAM5")=:cmp AND TRIM(m."BRNAM5")=:brn AND TRIM(m."CNOAM5")=:cno
              AND TRIM(m."RDCAM5")='102' AND TRIM(m."RDNAM5")=:ord AND TRIM(m."DCDAM5")='171'
              AND TRIM(COALESCE(m."TYPAM5",'')) IN ('01','02') {cpn_filter}
        '''),
        {"cmp": cmp_c, "brn": brn_c, "cno": cno, "ord": str(om5["ORDOM5"] or "").strip()},
    ).scalar()
    return float(val or 0)


def report_kbr310(
    db: Session,
    company_code: Optional[str] = "99",
    branch_code: Optional[str] = None,
    as_date: Optional[str] = None,
    tran_type: Optional[str] = None,
    receipt_status: str = "1",
    balance_mode: str = "1",
    lang: str = "th",
) -> Dict[str, Any]:
    tymd = parse_date_to_yymmdd(as_date) or today_yymmdd()
    conds = [
        'TRIM(a."CNOAM1") IN (\'2300010\', \'2300020\')',
        'TRIM(a."DCDAM1") <> \'175\'',
        'a."IDTAM1" <= :tymd',
        'a."YARAM1" >= 5',
        'COALESCE(TRIM(a."STSAM1"), \'A\') = \'A\'',
    ]
    params: Dict[str, Any] = {"tymd": tymd}
    if company_code and company_code.strip():
        conds.append('TRIM(a."CMPAM1") = :cmp')
        params["cmp"] = company_code.strip()
    if branch_code and branch_code.strip():
        conds.append('TRIM(a."BRNAM1") = :brn')
        params["brn"] = branch_code.strip()
    if receipt_status == "1":
        conds.append('COALESCE(TRIM(a."FLGAM1"), \'\') <> \'P\'')
    elif receipt_status == "2":
        conds.append('COALESCE(TRIM(a."FLGAM1"), \'\') = \'P\'')
    if tran_type and tran_type.strip() in KB_BY_CODE:
        conds.append('TRIM(a."DCDAM1") = :dcd')
        params["dcd"] = KB_BY_CODE[tran_type.strip()]["dcd_ar"]

    rows = db.execute(
        text(f'''
            SELECT TRIM(a."CMPAM1") AS cmp_code, TRIM(a."BRNAM1") AS brn_code,
                   TRIM(a."CNOAM1") AS cno, COALESCE(TRIM(c."TNMCM1"),'') AS cno_th, COALESCE(TRIM(c."ENMCM1"),'') AS cno_en,
                   TRIM(a."DCDAM1") AS dcd, TRIM(a."DNOAM1") AS dno, a."IDTAM1" AS doc_date,
                   TRIM(COALESCE(a."DEPAM1",'00')) AS dep, TRIM(COALESCE(a."ATPAM1",'D')) AS atp,
                   COALESCE(a."AMTAM1", 0) AS orig_amt, TRIM(COALESCE(a."SERAM1",'')) AS ser,
                   COALESCE(TRIM(a."FLGAM1"),'') AS flg,
                   COALESCE(TRIM(dc."TNMCDE"), TRIM(a."DCDAM1")) AS dcd_th,
                   COALESCE(TRIM(dc."ABBCDE"), TRIM(a."DCDAM1")) AS dcd_abbr
            FROM iszdta."BIKAM1" a
            LEFT JOIN iszdta."BIKCM1" c ON TRIM(a."CNOAM1") = TRIM(c."CNOCM1")
            LEFT JOIN iszdta."BIKCDE" dc ON TRIM(dc."FMTCDE")='1' AND TRIM(dc."CIDCDE")='DC' AND TRIM(dc."CNOCDE")=TRIM(a."DCDAM1")
            WHERE {" AND ".join(conds)}
            ORDER BY TRIM(a."CMPAM1"), TRIM(a."BRNAM1"), TRIM(a."CNOAM1"), TRIM(a."DCDAM1"), a."IDTAM1", TRIM(a."DNOAM1")
        '''),
        params,
    ).mappings().fetchall()

    is_en = (lang or "th").lower() == "en"
    groups_map: Dict[str, Dict[str, Any]] = {}
    grand_inv, grand_adv = 0.0, 0.0

    for r in rows:
        orig_amt = float(r["orig_amt"] or 0)
        am6jog = _calc_am5_coupon_deduction(db, r["cmp_code"], r["brn_code"], r["cno"], r["ser"], r["dno"], check_cpn=True)
        adj_amt = orig_amt - am6jog

        # CALBAL over BIKAM2 up to tymd
        mvs = db.execute(
            text('''
                SELECT TRIM("ATPAM2") AS atp, COALESCE(SUM("AMTAM2"),0) AS s
                FROM iszdta."BIKAM2"
                WHERE TRIM("CMPAM2")=:cmp AND TRIM("BRNAM2")=:brn AND TRIM("CNOAM2")=:cno
                  AND TRIM("RDCAM2")=:dcd AND TRIM("RDNAM2")=:dno AND "RDTAM2"=:idt
                  AND "IDTAM2" <= :tymd AND COALESCE(TRIM("STSAM2"),'A')='A'
                GROUP BY TRIM("ATPAM2")
            '''),
            {"cmp": r["cmp_code"], "brn": r["brn_code"], "cno": r["cno"], "dcd": r["dcd"], "dno": r["dno"], "idt": r["doc_date"], "tymd": tymd},
        ).mappings().fetchall()
        sum_dr = adj_amt if r["atp"] == "D" else 0.0
        sum_cr = (-adj_amt) if r["atp"] == "C" else 0.0
        for mv in mvs:
            if mv["atp"] == "D":
                sum_dr += float(mv["s"] or 0)
            elif mv["atp"] == "C":
                sum_cr += float(mv["s"] or 0)
        bal = round(sum_dr - sum_cr, 2)
        if balance_mode == "1" and bal == 0:
            continue

        # Latest receipt ref in BIKRT6
        rt6 = db.execute(
            text('SELECT "DNORT6", "IDTRT6" FROM iszdta."BIKRT6" WHERE TRIM("CMPRT6")=:cmp AND TRIM("RDCRT6")=:dcd AND TRIM("RDNRT6")=:dno AND COALESCE(TRIM("STSRT6"),\'A\')=\'A\' ORDER BY "IDTRT6" DESC LIMIT 1'),
            {"cmp": r["cmp_code"], "dcd": r["dcd"], "dno": r["dno"]},
        ).mappings().first()

        dcd = r["dcd"]
        if dcd not in groups_map:
            info = KB_BY_DCD_AR.get(dcd, {})
            groups_map[dcd] = {
                "dcd": dcd, "label": info.get("label", r["dcd_th"]),
                "rows": [], "invoice_total": 0.0, "advance_total": 0.0,
            }
        groups_map[dcd]["rows"].append({
            "company_code": r["cmp_code"], "branch_code": r["brn_code"],
            "customer_code": r["cno"], "customer_name": (r["cno_en"] if is_en else r["cno_th"]) or r["cno"],
            "doc_date_dmy": yymmdd_to_dmy(r["doc_date"]), "dept_code": r["dep"],
            "doc_abbr": r["dcd_abbr"], "doc_no": r["dno"],
            "orig_amount": round(orig_amt, 2), "balance_amount": bal,
            "receipt_no": int(rt6["DNORT6"]) if rt6 else None,
            "receipt_date_dmy": yymmdd_to_dmy(rt6["IDTRT6"]) if rt6 else "",
            "receipt_status": "ออกใบเสร็จแล้ว" if r["flg"] == "P" else ("ออกบางส่วน" if r["flg"] == "S" else "ยังไม่ออกใบเสร็จ"),
        })
        if dcd == "171":
            groups_map[dcd]["advance_total"] = round(groups_map[dcd]["advance_total"] + bal, 2)
            grand_adv = round(grand_adv + bal, 2)
        else:
            groups_map[dcd]["invoice_total"] = round(groups_map[dcd]["invoice_total"] + bal, 2)
            grand_inv = round(grand_inv + bal, 2)

    return {
        "as_date_dmy": yymmdd_to_dmy(tymd),
        "groups": list(groups_map.values()),
        "grand_totals": {"invoice_total": grand_inv, "advance_total": grand_adv, "row_count": sum(len(g["rows"]) for g in groups_map.values())},
    }


def _run_kbr32x_section(
    db: Session,
    is_campaign: bool,
    company_code: Optional[str],
    branch_code: Optional[str],
    df: int,
    dt: int,
    tran_type: Optional[str],
    is_en: bool,
) -> Dict[str, Any]:
    date_col = 'a."SDTAM1"' if is_campaign else 'a."IDTAM1"'
    cno_filter = "TRIM(a.\"CNOAM1\") = '2400020'" if is_campaign else "TRIM(a.\"CNOAM1\") IN ('2300010', '2300020')"
    conds = [
        cno_filter,
        'COALESCE(TRIM(a."PRTAM1"), \'Y\') <> \'N\'',
        'COALESCE(TRIM(a."STSAM1"), \'A\') = \'A\'',
        f'{date_col} >= :df',
        f'{date_col} <= :dt',
    ]
    params: Dict[str, Any] = {"df": df, "dt": dt}
    if company_code and company_code.strip():
        conds.append('TRIM(a."CMPAM1") = :cmp')
        params["cmp"] = company_code.strip()
    if branch_code and branch_code.strip():
        conds.append('TRIM(a."BRNAM1") = :brn')
        params["brn"] = branch_code.strip()
    if tran_type and tran_type.strip() in KB_BY_CODE:
        conds.append('TRIM(a."DCDAM1") = :dcd')
        params["dcd"] = KB_BY_CODE[tran_type.strip()]["dcd_ar"]

    rows = db.execute(
        text(f'''
            SELECT TRIM(a."CMPAM1") AS cmp_code, TRIM(a."BRNAM1") AS brn_code,
                   TRIM(a."CNOAM1") AS cno, COALESCE(TRIM(c."TNMCM1"),'') AS cno_th, COALESCE(TRIM(c."ENMCM1"),'') AS cno_en,
                   TRIM(COALESCE(a."DEPAM1",'00')) AS dep,
                   TRIM(a."DCDAM1") AS dcd, TRIM(a."DNOAM1") AS dno,
                   a."IDTAM1" AS idt, a."SDTAM1" AS sdt,
                   TRIM(COALESCE(a."ATPAM1",'D')) AS atp, COALESCE(a."AMTAM1",0) AS amt,
                   TRIM(COALESCE(a."SERAM1",'')) AS ser,
                   COALESCE(TRIM(dc."ABBCDE"), TRIM(a."DCDAM1")) AS dcd_abbr
            FROM iszdta."BIKAM1" a
            LEFT JOIN iszdta."BIKCM1" c ON TRIM(a."CNOAM1") = TRIM(c."CNOCM1")
            LEFT JOIN iszdta."BIKCDE" dc ON TRIM(dc."FMTCDE")='1' AND TRIM(dc."CIDCDE")='DC' AND TRIM(dc."CNOCDE")=TRIM(a."DCDAM1")
            WHERE {" AND ".join(conds)}
            ORDER BY TRIM(a."CMPAM1"), TRIM(a."BRNAM1"), TRIM(a."CNOAM1"), TRIM(a."DEPAM1"), {date_col}, TRIM(a."DCDAM1"), TRIM(a."DNOAM1")
        '''),
        params,
    ).mappings().fetchall()

    docs: List[Dict[str, Any]] = []
    tot_dr = 0.0
    tot_cr = 0.0
    tot_bal = 0.0
    dept_totals: Dict[str, float] = defaultdict(float)
    cust_totals: Dict[str, float] = defaultdict(float)

    for r in rows:
        am6jog = _calc_am5_coupon_deduction(db, r["cmp_code"], r["brn_code"], r["cno"], r["ser"], r["dno"], check_cpn=False)
        wbal = round(float(r["amt"] or 0) - am6jog, 2)
        if wbal == 0:
            continue

        rt6 = db.execute(
            text('SELECT "DNORT6", "IDTRT6" FROM iszdta."BIKRT6" WHERE TRIM("CMPRT6")=:cmp AND TRIM("BRNRT6")=:brn AND TRIM("RDCRT6")=:dcd AND TRIM("RDNRT6")=:dno AND COALESCE(TRIM("STSRT6"),\'A\')=\'A\' ORDER BY "IDTRT6" DESC LIMIT 1'),
            {"cmp": r["cmp_code"], "brn": r["brn_code"], "dcd": r["dcd"], "dno": r["dno"]},
        ).mappings().first()

        mvs = db.execute(
            text('''
                SELECT COALESCE(TRIM(dc."ABBCDE"), TRIM(m."DCDAM2")) AS abbr,
                       m."DNOAM2" AS dno2, m."IDTAM2" AS idt2, m."CDTAM2" AS cdt2,
                       TRIM(COALESCE(m."PAYAM2",'')) AS pay, TRIM(COALESCE(m."BNKAM2",'')) AS bnk,
                       TRIM(COALESCE(m."NTEAM2",'')) AS chq, TRIM(COALESCE(m."NTPAM2",'')) AS ntp,
                       TRIM(COALESCE(m."ATPAM2",'C')) AS atp, COALESCE(m."AMTAM2",0) AS amt
                FROM iszdta."BIKAM2" m
                LEFT JOIN iszdta."BIKCDE" dc ON TRIM(dc."FMTCDE")='1' AND TRIM(dc."CIDCDE")='DC' AND TRIM(dc."CNOCDE")=TRIM(m."DCDAM2")
                WHERE TRIM(m."CMPAM2")=:cmp AND TRIM(m."BRNAM2")=:brn AND TRIM(m."CNOAM2")=:cno
                  AND TRIM(m."RDCAM2")=:dcd AND TRIM(m."RDNAM2")=:dno AND m."RDTAM2"=:idt
                  AND COALESCE(TRIM(m."STSAM2"),'A')='A'
                ORDER BY m."IDTAM2", m."DNOAM2", m."SEQAM2"
            '''),
            {"cmp": r["cmp_code"], "brn": r["brn_code"], "cno": r["cno"], "dcd": r["dcd"], "dno": r["dno"], "idt": r["idt"]},
        ).mappings().fetchall()

        doc_dr = wbal if r["atp"] == "D" else 0.0
        doc_cr = wbal if r["atp"] == "C" else 0.0
        movements = []
        for mv in mvs:
            m_amt = round(float(mv["amt"] or 0), 2)
            m_dr = m_amt if mv["atp"] == "D" else 0.0
            m_cr = m_amt if mv["atp"] == "C" else 0.0
            doc_dr += m_dr
            doc_cr += m_cr
            movements.append({
                "doc_abbr": mv["abbr"], "doc_no": int(mv["dno2"] or 0),
                "doc_date_dmy": yymmdd_to_dmy(mv["idt2"]),
                "cheque_date_dmy": yymmdd_to_dmy(mv["cdt2"]),
                "payin": mv["pay"], "bank_code": mv["bnk"], "cheque_no": mv["chq"],
                "dr_amount": m_dr, "cr_amount": m_cr,
            })

        doc_bal = round(doc_dr - doc_cr, 2)
        tot_dr = round(tot_dr + doc_dr, 2)
        tot_cr = round(tot_cr + doc_cr, 2)
        tot_bal = round(tot_bal + doc_bal, 2)
        dept_totals[r["dep"]] = round(dept_totals[r["dep"]] + doc_bal, 2)
        cust_totals[r["cno"]] = round(cust_totals[r["cno"]] + doc_bal, 2)

        docs.append({
            "company_code": r["cmp_code"], "branch_code": r["brn_code"],
            "customer_code": r["cno"], "customer_name": (r["cno_en"] if is_en else r["cno_th"]) or r["cno"],
            "dept_code": r["dep"],
            "doc_date_dmy": yymmdd_to_dmy(r["sdt"] if is_campaign else r["idt"]),
            "doc_abbr": r["dcd_abbr"], "doc_no": r["dno"],
            "receipt_no": int(rt6["DNORT6"]) if rt6 else None,
            "receipt_date_dmy": yymmdd_to_dmy(rt6["IDTRT6"]) if rt6 else "",
            "orig_amount": wbal, "doc_balance": doc_bal, "movements": movements,
        })

    return {
        "title": "การเคลื่อนไหวแคมเปญ" if is_campaign else "การเคลื่อนไหวเงินจ่ายคืนทั่วไป",
        "docs": docs,
        "dept_totals": dict(dept_totals),
        "cust_totals": dict(cust_totals),
        "total_dr": tot_dr, "total_cr": tot_cr, "total_balance": tot_bal,
    }


def report_kbr320(
    db: Session,
    company_code: Optional[str] = "99",
    branch_code: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    tran_type: Optional[str] = None,
    lang: str = "th",
) -> Dict[str, Any]:
    df = parse_date_to_yymmdd(date_from)
    dt = parse_date_to_yymmdd(date_to)
    if df <= 0 or dt <= 0:
        raise HTTPException(status_code=400, detail="กรุณาระบุช่วงวันที่เอกสารให้ครบถ้วน")
    is_en = (lang or "th").lower() == "en"
    t = (tran_type or "").strip()

    sections: Dict[str, Any] = {}
    if t != "4":
        sections["standard"] = _run_kbr32x_section(db, False, company_code, branch_code, df, dt, t, is_en)
    if t in ("4", ""):
        sections["campaign"] = _run_kbr32x_section(db, True, company_code, branch_code, df, dt, t, is_en)

    return {"date_from_dmy": yymmdd_to_dmy(df), "date_to_dmy": yymmdd_to_dmy(dt), "sections": sections}
