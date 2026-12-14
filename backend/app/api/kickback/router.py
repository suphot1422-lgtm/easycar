"""
Kickback System FastAPI Router (System 20 — /api/v1/kickback).
Covers all 11 menus: KBP110, KBM110, KBR110, KBP120, KBR120, KBM230, KBM210, KBR210, KBM220, KBR310, KBR320.
"""
import base64
from typing import Any, Dict, Optional
from fastapi import APIRouter, Body, Depends, HTTPException, Query, Response
from sqlalchemy.orm import Session

from app.database import get_db
from app.api.kickback.kb_common import (
    get_kickback_options,
    get_kickback_visibility,
    lookup_customers,
    lookup_gl_accounts,
    lookup_products,
    set_kickback_visibility,
)
from app.api.kickback.kbp110_service import (
    build_kbp110_csv_template,
    get_kbp110_summary,
    import_kbp110_file,
    run_kbp110_sync,
)
from app.api.kickback.kbm110_service import list_kbm110, search_kbm110_vehicles, upsert_kbm110
from app.api.kickback.kbp120_service import execute_kbp120, preview_kbp120
from app.api.kickback.kbm230_service import (
    cancel_kbm230,
    get_kbm230_detail,
    get_kbm230_next_no,
    list_kbm230,
    mark_kbm230_printed,
    save_kbm230,
)
from app.api.kickback.kbm210_service import (
    cancel_kbm210,
    get_kbm210_detail,
    get_kbm210_next_no,
    get_kbm210_print,
    list_kbm210,
    list_open_ar_for_kbm210,
    preview_kbm210_gl,
    save_kbm210,
)
from app.api.kickback.kbm220_service import (
    cancel_kbm220,
    get_kbm220_detail,
    get_kbm220_next_no,
    list_kbm220,
    list_pending_adv_rv,
    preview_kbm220_gl,
    save_kbm220,
)
from app.api.kickback.kbr_reports_service import (
    report_kbr110_120,
    report_kbr210,
    report_kbr310,
    report_kbr320,
)

router = APIRouter(tags=["Kickback (System 20 KBSRC)"])


@router.get("/options")
def api_kickback_options(db: Session = Depends(get_db)):
    return get_kickback_options(db)


@router.get("/visibility")
def api_kickback_get_visibility(company_code: str = Query("99"), db: Session = Depends(get_db)):
    return get_kickback_visibility(db, company_code=company_code)


@router.put("/visibility")
def api_kickback_set_visibility(payload: Dict[str, Any] = Body(...), db: Session = Depends(get_db)):
    return set_kickback_visibility(
        db,
        visible=bool(payload.get("visible", True)),
        company_code=str(payload.get("company_code") or "99"),
    )


@router.get("/lookups/customers")
def api_kb_customers(search: Optional[str] = Query(None), db: Session = Depends(get_db)):
    return {"items": lookup_customers(db, search=search)}


@router.get("/lookups/products")
def api_kb_products(search: Optional[str] = Query(None), db: Session = Depends(get_db)):
    return {"items": lookup_products(db, search=search)}


@router.get("/lookups/gl-accounts")
def api_kb_gl_accounts(company_code: str = Query("99"), search: Optional[str] = Query(None), db: Session = Depends(get_db)):
    return {"items": lookup_gl_accounts(db, company_code=company_code, search=search)}


# ─── Menu 1: KBP110 + KBP999 ─────────────────────────────────────────────────
@router.get("/kbp110/summary")
def api_kbp110_summary(company_code: str = Query("99"), year: Optional[int] = Query(None), period: Optional[int] = Query(None), db: Session = Depends(get_db)):
    return get_kbp110_summary(db, company_code=company_code, year=year, period=period)


@router.get("/kbp110/template")
def api_kbp110_template():
    csv_text = build_kbp110_csv_template()
    return Response(
        content=csv_text.encode("utf-8"),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="kickback_import_template.csv"'},
    )


@router.post("/kbp110/import")
def api_kbp110_import(payload: Dict[str, Any] = Body(...), db: Session = Depends(get_db)):
    b64 = str(payload.get("content_base64") or "")
    if not b64:
        raise HTTPException(status_code=400, detail="ไม่พบข้อมูลไฟล์สำหรับนำเข้า")
    content = base64.b64decode(b64)
    return import_kbp110_file(
        db,
        content,
        str(payload.get("filename") or "upload.csv"),
        default_company=str(payload.get("company_code") or "99"),
        default_year=int(payload["year"]) if payload.get("year") else None,
        default_period=int(payload["period"]) if payload.get("period") else None,
    )


@router.post("/kbp110/sync")
def api_kbp110_sync(payload: Dict[str, Any] = Body(default={}), db: Session = Depends(get_db)):
    return run_kbp110_sync(
        db,
        company_code=str(payload.get("company_code") or "99"),
        year=payload.get("year"),
        period=payload.get("period"),
    )


# ─── Menu 2: KBM110 ──────────────────────────────────────────────────────────
@router.get("/kbm110")
def api_kbm110_list(
    company_code: str = Query("99"),
    branch_code: Optional[str] = Query(None),
    year: Optional[int] = Query(None),
    period: Optional[int] = Query(None),
    doc_code: Optional[str] = Query(None),
    app_status: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=100),
    db: Session = Depends(get_db),
):
    return list_kbm110(db, company_code, branch_code, year, period, doc_code, app_status, search, page, page_size)


@router.post("/kbm110")
def api_kbm110_upsert(payload: Dict[str, Any] = Body(...), db: Session = Depends(get_db)):
    return upsert_kbm110(db, payload)


@router.get("/kbm110/vehicles")
def api_kbm110_vehicles(search: Optional[str] = Query(None), db: Session = Depends(get_db)):
    return {"items": search_kbm110_vehicles(db, search=search)}


# ─── Menu 3 & 5: KBR110 & KBR120 ─────────────────────────────────────────────
@router.get("/kbr110")
def api_kbr110(
    company_code: str = Query("99"), branch_code: Optional[str] = Query(None),
    mm: int = Query(1, ge=1, le=12), yy: int = Query(26),
    sel_type: Optional[str] = Query(None), lang: str = Query("th"),
    db: Session = Depends(get_db),
):
    return report_kbr110_120(db, "before", company_code, branch_code, mm, yy, sel_type, lang)


@router.get("/kbr120")
def api_kbr120(
    company_code: str = Query("99"), branch_code: Optional[str] = Query(None),
    mm: int = Query(1, ge=1, le=12), yy: int = Query(26),
    sel_type: Optional[str] = Query(None), lang: str = Query("th"),
    db: Session = Depends(get_db),
):
    return report_kbr110_120(db, "after", company_code, branch_code, mm, yy, sel_type, lang)


# ─── Menu 4: KBP120 ──────────────────────────────────────────────────────────
@router.post("/kbp120/preview")
def api_kbp120_preview(payload: Dict[str, Any] = Body(...), db: Session = Depends(get_db)):
    return preview_kbp120(
        db,
        company_code=str(payload.get("company_code") or "99"),
        branch_code=payload.get("branch_code"),
        as_date=str(payload.get("as_date") or ""),
        kb_mm=int(payload.get("kb_mm") or 1),
        kb_yy=int(payload.get("kb_yy") or 26),
        sel_type=payload.get("sel_type"),
    )


@router.post("/kbp120/execute")
def api_kbp120_execute(payload: Dict[str, Any] = Body(...), db: Session = Depends(get_db)):
    return execute_kbp120(db, payload)


# ─── Menu 6: KBM230 + KBR230 ─────────────────────────────────────────────────
@router.get("/kbm230")
def api_kbm230_list(
    company_code: str = Query("99"), branch_code: Optional[str] = Query(None),
    dept_code: Optional[str] = Query(None), date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None), status: Optional[str] = Query(None),
    search: Optional[str] = Query(None), page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=100), db: Session = Depends(get_db),
):
    return list_kbm230(db, company_code, branch_code, dept_code, date_from, date_to, status, search, page, page_size)


@router.get("/kbm230/next-no")
def api_kbm230_next(company_code: str = Query("99"), branch_code: str = Query("00"), doc_code: str = Query("112"), doc_date: str = Query(""), db: Session = Depends(get_db)):
    return get_kbm230_next_no(db, company_code, branch_code, doc_code, doc_date)


@router.get("/kbm230/{year}/{cmp}/{brn}/{dcd}/{dno}")
def api_kbm230_detail(year: int, cmp: str, brn: str, dcd: str, dno: int, db: Session = Depends(get_db)):
    return get_kbm230_detail(db, year, cmp, brn, dcd, dno)


@router.post("/kbm230")
def api_kbm230_save(payload: Dict[str, Any] = Body(...), db: Session = Depends(get_db)):
    return save_kbm230(db, payload)


@router.post("/kbm230/{year}/{cmp}/{brn}/{dcd}/{dno}/cancel")
def api_kbm230_cancel(year: int, cmp: str, brn: str, dcd: str, dno: int, db: Session = Depends(get_db)):
    return cancel_kbm230(db, year, cmp, brn, dcd, dno)


@router.post("/kbm230/{year}/{cmp}/{brn}/{dcd}/{dno}/printed")
def api_kbm230_printed(year: int, cmp: str, brn: str, dcd: str, dno: int, db: Session = Depends(get_db)):
    return mark_kbm230_printed(db, year, cmp, brn, dcd, dno)


# ─── Menu 7: KBM210 + KBM211-KBM215 ──────────────────────────────────────────
@router.get("/kbm210")
def api_kbm210_list(
    company_code: str = Query("99"), branch_code: Optional[str] = Query(None),
    date_from: Optional[str] = Query(None), date_to: Optional[str] = Query(None),
    kb_type: Optional[str] = Query(None), status: Optional[str] = Query(None),
    search: Optional[str] = Query(None), page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=100), db: Session = Depends(get_db),
):
    return list_kbm210(db, company_code, branch_code, date_from, date_to, kb_type, status, search, page, page_size)


@router.get("/kbm210/next-no")
def api_kbm210_next(company_code: str = Query("99"), branch_code: str = Query("00"), doc_date: str = Query(""), db: Session = Depends(get_db)):
    return get_kbm210_next_no(db, company_code, branch_code, doc_date)


@router.get("/kbm210/open-ar")
def api_kbm210_open_ar(company_code: str = Query("99"), branch_code: str = Query("00"), customer_code: str = Query(...), kb_type: str = Query("1"), db: Session = Depends(get_db)):
    return {"items": list_open_ar_for_kbm210(db, company_code, branch_code, customer_code, kb_type)}


@router.post("/kbm210/preview-gl")
def api_kbm210_preview_gl(payload: Dict[str, Any] = Body(...), db: Session = Depends(get_db)):
    return preview_kbm210_gl(db, payload)


@router.get("/kbm210/print")
def api_kbm210_print(
    mode: str = Query("single"), year: int = Query(26), company_code: str = Query("99"),
    branch_code: str = Query("00"), doc_no: Optional[int] = Query(None),
    kb_type: Optional[str] = Query(None), date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None), db: Session = Depends(get_db),
):
    return get_kbm210_print(db, mode, year, company_code, branch_code, doc_no, kb_type, date_from, date_to)


@router.get("/kbm210/{year}/{cmp}/{brn}/{dno}")
def api_kbm210_detail(year: int, cmp: str, brn: str, dno: int, db: Session = Depends(get_db)):
    return get_kbm210_detail(db, year, cmp, brn, dno)


@router.post("/kbm210")
def api_kbm210_save(payload: Dict[str, Any] = Body(...), db: Session = Depends(get_db)):
    return save_kbm210(db, payload)


@router.post("/kbm210/{year}/{cmp}/{brn}/{dno}/cancel")
def api_kbm210_cancel(year: int, cmp: str, brn: str, dno: int, db: Session = Depends(get_db)):
    return cancel_kbm210(db, year, cmp, brn, dno)


# ─── Menu 8: KBR210 ──────────────────────────────────────────────────────────
@router.get("/kbr210")
def api_kbr210(
    company_code: Optional[str] = Query("99"), branch_code: Optional[str] = Query(None),
    date_from: str = Query(...), date_to: str = Query(...),
    sel_type: Optional[str] = Query(None), lang: str = Query("th"),
    db: Session = Depends(get_db),
):
    return report_kbr210(db, company_code, branch_code, date_from, date_to, sel_type, lang)


# ─── Menu 9: KBM220 ──────────────────────────────────────────────────────────
@router.get("/kbm220")
def api_kbm220_list(
    company_code: str = Query("99"), branch_code: Optional[str] = Query(None),
    date_from: Optional[str] = Query(None), date_to: Optional[str] = Query(None),
    kb_type: Optional[str] = Query(None), status: Optional[str] = Query(None),
    search: Optional[str] = Query(None), page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=100), db: Session = Depends(get_db),
):
    return list_kbm220(db, company_code, branch_code, date_from, date_to, kb_type, status, search, page, page_size)


@router.get("/kbm220/next-no")
def api_kbm220_next(company_code: str = Query("99"), branch_code: str = Query("00"), doc_date: str = Query(""), db: Session = Depends(get_db)):
    return get_kbm220_next_no(db, company_code, branch_code, doc_date)


@router.get("/kbm220/pending-rv")
def api_kbm220_pending_rv(company_code: str = Query("99"), branch_code: str = Query("00"), customer_code: str = Query(...), kb_type: str = Query("1"), db: Session = Depends(get_db)):
    return {"items": list_pending_adv_rv(db, company_code, branch_code, customer_code, kb_type)}


@router.get("/kbm220/preview-gl")
def api_kbm220_preview_gl(adv_year: int = Query(26), company_code: str = Query("99"), branch_code: str = Query("00"), adv_rv_no: int = Query(...), bank_code: Optional[str] = Query(None), db: Session = Depends(get_db)):
    return preview_kbm220_gl(db, adv_year, company_code, branch_code, adv_rv_no, bank_code)


@router.get("/kbm220/{year}/{cmp}/{brn}/{dno}")
def api_kbm220_detail(year: int, cmp: str, brn: str, dno: int, db: Session = Depends(get_db)):
    return get_kbm220_detail(db, year, cmp, brn, dno)


@router.post("/kbm220")
def api_kbm220_save(payload: Dict[str, Any] = Body(...), db: Session = Depends(get_db)):
    return save_kbm220(db, payload)


@router.post("/kbm220/{year}/{cmp}/{brn}/{dno}/cancel")
def api_kbm220_cancel(year: int, cmp: str, brn: str, dno: int, db: Session = Depends(get_db)):
    return cancel_kbm220(db, year, cmp, brn, dno)


# ─── Menu 10 & 11: KBR310 & KBR320 ───────────────────────────────────────────
@router.get("/kbr310")
def api_kbr310(
    company_code: Optional[str] = Query("99"), branch_code: Optional[str] = Query(None),
    as_date: Optional[str] = Query(None), tran_type: Optional[str] = Query(None),
    receipt_status: str = Query("1"), balance_mode: str = Query("1"),
    lang: str = Query("th"), db: Session = Depends(get_db),
):
    return report_kbr310(db, company_code, branch_code, as_date, tran_type, receipt_status, balance_mode, lang)


@router.get("/kbr320")
def api_kbr320(
    company_code: Optional[str] = Query("99"), branch_code: Optional[str] = Query(None),
    date_from: str = Query(...), date_to: str = Query(...),
    tran_type: Optional[str] = Query(None), lang: str = Query("th"),
    db: Session = Depends(get_db),
):
    return report_kbr320(db, company_code, branch_code, date_from, date_to, tran_type, lang)
