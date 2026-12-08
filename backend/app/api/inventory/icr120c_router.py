"""
ICR120C API Router — รายงานเปรียบเทียบแฟ้มต่างๆในระบบสินค้า (Day End Cross Check Stock)
Exposes /icr120* and /icr120c* (mounted under /api/v1/inv and /api/inv in main.py).
"""
from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from app.database import get_db
from app.api.inventory.icr120c_service import (
    get_icr120_options,
    list_icr120_cross_file_comparison,
)

router = APIRouter(tags=["Inventory ICR120C"])


@router.get("/icr120/options")
@router.get("/icr120c/options")
def api_icr120_options(db: Session = Depends(get_db)):
    return get_icr120_options(db)


@router.get("/icr120")
@router.get("/icr120c")
def api_icr120_cross_file_comparison(
    company_code: Optional[str] = Query("99"),
    branch_code: Optional[str] = Query(None),
    check_type: Optional[str] = Query("1", description="1: IM1/IM2, 2: IM3/IM4, 3: IM1/IM3, 4: IM2/IM4, ALL"),
    warehouse: Optional[str] = Query(None),
    status_filter: Optional[str] = Query("ALL", description="ALL, VARIANCE, BALANCED"),
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=2000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    return list_icr120_cross_file_comparison(
        db,
        company_code=company_code,
        branch_code=branch_code,
        check_type=check_type,
        warehouse=warehouse,
        status_filter=status_filter,
        search=search,
        limit=limit,
        offset=offset,
    )
