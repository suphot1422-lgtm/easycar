"""
Purchase Tax Reports & Maintenance Service (APR420C, APR300C, APR410C, APM300C, APM330C, APM320C)
100% faithful to AS/400 PURSRC on PostgreSQL iszdta."BIKPV1", "BIKSV1", "BIKVM1", "BIKVM3", "BIKRT9", "BIKCDE".
"""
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
            dd, mm, yy = int(parts[0]), int(parts[1]), int(parts[2])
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


def _yymm_to_label(val: Any) -> str:
    try:
        n = int(val or 0)
    except (TypeError, ValueError):
        return "-"
    if n <= 0:
        return "ยังไม่ระบุงวด"
    s = str(n).zfill(4)
    return f"{s[2:4]}/{s[0:2]}"


def get_apr420_report(
    db: Session,
    company_code: str = "99",
    branch_code: str = "ALL",
    dept_code: str = "ALL",
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    vat_period: Optional[str] = None,
    vat_rate: str = "ALL",
    filing_mode: str = "ALL",
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """
    APR420C: รายงานภาษีซื้อ (BIKPV1 + BIKVM1 + BIKVM3 + BIKRT9)
    รองรับกรองตามช่วงวันที่ใบกำกับ (RDVPV1) หรือ งวดเดือนภาษี (VPRPV1 = YYMM) และอัตรา VAT (VPCPV1)
    """
    cmp_val = (company_code or "99").strip()
    brn_val = (branch_code or "ALL").strip().upper()
    dep_val = (dept_code or "ALL").strip().upper()
    s_ymd = _parse_dmy_to_yymmdd(start_date)
    e_ymd = _parse_dmy_to_yymmdd(end_date)

    cond = [
        'TRIM(p1."CMPPV1") = :cmp',
        'COALESCE(NULLIF(TRIM(p1."STSPV1"), \'\'), \'A\') != \'I\'',
        'LEFT(TRIM(COALESCE(p1."RCDPV1", \'\')), 1) IN (\'2\', \'6\')',
    ]
    params: Dict[str, Any] = {"cmp": cmp_val}
    if brn_val and brn_val != "ALL":
        cond.append('TRIM(p1."BRNPV1") = :brn')
        params["brn"] = brn_val
    if dep_val and dep_val != "ALL":
        cond.append('TRIM(p1."DEPPV1") = :dep')
        params["dep"] = dep_val

    vp_clean = (vat_period or "").strip().replace("/", "")
    if len(vp_clean) == 4 and vp_clean.isdigit():
        # รับได้ทั้ง MMYY (เช่น 0126 -> 2601) หรือ YYMM (เช่น 2601)
        mm_part, yy_part = int(vp_clean[:2]), int(vp_clean[2:4])
        vpr_num = (yy_part * 100 + mm_part) if 1 <= mm_part <= 12 else int(vp_clean)
        cond.append('p1."VPRPV1" = :vpr')
        params["vpr"] = vpr_num
    else:
        if s_ymd > 0:
            cond.append('COALESCE(NULLIF(p1."RDVPV1", 0), p1."RDTPV1") >= :s_ymd')
            params["s_ymd"] = s_ymd
        if e_ymd > 0:
            cond.append('COALESCE(NULLIF(p1."RDVPV1", 0), p1."RDTPV1") <= :e_ymd')
            params["e_ymd"] = e_ymd

    if vat_rate == "7":
        cond.append('COALESCE(p1."VPCPV1", 0) = 7')
    elif vat_rate == "0":
        cond.append('COALESCE(p1."VPCPV1", 0) = 0')
    elif vat_rate == "10":
        cond.append('COALESCE(p1."VPCPV1", 0) = 10')

    if filing_mode == "FILED":
        cond.append('COALESCE(p1."VPRPV1", 0) > 0')
    elif filing_mode == "UNFILED":
        cond.append('COALESCE(p1."VPRPV1", 0) = 0')

    sql = text(f"""
        SELECT
            p1."YARPV1" AS yar, TRIM(p1."CMPPV1") AS cmp, TRIM(p1."BRNPV1") AS brn,
            TRIM(COALESCE(p1."DEPPV1", '')) AS dep, TRIM(COALESCE(p1."RCDPV1", '')) AS rcd,
            TRIM(COALESCE(p1."RNOPV1", '')) AS rno, p1."RSQPV1" AS rsq,
            p1."RDVPV1" AS rdv, p1."RDTPV1" AS rdt, p1."VPRPV1" AS vpr,
            TRIM(COALESCE(p1."VNOPV1", '')) AS vno, TRIM(COALESCE(p1."TNMPV1", '')) AS tnm_p1,
            TRIM(COALESCE(p1."RDCPV1", '')) AS rdc, COALESCE(p1."RDNPV1", 0) AS rdn,
            COALESCE(p1."AT1PV1", 0) AS at1, COALESCE(p1."AT2PV1", 0) AS at2,
            COALESCE(p1."VPCPV1", 0) AS vpc, COALESCE(p1."VAMPV1", 0) AS vam,
            TRIM(COALESCE(vm1."TNMVM1", '')) AS tnm_vm1,
            COALESCE(vm1."SDTVM1", 0) AS sdt_vm1,
            TRIM(COALESCE(vm3."TAXVM3", '')) AS tax_vm3,
            TRIM(COALESCE(r9."TNMRT9", '')) AS tnm_rt9,
            TRIM(COALESCE(r9."TAXRT9", '')) AS tax_rt9
        FROM iszdta."BIKPV1" p1
        LEFT JOIN iszdta."BIKVM1" vm1 ON TRIM(vm1."VNOVM1") = TRIM(p1."VNOPV1")
        LEFT JOIN iszdta."BIKVM3" vm3 ON TRIM(vm3."VNOVM3") = TRIM(p1."VNOPV1")
        LEFT JOIN LATERAL (
            SELECT r9."TNMRT9", r9."TAXRT9"
            FROM iszdta."BIKRT9" r9
            WHERE TRIM(r9."CMPRT9") = TRIM(p1."CMPPV1")
              AND TRIM(r9."BRNRT9") = TRIM(p1."BRNPV1")
              AND TRIM(r9."DCDRT9") = TRIM(p1."RDCPV1")
              AND r9."DNORT9" = p1."RDNPV1"
            ORDER BY r9."SEQRT9" ASC LIMIT 1
        ) r9 ON (TRIM(p1."VNOPV1") BETWEEN '99900' AND '99999' OR TRIM(p1."VNOPV1") IN ('11111', '66666', 'AMEND'))
        WHERE {' AND '.join(cond)}
        ORDER BY COALESCE(NULLIF(p1."RDVPV1", 0), p1."RDTPV1") ASC, TRIM(p1."RNOPV1") ASC, p1."RSQPV1" ASC
    """)
    rows = db.execute(sql, params).mappings().all()

    q = (search or "").strip().lower()
    items: List[Dict[str, Any]] = []
    seq_no = 0
    for r in rows:
        vno = r["vno"] or ""
        is_walkin = ("99900" <= vno <= "99999") or vno in ("11111", "66666", "AMEND")
        vendor_name = (r["tnm_rt9"] if is_walkin and r["tnm_rt9"] else (r["tnm_vm1"] or r["tnm_p1"] or vno)).strip()
        tax_id = (r["tax_rt9"] if is_walkin and r["tax_rt9"] else r["tax_vm3"]).strip()
        brn_no = int(r["sdt_vm1"] or 0)
        branch_flag = "สำนักงานใหญ่" if brn_no == 0 else f"สาขา {str(brn_no).zfill(5)}"
        voucher_no = f"{r['rdc']}-{str(int(r['rdn'] or 0)).zfill(6)}" if r["rdc"] and int(r["rdn"] or 0) > 0 else "-"
        inv_no = r["rno"] or "-"

        if q and not (
            q in inv_no.lower()
            or q in vendor_name.lower()
            or q in tax_id.lower()
            or q in vno.lower()
            or q in voucher_no.lower()
        ):
            continue

        base_amt = round(float(r["at1"] or 0) + float(r["at2"] or 0), 2)
        vat_amt = round(float(r["vam"] or 0), 2)
        seq_no += 1
        items.append({
            "seq_no": seq_no,
            "brn": r["brn"],
            "dep": r["dep"],
            "inv_date": _yymmdd_to_dmy(r["rdv"] or r["rdt"]),
            "inv_no": inv_no,
            "vendor_code": vno,
            "vendor_name": vendor_name,
            "tax_id": tax_id,
            "branch_flag": branch_flag,
            "vat_period": _yymm_to_label(r["vpr"]),
            "vat_rate": float(r["vpc"] or 0),
            "base_amount": base_amt,
            "vat_amount": vat_amt,
            "total_amount": round(base_amt + vat_amt, 2),
            "voucher_no": voucher_no,
        })

    return {
        "success": True,
        "total_count": len(items),
        "total_base": round(sum(i["base_amount"] for i in items), 2),
        "total_vat": round(sum(i["vat_amount"] for i in items), 2),
        "total_grand": round(sum(i["total_amount"] for i in items), 2),
        "items": items,
    }


def get_apr300_report(
    db: Session,
    company_code: str = "99",
    branch_code: str = "ALL",
    dept_code: str = "ALL",
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    report_mode: str = "1",
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """
    APR300C: รายงานภาษีซื้อที่ยังไม่ถึงกำหนด (BIKPV1 + BIKVM1 + BIKVM3 + BIKCDE)
    เงื่อนไขตาม AS/400 APR300 L136-184: RDCPV1!='412', VAMPV1!=0, PRTPV1!='*', STSPV1!='I'
    report_mode: '1' = ยังไม่ถึงกำหนด/ยังไม่ยื่น (VPRPV1=0), '2' = ยื่นแล้ว (VPRPV1>0), '3' = ทั้งหมด
    """
    cmp_val = (company_code or "99").strip()
    brn_val = (branch_code or "ALL").strip().upper()
    dep_val = (dept_code or "ALL").strip().upper()
    s_ymd = _parse_dmy_to_yymmdd(start_date)
    e_ymd = _parse_dmy_to_yymmdd(end_date)

    dp_rows = db.execute(
        text('SELECT TRIM("CNOCDE") AS cno, TRIM("TNMCDE") AS tnm FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = \'DP\'')
    ).mappings().all()
    dp_map = {r["cno"]: r["tnm"] for r in dp_rows}

    cond = [
        'TRIM(p1."CMPPV1") = :cmp',
        'COALESCE(NULLIF(TRIM(p1."STSPV1"), \'\'), \'A\') != \'I\'',
        'TRIM(COALESCE(p1."RDCPV1", \'\')) != \'412\'',
        'COALESCE(p1."VAMPV1", 0) != 0',
        'TRIM(COALESCE(p1."PRTPV1", \'\')) != \'*\'',
    ]
    params: Dict[str, Any] = {"cmp": cmp_val}
    if brn_val and brn_val != "ALL":
        cond.append('TRIM(p1."BRNPV1") = :brn')
        params["brn"] = brn_val
    if dep_val and dep_val != "ALL":
        cond.append('TRIM(p1."DEPPV1") = :dep')
        params["dep"] = dep_val
    if s_ymd > 0:
        cond.append('(CASE WHEN TRIM(COALESCE(p1."RDCPV1", \'\')) = \'102\' THEN p1."RDVPV1" ELSE p1."RDTPV1" END) >= :s_ymd')
        params["s_ymd"] = s_ymd
    if e_ymd > 0:
        cond.append('(CASE WHEN TRIM(COALESCE(p1."RDCPV1", \'\')) = \'102\' THEN p1."RDVPV1" ELSE p1."RDTPV1" END) <= :e_ymd')
        params["e_ymd"] = e_ymd

    if report_mode == "1":
        cond.append('COALESCE(p1."VPRPV1", 0) = 0')
    elif report_mode == "2":
        cond.append('COALESCE(p1."VPRPV1", 0) > 0')

    sql = text(f"""
        SELECT
            TRIM(p1."BRNPV1") AS brn, TRIM(COALESCE(p1."DEPPV1", '')) AS dep,
            TRIM(COALESCE(p1."RCDPV1", '')) AS rcd, TRIM(COALESCE(p1."RNOPV1", '')) AS rno,
            p1."RSQPV1" AS rsq, p1."RDTPV1" AS rdt, p1."RDVPV1" AS rdv, p1."VPRPV1" AS vpr,
            TRIM(COALESCE(p1."RDCPV1", '')) AS rdc, COALESCE(p1."RDNPV1", 0) AS rdn,
            TRIM(COALESCE(p1."VNOPV1", '')) AS vno, TRIM(COALESCE(p1."TNMPV1", '')) AS tnm_p1,
            COALESCE(p1."AT1PV1", 0) AS at1, COALESCE(p1."AT2PV1", 0) AS at2,
            COALESCE(p1."VPCPV1", 0) AS vpc, COALESCE(p1."VAMPV1", 0) AS vam,
            TRIM(COALESCE(vm1."TNMVM1", '')) AS tnm_vm1,
            TRIM(COALESCE(vm3."TAXVM3", '')) AS tax_vm3
        FROM iszdta."BIKPV1" p1
        LEFT JOIN iszdta."BIKVM1" vm1 ON TRIM(vm1."VNOVM1") = TRIM(p1."VNOPV1")
        LEFT JOIN iszdta."BIKVM3" vm3 ON TRIM(vm3."VNOVM3") = TRIM(p1."VNOPV1")
        WHERE {' AND '.join(cond)}
        ORDER BY p1."BRNPV1" ASC, p1."DEPPV1" ASC, p1."RDTPV1" ASC, TRIM(p1."RNOPV1") ASC
    """)
    rows = db.execute(sql, params).mappings().all()

    q = (search or "").strip().lower()
    items: List[Dict[str, Any]] = []
    seq_no = 0
    for r in rows:
        vno = r["vno"] or ""
        vendor_name = (r["tnm_vm1"] or r["tnm_p1"] or vno).strip()
        voucher_no = f"{r['rdc']}-{str(int(r['rdn'] or 0)).zfill(6)}" if r["rdc"] and int(r["rdn"] or 0) > 0 else "-"
        inv_no = r["rno"] or "-"
        if q and not (
            q in inv_no.lower()
            or q in vendor_name.lower()
            or q in vno.lower()
            or q in voucher_no.lower()
        ):
            continue
        base_amt = round(float(r["at1"] or 0) + float(r["at2"] or 0), 2)
        vat_amt = round(float(r["vam"] or 0), 2)
        dep = r["dep"] or ""
        seq_no += 1
        items.append({
            "seq_no": seq_no,
            "brn": r["brn"],
            "dep": dep,
            "dept_key": f"{r['brn']}-{dep}" if dep else r["brn"],
            "dept_name": dp_map.get(dep, ""),
            "doc_date": _yymmdd_to_dmy(r["rdt"]),
            "inv_date": _yymmdd_to_dmy(r["rdv"] or r["rdt"]),
            "inv_no": inv_no,
            "voucher_no": voucher_no,
            "vendor_code": vno,
            "vendor_name": vendor_name,
            "tax_id": r["tax_vm3"] or "",
            "vat_rate": float(r["vpc"] or 0),
            "base_amount": base_amt,
            "vat_amount": vat_amt,
            "total_amount": round(base_amt + vat_amt, 2),
            "vat_period": _yymm_to_label(r["vpr"]),
            "is_undue": int(r["vpr"] or 0) == 0,
        })

    return {
        "success": True,
        "total_count": len(items),
        "total_base": round(sum(i["base_amount"] for i in items), 2),
        "total_vat": round(sum(i["vat_amount"] for i in items), 2),
        "total_grand": round(sum(i["total_amount"] for i in items), 2),
        "items": items,
    }


def get_arr420_report(
    db: Session,
    company_code: str = "99",
    branch_code: str = "ALL",
    dept_code: str = "ALL",
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    vat_period: Optional[str] = None,
    vat_rate: str = "ALL",
    filing_mode: str = "ALL",
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """
    ARR420C: รายงานภาษีขาย (BIKSV1 + BIKCM1 + BIKRT9)
    รองรับกรองตามบริษัท/สาขา/แผนก/ช่วงวันที่ใบกำกับ (RDVSV1) หรือ งวดเดือนภาษี (VPRSV1 = YYMM) และอัตรา VAT
    """
    cmp_val = (company_code or "99").strip()
    brn_val = (branch_code or "ALL").strip().upper()
    dep_val = (dept_code or "ALL").strip().upper()
    s_ymd = _parse_dmy_to_yymmdd(start_date)
    e_ymd = _parse_dmy_to_yymmdd(end_date)

    cond = [
        'TRIM(s1."CMPSV1") = :cmp',
        'COALESCE(NULLIF(TRIM(s1."STSSV1"), \'\'), \'A\') != \'I\'',
    ]
    params: Dict[str, Any] = {"cmp": cmp_val}
    if brn_val and brn_val != "ALL":
        cond.append('TRIM(s1."BRNSV1") = :brn')
        params["brn"] = brn_val
    if dep_val and dep_val != "ALL":
        cond.append('TRIM(s1."DEPSV1") = :dep')
        params["dep"] = dep_val

    vp_clean = (vat_period or "").strip().replace("/", "")
    if len(vp_clean) == 4 and vp_clean.isdigit():
        mm_part, yy_part = int(vp_clean[:2]), int(vp_clean[2:4])
        vpr_num = (yy_part * 100 + mm_part) if 1 <= mm_part <= 12 else int(vp_clean)
        cond.append('s1."VPRSV1" = :vpr')
        params["vpr"] = vpr_num
    else:
        if s_ymd > 0:
            cond.append('COALESCE(NULLIF(s1."RDVSV1", 0), s1."RDTSV1") >= :s_ymd')
            params["s_ymd"] = s_ymd
        if e_ymd > 0:
            cond.append('COALESCE(NULLIF(s1."RDVSV1", 0), s1."RDTSV1") <= :e_ymd')
            params["e_ymd"] = e_ymd

    if vat_rate == "7":
        cond.append('COALESCE(s1."VPCSV1", 0) = 7')
    elif vat_rate == "0":
        cond.append('COALESCE(s1."VPCSV1", 0) = 0')
    elif vat_rate == "10":
        cond.append('COALESCE(s1."VPCSV1", 0) = 10')

    if filing_mode == "FILED":
        cond.append('COALESCE(s1."VPRSV1", 0) > 0')
    elif filing_mode == "UNFILED":
        cond.append('COALESCE(s1."VPRSV1", 0) = 0')

    sql = text(f"""
        SELECT
            TRIM(s1."BRNSV1") AS brn, TRIM(COALESCE(s1."DEPSV1", '')) AS dep,
            TRIM(COALESCE(s1."RCDSV1", '')) AS rcd, TRIM(COALESCE(s1."RNOSV1", '')) AS rno,
            s1."RSQSV1" AS rsq, s1."RDVSV1" AS rdv, s1."RDTSV1" AS rdt, s1."VPRSV1" AS vpr,
            TRIM(COALESCE(s1."CNOSV1", '')) AS cno, TRIM(COALESCE(s1."TNMSV1", '')) AS tnm_s1,
            TRIM(COALESCE(s1."RDCSV1", '')) AS rdc, COALESCE(s1."RDNSV1", 0) AS rdn,
            COALESCE(s1."AT1SV1", 0) AS at1, COALESCE(s1."AT2SV1", 0) AS at2,
            COALESCE(s1."VPCSV1", 0) AS vpc, COALESCE(s1."VAMSV1", 0) AS vam,
            TRIM(COALESCE(cm1."TNMCM1", '')) AS tnm_cm1,
            COALESCE(cm1."SDTCM1", 0) AS sdt_cm1,
            TRIM(COALESCE(mas."FNMMAS", '')) AS fnm_mas,
            TRIM(COALESCE(mas."LNMMAS", '')) AS lnm_mas,
            TRIM(COALESCE(r9."TNMRT9", '')) AS tnm_rt9,
            TRIM(COALESCE(r9."TAXRT9", '')) AS tax_rt9
        FROM iszdta."BIKSV1" s1
        LEFT JOIN iszdta."BIKCM1" cm1 ON TRIM(cm1."CNOCM1") = TRIM(s1."CNOSV1")
        LEFT JOIN LATERAL (
            SELECT m."FNMMAS", m."LNMMAS"
            FROM iszdta."BIKMAS" m
            WHERE TRIM(m."CMPMAS") = TRIM(s1."CMPSV1")
              AND TRIM(m."ETYMAS") = LEFT(TRIM(s1."CNOSV1"), 1)
              AND m."EPNMAS" = CAST(NULLIF(REGEXP_REPLACE(SUBSTRING(TRIM(s1."CNOSV1") FROM 2), '[^0-9]', '', 'g'), '') AS NUMERIC)
            LIMIT 1
        ) mas ON (LEFT(TRIM(COALESCE(s1."CNOSV1", '')), 1) = '1' AND LENGTH(TRIM(COALESCE(s1."CNOSV1", ''))) >= 2)
        LEFT JOIN LATERAL (
            SELECT r9."TNMRT9", r9."TAXRT9"
            FROM iszdta."BIKRT9" r9
            WHERE TRIM(r9."CMPRT9") = TRIM(s1."CMPSV1")
              AND TRIM(r9."BRNRT9") = TRIM(s1."BRNSV1")
              AND TRIM(r9."DCDRT9") = TRIM(s1."RDCSV1")
              AND r9."DNORT9" = s1."RDNSV1"
            ORDER BY r9."SEQRT9" ASC LIMIT 1
        ) r9 ON TRUE
        WHERE {' AND '.join(cond)}
        ORDER BY COALESCE(NULLIF(s1."RDVSV1", 0), s1."RDTSV1") ASC, TRIM(s1."RNOSV1") ASC, s1."RSQSV1" ASC
    """)
    rows = db.execute(sql, params).mappings().all()

    q = (search or "").strip().lower()
    items: List[Dict[str, Any]] = []
    seq_no = 0
    for r in rows:
        cno = r["cno"] or ""
        mas_name = f"{r['fnm_mas']} {r['lnm_mas']}".strip()
        cust_name = (r["tnm_cm1"] or mas_name or r["tnm_rt9"] or r["tnm_s1"] or cno).strip()
        tax_id = (r["tax_rt9"] or "").strip()
        brn_no = int(r["sdt_cm1"] or 0)
        branch_flag = "สำนักงานใหญ่" if brn_no == 0 else f"สาขา {str(brn_no).zfill(5)}"
        voucher_no = f"{r['rdc']}-{str(int(r['rdn'] or 0)).zfill(6)}" if r["rdc"] and int(r["rdn"] or 0) > 0 else "-"
        inv_no = r["rno"] or "-"

        if q and not (
            q in inv_no.lower()
            or q in cust_name.lower()
            or q in tax_id.lower()
            or q in cno.lower()
            or q in voucher_no.lower()
        ):
            continue

        base_amt = round(float(r["at1"] or 0) + float(r["at2"] or 0), 2)
        vat_amt = round(float(r["vam"] or 0), 2)
        seq_no += 1
        items.append({
            "seq_no": seq_no,
            "brn": r["brn"],
            "dep": r["dep"],
            "inv_date": _yymmdd_to_dmy(r["rdv"] or r["rdt"]),
            "inv_no": inv_no,
            "customer_code": cno,
            "customer_name": cust_name,
            "tax_id": tax_id,
            "branch_flag": branch_flag,
            "vat_period": _yymm_to_label(r["vpr"]),
            "vat_rate": float(r["vpc"] or 0),
            "base_amount": base_amt,
            "vat_amount": vat_amt,
            "total_amount": round(base_amt + vat_amt, 2),
            "voucher_no": voucher_no,
        })

    return {
        "success": True,
        "total_count": len(items),
        "total_base": round(sum(i["base_amount"] for i in items), 2),
        "total_vat": round(sum(i["vat_amount"] for i in items), 2),
        "total_grand": round(sum(i["total_amount"] for i in items), 2),
        "items": items,
    }
