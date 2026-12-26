"""
FastAPI main application entry point.
"""
from contextlib import asynccontextmanager
import logging
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from app.config import settings

logger = logging.getLogger("opensoft")
from app.database import Base, engine, check_db_connection
from app.api.legacy.codes import router as codes_router
from app.api.legacy.doc_numbers import router as doc_numbers_router
from app.api.legacy.products import router as products_router
from app.api.legacy.partners import router as partners_router
from app.api.legacy.company_tax import router as company_tax_router
from app.api.setup1.setup1 import router as setup1_router
from app.api.legacy.reports import router as reports_router
from app.api.setup1.iszdta_codes import router as iszdta_codes_router   # ✅ ISZDTA source
from app.api.setup1.iszdta_vendors import router as iszdta_vendors_router # ✅ ISZDTA source
from app.api.setup1.ssr_reports import router as ssr_reports_router   # ✅ SSR Reports — Lstset
from app.api.setup1.ssm111 import router as ssm111_router             # ✅ SSM111 — Document Numbers
from app.api.setup1.ssm120 import router as ssm120_router             # ✅ SSM120 — Vendor & Customer
from app.api.setup1.prm170_service import router as prm170_router     # ✅ PRM170 — Employee & Salesman Master (PAYMAS)
from app.api.setup1.ssm130 import router as ssm130_router             # ✅ SSM130 — Product Master
from app.api.ap.ap import router as ap_router                     # ✅ APSRC — Accounts Payable (APQ110)
from app.api.ar.ar import router as ar_router                     # ✅ ARSRC — Accounts Receivable (ARQ110)
from app.api.security.aut import router as aut_router                   # ✅ AUTSRC — Authorizations & Security (AUT010-060)
from app.api.car_sales.car import router as car_router                   # ✅ CARSRC — Car Sales & Quotations (CRM110-280)
from app.api.car_sales.crm200c_router import router as crm200c_router      # ✅ CARSRC — CRM200C (Cut Fuel Coupons)
from app.api.car_sales.crm210c_router import router as crm210c_router      # ✅ CARSRC — CRM210C (Car Booking Orders)
from app.api.car_sales.crm220c_router import router as crm220c_router      # ✅ CARSRC — CRM220C (Advance Receipts)
from app.api.car_sales.crm230c_router import router as crm230c_router      # ✅ CARSRC — CRM230C (Car Sales Approval)
from app.api.car_sales.crm250c_router import router as crm250c_router      # ✅ CARSRC — CRM250C (Accessory Orders)
from app.api.car_sales.crm260c_router import router as crm260c_router      # ✅ CARSRC — CRM260C (Approve Accessory Orders)
from app.api.car_sales.crm280c_router import router as crm280c_router      # ✅ CARSRC — CRM280C (Other Receipts)
from app.api.car_sales.crm290c_router import router as crm290c_router      # ✅ CARSRC — CRM290C (Override / Release Car Sales Approval)
from app.api.car_sales.crr110c_router import router as crr110c_router      # ✅ CARSRC — CRR110C-CRR130C (Customer/Guarantor Reports)
from app.api.car_sales.crr200c_router import router as crr200c_router      # ✅ CARSRC — CRR200C-CRR330C (12 Car Sales Reports)
from app.api.general_sales.billing import router as billing_router           # ✅ CUSSRC — Customer Orders & Billing (ARM110-250)
from app.api.legacy.daily import router as daily_router               # ✅ DAYSRC — Daily Operations & EOD (BIL120, APR120)
from app.api.gl.gl import router as gl_router                     # ✅ GLSRC — General Ledger (GLM110, GLM130, GLQ110)
from app.api.gl.glp110c_router import router as glp110c_router    # ✅ GLSRC — GLP110C / GLP111 (Month End B/F Fiscal Year)
from app.api.legacy.idea import router as idea_router                 # ✅ IDEASRC — Subcontractors & Service Jobs (IDM110)
from app.api.inventory.inv import router as inv_router                   # ✅ INVSRC — Inventory Control (ICM120, ICQ110)
from app.api.inventory.icm110c_router import router as icm110c_router      # ✅ INVSRC — ICM110C (Stock Adjustment/Issue/Transfer)
from app.api.inventory.icm210c_router import router as icm210c_router      # ✅ INVSRC — ICM210C (Transfer In to Workshop)
from app.api.inventory.icm220c_router import router as icm220c_router      # ✅ INVSRC — ICM220C (Transfer Out to Workshop)
from app.api.inventory.icm230c_router import router as icm230c_router      # ✅ INVSRC — ICM230C (Receive Return from Workshop)
from app.api.inventory.icm250c_router import router as icm250c_router      # ✅ INVSRC — ICM250C (Inter-branch Transfer Out)
from app.api.inventory.icm260c_router import router as icm260c_router      # ✅ INVSRC — ICM260C (Inter-branch Transfer In)
from app.api.inventory.icm270c_router import router as icm270c_router      # ✅ INVSRC — ICM270C (Receive from Carrier)
from app.api.inventory.icr110c_router import router as icr110c_router      # ✅ INVSRC — ICR110C (Print Stock Vouchers)
from app.api.inventory.icr120c_router import router as icr120c_router      # ✅ DAYSRC — ICR120C (Cross-File Reconciliation)
from app.api.inventory.icr130c_router import router as icr130c_router      # ✅ DAYSRC — ICR130C (Daily Stock Movement)
from app.api.inventory.icr210c_router import router as icr210c_router      # ✅ INVSRC — ICR210C (Stock On Hand)
from app.api.inventory.icr220c_router import router as icr220c_router      # ✅ INVSRC — ICR220C (Monthly Movement Summary)
from app.api.inventory.icr230c_router import router as icr230c_router      # ✅ INVSRC — ICR230C (Stock Card / Monthly Detail)
from app.api.inventory.icr240c_router import router as icr240c_router      # ✅ INVSRC — ICR240C (WH Transfer & Raw Material Usage)
from app.api.inventory.icr250c_router import router as icr250c_router      # ✅ INVSRC — ICR250C (Stock Age Analysis)
from app.api.inventory.icr260c_router import router as icr260c_router      # ✅ INVSRC — ICR260C (Month-End Stock Analysis)
from app.api.inventory.icr270c_router import router as icr270c_router      # ✅ INVSRC — ICR270C (GD1/W00/W01/Sales Received Summary)
from app.api.inventory.icp120c_router import router as icp120c_router      # ✅ MONSRC — ICP120C (Month-End Inventory Closing BIKIM1->BIKIM6->BIKIM5)
from app.api.legacy.kb import router as kb_router                     # ✅ KBSRC — Kick Back & Commission (KBM110, KBM210)
from app.api.legacy.monthly import router as monthly_router           # ✅ MONSRC — Monthly Operations & EOM (ICM200, ICP120)
from app.api.legacy.payroll import router as payroll_router           # ✅ PAYSRC — Payroll & Compensation (PRM110, PRC201)
from app.api.legacy.pmt import router as pmt_router                   # ✅ PMTSRC — Promotions & Payment (PMM110, PMM120)
from app.api.purchasing.purchasing import router as purchasing_router     # ✅ PURSRC — Purchasing & Goods Inward (PUR210, APM130)
from app.api.disbursement.disbursement import router as disbursement_router # ✅ PURSRC — Disbursement & AP Payments (APM260C, APM180C, etc.)
from app.api.purchase_analysis.rec import router as rec_router                   # ✅ RECSRC — Receipts Analysis (PAQ110, PAR110)
from app.api.receipts.receipts import router as receipts_router         # ✅ CUSSRC/ARSRC — Receipts & Cheques (ARM200-240, ARR210, ARR230)
from app.api.red_plates.red import router as red_router                   # ✅ REDSRC — Red Plates Management (RPM110, RPM210)
from app.api.registration.reg import router as reg_router                   # ✅ REGSRC — Vehicle Registration (RGM110, RGM210)
from app.api.sales_analysis.sal import router as sal_router                   # ✅ SALSRC — Sales Analysis (SAQ110, SAR110)
from app.api.finance.finance import router as finance_router           # ✅ FNSRC/MONSRC — Financial Reports (FNM110-150, FNR310-390, FNQ310)
from app.api.legacy.serv import router as serv_router                 # ✅ SERVSRC — Parts & Service (MRM110, MRM210)
from app.api.assets.assets import router as assets_router             # ✅ GLSRC — Fixed Assets (GLM190C-340C, GLR510C-560C, GLP610C)
from app.api.tax.tax import router as tax_router                   # ✅ PURSRC/CUSSRC/DAYSRC — Tax Accounting (APM300C-330C, APR410C-450C, ARM310C-410C, ARR420C-430C, APR120C)
from app.api.insurance.router import router as insurance_router     # ✅ PMTSRC — Insurance Renewal Tracking (PMM130, PMM110, PMM120)
from app.api.service_center.router import router as service_center_router  # ✅ SERVSRC — Service Center (System 18: MRM/MRP/MRR)
from app.api.kickback.router import router as kickback_router  # ✅ KBSRC — Kickback (System 20: KBP/KBM/KBR)
from app.api.ai_insights.router import router as ai_insights_router  # ✅ AI Prototype (Read-Only)
from app.schemas import HealthResponse
from app.auto_seed import seed_missing_tables                  # ✅ Auto-seed missing tables
from app.db_indexes import ensure_iszdta_indexes              # ✅ Performance indexes for iszdta


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Create tables and verify schemas on startup"""
    with engine.begin() as conn:
        conn.execute(text("CREATE SCHEMA IF NOT EXISTS iszdta"))
        # Fix BIKYM3 CNOYM3 constraint if present
        conn.execute(text("""
            DO $$
            BEGIN
                IF EXISTS (
                    SELECT 1 FROM information_schema.columns 
                    WHERE table_schema = 'iszdta' AND table_name = 'BIKYM3' AND column_name = 'CNOYM3'
                ) THEN
                    ALTER TABLE iszdta."BIKYM3" ALTER COLUMN "CNOYM3" DROP NOT NULL;
                END IF;
            END $$;
        """))
        
    # Import all models to ensure they register in metadata
    import app.models
    from sqlalchemy.engine import reflection
    from sqlalchemy.schema import CreateColumn
    from sqlalchemy.dialects import postgresql
    
    inspector = reflection.Inspector.from_engine(engine)
    with engine.begin() as conn:
        for table_name, table in Base.metadata.tables.items():
            schema = table.schema or "public"
            # Check if table exists in DB first
            if not inspector.has_table(table.name, schema=schema):
                continue
                
            # Get existing columns in DB
            db_cols = {col["name"].upper() for col in inspector.get_columns(table.name, schema=schema)}
            
            # Compare and add missing columns
            for col in table.columns:
                col_name_upper = col.name.upper()
                if col_name_upper not in db_cols:
                    col_spec = str(CreateColumn(col).compile(dialect=postgresql.dialect()))
                    # Strip NOT NULL constraint to avoid errors on tables with existing rows
                    col_spec = col_spec.replace("NOT NULL", "")
                    sql = f'ALTER TABLE "{schema}"."{table.name}" ADD COLUMN IF NOT EXISTS {col_spec}'
                    conn.execute(text(sql))
                    
    Base.metadata.create_all(bind=engine)

    # Auto-seed BIKCM3 (Company Master) + BIKOM3 (AP Payments) if not yet in DB
    seed_missing_tables(engine)

    # Ensure idempotent performance indexes on iszdta hot tables
    ensure_iszdta_indexes(engine)

    # Self-heal BIKOM3 / BIKOT3 where cancelled receipts (STSOM4 = 'I') caused QR1 > QO1 or left PRCOM3 = 'P'
    try:
        with engine.begin() as conn:
            conn.execute(text("""
                UPDATE iszdta."BIKOM3"
                SET "QR1OM3" = "QO1OM3",
                    "QR2OM3" = COALESCE("QO2OM3", 0),
                    "STSOM3" = COALESCE(NULLIF(TRIM("STSOM3"), ''), 'A'),
                    "PRCOM3" = 'U'
                WHERE COALESCE("QR1OM3", 0) > COALESCE("QO1OM3", 0)
                   OR COALESCE("QR2OM3", 0) > COALESCE("QO2OM3", 0)
            """))
            conn.execute(text("""
                UPDATE iszdta."BIKOT3"
                SET "QR1OT3" = "QO1OT3",
                    "QR2OT3" = COALESCE("QO2OT3", 0)
                WHERE COALESCE("QR1OT3", 0) > COALESCE("QO1OT3", 0)
                   OR COALESCE("QR2OT3", 0) > COALESCE("QO2OT3", 0)
            """))
            conn.execute(text("""
                UPDATE iszdta."BIKOM3" m3
                SET "PRCOM3" = 'U',
                    "QR1OM3" = COALESCE(m3."QO1OM3", 0),
                    "QR2OM3" = COALESCE(m3."QO2OM3", 0)
                WHERE EXISTS (
                    SELECT 1 FROM iszdta."BIKOM4" m4
                    WHERE m4."RDNOM4" = m3."ORDOM3"
                      AND COALESCE(m4."RSEOM4", 1) = COALESCE(m3."SEQOM3", 1)
                      AND TRIM(m4."CMPOM4") = TRIM(m3."CMPOM3")
                      AND TRIM(m4."STSOM4") = 'I'
                )
                AND NOT EXISTS (
                    SELECT 1 FROM iszdta."BIKOM4" m4a
                    WHERE m4a."RDNOM4" = m3."ORDOM3"
                      AND COALESCE(m4a."RSEOM4", 1) = COALESCE(m3."SEQOM3", 1)
                      AND TRIM(m4a."CMPOM4") = TRIM(m3."CMPOM3")
                      AND COALESCE(TRIM(m4a."STSOM4"), 'A') NOT IN ('I', 'C')
                )
                AND (COALESCE(m3."QR1OM3", 0) != COALESCE(m3."QO1OM3", 0) OR TRIM(COALESCE(m3."PRCOM3", '')) = 'P')
            """))
            conn.execute(text("""
                UPDATE iszdta."BIKOT3" ot3
                SET "QR1OT3" = COALESCE(ot3."QO1OT3", 0),
                    "QR2OT3" = COALESCE(ot3."QO2OT3", 0)
                WHERE EXISTS (
                    SELECT 1 FROM iszdta."BIKOM4" m4
                    WHERE m4."RDNOM4" = ot3."ORDOT3"
                      AND COALESCE(m4."RSEOM4", 1) = COALESCE(ot3."SEQOT3", 1)
                      AND TRIM(m4."CMPOM4") = TRIM(ot3."CMPOT3")
                      AND TRIM(m4."STSOM4") = 'I'
                )
                AND NOT EXISTS (
                    SELECT 1 FROM iszdta."BIKOM4" m4a
                    WHERE m4a."RDNOM4" = ot3."ORDOT3"
                      AND COALESCE(m4a."RSEOM4", 1) = COALESCE(ot3."SEQOT3", 1)
                      AND TRIM(m4a."CMPOM4") = TRIM(ot3."CMPOT3")
                      AND COALESCE(TRIM(m4a."STSOM4"), 'A') NOT IN ('I', 'C')
                )
                AND COALESCE(ot3."QR1OT3", 0) != COALESCE(ot3."QO1OT3", 0)
            """))
    except Exception as heal_err:
        logger.warning(f"Startup PO balance heal skipped: {heal_err}")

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


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    """Rule 40 Protocol: Transparent Error Handling — Return exact exception details instead of masking"""
    logger.error(f"Unhandled exception on {request.method} {request.url.path}: {exc}", exc_info=True)
    return JSONResponse(
        status_code=500,
        content={"detail": f"{type(exc).__name__}: {str(exc)}"}
    )


# ── Legacy Routers (public schema - Firebird era, DO NOT use for new features) ──
app.include_router(codes_router,      prefix="/api/v1")
app.include_router(doc_numbers_router,prefix="/api/v1")
app.include_router(products_router,   prefix="/api/v1")
app.include_router(partners_router,   prefix="/api/v1")
# app.include_router(red_plates_router, prefix="/api/v1")  # Superseded by red_router (iszdta)
app.include_router(company_tax_router,prefix="/api/v1")
app.include_router(setup1_router,     prefix="/api/v1")
app.include_router(reports_router,    prefix="/api/v1")

# ── ISZDTA Routers (iszdta schema - AS/400 source of truth ✅) ──────────────
app.include_router(iszdta_codes_router, prefix="/api/v1")
app.include_router(iszdta_vendors_router, prefix="/api/v1")
app.include_router(ssr_reports_router)                         # ✅ prefix built-in: /api/v1/reports
app.include_router(ssm111_router)                              # ✅ prefix built-in: /api/v1/ssm111
app.include_router(ssm120_router)                              # ✅ prefix built-in: /api/v1/ssm120
app.include_router(prm170_router)                              # ✅ prefix built-in: /api/v1/prm170
app.include_router(ssm130_router)                              # ✅ prefix built-in: /api/v1/ssm130
app.include_router(ap_router, prefix="/api/v1/ap", tags=["Accounts Payable (APSRC)"]) # ✅ APQ110
app.include_router(ar_router, prefix="/api/v1/ar", tags=["Accounts Receivable (ARSRC)"]) # ✅ ARQ110
app.include_router(ar_router, prefix="/api/ar", tags=["AR Alias"])
app.include_router(aut_router, prefix="/api/v1/aut", tags=["Authorizations & Security (AUTSRC)"]) # ✅ AUT010-060
app.include_router(aut_router, prefix="/api/aut", tags=["Security Alias"])
app.include_router(car_router, prefix="/api/v1/car", tags=["Car Sales (CARSRC)"]) # ✅ CRM110-280
app.include_router(car_router, prefix="/api/car", tags=["Car Sales Alias"])
for _crm_r in (crm200c_router, crm210c_router, crm220c_router, crm230c_router, crm250c_router, crm260c_router, crm280c_router, crm290c_router, crr110c_router, crr200c_router):
    app.include_router(_crm_r, prefix="/api/v1/car")
    app.include_router(_crm_r, prefix="/api/car")
app.include_router(billing_router, prefix="/api/v1/billing", tags=["Customer Orders & Billing (CUSSRC)"]) # ✅ ARM110-250
app.include_router(billing_router, prefix="/api/v1/general-sales", tags=["General Sales (System 8)"])
app.include_router(billing_router, prefix="/api/general-sales", tags=["General Sales Alias"])
app.include_router(daily_router, prefix="/api/v1/daily", tags=["Daily Operations (DAYSRC)"]) # ✅ BIL120, APR120
app.include_router(gl_router, prefix="/api/v1/gl", tags=["General Ledger (GLSRC)"]) # ✅ GLM110, GLM130, GLQ110
app.include_router(gl_router, prefix="/api/gl", tags=["General Ledger Alias"])
app.include_router(glp110c_router)                               # ✅ prefix built-in: /api/v1/gl/glp110c
app.include_router(idea_router, prefix="/api/v1/idea", tags=["Service & Ideas (IDEASRC)"]) # ✅ IDM110, IDP110
app.include_router(icm110c_router)
app.include_router(icm210c_router)
app.include_router(icm220c_router)
app.include_router(icm230c_router)
app.include_router(icm250c_router)
app.include_router(icm260c_router)
app.include_router(icm270c_router)
app.include_router(icr110c_router)
app.include_router(icr120c_router, prefix="/api/v1/inv")
app.include_router(icr120c_router, prefix="/api/inv")
app.include_router(icr130c_router, prefix="/api/v1/inv")
app.include_router(icr130c_router, prefix="/api/inv")
for _icr2_r in (icr210c_router, icr220c_router, icr230c_router, icr240c_router, icr250c_router, icr260c_router, icr270c_router):
    app.include_router(_icr2_r, prefix="/api/v1/inv")
    app.include_router(_icr2_r, prefix="/api/inv")
app.include_router(icp120c_router)                                         # ✅ prefix built-in: /api/v1/inv/icp120c
app.include_router(inv_router, prefix="/api/v1/inv", tags=["Inventory Control (INVSRC)"]) # ✅ ICM120, ICQ110
app.include_router(inv_router, prefix="/api/inv", tags=["Inventory Control Alias"])
app.include_router(kb_router, prefix="/api/v1/kb", tags=["Kick Back Control (KBSRC)"]) # ✅ KBM110, KBM210
app.include_router(monthly_router, prefix="/api/v1/monthly", tags=["Monthly Operations (MONSRC)"]) # ✅ ICM200, ICP120
app.include_router(payroll_router, prefix="/api/v1/payroll", tags=["Payroll & Compensation (PAYSRC)"]) # ✅ PRM110, PRC201
app.include_router(pmt_router, prefix="/api/v1/pmt", tags=["Promotions & Payments (PMTSRC)"]) # ✅ PMM110, PMM120
app.include_router(purchasing_router, prefix="/api/v1/purchasing", tags=["Purchasing & Goods Inward (PURSRC)"]) # ✅ PUR210, APM130
app.include_router(purchasing_router, prefix="/api/purchasing", tags=["Purchasing & Goods Inward Alias"])
app.include_router(disbursement_router, prefix="/api/v1/disbursement", tags=["Disbursement (System 3 AP Payments)"])
app.include_router(disbursement_router, prefix="/api/disbursement", tags=["Disbursement Alias"])
app.include_router(rec_router, prefix="/api/v1/rec", tags=["Receipts Analysis (RECSRC)"]) # ✅ PAQ110, PAR110
app.include_router(receipts_router, prefix="/api/v1/receipts", tags=["Receipts & Cheques (System 9)"])
app.include_router(receipts_router, prefix="/api/receipts", tags=["Receipts Alias"])
app.include_router(red_router, prefix="/api/v1/red", tags=["Red Plates Management (REDSRC)"]) # ✅ RPM110, RPM210
app.include_router(red_router, prefix="/api/v1/red-plates", tags=["Red Plates Management (System 11)"])
app.include_router(red_router, prefix="/api/red-plates", tags=["Red Plates Alias"])
app.include_router(reg_router, prefix="/api/v1/reg", tags=["Vehicle Registration (REGSRC)"]) # ✅ RGM110, RGM210
app.include_router(reg_router, prefix="/api/v1/registration", tags=["Vehicle Registration (System 10)"])
app.include_router(sal_router, prefix="/api/v1/sal", tags=["Sales Analysis (SALSRC)"]) # ✅ SAQ110, SAR110
app.include_router(sal_router, prefix="/api/v1/sales-analysis", tags=["Sales Analysis (System 13)"])
app.include_router(sal_router, prefix="/api/sales-analysis", tags=["Sales Analysis Alias"])
app.include_router(sal_router, prefix="/api/sal", tags=["Sal Alias"])
app.include_router(finance_router, prefix="/api/v1/finance", tags=["Financial Reports (FNSRC)"])
app.include_router(finance_router, prefix="/api/finance", tags=["Finance Alias"])
app.include_router(finance_router, prefix="/api/v1/fn", tags=["FN Alias"])
app.include_router(serv_router, prefix="/api/v1/serv", tags=["Parts & Service (SERVSRC)"]) # ✅ MRM110, MRM210
app.include_router(assets_router, prefix="/api/v1/assets", tags=["Fixed Assets (GLSRC)"])
app.include_router(assets_router, prefix="/api/assets", tags=["Assets Alias"])
app.include_router(tax_router, prefix="/api/v1/tax", tags=["Tax Accounting (System 17)"])
app.include_router(tax_router, prefix="/api/tax", tags=["Tax Alias"])
app.include_router(insurance_router, prefix="/api/v1/insurance", tags=["Insurance Renewal (PMTSRC)"])
app.include_router(insurance_router, prefix="/api/insurance", tags=["Insurance Alias"])
app.include_router(service_center_router, prefix="/api/v1/service-center", tags=["Service Center (System 18)"])
app.include_router(service_center_router, prefix="/api/service-center", tags=["Service Center Alias"])
app.include_router(kickback_router, prefix="/api/v1/kickback", tags=["Kickback (System 20)"])
app.include_router(kickback_router, prefix="/api/kickback", tags=["Kickback Alias"])
app.include_router(ai_insights_router, prefix="/api/v1/ai-insights", tags=["AI Insights Prototype"])
app.include_router(ai_insights_router, prefix="/api/ai-insights", tags=["AI Insights Alias"])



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
