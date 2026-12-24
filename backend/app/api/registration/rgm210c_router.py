"""
FastAPI Router for RGM210C (บันทึก/แก้ไข เบิกเงินทดรองจ่าย) & RGM280C (ยกเลิก เบิกเงินทดรองจ่าย)
"""
from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from app.database import get_db
from .reg_common import next_biknb1_doc_no
from .rgm210c_service import (
    Rgm210ChequeRequest,
    Rgm210SaveRequest,
    cancel_rgm280_voucher,
    get_rgm210_eligible_vehicles,
    get_rgm210_options,
    get_rgm210_voucher_detail,
    list_rgm210_vouchers,
    save_rgm210_cheque,
    save_rgm210_voucher,
)

router = APIRouter(tags=["RGM210C / RGM280C Advance Payment"])


@router.get("/rgm210c/options")
@router.get("/rgm280c/options")
def rgm210c_options(db: Session = Depends(get_db)):
    return get_rgm210_options(db)


@router.get("/rgm210c/vouchers")
@router.get("/rgm280c/vouchers")
def rgm210c_list_vouchers(
    company_code: str = Query("ALL"),
    branch_code: str = Query("ALL"),
    reg_type: str = Query("ALL"),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    status: str = Query("ALL"),
    action_mode: str = Query("ALL"),
    cancellable_only: bool = Query(False),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return list_rgm210_vouchers(
        db,
        company_code=company_code,
        branch_code=branch_code,
        reg_type=reg_type,
        from_date=from_date,
        to_date=to_date,
        status=status,
        action_mode=action_mode,
        cancellable_only=cancellable_only,
        search=search,
    )


@router.get("/rgm210c/eligible")
def rgm210c_eligible_vehicles(
    branch_code: str = Query("00"),
    reg_type: str = Query("1"),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return get_rgm210_eligible_vehicles(
        db, branch_code=branch_code, reg_type=reg_type, search=search
    )


@router.get("/rgm210c/preview-no")
def rgm210c_preview_no(
    yy: int = Query(...),
    company_code: str = Query("88"),
    branch_code: str = Query("00"),
    month: int = Query(..., ge=1, le=12),
    db: Session = Depends(get_db),
):
    nxt = next_biknb1_doc_no(db, yy, company_code, branch_code, "423", month, commit_increment=False)
    return {"next_doc_no": nxt, "doc_no_fmt": f"{nxt:06d}"}


@router.get("/rgm210c/vouchers/{yar}/{cmp}/{brn}/{dno}")
@router.get("/rgm280c/vouchers/{yar}/{cmp}/{brn}/{dno}")
def rgm210c_voucher_detail(
    yar: int, cmp: str, brn: str, dno: int, db: Session = Depends(get_db)
):
    return get_rgm210_voucher_detail(db, yar, cmp, brn, dno)


@router.post("/rgm210c/vouchers")
def rgm210c_save_voucher(req: Rgm210SaveRequest, db: Session = Depends(get_db)):
    return save_rgm210_voucher(db, req)


@router.post("/rgm210c/vouchers/{yar}/{cmp}/{brn}/{dno}/cheque")
def rgm210c_save_cheque(
    yar: int, cmp: str, brn: str, dno: int, req: Rgm210ChequeRequest, db: Session = Depends(get_db)
):
    return save_rgm210_cheque(db, yar, cmp, brn, dno, req)


@router.post("/rgm280c/vouchers/{yar}/{cmp}/{brn}/{dno}/cancel")
def rgm280c_cancel_voucher(
    yar: int, cmp: str, brn: str, dno: int, db: Session = Depends(get_db)
):
    return cancel_rgm280_voucher(db, yar, cmp, brn, dno)
