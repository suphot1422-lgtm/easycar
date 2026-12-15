"""
GLP Closing Router — GLP120C / GLP420C / GLP430C
Mounted under /api/v1/gl
"""
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session
from app.database import get_db
from app.api.gl.glp_closing_service import (
    execute_glp120c,
    execute_glp420c,
    execute_glp430c,
    get_closing_meta,
    preview_glp120c,
    preview_glp420c,
    preview_glp430c,
)

router = APIRouter(tags=["GL Month/Year-End Closing"])


class Glp120cExecuteRequest(BaseModel):
    company_code: str = "99"
    month_year: str = "01/26"


class Glp420cExecuteRequest(BaseModel):
    company_code: str = "99"
    year: str = "26"
    pl_account: str = "999000"
    retained_account: str = "750000"


class Glp430cExecuteRequest(BaseModel):
    company_code: str = "99"
    year: str = "26"


# ─── GLP120C ────────────────────────────────────────────────────────────────
@router.get("/glp120c/meta")
def api_glp120c_meta(
    company_code: str = Query("99"), db: Session = Depends(get_db)
):
    return get_closing_meta(db, company_code=company_code)


@router.get("/glp120c/preview")
def api_glp120c_preview(
    company_code: str = Query("99"),
    month_year: str = Query("01/26"),
    db: Session = Depends(get_db),
):
    return preview_glp120c(db, company_code=company_code, month_year=month_year)


@router.post("/glp120c/execute")
def api_glp120c_execute(
    req: Glp120cExecuteRequest, db: Session = Depends(get_db)
):
    return execute_glp120c(
        db, company_code=req.company_code, month_year=req.month_year
    )


# ─── GLP420C ────────────────────────────────────────────────────────────────
@router.get("/glp420c/meta")
def api_glp420c_meta(
    company_code: str = Query("99"), db: Session = Depends(get_db)
):
    return get_closing_meta(db, company_code=company_code)


@router.get("/glp420c/preview")
def api_glp420c_preview(
    company_code: str = Query("99"),
    year: str = Query("26"),
    pl_account: str = Query("999000"),
    retained_account: str = Query("750000"),
    db: Session = Depends(get_db),
):
    return preview_glp420c(
        db,
        company_code=company_code,
        year=year,
        pl_account=pl_account,
        retained_account=retained_account,
    )


@router.post("/glp420c/execute")
def api_glp420c_execute(
    req: Glp420cExecuteRequest, db: Session = Depends(get_db)
):
    return execute_glp420c(
        db,
        company_code=req.company_code,
        year=req.year,
        pl_account=req.pl_account,
        retained_account=req.retained_account,
    )


# ─── GLP430C ────────────────────────────────────────────────────────────────
@router.get("/glp430c/meta")
def api_glp430c_meta(
    company_code: str = Query("99"), db: Session = Depends(get_db)
):
    return get_closing_meta(db, company_code=company_code)


@router.get("/glp430c/preview")
def api_glp430c_preview(
    company_code: str = Query("99"),
    year: str = Query("26"),
    db: Session = Depends(get_db),
):
    return preview_glp430c(db, company_code=company_code, year=year)


@router.post("/glp430c/execute")
def api_glp430c_execute(
    req: Glp430cExecuteRequest, db: Session = Depends(get_db)
):
    return execute_glp430c(db, company_code=req.company_code, year=req.year)
