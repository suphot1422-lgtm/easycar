from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field

# ─── Setup Vendor Schemas ─────────────────────────────────────

class SetupVendorBase(BaseModel):
    vend_name_en: Optional[str] = Field(None, max_length=100)
    vend_name_th: Optional[str] = Field(None, max_length=100)

    # Address 1 (Tax Address)
    addr1_line1: Optional[str] = Field(None, max_length=80)
    addr1_line2: Optional[str] = Field(None, max_length=80)
    addr1_line3: Optional[str] = Field(None, max_length=80)
    zip_code1: Optional[str] = Field(None, max_length=5)
    tel_no1: Optional[str] = Field(None, max_length=20)

    # Address 2 (Current Address)
    addr2_line1: Optional[str] = Field(None, max_length=80)
    addr2_line2: Optional[str] = Field(None, max_length=80)
    addr2_line3: Optional[str] = Field(None, max_length=80)
    zip_code2: Optional[str] = Field(None, max_length=5)
    tel_no2: Optional[str] = Field(None, max_length=20)

    # Address 3 (Other Address)
    addr3_line1: Optional[str] = Field(None, max_length=80)
    addr3_line2: Optional[str] = Field(None, max_length=80)
    addr3_line3: Optional[str] = Field(None, max_length=80)
    zip_code3: Optional[str] = Field(None, max_length=5)
    tel_no3: Optional[str] = Field(None, max_length=20)

    region_code: Optional[str] = Field(None, max_length=1)
    area_code: Optional[str] = Field(None, max_length=2)
    sub_area_code: Optional[str] = Field(None, max_length=2)
    divided_sub_area_code: Optional[str] = Field(None, max_length=2)
    
    vend_type: Optional[str] = Field(None, max_length=3)
    contact_person1: Optional[str] = Field(None, max_length=10)
    contact_person2: Optional[str] = Field(None, max_length=10)
    order_type: Optional[str] = Field(None, max_length=1)
    
    tax_id: Optional[str] = Field(None, max_length=20)
    withholding_tax_type: Optional[str] = Field(None, max_length=1)
    type_income: Optional[str] = Field(None, max_length=2)
    pct_tax: float = 0.0
    
    bank_code: Optional[str] = Field(None, max_length=10)
    bank_acc_no: Optional[str] = Field(None, max_length=20)
    beneficiary_charge: Optional[str] = Field(None, max_length=1)
    head_office: str = Field("Y", pattern="^[YN]$")
    branch_no: Optional[str] = Field(None, max_length=5)
    acc_code: Optional[str] = Field(None, max_length=7)
    start_date: Optional[datetime] = None
    status: str = Field("A", pattern="^[AI]$")

class SetupVendorCreate(SetupVendorBase):
    company: str = Field(..., max_length=20)
    branch: str = Field(..., max_length=20)
    vend_no: str = Field(..., max_length=10)

class SetupVendorUpdate(SetupVendorBase):
    pass

class SetupVendorResponse(SetupVendorBase):
    company: str
    branch: str
    vend_no: str
    # No pattern — Response allows any value (AS/400 migration may have non-standard status)
    status: Optional[str] = None
    head_office: Optional[str] = None
    created_by: Optional[str] = None
    created_date: Optional[datetime] = None
    modified_by: Optional[str] = None
    modified_date: Optional[datetime] = None

    model_config = {"from_attributes": True}

class SetupVendorListResponse(BaseModel):
    total: int
    page: int
    page_size: int
    items: list[SetupVendorResponse]


# ─── Setup Customer Schemas ───────────────────────────────────

class SetupCustomerBase(BaseModel):
    cust_name_en: Optional[str] = Field(None, max_length=100)
    cust_name_th: Optional[str] = Field(None, max_length=100)

    # Address 1 (Tax Address)
    addr1_th_line1: Optional[str] = Field(None, max_length=80)
    addr1_th_line2: Optional[str] = Field(None, max_length=80)
    addr1_en_line1: Optional[str] = Field(None, max_length=80)
    addr1_en_line2: Optional[str] = Field(None, max_length=80)
    zip_code1: Optional[str] = Field(None, max_length=5)
    tel_no1: Optional[str] = Field(None, max_length=20)

    # Address 2 (Current Address)
    addr2_th_line1: Optional[str] = Field(None, max_length=80)
    addr2_th_line2: Optional[str] = Field(None, max_length=80)
    addr2_en_line1: Optional[str] = Field(None, max_length=80)
    addr2_en_line2: Optional[str] = Field(None, max_length=80)
    zip_code2: Optional[str] = Field(None, max_length=5)
    tel_no2: Optional[str] = Field(None, max_length=20)

    # Address 3 (Other Address)
    addr3_th_line1: Optional[str] = Field(None, max_length=80)
    addr3_th_line2: Optional[str] = Field(None, max_length=80)
    addr3_en_line1: Optional[str] = Field(None, max_length=80)
    addr3_en_line2: Optional[str] = Field(None, max_length=80)
    zip_code3: Optional[str] = Field(None, max_length=5)
    tel_no3: Optional[str] = Field(None, max_length=20)

    product_ship_to: Optional[str] = Field(None, max_length=1)
    document_ship_to: Optional[str] = Field(None, max_length=1)

    region_code: Optional[str] = Field(None, max_length=1)
    area_code: Optional[str] = Field(None, max_length=2)
    sub_area_code: Optional[str] = Field(None, max_length=2)
    divided_sub_area_code: Optional[str] = Field(None, max_length=2)
    
    cust_type: Optional[str] = Field(None, max_length=10)
    salesman_code: Optional[str] = Field(None, max_length=15)
    contact_person: Optional[str] = Field(None, max_length=10)
    currency_type: Optional[str] = Field(None, max_length=3)
    ship_to_cust: Optional[str] = Field(None, max_length=10)
    ship_by: Optional[str] = Field(None, max_length=1)
    
    tax_id: Optional[str] = Field(None, max_length=20)
    head_office: str = Field("Y", pattern="^[YN]$")
    branch_no: Optional[str] = Field(None, max_length=5)
    acc_code: Optional[str] = Field(None, max_length=7)
    start_date: Optional[datetime] = None
    status: str = Field("A", pattern="^[AI]$")

class SetupCustomerCreate(SetupCustomerBase):
    company: str = Field(..., max_length=20)
    branch: str = Field(..., max_length=20)
    cust_no: str = Field(..., max_length=10)

class SetupCustomerUpdate(SetupCustomerBase):
    pass

class SetupCustomerResponse(SetupCustomerBase):
    company: str
    branch: str
    cust_no: str
    # No pattern — Response allows any value (AS/400 migration may have non-standard status)
    status: Optional[str] = None
    head_office: Optional[str] = None
    created_by: Optional[str] = None
    created_date: Optional[datetime] = None
    modified_by: Optional[str] = None
    modified_date: Optional[datetime] = None

    model_config = {"from_attributes": True}

class SetupCustomerListResponse(BaseModel):
    total: int
    page: int
    page_size: int
    items: list[SetupCustomerResponse]
