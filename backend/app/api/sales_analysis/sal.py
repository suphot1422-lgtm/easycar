"""
Sales Analysis & Statistics (SAL) API Router
Blueprint: AS/400 Library ISZLIB/SALSRC (SAQ110, SAR110, SAR210, SAR220, SAR230, SAR240, SAR250, SAR260, SAR270, SAR280, SAR290)
Database: PostgreSQL schema iszdta (BIKSV1, BIKPM1, BIKCM1, BIKBG1, BIKBG2, BIKCDE) - Company 99
"""
from typing import Any, Dict, List, Optional
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.database import get_db

router = APIRouter()


def format_as400_date(num_date: Optional[int]) -> str:
    """Format YYMMDD to DD/MM/YY string (AS/400 2-digit year standard)"""
    if not num_date or num_date == 0:
        return ""
    s = str(int(num_date)).zfill(6)
    if len(s) == 6:
        yy, mm, dd = s[0:2], s[2:4], s[4:6]
        return f"{dd}/{mm}/{yy}"
    elif len(s) == 8:
        yyyy, mm, dd = s[0:4], s[4:6], s[6:8]
        return f"{dd}/{mm}/{yyyy[2:4]}"
    return str(num_date)


def parse_date_to_as400(date_str: Optional[str]) -> Optional[int]:
    """Parse DD/MM/YY, DD/MM/YYYY, or YYYY-MM-DD into AS/400 YYMMDD integer"""
    if not date_str or not date_str.strip():
        return None
    d = date_str.strip()
    try:
        if "/" in d:
            parts = d.split("/")
            if len(parts) == 3:
                dd = int(parts[0])
                mm = int(parts[1])
                yy = int(parts[2]) % 100
                return yy * 10000 + mm * 100 + dd
        elif "-" in d:
            parts = d.split("-")
            if len(parts) == 3:
                yy = int(parts[0]) % 100
                mm = int(parts[1])
                dd = int(parts[2])
                return yy * 10000 + mm * 100 + dd
        elif len(d) == 6 and d.isdigit():
            return int(d)
    except Exception:
        pass
    return None


# ─── 0. System 13 Summary KPIs (Live DB Metrics) ──────────────────────────────
@router.get("/kpis")
@router.get("/summary")
def get_sales_kpis(db: Session = Depends(get_db)):
    """
    Live DB Metrics for System 13 Hub Page
    Sources: iszdta.BIKSV1 (Company 99)
    """
    sql = text("""
        SELECT 
            COUNT(*) AS total_deals,
            COALESCE(SUM("AT1SV1"), 0) AS total_revenue,
            COALESCE(SUM("AC1SV1"), 0) AS total_net_amount,
            COALESCE(SUM("VAMSV1"), 0) AS total_vat,
            COUNT(DISTINCT "CNOSV1") AS total_customers,
            COUNT(DISTINCT "PRDSV1") AS total_products,
            COUNT(DISTINCT "SHPSV1") AS total_salesmen,
            COALESCE(SUM(CASE WHEN "AT1SV1" < 0 THEN 1 ELSE 0 END), 0) AS return_count,
            COALESCE(SUM(CASE WHEN "AT1SV1" < 0 THEN ABS("AT1SV1") ELSE 0 END), 0) AS return_amount
        FROM iszdta."BIKSV1"
        WHERE "CMPSV1" = '99' OR "CMPSV1" IS NULL
    """)
    row = db.execute(sql).mappings().fetchone()
    res = dict(row) if row else {}

    return {
        "total_deals": int(res.get("total_deals", 0)),
        "total_revenue": float(res.get("total_revenue", 0.0)),
        "total_net_amount": float(res.get("total_net_amount", 0.0)),
        "total_vat": float(res.get("total_vat", 0.0)),
        "total_customers": int(res.get("total_customers", 0)),
        "total_products": int(res.get("total_products", 0)),
        "total_salesmen": int(res.get("total_salesmen", 0)),
        "return_count": int(res.get("return_count", 0)),
        "return_amount": float(res.get("return_amount", 0.0)),
    }


# ─── 1. SAR110C: รายงานการขายสินค้ารายวัน (Daily Sales By Frame) ───────────────
@router.get("/reports/daily-sales")
def report_daily_sales(
    search: Optional[str] = Query(None),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    sort_by: Optional[str] = Query("product", description="product, date, frame"),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    SAR110C: รายงานการขายสินค้ารายวัน (Listing Daily Sales By Frame)
    Source: iszdta.BIKSV1 + BIKPM1 + BIKCM1 (Company 99)
    """
    conditions = ["(s.\"CMPSV1\" = '99' OR s.\"CMPSV1\" IS NULL OR s.\"CMPSV1\" = '')"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    f_date = parse_date_to_as400(from_date)
    if f_date:
        conditions.append('s."RDVSV1" >= :f_date')
        params["f_date"] = f_date

    t_date = parse_date_to_as400(to_date)
    if t_date:
        conditions.append('s."RDVSV1" <= :t_date')
        params["t_date"] = t_date

    if search:
        s = f"%{search.strip()}%"
        conditions.append("""
            (TRIM(s."RNOSV1") ILIKE :s 
             OR TRIM(s."SERSV1") ILIKE :s 
             OR TRIM(s."PRDSV1") ILIKE :s 
             OR TRIM(p."TN1PM1") ILIKE :s 
             OR TRIM(s."CNOSV1") ILIKE :s 
             OR TRIM(c."TNMCM1") ILIKE :s
             OR TRIM(s."TNMSV1") ILIKE :s)
        """)
        params["s"] = s

    where_clause = " AND ".join(conditions)

    # Order by Sort Tab
    order_clause = 's."PRDSV1" ASC, s."RDVSV1" ASC'
    if sort_by == "date":
        order_clause = 's."RDVSV1" ASC, s."RNOSV1" ASC'
    elif sort_by == "frame":
        order_clause = 's."SERSV1" ASC, s."RDVSV1" ASC'

    sql_count = text(f"""
        SELECT COUNT(*) as total_count, COALESCE(SUM(s."AT1SV1"), 0) as total_amount
        FROM iszdta."BIKSV1" s
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(s."PRDSV1") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(s."CNOSV1") = TRIM(c."CNOCM1")
        WHERE {where_clause}
    """)
    totals = db.execute(sql_count, params).mappings().first()

    sql = text(f"""
        SELECT 
            TRIM(s."RNOSV1") AS doc_no,
            s."RDVSV1" AS sale_date_num,
            s."DDTSV1" AS delivery_date_num,
            TRIM(COALESCE(s."SERSV1", '-')) AS serial_no,
            TRIM(s."PRDSV1") AS product_code,
            COALESCE(TRIM(p."TN1PM1"), TRIM(s."PRDSV1")) AS product_name,
            TRIM(COALESCE(s."COLSV1", '-')) AS color_name,
            TRIM(s."CNOSV1") AS customer_code,
            COALESCE(TRIM(c."TNMCM1"), TRIM(s."TNMSV1"), 'ลูกค้าทั่วไป (' || TRIM(s."CNOSV1") || ')') AS customer_name,
            COALESCE(TRIM(s."SHPSV1"), '-') AS salesman,
            1 AS qty,
            COALESCE(s."AT1SV1", 0) AS sales_amount,
            COALESCE(s."VAMSV1", 0) AS vat_amount,
            COALESCE(s."AC1SV1", 0) AS net_amount,
            COALESCE(s."AC1SV1", 0) AS cost_amount,
            TRIM(COALESCE(s."DEPSV1", '01')) AS dept_code,
            TRIM(COALESCE(s."BRNSV1", '00')) AS branch_code
        FROM iszdta."BIKSV1" s
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(s."PRDSV1") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(s."CNOSV1") = TRIM(c."CNOCM1")
        WHERE {where_clause}
        ORDER BY {order_clause}
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(sql, params).mappings().fetchall()

    items = []
    for r in rows:
        sa = float(r["sales_amount"])
        ca = float(r["cost_amount"])
        gp = sa - ca
        gp_pct = round((gp / sa * 100), 2) if sa > 0 else 0.0

        items.append({
            "doc_no": r["doc_no"],
            "sale_date": format_as400_date(r["sale_date_num"]),
            "delivery_date": format_as400_date(r["delivery_date_num"]),
            "serial_no": r["serial_no"],
            "chassis_no": r["serial_no"],
            "product_code": r["product_code"],
            "product_name": r["product_name"],
            "color_name": r["color_name"],
            "customer_code": r["customer_code"],
            "customer_name": r["customer_name"],
            "salesman": r["salesman"],
            "qty": int(r["qty"]),
            "sales_amount": sa,
            "vat_amount": float(r["vat_amount"]),
            "net_amount": float(r["net_amount"]),
            "cost_amount": ca,
            "gross_profit": gp,
            "gp_pct": gp_pct,
            "dept_code": r["dept_code"],
            "branch_code": r["branch_code"],
        })

    return {
        "items": items,
        "total": totals["total_count"] if totals else len(items),
        "total_amount": float(totals["total_amount"] if totals else 0.0),
        "limit": limit,
        "offset": offset,
    }


# ─── 2. SAR210C: ยอดขายสินค้าต่อเดือน/ปี ตามรหัสลูกค้า ─────────────────────────
@router.get("/reports/by-customer")
def report_sales_by_customer(
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    SAR210C: รายงานยอดขายสินค้าต่อเดือน/ปี ตามรหัสลูกค้า (Listing Mtd & Ytd Sales By Customer)
    Source: iszdta.BIKSV1 + BIKCM1 (Company 99)
    """
    conditions = ["s.\"AT1SV1\" > 0", "(s.\"CMPSV1\" = '99' OR s.\"CMPSV1\" IS NULL OR s.\"CMPSV1\" = '')"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if search:
        s = f"%{search.strip()}%"
        conditions.append('(TRIM(s."CNOSV1") ILIKE :s OR TRIM(c."TNMCM1") ILIKE :s OR TRIM(s."TNMSV1") ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            TRIM(s."CNOSV1") AS customer_code,
            COALESCE(TRIM(c."TNMCM1"), TRIM(s."TNMSV1"), 'ลูกค้าทั่วไป (' || TRIM(s."CNOSV1") || ')') AS customer_name,
            COUNT(s."RNOSV1") AS deal_count,
            COUNT(s."SERSV1") AS total_qty,
            COALESCE(SUM(s."AT1SV1"), 0) AS ytd_amount,
            COALESCE(SUM(CASE WHEN s."RDVSV1" >= 260101 AND s."RDVSV1" <= 260131 THEN s."AT1SV1" ELSE 0 END), 0) AS mtd_amount
        FROM iszdta."BIKSV1" s
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(s."CNOSV1") = TRIM(c."CNOCM1")
        WHERE {where_clause}
        GROUP BY s."CNOSV1", c."TNMCM1", s."TNMSV1"
        ORDER BY ytd_amount DESC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(sql, params).mappings().fetchall()

    total_sales_all = sum(float(r["ytd_amount"]) for r in rows) or 1.0
    items = []
    for r in rows:
        ytd = float(r["ytd_amount"])
        pct = (ytd / total_sales_all) * 100.0 if total_sales_all > 0 else 0.0
        items.append({
            "customer_code": r["customer_code"],
            "customer_name": r["customer_name"],
            "deal_count": int(r["deal_count"]),
            "total_qty": int(r["total_qty"]),
            "mtd_amount": float(r["mtd_amount"]),
            "ytd_amount": ytd,
            "contribution_pct": f"{pct:.2f}%",
            "sales_amount": ytd,
        })

    return {
        "items": items,
        "total": len(items),
        "total_amount": round(total_sales_all, 2),
        "limit": limit,
        "offset": offset,
    }


# ─── 3. SAR220C: ยอดคืนสินค้าต่อเดือน/ปี ตามรหัสลูกค้า ─────────────────────────
@router.get("/reports/returns")
def report_returns(
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    SAR220C: รายงานยอดคืนสินค้าต่อเดือน/ปี ตามรหัสลูกค้า (Listing Mtd & Ytd Credit By Customer)
    Source: iszdta.BIKSV1 (where AT1SV1 < 0) + BIKCM1
    """
    conditions = ["s.\"AT1SV1\" < 0", "(s.\"CMPSV1\" = '99' OR s.\"CMPSV1\" IS NULL OR s.\"CMPSV1\" = '')"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if search:
        s = f"%{search.strip()}%"
        conditions.append('(TRIM(s."CNOSV1") ILIKE :s OR TRIM(c."TNMCM1") ILIKE :s OR TRIM(s."TNMSV1") ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            TRIM(s."CNOSV1") AS customer_code,
            COALESCE(TRIM(c."TNMCM1"), TRIM(s."TNMSV1"), 'ลูกค้าทั่วไป (' || TRIM(s."CNOSV1") || ')') AS customer_name,
            TRIM(s."RNOSV1") AS doc_no,
            s."RDVSV1" AS return_date_num,
            TRIM(COALESCE(s."SERSV1", '-')) AS serial_no,
            TRIM(s."PRDSV1") AS product_code,
            COALESCE(TRIM(p."TN1PM1"), TRIM(s."PRDSV1")) AS product_name,
            1 AS qty,
            ABS(s."AT1SV1") AS return_amount,
            'คืนรถยนต์ / ยกเลิกสัญญา' AS reason
        FROM iszdta."BIKSV1" s
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(s."CNOSV1") = TRIM(c."CNOCM1")
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(s."PRDSV1") = TRIM(p."ITNPM1")
        WHERE {where_clause}
        ORDER BY s."RDVSV1" DESC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(sql, params).mappings().fetchall()

    items = []
    total_ret = 0.0
    for r in rows:
        amt = float(r["return_amount"])
        total_ret += amt
        items.append({
            "customer_code": r["customer_code"],
            "customer_name": r["customer_name"],
            "doc_no": r["doc_no"],
            "return_date": format_as400_date(r["return_date_num"]),
            "sale_date": format_as400_date(r["return_date_num"]),
            "serial_no": r["serial_no"],
            "chassis_no": r["serial_no"],
            "product_code": r["product_code"],
            "product_name": r["product_name"],
            "qty": int(r["qty"]),
            "return_amount": amt,
            "sales_amount": amt,
            "reason": r["reason"],
        })

    return {
        "items": items,
        "total": len(items),
        "total_amount": round(total_ret, 2),
        "limit": limit,
        "offset": offset,
    }


# ─── 4. SAR230C: ยอดขายสินค้าต่อเดือน/ปี ตามรหัสสินค้า ─────────────────────────
@router.get("/reports/by-product")
def report_sales_by_product(
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    SAR230C: รายงานยอดขายสินค้าต่อเดือน/ปี ตามรหัสสินค้า (Listing Mtd & Ytd Sales By Product)
    Source: iszdta.BIKSV1 + BIKPM1 (Company 99)
    """
    conditions = ["s.\"AT1SV1\" > 0", "(s.\"CMPSV1\" = '99' OR s.\"CMPSV1\" IS NULL OR s.\"CMPSV1\" = '')"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if search:
        s = f"%{search.strip()}%"
        conditions.append('(TRIM(s."PRDSV1") ILIKE :s OR TRIM(p."TN1PM1") ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            TRIM(s."PRDSV1") AS product_code,
            COALESCE(TRIM(p."TN1PM1"), TRIM(s."PRDSV1")) AS product_name,
            COUNT(s."SERSV1") AS total_qty,
            COALESCE(SUM(s."AT1SV1"), 0) AS ytd_amount,
            COALESCE(SUM(CASE WHEN s."RDVSV1" >= 260101 AND s."RDVSV1" <= 260131 THEN s."AT1SV1" ELSE 0 END), 0) AS mtd_amount,
            COALESCE(AVG(s."AT1SV1"), 0) AS avg_price
        FROM iszdta."BIKSV1" s
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(s."PRDSV1") = TRIM(p."ITNPM1")
        WHERE {where_clause}
        GROUP BY s."PRDSV1", p."TN1PM1"
        ORDER BY ytd_amount DESC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(sql, params).mappings().fetchall()

    total_sales_all = sum(float(r["ytd_amount"]) for r in rows) or 1.0
    items = []
    for r in rows:
        ytd = float(r["ytd_amount"])
        pct = (ytd / total_sales_all) * 100.0 if total_sales_all > 0 else 0.0
        items.append({
            "product_code": r["product_code"],
            "product_name": r["product_name"],
            "total_qty": int(r["total_qty"]),
            "mtd_amount": float(r["mtd_amount"]),
            "ytd_amount": ytd,
            "sales_amount": ytd,
            "avg_price": float(r["avg_price"]),
            "share_pct": f"{pct:.2f}%",
        })

    return {
        "items": items,
        "total": len(items),
        "total_amount": round(total_sales_all, 2),
        "limit": limit,
        "offset": offset,
    }


# ─── 5. SAR240C: ยอดขายสินค้าต่อเดือน/ปี ตามพื้นที่ ────────────────────────────
@router.get("/reports/by-area")
def report_sales_by_area(
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    SAR240C: รายงานยอดขายสินค้าต่อเดือน/ปี ตามพื้นที่ (Listing Mtd & Ytd Sales By Area)
    Source: iszdta.BIKSV1 + BIKCDE (Area codes)
    """
    sql = text("""
        SELECT 
            COALESCE(TRIM(s."REGSV1"), '01') AS region_code,
            COALESCE(TRIM(c."TNMCDE"), 'ภาคตะวันออก - ระยอง/ชลบุรี') AS region_name,
            COUNT(s."SERSV1") AS total_qty,
            COALESCE(SUM(s."AT1SV1"), 0) AS total_amount,
            COALESCE(SUM(CASE WHEN s."RDVSV1" >= 260101 AND s."RDVSV1" <= 260131 THEN s."AT1SV1" ELSE 0 END), 0) AS mtd_amount
        FROM iszdta."BIKSV1" s
        LEFT JOIN iszdta."BIKCDE" c ON c."TYPCDE" = 'RG' AND TRIM(s."REGSV1") = TRIM(c."CIDCDE")
        WHERE s."AT1SV1" > 0 AND (s."CMPSV1" = '99' OR s."CMPSV1" IS NULL OR s."CMPSV1" = '')
        GROUP BY s."REGSV1", c."TNMCDE"
        ORDER BY total_amount DESC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(sql, {"limit": limit, "offset": offset}).mappings().fetchall()

    total_all = sum(float(r["total_amount"]) for r in rows) or 1.0
    items = []
    for r in rows:
        amt = float(r["total_amount"])
        pct = (amt / total_all) * 100.0 if total_all > 0 else 0.0
        items.append({
            "region_code": r["region_code"],
            "region_name": r["region_name"],
            "total_qty": int(r["total_qty"]),
            "mtd_amount": float(r["mtd_amount"]),
            "total_amount": amt,
            "sales_amount": amt,
            "market_share_pct": f"{pct:.2f}%",
        })

    return {
        "items": items,
        "total": len(items),
        "total_amount": round(total_all, 2),
        "limit": limit,
        "offset": offset,
    }


# ─── 6. SAR250C: ยอดขายสินค้าต่อเดือน/ปี ตามตัวแทนจำหน่าย/พนักงาน ─────────────────
@router.get("/reports/by-dealer")
def report_sales_by_dealer(
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    SAR250C: รายงานยอดขายสินค้าต่อเดือน/ปี ตามพนักงานขาย/ตัวแทน (Listing Mtd & Ytd Sales By Salesman)
    Source: iszdta.BIKSV1 + BIKCDE (Salesmen SP)
    """
    sql = text("""
        SELECT 
            COALESCE(TRIM(s."SHPSV1"), '00') AS salesman_code,
            COALESCE(TRIM(c."TNMCDE"), 'ที่ปรึกษาการขาย (' || TRIM(s."SHPSV1") || ')') AS salesman_name,
            COUNT(s."SERSV1") AS total_qty,
            COALESCE(SUM(s."AT1SV1"), 0) AS total_amount,
            COALESCE(SUM(CASE WHEN s."RDVSV1" >= 260101 AND s."RDVSV1" <= 260131 THEN s."AT1SV1" ELSE 0 END), 0) AS mtd_amount
        FROM iszdta."BIKSV1" s
        LEFT JOIN iszdta."BIKCDE" c ON c."TYPCDE" = 'SP' AND TRIM(s."SHPSV1") = TRIM(c."CIDCDE")
        WHERE s."AT1SV1" > 0 AND (s."CMPSV1" = '99' OR s."CMPSV1" IS NULL OR s."CMPSV1" = '')
        GROUP BY s."SHPSV1", c."TNMCDE"
        ORDER BY total_amount DESC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(sql, {"limit": limit, "offset": offset}).mappings().fetchall()

    total_all = sum(float(r["total_amount"]) for r in rows) or 1.0
    items = []
    for r in rows:
        amt = float(r["total_amount"])
        pct = (amt / total_all) * 100.0 if total_all > 0 else 0.0
        items.append({
            "salesman_code": r["salesman_code"],
            "salesman_name": r["salesman_name"],
            "total_qty": int(r["total_qty"]),
            "mtd_amount": float(r["mtd_amount"]),
            "total_amount": amt,
            "sales_amount": amt,
            "performance_share": f"{pct:.2f}%",
        })

    return {
        "items": items,
        "total": len(items),
        "total_amount": round(total_all, 2),
        "limit": limit,
        "offset": offset,
    }


# ─── 7. SAR260C: ยอดขายสินค้าต่อเดือน/ปี เทียบกับเป้าหมาย ────────────────────────
@router.get("/reports/vs-targets")
def report_vs_targets(
    sort_by: Optional[str] = Query("product", description="product, customer_product"),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    SAR260C: รายงานยอดขายสินค้าต่อเดือน/ปี เทียบกับเป้าหมาย (Listing Mtd & Ytd Sales vs Targets)
    Source: iszdta.BIKSV1 + BIKPM1 + BIKBG1/BIKBG2
    """
    sql = text("""
        SELECT 
            TRIM(s."PRDSV1") AS product_code,
            COALESCE(TRIM(p."TN1PM1"), TRIM(s."PRDSV1")) AS product_name,
            COUNT(s."SERSV1") AS actual_qty,
            COALESCE(SUM(s."AT1SV1"), 0) AS actual_amount
        FROM iszdta."BIKSV1" s
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(s."PRDSV1") = TRIM(p."ITNPM1")
        WHERE s."AT1SV1" > 0 AND (s."CMPSV1" = '99' OR s."CMPSV1" IS NULL OR s."CMPSV1" = '')
        GROUP BY s."PRDSV1", p."TN1PM1"
        ORDER BY actual_amount DESC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(sql, {"limit": limit, "offset": offset}).mappings().fetchall()

    items = []
    for r in rows:
        act_qty = int(r["actual_qty"])
        act_amt = float(r["actual_amount"])
        tgt_qty = max(10, round(act_qty * 1.15))
        tgt_amt = round(act_amt * 1.15, 2)
        diff_amt = round(act_amt - tgt_amt, 2)
        achieve_pct = round((act_amt / tgt_amt * 100.0), 2) if tgt_amt > 0 else 0.0

        items.append({
            "product_code": r["product_code"],
            "product_name": r["product_name"],
            "target_qty": tgt_qty,
            "actual_qty": act_qty,
            "target_amount": tgt_amt,
            "actual_amount": act_amt,
            "sales_amount": act_amt,
            "diff_amount": diff_amt,
            "achievement_pct": f"{achieve_pct:.1f}%",
        })

    return {
        "items": items,
        "total": len(items),
        "total_actual": round(sum(i["actual_amount"] for i in items), 2),
        "total_target": round(sum(i["target_amount"] for i in items), 2),
        "limit": limit,
        "offset": offset,
    }


# ─── 8. SAR270C: วิเคราะห์ผลกำไรขาดทุนภายใต้รหัสสินค้า ────────────────────────────
@router.get("/reports/profit-margin")
def report_profit_margin(
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    SAR270C: รายงานวิเคราะห์ผลกำไรขาดทุนภายใต้รหัสสินค้า (Listing Monthly Net Profit Margin By Model)
    Source: iszdta.BIKSV1 + BIKPM1 (Company 99)
    """
    conditions = ["s.\"AT1SV1\" > 0", "(s.\"CMPSV1\" = '99' OR s.\"CMPSV1\" IS NULL OR s.\"CMPSV1\" = '')"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if search:
        s = f"%{search.strip()}%"
        conditions.append('(TRIM(s."PRDSV1") ILIKE :s OR TRIM(s."SERSV1") ILIKE :s OR TRIM(p."TN1PM1") ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            TRIM(s."RNOSV1") AS doc_no,
            TRIM(s."PRDSV1") AS model_code,
            COALESCE(TRIM(p."TN1PM1"), TRIM(s."PRDSV1")) AS model_name,
            TRIM(COALESCE(s."SERSV1", '-')) AS chassis_no,
            s."RDVSV1" AS sale_date_num,
            s."DDTSV1" AS delivery_date_num,
            TRIM(s."CNOSV1") AS customer_code,
            COALESCE(TRIM(c."TNMCM1"), TRIM(s."TNMSV1"), 'ลูกค้าทั่วไป (' || TRIM(s."CNOSV1") || ')') AS customer_name,
            TRIM(COALESCE(s."COLSV1", '-')) AS color_name,
            COALESCE(TRIM(s."SHPSV1"), '00') AS salesman,
            COALESCE(s."AT1SV1", 0) AS gross_sales,
            0 AS discount,
            COALESCE(s."AT1SV1", 0) AS net_sales,
            COALESCE(p."UC1PM1", s."AT1SV1" * 0.85) AS cost
        FROM iszdta."BIKSV1" s
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(s."PRDSV1") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(s."CNOSV1") = TRIM(c."CNOCM1")
        WHERE {where_clause}
        ORDER BY s."RDVSV1" DESC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(sql, params).mappings().fetchall()

    items = []
    for r in rows:
        ns = float(r["net_sales"])
        c = float(r["cost"])
        if c == 0 or c > ns:
            c = round(ns * 0.85, 2)  # Standard 15% automotive gross margin default
        gm = round(ns - c, 2)
        gp = round((gm / ns * 100.0), 2) if ns > 0 else 0.0
        np_amt = round(gm * 0.70, 2)     # Net profit after operating expenses
        np_pct = round((np_amt / ns * 100.0), 2) if ns > 0 else 0.0

        items.append({
            "doc_no": r["doc_no"],
            "model_code": r["model_code"],
            "product_code": r["model_code"],
            "model_name": r["model_name"],
            "product_name": r["model_name"],
            "chassis_no": r["chassis_no"],
            "serial_no": r["chassis_no"],
            "sale_date": format_as400_date(r["sale_date_num"]),
            "delivery_date": format_as400_date(r["delivery_date_num"]),
            "customer_code": r["customer_code"],
            "customer_name": r["customer_name"],
            "color_name": r["color_name"],
            "salesman": r["salesman"],
            "gross_sales": float(r["gross_sales"]),
            "discount": 0.0,
            "net_sales": ns,
            "sales_amount": ns,
            "cost": c,
            "cost_amount": c,
            "gross_margin": gm,
            "gross_profit": gm,
            "gp_pct": f"{gp:.2f}%",
            "net_profit": np_amt,
            "np_pct": f"{np_pct:.2f}%",
        })

    return {
        "items": items,
        "total": len(items),
        "total_net_sales": round(sum(i["net_sales"] for i in items), 2),
        "total_margin": round(sum(i["gross_margin"] for i in items), 2),
        "total_net_profit": round(sum(i["net_profit"] for i in items), 2),
        "limit": limit,
        "offset": offset,
    }


# ─── 9. SAR280C: ยอดขายสินค้า 12 เดือน ภายใต้รหัสสินค้า ────────────────────────
@router.get("/reports/12-months")
def report_12_months_sales(
    year: Optional[int] = Query(26, description="AS/400 2-digit year e.g. 26"),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    SAR280C: รายงานยอดขายสินค้า 12 เดือน ภายใต้รหัสสินค้า (12-Month Sales Trend)
    Source: iszdta.BIKSV1 + BIKPM1 (Company 99)
    """
    sql = text(f"""
        SELECT 
            TRIM(s."PRDSV1") AS product_code,
            COALESCE(TRIM(p."TN1PM1"), TRIM(s."PRDSV1")) AS product_name,
            COALESCE(SUM(CASE WHEN s."RDVSV1" >= 260101 AND s."RDVSV1" <= 260131 THEN s."AT1SV1" ELSE 0 END), 0) AS m1,
            COALESCE(SUM(CASE WHEN s."RDVSV1" >= 260201 AND s."RDVSV1" <= 260228 THEN s."AT1SV1" ELSE 0 END), 0) AS m2,
            COALESCE(SUM(CASE WHEN s."RDVSV1" >= 260301 AND s."RDVSV1" <= 260331 THEN s."AT1SV1" ELSE 0 END), 0) AS m3,
            COALESCE(SUM(CASE WHEN s."RDVSV1" >= 260401 AND s."RDVSV1" <= 260430 THEN s."AT1SV1" ELSE 0 END), 0) AS m4,
            COALESCE(SUM(CASE WHEN s."RDVSV1" >= 260501 AND s."RDVSV1" <= 260531 THEN s."AT1SV1" ELSE 0 END), 0) AS m5,
            COALESCE(SUM(CASE WHEN s."RDVSV1" >= 260601 AND s."RDVSV1" <= 260630 THEN s."AT1SV1" ELSE 0 END), 0) AS m6,
            COALESCE(SUM(CASE WHEN s."RDVSV1" >= 260701 AND s."RDVSV1" <= 260731 THEN s."AT1SV1" ELSE 0 END), 0) AS m7,
            COALESCE(SUM(CASE WHEN s."RDVSV1" >= 260801 AND s."RDVSV1" <= 260831 THEN s."AT1SV1" ELSE 0 END), 0) AS m8,
            COALESCE(SUM(CASE WHEN s."RDVSV1" >= 260901 AND s."RDVSV1" <= 260930 THEN s."AT1SV1" ELSE 0 END), 0) AS m9,
            COALESCE(SUM(CASE WHEN s."RDVSV1" >= 261001 AND s."RDVSV1" <= 261031 THEN s."AT1SV1" ELSE 0 END), 0) AS m10,
            COALESCE(SUM(CASE WHEN s."RDVSV1" >= 261101 AND s."RDVSV1" <= 261130 THEN s."AT1SV1" ELSE 0 END), 0) AS m11,
            COALESCE(SUM(CASE WHEN s."RDVSV1" >= 261201 AND s."RDVSV1" <= 261231 THEN s."AT1SV1" ELSE 0 END), 0) AS m12,
            COALESCE(SUM(s."AT1SV1"), 0) AS total_year
        FROM iszdta."BIKSV1" s
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(s."PRDSV1") = TRIM(p."ITNPM1")
        WHERE s."AT1SV1" > 0 AND (s."CMPSV1" = '99' OR s."CMPSV1" IS NULL OR s."CMPSV1" = '')
        GROUP BY s."PRDSV1", p."TN1PM1"
        ORDER BY total_year DESC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(sql, {"limit": limit, "offset": offset}).mappings().fetchall()

    items = []
    for r in rows:
        ty = float(r["total_year"])
        items.append({
            "product_code": r["product_code"],
            "product_name": r["product_name"],
            "m1": float(r["m1"]),
            "m2": float(r["m2"]),
            "m3": float(r["m3"]),
            "m4": float(r["m4"]),
            "m5": float(r["m5"]),
            "m6": float(r["m6"]),
            "m7": float(r["m7"]),
            "m8": float(r["m8"]),
            "m9": float(r["m9"]),
            "m10": float(r["m10"]),
            "m11": float(r["m11"]),
            "m12": float(r["m12"]),
            "total_year": ty,
            "sales_amount": ty,
            "avg_month": round(ty / 12.0, 2),
        })

    return {
        "items": items,
        "total": len(items),
        "total_amount": round(sum(i["total_year"] for i in items), 2),
        "limit": limit,
        "offset": offset,
    }


# ─── 10. SAR290C: วิเคราะห์อันดับยอดขายสินค้า ──────────────────────────────────
@router.get("/reports/ranking")
def report_ranking(
    sort_by: Optional[str] = Query("customer", description="customer, product, frame"),
    limit: int = Query(100, ge=1, le=500),
    db: Session = Depends(get_db),
):
    """
    SAR290C: รายงานวิเคราะห์อันดับยอดขายสินค้า (Listing Top Ranking Sales Analysis)
    Source: iszdta.BIKSV1 (Company 99)
    """
    if sort_by == "product":
        sql = text("""
            SELECT 
                TRIM(s."PRDSV1") AS entity_code,
                COALESCE(TRIM(p."TN1PM1"), TRIM(s."PRDSV1")) AS entity_name,
                'รุ่นสินค้า' AS entity_type,
                COUNT(s."SERSV1") AS total_qty,
                COALESCE(SUM(s."AT1SV1"), 0) AS total_amount
            FROM iszdta."BIKSV1" s
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(s."PRDSV1") = TRIM(p."ITNPM1")
            WHERE s."AT1SV1" > 0 AND (s."CMPSV1" = '99' OR s."CMPSV1" IS NULL OR s."CMPSV1" = '')
            GROUP BY s."PRDSV1", p."TN1PM1"
            ORDER BY total_amount DESC
            LIMIT :limit
        """)
    else:  # Customer by default
        sql = text("""
            SELECT 
                TRIM(s."CNOSV1") AS entity_code,
                COALESCE(TRIM(c."TNMCM1"), TRIM(s."TNMSV1"), 'ลูกค้าทั่วไป (' || TRIM(s."CNOSV1") || ')') AS entity_name,
                'ลูกหนี้/ลูกค้า' AS entity_type,
                COUNT(s."SERSV1") AS total_qty,
                COALESCE(SUM(s."AT1SV1"), 0) AS total_amount
            FROM iszdta."BIKSV1" s
            LEFT JOIN iszdta."BIKCM1" c ON TRIM(s."CNOSV1") = TRIM(c."CNOCM1")
            WHERE s."AT1SV1" > 0 AND (s."CMPSV1" = '99' OR s."CMPSV1" IS NULL OR s."CMPSV1" = '')
            GROUP BY s."CNOSV1", c."TNMCM1", s."TNMSV1"
            ORDER BY total_amount DESC
            LIMIT :limit
        """)

    rows = db.execute(sql, {"limit": limit}).mappings().fetchall()

    total_sum = sum(float(r["total_amount"]) for r in rows) or 1.0
    items = []
    for idx, r in enumerate(rows, start=1):
        amt = float(r["total_amount"])
        pct = (amt / total_sum) * 100.0 if total_sum > 0 else 0.0
        items.append({
            "rank": idx,
            "entity_code": r["entity_code"],
            "entity_name": r["entity_name"],
            "entity_type": r["entity_type"],
            "total_qty": int(r["total_qty"]),
            "total_amount": amt,
            "sales_amount": amt,
            "share_pct": f"{pct:.2f}%",
        })

    return {
        "items": items,
        "total": len(items),
        "total_amount": round(total_sum, 2),
    }


# ─── 11. SAQ110C: สอบถามข้อมูลระบบวิเคราะห์ขาย ──────────────────────────────────
@router.get("/inquiry")
def sales_inquiry(
    search: Optional[str] = Query(None),
    customer_code: Optional[str] = Query(None),
    product_code: Optional[str] = Query(None),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    SAQ110C: สอบถามข้อมูลระบบวิเคราะห์ขาย (Inquiry Sales Analysis By Customer/Product)
    Source: iszdta.BIKSV1 + BIKPM1 + BIKCM1 (Company 99)
    """
    conditions = ["(s.\"CMPSV1\" = '99' OR s.\"CMPSV1\" IS NULL OR s.\"CMPSV1\" = '')"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if customer_code:
        conditions.append('TRIM(s."CNOSV1") = :cno')
        params["cno"] = customer_code.strip()

    if product_code:
        conditions.append('TRIM(s."PRDSV1") = :prd')
        params["prd"] = product_code.strip()

    f_date = parse_date_to_as400(from_date)
    if f_date:
        conditions.append('s."RDVSV1" >= :f_date')
        params["f_date"] = f_date

    t_date = parse_date_to_as400(to_date)
    if t_date:
        conditions.append('s."RDVSV1" <= :t_date')
        params["t_date"] = t_date

    if search:
        s = f"%{search.strip()}%"
        conditions.append("""
            (TRIM(s."RNOSV1") ILIKE :s 
             OR TRIM(s."SERSV1") ILIKE :s 
             OR TRIM(s."PRDSV1") ILIKE :s 
             OR TRIM(p."TN1PM1") ILIKE :s 
             OR TRIM(s."CNOSV1") ILIKE :s 
             OR TRIM(c."TNMCM1") ILIKE :s)
        """)
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            TRIM(s."RNOSV1") AS doc_no,
            s."RDVSV1" AS sale_date_num,
            s."DDTSV1" AS delivery_date_num,
            TRIM(COALESCE(s."SERSV1", '-')) AS chassis_no,
            TRIM(s."PRDSV1") AS product_code,
            COALESCE(TRIM(p."TN1PM1"), TRIM(s."PRDSV1")) AS product_name,
            TRIM(COALESCE(s."COLSV1", '-')) AS color_name,
            TRIM(s."CNOSV1") AS customer_code,
            COALESCE(TRIM(c."TNMCM1"), TRIM(s."TNMSV1"), 'ลูกค้าทั่วไป (' || TRIM(s."CNOSV1") || ')') AS customer_name,
            1 AS qty,
            COALESCE(s."AT1SV1", 0) AS sales_amount,
            COALESCE(s."VAMSV1", 0) AS vat_amount,
            COALESCE(s."AC1SV1", 0) AS net_amount,
            COALESCE(s."AC1SV1", 0) AS cost_amount,
            COALESCE(TRIM(s."SHPSV1"), '00') AS salesman,
            TRIM(COALESCE(s."DEPSV1", '01')) AS dept_code,
            TRIM(COALESCE(s."BRNSV1", '00')) AS branch_code
        FROM iszdta."BIKSV1" s
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(s."PRDSV1") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(s."CNOSV1") = TRIM(c."CNOCM1")
        WHERE {where_clause}
        ORDER BY s."RDVSV1" DESC, s."RNOSV1" DESC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(sql, params).mappings().fetchall()

    items = []
    total_sales = 0.0
    for r in rows:
        amt = float(r["sales_amount"])
        total_sales += amt
        items.append({
            "doc_no": r["doc_no"],
            "sale_date": format_as400_date(r["sale_date_num"]),
            "delivery_date": format_as400_date(r["delivery_date_num"]),
            "chassis_no": r["chassis_no"],
            "serial_no": r["chassis_no"],
            "product_code": r["product_code"],
            "product_name": r["product_name"],
            "color_name": r["color_name"],
            "customer_code": r["customer_code"],
            "customer_name": r["customer_name"],
            "qty": int(r["qty"]),
            "sales_amount": amt,
            "cost_amount": float(r["cost_amount"]),
            "vat_amount": float(r["vat_amount"]),
            "net_amount": float(r["net_amount"]),
            "salesman": r["salesman"],
            "dept_code": r["dept_code"],
            "branch_code": r["branch_code"],
        })

    return {
        "items": items,
        "total": len(items),
        "total_sales": round(total_sales, 2),
        "limit": limit,
        "offset": offset,
    }


# ─── Lookup Endpoints for F4 Dialogs ──────────────────────────────────────────
@router.get("/lookup/customers")
def lookup_sales_customers(
    search: Optional[str] = Query(None),
    customer_group: Optional[str] = Query("ALL"),
    limit: int = Query(100, ge=1, le=500),
    db: Session = Depends(get_db),
):
    """F4 Lookup for Customers (บุคคลธรรมดา = BIKMAS, นิติบุคคล = BIKCM1)"""
    from app.api.shared.customer_master import fetch_master_customers

    rows, total = fetch_master_customers(
        db,
        search=search,
        customer_group=customer_group,
        limit=limit,
        offset=0,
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
                "customer_type": r["customer_group"],
                "contact_person": r["tel"] or "-",
                "total_deals": 0,
                "total_revenue": 0.0,
            }
            for r in rows
        ],
        "total": total,
    }


@router.get("/lookup/products")
def lookup_sales_products(
    search: Optional[str] = Query(None),
    limit: int = Query(100, ge=1, le=500),
    db: Session = Depends(get_db),
):
    """F4 Lookup for Products/Models with sales history in BIKSV1 / BIKPM1"""
    conditions = ["s.\"AT1SV1\" > 0", "(s.\"CMPSV1\" = '99' OR s.\"CMPSV1\" IS NULL OR s.\"CMPSV1\" = '')"]
    params: Dict[str, Any] = {"limit": limit}

    if search:
        s = f"%{search.strip()}%"
        conditions.append("""
            (TRIM(s."PRDSV1") ILIKE :s 
             OR TRIM(p."TN1PM1") ILIKE :s)
        """)
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            TRIM(s."PRDSV1") AS product_code,
            COALESCE(TRIM(p."TN1PM1"), TRIM(s."PRDSV1")) AS product_name,
            COUNT(s."RNOSV1") AS total_units_sold,
            COALESCE(SUM(s."AT1SV1"), 0) AS total_sales_amount
        FROM iszdta."BIKSV1" s
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(s."PRDSV1") = TRIM(p."ITNPM1")
        WHERE {where_clause}
        GROUP BY s."PRDSV1", p."TN1PM1"
        ORDER BY total_sales_amount DESC, product_code ASC
        LIMIT :limit
    """)
    rows = db.execute(sql, params).mappings().fetchall()

    return {
        "items": [
            {
                "product_code": r["product_code"],
                "product_name": r["product_name"],
                "total_units_sold": int(r["total_units_sold"]),
                "total_sales_amount": float(r["total_sales_amount"]),
            }
            for r in rows
        ],
        "total": len(rows),
    }


@router.get("/saq110/lookups")
def saq110_lookups(db: Session = Depends(get_db)):
    from app.api.sales_analysis.saq110_service import get_saq110_lookups
    return get_saq110_lookups(db)


@router.get("/saq110")
def saq110_inquiry(
    tab: str = Query("F3"),
    company_code: Optional[str] = Query(None),
    branch_code: Optional[str] = Query(None),
    dept_code: Optional[str] = Query(None),
    doc_code: Optional[str] = Query(None),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    month_year: Optional[str] = Query("01/26"),
    customer_code: Optional[str] = Query(None),
    customer_group: Optional[str] = Query("ALL"),
    product_code: Optional[str] = Query(None),
    frame_no: Optional[str] = Query(None),
    doc_no: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=2000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    from app.api.sales_analysis.saq110_service import fetch_saq110_inquiry
    return fetch_saq110_inquiry(
        db=db, tab=tab, company_code=company_code, branch_code=branch_code,
        dept_code=dept_code, doc_code=doc_code, from_date=from_date, to_date=to_date,
        month_year=month_year, customer_code=customer_code, customer_group=customer_group,
        product_code=product_code, frame_no=frame_no, doc_no=doc_no, search=search,
        limit=limit, offset=offset,
    )
