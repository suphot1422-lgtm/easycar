"""
GLQ110 Monthly General Ledger Inquiry, Trial Balance & Account Detail Router.
Mounted under `/api/v1/gl` (and `/api/gl`) by `backend/app/api/gl/gl.py`.
Preserves 100% legacy endpoint paths:
  - GET /accounts/{account_code}/detail
  - GET /trial-balance
  - GET /glq110/trial-balance
  - GET /glq110/metadata
  - GET /glq110/f2-by-doc
  - GET /glq110/f3-by-account
"""
from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.api.gl.glq110_service import (
    get_account_detail,
    get_glq110_f2_by_doc,
    get_glq110_f3_by_account,
    get_glq110_metadata,
    get_trial_balance,
)

router = APIRouter()


@router.get("/accounts/{account_code}/detail")
def api_get_account_detail(
    account_code: str,
    company_code: str = Query("99"),
    year: Optional[int] = Query(None),
    db: Session = Depends(get_db),
):
    return get_account_detail(
        db,
        account_code=account_code,
        company_code=company_code,
        year=year,
    )


@router.get("/trial-balance")
@router.get("/glq110/trial-balance")
def api_get_trial_balance(
    period: int = Query(1, ge=0, le=12),
    year: int = Query(26),
    mode: str = Query("F4"),
    search: Optional[str] = Query(None),
    company_code: Optional[str] = Query("99"),
    prefix_code: Optional[str] = Query(None),
    start_account: Optional[str] = Query(None),
    limit: int = Query(300, ge=1, le=10000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    return get_trial_balance(
        db,
        period=period,
        year=year,
        mode=mode,
        search=search,
        company_code=company_code,
        prefix_code=prefix_code,
        start_account=start_account,
        limit=limit,
        offset=offset,
    )


@router.get("/glq110/metadata")
def api_get_glq110_metadata(
    company_code: str = Query("99"),
    db: Session = Depends(get_db),
):
    return get_glq110_metadata(db, company_code=company_code)


@router.get("/glq110/f2-by-doc")
def api_get_glq110_f2_by_doc(
    company_code: str = Query("99"),
    branch_code: Optional[str] = Query("00"),
    year: int = Query(26),
    period: int = Query(1, ge=1, le=12),
    doc_code: Optional[str] = Query(None),
    doc_no: Optional[str] = Query(None),
    doc_date: Optional[str] = Query(None),
    prefix_code: Optional[str] = Query(None),
    account_code: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=5000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    return get_glq110_f2_by_doc(
        db,
        company_code=company_code,
        branch_code=branch_code,
        year=year,
        period=period,
        doc_code=doc_code,
        doc_no=doc_no,
        doc_date=doc_date,
        prefix_code=prefix_code,
        account_code=account_code,
        search=search,
        limit=limit,
        offset=offset,
    )


@router.get("/glq110/f3-by-account")
def api_get_glq110_f3_by_account(
    company_code: str = Query("99"),
    branch_code: Optional[str] = Query("00"),
    year: int = Query(26),
    period: int = Query(1, ge=1, le=12),
    account_code: Optional[str] = Query("0-7-21-01"),
    prefix_code: Optional[str] = Query(None),
    doc_code: Optional[str] = Query(None),
    doc_no: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=5000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    return get_glq110_f3_by_account(
        db,
        company_code=company_code,
        branch_code=branch_code,
        year=year,
        period=period,
        account_code=account_code,
        prefix_code=prefix_code,
        doc_code=doc_code,
        doc_no=doc_no,
        search=search,
        limit=limit,
        offset=offset,
    )
