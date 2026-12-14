"""
Service Center FastAPI Router (System 18 — /api/v1/service-center).
Covers all 15 menus: MRM110/120, MRM130, MRM210-260, MRP110-140, MRR210-230.
"""
from typing import Any, Dict, Optional
from fastapi import APIRouter, Body, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.api.service_center.service_common import get_service_options
from app.api.service_center.mrm110_service import (
    list_customer_mappings, list_vendor_mappings, search_obss_customers,
    search_obss_vendors, upsert_customer_mapping, upsert_vendor_mapping,
)
from app.api.service_center.mrm130_service import (
    cancel_receipt, create_receipt, get_receipt_detail,
    list_receipts, preview_next_receipt_no,
)
from app.api.service_center.mrm210_service import list_mirai_vouchers, upsert_mirai_voucher
from app.api.service_center.mrm250_service import apply_credit_note_match, list_customer_matching_data
from app.api.service_center.mrp_service import (
    process_mrp110, process_mrp120, process_mrp130, process_mrp140,
)
from app.api.service_center.mrr_service import (
    list_mrr210_daily_receipts, list_mrr220_ap_vouchers, list_mrr230_service_costing,
)

router = APIRouter(tags=["Service Center (System 18 SERVSRC)"])


@router.get("/options")
def api_service_options(db: Session = Depends(get_db)):
    return get_service_options(db)


# ─── MRM110 / MRM120: Mapping Vendor & Customer ───────────────────────────────
@router.get("/mrm110/vendors")
def api_mrm110_vendors(mapping_type: Optional[str] = Query(None), status: Optional[str] = Query(None), search: Optional[str] = Query(None), db: Session = Depends(get_db)):
    return list_vendor_mappings(db, mapping_type=mapping_type, status=status, search=search)


@router.post("/mrm110/vendors")
def api_mrm110_upsert_vendor(payload: Dict[str, Any] = Body(...), db: Session = Depends(get_db)):
    return upsert_vendor_mapping(db, mapping_type=payload.get("mapping_type", "P"), mirai_code=payload.get("mirai_code", ""), obss_code=payload.get("obss_code", ""), status=payload.get("status", "A"))


@router.get("/mrm110/obss-vendors")
def api_mrm110_obss_vendors(search: Optional[str] = Query(None), db: Session = Depends(get_db)):
    return search_obss_vendors(db, search=search)


@router.get("/mrm110/customers")
def api_mrm110_customers(mapping_type: Optional[str] = Query(None), status: Optional[str] = Query(None), search: Optional[str] = Query(None), db: Session = Depends(get_db)):
    return list_customer_mappings(db, mapping_type=mapping_type, status=status, search=search)


@router.post("/mrm110/customers")
def api_mrm110_upsert_customer(payload: Dict[str, Any] = Body(...), db: Session = Depends(get_db)):
    return upsert_customer_mapping(db, mapping_type=payload.get("mapping_type", "P"), mirai_code=payload.get("mirai_code", ""), obss_code=payload.get("obss_code", ""), status=payload.get("status", "A"))


@router.get("/mrm110/obss-customers")
def api_mrm110_obss_customers(search: Optional[str] = Query(None), db: Session = Depends(get_db)):
    return search_obss_customers(db, search=search)


# ─── MRM130 (414) & MRM260 (415): Deposit & Other Receipts ───────────────────
@router.get("/mrm130")
def api_mrm130_list(company_code: Optional[str] = Query(None), branch_code: Optional[str] = Query(None), date_from: Optional[str] = Query(None), date_to: Optional[str] = Query(None), status: Optional[str] = Query(None), search: Optional[str] = Query(None), db: Session = Depends(get_db)):
    return list_receipts(db, doc_code="414", company_code=company_code, branch_code=branch_code, date_from=date_from, date_to=date_to, status=status, search=search)


@router.get("/mrm130/next-no")
def api_mrm130_next_no(company_code: str = Query("99"), branch_code: str = Query("00"), receipt_date: str = Query(""), db: Session = Depends(get_db)):
    return preview_next_receipt_no(db, doc_code="414", company_code=company_code, branch_code=branch_code, receipt_date=receipt_date)


@router.get("/mrm130/{year}/{company_code}/{branch_code}/{receipt_no}")
def api_mrm130_detail(year: int, company_code: str, branch_code: str, receipt_no: int, db: Session = Depends(get_db)):
    return get_receipt_detail(db, doc_code="414", year=year, company_code=company_code, branch_code=branch_code, receipt_no=receipt_no)


@router.post("/mrm130")
def api_mrm130_create(payload: Dict[str, Any] = Body(...), db: Session = Depends(get_db)):
    return create_receipt(db, doc_code="414", payload=payload)


@router.post("/mrm130/{year}/{company_code}/{branch_code}/{receipt_no}/cancel")
def api_mrm130_cancel(year: int, company_code: str, branch_code: str, receipt_no: int, db: Session = Depends(get_db)):
    return cancel_receipt(db, doc_code="414", year=year, company_code=company_code, branch_code=branch_code, receipt_no=receipt_no)


@router.get("/mrm260")
def api_mrm260_list(company_code: Optional[str] = Query("88"), branch_code: Optional[str] = Query(None), date_from: Optional[str] = Query(None), date_to: Optional[str] = Query(None), status: Optional[str] = Query(None), search: Optional[str] = Query(None), db: Session = Depends(get_db)):
    return list_receipts(db, doc_code="415", company_code=company_code, branch_code=branch_code, date_from=date_from, date_to=date_to, status=status, search=search)


@router.get("/mrm260/next-no")
def api_mrm260_next_no(branch_code: str = Query("00"), receipt_date: str = Query(""), db: Session = Depends(get_db)):
    return preview_next_receipt_no(db, doc_code="415", company_code="88", branch_code=branch_code, receipt_date=receipt_date)


@router.get("/mrm260/{year}/{company_code}/{branch_code}/{receipt_no}")
def api_mrm260_detail(year: int, company_code: str, branch_code: str, receipt_no: int, db: Session = Depends(get_db)):
    return get_receipt_detail(db, doc_code="415", year=year, company_code=company_code, branch_code=branch_code, receipt_no=receipt_no)


@router.post("/mrm260")
def api_mrm260_create(payload: Dict[str, Any] = Body(...), db: Session = Depends(get_db)):
    return create_receipt(db, doc_code="415", payload=payload)


@router.post("/mrm260/{year}/{company_code}/{branch_code}/{receipt_no}/cancel")
def api_mrm260_cancel(year: int, company_code: str, branch_code: str, receipt_no: int, db: Session = Depends(get_db)):
    return cancel_receipt(db, doc_code="415", year=year, company_code=company_code, branch_code=branch_code, receipt_no=receipt_no)


# ─── MRM250: Advance Credit Note Matching ────────────────────────────────────
@router.get("/mrm250")
def api_mrm250_list(company_code: str = Query("99"), branch_code: str = Query("00"), customer_code: Optional[str] = Query(None), db: Session = Depends(get_db)):
    return list_customer_matching_data(db, company_code=company_code, branch_code=branch_code, customer_code=customer_code)


@router.post("/mrm250/match")
def api_mrm250_match(payload: Dict[str, Any] = Body(...), db: Session = Depends(get_db)):
    return apply_credit_note_match(db, payload=payload)


# ─── MRP110-MRP140: Processing (Preview & Commit) ─────────────────────────────
@router.post("/mrp110")
def api_mrp110(payload: Dict[str, Any] = Body(...), db: Session = Depends(get_db)):
    return process_mrp110(
        db, company_code=payload.get("company_code", "99"), branch_code=payload.get("branch_code"),
        doc_date=payload.get("doc_date", ""), select=payload.get("select", "ALL"),
        preview=bool(payload.get("preview", True)), user_id=payload.get("user_id", "ADMIN"),
    )


@router.post("/mrp120")
def api_mrp120(payload: Dict[str, Any] = Body(...), db: Session = Depends(get_db)):
    return process_mrp120(
        db, company_code=payload.get("company_code", "99"), branch_code=payload.get("branch_code"),
        month_year=payload.get("month_year", ""), select=payload.get("select", "ALL"),
        preview=bool(payload.get("preview", True)), user_id=payload.get("user_id", "ADMIN"),
    )


@router.post("/mrp130")
def api_mrp130(payload: Dict[str, Any] = Body(...), db: Session = Depends(get_db)):
    return process_mrp130(
        db, company_code=payload.get("company_code", "99"), branch_code=payload.get("branch_code"),
        month_year=payload.get("month_year", ""), select=payload.get("select", "ALL"),
        update_gl=bool(payload.get("update_gl", False)),
        preview=bool(payload.get("preview", True)), user_id=payload.get("user_id", "ADMIN"),
    )


@router.post("/mrp140")
def api_mrp140(payload: Dict[str, Any] = Body(...), db: Session = Depends(get_db)):
    return process_mrp140(
        db, company_code=payload.get("company_code", "99"), branch_code=payload.get("branch_code"),
        month_year=payload.get("month_year", ""),
        preview=bool(payload.get("preview", True)), user_id=payload.get("user_id", "ADMIN"),
    )


# ─── MRR210-MRR230: Reports ───────────────────────────────────────────────────
@router.get("/mrr210")
def api_mrr210(company_code: Optional[str] = Query("99"), branch_code: Optional[str] = Query(None), date_from: Optional[str] = Query(None), date_to: Optional[str] = Query(None), select: str = Query("1"), search: Optional[str] = Query(None), db: Session = Depends(get_db)):
    return list_mrr210_daily_receipts(db, company_code=company_code, branch_code=branch_code, date_from=date_from, date_to=date_to, select=select, search=search)


@router.get("/mrr220")
def api_mrr220(company_code: Optional[str] = Query("99"), branch_code: Optional[str] = Query(None), date_from: Optional[str] = Query(None), date_to: Optional[str] = Query(None), select: str = Query("1"), search: Optional[str] = Query(None), db: Session = Depends(get_db)):
    return list_mrr220_ap_vouchers(db, company_code=company_code, branch_code=branch_code, date_from=date_from, date_to=date_to, select=select, search=search)


@router.get("/mrr230")
def api_mrr230(company_code: Optional[str] = Query("99"), branch_code: Optional[str] = Query(None), month_year: Optional[str] = Query(None), select: str = Query("ALL"), search: Optional[str] = Query(None), db: Session = Depends(get_db)):
    return list_mrr230_service_costing(db, company_code=company_code, branch_code=branch_code, month_year=month_year, select=select, search=search)


# ─── MRM210-MRM240: Mirai Daily Voucher Maintenance (declared AFTER fixed paths) ─
@router.get("/{prog}")
def api_mirai_voucher_list(prog: str, company_code: str = Query("99"), branch_code: str = Query("00"), date_from: Optional[str] = Query(None), date_to: Optional[str] = Query(None), sale_type: str = Query("1"), search: Optional[str] = Query(None), db: Session = Depends(get_db)):
    if prog not in ("mrm210", "mrm220", "mrm230", "mrm240"):
        raise HTTPException(status_code=404, detail="Not Found")
    return list_mirai_vouchers(db, prog=prog, company_code=company_code, branch_code=branch_code, date_from=date_from, date_to=date_to, sale_type=sale_type, search=search)


@router.post("/{prog}")
def api_mirai_voucher_upsert(prog: str, payload: Dict[str, Any] = Body(...), db: Session = Depends(get_db)):
    if prog not in ("mrm210", "mrm220", "mrm230", "mrm240"):
        raise HTTPException(status_code=404, detail="Not Found")
    return upsert_mirai_voucher(db, prog=prog, payload=payload)
