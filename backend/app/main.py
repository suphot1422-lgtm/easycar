"""
FastAPI main application entry point.
"""
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from app.config import settings
from app.database import Base, engine, check_db_connection
from app.api.codes import router as codes_router
from app.api.doc_numbers import router as doc_numbers_router
from app.api.products import router as products_router
from app.api.partners import router as partners_router
from app.api.red_plates import router as red_plates_router
from app.api.company_tax import router as company_tax_router
from app.api.setup1 import router as setup1_router
from app.api.reports import router as reports_router
from app.api.iszdta_codes import router as iszdta_codes_router   # ✅ ISZDTA source
from app.api.iszdta_vendors import router as iszdta_vendors_router # ✅ ISZDTA source
from app.api.ssr_reports import router as ssr_reports_router   # ✅ SSR Reports — Lstset
from app.api.ssm111 import router as ssm111_router             # ✅ SSM111 — Document Numbers
from app.api.ssm120 import router as ssm120_router             # ✅ SSM120 — Vendor & Customer
from app.api.ssm130 import router as ssm130_router             # ✅ SSM130 — Product Master
from app.schemas import HealthResponse


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Create tables and verify schemas on startup"""
    with engine.begin() as conn:
        conn.execute(text("CREATE SCHEMA IF NOT EXISTS iszdta"))
        
        # BIKAM2 columns migration
        bikam2_cols = {
            "ATPAM2": "CHAR(1)",
            "DDTAM2": "NUMERIC(6)",
            "DEPAM2": "CHAR(2)",
            "PRTAM2": "CHAR(1)",
            "REGAM2": "CHAR(1)",
            "AREAM2": "CHAR(1)",
            "SUBAM2": "CHAR(1)",
            "AMPAM2": "CHAR(2)",
            "CTPAM2": "CHAR(2)",
            "DTLAM2": "CHAR(4)",
            "BILAM2": "CHAR(3)",
            "CDTAM2": "NUMERIC(6)",
            "NTPAM2": "CHAR(1)",
            "ABBAM2": "CHAR(3)"
        }
        for col, col_type in bikam2_cols.items():
            conn.execute(text(f'ALTER TABLE iszdta."BIKAM2" ADD COLUMN IF NOT EXISTS "{col}" {col_type}'))
            
        # BIKRT2 columns migration
        bikrt2_cols = {
            "ATPRT2": "CHAR(1)",
            "DEPRT2": "CHAR(2)",
            "RDTRT2": "NUMERIC(6)",
            "REGRT2": "CHAR(1)",
            "ARERT2": "CHAR(1)",
            "SUBRT2": "CHAR(1)",
            "AMPRT2": "CHAR(2)",
            "CTPRT2": "CHAR(2)",
            "PINRT2": "CHAR(1)"
        }
        for col, col_type in bikrt2_cols.items():
            conn.execute(text(f'ALTER TABLE iszdta."BIKRT2" ADD COLUMN IF NOT EXISTS "{col}" {col_type}'))
            
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description="OpSoft Accounting & Production System - Backend REST API",
    lifespan=lifespan,
)

# CORS - allow Next.js frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Legacy Routers (public schema - Firebird era, DO NOT use for new features) ──
app.include_router(codes_router,      prefix="/api/v1")
app.include_router(doc_numbers_router,prefix="/api/v1")
app.include_router(products_router,   prefix="/api/v1")
app.include_router(partners_router,   prefix="/api/v1")
app.include_router(red_plates_router, prefix="/api/v1")
app.include_router(company_tax_router,prefix="/api/v1")
app.include_router(setup1_router,     prefix="/api/v1")
app.include_router(reports_router,    prefix="/api/v1")

# ── ISZDTA Routers (iszdta schema - AS/400 source of truth ✅) ──────────────
app.include_router(iszdta_codes_router, prefix="/api/v1")
app.include_router(iszdta_vendors_router, prefix="/api/v1")
app.include_router(ssr_reports_router)                         # ✅ prefix built-in: /api/v1/reports
app.include_router(ssm111_router)                              # ✅ prefix built-in: /api/v1/ssm111
app.include_router(ssm120_router)                              # ✅ prefix built-in: /api/v1/ssm120
app.include_router(ssm130_router)                              # ✅ prefix built-in: /api/v1/ssm130



@app.get("/health", response_model=HealthResponse, tags=["System"])
def health_check():
    """Health check endpoint"""
    return HealthResponse(
        status="ok",
        db_connected=check_db_connection(),
        version=settings.APP_VERSION,
    )


@app.get("/", tags=["System"])
def root():
    return {
        "app": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "docs": "/docs",
        "health": "/health",
    }
