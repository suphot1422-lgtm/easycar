"""
FastAPI Router for RPM240C — Red Plate Cheque Clearing by Due Date.
Exposes /rpm240c/* and legacy aliases /cheques, /cheques/clear, /cheques/cancel-clear.
"""
from typing import List, Optional
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session
from app.database import get_db
from app.api.red_plates import rpm240c_service as svc

router = APIRouter(tags=["RPM240C Red Plate Cheque Clearing"])


class Rpm240ChequeItem(BaseModel):
    yar: int
    company_code: str
    branch_code: str
    doc_code: str = "175"
    doc_no_num: Optional[int] = None
    doc_no: Optional[str] = None
    seq_no: int = 1
    cheque_date_num: Optional[int] = None
    bank_code: Optional[str] = None
    cheque_no: Optional[str] = None
    nty_code: Optional[str] = None
    customer_code: Optional[str] = None
    gl_doc_no_num: Optional[int] = None
    gl_doc_date_ymd: Optional[int] = None
    gl_yar: Optional[int] = None
    gl_prd: Optional[int] = None


class Rpm240ClearRequest(BaseModel):
    clear_date: str
    items: List[Rpm240ChequeItem]


class Rpm240CancelClearRequest(BaseModel):
    items: List[Rpm240ChequeItem]


@router.get("/rpm240c/pending")
@router.get("/cheques")
def list_rpm240c_pending(
    company_code: Optional[str] = Query("ALL"),
    branch_code: Optional[str] = Query("ALL"),
    bank_code: Optional[str] = Query("ALL"),
    status_filter: Optional[str] = Query(None),
    cheque_date: Optional[str] = Query(None),
    month_year: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    if status_filter and status_filter.upper() == "CLEARED":
        return svc.list_cleared_cheques(
            db,
            company_code=company_code,
            branch_code=branch_code,
            bank_code=bank_code,
            cheque_date=cheque_date,
            month_year=month_year,
            search=search,
        )
    return svc.list_pending_cheques(
        db,
        company_code=company_code,
        branch_code=branch_code,
        bank_code=bank_code,
        search=search,
    )


@router.get("/rpm240c/cleared")
def list_rpm240c_cleared(
    company_code: Optional[str] = Query("ALL"),
    branch_code: Optional[str] = Query("ALL"),
    bank_code: Optional[str] = Query("ALL"),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    cheque_date: Optional[str] = Query(None),
    month_year: Optional[str] = Query(None),
    status_filter: Optional[str] = Query("ALL"),
    action_filter: Optional[str] = Query("ALL"),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return svc.list_cleared_cheques(
        db,
        company_code=company_code,
        branch_code=branch_code,
        bank_code=bank_code,
        date_from=date_from,
        date_to=date_to,
        cheque_date=cheque_date,
        month_year=month_year,
        status_filter=status_filter,
        action_filter=action_filter,
        search=search,
    )


@router.get("/rpm240c/cleared/{yar}/{cmp}/{brn}/{dno}")
def get_rpm240c_cleared_detail(
    yar: int,
    cmp: str,
    brn: str,
    dno: int,
    seq: int = Query(1),
    db: Session = Depends(get_db),
):
    return svc.get_cleared_cheque_detail(db, yar=yar, cmp_c=cmp, brn_c=brn, dno=dno, seq=seq)


@router.post("/rpm240c/clear")
@router.post("/cheques/clear")
def clear_rpm240c_cheques(
    req: Rpm240ClearRequest,
    db: Session = Depends(get_db),
):
    return svc.clear_cheques_batch(
        db,
        clear_date=req.clear_date,
        selected_items=[it.model_dump() for it in req.items],
    )


@router.post("/rpm240c/cancel-clear")
@router.post("/cheques/cancel-clear")
def cancel_clear_rpm240c_cheques(
    req: Rpm240CancelClearRequest,
    db: Session = Depends(get_db),
):
    return svc.cancel_clear_cheques_batch(
        db,
        selected_items=[it.model_dump() for it in req.items],
    )
