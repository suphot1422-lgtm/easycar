"""Pydantic schemas for ARM210C Receipt Processing."""
from typing import List, Optional
from pydantic import BaseModel, Field


class Arm210InvoiceAllocation(BaseModel):
    company_code: str = "99"
    branch_code: str = "00"
    dept_code: str = "01"
    fiscal_year: int = 26
    doc_code: str = "125"
    invoice_no: str = ""
    seq_no: int = 0
    invoice_date: str = ""
    currency_code: str = "BHT"
    exchange_rate: float = 1.0
    invoice_amount: float = 0.0
    balance_amount: float = 0.0
    amount_paid: float = 0.0
    before_vat: float = 0.0
    vat_amount: float = 0.0
    discount_amount: float = 0.0
    itp_flag: str = ""
    serial_no: str = ""
    has_vat: bool = True
    vat_flag: str = "Y"
    vat_rate: float = 7.0
    wht_type_code: str = ""
    wht_type_name: str = ""
    wht_rate: float = 0.0
    wht_amount: float = 0.0


class Arm210GlLine(BaseModel):
    seq_no: int = 0
    prefix_code: str = ""
    account_code: str = ""
    account_name: str = ""
    description: str = ""
    cheque_no: str = ""
    debit: float = 0.0
    credit: float = 0.0
    link_code: str = "N"
    status: str = "A"


class Arm210VatRecord(BaseModel):
    seq_no: int = 1
    status: str = "A"
    link_mode: str = "2"
    doc_type_opt: str = "1"
    doc_code: str = "112"
    branch_code: str = "00"
    dept_code: str = "01"
    tax_inv_no: str = ""
    tax_inv_date: str = ""
    customer_code: str = ""
    account_code: str = ""
    account_name: str = ""
    currency_code: str = "BHT"
    exchange_rate: float = 1.0
    currency_amount: float = 0.0
    amount: float = 0.0
    vat_flag: str = "Y"
    vat_type: str = "5"
    vat_rate: float = 7.0
    vat_amount: float = 0.0
    serial_no: str = ""


class Arm210WhtRecord(BaseModel):
    seq_no: int = 1
    status: str = "A"
    wht_mode: str = "R"
    branch_code: str = "00"
    dept_code: str = "01"
    pay_date: str = ""
    account_code: str = ""
    account_name: str = ""
    payee_name: str = ""
    address1: str = ""
    address2: str = ""
    tax_id: str = ""
    cert_date: str = ""
    income_type: str = ""
    income_type_name: str = ""
    wht_rate: float = 3.0
    base_amount: float = 0.0
    wht_amount: float = 0.0


class Arm210PreviewGlRequest(BaseModel):
    company_code: str = "99"
    branch_code: str = "00"
    period_month: int = 1
    period_year: int = 26
    receipt_no: Optional[int] = None
    receipt_category: str = "C"
    ref_receipt_no: str = ""
    receipt_date: str = ""
    customer_group: str = "2"
    customer_code: str = ""
    display_from_year: int = 25
    payment_type: str = "1"
    payment_amount: float = 0.0
    payin_type: str = ""
    bank_code: str = ""
    cheque_no: str = ""
    cheque_date: str = ""
    gl_description: str = ""
    withholding_tax_flag: str = "N"
    is_advance: bool = False
    dept_code: str = "01"
    refer_sales_inv: str = "Y"
    allocations: List[Arm210InvoiceAllocation] = Field(default_factory=list)


class Arm210SaveRequest(Arm210PreviewGlRequest):
    gl_lines: List[Arm210GlLine] = Field(default_factory=list)
    vat_records: List[Arm210VatRecord] = Field(default_factory=list)
    wht_records: List[Arm210WhtRecord] = Field(default_factory=list)
    user_id: str = "ADMIN"


class Arm210CancelRequest(BaseModel):
    company_code: str = "99"
    branch_code: str = "00"
    fiscal_year: Optional[int] = None
    user_id: str = "ADMIN"


class Arm210PrintLogRequest(BaseModel):
    company_code: str = "99"
    branch_code: str = "00"
    fiscal_year: Optional[int] = None
    is_reprint: bool = False
    user_id: str = "ADMIN"
