"""
GLM190C FastAPI Router
Endpoints for Asset Master & Balance Forward Accumulated Depreciation Entry (GLM190).
"""
from typing import Optional
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session
from app.database import get_db
from app.api.assets.glm190_service import (
    get_glm190_lookups,
    list_glm190_records,
    get_glm190_detail,
    preview_glm190_entry,
    save_glm190_entry,
)

router = APIRouter()


class GLM190EntryRequest(BaseModel):
    company_code: str = "99"
    branch_code: str = "00"
    doc_no: Optional[str] = ""
    doc_date: str = ""
    status: str = "A"
    branch: str = "00"
    dept_code: str = "03"
    account_code: str = "2500000"
    group_code: str = "25"
    type_code: str = "RYAD"
    serial_no: int = 0
    serial_name: Optional[str] = ""
    dep_type: str = "101"
    vendor_no: Optional[str] = ""
    start_date: str = ""
    years: int = 5
    end_date: Optional[str] = ""
    cost: float = 0.0
    salvage_value: float = 1.0
    acc_dep: float = 0.0
    acc_dep_date: Optional[str] = ""
    desc1: Optional[str] = ""
    desc2: Optional[str] = ""
    is_edit: bool = False
    orig_branch_code: Optional[str] = None
    orig_group_code: Optional[str] = None
    orig_type_code: Optional[str] = None
    orig_serial_no: Optional[int] = None


@router.get("/lookups")
def glm190_lookups(
    company_code: str = "99",
    branch_code: Optional[str] = None,
    db: Session = Depends(get_db),
):
    return get_glm190_lookups(db, company_code=company_code, branch_code=branch_code)


@router.get("/glm190/records")
def glm190_records(
    company_code: str = "99",
    branch_code: Optional[str] = None,
    group_code: Optional[str] = None,
    search: Optional[str] = None,
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=200),
    db: Session = Depends(get_db),
):
    return list_glm190_records(
        db,
        company_code=company_code,
        branch_code=branch_code,
        group_code=group_code,
        search=search,
        page=page,
        limit=limit,
    )


@router.get("/glm190/detail")
def glm190_detail(
    company_code: str = "99",
    branch_code: str = "00",
    group_code: str = "",
    type_code: str = "",
    serial_no: int = 0,
    doc_no: Optional[str] = None,
    db: Session = Depends(get_db),
):
    return get_glm190_detail(
        db,
        company_code=company_code,
        branch_code=branch_code,
        group_code=group_code,
        type_code=type_code,
        serial_no=serial_no,
        doc_no=doc_no,
    )


@router.post("/glm190/preview")
def glm190_preview(req: GLM190EntryRequest, db: Session = Depends(get_db)):
    return preview_glm190_entry(db, req)


@router.post("/glm190/save")
def glm190_save(req: GLM190EntryRequest, db: Session = Depends(get_db)):
    return save_glm190_entry(db, req)
