"""
Car Sales Reports Router (CRR200C–CRR330C — 12 Reports).
"""
from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.api.car_sales.crr_report_common import get_car_report_options
from app.api.car_sales.crr_batch_a_service import (
    list_crr210_daily_orders,
    list_crr220_daily_receipts,
    list_crr240_daily_approvals,
    list_crr250_outstanding_orders,
    list_crr260_order_statement,
    list_crr310_service_invoices,
)
from app.api.car_sales.crr_batch_b_service import (
    list_crr200_campaign_outstanding,
    list_crr270_commission,
    list_crr280_advance_before,
    list_crr281_advance_after,
    list_crr290_cross_check,
    list_crr330_coupon_payment,
)

router = APIRouter(tags=["Car Sales Reports CRR200C-CRR330C"])


@router.get("/crr-reports/options")
def api_crr_report_options(db: Session = Depends(get_db)):
    return get_car_report_options(db)


@router.get("/crr210c")
def api_crr210c(
    company_code: Optional[str] = Query("99"),
    branch_code: Optional[str] = Query(None),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    product_from: Optional[str] = Query(None),
    product_to: Optional[str] = Query(None),
    chassis_from: Optional[str] = Query(None),
    chassis_to: Optional[str] = Query(None),
    freebie_from: Optional[str] = Query(None),
    freebie_to: Optional[str] = Query(None),
    option: str = Query("1"),
    select: str = Query("1"),
    search: Optional[str] = Query(None),
    limit: int = Query(2000, ge=1, le=5000),
    db: Session = Depends(get_db),
):
    return list_crr210_daily_orders(
        db, company_code=company_code, branch_code=branch_code,
        date_from=date_from, date_to=date_to, product_from=product_from, product_to=product_to,
        chassis_from=chassis_from, chassis_to=chassis_to,
        freebie_from=freebie_from, freebie_to=freebie_to, option=option, select=select,
        search=search, limit=limit,
    )


@router.get("/crr220c")
def api_crr220c(
    company_code: Optional[str] = Query("99"),
    branch_code: Optional[str] = Query(None),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    cust_from: Optional[str] = Query(None),
    cust_to: Optional[str] = Query(None),
    select: str = Query("1"),
    receive_type: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(2000, ge=1, le=5000),
    db: Session = Depends(get_db),
):
    return list_crr220_daily_receipts(
        db, company_code=company_code, branch_code=branch_code,
        date_from=date_from, date_to=date_to, cust_from=cust_from, cust_to=cust_to,
        select=select, receive_type=receive_type, search=search, limit=limit,
    )


@router.get("/crr240c")
def api_crr240c(
    company_code: Optional[str] = Query("99"),
    branch_code: Optional[str] = Query(None),
    department_code: Optional[str] = Query(None),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    product_from: Optional[str] = Query(None),
    product_to: Optional[str] = Query(None),
    chassis_from: Optional[str] = Query(None),
    chassis_to: Optional[str] = Query(None),
    freebie_from: Optional[str] = Query(None),
    freebie_to: Optional[str] = Query(None),
    select: str = Query("1"),
    search: Optional[str] = Query(None),
    limit: int = Query(2000, ge=1, le=5000),
    db: Session = Depends(get_db),
):
    return list_crr240_daily_approvals(
        db, company_code=company_code, branch_code=branch_code, department_code=department_code,
        date_from=date_from, date_to=date_to, product_from=product_from, product_to=product_to,
        chassis_from=chassis_from, chassis_to=chassis_to,
        freebie_from=freebie_from, freebie_to=freebie_to, select=select, search=search, limit=limit,
    )


@router.get("/crr310c")
def api_crr310c(
    company_code: Optional[str] = Query("99"),
    branch_code: Optional[str] = Query(None),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(2000, ge=1, le=5000),
    db: Session = Depends(get_db),
):
    return list_crr310_service_invoices(
        db, company_code=company_code, branch_code=branch_code,
        date_from=date_from, date_to=date_to, search=search, limit=limit,
    )


@router.get("/crr250c")
def api_crr250c(
    company_code: Optional[str] = Query("99"),
    branch_code: Optional[str] = Query(None),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    cust_from: Optional[str] = Query(None),
    cust_to: Optional[str] = Query(None),
    select: str = Query("1"),
    search: Optional[str] = Query(None),
    limit: int = Query(2000, ge=1, le=5000),
    db: Session = Depends(get_db),
):
    return list_crr250_outstanding_orders(
        db, company_code=company_code, branch_code=branch_code,
        date_from=date_from, date_to=date_to, cust_from=cust_from, cust_to=cust_to,
        select=select, search=search, limit=limit,
    )


@router.get("/crr260c")
def api_crr260c(
    company_code: Optional[str] = Query("99"),
    branch_code: Optional[str] = Query(None),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    cust_from: Optional[str] = Query(None),
    cust_to: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(2000, ge=1, le=5000),
    db: Session = Depends(get_db),
):
    return list_crr260_order_statement(
        db, company_code=company_code, branch_code=branch_code,
        date_from=date_from, date_to=date_to, cust_from=cust_from, cust_to=cust_to,
        search=search, limit=limit,
    )


@router.get("/crr270c")
def api_crr270c(
    company_code: Optional[str] = Query("99"),
    branch_code: Optional[str] = Query(None),
    department_code: Optional[str] = Query(None),
    salesman_from: Optional[str] = Query(None),
    salesman_to: Optional[str] = Query(None),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    option: str = Query("1"),
    select: str = Query("1"),
    search: Optional[str] = Query(None),
    limit: int = Query(2000, ge=1, le=5000),
    db: Session = Depends(get_db),
):
    return list_crr270_commission(
        db, company_code=company_code, branch_code=branch_code, department_code=department_code,
        salesman_from=salesman_from, salesman_to=salesman_to,
        date_from=date_from, date_to=date_to, option=option, select=select, search=search, limit=limit,
    )


@router.get("/crr280c")
def api_crr280c(
    company_code: Optional[str] = Query("99"),
    branch_code: Optional[str] = Query(None),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    as_of_date: Optional[str] = Query(None),
    receive_type: Optional[str] = Query(None),
    show_remark: bool = Query(False),
    search: Optional[str] = Query(None),
    limit: int = Query(2000, ge=1, le=5000),
    db: Session = Depends(get_db),
):
    return list_crr280_advance_before(
        db, company_code=company_code, branch_code=branch_code,
        date_from=date_from, date_to=date_to, as_of_date=as_of_date,
        receive_type=receive_type, show_remark=show_remark, search=search, limit=limit,
    )


@router.get("/crr281c")
def api_crr281c(
    company_code: Optional[str] = Query("99"),
    branch_code: Optional[str] = Query(None),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    receive_type: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(2000, ge=1, le=5000),
    db: Session = Depends(get_db),
):
    return list_crr281_advance_after(
        db, company_code=company_code, branch_code=branch_code,
        date_from=date_from, date_to=date_to, receive_type=receive_type,
        search=search, limit=limit,
    )


@router.get("/crr290c")
def api_crr290c(
    company_code: Optional[str] = Query("99"),
    branch_code: Optional[str] = Query(None),
    year_code: Optional[str] = Query(None),
    order_from: Optional[str] = Query(None),
    order_to: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(200, ge=1, le=1000),
    db: Session = Depends(get_db),
):
    return list_crr290_cross_check(
        db, company_code=company_code, branch_code=branch_code,
        year_code=year_code, order_from=order_from, order_to=order_to,
        search=search, limit=limit,
    )


@router.get("/crr200c")
def api_crr200c(
    company_code: Optional[str] = Query("99"),
    branch_code: Optional[str] = Query(None),
    as_of_date: Optional[str] = Query(None),
    select: str = Query("1"),
    search: Optional[str] = Query(None),
    limit: int = Query(2000, ge=1, le=5000),
    db: Session = Depends(get_db),
):
    return list_crr200_campaign_outstanding(
        db, company_code=company_code, branch_code=branch_code,
        as_of_date=as_of_date, select=select, search=search, limit=limit,
    )


@router.get("/crr330c")
def api_crr330c(
    company_code: Optional[str] = Query("99"),
    branch_code: Optional[str] = Query(None),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    engine_no: Optional[str] = Query(None),
    select: str = Query("1"),
    search: Optional[str] = Query(None),
    limit: int = Query(2000, ge=1, le=5000),
    db: Session = Depends(get_db),
):
    return list_crr330_coupon_payment(
        db, company_code=company_code, branch_code=branch_code,
        date_from=date_from, date_to=date_to, engine_no=engine_no,
        select=select, search=search, limit=limit,
    )
