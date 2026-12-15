"""
GLM320C FastAPI Router (Asset Write-Off / Damage Voucher 605)
"""
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session
from app.database import get_db
from app.api.assets.assets_common import parse_date_to_as400
from app.api.assets.asset_voucher_common import search_active_assets_for_voucher
from app.api.assets.glm320_service import (
    list_glm320_vouchers,
    get_glm320_voucher_detail,
    preview_glm320_voucher,
    create_glm320_voucher,
    update_glm320_voucher,
    cancel_glm320_voucher,
)

router = APIRouter()


class Glm320LineInput(BaseModel):
    barcode: str


class Glm320VoucherRequest(BaseModel):
    company_code: str = "99"
    branch_code: str = "00"
    period: str
    doc_date: str
    description: Optional[str] = ""
    lines: List[Glm320LineInput]
    gl_lines: Optional[List[Dict[str, Any]]] = None
    edit_doc_no: Optional[int] = None


@router.get("/glm320/vouchers")
def get_glm320_vouchers(
    company_code: str = "99",
    branch_code: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    search: Optional[str] = None,
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=200),
    db: Session = Depends(get_db),
):
    return list_glm320_vouchers(db, company_code, branch_code, date_from, date_to, search, page, limit)


@router.get("/glm320/assets")
def get_glm320_assets(
    company_code: str = "99",
    branch_code: str = "00",
    doc_date: str = "",
    search: Optional[str] = None,
    limit: int = Query(5000, ge=1, le=10000),
    db: Session = Depends(get_db),
):
    return search_active_assets_for_voucher(db, company_code, branch_code, parse_date_to_as400(doc_date), search, limit)


@router.get("/glm320/vouchers/{doc_no}")
def get_glm320_voucher(
    doc_no: int,
    company_code: str = "99",
    branch_code: str = "00",
    db: Session = Depends(get_db),
):
    return get_glm320_voucher_detail(db, company_code, branch_code, doc_no)


@router.post("/glm320/preview")
def post_glm320_preview(req: Glm320VoucherRequest, db: Session = Depends(get_db)):
    return preview_glm320_voucher(db, req)


@router.post("/glm320/vouchers")
def post_glm320_voucher(req: Glm320VoucherRequest, db: Session = Depends(get_db)):
    return create_glm320_voucher(db, req)


@router.put("/glm320/vouchers/{doc_no}")
def put_glm320_voucher(doc_no: int, req: Glm320VoucherRequest, db: Session = Depends(get_db)):
    return update_glm320_voucher(db, doc_no, req)


@router.post("/glm320/vouchers/{doc_no}/cancel")
def post_glm320_cancel(
    doc_no: int,
    company_code: str = "99",
    branch_code: str = "00",
    db: Session = Depends(get_db),
):
    return cancel_glm320_voucher(db, company_code, branch_code, doc_no)
