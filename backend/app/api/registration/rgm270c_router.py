"""
Router for RGM270C — Cheque Clearing by Due Date.
"""
from typing import List, Optional
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session
from app.database import get_db
from app.api.registration import rgm270c_service as svc

router = APIRouter()


class ChequeClearItemPayload(BaseModel):
    yar: int
    company_code: str
    branch_code: str
    doc_code: str
    doc_no_num: Optional[int] = None
    doc_no: Optional[str] = None
    seq_no: int = 1


class ChequeBatchClearRequest(BaseModel):
    clear_date: str
    items: List[ChequeClearItemPayload]


@router.get("/rgm270c/cleared")
@router.get("/cheques")
def get_rgm270c_cleared(
    company_code: Optional[str] = Query("ALL"),
    branch_code: Optional[str] = Query("ALL"),
    bank_code: Optional[str] = Query("ALL"),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return svc.list_cleared_cheques(
        db,
        company_code=company_code,
        branch_code=branch_code,
        bank_code=bank_code,
        date_from=date_from or from_date,
        date_to=date_to or to_date,
        search=search,
    )


@router.get("/rgm270c/pending")
def get_rgm270c_pending(
    company_code: Optional[str] = Query("ALL"),
    branch_code: Optional[str] = Query("ALL"),
    bank_code: Optional[str] = Query("ALL"),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return svc.list_pending_cheques(
        db,
        company_code=company_code,
        branch_code=branch_code,
        bank_code=bank_code,
        search=search,
    )


@router.get("/rgm270c/cleared/{yar}/{cmp_code}/{brn_code}/{dcd}/{dno}")
def get_rgm270c_cleared_detail(
    yar: int,
    cmp_code: str,
    brn_code: str,
    dcd: str,
    dno: int,
    seq_no: int = Query(1, ge=1),
    db: Session = Depends(get_db),
):
    return svc.get_cleared_cheque_detail(db, yar, cmp_code, brn_code, dcd, dno, seq_no=seq_no)


@router.post("/rgm270c/clear")
def post_rgm270c_clear(
    req: ChequeBatchClearRequest,
    db: Session = Depends(get_db),
):
    return svc.clear_cheques_batch(
        db,
        clear_date=req.clear_date,
        selected_items=[it.model_dump() for it in req.items],
    )
