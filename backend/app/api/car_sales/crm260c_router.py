"""
CRM260C Router — บันทึก/แก้ไข อนุมัติติดตั้งอุปกรณ์ตกแต่ง
"""
from typing import List, Optional
from fastapi import APIRouter, Depends, Query, Request
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database import get_db
from app.api.car_sales import crm260c_service as svc

router = APIRouter(prefix="/crm260c", tags=["CRM260C"])


def _extract_user_id(request: Request) -> str:
    raw = (
        getattr(request.state, "user_id", None)
        or request.headers.get("x-user-id")
        or request.headers.get("x-auth-user")
        or ""
    ).strip()
    return (raw or "WEBSYS")[:10]


class ApproveOrderRequest(BaseModel):
    approve_code: str = "Y"
    reject_reason: Optional[str] = None
    note1: Optional[str] = None
    year: Optional[int] = None
    company_code: Optional[str] = None
    branch_code: Optional[str] = None


class CancelApprovalRequest(BaseModel):
    year: Optional[int] = None
    company_code: Optional[str] = None
    branch_code: Optional[str] = None


class BatchApproveItem(BaseModel):
    year: int
    company_code: str
    branch_code: str
    order_no: int


class BatchApproveRequest(BaseModel):
    items: Optional[List[BatchApproveItem]] = None
    order_nos: Optional[List[int]] = None
    approve_code: str = "Y"
    reject_reason: Optional[str] = None


@router.get("/lookups")
def crm260c_lookups(
    company_code: str = Query("99"),
    db: Session = Depends(get_db),
):
    return svc.get_lookups(db, company_code=company_code)


@router.get("/orders")
def crm260c_list_orders(
    company_code: str = Query("99"),
    branch_code: Optional[str] = Query("ALL"),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    status_filter: str = Query("ALL"),
    action_filter: str = Query("ALL"),
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=2000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    return svc.list_orders(
        db=db,
        company_code=company_code,
        branch_code=branch_code,
        from_date=from_date,
        to_date=to_date,
        status_filter=status_filter,
        action_filter=action_filter,
        search=search,
        limit=limit,
        offset=offset,
    )


@router.get("/orders/{order_no}")
def crm260c_order_detail(
    order_no: int,
    year: Optional[int] = Query(None),
    company_code: Optional[str] = Query(None),
    branch_code: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return svc.get_order_detail(
        db=db,
        order_no=order_no,
        year=year,
        company_code=company_code,
        branch_code=branch_code,
    )


@router.post("/orders/{order_no}/approve")
def crm260c_approve_order(
    order_no: int,
    req: ApproveOrderRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    return svc.approve_order(
        db=db,
        order_no=order_no,
        approve_code=req.approve_code,
        reject_reason=req.reject_reason,
        note1=req.note1,
        year=req.year,
        company_code=req.company_code,
        branch_code=req.branch_code,
        user_id=_extract_user_id(request),
    )


@router.post("/orders/{order_no}/cancel-approval")
def crm260c_cancel_approval(
    order_no: int,
    req: CancelApprovalRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    return svc.cancel_approval(
        db=db,
        order_no=order_no,
        year=req.year,
        company_code=req.company_code,
        branch_code=req.branch_code,
        user_id=_extract_user_id(request),
    )


@router.post("/orders/{order_no}/reset-print")
def crm260c_reset_print(
    order_no: int,
    req: CancelApprovalRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    return svc.reset_print_flag(
        db=db,
        order_no=order_no,
        year=req.year,
        company_code=req.company_code,
        branch_code=req.branch_code,
        user_id=_extract_user_id(request),
    )


@router.post("/orders/batch-approve")
def crm260c_batch_approve(
    req: BatchApproveRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    return svc.batch_approve_orders(
        db=db,
        items=[it.model_dump() for it in req.items] if req.items else None,
        order_nos=req.order_nos,
        approve_code=req.approve_code,
        reject_reason=req.reject_reason,
        user_id=_extract_user_id(request),
    )
