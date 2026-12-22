"""
Financial Reports & Inquiry Router (Category 3)
Endpoints:
  - GET /reports/catalog
  - GET /reports/statement
  - GET /inquiry
"""
from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from app.database import get_db
from app.api.finance.fn_reports_service import (
    get_inquiry_data,
    get_reports_catalog,
    get_statement_layout,
)

router = APIRouter()


@router.get("/reports/catalog")
def get_finance_reports_catalog(
    company_code: Optional[str] = Query(None, description="Optional company filter when selected_only=true"),
    selected_only: bool = Query(False, description="If true, return only reports selected with RNDRB1='Y' and STSRB1='A' in GSKRB1"),
    layout: Optional[str] = Query(None, description="Optional layout filter e.g. 01..09 (matches LAYR11)"),
    db: Session = Depends(get_db),
):
    """Active financial reports catalog from GSKR11 (or filtered by GSKRB1 selection & layout)"""
    return get_reports_catalog(db, company_code=company_code, selected_only=selected_only, layout=layout)


@router.get("/reports/statement")
def get_finance_statement(
    layout: str = Query("01", description="Layout 01 to 09"),
    report_code: Optional[str] = Query(None, description="Report code (blank=All)"),
    company_code: str = Query("99"),
    prefix_code: Optional[str] = Query(None),
    lang: str = Query("1", description="1=Thai, 2=English, 3=Both"),
    report_type: Optional[str] = Query(None, description="Type selector for Layout 03 (1/2) & 07 (1/2/3)"),
    limit: int = Query(1000, ge=1, le=5000),
    db: Session = Depends(get_db),
):
    """Financial statement query across GSKFM0 + GSKFM{1..9} + GSKR11/12 + GSKRM4 + GSKORG"""
    return get_statement_layout(
        db=db,
        layout=layout,
        report_code=report_code,
        company_code=company_code,
        prefix_code=prefix_code,
        lang=lang,
        report_type=report_type,
        limit=limit,
    )


@router.get("/inquiry")
def inquiry_finance_report(
    mode: str = Query("F1", description="F1..F5 inquiry mode"),
    report_code: str = Query("01", description="Report code"),
    layout: str = Query("01", description="Layout 1..9 or 01..09"),
    company_code: str = Query("99"),
    prefix_code: Optional[str] = Query(None),
    view_period: str = Query("M", description="M=Current Month, Y=YTD (used for F5)"),
    limit: int = Query(500, ge=1, le=2000),
    db: Session = Depends(get_db),
):
    """Multi-dimensional financial report inquiry (FNQ310)"""
    return get_inquiry_data(
        db=db,
        mode=mode,
        report_code=report_code,
        layout=layout,
        company_code=company_code,
        prefix_code=prefix_code,
        view_period=view_period,
        limit=limit,
    )
