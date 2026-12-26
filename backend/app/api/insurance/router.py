"""
Insurance Renewal Tracking System Router (PMTSRC)
Endpoints mounted at /api/v1/insurance and /api/insurance
"""
from typing import Any, Dict, Optional
from fastapi import APIRouter, Body, Depends, Query
from sqlalchemy.orm import Session
from app.database import get_db
from .pmm130_service import (
    delete_pmm130_detail,
    delete_pmm130_header,
    list_pmm130_details,
    list_pmm130_headers,
    lookup_pmm130_branches,
    lookup_pmm130_insurers,
    save_pmm130_detail,
    save_pmm130_header,
)
from .pmm110_service import (
    get_pmm110_lookups,
    list_pmm110_renewals,
    save_pmm110_renewal,
)
from .pmm120_service import (
    cancel_pmm120_receipt,
    get_pmm120_lookups,
    list_pmm120_open_receivables,
    list_pmm120_receipts,
    save_pmm120_receipt,
)
from .pmr_reports_service import (
    get_pmr110_report,
    get_pmr120_report,
    get_pmr130_report,
    get_pmr140_report,
    get_pmr150_report,
)

router = APIRouter()


# ─── PMM130: กำหนดส่วนลดบริษัทประกัน / ชื่อค่าบริการ (PAYCDE) ───────────────────
@router.get("/pmm130/headers")
def api_pmm130_headers(search: Optional[str] = Query(None), db: Session = Depends(get_db)):
    return list_pmm130_headers(db, search=search)


@router.post("/pmm130/headers")
def api_pmm130_save_header(payload: Dict[str, Any] = Body(...), db: Session = Depends(get_db)):
    return save_pmm130_header(db, payload)


@router.delete("/pmm130/headers/{branch_code}")
def api_pmm130_delete_header(branch_code: str, db: Session = Depends(get_db)):
    return delete_pmm130_header(db, branch_code)


@router.get("/pmm130/details/{branch_code}")
def api_pmm130_details(branch_code: str, search: Optional[str] = Query(None), db: Session = Depends(get_db)):
    return list_pmm130_details(db, branch_code, search=search)


@router.post("/pmm130/details/{branch_code}")
def api_pmm130_save_detail(branch_code: str, payload: Dict[str, Any] = Body(...), db: Session = Depends(get_db)):
    return save_pmm130_detail(db, branch_code, payload)


@router.delete("/pmm130/details/{branch_code}/{seq_code}")
def api_pmm130_delete_detail(
    branch_code: str, seq_code: str, seq_no: int = Query(0), db: Session = Depends(get_db)
):
    return delete_pmm130_detail(db, branch_code, seq_code, seq_no=seq_no)


@router.get("/pmm130/lookups/branches")
def api_pmm130_lookup_branches(search: Optional[str] = Query(None), db: Session = Depends(get_db)):
    return {"items": lookup_pmm130_branches(db, search=search)}


@router.get("/pmm130/lookups/insurers")
def api_pmm130_lookup_insurers(search: Optional[str] = Query(None), db: Session = Depends(get_db)):
    return {"items": lookup_pmm130_insurers(db, search=search)}


# ─── PMM110: สถานะต่อประกัน ปีถัดไป (BIKPMT + BIKAM4 + BIKNB1) ─────────────────
@router.get("/pmm110/lookups")
def api_pmm110_lookups(db: Session = Depends(get_db)):
    return get_pmm110_lookups(db)


@router.get("/pmm110/renewals")
def api_pmm110_list(
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    sale_month: Optional[int] = Query(None),
    sale_year: Optional[int] = Query(None),
    track_year: Optional[int] = Query(None),
    search: Optional[str] = Query(None),
    status_filter: Optional[str] = Query("ALL"),
    auto_sync: bool = Query(False),
    db: Session = Depends(get_db),
):
    return list_pmm110_renewals(
        db, company_code=company_code, branch_code=branch_code,
        sale_month=sale_month, sale_year=sale_year, track_year=track_year,
        search=search, status_filter=status_filter, auto_sync=auto_sync,
    )


@router.post("/pmm110/renewals")
def api_pmm110_save(payload: Dict[str, Any] = Body(...), db: Session = Depends(get_db)):
    return save_pmm110_renewal(db, payload)


# ─── PMM120: รับเงินค่าต่อประกันปีถัดไป (BIKRT4 + BIKAM4 + BIKPMT) ──────────────
@router.get("/pmm120/lookups")
def api_pmm120_lookups(db: Session = Depends(get_db)):
    return get_pmm120_lookups(db)


@router.get("/pmm120/receipts")
def api_pmm120_list(
    company_code: str = Query("88"),
    branch_code: str = Query("ALL"),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    status: str = Query("ALL"),
    search: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=100),
    db: Session = Depends(get_db),
):
    return list_pmm120_receipts(
        db, company_code=company_code, branch_code=branch_code,
        from_date=from_date, to_date=to_date, status=status,
        search=search, page=page, limit=limit,
    )


@router.get("/pmm120/receivables")
def api_pmm120_receivables(
    customer_code: str = Query(...),
    company_code: str = Query("88"),
    branch_code: str = Query("00"),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return {"items": list_pmm120_open_receivables(db, customer_code=customer_code, company_code=company_code, branch_code=branch_code, search=search)}


@router.post("/pmm120/receipts")
def api_pmm120_save(payload: Dict[str, Any] = Body(...), db: Session = Depends(get_db)):
    return save_pmm120_receipt(db, payload)


@router.post("/pmm120/receipts/{doc_no}/cancel")
def api_pmm120_cancel(
    doc_no: int,
    company_code: str = Query("88"),
    branch_code: str = Query("00"),
    doc_year: int = Query(26),
    db: Session = Depends(get_db),
):
    return cancel_pmm120_receipt(db, doc_no=doc_no, company_code=company_code, branch_code=branch_code, doc_year=doc_year)


# ─── PMR110-PMR150 & PMQ110: รายงานและสอบถาม ────────────────────────────────────
@router.get("/pmr110")
def api_pmr110(
    company_code: str = Query("99"),
    branch_code: str = Query("ALL"),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return get_pmr110_report(db, company_code=company_code, branch_code=branch_code, from_date=from_date, to_date=to_date, search=search)


@router.get("/pmr120")
@router.get("/pmq110")
def api_pmr120_or_pmq110(
    company_code: str = Query("99"),
    branch_code: str = Query("ALL"),
    sale_month: Optional[int] = Query(None),
    sale_year: Optional[int] = Query(None),
    track_year: Optional[int] = Query(None),
    status_filter: str = Query("ALL"),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return get_pmr120_report(
        db, company_code=company_code, branch_code=branch_code,
        sale_month=sale_month, sale_year=sale_year, track_year=track_year,
        status_filter=status_filter, search=search,
    )


@router.get("/pmr130")
def api_pmr130(
    company_code: str = Query("88"),
    branch_code: str = Query("ALL"),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return get_pmr130_report(db, company_code=company_code, branch_code=branch_code, from_date=from_date, to_date=to_date, search=search)


@router.get("/pmr140")
def api_pmr140(
    company_code: str = Query("88"),
    branch_code: str = Query("ALL"),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return get_pmr140_report(db, company_code=company_code, branch_code=branch_code, from_date=from_date, to_date=to_date, search=search)


@router.get("/pmr150")
def api_pmr150(
    company_code: str = Query("88"),
    branch_code: str = Query("ALL"),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return get_pmr150_report(db, company_code=company_code, branch_code=branch_code, from_date=from_date, to_date=to_date, search=search)
