"""
CRM230C Router — บันทึกการอนุมัติขายรถยนต์ (AS/400 CRM230)
Mounted under /api/car -> /api/car/crm230c/...
"""
from typing import Optional
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database import get_db
from app.api.car_sales import crm230c_service as svc

router = APIRouter(prefix="/crm230c", tags=["CRM230C"])


class ValidateRequest(BaseModel):
    app_flag: str = "Y"
    rej_code: str = ""
    approval_date: Optional[str] = None
    order_year: Optional[int] = None
    company_code: Optional[str] = None
    branch_code: Optional[str] = None


class ApproveRequest(BaseModel):
    app_flag: str = "Y"
    rej_code: str = ""
    approval_date: Optional[str] = None
    approved_by: str = "Admin"
    note1: str = ""
    note2: str = ""
    note3: str = ""
    allow_override: bool = False
    order_year: Optional[int] = None
    company_code: Optional[str] = None
    branch_code: Optional[str] = None


class CancelApprovalRequest(BaseModel):
    cancelled_by: str = "Admin"
    note1: str = ""
    note2: str = ""
    note3: str = ""
    order_year: Optional[int] = None
    company_code: Optional[str] = None
    branch_code: Optional[str] = None


@router.get("/lookups")
def api_get_lookups(db: Session = Depends(get_db)):
    return svc.get_lookups(db)


@router.get("/reject-reasons")
def api_get_reject_reasons(db: Session = Depends(get_db)):
    return {"items": svc.get_reject_reasons(db)}


@router.get("/orders")
def api_list_orders(
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    doc_status: str = Query("ALL"),
    action_mode: str = Query("ALL"),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=200),
    db: Session = Depends(get_db),
):
    return svc.list_orders(
        db=db,
        company_code=company_code,
        branch_code=branch_code,
        doc_status=doc_status,
        action_mode=action_mode,
        date_from=date_from,
        date_to=date_to,
        search=search,
        page=page,
        limit=limit,
    )


@router.get("/orders/{order_no}")
def api_get_order_detail(
    order_no: int,
    order_year: Optional[int] = Query(None),
    company_code: Optional[str] = Query(None),
    branch_code: Optional[str] = Query(None),
    approval_date: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return svc.get_order_detail(db, order_no, order_year, company_code, branch_code, approval_date)


@router.post("/orders/{order_no}/validate")
def api_validate_order(order_no: int, req: ValidateRequest, db: Session = Depends(get_db)):
    dt = svc.parse_date_to_as400(req.approval_date) if req.approval_date else svc.get_today_yymmdd()
    return svc.validate_chk04(db, order_no, req.app_flag, req.rej_code, dt, req.order_year, req.company_code, req.branch_code)


@router.post("/orders/{order_no}/approve")
def api_approve_order(order_no: int, req: ApproveRequest, db: Session = Depends(get_db)):
    return svc.approve_order(
        db=db,
        order_no=order_no,
        app_flag=req.app_flag,
        rej_code=req.rej_code,
        approval_date=req.approval_date,
        approved_by=req.approved_by,
        note1=req.note1,
        note2=req.note2,
        note3=req.note3,
        allow_override=req.allow_override,
        order_year=req.order_year,
        company_code=req.company_code,
        branch_code=req.branch_code,
    )


@router.post("/orders/{order_no}/cancel-approval")
def api_cancel_approval(order_no: int, req: Optional[CancelApprovalRequest] = None, db: Session = Depends(get_db)):
    body = req or CancelApprovalRequest()
    return svc.cancel_approval(
        db=db,
        order_no=order_no,
        cancelled_by=body.cancelled_by,
        note1=body.note1,
        note2=body.note2,
        note3=body.note3,
        order_year=body.order_year,
        company_code=body.company_code,
        branch_code=body.branch_code,
    )


@router.post("/orders/{order_no}/mark-printed")
def api_mark_printed(
    order_no: int,
    order_year: Optional[int] = Query(None),
    company_code: Optional[str] = Query(None),
    branch_code: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return svc.mark_printed(db, order_no, order_year, company_code, branch_code)
