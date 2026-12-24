"""
CRM200C Router: บันทึก/แก้ไข ตัดคูปองน้ำมันจากใบขอซื้อรถยนต์
"""
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.api.car_sales.crm200c_service import (
    CouponCancelRequest,
    CouponCutRequest,
    cancel_coupon_service,
    cut_coupon_service,
    get_crm200_options,
    get_monthly_coupons_service,
    get_order_coupon_detail_service,
    get_pending_cut_service,
    list_coupons_service,
    list_pending_orders_service,
)

router = APIRouter(prefix="/crm200c", tags=["CRM200C"])


@router.get("/options")
def get_options(db: Session = Depends(get_db)):
    return get_crm200_options(db)


@router.get("/pending-cut")
def get_pending_cut(
    company_code: Optional[str] = Query("99"),
    branch_code: Optional[str] = Query(""),
    department_code: Optional[str] = Query(""),
    search: Optional[str] = Query(None),
    include_all_cp: bool = Query(False),
    db: Session = Depends(get_db),
):
    return get_pending_cut_service(
        db=db,
        company_code=company_code,
        branch_code=branch_code,
        department_code=department_code,
        search=search,
        include_all_cp=include_all_cp,
    )


@router.get("/monthly")
def get_monthly_coupons(
    company_code: Optional[str] = Query("99"),
    branch_code: Optional[str] = Query(""),
    department_code: Optional[str] = Query(""),
    month_mmyy: Optional[str] = Query(""),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    try:
        return get_monthly_coupons_service(
            db=db,
            company_code=company_code,
            branch_code=branch_code,
            department_code=department_code,
            month_mmyy=month_mmyy,
            search=search,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/list")
def list_coupons(
    company_code: Optional[str] = Query("99"),
    branch_code: Optional[str] = Query("ALL"),
    department_code: Optional[str] = Query("ALL"),
    doc_status: Optional[str] = Query("ALL"),
    action_mode: Optional[str] = Query("ALL"),
    search: Optional[str] = Query(None),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=500),
    db: Session = Depends(get_db),
):
    return list_coupons_service(
        db=db,
        company_code=company_code,
        branch_code=branch_code,
        department_code=department_code,
        doc_status=doc_status,
        action_mode=action_mode,
        search=search,
        from_date=from_date,
        to_date=to_date,
        page=page,
        limit=limit,
    )


@router.get("/pending-orders")
def list_pending_orders(
    company_code: Optional[str] = Query("99"),
    branch_code: Optional[str] = Query("ALL"),
    search: Optional[str] = Query(None),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    return list_pending_orders_service(
        db=db,
        company_code=company_code,
        branch_code=branch_code,
        search=search,
        limit=limit,
    )


@router.get("/detail/{order_no}")
def get_order_detail(
    order_no: int,
    company_code: Optional[str] = Query("99"),
    branch_code: Optional[str] = Query("ALL"),
    db: Session = Depends(get_db),
):
    res = get_order_coupon_detail_service(
        db=db,
        order_no=order_no,
        company_code=company_code,
        branch_code=branch_code,
    )
    if not res.get("found"):
        raise HTTPException(
            status_code=404,
            detail=f"ไม่พบข้อมูลคูปองของใบขอซื้อเลขที่ {order_no}",
        )
    return res


@router.post("/cut")
def cut_coupon(req: CouponCutRequest, db: Session = Depends(get_db)):
    try:
        return cut_coupon_service(db=db, req=req)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/cancel")
def cancel_coupon(req: CouponCancelRequest, db: Session = Depends(get_db)):
    try:
        return cancel_coupon_service(db=db, req=req)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
