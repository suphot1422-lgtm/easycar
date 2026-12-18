"""
Finance Category 2 Routine & Calculation Engine Router (FNM210-220, FNR210-220, FNP210-230)
"""
from typing import Any, Dict, Optional
from fastapi import APIRouter, Body, Depends, Query
from sqlalchemy.orm import Session
from app.database import get_db
from . import fn_routine_service as svc

router = APIRouter()


@router.get("/report-selection")
def get_report_selection(
    company_code: Optional[str] = Query(None),
    prefix_code: Optional[str] = Query(None),
    report_code: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return svc.list_report_selection(db, company_code, prefix_code, report_code)


@router.post("/report-selection")
def post_report_selection(payload: Dict[str, Any], db: Session = Depends(get_db)):
    return svc.save_report_selection(db, payload)


@router.delete("/report-selection")
def delete_report_selection(
    company_code: str = Query(""),
    prefix_code: str = Query(""),
    report_code: str = Query(...),
    db: Session = Depends(get_db),
):
    return svc.delete_report_selection(db, company_code, prefix_code, report_code)


@router.get("/reports/fnr210")
def get_fnr210(company_code: Optional[str] = Query(None), db: Session = Depends(get_db)):
    return svc.list_report_selection(db, company_code=company_code)


@router.get("/setup/reports")
def get_setup_reports_compat(company_code: Optional[str] = Query(None), db: Session = Depends(get_db)):
    res = svc.list_report_selection(db, company_code=company_code)
    reports = [
        {
            "report_code": x["report_code"],
            "report_name": x["report_name_th"],
            "company_code": x["company_code"],
            "prefix_code": x["prefix_code"],
            "layout_code": x["layout_code"],
            "status": x["status"],
            "need_calc": x["need_calc"],
        }
        for x in res["items"]
    ]
    return {"reports": reports, "total": len(reports)}


@router.post("/setup/reports")
def post_setup_reports_compat(item: Dict[str, Any], db: Session = Depends(get_db)):
    return svc.save_report_selection(db, item)


@router.post("/prepare-work-files")
def post_prepare_work_files(
    year: int = Query(26),
    period: int = Query(1, ge=1, le=12),
    payload: Optional[Dict[str, Any]] = Body(None),
    db: Session = Depends(get_db),
):
    yr = int((payload or {}).get("year", year))
    prd = int((payload or {}).get("period", period))
    return svc.prepare_work_files(db, yr, prd)


@router.post("/working-paper/copy")
def post_copy_working_paper(
    year: int = Query(26),
    period: int = Query(1, ge=1, le=12),
    company_code: Optional[str] = Query(None),
    payload: Optional[Dict[str, Any]] = Body(None),
    db: Session = Depends(get_db),
):
    yr = int((payload or {}).get("year", year))
    prd = int((payload or {}).get("period", period))
    cmp_c = (payload or {}).get("company_code", company_code)
    return svc.copy_working_paper(db, yr, prd, cmp_c)


@router.get("/working-paper")
def get_working_paper_endpoint(
    company_code: str = Query("99"),
    period: int = Query(1, ge=1, le=12),
    year: Optional[int] = Query(None),
    prefix_code: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=20000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    return svc.get_working_paper(db, company_code, period, year, prefix_code, search, limit, offset)


@router.post("/working-paper/adjust")
def post_adjust_working_paper(
    payload: Dict[str, Any],
    db: Session = Depends(get_db),
):
    return svc.adjust_working_paper(db, payload)


@router.post("/working-paper/distribute")
def post_distribute_working_paper(
    payload: Dict[str, Any],
    db: Session = Depends(get_db),
):
    return svc.distribute_working_paper(db, payload)


@router.get("/working-paper/trial-balance-report")
def get_trial_balance_report_endpoint(
    company_code: Optional[str] = Query(None),
    prefix_code: Optional[str] = Query(None),
    year: int = Query(26),
    period: int = Query(1, ge=1, le=12),
    lang: str = Query("3"),
    option: str = Query("1"),
    db: Session = Depends(get_db),
):
    return svc.get_trial_balance_report(db, company_code, prefix_code, year, period, lang, option)


@router.post("/calculate-reports")
def post_calculate_reports(
    year: int = Query(26),
    period: int = Query(1, ge=1, le=12),
    payload: Optional[Dict[str, Any]] = Body(None),
    db: Session = Depends(get_db),
):
    yr = int((payload or {}).get("year", year))
    prd = int((payload or {}).get("period", period))
    return svc.calculate_financial_reports(db, yr, prd)
