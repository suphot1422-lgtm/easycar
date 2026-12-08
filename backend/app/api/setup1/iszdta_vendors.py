"""
API endpoints for iszdta.vendors (AS/400 BIKVM1+VM3 migrated data)
Source: AS/400 ISZDTA library — READ-ONLY at source
"""
from fastapi import APIRouter, Depends, Query, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import select, func, or_
from app.database import get_db
from app.models.iszdta_vendors import IszdtaVendor
from app.services.setup1 import safe_setattr
from pydantic import BaseModel
from typing import Optional

router = APIRouter(prefix="/iszdta/vendors", tags=["ISZDTA Vendors (AS/400)"])

REGION_MAP = {"1": "กรุงเทพฯ", "2": "ต่างจังหวัด", "3": "ต่างประเทศ"}
ORDER_MAP  = {"P": "โทรศัพท์", "T": "โทรศัพท์", "S": "พนักงานขาย", "L": "อื่นๆ", "E": "อีเมล"}


class VendorOut(BaseModel):
    vend_no: str
    status: Optional[str] = None
    vend_name_en: Optional[str] = None
    vend_name_th: Optional[str] = None
    pre_name: Optional[str] = None
    addr1: Optional[str] = None
    addr2: Optional[str] = None
    addr3: Optional[str] = None
    region_code: Optional[str] = None
    area_code: Optional[str] = None
    sub_area_code: Optional[str] = None
    amphur_code: Optional[str] = None
    zip_code: Optional[str] = None
    vend_type: Optional[str] = None
    contact1: Optional[str] = None
    contact2: Optional[str] = None
    order_type: Optional[str] = None
    start_date_raw: Optional[int] = None
    tax_id: Optional[str] = None
    tax_type: Optional[str] = None
    type_income: Optional[str] = None
    type_income2: Optional[str] = None
    pct_tax: Optional[float] = None
    bank_code: Optional[str] = None
    bank_acc_no: Optional[str] = None
    beneficiary_chg: Optional[str] = None

    model_config = {"from_attributes": True}


class VendorCreate(BaseModel):
    vend_no: str
    status: Optional[str] = None
    vend_name_en: Optional[str] = None
    vend_name_th: Optional[str] = None
    pre_name: Optional[str] = None
    addr1: Optional[str] = None
    addr2: Optional[str] = None
    addr3: Optional[str] = None
    region_code: Optional[str] = None
    area_code: Optional[str] = None
    sub_area_code: Optional[str] = None
    amphur_code: Optional[str] = None
    zip_code: Optional[str] = None
    vend_type: Optional[str] = None
    contact1: Optional[str] = None
    contact2: Optional[str] = None
    order_type: Optional[str] = None
    start_date_raw: Optional[int] = None
    tax_id: Optional[str] = None
    tax_type: Optional[str] = None
    type_income: Optional[str] = None
    type_income2: Optional[str] = None
    pct_tax: Optional[float] = None
    bank_code: Optional[str] = None
    bank_acc_no: Optional[str] = None
    beneficiary_chg: Optional[str] = None


class VendorUpdate(BaseModel):
    status: Optional[str] = None
    vend_name_en: Optional[str] = None
    vend_name_th: Optional[str] = None
    pre_name: Optional[str] = None
    addr1: Optional[str] = None
    addr2: Optional[str] = None
    addr3: Optional[str] = None
    region_code: Optional[str] = None
    area_code: Optional[str] = None
    sub_area_code: Optional[str] = None
    amphur_code: Optional[str] = None
    zip_code: Optional[str] = None
    vend_type: Optional[str] = None
    contact1: Optional[str] = None
    contact2: Optional[str] = None
    order_type: Optional[str] = None
    start_date_raw: Optional[int] = None
    tax_id: Optional[str] = None
    tax_type: Optional[str] = None
    type_income: Optional[str] = None
    type_income2: Optional[str] = None
    pct_tax: Optional[float] = None
    bank_code: Optional[str] = None
    bank_acc_no: Optional[str] = None
    beneficiary_chg: Optional[str] = None


class VendorListOut(BaseModel):
    total: int
    page: int
    page_size: int
    items: list[VendorOut]


@router.get("", response_model=VendorListOut, summary="รายการเจ้าหนี้จาก AS/400 (BIKVM1+VM3)")
def list_vendors(
    search: str | None = Query(None, description="ค้นหารหัส/ชื่อเจ้าหนี้"),
    status: str | None = Query(None, description="A=Active, I=Inactive"),
    vend_type: str | None = Query(None, description="กรองประเภทเจ้าหนี้"),
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=500),
    db: Session = Depends(get_db),
):
    stmt = select(IszdtaVendor)

    if search:
        stmt = stmt.where(or_(
            IszdtaVendor.vend_no.ilike(f"%{search}%"),
            IszdtaVendor.vend_name_th.ilike(f"%{search}%"),
            IszdtaVendor.vend_name_en.ilike(f"%{search}%"),
            IszdtaVendor.tax_id.ilike(f"%{search}%"),
        ))
    if status:
        stmt = stmt.where(IszdtaVendor.status == status.upper())
    if vend_type:
        stmt = stmt.where(IszdtaVendor.vend_type == vend_type.upper())

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    stmt = stmt.order_by(IszdtaVendor.vend_no)
    stmt = stmt.offset((page - 1) * page_size).limit(page_size)
    items = list(db.scalars(stmt).all())

    return {"total": total, "page": page, "page_size": page_size, "items": items}


@router.get("/{vend_no}", response_model=VendorOut, summary="รายละเอียดเจ้าหนี้")
def get_vendor(vend_no: str, db: Session = Depends(get_db)):
    obj = db.get(IszdtaVendor, vend_no.upper())
    if not obj:
        raise HTTPException(status_code=404, detail=f"Vendor {vend_no} not found")
    return obj


@router.post("", response_model=VendorOut, status_code=201, summary="เพิ่มเจ้าหนี้ใหม่")
def create_vendor(data: VendorCreate, db: Session = Depends(get_db)):
    existing = db.get(IszdtaVendor, data.vend_no.upper())
    if existing:
        raise HTTPException(status_code=409, detail=f"Vendor '{data.vend_no}' already exists")
    obj = IszdtaVendor(**data.model_dump())
    obj.vend_no = obj.vend_no.upper()
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


@router.put("/{vend_no}", response_model=VendorOut, summary="แก้ไขข้อมูลเจ้าหนี้")
def update_vendor(vend_no: str, data: VendorUpdate, db: Session = Depends(get_db)):
    obj = db.get(IszdtaVendor, vend_no.upper())
    if not obj:
        raise HTTPException(status_code=404, detail="Vendor not found")
    for k, v in data.model_dump(exclude_unset=True).items():
        safe_setattr(obj, k, v)
    db.commit()
    db.refresh(obj)
    return obj


@router.delete("/{vend_no}", status_code=204, summary="ลบเจ้าหนี้")
def delete_vendor(vend_no: str, db: Session = Depends(get_db)):
    obj = db.get(IszdtaVendor, vend_no.upper())
    if not obj:
        raise HTTPException(status_code=404, detail="Vendor not found")
    db.delete(obj)
    db.commit()
