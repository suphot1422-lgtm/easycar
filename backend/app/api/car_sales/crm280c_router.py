from typing import Optional
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database import get_db
from app.api.car_sales import crm280c_service as svc

router = APIRouter(prefix="/crm280c", tags=["CRM280C"])


class OtherReceiptPayload(BaseModel):
    company_code: Optional[str] = "99"
    branch_code: Optional[str] = "00"
    doc_year: Optional[int] = None
    receipt_date: str
    pay_category: Optional[str] = "1"  # 1=ทั่วไป, 2=ค่าจอง/อ้างใบสั่งจอง, 3=ลูกค้า/พนักงาน
    order_year: Optional[int] = None
    order_no: Optional[int] = 0
    customer_type: Optional[str] = "2"  # 1=พนักงาน (BIKMAS), 2=ลูกหนี้ (BIKCM1)
    customer_code: Optional[str] = ""
    customer_name: Optional[str] = ""
    payment_type: Optional[str] = "1"  # 1=เงินสด, 2=เช็ค, 3=โอนเงิน, 4=บัตรเครดิต
    amount: float
    clearing_type: Optional[str] = "L"  # L=ในเขต, U=นอกเขต
    bank_code: Optional[str] = ""
    cheque_no: Optional[str] = ""
    cheque_date: Optional[str] = ""
    service_type_desc: Optional[str] = ""
    credit_account_code: Optional[str] = ""
    narration: Optional[str] = ""
    user_id: Optional[str] = "WEBUSER"


@router.get("/lookups")
def get_lookups(company_code: str = Query("99"), db: Session = Depends(get_db)):
    return svc.get_lookups(db, company_code)


@router.get("/lookups/employees")
def lookup_employees(
    company_code: str = Query("99"),
    branch_code: str = Query(""),
    search: str = Query(""),
    limit: int = Query(30, ge=1, le=100),
    db: Session = Depends(get_db),
):
    return {"items": svc.lookup_employees(db, company_code, branch_code, search, limit)}


@router.get("/lookups/customers")
def lookup_customers(
    search: str = Query(""),
    category: str = Query("ALL"),
    limit: int = Query(30, ge=1, le=100),
    db: Session = Depends(get_db),
):
    return {"items": svc.lookup_customers(db, search, category, limit)}


@router.get("/lookups/booking-orders")
def lookup_booking_orders(
    company_code: str = Query("99"),
    branch_code: str = Query(""),
    search: str = Query(""),
    limit: int = Query(30, ge=1, le=100),
    db: Session = Depends(get_db),
):
    return {"items": svc.lookup_booking_orders(db, company_code, branch_code, search, limit)}


@router.get("/next-no")
def get_next_no(
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    receipt_date: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return {"next_doc_no": svc.get_next_doc_no(db, company_code, branch_code, receipt_date)}


@router.get("/receipts")
def list_receipts(
    company_code: Optional[str] = Query(None),
    branch_code: Optional[str] = Query(None),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    payment_type: str = Query("ALL"),
    status: str = Query("ALL"),
    action_filter: str = Query("ALL"),
    search: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=200),
    db: Session = Depends(get_db),
):
    return svc.list_other_receipts(
        db, company_code, branch_code, from_date, to_date,
        payment_type, status, action_filter, search, page, limit
    )


@router.get("/receipts/{doc_no}")
def get_receipt(
    doc_no: int,
    year_2d: Optional[int] = Query(None),
    company_code: Optional[str] = Query(None),
    branch_code: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return svc.get_other_receipt_detail(db, doc_no, year_2d, company_code, branch_code)


@router.post("/receipts")
def create_receipt(req: OtherReceiptPayload, db: Session = Depends(get_db)):
    return svc.create_other_receipt(db, req.model_dump())


@router.put("/receipts/{doc_no}")
def update_receipt(
    doc_no: int,
    req: OtherReceiptPayload,
    doc_year: Optional[int] = Query(None),
    db: Session = Depends(get_db),
):
    payload = req.model_dump()
    if doc_year is not None and not payload.get("doc_year"):
        payload["doc_year"] = doc_year
    return svc.update_other_receipt(db, doc_no, payload)


@router.post("/receipts/{doc_no}/cancel")
def cancel_receipt(
    doc_no: int,
    year_2d: Optional[int] = Query(None),
    company_code: Optional[str] = Query(None),
    branch_code: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return svc.cancel_other_receipt(db, doc_no, year_2d, company_code, branch_code)
