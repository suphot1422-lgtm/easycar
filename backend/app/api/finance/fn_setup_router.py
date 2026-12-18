"""
Finance Category 1 Setup Router (FNM110-150, FNR110-130)
"""
from typing import Any, Dict, List, Optional, Union
from fastapi import APIRouter, Body, Depends, Query
from sqlalchemy.orm import Session
from app.database import get_db
from . import fn_setup_service as svc

router = APIRouter()


@router.get("/setup/report-headers")
def get_setup_report_headers(db: Session = Depends(get_db)):
    return svc.list_report_headers(db)


@router.post("/setup/report-headers")
def post_setup_report_header(payload: Dict[str, Any], db: Session = Depends(get_db)):
    return svc.save_report_header(db, payload)


@router.get("/setup/report-desc/{report_code}")
def get_setup_report_desc(report_code: str, db: Session = Depends(get_db)):
    return svc.get_report_product_desc(db, report_code)


@router.post("/setup/report-desc/{report_code}")
def post_setup_report_desc(report_code: str, payload: Dict[str, Any], db: Session = Depends(get_db)):
    return svc.save_report_product_desc(db, report_code, payload)


@router.get("/setup/lines")
def get_setup_lines(
    report_code: str = Query("01"),
    layout_code: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return svc.list_setup_lines(db, report_code, layout_code)


@router.post("/setup/lines")
def post_setup_line(
    item: Dict[str, Any],
    report_code: str = Query("01"),
    db: Session = Depends(get_db),
):
    return svc.save_setup_line(db, report_code, item)


@router.delete("/setup/lines/{line_no}")
def delete_setup_line(
    line_no: int,
    report_code: str = Query("01"),
    db: Session = Depends(get_db),
):
    return svc.delete_setup_line(db, report_code, line_no)


@router.get("/setup/accounts")
def get_setup_accounts(
    report_code: str = Query("01"),
    layout_code: Optional[str] = Query(None),
    line_no: Optional[int] = Query(None),
    company_code: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return svc.list_setup_accounts(db, report_code, layout_code, line_no, company_code)


@router.post("/setup/accounts")
def post_setup_account(
    item: Dict[str, Any],
    report_code: str = Query("01"),
    db: Session = Depends(get_db),
):
    return svc.save_setup_account(db, report_code, item)


@router.delete("/setup/accounts/{line_no}")
def delete_setup_account_by_line(
    line_no: int,
    report_code: str = Query("01"),
    layout_code: Optional[str] = Query(None),
    seq_no: Optional[int] = Query(None),
    db: Session = Depends(get_db),
):
    return svc.delete_setup_account(db, report_code, line_no, layout_code, seq_no)


@router.delete("/setup/accounts")
def delete_setup_account_query(
    report_code: str = Query(...),
    line_no: int = Query(...),
    layout_code: Optional[str] = Query(None),
    seq_no: Optional[int] = Query(None),
    db: Session = Depends(get_db),
):
    return svc.delete_setup_account(db, report_code, line_no, layout_code, seq_no)


@router.get("/setup/formulas")
def get_setup_formulas(
    report_code: str = Query("01"),
    layout_code: Optional[str] = Query(None),
    line_no: Optional[int] = Query(None),
    db: Session = Depends(get_db),
):
    return svc.list_setup_formulas(db, report_code, layout_code, line_no)


@router.post("/setup/formulas")
def post_setup_formula(
    item: Dict[str, Any],
    report_code: str = Query("01"),
    db: Session = Depends(get_db),
):
    return svc.save_setup_formula(db, report_code, item)


@router.delete("/setup/formulas/{line_no}")
def delete_setup_formula_by_line(
    line_no: int,
    report_code: str = Query("01"),
    layout_code: Optional[str] = Query(None),
    seq_no: Optional[int] = Query(None),
    db: Session = Depends(get_db),
):
    return svc.delete_setup_formula(db, report_code, line_no, layout_code, seq_no)


@router.delete("/setup/formulas")
def delete_setup_formula_query(
    report_code: str = Query(...),
    line_no: int = Query(...),
    layout_code: Optional[str] = Query(None),
    seq_no: Optional[int] = Query(None),
    db: Session = Depends(get_db),
):
    return svc.delete_setup_formula(db, report_code, line_no, layout_code, seq_no)


@router.post("/setup/copy-report")
def post_copy_setup_report(
    from_report: Optional[str] = Query(None),
    to_report: Optional[str] = Query(None),
    to_layout: Optional[str] = Query(None),
    payload: Optional[Dict[str, Any]] = Body(None),
    db: Session = Depends(get_db),
):
    src = (payload or {}).get("from_report") if payload else from_report
    dst = (payload or {}).get("to_report") if payload else to_report
    lay = (payload or {}).get("to_layout") if payload else to_layout
    return svc.copy_setup_report(db, str(src or ""), str(dst or ""), lay)


@router.post("/setup/copy-product-desc")
def post_copy_product_desc(
    from_report: Optional[str] = Query(None),
    to_report: Optional[str] = Query(None),
    payload: Optional[Dict[str, Any]] = Body(None),
    db: Session = Depends(get_db),
):
    src = (payload or {}).get("from_report") if payload else from_report
    dst = (payload or {}).get("to_report") if payload else to_report
    return svc.copy_product_desc(db, str(src or ""), str(dst or ""))


@router.delete("/setup/cancel-report/{report_code}")
def delete_cancel_report(report_code: str, db: Session = Depends(get_db)):
    return svc.cancel_report(db, report_code)


@router.get("/setup/allocations")
def get_setup_allocations(
    company_code: Optional[str] = Query("99"),
    account_code: Optional[str] = Query(None),
    from_org: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return svc.list_allocations(db, company_code, account_code, from_org)


@router.post("/setup/allocations")
def post_setup_allocations(
    payload: Union[Dict[str, Any], List[Dict[str, Any]]],
    company_code: str = Query("99"),
    db: Session = Depends(get_db),
):
    return svc.save_allocations(db, payload, company_code)


@router.delete("/setup/allocations/{dept_code}")
def delete_setup_allocation_by_path(
    dept_code: str,
    account_code: Optional[str] = Query(None),
    from_org: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return svc.delete_allocation(db, dept_code, account_code, from_org)


@router.delete("/setup/allocations")
def delete_setup_allocation_query(
    to_org: str = Query(...),
    account_code: Optional[str] = Query(None),
    from_org: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return svc.delete_allocation(db, to_org, account_code, from_org)


@router.get("/setup/reports/fnr110")
def get_fnr110(report_code: Optional[str] = Query(None), db: Session = Depends(get_db)):
    return svc.get_fnr110_report(db, report_code)


@router.get("/setup/reports/fnr120")
def get_fnr120(report_code: Optional[str] = Query(None), db: Session = Depends(get_db)):
    return svc.get_fnr120_report(db, report_code)


@router.get("/setup/reports/fnr130")
def get_fnr130(report_code: Optional[str] = Query(None), db: Session = Depends(get_db)):
    return svc.get_fnr130_report(db, report_code)
