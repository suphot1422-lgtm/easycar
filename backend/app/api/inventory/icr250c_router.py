"""
ICR250C API Router — รายงานวิเคราะห์อายุสินค้าคงคลัง
"""
from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from app.database import get_db
from app.api.inventory.icr250c_service import (
    get_icr250_options,
    list_icr250_inventory_aging,
)

router = APIRouter(tags=["Inventory ICR250C"])


@router.get("/icr250/options")
@router.get("/icr250c/options")
def api_icr250_options(db: Session = Depends(get_db)):
    return get_icr250_options(db)


@router.get("/icr250")
@router.get("/icr250c")
def api_icr250_inventory_aging(
    company: Optional[str] = Query(None),
    company_code: Optional[str] = Query("99"),
    as_of_date: Optional[str] = Query(None, description="DD/MM/YY or YYMMDD"),
    period_days: int = Query(30, ge=1, le=365, description="PRV# days per bucket"),
    lot: str = Query("N", description="N-BIKIM1 (2 buckets + cost), Y-BIKIM3 (4 buckets)"),
    stock_mode: str = Query("1", description="1-Summary, 2-Lot Detail (when lot=Y)"),
    warehouse: Optional[str] = Query(None),
    bucket_filter: Optional[str] = Query("ALL", description="ALL, B1, B2, B3, B4"),
    search: Optional[str] = Query(None),
    limit: int = Query(1000, ge=1, le=2000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    eff_cmp = company if company is not None else company_code
    return list_icr250_inventory_aging(
        db,
        company_code=eff_cmp,
        as_of_date=as_of_date,
        period_days=period_days,
        lot=lot,
        stock_mode=stock_mode,
        warehouse=warehouse,
        bucket_filter=bucket_filter,
        search=search,
        limit=limit,
        offset=offset,
    )
