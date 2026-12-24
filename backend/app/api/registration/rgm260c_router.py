"""
FastAPI Router for RGM260C / RGM261 (บันทึก/แก้ไข เงินรับแทนทะเบียน)
"""
from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from app.database import get_db
from .reg_common import next_biknb1_doc_no
from .rgm260c_service import (
    Rgm260SaveRequest,
    cancel_rgm260_receipt,
    get_open_receivables,
    get_rgm260_options,
    get_rgm260_receipt_detail,
    list_rgm260_receipts,
    preview_rgm260_gl,
    save_rgm260_receipt,
    search_gl_accounts,
)

router = APIRouter(prefix="/rgm260c", tags=["RGM260C Registration Receipt"])


@router.get("/options")
def rgm260c_options(db: Session = Depends(get_db)):
    return get_rgm260_options(db)


@router.get("/receipts")
def rgm260c_list_receipts(
    company_code: str = Query("88"),
    branch_code: str = Query("ALL"),
    department: str = Query("ALL"),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    payment_method: str = Query("ALL"),
    status: str = Query("ALL"),
    action_filter: str = Query("ALL"),
    search: Optional[str] = Query(None),
    limit: int = Query(250, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    return list_rgm260_receipts(
        db,
        company_code=company_code,
        branch_code=branch_code,
        department=department,
        from_date=from_date,
        to_date=to_date,
        payment_method=payment_method,
        status=status,
        action_filter=action_filter,
        search=search,
        limit=limit,
        offset=offset,
    )


@router.get("/open-receivables")
def rgm260c_open_receivables(
    company_code: str = Query("88"),
    branch_code: str = Query("00"),
    customer_code: str = Query(""),
    seq: str = Query("ALL"),
    db: Session = Depends(get_db),
):
    return get_open_receivables(
        db,
        company_code=company_code,
        branch_code=branch_code,
        customer_code=customer_code,
        seq=seq,
    )


@router.get("/preview-no")
def rgm260c_preview_no(
    yy: int = Query(...),
    company_code: str = Query("88"),
    branch_code: str = Query("00"),
    month: int = Query(..., ge=1, le=12),
    db: Session = Depends(get_db),
):
    nxt = next_biknb1_doc_no(db, yy, company_code, branch_code, "421", month, commit_increment=False)
    return {"next_doc_no": nxt, "doc_no_fmt": f"{nxt:06d}"}


@router.get("/gl-accounts")
def rgm260c_gl_accounts(
    company_code: str = Query("88"),
    q: str = Query(""),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    return search_gl_accounts(db, company_code=company_code, q=q, limit=limit)


@router.post("/preview-gl")
def rgm260c_preview_gl(req: Rgm260SaveRequest, db: Session = Depends(get_db)):
    return preview_rgm260_gl(db, req)


@router.get("/receipts/{yar}/{cmp}/{brn}/{dno}")
def rgm260c_receipt_detail(
    yar: int, cmp: str, brn: str, dno: int, db: Session = Depends(get_db)
):
    return get_rgm260_receipt_detail(db, yar, cmp, brn, dno)


@router.post("/receipts")
def rgm260c_save_receipt(req: Rgm260SaveRequest, db: Session = Depends(get_db)):
    return save_rgm260_receipt(db, req)


@router.post("/receipts/{yar}/{cmp}/{brn}/{dno}/cancel")
def rgm260c_cancel_receipt(
    yar: int, cmp: str, brn: str, dno: int, db: Session = Depends(get_db)
):
    return cancel_rgm260_receipt(db, yar, cmp, brn, dno)
