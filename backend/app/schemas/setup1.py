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
    # PK fields that frontend needs for SSM210 inv_* payload
    year_as400: Optional[int] = None    # YARAM1 — ปี AS/400 (2-digit)
    seq: Optional[int] = None           # SEQAM1
    # Additional fields for SSM210
    doc_date_n: Optional[int] = None    # IDTAM1 — วันที่เอกสาร YYMMDD
    due_date_n: Optional[int] = None    # DDTAM1
    dep_code: Optional[str] = None      # DEPAM1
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
    """SSM210 — บันทึกการรับชำระ AR (BIKAM2 + BIKRT2 + UPDATE BIKAM1)"""
    # Payment document identity (BIKAM2 PK)
    company:       str   = Field(..., max_length=2,  description="รหัสบริษัท CMPAM2")
    branch:        str   = Field(..., max_length=2,  description="รหัสสาขา BRNAM2")
    pay_doc_type:  str   = Field(..., max_length=3,  description="ประเภทเอกสารชำระ DCDAM2")
    pay_doc_no:    Optional[str] = Field(None, max_length=6, description="เลขที่เอกสารชำระ DNOAM2 (numeric string)")
    seq:           int   = Field(0,   description="ลำดับที่ SEQAM2")

    # Document detail type (SNO#1 in AS/400) — maps to ATPAM2/ATPRT2
    doc_detail_type: Optional[str] = Field("04", max_length=2,
                                           description="ประเภทรายการ: 01-03=Debit 04-06=Credit (SNO#1)")

    # Customer (ดึงจาก BIKAM1 อัตโนมัติถ้ามี inv_* fields)
    cust_no:       Optional[str] = Field(None, max_length=7,  description="รหัสลูกค้า CNOAM2")

    # Payment details
    pay_date:      Optional[datetime] = Field(None, description="วันที่ชำระ → IDTAM2 (YYMMDD)")
    pay_amt:       float = Field(0.0, description="ยอดรับชำระ AMTAM2")

    # Invoice reference fields — ใช้ค้นหา BIKAM1 เพื่อ UPDATE balance
    inv_company:   Optional[str] = Field(None, max_length=2,  description="บริษัท invoice CMPAM1")
    inv_branch:    Optional[str] = Field(None, max_length=2,  description="สาขา invoice BRNAM1")
    inv_year:      Optional[int] = Field(None,                description="ปี invoice YARAM1")
    inv_cust_no:   Optional[str] = Field(None, max_length=7,  description="ลูกค้า invoice CNOAM1")
    inv_doc_type:  Optional[str] = Field(None, max_length=3,  description="ประเภทเอกสาร invoice DCDAM1")
    inv_doc_no:    Optional[str] = Field(None, max_length=30, description="เลขที่เอกสาร invoice DNOAM1")
    inv_seq:       Optional[int] = Field(None,                description="ลำดับที่ invoice SEQAM1")

    # Legacy / optional fields kept for API compatibility
    status:        Optional[str] = Field("A", max_length=1)

    @field_validator("cust_no", "inv_cust_no", "inv_doc_no", mode="before")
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


class SetupArPaymentResponse(BaseModel):
    """Response schema — maps from SetupArPayment model (BIKAM2 with new PK)"""
    id:           Optional[str] = ""
    company:      Optional[str] = ""
    branch:       Optional[str] = ""
    year_as400:   Optional[int] = 0
    pay_doc_type: Optional[str] = ""                       # DCDAM2 — ประเภทเอกสารชำระ
    pay_doc_no:   Optional[str] = ""                       # DNOAM2 string form
    seq:          Optional[int] = 0
    status:       Optional[str] = None
    acc_type:     Optional[str] = None      # D or C

    # Customer
    cust_no:      Optional[str] = None

    # Payment date
    pay_date:     Optional[datetime] = None

    # Financial
    pay_amt:      float = 0.0
    adj_amt:      float = 0.0

    # Invoice reference (RDCAM2/RDNAM2/RSQAM2 — ชี้กลับ BIKAM1)
    inv_doc_type: Optional[str] = None     # RDCAM2
    inv_doc_no:   Optional[str] = None     # RDNAM2
    inv_seq:      Optional[int] = None     # RSQAM2

    # Legacy aliases for frontend compatibility
    doc_no:       Optional[str] = None     # alias of pay_doc_no
    doc_type:     Optional[str] = None     # alias of pay_doc_type

    # Payment info (from BIKAM1 copy)
    pay_method:   Optional[str] = None
    bank_code:    Optional[str] = None
    note:         Optional[str] = None
    cheque_no:    Optional[str] = None

    model_config = {"from_attributes": True}

    @classmethod
    def from_model(cls, m: object) -> "SetupArPaymentResponse":
        """Map SetupArPayment model instance to response schema."""
        pay_doc_no_val = str(getattr(m, "pay_doc_no_n", "") or "") if getattr(m, "pay_doc_no_n", None) is not None else ""
        return cls(
            id           = getattr(m, "id", "") or "",
            company      = getattr(m, "company", "") or "",
            branch       = getattr(m, "branch", "") or "",
            year_as400   = getattr(m, "year_as400", 0) or 0,
            pay_doc_type = getattr(m, "pay_doc_type", "") or "",
            pay_doc_no   = pay_doc_no_val,
            seq          = getattr(m, "seq", 0) or 0,
            status       = getattr(m, "status", None),
            acc_type     = getattr(m, "acc_type", None),
            cust_no      = getattr(m, "cust_no", None),
            pay_date     = getattr(m, "pay_date", None),
            pay_amt      = float(getattr(m, "pay_amt", 0) or 0),
            adj_amt      = float(getattr(m, "adj_amt", 0) or 0),
            inv_doc_type = getattr(m, "inv_doc_type", None),
            inv_doc_no   = (getattr(m, "inv_doc_no", None) or "").strip() or None,
            inv_seq      = getattr(m, "inv_seq", None),
            doc_no       = pay_doc_no_val,
            doc_type     = getattr(m, "pay_doc_type", "") or "",
            pay_method   = getattr(m, "pay_method", None),
            bank_code    = getattr(m, "bank_code", None),
            note         = getattr(m, "note", None),
            cheque_no    = getattr(m, "cheque_no", None) or getattr(m, "serial_no", None),
        )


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
    
    # Additional BIKYM1 fields for AS/400 alignment
    dep_code: Optional[str] = Field(None, max_length=2, description="รหัสแผนก DEPYM1")
    vtp_code: Optional[str] = Field(None, max_length=2, description="ประเภทผู้ขาย VTPYM1")
    po_no: Optional[int] = Field(None, description="เลขที่ใบสั่งซื้อ POYM1")
    chassis_no: Optional[str] = Field(None, max_length=20, description="เลขตัวถัง SERYM1")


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
    dep_code: Optional[str] = Field(None, max_length=2)
    vtp_code: Optional[str] = Field(None, max_length=2)
    po_no: Optional[int] = Field(None)
    chassis_no: Optional[str] = Field(None, max_length=20)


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
    """SSM230 — บันทึกการจ่ายชำระ AP (BIKYM2 + BIKST2 + UPDATE BIKYM1)"""
    company:       str   = Field(..., max_length=2,  description="รหัสบริษัท CMPYM2")
    branch:        str   = Field(..., max_length=2,  description="รหัสสาขา BRNYM2")
    pay_doc_type:  str   = Field(..., max_length=3,  description="ประเภทเอกสารชำระ DCDYM2")
    pay_doc_no:    Optional[str] = Field(None, max_length=6, description="เลขที่เอกสารชำระ DNOYM2 (numeric string)")
    seq:           int   = Field(0,   description="ลำดับที่ SEQYM2")

    doc_detail_type: Optional[str] = Field("04", max_length=2, description="ประเภทรายการ: 04=Payment Tax Invoice (SNO#1)")
    vend_no:       Optional[str] = Field(None, max_length=5,  description="รหัสเจ้าหนี้ VNOYM2")

    # Payment details
    pay_date:      Optional[datetime] = Field(None, description="วันที่ชำระ → IDTYM2 (YYMMDD)")
    pay_amt:       float = Field(0.0, description="ยอดที่ชำระ AMTYM2")
    pay_method:    Optional[str] = Field(None, max_length=1, description="วิธีชำระ: 1=Cash, 2=Draft, 3=Cheque")
    bank_code:     Optional[str] = Field(None, max_length=3)
    cheque_no:     Optional[str] = Field(None, max_length=8)
    cheque_date:   Optional[datetime] = Field(None, description="วันที่เช็ค → CQDYM2 (YYMMDD)")
    note:          Optional[str] = Field(None, max_length=8)
    status:        Optional[str] = Field("A", max_length=1)

    # Invoice reference fields — ใช้ค้นหา BIKYM1 เพื่อ UPDATE balance
    inv_company:   Optional[str] = Field(None, max_length=2)
    inv_branch:    Optional[str] = Field(None, max_length=2)
    inv_year:      Optional[int] = Field(None)
    inv_vend_no:   Optional[str] = Field(None, max_length=5)
    inv_doc_type:  Optional[str] = Field(None, max_length=3)
    inv_doc_no:    Optional[str] = Field(None, max_length=15)
    inv_seq:       Optional[int] = Field(None)

    @field_validator("vend_no", "inv_vend_no", "inv_doc_no", mode="before")
    @classmethod
    def strip_str(cls, v):
        return v.strip() if isinstance(v, str) else v


class SetupApPaymentCreate(SetupApPaymentBase):
    pass


class SetupApPaymentUpdate(BaseModel):
    pay_method: Optional[str] = Field(None, max_length=1)
    pay_amt: Optional[float] = None
    adj_amt: Optional[float] = None
    status: Optional[str] = Field(None, max_length=1)


class SetupApPaymentResponse(SetupApPaymentBase):
    id: str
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


# ── SSM230: AP Outstanding / AP Payment ───────────────────────────────────────

# Stub classes needed by service imports (not full CRUD, just stubs)
class SetupApOutstandingCreate(BaseModel):
    model_config = {"from_attributes": True}

class SetupApOutstandingUpdate(BaseModel):
    model_config = {"from_attributes": True}

class SetupApPaymentCreate(BaseModel):
    model_config = {"from_attributes": True}

class SetupApPaymentUpdate(BaseModel):
    model_config = {"from_attributes": True}


class ApOutstandingResponse(BaseModel):
    """Response for one AP invoice (BIKYM1 row) — maps to SCRSFL subfile."""
    company:     str
    branch:      str
    year_as400:  int
    vend_no:     str
    doc_type:    str
    doc_no:      str
    seq:         int

    status:      Optional[str] = None
    proc_flag:   Optional[str] = None   # P=Paid, U=Unpaid
    dep_code:    Optional[str] = None
    acc_type:    Optional[str] = None

    doc_date_n:  Optional[int] = None
    due_date_n:  Optional[int] = None
    doc_date:    Optional[datetime] = None
    due_date:    Optional[datetime] = None

    orig_amt:    float = 0.0
    balance:     float = 0.0

    model_config = {"from_attributes": True}


class ApOutstandingListResponse(BaseModel):
    total:     int
    page:      int
    page_size: int
    items:     list[ApOutstandingResponse]


class ApPaymentCreateRequest(BaseModel):
    """
    SSM230 payment save request — SCRN03/RTN004 inputs.
    Writes: BIKYM2 + BIKST2, Updates: BIKYM1 + BIKYM3.
    """
    # Company / Branch
    company:        str = Field(..., description="รหัสบริษัท (CMPST2)")
    branch:         str = Field(..., description="รหัสสาขา (BRNST2)")
    vend_no:        str = Field(..., description="รหัสเจ้าหนี้ (VNOST2)")

    # Payment document (SCRN02 inputs)
    doc_type:       str = Field(..., description="ประเภทเอกสารจ่าย เช่น '171'")
    doc_no_n:       int = Field(..., description="เลขที่เอกสารจ่าย (DNOA#2)")
    pay_date_n:     int = Field(..., description="วันที่จ่าย YYMMDD (IDTA#2)")
    pay_amt:        float = Field(..., description="ยอดเอกสาร (AMTA#2)")
    adjust_amt:     float = Field(..., description="ยอดที่จ่ายให้ invoice นี้ (ADJA#3)")
    seq:            int = Field(1, description="ลำดับ (SEQ$)")
    detail_type:    str = Field("04", description="ประเภท AP Detail 01-06 จาก SCRN01")

    # Payment method (SCRN02 inputs)
    pay_type:       Optional[str] = Field(None, description="วิธีชำระ 1=Cash 2=Draft 3=Cheque (PTP#)")
    pin_type:       Optional[str] = Field(None, description="L=Local U=Upcountry (PINTP#)")
    bank_code:      Optional[str] = Field(None, description="รหัสธนาคาร (BKCD#)")
    cheque_no:      Optional[str] = Field(None, description="เลขที่เช็ค (CQNO#)")
    cheque_date_n:  Optional[int] = Field(None, description="วันที่เช็ค YYMMDD (CQDTE#)")

    # Invoice reference — which BIKYM1 row to apply payment to
    inv_year_as400: int = Field(..., description="ปี (YARYM1) ของ invoice ที่เลือก")
    inv_doc_type:   str = Field(..., description="ประเภทเอกสาร invoice (DCDYM1)")
    inv_doc_no:     str = Field(..., description="เลขที่ invoice (DNOYM1)")
    inv_seq:        int = Field(1, description="ลำดับ invoice (SEQYM1)")


class ApPaymentResponse(BaseModel):
    """Response after successful AP payment save."""
    id:             str
    vend_no:        str
    doc_type:       str
    doc_no_n:       int
    seq:            int
    pay_amt:        float
    bal_before:     float
    bal_after:      float
    inv_doc_no:     str
    inv_doc_type:   str
    bikym2_written: bool
    bikst2_written: bool
    bikym1_updated: bool

    model_config = {"from_attributes": True}
