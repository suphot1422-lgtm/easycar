"""
ICM270C Router — ขั้นตอนรับรถจากขนส่ง ลงโกดังบริษัท
Exposes /api/v1/inv/icm270 endpoints backed by iszdta BIKIM1/BIKIM2/BIKIT2/BIKNB1/BIKOM3/BIKOT3/GSKGT1/GSKGMM.
"""
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database import get_db
from app.api.icm270c_service import (
    cancel_icm270c_document,
    create_icm270c_document,
    get_icm270c_detail,
    get_icm270c_options,
    list_gd1_pending_vehicles,
    list_icm270c_documents,
    preview_next_doc_no,
    reprint_icm270c_document,
    update_icm270c_document,
)

router = APIRouter(prefix="/api/v1/inv", tags=["Inventory ICM270C"])


class ICM270VehicleLineIn(BaseModel):
    item_code: str
    color_code: Optional[str] = ""
    chassis_no: str


class ICM270CreateIn(BaseModel):
    company_code: str = "99"
    branch_code: str = "00"
    gl_period: Optional[str] = ""
    doc_date: str
    to_warehouse: Optional[str] = ""
    ref_doc_no: Optional[str] = ""
    ref_doc_date: Optional[str] = ""
    equipment_1: Optional[str] = "สมุดรับประกันและเครื่องมือ"
    equipment_2: Optional[str] = "ครบชุด"
    description: str
    user_id: Optional[str] = "SYSTEM"
    items: List[ICM270VehicleLineIn] = []


class ICM270UpdateIn(BaseModel):
    ref_doc_no: Optional[str] = ""
    ref_doc_date: Optional[str] = ""
    equipment_1: Optional[str] = "สมุดรับประกันและเครื่องมือ"
    equipment_2: Optional[str] = "ครบชุด"
    description: str


@router.get("/icm270/lookups/options")
def api_icm270_options(db: Session = Depends(get_db)):
    return get_icm270c_options(db)


@router.get("/icm270/pending-gd1")
def api_icm270_pending_gd1(
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return list_gd1_pending_vehicles(db, company_code=company_code, branch_code=branch_code, search=search)


@router.get("/icm270/next-doc-no")
def api_icm270_next_doc_no(
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    gl_period: Optional[str] = Query(None),
    doc_date: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return preview_next_doc_no(db, company_code=company_code, branch_code=branch_code, gl_period=gl_period, doc_date=doc_date)


@router.get("/icm270")
def api_icm270_list(
    company_code: Optional[str] = Query("99"),
    branch_code: Optional[str] = Query("ALL"),
    to_warehouse: Optional[str] = Query("ALL"),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    status: Optional[str] = Query("ALL"),
    action_filter: Optional[str] = Query("ALL"),
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=2000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    return list_icm270c_documents(
        db,
        company_code=company_code,
        branch_code=branch_code,
        to_warehouse=to_warehouse,
        date_from=date_from,
        date_to=date_to,
        status=status,
        action_filter=action_filter,
        search=search,
        limit=limit,
        offset=offset,
    )


@router.get("/icm270/{doc_code}/{doc_no}")
def api_icm270_detail(
    doc_code: str,
    doc_no: int,
    company_code: Optional[str] = Query("99"),
    branch_code: Optional[str] = Query("00"),
    db: Session = Depends(get_db),
):
    return get_icm270c_detail(db, doc_code=doc_code, doc_no=doc_no, company_code=company_code, branch_code=branch_code)


@router.post("/icm270")
def api_icm270_create(req: ICM270CreateIn, db: Session = Depends(get_db)):
    return create_icm270c_document(db, req.model_dump(), user_id=req.user_id or "SYSTEM")


@router.put("/icm270/{doc_code}/{doc_no}")
def api_icm270_update(
    doc_code: str,
    doc_no: int,
    req: ICM270UpdateIn,
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    db: Session = Depends(get_db),
):
    return update_icm270c_document(db, doc_code=doc_code, doc_no=doc_no, payload=req.model_dump(), company_code=company_code, branch_code=branch_code)


@router.post("/icm270/{doc_code}/{doc_no}/cancel")
def api_icm270_cancel(
    doc_code: str,
    doc_no: int,
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    db: Session = Depends(get_db),
):
    return cancel_icm270c_document(db, doc_code=doc_code, doc_no=doc_no, company_code=company_code, branch_code=branch_code)


@router.post("/icm270/{doc_code}/{doc_no}/reprint")
def api_icm270_reprint(
    doc_code: str,
    doc_no: int,
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    db: Session = Depends(get_db),
):
    return reprint_icm270c_document(db, doc_code=doc_code, doc_no=doc_no, company_code=company_code, branch_code=branch_code)
