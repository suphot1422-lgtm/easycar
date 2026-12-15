"""
GLM310C FastAPI Router (Internal Asset Transfer Voucher 607)
"""
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session
from app.database import get_db
from app.api.assets.assets_common import parse_date_to_as400
from app.api.assets.asset_voucher_common import search_active_assets_for_voucher
from app.api.assets.glm310_service import (
    list_glm310_vouchers,
    get_glm310_voucher_detail,
    preview_glm310_voucher,
    create_glm310_voucher,
    update_glm310_voucher,
    cancel_glm310_voucher,
)

router = APIRouter()


class Glm310LineInput(BaseModel):
    from_barcode: str
    to_branch: str
    to_dept: str


class Glm310VoucherRequest(BaseModel):
    company_code: str = "99"
    branch_code: str = "00"
    period: str
    doc_date: str
    description: Optional[str] = ""
    lines: List[Glm310LineInput]
    gl_lines: Optional[List[Dict[str, Any]]] = None
    edit_doc_no: Optional[int] = None


@router.get("/glm310/vouchers")
def get_glm310_vouchers(
    company_code: str = "99",
    branch_code: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    search: Optional[str] = None,
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=200),
    db: Session = Depends(get_db),
):
    return list_glm310_vouchers(db, company_code, branch_code, date_from, date_to, search, page, limit)


@router.get("/glm310/assets")
def get_glm310_assets(
    company_code: str = "99",
    branch_code: str = "00",
    doc_date: str = "",
    search: Optional[str] = None,
    limit: int = Query(5000, ge=1, le=10000),
    db: Session = Depends(get_db),
):
    return search_active_assets_for_voucher(db, company_code, branch_code, parse_date_to_as400(doc_date), search, limit)


@router.get("/glm310/vouchers/{doc_no}")
def get_glm310_voucher(
    doc_no: int,
    company_code: str = "99",
    branch_code: str = "00",
    db: Session = Depends(get_db),
):
    return get_glm310_voucher_detail(db, company_code, branch_code, doc_no)


@router.post("/glm310/preview")
def post_glm310_preview(req: Glm310VoucherRequest, db: Session = Depends(get_db)):
    return preview_glm310_voucher(db, req)


@router.post("/glm310/vouchers")
def post_glm310_voucher(req: Glm310VoucherRequest, db: Session = Depends(get_db)):
    return create_glm310_voucher(db, req)


@router.put("/glm310/vouchers/{doc_no}")
def put_glm310_voucher(doc_no: int, req: Glm310VoucherRequest, db: Session = Depends(get_db)):
    return update_glm310_voucher(db, doc_no, req)


@router.post("/glm310/vouchers/{doc_no}/cancel")
def post_glm310_cancel(
    doc_no: int,
    company_code: str = "99",
    branch_code: str = "00",
    db: Session = Depends(get_db),
):
    return cancel_glm310_voucher(db, company_code, branch_code, doc_no)
