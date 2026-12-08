"""
ICM110C API Router — ขั้นตอนการรับ/เบิก/โอน สินค้าเข้าคลัง
Endpoints under /api/v1/inv/icm110...
"""
from typing import Optional
from fastapi import APIRouter, Body, Depends, Query
from sqlalchemy.orm import Session
from app.database import get_db
from app.api.inventory.icm110c_service import (
    ICM110BatchPrintRequest,
    ICM110CancelRequest,
    ICM110VoucherPayload,
    batch_print_icm110_vouchers,
    cancel_icm110_voucher,
    create_icm110_voucher,
    get_icm110_branches,
    get_icm110_colors,
    get_icm110_movements,
    get_icm110_options,
    get_icm110_products,
    get_icm110_serials,
    get_icm110_stock_balance,
    get_icm110_voucher_detail,
    get_icm110_warehouses,
    list_icm110_vouchers,
    preview_next_icm110_doc_no,
    reprint_icm110_voucher,
    update_icm110_voucher,
)

router = APIRouter(prefix="/api/v1/inv", tags=["Inventory ICM110C"])


@router.get("/icm110/options")
def api_icm110_options(db: Session = Depends(get_db)):
    return get_icm110_options(db)


@router.get("/icm110/lookups/movements")
def api_icm110_movements(
    doc_code: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return get_icm110_movements(db, doc_code)


@router.get("/icm110/lookups/products")
def api_icm110_products(
    search: Optional[str] = Query(None),
    whs: Optional[str] = Query(None),
    company_code: Optional[str] = Query("99"),
    limit: int = Query(120, ge=1, le=500),
    db: Session = Depends(get_db),
):
    return get_icm110_products(db, search=search, whs=whs, company_code=company_code, limit=limit)


@router.get("/icm110/lookups/serials")
def api_icm110_serials(
    search: Optional[str] = Query(None),
    whs: Optional[str] = Query(None),
    company_code: Optional[str] = Query("99"),
    in_stock_only: bool = Query(False),
    limit: int = Query(120, ge=1, le=500),
    db: Session = Depends(get_db),
):
    return get_icm110_serials(
        db, search=search, whs=whs, company_code=company_code, in_stock_only=in_stock_only, limit=limit
    )


@router.get("/icm110/lookups/colors")
def api_icm110_colors(
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return get_icm110_colors(db, search=search)


@router.get("/icm110/lookups/warehouses")
def api_icm110_warehouses(db: Session = Depends(get_db)):
    return get_icm110_warehouses(db)


@router.get("/icm110/lookups/branches")
def api_icm110_branches(
    company: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return get_icm110_branches(db, company=company)


@router.get("/icm110/stock-balance")
def api_icm110_stock_balance(
    company_code: str = Query("99"),
    item_code: str = Query(...),
    color_code: str = Query(""),
    serial_no: str = Query(""),
    whs: str = Query(""),
    db: Session = Depends(get_db),
):
    return get_icm110_stock_balance(
        db, company_code=company_code, item_code=item_code,
        color_code=color_code, serial_no=serial_no, whs=whs,
    )


@router.get("/icm110/next-doc-no")
def api_icm110_next_doc_no(
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    doc_code: str = Query("211"),
    doc_date: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return preview_next_icm110_doc_no(
        db,
        company_code=company_code,
        branch_code=branch_code,
        doc_code=doc_code,
        doc_date=doc_date,
    )


@router.get("/icm110")
def api_list_icm110(
    company_code: Optional[str] = Query("99"),
    branch_code: Optional[str] = Query(None),
    doc_code: Optional[str] = Query("ALL"),
    warehouse: Optional[str] = Query(None),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    period: Optional[str] = Query(None),
    status: Optional[str] = Query("ALL"),
    manage_mode: Optional[str] = Query("ALL"),
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    return list_icm110_vouchers(
        db, company_code=company_code, branch_code=branch_code, doc_code=doc_code,
        warehouse=warehouse, date_from=date_from, date_to=date_to, period=period,
        status=status, manage_mode=manage_mode, search=search, limit=limit, offset=offset,
    )


@router.post("/icm110/batch-print")
def api_batch_print_icm110(
    payload: ICM110BatchPrintRequest,
    db: Session = Depends(get_db),
):
    return batch_print_icm110_vouchers(db, payload)


@router.get("/icm110/{doc_code}/{doc_no}")
def api_get_icm110_detail(
    doc_code: str,
    doc_no: int,
    company_code: Optional[str] = Query("99"),
    branch_code: Optional[str] = Query("00"),
    db: Session = Depends(get_db),
):
    return get_icm110_voucher_detail(
        db, doc_code=doc_code, doc_no=doc_no, company_code=company_code, branch_code=branch_code
    )


@router.post("/icm110")
def api_create_icm110(
    req: ICM110VoucherPayload,
    db: Session = Depends(get_db),
):
    return create_icm110_voucher(db, req)


@router.put("/icm110/{doc_code}/{doc_no}")
def api_update_icm110(
    doc_code: str,
    doc_no: int,
    req: ICM110VoucherPayload,
    db: Session = Depends(get_db),
):
    return update_icm110_voucher(db, doc_code=doc_code, doc_no=doc_no, req=req)


@router.post("/icm110/{doc_code}/{doc_no}/cancel")
@router.delete("/icm110/{doc_code}/{doc_no}")
def api_cancel_icm110(
    doc_code: str,
    doc_no: int,
    company_code: Optional[str] = Query("99"),
    branch_code: Optional[str] = Query("00"),
    body: Optional[ICM110CancelRequest] = Body(default=None),
    db: Session = Depends(get_db),
):
    cmp = (body.company_code if body and body.company_code else company_code) or "99"
    brn = (body.branch_code if body and body.branch_code else branch_code) or "00"
    return cancel_icm110_voucher(db, doc_code=doc_code, doc_no=doc_no, company_code=cmp, branch_code=brn)


@router.post("/icm110/{doc_code}/{doc_no}/reprint")
def api_reprint_icm110(
    doc_code: str,
    doc_no: int,
    company_code: Optional[str] = Query("99"),
    branch_code: Optional[str] = Query("00"),
    db: Session = Depends(get_db),
):
    return reprint_icm110_voucher(
        db, doc_code=doc_code, doc_no=doc_no, company_code=company_code or "99", branch_code=branch_code or "00"
    )
