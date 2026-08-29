"""
Customer Billing & Sales Orders (CUS) API Router
Blueprint: AS/400 Library ISZLIB/CUSSRC (ARM110, ARM120, ARM130, ARM140, ARM150, BLR210)
Database: PostgreSQL schema iszdta (BIKOM1, BIKCM1, BIKST3, BIKST4, BIKAM1, BIKPM1)
"""
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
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


# ─── Pydantic Models ─────────────────────────────────────────────────────────
class OrderApprovalRequest(BaseModel):
    approved_by: str
    notes: Optional[str] = None


# ─── 1. ARM110: List Customer Sales Orders (BIKOM1 + BIKCM1) ─────────────────
@router.get("/orders")
def list_sales_orders(
    search: Optional[str] = Query(None, description="Search by Order No, Customer, Product"),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Customer Sales Orders (ARM110)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if search:
        s = f"%{search.strip()}%"
        conditions.append("""
            (CAST(o."ORDOM1" AS TEXT) ILIKE :s 
             OR o."CNOOM1" ILIKE :s 
             OR o."PRDOM1" ILIKE :s 
             OR c."TNMCM1" ILIKE :s)
        """)
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f"""
        SELECT COUNT(*) 
        FROM iszdta."BIKOM1" o
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(o."CNOOM1") = TRIM(c."CNOCM1")
        WHERE {where_clause}
    """)
    total = db.execute(sql_count, params).scalar() or 0

    sql = text(f"""
        SELECT 
            o."STSOM1" AS status,
            o."ORDOM1" AS order_no,
            o."SEQOM1" AS line_seq,
            o."ODTOM1" AS order_date,
            TRIM(o."CMPOM1") AS company_code,
            TRIM(o."BRNOM1") AS branch_code,
            TRIM(o."DEPOM1") AS department_code,
            TRIM(o."CNOOM1") AS customer_code,
            TRIM(c."TNMCM1") AS customer_name,
            TRIM(o."PRDOM1") AS product_code,
            TRIM(p."TN1PM1") AS product_name,
            COALESCE(o."QO1OM1", 0) AS order_qty1,
            COALESCE(o."QO2OM1", 0) AS order_qty2,
            COALESCE(o."QP1OM1", 0) AS shipped_qty1,
            COALESCE(o."QP2OM1", 0) AS shipped_qty2,
            COALESCE(o."UP1OM1", 0) AS unit_price,
            COALESCE(o."NATOM1", (COALESCE(o."QO1OM1", 0) * COALESCE(o."UP1OM1", 0))) AS total_amount,
            TRIM(o."APPOM1") AS is_approved
        FROM iszdta."BIKOM1" o
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(o."CNOOM1") = TRIM(c."CNOCM1")
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(o."PRDOM1") = TRIM(p."ITNPM1")
        WHERE {where_clause}
        ORDER BY o."ODTOM1" DESC, o."ORDOM1" DESC, o."SEQOM1" ASC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    total_sales_amount = 0.0

    for r in rows:
        item = dict(r)
        item["order_date_formatted"] = format_as400_date(item["order_date"])
        item["order_qty1"] = int(item["order_qty1"])
        item["order_qty2"] = int(item["order_qty2"])
        item["shipped_qty1"] = int(item["shipped_qty1"])
        item["shipped_qty2"] = int(item["shipped_qty2"])
        item["unit_price"] = float(item["unit_price"])
        item["total_amount"] = float(item["total_amount"])
        item["balance_qty1"] = item["order_qty1"] - item["shipped_qty1"]
        item["is_approved"] = item["is_approved"] == "Y"
        total_sales_amount += item["total_amount"]
        items.append(item)

    return {
        "total": total,
        "total_sales_amount": round(total_sales_amount, 2),
        "items": items,
        "limit": limit,
        "offset": offset,
    }


# ─── 2. ARM110: Single Sales Order Details ───────────────────────────────────
@router.get("/orders/{order_no}")
def get_sales_order_details(order_no: int, db: Session = Depends(get_db)):
    """
    Get detailed customer sales order with line items (ARM110)
    """
    sql = text("""
        SELECT 
            o.*,
            TRIM(c."TNMCM1") AS customer_name,
            TRIM(c."TA1CM1") AS customer_address1,
            TRIM(c."TA2CM1") AS customer_address2,
            TRIM(p."TN1PM1") AS product_name
        FROM iszdta."BIKOM1" o
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(o."CNOOM1") = TRIM(c."CNOCM1")
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(o."PRDOM1") = TRIM(p."ITNPM1")
        WHERE o."ORDOM1" = :ord
        ORDER BY o."SEQOM1" ASC
    """)
    rows = db.execute(sql, {"ord": order_no}).mappings().fetchall()
    if not rows:
        raise HTTPException(status_code=404, detail=f"Sales Order {order_no} not found")

    first = dict(rows[0])
    items = []
    total_val = 0.0

    for r in rows:
        it = dict(r)
        it["order_date_formatted"] = format_as400_date(it.get("ODTOM1"))
        it["unit_price"] = float(it.get("UP1OM1") or 0)
        it["order_qty1"] = int(it.get("QO1OM1") or 0)
        it["total_amount"] = float(it.get("NATOM1") or (it["unit_price"] * it["order_qty1"]))
        total_val += it["total_amount"]
        items.append(it)

    return {
        "order_no": order_no,
        "order_date_formatted": format_as400_date(first.get("ODTOM1")),
        "customer_code": first.get("CNOOM1", "").strip(),
        "customer_name": first.get("customer_name", ""),
        "total_amount": round(total_val, 2),
        "items": items,
    }


# ─── 3. ARM120: Approve Customer Sales Order ─────────────────────────────────
@router.post("/orders/{order_no}/approve")
def approve_sales_order(order_no: int, req: OrderApprovalRequest, db: Session = Depends(get_db)):
    """
    Approve Customer Sales Order (ARM120)
    """
    sql_check = text('SELECT COUNT(*) FROM iszdta."BIKOM1" WHERE "ORDOM1" = :ord')
    cnt = db.execute(sql_check, {"ord": order_no}).scalar() or 0
    if cnt == 0:
        raise HTTPException(status_code=404, detail=f"Sales Order {order_no} not found")

    sql_update = text('UPDATE iszdta."BIKOM1" SET "APPOM1" = \'Y\' WHERE "ORDOM1" = :ord')
    db.execute(sql_update, {"ord": order_no})
    db.commit()

    return {"message": f"Successfully approved Sales Order {order_no}", "approved_by": req.approved_by}


# ─── 4. ARM130 / ARM140: List Deliveries & Invoices (BIKST3) ─────────────────
@router.get("/invoices")
def list_deliveries_and_invoices(
    search: Optional[str] = Query(None, description="Search by Doc No, Product"),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Deliveries & Tax Invoices (ARM130 - BIKST3)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if search:
        s = f"%{search.strip()}%"
        conditions.append('(CAST("DNOST3" AS TEXT) ILIKE :s OR "PRDST3" ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f'SELECT COUNT(*) FROM iszdta."BIKST3" WHERE {where_clause}')
    total = db.execute(sql_count, params).scalar() or 0

    sql = text(f"""
        SELECT 
            "STSST3" AS status,
            "DCDST3" AS doc_code,
            "DNOST3" AS doc_no,
            "SEQST3" AS seq_no,
            "IDTST3" AS doc_date,
            "RNOST3" AS ref_order_no,
            TRIM("PRDST3") AS product_code,
            COALESCE("SQ1ST3", 0) AS shipped_qty,
            COALESCE("UP1ST3", 0) AS unit_price,
            (COALESCE("SQ1ST3", 0) * COALESCE("UP1ST3", 0)) AS total_amount
        FROM iszdta."BIKST3"
        WHERE {where_clause}
        ORDER BY "IDTST3" DESC, "DNOST3" DESC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    total_amount = 0.0

    for r in rows:
        item = dict(r)
        item["doc_date_formatted"] = format_as400_date(item["doc_date"])
        item["shipped_qty"] = int(item["shipped_qty"])
        item["unit_price"] = float(item["unit_price"])
        item["total_amount"] = float(item["total_amount"])
        total_amount += item["total_amount"]
        items.append(item)

    return {
        "total": total,
        "total_amount": round(total_amount, 2),
        "items": items,
        "limit": limit,
        "offset": offset,
    }


# ─── 5. BLR210: Generate Billing Statement for Customer ──────────────────────
@router.get("/statements")
def get_billing_statement(
    customer_code: Optional[str] = Query(None),
    from_date: Optional[int] = Query(None),
    to_date: Optional[int] = Query(None),
    db: Session = Depends(get_db),
):
    """
    Generate Billing Note / Statement for Customer (BLR210 - BIKAM1)
    """
    conditions = ['"BALAM1" != 0']
    params: Dict[str, Any] = {}

    if customer_code:
        conditions.append('TRIM("CNOAM1") = :c')
        params["c"] = customer_code.strip().upper()
    if from_date:
        conditions.append('"IDTAM1" >= :f')
        params["f"] = from_date
    if to_date:
        conditions.append('"IDTAM1" <= :t')
        params["t"] = to_date

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            "STSAM1" AS status,
            TRIM("CNOAM1") AS customer_code,
            TRIM("DCDAM1") AS doc_code,
            TRIM("DNOAM1") AS doc_no,
            "IDTAM1" AS doc_date,
            "DDTAM1" AS due_date,
            COALESCE("AMTAM1", 0) AS invoice_amount,
            COALESCE("BALAM1", 0) AS balance_due
        FROM iszdta."BIKAM1"
        WHERE {where_clause}
        ORDER BY "CNOAM1" ASC, "IDTAM1" ASC, "DNOAM1" ASC
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    total_balance = 0.0

    for r in rows:
        item = dict(r)
        item["doc_date_formatted"] = format_as400_date(item["doc_date"])
        item["due_date_formatted"] = format_as400_date(item["due_date"])
        item["invoice_amount"] = float(item["invoice_amount"])
        item["balance_due"] = float(item["balance_due"])
        total_balance += item["balance_due"]
        items.append(item)

    return {
        "count": len(items),
        "total_balance_due": round(total_balance, 2),
        "items": items,
    }
