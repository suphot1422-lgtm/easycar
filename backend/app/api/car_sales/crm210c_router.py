"""
CRM210C Router — บันทึก/แก้ไข ใบขอซื้อรถยนต์ (Car Booking Order)
Mounted under /api/v1/car and /api/car -> /api/car/crm210c/...
"""
from typing import Optional

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy.orm import Session

from app.database import get_db
from app.api.car_sales.crm210c_service import (
    Crm210OrderPayload,
    cancel_crm210_order,
    create_crm210_order,
    get_crm210_order_detail,
    list_crm210_expense_types,
    list_crm210_orders,
    list_crm210_warehouses,
    peek_next_order_no,
    update_crm210_order,
)

router = APIRouter(prefix="/crm210c", tags=["CRM210C"])


def _extract_user_id(request: Request) -> str:
    raw = (
        getattr(request.state, "user_id", None)
        or request.headers.get("x-user-id")
        or request.headers.get("x-auth-user")
        or ""
    ).strip()
    return (raw or "WEBSYS")[:10]


@router.get("/lookups/expense-types")
def api_list_expense_types(
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return list_crm210_expense_types(db=db, search=search)


@router.get("/lookups/warehouses")
def api_list_warehouses(
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return list_crm210_warehouses(db=db, search=search)


@router.get("/orders")
def api_list_orders(
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    department_code: str = Query("ALL"),
    status: str = Query("ALL"),
    action_mode: str = Query("ALL"),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=200),
    db: Session = Depends(get_db),
):
    return list_crm210_orders(
        db=db,
        company_code=company_code,
        branch_code=branch_code,
        department_code=department_code,
        status=status,
        action_mode=action_mode,
        date_from=date_from,
        date_to=date_to,
        search=search,
        page=page,
        limit=limit,
    )


@router.get("/orders/next-no")
def api_next_order_no(
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    order_date: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return peek_next_order_no(
        db=db,
        company_code=company_code,
        branch_code=branch_code,
        order_date=order_date,
    )


@router.get("/orders/{order_no}")
def api_get_order(
    order_no: int,
    year: Optional[int] = Query(None),
    company_code: Optional[str] = Query(None),
    branch_code: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return get_crm210_order_detail(
        db=db,
        order_no=order_no,
        year=year,
        company_code=company_code,
        branch_code=branch_code,
    )


@router.post("/orders")
def api_create_order(req: Crm210OrderPayload, request: Request, db: Session = Depends(get_db)):
    return create_crm210_order(db=db, req=req, user_id=_extract_user_id(request))


@router.put("/orders/{order_no}")
def api_update_order(
    order_no: int,
    req: Crm210OrderPayload,
    request: Request,
    year: Optional[int] = Query(None),
    company_code: Optional[str] = Query(None),
    branch_code: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return update_crm210_order(
        db=db,
        order_no=order_no,
        req=req,
        year=year,
        company_code=company_code,
        branch_code=branch_code,
        user_id=_extract_user_id(request),
    )


@router.post("/orders/{order_no}/cancel")
def api_cancel_order(
    order_no: int,
    request: Request,
    year: Optional[int] = Query(None),
    company_code: Optional[str] = Query(None),
    branch_code: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return cancel_crm210_order(
        db=db,
        order_no=order_no,
        year=year,
        company_code=company_code,
        branch_code=branch_code,
        user_id=_extract_user_id(request),
    )
