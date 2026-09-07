"""
Pydantic v2 schemas for request/response validation.
"""
from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field, field_validator


# ──────────────────── Sub Code ────────────────────
class SubCodeBase(BaseModel):
    thai_name: Optional[str] = Field(None, max_length=255, description="ชื่อภาษาไทย")
    eng_name: Optional[str] = Field(None, max_length=255, description="ชื่อภาษาอังกฤษ")
    abbreviation: Optional[str] = Field(None, max_length=30, description="ตัวย่อ")
    description: Optional[str] = Field(None, max_length=500, description="คำอธิบาย")
    value1: Optional[str] = Field(None, max_length=50, description="ค่า 1")
    value2: Optional[str] = Field(None, max_length=50, description="ค่า 2")
    account1: Optional[str] = Field(None, max_length=50, description="รหัสบัญชี 1")
    account2: Optional[str] = Field(None, max_length=50, description="รหัสบัญชี 2")
    date1: Optional[datetime] = Field(None, description="วันที่ 1")
    date2: Optional[datetime] = Field(None, description="วันที่ 2")
    seq_no: Optional[str] = Field(None, max_length=20, description="ลำดับ")
    status: str = Field("A", pattern="^[AI]$", description="สถานะ A=Active, I=Inactive")


class SubCodeCreate(SubCodeBase):
    sub_code: str = Field(..., max_length=20, description="รหัสย่อย")


class SubCodeUpdate(SubCodeBase):
    pass


class SubCodeResponse(SubCodeBase):
    main_code: str
    sub_code: str
    # No pattern — Response allows any value (AS/400 migration may have non-standard status)
    status: Optional[str] = None
    created_by: Optional[str] = None
    created_date: Optional[datetime] = None
    modified_by: Optional[str] = None
    modified_date: Optional[datetime] = None

    model_config = {"from_attributes": True}


# ──────────────────── Main Code Category ────────────────────
class MainCodeCategoryBase(BaseModel):
    thai_name: Optional[str] = Field(None, max_length=255)
    eng_name: Optional[str] = Field(None, max_length=255)
    status: Optional[str] = Field("A", max_length=1)


class MainCodeCategoryCreate(MainCodeCategoryBase):
    main_code: str = Field(..., max_length=20)


class MainCodeCategoryUpdate(MainCodeCategoryBase):
    pass


class MainCodeCategoryResponse(MainCodeCategoryBase):
    main_code: str
    status: str = "A"
    sub_count: int = 0

    model_config = {"from_attributes": True}


class MainCodeWithSubCodesResponse(MainCodeCategoryResponse):
    """Main code category + its sub codes"""
    sub_codes: list[SubCodeResponse] = []


# ──────────────────── Pagination / Filters ────────────────────
class PaginationParams(BaseModel):
    page: int = Field(1, ge=1)
    page_size: int = Field(50, ge=1, le=500)


class SubCodeListResponse(BaseModel):
    total: int
    page: int
    page_size: int
    items: list[SubCodeResponse]


class MainCodeListResponse(BaseModel):
    total: int
    items: list[MainCodeCategoryResponse]


# ──────────────────── Health ────────────────────
class HealthResponse(BaseModel):
    status: str
    db_connected: bool
    version: str


# ──────────────────── Setup Document Number ────────────────────
class SetupDocumentNumberBase(BaseModel):
    company: str = Field(..., max_length=20, description="รหัสบริษัท")
    branch: str = Field(..., max_length=20, description="รหัสสาขา")
    doc_code: str = Field(..., max_length=20, description="รหัสเอกสาร")
    year: int = Field(..., description="ปีภาษี/ปีปฏิทิน")
    # No pattern here — Response allows any value (AS/400 migration may have non-standard status)
    status: str = Field("A", description="สถานะ A=Active, I=Inactive")
    n01: int = Field(0, description="รันนิ่งเดือน มกราคม")
    n02: int = Field(0, description="รันนิ่งเดือน กุมภาพันธ์")
    n03: int = Field(0, description="รันนิ่งเดือน มีนาคม")
    n04: int = Field(0, description="รันนิ่งเดือน เมษายน")
    n05: int = Field(0, description="รันนิ่งเดือน พฤษภาคม")
    n06: int = Field(0, description="รันนิ่งเดือน มิถุนายน")
    n07: int = Field(0, description="รันนิ่งเดือน กรกฎาคม")
    n08: int = Field(0, description="รันนิ่งเดือน สิงหาคม")
    n09: int = Field(0, description="รันนิ่งเดือน กันยายน")
    n10: int = Field(0, description="รันนิ่งเดือน ตุลาคม")
    n11: int = Field(0, description="รันนิ่งเดือน พฤศจิกายน")
    n12: int = Field(0, description="รันนิ่งเดือน ธันวาคม")


class SetupDocumentNumberCreate(SetupDocumentNumberBase):
    # Override status with strict pattern for user input
    status: str = Field("A", pattern="^[AI]$", description="สถานะ A=Active, I=Inactive")


class SetupDocumentNumberUpdate(BaseModel):
    # Strict pattern for user update only
    status: Optional[str] = Field(None, pattern="^[AI]$")
    n01: Optional[int] = None
    n02: Optional[int] = None
    n03: Optional[int] = None
    n04: Optional[int] = None
    n05: Optional[int] = None
    n06: Optional[int] = None
    n07: Optional[int] = None
    n08: Optional[int] = None
    n09: Optional[int] = None
    n10: Optional[int] = None
    n11: Optional[int] = None
    n12: Optional[int] = None


class SetupDocumentNumberResponse(SetupDocumentNumberBase):
    created_by: Optional[str] = None
    created_date: Optional[datetime] = None
    modified_by: Optional[str] = None
    modified_date: Optional[datetime] = None

    model_config = {"from_attributes": True}


class SetupDocumentNumberListResponse(BaseModel):
    total: int
    page: int
    page_size: int
    items: list[SetupDocumentNumberResponse]


# ──────────────────── Setup Red Plate ────────────────────
class SetupRedPlateBase(BaseModel):
    company: str = Field(..., max_length=20, description="รหัสบริษัท")
    branch: str = Field(..., max_length=20, description="รหัสสาขา")
    plate_no: str = Field(..., max_length=20, description="เลขทะเบียนป้ายแดง")
    province: str = Field(..., max_length=100, description="จังหวัด")
    region: Optional[str] = Field(None, max_length=50, description="ภูมิภาค")
    book_no: Optional[str] = Field(None, max_length=50, description="เลขที่สมุดคุม")
    plate_status: Optional[str] = Field(None, max_length=20, description="สถานะของป้ายแดง")
    available: str = Field("Y", pattern="^[YN]$", description="ความว่างของป้าย Y=ว่าง, N=ไม่ว่าง")
    memo: Optional[str] = Field(None, max_length=500, description="บันทึกช่วยจำ")
    status: str = Field("A", pattern="^[AI]$", description="สถานะข้อมูล A=Active, I=Inactive")


class SetupRedPlateCreate(SetupRedPlateBase):
    pass


class SetupRedPlateUpdate(BaseModel):
    province: Optional[str] = Field(None, max_length=100)
    region: Optional[str] = Field(None, max_length=50)
    book_no: Optional[str] = Field(None, max_length=50)
    plate_status: Optional[str] = Field(None, max_length=20)
    available: Optional[str] = Field(None, pattern="^[YN]$")
    memo: Optional[str] = Field(None, max_length=500)
    status: Optional[str] = Field(None, pattern="^[AI]$")


class SetupRedPlateResponse(SetupRedPlateBase):
    # No pattern — Response allows any value (AS/400 migration may have non-standard status)
    status: Optional[str] = None
    available: Optional[str] = None
    created_by: Optional[str] = None
    created_date: Optional[datetime] = None
    modified_by: Optional[str] = None
    modified_date: Optional[datetime] = None

    model_config = {"from_attributes": True}


class SetupRedPlateListResponse(BaseModel):
    total: int
    page: int
    page_size: int
    items: list[SetupRedPlateResponse]


# ──────────────────── Setup Company Tax ────────────────────
class SetupCompanyTaxBase(BaseModel):
    company: str = Field(..., max_length=20, description="รหัสบริษัท")
    branch: str = Field(..., max_length=20, description="รหัสสาขา")
    company_name_th: Optional[str] = Field(None, max_length=255, description="ชื่อบริษัทภาษาไทย")
    company_name_en: Optional[str] = Field(None, max_length=255, description="ชื่อบริษัทภาษาอังกฤษ")
    tax_addr1: Optional[str] = Field(None, max_length=255, description="ที่อยู่ออกใบกำกับภาษี บรรทัดที่ 1")
    tax_addr2: Optional[str] = Field(None, max_length=255, description="ที่อยู่ออกใบกำกับภาษี บรรทัดที่ 2")
    tax_id: Optional[str] = Field(None, max_length=20, description="เลขประจำตัวผู้เสียภาษี 13 หลัก")
    status: str = Field("A", pattern="^[AI]$", description="สถานะข้อมูล A=Active, I=Inactive")


class SetupCompanyTaxCreate(SetupCompanyTaxBase):
    pass


class SetupCompanyTaxUpdate(BaseModel):
    company_name_th: Optional[str] = Field(None, max_length=255)
    company_name_en: Optional[str] = Field(None, max_length=255)
    tax_addr1: Optional[str] = Field(None, max_length=255)
    tax_addr2: Optional[str] = Field(None, max_length=255)
    tax_id: Optional[str] = Field(None, max_length=20)
    status: Optional[str] = Field(None, pattern="^[AI]$")


class SetupCompanyTaxResponse(SetupCompanyTaxBase):
    # No pattern — Response allows any value (AS/400 migration may have non-standard status)
    status: Optional[str] = None
    created_by: Optional[str] = None
    created_date: Optional[datetime] = None
    modified_by: Optional[str] = None
    modified_date: Optional[datetime] = None

    model_config = {"from_attributes": True}


class SetupCompanyTaxListResponse(BaseModel):
    total: int
    page: int
    page_size: int
    items: list[SetupCompanyTaxResponse]



