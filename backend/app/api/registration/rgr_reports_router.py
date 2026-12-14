"""
Router for Registration System Reports (RGR110C, RGR310C, RGR320C, RGR330C, RGR340C).
"""
from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from app.database import get_db
from app.api.registration.reg_common import get_registration_options
from app.api.registration.rgr_reports_service import (
    get_rgr110_report,
    get_rgr310_report,
    get_rgr320_report,
)
from app.api.registration.rgr_reports_service_b import (
    get_rgr330_report,
    get_rgr340_report,
)

router = APIRouter()


@router.get("/reports/options")
def get_reports_options(db: Session = Depends(get_db)):
    return get_registration_options(db)


@router.get("/reports/rgr110")
@router.get("/reports/rates")
def report_rgr110(
    branch_code: Optional[str] = Query("ALL"),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return get_rgr110_report(db, branch_code=branch_code, search=search)


@router.get("/reports/rgr310")
@router.get("/reports/pending-refunds")
def report_rgr310(
    company_code: Optional[str] = Query("ALL"),
    branch_code: Optional[str] = Query("ALL"),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    as_of_date: Optional[str] = Query(None),
    reg_type: Optional[str] = Query("ALL"),
    select_mode: Optional[str] = Query("1"),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return get_rgr310_report(
        db,
        company_code=company_code,
        branch_code=branch_code,
        date_from=date_from or from_date,
        date_to=date_to or to_date,
        as_of_date=as_of_date,
        reg_type=reg_type,
        select_mode=select_mode,
        search=search,
    )


@router.get("/reports/rgr320")
@router.get("/reports/status")
def report_rgr320(
    company_code: Optional[str] = Query("ALL"),
    branch_code: Optional[str] = Query("ALL"),
    as_of_date: Optional[str] = Query(None),
    reg_type: Optional[str] = Query("ALL"),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return get_rgr320_report(
        db,
        company_code=company_code,
        branch_code=branch_code,
        as_of_date=as_of_date,
        reg_type=reg_type,
        search=search,
    )


@router.get("/reports/rgr330")
@router.get("/reports/movements")
def report_rgr330(
    company_code: Optional[str] = Query("ALL"),
    branch_code: Optional[str] = Query("ALL"),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    as_of_date: Optional[str] = Query(None),
    reg_type: Optional[str] = Query("ALL"),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return get_rgr330_report(
        db,
        company_code=company_code,
        branch_code=branch_code,
        date_from=date_from or from_date,
        date_to=date_to or to_date,
        as_of_date=as_of_date,
        reg_type=reg_type,
        search=search,
    )


@router.get("/reports/rgr340")
@router.get("/reports/monthly")
def report_rgr340(
    company_code: Optional[str] = Query("ALL"),
    branch_code: Optional[str] = Query("ALL"),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    select_mode: Optional[str] = Query("1"),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return get_rgr340_report(
        db,
        company_code=company_code,
        branch_code=branch_code,
        date_from=date_from or from_date,
        date_to=date_to or to_date,
        select_mode=select_mode,
        search=search,
    )
