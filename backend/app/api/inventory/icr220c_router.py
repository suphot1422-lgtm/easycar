"""
ICR220C API Router — รายงานสรุปการเคลื่อนไหวสินค้าประจำเดือน
"""
from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from app.database import get_db
from app.api.inventory.icr220c_service import (
    get_icr220_options,
    list_icr220_monthly_movement,
)

router = APIRouter(tags=["Inventory ICR220C"])


@router.get("/icr220/options")
@router.get("/icr220c/options")
def api_icr220_options(db: Session = Depends(get_db)):
    return get_icr220_options(db)


@router.get("/icr220")
@router.get("/icr220c")
def api_icr220_monthly_movement(
    company: Optional[str] = Query(None),
    company_code: Optional[str] = Query("99"),
    period: Optional[str] = Query(None, description="MM/YY e.g. 01/26"),
    month_year: Optional[str] = Query(None, description="MM/YY alias"),
    select_type: str = Query("2", description="1-Product, 2-Warehouse, 3-Frame No."),
    lot: str = Query("N", description="N-BIKIM2, Y-BIKIM4"),
    item_code: Optional[str] = Query(None),
    warehouse: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(1000, ge=1, le=2000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    eff_cmp = company if company is not None else company_code
    eff_period = month_year if month_year is not None else period
    return list_icr220_monthly_movement(
        db,
        company_code=eff_cmp,
        period=eff_period,
        select_type=select_type,
        lot=lot,
        item_code=item_code,
        warehouse=warehouse,
        search=search,
        limit=limit,
        offset=offset,
    )
