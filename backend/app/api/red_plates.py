from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.schemas import (
    SetupRedPlateCreate, SetupRedPlateUpdate, SetupRedPlateResponse,
    SetupRedPlateListResponse
)
from app.services import (
    get_all_red_plates, get_red_plate, create_red_plate, update_red_plate, delete_red_plate
)

router = APIRouter(prefix="/red-plates", tags=["Red Plates"])


@router.get("/", response_model=SetupRedPlateListResponse, summary="รายการทะเบียนป้ายแดงทั้งหมด")
def list_red_plates(
    search: str | None = Query(None, description="ค้นหาด้วยเลขทะเบียน, สมุดคุม หรือจังหวัด"),
    company: str | None = Query(None, description="กรองด้วยรหัสบริษัท"),
    branch: str | None = Query(None, description="กรองด้วยรหัสสาขา"),
    available: str | None = Query(None, description="กรองด้วยสถานะความว่าง Y/N"),
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=500),
    db: Session = Depends(get_db),
):
    total, items = get_all_red_plates(
        db, search=search, company=company, branch=branch, available=available, page=page, page_size=page_size
    )
    return {"total": total, "page": page, "page_size": page_size, "items": items}


@router.get("/{company}/{branch}/{plate_no}/{province}", response_model=SetupRedPlateResponse, summary="ดูรายละเอียดทะเบียนป้ายแดง")
def get_single_red_plate(
    company: str, branch: str, plate_no: str, province: str, db: Session = Depends(get_db)
):
    obj = get_red_plate(db, company.upper(), branch.upper(), plate_no.upper(), province.upper())
    if not obj:
        raise HTTPException(
            status_code=404, 
            detail=f"Red plate configuration not found for {company}/{branch}/{plate_no}/{province}"
        )
    return obj


@router.post("/", response_model=SetupRedPlateResponse, status_code=status.HTTP_201_CREATED, summary="เพิ่มทะเบียนป้ายแดงใหม่")
def add_red_plate(data: SetupRedPlateCreate, db: Session = Depends(get_db)):
    existing = get_red_plate(
        db, data.company.upper(), data.branch.upper(), data.plate_no.upper(), data.province.upper()
    )
    if existing:
        raise HTTPException(
            status_code=409, 
            detail=f"Red plate already exists for {data.company}/{data.branch}/{data.plate_no}/{data.province}"
        )
    data.company = data.company.upper()
    data.branch = data.branch.upper()
    data.plate_no = data.plate_no.upper()
    data.province = data.province.upper()
    return create_red_plate(db, data)


@router.put("/{company}/{branch}/{plate_no}/{province}", response_model=SetupRedPlateResponse, summary="แก้ไขทะเบียนป้ายแดง")
def edit_red_plate(
    company: str,
    branch: str,
    plate_no: str,
    province: str,
    data: SetupRedPlateUpdate,
    db: Session = Depends(get_db),
):
    obj = update_red_plate(
        db, company.upper(), branch.upper(), plate_no.upper(), province.upper(), data
    )
    if not obj:
        raise HTTPException(
            status_code=404, 
            detail=f"Red plate not found for {company}/{branch}/{plate_no}/{province}"
        )
    return obj


@router.delete("/{company}/{branch}/{plate_no}/{province}", status_code=status.HTTP_204_NO_CONTENT, summary="ลบทะเบียนป้ายแดง")
def remove_red_plate(
    company: str, branch: str, plate_no: str, province: str, db: Session = Depends(get_db)
):
    if not delete_red_plate(db, company.upper(), branch.upper(), plate_no.upper(), province.upper()):
        raise HTTPException(
            status_code=404, 
            detail=f"Red plate not found for {company}/{branch}/{plate_no}/{province}"
        )
