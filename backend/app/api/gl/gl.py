"""
General Ledger (GL) Thin API Orchestrator (System 14)
Mounts all modular GL sub-routers under `/api/v1/gl` (and `/api/gl`):
  - gl_master_router: GLM110–GLM150 (Coding, Org Chart, Chart of Accounts, Budget, B/F)
  - gl_linking_router: GLM160–GLM220 + shared lookups
  - glm210_router: GLM210 daily vouchers + legacy /daily-transactions, /journals, /vouchers/*
  - apr410_router: APR410 voucher print data
  - gl_lock_router: GLP210C period lock control
  - glp_closing_router: GLP120C, GLP420C, GLP430C month-end & year-end closing
  - glq110_router: GLQ110 inquiry, /trial-balance, /accounts/{code}/detail
  - glr_reports_router: /reports/meta, all 23 /reports/glr*, and legacy /historical-ledger
"""
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.database import get_db
from app.api.gl.gl_master_router import router as gl_master_router
from app.api.gl.gl_linking_router import router as gl_linking_router
from app.api.gl.glm210_router import router as glm210_router
from app.api.gl.apr410_router import router as apr410_router
from app.api.gl.gl_lock_router import router as gl_lock_router
from app.api.gl.glp_closing_router import router as glp_closing_router
from app.api.gl.glq110_router import router as glq110_router
from app.api.gl.glr_reports_router import router as glr_reports_router
from app.api.gl.glq110_service import resolve_company_name

router = APIRouter()
router.include_router(gl_master_router)
router.include_router(gl_linking_router)
router.include_router(glm210_router)
router.include_router(apr410_router)
router.include_router(gl_lock_router)
router.include_router(glp_closing_router)
router.include_router(glq110_router)
router.include_router(glr_reports_router)


# ─── System 14 Dashboard KPIs ────────────────────────────────────────────────
@router.get("/kpis")
def get_gl_kpis(company_code: str = Query("99"), db: Session = Depends(get_db)):
    """Return live KPIs for General Ledger dashboard (System 14)."""
    cmp_c = (company_code or "99").strip().upper()

    kpi_acc = db.execute(
        text('SELECT COUNT(*) FROM iszdta."GSKAC1" WHERE TRIM("CMPAC1") = :cmp'),
        {"cmp": cmp_c},
    ).scalar() or 0
    if kpi_acc == 0:
        kpi_acc = db.execute(text('SELECT COUNT(*) FROM iszdta."GSKAC1"')).scalar() or 0

    kpi_org = db.execute(
        text('SELECT COUNT(*) FROM iszdta."GSKORG" WHERE TRIM("CMPORG") = :cmp'),
        {"cmp": cmp_c},
    ).scalar() or 0
    if kpi_org == 0:
        kpi_org = db.execute(text('SELECT COUNT(*) FROM iszdta."GSKORG"')).scalar() or 0

    gt1_stats = db.execute(
        text(
            """
            SELECT
                COUNT(*),
                COALESCE(SUM(CASE WHEN UPPER(TRIM(COALESCE("DCRGT1", ''))) = 'D' THEN "AMTGT1" ELSE 0 END), 0),
                COALESCE(SUM(CASE WHEN UPPER(TRIM(COALESCE("DCRGT1", ''))) = 'C' THEN "AMTGT1" ELSE 0 END), 0),
                COUNT(DISTINCT "DNOGT1"),
                COUNT(DISTINCT "BATGT1")
            FROM iszdta."GSKGT1"
            WHERE TRIM("CMPGT1") = :cmp
              AND COALESCE(NULLIF(TRIM("STSGT1"), ''), 'A') != 'I'
            """
        ),
        {"cmp": cmp_c},
    ).fetchone()

    if not gt1_stats or gt1_stats[0] == 0:
        gt1_stats = db.execute(
            text(
                """
                SELECT
                    COUNT(*),
                    COALESCE(SUM(CASE WHEN UPPER(TRIM(COALESCE("DCRGT1", ''))) = 'D' THEN "AMTGT1" ELSE 0 END), 0),
                    COALESCE(SUM(CASE WHEN UPPER(TRIM(COALESCE("DCRGT1", ''))) = 'C' THEN "AMTGT1" ELSE 0 END), 0),
                    COUNT(DISTINCT "DNOGT1"),
                    COUNT(DISTINCT "BATGT1")
                FROM iszdta."GSKGT1"
                WHERE COALESCE(NULLIF(TRIM("STSGT1"), ''), 'A') != 'I'
                """
            )
        ).fetchone()

    kpi_tyy = db.execute(
        text('SELECT COUNT(*) FROM iszdta."GSKTYY" WHERE TRIM("CMPTYY") = :cmp'),
        {"cmp": cmp_c},
    ).scalar() or 0
    if kpi_tyy == 0:
        kpi_tyy = db.execute(text('SELECT COUNT(*) FROM iszdta."GSKTYY"')).scalar() or 0

    gt2_stats = db.execute(
        text(
            """
            SELECT COUNT(*), COALESCE(SUM("AMTGT2"), 0)
            FROM iszdta."GSKGT2"
            WHERE TRIM("CMPGT2") = :cmp
            """
        ),
        {"cmp": cmp_c},
    ).fetchone()
    if not gt2_stats or gt2_stats[0] == 0:
        gt2_stats = db.execute(
            text('SELECT COUNT(*), COALESCE(SUM("AMTGT2"), 0) FROM iszdta."GSKGT2"')
        ).fetchone()

    return {
        "company_code": cmp_c,
        "company_name": resolve_company_name(db, cmp_c),
        "total_accounts": int(kpi_acc),
        "total_org_units": int(kpi_org),
        "daily_transactions_count": int(gt1_stats[0]) if gt1_stats else 0,
        "daily_total_debit": float(gt1_stats[1]) if gt1_stats else 0.0,
        "daily_total_credit": float(gt1_stats[2]) if gt1_stats else 0.0,
        "distinct_vouchers": int(gt1_stats[3]) if gt1_stats else 0,
        "distinct_batches": int(gt1_stats[4]) if gt1_stats else 0,
        "trial_balance_rows": int(kpi_tyy),
        "historical_ledger_count": int(gt2_stats[0]) if gt2_stats else 0,
        "historical_ledger_amount": float(gt2_stats[1]) if gt2_stats else 0.0,
    }


# ─── Legacy /post-monthly deprecated (replaced by /api/v1/gl/glp110c/process) ─
@router.post("/post-monthly")
def post_daily_to_monthly_deprecated(period: int = Query(1, ge=1, le=12)):
    """Deprecated legacy stub — redirects callers to GLP110C full 5-stage pipeline."""
    raise HTTPException(
        status_code=410,
        detail=(
            "ฟังก์ชันผ่านรายการประจำวันเดิมถูกยกเลิกแล้ว "
            "กรุณาใช้หน้าประมวลผลข้อมูลระบบบัญชีแยกประเภทลงงบทดลอง (/api/v1/gl/glp110c/process)"
        ),
    )
