"""
FastAPI router for Main Code Categories and Sub Codes.
Provides full CRUD API at /api/v1/codes
"""
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.schemas import (
    MainCodeCategoryCreate, MainCodeCategoryUpdate, MainCodeCategoryResponse,
    MainCodeListResponse, MainCodeWithSubCodesResponse,
    SubCodeCreate, SubCodeUpdate, SubCodeResponse, SubCodeListResponse,
)
from app.services import (
    get_all_main_codes, get_main_code, create_main_code, update_main_code, delete_main_code,
    get_sub_codes, get_sub_code, create_sub_code, update_sub_code, delete_sub_code,
)

router = APIRouter(prefix="/codes", tags=["Setup Codes"])


# ─────────────────── Main Code Categories ───────────────────

@router.get("", response_model=MainCodeListResponse, summary="รายการรหัสหลักทั้งหมด")
def list_main_codes(
    search: str | None = Query(None, description="ค้นหาด้วยรหัสหรือชื่อ"),
    db: Session = Depends(get_db),
):
    items = get_all_main_codes(db, search=search)
    return {"total": len(items), "items": items}


@router.get("/{main_code}", response_model=MainCodeWithSubCodesResponse, summary="ดูรหัสหลักพร้อมรหัสย่อย")
def get_main_code_with_subs(
    main_code: str,
    search: str | None = Query(None),
    status_filter: str | None = Query(None, alias="status"),
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=500),
    db: Session = Depends(get_db),
):
    cat = get_main_code(db, main_code.upper())
    if not cat:
        raise HTTPException(status_code=404, detail=f"Main code '{main_code}' not found")

    total, sub_codes = get_sub_codes(
        db, main_code.upper(),
        search=search,
        status=status_filter,
        page=page,
        page_size=page_size,
    )
    return {
        "main_code": cat.main_code,
        "thai_name": cat.thai_name,
        "eng_name": cat.eng_name,
        "status": cat.status or "A",
        "sub_count": cat.sub_count,
        "sub_codes": sub_codes,
    }


@router.post("", response_model=MainCodeCategoryResponse, status_code=status.HTTP_201_CREATED, summary="เพิ่มรหัสหลักใหม่")
def add_main_code(data: MainCodeCategoryCreate, db: Session = Depends(get_db)):
    existing = get_main_code(db, data.main_code.upper())
    if existing:
        raise HTTPException(status_code=409, detail=f"Main code '{data.main_code}' already exists")
    data.main_code = data.main_code.upper()
    return create_main_code(db, data)


@router.put("/{main_code}", response_model=MainCodeCategoryResponse, summary="แก้ไขรหัสหลัก")
def edit_main_code(main_code: str, data: MainCodeCategoryUpdate, db: Session = Depends(get_db)):
    obj = update_main_code(db, main_code.upper(), data)
    if not obj:
        raise HTTPException(status_code=404, detail=f"Main code '{main_code}' not found")
    return obj


@router.delete("/{main_code}", status_code=status.HTTP_204_NO_CONTENT, summary="ลบรหัสหลัก")
def remove_main_code(main_code: str, db: Session = Depends(get_db)):
    if not delete_main_code(db, main_code.upper()):
        raise HTTPException(status_code=404, detail=f"Main code '{main_code}' not found")


# ─────────────────── Sub Codes ───────────────────

@router.get("/{main_code}/sub", response_model=SubCodeListResponse, summary="รายการรหัสย่อย")
def list_sub_codes(
    main_code: str,
    search: str | None = Query(None),
    status_filter: str | None = Query(None, alias="status"),
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=500),
    db: Session = Depends(get_db),
):
    total, items = get_sub_codes(
        db, main_code.upper(),
        search=search,
        status=status_filter,
        page=page,
        page_size=page_size,
    )
    return {"total": total, "page": page, "page_size": page_size, "items": items}


@router.get("/{main_code}/sub/{sub_code}", response_model=SubCodeResponse, summary="ดูรหัสย่อย")
def get_single_sub_code(main_code: str, sub_code: str, db: Session = Depends(get_db)):
    obj = get_sub_code(db, main_code.upper(), sub_code.upper())
    if not obj:
        raise HTTPException(status_code=404, detail=f"Sub code '{sub_code}' not found")
    return obj


@router.post("/{main_code}/sub", response_model=SubCodeResponse, status_code=status.HTTP_201_CREATED, summary="เพิ่มรหัสย่อยใหม่")
def add_sub_code(main_code: str, data: SubCodeCreate, db: Session = Depends(get_db)):
    # Ensure main code exists
    cat = get_main_code(db, main_code.upper())
    if not cat:
        raise HTTPException(status_code=404, detail=f"Main code '{main_code}' not found")
    # Check duplicate
    existing = get_sub_code(db, main_code.upper(), data.sub_code.upper())
    if existing:
        raise HTTPException(status_code=409, detail=f"Sub code '{data.sub_code}' already exists")
    data.sub_code = data.sub_code.upper()
    return create_sub_code(db, main_code.upper(), data)


@router.put("/{main_code}/sub/{sub_code}", response_model=SubCodeResponse, summary="แก้ไขรหัสย่อย")
def edit_sub_code(main_code: str, sub_code: str, data: SubCodeUpdate, db: Session = Depends(get_db)):
    obj = update_sub_code(db, main_code.upper(), sub_code.upper(), data)
    if not obj:
        raise HTTPException(status_code=404, detail=f"Sub code '{sub_code}' not found")
    return obj


@router.delete("/{main_code}/sub/{sub_code}", status_code=status.HTTP_204_NO_CONTENT, summary="ลบรหัสย่อย")
def remove_sub_code(main_code: str, sub_code: str, db: Session = Depends(get_db)):
    if not delete_sub_code(db, main_code.upper(), sub_code.upper()):
        raise HTTPException(status_code=404, detail=f"Sub code '{sub_code}' not found")
