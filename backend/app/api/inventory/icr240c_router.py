"""
ICR240C API Router — รายงานเบิกวัตถุดิบ/ตัวถัง
"""
from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from app.database import get_db
from app.api.inventory.icr240c_service import (
    get_icr240_options,
    list_icr240_material_by_job,
)

router = APIRouter(tags=["Inventory ICR240C"])


@router.get("/icr240/options")
@router.get("/icr240c/options")
def api_icr240_options(db: Session = Depends(get_db)):
    return get_icr240_options(db)


@router.get("/icr240")
@router.get("/icr240c")
def api_icr240_material_by_job(
    company: Optional[str] = Query(None),
    company_code: Optional[str] = Query("99"),
    branch_code: Optional[str] = Query(None),
    month_year: Optional[str] = Query(None, description="MM/YY"),
    select_type: str = Query("1", description="1-Warehouse Transfer MTD/YTD, 2-Material Usage by Frame"),
    from_wh_from: Optional[str] = Query(None),
    from_wh_to: Optional[str] = Query(None),
    to_wh_from: Optional[str] = Query(None),
    to_wh_to: Optional[str] = Query(None),
    frame_from: Optional[str] = Query(None),
    frame_to: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(1000, ge=1, le=2000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    eff_cmp = company if company is not None else company_code
    return list_icr240_material_by_job(
        db,
        company_code=eff_cmp,
        branch_code=branch_code,
        month_year=month_year,
        select_type=select_type,
        from_wh_from=from_wh_from,
        from_wh_to=from_wh_to,
        to_wh_from=to_wh_from,
        to_wh_to=to_wh_to,
        frame_from=frame_from,
        frame_to=frame_to,
        search=search,
        limit=limit,
        offset=offset,
    )
