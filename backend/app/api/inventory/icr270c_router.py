"""
ICR270C API Router — รายงานยอดรับและเบิกประจำปี (Received Date Summary GD1/W00/W01/Sales)
"""
from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from app.database import get_db
from app.api.inventory.icr270c_service import (
    get_icr270_options,
    list_icr270_received_summary,
)

router = APIRouter(tags=["Inventory ICR270C"])


@router.get("/icr270/options")
@router.get("/icr270c/options")
def api_icr270_options(db: Session = Depends(get_db)):
    return get_icr270_options(db)


@router.get("/icr270")
@router.get("/icr270c")
def api_icr270_received_summary(
    company: Optional[str] = Query(None),
    company_code: Optional[str] = Query("99"),
    date_from: Optional[str] = Query(None, description="STDT DD/MM/YY or YYMMDD"),
    date_to: Optional[str] = Query(None, description="EDDT DD/MM/YY or YYMMDD"),
    product_from: Optional[str] = Query(None, description="FPRD"),
    product_to: Optional[str] = Query(None, description="TPRD"),
    search: Optional[str] = Query(None),
    limit: int = Query(1000, ge=1, le=2000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    eff_cmp = company if company is not None else company_code
    return list_icr270_received_summary(
        db,
        company_code=eff_cmp,
        date_from=date_from,
        date_to=date_to,
        product_from=product_from,
        product_to=product_to,
        search=search,
        limit=limit,
        offset=offset,
    )
