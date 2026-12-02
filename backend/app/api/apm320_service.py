"""
APM320C Service: เลือกใบกำกับภาษีซื้อที่ต้องการทำการยื่น ภ.พ.30
100% faithful to AS/400 ISZLIB/PURSRC(APM320 / APM320S / APM320C) on PostgreSQL iszdta.
Tables: BIKPV1, BIKVM1, BIKVM3, BIKCDE, GSKGT1.
"""
from datetime import date, datetime
from typing import Any, Dict, List, Optional, Tuple
from sqlalchemy import text
from sqlalchemy.orm import Session

ALLOWED_SELECT_RCDS = ("602", "251", "253", "702", "112")
ALLOWED_VTE = ("1", "5")
VPC_OPT_MAP: Dict[str, int] = {"1": 0, "2": 7, "3": 10}


class Apm320ValidationError(Exception):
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
            raise Apm320ValidationError("month", "รูปแบบเดือนภาษีไม่ถูกต้อง กรุณาระบุเดือน 01–12 ในรูปแบบ MM/YY")
        mm = int(parts[0])
        y_raw = int(parts[1])
        if y_raw > 2400:
            y_raw -= 543
        yy = y_raw % 100
    else:
        digits = "".join(c for c in raw if c.isdigit())
        if len(digits) != 4:
            raise Apm320ValidationError("month", "รูปแบบเดือนภาษีไม่ถูกต้อง กรุณาระบุเดือน 01–12 ในรูปแบบ MM/YY")
        mm = int(digits[:2])
        yy = int(digits[2:4])

    if not (1 <= mm <= 12) or not (0 <= yy <= 50):
        raise Apm320ValidationError("month", "เดือนภาษีต้องอยู่ระหว่าง 01 ถึง 12 และปี 00–50 (รูปแบบ MM/YY)")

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
    dep_c: Any,
    rdv: Any,
    vno: Any,
    rno: Any,
    rsq: Any,
) -> str:
    return (
        f"{str(cmp_c or '').strip()}|"
        f"{str(brn_c or '').strip()}|"
        f"{str(dep_c or '').strip()}|"
        f"{int(rdv or 0)}|"
        f"{str(vno or '').strip()}|"
        f"{str(rno or '').strip()}|"
        f"{int(rsq or 0)}"
    )


def _parse_row_key(row_key: str) -> Tuple[str, str, str, int, str, str, int]:
    parts = (row_key or "").split("|")
    if len(parts) != 7:
        raise Apm320ValidationError("selection", "รูปแบบรหัสอ้างอิงรายการใบกำกับภาษีไม่ถูกต้อง")
    try:
        cmp_c = parts[0].strip()
        brn_c = parts[1].strip()
        dep_c = parts[2].strip()
        rdv = int(parts[3])
        vno = parts[4].strip()
        rno = parts[5].strip()
        rsq = int(parts[6])
    except ValueError as exc:
        raise Apm320ValidationError("selection", "ข้อมูลรหัสอ้างอิงรายการใบกำกับภาษีไม่ถูกต้อง") from exc
    return cmp_c, brn_c, dep_c, rdv, vno, rno, rsq


def get_apm320_meta(db: Session, company_code: str = "99") -> Dict[str, Any]:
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
    require_specific_dept: bool = False,
) -> Tuple[str, str, str]:
    cmp_val = (company_code or "").strip()
    brn_val = (branch_code or "").strip()
    dep_val = (dept_code or "ALL").strip().upper()

    if not cmp_val:
        raise Apm320ValidationError("company_code", "กรุณาระบุรหัสบริษัท")
    chk_cmp = db.execute(
        text('SELECT 1 FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE")=\'CM\' AND TRIM("CNOCDE")=:c LIMIT 1'),
        {"c": cmp_val},
    ).fetchone()
    if not chk_cmp:
        raise Apm320ValidationError("company_code", f"ไม่พบรหัสบริษัท {cmp_val} ในระบบ")

    if not brn_val:
        raise Apm320ValidationError("branch_code", "กรุณาระบุรหัสสาขา")
    chk_brn = db.execute(
        text('SELECT 1 FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE")=\'BN\' AND TRIM("CNOCDE")=:bc LIMIT 1'),
        {"bc": f"{cmp_val}{brn_val}"},
    ).fetchone()
    if not chk_brn:
        raise Apm320ValidationError("branch_code", f"ไม่พบรหัสสาขา {brn_val} สำหรับบริษัท {cmp_val}")

    if dep_val != "ALL":
        chk_dep = db.execute(
            text('SELECT 1 FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE")=\'DP\' AND TRIM("CNOCDE")=:d LIMIT 1'),
            {"d": dep_val},
        ).fetchone()
        if not chk_dep:
            raise Apm320ValidationError("dept_code", f"ไม่พบรหัสแผนก {dep_val} ในระบบ")
    elif require_specific_dept:
        raise Apm320ValidationError("dept_code", "กรุณาระบุรหัสแผนก")

    return cmp_val, brn_val, dep_val


def _lookup_408_bill_link(
    db: Session,
    cmp_val: str,
    brn_val: str,
    rdt: Any,
    rdn: Any,
    rse: Any,
) -> Tuple[str, str, int]:
    """AS/400 RTN005 L776-802: link RDCPV1='408' via GSKGT1 -> BIKPV1."""
    try:
        rdt_int = int(rdt or 0)
        yar = rdt_int // 10000
        rdn_int = int(rdn or 0)
        rse_int = int(rse or 0)
    except (TypeError, ValueError):
        return "", "", 0
    if yar <= 0 or rdn_int <= 0:
        return "", "", 0

    gt_row = db.execute(
        text("""
            SELECT COALESCE("NARGT1", '') AS nargt1
            FROM iszdta."GSKGT1"
            WHERE "YARGT1" = :yar
              AND TRIM("CMPGT1") = :cmp
              AND TRIM("BRNGT1") = :brn
              AND TRIM("DCDGT1") = '408'
              AND "DNOGT1" = :dno
              AND "SEQGT1" = :seq
            LIMIT 1
        """),
        {"yar": yar, "cmp": cmp_val, "brn": brn_val, "dno": rdn_int, "seq": rse_int},
    ).mappings().first()

    if not gt_row and rse_int > 0:
        gt_row = db.execute(
            text("""
                SELECT COALESCE("NARGT1", '') AS nargt1
                FROM iszdta."GSKGT1"
                WHERE "YARGT1" = :yar
                  AND TRIM("CMPGT1") = :cmp
                  AND TRIM("BRNGT1") = :brn
                  AND TRIM("DCDGT1") = '408'
                  AND "DNOGT1" = :dno
                  AND "SEQGT1" = :seq
                LIMIT 1
            """),
            {"yar": yar, "cmp": cmp_val, "brn": brn_val, "dno": rdn_int, "seq": rse_int * 10},
        ).mappings().first()

    if not gt_row:
        return "", "", 0

    nar = str(gt_row["nargt1"] or "")
    nar10 = nar[18:21].strip()
    nar11 = nar[22:28].strip()
    if not nar10 or not nar11.isdigit():
        return "", "", 0

    pv_row = db.execute(
        text("""
            SELECT TRIM(COALESCE("RNOPV1", '')) AS rno,
                   TRIM(COALESCE("RDCPV1", '')) AS rdc,
                   COALESCE("RDNPV1", 0) AS rdn
            FROM iszdta."BIKPV1"
            WHERE "YARPV1" = :yar
              AND TRIM("CMPPV1") = :cmp
              AND TRIM("BRNPV1") = :brn
              AND TRIM("RDCPV1") = :rdc
              AND "RDNPV1" = :rdn
            LIMIT 1
        """),
        {"yar": yar, "cmp": cmp_val, "brn": brn_val, "rdc": nar10, "rdn": int(nar11)},
    ).mappings().first()

    if not pv_row:
        return "", "", 0
    return str(pv_row["rno"] or ""), str(pv_row["rdc"] or ""), int(pv_row["rdn"] or 0)


def get_apm320_records(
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
    Fetch APM320 records for:
      - SELECT  (RTN003 / SFL03): Unfiled eligible input VAT invoices (VUPPV1 != 'Y')
      - DISPLAY (RTN005 / SFL05): Filed input VAT invoices (VUPPV1 = 'Y') with G/L + Bill links
      - CORRECT (RTN006 / SFL06): Filed input VAT invoices selectable for unfiling (VUPPV1 = 'Y')
    """
    cmp_val, brn_val, dep_val = _validate_org_codes(db, company_code, branch_code, dept_code)
    _, _, vpr_int, month_norm = _parse_mmyy(month)

    vtm_int = int(period or 0)
    if not (0 <= vtm_int <= 9):
        raise Apm320ValidationError("period", "งวดการยื่นภาษีต้องอยู่ระหว่าง 0 ถึง 9")

    vpc_key = (vat_pct_opt or "2").strip()
    if vpc_key not in VPC_OPT_MAP:
        raise Apm320ValidationError("vat_pct_opt", "กรุณาเลือกอัตราภาษีที่ถูกต้อง (0%, 7% หรือ 10%)")
    kvpc = VPC_OPT_MAP[vpc_key]

    mode_upper = (mode or "SELECT").strip().upper()
    if mode_upper not in ("SELECT", "DISPLAY", "CORRECT"):
        raise Apm320ValidationError("mode", "โหมดการทำงานไม่ถูกต้อง")

    cond = [
        'TRIM(p1."CMPPV1") = :cmp',
        'TRIM(p1."BRNPV1") = :brn',
        'COALESCE(NULLIF(TRIM(p1."STSPV1"), \'\'), \'A\') != \'I\'',
        'LEFT(TRIM(COALESCE(p1."RCDPV1", \'\')), 1) IN (\'2\', \'6\')',
    ]
    params: Dict[str, Any] = {"cmp": cmp_val, "brn": brn_val, "vpr": vpr_int}
    if dep_val != "ALL":
        cond.append('TRIM(p1."DEPPV1") = :dep')
        params["dep"] = dep_val

    start_ymd = _parse_dmy_optional(start_date)
    if start_ymd is not None:
        cond.append('COALESCE(p1."RDVPV1", 0) >= :start_ymd')
        params["start_ymd"] = start_ymd

    if mode_upper == "SELECT":
        cond.extend([
            'COALESCE(NULLIF(TRIM(p1."VUPPV1"), \'\'), \'N\') != \'Y\'',
            'COALESCE(p1."VPCPV1", 0) = :kvpc',
            'TRIM(COALESCE(p1."RCDPV1", \'\')) IN (\'602\', \'251\', \'253\', \'702\', \'112\')',
            'COALESCE(p1."RDVPV1", 0) > 230000',
            'FLOOR(COALESCE(p1."RDVPV1", 0) / 100)::INT <= :vpr',
            'TRIM(COALESCE(p1."VTEPV1", \'\')) IN (\'1\', \'5\')',
        ])
        params["kvpc"] = kvpc
        order_sql = 'p1."RDVPV1" ASC, TRIM(p1."VNOPV1") ASC, TRIM(p1."RNOPV1") ASC, p1."RSQPV1" ASC'
    else:
        cond.extend([
            'TRIM(COALESCE(p1."VUPPV1", \'\')) = \'Y\'',
            'COALESCE(p1."VPRPV1", 0) = :vpr',
            'COALESCE(p1."VTMPV1", 0) = :vtm',
        ])
        params["vtm"] = vtm_int
        order_sql = 'p1."VDNPV1" ASC, p1."RDVPV1" ASC, TRIM(p1."RNOPV1") ASC, p1."RSQPV1" ASC'

    rows = db.execute(
        text(f"""
            SELECT
                TRIM(p1."CMPPV1") AS cmp,
                TRIM(p1."BRNPV1") AS brn,
                TRIM(COALESCE(p1."DEPPV1", '')) AS dep,
                TRIM(COALESCE(p1."RCDPV1", '')) AS rcd,
                COALESCE(p1."RDVPV1", 0) AS rdv,
                COALESCE(p1."RDTPV1", 0) AS rdt,
                TRIM(COALESCE(p1."RNOPV1", '')) AS rno,
                COALESCE(p1."RSQPV1", 0) AS rsq,
                TRIM(COALESCE(p1."VNOPV1", '')) AS vno,
                TRIM(COALESCE(p1."TNMPV1", '')) AS tnm_pv1,
                COALESCE(p1."AT1PV1", 0) AS at1,
                COALESCE(p1."AT2PV1", 0) AS at2,
                COALESCE(p1."VAMPV1", 0) AS vam,
                COALESCE(p1."VPCPV1", 0) AS vpc,
                TRIM(COALESCE(p1."RDCPV1", '')) AS rdc,
                COALESCE(p1."RDNPV1", 0) AS rdn,
                COALESCE(p1."RSEPV1", 0) AS rse,
                COALESCE(p1."VDNPV1", 0) AS vdn,
                COALESCE(p1."VPRPV1", 0) AS vpr,
                COALESCE(p1."VTMPV1", 0) AS vtm,
                TRIM(COALESCE(p1."VUPPV1", 'N')) AS vup,
                TRIM(COALESCE(vm1."TNMVM1", '')) AS tnm_vm1,
                TRIM(COALESCE(vm3."TAXVM3", '')) AS tax_vm3
            FROM iszdta."BIKPV1" p1
            LEFT JOIN iszdta."BIKVM1" vm1 ON TRIM(vm1."VNOVM1") = TRIM(p1."VNOPV1")
            LEFT JOIN iszdta."BIKVM3" vm3 ON TRIM(vm3."VNOVM3") = TRIM(p1."VNOPV1")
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
        vendor_name = (r["tnm_vm1"] or r["tnm_pv1"] or r["vno"] or "").strip()
        desc = (r["tnm_pv1"] or vendor_name).strip()
        rdc = str(r["rdc"] or "").strip()
        rdn = int(r["rdn"] or 0)
        ref_voucher = f"{rdc}-{str(rdn).zfill(6)}" if rdc and rdn > 0 else (str(rdn) if rdn > 0 else "-")

        bill_inv_no = ""
        bill_doc_code = ""
        bill_doc_no = 0
        if mode_upper == "DISPLAY" and rdc == "408":
            bill_inv_no, bill_doc_code, bill_doc_no = _lookup_408_bill_link(
                db, cmp_val, brn_val, r["rdt"], rdn, r["rse"]
            )

        if q and not (
            q in (r["rno"] or "").lower()
            or q in (r["vno"] or "").lower()
            or q in vendor_name.lower()
            or q in desc.lower()
            or q in ref_voucher.lower()
            or q in str(int(r["vdn"] or 0))
            or q in bill_inv_no.lower()
        ):
            continue

        items.append({
            "row_key": _make_row_key(r["cmp"], r["brn"], r["dep"], r["rdv"], r["vno"], r["rno"], r["rsq"]),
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
            "description": desc,
            "vendor_code": r["vno"],
            "vendor_name": vendor_name,
            "tax_id": (r["tax_vm3"] or "").strip() or "-",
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
            "bill_inv_no": bill_inv_no,
            "bill_doc_code": bill_doc_code,
            "bill_doc_no": bill_doc_no,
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


def commit_apm320_select(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    """AS/400 UPDPV1 + SCHRUN (L572-695, L847-913): mark VUPPV1='Y', VTMPV1, VPRPV1 & assign VDNPV1."""
    cmp_val, brn_val, _ = _validate_org_codes(
        db,
        payload.get("company_code", "99"),
        payload.get("branch_code", "00"),
        payload.get("dept_code", "ALL"),
    )
    mm, _, vpr_int, month_norm = _parse_mmyy(payload.get("month"))
    vtm_int = int(payload.get("period") or 0)
    if not (0 <= vtm_int <= 9):
        raise Apm320ValidationError("period", "งวดการยื่นภาษีต้องอยู่ระหว่าง 0 ถึง 9")

    vpc_key = str(payload.get("vat_pct_opt") or "2").strip()
    if vpc_key not in VPC_OPT_MAP:
        raise Apm320ValidationError("vat_pct_opt", "กรุณาเลือกอัตราภาษีที่ถูกต้อง (0%, 7% หรือ 10%)")
    kvpc = VPC_OPT_MAP[vpc_key]

    selected_keys = [str(k).strip() for k in (payload.get("selected_keys") or []) if str(k).strip()]
    if not selected_keys:
        raise Apm320ValidationError("selection", "กรุณาเลือกรายการใบกำกับภาษีซื้ออย่างน้อย 1 รายการ")

    touched_depts = set()
    updated_count = 0
    for rk in selected_keys:
        k_cmp, k_brn, k_dep, k_rdv, k_vno, k_rno, k_rsq = _parse_row_key(rk)
        if k_cmp != cmp_val or k_brn != brn_val:
            raise Apm320ValidationError("selection", "พบรายการที่บริษัทหรือสาขาไม่ตรงกับเงื่อนไขที่เลือก")
        res = db.execute(
            text("""
                UPDATE iszdta."BIKPV1"
                SET "VUPPV1" = 'Y',
                    "VTMPV1" = :vtm,
                    "VPRPV1" = :vpr
                WHERE TRIM("CMPPV1") = :cmp
                  AND TRIM("BRNPV1") = :brn
                  AND TRIM("DEPPV1") = :dep
                  AND "RDVPV1" = :rdv
                  AND TRIM("VNOPV1") = :vno
                  AND TRIM("RNOPV1") = :rno
                  AND "RSQPV1" = :rsq
                  AND COALESCE("VPCPV1", 0) = :kvpc
                  AND COALESCE(NULLIF(TRIM("VUPPV1"), ''), 'N') != 'Y'
                  AND COALESCE(NULLIF(TRIM("STSPV1"), ''), 'A') != 'I'
            """),
            {
                "vtm": vtm_int,
                "vpr": vpr_int,
                "cmp": k_cmp,
                "brn": k_brn,
                "dep": k_dep,
                "rdv": k_rdv,
                "vno": k_vno,
                "rno": k_rno,
                "rsq": k_rsq,
                "kvpc": kvpc,
            },
        )
        if res.rowcount:
            updated_count += res.rowcount
            touched_depts.add(k_dep)

    if updated_count == 0:
        db.rollback()
        raise Apm320ValidationError("selection", "ไม่พบรายการที่ยังไม่ได้เลือกยื่นในฐานข้อมูล หรือรายการอาจถูกเลือกยื่นไปแล้ว")

    assigned_numbers: List[int] = []
    for dep_code in sorted(touched_depts):
        max_vdn = db.execute(
            text("""
                SELECT COALESCE(MAX("VDNPV1"), 0)
                FROM iszdta."BIKPV1"
                WHERE TRIM("CMPPV1") = :cmp
                  AND TRIM("BRNPV1") = :brn
                  AND TRIM("DEPPV1") = :dep
                  AND "VPRPV1" = :vpr
                  AND COALESCE("VPCPV1", 0) = :kvpc
                  AND COALESCE("VTMPV1", 0) = :vtm
                  AND COALESCE("VDNPV1", 0) > 0
                  AND LEFT(TRIM(COALESCE("RCDPV1", '')), 1) IN ('2', '6')
                  AND COALESCE(NULLIF(TRIM("STSPV1"), ''), 'A') != 'I'
            """),
            {"cmp": cmp_val, "brn": brn_val, "dep": dep_code, "vpr": vpr_int, "kvpc": kvpc, "vtm": vtm_int},
        ).scalar() or 0

        next_vdn = (int(max_vdn) + 1) if int(max_vdn) > 0 else (mm * 10000 + 1)
        pending_rows = db.execute(
            text("""
                SELECT ctid::text AS row_ctid
                FROM iszdta."BIKPV1"
                WHERE TRIM("CMPPV1") = :cmp
                  AND TRIM("BRNPV1") = :brn
                  AND TRIM("DEPPV1") = :dep
                  AND "VPRPV1" = :vpr
                  AND COALESCE("VPCPV1", 0) = :kvpc
                  AND COALESCE("VTMPV1", 0) = :vtm
                  AND TRIM(COALESCE("VUPPV1", '')) = 'Y'
                  AND COALESCE("VDNPV1", 0) = 0
                  AND LEFT(TRIM(COALESCE("RCDPV1", '')), 1) IN ('2', '6')
                  AND COALESCE(NULLIF(TRIM("STSPV1"), ''), 'A') != 'I'
                ORDER BY "RDVPV1" ASC, TRIM("VNOPV1") ASC, TRIM("RNOPV1") ASC, "RSQPV1" ASC
            """),
            {"cmp": cmp_val, "brn": brn_val, "dep": dep_code, "vpr": vpr_int, "kvpc": kvpc, "vtm": vtm_int},
        ).fetchall()

        for pr in pending_rows:
            db.execute(
                text('UPDATE iszdta."BIKPV1" SET "VDNPV1" = :vdn WHERE ctid = CAST(:ct AS tid)'),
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
        "message": f"บันทึกเลือกยื่นภาษีซื้อ ภ.พ.30 จำนวน {updated_count} รายการ สำเร็จ (งวด {month_norm} ครั้งที่ {vtm_int})",
    }


def commit_apm320_unselect(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    """AS/400 UP@PV1 (L1640-1663): revert VUPPV1='N', VPRPV1=0, VDNPV1=0."""
    cmp_val, brn_val, _ = _validate_org_codes(
        db,
        payload.get("company_code", "99"),
        payload.get("branch_code", "00"),
        payload.get("dept_code", "ALL"),
    )
    _, _, vpr_int, month_norm = _parse_mmyy(payload.get("month"))
    vtm_int = int(payload.get("period") or 0)
    if not (0 <= vtm_int <= 9):
        raise Apm320ValidationError("period", "งวดการยื่นภาษีต้องอยู่ระหว่าง 0 ถึง 9")

    selected_keys = [str(k).strip() for k in (payload.get("selected_keys") or []) if str(k).strip()]
    if not selected_keys:
        raise Apm320ValidationError("selection", "กรุณาเลือกรายการที่ต้องการถอนออกอย่างน้อย 1 รายการ")

    updated_count = 0
    for rk in selected_keys:
        k_cmp, k_brn, k_dep, k_rdv, k_vno, k_rno, k_rsq = _parse_row_key(rk)
        if k_cmp != cmp_val or k_brn != brn_val:
            raise Apm320ValidationError("selection", "พบรายการที่บริษัทหรือสาขาไม่ตรงกับเงื่อนไขที่เลือก")
        res = db.execute(
            text("""
                UPDATE iszdta."BIKPV1"
                SET "VUPPV1" = 'N',
                    "VPRPV1" = 0,
                    "VDNPV1" = 0
                WHERE TRIM("CMPPV1") = :cmp
                  AND TRIM("BRNPV1") = :brn
                  AND TRIM("DEPPV1") = :dep
                  AND "RDVPV1" = :rdv
                  AND TRIM("VNOPV1") = :vno
                  AND TRIM("RNOPV1") = :rno
                  AND "RSQPV1" = :rsq
                  AND TRIM(COALESCE("VUPPV1", '')) = 'Y'
                  AND "VPRPV1" = :vpr
                  AND COALESCE("VTMPV1", 0) = :vtm
            """),
            {
                "cmp": k_cmp,
                "brn": k_brn,
                "dep": k_dep,
                "rdv": k_rdv,
                "vno": k_vno,
                "rno": k_rno,
                "rsq": k_rsq,
                "vpr": vpr_int,
                "vtm": vtm_int,
            },
        )
        updated_count += res.rowcount or 0

    if updated_count == 0:
        db.rollback()
        raise Apm320ValidationError("selection", "ไม่พบรายการที่เลือกยื่นไว้ในเดือนและงวดที่ระบุ")

    db.commit()
    return {
        "success": True,
        "updated_count": updated_count,
        "month": month_norm,
        "period": vtm_int,
        "message": f"ถอนรายการออกจากงวดยื่นภาษีซื้อ จำนวน {updated_count} รายการ สำเร็จ ({month_norm} ครั้งที่ {vtm_int})",
    }
