"""
GL Master API Router (Phase 1: GLM110C–GLM150C + Shared Lookups)
Mounted into `backend/app/api/gl/gl.py` via `router.include_router(gl_master_router)`
so every route is automatically exposed under both `/api/v1/gl/*` and `/api/gl/*`.
"""
from typing import List, Optional, Union
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database import get_db
from app.api.gl.gl_common import (
    list_companies,
    lookup_accounts,
    lookup_prefixes,
    lookup_years,
)
from app.api.gl.glm110_130_service import (
    create_account,
    create_code,
    create_code_category,
    create_org_unit,
    list_accounts,
    list_code_categories,
    list_codes,
    list_org_chart,
    update_account,
    update_code,
    update_code_category,
    update_org_unit,
)
from app.api.gl.glm140_150_service import (
    create_balance_forward,
    create_budget,
    get_period_dates,
    list_balance_forward,
    list_budgets,
    save_period_dates,
    update_balance_forward,
    update_budget,
)

router = APIRouter()


# ─── Request Schemas ──────────────────────────────────────────────────────────
class CodeCategoryPayload(BaseModel):
    code_id: Optional[str] = ""
    thai_name: str
    eng_name: Optional[str] = ""
    short_name: Optional[str] = ""
    status: Optional[str] = "A"


class CodeDetailPayload(BaseModel):
    code_id: Optional[str] = ""
    code_no: Optional[str] = ""
    thai_name: str
    eng_name: Optional[str] = ""
    short_name: Optional[str] = ""
    val1: Optional[Union[float, int, str]] = 0
    val2: Optional[Union[float, int, str]] = 0
    status: Optional[str] = "A"


class OrgUnitPayload(BaseModel):
    company_code: str
    div_code: Optional[str] = None
    dep_code: Optional[str] = None
    sec_code: Optional[str] = None
    division_code: Optional[str] = None
    department_code: Optional[str] = None
    section_code: Optional[str] = None
    thai_name: str
    eng_name: Optional[str] = ""
    status: Optional[str] = "A"


class AccountCodePayload(BaseModel):
    company_code: str = "99"
    acc_grp: str
    acc_subgrp: Optional[str] = ""
    acc_type_code: Optional[str] = ""
    acc_running: Optional[str] = ""
    thai_name: str
    eng_name: Optional[str] = ""
    act_code: str = "R"
    stt_code: str = "B"
    status: Optional[str] = "A"


class BudgetPayload(BaseModel):
    company_code: str = "99"
    year: int = 26
    prefix_code: str
    account_code: Optional[str] = ""
    acc_grp: Optional[str] = None
    acc_subgrp: Optional[str] = None
    acc_type_code: Optional[str] = None
    acc_running: Optional[str] = None
    periods: List[Union[float, int, str]]
    status: Optional[str] = "A"


class BalanceForwardPayload(BaseModel):
    company_code: str = "99"
    year: int = 26
    prefix_code: str
    account_code: Optional[str] = ""
    acc_grp: Optional[str] = None
    acc_subgrp: Optional[str] = None
    acc_type_code: Optional[str] = None
    acc_running: Optional[str] = None
    bf_amount: Union[float, int, str] = 0.0
    status: Optional[str] = "A"


class PeriodDateItem(BaseModel):
    period: int
    start_date: Optional[str] = ""
    end_date: Optional[str] = ""


class PeriodDatesPayload(BaseModel):
    company_code: str = "99"
    year: int = 26
    status: Optional[str] = "A"
    periods: List[PeriodDateItem]


# ─── 1. Shared Lookups ────────────────────────────────────────────────────────
@router.get("/org-chart/companies")
def api_list_companies(db: Session = Depends(get_db)):
    return list_companies(db)


@router.get("/lookups/prefixes")
def api_lookup_prefixes(
    company_code: str = Query("99"),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return lookup_prefixes(db, company_code=company_code, search=search)


@router.get("/lookups/accounts")
def api_lookup_accounts(
    company_code: str = Query("99"),
    detail_only: bool = Query(True),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return lookup_accounts(
        db,
        company_code=company_code,
        detail_only=detail_only,
        search=search,
    )


@router.get("/lookups/years")
def api_lookup_years(
    company_code: Optional[str] = Query("99"),
    db: Session = Depends(get_db),
):
    return lookup_years(db, company_code=company_code)


# ─── 2. GLM110: Coding Table File (BIKCDE) ───────────────────────────────────
@router.get("/codes/categories")
def api_list_code_categories(
    search: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return list_code_categories(db, search=search, status=status)


@router.post("/codes/categories")
def api_create_code_category(
    payload: CodeCategoryPayload,
    db: Session = Depends(get_db),
):
    return create_code_category(db, payload.model_dump())


@router.put("/codes/categories/{code_id}")
def api_update_code_category(
    code_id: str,
    payload: CodeCategoryPayload,
    db: Session = Depends(get_db),
):
    return update_code_category(db, code_id=code_id, payload=payload.model_dump())


@router.get("/codes")
def api_list_codes(
    code_id: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    limit: int = Query(2000, ge=1, le=5000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    return list_codes(
        db,
        code_id=code_id,
        search=search,
        status=status,
        limit=limit,
        offset=offset,
    )


@router.post("/codes")
def api_create_code(
    payload: CodeDetailPayload,
    db: Session = Depends(get_db),
):
    return create_code(db, payload.model_dump())


@router.put("/codes/{code_id}/{code_no}")
def api_update_code(
    code_id: str,
    code_no: str,
    payload: CodeDetailPayload,
    db: Session = Depends(get_db),
):
    return update_code(db, code_id=code_id, code_no=code_no, payload=payload.model_dump())


# ─── 3. GLM120: Organization Chart Master File (GSKORG) ──────────────────────
@router.get("/org-chart")
def api_list_org_chart(
    company_code: Optional[str] = Query(None),
    level: Optional[int] = Query(None),
    status: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(2000, ge=1, le=5000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    return list_org_chart(
        db,
        company_code=company_code,
        level=level,
        status=status,
        search=search,
        limit=limit,
        offset=offset,
    )


@router.post("/org-chart")
def api_create_org_unit(
    payload: OrgUnitPayload,
    db: Session = Depends(get_db),
):
    return create_org_unit(db, payload.model_dump())


@router.put("/org-chart")
def api_update_org_unit(
    payload: OrgUnitPayload,
    db: Session = Depends(get_db),
):
    return update_org_unit(db, payload.model_dump())


# ─── 4. GLM130: Account Code Master File (GSKAC1 + GSKAC2) ───────────────────
@router.get("/accounts")
def api_list_accounts(
    company_code: Optional[str] = Query("99"),
    acc_grp: Optional[str] = Query(None),
    account_type: Optional[str] = Query(None),
    act_code: Optional[str] = Query(None),
    stt_code: Optional[str] = Query(None),
    level: Optional[int] = Query(None),
    status: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    start_account: Optional[str] = Query(None),
    only_6_digits: bool = Query(False),
    limit: int = Query(5000, ge=1, le=10000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    return list_accounts(
        db,
        company_code=company_code,
        acc_grp=acc_grp,
        account_type=account_type,
        act_code=act_code,
        stt_code=stt_code,
        level=level,
        status=status,
        search=search,
        start_account=start_account,
        only_6_digits=only_6_digits,
        limit=limit,
        offset=offset,
    )


@router.post("/accounts")
def api_create_account(
    payload: AccountCodePayload,
    db: Session = Depends(get_db),
):
    return create_account(db, payload.model_dump())


@router.put("/accounts")
def api_update_account(
    payload: AccountCodePayload,
    db: Session = Depends(get_db),
):
    return update_account(db, payload.model_dump())


# ─── 5. GLM140: Budget Value For Trial Balance (GSKBYY) ──────────────────────
@router.get("/budgets")
def api_list_budgets(
    company_code: str = Query("99"),
    year: int = Query(26),
    prefix_code: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(2000, ge=1, le=5000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    return list_budgets(
        db,
        company_code=company_code,
        year=year,
        prefix_code=prefix_code,
        status=status,
        search=search,
        limit=limit,
        offset=offset,
    )


@router.post("/budgets")
def api_create_budget(
    payload: BudgetPayload,
    db: Session = Depends(get_db),
):
    return create_budget(db, payload.model_dump())


@router.put("/budgets")
def api_update_budget(
    payload: BudgetPayload,
    db: Session = Depends(get_db),
):
    return update_budget(db, payload.model_dump())


# ─── 6. GLM150: Balance Forward (GSKTYY) & Period Dates (GSKDTE) ─────────────
@router.get("/balance-forward")
def api_list_balance_forward(
    company_code: str = Query("99"),
    year: int = Query(26),
    prefix_code: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(5000, ge=1, le=10000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    return list_balance_forward(
        db,
        company_code=company_code,
        year=year,
        prefix_code=prefix_code,
        status=status,
        search=search,
        limit=limit,
        offset=offset,
    )


@router.post("/balance-forward")
def api_create_balance_forward(
    payload: BalanceForwardPayload,
    db: Session = Depends(get_db),
):
    return create_balance_forward(db, payload.model_dump())


@router.put("/balance-forward")
def api_update_balance_forward(
    payload: BalanceForwardPayload,
    db: Session = Depends(get_db),
):
    return update_balance_forward(db, payload.model_dump())


@router.get("/period-dates")
def api_get_period_dates(
    company_code: str = Query("99"),
    year: int = Query(26),
    db: Session = Depends(get_db),
):
    return get_period_dates(db, company_code=company_code, year=year)


@router.put("/period-dates")
def api_save_period_dates(
    payload: PeriodDatesPayload,
    db: Session = Depends(get_db),
):
    return save_period_dates(db, payload.model_dump())
