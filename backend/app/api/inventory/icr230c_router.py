"""
ICR230C API Router — รายงานความเคลื่อนไหวสินค้าประจำเดือน (Stock Card)
"""
from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from app.database import get_db
from app.api.inventory.icr230c_service import (
    get_icr230_options,
    list_icr230_stock_card,
)

router = APIRouter(tags=["Inventory ICR230C"])


@router.get("/icr230/options")
@router.get("/icr230c/options")
def api_icr230_options(db: Session = Depends(get_db)):
    return get_icr230_options(db)


@router.get("/icr230")
@router.get("/icr230c")
def api_icr230_stock_card(
    company: Optional[str] = Query(None),
    company_code: Optional[str] = Query("99"),
    warehouse: Optional[str] = Query(None),
    month_year: Optional[str] = Query(None, description="MM/YY"),
    period: Optional[str] = Query(None, description="MM/YY alias"),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    select_type: str = Query("2", description="1-Product, 2-Warehouse, 3-Frame No."),
    lot: str = Query("N", description="N-BIKIM2, Y-BIKIM4"),
    item_code: Optional[str] = Query(None),
    frame_no: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(1000, ge=1, le=2000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    eff_cmp = company if company is not None else company_code
    eff_my = month_year if month_year is not None else period
    return list_icr230_stock_card(
        db,
        company_code=eff_cmp,
        warehouse=warehouse,
        month_year=eff_my,
        date_from=date_from,
        date_to=date_to,
        select_type=select_type,
        lot=lot,
        item_code=item_code,
        frame_no=frame_no,
        search=search,
        limit=limit,
        offset=offset,
    )
