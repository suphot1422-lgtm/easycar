"""
Car Sales Customer Master Reports Router (CRR110C, CRR120C, CRR130C)
"""
from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.api.car_sales.crr110c_service import (
    get_customer_report_options,
    list_crr110_customers,
    list_crr120_guarantors,
    list_crr130_customer_status,
)

router = APIRouter(tags=["Car Sales Customer Reports CRR110C-130C"])


@router.get("/crr110c/options")
@router.get("/crr120c/options")
@router.get("/crr130c/options")
def api_crr_customer_options(db: Session = Depends(get_db)):
    return get_customer_report_options(db)


@router.get("/crr110c")
def api_crr110c_report(
    company_code: Optional[str] = Query("99"),
    branch_code: Optional[str] = Query(None),
    cust_from: Optional[str] = Query(None),
    cust_to: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(2000, ge=1, le=5000),
    db: Session = Depends(get_db),
):
    return list_crr110_customers(
        db,
        company_code=company_code,
        branch_code=branch_code,
        cust_from=cust_from,
        cust_to=cust_to,
        search=search,
        limit=limit,
    )


@router.get("/crr120c")
def api_crr120c_report(
    company_code: Optional[str] = Query("99"),
    branch_code: Optional[str] = Query(None),
    cust_from: Optional[str] = Query(None),
    cust_to: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(2000, ge=1, le=5000),
    db: Session = Depends(get_db),
):
    return list_crr120_guarantors(
        db,
        company_code=company_code,
        branch_code=branch_code,
        cust_from=cust_from,
        cust_to=cust_to,
        search=search,
        limit=limit,
    )


@router.get("/crr130c")
def api_crr130c_report(
    company_code: Optional[str] = Query("99"),
    branch_code: Optional[str] = Query(None),
    status_type: Optional[str] = Query(None),
    cust_from: Optional[str] = Query(None),
    cust_to: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(2000, ge=1, le=5000),
    db: Session = Depends(get_db),
):
    return list_crr130_customer_status(
        db,
        company_code=company_code,
        branch_code=branch_code,
        status_type=status_type,
        cust_from=cust_from,
        cust_to=cust_to,
        search=search,
        limit=limit,
    )
