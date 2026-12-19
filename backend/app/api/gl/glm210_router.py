"""
GLM210 Daily Journal Voucher Router (บันทึกการลงบัญชีประจำวัน)
Mounted under `/api/v1/gl` (and `/api/gl`) by `backend/app/api/gl/gl.py`.
Includes full GLM210 endpoints plus legacy route-parity endpoints
(`/daily-transactions`, `/journals`, `/vouchers/*`).
"""
from typing import Any, Dict, List, Optional, Union
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database import get_db
from app.api.gl.glm210_service import (
    cancel_glm210_voucher,
    create_glm210_voucher,
    get_glm210_meta,
    get_glm210_template,
    get_glm210_voucher_detail,
    get_universal_voucher_legacy,
    list_daily_transactions_legacy,
    list_glm210_vouchers,
    list_journal_vouchers_legacy,
    update_glm210_voucher,
)
from app.api.gl.glm210_subledger_service import (
    check_subledger_duplicate,
    get_subledger_meta,
    get_subledger_partner_info,
)
from app.api.gl.glm210_asset_service import (
    list_asset_subtypes,
    list_undisposed_assets,
)
from app.api.gl.glm210_wht_service import preview_next_wht_no
from app.api.gl.glm210_prepaid_service import auto_post_due_prepaid_vouchers

router = APIRouter()


class Glm210LinePayload(BaseModel):
    seq_no: Optional[int] = None
    prefix_code: str = "0000"
    account_code: str = ""
    full_account_code: Optional[str] = None
    narration: Optional[str] = ""
    cheque_no: Optional[str] = ""
    debit: float = 0.0
    credit: float = 0.0
    debit_credit: Optional[str] = None
    amount: Optional[float] = None
    status: Optional[str] = "A"
    link_type: Optional[str] = "N"
    ref_code: Optional[str] = ""
    ref_doc_code: Optional[str] = ""
    ref_doc_no: Optional[str] = ""
    ref_seq_no: Optional[int] = 0
    ref_date: Optional[Union[str, int]] = None
    ref_date_formatted: Optional[str] = None
    sub_ledger: Optional[Dict[str, Any]] = None


class Glm210VoucherPayload(BaseModel):
    company_code: str = "99"
    branch_code: str = "00"
    doc_code: str
    doc_no: Optional[int] = 0
    year: Optional[int] = None
    period: Optional[int] = None
    doc_date: Union[str, int]
    batch_no: Optional[int] = 0
    batch_amount: Optional[float] = 0.0
    narration: Optional[str] = ""
    ref_code: Optional[str] = ""
    user_id: Optional[str] = "WEBUSER"
    lines: List[Glm210LinePayload]
    sub_ledger: Optional[Union[Dict[str, Any], List[Dict[str, Any]]]] = None


class LegacyJournalLineItem(BaseModel):
    account_code: str
    debit_credit: str
    amount: float
    prefix_code: Optional[str] = "0000"
    narration: Optional[str] = ""
    cheque_no: Optional[str] = ""


class LegacyJournalVoucherCreate(BaseModel):
    doc_code: str = "JV"
    doc_no: int = 0
    doc_date: Union[int, str]
    company_code: str = "99"
    branch_code: str = "00"
    year: Optional[int] = None
    period: Optional[int] = None
    batch_no: Optional[int] = 0
    batch_amount: Optional[float] = 0.0
    narration: Optional[str] = ""
    lines: List[LegacyJournalLineItem]


# ─── GLM210 Primary Endpoints ─────────────────────────────────────────────────
@router.get("/glm210/meta")
def api_glm210_meta(
    company_code: str = Query("99"),
    db: Session = Depends(get_db),
):
    return get_glm210_meta(db, company_code)


@router.get("/glm210/subledger/meta")
def api_glm210_subledger_meta(
    company_code: str = Query("99"),
    db: Session = Depends(get_db),
):
    return get_subledger_meta(db, company_code)


@router.get("/glm210/subledger/partner-info")
def api_glm210_subledger_partner_info(
    kind: str = Query(..., pattern="^(vendor|customer)$"),
    code: str = Query(...),
    company_code: str = Query("99"),
    db: Session = Depends(get_db),
):
    return get_subledger_partner_info(db, kind, code, company_code)


@router.get("/glm210/subledger/check-duplicate")
def api_glm210_subledger_check_duplicate(
    link_type: str = Query(..., pattern="^[12]$"),
    doc_type: str = Query("1"),
    vat_doc_type: str = Query("1"),
    year: int = Query(26),
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    line_branch_code: str = Query(""),
    partner_code: str = Query(""),
    tax_invoice_no: str = Query(""),
    exclude_doc_code: str = Query(""),
    exclude_doc_no: int = Query(0),
    db: Session = Depends(get_db),
):
    return check_subledger_duplicate(
        db=db,
        link_type=link_type,
        doc_type=doc_type,
        vat_doc_type=vat_doc_type,
        year=year,
        company_code=company_code,
        branch_code=branch_code,
        line_branch_code=line_branch_code,
        partner_code=partner_code,
        tax_invoice_no=tax_invoice_no,
        exclude_doc_code=exclude_doc_code,
        exclude_doc_no=exclude_doc_no,
    )


@router.get("/glm210/subledger/asset-subtypes")
def api_glm210_asset_subtypes(
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    asset_group: str = Query(""),
    search: str = Query(""),
    db: Session = Depends(get_db),
):
    return list_asset_subtypes(db, company_code, branch_code, asset_group, search)


@router.get("/glm210/subledger/undisposed-assets")
def api_glm210_undisposed_assets(
    company_code: str = Query("99"),
    branch_code: str = Query(""),
    asset_group: str = Query(""),
    dispose_date: str = Query(""),
    search: str = Query(""),
    db: Session = Depends(get_db),
):
    return list_undisposed_assets(db, company_code, branch_code, asset_group, dispose_date, search)


@router.get("/glm210/subledger/wht-next-no")
def api_glm210_wht_next_no(
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    year: int = Query(26),
    period: int = Query(1),
    wht_type: str = Query("B"),
    db: Session = Depends(get_db),
):
    return preview_next_wht_no(db, year, company_code, branch_code, period, wht_type)


@router.post("/glm210/auto-post-prepaid")
def api_glm210_auto_post_prepaid(
    company_code: str = Query("99"),
    branch_code: str = Query(""),
    db: Session = Depends(get_db),
):
    return auto_post_due_prepaid_vouchers(db, company_code=company_code, branch_code=branch_code)


@router.get("/glm210/vouchers")
def api_glm210_list_vouchers(
    company_code: Optional[str] = Query("99"),
    branch_code: Optional[str] = Query(None),
    doc_code: Optional[str] = Query(None),
    year: Optional[int] = Query(None),
    period: Optional[int] = Query(None),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    action_mode: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=2000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    return list_glm210_vouchers(
        db=db,
        company_code=company_code,
        branch_code=branch_code,
        doc_code=doc_code,
        year=year,
        period=period,
        date_from=date_from,
        date_to=date_to,
        status=status,
        action_mode=action_mode,
        search=search,
        limit=limit,
        offset=offset,
    )


@router.get("/glm210/vouchers/{company_code}/{branch_code}/{doc_code}/{doc_no}")
def api_glm210_get_voucher(
    company_code: str,
    branch_code: str,
    doc_code: str,
    doc_no: int,
    year: Optional[int] = Query(None),
    db: Session = Depends(get_db),
):
    return get_glm210_voucher_detail(db, company_code, branch_code, doc_code, doc_no, year)


@router.get("/glm210/template")
def api_glm210_template(
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    dept_code: Optional[str] = Query(None),
    doc_code: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return get_glm210_template(db, company_code, branch_code, dept_code, doc_code)


@router.post("/glm210/vouchers")
def api_glm210_create_voucher(
    payload: Glm210VoucherPayload,
    db: Session = Depends(get_db),
):
    return create_glm210_voucher(db, payload.model_dump())


@router.put("/glm210/vouchers/{company_code}/{branch_code}/{doc_code}/{doc_no}")
def api_glm210_update_voucher(
    company_code: str,
    branch_code: str,
    doc_code: str,
    doc_no: int,
    payload: Glm210VoucherPayload,
    db: Session = Depends(get_db),
):
    return update_glm210_voucher(
        db, company_code, branch_code, doc_code, doc_no, payload.model_dump()
    )


@router.post("/glm210/vouchers/{company_code}/{branch_code}/{doc_code}/{doc_no}/cancel")
def api_glm210_cancel_voucher(
    company_code: str,
    branch_code: str,
    doc_code: str,
    doc_no: int,
    year: Optional[int] = Query(None),
    db: Session = Depends(get_db),
):
    return cancel_glm210_voucher(db, company_code, branch_code, doc_code, doc_no, year)


# ─── Legacy Route Parity Endpoints ────────────────────────────────────────────
@router.get("/daily-transactions")
def api_legacy_list_daily_transactions(
    company_code: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    batch_no: Optional[int] = Query(None),
    doc_code: Optional[str] = Query(None),
    limit: int = Query(100, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    return list_daily_transactions_legacy(
        db=db,
        company_code=company_code,
        search=search,
        batch_no=batch_no,
        doc_code=doc_code,
        limit=limit,
        offset=offset,
    )


@router.post("/daily-transactions")
def api_legacy_create_daily_voucher(
    payload: LegacyJournalVoucherCreate,
    db: Session = Depends(get_db),
):
    converted_lines = []
    for ln in payload.lines:
        is_dr = (ln.debit_credit or "D").strip().upper() == "D"
        converted_lines.append(
            {
                "prefix_code": ln.prefix_code or "0000",
                "account_code": ln.account_code,
                "debit": ln.amount if is_dr else 0.0,
                "credit": 0.0 if is_dr else ln.amount,
                "narration": ln.narration or payload.narration or "",
                "cheque_no": ln.cheque_no or "",
                "status": "A",
                "link_type": "N",
            }
        )
    res = create_glm210_voucher(
        db,
        {
            "company_code": payload.company_code,
            "branch_code": payload.branch_code,
            "doc_code": payload.doc_code,
            "doc_no": payload.doc_no,
            "year": payload.year,
            "period": payload.period,
            "doc_date": payload.doc_date,
            "batch_no": payload.batch_no or 0,
            "batch_amount": payload.batch_amount or 0.0,
            "narration": payload.narration or "",
            "lines": converted_lines,
        },
    )
    return {
        "status": "success",
        "message": res.get("message", "บันทึกใบสำคัญสำเร็จ"),
        "doc_code": res["doc_code"],
        "doc_no": res["doc_no"],
        "doc_no_formatted": res["doc_no_formatted"],
    }


@router.get("/journals")
def api_legacy_list_journals(
    search: Optional[str] = Query(None),
    doc_code: Optional[str] = Query(None),
    company_code: Optional[str] = Query(None),
    limit: int = Query(100, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    return list_journal_vouchers_legacy(
        db=db,
        search=search,
        doc_code=doc_code,
        company_code=company_code,
        limit=limit,
        offset=offset,
    )


@router.get("/vouchers/{doc_code}/{doc_no}")
@router.get("/vouchers/{doc_no}")
@router.get("/journals/{doc_no}")
def api_legacy_get_universal_voucher(
    doc_no: int,
    doc_code: Optional[str] = None,
    company_code: Optional[str] = Query(None),
    branch_code: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return get_universal_voucher_legacy(
        db=db,
        doc_no=doc_no,
        doc_code=doc_code,
        company_code=company_code,
        branch_code=branch_code,
    )
