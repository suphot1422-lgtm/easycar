"""
Router for RPM110C — Red Plate Master Setup (iszdta.BIKRM1).
Exposes /rpm110c/plates and legacy alias /plates.
"""
from typing import Optional
from fastapi import APIRouter, Body, Depends, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session
from app.database import get_db
from app.api.red_plates import rpm110c_service as svc

router = APIRouter()


class RedPlateSaveRequest(BaseModel):
    company_code: str = "99"
    branch_code: str = "00"
    department: str = ""
    plate_prefix: str
    plate_no: int
    province_code: str = "01"
    deposit_amount: float = 0.0
    other_amount: Optional[float] = None
    fee_amount: float = 0.0
    license_no: Optional[str] = None
    book_no: Optional[str] = None
    license_date: Optional[str] = None
    purchase_date: Optional[str] = None
    available_flag: Optional[str] = None
    is_available: Optional[bool] = True
    status_flag: str = "A"
    remark: str = ""


class RedPlateStatusRequest(BaseModel):
    company_code: str = "99"
    branch_code: str = "00"
    province_code: str = "01"
    plate_prefix: str
    plate_no: int
    status_flag: Optional[str] = None
    available_flag: Optional[str] = None


@router.get("/rpm110c/plates")
@router.get("/plates")
def list_red_plates_master(
    company_code: Optional[str] = Query("ALL"),
    branch_code: Optional[str] = Query("ALL"),
    status_filter: Optional[str] = Query("ALL"),
    available_only: Optional[str] = Query("ALL"),
    province_code: Optional[str] = Query(None),
    prefix: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=2000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    return svc.list_plates(
        db,
        company_code=company_code,
        branch_code=branch_code,
        status_filter=status_filter,
        available_only=available_only,
        province_code=province_code,
        prefix=prefix,
        search=search,
        limit=limit,
        offset=offset,
    )


@router.post("/rpm110c/plates")
@router.post("/plates")
def create_red_plate_master(
    req: RedPlateSaveRequest,
    db: Session = Depends(get_db),
):
    return svc.create_plate(db, req.model_dump())


@router.put("/rpm110c/plates")
@router.put("/plates")
def update_red_plate_master(
    req: RedPlateSaveRequest,
    db: Session = Depends(get_db),
):
    return svc.update_plate(db, req.model_dump())


@router.patch("/rpm110c/plates/status")
@router.patch("/plates/status")
def patch_red_plate_status(
    req: RedPlateStatusRequest,
    db: Session = Depends(get_db),
):
    return svc.set_plate_status(
        db,
        company_code=req.company_code,
        branch_code=req.branch_code,
        province_code=req.province_code,
        plate_prefix=req.plate_prefix,
        plate_no=req.plate_no,
        status_flag=req.status_flag,
        available_flag=req.available_flag,
    )


@router.delete("/rpm110c/plates")
@router.delete("/plates")
def soft_delete_red_plate_master(
    company_code: Optional[str] = Query(None),
    branch_code: Optional[str] = Query(None),
    province_code: Optional[str] = Query(None),
    plate_prefix: Optional[str] = Query(None),
    plate_no: Optional[int] = Query(None),
    body: Optional[RedPlateStatusRequest] = Body(default=None),
    db: Session = Depends(get_db),
):
    cmp_c = company_code or (body.company_code if body else "99")
    brn_c = branch_code or (body.branch_code if body else "00")
    prv_c = province_code or (body.province_code if body else "01")
    pfx = plate_prefix or (body.plate_prefix if body else "")
    num = plate_no if plate_no is not None else (body.plate_no if body else 0)
    return svc.set_plate_status(
        db,
        company_code=cmp_c,
        branch_code=brn_c,
        province_code=prv_c,
        plate_prefix=pfx,
        plate_no=num,
        status_flag="I",
    )
