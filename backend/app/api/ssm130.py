"""
SSM130 — Product & Spare Parts Master Router
Manages iszdta.setup_products
Sourced from BIKPM1 (spare parts) and BIKACC (vehicles)
"""
from typing import Any, Optional
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select, func, or_
from sqlalchemy.orm import Session
from pydantic import BaseModel, Field

from app.database import get_db
from app.models.iszdta_products import IszdtaProduct

router = APIRouter(prefix="/api/v1/ssm130", tags=["SSM130 — Product Master"])

# ─────────────────────────────────────────────────
# Schemas
# ─────────────────────────────────────────────────

class ProductRow(BaseModel):
    company: str
    item_no: str
    thai_name_line1: Optional[str] = ""
    thai_name_line2: Optional[str] = ""
    eng_name_line1: Optional[str] = ""
    eng_name_line2: Optional[str] = ""
    
    unit_name_th1: Optional[str] = ""
    unit_name_th2: Optional[str] = ""
    unit_name_th3: Optional[str] = ""
    unit_name_en1: Optional[str] = ""
    unit_name_en2: Optional[str] = ""
    unit_name_en3: Optional[str] = ""
    
    conv_qty1: float = 1.0
    conv_qty2: float = 1.0
    
    std_cost1: float = 0.0
    std_cost2: float = 0.0
    std_cost3: float = 0.0
    
    avg_cost1: float = 0.0
    avg_cost2: float = 0.0
    avg_cost3: float = 0.0
    
    price1: float = 0.0
    price2: float = 0.0
    price3: float = 0.0
    
    crit_stock1: int = 0
    crit_stock2: int = 0
    crit_stock3: int = 0
    def_whs: Optional[str] = ""
    
    pct_commission: float = 0.0
    discount_code: Optional[str] = ""
    bom_level: int = 0
    cal_depreciation: str = "N"
    depreciation_years: int = 0
    
    item_class: Optional[str] = ""
    sub_item_class: Optional[str] = ""
    item_series: Optional[str] = ""
    acc_code: Optional[str] = ""
    
    lot_process: str = "N"
    lot_calculation_method: str = "1"
    update_stock: str = "Y"
    
    frame_format: Optional[str] = ""
    model_group: Optional[str] = ""
    item_type: str = "S" # V=Vehicle, S=Spare part
    status: str = "A"
    
    model_config = {"from_attributes": True}


class ProductCreate(BaseModel):
    company: str = Field(..., max_length=20)
    item_no: str = Field(..., max_length=20)
    thai_name_line1: Optional[str] = Field("", max_length=100)
    thai_name_line2: Optional[str] = Field("", max_length=100)
    eng_name_line1: Optional[str] = Field("", max_length=80)
    eng_name_line2: Optional[str] = Field("", max_length=80)
    
    unit_name_th1: Optional[str] = Field("", max_length=10)
    unit_name_th2: Optional[str] = Field("", max_length=10)
    unit_name_th3: Optional[str] = Field("", max_length=10)
    unit_name_en1: Optional[str] = Field("", max_length=10)
    unit_name_en2: Optional[str] = Field("", max_length=10)
    unit_name_en3: Optional[str] = Field("", max_length=10)
    
    conv_qty1: float = 1.0
    conv_qty2: float = 1.0
    
    std_cost1: float = 0.0
    std_cost2: float = 0.0
    std_cost3: float = 0.0
    
    avg_cost1: float = 0.0
    avg_cost2: float = 0.0
    avg_cost3: float = 0.0
    
    price1: float = 0.0
    price2: float = 0.0
    price3: float = 0.0
    
    crit_stock1: int = 0
    crit_stock2: int = 0
    crit_stock3: int = 0
    def_whs: Optional[str] = Field("", max_length=3)
    
    pct_commission: float = 0.0
    discount_code: Optional[str] = Field("", max_length=3)
    bom_level: int = 0
    cal_depreciation: str = Field("N", pattern="^[YN]$")
    depreciation_years: int = 0
    
    item_class: Optional[str] = Field("", max_length=2)
    sub_item_class: Optional[str] = Field("", max_length=2)
    item_series: Optional[str] = Field("", max_length=3)
    acc_code: Optional[str] = Field("", max_length=7)
    
    lot_process: str = Field("N", pattern="^[YN]$")
    lot_calculation_method: str = Field("1", pattern="^[123]$")
    update_stock: str = Field("Y", pattern="^[YN]$")
    
    frame_format: Optional[str] = Field("", max_length=50)
    model_group: Optional[str] = Field("", max_length=10)
    item_type: str = Field("S", pattern="^[VS]$")
    status: str = Field("A", pattern="^[AI]$")


class ProductUpdate(BaseModel):
    thai_name_line1: Optional[str] = Field(None, max_length=100)
    thai_name_line2: Optional[str] = Field(None, max_length=100)
    eng_name_line1: Optional[str] = Field(None, max_length=80)
    eng_name_line2: Optional[str] = Field(None, max_length=80)
    
    unit_name_th1: Optional[str] = Field(None, max_length=10)
    unit_name_th2: Optional[str] = Field(None, max_length=10)
    unit_name_th3: Optional[str] = Field(None, max_length=10)
    unit_name_en1: Optional[str] = Field(None, max_length=10)
    unit_name_en2: Optional[str] = Field(None, max_length=10)
    unit_name_en3: Optional[str] = Field(None, max_length=10)
    
    conv_qty1: Optional[float] = None
    conv_qty2: Optional[float] = None
    
    std_cost1: Optional[float] = None
    std_cost2: Optional[float] = None
    std_cost3: Optional[float] = None
    
    avg_cost1: Optional[float] = None
    avg_cost2: Optional[float] = None
    avg_cost3: Optional[float] = None
    
    price1: Optional[float] = None
    price2: Optional[float] = None
    price3: Optional[float] = None
    
    crit_stock1: Optional[int] = None
    crit_stock2: Optional[int] = None
    crit_stock3: Optional[int] = None
    def_whs: Optional[str] = Field(None, max_length=3)
    
    pct_commission: Optional[float] = None
    discount_code: Optional[str] = Field(None, max_length=3)
    bom_level: Optional[int] = None
    cal_depreciation: Optional[str] = Field(None, pattern="^[YN]$")
    depreciation_years: Optional[int] = None
    
    item_class: Optional[str] = Field(None, max_length=2)
    sub_item_class: Optional[str] = Field(None, max_length=2)
    item_series: Optional[str] = Field(None, max_length=3)
    acc_code: Optional[str] = Field(None, max_length=7)
    
    lot_process: Optional[str] = Field(None, pattern="^[YN]$")
    lot_calculation_method: Optional[str] = Field(None, pattern="^[123]$")
    update_stock: Optional[str] = Field(None, pattern="^[YN]$")
    
    frame_format: Optional[str] = Field(None, max_length=50)
    model_group: Optional[str] = Field(None, max_length=10)
    item_type: Optional[str] = Field(None, pattern="^[VS]$")
    status: Optional[str] = Field(None, pattern="^[AI]$")


class ProductListResponse(BaseModel):
    total: int
    page: int
    page_size: int
    items: list[ProductRow]


# ─────────────────────────────────────────────────
# Endpoints
# ─────────────────────────────────────────────────

@router.get("/products", response_model=ProductListResponse, summary="รายการสินค้าทั้งหมด")
def list_products(
    search: str | None = Query(None, description="ค้นหารหัส/ชื่อสินค้า"),
    item_type: str | None = Query(None, description="V=Vehicle, S=Spare parts"),
    status: str | None = Query(None, description="A=Active, I=Inactive"),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=500),
    db: Session = Depends(get_db),
):
    stmt = select(IszdtaProduct)

    if search:
        search_term = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                IszdtaProduct.item_no.ilike(search_term),
                IszdtaProduct.thai_name_line1.ilike(search_term),
                IszdtaProduct.eng_name_line1.ilike(search_term),
            )
        )
    if item_type:
        stmt = stmt.where(IszdtaProduct.item_type == item_type.strip().upper())
    if status:
        stmt = stmt.where(IszdtaProduct.status == status.strip().upper())

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    
    stmt = stmt.order_by(IszdtaProduct.item_no)
    stmt = stmt.offset((page - 1) * page_size).limit(page_size)
    items = list(db.scalars(stmt).all())

    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "items": items,
    }


@router.get("/products/{company}/{item_no}", response_model=ProductRow, summary="ดูรายละเอียดสินค้า")
def get_product(company: str, item_no: str, db: Session = Depends(get_db)):
    obj = db.get(IszdtaProduct, (company.strip(), item_no.strip()))
    if not obj:
        raise HTTPException(
            status_code=404,
            detail=f"ไม่พบสินค้ารหัส {item_no} ในบริษัท {company}"
        )
    return obj


@router.post("/products", response_model=ProductRow, status_code=status.HTTP_201_CREATED, summary="เพิ่มสินค้าใหม่")
def create_product(data: ProductCreate, db: Session = Depends(get_db)):
    company_cleaned = data.company.strip()
    item_no_cleaned = data.item_no.strip()
    
    existing = db.get(IszdtaProduct, (company_cleaned, item_no_cleaned))
    if existing:
        raise HTTPException(
            status_code=409,
            detail=f"มีสินค้ารหัส {item_no_cleaned} ในบริษัท {company_cleaned} อยู่แล้ว"
        )
        
    obj = IszdtaProduct(**data.model_dump())
    obj.company = company_cleaned
    obj.item_no = item_no_cleaned
    obj.created_by = "SSM130"
    
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


@router.put("/products/{company}/{item_no}", response_model=ProductRow, summary="แก้ไขสินค้า")
def update_product(company: str, item_no: str, data: ProductUpdate, db: Session = Depends(get_db)):
    obj = db.get(IszdtaProduct, (company.strip(), item_no.strip()))
    if not obj:
        raise HTTPException(
            status_code=404,
            detail=f"ไม่พบสินค้ารหัส {item_no} เพื่อทำการแก้ไข"
        )
        
    for k, v in data.model_dump(exclude_unset=True).items():
        setattr(obj, k, v)
        
    obj.modified_by = "SSM130"
    db.commit()
    db.refresh(obj)
    return obj


@router.delete("/products/{company}/{item_no}", status_code=status.HTTP_204_NO_CONTENT, summary="ลบสินค้า")
def delete_product(company: str, item_no: str, db: Session = Depends(get_db)):
    obj = db.get(IszdtaProduct, (company.strip(), item_no.strip()))
    if not obj:
        raise HTTPException(
            status_code=404,
            detail=f"ไม่พบสินค้ารหัส {item_no} เพื่อลบข้อมูล"
        )
        
    db.delete(obj)
    db.commit()
