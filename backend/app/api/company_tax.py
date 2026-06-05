from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.schemas import (
    SetupCompanyTaxCreate, SetupCompanyTaxUpdate, SetupCompanyTaxResponse,
    SetupCompanyTaxListResponse
)
from app.services import (
    get_all_company_taxes, get_company_tax, create_company_tax, update_company_tax, delete_company_tax
)

router = APIRouter(prefix="/company-tax", tags=["Company Tax"])


@router.get("/", response_model=SetupCompanyTaxListResponse, summary="รายการที่อยู่บริษัทตามทะเบียนผู้เสียภาษีทั้งหมด")
def list_company_taxes(
    search: str | None = Query(None, description="ค้นหาด้วยรหัส, ชื่อ หรือเลขผู้เสียภาษี"),
    company: str | None = Query(None, description="กรองด้วยรหัสบริษัท"),
    branch: str | None = Query(None, description="กรองด้วยรหัสสาขา"),
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=500),
    db: Session = Depends(get_db),
):
    total, items = get_all_company_taxes(
        db, search=search, company=company, branch=branch, page=page, page_size=page_size
    )
    return {"total": total, "page": page, "page_size": page_size, "items": items}


@router.get("/{company}/{branch}", response_model=SetupCompanyTaxResponse, summary="ดูรายละเอียดที่อยู่บริษัทตามทะเบียนผู้เสียภาษี")
def get_single_company_tax(
    company: str, branch: str, db: Session = Depends(get_db)
):
    obj = get_company_tax(db, company.upper(), branch.upper())
    if not obj:
        raise HTTPException(
            status_code=404, 
            detail=f"Company tax configuration not found for {company}/{branch}"
        )
    return obj


@router.post("/", response_model=SetupCompanyTaxResponse, status_code=status.HTTP_201_CREATED, summary="เพิ่มที่อยู่บริษัทตามทะเบียนผู้เสียภาษีใหม่")
def add_company_tax(data: SetupCompanyTaxCreate, db: Session = Depends(get_db)):
    existing = get_company_tax(db, data.company.upper(), data.branch.upper())
    if existing:
        raise HTTPException(
            status_code=409, 
            detail=f"Company tax already exists for {data.company}/{data.branch}"
        )
    data.company = data.company.upper()
    data.branch = data.branch.upper()
    return create_company_tax(db, data)


@router.put("/{company}/{branch}", response_model=SetupCompanyTaxResponse, summary="แก้ไขที่อยู่บริษัทตามทะเบียนผู้เสียภาษี")
def edit_company_tax(
    company: str,
    branch: str,
    data: SetupCompanyTaxUpdate,
    db: Session = Depends(get_db),
):
    obj = update_company_tax(
        db, company.upper(), branch.upper(), data
    )
    if not obj:
        raise HTTPException(
            status_code=404, 
            detail=f"Company tax not found for {company}/{branch}"
        )
    return obj


@router.delete("/{company}/{branch}", status_code=status.HTTP_204_NO_CONTENT, summary="ลบที่อยู่บริษัทตามทะเบียนผู้เสียภาษี")
def remove_company_tax(
    company: str, branch: str, db: Session = Depends(get_db)
):
    if not delete_company_tax(db, company.upper(), branch.upper()):
        raise HTTPException(
            status_code=404, 
            detail=f"Company tax not found for {company}/{branch}"
        )
