"""
FastAPI Router for RPM210C — Red Plate Deposit Receipt.
Exposes /rpm210c/* and legacy aliases /deposits.
"""
from typing import Optional
from fastapi import APIRouter, Body, Depends, Query
from sqlalchemy.orm import Session
from app.database import get_db
from app.api.red_plates import rpm210c_print_service as print_svc
from app.api.red_plates import rpm210c_service as svc
from app.api.red_plates.rpm210c_schemas import (
    Rpm210CancelRequest,
    Rpm210GlPreviewRequest,
    Rpm210SaveRequest,
)

router = APIRouter(tags=["RPM210C Red Plate Deposits"])


@router.get("/rpm210c/receipts")
@router.get("/deposits")
def list_rpm210c_receipts(
    company_code: Optional[str] = Query("ALL"),
    branch_code: Optional[str] = Query("ALL"),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    status_filter: Optional[str] = Query("ALL"),
    action_filter: Optional[str] = Query("ALL"),
    payment_method: Optional[str] = Query("ALL"),
    payment_type: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=2000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    return svc.list_receipts(
        db,
        company_code=company_code,
        branch_code=branch_code,
        date_from=date_from or from_date,
        date_to=date_to or to_date,
        status_filter=status_filter,
        action_filter=action_filter,
        payment_method=payment_type or payment_method,
        search=search,
        limit=limit,
        offset=offset,
    )


@router.get("/rpm210c/next-doc")
def get_rpm210c_next_doc(
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    period_mm: int = Query(..., ge=1, le=12),
    period_yy: int = Query(..., ge=1, le=99),
    db: Session = Depends(get_db),
):
    return svc.get_next_doc(db, company_code, branch_code, period_mm, period_yy)


@router.get("/rpm210c/order-lookup")
def lookup_rpm210c_order(
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    order_year: int = Query(..., ge=1, le=99),
    order_no: int = Query(..., ge=1),
    exclude_doc_no: Optional[int] = Query(None),
    db: Session = Depends(get_db),
):
    return print_svc.lookup_order(
        db,
        company_code=company_code,
        branch_code=branch_code,
        order_year=order_year,
        order_no=order_no,
        exclude_doc_no=exclude_doc_no,
    )


@router.get("/rpm210c/receipts/{yar}/{cmp}/{brn}/{dno}")
def get_rpm210c_receipt_detail(
    yar: int, cmp: str, brn: str, dno: int, db: Session = Depends(get_db)
):
    return svc.get_receipt_detail(db, yar, cmp, brn, dno)


@router.post("/rpm210c/gl-preview")
def preview_rpm210c_gl(
    req: Rpm210GlPreviewRequest,
    db: Session = Depends(get_db),
):
    return svc.preview_gl_lines(db, req)


@router.post("/rpm210c/receipts")
@router.post("/deposits")
def create_rpm210c_receipt(
    req: Rpm210SaveRequest,
    db: Session = Depends(get_db),
):
    return svc.create_receipt(db, req)


@router.put("/rpm210c/receipts/{yar}/{cmp}/{brn}/{dno}")
def update_rpm210c_receipt(
    yar: int,
    cmp: str,
    brn: str,
    dno: int,
    req: Rpm210SaveRequest,
    db: Session = Depends(get_db),
):
    return svc.update_receipt(db, yar, cmp, brn, dno, req)


@router.post("/rpm210c/receipts/{yar}/{cmp}/{brn}/{dno}/cancel")
def cancel_rpm210c_receipt(
    yar: int,
    cmp: str,
    brn: str,
    dno: int,
    req: Optional[Rpm210CancelRequest] = Body(default=None),
    db: Session = Depends(get_db),
):
    return svc.cancel_receipt(db, yar, cmp, brn, dno, reason=req.reason if req else "")


@router.get("/rpm210c/receipts/{yar}/{cmp}/{brn}/{dno}/print")
def print_rpm210c_receipt(
    yar: int,
    cmp: str,
    brn: str,
    dno: int,
    reprint: bool = Query(False),
    db: Session = Depends(get_db),
):
    return print_svc.build_print_payload(db, yar, cmp, brn, dno, reprint=reprint)
