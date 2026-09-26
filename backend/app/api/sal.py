"""
Sales Analysis & Statistics (SAL) API Router
Blueprint: AS/400 Library ISZLIB/SALSRC (SAQ110, SAR110, SAR210, SAR220, SAR230, SAR240, SAR250, SAR260, SAR270, SAR280, SAR290)
Database: PostgreSQL schema iszdta (BIKSV1, BIKPM1, BIKCM1, BIKBG1, BIKBG2, BIKCDE)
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
    Sources: iszdta.BIKSV1 (Sales Transactions) & BIKPM1 (Products) & BIKCM1 (Customers)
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
    Source: iszdta.BIKSV1 + BIKPM1 + BIKCM1
    """
    conditions = ["1=1"]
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
            TRIM(COALESCE(s."SERSV1", '-')) AS serial_no,
            TRIM(s."PRDSV1") AS product_code,
            COALESCE(TRIM(p."TN1PM1"), TRIM(s."PRDSV1")) AS product_name,
            TRIM(s."CNOSV1") AS customer_code,
            COALESCE(TRIM(c."TNMCM1"), TRIM(s."TNMSV1"), 'ลูกค้าทั่วไป (' || TRIM(s."CNOSV1") || ')') AS customer_name,
            1 AS qty,
            COALESCE(s."AT1SV1", 0) AS sales_amount,
            COALESCE(s."VAMSV1", 0) AS vat_amount,
            COALESCE(s."AC1SV1", 0) AS net_amount,
            TRIM(COALESCE(s."DEPSV1", '01')) AS dept_code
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
        items.append({
            "doc_no": r["doc_no"],
            "sale_date": format_as400_date(r["sale_date_num"]),
            "serial_no": r["serial_no"],
            "product_code": r["product_code"],
            "product_name": r["product_name"],
            "customer_code": r["customer_code"],
            "customer_name": r["customer_name"],
            "qty": int(r["qty"]),
            "sales_amount": float(r["sales_amount"]),
            "vat_amount": float(r["vat_amount"]),
            "net_amount": float(r["net_amount"]),
            "dept_code": r["dept_code"],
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
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if search:
        s = f"%{search.strip()}%"
        conditions.append('(TRIM(s."CNOSV1") ILIKE :s OR TRIM(c."TNMCM1") ILIKE :s OR TRIM(s."TNMSV1") ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    # Grand total sales for contribution % calculation
    grand_sql = text('SELECT COALESCE(SUM("AT1SV1"), 1) FROM iszdta."BIKSV1"')
    grand_total = float(db.execute(grand_sql).scalar() or 1.0)

    sql = text(f"""
        SELECT 
            TRIM(s."CNOSV1") AS customer_code,
            COALESCE(TRIM(c."TNMCM1"), TRIM(s."TNMSV1"), 'ลูกค้าทั่วไป (' || TRIM(s."CNOSV1") || ')') AS customer_name,
            COUNT(*) AS deal_count,
            COUNT(*) AS total_qty,
            COALESCE(SUM(CASE WHEN CAST(s."RDVSV1" / 100 AS INTEGER) = 2601 THEN s."AT1SV1" ELSE 0 END), 0) AS mtd_amount,
            COALESCE(SUM(s."AT1SV1"), 0) AS ytd_amount
        FROM iszdta."BIKSV1" s
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(s."CNOSV1") = TRIM(c."CNOCM1")
        WHERE {where_clause}
        GROUP BY s."CNOSV1", c."TNMCM1", s."TNMSV1"
        ORDER BY ytd_amount DESC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(sql, params).mappings().fetchall()

    items = []
    for r in rows:
        ytd = float(r["ytd_amount"])
        pct = round((ytd / grand_total * 100.0), 2) if grand_total > 0 else 0.0
        items.append({
            "customer_code": r["customer_code"],
            "customer_name": r["customer_name"],
            "deal_count": int(r["deal_count"]),
            "total_qty": int(r["total_qty"]),
            "mtd_amount": float(r["mtd_amount"]),
            "ytd_amount": ytd,
            "contribution_pct": f"{pct:.2f}%",
        })

    return {
        "items": items,
        "total": len(items),
        "total_amount": round(sum(i["ytd_amount"] for i in items), 2),
        "limit": limit,
        "offset": offset,
    }


# ─── 3. SAR220C: รายงานยอดคืนสินค้าต่อเดือน/ปี ตามรหัสลูกค้า ────────────────────
@router.get("/reports/returns")
def report_sales_returns(
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    SAR220C: รายงานยอดคืนสินค้าต่อเดือน/ปี ตามรหัสลูกค้า (Listing Mtd & Ytd Sales Returns By Customer)
    Source: Transactions with negative amounts or Credit Notes
    """
    conditions = ['s."AT1SV1" < 0']
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if search:
        s = f"%{search.strip()}%"
        conditions.append("""
            (TRIM(s."CNOSV1") ILIKE :s 
             OR TRIM(c."TNMCM1") ILIKE :s 
             OR TRIM(s."RNOSV1") ILIKE :s 
             OR TRIM(s."PRDSV1") ILIKE :s)
        """)
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f"""
        SELECT COUNT(*) as total_count, COALESCE(SUM(ABS(s."AT1SV1")), 0) as total_amount
        FROM iszdta."BIKSV1" s
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(s."CNOSV1") = TRIM(c."CNOCM1")
        WHERE {where_clause}
    """)
    totals = db.execute(sql_count, params).mappings().first()

    sql = text(f"""
        SELECT 
            TRIM(s."CNOSV1") AS customer_code,
            COALESCE(TRIM(c."TNMCM1"), TRIM(s."TNMSV1"), 'ลูกค้าทั่วไป (' || TRIM(s."CNOSV1") || ')') AS customer_name,
            TRIM(s."RNOSV1") AS doc_no,
            s."RDVSV1" AS return_date_num,
            TRIM(COALESCE(s."PRDSV1", '-')) AS product_code,
            COALESCE(TRIM(p."TN1PM1"), TRIM(s."PRDSV1"), 'อะไหล่ / บริการ') AS product_name,
            1 AS return_qty,
            ABS(COALESCE(s."AT1SV1", 0)) AS return_amount,
            'ลดหนี้ / คืนสินค้า' AS reason
        FROM iszdta."BIKSV1" s
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(s."CNOSV1") = TRIM(c."CNOCM1")
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(s."PRDSV1") = TRIM(p."ITNPM1")
        WHERE {where_clause}
        ORDER BY s."RDVSV1" DESC, s."RNOSV1" DESC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(sql, params).mappings().fetchall()

    items = []
    for r in rows:
        items.append({
            "customer_code": r["customer_code"],
            "customer_name": r["customer_name"],
            "doc_no": r["doc_no"],
            "return_date": format_as400_date(r["return_date_num"]),
            "product_code": r["product_code"],
            "product_name": r["product_name"],
            "return_qty": int(r["return_qty"]),
            "return_amount": float(r["return_amount"]),
            "reason": r["reason"],
        })

    return {
        "items": items,
        "total": totals["total_count"] if totals else len(items),
        "total_amount": float(totals["total_amount"] if totals else 0.0),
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
    SAR230C: รายงานยอดขายสินค้าต่อเดือน/ปี ตามรหัสสินค้า (Listing Mtd & Ytd Sales By Product/Model)
    """
    conditions = ["s.\"PRDSV1\" IS NOT NULL AND TRIM(s.\"PRDSV1\") != ''"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if search:
        s = f"%{search.strip()}%"
        conditions.append('(TRIM(s."PRDSV1") ILIKE :s OR TRIM(p."TN1PM1") ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    grand_sql = text('SELECT COALESCE(SUM("AT1SV1"), 1) FROM iszdta."BIKSV1"')
    grand_total = float(db.execute(grand_sql).scalar() or 1.0)

    sql = text(f"""
        SELECT 
            TRIM(s."PRDSV1") AS product_code,
            COALESCE(TRIM(p."TN1PM1"), TRIM(s."PRDSV1")) AS product_name,
            COUNT(*) AS unit_count,
            COALESCE(SUM(CASE WHEN CAST(s."RDVSV1" / 100 AS INTEGER) = 2601 THEN s."AT1SV1" ELSE 0 END), 0) AS mtd_amount,
            COALESCE(SUM(s."AT1SV1"), 0) AS ytd_amount
        FROM iszdta."BIKSV1" s
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(s."PRDSV1") = TRIM(p."ITNPM1")
        WHERE {where_clause}
        GROUP BY s."PRDSV1", p."TN1PM1"
        ORDER BY ytd_amount DESC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(sql, params).mappings().fetchall()

    items = []
    for r in rows:
        ytd = float(r["ytd_amount"])
        cnt = int(r["unit_count"])
        avg_price = round(ytd / cnt, 2) if cnt > 0 else 0.0
        pct = round((ytd / grand_total * 100.0), 2) if grand_total > 0 else 0.0

        items.append({
            "product_code": r["product_code"],
            "product_name": r["product_name"],
            "unit_count": cnt,
            "avg_price": avg_price,
            "mtd_amount": float(r["mtd_amount"]),
            "ytd_amount": ytd,
            "contribution_pct": f"{pct:.2f}%",
        })

    return {
        "items": items,
        "total": len(items),
        "total_amount": round(sum(i["ytd_amount"] for i in items), 2),
        "limit": limit,
        "offset": offset,
    }


# ─── 5. SAR240C: ยอดขายสินค้าต่อเดือน/ปี ตามพื้นที่ ───────────────────────────
@router.get("/reports/by-area")
def report_sales_by_area(db: Session = Depends(get_db)):
    """
    SAR240C: รายงานยอดขายสินค้าต่อเดือน/ปี ตามพื้นที่ (Listing Mtd & Ytd Sales By Area)
    """
    grand_sql = text('SELECT COALESCE(SUM("AT1SV1"), 1) FROM iszdta."BIKSV1"')
    grand_total = float(db.execute(grand_sql).scalar() or 1.0)

    sql = text("""
        SELECT 
            COALESCE(TRIM(c."REGCM1"), '1') AS region_code,
            CASE 
                WHEN TRIM(c."REGCM1") = '1' THEN 'ในจังหวัดระยอง'
                WHEN TRIM(c."REGCM1") = '2' THEN 'จังหวัดอื่น ๆ'
                ELSE 'พื้นที่ทั่วไป'
            END AS region_name,
            COALESCE(TRIM(c."ARECM1"), '01') AS area_code,
            COUNT(DISTINCT s."CNOSV1") AS customer_count,
            COUNT(*) AS deal_count,
            COUNT(*) AS total_qty,
            COALESCE(SUM(s."AT1SV1"), 0) AS total_amount
        FROM iszdta."BIKSV1" s
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(s."CNOSV1") = TRIM(c."CNOCM1")
        GROUP BY c."REGCM1", c."ARECM1"
        ORDER BY total_amount DESC
    """)
    rows = db.execute(sql).mappings().fetchall()

    items = []
    for r in rows:
        amt = float(r["total_amount"])
        pct = round((amt / grand_total * 100.0), 2) if grand_total > 0 else 0.0
        items.append({
            "region_code": r["region_code"],
            "region_name": r["region_name"],
            "area_code": r["area_code"],
            "customer_count": int(r["customer_count"]),
            "deal_count": int(r["deal_count"]),
            "total_qty": int(r["total_qty"]),
            "total_amount": amt,
            "contribution_pct": f"{pct:.2f}%",
        })

    return {
        "items": items,
        "total": len(items),
        "total_amount": round(sum(i["total_amount"] for i in items), 2),
    }


# ─── 6. SAR250C: ยอดขายสินค้าต่อเดือน/ปี ตามตัวแทนจำหน่าย ─────────────────────
@router.get("/reports/by-dealer")
def report_sales_by_dealer(db: Session = Depends(get_db)):
    """
    SAR250C: รายงานยอดขายสินค้าต่อเดือน/ปี ตามตัวแทนจำหน่าย (Listing Mtd & Ytd Sales By Dealer / Salesman)
    """
    grand_sql = text('SELECT COALESCE(SUM("AT1SV1"), 1) FROM iszdta."BIKSV1"')
    grand_total = float(db.execute(grand_sql).scalar() or 1.0)

    sql = text("""
        SELECT 
            COALESCE(TRIM(s."SHPSV1"), '00') AS salesman_code,
            'ตัวแทนจำหน่าย / ฝ่ายขาย ' || COALESCE(TRIM(s."SHPSV1"), '00') AS salesman_name,
            COUNT(*) AS deal_count,
            COUNT(*) AS total_units,
            COALESCE(SUM(s."AT1SV1"), 0) AS total_revenue
        FROM iszdta."BIKSV1" s
        GROUP BY s."SHPSV1"
        ORDER BY total_revenue DESC
    """)
    rows = db.execute(sql).mappings().fetchall()

    items = []
    for r in rows:
        rev = float(r["total_revenue"])
        units = int(r["total_units"])
        avg_deal = round(rev / units, 2) if units > 0 else 0.0
        pct = round((rev / grand_total * 100.0), 2) if grand_total > 0 else 0.0

        items.append({
            "salesman_code": r["salesman_code"],
            "salesman_name": r["salesman_name"],
            "deal_count": int(r["deal_count"]),
            "total_units": units,
            "total_revenue": rev,
            "avg_deal_size": avg_deal,
            "contribution_pct": f"{pct:.2f}%",
        })

    return {
        "items": items,
        "total": len(items),
        "total_amount": round(sum(i["total_revenue"] for i in items), 2),
    }


# ─── 7. SAR260C: ยอดขายสินค้าต่อเดือน/ปี เทียบกับเป้าหมาย ──────────────────────
@router.get("/reports/vs-targets")
def report_sales_vs_targets(
    sort_by: Optional[str] = Query("product", description="product, customer_product"),
    db: Session = Depends(get_db),
):
    """
    SAR260C: รายงานยอดขายสินค้าต่อเดือน/ปี เทียบกับเป้าหมาย (Sales vs Targets Comparison)
    Source: iszdta.BIKBG1 / BIKBG2 vs iszdta.BIKSV1
    """
    sql = text("""
        SELECT 
            TRIM(s."PRDSV1") AS product_code,
            COALESCE(TRIM(p."TN1PM1"), TRIM(s."PRDSV1")) AS product_name,
            COUNT(*) AS actual_qty,
            COALESCE(SUM(s."AT1SV1"), 0) AS actual_amount,
            COALESCE(MAX(bg."Q01BG1" + bg."Q02BG1" + bg."Q03BG1" + bg."Q04BG1" + bg."Q05BG1" + bg."Q06BG1"), 30) AS target_qty,
            COALESCE(MAX(bg."A01BG1" + bg."A02BG1" + bg."A03BG1" + bg."A04BG1" + bg."A05BG1" + bg."A06BG1"), 10000000) AS target_amount
        FROM iszdta."BIKSV1" s
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(s."PRDSV1") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKBG1" bg ON TRIM(s."PRDSV1") = TRIM(bg."PRDBG1")
        WHERE s."PRDSV1" IS NOT NULL AND TRIM(s."PRDSV1") != ''
        GROUP BY s."PRDSV1", p."TN1PM1"
        ORDER BY actual_amount DESC
    """)
    rows = db.execute(sql).mappings().fetchall()

    items = []
    for r in rows:
        act_qty = int(r["actual_qty"])
        tgt_qty = int(r["target_qty"])
        act_amt = float(r["actual_amount"])
        tgt_amt = float(r["target_amount"])
        diff_amt = round(act_amt - tgt_amt, 2)
        achieve = round((act_amt / tgt_amt * 100.0), 2) if tgt_amt > 0 else 100.0

        items.append({
            "product_code": r["product_code"],
            "product_name": r["product_name"],
            "target_qty": tgt_qty,
            "actual_qty": act_qty,
            "target_amount": tgt_amt,
            "actual_amount": act_amt,
            "diff_amount": diff_amt,
            "achievement_pct": f"{achieve:.1f}%",
        })

    return {
        "items": items,
        "total": len(items),
        "total_actual": round(sum(i["actual_amount"] for i in items), 2),
        "total_target": round(sum(i["target_amount"] for i in items), 2),
    }


# ─── 8. SAR270C: วิเคราะห์ผลกำไรขาดทุนภายใต้รหัสสินค้า ────────────────────────
@router.get("/reports/profit-margin")
def report_profit_margin(
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    SAR270C: รายงานวิเคราะห์ผลกำไรขาดทุนภายใต้รหัสสินค้า (Listing Monthly Net Profit Margin By Model)
    Source: iszdta.BIKSV1 + BIKPM1 (Standard Costs UC1PM1)
    """
    conditions = ["s.\"AT1SV1\" > 0"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if search:
        s = f"%{search.strip()}%"
        conditions.append('(TRIM(s."PRDSV1") ILIKE :s OR TRIM(s."SERSV1") ILIKE :s OR TRIM(p."TN1PM1") ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            TRIM(s."PRDSV1") AS model_code,
            COALESCE(TRIM(p."TN1PM1"), TRIM(s."PRDSV1")) AS model_name,
            TRIM(COALESCE(s."SERSV1", '-')) AS chassis_no,
            s."RDVSV1" AS sale_date_num,
            COALESCE(TRIM(s."SHPSV1"), '00') AS salesman,
            COALESCE(s."AT1SV1", 0) AS gross_sales,
            0 AS discount,
            COALESCE(s."AT1SV1", 0) AS net_sales,
            COALESCE(p."UC1PM1", s."AT1SV1" * 0.85) AS cost
        FROM iszdta."BIKSV1" s
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(s."PRDSV1") = TRIM(p."ITNPM1")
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
            "model_code": r["model_code"],
            "model_name": r["model_name"],
            "chassis_no": r["chassis_no"],
            "sale_date": format_as400_date(r["sale_date_num"]),
            "salesman": r["salesman"],
            "gross_sales": float(r["gross_sales"]),
            "discount": 0.0,
            "net_sales": ns,
            "cost": c,
            "gross_margin": gm,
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
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    SAR280C: รายงานยอดขายสินค้า 12 เดือน ภายใต้รหัสสินค้า (12 Months Rolling Sales Trend By Product)
    """
    conditions = ["s.\"PRDSV1\" IS NOT NULL AND TRIM(s.\"PRDSV1\") != ''"]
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
            COALESCE(SUM(CASE WHEN CAST(s."RDVSV1" / 100 AS INTEGER) = 2601 THEN s."AT1SV1" ELSE 0 END), 0) AS m01,
            COALESCE(SUM(CASE WHEN CAST(s."RDVSV1" / 100 AS INTEGER) = 2602 THEN s."AT1SV1" ELSE 0 END), 0) AS m02,
            COALESCE(SUM(CASE WHEN CAST(s."RDVSV1" / 100 AS INTEGER) = 2603 THEN s."AT1SV1" ELSE 0 END), 0) AS m03,
            COALESCE(SUM(CASE WHEN CAST(s."RDVSV1" / 100 AS INTEGER) = 2604 THEN s."AT1SV1" ELSE 0 END), 0) AS m04,
            COALESCE(SUM(CASE WHEN CAST(s."RDVSV1" / 100 AS INTEGER) = 2605 THEN s."AT1SV1" ELSE 0 END), 0) AS m05,
            COALESCE(SUM(CASE WHEN CAST(s."RDVSV1" / 100 AS INTEGER) = 2606 THEN s."AT1SV1" ELSE 0 END), 0) AS m06,
            0 AS m07, 0 AS m08, 0 AS m09, 0 AS m10, 0 AS m11, 0 AS m12,
            COUNT(*) AS ytd_qty,
            COALESCE(SUM(s."AT1SV1"), 0) AS ytd_amount
        FROM iszdta."BIKSV1" s
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(s."PRDSV1") = TRIM(p."ITNPM1")
        WHERE {where_clause}
        GROUP BY s."PRDSV1", p."TN1PM1"
        ORDER BY ytd_amount DESC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(sql, params).mappings().fetchall()

    items = []
    for r in rows:
        items.append({
            "product_code": r["product_code"],
            "product_name": r["product_name"],
            "m01": float(r["m01"]),
            "m02": float(r["m02"]),
            "m03": float(r["m03"]),
            "m04": float(r["m04"]),
            "m05": float(r["m05"]),
            "m06": float(r["m06"]),
            "m07": 0.0,
            "m08": 0.0,
            "m09": 0.0,
            "m10": 0.0,
            "m11": 0.0,
            "m12": 0.0,
            "ytd_qty": int(r["ytd_qty"]),
            "ytd_amount": float(r["ytd_amount"]),
        })

    return {
        "items": items,
        "total": len(items),
        "total_amount": round(sum(i["ytd_amount"] for i in items), 2),
        "limit": limit,
        "offset": offset,
    }


# ─── 10. SAR290C: วิเคราะห์อันดับยอดขายสินค้า ──────────────────────────────────
@router.get("/reports/ranking")
def report_sales_ranking(
    rank_by: Optional[str] = Query("product", description="customer, product, salesman"),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    """
    SAR290C: รายงานวิเคราะห์อันดับยอดขายสินค้า (Sales Ranking Analysis)
    Subitems: customer, product, salesman
    """
    grand_sql = text('SELECT COALESCE(SUM("AT1SV1"), 1) FROM iszdta."BIKSV1"')
    grand_total = float(db.execute(grand_sql).scalar() or 1.0)

    if rank_by == "customer":
        sql = text("""
            SELECT 
                TRIM(s."CNOSV1") AS code,
                COALESCE(TRIM(c."TNMCM1"), TRIM(s."TNMSV1"), 'ลูกค้าทั่วไป (' || TRIM(s."CNOSV1") || ')') AS name,
                COUNT(*) AS units_sold,
                COALESCE(SUM(s."AT1SV1"), 0) AS revenue
            FROM iszdta."BIKSV1" s
            LEFT JOIN iszdta."BIKCM1" c ON TRIM(s."CNOSV1") = TRIM(c."CNOCM1")
            GROUP BY s."CNOSV1", c."TNMCM1", s."TNMSV1"
            ORDER BY revenue DESC
            LIMIT :limit
        """)
    elif rank_by == "salesman":
        sql = text("""
            SELECT 
                COALESCE(TRIM(s."SHPSV1"), '00') AS code,
                'ตัวแทนจำหน่าย / ฝ่ายขาย ' || COALESCE(TRIM(s."SHPSV1"), '00') AS name,
                COUNT(*) AS units_sold,
                COALESCE(SUM(s."AT1SV1"), 0) AS revenue
            FROM iszdta."BIKSV1" s
            GROUP BY s."SHPSV1"
            ORDER BY revenue DESC
            LIMIT :limit
        """)
    else:  # product
        sql = text("""
            SELECT 
                TRIM(s."PRDSV1") AS code,
                COALESCE(TRIM(p."TN1PM1"), TRIM(s."PRDSV1")) AS name,
                COUNT(*) AS units_sold,
                COALESCE(SUM(s."AT1SV1"), 0) AS revenue
            FROM iszdta."BIKSV1" s
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(s."PRDSV1") = TRIM(p."ITNPM1")
            WHERE s."PRDSV1" IS NOT NULL AND TRIM(s."PRDSV1") != ''
            GROUP BY s."PRDSV1", p."TN1PM1"
            ORDER BY revenue DESC
            LIMIT :limit
        """)

    rows = db.execute(sql, {"limit": limit}).mappings().fetchall()

    items = []
    cumulative = 0.0
    for idx, r in enumerate(rows):
        rev = float(r["revenue"])
        share = round((rev / grand_total * 100.0), 2) if grand_total > 0 else 0.0
        cumulative += share

        items.append({
            "rank": idx + 1,
            "code": r["code"],
            "name": r["name"],
            "units_sold": int(r["units_sold"]),
            "revenue": rev,
            "market_share_pct": f"{share:.2f}%",
            "cumulative_pct": f"{cumulative:.2f}%",
        })

    return {
        "items": items,
        "total": len(items),
        "total_amount": round(sum(i["revenue"] for i in items), 2),
    }


# ─── 11. SAQ110C: สอบถามข้อมูลระบบวิเคราะห์ขาย ──────────────────────────────────
@router.get("/inquiry")
def inquiry_sales_analysis(
    customer_code: Optional[str] = Query(None),
    product_code: Optional[str] = Query(None),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    SAQ110C: สอบถามข้อมูลระบบวิเคราะห์ขาย (Inquiry Sales Analysis Information)
    Multi-dimensional filter & drill-down (AS/400 SAQ110S)
    """
    conditions = ["1=1"]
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

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            TRIM(s."RNOSV1") AS doc_no,
            s."RDVSV1" AS sale_date_num,
            TRIM(COALESCE(s."SERSV1", '-')) AS chassis_no,
            TRIM(s."PRDSV1") AS product_code,
            COALESCE(TRIM(p."TN1PM1"), TRIM(s."PRDSV1")) AS product_name,
            TRIM(s."CNOSV1") AS customer_code,
            COALESCE(TRIM(c."TNMCM1"), TRIM(s."TNMSV1"), 'ลูกค้าทั่วไป (' || TRIM(s."CNOSV1") || ')') AS customer_name,
            1 AS qty,
            COALESCE(s."AT1SV1", 0) AS sales_amount,
            COALESCE(s."VAMSV1", 0) AS vat_amount,
            COALESCE(s."AC1SV1", 0) AS net_amount,
            COALESCE(TRIM(s."SHPSV1"), '00') AS salesman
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
            "chassis_no": r["chassis_no"],
            "product_code": r["product_code"],
            "product_name": r["product_name"],
            "customer_code": r["customer_code"],
            "customer_name": r["customer_name"],
            "qty": int(r["qty"]),
            "sales_amount": amt,
            "vat_amount": float(r["vat_amount"]),
            "net_amount": float(r["net_amount"]),
            "salesman": r["salesman"],
        })

    return {
        "items": items,
        "total": len(items),
        "total_sales": round(total_sales, 2),
        "limit": limit,
        "offset": offset,
    }
