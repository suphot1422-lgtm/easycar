"""
CRM290C Router — บันทึกการปล่อยอนุมัติขายรถยนต์ ที่ไม่ผ่านเงื่อนไข
Prefix: /crm290c (mounted under /api/car -> /api/car/crm290c/...)
"""
from typing import List, Optional
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session
from app.database import get_db
from app.api.car_sales import crm290c_service as svc

router = APIRouter(prefix="/crm290c", tags=["CRM290C"])


class OrderKeyPayload(BaseModel):
    order_no: int
    order_year: Optional[int] = None
    company_code: Optional[str] = None
    branch_code: Optional[str] = None


class ApprovePayload(BaseModel):
    approved: str = "Y"
    reject_code: str = ""
    approve_date: Optional[str] = None
    note1: str = ""
    note2: str = ""
    note3: str = ""
    approved_by: str = "Admin"
    order_year: Optional[int] = None
    company_code: Optional[str] = None
    branch_code: Optional[str] = None


class ReleasePayload(BaseModel):
    release_date: Optional[str] = None
    note1: str = ""
    note2: str = ""
    note3: str = ""
    released_by: str = "Admin"
    order_year: Optional[int] = None
    company_code: Optional[str] = None
    branch_code: Optional[str] = None


class BatchApprovePayload(BaseModel):
    order_nos: Optional[List[int]] = None
    items: Optional[List[OrderKeyPayload]] = None
    approved: str = "Y"
    reject_code: str = ""
    approve_date: Optional[str] = None
    note1: str = ""
    note2: str = ""
    note3: str = ""
    approved_by: str = "Admin"


class BatchReleasePayload(BaseModel):
    order_nos: Optional[List[int]] = None
    items: Optional[List[OrderKeyPayload]] = None
    release_date: Optional[str] = None
    note1: str = ""
    note2: str = ""
    note3: str = ""
    released_by: str = "Admin"


@router.get("/master-options")
def get_master_options(db: Session = Depends(get_db)):
    return svc.get_master_options(db)


@router.get("/orders")
def list_orders(
    search: Optional[str] = Query(None),
    doc_status: str = Query("ALL"),
    action_mode: str = Query("ALL"),
    approval_status: str = Query("ALL"),
    company_code: str = Query("99"),
    branch_code: str = Query("ALL"),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    limit: int = Query(500, ge=1, le=1000),
    db: Session = Depends(get_db),
):
    return svc.list_orders(
        db=db,
        search=search,
        doc_status=doc_status,
        action_mode=action_mode,
        approval_status=approval_status,
        company_code=company_code,
        branch_code=branch_code,
        date_from=date_from,
        date_to=date_to,
        page=page,
        limit=limit,
    )


@router.get("/orders/{order_no}")
def get_order_detail(
    order_no: int,
    order_year: Optional[int] = Query(None),
    company_code: Optional[str] = Query(None),
    branch_code: Optional[str] = Query(None),
    approval_date: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return svc.get_order_detail(db, order_no, order_year, company_code, branch_code, approval_date)


@router.post("/orders/{order_no}/approve")
def approve_order(order_no: int, payload: ApprovePayload, db: Session = Depends(get_db)):
    return svc.approve_order(
        db=db,
        order_no=order_no,
        approved=payload.approved,
        reject_code=payload.reject_code,
        approve_date=payload.approve_date,
        note1=payload.note1,
        note2=payload.note2,
        note3=payload.note3,
        approved_by=payload.approved_by,
        order_year=payload.order_year,
        company_code=payload.company_code,
        branch_code=payload.branch_code,
    )


@router.post("/orders/{order_no}/release")
def release_order(order_no: int, payload: ReleasePayload, db: Session = Depends(get_db)):
    return svc.release_order(
        db=db,
        order_no=order_no,
        release_date=payload.release_date,
        note1=payload.note1,
        note2=payload.note2,
        note3=payload.note3,
        released_by=payload.released_by,
        order_year=payload.order_year,
        company_code=payload.company_code,
        branch_code=payload.branch_code,
    )


@router.post("/orders/batch-approve")
def batch_approve_orders(payload: BatchApprovePayload, db: Session = Depends(get_db)):
    items = [it.model_dump() for it in payload.items] if payload.items else None
    return svc.batch_approve_orders(
        db=db,
        order_nos=payload.order_nos or [],
        items=items,
        approved=payload.approved,
        reject_code=payload.reject_code,
        approve_date=payload.approve_date,
        note1=payload.note1,
        note2=payload.note2,
        note3=payload.note3,
        approved_by=payload.approved_by,
    )


@router.post("/orders/batch-release")
def batch_release_orders(payload: BatchReleasePayload, db: Session = Depends(get_db)):
    items = [it.model_dump() for it in payload.items] if payload.items else None
    return svc.batch_release_orders(
        db=db,
        order_nos=payload.order_nos or [],
        items=items,
        release_date=payload.release_date,
        note1=payload.note1,
        note2=payload.note2,
        note3=payload.note3,
        released_by=payload.released_by,
    )
