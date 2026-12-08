"""
ARM410C (Maintain Sales WHT Certificate) & ARR430C (Sales WHT Certificate Report)
100% faithful to AS/400 CUSSRC: ARM410, ARR430C, ARR430, ARR431, ARR430PT, ARR431PT.
Database: PostgreSQL iszdta."BIKPV2" (WTHPV2='R'), "BIKRT2", "BIKST3", "BIKCDE".
"""
from datetime import date
from typing import Any, Dict, List, Optional
from sqlalchemy.orm import Session
from sqlalchemy import text


def _parse_dmy_to_yymmdd(dmy: Optional[str]) -> int:
    if not dmy:
        return 0
    s = dmy.strip().replace("-", "/")
    parts = s.split("/")
    if len(parts) == 3:
        try:
            dd = int(parts[0])
            mm = int(parts[1])
            yy = int(parts[2])
            if yy > 2400:
                yy -= 543
            yy = yy % 100
            if 1 <= dd <= 31 and 1 <= mm <= 12:
                return yy * 10000 + mm * 100 + dd
        except ValueError:
            return 0
    digits = "".join(c for c in s if c.isdigit())
    if len(digits) == 6:
        dd, mm, yy = int(digits[:2]), int(digits[2:4]), int(digits[4:6])
        if 1 <= dd <= 31 and 1 <= mm <= 12:
            return yy * 10000 + mm * 100 + dd
    return 0


def _yymmdd_to_dmy(val: Any) -> str:
    try:
        n = int(val or 0)
    except (TypeError, ValueError):
        return "-"
    if n <= 0:
        return "-"
    s = str(n).zfill(6)
    return f"{s[4:6]}/{s[2:4]}/{s[0:2]}"


def _load_cde_map(db: Session, cid: str) -> Dict[str, str]:
    rows = db.execute(
        text('SELECT TRIM("CNOCDE") AS cno, TRIM("TNMCDE") AS tnm FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = :cid'),
        {"cid": cid},
    ).mappings().all()
    return {r["cno"]: r["tnm"] for r in rows}


def get_arm410_list(
    db: Session,
    company_code: str = "99",
    branch_code: str = "ALL",
    dept_code: str = "ALL",
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    rate_group: str = "ALL",
    status_filter: str = "ALL",
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """ARM410 RTN003: ดึงรายการหนังสือรับรองภาษีหัก ณ ที่จ่ายฝั่งขาย (BIKPV2: WTHPV2='R')"""
    cmp_val = (company_code or "99").strip()
    brn_val = (branch_code or "ALL").strip().upper()
    dep_val = (dept_code or "ALL").strip().upper()
    s_ymd = _parse_dmy_to_yymmdd(start_date)
    e_ymd = _parse_dmy_to_yymmdd(end_date)

    pt_map = _load_cde_map(db, "PT")
    dp_map = _load_cde_map(db, "DP")

    cond = [
        'TRIM(p2."CMPPV2") = :cmp',
        'TRIM(COALESCE(p2."WTHPV2", \'\')) = \'R\'',
        'COALESCE(NULLIF(TRIM(p2."STSPV2"), \'\'), \'A\') != \'I\'',
    ]
    params: Dict[str, Any] = {"cmp": cmp_val}
    if brn_val and brn_val != "ALL":
        cond.append('TRIM(p2."BRNPV2") = :brn')
        params["brn"] = brn_val
    if dep_val and dep_val != "ALL":
        cond.append('TRIM(p2."DEPPV2") = :dep')
        params["dep"] = dep_val
    if s_ymd > 0:
        cond.append('p2."IDTPV2" >= :s_ymd')
        params["s_ymd"] = s_ymd
    if e_ymd > 0:
        cond.append('p2."IDTPV2" <= :e_ymd')
        params["e_ymd"] = e_ymd
    if rate_group == "1":
        cond.append('COALESCE(p2."VPCPV2", 0) >= 1 AND COALESCE(p2."VPCPV2", 0) <= 2')
    elif rate_group == "2":
        cond.append('COALESCE(p2."VPCPV2", 0) >= 3')
    if status_filter == "PENDING":
        cond.append('TRIM(COALESCE(p2."VTPPV2", \'\')) != \'YY\'')
    elif status_filter == "CONFIRMED":
        cond.append('TRIM(COALESCE(p2."VTPPV2", \'\')) = \'YY\'')

    sql = text(f"""
        SELECT
            p2."YARPV2" AS yar, TRIM(p2."CMPPV2") AS cmp, TRIM(p2."BRNPV2") AS brn,
            TRIM(COALESCE(p2."DEPPV2", '')) AS dep, TRIM(p2."DCDPV2") AS dcd,
            p2."DNOPV2" AS dno, p2."SEQPV2" AS seq,
            p2."IDTPV2" AS idt, p2."TDTPV2" AS tdt,
            TRIM(COALESCE(p2."TAXPV2", '')) AS tax_no,
            TRIM(COALESCE(p2."VNOPV2", '')) AS vno,
            TRIM(COALESCE(p2."TNMPV2", '')) AS tnm,
            TRIM(COALESCE(p2."TA1PV2", '')) AS ta1,
            TRIM(COALESCE(p2."TA2PV2", '')) AS ta2,
            TRIM(COALESCE(p2."TPIPV2", '')) AS tpi,
            COALESCE(p2."VPCPV2", 0) AS vpc,
            COALESCE(p2."AMTPV2", 0) AS amt,
            COALESCE(p2."VAMPV2", 0) AS vam,
            TRIM(COALESCE(p2."VTPPV2", '')) AS vtp
        FROM iszdta."BIKPV2" p2
        WHERE {' AND '.join(cond)}
        ORDER BY p2."IDTPV2" DESC, p2."DNOPV2" DESC, p2."SEQPV2" ASC
    """)
    rows = db.execute(sql, params).mappings().all()

    q = (search or "").strip().lower()
    items: List[Dict[str, Any]] = []
    for r in rows:
        voucher_no = f"{r['dcd']}-{str(int(r['dno'] or 0)).zfill(6)}"
        cert_no = r["tax_no"] or ""
        payee = r["tnm"] or r["vno"] or ""
        if q and not (
            q in cert_no.lower()
            or q in payee.lower()
            or q in voucher_no.lower()
            or q in (r["vno"] or "").lower()
        ):
            continue
        tpi = r["tpi"] or ""
        dep = r["dep"] or ""
        items.append({
            "yar": int(r["yar"] or 0),
            "cmp": r["cmp"],
            "brn": r["brn"],
            "dep": dep,
            "dept_name": dp_map.get(dep, ""),
            "dcd": r["dcd"],
            "dno": int(r["dno"] or 0),
            "seq": int(r["seq"] or 0),
            "voucher_no": voucher_no,
            "doc_date": _yymmdd_to_dmy(r["idt"]),
            "cert_no": cert_no,
            "cert_date": _yymmdd_to_dmy(r["tdt"]),
            "customer_code": r["vno"],
            "payee_name": payee,
            "address": f"{r['ta1']} {r['ta2']}".strip(),
            "income_type_code": tpi,
            "income_type_name": pt_map.get(tpi, "ค่าบริการ / ค่าจ้าง"),
            "wht_rate": float(r["vpc"] or 0),
            "base_amount": round(float(r["amt"] or 0), 2),
            "wht_amount": round(float(r["vam"] or 0), 2),
            "confirmed": (r["vtp"] == "YY"),
        })

    return {
        "success": True,
        "total_count": len(items),
        "total_base": round(sum(i["base_amount"] for i in items), 2),
        "total_wht": round(sum(i["wht_amount"] for i in items), 2),
        "items": items,
    }


def update_arm410_cert(
    db: Session,
    yar: int,
    cmp: str,
    brn: str,
    dcd: str,
    dno: int,
    seq: int,
    cert_no: str,
    cert_date: str,
) -> Dict[str, Any]:
    """ARM410 UPDPV2: บันทึกแก้ไขเลขที่/วันที่หนังสือรับรอง (TAXPV2, TDTPV2) และตั้ง VTPPV2='YY'"""
    cno = (cert_no or "").strip()
    if not cno:
        return {"success": False, "error": "กรุณาระบุเลขที่หนังสือรับรองการหักภาษี ณ ที่จ่าย"}
    tdt_ymd = _parse_dmy_to_yymmdd(cert_date)
    if tdt_ymd <= 0:
        return {"success": False, "error": "รูปแบบวันที่ออกหนังสือรับรองไม่ถูกต้อง (กรุณาระบุ DD/MM/YY)"}

    today = date.today()
    today_ymd = (today.year % 100) * 10000 + today.month * 100 + today.day
    if tdt_ymd > today_ymd:
        return {"success": False, "error": "วันที่ออกหนังสือรับรองไม่สามารถเกินวันปัจจุบันได้"}

    res = db.execute(
        text("""
            UPDATE iszdta."BIKPV2"
            SET "TAXPV2" = :cno, "TDTPV2" = :tdt, "VTPPV2" = 'YY'
            WHERE "YARPV2" = :yar
              AND TRIM("CMPPV2") = :cmp
              AND TRIM("BRNPV2") = :brn
              AND TRIM("DCDPV2") = :dcd
              AND "DNOPV2" = :dno
              AND "SEQPV2" = :seq
        """),
        {
            "cno": cno[:15],
            "tdt": tdt_ymd,
            "yar": yar,
            "cmp": cmp.strip(),
            "brn": brn.strip(),
            "dcd": dcd.strip(),
            "dno": dno,
            "seq": seq,
        },
    )
    db.commit()
    if res.rowcount == 0:
        return {"success": False, "error": "ไม่พบรายการหนังสือรับรองที่ต้องการแก้ไขในระบบ"}
    return {
        "success": True,
        "message": f"บันทึกเลขที่หนังสือรับรอง {cno} เรียบร้อยแล้ว",
        "cert_no": cno,
        "cert_date": _yymmdd_to_dmy(tdt_ymd),
    }


def get_arr430_report(
    db: Session,
    company_code: str = "99",
    branch_code: str = "ALL",
    dept_code: str = "ALL",
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    rate_group: str = "ALL",
    report_type: str = "2",
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """
    ARR430C + ARR430/ARR431: รายงานหนังสือรับรองการหักภาษี ณ ที่จ่าย (ฝั่งขาย: WTHPV2='R', VPCPV2!=0)
    คำนวณฐานภาษีก่อน VAT (AMT1) ตามสูตร BRKL2 (BIKPV2 -> BIKRT2 -> BIKST3) พร้อมยอดรวมแยกแผนกและยอดรวมสุทธิ
    """
    cmp_val = (company_code or "99").strip()
    brn_val = (branch_code or "ALL").strip().upper()
    dep_val = (dept_code or "ALL").strip().upper()
    s_ymd = _parse_dmy_to_yymmdd(start_date)
    e_ymd = _parse_dmy_to_yymmdd(end_date)

    dp_map = _load_cde_map(db, "DP")
    pt_map = _load_cde_map(db, "PT")

    cond = [
        'TRIM(p2."CMPPV2") = :cmp',
        'TRIM(COALESCE(p2."WTHPV2", \'\')) = \'R\'',
        'COALESCE(p2."VPCPV2", 0) != 0',
        'COALESCE(NULLIF(TRIM(p2."STSPV2"), \'\'), \'A\') != \'I\'',
    ]
    params: Dict[str, Any] = {"cmp": cmp_val}
    if brn_val and brn_val != "ALL":
        cond.append('TRIM(p2."BRNPV2") = :brn')
        params["brn"] = brn_val
    if dep_val and dep_val != "ALL":
        cond.append('TRIM(p2."DEPPV2") = :dep')
        params["dep"] = dep_val
    if s_ymd > 0:
        cond.append('p2."IDTPV2" >= :s_ymd')
        params["s_ymd"] = s_ymd
    if e_ymd > 0:
        cond.append('p2."IDTPV2" <= :e_ymd')
        params["e_ymd"] = e_ymd
    if rate_group == "1":
        cond.append('COALESCE(p2."VPCPV2", 0) <= 2')
    elif rate_group == "2":
        cond.append('COALESCE(p2."VPCPV2", 0) > 2')

    sql = text(f"""
        SELECT
            p2."YARPV2" AS yar, TRIM(p2."CMPPV2") AS cmp, TRIM(p2."BRNPV2") AS brn,
            TRIM(COALESCE(p2."DEPPV2", '')) AS dep, TRIM(p2."DCDPV2") AS dcd,
            p2."DNOPV2" AS dno, p2."SEQPV2" AS seq,
            p2."IDTPV2" AS idt, p2."TDTPV2" AS tdt,
            TRIM(COALESCE(p2."TAXPV2", '')) AS tax_no,
            TRIM(COALESCE(p2."VNOPV2", '')) AS vno,
            TRIM(COALESCE(p2."TNMPV2", '')) AS tnm,
            TRIM(COALESCE(p2."TA1PV2", '')) AS ta1,
            TRIM(COALESCE(p2."TA2PV2", '')) AS ta2,
            TRIM(COALESCE(p2."TPIPV2", '')) AS tpi,
            COALESCE(p2."VPCPV2", 0) AS vpc,
            COALESCE(p2."AMTPV2", 0) AS amt,
            COALESCE(p2."VAMPV2", 0) AS vam,
            TRIM(COALESCE(r2."RDCRT2", '')) AS rdc_rt2,
            TRIM(COALESCE(s3."VATST3", '')) AS vat_st3
        FROM iszdta."BIKPV2" p2
        LEFT JOIN LATERAL (
            SELECT r2."RDCRT2", r2."RDNRT2", r2."RDTRT2"
            FROM iszdta."BIKRT2" r2
            WHERE TRIM(r2."CMPRT2") = TRIM(p2."CMPPV2")
              AND TRIM(r2."BRNRT2") = TRIM(p2."BRNPV2")
              AND TRIM(r2."DCDRT2") = '171'
              AND r2."DNORT2" = p2."RDNPV2"
            ORDER BY r2."SEQRT2" ASC LIMIT 1
        ) r2 ON TRUE
        LEFT JOIN LATERAL (
            SELECT s3."VATST3"
            FROM iszdta."BIKST3" s3
            WHERE TRIM(s3."CMPST3") = TRIM(p2."CMPPV2")
              AND TRIM(s3."BRNST3") = TRIM(p2."BRNPV2")
              AND TRIM(s3."DCDST3") = TRIM(r2."RDCRT2")
              AND s3."DNOST3" = CAST(NULLIF(REGEXP_REPLACE(TRIM(COALESCE(r2."RDNRT2", '')), '[^0-9]', '', 'g'), '') AS NUMERIC)
            ORDER BY s3."SEQST3" ASC LIMIT 1
        ) s3 ON (r2."RDCRT2" IS NOT NULL AND TRIM(COALESCE(r2."RDNRT2", '')) != '')
        WHERE {' AND '.join(cond)}
        ORDER BY p2."BRNPV2" ASC, p2."DEPPV2" ASC, p2."IDTPV2" ASC, p2."DNOPV2" ASC, p2."SEQPV2" ASC
    """)
    rows = db.execute(sql, params).mappings().all()

    q = (search or "").strip().lower()
    items: List[Dict[str, Any]] = []
    dept_totals: Dict[str, Dict[str, Any]] = {}
    seq_no = 0
    for r in rows:
        dcd = r["dcd"] or ""
        seq = int(r["seq"] or 0)
        voucher_no = f"{dcd}-{str(int(r['dno'] or 0)).zfill(6)}"
        payee = r["tnm"] or r["vno"] or ""
        cert_no = r["tax_no"] or ""
        if q and not (
            q in payee.lower()
            or q in cert_no.lower()
            or q in voucher_no.lower()
            or q in (r["vno"] or "").lower()
        ):
            continue

        # ARR430 BRKL2 L214-308: คำนวณฐานภาษีก่อน VAT (AMT1)
        amt_raw = float(r["amt"] or 0)
        if dcd == "401" and seq == 3:
            amt1 = round(amt_raw, 2)
        elif "100" <= dcd <= "999" and dcd != "402":
            if (r["vat_st3"] or "").upper() == "Y" or (r["rdc_rt2"] or "") == "125":
                amt1 = round(amt_raw / 1.07, 2)
            else:
                amt1 = round(amt_raw, 2)
        else:
            amt1 = round(amt_raw, 2)

        v3p = round(float(r["vam"] or 0), 2)
        dep = r["dep"] or ""
        dep_key = f"{r['brn']}-{dep}" if dep else r["brn"]
        dep_name = dp_map.get(dep, "")
        seq_no += 1

        if dep_key not in dept_totals:
            dept_totals[dep_key] = {
                "dept_code": dep_key,
                "dept_name": dep_name,
                "count": 0,
                "base_amount": 0.0,
                "wht_amount": 0.0,
            }
        dept_totals[dep_key]["count"] += 1
        dept_totals[dep_key]["base_amount"] = round(dept_totals[dep_key]["base_amount"] + amt1, 2)
        dept_totals[dep_key]["wht_amount"] = round(dept_totals[dep_key]["wht_amount"] + v3p, 2)

        items.append({
            "seq_no": seq_no,
            "brn": r["brn"],
            "dep": dep,
            "dept_key": dep_key,
            "dept_name": dep_name,
            "voucher_no": voucher_no,
            "doc_date": _yymmdd_to_dmy(r["idt"]),
            "payee_name": payee,
            "address1": r["ta1"] or "",
            "address2": r["ta2"] or "",
            "address": f"{r['ta1']} {r['ta2']}".strip(),
            "cert_date": _yymmdd_to_dmy(r["tdt"]),
            "cert_no": cert_no,
            "income_type_code": r["tpi"] or "",
            "income_type_name": pt_map.get(r["tpi"] or "", "ค่าบริการ / ค่าจ้าง"),
            "wht_rate": float(r["vpc"] or 0),
            "base_amount": amt1,
            "wht_amount": v3p,
        })

    rate_label = "1–2%" if rate_group == "1" else ("3–10%" if rate_group == "2" else "ทั้งหมด (1–10%)")
    return {
        "success": True,
        "report_type": report_type,
        "rate_label": rate_label,
        "total_count": len(items),
        "total_base": round(sum(i["base_amount"] for i in items), 2),
        "total_wht": round(sum(i["wht_amount"] for i in items), 2),
        "dept_totals": list(dept_totals.values()),
        "items": items,
    }
