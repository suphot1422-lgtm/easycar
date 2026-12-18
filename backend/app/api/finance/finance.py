"""
Financial Reports (Finance) API Aggregator Router
Mounts all modular Finance routers under /api/v1/finance (and aliases in main.py):
  - fn_shared_service: Shared companies, lookups (accounts, orgs), drill-down & KPIs
  - fn_setup_router: Category 1 setup (FNM110-150, FNR110-130)
  - fn_routine_router: Category 2 routine & calculation engine (FNM210-220, FNR210-220, FNP210-230)
  - fn_reports_router: Category 3 financial statements & inquiry (FNR310-390, FNQ310)
  - fn_closing_router: Categories 4-5 closing archives & GSK backup (FNP310-330)
"""
from fastapi import APIRouter

from app.api.finance.fn_shared_service import router as shared_router
from app.api.finance.fn_setup_router import router as setup_router
from app.api.finance.fn_routine_router import router as routine_router
from app.api.finance.fn_reports_router import router as reports_router
from app.api.finance.fn_closing_router import router as closing_router

router = APIRouter()

router.include_router(shared_router)
router.include_router(setup_router)
router.include_router(routine_router)
router.include_router(reports_router)
router.include_router(closing_router)
