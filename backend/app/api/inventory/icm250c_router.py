"""
ICM250C Router — ขั้นตอนการโอนออกสินค้า ระหว่างสาขา
Routes under /api/v1/inv/icm250/*
"""
from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from app.database import get_db
from app.api.inventory.icm250c_service import (
    ICM250CancelRequest,
    ICM250CreateUpdateRequest,
    cancel_icm250_document,
    create_icm250_document,
    get_icm250_document_detail,
    get_icm250_options,
    get_icm250_stock_vehicles,
    list_icm250_documents,
    preview_next_doc_no,
    reprint_icm250_document,
    update_icm250_document,
)

router = APIRouter(prefix="/api/v1/inv", tags=["Inventory ICM250C"])


@router.get("/icm250/options")
def api_icm250_options(
    company_code: str = Query("99"),
    db: Session = Depends(get_db),
):
    return get_icm250_options(db, company_code=company_code)


@router.get("/icm250/next-doc-no")
def api_icm250_next_doc_no(
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    doc_code: str = Query("221"),
    doc_date: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return preview_next_doc_no(
        db,
        company_code=company_code,
        branch_code=branch_code,
        doc_code=doc_code,
        doc_date=doc_date,
    )


@router.get("/icm250/lookups/stock-vehicles")
def api_icm250_stock_vehicles(
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    dest_branch: str = Query(""),
    from_whs: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(120, ge=1, le=500),
    db: Session = Depends(get_db),
):
    return get_icm250_stock_vehicles(
        db,
        company_code=company_code,
        branch_code=branch_code,
        dest_branch=dest_branch,
        from_whs=from_whs,
        search=search,
        limit=limit,
    )


@router.get("/icm250")
def api_list_icm250(
    company_code: Optional[str] = Query("ALL"),
    branch_code: Optional[str] = Query("ALL"),
    doc_code: Optional[str] = Query("221"),
    from_whs: Optional[str] = Query("ALL"),
    dest_branch: Optional[str] = Query("ALL"),
    to_whs: Optional[str] = Query(None),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    status: Optional[str] = Query("ALL"),
    action_mode: Optional[str] = Query("ALL"),
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    return list_icm250_documents(
        db,
        company_code=company_code,
        branch_code=branch_code,
        doc_code=doc_code,
        from_whs=from_whs,
        dest_branch=dest_branch,
        to_whs=to_whs,
        date_from=date_from,
        date_to=date_to,
        status=status,
        action_mode=action_mode,
        search=search,
        limit=limit,
        offset=offset,
    )


@router.get("/icm250/{doc_code}/{doc_no}")
def api_get_icm250_detail(
    doc_code: str,
    doc_no: int,
    company_code: Optional[str] = Query(None),
    branch_code: Optional[str] = Query(None),
    company: str = Query("99"),
    branch: str = Query("00"),
    db: Session = Depends(get_db),
):
    cmp = company_code if company_code is not None else company
    brn = branch_code if branch_code is not None else branch
    return get_icm250_document_detail(
        db, doc_code=doc_code, doc_no=doc_no, company_code=cmp, branch_code=brn
    )


@router.post("/icm250")
def api_create_icm250(
    req: ICM250CreateUpdateRequest,
    db: Session = Depends(get_db),
):
    return create_icm250_document(db, req)


@router.put("/icm250/{doc_code}/{doc_no}")
def api_update_icm250(
    doc_code: str,
    doc_no: int,
    req: ICM250CreateUpdateRequest,
    db: Session = Depends(get_db),
):
    return update_icm250_document(db, doc_code=doc_code, doc_no=doc_no, req=req)


@router.delete("/icm250/{doc_code}/{doc_no}")
@router.post("/icm250/{doc_code}/{doc_no}/cancel")
def api_cancel_icm250(
    doc_code: str,
    doc_no: int,
    company_code: Optional[str] = Query(None),
    branch_code: Optional[str] = Query(None),
    company: str = Query("99"),
    branch: str = Query("00"),
    body: Optional[ICM250CancelRequest] = None,
    db: Session = Depends(get_db),
):
    cmp = company_code or (body.company_code if body and body.company_code else None) or company
    brn = branch_code or (body.branch_code if body and body.branch_code else None) or branch
    return cancel_icm250_document(
        db, doc_code=doc_code, doc_no=doc_no, company_code=cmp, branch_code=brn
    )


@router.post("/icm250/{doc_code}/{doc_no}/reprint")
def api_reprint_icm250(
    doc_code: str,
    doc_no: int,
    company_code: Optional[str] = Query(None),
    branch_code: Optional[str] = Query(None),
    company: str = Query("99"),
    branch: str = Query("00"),
    db: Session = Depends(get_db),
):
    cmp = company_code if company_code is not None else company
    brn = branch_code if branch_code is not None else branch
    return reprint_icm250_document(
        db, doc_code=doc_code, doc_no=doc_no, company_code=cmp, branch_code=brn
    )
