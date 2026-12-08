"""
ICR130C API Router — รายงานการเคลื่อนไหวประจำวันระบบสินค้า (Daily Stock Movement)
Exposes /icr130* and /icr130c* (mounted under /api/v1/inv and /api/inv in main.py).
"""
from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from app.database import get_db
from app.api.inventory.icr130c_service import (
    get_icr130_options,
    list_icr130_daily_movements,
)

router = APIRouter(tags=["Inventory ICR130C"])


@router.get("/icr130/options")
@router.get("/icr130c/options")
def api_icr130_options(db: Session = Depends(get_db)):
    return get_icr130_options(db)


@router.get("/icr130")
@router.get("/icr130c")
def api_icr130_daily_movements(
    company_code: Optional[str] = Query("99"),
    branch_code: Optional[str] = Query(None),
    doc_date: Optional[str] = Query(None, description="YYMMDD or DD/MM/YY"),
    date_from: Optional[str] = Query(None, description="YYMMDD or DD/MM/YY"),
    date_to: Optional[str] = Query(None, description="YYMMDD or DD/MM/YY"),
    from_wh: Optional[str] = Query(None),
    from_wh_from: Optional[str] = Query(None),
    from_wh_to: Optional[str] = Query(None),
    to_wh: Optional[str] = Query(None),
    to_wh_from: Optional[str] = Query(None),
    to_wh_to: Optional[str] = Query(None),
    doc_code: Optional[str] = Query(None),
    sort_by: Optional[str] = Query("1", description="1: By Warehouse (ICR131), 2: By Document No (ICR130)"),
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    return list_icr130_daily_movements(
        db,
        company_code=company_code,
        branch_code=branch_code,
        doc_date=doc_date,
        date_from=date_from,
        date_to=date_to,
        from_wh=from_wh,
        from_wh_from=from_wh_from,
        from_wh_to=from_wh_to,
        to_wh=to_wh,
        to_wh_from=to_wh_from,
        to_wh_to=to_wh_to,
        doc_code=doc_code,
        sort_by=sort_by,
        search=search,
        limit=limit,
        offset=offset,
    )
