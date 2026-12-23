"""
FastAPI Router for RPM220C — Red Plate Advance Payment.
Exposes /rpm220c/* and legacy aliases /advances.
"""
from typing import List, Optional
from fastapi import APIRouter, Body, Depends, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session
from app.database import get_db
from app.api.red_plates import rpm220c_service as svc

router = APIRouter(tags=["RPM220C Red Plate Advances"])


class AdvanceSelectItem(BaseModel):
    yar: int
    company_code: Optional[str] = None
    branch_code: Optional[str] = None
    dcd: str = "120"
    doc_no: int
    seq: int = 0
    pay_amount: Optional[float] = None


class Rpm220SaveRequest(BaseModel):
    company_code: str = "99"
    branch_code: str = "00"
    department: str = "01"
    doc_date: str
    items: List[AdvanceSelectItem]


class Rpm220CancelRequest(BaseModel):
    reason: Optional[str] = ""


class Rpm220PrintChequeRequest(BaseModel):
    cheque_date: Optional[str] = None
    pay_in_type: Optional[str] = "L"
    bank_code: Optional[str] = None
    cheque_no: Optional[str] = None


@router.get("/rpm220c/advances")
@router.get("/advances")
def list_rpm220c_advances(
    company_code: Optional[str] = Query("ALL"),
    branch_code: Optional[str] = Query("ALL"),
    department: Optional[str] = Query("ALL"),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    status_filter: Optional[str] = Query("ALL"),
    action_filter: Optional[str] = Query("ALL"),
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=2000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    return svc.list_advances(
        db,
        company_code=company_code,
        branch_code=branch_code,
        department=department,
        date_from=date_from or from_date,
        date_to=date_to or to_date,
        status_filter=status_filter,
        action_filter=action_filter,
        search=search,
        limit=limit,
        offset=offset,
    )


@router.get("/rpm220c/next-doc")
def get_rpm220c_next_doc(
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    doc_date: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return svc.get_next_doc(db, company_code, branch_code, doc_date=doc_date)


@router.get("/rpm220c/pending-deposits")
def list_rpm220c_pending_deposits(
    company_code: Optional[str] = Query("ALL"),
    branch_code: Optional[str] = Query("ALL"),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return svc.list_pending_deposits(
        db,
        company_code=company_code,
        branch_code=branch_code,
        search=search,
    )


@router.get("/rpm220c/advances/{yar}/{cmp}/{brn}/{dno}")
def get_rpm220c_advance_detail(
    yar: int,
    cmp: str,
    brn: str,
    dno: int,
    db: Session = Depends(get_db),
):
    return svc.get_advance_detail(db, yar, cmp, brn, dno)


@router.post("/rpm220c/advances")
@router.post("/advances")
def create_rpm220c_advance(
    req: Rpm220SaveRequest,
    db: Session = Depends(get_db),
):
    return svc.create_advance(
        db,
        company_code=req.company_code,
        branch_code=req.branch_code,
        department=req.department,
        doc_date=req.doc_date,
        items=[it.model_dump() for it in req.items],
    )


@router.put("/rpm220c/advances/{yar}/{cmp}/{brn}/{dno}")
def update_rpm220c_advance(
    yar: int,
    cmp: str,
    brn: str,
    dno: int,
    req: Rpm220SaveRequest,
    db: Session = Depends(get_db),
):
    return svc.update_advance(
        db,
        yar=yar,
        cmp_c=cmp,
        brn_c=brn,
        dno=dno,
        company_code=req.company_code,
        branch_code=req.branch_code,
        department=req.department,
        doc_date=req.doc_date,
        items=[it.model_dump() for it in req.items],
    )


@router.post("/rpm220c/advances/{yar}/{cmp}/{brn}/{dno}/cancel")
def cancel_rpm220c_advance(
    yar: int,
    cmp: str,
    brn: str,
    dno: int,
    req: Optional[Rpm220CancelRequest] = Body(default=None),
    db: Session = Depends(get_db),
):
    return svc.cancel_advance(
        db, yar=yar, cmp_c=cmp, brn_c=brn, dno=dno, reason=req.reason if req else ""
    )


@router.get("/rpm220c/advances/{yar}/{cmp}/{brn}/{dno}/print")
def get_rpm220c_advance_print(
    yar: int,
    cmp: str,
    brn: str,
    dno: int,
    db: Session = Depends(get_db),
):
    return svc.build_print_payload(db, yar=yar, cmp_c=cmp, brn_c=brn, dno=dno)


@router.post("/rpm220c/advances/{yar}/{cmp}/{brn}/{dno}/print")
def post_rpm220c_advance_print(
    yar: int,
    cmp: str,
    brn: str,
    dno: int,
    req: Optional[Rpm220PrintChequeRequest] = Body(default=None),
    db: Session = Depends(get_db),
):
    return svc.build_print_payload(
        db,
        yar=yar,
        cmp_c=cmp,
        brn_c=brn,
        dno=dno,
        cheque_date=req.cheque_date if req else None,
        pay_in_type=req.pay_in_type if req else None,
        bank_code=req.bank_code if req else None,
        cheque_no=req.cheque_no if req else None,
    )
