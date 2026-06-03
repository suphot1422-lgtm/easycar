from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.schemas.products import (
    SetupProductCreate, SetupProductUpdate, SetupProductResponse, SetupProductListResponse
)
from app.services.products import (
    get_all_products, get_product, create_product, update_product, delete_product
)

router = APIRouter(prefix="/products", tags=["Product Master"])

@router.get("/", response_model=SetupProductListResponse, summary="รายการรหัสสินค้าทั้งหมด")
def list_products(
    search: str | None = Query(None, description="ค้นหาด้วยรหัสสินค้า หรือชื่อภาษาไทย/อังกฤษ"),
    company: str | None = Query(None, description="กรองด้วยรหัสบริษัท"),
    item_class: str | None = Query(None, description="กรองด้วยประเภทสินค้า (Item Class)"),
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=500),
    db: Session = Depends(get_db),
):
    total, items = get_all_products(
        db, search=search, company=company, item_class=item_class, page=page, page_size=page_size
    )
    return {"total": total, "page": page, "page_size": page_size, "items": items}

@router.get("/{company}/{item_no}", response_model=SetupProductResponse, summary="ดูรายละเอียดสินค้า")
def get_single_product(
    company: str, item_no: str, db: Session = Depends(get_db)
):
    obj = get_product(db, company.upper(), item_no.upper())
    if not obj:
        raise HTTPException(
            status_code=404,
            detail=f"Product not found for company {company} and item_no {item_no}"
        )
    return obj

@router.post("/", response_model=SetupProductResponse, status_code=status.HTTP_201_CREATED, summary="เพิ่มสินค้าใหม่")
def add_product(data: SetupProductCreate, db: Session = Depends(get_db)):
    existing = get_product(db, data.company.upper(), data.item_no.upper())
    if existing:
        raise HTTPException(
            status_code=409,
            detail=f"Product already exists for company {data.company} and item_no {data.item_no}"
        )
    data.company = data.company.upper()
    data.item_no = data.item_no.upper()
    return create_product(db, data)

@router.put("/{company}/{item_no}", response_model=SetupProductResponse, summary="แก้ไขข้อมูลสินค้า")
def edit_product(
    company: str,
    item_no: str,
    data: SetupProductUpdate,
    db: Session = Depends(get_db),
):
    obj = update_product(db, company.upper(), item_no.upper(), data)
    if not obj:
        raise HTTPException(
            status_code=404,
            detail=f"Product not found for company {company} and item_no {item_no}"
        )
    return obj

@router.delete("/{company}/{item_no}", status_code=status.HTTP_204_NO_CONTENT, summary="ลบสินค้า")
def remove_product(
    company: str, item_no: str, db: Session = Depends(get_db)
):
    if not delete_product(db, company.upper(), item_no.upper()):
        raise HTTPException(
            status_code=404,
            detail=f"Product not found for company {company} and item_no {item_no}"
        )
