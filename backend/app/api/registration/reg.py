"""
Vehicle Registration & Road Tax (REG - System 10) API Router
Blueprint: IBM AS/400 Library ISZLIB/REGSRC
Programs: RGM110C, RGR110C, RGM210C, RGM220C, RGM260C, RGM270C, RGM280C, RGQ110C, RGR310C-RGR340C
"""
from typing import Any, Dict, Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.database import get_db
from app.api.registration.rgm110c_router import router as rgm110c_router
from app.api.registration.rgm210c_router import router as rgm210c_router
from app.api.registration.rgm220c_router import router as rgm220c_router
from app.api.registration.rgm260c_router import router as rgm260c_router
from app.api.registration.rgm270c_router import router as rgm270c_router
from app.api.registration.rgq110c_router import router as rgq110c_router
from app.api.registration.rgr_reports_router import router as rgr_reports_router

router = APIRouter()
router.include_router(rgm110c_router)
router.include_router(rgm210c_router)
router.include_router(rgm220c_router)
router.include_router(rgm260c_router)
router.include_router(rgm270c_router)
router.include_router(rgq110c_router)
router.include_router(rgr_reports_router)


@router.get("/kpis")
def get_registration_kpis(
    company_code: str = Query("99"),
    db: Session = Depends(get_db),
):
    """KPI Metrics for System 10 Dashboard."""
    cnt_am5 = db.execute(text('SELECT COUNT(*) FROM iszdta."BIKAM5" WHERE "CMPAM5" = :cmp'), {"cmp": company_code}).scalar() or 0
    cnt_am7 = db.execute(text('SELECT COUNT(*) FROM iszdta."BIKAM7" WHERE "CMPAM7" = :cmp'), {"cmp": company_code}).scalar() or 0
    cnt_rt7 = db.execute(text('SELECT COUNT(*) FROM iszdta."BIKRT7" WHERE "CMPRT7" = :cmp'), {"cmp": company_code}).scalar() or 0
    cnt_am6 = db.execute(text('SELECT COUNT(*) FROM iszdta."BIKAM6" WHERE "CMPAM6" = :cmp'), {"cmp": company_code}).scalar() or 0

    cmp_name = db.execute(
        text("""
            SELECT TRIM(COALESCE("TNMCDE", "ENMCDE", ''))
            FROM iszdta."BIKCDE"
            WHERE TRIM(COALESCE("FMTCDE", '')) = '1'
              AND TRIM(COALESCE("CIDCDE", '')) = 'CM'
              AND TRIM("CNOCDE") = :cmp
            LIMIT 1
        """),
        {"cmp": company_code.strip()},
    ).scalar()
    fallback_names = {"88": "บัญชีผู้บริหาร", "99": "บ.ระยองอีซูซุเซลส์ จก."}
    resolved_cmp_name = (cmp_name or "").strip() or fallback_names.get(company_code.strip(), company_code.strip())

    return {
        "company_code": company_code,
        "company_name": resolved_cmp_name,
        "branch_name": "สำนักงานใหญ่",
        "payments_count": cnt_am5,
        "clearances_count": cnt_am7,
        "cheques_count": cnt_rt7,
        "advances_pending_count": cnt_am6,
    }


@router.get("/lookups/customers")
def lookup_registration_customers(
    q: Optional[str] = Query(None),
    customer_group: Optional[str] = Query("ALL"),
    limit: int = Query(50, ge=1, le=500),
    db: Session = Depends(get_db),
):
    """F4 Lookup: ทะเบียนลูกค้า/ผู้ครอบครอง (BIKMAS บุคคลธรรมดา / BIKCM1 นิติบุคคล)."""
    from app.api.shared.customer_master import fetch_master_customers

    rows, total = fetch_master_customers(
        db,
        search=q,
        customer_group=customer_group,
        limit=limit,
        offset=0,
        include_credit=False,
    )
    items = [
        {
            "customer_code": r["customer_code"],
            "customer_code_formatted": r["customer_code_formatted"],
            "customer_name": r["customer_name"],
            "customer_eng_name": r["eng_name"],
            "customer_type": r["customer_group_label"],
            "customer_group": r["customer_group"],
            "status": "ใช้งาน",
        }
        for r in rows
    ]
    return {"items": items, "total": total}


@router.get("/lookups/chassis")
def lookup_registration_chassis(
    q: Optional[str] = Query(None),
    limit: int = Query(25, ge=1, le=100),
    db: Session = Depends(get_db),
):
    """F4 Lookup: ข้อมูลคัสซี/ตัวถัง และรุ่นรถ."""
    conditions = ['TRIM("SERSTY") != \'\'']
    params: Dict[str, Any] = {"limit": limit}
    if q and q.strip():
        conditions.append('("SERSTY" ILIKE :s OR "CNOSTY" ILIKE :s OR "TCUSTY" ILIKE :s OR "EATSTY" ILIKE :s OR "TATSTY" ILIKE :s)')
        params["s"] = f"%{q.strip()}%"

    rows = db.execute(text(f"""
        SELECT
            TRIM("SERSTY") as chassis_no,
            TRIM(COALESCE("EATSTY", "TATSTY", 'ISUZU D-MAX')) as model_code,
            TRIM(COALESCE("TATSTY", "EATSTY", '')) as model_name,
            TRIM(COALESCE("CNOSTY", '')) as customer_code,
            TRIM(COALESCE("TCUSTY", "ECUSTY", '')) as customer_name,
            TRIM(COALESCE("SNOSTY", '')) as engine_no,
            TRIM(COALESCE("STSSTY", 'A')) as status
        FROM iszdta."BIKSTY"
        WHERE {" AND ".join(conditions)}
        ORDER BY "SERSTY" ASC
        LIMIT :limit
    """), params).mappings().fetchall()
    items = []
    for r in rows:
        m_code = r["model_code"] or "D-MAX"
        items.append({
            "chassis_no": r["chassis_no"],
            "model_code": m_code,
            "model_name": r["model_name"] or m_code,
            "customer_code": r["customer_code"],
            "customer_name": r["customer_name"],
            "engine_no": r["engine_no"],
            "status": r["status"],
        })
    return {"items": items, "total": len(items)}
