"""
Receipts & Purchase Analysis (REC) API Router
Blueprint: AS/400 Library ISZLIB/RECSRC (PAQ110, PAR110, PAR120, PAR130, PAR140, PAR150, PAR160, PAR170, PAR180, PAR190)
Database: PostgreSQL schema iszdta (BIKMP3, BIKPT1, BIKOM3, BIKOM4, BIKVM1, BIKPM1)
"""
from typing import Any, Dict, List, Optional
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.database import get_db

router = APIRouter()


def format_as400_date(num_date: Optional[int]) -> str:
    """Format YYMMDD or YYYYMMDD to DD/MM/YY string (AS/400 2-digit year standard)"""
    if not num_date or num_date == 0:
        return ""
    s = str(int(num_date)).zfill(6)
    if len(s) == 6:
        yy, mm, dd = s[0:2], s[2:4], s[4:6]
        return f"{dd}/{mm}/{yy}"
    elif len(s) == 8:
        yyyy, mm, dd = s[0:4], s[4:6], s[6:8]
        yy = yyyy[-2:]
        return f"{dd}/{mm}/{yy}"
    return str(num_date)


# ─── 1. PAR110: รายงานการรับสินค้ารายวัน (Daily Goods Receipt Listing) ──────────
@router.get("/par110")
def get_par110_daily_receipts(
    company_code: Optional[str] = Query("99"),
    branch_code: Optional[str] = Query("00"),
    from_date: Optional[str] = Query(None, description="Start date DD/MM/YY or YYMMDD"),
    to_date: Optional[str] = Query(None, description="End date DD/MM/YY or YYMMDD"),
    from_vendor: Optional[str] = Query(None),
    to_vendor: Optional[str] = Query(None),
    from_product: Optional[str] = Query(None),
    to_product: Optional[str] = Query(None),
    warehouse: Optional[str] = Query(None),
    listing_by: Optional[str] = Query("6", description="1=Product, 2=Date, 3=Frame, 4=Warehouse, 5=Payment, 6=All"),
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if company_code and company_code.strip():
        conditions.append('TRIM(m."CMPMP3") = :cmp')
        params["cmp"] = company_code.strip()

    if branch_code and branch_code.strip():
        conditions.append('TRIM(m."BRNMP3") = :brn')
        params["brn"] = branch_code.strip()

    if warehouse and warehouse.strip():
        conditions.append('TRIM(m."FWHMP3") = :whs')
        params["whs"] = warehouse.strip()

    if from_vendor and from_vendor.strip():
        conditions.append('TRIM(m."VNOMP3") >= :f_vno')
        params["f_vno"] = from_vendor.strip()

    if to_vendor and to_vendor.strip():
        conditions.append('TRIM(m."VNOMP3") <= :t_vno')
        params["t_vno"] = to_vendor.strip()

    if from_product and from_product.strip():
        conditions.append('TRIM(m."PRDMP3") >= :f_prd')
        params["f_prd"] = from_product.strip()

    if to_product and to_product.strip():
        conditions.append('TRIM(m."PRDMP3") <= :t_prd')
        params["t_prd"] = to_product.strip()

    if search and search.strip():
        s = f"%{search.strip()}%"
        conditions.append('(CAST(m."DNOMP3") AS TEXT) ILIKE :s OR TRIM(m."VNOMP3") ILIKE :s OR TRIM(v."TNMVM1") ILIKE :s OR TRIM(m."PRDMP3") ILIKE :s OR TRIM(p."TN1PM1") ILIKE :s OR TRIM(m."SERMP3") ILIKE :s OR TRIM(m."RNOMP3") ILIKE :s')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    # Order By depending on listing_by
    order_clause = 'm."DODMP3" DESC, m."DNOMP3" DESC'
    if listing_by == "1":
        order_clause = 'm."PRDMP3" ASC, m."DODMP3" DESC'
    elif listing_by == "2":
        order_clause = 'm."DODMP3" ASC, m."DNOMP3" ASC'
    elif listing_by == "3":
        order_clause = 'm."SERMP3" ASC, m."DODMP3" DESC'
    elif listing_by == "4":
        order_clause = 'm."FWHMP3" ASC, m."DODMP3" DESC'

    sql_count = text(f"""
        SELECT COUNT(*), COALESCE(SUM(m."QR1MP3"), 0), COALESCE(SUM(COALESCE(m."RATMP3", m."AT1MP3", 0)), 0)
        FROM iszdta."BIKMP3" m
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(m."VNOMP3") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(m."PRDMP3") = TRIM(p."ITNPM1")
        WHERE {where_clause}
    """)
    total_count, total_qty, total_amount = db.execute(sql_count, params).fetchone() or (0, 0, 0)

    sql = text(f"""
        SELECT 
            m."STSMP3" AS status,
            m."YARMP3" AS fiscal_year,
            TRIM(m."CMPMP3") AS company_code,
            TRIM(m."BRNMP3") AS branch_code,
            TRIM(m."DCDMP3") AS doc_code,
            m."DNOMP3" AS doc_no,
            m."SEQMP3" AS seq_no,
            m."DODMP3" AS doc_date,
            TRIM(m."VNOMP3") AS vendor_code,
            COALESCE(TRIM(v."TNMVM1"), TRIM(m."VNOMP3")) AS vendor_name,
            TRIM(m."PRDMP3") AS item_code,
            COALESCE(TRIM(p."TN1PM1"), TRIM(m."PRDMP3")) AS item_name,
            TRIM(m."COLMP3") AS color_code,
            TRIM(m."SERMP3") AS frame_no,
            TRIM(m."FWHMP3") AS warehouse,
            COALESCE(m."QR1MP3", 0) AS received_qty,
            COALESCE(m."UC1MP3", 0) AS unit_cost,
            COALESCE(m."AC1MP3", 0) AS cost_amount,
            COALESCE(m."RATMP3", m."AT1MP3", 0) AS total_amount,
            COALESCE(m."VAMMP3", 0) AS vat_amount,
            TRIM(m."RNOMP3") AS invoice_ref,
            TRIM(m."DEPMP3") AS department,
            TRIM(m."NTEMP3") AS note
        FROM iszdta."BIKMP3" m
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(m."VNOMP3") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(m."PRDMP3") = TRIM(p."ITNPM1")
        WHERE {where_clause}
        ORDER BY {order_clause}
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    for r in rows:
        d = dict(r)
        d["doc_date_formatted"] = format_as400_date(d.get("doc_date"))
        items.append(d)

    return {
        "total": total_count,
        "total_qty": float(total_qty),
        "total_amount": float(total_amount),
        "items": items,
        "limit": limit,
        "offset": offset,
    }


# ─── 2. PAR120: ยอดรับสินค้าต่อเดือน/ปี ตามรหัสเจ้าหนี้ (Monthly/Yearly Receipt by Vendor) ──
@router.get("/par120")
def get_par120_vendor_receipts(
    company_code: Optional[str] = Query("99"),
    branch_code: Optional[str] = Query("00"),
    month_year: Optional[str] = Query("01/26", description="MM/YY"),
    from_vendor: Optional[str] = Query(None),
    to_vendor: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if company_code and company_code.strip():
        conditions.append('TRIM(m."CMPMP3") = :cmp')
        params["cmp"] = company_code.strip()

    if branch_code and branch_code.strip():
        conditions.append('TRIM(m."BRNMP3") = :brn')
        params["brn"] = branch_code.strip()

    if from_vendor and from_vendor.strip():
        conditions.append('TRIM(m."VNOMP3") >= :f_vno')
        params["f_vno"] = from_vendor.strip()

    if to_vendor and to_vendor.strip():
        conditions.append('TRIM(m."VNOMP3") <= :t_vno')
        params["t_vno"] = to_vendor.strip()

    if search and search.strip():
        s = f"%{search.strip()}%"
        conditions.append('(TRIM(m."VNOMP3") ILIKE :s OR TRIM(v."TNMVM1") ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    # Determine MM/YY date range (numeric YYMMDD)
    # Default: 260101 to 260131
    m_val = "01"
    y_val = "26"
    if month_year and "/" in month_year:
        parts = month_year.split("/")
        m_val = parts[0].zfill(2)
        y_val = parts[1].zfill(2)
    m_start = int(f"{y_val}{m_val}01")
    m_end = int(f"{y_val}{m_val}31")
    params["m_start"] = m_start
    params["m_end"] = m_end

    sql = text(f"""
        SELECT 
            TRIM(m."VNOMP3") AS vendor_code,
            COALESCE(TRIM(v."TNMVM1"), TRIM(m."VNOMP3")) AS vendor_name,
            COUNT(DISTINCT m."DNOMP3") AS receipt_count,
            COALESCE(SUM(CASE WHEN m."DODMP3" >= :m_start AND m."DODMP3" <= :m_end THEN m."QR1MP3" ELSE 0 END), 0) AS mtd_qty,
            COALESCE(SUM(CASE WHEN m."DODMP3" >= :m_start AND m."DODMP3" <= :m_end THEN COALESCE(m."RATMP3", m."AT1MP3", 0) ELSE 0 END), 0) AS mtd_amount,
            COALESCE(SUM(m."QR1MP3"), 0) AS ytd_qty,
            COALESCE(SUM(COALESCE(m."RATMP3", m."AT1MP3", 0)), 0) AS ytd_amount
        FROM iszdta."BIKMP3" m
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(m."VNOMP3") = TRIM(v."VNOVM1")
        WHERE {where_clause}
        GROUP BY TRIM(m."VNOMP3"), TRIM(v."TNMVM1")
        ORDER BY ytd_amount DESC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = [dict(r) for r in rows]

    total_mtd_amount = sum(float(i["mtd_amount"]) for i in items)
    total_ytd_amount = sum(float(i["ytd_amount"]) for i in items)
    total_ytd_qty = sum(int(i["ytd_qty"]) for i in items)

    return {
        "total": len(items),
        "total_mtd_amount": total_mtd_amount,
        "total_ytd_amount": total_ytd_amount,
        "total_ytd_qty": total_ytd_qty,
        "items": items,
        "limit": limit,
        "offset": offset,
    }


# ─── 3. PAR130: ยอดรับสินค้าต่อเดือน/ปี ตามรหัสสินค้า (Monthly/Yearly Receipt by Product) ──
@router.get("/par130")
def get_par130_product_receipts(
    company_code: Optional[str] = Query("99"),
    branch_code: Optional[str] = Query("00"),
    month_year: Optional[str] = Query("01/26", description="MM/YY"),
    from_product: Optional[str] = Query(None),
    to_product: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if company_code and company_code.strip():
        conditions.append('TRIM(m."CMPMP3") = :cmp')
        params["cmp"] = company_code.strip()

    if branch_code and branch_code.strip():
        conditions.append('TRIM(m."BRNMP3") = :brn')
        params["brn"] = branch_code.strip()

    if from_product and from_product.strip():
        conditions.append('TRIM(m."PRDMP3") >= :f_prd')
        params["f_prd"] = from_product.strip()

    if to_product and to_product.strip():
        conditions.append('TRIM(m."PRDMP3") <= :t_prd')
        params["t_prd"] = to_product.strip()

    if search and search.strip():
        s = f"%{search.strip()}%"
        conditions.append('(TRIM(m."PRDMP3") ILIKE :s OR TRIM(p."TN1PM1") ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    m_val = "01"
    y_val = "26"
    if month_year and "/" in month_year:
        parts = month_year.split("/")
        m_val = parts[0].zfill(2)
        y_val = parts[1].zfill(2)
    params["m_start"] = int(f"{y_val}{m_val}01")
    params["m_end"] = int(f"{y_val}{m_val}31")

    sql = text(f"""
        SELECT 
            TRIM(m."PRDMP3") AS item_code,
            COALESCE(TRIM(p."TN1PM1"), TRIM(m."PRDMP3")) AS item_name,
            COALESCE(TRIM(p."CLSPM1"), '-') AS item_class,
            COUNT(DISTINCT m."DNOMP3") AS receipt_count,
            COALESCE(SUM(CASE WHEN m."DODMP3" >= :m_start AND m."DODMP3" <= :m_end THEN m."QR1MP3" ELSE 0 END), 0) AS mtd_qty,
            COALESCE(SUM(CASE WHEN m."DODMP3" >= :m_start AND m."DODMP3" <= :m_end THEN COALESCE(m."RATMP3", m."AT1MP3", 0) ELSE 0 END), 0) AS mtd_amount,
            COALESCE(SUM(m."QR1MP3"), 0) AS ytd_qty,
            COALESCE(SUM(COALESCE(m."RATMP3", m."AT1MP3", 0)), 0) AS ytd_amount,
            ROUND(
                CASE WHEN SUM(m."QR1MP3") > 0 
                     THEN SUM(COALESCE(m."RATMP3", m."AT1MP3", 0)) / SUM(m."QR1MP3") 
                     ELSE 0 END, 2
            ) AS avg_unit_cost
        FROM iszdta."BIKMP3" m
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(m."PRDMP3") = TRIM(p."ITNPM1")
        WHERE {where_clause}
        GROUP BY TRIM(m."PRDMP3"), TRIM(p."TN1PM1"), TRIM(p."CLSPM1")
        ORDER BY ytd_amount DESC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = [dict(r) for r in rows]

    total_mtd_amount = sum(float(i["mtd_amount"]) for i in items)
    total_ytd_amount = sum(float(i["ytd_amount"]) for i in items)
    total_ytd_qty = sum(int(i["ytd_qty"]) for i in items)

    return {
        "total": len(items),
        "total_mtd_amount": total_mtd_amount,
        "total_ytd_amount": total_ytd_amount,
        "total_ytd_qty": total_ytd_qty,
        "items": items,
        "limit": limit,
        "offset": offset,
    }


# ─── 4. PAR140: ยอดรับสินค้าต่อปี ภายใต้รหัสเจ้าหนี้และรหัสสินค้า (Yearly Receipt by Vendor & Product)
@router.get("/par140")
def get_par140_vendor_product_receipts(
    company_code: Optional[str] = Query("99"),
    branch_code: Optional[str] = Query("00"),
    year: Optional[str] = Query("26", description="YY e.g. 26"),
    from_vendor: Optional[str] = Query(None),
    to_vendor: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if company_code and company_code.strip():
        conditions.append('TRIM(m."CMPMP3") = :cmp')
        params["cmp"] = company_code.strip()

    if branch_code and branch_code.strip():
        conditions.append('TRIM(m."BRNMP3") = :brn')
        params["brn"] = branch_code.strip()

    if year and year.strip():
        y_int = int(year.strip()[-2:])
        conditions.append('m."YARMP3" = :yr')
        params["yr"] = y_int

    if from_vendor and from_vendor.strip():
        conditions.append('TRIM(m."VNOMP3") >= :f_vno')
        params["f_vno"] = from_vendor.strip()

    if to_vendor and to_vendor.strip():
        conditions.append('TRIM(m."VNOMP3") <= :t_vno')
        params["t_vno"] = to_vendor.strip()

    if search and search.strip():
        s = f"%{search.strip()}%"
        conditions.append('(TRIM(m."VNOMP3") ILIKE :s OR TRIM(v."TNMVM1") ILIKE :s OR TRIM(m."PRDMP3") ILIKE :s OR TRIM(p."TN1PM1") ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            TRIM(m."VNOMP3") AS vendor_code,
            COALESCE(TRIM(v."TNMVM1"), TRIM(m."VNOMP3")) AS vendor_name,
            TRIM(m."PRDMP3") AS item_code,
            COALESCE(TRIM(p."TN1PM1"), TRIM(m."PRDMP3")) AS item_name,
            COUNT(DISTINCT m."DNOMP3") AS receipt_count,
            COALESCE(SUM(m."QR1MP3"), 0) AS yearly_qty,
            COALESCE(SUM(COALESCE(m."RATMP3", m."AT1MP3", 0)), 0) AS yearly_amount,
            MAX(m."UC1MP3") AS latest_unit_cost
        FROM iszdta."BIKMP3" m
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(m."VNOMP3") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(m."PRDMP3") = TRIM(p."ITNPM1")
        WHERE {where_clause}
        GROUP BY TRIM(m."VNOMP3"), TRIM(v."TNMVM1"), TRIM(m."PRDMP3"), TRIM(p."TN1PM1")
        ORDER BY yearly_amount DESC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = [dict(r) for r in rows]

    total_yearly_amount = sum(float(i["yearly_amount"]) for i in items)
    total_yearly_qty = sum(int(i["yearly_qty"]) for i in items)

    return {
        "total": len(items),
        "total_yearly_amount": total_yearly_amount,
        "total_yearly_qty": total_yearly_qty,
        "items": items,
        "limit": limit,
        "offset": offset,
    }


# ─── 5. PAR150: ยอดรับสินค้าต่อปี ภายใต้รหัสสินค้า (Yearly Receipt Amount by Product) ──────
@router.get("/par150")
def get_par150_yearly_product_receipts(
    company_code: Optional[str] = Query("99"),
    branch_code: Optional[str] = Query("00"),
    year: Optional[str] = Query("26", description="YY e.g. 26"),
    from_product: Optional[str] = Query(None),
    to_product: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if company_code and company_code.strip():
        conditions.append('TRIM(m."CMPMP3") = :cmp')
        params["cmp"] = company_code.strip()

    if branch_code and branch_code.strip():
        conditions.append('TRIM(m."BRNMP3") = :brn')
        params["brn"] = branch_code.strip()

    if year and year.strip():
        y_int = int(year.strip()[-2:])
        conditions.append('m."YARMP3" = :yr')
        params["yr"] = y_int

    if from_product and from_product.strip():
        conditions.append('TRIM(m."PRDMP3") >= :f_prd')
        params["f_prd"] = from_product.strip()

    if to_product and to_product.strip():
        conditions.append('TRIM(m."PRDMP3") <= :t_prd')
        params["t_prd"] = to_product.strip()

    if search and search.strip():
        s = f"%{search.strip()}%"
        conditions.append('(TRIM(m."PRDMP3") ILIKE :s OR TRIM(p."TN1PM1") ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    # First get total amount for percentage share calculation
    sql_grand = text(f'SELECT COALESCE(SUM(COALESCE(m."RATMP3", m."AT1MP3", 0)), 0) FROM iszdta."BIKMP3" m WHERE {where_clause}')
    grand_total = float(db.execute(sql_grand, params).scalar() or 0)

    sql = text(f"""
        SELECT 
            TRIM(m."PRDMP3") AS item_code,
            COALESCE(TRIM(p."TN1PM1"), TRIM(m."PRDMP3")) AS item_name,
            COALESCE(TRIM(p."CLSPM1"), '-') AS item_class,
            COALESCE(SUM(m."QR1MP3"), 0) AS yearly_qty,
            ROUND(
                CASE WHEN SUM(m."QR1MP3") > 0 
                     THEN SUM(COALESCE(m."RATMP3", m."AT1MP3", 0)) / SUM(m."QR1MP3") 
                     ELSE 0 END, 2
            ) AS avg_unit_cost,
            COALESCE(SUM(COALESCE(m."RATMP3", m."AT1MP3", 0)), 0) AS yearly_total_amount,
            ROUND(
                CASE WHEN {grand_total} > 0 
                     THEN (SUM(COALESCE(m."RATMP3", m."AT1MP3", 0)) * 100.0 / {grand_total}) 
                     ELSE 0 END, 2
            ) AS percentage_share
        FROM iszdta."BIKMP3" m
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(m."PRDMP3") = TRIM(p."ITNPM1")
        WHERE {where_clause}
        GROUP BY TRIM(m."PRDMP3"), TRIM(p."TN1PM1"), TRIM(p."CLSPM1")
        ORDER BY yearly_total_amount DESC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = [dict(r) for r in rows]

    total_yearly_qty = sum(int(i["yearly_qty"]) for i in items)

    return {
        "total": len(items),
        "grand_total_amount": grand_total,
        "total_yearly_qty": total_yearly_qty,
        "items": items,
        "limit": limit,
        "offset": offset,
    }


# ─── 6. PAR160: ยอดรับสินค้าต่อปี ภายใต้รหัสงาน/คัสซี (Yearly Receipt by Serial & Product) ───
@router.get("/par160")
def get_par160_serial_receipts(
    company_code: Optional[str] = Query("99"),
    branch_code: Optional[str] = Query("00"),
    year: Optional[str] = Query("26", description="YY e.g. 26"),
    from_frame: Optional[str] = Query(None),
    to_frame: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    conditions = ["TRIM(m.\"SERMP3\") != ''"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if company_code and company_code.strip():
        conditions.append('TRIM(m."CMPMP3") = :cmp')
        params["cmp"] = company_code.strip()

    if branch_code and branch_code.strip():
        conditions.append('TRIM(m."BRNMP3") = :brn')
        params["brn"] = branch_code.strip()

    if year and year.strip():
        y_int = int(year.strip()[-2:])
        conditions.append('m."YARMP3" = :yr')
        params["yr"] = y_int

    if from_frame and from_frame.strip():
        conditions.append('TRIM(m."SERMP3") >= :f_frame')
        params["f_frame"] = from_frame.strip()

    if to_frame and to_frame.strip():
        conditions.append('TRIM(m."SERMP3") <= :t_frame')
        params["t_frame"] = to_frame.strip()

    if search and search.strip():
        s = f"%{search.strip()}%"
        conditions.append('(TRIM(m."SERMP3") ILIKE :s OR TRIM(m."PRDMP3") ILIKE :s OR TRIM(p."TN1PM1") ILIKE :s OR TRIM(m."VNOMP3") ILIKE :s OR TRIM(v."TNMVM1") ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f"""
        SELECT COUNT(*), COALESCE(SUM(COALESCE(m."RATMP3", m."AT1MP3", 0)), 0)
        FROM iszdta."BIKMP3" m
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(m."VNOMP3") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(m."PRDMP3") = TRIM(p."ITNPM1")
        WHERE {where_clause}
    """)
    total_count, total_amount = db.execute(sql_count, params).fetchone() or (0, 0)

    sql = text(f"""
        SELECT 
            TRIM(m."SERMP3") AS frame_no,
            TRIM(m."PRDMP3") AS item_code,
            COALESCE(TRIM(p."TN1PM1"), TRIM(m."PRDMP3")) AS item_name,
            TRIM(m."COLMP3") AS color_code,
            TRIM(m."VNOMP3") AS vendor_code,
            COALESCE(TRIM(v."TNMVM1"), TRIM(m."VNOMP3")) AS vendor_name,
            m."DODMP3" AS receipt_date,
            m."DNOMP3" AS doc_no,
            TRIM(m."RNOMP3") AS invoice_ref,
            COALESCE(m."RATMP3", m."AT1MP3", 0) AS receipt_amount,
            TRIM(m."FWHMP3") AS warehouse
        FROM iszdta."BIKMP3" m
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(m."VNOMP3") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(m."PRDMP3") = TRIM(p."ITNPM1")
        WHERE {where_clause}
        ORDER BY m."DODMP3" DESC, m."SERMP3" ASC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    for r in rows:
        d = dict(r)
        d["receipt_date_formatted"] = format_as400_date(d.get("receipt_date"))
        items.append(d)

    return {
        "total": total_count,
        "total_amount": float(total_amount),
        "items": items,
        "limit": limit,
        "offset": offset,
    }


# ─── 7. PAR170: รายงานวิเคราะห์อันดับยอดรับสินค้า (Top Ranking Receipt Analysis) ──
@router.get("/par170")
def get_par170_ranking(
    company_code: Optional[str] = Query("99"),
    branch_code: Optional[str] = Query("00"),
    month_year: Optional[str] = Query("01/26", description="MM/YY"),
    ranking_by: Optional[str] = Query("1", description="1=Vendor, 2=Product, 3=Frame"),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit}

    if company_code and company_code.strip():
        conditions.append('TRIM(m."CMPMP3") = :cmp')
        params["cmp"] = company_code.strip()

    if branch_code and branch_code.strip():
        conditions.append('TRIM(m."BRNMP3") = :brn')
        params["brn"] = branch_code.strip()

    where_clause = " AND ".join(conditions)

    if ranking_by == "2":  # By Product
        sql = text(f"""
            SELECT 
                TRIM(m."PRDMP3") AS code,
                COALESCE(TRIM(p."TN1PM1"), TRIM(m."PRDMP3")) AS name,
                'สินค้า' AS category,
                COALESCE(SUM(m."QR1MP3"), 0) AS total_qty,
                COALESCE(SUM(COALESCE(m."RATMP3", m."AT1MP3", 0)), 0) AS total_amount
            FROM iszdta."BIKMP3" m
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(m."PRDMP3") = TRIM(p."ITNPM1")
            WHERE {where_clause}
            GROUP BY TRIM(m."PRDMP3"), TRIM(p."TN1PM1")
            ORDER BY total_amount DESC
            LIMIT :limit
        """)
    elif ranking_by == "3":  # By Frame/Chassis
        sql = text(f"""
            SELECT 
                TRIM(m."SERMP3") AS code,
                COALESCE(TRIM(p."TN1PM1"), TRIM(m."PRDMP3")) AS name,
                'คัสซี/ตัวถัง' AS category,
                COALESCE(SUM(m."QR1MP3"), 0) AS total_qty,
                COALESCE(SUM(COALESCE(m."RATMP3", m."AT1MP3", 0)), 0) AS total_amount
            FROM iszdta."BIKMP3" m
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(m."PRDMP3") = TRIM(p."ITNPM1")
            WHERE {where_clause} AND TRIM(m."SERMP3") != ''
            GROUP BY TRIM(m."SERMP3"), TRIM(p."TN1PM1"), TRIM(m."PRDMP3")
            ORDER BY total_amount DESC
            LIMIT :limit
        """)
    else:  # By Vendor (Default: 1)
        sql = text(f"""
            SELECT 
                TRIM(m."VNOMP3") AS code,
                COALESCE(TRIM(v."TNMVM1"), TRIM(m."VNOMP3")) AS name,
                'เจ้าหนี้' AS category,
                COALESCE(SUM(m."QR1MP3"), 0) AS total_qty,
                COALESCE(SUM(COALESCE(m."RATMP3", m."AT1MP3", 0)), 0) AS total_amount
            FROM iszdta."BIKMP3" m
            LEFT JOIN iszdta."BIKVM1" v ON TRIM(m."VNOMP3") = TRIM(v."VNOVM1")
            WHERE {where_clause}
            GROUP BY TRIM(m."VNOMP3"), TRIM(v."TNMVM1")
            ORDER BY total_amount DESC
            LIMIT :limit
        """)

    rows = db.execute(sql, params).mappings().fetchall()
    grand_total = sum(float(r["total_amount"]) for r in rows)

    items = []
    cum_pct = 0.0
    for idx, r in enumerate(rows, start=1):
        amt = float(r["total_amount"])
        pct = (amt * 100.0 / grand_total) if grand_total > 0 else 0.0
        cum_pct += pct
        items.append({
            "rank": idx,
            "code": r["code"],
            "name": r["name"],
            "category": r["category"],
            "total_qty": int(r["total_qty"]),
            "total_amount": amt,
            "percentage": round(pct, 2),
            "cumulative_percentage": round(min(cum_pct, 100.0), 2),
        })

    return {
        "ranking_by": ranking_by,
        "total_amount": grand_total,
        "items": items,
    }


# ─── 8. PAR180: รายงานประวัติการส่งสินค้า เทียบจากวันสั่ง / ยอดรับสินค้าคลังสินค้า ─────
@router.get("/par180")
def get_par180_warehouse_deliveries(
    company_code: Optional[str] = Query("99"),
    branch_code: Optional[str] = Query("00"),
    month_year: Optional[str] = Query("01/26", description="MM/YY"),
    from_warehouse: Optional[str] = Query(None),
    to_warehouse: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if company_code and company_code.strip():
        conditions.append('TRIM(m."CMPMP3") = :cmp')
        params["cmp"] = company_code.strip()

    if branch_code and branch_code.strip():
        conditions.append('TRIM(m."BRNMP3") = :brn')
        params["brn"] = branch_code.strip()

    if from_warehouse and from_warehouse.strip():
        conditions.append('TRIM(m."FWHMP3") >= :f_whs')
        params["f_whs"] = from_warehouse.strip()

    if to_warehouse and to_warehouse.strip():
        conditions.append('TRIM(m."FWHMP3") <= :t_whs')
        params["t_whs"] = to_warehouse.strip()

    if search and search.strip():
        s = f"%{search.strip()}%"
        conditions.append('(TRIM(m."FWHMP3") ILIKE :s OR TRIM(m."VNOMP3") ILIKE :s OR TRIM(v."TNMVM1") ILIKE :s OR TRIM(m."PRDMP3") ILIKE :s OR TRIM(p."TN1PM1") ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f'SELECT COUNT(*), COALESCE(SUM(COALESCE(m."RATMP3", m."AT1MP3", 0)), 0) FROM iszdta."BIKMP3" m WHERE {where_clause}')
    total_count, total_amount = db.execute(sql_count, params).fetchone() or (0, 0)

    sql = text(f"""
        SELECT 
            TRIM(m."FWHMP3") AS warehouse,
            TRIM(m."VNOMP3") AS vendor_code,
            COALESCE(TRIM(v."TNMVM1"), TRIM(m."VNOMP3")) AS vendor_name,
            TRIM(m."PRDMP3") AS item_code,
            COALESCE(TRIM(p."TN1PM1"), TRIM(m."PRDMP3")) AS item_name,
            m."DNOMP3" AS doc_no,
            m."DODMP3" AS receipt_date,
            m."SDTMP3" AS promised_date,
            COALESCE(m."QR1MP3", 0) AS received_qty,
            COALESCE(m."RATMP3", m."AT1MP3", 0) AS total_amount,
            TRIM(m."RNOMP3") AS invoice_ref
        FROM iszdta."BIKMP3" m
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(m."VNOMP3") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(m."PRDMP3") = TRIM(p."ITNPM1")
        WHERE {where_clause}
        ORDER BY m."DODMP3" DESC, m."FWHMP3" ASC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    for r in rows:
        d = dict(r)
        d["receipt_date_formatted"] = format_as400_date(d.get("receipt_date"))
        d["promised_date_formatted"] = format_as400_date(d.get("promised_date"))
        items.append(d)

    return {
        "total": total_count,
        "total_amount": float(total_amount),
        "items": items,
        "limit": limit,
        "offset": offset,
    }


# ─── 9. PAR190: รายงานประวัติการส่งคืนสินค้า (Goods Return History) ───────────────
@router.get("/par190")
def get_par190_returns(
    company_code: Optional[str] = Query("99"),
    branch_code: Optional[str] = Query("00"),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    # Returns or credit adjustments from BIKMP3 or BIKOM3
    conditions = ["(m.\"MOVMP3\" IN ('12', '13', '14') OR m.\"DCDMP3\" IN ('614', '615') OR m.\"QR1MP3\" < 0 OR m.\"NTEMP3\" ILIKE '%คืน%')"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if company_code and company_code.strip():
        conditions.append('TRIM(m."CMPMP3") = :cmp')
        params["cmp"] = company_code.strip()

    if branch_code and branch_code.strip():
        conditions.append('TRIM(m."BRNMP3") = :brn')
        params["brn"] = branch_code.strip()

    if search and search.strip():
        s = f"%{search.strip()}%"
        conditions.append('(TRIM(m."VNOMP3") ILIKE :s OR TRIM(v."TNMVM1") ILIKE :s OR TRIM(m."PRDMP3") ILIKE :s OR TRIM(p."TN1PM1") ILIKE :s OR (CAST(m."DNOMP3") AS TEXT) ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f"""
        SELECT COUNT(*), COALESCE(SUM(ABS(m."QR1MP3")), 0), COALESCE(SUM(COALESCE(m."RATMP3", m."AT1MP3", 0)), 0)
        FROM iszdta."BIKMP3" m
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(m."VNOMP3") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(m."PRDMP3") = TRIM(p."ITNPM1")
        WHERE {where_clause}
    """)
    total_count, total_qty, total_amount = db.execute(sql_count, params).fetchone() or (0, 0, 0)

    sql = text(f"""
        SELECT 
            m."DODMP3" AS return_date,
            TRIM(m."DCDMP3") AS doc_code,
            m."DNOMP3" AS doc_no,
            TRIM(m."VNOMP3") AS vendor_code,
            COALESCE(TRIM(v."TNMVM1"), TRIM(m."VNOMP3")) AS vendor_name,
            TRIM(m."PRDMP3") AS item_code,
            COALESCE(TRIM(p."TN1PM1"), TRIM(m."PRDMP3")) AS item_name,
            TRIM(m."SERMP3") AS frame_no,
            COALESCE(ABS(m."QR1MP3"), 0) AS return_qty,
            COALESCE(m."RATMP3", m."AT1MP3", 0) AS return_amount,
            COALESCE(TRIM(m."NTEMP3"), 'ส่งคืน / หักยอด') AS reason,
            TRIM(m."FWHMP3") AS warehouse
        FROM iszdta."BIKMP3" m
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(m."VNOMP3") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(m."PRDMP3") = TRIM(p."ITNPM1")
        WHERE {where_clause}
        ORDER BY m."DODMP3" DESC, m."DNOMP3" DESC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    for r in rows:
        d = dict(r)
        d["return_date_formatted"] = format_as400_date(d.get("return_date"))
        items.append(d)

    return {
        "total": total_count,
        "total_qty": float(total_qty),
        "total_amount": float(total_amount),
        "items": items,
        "limit": limit,
        "offset": offset,
    }


# ─── 10. PAQ110: สอบถามข้อมูลระบบวิเคราะห์การรับสินค้า (Inquiry Hub) ─────────────
@router.get("/paq110")
def get_paq110_inquiry(
    tab: str = Query("vendors", description="vendors, products, dates, chassis, rankings"),
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    if tab == "vendors":
        # Return vendors with receipt stats
        cond = ""
        p: Dict[str, Any] = {"limit": limit, "offset": offset}
        if search and search.strip():
            cond = 'WHERE (TRIM(m."VNOMP3") ILIKE :s OR TRIM(v."TNMVM1") ILIKE :s)'
            p["s"] = f"%{search.strip()}%"

        sql = text(f"""
            SELECT 
                TRIM(m."VNOMP3") AS vendor_code,
                COALESCE(TRIM(v."TNMVM1"), TRIM(m."VNOMP3")) AS vendor_name,
                COUNT(DISTINCT m."DNOMP3") AS receipt_count,
                COALESCE(SUM(m."QR1MP3"), 0) AS total_qty,
                COALESCE(SUM(COALESCE(m."RATMP3", m."AT1MP3", 0)), 0) AS total_amount,
                MAX(m."DODMP3") AS last_receipt_date
            FROM iszdta."BIKMP3" m
            LEFT JOIN iszdta."BIKVM1" v ON TRIM(m."VNOMP3") = TRIM(v."VNOVM1")
            {cond}
            GROUP BY TRIM(m."VNOMP3"), TRIM(v."TNMVM1")
            ORDER BY total_amount DESC
            LIMIT :limit OFFSET :offset
        """)
        rows = db.execute(sql, p).mappings().fetchall()
        items = []
        for r in rows:
            d = dict(r)
            d["last_receipt_date_formatted"] = format_as400_date(d.get("last_receipt_date"))
            items.append(d)
        return {"tab": tab, "total": len(items), "items": items}

    elif tab == "products":
        cond = ""
        p: Dict[str, Any] = {"limit": limit, "offset": offset}
        if search and search.strip():
            cond = 'WHERE (TRIM(m."PRDMP3") ILIKE :s OR TRIM(p."TN1PM1") ILIKE :s)'
            p["s"] = f"%{search.strip()}%"

        sql = text(f"""
            SELECT 
                TRIM(m."PRDMP3") AS item_code,
                COALESCE(TRIM(p."TN1PM1"), TRIM(m."PRDMP3")) AS item_name,
                COALESCE(TRIM(p."CLSPM1"), '-') AS item_class,
                COUNT(DISTINCT m."DNOMP3") AS receipt_count,
                COALESCE(SUM(m."QR1MP3"), 0) AS total_qty,
                COALESCE(SUM(COALESCE(m."RATMP3", m."AT1MP3", 0)), 0) AS total_amount,
                MAX(m."DODMP3") AS last_receipt_date
            FROM iszdta."BIKMP3" m
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(m."PRDMP3") = TRIM(p."ITNPM1")
            {cond}
            GROUP BY TRIM(m."PRDMP3"), TRIM(p."TN1PM1"), TRIM(p."CLSPM1")
            ORDER BY total_amount DESC
            LIMIT :limit OFFSET :offset
        """)
        rows = db.execute(sql, p).mappings().fetchall()
        items = []
        for r in rows:
            d = dict(r)
            d["last_receipt_date_formatted"] = format_as400_date(d.get("last_receipt_date"))
            items.append(d)
        return {"tab": tab, "total": len(items), "items": items}

    elif tab == "chassis":
        cond = 'WHERE TRIM(m."SERMP3") != \'\''
        p: Dict[str, Any] = {"limit": limit, "offset": offset}
        if search and search.strip():
            cond += ' AND (TRIM(m."SERMP3") ILIKE :s OR TRIM(m."PRDMP3") ILIKE :s OR TRIM(p."TN1PM1") ILIKE :s)'
            p["s"] = f"%{search.strip()}%"

        sql = text(f"""
            SELECT 
                TRIM(m."SERMP3") AS frame_no,
                TRIM(m."PRDMP3") AS item_code,
                COALESCE(TRIM(p."TN1PM1"), TRIM(m."PRDMP3")) AS item_name,
                TRIM(m."COLMP3") AS color_code,
                TRIM(m."VNOMP3") AS vendor_code,
                COALESCE(TRIM(v."TNMVM1"), TRIM(m."VNOMP3")) AS vendor_name,
                m."DODMP3" AS receipt_date,
                m."DNOMP3" AS doc_no,
                COALESCE(m."RATMP3", m."AT1MP3", 0) AS receipt_amount,
                TRIM(m."FWHMP3") AS warehouse
            FROM iszdta."BIKMP3" m
            LEFT JOIN iszdta."BIKVM1" v ON TRIM(m."VNOMP3") = TRIM(v."VNOVM1")
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(m."PRDMP3") = TRIM(p."ITNPM1")
            {cond}
            ORDER BY m."DODMP3" DESC
            LIMIT :limit OFFSET :offset
        """)
        rows = db.execute(sql, p).mappings().fetchall()
        items = []
        for r in rows:
            d = dict(r)
            d["receipt_date_formatted"] = format_as400_date(d.get("receipt_date"))
            items.append(d)
        return {"tab": tab, "total": len(items), "items": items}

    else:  # default "dates"
        return get_par110_daily_receipts(search=search, limit=limit, offset=offset, db=db)
