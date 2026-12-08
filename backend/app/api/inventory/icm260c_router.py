"""
ICM260C Router — ขั้นตอนการโอนรับสินค้า ระหว่างสาขา
Exposes /api/v1/inv/icm260* endpoints cleanly isolated from inv.py.
"""
from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from app.database import get_db
from app.api.inventory.icm260c_service import (
    ICM260SaveRequest,
    cancel_icm260_voucher,
    create_icm260_voucher,
    get_icm260_detail,
    get_icm260_options,
    get_next_icm260_doc_no,
    list_icm260_vouchers,
    lookup_chassis_gd2_detail,
    lookup_pending_gd2,
    reprint_icm260_voucher,
    update_icm260_voucher,
)

router = APIRouter(prefix="/api/v1/inv", tags=["Inventory ICM260C"])


@router.get("/icm260/options")
def api_icm260_options(db: Session = Depends(get_db)):
    return get_icm260_options(db)


@router.get("/icm260/pending-gd2")
def api_icm260_pending_gd2(
    company_code: Optional[str] = Query(None),
    to_whs: Optional[str] = Query(None),
    q: Optional[str] = Query(None),
    limit: int = Query(100, ge=1, le=500),
    db: Session = Depends(get_db),
):
    return {"items": lookup_pending_gd2(db, company_code=company_code, to_whs=to_whs, q=q, limit=limit)}


@router.get("/icm260/chassis-gd2/{frame_no}")
def api_icm260_chassis_gd2(
    frame_no: str,
    company_code: str = Query("99"),
    to_whs: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return lookup_chassis_gd2_detail(db, frame_no=frame_no, company_code=company_code, to_whs=to_whs)


@router.get("/icm260/next-doc-no")
def api_icm260_next_doc_no(
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    doc_code: str = Query("221"),
    doc_date: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return get_next_icm260_doc_no(db, company_code=company_code, branch_code=branch_code, doc_code=doc_code, doc_date=doc_date)


@router.get("/icm260")
def api_list_icm260(
    company_code: Optional[str] = Query(None),
    branch_code: Optional[str] = Query(None),
    gl_period: Optional[str] = Query(None),
    doc_code: Optional[str] = Query("ALL"),
    from_whs: Optional[str] = Query(None),
    to_whs: Optional[str] = Query(None),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    status: Optional[str] = Query("ALL"),
    action_mode: Optional[str] = Query("ALL"),
    search: Optional[str] = Query(None),
    q: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    return list_icm260_vouchers(
        db,
        company_code=company_code,
        branch_code=branch_code,
        gl_period=gl_period,
        doc_code=doc_code,
        from_whs=from_whs,
        to_whs=to_whs,
        date_from=date_from,
        date_to=date_to,
        status=status,
        action_mode=action_mode,
        search=search or q,
        limit=limit,
        offset=offset,
    )


@router.get("/icm260/{doc_code}/{doc_no}")
def api_get_icm260_detail(
    doc_code: str,
    doc_no: int,
    company_code: Optional[str] = Query(None),
    branch_code: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return get_icm260_detail(db, doc_code=doc_code, doc_no=doc_no, company_code=company_code, branch_code=branch_code)


@router.post("/icm260")
def api_create_icm260(req: ICM260SaveRequest, db: Session = Depends(get_db)):
    return create_icm260_voucher(db, req)


@router.put("/icm260/{doc_code}/{doc_no}")
def api_update_icm260(doc_code: str, doc_no: int, req: ICM260SaveRequest, db: Session = Depends(get_db)):
    return update_icm260_voucher(db, doc_code=doc_code, doc_no=doc_no, req=req)


@router.delete("/icm260/{doc_code}/{doc_no}")
@router.post("/icm260/{doc_code}/{doc_no}/cancel")
def api_cancel_icm260(
    doc_code: str,
    doc_no: int,
    company_code: Optional[str] = Query(None),
    branch_code: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return cancel_icm260_voucher(db, doc_code=doc_code, doc_no=doc_no, company_code=company_code, branch_code=branch_code)


@router.post("/icm260/{doc_code}/{doc_no}/reprint")
def api_reprint_icm260(
    doc_code: str,
    doc_no: int,
    company_code: Optional[str] = Query(None),
    branch_code: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return reprint_icm260_voucher(db, doc_code=doc_code, doc_no=doc_no, company_code=company_code, branch_code=branch_code)
