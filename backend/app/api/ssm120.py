"""
SSM120 — Vendor & Customer Master Router
Manages iszdta.vendors (Vendor Master) and iszdta.BIKCMY (Customer Master)
Supports full CRUD operations
"""
from typing import Any, Optional
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select, func, or_, text
from sqlalchemy.orm import Session
from pydantic import BaseModel, Field

from app.database import get_db
from app.models.iszdta_vendors import IszdtaVendor
from app.models import SetupCustomer  # Maps to BIKCMY under iszdta schema

router = APIRouter(prefix="/api/v1/ssm120", tags=["SSM120 — Vendor & Customer Master"])

# ─────────────────────────────────────────────────
# Vendor Schemas
# ─────────────────────────────────────────────────
class VendorRow(BaseModel):
    status: Optional[str] = "A"
    vendor_code: str  # Maps to vend_no
    thai_name: Optional[str] = ""
    eng_name: Optional[str] = ""
    addr1: Optional[str] = ""
    addr2: Optional[str] = ""
    addr3: Optional[str] = ""
    zip_code: Optional[str] = ""
    vendor_type: Optional[str] = ""
    contact_code: Optional[str] = ""
    order_type: Optional[str] = ""
    region: Optional[str] = ""
    area: Optional[str] = ""
    sub_area: Optional[str] = ""
    amphur: Optional[str] = ""
    start_date: Optional[int] = 0
    tax_id: Optional[str] = ""
    tax_type: Optional[str] = ""
    type_income: Optional[str] = ""
    type_income2: Optional[str] = ""
    pct_tax: Optional[float] = 0.0
    bank_code: Optional[str] = ""
    bank_acc_no: Optional[str] = ""
    beneficiary_chg: Optional[str] = ""

    model_config = {"from_attributes": True}


class VendorCreate(BaseModel):
    vendor_code: str = Field(..., max_length=5)
    status: Optional[str] = Field("A", max_length=1)
    thai_name: Optional[str] = Field("", max_length=50)
    eng_name: Optional[str] = Field("", max_length=35)
    addr1: Optional[str] = Field("", max_length=50)
    addr2: Optional[str] = Field("", max_length=50)
    addr3: Optional[str] = Field("", max_length=50)
    zip_code: Optional[str] = Field("", max_length=5)
    vendor_type: Optional[str] = Field("", max_length=2)
    contact_code: Optional[str] = Field("", max_length=4)
    order_type: Optional[str] = Field("P", max_length=1)
    region: Optional[str] = Field("1", max_length=1)
    area: Optional[str] = Field("", max_length=1)
    sub_area: Optional[str] = Field("", max_length=1)
    amphur: Optional[str] = Field("", max_length=2)
    start_date: Optional[int] = 0
    tax_id: Optional[str] = Field("", max_length=13)
    tax_type: Optional[str] = Field("", max_length=1)
    type_income: Optional[str] = Field("", max_length=2)
    type_income2: Optional[str] = Field("", max_length=2)
    pct_tax: Optional[float] = 0.0
    bank_code: Optional[str] = Field("", max_length=3)
    bank_acc_no: Optional[str] = Field("", max_length=15)
    beneficiary_chg: Optional[str] = Field("N", max_length=1)


class VendorUpdate(BaseModel):
    status: Optional[str] = Field(None, max_length=1)
    thai_name: Optional[str] = Field(None, max_length=50)
    eng_name: Optional[str] = Field(None, max_length=35)
    addr1: Optional[str] = Field(None, max_length=50)
    addr2: Optional[str] = Field(None, max_length=50)
    addr3: Optional[str] = Field(None, max_length=50)
    zip_code: Optional[str] = Field(None, max_length=5)
    vendor_type: Optional[str] = Field(None, max_length=2)
    contact_code: Optional[str] = Field(None, max_length=4)
    order_type: Optional[str] = Field(None, max_length=1)
    region: Optional[str] = Field(None, max_length=1)
    area: Optional[str] = Field(None, max_length=1)
    sub_area: Optional[str] = Field(None, max_length=1)
    amphur: Optional[str] = Field(None, max_length=2)
    start_date: Optional[int] = None
    tax_id: Optional[str] = Field(None, max_length=13)
    tax_type: Optional[str] = Field(None, max_length=1)
    type_income: Optional[str] = Field(None, max_length=2)
    type_income2: Optional[str] = Field(None, max_length=2)
    pct_tax: Optional[float] = None
    bank_code: Optional[str] = Field(None, max_length=3)
    bank_acc_no: Optional[str] = Field(None, max_length=15)
    beneficiary_chg: Optional[str] = Field(None, max_length=1)


class VendorListResponse(BaseModel):
    items: list[VendorRow]
    total: int
    page: int
    page_size: int

# ─────────────────────────────────────────────────
# Customer Schemas
# ─────────────────────────────────────────────────
class CustomerRow(BaseModel):
    status: str
    cust_no: str
    company: str
    branch_code: Optional[str] = "00000"
    cust_name_th: Optional[str] = ""
    addr1_th_line1: Optional[str] = ""
    addr1_th_line2: Optional[str] = ""
    cust_type: Optional[str] = ""
    salesman_code: Optional[str] = ""
    tax_id: Optional[str] = ""
    tel_no1: Optional[str] = ""

    model_config = {"from_attributes": True}


class CustomerCreate(BaseModel):
    cust_no: str = Field(..., max_length=10)
    company: Optional[str] = Field("99", max_length=2)
    branch_code: Optional[str] = Field("00000", max_length=5)
    cust_name_th: Optional[str] = Field("", max_length=100)
    addr1_th_line1: Optional[str] = Field("", max_length=80)
    addr1_th_line2: Optional[str] = Field("", max_length=80)
    cust_type: Optional[str] = Field("", max_length=10)
    salesman_code: Optional[str] = Field("", max_length=15)
    tax_id: Optional[str] = Field("", max_length=20)
    tel_no1: Optional[str] = Field("", max_length=20)
    status: Optional[str] = Field("A", max_length=1)


class CustomerUpdate(BaseModel):
    branch_code: Optional[str] = Field(None, max_length=5)
    cust_name_th: Optional[str] = Field(None, max_length=100)
    addr1_th_line1: Optional[str] = Field(None, max_length=80)
    addr1_th_line2: Optional[str] = Field(None, max_length=80)
    cust_type: Optional[str] = Field(None, max_length=10)
    salesman_code: Optional[str] = Field(None, max_length=15)
    tax_id: Optional[str] = Field(None, max_length=20)
    tel_no1: Optional[str] = Field(None, max_length=20)
    status: Optional[str] = Field(None, max_length=1)


class CustomerListResponse(BaseModel):
    items: list[CustomerRow]
    total: int
    page: int
    page_size: int

# ─────────────────────────────────────────────────
# Mappers
# ─────────────────────────────────────────────────
def _to_vendor_row(v: IszdtaVendor) -> VendorRow:
    return VendorRow(
        status=(v.status or "").strip(),
        vendor_code=(v.vend_no or "").strip(),
        thai_name=(v.vend_name_th or "").strip(),
        eng_name=(v.vend_name_en or "").strip(),
        addr1=(v.addr1 or "").strip(),
        addr2=(v.addr2 or "").strip(),
        addr3=(v.addr3 or "").strip(),
        zip_code=(v.zip_code or "").strip(),
        vendor_type=(v.vend_type or "").strip(),
        contact_code=(v.contact1 or "").strip(),
        order_type=(v.order_type or "").strip(),
        region=(v.region_code or "").strip(),
        area=(v.area_code or "").strip(),
        sub_area=(v.sub_area_code or "").strip(),
        amphur=(v.amphur_code or "").strip(),
        start_date=(v.start_date_raw or 0),
        tax_id=(v.tax_id or "").strip(),
        tax_type=(v.tax_type or "").strip(),
        type_income=(v.type_income or "").strip(),
        type_income2=(v.type_income2 or "").strip(),
        pct_tax=float(v.pct_tax or 0.0),
        bank_code=(v.bank_code or "").strip(),
        bank_acc_no=(v.bank_acc_no or "").strip(),
        beneficiary_chg=(v.beneficiary_chg or "").strip(),
    )


def _to_customer_row(c: SetupCustomer) -> CustomerRow:
    return CustomerRow(
        status=(c.status or "").strip(),
        cust_no=(c.cust_no or "").strip(),
        company="99",
        branch_code=(c.branch_code or "").strip(),
        cust_name_th=(c.cust_name_th or "").strip(),
        addr1_th_line1=(c.addr1_th_line1 or "").strip(),
        addr1_th_line2=(c.addr1_th_line2 or "").strip(),
        cust_type=(c.cust_type or "").strip(),
        salesman_code=(c.salesman_code or "").strip(),
        tax_id=(c.tax_id or "").strip(),
        tel_no1=(c.tel_no1 or "").strip(),
    )

# ─────────────────────────────────────────────────
# VENDOR (เจ้าหนี้) endpoints — iszdta.vendors
# ─────────────────────────────────────────────────

@router.get("/vendors", response_model=VendorListResponse)
def list_vendors(
    search: str | None = Query(None, description="ค้นหารหัส/ชื่อ/ที่อยู่"),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=500),
    db: Session = Depends(get_db),
):
    stmt = select(IszdtaVendor)
    if search:
        search_term = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                IszdtaVendor.vend_no.ilike(search_term),
                IszdtaVendor.vend_name_th.ilike(search_term),
                IszdtaVendor.vend_name_en.ilike(search_term),
                IszdtaVendor.addr1.ilike(search_term),
            )
        )
        
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    stmt = stmt.order_by(IszdtaVendor.vend_no)
    stmt = stmt.offset((page - 1) * page_size).limit(page_size)
    items = db.scalars(stmt).all()
    
    return {
        "items": [_to_vendor_row(v) for v in items],
        "total": total,
        "page": page,
        "page_size": page_size,
    }


@router.get("/vendors/{vendor_code}", response_model=VendorRow)
def get_vendor(vendor_code: str, db: Session = Depends(get_db)):
    obj = db.get(IszdtaVendor, vendor_code.strip().upper())
    if not obj:
        raise HTTPException(status_code=404, detail=f"ไม่พบเจ้าหนี้รหัส {vendor_code}")
    return _to_vendor_row(obj)


@router.post("/vendors", response_model=VendorRow, status_code=status.HTTP_201_CREATED)
def create_vendor(data: VendorCreate, db: Session = Depends(get_db)):
    code_cleaned = data.vendor_code.strip().upper()
    existing = db.get(IszdtaVendor, code_cleaned)
    if existing:
        raise HTTPException(status_code=409, detail=f"มีเจ้าหนี้รหัส {code_cleaned} อยู่แล้ว")
        
    obj = IszdtaVendor(
        vend_no=code_cleaned,
        status=data.status,
        vend_name_th=data.thai_name,
        vend_name_en=data.eng_name,
        addr1=data.addr1,
        addr2=data.addr2,
        addr3=data.addr3,
        zip_code=data.zip_code,
        vend_type=data.vendor_type,
        contact1=data.contact_code,
        order_type=data.order_type,
        region_code=data.region,
        area_code=data.area,
        sub_area_code=data.sub_area,
        amphur_code=data.amphur,
        start_date_raw=data.start_date,
        tax_id=data.tax_id,
        tax_type=data.tax_type,
        type_income=data.type_income,
        type_income2=data.type_income2,
        pct_tax=data.pct_tax,
        bank_code=data.bank_code,
        bank_acc_no=data.bank_acc_no,
        beneficiary_chg=data.beneficiary_chg,
    )
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return _to_vendor_row(obj)


@router.put("/vendors/{vendor_code}", response_model=VendorRow)
def update_vendor(vendor_code: str, data: VendorUpdate, db: Session = Depends(get_db)):
    obj = db.get(IszdtaVendor, vendor_code.strip().upper())
    if not obj:
        raise HTTPException(status_code=404, detail="ไม่พบข้อมูลเจ้าหนี้เพื่อทำการแก้ไข")
        
    updates = data.model_dump(exclude_unset=True)
    
    # Map input names to model names
    mapping = {
        "thai_name": "vend_name_th",
        "eng_name": "vend_name_en",
        "contact_code": "contact1",
        "region": "region_code",
        "area": "area_code",
        "sub_area": "sub_area_code",
        "amphur": "amphur_code",
        "start_date": "start_date_raw",
    }
    
    for k, v in updates.items():
        model_key = mapping.get(k, k)
        setattr(obj, model_key, v)
        
    db.commit()
    db.refresh(obj)
    return _to_vendor_row(obj)


@router.delete("/vendors/{vendor_code}", status_code=status.HTTP_204_NO_CONTENT)
def delete_vendor(vendor_code: str, db: Session = Depends(get_db)):
    obj = db.get(IszdtaVendor, vendor_code.strip().upper())
    if not obj:
        raise HTTPException(status_code=404, detail="ไม่พบข้อมูลเจ้าหนี้เพื่อลบ")
    db.delete(obj)
    db.commit()

# ─────────────────────────────────────────────────
# CUSTOMER (ลูกหนี้) endpoints — iszdta.BIKCMY
# ─────────────────────────────────────────────────

@router.get("/customers", response_model=CustomerListResponse)
def list_customers(
    search: str | None = Query(None, description="ค้นหารหัส/ชื่อ/เลขผู้เสียภาษี"),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=500),
    db: Session = Depends(get_db),
):
    stmt = select(SetupCustomer)
    if search:
        search_term = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                SetupCustomer.cust_no.ilike(search_term),
                SetupCustomer.cust_name_th.ilike(search_term),
                SetupCustomer.tax_id.ilike(search_term),
            )
        )
        
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    stmt = stmt.order_by(SetupCustomer.cust_no)
    stmt = stmt.offset((page - 1) * page_size).limit(page_size)
    items = db.scalars(stmt).all()
    
    return {
        "items": [_to_customer_row(c) for c in items],
        "total": total,
        "page": page,
        "page_size": page_size,
    }


@router.get("/customers/{customer_no}", response_model=CustomerRow)
def get_customer(customer_no: str, db: Session = Depends(get_db)):
    obj = db.get(SetupCustomer, customer_no.strip())
    if not obj:
        raise HTTPException(status_code=404, detail=f"ไม่พบลูกหนี้รหัส {customer_no}")
    return _to_customer_row(obj)


@router.post("/customers", response_model=CustomerRow, status_code=status.HTTP_201_CREATED)
def create_customer(data: CustomerCreate, db: Session = Depends(get_db)):
    code_cleaned = data.cust_no.strip()
    existing = db.get(SetupCustomer, code_cleaned)
    if existing:
        raise HTTPException(status_code=409, detail=f"มีลูกหนี้รหัส {code_cleaned} อยู่แล้ว")
        
    obj = SetupCustomer(
        cust_no=code_cleaned,
        branch_code=data.branch_code,
        cust_name_th=data.cust_name_th,
        addr1_th_line1=data.addr1_th_line1,
        addr1_th_line2=data.addr1_th_line2,
        cust_type=data.cust_type,
        salesman_code=data.salesman_code,
        tax_id=data.tax_id,
        tel_no1=data.tel_no1,
        status=data.status,
    )
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return _to_customer_row(obj)


@router.put("/customers/{customer_no}", response_model=CustomerRow)
def update_customer(customer_no: str, data: CustomerUpdate, db: Session = Depends(get_db)):
    obj = db.get(SetupCustomer, customer_no.strip())
    if not obj:
        raise HTTPException(status_code=404, detail="ไม่พบข้อมูลลูกหนี้เพื่อทำการแก้ไข")
        
    updates = data.model_dump(exclude_unset=True)
    for k, v in updates.items():
        setattr(obj, k, v)
        
    db.commit()
    db.refresh(obj)
    return _to_customer_row(obj)


@router.delete("/customers/{customer_no}", status_code=status.HTTP_204_NO_CONTENT)
def delete_customer(customer_no: str, db: Session = Depends(get_db)):
    obj = db.get(SetupCustomer, customer_no.strip())
    if not obj:
        raise HTTPException(status_code=404, detail="ไม่พบข้อมูลลูกหนี้เพื่อลบ")
    db.delete(obj)
    db.commit()
