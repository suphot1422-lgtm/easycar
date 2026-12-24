"""
Car Sales (CAR) API Router - System 7: ระบบขายรถยนต์
Blueprint: AS/400 Library ISZLIB/CARSRC (CRM210, CRM211P, CRM220, CRM230, CRM250, CRM280, CRM290)
Database: PostgreSQL schema iszdta (BIKOT5, BIKOM5, BIKSTY, BIKNB1, BIKCM1, BIKPM1, BIKCDE, PAYMAS, BIKRT4, BIKAM4)
Adheres strictly to AGENTS.md Gold Standards (Rules 2, 5, 12, 13, 14, 15, 23, 25, 27, 28).
"""
from typing import Any, Dict, List, Optional
import datetime
import math
from decimal import Decimal
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.database import get_db

router = APIRouter()


def format_as400_date(num_date: Optional[Any]) -> str:
    """Format AS/400 2-digit year YYMMDD or YYYYMMDD to DD/MM/YY per AS/400 standard."""
    if not num_date or num_date == 0:
        return ""
    try:
        s = str(int(num_date)).zfill(6)
        if len(s) == 6:
            yy, mm, dd = s[0:2], s[2:4], s[4:6]
            return f"{dd}/{mm}/{yy}"
        elif len(s) == 8:
            yyyy, mm, dd = s[0:4], s[4:6], s[6:8]
            return f"{dd}/{mm}/{yyyy[2:4]}"
        return str(num_date)
    except Exception:
        return str(num_date)


def parse_date_to_as400_yymmdd(d_str: Optional[Any]) -> int:
    """Parse date string (DD/MM/YY, DD/MM/YYYY, or YYYY-MM-DD) into AS/400 numeric YYMMDD."""
    if not d_str:
        now = datetime.datetime.now()
        return int(now.strftime("%y%m%d"))
    if isinstance(d_str, (int, float, Decimal)):
        return int(d_str)
    s = str(d_str).strip().replace("-", "/").replace(".", "/")
    parts = s.split("/")
    if len(parts) == 3:
        if len(parts[0]) == 4:  # YYYY/MM/DD
            yy = parts[0][2:4]
            mm = parts[1].zfill(2)
            dd = parts[2].zfill(2)
            return int(f"{yy}{mm}{dd}")
        else:  # DD/MM/YY or DD/MM/YYYY
            dd = parts[0].zfill(2)
            mm = parts[1].zfill(2)
            yy = parts[2][-2:]
            return int(f"{yy}{mm}{dd}")
    now = datetime.datetime.now()
    return int(now.strftime("%y%m%d"))


def parse_date_to_as400(d_str: Optional[Any]) -> Optional[int]:
    """Parse date string (DD/MM/YY, DD/MM/YYYY, or YYYY-MM-DD) into AS/400 numeric YYMMDD or None."""
    if not d_str or str(d_str).strip() == "":
        return None
    if isinstance(d_str, (int, float, Decimal)):
        return int(d_str)
    s = str(d_str).strip().replace("-", "/").replace(".", "/")
    parts = s.split("/")
    if len(parts) == 3:
        if len(parts[0]) == 4:  # YYYY/MM/DD
            yy = parts[0][2:4]
            mm = parts[1].zfill(2)
            dd = parts[2].zfill(2)
            return int(f"{yy}{mm}{dd}")
        else:  # DD/MM/YY or DD/MM/YYYY
            dd = parts[0].zfill(2)
            mm = parts[1].zfill(2)
            yy = parts[2][-2:]
            return int(f"{yy}{mm}{dd}")
    return None


# ─── Pydantic Models ─────────────────────────────────────────────────────────

class AccessoryItem(BaseModel):
    item_code: Optional[str] = None
    item_name: str
    quantity: int = 1
    unit_price: float = 0.0
    total_amount: float = 0.0
    is_free: bool = True
    warehouse: str = "GD1"
    note: Optional[str] = None


class CarBookingCreateRequest(BaseModel):
    company_code: str = "99"
    branch_code: str = "00"
    department_code: str = "01"
    order_no: Optional[int] = None
    order_date: Optional[str] = None
    customer_code: str
    customer_name: Optional[str] = None
    customer_type: str = "1"  # 1: บุคคลทั่วไป, 2: นิติบุคคล
    salesman_code: Optional[int] = None
    broker_code: Optional[str] = None

    # Vehicle Specifications
    model_code: str
    color_code: Optional[str] = None
    chassis_no: Optional[str] = None
    engine_no: Optional[str] = None
    product_type: str = "N"  # N: New, O: Old
    warehouse: str = "GD1"
    delivery_date: Optional[str] = None

    # Financial Terms
    car_price: float = 0.0
    discount_pct: float = 0.0
    discount_amount: float = 0.0
    net_price: float = 0.0
    tax_amount: float = 0.0
    sale_type: str = "S"  # S: Cash, F: Finance

    # Finance Details (If sale_type == 'F')
    finance_code: Optional[str] = None
    down_payment: float = 0.0
    finance_amount: float = 0.0
    terms_months: int = 0
    interest_rate: float = 0.0
    monthly_payment: float = 0.0

    # Additional Fees & Deposits
    red_plate_deposit: float = 0.0
    reg_fee: float = 0.0
    booking_deposit: float = 0.0
    insurance_fee: float = 0.0
    other_expenses: float = 0.0

    # Notes & Remarks
    notes: Optional[str] = None
    accessories: List[AccessoryItem] = []


class ApprovalRequest(BaseModel):
    approved_by: str = "Admin"
    is_override: bool = False
    notes: Optional[str] = None
    note1: Optional[str] = None
    note2: Optional[str] = None
    approval_no: Optional[int] = None
    approval_date: Optional[str] = None


class BatchApprovalRequest(BaseModel):
    order_nos: List[int]
    approved_by: str = "Admin"
    notes: Optional[str] = None


class CancelApprovalRequest(BaseModel):
    cancelled_by: str = "Admin"
    note1: Optional[str] = None
    note2: Optional[str] = None
    note3: Optional[str] = None
    notes: Optional[str] = None


class BatchCancelApprovalRequest(BaseModel):
    order_nos: List[int]
    cancelled_by: str = "Admin"
    note1: Optional[str] = None
    note2: Optional[str] = None
    note3: Optional[str] = None
    notes: Optional[str] = None


class FinanceCalcRequest(BaseModel):
    car_price: float
    down_payment: float
    interest_rate: float  # e.g. 2.50%
    terms_months: int     # e.g. 48, 60, 72, 84


class CarIdCardItem(BaseModel):
    seq: int = 1
    card_code: str = "001"  # CR in BIKCDE: 001=บัตรประชาชน, 002=บัตรผู้เสียภาษี, 003=บัตรประกันสังคม
    card_no: str = ""
    issue_date: Optional[str] = ""
    expire_date: Optional[str] = ""
    issue_place: Optional[str] = ""
    status: str = "A"


class CarCustomerSaveRequest(BaseModel):
    # Screen 1 (ACPNO + ACPNAM + ACPDET): ข้อมูลทั่วไปและที่อยู่ตามบัตรประชาชน
    customer_no: Optional[int] = None
    entity_type: str = "1"  # 1: บุคคลทั่วไป, 2: นิติบุคคล
    prefix: str = "1"  # PE in BIKCDE: 1=นาย, 2=นาง, 3=น.ส., 4=บจก., 5=หจก.
    first_name: str
    last_name: str = ""
    company_code: str = "99"
    branch_code: str = "00"
    status: str = "A"
    gender: Optional[str] = "M"
    marital_status: Optional[str] = "S"
    birth_date: Optional[str] = None
    nationality: Optional[str] = "THA"
    race: Optional[str] = "THA"
    religion: Optional[str] = "001"
    customer_status: Optional[str] = "01"  # ST in BIKCDE: 01=ปกติ, 02=ติดตาม
    id_card: Optional[str] = None
    phone: Optional[str] = None
    reg_address1: Optional[str] = None
    reg_address2: Optional[str] = None
    reg_zipcode: Optional[str] = None

    # Screen 2 (ACPFML - Option 1): ข้อมูลด้านครอบครัว
    spouse_first_name: Optional[str] = None
    spouse_last_name: Optional[str] = None
    spouse_birth_date: Optional[str] = None
    spouse_working: Optional[str] = "Y"  # Y=ทำงาน, N=ไม่ทำงาน
    spouse_income: float = 0.0
    children_studying: int = 0
    children_not_studying: int = 0
    # Legacy aliases
    spouse_name: Optional[str] = None
    spouse_workplace: Optional[str] = None
    spouse_phone: Optional[str] = None

    # Screen 3 (ACPACM - Option 2): ข้อมูลเกี่ยวกับการงาน
    employment_type: Optional[str] = "P"  # P=ประจำ, C=สัญญา, T=ชั่วคราว
    occupation_code: Optional[str] = None  # PBTMAS (OC in BIKCDE)
    position: Optional[str] = None  # PSTMAS (PS in BIKCDE)
    occupation: Optional[str] = None  # BUSMAS (BU in BIKCDE - ประเภทธุรกิจ)
    business_type: Optional[str] = None  # BUSMAS alias
    salary: float = 0.0
    bonus: float = 0.0
    other_income: float = 0.0
    expenses: float = 0.0
    workplace_name: Optional[str] = None
    workplace_address1: Optional[str] = None
    workplace_address2: Optional[str] = None
    workplace_zipcode: Optional[str] = None
    workplace_phone: Optional[str] = None
    hire_date: Optional[str] = None

    # Screen 4 (ACPIDF / IDFSFL - Option 3): ข้อมูลบัตรประจำตัว (BIKECI)
    id_cards: List[CarIdCardItem] = []

    # Screen 5 (ACPGRP - Option 4): ข้อมูลบ้านและที่พักอาศัย
    cur_address1: Optional[str] = None
    cur_address2: Optional[str] = None
    cur_zipcode: Optional[str] = None
    cur_phone: Optional[str] = None
    residence_start_date: Optional[str] = None
    residence_status: Optional[str] = "1"  # 1=เจ้าของบ้าน, 2=ผู้อาศัย, 3=ผู้เช่า
    monthly_rent: float = 0.0
    doc_address1: Optional[str] = None
    doc_address2: Optional[str] = None
    doc_zipcode: Optional[str] = None
    doc_phone: Optional[str] = None

    # Screen 6 (ACPEDT - Option 5): รถยนต์ที่ใช้และบุคคลอ้างอิง
    vehicle_purpose: Optional[str] = None  # VUSMAS (OB in BIKCDE)
    vehicle_brand: Optional[str] = None  # BRDMAS (BD in BIKCDE)
    leasing_company: Optional[str] = None  # LESMAS
    monthly_installment: float = 0.0  # LATMAS
    credit_card_code: Optional[str] = None  # CCDMAS (BK in BIKCDE)
    reference_person: Optional[str] = None  # GPSMAS
    reference_relation: Optional[str] = None  # RPSMAS (RT in BIKCDE)
    reference_address1: Optional[str] = None  # VA1MAS
    reference_address2: Optional[str] = None  # VA2MAS
    reference_phone: Optional[str] = None  # VPHMAS


def parse_birth_date_to_as400(b_str: Optional[str]) -> int:
    if not b_str:
        return 0
    s = str(b_str).strip().replace("-", "/").replace(".", "/")
    parts = s.split("/")
    if len(parts) == 3:
        dd = parts[0].zfill(2)
        mm = parts[1].zfill(2)
        yy = parts[2]
        if len(yy) == 2:
            val = int(yy)
            yyyy = 2500 + val
            return int(f"{yyyy}{mm}{dd}")
        elif len(yy) == 4:
            val = int(yy)
            if val < 2400:
                val += 543
            return int(f"{val}{mm}{dd}")
    elif len(s) == 6 and s.isdigit():
        dd, mm, yy = s[0:2], s[2:4], s[4:6]
        yyyy = 2500 + int(yy)
        return int(f"{yyyy}{mm}{dd}")
    elif len(s) == 8 and s.isdigit():
        # Support DDMMYYYY (BE or CE) or YYYYMMDD
        first4 = int(s[0:4])
        last4 = int(s[4:8])
        if first4 >= 1900 and first4 <= 2700 and 1 <= int(s[4:6]) <= 12:
            yyyy = first4 if first4 >= 2400 else first4 + 543
            return int(f"{yyyy}{s[4:6]}{s[6:8]}")
        yyyy = last4 if last4 >= 2400 else last4 + 543
        return int(f"{yyyy}{s[2:4]}{s[0:2]}")
    try:
        return int(b_str)
    except Exception:
        return 0


def format_birth_date_as400(num: Optional[Any]) -> str:
    if not num or num == 0:
        return ""
    try:
        iv = int(num)
        if iv <= 0:
            return ""
        s = str(iv)
        if len(s) <= 6:
            s6 = s.zfill(6)
            yy, mm, dd = s6[0:2], s6[2:4], s6[4:6]
            return f"{dd}/{mm}/25{yy}"
        s8 = s.zfill(8)
        if len(s8) == 8:
            yyyy, mm, dd = s8[0:4], s8[4:6], s8[6:8]
            return f"{dd}/{mm}/{yyyy}"
    except Exception:
        pass
    return ""


def _parse_card_date_6(d_str: Optional[str]) -> int:
    if not d_str:
        return 0
    s = str(d_str).strip().replace("-", "/").replace(".", "/")
    parts = s.split("/")
    if len(parts) == 3:
        dd = parts[0].zfill(2)
        mm = parts[1].zfill(2)
        yy = parts[2][-2:].zfill(2)
        return int(f"{yy}{mm}{dd}")
    if len(s) == 6 and s.isdigit():
        return int(f"{s[4:6]}{s[2:4]}{s[0:2]}")
    try:
        iv = int(d_str)
        return iv % 1000000 if iv > 0 else 0
    except Exception:
        return 0


def _format_card_date_6(num: Optional[Any]) -> str:
    if not num or num == 0:
        return ""
    try:
        s = str(int(num) % 1000000).zfill(6)
        return f"{s[4:6]}/{s[2:4]}/{s[0:2]}"
    except Exception:
        return ""


class CarGuarantorSaveRequest(BaseModel):
    guarantor_code: Optional[str] = None
    original_name: Optional[str] = None
    guarantor_name: Optional[str] = ""
    guarantor_name_eng: Optional[str] = None
    company_code: str = "99"
    branch_code: str = "00"
    guarantor_type: str = "1"  # 1: บุคคลทั่วไป, 2: นิติบุคคล
    prefix: Optional[str] = "1"
    first_name: Optional[str] = ""
    last_name: Optional[str] = ""
    status: str = "A"
    gender: Optional[str] = "M"
    marital_status: Optional[str] = "S"
    birth_date: Optional[str] = None
    nationality: Optional[str] = "THA"
    race: Optional[str] = "THA"
    religion: Optional[str] = "001"
    customer_status: Optional[str] = "01"
    id_card_tax_no: Optional[str] = None
    telephone: Optional[str] = None
    address_line1: Optional[str] = None
    address_line2: Optional[str] = None
    reg_zipcode: Optional[str] = None

    # Screen 2 (ACPFML - Option 1): ข้อมูลด้านครอบครัว
    spouse_first_name: Optional[str] = None
    spouse_last_name: Optional[str] = None
    spouse_birth_date: Optional[str] = None
    spouse_working: Optional[str] = "Y"
    spouse_income: float = 0.0
    children_studying: int = 0
    children_not_studying: int = 0

    # Screen 3 (ACPACM - Option 2): ข้อมูลเกี่ยวกับการงาน
    employment_type: Optional[str] = "P"
    occupation_code: Optional[str] = None
    position: Optional[str] = None
    occupation: Optional[str] = None
    business_type: Optional[str] = None
    salary: float = 0.0
    bonus: float = 0.0
    other_income: float = 0.0
    expenses: float = 0.0
    workplace_name: Optional[str] = None
    workplace_address1: Optional[str] = None
    workplace_address2: Optional[str] = None
    workplace_zipcode: Optional[str] = None
    workplace_phone: Optional[str] = None
    hire_date: Optional[str] = None

    # Screen 4 (ACPIDF / IDFSFL - Option 3): ข้อมูลบัตรประจำตัว (BIKEC1)
    id_cards: List[CarIdCardItem] = []

    # Screen 5 (ACPGRP - Option 4): ข้อมูลบ้านและที่พักอาศัย
    cur_address1: Optional[str] = None
    cur_address2: Optional[str] = None
    cur_zipcode: Optional[str] = None
    cur_phone: Optional[str] = None
    residence_start_date: Optional[str] = None
    residence_status: Optional[str] = "1"
    monthly_rent: float = 0.0
    doc_address1: Optional[str] = None
    doc_address2: Optional[str] = None
    doc_zipcode: Optional[str] = None
    doc_phone: Optional[str] = None

    # Screen 6 (ACPEDT - Option 5): รถยนต์ที่ใช้และบุคคลอ้างอิง
    vehicle_purpose: Optional[str] = None
    vehicle_brand: Optional[str] = None
    leasing_company: Optional[str] = None
    monthly_installment: float = 0.0
    credit_card_code: Optional[str] = None
    reference_person: Optional[str] = None
    reference_relation: Optional[str] = None
    reference_address1: Optional[str] = None
    reference_address2: Optional[str] = None
    reference_phone: Optional[str] = None


class CarFreeGiftSaveRequest(BaseModel):
    model_code: str
    seq_no: Optional[int] = None
    item_code: str
    qty1: float = 1.0
    qty2: float = 0.0
    unit_price1: float = 0.0
    unit_price2: float = 0.0
    status: str = "A"


class CarFreeGiftCopyRequest(BaseModel):
    source_model_code: str
    target_model_code: str
    overwrite: bool = True


class AccessoryLineItem(BaseModel):
    item_code: str
    item_name: Optional[str] = ""
    qty: float = 1.0
    unit_cost: float = 0.0
    amount: float = 0.0
    vendor_code: Optional[str] = ""


class AccessoryOrderCreateRequest(BaseModel):
    company_code: str = "99"
    branch_code: str = "00"
    issue_type: str = "1"  # 1 = P.O. (503), 2 = Installation (502), 3 = TIS Campaign (504)
    booking_order_no: int
    booking_year: Optional[int] = 26
    install_date: str  # DD/MM/YY or YYYY-MM-DD
    vendor_code: Optional[str] = ""
    cost_amount_1: float = 0.0
    cost_amount_2: float = 0.0
    has_vat: str = "N"
    vat_amount: float = 0.0
    total_amount: float = 0.0
    remarks: Optional[str] = ""
    items: List[AccessoryLineItem] = []


class AccessoryApprovalAction(BaseModel):
    approve_code: str = "Y"  # Y = Approve, N = Reject/Hold
    reject_reason: Optional[str] = None
    note1: Optional[str] = None
    note2: Optional[str] = None
    note3: Optional[str] = None


class AccessoryCancelAction(BaseModel):
    reason: Optional[str] = None


class AccessoryBatchActionRequest(BaseModel):
    order_nos: List[int]
    action: str = "APPROVE"  # APPROVE or CANCEL
    reason: Optional[str] = None


class DepositLineItem(BaseModel):
    seq: int = 1
    item_name: str
    amount: float = 0.0
    chassis_no: Optional[str] = ""


class DepositCreateRequest(BaseModel):
    company_code: str = "99"
    branch_code: str = "00"
    deposit_date: str  # DD/MM/YY or YYYY-MM-DD
    customer_code: str
    customer_name: Optional[str] = ""
    booking_order_no: Optional[int] = None
    chassis_no: Optional[str] = ""
    payment_type: str = "C"  # C = Cash, Q = Cheque, T = Transfer
    bank_code: Optional[str] = ""
    cheque_no: Optional[str] = ""
    due_date: Optional[str] = ""  # DD/MM/YY or YYYY-MM-DD
    amount: float = 0.0
    narration: Optional[str] = ""
    items: List[DepositLineItem] = []


class OtherReceiptCreateRequest(BaseModel):
    company_code: str = "99"
    branch_code: str = "00"
    doc_no: Optional[int] = None
    receipt_date: str  # DD/MM/YY or YYYY-MM-DD
    order_year: Optional[int] = None  # RYAR#
    order_no: Optional[int] = None  # RRNO#
    customer_category: str = "1"  # PAYTP# ('1': ลูกค้าทั่วไป, '2': รถในเครือ, '3': อื่นๆ)
    customer_type: str = "1"  # CTYP# ('1': บุคคลทั่วไป, '2': นิติบุคคล)
    customer_code: Optional[str] = ""  # PVNO#
    customer_name: Optional[str] = ""  # VDNM1$
    customer_address: Optional[str] = ""  # VDAD1$
    payment_type: str = "1"  # PTP# ('1': เงินสด, '2': โอนเงิน, '3': เช็ค, '4': บัตรเครดิต)
    amount: float = 0.0  # PAMT#
    clearing_type: Optional[str] = "L"  # PINTP# ('L': Local, 'U': Upcountry)
    bank_code: Optional[str] = ""  # BKCD#
    cheque_no: Optional[str] = ""  # CQNO#
    cheque_date: Optional[str] = ""  # CQDTE#
    narration: Optional[str] = ""  # NTE# / NARRT4
    chassis_no: Optional[str] = ""  # CHAS$



# ─── Helper: BIKNB1 Running Number ──────────────────────────────────────────

def get_next_biknb1_no(
    db: Session,
    company: str = "99",
    branch: str = "00",
    doc_code: str = "102",
    date_str: Optional[Any] = None,
    base_override: Optional[int] = None,
) -> int:
    """Retrieve and increment the monthly partitioned running number from BIKNB1."""
    now = datetime.datetime.now()
    year_2d = int(now.strftime("%y"))
    month = now.month

    if date_str and not hasattr(date_str, "default"):
        s = str(date_str).strip().replace("-", "/").replace(".", "/")
        parts = s.split("/")
        if len(parts) == 3:
            try:
                month = int(parts[1])
                y_part = parts[2] if len(parts[0]) != 4 else parts[0]
                year_2d = int(str(y_part)[-2:])
            except ValueError:
                pass
        elif len(s) == 6 and s.isdigit():
            try:
                month = int(s[2:4])
                year_2d = int(s[0:2])
            except ValueError:
                pass
        elif len(s) == 8 and s.isdigit():
            try:
                month = int(s[4:6])
                year_2d = int(s[2:4])
            except ValueError:
                pass

    if month < 1 or month > 12:
        month = now.month

    col_name = f"N{str(month).zfill(2)}NB1"

    sql = text(f"""
        SELECT "{col_name}"
        FROM iszdta."BIKNB1"
        WHERE TRIM("CMPNB1") = :cmp
          AND TRIM("BRNNB1") = :brn
          AND TRIM("DCDNB1") = :dcd
          AND "YARNB1" = :yar
    """)
    row = db.execute(sql, {"cmp": company, "brn": branch, "dcd": doc_code, "yar": year_2d}).fetchone()
    base_val = base_override if base_override is not None else (month * 10000)
    if not row or row[0] is None or int(row[0]) < base_val:
        current_num = base_val
    else:
        current_num = int(row[0])

    next_num = current_num + 1

    if row:
        update_sql = text(f"""
            UPDATE iszdta."BIKNB1"
            SET "{col_name}" = :next_num
            WHERE TRIM("CMPNB1") = :cmp
              AND TRIM("BRNNB1") = :brn
              AND TRIM("DCDNB1") = :dcd
              AND "YARNB1" = :yar
        """)
        db.execute(update_sql, {"next_num": next_num, "cmp": company, "brn": branch, "dcd": doc_code, "yar": year_2d})
    else:
        all_cols = [f'"N{str(m).zfill(2)}NB1"' for m in range(1, 13)]
        all_vals = [":next_num" if m == month else "0" for m in range(1, 13)]
        insert_sql = text(f"""
            INSERT INTO iszdta."BIKNB1" ("STSNB1", "CMPNB1", "BRNNB1", "DCDNB1", "YARNB1", {", ".join(all_cols)})
            VALUES ('A', :cmp, :brn, :dcd, :yar, {", ".join(all_vals)})
        """)
        db.execute(insert_sql, {"cmp": company, "brn": branch, "dcd": doc_code, "yar": year_2d, "next_num": next_num})

    db.commit()
    return next_num


def get_next_epn_gpn_from_biknb1(
    db: Session,
    company: str = "99",
    branch: str = "00",
    dcd: str = "EPN",
    commit_update: bool = False,
) -> int:
    """
    AS/400 CRM110.src (DCD='EPN') & CRM120.src (DCD='GPN') GENEPN / ADDEPN logic:
    Reads BIKNB1 where CMPNB1=company, BRNNB1='', DCDNB1=dcd, YARNB1=0.
    DIV# '00'..'09' maps to N01NB1..N10NB1 (WI = int(DIV#) + 1).
    Loops +1 if record already exists in BIKMAS (for EPN) or BIKMS1 (for GPN).
    """
    brn_idx = 1
    if branch and branch.strip().isdigit():
        idx = int(branch.strip()) + 1
        if 1 <= idx <= 12:
            brn_idx = idx
    col_name = f"N{str(brn_idx).zfill(2)}NB1"
    cmp_val = (company or "99").strip()

    row = db.execute(
        text(f"""
            SELECT "{col_name}"
            FROM iszdta."BIKNB1"
            WHERE TRIM("CMPNB1") = :cmp
              AND COALESCE(TRIM("BRNNB1"), '') = ''
              AND TRIM("DCDNB1") = :dcd
              AND "YARNB1" = 0
        """),
        {"cmp": cmp_val, "dcd": dcd},
    ).fetchone()

    wempno = int(row[0]) if (row and row[0] is not None) else (35000 if dcd == "EPN" else 0)
    tbl_name = "BIKMAS" if dcd == "EPN" else "BIKMS1"
    pk_col = "EPNMAS" if dcd == "EPN" else "EPNMS1"

    while True:
        wempno += 1
        exists = db.execute(
            text(f'SELECT 1 FROM iszdta."{tbl_name}" WHERE "{pk_col}" = :epn'),
            {"epn": wempno},
        ).scalar()
        if not exists:
            break

    if commit_update and row:
        # Caller is responsible for committing atomically with INSERT into BIKMAS/BIKMS1
        db.execute(
            text(f"""
                UPDATE iszdta."BIKNB1"
                SET "{col_name}" = :wempno
                WHERE TRIM("CMPNB1") = :cmp
                  AND COALESCE(TRIM("BRNNB1"), '') = ''
                  AND TRIM("DCDNB1") = :dcd
                  AND "YARNB1" = 0
            """),
            {"wempno": wempno, "cmp": cmp_val, "dcd": dcd},
        )

    return wempno


def get_next_car_order_no(db: Session, company: str = "99", branch: str = "00") -> int:
    """Retrieve and increment the monthly partitioned running number from BIKNB1 (Doc Code 102)."""
    return get_next_biknb1_no(db, company=company, branch=branch, doc_code="102")


# ─── 1. CRM210C: Car Booking Orders Hub ─────────────────────────────────────

@router.get("/orders")
def list_car_orders(
    search: Optional[str] = Query(None, description="Search Order No, Customer, Model, Chassis, Salesman"),
    status: Optional[str] = Query(None, description="Status filter (ALL, A=Active, C=Cancelled)"),
    approval_status: Optional[str] = Query(None, description="Approval filter: ALL, Y (Approved), N (Pending)"),
    salesman: Optional[str] = Query(None, description="Salesman code"),
    company_code: str = Query("99", description="Company code"),
    branch_code: str = Query("00", description="Branch code"),
    date_from: Optional[str] = Query(None, description="Date from (DD/MM/YY or YYYY-MM-DD)"),
    date_to: Optional[str] = Query(None, description="Date to (DD/MM/YY or YYYY-MM-DD)"),
    model_from: Optional[str] = Query(None, description="Model Code From (AS/400 FPRD#)"),
    model_to: Optional[str] = Query(None, description="Model Code To (AS/400 TPRD#)"),
    chassis_from: Optional[str] = Query(None, description="Chassis No From (AS/400 FSER#)"),
    chassis_to: Optional[str] = Query(None, description="Chassis No To (AS/400 TSER#)"),
    include_accessories: bool = Query(False, description="Include accessories sub-records (AS/400 SELECT=2)"),
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=500),
    db: Session = Depends(get_db),
):
    """
    List Car Booking Orders (CRM210 / CRM230 / CRR210 / BIKOT5 where SEQOT5 = 0) with comprehensive joins
    """
    offset = (page - 1) * limit
    conditions = ['o."SEQOT5" = 0']
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if company_code and company_code != "ALL":
        conditions.append('TRIM(o."CMPOT5") = :cmp')
        params["cmp"] = company_code.strip()

    if branch_code and branch_code != "ALL":
        conditions.append('TRIM(o."BRNOT5") = :brn')
        params["brn"] = branch_code.strip()

    if status and status.upper() not in ["ALL", "Y", "N"]:
        if status.upper() == "A":
            conditions.append('(o."STSOT5" IS NULL OR o."STSOT5" = \'A\' OR o."STSOT5" = \' \')')
        elif status.upper() == "C":
            conditions.append('o."STSOT5" = \'C\'')

    # Approval Status Filter (AS/400 CRM230 / CRR210 OPTION)
    if approval_status and approval_status.upper() != "ALL":
        if approval_status.upper() == "Y":
            conditions.append('TRIM(o."APPOT5") = \'Y\'')
        elif approval_status.upper() == "N":
            conditions.append('(o."APPOT5" IS NULL OR TRIM(o."APPOT5") != \'Y\')')
    elif status and status.upper() in ["Y", "N"]:
        if status.upper() == "Y":
            conditions.append('TRIM(o."APPOT5") = \'Y\'')
        elif status.upper() == "N":
            conditions.append('(o."APPOT5" IS NULL OR TRIM(o."APPOT5") != \'Y\')')

    if salesman:
        conditions.append('CAST(o."SMNOT5" AS TEXT) = :salesman')
        params["salesman"] = salesman.strip()

    if date_from:
        num_from = parse_date_to_as400(date_from)
        if num_from is not None:
            conditions.append('o."ODTOT5" >= :date_from')
            params["date_from"] = num_from

    if date_to:
        num_to = parse_date_to_as400(date_to)
        if num_to is not None:
            conditions.append('o."ODTOT5" <= :date_to')
            params["date_to"] = num_to

    if model_from and model_from.strip():
        conditions.append('TRIM(o."PRDOT5") >= :model_from')
        params["model_from"] = model_from.strip()

    if model_to and model_to.strip():
        conditions.append('TRIM(o."PRDOT5") <= :model_to')
        params["model_to"] = model_to.strip()

    if chassis_from and chassis_from.strip():
        conditions.append('TRIM(o."SEROT5") >= :chassis_from')
        params["chassis_from"] = chassis_from.strip()

    if chassis_to and chassis_to.strip():
        conditions.append('TRIM(o."SEROT5") <= :chassis_to')
        params["chassis_to"] = chassis_to.strip()

    if search:
        s = f"%{search.strip()}%"
        conditions.append("""
            (CAST(o."ORDOT5" AS TEXT) ILIKE :s 
             OR LPAD(CAST(o."ORDOT5" AS TEXT), 6, '0') ILIKE :s
             OR o."CNOOT5" ILIKE :s 
             OR o."PRDOT5" ILIKE :s 
             OR o."SEROT5" ILIKE :s 
             OR o."STYOT5" ILIKE :s
             OR c."TNMCM1" ILIKE :s
             OR p."TN1PM1" ILIKE :s
             OR sm."MASFNM" ILIKE :s
             OR sm."MASLNM" ILIKE :s)
        """)
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_stats = text(f"""
        SELECT 
            COUNT(*) AS total_count,
            COALESCE(SUM(CASE WHEN TRIM(o."APPOT5") = 'Y' THEN 1 ELSE 0 END), 0) AS approved_count,
            COALESCE(SUM(CASE WHEN o."APPOT5" IS NULL OR TRIM(o."APPOT5") != 'Y' THEN 1 ELSE 0 END), 0) AS pending_count,
            COALESCE(SUM(o."NETOT5"), 0) AS total_net
        FROM iszdta."BIKOT5" o
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(o."CNOOT5") = TRIM(c."CNOCM1")
        LEFT JOIN iszdta."BIKMAS" m ON m."EPNMAS" = CAST(NULLIF(REGEXP_REPLACE(SUBSTRING(TRIM(o."CNOOT5"), 2), '[^0-9]', '', 'g'), '') AS NUMERIC)
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(o."PRDOT5") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."PAYMAS" sm ON o."SMNOT5" = sm."MASEPN"
        WHERE {where_clause}
    """)
    stats_row = db.execute(sql_stats, params).mappings().fetchone()
    total = stats_row["total_count"] if stats_row else 0
    approved_count = stats_row["approved_count"] if stats_row else 0
    pending_count = stats_row["pending_count"] if stats_row else 0
    total_net = float(stats_row["total_net"] or 0) if stats_row else 0.0

    sql = text(f"""
        SELECT 
            COALESCE(o."STSOT5", 'A') AS status,
            o."ORDOT5" AS order_no,
            o."ODTOT5" AS order_date,
            TRIM(o."CMPOT5") AS company_code,
            TRIM(o."BRNOT5") AS branch_code,
            TRIM(o."DEPOT5") AS department_code,
            TRIM(o."CNOOT5") AS customer_code,
            COALESCE(
                NULLIF(TRIM(c."TNMCM1"), ''),
                (
                    SELECT 
                        TRIM(REGEXP_REPLACE(
                            r."NARRT4",
                            '^.*?(นาย|นางสาว|น\\.ส\\.|นาง|บริษัท|หจก\\.|บจก\\.)',
                            '\\1'
                        ))
                    FROM iszdta."BIKRT4" r
                    WHERE TRIM(r."CNORT4") = TRIM(o."CNOOT5") AND r."NARRT4" IS NOT NULL AND TRIM(r."NARRT4") != ''
                    LIMIT 1
                ),
                (
                    SELECT 
                        TRIM(REGEXP_REPLACE(
                            r7."NARRT7",
                            '^.*?(นาย|นางสาว|น\\.ส\\.|นาง|บริษัท|หจก\\.|บจก\\.)',
                            '\\1'
                        ))
                    FROM iszdta."BIKRT7" r7
                    WHERE (TRIM(r7."CNORT7") = TRIM(o."CNOOT5") OR r7."RORRT7" = o."ORDOT5") 
                      AND r7."NARRT7" IS NOT NULL AND TRIM(r7."NARRT7") != ''
                    LIMIT 1
                ),
                NULLIF(TRIM(CONCAT(
                    CASE WHEN m."PREMAS" = '1' THEN 'นาย' 
                         WHEN m."PREMAS" = '2' THEN 'นาง' 
                         WHEN m."PREMAS" = '3' THEN 'น.ส.' 
                         ELSE '' END,
                    m."FNMMAS", ' ', m."LNMMAS"
                )), ''),
                TRIM(o."CNOOT5")
            ) AS customer_name,
            TRIM(o."PRDOT5") AS model_code,
            COALESCE(TRIM(p."TN1PM1"), TRIM(o."PRDOT5")) AS model_name,
            TRIM(o."COLOT5") AS color_code,
            COALESCE(TRIM(col."TNMCDE"), '') AS color_name,
            TRIM(o."SEROT5") AS chassis_no,
            TRIM(o."STYOT5") AS engine_no,
            COALESCE(o."UP1OT5", 0) AS unit_price,
            COALESCE(o."PDCOT5", 0) AS discount_pct,
            COALESCE(o."PDAOT5", 0) AS discount_amount,
            COALESCE(o."NETOT5", 0) AS net_amount,
            COALESCE(o."TAXOT5", 0) AS tax_amount,
            COALESCE(o."DWTOT5", 0) AS down_payment,
            TRIM(o."STPOT5") AS sale_type,
            TRIM(o."FCDOT5") AS finance_code,
            COALESCE(TRIM(fc."TNMCM1"), '') AS finance_name,
            COALESCE(o."NLEOT5", 0) AS terms_months,
            COALESCE(o."RATOT5", 0) AS interest_rate,
            COALESCE(o."PMMOT5", 0) AS monthly_payment,
            COALESCE(o."CM1OT5", 0) AS other_expenses,
            COALESCE(o."CM2OT5", 0) AS red_plate_deposit,
            COALESCE(om."CM3OM5", 0) AS reg_fee,
            COALESCE(om."CM4OM5", 0) AS booking_deposit,
            COALESCE(om."CM5OM5", 0) AS insurance_fee,
            o."SMNOT5" AS salesman_code,
            COALESCE(NULLIF(TRIM(sm."MASFNM") || ' ' || TRIM(sm."MASLNM"), ' '), '') AS salesman_name,
            o."RDTOT5" AS delivery_date,
            TRIM(o."APPOT5") AS is_approved,
            o."APDOT5" AS approved_date,
            TRIM(o."USROT5") AS approved_by,
            COALESCE(om."APNOM5", 0) AS approval_no,
            TRIM(o."PRTOT5") AS print_status,
            TRIM(o."NT1OT5") AS note1,
            TRIM(o."NT2OT5") AS note2,
            (SELECT COUNT(*) FROM iszdta."BIKOT5" acc WHERE acc."ORDOT5" = o."ORDOT5" AND acc."SEQOT5" > 0) AS accessories_count
        FROM iszdta."BIKOT5" o
        LEFT JOIN iszdta."BIKOM5" om ON om."ORDOM5" = o."ORDOT5" AND om."SEQOM5" = 0
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(o."CNOOT5") = TRIM(c."CNOCM1")
        LEFT JOIN iszdta."BIKMAS" m ON m."EPNMAS" = CAST(NULLIF(REGEXP_REPLACE(SUBSTRING(TRIM(o."CNOOT5"), 2), '[^0-9]', '', 'g'), '') AS NUMERIC)
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(o."PRDOT5") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKCDE" col ON col."CIDCDE" = 'IC' AND TRIM(col."CNOCDE") = TRIM(o."COLOT5")
        LEFT JOIN iszdta."BIKCM1" fc ON TRIM(o."FCDOT5") = TRIM(fc."CNOCM1")
        LEFT JOIN iszdta."PAYMAS" sm ON o."SMNOT5" = sm."MASEPN"
        WHERE {where_clause}
        ORDER BY o."ORDOT5" DESC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []

    for r in rows:
        item = dict(r)
        item["order_no"] = int(item["order_no"] or 0)
        item["order_date_formatted"] = format_as400_date(item["order_date"])
        item["delivery_date_formatted"] = format_as400_date(item["delivery_date"])
        item["approved_date_formatted"] = format_as400_date(item["approved_date"])
        item["unit_price"] = float(item["unit_price"])
        item["discount_pct"] = float(item["discount_pct"])
        item["discount_amount"] = float(item["discount_amount"])
        item["net_amount"] = float(item["net_amount"])
        item["tax_amount"] = float(item["tax_amount"])
        item["down_payment"] = float(item["down_payment"])
        item["monthly_payment"] = float(item["monthly_payment"])
        item["interest_rate"] = float(item["interest_rate"])
        item["terms_months"] = int(item["terms_months"])
        item["other_expenses"] = float(item["other_expenses"])
        item["red_plate_deposit"] = float(item["red_plate_deposit"])
        item["reg_fee"] = float(item["reg_fee"])
        item["booking_deposit"] = float(item["booking_deposit"])
        item["insurance_fee"] = float(item["insurance_fee"])
        item["is_approved"] = item["is_approved"] == "Y"
        item["approved_by"] = item["approved_by"] or ""
        item["approval_no"] = int(item["approval_no"] or 0)
        item["is_printed"] = item["print_status"] == "Y"
        item["accessories_count"] = int(item["accessories_count"] or 0)
        items.append(item)

    if include_accessories and items:
        order_nos = [it["order_no"] for it in items]
        acc_sql = text("""
            SELECT 
                "ORDOT5" AS order_no,
                "SEQOT5" AS seq_no,
                TRIM("FPDOT5") AS item_name,
                COALESCE("FQ1OT5", 1) AS quantity,
                COALESCE("FU1OT5", 0) AS unit_price,
                COALESCE("FPAOT5", 0) AS total_amount,
                TRIM("FGDOT5") AS is_free_raw,
                TRIM("FWHOT5") AS warehouse
            FROM iszdta."BIKOT5"
            WHERE "ORDOT5" = ANY(:order_nos) AND "SEQOT5" > 0
            ORDER BY "ORDOT5", "SEQOT5" ASC
        """)
        acc_rows = db.execute(acc_sql, {"order_nos": order_nos}).mappings().fetchall()
        acc_by_order: Dict[int, list] = {}
        for a in acc_rows:
            ono = int(a["order_no"])
            if ono not in acc_by_order:
                acc_by_order[ono] = []
            acc_by_order[ono].append({
                "seq_no": int(a["seq_no"]),
                "item_name": a["item_name"] or "",
                "quantity": int(a["quantity"]),
                "unit_price": float(a["unit_price"]),
                "total_amount": float(a["total_amount"]),
                "is_free": a["is_free_raw"] in ("1", "Y", "0", None),
                "warehouse": a["warehouse"] or "GD1",
            })
        for it in items:
            it["accessories"] = acc_by_order.get(it["order_no"], [])

    return {
        "total": total,
        "approved_count": approved_count,
        "pending_count": pending_count,
        "total_net_amount": round(total_net, 2),
        "items": items,
        "page": page,
        "limit": limit,
    }


# ─── 2. CRM210C: Next Available Order Number ────────────────────────────────

@router.get("/orders/next-no")
def get_next_order_number(
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    db: Session = Depends(get_db),
):
    """
    Get the next available order number from BIKNB1 for Car Sales Orders (Doc Code 102).
    """
    now = datetime.datetime.now()
    year_2d = int(now.strftime("%y"))
    month = now.month
    col_name = f"N{str(month).zfill(2)}NB1"

    sql = text(f"""
        SELECT "{col_name}"
        FROM iszdta."BIKNB1"
        WHERE TRIM("CMPNB1") = :cmp
          AND TRIM("BRNNB1") = :brn
          AND TRIM("DCDNB1") = '102'
          AND "YARNB1" = :yar
    """)
    row = db.execute(sql, {"cmp": company_code, "brn": branch_code, "yar": year_2d}).fetchone()
    base_val = month * 10000
    if not row or row[0] is None or row[0] < base_val:
        current_num = base_val
    else:
        current_num = int(row[0])

    next_num = current_num + 1

    return {
        "company_code": company_code,
        "branch_code": branch_code,
        "year": year_2d,
        "month": month,
        "current_no": current_num,
        "next_order_no": next_num,
    }


# ─── 3. CRM210C: Order Details with Accessories & Deposits ──────────────────

@router.get("/orders/{order_no}")
def get_car_order_details(order_no: int, db: Session = Depends(get_db)):
    """
    Get full car sales order (CRM210) with Customer, Accessories, and Deposits
    """
    sql = text("""
        SELECT 
            COALESCE(o."STSOT5", 'A') AS status,
            o."ORDOT5" AS order_no,
            o."ODTOT5" AS order_date,
            TRIM(o."CMPOT5") AS company_code,
            TRIM(o."BRNOT5") AS branch_code,
            TRIM(o."DEPOT5") AS department_code,
            TRIM(o."CNOOT5") AS customer_code,
            COALESCE(
                NULLIF(TRIM(c."TNMCM1"), ''),
                (
                    SELECT 
                        TRIM(REGEXP_REPLACE(
                            r."NARRT4",
                            '^.*?(นาย|นางสาว|น\\.ส\\.|นาง|บริษัท|หจก\\.|บจก\\.)',
                            '\\1'
                        ))
                    FROM iszdta."BIKRT4" r
                    WHERE TRIM(r."CNORT4") = TRIM(o."CNOOT5") AND r."NARRT4" IS NOT NULL AND TRIM(r."NARRT4") != ''
                    LIMIT 1
                ),
                (
                    SELECT 
                        TRIM(REGEXP_REPLACE(
                            r7."NARRT7",
                            '^.*?(นาย|นางสาว|น\\.ส\\.|นาง|บริษัท|หจก\\.|บจก\\.)',
                            '\\1'
                        ))
                    FROM iszdta."BIKRT7" r7
                    WHERE (TRIM(r7."CNORT7") = TRIM(o."CNOOT5") OR r7."RORRT7" = o."ORDOT5") 
                      AND r7."NARRT7" IS NOT NULL AND TRIM(r7."NARRT7") != ''
                    LIMIT 1
                ),
                NULLIF(TRIM(CONCAT(
                    CASE WHEN m."PREMAS" = '1' THEN 'นาย' 
                         WHEN m."PREMAS" = '2' THEN 'นาง' 
                         WHEN m."PREMAS" = '3' THEN 'น.ส.' 
                         ELSE '' END,
                    m."FNMMAS", ' ', m."LNMMAS"
                )), ''),
                TRIM(o."CNOOT5")
            ) AS customer_name,
            COALESCE(TRIM(c."TA1CM1"), TRIM(m."AD1MAS"), '') AS customer_address1,
            COALESCE(TRIM(c."TA2CM1"), TRIM(m."AD2MAS"), '') AS customer_address2,
            COALESCE(TRIM(m."PHNMAS"), '') AS customer_phone,
            COALESCE(TRIM(e."CDNECI"), '') AS customer_tax_id,
            TRIM(o."PRDOT5") AS model_code,
            COALESCE(TRIM(p."TN1PM1"), TRIM(o."PRDOT5")) AS model_name,
            TRIM(o."COLOT5") AS color_code,
            COALESCE(TRIM(col."TNMCDE"), '') AS color_name,
            TRIM(o."SEROT5") AS chassis_no,
            TRIM(o."STYOT5") AS engine_no,
            TRIM(o."WHSOT5") AS warehouse,
            COALESCE(TRIM(wh."TNMCDE"), '') AS warehouse_name,
            TRIM(o."PTYOT5") AS product_type,
            COALESCE(o."UP1OT5", 0) AS unit_price,
            COALESCE(o."PDCOT5", 0) AS discount_pct,
            COALESCE(o."PDAOT5", 0) AS discount_amount,
            COALESCE(o."NETOT5", 0) AS net_amount,
            COALESCE(o."TAXOT5", 0) AS tax_amount,
            COALESCE(o."DWTOT5", 0) AS down_payment,
            COALESCE(o."PPYOT5", 0) AS finance_amount,
            TRIM(o."STPOT5") AS sale_type,
            TRIM(o."FCDOT5") AS finance_code,
            COALESCE(TRIM(fc."TNMCM1"), '') AS finance_name,
            COALESCE(o."NLEOT5", 0) AS terms_months,
            COALESCE(o."RATOT5", 0) AS interest_rate,
            COALESCE(o."PMMOT5", 0) AS monthly_payment,
            COALESCE(o."CM1OT5", 0) AS other_expenses,
            COALESCE(o."CM2OT5", 0) AS red_plate_deposit,
            COALESCE(om."CM3OM5", 0) AS reg_fee,
            COALESCE(om."CM4OM5", 0) AS booking_deposit,
            COALESCE(om."CM5OM5", 0) AS insurance_fee,
            o."SMNOT5" AS salesman_code,
            COALESCE(NULLIF(TRIM(sm."MASFNM") || ' ' || TRIM(sm."MASLNM"), ' '), '') AS salesman_name,
            TRIM(o."BRKOT5") AS broker_code,
            o."RDTOT5" AS delivery_date,
            TRIM(o."APPOT5") AS is_approved,
            o."APDOT5" AS approved_date,
            TRIM(o."USROT5") AS approved_by,
            COALESCE(om."APNOM5", 0) AS approval_no,
            TRIM(o."PRTOT5") AS print_status,
            TRIM(o."NT1OT5") AS note1,
            TRIM(o."NT2OT5") AS note2,
            TRIM(o."NT3OT5") AS note3,
            TRIM(o."NT4OT5") AS note4,
            TRIM(o."USROT5") AS user_code
        FROM iszdta."BIKOT5" o
        LEFT JOIN iszdta."BIKOM5" om ON om."ORDOM5" = o."ORDOT5" AND om."SEQOM5" = 0
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(o."CNOOT5") = TRIM(c."CNOCM1")
        LEFT JOIN iszdta."BIKMAS" m ON m."EPNMAS" = CAST(NULLIF(REGEXP_REPLACE(SUBSTRING(TRIM(o."CNOOT5"), 2), '[^0-9]', '', 'g'), '') AS NUMERIC)
        LEFT JOIN iszdta."BIKECI" e ON e."EPNECI" = m."EPNMAS" AND (e."CDCECI" = '001' OR e."CDCECI" IS NULL)
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(o."PRDOT5") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKCDE" col ON col."CIDCDE" = 'IC' AND TRIM(col."CNOCDE") = TRIM(o."COLOT5")
        LEFT JOIN iszdta."BIKCDE" wh ON wh."CIDCDE" = 'WH' AND TRIM(wh."CNOCDE") = TRIM(o."WHSOT5")
        LEFT JOIN iszdta."BIKCM1" fc ON TRIM(o."FCDOT5") = TRIM(fc."CNOCM1")
        LEFT JOIN iszdta."PAYMAS" sm ON o."SMNOT5" = sm."MASEPN"
        WHERE o."ORDOT5" = :ord AND o."SEQOT5" = 0
        LIMIT 1
    """)
    row = db.execute(sql, {"ord": order_no}).mappings().fetchone()
    if not row:
        raise HTTPException(status_code=404, detail=f"Car Order {order_no} not found")

    data = dict(row)
    data["order_no"] = int(data["order_no"] or 0)
    data["order_date_formatted"] = format_as400_date(data.get("order_date"))
    data["delivery_date_formatted"] = format_as400_date(data.get("delivery_date"))
    data["approved_date_formatted"] = format_as400_date(data.get("approved_date"))
    data["unit_price"] = float(data.get("unit_price") or 0)
    data["discount_pct"] = float(data.get("discount_pct") or 0)
    data["discount_amount"] = float(data.get("discount_amount") or 0)
    data["net_amount"] = float(data.get("net_amount") or 0)
    data["tax_amount"] = float(data.get("tax_amount") or 0)
    data["down_payment"] = float(data.get("down_payment") or 0)
    data["finance_amount"] = float(data.get("finance_amount") or 0)
    data["monthly_payment"] = float(data.get("monthly_payment") or 0)
    data["interest_rate"] = float(data.get("interest_rate") or 0)
    data["terms_months"] = int(data.get("terms_months") or 0)
    data["other_expenses"] = float(data.get("other_expenses") or 0)
    data["red_plate_deposit"] = float(data.get("red_plate_deposit") or 0)
    data["reg_fee"] = float(data.get("reg_fee") or 0)
    data["booking_deposit"] = float(data.get("booking_deposit") or 0)
    data["insurance_fee"] = float(data.get("insurance_fee") or 0)
    data["is_approved"] = (data.get("is_approved") or "").strip() == "Y"
    data["approved_by"] = data.get("approved_by") or ""
    data["approval_no"] = int(data.get("approval_no") or 0)
    data["is_printed"] = (data.get("print_status") or "").strip() == "Y"

    expenses = [
        {"code": "EXP1", "name": "ค่าใช้จ่ายอื่นๆ (Other Expenses)", "amount": data["other_expenses"]},
        {"code": "EXP2", "name": "เงินมัดจำป้ายแดง (Red Plate Deposit)", "amount": data["red_plate_deposit"]},
        {"code": "EXP3", "name": "ค่าจดทะเบียน (Registration Fee)", "amount": data["reg_fee"]},
        {"code": "EXP4", "name": "เงินมัดจำ / ค่าจอง (Booking Deposit)", "amount": data["booking_deposit"]},
        {"code": "EXP5", "name": "ค่าประกันภัย / พ.ร.บ. (Insurance Fee)", "amount": data["insurance_fee"]},
    ]
    data["expenses"] = expenses

    # Query accessories & free goods from BIKOT5 where SEQOT5 > 0
    acc_sql = text("""
        SELECT 
            "SEQOT5" AS seq_no,
            TRIM("FPDOT5") AS item_name,
            COALESCE("FQ1OT5", 1) AS quantity,
            COALESCE("FU1OT5", 0) AS unit_price,
            COALESCE("FPAOT5", 0) AS total_amount,
            TRIM("FGDOT5") AS is_free_raw,
            TRIM("FWHOT5") AS warehouse
        FROM iszdta."BIKOT5"
        WHERE "ORDOT5" = :ord AND "SEQOT5" > 0
        ORDER BY "SEQOT5" ASC
    """)
    acc_rows = db.execute(acc_sql, {"ord": order_no}).mappings().fetchall()
    data["accessories"] = [
        {
            "seq_no": int(a["seq_no"]),
            "item_name": a["item_name"] or "",
            "quantity": int(a["quantity"]),
            "unit_price": float(a["unit_price"]),
            "total_amount": float(a["total_amount"]),
            "is_free": a["is_free_raw"] in ("1", "Y", "0", None),
            "warehouse": a["warehouse"] or "GD1",
        }
        for a in acc_rows
    ]

    # Query linked deposits from BIKRT4
    cno = data.get("customer_code") or ""
    if cno:
        dep_sql = text("""
            SELECT 
                "RDNRT4" AS deposit_doc_no,
                "RDTRT4" AS deposit_date,
                COALESCE("AMTRT4", 0) AS deposit_amount,
                TRIM("PTPRT4") AS payment_type,
                TRIM("BAKRT4") AS bank_code,
                TRIM("NOTRT4") AS cheque_no,
                TRIM("NARRT4") AS narration
            FROM iszdta."BIKRT4"
            WHERE TRIM("CNORT4") = :cno
            ORDER BY "RDTRT4" DESC
        """)
        dep_rows = db.execute(dep_sql, {"cno": cno}).mappings().fetchall()
        data["deposits"] = [
            {
                "deposit_doc_no": int(d["deposit_doc_no"]),
                "deposit_date_formatted": format_as400_date(d["deposit_date"]),
                "deposit_amount": float(d["deposit_amount"]),
                "payment_type": d["payment_type"],
                "bank_code": d["bank_code"],
                "cheque_no": d["cheque_no"],
                "narration": d["narration"],
            }
            for d in dep_rows
        ]
    else:
        data["deposits"] = []

    return data


# ─── 4. CRM210C: Create Car Booking Order (POST) ────────────────────────────

@router.post("/orders")
def create_car_booking_order(req: CarBookingCreateRequest, db: Session = Depends(get_db)):
    """
    Create a new Car Booking Order (CRM210C):
    Writes header (SEQ=0) & accessories (SEQ>0) to BIKOT5 and BIKOM5,
    reserves chassis in BIKSTY, and updates BIKNB1 running number.
    """
    company = req.company_code.strip() or "99"
    branch = req.branch_code.strip() or "00"
    dept = req.department_code.strip() or "01"
    now = datetime.datetime.now()
    year_2d = int(now.strftime("%y"))

    # Determine order number
    if req.order_no and req.order_no > 0:
        order_no = req.order_no
    else:
        order_no = get_next_car_order_no(db, company, branch)

    order_date_num = parse_date_to_as400_yymmdd(req.order_date)
    delivery_date_num = parse_date_to_as400_yymmdd(req.delivery_date) if req.delivery_date else 0
    cno = req.customer_code.strip()
    ser = req.chassis_no.strip() if req.chassis_no else ""
    eng = req.engine_no.strip() if req.engine_no else ""
    prd = req.model_code.strip()
    col = req.color_code.strip() if req.color_code else ""

    # 1. Insert Header into BIKOT5 (SEQOT5 = 0)
    sql_header = text("""
        INSERT INTO iszdta."BIKOT5" (
            "STSOT5", "YAROT5", "CMPOT5", "BRNOT5", "DCDOT5", "ORDOT5", "SEQOT5",
            "ODTOT5", "DEPOT5", "CNOOT5", "ETYOT5", "SMNOT5", "BRKOT5", "GN1OT5",
            "SEROT5", "STYOT5", "WHSOT5", "PRCOT5", "PTYOT5", "PRDOT5", "COLOT5",
            "QO1OT5", "UP1OT5", "PDCOT5", "PDAOT5", "NETOT5", "TAXOT5", "STPOT5",
            "FCDOT5", "DWTOT5", "PPYOT5", "NLEOT5", "RATOT5", "PMMOT5",
            "CM1OT5", "CM2OT5",
            "APPOT5", "RDTOT5", "NT1OT5", "PRTOT5", "USROT5"
        ) VALUES (
            'A', :yar, :cmp, :brn, '102', :ord, 0,
            :odte, :dep, :cno, :cno, :smn, :brk, :brk,
            :ser, :eng, :whs, 'U', :pty, :prd, :col,
            1, :price, :dpct, :damt, :net, :tax, :styp,
            :fcd, :dwat, :famt, :nle, :rat, :pmm,
            :cm1, :cm2,
            'N', :rdte, :note, 'N', 'WEB'
        )
    """)
    db.execute(sql_header, {
        "yar": year_2d, "cmp": company, "brn": branch, "ord": order_no,
        "odte": order_date_num, "dep": dept, "cno": cno,
        "smn": req.salesman_code or 0, "brk": req.broker_code or "",
        "ser": ser, "eng": eng, "whs": req.warehouse or "GD1", "pty": req.product_type,
        "prd": prd, "col": col, "price": req.car_price, "dpct": req.discount_pct,
        "damt": req.discount_amount, "net": req.net_price, "tax": req.tax_amount,
        "styp": req.sale_type, "fcd": req.finance_code or "", "dwat": req.down_payment,
        "famt": req.finance_amount, "nle": req.terms_months, "rat": req.interest_rate,
        "pmm": req.monthly_payment, "cm1": req.other_expenses, "cm2": req.red_plate_deposit,
        "rdte": delivery_date_num, "note": (req.notes or "")[:30],
    })

    # Mirror to BIKOM5 header (SEQOM5 = 0)
    sql_om5_hdr = text("""
        INSERT INTO iszdta."BIKOM5" (
            "STSOM5", "YAROM5", "CMPOM5", "BRNOM5", "DCDOM5", "ORDOM5", "SEQOM5",
            "ODTOM5", "DEPOM5", "CNOOM5", "SMNOM5", "SEROM5", "PRDOM5", "COLOM5",
            "QO1OM5", "UP1OM5", "NETOM5", "TAXOM5", "STPOM5", "FCDOM5", "DWTOM5",
            "NLEOM5", "RATOM5", "PMMOM5",
            "CM1OM5", "CM2OM5", "CM3OM5", "CM4OM5", "CM5OM5",
            "APPOM5", "USROM5"
        ) VALUES (
            'A', :yar, :cmp, :brn, '102', :ord, 0,
            :odte, :dep, :cno, :smn, :ser, :prd, :col,
            1, :price, :net, :tax, :styp, :fcd, :dwat,
            :nle, :rat, :pmm,
            :cm1, :cm2, :cm3, :cm4, :cm5,
            'N', 'WEB'
        )
    """)
    db.execute(sql_om5_hdr, {
        "yar": year_2d, "cmp": company, "brn": branch, "ord": order_no,
        "odte": order_date_num, "dep": dept, "cno": cno,
        "smn": req.salesman_code or 0, "ser": ser, "prd": prd, "col": col,
        "price": req.car_price, "net": req.net_price, "tax": req.tax_amount,
        "styp": req.sale_type, "fcd": req.finance_code or "", "dwat": req.down_payment,
        "nle": req.terms_months, "rat": req.interest_rate, "pmm": req.monthly_payment,
        "cm1": req.other_expenses, "cm2": req.red_plate_deposit,
        "cm3": req.reg_fee, "cm4": req.booking_deposit, "cm5": req.insurance_fee,
    })

    # 2. Insert Accessories into BIKOT5 & BIKOM5 (SEQ > 0)
    for idx, acc in enumerate(req.accessories, start=1):
        is_free_val = "1" if acc.is_free else "0"
        sql_acc = text("""
            INSERT INTO iszdta."BIKOT5" (
                "STSOT5", "YAROT5", "CMPOT5", "BRNOT5", "DCDOT5", "ORDOT5", "SEQOT5",
                "ODTOT5", "DEPOT5", "CNOOT5", "SEROT5", "FPDOT5", "FQ1OT5",
                "FU1OT5", "FPAOT5", "FGDOT5", "FWHOT5", "USROT5"
            ) VALUES (
                'A', :yar, :cmp, :brn, '102', :ord, :seq,
                :odte, :dep, :cno, :ser, :fpd, :fqty,
                :funt, :fpa, :fgd, :fwh, 'WEB'
            )
        """)
        db.execute(sql_acc, {
            "yar": year_2d, "cmp": company, "brn": branch, "ord": order_no, "seq": idx,
            "odte": order_date_num, "dep": dept, "cno": cno, "ser": ser,
            "fpd": (acc.item_name or acc.item_code or "")[:20],
            "fqty": acc.quantity, "funt": acc.unit_price, "fpa": acc.total_amount,
            "fgd": is_free_val, "fwh": acc.warehouse or "GD1",
        })

        sql_om5_acc = text("""
            INSERT INTO iszdta."BIKOM5" (
                "STSOM5", "YAROM5", "CMPOM5", "BRNOM5", "DCDOM5", "ORDOM5", "SEQOM5",
                "ODTOM5", "DEPOM5", "CNOOM5", "SEROM5", "PRDOM5", "QO1OM5",
                "UP1OM5", "NETOM5", "FGDOM5", "USROM5"
            ) VALUES (
                'A', :yar, :cmp, :brn, '102', :ord, :seq,
                :odte, :dep, :cno, :ser, :fpd, :fqty,
                :funt, :fpa, :fgd, 'WEB'
            )
        """)
        db.execute(sql_om5_acc, {
            "yar": year_2d, "cmp": company, "brn": branch, "ord": order_no, "seq": idx,
            "odte": order_date_num, "dep": dept, "cno": cno, "ser": ser,
            "fpd": (acc.item_name or acc.item_code or "")[:20],
            "fqty": acc.quantity, "funt": acc.unit_price, "fpa": acc.total_amount,
            "fgd": is_free_val,
        })

    # 3. Reserve chassis in BIKSTY if selected
    if ser:
        sql_sty = text("""
            UPDATE iszdta."BIKSTY"
            SET "STSSTY" = 'A',
                "CNOSTY" = :cno
            WHERE TRIM("SERSTY") = :ser
        """)
        db.execute(sql_sty, {"cno": cno, "ser": ser})

    db.commit()

    return {
        "success": True,
        "message": f"บันทึกใบสั่งจองรถยนต์เลขที่ {order_no} เรียบร้อยแล้ว",
        "order_no": order_no,
        "order_date_formatted": format_as400_date(order_date_num),
        "customer_code": cno,
        "chassis_no": ser,
        "net_price": req.net_price,
    }


# ─── 5. CRM210C: Update Car Booking Order (PUT) ────────────────────────────

@router.put("/orders/{order_no}")
def update_car_booking_order(order_no: int, req: CarBookingCreateRequest, db: Session = Depends(get_db)):
    """
    Update an existing Car Booking Order (CRM210C):
    Updates BIKOT5 & BIKOM5 header and re-synchronizes accessory lines.
    """
    sql_check = text('SELECT "SEROT5", "CNOOT5" FROM iszdta."BIKOT5" WHERE "ORDOT5" = :ord AND "SEQOT5" = 0')
    existing = db.execute(sql_check, {"ord": order_no}).fetchone()
    if not existing:
        raise HTTPException(status_code=404, detail=f"Car Order {order_no} not found")

    old_ser = (existing[0] or "").strip()
    order_date_num = parse_date_to_as400_yymmdd(req.order_date)
    delivery_date_num = parse_date_to_as400_yymmdd(req.delivery_date) if req.delivery_date else 0
    cno = req.customer_code.strip()
    ser = req.chassis_no.strip() if req.chassis_no else ""
    eng = req.engine_no.strip() if req.engine_no else ""
    prd = req.model_code.strip()
    col = req.color_code.strip() if req.color_code else ""
    year_2d = int(datetime.datetime.now().strftime("%y"))

    # Update Header in BIKOT5
    sql_update_hdr = text("""
        UPDATE iszdta."BIKOT5"
        SET "ODTOT5" = :odte,
            "DEPOT5" = :dep,
            "CNOOT5" = :cno,
            "ETYOT5" = :cno,
            "SMNOT5" = :smn,
            "BRKOT5" = :brk,
            "SEROT5" = :ser,
            "STYOT5" = :eng,
            "WHSOT5" = :whs,
            "PTYOT5" = :pty,
            "PRDOT5" = :prd,
            "COLOT5" = :col,
            "UP1OT5" = :price,
            "PDCOT5" = :dpct,
            "PDAOT5" = :damt,
            "NETOT5" = :net,
            "TAXOT5" = :tax,
            "STPOT5" = :styp,
            "FCDOT5" = :fcd,
            "DWTOT5" = :dwat,
            "PPYOT5" = :famt,
            "NLEOT5" = :nle,
            "RATOT5" = :rat,
            "PMMOT5" = :pmm,
            "CM1OT5" = :cm1,
            "CM2OT5" = :cm2,
            "RDTOT5" = :rdte,
            "NT1OT5" = :note,
            "USROT5" = 'WEB'
        WHERE "ORDOT5" = :ord AND "SEQOT5" = 0
    """)
    db.execute(sql_update_hdr, {
        "ord": order_no, "odte": order_date_num, "dep": req.department_code,
        "cno": cno, "smn": req.salesman_code or 0, "brk": req.broker_code or "",
        "ser": ser, "eng": eng, "whs": req.warehouse or "GD1", "pty": req.product_type,
        "prd": prd, "col": col, "price": req.car_price, "dpct": req.discount_pct,
        "damt": req.discount_amount, "net": req.net_price, "tax": req.tax_amount,
        "styp": req.sale_type, "fcd": req.finance_code or "", "dwat": req.down_payment,
        "famt": req.finance_amount, "nle": req.terms_months, "rat": req.interest_rate,
        "pmm": req.monthly_payment, "cm1": req.other_expenses, "cm2": req.red_plate_deposit,
        "rdte": delivery_date_num, "note": (req.notes or "")[:30],
    })

    # Update BIKOM5 Header
    sql_om5_update = text("""
        UPDATE iszdta."BIKOM5"
        SET "ODTOM5" = :odte,
            "CNOOM5" = :cno,
            "SMNOM5" = :smn,
            "SEROM5" = :ser,
            "PRDOM5" = :prd,
            "COLOM5" = :col,
            "UP1OM5" = :price,
            "NETOM5" = :net,
            "TAXOM5" = :tax,
            "STPOM5" = :styp,
            "FCDOM5" = :fcd,
            "DWTOM5" = :dwat,
            "NLEOM5" = :nle,
            "RATOM5" = :rat,
            "PMMOM5" = :pmm,
            "CM1OM5" = :cm1,
            "CM2OM5" = :cm2,
            "CM3OM5" = :cm3,
            "CM4OM5" = :cm4,
            "CM5OM5" = :cm5
        WHERE "ORDOM5" = :ord AND "SEQOM5" = 0
    """)
    db.execute(sql_om5_update, {
        "ord": order_no, "odte": order_date_num, "cno": cno,
        "smn": req.salesman_code or 0, "ser": ser, "prd": prd, "col": col,
        "price": req.car_price, "net": req.net_price, "tax": req.tax_amount,
        "styp": req.sale_type, "fcd": req.finance_code or "", "dwat": req.down_payment,
        "nle": req.terms_months, "rat": req.interest_rate, "pmm": req.monthly_payment,
        "cm1": req.other_expenses, "cm2": req.red_plate_deposit,
        "cm3": req.reg_fee, "cm4": req.booking_deposit, "cm5": req.insurance_fee,
    })

    # Delete existing accessory lines
    db.execute(text('DELETE FROM iszdta."BIKOT5" WHERE "ORDOT5" = :ord AND "SEQOT5" > 0'), {"ord": order_no})
    db.execute(text('DELETE FROM iszdta."BIKOM5" WHERE "ORDOT5" = :ord AND "SEQOM5" > 0'), {"ord": order_no})

    # Insert updated accessory lines
    for idx, acc in enumerate(req.accessories, start=1):
        is_free_val = "1" if acc.is_free else "0"
        sql_acc = text("""
            INSERT INTO iszdta."BIKOT5" (
                "STSOT5", "YAROT5", "CMPOT5", "BRNOT5", "DCDOT5", "ORDOT5", "SEQOT5",
                "ODTOT5", "DEPOT5", "CNOOT5", "SEROT5", "FPDOT5", "FQ1OT5",
                "FU1OT5", "FPAOT5", "FGDOT5", "FWHOT5", "USROT5"
            ) VALUES (
                'A', :yar, :cmp, :brn, '102', :ord, :seq,
                :odte, :dep, :cno, :ser, :fpd, :fqty,
                :funt, :fpa, :fgd, :fwh, 'WEB'
            )
        """)
        db.execute(sql_acc, {
            "yar": year_2d, "cmp": req.company_code, "brn": req.branch_code, "ord": order_no, "seq": idx,
            "odte": order_date_num, "dep": req.department_code, "cno": cno, "ser": ser,
            "fpd": (acc.item_name or acc.item_code or "")[:20],
            "fqty": acc.quantity, "funt": acc.unit_price, "fpa": acc.total_amount,
            "fgd": is_free_val, "fwh": acc.warehouse or "GD1",
        })

    # Handle chassis reservation change
    if old_ser and old_ser != ser:
        db.execute(text('UPDATE iszdta."BIKSTY" SET "STSSTY" = \' \', "CNOSTY" = \'\' WHERE TRIM("SERSTY") = :ser'), {"ser": old_ser})
    if ser:
        db.execute(text('UPDATE iszdta."BIKSTY" SET "STSSTY" = \'A\', "CNOSTY" = :cno WHERE TRIM("SERSTY") = :ser'), {"cno": cno, "ser": ser})

    db.commit()

    return {
        "success": True,
        "message": f"แก้ไขข้อมูลใบสั่งจองรถยนต์เลขที่ {order_no} เรียบร้อยแล้ว",
        "order_no": order_no,
    }


# ─── 6. CRM220C: Cancel Car Booking Order ───────────────────────────────────

@router.post("/orders/{order_no}/cancel")
def cancel_car_order(order_no: int, db: Session = Depends(get_db)):
    """
    Cancel Car Sales Order (CRM220 / CRM210):
    Sets STSOT5 = 'C', STSOM5 = 'C', and releases chassis in BIKSTY.
    """
    sql_check = text('SELECT "SEROT5" FROM iszdta."BIKOT5" WHERE "ORDOT5" = :ord AND "SEQOT5" = 0')
    row = db.execute(sql_check, {"ord": order_no}).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail=f"Car Order {order_no} not found")

    chassis_no = (row[0] or "").strip()

    # Update status to Cancelled
    db.execute(text('UPDATE iszdta."BIKOT5" SET "STSOT5" = \'C\' WHERE "ORDOT5" = :ord'), {"ord": order_no})
    db.execute(text('UPDATE iszdta."BIKOM5" SET "STSOM5" = \'C\' WHERE "ORDOT5" = :ord'), {"ord": order_no})

    # Release chassis if allocated
    if chassis_no:
        db.execute(text('UPDATE iszdta."BIKSTY" SET "STSSTY" = \' \', "CNOSTY" = \'\' WHERE TRIM("SERSTY") = :ser'), {"ser": chassis_no})

    db.commit()

    return {
        "success": True,
        "message": f"ยกเลิกใบสั่งจองรถยนต์เลขที่ {order_no} เรียบร้อยแล้ว",
        "order_no": order_no,
    }


# ─── 7. F4 Search Lookups for Car Sales (CRM210S / SFL Lookups) ──────────────

@router.get("/lookups/salesmen")
def get_salesmen_lookups(
    search: Optional[str] = Query(None),
    company: str = Query("99"),
    db: Session = Depends(get_db),
):
    """
    List Salesmen / Consultants from PAYMAS (Single Source of Truth — CRM210S SFLSER)
    """
    from app.api.shared.salesman_master import fetch_master_salesmen

    rows = fetch_master_salesmen(db, search=search, company_code=company, limit=600)
    return [
        {
            "code": r["epn"],
            "code_formatted": r["code"],
            "name": r["name"],
            "department": r["department_code"],
            "company": r["company_code"],
            "branch": "00",
        }
        for r in rows
    ]


@router.get("/lookups/models")
def get_models_lookups(
    search: Optional[str] = Query(None),
    company: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """
    List Vehicle Models from BIKPM1 (CRM210S SFLPRD)
    """
    conditions = ['p."ITNPM1" IS NOT NULL']
    params: Dict[str, Any] = {"cmp": (company or "99").strip()}

    if search:
        s = f"%{search.strip()}%"
        conditions.append('(p."ITNPM1" ILIKE :s OR p."TN1PM1" ILIKE :s)')
        params["s"] = s

    where_cond = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            TRIM(p."ITNPM1") AS code,
            TRIM(p."TN1PM1") AS name,
            TRIM(COALESCE(CAST(p."CVTPM1" AS TEXT), '')) AS category,
            COALESCE((
                SELECT TRIM(sp.image_url)
                FROM iszdta.setup_products sp
                WHERE UPPER(TRIM(sp.item_no)) = UPPER(TRIM(p."ITNPM1"))
                  AND sp.image_url IS NOT NULL
                  AND TRIM(sp.image_url) != ''
                ORDER BY CASE WHEN TRIM(sp.company) = :cmp THEN 0 ELSE 1 END
                LIMIT 1
            ), '') AS image_url
        FROM iszdta."BIKPM1" p
        WHERE {where_cond}
        ORDER BY p."ITNPM1" ASC
        LIMIT 150
    """)
    rows = db.execute(sql, params).mappings().fetchall()
    return [
        {
            "code": r["code"],
            "name": r["name"],
            "category": r["category"],
            "image_url": r["image_url"] or "",
        }
        for r in rows
    ]


@router.get("/lookups/accessories-items")
def get_accessories_items_lookup(
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """Lookup accessory items from BIKPM1 (CRM130 SFLPR@)"""
    conditions = ['p."ITNPM1" IS NOT NULL']
    params: Dict[str, Any] = {}
    if search:
        s = f"%{search.strip()}%"
        conditions.append('(p."ITNPM1" ILIKE :s OR p."TN1PM1" ILIKE :s OR p."EN1PM1" ILIKE :s)')
        params["s"] = s

    where_cond = " AND ".join(conditions)
    sql = text(f"""
        SELECT 
            TRIM(p."ITNPM1") AS item_code,
            TRIM(COALESCE(p."TN1PM1", '')) AS item_name_thai,
            TRIM(COALESCE(p."EN1PM1", '')) AS item_name_eng,
            COALESCE(p."UP1PM1", 0) AS unit_price,
            TRIM(COALESCE(p."UT1PM1", '')) AS unit_label
        FROM iszdta."BIKPM1" p
        WHERE {where_cond}
        ORDER BY p."ITNPM1" ASC
        LIMIT 100
    """)
    rows = db.execute(sql, params).mappings().fetchall()
    return [{
        "item_code": r["item_code"],
        "item_name_thai": r["item_name_thai"],
        "item_name_eng": r["item_name_eng"],
        "unit_price": float(r["unit_price"]),
        "unit_label": r["unit_label"],
    } for r in rows]


@router.get("/lookups/colors")
def get_colors_lookups(
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """
    List Vehicle Colors from BIKCDE where CIDCDE = 'IC' (CRM210S SFLCOL)
    """
    conditions = ['col."CIDCDE" = \'IC\'', 'col."CNOCDE" IS NOT NULL']
    params: Dict[str, Any] = {}

    if search:
        s = f"%{search.strip()}%"
        conditions.append('(col."CNOCDE" ILIKE :s OR col."TNMCDE" ILIKE :s)')
        params["s"] = s

    where_cond = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            TRIM(col."CNOCDE") AS code,
            TRIM(col."TNMCDE") AS name,
            TRIM(COALESCE(col."ENMCDE", '')) AS eng_name
        FROM iszdta."BIKCDE" col
        WHERE {where_cond}
        ORDER BY col."CNOCDE" ASC
        LIMIT 100
    """)
    rows = db.execute(sql, params).mappings().fetchall()
    return [{"code": r["code"], "name": r["name"], "eng_name": r["eng_name"]} for r in rows]


@router.get("/lookups/finance-companies")
def get_finance_companies_lookups(
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """
    List Finance Companies from BIKCM1 (CRM210S SFLFNO)
    """
    conditions = ['(c."CNOCM1" LIKE \'24%\' OR c."CNOCM1" LIKE \'2%\')']
    params: Dict[str, Any] = {}

    if search:
        s = f"%{search.strip()}%"
        conditions.append('(c."CNOCM1" ILIKE :s OR c."TNMCM1" ILIKE :s)')
        params["s"] = s

    where_cond = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            TRIM(c."CNOCM1") AS code,
            TRIM(c."TNMCM1") AS name,
            TRIM(COALESCE(c."TA1CM1", '')) AS address
        FROM iszdta."BIKCM1" c
        WHERE {where_cond}
        ORDER BY c."TNMCM1" ASC
        LIMIT 100
    """)
    rows = db.execute(sql, params).mappings().fetchall()
    return [{"code": r["code"], "name": r["name"], "address": r["address"]} for r in rows]


@router.get("/lookups/departments")
def get_departments_lookups(db: Session = Depends(get_db)):
    """
    List Departments from BIKCDE where CIDCDE = 'DP' (CRM210S SFLDEP)
    """
    sql = text("""
        SELECT 
            TRIM(d."CNOCDE") AS code,
            TRIM(d."TNMCDE") AS name
        FROM iszdta."BIKCDE" d
        WHERE d."CIDCDE" = 'DP' AND d."CNOCDE" IS NOT NULL
        ORDER BY d."CNOCDE" ASC
    """)
    rows = db.execute(sql).mappings().fetchall()
    return [{"code": r["code"], "name": r["name"]} for r in rows]


@router.get("/lookups/chassis")
def get_car_chassis_lookups(
    search: Optional[str] = Query(None),
    whs: Optional[str] = Query(None),
    limit: int = Query(100, ge=1, le=500),
    db: Session = Depends(get_db),
):
    """
    Search available vehicle chassis (Frame No) from BIKSTY & BIKIT2 (CRM210S SFLSER)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit}

    if search and isinstance(search, str):
        conditions.append("(sub.frame_no ILIKE :s OR sub.item_code ILIKE :s OR sub.item_name ILIKE :s)")
        params["s"] = f"%{search.strip()}%"

    if whs and isinstance(whs, str) and whs.strip() and whs.strip() != "ALL":
        conditions.append("sub.current_whs = :whs")
        params["whs"] = whs.strip()

    where_cond = " AND ".join(conditions)

    sql = text(f"""
        SELECT
            sub.*,
            COALESCE((
                SELECT TRIM(sp.image_url)
                FROM iszdta.setup_products sp
                WHERE UPPER(TRIM(sp.item_no)) = UPPER(TRIM(sub.item_code))
                  AND sp.image_url IS NOT NULL
                  AND TRIM(sp.image_url) != ''
                LIMIT 1
            ), '') AS image_url
        FROM (
            SELECT DISTINCT
                TRIM(COALESCE(s."SERSTY", t."SERIT2")) AS frame_no,
                COALESCE(TRIM(s."SNOSTY"), '') AS engine_no,
                COALESCE(TRIM(t."ITNIT2"), '') AS item_code,
                COALESCE(TRIM(p."TN1PM1"), TRIM(s."TATSTY"), '') AS item_name,
                COALESCE(TRIM(t."COLIT2"), '') AS color_code,
                COALESCE(TRIM(c."TNMCDE"), '') AS color_name,
                COALESCE(TRIM(t."TWHIT2"), 'GD1') AS current_whs,
                COALESCE(t."CT1IT2", 0) AS unit_cost
            FROM iszdta."BIKIT2" t
            FULL OUTER JOIN iszdta."BIKSTY" s ON TRIM(s."SERSTY") = TRIM(t."SERIT2")
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(t."ITNIT2") = TRIM(p."ITNPM1")
            LEFT JOIN iszdta."BIKCDE" c ON c."CIDCDE" = 'IC' AND TRIM(c."CNOCDE") = TRIM(t."COLIT2")
            WHERE COALESCE(s."SERSTY", t."SERIT2") IS NOT NULL AND TRIM(COALESCE(s."SERSTY", t."SERIT2")) != ''
        ) sub
        WHERE {where_cond}
        ORDER BY (CASE WHEN sub.frame_no ~ '^[0-9]' THEN 2 ELSE 1 END), sub.frame_no ASC
        LIMIT :limit
    """)
    rows = db.execute(sql, params).mappings().fetchall()
    return [
        {
            "frame_no": r["frame_no"],
            "engine_no": r["engine_no"],
            "item_code": r["item_code"],
            "item_name": r["item_name"],
            "color_code": r["color_code"],
            "color_name": r["color_name"],
            "current_whs": r["current_whs"],
            "unit_cost": float(r["unit_cost"] or 0),
            "image_url": r["image_url"] or "",
        }
        for r in rows
    ]


@router.get("/lookups/customers")
def get_customers_quick_lookups(
    search: Optional[str] = Query(None),
    customer_group: Optional[str] = Query("ALL"),
    limit: int = Query(100, ge=1, le=500),
    db: Session = Depends(get_db),
):
    """
    Search Customers for Car Sales (CRM210S SFLCNO):
    - บุคคลธรรมดา: iszdta."BIKMAS" (7 หลัก 1xxxxxx)
    - บริษัท / นิติบุคคล: iszdta."BIKCM1" (7 หลัก 2xxxxxx)
    """
    from app.api.shared.customer_master import fetch_master_customers

    rows, _ = fetch_master_customers(
        db,
        search=search,
        customer_group=customer_group,
        limit=limit,
        offset=0,
        include_credit=False,
    )
    return [
        {
            "code": r["customer_code"],
            "code_formatted": r["customer_code_formatted"],
            "name": r["customer_name"],
            "address1": r["address1"],
            "address2": r["address2"],
            "tel": r["tel"],
            "tax_id": r["tax_id"],
            "customer_type": r["customer_group"],
            "customer_type_label": r["customer_group_label"],
        }
        for r in rows
    ]


# ─── 8. Retained CRM Actions: Approve / Override / Deposits / Customers ─────

@router.post("/orders/{order_no}/approve")
def approve_car_order(order_no: int, req: ApprovalRequest, db: Session = Depends(get_db)):
    """Approve Car Sales Order (AS/400 CRM230 SCRN04)"""
    sql_check = text('SELECT COUNT(*) FROM iszdta."BIKOT5" WHERE "ORDOT5" = :ord AND "SEQOT5" = 0')
    cnt = db.execute(sql_check, {"ord": order_no}).scalar() or 0
    if cnt == 0:
        raise HTTPException(status_code=404, detail=f"Car Order {order_no} not found")

    today_int = parse_date_to_as400_yymmdd(req.approval_date) if req.approval_date else int(datetime.datetime.now().strftime("%y%m%d"))
    app_no = req.approval_no or int(datetime.datetime.now().strftime("%y%m%d"))

    db.execute(text("""
        UPDATE iszdta."BIKOT5"
        SET "APPOT5" = 'Y',
            "APDOT5" = :today,
            "USROT5" = :user,
            "NT1OT5" = COALESCE(:nt1, "NT1OT5"),
            "NT2OT5" = COALESCE(:nt2, "NT2OT5")
        WHERE "ORDOT5" = :ord
    """), {"ord": order_no, "today": today_int, "user": req.approved_by, "nt1": req.note1, "nt2": req.note2})

    db.execute(text("""
        UPDATE iszdta."BIKOM5"
        SET "APPOM5" = 'Y',
            "APDOM5" = :today,
            "USROM5" = :user,
            "APNOM5" = :app_no,
            "NT1OM5" = COALESCE(:nt1, "NT1OM5"),
            "NT2OM5" = COALESCE(:nt2, "NT2OM5")
        WHERE "ORDOM5" = :ord
    """), {"ord": order_no, "today": today_int, "user": req.approved_by, "app_no": app_no, "nt1": req.note1, "nt2": req.note2})

    db.commit()

    return {
        "success": True,
        "message": f"อนุมัติใบสั่งจองรถยนต์เลขที่ {order_no} เรียบร้อยแล้ว",
        "order_no": order_no,
        "approved_by": req.approved_by,
        "approval_date": format_as400_date(today_int),
        "approval_no": app_no,
    }


@router.post("/orders/{order_no}/cancel-approval")
def cancel_car_order_approval(
    order_no: int, 
    req: Optional[CancelApprovalRequest] = None, 
    db: Session = Depends(get_db)
):
    """Cancel / Release Approval of Car Sales Order (AS/400 CRM290 / CRM230 F4)"""
    sql_check = text('SELECT COUNT(*) FROM iszdta."BIKOT5" WHERE "ORDOT5" = :ord AND "SEQOT5" = 0')
    cnt = db.execute(sql_check, {"ord": order_no}).scalar() or 0
    if cnt == 0:
        raise HTTPException(status_code=404, detail=f"Car Order {order_no} not found")

    user_val = req.cancelled_by if req and req.cancelled_by else "Admin"
    n1 = (req.note1 or req.notes or "")[:30] if req else ""
    n2 = (req.note2 or "")[:30] if req else ""
    n3 = (req.note3 or "")[:30] if req else ""

    db.execute(text("""
        UPDATE iszdta."BIKOT5"
        SET "APPOT5" = 'N',
            "APDOT5" = 0,
            "APNOT5" = 0,
            "USROT5" = :user,
            "NT1OT5" = :n1,
            "NT2OT5" = :n2,
            "NT3OT5" = :n3
        WHERE "ORDOT5" = :ord
    """), {"ord": order_no, "user": user_val, "n1": n1, "n2": n2, "n3": n3})

    db.execute(text("""
        UPDATE iszdta."BIKOM5"
        SET "APPOM5" = 'N',
            "APDOM5" = 0,
            "APNOM5" = 0,
            "USROM5" = :user,
            "NT1OM5" = :n1,
            "NT2OM5" = :n2,
            "NT3OM5" = :n3
        WHERE "ORDOM5" = :ord
    """), {"ord": order_no, "user": user_val, "n1": n1, "n2": n2, "n3": n3})

    db.commit()

    return {
        "success": True,
        "message": f"ปล่อยการอนุมัติใบสั่งจองรถยนต์เลขที่ {order_no} เรียบร้อยแล้ว (สามารถนำกลับไปแก้ไขข้อมูลได้)",
        "order_no": order_no,
        "cancelled_by": user_val,
    }


@router.post("/orders/batch-cancel-approval")
def batch_cancel_car_order_approval(req: BatchCancelApprovalRequest, db: Session = Depends(get_db)):
    """Batch Cancel / Release Approval of Car Sales Orders (AS/400 CRM290)"""
    if not req.order_nos:
        raise HTTPException(status_code=400, detail="กรุณาระบุเลขที่ใบขอซื้อที่ต้องการปล่อยอนุมัติ")

    user_val = req.cancelled_by or "Admin"
    n1 = (req.note1 or req.notes or "")[:30]
    n2 = (req.note2 or "")[:30]
    n3 = (req.note3 or "")[:30]

    for ord_no in req.order_nos:
        db.execute(text("""
            UPDATE iszdta."BIKOT5"
            SET "APPOT5" = 'N',
                "APDOT5" = 0,
                "APNOT5" = 0,
                "USROT5" = :user,
                "NT1OT5" = :n1,
                "NT2OT5" = :n2,
                "NT3OT5" = :n3
            WHERE "ORDOT5" = :ord
        """), {"ord": ord_no, "user": user_val, "n1": n1, "n2": n2, "n3": n3})

        db.execute(text("""
            UPDATE iszdta."BIKOM5"
            SET "APPOM5" = 'N',
                "APDOM5" = 0,
                "APNOM5" = 0,
                "USROM5" = :user,
                "NT1OM5" = :n1,
                "NT2OM5" = :n2,
                "NT3OM5" = :n3
            WHERE "ORDOM5" = :ord
        """), {"ord": ord_no, "user": user_val, "n1": n1, "n2": n2, "n3": n3})

    db.commit()

    return {
        "success": True,
        "message": f"ปล่อยการอนุมัติใบสั่งจองรถยนต์จำนวน {len(req.order_nos)} รายการ เรียบร้อยแล้ว",
        "count": len(req.order_nos),
        "cancelled_by": user_val,
    }


@router.post("/orders/batch-approve")
def batch_approve_car_orders(req: BatchApprovalRequest, db: Session = Depends(get_db)):
    """Batch Approve Car Sales Orders (AS/400 CRM230)"""
    if not req.order_nos:
        raise HTTPException(status_code=400, detail="กรุณาระบุเลขที่ใบขอซื้อที่ต้องการอนุมัติ")

    today_int = int(datetime.datetime.now().strftime("%y%m%d"))
    app_no = int(datetime.datetime.now().strftime("%y%m%d"))

    for ord_no in req.order_nos:
        db.execute(text("""
            UPDATE iszdta."BIKOT5"
            SET "APPOT5" = 'Y',
                "APDOT5" = :today,
                "USROT5" = :user
            WHERE "ORDOT5" = :ord
        """), {"ord": ord_no, "today": today_int, "user": req.approved_by})

        db.execute(text("""
            UPDATE iszdta."BIKOM5"
            SET "APPOM5" = 'Y',
                "APDOM5" = :today,
                "USROM5" = :user,
                "APNOM5" = :app_no
            WHERE "ORDOM5" = :ord
        """), {"ord": ord_no, "today": today_int, "user": req.approved_by, "app_no": app_no})

    db.commit()

    return {
        "success": True,
        "message": f"อนุมัติใบสั่งจองรถยนต์จำนวน {len(req.order_nos)} รายการ เรียบร้อยแล้ว",
        "count": len(req.order_nos),
        "approved_by": req.approved_by,
        "approval_date": format_as400_date(today_int),
    }


@router.post("/orders/{order_no}/override")
def override_car_order(order_no: int, req: ApprovalRequest, db: Session = Depends(get_db)):
    """Approve Unqualified Car Sales Order / Override (CRM290)"""
    sql_check = text('SELECT COUNT(*) FROM iszdta."BIKOT5" WHERE "ORDOT5" = :ord AND "SEQOT5" = 0')
    cnt = db.execute(sql_check, {"ord": order_no}).scalar() or 0
    if cnt == 0:
        raise HTTPException(status_code=404, detail=f"Car Order {order_no} not found")

    today_int = int(datetime.datetime.now().strftime("%y%m%d"))
    db.execute(text("""
        UPDATE iszdta."BIKOT5"
        SET "APPOT5" = 'Y',
            "APDOT5" = :today,
            "USROT5" = :user,
            "REJOT5" = 'O'
        WHERE "ORDOT5" = :ord
    """), {"ord": order_no, "today": today_int, "user": req.approved_by})

    db.execute(text("""
        UPDATE iszdta."BIKOM5"
        SET "APPOM5" = 'Y',
            "APDOM5" = :today,
            "USROM5" = :user,
            "REJOM5" = 'O'
        WHERE "ORDOM5" = :ord
    """), {"ord": order_no, "today": today_int, "user": req.approved_by})

    db.commit()

    return {
        "success": True,
        "message": f"ปล่อยอนุมัติพิเศษ (Override) ใบสั่งจองรถยนต์ {order_no} สำเร็จ",
        "order_no": order_no,
        "approved_by": req.approved_by,
        "approval_date": format_as400_date(today_int),
    }


@router.get("/deposits")
def list_car_deposits(
    search: Optional[str] = Query(None, description="Search Doc No, Customer, Bank, Cheque"),
    payment_type: Optional[str] = Query(None, description="Filter Payment Type: ALL, C, Q, T"),
    receipt_type: Optional[str] = Query(None, description="Filter Received Type (AS/400 TYP#): 01, 02, 03, 04, 05, etc."),
    status: Optional[str] = Query(None, description="Filter Status: ALL, 1/A=Deposit, 2/C=Cancel"),
    company_code: str = Query("99", description="Company code"),
    branch_code: str = Query("00", description="Branch code"),
    customer_from: Optional[str] = Query(None, description="Customer Code From"),
    customer_to: Optional[str] = Query(None, description="Customer Code To"),
    from_date: Optional[str] = Query(None, description="Filter from date (DD/MM/YY or YYYY-MM-DD)"),
    to_date: Optional[str] = Query(None, description="Filter to date (DD/MM/YY or YYYY-MM-DD)"),
    limit: int = Query(200, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    page: Optional[int] = Query(None, ge=1),
    db: Session = Depends(get_db),
):
    # Normalize parameters for direct function invocation / FastAPI compatibility
    search = search if isinstance(search, str) else None
    payment_type = payment_type if isinstance(payment_type, str) else None
    receipt_type = receipt_type if isinstance(receipt_type, str) else None
    status = status if isinstance(status, str) else None
    company_code = company_code if isinstance(company_code, str) else "99"
    branch_code = branch_code if isinstance(branch_code, str) else "00"
    customer_from = customer_from if isinstance(customer_from, str) else None
    customer_to = customer_to if isinstance(customer_to, str) else None
    from_date = from_date if isinstance(from_date, str) else None
    to_date = to_date if isinstance(to_date, str) else None
    limit = limit if isinstance(limit, int) else 200
    offset = offset if isinstance(offset, int) else 0

    if isinstance(page, int) and page > 0:
        offset = (page - 1) * limit

    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if company_code and company_code != "ALL":
        conditions.append('TRIM(r."CMPRT4") = :cmp')
        params["cmp"] = company_code.strip()

    if branch_code and branch_code != "ALL":
        conditions.append('TRIM(r."BRNRT4") = :brn')
        params["brn"] = branch_code.strip()

    if status and status != "ALL":
        if status in ["1", "A"]:
            conditions.append('(r."STSRT4" IS NULL OR r."STSRT4" = \'A\' OR r."STSRT4" = \' \')')
        elif status in ["2", "C"]:
            conditions.append('r."STSRT4" = \'C\'')

    if receipt_type and receipt_type != "ALL":
        conditions.append('TRIM(r."TYPRT4") = :rtyp')
        params["rtyp"] = receipt_type.strip()

    if customer_from and customer_from.strip():
        conditions.append('TRIM(r."CNORT4") >= :cus_from')
        params["cus_from"] = customer_from.strip()

    if customer_to and customer_to.strip():
        conditions.append('TRIM(r."CNORT4") <= :cus_to')
        params["cus_to"] = customer_to.strip()

    if payment_type and payment_type != "ALL":
        pt = payment_type.strip().upper()
        if pt == "C":
            conditions.append('TRIM(r."PTPRT4") = \'C\'')
        elif pt in ["Q", "P"]:
            conditions.append('TRIM(r."PTPRT4") IN (\'Q\', \'P\')')
        elif pt == "T":
            conditions.append('TRIM(r."PTPRT4") = \'T\'')

    f_date = parse_date_to_as400(from_date)
    if f_date:
        conditions.append('(r."RDTRT4" >= :f_date OR r."IDTRT4" >= :f_date)')
        params["f_date"] = f_date

    t_date = parse_date_to_as400(to_date)
    if t_date:
        conditions.append('(r."RDTRT4" <= :t_date OR r."IDTRT4" <= :t_date)')
        params["t_date"] = t_date

    if search:
        s = f"%{search.strip()}%"
        conditions.append("""
            (CAST(r."DNORT4" AS TEXT) ILIKE :s
             OR CAST(r."RDNRT4" AS TEXT) ILIKE :s 
             OR r."CNORT4" ILIKE :s 
             OR r."NOTRT4" ILIKE :s 
             OR r."BAKRT4" ILIKE :s 
             OR c."TNMCM1" ILIKE :s
             OR o."SEROT5" ILIKE :s
             OR o."STYOT5" ILIKE :s
             OR r."NARRT4" ILIKE :s)
        """)
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f"""
        SELECT COUNT(*) as total_count, COALESCE(SUM(r."AMTRT4"), 0) as total_amount
        FROM iszdta."BIKRT4" r
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(r."CNORT4") = TRIM(c."CNOCM1")
        LEFT JOIN iszdta."BIKOT5" o ON o."ORDOT5" = r."RDNRT4" AND o."SEQOT5" = 0
        WHERE {where_clause}
    """)
    totals = db.execute(sql_count, params).mappings().first()
    total = totals["total_count"] if totals else 0
    total_amount = float(totals["total_amount"]) if totals else 0.0

    sql = text(f"""
        SELECT 
            COALESCE(r."STSRT4", 'A') AS status,
            r."DNORT4" AS receipt_no,
            r."RDNRT4" AS order_no,
            r."RDNRT4" AS deposit_doc_no,
            r."RDTRT4" AS deposit_date,
            r."IDTRT4" AS receipt_date,
            TRIM(r."CMPRT4") AS company_code,
            TRIM(r."BRNRT4") AS branch_code,
            TRIM(r."DEPRT4") AS department_code,
            TRIM(r."CNORT4") AS customer_code,
            COALESCE(
                NULLIF(TRIM(c."TNMCM1"), ''),
                NULLIF(TRIM(m."FNMMAS") || ' ' || TRIM(m."LNMMAS"), ' '),
                NULLIF(TRIM(r."NARRT4"), ''),
                TRIM(r."CNORT4")
            ) AS customer_name,
            COALESCE(TRIM(c."TA1CM1"), '') AS customer_address1,
            COALESCE(TRIM(c."TA2CM1"), '') AS customer_address2,
            COALESCE(TRIM(m."PHNMAS"), '') AS customer_phone,
            COALESCE(TRIM(e."CDNECI"), '') AS customer_tax_id,
            TRIM(COALESCE(r."PTPRT4", 'C')) AS payment_type,
            TRIM(COALESCE(r."BAKRT4", '')) AS bank_code,
            COALESCE(TRIM(b."TNMCDE"), '') AS bank_name,
            TRIM(COALESCE(r."NOTRT4", '')) AS cheque_no,
            r."DDTRT4" AS due_date,
            COALESCE(r."AMTRT4", 0) AS deposit_amount,
            TRIM(COALESCE(r."TYPRT4", '')) AS receipt_type,
            COALESCE(TRIM(t."TNMCDE"), '') AS receipt_type_name,
            TRIM(COALESCE(r."NARRT4", '')) AS narration,
            COALESCE(TRIM(r."REFRT4"), 'SYSTEM') AS user_code,
            TRIM(COALESCE(o."PRDOT5", '')) AS model_code,
            COALESCE(TRIM(p."TN1PM1"), '') AS model_name,
            TRIM(COALESCE(o."COLOT5", '')) AS color_code,
            COALESCE(TRIM(col."TNMCDE"), '') AS color_name,
            TRIM(COALESCE(o."STYOT5", '')) AS engine_no,
            TRIM(COALESCE(o."SEROT5", '')) AS chassis_no,
            COALESCE(NULLIF(TRIM(sm."MASFNM") || ' ' || TRIM(sm."MASLNM"), ' '), '') AS salesman_name
        FROM iszdta."BIKRT4" r
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(r."CNORT4") = TRIM(c."CNOCM1")
        LEFT JOIN iszdta."BIKMAS" m ON m."EPNMAS" = CAST(NULLIF(REGEXP_REPLACE(SUBSTRING(TRIM(r."CNORT4"), 2), '[^0-9]', '', 'g'), '') AS NUMERIC)
        LEFT JOIN iszdta."BIKECI" e ON e."EPNECI" = m."EPNMAS" AND (e."CDCECI" = '001' OR e."CDCECI" IS NULL)
        LEFT JOIN iszdta."BIKCDE" b ON b."CIDCDE" = 'BK' AND TRIM(b."CNOCDE") = TRIM(r."BAKRT4")
        LEFT JOIN iszdta."BIKCDE" t ON t."CIDCDE" = 'TR' AND TRIM(t."CNOCDE") = TRIM(r."TYPRT4")
        LEFT JOIN iszdta."BIKOT5" o ON o."ORDOT5" = r."RDNRT4" AND o."SEQOT5" = 0
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(o."PRDOT5") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKCDE" col ON col."CIDCDE" = 'IC' AND TRIM(col."CNOCDE") = TRIM(o."COLOT5")
        LEFT JOIN iszdta."PAYMAS" sm ON o."SMNOT5" = sm."MASEPN"
        WHERE {where_clause}
        ORDER BY r."RDTRT4" DESC, r."DNORT4" DESC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []

    for r in rows:
        item = dict(r)
        item["receipt_no"] = int(item["receipt_no"] or 0)
        item["deposit_doc_no"] = int(item["deposit_doc_no"] or 0)
        item["order_no"] = int(item["order_no"] or 0)
        item["deposit_date_formatted"] = format_as400_date(item["deposit_date"])
        item["receipt_date_formatted"] = format_as400_date(item["receipt_date"])
        item["due_date_formatted"] = format_as400_date(item["due_date"])
        item["deposit_amount"] = float(item["deposit_amount"])

        # Payment type name
        pt = item["payment_type"]
        if pt == "C":
            item["payment_type_name"] = "เงินสด (Cash)"
        elif pt in ["Q", "P"]:
            item["payment_type_name"] = "เช็ค (Cheque)"
        elif pt == "T":
            item["payment_type_name"] = "โอนเงิน (Transfer)"
        else:
            item["payment_type_name"] = pt

        # Status name
        st = item["status"]
        if st == "C":
            item["status_name"] = "ยกเลิก"
        else:
            item["status_name"] = "ปกติ"

        items.append(item)

    return {
        "total": total,
        "total_amount": round(total_amount, 2),
        "items": items,
        "limit": limit,
        "offset": offset,
        "page": page or 1,
    }


@router.get("/deposits/{doc_no}")
def get_car_deposit_detail(doc_no: int, db: Session = Depends(get_db)):
    """
    Get detailed advance deposit voucher for review, edit, and printing (CRM220 / CRM220P)
    """
    sql_head = text("""
        SELECT 
            COALESCE(r."STSRT4", 'A') AS status,
            r."RDNRT4" AS deposit_doc_no,
            r."RDTRT4" AS deposit_date,
            TRIM(r."CNORT4") AS customer_code,
            COALESCE(TRIM(c."TNMCM1"), TRIM(r."CNORT4")) AS customer_name,
            COALESCE(TRIM(c."TA1CM1"), '') AS customer_address1,
            COALESCE(TRIM(c."TA2CM1"), '') AS customer_address2,
            TRIM(r."CMPRT4") AS company_code,
            TRIM(r."BRNRT4") AS branch_code,
            TRIM(COALESCE(r."PTPRT4", 'C')) AS payment_type,
            TRIM(COALESCE(r."BAKRT4", '')) AS bank_code,
            COALESCE(TRIM(b."TNMCDE"), '') AS bank_name,
            TRIM(COALESCE(r."NOTRT4", '')) AS cheque_no,
            r."DDTRT4" AS due_date,
            COALESCE(r."AMTRT4", 0) AS deposit_amount,
            TRIM(COALESCE(r."NARRT4", '')) AS narration
        FROM iszdta."BIKRT4" r
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(r."CNORT4") = TRIM(c."CNOCM1")
        LEFT JOIN iszdta."BIKCDE" b ON b."CIDCDE" = 'BK' AND TRIM(b."CNOCDE") = TRIM(r."BAKRT4")
        WHERE r."RDNRT4" = :dno
        LIMIT 1
    """)
    head = db.execute(sql_head, {"dno": doc_no}).mappings().fetchone()
    if not head:
        raise HTTPException(status_code=404, detail=f"ไม่พบใบรับเงินเลขที่ {doc_no}")

    data = dict(head)
    data["deposit_doc_no"] = int(data["deposit_doc_no"] or 0)
    data["deposit_date_formatted"] = format_as400_date(data.get("deposit_date"))
    data["due_date_formatted"] = format_as400_date(data.get("due_date"))
    data["deposit_amount"] = float(data["deposit_amount"])

    pt = data["payment_type"]
    if pt == "C":
        data["payment_type_name"] = "เงินสด (Cash)"
    elif pt in ["Q", "P"]:
        data["payment_type_name"] = "เช็ค (Cheque)"
    elif pt == "T":
        data["payment_type_name"] = "โอนเงิน (Transfer)"
    else:
        data["payment_type_name"] = pt

    data["status_name"] = "ยกเลิก" if data["status"] == "C" else "ปกติ"

    # Query items from BIKAM5
    sql_items = text("""
        SELECT 
            m."SEQAM5" AS seq,
            COALESCE(TRIM(m."DTLAM5"), '') AS item_name,
            COALESCE(m."AMTAM5", 0) AS amount,
            TRIM(COALESCE(m."SERAM5", '')) AS chassis_no
        FROM iszdta."BIKAM5" m
        WHERE m."DNOAM5" = :dno OR TRIM(m."RDNAM5") LIKE :dno_str
        ORDER BY m."SEQAM5" ASC
    """)
    item_rows = db.execute(sql_items, {"dno": doc_no, "dno_str": f"%{doc_no}%"}).mappings().fetchall()

    items = []
    chassis_no = ""
    for r in item_rows:
        it = dict(r)
        it["seq"] = int(it.get("seq") or len(items) + 1)
        it["amount"] = float(it.get("amount") or 0)
        if not chassis_no and it.get("chassis_no"):
            chassis_no = it["chassis_no"]
        items.append(it)

    # Fallback default item if BIKAM5 is empty
    if not items:
        desc = data.get("narration") or "เงินรับมัดจำ/รับแทนล่วงหน้า"
        items.append({
            "seq": 1,
            "item_name": desc,
            "amount": data["deposit_amount"],
            "chassis_no": chassis_no,
        })

    data["items"] = items
    data["chassis_no"] = chassis_no

    # Vehicle info from BIKOT5
    sql_car = text("""
        SELECT 
            TRIM(o."SEROT5") AS chassis_no,
            TRIM(o."PRDOT5") AS model_code,
            COALESCE(TRIM(p."TN1PM1"), TRIM(o."PRDOT5")) AS model_name,
            COALESCE(TRIM(col."TNMCDE"), '') AS color_name,
            o."ORDOT5" AS booking_order_no
        FROM iszdta."BIKOT5" o
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(o."PRDOT5") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKCDE" col ON col."CIDCDE" = 'IC' AND TRIM(col."CNOCDE") = TRIM(o."COLOT5")
        WHERE TRIM(o."CNOOT5") = :cno AND o."SEQOT5" = 0
        ORDER BY o."ORDOT5" DESC
        LIMIT 1
    """)
    car = db.execute(sql_car, {"cno": data["customer_code"]}).mappings().fetchone()
    if car:
        data["chassis_no"] = data["chassis_no"] or car["chassis_no"] or "-"
        data["model_name"] = car["model_name"] or "-"
        data["color_name"] = car["color_name"] or "-"
        data["booking_order_no"] = int(car["booking_order_no"] or 0)
    else:
        data["chassis_no"] = data["chassis_no"] or "-"
        data["model_name"] = "-"
        data["color_name"] = "-"
        data["booking_order_no"] = 0

    return data


@router.post("/deposits")
def create_car_deposit(req: DepositCreateRequest, db: Session = Depends(get_db)):
    """Create Advance Deposit Voucher (AS/400 CRM220 - BIKRT4 + BIKAM5)"""
    new_doc_no = get_next_biknb1_no(
        db,
        company=req.company_code or "99",
        branch=req.branch_code or "00",
        doc_code="175",
        date_str=req.deposit_date,
    )

    dep_date = parse_date_to_as400(req.deposit_date)
    if not dep_date:
        dep_date = int(datetime.datetime.now().strftime("%y%m%d"))

    due_date = parse_date_to_as400(req.due_date) if req.due_date else dep_date
    total_amt = req.amount
    if total_amt <= 0 and req.items:
        total_amt = sum(it.amount for it in req.items)

    narr = req.narration or (f"รับเงินมัดจำ {req.customer_name}" if req.customer_name else "รับเงินมัดจำ/รับแทนล่วงหน้า")

    sql_ins_rt4 = text("""
        INSERT INTO iszdta."BIKRT4" (
            "CMPRT4", "BRNRT4", "RDNRT4", "RDTRT4", "CNORT4",
            "PTPRT4", "BAKRT4", "NOTRT4", "DDTRT4", "AMTRT4",
            "NARRT4", "STSRT4", "YARRT4"
        ) VALUES (
            :cmp, :brn, :dno, :rdt, :cno,
            :ptp, :bak, :not, :ddt, :amt,
            :nar, 'A', :yar
        )
    """)
    db.execute(sql_ins_rt4, {
        "cmp": req.company_code[:2],
        "brn": req.branch_code[:2],
        "dno": new_doc_no,
        "rdt": dep_date,
        "cno": req.customer_code[:7],
        "ptp": req.payment_type[:1],
        "bak": (req.bank_code or "")[:5],
        "not": (req.cheque_no or "")[:20],
        "ddt": due_date,
        "amt": total_amt,
        "nar": narr[:50],
        "yar": int(str(dep_date)[:2]),
    })

    # Line items in BIKAM5
    seq = 1
    items_to_save = req.items or [DepositLineItem(seq=1, item_name=narr[:30], amount=total_amt, chassis_no=req.chassis_no)]
    for it in items_to_save:
        sql_ins_am5 = text("""
            INSERT INTO iszdta."BIKAM5" (
                "CMPAM5", "BRNAM5", "RDNAM5", "DNOAM5", "SEQAM5",
                "DTLAM5", "AMTAM5", "SERAM5", "CNOAM5", "RDTAM5", "STSAM5"
            ) VALUES (
                :cmp, :brn, :rdn, :dno, :seq,
                :dtl, :amt, :ser, :cno, :rdt, 'A'
            )
        """)
        db.execute(sql_ins_am5, {
            "cmp": req.company_code[:2],
            "brn": req.branch_code[:2],
            "rdn": str(new_doc_no).rjust(6, '0'),
            "dno": new_doc_no,
            "seq": seq,
            "dtl": it.item_name[:30],
            "amt": it.amount,
            "ser": (it.chassis_no or req.chassis_no or "")[:20],
            "cno": req.customer_code[:7],
            "rdt": dep_date,
        })
        seq += 1

    db.commit()
    return {
        "success": True,
        "doc_no": new_doc_no,
        "amount": total_amt,
        "message": f"บันทึกใบรับเงินเลขที่ {new_doc_no} เรียบร้อยแล้ว",
    }


@router.put("/deposits/{doc_no}")
def update_car_deposit(doc_no: int, req: DepositCreateRequest, db: Session = Depends(get_db)):
    """Update Advance Deposit Voucher (CRM220 - BIKRT4 + BIKAM5)"""
    sql_check = text('SELECT "RDNRT4" FROM iszdta."BIKRT4" WHERE "RDNRT4" = :dno LIMIT 1')
    existing = db.execute(sql_check, {"dno": doc_no}).fetchone()
    if not existing:
        raise HTTPException(status_code=404, detail=f"ไม่พบใบรับเงินเลขที่ {doc_no}")

    dep_date = parse_date_to_as400(req.deposit_date)
    if not dep_date:
        dep_date = int(datetime.datetime.now().strftime("%y%m%d"))

    due_date = parse_date_to_as400(req.due_date) if req.due_date else dep_date
    total_amt = req.amount
    if total_amt <= 0 and req.items:
        total_amt = sum(it.amount for it in req.items)

    narr = req.narration or (f"รับเงินมัดจำ {req.customer_name}" if req.customer_name else "รับเงินมัดจำ/รับแทนล่วงหน้า")

    sql_upd_rt4 = text("""
        UPDATE iszdta."BIKRT4"
        SET "RDTRT4" = :rdt,
            "CNORT4" = :cno,
            "PTPRT4" = :ptp,
            "BAKRT4" = :bak,
            "NOTRT4" = :not,
            "DDTRT4" = :ddt,
            "AMTRT4" = :amt,
            "NARRT4" = :nar
        WHERE "RDNRT4" = :dno
    """)
    db.execute(sql_upd_rt4, {
        "rdt": dep_date,
        "cno": req.customer_code[:7],
        "ptp": req.payment_type[:1],
        "bak": (req.bank_code or "")[:5],
        "not": (req.cheque_no or "")[:20],
        "ddt": due_date,
        "amt": total_amt,
        "nar": narr[:50],
        "dno": doc_no,
    })

    # Replace BIKAM5 items
    db.execute(text('DELETE FROM iszdta."BIKAM5" WHERE "DNOAM5" = :dno OR TRIM("RDNAM5") LIKE :dno_str'), {"dno": doc_no, "dno_str": f"%{doc_no}%"})

    seq = 1
    items_to_save = req.items or [DepositLineItem(seq=1, item_name=narr[:30], amount=total_amt, chassis_no=req.chassis_no)]
    for it in items_to_save:
        sql_ins_am5 = text("""
            INSERT INTO iszdta."BIKAM5" (
                "CMPAM5", "BRNAM5", "RDNAM5", "DNOAM5", "SEQAM5",
                "DTLAM5", "AMTAM5", "SERAM5", "CNOAM5", "RDTAM5", "STSAM5"
            ) VALUES (
                :cmp, :brn, :rdn, :dno, :seq,
                :dtl, :amt, :ser, :cno, :rdt, 'A'
            )
        """)
        db.execute(sql_ins_am5, {
            "cmp": req.company_code[:2],
            "brn": req.branch_code[:2],
            "rdn": str(doc_no).rjust(6, '0'),
            "dno": doc_no,
            "seq": seq,
            "dtl": it.item_name[:30],
            "amt": it.amount,
            "ser": (it.chassis_no or req.chassis_no or "")[:20],
            "cno": req.customer_code[:7],
            "rdt": dep_date,
        })
        seq += 1

    db.commit()
    return {
        "success": True,
        "doc_no": doc_no,
        "amount": total_amt,
        "message": f"แก้ไขใบรับเงินเลขที่ {doc_no} เรียบร้อยแล้ว",
    }


@router.post("/deposits/{doc_no}/cancel")
def cancel_car_deposit(doc_no: int, db: Session = Depends(get_db)):
    """Cancel Advance Deposit Voucher (CRM220 / SCRN01 F4 - BIKRT4 + BIKAM5)"""
    sql_check = text('SELECT "RDNRT4" FROM iszdta."BIKRT4" WHERE "RDNRT4" = :dno LIMIT 1')
    existing = db.execute(sql_check, {"dno": doc_no}).fetchone()
    if not existing:
        raise HTTPException(status_code=404, detail=f"ไม่พบใบรับเงินเลขที่ {doc_no}")

    db.execute(text('UPDATE iszdta."BIKRT4" SET "STSRT4" = \'C\' WHERE "RDNRT4" = :dno'), {"dno": doc_no})
    db.execute(text('UPDATE iszdta."BIKAM5" SET "STSAM5" = \'C\' WHERE "DNOAM5" = :dno OR TRIM("RDNAM5") LIKE :dno_str'), {"dno": doc_no, "dno_str": f"%{doc_no}%"})
    db.commit()

    return {"success": True, "doc_no": doc_no, "message": f"ยกเลิกใบรับเงินเลขที่ {doc_no} เรียบร้อยแล้ว"}


# ─── Advance Receipts Before / After Approval (AS/400 CRR280 / CRR280C) ───

@router.get("/advance-receipts")
def list_advance_receipts(
    search: Optional[str] = Query(None, description="Search customer, receipt no, order no, remarks"),
    company_code: str = Query("99", description="Company code (CMPRT4)"),
    branch_code: Optional[str] = Query(None, description="Branch code (BRNRT4)"),
    date_from: Optional[str] = Query(None, description="Adv. Received Date From (DD/MM/YY)"),
    date_to: Optional[str] = Query(None, description="Adv. Received Date To (DD/MM/YY)"),
    approval_cutoff_date: Optional[str] = Query(None, description="Approved Date Cut-off (DD/MM/YY)"),
    receipt_type: Optional[str] = Query(None, description="Receipt Type (TYPRT4: 01, 02, 03, 04, 05, etc.)"),
    approval_status: str = Query("unapproved", description="Approval status: 'unapproved' (1), 'approved' (2), 'all'"),
    sort_by: str = Query("receipt_no", description="Sort by: 'receipt_no', 'date', 'customer', 'amount'"),
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=1000),
    db: Session = Depends(get_db),
):
    """
    Listing Outstanding Advance Received Before Approved Sales (AS/400 CRR280 / CRR280C)
    Reads customer advance receipts from BIKRT4 joined with order status in BIKOM5.
    """
    where_clauses = [
        "COALESCE(TRIM(rt.\"STSRT4\"), '') != 'S'",
        "rt.\"DCDRT4\" NOT IN ('175', '176', '177')",
    ]
    params: Dict[str, Any] = {}

    if company_code and company_code.strip():
        where_clauses.append('rt."CMPRT4" = :cmp')
        params["cmp"] = company_code.strip()

    if branch_code and branch_code.strip():
        where_clauses.append('rt."BRNRT4" = :brn')
        params["brn"] = branch_code.strip()

    if receipt_type and receipt_type.strip():
        where_clauses.append('rt."TYPRT4" = :typ')
        params["typ"] = receipt_type.strip()

    df_num = parse_date_to_as400(date_from)
    dt_num = parse_date_to_as400(date_to)
    if df_num is not None:
        where_clauses.append('rt."IDTRT4" >= :df')
        params["df"] = df_num
    if dt_num is not None:
        where_clauses.append('rt."IDTRT4" <= :dt')
        params["dt"] = dt_num

    app_cutoff = parse_date_to_as400(approval_cutoff_date)

    if app_cutoff is not None:
        params["app_cutoff"] = app_cutoff
        if approval_status == "unapproved":
            where_clauses.append("""(
                om."APNOM5" IS NULL 
                OR om."APNOM5" = 0 
                OR COALESCE(TRIM(om."APPOM5"), '') != 'Y'
                OR om."APDOM5" > :app_cutoff
            )""")
        elif approval_status == "approved":
            where_clauses.append("""(
                om."APNOM5" IS NOT NULL 
                AND om."APNOM5" > 0 
                AND COALESCE(TRIM(om."APPOM5"), '') = 'Y'
                AND om."APDOM5" <= :app_cutoff
            )""")
    else:
        if approval_status == "unapproved":
            where_clauses.append("""(
                om."APNOM5" IS NULL 
                OR om."APNOM5" = 0 
                OR COALESCE(TRIM(om."APPOM5"), '') != 'Y'
            )""")
        elif approval_status == "approved":
            where_clauses.append("""(
                om."APNOM5" IS NOT NULL 
                AND om."APNOM5" > 0 
                AND COALESCE(TRIM(om."APPOM5"), '') = 'Y'
            )""")

    if search and search.strip():
        s = f"%{search.strip().lower()}%"
        params["s"] = s
        where_clauses.append("""(
            CAST(rt."DNORT4" AS TEXT) LIKE :s
            OR CAST(rt."RDNRT4" AS TEXT) LIKE :s
            OR LOWER(rt."CNORT4") LIKE :s
            OR LOWER(COALESCE(cm1."TNMCM1", '')) LIKE :s
            OR LOWER(COALESCE(rt."NARRT4", '')) LIKE :s
            OR LOWER(COALESCE(om."SEROM5", '')) LIKE :s
            OR LOWER(COALESCE(p."TN1PM1", '')) LIKE :s
        )""")

    where_sql = " AND ".join(where_clauses)

    if sort_by == "date":
        order_sql = 'rt."IDTRT4" DESC, rt."DNORT4" DESC'
    elif sort_by == "customer":
        order_sql = 'customer_name ASC, rt."DNORT4" DESC'
    elif sort_by == "amount":
        order_sql = 'rt."AMTRT4" DESC, rt."DNORT4" DESC'
    else:
        order_sql = 'rt."DNORT4" DESC'

    # Summary query
    summary_sql = f"""
        SELECT 
            COUNT(*) AS total_records,
            COUNT(DISTINCT rt."RDNRT4") AS total_orders,
            COALESCE(SUM(rt."AMTRT4"), 0) AS total_amount,
            COALESCE(SUM(CASE WHEN rt."TYPRT4" = '01' THEN rt."AMTRT4" ELSE 0 END), 0) AS booking_amount,
            COALESCE(SUM(CASE WHEN rt."TYPRT4" = '02' THEN rt."AMTRT4" ELSE 0 END), 0) AS down_payment_amount,
            COALESCE(SUM(CASE WHEN rt."TYPRT4" IN ('03', '25') THEN rt."AMTRT4" ELSE 0 END), 0) AS accessories_amount,
            COALESCE(SUM(CASE WHEN rt."TYPRT4" IN ('04', '14', '23') THEN rt."AMTRT4" ELSE 0 END), 0) AS insurance_amount,
            COALESCE(SUM(CASE WHEN rt."TYPRT4" = '05' THEN rt."AMTRT4" ELSE 0 END), 0) AS red_plate_amount,
            COALESCE(SUM(CASE WHEN rt."TYPRT4" NOT IN ('01', '02', '03', '04', '05', '14', '23', '25') THEN rt."AMTRT4" ELSE 0 END), 0) AS other_amount
        FROM iszdta."BIKRT4" rt
        LEFT JOIN iszdta."BIKOM5" om ON rt."RDNRT4" = om."ORDOM5" AND om."SEQOM5" = 0
        LEFT JOIN iszdta."BIKCM1" cm1 ON TRIM(rt."CNORT4") = TRIM(cm1."CNOCM1")
        LEFT JOIN iszdta."BIKMAS" bm ON bm."EPNMAS" = CAST(NULLIF(REGEXP_REPLACE(SUBSTRING(TRIM(rt."CNORT4"), 2), '[^0-9]', '', 'g'), '') AS NUMERIC)
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(om."PRDOM5") = TRIM(p."ITNPM1")
        WHERE {where_sql}
    """
    sum_row = db.execute(text(summary_sql), params).mappings().first()
    total_records = int((sum_row and sum_row["total_records"]) or 0)
    total_pages = max(1, math.ceil(total_records / limit))
    offset = (page - 1) * limit

    # Items query
    items_sql = f"""
        SELECT 
            rt."DNORT4" as receipt_no,
            rt."IDTRT4" as receipt_date_raw,
            rt."RDNRT4" as order_no,
            om."ODTOM5" as order_date_raw,
            om."APNOM5" as approval_no,
            om."APDOM5" as approval_date_raw,
            COALESCE(TRIM(om."APPOM5"), 'N') as is_approved,
            rt."CNORT4" as customer_code,
            COALESCE(NULLIF(TRIM(cm1."TNMCM1"), ''), NULLIF(TRIM(bm."FNMMAS") || ' ' || TRIM(bm."LNMMAS"), ''), TRIM(rt."CNORT4")) as customer_name,
            COALESCE(TRIM(cm3."TIDCM3"), NULLIF(CAST(bm."CINMAS" AS TEXT), '0.00'), '') as id_card_no,
            COALESCE(TRIM(bm."PHNMAS"), '') as telephone,
            om."SMNOM5" as salesman_code,
            COALESCE(NULLIF(TRIM(pm."MASFNM") || ' ' || TRIM(pm."MASLNM"), ''), NULLIF(TRIM(sbm."FNMMAS") || ' ' || TRIM(sbm."LNMMAS"), ''), CASE WHEN om."SMNOM5" IS NOT NULL AND om."SMNOM5" > 0 THEN 'พนักงานขายรหัส ' || CAST(om."SMNOM5" AS TEXT) ELSE '-' END) as salesman_name,
            rt."TYPRT4" as receipt_type_code,
            COALESCE((SELECT NULLIF(TRIM(tr."TNMCDE"), '') FROM iszdta."BIKCDE" tr WHERE tr."CIDCDE" = 'TR' AND TRIM(tr."CNOCDE") = TRIM(rt."TYPRT4") LIMIT 1), 'เงินรับล่วงหน้า') as receipt_type_name,
            COALESCE(rt."AMTRT4", 0) as amount,
            TRIM(COALESCE(rt."NARRT4", '')) as remarks,
            rt."CMPRT4" as company_code,
            COALESCE((SELECT NULLIF(TRIM(cmp."TNMCDE"), '') FROM iszdta."BIKCDE" cmp WHERE cmp."CIDCDE" = 'CM' AND TRIM(cmp."CNOCDE") = TRIM(rt."CMPRT4") LIMIT 1), 'บ.ระยองอีซูซุเซลส์ จก.') as company_name,
            rt."BRNRT4" as branch_code,
            COALESCE((SELECT NULLIF(TRIM(brn."TNMCDE"), '') FROM iszdta."BIKCDE" brn WHERE brn."CIDCDE" = 'BN' AND TRIM(brn."CNOCDE") = TRIM(rt."BRNRT4") LIMIT 1), 'สำนักงานใหญ่') as branch_name,
            om."PRDOM5" as product_code,
            COALESCE(TRIM(p."TN1PM1"), TRIM(om."PRDOM5")) as product_name,
            om."SEROM5" as chassis_no,
            om."STYOM5" as engine_no,
            TRIM(COALESCE(rt."BAKRT4", '')) as bank_code,
            TRIM(COALESCE(rt."NOTRT4", '')) as cheque_no
        FROM iszdta."BIKRT4" rt
        LEFT JOIN iszdta."BIKOM5" om ON rt."RDNRT4" = om."ORDOM5" AND om."SEQOM5" = 0
        LEFT JOIN iszdta."BIKCM1" cm1 ON TRIM(rt."CNORT4") = TRIM(cm1."CNOCM1")
        LEFT JOIN iszdta."BIKMAS" bm ON bm."EPNMAS" = CAST(NULLIF(REGEXP_REPLACE(SUBSTRING(TRIM(rt."CNORT4"), 2), '[^0-9]', '', 'g'), '') AS NUMERIC)
        LEFT JOIN iszdta."BIKCM3" cm3 ON TRIM(rt."CMPRT4") = TRIM(cm3."CMPCM3") AND TRIM(rt."BRNRT4") = TRIM(cm3."BRNCM3")
        LEFT JOIN iszdta."PAYMAS" pm ON om."SMNOM5" = pm."MASEPN"
        LEFT JOIN iszdta."BIKMAS" sbm ON om."SMNOM5" = sbm."EPNMAS"
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(om."PRDOM5") = TRIM(p."ITNPM1")
        WHERE {where_sql}
        ORDER BY {order_sql}
        LIMIT :limit OFFSET :offset
    """
    params["limit"] = limit
    params["offset"] = offset

    item_rows = db.execute(text(items_sql), params).mappings().fetchall()
    items = []
    for r in item_rows:
        item = dict(r)
        item["receipt_no"] = int(item["receipt_no"] or 0)
        item["receipt_date"] = format_as400_date(item.get("receipt_date_raw"))
        item["order_no"] = int(item["order_no"] or 0)
        item["order_date"] = format_as400_date(item.get("order_date_raw"))
        item["approval_no"] = int(item["approval_no"]) if item.get("approval_no") else None
        item["approval_date"] = format_as400_date(item.get("approval_date_raw"))
        item["salesman_code"] = int(item["salesman_code"]) if item.get("salesman_code") else None
        item["salesman_name"] = item.get("salesman_name") or "-"
        item["amount"] = float(item["amount"] or 0)
        item["is_approved"] = item["is_approved"] == "Y"
        items.append(item)

    summary = {
        "total_records": total_records,
        "total_orders": int((sum_row and sum_row["total_orders"]) or 0),
        "total_amount": float((sum_row and sum_row["total_amount"]) or 0),
        "booking_amount": float((sum_row and sum_row["booking_amount"]) or 0),
        "down_payment_amount": float((sum_row and sum_row["down_payment_amount"]) or 0),
        "accessories_amount": float((sum_row and sum_row["accessories_amount"]) or 0),
        "insurance_amount": float((sum_row and sum_row["insurance_amount"]) or 0),
        "red_plate_amount": float((sum_row and sum_row["red_plate_amount"]) or 0),
        "other_amount": float((sum_row and sum_row["other_amount"]) or 0),
    }

    return {
        "items": items,
        "total": total_records,
        "page": page,
        "page_size": limit,
        "total_pages": total_pages,
        "summary": summary,
    }


@router.get("/advance-receipts-approved")
def list_approved_advance_receipts(
    search: Optional[str] = Query(None, description="Search customer, invoice/approval no, order no, receipt no, chassis"),
    company_code: str = Query("99", description="Company code (CMPOM5)"),
    branch_code: Optional[str] = Query(None, description="Branch code (BRNOM5)"),
    approved_date_from: Optional[str] = Query(None, description="Approved Date From (FDD# DD/MM/YY)"),
    approved_date_to: Optional[str] = Query(None, description="Approved Date To (TDD# DD/MM/YY)"),
    receipt_type: Optional[str] = Query(None, description="Receipt Type (TYP# 01, 02, 03, 04, 05, etc.)"),
    sort_by: str = Query("invoice_no", description="Sort by: 'invoice_no', 'approved_date', 'receipt_date', 'customer', 'amount'"),
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=1000),
    db: Session = Depends(get_db),
):
    """
    Listing Advance Received Voucher - After Approved (AS/400 CRR281 / CRR281C)
    Primary driver is BIKOM5 (approved sales orders where APNOM5 > 0 and APPOM5 = 'Y')
    joined with BIKRT4 (advance receipts).
    """
    where_clauses = [
        "om.\"SEQOM5\" = 0",
        "om.\"APNOM5\" IS NOT NULL",
        "om.\"APNOM5\" > 0",
        "COALESCE(TRIM(om.\"APPOM5\"), '') = 'Y'",
        "COALESCE(TRIM(rt.\"STSRT4\"), '') != 'S'",
        "rt.\"DCDRT4\" NOT IN ('175', '176', '177')",
    ]
    params: Dict[str, Any] = {}

    if company_code and company_code.strip():
        where_clauses.append('om."CMPOM5" = :cmp')
        params["cmp"] = company_code.strip()

    if branch_code and branch_code.strip():
        where_clauses.append('om."BRNOM5" = :brn')
        params["brn"] = branch_code.strip()

    if receipt_type and receipt_type.strip():
        where_clauses.append('rt."TYPRT4" = :typ')
        params["typ"] = receipt_type.strip()

    adf_num = parse_date_to_as400(approved_date_from)
    adt_num = parse_date_to_as400(approved_date_to)
    if adf_num is not None:
        where_clauses.append('om."APDOM5" >= :adf')
        params["adf"] = adf_num
    if adt_num is not None:
        where_clauses.append('om."APDOM5" <= :adt')
        params["adt"] = adt_num

    if search and search.strip():
        s = f"%{search.strip().lower()}%"
        params["s"] = s
        where_clauses.append("""(
            CAST(om."APNOM5" AS TEXT) LIKE :s
            OR CAST(om."ORDOM5" AS TEXT) LIKE :s
            OR CAST(rt."DNORT4" AS TEXT) LIKE :s
            OR LOWER(rt."CNORT4") LIKE :s
            OR LOWER(COALESCE(cm1."TNMCM1", '')) LIKE :s
            OR LOWER(COALESCE(rt."NARRT4", '')) LIKE :s
            OR LOWER(COALESCE(om."SEROM5", '')) LIKE :s
            OR LOWER(COALESCE(p."TN1PM1", '')) LIKE :s
        )""")

    where_sql = " AND ".join(where_clauses)

    if sort_by == "approved_date":
        order_sql = 'om."APDOM5" DESC, om."APNOM5" DESC, rt."DNORT4" DESC'
    elif sort_by == "receipt_date":
        order_sql = 'rt."IDTRT4" DESC, rt."DNORT4" DESC'
    elif sort_by == "customer":
        order_sql = 'customer_name ASC, om."APNOM5" DESC'
    elif sort_by == "amount":
        order_sql = 'rt."AMTRT4" DESC, om."APNOM5" DESC'
    else:
        order_sql = 'om."APNOM5" DESC, rt."DNORT4" DESC'

    # Summary query
    summary_sql = f"""
        SELECT 
            COUNT(*) AS total_records,
            COUNT(DISTINCT om."ORDOM5") AS total_orders,
            COUNT(DISTINCT om."APNOM5") AS total_invoices,
            COALESCE(SUM(rt."AMTRT4"), 0) AS total_amount,
            COALESCE(SUM(CASE WHEN rt."TYPRT4" = '01' THEN rt."AMTRT4" ELSE 0 END), 0) AS booking_amount,
            COALESCE(SUM(CASE WHEN rt."TYPRT4" = '02' THEN rt."AMTRT4" ELSE 0 END), 0) AS down_payment_amount,
            COALESCE(SUM(CASE WHEN rt."TYPRT4" IN ('03', '25') THEN rt."AMTRT4" ELSE 0 END), 0) AS accessories_amount,
            COALESCE(SUM(CASE WHEN rt."TYPRT4" IN ('04', '14', '23') THEN rt."AMTRT4" ELSE 0 END), 0) AS insurance_amount,
            COALESCE(SUM(CASE WHEN rt."TYPRT4" = '05' THEN rt."AMTRT4" ELSE 0 END), 0) AS red_plate_amount,
            COALESCE(SUM(CASE WHEN rt."TYPRT4" NOT IN ('01', '02', '03', '04', '05', '14', '23', '25') THEN rt."AMTRT4" ELSE 0 END), 0) AS other_amount
        FROM iszdta."BIKOM5" om
        JOIN iszdta."BIKRT4" rt ON rt."CMPRT4" = om."CMPOM5" AND rt."BRNRT4" = om."BRNOM5" AND rt."RDNRT4" = om."ORDOM5"
        LEFT JOIN iszdta."BIKCM1" cm1 ON TRIM(rt."CNORT4") = TRIM(cm1."CNOCM1")
        LEFT JOIN iszdta."BIKMAS" bm ON bm."EPNMAS" = CAST(NULLIF(REGEXP_REPLACE(SUBSTRING(TRIM(rt."CNORT4"), 2), '[^0-9]', '', 'g'), '') AS NUMERIC)
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(om."PRDOM5") = TRIM(p."ITNPM1")
        WHERE {where_sql}
    """
    sum_row = db.execute(text(summary_sql), params).mappings().first()
    total_records = int((sum_row and sum_row["total_records"]) or 0)
    total_pages = max(1, math.ceil(total_records / limit))
    offset = (page - 1) * limit

    # Items query
    items_sql = f"""
        SELECT 
            om."APNOM5" as invoice_no,
            om."APDOM5" as invoice_date_raw,
            om."ORDOM5" as order_no,
            om."ODTOM5" as order_date_raw,
            rt."DNORT4" as receipt_no,
            rt."IDTRT4" as receipt_date_raw,
            rt."CNORT4" as customer_code,
            COALESCE(NULLIF(TRIM(cm1."TNMCM1"), ''), NULLIF(TRIM(bm."FNMMAS") || ' ' || TRIM(bm."LNMMAS"), ''), TRIM(rt."CNORT4")) as customer_name,
            COALESCE(TRIM(cm3."TIDCM3"), NULLIF(CAST(bm."CINMAS" AS TEXT), '0.00'), '') as id_card_no,
            COALESCE(TRIM(bm."PHNMAS"), '') as telephone,
            om."SMNOM5" as salesman_code,
            COALESCE(NULLIF(TRIM(pm."MASFNM") || ' ' || TRIM(pm."MASLNM"), ''), NULLIF(TRIM(sbm."FNMMAS") || ' ' || TRIM(sbm."LNMMAS"), ''), CASE WHEN om."SMNOM5" IS NOT NULL AND om."SMNOM5" > 0 THEN 'พนักงานขายรหัส ' || CAST(om."SMNOM5" AS TEXT) ELSE '-' END) as salesman_name,
            rt."TYPRT4" as receipt_type_code,
            COALESCE((SELECT NULLIF(TRIM(tr."TNMCDE"), '') FROM iszdta."BIKCDE" tr WHERE tr."CIDCDE" = 'TR' AND TRIM(tr."CNOCDE") = TRIM(rt."TYPRT4") LIMIT 1), 'เงินรับล่วงหน้า') as receipt_type_name,
            COALESCE(rt."AMTRT4", 0) as amount,
            TRIM(COALESCE(rt."NARRT4", '')) as remarks,
            om."CMPOM5" as company_code,
            COALESCE((SELECT NULLIF(TRIM(cmp."TNMCDE"), '') FROM iszdta."BIKCDE" cmp WHERE cmp."CIDCDE" = 'CM' AND TRIM(cmp."CNOCDE") = TRIM(om."CMPOM5") LIMIT 1), 'บ.ระยองอีซูซุเซลส์ จก.') as company_name,
            om."BRNOM5" as branch_code,
            COALESCE((SELECT NULLIF(TRIM(brn."TNMCDE"), '') FROM iszdta."BIKCDE" brn WHERE brn."CIDCDE" = 'BN' AND TRIM(brn."CNOCDE") = TRIM(om."BRNOM5") LIMIT 1), 'สำนักงานใหญ่') as branch_name,
            om."PRDOM5" as product_code,
            COALESCE(TRIM(p."TN1PM1"), TRIM(om."PRDOM5")) as product_name,
            om."SEROM5" as chassis_no,
            om."STYOM5" as engine_no,
            TRIM(COALESCE(rt."BAKRT4", '')) as bank_code,
            TRIM(COALESCE(rt."NOTRT4", '')) as cheque_no
        FROM iszdta."BIKOM5" om
        JOIN iszdta."BIKRT4" rt ON rt."CMPRT4" = om."CMPOM5" AND rt."BRNRT4" = om."BRNOM5" AND rt."RDNRT4" = om."ORDOM5"
        LEFT JOIN iszdta."BIKCM1" cm1 ON TRIM(rt."CNORT4") = TRIM(cm1."CNOCM1")
        LEFT JOIN iszdta."BIKMAS" bm ON bm."EPNMAS" = CAST(NULLIF(REGEXP_REPLACE(SUBSTRING(TRIM(rt."CNORT4"), 2), '[^0-9]', '', 'g'), '') AS NUMERIC)
        LEFT JOIN iszdta."BIKCM3" cm3 ON TRIM(om."CMPOM5") = TRIM(cm3."CMPCM3") AND TRIM(om."BRNOM5") = TRIM(cm3."BRNCM3")
        LEFT JOIN iszdta."PAYMAS" pm ON om."SMNOM5" = pm."MASEPN"
        LEFT JOIN iszdta."BIKMAS" sbm ON om."SMNOM5" = sbm."EPNMAS"
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(om."PRDOM5") = TRIM(p."ITNPM1")
        WHERE {where_sql}
        ORDER BY {order_sql}
        LIMIT :limit OFFSET :offset
    """
    params["limit"] = limit
    params["offset"] = offset

    item_rows = db.execute(text(items_sql), params).mappings().fetchall()
    items = []
    for r in item_rows:
        item = dict(r)
        item["invoice_no"] = int(item["invoice_no"] or 0)
        item["invoice_date"] = format_as400_date(item.get("invoice_date_raw"))
        item["order_no"] = int(item["order_no"] or 0)
        item["order_date"] = format_as400_date(item.get("order_date_raw"))
        item["receipt_no"] = int(item["receipt_no"] or 0)
        item["receipt_date"] = format_as400_date(item.get("receipt_date_raw"))
        item["salesman_code"] = int(item["salesman_code"]) if item.get("salesman_code") else None
        item["salesman_name"] = item.get("salesman_name") or "-"
        item["amount"] = float(item["amount"] or 0)
        items.append(item)

    summary = {
        "total_records": total_records,
        "total_orders": int((sum_row and sum_row["total_orders"]) or 0),
        "total_invoices": int((sum_row and sum_row["total_invoices"]) or 0),
        "total_amount": float((sum_row and sum_row["total_amount"]) or 0),
        "booking_amount": float((sum_row and sum_row["booking_amount"]) or 0),
        "down_payment_amount": float((sum_row and sum_row["down_payment_amount"]) or 0),
        "accessories_amount": float((sum_row and sum_row["accessories_amount"]) or 0),
        "insurance_amount": float((sum_row and sum_row["insurance_amount"]) or 0),
        "red_plate_amount": float((sum_row and sum_row["red_plate_amount"]) or 0),
        "other_amount": float((sum_row and sum_row["other_amount"]) or 0),
    }

    return {
        "items": items,
        "total": total_records,
        "page": page,
        "page_size": limit,
        "total_pages": total_pages,
        "summary": summary,
    }


@router.get("/advance-receipts/{receipt_no}")
def get_advance_receipt_detail(
    receipt_no: int,
    company_code: str = Query("99"),
    db: Session = Depends(get_db),
):
    """
    Advance Receipt Voucher Detail (CRM280P / CRM220P) for single receipt printing.
    """
    sql = """
        SELECT 
            rt."DNORT4" as receipt_no,
            rt."IDTRT4" as receipt_date_raw,
            rt."RDNRT4" as order_no,
            om."ODTOM5" as order_date_raw,
            om."APNOM5" as approval_no,
            om."APDOM5" as approval_date_raw,
            COALESCE(TRIM(om."APPOM5"), 'N') as is_approved,
            rt."CNORT4" as customer_code,
            COALESCE(NULLIF(TRIM(cm1."TNMCM1"), ''), NULLIF(TRIM(bm."FNMMAS") || ' ' || TRIM(bm."LNMMAS"), ''), TRIM(rt."CNORT4")) as customer_name,
            COALESCE(TRIM(cm1."TA1CM1"), '') as customer_address1,
            COALESCE(TRIM(cm1."TA2CM1"), '') as customer_address2,
            COALESCE(TRIM(cm3."TIDCM3"), NULLIF(CAST(bm."CINMAS" AS TEXT), '0.00'), '') as id_card_no,
            COALESCE(TRIM(bm."PHNMAS"), '') as telephone,
            om."SMNOM5" as salesman_code,
            COALESCE(NULLIF(TRIM(pm."MASFNM") || ' ' || TRIM(pm."MASLNM"), ''), NULLIF(TRIM(sbm."FNMMAS") || ' ' || TRIM(sbm."LNMMAS"), ''), CASE WHEN om."SMNOM5" IS NOT NULL AND om."SMNOM5" > 0 THEN 'พนักงานขายรหัส ' || CAST(om."SMNOM5" AS TEXT) ELSE '-' END) as salesman_name,
            rt."TYPRT4" as receipt_type_code,
            COALESCE((SELECT NULLIF(TRIM(tr."TNMCDE"), '') FROM iszdta."BIKCDE" tr WHERE tr."CIDCDE" = 'TR' AND TRIM(tr."CNOCDE") = TRIM(rt."TYPRT4") LIMIT 1), 'เงินรับล่วงหน้า') as receipt_type_name,
            COALESCE(rt."AMTRT4", 0) as amount,
            TRIM(COALESCE(rt."NARRT4", '')) as remarks,
            rt."CMPRT4" as company_code,
            COALESCE((SELECT NULLIF(TRIM(cmp."TNMCDE"), '') FROM iszdta."BIKCDE" cmp WHERE cmp."CIDCDE" = 'CM' AND TRIM(cmp."CNOCDE") = TRIM(rt."CMPRT4") LIMIT 1), 'บ.ระยองอีซูซุเซลส์ จก.') as company_name,
            rt."BRNRT4" as branch_code,
            COALESCE((SELECT NULLIF(TRIM(brn."TNMCDE"), '') FROM iszdta."BIKCDE" brn WHERE brn."CIDCDE" = 'BN' AND TRIM(brn."CNOCDE") = TRIM(rt."BRNRT4") LIMIT 1), 'สำนักงานใหญ่') as branch_name,
            om."PRDOM5" as product_code,
            COALESCE(TRIM(p."TN1PM1"), TRIM(om."PRDOM5")) as product_name,
            om."SEROM5" as chassis_no,
            om."STYOM5" as engine_no,
            TRIM(COALESCE(rt."BAKRT4", '')) as bank_code,
            COALESCE((SELECT NULLIF(TRIM(bk."TNMCDE"), '') FROM iszdta."BIKCDE" bk WHERE bk."CIDCDE" = 'BK' AND TRIM(bk."CNOCDE") = TRIM(rt."BAKRT4") LIMIT 1), '') as bank_name,
            TRIM(COALESCE(rt."NOTRT4", '')) as cheque_no
        FROM iszdta."BIKRT4" rt
        LEFT JOIN iszdta."BIKOM5" om ON rt."RDNRT4" = om."ORDOM5" AND om."SEQOM5" = 0
        LEFT JOIN iszdta."BIKCM1" cm1 ON TRIM(rt."CNORT4") = TRIM(cm1."CNOCM1")
        LEFT JOIN iszdta."BIKMAS" bm ON bm."EPNMAS" = CAST(NULLIF(REGEXP_REPLACE(SUBSTRING(TRIM(rt."CNORT4"), 2), '[^0-9]', '', 'g'), '') AS NUMERIC)
        LEFT JOIN iszdta."BIKCM3" cm3 ON TRIM(rt."CMPRT4") = TRIM(cm3."CMPCM3") AND TRIM(rt."BRNRT4") = TRIM(cm3."BRNCM3")
        LEFT JOIN iszdta."PAYMAS" pm ON om."SMNOM5" = pm."MASEPN"
        LEFT JOIN iszdta."BIKMAS" sbm ON om."SMNOM5" = sbm."EPNMAS"
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(om."PRDOM5") = TRIM(p."ITNPM1")
        WHERE rt."DNORT4" = :rec
        LIMIT 1
    """
    row = db.execute(text(sql), {"rec": receipt_no}).mappings().first()
    if not row:
        raise HTTPException(status_code=404, detail="Advance receipt not found")

    item = dict(row)
    item["receipt_no"] = int(item["receipt_no"] or 0)
    item["receipt_date"] = format_as400_date(item.get("receipt_date_raw"))
    item["order_no"] = int(item["order_no"] or 0)
    item["order_date"] = format_as400_date(item.get("order_date_raw"))
    item["approval_no"] = int(item["approval_no"]) if item.get("approval_no") else None
    item["approval_date"] = format_as400_date(item.get("approval_date_raw"))
    item["salesman_code"] = int(item["salesman_code"]) if item.get("salesman_code") else None
    item["amount"] = float(item["amount"] or 0)
    item["is_approved"] = item["is_approved"] == "Y"

    return item


@router.get("/lookups/banks")
def list_banks(db: Session = Depends(get_db)):
    """Lookup banks from BIKCDE where CIDCDE = 'BK' (CRM220 SCRN04 / SFLBNK)"""
    sql = text("""
        SELECT 
            TRIM(c."CNOCDE") AS code,
            TRIM(c."TNMCDE") AS name
        FROM iszdta."BIKCDE" c
        WHERE c."CIDCDE" = 'BK'
        ORDER BY c."CNOCDE" ASC
    """)
    rows = db.execute(sql).mappings().fetchall()
    return [{"code": r["code"], "name": r["name"]} for r in rows if r["code"]]


@router.get("/lookups/deposit-types")
def list_deposit_types(db: Session = Depends(get_db)):
    """Lookup advance deposit types from BIKCDE where CIDCDE = 'TR' (CRM220 SFLTYP)"""
    sql = text("""
        SELECT 
            TRIM(c."CNOCDE") AS code,
            TRIM(c."TNMCDE") AS name
        FROM iszdta."BIKCDE" c
        WHERE c."CIDCDE" = 'TR'
        ORDER BY c."CNOCDE" ASC
    """)
    rows = db.execute(sql).mappings().fetchall()
    return [{"code": r["code"], "name": r["name"]} for r in rows if r["code"]]


@router.get("/master-lookups")
def get_car_master_lookups(
    company_code: Optional[str] = Query("99", description="Company code for BN branch filtering"),
    db: Session = Depends(get_db),
):
    """
    Fetch all BIKCDE lookup categories required by CRM110 (BIKMAS/BIKECI) and CRM120 (BIKMS1/BIKEC1):
    CM (บริษัท), BN (สาขา), PE (คำนำหน้า), NA (สัญชาติ), NT (เชื้อชาติ), RL (ศาสนา),
    ST (สถานะลูกค้า), OC (อาชีพ), PS (ตำแหน่ง), BU (ประเภทธุรกิจ), CR (ประเภทบัตร),
    OB (วัตถุประสงค์การใช้รถ), BD (ยี่ห้อ/รูปแบบรถ), BK (ธนาคาร/บัตรเครดิต), RT (ความสัมพันธ์)
    """
    cids = ('CM', 'BN', 'PE', 'NA', 'NT', 'RL', 'ST', 'OC', 'PS', 'BU', 'CR', 'OB', 'BD', 'BK', 'RT')
    sql = text("""
        SELECT
            TRIM("CIDCDE") AS cid,
            TRIM("CNOCDE") AS code,
            TRIM(COALESCE("TNMCDE", '')) AS name_th,
            TRIM(COALESCE("ENMCDE", '')) AS name_en,
            COALESCE("VA1CDE", 0) AS val1,
            COALESCE("VA2CDE", 0) AS val2
        FROM iszdta."BIKCDE"
        WHERE TRIM("FMTCDE") = '1'
          AND TRIM("CIDCDE") IN ('CM', 'BN', 'PE', 'NA', 'NT', 'RL', 'ST', 'OC', 'PS', 'BU', 'CR', 'OB', 'BD', 'BK', 'RT')
          AND ("STSCDE" IS NULL OR TRIM("STSCDE") != 'I')
        ORDER BY "CIDCDE" ASC, "CNOCDE" ASC
    """)
    rows = db.execute(sql).mappings().fetchall()
    grouped: Dict[str, List[Dict[str, Any]]] = {cid: [] for cid in cids}
    seen_bn = set()
    eff_cmp = (company_code or "99").strip()
    for r in rows:
        cid = r["cid"]
        code = r["code"]
        if cid in grouped and code:
            if cid == "BN":
                # BIKCDE stores 4-char CNOCDE = CMP(2) + BRN(2), e.g. '9900', '9901', '8800'
                if len(code) == 4:
                    if eff_cmp and eff_cmp.upper() != "ALL" and not code.startswith(eff_cmp):
                        continue
                    code = code[2:]
                if code in seen_bn:
                    continue
                seen_bn.add(code)
            grouped[cid].append({
                "code": code,
                "name": r["name_th"] or r["name_en"] or code,
                "name_en": r["name_en"] or "",
                "val1": float(r["val1"] or 0),
                "val2": float(r["val2"] or 0),
            })
    if not grouped["BN"]:
        grouped["BN"] = [{"code": "00", "name": "สำนักงานใหญ่", "name_en": "HEAD OFFICE", "val1": 0.0, "val2": 0.0}]
    for nat_cid in ("NA", "NT"):
        grouped[nat_cid].sort(key=lambda x: (0 if x["code"] in ("THA", "001") else 1, x["code"]))
    return grouped


@router.get("/customers/next-code")
def generate_next_car_customer_code(
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    db: Session = Depends(get_db),
):
    """AS/400 CRM110S ACPNO CF04(04 'GEN.') -> GENEPN from BIKNB1 (DCDNB1='EPN')"""
    cno = get_next_epn_gpn_from_biknb1(
        db,
        company=company_code or "99",
        branch=branch_code or "00",
        dcd="EPN",
        commit_update=False,
    )
    return {"customer_no": cno, "customer_code": str(cno)}


@router.get("/customers")
def list_car_customers(
    search: Optional[str] = Query(None, description="Search Customer Code, Name, Tax ID, Phone"),
    customer_type: Optional[str] = Query(None, description="Customer type prefix (1=Individual, 2=Corporate)"),
    status: Optional[str] = Query("ALL", description="Status filter (ALL, A, I)"),
    company_code: str = Query("99", description="Company code (CMPMAS)"),
    branch_code: str = Query("00", description="Branch code (DIVMAS)"),
    limit: int = Query(200, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """List Customers for Car Sales (CRM110, CRR110, CRR130 - BIKMAS + BIKECI)"""
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if company_code and company_code != "ALL":
        conditions.append("(TRIM(m.\"CMPMAS\") = :cmp OR m.\"CMPMAS\" IS NULL OR TRIM(m.\"CMPMAS\") = '')")
        params["cmp"] = company_code.strip()

    if branch_code and branch_code != "ALL":
        conditions.append("(TRIM(m.\"DIVMAS\") = :brn OR m.\"DIVMAS\" IS NULL OR TRIM(m.\"DIVMAS\") = '')")
        params["brn"] = branch_code.strip()

    if search:
        s = f"%{search.strip()}%"
        conditions.append("""
            (m."EPNMAS"::text ILIKE :s
             OR m."FNMMAS" ILIKE :s
             OR m."LNMMAS" ILIKE :s
             OR m."PHNMAS" ILIKE :s
             OR m."AD1MAS" ILIKE :s
             OR m."BUSMAS" ILIKE :s
             OR e."CDNECI" ILIKE :s)
        """)
        params["s"] = s

    if customer_type and customer_type != "ALL":
        conditions.append('m."ETYMAS" = :ctype')
        params["ctype"] = customer_type

    if status and status != "ALL":
        if status == "A":
            conditions.append("COALESCE(NULLIF(TRIM(m.\"STSMAS\"), ''), 'A') = 'A'")
        else:
            conditions.append("COALESCE(NULLIF(TRIM(m.\"STSMAS\"), ''), 'A') = :st")
            params["st"] = status.strip().upper()

    where_clause = " AND ".join(conditions)

    sql_count = text(f"""
        SELECT COUNT(*) 
        FROM iszdta."BIKMAS" m
        LEFT JOIN iszdta."BIKECI" e
          ON TRIM(COALESCE(e."CMPECI", '')) = TRIM(COALESCE(m."CMPMAS", ''))
         AND TRIM(COALESCE(e."DIVECI", '')) = TRIM(COALESCE(m."DIVMAS", ''))
         AND TRIM(COALESCE(e."ETYECI", '')) = TRIM(COALESCE(m."ETYMAS", ''))
         AND e."EPNECI" = m."EPNMAS"
         AND (TRIM(COALESCE(e."CDCECI", '')) = '001' OR e."CDCECI" IS NULL)
        WHERE {where_clause}
    """)
    total = db.execute(sql_count, params).scalar() or 0

    sql = text(f"""
        SELECT 
            COALESCE(NULLIF(TRIM(m."STSMAS"), ''), 'A') AS status,
            COALESCE(TRIM(m."ETYMAS"), '1') AS entity_type,
            m."EPNMAS"::integer AS customer_no,
            COALESCE(TRIM(m."PREMAS"), '1') AS prefix,
            TRIM(COALESCE(m."FNMMAS", '')) AS first_name,
            TRIM(COALESCE(m."LNMMAS", '')) AS last_name,
            TRIM(COALESCE(m."CMPMAS", '99')) AS company_code,
            TRIM(COALESCE(m."DIVMAS", '00')) AS branch_code,
            TRIM(COALESCE(m."SEXMAS", 'M')) AS gender,
            TRIM(COALESCE(m."SSMMAS", 'S')) AS marital_status,
            m."BRNMAS" AS birth_date_raw,
            CASE WHEN TRIM(COALESCE(m."NTNMAS", '')) IN ('', '001') THEN 'THA' ELSE TRIM(m."NTNMAS") END AS nationality,
            CASE WHEN TRIM(COALESCE(m."NTVMAS", '')) IN ('', '001') THEN 'THA' ELSE TRIM(m."NTVMAS") END AS race,
            TRIM(COALESCE(NULLIF(TRIM(m."RELMAS"), ''), '001')) AS religion,
            TRIM(COALESCE(m."STAMAS", '01')) AS customer_status,
            TRIM(COALESCE(m."AD1MAS", '')) AS reg_address1,
            TRIM(COALESCE(m."AD2MAS", '')) AS reg_address2,
            TRIM(COALESCE(m."ZIPMAS", '')) AS reg_zipcode,
            TRIM(COALESCE(m."PHNMAS", '')) AS phone,
            TRIM(COALESCE(m."BUSMAS", '')) AS occupation,
            TRIM(COALESCE(m."PSTMAS", '')) AS position,
            COALESCE(m."SALMAS", 0) AS salary,
            TRIM(COALESCE(e."CDNECI", '')) AS id_card
        FROM iszdta."BIKMAS" m
        LEFT JOIN iszdta."BIKECI" e
          ON TRIM(COALESCE(e."CMPECI", '')) = TRIM(COALESCE(m."CMPMAS", ''))
         AND TRIM(COALESCE(e."DIVECI", '')) = TRIM(COALESCE(m."DIVMAS", ''))
         AND TRIM(COALESCE(e."ETYECI", '')) = TRIM(COALESCE(m."ETYMAS", ''))
         AND e."EPNECI" = m."EPNMAS"
         AND (TRIM(COALESCE(e."CDCECI", '')) = '001' OR e."CDCECI" IS NULL)
        WHERE {where_clause}
        ORDER BY m."EPNMAS" DESC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    prefix_map = {"1": "นาย", "2": "นาง", "3": "น.ส.", "4": "บจก.", "5": "หจก."}
    for r in rows:
        item = dict(r)
        p_label = prefix_map.get(item["prefix"], "")
        full_name = f"{p_label}{item['first_name']} {item['last_name']}".strip()
        item["customer_code"] = str(item["customer_no"])
        item["customer_name_thai"] = full_name
        item["customer_name_eng"] = ""
        item["customer_type"] = "บุคคลทั่วไป" if item["entity_type"] == "1" else "นิติบุคคล"
        item["tax_id"] = item["id_card"]
        item["telephone"] = item["phone"]
        item["address_line1"] = item["reg_address1"]
        item["birth_date"] = format_birth_date_as400(item["birth_date_raw"])
        items.append(item)

    return {
        "total": total,
        "items": items,
        "limit": limit,
        "offset": offset,
    }


@router.get("/customers/{customer_no}")
def get_car_customer_detail(
    customer_no: int,
    company_code: str = Query("99", description="Company code (CMPMAS)"),
    branch_code: str = Query("00", description="Branch code (DIVMAS)"),
    entity_type: str = Query("1", description="Entity type (ETYMAS)"),
    db: Session = Depends(get_db),
):
    """Retrieve Complete Customer Profile for Car Sales (CRM110 - All 6 Screens of BIKMAS + BIKECI)"""
    cmp_val = (company_code or "99").strip()
    div_val = (branch_code or "00").strip()
    ety_val = (entity_type or "1").strip()
    sql = text("""
        SELECT 
            COALESCE(NULLIF(TRIM(m."STSMAS"), ''), 'A') AS status,
            COALESCE(TRIM(m."ETYMAS"), '1') AS entity_type,
            m."EPNMAS"::integer AS customer_no,
            COALESCE(TRIM(m."PREMAS"), '1') AS prefix,
            TRIM(COALESCE(m."FNMMAS", '')) AS first_name,
            TRIM(COALESCE(m."LNMMAS", '')) AS last_name,
            TRIM(COALESCE(m."CMPMAS", '99')) AS company_code,
            TRIM(COALESCE(m."DIVMAS", '00')) AS branch_code,
            TRIM(COALESCE(m."SEXMAS", 'M')) AS gender,
            TRIM(COALESCE(m."SSMMAS", 'S')) AS marital_status,
            m."BRNMAS" AS birth_date_raw,
            CASE WHEN TRIM(COALESCE(m."NTNMAS", '')) IN ('', '001') THEN 'THA' ELSE TRIM(m."NTNMAS") END AS nationality,
            CASE WHEN TRIM(COALESCE(m."NTVMAS", '')) IN ('', '001') THEN 'THA' ELSE TRIM(m."NTVMAS") END AS race,
            TRIM(COALESCE(NULLIF(TRIM(m."RELMAS"), ''), '001')) AS religion,
            TRIM(COALESCE(m."STAMAS", '01')) AS customer_status,
            TRIM(COALESCE(m."AD1MAS", '')) AS reg_address1,
            TRIM(COALESCE(m."AD2MAS", '')) AS reg_address2,
            TRIM(COALESCE(m."ZIPMAS", '')) AS reg_zipcode,
            TRIM(COALESCE(m."PHNMAS", '')) AS phone,

            -- Screen 2: ACPFML (ข้อมูลด้านครอบครัว)
            TRIM(COALESCE(m."CPNMAS", m."FSTMAS", '')) AS spouse_first_name,
            TRIM(COALESCE(m."CPSMAS", '')) AS spouse_last_name,
            m."CBNMAS" AS spouse_birth_date_raw,
            TRIM(COALESCE(NULLIF(TRIM(m."CPWMAS"), ''), 'Y')) AS spouse_working,
            COALESCE(m."CINMAS", 0) AS spouse_income,
            COALESCE(m."ECHMAS", 0)::integer AS children_studying,
            COALESCE(m."ENCMAS", 0)::integer AS children_not_studying,
            TRIM(COALESCE(m."FSTMAS", m."CPNMAS", '')) AS spouse_name,
            TRIM(COALESCE(m."FCMMAS", '')) AS spouse_workplace,
            m."FNOMAS" AS spouse_phone_raw,

            -- Screen 3: ACPACM (ข้อมูลเกี่ยวกับการงาน)
            TRIM(COALESCE(NULLIF(TRIM(m."HTPMAS"), ''), 'P')) AS employment_type,
            CASE WHEN m."PBTMAS" IS NOT NULL AND m."PBTMAS" > 0 THEN LPAD(CAST(m."PBTMAS"::integer AS TEXT), 3, '0') ELSE '001' END AS occupation_code,
            TRIM(COALESCE(m."PSTMAS", '')) AS position,
            TRIM(COALESCE(m."BUSMAS", '')) AS occupation,
            TRIM(COALESCE(m."BUSMAS", '')) AS business_type,
            COALESCE(m."SALMAS", 0) AS salary,
            COALESCE(m."BONMAS", 0) AS bonus,
            COALESCE(m."OTHMAS", 0) AS other_income,
            COALESCE(m."EXPMAS", 0) AS expenses,
            TRIM(COALESCE(m."PCMMAS", '')) AS workplace_name,
            TRIM(COALESCE(m."PA1MAS", '')) AS workplace_address1,
            TRIM(COALESCE(m."PA2MAS", '')) AS workplace_address2,
            TRIM(COALESCE(m."PZPMAS", '')) AS workplace_zipcode,
            TRIM(COALESCE(m."PTLMAS", '')) AS workplace_phone,
            m."HDTMAS" AS hire_date_raw,

            -- Screen 5: ACPGRP (ข้อมูลบ้านและที่พักอาศัย)
            TRIM(COALESCE(m."RA1MAS", '')) AS cur_address1,
            TRIM(COALESCE(m."RA2MAS", '')) AS cur_address2,
            TRIM(COALESCE(m."RZPMAS", '')) AS cur_zipcode,
            TRIM(COALESCE(m."RTLMAS", '')) AS cur_phone,
            m."RDTMAS" AS residence_start_date_raw,
            TRIM(COALESCE(NULLIF(TRIM(m."RTPMAS"), ''), '1')) AS residence_status,
            COALESCE(m."RATMAS", 0) AS monthly_rent,
            TRIM(COALESCE(m."DA1MAS", '')) AS doc_address1,
            TRIM(COALESCE(m."DA2MAS", '')) AS doc_address2,
            TRIM(COALESCE(m."DZPMAS", '')) AS doc_zipcode,
            TRIM(COALESCE(m."DTLMAS", '')) AS doc_phone,

            -- Screen 6: ACPEDT (รถยนต์ที่ใช้และบุคคลอ้างอิง)
            TRIM(COALESCE(m."VUSMAS", '')) AS vehicle_purpose,
            TRIM(COALESCE(m."BRDMAS", '')) AS vehicle_brand,
            TRIM(COALESCE(m."LESMAS", '')) AS leasing_company,
            COALESCE(m."LATMAS", 0) AS monthly_installment,
            TRIM(COALESCE(m."CCDMAS", '')) AS credit_card_code,
            TRIM(COALESCE(m."GPSMAS", '')) AS reference_person,
            TRIM(COALESCE(m."RPSMAS", '')) AS reference_relation,
            TRIM(COALESCE(m."VA1MAS", '')) AS reference_address1,
            TRIM(COALESCE(m."VA2MAS", '')) AS reference_address2,
            TRIM(COALESCE(m."VPHMAS", '')) AS reference_phone,

            TRIM(COALESCE(e."CDNECI", '')) AS id_card
        FROM iszdta."BIKMAS" m
        LEFT JOIN iszdta."BIKECI" e
          ON TRIM(COALESCE(e."CMPECI", '')) = TRIM(COALESCE(m."CMPMAS", ''))
         AND TRIM(COALESCE(e."DIVECI", '')) = TRIM(COALESCE(m."DIVMAS", ''))
         AND TRIM(COALESCE(e."ETYECI", '')) = TRIM(COALESCE(m."ETYMAS", ''))
         AND e."EPNECI" = m."EPNMAS"
         AND (TRIM(COALESCE(e."CDCECI", '')) = '001' OR e."CDCECI" IS NULL)
        WHERE TRIM(COALESCE(m."CMPMAS", '')) = :cmp
          AND TRIM(COALESCE(m."DIVMAS", '')) = :div
          AND TRIM(COALESCE(m."ETYMAS", '')) = :ety
          AND m."EPNMAS" = :cno
    """)
    row = db.execute(sql, {"cno": customer_no, "cmp": cmp_val, "div": div_val, "ety": ety_val}).mappings().first()
    if not row:
        raise HTTPException(status_code=404, detail=f"ไม่พบข้อมูลลูกค้ารหัส {customer_no}")

    data = dict(row)
    prefix_map = {"1": "นาย", "2": "นาง", "3": "น.ส.", "4": "บจก.", "5": "หจก."}
    p_label = prefix_map.get(data["prefix"], "")
    data["customer_name_thai"] = f"{p_label}{data['first_name']} {data['last_name']}".strip()
    data["birth_date"] = format_birth_date_as400(data["birth_date_raw"])
    data["spouse_birth_date"] = format_birth_date_as400(data["spouse_birth_date_raw"])
    data["hire_date"] = format_birth_date_as400(data["hire_date_raw"])
    data["residence_start_date"] = format_birth_date_as400(data["residence_start_date_raw"])
    data["spouse_phone"] = str(int(data["spouse_phone_raw"])) if data["spouse_phone_raw"] else ""
    for f_col in ("salary", "bonus", "other_income", "expenses", "spouse_income", "monthly_rent", "monthly_installment"):
        data[f_col] = float(data.get(f_col) or 0.0)

    # Screen 4: ACPIDF / IDFSFL (ข้อมูลบัตรประจำตัวจาก BIKECI)
    cards_sql = text("""
        SELECT
            COALESCE(NULLIF(TRIM(e."STSECI"), ''), 'A') AS status,
            TRIM(COALESCE(e."CDCECI", '001')) AS card_code,
            COALESCE(TRIM(c."TNMCDE"), 'บัตรประจำตัวประชาชน') AS card_type_name,
            TRIM(COALESCE(e."CDNECI", '')) AS card_no,
            e."ISDECI" AS issue_date_raw,
            e."EPDECI" AS expire_date_raw,
            TRIM(COALESCE(e."ISWECI", '')) AS issue_place
        FROM iszdta."BIKECI" e
        LEFT JOIN iszdta."BIKCDE" c
          ON TRIM(c."FMTCDE") = '1'
         AND TRIM(c."CIDCDE") = 'CR'
         AND TRIM(c."CNOCDE") = TRIM(e."CDCECI")
        WHERE TRIM(COALESCE(e."CMPECI", '')) = :cmp
          AND TRIM(COALESCE(e."DIVECI", '')) = :div
          AND TRIM(COALESCE(e."ETYECI", '')) = :ety
          AND e."EPNECI" = :cno
        ORDER BY e."CDCECI" ASC
    """)
    card_rows = db.execute(cards_sql, {"cno": customer_no, "cmp": cmp_val, "div": div_val, "ety": ety_val}).mappings().fetchall()
    data["id_cards"] = [
        {
            "seq": idx + 1,
            "status": cr["status"],
            "card_code": cr["card_code"],
            "card_type_name": cr["card_type_name"],
            "card_no": cr["card_no"],
            "issue_date": _format_card_date_6(cr["issue_date_raw"]),
            "expire_date": _format_card_date_6(cr["expire_date_raw"]),
            "issue_place": cr["issue_place"],
        }
        for idx, cr in enumerate(card_rows)
    ]

    # Booking orders history from BIKOT5
    order_sql = text("""
        SELECT 
            o."ORDOT5" AS order_no,
            o."ODTOT5" AS order_date_num,
            TRIM(COALESCE(o."SEROT5", '')) AS chassis_no,
            TRIM(COALESCE(o."PRDOT5", '')) AS model_code,
            COALESCE(o."NETOT5", 0) AS net_price,
            COALESCE(NULLIF(TRIM(o."STSOT5"), ''), 'O') AS status
        FROM iszdta."BIKOT5" o
        WHERE (o."CNOOT5" = :cno_str OR o."CNOOT5" = :cno_raw OR o."CNOOT5" = :cno_ety) AND o."SEQOT5" = 0
        ORDER BY o."ODTOT5" DESC
        LIMIT 10
    """)
    cno_ety = f"{data['entity_type']}{str(customer_no).zfill(6)}"
    orders = db.execute(
        order_sql,
        {"cno_str": str(customer_no), "cno_raw": str(customer_no).zfill(7), "cno_ety": cno_ety},
    ).mappings().fetchall()
    data["orders_history"] = [
        {
            "order_no": o["order_no"],
            "order_date": format_as400_date(o["order_date_num"]),
            "chassis_no": o["chassis_no"],
            "model_code": o["model_code"],
            "net_price": float(o["net_price"]),
            "status": o["status"],
        }
        for o in orders
    ]
    return data


def _save_customer_id_cards(
    db: Session,
    cno: int,
    entity_type: str,
    company_code: str,
    branch_code: str,
    primary_id_card: Optional[str],
    id_cards: List[CarIdCardItem],
    upd_date: int,
    upd_time: int,
):
    """Save or replace BIKECI records for CRM110 Screen 4 (ACPIDF / IDFSFL)"""
    cards_to_save: List[CarIdCardItem] = list(id_cards or [])
    if primary_id_card and primary_id_card.strip():
        has_001 = any(c.card_code == "001" for c in cards_to_save)
        if not has_001:
            cards_to_save.insert(0, CarIdCardItem(
                seq=1,
                card_code="001",
                card_no=primary_id_card.strip(),
            ))
        else:
            for c in cards_to_save:
                if c.card_code == "001" and not c.card_no:
                    c.card_no = primary_id_card.strip()

    if id_cards is not None and len(cards_to_save) > 0:
        cmp_val = (company_code or "99").strip()[:2]
        div_val = (branch_code or "00").strip()[:2]
        ety_val = (entity_type or "1").strip()[:1]
        db.execute(
            text("""
                DELETE FROM iszdta."BIKECI"
                WHERE TRIM(COALESCE("CMPECI", '')) = :cmp
                  AND TRIM(COALESCE("DIVECI", '')) = :div
                  AND TRIM(COALESCE("ETYECI", '')) = :ety
                  AND "EPNECI" = :cno
            """),
            {"cmp": cmp_val, "div": div_val, "ety": ety_val, "cno": cno},
        )
        for c in cards_to_save:
            if not c.card_no or not c.card_no.strip():
                continue
            db.execute(text("""
                INSERT INTO iszdta."BIKECI" (
                    "STSECI", "ETYECI", "EPNECI", "CDCECI", "CDNECI",
                    "ISDECI", "EPDECI", "ISWECI",
                    "CMPECI", "DIVECI", "UPDECI", "UPTECI", "USRECI"
                ) VALUES (
                    :status, :ety, :cno, :cdc, :cdn,
                    :isd, :epd, :isw,
                    :cmp, :div, :upd_date, :upd_time, 'WEBUSER'
                )
            """), {
                "status": (c.status or "A").strip()[:1] or "A",
                "ety": ety_val,
                "cno": cno,
                "cdc": (c.card_code or "001").strip()[:3],
                "cdn": c.card_no.strip()[:15],
                "isd": _parse_card_date_6(c.issue_date),
                "epd": _parse_card_date_6(c.expire_date),
                "isw": (c.issue_place or "")[:40],
                "cmp": cmp_val,
                "div": div_val,
                "upd_date": upd_date,
                "upd_time": upd_time,
            })


@router.post("/customers")
def create_car_customer(
    req: CarCustomerSaveRequest,
    db: Session = Depends(get_db),
):
    """Create Customer Profile for Car Sales (CRM110 - All 6 Screens of BIKMAS + BIKECI)"""
    cmp_val = (req.company_code or "99").strip()[:2]
    div_val = (req.branch_code or "00").strip()[:2]
    ety_val = (req.entity_type or "1").strip()[:1]
    if req.customer_no and req.customer_no > 0:
        cno = req.customer_no
        chk = db.execute(
            text("""
                SELECT 1 FROM iszdta."BIKMAS"
                WHERE TRIM(COALESCE("CMPMAS", '')) = :cmp
                  AND TRIM(COALESCE("DIVMAS", '')) = :div
                  AND TRIM(COALESCE("ETYMAS", '')) = :ety
                  AND "EPNMAS" = :cno
            """),
            {"cmp": cmp_val, "div": div_val, "ety": ety_val, "cno": cno},
        ).scalar()
        if chk:
            raise HTTPException(status_code=400, detail=f"รหัสลูกค้า {cno} มีอยู่แล้วในระบบ")
    else:
        cno = get_next_epn_gpn_from_biknb1(
            db,
            company=req.company_code or "99",
            branch=req.branch_code or "00",
            dcd="EPN",
            commit_update=True,
        )

    b_num = parse_birth_date_to_as400(req.birth_date)
    cbn_num = parse_birth_date_to_as400(req.spouse_birth_date)
    hdt_num = parse_birth_date_to_as400(req.hire_date)
    rdt_num = parse_birth_date_to_as400(req.residence_start_date)
    now = datetime.datetime.now()
    upd_date = int(now.strftime("%y%m%d"))
    upd_time = int(now.strftime("%H%M%S"))

    sp_first = (req.spouse_first_name or req.spouse_name or "")[:15]
    sp_last = (req.spouse_last_name or "")[:25]
    bus_val = (req.business_type or req.occupation or "").strip()[:2]
    pbt_num = int(str(req.occupation_code).strip()) if req.occupation_code and str(req.occupation_code).strip().isdigit() else 0

    insert_mas_sql = text("""
        INSERT INTO iszdta."BIKMAS" (
            "STSMAS", "ETYMAS", "EPNMAS", "PREMAS", "FNMMAS", "LNMMAS",
            "CMPMAS", "DIVMAS", "SEXMAS", "SSMMAS", "BRNMAS", "NTNMAS", "NTVMAS", "RELMAS", "STAMAS",
            "AD1MAS", "AD2MAS", "ZIPMAS", "PHNMAS",
            "CPNMAS", "CPSMAS", "CBNMAS", "CPWMAS", "CINMAS", "ECHMAS", "ENCMAS",
            "HTPMAS", "PBTMAS", "PSTMAS", "BUSMAS",
            "SALMAS", "BONMAS", "OTHMAS", "EXPMAS",
            "PCMMAS", "PA1MAS", "PA2MAS", "PZPMAS", "PTLMAS", "HDTMAS",
            "RA1MAS", "RA2MAS", "RZPMAS", "RTLMAS", "RDTMAS", "RTPMAS", "RATMAS",
            "DA1MAS", "DA2MAS", "DZPMAS", "DTLMAS",
            "VUSMAS", "BRDMAS", "LESMAS", "LATMAS", "CCDMAS",
            "GPSMAS", "RPSMAS", "VA1MAS", "VA2MAS", "VPHMAS",
            "UPDMAS", "UPTMAS", "USRMAS"
        ) VALUES (
            :status, :entity_type, :cno, :prefix, :first_name, :last_name,
            :company_code, :branch_code, :gender, :marital_status, :birth_date, :nationality, :race, :religion, :customer_status,
            :reg_address1, :reg_address2, :reg_zipcode, :phone,
            :spouse_first_name, :spouse_last_name, :spouse_birth_date, :spouse_working, :spouse_income, :children_studying, :children_not_studying,
            :employment_type, :occupation_code, :position, :business_type,
            :salary, :bonus, :other_income, :expenses,
            :workplace_name, :workplace_address1, :workplace_address2, :workplace_zipcode, :workplace_phone, :hire_date,
            :cur_address1, :cur_address2, :cur_zipcode, :cur_phone, :residence_start_date, :residence_status, :monthly_rent,
            :doc_address1, :doc_address2, :doc_zipcode, :doc_phone,
            :vehicle_purpose, :vehicle_brand, :leasing_company, :monthly_installment, :credit_card_code,
            :reference_person, :reference_relation, :reference_address1, :reference_address2, :reference_phone,
            :upd_date, :upd_time, 'WEBUSER'
        )
    """)
    db.execute(insert_mas_sql, {
        "status": (req.status or "A")[:1],
        "entity_type": (req.entity_type or "1")[:1],
        "cno": cno,
        "prefix": (req.prefix or "1").strip()[:1],
        "first_name": (req.first_name or "")[:15],
        "last_name": (req.last_name or "")[:25],
        "company_code": (req.company_code or "99")[:2],
        "branch_code": (req.branch_code or "00")[:2],
        "gender": (req.gender or "M")[:1],
        "marital_status": (req.marital_status or "S")[:1],
        "birth_date": b_num,
        "nationality": (req.nationality or "THA").strip()[:3],
        "race": (req.race or req.nationality or "THA").strip()[:3],
        "religion": (req.religion or "001").strip()[:3],
        "customer_status": (req.customer_status or "01").strip()[:2],
        "reg_address1": (req.reg_address1 or "")[:35],
        "reg_address2": (req.reg_address2 or "")[:35],
        "reg_zipcode": (req.reg_zipcode or "")[:5],
        "phone": (req.phone or "")[:15],
        "spouse_first_name": sp_first,
        "spouse_last_name": sp_last,
        "spouse_birth_date": cbn_num,
        "spouse_working": (req.spouse_working or "Y")[:1],
        "spouse_income": req.spouse_income or 0.0,
        "children_studying": req.children_studying or 0,
        "children_not_studying": req.children_not_studying or 0,
        "employment_type": (req.employment_type or "P")[:1],
        "occupation_code": pbt_num,
        "position": (req.position or "").strip()[:3],
        "business_type": bus_val,
        "salary": req.salary or 0.0,
        "bonus": req.bonus or 0.0,
        "other_income": req.other_income or 0.0,
        "expenses": req.expenses or 0.0,
        "workplace_name": (req.workplace_name or "")[:30],
        "workplace_address1": (req.workplace_address1 or "")[:35],
        "workplace_address2": (req.workplace_address2 or "")[:35],
        "workplace_zipcode": (req.workplace_zipcode or "")[:5],
        "workplace_phone": (req.workplace_phone or "")[:15],
        "hire_date": hdt_num,
        "cur_address1": (req.cur_address1 or "")[:35],
        "cur_address2": (req.cur_address2 or "")[:35],
        "cur_zipcode": (req.cur_zipcode or "")[:5],
        "cur_phone": (req.cur_phone or "")[:15],
        "residence_start_date": rdt_num,
        "residence_status": (req.residence_status or "1")[:1],
        "monthly_rent": req.monthly_rent or 0.0,
        "doc_address1": (req.doc_address1 or "")[:35],
        "doc_address2": (req.doc_address2 or "")[:35],
        "doc_zipcode": (req.doc_zipcode or "")[:5],
        "doc_phone": (req.doc_phone or "")[:15],
        "vehicle_purpose": (req.vehicle_purpose or "").strip()[:2],
        "vehicle_brand": (req.vehicle_brand or "").strip()[:2],
        "leasing_company": (req.leasing_company or "")[:30],
        "monthly_installment": req.monthly_installment or 0.0,
        "credit_card_code": (req.credit_card_code or "").strip()[:3],
        "reference_person": (req.reference_person or "")[:40],
        "reference_relation": (req.reference_relation or "").strip()[:2],
        "reference_address1": (req.reference_address1 or "")[:35],
        "reference_address2": (req.reference_address2 or "")[:35],
        "reference_phone": (req.reference_phone or "")[:15],
        "upd_date": upd_date,
        "upd_time": upd_time,
    })

    _save_customer_id_cards(
        db=db,
        cno=cno,
        entity_type=req.entity_type,
        company_code=req.company_code,
        branch_code=req.branch_code,
        primary_id_card=req.id_card,
        id_cards=req.id_cards,
        upd_date=upd_date,
        upd_time=upd_time,
    )

    db.commit()
    return {
        "success": True,
        "message": f"บันทึกประวัติลูกค้า {cno} เรียบร้อยแล้ว",
        "customer_no": cno,
    }


@router.put("/customers/{customer_no}")
def update_car_customer(
    customer_no: int,
    req: CarCustomerSaveRequest,
    db: Session = Depends(get_db),
):
    """Update Customer Profile for Car Sales (CRM110 - All 6 Screens of BIKMAS + BIKECI)"""
    cmp_val = (req.company_code or "99").strip()[:2]
    div_val = (req.branch_code or "00").strip()[:2]
    ety_val = (req.entity_type or "1").strip()[:1]
    chk = db.execute(
        text("""
            SELECT 1 FROM iszdta."BIKMAS"
            WHERE TRIM(COALESCE("CMPMAS", '')) = :cmp
              AND TRIM(COALESCE("DIVMAS", '')) = :div
              AND TRIM(COALESCE("ETYMAS", '')) = :ety
              AND "EPNMAS" = :cno
        """),
        {"cmp": cmp_val, "div": div_val, "ety": ety_val, "cno": customer_no},
    ).scalar()
    if not chk:
        raise HTTPException(status_code=404, detail=f"ไม่พบข้อมูลลูกค้ารหัส {customer_no}")

    b_num = parse_birth_date_to_as400(req.birth_date)
    cbn_num = parse_birth_date_to_as400(req.spouse_birth_date)
    hdt_num = parse_birth_date_to_as400(req.hire_date)
    rdt_num = parse_birth_date_to_as400(req.residence_start_date)
    now = datetime.datetime.now()
    upd_date = int(now.strftime("%y%m%d"))
    upd_time = int(now.strftime("%H%M%S"))

    sp_first = (req.spouse_first_name or req.spouse_name or "")[:15]
    sp_last = (req.spouse_last_name or "")[:25]
    bus_val = (req.business_type or req.occupation or "").strip()[:2]
    pbt_num = int(str(req.occupation_code).strip()) if req.occupation_code and str(req.occupation_code).strip().isdigit() else 0

    update_mas_sql = text("""
        UPDATE iszdta."BIKMAS" SET
            "STSMAS" = :status,
            "ETYMAS" = :entity_type,
            "PREMAS" = :prefix,
            "FNMMAS" = :first_name,
            "LNMMAS" = :last_name,
            "SEXMAS" = :gender,
            "SSMMAS" = :marital_status,
            "BRNMAS" = :birth_date,
            "NTNMAS" = :nationality,
            "NTVMAS" = :race,
            "RELMAS" = :religion,
            "STAMAS" = :customer_status,
            "AD1MAS" = :reg_address1,
            "AD2MAS" = :reg_address2,
            "ZIPMAS" = :reg_zipcode,
            "PHNMAS" = :phone,
            "CPNMAS" = :spouse_first_name,
            "CPSMAS" = :spouse_last_name,
            "CBNMAS" = :spouse_birth_date,
            "CPWMAS" = :spouse_working,
            "CINMAS" = :spouse_income,
            "ECHMAS" = :children_studying,
            "ENCMAS" = :children_not_studying,
            "HTPMAS" = :employment_type,
            "PBTMAS" = :occupation_code,
            "PSTMAS" = :position,
            "BUSMAS" = :business_type,
            "SALMAS" = :salary,
            "BONMAS" = :bonus,
            "OTHMAS" = :other_income,
            "EXPMAS" = :expenses,
            "PCMMAS" = :workplace_name,
            "PA1MAS" = :workplace_address1,
            "PA2MAS" = :workplace_address2,
            "PZPMAS" = :workplace_zipcode,
            "PTLMAS" = :workplace_phone,
            "HDTMAS" = :hire_date,
            "RA1MAS" = :cur_address1,
            "RA2MAS" = :cur_address2,
            "RZPMAS" = :cur_zipcode,
            "RTLMAS" = :cur_phone,
            "RDTMAS" = :residence_start_date,
            "RTPMAS" = :residence_status,
            "RATMAS" = :monthly_rent,
            "DA1MAS" = :doc_address1,
            "DA2MAS" = :doc_address2,
            "DZPMAS" = :doc_zipcode,
            "DTLMAS" = :doc_phone,
            "VUSMAS" = :vehicle_purpose,
            "BRDMAS" = :vehicle_brand,
            "LESMAS" = :leasing_company,
            "LATMAS" = :monthly_installment,
            "CCDMAS" = :credit_card_code,
            "GPSMAS" = :reference_person,
            "RPSMAS" = :reference_relation,
            "VA1MAS" = :reference_address1,
            "VA2MAS" = :reference_address2,
            "VPHMAS" = :reference_phone,
            "UPDMAS" = :upd_date,
            "UPTMAS" = :upd_time,
            "USRMAS" = 'WEBUSER'
        WHERE TRIM(COALESCE("CMPMAS", '')) = :cmp
          AND TRIM(COALESCE("DIVMAS", '')) = :div
          AND TRIM(COALESCE("ETYMAS", '')) = :ety
          AND "EPNMAS" = :cno
    """)
    db.execute(update_mas_sql, {
        "status": (req.status or "A").strip()[:1] or "A",
        "entity_type": ety_val,
        "prefix": (req.prefix or "1").strip()[:1],
        "first_name": (req.first_name or "")[:15],
        "last_name": (req.last_name or "")[:25],
        "gender": (req.gender or "M")[:1],
        "marital_status": (req.marital_status or "S")[:1],
        "birth_date": b_num,
        "nationality": (req.nationality or "THA").strip()[:3],
        "race": (req.race or req.nationality or "THA").strip()[:3],
        "religion": (req.religion or "001").strip()[:3],
        "customer_status": (req.customer_status or "01").strip()[:2],
        "reg_address1": (req.reg_address1 or "")[:35],
        "reg_address2": (req.reg_address2 or "")[:35],
        "reg_zipcode": (req.reg_zipcode or "")[:5],
        "phone": (req.phone or "")[:15],
        "spouse_first_name": sp_first,
        "spouse_last_name": sp_last,
        "spouse_birth_date": cbn_num,
        "spouse_working": (req.spouse_working or "Y")[:1],
        "spouse_income": req.spouse_income or 0.0,
        "children_studying": req.children_studying or 0,
        "children_not_studying": req.children_not_studying or 0,
        "employment_type": (req.employment_type or "P")[:1],
        "occupation_code": pbt_num,
        "position": (req.position or "").strip()[:3],
        "business_type": bus_val,
        "salary": req.salary or 0.0,
        "bonus": req.bonus or 0.0,
        "other_income": req.other_income or 0.0,
        "expenses": req.expenses or 0.0,
        "workplace_name": (req.workplace_name or "")[:30],
        "workplace_address1": (req.workplace_address1 or "")[:35],
        "workplace_address2": (req.workplace_address2 or "")[:35],
        "workplace_zipcode": (req.workplace_zipcode or "")[:5],
        "workplace_phone": (req.workplace_phone or "")[:15],
        "hire_date": hdt_num,
        "cur_address1": (req.cur_address1 or "")[:35],
        "cur_address2": (req.cur_address2 or "")[:35],
        "cur_zipcode": (req.cur_zipcode or "")[:5],
        "cur_phone": (req.cur_phone or "")[:15],
        "residence_start_date": rdt_num,
        "residence_status": (req.residence_status or "1")[:1],
        "monthly_rent": req.monthly_rent or 0.0,
        "doc_address1": (req.doc_address1 or "")[:35],
        "doc_address2": (req.doc_address2 or "")[:35],
        "doc_zipcode": (req.doc_zipcode or "")[:5],
        "doc_phone": (req.doc_phone or "")[:15],
        "vehicle_purpose": (req.vehicle_purpose or "").strip()[:2],
        "vehicle_brand": (req.vehicle_brand or "").strip()[:2],
        "leasing_company": (req.leasing_company or "")[:30],
        "monthly_installment": req.monthly_installment or 0.0,
        "credit_card_code": (req.credit_card_code or "").strip()[:3],
        "reference_person": (req.reference_person or "")[:40],
        "reference_relation": (req.reference_relation or "").strip()[:2],
        "reference_address1": (req.reference_address1 or "")[:35],
        "reference_address2": (req.reference_address2 or "")[:35],
        "reference_phone": (req.reference_phone or "")[:15],
        "upd_date": upd_date,
        "upd_time": upd_time,
        "cmp": cmp_val,
        "div": div_val,
        "ety": ety_val,
        "cno": customer_no,
    })

    _save_customer_id_cards(
        db=db,
        cno=customer_no,
        entity_type=req.entity_type,
        company_code=req.company_code,
        branch_code=req.branch_code,
        primary_id_card=req.id_card,
        id_cards=req.id_cards,
        upd_date=upd_date,
        upd_time=upd_time,
    )

    db.commit()
    return {
        "success": True,
        "message": f"แก้ไขข้อมูลลูกค้า {customer_no} เรียบร้อยแล้ว",
        "customer_no": customer_no,
    }


@router.delete("/customers/{customer_no}")
def delete_car_customer(
    customer_no: int,
    company_code: str = Query("99", description="Company code (CMPMAS)"),
    branch_code: str = Query("00", description="Branch code (DIVMAS)"),
    entity_type: str = Query("1", description="Entity type (ETYMAS)"),
    db: Session = Depends(get_db),
):
    """Toggle status or soft-delete Customer (CRM110 - BIKMAS)"""
    cmp_val = (company_code or "99").strip()[:2]
    div_val = (branch_code or "00").strip()[:2]
    ety_val = (entity_type or "1").strip()[:1]
    row = db.execute(
        text("""
            SELECT COALESCE(NULLIF(TRIM("STSMAS"), ''), 'A')
            FROM iszdta."BIKMAS"
            WHERE TRIM(COALESCE("CMPMAS", '')) = :cmp
              AND TRIM(COALESCE("DIVMAS", '')) = :div
              AND TRIM(COALESCE("ETYMAS", '')) = :ety
              AND "EPNMAS" = :cno
        """),
        {"cmp": cmp_val, "div": div_val, "ety": ety_val, "cno": customer_no},
    ).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail=f"ไม่พบข้อมูลลูกค้ารหัส {customer_no}")

    cur_st = (row[0] or "A").strip().upper() or "A"
    new_st = "I" if cur_st == "A" else "A"
    db.execute(
        text("""
            UPDATE iszdta."BIKMAS"
            SET "STSMAS" = :st
            WHERE TRIM(COALESCE("CMPMAS", '')) = :cmp
              AND TRIM(COALESCE("DIVMAS", '')) = :div
              AND TRIM(COALESCE("ETYMAS", '')) = :ety
              AND "EPNMAS" = :cno
        """),
        {"st": new_st, "cmp": cmp_val, "div": div_val, "ety": ety_val, "cno": customer_no},
    )
    db.commit()
    msg = "ยกเลิกการใช้งานลูกค้าแล้ว" if new_st == "I" else "เปิดใช้งานลูกค้าแล้ว"
    return {"success": True, "message": msg, "new_status": new_st}


@router.get("/guarantors/next-code")
def generate_next_car_guarantor_code(
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    db: Session = Depends(get_db),
):
    """AS/400 CRM120S ACPNO CF04(04 'GEN.') -> GENEPN from BIKNB1 (DCDNB1='GPN')"""
    epn = get_next_epn_gpn_from_biknb1(
        db,
        company=company_code or "99",
        branch=branch_code or "00",
        dcd="GPN",
        commit_update=False,
    )
    return {"guarantor_no": epn, "guarantor_code": str(epn)}


@router.get("/guarantors/detail")
def get_car_guarantor_detail(
    code: Optional[str] = Query(None, description="Guarantor Code (EPNMS1)"),
    name: Optional[str] = Query(None, description="Corporate Guarantor Name (TNMCM3)"),
    guarantor_type: str = Query("1", description="1=Individual (BIKMS1), 2=Corporate (BIKCM3)"),
    company_code: str = Query("99", description="Company code (CMPMS1 / CMPCM3)"),
    branch_code: str = Query("00", description="Branch code (DIVMS1 / BRNCM3)"),
    entity_type: Optional[str] = Query(None, description="Entity type (ETYMS1); defaults to guarantor_type"),
    db: Session = Depends(get_db),
):
    """Retrieve Complete Guarantor Profile for Car Sales (CRM120 - All 6 Screens of BIKMS1 + BIKEC1 or BIKCM3)"""
    cmp_val = (company_code or "99").strip()[:2]
    div_val = (branch_code or "00").strip()[:2]
    ety_val = (entity_type or guarantor_type or "1").strip()[:1]
    if guarantor_type == "1" and code and code.strip().isdigit():
        epn = int(code.strip())
        sql = text("""
            SELECT 
                COALESCE(NULLIF(TRIM(m."STSMS1"), ''), 'A') AS status,
                COALESCE(TRIM(m."ETYMS1"), '1') AS guarantor_type,
                m."EPNMS1"::integer AS guarantor_no,
                CAST(m."EPNMS1" AS INTEGER)::text AS guarantor_code,
                COALESCE(TRIM(m."PREMS1"), '1') AS prefix,
                TRIM(COALESCE(m."FNMMS1", '')) AS first_name,
                TRIM(COALESCE(m."LNMMS1", '')) AS last_name,
                TRIM(COALESCE(m."CMPMS1", '99')) AS company_code,
                TRIM(COALESCE(m."DIVMS1", '00')) AS branch_code,
                TRIM(COALESCE(m."SEXMS1", 'M')) AS gender,
                TRIM(COALESCE(m."SSMMS1", 'S')) AS marital_status,
                m."BRNMS1" AS birth_date_raw,
                CASE WHEN TRIM(COALESCE(m."NTNMS1", '')) IN ('', '001') THEN 'THA' ELSE TRIM(m."NTNMS1") END AS nationality,
                CASE WHEN TRIM(COALESCE(m."NTVMS1", '')) IN ('', '001') THEN 'THA' ELSE TRIM(m."NTVMS1") END AS race,
                TRIM(COALESCE(NULLIF(TRIM(m."RELMS1"), ''), '001')) AS religion,
                TRIM(COALESCE(m."CUSMS1", '01')) AS customer_status,
                TRIM(COALESCE(m."AD1MS1", '')) AS address_line1,
                TRIM(COALESCE(m."AD2MS1", '')) AS address_line2,
                TRIM(COALESCE(m."ZIPMS1", '')) AS reg_zipcode,
                TRIM(COALESCE(m."PHNMS1", '')) AS telephone,

                -- Screen 2: ACPFML (ข้อมูลด้านครอบครัว)
                TRIM(COALESCE(m."CPNMS1", m."FSTMS1", '')) AS spouse_first_name,
                TRIM(COALESCE(m."CPSMS1", '')) AS spouse_last_name,
                m."CBNMS1" AS spouse_birth_date_raw,
                TRIM(COALESCE(NULLIF(TRIM(m."CPWMS1"), ''), 'Y')) AS spouse_working,
                COALESCE(m."CINMS1", 0) AS spouse_income,
                COALESCE(m."ECHMS1", 0)::integer AS children_studying,
                COALESCE(m."ENCMS1", 0)::integer AS children_not_studying,

                -- Screen 3: ACPACM (ข้อมูลเกี่ยวกับการงาน)
                TRIM(COALESCE(NULLIF(TRIM(m."HTPMS1"), ''), 'P')) AS employment_type,
                CASE WHEN m."PBTMS1" IS NOT NULL AND m."PBTMS1" > 0 THEN LPAD(CAST(m."PBTMS1"::integer AS TEXT), 3, '0') ELSE '001' END AS occupation_code,
                TRIM(COALESCE(m."PSTMS1", '')) AS position,
                TRIM(COALESCE(m."BUSMS1", '')) AS occupation,
                TRIM(COALESCE(m."BUSMS1", '')) AS business_type,
                COALESCE(m."SALMS1", 0) AS salary,
                COALESCE(m."BONMS1", 0) AS bonus,
                COALESCE(m."OTHMS1", 0) AS other_income,
                COALESCE(m."EXPMS1", 0) AS expenses,
                TRIM(COALESCE(m."PCMMS1", '')) AS workplace_name,
                TRIM(COALESCE(m."PA1MS1", '')) AS workplace_address1,
                TRIM(COALESCE(m."PA2MS1", '')) AS workplace_address2,
                TRIM(COALESCE(m."PZPMS1", '')) AS workplace_zipcode,
                TRIM(COALESCE(m."PTLMS1", '')) AS workplace_phone,
                m."HDTMS1" AS hire_date_raw,

                -- Screen 5: ACPGRP (ข้อมูลบ้านและที่พักอาศัย)
                TRIM(COALESCE(m."RA1MS1", '')) AS cur_address1,
                TRIM(COALESCE(m."RA2MS1", '')) AS cur_address2,
                TRIM(COALESCE(m."RZPMS1", '')) AS cur_zipcode,
                TRIM(COALESCE(m."RTLMS1", '')) AS cur_phone,
                m."RDTMS1" AS residence_start_date_raw,
                TRIM(COALESCE(NULLIF(TRIM(m."RTPMS1"), ''), '1')) AS residence_status,
                COALESCE(m."RATMS1", 0) AS monthly_rent,
                TRIM(COALESCE(m."DA1MS1", '')) AS doc_address1,
                TRIM(COALESCE(m."DA2MS1", '')) AS doc_address2,
                TRIM(COALESCE(m."DZPMS1", '')) AS doc_zipcode,
                TRIM(COALESCE(m."DTLMS1", '')) AS doc_phone,

                -- Screen 6: ACPEDT (รถยนต์ที่ใช้และบุคคลอ้างอิง)
                TRIM(COALESCE(m."VUSMS1", '')) AS vehicle_purpose,
                TRIM(COALESCE(m."BRDMS1", '')) AS vehicle_brand,
                TRIM(COALESCE(m."LESMS1", '')) AS leasing_company,
                COALESCE(m."LATMS1", 0) AS monthly_installment,
                TRIM(COALESCE(m."CCDMS1", '')) AS credit_card_code,
                TRIM(COALESCE(m."GPSMS1", '')) AS reference_person,
                TRIM(COALESCE(m."RPSMS1", '')) AS reference_relation,
                TRIM(COALESCE(m."VA1MS1", '')) AS reference_address1,
                TRIM(COALESCE(m."VA2MS1", '')) AS reference_address2,
                TRIM(COALESCE(m."VPHMS1", '')) AS reference_phone,

                TRIM(COALESCE(e."CDNEC1", '')) AS id_card_tax_no
            FROM iszdta."BIKMS1" m
            LEFT JOIN iszdta."BIKEC1" e
              ON TRIM(COALESCE(e."CMPEC1", '')) = TRIM(COALESCE(m."CMPMS1", ''))
             AND TRIM(COALESCE(e."DIVEC1", '')) = TRIM(COALESCE(m."DIVMS1", ''))
             AND TRIM(COALESCE(e."ETYEC1", '')) = TRIM(COALESCE(m."ETYMS1", ''))
             AND e."EPNEC1" = m."EPNMS1"
             AND (TRIM(COALESCE(e."CDCEC1", '')) = '001' OR e."CDCEC1" IS NULL)
            WHERE TRIM(COALESCE(m."CMPMS1", '')) = :cmp
              AND TRIM(COALESCE(m."DIVMS1", '')) = :div
              AND TRIM(COALESCE(m."ETYMS1", '')) = :ety
              AND m."EPNMS1" = :epn
        """)
        row = db.execute(sql, {"epn": epn, "cmp": cmp_val, "div": div_val, "ety": ety_val}).mappings().first()
        if row:
            data = dict(row)
            prefix_map = {"1": "นาย", "2": "นาง", "3": "น.ส.", "4": "บจก.", "5": "หจก."}
            p_label = prefix_map.get(data["prefix"], "")
            data["guarantor_name"] = f"{p_label}{data['first_name']} {data['last_name']}".strip()
            data["guarantor_name_eng"] = ""
            data["birth_date"] = format_birth_date_as400(data["birth_date_raw"])
            data["spouse_birth_date"] = format_birth_date_as400(data["spouse_birth_date_raw"])
            data["hire_date"] = format_birth_date_as400(data["hire_date_raw"])
            data["residence_start_date"] = format_birth_date_as400(data["residence_start_date_raw"])
            for f_col in ("salary", "bonus", "other_income", "expenses", "spouse_income", "monthly_rent", "monthly_installment"):
                data[f_col] = float(data.get(f_col) or 0.0)

            cards_sql = text("""
                SELECT
                    COALESCE(NULLIF(TRIM(e."STSEC1"), ''), 'A') AS status,
                    TRIM(COALESCE(e."CDCEC1", '001')) AS card_code,
                    COALESCE(TRIM(c."TNMCDE"), 'บัตรประจำตัวประชาชน') AS card_type_name,
                    TRIM(COALESCE(e."CDNEC1", '')) AS card_no,
                    e."ISDEC1" AS issue_date_raw,
                    e."EPDEC1" AS expire_date_raw,
                    TRIM(COALESCE(e."ISWEC1", '')) AS issue_place
                FROM iszdta."BIKEC1" e
                LEFT JOIN iszdta."BIKCDE" c
                  ON TRIM(c."FMTCDE") = '1'
                 AND TRIM(c."CIDCDE") = 'CR'
                 AND TRIM(c."CNOCDE") = TRIM(e."CDCEC1")
                WHERE TRIM(COALESCE(e."CMPEC1", '')) = :cmp
                  AND TRIM(COALESCE(e."DIVEC1", '')) = :div
                  AND TRIM(COALESCE(e."ETYEC1", '')) = :ety
                  AND e."EPNEC1" = :epn
                ORDER BY e."CDCEC1" ASC
            """)
            card_rows = db.execute(cards_sql, {"epn": epn, "cmp": cmp_val, "div": div_val, "ety": ety_val}).mappings().fetchall()
            data["id_cards"] = [
                {
                    "seq": idx + 1,
                    "status": cr["status"],
                    "card_code": cr["card_code"],
                    "card_type_name": cr["card_type_name"],
                    "card_no": cr["card_no"],
                    "issue_date": _format_card_date_6(cr["issue_date_raw"]),
                    "expire_date": _format_card_date_6(cr["expire_date_raw"]),
                    "issue_place": cr["issue_place"],
                }
                for idx, cr in enumerate(card_rows)
            ]
            return data

    # Fallback Corporate Guarantor from BIKCM3
    if name:
        sql_cm3 = text("""
            SELECT 
                COALESCE(NULLIF(TRIM(g."STSCM3"), ''), 'A') AS status,
                '2' AS guarantor_type,
                TRIM(COALESCE(g."TIDCM3", g."TNMCM3")) AS guarantor_code,
                TRIM(COALESCE(g."CMPCM3", '99')) AS company_code,
                TRIM(COALESCE(g."BRNCM3", '00')) AS branch_code,
                '4' AS prefix,
                TRIM(g."TNMCM3") AS first_name,
                '' AS last_name,
                TRIM(g."TNMCM3") AS guarantor_name,
                TRIM(COALESCE(g."ENMCM3", '')) AS guarantor_name_eng,
                TRIM(COALESCE(g."TA1CM3", '')) AS address_line1,
                TRIM(COALESCE(g."TA2CM3", '')) AS address_line2,
                TRIM(COALESCE(g."TIDCM3", '')) AS id_card_tax_no,
                '' AS telephone,
                '' AS occupation
            FROM iszdta."BIKCM3" g
            WHERE TRIM(COALESCE(g."CMPCM3", '')) = :cmp
              AND TRIM(COALESCE(g."BRNCM3", '')) = :div
              AND TRIM(g."TNMCM3") = :name
            LIMIT 1
        """)
        row_cm3 = db.execute(sql_cm3, {"cmp": cmp_val, "div": div_val, "name": name.strip()}).mappings().first()
        if row_cm3:
            d = dict(row_cm3)
            d["id_cards"] = []
            return d

    raise HTTPException(status_code=404, detail="ไม่พบข้อมูลผู้ค้ำประกัน")


@router.get("/guarantors")
def list_car_guarantors(
    search: Optional[str] = Query(None, description="Search Guarantor Name, Address, Tax ID"),
    guarantor_type: Optional[str] = Query("ALL", description="Guarantor type (1=Individual, 2=Corporate)"),
    status: Optional[str] = Query("ALL", description="Status filter (ALL, A, I)"),
    company_code: str = Query("99", description="Company code"),
    branch_code: str = Query("00", description="Branch code"),
    limit: int = Query(200, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """List Guarantors for Car Sales (CRM120, CRR120 - BIKCM3 + BIKMS1 + BIKEC1)"""
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if company_code and company_code != "ALL":
        conditions.append("(sub.company_code = :cmp OR sub.company_code = '')")
        params["cmp"] = company_code.strip()

    if branch_code and branch_code != "ALL":
        conditions.append("(sub.branch_code = :brn OR sub.branch_code = '')")
        params["brn"] = branch_code.strip()

    if search:
        s = f"%{search.strip()}%"
        conditions.append("""
            (sub.guarantor_code ILIKE :s
             OR sub.guarantor_name ILIKE :s 
             OR sub.guarantor_name_eng ILIKE :s 
             OR sub.address_line1 ILIKE :s 
             OR sub.id_card_tax_no ILIKE :s 
             OR sub.telephone ILIKE :s)
        """)
        params["s"] = s

    if guarantor_type and guarantor_type != "ALL":
        conditions.append("sub.guarantor_type = :gtype")
        params["gtype"] = guarantor_type

    if status and status != "ALL":
        conditions.append("sub.status = :st")
        params["st"] = status

    where_clause = " AND ".join(conditions)

    cte_sql = """
        WITH all_guar AS (
            SELECT 
                COALESCE(NULLIF(TRIM(m."STSMS1"), ''), 'A') AS status,
                COALESCE(NULLIF(TRIM(m."ETYMS1"), ''), '1') AS guarantor_type,
                CAST(m."EPNMS1" AS INTEGER)::text AS guarantor_code,
                TRIM(COALESCE(m."CMPMS1", '99')) AS company_code,
                TRIM(COALESCE(m."DIVMS1", '00')) AS branch_code,
                TRIM(COALESCE(m."PREMS1", '1')) AS prefix,
                TRIM(COALESCE(m."FNMMS1", '')) AS first_name,
                TRIM(COALESCE(m."LNMMS1", '')) AS last_name,
                CONCAT(
                    CASE WHEN TRIM(m."PREMS1") = '1' THEN 'นาย' 
                         WHEN TRIM(m."PREMS1") = '2' THEN 'นาง' 
                         WHEN TRIM(m."PREMS1") = '3' THEN 'น.ส.' 
                         ELSE '' END,
                    TRIM(COALESCE(m."FNMMS1", '')), ' ', TRIM(COALESCE(m."LNMMS1", ''))
                ) AS guarantor_name,
                '' AS guarantor_name_eng,
                TRIM(COALESCE(m."AD1MS1", '')) AS address_line1,
                TRIM(COALESCE(m."AD2MS1", '')) AS address_line2,
                TRIM(COALESCE(e."CDNEC1", '')) AS id_card_tax_no,
                TRIM(COALESCE(m."PHNMS1", '')) AS telephone,
                TRIM(COALESCE(m."BUSMS1", '')) AS occupation
            FROM iszdta."BIKMS1" m
            LEFT JOIN iszdta."BIKEC1" e
              ON TRIM(COALESCE(e."CMPEC1", '')) = TRIM(COALESCE(m."CMPMS1", ''))
             AND TRIM(COALESCE(e."DIVEC1", '')) = TRIM(COALESCE(m."DIVMS1", ''))
             AND TRIM(COALESCE(e."ETYEC1", '')) = TRIM(COALESCE(m."ETYMS1", ''))
             AND e."EPNEC1" = m."EPNMS1"
             AND (TRIM(COALESCE(e."CDCEC1", '')) = '001' OR e."CDCEC1" IS NULL)
            WHERE m."FNMMS1" IS NOT NULL

            UNION ALL

            SELECT 
                COALESCE(NULLIF(TRIM(g."STSCM3"), ''), 'A') AS status,
                '2' AS guarantor_type,
                TRIM(COALESCE(NULLIF(TRIM(g."TIDCM3"), ''), g."TNMCM3")) AS guarantor_code,
                TRIM(COALESCE(g."CMPCM3", '99')) AS company_code,
                TRIM(COALESCE(g."BRNCM3", '00')) AS branch_code,
                '4' AS prefix,
                TRIM(g."TNMCM3") AS first_name,
                '' AS last_name,
                TRIM(g."TNMCM3") AS guarantor_name,
                TRIM(COALESCE(g."ENMCM3", '')) AS guarantor_name_eng,
                TRIM(COALESCE(g."TA1CM3", '')) AS address_line1,
                TRIM(COALESCE(g."TA2CM3", '')) AS address_line2,
                TRIM(COALESCE(g."TIDCM3", '')) AS id_card_tax_no,
                '' AS telephone,
                '' AS occupation
            FROM iszdta."BIKCM3" g
            WHERE g."TNMCM3" IS NOT NULL
        )
    """

    sql_count = text(f"{cte_sql} SELECT COUNT(*) FROM all_guar sub WHERE {where_clause}")
    total = db.execute(sql_count, params).scalar() or 0

    sql = text(f"""
        {cte_sql}
        SELECT * FROM all_guar sub
        WHERE {where_clause}
        ORDER BY sub.guarantor_type ASC, LPAD(COALESCE(sub.guarantor_code, ''), 10, '0') DESC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    for r in rows:
        it = dict(r)
        it["guarantor_type_label"] = "บุคคลทั่วไป" if it["guarantor_type"] == "1" else "นิติบุคคล"
        items.append(it)

    return {
        "total": total,
        "items": items,
        "limit": limit,
        "offset": offset,
    }


def _save_guarantor_id_cards(
    db: Session,
    epn: int,
    entity_type: str,
    company_code: str,
    branch_code: str,
    primary_id_card: Optional[str],
    id_cards: List[CarIdCardItem],
    upd_date: int,
    upd_time: int,
):
    """Save or replace BIKEC1 records for CRM120 Screen 4 (ACPIDF / IDFSFL)"""
    cards_to_save: List[CarIdCardItem] = list(id_cards or [])
    if primary_id_card and primary_id_card.strip():
        has_001 = any(c.card_code == "001" for c in cards_to_save)
        if not has_001:
            cards_to_save.insert(0, CarIdCardItem(
                seq=1,
                card_code="001",
                card_no=primary_id_card.strip(),
            ))
        else:
            for c in cards_to_save:
                if c.card_code == "001" and not c.card_no:
                    c.card_no = primary_id_card.strip()

    if id_cards is not None and len(cards_to_save) > 0:
        cmp_val = (company_code or "99").strip()[:2]
        div_val = (branch_code or "00").strip()[:2]
        ety_val = (entity_type or "1").strip()[:1]
        db.execute(
            text("""
                DELETE FROM iszdta."BIKEC1"
                WHERE TRIM(COALESCE("CMPEC1", '')) = :cmp
                  AND TRIM(COALESCE("DIVEC1", '')) = :div
                  AND TRIM(COALESCE("ETYEC1", '')) = :ety
                  AND "EPNEC1" = :epn
            """),
            {"cmp": cmp_val, "div": div_val, "ety": ety_val, "epn": epn},
        )
        for c in cards_to_save:
            if not c.card_no or not c.card_no.strip():
                continue
            db.execute(text("""
                INSERT INTO iszdta."BIKEC1" (
                    "STSEC1", "ETYEC1", "EPNEC1", "CDCEC1", "CDNEC1",
                    "ISDEC1", "EPDEC1", "ISWEC1",
                    "CMPEC1", "DIVEC1", "UPDEC1", "UPTEC1", "USREC1"
                ) VALUES (
                    :status, :ety, :epn, :cdc, :cdn,
                    :isd, :epd, :isw,
                    :cmp, :div, :upd_date, :upd_time, 'WEBUSER'
                )
            """), {
                "status": (c.status or "A").strip()[:1] or "A",
                "ety": ety_val,
                "epn": epn,
                "cdc": (c.card_code or "001").strip()[:3],
                "cdn": c.card_no.strip()[:15],
                "isd": _parse_card_date_6(c.issue_date),
                "epd": _parse_card_date_6(c.expire_date),
                "isw": (c.issue_place or "")[:40],
                "cmp": cmp_val,
                "div": div_val,
                "upd_date": upd_date,
                "upd_time": upd_time,
            })


@router.post("/guarantors")
def create_car_guarantor(
    req: CarGuarantorSaveRequest,
    db: Session = Depends(get_db),
):
    """Create or Update Guarantor Profile (CRM120 - All 6 Screens of BIKMS1 + BIKEC1 or BIKCM3)"""
    fname = (req.first_name or "").strip()
    lname = (req.last_name or "").strip()
    full_gname = (req.guarantor_name or f"{fname} {lname}").strip()
    if not full_gname and not fname:
        raise HTTPException(status_code=400, detail="กรุณาระบุชื่อผู้ค้ำประกัน")

    target_name = (req.original_name or full_gname).strip()

    # Check if this is an existing corporate record in BIKCM3 and no numeric EPNMS1 is used
    is_cm3_only = (
        req.guarantor_type == "2"
        and not (req.guarantor_code and req.guarantor_code.strip().isdigit() and len(req.guarantor_code.strip()) <= 6)
    )

    cmp_val = (req.company_code or "99").strip()[:2]
    div_val = (req.branch_code or "00").strip()[:2]
    ety_val = (req.guarantor_type or "1").strip()[:1]
    norm_status = (req.status or "A").strip()[:1].upper() or "A"

    if is_cm3_only:
        chk = db.execute(
            text("""
                SELECT 1 FROM iszdta."BIKCM3"
                WHERE TRIM(COALESCE("CMPCM3", '')) = :cmp
                  AND TRIM(COALESCE("BRNCM3", '')) = :brn
                  AND TRIM("TNMCM3") = :name
            """),
            {"cmp": cmp_val, "brn": div_val, "name": target_name},
        ).fetchone()
        if chk:
            db.execute(text("""
                UPDATE iszdta."BIKCM3" SET
                    "STSCM3" = :status,
                    "CMPCM3" = :cmp,
                    "BRNCM3" = :brn,
                    "TNMCM3" = :name,
                    "ENMCM3" = :eng,
                    "TA1CM3" = :addr1,
                    "TA2CM3" = :addr2,
                    "TIDCM3" = :tid
                WHERE TRIM(COALESCE("CMPCM3", '')) = :cmp
                  AND TRIM(COALESCE("BRNCM3", '')) = :brn
                  AND TRIM("TNMCM3") = :target_name
            """), {
                "status": norm_status,
                "cmp": cmp_val,
                "brn": div_val,
                "name": full_gname,
                "eng": req.guarantor_name_eng or "",
                "addr1": req.address_line1 or "",
                "addr2": req.address_line2 or "",
                "tid": req.id_card_tax_no or "",
                "target_name": target_name,
            })
        else:
            db.execute(text("""
                INSERT INTO iszdta."BIKCM3" (
                    "STSCM3", "CMPCM3", "BRNCM3", "TNMCM3", "ENMCM3",
                    "TA1CM3", "TA2CM3", "TIDCM3"
                ) VALUES (
                    :status, :cmp, :brn, :name, :eng,
                    :addr1, :addr2, :tid
                )
            """), {
                "status": norm_status,
                "cmp": cmp_val,
                "brn": div_val,
                "name": full_gname,
                "eng": req.guarantor_name_eng or "",
                "addr1": req.address_line1 or "",
                "addr2": req.address_line2 or "",
                "tid": req.id_card_tax_no or "",
            })
    else:
        # BIKMS1 + BIKEC1 (AS/400 CRM120 6-Screen Architecture)
        if not fname:
            clean_name = full_gname
            for pfx in ("นาย", "นางสาว", "น.ส.", "นาง"):
                if clean_name.startswith(pfx):
                    clean_name = clean_name[len(pfx):].strip()
                    break
            name_parts = clean_name.split(" ", 1)
            fname = name_parts[0]
            lname = name_parts[1] if len(name_parts) > 1 else ""

        b_num = parse_birth_date_to_as400(req.birth_date)
        cbn_num = parse_birth_date_to_as400(req.spouse_birth_date)
        hdt_num = parse_birth_date_to_as400(req.hire_date)
        rdt_num = parse_birth_date_to_as400(req.residence_start_date)
        now = datetime.datetime.now()
        upd_date = int(now.strftime("%y%m%d"))
        upd_time = int(now.strftime("%H%M%S"))
        bus_val = (req.business_type or req.occupation or "").strip()[:2]
        pbt_num = int(str(req.occupation_code).strip()) if req.occupation_code and str(req.occupation_code).strip().isdigit() else 0

        existing_epn = None
        if req.guarantor_code and req.guarantor_code.strip().isdigit():
            chk_ms1 = db.execute(
                text("""
                    SELECT "EPNMS1" FROM iszdta."BIKMS1"
                    WHERE TRIM(COALESCE("CMPMS1", '')) = :cmp
                      AND TRIM(COALESCE("DIVMS1", '')) = :div
                      AND TRIM(COALESCE("ETYMS1", '')) = :ety
                      AND "EPNMS1" = :epn
                """),
                {"cmp": cmp_val, "div": div_val, "ety": ety_val, "epn": int(req.guarantor_code.strip())},
            ).scalar()
            if chk_ms1 is not None:
                existing_epn = int(chk_ms1)

        if existing_epn is not None:
            epn = existing_epn
            db.execute(text("""
                UPDATE iszdta."BIKMS1" SET
                    "STSMS1" = :status,
                    "ETYMS1" = :guarantor_type,
                    "PREMS1" = :prefix,
                    "FNMMS1" = :fname,
                    "LNMMS1" = :lname,
                    "SEXMS1" = :gender,
                    "SSMMS1" = :marital_status,
                    "BRNMS1" = :birth_date,
                    "NTNMS1" = :nationality,
                    "NTVMS1" = :race,
                    "RELMS1" = :religion,
                    "CUSMS1" = :customer_status,
                    "AD1MS1" = :addr1,
                    "AD2MS1" = :addr2,
                    "ZIPMS1" = :reg_zipcode,
                    "PHNMS1" = :phone,
                    "CPNMS1" = :spouse_first_name,
                    "CPSMS1" = :spouse_last_name,
                    "CBNMS1" = :spouse_birth_date,
                    "CPWMS1" = :spouse_working,
                    "CINMS1" = :spouse_income,
                    "ECHMS1" = :children_studying,
                    "ENCMS1" = :children_not_studying,
                    "HTPMS1" = :employment_type,
                    "PBTMS1" = :occupation_code,
                    "PSTMS1" = :position,
                    "BUSMS1" = :business_type,
                    "SALMS1" = :salary,
                    "BONMS1" = :bonus,
                    "OTHMS1" = :other_income,
                    "EXPMS1" = :expenses,
                    "PCMMS1" = :workplace_name,
                    "PA1MS1" = :workplace_address1,
                    "PA2MS1" = :workplace_address2,
                    "PZPMS1" = :workplace_zipcode,
                    "PTLMS1" = :workplace_phone,
                    "HDTMS1" = :hire_date,
                    "RA1MS1" = :cur_address1,
                    "RA2MS1" = :cur_address2,
                    "RZPMS1" = :cur_zipcode,
                    "RTLMS1" = :cur_phone,
                    "RDTMS1" = :residence_start_date,
                    "RTPMS1" = :residence_status,
                    "RATMS1" = :monthly_rent,
                    "DA1MS1" = :doc_address1,
                    "DA2MS1" = :doc_address2,
                    "DZPMS1" = :doc_zipcode,
                    "DTLMS1" = :doc_phone,
                    "VUSMS1" = :vehicle_purpose,
                    "BRDMS1" = :vehicle_brand,
                    "LESMS1" = :leasing_company,
                    "LATMS1" = :monthly_installment,
                    "CCDMS1" = :credit_card_code,
                    "GPSMS1" = :reference_person,
                    "RPSMS1" = :reference_relation,
                    "VA1MS1" = :reference_address1,
                    "VA2MS1" = :reference_address2,
                    "VPHMS1" = :reference_phone,
                    "UPDMS1" = :upd_date,
                    "UPTMS1" = :upd_time,
                    "USRMS1" = 'WEBUSER'
                WHERE TRIM(COALESCE("CMPMS1", '')) = :cmp
                  AND TRIM(COALESCE("DIVMS1", '')) = :div
                  AND TRIM(COALESCE("ETYMS1", '')) = :ety
                  AND "EPNMS1" = :epn
            """), {
                "status": norm_status,
                "guarantor_type": ety_val,
                "prefix": (req.prefix or "1").strip()[:1],
                "fname": fname[:15],
                "lname": lname[:25],
                "gender": (req.gender or "M")[:1],
                "marital_status": (req.marital_status or "S")[:1],
                "birth_date": b_num,
                "nationality": (req.nationality or "THA").strip()[:3],
                "race": (req.race or req.nationality or "THA").strip()[:3],
                "religion": (req.religion or "001").strip()[:3],
                "customer_status": (req.customer_status or "01").strip()[:2],
                "addr1": (req.address_line1 or "")[:35],
                "addr2": (req.address_line2 or "")[:35],
                "reg_zipcode": (req.reg_zipcode or "")[:5],
                "phone": (req.telephone or "")[:15],
                "spouse_first_name": (req.spouse_first_name or "")[:15],
                "spouse_last_name": (req.spouse_last_name or "")[:25],
                "spouse_birth_date": cbn_num,
                "spouse_working": (req.spouse_working or "Y")[:1],
                "spouse_income": req.spouse_income or 0.0,
                "children_studying": req.children_studying or 0,
                "children_not_studying": req.children_not_studying or 0,
                "employment_type": (req.employment_type or "P")[:1],
                "occupation_code": pbt_num,
                "position": (req.position or "")[:3],
                "business_type": bus_val,
                "salary": req.salary or 0.0,
                "bonus": req.bonus or 0.0,
                "other_income": req.other_income or 0.0,
                "expenses": req.expenses or 0.0,
                "workplace_name": (req.workplace_name or "")[:30],
                "workplace_address1": (req.workplace_address1 or "")[:35],
                "workplace_address2": (req.workplace_address2 or "")[:35],
                "workplace_zipcode": (req.workplace_zipcode or "")[:5],
                "workplace_phone": (req.workplace_phone or "")[:15],
                "hire_date": hdt_num,
                "cur_address1": (req.cur_address1 or "")[:35],
                "cur_address2": (req.cur_address2 or "")[:35],
                "cur_zipcode": (req.cur_zipcode or "")[:5],
                "cur_phone": (req.cur_phone or "")[:15],
                "residence_start_date": rdt_num,
                "residence_status": (req.residence_status or "1")[:1],
                "monthly_rent": req.monthly_rent or 0.0,
                "doc_address1": (req.doc_address1 or "")[:35],
                "doc_address2": (req.doc_address2 or "")[:35],
                "doc_zipcode": (req.doc_zipcode or "")[:5],
                "doc_phone": (req.doc_phone or "")[:15],
                "vehicle_purpose": (req.vehicle_purpose or "").strip()[:2],
                "vehicle_brand": (req.vehicle_brand or "").strip()[:2],
                "leasing_company": (req.leasing_company or "")[:30],
                "monthly_installment": req.monthly_installment or 0.0,
                "credit_card_code": (req.credit_card_code or "").strip()[:3],
                "reference_person": (req.reference_person or "")[:40],
                "reference_relation": (req.reference_relation or "").strip()[:2],
                "reference_address1": (req.reference_address1 or "")[:35],
                "reference_address2": (req.reference_address2 or "")[:35],
                "reference_phone": (req.reference_phone or "")[:15],
                "upd_date": upd_date,
                "upd_time": upd_time,
                "cmp": cmp_val,
                "div": div_val,
                "ety": ety_val,
                "epn": epn,
            })
        else:
            if req.guarantor_code and req.guarantor_code.strip().isdigit():
                epn = int(req.guarantor_code.strip())
            else:
                epn = get_next_epn_gpn_from_biknb1(
                    db,
                    company=req.company_code or "99",
                    branch=req.branch_code or "00",
                    dcd="GPN",
                    commit_update=True,
                )
            db.execute(text("""
                INSERT INTO iszdta."BIKMS1" (
                    "STSMS1", "ETYMS1", "EPNMS1", "PREMS1", "FNMMS1", "LNMMS1",
                    "CMPMS1", "DIVMS1", "SEXMS1", "SSMMS1", "BRNMS1", "NTNMS1", "NTVMS1", "RELMS1", "CUSMS1",
                    "AD1MS1", "AD2MS1", "ZIPMS1", "PHNMS1",
                    "CPNMS1", "CPSMS1", "CBNMS1", "CPWMS1", "CINMS1", "ECHMS1", "ENCMS1",
                    "HTPMS1", "PBTMS1", "PSTMS1", "BUSMS1",
                    "SALMS1", "BONMS1", "OTHMS1", "EXPMS1",
                    "PCMMS1", "PA1MS1", "PA2MS1", "PZPMS1", "PTLMS1", "HDTMS1",
                    "RA1MS1", "RA2MS1", "RZPMS1", "RTLMS1", "RDTMS1", "RTPMS1", "RATMS1",
                    "DA1MS1", "DA2MS1", "DZPMS1", "DTLMS1",
                    "VUSMS1", "BRDMS1", "LESMS1", "LATMS1", "CCDMS1",
                    "GPSMS1", "RPSMS1", "VA1MS1", "VA2MS1", "VPHMS1",
                    "UPDMS1", "UPTMS1", "USRMS1"
                ) VALUES (
                    :status, :guarantor_type, :epn, :prefix, :fname, :lname,
                    :cmp, :brn, :gender, :marital_status, :birth_date, :nationality, :race, :religion, :customer_status,
                    :addr1, :addr2, :reg_zipcode, :phone,
                    :spouse_first_name, :spouse_last_name, :spouse_birth_date, :spouse_working, :spouse_income, :children_studying, :children_not_studying,
                    :employment_type, :occupation_code, :position, :business_type,
                    :salary, :bonus, :other_income, :expenses,
                    :workplace_name, :workplace_address1, :workplace_address2, :workplace_zipcode, :workplace_phone, :hire_date,
                    :cur_address1, :cur_address2, :cur_zipcode, :cur_phone, :residence_start_date, :residence_status, :monthly_rent,
                    :doc_address1, :doc_address2, :doc_zipcode, :doc_phone,
                    :vehicle_purpose, :vehicle_brand, :leasing_company, :monthly_installment, :credit_card_code,
                    :reference_person, :reference_relation, :reference_address1, :reference_address2, :reference_phone,
                    :upd_date, :upd_time, 'WEBUSER'
                )
            """), {
                "status": (req.status or "A")[:1],
                "guarantor_type": (req.guarantor_type or "1")[:1],
                "epn": epn,
                "prefix": (req.prefix or "1").strip()[:1],
                "fname": fname[:15],
                "lname": lname[:25],
                "cmp": (req.company_code or "99")[:2],
                "brn": (req.branch_code or "00")[:2],
                "gender": (req.gender or "M")[:1],
                "marital_status": (req.marital_status or "S")[:1],
                "birth_date": b_num,
                "nationality": (req.nationality or "THA").strip()[:3],
                "race": (req.race or req.nationality or "THA").strip()[:3],
                "religion": (req.religion or "001").strip()[:3],
                "customer_status": (req.customer_status or "01").strip()[:2],
                "addr1": (req.address_line1 or "")[:35],
                "addr2": (req.address_line2 or "")[:35],
                "reg_zipcode": (req.reg_zipcode or "")[:5],
                "phone": (req.telephone or "")[:15],
                "spouse_first_name": (req.spouse_first_name or "")[:15],
                "spouse_last_name": (req.spouse_last_name or "")[:25],
                "spouse_birth_date": cbn_num,
                "spouse_working": (req.spouse_working or "Y")[:1],
                "spouse_income": req.spouse_income or 0.0,
                "children_studying": req.children_studying or 0,
                "children_not_studying": req.children_not_studying or 0,
                "employment_type": (req.employment_type or "P")[:1],
                "occupation_code": pbt_num,
                "position": (req.position or "")[:3],
                "business_type": bus_val,
                "salary": req.salary or 0.0,
                "bonus": req.bonus or 0.0,
                "other_income": req.other_income or 0.0,
                "expenses": req.expenses or 0.0,
                "workplace_name": (req.workplace_name or "")[:30],
                "workplace_address1": (req.workplace_address1 or "")[:35],
                "workplace_address2": (req.workplace_address2 or "")[:35],
                "workplace_zipcode": (req.workplace_zipcode or "")[:5],
                "workplace_phone": (req.workplace_phone or "")[:15],
                "hire_date": hdt_num,
                "cur_address1": (req.cur_address1 or "")[:35],
                "cur_address2": (req.cur_address2 or "")[:35],
                "cur_zipcode": (req.cur_zipcode or "")[:5],
                "cur_phone": (req.cur_phone or "")[:15],
                "residence_start_date": rdt_num,
                "residence_status": (req.residence_status or "1")[:1],
                "monthly_rent": req.monthly_rent or 0.0,
                "doc_address1": (req.doc_address1 or "")[:35],
                "doc_address2": (req.doc_address2 or "")[:35],
                "doc_zipcode": (req.doc_zipcode or "")[:5],
                "doc_phone": (req.doc_phone or "")[:15],
                "vehicle_purpose": (req.vehicle_purpose or "").strip()[:2],
                "vehicle_brand": (req.vehicle_brand or "").strip()[:2],
                "leasing_company": (req.leasing_company or "")[:30],
                "monthly_installment": req.monthly_installment or 0.0,
                "credit_card_code": (req.credit_card_code or "").strip()[:3],
                "reference_person": (req.reference_person or "")[:40],
                "reference_relation": (req.reference_relation or "").strip()[:2],
                "reference_address1": (req.reference_address1 or "")[:35],
                "reference_address2": (req.reference_address2 or "")[:35],
                "reference_phone": (req.reference_phone or "")[:15],
                "upd_date": upd_date,
                "upd_time": upd_time,
            })

        _save_guarantor_id_cards(
            db=db,
            epn=epn,
            entity_type=req.guarantor_type,
            company_code=req.company_code,
            branch_code=req.branch_code,
            primary_id_card=req.id_card_tax_no,
            id_cards=req.id_cards,
            upd_date=upd_date,
            upd_time=upd_time,
        )

    db.commit()
    return {"success": True, "message": f"บันทึกผู้ค้ำประกัน {full_gname} เรียบร้อยแล้ว"}


@router.put("/guarantors")
def update_car_guarantor(
    req: CarGuarantorSaveRequest,
    db: Session = Depends(get_db),
):
    """Update Guarantor Profile (CRM120 - BIKCM3 or BIKMS1)"""
    return create_car_guarantor(req, db)


@router.delete("/guarantors")
def delete_car_guarantor(
    name: str = Query(..., description="Guarantor Name or Code to toggle status"),
    code: Optional[str] = Query(None, description="Guarantor Code (EPNMS1)"),
    guarantor_type: Optional[str] = Query(None, description="1=Individual (BIKMS1), 2=Corporate (BIKCM3)"),
    company_code: str = Query("99", description="Company code (CMPMS1 / CMPCM3)"),
    branch_code: str = Query("00", description="Branch code (DIVMS1 / BRNCM3)"),
    db: Session = Depends(get_db),
):
    """Toggle status of Guarantor (CRM120)"""
    cmp_val = (company_code or "99").strip()[:2]
    div_val = (branch_code or "00").strip()[:2]
    if guarantor_type in (None, "", "2"):
        row_cm3 = db.execute(
            text("""
                SELECT COALESCE(NULLIF(TRIM("STSCM3"), ''), 'A')
                FROM iszdta."BIKCM3"
                WHERE TRIM(COALESCE("CMPCM3", '')) = :cmp
                  AND TRIM(COALESCE("BRNCM3", '')) = :brn
                  AND TRIM("TNMCM3") = :name
            """),
            {"cmp": cmp_val, "brn": div_val, "name": name.strip()},
        ).fetchone()
        if row_cm3 is not None:
            cur_st = (row_cm3[0] or "A").strip().upper() or "A"
            new_st = "I" if cur_st == "A" else "A"
            db.execute(
                text("""
                    UPDATE iszdta."BIKCM3"
                    SET "STSCM3" = :st
                    WHERE TRIM(COALESCE("CMPCM3", '')) = :cmp
                      AND TRIM(COALESCE("BRNCM3", '')) = :brn
                      AND TRIM("TNMCM3") = :name
                """),
                {"st": new_st, "cmp": cmp_val, "brn": div_val, "name": name.strip()},
            )
            db.commit()
            return {"success": True, "message": "ปรับปรุงสถานะผู้ค้ำประกันเรียบร้อยแล้ว", "new_status": new_st}

    if code and code.strip().isdigit() and guarantor_type in (None, "", "1"):
        epn = int(code.strip())
        ety_val = (guarantor_type or "1").strip()[:1]
        row_ms1 = db.execute(
            text("""
                SELECT COALESCE(NULLIF(TRIM("STSMS1"), ''), 'A')
                FROM iszdta."BIKMS1"
                WHERE TRIM(COALESCE("CMPMS1", '')) = :cmp
                  AND TRIM(COALESCE("DIVMS1", '')) = :div
                  AND TRIM(COALESCE("ETYMS1", '')) = :ety
                  AND "EPNMS1" = :epn
            """),
            {"cmp": cmp_val, "div": div_val, "ety": ety_val, "epn": epn},
        ).fetchone()
        if row_ms1 is not None:
            cur_st = (row_ms1[0] or "A").strip().upper() or "A"
            new_st = "I" if cur_st == "A" else "A"
            db.execute(
                text("""
                    UPDATE iszdta."BIKMS1"
                    SET "STSMS1" = :st
                    WHERE TRIM(COALESCE("CMPMS1", '')) = :cmp
                      AND TRIM(COALESCE("DIVMS1", '')) = :div
                      AND TRIM(COALESCE("ETYMS1", '')) = :ety
                      AND "EPNMS1" = :epn
                """),
                {"st": new_st, "cmp": cmp_val, "div": div_val, "ety": ety_val, "epn": epn},
            )
            db.commit()
            return {"success": True, "message": "ปรับปรุงสถานะผู้ค้ำประกันเรียบร้อยแล้ว", "new_status": new_st}

    raise HTTPException(status_code=404, detail="ไม่พบข้อมูลผู้ค้ำประกัน")



@router.get("/accessories")
def list_car_accessories(
    search: Optional[str] = Query(None, description="Search Order No, Customer, Chassis"),
    doc_type: Optional[str] = Query(None, description="Filter by Document Type: ALL, 503, 502, 504"),
    status: Optional[str] = Query(None, description="Filter by Status: ALL, A (Pending), P (Approved), C (Cancelled)"),
    from_date: Optional[str] = Query(None, description="Filter from date (DD/MM/YY or YYYY-MM-DD)"),
    to_date: Optional[str] = Query(None, description="Filter to date (DD/MM/YY or YYYY-MM-DD)"),
    limit: int = Query(200, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """List Car Accessories, Installation Orders & P.O. (CRM250 / BIKAM4)"""
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if doc_type and doc_type != "ALL":
        conditions.append('TRIM(a."DCDAM4") = :doc_type')
        params["doc_type"] = doc_type.strip()

    if status and status != "ALL":
        st = status.strip().upper()
        if st == "A":
            conditions.append('(a."STSAM4" = \'A\' OR a."STSAM4" IS NULL OR a."STSAM4" = \'\')')
        elif st == "P":
            conditions.append('a."STSAM4" = \'P\'')
        elif st == "C":
            conditions.append('a."STSAM4" = \'C\'')

    f_date = parse_date_to_as400(from_date)
    if f_date:
        conditions.append('a."IDTAM4" >= :f_date')
        params["f_date"] = f_date

    t_date = parse_date_to_as400(to_date)
    if t_date:
        conditions.append('a."IDTAM4" <= :t_date')
        params["t_date"] = t_date

    if search:
        s = f"%{search.strip()}%"
        conditions.append("""
            (CAST(a."DNOAM4" AS TEXT) ILIKE :s 
             OR CAST(a."ORDAM4" AS TEXT) ILIKE :s 
             OR a."CNOAM4" ILIKE :s 
             OR c."TNMCM1" ILIKE :s 
             OR a."SERAM4" ILIKE :s 
             OR a."DTLAM4" ILIKE :s)
        """)
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f"""
        SELECT COUNT(*) as total_count, COALESCE(SUM(a."AMTAM4"), 0) as total_amount
        FROM iszdta."BIKAM4" a
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(a."CNOAM4") = TRIM(c."CNOCM1")
        WHERE {where_clause}
    """)
    totals = db.execute(sql_count, params).mappings().first()
    total = totals["total_count"] if totals else 0
    total_amount = float(totals["total_amount"]) if totals else 0.0

    sql = text(f"""
        SELECT 
            COALESCE(a."STSAM4", 'A') AS status,
            a."DNOAM4" AS doc_no,
            a."DCDAM4" AS doc_code,
            a."ORDAM4" AS booking_order_no,
            TRIM(a."CNOAM4") AS customer_code,
            COALESCE(TRIM(c."TNMCM1"), 'ลูกค้าทั่วไป (' || TRIM(a."CNOAM4") || ')') AS customer_name,
            TRIM(a."CMPAM4") AS company_code,
            TRIM(a."BRNAM4") AS branch_code,
            TRIM(a."DEPAM4") AS department_code,
            a."IDTAM4" AS install_date,
            a."INVAM4" AS invoice_no,
            TRIM(a."SERAM4") AS chassis_no,
            COALESCE(a."AMTAM4", 0) AS amount,
            COALESCE(a."BALAM4", 0) AS balance,
            TRIM(a."DTLAM4") AS detail
        FROM iszdta."BIKAM4" a
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(a."CNOAM4") = TRIM(c."CNOCM1")
        WHERE {where_clause}
        ORDER BY a."DNOAM4" DESC, a."IDTAM4" DESC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []

    for r in rows:
        item = dict(r)
        dno = int(item["doc_no"] or 0)
        item["doc_no"] = dno
        item["order_no"] = dno  # Compatibility with existing interface
        item["booking_order_no"] = int(item["booking_order_no"] or 0)
        item["invoice_no"] = int(item["invoice_no"] or 0)
        item["install_date_formatted"] = format_as400_date(item["install_date"])
        item["amount"] = float(item["amount"])
        item["balance"] = float(item["balance"])
        
        # Document Type Name
        dcd = (item.get("doc_code") or "").strip()
        if dcd == "503":
            item["doc_type_name"] = "ใบสั่งซื้อ (P.O.)"
        elif dcd == "502":
            item["doc_type_name"] = "ใบสั่งติดตั้ง"
        elif dcd == "504":
            item["doc_type_name"] = "ของแถม TIS"
        else:
            item["doc_type_name"] = "ใบสั่งซื้อ/ติดตั้ง"

        # Status Name
        st = item.get("status")
        if st == "C":
            item["status_name"] = "ยกเลิก"
        elif st == "P":
            item["status_name"] = "อนุมัติแล้ว"
        else:
            item["status_name"] = "พร้อมดำเนินการ"

        items.append(item)

    return {
        "total": total,
        "total_amount": round(total_amount, 2),
        "items": items,
        "limit": limit,
        "offset": offset,
    }


@router.get("/accessories/{order_no}")
def get_car_accessory_order_detail(order_no: int, db: Session = Depends(get_db)):
    """
    Get detailed accessory order for preview & printing (CRM250 / CRM251P)
    """
    sql_head = text("""
        SELECT 
            COALESCE(a."STSAM4", 'A') AS status,
            a."DNOAM4" AS doc_no,
            a."DCDAM4" AS doc_code,
            a."ORDAM4" AS booking_order_no,
            TRIM(a."CNOAM4") AS customer_code,
            COALESCE(TRIM(c."TNMCM1"), 'ลูกค้าทั่วไป (' || TRIM(a."CNOAM4") || ')') AS customer_name,
            COALESCE(TRIM(c."TA1CM1"), '') AS customer_address1,
            COALESCE(TRIM(c."TA2CM1"), '') AS customer_address2,
            TRIM(a."CMPAM4") AS company_code,
            TRIM(a."BRNAM4") AS branch_code,
            TRIM(a."DEPAM4") AS department_code,
            a."IDTAM4" AS install_date,
            a."INVAM4" AS invoice_no,
            TRIM(a."SERAM4") AS chassis_no,
            COALESCE(a."AMTAM4", 0) AS amount,
            COALESCE(a."BALAM4", 0) AS balance,
            TRIM(a."DTLAM4") AS detail
        FROM iszdta."BIKAM4" a
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(a."CNOAM4") = TRIM(c."CNOCM1")
        WHERE a."DNOAM4" = :ord OR a."ORDAM4" = :ord
        ORDER BY a."DNOAM4" DESC
        LIMIT 1
    """)
    head = db.execute(sql_head, {"ord": order_no}).mappings().fetchone()
    if not head:
        raise HTTPException(status_code=404, detail=f"Accessory Order {order_no} not found")

    data = dict(head)
    data["doc_no"] = int(data["doc_no"] or 0)
    data["booking_order_no"] = int(data["booking_order_no"] or 0)
    data["install_date_formatted"] = format_as400_date(data.get("install_date"))
    data["amount"] = float(data["amount"])

    # Document type label
    dcd = (data.get("doc_code") or "").strip()
    if dcd == "503":
        data["doc_type_name"] = "PURCHASE ORDER (ใบสั่งซื้ออุปกรณ์ตกแต่ง)"
    elif dcd == "502":
        data["doc_type_name"] = "INSTALLATION ORDER (ใบสั่งติดตั้งอุปกรณ์ตกแต่ง)"
    elif dcd == "504":
        data["doc_type_name"] = "CAMPAIGN TIS ORDER (ใบสั่งของแถม TIS)"
    else:
        data["doc_type_name"] = "ACCESSORY ORDER (ใบสั่งอุปกรณ์ตกแต่ง)"

    # Get car model from booking order if available
    booking_no = data["booking_order_no"]
    sql_car = text("""
        SELECT 
            TRIM(o."PRDOT5") AS model_code,
            COALESCE(TRIM(p."TN1PM1"), TRIM(o."PRDOT5")) AS model_name,
            TRIM(o."COLOT5") AS color_code,
            COALESCE(TRIM(col."TNMCDE"), '') AS color_name,
            TRIM(o."STYOT5") AS engine_no
        FROM iszdta."BIKOT5" o
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(o."PRDOT5") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKCDE" col ON col."CIDCDE" = 'IC' AND TRIM(col."CNOCDE") = TRIM(o."COLOT5")
        WHERE o."ORDOT5" = :ord AND o."SEQOT5" = 0
        LIMIT 1
    """)
    car_info = db.execute(sql_car, {"ord": booking_no}).mappings().fetchone()
    if car_info:
        data["model_code"] = car_info["model_code"]
        data["model_name"] = car_info["model_name"]
        data["color_code"] = car_info["color_code"]
        data["color_name"] = car_info["color_name"]
        data["engine_no"] = car_info["engine_no"]
    else:
        data["model_code"] = "-"
        data["model_name"] = "-"
        data["color_code"] = "-"
        data["color_name"] = "-"
        data["engine_no"] = "-"

    # Get items from BIKOM3
    sql_items = text("""
        SELECT 
            m."SEQOM3" AS seq,
            TRIM(m."PRDOM3") AS item_code,
            COALESCE(TRIM(p."TN1PM1"), TRIM(m."PRDOM3")) AS item_name,
            COALESCE(m."QO1OM3", 1) AS qty,
            COALESCE(m."UC1OM3", 0) AS unit_cost,
            (COALESCE(m."QO1OM3", 1) * COALESCE(m."UC1OM3", 0)) AS line_amount,
            TRIM(m."VNOOM3") AS vendor_code,
            COALESCE(TRIM(v."TNMVM1"), '') AS vendor_name,
            COALESCE(TRIM(v."TA1VM1"), '') AS vendor_address,
            COALESCE(m."STSOM3", 'A') AS item_status,
            COALESCE(m."APPOM3", '') AS app_code,
            COALESCE(m."REJOM3", '') AS rej_code,
            COALESCE(m."DS1OM3", '') AS note1,
            COALESCE(m."DS2OM3", '') AS note2,
            COALESCE(m."DS3OM3", '') AS note3
        FROM iszdta."BIKOM3" m
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(m."PRDOM3") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(m."VNOOM3") = TRIM(v."VNOVM1")
        WHERE m."ORDOM3" = :ord
        ORDER BY m."SEQOM3" ASC
    """)
    item_rows = db.execute(sql_items, {"ord": data["doc_no"]}).mappings().fetchall()
    
    items = []
    vendor_code = ""
    vendor_name = ""
    vendor_address = ""
    
    for r in item_rows:
        it = dict(r)
        it["qty"] = float(it["qty"])
        it["unit_cost"] = float(it["unit_cost"])
        it["line_amount"] = float(it["line_amount"])
        if not vendor_code and it.get("vendor_code"):
            vendor_code = it["vendor_code"]
            vendor_name = it["vendor_name"]
            vendor_address = it["vendor_address"]
        items.append(it)

    # Fallback to booking accessories from BIKOT5 if BIKOM3 is empty
    if not items and booking_no > 0:
        sql_ot5_items = text("""
            SELECT 
                o."SEQOT5" AS seq,
                TRIM(o."PRDOT5") AS item_code,
                COALESCE(TRIM(p."TN1PM1"), TRIM(o."PRDOT5")) AS item_name,
                COALESCE(o."QO1OT5", 1) AS qty,
                COALESCE(o."UP1OT5", 0) AS unit_cost,
                (COALESCE(o."QO1OT5", 1) * COALESCE(o."UP1OT5", 0)) AS line_amount,
                '' AS vendor_code,
                '' AS vendor_name,
                '' AS vendor_address,
                'A' AS item_status,
                '' AS app_code,
                '' AS rej_code,
                '' AS note1,
                '' AS note2,
                '' AS note3
            FROM iszdta."BIKOT5" o
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(o."PRDOT5") = TRIM(p."ITNPM1")
            WHERE o."ORDOT5" = :ord AND o."SEQOT5" > 0
            ORDER BY o."SEQOT5" ASC
        """)
        fallback_rows = db.execute(sql_ot5_items, {"ord": booking_no}).mappings().fetchall()
        for r in fallback_rows:
            it = dict(r)
            it["qty"] = float(it["qty"])
            it["unit_cost"] = float(it["unit_cost"])
            it["line_amount"] = float(it["line_amount"])
            items.append(it)

    # If still empty, add default detail as item
    if not items:
        items.append({
            "seq": 1,
            "item_code": "ACC-01",
            "item_name": data.get("detail") or "อุปกรณ์ตกแต่งตามใบสั่งซื้อ",
            "qty": 1.0,
            "unit_cost": data["amount"],
            "line_amount": data["amount"],
            "vendor_code": vendor_code,
            "vendor_name": vendor_name,
            "vendor_address": vendor_address,
            "item_status": "A",
            "app_code": "",
            "rej_code": "",
            "note1": "",
            "note2": "",
            "note3": "",
        })

    data["items"] = items
    data["vendor_code"] = vendor_code or "70001"
    data["vendor_name"] = vendor_name or "ไทยรุ่งยูเนี่ยนคาร์ บมจ."
    data["vendor_address"] = vendor_address or "28/6 ถ.เพชรเกษม 81 แขวงหนองค้างพลู กทม."

    # Approval and rejection info from items
    data["app_code"] = (items[0].get("app_code") or "").strip() if items else ""
    data["rej_code"] = (items[0].get("rej_code") or "").strip() if items else ""
    data["note1"] = (items[0].get("note1") or "").strip() if items else ""
    data["note2"] = (items[0].get("note2") or "").strip() if items else ""
    data["note3"] = (items[0].get("note3") or "").strip() if items else ""

    # Subtotal and VAT calculations
    subtotal = sum(i["line_amount"] for i in items) if items else data["amount"]
    vat_amt = round(subtotal * 0.07, 2)
    grand_total = subtotal + vat_amt

    data["subtotal"] = subtotal
    data["vat_amount"] = vat_amt
    data["grand_total"] = grand_total

    return data


@router.post("/accessories")
def create_car_accessory_order(req: AccessoryOrderCreateRequest, db: Session = Depends(get_db)):
    """
    Create a new Car Accessory Installation / Purchase Order (CRM250)
    Writes to BIKAM4 and BIKOM3
    """
    # 1. Fetch booking order header for customer & chassis
    sql_check = text("""
        SELECT "CNOOT5", "SEROT5" 
        FROM iszdta."BIKOT5" 
        WHERE "ORDOT5" = :ord AND "SEQOT5" = 0
    """)
    booking_header = db.execute(sql_check, {"ord": req.booking_order_no}).mappings().fetchone()
    if not booking_header:
        raise HTTPException(status_code=404, detail=f"ไม่พบใบขอซื้อรถยนต์เลขที่ {req.booking_order_no}")

    customer_code = (booking_header["CNOOT5"] or "").strip()
    chassis_no = (booking_header["SEROT5"] or "").strip()

    # 2. Document code from issue_type
    doc_code = "503"
    if req.issue_type == "2":
        doc_code = "502"
    elif req.issue_type == "3":
        doc_code = "504"

    # 3. Compute next Voucher No (DNOAM4) from BIKNB1
    new_doc_no = get_next_biknb1_no(
        db,
        company=req.company_code or "99",
        branch=req.branch_code or "00",
        doc_code=doc_code,
        date_str=req.install_date,
    )

    # 4. Parse install date
    id_date = parse_date_to_as400(req.install_date)
    if not id_date:
        id_date = int(datetime.datetime.now().strftime("%y%m%d"))
    year_2d = int(str(id_date)[:2])

    total_amt = req.total_amount
    if total_amt <= 0 and req.items:
        total_amt = sum(it.amount for it in req.items)

    detail_str = req.remarks or (req.items[0].item_name if req.items else "อุปกรณ์ตกแต่ง")

    # 5. Insert into BIKAM4
    sql_ins_am4 = text("""
        INSERT INTO iszdta."BIKAM4" (
            "CMPAM4", "BRNAM4", "YARAM4", "DCDAM4", "DNOAM4",
            "SEQAM4", "ORDAM4", "CNOAM4", "SERAM4", "DEPAM4",
            "IDTAM4", "SDTAM4", "AMTAM4", "ACYAM4", "BCYAM4",
            "BALAM4", "CYTAM4", "CYRAM4", "ATPAM4", "CTPAM4",
            "ITPAM4", "PRTAM4", "PRCAM4", "FLGAM4", "ABBAM4",
            "DTLAM4", "STSAM4"
        ) VALUES (
            :cmp, :brn, :yar, :dcd, :dno,
            1, :ord, :cno, :ser, '01',
            :idt, :idt, :amt, :amt, 0.0,
            0.0, 'BHT', 1.0, 'D', '61',
            'X', 'N', 'P', 'Y', 'PPO',
            :dtl, 'A'
        )
    """)
    db.execute(sql_ins_am4, {
        "cmp": req.company_code[:2],
        "brn": req.branch_code[:2],
        "yar": year_2d,
        "dcd": doc_code,
        "dno": new_doc_no,
        "ord": req.booking_order_no,
        "cno": customer_code[:7],
        "ser": chassis_no[:20],
        "idt": id_date,
        "amt": total_amt,
        "dtl": detail_str[:30],
    })

    # 6. Insert items into BIKOM3
    seq = 1
    for it in req.items:
        sql_ins_om3 = text("""
            INSERT INTO iszdta."BIKOM3" (
                "CMPOM3", "BRNOM3", "YAROM3", "DCDOM3", "ORDOM3",
                "SEQOM3", "PRDOM3", "SEROM3", "QO1OM3", "UC1OM3",
                "ODTOM3", "VNOOM3", "STSOM3", "PRTOM3", "NTEOM3"
            ) VALUES (
                :cmp, :brn, :yar, :dcd, :dno,
                :seq, :prd, :ser, :qty, :cost,
                :idt, :vno, 'A', 'N', :nte
            )
        """)
        db.execute(sql_ins_om3, {
            "cmp": req.company_code[:2],
            "brn": req.branch_code[:2],
            "yar": year_2d,
            "dcd": doc_code,
            "dno": new_doc_no,
            "seq": seq,
            "prd": it.item_code[:20],
            "ser": chassis_no[:20],
            "qty": it.qty,
            "cost": it.unit_cost,
            "idt": id_date,
            "vno": (it.vendor_code or req.vendor_code or "")[:5],
            "nte": (it.item_name or "")[:30],
        })
        seq += 1

    db.commit()

    type_label = "ใบสั่งซื้ออุปกรณ์ตกแต่ง" if doc_code == "503" else "ใบสั่งติดตั้งอุปกรณ์ตกแต่ง"
    return {
        "success": True,
        "doc_no": new_doc_no,
        "booking_order_no": req.booking_order_no,
        "amount": total_amt,
        "message": f"บันทึก{type_label} เลขที่ {new_doc_no} เรียบร้อยแล้ว",
    }


@router.put("/accessories/{order_no}")
def update_car_accessory_order(order_no: int, req: AccessoryOrderCreateRequest, db: Session = Depends(get_db)):
    """
    Update an existing Car Accessory Installation / Purchase Order (CRM250)
    Updates BIKAM4 and BIKOM3
    """
    # 1. Check if record exists in BIKAM4
    sql_check = text('SELECT "DNOAM4", "ORDAM4", "CNOAM4", "SERAM4", "YARAM4", "DCDAM4" FROM iszdta."BIKAM4" WHERE "DNOAM4" = :dno LIMIT 1')
    existing = db.execute(sql_check, {"dno": order_no}).mappings().fetchone()
    if not existing:
        raise HTTPException(status_code=404, detail=f"ไม่พบเอกสารใบสั่งซื้อ/ติดตั้งเลขที่ {order_no}")

    # 2. Document code from issue_type
    doc_code = "503"
    if req.issue_type == "2":
        doc_code = "502"
    elif req.issue_type == "3":
        doc_code = "504"

    # 3. Parse install date
    id_date = parse_date_to_as400(req.install_date)
    if not id_date:
        id_date = int(datetime.datetime.now().strftime("%y%m%d"))

    total_amt = req.total_amount
    if total_amt <= 0 and req.items:
        total_amt = sum(it.amount for it in req.items)

    detail_str = req.remarks or (req.items[0].item_name if req.items else "อุปกรณ์ตกแต่ง")

    # 4. Update BIKAM4 header
    sql_upd_am4 = text("""
        UPDATE iszdta."BIKAM4"
        SET "DCDAM4" = :dcd,
            "IDTAM4" = :idt,
            "SDTAM4" = :idt,
            "AMTAM4" = :amt,
            "ACYAM4" = :amt,
            "DTLAM4" = :dtl
        WHERE "DNOAM4" = :dno
    """)
    db.execute(sql_upd_am4, {
        "dcd": doc_code,
        "idt": id_date,
        "amt": total_amt,
        "dtl": detail_str[:30],
        "dno": order_no,
    })

    # 5. Replace items in BIKOM3
    db.execute(text('DELETE FROM iszdta."BIKOM3" WHERE "ORDOM3" = :dno'), {"dno": order_no})

    year_2d = existing["YARAM4"] or int(str(id_date)[:2])
    chassis_no = existing["SERAM4"] or ""
    seq = 1
    for it in req.items:
        sql_ins_om3 = text("""
            INSERT INTO iszdta."BIKOM3" (
                "CMPOM3", "BRNOM3", "YAROM3", "DCDOM3", "ORDOM3",
                "SEQOM3", "PRDOM3", "SEROM3", "QO1OM3", "UC1OM3",
                "ODTOM3", "VNOOM3", "STSOM3", "PRTOM3", "NTEOM3"
            ) VALUES (
                :cmp, :brn, :yar, :dcd, :dno,
                :seq, :prd, :ser, :qty, :cost,
                :idt, :vno, 'A', 'N', :nte
            )
        """)
        db.execute(sql_ins_om3, {
            "cmp": req.company_code[:2],
            "brn": req.branch_code[:2],
            "yar": year_2d,
            "dcd": doc_code,
            "dno": order_no,
            "seq": seq,
            "prd": it.item_code[:20],
            "ser": chassis_no[:20],
            "qty": it.qty,
            "cost": it.unit_cost,
            "idt": id_date,
            "vno": (it.vendor_code or req.vendor_code or "")[:5],
            "nte": (it.item_name or "")[:30],
        })
        seq += 1

    db.commit()

    type_label = "ใบสั่งซื้ออุปกรณ์ตกแต่ง" if doc_code == "503" else "ใบสั่งติดตั้งอุปกรณ์ตกแต่ง"
    return {
        "success": True,
        "doc_no": order_no,
        "amount": total_amt,
        "message": f"แก้ไข{type_label} เลขที่ {order_no} เรียบร้อยแล้ว",
    }


@router.get("/lookups/reject-reasons")
def list_reject_reasons(db: Session = Depends(get_db)):
    """Lookup rejection reasons from BIKCDE where CIDCDE = 'RS' (AS/400 CRM260 SCRN04)"""
    sql = text("""
        SELECT 
            TRIM(c."CNOCDE") AS code,
            TRIM(c."TNMCDE") AS name
        FROM iszdta."BIKCDE" c
        WHERE c."CIDCDE" = 'RS'
        ORDER BY c."CNOCDE" ASC
    """)
    rows = db.execute(sql).mappings().fetchall()
    return [{"code": r["code"], "name": r["name"]} for r in rows if r["code"]]


@router.post("/accessories/{order_no}/approve")
def approve_accessory_order(
    order_no: int,
    req: AccessoryApprovalAction,
    db: Session = Depends(get_db)
):
    """
    Approve / Process Car Accessory Order (AS/400 CRM260 RTN004 / SCRN04)
    Updates BIKAM4 and BIKOM3
    """
    sql_check = text('SELECT "DNOAM4" FROM iszdta."BIKAM4" WHERE "DNOAM4" = :dno LIMIT 1')
    existing = db.execute(sql_check, {"dno": order_no}).fetchone()
    if not existing:
        raise HTTPException(status_code=404, detail=f"ไม่พบเอกสารเลขที่ {order_no}")

    status_char = "P" if req.approve_code.upper() == "Y" else "A"
    app_flag = "Y" if req.approve_code.upper() == "Y" else "N"

    # Update BIKAM4
    sql_upd_am4 = text("""
        UPDATE iszdta."BIKAM4"
        SET "STSAM4" = :sts
        WHERE "DNOAM4" = :dno
    """)
    db.execute(sql_upd_am4, {"sts": status_char, "dno": order_no})

    # Update BIKOM3
    sql_upd_om3 = text("""
        UPDATE iszdta."BIKOM3"
        SET "APPOM3" = :app,
            "STSOM3" = :sts,
            "REJOM3" = :rej,
            "DS1OM3" = :ds1,
            "DS2OM3" = :ds2,
            "DS3OM3" = :ds3,
            "USROM3" = 'WEBSYS'
        WHERE "ORDOM3" = :dno
    """)
    db.execute(sql_upd_om3, {
        "app": app_flag,
        "sts": status_char,
        "rej": (req.reject_reason or "")[:5] if req.reject_reason else None,
        "ds1": (req.note1 or "")[:30] if req.note1 else None,
        "ds2": (req.note2 or "")[:30] if req.note2 else None,
        "ds3": (req.note3 or "")[:30] if req.note3 else None,
        "dno": order_no,
    })

    db.commit()
    msg = f"อนุมัติใบสั่งเลขที่ {order_no} เรียบร้อยแล้ว" if app_flag == "Y" else f"บันทึกสถานะรอตรวจสอบเลขที่ {order_no}"
    return {"success": True, "order_no": order_no, "status": status_char, "message": msg}


@router.post("/accessories/{order_no}/cancel")
def cancel_accessory_order(
    order_no: int,
    req: AccessoryCancelAction,
    db: Session = Depends(get_db)
):
    """
    Cancel Installation / Purchase Order (AS/400 CRM260 RTN006 / SCRN06)
    Updates BIKAM4 and BIKOM3
    """
    sql_check = text('SELECT "DNOAM4" FROM iszdta."BIKAM4" WHERE "DNOAM4" = :dno LIMIT 1')
    existing = db.execute(sql_check, {"dno": order_no}).fetchone()
    if not existing:
        raise HTTPException(status_code=404, detail=f"ไม่พบเอกสารเลขที่ {order_no}")

    # Update BIKAM4
    sql_upd_am4 = text("""
        UPDATE iszdta."BIKAM4"
        SET "STSAM4" = 'C'
        WHERE "DNOAM4" = :dno
    """)
    db.execute(sql_upd_am4, {"dno": order_no})

    # Update BIKOM3
    sql_upd_om3 = text("""
        UPDATE iszdta."BIKOM3"
        SET "APPOM3" = 'N',
            "STSOM3" = 'C',
            "REJOM3" = :rej,
            "USROM3" = 'WEBSYS'
        WHERE "ORDOM3" = :dno
    """)
    db.execute(sql_upd_om3, {
        "rej": (req.reason or "")[:5] if req.reason else None,
        "dno": order_no,
    })

    db.commit()
    return {"success": True, "order_no": order_no, "status": "C", "message": f"ยกเลิกใบสั่งเลขที่ {order_no} เรียบร้อยแล้ว"}


@router.post("/accessories/batch-action")
def batch_action_accessory_orders(
    req: AccessoryBatchActionRequest,
    db: Session = Depends(get_db)
):
    """
    Batch Approve or Cancel Accessory Orders
    """
    if not req.order_nos:
        raise HTTPException(status_code=400, detail="กรุณาเลือกรายการที่ต้องการดำเนินการ")

    action = req.action.upper()
    if action not in ["APPROVE", "CANCEL"]:
        raise HTTPException(status_code=400, detail="การดำเนินการไม่ถูกต้อง (ต้องเป็น APPROVE หรือ CANCEL)")

    new_status = "P" if action == "APPROVE" else "C"
    app_flag = "Y" if action == "APPROVE" else "N"

    for ord_no in req.order_nos:
        db.execute(text('UPDATE iszdta."BIKAM4" SET "STSAM4" = :sts WHERE "DNOAM4" = :dno'), {"sts": new_status, "dno": ord_no})
        db.execute(text("""
            UPDATE iszdta."BIKOM3" 
            SET "APPOM3" = :app, "STSOM3" = :sts, "USROM3" = 'WEBSYS'
            WHERE "ORDOM3" = :dno
        """), {"app": app_flag, "sts": new_status, "dno": ord_no})

    db.commit()
    verb = "อนุมัติ" if action == "APPROVE" else "ยกเลิก"
    return {
        "success": True,
        "count": len(req.order_nos),
        "message": f"{verb}รายการที่เลือกจำนวน {len(req.order_nos)} รายการเรียบร้อยแล้ว"
    }


@router.get("/lookups/vendors")
def list_vendors(
    search: Optional[str] = Query(None, description="Search Vendor code or name"),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    """Lookup Vendors / Contractors from BIKVM1"""
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit}

    if search:
        s = f"%{search.strip()}%"
        conditions.append('(v."VNOVM1" ILIKE :s OR v."TNMVM1" ILIKE :s OR v."TA1VM1" ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            TRIM(v."VNOVM1") AS code,
            TRIM(v."TNMVM1") AS name,
            TRIM(COALESCE(v."TA1VM1", '')) AS address,
            TRIM(COALESCE(v."TELVM1", '')) AS phone
        FROM iszdta."BIKVM1" v
        WHERE {where_clause}
        ORDER BY v."VNOVM1" ASC
        LIMIT :limit
    """)
    rows = db.execute(sql, params).mappings().fetchall()
    return [{"code": r["code"], "name": r["name"], "address": r["address"], "phone": r["phone"]} for r in rows]



@router.get("/commissions")
@router.get("/daily-commissions")
def list_daily_car_commissions(
    search: Optional[str] = Query(None, description="Search salesman, customer, order, approval, chassis, model"),
    company_code: str = Query("99", description="Company code (CMPOM5)"),
    branch_code: Optional[str] = Query(None, description="Branch code (BRNOM5)"),
    department_code: Optional[str] = Query(None, description="Department code (DEPOM5)"),
    date_from: Optional[str] = Query(None, description="Filter from date (DD/MM/YY)"),
    date_to: Optional[str] = Query(None, description="Filter to date (DD/MM/YY)"),
    salesman_from: Optional[int] = Query(None, description="Salesman code from (FSAL#)"),
    salesman_to: Optional[int] = Query(None, description="Salesman code to (TSAL#)"),
    sort_by: str = Query("salesman", description="Sort by: 'salesman' (1) or 'approval_no' (2)"),
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=1000),
    offset: Optional[int] = Query(None, ge=0),
    db: Session = Depends(get_db),
):
    """
    Listing Daily Commission Sales As Request By Salesman / Approved No. (AS/400 CRR270 / CRR270C)
    Reads approved vehicle orders from BIKOM5 and breakdown commission items from BIKOT5.
    """
    where_clauses = [
        'om."SEQOM5" = 0',
        'ot."FPDOT5" LIKE \'COM%\'',
    ]
    params: Dict[str, Any] = {}

    if company_code and company_code.strip():
        where_clauses.append('om."CMPOM5" = :cmp')
        params["cmp"] = company_code.strip()

    if branch_code and branch_code.strip():
        where_clauses.append('om."BRNOM5" = :brn')
        params["brn"] = branch_code.strip()

    if department_code and department_code.strip():
        where_clauses.append('om."DEPOM5" = :dep')
        params["dep"] = department_code.strip()

    if salesman_from is not None:
        where_clauses.append('om."SMNOM5" >= :s_from')
        params["s_from"] = salesman_from

    if salesman_to is not None:
        where_clauses.append('om."SMNOM5" <= :s_to')
        params["s_to"] = salesman_to

    df_num = parse_date_to_as400(date_from)
    dt_num = parse_date_to_as400(date_to)

    if df_num is not None:
        where_clauses.append('COALESCE(NULLIF(om."APDOM5", 0), om."ODTOM5") >= :df')
        params["df"] = df_num

    if dt_num is not None:
        where_clauses.append('COALESCE(NULLIF(om."APDOM5", 0), om."ODTOM5") <= :dt')
        params["dt"] = dt_num

    if search and search.strip():
        s = f"%{search.strip().lower()}%"
        params["s"] = s
        search_filter = """(
            CAST(om."ORDOM5" AS TEXT) LIKE :s
            OR CAST(om."APNOM5" AS TEXT) LIKE :s
            OR CAST(om."SMNOM5" AS TEXT) LIKE :s
            OR LOWER(om."SEROM5") LIKE :s
            OR LOWER(om."STYOM5") LIKE :s
            OR LOWER(om."PRDOM5") LIKE :s
            OR LOWER(om."CNOOM5") LIKE :s
            OR LOWER(COALESCE(cm1."TNMCM1", '')) LIKE :s
            OR LOWER(COALESCE(p."TN1PM1", '')) LIKE :s
            OR LOWER(COALESCE(pm."MASFNM", '')) LIKE :s
            OR LOWER(COALESCE(bm."FNMMAS", '')) LIKE :s
        )"""
        where_clauses.append(search_filter)

    where_sql = " AND ".join(where_clauses)

    if sort_by == "approval_no":
        order_sql = 'om."APNOM5" ASC, om."ORDOM5" ASC'
    else:
        order_sql = 'om."SMNOM5" ASC, om."APNOM5" ASC, om."ORDOM5" ASC'

    # Summary query
    summary_sql = f"""
        SELECT 
            COUNT(DISTINCT om."ORDOM5") AS total_cars,
            SUM(DISTINCT_OM.net_amount) AS total_sales_amount,
            SUM(DISTINCT_OM.down_payment) AS total_down_payment,
            SUM(ot."FU1OT5") AS grand_total_commission,
            SUM(CASE WHEN ot."FPDOT5" LIKE 'COM-OUT%' THEN ot."FU1OT5" ELSE 0 END) AS total_out_amount,
            SUM(CASE WHEN ot."FPDOT5" LIKE 'COM-SALE%' THEN ot."FU1OT5" ELSE 0 END) AS total_sale_amount,
            SUM(CASE WHEN ot."FPDOT5" LIKE 'COM-LINE%' THEN ot."FU1OT5" ELSE 0 END) AS total_line_amount,
            SUM(CASE WHEN ot."FPDOT5" LIKE 'COM-CAMP%' THEN ot."FU1OT5" ELSE 0 END) AS total_campaign_amount,
            SUM(CASE WHEN ot."FPDOT5" LIKE 'COM-DUMP%' THEN ot."FU1OT5" ELSE 0 END) AS total_dump_amount,
            SUM(CASE WHEN ot."FPDOT5" LIKE 'COM-FIN%' THEN ot."FU1OT5" ELSE 0 END) AS total_finance_amount,
            SUM(CASE WHEN ot."FPDOT5" LIKE 'COM-TIS%' THEN ot."FU1OT5" ELSE 0 END) AS total_tis_amount,
            SUM(CASE WHEN ot."FPDOT5" LIKE 'COM-SPEC%' THEN ot."FU1OT5" ELSE 0 END) AS total_special_amount,
            SUM(CASE WHEN ot."FPDOT5" LIKE 'COM-SSI%' THEN ot."FU1OT5" ELSE 0 END) AS total_ssi_amount,
            SUM(CASE WHEN ot."FPDOT5" LIKE 'COM-TEAM%' THEN ot."FU1OT5" ELSE 0 END) AS total_team_amount
        FROM iszdta."BIKOM5" om
        JOIN iszdta."BIKOT5" ot ON om."ORDOM5" = ot."ORDOT5" AND om."CMPOM5" = ot."CMPOT5" AND om."BRNOM5" = ot."BRNOT5"
        LEFT JOIN iszdta."PAYMAS" pm ON om."SMNOM5" = pm."MASEPN"
        LEFT JOIN iszdta."BIKMAS" bm ON om."SMNOM5" = bm."EPNMAS"
        LEFT JOIN iszdta."BIKCM1" cm1 ON TRIM(om."CNOOM5") = TRIM(cm1."CNOCM1")
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(om."PRDOM5") = TRIM(p."ITNPM1")
        JOIN (
            SELECT 
                "ORDOM5", 
                COALESCE("NETOM5", 0) as net_amount, 
                COALESCE("DWTOM5", 0) as down_payment
            FROM iszdta."BIKOM5"
            WHERE "SEQOM5" = 0
        ) DISTINCT_OM ON DISTINCT_OM."ORDOM5" = om."ORDOM5"
        WHERE {where_sql}
    """
    sum_row = db.execute(text(summary_sql), params).mappings().first()
    total_cars = int((sum_row and sum_row["total_cars"]) or 0)

    actual_offset = offset if offset is not None else (page - 1) * limit
    total_pages = max(1, math.ceil(total_cars / limit))

    # Items query
    items_sql = f"""
        SELECT 
            om."ORDOM5" as order_no,
            om."ODTOM5" as order_date_raw,
            om."APNOM5" as approval_no,
            om."APDOM5" as approval_date_raw,
            om."SMNOM5" as salesman_code,
            COALESCE(NULLIF(TRIM(pm."MASFNM") || ' ' || TRIM(pm."MASLNM"), ' '), NULLIF(TRIM(bm."FNMMAS") || ' ' || TRIM(bm."LNMMAS"), ' '), 'พนักงานขายรหัส ' || CAST(om."SMNOM5" AS TEXT)) as salesman_name,
            TRIM(om."CNOOM5") as customer_code,
            COALESCE(
                NULLIF(TRIM(cm1."TNMCM1"), ''),
                (
                    SELECT 
                        TRIM(REGEXP_REPLACE(
                            r."NARRT4",
                            '^.*?(นาย|นางสาว|น\\.ส\\.|นาง|บริษัท|หจก\\.|บจก\\.)',
                            '\\1'
                        ))
                    FROM iszdta."BIKRT4" r
                    WHERE TRIM(r."CNORT4") = TRIM(om."CNOOM5") AND r."NARRT4" IS NOT NULL AND TRIM(r."NARRT4") != ''
                    LIMIT 1
                ),
                (
                    SELECT 
                        TRIM(REGEXP_REPLACE(
                            r7."NARRT7",
                            '^.*?(นาย|นางสาว|น\\.ส\\.|นาง|บริษัท|หจก\\.|บจก\\.)',
                            '\\1'
                        ))
                    FROM iszdta."BIKRT7" r7
                    WHERE (TRIM(r7."CNORT7") = TRIM(om."CNOOM5") OR r7."RORRT7" = om."ORDOM5") 
                      AND r7."NARRT7" IS NOT NULL AND TRIM(r7."NARRT7") != ''
                    LIMIT 1
                ),
                NULLIF(TRIM(cmas."FNMMAS") || ' ' || TRIM(cmas."LNMMAS"), ''),
                TRIM(om."CNOOM5")
            ) as customer_name,
            TRIM(om."PRDOM5") as product_code,
            COALESCE(TRIM(p."TN1PM1"), TRIM(om."PRDOM5")) as product_name,
            TRIM(om."STYOM5") as engine_no,
            TRIM(om."SEROM5") as chassis_no,
            om."CMPOM5" as company_code,
            COALESCE((SELECT NULLIF(TRIM(cmp."TNMCDE"), '') FROM iszdta."BIKCDE" cmp WHERE cmp."CIDCDE" = 'CM' AND TRIM(cmp."CNOCDE") = TRIM(om."CMPOM5") LIMIT 1), 'บ.ระยองอีซูซุเซลส์ จก.') as company_name,
            om."BRNOM5" as branch_code,
            COALESCE((SELECT NULLIF(TRIM(brn."TNMCDE"), '') FROM iszdta."BIKCDE" brn WHERE brn."CIDCDE" = 'BN' AND TRIM(brn."CNOCDE") = TRIM(om."BRNOM5") LIMIT 1), 'สำนักงานใหญ่') as branch_name,
            om."DEPOM5" as department_code,
            COALESCE((SELECT NULLIF(TRIM(dep."TNMCDE"), '') FROM iszdta."BIKCDE" dep WHERE dep."CIDCDE" = 'DP' AND TRIM(dep."CNOCDE") = TRIM(om."DEPOM5") LIMIT 1), 'ฝ่ายขาย') as department_name,
            COALESCE(om."NETOM5", 0) as net_amount,
            COALESCE(om."DWTOM5", 0) as down_payment,
            SUM(CASE WHEN ot."FPDOT5" LIKE 'COM-OUT%' THEN ot."FU1OT5" ELSE 0 END) AS out_amount,
            SUM(CASE WHEN ot."FPDOT5" LIKE 'COM-SALE%' THEN ot."FU1OT5" ELSE 0 END) AS sale_amount,
            SUM(CASE WHEN ot."FPDOT5" LIKE 'COM-LINE%' THEN ot."FU1OT5" ELSE 0 END) AS line_amount,
            SUM(CASE WHEN ot."FPDOT5" LIKE 'COM-CAMP%' THEN ot."FU1OT5" ELSE 0 END) AS campaign_amount,
            SUM(CASE WHEN ot."FPDOT5" LIKE 'COM-DUMP%' THEN ot."FU1OT5" ELSE 0 END) AS dump_amount,
            SUM(CASE WHEN ot."FPDOT5" LIKE 'COM-FIN%' THEN ot."FU1OT5" ELSE 0 END) AS finance_amount,
            SUM(CASE WHEN ot."FPDOT5" LIKE 'COM-TIS%' THEN ot."FU1OT5" ELSE 0 END) AS tis_amount,
            SUM(CASE WHEN ot."FPDOT5" LIKE 'COM-SPEC%' THEN ot."FU1OT5" ELSE 0 END) AS special_amount,
            SUM(CASE WHEN ot."FPDOT5" LIKE 'COM-SSI%' THEN ot."FU1OT5" ELSE 0 END) AS ssi_amount,
            SUM(CASE WHEN ot."FPDOT5" LIKE 'COM-TEAM%' THEN ot."FU1OT5" ELSE 0 END) AS team_amount,
            SUM(ot."FU1OT5") AS total_commission
        FROM iszdta."BIKOM5" om
        JOIN iszdta."BIKOT5" ot ON om."ORDOM5" = ot."ORDOT5" AND om."CMPOM5" = ot."CMPOT5" AND om."BRNOM5" = ot."BRNOT5"
        LEFT JOIN iszdta."PAYMAS" pm ON om."SMNOM5" = pm."MASEPN"
        LEFT JOIN iszdta."BIKMAS" bm ON om."SMNOM5" = bm."EPNMAS"
        LEFT JOIN iszdta."BIKCM1" cm1 ON TRIM(om."CNOOM5") = TRIM(cm1."CNOCM1")
        LEFT JOIN iszdta."BIKMAS" cmas ON cmas."EPNMAS" = CAST(NULLIF(REGEXP_REPLACE(SUBSTRING(TRIM(om."CNOOM5"), 2), '[^0-9]', '', 'g'), '') AS NUMERIC)
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(om."PRDOM5") = TRIM(p."ITNPM1")
        WHERE {where_sql}
        GROUP BY 
            om."ORDOM5", om."ODTOM5", om."APNOM5", om."APDOM5", om."SMNOM5", 
            pm."MASFNM", pm."MASLNM", bm."FNMMAS", bm."LNMMAS", 
            om."CNOOM5", cm1."TNMCM1", cmas."FNMMAS", cmas."LNMMAS", 
            om."PRDOM5", p."TN1PM1", om."STYOM5", om."SEROM5", 
            om."CMPOM5", om."BRNOM5", om."DEPOM5",
            om."NETOM5", om."DWTOM5"
        ORDER BY {order_sql}
        LIMIT :limit OFFSET :offset
    """
    params["limit"] = limit
    params["offset"] = actual_offset

    item_rows = db.execute(text(items_sql), params).mappings().fetchall()
    items = []
    for r in item_rows:
        item = dict(r)
        item["order_no"] = int(item["order_no"] or 0)
        item["order_date"] = format_as400_date(item.get("order_date_raw"))
        item["approval_no"] = int(item["approval_no"] or 0)
        item["approval_date"] = format_as400_date(item.get("approval_date_raw"))
        item["salesman_code"] = int(item["salesman_code"] or 0)
        item["net_amount"] = float(item["net_amount"] or 0)
        item["down_payment"] = float(item["down_payment"] or 0)
        item["out_amount"] = float(item["out_amount"] or 0)
        item["sale_amount"] = float(item["sale_amount"] or 0)
        item["line_amount"] = float(item["line_amount"] or 0)
        item["campaign_amount"] = float(item["campaign_amount"] or 0)
        item["dump_amount"] = float(item["dump_amount"] or 0)
        item["finance_amount"] = float(item["finance_amount"] or 0)
        item["tis_amount"] = float(item["tis_amount"] or 0)
        item["special_amount"] = float(item["special_amount"] or 0)
        item["ssi_amount"] = float(item["ssi_amount"] or 0)
        item["team_amount"] = float(item["team_amount"] or 0)
        item["total_commission"] = float(item["total_commission"] or 0)
        items.append(item)

    summary = {
        "total_cars": total_cars,
        "total_sales_amount": float((sum_row and sum_row["total_sales_amount"]) or 0),
        "total_down_payment": float((sum_row and sum_row["total_down_payment"]) or 0),
        "grand_total_commission": float((sum_row and sum_row["grand_total_commission"]) or 0),
        "total_out_amount": float((sum_row and sum_row["total_out_amount"]) or 0),
        "total_sale_amount": float((sum_row and sum_row["total_sale_amount"]) or 0),
        "total_line_amount": float((sum_row and sum_row["total_line_amount"]) or 0),
        "total_campaign_amount": float((sum_row and sum_row["total_campaign_amount"]) or 0),
        "total_dump_amount": float((sum_row and sum_row["total_dump_amount"]) or 0),
        "total_finance_amount": float((sum_row and sum_row["total_finance_amount"]) or 0),
        "total_tis_amount": float((sum_row and sum_row["total_tis_amount"]) or 0),
        "total_special_amount": float((sum_row and sum_row["total_special_amount"]) or 0),
        "total_ssi_amount": float((sum_row and sum_row["total_ssi_amount"]) or 0),
        "total_team_amount": float((sum_row and sum_row["total_team_amount"]) or 0),
    }

    return {
        "items": items,
        "total": total_cars,
        "page": page,
        "page_size": limit,
        "total_pages": total_pages,
        "summary": summary,
    }


@router.get("/daily-commissions/{order_no}")
def get_daily_car_commission_detail(
    order_no: int,
    company_code: str = Query("99"),
    branch_code: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """
    Commission Claim Slip (CRM270P Voucher) & Detailed Itemized Records for a Single Vehicle Order.
    """
    sql_header = """
        SELECT 
            om."ORDOM5" as order_no,
            om."ODTOM5" as order_date_raw,
            om."APNOM5" as approval_no,
            om."APDOM5" as approval_date_raw,
            om."SMNOM5" as salesman_code,
            COALESCE(NULLIF(TRIM(pm."MASFNM") || ' ' || TRIM(pm."MASLNM"), ' '), NULLIF(TRIM(bm."FNMMAS") || ' ' || TRIM(bm."LNMMAS"), ' '), 'พนักงานขายรหัส ' || CAST(om."SMNOM5" AS TEXT)) as salesman_name,
            TRIM(om."CNOOM5") as customer_code,
            COALESCE(
                NULLIF(TRIM(cm1."TNMCM1"), ''),
                (
                    SELECT 
                        TRIM(REGEXP_REPLACE(
                            r."NARRT4",
                            '^.*?(นาย|นางสาว|น\\.ส\\.|นาง|บริษัท|หจก\\.|บจก\\.)',
                            '\\1'
                        ))
                    FROM iszdta."BIKRT4" r
                    WHERE TRIM(r."CNORT4") = TRIM(om."CNOOM5") AND r."NARRT4" IS NOT NULL AND TRIM(r."NARRT4") != ''
                    LIMIT 1
                ),
                (
                    SELECT 
                        TRIM(REGEXP_REPLACE(
                            r7."NARRT7",
                            '^.*?(นาย|นางสาว|น\\.ส\\.|นาง|บริษัท|หจก\\.|บจก\\.)',
                            '\\1'
                        ))
                    FROM iszdta."BIKRT7" r7
                    WHERE (TRIM(r7."CNORT7") = TRIM(om."CNOOM5") OR r7."RORRT7" = om."ORDOM5") 
                      AND r7."NARRT7" IS NOT NULL AND TRIM(r7."NARRT7") != ''
                    LIMIT 1
                ),
                NULLIF(TRIM(cmas."FNMMAS") || ' ' || TRIM(cmas."LNMMAS"), ''),
                TRIM(om."CNOOM5")
            ) as customer_name,
            TRIM(om."PRDOM5") as product_code,
            COALESCE(TRIM(p."TN1PM1"), TRIM(om."PRDOM5")) as product_name,
            TRIM(om."STYOM5") as engine_no,
            TRIM(om."SEROM5") as chassis_no,
            om."CMPOM5" as company_code,
            COALESCE((SELECT NULLIF(TRIM(cmp."TNMCDE"), '') FROM iszdta."BIKCDE" cmp WHERE cmp."CIDCDE" = 'CM' AND TRIM(cmp."CNOCDE") = TRIM(om."CMPOM5") LIMIT 1), 'บ.ระยองอีซูซุเซลส์ จก.') as company_name,
            om."BRNOM5" as branch_code,
            COALESCE((SELECT NULLIF(TRIM(brn."TNMCDE"), '') FROM iszdta."BIKCDE" brn WHERE brn."CIDCDE" = 'BN' AND TRIM(brn."CNOCDE") = TRIM(om."BRNOM5") LIMIT 1), 'สำนักงานใหญ่') as branch_name,
            om."DEPOM5" as department_code,
            COALESCE((SELECT NULLIF(TRIM(dep."TNMCDE"), '') FROM iszdta."BIKCDE" dep WHERE dep."CIDCDE" = 'DP' AND TRIM(dep."CNOCDE") = TRIM(om."DEPOM5") LIMIT 1), 'ฝ่ายขาย') as department_name,
            COALESCE(om."NETOM5", 0) as net_amount,
            COALESCE(om."DWTOM5", 0) as down_payment
        FROM iszdta."BIKOM5" om
        LEFT JOIN iszdta."PAYMAS" pm ON om."SMNOM5" = pm."MASEPN"
        LEFT JOIN iszdta."BIKMAS" bm ON om."SMNOM5" = bm."EPNMAS"
        LEFT JOIN iszdta."BIKCM1" cm1 ON TRIM(om."CNOOM5") = TRIM(cm1."CNOCM1")
        LEFT JOIN iszdta."BIKMAS" cmas ON cmas."EPNMAS" = CAST(NULLIF(REGEXP_REPLACE(SUBSTRING(TRIM(om."CNOOM5"), 2), '[^0-9]', '', 'g'), '') AS NUMERIC)
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(om."PRDOM5") = TRIM(p."ITNPM1")
        WHERE om."ORDOM5" = :ord AND om."SEQOM5" = 0
        LIMIT 1
    """
    row_hdr = db.execute(text(sql_header), {"ord": order_no}).mappings().first()
    if not row_hdr:
        raise HTTPException(status_code=404, detail="Car order commission record not found")

    hdr = dict(row_hdr)
    hdr["order_no"] = int(hdr["order_no"] or 0)
    hdr["order_date"] = format_as400_date(hdr.get("order_date_raw"))
    hdr["approval_no"] = int(hdr["approval_no"] or 0)
    hdr["approval_date"] = format_as400_date(hdr.get("approval_date_raw"))
    hdr["salesman_code"] = int(hdr["salesman_code"] or 0)
    hdr["net_amount"] = float(hdr["net_amount"] or 0)
    hdr["down_payment"] = float(hdr["down_payment"] or 0)

    # Fetch individual BIKOT5 records
    sql_items = """
        SELECT 
            ot."SEQOT5" as seq_no,
            TRIM(ot."FPDOT5") as code,
            ot."FU1OT5" as amount,
            TRIM(COALESCE(ot."NT1OT5", '')) as note1,
            TRIM(COALESCE(ot."NT2OT5", '')) as note2,
            CASE 
                WHEN ot."FPDOT5" LIKE 'COM-OUT%' THEN 'เบี้ยเลี้ยง / นอกสถานที่'
                WHEN ot."FPDOT5" LIKE 'COM-SALE%' THEN 'ค่าคอมมิชชั่นการขาย'
                WHEN ot."FPDOT5" LIKE 'COM-LINE%' THEN 'ค่าไลน์'
                WHEN ot."FPDOT5" LIKE 'COM-CAMP%' THEN 'ค่าแคมเปญ'
                WHEN ot."FPDOT5" LIKE 'COM-DUMP%' THEN 'ค่าดัมพ์ / ส่วนเกิน'
                WHEN ot."FPDOT5" LIKE 'COM-FIN%' THEN 'คอมไฟแนนซ์'
                WHEN ot."FPDOT5" LIKE 'COM-TIS%' THEN 'คอม TIS'
                WHEN ot."FPDOT5" LIKE 'COM-SPEC%' THEN 'Special คอมพิเศษ'
                WHEN ot."FPDOT5" LIKE 'COM-SSI%' THEN 'คอม SSI'
                WHEN ot."FPDOT5" LIKE 'COM-TEAM%' THEN 'คอมทีม Team'
                ELSE TRIM(ot."FPDOT5")
            END as description
        FROM iszdta."BIKOT5" ot
        WHERE ot."ORDOT5" = :ord AND ot."FPDOT5" LIKE 'COM%'
        ORDER BY ot."SEQOT5" ASC
    """
    ot_rows = db.execute(text(sql_items), {"ord": order_no}).mappings().fetchall()

    commission_items = []
    total_commission = 0.0
    category_totals = {
        "out_amount": 0.0,
        "sale_amount": 0.0,
        "line_amount": 0.0,
        "campaign_amount": 0.0,
        "dump_amount": 0.0,
        "finance_amount": 0.0,
        "tis_amount": 0.0,
        "special_amount": 0.0,
        "ssi_amount": 0.0,
        "team_amount": 0.0,
    }

    for item_r in ot_rows:
        it = dict(item_r)
        code = it["code"]
        amt = float(it["amount"] or 0)
        total_commission += amt

        if "COM-OUT" in code:
            category_totals["out_amount"] += amt
        elif "COM-SALE" in code:
            category_totals["sale_amount"] += amt
        elif "COM-LINE" in code:
            category_totals["line_amount"] += amt
        elif "COM-CAMP" in code:
            category_totals["campaign_amount"] += amt
        elif "COM-DUMP" in code:
            category_totals["dump_amount"] += amt
        elif "COM-FIN" in code:
            category_totals["finance_amount"] += amt
        elif "COM-TIS" in code:
            category_totals["tis_amount"] += amt
        elif "COM-SPEC" in code:
            category_totals["special_amount"] += amt
        elif "COM-SSI" in code:
            category_totals["ssi_amount"] += amt
        elif "COM-TEAM" in code:
            category_totals["team_amount"] += amt

        it["amount"] = amt
        commission_items.append(it)

    return {
        "order": hdr,
        "commission_items": commission_items,
        "category_totals": category_totals,
        "total_commission": total_commission,
    }



@router.get("/sales-summary")
def list_car_sales_summary(
    search: Optional[str] = Query(None, description="Search Invoice No, Order No, Customer, Chassis, Salesman, Finance"),
    company_code: str = Query("99", description="Company code (CMPOM5)"),
    branch_code: str = Query("00", description="Branch code (BRNOM5)"),
    department_code: Optional[str] = Query(None, description="Department code (DEPOM5)"),
    date_from: Optional[str] = Query(None, description="Filter from Sales / Invoice date (DD/MM/YY or YYYY-MM-DD)"),
    date_to: Optional[str] = Query(None, description="Filter to Sales / Invoice date (DD/MM/YY or YYYY-MM-DD)"),
    model_from: Optional[str] = Query(None, description="Product / Model code from"),
    model_to: Optional[str] = Query(None, description="Product / Model code to"),
    chassis_from: Optional[str] = Query(None, description="Chassis no from"),
    chassis_to: Optional[str] = Query(None, description="Chassis no to"),
    order_no_from: Optional[int] = Query(None, description="Order no from (FREE#)"),
    order_no_to: Optional[int] = Query(None, description="Order no to (FREE#1)"),
    sort_by: str = Query("1", description="Sort by: 1=Invoice No, 2=Order No, 3=Finance Code, 4=Customer, 5=Net Sales"),
    status: Optional[str] = Query("ALL", description="Filter Status: ALL, A=Active, C=Cancelled"),
    is_approved: Optional[str] = Query("ALL", description="Filter Approved: ALL, Y=Approved, N=Pending"),
    limit: int = Query(200, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    page: Optional[int] = Query(None, ge=1),
    db: Session = Depends(get_db),
):
    """
    Vehicle Sales Summary & Delivery Report (CRR240 / CRR240C - Listing Daily Issue Car Sales / BIKOM5)
    """
    # Normalize parameters for direct function invocation / FastAPI compatibility
    search = search if isinstance(search, str) else None
    company_code = company_code if isinstance(company_code, str) else "99"
    branch_code = branch_code if isinstance(branch_code, str) else "00"
    department_code = department_code if isinstance(department_code, str) else None
    date_from = date_from if isinstance(date_from, str) else None
    date_to = date_to if isinstance(date_to, str) else None
    model_from = model_from if isinstance(model_from, str) else None
    model_to = model_to if isinstance(model_to, str) else None
    chassis_from = chassis_from if isinstance(chassis_from, str) else None
    chassis_to = chassis_to if isinstance(chassis_to, str) else None
    order_no_from = order_no_from if isinstance(order_no_from, int) else None
    order_no_to = order_no_to if isinstance(order_no_to, int) else None
    sort_by = sort_by if isinstance(sort_by, str) else "1"
    status = status if isinstance(status, str) else "ALL"
    is_approved = is_approved if isinstance(is_approved, str) else "ALL"
    limit = limit if isinstance(limit, int) else 200
    offset = offset if isinstance(offset, int) else 0

    if isinstance(page, int) and page > 0:
        offset = (page - 1) * limit

    conditions = ['o."SEQOM5" = 0']
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if company_code and company_code != "ALL":
        conditions.append('TRIM(o."CMPOM5") = :cmp')
        params["cmp"] = company_code.strip()

    if branch_code and branch_code != "ALL":
        conditions.append('TRIM(o."BRNOM5") = :brn')
        params["brn"] = branch_code.strip()

    if department_code and department_code != "ALL":
        conditions.append('TRIM(o."DEPOM5") = :dep')
        params["dep"] = department_code.strip()

    if status and status != "ALL":
        if status in ["A", "1"]:
            conditions.append('(o."STSOM5" IS NULL OR o."STSOM5" = \'A\' OR o."STSOM5" = \' \')')
        elif status in ["C", "2"]:
            conditions.append('o."STSOM5" = \'C\'')

    if is_approved and is_approved != "ALL":
        if is_approved.upper() == "Y":
            conditions.append('o."APPOM5" = \'Y\'')
        elif is_approved.upper() == "N":
            conditions.append('(o."APPOM5" IS NULL OR o."APPOM5" != \'Y\')')

    f_date = parse_date_to_as400(date_from)
    if f_date:
        conditions.append('(o."APDOM5" >= :f_date OR o."ODTOM5" >= :f_date)')
        params["f_date"] = f_date

    t_date = parse_date_to_as400(date_to)
    if t_date:
        conditions.append('(o."APDOM5" <= :t_date OR o."ODTOM5" <= :t_date)')
        params["t_date"] = t_date

    if model_from and model_from.strip():
        conditions.append('TRIM(o."PRDOM5") >= :m_from')
        params["m_from"] = model_from.strip()

    if model_to and model_to.strip():
        conditions.append('TRIM(o."PRDOM5") <= :m_to')
        params["m_to"] = model_to.strip()

    if chassis_from and chassis_from.strip():
        conditions.append('TRIM(o."SEROM5") >= :c_from')
        params["c_from"] = chassis_from.strip()

    if chassis_to and chassis_to.strip():
        conditions.append('TRIM(o."SEROM5") <= :c_to')
        params["c_to"] = chassis_to.strip()

    if order_no_from:
        conditions.append('o."ORDOM5" >= :ord_from')
        params["ord_from"] = order_no_from

    if order_no_to:
        conditions.append('o."ORDOM5" <= :ord_to')
        params["ord_to"] = order_no_to

    if search:
        s = f"%{search.strip()}%"
        conditions.append("""
            (CAST(o."APNOM5" AS TEXT) ILIKE :s
             OR CAST(o."ORDOM5" AS TEXT) ILIKE :s
             OR o."CNOOM5" ILIKE :s
             OR c."TNMCM1" ILIKE :s
             OR o."SEROM5" ILIKE :s
             OR o."STYOM5" ILIKE :s
             OR o."PRDOM5" ILIKE :s
             OR p."TN1PM1" ILIKE :s
             OR fc."TNMCM1" ILIKE :s
             OR fn."TNMCDE" ILIKE :s)
        """)
        params["s"] = s

    where_clause = " AND ".join(conditions)

    # Sorting
    if sort_by == "2":
        order_by = 'o."ORDOM5" DESC'
    elif sort_by == "3":
        order_by = 'o."FCDOM5" ASC, o."APNOM5" DESC'
    elif sort_by == "4":
        order_by = 'c."TNMCM1" ASC, o."APNOM5" DESC'
    elif sort_by == "5":
        order_by = 'o."NETOM5" DESC'
    else:
        order_by = 'o."APDOM5" DESC, o."APNOM5" DESC'

    sql_count = text(f"""
        SELECT 
            COUNT(*) as total_count,
            COALESCE(SUM(o."UP1OM5"), 0) as total_sales_amount,
            COALESCE(SUM(o."DWTOM5"), 0) as total_down_payment,
            COALESCE(SUM(o."NETOM5"), 0) as total_net_amount,
            COALESCE(SUM(o."TAXOM5"), 0) as total_tax_amount
        FROM iszdta."BIKOM5" o
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(o."CNOOM5") = TRIM(c."CNOCM1")
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(o."PRDOM5") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKCM1" fc ON TRIM(o."FCDOM5") = TRIM(fc."CNOCM1")
        LEFT JOIN iszdta."BIKCDE" fn ON fn."CIDCDE" = 'FN' AND TRIM(fn."CNOCDE") = TRIM(o."FCDOM5")
        WHERE {where_clause}
    """)
    totals = db.execute(sql_count, params).mappings().first()
    total = totals["total_count"] if totals else 0

    sql = text(f"""
        SELECT 
            o."ORDOM5" as order_no,
            o."APNOM5" as invoice_no,
            o."APDOM5" as invoice_date,
            o."ODTOM5" as order_date,
            TRIM(o."CMPOM5") as company_code,
            TRIM(o."BRNOM5") as branch_code,
            TRIM(o."DEPOM5") as department_code,
            TRIM(o."CNOOM5") as customer_code,
            COALESCE(
                NULLIF(TRIM(c."TNMCM1"), ''),
                (
                    SELECT 
                        TRIM(REGEXP_REPLACE(
                            r."NARRT4",
                            '^.*?(นาย|นางสาว|น\\.ส\\.|นาง|บริษัท|หจก\\.|บจก\\.)',
                            '\\1'
                        ))
                    FROM iszdta."BIKRT4" r
                    WHERE TRIM(r."CNORT4") = TRIM(o."CNOOM5") AND r."NARRT4" IS NOT NULL AND TRIM(r."NARRT4") != ''
                    LIMIT 1
                ),
                (
                    SELECT 
                        TRIM(REGEXP_REPLACE(
                            r7."NARRT7",
                            '^.*?(นาย|นางสาว|น\\.ส\\.|นาง|บริษัท|หจก\\.|บจก\\.)',
                            '\\1'
                        ))
                    FROM iszdta."BIKRT7" r7
                    WHERE (TRIM(r7."CNORT7") = TRIM(o."CNOOM5") OR r7."RORRT7" = o."ORDOM5") 
                      AND r7."NARRT7" IS NOT NULL AND TRIM(r7."NARRT7") != ''
                    LIMIT 1
                ),
                NULLIF(TRIM(m."FNMMAS") || ' ' || TRIM(m."LNMMAS"), ' '),
                TRIM(o."CNOOM5")
            ) AS customer_name,
            COALESCE(TRIM(c."TA1CM1"), '') as customer_address1,
            COALESCE(TRIM(c."TA2CM1"), '') as customer_address2,
            COALESCE(TRIM(m."PHNMAS"), '') as customer_phone,
            COALESCE(TRIM(e."CDNECI"), '') as customer_tax_id,
            TRIM(o."PRDOM5") as model_code,
            COALESCE(TRIM(p."TN1PM1"), '') as model_name,
            TRIM(o."COLOM5") as color_code,
            COALESCE(TRIM(col."TNMCDE"), '') as color_name,
            TRIM(o."STYOM5") as engine_no,
            TRIM(o."SEROM5") as chassis_no,
            o."SMNOM5" as salesman_code,
            COALESCE(NULLIF(TRIM(sm."MASFNM") || ' ' || TRIM(sm."MASLNM"), ' '), '') as salesman_name,
            TRIM(COALESCE(o."FCDOM5", '')) as finance_code,
            COALESCE(TRIM(fc."TNMCM1"), TRIM(fn."TNMCDE"), '') as finance_name,
            COALESCE(o."UP1OM5", 0) as unit_price,
            COALESCE(o."DWTOM5", 0) as down_payment,
            COALESCE(o."NETOM5", 0) as net_amount,
            COALESCE(o."TAXOM5", 0) as tax_amount,
            COALESCE(o."NLEOM5", 0) as terms_months,
            COALESCE(o."RATOM5", 0) as interest_rate,
            COALESCE(o."PMMOM5", 0) as monthly_payment,
            COALESCE(o."PDAOM5", 0) as discount_amount,
            COALESCE(o."CM1OM5", 0) as red_plate_deposit,
            COALESCE(o."CM2OM5", 0) as insurance_fee,
            COALESCE(o."CM3OM5", 0) as registration_fee,
            COALESCE(o."CM4OM5", 0) as compulsory_insurance_fee,
            COALESCE(o."CM5OM5", 0) as tax_fee,
            COALESCE(o."APPOM5", 'N') as is_approved,
            COALESCE(o."STSOM5", 'A') as status,
            TRIM(COALESCE(o."USROM5", '')) as user_code
        FROM iszdta."BIKOM5" o
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(o."CNOOM5") = TRIM(c."CNOCM1")
        LEFT JOIN iszdta."BIKMAS" m ON m."EPNMAS" = CAST(NULLIF(REGEXP_REPLACE(SUBSTRING(TRIM(o."CNOOM5"), 2), '[^0-9]', '', 'g'), '') AS NUMERIC)
        LEFT JOIN iszdta."BIKECI" e ON e."EPNECI" = m."EPNMAS" AND (e."CDCECI" = '001' OR e."CDCECI" IS NULL)
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(o."PRDOM5") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKCDE" col ON col."CIDCDE" = 'IC' AND TRIM(col."CNOCDE") = TRIM(o."COLOM5")
        LEFT JOIN iszdta."PAYMAS" sm ON o."SMNOM5" = sm."MASEPN"
        LEFT JOIN iszdta."BIKCM1" fc ON TRIM(o."FCDOM5") = TRIM(fc."CNOCM1")
        LEFT JOIN iszdta."BIKCDE" fn ON fn."CIDCDE" = 'FN' AND TRIM(fn."CNOCDE") = TRIM(o."FCDOM5")
        WHERE {where_clause}
        ORDER BY {order_by}
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []

    for r in rows:
        item = dict(r)
        item["order_no"] = int(item["order_no"] or 0)
        item["invoice_no"] = int(item["invoice_no"] or 0)
        item["salesman_code"] = int(item["salesman_code"] or 0)
        item["invoice_date_formatted"] = format_as400_date(item["invoice_date"])
        item["order_date_formatted"] = format_as400_date(item["order_date"])
        item["unit_price"] = float(item["unit_price"])
        item["down_payment"] = float(item["down_payment"])
        item["net_amount"] = float(item["net_amount"])
        item["tax_amount"] = float(item["tax_amount"])
        item["terms_months"] = int(item["terms_months"])
        item["interest_rate"] = float(item["interest_rate"])
        item["monthly_payment"] = float(item["monthly_payment"])
        item["discount_amount"] = float(item["discount_amount"])
        item["red_plate_deposit"] = float(item["red_plate_deposit"])
        item["insurance_fee"] = float(item["insurance_fee"])
        item["registration_fee"] = float(item["registration_fee"])
        item["compulsory_insurance_fee"] = float(item["compulsory_insurance_fee"])
        item["tax_fee"] = float(item["tax_fee"])
        item["finance_amount"] = max(0.0, item["net_amount"] - item["down_payment"])

        # Status Name
        if item["status"] == "C":
            item["status_name"] = "ยกเลิก"
        else:
            item["status_name"] = "ปกติ"

        items.append(item)

    return {
        "total": total,
        "total_units": total,
        "total_sales_amount": float(totals["total_sales_amount"]) if totals else 0.0,
        "total_down_payment": float(totals["total_down_payment"]) if totals else 0.0,
        "total_net_amount": float(totals["total_net_amount"]) if totals else 0.0,
        "total_tax_amount": float(totals["total_tax_amount"]) if totals else 0.0,
        "items": items,
        "limit": limit,
        "offset": offset,
        "page": page or 1,
    }


@router.get("/sales-summary/{order_no}")
def get_car_sales_summary_detail(order_no: int, db: Session = Depends(get_db)):
    """
    Get vehicle delivery & invoice details with accessory line items (CRR240 / BIKOM5)
    """
    sql_head = text("""
        SELECT 
            o."ORDOM5" as order_no,
            o."APNOM5" as invoice_no,
            o."APDOM5" as invoice_date,
            o."ODTOM5" as order_date,
            TRIM(o."CMPOM5") as company_code,
            TRIM(o."BRNOM5") as branch_code,
            TRIM(o."DEPOM5") as department_code,
            TRIM(o."CNOOM5") as customer_code,
            COALESCE(
                NULLIF(TRIM(c."TNMCM1"), ''),
                (
                    SELECT 
                        TRIM(REGEXP_REPLACE(
                            r."NARRT4",
                            '^.*?(นาย|นางสาว|น\\.ส\\.|นาง|บริษัท|หจก\\.|บจก\\.)',
                            '\\1'
                        ))
                    FROM iszdta."BIKRT4" r
                    WHERE TRIM(r."CNORT4") = TRIM(o."CNOOM5") AND r."NARRT4" IS NOT NULL AND TRIM(r."NARRT4") != ''
                    LIMIT 1
                ),
                (
                    SELECT 
                        TRIM(REGEXP_REPLACE(
                            r7."NARRT7",
                            '^.*?(นาย|นางสาว|น\\.ส\\.|นาง|บริษัท|หจก\\.|บจก\\.)',
                            '\\1'
                        ))
                    FROM iszdta."BIKRT7" r7
                    WHERE (TRIM(r7."CNORT7") = TRIM(o."CNOOM5") OR r7."RORRT7" = o."ORDOM5") 
                      AND r7."NARRT7" IS NOT NULL AND TRIM(r7."NARRT7") != ''
                    LIMIT 1
                ),
                NULLIF(TRIM(m."FNMMAS") || ' ' || TRIM(m."LNMMAS"), ' '),
                TRIM(o."CNOOM5")
            ) AS customer_name,
            COALESCE(TRIM(c."TA1CM1"), '') as customer_address1,
            COALESCE(TRIM(c."TA2CM1"), '') as customer_address2,
            COALESCE(TRIM(m."PHNMAS"), '') as customer_phone,
            COALESCE(TRIM(e."CDNECI"), '') as customer_tax_id,
            TRIM(o."PRDOM5") as model_code,
            COALESCE(TRIM(p."TN1PM1"), '') as model_name,
            TRIM(o."COLOM5") as color_code,
            COALESCE(TRIM(col."TNMCDE"), '') as color_name,
            TRIM(o."STYOM5") as engine_no,
            TRIM(o."SEROM5") as chassis_no,
            o."SMNOM5" as salesman_code,
            COALESCE(NULLIF(TRIM(sm."MASFNM") || ' ' || TRIM(sm."MASLNM"), ' '), '') as salesman_name,
            TRIM(COALESCE(o."FCDOM5", '')) as finance_code,
            COALESCE(TRIM(fc."TNMCM1"), TRIM(fn."TNMCDE"), '') as finance_name,
            COALESCE(o."UP1OM5", 0) as unit_price,
            COALESCE(o."DWTOM5", 0) as down_payment,
            COALESCE(o."NETOM5", 0) as net_amount,
            COALESCE(o."TAXOM5", 0) as tax_amount,
            COALESCE(o."NLEOM5", 0) as terms_months,
            COALESCE(o."RATOM5", 0) as interest_rate,
            COALESCE(o."PMMOM5", 0) as monthly_payment,
            COALESCE(o."PDAOM5", 0) as discount_amount,
            COALESCE(o."CM1OM5", 0) as red_plate_deposit,
            COALESCE(o."CM2OM5", 0) as insurance_fee,
            COALESCE(o."CM3OM5", 0) as registration_fee,
            COALESCE(o."CM4OM5", 0) as compulsory_insurance_fee,
            COALESCE(o."CM5OM5", 0) as tax_fee,
            COALESCE(o."APPOM5", 'N') as is_approved,
            COALESCE(o."STSOM5", 'A') as status,
            TRIM(COALESCE(o."USROM5", '')) as user_code
        FROM iszdta."BIKOM5" o
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(o."CNOOM5") = TRIM(c."CNOCM1")
        LEFT JOIN iszdta."BIKMAS" m ON m."EPNMAS" = CAST(NULLIF(REGEXP_REPLACE(SUBSTRING(TRIM(o."CNOOM5"), 2), '[^0-9]', '', 'g'), '') AS NUMERIC)
        LEFT JOIN iszdta."BIKECI" e ON e."EPNECI" = m."EPNMAS" AND (e."CDCECI" = '001' OR e."CDCECI" IS NULL)
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(o."PRDOM5") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKCDE" col ON col."CIDCDE" = 'IC' AND TRIM(col."CNOCDE") = TRIM(o."COLOM5")
        LEFT JOIN iszdta."PAYMAS" sm ON o."SMNOM5" = sm."MASEPN"
        LEFT JOIN iszdta."BIKCM1" fc ON TRIM(o."FCDOM5") = TRIM(fc."CNOCM1")
        LEFT JOIN iszdta."BIKCDE" fn ON fn."CIDCDE" = 'FN' AND TRIM(fn."CNOCDE") = TRIM(o."FCDOM5")
        WHERE o."ORDOM5" = :ord AND o."SEQOM5" = 0
    """)
    head = db.execute(sql_head, {"ord": order_no}).mappings().first()
    if not head:
        raise HTTPException(status_code=404, detail="Order not found")

    order = dict(head)
    order["order_no"] = int(order["order_no"] or 0)
    order["invoice_no"] = int(order["invoice_no"] or 0)
    order["salesman_code"] = int(order["salesman_code"] or 0)
    order["invoice_date_formatted"] = format_as400_date(order["invoice_date"])
    order["order_date_formatted"] = format_as400_date(order["order_date"])
    order["unit_price"] = float(order["unit_price"])
    order["down_payment"] = float(order["down_payment"])
    order["net_amount"] = float(order["net_amount"])
    order["tax_amount"] = float(order["tax_amount"])
    order["terms_months"] = int(order["terms_months"])
    order["interest_rate"] = float(order["interest_rate"])
    order["monthly_payment"] = float(order["monthly_payment"])
    order["discount_amount"] = float(order["discount_amount"])
    order["red_plate_deposit"] = float(order["red_plate_deposit"])
    order["insurance_fee"] = float(order["insurance_fee"])
    order["registration_fee"] = float(order["registration_fee"])
    order["compulsory_insurance_fee"] = float(order["compulsory_insurance_fee"])
    order["tax_fee"] = float(order["tax_fee"])
    order["finance_amount"] = max(0.0, order["net_amount"] - order["down_payment"])

    # Line items / Accessories (SEQ > 0)
    sql_lines = text("""
        SELECT 
            o."SEQOM5" as line_seq,
            TRIM(o."FPDOM5") as accessory_code,
            COALESCE(TRIM(p."TN1PM1"), TRIM(o."FPDOM5")) as accessory_name,
            COALESCE(o."FQ1OM5", 1) as quantity,
            COALESCE(o."FU1OM5", 0) as unit_price,
            COALESCE(o."FDSOM5", 0) as discount_amount,
            COALESCE(o."FU1OM5", 0) * COALESCE(o."FQ1OM5", 1) - COALESCE(o."FDSOM5", 0) as net_amount,
            TRIM(COALESCE(o."FGDOM5", '0')) as is_free
        FROM iszdta."BIKOM5" o
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(o."FPDOM5") = TRIM(p."ITNPM1")
        WHERE o."ORDOM5" = :ord AND o."SEQOM5" > 0
        ORDER BY o."SEQOM5"
    """)
    line_rows = db.execute(sql_lines, {"ord": order_no}).mappings().fetchall()
    accessories = []
    for lr in line_rows:
        acc = dict(lr)
        acc["line_seq"] = int(acc["line_seq"])
        acc["quantity"] = int(acc["quantity"])
        acc["unit_price"] = float(acc["unit_price"])
        acc["discount_amount"] = float(acc["discount_amount"])
        acc["net_amount"] = float(acc["net_amount"])
        acc["is_free_bool"] = acc["is_free"] in ["1", "Y"]
        accessories.append(acc)

    order["accessories"] = accessories
    return order

@router.get("/ar-outstanding")
def list_car_ar_outstanding(
    search: Optional[str] = Query(None, description="Search Customer, Doc No, Chassis, Salesman"),
    company_code: str = Query("99", description="Company code (CMPAM4)"),
    branch_code: Optional[str] = Query(None, description="Branch code (BRNAM4), blank for all"),
    department_code: Optional[str] = Query(None, description="Department code (DEPAM4)"),
    date_from: Optional[str] = Query(None, description="Date from (DD/MM/YY or YYYY-MM-DD)"),
    date_to: Optional[str] = Query(None, description="Date to (DD/MM/YY or YYYY-MM-DD)"),
    customer_from: Optional[str] = Query(None, description="Customer code from (FCUST)"),
    customer_to: Optional[str] = Query(None, description="Customer code to (TCUST)"),
    doc_no_from: Optional[int] = Query(None, description="Doc / Order No from"),
    doc_no_to: Optional[int] = Query(None, description="Doc / Order No to"),
    doc_code: Optional[str] = Query(None, description="Document code (DCDAM4, e.g. 102, 115, 123)"),
    outstanding_only: bool = Query(True, description="Filter outstanding balance > 0"),
    select_by: str = Query("1", description="1=Customer Code, 2=Doc No, 3=Date, 4=Balance desc"),
    report_type: str = Query("1", description="1=Thai, 2=English, 3=Both"),
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=100),
    limit: Optional[int] = Query(None),
    offset: Optional[int] = Query(None),
    db: Session = Depends(get_db),
):
    """
    Outstanding Car Booking Orders & AR by Customer (CRR250 / CRR250C - Listing C/O Outstanding By Customer)
    AS/400 Sources: CRR250S (CRR25001), CRR250 (RPG), CRR250PT (PRTF)
    Data: BIKAM4 + BIKOM5 + BIKCM1 + BIKMAS + BIKCDE
    Enforces strict 10-row standard pagination, aggregates, customer names, branch names, vehicle specs.
    """
    # Normalize parameters
    search = search if isinstance(search, str) else None
    company_code = company_code if isinstance(company_code, str) and company_code.strip() else "99"
    branch_code = branch_code if isinstance(branch_code, str) and branch_code.strip() else None
    department_code = department_code if isinstance(department_code, str) and department_code.strip() else None
    date_from = date_from if isinstance(date_from, str) and date_from.strip() else None
    date_to = date_to if isinstance(date_to, str) and date_to.strip() else None
    customer_from = customer_from if isinstance(customer_from, str) and customer_from.strip() else None
    customer_to = customer_to if isinstance(customer_to, str) and customer_to.strip() else None
    doc_no_from = doc_no_from if isinstance(doc_no_from, int) else None
    doc_no_to = doc_no_to if isinstance(doc_no_to, int) else None
    doc_code = doc_code if isinstance(doc_code, str) and doc_code.strip() else None
    select_by = select_by if isinstance(select_by, str) else "1"

    # Calculate offset & limit for strict 10 rows
    calc_limit = limit if isinstance(limit, int) and limit > 0 else (page_size if isinstance(page_size, int) else 10)
    calc_offset = offset if isinstance(offset, int) and offset >= 0 else ((page - 1) * calc_limit if isinstance(page, int) and page > 0 else 0)

    where_clauses = []
    params: Dict[str, Any] = {}

    if company_code:
        where_clauses.append('TRIM(am4."CMPAM4") = :cmp')
        params["cmp"] = company_code.strip()

    if branch_code:
        where_clauses.append('TRIM(am4."BRNAM4") = :brn')
        params["brn"] = branch_code.strip()

    if department_code:
        where_clauses.append('TRIM(am4."DEPAM4") = :dep')
        params["dep"] = department_code.strip()

    if doc_code:
        where_clauses.append('TRIM(am4."DCDAM4") = :dcd')
        params["dcd"] = doc_code.strip()

    if outstanding_only:
        where_clauses.append('am4."BALAM4" > 0')

    # Date filters
    df_num = parse_date_to_as400(date_from)
    dt_num = parse_date_to_as400(date_to)
    if df_num is not None:
        where_clauses.append('am4."IDTAM4" >= :date_from')
        params["date_from"] = df_num
    if dt_num is not None:
        where_clauses.append('am4."IDTAM4" <= :date_to')
        params["date_to"] = dt_num

    # Customer range (FCUST - TCUST in AS/400)
    if customer_from:
        where_clauses.append('TRIM(am4."CNOAM4") >= :cust_from')
        params["cust_from"] = customer_from.strip()
    if customer_to:
        where_clauses.append('TRIM(am4."CNOAM4") <= :cust_to')
        params["cust_to"] = customer_to.strip()

    # Doc No range
    if doc_no_from is not None:
        where_clauses.append('am4."DNOAM4" >= :doc_from')
        params["doc_from"] = doc_no_from
    if doc_no_to is not None:
        where_clauses.append('am4."DNOAM4" <= :doc_to')
        params["doc_to"] = doc_no_to

    # Search keyword
    if search:
        s_term = f"%{search.strip()}%"
        where_clauses.append("""(
            TRIM(am4."CNOAM4") ILIKE :s
            OR CAST(am4."DNOAM4" AS TEXT) ILIKE :s
            OR TRIM(cm1."TNMCM1") ILIKE :s
            OR TRIM(mas."FNMMAS") ILIKE :s
            OR TRIM(mas."LNMMAS") ILIKE :s
            OR TRIM(om5."SEROM5") ILIKE :s
            OR TRIM(am4."DCDAM4") ILIKE :s
        )""")
        params["s"] = s_term

    where_sql = f"WHERE {' AND '.join(where_clauses)}" if where_clauses else ""

    # Sort order per AS/400 CRR250C (1 = Customer Code, 2 = Doc No, 3 = Date, 4 = Balance desc)
    if select_by == "2":
        order_clause = 'ORDER BY am4."DNOAM4" ASC, am4."IDTAM4" DESC'
    elif select_by == "3":
        order_clause = 'ORDER BY am4."IDTAM4" DESC, am4."DNOAM4" ASC'
    elif select_by == "4":
        order_clause = 'ORDER BY am4."BALAM4" DESC, am4."CNOAM4" ASC'
    else:  # "1" or default: Customer Code
        order_clause = 'ORDER BY am4."CNOAM4" ASC, am4."DNOAM4" ASC'

    # Summary query
    sum_sql = f"""
        SELECT 
            COUNT(*) as total_records,
            COALESCE(SUM(am4."AMTAM4"), 0) as total_amount,
            COALESCE(SUM(am4."BALAM4"), 0) as total_balance,
            COALESCE(SUM(am4."AMTAM4" - am4."BALAM4"), 0) as total_paid
        FROM iszdta."BIKAM4" am4
        LEFT JOIN iszdta."BIKCM1" cm1 ON TRIM(am4."CNOAM4") = TRIM(cm1."CNOCM1")
        LEFT JOIN iszdta."BIKMAS" mas ON mas."EPNMAS" = CAST(NULLIF(REGEXP_REPLACE(SUBSTRING(TRIM(am4."CNOAM4"), 2), '[^0-9]', '', 'g'), '') AS NUMERIC)
        LEFT JOIN iszdta."BIKOM5" om5 ON am4."DNOAM4" = om5."ORDOM5" AND om5."SEQOM5" = 0
        {where_sql}
    """
    sum_res = db.execute(text(sum_sql), params).mappings().first()
    total_records = int(sum_res["total_records"] if sum_res else 0)
    total_amount = float(sum_res["total_amount"] if sum_res else 0.0)
    total_balance = float(sum_res["total_balance"] if sum_res else 0.0)
    total_paid = float(sum_res["total_paid"] if sum_res else 0.0)

    # Main data query
    data_sql = f"""
        SELECT 
            TRIM(am4."CMPAM4") as company_code,
            TRIM(am4."BRNAM4") as branch_code,
            COALESCE(
                (SELECT NULLIF(TRIM(b."TNMCDE"), '') FROM iszdta."BIKCDE" b WHERE b."CIDCDE" = 'BN' AND TRIM(b."CNOCDE") = TRIM(am4."CMPAM4") || TRIM(am4."BRNAM4") LIMIT 1),
                'สำนักงานใหญ่'
            ) as branch_name,
            TRIM(am4."CNOAM4") as customer_code,
            COALESCE(
                NULLIF(TRIM(cm1."TNMCM1"), ''),
                NULLIF(TRIM(mas."FNMMAS") || ' ' || TRIM(mas."LNMMAS"), ' '),
                (SELECT NULLIF(TRIM(r."NARRT4"), '') FROM iszdta."BIKRT4" r WHERE TRIM(r."CNORT4") = TRIM(am4."CNOAM4") LIMIT 1),
                TRIM(am4."CNOAM4")
            ) as customer_name,
            TRIM(am4."DEPAM4") as department_code,
            COALESCE(
                (SELECT NULLIF(TRIM(d."TNMCDE"), '') FROM iszdta."BIKCDE" d WHERE d."CIDCDE" = 'DP' AND TRIM(d."CNOCDE") = TRIM(am4."DEPAM4") LIMIT 1),
                TRIM(am4."DEPAM4")
            ) as department_name,
            TRIM(am4."DCDAM4") as doc_code,
            COALESCE(
                (SELECT NULLIF(TRIM(dc."TNMCDE"), '') FROM iszdta."BIKCDE" dc WHERE dc."CIDCDE" = 'DC' AND TRIM(dc."CNOCDE") = TRIM(am4."DCDAM4") LIMIT 1),
                CASE 
                    WHEN TRIM(am4."DCDAM4") = '102' THEN 'เอกสารคำขอซื้อรถยนต์'
                    WHEN TRIM(am4."DCDAM4") = '115' THEN 'เอกสารอนุมัติขายรถยนต์'
                    WHEN TRIM(am4."DCDAM4") = '123' THEN 'เอกสารต่อประกันภัยปีถัดไป'
                    WHEN TRIM(am4."DCDAM4") = '124' THEN 'เอกสารต่อทะเบียนปีถัดไป'
                    WHEN TRIM(am4."DCDAM4") = '503' THEN 'การติดตั้งของแถม'
                    ELSE TRIM(am4."DCDAM4")
                END
            ) as doc_name,
            am4."DNOAM4" as doc_no,
            am4."SEQAM4" as seq_no,
            am4."IDTAM4" as doc_date_raw,
            am4."DDTAM4" as due_date_raw,
            COALESCE(am4."AMTAM4", 0) as amount,
            COALESCE(am4."BALAM4", 0) as balance,
            COALESCE(am4."AMTAM4" - am4."BALAM4", 0) as paid_amount,
            COALESCE(TRIM(am4."STSAM4"), 'A') as status,
            TRIM(COALESCE(om5."SEROM5", '')) as chassis_no,
            TRIM(COALESCE(om5."PRDOM5", '')) as model_code,
            COALESCE(TRIM(pm."TN1PM1"), '') as model_name,
            TRIM(COALESCE(om5."COLOM5", '')) as color_code,
            COALESCE(TRIM(ic."TNMCDE"), '') as color_name,
            om5."ORDOM5" as order_no
        FROM iszdta."BIKAM4" am4
        LEFT JOIN iszdta."BIKCM1" cm1 ON TRIM(am4."CNOAM4") = TRIM(cm1."CNOCM1")
        LEFT JOIN iszdta."BIKMAS" mas ON mas."EPNMAS" = CAST(NULLIF(REGEXP_REPLACE(SUBSTRING(TRIM(am4."CNOAM4"), 2), '[^0-9]', '', 'g'), '') AS NUMERIC)
        LEFT JOIN iszdta."BIKOM5" om5 ON am4."DNOAM4" = om5."ORDOM5" AND om5."SEQOM5" = 0
        LEFT JOIN iszdta."BIKPM1" pm ON TRIM(om5."PRDOM5") = TRIM(pm."ITNPM1")
        LEFT JOIN iszdta."BIKCDE" ic ON ic."CIDCDE" = 'IC' AND TRIM(ic."CNOCDE") = TRIM(om5."COLOM5")
        {where_sql}
        {order_clause}
        LIMIT :limit OFFSET :offset
    """
    params["limit"] = calc_limit
    params["offset"] = calc_offset

    rows = db.execute(text(data_sql), params).mappings().fetchall()
    items = []
    for r in rows:
        row = dict(r)
        row["doc_no"] = int(row["doc_no"] or 0)
        row["seq_no"] = int(row["seq_no"] or 0)
        row["doc_date"] = format_as400_date(row.get("doc_date_raw"))
        row["due_date"] = format_as400_date(row.get("due_date_raw"))
        row["amount"] = float(row.get("amount") or 0.0)
        row["balance"] = float(row.get("balance") or 0.0)
        row["paid_amount"] = float(row.get("paid_amount") or 0.0)
        if row.get("order_no") is not None:
            row["order_no"] = int(row["order_no"])
        
        # Payment progress badge determination
        if row["balance"] <= 0:
            row["payment_status"] = "PAID"
            row["payment_status_text"] = "ชำระครบแล้ว"
        elif row["paid_amount"] > 0:
            row["payment_status"] = "PARTIAL"
            row["payment_status_text"] = "ชำระบางส่วน"
        else:
            row["payment_status"] = "UNPAID"
            row["payment_status_text"] = "ค้างชำระเต็มจำนวน"
            
        items.append(row)

    total_pages = (total_records + calc_limit - 1) // calc_limit if calc_limit > 0 else 1

    return {
        "items": items,
        "total": total_records,
        "page": (calc_offset // calc_limit) + 1 if calc_limit > 0 else 1,
        "page_size": calc_limit,
        "total_pages": total_pages,
        "summary": {
            "total_records": total_records,
            "total_amount": total_amount,
            "total_balance": total_balance,
            "total_paid": total_paid
        }
    }


@router.get("/ar-outstanding/{doc_no}")
def get_car_ar_outstanding_detail(
    doc_no: int,
    doc_code: Optional[str] = Query(None),
    company_code: str = Query("99"),
    branch_code: Optional[str] = Query(None),
    db: Session = Depends(get_db)
):
    """
    Get single AR Outstanding document details with customer, vehicle specs, and clearing receipts (BIKAM4 + BIKAM5).
    Used for single voucher / statement of account preview & print (CRM250P / CRM240P).
    """
    where_clauses = ['am4."DNOAM4" = :doc_no', 'TRIM(am4."CMPAM4") = :cmp']
    params: Dict[str, Any] = {"doc_no": doc_no, "cmp": company_code.strip()}
    if doc_code:
        where_clauses.append('TRIM(am4."DCDAM4") = :dcd')
        params["dcd"] = doc_code.strip()
    if branch_code:
        where_clauses.append('TRIM(am4."BRNAM4") = :brn')
        params["brn"] = branch_code.strip()

    sql_head = f"""
        SELECT 
            TRIM(am4."CMPAM4") as company_code,
            TRIM(am4."BRNAM4") as branch_code,
            COALESCE(
                (SELECT NULLIF(TRIM(b."TNMCDE"), '') FROM iszdta."BIKCDE" b WHERE b."CIDCDE" = 'BN' AND TRIM(b."CNOCDE") = TRIM(am4."CMPAM4") || TRIM(am4."BRNAM4") LIMIT 1),
                'สำนักงานใหญ่'
            ) as branch_name,
            TRIM(am4."CNOAM4") as customer_code,
            COALESCE(
                NULLIF(TRIM(cm1."TNMCM1"), ''),
                NULLIF(TRIM(mas."FNMMAS") || ' ' || TRIM(mas."LNMMAS"), ' '),
                (SELECT NULLIF(TRIM(r."NARRT4"), '') FROM iszdta."BIKRT4" r WHERE TRIM(r."CNORT4") = TRIM(am4."CNOAM4") LIMIT 1),
                TRIM(am4."CNOAM4")
            ) as customer_name,
            COALESCE(TRIM(cm1."TA1CM1"), '') as customer_address1,
            COALESCE(TRIM(cm1."TA2CM1"), '') as customer_address2,
            COALESCE(TRIM(mas."PHNMAS"), '') as customer_phone,
            COALESCE(TRIM(eci."CDNECI"), '') as customer_tax_id,
            TRIM(am4."DEPAM4") as department_code,
            COALESCE(
                (SELECT NULLIF(TRIM(d."TNMCDE"), '') FROM iszdta."BIKCDE" d WHERE d."CIDCDE" = 'DP' AND TRIM(d."CNOCDE") = TRIM(am4."DEPAM4") LIMIT 1),
                TRIM(am4."DEPAM4")
            ) as department_name,
            TRIM(am4."DCDAM4") as doc_code,
            COALESCE(
                (SELECT NULLIF(TRIM(dc."TNMCDE"), '') FROM iszdta."BIKCDE" dc WHERE dc."CIDCDE" = 'DC' AND TRIM(dc."CNOCDE") = TRIM(am4."DCDAM4") LIMIT 1),
                CASE 
                    WHEN TRIM(am4."DCDAM4") = '102' THEN 'เอกสารคำขอซื้อรถยนต์'
                    WHEN TRIM(am4."DCDAM4") = '115' THEN 'เอกสารอนุมัติขายรถยนต์'
                    WHEN TRIM(am4."DCDAM4") = '123' THEN 'เอกสารต่อประกันภัยปีถัดไป'
                    WHEN TRIM(am4."DCDAM4") = '124' THEN 'เอกสารต่อทะเบียนปีถัดไป'
                    WHEN TRIM(am4."DCDAM4") = '503' THEN 'การติดตั้งของแถม'
                    ELSE TRIM(am4."DCDAM4")
                END
            ) as doc_name,
            am4."DNOAM4" as doc_no,
            am4."SEQAM4" as seq_no,
            am4."IDTAM4" as doc_date_raw,
            am4."DDTAM4" as due_date_raw,
            COALESCE(am4."AMTAM4", 0) as amount,
            COALESCE(am4."BALAM4", 0) as balance,
            COALESCE(am4."AMTAM4" - am4."BALAM4", 0) as paid_amount,
            COALESCE(TRIM(am4."STSAM4"), 'A') as status,
            TRIM(COALESCE(om5."SEROM5", '')) as chassis_no,
            TRIM(COALESCE(om5."STYOM5", '')) as engine_no,
            TRIM(COALESCE(om5."PRDOM5", '')) as model_code,
            COALESCE(TRIM(pm."TN1PM1"), '') as model_name,
            TRIM(COALESCE(om5."COLOM5", '')) as color_code,
            COALESCE(TRIM(ic."TNMCDE"), '') as color_name,
            om5."ORDOM5" as order_no,
            COALESCE(om5."UP1OM5", 0) as vehicle_price,
            COALESCE(om5."DWTOM5", 0) as vehicle_down_payment,
            COALESCE(om5."NETOM5", 0) as vehicle_net_amount
        FROM iszdta."BIKAM4" am4
        LEFT JOIN iszdta."BIKCM1" cm1 ON TRIM(am4."CNOAM4") = TRIM(cm1."CNOCM1")
        LEFT JOIN iszdta."BIKMAS" mas ON mas."EPNMAS" = CAST(NULLIF(REGEXP_REPLACE(SUBSTRING(TRIM(am4."CNOAM4"), 2), '[^0-9]', '', 'g'), '') AS NUMERIC)
        LEFT JOIN iszdta."BIKECI" eci ON eci."EPNECI" = mas."EPNMAS" AND (eci."CDCECI" = '001' OR eci."CDCECI" IS NULL)
        LEFT JOIN iszdta."BIKOM5" om5 ON am4."DNOAM4" = om5."ORDOM5" AND om5."SEQOM5" = 0
        LEFT JOIN iszdta."BIKPM1" pm ON TRIM(om5."PRDOM5") = TRIM(pm."ITNPM1")
        LEFT JOIN iszdta."BIKCDE" ic ON ic."CIDCDE" = 'IC' AND TRIM(ic."CNOCDE") = TRIM(om5."COLOM5")
        WHERE {' AND '.join(where_clauses)}
        LIMIT 1
    """
    row = db.execute(text(sql_head), params).mappings().first()
    if not row:
        raise HTTPException(status_code=404, detail="Document not found")

    item = dict(row)
    item["doc_no"] = int(item["doc_no"] or 0)
    item["seq_no"] = int(item["seq_no"] or 0)
    item["doc_date"] = format_as400_date(item.get("doc_date_raw"))
    item["due_date"] = format_as400_date(item.get("due_date_raw"))
    item["amount"] = float(item.get("amount") or 0.0)
    item["balance"] = float(item.get("balance") or 0.0)
    item["paid_amount"] = float(item.get("paid_amount") or 0.0)
    item["vehicle_price"] = float(item.get("vehicle_price") or 0.0)
    item["vehicle_down_payment"] = float(item.get("vehicle_down_payment") or 0.0)
    item["vehicle_net_amount"] = float(item.get("vehicle_net_amount") or 0.0)

    # Fetch clearing receipts from BIKAM5 (matching RDNAM5)
    doc_str = str(doc_no)
    sql_receipts = """
        SELECT 
            TRIM(am5."DCDAM5") as receipt_doc_code,
            COALESCE((SELECT NULLIF(TRIM(dc."TNMCDE"), '') FROM iszdta."BIKCDE" dc WHERE dc."CIDCDE" = 'DC' AND TRIM(dc."CNOCDE") = TRIM(am5."DCDAM5") LIMIT 1), 'ใบเสร็จรับเงิน') as receipt_doc_name,
            am5."DNOAM5" as receipt_no,
            am5."IDTAM5" as receipt_date_raw,
            COALESCE(am5."AMTAM5", 0) as receipt_amount,
            TRIM(am5."ATPAM5") as receipt_type
        FROM iszdta."BIKAM5" am5
        WHERE am5."RDNAM5" LIKE :doc_pat
          AND am5."ATPAM5" = 'C'
        ORDER BY am5."IDTAM5" ASC, am5."DNOAM5" ASC
    """
    rc_rows = db.execute(text(sql_receipts), {"doc_pat": f"%{doc_str}"}).mappings().fetchall()
    receipts = []
    for rc in rc_rows:
        r_item = dict(rc)
        r_item["receipt_no"] = int(r_item["receipt_no"] or 0)
        r_item["receipt_date"] = format_as400_date(r_item.get("receipt_date_raw"))
        r_item["receipt_amount"] = float(r_item.get("receipt_amount") or 0.0)
        receipts.append(r_item)

    item["receipts"] = receipts
    return item

@router.get("/statements")
def list_car_customer_statements(
    search: Optional[str] = Query(None, description="Search Customer Code, Name, Doc No"),
    company_code: str = Query("99", description="Company code (CMPAM4)"),
    branch_code: Optional[str] = Query(None, description="Branch code (BRNAM4), blank for all"),
    department_code: Optional[str] = Query(None, description="Department code (DEPAM4)"),
    date_from: Optional[str] = Query(None, description="Date from (DD/MM/YY or YYYY-MM-DD)"),
    date_to: Optional[str] = Query(None, description="Date to (DD/MM/YY or YYYY-MM-DD)"),
    customer_from: Optional[str] = Query(None, description="Customer code from (FVEND)"),
    customer_to: Optional[str] = Query(None, description="Customer code to (TVEND)"),
    balance_only: bool = Query(True, description="Filter only customers with net balance > 0"),
    report_type: str = Query("1", description="1=Thai, 2=English, 3=Both"),
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=100),
    limit: Optional[int] = Query(None),
    offset: Optional[int] = Query(None),
    db: Session = Depends(get_db),
):
    """
    Month End Customer C/O Statements Summary (CRR260 / CRR260C - Listing Month End C/O Statement By Customer)
    AS/400 Sources: CRR260S (CRR26001), CRR260 (RPG), CRR260PT (PRTF)
    Aggregates debit transactions (BIKAM4) and credit receipts (BIKAM5) grouped by customer.
    Enforces strict 10-row standard pagination, branch/dept labels, and aggregates.
    """
    search = search if isinstance(search, str) else None
    company_code = company_code if isinstance(company_code, str) and company_code.strip() else "99"
    branch_code = branch_code if isinstance(branch_code, str) and branch_code.strip() else None
    department_code = department_code if isinstance(department_code, str) and department_code.strip() else None
    date_from = date_from if isinstance(date_from, str) and date_from.strip() else None
    date_to = date_to if isinstance(date_to, str) and date_to.strip() else None
    customer_from = customer_from if isinstance(customer_from, str) and customer_from.strip() else None
    customer_to = customer_to if isinstance(customer_to, str) and customer_to.strip() else None

    calc_limit = limit if isinstance(limit, int) and limit > 0 else (page_size if isinstance(page_size, int) else 10)
    calc_offset = offset if isinstance(offset, int) and offset >= 0 else ((page - 1) * calc_limit if isinstance(page, int) and page > 0 else 0)

    where_clauses = []
    params: Dict[str, Any] = {}

    if company_code:
        where_clauses.append('TRIM(am4."CMPAM4") = :cmp')
        params["cmp"] = company_code.strip()

    if branch_code:
        where_clauses.append('TRIM(am4."BRNAM4") = :brn')
        params["brn"] = branch_code.strip()

    if department_code:
        where_clauses.append('TRIM(am4."DEPAM4") = :dep')
        params["dep"] = department_code.strip()

    df_num = parse_date_to_as400(date_from)
    dt_num = parse_date_to_as400(date_to)
    if df_num is not None:
        where_clauses.append('am4."IDTAM4" >= :date_from')
        params["date_from"] = df_num
    if dt_num is not None:
        where_clauses.append('am4."IDTAM4" <= :date_to')
        params["date_to"] = dt_num

    if customer_from:
        where_clauses.append('TRIM(am4."CNOAM4") >= :cust_from')
        params["cust_from"] = customer_from.strip()
    if customer_to:
        where_clauses.append('TRIM(am4."CNOAM4") <= :cust_to')
        params["cust_to"] = customer_to.strip()

    if search:
        s_term = f"%{search.strip()}%"
        where_clauses.append("""(
            TRIM(am4."CNOAM4") ILIKE :s
            OR CAST(am4."DNOAM4" AS TEXT) ILIKE :s
            OR TRIM(cm1."TNMCM1") ILIKE :s
            OR TRIM(mas."FNMMAS") ILIKE :s
            OR TRIM(mas."LNMMAS") ILIKE :s
        )""")
        params["s"] = s_term

    where_sql = f"WHERE {' AND '.join(where_clauses)}" if where_clauses else ""
    having_sql = "HAVING SUM(am4.\"BALAM4\") > 0" if balance_only else ""

    # Count distinct customers and grand totals
    sum_sql = f"""
        SELECT 
            COUNT(*) as total_customers,
            COALESCE(SUM(t.total_debit), 0) as total_debit,
            COALESCE(SUM(t.total_credit), 0) as total_credit,
            COALESCE(SUM(t.net_balance), 0) as net_balance
        FROM (
            SELECT 
                TRIM(am4."CNOAM4") as customer_code,
                SUM(am4."AMTAM4") as total_debit,
                SUM(am4."AMTAM4" - am4."BALAM4") as total_credit,
                SUM(am4."BALAM4") as net_balance
            FROM iszdta."BIKAM4" am4
            LEFT JOIN iszdta."BIKCM1" cm1 ON TRIM(am4."CNOAM4") = TRIM(cm1."CNOCM1")
            LEFT JOIN iszdta."BIKMAS" mas ON mas."EPNMAS" = CAST(NULLIF(REGEXP_REPLACE(SUBSTRING(TRIM(am4."CNOAM4"), 2), '[^0-9]', '', 'g'), '') AS NUMERIC)
            {where_sql}
            GROUP BY am4."CNOAM4"
            {having_sql}
        ) t
    """
    sum_res = db.execute(text(sum_sql), params).mappings().first()
    total_customers = int(sum_res["total_customers"] if sum_res else 0)
    total_debit = float(sum_res["total_debit"] if sum_res else 0.0)
    total_credit = float(sum_res["total_credit"] if sum_res else 0.0)
    net_balance = float(sum_res["net_balance"] if sum_res else 0.0)

    # Customer statement list query
    data_sql = f"""
        SELECT 
            TRIM(am4."CNOAM4") as customer_code,
            COALESCE(
                NULLIF(TRIM(cm1."TNMCM1"), ''),
                NULLIF(TRIM(mas."FNMMAS") || ' ' || TRIM(mas."LNMMAS"), ' '),
                (SELECT NULLIF(TRIM(r."NARRT4"), '') FROM iszdta."BIKRT4" r WHERE TRIM(r."CNORT4") = TRIM(am4."CNOAM4") LIMIT 1),
                TRIM(am4."CNOAM4")
            ) as customer_name,
            TRIM(am4."CMPAM4") as company_code,
            TRIM(am4."BRNAM4") as branch_code,
            COALESCE(
                (SELECT NULLIF(TRIM(b."TNMCDE"), '') FROM iszdta."BIKCDE" b WHERE b."CIDCDE" = 'BN' AND TRIM(b."CNOCDE") = TRIM(am4."CMPAM4") || TRIM(am4."BRNAM4") LIMIT 1),
                'สำนักงานใหญ่'
            ) as branch_name,
            TRIM(am4."DEPAM4") as department_code,
            COALESCE(
                (SELECT NULLIF(TRIM(d."TNMCDE"), '') FROM iszdta."BIKCDE" d WHERE d."CIDCDE" = 'DP' AND TRIM(d."CNOCDE") = TRIM(am4."DEPAM4") LIMIT 1),
                TRIM(am4."DEPAM4")
            ) as department_name,
            COUNT(DISTINCT am4."DNOAM4") as doc_count,
            COALESCE(SUM(am4."AMTAM4"), 0) as total_debit,
            COALESCE(SUM(am4."AMTAM4" - am4."BALAM4"), 0) as total_credit,
            COALESCE(SUM(am4."BALAM4"), 0) as net_balance
        FROM iszdta."BIKAM4" am4
        LEFT JOIN iszdta."BIKCM1" cm1 ON TRIM(am4."CNOAM4") = TRIM(cm1."CNOCM1")
        LEFT JOIN iszdta."BIKMAS" mas ON mas."EPNMAS" = CAST(NULLIF(REGEXP_REPLACE(SUBSTRING(TRIM(am4."CNOAM4"), 2), '[^0-9]', '', 'g'), '') AS NUMERIC)
        {where_sql}
        GROUP BY am4."CNOAM4", am4."CMPAM4", am4."BRNAM4", am4."DEPAM4", cm1."TNMCM1", mas."FNMMAS", mas."LNMMAS"
        {having_sql}
        ORDER BY am4."CNOAM4" ASC
        LIMIT :limit OFFSET :offset
    """
    params["limit"] = calc_limit
    params["offset"] = calc_offset

    rows = db.execute(text(data_sql), params).mappings().fetchall()
    items = []
    for r in rows:
        row = dict(r)
        row["doc_count"] = int(row.get("doc_count") or 0)
        row["total_debit"] = float(row.get("total_debit") or 0.0)
        row["total_credit"] = float(row.get("total_credit") or 0.0)
        row["net_balance"] = float(row.get("net_balance") or 0.0)

        if row["net_balance"] <= 0:
            row["status_badge"] = "PAID"
            row["status_text"] = "ชำระครบถ้วน"
        elif row["total_credit"] > 0:
            row["status_badge"] = "PARTIAL"
            row["status_text"] = "ชำระบางส่วน"
        else:
            row["status_badge"] = "UNPAID"
            row["status_text"] = "มีหนี้คงค้าง"

        items.append(row)

    total_pages = (total_customers + calc_limit - 1) // calc_limit if calc_limit > 0 else 1

    return {
        "items": items,
        "total": total_customers,
        "page": (calc_offset // calc_limit) + 1 if calc_limit > 0 else 1,
        "page_size": calc_limit,
        "total_pages": total_pages,
        "summary": {
            "total_customers": total_customers,
            "total_debit": total_debit,
            "total_credit": total_credit,
            "net_balance": net_balance,
        }
    }


@router.get("/statements/{customer_code}")
def get_car_customer_statement_detail(
    customer_code: str,
    company_code: str = Query("99"),
    branch_code: Optional[str] = Query(None),
    db: Session = Depends(get_db)
):
    """
    Get full Month End Statement of Account for a single customer (CRR260 / BIKAM4 + BIKAM5).
    Merges all debit invoices and credit clearing receipts into a unified chronological ledger.
    """
    cust_code = customer_code.strip()

    # Customer header info
    sql_cust = """
        SELECT 
            TRIM(c."CNOAM4") as customer_code,
            COALESCE(
                NULLIF(TRIM(cm1."TNMCM1"), ''),
                NULLIF(TRIM(mas."FNMMAS") || ' ' || TRIM(mas."LNMMAS"), ' '),
                (SELECT NULLIF(TRIM(r."NARRT4"), '') FROM iszdta."BIKRT4" r WHERE TRIM(r."CNORT4") = TRIM(c."CNOAM4") LIMIT 1),
                TRIM(c."CNOAM4")
            ) as customer_name,
            COALESCE(TRIM(cm1."TA1CM1"), '') as customer_address1,
            COALESCE(TRIM(cm1."TA2CM1"), '') as customer_address2,
            COALESCE(TRIM(mas."PHNMAS"), '') as customer_phone,
            COALESCE(TRIM(eci."CDNECI"), '') as customer_tax_id,
            TRIM(c."CMPAM4") as company_code,
            TRIM(c."BRNAM4") as branch_code,
            COALESCE(
                (SELECT NULLIF(TRIM(b."TNMCDE"), '') FROM iszdta."BIKCDE" b WHERE b."CIDCDE" = 'BN' AND TRIM(b."CNOCDE") = TRIM(c."CMPAM4") || TRIM(c."BRNAM4") LIMIT 1),
                'สำนักงานใหญ่'
            ) as branch_name,
            TRIM(c."DEPAM4") as department_code,
            COALESCE(
                (SELECT NULLIF(TRIM(d."TNMCDE"), '') FROM iszdta."BIKCDE" d WHERE d."CIDCDE" = 'DP' AND TRIM(d."CNOCDE") = TRIM(c."DEPAM4") LIMIT 1),
                TRIM(c."DEPAM4")
            ) as department_name
        FROM iszdta."BIKAM4" c
        LEFT JOIN iszdta."BIKCM1" cm1 ON TRIM(c."CNOAM4") = TRIM(cm1."CNOCM1")
        LEFT JOIN iszdta."BIKMAS" mas ON mas."EPNMAS" = CAST(NULLIF(REGEXP_REPLACE(SUBSTRING(TRIM(c."CNOAM4"), 2), '[^0-9]', '', 'g'), '') AS NUMERIC)
        LEFT JOIN iszdta."BIKECI" eci ON eci."EPNECI" = mas."EPNMAS" AND (eci."CDCECI" = '001' OR eci."CDCECI" IS NULL)
        WHERE TRIM(c."CNOAM4") = :cust
        LIMIT 1
    """
    cust_row = db.execute(text(sql_cust), {"cust": cust_code}).mappings().first()
    if not cust_row:
        raise HTTPException(status_code=404, detail="Customer statement not found")

    customer_info = dict(cust_row)

    # 1. Fetch Debits from BIKAM4
    sql_debits = """
        SELECT 
            'DEBIT' as entry_type,
            am4."IDTAM4" as doc_date_raw,
            am4."DDTAM4" as due_date_raw,
            TRIM(am4."DCDAM4") as doc_code,
            COALESCE((SELECT NULLIF(TRIM(dc."TNMCDE"), '') FROM iszdta."BIKCDE" dc WHERE dc."CIDCDE" = 'DC' AND TRIM(dc."CNOCDE") = TRIM(am4."DCDAM4") LIMIT 1), 'คำขอซื้อรถยนต์') as doc_name,
            am4."DNOAM4" as doc_no,
            COALESCE(om5."ORDOM5", am4."DNOAM4") as order_no,
            TRIM(COALESCE(om5."SEROM5", '')) as chassis_no,
            COALESCE(am4."AMTAM4", 0) as debit_amount,
            0.0 as credit_amount,
            COALESCE(om5."DWTOM5", 0) as down_payment,
            '' as receipt_type_name,
            '' as bank_code,
            '' as cheque_no
        FROM iszdta."BIKAM4" am4
        LEFT JOIN iszdta."BIKOM5" om5 ON am4."DNOAM4" = om5."ORDOM5" AND om5."SEQOM5" = 0
        WHERE TRIM(am4."CNOAM4") = :cust
    """
    deb_rows = db.execute(text(sql_debits), {"cust": cust_code}).mappings().fetchall()

    # Collect all doc numbers of this customer to fetch associated credit receipts
    doc_nos = [str(int(r["doc_no"])) for r in deb_rows if r.get("doc_no") is not None]

    # 2. Fetch Credits from BIKAM5
    cred_rows = []
    if doc_nos:
        params_credits = {"cust": cust_code}
        rdn_conditions = []
        for idx, dno in enumerate(doc_nos):
            p_key = f"rdn_{idx}"
            params_credits[p_key] = f"%{dno}"
            rdn_conditions.append(f'am5."RDNAM5" LIKE :{p_key}')

        rdn_where = " OR " + " OR ".join(rdn_conditions) if rdn_conditions else ""

        sql_credits = f"""
            SELECT 
                'CREDIT' as entry_type,
                am5."IDTAM5" as doc_date_raw,
                am5."CDTAM5" as due_date_raw,
                TRIM(am5."DCDAM5") as doc_code,
                COALESCE((SELECT NULLIF(TRIM(dc."TNMCDE"), '') FROM iszdta."BIKCDE" dc WHERE dc."CIDCDE" = 'DC' AND TRIM(dc."CNOCDE") = TRIM(am5."DCDAM5") LIMIT 1), 'ใบเสร็จรับเงิน') as doc_name,
                am5."DNOAM5" as doc_no,
                CAST(NULLIF(REGEXP_REPLACE(am5."RDNAM5", '[^0-9]', '', 'g'), '') AS NUMERIC) as order_no,
                '' as chassis_no,
                0.0 as debit_amount,
                COALESCE(am5."AMTAM5", 0) as credit_amount,
                0.0 as down_payment,
                COALESCE((SELECT NULLIF(TRIM(tr."TNMCDE"), '') FROM iszdta."BIKCDE" tr WHERE tr."CIDCDE" = 'TR' AND TRIM(tr."CNOCDE") = TRIM(am5."TYPAM5") LIMIT 1), 'รับชำระ') as receipt_type_name,
                TRIM(COALESCE(am5."BNKAM5", '')) as bank_code,
                TRIM(COALESCE(am5."NTEAM5", '')) as cheque_no
            FROM iszdta."BIKAM5" am5
            WHERE am5."ATPAM5" = 'C'
              AND (
                  TRIM(am5."CNOAM5") = :cust
                  {rdn_where}
              )
        """
        cred_rows = db.execute(text(sql_credits), params_credits).mappings().fetchall()

    # Combine into chronological entries
    all_raw = list(deb_rows) + list(cred_rows)
    all_raw.sort(key=lambda x: (
        x.get("doc_date_raw") or 0,
        0 if x.get("entry_type") == "DEBIT" else 1,
        x.get("doc_no") or 0
    ))

    running_bal = 0.0
    total_deb = 0.0
    total_cred = 0.0
    entries = []

    for r in all_raw:
        item = dict(r)
        d_amt = float(item.get("debit_amount") or 0.0)
        c_amt = float(item.get("credit_amount") or 0.0)
        total_deb += d_amt
        total_cred += c_amt
        running_bal += (d_amt - c_amt)

        item["doc_no"] = int(item["doc_no"] or 0)
        item["order_no"] = int(item["order_no"] or 0) if item.get("order_no") else None
        item["doc_date"] = format_as400_date(item.get("doc_date_raw"))
        item["due_date"] = format_as400_date(item.get("due_date_raw"))
        item["debit_amount"] = d_amt
        item["credit_amount"] = c_amt
        item["running_balance"] = running_bal
        item["down_payment"] = float(item.get("down_payment") or 0.0)
        entries.append(item)

    customer_info["total_debit"] = total_deb
    customer_info["total_credit"] = total_cred
    customer_info["net_balance"] = running_bal
    customer_info["entries"] = entries
    return customer_info


@router.get("/service-invoices")
def list_service_invoices(
    search: Optional[str] = Query(None, description="Search Invoice, Customer, Chassis"),
    company: Optional[str] = Query("99"),
    branch: Optional[str] = Query("ALL"),
    limit: int = Query(500, ge=1, le=2000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """Daily Service Center Invoices (CRR310)"""
    conditions = ['(COALESCE(NULLIF(a."INVAM4", 0), a."DNOAM4", 0) > 0)']
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if company and str(company) != "ALL":
        conditions.append('a."CMPAM4" = :company')
        params["company"] = str(company).strip()

    if branch and str(branch) != "ALL":
        conditions.append('a."BRNAM4" = :branch')
        params["branch"] = str(branch).strip()

    if search and str(search).strip():
        s = f"%{str(search).strip()}%"
        conditions.append("""
            (CAST(COALESCE(NULLIF(a."INVAM4", 0), a."DNOAM4") AS TEXT) ILIKE :s 
             OR a."CNOAM4" ILIKE :s 
             OR a."SERAM4" ILIKE :s)
        """)
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            COALESCE(NULLIF(a."INVAM4", 0), a."DNOAM4") AS invoice_no,
            a."IDTAM4" AS invoice_date,
            TRIM(a."CNOAM4") AS customer_code,
            COALESCE(
                NULLIF(TRIM(s."TCUSTY"), ''),
                NULLIF(TRIM(c."TNMCM1"), ''),
                NULLIF(TRIM(m."FNMMAS") || ' ' || TRIM(m."LNMMAS"), ''),
                (SELECT TRIM(REGEXP_REPLACE(r."NARRT4", '^.*รับเงิน.*?\\s+(นาย|นาง|น\\.ส\\.|บจก\\.|บมจ\\.|หจก\\.|MR\\.|MS\\.)', '\\1')) FROM iszdta."BIKRT4" r WHERE r."CNORT4" = a."CNOAM4" AND r."NARRT4" IS NOT NULL LIMIT 1),
                (SELECT TRIM(REGEXP_REPLACE(g."NARGMM", '^.*รับเงิน.*?\\s+(นาย|นาง|น\\.ส\\.|บจก\\.|บมจ\\.|หจก\\.|MR\\.|MS\\.)', '\\1')) FROM iszdta."GSKGMM" g WHERE g."RVCGMM" = a."CNOAM4" AND g."NARGMM" IS NOT NULL LIMIT 1),
                TRIM(a."CNOAM4")
            ) AS customer_name,
            TRIM(a."SERAM4") AS chassis_no,
            COALESCE(a."AMTAM4", 0) AS total_amount,
            COALESCE(a."BALAM4", 0) AS balance_amount,
            TRIM(a."CMPAM4") AS company_code,
            TRIM(a."BRNAM4") AS branch_code,
            CASE 
                WHEN TRIM(a."BRNAM4") = '00' THEN '00 — สำนักงานใหญ่'
                WHEN TRIM(a."BRNAM4") = '01' THEN '01 — สาขาปลวกแดง'
                ELSE TRIM(a."BRNAM4")
            END AS branch_name
        FROM iszdta."BIKAM4" a
        LEFT JOIN iszdta."BIKSTY" s ON (TRIM(a."SERAM4") = TRIM(s."SERSTY") OR TRIM(a."CNOAM4") = TRIM(s."CNOSTY"))
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(a."CNOAM4") = TRIM(c."CNOCM1")
        LEFT JOIN iszdta."BIKMAS" m ON m."EPNMAS" = CAST(NULLIF(REGEXP_REPLACE(SUBSTRING(TRIM(a."CNOAM4"), 2), '[^0-9]', '', 'g'), '') AS NUMERIC)
        WHERE {where_clause}
        ORDER BY COALESCE(NULLIF(a."INVAM4", 0), a."DNOAM4") ASC, a."BRNAM4" ASC, a."SEQAM4" ASC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    total_val = 0.0

    for r in rows:
        item = dict(r)
        item["invoice_no"] = int(item["invoice_no"] or 0)
        item["invoice_date_formatted"] = format_as400_date(item["invoice_date"])
        item["total_amount"] = float(item["total_amount"])
        item["balance_amount"] = float(item["balance_amount"])
        total_val += item["total_amount"]
        items.append(item)

    return {
        "total": len(items),
        "total_amount": round(total_val, 2),
        "items": items,
    }


@router.post("/finance-calculate")
def calculate_finance(req: FinanceCalcRequest):
    """Calculate installments, flat interest, and monthly payment (CRM220)"""
    car_price = req.car_price
    down = req.down_payment
    financed_amt = max(0.0, car_price - down)
    years = req.terms_months / 12.0
    total_interest = financed_amt * (req.interest_rate / 100.0) * years
    total_payable = financed_amt + total_interest
    monthly_payment = total_payable / req.terms_months if req.terms_months > 0 else 0.0

    return {
        "car_price": round(car_price, 2),
        "down_payment": round(down, 2),
        "financed_amount": round(financed_amt, 2),
        "interest_rate_percent": req.interest_rate,
        "terms_months": req.terms_months,
        "total_interest": round(total_interest, 2),
        "total_payable": round(total_payable, 2),
        "monthly_payment": round(monthly_payment, 2),
    }


# ─── CRM130C: Standard Free Gifts & Accessories per Model (BIKFQT + BIKPM1) ──

@router.get("/free-gifts/models")
def list_free_gifts_models(db: Session = Depends(get_db)):
    """List vehicle models that have free gifts configured in BIKFQT"""
    sql = text("""
        SELECT 
            TRIM(f."PRDFQT") AS model_code,
            COUNT(*) AS items_count,
            COALESCE(SUM(COALESCE(f."FQ1FQT", 0) * COALESCE(f."FU1FQT", 0) + COALESCE(f."FQ2FQT", 0) * COALESCE(f."FU2FQT", 0)), 0) AS total_standard_amount,
            MAX(TRIM(p."TN1PM1")) AS model_name_thai,
            MAX(TRIM(p."EN1PM1")) AS model_name_eng
        FROM iszdta."BIKFQT" f
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(p."ITNPM1") = TRIM(f."PRDFQT")
        WHERE TRIM(f."FMTFQT") = '1'
        GROUP BY f."PRDFQT"
        ORDER BY f."PRDFQT" ASC
    """)
    rows = db.execute(sql).mappings().fetchall()
    return [{
        "model_code": r["model_code"],
        "items_count": int(r["items_count"]),
        "total_standard_amount": float(r["total_standard_amount"]),
        "model_name_thai": r["model_name_thai"] or f"รุ่นมาตรฐาน {r['model_code']}",
        "model_name_eng": r["model_name_eng"] or f"Model {r['model_code']}",
    } for r in rows]


@router.get("/free-gifts")
def get_free_gifts_by_model(
    model_code: str = Query("001", description="Car Model Code e.g. 001, 002"),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """List free gifts / accessories standards for a car model (CRM130 - BIKFQT + BIKPM1)"""
    conditions = ['TRIM(f."FMTFQT") = \'1\'', 'TRIM(f."PRDFQT") = :model']
    params: Dict[str, Any] = {"model": model_code.strip()}

    if search:
        s = f"%{search.strip()}%"
        conditions.append('(f."FPDFQT" ILIKE :s OR p."TN1PM1" ILIKE :s OR p."EN1PM1" ILIKE :s)')
        params["s"] = s

    where_cond = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            COALESCE(NULLIF(TRIM(f."STSFQT"), ''), 'A') AS status,
            f."FMTFQT" AS format_type,
            TRIM(f."PRDFQT") AS model_code,
            COALESCE(f."SEQFQT", 0) AS seq_no,
            TRIM(f."FPDFQT") AS item_code,
            COALESCE(f."FQ1FQT", 1) AS qty1,
            COALESCE(f."FQ2FQT", 0) AS qty2,
            COALESCE(f."FU1FQT", 0) AS unit_price1,
            COALESCE(f."FU2FQT", 0) AS unit_price2,
            COALESCE(f."FQ1FQT" * f."FU1FQT", 0) + COALESCE(f."FQ2FQT" * f."FU2FQT", 0) AS line_amount,
            TRIM(COALESCE(p."TN1PM1", f."FPDFQT")) AS item_name_thai,
            TRIM(COALESCE(p."EN1PM1", '')) AS item_name_eng
        FROM iszdta."BIKFQT" f
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(p."ITNPM1") = TRIM(f."FPDFQT")
        WHERE {where_cond}
        ORDER BY f."SEQFQT" ASC
    """)
    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    total_val = 0.0
    for r in rows:
        it = dict(r)
        it["seq_no"] = int(it["seq_no"])
        it["qty1"] = float(it["qty1"])
        it["qty2"] = float(it["qty2"])
        it["unit_price1"] = float(it["unit_price1"])
        it["unit_price2"] = float(it["unit_price2"])
        it["line_amount"] = float(it["line_amount"])
        total_val += it["line_amount"]
        items.append(it)

    return {
        "model_code": model_code.strip(),
        "total_items": len(items),
        "total_standard_amount": round(total_val, 2),
        "items": items,
    }


@router.post("/free-gifts")
def save_free_gift_item(
    req: CarFreeGiftSaveRequest,
    db: Session = Depends(get_db),
):
    """Add or update Free Gift line (CRM130 - BIKFQT)"""
    model = req.model_code.strip()
    item = req.item_code.strip()
    if not model:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสรุ่นรถ")
    if not item:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสของแถม/อุปกรณ์")

    if req.seq_no and req.seq_no > 0:
        # Update existing
        db.execute(text("""
            UPDATE iszdta."BIKFQT"
            SET "FPDFQT" = :item,
                "FQ1FQT" = :qty1,
                "FQ2FQT" = :qty2,
                "FU1FQT" = :price1,
                "FU2FQT" = :price2,
                "STSFQT" = :status
            WHERE TRIM("FMTFQT") = '1' AND TRIM("PRDFQT") = :model AND "SEQFQT" = :seq
        """), {
            "item": item,
            "qty1": req.qty1,
            "qty2": req.qty2,
            "price1": req.unit_price1,
            "price2": req.unit_price2,
            "status": req.status,
            "model": model,
            "seq": req.seq_no,
        })
    else:
        # Insert new
        last_seq = db.execute(text("""
            SELECT COALESCE("SEQFQT", 0) FROM iszdta."BIKFQT" WHERE TRIM("FMTFQT") = '1' AND TRIM("PRDFQT") = :model ORDER BY "SEQFQT" DESC LIMIT 1
        """), {"model": model}).scalar() or 0
        next_seq = int(last_seq) + 1

        db.execute(text("""
            INSERT INTO iszdta."BIKFQT" (
                "STSFQT", "FMTFQT", "PRDFQT", "SEQFQT", "FPDFQT",
                "FQ1FQT", "FQ2FQT", "FU1FQT", "FU2FQT"
            ) VALUES (
                :status, '1', :model, :seq, :item,
                :qty1, :qty2, :price1, :price2
            )
        """), {
            "status": req.status,
            "model": model,
            "seq": next_seq,
            "item": item,
            "qty1": req.qty1,
            "qty2": req.qty2,
            "price1": req.unit_price1,
            "price2": req.unit_price2,
        })

    db.commit()
    return {"success": True, "message": f"บันทึกรายการ {item} ของรุ่น {model} สำเร็จ"}


@router.delete("/free-gifts/{model_code}/{seq_no}")
def delete_free_gift_item(
    model_code: str,
    seq_no: int,
    db: Session = Depends(get_db),
):
    """Delete a free gift line (CRM130 - BIKFQT)"""
    db.execute(text("""
        DELETE FROM iszdta."BIKFQT"
        WHERE TRIM("FMTFQT") = '1' AND TRIM("PRDFQT") = :model AND "SEQFQT" = :seq
    """), {"model": model_code.strip(), "seq": seq_no})
    db.commit()
    return {"success": True, "message": "ลบรายการเรียบร้อยแล้ว"}


@router.post("/free-gifts/copy")
def copy_free_gifts(
    req: CarFreeGiftCopyRequest,
    db: Session = Depends(get_db),
):
    """Copy free gift standards from source model to target model (F5 in AS/400 CRM130)"""
    src = req.source_model_code.strip()
    tgt = req.target_model_code.strip()
    if not src or not tgt:
        raise HTTPException(status_code=400, detail="กรุณาระบุรุ่นต้นทางและรุ่นปลายทาง")
    if src == tgt:
        raise HTTPException(status_code=400, detail="รุ่นต้นทางและปลายทางต้องไม่ซ้ำกัน")

    # Fetch source rows
    src_rows = db.execute(text("""
        SELECT "STSFQT", "FMTFQT", "SEQFQT", "FPDFQT", "FQ1FQT", "FQ2FQT", "FU1FQT", "FU2FQT"
        FROM iszdta."BIKFQT"
        WHERE TRIM("FMTFQT") = '1' AND TRIM("PRDFQT") = :src
        ORDER BY "SEQFQT" ASC
    """), {"src": src}).mappings().fetchall()

    if not src_rows:
        raise HTTPException(status_code=404, detail=f"ไม่พบรายการของแถมในรุ่นต้นทาง {src}")

    if req.overwrite:
        db.execute(text('DELETE FROM iszdta."BIKFQT" WHERE TRIM("FMTFQT") = \'1\' AND TRIM("PRDFQT") = :tgt'), {"tgt": tgt})

    last_seq = 0
    if not req.overwrite:
        last_seq = db.execute(text('SELECT COALESCE("SEQFQT", 0) FROM iszdta."BIKFQT" WHERE TRIM("FMTFQT") = \'1\' AND TRIM("PRDFQT") = :tgt ORDER BY "SEQFQT" DESC LIMIT 1'), {"tgt": tgt}).scalar() or 0

    cur_seq = int(last_seq)
    for r in src_rows:
        cur_seq += 1
        db.execute(text("""
            INSERT INTO iszdta."BIKFQT" (
                "STSFQT", "FMTFQT", "PRDFQT", "SEQFQT", "FPDFQT",
                "FQ1FQT", "FQ2FQT", "FU1FQT", "FU2FQT"
            ) VALUES (
                :status, :fmt, :tgt, :seq, :item,
                :qty1, :qty2, :price1, :price2
            )
        """), {
            "status": r["STSFQT"] or "A",
            "fmt": r["FMTFQT"] or "1",
            "tgt": tgt,
            "seq": cur_seq,
            "item": r["FPDFQT"],
            "qty1": r["FQ1FQT"],
            "qty2": r["FQ2FQT"],
            "price1": r["FU1FQT"],
            "price2": r["FU2FQT"],
        })

    db.commit()
    return {"success": True, "message": f"คัดลอกรายการของแถมจาก {src} ไปยัง {tgt} จำนวน {len(src_rows)} รายการสำเร็จ"}


# ─── 8. CRM280C: Other Receipts Hub (บันทึก/แก้ไข รับเงินอื่นๆ) ──────────────────────

def get_next_other_receipt_no(db: Session, receipt_date_str: Optional[Any] = None) -> int:
    """Generate next running number for Other Receipts (CRM280 - BIKNB1 DCD 176) partitioned by month."""
    return get_next_biknb1_no(
        db,
        company="99",
        branch="00",
        doc_code="176",
        date_str=receipt_date_str,
    )


@router.get("/other-receipts")
def list_other_receipts(
    search: Optional[str] = Query(None, description="Search Doc No, Customer Code, Name, Narration, Cheque No"),
    payment_type: Optional[str] = Query("ALL", description="Payment Type filter (ALL, 1=Cash, 2=Transfer, 3=Cheque, 4=Credit Card)"),
    status: Optional[str] = Query("ALL", description="Status filter (ALL, A=Active, C=Cancelled)"),
    from_date: Optional[str] = Query(None, description="Date from (DD/MM/YY or YYYY-MM-DD)"),
    to_date: Optional[str] = Query(None, description="Date to (DD/MM/YY or YYYY-MM-DD)"),
    page: int = Query(1, ge=1),
    limit: int = Query(50, ge=1, le=500),
    db: Session = Depends(get_db),
):
    """List Other Receipts (AS/400 CRM280 - BIKRT4 where DCDRT4 = '176')"""
    p_num = page if isinstance(page, int) else 1
    l_num = limit if isinstance(limit, int) else 50
    offset = (p_num - 1) * l_num
    conditions = ["r.\"DCDRT4\" = '176'"]
    params: Dict[str, Any] = {"limit": l_num, "offset": offset}

    status_str = status if isinstance(status, str) else "ALL"
    if status_str and status_str.upper() != "ALL":
        if status_str.upper() == "A":
            conditions.append("(r.\"STSRT4\" IS NULL OR TRIM(r.\"STSRT4\") NOT IN ('C', 'I', 'X'))")
        elif status_str.upper() == "C":
            conditions.append("TRIM(r.\"STSRT4\") IN ('C', 'I', 'X')")

    ptype_str = payment_type if isinstance(payment_type, str) else "ALL"
    if ptype_str and ptype_str.upper() != "ALL":
        conditions.append("TRIM(r.\"NTYRT4\") = :ptype")
        params["ptype"] = ptype_str.strip()

    if from_date and isinstance(from_date, str):
        num_from = parse_date_to_as400_yymmdd(from_date)
        conditions.append("r.\"IDTRT4\" >= :from_date")
        params["from_date"] = num_from

    if to_date and isinstance(to_date, str):
        num_to = parse_date_to_as400_yymmdd(to_date)
        conditions.append("r.\"IDTRT4\" <= :to_date")
        params["to_date"] = num_to

    if search and isinstance(search, str) and search.strip():
        s = f"%{search.strip()}%"
        conditions.append("""
            (CAST(r."DNORT4" AS TEXT) ILIKE :s
             OR r."CNORT4" ILIKE :s
             OR r."REFRT4" ILIKE :s
             OR r."NARRT4" ILIKE :s
             OR r."NOTRT4" ILIKE :s
             OR CAST(r."RDNRT4" AS TEXT) ILIKE :s
             OR c."TNMCM1" ILIKE :s
             OR o."SEROT5" ILIKE :s
             OR b."TNMCDE" ILIKE :s)
        """)
        params["s"] = s

    where_clause = " AND ".join(conditions)

    # Stats summary
    stats_sql = text(f"""
        SELECT 
            COUNT(*) AS total_count,
            COUNT(*) FILTER (WHERE r."STSRT4" IS NULL OR TRIM(r."STSRT4") NOT IN ('C', 'I', 'X')) AS active_count,
            COUNT(*) FILTER (WHERE TRIM(r."STSRT4") IN ('C', 'I', 'X')) AS cancelled_count,
            COALESCE(SUM(r."AMTRT4") FILTER (WHERE r."STSRT4" IS NULL OR TRIM(r."STSRT4") NOT IN ('C', 'I', 'X')), 0) AS total_amount
        FROM iszdta."BIKRT4" r
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(r."CNORT4") = TRIM(c."CNOCM1")
        LEFT JOIN iszdta."BIKOT5" o ON o."ORDOT5" = r."RDNRT4" AND o."SEQOT5" = 0
        LEFT JOIN iszdta."BIKCDE" b ON b."CIDCDE" = 'BK' AND TRIM(b."CNOCDE") = TRIM(r."BAKRT4")
        WHERE {where_clause}
    """)
    stats_row = db.execute(stats_sql, params).mappings().fetchone()
    total_count = stats_row["total_count"] if stats_row else 0
    active_count = stats_row["active_count"] if stats_row else 0
    cancelled_count = stats_row["cancelled_count"] if stats_row else 0
    total_amount = float(stats_row["total_amount"] or 0) if stats_row else 0.0

    # Data rows
    data_sql = text(f"""
        SELECT 
            r."DNORT4" AS doc_no,
            r."IDTRT4" AS receipt_date_raw,
            r."YARRT4" AS doc_year,
            TRIM(r."CMPRT4") AS company_code,
            TRIM(r."BRNRT4") AS branch_code,
            TRIM(r."CNORT4") AS customer_code,
            COALESCE(
                NULLIF(TRIM(c."TNMCM1"), ''),
                NULLIF(TRIM(CONCAT(
                    CASE WHEN m."PREMAS" = '1' THEN 'นาย' 
                         WHEN m."PREMAS" = '2' THEN 'นาง' 
                         WHEN m."PREMAS" = '3' THEN 'น.ส.' 
                         ELSE '' END,
                    m."FNMMAS", ' ', m."LNMMAS"
                )), ''),
                NULLIF(TRIM(r."REFRT4"), ''),
                TRIM(r."CNORT4")
            ) AS customer_name,
            r."RDNRT4" AS booking_order_no,
            TRIM(r."RDCRT4") AS order_year_code,
            COALESCE(TRIM(o."SEROT5"), '') AS chassis_no,
            COALESCE(TRIM(o."PRDOT5"), '') AS model_code,
            COALESCE(TRIM(p."TN1PM1"), '') AS model_name,
            COALESCE(r."AMTRT4", 0) AS amount,
            COALESCE(TRIM(r."NTYRT4"), '1') AS payment_type,
            COALESCE(TRIM(r."BAKRT4"), '') AS bank_code,
            COALESCE(TRIM(b."TNMCDE"), '') AS bank_name,
            COALESCE(TRIM(r."NOTRT4"), '') AS cheque_no,
            r."DDTRT4" AS cheque_date_raw,
            COALESCE(TRIM(r."PINRT4"), 'L') AS clearing_type,
            COALESCE(TRIM(r."TCFRT4"), '1') AS customer_category,
            COALESCE(TRIM(r."NARRT4"), '') AS narration,
            CASE 
                WHEN TRIM(r."STSRT4") IN ('C', 'I', 'X') THEN 'C'
                ELSE 'A'
            END AS status
        FROM iszdta."BIKRT4" r
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(r."CNORT4") = TRIM(c."CNOCM1")
        LEFT JOIN iszdta."BIKMAS" m ON m."EPNMAS" = CAST(NULLIF(REGEXP_REPLACE(SUBSTRING(TRIM(r."CNORT4"), 2), '[^0-9]', '', 'g'), '') AS NUMERIC)
        LEFT JOIN iszdta."BIKOT5" o ON o."ORDOT5" = r."RDNRT4" AND o."SEQOT5" = 0
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(o."PRDOT5") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKCDE" b ON b."CIDCDE" = 'BK' AND TRIM(b."CNOCDE") = TRIM(r."BAKRT4")
        WHERE {where_clause}
        ORDER BY r."DNORT4" DESC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(data_sql, params).mappings().fetchall()

    def format_yymmdd(num: Optional[int]) -> str:
        if not num:
            return ""
        s = str(num).zfill(6)
        return f"{s[4:6]}/{s[2:4]}/{s[0:2]}"

    def payment_name(pt: str) -> str:
        mapping = {"1": "เงินสด", "2": "โอนเงิน", "3": "เช็ค", "4": "บัตรเครดิต"}
        return mapping.get(pt, "อื่นๆ")

    items = []
    for r in rows:
        pt = r["payment_type"] or "1"
        st = r["status"]
        items.append({
            "doc_no": int(r["doc_no"]),
            "receipt_date": format_yymmdd(r["receipt_date_raw"]),
            "receipt_date_raw": r["receipt_date_raw"],
            "company_code": r["company_code"] or "99",
            "branch_code": r["branch_code"] or "00",
            "customer_code": r["customer_code"] or "",
            "customer_name": r["customer_name"] or "",
            "booking_order_no": int(r["booking_order_no"]) if r["booking_order_no"] else None,
            "order_year_code": r["order_year_code"] or "",
            "chassis_no": r["chassis_no"] or "",
            "model_code": r["model_code"] or "",
            "model_name": r["model_name"] or "",
            "amount": float(r["amount"] or 0),
            "payment_type": pt,
            "payment_type_name": payment_name(pt),
            "bank_code": r["bank_code"] or "",
            "bank_name": r["bank_name"] or "",
            "cheque_no": r["cheque_no"] or "",
            "cheque_date": format_yymmdd(r["cheque_date_raw"]),
            "clearing_type": r["clearing_type"] or "L",
            "clearing_type_name": "ในเขต (Local)" if (r["clearing_type"] or "L") == "L" else "นอกเขต (Upcountry)",
            "customer_category": r["customer_category"] or "1",
            "narration": r["narration"] or "",
            "status": st,
            "status_name": "ยกเลิก" if st == "C" else "ปกติ",
        })

    return {
        "items": items,
        "total_count": total_count,
        "active_count": active_count,
        "cancelled_count": cancelled_count,
        "total_amount": total_amount,
        "page": page,
        "limit": limit,
        "total_pages": (total_count + limit - 1) // limit if total_count > 0 else 1,
    }


@router.get("/other-receipts/next-no")
def get_next_other_receipt_no_endpoint(
    receipt_date: Optional[str] = Query(None, description="Receipt Date (DD/MM/YY or YYYY-MM-DD)"),
    db: Session = Depends(get_db),
):
    next_no = get_next_other_receipt_no(db, receipt_date)
    return {"next_doc_no": next_no}


@router.get("/other-receipts/{doc_no}")
def get_other_receipt_details(doc_no: int, db: Session = Depends(get_db)):
    sql = text("""
        SELECT 
            r."DNORT4" AS doc_no,
            r."IDTRT4" AS receipt_date_raw,
            r."YARRT4" AS doc_year,
            TRIM(r."CMPRT4") AS company_code,
            TRIM(r."BRNRT4") AS branch_code,
            TRIM(r."CNORT4") AS customer_code,
            COALESCE(
                NULLIF(TRIM(c."TNMCM1"), ''),
                NULLIF(TRIM(CONCAT(
                    CASE WHEN m."PREMAS" = '1' THEN 'นาย' 
                         WHEN m."PREMAS" = '2' THEN 'นาง' 
                         WHEN m."PREMAS" = '3' THEN 'น.ส.' 
                         ELSE '' END,
                    m."FNMMAS", ' ', m."LNMMAS"
                )), ''),
                NULLIF(TRIM(r."REFRT4"), ''),
                TRIM(r."CNORT4")
            ) AS customer_name,
            COALESCE(TRIM(c."TA1CM1"), TRIM(m."AD1MAS"), '') AS customer_address1,
            COALESCE(TRIM(c."TA2CM1"), TRIM(m."AD2MAS"), '') AS customer_address2,
            r."RDNRT4" AS booking_order_no,
            TRIM(r."RDCRT4") AS order_year_code,
            COALESCE(TRIM(o."SEROT5"), '') AS chassis_no,
            COALESCE(TRIM(o."STYOT5"), '') AS engine_no,
            COALESCE(TRIM(o."PRDOT5"), '') AS model_code,
            COALESCE(TRIM(p."TN1PM1"), '') AS model_name,
            COALESCE(TRIM(col."TNMCDE"), '') AS color_name,
            COALESCE(r."AMTRT4", 0) AS amount,
            COALESCE(TRIM(r."NTYRT4"), '1') AS payment_type,
            COALESCE(TRIM(r."BAKRT4"), '') AS bank_code,
            COALESCE(TRIM(b."TNMCDE"), '') AS bank_name,
            COALESCE(TRIM(r."NOTRT4"), '') AS cheque_no,
            r."DDTRT4" AS cheque_date_raw,
            COALESCE(TRIM(r."PINRT4"), 'L') AS clearing_type,
            COALESCE(TRIM(r."TCFRT4"), '1') AS customer_category,
            COALESCE(TRIM(r."NARRT4"), '') AS narration,
            CASE 
                WHEN TRIM(r."STSRT4") IN ('C', 'I', 'X') THEN 'C'
                ELSE 'A'
            END AS status
        FROM iszdta."BIKRT4" r
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(r."CNORT4") = TRIM(c."CNOCM1")
        LEFT JOIN iszdta."BIKMAS" m ON m."EPNMAS" = CAST(NULLIF(REGEXP_REPLACE(SUBSTRING(TRIM(r."CNORT4"), 2), '[^0-9]', '', 'g'), '') AS NUMERIC)
        LEFT JOIN iszdta."BIKOT5" o ON o."ORDOT5" = r."RDNRT4" AND o."SEQOT5" = 0
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(o."PRDOT5") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKCDE" col ON col."CIDCDE" = 'IC' AND TRIM(col."CNOCDE") = TRIM(o."COLOT5")
        LEFT JOIN iszdta."BIKCDE" b ON b."CIDCDE" = 'BK' AND TRIM(b."CNOCDE") = TRIM(r."BAKRT4")
        WHERE r."DCDRT4" = '176' AND r."DNORT4" = :doc_no
    """)
    r = db.execute(sql, {"doc_no": doc_no}).mappings().fetchone()
    if not r:
        raise HTTPException(status_code=404, detail=f"ไม่พบข้อมูลใบเสร็จรับเงินอื่นๆ เลขที่ {doc_no}")

    def format_yymmdd(num: Optional[int]) -> str:
        if not num:
            return ""
        s = str(num).zfill(6)
        return f"{s[4:6]}/{s[2:4]}/{s[0:2]}"

    def payment_name(pt: str) -> str:
        mapping = {"1": "เงินสด", "2": "โอนเงิน", "3": "เช็ค", "4": "บัตรเครดิต"}
        return mapping.get(pt, "อื่นๆ")

    pt = r["payment_type"] or "1"
    st = r["status"]
    return {
        "doc_no": int(r["doc_no"]),
        "receipt_date": format_yymmdd(r["receipt_date_raw"]),
        "receipt_date_raw": r["receipt_date_raw"],
        "company_code": r["company_code"] or "99",
        "branch_code": r["branch_code"] or "00",
        "customer_code": r["customer_code"] or "",
        "customer_name": r["customer_name"] or "",
        "customer_address1": r["customer_address1"] or "",
        "customer_address2": r["customer_address2"] or "",
        "booking_order_no": int(r["booking_order_no"]) if r["booking_order_no"] else None,
        "order_year_code": r["order_year_code"] or "",
        "chassis_no": r["chassis_no"] or "",
        "engine_no": r["engine_no"] or "",
        "model_code": r["model_code"] or "",
        "model_name": r["model_name"] or "",
        "color_name": r["color_name"] or "",
        "amount": float(r["amount"] or 0),
        "payment_type": pt,
        "payment_type_name": payment_name(pt),
        "bank_code": r["bank_code"] or "",
        "bank_name": r["bank_name"] or "",
        "cheque_no": r["cheque_no"] or "",
        "cheque_date": format_yymmdd(r["cheque_date_raw"]),
        "clearing_type": r["clearing_type"] or "L",
        "clearing_type_name": "ในเขต (Local)" if (r["clearing_type"] or "L") == "L" else "นอกเขต (Upcountry)",
        "customer_category": r["customer_category"] or "1",
        "narration": r["narration"] or "",
        "status": st,
        "status_name": "ยกเลิก" if st == "C" else "ปกติ",
    }


@router.post("/other-receipts")
def create_other_receipt(req: OtherReceiptCreateRequest, db: Session = Depends(get_db)):
    rec_date_num = parse_date_to_as400_yymmdd(req.receipt_date)
    year_2d = int(str(rec_date_num).zfill(6)[:2])

    doc_no = req.doc_no
    if not doc_no or doc_no <= 0:
        doc_no = get_next_other_receipt_no(db, req.receipt_date)

    chk = db.execute(text('SELECT 1 FROM iszdta."BIKRT4" WHERE "DCDRT4" = \'176\' AND "DNORT4" = :doc_no'), {"doc_no": doc_no}).scalar()
    if chk:
        raise HTTPException(status_code=400, detail=f"เลขที่ใบเสร็จรับเงิน {doc_no} มีอยู่ในระบบแล้ว")

    cheque_date_num = parse_date_to_as400_yymmdd(req.cheque_date) if req.cheque_date else rec_date_num
    cust_code = (req.customer_code or "").strip()
    cust_name = (req.customer_name or "").strip()
    narr = (req.narration or "").strip()
    if not narr:
        narr = f"รับเงิน {cust_name}".strip()

    sql_ins = text("""
        INSERT INTO iszdta."BIKRT4" (
            "STSRT4", "YARRT4", "CMPRT4", "BRNRT4", "CNORT4",
            "RDCRT4", "RDNRT4", "RSQRT4", "RDTRT4", "DEPRT4",
            "PTPRT4", "IDTRT4", "DCDRT4", "DNORT4", "SEQRT4",
            "CYTRT4", "CYRRT4", "TYPRT4", "ATPRT4", "CATRT4",
            "AMTRT4", "CTPRT4", "CPSRT4", "DDTRT4", "PINRT4",
            "BAKRT4", "NOTRT4", "NTYRT4", "TGLRT4", "RGCRT4",
            "RGDRT4", "RGSRT4", "RADRT4", "TCFRT4", "PTYRT4",
            "REFRT4", "NARRT4"
        ) VALUES (
            'A', :yar, :cmp, :brn, :cno,
            :rdc, :rdn, 0, :rec_date, '01',
            'P', :rec_date, '176', :dno, 1,
            'BHT', 1.0000, '27', 'C', :amt,
            :amt, '', '', :cq_date, :pin,
            :bak, :cq_no, :nty, 'N', '421',
            :dno, 1, '', :tcf, '2',
            :ref, :narr
        )
    """)
    db.execute(sql_ins, {
        "yar": year_2d,
        "cmp": req.company_code or "99",
        "brn": req.branch_code or "00",
        "cno": cust_code,
        "rdc": str(req.order_year or year_2d),
        "rdn": req.order_no or 0,
        "rec_date": rec_date_num,
        "dno": doc_no,
        "amt": req.amount,
        "cq_date": cheque_date_num,
        "pin": req.clearing_type or "L",
        "bak": (req.bank_code or "").strip(),
        "cq_no": (req.cheque_no or "").strip(),
        "nty": req.payment_type or "1",
        "tcf": req.customer_category or "1",
        "ref": cust_name[:20],
        "narr": narr[:60],
    })
    db.commit()
    return {"success": True, "message": f"บันทึกใบเสร็จรับเงินอื่นๆ เลขที่ {doc_no} สำเร็จ", "doc_no": doc_no}


@router.put("/other-receipts/{doc_no}")
def update_other_receipt(doc_no: int, req: OtherReceiptCreateRequest, db: Session = Depends(get_db)):
    chk = db.execute(text('SELECT 1 FROM iszdta."BIKRT4" WHERE "DCDRT4" = \'176\' AND "DNORT4" = :doc_no'), {"doc_no": doc_no}).scalar()
    if not chk:
        raise HTTPException(status_code=404, detail=f"ไม่พบข้อมูลใบเสร็จรับเงินอื่นๆ เลขที่ {doc_no}")

    rec_date_num = parse_date_to_as400_yymmdd(req.receipt_date)
    cheque_date_num = parse_date_to_as400_yymmdd(req.cheque_date) if req.cheque_date else rec_date_num
    cust_code = (req.customer_code or "").strip()
    cust_name = (req.customer_name or "").strip()
    narr = (req.narration or "").strip()
    if not narr:
        narr = f"รับเงิน {cust_name}".strip()

    sql_upd = text("""
        UPDATE iszdta."BIKRT4" SET
            "CNORT4" = :cno,
            "RDCRT4" = :rdc,
            "RDNRT4" = :rdn,
            "IDTRT4" = :rec_date,
            "AMTRT4" = :amt,
            "CATRT4" = :amt,
            "DDTRT4" = :cq_date,
            "PINRT4" = :pin,
            "BAKRT4" = :bak,
            "NOTRT4" = :cq_no,
            "NTYRT4" = :nty,
            "TCFRT4" = :tcf,
            "REFRT4" = :ref,
            "NARRT4" = :narr
        WHERE "DCDRT4" = '176' AND "DNORT4" = :doc_no
    """)
    db.execute(sql_upd, {
        "cno": cust_code,
        "rdc": str(req.order_year or 26),
        "rdn": req.order_no or 0,
        "rec_date": rec_date_num,
        "amt": req.amount,
        "cq_date": cheque_date_num,
        "pin": req.clearing_type or "L",
        "bak": (req.bank_code or "").strip(),
        "cq_no": (req.cheque_no or "").strip(),
        "nty": req.payment_type or "1",
        "tcf": req.customer_category or "1",
        "ref": cust_name[:20],
        "narr": narr[:60],
        "doc_no": doc_no,
    })
    db.commit()
    return {"success": True, "message": f"แก้ไขใบเสร็จรับเงินอื่นๆ เลขที่ {doc_no} สำเร็จ", "doc_no": doc_no}


@router.post("/other-receipts/{doc_no}/cancel")
def cancel_other_receipt(doc_no: int, db: Session = Depends(get_db)):
    chk = db.execute(text('SELECT "STSRT4" FROM iszdta."BIKRT4" WHERE "DCDRT4" = \'176\' AND "DNORT4" = :doc_no'), {"doc_no": doc_no}).fetchone()
    if not chk:
        raise HTTPException(status_code=404, detail=f"ไม่พบข้อมูลใบเสร็จรับเงินอื่นๆ เลขที่ {doc_no}")

    current_status = chk[0] or ""
    if current_status.strip() in ['C', 'I', 'X']:
        raise HTTPException(status_code=400, detail=f"ใบเสร็จรับเงินเลขที่ {doc_no} ถูกยกเลิกไปแล้ว")

    db.execute(text("""
        UPDATE iszdta."BIKRT4" SET
            "STSRT4" = 'C'
        WHERE "DCDRT4" = '176' AND "DNORT4" = :doc_no
    """), {"doc_no": doc_no})
    db.commit()
    return {"success": True, "message": f"ยกเลิกใบเสร็จรับเงินอื่นๆ เลขที่ {doc_no} เรียบร้อยแล้ว"}


# ─── CRM200: Fuel Coupon Deduction Models & Endpoints ─────────────────────────

class CouponCutRequest(BaseModel):
    order_no: int
    order_year: Optional[int] = 26
    doc_code: Optional[str] = "102"
    seq_no: Optional[int] = None
    company_code: Optional[str] = "99"
    branch_code: Optional[str] = "00"
    department_code: Optional[str] = None
    coupon_code: Optional[str] = None
    coupon_no: str
    cut_date: str  # DD/MM/YY or DD/MM/YYYY or YYYY-MM-DD


class CouponCancelRequest(BaseModel):
    order_no: int
    order_year: Optional[int] = None
    company_code: Optional[str] = "99"
    branch_code: Optional[str] = "00"
    doc_code: Optional[str] = "102"
    seq_no: Optional[int] = None


@router.get("/coupons")
def list_coupons(
    search: Optional[str] = None,
    status: Optional[str] = "ALL",  # ALL, PENDING, CUT
    company_code: Optional[str] = None,
    branch_code: Optional[str] = None,
    from_date: Optional[str] = None,
    to_date: Optional[str] = None,
    page: int = Query(1, ge=1),
    limit: int = Query(50, ge=1, le=500),
    db: Session = Depends(get_db)
):
    """
    List fuel & campaign coupons for Car Sales (CRM200S SFL03 / SFL04).
    Joins BIKOM5 (pending/deducted campaign lines) and BIKCPN (already cut coupons).
    """
    page_val = int(page.default if hasattr(page, 'default') else page)
    limit_val = int(limit.default if hasattr(limit, 'default') else limit)
    cmp_code = company_code or "99"
    brn_code = branch_code or "00"

    from_date_num = parse_date_to_as400(from_date) if from_date else None
    to_date_num = parse_date_to_as400(to_date) if to_date else None

    # Base CTE combining BIKOM5 coupon lines and standalone BIKCPN records
    cte_query = """
    WITH om5_coupons AS (
        SELECT 
            TRIM(m."CMPOM5") as company_code,
            TRIM(m."BRNOM5") as branch_code,
            TRIM(COALESCE(m."DEPOM5", '')) as dept_code,
            m."YAROM5" as order_year,
            TRIM(COALESCE(m."DCDOM5", '102')) as doc_code,
            m."ORDOM5" as order_no,
            m."SEQOM5" as seq_no,
            m."ODTOM5" as order_date_num,
            TRIM(COALESCE(m."CNOOM5", '')) as customer_code,
            TRIM(COALESCE(m."SEROM5", '')) as chassis_no,
            TRIM(COALESCE(m."STYOM5", '')) as engine_no,
            TRIM(COALESCE(m."PRDOM5", '')) as model_code,
            TRIM(COALESCE(m."FPDOM5", '')) as coupon_code,
            COALESCE(m."FQ1OM5", 1) as qty,
            COALESCE(m."FU1OM5", 0) as unit_price,
            (COALESCE(m."FQ1OM5", 1) * COALESCE(m."FU1OM5", 0)) as amount,
            TRIM(COALESCE(c."DNOCPN", '')) as coupon_no,
            c."DATCPN" as cut_date_num,
            COALESCE(
                NULLIF(TRIM(cm."TNMCM1"), ''),
                (
                    SELECT TRIM(REGEXP_REPLACE(r."NARRT4", '^.*?(นาย|นางสาว|น\\.ส\\.|นาง|บริษัท|หจก\\.|บจก\\.)', '\\1'))
                    FROM iszdta."BIKRT4" r
                    WHERE TRIM(r."CNORT4") = TRIM(m."CNOOM5") AND r."NARRT4" IS NOT NULL AND TRIM(r."NARRT4") != ''
                    LIMIT 1
                ),
                (
                    SELECT TRIM(REGEXP_REPLACE(r7."NARRT7", '^.*?(นาย|นางสาว|น\\.ส\\.|นาง|บริษัท|หจก\\.|บจก\\.)', '\\1'))
                    FROM iszdta."BIKRT7" r7
                    WHERE (TRIM(r7."CNORT7") = TRIM(m."CNOOM5") OR r7."RORRT7" = m."ORDOM5") 
                      AND r7."NARRT7" IS NOT NULL AND TRIM(r7."NARRT7") != ''
                    LIMIT 1
                ),
                NULLIF(TRIM(CONCAT(
                    CASE WHEN mas."PREMAS" = '1' THEN 'นาย' 
                         WHEN mas."PREMAS" = '2' THEN 'นาง' 
                         WHEN mas."PREMAS" = '3' THEN 'น.ส.' 
                         ELSE '' END,
                    TRIM(COALESCE(mas."FNMMAS", '')), ' ',
                    TRIM(COALESCE(mas."LNMMAS", ''))
                )), ''),
                TRIM(m."CNOOM5")
            ) as customer_name,
            TRIM(COALESCE(pm."TN1PM1", pm."EN1PM1", m."PRDOM5", '')) as model_name,
            CASE 
                WHEN TRIM(m."FRDOM5") = 'Y' OR (c."DNOCPN" IS NOT NULL AND TRIM(c."DNOCPN") != '') THEN true
                ELSE false
            END as is_cut,
            inv."APNOM5" as invoice_no,
            inv."APDOM5" as invoice_date_num
        FROM iszdta."BIKOM5" m
        LEFT JOIN iszdta."BIKCPN" c 
          ON TRIM(m."CMPOM5") = TRIM(c."CMPCPN") 
         AND TRIM(m."BRNOM5") = TRIM(c."BRNCPN") 
         AND m."ORDOM5" = c."ORDCPN" 
         AND TRIM(m."DCDOM5") = TRIM(c."DCDCPN")
        LEFT JOIN iszdta."BIKCM1" cm ON TRIM(cm."CNOCM1") = TRIM(m."CNOOM5")
        LEFT JOIN iszdta."BIKMAS" mas ON mas."EPNMAS" = CAST(NULLIF(REGEXP_REPLACE(SUBSTRING(TRIM(m."CNOOM5"), 2), '[^0-9]', '', 'g'), '') AS NUMERIC)
        LEFT JOIN iszdta."BIKPM1" pm ON TRIM(pm."ITNPM1") = TRIM(m."PRDOM5")
        LEFT JOIN LATERAL (
            SELECT inv_sub."APNOM5", inv_sub."APDOM5"
            FROM iszdta."BIKOM5" inv_sub 
            WHERE inv_sub."CMPOM5" = m."CMPOM5" AND inv_sub."BRNOM5" = m."BRNOM5" AND inv_sub."ORDOM5" = m."ORDOM5" AND inv_sub."APNOM5" IS NOT NULL AND inv_sub."APNOM5" > 0
            LIMIT 1
        ) inv ON true
        WHERE m."FPDOM5" LIKE 'CP%'
    ),
    cpn_only AS (
        SELECT 
            TRIM(c."CMPCPN") as company_code,
            TRIM(c."BRNCPN") as branch_code,
            TRIM(COALESCE(c."DEPCPN", '')) as dept_code,
            c."YARCPN" as order_year,
            TRIM(COALESCE(c."DCDCPN", '102')) as doc_code,
            c."ORDCPN" as order_no,
            0 as seq_no,
            c."ODTCPN" as order_date_num,
            TRIM(COALESCE(c."CNOCPN", '')) as customer_code,
            TRIM(COALESCE(c."SERCPN", '')) as chassis_no,
            TRIM(COALESCE(c."STYCPN", '')) as engine_no,
            TRIM(COALESCE(m."PRDOM5", '')) as model_code,
            TRIM(COALESCE(c."FPDCPN", '')) as coupon_code,
            COALESCE(c."FQ1CPN", 1) as qty,
            COALESCE(c."FU1CPN", 0) as unit_price,
            (COALESCE(c."FQ1CPN", 1) * COALESCE(c."FU1CPN", 0)) as amount,
            TRIM(COALESCE(c."DNOCPN", '')) as coupon_no,
            c."DATCPN" as cut_date_num,
            COALESCE(
                NULLIF(TRIM(cm."TNMCM1"), ''),
                (
                    SELECT TRIM(REGEXP_REPLACE(r."NARRT4", '^.*?(นาย|นางสาว|น\\.ส\\.|นาง|บริษัท|หจก\\.|บจก\\.)', '\\1'))
                    FROM iszdta."BIKRT4" r
                    WHERE TRIM(r."CNORT4") = TRIM(c."CNOCPN") AND r."NARRT4" IS NOT NULL AND TRIM(r."NARRT4") != ''
                    LIMIT 1
                ),
                (
                    SELECT TRIM(REGEXP_REPLACE(r7."NARRT7", '^.*?(นาย|นางสาว|น\\.ส\\.|นาง|บริษัท|หจก\\.|บจก\\.)', '\\1'))
                    FROM iszdta."BIKRT7" r7
                    WHERE (TRIM(r7."CNORT7") = TRIM(c."CNOCPN") OR r7."RORRT7" = c."ORDCPN") 
                      AND r7."NARRT7" IS NOT NULL AND TRIM(r7."NARRT7") != ''
                    LIMIT 1
                ),
                NULLIF(TRIM(CONCAT(
                    CASE WHEN mas."PREMAS" = '1' THEN 'นาย' 
                         WHEN mas."PREMAS" = '2' THEN 'นาง' 
                         WHEN mas."PREMAS" = '3' THEN 'น.ส.' 
                         ELSE '' END,
                    TRIM(COALESCE(mas."FNMMAS", '')), ' ',
                    TRIM(COALESCE(mas."LNMMAS", ''))
                )), ''),
                TRIM(c."CNOCPN")
            ) as customer_name,
            TRIM(COALESCE(pm."TN1PM1", pm."EN1PM1", m."PRDOM5", '')) as model_name,
            true as is_cut,
            inv."APNOM5" as invoice_no,
            inv."APDOM5" as invoice_date_num
        FROM iszdta."BIKCPN" c
        LEFT JOIN iszdta."BIKCM1" cm ON TRIM(cm."CNOCM1") = TRIM(c."CNOCPN")
        LEFT JOIN iszdta."BIKMAS" mas ON mas."EPNMAS" = CAST(NULLIF(REGEXP_REPLACE(SUBSTRING(TRIM(c."CNOCPN"), 2), '[^0-9]', '', 'g'), '') AS NUMERIC)
        LEFT JOIN LATERAL (
            SELECT m_sub."PRDOM5"
            FROM iszdta."BIKOM5" m_sub 
            WHERE m_sub."ORDOM5" = c."ORDCPN" AND m_sub."PRDOM5" IS NOT NULL AND TRIM(m_sub."PRDOM5") != ''
            LIMIT 1
        ) m ON true
        LEFT JOIN iszdta."BIKPM1" pm ON TRIM(pm."ITNPM1") = TRIM(m."PRDOM5")
        LEFT JOIN LATERAL (
            SELECT inv_sub."APNOM5", inv_sub."APDOM5"
            FROM iszdta."BIKOM5" inv_sub 
            WHERE inv_sub."CMPOM5" = c."CMPCPN" AND inv_sub."BRNOM5" = c."BRNCPN" AND inv_sub."ORDOM5" = c."ORDCPN" AND inv_sub."APNOM5" IS NOT NULL AND inv_sub."APNOM5" > 0
            LIMIT 1
        ) inv ON true
        WHERE NOT EXISTS (
            SELECT 1 FROM iszdta."BIKOM5" om 
            WHERE TRIM(om."CMPOM5") = TRIM(c."CMPCPN") 
              AND TRIM(om."BRNOM5") = TRIM(c."BRNCPN") 
              AND om."ORDOM5" = c."ORDCPN" 
              AND TRIM(om."DCDOM5") = TRIM(c."DCDCPN")
              AND om."FPDOM5" LIKE 'CP%'
        )
    ),
    all_coupons AS (
        SELECT * FROM om5_coupons
        UNION ALL
        SELECT * FROM cpn_only
    )
    """

    where_clauses = ["1=1"]
    params: Dict[str, Any] = {}

    if status and status.upper() == "PENDING":
        where_clauses.append("is_cut = false")
    elif status and status.upper() == "CUT":
        where_clauses.append("is_cut = true")

    if search and search.strip():
        s = f"%{search.strip()}%"
        where_clauses.append("""(
            CAST(order_no AS text) ILIKE :s
            OR customer_code ILIKE :s
            OR customer_name ILIKE :s
            OR chassis_no ILIKE :s
            OR engine_no ILIKE :s
            OR coupon_code ILIKE :s
            OR coupon_no ILIKE :s
            OR model_code ILIKE :s
            OR model_name ILIKE :s
        )""")
        params["s"] = s

    if from_date_num:
        where_clauses.append("order_date_num >= :from_date_num")
        params["from_date_num"] = from_date_num
    if to_date_num:
        where_clauses.append("order_date_num <= :to_date_num")
        params["to_date_num"] = to_date_num

    where_str = " AND ".join(where_clauses)

    # 1. Summary statistics
    sql_stats = text(f"""
        {cte_query}
        SELECT 
            COUNT(*) AS total_count,
            COALESCE(SUM(CASE WHEN is_cut THEN 1 ELSE 0 END), 0) AS cut_count,
            COALESCE(SUM(CASE WHEN NOT is_cut THEN 1 ELSE 0 END), 0) AS pending_count,
            COALESCE(SUM(amount), 0) AS total_amount
        FROM all_coupons
        WHERE {where_str}
    """)
    stats_row = db.execute(sql_stats, params).mappings().fetchone()
    total_count = stats_row["total_count"] if stats_row else 0
    cut_count = stats_row["cut_count"] if stats_row else 0
    pending_count = stats_row["pending_count"] if stats_row else 0
    total_amount = float(stats_row["total_amount"] or 0) if stats_row else 0.0

    # 2. Paginated rows
    offset = (page_val - 1) * limit_val
    params["limit"] = limit_val
    params["offset"] = offset

    sql_items = text(f"""
        {cte_query}
        SELECT *
        FROM all_coupons
        WHERE {where_str}
        ORDER BY is_cut ASC, order_no DESC, seq_no ASC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(sql_items, params).mappings().fetchall()

    def get_coupon_title(code: str) -> str:
        c = (code or "").strip().upper()
        if c == "CP101175":
            return "คูปองน้ำมัน (200.-)"
        elif c == "CP101176":
            return "คูปองน้ำมัน (400.-)"
        elif c == "CP105001":
            return "คูปองน้ำมันส่งมอบ (1,100.-)"
        elif c == "CP109223":
            return "คูปองแคมเปญพิเศษ (5,000.-)"
        elif c == "CP109233":
            return "คูปองแคมเปญส่วนลด"
        elif c == "CP120002":
            return "คูปองของแถมศูนย์บริการ"
        elif c == "CP120038NA":
            return "คูปองของแถมศูนย์บริการพิเศษ"
        elif "วิริยะ" in c:
            return f"คูปองประกันภัยวิริยะ ({c})"
        elif "ธนชาต" in c:
            return f"คูปองประกันภัยธนชาต ({c})"
        elif c.startswith("CP-INS"):
            return f"คูปองประกันภัย ({c})"
        elif c.startswith("CP"):
            return f"คูปองของแถม ({c})"
        return c or "ของแถมศูนย์บริการ"

    items = []
    for r in rows:
        items.append({
            "order_no": int(r["order_no"]),
            "order_date": format_as400_date(r["order_date_num"]),
            "order_date_raw": int(r["order_date_num"]) if r["order_date_num"] else None,
            "order_year": int(r["order_year"]) if r["order_year"] else 26,
            "company_code": r["company_code"] or "99",
            "company_name": "บ.ระยองอีซูซุเซลส์ จก." if (r["company_code"] or "99") == "99" else r["company_code"],
            "branch_code": r["branch_code"] or "00",
            "branch_name": "สำนักงานใหญ่" if (r["branch_code"] or "00") == "00" else r["branch_code"],
            "department_code": r["dept_code"] or "",
            "customer_code": r["customer_code"] or "",
            "customer_name": r["customer_name"] or "",
            "model_code": r["model_code"] or "",
            "model_name": r["model_name"] or "",
            "chassis_no": r["chassis_no"] or "",
            "engine_no": r["engine_no"] or "",
            "coupon_code": r["coupon_code"] or "",
            "coupon_name": get_coupon_title(r["coupon_code"]),
            "qty": float(r["qty"] or 1),
            "unit_price": float(r["unit_price"] or 0),
            "amount": float(r["amount"] or 0),
            "is_cut": bool(r["is_cut"]),
            "coupon_no": r["coupon_no"] or "",
            "cut_date": format_as400_date(r["cut_date_num"]) if r["cut_date_num"] else "",
            "cut_date_raw": int(r["cut_date_num"]) if r["cut_date_num"] else None,
            "seq_no": int(r["seq_no"] or 0),
            "doc_code": r["doc_code"] or "102",
            "invoice_no": str(int(r["invoice_no"])) if r.get("invoice_no") else "",
            "invoice_date": format_as400_date(r.get("invoice_date_num")) if r.get("invoice_date_num") else "",
        })

    return {
        "items": items,
        "total_count": total_count,
        "cut_count": cut_count,
        "pending_count": pending_count,
        "total_amount": total_amount,
        "page": page_val,
        "limit": limit_val,
    }


@router.get("/coupons/{order_no}")
def get_coupon_detail(order_no: int, db: Session = Depends(get_db)):
    """Get coupon details for an order (CRM200 / CRR330)."""
    res = list_coupons(search=str(order_no), page=1, limit=50, db=db)
    items = [it for it in res["items"] if it["order_no"] == order_no]
    if not items:
        raise HTTPException(status_code=404, detail=f"ไม่พบข้อมูลคูปองของใบขอซื้อเลขที่ {order_no}")
    first = dict(items[0])
    first["coupons"] = items
    first["total_coupon_amount"] = sum(c["amount"] for c in items)
    return first


@router.post("/coupons/cut")
def cut_coupon(req: CouponCutRequest, db: Session = Depends(get_db)):
    """
    Cut/deduct coupon for car sales order (CRM200 UPDOM5 / UPDCPN).
    Updates or inserts BIKCPN with DNOCPN (coupon number) and DATCPN (cut date).
    Sets FRDOM5 = 'Y' in BIKOM5.
    """
    coupon_no = (req.coupon_no or "").strip()
    if not coupon_no:
        raise HTTPException(status_code=400, detail="กรุณาระบุเลขที่คูปอง")

    cut_date_num = parse_date_to_as400_yymmdd(req.cut_date)
    cmp_code = (req.company_code or "99").strip()
    brn_code = (req.branch_code or "00").strip()
    dcd_code = (req.doc_code or "102").strip()

    coupon_code_trim = (req.coupon_code or "").strip()

    # Find order details from BIKOM5
    where_om5 = ['TRIM("CMPOM5") = :cmp', 'TRIM("BRNOM5") = :brn', 'TRIM("DCDOM5") = :dcd', '"ORDOM5" = :ord']
    params_om5: Dict[str, Any] = {"cmp": cmp_code, "brn": brn_code, "dcd": dcd_code, "ord": req.order_no}
    if req.seq_no and req.seq_no > 0:
        where_om5.append('"SEQOM5" = :seq')
        params_om5["seq"] = req.seq_no
    elif coupon_code_trim:
        where_om5.append('TRIM("FPDOM5") = :fpd')
        params_om5["fpd"] = coupon_code_trim
    else:
        where_om5.append('"FPDOM5" LIKE \'CP%\'')

    om5_rows = db.execute(text(f"""
        SELECT * FROM iszdta."BIKOM5"
        WHERE {' AND '.join(where_om5)}
    """), params_om5).mappings().fetchall()

    first_om5 = om5_rows[0] if om5_rows else None
    actual_coupon_code = coupon_code_trim or (first_om5["FPDOM5"].strip() if first_om5 and first_om5["FPDOM5"] else "")

    # Check if BIKCPN already has this order and coupon
    check_cpn_sql = """
        SELECT 1 FROM iszdta."BIKCPN"
        WHERE TRIM("CMPCPN") = :cmp 
          AND TRIM("BRNCPN") = :brn 
          AND TRIM("DCDCPN") = :dcd 
          AND "ORDCPN" = :ord
    """
    check_cpn_params: Dict[str, Any] = {"cmp": cmp_code, "brn": brn_code, "dcd": dcd_code, "ord": req.order_no}
    if actual_coupon_code:
        check_cpn_sql += ' AND TRIM("FPDCPN") = :fpd'
        check_cpn_params["fpd"] = actual_coupon_code

    existing_cpn = db.execute(text(check_cpn_sql), check_cpn_params).fetchone()

    if existing_cpn:
        # Update existing record
        upd_sql = """
            UPDATE iszdta."BIKCPN" SET
                "DNOCPN" = :coupon_no,
                "DATCPN" = :cut_date,
                "STSCPN" = 'A'
            WHERE TRIM("CMPCPN") = :cmp 
              AND TRIM("BRNCPN") = :brn 
              AND TRIM("DCDCPN") = :dcd 
              AND "ORDCPN" = :ord
        """
        if actual_coupon_code:
            upd_sql += ' AND TRIM("FPDCPN") = :fpd'
        db.execute(text(upd_sql), {
            "coupon_no": coupon_no[:13],
            "cut_date": cut_date_num,
            "cmp": cmp_code,
            "brn": brn_code,
            "dcd": dcd_code,
            "ord": req.order_no,
            "fpd": actual_coupon_code
        })
    else:
        # Insert new record into BIKCPN
        if first_om5:
            db.execute(text("""
                INSERT INTO iszdta."BIKCPN" (
                    "STSCPN", "YARCPN", "CMPCPN", "BRNCPN", "DCDCPN", "ORDCPN",
                    "ODTCPN", "DEPCPN", "CNOCPN", "SERCPN", "STYCPN", "FPDCPN",
                    "FQ1CPN", "FU1CPN", "DNOCPN", "DATCPN"
                ) VALUES (
                    'A', :yar, :cmp, :brn, :dcd, :ord,
                    :odt, :dep, :cno, :ser, :sty, :fpd,
                    :fq1, :fu1, :coupon_no, :cut_date
                )
            """), {
                "yar": first_om5["YAROM5"] or req.order_year or 26,
                "cmp": cmp_code,
                "brn": brn_code,
                "dcd": dcd_code,
                "ord": req.order_no,
                "odt": first_om5["ODTOM5"] or 0,
                "dep": first_om5["DEPOM5"] or "",
                "cno": first_om5["CNOOM5"] or "",
                "ser": first_om5["SEROM5"] or "",
                "sty": first_om5["STYOM5"] or "",
                "fpd": actual_coupon_code,
                "fq1": first_om5["FQ1OM5"] or 1,
                "fu1": first_om5["FU1OM5"] or 0,
                "coupon_no": coupon_no[:13],
                "cut_date": cut_date_num,
            })
        else:
            db.execute(text("""
                INSERT INTO iszdta."BIKCPN" (
                    "STSCPN", "YARCPN", "CMPCPN", "BRNCPN", "DCDCPN", "ORDCPN",
                    "ODTCPN", "DEPCPN", "CNOCPN", "SERCPN", "STYCPN", "FPDCPN",
                    "FQ1CPN", "FU1CPN", "DNOCPN", "DATCPN"
                ) VALUES (
                    'A', :yar, :cmp, :brn, :dcd, :ord,
                    0, :dep, '', '', '', :fpd,
                    1, 0, :coupon_no, :cut_date
                )
            """), {
                "yar": req.order_year or 26,
                "cmp": cmp_code,
                "brn": brn_code,
                "dcd": dcd_code,
                "ord": req.order_no,
                "dep": req.department_code or "",
                "fpd": actual_coupon_code,
                "coupon_no": coupon_no[:13],
                "cut_date": cut_date_num,
            })

    # Set FRDOM5 = 'Y' in BIKOM5 for this specific line item
    upd_om5_sql = """
        UPDATE iszdta."BIKOM5" SET
            "FRDOM5" = 'Y'
        WHERE TRIM("CMPOM5") = :cmp 
          AND TRIM("BRNOM5") = :brn 
          AND TRIM("DCDOM5") = :dcd 
          AND "ORDOM5" = :ord
    """
    upd_om5_params: Dict[str, Any] = {"cmp": cmp_code, "brn": brn_code, "dcd": dcd_code, "ord": req.order_no}
    if req.seq_no and req.seq_no > 0:
        upd_om5_sql += ' AND "SEQOM5" = :seq'
        upd_om5_params["seq"] = req.seq_no
    elif actual_coupon_code:
        upd_om5_sql += ' AND TRIM("FPDOM5") = :fpd'
        upd_om5_params["fpd"] = actual_coupon_code
    else:
        upd_om5_sql += ' AND "FPDOM5" LIKE \'CP%\''

    db.execute(text(upd_om5_sql), upd_om5_params)
    db.commit()
    return {
        "success": True,
        "message": f"บันทึกตัดคูปองเลขที่ {coupon_no} สำหรับใบขอซื้อเลขที่ {req.order_no} เรียบร้อยแล้ว",
        "coupon_no": coupon_no,
        "order_no": req.order_no
    }


@router.post("/coupons/cancel")
def cancel_coupon(req: CouponCancelRequest, db: Session = Depends(get_db)):
    """
    Cancel/revert coupon deduction for car sales order (CRM200 UP@CPN).
    Deletes record from BIKCPN and resets FRDOM5 = 'N' in BIKOM5.
    """
    cmp_code = (req.company_code or "99").strip()
    brn_code = (req.branch_code or "00").strip()
    dcd_code = (req.doc_code or "102").strip()

    # Delete from BIKCPN
    del_sql = """
        DELETE FROM iszdta."BIKCPN"
        WHERE TRIM("CMPCPN") = :cmp 
          AND TRIM("BRNCPN") = :brn 
          AND TRIM("DCDCPN") = :dcd 
          AND "ORDCPN" = :ord
    """
    db.execute(text(del_sql), {
        "cmp": cmp_code,
        "brn": brn_code,
        "dcd": dcd_code,
        "ord": req.order_no
    })

    # Reset FRDOM5 = 'N' in BIKOM5
    upd_sql = """
        UPDATE iszdta."BIKOM5" SET
            "FRDOM5" = 'N'
        WHERE TRIM("CMPOM5") = :cmp 
          AND TRIM("BRNOM5") = :brn 
          AND TRIM("DCDOM5") = :dcd 
          AND "ORDOM5" = :ord
    """
    upd_params: Dict[str, Any] = {"cmp": cmp_code, "brn": brn_code, "dcd": dcd_code, "ord": req.order_no}
    if req.seq_no and req.seq_no > 0:
        upd_sql += ' AND "SEQOM5" = :seq'
        upd_params["seq"] = req.seq_no
    else:
        upd_sql += ' AND "FPDOM5" LIKE \'CP%\''

    db.execute(text(upd_sql), upd_params)
    db.commit()
    return {
        "success": True,
        "message": f"ยกเลิกการตัดคูปองของใบขอซื้อเลขที่ {req.order_no} เรียบร้อยแล้ว",
        "order_no": req.order_no
    }



