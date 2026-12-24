from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, Query, Request
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database import get_db
from app.api.car_sales.crm220c_service import (
    cancel_deposit,
    check_duplicate_transfer_ref,
    create_deposit,
    edit_172_bank_cheque,
    get_deposit_detail,
    get_init_lookups,
    get_order_campaigns,
    list_deposits,
    peek_next_biknb1_421,
    search_customers,
    search_receivables,
    update_deposit,
)
from app.api.car_sales.crm220c_tax_service import search_gl_accounts

router = APIRouter(prefix="/crm220c", tags=["CRM220C"])


def _extract_user_id(request: Request) -> str:
    raw = (
        getattr(request.state, "user_id", None)
        or request.headers.get("x-user-id")
        or request.headers.get("x-auth-user")
        or ""
    ).strip()
    return (raw or "WEBSYS")[:10]


class DepositLinePayload(BaseModel):
    seq: Optional[int] = 1
    dept_code: Optional[str] = "01"
    receipt_type: Optional[str] = "01"
    is_coupon: Optional[bool] = False
    amount: float
    ref_year: Optional[int] = 0
    ref_doc_code: Optional[str] = ""
    ref_doc_no: Optional[int] = 0
    ref_seq: Optional[int] = 0


class DepositGlPayload(BaseModel):
    seq: Optional[int] = 1
    prefix: Optional[str] = "0000"
    account_code: str
    debit_amount: Optional[float] = 0.0
    credit_amount: Optional[float] = 0.0
    cheque_no: Optional[str] = ""
    status: Optional[str] = "A"
    narration: Optional[str] = ""


class SalesTaxPayload(BaseModel):
    enabled: bool = False
    tax_invoice_no: Optional[str] = ""
    tax_date: Optional[str] = ""
    tax_base_amount: float = 0.0
    vat_rate: float = 7.0
    vat_amount: float = 0.0
    total_amount: float = 0.0
    vat_flag: str = "Y"
    description: Optional[str] = ""


class WhtPayload(BaseModel):
    enabled: bool = False
    wht_doc_no: Optional[str] = ""
    wht_date: Optional[str] = ""
    income_type: Optional[str] = "06"
    wht_rate: float = 0.0
    wht_base_amount: float = 0.0
    wht_amount: float = 0.0
    payer_name: Optional[str] = ""


class DepositSaveRequest(BaseModel):
    company_code: str = "99"
    branch_code: str = "00"
    department_code: Optional[str] = "01"
    period: Optional[str] = ""
    doc_year: Optional[int] = None
    doc_date: str
    customer_type: Optional[str] = "1"
    customer_code: str
    customer_name: Optional[str] = ""
    voucher_type: str = "1"
    payment_type: str = "1"
    cheque_in_type: Optional[str] = "L"
    bank_code: Optional[str] = ""
    cheque_no: Optional[str] = ""
    due_date: Optional[str] = ""
    book_ref_no: Optional[str] = ""
    ref_no: Optional[str] = ""
    amount: float
    narration: Optional[str] = ""
    items: List[DepositLinePayload] = []
    gl_entries: Optional[List[DepositGlPayload]] = None
    sales_tax: Optional[SalesTaxPayload] = None
    wht: Optional[WhtPayload] = None


class Edit172Payload(BaseModel):
    bank_code: str
    cheque_no: str
    company_code: Optional[str] = None
    branch_code: Optional[str] = None
    doc_year: Optional[int] = None


@router.get("/lookups/init")
def api_get_init_lookups(db: Session = Depends(get_db)):
    return get_init_lookups(db)


@router.get("/next-no")
def api_get_next_no(
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    doc_date: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return peek_next_biknb1_421(db, company_code=company_code, branch_code=branch_code, doc_date=doc_date)


@router.get("/check-transfer-ref")
def api_check_transfer_ref(
    company_code: str = Query("99"),
    bank_code: str = Query(""),
    ref_no: str = Query(""),
    exclude_doc_no: Optional[int] = Query(None),
    exclude_year: Optional[int] = Query(None),
    exclude_branch: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return check_duplicate_transfer_ref(
        db,
        company_code=company_code,
        bank_code=bank_code,
        ref_no=ref_no,
        exclude_doc_no=exclude_doc_no,
        exclude_year=exclude_year,
        exclude_branch=exclude_branch,
    )


@router.get("/lookups/order-campaigns")
def api_get_order_campaigns(
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    ref_year: int = Query(...),
    order_no: int = Query(...),
    db: Session = Depends(get_db),
):
    return {
        "items": get_order_campaigns(
            db, company_code=company_code, branch_code=branch_code, ref_year=ref_year, order_no=order_no
        )
    }


@router.get("/lookups/customers")
def api_search_customers(
    search: Optional[str] = Query(None),
    customer_type: str = Query("ALL"),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    return {"items": search_customers(db, search=search, customer_type=customer_type, limit=limit)}


@router.get("/lookups/receivables")
def api_search_receivables(
    customer_code: str = Query(...),
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return {"items": search_receivables(db, customer_code=customer_code, company_code=company_code, branch_code=branch_code, search=search)}


@router.get("/lookups/accounts")
def api_search_gl_accounts(
    company_code: str = Query("99"),
    search: Optional[str] = Query(None),
    limit: int = Query(80, ge=1, le=200),
    db: Session = Depends(get_db),
):
    return {"items": search_gl_accounts(db, company_code=company_code, search=search, limit=limit)}


@router.get("/deposits")
def api_list_deposits(
    company_code: str = Query("99"),
    branch_code: str = Query("ALL"),
    department_code: str = Query("ALL"),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    status: str = Query("ALL"),
    action_mode: str = Query("ALL"),
    payment_type: str = Query("ALL"),
    receipt_type: str = Query("ALL"),
    search: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=200),
    db: Session = Depends(get_db),
):
    return list_deposits(
        db,
        company_code=company_code,
        branch_code=branch_code,
        department_code=department_code,
        from_date=from_date,
        to_date=to_date,
        status=status,
        action_mode=action_mode,
        payment_type=payment_type,
        receipt_type=receipt_type,
        search=search,
        page=page,
        limit=limit,
    )


@router.get("/deposits/{doc_no}")
def api_get_deposit_detail(
    doc_no: int,
    company_code: Optional[str] = Query(None),
    branch_code: Optional[str] = Query(None),
    doc_year: Optional[int] = Query(None),
    db: Session = Depends(get_db),
):
    return get_deposit_detail(db, doc_no=doc_no, company_code=company_code, branch_code=branch_code, doc_year=doc_year)


@router.post("/deposits")
def api_create_deposit(req: DepositSaveRequest, request: Request, db: Session = Depends(get_db)):
    return create_deposit(db, req.model_dump(), user_id=_extract_user_id(request))


@router.put("/deposits/{doc_no}")
def api_update_deposit(doc_no: int, req: DepositSaveRequest, request: Request, db: Session = Depends(get_db)):
    return update_deposit(db, doc_no=doc_no, payload=req.model_dump(), user_id=_extract_user_id(request))


@router.post("/deposits/{doc_no}/edit-172")
def api_edit_172(doc_no: int, req: Edit172Payload, db: Session = Depends(get_db)):
    return edit_172_bank_cheque(
        db,
        doc_no=doc_no,
        bank_code=req.bank_code,
        cheque_no=req.cheque_no,
        company_code=req.company_code,
        branch_code=req.branch_code,
        doc_year=req.doc_year,
    )


@router.post("/deposits/{doc_no}/cancel")
def api_cancel_deposit(
    doc_no: int,
    request: Request,
    company_code: Optional[str] = Query(None),
    branch_code: Optional[str] = Query(None),
    doc_year: Optional[int] = Query(None),
    db: Session = Depends(get_db),
):
    return cancel_deposit(
        db,
        doc_no=doc_no,
        company_code=company_code,
        branch_code=branch_code,
        doc_year=doc_year,
        user_id=_extract_user_id(request),
    )
