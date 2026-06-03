from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.schemas import (
    SetupDocumentNumberCreate, SetupDocumentNumberUpdate, SetupDocumentNumberResponse,
    SetupDocumentNumberListResponse
)
from app.services import (
    get_all_doc_numbers, get_doc_number, create_doc_number, update_doc_number, delete_doc_number
)

router = APIRouter(prefix="/doc-numbers", tags=["Document Numbers"])


@router.get("/", response_model=SetupDocumentNumberListResponse, summary="รายการการรันเลขที่เอกสารทั้งหมด")
def list_doc_numbers(
    search: str | None = Query(None, description="ค้นหาด้วยรหัสประเภทเอกสาร หรือ Prefix"),
    company: str | None = Query(None, description="กรองด้วยรหัสบริษัท"),
    branch: str | None = Query(None, description="กรองด้วยรหัสสาขา"),
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=500),
    db: Session = Depends(get_db),
):
    total, items = get_all_doc_numbers(
        db, search=search, company=company, branch=branch, page=page, page_size=page_size
    )
    return {"total": total, "page": page, "page_size": page_size, "items": items}


@router.get("/{company}/{branch}/{doc_code}/{year}", response_model=SetupDocumentNumberResponse, summary="ดูรายละเอียดการรันเลขที่เอกสาร")
def get_single_doc_number(
    company: str, branch: str, doc_code: str, year: int, db: Session = Depends(get_db)
):
    obj = get_doc_number(db, company.upper(), branch.upper(), doc_code.upper(), year)
    if not obj:
        raise HTTPException(
            status_code=404, 
            detail=f"Document number configuration not found for {company}/{branch}/{doc_code}/{year}"
        )
    return obj


@router.post("/", response_model=SetupDocumentNumberResponse, status_code=status.HTTP_201_CREATED, summary="เพิ่มการรันเลขที่เอกสารใหม่")
def add_doc_number(data: SetupDocumentNumberCreate, db: Session = Depends(get_db)):
    existing = get_doc_number(
        db, data.company.upper(), data.branch.upper(), data.doc_code.upper(), data.year
    )
    if existing:
        raise HTTPException(
            status_code=409, 
            detail=f"Document number configuration already exists for {data.company}/{data.branch}/{data.doc_code}/{data.year}"
        )
    data.company = data.company.upper()
    data.branch = data.branch.upper()
    data.doc_code = data.doc_code.upper()
    return create_doc_number(db, data)


@router.put("/{company}/{branch}/{doc_code}/{year}", response_model=SetupDocumentNumberResponse, summary="แก้ไขตัวเลขรันนิ่งเอกสาร")
def edit_doc_number(
    company: str,
    branch: str,
    doc_code: str,
    year: int,
    data: SetupDocumentNumberUpdate,
    db: Session = Depends(get_db),
):
    obj = update_doc_number(
        db, company.upper(), branch.upper(), doc_code.upper(), year, data
    )
    if not obj:
        raise HTTPException(
            status_code=404, 
            detail=f"Document number configuration not found for {company}/{branch}/{doc_code}/{year}"
        )
    return obj


@router.delete("/{company}/{branch}/{doc_code}/{year}", status_code=status.HTTP_204_NO_CONTENT, summary="ลบการรันเลขที่เอกสาร")
def remove_doc_number(
    company: str, branch: str, doc_code: str, year: int, db: Session = Depends(get_db)
):
    if not delete_doc_number(db, company.upper(), branch.upper(), doc_code.upper(), year):
        raise HTTPException(
            status_code=404, 
            detail=f"Document number configuration not found for {company}/{branch}/{doc_code}/{year}"
        )
