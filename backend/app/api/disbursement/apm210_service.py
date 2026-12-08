"""
APM210 Service - จัดทำใบจ่ายเงินสด (Cash Payment Voucher)
100% AS/400 Blueprint Implementation:
- BIKNB1: Monthly running number (DCDNB1 = '403' for 'S', '402' for 'C')
- BIKRT1: Payment header ('177'/'176') & details ('170'/'171', '136'/'132', '158'/'159', '173'/'172')
- BIKYM1 / BIKYM2 / BIKYM3: AP open balance, payment history, monthly summary
- GSKGT1 & GSKGMM: General Ledger & Monthly GL posting by actual period
- BIKPV1 & BIKSPP: Tax Invoice VAT link & Print Spool Queue
"""
from datetime import datetime
from typing import Optional, List, Dict, Any
from fastapi import HTTPException
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session


# ==============================================================================
# Pydantic Schemas
# ==============================================================================

class APM210InvoiceItem(BaseModel):
    doc_year: int = 26
    doc_code: str = "602"
    invoice_no: str = ""
    seq_no: int = 0
    department: str = "00"
    invoice_balance: float = 0.0
    pay_amount: float = 0.0
    discount_amount: float = 0.0
    wht1_amount: float = 0.0
    wht2_amount: float = 0.0
    currency_code: str = "BHT"
    currency_rate: float = 1.0
    is_advance: bool = False


class APM210VatLinkItem(BaseModel):
    action_type: str = "A"
    record_type: str = "1"
    branch_code: str = "00"
    department: str = "00"
    tax_invoice_no: str = ""
    tax_invoice_date: str = ""
    vendor_code: str = ""
    account_code: str = ""
    serial_no: str = ""
    currency_code: str = "BHT"
    currency_rate: float = 1.0
    currency_amount: float = 0.0
    amount_bht: float = 0.0
    vat_flag: str = "Y"
    vat_amount: float = 0.0
    vat_type: str = "1"
    vat_percent: float = 7.0
    doc_type_code: Optional[str] = None


class APM210GlLine(BaseModel):
    seq_no: int = 0
    prefix_code: str = ""
    account_code: str = ""
    account_name: str = ""
    cheque_no: str = ""
    debit_amount: float = 0.0
    credit_amount: float = 0.0
    status: str = "A"
    narrative: str = ""
    link_flag: str = "N"  # 'N', '1' (Purchase VAT), '2' (Sales VAT)
    vat_link: Optional[APM210VatLinkItem] = None


class APM210CashPaymentPayload(BaseModel):
    pv_type: str = "S"  # 'S' = จ่ายสด/ค่าใช้จ่าย (403/177/170), 'C' = เจ้าหนี้ (402/176/171)
    company_code: str = "99"
    branch_code: str = "00"
    period: str = ""  # MMYY
    payment_no: Optional[int] = 0
    cash_receipt_no: str = ""
    payment_date: str = ""  # DD/MM/YY
    vendor_code: str = ""
    payment_type: str = "1"  # '1'=เงินสด, '2'=เช็ค, '3'=เช็คลงวันที่ล่วงหน้า, '4'=โอน
    amount: float = 0.0
    bank_code: str = "000"
    payin_type: str = ""
    cheque_no: str = ""
    cheque_date: str = ""
    narrative: str = ""
    department: str = "00"
    is_edit: bool = False
    invoices: List[APM210InvoiceItem] = []
    gl_entries: List[APM210GlLine] = []


# ==============================================================================
# Date & Formatting Helpers
# ==============================================================================

def _parse_dmy_to_yymmdd(date_str: Optional[str]) -> Optional[int]:
    if not date_str:
        return None
    s = str(date_str).strip()
    if not s:
        return None
    if s.isdigit():
        if len(s) == 6:
            # Check if DDMMYY or YYMMDD: if first 2 digits > 12 and <= 31, could be DDMMYY
            return int(s)
        return int(s[-6:])
    for sep in ["/", "-"]:
        if sep in s:
            parts = [p.strip() for p in s.split(sep)]
            if len(parts) == 3:
                if len(parts[0]) == 4:
                    yy = int(parts[0][-2:])
                    mm = int(parts[1])
                    dd = int(parts[2])
                else:
                    dd = int(parts[0])
                    mm = int(parts[1])
                    yy = int(parts[2][-2:])
                if 1 <= mm <= 12 and 1 <= dd <= 31:
                    return yy * 10000 + mm * 100 + dd
    return None


def _format_yymmdd_to_dmy(val: Any) -> str:
    if val is None:
        return ""
    try:
        n = int(val)
    except Exception:
        return ""
    if n <= 0:
        return ""
    s = f"{n:06d}"
    yy, mm, dd = s[0:2], s[2:4], s[4:6]
    return f"{dd}/{mm}/{yy}"


def _convert_ddmmyy_int_to_yymmdd(val: Any) -> int:
    """Convert AS/400 VA1CDE DDMMYY integer (e.g. 20626 = 02/06/26) to YYMMDD integer (260602)."""
    if not val:
        return 0
    n = int(val)
    if n <= 0:
        return 0
    s = f"{n:06d}"
    dd, mm, yy = int(s[0:2]), int(s[2:4]), int(s[4:6])
    return yy * 10000 + mm * 100 + dd


def _add_days_yymmdd(yymmdd: int, days: int) -> int:
    """Exact AS/400 DUEDTE subroutine logic."""
    if yymmdd <= 0 or days <= 0:
        return yymmdd
    s = f"{yymmdd:06d}"
    yy, mm, dd = int(s[0:2]), int(s[2:4]), int(s[4:6])
    ndm = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
    if (yy + 1) % 4 == 0:
        ndm[2] = 29
    dd += days
    while mm <= 12 and dd > ndm[mm]:
        dd -= ndm[mm]
        mm += 1
        if mm > 12:
            mm = 1
            yy = (yy + 1) % 100
            ndm[2] = 29 if (yy + 1) % 4 == 0 else 28
    return yy * 10000 + mm * 100 + dd


def _split_account_code(acc_code: str) -> tuple[str, str, str, str]:
    clean = (acc_code or "").strip()
    if "-" in clean:
        parts = [p.strip() for p in clean.split("-")]
        return (
            (parts[0] if len(parts) > 0 else "")[:1],
            (parts[1] if len(parts) > 1 else "")[:1],
            (parts[2] if len(parts) > 2 else "")[:2],
            (parts[3] if len(parts) > 3 else "")[:3],
        )
    digits = "".join(c for c in clean if c.isalnum())
    return (
        digits[0:1] if len(digits) >= 1 else "",
        digits[1:2] if len(digits) >= 2 else "",
        digits[2:4] if len(digits) >= 4 else "",
        digits[4:7] if len(digits) >= 5 else "",
    )


def _format_account_code(agp: Any, asg: Any, atp: Any, arn: Any) -> str:
    a1 = str(agp or "").strip()
    a2 = str(asg or "").strip()
    a3 = str(atp or "").strip()
    a4 = str(arn or "").strip()
    if not (a1 or a2 or a3 or a4):
        return ""
    return f"{a1}-{a2}-{a3}-{a4}"


# ==============================================================================
# BIKNB1 Monthly Running Number & Account Lookups
# ==============================================================================

def _get_next_biknb1(
    db: Session,
    company_code: str,
    branch_code: str,
    dcd_code: str,
    doc_date_yymmdd: int,
    commit_increment: bool = False,
) -> int:
    """Exact AS/400 GENVOU / ADDVOU using iszdta.BIKNB1 (N01NB1..N12NB1)."""
    yy = (doc_date_yymmdd // 10000) % 100
    mm = (doc_date_yymmdd // 100) % 100
    if mm < 1 or mm > 12:
        mm = datetime.now().month
    col_name = f"N{mm:02d}NB1"
    cmp_c = (company_code or "99").strip()[:2]
    brn_c = (branch_code or "00").strip()[:2]
    dcd_c = (dcd_code or "403").strip()[:3]

    row = db.execute(
        text(f"""
            SELECT "{col_name}" AS cur_val
            FROM iszdta."BIKNB1"
            WHERE TRIM("CMPNB1") = :cmp
              AND TRIM("BRNNB1") = :brn
              AND TRIM("DCDNB1") = :dcd
              AND "YARNB1" = :yar
            LIMIT 1
        """),
        {"cmp": cmp_c, "brn": brn_c, "dcd": dcd_c, "yar": yy},
    ).mappings().fetchone()

    if row:
        cur_val = int(row["cur_val"] or 0)
        if cur_val <= 0:
            next_val = mm * 10000 + 1
        else:
            next_val = cur_val + 1
        if commit_increment:
            db.execute(
                text(f"""
                    UPDATE iszdta."BIKNB1"
                    SET "{col_name}" = :nxt
                    WHERE TRIM("CMPNB1") = :cmp
                      AND TRIM("BRNNB1") = :brn
                      AND TRIM("DCDNB1") = :dcd
                      AND "YARNB1" = :yar
                """),
                {"nxt": next_val, "cmp": cmp_c, "brn": brn_c, "dcd": dcd_c, "yar": yy},
            )
        return next_val

    # Fallback: insert row in BIKNB1 if missing for this year/company/branch/doc
    next_val = mm * 10000 + 1
    if commit_increment:
        db.execute(
            text(f"""
                INSERT INTO iszdta."BIKNB1" (
                    "STSNB1", "CMPNB1", "BRNNB1", "DCDNB1", "YARNB1",
                    "N01NB1", "N02NB1", "N03NB1", "N04NB1", "N05NB1", "N06NB1",
                    "N07NB1", "N08NB1", "N09NB1", "N10NB1", "N11NB1", "N12NB1"
                ) VALUES (
                    'A', :cmp, :brn, :dcd, :yar,
                    :m01, :m02, :m03, :m04, :m05, :m06,
                    :m07, :m08, :m09, :m10, :m11, :m12
                )
            """),
            {
                "cmp": cmp_c, "brn": brn_c, "dcd": dcd_c, "yar": yy,
                **{f"m{i:02d}": (next_val if i == mm else i * 10000) for i in range(1, 13)},
            },
        )
    return next_val


def _lookup_account_name(db: Session, cmp_code: str, agp: str, asg: str, atp: str, arn: str) -> str:
    row = db.execute(
        text("""
            SELECT TRIM("TNMAC1") AS tnm
            FROM iszdta."GSKAC1"
            WHERE TRIM("CMPAC1") = :cmp
              AND TRIM("AGPAC1") = :agp
              AND TRIM("ASGAC1") = :asg
              AND TRIM("ATPAC1") = :atp
              AND TRIM("ARNAC1") = :arn
            LIMIT 1
        """),
        {"cmp": cmp_code, "agp": agp, "asg": asg, "atp": atp, "arn": arn},
    ).mappings().fetchone()
    if row and row["tnm"]:
        return row["tnm"]
    row2 = db.execute(
        text("""
            SELECT TRIM("TNMAC1") AS tnm
            FROM iszdta."GSKAC1"
            WHERE TRIM("AGPAC1") = :agp
              AND TRIM("ASGAC1") = :asg
              AND TRIM("ATPAC1") = :atp
              AND TRIM("ARNAC1") = :arn
            LIMIT 1
        """),
        {"agp": agp, "asg": asg, "atp": atp, "arn": arn},
    ).mappings().fetchone()
    return row2["tnm"] if row2 and row2["tnm"] else ""


def _lookup_ap_control_account(db: Session, cmp_code: str, vendor_code: str) -> Dict[str, str]:
    """Exact AS/400 HEDCTL logic using GSKVM2."""
    raw_acc = ""
    if cmp_code == "88":
        raw_acc = "923592"
    else:
        rows = db.execute(
            text("""
                SELECT TRIM("FVDVM2") AS fvd, TRIM("TVDVM2") AS tvd, TRIM("ACCVM2") AS acc
                FROM iszdta."GSKVM2"
                WHERE TRIM("CMPVM2") = :cmp
                ORDER BY "LVLVM2" ASC
            """),
            {"cmp": cmp_code},
        ).mappings().fetchall()
        v_clean = (vendor_code or "").strip()
        for r in rows:
            if (r["fvd"] or "") <= v_clean <= (r["tvd"] or ""):
                raw_acc = (r["acc"] or "").strip()
                break
    if not raw_acc:
        raw_acc = "535500"
    raw_acc = raw_acc.ljust(7)
    agp, asg, atp, arn = raw_acc[0:1].strip(), raw_acc[1:2].strip(), raw_acc[2:4].strip(), raw_acc[4:7].strip()
    if not arn:
        arn = "00"
    acc_fmt = _format_account_code(agp, asg, atp, arn)
    acc_name = _lookup_account_name(db, cmp_code, agp, asg, atp, arn) or "เจ้าหนี้การค้า/ค่าใช้จ่าย"
    return {"account_code": acc_fmt, "account_name": acc_name}


def _lookup_bank_account(db: Session, cmp_code: str, bank_code: str) -> Dict[str, str]:
    """Exact AS/400 HEDCTL credit line lookup from BIKCDE (CIDCDE='BK')."""
    bk = (bank_code or "000").strip()
    row = db.execute(
        text("""
            SELECT "VA1CDE" AS va1, TRIM("TNMCDE") AS tnm
            FROM iszdta."BIKCDE"
            WHERE TRIM("CIDCDE") = 'BK' AND TRIM("CNOCDE") = :bk
            LIMIT 1
        """),
        {"bk": bk},
    ).mappings().fetchone()
    raw_acc = ""
    if bk != "000" and row and row["va1"] and int(row["va1"]) > 0:
        raw_acc = f"{int(row['va1']):06d}"
    else:
        raw_acc = "010000"
    agp, asg, atp, arn = raw_acc[0:1], raw_acc[1:2], raw_acc[2:4], raw_acc[4:6]
    acc_fmt = _format_account_code(agp, asg, atp, arn)
    acc_name = _lookup_account_name(db, cmp_code, agp, asg, atp, arn) or "เงินสดในมือ-เงินสดในมือ"
    return {"account_code": acc_fmt, "account_name": acc_name}


def _lookup_wht_account(db: Session, cmp_code: str, vendor_code: str) -> Dict[str, str]:
    """Lookup PND.53 (5-8-03-00) for corporate vendors or PND.3 (5-8-02-00) for individuals."""
    row = db.execute(text("""
        SELECT COALESCE(TRIM(v."TNMVM1"), '') AS tnm,
               COALESCE(TRIM(m3."TAXVM3"), '') AS tax_id
        FROM iszdta."BIKVM1" v
        LEFT JOIN iszdta."BIKVM3" m3 ON TRIM(m3."VNOVM3") = TRIM(v."VNOVM1")
        WHERE TRIM(v."VNOVM1") = :vno
        LIMIT 1
    """), {"vno": (vendor_code or "").strip()}).mappings().fetchone()
    tnm = (row["tnm"] if row else "") or ""
    tax_id = (row["tax_id"] if row else "") or ""
    is_corp = tax_id.startswith("0") or any(k in tnm for k in ("บจก", "บมจ", "บริษัท", "หจก", "ห้างหุ้นส่วน", "มูลนิธิ", "สมาคม"))
    atp = "03" if is_corp else "02"
    acc_name = _lookup_account_name(db, cmp_code, "5", "8", atp, "00") or (
        "ภาษีหัก ณ ที่จ่าย (ภงด.53)" if is_corp else "ภาษีหัก ณ ที่จ่าย (ภงด.3)"
    )
    return {"account_code": _format_account_code("5", "8", atp, "00"), "account_name": acc_name}


def _lookup_discount_account(db: Session, cmp_code: str) -> Dict[str, str]:
    """Lookup Cash Discount Received account (8-6-06-15)."""
    acc_name = _lookup_account_name(db, cmp_code, "8", "6", "06", "15") or "กำไรเบ็ดเตล็ด-ส่วนลดเงินสด"
    return {"account_code": _format_account_code("8", "6", "06", "15"), "account_name": acc_name}


# ==============================================================================
# Read & Lookup Endpoints
# ==============================================================================

def get_apm210_lookups(db: Session, company: str = "99") -> Dict[str, Any]:
    cmp_c = (company or "99").strip()[:2]
    companies = db.execute(text("""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name
        FROM iszdta."BIKCDE"
        WHERE TRIM("CIDCDE") = 'CM' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") <> ''
        ORDER BY TRIM("CNOCDE")
    """)).mappings().fetchall()

    branches = db.execute(text("""
        SELECT TRIM("CNOCDE") AS full_code,
               SUBSTRING(TRIM("CNOCDE"), 1, 2) AS company_code,
               SUBSTRING(TRIM("CNOCDE"), 3, 2) AS code,
               TRIM("TNMCDE") AS name
        FROM iszdta."BIKCDE"
        WHERE TRIM("CIDCDE") = 'BN' AND "CNOCDE" IS NOT NULL AND LENGTH(TRIM("CNOCDE")) >= 4
        ORDER BY TRIM("CNOCDE")
    """)).mappings().fetchall()

    departments = db.execute(text("""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name
        FROM iszdta."BIKCDE"
        WHERE TRIM("CIDCDE") = 'DP' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") <> ''
        ORDER BY TRIM("CNOCDE")
    """)).mappings().fetchall()

    banks = db.execute(text("""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name, "VA1CDE" AS gl_raw
        FROM iszdta."BIKCDE"
        WHERE TRIM("CIDCDE") = 'BK' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") <> ''
        ORDER BY TRIM("CNOCDE")
    """)).mappings().fetchall()

    currencies = db.execute(text("""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name, COALESCE("VA2CDE", 1.0) AS rate
        FROM iszdta."BIKCDE"
        WHERE TRIM("CIDCDE") = 'CU' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") <> ''
        ORDER BY TRIM("CNOCDE")
    """)).mappings().fetchall()

    vat_types = db.execute(text("""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name
        FROM iszdta."BIKCDE"
        WHERE TRIM("CIDCDE") = 'AV' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") <> ''
        ORDER BY TRIM("CNOCDE")
    """)).mappings().fetchall()

    vat_rate_row = db.execute(text("""
        SELECT COALESCE("VA2CDE", 7.0) AS rate
        FROM iszdta."BIKCDE"
        WHERE TRIM("CIDCDE") = 'VA' AND TRIM("CNOCDE") = '1'
        LIMIT 1
    """)).mappings().fetchone()

    cutoff_row = db.execute(text("""
        SELECT "VA1CDE" AS ddmmyy
        FROM iszdta."BIKCDE"
        WHERE TRIM("CIDCDE") = 'DA' AND TRIM("CNOCDE") = '402'
        LIMIT 1
    """)).mappings().fetchone()
    cutoff_yymmdd = _convert_ddmmyy_int_to_yymmdd(cutoff_row["ddmmyy"]) if cutoff_row else 0

    accounts = db.execute(text("""
        SELECT CONCAT(TRIM("AGPAC1"), '-', TRIM("ASGAC1"), '-', TRIM("ATPAC1"), '-', TRIM("ARNAC1")) AS code,
               TRIM("TNMAC1") AS name
        FROM iszdta."GSKAC1"
        WHERE TRIM("CMPAC1") = :cmp AND COALESCE("STSAC1", 'A') <> 'I'
        ORDER BY "AGPAC1", "ASGAC1", "ATPAC1", "ARNAC1"
    """), {"cmp": cmp_c}).mappings().fetchall()

    vendors = db.execute(text("""
        SELECT TRIM("VNOVM1") AS code, TRIM("TNMVM1") AS name,
               TRIM("TA1VM1") AS addr1, TRIM("TA2VM1") AS addr2,
               0 AS credit_days
        FROM iszdta."BIKVM1"
        WHERE COALESCE("STSVM1", 'A') <> 'I'
        ORDER BY TRIM("VNOVM1")
        LIMIT 1000
    """)).mappings().fetchall()

    return {
        "companies": [{"code": r["code"], "name": r["name"]} for r in companies],
        "branches": [{"company_code": r["company_code"], "code": r["code"], "name": r["name"]} for r in branches],
        "departments": [{"code": r["code"], "name": r["name"]} for r in departments],
        "banks": [{"code": "000", "name": "เงินสดในมือ"}] + [{"code": r["code"], "name": r["name"]} for r in banks],
        "currencies": [{"code": r["code"], "name": r["name"], "rate": float(r["rate"] or 1)} for r in currencies] or [{"code": "BHT", "name": "บาท", "rate": 1.0}],
        "vat_types": [{"code": r["code"], "name": r["name"]} for r in vat_types],
        "vat_rate": float(vat_rate_row["rate"]) if vat_rate_row else 7.0,
        "cutoff_date": _format_yymmdd_to_dmy(cutoff_yymmdd),
        "cutoff_yymmdd": cutoff_yymmdd,
        "accounts": [{"code": r["code"], "name": r["name"]} for r in accounts],
        "vendors": [dict(r) for r in vendors],
    }


def get_apm210_next_voucher_no(
    db: Session,
    company: str = "99",
    branch: str = "00",
    pv_type: str = "S",
    doc_date: Optional[str] = None,
) -> Dict[str, Any]:
    dt_num = _parse_dmy_to_yymmdd(doc_date)
    if not dt_num:
        now = datetime.now()
        dt_num = (now.year % 100) * 10000 + now.month * 100 + now.day
    dcd = "402" if (pv_type or "S").upper() == "C" else "403"
    nxt = _get_next_biknb1(db, company, branch, dcd, dt_num, commit_increment=False)
    return {"next_voucher_no": nxt, "doc_code": dcd, "doc_date": _format_yymmdd_to_dmy(dt_num)}


def preview_apm210_auto_gl(
    db: Session,
    company_code: str,
    branch_code: str,
    department: str,
    vendor_code: str,
    bank_code: str,
    cheque_no: str,
    invoice_total: float,
    payment_amount: float,
    narrative: str,
    wht_amount: float = 0.0,
    discount_amount: float = 0.0,
) -> List[Dict[str, Any]]:
    """Balanced auto GL: Dr AP Control + Cr Cash/Bank + Cr WHT + Cr Discount."""
    cmp_c = (company_code or "99").strip()[:2]
    brn_c = (branch_code or "00").strip()[:2]
    dep_c = (department or "00").strip()[:2]
    pfx = f"{brn_c}{dep_c}"
    lines: List[Dict[str, Any]] = []
    if invoice_total > 0:
        ap_acc = _lookup_ap_control_account(db, cmp_c, vendor_code)
        lines.append({
            "seq_no": 1, "prefix_code": pfx, "account_code": ap_acc["account_code"],
            "account_name": ap_acc["account_name"], "cheque_no": cheque_no or "",
            "debit_amount": round(float(invoice_total), 2), "credit_amount": 0.0,
            "status": "A", "narrative": narrative or "", "link_flag": "N", "is_auto": True,
        })
    if payment_amount > 0:
        bk_acc = _lookup_bank_account(db, cmp_c, bank_code)
        lines.append({
            "seq_no": len(lines) + 1, "prefix_code": pfx, "account_code": bk_acc["account_code"],
            "account_name": bk_acc["account_name"], "cheque_no": cheque_no or "",
            "debit_amount": 0.0, "credit_amount": round(float(payment_amount), 2),
            "status": "A", "narrative": narrative or "", "link_flag": "N", "is_auto": True,
        })
    if wht_amount > 0:
        wht_acc = _lookup_wht_account(db, cmp_c, vendor_code)
        lines.append({
            "seq_no": len(lines) + 1, "prefix_code": pfx, "account_code": wht_acc["account_code"],
            "account_name": wht_acc["account_name"], "cheque_no": cheque_no or "",
            "debit_amount": 0.0, "credit_amount": round(float(wht_amount), 2),
            "status": "A", "narrative": narrative or "", "link_flag": "N", "is_auto": True,
        })
    if discount_amount > 0:
        dsc_acc = _lookup_discount_account(db, cmp_c)
        lines.append({
            "seq_no": len(lines) + 1, "prefix_code": pfx, "account_code": dsc_acc["account_code"],
            "account_name": dsc_acc["account_name"], "cheque_no": cheque_no or "",
            "debit_amount": 0.0, "credit_amount": round(float(discount_amount), 2),
            "status": "A", "narrative": narrative or "", "link_flag": "N", "is_auto": True,
        })
    return lines


def get_apm210_cash_payments(
    db: Session,
    page: int = 1,
    page_size: int = 20,
    search: Optional[str] = None,
    company: Optional[str] = None,
    branch: Optional[str] = None,
    dept: Optional[str] = None,
    status: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    vendor: Optional[str] = None,
) -> Dict[str, Any]:
    """List Cash Payment Vouchers from BIKRT1 (177/176 with NTYRT1='1' or RGCRT1='403')."""
    conditions = ["1=1"]
    params: Dict[str, Any] = {}

    if company and company.strip().upper() != "ALL":
        conditions.append("c.company_code = :company")
        params["company"] = company.strip()
    if branch and branch.strip().upper() != "ALL":
        conditions.append("c.branch_code = :branch")
        params["branch"] = branch.strip()
    if dept and dept.strip().upper() != "ALL":
        conditions.append("c.department = :dept")
        params["dept"] = dept.strip()
    if status and status.strip().upper() != "ALL":
        conditions.append("c.status = :status")
        params["status"] = status.strip().upper()
    if vendor and vendor.strip():
        conditions.append("(c.vendor_code ILIKE :vendor OR c.payee_name ILIKE :vendor)")
        params["vendor"] = f"%{vendor.strip()}%"
    if date_from and date_from.strip():
        df_num = _parse_dmy_to_yymmdd(date_from)
        if df_num:
            conditions.append("c.payment_date_num >= :df_num")
            params["df_num"] = df_num
    if date_to and date_to.strip():
        dt_num = _parse_dmy_to_yymmdd(date_to)
        if dt_num:
            conditions.append("c.payment_date_num <= :dt_num")
            params["dt_num"] = dt_num
    if search and search.strip():
        conditions.append("""(
            CAST(c.payment_no AS TEXT) ILIKE :search
            OR LPAD(CAST(c.payment_no AS TEXT), 6, '0') ILIKE :search
            OR TRIM(c.ref_invoice_no) ILIKE :search
            OR TRIM(c.vendor_code) ILIKE :search
            OR TRIM(c.payee_name) ILIKE :search
            OR TRIM(c.narrative) ILIKE :search
        )""")
        params["search"] = f"%{search.strip()}%"

    where_clause = " AND ".join(conditions)
    base_cte = """
        WITH cash_payments AS (
            SELECT
                COALESCE(NULLIF(TRIM(r."STSRT1"), ''), 'A') AS status,
                r."YARRT1" AS fiscal_year,
                TRIM(r."CMPRT1") AS company_code,
                TRIM(r."BRNRT1") AS branch_code,
                TRIM(r."DCDRT1") AS doc_code,
                r."DNORT1" AS payment_no,
                r."IDTRT1" AS payment_date_num,
                TRIM(COALESCE(r."RRCRT1", r."RDNRT1", '')) AS ref_invoice_no,
                TRIM(r."VNORT1") AS vendor_code,
                COALESCE(NULLIF(TRIM(v."TNMVM1"), ''), NULLIF(TRIM(r."NARRT1"), ''), TRIM(r."VNORT1")) AS payee_name,
                COALESCE(r."AMTRT1", 0) AS total_amount,
                COALESCE(r."CATRT1", 0) AS total_tax,
                COALESCE(r."AMTRT1", 0) AS net_amount,
                COALESCE(NULLIF(TRIM(r."BAKRT1"), ''), '000') AS bank_code,
                COALESCE(TRIM(r."NOTRT1"), '') AS cheque_no,
                COALESCE(TRIM(r."DEPRT1"), '00') AS department,
                COALESCE(TRIM(r."NARRT1"), '') AS narrative,
                COALESCE(TRIM(r."NTYRT1"), '1') AS payment_type,
                CASE WHEN TRIM(r."DCDRT1") = '176' THEN 'C' ELSE 'S' END AS pv_type
            FROM iszdta."BIKRT1" r
            LEFT JOIN iszdta."BIKVM1" v ON TRIM(r."VNORT1") = TRIM(v."VNOVM1")
            WHERE (TRIM(r."DCDRT1") = '177' OR (TRIM(r."DCDRT1") = '176' AND (TRIM(r."RGCRT1") IN ('402', '403') OR TRIM(r."BAKRT1") = '000' OR TRIM(r."NTYRT1") = '1')))
              AND r."SEQRT1" = 1
        )
    """
    totals = db.execute(text(f"""
        {base_cte}
        SELECT COUNT(*) AS total_count, COALESCE(SUM(c.net_amount), 0) AS total_amt
        FROM cash_payments c WHERE {where_clause}
    """), params).mappings().fetchone()
    total_count = int(totals["total_count"] if totals else 0)
    total_amt = float(totals["total_amt"] if totals else 0)

    params["limit"] = page_size
    params["offset"] = (page - 1) * page_size
    rows = db.execute(text(f"""
        {base_cte}
        SELECT * FROM cash_payments c
        WHERE {where_clause}
        ORDER BY c.payment_date_num DESC, c.payment_no DESC
        LIMIT :limit OFFSET :offset
    """), params).mappings().fetchall()

    items = [{
        "status": r["status"],
        "fiscal_year": int(r["fiscal_year"] or 26),
        "company_code": r["company_code"] or "99",
        "branch_code": r["branch_code"] or "00",
        "doc_code": r["doc_code"],
        "pv_type": r["pv_type"],
        "payment_no": int(r["payment_no"] or 0),
        "payment_date": _format_yymmdd_to_dmy(r["payment_date_num"]),
        "ref_invoice_no": r["ref_invoice_no"] or "",
        "vendor_code": r["vendor_code"] or "",
        "payee_name": r["payee_name"] or "",
        "bank_code": r["bank_code"] or "000",
        "cheque_no": r["cheque_no"] or "",
        "department": r["department"] or "00",
        "payment_type": r["payment_type"] or "1",
        "total_amount": float(r["total_amount"]),
        "net_amount": float(r["net_amount"]),
        "narrative": r["narrative"] or "",
    } for r in rows]

    return {
        "items": items,
        "total": total_count,
        "page": page,
        "page_size": page_size,
        "total_pages": max(1, (total_count + page_size - 1) // page_size),
        "total_amount_sum": total_amt,
    }


def get_apm210_cash_payment_detail(
    db: Session,
    payment_no: int,
    company_code: Optional[str] = None,
    branch_code: Optional[str] = None,
    fiscal_year: Optional[int] = None,
) -> Dict[str, Any]:
    """Fetch complete Cash Payment Voucher from BIKRT1 + GSKGT1 + BIKPV1 + BIKCM3."""
    where_parts = ['r."DNORT1" = :p_no', 'TRIM(r."DCDRT1") IN (\'176\', \'177\')']
    params: Dict[str, Any] = {"p_no": payment_no}
    if company_code:
        where_parts.append('TRIM(r."CMPRT1") = :cmp')
        params["cmp"] = company_code.strip()
    if branch_code:
        where_parts.append('TRIM(r."BRNRT1") = :brn')
        params["brn"] = branch_code.strip()
    if fiscal_year:
        where_parts.append('r."YARRT1" = :yar')
        params["yar"] = fiscal_year

    hdr = db.execute(text(f"""
        SELECT r.*,
               TRIM(v."TNMVM1") AS vendor_name, TRIM(v."ENMVM1") AS vendor_enm,
               TRIM(v."TA1VM1") AS vendor_addr1, TRIM(v."TA2VM1") AS vendor_addr2,
               0 AS credit_days
        FROM iszdta."BIKRT1" r
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(r."VNORT1") = TRIM(v."VNOVM1")
        WHERE {" AND ".join(where_parts)}
        ORDER BY CASE WHEN COALESCE(NULLIF(TRIM(r."STSRT1"), ''), 'A') = 'A' THEN 0 ELSE 1 END, r."IDTRT1" DESC
        LIMIT 1
    """), params).mappings().fetchone()

    if not hdr:
        raise HTTPException(status_code=404, detail=f"ไม่พบใบจ่ายเงินสดเลขที่ {payment_no:06d}")

    cmp_c = str(hdr["CMPRT1"] or "99").strip()
    brn_c = str(hdr["BRNRT1"] or "00").strip()
    yar_i = int(hdr["YARRT1"] or 26)
    pv_type = "C" if str(hdr["DCDRT1"] or "").strip() == "176" else "S"
    gl_dcd = str(hdr["RGCRT1"] or ("402" if pv_type == "C" else "403")).strip() or "403"
    dt_num = int(hdr["IDTRT1"] or 0)
    prd_m = (dt_num // 100) % 100 if dt_num > 0 else 1

    # Company header name from BIKCM3 (for APM211PT print form)
    cm3 = db.execute(text("""
        SELECT TRIM("ENMCM3") AS enm, TRIM("TNMCM3") AS tnm
        FROM iszdta."BIKCM3"
        WHERE TRIM("CMPCM3") = :cmp AND TRIM("BRNCM3") = :brn
        LIMIT 1
    """), {"cmp": cmp_c, "brn": brn_c}).mappings().fetchone()

    # Detail payment lines (170/171, 136/132, 158/159, 173/172)
    det_rows = db.execute(text("""
        SELECT r.*, y."IDTYM1" AS inv_dt, y."DDTYM1" AS due_dt, y."AMTYM1" AS inv_amt, y."BALYM1" AS inv_bal
        FROM iszdta."BIKRT1" r
        LEFT JOIN iszdta."BIKYM1" y
          ON CAST(y."YARYM1" AS TEXT) = TRIM(r."VTPRT1") AND TRIM(y."CMPYM1") = TRIM(r."CMPRT1")
         AND TRIM(y."BRNYM1") = TRIM(r."BRNRT1") AND TRIM(y."VNOYM1") = TRIM(r."VNORT1")
         AND TRIM(y."DCDYM1") = TRIM(r."RDCRT1") AND TRIM(y."DNOYM1") = TRIM(r."RDNRT1")
         AND y."SEQYM1" = r."RSQRT1"
        WHERE r."YARRT1" = :yar AND TRIM(r."CMPRT1") = :cmp AND TRIM(r."BRNRT1") = :brn
          AND r."DNORT1" = :p_no AND TRIM(r."DCDRT1") IN ('170','171','136','132','158','159','173','172')
        ORDER BY r."SEQRT1" ASC
    """), {"yar": yar_i, "cmp": cmp_c, "brn": brn_c, "p_no": payment_no}).mappings().fetchall()

    invoices = [{
        "doc_code": str(d["RDCRT1"] or "602").strip(),
        "line_doc_code": str(d["DCDRT1"] or "").strip(),
        "rgs_seq": int(d["RGSRT1"] or 1),
        "invoice_no": str(d["RDNRT1"] or "").strip(),
        "seq_no": int(d["RSQRT1"] or 0),
        "department": str(d["DEPRT1"] or "00").strip(),
        "invoice_date": _format_yymmdd_to_dmy(d["inv_dt"] or d["RDTRT1"]),
        "due_date": _format_yymmdd_to_dmy(d["due_dt"]),
        "invoice_amount": float(d["inv_amt"] or d["AMTRT1"] or 0),
        "invoice_balance": float(d["inv_bal"] or 0),
        "pay_amount": float(d["AMTRT1"] or 0),
        "currency_code": str(d["CYTRT1"] or "BHT").strip(),
        "currency_rate": float(d["CYRRT1"] or 1),
    } for d in det_rows]

    # GL Entries from GSKGT1 (fallback GSKGMM)
    gl_dno = int(hdr["RGDRT1"] or payment_no)
    gl_params = {"yar": yar_i, "cmp": cmp_c, "brn": brn_c, "prd": prd_m, "dcd": gl_dcd, "p_no": gl_dno}
    gl_rows = db.execute(text("""
        SELECT g."SEQGT1" AS seq_no, g."PFXGT1" AS pfx, g."AGPGT1" AS agp, g."ASGGT1" AS asg,
               g."ATPGT1" AS atp, g."ARNGT1" AS arn, g."CHQGT1" AS chq, g."AMTGT1" AS amt,
               g."DCRGT1" AS dcr, g."STSGT1" AS sts, g."NARGT1" AS nar, g."LNKGT1" AS lnk,
               (SELECT TRIM(a."TNMAC1") FROM iszdta."GSKAC1" a
                WHERE TRIM(a."CMPAC1") = TRIM(g."CMPGT1") AND TRIM(a."AGPAC1") = TRIM(g."AGPGT1")
                  AND TRIM(a."ASGAC1") = TRIM(g."ASGGT1") AND TRIM(a."ATPAC1") = TRIM(g."ATPGT1")
                  AND TRIM(a."ARNAC1") = TRIM(g."ARNGT1") LIMIT 1) AS acc_tnm
        FROM iszdta."GSKGT1" g
        WHERE g."YARGT1" = :yar AND TRIM(g."CMPGT1") = :cmp AND TRIM(g."BRNGT1") = :brn
          AND g."PRDGT1" = :prd AND TRIM(g."DCDGT1") = :dcd AND g."DNOGT1" = :p_no
        ORDER BY g."SEQGT1" ASC
    """), gl_params).mappings().fetchall()
    if not gl_rows:
        gl_rows = db.execute(text("""
            SELECT g."SEQGMM" AS seq_no, g."PFXGMM" AS pfx, g."AGPGMM" AS agp, g."ASGGMM" AS asg,
                   g."ATPGMM" AS atp, g."ARNGMM" AS arn, g."CHQGMM" AS chq, g."AMTGMM" AS amt,
                   g."DCRGMM" AS dcr, g."STSGMM" AS sts, g."NARGMM" AS nar, g."LNKGMM" AS lnk,
                   (SELECT TRIM(a."TNMAC1") FROM iszdta."GSKAC1" a
                    WHERE TRIM(a."CMPAC1") = TRIM(g."CMPGMM") AND TRIM(a."AGPAC1") = TRIM(g."AGPGMM")
                      AND TRIM(a."ASGAC1") = TRIM(g."ASGGMM") AND TRIM(a."ATPAC1") = TRIM(g."ATPGMM")
                      AND TRIM(a."ARNAC1") = TRIM(g."ARNGMM") LIMIT 1) AS acc_tnm
            FROM iszdta."GSKGMM" g
            WHERE g."YARGMM" = :yar AND TRIM(g."CMPGMM") = :cmp AND TRIM(g."BRNGMM") = :brn
              AND g."PRDGMM" = :prd AND TRIM(g."DCDGMM") = :dcd AND g."DNOGMM" = :p_no
            ORDER BY g."SEQGMM" ASC
        """), gl_params).mappings().fetchall()

    gl_entries = [{
        "seq_no": int(g["seq_no"] or 0),
        "prefix_code": str(g["pfx"] or "").strip(),
        "account_code": _format_account_code(g["agp"], g["asg"], g["atp"], g["arn"]),
        "account_name": g["acc_tnm"] or str(g["nar"] or "").strip(),
        "cheque_no": str(g["chq"] or "").strip(),
        "debit_amount": float(g["amt"] or 0) if str(g["dcr"] or "D").strip() == "D" else 0.0,
        "credit_amount": float(g["amt"] or 0) if str(g["dcr"] or "D").strip() == "C" else 0.0,
        "status": str(g["sts"] or "A").strip(),
        "narrative": str(g["nar"] or "").strip() or (g["acc_tnm"] or ""),
        "link_flag": str(g["lnk"] or "N").strip(),
    } for g in gl_rows]

    return {
        "header": {
            "status": str(hdr["STSRT1"] or "A").strip() or "A",
            "pv_type": pv_type,
            "fiscal_year": yar_i,
            "period": f"{prd_m:02d}{yar_i:02d}",
            "company_code": cmp_c,
            "company_name": (cm3["tnm"] or cm3["enm"]) if cm3 else "",
            "branch_code": brn_c,
            "payment_no": int(hdr["DNORT1"] or 0),
            "cash_receipt_no": str(hdr["RRCRT1"] or "").strip(),
            "payment_date": _format_yymmdd_to_dmy(hdr["IDTRT1"]),
            "vendor_code": str(hdr["VNORT1"] or "").strip(),
            "payee_name": hdr["vendor_name"] or str(hdr["VNORT1"] or "").strip(),
            "vendor_addr1": hdr["vendor_addr1"] or "",
            "vendor_addr2": hdr["vendor_addr2"] or "",
            "vendor_enm": hdr["vendor_enm"] or "",
            "credit_days": int(hdr["credit_days"] or 0),
            "payment_type": str(hdr["NTYRT1"] or "1").strip(),
            "amount": float(hdr["AMTRT1"] or 0),
            "bank_code": str(hdr["BAKRT1"] or "000").strip(),
            "payin_type": str(hdr["PINRT1"] or "").strip(),
            "cheque_no": str(hdr["NOTRT1"] or "").strip(),
            "cheque_date": _format_yymmdd_to_dmy(hdr["DDTRT1"]),
            "department": str(hdr["DEPRT1"] or "00").strip(),
            "narrative": str(hdr["NARRT1"] or "").strip(),
            "gl_doc_code": gl_dcd,
        },
        "invoices": invoices,
        "gl_entries": gl_entries,
    }


# ==============================================================================
# Cancel / Reverse Logic (RTNOLD, RTNGT1, RTNGMM, RTNPV1, RTNYM2, RTNY1*, RTNY3*)
# ==============================================================================

def _reverse_apm210_voucher(
    db: Session,
    fiscal_year: int,
    company_code: str,
    branch_code: str,
    payment_no: int,
    pv_type: str = "S",
) -> None:
    """Exact AS/400 RTNOLD: reverses GL, PV1, YM2, YM1, YM3 and marks RT1 = 'I'."""
    cmp_c = company_code.strip()[:2]
    brn_c = branch_code.strip()[:2]
    dcds = ("176", "171", "132", "159", "172") if pv_type == "C" else ("177", "170", "136", "158", "173")

    rt1_rows = db.execute(text("""
        SELECT *
        FROM iszdta."BIKRT1"
        WHERE "YARRT1" = :yar AND TRIM("CMPRT1") = :cmp AND TRIM("BRNRT1") = :brn
          AND "DNORT1" = :p_no AND TRIM("DCDRT1") = ANY(:dcds)
          AND COALESCE(NULLIF(TRIM("STSRT1"), ''), 'A') = 'A'
        ORDER BY "SEQRT1" ASC
    """), {"yar": fiscal_year, "cmp": cmp_c, "brn": brn_c, "p_no": payment_no, "dcds": list(dcds)}).mappings().fetchall()

    if not rt1_rows:
        return

    for r in rt1_rows:
        dcd = str(r["DCDRT1"] or "").strip()
        vno = str(r["VNORT1"] or "").strip()
        dep = str(r["DEPRT1"] or "00").strip()
        rgc = str(r["RGCRT1"] or ("402" if pv_type == "C" else "403")).strip()
        rgd = int(r["RGDRT1"] or payment_no)
        idt = int(r["IDTRT1"] or 0)
        prd = (idt // 100) % 100 if idt > 0 else 1
        rdt = int(r["RDTRT1"] or 0)
        rdt_yy = (rdt // 10000) % 100 if rdt > 0 else fiscal_year
        amt = float(r["AMTRT1"] or 0)
        cat = float(r["CATRT1"] or 0)
        nty = str(r["NTYRT1"] or "1").strip()
        ptp = str(r["PTPRT1"] or "").strip()

        # 1. RTNGT1 & RTNGMM: delete GL entries
        if rgc and rgd > 0:
            db.execute(text("""
                DELETE FROM iszdta."GSKGT1"
                WHERE "YARGT1" = :yar AND TRIM("CMPGT1") = :cmp AND TRIM("BRNGT1") = :brn
                  AND "PRDGT1" = :prd AND TRIM("DCDGT1") = :dcd AND "DNOGT1" = :dno
            """), {"yar": fiscal_year, "cmp": cmp_c, "brn": brn_c, "prd": prd, "dcd": rgc, "dno": rgd})
            db.execute(text("""
                DELETE FROM iszdta."GSKGMM"
                WHERE "YARGMM" = :yar AND TRIM("CMPGMM") = :cmp AND TRIM("BRNGMM") = :brn
                  AND "PRDGMM" = :prd AND TRIM("DCDGMM") = :dcd AND "DNOGMM" = :dno
            """), {"yar": fiscal_year, "cmp": cmp_c, "brn": brn_c, "prd": prd, "dcd": rgc, "dno": rgd})

            # 2. RTNPV1: delete BIKPV1 & linked BIKYM1 ('602')
            pv1_rows = db.execute(text("""
                SELECT TRIM("RNOPV1") AS rno, "YARPV1" AS yar_pv, TRIM("VNOPV1") AS vno_pv
                FROM iszdta."BIKPV1"
                WHERE "YARPV1" = :yar AND TRIM("CMPPV1") = :cmp AND TRIM("BRNPV1") = :brn
                  AND TRIM("RDCPV1") = :dcd AND "RDNPV1" = :dno
            """), {"yar": fiscal_year, "cmp": cmp_c, "brn": brn_c, "dcd": rgc, "dno": rgd}).mappings().fetchall()
            for pv in pv1_rows:
                db.execute(text("""
                    DELETE FROM iszdta."BIKYM1"
                    WHERE "YARYM1" = :yar AND TRIM("CMPYM1") = :cmp AND TRIM("BRNYM1") = :brn
                      AND TRIM("VNOYM1") = :vno AND TRIM("DCDYM1") = '602'
                      AND TRIM("DNOYM1") = :rno AND "SEQYM1" = 0
                """), {"yar": int(pv["yar_pv"] or fiscal_year), "cmp": cmp_c, "brn": brn_c, "vno": pv["vno_pv"], "rno": pv["rno"]})
            db.execute(text("""
                DELETE FROM iszdta."BIKPV1"
                WHERE "YARPV1" = :yar AND TRIM("CMPPV1") = :cmp AND TRIM("BRNPV1") = :brn
                  AND TRIM("RDCPV1") = :dcd AND "RDNPV1" = :dno
            """), {"yar": fiscal_year, "cmp": cmp_c, "brn": brn_c, "dcd": rgc, "dno": rgd})

        # 3. RTNYM2: delete BIKYM2
        db.execute(text("""
            DELETE FROM iszdta."BIKYM2"
            WHERE "YARYM2" = :yar AND TRIM("CMPYM2") = :cmp AND TRIM("BRNYM2") = :brn
              AND TRIM("VNOYM2") = :vno AND TRIM("DCDYM2") = :dcd AND "DNOYM2" = :dno
        """), {"yar": rdt_yy, "cmp": cmp_c, "brn": brn_c, "vno": vno, "dcd": dcd, "dno": payment_no})

        if dcd in ("176", "177"):
            continue

        # 4. RTNY1C / RTNY1S: restore BIKYM1 invoice balance
        rdc = str(r["RDCRT1"] or "").strip()
        rdn = str(r["RDNRT1"] or "").strip()
        rsq = int(r["RSQRT1"] or 0)
        vtp_yy = int(r["VTPRT1"] or fiscal_year)
        if rdc and rdn:
            sign = -1.0 if dcd in ("132", "136") else 1.0
            db.execute(text("""
                UPDATE iszdta."BIKYM1"
                SET "PRCYM1" = 'U',
                    "BALYM1" = COALESCE("BALYM1", 0) + :amt_delta,
                    "AVBYM1" = COALESCE("AVBYM1", 0) + :amt_delta,
                    "BCYYM1" = COALESCE("BCYYM1", 0) + :cat_delta
                WHERE "YARYM1" = :yar AND TRIM("CMPYM1") = :cmp AND TRIM("BRNYM1") = :brn
                  AND TRIM("VNOYM1") = :vno AND TRIM("DCDYM1") = :rdc
                  AND TRIM("DNOYM1") = :rdn AND "SEQYM1" = :rsq
            """), {
                "amt_delta": sign * amt, "cat_delta": sign * cat,
                "yar": vtp_yy, "cmp": cmp_c, "brn": brn_c, "vno": vno,
                "rdc": rdc, "rdn": rdn, "rsq": rsq,
            })

        if dcd in ("170", "171"):
            # Delete cheque 175 in BIKYM1
            db.execute(text("""
                DELETE FROM iszdta."BIKYM1"
                WHERE TRIM("CMPYM1") = :cmp AND TRIM("BRNYM1") = :brn
                  AND TRIM("VNOYM1") = :vno AND TRIM("DCDYM1") = '175'
                  AND TRIM("DNOYM1") = :dno_str AND COALESCE("STSYM1", 'A') = 'A'
            """), {"cmp": cmp_c, "brn": brn_c, "vno": vno, "dno_str": str(payment_no)})
            # Mark advance 170/171 in BIKYM1 as 'I'
            db.execute(text("""
                UPDATE iszdta."BIKYM1"
                SET "STSYM1" = 'I'
                WHERE TRIM("CMPYM1") = :cmp AND TRIM("BRNYM1") = :brn
                  AND TRIM("VNOYM1") = :vno AND TRIM("DCDYM1") = :dcd
                  AND TRIM("DNOYM1") = :dno_str AND COALESCE("STSYM1", 'A') = 'A'
            """), {"cmp": cmp_c, "brn": brn_c, "vno": vno, "dcd": dcd, "dno_str": str(payment_no)})

        # 5. RTNY3C / RTNY3S: reverse BIKYM3 monthly summary
        acc_ym3 = f"{dep[:2].ljust(2)}{cmp_c[:2].rjust(2)}"
        if dcd in ("170", "171"):
            if ptp == "A":
                db.execute(text("""
                    UPDATE iszdta."BIKYM3"
                    SET "APYYM3" = COALESCE("APYYM3", 0) - :amt,
                        "MCHYM3" = COALESCE("MCHYM3", 0) - CASE WHEN :nty = '1' THEN :amt ELSE 0 END,
                        "MPYYM3" = COALESCE("MPYYM3", 0) - CASE WHEN :nty = '4' THEN :amt ELSE 0 END,
                        "YPYYM3" = COALESCE("YPYYM3", 0) - CASE WHEN :nty IN ('1','4') THEN :amt ELSE 0 END,
                        "PDCYM3" = COALESCE("PDCYM3", 0) - CASE WHEN :nty IN ('2','3') THEN :amt ELSE 0 END
                    WHERE TRIM("VNOYM3") = :vno AND TRIM("ACCYM3") = :acc
                """), {"amt": amt, "nty": nty, "vno": vno, "acc": acc_ym3.strip()})
            else:
                db.execute(text("""
                    UPDATE iszdta."BIKYM3"
                    SET "MCHYM3" = COALESCE("MCHYM3", 0) - CASE WHEN :nty = '1' THEN :amt ELSE 0 END,
                        "MPYYM3" = COALESCE("MPYYM3", 0) - CASE WHEN :nty = '4' THEN :amt ELSE 0 END,
                        "YPYYM3" = COALESCE("YPYYM3", 0) - CASE WHEN :nty IN ('1','4') THEN :amt ELSE 0 END,
                        "PDCYM3" = COALESCE("PDCYM3", 0) - CASE WHEN :nty IN ('2','3') THEN :amt ELSE 0 END
                    WHERE TRIM("VNOYM3") = :vno AND TRIM("ACCYM3") = :acc
                """), {"amt": amt, "nty": nty, "vno": vno, "acc": acc_ym3.strip()})
        elif dcd in ("132", "136"):
            db.execute(text("""
                UPDATE iszdta."BIKYM3" SET "MDNYM3" = COALESCE("MDNYM3", 0) - :amt
                WHERE TRIM("VNOYM3") = :vno AND TRIM("ACCYM3") = :acc
            """), {"amt": amt, "vno": vno, "acc": acc_ym3.strip()})
        elif dcd in ("158", "159", "172", "173"):
            db.execute(text("""
                UPDATE iszdta."BIKYM3" SET "MCNYM3" = COALESCE("MCNYM3", 0) - :amt
                WHERE TRIM("VNOYM3") = :vno AND TRIM("ACCYM3") = :acc
            """), {"amt": amt, "vno": vno, "acc": acc_ym3.strip()})

    # 6. Mark all BIKRT1 lines for this voucher as 'I'
    db.execute(text("""
        UPDATE iszdta."BIKRT1"
        SET "STSRT1" = 'I'
        WHERE "YARRT1" = :yar AND TRIM("CMPRT1") = :cmp AND TRIM("BRNRT1") = :brn
          AND "DNORT1" = :p_no AND TRIM("DCDRT1") = ANY(:dcds)
    """), {"yar": fiscal_year, "cmp": cmp_c, "brn": brn_c, "p_no": payment_no, "dcds": list(dcds)})


# ==============================================================================
# Create / Edit / Cancel Cash Payment Voucher
# ==============================================================================

def _validate_and_prepare_header(db: Session, req: APM210CashPaymentPayload) -> Dict[str, Any]:
    pv_type = ("C" if (req.pv_type or "S").upper() == "C" else "S") if req.is_edit else "S"
    cmp_c = (req.company_code or "99").strip()[:2]
    brn_c = (req.branch_code or "00").strip()[:2]
    vno_c = (req.vendor_code or "").strip()[:5]
    dep_c = (req.department or "00").strip()[:2]
    ptp_c = (req.payment_type or "1").strip()[:1]
    bk_c = (req.bank_code or "000").strip()[:3]

    if req.is_edit and int(req.payment_no or 0) > 0:
        existing_hdr = db.execute(text("""
            SELECT TRIM(COALESCE("STSRT1", 'A')) AS sts
            FROM iszdta."BIKRT1"
            WHERE TRIM("CMPRT1") = :cmp AND TRIM("BRNRT1") = :brn
              AND "DNORT1" = :p_no AND TRIM("DCDRT1") IN ('176', '177')
            ORDER BY CASE WHEN COALESCE(NULLIF(TRIM("STSRT1"), ''), 'A') = 'A' THEN 0 ELSE 1 END
            LIMIT 1
        """), {"cmp": cmp_c, "brn": brn_c, "p_no": int(req.payment_no or 0)}).mappings().fetchone()
        if existing_hdr and existing_hdr["sts"] == "I":
            raise HTTPException(
                status_code=400,
                detail=f"ใบจ่ายเงินสดเลขที่ {int(req.payment_no or 0):06d} ถูกยกเลิกไปแล้ว ไม่สามารถบันทึกแก้ไขได้",
            )

    if not cmp_c:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสบริษัท")
    if not brn_c:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสสาขา")
    if not vno_c:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสผู้จำหน่าย / ผู้รับเงิน")
    if float(req.amount or 0) <= 0:
        raise HTTPException(status_code=400, detail="กรุณาระบุจำนวนเงินจ่ายมากกว่า 0")

    pay_dt_num = _parse_dmy_to_yymmdd(req.payment_date)
    if not pay_dt_num or pay_dt_num <= 0:
        raise HTTPException(status_code=400, detail="รูปแบบวันที่ใบสำคัญจ่ายไม่ถูกต้อง (DD/MM/YY)")

    yy = (pay_dt_num // 10000) % 100
    mm = (pay_dt_num // 100) % 100
    if req.period and len(req.period.strip()) == 4 and req.period.strip().isdigit():
        p_mm = int(req.period.strip()[0:2])
        p_yy = int(req.period.strip()[2:4])
        if p_mm != mm or p_yy != yy:
            raise HTTPException(status_code=400, detail=f"วันที่จ่าย ({req.payment_date}) ต้องอยู่ในงวดบัญชี {p_mm:02d}/{p_yy:02d}")

    # Cutoff date check (BIKCDE DA / 402)
    cutoff_row = db.execute(text("""
        SELECT "VA1CDE" AS ddmmyy FROM iszdta."BIKCDE"
        WHERE TRIM("CIDCDE") = 'DA' AND TRIM("CNOCDE") = '402' LIMIT 1
    """)).mappings().fetchone()
    if cutoff_row and cutoff_row["ddmmyy"]:
        cutoff_num = _convert_ddmmyy_int_to_yymmdd(cutoff_row["ddmmyy"])
        if cutoff_num > 0 and pay_dt_num < cutoff_num:
            raise HTTPException(
                status_code=400,
                detail=f"วันที่จ่าย ({req.payment_date}) น้อยกว่าวันที่ปิดระบบ ({_format_yymmdd_to_dmy(cutoff_num)})",
            )

    if ptp_c not in ("1", "2", "3", "4"):
        raise HTTPException(status_code=400, detail="ประเภทการจ่ายไม่ถูกต้อง (1=เงินสด, 2/3=เช็ค, 4=โอน)")
    if ptp_c in ("2", "3"):
        if not req.cheque_no.strip():
            raise HTTPException(status_code=400, detail="กรุณาระบุเลขที่เช็ค")
        if not _parse_dmy_to_yymmdd(req.cheque_date):
            raise HTTPException(status_code=400, detail="กรุณาระบุวันที่เช็คให้ถูกต้อง")
        if (req.payin_type or "").upper() not in ("L", "U"):
            raise HTTPException(status_code=400, detail="กรุณาระบุประเภทเช็ค (L=ขีดคร่อม, U=ไม่ขีดคร่อม)")

    # Validate Vendor exists in BIKVM1
    vnd = db.execute(text("""
        SELECT TRIM("VNOVM1") AS vno, TRIM("TNMVM1") AS tnm,
               TRIM("REGVM1") AS reg, TRIM("AREVM1") AS are,
               TRIM("SUBVM1") AS sub, TRIM("AMPVM1") AS amp,
               TRIM("CPSVM1") AS cps, 0 AS crt
        FROM iszdta."BIKVM1"
        WHERE TRIM("VNOVM1") = :vno LIMIT 1
    """), {"vno": vno_c}).mappings().fetchone()
    if not vnd:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสผู้จำหน่าย {vno_c} ในทะเบียนเจ้าหนี้")

    # Validate GL balance if GL lines provided
    gl_lines = [g for g in (req.gl_entries or []) if (g.status or "A").upper() == "A"]
    if gl_lines:
        tot_dr = round(sum(float(g.debit_amount or 0) for g in gl_lines), 2)
        tot_cr = round(sum(float(g.credit_amount or 0) for g in gl_lines), 2)
        if abs(tot_dr - tot_cr) > 0.01:
            raise HTTPException(
                status_code=400,
                detail=f"ยอดเดบิต ({tot_dr:,.2f}) และเครดิต ({tot_cr:,.2f}) ไม่สมดุลกัน (ผลต่าง {tot_dr - tot_cr:,.2f})",
            )
        for idx, g in enumerate(gl_lines, 1):
            if float(g.debit_amount or 0) == 0 and float(g.credit_amount or 0) == 0:
                raise HTTPException(status_code=400, detail=f"รายการบัญชีบรรทัดที่ {idx}: กรุณาระบุยอดเดบิตหรือเครดิต")
            if float(g.debit_amount or 0) != 0 and float(g.credit_amount or 0) != 0:
                raise HTTPException(status_code=400, detail=f"รายการบัญชีบรรทัดที่ {idx}: ห้ามระบุทั้งเดบิตและเครดิตในบรรทัดเดียวกัน")
            if not (g.account_code or "").strip():
                raise HTTPException(status_code=400, detail=f"รายการบัญชีบรรทัดที่ {idx}: กรุณาระบุรหัสบัญชี")

    cq_dt_num = _parse_dmy_to_yymmdd(req.cheque_date) or 0
    return {
        "pv_type": pv_type,
        "hdr_dcd": "176" if pv_type == "C" else "177",
        "det_dcd": "171" if pv_type == "C" else "170",
        "dsc_dcd": "172" if pv_type == "C" else "173",
        "wh1_dcd": "159" if pv_type == "C" else "158",
        "wh2_dcd": "159" if pv_type == "C" else "158",
        "gl_dcd": "402" if pv_type == "C" else "403",
        "cmp": cmp_c,
        "brn": brn_c,
        "vno": vno_c,
        "dep": dep_c,
        "ptp": ptp_c,
        "bk": bk_c,
        "pay_dt": pay_dt_num,
        "cq_dt": cq_dt_num,
        "yar": yy,
        "prd": mm,
        "vnd": vnd,
    }


def _insert_rt1_line(
    db: Session,
    ctx: Dict[str, Any],
    p_no: int,
    dcd: str,
    seq: int,
    amt: float,
    cat: float,
    ptp_flag: str,
    dep: str,
    inv_dcd: str,
    inv_no: str,
    inv_seq: int,
    inv_dt: int,
    inv_yar: int,
    cyr: float,
    cyt: str,
    rvc_no: str,
    nar: str,
    cq_no: str,
    pin: str,
    rgs_seq: int = 1,
) -> None:
    db.execute(text("""
        INSERT INTO iszdta."BIKRT1" (
            "STSRT1", "YARRT1", "CMPRT1", "BRNRT1", "RDCRT1", "RDNRT1", "RSQRT1",
            "RDTRT1", "VNORT1", "DEPRT1", "PTPRT1", "IDTRT1", "DCDRT1", "DNORT1",
            "SEQRT1", "CYTRT1", "CYRRT1", "ATPRT1", "CATRT1", "AMTRT1",
            "REGRT1", "ARERT1", "SUBRT1", "AMPRT1", "VTPRT1", "CPSRT1",
            "DDTRT1", "PINRT1", "BAKRT1", "NOTRT1", "NTYRT1",
            "TGLRT1", "RGCRT1", "RGDRT1", "RGSRT1", "TCFRT1", "RRCRT1", "NARRT1"
        ) VALUES (
            'A', :yar, :cmp, :brn, :rdc, :rdn, :rsq,
            :rdt, :vno, :dep, :ptp_flg, :idt, :dcd, :dno,
            :seq, :cyt, :cyr, 'C', :cat, :amt,
            :reg, :are, :sub, :amp, :vtp, :cps,
            :ddt, :pin, :bak, :not_no, :nty,
            'N', :rgc, :rgd, :rgs, 'N', :rrc, :nar
        )
    """), {
        "yar": ctx["yar"], "cmp": ctx["cmp"], "brn": ctx["brn"],
        "rdc": inv_dcd[:3], "rdn": inv_no[:15], "rsq": inv_seq, "rdt": inv_dt,
        "vno": ctx["vno"], "dep": dep[:2], "ptp_flg": ptp_flag[:1],
        "idt": ctx["pay_dt"], "dcd": dcd[:3], "dno": p_no, "seq": seq,
        "cyt": (cyt or "BHT")[:3], "cyr": cyr, "cat": cat, "amt": amt,
        "reg": (ctx["vnd"]["reg"] or "")[:1], "are": (ctx["vnd"]["are"] or "")[:1],
        "sub": (ctx["vnd"]["sub"] or "")[:1], "amp": (ctx["vnd"]["amp"] or "")[:2],
        "vtp": str(inv_yar or ctx["yar"])[:2], "cps": (ctx["vnd"]["cps"] or "")[:3],
        "ddt": ctx["cq_dt"], "pin": pin[:1], "bak": ctx["bk"][:3],
        "not_no": cq_no[:8], "nty": ctx["ptp"][:1],
        "rgc": ctx["gl_dcd"][:3], "rgd": p_no, "rgs": rgs_seq, "rrc": rvc_no[:15], "nar": nar[:60],
    })


def _insert_ym2_line(
    db: Session,
    ctx: Dict[str, Any],
    p_no: int,
    dcd: str,
    seq: int,
    amt: float,
    acy: float,
    atp: str,
    dep: str,
    inv_dcd: str,
    inv_no: str,
    inv_seq: int,
    inv_dt: int,
    inv_yar: int,
    cq_no: str,
    pin: str,
) -> None:
    rdt_yy = (inv_dt // 10000) % 100 if inv_dt > 0 else ctx["yar"]
    db.execute(text("""
        INSERT INTO iszdta."BIKYM2" (
            "STSYM2", "YARYM2", "VNOYM2", "CMPYM2", "BRNYM2",
            "RDTYM2", "RDCYM2", "RDNYM2", "RSQYM2", "DEPYM2",
            "PRTYM2", "IDTYM2", "DCDYM2", "DNOYM2", "SEQYM2",
            "ATPYM2", "AMTYM2", "ACYYM2", "REGYM2", "AREYM2",
            "SUBYM2", "AMPYM2", "VTPYM2", "CPSYM2",
            "CQDYM2", "PINYM2", "BNKYM2", "NTEYM2", "NTPYM2", "DDTYM2", "ABBYM2"
        ) VALUES (
            'A', :yar, :vno, :cmp, :brn,
            :rdt, :rdc, :rdn, :rsq, :dep,
            'Y', :idt, :dcd, :dno, :seq,
            :atp, :amt, :acy, :reg, :are,
            :sub, :amp, :vtp, :cps,
            :cqd, :pin, :bnk, :nte, :ntp, 0, ''
        )
    """), {
        "yar": rdt_yy, "vno": ctx["vno"], "cmp": ctx["cmp"], "brn": ctx["brn"],
        "rdt": inv_dt, "rdc": inv_dcd[:3], "rdn": inv_no[:15], "rsq": inv_seq,
        "dep": dep[:2], "idt": ctx["pay_dt"], "dcd": dcd[:3], "dno": p_no, "seq": seq,
        "atp": atp[:1], "amt": amt, "acy": acy,
        "reg": (ctx["vnd"]["reg"] or "")[:1], "are": (ctx["vnd"]["are"] or "")[:1],
        "sub": (ctx["vnd"]["sub"] or "")[:1], "amp": (ctx["vnd"]["amp"] or "")[:2],
        "vtp": str(inv_yar or ctx["yar"])[:2], "cps": (ctx["vnd"]["cps"] or "")[:4],
        "cqd": ctx["cq_dt"], "pin": pin[:1], "bnk": ctx["bk"][:3],
        "nte": cq_no[:8], "ntp": ctx["ptp"][:1],
    })


def _update_ym3_summary(
    db: Session,
    ctx: Dict[str, Any],
    dep: str,
    pay_amt: float,
    disc_amt: float,
    wht_amt: float,
    is_advance: bool,
) -> None:
    acc_ym3 = f"{dep[:2].ljust(2)}{ctx['cmp'][:2].rjust(2)}".strip()
    nty = ctx["ptp"]
    exists = db.execute(text("""
        SELECT 1 FROM iszdta."BIKYM3" WHERE TRIM("VNOYM3") = :vno AND TRIM("ACCYM3") = :acc LIMIT 1
    """), {"vno": ctx["vno"], "acc": acc_ym3}).fetchone()
    if not exists:
        return
    db.execute(text("""
        UPDATE iszdta."BIKYM3"
        SET "MCHYM3" = COALESCE("MCHYM3", 0) + CASE WHEN :nty = '1' THEN :pay ELSE 0 END,
            "MPYYM3" = COALESCE("MPYYM3", 0) + CASE WHEN :nty = '4' THEN :pay ELSE 0 END,
            "YPYYM3" = COALESCE("YPYYM3", 0) + CASE WHEN :nty IN ('1','4') THEN :pay ELSE 0 END,
            "PDCYM3" = COALESCE("PDCYM3", 0) + CASE WHEN :nty IN ('2','3') THEN :pay ELSE 0 END,
            "MDNYM3" = COALESCE("MDNYM3", 0) + :disc,
            "MCNYM3" = COALESCE("MCNYM3", 0) + :wht,
            "APYYM3" = COALESCE("APYYM3", 0) + CASE WHEN :is_adv THEN :pay ELSE 0 END
        WHERE TRIM("VNOYM3") = :vno AND TRIM("ACCYM3") = :acc
    """), {
        "nty": nty, "pay": pay_amt, "disc": disc_amt, "wht": wht_amt,
        "is_adv": is_advance, "vno": ctx["vno"], "acc": acc_ym3,
    })


def _write_gl_and_pv1(
    db: Session,
    ctx: Dict[str, Any],
    p_no: int,
    gl_lines: List[APM210GlLine],
    nar_default: str,
) -> None:
    """Exact AS/400 WRTGT1 + UPDGT1 + UPDGMM + R012 (BIKPV1) + WRUSPP (BIKSPP)."""
    now = datetime.now()
    udt = (now.year % 100) * 10000 + now.month * 100 + now.day
    tim = int(now.strftime("%H%M%S"))

    for seq, g in enumerate(gl_lines, 1):
        agp, asg, atp, arn = _split_account_code(g.account_code)
        dcr = "D" if float(g.debit_amount or 0) > 0 else "C"
        amt = float(g.debit_amount or 0) if dcr == "D" else float(g.credit_amount or 0)
        nar = (g.narrative or nar_default)[:60]
        pfx = (g.prefix_code or f"{ctx['brn']}{ctx['dep']}")[:6]
        chq = (g.cheque_no or "")[:12]
        lnk = (g.link_flag or "N")[:1]
        rcd_ref = ctx["gl_dcd"]
        rno_ref = str(p_no)
        rdt_ref = ctx["pay_dt"]

        if lnk in ("1", "2") and g.vat_link and g.vat_link.tax_invoice_no.strip():
            vl = g.vat_link
            rcd_map_p = {"1": "602", "2": "231", "3": "251", "4": "601", "5": "601"}
            rcd_map_s = {"1": "112", "2": "131", "3": "151", "4": "111", "5": "111"}
            raw_rt = (vl.record_type or "1").strip()
            rcd_pv = (vl.doc_type_code or "").strip() or (
                (rcd_map_p.get(raw_rt, raw_rt) if len(raw_rt) <= 1 else raw_rt)
                if lnk == "1"
                else (rcd_map_s.get(raw_rt, raw_rt) if len(raw_rt) <= 1 else raw_rt)
            )
            rcd_ref = rcd_pv
            rno_ref = vl.tax_invoice_no.strip()[:15]
            rdt_ref = _parse_dmy_to_yymmdd(vl.tax_invoice_date) or ctx["pay_dt"]
            tax_yar = (rdt_ref // 10000) % 100
            vat_amt = float(vl.vat_amount or 0)
            bht_amt = float(vl.amount_bht or 0)
            cur_amt = float(vl.currency_amount or bht_amt)
            sign = -1.0 if rcd_pv in ("151", "251") else 1.0
            v_agp, v_asg, v_atp, v_arn = _split_account_code(vl.account_code or g.account_code)
            pv_vno = (vl.vendor_code or ctx["vno"])[:5]
            pv_brn = (vl.branch_code or ctx["brn"])[:2]
            pv_dep = (vl.department or ctx["dep"])[:2]
            pv_sts = (vl.action_type or "A").strip()[:1] or "A"
            vpc_val = float(vl.vat_percent if vl.vat_percent is not None else (7.0 if (vl.vat_flag or "Y") == "Y" else 0.0))

            db.execute(text("""
                INSERT INTO iszdta."BIKPV1" (
                    "STSPV1", "YARPV1", "CMPPV1", "BRNPV1", "DEPPV1", "RCDPV1", "RNOPV1", "RSQPV1",
                    "RDVPV1", "SERPV1", "VNOPV1", "AGPPV1", "ASGPV1", "ATPPV1", "ARNPV1",
                    "TNMPV1", "ORTPV1", "SDTPV1", "TTPPV1", "RDCPV1", "RDNPV1", "RSEPV1", "RDTPV1",
                    "SHPPV1", "CYTPV1", "CYRPV1", "AC1PV1", "AT1PV1", "VATPV1", "VTEPV1", "VPCPV1", "VAMPV1",
                    "VUPPV1", "PRTPV1"
                ) VALUES (
                    :sts, :yar, :cmp, :brn, :dep, :rcd_pv, :rno, 1,
                    :rdv, :ser, :vno, :agp, :asg, :atp, :arn,
                    :tnm, 'T', :rdv, 'C', :rdc, :rdn, :rse, :rdt,
                    :cmp, :cyt, :cyr, :ac1, :at1, :vat_f, :vte, :vpc, :vam,
                    'N', 'N'
                )
            """), {
                "sts": pv_sts, "yar": tax_yar, "cmp": ctx["cmp"][:2], "brn": pv_brn, "dep": pv_dep,
                "rcd_pv": rcd_pv[:3], "rno": rno_ref[:15], "rdv": rdt_ref, "ser": (vl.serial_no or "")[:20],
                "vno": pv_vno, "agp": v_agp[:1], "asg": v_asg[:1], "atp": v_atp[:2], "arn": v_arn[:3],
                "tnm": (g.account_name or "")[:40], "rdc": ctx["gl_dcd"][:3], "rdn": p_no,
                "rse": seq, "rdt": ctx["pay_dt"], "cyt": (vl.currency_code or "BHT")[:3],
                "cyr": float(vl.currency_rate or 1.0), "ac1": sign * cur_amt, "at1": sign * bht_amt,
                "vat_f": (vl.vat_flag or "Y")[:1], "vte": (vl.vat_type or "1")[:1],
                "vpc": vpc_val, "vam": sign * vat_amt,
            })

            if lnk == "1" and pv_sts == "A" and raw_rt not in ("1", "2", "3", "602", "231", "251"):
                tot_inv = bht_amt + vat_amt
                crt = int(ctx["vnd"]["crt"] or 0)
                due_dt = _add_days_yymmdd(rdt_ref, crt)
                db.execute(text("""
                    DELETE FROM iszdta."BIKYM1"
                    WHERE "YARYM1" = :yar AND TRIM("CMPYM1") = :cmp AND TRIM("BRNYM1") = :brn
                      AND TRIM("VNOYM1") = :vno AND TRIM("DCDYM1") = '602'
                      AND TRIM("DNOYM1") = :dno AND "SEQYM1" = 0
                """), {"yar": tax_yar, "cmp": ctx["cmp"], "brn": pv_brn, "vno": pv_vno, "dno": rno_ref})
                db.execute(text("""
                    INSERT INTO iszdta."BIKYM1" (
                        "STSYM1", "YARYM1", "VNOYM1", "CMPYM1", "BRNYM1", "IDTYM1", "DCDYM1", "DNOYM1", "SEQYM1",
                        "DEPYM1", "PRTYM1", "PRCYM1", "ATPYM1", "CYTYM1", "CYRYM1",
                        "ACYYM1", "BCYYM1", "AVCYM1", "AMTYM1", "BALYM1", "AVBYM1",
                        "CRTYM1", "DDTYM1", "FLGYM1", "ABBYM1"
                    ) VALUES (
                        'A', :yar, :vno, :cmp, :brn, :idt, '602', :dno, 0,
                        :dep, 'Y', 'U', 'D', :cyt, :cyr,
                        :tot, :tot, :tot, :tot, :tot, :tot,
                        :crt, :ddt, 'N', 'INV'
                    )
                """), {
                    "yar": tax_yar, "vno": pv_vno, "cmp": ctx["cmp"], "brn": pv_brn,
                    "idt": rdt_ref, "dno": rno_ref, "dep": pv_dep,
                    "cyt": (vl.currency_code or "BHT")[:3], "cyr": float(vl.currency_rate or 1.0),
                    "tot": tot_inv, "crt": crt, "ddt": due_dt,
                })

        for tbl_suffix, tbl_name in [("GT1", "GSKGT1"), ("GMM", "GSKGMM")]:
            db.execute(text(f"""
                INSERT INTO iszdta."{tbl_name}" (
                    "STS{tbl_suffix}", "YAR{tbl_suffix}", "CMP{tbl_suffix}", "BRN{tbl_suffix}", "PRD{tbl_suffix}",
                    "DCD{tbl_suffix}", "DNO{tbl_suffix}", "SEQ{tbl_suffix}", "DDT{tbl_suffix}", "NAR{tbl_suffix}",
                    "RVC{tbl_suffix}", "RCD{tbl_suffix}", "RNO{tbl_suffix}", "RSQ{tbl_suffix}", "RDT{tbl_suffix}",
                    "PFX{tbl_suffix}", "AGP{tbl_suffix}", "ASG{tbl_suffix}", "ATP{tbl_suffix}", "ARN{tbl_suffix}",
                    "DCR{tbl_suffix}", "AMT{tbl_suffix}", "CHQ{tbl_suffix}", "LNK{tbl_suffix}",
                    "USR{tbl_suffix}", "UDT{tbl_suffix}", "TIM{tbl_suffix}"
                ) VALUES (
                    'A', :yar, :cmp, :brn, :prd,
                    :dcd, :dno, :seq, :ddt, :nar,
                    :rvc, :rcd, :rno, 1, :rdt,
                    :pfx, :agp, :asg, :atp, :arn,
                    :dcr, :amt, :chq, :lnk,
                    'WEBUSER', :udt, :tim
                )
            """), {
                "yar": ctx["yar"], "cmp": ctx["cmp"], "brn": ctx["brn"], "prd": ctx["prd"],
                "dcd": ctx["gl_dcd"], "dno": p_no, "seq": seq, "ddt": ctx["pay_dt"], "nar": nar,
                "rvc": ctx["vno"], "rcd": rcd_ref, "rno": rno_ref, "rdt": rdt_ref,
                "pfx": pfx, "agp": agp, "asg": asg, "atp": atp, "arn": arn,
                "dcr": dcr, "amt": amt, "chq": chq, "lnk": lnk,
                "udt": udt, "tim": tim,
            })

    # WRUSPP: queue in BIKSPP
    db.execute(text("""
        DELETE FROM iszdta."BIKSPP"
        WHERE TRIM("CMPPP") IS NOT DISTINCT FROM NULL AND FALSE
    """)) if False else None
    db.execute(text("""
        DELETE FROM iszdta."BIKSPP"
        WHERE TRIM("USRSPP") = 'WEBUSER' AND TRIM("CMPSPP") = :cmp AND TRIM("BRNSPP") = :brn
          AND TRIM("DCDSPP") = :dcd AND "ORDSPP" = :ord
    """), {"cmp": ctx["cmp"], "brn": ctx["brn"], "dcd": ctx["gl_dcd"], "ord": p_no})
    db.execute(text("""
        INSERT INTO iszdta."BIKSPP" ("CMPSPP", "BRNSPP", "DCDSPP", "ORDSPP", "DTESPP", "TIMSPP", "USRSPP", "STSSPP")
        VALUES (:cmp, :brn, :dcd, :ord, :dte, :tim, 'WEBUSER', 'N')
    """), {"cmp": ctx["cmp"], "brn": ctx["brn"], "dcd": ctx["gl_dcd"], "ord": p_no, "dte": udt, "tim": tim})


def create_or_update_apm210_cash_payment(db: Session, req: APM210CashPaymentPayload) -> Dict[str, Any]:
    ctx = _validate_and_prepare_header(db, req)
    p_no = int(req.payment_no or 0)

    # If editing existing voucher, reverse old voucher first (RTNOLD)
    if req.is_edit and p_no > 0:
        _reverse_apm210_voucher(db, ctx["yar"], ctx["cmp"], ctx["brn"], p_no, ctx["pv_type"])
    elif p_no <= 0:
        p_no = _get_next_biknb1(db, ctx["cmp"], ctx["brn"], ctx["gl_dcd"], ctx["pay_dt"], commit_increment=True)

    nar_clean = (req.narrative or f"จ่ายเงินสดให้แก่ {ctx['vnd']['tnm'] or ctx['vno']}").strip()[:60]
    rvc_clean = (req.cash_receipt_no or "").strip()[:15]
    cq_clean = (req.cheque_no or "").strip()[:8]
    pin_clean = (req.payin_type or "").strip()[:1]

    # Determine first invoice reference for header ADDRT1
    inv_list = req.invoices or []
    first_inv = inv_list[0] if inv_list else APM210InvoiceItem(
        doc_year=ctx["yar"], doc_code="", invoice_no="", seq_no=0,
        department=ctx["dep"], pay_amount=float(req.amount), is_advance=True,
    )
    ptp_hdr = "P" if ctx["pv_type"] == "C" else "C"

    # 1. ADDRT1: Header summary record (176/177, SEQRT1=1)
    _insert_rt1_line(
        db, ctx, p_no, ctx["hdr_dcd"], 1, float(req.amount), float(req.amount),
        ptp_hdr, first_inv.department or ctx["dep"], first_inv.doc_code,
        first_inv.invoice_no, first_inv.seq_no, ctx["pay_dt"], first_inv.doc_year or ctx["yar"],
        first_inv.currency_rate or 1.0, first_inv.currency_code or "BHT",
        rvc_clean, nar_clean, cq_clean, pin_clean,
    )

    # 2. UPDRT1 + UPDYM1 + UPDYM2 + UPDYM3 for each invoice or advance payment
    seq_rt1 = 0
    tot_inv_pay = 0.0
    tot_disc = 0.0
    tot_wht = 0.0
    for inv in (inv_list if inv_list else [first_inv]):
        pay_amt = round(float(inv.pay_amount or 0), 2)
        if pay_amt <= 0 and len(inv_list) > 0:
            continue
        if pay_amt <= 0:
            pay_amt = round(float(req.amount), 2)
        is_adv = inv.is_advance or not (inv.invoice_no or "").strip()
        disc_amt = 0.0 if is_adv else round(float(inv.discount_amount or 0), 2)
        wht1_amt = 0.0 if is_adv else round(float(inv.wht1_amount or 0), 2)
        wht2_amt = 0.0 if is_adv else round(float(inv.wht2_amount or 0), 2)
        net_cash_amt = round(pay_amt - disc_amt - wht1_amt - wht2_amt, 2)
        if net_cash_amt < -0.01:
            raise HTTPException(
                status_code=400,
                detail=f"ใบกำกับ {inv.invoice_no}: ยอดส่วนลดและภาษีหัก ณ ที่จ่ายเกินยอดตัดจ่าย",
            )
        net_cash_amt = max(0.0, net_cash_amt)
        tot_inv_pay += pay_amt
        tot_disc += disc_amt
        tot_wht += wht1_amt + wht2_amt
        dep_i = (inv.department or ctx["dep"]).strip()[:2]
        rate = float(inv.currency_rate or 1.0)
        acy = round(pay_amt * rate, 2)
        inv_dt_num = ctx["pay_dt"]

        if not is_adv:
            ym1 = db.execute(text("""
                SELECT "IDTYM1", "AMTYM1", "BALYM1", "AVBYM1", "CYRYM1", "CYTYM1"
                FROM iszdta."BIKYM1"
                WHERE "YARYM1" = :yar AND TRIM("CMPYM1") = :cmp AND TRIM("BRNYM1") = :brn
                  AND TRIM("VNOYM1") = :vno AND TRIM("DCDYM1") = :dcd
                  AND TRIM("DNOYM1") = :dno AND "SEQYM1" = :seq
                LIMIT 1
            """), {
                "yar": inv.doc_year, "cmp": ctx["cmp"], "brn": ctx["brn"], "vno": ctx["vno"],
                "dcd": (inv.doc_code or "602").strip(), "dno": inv.invoice_no.strip(), "seq": inv.seq_no,
            }).mappings().fetchone()
            if ym1:
                bal_now = float(ym1["BALYM1"] or 0)
                avb_now = float(ym1["AVBYM1"] or 0)
                amt_now = float(ym1["AMTYM1"] or 0)
                approved_amt = float(db.execute(text("""
                    SELECT COALESCE(SUM("AMTRT3"), 0)
                    FROM iszdta."BIKRT3"
                    WHERE "DCDRT3" = '171'
                      AND COALESCE(TRIM("STSRT3"), 'A') = 'A'
                      AND TRIM("CMPRT3") = :cmp
                      AND TRIM("VNORT3") = :vno
                      AND TRIM("RDNRT3") = :dno
                """), {"cmp": ctx["cmp"], "vno": ctx["vno"], "dno": inv.invoice_no.strip()}).scalar() or 0)
                if bal_now > 0:
                    avail_cash = max(0.0, round(min(bal_now, avb_now, amt_now - approved_amt), 2))
                    if pay_amt > avail_cash + 0.01:
                        raise HTTPException(
                            status_code=400,
                            detail=f"ใบกำกับ {inv.invoice_no}: ถูกอนุมัติจ่ายหรือตัดจ่ายแล้ว (ยอดคงเหลือที่จ่ายสดได้ {avail_cash:,.2f} บาท)",
                        )
                inv_dt_num = int(ym1["IDTYM1"] or ctx["pay_dt"])
                rate = float(ym1["CYRYM1"] or rate or 1.0)
                acy = round(pay_amt * rate, 2)
                new_bal = max(0.0, round(float(ym1["BALYM1"] or 0) - pay_amt, 2))
                db.execute(text("""
                    UPDATE iszdta."BIKYM1"
                    SET "BALYM1" = :bal,
                        "AVBYM1" = GREATEST(0, COALESCE("AVBYM1", 0) - :pay),
                        "BCYYM1" = GREATEST(0, COALESCE("BCYYM1", 0) - :acy),
                        "PRCYM1" = CASE WHEN :bal <= 0 THEN 'P' ELSE 'U' END,
                        "AP1YM1" = CASE WHEN :bal <= 0 THEN 'Y' ELSE "AP1YM1" END,
                        "AP2YM1" = CASE WHEN :bal <= 0 THEN 'Y' ELSE "AP2YM1" END
                    WHERE "YARYM1" = :yar AND TRIM("CMPYM1") = :cmp AND TRIM("BRNYM1") = :brn
                      AND TRIM("VNOYM1") = :vno AND TRIM("DCDYM1") = :dcd
                      AND TRIM("DNOYM1") = :dno AND "SEQYM1" = :seq
                """), {
                    "bal": new_bal, "pay": pay_amt, "acy": acy,
                    "yar": inv.doc_year, "cmp": ctx["cmp"], "brn": ctx["brn"], "vno": ctx["vno"],
                    "dcd": (inv.doc_code or "602").strip(), "dno": inv.invoice_no.strip(), "seq": inv.seq_no,
                })
        else:
            # Advance payment in BIKYM1 (170/171)
            db.execute(text("""
                INSERT INTO iszdta."BIKYM1" (
                    "STSYM1", "YARYM1", "VNOYM1", "CMPYM1", "BRNYM1", "IDTYM1", "DCDYM1", "DNOYM1", "SEQYM1",
                    "DEPYM1", "PRTYM1", "PRCYM1", "CQPYM1", "CQSYM1", "ATPYM1", "CYTYM1", "CYRYM1",
                    "ACYYM1", "BCYYM1", "AVCYM1", "AMTYM1", "BALYM1", "AVBYM1"
                ) VALUES (
                    'A', :yar, :vno, :cmp, :brn, :idt, :dcd, :dno, :seq,
                    :dep, '', 'U', 'P', 'P', 'C', :cyt, :cyr,
                    :acy, :acy, :acy, :amt, :amt, :amt
                )
            """), {
                "yar": ctx["yar"], "vno": ctx["vno"], "cmp": ctx["cmp"], "brn": ctx["brn"],
                "idt": ctx["pay_dt"], "dcd": ctx["det_dcd"], "dno": str(p_no), "seq": seq_rt1 + 1,
                "dep": dep_i, "cyt": inv.currency_code or "BHT", "cyr": rate, "acy": acy, "amt": pay_amt,
            })

        net_acy = round(net_cash_amt * rate, 2)
        seq_rt1 += 1
        _insert_rt1_line(
            db, ctx, p_no, ctx["det_dcd"], seq_rt1, net_cash_amt, net_acy,
            "A" if is_adv else ptp_hdr, dep_i,
            "" if is_adv else (inv.doc_code or "602"), "" if is_adv else inv.invoice_no,
            0 if is_adv else inv.seq_no, 0 if is_adv else inv_dt_num,
            inv.doc_year or ctx["yar"], rate, inv.currency_code or "BHT",
            rvc_clean, nar_clean, cq_clean, pin_clean,
        )
        _insert_ym2_line(
            db, ctx, p_no, ctx["det_dcd"], seq_rt1, net_cash_amt, net_acy, "C", dep_i,
            "" if is_adv else (inv.doc_code or "602"), "" if is_adv else inv.invoice_no,
            0 if is_adv else inv.seq_no, 0 if is_adv else inv_dt_num,
            inv.doc_year or ctx["yar"], cq_clean, pin_clean,
        )

        for extra_amt, extra_dcd, rgs_no in [
            (disc_amt, ctx["dsc_dcd"], 1),
            (wht1_amt, ctx["wh1_dcd"], 1),
            (wht2_amt, ctx["wh2_dcd"], 2),
        ]:
            if extra_amt > 0:
                seq_rt1 += 1
                _insert_rt1_line(
                    db, ctx, p_no, extra_dcd, seq_rt1, extra_amt, round(extra_amt * rate, 2),
                    ptp_hdr, dep_i, inv.doc_code or "602", inv.invoice_no, inv.seq_no,
                    inv_dt_num, inv.doc_year or ctx["yar"], rate, inv.currency_code or "BHT",
                    rvc_clean, nar_clean, cq_clean, pin_clean, rgs_seq=rgs_no,
                )
                _insert_ym2_line(
                    db, ctx, p_no, extra_dcd, seq_rt1, extra_amt, round(extra_amt * rate, 2),
                    "C", dep_i, inv.doc_code or "602", inv.invoice_no, inv.seq_no,
                    inv_dt_num, inv.doc_year or ctx["yar"], cq_clean, pin_clean,
                )

        _update_ym3_summary(
            db, ctx, dep_i, net_cash_amt, 0.0,
            round(disc_amt + wht1_amt + wht2_amt, 2), is_adv,
        )

    # Cheque 175 in BIKYM1 if payment_type in ('2', '3')
    if ctx["ptp"] in ("2", "3"):
        db.execute(text("""
            INSERT INTO iszdta."BIKYM1" (
                "STSYM1", "YARYM1", "VNOYM1", "CMPYM1", "BRNYM1", "IDTYM1", "DCDYM1", "DNOYM1", "SEQYM1",
                "DEPYM1", "PRTYM1", "PRCYM1", "CQPYM1", "CQSYM1", "ATPYM1", "CYTYM1", "CYRYM1",
                "ACYYM1", "BCYYM1", "AVCYM1", "AMTYM1", "BALYM1", "AVBYM1",
                "CQDYM1", "PINYM1", "BNKYM1", "NTEYM1", "NTPYM1"
            ) VALUES (
                'A', :yar, :vno, :cmp, :brn, :idt, '175', :dno, 1,
                :dep, 'Y', 'U', 'P', 'E', 'C', 'BHT', 1.0,
                :amt, :amt, :amt, :amt, :amt, :amt,
                :cqd, :pin, :bnk, :nte, :ntp
            )
        """), {
            "yar": ctx["yar"], "vno": ctx["vno"], "cmp": ctx["cmp"], "brn": ctx["brn"],
            "idt": ctx["pay_dt"], "dno": str(p_no), "dep": ctx["dep"], "amt": float(req.amount),
            "cqd": ctx["cq_dt"], "pin": pin_clean, "bnk": ctx["bk"], "nte": cq_clean, "ntp": ctx["ptp"],
        })

    # 3. GL Entries (GSKGT1 + GSKGMM)
    gl_lines = [g for g in (req.gl_entries or []) if (g.status or "A").upper() == "A"]
    if not gl_lines:
        auto_dicts = preview_apm210_auto_gl(
            db, ctx["cmp"], ctx["brn"], ctx["dep"], ctx["vno"], ctx["bk"],
            cq_clean, tot_inv_pay or float(req.amount), float(req.amount),
            nar_clean, wht_amount=tot_wht, discount_amount=tot_disc,
        )
        gl_lines = [
            APM210GlLine(
                seq_no=g["seq_no"], prefix_code=g["prefix_code"],
                account_code=g["account_code"], account_name=g["account_name"],
                cheque_no=g["cheque_no"], debit_amount=g["debit_amount"],
                credit_amount=g["credit_amount"], narrative=g["narrative"],
            )
            for g in auto_dicts
        ]
    _write_gl_and_pv1(db, ctx, p_no, gl_lines, nar_clean)

    db.commit()
    return {
        "status": "success",
        "payment_no": p_no,
        "message": f"บันทึกใบจ่ายเงินสดเลขที่ {p_no:06d} เรียบร้อยแล้ว",
    }


def cancel_apm210_cash_payment(
    db: Session,
    payment_no: int,
    company_code: Optional[str] = None,
    branch_code: Optional[str] = None,
    fiscal_year: Optional[int] = None,
) -> Dict[str, Any]:
    detail = get_apm210_cash_payment_detail(db, payment_no, company_code, branch_code, fiscal_year)
    hdr = detail["header"]
    if hdr["status"] == "I":
        raise HTTPException(status_code=400, detail=f"ใบจ่ายเงินสดเลขที่ {payment_no:06d} ถูกยกเลิกไปแล้ว")

    _reverse_apm210_voucher(
        db, hdr["fiscal_year"], hdr["company_code"], hdr["branch_code"], payment_no, hdr["pv_type"],
    )
    db.commit()
    return {"status": "success", "payment_no": payment_no, "message": f"ยกเลิกใบจ่ายเงินสดเลขที่ {payment_no:06d} และคืนยอดเรียบร้อยแล้ว"}


# ==============================================================================
# FastAPI Router for APM210C
# ==============================================================================
from fastapi import APIRouter, Depends, Query
from app.database import get_db

apm210_router = APIRouter()


@apm210_router.get("/apm210c/next-voucher-no")
def api_apm210_next_voucher_no(
    company: str = Query("99"),
    branch: str = Query("00"),
    pv_type: str = Query("S"),
    doc_date: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return get_apm210_next_voucher_no(db, company=company, branch=branch, pv_type=pv_type, doc_date=doc_date)


@apm210_router.get("/apm210c/preview-gl")
def api_apm210_preview_gl(
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    department: str = Query("00"),
    vendor_code: str = Query(""),
    bank_code: str = Query("000"),
    cheque_no: str = Query(""),
    invoice_total: float = Query(0.0),
    payment_amount: float = Query(0.0),
    wht_amount: float = Query(0.0),
    discount_amount: float = Query(0.0),
    narrative: str = Query(""),
    db: Session = Depends(get_db),
):
    return {
        "gl_entries": preview_apm210_auto_gl(
            db, company_code, branch_code, department, vendor_code,
            bank_code, cheque_no, invoice_total, payment_amount, narrative,
            wht_amount=wht_amount, discount_amount=discount_amount,
        )
    }


@apm210_router.get("/apm210c/cash-payments")
def api_apm210_cash_payments(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=1000),
    search: Optional[str] = None,
    company: Optional[str] = None,
    branch: Optional[str] = None,
    dept: Optional[str] = None,
    status: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    vendor: Optional[str] = None,
    db: Session = Depends(get_db),
):
    return get_apm210_cash_payments(
        db, page=page, page_size=page_size, search=search,
        company=company, branch=branch, dept=dept, status=status,
        date_from=date_from, date_to=date_to, vendor=vendor,
    )


@apm210_router.get("/apm210c/cash-payments/{payment_no}")
def api_apm210_cash_payment_detail(
    payment_no: int,
    company_code: Optional[str] = None,
    branch_code: Optional[str] = None,
    fiscal_year: Optional[int] = None,
    db: Session = Depends(get_db),
):
    from app.api.disbursement.apm210_helpers import enrich_apm210_detail_with_pv1_and_credit
    detail = get_apm210_cash_payment_detail(
        db, payment_no=payment_no, company_code=company_code,
        branch_code=branch_code, fiscal_year=fiscal_year,
    )
    return enrich_apm210_detail_with_pv1_and_credit(db, detail)


@apm210_router.post("/apm210c/cash-payments")
def api_apm210_create_or_update(req: APM210CashPaymentPayload, db: Session = Depends(get_db)):
    return create_or_update_apm210_cash_payment(db, req)


@apm210_router.delete("/apm210c/cash-payments/{payment_no}")
def api_apm210_cancel(
    payment_no: int,
    company_code: Optional[str] = None,
    branch_code: Optional[str] = None,
    fiscal_year: Optional[int] = None,
    db: Session = Depends(get_db),
):
    return cancel_apm210_cash_payment(
        db, payment_no=payment_no, company_code=company_code,
        branch_code=branch_code, fiscal_year=fiscal_year,
    )
