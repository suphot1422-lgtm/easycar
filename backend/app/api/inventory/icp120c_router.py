"""
ICP120C Router — ปิดสิ้นเดือนและยกยอดสินค้าคงคลัง (Month-End Inventory Closing)
Prefix: /api/v1/inv/icp120c
"""
from typing import Optional
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database import get_db
from app.api.inventory.icp120c_service import (
    get_icp120_options,
    get_icp120_preview,
    process_icp120_month_end,
    rollback_icp120_month_end,
)

router = APIRouter(prefix="/api/v1/inv/icp120c", tags=["Inventory Month-End Closing (ICP120C)"])


class Icp120ProcessRequest(BaseModel):
    company_code: str = "99"
    month: int
    year: int
    force_overwrite: bool = False


class Icp120RollbackRequest(BaseModel):
    company_code: str = "99"
    month: int
    year: int


@router.get("/options")
def api_icp120_options(
    company_code: str = Query("99"),
    db: Session = Depends(get_db),
):
    return get_icp120_options(db, company_code=company_code)


@router.get("/preview")
def api_icp120_preview(
    company_code: str = Query("99"),
    month: int = Query(..., ge=1, le=12),
    year: int = Query(..., ge=0, le=99),
    warehouse: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(200, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    return get_icp120_preview(
        db=db,
        company_code=company_code,
        month=month,
        year=year,
        warehouse=warehouse,
        search=search,
        limit=limit,
        offset=offset,
    )


@router.post("/process")
def api_icp120_process(
    payload: Icp120ProcessRequest,
    db: Session = Depends(get_db),
):
    return process_icp120_month_end(
        db=db,
        company_code=payload.company_code,
        month=payload.month,
        year=payload.year,
        force_overwrite=payload.force_overwrite,
    )


@router.post("/rollback")
def api_icp120_rollback(
    payload: Icp120RollbackRequest,
    db: Session = Depends(get_db),
):
    return rollback_icp120_month_end(
        db=db,
        company_code=payload.company_code,
        month=payload.month,
        year=payload.year,
    )
