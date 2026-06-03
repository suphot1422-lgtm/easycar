from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.schemas.partners import (
    SetupVendorCreate, SetupVendorUpdate, SetupVendorResponse, SetupVendorListResponse,
    SetupCustomerCreate, SetupCustomerUpdate, SetupCustomerResponse, SetupCustomerListResponse
)
from app.services.partners import (
    get_all_vendors, get_vendor, create_vendor, update_vendor, delete_vendor,
    get_all_customers, get_customer, create_customer, update_customer, delete_customer
)

router = APIRouter(tags=["Partners Master"])

# ─── Setup Vendor Endpoints ───────────────────────────────────

@router.get("/vendors/", response_model=SetupVendorListResponse, summary="รายการผู้ขาย/เจ้าหนี้ทั้งหมด")
def list_vendors(
    search: str | None = Query(None, description="ค้นหาด้วยรหัส ชื่อผู้ขาย"),
    company: str | None = Query(None, description="กรองด้วยรหัสบริษัท"),
    branch: str | None = Query(None, description="กรองด้วยรหัสสาขา"),
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=500),
    db: Session = Depends(get_db),
):
    total, items = get_all_vendors(
        db, search=search, company=company, branch=branch, page=page, page_size=page_size
    )
    return {"total": total, "page": page, "page_size": page_size, "items": items}

@router.get("/vendors/{company}/{branch}/{vend_no}", response_model=SetupVendorResponse, summary="รายละเอียดผู้ขาย")
def get_single_vendor(
    company: str, branch: str, vend_no: str, db: Session = Depends(get_db)
):
    obj = get_vendor(db, company.upper(), branch.upper(), vend_no.upper())
    if not obj:
        raise HTTPException(
            status_code=404,
            detail=f"Vendor not found for company {company}, branch {branch} and vend_no {vend_no}"
        )
    return obj

@router.post("/vendors/", response_model=SetupVendorResponse, status_code=status.HTTP_201_CREATED, summary="เพิ่มผู้ขายใหม่")
def add_vendor(data: SetupVendorCreate, db: Session = Depends(get_db)):
    existing = get_vendor(db, data.company.upper(), data.branch.upper(), data.vend_no.upper())
    if existing:
        raise HTTPException(
            status_code=409,
            detail=f"Vendor already exists for company {data.company}, branch {data.branch} and vend_no {data.vend_no}"
        )
    data.company = data.company.upper()
    data.branch = data.branch.upper()
    data.vend_no = data.vend_no.upper()
    return create_vendor(db, data)

@router.put("/vendors/{company}/{branch}/{vend_no}", response_model=SetupVendorResponse, summary="แก้ไขข้อมูลผู้ขาย")
def edit_vendor(
    company: str,
    branch: str,
    vend_no: str,
    data: SetupVendorUpdate,
    db: Session = Depends(get_db),
):
    obj = update_vendor(db, company.upper(), branch.upper(), vend_no.upper(), data)
    if not obj:
        raise HTTPException(
            status_code=404,
            detail=f"Vendor not found for company {company}, branch {branch} and vend_no {vend_no}"
        )
    return obj

@router.delete("/vendors/{company}/{branch}/{vend_no}", status_code=status.HTTP_204_NO_CONTENT, summary="ลบผู้ขาย")
def remove_vendor(
    company: str, branch: str, vend_no: str, db: Session = Depends(get_db)
):
    if not delete_vendor(db, company.upper(), branch.upper(), vend_no.upper()):
        raise HTTPException(
            status_code=404,
            detail=f"Vendor not found for company {company}, branch {branch} and vend_no {vend_no}"
        )


# ─── Setup Customer Endpoints ─────────────────────────────────

@router.get("/customers/", response_model=SetupCustomerListResponse, summary="รายการลูกค้า/ลูกหนี้ทั้งหมด")
def list_customers(
    search: str | None = Query(None, description="ค้นหาด้วยรหัส หรือชื่อลูกค้า"),
    company: str | None = Query(None, description="กรองด้วยรหัสบริษัท"),
    branch: str | None = Query(None, description="กรองด้วยรหัสสาขา"),
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=500),
    db: Session = Depends(get_db),
):
    total, items = get_all_customers(
        db, search=search, company=company, branch=branch, page=page, page_size=page_size
    )
    return {"total": total, "page": page, "page_size": page_size, "items": items}

@router.get("/customers/{company}/{branch}/{cust_no}", response_model=SetupCustomerResponse, summary="รายละเอียดลูกค้า")
def get_single_customer(
    company: str, branch: str, cust_no: str, db: Session = Depends(get_db)
):
    obj = get_customer(db, company.upper(), branch.upper(), cust_no.upper())
    if not obj:
        raise HTTPException(
            status_code=404,
            detail=f"Customer not found for company {company}, branch {branch} and cust_no {cust_no}"
        )
    return obj

@router.post("/customers/", response_model=SetupCustomerResponse, status_code=status.HTTP_201_CREATED, summary="เพิ่มลูกค้าใหม่")
def add_customer(data: SetupCustomerCreate, db: Session = Depends(get_db)):
    existing = get_customer(db, data.company.upper(), data.branch.upper(), data.cust_no.upper())
    if existing:
        raise HTTPException(
            status_code=409,
            detail=f"Customer already exists for company {data.company}, branch {data.branch} and cust_no {data.cust_no}"
        )
    data.company = data.company.upper()
    data.branch = data.branch.upper()
    data.cust_no = data.cust_no.upper()
    return create_customer(db, data)

@router.put("/customers/{company}/{branch}/{cust_no}", response_model=SetupCustomerResponse, summary="แก้ไขข้อมูลลูกค้า")
def edit_customer(
    company: str,
    branch: str,
    cust_no: str,
    data: SetupCustomerUpdate,
    db: Session = Depends(get_db),
):
    obj = update_customer(db, company.upper(), branch.upper(), cust_no.upper(), data)
    if not obj:
        raise HTTPException(
            status_code=404,
            detail=f"Customer not found for company {company}, branch {branch} and cust_no {cust_no}"
        )
    return obj

@router.delete("/customers/{company}/{branch}/{cust_no}", status_code=status.HTTP_204_NO_CONTENT, summary="ลบคู่ค้า")
def remove_customer(
    company: str, branch: str, cust_no: str, db: Session = Depends(get_db)
):
    if not delete_customer(db, company.upper(), branch.upper(), cust_no.upper()):
        raise HTTPException(
            status_code=404,
            detail=f"Customer not found for company {company}, branch {branch} and cust_no {cust_no}"
        )
