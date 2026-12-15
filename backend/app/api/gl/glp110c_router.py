"""
GLP110C Router — ประมวลผลข้อมูลระบบบัญชีแยกประเภทลงงบทดลอง (รอบบัญชี)
"""
from typing import Optional
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session
from app.database import get_db
from app.api.gl.glp110c_service import (
    execute_glp110c,
    get_glp110_options,
    preview_glp110c,
)

router = APIRouter(prefix="/api/v1/gl/glp110c", tags=["GL GLP110C"])


class Glp110cProcessRequest(BaseModel):
    company_code: str = "99"
    year: str = "26"
    end_period: str = "01"
    reup: str = "N"


@router.get("/options")
def api_glp110c_options(db: Session = Depends(get_db)):
    return get_glp110_options(db)


@router.get("/preview")
def api_glp110c_preview(
    company_code: str = Query("99"),
    year: str = Query("26"),
    end_period: str = Query("01"),
    reup: str = Query("N"),
    search: Optional[str] = Query(None),
    limit: int = Query(300, ge=1, le=1000),
    db: Session = Depends(get_db),
):
    return preview_glp110c(
        db,
        company_code=company_code,
        year=year,
        end_period=end_period,
        reup=reup,
        search=search,
        limit=limit,
    )


@router.post("/process")
def api_glp110c_process(req: Glp110cProcessRequest, db: Session = Depends(get_db)):
    return execute_glp110c(
        db,
        company_code=req.company_code,
        year=req.year,
        end_period=req.end_period,
        reup=req.reup,
    )
