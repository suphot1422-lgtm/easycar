"""
System 14 (GL) Reports FastAPI Router:
  - /reports/meta
  - 11 Setup Reports: glr110..glr181, glr200, glr220m
  - 3 Daily Reports: glr210, glr220, glr222
  - 9 Monthly & Yearly Reports: glr310, glr312, glr320, glr330, glr340, glr350, glr370, glr372, glr410
  - Legacy parity: /historical-ledger
"""
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.api.gl.gl_reports_common import get_reports_meta
from app.api.gl.glr1xx_service import (
    get_glr110,
    get_glr120,
    get_glr130,
    get_glr140,
    get_glr150,
    get_glr160,
    get_glr161,
    get_glr170,
    get_glr180,
    get_glr181,
    get_glr200,
    get_glr220m,
)
from app.api.gl.glr2xx_service import get_glr210, get_glr220, get_glr222
from app.api.gl.glr3xx_4xx_service import (
    get_glr310,
    get_glr312,
    get_glr320,
    get_glr330,
    get_glr340,
    get_glr350,
    get_glr370,
    get_glr372,
    get_glr410,
    get_historical_ledger_legacy,
)

router = APIRouter()


def _parse_opt_period(raw: Optional[str]) -> Optional[int]:
    if raw is None or not str(raw).strip():
        return None
    try:
        val = int(str(raw).strip())
    except ValueError:
        raise HTTPException(status_code=400, detail="งวดบัญชีไม่ถูกต้อง กรุณาระบุตัวเลข 1 ถึง 12")
    if val < 1 or val > 12:
        raise HTTPException(status_code=400, detail="งวดบัญชีต้องอยู่ระหว่าง 1 ถึง 12")
    return val


@router.get("/reports/meta")
def route_reports_meta(
    company_code: str = Query("99"),
    db: Session = Depends(get_db),
):
    return get_reports_meta(db, company_code=company_code)


# ─── 11 Setup Reports (GLR110 - GLR220M) ─────────────────────────────────────
@router.get("/reports/glr110")
def route_glr110(
    code_id: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return get_glr110(db, code_id=code_id, search=search)


@router.get("/reports/glr120")
def route_glr120(
    company_code: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return get_glr120(db, company_code=company_code, search=search)


@router.get("/reports/glr130")
def route_glr130(
    company_code: str = Query("99"),
    lang: int = Query(1, ge=1, le=3),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return get_glr130(db, company_code=company_code, lang=lang, search=search)


@router.get("/reports/glr140")
def route_glr140(
    company_code: str = Query("99"),
    year: int = Query(26),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return get_glr140(db, company_code=company_code, year=year, search=search)


@router.get("/reports/glr150")
def route_glr150(
    company_code: str = Query("99"),
    year: int = Query(26),
    option: int = Query(1, ge=1, le=2),
    lang: int = Query(1, ge=1, le=3),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return get_glr150(db, company_code=company_code, year=year, option=option, lang=lang, search=search)


@router.get("/reports/glr160")
def route_glr160(
    company_code: str = Query("99"),
    lang: int = Query(1, ge=1, le=3),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return get_glr160(db, company_code=company_code, lang=lang, search=search)


@router.get("/reports/glr161")
def route_glr161(
    company_code: str = Query("99"),
    lang: int = Query(1, ge=1, le=3),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return get_glr161(db, company_code=company_code, lang=lang, search=search)


@router.get("/reports/glr170")
def route_glr170(
    company_code: str = Query("99"),
    lang: int = Query(1, ge=1, le=3),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return get_glr170(db, company_code=company_code, lang=lang, search=search)


@router.get("/reports/glr180")
def route_glr180(
    company_code: str = Query("99"),
    lang: int = Query(1, ge=1, le=3),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return get_glr180(db, company_code=company_code, lang=lang, search=search)


@router.get("/reports/glr181")
def route_glr181(
    company_code: str = Query("99"),
    lang: int = Query(1, ge=1, le=3),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return get_glr181(db, company_code=company_code, lang=lang, search=search)


@router.get("/reports/glr200")
def route_glr200(
    company_code: str = Query("99"),
    lang: int = Query(1, ge=1, le=3),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return get_glr200(db, company_code=company_code, lang=lang, search=search)


@router.get("/reports/glr220m")
def route_glr220m(
    company_code: str = Query("99"),
    branch_code: Optional[str] = Query(None),
    dept_code: Optional[str] = Query(None),
    doc_code: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return get_glr220m(
        db,
        company_code=company_code,
        branch_code=branch_code,
        dept_code=dept_code,
        doc_code=doc_code,
        search=search,
    )


# ─── 3 Daily Reports (GLR210, GLR220, GLR222) ────────────────────────────────
@router.get("/reports/glr210")
def route_glr210(
    company_code: str = Query("99"),
    branch_code: Optional[str] = Query(None),
    prefix_code: Optional[str] = Query(None),
    from_doc_code: Optional[str] = Query(None),
    to_doc_code: Optional[str] = Query(None),
    year: int = Query(26),
    period: Optional[str] = Query(None),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    stat_mode: int = Query(1, ge=1, le=2),
    sort_mode: int = Query(1, ge=1, le=2),
    lang: int = Query(1, ge=1, le=3),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return get_glr210(
        db,
        company_code=company_code,
        branch_code=branch_code,
        prefix_code=prefix_code,
        from_doc_code=from_doc_code,
        to_doc_code=to_doc_code,
        year=year,
        period=_parse_opt_period(period),
        date_from=date_from,
        date_to=date_to,
        stat_mode=stat_mode,
        sort_mode=sort_mode,
        lang=lang,
        search=search,
    )


@router.get("/reports/glr220")
def route_glr220(
    company_code: str = Query("99"),
    branch_code: Optional[str] = Query(None),
    doc_code: Optional[str] = Query(None),
    year: int = Query(26),
    period: Optional[str] = Query(None),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    select_mode: int = Query(2, ge=1, le=2),
    lang: int = Query(1, ge=1, le=3),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return get_glr220(
        db,
        company_code=company_code,
        branch_code=branch_code,
        doc_code=doc_code,
        year=year,
        period=_parse_opt_period(period),
        date_from=date_from,
        date_to=date_to,
        select_mode=select_mode,
        lang=lang,
        search=search,
    )


@router.get("/reports/glr222")
def route_glr222(
    company_code: str = Query("99"),
    branch_code: Optional[str] = Query(None),
    year: int = Query(26),
    period: Optional[str] = Query(None),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    stat_mode: int = Query(1, ge=0, le=2),
    group_by: str = Query("doc_code"),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return get_glr222(
        db,
        company_code=company_code,
        branch_code=branch_code,
        year=year,
        period=_parse_opt_period(period),
        date_from=date_from,
        date_to=date_to,
        stat_mode=stat_mode,
        group_by=group_by,
        search=search,
    )


# ─── 9 Monthly & Yearly Reports (GLR310 - GLR410) ────────────────────────────
@router.get("/reports/glr310")
def route_glr310(
    company_code: str = Query("99"),
    branch_code: Optional[str] = Query(None),
    prefix_code: Optional[str] = Query(None),
    year: int = Query(26),
    period: int = Query(1, ge=1, le=12),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    account_code: Optional[str] = Query(None),
    option: int = Query(1, ge=1, le=3),
    lang: int = Query(1, ge=1, le=3),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return get_glr310(
        db,
        company_code=company_code,
        branch_code=branch_code,
        prefix_code=prefix_code,
        year=year,
        period=period,
        date_from=date_from,
        date_to=date_to,
        account_code=account_code,
        option=option,
        lang=lang,
        search=search,
    )


@router.get("/reports/glr312")
def route_glr312(
    company_code: str = Query("99"),
    branch_code: Optional[str] = Query(None),
    prefix_code: Optional[str] = Query(None),
    year: int = Query(26),
    period: int = Query(1, ge=1, le=12),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    account_code: Optional[str] = Query(None),
    partner_code: Optional[str] = Query(None),
    option: int = Query(1, ge=1, le=2),
    lang: int = Query(1, ge=1, le=3),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return get_glr312(
        db,
        company_code=company_code,
        branch_code=branch_code,
        prefix_code=prefix_code,
        year=year,
        period=period,
        date_from=date_from,
        date_to=date_to,
        account_code=account_code,
        partner_code=partner_code,
        option=option,
        lang=lang,
        search=search,
    )


@router.get("/reports/glr320")
def route_glr320(
    company_code: str = Query("99"),
    branch_code: Optional[str] = Query(None),
    prefix_code: Optional[str] = Query(None),
    year: int = Query(26),
    period: int = Query(1, ge=1, le=12),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    doc_code: Optional[str] = Query(None),
    lang: int = Query(1, ge=1, le=3),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return get_glr320(
        db,
        company_code=company_code,
        branch_code=branch_code,
        prefix_code=prefix_code,
        year=year,
        period=period,
        date_from=date_from,
        date_to=date_to,
        doc_code=doc_code,
        lang=lang,
        search=search,
    )


@router.get("/reports/glr330")
def route_glr330(
    company_code: str = Query("99"),
    branch_code: Optional[str] = Query(None),
    prefix_code: Optional[str] = Query(None),
    year: int = Query(26),
    period: int = Query(1, ge=1, le=12),
    lang: int = Query(1, ge=1, le=3),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return get_glr330(
        db,
        company_code=company_code,
        branch_code=branch_code,
        prefix_code=prefix_code,
        year=year,
        period=period,
        lang=lang,
        search=search,
    )


@router.get("/reports/glr340")
def route_glr340(
    company_code: str = Query("99"),
    branch_code: Optional[str] = Query(None),
    depts: Optional[str] = Query(None),
    year: int = Query(26),
    period: int = Query(1, ge=1, le=12),
    option: int = Query(1, ge=1, le=2),
    select_mode: int = Query(1, ge=1, le=2),
    lang: int = Query(1, ge=1, le=3),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return get_glr340(
        db,
        company_code=company_code,
        branch_code=branch_code,
        depts=depts,
        year=year,
        period=period,
        option=option,
        select_mode=select_mode,
        lang=lang,
        search=search,
    )


@router.get("/reports/glr350")
def route_glr350(
    company_code: str = Query("99"),
    year: int = Query(26),
    period: int = Query(1, ge=1, le=12),
    option: int = Query(1, ge=1, le=2),
    lang: int = Query(1, ge=1, le=3),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return get_glr350(
        db,
        company_code=company_code,
        year=year,
        period=period,
        option=option,
        lang=lang,
        search=search,
    )


@router.get("/reports/glr370")
def route_glr370(
    company_code: str = Query("99"),
    branch_code: Optional[str] = Query(None),
    depts: Optional[str] = Query(None),
    year: int = Query(26),
    period: int = Query(12, ge=1, le=12),
    from_account: Optional[str] = Query(None),
    to_account: Optional[str] = Query(None),
    option: int = Query(1, ge=1, le=3),
    lang: int = Query(1, ge=1, le=3),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return get_glr370(
        db,
        company_code=company_code,
        branch_code=branch_code,
        depts=depts,
        year=year,
        period=period,
        from_account=from_account,
        to_account=to_account,
        option=option,
        lang=lang,
        search=search,
    )


@router.get("/reports/glr372")
def route_glr372(
    company_code: str = Query("99"),
    branch_code: Optional[str] = Query(None),
    from_dept: Optional[str] = Query(None),
    to_dept: Optional[str] = Query(None),
    year: int = Query(26),
    period: int = Query(12, ge=1, le=12),
    from_account: Optional[str] = Query(None),
    to_account: Optional[str] = Query(None),
    lang: int = Query(1, ge=1, le=3),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return get_glr372(
        db,
        company_code=company_code,
        branch_code=branch_code,
        from_dept=from_dept,
        to_dept=to_dept,
        year=year,
        period=period,
        from_account=from_account,
        to_account=to_account,
        lang=lang,
        search=search,
    )


@router.get("/reports/glr410")
def route_glr410(
    company_code: str = Query("99"),
    branch_code: Optional[str] = Query(None),
    prefix_code: Optional[str] = Query(None),
    year: int = Query(26),
    from_period: int = Query(1, ge=1, le=12),
    to_period: int = Query(12, ge=1, le=12),
    account_code: Optional[str] = Query(None),
    option: int = Query(1, ge=1, le=2),
    source: str = Query("GSKGMM"),
    lang: int = Query(1, ge=1, le=3),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return get_glr410(
        db,
        company_code=company_code,
        branch_code=branch_code,
        prefix_code=prefix_code,
        year=year,
        from_period=from_period,
        to_period=to_period,
        account_code=account_code,
        option=option,
        source=source,
        lang=lang,
        search=search,
    )


@router.get("/historical-ledger")
def route_historical_ledger_legacy(
    search: Optional[str] = Query(None),
    doc_code: Optional[str] = Query(None),
    limit: int = Query(100, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    return get_historical_ledger_legacy(db, search=search, doc_code=doc_code, limit=limit, offset=offset)
