"""
Pydantic schemas and constants for RPM210C — Red Plate Deposit Receipt.
"""
from typing import List, Optional
from pydantic import BaseModel, Field


PAYMENT_METHOD_LABELS = {
    "1": "เงินสด",
    "2": "เงินโอน",
    "3": "เช็ค",
    "4": "บัตรเครดิต",
}

PAY_IN_LABELS = {
    "L": "ในเขต",
    "U": "ต่างจังหวัด",
}


class Rpm210PlateItem(BaseModel):
    department: str = "01"
    province_code: str = "01"
    plate_prefix: str
    plate_no: int
    amount: float


class Rpm210GlLineInput(BaseModel):
    seq: int = 1
    prefix: str = ""
    acct_code: str
    cheque_no: str = ""
    dcr: str = "D"  # D or C
    debit_amount: float = 0.0
    credit_amount: float = 0.0
    narration: str = ""
    status: str = "A"
    tax_link: str = "N"  # N, 1, 2


class Rpm210TaxLinkInput(BaseModel):
    tax_type: str = "1"  # 1=ซื้อ, 2=ขาย
    vendor_or_cust: str = ""
    tax_inv_no: str = ""
    tax_inv_date: str = ""
    division: str = "00"
    department: str = "01"
    acct_code: str = ""
    acct_name: str = ""
    currency_code: str = "BHT"
    currency_rate: float = 1.0
    amount: float = 0.0
    vat_flag: str = "Y"
    vat_type: str = "1"
    vat_amount: float = 0.0
    description: str = ""
    chassis_no: str = ""
    record_code: str = "4"


class Rpm210GlPreviewRequest(BaseModel):
    company_code: str = "99"
    branch_code: str = "00"
    customer_code: str = ""
    customer_short_name: str = ""
    payment_method: str = "1"
    bank_code: str = ""
    cheque_no: str = ""
    amount: float = 0.0
    plates: List[Rpm210PlateItem] = Field(default_factory=list)


class Rpm210SaveRequest(BaseModel):
    company_code: str = "99"
    branch_code: str = "00"
    period_mm: Optional[int] = None
    period_yy: Optional[int] = None
    receipt_date: str
    order_year: int
    order_no: int
    customer_code: str = ""
    payment_method: str = "1"
    bank_code: str = ""
    pay_in_type: str = ""
    cheque_no: str = ""
    cheque_date: str = ""
    amount: float
    remark: str = ""
    plates: List[Rpm210PlateItem] = Field(default_factory=list)
    gl_lines: Optional[List[Rpm210GlLineInput]] = None
    tax_link_item: Optional[Rpm210TaxLinkInput] = None


class Rpm210CancelRequest(BaseModel):
    reason: str = ""
