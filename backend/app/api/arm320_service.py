"""
ARM320C Service: เลือกใบกำกับภาษีขายที่ต้องการทำการยื่น ภ.พ.30
100% faithful to AS/400 ISZLIB/CUSSRC(ARM320 / ARM320S / ARM320C) on PostgreSQL iszdta.
Tables: BIKSV1, BIKPM1, BIKCM1, BIKMAS, BIKRT9, BIKCDE.
"""
from datetime import date, datetime
from typing import Any, Dict, List, Optional, Tuple
from sqlalchemy import text
from sqlalchemy.orm import Session

ALLOWED_SELECT_RCDS = ("112", "115", "151", "153", "154", "171", "902")
ALLOWED_VTE = ("1", "5", "7")
VPC_OPT_MAP: Dict[str, int] = {"1": 0, "2": 7, "3": 10}


class Arm320ValidationError(Exception):
    """Validation error carrying target UI field name and Thai message."""

    def __init__(self, field: str, message: str) -> None:
        super().__init__(message)
        self.field = field
        self.message = message


def _round2(val: Any) -> float:
    num = float(val or 0.0)
    return round(num + 1e-12, 2) if num >= 0 else round(num - 1e-12, 2)


def _yymmdd_to_dmy(val: Any) -> str:
    try:
        n = int(val or 0)
    except (TypeError, ValueError):
        return "-"
    if n <= 0:
        return "-"
    s = str(n).zfill(6)
    return f"{s[4:6]}/{s[2:4]}/{s[0:2]}"


def _yymm_to_mmyy(val: Any) -> str:
    try:
        n = int(val or 0)
    except (TypeError, ValueError):
        return ""
    if n <= 0:
        return ""
    s = str(n).zfill(4)
    return f"{s[2:4]}/{s[0:2]}"


def _ebcdic_sort_key(code: str) -> Tuple[int, int, str]:
    c = (code or "").strip()
    if not c:
        return (2, 0, "")
    is_digit = 1 if c[0].isdigit() else 0
    if c.isdigit():
        return (is_digit, 0, c.zfill(12))
    return (is_digit, 1, c)


def _parse_mmyy(month_str: Optional[str]) -> Tuple[int, int, int, str]:
    """Parse MM/YY or MMYY (AS/400 RTN002 MSG# 0099) -> (mm, yy, vpr_int, norm_str)."""
    raw = (month_str or "").strip().replace("-", "/")
    mm = yy = 0
    if "/" in raw:
        parts = [p.strip() for p in raw.split("/")]
        if len(parts) != 2 or not parts[0].isdigit() or not parts[1].isdigit():
            raise Arm320ValidationError("month", "รูปแบบเดือนภาษีไม่ถูกต้อง กรุณาระบุเดือน 01–12 ในรูปแบบ MM/YY")
        mm = int(parts[0])
        y_raw = int(parts[1])
        if y_raw > 2400:
            y_raw -= 543
        yy = y_raw % 100
    else:
        digits = "".join(c for c in raw if c.isdigit())
        if len(digits) != 4:
            raise Arm320ValidationError("month", "รูปแบบเดือนภาษีไม่ถูกต้อง กรุณาระบุเดือน 01–12 ในรูปแบบ MM/YY")
        mm = int(digits[:2])
        yy = int(digits[2:4])

    if not (1 <= mm <= 12) or not (0 <= yy <= 50):
        raise Arm320ValidationError("month", "เดือนภาษีต้องอยู่ระหว่าง 01 ถึง 12 และปี 00–50 (รูปแบบ MM/YY)")

    vpr_int = yy * 100 + mm
    return mm, yy, vpr_int, f"{mm:02d}/{yy:02d}"


def _parse_dmy_optional(date_str: Optional[str]) -> Optional[int]:
    """Parse optional DD/MM/YY, DD/MM/YYYY, or DDMMYY into YYMMDD integer, returning None if incomplete."""
    raw = (date_str or "").strip().replace("-", "/")
    if not raw:
        return None
    dd = mm = yy = 0
    if "/" in raw:
        parts = [p.strip() for p in raw.split("/")]
        if len(parts) != 3 or not all(p.isdigit() for p in parts):
            return None
        dd, mm, y_raw = int(parts[0]), int(parts[1]), int(parts[2])
        if y_raw > 2400:
            y_raw -= 543
        yy = y_raw % 100
    else:
        digits = "".join(c for c in raw if c.isdigit())
        if len(digits) != 6:
            return None
        dd, mm, yy = int(digits[:2]), int(digits[2:4]), int(digits[4:6])
    if not (1 <= mm <= 12) or not (0 <= yy <= 50):
        return None
    try:
        date(2000 + yy, mm, dd)
    except ValueError:
        return None
    return yy * 10000 + mm * 100 + dd


def _make_row_key(
    cmp_c: Any,
    brn_c: Any,
    rdv: Any,
    cno: Any,
    rno: Any,
    rsq: Any,
) -> str:
    return (
        f"{str(cmp_c or '').strip()}|"
        f"{str(brn_c or '').strip()}|"
        f"{int(rdv or 0)}|"
        f"{str(cno or '').strip()}|"
        f"{str(rno or '').strip()}|"
        f"{int(rsq or 0)}"
    )


def _parse_row_key(row_key: str) -> Tuple[str, str, int, str, str, int]:
    parts = (row_key or "").split("|")
    if len(parts) != 6:
        raise Arm320ValidationError("selection", "รูปแบบรหัสอ้างอิงรายการใบกำกับภาษีไม่ถูกต้อง")
    try:
        cmp_c = parts[0].strip()
        brn_c = parts[1].strip()
        rdv = int(parts[2])
        cno = parts[3].strip()
        rno = parts[4].strip()
        rsq = int(parts[5])
    except ValueError as exc:
        raise Arm320ValidationError("selection", "ข้อมูลรหัสอ้างอิงรายการใบกำกับภาษีไม่ถูกต้อง") from exc
    return cmp_c, brn_c, rdv, cno, rno, rsq


def get_arm320_meta(db: Session, company_code: str = "99") -> Dict[str, Any]:
    """Load companies (CM), branches (BN), departments (DP), VAT options, and filing periods."""
    cmp_val = (company_code or "99").strip()

    comp_rows = db.execute(
        text("""
            SELECT TRIM("CNOCDE") AS code, TRIM(COALESCE("TNMCDE", '')) AS name
            FROM iszdta."BIKCDE"
            WHERE TRIM("CIDCDE") = 'CM'
              AND NULLIF(TRIM("CNOCDE"), '') IS NOT NULL
        """)
    ).mappings().all()
    companies = sorted(
        [{"code": r["code"], "name": r["name"] or r["code"]} for r in comp_rows],
        key=lambda x: _ebcdic_sort_key(x["code"]),
    )

    brn_rows = db.execute(
        text("""
            SELECT SUBSTRING(TRIM("CNOCDE") FROM 3 FOR 2) AS code,
                   TRIM(COALESCE("TNMCDE", '')) AS name
            FROM iszdta."BIKCDE"
            WHERE TRIM("CIDCDE") = 'BN'
              AND LEFT(TRIM("CNOCDE"), 2) = :cmp
              AND LENGTH(TRIM("CNOCDE")) >= 4
        """),
        {"cmp": cmp_val},
    ).mappings().all()
    branches = sorted(
        [{"code": r["code"], "name": r["name"] or r["code"]} for r in brn_rows if r["code"]],
        key=lambda x: _ebcdic_sort_key(x["code"]),
    )

    dep_rows = db.execute(
        text("""
            SELECT TRIM("CNOCDE") AS code, TRIM(COALESCE("TNMCDE", '')) AS name
            FROM iszdta."BIKCDE"
            WHERE TRIM("CIDCDE") = 'DP'
              AND NULLIF(TRIM("CNOCDE"), '') IS NOT NULL
        """)
    ).mappings().all()
    departments = sorted(
        [{"code": r["code"], "name": r["name"] or r["code"]} for r in dep_rows],
        key=lambda x: _ebcdic_sort_key(x["code"]),
    )

    periods = [{"value": 0, "label": "0 — ปกติ"}] + [
        {"value": i, "label": f"{i} — ยื่นเพิ่มเติม {i}"} for i in range(1, 10)
    ]
    vat_options = [
        {"code": "2", "rate": 7, "label": "7%"},
        {"code": "1", "rate": 0, "label": "0%"},
        {"code": "3", "rate": 10, "label": "10%"},
    ]

    return {
        "success": True,
        "default_month": datetime.now().strftime("%m/%y"),
        "default_company": cmp_val,
        "default_branch": branches[0]["code"] if branches else "00",
        "companies": companies,
        "branches": branches,
        "departments": departments,
        "vat_options": vat_options,
        "periods": periods,
    }


def _validate_org_codes(
    db: Session,
    company_code: str,
    branch_code: str,
    dept_code: str,
) -> Tuple[str, str, str]:
    cmp_val = (company_code or "").strip()
    brn_val = (branch_code or "").strip()
    dep_val = (dept_code or "ALL").strip().upper()

    if not cmp_val:
        raise Arm320ValidationError("company_code", "กรุณาระบุรหัสบริษัท")
    chk_cmp = db.execute(
        text('SELECT 1 FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE")=\'CM\' AND TRIM("CNOCDE")=:c LIMIT 1'),
        {"c": cmp_val},
    ).fetchone()
    if not chk_cmp:
        raise Arm320ValidationError("company_code", f"ไม่พบรหัสบริษัท {cmp_val} ในระบบ")

    if not brn_val:
        raise Arm320ValidationError("branch_code", "กรุณาระบุรหัสสาขา")
    chk_brn = db.execute(
        text('SELECT 1 FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE")=\'BN\' AND TRIM("CNOCDE")=:bc LIMIT 1'),
        {"bc": f"{cmp_val}{brn_val}"},
    ).fetchone()
    if not chk_brn:
        raise Arm320ValidationError("branch_code", f"ไม่พบรหัสสาขา {brn_val} สำหรับบริษัท {cmp_val}")

    if dep_val != "ALL":
        chk_dep = db.execute(
            text('SELECT 1 FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE")=\'DP\' AND TRIM("CNOCDE")=:d LIMIT 1'),
            {"d": dep_val},
        ).fetchone()
        if not chk_dep:
            raise Arm320ValidationError("dept_code", f"ไม่พบรหัสแผนก {dep_val} ในระบบ")

    return cmp_val, brn_val, dep_val


def get_arm320_records(
    db: Session,
    company_code: str = "99",
    branch_code: str = "00",
    dept_code: str = "ALL",
    month: str = "",
    period: int = 0,
    vat_pct_opt: str = "2",
    mode: str = "SELECT",
    search: Optional[str] = None,
    start_date: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Fetch ARM320 records for:
      - SELECT  (RTN003 / SFL03): Unfiled eligible output VAT invoices (VUPSV1 != 'Y')
      - DISPLAY (RTN005 / SFL05): Filed output VAT invoices (VUPSV1 = 'Y')
      - CORRECT (RTN006 / SFL06): Filed output VAT invoices selectable for unfiling (VUPSV1 = 'Y')
    """
    cmp_val, brn_val, dep_val = _validate_org_codes(db, company_code, branch_code, dept_code)
    _, _, vpr_int, month_norm = _parse_mmyy(month)

    vtm_int = int(period or 0)
    if not (0 <= vtm_int <= 9):
        raise Arm320ValidationError("period", "งวดการยื่นภาษีต้องอยู่ระหว่าง 0 ถึง 9")

    vpc_key = (vat_pct_opt or "2").strip()
    if vpc_key not in VPC_OPT_MAP:
        raise Arm320ValidationError("vat_pct_opt", "กรุณาเลือกอัตราภาษีที่ถูกต้อง (0%, 7% หรือ 10%)")
    kvpc = VPC_OPT_MAP[vpc_key]

    mode_upper = (mode or "SELECT").strip().upper()
    if mode_upper not in ("SELECT", "DISPLAY", "CORRECT"):
        raise Arm320ValidationError("mode", "โหมดการทำงานไม่ถูกต้อง")

    cond = [
        'TRIM(s1."CMPSV1") = :cmp',
        'TRIM(s1."BRNSV1") = :brn',
        'COALESCE(NULLIF(TRIM(s1."STSSV1"), \'\'), \'A\') != \'I\'',
    ]
    params: Dict[str, Any] = {"cmp": cmp_val, "brn": brn_val, "vpr": vpr_int}
    if dep_val != "ALL":
        cond.append('TRIM(s1."DEPSV1") = :dep')
        params["dep"] = dep_val

    start_ymd = _parse_dmy_optional(start_date)
    if start_ymd is not None:
        cond.append('COALESCE(s1."RDVSV1", 0) >= :start_ymd')
        params["start_ymd"] = start_ymd

    if mode_upper == "SELECT":
        cond.extend([
            'COALESCE(NULLIF(TRIM(s1."VUPSV1"), \'\'), \'N\') != \'Y\'',
            'COALESCE(s1."VPCSV1", 0) = :kvpc',
            'TRIM(COALESCE(s1."RCDSV1", \'\')) IN (\'112\', \'115\', \'151\', \'153\', \'154\', \'171\', \'902\')',
            'TRIM(COALESCE(s1."VTESV1", \'\')) IN (\'1\', \'5\', \'7\')',
            'COALESCE(s1."RDVSV1", 0) >= 230400',
            'FLOOR(COALESCE(s1."RDVSV1", 0) / 100)::INT <= :vpr',
        ])
        params["kvpc"] = kvpc
        order_sql = 's1."RDVSV1" ASC, TRIM(s1."CNOSV1") ASC, TRIM(s1."RNOSV1") ASC, s1."RSQSV1" ASC'
    else:
        cond.extend([
            'TRIM(COALESCE(s1."VUPSV1", \'\')) = \'Y\'',
            'COALESCE(s1."VPRSV1", 0) = :vpr',
            'COALESCE(s1."VTMSV1", 0) = :vtm',
        ])
        params["vtm"] = vtm_int
        order_sql = 's1."VDNSV1" ASC, s1."RDVSV1" ASC, TRIM(s1."RNOSV1") ASC, s1."RSQSV1" ASC'

    rows = db.execute(
        text(f"""
            SELECT
                TRIM(s1."CMPSV1") AS cmp,
                TRIM(s1."BRNSV1") AS brn,
                TRIM(COALESCE(s1."DEPSV1", '')) AS dep,
                TRIM(COALESCE(s1."RCDSV1", '')) AS rcd,
                COALESCE(s1."RDVSV1", 0) AS rdv,
                COALESCE(s1."RDTSV1", 0) AS rdt,
                TRIM(COALESCE(s1."RNOSV1", '')) AS rno,
                COALESCE(s1."RSQSV1", 0) AS rsq,
                TRIM(COALESCE(s1."CNOSV1", '')) AS cno,
                TRIM(COALESCE(s1."TNMSV1", '')) AS tnm_s1,
                TRIM(COALESCE(s1."PRDSV1", '')) AS prd,
                COALESCE(s1."AT1SV1", 0) AS at1,
                COALESCE(s1."AT2SV1", 0) AS at2,
                COALESCE(s1."VAMSV1", 0) AS vam,
                COALESCE(s1."VPCSV1", 0) AS vpc,
                TRIM(COALESCE(s1."RDCSV1", '')) AS rdc,
                COALESCE(s1."RDNSV1", 0) AS rdn,
                COALESCE(s1."RSESV1", 0) AS rse,
                COALESCE(s1."VDNSV1", 0) AS vdn,
                COALESCE(s1."VPRSV1", 0) AS vpr,
                COALESCE(s1."VTMSV1", 0) AS vtm,
                TRIM(COALESCE(s1."VUPSV1", 'N')) AS vup,
                TRIM(COALESCE(pm."TN1PM1", '')) AS tn1_pm1,
                TRIM(COALESCE(cm1."TNMCM1", '')) AS tnm_cm1,
                TRIM(COALESCE(mas."FNMMAS", '')) AS fnm_mas,
                TRIM(COALESCE(mas."LNMMAS", '')) AS lnm_mas,
                TRIM(COALESCE(r9."TNMRT9", '')) AS tnm_rt9,
                TRIM(COALESCE(r9."TAXRT9", '')) AS tax_rt9
            FROM iszdta."BIKSV1" s1
            LEFT JOIN iszdta."BIKPM1" pm ON TRIM(pm."ITNPM1") = TRIM(s1."PRDSV1")
            LEFT JOIN iszdta."BIKCM1" cm1 ON TRIM(cm1."CNOCM1") = TRIM(s1."CNOSV1")
            LEFT JOIN LATERAL (
                SELECT m."FNMMAS", m."LNMMAS"
                FROM iszdta."BIKMAS" m
                WHERE TRIM(m."CMPMAS") = TRIM(s1."CMPSV1")
                  AND TRIM(m."DIVMAS") = TRIM(s1."BRNSV1")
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
                ORDER BY r9."SEQRT9" ASC
                LIMIT 1
            ) r9 ON TRUE
            WHERE {' AND '.join(cond)}
            ORDER BY {order_sql}
        """),
        params,
    ).mappings().all()

    q = (search or "").strip().lower()
    items: List[Dict[str, Any]] = []
    for r in rows:
        base_amt = _round2(float(r["at1"] or 0) + float(r["at2"] or 0))
        vat_amt = _round2(float(r["vam"] or 0))
        total_amt = _round2(base_amt + vat_amt)
        cno = str(r["cno"] or "").strip()
        mas_name = f"{r['fnm_mas']} {r['lnm_mas']}".strip()
        if cno.startswith("1"):
            customer_name = (mas_name or r["tnm_cm1"] or r["tnm_rt9"] or r["tnm_s1"] or cno).strip()
        else:
            customer_name = (r["tnm_cm1"] or r["tnm_rt9"] or r["tnm_s1"] or cno).strip()
        product_name = (r["tn1_pm1"] or "").strip()
        desc = (r["tnm_s1"] or product_name or customer_name).strip()
        rdc = str(r["rdc"] or "").strip()
        rdn = int(r["rdn"] or 0)
        ref_voucher = f"{rdc}-{str(rdn).zfill(6)}" if rdc and rdn > 0 else (str(rdn) if rdn > 0 else "-")

        if q and not (
            q in (r["rno"] or "").lower()
            or q in cno.lower()
            or q in customer_name.lower()
            or q in desc.lower()
            or q in product_name.lower()
            or q in ref_voucher.lower()
            or q in str(int(r["vdn"] or 0))
        ):
            continue

        items.append({
            "row_key": _make_row_key(r["cmp"], r["brn"], r["rdv"], cno, r["rno"], r["rsq"]),
            "company_code": r["cmp"],
            "branch_code": r["brn"],
            "dept_code": r["dep"],
            "rcd": r["rcd"],
            "tax_date": _yymmdd_to_dmy(r["rdv"]),
            "tax_date_raw": int(r["rdv"] or 0),
            "doc_date": _yymmdd_to_dmy(r["rdt"]),
            "doc_date_raw": int(r["rdt"] or 0),
            "tax_invoice_no": r["rno"],
            "rsq": int(r["rsq"] or 0),
            "product_code": r["prd"],
            "product_name": product_name,
            "description": desc,
            "customer_code": cno,
            "customer_name": customer_name,
            "tax_id": (r["tax_rt9"] or "").strip() or "-",
            "base_amount": base_amt,
            "vat_amount": vat_amt,
            "vat_pct": float(r["vpc"] or 0),
            "total_amount": total_amt,
            "ref_doc_code": rdc,
            "ref_doc_no": rdn,
            "ref_voucher_no": ref_voucher,
            "gen_no": int(r["vdn"] or 0),
            "vat_period": _yymm_to_mmyy(r["vpr"]),
            "filing_period": int(r["vtm"] or 0),
            "vup": r["vup"],
        })

    return {
        "success": True,
        "mode": mode_upper,
        "month_norm": month_norm,
        "vpr": vpr_int,
        "total_count": len(items),
        "total_base": _round2(sum(i["base_amount"] for i in items)),
        "total_vat": _round2(sum(i["vat_amount"] for i in items)),
        "total_grand": _round2(sum(i["total_amount"] for i in items)),
        "items": items,
    }


def commit_arm320_select(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    """AS/400 UPDSV1 + SCHRUN (L573-696, L818-884): mark VUPSV1='Y', VTMSV1, VPRSV1 & assign VDNSV1."""
    cmp_val, brn_val, _ = _validate_org_codes(
        db,
        payload.get("company_code", "99"),
        payload.get("branch_code", "00"),
        payload.get("dept_code", "ALL"),
    )
    mm, _, vpr_int, month_norm = _parse_mmyy(payload.get("month"))
    vtm_int = int(payload.get("period") or 0)
    if not (0 <= vtm_int <= 9):
        raise Arm320ValidationError("period", "งวดการยื่นภาษีต้องอยู่ระหว่าง 0 ถึง 9")

    vpc_key = str(payload.get("vat_pct_opt") or "2").strip()
    if vpc_key not in VPC_OPT_MAP:
        raise Arm320ValidationError("vat_pct_opt", "กรุณาเลือกอัตราภาษีที่ถูกต้อง (0%, 7% หรือ 10%)")
    kvpc = VPC_OPT_MAP[vpc_key]

    selected_keys = [str(k).strip() for k in (payload.get("selected_keys") or []) if str(k).strip()]
    if not selected_keys:
        raise Arm320ValidationError("selection", "กรุณาเลือกรายการใบกำกับภาษีขายอย่างน้อย 1 รายการ")

    updated_count = 0
    for rk in selected_keys:
        k_cmp, k_brn, k_rdv, k_cno, k_rno, k_rsq = _parse_row_key(rk)
        if k_cmp != cmp_val or k_brn != brn_val:
            raise Arm320ValidationError("selection", "พบรายการที่บริษัทหรือสาขาไม่ตรงกับเงื่อนไขที่เลือก")
        res = db.execute(
            text("""
                UPDATE iszdta."BIKSV1"
                SET "VUPSV1" = 'Y',
                    "VTMSV1" = :vtm,
                    "VPRSV1" = :vpr
                WHERE TRIM("CMPSV1") = :cmp
                  AND TRIM("BRNSV1") = :brn
                  AND "RDVSV1" = :rdv
                  AND TRIM("CNOSV1") = :cno
                  AND TRIM("RNOSV1") = :rno
                  AND "RSQSV1" = :rsq
                  AND COALESCE("VPCSV1", 0) = :kvpc
                  AND COALESCE(NULLIF(TRIM("VUPSV1"), ''), 'N') != 'Y'
                  AND COALESCE(NULLIF(TRIM("STSSV1"), ''), 'A') != 'I'
            """),
            {
                "vtm": vtm_int,
                "vpr": vpr_int,
                "cmp": k_cmp,
                "brn": k_brn,
                "rdv": k_rdv,
                "cno": k_cno,
                "rno": k_rno,
                "rsq": k_rsq,
                "kvpc": kvpc,
            },
        )
        updated_count += res.rowcount or 0

    if updated_count == 0:
        db.rollback()
        raise Arm320ValidationError("selection", "ไม่พบรายการที่ยังไม่ได้เลือกยื่นในฐานข้อมูล หรือรายการอาจถูกเลือกยื่นไปแล้ว")

    max_vdn = db.execute(
        text("""
            SELECT COALESCE(MAX("VDNSV1"), 0)
            FROM iszdta."BIKSV1"
            WHERE TRIM("CMPSV1") = :cmp
              AND TRIM("BRNSV1") = :brn
              AND "VPRSV1" = :vpr
              AND COALESCE("VPCSV1", 0) = :kvpc
              AND COALESCE("VTMSV1", 0) = :vtm
              AND COALESCE("VDNSV1", 0) > 0
              AND COALESCE(NULLIF(TRIM("STSSV1"), ''), 'A') != 'I'
        """),
        {"cmp": cmp_val, "brn": brn_val, "vpr": vpr_int, "kvpc": kvpc, "vtm": vtm_int},
    ).scalar() or 0

    next_vdn = (int(max_vdn) + 1) if int(max_vdn) > 0 else (mm * 10000 + 1)
    pending_rows = db.execute(
        text("""
            SELECT ctid::text AS row_ctid
            FROM iszdta."BIKSV1"
            WHERE TRIM("CMPSV1") = :cmp
              AND TRIM("BRNSV1") = :brn
              AND "VPRSV1" = :vpr
              AND COALESCE("VPCSV1", 0) = :kvpc
              AND COALESCE("VTMSV1", 0) = :vtm
              AND TRIM(COALESCE("VUPSV1", '')) = 'Y'
              AND COALESCE("VDNSV1", 0) = 0
              AND COALESCE(NULLIF(TRIM("STSSV1"), ''), 'A') != 'I'
            ORDER BY "RDVSV1" ASC, TRIM("CNOSV1") ASC, TRIM("RNOSV1") ASC, "RSQSV1" ASC
        """),
        {"cmp": cmp_val, "brn": brn_val, "vpr": vpr_int, "kvpc": kvpc, "vtm": vtm_int},
    ).fetchall()

    assigned_numbers: List[int] = []
    for pr in pending_rows:
        db.execute(
            text('UPDATE iszdta."BIKSV1" SET "VDNSV1" = :vdn WHERE ctid = CAST(:ct AS tid)'),
            {"vdn": next_vdn, "ct": pr[0]},
        )
        assigned_numbers.append(next_vdn)
        next_vdn += 1

    db.commit()
    return {
        "success": True,
        "updated_count": updated_count,
        "assigned_numbers": assigned_numbers,
        "month": month_norm,
        "period": vtm_int,
        "message": f"บันทึกเลือกยื่นภาษีขาย ภ.พ.30 จำนวน {updated_count} รายการ สำเร็จ (งวด {month_norm} ครั้งที่ {vtm_int})",
    }


def commit_arm320_unselect(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    """AS/400 UP@SV1 (L1605-1628): revert VUPSV1='N', VPRSV1=0, VDNSV1=0."""
    cmp_val, brn_val, _ = _validate_org_codes(
        db,
        payload.get("company_code", "99"),
        payload.get("branch_code", "00"),
        payload.get("dept_code", "ALL"),
    )
    _, _, vpr_int, month_norm = _parse_mmyy(payload.get("month"))
    vtm_int = int(payload.get("period") or 0)
    if not (0 <= vtm_int <= 9):
        raise Arm320ValidationError("period", "งวดการยื่นภาษีต้องอยู่ระหว่าง 0 ถึง 9")

    selected_keys = [str(k).strip() for k in (payload.get("selected_keys") or []) if str(k).strip()]
    if not selected_keys:
        raise Arm320ValidationError("selection", "กรุณาเลือกรายการที่ต้องการถอนออกอย่างน้อย 1 รายการ")

    updated_count = 0
    for rk in selected_keys:
        k_cmp, k_brn, k_rdv, k_cno, k_rno, k_rsq = _parse_row_key(rk)
        if k_cmp != cmp_val or k_brn != brn_val:
            raise Arm320ValidationError("selection", "พบรายการที่บริษัทหรือสาขาไม่ตรงกับเงื่อนไขที่เลือก")
        res = db.execute(
            text("""
                UPDATE iszdta."BIKSV1"
                SET "VUPSV1" = 'N',
                    "VPRSV1" = 0,
                    "VDNSV1" = 0
                WHERE TRIM("CMPSV1") = :cmp
                  AND TRIM("BRNSV1") = :brn
                  AND "RDVSV1" = :rdv
                  AND TRIM("CNOSV1") = :cno
                  AND TRIM("RNOSV1") = :rno
                  AND "RSQSV1" = :rsq
                  AND TRIM(COALESCE("VUPSV1", '')) = 'Y'
                  AND "VPRSV1" = :vpr
                  AND COALESCE("VTMSV1", 0) = :vtm
            """),
            {
                "cmp": k_cmp,
                "brn": k_brn,
                "rdv": k_rdv,
                "cno": k_cno,
                "rno": k_rno,
                "rsq": k_rsq,
                "vpr": vpr_int,
                "vtm": vtm_int,
            },
        )
        updated_count += res.rowcount or 0

    if updated_count == 0:
        db.rollback()
        raise Arm320ValidationError("selection", "ไม่พบรายการที่เลือกยื่นไว้ในเดือนและงวดที่ระบุ")

    db.commit()
    return {
        "success": True,
        "updated_count": updated_count,
        "month": month_norm,
        "period": vtm_int,
        "message": f"ถอนรายการออกจากงวดยื่นภาษีขาย จำนวน {updated_count} รายการ สำเร็จ ({month_norm} ครั้งที่ {vtm_int})",
    }
