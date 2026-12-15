"""
GLM330C FastAPI Router (Fixed Asset Sale Voucher 604)
"""
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session
from app.database import get_db
from app.api.assets.assets_common import parse_date_to_as400
from app.api.assets.asset_voucher_common import (
    search_active_assets_for_voucher,
    search_customers_for_voucher,
)
from app.api.assets.glm330_service import (
    list_glm330_vouchers,
    get_glm330_voucher_detail,
    preview_glm330_voucher,
    create_glm330_voucher,
    update_glm330_voucher,
    cancel_glm330_voucher,
)

router = APIRouter()


class Glm330LineInput(BaseModel):
    barcode: str
    sale_price: float = 0.0


class Glm330VoucherRequest(BaseModel):
    company_code: str = "99"
    branch_code: str = "00"
    period: str
    doc_date: str
    customer_code: str
    description: str = ""
    description1: str = ""
    description2: str = ""
    lines: List[Glm330LineInput]
    gl_lines: Optional[List[Dict[str, Any]]] = None
    edit_doc_no: Optional[int] = None


@router.get("/glm330/vouchers")
def api_list_glm330_vouchers(
    company_code: str = "99",
    branch_code: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    search: Optional[str] = None,
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=50),
    db: Session = Depends(get_db),
):
    return list_glm330_vouchers(db, company_code, branch_code, date_from, date_to, search, page, limit)


@router.get("/glm330/assets")
def api_glm330_active_assets(
    company_code: str = "99",
    branch_code: str = "00",
    doc_date: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = Query(5000, ge=1, le=10000),
    db: Session = Depends(get_db),
):
    dt = parse_date_to_as400(doc_date) if doc_date else parse_date_to_as400("31/12/26")
    return search_active_assets_for_voucher(db, company_code, branch_code, dt, search, limit)


@router.get("/glm330/customers")
def api_glm330_customers(
    search: Optional[str] = None,
    limit: int = Query(5000, ge=1, le=10000),
    db: Session = Depends(get_db),
):
    return {"items": search_customers_for_voucher(db, search, limit)}


@router.get("/glm330/vouchers/{doc_no}")
def api_get_glm330_voucher(
    doc_no: int,
    company_code: str = "99",
    branch_code: str = "00",
    db: Session = Depends(get_db),
):
    return get_glm330_voucher_detail(db, company_code, branch_code, doc_no)


@router.post("/glm330/preview")
def api_preview_glm330(req: Glm330VoucherRequest, db: Session = Depends(get_db)):
    return preview_glm330_voucher(db, req)


@router.post("/glm330/vouchers")
def api_create_glm330(req: Glm330VoucherRequest, db: Session = Depends(get_db)):
    return create_glm330_voucher(db, req)


@router.put("/glm330/vouchers/{doc_no}")
def api_update_glm330(doc_no: int, req: Glm330VoucherRequest, db: Session = Depends(get_db)):
    return update_glm330_voucher(db, doc_no, req)


@router.post("/glm330/vouchers/{doc_no}/cancel")
def api_cancel_glm330(
    doc_no: int,
    company_code: str = "99",
    branch_code: str = "00",
    db: Session = Depends(get_db),
):
    return cancel_glm330_voucher(db, company_code, branch_code, doc_no)
