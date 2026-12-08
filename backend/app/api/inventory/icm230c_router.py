"""
ICM230C API Router — บันทึก/แก้ไข รับรถจากอู่ต่อเติม (Receive Return from Workshop)
Note: Coordinator will wire this router into app.main and remove legacy routes from inv.py.
"""
from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from app.database import get_db
from app.api.inventory.icm230c_service import (
    ICM230SaveRequest,
    cancel_document,
    create_document,
    get_document_detail,
    get_next_doc_no,
    get_options,
    list_documents,
    lookup_workshop_vehicles,
    reprint_document,
    update_document,
)

router = APIRouter(prefix="/api/v1/inv", tags=["Inventory ICM230C"])


@router.get("/icm230/options")
def icm230_options(db: Session = Depends(get_db)):
    return get_options(db)


@router.get("/icm230/next-doc-no")
def icm230_next_doc_no(
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    doc_code: str = Query("221"),
    doc_date: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return get_next_doc_no(db, company_code=company_code, branch_code=branch_code, doc_code=doc_code, doc_date=doc_date)


@router.get("/icm230/lookups/workshop-vehicles")
def icm230_workshop_vehicles(
    company_code: str = Query("99"),
    from_whs: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(120, ge=1, le=500),
    db: Session = Depends(get_db),
):
    return lookup_workshop_vehicles(db, company_code=company_code, from_whs=from_whs, search=search, limit=limit)


@router.get("/icm230")
def icm230_list(
    company: Optional[str] = Query("99"),
    branch: Optional[str] = Query("ALL"),
    doc_code: Optional[str] = Query("221"),
    from_whs: Optional[str] = Query("ALL"),
    to_whs: Optional[str] = Query("ALL"),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    status: Optional[str] = Query("ALL"),
    action_mode: Optional[str] = Query("ALL"),
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    return list_documents(
        db,
        company=company,
        branch=branch,
        doc_code=doc_code,
        from_whs=from_whs,
        to_whs=to_whs,
        date_from=date_from,
        date_to=date_to,
        status=status,
        action_mode=action_mode,
        search=search,
        limit=limit,
        offset=offset,
    )


@router.get("/icm230/{doc_code}/{doc_no}")
def icm230_detail(
    doc_code: str,
    doc_no: int,
    company: str = Query("99"),
    branch: str = Query("00"),
    db: Session = Depends(get_db),
):
    return get_document_detail(db, doc_code=doc_code, doc_no=doc_no, company=company, branch=branch)


@router.post("/icm230")
def icm230_create(req: ICM230SaveRequest, db: Session = Depends(get_db)):
    return create_document(db, req)


@router.put("/icm230/{doc_code}/{doc_no}")
def icm230_update(
    doc_code: str,
    doc_no: int,
    req: ICM230SaveRequest,
    db: Session = Depends(get_db),
):
    return update_document(db, doc_code=doc_code, doc_no=doc_no, req=req)


@router.post("/icm230/{doc_code}/{doc_no}/cancel")
def icm230_cancel(
    doc_code: str,
    doc_no: int,
    company: str = Query("99"),
    branch: str = Query("00"),
    db: Session = Depends(get_db),
):
    return cancel_document(db, doc_code=doc_code, doc_no=doc_no, company=company, branch=branch)


@router.post("/icm230/{doc_code}/{doc_no}/reprint")
def icm230_reprint(
    doc_code: str,
    doc_no: int,
    company: str = Query("99"),
    branch: str = Query("00"),
    db: Session = Depends(get_db),
):
    return reprint_document(db, doc_code=doc_code, doc_no=doc_no, company=company, branch=branch)
