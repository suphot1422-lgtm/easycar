"""
APR410 Voucher Form Print Router (พิมพ์แบบฟอร์มใบสำคัญ)
Mounted under `/api/v1/gl` (and `/api/gl`) by `backend/app/api/gl/gl.py`.
"""
from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.api.gl.apr410_service import get_apr410_meta, get_apr410_vouchers

router = APIRouter()


@router.get("/apr410/meta")
def api_apr410_meta(
    company_code: str = Query("99"),
    db: Session = Depends(get_db),
):
    return get_apr410_meta(db, company_code)


@router.get("/apr410/vouchers")
def api_apr410_vouchers(
    year: int = Query(26),
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    from_doc_code: Optional[str] = Query(""),
    to_doc_code: Optional[str] = Query(""),
    from_doc_no: int = Query(0, ge=0),
    to_doc_no: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    return get_apr410_vouchers(
        db=db,
        year=year,
        company_code=company_code,
        branch_code=branch_code,
        from_doc_code=from_doc_code,
        to_doc_code=to_doc_code,
        from_doc_no=from_doc_no,
        to_doc_no=to_doc_no,
    )
