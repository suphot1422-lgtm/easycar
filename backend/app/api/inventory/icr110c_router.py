"""
ICR110C API Router — พิมพ์แบบฟอร์ม รับ เบิก โอนสินค้า
Exposes /api/v1/inv/icr110* (and /api/v1/inv/icr110c* aliases)
"""
from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from app.database import get_db
from app.api.inventory.icr110c_service import (
    Icr110BatchVouchersRequest,
    get_batch_vouchers,
    get_options,
    get_voucher_detail,
    list_vouchers,
    mark_printed,
)

router = APIRouter(prefix="/api/v1/inv", tags=["Inventory ICR110C"])


@router.get("/icr110/options")
@router.get("/icr110c/options")
def api_icr110_options(db: Session = Depends(get_db)):
    return get_options(db)


@router.get("/icr110")
@router.get("/icr110c")
def api_icr110_list(
    company_code: Optional[str] = Query("99"),
    branch_code: Optional[str] = Query(None),
    year: Optional[str] = Query(None),
    doc_code: Optional[str] = Query(None),
    doc_no_from: Optional[int] = Query(None),
    doc_no_to: Optional[int] = Query(None),
    doc_no: Optional[int] = Query(None),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    status_filter: Optional[str] = Query("ALL"),
    form_filter: Optional[str] = Query("ALL"),
    q: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    keyword = q if q is not None else search
    return list_vouchers(
        db,
        company_code=company_code,
        branch_code=branch_code,
        year=year,
        doc_code=doc_code,
        doc_no_from=doc_no_from,
        doc_no_to=doc_no_to,
        doc_no=doc_no,
        date_from=date_from,
        date_to=date_to,
        status_filter=status_filter,
        form_filter=form_filter,
        search=keyword,
        limit=limit,
        offset=offset,
    )


@router.post("/icr110/batch-vouchers")
@router.post("/icr110c/batch-vouchers")
def api_icr110_batch_vouchers(
    payload: Icr110BatchVouchersRequest,
    db: Session = Depends(get_db),
):
    return get_batch_vouchers(db, payload)


@router.get("/icr110/{doc_code}/{doc_no}")
@router.get("/icr110c/{doc_code}/{doc_no}")
def api_icr110_detail(
    doc_code: str,
    doc_no: int,
    company_code: Optional[str] = Query("99"),
    branch_code: Optional[str] = Query("00"),
    form_type: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return get_voucher_detail(
        db,
        doc_code=doc_code,
        doc_no=doc_no,
        company_code=company_code,
        branch_code=branch_code,
        form_type=form_type,
    )


@router.post("/icr110/{doc_code}/{doc_no}/reprint")
@router.post("/icr110c/{doc_code}/{doc_no}/reprint")
def api_icr110_reprint(
    doc_code: str,
    doc_no: int,
    company_code: Optional[str] = Query("99"),
    branch_code: Optional[str] = Query("00"),
    db: Session = Depends(get_db),
):
    return mark_printed(
        db,
        doc_code=doc_code,
        doc_no=doc_no,
        company_code=company_code,
        branch_code=branch_code,
    )
