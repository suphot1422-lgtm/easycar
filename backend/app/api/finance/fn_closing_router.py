"""
Finance Closing & Backup Router (Categories 4-5)
Endpoints:
  - POST /close-month
  - POST /close-year
  - GET /history-archives
  - GET /backup-gsk
  - POST /backup-gsk
"""
from typing import Optional
from fastapi import APIRouter, Body, Depends, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session
from app.database import get_db
from app.api.finance.fn_closing_service import (
    backup_gsk_tables,
    close_month_archive,
    close_year_archive,
    list_history_archives,
)

router = APIRouter()


class CloseMonthPayload(BaseModel):
    company_code: Optional[str] = None
    prefix_code: Optional[str] = None
    period: Optional[str] = None


class CloseYearPayload(BaseModel):
    company_code: Optional[str] = None
    prefix_code: Optional[str] = None
    year: Optional[str] = None


@router.post("/close-month")
def close_finance_month(
    payload: Optional[CloseMonthPayload] = Body(default=None),
    company_code: str = Query("99"),
    prefix_code: str = Query("0"),
    period: str = Query("0126"),
    db: Session = Depends(get_db),
):
    """FNP310: Snapshot monthly financial work file into history archive"""
    cmp_val = (payload.company_code if payload and payload.company_code is not None else company_code)
    pfx_val = (payload.prefix_code if payload and payload.prefix_code is not None else prefix_code)
    per_val = (payload.period if payload and payload.period is not None else period)
    return close_month_archive(db=db, company_code=cmp_val, prefix_code=pfx_val, period=str(per_val))


@router.post("/close-year")
def close_finance_year(
    payload: Optional[CloseYearPayload] = Body(default=None),
    company_code: str = Query("99"),
    prefix_code: str = Query("0"),
    year: str = Query("26"),
    db: Session = Depends(get_db),
):
    """FNP320: Snapshot yearly financial work file into history archive"""
    cmp_val = (payload.company_code if payload and payload.company_code is not None else company_code)
    pfx_val = (payload.prefix_code if payload and payload.prefix_code is not None else prefix_code)
    yr_val = (payload.year if payload and payload.year is not None else year)
    return close_year_archive(db=db, company_code=cmp_val, prefix_code=pfx_val, year=str(yr_val))


@router.get("/history-archives")
def get_history_archives(
    archive_type: Optional[str] = Query(None, description="M=Monthly, Y=Yearly"),
    company_code: Optional[str] = Query(None),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    """List recent financial report history archive snapshots"""
    return list_history_archives(
        db=db,
        archive_type=archive_type,
        company_code=company_code,
        limit=limit,
    )


@router.get("/backup-gsk")
def get_backup_gsk(
    include_data: bool = Query(True),
    db: Session = Depends(get_db),
):
    """FNP330: Preview or export JSON snapshot of GSK* report definition & setup tables"""
    return backup_gsk_tables(db=db, include_data=include_data)


@router.post("/backup-gsk")
def create_backup_gsk(
    include_data: bool = Query(True),
    db: Session = Depends(get_db),
):
    """FNP330: Export full JSON snapshot of GSK* report definition & setup tables"""
    return backup_gsk_tables(db=db, include_data=include_data)
