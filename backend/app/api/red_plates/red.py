"""
Red Plates Management (RED - System 11) API Router
Blueprint: IBM AS/400 Library ISZLIB/REDSRC
Programs: RPM110C, RPM210C, RPM220C, RPM230C, RPM240C, RPR310C-RPR370C
"""
from typing import Any, Dict, Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.database import get_db
from app.api.red_plates.red_common import (
    get_red_plate_options,
    load_bikcde_map,
    load_customer_cache,
    load_product_map,
    s as _s,
    search_gskac1,
    yymmdd_to_ddmmyy,
)
from app.api.red_plates.rpm110c_router import router as rpm110c_router
from app.api.red_plates.rpm210c_router import router as rpm210c_router
from app.api.red_plates.rpm220c_router import router as rpm220c_router
from app.api.red_plates.rpm230c_router import router as rpm230c_router
from app.api.red_plates.rpm240c_router import router as rpm240c_router
from app.api.red_plates.rpr_reports_router import router as rpr_reports_router

router = APIRouter()
router.include_router(rpm110c_router)
router.include_router(rpm210c_router)
router.include_router(rpm220c_router)
router.include_router(rpm230c_router)
router.include_router(rpm240c_router)
router.include_router(rpr_reports_router)


# ─── Prompt F4 Lookup Endpoints ──────────────────────────────────────────────
@router.get("/lookup/customers")
def lookup_customers(
    search: Optional[str] = Query(None),
    customer_group: Optional[str] = Query("ALL"),
    limit: int = Query(50, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """Prompt F4 Lookup: ค้นหารหัสลูกค้าและชื่อลูกค้า (BIKMAS / BIKCM1)"""
    from app.api.shared.customer_master import fetch_master_customers

    rows, total = fetch_master_customers(
        db,
        search=search,
        customer_group=customer_group,
        limit=limit,
        offset=offset,
        include_credit=False,
    )
    return {
        "items": [
            {
                "customer_code": r["customer_code"],
                "customer_code_formatted": r["customer_code_formatted"],
                "customer_group": r["customer_group"],
                "customer_group_label": r["customer_group_label"],
                "customer_name": r["customer_name"],
                "address": r["address"],
                "status": "ปกติ",
            }
            for r in rows
        ],
        "total": total,
        "limit": limit,
        "offset": offset,
    }


@router.get("/lookup/options")
def lookup_options(db: Session = Depends(get_db)):
    """ตัวเลือกบริษัท สาขา จังหวัด แผนก ธนาคาร จากฐานข้อมูลกลาง"""
    return get_red_plate_options(db)


@router.get("/lookup/provinces")
def lookup_provinces(
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """ค้นหารหัสจังหวัด (BIKCDE CID='AC')"""
    ac_map = load_bikcde_map(db, "AC")
    q = _s(search).lower()
    items = [
        {"code": k, "name": v["tnm"], "eng_name": v["enm"]}
        for k, v in sorted(ac_map.items())
        if not q or q in k.lower() or q in v["tnm"].lower() or q in v["enm"].lower()
    ]
    return {"items": items, "total": len(items)}


@router.get("/lookup/chassis")
def lookup_chassis(
    search: Optional[str] = Query(None),
    company_code: Optional[str] = Query("ALL"),
    branch_code: Optional[str] = Query("ALL"),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    """ค้นหาเลขตัวถัง / ใบสั่งขายรถยนต์ (BIKOM5 DCD='102' + BIKPM1)"""
    conds = [
        'TRIM(COALESCE(o."DCDOM5", \'\')) = \'102\'',
        'COALESCE(o."SEQOM5", 0) = 0',
        'COALESCE(TRIM(o."STSOM5"), \'\') != \'I\'',
    ]
    params: Dict[str, Any] = {"limit": limit}
    if company_code and company_code not in ("ALL", ""):
        conds.append('TRIM(o."CMPOM5") = :cmp')
        params["cmp"] = _s(company_code)
    if branch_code and branch_code not in ("ALL", ""):
        conds.append('TRIM(o."BRNOM5") = :brn')
        params["brn"] = _s(branch_code)
    if search and isinstance(search, str) and search.strip():
        params["s"] = f"%{search.strip()}%"
        conds.append(
            '(TRIM(COALESCE(o."SEROM5", \'\')) ILIKE :s '
            'OR TRIM(COALESCE(o."STYOM5", \'\')) ILIKE :s '
            'OR TRIM(COALESCE(o."CNOOM5", \'\')) ILIKE :s '
            'OR CAST(o."ORDOM5" AS TEXT) ILIKE :s '
            'OR LPAD(CAST(o."ORDOM5" AS TEXT), 6, \'0\') ILIKE :s)'
        )
    rows = db.execute(text(f"""
        SELECT TRIM(o."CMPOM5") AS cmp, TRIM(o."BRNOM5") AS brn, o."YAROM5" AS yar,
               o."ORDOM5" AS ord_no, o."ODTOM5" AS ord_dt, TRIM(COALESCE(o."CNOOM5", '')) AS cno,
               TRIM(COALESCE(o."SEROM5", '')) AS ser, TRIM(COALESCE(o."STYOM5", '')) AS sty,
               TRIM(COALESCE(o."PRDOM5", '')) AS prd
        FROM iszdta."BIKOM5" o
        WHERE {" AND ".join(conds)}
        ORDER BY o."ODTOM5" DESC, o."ORDOM5" DESC
        LIMIT :limit
    """), params).mappings().fetchall()
    prd_map = load_product_map(db)
    cust_resolve = load_customer_cache(db)
    items = []
    for r in rows:
        cust = cust_resolve(r["cno"], r["brn"])
        items.append({
            "company_code": r["cmp"], "branch_code": r["brn"],
            "order_year": int(r["yar"] or 0), "order_no": str(int(r["ord_no"] or 0)),
            "order_date": yymmdd_to_ddmmyy(r["ord_dt"]),
            "chassis_no": r["ser"], "engine_no": r["sty"],
            "product_code": r["prd"], "product_name": prd_map.get(r["prd"], r["prd"]),
            "customer_code": r["cno"], "customer_name": cust["name"] or r["cno"],
        })
    return {"items": items, "total": len(items)}


@router.get("/lookup/available-plates")
def lookup_available_plates(
    search: Optional[str] = Query(None),
    company_code: Optional[str] = Query("ALL"),
    branch_code: Optional[str] = Query("ALL"),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    """ค้นหาป้ายแดงที่ว่าง พร้อมใช้งาน (BIKRM1 AVLRM1='Y' และไม่ถูกยกเลิก)"""
    conds = ['COALESCE(TRIM(r."STSRM1"), \'\') != \'I\'', 'TRIM(COALESCE(r."AVLRM1", \'\')) = \'Y\'']
    params: Dict[str, Any] = {"limit": limit}
    if company_code and company_code not in ("ALL", ""):
        conds.append('TRIM(r."CMPRM1") = :cmp')
        params["cmp"] = _s(company_code)
    if branch_code and branch_code not in ("ALL", ""):
        conds.append('TRIM(r."BRNRM1") = :brn')
        params["brn"] = _s(branch_code)
    if search and isinstance(search, str) and search.strip():
        params["s"] = f"%{search.strip()}%"
        conds.append('(TRIM(r."REGRM1") ILIKE :s OR CAST(r."RGNRM1" AS TEXT) ILIKE :s OR TRIM(COALESCE(r."PMNRM1", \'\')) ILIKE :s)')
    rows = db.execute(text(f"""
        SELECT TRIM(r."CMPRM1") AS cmp, TRIM(r."BRNRM1") AS brn,
               TRIM(r."REGRM1") AS prefix, r."RGNRM1" AS plate_no,
               TRIM(COALESCE(r."PRVRM1", '01')) AS province_code,
               COALESCE(r."PATRM1", 0) AS deposit_amount,
               COALESCE(r."OATRM1", 0) AS other_amount,
               TRIM(COALESCE(r."PMNRM1", '')) AS book_no
        FROM iszdta."BIKRM1" r
        WHERE {" AND ".join(conds)}
        ORDER BY TRIM(r."REGRM1") ASC, r."RGNRM1" ASC
        LIMIT :limit
    """), params).mappings().fetchall()
    ac_map = load_bikcde_map(db, "AC")
    items = [
        {
            "company_code": r["cmp"], "branch_code": r["brn"],
            "prefix": r["prefix"], "plate_no": str(int(r["plate_no"])),
            "full_plate": f"{r['prefix']}-{int(r['plate_no'])}",
            "province_code": r["province_code"],
            "province_name": ac_map.get(r["province_code"], {}).get("tnm", r["province_code"]),
            "deposit_amount": float(r["deposit_amount"]),
            "other_amount": float(r["other_amount"]),
            "book_no": r["book_no"] or "-",
        }
        for r in rows
    ]
    return {"items": items, "total": len(items)}


@router.get("/lookup/banks")
def lookup_banks(
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """ค้นหารหัสธนาคาร / บัญชีเงินสด (BIKCDE CID='BK')"""
    bk_map = load_bikcde_map(db, "BK")
    q = _s(search).lower()
    items = [
        {"code": k, "name": v["tnm"], "eng_name": v["enm"], "abb": v["abb"]}
        for k, v in sorted(bk_map.items())
        if not q or q in k.lower() or q in v["tnm"].lower() or q in v["enm"].lower() or q in v["abb"].lower()
    ]
    return {"items": items, "total": len(items)}


@router.get("/lookup/gl-accounts")
def lookup_gl_accounts(
    company_code: Optional[str] = Query("99"),
    search: Optional[str] = Query(None),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    """ค้นหาผังบัญชี (GSKAC1)"""
    items = search_gskac1(db, cmp_code=company_code, q=search, limit=limit)
    return {"items": items, "total": len(items)}


@router.get("/lookup/org-prefixes")
def lookup_org_prefixes(
    cmp_code: Optional[str] = Query("99"),
    search: Optional[str] = Query(None),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    """ค้นหารหัสหน่วยงานจากโครงสร้างองค์กร (GSKORG)"""
    conds = [
        'COALESCE(TRIM("STSORG"), \'\') != \'I\'',
        'TRIM(COALESCE("DIVORG", \'\')) != \'\'',
        'TRIM(COALESCE("DEPORG", \'\')) != \'\'',
    ]
    params: Dict[str, Any] = {"limit": limit}
    if cmp_code and cmp_code not in ("ALL", ""):
        conds.append('TRIM(COALESCE("CMPORG", \'\')) = :cmp')
        params["cmp"] = _s(cmp_code)
    if search and search.strip():
        q = search.strip().replace("-", "")
        params["q_raw"] = f"%{search.strip()}%"
        params["q_nodash"] = f"%{q}%"
        conds.append(
            '((TRIM(COALESCE("DIVORG", \'\')) || TRIM(COALESCE("DEPORG", \'\')) || TRIM(COALESCE("SECORG", \'\'))) ILIKE :q_nodash '
            'OR TRIM(COALESCE("TNMORG", \'\')) ILIKE :q_raw '
            'OR TRIM(COALESCE("ENMORG", \'\')) ILIKE :q_raw)'
        )
    rows = db.execute(text(f"""
        SELECT TRIM(COALESCE("CMPORG", '')) AS cmp_code,
               TRIM(COALESCE("DIVORG", '')) AS div_code,
               TRIM(COALESCE("DEPORG", '')) AS dep_code,
               TRIM(COALESCE("SECORG", '')) AS sec_code,
               TRIM(COALESCE("TNMORG", '')) AS thai_name,
               TRIM(COALESCE("ENMORG", '')) AS eng_name
        FROM iszdta."GSKORG"
        WHERE {" AND ".join(conds)}
        ORDER BY 2 ASC, 3 ASC, 4 ASC
        LIMIT :limit
    """), params).mappings().fetchall()
    items = [
        {
            "prefix": f"{r['div_code']}{r['dep_code']}{r['sec_code']}",
            "cmp_code": r["cmp_code"],
            "div_code": r["div_code"],
            "dep_code": r["dep_code"],
            "sec_code": r["sec_code"],
            "thai_name": r["thai_name"],
            "eng_name": r["eng_name"],
        }
        for r in rows
    ]
    return {"items": items, "total": len(items)}


@router.get("/kpis")
@router.get("/summary")
def get_red_plate_kpis(db: Session = Depends(get_db)):
    """Live DB Metrics for System 11 Hub Page."""
    p_row = db.execute(text("""
        SELECT COUNT(*) AS total_plates,
               COUNT(CASE WHEN TRIM(COALESCE("AVLRM1", '')) = 'Y' THEN 1 END) AS available_plates,
               COUNT(CASE WHEN TRIM(COALESCE("AVLRM1", '')) = 'N' THEN 1 END) AS borrowed_plates,
               COALESCE(SUM("PATRM1"), 0) AS total_deposit_value
        FROM iszdta."BIKRM1"
        WHERE COALESCE(TRIM("STSRM1"), '') != 'I'
    """)).mappings().first()
    d_cnt, d_sum = db.execute(text("""
        SELECT COUNT(*), COALESCE(SUM("AMTYM4"), 0)
        FROM iszdta."BIKYM4"
        WHERE COALESCE(TRIM("STSYM4"), '') != 'I'
          AND TRIM(COALESCE("DCDYM4", '')) = '120'
    """)).fetchone() or (0, 0)
    m_cnt, m_sum = db.execute(text("""
        SELECT COUNT(*), COALESCE(SUM("AMTYM5"), 0)
        FROM iszdta."BIKYM5"
        WHERE COALESCE(TRIM("STSYM5"), '') != 'I'
          AND TRIM(COALESCE("DCDYM5", '')) = '175'
    """)).fetchone() or (0, 0)
    c_cnt, c_sum = db.execute(text("""
        SELECT COUNT(*), COALESCE(SUM("AMTRT7"), 0)
        FROM iszdta."BIKRT7"
        WHERE COALESCE(TRIM("STSRT7"), '') != 'I'
          AND TRIM(COALESCE("DCDRT7", '')) = '175'
    """)).fetchone() or (0, 0)
    return {
        "total_plates": int(p_row["total_plates"] if p_row else 0),
        "available_plates": int(p_row["available_plates"] if p_row else 0),
        "borrowed_plates": int(p_row["borrowed_plates"] if p_row else 0),
        "total_deposit_value": float(p_row["total_deposit_value"] if p_row else 0),
        "deposit_receipts_count": int(d_cnt or 0),
        "deposit_receipts_amount": float(d_sum or 0),
        "advance_refunds_count": int(m_cnt or 0),
        "advance_refunds_amount": float(m_sum or 0),
        "cheques_count": int(c_cnt or 0),
        "cheques_amount": float(c_sum or 0),
    }
