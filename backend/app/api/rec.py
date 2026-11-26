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
            COALESCE(TRIM(p."ITCPM1"), '-') AS item_class,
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
        GROUP BY TRIM(m."PRDMP3"), TRIM(p."TN1PM1"), TRIM(p."ITCPM1")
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
            COALESCE(TRIM(p."ITCPM1"), '-') AS item_class,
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
        GROUP BY TRIM(m."PRDMP3"), TRIM(p."TN1PM1"), TRIM(p."ITCPM1")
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


# ─── 10. PAQ110: สอบถามข้อมูลระบบวิเคราะห์การรับสินค้า (14 F-Keys AS/400 Inquiry Hub) ─────────────
THAI_MONTHS = {
    1: "มกราคม",
    2: "กุมภาพันธ์",
    3: "มีนาคม",
    4: "เมษายน",
    5: "พฤษภาคม",
    6: "มิถุนายน",
    7: "กรกฎาคม",
    8: "สิงหาคม",
    9: "กันยายน",
    10: "ตุลาคม",
    11: "พฤศจิกายน",
    12: "ธันวาคม",
}


def parse_as400_date_yymmdd(date_str: Optional[str]) -> Optional[int]:
    """Convert DD/MM/YY, DDMMYY, YYYY-MM-DD, or YYMMDD into 6-digit integer YYMMDD."""
    if not date_str or not str(date_str).strip():
        return None
    s = str(date_str).strip()
    try:
        if "/" in s:
            parts = s.split("/")
            if len(parts) == 3:
                dd = parts[0].zfill(2)
                mm = parts[1].zfill(2)
                yy = parts[2][-2:].zfill(2)
                return int(f"{yy}{mm}{dd}")
        elif "-" in s:
            parts = s.split("-")
            if len(parts) == 3:
                yy = parts[0][-2:].zfill(2)
                mm = parts[1].zfill(2)
                dd = parts[2].zfill(2)
                return int(f"{yy}{mm}{dd}")
        elif len(s) == 6 and s.isdigit():
            # Check if DDMMYY or YYMMDD: if first 2 digits > 31 or month in 2..3 is <= 12
            p1, p2, p3 = int(s[0:2]), int(s[2:4]), int(s[4:6])
            if p2 <= 12 and p3 <= 31 and p1 in (24, 25, 26, 27):
                return int(s)
            return int(f"{s[4:6]}{s[2:4]}{s[0:2]}")
    except Exception:
        return None
    return None


def parse_paq_month_year(month_year: Optional[str]) -> tuple[int, int]:
    """Parse MM/YY, MMYY, or 3-digit MYY (e.g. 126 -> 01/26) into (mm, yy). Defaults to (1, 26)."""
    if not month_year or not str(month_year).strip():
        return (1, 26)
    s = str(month_year).strip().replace("-", "/")
    try:
        if "/" in s:
            parts = s.split("/")
            mm = max(1, min(12, int(parts[0])))
            yy = int(parts[1][-2:])
            return (mm, yy)
        digits = "".join(ch for ch in s if ch.isdigit())
        if len(digits) == 4:
            mm = max(1, min(12, int(digits[0:2])))
            yy = int(digits[2:4])
            return (mm, yy)
        elif len(digits) == 3:
            mm = max(1, min(12, int(digits[0:1])))
            yy = int(digits[1:3])
            return (mm, yy)
        elif len(digits) == 2:
            return (1, int(digits))
    except Exception:
        pass
    return (1, 26)


def get_doc_type_label(doc_code: Optional[str]) -> str:
    c = (doc_code or "").strip()
    if c == "611":
        return "รับรถยนต์"
    elif c == "612":
        return "รับสั่งผลิต"
    elif c == "613":
        return "รับของแถม"
    elif c == "614":
        return "รับสินค้าอื่นๆ"
    elif c == "231":
        return "เพิ่มหนี้ราคา"
    elif c == "232":
        return "เพิ่มหนี้เจ้าหนี้"
    elif c == "251":
        return "ลดหนี้ราคา"
    elif c == "252":
        return "ลดหนี้เจ้าหนี้"
    elif c == "253":
        return "ส่งคืนผู้ขาย"
    elif c == "254":
        return "ยกเลิกใบรับ"
    return c or "ใบรับสินค้า"


@router.get("/paq110/lookups")
def get_paq110_lookups(db: Session = Depends(get_db)):
    """Return Company, Branch, Department, and Document Type lookups from BIKCDE for PAQ110C."""
    cmp_rows = db.execute(text("""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name
        FROM iszdta."BIKCDE"
        WHERE TRIM("CIDCDE") = 'CM' AND TRIM("CNOCDE") != '' AND COALESCE(TRIM("STSCDE"), 'A') = 'A'
        ORDER BY TRIM("CNOCDE")
    """)).mappings().fetchall()

    brn_rows = db.execute(text("""
        SELECT TRIM("CNOCDE") AS full_code, TRIM("TNMCDE") AS name
        FROM iszdta."BIKCDE"
        WHERE TRIM("CIDCDE") = 'BN' AND TRIM("CNOCDE") != '' AND COALESCE(TRIM("STSCDE"), 'A') = 'A'
        ORDER BY TRIM("CNOCDE")
    """)).mappings().fetchall()
    branches = []
    seen_brn = set()
    for r in brn_rows:
        fc = r["full_code"]
        comp = fc[:2] if len(fc) >= 4 else ""
        bcode = fc[2:4] if len(fc) >= 4 else fc
        key = (comp, bcode)
        if key not in seen_brn:
            seen_brn.add(key)
            branches.append({
                "code": bcode,
                "name": r["name"],
                "company_code": comp,
            })

    dep_rows = db.execute(text("""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name
        FROM iszdta."BIKCDE"
        WHERE TRIM("CIDCDE") = 'DP' AND TRIM("CNOCDE") != '' AND COALESCE(TRIM("STSCDE"), 'A') = 'A'
        ORDER BY TRIM("CNOCDE")
    """)).mappings().fetchall()

    doc_types = [
        {"code": "611", "name": "เอกสารการรับสินค้า (รถยนต์)"},
        {"code": "612", "name": "เอกสารการรับสินค้า (สั่งผลิต)"},
        {"code": "613", "name": "เอกสารใบรับของแถม"},
        {"code": "614", "name": "เอกสารใบรับสินค้าอื่นๆ"},
        {"code": "231", "name": "เพิ่มหนี้-ปรับราคาซื้อ"},
        {"code": "232", "name": "เพิ่มหนี้-เจ้าหนี้การค้า"},
        {"code": "251", "name": "ลดหนี้-ปรับราคาซื้อ"},
        {"code": "252", "name": "ลดหนี้-เจ้าหนี้การค้า"},
        {"code": "253", "name": "ลดหนี้-ส่งคืนสินค้าผู้ขาย"},
        {"code": "254", "name": "ลดหนี้-ยกเลิกใบรับสินค้า"},
    ]

    return {
        "companies": [dict(r) for r in cmp_rows],
        "branches": branches,
        "departments": [dict(r) for r in dep_rows],
        "doc_types": doc_types,
    }


@router.get("/paq110")
def get_paq110_inquiry(
    tab: str = Query("F3", description="F1..F14, CHASSIS_LOOKUP, or legacy vendors/products/dates/chassis"),
    company_code: Optional[str] = Query(None),
    branch_code: Optional[str] = Query(None),
    dept_code: Optional[str] = Query(None),
    doc_code: Optional[str] = Query(None),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    month_year: Optional[str] = Query("01/26", description="MM/YY e.g. 01/26"),
    vendor_code: Optional[str] = Query(None),
    product_code: Optional[str] = Query(None),
    frame_no: Optional[str] = Query(None),
    doc_no: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=2000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    tab_upper = (tab or "F3").strip().upper()

    # ── Common BIKMP3 filter helper ──
    def build_mp3_filters(
        use_date_range: bool = True,
        use_vendor: bool = True,
        use_product: bool = True,
        use_frame: bool = True,
        require_frame: bool = False,
    ) -> tuple[str, Dict[str, Any]]:
        conds = ["1=1"]
        p: Dict[str, Any] = {"limit": limit, "offset": offset}

        if company_code and company_code.strip() and company_code.strip().upper() != "ALL":
            conds.append('TRIM(m."CMPMP3") = :cmp')
            p["cmp"] = company_code.strip()

        if branch_code and branch_code.strip() and branch_code.strip().upper() != "ALL":
            conds.append('TRIM(m."BRNMP3") = :brn')
            p["brn"] = branch_code.strip()

        if dept_code and dept_code.strip() and dept_code.strip().upper() != "ALL":
            conds.append('TRIM(m."DEPMP3") = :dep')
            p["dep"] = dept_code.strip()

        if doc_code and doc_code.strip() and doc_code.strip().upper() != "ALL":
            conds.append('TRIM(m."DCDMP3") = :dcd')
            p["dcd"] = doc_code.strip()

        if use_date_range:
            d_from = parse_as400_date_yymmdd(from_date)
            d_to = parse_as400_date_yymmdd(to_date)
            if d_from:
                conds.append('m."DODMP3" >= :d_from')
                p["d_from"] = d_from
            if d_to:
                conds.append('m."DODMP3" <= :d_to')
                p["d_to"] = d_to

        if use_vendor and vendor_code and vendor_code.strip():
            conds.append('TRIM(m."VNOMP3") ILIKE :vno')
            p["vno"] = f"%{vendor_code.strip()}%"

        if use_product and product_code and product_code.strip():
            conds.append('TRIM(m."PRDMP3") ILIKE :prd')
            p["prd"] = f"%{product_code.strip()}%"

        if require_frame:
            conds.append("TRIM(m.\"SERMP3\") != ''")

        if use_frame and frame_no and frame_no.strip():
            conds.append('TRIM(m."SERMP3") ILIKE :ser')
            p["ser"] = f"%{frame_no.strip()}%"

        if doc_no and doc_no.strip():
            conds.append('(CAST(m."DNOMP3" AS TEXT) ILIKE :dno OR TRIM(m."RNOMP3") ILIKE :dno)')
            p["dno"] = f"%{doc_no.strip().lstrip('0') or doc_no.strip()}%"

        if search and search.strip():
            conds.append(
                '(CAST(m."DNOMP3" AS TEXT) ILIKE :s OR TRIM(m."VNOMP3") ILIKE :s '
                'OR TRIM(COALESCE(v."TNMVM1", \'\')) ILIKE :s OR TRIM(m."PRDMP3") ILIKE :s '
                'OR TRIM(COALESCE(p."TN1PM1", \'\')) ILIKE :s OR TRIM(m."SERMP3") ILIKE :s '
                'OR TRIM(m."RNOMP3") ILIKE :s)'
            )
            p["s"] = f"%{search.strip()}%"

        return " AND ".join(conds), p

    # ── Legacy Tabs Compatibility ──
    if tab == "vendors":
        cond = ""
        p_leg: Dict[str, Any] = {"limit": limit, "offset": offset}
        if search and search.strip():
            cond = 'WHERE (TRIM(m."VNOMP3") ILIKE :s OR TRIM(v."TNMVM1") ILIKE :s)'
            p_leg["s"] = f"%{search.strip()}%"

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
        rows = db.execute(sql, p_leg).mappings().fetchall()
        items = []
        for r in rows:
            d = dict(r)
            d["last_receipt_date_formatted"] = format_as400_date(d.get("last_receipt_date"))
            items.append(d)
        return {"tab": tab, "total": len(items), "items": items}

    elif tab == "products":
        cond = ""
        p_leg = {"limit": limit, "offset": offset}
        if search and search.strip():
            cond = 'WHERE (TRIM(m."PRDMP3") ILIKE :s OR TRIM(p."TN1PM1") ILIKE :s)'
            p_leg["s"] = f"%{search.strip()}%"

        sql = text(f"""
            SELECT 
                TRIM(m."PRDMP3") AS item_code,
                COALESCE(TRIM(p."TN1PM1"), TRIM(m."PRDMP3")) AS item_name,
                COALESCE(TRIM(p."ITCPM1"), '-') AS item_class,
                COUNT(DISTINCT m."DNOMP3") AS receipt_count,
                COALESCE(SUM(m."QR1MP3"), 0) AS total_qty,
                COALESCE(SUM(COALESCE(m."RATMP3", m."AT1MP3", 0)), 0) AS total_amount,
                MAX(m."DODMP3") AS last_receipt_date
            FROM iszdta."BIKMP3" m
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(m."PRDMP3") = TRIM(p."ITNPM1")
            {cond}
            GROUP BY TRIM(m."PRDMP3"), TRIM(p."TN1PM1"), TRIM(p."ITCPM1")
            ORDER BY total_amount DESC
            LIMIT :limit OFFSET :offset
        """)
        rows = db.execute(sql, p_leg).mappings().fetchall()
        items = []
        for r in rows:
            d = dict(r)
            d["last_receipt_date_formatted"] = format_as400_date(d.get("last_receipt_date"))
            items.append(d)
        return {"tab": tab, "total": len(items), "items": items}

    elif tab == "chassis":
        cond = 'WHERE TRIM(m."SERMP3") != \'\''
        p_leg = {"limit": limit, "offset": offset}
        if search and search.strip():
            cond += ' AND (TRIM(m."SERMP3") ILIKE :s OR TRIM(m."PRDMP3") ILIKE :s OR TRIM(p."TN1PM1") ILIKE :s)'
            p_leg["s"] = f"%{search.strip()}%"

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
        rows = db.execute(sql, p_leg).mappings().fetchall()
        items = []
        for r in rows:
            d = dict(r)
            d["receipt_date_formatted"] = format_as400_date(d.get("receipt_date"))
            items.append(d)
        return {"tab": tab, "total": len(items), "items": items}

    elif tab == "dates":
        return get_par110_daily_receipts(search=search, limit=limit, offset=offset, db=db)

    # ══════════════════════════════════════════════════════════════════════════
    # F1: SFL01 — Search Vendor Name (BIKVM1 + Receipt Summary)
    # ══════════════════════════════════════════════════════════════════════════
    if tab_upper == "F1":
        conds = ["1=1"]
        p_f1: Dict[str, Any] = {"limit": limit, "offset": offset}
        q_str = (search or vendor_code or "").strip()
        if q_str:
            conds.append(
                '(TRIM(v."VNOVM1") ILIKE :q OR TRIM(v."TNMVM1") ILIKE :q '
                'OR TRIM(v."ENMVM1") ILIKE :q OR TRIM(v."TA1VM1") ILIKE :q)'
            )
            p_f1["q"] = f"%{q_str}%"
        where_f1 = " AND ".join(conds)
        sql = text(f"""
            SELECT
                COALESCE(NULLIF(TRIM(v."STSVM1"), ''), 'A') AS status,
                TRIM(v."VNOVM1") AS vendor_code,
                COALESCE(NULLIF(TRIM(v."TNMVM1"), ''), TRIM(v."ENMVM1"), TRIM(v."VNOVM1")) AS vendor_name,
                TRIM(COALESCE(v."ENMVM1", '')) AS eng_name,
                TRIM(COALESCE(v."TA1VM1", '')) AS address,
                TRIM(COALESCE(v."TA1VM1", '') || ' ' || COALESCE(v."TA2VM1", '') || ' ' || COALESCE(v."TA3VM1", '')) AS full_address,
                TRIM(COALESCE(v."VTPVM1", '')) AS vendor_type,
                TRIM(COALESCE(v."CPSVM1", '')) AS contact_person,
                COALESCE(ms.receipt_count, 0) AS receipt_count,
                COALESCE(ms.total_amount, 0) AS total_amount
            FROM iszdta."BIKVM1" v
            LEFT JOIN (
                SELECT TRIM("VNOMP3") AS vno,
                       COUNT(DISTINCT "DNOMP3") AS receipt_count,
                       SUM(COALESCE("AT1MP3", 0) + COALESCE("AT2MP3", 0)) AS total_amount
                FROM iszdta."BIKMP3"
                GROUP BY TRIM("VNOMP3")
            ) ms ON TRIM(v."VNOVM1") = ms.vno
            WHERE {where_f1}
            ORDER BY CASE WHEN COALESCE(ms.receipt_count, 0) > 0 THEN 0 ELSE 1 END,
                     TRIM(v."VNOVM1") ASC, TRIM(v."TNMVM1") ASC
            LIMIT :limit OFFSET :offset
        """)
        rows = db.execute(sql, p_f1).mappings().fetchall()
        items = [dict(r) for r in rows]
        return {"tab": "F1", "total": len(items), "items": items}

    # ══════════════════════════════════════════════════════════════════════════
    # F2: SFL02 — Search Product Name (BIKPM1 + BIKMP3 distinct items)
    # ══════════════════════════════════════════════════════════════════════════
    elif tab_upper == "F2":
        p_f2: Dict[str, Any] = {"limit": limit, "offset": offset}
        q_str = (search or product_code or "").strip()
        q_filter = ""
        if q_str:
            q_filter = 'WHERE (item_code ILIKE :q OR item_name ILIKE :q OR item_class ILIKE :q)'
            p_f2["q"] = f"%{q_str}%"

        sql = text(f"""
            WITH combined_items AS (
                SELECT
                    COALESCE(NULLIF(TRIM(p."STSPM1"), ''), 'A') AS status,
                    TRIM(COALESCE(p."ITCPM1", '')) AS item_class,
                    TRIM(p."ITNPM1") AS item_code,
                    COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), NULLIF(TRIM(p."EN1PM1"), ''), TRIM(p."ITNPM1")) AS item_name,
                    COALESCE(p."CVTPM1", 1) AS conv_qty,
                    COALESCE(NULLIF(TRIM(p."UT1PM1"), ''), 'หน่วย') AS unit1,
                    COALESCE(NULLIF(TRIM(p."UT2PM1"), ''), 'หน่วย') AS unit2
                FROM iszdta."BIKPM1" p
                WHERE TRIM(p."ITNPM1") != ''
                UNION
                SELECT
                    'A' AS status,
                    COALESCE(NULLIF(TRIM(p2."ITCPM1"), ''), '9') AS item_class,
                    TRIM(m."PRDMP3") AS item_code,
                    COALESCE(NULLIF(TRIM(p2."TN1PM1"), ''), TRIM(m."PRDMP3")) AS item_name,
                    COALESCE(p2."CVTPM1", 1) AS conv_qty,
                    COALESCE(NULLIF(TRIM(p2."UT1PM1"), ''), 'ชิ้น') AS unit1,
                    COALESCE(NULLIF(TRIM(p2."UT2PM1"), ''), 'ชิ้น') AS unit2
                FROM iszdta."BIKMP3" m
                LEFT JOIN iszdta."BIKPM1" p2 ON TRIM(m."PRDMP3") = TRIM(p2."ITNPM1")
                WHERE TRIM(m."PRDMP3") != '' AND p2."ITNPM1" IS NULL
            )
            SELECT DISTINCT ON (item_code)
                status, item_class, item_code, item_name, conv_qty, unit1, unit2
            FROM combined_items
            {q_filter}
            ORDER BY item_code ASC
            LIMIT :limit OFFSET :offset
        """)
        rows = db.execute(sql, p_f2).mappings().fetchall()
        items = [dict(r) for r in rows]
        return {"tab": "F2", "total": len(items), "items": items}

    # ══════════════════════════════════════════════════════════════════════════
    # CHASSIS_LOOKUP: Lookup Frame/Engine from BIKMP3 + BIKSTY
    # ══════════════════════════════════════════════════════════════════════════
    elif tab_upper == "CHASSIS_LOOKUP":
        p_ch: Dict[str, Any] = {"limit": limit}
        q_str = (search or frame_no or "").strip()
        q_cond = ""
        if q_str:
            q_cond = 'AND (TRIM(m."SERMP3") ILIKE :q OR TRIM(COALESCE(s."SNOSTY", \'\')) ILIKE :q OR TRIM(m."PRDMP3") ILIKE :q OR TRIM(COALESCE(p."TN1PM1", \'\')) ILIKE :q)'
            p_ch["q"] = f"%{q_str}%"
        sql = text(f"""
            SELECT DISTINCT ON (TRIM(m."SERMP3"))
                TRIM(m."SERMP3") AS frame_no,
                COALESCE(NULLIF(TRIM(s."SNOSTY"), ''), '-') AS engine_no,
                TRIM(m."PRDMP3") AS item_code,
                COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), TRIM(m."PRDMP3")) AS item_name,
                TRIM(COALESCE(m."COLMP3", '')) AS color_code,
                TRIM(m."VNOMP3") AS vendor_code,
                COALESCE(NULLIF(TRIM(v."TNMVM1"), ''), TRIM(m."VNOMP3")) AS vendor_name,
                m."DODMP3" AS receipt_date
            FROM iszdta."BIKMP3" m
            LEFT JOIN iszdta."BIKSTY" s ON TRIM(m."SERMP3") = TRIM(s."SERSTY")
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(m."PRDMP3") = TRIM(p."ITNPM1")
            LEFT JOIN iszdta."BIKVM1" v ON TRIM(m."VNOMP3") = TRIM(v."VNOVM1")
            WHERE TRIM(m."SERMP3") != '' {q_cond}
            ORDER BY TRIM(m."SERMP3") ASC, m."DODMP3" DESC
            LIMIT :limit
        """)
        rows = db.execute(sql, p_ch).mappings().fetchall()
        items = []
        for r in rows:
            d = dict(r)
            d["receipt_date_formatted"] = format_as400_date(d.get("receipt_date"))
            items.append(d)
        return {"tab": "CHASSIS_LOOKUP", "total": len(items), "items": items}

    # ══════════════════════════════════════════════════════════════════════════
    # F3: SFL03 — Received By Date (รายการรับสินค้าตามวันที่)
    # ══════════════════════════════════════════════════════════════════════════
    elif tab_upper == "F3":
        where_clause, p_f3 = build_mp3_filters()
        sql = text(f"""
            SELECT
                COALESCE(NULLIF(TRIM(m."STSMP3"), ''), 'A') AS status,
                TRIM(m."CMPMP3") AS company_code,
                TRIM(m."BRNMP3") AS branch_code,
                TRIM(m."DEPMP3") AS dept_code,
                TRIM(m."DCDMP3") AS doc_code,
                m."DNOMP3" AS doc_no,
                m."SEQMP3" AS seq_no,
                m."DODMP3" AS doc_date,
                TRIM(m."VNOMP3") AS vendor_code,
                COALESCE(NULLIF(TRIM(v."TNMVM1"), ''), TRIM(m."VNOMP3")) AS vendor_name,
                COALESCE(NULLIF(TRIM(p."ITCPM1"), ''), '-') AS item_class,
                TRIM(m."PRDMP3") AS item_code,
                TRIM(COALESCE(m."COLMP3", '')) AS color_code,
                COALESCE(NULLIF(TRIM(ic."TNMCDE"), ''), TRIM(COALESCE(m."COLMP3", ''))) AS color_name,
                COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), TRIM(m."PRDMP3")) AS item_name,
                TRIM(COALESCE(m."SERMP3", '')) AS frame_no,
                TRIM(COALESCE(m."RNOMP3", '')) AS invoice_ref,
                TRIM(COALESCE(m."FWHMP3", '')) AS warehouse,
                COALESCE(p."CVTPM1", 1) AS conv_qty,
                COALESCE(NULLIF(TRIM(p."UT1PM1"), ''), 'หน่วย') AS unit1,
                COALESCE(NULLIF(TRIM(p."UT2PM1"), ''), 'หน่วย') AS unit2,
                COALESCE(m."QR1MP3", 0) AS raw_qty1,
                COALESCE(m."QR2MP3", 0) AS raw_qty2,
                COALESCE(m."AT1MP3", 0) + COALESCE(m."AT2MP3", 0) AS raw_cost_amount,
                COALESCE(m."RATMP3", COALESCE(m."AT1MP3", 0) + COALESCE(m."AT2MP3", 0)) AS raw_total_amount,
                COALESCE(m."UC1MP3", 0) AS unit_cost
            FROM iszdta."BIKMP3" m
            LEFT JOIN iszdta."BIKVM1" v ON TRIM(m."VNOMP3") = TRIM(v."VNOVM1")
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(m."PRDMP3") = TRIM(p."ITNPM1")
            LEFT JOIN iszdta."BIKCDE" ic ON TRIM(ic."CIDCDE") = 'IC' AND TRIM(ic."CNOCDE") = TRIM(m."COLMP3")
            WHERE {where_clause}
            ORDER BY TRIM(m."VNOMP3") ASC, TRIM(m."PRDMP3") ASC, m."DODMP3" ASC, m."DNOMP3" ASC, TRIM(m."DCDMP3") ASC, m."SEQMP3" ASC
            LIMIT :limit OFFSET :offset
        """)
        rows = db.execute(sql, p_f3).mappings().fetchall()
        items = []
        total_qty1 = total_qty2 = total_rec_qty1 = total_rec_qty2 = total_ret_qty1 = total_ret_qty2 = 0
        total_cost_amount = total_net_amount = total_rec_cost = total_ret_cost = 0.0

        for r in rows:
            d = dict(r)
            dcd = (d["doc_code"] or "").strip()
            is_return = dcd in ("251", "252", "253", "254")
            sign = -1 if is_return else 1
            cvt = max(1, int(d["conv_qty"] or 1))
            tot_q = int(d["raw_qty1"] or 0) * cvt + int(d["raw_qty2"] or 0)
            abs_q1, abs_q2 = tot_q // cvt, tot_q % cvt
            abs_cost = round(float(d["raw_cost_amount"] or 0.0), 2)
            abs_tot = round(float(d["raw_total_amount"] or 0.0), 2)
            rec_q1, rec_q2, rec_c = (0, 0, 0.0) if is_return else (abs_q1, abs_q2, abs_cost)
            ret_q1, ret_q2, ret_c = (abs_q1, abs_q2, abs_cost) if is_return else (0, 0, 0.0)
            net_c = round(-abs_cost if is_return else abs_cost, 2)

            d["doc_date_formatted"] = format_as400_date(d.get("doc_date"))
            d["doc_no_formatted"] = str(d.get("doc_no") or "").zfill(6)
            d["doc_type_label"] = get_doc_type_label(dcd)
            d["is_return"] = is_return
            d["rec_qty1"], d["rec_qty2"], d["rec_cost"] = rec_q1, rec_q2, rec_c
            d["ret_qty1"], d["ret_qty2"], d["ret_cost"] = ret_q1, ret_q2, ret_c
            d["net_cost"] = net_c
            d["qty1"], d["qty2"] = abs_q1 * sign, abs_q2 * sign
            d["cost_amount"], d["total_amount"] = net_c, round(abs_tot * sign, 2)

            total_rec_qty1 += rec_q1; total_rec_qty2 += rec_q2; total_rec_cost += rec_c
            total_ret_qty1 += ret_q1; total_ret_qty2 += ret_q2; total_ret_cost += ret_c
            total_qty1 += abs_q1 * sign; total_qty2 += abs_q2 * sign
            total_cost_amount += net_c; total_net_amount += abs_tot * sign
            items.append(d)

        return {
            "tab": "F3", "total": len(items),
            "total_qty1": total_qty1, "total_qty2": total_qty2,
            "total_cost_amount": round(total_cost_amount, 2), "total_amount": round(total_net_amount, 2),
            "total_rec_qty1": total_rec_qty1, "total_rec_qty2": total_rec_qty2,
            "total_rec_cost": round(total_rec_cost, 2),
            "total_ret_qty1": total_ret_qty1, "total_ret_qty2": total_ret_qty2,
            "total_ret_cost": round(total_ret_cost, 2),
            "total_net_cost": round(total_rec_cost - total_ret_cost, 2),
            "items": items,
        }

    # ══════════════════════════════════════════════════════════════════════════
    # F4: SFL04 — Receipt By Engine/Date (รายการรับตามคัสซีและวันที่)
    # ══════════════════════════════════════════════════════════════════════════
    elif tab_upper == "F4":
        where_clause, p_f4 = build_mp3_filters(require_frame=True)
        sql = text(f"""
            SELECT
                COALESCE(NULLIF(TRIM(m."STSMP3"), ''), 'A') AS status,
                TRIM(m."SERMP3") AS frame_no,
                COALESCE(NULLIF(TRIM(s."SNOSTY"), ''), '-') AS engine_no,
                COALESCE(NULLIF(TRIM(s."TCUSTY"), ''), '') AS customer_name,
                TRIM(m."DCDMP3") AS doc_code,
                m."DNOMP3" AS doc_no,
                m."SEQMP3" AS seq_no,
                m."DODMP3" AS doc_date,
                TRIM(m."VNOMP3") AS vendor_code,
                COALESCE(NULLIF(TRIM(v."TNMVM1"), ''), TRIM(m."VNOMP3")) AS vendor_name,
                COALESCE(NULLIF(TRIM(p."ITCPM1"), ''), '-') AS item_class,
                TRIM(m."PRDMP3") AS item_code,
                TRIM(COALESCE(m."COLMP3", '')) AS color_code,
                COALESCE(NULLIF(TRIM(ic."TNMCDE"), ''), TRIM(COALESCE(m."COLMP3", ''))) AS color_name,
                COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), TRIM(m."PRDMP3")) AS item_name,
                TRIM(COALESCE(m."RNOMP3", '')) AS invoice_ref,
                COALESCE(m."QR1MP3", 0) AS raw_qty1,
                COALESCE(m."QR2MP3", 0) AS raw_qty2,
                COALESCE(m."AT1MP3", 0) + COALESCE(m."AT2MP3", 0) AS raw_cost_amount,
                COALESCE(m."RATMP3", COALESCE(m."AT1MP3", 0) + COALESCE(m."AT2MP3", 0)) AS raw_total_amount
            FROM iszdta."BIKMP3" m
            LEFT JOIN iszdta."BIKSTY" s ON TRIM(m."SERMP3") = TRIM(s."SERSTY")
            LEFT JOIN iszdta."BIKVM1" v ON TRIM(m."VNOMP3") = TRIM(v."VNOVM1")
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(m."PRDMP3") = TRIM(p."ITNPM1")
            LEFT JOIN iszdta."BIKCDE" ic ON TRIM(ic."CIDCDE") = 'IC' AND TRIM(ic."CNOCDE") = TRIM(m."COLMP3")
            WHERE {where_clause}
            ORDER BY TRIM(m."SERMP3") ASC, m."DODMP3" ASC, m."DNOMP3" ASC, TRIM(m."DCDMP3") ASC, m."SEQMP3" ASC
            LIMIT :limit OFFSET :offset
        """)
        rows = db.execute(sql, p_f4).mappings().fetchall()
        items = []
        total_qty1 = total_qty2 = total_rec_qty1 = total_rec_qty2 = total_ret_qty1 = total_ret_qty2 = 0
        total_cost_amount = total_rec_cost = total_ret_cost = 0.0
        for r in rows:
            d = dict(r)
            dcd = (d["doc_code"] or "").strip()
            is_return = dcd in ("251", "252", "253", "254")
            sign = -1 if is_return else 1
            abs_q1, abs_q2 = int(d["raw_qty1"] or 0), int(d["raw_qty2"] or 0)
            abs_cost = round(float(d["raw_cost_amount"] or 0.0), 2)
            rec_q1, rec_q2, rec_c = (0, 0, 0.0) if is_return else (abs_q1, abs_q2, abs_cost)
            ret_q1, ret_q2, ret_c = (abs_q1, abs_q2, abs_cost) if is_return else (0, 0, 0.0)
            net_c = round(-abs_cost if is_return else abs_cost, 2)

            d["doc_date_formatted"] = format_as400_date(d.get("doc_date"))
            d["doc_no_formatted"] = str(d.get("doc_no") or "").zfill(6)
            d["doc_type_label"] = get_doc_type_label(dcd)
            d["is_return"] = is_return
            d["rec_qty1"], d["rec_qty2"], d["rec_cost"] = rec_q1, rec_q2, rec_c
            d["ret_qty1"], d["ret_qty2"], d["ret_cost"] = ret_q1, ret_q2, ret_c
            d["net_cost"] = net_c
            d["qty1"], d["qty2"], d["cost_amount"] = abs_q1 * sign, abs_q2 * sign, net_c
            d["receipt_amount"] = round(float(d["raw_total_amount"] or 0.0) * sign, 2)

            total_rec_qty1 += rec_q1; total_rec_qty2 += rec_q2; total_rec_cost += rec_c
            total_ret_qty1 += ret_q1; total_ret_qty2 += ret_q2; total_ret_cost += ret_c
            total_qty1 += abs_q1 * sign; total_qty2 += abs_q2 * sign; total_cost_amount += net_c
            items.append(d)

        return {
            "tab": "F4", "total": len(items),
            "total_qty1": total_qty1, "total_qty2": total_qty2,
            "total_cost_amount": round(total_cost_amount, 2),
            "total_rec_qty1": total_rec_qty1, "total_rec_qty2": total_rec_qty2,
            "total_rec_cost": round(total_rec_cost, 2),
            "total_ret_qty1": total_ret_qty1, "total_ret_qty2": total_ret_qty2,
            "total_ret_cost": round(total_ret_cost, 2),
            "total_net_cost": round(total_rec_cost - total_ret_cost, 2),
            "items": items,
        }

    # ══════════════════════════════════════════════════════════════════════════
    # F5: SFL05 — Receipt By Vendor (ยอดรับตามเจ้าหนี้: BIKMP1)
    # ══════════════════════════════════════════════════════════════════════════
    elif tab_upper == "F5":
        mm, yy = parse_paq_month_year(month_year)
        conds = ['m."YARMP1" = :yy']
        p_f5: Dict[str, Any] = {"yy": yy, "limit": limit, "offset": offset}
        if company_code and company_code.strip() and company_code.strip().upper() != "ALL":
            conds.append('TRIM(m."CMPMP1") = :cmp')
            p_f5["cmp"] = company_code.strip()
        if branch_code and branch_code.strip() and branch_code.strip().upper() != "ALL":
            conds.append('TRIM(m."BRNMP1") = :brn')
            p_f5["brn"] = branch_code.strip()
        if vendor_code and vendor_code.strip():
            conds.append('TRIM(m."VNOMP1") ILIKE :vno')
            p_f5["vno"] = f"%{vendor_code.strip()}%"
        if product_code and product_code.strip():
            conds.append('TRIM(m."ITNMP1") ILIKE :prd')
            p_f5["prd"] = f"%{product_code.strip()}%"
        if search and search.strip():
            conds.append('(TRIM(m."VNOMP1") ILIKE :s OR TRIM(COALESCE(v."TNMVM1", '')) ILIKE :s OR TRIM(m."ITNMP1") ILIKE :s OR TRIM(COALESCE(p."TN1PM1", '')) ILIKE :s)')
            p_f5["s"] = f"%{search.strip()}%"

        where_clause = " AND ".join(conds)

        m_q1 = f'COALESCE(m."Q{mm:02d}MP1", 0) - COALESCE(m."R{mm:02d}MP1", 0)'
        m_q2 = f'COALESCE(m."Q{mm+12:02d}MP1", 0) - COALESCE(m."R{mm+12:02d}MP1", 0)'
        m_c = f'COALESCE(m."C{mm:02d}MP1", 0) - COALESCE(m."T{mm:02d}MP1", 0)'

        y_q1_terms = [f'(COALESCE(m."Q{i:02d}MP1", 0) - COALESCE(m."R{i:02d}MP1", 0))' for i in range(1, mm + 1)]
        y_q1 = " + ".join(y_q1_terms)
        y_q2_terms = [f'(COALESCE(m."Q{i+12:02d}MP1", 0) - COALESCE(m."R{i+12:02d}MP1", 0))' for i in range(1, mm + 1)]
        y_q2 = " + ".join(y_q2_terms)
        y_c_terms = [f'(COALESCE(m."C{i:02d}MP1", 0) - COALESCE(m."T{i:02d}MP1", 0))' for i in range(1, mm + 1)]
        y_c = " + ".join(y_c_terms)

        sql = text(f"""
            SELECT
                TRIM(m."VNOMP1") AS vendor_code,
                COALESCE(NULLIF(TRIM(v."TNMVM1"), ''), TRIM(m."VNOMP1")) AS vendor_name,
                TRIM(m."ITNMP1") AS item_code,
                COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), TRIM(m."ITNMP1")) AS item_name,
                COALESCE(NULLIF(TRIM(p."ITCPM1"), ''), '-') AS item_class,
                '-' AS color_code,
                '-' AS color_name,
                SUM({m_q1}) AS mtd_qty1,
                SUM({m_q2}) AS mtd_qty2,
                SUM({m_c}) AS mtd_amount,
                SUM({y_q1}) AS ytd_qty1,
                SUM({y_q2}) AS ytd_qty2,
                SUM({y_c}) AS ytd_amount
            FROM iszdta."BIKMP1" m
            LEFT JOIN iszdta."BIKVM1" v ON TRIM(m."VNOMP1") = TRIM(v."VNOVM1")
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(m."ITNMP1") = TRIM(p."ITNPM1")
            WHERE {where_clause}
            GROUP BY TRIM(m."VNOMP1"), TRIM(v."TNMVM1"), TRIM(m."ITNMP1"), TRIM(p."TN1PM1"), TRIM(p."ITCPM1")
            HAVING SUM({y_c}) != 0 OR SUM({m_c}) != 0 OR SUM({m_q1}) != 0
            ORDER BY TRIM(m."VNOMP1") ASC, TRIM(m."ITNMP1") ASC
            LIMIT :limit OFFSET :offset
        """)
        rows = db.execute(sql, p_f5).mappings().fetchall()
        items = [dict(r) for r in rows]
        for it in items:
            it["mtd_amount"] = round(float(it.get("mtd_amount") or 0.0), 2)
            it["ytd_amount"] = round(float(it.get("ytd_amount") or 0.0), 2)
        total_mtd_qty1 = sum(int(i["mtd_qty1"] or 0) for i in items)
        total_mtd_qty2 = sum(int(i["mtd_qty2"] or 0) for i in items)
        total_mtd_amount = sum(float(i["mtd_amount"] or 0.0) for i in items)
        total_ytd_amount = sum(float(i["ytd_amount"] or 0.0) for i in items)

        return {
            "tab": "F5",
            "month_year": f"{mm:02d}/{yy:02d}",
            "total": len(items),
            "total_mtd_qty1": total_mtd_qty1,
            "total_mtd_qty2": total_mtd_qty2,
            "total_mtd_amount": round(total_mtd_amount, 2),
            "total_ytd_amount": round(total_ytd_amount, 2),
            "items": items,
        }

    # ══════════════════════════════════════════════════════════════════════════
    # F6: SFL06 — Receipt By Product (ยอดรับตามรหัสสินค้า: BIKMP1)
    # ══════════════════════════════════════════════════════════════════════════
    elif tab_upper == "F6":
        mm, yy = parse_paq_month_year(month_year)
        conds = ['m."YARMP1" = :yy']
        p_f6: Dict[str, Any] = {"yy": yy, "limit": limit, "offset": offset}
        if company_code and company_code.strip() and company_code.strip().upper() != "ALL":
            conds.append('TRIM(m."CMPMP1") = :cmp')
            p_f6["cmp"] = company_code.strip()
        if branch_code and branch_code.strip() and branch_code.strip().upper() != "ALL":
            conds.append('TRIM(m."BRNMP1") = :brn')
            p_f6["brn"] = branch_code.strip()
        if product_code and product_code.strip():
            conds.append('TRIM(m."ITNMP1") ILIKE :prd')
            p_f6["prd"] = f"%{product_code.strip()}%"
        if search and search.strip():
            conds.append('(TRIM(m."ITNMP1") ILIKE :s OR TRIM(COALESCE(p."TN1PM1", '')) ILIKE :s)')
            p_f6["s"] = f"%{search.strip()}%"

        where_clause = " AND ".join(conds)

        m_q1 = f'COALESCE(m."Q{mm:02d}MP1", 0) - COALESCE(m."R{mm:02d}MP1", 0)'
        m_q2 = f'COALESCE(m."Q{mm+12:02d}MP1", 0) - COALESCE(m."R{mm+12:02d}MP1", 0)'
        m_c = f'COALESCE(m."C{mm:02d}MP1", 0) - COALESCE(m."T{mm:02d}MP1", 0)'

        y_q1_terms = [f'(COALESCE(m."Q{i:02d}MP1", 0) - COALESCE(m."R{i:02d}MP1", 0))' for i in range(1, mm + 1)]
        y_q1 = " + ".join(y_q1_terms)
        y_q2_terms = [f'(COALESCE(m."Q{i+12:02d}MP1", 0) - COALESCE(m."R{i+12:02d}MP1", 0))' for i in range(1, mm + 1)]
        y_q2 = " + ".join(y_q2_terms)
        y_c_terms = [f'(COALESCE(m."C{i:02d}MP1", 0) - COALESCE(m."T{i:02d}MP1", 0))' for i in range(1, mm + 1)]
        y_c = " + ".join(y_c_terms)

        sql = text(f"""
            SELECT
                TRIM(m."ITNMP1") AS item_code,
                TRIM(m."VNOMP1") AS vendor_code,
                COALESCE(NULLIF(TRIM(v."TNMVM1"), ''), TRIM(m."VNOMP1")) AS vendor_name,
                COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), TRIM(m."ITNMP1")) AS item_name,
                COALESCE(NULLIF(TRIM(p."ITCPM1"), ''), '-') AS item_class,
                '-' AS color_code,
                '-' AS color_name,
                SUM({m_q1}) AS mtd_qty1,
                SUM({m_q2}) AS mtd_qty2,
                SUM({m_c}) AS mtd_amount,
                SUM({y_q1}) AS ytd_qty1,
                SUM({y_q2}) AS ytd_qty2,
                SUM({y_c}) AS ytd_amount
            FROM iszdta."BIKMP1" m
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(m."ITNMP1") = TRIM(p."ITNPM1")
            LEFT JOIN iszdta."BIKVM1" v ON TRIM(m."VNOMP1") = TRIM(v."VNOVM1")
            WHERE {where_clause}
            GROUP BY TRIM(m."ITNMP1"), TRIM(m."VNOMP1"), TRIM(v."TNMVM1"), TRIM(p."TN1PM1"), TRIM(p."ITCPM1")
            HAVING SUM({y_c}) != 0 OR SUM({m_c}) != 0 OR SUM({m_q1}) != 0
            ORDER BY TRIM(m."ITNMP1") ASC
            LIMIT :limit OFFSET :offset
        """)
        rows = db.execute(sql, p_f6).mappings().fetchall()
        items = [dict(r) for r in rows]
        for it in items:
            it["mtd_amount"] = round(float(it.get("mtd_amount") or 0.0), 2)
            it["ytd_amount"] = round(float(it.get("ytd_amount") or 0.0), 2)
        total_mtd_qty1 = sum(int(i["mtd_qty1"] or 0) for i in items)
        total_mtd_qty2 = sum(int(i["mtd_qty2"] or 0) for i in items)
        total_mtd_amount = sum(float(i["mtd_amount"] or 0.0) for i in items)
        total_ytd_amount = sum(float(i["ytd_amount"] or 0.0) for i in items)

        return {
            "tab": "F6",
            "month_year": f"{mm:02d}/{yy:02d}",
            "total": len(items),
            "total_mtd_qty1": total_mtd_qty1,
            "total_mtd_qty2": total_mtd_qty2,
            "total_mtd_amount": round(total_mtd_amount, 2),
            "total_ytd_amount": round(total_ytd_amount, 2),
            "items": items,
        }

    # ══════════════════════════════════════════════════════════════════════════
    # F7: SFL07 — Receipt By Engine/Chassis (ยอดรับตามเลขคัสซี: BIKMP1)
    # ══════════════════════════════════════════════════════════════════════════
    elif tab_upper == "F7":
        mm, yy = parse_paq_month_year(month_year)
        conds = ['m."YARMP1" = :yy', 'm."SERMP1" IS NOT NULL', "TRIM(m.\"SERMP1\") != ''"]
        p_f7: Dict[str, Any] = {"yy": yy, "limit": limit, "offset": offset}
        if company_code and company_code.strip() and company_code.strip().upper() != "ALL":
            conds.append('TRIM(m."CMPMP1") = :cmp')
            p_f7["cmp"] = company_code.strip()
        if branch_code and branch_code.strip() and branch_code.strip().upper() != "ALL":
            conds.append('TRIM(m."BRNMP1") = :brn')
            p_f7["brn"] = branch_code.strip()
        if frame_no and frame_no.strip():
            conds.append('TRIM(m."SERMP1") ILIKE :ser')
            p_f7["ser"] = f"%{frame_no.strip()}%"
        if product_code and product_code.strip():
            conds.append('TRIM(m."ITNMP1") ILIKE :prd')
            p_f7["prd"] = f"%{product_code.strip()}%"
        if vendor_code and vendor_code.strip():
            conds.append('TRIM(m."VNOMP1") ILIKE :vno')
            p_f7["vno"] = f"%{vendor_code.strip()}%"
        if search and search.strip():
            conds.append('(TRIM(m."SERMP1") ILIKE :s OR TRIM(m."ITNMP1") ILIKE :s OR TRIM(m."VNOMP1") ILIKE :s OR TRIM(COALESCE(p."TN1PM1", '')) ILIKE :s)')
            p_f7["s"] = f"%{search.strip()}%"

        where_clause = " AND ".join(conds)

        m_q1 = f'COALESCE(m."Q{mm:02d}MP1", 0) - COALESCE(m."R{mm:02d}MP1", 0)'
        m_q2 = f'COALESCE(m."Q{mm+12:02d}MP1", 0) - COALESCE(m."R{mm+12:02d}MP1", 0)'
        m_c = f'COALESCE(m."C{mm:02d}MP1", 0) - COALESCE(m."T{mm:02d}MP1", 0)'

        y_q1_terms = [f'(COALESCE(m."Q{i:02d}MP1", 0) - COALESCE(m."R{i:02d}MP1", 0))' for i in range(1, mm + 1)]
        y_q1 = " + ".join(y_q1_terms)
        y_q2_terms = [f'(COALESCE(m."Q{i+12:02d}MP1", 0) - COALESCE(m."R{i+12:02d}MP1", 0))' for i in range(1, mm + 1)]
        y_q2 = " + ".join(y_q2_terms)
        y_c_terms = [f'(COALESCE(m."C{i:02d}MP1", 0) - COALESCE(m."T{i:02d}MP1", 0))' for i in range(1, mm + 1)]
        y_c = " + ".join(y_c_terms)

        sql = text(f"""
            SELECT
                TRIM(m."SERMP1") AS frame_no,
                COALESCE(NULLIF(TRIM(s."SNOSTY"), ''), '-') AS engine_no,
                TRIM(m."ITNMP1") AS item_code,
                COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), TRIM(m."ITNMP1")) AS item_name,
                COALESCE(NULLIF(TRIM(p."ITCPM1"), ''), '-') AS item_class,
                '-' AS color_code,
                '-' AS color_name,
                TRIM(m."VNOMP1") AS vendor_code,
                COALESCE(NULLIF(TRIM(v."TNMVM1"), ''), TRIM(m."VNOMP1")) AS vendor_name,
                SUM({m_q1}) AS mtd_qty1,
                SUM({m_q2}) AS mtd_qty2,
                SUM({m_c}) AS mtd_amount,
                SUM({y_q1}) AS ytd_qty1,
                SUM({y_q2}) AS ytd_qty2,
                SUM({y_c}) AS ytd_amount
            FROM iszdta."BIKMP1" m
            LEFT JOIN iszdta."BIKSTY" s ON TRIM(m."SERMP1") = TRIM(s."SERSTY")
            LEFT JOIN iszdta."BIKVM1" v ON TRIM(m."VNOMP1") = TRIM(v."VNOVM1")
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(m."ITNMP1") = TRIM(p."ITNPM1")
            WHERE {where_clause}
            GROUP BY TRIM(m."SERMP1"), TRIM(s."SNOSTY"), TRIM(m."ITNMP1"), TRIM(p."TN1PM1"), TRIM(p."ITCPM1"), TRIM(m."VNOMP1"), TRIM(v."TNMVM1")
            HAVING SUM({y_c}) != 0 OR SUM({m_c}) != 0 OR SUM({m_q1}) != 0
            ORDER BY TRIM(m."SERMP1") ASC, TRIM(m."ITNMP1") ASC
            LIMIT :limit OFFSET :offset
        """)
        rows = db.execute(sql, p_f7).mappings().fetchall()
        items = [dict(r) for r in rows]
        for it in items:
            it["mtd_amount"] = round(float(it.get("mtd_amount") or 0.0), 2)
            it["ytd_amount"] = round(float(it.get("ytd_amount") or 0.0), 2)
        total_mtd_qty1 = sum(int(i["mtd_qty1"] or 0) for i in items)
        total_mtd_qty2 = sum(int(i["mtd_qty2"] or 0) for i in items)
        total_mtd_amount = sum(float(i["mtd_amount"] or 0.0) for i in items)
        total_ytd_amount = sum(float(i["ytd_amount"] or 0.0) for i in items)

        return {
            "tab": "F7",
            "month_year": f"{mm:02d}/{yy:02d}",
            "total": len(items),
            "total_mtd_qty1": total_mtd_qty1,
            "total_mtd_qty2": total_mtd_qty2,
            "total_mtd_amount": round(total_mtd_amount, 2),
            "total_ytd_amount": round(total_ytd_amount, 2),
            "items": items,
        }

    # ══════════════════════════════════════════════════════════════════════════
    # F8 & F9: SFL08 / SFL09 — 12-Month Summary (BIKMP1)
    # Current Year vs Last Year (12 Months Jan..Dec + Total)
    # ══════════════════════════════════════════════════════════════════════════
    elif tab_upper in ("F8", "F9"):
        mm, yy = parse_paq_month_year(month_year)
        last_yy = (yy - 1) % 100
        conds = ['m."YARMP1" IN (:cur_yy, :last_yy)']
        p_f89: Dict[str, Any] = {"cur_yy": yy, "last_yy": last_yy}
        if company_code and company_code.strip() and company_code.strip().upper() != "ALL":
            conds.append('TRIM(m."CMPMP1") = :cmp')
            p_f89["cmp"] = company_code.strip()
        if branch_code and branch_code.strip() and branch_code.strip().upper() != "ALL":
            conds.append('TRIM(m."BRNMP1") = :brn')
            p_f89["brn"] = branch_code.strip()

        if tab_upper == "F8":
            if vendor_code and vendor_code.strip():
                conds.append('TRIM(m."VNOMP1") ILIKE :vno')
                p_f89["vno"] = f"%{vendor_code.strip()}%"
        else:
            if product_code and product_code.strip():
                conds.append('TRIM(m."ITNMP1") ILIKE :prd')
                p_f89["prd"] = f"%{product_code.strip()}%"

        where_clause = " AND ".join(conds)

        col_selects = []
        for i in range(1, 13):
            col_selects.append(f'SUM(COALESCE(m."Q{i:02d}MP1", 0) - COALESCE(m."R{i:02d}MP1", 0)) AS q_{i:02d}')
            col_selects.append(f'SUM(COALESCE(m."Q{i+12:02d}MP1", 0) - COALESCE(m."R{i+12:02d}MP1", 0)) AS q_{i+12:02d}')
            col_selects.append(f'SUM(COALESCE(m."C{i:02d}MP1", 0) - COALESCE(m."T{i:02d}MP1", 0)) AS c_{i:02d}')

        cols_sql = ",\n                ".join(col_selects)

        sql = text(f"""
            SELECT
                m."YARMP1" AS yar,
                {cols_sql}
            FROM iszdta."BIKMP1" m
            WHERE {where_clause}
            GROUP BY m."YARMP1"
        """)
        rows = db.execute(sql, p_f89).mappings().fetchall()
        by_yar = {int(r["yar"]): dict(r) for r in rows}

        cur_row = by_yar.get(yy, {})
        las_row = by_yar.get(last_yy, {})

        items = []
        tot_cur_q1 = 0
        tot_cur_q2 = 0
        tot_cur_cost = 0.0
        tot_las_q1 = 0
        tot_las_q2 = 0
        tot_las_cost = 0.0

        for m_idx in range(1, 13):
            cq1 = int(cur_row.get(f"q_{m_idx:02d}") or 0)
            cq2 = int(cur_row.get(f"q_{m_idx+12:02d}") or 0)
            ccost = float(cur_row.get(f"c_{m_idx:02d}") or 0.0)

            lq1 = int(las_row.get(f"q_{m_idx:02d}") or 0)
            lq2 = int(las_row.get(f"q_{m_idx+12:02d}") or 0)
            lcost = float(las_row.get(f"c_{m_idx:02d}") or 0.0)

            tot_cur_q1 += cq1
            tot_cur_q2 += cq2
            tot_cur_cost += ccost
            tot_las_q1 += lq1
            tot_las_q2 += lq2
            tot_las_cost += lcost

            items.append({
                "month_no": f"{m_idx:02d}",
                "month_name": THAI_MONTHS[m_idx],
                "cur_qty1": cq1,
                "cur_qty2": cq2,
                "cur_cost": round(ccost, 2),
                "last_qty1": lq1,
                "last_qty2": lq2,
                "last_cost": round(lcost, 2),
            })

        return {
            "tab": tab_upper,
            "current_year": f"20{yy:02d}",
            "last_year": f"20{last_yy:02d}",
            "total": 12,
            "tot_cur_qty1": tot_cur_q1,
            "tot_cur_qty2": tot_cur_q2,
            "tot_cur_cost": round(tot_cur_cost, 2),
            "tot_last_qty1": tot_las_q1,
            "tot_last_qty2": tot_las_q2,
            "tot_last_cost": round(tot_las_cost, 2),
            "items": items,
        }

    # ══════════════════════════════════════════════════════════════════════════
    # F10: SFL10 — Top Ranking By Vendor (BIKPW1)
    # ══════════════════════════════════════════════════════════════════════════
    elif tab_upper == "F10":
        mm, yy = parse_paq_month_year(month_year)
        conds = ['w."YARPW1" = :yy', 'w."CYMPW1" = :mm']
        p_f10: Dict[str, Any] = {"yy": yy, "mm": mm, "limit": limit, "offset": offset}
        if company_code and company_code.strip() and company_code.strip().upper() != "ALL":
            conds.append('TRIM(w."CMPPW1") = :cmp')
            p_f10["cmp"] = company_code.strip()
        if branch_code and branch_code.strip() and branch_code.strip().upper() != "ALL":
            conds.append('TRIM(w."BRNPW1") = :brn')
            p_f10["brn"] = branch_code.strip()
        if vendor_code and vendor_code.strip():
            conds.append('TRIM(w."VNOPW1") ILIKE :vno')
            p_f10["vno"] = f"%{vendor_code.strip()}%"
        if search and search.strip():
            conds.append('(TRIM(w."VNOPW1") ILIKE :s OR TRIM(COALESCE(v."TNMVM1", '')) ILIKE :s)')
            p_f10["s"] = f"%{search.strip()}%"

        where_clause = " AND ".join(conds)

        sql = text(f"""
            SELECT
                w."RK1PW1" AS cur_rank,
                TRIM(w."VNOPW1") AS vendor_code,
                COALESCE(NULLIF(TRIM(v."TNMVM1"), ''), TRIM(w."VNOPW1")) AS vendor_name,
                COALESCE(w."QT1PW1", 0) AS cur_qty1,
                COALESCE(w."QT2PW1", 0) AS cur_qty2,
                COALESCE(w."CSTPW1", 0) AS cur_month_amount,
                COALESCE(w."TCTPW1", 0) AS cur_ytd_amount,
                COALESCE(w."RK2PW1", 0) AS last_rank,
                COALESCE(w."LCTPW1", 0) AS last_month_amount,
                COALESCE(w."LTCPW1", 0) AS last_ytd_amount
            FROM iszdta."BIKPW1" w
            LEFT JOIN iszdta."BIKVM1" v ON TRIM(w."VNOPW1") = TRIM(v."VNOVM1")
            WHERE {where_clause}
            ORDER BY w."RK1PW1" ASC
            LIMIT :limit OFFSET :offset
        """)
        rows = db.execute(sql, p_f10).mappings().fetchall()
        items = [dict(r) for r in rows]

        tot_cur_month = 0.0
        tot_cur_ytd = 0.0
        tot_las_month = 0.0
        tot_las_ytd = 0.0
        for it in items:
            cm = float(it["cur_month_amount"] or 0.0)
            cy = float(it["cur_ytd_amount"] or 0.0)
            lm = float(it["last_month_amount"] or 0.0)
            ly = float(it["last_ytd_amount"] or 0.0)
            it["cur_rank"] = int(it.get("cur_rank") or 0)
            it["last_rank"] = int(it.get("last_rank") or 0)
            it["cur_qty1"] = int(it.get("cur_qty1") or 0)
            it["cur_month_amount"] = round(cm, 2)
            it["cur_ytd_amount"] = round(cy, 2)
            it["last_month_amount"] = round(lm, 2)
            it["last_ytd_amount"] = round(ly, 2)
            tot_cur_month += cm
            tot_cur_ytd += cy
            tot_las_month += lm
            tot_las_ytd += ly

        return {
            "tab": "F10",
            "month_year": f"{mm:02d}/{yy:02d}",
            "total": len(items),
            "tot_cur_month": round(tot_cur_month, 2),
            "tot_cur_ytd": round(tot_cur_ytd, 2),
            "tot_last_month": round(tot_las_month, 2),
            "tot_last_ytd": round(tot_las_ytd, 2),
            "items": items,
        }

    # ══════════════════════════════════════════════════════════════════════════
    # F11: SFL11 — Top Ranking By Product (BIKPW2)
    # ══════════════════════════════════════════════════════════════════════════
    elif tab_upper == "F11":
        mm, yy = parse_paq_month_year(month_year)
        conds = ['w."YARPW2" = :yy', 'w."CYMPW2" = :mm']
        p_f11: Dict[str, Any] = {"yy": yy, "mm": mm, "limit": limit, "offset": offset}
        if company_code and company_code.strip() and company_code.strip().upper() != "ALL":
            conds.append('TRIM(w."CMPPW2") = :cmp')
            p_f11["cmp"] = company_code.strip()
        if branch_code and branch_code.strip() and branch_code.strip().upper() != "ALL":
            conds.append('TRIM(w."BRNPW2") = :brn')
            p_f11["brn"] = branch_code.strip()
        if product_code and product_code.strip():
            conds.append('TRIM(w."ITNPW2") ILIKE :prd')
            p_f11["prd"] = f"%{product_code.strip()}%"
        if search and search.strip():
            conds.append('(TRIM(w."ITNPW2") ILIKE :s OR TRIM(COALESCE(p."TN1PM1", '')) ILIKE :s)')
            p_f11["s"] = f"%{search.strip()}%"

        where_clause = " AND ".join(conds)

        sql = text(f"""
            SELECT
                w."RK1PW2" AS cur_rank,
                TRIM(w."ITNPW2") AS item_code,
                COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), TRIM(w."ITNPW2")) AS item_name,
                COALESCE(NULLIF(TRIM(p."ITCPM1"), ''), '-') AS item_class,
                '-' AS color_code,
                COALESCE(w."QT1PW2", 0) AS cur_qty1,
                COALESCE(w."QT2PW2", 0) AS cur_qty2,
                COALESCE(w."CSTPW2", 0) AS cur_month_amount,
                COALESCE(w."TCTPW2", 0) AS cur_ytd_amount,
                COALESCE(w."RK2PW2", 0) AS last_rank,
                COALESCE(w."LCTPW2", 0) AS last_month_amount,
                COALESCE(w."LTCPW2", 0) AS last_ytd_amount
            FROM iszdta."BIKPW2" w
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(w."ITNPW2") = TRIM(p."ITNPM1")
            WHERE {where_clause}
            ORDER BY w."RK1PW2" ASC
            LIMIT :limit OFFSET :offset
        """)
        rows = db.execute(sql, p_f11).mappings().fetchall()
        items = [dict(r) for r in rows]

        tot_cur_month = 0.0
        tot_cur_ytd = 0.0
        for it in items:
            cm = float(it["cur_month_amount"] or 0.0)
            cy = float(it["cur_ytd_amount"] or 0.0)
            it["cur_rank"] = int(it.get("cur_rank") or 0)
            it["last_rank"] = int(it.get("last_rank") or 0)
            it["cur_qty1"] = int(it.get("cur_qty1") or 0)
            it["cur_month_amount"] = round(cm, 2)
            it["cur_ytd_amount"] = round(cy, 2)
            tot_cur_month += cm
            tot_cur_ytd += cy

        return {
            "tab": "F11",
            "month_year": f"{mm:02d}/{yy:02d}",
            "total": len(items),
            "tot_cur_month": round(tot_cur_month, 2),
            "tot_cur_ytd": round(tot_cur_ytd, 2),
            "items": items,
        }

    # ══════════════════════════════════════════════════════════════════════════
    # F13: SFL13 — Top Ranking By Chassis (BIKPW4)
    # ══════════════════════════════════════════════════════════════════════════
    elif tab_upper == "F13":
        mm, yy = parse_paq_month_year(month_year)
        conds = ['w."YARPW4" = :yy', 'w."CYMPW4" = :mm']
        p_f13: Dict[str, Any] = {"yy": yy, "mm": mm, "limit": limit, "offset": offset}
        if company_code and company_code.strip() and company_code.strip().upper() != "ALL":
            conds.append('TRIM(w."CMPPW4") = :cmp')
            p_f13["cmp"] = company_code.strip()
        if branch_code and branch_code.strip() and branch_code.strip().upper() != "ALL":
            conds.append('TRIM(w."BRNPW4") = :brn')
            p_f13["brn"] = branch_code.strip()
        if frame_no and frame_no.strip():
            conds.append('TRIM(w."SERPW4") ILIKE :ser')
            p_f13["ser"] = f"%{frame_no.strip()}%"
        if search and search.strip():
            conds.append('(TRIM(w."SERPW4") ILIKE :s OR TRIM(COALESCE(s."SNOSTY", '')) ILIKE :s OR TRIM(COALESCE(s."TATSTY", '')) ILIKE :s)')
            p_f13["s"] = f"%{search.strip()}%"

        where_clause = " AND ".join(conds)

        sql = text(f"""
            SELECT
                w."RK1PW4" AS cur_rank,
                COALESCE(NULLIF(TRIM(w."SERPW4"), ''), '-') AS frame_no,
                COALESCE(NULLIF(TRIM(s."SNOSTY"), ''), '-') AS engine_no,
                COALESCE(NULLIF(TRIM(mp4."ITNMP4"), ''), NULLIF(TRIM(s."TATSTY"), ''), '-') AS item_code,
                COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), NULLIF(TRIM(s."TATSTY"), ''), '-') AS item_name,
                COALESCE(NULLIF(TRIM(s."TCUSTY"), ''), '-') AS vendor_name,
                COALESCE(w."QT1PW4", 0) AS cur_qty1,
                COALESCE(w."QT2PW4", 0) AS cur_qty2,
                COALESCE(w."CSTPW4", 0) AS cur_month_amount,
                COALESCE(w."TCTPW4", 0) AS cur_ytd_amount,
                COALESCE(w."RK2PW4", 0) AS last_rank,
                COALESCE(w."LCTPW4", 0) AS last_month_amount,
                COALESCE(w."LTCPW4", 0) AS last_ytd_amount
            FROM iszdta."BIKPW4" w
            LEFT JOIN iszdta."BIKSTY" s ON TRIM(w."SERPW4") = TRIM(s."SERSTY")
            LEFT JOIN (
                SELECT DISTINCT ON (TRIM("SERMP4")) TRIM("SERMP4") as ser, TRIM("ITNMP4") as "ITNMP4"
                FROM iszdta."BIKMP4"
                WHERE "SERMP4" IS NOT NULL AND TRIM("SERMP4") != ''
            ) mp4 ON TRIM(w."SERPW4") = mp4.ser
            LEFT JOIN iszdta."BIKPM1" p ON mp4."ITNMP4" = TRIM(p."ITNPM1")
            WHERE {where_clause}
            ORDER BY w."RK1PW4" ASC
            LIMIT :limit OFFSET :offset
        """)
        rows = db.execute(sql, p_f13).mappings().fetchall()
        items = [dict(r) for r in rows]

        tot_cur_month = 0.0
        tot_cur_ytd = 0.0
        tot_las_month = 0.0
        tot_las_ytd = 0.0
        for it in items:
            cm = float(it["cur_month_amount"] or 0.0)
            cy = float(it["cur_ytd_amount"] or 0.0)
            lm = float(it["last_month_amount"] or 0.0)
            ly = float(it["last_ytd_amount"] or 0.0)
            it["cur_rank"] = int(it.get("cur_rank") or 0)
            it["last_rank"] = int(it.get("last_rank") or 0)
            it["cur_qty1"] = int(it.get("cur_qty1") or 0)
            it["cur_month_amount"] = round(cm, 2)
            it["cur_ytd_amount"] = round(cy, 2)
            it["last_month_amount"] = round(lm, 2)
            it["last_ytd_amount"] = round(ly, 2)
            tot_cur_month += cm
            tot_cur_ytd += cy
            tot_las_month += lm
            tot_las_ytd += ly

        return {
            "tab": "F13",
            "month_year": f"{mm:02d}/{yy:02d}",
            "total": len(items),
            "tot_cur_month": round(tot_cur_month, 2),
            "tot_cur_ytd": round(tot_cur_ytd, 2),
            "tot_last_month": round(tot_las_month, 2),
            "tot_last_ytd": round(tot_las_ytd, 2),
            "items": items,
        }

    # ══════════════════════════════════════════════════════════════════════════
    # F14: SFL14 — All Receipt By Chassis (BIKMP2)
    # ══════════════════════════════════════════════════════════════════════════
    elif tab_upper == "F14":
        conds = ["1=1"]
        p_f14: Dict[str, Any] = {"limit": limit, "offset": offset}
        if company_code and company_code.strip() and company_code.strip().upper() != "ALL":
            conds.append('TRIM(m."CMPMP2") = :cmp')
            p_f14["cmp"] = company_code.strip()
        if branch_code and branch_code.strip() and branch_code.strip().upper() != "ALL":
            conds.append('TRIM(m."BRNMP2") = :brn')
            p_f14["brn"] = branch_code.strip()
        if frame_no and frame_no.strip():
            conds.append('TRIM(m."SERMP2") ILIKE :ser')
            p_f14["ser"] = f"%{frame_no.strip()}%"
        if product_code and product_code.strip():
            conds.append('TRIM(m."ITNMP2") ILIKE :prd')
            p_f14["prd"] = f"%{product_code.strip()}%"
        if vendor_code and vendor_code.strip():
            conds.append('TRIM(m."VNOMP2") ILIKE :vno')
            p_f14["vno"] = f"%{vendor_code.strip()}%"
        if search and search.strip():
            conds.append('(TRIM(m."SERMP2") ILIKE :s OR TRIM(m."ITNMP2") ILIKE :s OR TRIM(m."VNOMP2") ILIKE :s OR TRIM(COALESCE(p."TN1PM1", '')) ILIKE :s)')
            p_f14["s"] = f"%{search.strip()}%"

        where_clause = " AND ".join(conds)

        sql = text(f"""
            SELECT
                COALESCE(NULLIF(TRIM(m."SERMP2"), ''), '-') AS frame_no,
                COALESCE(NULLIF(TRIM(s."SNOSTY"), ''), '-') AS engine_no,
                TRIM(m."ITNMP2") AS item_code,
                COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), TRIM(m."ITNMP2")) AS item_name,
                COALESCE(NULLIF(TRIM(p."ITCPM1"), ''), '-') AS item_class,
                '-' AS color_code,
                '-' AS color_name,
                TRIM(m."VNOMP2") AS vendor_code,
                COALESCE(NULLIF(TRIM(v."TNMVM1"), ''), TRIM(m."VNOMP2")) AS vendor_name,
                LPAD(CAST(m."PDTMP2" AS TEXT), 6, '0') AS pdt_raw,
                (COALESCE(m."QT1MP2", 0) - COALESCE(m."RT1MP2", 0)) AS qty1,
                (COALESCE(m."QT2MP2", 0) - COALESCE(m."RT2MP2", 0)) AS qty2,
                (COALESCE(m."CSTMP2", 0) - COALESCE(m."RCTMP2", 0)) AS cost_amount
            FROM iszdta."BIKMP2" m
            LEFT JOIN iszdta."BIKSTY" s ON TRIM(m."SERMP2") = TRIM(s."SERSTY")
            LEFT JOIN iszdta."BIKVM1" v ON TRIM(m."VNOMP2") = TRIM(v."VNOVM1")
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(m."ITNMP2") = TRIM(p."ITNPM1")
            WHERE {where_clause}
            ORDER BY TRIM(m."SERMP2") ASC, m."PDTMP2" DESC, TRIM(m."ITNMP2") ASC
            LIMIT :limit OFFSET :offset
        """)
        rows = db.execute(sql, p_f14).mappings().fetchall()
        items = []
        total_qty1 = 0
        total_qty2 = 0
        total_cost_amount = 0.0
        for r in rows:
            d = dict(r)
            pdt = str(d.get("pdt_raw") or "")
            if len(pdt) == 6:
                d["month_year"] = f"{pdt[2:4]}/{pdt[:2]}"
            else:
                d["month_year"] = "-"
            q1 = int(d.get("qty1") or 0)
            q2 = int(d.get("qty2") or 0)
            cost = round(float(d.get("cost_amount") or 0.0), 2)
            d["qty1"] = q1
            d["qty2"] = q2
            d["cost_amount"] = cost
            total_qty1 += q1
            total_qty2 += q2
            total_cost_amount += cost
            items.append(d)

        return {
            "tab": "F14",
            "total": len(items),
            "total_qty1": total_qty1,
            "total_qty2": total_qty2,
            "total_cost_amount": round(total_cost_amount, 2),
            "items": items,
        }

    # Default fallback to F3
    return get_paq110_inquiry(
        tab="F3",
        company_code=company_code,
        branch_code=branch_code,
        dept_code=dept_code,
        doc_code=doc_code,
        from_date=from_date,
        to_date=to_date,
        month_year=month_year,
        vendor_code=vendor_code,
        product_code=product_code,
        frame_no=frame_no,
        doc_no=doc_no,
        search=search,
        limit=limit,
        offset=offset,
        db=db,
    )
