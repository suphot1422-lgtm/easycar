"""
Pydantic v2 schemas for Setup1 sub-modules:
SSM160 (Sales Targets), SSM170 (Opening Inventory), SSM180 (Frame Numbers),
SSM200/210 (AR Outstanding/Payment), SSM220/230 (AP Outstanding/Payment),
SSM250 (Input Tax Outstanding)
"""
from datetime import datetime, date
from typing import Optional
from pydantic import BaseModel, Field, field_validator


# ── SSM160: Sales Targets ─────────────────────────────────────────────────────

class SetupSalesTargetBase(BaseModel):
    company: str = Field(..., max_length=20, description="รหัสบริษัท")
    branch: str = Field(..., max_length=20, description="รหัสสาขา")
    year: int = Field(..., description="ปี พ.ศ.")
    product_type: str = Field(..., max_length=20, description="ประเภทสินค้า/รุ่น")
    description: Optional[str] = Field(None, max_length=200, description="คำอธิบาย")
    qty01: int = Field(0, ge=0); qty02: int = Field(0, ge=0)
    qty03: int = Field(0, ge=0); qty04: int = Field(0, ge=0)
    qty05: int = Field(0, ge=0); qty06: int = Field(0, ge=0)
    qty07: int = Field(0, ge=0); qty08: int = Field(0, ge=0)
    qty09: int = Field(0, ge=0); qty10: int = Field(0, ge=0)
    qty11: int = Field(0, ge=0); qty12: int = Field(0, ge=0)
    amt01: float = Field(0.0, ge=0); amt02: float = Field(0.0, ge=0)
    amt03: float = Field(0.0, ge=0); amt04: float = Field(0.0, ge=0)
    amt05: float = Field(0.0, ge=0); amt06: float = Field(0.0, ge=0)
    amt07: float = Field(0.0, ge=0); amt08: float = Field(0.0, ge=0)
    amt09: float = Field(0.0, ge=0); amt10: float = Field(0.0, ge=0)
    amt11: float = Field(0.0, ge=0); amt12: float = Field(0.0, ge=0)
    status: str = Field("A", pattern="^[AI]$")


class SetupSalesTargetCreate(SetupSalesTargetBase):
    pass


class SetupSalesTargetUpdate(BaseModel):
    description: Optional[str] = Field(None, max_length=200)
    qty01: Optional[int] = None; qty02: Optional[int] = None
    qty03: Optional[int] = None; qty04: Optional[int] = None
    qty05: Optional[int] = None; qty06: Optional[int] = None
    qty07: Optional[int] = None; qty08: Optional[int] = None
    qty09: Optional[int] = None; qty10: Optional[int] = None
    qty11: Optional[int] = None; qty12: Optional[int] = None
    amt01: Optional[float] = None; amt02: Optional[float] = None
    amt03: Optional[float] = None; amt04: Optional[float] = None
    amt05: Optional[float] = None; amt06: Optional[float] = None
    amt07: Optional[float] = None; amt08: Optional[float] = None
    amt09: Optional[float] = None; amt10: Optional[float] = None
    amt11: Optional[float] = None; amt12: Optional[float] = None
    status: Optional[str] = Field(None, pattern="^[AI]$")


class SetupSalesTargetResponse(SetupSalesTargetBase):
    # No pattern — Response allows any value (AS/400 migration may have non-standard status)
    status: Optional[str] = None
    created_by: Optional[str] = None
    created_date: Optional[datetime] = None
    modified_by: Optional[str] = None
    modified_date: Optional[datetime] = None
    model_config = {"from_attributes": True}


class SetupSalesTargetListResponse(BaseModel):
    total: int
    page: int
    page_size: int
    items: list[SetupSalesTargetResponse]


# ── SSM160: Customer Sales Targets ───────────────────────────────────────────

class SetupCustomerSalesTargetBase(BaseModel):
    company: str = Field(..., max_length=20, description="รหัสบริษัท")
    branch: str = Field(..., max_length=20, description="รหัสสาขา")
    year: int = Field(..., description="ปี พ.ศ.")
    product_type: str = Field(..., max_length=20, description="ประเภทสินค้า/รุ่น")
    customer_no: str = Field(..., max_length=7, description="รหัสลูกค้า")
    description: Optional[str] = Field(None, max_length=200, description="คำอธิบาย")
    qty01: int = Field(0, ge=0); qty02: int = Field(0, ge=0)
    qty03: int = Field(0, ge=0); qty04: int = Field(0, ge=0)
    qty05: int = Field(0, ge=0); qty06: int = Field(0, ge=0)
    qty07: int = Field(0, ge=0); qty08: int = Field(0, ge=0)
    qty09: int = Field(0, ge=0); qty10: int = Field(0, ge=0)
    qty11: int = Field(0, ge=0); qty12: int = Field(0, ge=0)
    amt01: float = Field(0.0, ge=0); amt02: float = Field(0.0, ge=0)
    amt03: float = Field(0.0, ge=0); amt04: float = Field(0.0, ge=0)
    amt05: float = Field(0.0, ge=0); amt06: float = Field(0.0, ge=0)
    amt07: float = Field(0.0, ge=0); amt08: float = Field(0.0, ge=0)
    amt09: float = Field(0.0, ge=0); amt10: float = Field(0.0, ge=0)
    amt11: float = Field(0.0, ge=0); amt12: float = Field(0.0, ge=0)
    status: str = Field("A", pattern="^[AI]$")


class SetupCustomerSalesTargetCreate(SetupCustomerSalesTargetBase):
    pass


class SetupCustomerSalesTargetUpdate(BaseModel):
    description: Optional[str] = Field(None, max_length=200)
    qty01: Optional[int] = None; qty02: Optional[int] = None
    qty03: Optional[int] = None; qty04: Optional[int] = None
    qty05: Optional[int] = None; qty06: Optional[int] = None
    qty07: Optional[int] = None; qty08: Optional[int] = None
    qty09: Optional[int] = None; qty10: Optional[int] = None
    qty11: Optional[int] = None; qty12: Optional[int] = None
    amt01: Optional[float] = None; amt02: Optional[float] = None
    amt03: Optional[float] = None; amt04: Optional[float] = None
    amt05: Optional[float] = None; amt06: Optional[float] = None
    amt07: Optional[float] = None; amt08: Optional[float] = None
    amt09: Optional[float] = None; amt10: Optional[float] = None
    amt11: Optional[float] = None; amt12: Optional[float] = None
    status: Optional[str] = Field(None, pattern="^[AI]$")


class SetupCustomerSalesTargetResponse(SetupCustomerSalesTargetBase):
    status: Optional[str] = None
    created_by: Optional[str] = None
    created_date: Optional[datetime] = None
    modified_by: Optional[str] = None
    modified_date: Optional[datetime] = None
    model_config = {"from_attributes": True}


class SetupCustomerSalesTargetListResponse(BaseModel):
    total: int
    page: int
    page_size: int
    items: list[SetupCustomerSalesTargetResponse]


# ── SSM170: Opening Inventory ─────────────────────────────────────────────────

class SetupOpeningInventoryBase(BaseModel):
    company: str = Field(..., max_length=20)
    branch: str = Field(..., max_length=20)
    year: int = Field(...)
    whs_code: str = Field(..., max_length=5, description="รหัสคลังสินค้า")
    item_no: str = Field(..., max_length=20, description="รหัสสินค้า")
    item_name: Optional[str] = Field(None, max_length=200, description="ชื่อสินค้า")
    unit: Optional[str] = Field(None, max_length=10, description="หน่วย")
    qty: float = Field(0.0, ge=0, description="จำนวนยกมา")
    unit_cost: float = Field(0.0, ge=0, description="ต้นทุนต่อหน่วย")
    total_amt: float = Field(0.0, ge=0, description="มูลค่ารวม")
    status: str = Field("A", pattern="^[AI]$")


class SetupOpeningInventoryCreate(SetupOpeningInventoryBase):
    pass


class SetupOpeningInventoryUpdate(BaseModel):
    item_name: Optional[str] = Field(None, max_length=200)
    unit: Optional[str] = Field(None, max_length=10)
    qty: Optional[float] = Field(None, ge=0)
    unit_cost: Optional[float] = Field(None, ge=0)
    total_amt: Optional[float] = Field(None, ge=0)
    status: Optional[str] = Field(None, pattern="^[AI]$")


class SetupOpeningInventoryResponse(SetupOpeningInventoryBase):
    # No pattern — Response allows any value (AS/400 migration may have non-standard status)
    status: Optional[str] = None
    created_by: Optional[str] = None
    created_date: Optional[datetime] = None
    modified_by: Optional[str] = None
    modified_date: Optional[datetime] = None
    model_config = {"from_attributes": True}


class SetupOpeningInventoryListResponse(BaseModel):
    total: int
    page: int
    page_size: int
    items: list[SetupOpeningInventoryResponse]


# ── SSM180: Frame Number Registry (AS/400 BIKSTY) ───────────────────────────

class SetupFrameNumberBase(BaseModel):
    frame_no: str = Field(..., max_length=20, description="หมายเลขตัวถัง/Serial (SERSTY)")
    status: Optional[str] = Field("A", max_length=1, description="สถานะ A/I (STSSTY)")
    model_name: Optional[str] = Field(None, max_length=30, description="ชื่อรุ่น (อังกฤษ) EATSTY")
    model_name_th: Optional[str] = Field(None, max_length=40, description="ชื่อรุ่น (ไทย) TATSTY")
    cust_name: Optional[str] = Field(None, max_length=30, description="ชื่อลูกค้า (อังกฤษ) ECUSTY")
    cust_name_th: Optional[str] = Field(None, max_length=40, description="ชื่อลูกค้า (ไทย) TCUSTY")
    cust_no: Optional[str] = Field(None, max_length=7, description="รหัสลูกค้า CNOSTY")
    acc_code: Optional[str] = Field(None, max_length=4, description="รหัสบัญชี ACCSTY")
    reg_plate: Optional[str] = Field(None, max_length=20, description="ทะเบียนรถ SNOSTY")

    @field_validator("frame_no", "model_name", "model_name_th", "cust_name", "cust_name_th",
                     "cust_no", "acc_code", "reg_plate", mode="before")
    @classmethod
    def strip_str(cls, v):
        return v.strip() if isinstance(v, str) else v


class SetupFrameNumberCreate(SetupFrameNumberBase):
    pass


class SetupFrameNumberUpdate(BaseModel):
    model_name: Optional[str] = Field(None, max_length=30)
    model_name_th: Optional[str] = Field(None, max_length=40)
    cust_name: Optional[str] = Field(None, max_length=30)
    cust_name_th: Optional[str] = Field(None, max_length=40)
    cust_no: Optional[str] = Field(None, max_length=7)
    acc_code: Optional[str] = Field(None, max_length=4)
    reg_plate: Optional[str] = Field(None, max_length=20)
    status: Optional[str] = Field(None, max_length=1)


class SetupFrameNumberResponse(SetupFrameNumberBase):
    # Synthetic fields from model properties
    company: Optional[str] = None
    branch: Optional[str] = None
    item_no: Optional[str] = None
    color_code: Optional[str] = None
    color_name: Optional[str] = None
    engine_no: Optional[str] = None
    year_model: Optional[str] = None
    receive_date: Optional[datetime] = None
    allocated: Optional[str] = None
    sold: Optional[str] = None
    created_by: Optional[str] = None
    created_date: Optional[datetime] = None
    modified_by: Optional[str] = None
    modified_date: Optional[datetime] = None
    model_config = {"from_attributes": True}


class SetupFrameNumberListResponse(BaseModel):
    total: int
    page: int
    page_size: int
    items: list[SetupFrameNumberResponse]


# ── SSM200: AR Outstanding Balance ───────────────────────────────────────────

class SetupArOutstandingBase(BaseModel):
    company: str = Field(..., max_length=20)
    branch: str = Field(..., max_length=20)
    cust_no: str = Field(..., max_length=10, description="รหัสลูกค้า")
    # AS/400 BIKAM1.DNOAM1 เป็น CHAR(30) — ขยาย max_length และ strip trailing spaces
    doc_no: str = Field(..., max_length=30, description="เลขที่เอกสาร")
    cust_name: Optional[str] = Field(None, max_length=200, description="ชื่อลูกค้า")
    doc_date: Optional[datetime] = Field(None, description="วันที่เอกสาร")
    due_date: Optional[datetime] = Field(None, description="วันครบกำหนด")
    doc_type: Optional[str] = Field(None, max_length=5, description="ประเภทเอกสาร")
    orig_amt: float = Field(0.0, description="ยอดเดิม")
    paid_amt: float = Field(0.0, description="ยอดชำระแล้ว")
    balance: float = Field(0.0, description="ยอดค้างชำระ")
    currency: Optional[str] = Field("THB", max_length=3)
    status: str = Field("A", pattern="^[AI]$")

    @field_validator("doc_no", mode="before")
    @classmethod
    def strip_doc_no(cls, v):
        return v.strip() if isinstance(v, str) else v


class SetupArOutstandingCreate(SetupArOutstandingBase):
    pass


class SetupArOutstandingUpdate(BaseModel):
    cust_name: Optional[str] = Field(None, max_length=200)
    doc_date: Optional[datetime] = None
    due_date: Optional[datetime] = None
    doc_type: Optional[str] = Field(None, max_length=5)
    orig_amt: Optional[float] = None
    paid_amt: Optional[float] = None
    balance: Optional[float] = None
    currency: Optional[str] = Field(None, max_length=3)
    status: Optional[str] = Field(None, pattern="^[AI]$")


class SetupArOutstandingResponse(SetupArOutstandingBase):
    # No pattern — Response allows any value (AS/400 migration may have non-standard status)
    status: Optional[str] = None
    created_by: Optional[str] = None
    created_date: Optional[datetime] = None
    modified_by: Optional[str] = None
    modified_date: Optional[datetime] = None
    model_config = {"from_attributes": True}


class SetupArOutstandingListResponse(BaseModel):
    total: int
    page: int
    page_size: int
    items: list[SetupArOutstandingResponse]


# ── SSM210: AR Payment (AS/400 BIKAM2) ─────────────────────────────────────

class SetupArPaymentBase(BaseModel):
    company: str = Field(..., max_length=2, description="รหัสบริษัท CMPAM2")
    branch: str = Field(..., max_length=2, description="รหัสสาขา BRNAM2")
    year_as400: int = Field(..., description="ปี YARAM2")
    doc_type: str = Field(..., max_length=3, description="ประเภทใบรับเงิน RDCAM2")
    doc_no: str = Field(..., max_length=30, description="เลขที่ใบรับเงิน RDNAM2")
    seq: int = Field(0, description="ลำดับที่ใบรับเงิน RSQAM2")
    cust_no: Optional[str] = Field(None, max_length=7, description="รหัสลูกค้า CNOAM2")
    pay_date: Optional[datetime] = Field(None, description="วันที่รับชำระ (RDTAM2)")
    pay_method: Optional[str] = Field(None, max_length=1, description="วิธีชำระ 1-char code (PAYAM2)")
    pay_amt: float = Field(0.0, description="ยอดรับชำระ AMTAM2")
    adj_amt: float = Field(0.0, description="ยอดปรับปรุง ACYAM2")
    bank_code: Optional[str] = Field(None, max_length=3, description="รหัสธนาคาร BNKAM2")
    cheque_no: Optional[str] = Field(None, max_length=20, description="เลขที่เช็ค SERAM2")
    note: Optional[str] = Field(None, max_length=8, description="หมายเหตุ NTEAM2")
    orig_doc_type: Optional[str] = Field(None, max_length=3, description="ประเภท AR DCDAM2")
    orig_doc_no_n: Optional[int] = Field(None, description="เลขที่ AR DNOAM2")
    orig_seq: Optional[int] = Field(None, description="ลำดับที่รายการ SEQAM2")
    status: Optional[str] = Field("A", max_length=1)

    @field_validator("doc_no", "cust_no", "bank_code", "cheque_no", "note", mode="before")
    @classmethod
    def strip_str(cls, v):
        return v.strip() if isinstance(v, str) else v


class SetupArPaymentCreate(SetupArPaymentBase):
    pass


class SetupArPaymentUpdate(BaseModel):
    pay_method: Optional[str] = Field(None, max_length=1)
    pay_amt: Optional[float] = None
    adj_amt: Optional[float] = None
    bank_code: Optional[str] = Field(None, max_length=3)
    cheque_no: Optional[str] = Field(None, max_length=20)
    note: Optional[str] = Field(None, max_length=8)
    status: Optional[str] = Field(None, max_length=1)


class SetupArPaymentResponse(SetupArPaymentBase):
    # Composite str id from model property
    id: str
    doc_type: str
    pay_doc_no: str
    seq: int
    orig_doc_type: Optional[str] = None
    orig_doc_no_n: Optional[int] = None
    orig_seq: Optional[int] = None
    # Raw YYMMDD date fields from AS/400
    pay_date: Optional[datetime] = None
    status: Optional[str] = None
    created_by: Optional[str] = None
    created_date: Optional[datetime] = None
    modified_by: Optional[str] = None
    modified_date: Optional[datetime] = None
    model_config = {"from_attributes": True}


class SetupArPaymentListResponse(BaseModel):
    total: int
    page: int
    page_size: int
    items: list[SetupArPaymentResponse]


# ── SSM220: AP Outstanding Balance ───────────────────────────────────────────

class SetupApOutstandingBase(BaseModel):
    company: str = Field(..., max_length=20)
    branch: str = Field(..., max_length=20)
    vend_no: str = Field(..., max_length=10, description="รหัสเจ้าหนี้")
    doc_no: str = Field(..., max_length=20, description="เลขที่เอกสาร")
    vend_name: Optional[str] = Field(None, max_length=200, description="ชื่อเจ้าหนี้")
    doc_date: Optional[datetime] = Field(None, description="วันที่เอกสาร")
    due_date: Optional[datetime] = Field(None, description="วันครบกำหนด")
    doc_type: Optional[str] = Field(None, max_length=5, description="ประเภทเอกสาร")
    orig_amt: float = Field(0.0, description="ยอดเดิม")
    paid_amt: float = Field(0.0, description="ยอดชำระแล้ว")
    balance: float = Field(0.0, description="ยอดค้างชำระ")
    currency: Optional[str] = Field("THB", max_length=3)
    status: str = Field("A", pattern="^[AI]$")


class SetupApOutstandingCreate(SetupApOutstandingBase):
    pass


class SetupApOutstandingUpdate(BaseModel):
    vend_name: Optional[str] = Field(None, max_length=200)
    doc_date: Optional[datetime] = None
    due_date: Optional[datetime] = None
    doc_type: Optional[str] = Field(None, max_length=5)
    orig_amt: Optional[float] = None
    paid_amt: Optional[float] = None
    balance: Optional[float] = None
    currency: Optional[str] = Field(None, max_length=3)
    status: Optional[str] = Field(None, pattern="^[AI]$")


class SetupApOutstandingResponse(SetupApOutstandingBase):
    # No pattern — Response allows any value (AS/400 migration may have non-standard status)
    status: Optional[str] = None
    created_by: Optional[str] = None
    created_date: Optional[datetime] = None
    modified_by: Optional[str] = None
    modified_date: Optional[datetime] = None
    model_config = {"from_attributes": True}


class SetupApOutstandingListResponse(BaseModel):
    total: int
    page: int
    page_size: int
    items: list[SetupApOutstandingResponse]


# ── SSM230: AP Payment ───────────────────────────────────────────────────────

class SetupApPaymentBase(BaseModel):
    company: str = Field(..., max_length=20)
    branch: str = Field(..., max_length=20)
    # AS/400 BIKOM3.VNOOM3 อาจ NULL
    vend_no: Optional[str] = Field(None, max_length=10)
    doc_no: str = Field(..., max_length=20, description="เลขที่เอกสาร AP เดิม")
    pay_doc_no: Optional[str] = Field(None, max_length=20, description="เลขที่ใบชำระเงิน")
    pay_date: Optional[datetime] = Field(None, description="วันที่ชำระ")
    pay_method: Optional[str] = Field(None, max_length=10, description="วิธีชำระ")
    pay_amt: float = Field(0.0, ge=0, description="ยอดที่ชำระ")
    bank_code: Optional[str] = Field(None, max_length=10)
    cheque_no: Optional[str] = Field(None, max_length=20)
    note: Optional[str] = Field(None, max_length=500)
    status: str = Field("A", pattern="^[AI]$")


class SetupApPaymentCreate(SetupApPaymentBase):
    pass


class SetupApPaymentUpdate(BaseModel):
    pay_doc_no: Optional[str] = Field(None, max_length=20)
    pay_date: Optional[datetime] = None
    pay_method: Optional[str] = Field(None, max_length=10)
    pay_amt: Optional[float] = Field(None, ge=0)
    bank_code: Optional[str] = Field(None, max_length=10)
    cheque_no: Optional[str] = Field(None, max_length=20)
    note: Optional[str] = Field(None, max_length=500)
    status: Optional[str] = Field(None, pattern="^[AI]$")


class SetupApPaymentResponse(SetupApPaymentBase):
    # AS/400 BIKOM3 ไม่มี id column — model property คืน composite str key เช่น '99-26-501-10459-1'
    id: str
    # No pattern — Response allows any value (AS/400 migration may have non-standard status)
    status: Optional[str] = None
    created_by: Optional[str] = None
    created_date: Optional[datetime] = None
    modified_by: Optional[str] = None
    modified_date: Optional[datetime] = None
    model_config = {"from_attributes": True}


class SetupApPaymentListResponse(BaseModel):
    total: int
    page: int
    page_size: int
    items: list[SetupApPaymentResponse]


# ── SSM250: Input Tax Outstanding ────────────────────────────────────────────

class SetupInputTaxOutstandingBase(BaseModel):
    company: str = Field(..., max_length=20)
    branch: str = Field(..., max_length=20)
    # AS/400 BIKIT1.CNOIT1 อาจ NULL
    vend_no: Optional[str] = Field(None, max_length=10, description="รหัสผู้ขาย")
    doc_no: str = Field(..., max_length=20, description="เลขที่เอกสาร")
    vend_name: Optional[str] = Field(None, max_length=200, description="ชื่อผู้ขาย")
    tax_inv_no: Optional[str] = Field(None, max_length=30, description="เลขที่ใบกำกับภาษี")
    doc_date: Optional[datetime] = Field(None, description="วันที่เอกสาร")
    base_amt: float = Field(0.0, description="ยอดฐานภาษี")
    tax_amt: float = Field(0.0, description="ยอดภาษีมูลค่าเพิ่ม")
    total_amt: float = Field(0.0, description="ยอดรวม")
    tax_pct: float = Field(7.0, description="อัตราภาษี %")
    claimed: str = Field("N", pattern="^[YN]$", description="ใช้สิทธิ์แล้ว Y/N")
    claim_date: Optional[datetime] = Field(None, description="วันที่ใช้สิทธิ์")
    acc_code: Optional[str] = Field(None, max_length=10, description="รหัสบัญชี")
    status: str = Field("A", pattern="^[AI]$")


class SetupInputTaxOutstandingCreate(SetupInputTaxOutstandingBase):
    pass


class SetupInputTaxOutstandingUpdate(BaseModel):
    vend_name: Optional[str] = Field(None, max_length=200)
    tax_inv_no: Optional[str] = Field(None, max_length=30)
    doc_date: Optional[datetime] = None
    base_amt: Optional[float] = None
    tax_amt: Optional[float] = None
    total_amt: Optional[float] = None
    tax_pct: Optional[float] = None
    claimed: Optional[str] = Field(None, pattern="^[YN]$")
    claim_date: Optional[datetime] = None
    acc_code: Optional[str] = Field(None, max_length=10)
    status: Optional[str] = Field(None, pattern="^[AI]$")


class SetupInputTaxOutstandingResponse(SetupInputTaxOutstandingBase):
    # No pattern — Response allows any value (AS/400 migration may have non-standard status)
    status: Optional[str] = None
    claimed: Optional[str] = None
    created_by: Optional[str] = None
    created_date: Optional[datetime] = None
    modified_by: Optional[str] = None
    modified_date: Optional[datetime] = None
    model_config = {"from_attributes": True}


class SetupInputTaxOutstandingListResponse(BaseModel):
    total: int
    page: int
    page_size: int
    items: list[SetupInputTaxOutstandingResponse]


# ── SSM260: Withdraw Reservation Setup ────────────────────────────────────────

class SetupReservationSearchResponse(BaseModel):
    frame_no: str = Field(..., description="เลขตัวถัง / Serial No. (SERSTY)")
    cust_no: Optional[str] = Field(None, description="รหัสลูกค้า (CNOSTY)")
    cust_name_en: Optional[str] = Field(None, description="ชื่อลูกค้าอังกฤษ (ECUSTY)")
    cust_name_th: Optional[str] = Field(None, description="ชื่อลูกค้าไทย (TCUSTY)")
    eng_desc_en: Optional[str] = Field(None, description="รายละเอียดเครื่องยนต์อังกฤษ (EATSTY)")
    eng_desc_th: Optional[str] = Field(None, description="รายละเอียดเครื่องยนต์ไทย (TATSTY)")
    status: Optional[str] = Field(None, description="สถานะ (STSSTY)")
    seq: Optional[str] = Field(None, description="ลำดับ (SNOSTY)")
    acc: Optional[str] = Field(None, description="บัญชี (ACCSTY)")
    model_config = {"from_attributes": True}


class SetupReservationSearchListResponse(BaseModel):
    total: int
    items: list[SetupReservationSearchResponse]

