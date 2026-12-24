"""
Router for RGM220C — Actual Registration Payment & Clearance.
"""
from typing import List, Optional
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session
from app.database import get_db
from app.api.registration import rgm220c_service as svc

router = APIRouter()


class ClearanceLinePayload(BaseModel):
    source_yar: Optional[int] = None
    source_dcd: str = "102"
    source_ord: int = 0
    source_seq: int = 2
    source_date_num: int = 0
    customer_code: str = ""
    chassis_no: str = ""
    engine_no: str = ""
    province_code: str = "01"
    plate_category: str = ""
    plate_number: str = ""
    receipt_book: Optional[str] = None
    receipt_no: Optional[str] = None
    receipt_date: Optional[str] = None
    reg_amt: float = 0.0
    other_amt: float = 0.0
    co_amt: float = 0.0
    std_reg_amt: float = 0.0
    std_other_amt: float = 0.0


class ChequeInfoPayload(BaseModel):
    place_code: Optional[str] = "1"
    cheque_date: Optional[str] = None
    bank_code: Optional[str] = ""
    cheque_no: Optional[str] = ""
    pay_in_type: Optional[str] = "L"


class ClearanceVoucherSaveRequest(BaseModel):
    mode: str = "create"
    edit_yar: Optional[int] = None
    edit_doc_no: Optional[int] = None
    company_code: str = "88"
    branch_code: str = "00"
    department_code: str = "01"
    reg_type: str = "2"
    place_code: str = "1"
    doc_date: str
    items: List[ClearanceLinePayload]
    cheque: Optional[ChequeInfoPayload] = None


@router.get("/rgm220c/vouchers")
def get_rgm220c_vouchers(
    company_code: Optional[str] = Query("ALL"),
    branch_code: Optional[str] = Query("ALL"),
    reg_type: Optional[str] = Query("ALL"),
    place_code: Optional[str] = Query("ALL"),
    status: Optional[str] = Query("ALL"),
    action_mode: Optional[str] = Query("ALL"),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return svc.list_clearance_vouchers(
        db,
        company_code=company_code,
        branch_code=branch_code,
        reg_type=reg_type,
        place_code=place_code,
        status=status,
        action_mode=action_mode,
        date_from=date_from,
        date_to=date_to,
        search=search,
    )


@router.get("/rgm220c/vouchers/{yar}/{cmp_code}/{brn_code}/{dno}")
def get_rgm220c_voucher_detail(
    yar: int,
    cmp_code: str,
    brn_code: str,
    dno: int,
    db: Session = Depends(get_db),
):
    return svc.get_clearance_voucher_detail(db, yar, cmp_code, brn_code, dno)


@router.get("/rgm220c/pending")
def get_rgm220c_pending(
    branch_code: str = Query("00"),
    reg_type: str = Query("2"),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return svc.list_pending_vehicles(db, branch_code=branch_code, reg_type=reg_type, search=search)


@router.get("/rgm220c/preview-no")
def get_rgm220c_preview_no(
    company_code: str = Query("88"),
    branch_code: str = Query("00"),
    doc_date: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return svc.preview_clearance_doc_no(db, company_code=company_code, branch_code=branch_code, doc_date=doc_date)


@router.post("/rgm220c/vouchers")
def post_rgm220c_voucher(
    req: ClearanceVoucherSaveRequest,
    db: Session = Depends(get_db),
):
    return svc.save_clearance_voucher(db, req.model_dump())


@router.post("/rgm220c/vouchers/{yar}/{cmp_code}/{brn_code}/{dno}/cheque")
def post_rgm220c_cheque(
    yar: int,
    cmp_code: str,
    brn_code: str,
    dno: int,
    req: ChequeInfoPayload,
    db: Session = Depends(get_db),
):
    return svc.save_clearance_cheque(db, yar, cmp_code, brn_code, dno, req.model_dump())


@router.post("/rgm220c/vouchers/{yar}/{cmp_code}/{brn_code}/{dno}/cancel")
def post_rgm220c_cancel(
    yar: int,
    cmp_code: str,
    brn_code: str,
    dno: int,
    db: Session = Depends(get_db),
):
    return svc.cancel_clearance_voucher(db, yar, cmp_code, brn_code, dno)
