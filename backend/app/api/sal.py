"""
Sales Analysis & Statistics (SAL) API Router
Blueprint: AS/400 Library ISZLIB/SALSRC (SAQ110, SAR110, SAR210, SAR220, SAR290)
Database: PostgreSQL schema iszdta (BIKOM1, BIKCM1, BIKPM1, BIKPT1, BIKMAS)
"""
from typing import Any, Dict, List, Optional
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.database import get_db

router = APIRouter()


def format_as400_date(num_date: Optional[int]) -> str:
    """Format YYMMDD or YYYYMMDD to DD/MM/YYYY string"""
    if not num_date or num_date == 0:
        return ""
    s = str(int(num_date)).zfill(6)
    if len(s) == 6:
        yy, mm, dd = s[0:2], s[2:4], s[4:6]
        y_int = int(yy)
        full_year = 1900 + y_int if y_int >= 70 else 2000 + y_int
        return f"{dd}/{mm}/{full_year}"
    elif len(s) == 8:
        yyyy, mm, dd = s[0:4], s[4:6], s[6:8]
        return f"{dd}/{mm}/{yyyy}"
    return str(num_date)


# ─── 1. SAQ110: Sales Transactions & Multi-dimensional Analysis ─────────────
@router.get("/analysis")
def list_sales_analysis(
    search: Optional[str] = Query(None, description="Search by Order No, Customer, or Product"),
    customer_no: Optional[str] = Query(None),
    product_code: Optional[str] = Query(None),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Sales Orders & Analytical History (SAQ110 - BIKOM1 + BIKCM1 + BIKPM1)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if customer_no:
        conditions.append('TRIM(o."CNOOM1") = :cno')
        params["cno"] = customer_no.strip()

    if product_code:
        conditions.append('TRIM(o."PRCOM1") = :prd')
        params["prd"] = product_code.strip()

    if search:
        s = f"%{search.strip()}%"
        conditions.append("""
            (CAST(o."ORDOM1" AS TEXT) ILIKE :s 
             OR TRIM(o."CNOOM1") ILIKE :s 
             OR TRIM(c."TNMCM1") ILIKE :s 
             OR TRIM(o."PRDOM1") ILIKE :s
             OR TRIM(p."TN1PM1") ILIKE :s)
        """)
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f"""
        SELECT COUNT(*) 
        FROM iszdta."BIKOM1" o
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(o."CNOOM1") = TRIM(c."CNOCM1")
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(o."PRDOM1") = TRIM(p."ITNPM1")
        WHERE {where_clause}
    """)
    total = db.execute(sql_count, params).scalar() or 0

    sql = text(f"""
        SELECT 
            o."STSOM1" AS status,
            o."YAROM1" AS fiscal_year,
            TRIM(o."CMPOM1") AS company_code,
            TRIM(o."BRNOM1") AS branch_code,
            TRIM(o."DCDOM1") AS doc_code,
            o."ORDOM1" AS order_no,
            o."SEQOM1" AS seq_no,
            o."ODTOM1" AS order_date,
            TRIM(o."DEPOM1") AS department,
            TRIM(o."CNOOM1") AS customer_no,
            TRIM(c."TNMCM1") AS customer_name,
            TRIM(o."PRCOM1") AS product_code,
            TRIM(p."TN1PM1") AS product_name,
            TRIM(o."SEROM1") AS series_code,
            COALESCE(o."QO1OM1", 1) AS order_qty,
            COALESCE(o."UP1OM1", 0) AS unit_price,
            COALESCE(o."NATOM1", (COALESCE(o."QO1OM1", 1) * COALESCE(o."UP1OM1", 0))) AS net_amount,
            COALESCE(p."UC1PM1", 0) AS unit_cost
        FROM iszdta."BIKOM1" o
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(o."CNOOM1") = TRIM(c."CNOCM1")
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(o."PRDOM1") = TRIM(p."ITNPM1")
        WHERE {where_clause}
        ORDER BY o."ODTOM1" DESC, o."ORDOM1" DESC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    total_sales = 0.0

    for r in rows:
        item = dict(r)
        item["order_date_formatted"] = format_as400_date(item.get("order_date"))
        item["order_qty"] = int(item["order_qty"])
        item["unit_price"] = float(item["unit_price"])
        item["net_amount"] = float(item["net_amount"])
        item["unit_cost"] = float(item["unit_cost"])
        item["gross_profit"] = round(item["net_amount"] - (item["unit_cost"] * item["order_qty"]), 2)
        item["customer_name"] = item.get("customer_name") or f"Customer {item['customer_no']}"
        item["product_name"] = item.get("product_name") or f"Product {item['product_code']}"
        total_sales += item["net_amount"]
        items.append(item)

    return {
        "total": total,
        "total_sales_value": round(total_sales, 2),
        "items": items,
        "limit": limit,
        "offset": offset,
    }


# ─── 2. SAR110: Sales Summary by Product ─────────────────────────────────────
@router.get("/by-product")
def get_sales_by_product(db: Session = Depends(get_db)):
    """
    Sales Performance & Ranking by Product / Series (SAR110)
    """
    sql = text("""
        SELECT 
            TRIM(o."PRCOM1") AS product_code,
            COALESCE(TRIM(p."TN1PM1"), TRIM(o."PRCOM1")) AS product_name,
            TRIM(o."SEROM1") AS series_code,
            COUNT(DISTINCT o."ORDOM1") AS total_orders,
            SUM(COALESCE(o."QO1OM1", 1)) AS total_qty,
            SUM(COALESCE(o."NATOM1", (COALESCE(o."QO1OM1", 1) * COALESCE(o."UP1OM1", 0)))) AS total_sales_amount
        FROM iszdta."BIKOM1" o
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(o."PRDOM1") = TRIM(p."ITNPM1")
        GROUP BY TRIM(o."PRCOM1"), TRIM(p."TN1PM1"), TRIM(o."SEROM1")
        ORDER BY total_sales_amount DESC
        LIMIT 25
    """)
    rows = db.execute(sql).mappings().fetchall()
    items = []

    for r in rows:
        item = dict(r)
        item["total_qty"] = int(item["total_qty"] or 0)
        item["total_orders"] = int(item["total_orders"] or 0)
        item["total_sales_amount"] = round(float(item["total_sales_amount"] or 0), 2)
        items.append(item)

    return {"total": len(items), "products": items}


# ─── 3. SAR210: Sales Summary by Customer ────────────────────────────────────
@router.get("/by-customer")
def get_sales_by_customer(db: Session = Depends(get_db)):
    """
    Top Customers Sales Analysis & Contribution (SAR210)
    """
    sql = text("""
        SELECT 
            TRIM(o."CNOOM1") AS customer_no,
            COALESCE(TRIM(c."TNMCM1"), TRIM(o."CNOOM1")) AS customer_name,
            COUNT(DISTINCT o."ORDOM1") AS total_orders,
            SUM(COALESCE(o."QO1OM1", 1)) AS total_units,
            SUM(COALESCE(o."NATOM1", (COALESCE(o."QO1OM1", 1) * COALESCE(o."UP1OM1", 0)))) AS total_spent
        FROM iszdta."BIKOM1" o
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(o."CNOOM1") = TRIM(c."CNOCM1")
        GROUP BY TRIM(o."CNOOM1"), TRIM(c."TNMCM1")
        ORDER BY total_spent DESC
        LIMIT 25
    """)
    rows = db.execute(sql).mappings().fetchall()
    items = []

    for r in rows:
        item = dict(r)
        item["total_orders"] = int(item["total_orders"] or 0)
        item["total_units"] = int(item["total_units"] or 0)
        item["total_spent"] = round(float(item["total_spent"] or 0), 2)
        items.append(item)

    return {"total": len(items), "customers": items}


# ─── 4. SAR290: Executive Summary & Margin Analysis ──────────────────────────
@router.get("/summary")
def get_sales_summary(db: Session = Depends(get_db)):
    """
    Executive Sales Analysis & Gross Margin (SAR290)
    """
    sql = text("""
        SELECT 
            COUNT(DISTINCT o."ORDOM1") AS total_orders,
            SUM(COALESCE(o."QO1OM1", 1)) AS total_units_sold,
            SUM(COALESCE(o."NATOM1", (COALESCE(o."QO1OM1", 1) * COALESCE(o."UP1OM1", 0)))) AS total_revenue,
            SUM(COALESCE(o."QO1OM1", 1) * COALESCE(p."UC1PM1", 0)) AS total_cost
        FROM iszdta."BIKOM1" o
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(o."PRDOM1") = TRIM(p."ITNPM1")
    """)
    row = db.execute(sql).mappings().fetchone()

    rev = float(row["total_revenue"] if row and row["total_revenue"] else 0)
    cost = float(row["total_cost"] if row and row["total_cost"] else 0)
    profit = rev - cost
    margin_pct = (profit / rev * 100.0) if rev > 0 else 0.0

    return {
        "total_orders": int(row["total_orders"] if row else 0),
        "total_units_sold": int(row["total_units_sold"] if row else 0),
        "total_revenue": round(rev, 2),
        "total_cost": round(cost, 2),
        "gross_profit": round(profit, 2),
        "margin_percentage": round(margin_pct, 2),
    }
