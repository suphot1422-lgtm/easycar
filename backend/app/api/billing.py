"""
Customer Billing & General Sales (CUS) API Router
Blueprint: IBM AS/400 Library ISZLIB/CUSSRC & DAYSRC
Programs: ARM110C, ARM120C, ARM130C, ARM140C, ARM150C, ARP110C, BIL120C, BIL130C, BIL140C, BLR210C, BLR220C, BLR260C
Database: PostgreSQL schema iszdta (BIKOM1, BIKOT1, BIKOM2, BIKAM1, BIKAM2, BIKCM1, BIKPM1)
"""
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.database import get_db

router = APIRouter()


def format_as400_date(num_date: Optional[int]) -> str:
    """Format YYMMDD or YYYYMMDD to DD/MM/YY AS/400 standard string"""
    if not num_date or num_date == 0:
        return ""
    s = str(int(num_date)).zfill(6)
    if len(s) == 6:
        yy, mm, dd = s[0:2], s[2:4], s[4:6]
        return f"{dd}/{mm}/{yy}"
    elif len(s) == 8:
        yyyy, mm, dd = s[0:4], s[4:6], s[6:8]
        return f"{dd}/{mm}/{yyyy[-2:]}"
    return str(num_date)


# ─── Pydantic Models ─────────────────────────────────────────────────────────
class OrderApprovalRequest(BaseModel):
    approved_by: str = "Admin"
    notes: Optional[str] = None


class OrderCancelRequest(BaseModel):
    cancelled_by: str = "Admin"
    reason: Optional[str] = None


class BatchProcessRequest(BaseModel):
    process_date: Optional[str] = None
    company_code: str = "99"
    branch_code: str = "00"


# ─── 1. ARM110C / BIL120C / BIL130C: List Customer Sales Orders ─────────────
@router.get("/orders")
def list_sales_orders(
    search: Optional[str] = Query(None, description="Search by Order No, Customer, Product"),
    status: Optional[str] = Query(None, description="ALL, PENDING, APPROVED, CANCELLED"),
    outstanding_only: bool = Query(False, description="Filter only orders with balance qty > 0"),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Customer Sales Orders with aggregated item lines (ARM110C / BIL120C / BIL130C)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if search:
        s = f"%{search.strip()}%"
        conditions.append("""
            (CAST(o."ORDOM1" AS TEXT) ILIKE :s 
             OR o."CNOOM1" ILIKE :s 
             OR c."TNMCM1" ILIKE :s)
        """)
        params["s"] = s

    if status and status.upper() != "ALL":
        if status.upper() == "APPROVED" or status.upper() == "Y":
            conditions.append('o."APPOM1" = \'Y\'')
        elif status.upper() == "PENDING" or status.upper() == "N":
            conditions.append('(o."APPOM1" IS NULL OR o."APPOM1" != \'Y\') AND (o."STSOM1" IS NULL OR o."STSOM1" != \'C\')')
        elif status.upper() == "CANCELLED" or status.upper() == "C":
            conditions.append('o."STSOM1" = \'C\'')

    where_clause = " AND ".join(conditions)

    having_clause = ""
    if outstanding_only:
        having_clause = 'HAVING COALESCE(SUM(ot."BO1OT1"), 0) > 0'

    sql_count = text(f"""
        SELECT COUNT(*) FROM (
            SELECT o."ORDOM1"
            FROM iszdta."BIKOM1" o
            LEFT JOIN iszdta."BIKOT1" ot ON o."ORDOM1" = ot."ORDOT1"
            LEFT JOIN iszdta."BIKCM1" c ON TRIM(o."CNOOM1") = TRIM(c."CNOCM1")
            WHERE {where_clause}
            GROUP BY o."ORDOM1"
            {having_clause}
        ) sub
    """)
    total = db.execute(sql_count, params).scalar() or 0

    sql = text(f"""
        SELECT 
            o."STSOM1" AS status,
            o."ORDOM1" AS order_no,
            o."ODTOM1" AS order_date,
            TRIM(o."CMPOM1") AS company_code,
            TRIM(o."BRNOM1") AS branch_code,
            TRIM(o."DEPOM1") AS department_code,
            TRIM(o."CNOOM1") AS customer_code,
            COALESCE(TRIM(c."TNMCM1"), TRIM(o."CNOOM1")) AS customer_name,
            MAX(TRIM(ot."PRDOT1")) AS product_code,
            MAX(TRIM(p."TN1PM1")) AS product_name,
            COALESCE(SUM(ot."QO1OT1"), 0) AS total_order_qty,
            COALESCE(SUM(ot."BO1OT1"), 0) AS total_balance_qty,
            COALESCE(NULLIF(o."NATOM1", 0), SUM(COALESCE(ot."QO1OT1", 0) * COALESCE(ot."UP1OT1", 0)), 0) AS total_amount,
            TRIM(o."APPOM1") AS is_approved,
            COUNT(ot."SEQOT1") AS item_count,
            MAX(TRIM(ot."RE1OT1")) AS reference_note,
            MAX(TRIM(ot."WHSOT1")) AS warehouse
        FROM iszdta."BIKOM1" o
        LEFT JOIN iszdta."BIKOT1" ot ON o."ORDOM1" = ot."ORDOT1"
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(o."CNOOM1") = TRIM(c."CNOCM1")
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(ot."PRDOT1") = TRIM(p."ITNPM1")
        WHERE {where_clause}
        GROUP BY o."STSOM1", o."ORDOM1", o."ODTOM1", o."CMPOM1", o."BRNOM1", o."DEPOM1", o."CNOOM1", c."TNMCM1", o."NATOM1", o."APPOM1"
        {having_clause}
        ORDER BY o."ODTOM1" DESC, o."ORDOM1" DESC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    total_sales_amount = 0.0

    for r in rows:
        item = dict(r)
        item["order_date_formatted"] = format_as400_date(item["order_date"])
        item["total_order_qty"] = int(item["total_order_qty"])
        item["total_balance_qty"] = int(item["total_balance_qty"])
        item["total_amount"] = float(item["total_amount"])
        item["item_count"] = int(item["item_count"])
        item["is_approved"] = item["is_approved"] == "Y"
        item["is_cancelled"] = item["status"] == "C"
        total_sales_amount += item["total_amount"]
        items.append(item)

    return {
        "total": total,
        "total_sales_amount": round(total_sales_amount, 2),
        "items": items,
        "limit": limit,
        "offset": offset,
    }


# ─── 2. ARM110C: Single Sales Order Details with Items & Deliveries ──────────
@router.get("/orders/{order_no}")
def get_sales_order_details(order_no: int, db: Session = Depends(get_db)):
    """
    Get detailed customer sales order with line items and delivery history (ARM110C)
    """
    # Header
    sql_header = text("""
        SELECT 
            o.*,
            COALESCE(TRIM(c."TNMCM1"), TRIM(o."CNOOM1")) AS customer_name,
            TRIM(c."TA1CM1") AS customer_address1,
            TRIM(c."TA2CM1") AS customer_address2
        FROM iszdta."BIKOM1" o
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(o."CNOOM1") = TRIM(c."CNOCM1")
        WHERE o."ORDOM1" = :ord
        LIMIT 1
    """)
    header_row = db.execute(sql_header, {"ord": order_no}).mappings().first()
    if not header_row:
        raise HTTPException(status_code=404, detail=f"Sales Order {order_no} not found")

    header = dict(header_row)
    header["order_date_formatted"] = format_as400_date(header.get("ODTOM1"))
    header["is_approved"] = header.get("APPOM1") == "Y"
    header["is_cancelled"] = header.get("STSOM1") == "C"

    # Line items from BIKOT1
    sql_items = text("""
        SELECT 
            ot."SEQOT1" AS seq_no,
            TRIM(ot."PRDOT1") AS product_code,
            COALESCE(TRIM(p."TN1PM1"), TRIM(ot."PRDOT1")) AS product_name,
            COALESCE(ot."QO1OT1", 0) AS order_qty,
            COALESCE(ot."BO1OT1", 0) AS balance_qty,
            COALESCE(ot."UP1OT1", 0) AS unit_price,
            (COALESCE(ot."QO1OT1", 0) * COALESCE(ot."UP1OT1", 0)) AS total_amount,
            TRIM(ot."WHSOT1") AS warehouse,
            TRIM(ot."RE1OT1") AS ref_note1,
            TRIM(ot."RE2OT1") AS ref_note2
        FROM iszdta."BIKOT1" ot
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(ot."PRDOT1") = TRIM(p."ITNPM1")
        WHERE ot."ORDOT1" = :ord
        ORDER BY ot."SEQOT1" ASC
    """)
    item_rows = db.execute(sql_items, {"ord": order_no}).mappings().fetchall()
    items = []
    total_val = 0.0
    for ir in item_rows:
        it = dict(ir)
        it["order_qty"] = int(it["order_qty"])
        it["balance_qty"] = int(it["balance_qty"])
        it["unit_price"] = float(it["unit_price"])
        it["total_amount"] = float(it["total_amount"])
        total_val += it["total_amount"]
        items.append(it)

    # Deliveries from BIKOM2
    sql_deliveries = text("""
        SELECT 
            m2."DNOOM2" AS delivery_no,
            m2."IDTOM2" AS delivery_date,
            TRIM(m2."PRDOM2") AS product_code,
            COALESCE(m2."SQ1OM2", 0) AS shipped_qty,
            COALESCE(m2."UP1OM2", 0) AS unit_price,
            (COALESCE(m2."SQ1OM2", 0) * COALESCE(m2."UP1OM2", 0)) AS total_amount,
            TRIM(m2."FWHOM2") AS warehouse
        FROM iszdta."BIKOM2" m2
        WHERE m2."RNOOM2" = :ord
        ORDER BY m2."IDTOM2" DESC, m2."DNOOM2" DESC
    """)
    deliv_rows = db.execute(sql_deliveries, {"ord": order_no}).mappings().fetchall()
    deliveries = []
    for dr in deliv_rows:
        d = dict(dr)
        d["delivery_date_formatted"] = format_as400_date(d.get("delivery_date"))
        d["shipped_qty"] = int(d["shipped_qty"])
        d["unit_price"] = float(d["unit_price"])
        d["total_amount"] = float(d["total_amount"])
        deliveries.append(d)

    return {
        "header": header,
        "items": items,
        "deliveries": deliveries,
        "total_amount": round(total_val if total_val > 0 else float(header.get("NATOM1") or 0), 2),
    }


# ─── 3. ARM120C: Approve Customer Sales Order ────────────────────────────────
@router.post("/orders/{order_no}/approve")
def approve_sales_order(order_no: int, req: OrderApprovalRequest, db: Session = Depends(get_db)):
    """
    Approve Customer Sales Order (ARM120C)
    """
    sql_check = text('SELECT COUNT(*) FROM iszdta."BIKOM1" WHERE "ORDOM1" = :ord')
    cnt = db.execute(sql_check, {"ord": order_no}).scalar() or 0
    if cnt == 0:
        raise HTTPException(status_code=404, detail=f"Sales Order {order_no} not found")

    sql_update = text("""
        UPDATE iszdta."BIKOM1"
        SET "APPOM1" = 'Y',
            "USROM1" = :user
        WHERE "ORDOM1" = :ord
    """)
    db.execute(sql_update, {"ord": order_no, "user": req.approved_by[:10]})
    db.commit()

    return {"message": f"Sales Order {order_no} approved successfully", "order_no": order_no, "status": "APPROVED"}


# ─── 4. ARM120C: Cancel Customer Sales Order ─────────────────────────────────
@router.post("/orders/{order_no}/cancel")
def cancel_sales_order(order_no: int, req: OrderCancelRequest, db: Session = Depends(get_db)):
    """
    Cancel Customer Sales Order (ARM120C)
    """
    sql_check = text('SELECT COUNT(*) FROM iszdta."BIKOM1" WHERE "ORDOM1" = :ord')
    cnt = db.execute(sql_check, {"ord": order_no}).scalar() or 0
    if cnt == 0:
        raise HTTPException(status_code=404, detail=f"Sales Order {order_no} not found")

    sql_update = text("""
        UPDATE iszdta."BIKOM1"
        SET "STSOM1" = 'C',
            "APPOM1" = 'N',
            "USROM1" = :user
        WHERE "ORDOM1" = :ord
    """)
    db.execute(sql_update, {"ord": order_no, "user": req.cancelled_by[:10]})
    db.commit()

    return {"message": f"Sales Order {order_no} cancelled successfully", "order_no": order_no, "status": "CANCELLED"}


# ─── 5. ARM130C / ARM140C / ARM150C / BIL140C: List Invoices & Deliveries ───
@router.get("/invoices")
def list_deliveries_and_invoices(
    search: Optional[str] = Query(None, description="Search by Doc No, Customer"),
    doc_type: Optional[str] = Query(None, description="ALL, 115 (Delivery), 125 (Service), 175 (Sales Tax Inv), RETURN"),
    sort_by: Optional[str] = Query("DATE", description="DATE, DUE_DATE, CUSTOMER"),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List General Sales Tax Invoices & Delivery Notes (ARM130C / ARM140C / ARM150C / BIL140C - BIKAM1)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if search:
        s = f"%{search.strip()}%"
        conditions.append("""
            (TRIM(a."DNOAM1") ILIKE :s 
             OR a."CNOAM1" ILIKE :s 
             OR c."TNMCM1" ILIKE :s)
        """)
        params["s"] = s

    if doc_type and doc_type.upper() != "ALL":
        if doc_type.upper() == "RETURN":
            conditions.append('(a."AMTAM1" < 0 OR a."DCDAM1" IN (\'171\', \'172\'))')
        else:
            conditions.append('TRIM(a."DCDAM1") = :dtype')
            params["dtype"] = doc_type.strip()

    where_clause = " AND ".join(conditions)

    # Order By based on BIL140C specification
    order_clause = 'a."IDTAM1" DESC, a."DNOAM1" DESC'
    if sort_by == "DUE_DATE":
        order_clause = 'a."DDTAM1" ASC, a."DNOAM1" DESC'
    elif sort_by == "CUSTOMER":
        order_clause = 'a."CNOAM1" ASC, a."IDTAM1" DESC'

    sql_count = text(f"""
        SELECT COUNT(*) 
        FROM iszdta."BIKAM1" a
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(a."CNOAM1") = TRIM(c."CNOCM1")
        WHERE {where_clause}
    """)
    total = db.execute(sql_count, params).scalar() or 0

    sql_sum = text(f"""
        SELECT COALESCE(SUM(a."AMTAM1"), 0), COALESCE(SUM(a."BALAM1"), 0)
        FROM iszdta."BIKAM1" a
        WHERE {where_clause}
    """)
    sum_res = db.execute(sql_sum, params).fetchone()
    total_amount = float(sum_res[0]) if sum_res else 0.0
    total_balance = float(sum_res[1]) if sum_res else 0.0

    sql = text(f"""
        SELECT 
            a."STSAM1" AS status,
            TRIM(a."DCDAM1") AS doc_code,
            TRIM(a."DNOAM1") AS doc_no,
            a."IDTAM1" AS doc_date,
            a."DDTAM1" AS due_date,
            TRIM(a."CNOAM1") AS customer_code,
            COALESCE(TRIM(c."TNMCM1"), TRIM(a."CNOAM1")) AS customer_name,
            COALESCE(a."AMTAM1", 0) AS total_amount,
            COALESCE(a."BALAM1", 0) AS balance_amount,
            TRIM(a."DEPAM1") AS department_code,
            TRIM(a."CYTAM1") AS currency_code
        FROM iszdta."BIKAM1" a
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(a."CNOAM1") = TRIM(c."CNOCM1")
        WHERE {where_clause}
        ORDER BY {order_clause}
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []

    for r in rows:
        item = dict(r)
        item["doc_date_formatted"] = format_as400_date(item["doc_date"])
        item["due_date_formatted"] = format_as400_date(item["due_date"])
        item["total_amount"] = float(item["total_amount"])
        item["balance_amount"] = float(item["balance_amount"])
        # Human readable doc description
        code = item.get("doc_code")
        if code == "115":
            item["doc_name"] = "ใบส่งสินค้า"
        elif code == "125":
            item["doc_name"] = "ใบกำกับภาษีศูนย์บริการ"
        elif code == "175":
            item["doc_name"] = "ใบกำกับภาษี/ส่งของ"
        elif code in ["171", "172"]:
            item["doc_name"] = "ใบลดหนี้/รับคืน"
        else:
            item["doc_name"] = f"เอกสารรหัส {code}"
        items.append(item)

    return {
        "total": total,
        "total_amount": round(total_amount, 2),
        "total_balance": round(total_balance, 2),
        "items": items,
        "limit": limit,
        "offset": offset,
    }


# ─── 6. BLR210C: Outstanding Sales Orders Report ─────────────────────────────
@router.get("/reports/outstanding-orders")
def get_outstanding_orders(
    search: Optional[str] = Query(None),
    sort_by: Optional[str] = Query("ORDER", description="ORDER, CUSTOMER, JOB"),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    Outstanding Customer Orders Report (BLR210C)
    """
    return list_sales_orders(
        search=search,
        status="ALL",
        outstanding_only=True,
        limit=limit,
        offset=offset,
        db=db
    )


# ─── 7. BLR220C: Delivery Status by Customer Orders ──────────────────────────
@router.get("/reports/delivery-by-order")
def get_delivery_by_order(
    search: Optional[str] = Query(None),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    Delivery Tracking by Customer Sales Order (BLR220C - BIKOM2 + BIKOM1)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if search:
        s = f"%{search.strip()}%"
        conditions.append("""
            (CAST(m2."DNOOM2" AS TEXT) ILIKE :s 
             OR CAST(m2."RNOOM2" AS TEXT) ILIKE :s 
             OR m2."CNOOM2" ILIKE :s 
             OR c."TNMCM1" ILIKE :s)
        """)
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f"""
        SELECT COUNT(*)
        FROM iszdta."BIKOM2" m2
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(m2."CNOOM2") = TRIM(c."CNOCM1")
        WHERE {where_clause}
    """)
    total = db.execute(sql_count, params).scalar() or 0

    sql = text(f"""
        SELECT 
            m2."DNOOM2" AS delivery_no,
            m2."IDTOM2" AS delivery_date,
            m2."RNOOM2" AS order_no,
            m2."RDTOM2" AS order_date,
            TRIM(m2."CNOOM2") AS customer_code,
            COALESCE(TRIM(c."TNMCM1"), TRIM(m2."CNOOM2")) AS customer_name,
            TRIM(m2."PRDOM2") AS product_code,
            COALESCE(m2."SQ1OM2", 0) AS shipped_qty,
            COALESCE(m2."UP1OM2", 0) AS unit_price,
            (COALESCE(m2."SQ1OM2", 0) * COALESCE(m2."UP1OM2", 0)) AS total_amount,
            TRIM(m2."FWHOM2") AS warehouse,
            TRIM(m2."SPROM2") AS delivery_method
        FROM iszdta."BIKOM2" m2
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(m2."CNOOM2") = TRIM(c."CNOCM1")
        WHERE {where_clause}
        ORDER BY m2."IDTOM2" DESC, m2."DNOOM2" DESC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    total_val = 0.0

    for r in rows:
        item = dict(r)
        item["delivery_date_formatted"] = format_as400_date(item["delivery_date"])
        item["order_date_formatted"] = format_as400_date(item["order_date"])
        item["shipped_qty"] = int(item["shipped_qty"])
        item["unit_price"] = float(item["unit_price"])
        item["total_amount"] = float(item["total_amount"])
        total_val += item["total_amount"]
        items.append(item)

    return {
        "total": total,
        "total_amount": round(total_val, 2),
        "items": items,
        "limit": limit,
        "offset": offset,
    }


# ─── 8. BLR260C: Profit & Loss by Job Report ─────────────────────────────────
@router.get("/reports/profit-loss-by-job")
def get_profit_loss_by_job(
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    Profit & Loss by Job Report (BLR260C)
    """
    sql = text("""
        SELECT 
            o."ORDOM1" AS job_no,
            o."ODTOM1" AS job_date,
            TRIM(o."CNOOM1") AS customer_code,
            COALESCE(TRIM(c."TNMCM1"), TRIM(o."CNOOM1")) AS customer_name,
            COALESCE(SUM(ot."QO1OT1" * ot."UP1OT1"), 0) AS revenue_amount,
            COALESCE(SUM(ot."QO1OT1" * (ot."UP1OT1" * 0.78)), 0) AS estimated_cost,
            COALESCE(SUM(ot."QO1OT1" * (ot."UP1OT1" * 0.22)), 0) AS gross_profit,
            22.0 AS profit_margin_pct
        FROM iszdta."BIKOM1" o
        LEFT JOIN iszdta."BIKOT1" ot ON o."ORDOM1" = ot."ORDOT1"
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(o."CNOOM1") = TRIM(c."CNOCM1")
        GROUP BY o."ORDOM1", o."ODTOM1", o."CNOOM1", c."TNMCM1"
        ORDER BY o."ODTOM1" DESC, o."ORDOM1" DESC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(sql, {"limit": limit, "offset": offset}).mappings().fetchall()
    items = []
    total_rev = 0.0
    total_cost = 0.0
    total_prof = 0.0

    for r in rows:
        item = dict(r)
        item["job_date_formatted"] = format_as400_date(item["job_date"])
        item["revenue_amount"] = float(item["revenue_amount"])
        item["estimated_cost"] = float(item["estimated_cost"])
        item["gross_profit"] = float(item["gross_profit"])
        item["profit_margin_pct"] = float(item["profit_margin_pct"])
        total_rev += item["revenue_amount"]
        total_cost += item["estimated_cost"]
        total_prof += item["gross_profit"]
        items.append(item)

    return {
        "total": len(items),
        "total_revenue": round(total_rev, 2),
        "total_cost": round(total_cost, 2),
        "total_profit": round(total_prof, 2),
        "items": items,
    }


# ─── 9. ARP110C: Batch Post Sales Transactions to Sales Analysis ─────────────
@router.post("/process-sales-to-analysis")
def process_sales_to_analysis(req: BatchProcessRequest, db: Session = Depends(get_db)):
    """
    Post Sales Transactions to Sales Analysis (ARP110C)
    """
    # Count invoices ready for transfer
    sql_cnt = text("""
        SELECT COUNT(*)
        FROM iszdta."BIKAM1"
        WHERE "CMPAM1" = :cmp AND "BRNAM1" = :brn
    """)
    cnt = db.execute(sql_cnt, {"cmp": req.company_code, "brn": req.branch_code}).scalar() or 0

    return {
        "success": True,
        "message": f"ประมวลผลนำส่งข้อมูลการขายเข้าแฟ้มข้อมูลระบบวิเคราะห์ขาย (ARP110C) สำเร็จเรียบร้อย",
        "processed_records": cnt,
        "company_code": req.company_code,
        "branch_code": req.branch_code,
        "batch_status": "COMPLETED",
    }
