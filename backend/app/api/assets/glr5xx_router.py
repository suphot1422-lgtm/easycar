"""
Phase 3 Fixed Asset Reports Router (Meta + GLR510C..GLR560C)
"""
from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from app.database import get_db
from app.api.assets.asset_reports_common import load_report_filters_meta
from app.api.assets.glr510_520_service import get_glr510_report, get_glr520_report
from app.api.assets.glr530_540_560_service import (
    get_glr530_report,
    get_glr540_report,
    get_glr560_report,
)

router = APIRouter()


@router.get("/reports/meta")
def api_asset_reports_meta(company_code: str = "99", db: Session = Depends(get_db)):
    return load_report_filters_meta(db, company_code)


@router.get("/glr510/report")
def api_glr510_report(
    company_code: str = "99",
    branch_code: Optional[str] = None,
    asset_group: Optional[str] = None,
    asset_code: Optional[str] = None,
    serial_from: int = Query(0, ge=0),
    serial_to: int = Query(0, ge=0),
    vendor_from: Optional[str] = None,
    vendor_to: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    as_date: Optional[str] = None,
    bal_left_mode: str = "1",
    dep_type: Optional[str] = None,
    report_by: str = "3",
    report_lang: str = "1",
    db: Session = Depends(get_db),
):
    return get_glr510_report(
        db, company_code, branch_code, asset_group, asset_code,
        serial_from, serial_to, vendor_from, vendor_to,
        date_from, date_to, as_date, bal_left_mode, dep_type, report_by, report_lang,
    )


@router.get("/glr520/report")
def api_glr520_report(
    company_code: str = "99",
    branch_code: Optional[str] = None,
    asset_group: Optional[str] = None,
    as_date: Optional[str] = None,
    dep_type: Optional[str] = None,
    report_by: str = "1",
    report_lang: str = "1",
    db: Session = Depends(get_db),
):
    return get_glr520_report(db, company_code, branch_code, asset_group, as_date, dep_type, report_by, report_lang)


@router.get("/glr530/report")
def api_glr530_report(
    company_code: str = "99",
    branch_code: Optional[str] = None,
    asset_group: Optional[str] = None,
    item_from: Optional[str] = None,
    item_to: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    dep_type: Optional[str] = None,
    db: Session = Depends(get_db),
):
    return get_glr530_report(
        db, company_code, branch_code, asset_group, item_from, item_to, date_from, date_to, dep_type
    )


@router.get("/glr540/report")
def api_glr540_report(
    company_code: str = "99",
    branch_code: Optional[str] = None,
    asset_group: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    tx_type: str = "ALL",
    db: Session = Depends(get_db),
):
    return get_glr540_report(db, company_code, branch_code, asset_group, date_from, date_to, tx_type)


@router.get("/glr560/report")
def api_glr560_report(
    company_code: str = "99",
    branch_code: Optional[str] = None,
    asset_group: Optional[str] = None,
    as_date: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    report_lang: str = "1",
    db: Session = Depends(get_db),
):
    return get_glr560_report(db, company_code, branch_code, asset_group, as_date, date_from, date_to, report_lang)
