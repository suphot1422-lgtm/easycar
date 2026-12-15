"""
GLP210C Router — ขั้นตอนของการห้ามแก้ไขข้อมูล (ล้างแฟ้มรายการประจำวัน & กำหนดวันห้ามแก้ไข)
Mounted under /api/v1/gl
"""
from typing import Optional
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session
from app.database import get_db
from app.api.gl.gl_lock_service import (
    clear_glp210c_daily,
    get_glp210c_status,
    update_glp210c_lock_date,
)

router = APIRouter(tags=["GL GLP210C Lock & Clear"])


class UpdateLockDateRequest(BaseModel):
    lock_date: str


class ClearDailyRequest(BaseModel):
    company_code: Optional[str] = None


@router.get("/glp210c/status")
def api_glp210c_status(
    company_code: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return get_glp210c_status(db, company_code=company_code)


@router.put("/glp210c/lock-date")
def api_glp210c_update_lock_date(
    req: UpdateLockDateRequest,
    db: Session = Depends(get_db),
):
    return update_glp210c_lock_date(db, lock_date=req.lock_date)


@router.post("/glp210c/clear-daily")
def api_glp210c_clear_daily(
    req: ClearDailyRequest,
    db: Session = Depends(get_db),
):
    return clear_glp210c_daily(db, company_code=req.company_code)
