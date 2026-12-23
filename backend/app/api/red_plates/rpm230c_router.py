"""
FastAPI Router for RPM230C — Red Plate Advance Return / Clearance.
Exposes /rpm230c/* (both /returns and /refunds paths) and legacy aliases /refunds, /pending-advances.
"""
from typing import List, Optional
from fastapi import APIRouter, Body, Depends, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session
from app.database import get_db
from app.api.red_plates import rpm230c_service as svc

router = APIRouter(tags=["RPM230C Red Plate Advance Returns"])


class ReturnSelectItem(BaseModel):
    yar: int
    company_code: Optional[str] = None
    branch_code: Optional[str] = None
    dcd: str = "423"
    doc_no: int
    seq: int = 1
    province_code: Optional[str] = None


class Rpm230SaveRequest(BaseModel):
    company_code: str = "99"
    branch_code: str = "00"
    department: str = "01"
    doc_date: str
    year_mode: str = "ge19"
    items: List[ReturnSelectItem]


class Rpm230CancelRequest(BaseModel):
    reason: Optional[str] = ""


@router.get("/rpm230c/returns")
@router.get("/rpm230c/refunds")
@router.get("/refunds")
def list_rpm230c_returns(
    company_code: Optional[str] = Query("ALL"),
    branch_code: Optional[str] = Query("ALL"),
    department: Optional[str] = Query("ALL"),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    year_mode: Optional[str] = Query("ALL"),
    status_filter: Optional[str] = Query("ALL"),
    action_filter: Optional[str] = Query("ALL"),
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=2000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    return svc.list_returns(
        db,
        company_code=company_code,
        branch_code=branch_code,
        department=department,
        date_from=date_from or from_date,
        date_to=date_to or to_date,
        year_mode=year_mode,
        status_filter=status_filter,
        action_filter=action_filter,
        search=search,
        limit=limit,
        offset=offset,
    )


@router.get("/rpm230c/next-doc")
def get_rpm230c_next_doc(
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    doc_date: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return svc.get_next_doc(db, company_code, branch_code, doc_date=doc_date)


@router.get("/rpm230c/pending-advances")
@router.get("/pending-advances")
def list_rpm230c_pending_advances(
    company_code: Optional[str] = Query("ALL"),
    branch_code: Optional[str] = Query("ALL"),
    year_mode: Optional[str] = Query("ge19"),
    adv_year: Optional[int] = Query(None),
    adv_no: Optional[int] = Query(None),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return svc.list_pending_advances(
        db,
        company_code=company_code,
        branch_code=branch_code,
        year_mode=year_mode,
        adv_year=adv_year,
        adv_no=adv_no,
        search=search,
    )


@router.get("/rpm230c/returns/{yar}/{cmp}/{brn}/{dno}")
@router.get("/rpm230c/refunds/{yar}/{cmp}/{brn}/{dno}")
def get_rpm230c_return_detail(
    yar: int, cmp: str, brn: str, dno: int, db: Session = Depends(get_db),
):
    return svc.get_return_detail(db, yar, cmp, brn, dno)


@router.post("/rpm230c/returns")
@router.post("/rpm230c/refunds")
@router.post("/refunds")
def create_rpm230c_return(
    req: Rpm230SaveRequest, db: Session = Depends(get_db),
):
    return svc.create_return(
        db,
        company_code=req.company_code,
        branch_code=req.branch_code,
        department=req.department,
        doc_date=req.doc_date,
        year_mode=req.year_mode,
        items=[it.model_dump() for it in req.items],
    )


@router.put("/rpm230c/returns/{yar}/{cmp}/{brn}/{dno}")
@router.put("/rpm230c/refunds/{yar}/{cmp}/{brn}/{dno}")
def update_rpm230c_return(
    yar: int, cmp: str, brn: str, dno: int,
    req: Rpm230SaveRequest, db: Session = Depends(get_db),
):
    return svc.update_return(
        db,
        yar=yar, cmp_c=cmp, brn_c=brn, dno=dno,
        company_code=req.company_code,
        branch_code=req.branch_code,
        department=req.department,
        doc_date=req.doc_date,
        year_mode=req.year_mode,
        items=[it.model_dump() for it in req.items],
    )


@router.post("/rpm230c/returns/{yar}/{cmp}/{brn}/{dno}/cancel")
@router.post("/rpm230c/refunds/{yar}/{cmp}/{brn}/{dno}/cancel")
def cancel_rpm230c_return(
    yar: int, cmp: str, brn: str, dno: int,
    req: Optional[Rpm230CancelRequest] = Body(default=None),
    db: Session = Depends(get_db),
):
    return svc.cancel_return(
        db, yar=yar, cmp_c=cmp, brn_c=brn, dno=dno, reason=req.reason if req else "",
    )


@router.get("/rpm230c/returns/{yar}/{cmp}/{brn}/{dno}/print")
@router.get("/rpm230c/refunds/{yar}/{cmp}/{brn}/{dno}/print")
def print_rpm230c_return(
    yar: int, cmp: str, brn: str, dno: int, db: Session = Depends(get_db),
):
    return svc.build_print_payload(db, yar=yar, cmp_c=cmp, brn_c=brn, dno=dno)
