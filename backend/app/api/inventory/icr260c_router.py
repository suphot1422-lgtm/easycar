"""
ICR260C API Router — รายงานสินค้าคงเหลือปลายงวด (Month-End Stock Analysis)
"""
from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from app.database import get_db
from app.api.inventory.icr260c_service import (
    get_icr260_options,
    list_icr260_ending_inventory,
)

router = APIRouter(tags=["Inventory ICR260C"])


@router.get("/icr260/options")
@router.get("/icr260c/options")
def api_icr260_options(db: Session = Depends(get_db)):
    return get_icr260_options(db)


@router.get("/icr260")
@router.get("/icr260c")
def api_icr260_ending_inventory(
    company: Optional[str] = Query(None),
    company_code: Optional[str] = Query("99"),
    month_year: Optional[str] = Query(None, description="MM/YY"),
    select_type: str = Query("2", description="1-Product, 2-Warehouse, 3-Frame No."),
    lot: str = Query("N", description="N-BIKIM6/BIKIM1, Y-BIKIM3"),
    item_code: Optional[str] = Query(None),
    warehouse: Optional[str] = Query(None),
    warehouse_from: Optional[str] = Query(None),
    warehouse_to: Optional[str] = Query(None),
    frame_no: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(1000, ge=1, le=2000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    eff_cmp = company if company is not None else company_code
    return list_icr260_ending_inventory(
        db,
        company_code=eff_cmp,
        month_year=month_year,
        select_type=select_type,
        lot=lot,
        item_code=item_code,
        warehouse=warehouse,
        warehouse_from=warehouse_from,
        warehouse_to=warehouse_to,
        frame_no=frame_no,
        search=search,
        limit=limit,
        offset=offset,
    )
