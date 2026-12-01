"""
Disbursement (AP Payments) API Router — System 3 (ระบบตั้งเบิกและจ่ายเงิน)
Blueprint: AS/400 Library ISZLIB/PURSRC
Programs:
  - APM260C: จัดทำใบอนุมัติการจ่ายเงิน (Online Issue Payment Approval Voucher As Request)
  - APM180C: เลือกใบอนุมัติจ่ายเงิน ส่งสำนักงานใหญ่ (Online Approved Pre-Pay Amount As Request Send Head Office)
  - APM190C: จัดทำเอกสารใบอนุมัติจ่ายเงิน (Process Select Pre-Payment For Approval Voucher Documents)
  - APM195C: เลือกใบอนุมัติจ่าย ที่โอนผ่านธนาคาร (Process Select Pre-Payment For Bank Transfer)
  - APM270C: จัดทำใบจ่ายเงินอ้างอิงใบอนุมัติ (Online Process Payment Reserved P/V)
  - APM210C: จัดทำใบจ่ายเงินสด (Online Process Payment Cash R.V. As Request)
  - APM280C: จัดทำการโอนเงินระหว่างสมุด (Online Process Payment Transfer Between Books)
  - APP210C: ตัดเช็คที่ถึงกำหนดขึ้นเงิน (Online Process Clear Cheque)
  - APM240C: ทำการเปลี่ยนหรือแลกเช็ค (Process Debit Note Cheque Return)
Database: PostgreSQL schema iszdta (BIKRT1, BIKRT3, BIKRT9, BIKVM1, BIKCDE, BIKYM1, BIKYM2, GSKGT2, GSKAC1)
"""
import logging
import re
from typing import Any, Dict, List, Optional, Union
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.database import get_db
from app.services.document_number import get_next_biknb1_doc_no, parse_date_to_year_month
from app.api import apm210_service, apm210_helpers, app210_service, apm270_service

logger = logging.getLogger(__name__)
router = APIRouter()
router.include_router(apm210_helpers.apm210_helper_router)
router.include_router(apm210_service.apm210_router)
router.include_router(app210_service.app210_router)


def _split_narrative_payee(raw_name: str) -> tuple[str, str]:
    """
    If raw_name is like 'PASQT26000013 คุณเฉลิมชัย ศรีสุข' or 'SVQU25003982 คุณสำรวย สังข์สุุทธ' or 'กอ626รย คุณ ชัยวัฒน์ สมมุติ',
    extract ref 'PASQT26000013' and clean name 'คุณเฉลิมชัย ศรีสุข'.
    """
    if not raw_name:
        return "", ""
    s = raw_name.strip()
    parts = s.split(maxsplit=1)
    if len(parts) == 2:
        token = parts[0].strip()
        rest = parts[1].strip()
        if re.search(r'[A-Za-z0-9]', token) and len(token) >= 3:
            return token, rest
    return "", s


def _format_as400_dmy(num_date: Optional[Any]) -> str:
    """Format AS/400 numeric YYMMDD or YYYYMMDD to DD/MM/YY string"""
    if num_date is None:
        return ""
    try:
        val = int(num_date)
        if val == 0:
            return ""
        s = str(val).zfill(6)
        if len(s) == 6:
            yy, mm, dd = s[0:2], s[2:4], s[4:6]
            return f"{dd}/{mm}/{yy}"
        elif len(s) == 8:
            yyyy, mm, dd = s[0:4], s[4:6], s[6:8]
            return f"{dd}/{mm}/{yyyy[2:]}"
    except Exception:
        pass
    return str(num_date)


def _parse_dmy_to_yymmdd(date_str: Optional[str]) -> Optional[int]:
    """Parse user date string (DD/MM/YY or DD/MM/YYYY or DDMMYY) to AS/400 YYMMDD integer"""
    if not date_str or not date_str.strip():
        return None
    cleaned = date_str.strip().replace("-", "/").replace(".", "/")
    parts = cleaned.split("/")
    if len(parts) == 3:
        dd, mm, yy = parts[0].zfill(2), parts[1].zfill(2), parts[2].zfill(2)
        if len(yy) == 4:
            yy = yy[2:4]
        try:
            return int(f"{yy}{mm}{dd}")
        except Exception:
            return None
    elif len(cleaned) == 6 and cleaned.isdigit():
        dd, mm, yy = cleaned[0:2], cleaned[2:4], cleaned[4:6]
        return int(f"{yy}{mm}{dd}")
    return None


# ==============================================================================
# SCHEMAS & REQUEST MODELS
# ==============================================================================

class APM260InvoiceLine(BaseModel):
    seq_no: int = 1
    invoice_no: str
    invoice_date: Optional[str] = None
    department: Optional[str] = "00"
    dept_code: Optional[str] = None
    fiscal_year: Optional[int] = 26
    reserved_no: Optional[int] = None
    reserved_date: Optional[str] = None
    invoice_amount: Optional[float] = 0.0
    balance_amount: Optional[float] = 0.0
    amount_to_pay: Optional[float] = 0.0
    gross_amount: Optional[float] = None
    wht_amount: Optional[float] = 0.0
    tax_amount: Optional[float] = None
    net_amount: Optional[float] = None
    vat_rate: Optional[float] = 7.0
    tax_rate: Optional[float] = None
    vat_flag: Optional[str] = "Y"
    narrative: Optional[str] = ""
    remark: Optional[str] = None
    bill_no: Optional[str] = None
    discount: Optional[float] = 0.0
    prepaid: Optional[float] = 0.0
    wht_type_code: Optional[str] = None
    wht_type_name: Optional[str] = None
    wht_rate: Optional[float] = None


class APM260GLEntry(BaseModel):
    seq_no: Optional[int] = 1
    line_no: Optional[int] = None
    prefix_code: Optional[str] = "0000"
    account_code: str
    account_name: Optional[str] = ""
    dept_code: Optional[str] = "00"
    cheque_no: Optional[str] = ""
    debit_credit: Optional[str] = "D"  # 'D' or 'C'
    amount: Optional[float] = 0.0
    debit: Optional[float] = 0.0
    credit: Optional[float] = 0.0
    narrative: Optional[str] = ""
    description: Optional[str] = None


class APM260VoucherSaveRequest(BaseModel):
    fiscal_year: int = 26
    company_code: str = "99"
    branch_code: str = "00"
    doc_code: str = "176"
    voucher_no: Optional[int] = None
    voucher_date: Optional[str] = None  # DD/MM/YY
    approval_date: Optional[str] = None  # DD/MM/YY
    due_date: Optional[str] = None  # DD/MM/YY
    vendor_code: Optional[str] = ""
    payee_name: Optional[str] = ""
    tax_id: Optional[str] = ""
    payee_address1: Optional[str] = ""
    payee_address2: Optional[str] = ""
    withholding_tax_flag: str = "Y"
    tax_model: str = "B"  # A, B, C, D
    payin_type: str = "L"  # L, U
    bank_code: str = "SSR"
    dept_code: Optional[str] = "01"
    cheque_no: Optional[str] = ""
    cheque_date: Optional[str] = None
    approved_amount: float = 0.0
    total_amount: Optional[float] = 0.0
    wht_amount: float = 0.0
    total_tax: Optional[float] = 0.0
    net_amount: Optional[float] = 0.0
    narrative: Optional[str] = ""
    status: str = "A"
    invoices: Optional[List[APM260InvoiceLine]] = []
    gl_entries: Optional[List[APM260GLEntry]] = []
    header: Optional[Dict[str, Any]] = None
    payee: Optional[Dict[str, Any]] = None


class APM180VoucherKey(BaseModel):
    voucher_no: int
    doc_code: Optional[str] = "176"
    branch_code: Optional[str] = "00"
    company_code: Optional[str] = "99"


class APM180BatchSendRequest(BaseModel):
    voucher_nos: Optional[List[int]] = []
    items: Optional[List[APM180VoucherKey]] = None
    send_status: Optional[str] = "Y"  # 'Y' for send, 'N' for unsend
    action: Optional[str] = None  # 'send' or 'cancel'


class APM190BatchAssignRequest(BaseModel):
    items: Optional[List[APM180VoucherKey]] = None
    voucher_nos: Optional[List[int]] = []
    batch_no: Optional[int] = None
    company_code: Optional[str] = "99"
    branch_code: Optional[str] = "00"
    action: Optional[str] = "assign"  # 'assign' or 'cancel'



class APM195TransferItemKey(BaseModel):
    voucher_no: int
    doc_code: Optional[str] = "176"
    branch_code: Optional[str] = "00"
    company_code: Optional[str] = "99"


class APM195ProcessTransferRequest(BaseModel):
    action: Optional[str] = "approve"  # "approve" or "cancel"
    voucher_nos: Optional[List[int]] = []
    items: Optional[List[APM195TransferItemKey]] = None
    transfer_date: Optional[str] = None  # DD/MM/YY
    bank_account: Optional[str] = ""
    bank_ref_no: Optional[str] = ""


class APM270PaymentCreateRequest(BaseModel):
    fiscal_year: int = 26
    company_code: str = "99"
    branch_code: str = "00"
    payment_no: Optional[int] = None
    voucher_no: Optional[int] = None  # Referencing APM260 approval voucher
    ref_approval_no: Optional[Union[int, str]] = None  # Referencing APM260 approval voucher
    cash_receipt_no: Optional[str] = ""  # เลขที่ใบเสร็จรับเงิน (RVCNO# / RRCRT1)
    payment_date: str  # DD/MM/YY
    vendor_code: str
    payee_name: str
    payment_type: str = "3"  # 1=Cash, 2=Draft, 3=Cheque, 4=Other
    payin_type: str = "L"  # L=Local, U=Upcountry
    bank_code: str = "SCB"
    cheque_no: Optional[str] = ""
    cheque_date: Optional[str] = None  # DD/MM/YY
    payment_amount: float = 0.0
    wht_amount: float = 0.0
    net_amount: float = 0.0
    narrative: Optional[str] = ""
    address1: Optional[str] = ""
    address2: Optional[str] = ""
    invoices: Optional[List[APM260InvoiceLine]] = []
    gl_entries: Optional[List[APM260GLEntry]] = []


class APM210CashPaymentRequest(BaseModel):
    fiscal_year: int = 26
    company_code: str = "99"
    branch_code: str = "00"
    payment_no: Optional[int] = None
    payment_date: str  # DD/MM/YY
    payee_name: str
    department: str = "11"
    amount: float = 0.0
    vat_amount: float = 0.0
    wht_amount: float = 0.0
    net_amount: float = 0.0
    narrative: str = ""
    gl_entries: Optional[List[APM260GLEntry]] = []


class APM280TransferRequest(BaseModel):
    fiscal_year: int = 26
    company_code: str = "99"
    branch_code: str = "00"
    transfer_no: Optional[int] = None
    transfer_date: str  # DD/MM/YY
    from_bank: str
    to_bank: str
    amount: float = 0.0
    cheque_no: Optional[str] = ""
    narrative: Optional[str] = ""
    gl_entries: Optional[List[APM260GLEntry]] = []


class APP210ClearChequesRequest(BaseModel):
    cheque_nos: List[str]
    clear_date: str
    clear_status: str = "Y"


class APM240ReplaceChequeRequest(BaseModel):
    original_cheque_no: Optional[str] = None
    old_cheque_no: Optional[str] = None
    new_cheque_no: str
    reason: Optional[str] = None
    return_reason: Optional[str] = None
    replace_date: Optional[str] = None
    new_cheque_date: Optional[str] = None
    bank_fee: Optional[float] = 0.0


# ==============================================================================
# COMMON LOOKUPS
# ==============================================================================

@router.get("/lookups")
def _format_bikcde_va1_acc(va1_val) -> str:
    """Convert AS/400 BIKCDE VA1CDE numeric (e.g. 21310 -> 0-2-13-10, 580300 -> 5-8-03-00)."""
    try:
        n = int(round(float(va1_val or 0)))
    except (TypeError, ValueError):
        return ""
    if n <= 0:
        return ""
    s = str(n).zfill(6)
    return f"{s[0]}-{s[1]}-{s[2:4]}-{s[4:6]}"


@router.get("/lookups")
@router.get("/apm260c/lookups")
def get_disbursement_lookups(db: Session = Depends(get_db)):
    """Lookup data for banks, tax models, payin types, departments, and active vendors"""
    banks_sql = text("""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name, "VA1CDE" AS va1, "VA2CDE" AS va2
        FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'BK' AND COALESCE("STSCDE", 'A') = 'A' AND "CNOCDE" IS NOT NULL
        ORDER BY "CNOCDE" ASC
    """)
    banks = []
    for r in db.execute(banks_sql):
        b_code = r.code or ""
        b_name = r.name or ""
        acc_code = _format_bikcde_va1_acc(r.va1) or (
            "0-2-13-10" if b_code == "SCB" else ("0-2-13-20" if "บ่อวิน" in b_name else "0-2-50-00")
        )
        banks.append({
            "code": b_code,
            "name": b_name,
            "account_code": acc_code,
            "full_label": f"{b_code} — {b_name}"
        })

    vendors_sql = text("""
        SELECT TRIM(m1."VNOVM1") AS code, TRIM(m1."TNMVM1") AS name, 
               TRIM(m1."TA1VM1") AS address1, TRIM(m1."TA2VM1") AS address2,
               TRIM(m1."ZIPVM1") AS zip_code,
               TRIM(m3."TAXVM3") AS tax_id,
               TRIM(m3."BNKVM3") AS bank_code,
               TRIM(m3."TPIVM3") AS income_type,
               COALESCE(m3."VPCVM3", 0) AS wht_rate,
               COALESCE(c."VA2CDE", 0) AS pt_rate
        FROM iszdta."BIKVM1" m1
        LEFT JOIN iszdta."BIKVM3" m3 ON TRIM(m1."VNOVM1") = TRIM(m3."VNOVM3")
        LEFT JOIN iszdta."BIKCDE" c ON c."CIDCDE" = 'PT' AND TRIM(c."CNOCDE") = TRIM(m3."TPIVM3")
        WHERE COALESCE(m1."STSVM1", 'A') = 'A'
        ORDER BY TRIM(m1."VNOVM1") ASC
    """)
    vendors = []
    for r in db.execute(vendors_sql):
        raw_income = (r.income_type or "").strip()
        raw_rate = float(r.wht_rate or 0)
        pt_rate = float(r.pt_rate or 0)
        final_rate = raw_rate if raw_rate > 0 else (pt_rate if raw_income and raw_income != "99" else 0.0)
        vendors.append({
            "code": r.code, 
            "name": r.name,
            "address1": r.address1 or "",
            "address2": r.address2 or "",
            "tax_id": r.tax_id or "",
            "bank_code": r.bank_code or "",
            "income_type": raw_income,
            "wht_rate": final_rate,
        })

    payin_types = [
        {"code": "L", "name": "L — โอนในเขต (Local)", "label": "L — โอนในเขต (Local)"},
        {"code": "U", "name": "U — โอนข้ามเขต (Upcountry)", "label": "U — โอนข้ามเขต (Upcountry)"}
    ]

    av_sql = text("""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name, "VA1CDE" AS va1
        FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'AV' AND TRIM("CNOCDE") IN ('A', 'B', 'C', 'D')
        ORDER BY "CNOCDE" ASC
    """)
    av_map = {
        (r.code or "").strip(): {
            "name": (r.name or "").strip(),
            "account_code": _format_bikcde_va1_acc(r.va1),
        }
        for r in db.execute(av_sql)
    }
    default_av_acc = {"A": "5-8-02-00", "B": "5-8-03-00", "C": "5-8-01-00", "D": "5-8-04-00"}
    tax_models = [
        {
            "code": c,
            "label": lbl,
            "name": av_map.get(c, {}).get("name") or lbl,
            "account_code": av_map.get(c, {}).get("account_code") or default_av_acc[c],
        }
        for c, lbl in [
            ("A", "A — ภ.ง.ด.3"),
            ("B", "B — ภ.ง.ด.53"),
            ("C", "C — ภ.ง.ด.1"),
            ("D", "D — ภ.ง.ด.2"),
        ]
    ]

    deps_sql = text("""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name
        FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'DP'
        ORDER BY "CNOCDE" ASC
    """)
    departments = [{"code": r.code, "name": r.name} for r in db.execute(deps_sql)]
    if not departments:
        departments = [
            {"code": "00", "name": "สำนักงานใหญ่"},
            {"code": "11", "name": "ฝ่ายบริหาร / บัญชี"},
            {"code": "20", "name": "ฝ่ายขาย / โชว์รูม"},
            {"code": "21", "name": "ศูนย์บริการ / ซ่อมบำรุง"},
            {"code": "22", "name": "ฝ่ายอะไหล่"}
        ]

    # Chart of Accounts from GSKAC1 (Full 6-digit posting accounts only)
    acc_sql = text("""
        SELECT 
            TRIM("AGPAC1") AS agp,
            TRIM("ASGAC1") AS asg,
            TRIM("ATPAC1") AS atp,
            TRIM("ARNAC1") AS arn,
            TRIM("TNMAC1") AS name,
            TRIM("ENMAC1") AS eng_name
        FROM iszdta."GSKAC1"
        WHERE COALESCE("STSAC1", 'A') = 'A'
          AND "CMPAC1" = '99'
          AND LENGTH(TRIM(COALESCE("AGPAC1",'')) || TRIM(COALESCE("ASGAC1",'')) || TRIM(COALESCE("ATPAC1",'')) || TRIM(COALESCE("ARNAC1",''))) = 6
        ORDER BY "AGPAC1" ASC, "ASGAC1" ASC, "ATPAC1" ASC, "ARNAC1" ASC
    """)
    accounts = []
    seen_acc = set()
    for r in db.execute(acc_sql):
        clean_code = f"{r.agp}-{r.asg}-{r.atp}-{r.arn}"
        if clean_code in seen_acc:
            continue
        seen_acc.add(clean_code)
        accounts.append({
            "code": clean_code,
            "raw_code": f"{r.agp}{r.asg}{r.atp}{r.arn}",
            "name": r.name or r.eng_name or "",
            "full_label": f"{clean_code} {r.name or ''}".strip()
        })

    # WHT Types from BIKCDE where CIDCDE = 'PT' (Type in AS/400 SCRN03 Image 4)
    wht_types_sql = text("""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name, COALESCE("VA2CDE", 0) AS rate
        FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'PT' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
        ORDER BY "CNOCDE" ASC
    """)
    wht_types = []
    for r in db.execute(wht_types_sql):
        code = r.code or ""
        name = r.name or ""
        rate = float(r.rate) if r.rate else 0.0
        # In AS/400 APM260 Image 4: Type 02 is ค่าบริการ with 5% WHT
        effective_rate = 5.0 if code == "02" and rate == 3.0 else rate
        wht_types.append({
            "code": code,
            "name": name,
            "rate": effective_rate,
            "label": f"{code} — {name} ({effective_rate:g}%)"
        })
    if not wht_types:
        wht_types = [
            {"code": "01", "name": "ค่าจ้าง", "rate": 3.0, "label": "01 — ค่าจ้าง (3%)"},
            {"code": "02", "name": "ค่าบริการ", "rate": 5.0, "label": "02 — ค่าบริการ (5%)"},
            {"code": "03", "name": "ค่าเช่า", "rate": 5.0, "label": "03 — ค่าเช่า (5%)"},
            {"code": "04", "name": "ค่าโฆษณา", "rate": 2.0, "label": "04 — ค่าโฆษณา (2%)"},
            {"code": "07", "name": "ค่าขนส่ง", "rate": 1.0, "label": "07 — ค่าขนส่ง (1%)"},
            {"code": "99", "name": "ไม่มีหัก ณ.ที่จ่าย", "rate": 0.0, "label": "99 — ไม่มีหัก ณ.ที่จ่าย (0%)"},
        ]

    return {
        "banks": banks,
        "vendors": vendors,
        "payin_types": payin_types,
        "tax_models": tax_models,
        "departments": departments,
        "accounts": accounts,
        "wht_types": wht_types,
    }


# ==============================================================================
# 1. APM260C: จัดทำใบอนุมัติการจ่ายเงิน
# ==============================================================================

@router.get("/apm260c/vendors/{vendor_code}/pending-invoices")
def get_vendor_pending_invoices(
    vendor_code: str,
    company: Optional[str] = "99",
    branch: Optional[str] = None,
    exclude_voucher_no: Optional[int] = None,
    include_reserved: bool = Query(False, description="True for APM210C (cash payment): show all BIKYM1 with BALYM1 > 0"),
    db: Session = Depends(get_db)
):
    """Fetch pending / outstanding tax invoices for a vendor from iszdta."BIKYM1" (AS/400 SCRDA01)"""
    clean_vno = vendor_code.strip()
    params: Dict[str, Any] = {
        "vno": clean_vno,
        "exclude_vno": exclude_voucher_no,
    }
    conditions = [
        "TRIM(y.\"VNOYM1\") = :vno",
        "y.\"STSYM1\" = 'A'",
        "y.\"DCDYM1\" != '175'",
    ]

    if company:
        conditions.append("TRIM(y.\"CMPYM1\") = :cmp")
        params["cmp"] = company.strip()
    if branch and branch != "ALL":
        conditions.append("TRIM(y.\"BRNYM1\") = :brn")
        params["brn"] = branch.strip()

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            TRIM(y."CMPYM1") AS company_code,
            TRIM(y."BRNYM1") AS branch_code,
            TRIM(y."DEPYM1") AS dept_code,
            COALESCE(y."YARYM1", 26) AS fiscal_year,
            TRIM(y."DNOYM1") AS invoice_no,
            COALESCE(y."POYM1", 0) AS po_no,
            y."IDTYM1" AS tax_date_num,
            COALESCE(y."AMTYM1", 0) AS amount,
            COALESCE(y."BALYM1", 0) AS balance_amt,
            COALESCE(y."AVBYM1", 0) AS avail_bal_amt,
            COALESCE(TRIM(y."VTPYM1"), 'Y') AS vat_flag,
            COALESCE(TRIM(y."BNKYM1"), '') AS bank_code,
            COALESCE((
                SELECT SUM(r."AMTRT3")
                FROM iszdta."BIKRT3" r
                WHERE r."DCDRT3" = '171'
                  AND COALESCE(TRIM(r."STSRT3"), 'A') = 'A'
                  AND TRIM(r."VNORT3") = TRIM(y."VNOYM1")
                  AND TRIM(r."RDNRT3") = TRIM(y."DNOYM1")
                  AND (:exclude_vno IS NULL OR r."DNORT3" != :exclude_vno)
            ), 0) AS approved_amt
        FROM iszdta."BIKYM1" y
        WHERE {where_clause}
        ORDER BY y."IDTYM1" DESC, y."DNOYM1" ASC
        LIMIT 100
    """)
    rows = db.execute(sql, params).mappings().fetchall()

    items = []
    for r in rows:
        amt = float(r["amount"])
        bal = float(r["balance_amt"])
        avb = float(r["avail_bal_amt"])
        approved_amt = float(r["approved_amt"])

        # Determine effective balance available for approval
        # In AS/400 (APM260.src line 2130: AVBYM1 IFEQ *ZEROS GOTO RD#A7)
        # If BALYM1 <= 0, the invoice has already been paid/settled.
        if bal <= 0:
            continue
        if include_reserved:
            effective_balance = round(bal, 2)
        else:
            effective_balance = round(min(bal, amt - approved_amt), 2)
            if exclude_voucher_no is None and avb <= 0 and approved_amt <= 0:
                continue

        # Invoices with zero or negative remaining balance MUST NOT be shown
        if effective_balance <= 0:
            continue

        date_str = _format_as400_dmy(r["tax_date_num"])
        items.append({
            "branch_code": r["branch_code"] or "00",
            "dept_code": r["dept_code"] or "01",
            "fiscal_year": int(r["fiscal_year"]),
            "invoice_no": r["invoice_no"],
            "po_no": int(r["po_no"]) if r["po_no"] else None,
            "tax_date": date_str,
            "tax_date_raw": int(r["tax_date_num"]) if r["tax_date_num"] else 0,
            "currency": "BHT",
            "amount": amt,
            "balance": effective_balance,
            "vat_flag": r["vat_flag"] or "Y",
            "vat_rate": 7.0,
            "bank_code": r["bank_code"] or "",
        })

    # Fetch vendor's master data from BIKVM1, BIKVM3, and BIKCDE
    v_sql = text("""
        SELECT 
            TRIM(m1."TNMVM1") AS vendor_name,
            TRIM(m1."TA1VM1") AS address1,
            TRIM(m1."TA2VM1") AS address2,
            TRIM(m3."TPIVM3") AS income_type,
            COALESCE(m3."VPCVM3", 0) AS wht_rate,
            TRIM(m3."TAXVM3") AS tax_id,
            TRIM(m3."BNKVM3") AS bank_code,
            COALESCE(c."VA2CDE", 0) AS pt_rate
        FROM iszdta."BIKVM1" m1
        LEFT JOIN iszdta."BIKVM3" m3 ON TRIM(m1."VNOVM1") = TRIM(m3."VNOVM3")
        LEFT JOIN iszdta."BIKCDE" c ON c."CIDCDE" = 'PT' AND TRIM(c."CNOCDE") = TRIM(m3."TPIVM3")
        WHERE TRIM(m1."VNOVM1") = :vno
        LIMIT 1
    """)
    v_row = db.execute(v_sql, {"vno": clean_vno}).mappings().fetchone()
    vendor_name = (v_row["vendor_name"] if v_row and v_row["vendor_name"] else "").strip()
    address1 = (v_row["address1"] if v_row and v_row["address1"] else "").strip()
    address2 = (v_row["address2"] if v_row and v_row["address2"] else "").strip()
    default_income_type = (v_row["income_type"] if v_row and v_row["income_type"] else "").strip()
    raw_wht_rate = float(v_row["wht_rate"]) if v_row and v_row["wht_rate"] else 0.0
    pt_rate = float(v_row["pt_rate"]) if v_row and v_row["pt_rate"] else 0.0
    default_wht_rate = raw_wht_rate if raw_wht_rate > 0 else (pt_rate if default_income_type and default_income_type != '99' else 0.0)
    tax_id = (v_row["tax_id"] if v_row and v_row["tax_id"] else "").strip()
    bank_code = (v_row["bank_code"] if v_row and v_row["bank_code"] else "").strip()

    return {
        "vendor_code": clean_vno,
        "vendor_name": vendor_name,
        "address1": address1,
        "address2": address2,
        "tax_id": tax_id,
        "bank_code": bank_code,
        "default_income_type": default_income_type,
        "default_wht_rate": default_wht_rate,
        "count": len(items),
        "invoices": items
    }


@router.get("/apm260c/vouchers")
@router.get("/apm260c")
def get_apm260c_vouchers(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=1000),
    company: Optional[str] = None,
    branch: Optional[str] = None,
    doc_type: Optional[str] = None,
    search: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    vendor: Optional[str] = None,
    db: Session = Depends(get_db)
):
    """List all Payment Approval Vouchers from iszdta."BIKRT3" (DCDRT3 in ('176', '177'))"""
    conditions = ["r.\"DCDRT3\" IN ('176', '177')"]
    params: Dict[str, Any] = {}

    if company:
        conditions.append("TRIM(r.\"CMPRT3\") = :company")
        params["company"] = company.strip()
    if branch:
        conditions.append("TRIM(r.\"BRNRT3\") = :branch")
        params["branch"] = branch.strip()
    if doc_type and doc_type != "all":
        conditions.append("TRIM(r.\"DCDRT3\") = :doc_type")
        params["doc_type"] = doc_type.strip()
    if vendor:
        conditions.append("TRIM(r.\"VNORT3\") = :vendor")
        params["vendor"] = vendor.strip()

    if date_from:
        d_from_num = _parse_dmy_to_yymmdd(date_from)
        if d_from_num:
            conditions.append("r.\"IDTRT3\" >= :date_from")
            params["date_from"] = d_from_num
    if date_to:
        d_to_num = _parse_dmy_to_yymmdd(date_to)
        if d_to_num:
            conditions.append("r.\"IDTRT3\" <= :date_to")
            params["date_to"] = d_to_num

    if search:
        s_clean = search.strip()
        conditions.append("""(
            CAST(r."DNORT3" AS TEXT) ILIKE :search
            OR LPAD(CAST(r."DNORT3" AS TEXT), 6, '0') ILIKE :search
            OR TRIM(r."VNORT3") ILIKE :search
            OR TRIM(v."TNMVM1") ILIKE :search
            OR TRIM(p."TNMRT9") ILIKE :search
            OR TRIM(r."NARRT3") ILIKE :search
            OR TRIM(b."TNMCDE") ILIKE :search
        )""")
        params["search"] = f"%{s_clean}%"

    where_clause = " AND ".join(conditions)

    count_sql = text(f"""
        SELECT 
            COUNT(*) AS total_count,
            COALESCE(SUM(COALESCE(r."AMTRT3", 0)), 0) AS total_approved_sum,
            COALESCE(SUM(COALESCE(r."VAMRT3", 0)), 0) AS total_wht_sum,
            COALESCE(SUM(COALESCE(r."AMTRT3", 0) - COALESCE(r."VAMRT3", 0)), 0) AS total_net_sum
        FROM iszdta."BIKRT3" r
        LEFT JOIN LATERAL (
            SELECT p."TNMRT9"
            FROM iszdta."BIKRT9" p
            WHERE p."DNORT9" = r."DNORT3"
            ORDER BY 
              CASE WHEN TRIM(p."CMPRT9") = TRIM(r."CMPRT3") AND TRIM(p."BRNRT9") = TRIM(r."BRNRT3") THEN 0 ELSE 1 END,
              CASE WHEN p."YARRT9" = r."YARRT3" THEN 0 ELSE 1 END,
              p."SEQRT9" ASC
            LIMIT 1
        ) p ON TRUE
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(r."VNORT3") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKCDE" b ON b."CIDCDE" = 'BK' AND TRIM(b."CNOCDE") = TRIM(r."BAKRT3")
        WHERE {where_clause}
    """)
    totals = db.execute(count_sql, params).mappings().fetchone()
    total_count = int(totals["total_count"] if totals else 0)
    total_approved_sum = float(totals["total_approved_sum"] if totals else 0)
    total_wht_sum = float(totals["total_wht_sum"] if totals else 0)
    total_net_sum = float(totals["total_net_sum"] if totals else 0)

    offset = (page - 1) * page_size
    params["limit"] = page_size
    params["offset"] = offset

    data_sql = text(f"""
        SELECT 
            COALESCE(r."STSRT3", 'A') AS status,
            COALESCE(r."YARRT3", 26) AS fiscal_year,
            TRIM(r."CMPRT3") AS company_code,
            TRIM(r."BRNRT3") AS branch_code,
            TRIM(r."DCDRT3") AS doc_code,
            r."DNORT3" AS voucher_no,
            COALESCE(r."SEQRT3", 1) AS seq_no,
            r."IDTRT3" AS approval_date_num,
            r."DDTRT3" AS due_date_num,
            TRIM(r."VNORT3") AS vendor_code,
            TRIM(v."TNMVM1") AS vendor_name,
            COALESCE(TRIM(p."TNMRT9"), TRIM(r."NARRT3"), TRIM(v."TNMVM1"), '') AS payee_name,
            TRIM(p."TAXRT9") AS tax_id,
            TRIM(p."TA1RT9") AS payee_address1,
            TRIM(p."TA2RT9") AS payee_address2,
            COALESCE(TRIM(r."PINRT3"), 'L') AS payin_type,
            TRIM(r."BAKRT3") AS bank_code,
            COALESCE(TRIM(b."TNMCDE"), TRIM(r."BAKRT3"), '') AS bank_name,
            COALESCE(TRIM(CAST(r."RGDRT3" AS TEXT)), TRIM(r."RRCRT3"), '') AS cheque_no,
            COALESCE(r."AMTRT3", 0) AS approved_amount,
            COALESCE(r."VAMRT3", 0) AS wht_amount,
            COALESCE(r."AMTRT3", 0) - COALESCE(r."VAMRT3", 0) AS net_amount,
            COALESCE(TRIM(r."VATRT3"), 'Y') AS vat_flag,
            COALESCE(TRIM(r."VTPRT3"), '') AS wht_type,
            COALESCE(TRIM(r."TCFRT3"), 'N') AS transfer_status,
            TRIM(r."NARRT3") AS narrative
        FROM iszdta."BIKRT3" r
        LEFT JOIN LATERAL (
            SELECT p."TNMRT9", p."TAXRT9", p."TA1RT9", p."TA2RT9"
            FROM iszdta."BIKRT9" p
            WHERE p."DNORT9" = r."DNORT3"
            ORDER BY 
              CASE WHEN TRIM(p."CMPRT9") = TRIM(r."CMPRT3") AND TRIM(p."BRNRT9") = TRIM(r."BRNRT3") THEN 0 ELSE 1 END,
              CASE WHEN p."YARRT9" = r."YARRT3" THEN 0 ELSE 1 END,
              p."SEQRT9" ASC
            LIMIT 1
        ) p ON TRUE
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(r."VNORT3") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKCDE" b ON b."CIDCDE" = 'BK' AND TRIM(b."CNOCDE") = TRIM(r."BAKRT3")
        WHERE {where_clause}
        ORDER BY r."DNORT3" DESC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(data_sql, params).mappings().fetchall()
    items = []
    for r in rows:
        v_no = int(r["voucher_no"]) if r["voucher_no"] is not None else 0
        p_type = r["payin_type"]
        p_label = "โอนในเขต (Local)" if p_type == "L" else ("โอนข้ามเขต (Upcountry)" if p_type == "U" else p_type)

        raw_name = r["payee_name"] or r["vendor_name"] or ""
        doc_ref, clean_name = _split_narrative_payee(raw_name)

        items.append({
            "status": r["status"] or "A",
            "fiscal_year": int(r["fiscal_year"]),
            "company_code": r["company_code"] or "99",
            "branch_code": r["branch_code"] or "00",
            "doc_code": r["doc_code"] or "176",
            "voucher_no": v_no,
            "voucher_no_formatted": f"{v_no:06d}" if v_no > 0 else "",
            "seq_no": int(r["seq_no"]),
            "approval_date": _format_as400_dmy(r["approval_date_num"]),
            "approval_date_num": int(r["approval_date_num"]) if r["approval_date_num"] else 0,
            "voucher_date": int(r["approval_date_num"]) if r["approval_date_num"] else 0,
            "voucher_date_formatted": _format_as400_dmy(r["approval_date_num"]),
            "due_date": _format_as400_dmy(r["due_date_num"]),
            "due_date_num": int(r["due_date_num"]) if r["due_date_num"] else 0,
            "vendor_code": r["vendor_code"] or "",
            "payee_code": r["vendor_code"] or "",
            "vendor_name": r["vendor_name"] or "",
            "payee_name": clean_name or r["vendor_name"] or "",
            "doc_ref": doc_ref,
            "raw_payee_name": raw_name,
            "tax_id": r["tax_id"] or "",
            "payee_address1": r["payee_address1"] or "",
            "payee_address2": r["payee_address2"] or "",
            "payin_type": p_type,
            "payin_type_label": p_label,
            "bank_code": r["bank_code"] or "",
            "bank_name": r["bank_name"] or r["bank_code"] or "",
            "cheque_no": r["cheque_no"] or "",
            "approved_amount": float(r["approved_amount"]),
            "total_amount": float(r["approved_amount"]),
            "wht_amount": float(r["wht_amount"]),
            "total_tax": float(r["wht_amount"]),
            "net_amount": float(r["net_amount"]),
            "vat_flag": r["vat_flag"] or "Y",
            "wht_type": r["wht_type"] or "",
            "transfer_status": r["transfer_status"] or "N",
            "transfer_flag": r["transfer_status"] or "N",
            "narrative": r["narrative"] or "",
        })

    total_pages = (total_count + page_size - 1) // page_size if page_size > 0 else 1

    return {
        "items": items,
        "total": total_count,
        "page": page,
        "page_size": page_size,
        "total_pages": total_pages,
        "total_amount_sum": total_approved_sum,
        "total_wht_sum": total_wht_sum,
        "total_net_sum": total_net_sum,
    }


@router.get("/apm260c/vouchers/{voucher_no}")
@router.get("/apm260c/{voucher_no}")
def get_apm260c_voucher_detail(
    voucher_no: int,
    doc_code: Optional[str] = Query(None),
    branch_code: Optional[str] = Query(None),
    company_code: Optional[str] = Query(None),
    db: Session = Depends(get_db)
):
    """Get full voucher detail including header, invoices (171), and GL distribution"""
    conditions = ["r.\"DNORT3\" = :v_no"]
    params: Dict[str, Any] = {"v_no": voucher_no}

    if doc_code and doc_code != "ALL":
        conditions.append("TRIM(r.\"DCDRT3\") = :doc_code")
        params["doc_code"] = doc_code.strip()
    else:
        conditions.append("r.\"DCDRT3\" IN ('176', '177')")

    if branch_code and branch_code != "ALL":
        conditions.append("TRIM(r.\"BRNRT3\") = :branch_code")
        params["branch_code"] = branch_code.strip()

    if company_code:
        conditions.append("TRIM(r.\"CMPRT3\") = :company_code")
        params["company_code"] = company_code.strip()

    where_clause = " AND ".join(conditions)

    header_sql = text(f"""
        SELECT 
            COALESCE(r."STSRT3", 'A') AS status,
            COALESCE(r."YARRT3", 26) AS fiscal_year,
            TRIM(r."CMPRT3") AS company_code,
            TRIM(r."BRNRT3") AS branch_code,
            TRIM(r."DCDRT3") AS doc_code,
            r."DNORT3" AS voucher_no,
            COALESCE(r."SEQRT3", 1) AS seq_no,
            r."IDTRT3" AS approval_date_num,
            r."DDTRT3" AS due_date_num,
            TRIM(r."VNORT3") AS vendor_code,
            TRIM(v."TNMVM1") AS vendor_name,
            COALESCE(TRIM(p."TNMRT9"), TRIM(r."NARRT3"), TRIM(v."TNMVM1"), '') AS payee_name,
            TRIM(p."TAXRT9") AS tax_id,
            TRIM(p."TA1RT9") AS payee_address1,
            TRIM(p."TA2RT9") AS payee_address2,
            COALESCE(TRIM(r."PINRT3"), 'L') AS payin_type,
            TRIM(r."BAKRT3") AS bank_code,
            COALESCE(TRIM(b."TNMCDE"), TRIM(r."BAKRT3"), '') AS bank_name,
            COALESCE(TRIM(CAST(r."RGDRT3" AS TEXT)), TRIM(r."RRCRT3"), '') AS cheque_no,
            COALESCE(r."AMTRT3", 0) AS approved_amount,
            COALESCE(r."VAMRT3", 0) AS wht_amount,
            COALESCE(r."AMTRT3", 0) - COALESCE(r."VAMRT3", 0) AS net_amount,
            COALESCE(TRIM(r."VATRT3"), 'Y') AS vat_flag,
            COALESCE(TRIM(r."VTPRT3"), '') AS wht_type,
            COALESCE(TRIM(r."TCFRT3"), 'N') AS transfer_status,
            TRIM(r."NARRT3") AS narrative
        FROM iszdta."BIKRT3" r
        LEFT JOIN iszdta."BIKRT9" p ON r."DNORT3" = p."DNORT9"
            AND TRIM(r."CMPRT3") = TRIM(p."CMPRT9")
            AND TRIM(r."BRNRT3") = TRIM(p."BRNRT9")
            AND TRIM(r."DCDRT3") = TRIM(p."DCDRT9")
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(r."VNORT3") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKCDE" b ON b."CIDCDE" = 'BK' AND TRIM(b."CNOCDE") = TRIM(r."BAKRT3")
        WHERE {where_clause}
        ORDER BY r."IDTRT3" DESC, r."SEQRT3" ASC
        LIMIT 1
    """)
    h = db.execute(header_sql, params).mappings().fetchone()
    if not h:
        raise HTTPException(status_code=404, detail=f"ไม่พบใบอนุมัติการจ่ายเงินเลขที่ {voucher_no}")

    actual_cmp = h["company_code"] or "99"
    actual_brn = h["branch_code"] or "00"

    header = {
        "status": h["status"] or "A",
        "fiscal_year": int(h["fiscal_year"]),
        "company_code": actual_cmp,
        "branch_code": actual_brn,
        "doc_code": h["doc_code"] or "176",
        "voucher_no": int(h["voucher_no"]),
        "voucher_no_formatted": f"{int(h['voucher_no']):06d}" if h["voucher_no"] else "",
        "seq_no": int(h["seq_no"]),
        "approval_date": _format_as400_dmy(h["approval_date_num"]),
        "voucher_date_formatted": _format_as400_dmy(h["approval_date_num"]),
        "due_date": _format_as400_dmy(h["due_date_num"]),
        "due_date_formatted": _format_as400_dmy(h["due_date_num"]),
        "vendor_code": h["vendor_code"] or "",
        "vendor_name": h["vendor_name"] or "",
        "payee_name": h["payee_name"] or h["vendor_name"] or "",
        "tax_id": h["tax_id"] or "",
        "payee_address1": h["payee_address1"] or "",
        "payee_address2": h["payee_address2"] or "",
        "payin_type": h["payin_type"] or "L",
        "bank_code": h["bank_code"] or "",
        "bank_name": h["bank_name"] or h["bank_code"] or "",
        "cheque_no": h["cheque_no"] or "",
        "cheque_date_formatted": _format_as400_dmy(h["approval_date_num"]),
        "approved_amount": float(h["approved_amount"]),
        "total_amount": float(h["approved_amount"]),
        "wht_amount": float(h["wht_amount"]),
        "total_tax": float(h["wht_amount"]),
        "net_amount": float(h["net_amount"]),
        "vat_flag": h["vat_flag"] or "Y",
        "wht_type": h["wht_type"] or "",
        "tax_model": h["wht_type"] or "B",
        "transfer_status": h["transfer_status"] or "N",
        "narrative": h["narrative"] or "",
        "remark": h["narrative"] or "",
    }

    # Fetch vendor's default WHT type and rate from BIKVM3 for fallback
    vendor_code = header.get("payee_code") or ""
    def_wht_type = ""
    def_wht_rate = 0.0
    if vendor_code:
        v3_row = db.execute(text("""
            SELECT TRIM("TPIVM3") AS income_type, COALESCE("VPCVM3", 0) AS wht_rate
            FROM iszdta."BIKVM3"
            WHERE TRIM("VNOVM3") = :vno
            LIMIT 1
        """), {"vno": vendor_code}).mappings().fetchone()
        if v3_row:
            def_wht_type = (v3_row["income_type"] or "").strip()
            def_wht_rate = float(v3_row["wht_rate"] or 0)

    # Preload PT descriptions
    pt_map = {}
    pt_rows = db.execute(text("""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name, COALESCE("VA2CDE", 0) AS rate
        FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'PT'
    """)).mappings().fetchall()
    for ptr in pt_rows:
        pt_map[ptr["code"]] = {
            "name": ptr["name"],
            "rate": float(ptr["rate"])
        }

    inv_sql = text("""
        SELECT 
            COALESCE(r."SEQRT3", 1) AS seq_no,
            TRIM(r."RDNRT3") AS invoice_no,
            r."RDTRT3" AS invoice_date_num,
            TRIM(r."DEPRT3") AS department,
            COALESCE(r."AMTRT3", 0) AS invoice_amount,
            COALESCE(r."CATRT3", 0) AS discount_prepaid_amount,
            COALESCE(r."VAMRT3", 0) AS wht_amount,
            COALESCE(r."AMTRT3", 0) - COALESCE(r."VAMRT3", 0) AS net_amount,
            COALESCE(TRIM(r."VATRT3"), 'Y') AS vat_flag,
            COALESCE(r."VPTRT3", 7) AS vat_rate,
            COALESCE(TRIM(r."VTPRT3"), '') AS wht_type_code,
            COALESCE(r."VPCRT3", 0) AS wht_rate,
            TRIM(r."NARRT3") AS narrative,
            COALESCE(y."AMTYM1", r."AMTRT3", 0) AS orig_invoice_amt,
            COALESCE(y."BALYM1", y."AMTYM1", r."AMTRT3", 0) AS orig_balance_amt
        FROM iszdta."BIKRT3" r
        LEFT JOIN iszdta."BIKYM1" y
          ON TRIM(y."CMPYM1") = TRIM(r."CMPRT3")
         AND TRIM(y."VNOYM1") = TRIM(r."VNORT3")
         AND TRIM(y."DNOYM1") = TRIM(r."RDNRT3")
         AND y."DCDYM1" != '175'
        WHERE r."DNORT3" = :v_no AND r."DCDRT3" = '171'
          AND TRIM(r."CMPRT3") = :cmp AND TRIM(r."BRNRT3") = :brn
        ORDER BY r."SEQRT3" ASC
    """)
    inv_rows = db.execute(inv_sql, {"v_no": voucher_no, "cmp": actual_cmp, "brn": actual_brn}).mappings().fetchall()
    invoices = []
    for r in inv_rows:
        wht_amt = float(r["wht_amount"])
        inv_amt = float(r["invoice_amount"])
        orig_amt = float(r["orig_invoice_amt"] or inv_amt)
        orig_bal = float(r["orig_balance_amt"] or orig_amt)
        w_code = (r["wht_type_code"] or "").strip()
        w_rate = float(r["wht_rate"] or 0)

        # Fallback if wht_type_code is not saved in DB but wht_amount > 0
        if not w_code and wht_amt > 0:
            v_flag = (r["vat_flag"] or "Y").strip()
            v_rate = float(r["vat_rate"] or 7)
            wht_base = round(inv_amt / (1 + (v_rate if v_rate > 0 else 7) / 100), 2) if v_flag != "N" else inv_amt
            if def_wht_type:
                w_code = def_wht_type
                w_rate = def_wht_rate if def_wht_rate > 0 else (round(wht_amt / wht_base * 100) if wht_base > 0 else 0)
            elif wht_base > 0:
                calc_rate = round(wht_amt / wht_base * 100)
                w_rate = calc_rate
                w_code = "03" if calc_rate == 5 else ("01" if calc_rate == 3 else ("05" if calc_rate == 1 else "02"))

        w_name = pt_map.get(w_code, {}).get("name", "")
        if not w_rate and w_code in pt_map:
            w_rate = pt_map[w_code]["rate"]

        invoices.append({
            "seq_no": int(r["seq_no"]),
            "invoice_no": r["invoice_no"] or "",
            "invoice_date": _format_as400_dmy(r["invoice_date_num"]),
            "department": r["department"] or "00",
            "invoice_amount": orig_amt,
            "balance_amount": orig_bal,
            "amount_to_pay": inv_amt,
            "gross_amount": inv_amt,
            "wht_amount": wht_amt,
            "tax_amount": wht_amt,
            "net_amount": float(r["net_amount"]),
            "vat_flag": r["vat_flag"] or "Y",
            "vat_rate": float(r["vat_rate"]),
            "tax_rate": float(r["vat_rate"]),
            "wht_type_code": w_code,
            "wht_type_name": w_name,
            "wht_rate": w_rate,
            "narrative": r["narrative"] or "",
            "remark": r["narrative"] or "",
            "bill_no": "",
        })

    gl_sql = text("""
        SELECT 
            COALESCE(g."SEQGT2", 1) AS seq_no,
            TRIM(g."PFXGT2") AS prefix_code,
            CONCAT(TRIM(g."AGPGT2"), '-', TRIM(g."ASGGT2"), '-', TRIM(g."ATPGT2"), '-', TRIM(g."ARNGT2")) AS account_code,
            TRIM(a."TNMAC1") AS account_name,
            TRIM(g."DCRGT2") AS debit_credit,
            COALESCE(g."AMTGT2", 0) AS amount,
            TRIM(g."NARGT2") AS narrative
        FROM iszdta."GSKGT2" g
        LEFT JOIN iszdta."GSKAC1" a ON 
            g."CMPGT2" = a."CMPAC1" AND
            g."AGPGT2" = a."AGPAC1" AND 
            g."ASGGT2" = a."ASGAC1" AND 
            g."ATPGT2" = a."ATPAC1" AND 
            g."ARNGT2" = a."ARNAC1"
        WHERE g."DNOGT2" = :v_no
          AND TRIM(g."CMPGT2") = :cmp AND TRIM(g."BRNGT2") = :brn
        ORDER BY g."SEQGT2" ASC
    """)
    gl_rows = db.execute(gl_sql, {"v_no": voucher_no, "cmp": actual_cmp, "brn": actual_brn}).mappings().fetchall()
    gl_entries = []
    for r in gl_rows:
        dcr = (r["debit_credit"] or "D").upper()
        amt = float(r["amount"])
        gl_entries.append({
            "seq_no": int(r["seq_no"]),
            "line_no": int(r["seq_no"]),
            "prefix_code": r["prefix_code"] or "0000",
            "account_code": r["account_code"] or "",
            "account_name": r["account_name"] or "",
            "debit_credit": dcr,
            "amount": amt,
            "debit": amt if dcr == "D" else 0.0,
            "credit": amt if dcr == "C" else 0.0,
            "dept_code": "00",
            "narrative": r["narrative"] or "",
            "description": r["narrative"] or "",
        })

    if not gl_entries:
        total_app = header["approved_amount"]
        wht = header["wht_amount"]
        net = header["net_amount"]
        seq = 1

        gl_entries.append({
            "seq_no": seq,
            "prefix_code": "0000",
            "account_code": "2-1-01-00",
            "account_name": f"เจ้าหนี้การค้า - {header['vendor_name'] or header['payee_name']}",
            "debit_credit": "D",
            "amount": total_app,
            "narrative": header["narrative"] or f"จ่ายชำระเจ้าหนี้ {header['vendor_code']}"
        })
        seq += 1

        gl_entries.append({
            "seq_no": seq,
            "prefix_code": "0000",
            "account_code": "1-1-02-10",
            "account_name": f"เงินฝากกระแสรายวัน/ออมทรัพย์ ({header['bank_name']})",
            "debit_credit": "C",
            "amount": net,
            "narrative": header["narrative"] or f"จ่ายชำระ {header['payee_name']}"
        })
        seq += 1

        if wht > 0:
            gl_entries.append({
                "seq_no": seq,
                "prefix_code": "0000",
                "account_code": "2-1-04-00",
                "account_name": "ภาษีเงินได้หัก ณ ที่จ่ายค้างจ่าย",
                "debit_credit": "C",
                "amount": wht,
                "narrative": f"ภาษีหัก ณ ที่จ่าย {header['payee_name']}"
            })

    return {
        "header": header,
        "invoices": invoices,
        "gl_entries": gl_entries,
    }


def _sync_bikym1_avb_balance(
    db: Session,
    company_code: str,
    vendor_code: str,
    invoice_nos: Optional[List[str]] = None,
) -> None:
    """
    Sync AVBYM1 and AVCYM1 in iszdta."BIKYM1" per AS/400 APM260 (UPDYM1 lines 3207-3222 & RTNY1C lines 1706-1724).
    When an invoice is approved in APM260 (BIKRT3 DCDRT3 = '171', STSRT3 = 'A'),
    its approved amount (AMTRT3 + CATRT3) is deducted from AVBYM1 and AVCYM1.
    When a voucher is edited or cancelled (STSRT3 = 'I'), AVBYM1 and AVCYM1 are restored accordingly.
    """
    cmp_clean = (company_code or "99").strip()
    vno_clean = (vendor_code or "").strip()
    if not vno_clean:
        return

    inv_filter = ""
    params: Dict[str, Any] = {"cmp": cmp_clean, "vno": vno_clean}
    clean_invs = [str(x).strip() for x in (invoice_nos or []) if x and str(x).strip()]
    if clean_invs:
        inv_filter = 'AND TRIM(y."DNOYM1") = ANY(:inv_list)'
        params["inv_list"] = clean_invs

    db.execute(text(f"""
        UPDATE iszdta."BIKYM1" y
        SET "AVBYM1" = GREATEST(0, LEAST(
                COALESCE(y."BALYM1", y."AMTYM1", 0),
                COALESCE(y."AMTYM1", 0) - COALESCE((
                    SELECT SUM(COALESCE(r."AMTRT3", 0) + COALESCE(r."CATRT3", 0))
                    FROM iszdta."BIKRT3" r
                    WHERE r."DCDRT3" = '171'
                      AND COALESCE(TRIM(r."STSRT3"), 'A') = 'A'
                      AND TRIM(r."CMPRT3") = TRIM(y."CMPYM1")
                      AND TRIM(r."VNORT3") = TRIM(y."VNOYM1")
                      AND TRIM(r."RDNRT3") = TRIM(y."DNOYM1")
                ), 0)
            )),
            "AVCYM1" = GREATEST(0, LEAST(
                COALESCE(y."BALYM1", y."AMTYM1", 0),
                COALESCE(y."AMTYM1", 0) - COALESCE((
                    SELECT SUM(COALESCE(r."AMTRT3", 0) + COALESCE(r."CATRT3", 0))
                    FROM iszdta."BIKRT3" r
                    WHERE r."DCDRT3" = '171'
                      AND COALESCE(TRIM(r."STSRT3"), 'A') = 'A'
                      AND TRIM(r."CMPRT3") = TRIM(y."CMPYM1")
                      AND TRIM(r."VNORT3") = TRIM(y."VNOYM1")
                      AND TRIM(r."RDNRT3") = TRIM(y."DNOYM1")
                ), 0)
            ))
        WHERE TRIM(y."CMPYM1") = :cmp
          AND TRIM(y."VNOYM1") = :vno
          AND y."DCDYM1" != '175'
          {inv_filter}
    """), params)


@router.post("/apm260c/vouchers")
@router.post("/apm260c")
def create_apm260c_voucher(req: APM260VoucherSaveRequest, db: Session = Depends(get_db)):
    """Create a new Payment Approval Voucher in BIKRT3 & BIKRT9"""
    h = req.header or {}
    p = req.payee or {}
    v_no = h.get("voucher_no") or req.voucher_no
    app_date_str = (
        (h.get("voucher_date_formatted") or h.get("approval_date") or h.get("voucher_date"))
        if h else None
    ) or req.voucher_date or req.approval_date
    due_date_str = (
        (h.get("due_date_formatted") or h.get("due_date")) if h else None
    ) or req.due_date or app_date_str
    v_code = h.get("payee_code") or h.get("vendor_code") or req.vendor_code or ""
    p_name = p.get("payee_name") or h.get("payee_name") or req.payee_name or ""
    t_id = p.get("tax_id") or h.get("tax_id") or req.tax_id or ""
    addr1 = p.get("address1") or h.get("payee_address1") or req.payee_address1 or ""
    addr2 = p.get("address2") or h.get("payee_address2") or req.payee_address2 or ""
    b_code = h.get("bank_code") or req.bank_code or ""
    p_type = h.get("payin_type") or req.payin_type or "L"
    wht_flag = h.get("withholding_tax_flag") or req.withholding_tax_flag or "Y"
    t_model = h.get("tax_model") or req.tax_model or "B"
    tot_amt = float(
        (h.get("total_amount") if h and h.get("total_amount") is not None else None)
        or (req.total_amount if req.total_amount is not None else None)
        or (h.get("approved_amount") if h and h.get("approved_amount") is not None else None)
        or req.approved_amount
        or 0.0
    )
    tot_wht = float(
        (h.get("total_tax") if h and h.get("total_tax") is not None else None)
        or (req.total_tax if req.total_tax is not None else None)
        or (h.get("wht_amount") if h and h.get("wht_amount") is not None else None)
        or req.wht_amount
        or 0.0
    )
    narr = h.get("remark") or h.get("narrative") or req.narrative or ""
    cmp_code = h.get("company_code") or req.company_code or "99"
    brn_code = h.get("branch_code") or req.branch_code or "00"
    doc_c = h.get("doc_code") or req.doc_code or "176"
    sts = h.get("status") or req.status or "A"
    chq_no_str = str(h.get("cheque_no") or req.cheque_no or "")
    chq_num = int(chq_no_str) if chq_no_str.isdigit() else 0

    app_dt_num = _parse_dmy_to_yymmdd(app_date_str) or 260101
    due_dt_num = _parse_dmy_to_yymmdd(due_date_str) if due_date_str else app_dt_num

    if not v_no or v_no == 0:
        # AS/400 APM260 uses BIKNB1 with DCDNB1 = '400' (Monthly Partitioned Running Number)
        v_no = get_next_biknb1_doc_no(
            db=db,
            doc_code="400",
            company_code=cmp_code,
            branch_code=brn_code,
            doc_date=app_date_str or app_dt_num,
            commit_increment=True
        )

    insert_header_sql = text("""
        INSERT INTO iszdta."BIKRT3" (
            "STSRT3", "YARRT3", "CMPRT3", "BRNRT3", "DCDRT3", "DNORT3", "SEQRT3",
            "IDTRT3", "DDTRT3", "VNORT3", "BAKRT3", "PINRT3", "AMTRT3", "VAMRT3",
            "VATRT3", "VTPRT3", "NARRT3", "TCFRT3", "RRCRT3", "RGDRT3", "RGSRT3"
        ) VALUES (
            :status, :year, :cmp, :brn, :doc_code, :v_no, 1,
            :app_dt, :due_dt, :vno, :bank, :pin, :amt, :wht,
            :vat, :wht_type, :narrative, 'N', :cheque_no, :cheque_num, 0
        )
    """)
    db.execute(insert_header_sql, {
        "status": sts,
        "year": req.fiscal_year,
        "cmp": cmp_code,
        "brn": brn_code,
        "doc_code": doc_c,
        "v_no": v_no,
        "app_dt": app_dt_num,
        "due_dt": due_dt_num,
        "vno": v_code,
        "bank": b_code,
        "pin": p_type,
        "amt": tot_amt,
        "wht": tot_wht,
        "vat": wht_flag,
        "wht_type": t_model,
        "narrative": narr,
        "cheque_no": chq_no_str,
        "cheque_num": chq_num,
    })

    insert_payee_sql = text("""
        INSERT INTO iszdta."BIKRT9" (
            "YARRT9", "CMPRT9", "BRNRT9", "DCDRT9", "DNORT9", "SEQRT9",
            "TNMRT9", "TAXRT9", "TA1RT9", "TA2RT9"
        ) VALUES (
            :year, :cmp, :brn, :doc_code, :v_no, 1,
            :payee, :tax_id, :addr1, :addr2
        )
        ON CONFLICT DO NOTHING
    """)
    db.execute(insert_payee_sql, {
        "year": req.fiscal_year,
        "cmp": cmp_code,
        "brn": brn_code,
        "doc_code": doc_c,
        "v_no": v_no,
        "payee": p_name,
        "tax_id": t_id,
        "addr1": addr1,
        "addr2": addr2,
    })

    affected_invs: List[str] = []
    if req.invoices:
        for idx, inv in enumerate(req.invoices, 1):
            inv_dt_num = _parse_dmy_to_yymmdd(inv.invoice_date) or app_dt_num
            inv_amt = inv.gross_amount if inv.gross_amount is not None else (inv.amount_to_pay if inv.amount_to_pay else (inv.invoice_amount or 0.0))
            inv_cat = float(inv.discount or 0.0) + float(inv.prepaid or 0.0)
            inv_wht = inv.tax_amount if inv.tax_amount is not None else (inv.wht_amount or 0.0)
            inv_vrate = inv.tax_rate if inv.tax_rate is not None else (inv.vat_rate or 7.0)
            inv_narr = inv.remark or inv.narrative or narr
            inv_wtype = (inv.wht_type_code or "").strip()
            inv_wrate = float(inv.wht_rate or 0)
            if inv.invoice_no:
                affected_invs.append(inv.invoice_no)
            insert_line_sql = text("""
                INSERT INTO iszdta."BIKRT3" (
                    "STSRT3", "YARRT3", "CMPRT3", "BRNRT3", "DCDRT3", "DNORT3", "SEQRT3",
                    "RDCRT3", "RDNRT3", "RDTRT3", "DEPRT3", "VNORT3", "AMTRT3", "CATRT3", "VAMRT3",
                    "VATRT3", "VPTRT3", "VTPRT3", "VPCRT3", "NARRT3", "TCFRT3", "RRCRT3", "RGDRT3", "RGSRT3"
                ) VALUES (
                    :status, :year, :cmp, :brn, '171', :v_no, :seq,
                    '602', :inv_no, :inv_dt, :dep, :vno, :amt, :cat, :wht,
                    :vat, :vat_rate, :wht_type, :wht_rate, :narrative, 'N', '', 0, 0
                )
            """)
            db.execute(insert_line_sql, {
                "status": sts,
                "year": req.fiscal_year,
                "cmp": cmp_code,
                "brn": brn_code,
                "v_no": v_no,
                "seq": idx,
                "inv_no": inv.invoice_no,
                "inv_dt": inv_dt_num,
                "dep": inv.department or "00",
                "vno": v_code,
                "amt": inv_amt,
                "cat": inv_cat,
                "wht": inv_wht,
                "vat": inv.vat_flag or "Y",
                "vat_rate": inv_vrate,
                "wht_type": inv_wtype,
                "wht_rate": inv_wrate,
                "narrative": inv_narr,
            })

    # Deduct/sync AVBYM1 & AVCYM1 in BIKYM1 per AS/400 APM260 UPDYM1 (lines 3207-3222)
    _sync_bikym1_avb_balance(db, cmp_code, v_code, affected_invs)

    if req.gl_entries:
        for idx, gl in enumerate(req.gl_entries, 1):
            parts = (gl.account_code or "0-0-00-00").split("-")
            agp = parts[0] if len(parts) > 0 else "0"
            asg = parts[1] if len(parts) > 1 else "0"
            atp = parts[2] if len(parts) > 2 else "00"
            arn = parts[3] if len(parts) > 3 else "00"
            dcr = "D"
            if gl.debit_credit:
                dcr = gl.debit_credit.upper()
            elif (gl.credit or 0) > 0:
                dcr = "C"
            amt = gl.amount or (gl.debit if dcr == "D" else gl.credit) or 0.0

            ins_gt2 = text("""
                INSERT INTO iszdta."GSKGT2" (
                    "STSGT2", "YARGT2", "CMPGT2", "BRNGT2", "PRDGT2", "DCDGT2", "DNOGT2",
                    "SEQGT2", "DDTGT2", "NARGT2", "RVCGT2", "RCDGT2", "RNOGT2", "PFXGT2",
                    "AGPGT2", "ASGGT2", "ATPGT2", "ARNGT2", "DCRGT2", "AMTGT2"
                ) VALUES (
                    'A', :year, :cmp, :brn, 1, '400', :v_no,
                    :seq, :dt, :nar, :vno, '176', :ref_vno, :pfx,
                    :agp, :asg, :atp, :arn, :dcr, :amt
                )
            """)
            db.execute(ins_gt2, {
                "year": req.fiscal_year,
                "cmp": cmp_code,
                "brn": brn_code,
                "v_no": v_no,
                "seq": idx,
                "dt": app_dt_num or 260101,
                "nar": gl.narrative or gl.description or narr,
                "vno": v_code,
                "ref_vno": str(v_no),
                "pfx": gl.prefix_code or "0000",
                "agp": agp,
                "asg": asg,
                "atp": atp,
                "arn": arn,
                "dcr": dcr,
                "amt": amt,
            })

    db.commit()
    return {"status": "success", "voucher_no": v_no, "message": f"บันทึกใบอนุมัติการจ่ายเงินเลขที่ {v_no} สำเร็จ"}


@router.put("/apm260c/vouchers/{voucher_no}")
@router.put("/apm260c/{voucher_no}")
def update_apm260c_voucher(voucher_no: int, req: APM260VoucherSaveRequest, db: Session = Depends(get_db)):
    """Update existing Payment Approval Voucher"""
    hdr_row = db.execute(text("""
        SELECT TRIM("STSRT3") AS sts, TRIM("TCFRT3") AS tcf
        FROM iszdta."BIKRT3"
        WHERE "DNORT3" = :v_no AND TRIM("TCFRT3") = 'Y'
        LIMIT 1
    """), {"v_no": voucher_no}).mappings().fetchone()
    if hdr_row:
        raise HTTPException(
            status_code=400,
            detail=f"ใบอนุมัติการจ่ายเงินเลขที่ {voucher_no} ถูกตัดจ่ายเงินแล้ว ไม่สามารถแก้ไขได้"
        )
    h = req.header or {}
    p = req.payee or {}
    app_date_str = h.get("voucher_date_formatted") or h.get("approval_date") or req.approval_date
    due_date_str = h.get("due_date_formatted") or h.get("due_date") or req.due_date or app_date_str
    v_code = h.get("payee_code") or h.get("vendor_code") or req.vendor_code or ""
    p_name = p.get("payee_name") or h.get("payee_name") or req.payee_name or ""
    t_id = p.get("tax_id") or h.get("tax_id") or req.tax_id or ""
    addr1 = p.get("address1") or h.get("payee_address1") or req.payee_address1 or ""
    addr2 = p.get("address2") or h.get("payee_address2") or req.payee_address2 or ""
    b_code = h.get("bank_code") or req.bank_code or ""
    chq_no_str = str(h.get("cheque_no") or req.cheque_no or "")
    chq_num = int(chq_no_str) if chq_no_str.isdigit() else None
    p_type = h.get("payin_type") or req.payin_type or "L"
    wht_flag = h.get("withholding_tax_flag") or req.withholding_tax_flag or "Y"
    t_model = h.get("tax_model") or req.tax_model or "B"
    tot_amt = float(h.get("total_amount") if h.get("total_amount") is not None else req.approved_amount)
    tot_wht = float(h.get("total_tax") if h.get("total_tax") is not None else req.wht_amount)
    narr = h.get("remark") or h.get("narrative") or req.narrative or ""
    cmp_code = h.get("company_code") or req.company_code or "99"
    brn_code = h.get("branch_code") or req.branch_code or "00"
    doc_c = h.get("doc_code") or req.doc_code or "176"
    sts = h.get("status") or req.status or "A"

    app_dt_num = _parse_dmy_to_yymmdd(app_date_str)
    due_dt_num = _parse_dmy_to_yymmdd(due_date_str) if due_date_str else app_dt_num

    upd_header_sql = text("""
        UPDATE iszdta."BIKRT3"
        SET "STSRT3" = :status,
            "IDTRT3" = COALESCE(:app_dt, "IDTRT3"),
            "DDTRT3" = COALESCE(:due_dt, "DDTRT3"),
            "VNORT3" = :vno,
            "BAKRT3" = :bank,
            "PINRT3" = :pin,
            "AMTRT3" = :amt,
            "VAMRT3" = :wht,
            "VATRT3" = :vat,
            "VTPRT3" = :wht_type,
            "RRCRT3" = :cheque_no,
            "RGDRT3" = COALESCE(:cheque_num, "RGDRT3"),
            "NARRT3" = :narrative
        WHERE "DNORT3" = :v_no AND "DCDRT3" IN ('176', '177')
    """)
    db.execute(upd_header_sql, {
        "status": sts,
        "app_dt": app_dt_num,
        "due_dt": due_dt_num,
        "vno": v_code,
        "bank": b_code,
        "pin": p_type,
        "amt": tot_amt,
        "wht": tot_wht,
        "vat": wht_flag,
        "wht_type": t_model,
        "cheque_no": chq_no_str,
        "cheque_num": chq_num,
        "narrative": narr,
        "v_no": voucher_no,
    })

    upd_payee_sql = text("""
        UPDATE iszdta."BIKRT9"
        SET "TNMRT9" = :payee,
            "TAXRT9" = :tax_id,
            "TA1RT9" = :addr1,
            "TA2RT9" = :addr2
        WHERE "DNORT9" = :v_no
    """)
    res = db.execute(upd_payee_sql, {
        "payee": p_name,
        "tax_id": t_id,
        "addr1": addr1,
        "addr2": addr2,
        "v_no": voucher_no,
    })
    if res.rowcount == 0:
        insert_payee_sql = text("""
            INSERT INTO iszdta."BIKRT9" (
                "YARRT9", "CMPRT9", "BRNRT9", "DCDRT9", "DNORT9", "SEQRT9",
                "TNMRT9", "TAXRT9", "TA1RT9", "TA2RT9"
            ) VALUES (
                :year, :cmp, :brn, :doc_code, :v_no, 1,
                :payee, :tax_id, :addr1, :addr2
            )
        """)
        db.execute(insert_payee_sql, {
            "year": req.fiscal_year,
            "cmp": cmp_code,
            "brn": brn_code,
            "doc_code": doc_c,
            "v_no": voucher_no,
            "payee": p_name,
            "tax_id": t_id,
            "addr1": addr1,
            "addr2": addr2,
        })

    # Collect previously linked invoices on this voucher before deleting so RTNY1C can restore AVBYM1 if any line is removed
    prev_rows = db.execute(text("""
        SELECT DISTINCT TRIM("RDNRT3") AS inv_no, TRIM("CMPRT3") AS cmp, TRIM("VNORT3") AS vno
        FROM iszdta."BIKRT3"
        WHERE "DNORT3" = :v_no AND "DCDRT3" = '171' AND "RDNRT3" IS NOT NULL
    """), {"v_no": voucher_no}).mappings().fetchall()
    affected_invs: List[str] = [r["inv_no"] for r in prev_rows if r["inv_no"]]

    if req.invoices is not None and len(req.invoices) > 0:
        del_lines_sql = text("""
            DELETE FROM iszdta."BIKRT3"
            WHERE "DNORT3" = :v_no AND "DCDRT3" = '171'
        """)
        db.execute(del_lines_sql, {"v_no": voucher_no})

        for idx, inv in enumerate(req.invoices, 1):
            inv_dt_num = _parse_dmy_to_yymmdd(inv.invoice_date) or app_dt_num
            inv_amt = inv.gross_amount if inv.gross_amount is not None else (inv.amount_to_pay if inv.amount_to_pay else (inv.invoice_amount or 0.0))
            inv_cat = float(inv.discount or 0.0) + float(inv.prepaid or 0.0)
            inv_wht = inv.tax_amount if inv.tax_amount is not None else (inv.wht_amount or 0.0)
            inv_vrate = inv.tax_rate if inv.tax_rate is not None else (inv.vat_rate or 7.0)
            inv_narr = inv.remark or inv.narrative or narr
            inv_wtype = (inv.wht_type_code or "").strip()
            inv_wrate = float(inv.wht_rate or 0)
            if inv.invoice_no:
                affected_invs.append(inv.invoice_no)
            insert_line_sql = text("""
                INSERT INTO iszdta."BIKRT3" (
                    "STSRT3", "YARRT3", "CMPRT3", "BRNRT3", "DCDRT3", "DNORT3", "SEQRT3",
                    "RDCRT3", "RDNRT3", "RDTRT3", "DEPRT3", "VNORT3", "AMTRT3", "CATRT3", "VAMRT3",
                    "VATRT3", "VPTRT3", "VTPRT3", "VPCRT3", "NARRT3", "TCFRT3", "RRCRT3", "RGDRT3", "RGSRT3"
                ) VALUES (
                    :status, :year, :cmp, :brn, '171', :v_no, :seq,
                    '602', :inv_no, :inv_dt, :dep, :vno, :amt, :cat, :wht,
                    :vat, :vat_rate, :wht_type, :wht_rate, :narrative, 'N', '', 0, 0
                )
            """)
            db.execute(insert_line_sql, {
                "status": sts,
                "year": req.fiscal_year,
                "cmp": cmp_code,
                "brn": brn_code,
                "v_no": voucher_no,
                "seq": idx,
                "inv_no": inv.invoice_no,
                "inv_dt": inv_dt_num,
                "dep": inv.department or "00",
                "vno": v_code,
                "amt": inv_amt,
                "cat": inv_cat,
                "wht": inv_wht,
                "vat": inv.vat_flag or "Y",
                "vat_rate": inv_vrate,
                "wht_type": inv_wtype,
                "wht_rate": inv_wrate,
                "narrative": inv_narr,
            })

    # Sync AVBYM1 & AVCYM1 in BIKYM1 per AS/400 APM260 RTNY1C & UPDYM1
    _sync_bikym1_avb_balance(db, cmp_code, v_code, affected_invs)
    for pr in prev_rows:
        if pr["vno"] and pr["vno"] != v_code.strip():
            _sync_bikym1_avb_balance(db, pr["cmp"] or cmp_code, pr["vno"], [pr["inv_no"]])

    if req.gl_entries is not None and len(req.gl_entries) > 0:
        del_gl_sql = text("""
            DELETE FROM iszdta."GSKGT2"
            WHERE "DNOGT2" = :v_no
        """)
        db.execute(del_gl_sql, {"v_no": voucher_no})

        for idx, gl in enumerate(req.gl_entries, 1):
            parts = (gl.account_code or "0-0-00-00").split("-")
            agp = parts[0] if len(parts) > 0 else "0"
            asg = parts[1] if len(parts) > 1 else "0"
            atp = parts[2] if len(parts) > 2 else "00"
            arn = parts[3] if len(parts) > 3 else "00"
            dcr = "D"
            if gl.debit_credit:
                dcr = gl.debit_credit.upper()
            elif (gl.credit or 0) > 0:
                dcr = "C"
            amt = gl.amount or (gl.debit if dcr == "D" else gl.credit) or 0.0

            ins_gt2 = text("""
                INSERT INTO iszdta."GSKGT2" (
                    "STSGT2", "YARGT2", "CMPGT2", "BRNGT2", "PRDGT2", "DCDGT2", "DNOGT2",
                    "SEQGT2", "DDTGT2", "NARGT2", "RVCGT2", "RCDGT2", "RNOGT2", "PFXGT2",
                    "AGPGT2", "ASGGT2", "ATPGT2", "ARNGT2", "DCRGT2", "AMTGT2"
                ) VALUES (
                    'A', :year, :cmp, :brn, 1, '400', :v_no,
                    :seq, :dt, :nar, :vno, '176', :ref_vno, :pfx,
                    :agp, :asg, :atp, :arn, :dcr, :amt
                )
            """)
            db.execute(ins_gt2, {
                "year": req.fiscal_year,
                "cmp": cmp_code,
                "brn": brn_code,
                "v_no": voucher_no,
                "seq": idx,
                "dt": app_dt_num or 260101,
                "nar": gl.narrative or gl.description or narr,
                "vno": v_code,
                "ref_vno": str(voucher_no),
                "pfx": gl.prefix_code or "0000",
                "agp": agp,
                "asg": asg,
                "atp": atp,
                "arn": arn,
                "dcr": dcr,
                "amt": amt,
            })

    db.commit()
    return {"status": "success", "voucher_no": voucher_no, "message": f"ปรับปรุงใบอนุมัติการจ่ายเงินเลขที่ {voucher_no} สำเร็จ"}


@router.delete("/apm260c/vouchers/{voucher_no}")
@router.delete("/apm260c/{voucher_no}")
def cancel_apm260c_voucher(voucher_no: int, db: Session = Depends(get_db)):
    """Cancel payment voucher by setting status to 'I' (Inactive/Cancelled) and restoring AVBYM1 & AVCYM1 in BIKYM1 (AS/400 RTNY1C)"""
    hdr_row = db.execute(text("""
        SELECT TRIM("STSRT3") AS sts, TRIM("TCFRT3") AS tcf
        FROM iszdta."BIKRT3"
        WHERE "DNORT3" = :v_no AND "DCDRT3" IN ('176', '177')
        LIMIT 1
    """), {"v_no": voucher_no}).mappings().fetchone()
    if not hdr_row:
        raise HTTPException(status_code=404, detail=f"ไม่พบใบอนุมัติการจ่ายเงินเลขที่ {voucher_no}")
    if (hdr_row["tcf"] or "") == "Y":
        raise HTTPException(
            status_code=400,
            detail=f"ใบอนุมัติการจ่ายเงินเลขที่ {voucher_no} ถูกตัดจ่ายเงินแล้ว ไม่สามารถยกเลิกได้"
        )

    prev_rows = db.execute(text("""
        SELECT DISTINCT TRIM("RDNRT3") AS inv_no, TRIM("CMPRT3") AS cmp, TRIM("VNORT3") AS vno
        FROM iszdta."BIKRT3"
        WHERE "DNORT3" = :v_no AND "DCDRT3" = '171' AND "RDNRT3" IS NOT NULL
    """), {"v_no": voucher_no}).mappings().fetchall()

    cancel_sql = text("""
        UPDATE iszdta."BIKRT3"
        SET "STSRT3" = 'I'
        WHERE "DNORT3" = :v_no
    """)
    db.execute(cancel_sql, {"v_no": voucher_no})

    db.execute(text("""
        UPDATE iszdta."GSKGT2"
        SET "STSGT2" = 'I'
        WHERE "DNOGT2" = :v_no AND "DCDGT2" = '400'
    """), {"v_no": voucher_no})

    # Restore AVBYM1 & AVCYM1 in BIKYM1 per AS/400 APM260 RTNY1C (lines 1706-1724)
    by_vendor: Dict[tuple[str, str], List[str]] = {}
    for r in prev_rows:
        if r["vno"] and r["inv_no"]:
            key = (r["cmp"] or "99", r["vno"])
            by_vendor.setdefault(key, []).append(r["inv_no"])
    for (cmp_val, vno_val), inv_list in by_vendor.items():
        _sync_bikym1_avb_balance(db, cmp_val, vno_val, inv_list)

    db.commit()
    return {"status": "success", "message": f"ยกเลิกใบอนุมัติการจ่ายเงินเลขที่ {voucher_no} เรียบร้อยแล้ว"}


# ==============================================================================
# 2. APM180C: เลือกใบอนุมัติจ่ายเงิน ส่งสำนักงานใหญ่
# ==============================================================================

@router.get("/apm180c/vouchers")
def get_apm180c_vouchers(
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=1000),
    company: Optional[str] = None,
    branch: Optional[str] = None,
    doc_type: Optional[str] = None,  # '176', '177', 'ALL'
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    search: Optional[str] = None,
    send_status: Optional[str] = None,  # 'Y', 'N', 'all'
    db: Session = Depends(get_db)
):
    """
    List vouchers in BIKRT3 (DCDRT3 in '176', '177') for submission to Head Office.
    Flag: TCFRT3 ('Y' = Sent to HO, 'N' = Pending)
    """
    conditions = ["r.\"DCDRT3\" IN ('176', '177')"]
    params: Dict[str, Any] = {}

    if company:
        conditions.append("TRIM(r.\"CMPRT3\") = :company")
        params["company"] = company.strip()
    if branch and branch != "ALL":
        conditions.append("TRIM(r.\"BRNRT3\") = :branch")
        params["branch"] = branch.strip()
    if doc_type and doc_type != "ALL":
        conditions.append("TRIM(r.\"DCDRT3\") = :doc_type")
        params["doc_type"] = doc_type.strip()
    if send_status and send_status != "all" and send_status != "ALL":
        conditions.append("COALESCE(TRIM(r.\"TCFRT3\"), 'N') = :send_status")
        params["send_status"] = send_status.strip()

    if date_from:
        df_num = _parse_dmy_to_yymmdd(date_from)
        if df_num:
            conditions.append("r.\"IDTRT3\" >= :df_num")
            params["df_num"] = df_num
    if date_to:
        dt_num = _parse_dmy_to_yymmdd(date_to)
        if dt_num:
            conditions.append("r.\"IDTRT3\" <= :dt_num")
            params["dt_num"] = dt_num

    if search:
        s_clean = search.strip()
        conditions.append("""(
            CAST(r."DNORT3" AS TEXT) ILIKE :search
            OR TRIM(r."VNORT3") ILIKE :search
            OR TRIM(p."TNMRT9") ILIKE :search
            OR TRIM(r."NARRT3") ILIKE :search
        )""")
        params["search"] = f"%{s_clean}%"

    where_clause = " AND ".join(conditions)

    count_sql = text(f"""
        SELECT COUNT(*) AS total_count,
               COALESCE(SUM(COALESCE(r."AMTRT3", 0)), 0) AS total_amt
        FROM iszdta."BIKRT3" r
        LEFT JOIN LATERAL (
            SELECT p."TNMRT9"
            FROM iszdta."BIKRT9" p
            WHERE p."DNORT9" = r."DNORT3"
            ORDER BY 
              CASE WHEN TRIM(p."CMPRT9") = TRIM(r."CMPRT3") AND TRIM(p."BRNRT9") = TRIM(r."BRNRT3") THEN 0 ELSE 1 END,
              CASE WHEN p."YARRT9" = r."YARRT3" THEN 0 ELSE 1 END,
              p."SEQRT9" ASC
            LIMIT 1
        ) p ON TRUE
        WHERE {where_clause}
    """)
    totals = db.execute(count_sql, params).mappings().fetchone()
    total_count = int(totals["total_count"] if totals else 0)
    total_amt = float(totals["total_amt"] if totals else 0)

    offset = (page - 1) * page_size
    params["limit"] = page_size
    params["offset"] = offset

    data_sql = text(f"""
        SELECT 
            COALESCE(r."STSRT3", 'A') AS status,
            COALESCE(r."YARRT3", 26) AS fiscal_year,
            TRIM(r."CMPRT3") AS company_code,
            TRIM(r."BRNRT3") AS branch_code,
            TRIM(r."DCDRT3") AS doc_code,
            r."DNORT3" AS voucher_no,
            COALESCE(r."SEQRT3", 1) AS seq_no,
            r."IDTRT3" AS approval_date_num,
            r."DDTRT3" AS due_date_num,
            TRIM(r."VNORT3") AS vendor_code,
            COALESCE(TRIM(p."TNMRT9"), TRIM(v."TNMVM1"), TRIM(r."NARRT3"), '') AS payee_name,
            TRIM(r."BAKRT3") AS bank_code,
            COALESCE(TRIM(b."TNMCDE"), TRIM(r."BAKRT3"), '') AS bank_name,
            COALESCE(TRIM(CAST(r."RGDRT3" AS TEXT)), TRIM(r."RRCRT3"), '') AS cheque_no,
            COALESCE(r."AMTRT3", 0) AS approved_amount,
            COALESCE(r."VAMRT3", 0) AS wht_amount,
            COALESCE(TRIM(r."TCFRT3"), 'N') AS send_status,
            TRIM(r."NARRT3") AS narrative
        FROM iszdta."BIKRT3" r
        LEFT JOIN LATERAL (
            SELECT p."TNMRT9"
            FROM iszdta."BIKRT9" p
            WHERE p."DNORT9" = r."DNORT3"
            ORDER BY 
              CASE WHEN TRIM(p."CMPRT9") = TRIM(r."CMPRT3") AND TRIM(p."BRNRT9") = TRIM(r."BRNRT3") THEN 0 ELSE 1 END,
              CASE WHEN p."YARRT9" = r."YARRT3" THEN 0 ELSE 1 END,
              p."SEQRT9" ASC
            LIMIT 1
        ) p ON TRUE
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(r."VNORT3") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKCDE" b ON b."CIDCDE" = 'BK' AND TRIM(b."CNOCDE") = TRIM(r."BAKRT3")
        WHERE {where_clause}
        ORDER BY r."DNORT3" DESC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(data_sql, params).mappings().fetchall()
    items = []
    for r in rows:
        app_date = _format_as400_dmy(r["approval_date_num"])
        items.append({
            "status": r["status"] or "A",
            "fiscal_year": int(r["fiscal_year"]) if r.get("fiscal_year") else 26,
            "company_code": r["company_code"] or "99",
            "branch_code": r["branch_code"] or "00",
            "doc_code": r["doc_code"] or "176",
            "voucher_no": int(r["voucher_no"]),
            "seq_no": int(r["seq_no"]) if r.get("seq_no") else 1,
            "approval_date": app_date,
            "approval_date_num": int(r["approval_date_num"]) if r["approval_date_num"] else 0,
            "voucher_date": int(r["approval_date_num"]) if r["approval_date_num"] else 0,
            "voucher_date_formatted": app_date,
            "due_date": _format_as400_dmy(r["due_date_num"]),
            "vendor_code": r["vendor_code"] or "",
            "payee_code": r["vendor_code"] or "",
            "payee_name": r["payee_name"] or "",
            "bank_code": r["bank_code"] or "",
            "bank_name": r["bank_name"] or r["bank_code"] or "",
            "cheque_no": r["cheque_no"] or "",
            "approved_amount": float(r["approved_amount"]),
            "total_amount": float(r["approved_amount"]),
            "wht_amount": float(r["wht_amount"]),
            "total_tax": float(r["wht_amount"]),
            "net_amount": float(r["approved_amount"]) - float(r["wht_amount"]),
            "send_status": r["send_status"],
            "transfer_flag": r["send_status"],
            "send_status_label": "ส่ง สนญ. แล้ว" if r["send_status"] == "Y" else "รอส่ง สนญ.",
            "narrative": r["narrative"] or "",
        })

    return {
        "items": items,
        "total": total_count,
        "page": page,
        "page_size": page_size,
        "total_pages": (total_count + page_size - 1) // page_size if page_size > 0 else 1,
        "total_amount_sum": total_amt,
    }


@router.post("/apm180c/send")
def process_apm180c_send(req: APM180BatchSendRequest, db: Session = Depends(get_db)):
    """Update transfer status (TCFRT3) for selected vouchers with composite key safety"""
    has_items = bool(req.items and len(req.items) > 0)
    has_vouchers = bool(req.voucher_nos and len(req.voucher_nos) > 0)

    if not has_items and not has_vouchers:
        raise HTTPException(status_code=400, detail="กรุณาเลือกใบอนุมัติการจ่ายเงินอย่างน้อย 1 รายการ")

    target_status = "Y"
    if req.action:
        target_status = "N" if req.action.lower() in ("cancel", "unsend", "n") else "Y"
    elif req.send_status:
        target_status = req.send_status.upper()

    count = 0
    if has_items and req.items:
        for it in req.items:
            db.execute(text("""
                UPDATE iszdta."BIKRT3"
                SET "TCFRT3" = :status
                WHERE "DNORT3" = :v_no
                  AND TRIM("DCDRT3") = :doc_code
                  AND TRIM("BRNRT3") = :branch_code
                  AND TRIM("CMPRT3") = :company_code
            """), {
                "status": target_status,
                "v_no": it.voucher_no,
                "doc_code": (it.doc_code or "176").strip(),
                "branch_code": (it.branch_code or "00").strip(),
                "company_code": (it.company_code or "99").strip()
            })
            count += 1
    elif has_vouchers and req.voucher_nos:
        sql = text("""
            UPDATE iszdta."BIKRT3"
            SET "TCFRT3" = :status
            WHERE "DNORT3" = ANY(:v_nos) AND "DCDRT3" IN ('176', '177')
        """)
        db.execute(sql, {"status": target_status, "v_nos": req.voucher_nos})
        count = len(req.voucher_nos)

    db.commit()

    msg = f"บันทึกส่งใบอนุมัติการจ่ายเงิน {count} รายการ ไปยังสำนักงานใหญ่เรียบร้อยแล้ว" if target_status == 'Y' else f"ยกเลิกการส่ง สนญ. {count} รายการเรียบร้อยแล้ว"
    return {
        "status": "success",
        "message": msg,
        "count": count,
        "updated_count": count
    }


# ==============================================================================
# 3. APM190C: จัดทำเอกสารใบอนุมัติจ่าย ที่ผ่านแล้ว (Approved Pre-Payment Batch & Printing)
# ==============================================================================

@router.get("/apm190c/documents")
def get_apm190c_documents(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=1000),
    company_code: Optional[str] = None,
    branch_code: Optional[str] = None,
    dept_code: Optional[str] = None,
    bank_code: Optional[str] = None,
    batch_status: Optional[str] = None,  # 'ALL', 'READY', 'BATCHED'
    batch_no: Optional[int] = None,
    search: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    db: Session = Depends(get_db)
):
    """
    List approved vouchers from BIKRT3 (DCDRT3 in ('176', '177'))
    ready for batch arrangement and printing.
    """
    conditions = ["r.\"DCDRT3\" IN ('176', '177')", "COALESCE(r.\"STSRT3\", 'A') != 'I'"]
    params: Dict[str, Any] = {}

    if company_code and company_code != "ALL":
        conditions.append("TRIM(r.\"CMPRT3\") = :company_code")
        params["company_code"] = company_code.strip()

    if branch_code and branch_code != "ALL":
        conditions.append("TRIM(r.\"BRNRT3\") = :branch_code")
        params["branch_code"] = branch_code.strip()

    if dept_code and dept_code != "ALL":
        conditions.append("TRIM(r.\"DEPRT3\") = :dept_code")
        params["dept_code"] = dept_code.strip()

    if bank_code and bank_code != "ALL":
        conditions.append("TRIM(r.\"BAKRT3\") = :bank_code")
        params["bank_code"] = bank_code.strip()

    if batch_no is not None:
        conditions.append("r.\"RGDRT3\" = :batch_no")
        params["batch_no"] = batch_no
    elif batch_status == "READY":
        conditions.append("(r.\"RGDRT3\" IS NULL OR r.\"RGDRT3\" = 0)")
    elif batch_status == "BATCHED":
        conditions.append("r.\"RGDRT3\" IS NOT NULL AND r.\"RGDRT3\" > 0")

    if date_from:
        parts = date_from.strip().split("/")
        if len(parts) == 3:
            yy = parts[2][-2:] if len(parts[2]) == 4 else parts[2].zfill(2)
            d_val = int(f"{parts[0].zfill(2)}{parts[1].zfill(2)}{yy}")
            conditions.append("r.\"IDTRT3\" >= :d_from")
            params["d_from"] = d_val

    if date_to:
        parts = date_to.strip().split("/")
        if len(parts) == 3:
            yy = parts[2][-2:] if len(parts[2]) == 4 else parts[2].zfill(2)
            d_val = int(f"{parts[0].zfill(2)}{parts[1].zfill(2)}{yy}")
            conditions.append("r.\"IDTRT3\" <= :d_to")
            params["d_to"] = d_val

    if search:
        conditions.append("""(
            CAST(r."DNORT3" AS TEXT) ILIKE :search
            OR TRIM(p."TNMRT9") ILIKE :search
            OR TRIM(r."VNORT3") ILIKE :search
            OR TRIM(v."TNMVM1") ILIKE :search
            OR TRIM(r."NARRT3") ILIKE :search
            OR TRIM(r."BAKRT3") ILIKE :search
            OR TRIM(b_bk."TNMCDE") ILIKE :search
            OR TRIM(r."NOTRT3") ILIKE :search
            OR CAST(r."RGDRT3" AS TEXT) ILIKE :search
        )""")
        params["search"] = f"%{search.strip()}%"

    where_clause = " AND ".join(conditions)

    base_from = """
        FROM iszdta."BIKRT3" r
        LEFT JOIN iszdta."BIKRT9" p ON r."DNORT3" = p."DNORT9"
            AND TRIM(r."CMPRT3") = TRIM(p."CMPRT9")
            AND TRIM(r."BRNRT3") = TRIM(p."BRNRT9")
            AND TRIM(r."DCDRT3") = TRIM(p."DCDRT9")
        LEFT JOIN iszdta."BIKCDE" b_bk ON b_bk."CIDCDE" = 'BK' AND TRIM(b_bk."CNOCDE") = TRIM(r."BAKRT3")
        LEFT JOIN iszdta."BIKCDE" b_dp ON b_dp."CIDCDE" = 'DP' AND TRIM(b_dp."CNOCDE") = TRIM(r."DEPRT3")
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(r."VNORT3") = TRIM(v."VNOVM1")
    """

    count_sql = text(f"SELECT COUNT(*) AS cnt {base_from} WHERE {where_clause}")
    total_count = db.execute(count_sql, params).scalar() or 0

    sum_sql = text(f"""
        SELECT 
            COALESCE(SUM(r."AMTRT3"), 0) AS total_gross,
            COALESCE(SUM(r."VAMRT3"), 0) AS total_tax,
            COALESCE(SUM(r."AMTRT3" - r."VAMRT3"), 0) AS total_net
        {base_from}
        WHERE {where_clause}
    """)
    sum_row = db.execute(sum_sql, params).mappings().fetchone()
    total_gross = float(sum_row["total_gross"] or 0)
    total_tax = float(sum_row["total_tax"] or 0)
    total_net = float(sum_row["total_net"] or 0)

    dept_sql = text("""
        SELECT DISTINCT TRIM(r."DEPRT3") as code, COALESCE(TRIM(b."TNMCDE"), TRIM(r."DEPRT3")) as name
        FROM iszdta."BIKRT3" r
        LEFT JOIN iszdta."BIKCDE" b ON b."CIDCDE" = 'DP' AND TRIM(b."CNOCDE") = TRIM(r."DEPRT3")
        WHERE r."DCDRT3" IN ('176', '177') AND r."DEPRT3" IS NOT NULL AND TRIM(r."DEPRT3") != ''
        ORDER BY code ASC
    """)
    departments = [dict(r) for r in db.execute(dept_sql).mappings().fetchall()]

    bank_sql = text("""
        SELECT DISTINCT TRIM(r."BAKRT3") as code, COALESCE(TRIM(b."TNMCDE"), TRIM(r."BAKRT3")) as name
        FROM iszdta."BIKRT3" r
        LEFT JOIN iszdta."BIKCDE" b ON b."CIDCDE" = 'BK' AND TRIM(b."CNOCDE") = TRIM(r."BAKRT3")
        WHERE r."DCDRT3" IN ('176', '177') AND r."BAKRT3" IS NOT NULL AND TRIM(r."BAKRT3") != ''
        ORDER BY code ASC
    """)
    banks = [dict(r) for r in db.execute(bank_sql).mappings().fetchall()]

    data_sql = text(f"""
        SELECT 
            COALESCE(r."STSRT3", 'A') AS status,
            COALESCE(r."YARRT3", 26) AS fiscal_year,
            r."CMPRT3" AS company_code,
            r."BRNRT3" AS branch_code,
            r."DCDRT3" AS doc_code,
            r."DNORT3" AS voucher_no,
            r."SEQRT3" AS seq_no,
            r."IDTRT3" AS voucher_date,
            TO_CHAR(TO_DATE(LPAD(CAST(r."IDTRT3" AS TEXT), 6, '0'), 'DDMMYY'), 'DD/MM/YY') AS voucher_date_formatted,
            r."VNORT3" AS vendor_code,
            COALESCE(TRIM(p."TNMRT9"), TRIM(v."TNMVM1"), TRIM(r."NARRT3")) AS payee_name,
            r."DEPRT3" AS dept_code,
            COALESCE(TRIM(b_dp."TNMCDE"), r."DEPRT3") AS dept_name,
            r."BAKRT3" AS bank_code,
            COALESCE(TRIM(b_bk."TNMCDE"), r."BAKRT3") AS bank_name,
            '' AS bank_account_no,
            TRIM(r."NOTRT3") AS cheque_no,
            r."AMTRT3" AS total_amount,
            r."VAMRT3" AS total_tax,
            (r."AMTRT3" - r."VAMRT3") AS net_amount,
            r."PINRT3" AS payin_type,
            r."TCFRT3" AS transfer_flag,
            r."RGCRT3" AS batch_code,
            r."RGDRT3" AS batch_no,
            r."RGSRT3" AS batch_seq,
            r."VTERT3" AS wht_type_code,
            TRIM(r."NARRT3") AS narrative,
            (
                SELECT COUNT(*) 
                FROM iszdta."BIKRT3" inv 
                WHERE inv."DNORT3" = r."DNORT3" AND inv."DCDRT3" = '171'
                  AND TRIM(inv."CMPRT3") = TRIM(r."CMPRT3")
                  AND TRIM(inv."BRNRT3") = TRIM(r."BRNRT3")
            ) AS invoice_count
        {base_from}
        WHERE {where_clause}
        ORDER BY r."IDTRT3" DESC, r."DNORT3" DESC
        LIMIT :limit OFFSET :offset
    """)
    params["limit"] = page_size
    params["offset"] = (page - 1) * page_size

    rows = db.execute(data_sql, params).mappings().fetchall()
    items = []
    for r in rows:
        wht_label = ""
        wtc = (r["wht_type_code"] or "").strip().upper()
        if wtc == "A":
            wht_label = "ภ.ง.ด. 3"
        elif wtc == "B":
            wht_label = "ภ.ง.ด. 53"
        elif wtc:
            wht_label = f"ภ.ง.ด. {wtc}"

        items.append({
            "status": r["status"] or "A",
            "fiscal_year": int(r["fiscal_year"]),
            "company_code": (r["company_code"] or "99").strip(),
            "branch_code": (r["branch_code"] or "00").strip(),
            "doc_code": (r["doc_code"] or "176").strip(),
            "voucher_no": int(r["voucher_no"]),
            "seq_no": int(r["seq_no"]),
            "voucher_date": int(r["voucher_date"]),
            "voucher_date_formatted": r["voucher_date_formatted"] or "",
            "vendor_code": (r["vendor_code"] or "").strip(),
            "payee_code": (r["vendor_code"] or "").strip(),
            "payee_name": r["payee_name"] or "",
            "dept_code": (r["dept_code"] or "").strip(),
            "dept_name": r["dept_name"] or "",
            "bank_code": (r["bank_code"] or "").strip(),
            "bank_name": r["bank_name"] or "",
            "bank_account_no": r["bank_account_no"] or "",
            "cheque_no": (r["cheque_no"] or "").strip(),
            "total_amount": float(r["total_amount"] or 0),
            "total_tax": float(r["total_tax"] or 0),
            "net_amount": float(r["net_amount"] or 0),
            "payin_type": (r["payin_type"] or "L").strip(),
            "transfer_flag": (r["transfer_flag"] or "N").strip(),
            "batch_code": (r["batch_code"] or "").strip(),
            "batch_no": int(r["batch_no"]) if r["batch_no"] else 0,
            "wht_type": wht_label,
            "narrative": r["narrative"] or "",
            "invoice_count": int(r["invoice_count"] or 0),
        })

    return {
        "items": items,
        "total": total_count,
        "page": page,
        "page_size": page_size,
        "total_pages": (total_count + page_size - 1) // page_size if page_size > 0 else 1,
        "total_gross_sum": total_gross,
        "total_tax_sum": total_tax,
        "total_net_sum": total_net,
        "departments": departments,
        "banks": banks,
    }


@router.post("/apm190c/batch")
def process_apm190c_batch(req: APM190BatchAssignRequest, db: Session = Depends(get_db)):
    """Assign or cancel batch number for selected vouchers (AS/400 APM190 SCRN03/CTL03)"""
    has_items = bool(req.items and len(req.items) > 0)
    has_vouchers = bool(req.voucher_nos and len(req.voucher_nos) > 0)

    if not has_items and not has_vouchers:
        raise HTTPException(status_code=400, detail="กรุณาเลือกใบอนุมัติการจ่ายเงินอย่างน้อย 1 รายการ")

    action = (req.action or "assign").lower()
    count = 0
    assigned_batch = req.batch_no

    if action == "assign":
        if not assigned_batch:
            max_batch = db.execute(text("SELECT COALESCE(MAX(\"RGDRT3\"), 10000) FROM iszdta.\"BIKRT3\" WHERE \"DCDRT3\" IN ('176', '177')")).scalar() or 10000
            assigned_batch = int(max_batch) + 1

        if has_items and req.items:
            for it in req.items:
                db.execute(text("""
                    UPDATE iszdta."BIKRT3"
                    SET "RGDRT3" = :b_no, "RGCRT3" = '400'
                    WHERE "DNORT3" = :v_no
                      AND TRIM("DCDRT3") = :doc_code
                      AND TRIM("BRNRT3") = :branch_code
                      AND TRIM("CMPRT3") = :company_code
                """), {
                    "b_no": assigned_batch,
                    "v_no": it.voucher_no,
                    "doc_code": (it.doc_code or "176").strip(),
                    "branch_code": (it.branch_code or "00").strip(),
                    "company_code": (it.company_code or "99").strip()
                })
                count += 1
        elif has_vouchers and req.voucher_nos:
            db.execute(text("""
                UPDATE iszdta."BIKRT3"
                SET "RGDRT3" = :b_no, "RGCRT3" = '400'
                WHERE "DNORT3" = ANY(:v_nos) AND "DCDRT3" IN ('176', '177')
            """), {"b_no": assigned_batch, "v_nos": req.voucher_nos})
            count = len(req.voucher_nos)

        db.commit()
        return {
            "status": "success",
            "message": f"จัดชุด Batch เลขที่ {assigned_batch} สำหรับใบอนุมัติ {count} รายการ เรียบร้อยแล้ว",
            "batch_no": assigned_batch,
            "count": count
        }
    else:
        if has_items and req.items:
            for it in req.items:
                db.execute(text("""
                    UPDATE iszdta."BIKRT3"
                    SET "RGDRT3" = NULL, "RGCRT3" = NULL
                    WHERE "DNORT3" = :v_no
                      AND TRIM("DCDRT3") = :doc_code
                      AND TRIM("BRNRT3") = :branch_code
                      AND TRIM("CMPRT3") = :company_code
                """), {
                    "v_no": it.voucher_no,
                    "doc_code": (it.doc_code or "176").strip(),
                    "branch_code": (it.branch_code or "00").strip(),
                    "company_code": (it.company_code or "99").strip()
                })
                count += 1
        elif has_vouchers and req.voucher_nos:
            db.execute(text("""
                UPDATE iszdta."BIKRT3"
                SET "RGDRT3" = NULL, "RGCRT3" = NULL
                WHERE "DNORT3" = ANY(:v_nos) AND "DCDRT3" IN ('176', '177')
            """), {"v_nos": req.voucher_nos})
            count = len(req.voucher_nos)

        db.commit()
        return {
            "status": "success",
            "message": f"ยกเลิกชุด Batch สำหรับ {count} รายการ เรียบร้อยแล้ว",
            "count": count
        }


# ==============================================================================
# 4. APM195C: เลือกใบอนุมัติจ่าย ที่โอนผ่านธนาคาร
# ==============================================================================

@router.get("/apm195c/transfers")
def get_apm195c_transfers(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=1000),
    company: Optional[str] = None,
    branch: Optional[str] = None,
    bank: Optional[str] = None,
    status: Optional[str] = "all",  # 'pending', 'transferred', 'all'
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    batch_no: Optional[str] = None,
    search: Optional[str] = None,
    db: Session = Depends(get_db)
):
    """List vouchers for bank transfer (PINRT3 in ('L', 'U')) with full filtering and composite keys"""
    conditions = ["r.\"DCDRT3\" IN ('176', '177')", "r.\"PINRT3\" IN ('L', 'U')"]
    params: Dict[str, Any] = {}

    if company and company != "ALL":
        conditions.append("TRIM(r.\"CMPRT3\") = :company")
        params["company"] = company.strip()
    if branch and branch != "ALL":
        conditions.append("TRIM(r.\"BRNRT3\") = :branch")
        params["branch"] = branch.strip()
    if bank and bank != "ALL":
        conditions.append("TRIM(r.\"BAKRT3\") = :bank")
        params["bank"] = bank.strip()

    if status == "pending":
        conditions.append("COALESCE(TRIM(r.\"TCFRT3\"), 'N') != 'Y'")
    elif status == "transferred":
        conditions.append("TRIM(r.\"TCFRT3\") = 'Y'")

    if batch_no:
        conditions.append("CAST(r.\"RGDRT3\" AS TEXT) = :batch_no")
        params["batch_no"] = batch_no.strip()

    if date_from:
        d_from_num = _parse_dmy_to_yymmdd(date_from)
        if d_from_num:
            conditions.append("r.\"IDTRT3\" >= :date_from")
            params["date_from"] = d_from_num

    if date_to:
        d_to_num = _parse_dmy_to_yymmdd(date_to)
        if d_to_num:
            conditions.append("r.\"IDTRT3\" <= :date_to")
            params["date_to"] = d_to_num

    if search:
        s_clean = search.strip()
        conditions.append("""(
            CAST(r."DNORT3" AS TEXT) ILIKE :search
            OR TRIM(r."VNORT3") ILIKE :search
            OR TRIM(v."TNMVM1") ILIKE :search
            OR TRIM(p."TNMRT9") ILIKE :search
            OR TRIM(r."NARRT3") ILIKE :search
            OR TRIM(b."TNMCDE") ILIKE :search
            OR CAST(r."RGDRT3" AS TEXT) ILIKE :search
        )""")
        params["search"] = f"%{s_clean}%"

    where_clause = " AND ".join(conditions)

    count_sql = text(f"""
        SELECT 
            COUNT(*) AS total_count,
            COUNT(CASE WHEN COALESCE(TRIM(r."TCFRT3"), 'N') != 'Y' THEN 1 END) AS pending_count,
            COUNT(CASE WHEN TRIM(r."TCFRT3") = 'Y' THEN 1 END) AS transferred_count,
            COALESCE(SUM(COALESCE(r."AMTRT3", 0)), 0) AS total_approved_sum,
            COALESCE(SUM(COALESCE(r."VAMRT3", 0)), 0) AS total_wht_sum,
            COALESCE(SUM(COALESCE(r."AMTRT3", 0) - COALESCE(r."VAMRT3", 0)), 0) AS total_net_sum
        FROM iszdta."BIKRT3" r
        LEFT JOIN LATERAL (
            SELECT p."TNMRT9"
            FROM iszdta."BIKRT9" p
            WHERE p."DNORT9" = r."DNORT3"
            ORDER BY 
              CASE WHEN TRIM(p."CMPRT9") = TRIM(r."CMPRT3") AND TRIM(p."BRNRT9") = TRIM(r."BRNRT3") THEN 0 ELSE 1 END,
              CASE WHEN p."YARRT9" = r."YARRT3" THEN 0 ELSE 1 END,
              p."SEQRT9" ASC
            LIMIT 1
        ) p ON TRUE
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(r."VNORT3") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKCDE" b ON b."CIDCDE" = 'BK' AND TRIM(b."CNOCDE") = TRIM(r."BAKRT3")
        WHERE {where_clause}
    """)
    totals = db.execute(count_sql, params).mappings().fetchone()
    total_count = int(totals["total_count"] if totals else 0)
    pending_count = int(totals["pending_count"] if totals else 0)
    transferred_count = int(totals["transferred_count"] if totals else 0)
    total_approved_sum = float(totals["total_approved_sum"] if totals else 0)
    total_wht_sum = float(totals["total_wht_sum"] if totals else 0)
    total_net_sum = float(totals["total_net_sum"] if totals else 0)

    # Distinct banks list for filter
    bank_sql = text("""
        SELECT DISTINCT TRIM(r."BAKRT3") AS code, COALESCE(TRIM(b."TNMCDE"), TRIM(r."BAKRT3"), '') AS name, COUNT(*) AS count
        FROM iszdta."BIKRT3" r
        LEFT JOIN iszdta."BIKCDE" b ON b."CIDCDE" = 'BK' AND TRIM(b."CNOCDE") = TRIM(r."BAKRT3")
        WHERE r."DCDRT3" IN ('176', '177') AND r."PINRT3" IN ('L', 'U') AND r."BAKRT3" IS NOT NULL AND TRIM(r."BAKRT3") != ''
        GROUP BY TRIM(r."BAKRT3"), b."TNMCDE"
        ORDER BY TRIM(r."BAKRT3") ASC
    """)
    bank_rows = db.execute(bank_sql).mappings().fetchall()
    banks = [{"code": br["code"], "name": br["name"], "count": int(br["count"])} for br in bank_rows]

    offset = (page - 1) * page_size
    params["limit"] = page_size
    params["offset"] = offset

    data_sql = text(f"""
        SELECT 
            COALESCE(r."STSRT3", 'A') AS status,
            COALESCE(r."YARRT3", 26) AS fiscal_year,
            TRIM(r."CMPRT3") AS company_code,
            TRIM(r."BRNRT3") AS branch_code,
            TRIM(r."DCDRT3") AS doc_code,
            r."DNORT3" AS voucher_no,
            COALESCE(r."SEQRT3", 1) AS seq_no,
            r."IDTRT3" AS approval_date_num,
            r."DDTRT3" AS due_date_num,
            TRIM(r."VNORT3") AS vendor_code,
            TRIM(v."TNMVM1") AS vendor_name,
            COALESCE(TRIM(p."TNMRT9"), TRIM(v."TNMVM1"), TRIM(r."NARRT3"), '') AS payee_name,
            TRIM(p."TAXRT9") AS tax_id,
            TRIM(p."TA1RT9") AS payee_address1,
            TRIM(p."TA2RT9") AS payee_address2,
            TRIM(r."BAKRT3") AS bank_code,
            b."TNMCDE" AS bank_name,
            COALESCE(r."AMTRT3", 0) AS approved_amount,
            COALESCE(r."VAMRT3", 0) AS wht_amount,
            COALESCE(r."AMTRT3", 0) - COALESCE(r."VAMRT3", 0) AS net_amount,
            TRIM(r."PINRT3") AS payin_type,
            COALESCE(TRIM(r."TCFRT3"), 'N') AS transfer_status,
            r."RGDRT3" AS batch_no,
            TRIM(r."RRCRT3") AS transfer_date,
            TRIM(r."DEPRT3") AS dept_code,
            d."TNMCDE" AS dept_name,
            TRIM(r."NARRT3") AS narrative
        FROM iszdta."BIKRT3" r
        LEFT JOIN LATERAL (
            SELECT p."TNMRT9", p."TAXRT9", p."TA1RT9", p."TA2RT9"
            FROM iszdta."BIKRT9" p
            WHERE p."DNORT9" = r."DNORT3"
            ORDER BY 
              CASE WHEN TRIM(p."CMPRT9") = TRIM(r."CMPRT3") AND TRIM(p."BRNRT9") = TRIM(r."BRNRT3") THEN 0 ELSE 1 END,
              CASE WHEN p."YARRT9" = r."YARRT3" THEN 0 ELSE 1 END,
              p."SEQRT9" ASC
            LIMIT 1
        ) p ON TRUE
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(r."VNORT3") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKCDE" b ON b."CIDCDE" = 'BK' AND TRIM(b."CNOCDE") = TRIM(r."BAKRT3")
        LEFT JOIN iszdta."BIKCDE" d ON d."CIDCDE" = 'DP' AND TRIM(d."CNOCDE") = TRIM(r."DEPRT3")
        WHERE {where_clause}
        ORDER BY r."DNORT3" DESC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(data_sql, params).mappings().fetchall()
    items = []
    for r in rows:
        v_no = int(r["voucher_no"])
        p_type = r["payin_type"]
        p_label = "โอนในเขต (Local)" if p_type == "L" else ("โอนข้ามเขต (Upcountry)" if p_type == "U" else p_type)
        is_transferred = r["transfer_status"] == "Y"

        items.append({
            "status": r["status"] or "A",
            "fiscal_year": int(r["fiscal_year"]),
            "company_code": r["company_code"] or "99",
            "branch_code": r["branch_code"] or "00",
            "doc_code": r["doc_code"] or "176",
            "voucher_no": v_no,
            "seq_no": int(r["seq_no"]),
            "approval_date": _format_as400_dmy(r["approval_date_num"]),
            "approval_date_num": int(r["approval_date_num"]) if r["approval_date_num"] else 0,
            "voucher_date": int(r["approval_date_num"]) if r["approval_date_num"] else 0,
            "voucher_date_formatted": _format_as400_dmy(r["approval_date_num"]),
            "due_date": _format_as400_dmy(r["due_date_num"]),
            "due_date_num": int(r["due_date_num"]) if r["due_date_num"] else 0,
            "vendor_code": r["vendor_code"] or "",
            "payee_code": r["vendor_code"] or "",
            "vendor_name": r["vendor_name"] or "",
            "payee_name": r["payee_name"] or "",
            "tax_id": r["tax_id"] or "",
            "payee_address1": r["payee_address1"] or "",
            "payee_address2": r["payee_address2"] or "",
            "dept_code": r["dept_code"] or "",
            "dept_name": r["dept_name"] or r["dept_code"] or "",
            "bank_code": r["bank_code"] or "",
            "bank_name": r["bank_name"] or r["bank_code"] or "",
            "approved_amount": float(r["approved_amount"]),
            "total_amount": float(r["approved_amount"]),
            "wht_amount": float(r["wht_amount"]),
            "total_tax": float(r["wht_amount"]),
            "net_amount": float(r["net_amount"]),
            "payin_type": p_type,
            "payin_type_label": p_label,
            "batch_no": int(r["batch_no"]) if r["batch_no"] is not None else None,
            "transfer_status": r["transfer_status"],
            "transfer_flag": r["transfer_status"],
            "transfer_status_label": "โอนแล้ว" if is_transferred else "รอโอนธนาคาร",
            "transfer_date": r["transfer_date"] or "",
            "narrative": r["narrative"] or "",
        })

    return {
        "items": items,
        "total": total_count,
        "page": page,
        "page_size": page_size,
        "total_pages": (total_count + page_size - 1) // page_size if page_size > 0 else 1,
        "total_count": total_count,
        "pending_count": pending_count,
        "transferred_count": transferred_count,
        "total_approved_sum": total_approved_sum,
        "total_wht_sum": total_wht_sum,
        "total_net_sum": total_net_sum,
        "banks": banks,
    }


@router.post("/apm195c/process")
def process_apm195c_transfer(req: APM195ProcessTransferRequest, db: Session = Depends(get_db)):
    """Mark selected vouchers as processed (approved) or cancel bank transfer status with composite key safety"""
    has_items = bool(req.items and len(req.items) > 0)
    has_vouchers = bool(req.voucher_nos and len(req.voucher_nos) > 0)

    if not has_items and not has_vouchers:
        raise HTTPException(status_code=400, detail="กรุณาเลือกรายการโอนเงินอย่างน้อย 1 รายการ")

    action = (req.action or "approve").strip().lower()
    target_status = "N" if action == "cancel" else "Y"
    t_date_str = req.transfer_date.strip() if req.transfer_date else ""

    count = 0
    if has_items and req.items:
        for it in req.items:
            db.execute(text("""
                UPDATE iszdta."BIKRT3"
                SET "TCFRT3" = :t_status,
                    "RRCRT3" = CASE WHEN :t_status = 'Y' AND :t_date != '' THEN :t_date ELSE "RRCRT3" END
                WHERE "DNORT3" = :v_no
                  AND TRIM("DCDRT3") = :doc_code
                  AND TRIM("BRNRT3") = :branch_code
                  AND TRIM("CMPRT3") = :company_code
            """), {
                "t_status": target_status,
                "t_date": t_date_str,
                "v_no": it.voucher_no,
                "doc_code": (it.doc_code or "176").strip(),
                "branch_code": (it.branch_code or "00").strip(),
                "company_code": (it.company_code or "99").strip()
            })
            count += 1
    elif has_vouchers and req.voucher_nos:
        sql = text("""
            UPDATE iszdta."BIKRT3"
            SET "TCFRT3" = :t_status,
                "RRCRT3" = CASE WHEN :t_status = 'Y' AND :t_date != '' THEN :t_date ELSE "RRCRT3" END
            WHERE "DNORT3" = ANY(:v_nos) AND "DCDRT3" IN ('176', '177')
        """)
        db.execute(sql, {"t_status": target_status, "t_date": t_date_str, "v_nos": req.voucher_nos})
        count = len(req.voucher_nos)

    db.commit()

    action_label = "ยกเลิกสถานะโอนเงินธนาคาร" if action == "cancel" else "บันทึกผลการโอนเงินธนาคาร"
    return {"status": "success", "message": f"{action_label}สำหรับ {count} รายการ สำเร็จ"}



# ==============================================================================
# 5. APM270C: จัดทำใบจ่ายเงินอ้างอิงใบอนุมัติ
# ==============================================================================

@router.get("/apm270c/approved-vouchers")
def get_apm270c_approved_vouchers(
    search: Optional[str] = None,
    vendor: Optional[str] = None,
    company: Optional[str] = None,
    branch: Optional[str] = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=500),
    db: Session = Depends(get_db)
):
    """
    List approved vouchers from BIKRT1 and BIKRT3 (DCD in '176', '177') ready for payment.
    Filters out cancelled vouchers and already transferred/paid vouchers.
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {}
    if vendor:
        conditions.append("vendor_code = :vendor")
        params["vendor"] = vendor.strip()
    if search:
        conditions.append("""(
            CAST(voucher_no AS TEXT) ILIKE :search
            OR vendor_code ILIKE :search
            OR payee_name ILIKE :search
            OR narrative ILIKE :search
            OR bank_code ILIKE :search
        )""")
        params["search"] = f"%{search.strip()}%"

    where_clause = " AND ".join(conditions)
    sql = text(f"""
        WITH raw_vouchers AS (
            SELECT 
                r."DNORT1" AS voucher_no,
                r."IDTRT1" AS voucher_date_num,
                r."RDTRT1" AS due_date_num,
                TRIM(r."VNORT1") AS vendor_code,
                COALESCE(NULLIF(TRIM(v."TNMVM1"), ''), NULLIF(TRIM(r."NARRT1"), ''), TRIM(r."VNORT1")) AS payee_name,
                TRIM(v3."TAXVM3") AS tax_id,
                TRIM(v."TA1VM1") AS address1,
                TRIM(v."TA2VM1") AS address2,
                TRIM(r."BAKRT1") AS bank_code,
                COALESCE(TRIM(bk."TNMCDE"), TRIM(r."BAKRT1")) AS bank_name,
                COALESCE(TRIM(r."PINRT1"), 'L') AS payin_type,
                COALESCE(r."AMTRT1", 0) AS approved_amount,
                0.0 AS wht_amount,
                COALESCE(r."AMTRT1", 0) AS net_amount,
                TRIM(r."NARRT1") AS narrative
            FROM iszdta."BIKRT1" r
            LEFT JOIN iszdta."BIKVM1" v ON TRIM(r."VNORT1") = TRIM(v."VNOVM1")
            LEFT JOIN iszdta."BIKVM3" v3 ON TRIM(r."VNORT1") = TRIM(v3."VNOVM3")
            LEFT JOIN iszdta."BIKCDE" bk ON bk."CIDCDE" = 'BK' AND TRIM(bk."CNOCDE") = TRIM(r."BAKRT1")
            WHERE TRIM(r."DCDRT1") IN ('176', '177') AND COALESCE(r."STSRT1", 'A') != 'I'

            UNION ALL

            SELECT 
                r."DNORT3" AS voucher_no,
                r."IDTRT3" AS voucher_date_num,
                r."DDTRT3" AS due_date_num,
                TRIM(r."VNORT3") AS vendor_code,
                COALESCE(NULLIF(TRIM(v."TNMVM1"), ''), NULLIF(TRIM(r."NARRT3"), ''), TRIM(r."VNORT3")) AS payee_name,
                TRIM(v3."TAXVM3") AS tax_id,
                TRIM(v."TA1VM1") AS address1,
                TRIM(v."TA2VM1") AS address2,
                TRIM(r."BAKRT3") AS bank_code,
                COALESCE(TRIM(bk."TNMCDE"), TRIM(r."BAKRT3")) AS bank_name,
                COALESCE(TRIM(r."PINRT3"), 'L') AS payin_type,
                COALESCE(r."AMTRT3", 0) AS approved_amount,
                COALESCE(r."VAMRT3", 0) AS wht_amount,
                (COALESCE(r."AMTRT3", 0) - COALESCE(r."VAMRT3", 0)) AS net_amount,
                TRIM(r."NARRT3") AS narrative
            FROM iszdta."BIKRT3" r
            LEFT JOIN iszdta."BIKVM1" v ON TRIM(r."VNORT3") = TRIM(v."VNOVM1")
            LEFT JOIN iszdta."BIKVM3" v3 ON TRIM(r."VNORT3") = TRIM(v3."VNOVM3")
            LEFT JOIN iszdta."BIKCDE" bk ON bk."CIDCDE" = 'BK' AND TRIM(bk."CNOCDE") = TRIM(r."BAKRT3")
            WHERE TRIM(r."DCDRT3") IN ('176', '177') AND COALESCE(r."STSRT3", 'A') != 'I'
        ),
        deduped_vouchers AS (
            SELECT 
                voucher_no,
                MAX(voucher_date_num) AS voucher_date_num,
                MAX(due_date_num) AS due_date_num,
                MAX(vendor_code) AS vendor_code,
                MAX(payee_name) AS payee_name,
                MAX(tax_id) AS tax_id,
                MAX(address1) AS address1,
                MAX(address2) AS address2,
                MAX(bank_code) AS bank_code,
                MAX(bank_name) AS bank_name,
                MAX(payin_type) AS payin_type,
                MAX(approved_amount) AS approved_amount,
                MAX(wht_amount) AS wht_amount,
                MAX(net_amount) AS net_amount,
                MAX(narrative) AS narrative
            FROM raw_vouchers
            GROUP BY voucher_no
        )
        SELECT *
        FROM deduped_vouchers
        WHERE {where_clause}
        ORDER BY voucher_no DESC
        LIMIT 100
    """)
    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    for r in rows:
        items.append({
            "voucher_no": int(r["voucher_no"]),
            "voucher_date": _format_as400_dmy(r["voucher_date_num"]),
            "due_date": _format_as400_dmy(r["due_date_num"]) if r["due_date_num"] else _format_as400_dmy(r["voucher_date_num"]),
            "vendor_code": r["vendor_code"] or "",
            "payee_name": r["payee_name"] or "",
            "tax_id": r["tax_id"] or "",
            "address1": r["address1"] or "",
            "address2": r["address2"] or "",
            "bank_code": r["bank_code"] or "SCB",
            "bank_name": r["bank_name"] or "CU-ไทยพาณิชย์ 523-3-03824",
            "payin_type": r["payin_type"] or "L",
            "approved_amount": float(r["approved_amount"]),
            "wht_amount": float(r["wht_amount"] or 0),
            "net_amount": float(r["net_amount"]),
            "narrative": r["narrative"] or "",
        })
    return {"items": items, "total": len(items)}


@router.get("/apm270c/approved-vouchers/{voucher_no}/detail")
def get_apm270c_approved_voucher_detail(
    voucher_no: int,
    db: Session = Depends(get_db)
):
    """
    Fetch full detail of an approval voucher (from APM260) including vendor info and subfile invoice lines
    """
    return apm270_service.apm270_approved_voucher_detail(voucher_no=voucher_no, db=db)
    # 1. Header from BIKRT1 or BIKRT3
    h_sql = text("""
        SELECT 
            r."DNORT1" AS voucher_no,
            r."IDTRT1" AS voucher_date_num,
            r."RDTRT1" AS due_date_num,
            TRIM(r."VNORT1") AS vendor_code,
            COALESCE(NULLIF(TRIM(v."TNMVM1"), ''), NULLIF(TRIM(r."NARRT1"), ''), TRIM(r."VNORT1")) AS payee_name,
            TRIM(v3."TAXVM3") AS tax_id,
            TRIM(v."TA1VM1") AS address1,
            TRIM(v."TA2VM1") AS address2,
            TRIM(r."BAKRT1") AS bank_code,
            COALESCE(TRIM(bk."TNMCDE"), TRIM(r."BAKRT1")) AS bank_name,
            COALESCE(TRIM(r."PINRT1"), 'L') AS payin_type,
            COALESCE(r."AMTRT1", 0) AS approved_amount,
            TRIM(r."NARRT1") AS narrative
        FROM iszdta."BIKRT1" r
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(r."VNORT1") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKVM3" v3 ON TRIM(r."VNORT1") = TRIM(v3."VNOVM3")
        LEFT JOIN iszdta."BIKCDE" bk ON bk."CIDCDE" = 'BK' AND TRIM(bk."CNOCDE") = TRIM(r."BAKRT1")
        WHERE r."DNORT1" = :v_no AND TRIM(r."DCDRT1") IN ('176', '177')
        LIMIT 1
    """)
    h = db.execute(h_sql, {"v_no": voucher_no}).mappings().fetchone()

    if not h:
        # Fallback to BIKRT3
        h_sql3 = text("""
            SELECT 
                r."DNORT3" AS voucher_no,
                r."IDTRT3" AS voucher_date_num,
                r."DDTRT3" AS due_date_num,
                TRIM(r."VNORT3") AS vendor_code,
                COALESCE(NULLIF(TRIM(v."TNMVM1"), ''), NULLIF(TRIM(r."NARRT3"), ''), TRIM(r."VNORT3")) AS payee_name,
                TRIM(v3."TAXVM3") AS tax_id,
                TRIM(v."TA1VM1") AS address1,
                TRIM(v."TA2VM1") AS address2,
                TRIM(r."BAKRT3") AS bank_code,
                COALESCE(TRIM(bk."TNMCDE"), TRIM(r."BAKRT3")) AS bank_name,
                COALESCE(TRIM(r."PINRT3"), 'L') AS payin_type,
                COALESCE(r."AMTRT3", 0) AS approved_amount,
                TRIM(r."NARRT3") AS narrative
            FROM iszdta."BIKRT3" r
            LEFT JOIN iszdta."BIKVM1" v ON TRIM(r."VNORT3") = TRIM(v."VNOVM1")
            LEFT JOIN iszdta."BIKVM3" v3 ON TRIM(r."VNORT3") = TRIM(v3."VNOVM3")
            LEFT JOIN iszdta."BIKCDE" bk ON bk."CIDCDE" = 'BK' AND TRIM(bk."CNOCDE") = TRIM(r."BAKRT3")
            WHERE r."DNORT3" = :v_no AND TRIM(r."DCDRT3") IN ('176', '177')
            LIMIT 1
        """)
        h = db.execute(h_sql3, {"v_no": voucher_no}).mappings().fetchone()

    if not h:
        raise HTTPException(status_code=404, detail=f"ไม่พบใบอนุมัติการจ่ายเงินเลขที่ {voucher_no}")

    # 2. Invoices from BIKRT3
    inv_sql = text("""
        SELECT 
            COALESCE(r."SEQRT3", 1) AS seq_no,
            TRIM(r."DEPRT3") AS dept_code,
            COALESCE(r."YARRT3", 26) AS fiscal_year,
            r."DNORT3" AS reserved_no,
            r."IDTRT3" AS reserved_date_num,
            TRIM(r."RDNRT3") AS invoice_no,
            r."RDTRT3" AS invoice_date_num,
            COALESCE(r."AMTRT3", 0) AS invoice_amount,
            COALESCE(r."AMTRT3", 0) - COALESCE(r."VAMRT3", 0) AS balance_amount,
            COALESCE(r."VAMRT3", 0) AS wht_amount
        FROM iszdta."BIKRT3" r
        WHERE r."DNORT3" = :v_no AND r."DCDRT3" = '171'
        ORDER BY r."SEQRT3" ASC
    """)
    inv_rows = db.execute(inv_sql, {"v_no": voucher_no}).mappings().fetchall()
    invoices = []
    for ir in inv_rows:
        invoices.append({
            "seq_no": int(ir["seq_no"]),
            "dept_code": ir["dept_code"] or "01",
            "fiscal_year": int(ir["fiscal_year"]),
            "reserved_no": int(ir["reserved_no"]),
            "reserved_date": _format_as400_dmy(ir["reserved_date_num"]),
            "invoice_no": ir["invoice_no"] or "",
            "invoice_date": _format_as400_dmy(ir["invoice_date_num"]),
            "invoice_amount": float(ir["invoice_amount"]),
            "balance_amount": float(ir["balance_amount"]),
            "wht_amount": float(ir["wht_amount"] or 0),
        })

    # If no lines in BIKRT3, fallback to single entry from header
    if not invoices:
        invoices.append({
            "seq_no": 1,
            "dept_code": "01",
            "fiscal_year": 26,
            "reserved_no": int(h["voucher_no"]),
            "reserved_date": _format_as400_dmy(h["voucher_date_num"]),
            "invoice_no": f"INV-{voucher_no}",
            "invoice_date": _format_as400_dmy(h["voucher_date_num"]),
            "invoice_amount": float(h["approved_amount"]),
            "balance_amount": float(h["approved_amount"]),
            "wht_amount": 0.0,
        })
    # 3. Fetch GL entries from GSKGT2 for this approved voucher (APM260)
    gl_sql = text("""
        SELECT 
            COALESCE(g."SEQGT2", 1) AS seq_no,
            TRIM(g."PFXGT2") AS prefix_code,
            CONCAT(TRIM(g."AGPGT2"), '-', TRIM(g."ASGGT2"), '-', TRIM(g."ATPGT2"), '-', TRIM(g."ARNGT2")) AS account_code,
            COALESCE(TRIM(a."TNMAC1"), TRIM(g."NARGT2"), '') AS account_name,
            TRIM(g."DCRGT2") AS debit_credit,
            COALESCE(g."AMTGT2", 0) AS amount,
            TRIM(g."NARGT2") AS narrative
        FROM iszdta."GSKGT2" g
        LEFT JOIN (
            SELECT "CMPAC1", "AGPAC1", "ASGAC1", "ATPAC1", "ARNAC1", MAX("TNMAC1") AS "TNMAC1"
            FROM iszdta."GSKAC1"
            GROUP BY "CMPAC1", "AGPAC1", "ASGAC1", "ATPAC1", "ARNAC1"
        ) a ON 
            g."CMPGT2" = a."CMPAC1" AND 
            g."AGPGT2" = a."AGPAC1" AND 
            g."ASGGT2" = a."ASGAC1" AND 
            g."ATPGT2" = a."ATPAC1" AND 
            g."ARNGT2" = a."ARNAC1"
        WHERE g."DNOGT2" = :v_no
        ORDER BY g."SEQGT2" ASC
    """)
    gl_rows = db.execute(gl_sql, {"v_no": voucher_no}).mappings().fetchall()
    gl_entries = []
    for r in gl_rows:
        dcr = (r["debit_credit"] or "D").upper()
        amt = float(r["amount"])
        pfx = r["prefix_code"] or "00-00"
        if len(pfx) == 4 and "-" not in pfx:
            pfx = f"{pfx[:2]}-{pfx[2:]}"
        desc = r["narrative"] or r["account_name"] or ""
        gl_entries.append({
            "seq_no": int(r["seq_no"]),
            "line_no": int(r["seq_no"]),
            "prefix_code": pfx,
            "account_code": r["account_code"] or "",
            "account_name": r["account_name"] or desc,
            "description": desc,
            "debit_credit": dcr,
            "amount": amt,
            "debit": amt if dcr == "D" else 0.0,
            "credit": amt if dcr == "C" else 0.0,
            "narrative": desc,
            "status": "A",
        })

    return {
        "voucher_no": int(h["voucher_no"]),
        "voucher_date": _format_as400_dmy(h["voucher_date_num"]),
        "due_date": _format_as400_dmy(h["due_date_num"]) if h["due_date_num"] else _format_as400_dmy(h["voucher_date_num"]),
        "vendor_code": h["vendor_code"] or "",
        "payee_name": h["payee_name"] or "",
        "tax_id": h["tax_id"] or "",
        "address1": h["address1"] or "",
        "address2": h["address2"] or "",
        "bank_code": h["bank_code"] or "SCB",
        "bank_name": h["bank_name"] or "CU-ไทยพาณิชย์ 523-3-03824",
        "payin_type": h["payin_type"] or "L",
        "approved_amount": float(h["approved_amount"]),
        "narrative": h["narrative"] or "",
        "invoices": invoices,
        "gl_entries": gl_entries,
    }


@router.get("/apm270c/vendors/{vendor_code}/approved-vouchers")
def get_apm270c_vendor_approved_vouchers(
    vendor_code: str,
    company: Optional[str] = "99",
    branch: Optional[str] = "00",
    voucher_no: Optional[int] = None,
    db: Session = Depends(get_db)
):
    """
    Fetch all approved payment vouchers (from APM260) and invoice lines for a given vendor ready to be paid in APM270C.
    Follows AS/400 APM270 MOVDET logic:
    Reads BIKRT3 for VNORT3 = vendor_code, DCDRT3 IN ('171', '251', '253'), TCFRT3 != 'Y', STSRT3 != 'I'.
    If no 171 detail lines, fallbacks to 176/177 headers.
    """
    return apm270_service.apm270_vendor_approved_vouchers(
        vendor_code=vendor_code, company=company, branch=branch, voucher_no=voucher_no, db=db
    )
    clean_vno = vendor_code.strip()

    # 1. Fetch vendor master data
    v_sql = text("""
        SELECT 
            TRIM(m1."TNMVM1") AS vendor_name,
            TRIM(m1."TA1VM1") AS address1,
            TRIM(m1."TA2VM1") AS address2,
            TRIM(m3."TAXVM3") AS tax_id,
            TRIM(m3."BNKVM3") AS bank_code,
            COALESCE(TRIM(bk."TNMCDE"), TRIM(m3."BNKVM3")) AS bank_name
        FROM iszdta."BIKVM1" m1
        LEFT JOIN iszdta."BIKVM3" m3 ON TRIM(m1."VNOVM1") = TRIM(m3."VNOVM3")
        LEFT JOIN iszdta."BIKCDE" bk ON bk."CIDCDE" = 'BK' AND TRIM(bk."CNOCDE") = TRIM(m3."BNKVM3")
        WHERE TRIM(m1."VNOVM1") = :vno
        LIMIT 1
    """)
    v_row = db.execute(v_sql, {"vno": clean_vno}).mappings().fetchone()
    vendor_name = (v_row["vendor_name"] if v_row and v_row["vendor_name"] else "").strip()
    address1 = (v_row["address1"] if v_row and v_row["address1"] else "").strip()
    address2 = (v_row["address2"] if v_row and v_row["address2"] else "").strip()
    tax_id = (v_row["tax_id"] if v_row and v_row["tax_id"] else "").strip()
    bank_code = (v_row["bank_code"] if v_row and v_row["bank_code"] else "").strip()
    bank_name = (v_row["bank_name"] if v_row and v_row["bank_name"] else "").strip()

    # 2. Query approved vouchers (DCDRT3 IN ('171', '251', '253'))
    v_cond = [
        "TRIM(r.\"VNORT3\") = :vno",
        "COALESCE(r.\"TCFRT3\", 'N') != 'Y'",
        "COALESCE(r.\"STSRT3\", 'A') != 'I'"
    ]
    params: Dict[str, Any] = {"vno": clean_vno}

    if voucher_no:
        v_cond.append("r.\"DNORT3\" = :v_no")
        params["v_no"] = voucher_no

    inv_cond = v_cond + ["r.\"DCDRT3\" IN ('171', '251', '253')"]
    inv_sql = text(f"""
        SELECT 
            COALESCE(r."SEQRT3", 1) AS seq_no,
            TRIM(r."DEPRT3") AS dept_code,
            COALESCE(r."YARRT3", 26) AS fiscal_year,
            r."DNORT3" AS reserved_no,
            r."IDTRT3" AS reserved_date_num,
            TRIM(r."RDNRT3") AS invoice_no,
            r."RDTRT3" AS invoice_date_num,
            COALESCE(r."AMTRT3", 0) AS invoice_amount,
            COALESCE(r."VAMRT3", 0) AS wht_amount,
            COALESCE(r."AMTRT3", 0) - COALESCE(r."VAMRT3", 0) AS balance_amount,
            TRIM(r."BAKRT3") AS bank_code,
            TRIM(r."PINRT3") AS payin_type,
            TRIM(r."NARRT3") AS narrative
        FROM iszdta."BIKRT3" r
        WHERE {" AND ".join(inv_cond)}
        ORDER BY r."DNORT3" ASC, r."SEQRT3" ASC
    """)
    inv_rows = db.execute(inv_sql, params).mappings().fetchall()

    invoices = []
    voucher_set = set()
    approved_vouchers = []
    total_invoice_amt = 0.0
    total_wht_amt = 0.0
    total_balance_amt = 0.0
    default_bank = bank_code
    default_bank_name = bank_name
    default_payin = "L"

    for idx, ir in enumerate(inv_rows, 1):
        v_no = int(ir["reserved_no"])
        inv_amt = float(ir["invoice_amount"])
        wht_amt = float(ir["wht_amount"])
        bal_amt = float(ir["balance_amount"])
        total_invoice_amt += inv_amt
        total_wht_amt += wht_amt
        total_balance_amt += bal_amt

        if ir["bank_code"]:
            default_bank = ir["bank_code"]
        if ir["payin_type"]:
            default_payin = ir["payin_type"]

        if v_no not in voucher_set:
            voucher_set.add(v_no)
            approved_vouchers.append({
                "voucher_no": v_no,
                "voucher_date": _format_as400_dmy(ir["reserved_date_num"]),
                "amount": inv_amt,
                "net_amount": bal_amt
            })

        invoices.append({
            "seq_no": idx,
            "dept_code": ir["dept_code"] or "01",
            "fiscal_year": int(ir["fiscal_year"]),
            "reserved_no": v_no,
            "reserved_date": _format_as400_dmy(ir["reserved_date_num"]),
            "invoice_no": ir["invoice_no"] or f"INV-{v_no}",
            "invoice_date": _format_as400_dmy(ir["invoice_date_num"]) if ir["invoice_date_num"] else _format_as400_dmy(ir["reserved_date_num"]),
            "invoice_amount": inv_amt,
            "balance_amount": bal_amt,
            "wht_amount": wht_amt
        })

    # If no 171 detail lines, check for 176 / 177 header lines in BIKRT3
    if not invoices:
        hdr_cond = v_cond + ["r.\"DCDRT3\" IN ('176', '177')"]
        hdr_sql = text(f"""
            SELECT 
                r."DNORT3" AS reserved_no,
                r."IDTRT3" AS reserved_date_num,
                r."DDTRT3" AS due_date_num,
                COALESCE(r."AMTRT3", 0) AS invoice_amount,
                COALESCE(r."VAMRT3", 0) AS wht_amount,
                COALESCE(r."AMTRT3", 0) - COALESCE(r."VAMRT3", 0) AS balance_amount,
                TRIM(r."BAKRT3") AS bank_code,
                TRIM(r."PINRT3") AS payin_type,
                TRIM(r."NARRT3") AS narrative
            FROM iszdta."BIKRT3" r
            WHERE {" AND ".join(hdr_cond)}
            ORDER BY r."DNORT3" ASC
        """)
        hdr_rows = db.execute(hdr_sql, params).mappings().fetchall()
        for idx, hr in enumerate(hdr_rows, 1):
            v_no = int(hr["reserved_no"])
            inv_amt = float(hr["invoice_amount"])
            wht_amt = float(hr["wht_amount"])
            bal_amt = float(hr["balance_amount"])
            total_invoice_amt += inv_amt
            total_wht_amt += wht_amt
            total_balance_amt += bal_amt

            if hr["bank_code"]:
                default_bank = hr["bank_code"]
            if hr["payin_type"]:
                default_payin = hr["payin_type"]

            approved_vouchers.append({
                "voucher_no": v_no,
                "voucher_date": _format_as400_dmy(hr["reserved_date_num"]),
                "amount": inv_amt,
                "net_amount": bal_amt
            })
            invoices.append({
                "seq_no": idx,
                "dept_code": "01",
                "fiscal_year": 26,
                "reserved_no": v_no,
                "reserved_date": _format_as400_dmy(hr["reserved_date_num"]),
                "invoice_no": f"INV-{v_no}",
                "invoice_date": _format_as400_dmy(hr["reserved_date_num"]),
                "invoice_amount": inv_amt,
                "balance_amount": bal_amt,
                "wht_amount": wht_amt
            })

    if default_bank and not default_bank_name:
        bk_row = db.execute(text("""
            SELECT TRIM("TNMCDE") AS bank_name
            FROM iszdta."BIKCDE"
            WHERE "CIDCDE" = 'BK' AND TRIM("CNOCDE") = :b_code
            LIMIT 1
        """), {"b_code": default_bank}).mappings().fetchone()
        if bk_row and bk_row["bank_name"]:
            default_bank_name = bk_row["bank_name"].strip()

    # 3. Fetch GL entries from GSKGT2 for all approved vouchers to serve as templates
    gl_templates: Dict[int, List[Dict[str, Any]]] = {}
    all_v_nos = list({int(v["voucher_no"]) for v in approved_vouchers if v.get("voucher_no")})
    if all_v_nos:
        gt_sql = text("""
            SELECT 
                g."DNOGT2" AS voucher_no,
                COALESCE(g."SEQGT2", 1) AS seq_no,
                TRIM(g."PFXGT2") AS prefix_code,
                CONCAT(TRIM(g."AGPGT2"), '-', TRIM(g."ASGGT2"), '-', TRIM(g."ATPGT2"), '-', TRIM(g."ARNGT2")) AS account_code,
                COALESCE(TRIM(a."TNMAC1"), TRIM(g."NARGT2"), '') AS account_name,
                TRIM(g."DCRGT2") AS debit_credit,
                COALESCE(g."AMTGT2", 0) AS amount,
                TRIM(g."NARGT2") AS narrative
            FROM iszdta."GSKGT2" g
            LEFT JOIN (
                SELECT "CMPAC1", "AGPAC1", "ASGAC1", "ATPAC1", "ARNAC1", MAX("TNMAC1") AS "TNMAC1"
                FROM iszdta."GSKAC1"
                GROUP BY "CMPAC1", "AGPAC1", "ASGAC1", "ATPAC1", "ARNAC1"
            ) a ON 
                g."CMPGT2" = a."CMPAC1" AND 
                g."AGPGT2" = a."AGPAC1" AND 
                g."ASGGT2" = a."ASGAC1" AND 
                g."ATPGT2" = a."ATPAC1" AND 
                g."ARNGT2" = a."ARNAC1"
            WHERE g."DNOGT2" IN :v_nos
            ORDER BY g."DNOGT2" ASC, g."SEQGT2" ASC
        """)
        gt_rows = db.execute(gt_sql, {"v_nos": tuple(all_v_nos)}).mappings().fetchall()
        for r in gt_rows:
            v_key = int(r["voucher_no"])
            if v_key not in gl_templates:
                gl_templates[v_key] = []
            dcr = (r["debit_credit"] or "D").upper()
            amt = float(r["amount"])
            pfx = r["prefix_code"] or "00-00"
            if len(pfx) == 4 and "-" not in pfx:
                pfx = f"{pfx[:2]}-{pfx[2:]}"
            desc = r["narrative"] or r["account_name"] or ""
            gl_templates[v_key].append({
                "seq_no": int(r["seq_no"]),
                "prefix_code": pfx,
                "account_code": r["account_code"] or "",
                "account_name": r["account_name"] or desc,
                "description": desc,
                "debit_credit": dcr,
                "amount": amt,
                "narrative": desc,
            })

    return {
        "vendor_code": clean_vno,
        "vendor_name": vendor_name,
        "tax_id": tax_id,
        "address1": address1,
        "address2": address2,
        "bank_code": default_bank or "SCB",
        "bank_name": default_bank_name or "CU-ไทยพาณิชย์ 523-3-03824-6",
        "payin_type": default_payin,
        "approved_vouchers": approved_vouchers,
        "invoices": invoices,
        "gl_templates": gl_templates,
        "total_amount": round(total_invoice_amt, 2),
        "total_wht": round(total_wht_amt, 2),
        "net_amount": round(total_balance_amt, 2)
    }



@router.get("/apm270c/next-voucher-no")
def get_apm270c_next_voucher_no(
    company: Optional[str] = "99",
    branch: Optional[str] = "00",
    date: Optional[str] = None,
    db: Session = Depends(get_db)
):
    """Fetch next Payment Voucher No from BIKNB1 (Doc Code 402/403)"""
    next_no = get_next_biknb1_doc_no(
        db=db,
        doc_code="402",
        company_code=company or "99",
        branch_code=branch or "00",
        doc_date=date,
        commit_increment=False
    )
    return {"success": True, "next_voucher_no": next_no}


@router.get("/apm270c/payments")
def get_apm270c_payments(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=1000),
    company: Optional[str] = None,
    branch: Optional[str] = None,
    bank: Optional[str] = None,
    status: Optional[str] = "all",  # 'A', 'I', 'all'
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    search: Optional[str] = None,
    db: Session = Depends(get_db)
):
    """List official payment vouchers from BIKRT1 grouped by voucher (DNORT1) with gross, net, wht, and approval ref"""
    return apm270_service.apm270_list_payments(
        page=page, page_size=page_size, company=company, branch=branch,
        bank=bank, status=status, date_from=date_from, date_to=date_to, search=search, db=db
    )
    conditions = ["1=1"]
    params: Dict[str, Any] = {}

    if company and company != "ALL":
        conditions.append("company_code = :company")
        params["company"] = company.strip()
    if branch and branch != "ALL":
        conditions.append("branch_code = :branch")
        params["branch"] = branch.strip()
    if bank and bank != "ALL":
        conditions.append("bank_code = :bank")
        params["bank"] = bank.strip()

    if status == "A":
        conditions.append("status = 'A'")
    elif status == "I":
        conditions.append("status = 'I'")

    if date_from:
        d_from_num = _parse_dmy_to_yymmdd(date_from)
        if d_from_num:
            conditions.append("payment_date_num >= :date_from")
            params["date_from"] = d_from_num

    if date_to:
        d_to_num = _parse_dmy_to_yymmdd(date_to)
        if d_to_num:
            conditions.append("payment_date_num <= :date_to")
            params["date_to"] = d_to_num

    if search:
        conditions.append("""(
            CAST(payment_no AS TEXT) ILIKE :search
            OR CAST(ref_approval_no AS TEXT) ILIKE :search
            OR ref_invoices ILIKE :search
            OR vendor_code ILIKE :search
            OR vendor_name ILIKE :search
            OR narrative ILIKE :search
            OR bank_name ILIKE :search
            OR cheque_no ILIKE :search
        )""")
        params["search"] = f"%{search.strip()}%"

    where_clause = " AND ".join(conditions)

    # Master voucher CTE aggregating payment vouchers (171, 251, 253, 254) and approval (176)
    cte_sql = """
        WITH voucher_summary AS (
            SELECT 
                TRIM(r."CMPRT1") AS company_code,
                TRIM(r."BRNRT1") AS branch_code,
                r."DNORT1" AS payment_no,
                MAX(r."IDTRT1") AS payment_date_num,
                MAX(COALESCE(r."STSRT1", 'A')) AS status,
                TRIM(r."VNORT1") AS vendor_code,
                MAX(COALESCE(NULLIF(TRIM(v."TNMVM1"), ''), NULLIF(TRIM(r."NARRT1"), ''), TRIM(r."VNORT1"))) AS vendor_name,
                TRIM(r."BAKRT1") AS bank_code,
                COALESCE(MAX(TRIM(bk."TNMCDE")), TRIM(r."BAKRT1"), 'SCB') AS bank_name,
                COALESCE(
                    NULLIF(MAX(TRIM(r."NOTRT1")), ''),
                    NULLIF(MAX(TRIM(ym2."NTEYM2")), '')
                ) AS cheque_no,
                MAX(ym2."RDTYM2") AS cheque_date_num,
                COALESCE(
                    NULLIF(MAX(r."RSDRT1"), 0),
                    MAX(rt3."DNORT3")
                ) AS ref_approval_no,
                STRING_AGG(DISTINCT NULLIF(TRIM(r."RDNRT1"), ''), ', ') AS ref_invoices,
                MAX(TRIM(r."NARRT1")) AS narrative,
                MAX(TRIM(r."RRCRT1")) AS cash_receipt_no,
                MAX(COALESCE(TRIM(r."PINRT1"), 'L')) AS payin_type,
                MAX(r."PTPRT1") AS payment_type,
                COALESCE(
                    NULLIF(SUM(CASE WHEN TRIM(r."DCDRT1") IN ('171', '251', '253', '254') THEN r."AMTRT1" ELSE 0 END), 0),
                    SUM(r."AMTRT1"),
                    0
                ) AS gross_amount,
                COALESCE(
                    NULLIF(SUM(CASE WHEN TRIM(r."DCDRT1") IN ('176', '171', '251', '253', '254') THEN r."AMTRT1" ELSE 0 END), 0),
                    SUM(r."AMTRT1"),
                    0
                ) AS net_amount
            FROM iszdta."BIKRT1" r
            LEFT JOIN iszdta."BIKVM1" v ON TRIM(r."VNORT1") = TRIM(v."VNOVM1")
            LEFT JOIN iszdta."BIKCDE" bk ON bk."CIDCDE" = 'BK' AND TRIM(bk."CNOCDE") = TRIM(r."BAKRT1")
            LEFT JOIN (
                SELECT DISTINCT ON ("DNOYM2")
                    "DNOYM2",
                    TRIM("NTEYM2") AS "NTEYM2",
                    "RDTYM2"
                FROM iszdta."BIKYM2"
                ORDER BY "DNOYM2", "SEQYM2" ASC
            ) ym2 ON r."DNORT1" = ym2."DNOYM2"
            LEFT JOIN iszdta."BIKRT3" rt3 ON ((r."DNORT1" = rt3."RGDRT3") OR (COALESCE(r."RSDRT1", 0) > 0 AND r."RSDRT1" = rt3."DNORT3")) AND rt3."DCDRT3" = '176'
            GROUP BY r."CMPRT1", r."BRNRT1", r."DNORT1", r."VNORT1", r."BAKRT1"
        )
    """

    count_sql = text(f"""
        {cte_sql}
        SELECT 
            COUNT(*) AS total_count,
            COUNT(CASE WHEN status = 'A' THEN 1 END) AS active_count,
            COUNT(CASE WHEN status = 'I' THEN 1 END) AS cancelled_count,
            COALESCE(SUM(net_amount), 0) AS total_amt
        FROM voucher_summary
        WHERE {where_clause}
    """)
    totals = db.execute(count_sql, params).mappings().fetchone()
    total_count = int(totals["total_count"] if totals else 0)
    active_count = int(totals["active_count"] if totals else 0)
    cancelled_count = int(totals["cancelled_count"] if totals else 0)
    total_amt = float(totals["total_amt"] if totals else 0)

    # Distinct banks list for filter from voucher_summary
    bank_sql = text(f"""
        {cte_sql}
        SELECT DISTINCT bank_code AS code, bank_name AS name, COUNT(*) AS count
        FROM voucher_summary
        WHERE bank_code IS NOT NULL AND bank_code != ''
        GROUP BY bank_code, bank_name
        ORDER BY bank_code ASC
    """)
    bank_rows = db.execute(bank_sql).mappings().fetchall()
    banks = [{"code": br["code"], "name": br["name"], "count": int(br["count"])} for br in bank_rows]

    offset = (page - 1) * page_size
    params["limit"] = page_size
    params["offset"] = offset

    data_sql = text(f"""
        {cte_sql}
        SELECT *
        FROM voucher_summary
        WHERE {where_clause}
        ORDER BY payment_no DESC NULLS LAST, payment_date_num DESC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(data_sql, params).mappings().fetchall()
    items = []
    for r in rows:
        gross = float(r["gross_amount"] or 0)
        net = float(r["net_amount"] or 0)
        wht = max(0.0, round(gross - net, 2))
        chq = str(r["cheque_no"] or "").strip()
        ref_app = str(r["ref_approval_no"] or "").strip()
        ref_inv = str(r["ref_invoices"] or "").strip()
        items.append({
            "status": r["status"] or "A",
            "company_code": r["company_code"] or "99",
            "branch_code": r["branch_code"] or "00",
            "doc_code": "171",
            "payment_no": int(r["payment_no"]),
            "payment_date": _format_as400_dmy(r["payment_date_num"]),
            "payment_date_num": int(r["payment_date_num"] or 0),
            "payment_date_formatted": _format_as400_dmy(r["payment_date_num"]),
            "ref_approval_no": ref_app,
            "ref_voucher_no": ref_app or ref_inv,
            "ref_invoice_no": ref_inv,
            "vendor_code": r["vendor_code"] or "",
            "payee_code": r["vendor_code"] or "",
            "vendor_name": r["vendor_name"] or "",
            "payee_name": r["vendor_name"] or "",
            "cash_receipt_no": r["cash_receipt_no"] or "",
            "payin_type": r["payin_type"] or "L",
            "gross_amount": gross,
            "wht_amount": wht,
            "net_amount": net,
            "amount": net,
            "total_amount": gross or net,
            "total_tax": wht,
            "bank_code": r["bank_code"] or "",
            "bank_name": r["bank_name"] or "",
            "cheque_no": chq,
            "cheque_date": _format_as400_dmy(r["cheque_date_num"]) if r.get("cheque_date_num") else "",
            "cheque_date_formatted": _format_as400_dmy(r["cheque_date_num"]) if r.get("cheque_date_num") else "",
            "narrative": r["narrative"] or "",
            "payment_type": r["payment_type"] or "3",
        })

    return {
        "items": items,
        "total": total_count,
        "active_count": active_count,
        "cancelled_count": cancelled_count,
        "page": page,
        "page_size": page_size,
        "total_pages": (total_count + page_size - 1) // page_size if page_size > 0 else 1,
        "total_amount_sum": total_amt,
        "banks": banks,
    }


@router.get("/apm270c/payments/{payment_no}")
def get_apm270c_payment_detail(
    payment_no: int,
    doc_code: Optional[str] = Query(None),
    branch_code: Optional[str] = Query(None),
    company_code: Optional[str] = Query(None),
    db: Session = Depends(get_db)
):
    """Fetch complete detail of a Payment Voucher including Invoices and GL Entries with composite key support"""
    return apm270_service.apm270_payment_detail(
        payment_no=payment_no, doc_code=doc_code, branch_code=branch_code, company_code=company_code, db=db
    )
    conditions = ["r.\"DNORT1\" = :p_no"]
    params: Dict[str, Any] = {"p_no": payment_no}

    if branch_code and isinstance(branch_code, str) and branch_code != "ALL":
        conditions.append("TRIM(r.\"BRNRT1\") = :branch_code")
        params["branch_code"] = branch_code.strip()
    if company_code and isinstance(company_code, str) and company_code != "ALL":
        conditions.append("TRIM(r.\"CMPRT1\") = :company_code")
        params["company_code"] = company_code.strip()

    where_clause = " AND ".join(conditions)

    h_sql = text(f"""
        SELECT 
            MAX(COALESCE(r."STSRT1", 'A')) AS status,
            TRIM(r."CMPRT1") AS company_code,
            TRIM(r."BRNRT1") AS branch_code,
            '171' AS doc_code,
            r."DNORT1" AS payment_no,
            MAX(r."IDTRT1") AS payment_date_num,
            COALESCE(
                NULLIF(MAX(r."RSDRT1"), 0),
                MAX(rt3."DNORT3")
            ) AS ref_approval_no,
            STRING_AGG(DISTINCT NULLIF(TRIM(r."RDNRT1"), ''), ', ') AS ref_invoice_no,
            TRIM(r."VNORT1") AS vendor_code,
            MAX(COALESCE(NULLIF(TRIM(v."TNMVM1"), ''), NULLIF(TRIM(r."NARRT1"), ''), TRIM(r."VNORT1"))) AS vendor_name,
            MAX(COALESCE(TRIM(v3."TAXVM3"), '')) AS tax_id,
            MAX(COALESCE(TRIM(v."TA1VM1"), '')) AS address1,
            MAX(COALESCE(TRIM(v."TA2VM1"), '')) AS address2,
            TRIM(r."BAKRT1") AS bank_code,
            COALESCE(MAX(TRIM(bk."TNMCDE")), TRIM(r."BAKRT1"), 'SCB') AS bank_name,
            COALESCE(
                NULLIF(MAX(TRIM(r."NOTRT1")), ''),
                NULLIF(MAX(TRIM(ym2."NTEYM2")), '')
            ) AS cheque_no,
            MAX(ym2."RDTYM2") AS cheque_date_num,
            MAX(TRIM(r."NARRT1")) AS narrative,
            MAX(TRIM(r."RRCRT1")) AS cash_receipt_no,
            MAX(COALESCE(TRIM(r."PINRT1"), 'L')) AS payin_type,
            MAX(r."PTPRT1") AS payment_type,
            COALESCE(
                NULLIF(SUM(CASE WHEN TRIM(r."DCDRT1") IN ('171', '251', '253', '254') THEN r."AMTRT1" ELSE 0 END), 0),
                SUM(r."AMTRT1"),
                0
            ) AS gross_amount,
            COALESCE(
                NULLIF(SUM(CASE WHEN TRIM(r."DCDRT1") IN ('176', '171', '251', '253', '254') THEN r."AMTRT1" ELSE 0 END), 0),
                SUM(r."AMTRT1"),
                0
            ) AS net_amount
        FROM iszdta."BIKRT1" r
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(r."VNORT1") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKVM3" v3 ON TRIM(r."VNORT1") = TRIM(v3."VNOVM3")
        LEFT JOIN iszdta."BIKCDE" bk ON bk."CIDCDE" = 'BK' AND TRIM(bk."CNOCDE") = TRIM(r."BAKRT1")
        LEFT JOIN (
            SELECT DISTINCT ON ("DNOYM2")
                "DNOYM2",
                TRIM("NTEYM2") AS "NTEYM2",
                "RDTYM2"
            FROM iszdta."BIKYM2"
            ORDER BY "DNOYM2", "SEQYM2" ASC
        ) ym2 ON r."DNORT1" = ym2."DNOYM2"
        LEFT JOIN iszdta."BIKRT3" rt3 ON r."DNORT1" = rt3."RGDRT3" AND rt3."DCDRT3" = '176'
        WHERE {where_clause}
        GROUP BY r."CMPRT1", r."BRNRT1", r."DNORT1", r."VNORT1", r."BAKRT1"
        LIMIT 1
    """)
    h = db.execute(h_sql, params).mappings().fetchone()
    if not h:
        raise HTTPException(status_code=404, detail=f"ไม่พบใบสำคัญจ่ายเลขที่ {payment_no}")

    gross_tot = float(h["gross_amount"] or 0)
    net_tot = float(h["net_amount"] or 0)
    wht_tot = max(0.0, round(gross_tot - net_tot, 2))

    # Resolve ref_approval_no
    ref_app_raw = h["ref_approval_no"]
    ref_app_no = int(ref_app_raw) if ref_app_raw else 0
    if not ref_app_no:
        match_sql = text("""
            SELECT "DNORT3" FROM iszdta."BIKRT3"
            WHERE "RGDRT3" = :p_no AND "DCDRT3" = '176'
            UNION ALL
            SELECT "DNORT3" FROM iszdta."BIKRT3"
            WHERE TRIM("VNORT3") = :vno AND "DCDRT3" = '176'
              AND ROUND("AMTRT3" - COALESCE("VAMRT3", 0), 2) = ROUND(:net_amt, 2)
            ORDER BY "DNORT3" DESC
            LIMIT 1
        """)
        m_row = db.execute(match_sql, {
            "p_no": payment_no,
            "vno": (h["vendor_code"] or "").strip(),
            "net_amt": net_tot
        }).scalar()
        if m_row:
            ref_app_no = int(m_row)

    if ref_app_no and str(h.get("status") or "A").strip().upper() != "I":
        try:
            db.execute(text("""
                UPDATE iszdta."BIKRT1"
                SET "RSDRT1" = :ref_no, "RSCRT1" = '176'
                WHERE "DNORT1" = :p_no AND (COALESCE("RSDRT1", 0) = 0)
            """), {"ref_no": ref_app_no, "p_no": payment_no})
            db.execute(text("""
                UPDATE iszdta."BIKRT3"
                SET "RGDRT3" = :p_no, "RGCRT3" = '402', "TCFRT3" = 'Y'
                WHERE "DNORT3" = :ref_no AND (COALESCE("RGDRT3", 0) = 0)
            """), {"ref_no": ref_app_no, "p_no": payment_no})
            db.commit()
        except Exception as e:
            logger.warning(f"Auto-heal RSDRT1 failed: {e}")

    chq_sql = text("""
        SELECT TRIM("NTEYM2") AS cheque_no, "RDTYM2" AS cheque_date_num, "AMTYM2" AS amount, "PRTYM2" AS status
        FROM iszdta."BIKYM2"
        WHERE "DNOYM2" = :p_no
        ORDER BY "SEQYM2" ASC
        LIMIT 1
    """)
    chq = db.execute(chq_sql, {"p_no": payment_no}).mappings().fetchone()

    raw_chq_val = str(h.get("cheque_no") or "").strip() or (chq["cheque_no"] if chq and chq["cheque_no"] else "")
    if raw_chq_val == "0":
        raw_chq_val = ""

    # 1. Fetch Invoices from BIKRT3, fallback to BIKRT1
    invoices = []
    inv_sql = text("""
        SELECT 
            COALESCE("SEQRT3", 1) AS seq_no,
            "DNORT3" AS reserved_no,
            "IDTRT3" AS reserved_date_num,
            TRIM("RDNRT3") AS invoice_no,
            "RDTRT3" AS invoice_date_num,
            TRIM("DEPRT3") AS department,
            COALESCE("AMTRT3", 0) AS invoice_amount,
            COALESCE("VAMRT3", 0) AS wht_amount,
            COALESCE("AMTRT3", 0) - COALESCE("VAMRT3", 0) AS net_amount,
            TRIM("NARRT3") AS narrative,
            "DCDRT3" AS doc_code
        FROM iszdta."BIKRT3"
        WHERE "RGDRT3" = :p_no
           OR (:ref_app_no > 0 AND "DNORT3" = :ref_app_no)
        ORDER BY "SEQRT3" ASC
    """)
    rt3_rows = db.execute(inv_sql, {"p_no": payment_no, "ref_app_no": ref_app_no}).mappings().fetchall()
    
    # If we have line items (DCDRT3 = '171'), prefer them over header summary (DCDRT3 = '176')
    line_171_rows = [ir for ir in rt3_rows if str(ir.get("doc_code", "")).strip() == '171']
    target_rows = line_171_rows if line_171_rows else rt3_rows

    for ir in target_rows:
        inv_amt = float(ir["invoice_amount"])
        w_amt = float(ir["wht_amount"])
        n_amt = float(ir["net_amount"])
        invoices.append({
            "selected": True,
            "seq_no": int(ir["seq_no"]),
            "reserved_no": int(ir["reserved_no"]) if ir.get("reserved_no") else ref_app_no,
            "reserved_date": _format_as400_dmy(ir.get("reserved_date_num")),
            "invoice_no": ir["invoice_no"] or "",
            "invoice_date": _format_as400_dmy(ir["invoice_date_num"]),
            "department": ir["department"] or "00",
            "invoice_amount": inv_amt,
            "balance_amount": n_amt,
            "amount_to_pay": inv_amt,
            "wht_amount": w_amt,
            "net_amount": n_amt,
            "narrative": ir["narrative"] or "",
        })

    if not invoices:
        rt1_inv_sql = text("""
            SELECT 
                COALESCE("SEQRT1", 1) AS seq_no,
                TRIM("RDNRT1") AS invoice_no,
                "IDTRT1" AS invoice_date_num,
                TRIM("DEPRT1") AS department,
                COALESCE("AMTRT1", 0) AS invoice_amount,
                TRIM("NARRT1") AS narrative
            FROM iszdta."BIKRT1"
            WHERE "DNORT1" = :p_no AND TRIM("DCDRT1") = '171'
            ORDER BY "SEQRT1" ASC
        """)
        rt1_rows = db.execute(rt1_inv_sql, {"p_no": payment_no}).mappings().fetchall()
        for idx, ir in enumerate(rt1_rows):
            amt = float(ir["invoice_amount"])
            line_wht = wht_tot if len(rt1_rows) == 1 else 0.0
            invoices.append({
                "selected": True,
                "seq_no": int(ir["seq_no"]) if ir["seq_no"] else idx + 1,
                "reserved_no": ref_app_no if ref_app_no > 0 else None,
                "invoice_no": ir["invoice_no"] or f"INV-{payment_no}",
                "invoice_date": _format_as400_dmy(ir["invoice_date_num"]),
                "department": ir["department"] or "00",
                "invoice_amount": amt,
                "balance_amount": amt - line_wht,
                "amount_to_pay": amt,
                "wht_amount": line_wht,
                "net_amount": amt - line_wht,
                "narrative": ir["narrative"] or h["narrative"] or "",
            })

    if not invoices:
        invoices.append({
            "selected": True,
            "seq_no": 1,
            "reserved_no": ref_app_no if ref_app_no > 0 else None,
            "invoice_no": h["ref_invoice_no"] or f"PV-{payment_no}",
            "invoice_date": _format_as400_dmy(h["payment_date_num"]),
            "department": "00",
            "invoice_amount": gross_tot,
            "balance_amount": net_tot,
            "amount_to_pay": gross_tot,
            "wht_amount": wht_tot,
            "net_amount": net_tot,
            "narrative": h["narrative"] or "",
        })

    # Collect distinct referenced voucher numbers
    referenced_voucher_nos = []
    for inv in invoices:
        v_no = inv.get("reserved_no")
        if v_no and isinstance(v_no, int) and v_no > 0 and v_no not in referenced_voucher_nos:
            referenced_voucher_nos.append(v_no)
    if not referenced_voucher_nos and ref_app_no > 0:
        referenced_voucher_nos.append(ref_app_no)
    if not referenced_voucher_nos:
        referenced_voucher_nos.append(payment_no)

    # 2. Fetch GL entries:
    # Per AS/400 APM270C standard (Rule 47):
    # Primary source: iszdta."GSKGT1" with DCDGT1 = '402' and DNOGT1 = payment_no
    gl1_sql = text("""
        SELECT 
            COALESCE(g."SEQGT1", 1) AS seq_no,
            TRIM(g."PFXGT1") AS prefix_code,
            CONCAT(TRIM(g."AGPGT1"), '-', TRIM(g."ASGGT1"), '-', TRIM(g."ATPGT1"), '-', TRIM(g."ARNGT1")) AS account_code,
            COALESCE(TRIM(a."TNMAC1"), TRIM(g."NARGT1"), '') AS account_name,
            TRIM(g."DCRGT1") AS debit_credit,
            COALESCE(g."AMTGT1", 0) AS amount,
            TRIM(g."NARGT1") AS narrative
        FROM iszdta."GSKGT1" g
        LEFT JOIN (
            SELECT "CMPAC1", "AGPAC1", "ASGAC1", "ATPAC1", "ARNAC1", MAX("TNMAC1") AS "TNMAC1"
            FROM iszdta."GSKAC1"
            GROUP BY "CMPAC1", "AGPAC1", "ASGAC1", "ATPAC1", "ARNAC1"
        ) a ON 
            g."CMPGT1" = a."CMPAC1" AND 
            g."AGPGT1" = a."AGPAC1" AND 
            g."ASGGT1" = a."ASGAC1" AND 
            g."ATPGT1" = a."ATPAC1" AND 
            g."ARNGT1" = a."ARNAC1"
        WHERE g."DNOGT1" = :p_no AND g."DCDGT1" = '402' AND COALESCE(g."STSGT1", 'A') != 'C'
        ORDER BY g."SEQGT1" ASC
    """)
    gl_rows = db.execute(gl1_sql, {"p_no": payment_no}).mappings().fetchall()

    # Fallback: if not yet posted to GSKGT1, fetch from referenced approval vouchers (GSKGT2 / DCDGT2 = '400')
    if not gl_rows and referenced_voucher_nos:
        gl2_sql = text("""
            SELECT 
                COALESCE(g."SEQGT2", 1) AS seq_no,
                g."DNOGT2" AS voucher_no,
                TRIM(g."PFXGT2") AS prefix_code,
                CONCAT(TRIM(g."AGPGT2"), '-', TRIM(g."ASGGT2"), '-', TRIM(g."ATPGT2"), '-', TRIM(g."ARNGT2")) AS account_code,
                COALESCE(TRIM(a."TNMAC1"), TRIM(g."NARGT2"), '') AS account_name,
                TRIM(g."DCRGT2") AS debit_credit,
                COALESCE(g."AMTGT2", 0) AS amount,
                TRIM(g."NARGT2") AS narrative
            FROM iszdta."GSKGT2" g
            LEFT JOIN (
                SELECT "CMPAC1", "AGPAC1", "ASGAC1", "ATPAC1", "ARNAC1", MAX("TNMAC1") AS "TNMAC1"
                FROM iszdta."GSKAC1"
                GROUP BY "CMPAC1", "AGPAC1", "ASGAC1", "ATPAC1", "ARNAC1"
            ) a ON 
                g."CMPGT2" = a."CMPAC1" AND 
                g."AGPGT2" = a."AGPAC1" AND 
                g."ASGGT2" = a."ASGAC1" AND 
                g."ATPGT2" = a."ATPAC1" AND 
                g."ARNGT2" = a."ARNAC1"
            WHERE g."DNOGT2" = ANY(:v_nos) AND g."DCDGT2" = '400' AND COALESCE(g."STSGT2", 'A') != 'C'
            ORDER BY g."DNOGT2" ASC, g."SEQGT2" ASC
        """)
        gl_rows = db.execute(gl2_sql, {"v_nos": referenced_voucher_nos}).mappings().fetchall()

    gl_entries = []
    for idx, r in enumerate(gl_rows):
        dcr = (r["debit_credit"] or "D").upper()
        amt = float(r["amount"])
        pfx = r["prefix_code"] or "00-00"
        if len(pfx) == 4 and "-" not in pfx:
            pfx = f"{pfx[:2]}-{pfx[2:]}"
        desc = r["narrative"] or r["account_name"] or ""
        gl_entries.append({
            "seq_no": idx + 1,
            "line_no": idx + 1,
            "prefix_code": pfx,
            "account_code": r["account_code"] or "",
            "account_name": r["account_name"] or desc,
            "description": desc,
            "debit_credit": dcr,
            "amount": amt,
            "debit": amt if dcr == "D" else 0.0,
            "credit": amt if dcr == "C" else 0.0,
            "cheque_no": raw_chq_val if dcr == "C" and ("0-2-" in (r["account_code"] or "") or "1-1-" in (r["account_code"] or "")) else "",
            "narrative": desc,
            "status": "A",
        })


    resolved_chq_no = (chq["cheque_no"] if chq and chq["cheque_no"] else "") or str(h["cheque_no"] or "").strip()
    if resolved_chq_no == "0":
        resolved_chq_no = ""

    resolved_chq_date = ""
    if chq and chq["cheque_date_num"]:
        resolved_chq_date = _format_as400_dmy(chq["cheque_date_num"])
    elif h.get("cheque_date_num"):
        resolved_chq_date = _format_as400_dmy(h["cheque_date_num"])

    ref_app_str = str(ref_app_no) if ref_app_no > 0 else (str(h["ref_approval_no"]) if h["ref_approval_no"] is not None else "")
    primary_inv_no = invoices[0]["invoice_no"] if invoices and invoices[0]["invoice_no"] else (h["ref_invoice_no"] or "")
    header = {
        "status": h["status"] or "A",
        "company_code": h["company_code"] or "99",
        "branch_code": h["branch_code"] or "00",
        "doc_code": "171",
        "payment_no": int(h["payment_no"]),
        "payment_date": _format_as400_dmy(h["payment_date_num"]),
        "payment_date_num": int(h["payment_date_num"] or 0),
        "ref_approval_no": ref_app_str,
        "ref_voucher_no": ref_app_str or primary_inv_no,
        "ref_invoice_no": primary_inv_no,
        "vendor_code": h["vendor_code"] or "",
        "vendor_name": h["vendor_name"] or "",
        "payee_name": h["vendor_name"] or "",
        "tax_id": h["tax_id"] or "",
        "address1": h["address1"] or "",
        "address2": h["address2"] or "",
        "cash_receipt_no": h["cash_receipt_no"] or "",
        "payin_type": h["payin_type"] or "L",
        "payment_type": h["payment_type"] or "3",
        "bank_code": h["bank_code"] or "",
        "bank_name": h["bank_name"] or "",
        "cheque_no": resolved_chq_no,
        "cheque_date": resolved_chq_date,
        "gross_amount": gross_tot or net_tot,
        "amount": gross_tot or net_tot,
        "total_amount": gross_tot or net_tot,
        "wht_amount": wht_tot,
        "net_amount": net_tot,
        "narrative": h["narrative"] or "",
    }

    # If no GL entries found in GSKGT2, auto-generate balanced entries matching APM260 approval voucher standard
    if not gl_entries:
        gl_entries.append({
            "seq_no": 1,
            "line_no": 1,
            "prefix_code": "00-01",
            "account_code": "5-3-01-00",
            "account_name": "เจ้าหนี้การค้า",
            "description": "เจ้าหนี้การค้า",
            "debit_credit": "D",
            "amount": gross_tot or net_tot,
            "debit": gross_tot or net_tot,
            "credit": 0.0,
            "cheque_no": "",
            "narrative": "เจ้าหนี้การค้า",
            "status": "A",
        })
        if wht_tot > 0:
            mdl_code = (header.get("tax_model") or "B").strip().upper()
            wht_acc_map = {"A": "5-8-02-00", "B": "5-8-03-00", "C": "5-8-01-00", "D": "5-8-04-00"}
            wht_acc_name_map = {
                "A": "ภาษีหัก ณ.ที่จ่าย (ภงด.3)",
                "B": "ภาษีหัก ณ.ที่จ่าย (ภงด.53)",
                "C": "ภาษีหัก ณ ที่จ่าย (ภงด.1)",
                "D": "ภาษีหัก ณ ที่จ่าย (ภงด.2)",
            }
            gl_entries.append({
                "seq_no": 2,
                "line_no": 2,
                "prefix_code": "00-00",
                "account_code": wht_acc_map.get(mdl_code, "5-8-03-00"),
                "account_name": wht_acc_name_map.get(mdl_code, "ภาษีหัก ณ.ที่จ่าย (ภงด.53)"),
                "description": wht_acc_name_map.get(mdl_code, "ภาษีหัก ณ.ที่จ่าย (ภงด.53)"),
                "debit_credit": "C",
                "amount": wht_tot,
                "debit": 0.0,
                "credit": wht_tot,
                "cheque_no": "",
                "narrative": wht_acc_name_map.get(mdl_code, "ภาษีหัก ณ.ที่จ่าย (ภงด.53)"),
                "status": "A",
            })
        bk_va1 = db.execute(
            text("""SELECT "VA1CDE" FROM iszdta."BIKCDE" WHERE "CIDCDE" = 'BK' AND TRIM("CNOCDE") = :bk LIMIT 1"""),
            {"bk": (header.get("bank_code") or "").strip()},
        ).scalar()
        bk_acc = _format_bikcde_va1_acc(bk_va1) or "0-2-13-10"
        gl_entries.append({
            "seq_no": len(gl_entries) + 1,
            "line_no": len(gl_entries) + 1,
            "prefix_code": "00-00",
            "account_code": bk_acc,
            "account_name": header.get("bank_name") or "C/A-ไทยพาณิชย์",
            "description": (header.get("bank_name") or "C/A-ไทยพาณิชย์")[:15],
            "debit_credit": "C",
            "amount": net_tot,
            "debit": 0.0,
            "credit": net_tot,
            "cheque_no": raw_chq,
            "narrative": (header.get("bank_name") or "C/A-ไทยพาณิชย์")[:15],
            "status": "A",
        })

    return {
        "header": header,
        "invoices": invoices,
        "gl_entries": gl_entries,
    }


@router.post("/apm270c/payments")
def create_apm270c_payment(req: APM270PaymentCreateRequest, db: Session = Depends(get_db)):
    """Create a new Payment Voucher in BIKRT1, BIKYM2, GSKGT2, and update BIKRT3 (matching AS/400 APM260/APM270 logic)"""
    return apm270_service.apm270_save_payment(req=req, db=db)
    try:
        pay_dt_num = _parse_dmy_to_yymmdd(req.payment_date) or 260101
        chq_dt_num = _parse_dmy_to_yymmdd(req.cheque_date) if req.cheque_date else pay_dt_num

        p_no = req.payment_no
        if not p_no or p_no == 0:
            p_no = get_next_biknb1_doc_no(
                db=db,
                doc_code="402",
                company_code=req.company_code or "99",
                branch_code=req.branch_code or "00",
                doc_date=req.payment_date or pay_dt_num,
                commit_increment=True
            )
        else:
            # Sync BIKNB1 to ensure sequence continuity
            year, month = parse_date_to_year_month(req.payment_date or pay_dt_num)
            col_name = f"N{month:02d}NB1"
            db.execute(text(f"""
                UPDATE iszdta."BIKNB1"
                SET "{col_name}" = GREATEST("{col_name}", :p_no)
                WHERE TRIM("CMPNB1") = :cmp AND TRIM("BRNNB1") = :brn
                  AND TRIM("DCDNB1") = '402' AND "YARNB1" = :year
            """), {
                "p_no": p_no,
                "cmp": (req.company_code or "99").strip()[:2],
                "brn": (req.branch_code or "00").strip()[:2],
                "year": year
            })

        chq_clean = (req.cheque_no or "").strip()[:15]
        bank_clean = (req.bank_code or "").strip()[:3]

        ref_app_num = 0
        if req.ref_approval_no:
            try:
                ref_app_num = int(str(req.ref_approval_no).strip())
            except (ValueError, TypeError):
                pass
        if not ref_app_num and req.voucher_no:
            try:
                ref_app_num = int(str(req.voucher_no).strip())
            except (ValueError, TypeError):
                pass
        if not ref_app_num and req.invoices:
            for inv in req.invoices:
                if getattr(inv, "reserved_no", None):
                    try:
                        ref_app_num = int(inv.reserved_no)
                        break
                    except (ValueError, TypeError):
                        pass

        ref_inv_no = ""
        if req.invoices and req.invoices[0].invoice_no:
            ref_inv_no = str(req.invoices[0].invoice_no).strip()
        elif req.voucher_no:
            ref_inv_no = str(req.voucher_no).strip()

        # Clean up existing records and revert BIKRT3 & BIKYM1 if editing/updating an existing payment voucher
        if p_no:
            # Revert BIKYM1 balance for previously deducted invoices
            prev_invs = db.execute(text("""
                SELECT TRIM("RDNRT3") AS inv_no, COALESCE("AMTRT3", 0) AS amt, TRIM("VNORT3") AS vno
                FROM iszdta."BIKRT3"
                WHERE "RGDRT3" = :p_no AND "RDNRT3" IS NOT NULL AND TRIM("RDNRT3") != ''
            """), {"p_no": p_no}).mappings().fetchall()
            for pi in prev_invs:
                if pi["inv_no"]:
                    db.execute(text("""
                        UPDATE iszdta."BIKYM1"
                        SET "BALYM1" = LEAST(COALESCE("AMTYM1", 0), COALESCE("BALYM1", 0) + :amt)
                        WHERE TRIM("VNOYM1") = :vno AND TRIM("DNOYM1") = :inv_no
                    """), {"amt": float(pi["amt"]), "vno": pi["vno"], "inv_no": pi["inv_no"]})

            db.execute(text('DELETE FROM iszdta."BIKRT1" WHERE "DNORT1" = :p_no'), {"p_no": p_no})
            db.execute(text('DELETE FROM iszdta."BIKYM2" WHERE "DNOYM2" = :p_no'), {"p_no": p_no})
            db.execute(text('DELETE FROM iszdta."GSKGT1" WHERE "DCDGT1" = \'402\' AND "DNOGT1" = :p_no'), {"p_no": p_no})
            db.execute(text('DELETE FROM iszdta."GSKGMM" WHERE "DCDGMM" = \'402\' AND "DNOGMM" = :p_no'), {"p_no": p_no})
            # Revert BIKRT3 links previously tied to this payment number so any removed vouchers return to pool
            db.execute(text("""
                UPDATE iszdta."BIKRT3"
                SET "TCFRT3" = 'N', "RGDRT3" = 0, "RGCRT3" = NULL, "RGSRT3" = 0, "NOTRT3" = '', "BAKRT3" = ''
                WHERE "RGDRT3" = :p_no
            """), {"p_no": p_no})

        # 1. Insert into BIKRT1
        ins_rt1 = text("""
            INSERT INTO iszdta."BIKRT1" (
                "STSRT1", "YARRT1", "CMPRT1", "BRNRT1", "RDCRT1", "RDNRT1", "RSQRT1",
                "RDTRT1", "VNORT1", "DEPRT1", "PTPRT1", "IDTRT1", "DCDRT1", "DNORT1",
                "SEQRT1", "AMTRT1", "BAKRT1", "NOTRT1", "RGCRT1", "RGDRT1", "RGSRT1", "TCFRT1",
                "NARRT1", "RRCRT1", "PINRT1", "RSCRT1", "RSDRT1"
            ) VALUES (
                'A', :year, :cmp, :brn, '176', :ref_vno, 1,
                :pay_dt, :vno, '00', :ptp, :pay_dt, '171', :p_no,
                1, :amt, :bank, :chq_no, '402', :p_no, 1, 'N',
                :narrative, :receipt_no, :pin, :rsc, :rsd
            )
        """)
        db.execute(ins_rt1, {
            "year": req.fiscal_year,
            "cmp": (req.company_code or "99").strip()[:2],
            "brn": (req.branch_code or "00").strip()[:2],
            "ref_vno": ref_inv_no[:15],
            "pay_dt": pay_dt_num,
            "vno": (req.vendor_code or "").strip()[:5],
            "ptp": (req.payment_type or "3").strip()[:1],
            "p_no": p_no,
            "amt": req.payment_amount or req.net_amount,
            "bank": bank_clean,
            "chq_no": chq_clean[:8],
            "narrative": (req.narrative or f"จ่ายชำระ {req.payee_name}").strip()[:60],
            "receipt_no": (req.cash_receipt_no or "").strip()[:15],
            "pin": (req.payin_type or "L").strip()[:1],
            "rsc": "176" if ref_app_num > 0 else "",
            "rsd": ref_app_num if ref_app_num > 0 else None,
        })

        # 2. Insert into BIKYM2 (A/P Payment Distribution per invoice line matching AS/400 APM270 & APQ110)
        db.execute(text('DELETE FROM iszdta."BIKYM2" WHERE "DNOYM2" = :p_no'), {"p_no": p_no})
        inserted_ym2 = False
        if req.invoices:
            for idx, inv in enumerate(req.invoices, 1):
                if getattr(inv, "selected", True) and inv.invoice_no:
                    line_amt = float(inv.amount_to_pay if inv.amount_to_pay > 0 else (inv.invoice_amount or 0))
                    ref_inv_clean = str(inv.invoice_no).strip()
                    dept_clean = (getattr(inv, "dept_code", "") or getattr(inv, "department", "") or "01").strip()[:2]
                    ins_ym2 = text("""
                        INSERT INTO iszdta."BIKYM2" (
                            "STSYM2", "YARYM2", "VNOYM2", "CMPYM2", "BRNYM2", "DEPYM2",
                            "DCDYM2", "DNOYM2", "SEQYM2", "ATPYM2", "RDCYM2", "RDNYM2", "RSQYM2",
                            "RDTYM2", "IDTYM2", "AMTYM2", "ACYYM2", "BNKYM2", "NTEYM2", "CQDYM2", "PRTYM2"
                        ) VALUES (
                            'A', :year, :vno, :cmp, :brn, :dept,
                            '171', :p_no, :seq, 'C', '602', :ref_inv, 0,
                            :chq_dt, :pay_dt, :amt, :amt, :bank, :chq_no, :chq_dt, 'N'
                        )
                    """)
                    db.execute(ins_ym2, {
                        "year": req.fiscal_year,
                        "vno": (req.vendor_code or "").strip()[:5],
                        "cmp": (req.company_code or "99").strip()[:2],
                        "brn": (req.branch_code or "00").strip()[:2],
                        "dept": dept_clean,
                        "p_no": p_no,
                        "seq": idx,
                        "ref_inv": ref_inv_clean[:15],
                        "chq_dt": chq_dt_num or pay_dt_num,
                        "pay_dt": pay_dt_num,
                        "amt": line_amt,
                        "bank": bank_clean[:3],
                        "chq_no": chq_clean[:8],
                    })
                    inserted_ym2 = True

        if not inserted_ym2 and chq_clean:
            # Fallback for standalone cheque payment voucher without invoice lines
            ins_ym2 = text("""
                INSERT INTO iszdta."BIKYM2" (
                    "STSYM2", "YARYM2", "VNOYM2", "CMPYM2", "BRNYM2", "RDTYM2", "RDCYM2",
                    "RDNYM2", "RSQYM2", "DEPYM2", "PRTYM2", "IDTYM2", "DCDYM2", "DNOYM2",
                    "SEQYM2", "AMTYM2", "ACYYM2", "BNKYM2", "NTEYM2", "CQDYM2", "ATPYM2"
                ) VALUES (
                    'A', :year, :vno, :cmp, :brn, :chq_dt, '402',
                    :chq_no, 1, '00', 'N', :pay_dt, '402', :p_no,
                    1, :amt, :amt, :bank, :chq_note, :chq_dt, 'C'
                )
            """)
            db.execute(ins_ym2, {
                "year": req.fiscal_year,
                "vno": (req.vendor_code or "").strip()[:5],
                "cmp": (req.company_code or "99").strip()[:2],
                "brn": (req.branch_code or "00").strip()[:2],
                "chq_dt": chq_dt_num or pay_dt_num,
                "chq_no": chq_clean[:15],
                "chq_note": chq_clean[:8],
                "pay_dt": pay_dt_num,
                "p_no": p_no,
                "amt": req.net_amount or req.payment_amount,
                "bank": bank_clean[:3],
            })

        # 3. Insert into GSKGT1 & GSKGMM (Payment Voucher GL lines with DCD = '402')
        prd_num = (pay_dt_num // 100) % 100 if pay_dt_num and ((pay_dt_num // 100) % 100) in range(1, 13) else datetime.now().month
        db.execute(text('DELETE FROM iszdta."GSKGT1" WHERE "DCDGT1" = \'402\' AND "DNOGT1" = :p_no'), {"p_no": p_no})
        db.execute(text('DELETE FROM iszdta."GSKGMM" WHERE "DCDGMM" = \'402\' AND "DNOGMM" = :p_no'), {"p_no": p_no})
        if req.gl_entries:
            for idx, gl in enumerate(req.gl_entries, 1):
                parts = [p.strip() for p in (gl.account_code or "").split("-")]
                agp = parts[0] if len(parts) > 0 else "0"
                asg = parts[1] if len(parts) > 1 else "0"
                atp = parts[2] if len(parts) > 2 else "00"
                arn = parts[3] if len(parts) > 3 else "00"

                gl_params = {
                    "year": req.fiscal_year,
                    "cmp": (req.company_code or "99").strip()[:2],
                    "brn": (req.branch_code or "00").strip()[:2],
                    "prd": prd_num,
                    "p_no": p_no,
                    "seq": idx,
                    "dt": pay_dt_num,
                    "nar": (gl.narrative or req.narrative or "")[:60],
                    "vno": (req.vendor_code or "").strip()[:5],
                    "ref_vno": str(req.voucher_no or "").strip()[:15],
                    "pfx": (gl.prefix_code or "0000")[:6],
                    "agp": agp[:1],
                    "asg": asg[:1],
                    "atp": atp[:2],
                    "arn": arn[:3],
                    "dcr": (gl.debit_credit.upper() if gl.debit_credit else "D")[:1],
                    "amt": gl.amount,
                    "chq_no": chq_clean[:12],
                }
                db.execute(text("""
                    INSERT INTO iszdta."GSKGT1" (
                        "STSGT1", "YARGT1", "CMPGT1", "BRNGT1", "PRDGT1", "DCDGT1", "DNOGT1",
                        "SEQGT1", "DDTGT1", "NARGT1", "RVCGT1", "RCDGT1", "RNOGT1", "PFXGT1",
                        "AGPGT1", "ASGGT1", "ATPGT1", "ARNGT1", "DCRGT1", "AMTGT1", "CHQGT1", "BNOGT1"
                    ) VALUES (
                        'A', :year, :cmp, :brn, :prd, '402', :p_no,
                        :seq, :dt, :nar, :vno, '176', :ref_vno, :pfx,
                        :agp, :asg, :atp, :arn, :dcr, :amt, :chq_no, :p_no
                    )
                """), gl_params)
                db.execute(text("""
                    INSERT INTO iszdta."GSKGMM" (
                        "STSGMM", "YARGMM", "CMPGMM", "BRNGMM", "PRDGMM", "DCDGMM", "DNOGMM",
                        "SEQGMM", "DDTGMM", "NARGMM", "RVCGMM", "RCDGMM", "RNOGMM", "PFXGMM",
                        "AGPGMM", "ASGGMM", "ATPGMM", "ARNGMM", "DCRGMM", "AMTGMM", "CHQGMM", "BNOGMM"
                    ) VALUES (
                        'A', :year, :cmp, :brn, :prd, '402', :p_no,
                        :seq, :dt, :nar, :vno, '176', :ref_vno, :pfx,
                        :agp, :asg, :atp, :arn, :dcr, :amt, :chq_no, :p_no
                    )
                """), gl_params)

        # 4. Update BIKRT3 (Confirm payment and register payment document number in RGDRT3)
        # In AS/400 (APM260.src lines 9963-9965): RGCRT3 = WDCTP ('402'), RGDRT3 = PVCNO# (p_no, numeric 6), RGSRT3 = 1, TCFRT3 = 'Y'
        target_vno = ref_app_num or req.voucher_no
        if target_vno:
            upd_rt3 = text("""
                UPDATE iszdta."BIKRT3"
                SET "TCFRT3" = 'Y',
                    "RGCRT3" = '402',
                    "RGDRT3" = :p_no,
                    "RGSRT3" = 1,
                    "NOTRT3" = :chq_no,
                    "BAKRT3" = :bank_code
                WHERE "DNORT3" = :v_no
            """)
            db.execute(upd_rt3, {
                "p_no": p_no,
                "chq_no": chq_clean[:8],
                "bank_code": bank_clean,
                "v_no": target_vno
            })

        if req.invoices:
            for inv in req.invoices:
                if inv.invoice_no:
                    if inv.reserved_no:
                        db.execute(text("""
                            UPDATE iszdta."BIKRT3"
                            SET "TCFRT3" = 'Y',
                                "RGCRT3" = '402',
                                "RGDRT3" = :p_no,
                                "RGSRT3" = 1,
                                "NOTRT3" = :chq_no,
                                "BAKRT3" = :bank_code
                            WHERE "DNORT3" = :res_no AND TRIM("RDNRT3") = :inv_no
                        """), {
                            "p_no": p_no,
                            "chq_no": chq_clean[:8],
                            "bank_code": bank_clean,
                            "res_no": inv.reserved_no,
                            "inv_no": inv.invoice_no.strip()
                        })
                    else:
                        db.execute(text("""
                            UPDATE iszdta."BIKRT3"
                            SET "TCFRT3" = 'Y',
                                "RGCRT3" = '402',
                                "RGDRT3" = :p_no,
                                "RGSRT3" = 1,
                                "NOTRT3" = :chq_no,
                                "BAKRT3" = :bank_code
                            WHERE TRIM("RDNRT3") = :inv_no AND "DCDRT3" IN ('171', '170')
                        """), {
                            "p_no": p_no,
                            "chq_no": chq_clean[:8],
                            "bank_code": bank_clean,
                            "inv_no": inv.invoice_no.strip()
                        })

        # 5. Update BIKYM1 (A/P Outstanding: deduct BALYM1 by payment amount per AS/400 APM270 line 1888-1893)
        if req.invoices:
            for inv in req.invoices:
                if inv.invoice_no and getattr(inv, "selected", True):
                    pay_amt = float(inv.amount_to_pay if inv.amount_to_pay > 0 else (inv.invoice_amount or 0))
                    if pay_amt > 0:
                        db.execute(text("""
                            UPDATE iszdta."BIKYM1"
                            SET "BALYM1" = GREATEST(0, COALESCE("BALYM1", 0) - :pay_amt)
                            WHERE TRIM("VNOYM1") = :vno AND TRIM("DNOYM1") = :inv_no
                        """), {
                            "pay_amt": pay_amt,
                            "vno": (req.vendor_code or "").strip(),
                            "inv_no": inv.invoice_no.strip()
                        })

        db.commit()
        return {"status": "success", "payment_no": p_no, "message": f"จัดทำใบจ่ายเงินเลขที่ {p_no} เรียบร้อยแล้ว"}

    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"Error creating APM270C payment: {e}", exc_info=True)
        raise HTTPException(
            status_code=500,
            detail=f"เกิดข้อผิดพลาดในการบันทึกฐานข้อมูล: {type(e).__name__}: {str(e)}"
        )


@router.delete("/apm270c/payments/{payment_no}")
def cancel_apm270c_payment(
    payment_no: int,
    doc_code: Optional[str] = Query(None),
    branch_code: Optional[str] = Query(None),
    company_code: Optional[str] = Query(None),
    db: Session = Depends(get_db)
):
    """Cancel payment voucher in BIKRT1, BIKYM2, and GSKGT2 with multi-branch composite key safety and revert BIKRT3"""
    return apm270_service.apm270_cancel_payment(
        payment_no=payment_no, doc_code=doc_code, branch_code=branch_code, company_code=company_code, db=db
    )
    try:
        conditions = ["\"DNORT1\" = :p_no"]
        params: Dict[str, Any] = {"p_no": payment_no}

        if doc_code and doc_code != "ALL":
            conditions.append("TRIM(\"DCDRT1\") = :doc_code")
            params["doc_code"] = doc_code.strip()
        if branch_code and branch_code != "ALL":
            conditions.append("TRIM(\"BRNRT1\") = :branch_code")
            params["branch_code"] = branch_code.strip()
        if company_code and company_code != "ALL":
            conditions.append("TRIM(\"CMPRT1\") = :company_code")
            params["company_code"] = company_code.strip()

        where_clause = " AND ".join(conditions)

        upd_rt1 = text(f"""
            UPDATE iszdta."BIKRT1"
            SET "STSRT1" = 'I'
            WHERE {where_clause}
        """)
        res = db.execute(upd_rt1, params)
        if res.rowcount == 0:
            raise HTTPException(status_code=404, detail=f"ไม่พบใบจ่ายเงินเลขที่ {payment_no}")

        db.execute(text("UPDATE iszdta.\"GSKGT1\" SET \"STSGT1\" = 'I' WHERE \"DCDGT1\" = '402' AND \"DNOGT1\" = :p_no"), {"p_no": payment_no})
        db.execute(text("UPDATE iszdta.\"GSKGMM\" SET \"STSGMM\" = 'I' WHERE \"DCDGMM\" = '402' AND \"DNOGMM\" = :p_no"), {"p_no": payment_no})
        db.execute(text("UPDATE iszdta.\"BIKYM2\" SET \"STSYM2\" = 'I' WHERE \"DNOYM2\" = :p_no"), {"p_no": payment_no})
        # Revert BIKYM1 balance for invoices tied to this payment voucher
        tied_invs = db.execute(text("""
            SELECT TRIM("RDNRT3") AS inv_no, COALESCE("AMTRT3", 0) AS amt, TRIM("VNORT3") AS vno
            FROM iszdta."BIKRT3"
            WHERE "RGDRT3" = :p_no AND "RDNRT3" IS NOT NULL AND TRIM("RDNRT3") != ''
        """), {"p_no": payment_no}).mappings().fetchall()
        for ti in tied_invs:
            if ti["inv_no"]:
                db.execute(text("""
                    UPDATE iszdta."BIKYM1"
                    SET "BALYM1" = LEAST(COALESCE("AMTYM1", 0), COALESCE("BALYM1", 0) + :amt)
                    WHERE TRIM("VNOYM1") = :vno AND TRIM("DNOYM1") = :inv_no
                """), {"amt": float(ti["amt"]), "vno": ti["vno"], "inv_no": ti["inv_no"]})

        # Find all approval voucher numbers linked to this payment (via BIKRT1.RSDRT1 or BIKRT3.RGDRT3)
        linked_app_rows = db.execute(text(f"""
            SELECT DISTINCT "RSDRT1" AS app_no FROM iszdta."BIKRT1"
            WHERE {where_clause} AND COALESCE("RSDRT1", 0) > 0
            UNION
            SELECT DISTINCT "DNORT3" AS app_no FROM iszdta."BIKRT3"
            WHERE "RGDRT3" = :p_no AND COALESCE("DNORT3", 0) > 0
        """), params).fetchall()
        linked_app_nos = [int(r[0]) for r in linked_app_rows if r[0]]

        db.execute(text("""
            UPDATE iszdta."BIKRT3"
            SET "TCFRT3" = 'N', "RGDRT3" = 0, "RGCRT3" = NULL, "RGSRT3" = 0, "NOTRT3" = '', "BAKRT3" = ''
            WHERE "RGDRT3" = :p_no
        """), {"p_no": payment_no})
        if linked_app_nos:
            for app_no in linked_app_nos:
                other_active = db.execute(text("""
                    SELECT 1 FROM iszdta."BIKRT1"
                    WHERE "RSDRT1" = :app_no AND "DNORT1" != :p_no
                      AND COALESCE(TRIM("STSRT1"), 'A') != 'I'
                    LIMIT 1
                """), {"app_no": app_no, "p_no": payment_no}).scalar()
                if not other_active:
                    db.execute(text("""
                        UPDATE iszdta."BIKRT3"
                        SET "TCFRT3" = 'N', "RGDRT3" = 0, "RGCRT3" = NULL, "RGSRT3" = 0, "NOTRT3" = '', "BAKRT3" = ''
                        WHERE "DNORT3" = :app_no
                    """), {"app_no": app_no})
        db.commit()
        return {"status": "success", "message": f"ยกเลิกใบจ่ายเงินเลขที่ {payment_no} เรียบร้อยแล้ว"}
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"Error cancelling APM270C payment: {e}", exc_info=True)
        raise HTTPException(
            status_code=500,
            detail=f"เกิดข้อผิดพลาดในการยกเลิกใบจ่ายเงิน: {type(e).__name__}: {str(e)}"
        )



# ==============================================================================
# 6. APM210C: จัดทำใบจ่ายเงินสด
# ==============================================================================

# Legacy APM210C route replaced by apm210_service.apm210_router
def _legacy_get_apm210c_cash_payments(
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
    db: Session = Depends(get_db)
):
    """List cash payments (from BIKPV1 where TTPPV1 = 'S' and BIKRT1 where RGCRT1 = '401' or DCDRT1 = '170')"""
    conditions = ["1=1"]
    params: Dict[str, Any] = {}

    if company and company != "ALL":
        conditions.append("c.company_code = :company")
        params["company"] = company.strip()

    if branch and branch != "ALL":
        conditions.append("c.branch_code = :branch")
        params["branch"] = branch.strip()

    if dept and dept != "ALL":
        conditions.append("c.department = :dept")
        params["dept"] = dept.strip()

    if status and status != "ALL":
        conditions.append("c.status = :status")
        params["status"] = status.strip()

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
            OR TRIM(c.bank_code) ILIKE :search
            OR TRIM(c.cheque_no) ILIKE :search
        )""")
        params["search"] = f"%{search.strip()}%"

    where_clause = " AND ".join(conditions)

    base_cte = """
        WITH cash_payments AS (
            SELECT 
                COALESCE(p."STSPV1", 'A') AS status,
                TRIM(p."CMPPV1") AS company_code,
                TRIM(p."BRNPV1") AS branch_code,
                p."RDNPV1" AS payment_no,
                p."RDTPV1" AS payment_date_num,
                TRIM(p."RNOPV1") AS ref_invoice_no,
                TRIM(p."VNOPV1") AS vendor_code,
                COALESCE(NULLIF(TRIM(v."TNMVM1"), ''), NULLIF(TRIM(p."TNMPV1"), ''), TRIM(p."VNOPV1")) AS payee_name,
                COALESCE(p."AT1PV1", 0) AS total_amount,
                COALESCE(p."VTMPV1", 0) AS total_tax,
                COALESCE(p."AT2PV1", p."AT1PV1", 0) AS net_amount,
                '000' AS bank_code,
                '' AS cheque_no,
                TRIM(p."DEPPV1") AS department,
                TRIM(p."TNMPV1") AS narrative
            FROM iszdta."BIKPV1" p
            LEFT JOIN iszdta."BIKVM1" v ON TRIM(p."VNOPV1") = TRIM(v."VNOVM1")
            WHERE p."TTPPV1" = 'S'

            UNION ALL

            SELECT 
                COALESCE(r."STSRT1", 'A') AS status,
                TRIM(r."CMPRT1") AS company_code,
                TRIM(r."BRNRT1") AS branch_code,
                r."DNORT1" AS payment_no,
                r."IDTRT1" AS payment_date_num,
                TRIM(r."RDNRT1") AS ref_invoice_no,
                TRIM(r."VNORT1") AS vendor_code,
                COALESCE(NULLIF(TRIM(v."TNMVM1"), ''), NULLIF(TRIM(r."NARRT1"), ''), TRIM(r."VNORT1")) AS payee_name,
                COALESCE(r."AMTRT1", 0) AS total_amount,
                COALESCE(r."CATRT1", 0) AS total_tax,
                (COALESCE(r."AMTRT1", 0) - COALESCE(r."CATRT1", 0)) AS net_amount,
                COALESCE(TRIM(r."BAKRT1"), '000') AS bank_code,
                COALESCE(TRIM(r."NOTRT1"), '') AS cheque_no,
                TRIM(r."DEPRT1") AS department,
                TRIM(r."NARRT1") AS narrative
            FROM iszdta."BIKRT1" r
            LEFT JOIN iszdta."BIKVM1" v ON TRIM(r."VNORT1") = TRIM(v."VNOVM1")
            WHERE (r."RGCRT1" = '401' OR r."DCDRT1" = '170' OR r."BAKRT1" ILIKE '%CASH%')
        )
    """

    count_sql = text(f"""
        {base_cte}
        SELECT COUNT(*) AS total_count,
               COALESCE(SUM(c.net_amount), 0) AS total_amt
        FROM cash_payments c
        WHERE {where_clause}
    """)
    totals = db.execute(count_sql, params).mappings().fetchone()
    total_count = int(totals["total_count"] if totals else 0)
    total_amt = float(totals["total_amt"] if totals else 0)

    offset = (page - 1) * page_size
    params["limit"] = page_size
    params["offset"] = offset

    data_sql = text(f"""
        {base_cte}
        SELECT *
        FROM cash_payments c
        WHERE {where_clause}
        ORDER BY c.payment_date_num DESC, c.payment_no DESC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(data_sql, params).mappings().fetchall()
    items = []
    for r in rows:
        items.append({
            "status": r["status"] or "A",
            "company_code": r["company_code"] or "99",
            "branch_code": r["branch_code"] or "00",
            "payment_no": int(r["payment_no"]) if r["payment_no"] is not None else 0,
            "payment_date": _format_as400_dmy(r["payment_date_num"]),
            "payment_date_formatted": _format_as400_dmy(r["payment_date_num"]),
            "ref_invoice_no": r["ref_invoice_no"] or "",
            "vendor_code": r["vendor_code"] or "",
            "payee_name": r["payee_name"] or "",
            "bank_code": r["bank_code"] or "000",
            "cheque_no": r["cheque_no"] or "",
            "department": r["department"] or "11",
            "total_amount": float(r["total_amount"]),
            "total_tax": float(r["total_tax"] or 0),
            "net_amount": float(r["net_amount"]),
            "amount": float(r["net_amount"]),
            "narrative": r["narrative"] or "",
        })

    return {
        "items": items,
        "total": total_count,
        "page": page,
        "page_size": page_size,
        "total_pages": (total_count + page_size - 1) // page_size if page_size > 0 else 1,
        "total_amount_sum": total_amt,
    }


# Legacy APM210C route replaced by apm210_service.apm210_router
def _legacy_get_apm210c_cash_payment_detail(payment_no: int, db: Session = Depends(get_db)):
    """Fetch cash payment detail with GL entries from BIKPV1/GSKGT2 or BIKRT1"""
    # 1. Try BIKPV1 first
    pv_sql = text("""
        SELECT 
            COALESCE(p."STSPV1", 'A') AS status,
            TRIM(p."CMPPV1") AS company_code,
            TRIM(p."BRNPV1") AS branch_code,
            p."RDNPV1" AS payment_no,
            p."RDTPV1" AS payment_date_num,
            TRIM(p."RNOPV1") AS ref_invoice_no,
            TRIM(p."VNOPV1") AS vendor_code,
            COALESCE(NULLIF(TRIM(v."TNMVM1"), ''), NULLIF(TRIM(p."TNMPV1"), ''), TRIM(p."VNOPV1")) AS payee_name,
            COALESCE(p."AT1PV1", 0) AS amount,
            TRIM(p."DEPPV1") AS department,
            TRIM(p."TNMPV1") AS narrative
        FROM iszdta."BIKPV1" p
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(p."VNOPV1") = TRIM(v."VNOVM1")
        WHERE p."RDNPV1" = :p_no
        LIMIT 1
    """)
    pv_row = db.execute(pv_sql, {"p_no": payment_no}).mappings().fetchone()
    if pv_row:
        gl_sql = text("""
            SELECT 
                g."SEQGT2" AS seq_no,
                CONCAT(TRIM(g."AGPGT2"), '-', TRIM(g."ASGGT2"), '-', TRIM(g."ATPGT2"), '-', TRIM(g."ARNGT2")) AS account_code,
                COALESCE(TRIM(a."TNMAC1"), TRIM(g."NARGT2"), 'บัญชีแยกประเภท') AS account_name,
                TRIM(g."DCRGT2") AS debit_credit,
                COALESCE(g."AMTGT2", 0) AS amount,
                TRIM(g."NARGT2") AS narrative
            FROM iszdta."GSKGT2" g
            LEFT JOIN iszdta."GSKAC1" a ON TRIM(a."AGPAC1") = TRIM(g."AGPGT2") 
                AND TRIM(a."ASGAC1") = TRIM(g."ASGGT2") 
                AND TRIM(a."ATPAC1") = TRIM(g."ATPGT2") 
                AND TRIM(a."ARNAC1") = TRIM(g."ARNGT2")
            WHERE g."DNOGT2" = :p_no
            ORDER BY g."SEQGT2" ASC, g."DCRGT2" DESC
        """)
        gl_rows = db.execute(gl_sql, {"p_no": payment_no}).mappings().fetchall()
        gl_entries = []
        if gl_rows:
            for g in gl_rows:
                gl_entries.append({
                    "seq_no": int(g["seq_no"]),
                    "prefix_code": "0000",
                    "account_code": g["account_code"],
                    "account_name": g["account_name"],
                    "debit_credit": g["debit_credit"] or "D",
                    "amount": float(g["amount"]),
                    "narrative": g["narrative"] or "",
                })
        else:
            amt = float(pv_row["amount"])
            gl_entries = [
                {"seq_no": 1, "prefix_code": "0000", "account_code": "5-3-01-00", "account_name": "ค่าใช้จ่ายทั่วไป", "debit_credit": "D", "amount": amt, "narrative": pv_row["narrative"] or "จ่ายเงินสด"},
                {"seq_no": 2, "prefix_code": "0000", "account_code": "0-1-01-00", "account_name": "เงินสดในมือ", "debit_credit": "C", "amount": amt, "narrative": pv_row["narrative"] or "จ่ายเงินสด"},
            ]

        header = {
            "payment_no": int(pv_row["payment_no"]),
            "payment_date": _format_as400_dmy(pv_row["payment_date_num"]),
            "company_code": pv_row["company_code"],
            "branch_code": pv_row["branch_code"],
            "ref_invoice_no": pv_row["ref_invoice_no"],
            "vendor_code": pv_row["vendor_code"],
            "payee_name": pv_row["payee_name"],
            "department": pv_row["department"] or "11",
            "amount": float(pv_row["amount"]),
            "net_amount": float(pv_row["amount"]),
            "narrative": pv_row["narrative"] or "",
            "status": pv_row["status"],
        }
        return {
            "header": header,
            "invoices": [{
                "invoice_no": pv_row["ref_invoice_no"] or f"REC-{pv_row['payment_no']}",
                "invoice_date": _format_as400_dmy(pv_row["payment_date_num"]),
                "amount": float(pv_row["amount"]),
                "net_amount": float(pv_row["amount"]),
                "narrative": pv_row["narrative"] or "",
            }],
            "gl_entries": gl_entries,
        }

    # 2. Fall back to BIKRT1
    return get_apm270c_payment_detail(payment_no=payment_no, db=db)


# Legacy APM210C route replaced by apm210_service.apm210_router
def _legacy_create_apm210c_cash_payment(req: APM210CashPaymentRequest, db: Session = Depends(get_db)):
    """Create a new Cash Payment Voucher in BIKRT1 and GSKGT2"""
    pay_dt_num = _parse_dmy_to_yymmdd(req.payment_date) or 260101
    net_amt = req.amount - req.wht_amount + req.vat_amount

    p_no = req.payment_no
    if not p_no or p_no == 0:
        p_no = get_next_biknb1_doc_no(
            db=db,
            doc_code="403",
            company_code=req.company_code or "99",
            branch_code=req.branch_code or "00",
            doc_date=req.payment_date or pay_dt_num,
            commit_increment=True
        )

    prd_num = (pay_dt_num // 100) % 100 if pay_dt_num and ((pay_dt_num // 100) % 100) in range(1, 13) else datetime.now().month
    cmp_clean = (req.company_code or "99").strip()[:2]
    brn_clean = (req.branch_code or "00").strip()[:2]
    dep_clean = (req.department or "00").strip()[:2]
    nar_clean = (req.narrative or f"จ่ายเงินสดให้แก่ {req.payee_name}").strip()[:60]

    # Insert into BIKRT1 with RGCRT1 = '401' (Cash Voucher)
    ins_rt1 = text("""
        INSERT INTO iszdta."BIKRT1" (
            "STSRT1", "YARRT1", "CMPRT1", "BRNRT1", "RDCRT1", "RDNRT1", "RSQRT1",
            "RDTRT1", "VNORT1", "DEPRT1", "PTPRT1", "IDTRT1", "DCDRT1", "DNORT1",
            "SEQRT1", "AMTRT1", "BAKRT1", "RGCRT1", "RGDRT1", "RGSRT1", "TCFRT1",
            "NARRT1"
        ) VALUES (
            'A', :year, :cmp, :brn, '401', '', 1,
            :pay_dt, 'CASH', :dep, '1', :pay_dt, '401', :p_no,
            1, :amt, '000', '401', :p_no, 1, 'N',
            :narrative
        )
    """)
    db.execute(ins_rt1, {
        "year": req.fiscal_year,
        "cmp": cmp_clean,
        "brn": brn_clean,
        "pay_dt": pay_dt_num,
        "dep": dep_clean,
        "p_no": p_no,
        "amt": net_amt,
        "narrative": nar_clean,
    })

    # Insert GL Entries
    if req.gl_entries:
        for idx, gl in enumerate(req.gl_entries, 1):
            parts = [p.strip() for p in (gl.account_code or "").split("-")]
            ins_gt2 = text("""
                INSERT INTO iszdta."GSKGT2" (
                    "STSGT2", "YARGT2", "CMPGT2", "BRNGT2", "PRDGT2", "DCDGT2", "DNOGT2",
                    "SEQGT2", "DDTGT2", "NARGT2", "RVCGT2", "RCDGT2", "RNOGT2", "PFXGT2",
                    "AGPGT2", "ASGGT2", "ATPGT2", "ARNGT2", "DCRGT2", "AMTGT2"
                ) VALUES (
                    'A', :year, :cmp, :brn, :prd, '401', :p_no,
                    :seq, :dt, :nar, 'CASH', '401', '', :pfx,
                    :agp, :asg, :atp, :arn, :dcr, :amt
                )
            """)
            db.execute(ins_gt2, {
                "year": req.fiscal_year,
                "cmp": cmp_clean,
                "brn": brn_clean,
                "prd": prd_num,
                "p_no": p_no,
                "seq": idx,
                "dt": pay_dt_num,
                "nar": (gl.narrative or nar_clean)[:60],
                "pfx": (gl.prefix_code or "0000").strip()[:6],
                "agp": (parts[0] if len(parts) > 0 else "0")[:1],
                "asg": (parts[1] if len(parts) > 1 else "0")[:1],
                "atp": (parts[2] if len(parts) > 2 else "00")[:2],
                "arn": (parts[3] if len(parts) > 3 else "00")[:3],
                "dcr": (gl.debit_credit.upper() if gl.debit_credit else "D")[:1],
                "amt": gl.amount,
            })
    else:
        # Default Cash Journal: Dr Expense, Cr Cash on Hand (0-1-01-00)
        db.execute(text("""
            INSERT INTO iszdta."GSKGT2" ("STSGT2", "YARGT2", "CMPGT2", "BRNGT2", "PRDGT2", "DCDGT2", "DNOGT2", "SEQGT2", "DDTGT2", "NARGT2", "RVCGT2", "RCDGT2", "RNOGT2", "PFXGT2", "AGPGT2", "ASGGT2", "ATPGT2", "ARNGT2", "DCRGT2", "AMTGT2")
            VALUES ('A', :year, :cmp, :brn, :prd, '401', :p_no, 1, :dt, :nar, 'CASH', '401', '', '0000', '5', '3', '01', '00', 'D', :amt)
        """), {"year": req.fiscal_year, "cmp": cmp_clean, "brn": brn_clean, "prd": prd_num, "p_no": p_no, "dt": pay_dt_num, "nar": nar_clean, "amt": net_amt})

        db.execute(text("""
            INSERT INTO iszdta."GSKGT2" ("STSGT2", "YARGT2", "CMPGT2", "BRNGT2", "PRDGT2", "DCDGT2", "DNOGT2", "SEQGT2", "DDTGT2", "NARGT2", "RVCGT2", "RCDGT2", "RNOGT2", "PFXGT2", "AGPGT2", "ASGGT2", "ATPGT2", "ARNGT2", "DCRGT2", "AMTGT2")
            VALUES ('A', :year, :cmp, :brn, :prd, '401', :p_no, 2, :dt, :nar, 'CASH', '401', '', '0000', '0', '1', '01', '00', 'C', :amt)
        """), {"year": req.fiscal_year, "cmp": cmp_clean, "brn": brn_clean, "prd": prd_num, "p_no": p_no, "dt": pay_dt_num, "nar": nar_clean, "amt": net_amt})

    db.commit()
    return {"status": "success", "payment_no": p_no, "message": f"จัดทำใบสำคัญจ่ายเงินสดเลขที่ {p_no} สำเร็จ"}


# Legacy APM210C route replaced by apm210_service.apm210_router
def _legacy_cancel_apm210c_cash_payment(payment_no: int, db: Session = Depends(get_db)):
    """Cancel cash payment voucher"""
    return cancel_apm270c_payment(payment_no=payment_no, db=db)


# ==============================================================================
# 7. APM280C: จัดทำการโอนเงินระหว่างสมุด
# ==============================================================================

@router.get("/apm280c/transfers")
def get_apm280c_transfers(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=1000),
    search: Optional[str] = None,
    db: Session = Depends(get_db)
):
    """List inter-bank / inter-book transfers (from GSKGT1 where DCDGT1 IN ('C00', 'C01', 'C02') and BIKRT1 where RGCRT1 = '403' or DCDRT1 = '403')"""
    page_num = int(page) if isinstance(page, int) else 1
    page_size_num = int(page_size) if isinstance(page_size, int) else 20
    cte_sql = """
        WITH gsk_transfers AS (
            SELECT 
                COALESCE(g."STSGT1", 'A') AS status,
                TRIM(g."CMPGT1") AS company_code,
                TRIM(g."BRNGT1") AS branch_code,
                g."DNOGT1" AS transfer_no,
                g."DDTGT1" AS transfer_date_num,
                COALESCE(
                    NULLIF(STRING_AGG(DISTINCT TRIM(a."TNMAC1"), ' / ') FILTER (WHERE g."DCRGT1" = 'C' AND g."AGPGT1" = '0' AND g."ASGGT1" = '2'), ''),
                    NULLIF(STRING_AGG(DISTINCT TRIM(a."TNMAC1"), ' / ') FILTER (WHERE g."DCRGT1" = 'C'), ''),
                    '-'
                ) AS from_bank,
                COALESCE(
                    NULLIF(STRING_AGG(DISTINCT TRIM(a."TNMAC1"), ' / ') FILTER (WHERE g."DCRGT1" = 'D' AND g."AGPGT1" = '0' AND g."ASGGT1" = '2'), ''),
                    NULLIF(STRING_AGG(DISTINCT TRIM(a."TNMAC1"), ' / ') FILTER (WHERE g."DCRGT1" = 'D'), ''),
                    '-'
                ) AS to_bank,
                COALESCE(SUM(CASE WHEN g."DCRGT1" = 'D' THEN g."AMTGT1" ELSE 0 END), 0) AS amount,
                COALESCE(MAX(TRIM(g."CHQGT1")), '') AS cheque_no,
                COALESCE(MAX(TRIM(g."NARGT1")), '') AS narrative
            FROM iszdta."GSKGT1" g
            LEFT JOIN iszdta."GSKAC1" a ON TRIM(a."CMPAC1") = TRIM(g."CMPGT1")
                                          AND a."AGPAC1" = g."AGPGT1" AND a."ASGAC1" = g."ASGGT1" 
                                          AND a."ATPAC1" = g."ATPGT1" AND a."ARNAC1" = g."ARNGT1"
            WHERE g."DCDGT1" IN ('C00', 'C01', 'C02')
            GROUP BY g."STSGT1", g."CMPGT1", g."BRNGT1", g."DNOGT1", g."DDTGT1"
        ),
        rt1_transfers AS (
            SELECT 
                COALESCE(r."STSRT1", 'A') AS status,
                TRIM(r."CMPRT1") AS company_code,
                TRIM(r."BRNRT1") AS branch_code,
                r."DNORT1" AS transfer_no,
                r."IDTRT1" AS transfer_date_num,
                COALESCE(TRIM(r."BAKRT1"), '-') AS from_bank,
                COALESCE(TRIM(r."VNORT1"), '-') AS to_bank,
                COALESCE(r."AMTRT1", 0) AS amount,
                COALESCE(CAST(r."RGDRT1" AS TEXT), '') AS cheque_no,
                COALESCE(TRIM(r."NARRT1"), '') AS narrative
            FROM iszdta."BIKRT1" r
            WHERE r."RGCRT1" = '403' OR r."DCDRT1" = '403'
        ),
        all_transfers AS (
            SELECT * FROM gsk_transfers
            UNION ALL
            SELECT * FROM rt1_transfers
            WHERE transfer_no NOT IN (SELECT transfer_no FROM gsk_transfers)
        )
    """

    conditions = ["1=1"]
    params: Dict[str, Any] = {}

    if search:
        conditions.append("""(
            CAST(transfer_no AS TEXT) ILIKE :search
            OR from_bank ILIKE :search
            OR to_bank ILIKE :search
            OR narrative ILIKE :search
            OR cheque_no ILIKE :search
        )""")
        params["search"] = f"%{search.strip()}%"

    where_clause = " AND ".join(conditions)

    count_sql = text(f"""
        {cte_sql}
        SELECT COUNT(*) AS total_count,
               COALESCE(SUM(amount), 0) AS total_amt
        FROM all_transfers
        WHERE {where_clause}
    """)
    totals = db.execute(count_sql, params).mappings().fetchone()
    total_count = int(totals["total_count"] if totals else 0)
    total_amt = float(totals["total_amt"] if totals else 0)

    offset = (page_num - 1) * page_size_num
    params["limit"] = page_size_num
    params["offset"] = offset

    data_sql = text(f"""
        {cte_sql}
        SELECT 
            status,
            company_code,
            branch_code,
            transfer_no,
            transfer_date_num,
            from_bank,
            to_bank,
            amount,
            cheque_no,
            narrative
        FROM all_transfers
        WHERE {where_clause}
        ORDER BY transfer_no DESC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(data_sql, params).mappings().fetchall()
    items = []
    for r in rows:
        items.append({
            "status": r["status"] or "A",
            "transfer_no": int(r["transfer_no"]) if r["transfer_no"] is not None else 0,
            "transfer_date": _format_as400_dmy(r["transfer_date_num"]),
            "transfer_date_formatted": _format_as400_dmy(r["transfer_date_num"]),
            "from_bank": r["from_bank"] or "-",
            "to_bank": r["to_bank"] or "-",
            "amount": float(r["amount"] or 0),
            "cheque_no": r["cheque_no"] or "",
            "narrative": r["narrative"] or "",
        })

    return {
        "items": items,
        "total": total_count,
        "page": page_num,
        "page_size": page_size_num,
        "total_pages": (total_count + page_size_num - 1) // page_size_num if page_size_num > 0 else 1,
        "total_amount_sum": total_amt,
    }


@router.get("/apm280c/transfers/{transfer_no}")
def get_apm280c_transfer_detail(transfer_no: int, db: Session = Depends(get_db)):
    """Fetch transfer voucher detail with GL entries from GSKGT1 or BIKRT1"""
    sql = text("""
        SELECT 
            COALESCE(g."STSGT1", 'A') AS status,
            TRIM(g."CMPGT1") AS company_code,
            TRIM(g."BRNGT1") AS branch_code,
            TRIM(g."DCDGT1") AS doc_type,
            g."DNOGT1" AS transfer_no,
            g."DDTGT1" AS transfer_date_num,
            g."SEQGT1" AS seq_no,
            TRIM(g."PFXGT1") AS prefix_code,
            CONCAT(TRIM(g."AGPGT1"), '-', TRIM(g."ASGGT1"), '-', TRIM(g."ATPGT1"), '-', TRIM(g."ARNGT1")) AS account_code,
            TRIM(a."TNMAC1") AS account_name,
            TRIM(g."DCRGT1") AS debit_credit,
            COALESCE(g."AMTGT1", 0) AS amount,
            TRIM(g."CHQGT1") AS cheque_no,
            TRIM(g."NARGT1") AS narrative
        FROM iszdta."GSKGT1" g
        LEFT JOIN iszdta."GSKAC1" a ON TRIM(a."CMPAC1") = TRIM(g."CMPGT1")
                                      AND a."AGPAC1" = g."AGPGT1" AND a."ASGAC1" = g."ASGGT1" 
                                      AND a."ATPAC1" = g."ATPGT1" AND a."ARNAC1" = g."ARNGT1"
        WHERE g."DNOGT1" = :t_no AND g."DCDGT1" IN ('C00', 'C01', 'C02')
        ORDER BY g."SEQGT1" ASC
    """)
    rows = db.execute(sql, {"t_no": transfer_no}).mappings().fetchall()

    if rows:
        first = rows[0]
        gl_entries = []
        from_banks = []
        to_banks = []
        tot_amt = 0.0
        for r in rows:
            dcr = (r["debit_credit"] or "D").upper()
            amt = float(r["amount"] or 0)
            acc_nm = r["account_name"] or ""
            gl_entries.append({
                "seq_no": int(r["seq_no"]),
                "prefix_code": r["prefix_code"] or "0000",
                "account_code": r["account_code"],
                "account_name": acc_nm,
                "debit_credit": dcr,
                "amount": amt,
                "narrative": r["narrative"] or "",
            })
            if dcr == "D":
                tot_amt += amt
                if acc_nm and acc_nm not in to_banks:
                    to_banks.append(acc_nm)
            else:
                if acc_nm and acc_nm not in from_banks:
                    from_banks.append(acc_nm)

        header = {
            "status": first["status"] or "A",
            "transfer_no": transfer_no,
            "payment_no": transfer_no,
            "doc_no": transfer_no,
            "transfer_date": _format_as400_dmy(first["transfer_date_num"]),
            "transfer_date_formatted": _format_as400_dmy(first["transfer_date_num"]),
            "company_code": first["company_code"] or "",
            "branch_code": first["branch_code"] or "",
            "from_bank": " / ".join(from_banks) if from_banks else "-",
            "to_bank": " / ".join(to_banks) if to_banks else "-",
            "amount": tot_amt,
            "total_amount": tot_amt,
            "cheque_no": first["cheque_no"] or "",
            "narrative": first["narrative"] or "",
        }
        return {"header": header, "gl_entries": gl_entries}

    # 2. Fallback to BIKRT1 / GSKGT2
    try:
        return get_apm270c_payment_detail(payment_no=transfer_no, db=db)
    except Exception:
        raise HTTPException(status_code=404, detail=f"ไม่พบใบสำคัญโอนเงินเลขที่ {transfer_no}")


@router.post("/apm280c/transfers")
def create_apm280c_transfer(req: APM280TransferRequest, db: Session = Depends(get_db)):
    """Create a new Inter-bank Transfer Voucher in BIKRT1, GSKGT1, and GSKGT2"""
    trf_dt_num = _parse_dmy_to_yymmdd(req.transfer_date) or 260101

    t_no = req.transfer_no
    if not t_no or t_no == 0:
        t_no = get_next_biknb1_doc_no(
            db=db,
            doc_code="402",
            company_code=req.company_code or "99",
            branch_code=req.branch_code or "00",
            doc_date=req.transfer_date or trf_dt_num,
            commit_increment=True
        )

    ins_rt1 = text("""
        INSERT INTO iszdta."BIKRT1" (
            "STSRT1", "YARRT1", "CMPRT1", "BRNRT1", "RDCRT1", "RDNRT1", "RSQRT1",
            "RDTRT1", "VNORT1", "DEPRT1", "PTPRT1", "IDTRT1", "DCDRT1", "DNORT1",
            "SEQRT1", "AMTRT1", "BAKRT1", "RGCRT1", "RGDRT1", "RGSRT1", "TCFRT1",
            "NARRT1"
        ) VALUES (
            'A', :year, :cmp, :brn, '403', :chq, 1,
            :dt, :to_bank, '00', '4', :dt, '403', :t_no,
            1, :amt, :from_bank, '403', :t_no, 1, 'N',
            :narrative
        )
    """)
    db.execute(ins_rt1, {
        "year": req.fiscal_year,
        "cmp": req.company_code,
        "brn": req.branch_code,
        "chq": req.cheque_no or "",
        "dt": trf_dt_num,
        "to_bank": req.to_bank,
        "t_no": t_no,
        "amt": req.amount,
        "from_bank": req.from_bank,
        "narrative": req.narrative or f"โอนเงินจาก {req.from_bank} ไป {req.to_bank}",
    })

    # GL entries: Dr To-Bank Account (1-1-02-xx), Cr From-Bank Account (1-1-02-yy)
    if req.gl_entries:
        for idx, gl in enumerate(req.gl_entries, 1):
            parts = [p.strip() for p in (gl.account_code or "").split("-")]
            ins_gt2 = text("""
                INSERT INTO iszdta."GSKGT2" (
                    "STSGT2", "YARGT2", "CMPGT2", "BRNGT2", "PRDGT2", "DCDGT2", "DNOGT2",
                    "SEQGT2", "DDTGT2", "NARGT2", "RVCGT2", "RCDGT2", "RNOGT2", "PFXGT2",
                    "AGPGT2", "ASGGT2", "ATPGT2", "ARNGT2", "DCRGT2", "AMTGT2"
                ) VALUES (
                    'A', :year, :cmp, :brn, 1, '403', :t_no,
                    :seq, :dt, :nar, :to_bank, '403', '', :pfx,
                    :agp, :asg, :atp, :arn, :dcr, :amt
                )
            """)
            db.execute(ins_gt2, {
                "year": req.fiscal_year,
                "cmp": req.company_code,
                "brn": req.branch_code,
                "t_no": t_no,
                "seq": idx,
                "dt": trf_dt_num,
                "nar": gl.narrative or req.narrative,
                "to_bank": req.to_bank,
                "pfx": gl.prefix_code or "0000",
                "agp": parts[0] if len(parts) > 0 else "0",
                "asg": parts[1] if len(parts) > 1 else "0",
                "atp": parts[2] if len(parts) > 2 else "00",
                "arn": parts[3] if len(parts) > 3 else "00",
                "dcr": gl.debit_credit.upper() if gl.debit_credit else "D",
                "amt": gl.amount,
            })
    else:
        # Default GL Entries for Transfer: Dr Destination Bank, Cr Source Bank
        db.execute(text("""
            INSERT INTO iszdta."GSKGT2" ("STSGT2", "YARGT2", "CMPGT2", "BRNGT2", "PRDGT2", "DCDGT2", "DNOGT2", "SEQGT2", "DDTGT2", "NARGT2", "RVCGT2", "RCDGT2", "RNOGT2", "PFXGT2", "AGPGT2", "ASGGT2", "ATPGT2", "ARNGT2", "DCRGT2", "AMTGT2")
            VALUES ('A', :year, :cmp, :brn, 1, '403', :t_no, 1, :dt, :nar, :to_bank, '403', '', '0000', '0', '2', '01', '00', 'D', :amt)
        """), {"year": req.fiscal_year, "cmp": req.company_code, "brn": req.branch_code, "t_no": t_no, "dt": trf_dt_num, "nar": f"โอนเงินเข้า {req.to_bank}", "to_bank": req.to_bank, "amt": req.amount})

        db.execute(text("""
            INSERT INTO iszdta."GSKGT2" ("STSGT2", "YARGT2", "CMPGT2", "BRNGT2", "PRDGT2", "DCDGT2", "DNOGT2", "SEQGT2", "DDTGT2", "NARGT2", "RVCGT2", "RCDGT2", "RNOGT2", "PFXGT2", "AGPGT2", "ASGGT2", "ATPGT2", "ARNGT2", "DCRGT2", "AMTGT2")
            VALUES ('A', :year, :cmp, :brn, 1, '403', :t_no, 2, :dt, :nar, :to_bank, '403', '', '0000', '0', '2', '02', '00', 'C', :amt)
        """), {"year": req.fiscal_year, "cmp": req.company_code, "brn": req.branch_code, "t_no": t_no, "dt": trf_dt_num, "nar": f"โอนเงินออกจาก {req.from_bank}", "to_bank": req.to_bank, "amt": req.amount})

    db.commit()
    return {"status": "success", "transfer_no": t_no, "message": f"จัดทำใบสำคัญโอนเงินเลขที่ {t_no} สำเร็จ"}


@router.delete("/apm280c/transfers/{transfer_no}")
def cancel_apm280c_transfer(transfer_no: int, db: Session = Depends(get_db)):
    """Cancel transfer voucher"""
    return cancel_apm270c_payment(payment_no=transfer_no, db=db)


# ==============================================================================
# 8. APP210C: ตัดเช็คที่ถึงกำหนดขึ้นเงิน (Bank Reconcile)
# ==============================================================================

@router.get("/app210c/vendors")
def get_app210c_vendors(
    search: Optional[str] = None,
    db: Session = Depends(get_db)
):
    """List vendors who have cheques in BIKYM2 with cheque count and total amount"""
    sql = text("""
        SELECT 
            TRIM(y."VNOYM2") AS vendor_code,
            COALESCE(NULLIF(TRIM(v."TNMVM1"), ''), TRIM(y."VNOYM2")) AS vendor_name,
            COUNT(*) AS cheque_count,
            COALESCE(SUM(y."AMTYM2"), 0) AS total_amount
        FROM iszdta."BIKYM2" y
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(y."VNOYM2") = TRIM(v."VNOVM1")
        WHERE TRIM(y."VNOYM2") IS NOT NULL AND TRIM(y."VNOYM2") != ''
        GROUP BY y."VNOYM2", v."TNMVM1"
        ORDER BY cheque_count DESC, total_amount DESC
    """)
    rows = db.execute(sql).mappings().fetchall()
    items = []
    for r in rows:
        items.append({
            "vendor_code": r["vendor_code"],
            "vendor_name": r["vendor_name"],
            "cheque_count": int(r["cheque_count"]),
            "total_amount": float(r["total_amount"]),
        })
    if search:
        s = search.strip().lower()
        items = [i for i in items if s in i["vendor_code"].lower() or s in i["vendor_name"].lower()]
    return {"items": items, "total": len(items)}


# Legacy APP210C route delegated to app210_service.app210_router
def get_app210c_cheques(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=1000),
    limit: Optional[int] = None,
    search: Optional[str] = None,
    vendor_code: Optional[str] = None,
    bank_code: Optional[str] = None,
    clear_status: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    db: Session = Depends(get_db)
):
    return app210_service.list_app210_cheques(
        db=db, page=page, page_size=page_size, limit=limit, search=search,
        vendor_code=vendor_code, bank_code=bank_code, clear_status=clear_status,
        date_from=date_from, date_to=date_to,
    )


def _legacy_get_app210c_cheques_old(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=1000),
    limit: Optional[int] = None,
    search: Optional[str] = None,
    vendor_code: Optional[str] = None,
    bank_code: Optional[str] = None,
    clear_status: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    db: Session = Depends(get_db)
):
    """List cheques from BIKYM2 / BIKRT1 for bank clearance with vendor and voucher details"""
    if limit:
        page_size = limit
    if not isinstance(page, int):
        page = 1
    if not isinstance(page_size, int):
        page_size = 20

    conditions = ["1=1"]
    params: Dict[str, Any] = {}

    if vendor_code and vendor_code != "ALL":
        conditions.append("TRIM(y.\"VNOYM2\") = :vendor_code")
        params["vendor_code"] = vendor_code.strip()

    if bank_code and bank_code != "ALL":
        conditions.append("TRIM(y.\"BNKYM2\") = :bank_code")
        params["bank_code"] = bank_code.strip()

    if clear_status and clear_status != "ALL":
        cs = clear_status.strip().upper()
        if cs in ("Y", "CLEARED"):
            conditions.append("TRIM(COALESCE(y.\"PRTYM2\", 'N')) = 'Y'")
        elif cs in ("N", "UNCLEARED"):
            conditions.append("TRIM(COALESCE(y.\"PRTYM2\", 'N')) <> 'Y'")

    if date_from:
        d_from = _parse_dmy_to_yymmdd(date_from)
        if d_from:
            conditions.append("y.\"RDTYM2\" >= :date_from")
            params["date_from"] = d_from

    if date_to:
        d_to = _parse_dmy_to_yymmdd(date_to)
        if d_to:
            conditions.append("y.\"RDTYM2\" <= :date_to")
            params["date_to"] = d_to

    if search:
        conditions.append("""(
            TRIM(y."RDNYM2") ILIKE :search
            OR TRIM(y."VNOYM2") ILIKE :search
            OR TRIM(v."TNMVM1") ILIKE :search
            OR TRIM(b."TNMCDE") ILIKE :search
            OR CAST(y."DNOYM2" AS TEXT) ILIKE :search
        )""")
        params["search"] = f"%{search.strip()}%"

    where_clause = " AND ".join(conditions)

    count_sql = text(f"""
        SELECT COUNT(*) AS total_count,
               COALESCE(SUM(COALESCE(y."AMTYM2", 0)), 0) AS total_amt
        FROM iszdta."BIKYM2" y
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(y."VNOYM2") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKCDE" b ON b."CIDCDE" = 'BK' AND TRIM(b."CNOCDE") = TRIM(y."BNKYM2")
        WHERE {where_clause}
    """)
    totals = db.execute(count_sql, params).mappings().fetchone()
    total_count = int(totals["total_count"] if totals else 0)
    total_amt = float(totals["total_amt"] if totals else 0)

    offset = (page - 1) * page_size
    params["limit"] = page_size
    params["offset"] = offset

    data_sql = text(f"""
        SELECT 
            COALESCE(y."STSYM2", 'A') AS status,
            TRIM(y."CMPYM2") AS company_code,
            TRIM(y."BRNYM2") AS branch_code,
            y."RDTYM2" AS cheque_date_num,
            TRIM(y."RDNYM2") AS cheque_no,
            TRIM(y."VNOYM2") AS vendor_code,
            COALESCE(NULLIF(TRIM(v."TNMVM1"), ''), TRIM(y."VNOYM2")) AS vendor_name,
            COALESCE(y."AMTYM2", 0) AS amount,
            COALESCE(TRIM(y."PRTYM2"), 'N') AS clear_status,
            TRIM(y."BNKYM2") AS bank_code,
            COALESCE(TRIM(b."TNMCDE"), TRIM(y."BNKYM2"), '') AS bank_name,
            y."DNOYM2" AS voucher_no,
            y."IDTYM2" AS voucher_date_num,
            COALESCE(TRIM(y."PINYM2"), 'L') AS payin_type,
            y."CQDYM2" AS clear_date_num
        FROM iszdta."BIKYM2" y
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(y."VNOYM2") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKCDE" b ON b."CIDCDE" = 'BK' AND TRIM(b."CNOCDE") = TRIM(y."BNKYM2")
        WHERE {where_clause}
        ORDER BY y."RDTYM2" DESC, y."RDNYM2" DESC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(data_sql, params).mappings().fetchall()
    items = []
    for r in rows:
        v_no = int(r["voucher_no"]) if r["voucher_no"] else None
        c_status = r["clear_status"]
        items.append({
            "status": r["status"] or "A",
            "cheque_no": r["cheque_no"] or "",
            "cheque_date": _format_as400_dmy(r["cheque_date_num"]),
            "cheque_date_num": int(r["cheque_date_num"]) if r["cheque_date_num"] else 0,
            "cheque_date_formatted": _format_as400_dmy(r["cheque_date_num"]),
            "vendor_code": r["vendor_code"] or "",
            "payee_code": r["vendor_code"] or "",
            "vendor_name": r["vendor_name"] or "",
            "payee_name": r["vendor_name"] or "",
            "amount": float(r["amount"]),
            "clear_status": c_status,
            "status_label": "ขึ้นเงินแล้ว" if c_status == "Y" else "ยังไม่ขึ้นเงิน",
            "clear_status_label": "ขึ้นเงินแล้ว" if c_status == "Y" else "ยังไม่ขึ้นเงิน",
            "bank_code": r["bank_code"] or "",
            "bank_name": r["bank_name"] or "",
            "ref_voucher_no": v_no,
            "payment_voucher_no": v_no,
            "payment_date": _format_as400_dmy(r["voucher_date_num"]) if r["voucher_date_num"] else "",
            "payment_date_formatted": _format_as400_dmy(r["voucher_date_num"]) if r["voucher_date_num"] else "",
            "payin_type": r["payin_type"] or "L",
            "clear_date": _format_as400_dmy(r["clear_date_num"]) if r["clear_date_num"] else "",
        })

    return {
        "items": items,
        "total": total_count,
        "page": page,
        "page_size": page_size,
        "total_pages": (total_count + page_size - 1) // page_size if page_size > 0 else 1,
        "total_amount_sum": total_amt,
    }


# Legacy APP210C clear route replaced by app210_service.app210_router
def _legacy_process_app210c_clear(req: APP210ClearChequesRequest, db: Session = Depends(get_db)):
    """Mark cheques as cleared in bank reconciliation with clear date"""
    if not req.cheque_nos:
        raise HTTPException(status_code=400, detail="กรุณาเลือกเช็คอย่างน้อย 1 รายการ")

    clear_dt_num = _parse_dmy_to_yymmdd(req.clear_date) if req.clear_date else 261016
    if req.clear_status == "N":
        clear_dt_num = 0

    if req.clear_status == "Y":
        sql = text("""
            UPDATE iszdta."BIKYM2"
            SET "PRTYM2" = 'Y', "CQDYM2" = :clear_dt
            WHERE TRIM("RDNYM2") = ANY(:cheques) AND COALESCE("PRTYM2", 'N') != 'Y'
        """)
        db.execute(sql, {"clear_dt": clear_dt_num, "cheques": req.cheque_nos})
    else:
        sql = text("""
            UPDATE iszdta."BIKYM2"
            SET "PRTYM2" = :status, "CQDYM2" = :clear_dt
            WHERE TRIM("RDNYM2") = ANY(:cheques)
        """)
        db.execute(sql, {"status": req.clear_status, "clear_dt": clear_dt_num, "cheques": req.cheque_nos})
    db.commit()

    action_label = "บันทึกตัดเช็คขึ้นเงิน" if req.clear_status == "Y" else "ยกเลิกสถานะขึ้นเงิน"
    return {"status": "success", "message": f"{action_label}เรียบร้อยแล้ว {len(req.cheque_nos)} ใบ"}


# ==============================================================================
# 9. APM240C: ทำการเปลี่ยนหรือแลกเช็ค
# ==============================================================================

@router.get("/apm240c/returned-cheques")
def get_apm240c_returned_cheques(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=1000),
    limit: Optional[int] = None,
    search: Optional[str] = None,
    db: Session = Depends(get_db)
):
    """List cheques for replacement / exchange"""
    ps = limit or page_size
    return get_app210c_cheques(page=page, page_size=ps, search=search, db=db)


@router.post("/apm240c/replace")
def process_apm240c_replace(req: APM240ReplaceChequeRequest, db: Session = Depends(get_db)):
    """Record cheque exchange / replacement"""
    old_chq = (req.original_cheque_no or req.old_cheque_no or "").strip()
    new_chq = (req.new_cheque_no or "").strip()
    if not old_chq or not new_chq:
        raise HTTPException(status_code=400, detail="กรุณาระบุเลขที่เช็คเดิมและเลขที่เช็คใหม่")

    # Cancel old cheque and issue replacement
    sql = text("""
        UPDATE iszdta."BIKYM2"
        SET "RDNYM2" = :new_chq, "STSYM2" = 'A'
        WHERE TRIM("RDNYM2") = :old_chq
    """)
    res = db.execute(sql, {"new_chq": new_chq, "old_chq": old_chq})
    db.commit()

    return {"status": "success", "message": f"เปลี่ยนเช็คเลขที่ {old_chq} เป็น {new_chq} เรียบร้อยแล้ว"}


# ==============================================================================
# 10. APR220C: รายงาน ตรวจสอบใบขออนุมัติจ่ายประจำวัน (Daily Approval Voucher Audit)
# ==============================================================================

@router.get("/apr220c/report")
@router.get("/apr220c")
def get_apr220c_report(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    branch_code: Optional[str] = None,
    dept_code: Optional[str] = None,
    search: Optional[str] = None,
    sort_by: str = "voucher_no",
    page: int = Query(1, ge=1),
    page_size: int = Query(500, ge=1, le=1000),
    db: Session = Depends(get_db)
):
    """Daily Payment Approval Voucher Audit Report (APR220C / BIKRT3 176)"""
    where_clauses = ["r.\"DCDRT3\" = '176'"]
    params: dict = {}

    if branch_code and branch_code != "ALL":
        where_clauses.append("TRIM(r.\"BRNRT3\") = :branch_code")
        params["branch_code"] = branch_code.strip()

    if dept_code and dept_code != "ALL":
        where_clauses.append("TRIM(r.\"DEPRT3\") = :dept_code")
        params["dept_code"] = dept_code.strip()

    # Dates
    start_num = _parse_dmy_to_yymmdd(start_date) if start_date else None
    end_num = _parse_dmy_to_yymmdd(end_date) if end_date else None

    if start_num:
        where_clauses.append("r.\"IDTRT3\" >= :start_date")
        params["start_date"] = start_num
    if end_num:
        where_clauses.append("r.\"IDTRT3\" <= :end_date")
        params["end_date"] = end_num

    where_sql = " AND ".join(where_clauses)
    order_clause = "r.\"DNORT3\" DESC" if sort_by == "voucher_no" else "r.\"IDTRT3\" DESC, r.\"DNORT3\" DESC"

    sql = text(f"""
        SELECT 
            COALESCE(r."STSRT3", 'A') AS status,
            r."DNORT3" AS voucher_no,
            r."IDTRT3" AS voucher_date,
            r."VNORT3" AS vendor_code,
            COALESCE(p."TNMRT9", v."TNMVM1", r."NARRT3") AS payee_name,
            r."DEPRT3" AS dept_code,
            r."PINRT3" AS payin_type,
            r."BAKRT3" AS bank_code,
            COALESCE(bk."TNMCDE", r."BAKRT3") AS bank_name,
            r."RGDRT3" AS cheque_no,
            r."AMTRT3" AS total_amount,
            COALESCE(r."VAMRT3", 0) AS total_tax,
            (r."AMTRT3" - COALESCE(r."VAMRT3", 0)) AS net_amount,
            r."TCFRT3" AS transfer_flag,
            r."NARRT3" AS remark
        FROM iszdta."BIKRT3" r
        LEFT JOIN iszdta."BIKRT9" p ON p."DNORT9" = r."DNORT3"
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(v."VNOVM1") = TRIM(r."VNORT3")
        LEFT JOIN iszdta."BIKCDE" bk ON bk."CIDCDE" = 'BK' AND TRIM(bk."CNOCDE") = TRIM(r."BAKRT3")
        WHERE {where_sql}
        ORDER BY {order_clause}
    """)

    rows = db.execute(sql, params).mappings().fetchall()

    items = []
    total_gross = 0.0
    total_tax = 0.0
    total_net = 0.0

    search_lower = search.lower().strip() if search else None

    for r in rows:
        v_no = int(r["voucher_no"])
        payee = (r["payee_name"] or "").strip()
        vendor_c = (r["vendor_code"] or "").strip()
        bank_n = (r["bank_name"] or "").strip()
        chq = str(r["cheque_no"] or "").strip()
        if chq == "0":
            chq = ""

        # Search filter
        if search_lower:
            text_pool = f"{v_no} {payee} {vendor_c} {bank_n} {chq}".lower()
            if search_lower not in text_pool:
                continue

        g_amt = float(r["total_amount"] or 0)
        t_amt = float(r["total_tax"] or 0)
        n_amt = float(r["net_amount"] or 0)

        total_gross += g_amt
        total_tax += t_amt
        total_net += n_amt

        items.append({
            "status": r["status"],
            "voucher_no": v_no,
            "voucher_date": int(r["voucher_date"] or 0),
            "voucher_date_formatted": _format_as400_dmy(r["voucher_date"]),
            "vendor_code": vendor_c,
            "payee_name": payee,
            "dept_code": (r["dept_code"] or "").strip(),
            "payin_type": (r["payin_type"] or "").strip(),
            "bank_code": (r["bank_code"] or "").strip(),
            "bank_name": bank_n,
            "cheque_no": chq,
            "total_amount": g_amt,
            "total_tax": t_amt,
            "net_amount": n_amt,
            "transfer_flag": r["transfer_flag"],
            "remark": (r["remark"] or "").strip(),
        })

    total_records = len(items)
    start_idx = (page - 1) * page_size
    paged_items = items[start_idx : start_idx + page_size]

    return {
        "items": paged_items,
        "total": total_records,
        "page": page,
        "page_size": page_size,
        "summary": {
            "total_count": total_records,
            "total_gross": total_gross,
            "total_tax": total_tax,
            "total_net": total_net,
        }
    }


# ==============================================================================
# 11. APR200C: รายงาน ตรวจสอบเอกสารอ้างอิงประจำวัน (Daily Reference / Invoice Audit)
# ==============================================================================

@router.get("/apr200c/report")
@router.get("/apr200c")
def get_apr200c_report(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    branch_code: Optional[str] = None,
    dept_code: Optional[str] = None,
    search: Optional[str] = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(500, ge=1, le=1000),
    db: Session = Depends(get_db)
):
    """Daily Reference Document / Invoices Audit Report (APR200C / BIKRT3 171)"""
    where_clauses = ["r.\"DCDRT3\" = '171'"]
    params: dict = {}

    if branch_code and branch_code != "ALL":
        where_clauses.append("TRIM(r.\"BRNRT3\") = :branch_code")
        params["branch_code"] = branch_code.strip()

    if dept_code and dept_code != "ALL":
        where_clauses.append("TRIM(r.\"DEPRT3\") = :dept_code")
        params["dept_code"] = dept_code.strip()

    start_num = _parse_dmy_to_yymmdd(start_date) if start_date else None
    end_num = _parse_dmy_to_yymmdd(end_date) if end_date else None

    if start_num:
        where_clauses.append("r.\"IDTRT3\" >= :start_date")
        params["start_date"] = start_num
    if end_num:
        where_clauses.append("r.\"IDTRT3\" <= :end_date")
        params["end_date"] = end_num

    where_sql = " AND ".join(where_clauses)

    sql = text(f"""
        SELECT 
            r."DNORT3" AS voucher_no,
            r."IDTRT3" AS voucher_date,
            r."RDNRT3" AS ref_doc_no,
            r."RDTRT3" AS ref_doc_date,
            r."VNORT3" AS vendor_code,
            COALESCE(v."TNMVM1", r."NARRT3") AS vendor_name,
            r."DEPRT3" AS dept_code,
            r."DDTRT3" AS due_date,
            r."AMTRT3" AS gross_amount,
            COALESCE(r."VAMRT3", 0) AS tax_amount,
            (r."AMTRT3" - COALESCE(r."VAMRT3", 0)) AS net_amount,
            r."NARRT3" AS remark
        FROM iszdta."BIKRT3" r
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(v."VNOVM1") = TRIM(r."VNORT3")
        WHERE {where_sql}
        ORDER BY r."DNORT3" DESC, r."RDNRT3" ASC
    """)

    rows = db.execute(sql, params).mappings().fetchall()

    items = []
    total_gross = 0.0
    total_tax = 0.0
    total_net = 0.0

    search_lower = search.lower().strip() if search else None

    for r in rows:
        v_no = int(r["voucher_no"])
        ref_no = (r["ref_doc_no"] or "").strip()
        v_name = (r["vendor_name"] or "").strip()
        v_code = (r["vendor_code"] or "").strip()

        if search_lower:
            text_pool = f"{v_no} {ref_no} {v_name} {v_code}".lower()
            if search_lower not in text_pool:
                continue

        g_amt = float(r["gross_amount"] or 0)
        t_amt = float(r["tax_amount"] or 0)
        n_amt = float(r["net_amount"] or 0)

        total_gross += g_amt
        total_tax += t_amt
        total_net += n_amt

        items.append({
            "voucher_no": v_no,
            "voucher_date": int(r["voucher_date"] or 0),
            "voucher_date_formatted": _format_as400_dmy(r["voucher_date"]),
            "ref_doc_no": ref_no,
            "ref_doc_date_formatted": _format_as400_dmy(r["ref_doc_date"]),
            "vendor_code": v_code,
            "vendor_name": v_name,
            "dept_code": (r["dept_code"] or "").strip(),
            "due_date_formatted": _format_as400_dmy(r["due_date"]),
            "gross_amount": g_amt,
            "tax_amount": t_amt,
            "net_amount": n_amt,
            "remark": (r["remark"] or "").strip(),
        })

    total_records = len(items)
    start_idx = (page - 1) * page_size
    paged_items = items[start_idx : start_idx + page_size]

    return {
        "items": paged_items,
        "total": total_records,
        "page": page,
        "page_size": page_size,
        "summary": {
            "total_count": total_records,
            "total_gross": total_gross,
            "total_tax": total_tax,
            "total_net": total_net,
        }
    }


# ==============================================================================
# 12. APR210C: รายงาน ตรวจสอบการจ่ายเงินประจำวัน (Daily Payment Transactions Audit)
# ==============================================================================

@router.get("/apr210c/report")
@router.get("/apr210c")
def get_apr210c_report(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    branch_code: Optional[str] = None,
    search: Optional[str] = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(500, ge=1, le=1000),
    db: Session = Depends(get_db)
):
    """Daily Payment Transactions Audit Report (APR210C / BIKRT1)"""
    where_clauses = ["1=1"]
    params: dict = {}

    if branch_code and branch_code != "ALL":
        where_clauses.append("TRIM(r.\"BRNRT1\") = :branch_code")
        params["branch_code"] = branch_code.strip()

    start_num = _parse_dmy_to_yymmdd(start_date) if start_date else None
    end_num = _parse_dmy_to_yymmdd(end_date) if end_date else None

    if start_num:
        where_clauses.append("r.\"IDTRT1\" >= :start_date")
        params["start_date"] = start_num
    if end_num:
        where_clauses.append("r.\"IDTRT1\" <= :end_date")
        params["end_date"] = end_num

    where_sql = " AND ".join(where_clauses)

    sql = text(f"""
        SELECT 
            r."DNORT1" AS payment_no,
            r."IDTRT1" AS payment_date,
            r."VNORT1" AS vendor_code,
            COALESCE(v."TNMVM1", r."NARRT1") AS payee_name,
            r."DCDRT1" AS doc_code,
            r."DEPRT1" AS dept_code,
            r."BAKRT1" AS bank_code,
            COALESCE(bk."TNMCDE", r."BAKRT1") AS bank_name,
            r."RDNRT1" AS ref_doc_no,
            r."AMTRT1" AS amount,
            r."NARRT1" AS remark
        FROM iszdta."BIKRT1" r
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(v."VNOVM1") = TRIM(r."VNORT1")
        LEFT JOIN iszdta."BIKCDE" bk ON bk."CIDCDE" = 'BK' AND TRIM(bk."CNOCDE") = TRIM(r."BAKRT1")
        WHERE {where_sql}
        ORDER BY r."DNORT1" DESC
    """)

    rows = db.execute(sql, params).mappings().fetchall()

    items = []
    total_amount = 0.0

    search_lower = search.lower().strip() if search else None

    for r in rows:
        p_no = int(r["payment_no"])
        payee = (r["payee_name"] or "").strip()
        v_code = (r["vendor_code"] or "").strip()
        bank_n = (r["bank_name"] or "").strip()
        ref_no = (r["ref_doc_no"] or "").strip()

        if search_lower:
            text_pool = f"{p_no} {payee} {v_code} {bank_n} {ref_no}".lower()
            if search_lower not in text_pool:
                continue

        amt = float(r["amount"] or 0)
        total_amount += amt

        items.append({
            "payment_no": p_no,
            "payment_date": int(r["payment_date"] or 0),
            "payment_date_formatted": _format_as400_dmy(r["payment_date"]),
            "vendor_code": v_code,
            "payee_name": payee,
            "doc_code": (r["doc_code"] or "").strip(),
            "dept_code": (r["dept_code"] or "").strip(),
            "bank_code": (r["bank_code"] or "").strip(),
            "bank_name": bank_n,
            "ref_doc_no": ref_no,
            "amount": amt,
            "remark": (r["remark"] or "").strip(),
        })

    total_records = len(items)
    start_idx = (page - 1) * page_size
    paged_items = items[start_idx : start_idx + page_size]

    return {
        "items": paged_items,
        "total": total_records,
        "page": page,
        "page_size": page_size,
        "summary": {
            "total_count": total_records,
            "total_amount": total_amount,
        }
    }

