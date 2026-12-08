"""FastAPI Router for ARM210C Receipt Processing."""
from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from app.database import get_db
from app.api.receipts.arm210.schemas import (
    Arm210CancelRequest,
    Arm210PreviewGlRequest,
    Arm210PrintLogRequest,
    Arm210SaveRequest,
)
from app.api.receipts.arm210.lookups import (
    fetch_customer_billing_notes,
    fetch_unpaid_invoices,
    get_arm210_lookups,
    lookup_arm210_customers,
    preview_next_receipt_no,
)
from app.api.receipts.arm210.accounting import build_auto_gl_and_tax
from app.api.receipts.arm210.persistence import (
    cancel_arm210_receipt,
    get_arm210_receipt_detail,
    list_arm210_receipts,
    log_arm210_print,
    save_arm210_receipt,
)

router = APIRouter(prefix="/arm210", tags=["ARM210C Receipts"])


@router.get("/lookups")
def api_arm210_lookups(
    company_code: str = Query("99"),
    db: Session = Depends(get_db),
):
    return get_arm210_lookups(db, company_code)


@router.get("/customers")
def api_arm210_customers(
    search: Optional[str] = Query(None),
    customer_group: Optional[str] = Query("ALL"),
    company_code: Optional[str] = Query("99"),
    limit: int = Query(200, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    return lookup_arm210_customers(db, search, customer_group, company_code, limit, offset)


@router.get("/unpaid-invoices")
def api_arm210_unpaid_invoices(
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    customer_code: str = Query(...),
    dept_code: Optional[str] = Query(None),
    display_from_year: int = Query(25),
    refer_sales_inv: str = Query("ALL"),
    db: Session = Depends(get_db),
):
    items = fetch_unpaid_invoices(
        db=db,
        company_code=company_code,
        branch_code=branch_code,
        customer_code=customer_code,
        dept_code=dept_code,
        display_from_year=display_from_year,
        refer_sales_inv=refer_sales_inv,
    )
    return {"items": items, "total": len(items)}


@router.get("/billing-notes")
def api_arm210_billing_notes(
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    customer_code: str = Query(...),
    db: Session = Depends(get_db),
):
    items = fetch_customer_billing_notes(db, company_code, branch_code, customer_code)
    return {"items": items, "total": len(items)}


@router.get("/next-number")
def api_arm210_next_number(
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    period_year: int = Query(26),
    period_month: int = Query(1),
    db: Session = Depends(get_db),
):
    return {"receipt_no": preview_next_receipt_no(db, company_code, branch_code, period_year, period_month)}


@router.post("/preview-gl")
def api_arm210_preview_gl(
    req: Arm210PreviewGlRequest,
    db: Session = Depends(get_db),
):
    return build_auto_gl_and_tax(db, req)


@router.get("/receipts")
def api_arm210_list_receipts(
    company_code: Optional[str] = Query("99"),
    branch_code: Optional[str] = Query(None),
    dept_code: Optional[str] = Query(None),
    status: Optional[str] = Query("ALL"),
    customer_code: Optional[str] = Query(None),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    return list_arm210_receipts(
        db=db,
        company_code=company_code,
        branch_code=branch_code,
        dept_code=dept_code,
        status=status,
        customer_code=customer_code,
        from_date=from_date,
        to_date=to_date,
        search=search,
        limit=limit,
        offset=offset,
    )


@router.get("/receipts/{receipt_no}")
def api_arm210_receipt_detail(
    receipt_no: str,
    company_code: str = Query("99"),
    branch_code: Optional[str] = Query(None),
    fiscal_year: Optional[int] = Query(None),
    db: Session = Depends(get_db),
):
    return get_arm210_receipt_detail(db, receipt_no, company_code, branch_code, fiscal_year)


@router.post("/receipts")
def api_arm210_create_receipt(
    req: Arm210SaveRequest,
    db: Session = Depends(get_db),
):
    return save_arm210_receipt(db, req, edit_receipt_no=None)


@router.put("/receipts/{receipt_no}")
def api_arm210_update_receipt(
    receipt_no: str,
    req: Arm210SaveRequest,
    db: Session = Depends(get_db),
):
    return save_arm210_receipt(db, req, edit_receipt_no=receipt_no)


@router.post("/receipts/{receipt_no}/cancel")
def api_arm210_cancel_receipt(
    receipt_no: str,
    req: Arm210CancelRequest,
    db: Session = Depends(get_db),
):
    return cancel_arm210_receipt(db, receipt_no, req)


@router.post("/receipts/{receipt_no}/print-log")
def api_arm210_print_log(
    receipt_no: str,
    req: Arm210PrintLogRequest,
    db: Session = Depends(get_db),
):
    return log_arm210_print(db, receipt_no, req)
