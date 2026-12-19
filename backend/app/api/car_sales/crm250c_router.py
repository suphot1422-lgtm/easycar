"""
CRM250C Router — FastAPI routes for บันทึก/แก้ไข ใบติดตั้ง/ใบสั่งซื้อ อุปกรณ์ตกแต่ง
Mounted under /api/car (and /api/v1/car) -> /api/car/crm250c/...
"""
from typing import Optional
from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy.orm import Session
from app.database import get_db
from app.api.car_sales.crm250c_service import (
    Crm250OrderPayload,
    get_companies_lookup,
    get_branches_lookup,
    get_departments_lookup,
    get_vendors_lookup,
    get_bookings_lookup,
    get_booking_pending_items,
    list_crm250_orders,
    get_crm250_order_detail,
    create_crm250_order,
    update_crm250_order,
    cancel_crm250_order,
)

router = APIRouter(prefix="/crm250c", tags=["CRM250C"])


def _extract_user_id(request: Request) -> str:
    raw = (
        getattr(request.state, "user_id", None)
        or request.headers.get("x-user-id")
        or request.headers.get("x-auth-user")
        or ""
    ).strip()
    return (raw or "WEBSYS")[:10]


@router.get("/lookups/companies")
def api_companies(db: Session = Depends(get_db)):
    return get_companies_lookup(db)


@router.get("/lookups/branches")
def api_branches(company_code: Optional[str] = Query(None), db: Session = Depends(get_db)):
    return get_branches_lookup(db, company_code)


@router.get("/lookups/departments")
def api_departments(db: Session = Depends(get_db)):
    return get_departments_lookup(db)


@router.get("/lookups/vendors")
def api_vendors(
    search: Optional[str] = Query(None),
    limit: int = Query(80, ge=1, le=200),
    db: Session = Depends(get_db),
):
    return get_vendors_lookup(db, search, limit)


@router.get("/lookups/bookings")
def api_bookings(
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    issue_type: str = Query("1"),
    search: Optional[str] = Query(None),
    limit: int = Query(80, ge=1, le=200),
    db: Session = Depends(get_db),
):
    return get_bookings_lookup(db, company_code, branch_code, issue_type, search, limit)


@router.get("/bookings/{booking_year}/{company_code}/{branch_code}/{booking_order_no}/items")
def api_booking_items(
    booking_year: int,
    company_code: str,
    branch_code: str,
    booking_order_no: int,
    issue_type: str = Query("1"),
    db: Session = Depends(get_db),
):
    return get_booking_pending_items(db, booking_year, company_code, branch_code, booking_order_no, issue_type)


@router.get("/orders")
def api_list_orders(
    company_code: str = Query("ALL"),
    branch_code: str = Query("ALL"),
    department_code: str = Query("ALL"),
    doc_type: str = Query("ALL"),
    status: str = Query("ALL"),
    action_mode: str = Query("ALL"),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=200),
    db: Session = Depends(get_db),
):
    return list_crm250_orders(
        db, company_code, branch_code, department_code, doc_type,
        status, action_mode, from_date, to_date, search, page, limit
    )


@router.get("/orders/{year}/{company_code}/{branch_code}/{doc_code}/{doc_no}")
def api_get_order_detail(
    year: int,
    company_code: str,
    branch_code: str,
    doc_code: str,
    doc_no: int,
    db: Session = Depends(get_db),
):
    return get_crm250_order_detail(db, year, company_code, branch_code, doc_code, doc_no)


@router.post("/orders")
def api_create_order(payload: Crm250OrderPayload, request: Request, db: Session = Depends(get_db)):
    return create_crm250_order(db, payload, user_id=_extract_user_id(request))


@router.put("/orders/{year}/{company_code}/{branch_code}/{doc_code}/{doc_no}")
def api_update_order(
    year: int,
    company_code: str,
    branch_code: str,
    doc_code: str,
    doc_no: int,
    payload: Crm250OrderPayload,
    request: Request,
    db: Session = Depends(get_db),
):
    return update_crm250_order(
        db, year, company_code, branch_code, doc_code, doc_no, payload,
        user_id=_extract_user_id(request),
    )


@router.post("/orders/{year}/{company_code}/{branch_code}/{doc_code}/{doc_no}/cancel")
def api_cancel_order(
    year: int,
    company_code: str,
    branch_code: str,
    doc_code: str,
    doc_no: int,
    request: Request,
    db: Session = Depends(get_db),
):
    return cancel_crm250_order(
        db, year, company_code, branch_code, doc_code, doc_no,
        user_id=_extract_user_id(request),
    )
