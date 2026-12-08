"""
ICM210C API Router — บันทึก/แก้ไข รับรถเข้าอู่ต่อเติม
Exposes /api/v1/inv/icm210* (and /api/v1/inv/icm210c* aliases)
"""
from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from app.database import get_db
from app.api.inventory.icm210c_service import (
    Icm210SaveRequest,
    cancel_document,
    create_document,
    get_document_detail,
    get_options,
    list_documents,
    lookup_chassis_stock,
    mark_printed,
    preview_next_doc_no,
    update_document,
)

router = APIRouter(prefix="/api/v1/inv", tags=["Inventory ICM210C"])


@router.get("/icm210/options")
@router.get("/icm210c/options")
def api_icm210_options(db: Session = Depends(get_db)):
    return get_options(db)


@router.get("/icm210/next-doc-no")
@router.get("/icm210c/next-doc-no")
def api_icm210_next_doc_no(
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    doc_code: str = Query("221"),
    doc_date: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return preview_next_doc_no(db, company_code, branch_code, doc_code, doc_date)


@router.get("/icm210/lookups/chassis-stock")
@router.get("/icm210c/lookups/chassis-stock")
def api_icm210_chassis_stock(
    company_code: str = Query("99"),
    from_whs: Optional[str] = Query("GD1"),
    q: Optional[str] = Query(None),
    limit: int = Query(150, ge=1, le=500),
    db: Session = Depends(get_db),
):
    return lookup_chassis_stock(db, company_code=company_code, from_whs=from_whs, q=q, limit=limit)


@router.get("/icm210")
@router.get("/icm210c")
def api_icm210_list(
    company_code: Optional[str] = Query(None),
    branch_code: Optional[str] = Query(None),
    doc_code: Optional[str] = Query("ALL"),
    from_whs: Optional[str] = Query(None),
    to_whs: Optional[str] = Query(None),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    status_filter: Optional[str] = Query("ALL"),
    action_filter: Optional[str] = Query("ALL"),
    q: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    keyword = q if q is not None else search
    return list_documents(
        db,
        company_code=company_code,
        branch_code=branch_code,
        doc_code=doc_code,
        from_whs=from_whs,
        to_whs=to_whs,
        date_from=date_from,
        date_to=date_to,
        status_filter=status_filter,
        action_filter=action_filter,
        q=keyword,
        limit=limit,
        offset=offset,
    )


@router.get("/icm210/{doc_code}/{doc_no}")
@router.get("/icm210c/{doc_code}/{doc_no}")
def api_icm210_detail(
    doc_code: str,
    doc_no: int,
    company: str = Query("99"),
    branch: str = Query("00"),
    db: Session = Depends(get_db),
):
    return get_document_detail(db, doc_code, doc_no, company=company, branch=branch)


@router.post("/icm210")
@router.post("/icm210c")
def api_icm210_create(req: Icm210SaveRequest, db: Session = Depends(get_db)):
    return create_document(db, req)


@router.put("/icm210/{doc_code}/{doc_no}")
@router.put("/icm210c/{doc_code}/{doc_no}")
def api_icm210_update(
    doc_code: str,
    doc_no: int,
    req: Icm210SaveRequest,
    db: Session = Depends(get_db),
):
    return update_document(db, doc_code, doc_no, req)


@router.post("/icm210/{doc_code}/{doc_no}/cancel")
@router.delete("/icm210/{doc_code}/{doc_no}")
@router.post("/icm210c/{doc_code}/{doc_no}/cancel")
@router.delete("/icm210c/{doc_code}/{doc_no}")
def api_icm210_cancel(
    doc_code: str,
    doc_no: int,
    company: str = Query("99"),
    branch: str = Query("00"),
    db: Session = Depends(get_db),
):
    return cancel_document(db, doc_code, doc_no, company=company, branch=branch)


@router.post("/icm210/{doc_code}/{doc_no}/reprint")
@router.post("/icm210c/{doc_code}/{doc_no}/reprint")
def api_icm210_reprint(
    doc_code: str,
    doc_no: int,
    company: str = Query("99"),
    branch: str = Query("00"),
    db: Session = Depends(get_db),
):
    return mark_printed(db, doc_code, doc_no, company=company, branch=branch)
