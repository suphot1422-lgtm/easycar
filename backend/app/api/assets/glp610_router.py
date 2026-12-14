"""
GLP610C FastAPI Router (Monthly Asset Depreciation Posting to GL — 427)
"""
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session
from app.database import get_db
from app.api.assets.glp610_service import (
    get_glp610_status,
    preview_glp610,
    post_glp610,
)

router = APIRouter()


class Glp610PreviewRequest(BaseModel):
    company_code: str = "99"
    period: str = "12/26"
    report_lang: str = "1"


class Glp610PostRequest(BaseModel):
    company_code: str = "99"
    period: str = "12/26"
    re_update: str = "N"


@router.get("/glp610/status")
def api_glp610_status(
    company_code: str = Query("99"),
    period: str = Query("12/26"),
    db: Session = Depends(get_db),
):
    return get_glp610_status(db, company_code, period)


@router.post("/glp610/preview")
def api_glp610_preview(req: Glp610PreviewRequest, db: Session = Depends(get_db)):
    return preview_glp610(db, req.company_code, req.period, req.report_lang)


@router.post("/glp610/post")
def api_glp610_post(req: Glp610PostRequest, db: Session = Depends(get_db)):
    return post_glp610(db, req.company_code, req.period, req.re_update)
