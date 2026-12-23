"""
Router for Red Plates System Reports (RPR310C, RPR320C, RPR330C, RPR340C, RPR350C, RPR370C).
"""
from typing import Any, Dict, Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.database import get_db
from app.api.red_plates.red_common import get_red_plate_options, i, load_bikcde_map, s
from app.api.red_plates.rpr_reports_service import (
    get_rpr310_report,
    get_rpr320_report,
    get_rpr330_report,
)
from app.api.red_plates.rpr_reports_service_b import (
    get_rpr340_report,
    get_rpr350_report,
    get_rpr370_report,
)

router = APIRouter()


@router.get("/reports/options")
def get_red_reports_options(db: Session = Depends(get_db)):
    return get_red_plate_options(db)


@router.get("/reports/lookup-plates")
def lookup_all_red_plates(
    search: Optional[str] = Query(None),
    company_code: Optional[str] = Query("ALL"),
    branch_code: Optional[str] = Query("ALL"),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    """ค้นหาเลขที่ป้ายแดงทั้งหมดใน BIKRM1 สำหรับตัวกรองช่วงป้ายแดง (RPR320C)"""
    conds = ['COALESCE(TRIM("STSRM1"), \'\') != \'I\'']
    params: Dict[str, Any] = {"limit": limit}
    if company_code and company_code not in ("ALL", ""):
        conds.append('TRIM("CMPRM1") = :cmp')
        params["cmp"] = s(company_code)
    if branch_code and branch_code not in ("ALL", ""):
        conds.append('TRIM("BRNRM1") = :brn')
        params["brn"] = s(branch_code)
    if search and search.strip():
        q_raw = search.strip()
        params["q"] = f"%{q_raw}%"
        conds.append(
            '(TRIM("REGRM1") || \'-\' || LPAD(CAST("RGNRM1" AS TEXT), 4, \'0\') ILIKE :q '
            'OR TRIM("REGRM1") || \'-\' || CAST("RGNRM1" AS TEXT) ILIKE :q '
            'OR CAST("RGNRM1" AS TEXT) ILIKE :q '
            'OR TRIM("REGRM1") ILIKE :q)'
        )
    rows = db.execute(text(f"""
        SELECT TRIM(COALESCE("CMPRM1", '')), TRIM(COALESCE("BRNRM1", '')),
               TRIM(COALESCE("REGRM1", '')), "RGNRM1", TRIM(COALESCE("PRVRM1", '')),
               TRIM(COALESCE("AVLRM1", ''))
        FROM iszdta."BIKRM1"
        WHERE {" AND ".join(conds)}
        ORDER BY TRIM("REGRM1") ASC, "RGNRM1" ASC
        LIMIT :limit
    """), params).fetchall()
    ac_map = load_bikcde_map(db, "AC")
    items = []
    for r in rows:
        reg, rgn, prv = s(r[2]), i(r[3]), s(r[4])
        full = f"{reg}-{rgn:04d}" if reg else f"{rgn:04d}"
        items.append({
            "company_code": s(r[0]),
            "branch_code": s(r[1]),
            "plate_no_full": full,
            "province_code": prv,
            "province_name": ac_map.get(prv, {}).get("tnm", prv),
            "status_label": "พร้อมใช้งาน" if s(r[5]) == "Y" else "กำลังใช้งาน",
        })
    return {"items": items, "total": len(items)}


@router.get("/reports/rpr310")
@router.get("/reports/available")
def report_rpr310(
    company_code: Optional[str] = Query("ALL"),
    branch_code: Optional[str] = Query("ALL"),
    as_of_date: Optional[str] = Query(None),
    option: Optional[str] = Query("1"),
    show_address: Optional[str] = Query("N"),
    lang: Optional[str] = Query("1"),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return get_rpr310_report(
        db,
        company_code=company_code,
        branch_code=branch_code,
        as_of_date=as_of_date,
        option=option,
        show_address=show_address,
        lang=lang,
        search=search,
    )


@router.get("/reports/rpr320")
@router.get("/reports/history")
def report_rpr320(
    company_code: Optional[str] = Query("ALL"),
    branch_code: Optional[str] = Query("ALL"),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    plate_from: Optional[str] = Query(None),
    plate_to: Optional[str] = Query(None),
    reg_from: Optional[str] = Query(None),
    rno_from: Optional[str] = Query(None),
    reg_to: Optional[str] = Query(None),
    rno_to: Optional[str] = Query(None),
    show_address: Optional[str] = Query("N"),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    pf = plate_from or (f"{reg_from}-{rno_from}" if (reg_from or rno_from) else None)
    pt = plate_to or (f"{reg_to}-{rno_to}" if (reg_to or rno_to) else None)
    return get_rpr320_report(
        db,
        company_code=company_code,
        branch_code=branch_code,
        date_from=date_from or from_date,
        date_to=date_to or to_date,
        plate_from=pf,
        plate_to=pt,
        show_address=show_address,
        search=search,
    )


@router.get("/reports/rpr330")
@router.get("/reports/pending-advances")
def report_rpr330(
    company_code: Optional[str] = Query("ALL"),
    branch_code: Optional[str] = Query("ALL"),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    as_of_date: Optional[str] = Query(None),
    select_mode: Optional[str] = Query("1"),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return get_rpr330_report(
        db,
        company_code=company_code,
        branch_code=branch_code,
        date_from=date_from or from_date,
        date_to=date_to or to_date,
        as_of_date=as_of_date,
        select_mode=select_mode,
        search=search,
    )


@router.get("/reports/rpr340")
@router.get("/reports/deposit-status")
def report_rpr340(
    company_code: Optional[str] = Query("ALL"),
    branch_code: Optional[str] = Query("ALL"),
    as_of_date: Optional[str] = Query(None),
    status_filter: Optional[str] = Query("ALL"),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return get_rpr340_report(
        db,
        company_code=company_code,
        branch_code=branch_code,
        as_of_date=as_of_date,
        status_filter=status_filter,
        search=search,
    )


@router.get("/reports/rpr350")
@router.get("/reports/movements")
def report_rpr350(
    company_code: Optional[str] = Query("ALL"),
    branch_code: Optional[str] = Query("ALL"),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    as_of_date: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return get_rpr350_report(
        db,
        company_code=company_code,
        branch_code=branch_code,
        date_from=date_from or from_date,
        date_to=date_to or to_date,
        as_of_date=as_of_date,
        search=search,
    )


@router.get("/reports/rpr370")
@router.get("/reports/cheques")
def report_rpr370(
    company_code: Optional[str] = Query("ALL"),
    branch_code: Optional[str] = Query("ALL"),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    select_mode: Optional[str] = Query("1"),
    bank_code: Optional[str] = Query("ALL"),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return get_rpr370_report(
        db,
        company_code=company_code,
        branch_code=branch_code,
        date_from=date_from or from_date,
        date_to=date_to or to_date,
        select_mode=select_mode,
        bank_code=bank_code,
        search=search,
    )
