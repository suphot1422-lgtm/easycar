"""
Customer Billing & General Sales (CUS) API Router
Blueprint: IBM AS/400 Library ISZLIB/CUSSRC & DAYSRC
Programs: ARM110C, ARM120C, ARM130C, ARM140C, ARM150C, ARP110C, BIL120C, BIL130C, BIL140C, BLR210C, BLR220C, BLR260C
Database: PostgreSQL schema iszdta (BIKOM1, BIKOT1, BIKOM2, BIKAM1, BIKAM2, BIKCM1, BIKPM1)
"""
import datetime
from decimal import Decimal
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


def parse_date_to_as400_yymmdd(d_str: Optional[Any]) -> int:
    """Parse date string (DD/MM/YY, DD/MM/YYYY, or YYYY-MM-DD) into AS/400 numeric YYMMDD."""
    if not d_str:
        now = datetime.datetime.now()
        return int(now.strftime("%y%m%d"))
    if isinstance(d_str, (int, float, Decimal)):
        return int(d_str)
    s = str(d_str).strip().replace("-", "/").replace(".", "/")
    parts = s.split("/")
    if len(parts) == 3:
        if len(parts[0]) == 4:  # YYYY/MM/DD
            yy = parts[0][2:4]
            mm = parts[1].zfill(2)
            dd = parts[2].zfill(2)
            return int(f"{yy}{mm}{dd}")
        else:  # DD/MM/YY or DD/MM/YYYY
            dd = parts[0].zfill(2)
            mm = parts[1].zfill(2)
            yy = parts[2][-2:]
            return int(f"{yy}{mm}{dd}")
    now = datetime.datetime.now()
    return int(now.strftime("%y%m%d"))


# ─── Pydantic Models ─────────────────────────────────────────────────────────
class OrderApprovalRequest(BaseModel):
    approved_by: str = "Admin"
    approve_code: Optional[str] = "Y"  # AS400 APP#4: 'Y' or 'N'
    reject_reason: Optional[str] = None  # AS400 REJ#4 (BIKCDE 'RS' code)
    note1: Optional[str] = None  # AS400 NT1#4 (max 30)
    note2: Optional[str] = None  # AS400 NT2#4 (max 30)
    note3: Optional[str] = None  # AS400 NT3#4 (max 30)
    notes: Optional[str] = None


class OrderCancelRequest(BaseModel):
    cancelled_by: str = "Admin"
    reason: Optional[str] = None


class BatchProcessRequest(BaseModel):
    process_date: Optional[str] = None
    company_code: str = "99"
    branch_code: str = "00"


class CreateOrderItemRequest(BaseModel):
    product_code: str
    warehouse: str = "MKS"
    order_qty: float = 1.0
    unit_price: float = 0.0
    discount_pct: float = 0.0
    color_code: Optional[str] = None
    qty2: Optional[float] = 0.0
    price2: Optional[float] = 0.0
    note: Optional[str] = None


class CreateSalesOrderRequest(BaseModel):
    order_date: Optional[str] = None
    company_code: str = "99"
    branch_code: str = "00"
    department_code: str = "62"
    customer_code: str
    payment_type: Optional[str] = "C"
    credit_days: Optional[int] = 30
    salesman_code: Optional[str] = None
    delivery_method: Optional[str] = "L"
    reference_note: Optional[str] = None
    remark1: Optional[str] = None
    remark2: Optional[str] = None
    remark3: Optional[str] = None
    items: List[CreateOrderItemRequest]
    user_id: Optional[str] = "OPUSER"


class UpdateSalesOrderRequest(BaseModel):
    order_date: Optional[str] = None
    company_code: Optional[str] = "99"
    branch_code: Optional[str] = "00"
    customer_code: Optional[str] = None
    department_code: Optional[str] = "62"
    payment_type: Optional[str] = "C"
    credit_days: Optional[int] = 30
    salesman_code: Optional[str] = None
    delivery_method: Optional[str] = "L"
    reference_note: Optional[str] = None
    remark1: Optional[str] = None
    remark2: Optional[str] = None
    remark3: Optional[str] = None
    items: List[CreateOrderItemRequest]
    user_id: Optional[str] = "OPUSER"


class CreateInvoiceItemRequest(BaseModel):
    order_no: Optional[int] = None
    seq_no: Optional[int] = 1
    product_code: str
    warehouse: str = "MKS"
    shipped_qty: float = 1.0
    unit_price: float = 0.0
    note: Optional[str] = None


class CreateInvoiceRequest(BaseModel):
    doc_type: str = "175"  # 115 = ใบส่งสินค้า, 175 = ใบกำกับภาษี/ส่งของ
    doc_no: Optional[str] = None
    company_code: str = "99"
    branch_code: str = "00"
    customer_code: str
    invoice_date: Optional[str] = None
    credit_days: int = 30
    department_code: str = "62"
    delivery_method: str = "L"
    order_no: Optional[int] = None
    items: List[CreateInvoiceItemRequest]
    vat_pct: float = 7.0
    remarks: Optional[str] = None
    user_id: str = "OPUSER"


class UpdateInvoiceRequest(BaseModel):
    customer_code: Optional[str] = None
    invoice_date: Optional[str] = None
    credit_days: Optional[int] = None
    department_code: Optional[str] = None
    delivery_method: Optional[str] = None
    status: Optional[str] = None
    remarks: Optional[str] = None
    items: Optional[List[CreateInvoiceItemRequest]] = None


class CreateCreditNoteItemRequest(BaseModel):
    seq_no: Optional[int] = 1
    product_code: str
    warehouse: Optional[str] = "MKS"
    original_qty: Optional[float] = 1.0
    return_qty: Optional[float] = 1.0
    original_price: Optional[float] = 0.0
    unit_price: Optional[float] = 0.0
    adjust_amount: Optional[float] = 0.0
    note: Optional[str] = None


class CreateCreditNoteRequest(BaseModel):
    doc_type: str = "15"  # 15 = Credit Note (ใบลดหนี้), 13 = Debit Note (ใบเพิ่มหนี้)
    action: str = "3"  # 1 = ปรับปรุงราคา/ต้นทุน, 3 = รับคืนสินค้า, 4 = ยกเลิกใบกำกับภาษี
    doc_no: Optional[str] = None
    ref_doc_no: Optional[str] = None  # Reference Sales Invoice No.
    company_code: str = "99"
    branch_code: str = "00"
    customer_code: str
    process_date: Optional[str] = None
    period_gl: Optional[str] = None
    credit_days: int = 30
    department_code: str = "62"
    warehouse: str = "MKS"
    vat_status: str = "Y"
    vat_pct: float = 7.0
    vat_type: str = "E"  # I = รวมใน, E = แยกนอก
    reason_code: Optional[str] = None
    note1: Optional[str] = None
    note2: Optional[str] = None
    note3: Optional[str] = None
    items: List[CreateCreditNoteItemRequest]
    user_id: str = "OPUSER"




# ─── 1. ARM110C / BIL120C / BIL130C: List Customer Sales Orders ─────────────
@router.get("/orders")
def list_sales_orders(
    search: Optional[str] = Query(None, description="Search by Order No, Customer, Product"),
    status: Optional[str] = Query(None, description="ALL, PENDING, APPROVED, CANCELLED, BACKORDER"),
    date_from: Optional[str] = Query(None, description="Start date DD/MM/YY or YYYY-MM-DD"),
    date_to: Optional[str] = Query(None, description="End date DD/MM/YY or YYYY-MM-DD"),
    department_code: Optional[str] = Query(None, description="Department code filter"),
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
             OR c."TNMCM1" ILIKE :s
             OR s.tnm ILIKE :s)
        """)
        params["s"] = s

    is_backorder = outstanding_only
    if status and status.upper() != "ALL":
        st = status.upper().strip()
        if st in ("APPROVED", "Y"):
            conditions.append('o."APPOM1" = \'Y\'')
        elif st in ("PENDING", "N"):
            conditions.append('(o."APPOM1" IS NULL OR o."APPOM1" != \'Y\') AND (o."STSOM1" IS NULL OR o."STSOM1" != \'C\')')
        elif st in ("CANCELLED", "C"):
            conditions.append('o."STSOM1" = \'C\'')
        elif st == "BACKORDER":
            is_backorder = True

    if date_from and date_from.strip():
        try:
            df_num = parse_date_to_as400_yymmdd(date_from)
            conditions.append('o."ODTOM1" >= :date_from_num')
            params["date_from_num"] = df_num
        except Exception:
            pass

    if date_to and date_to.strip():
        try:
            dt_num = parse_date_to_as400_yymmdd(date_to)
            conditions.append('o."ODTOM1" <= :date_to_num')
            params["date_to_num"] = dt_num
        except Exception:
            pass

    if department_code and department_code.strip() and department_code.strip() != "ALL":
        conditions.append('TRIM(o."DEPOM1") = :dep_code')
        params["dep_code"] = department_code.strip()

    where_clause = " AND ".join(conditions)

    having_clause = ""
    if is_backorder:
        having_clause = 'HAVING COALESCE(SUM(ot."BO1OT1"), 0) > 0'
        having_clause = 'HAVING COALESCE(SUM(ot."BO1OT1"), 0) > 0'

    sql_count = text(f"""
        SELECT COUNT(*) FROM (
            SELECT o."ORDOM1"
            FROM iszdta."BIKOM1" o
            LEFT JOIN iszdta."BIKOT1" ot ON o."ORDOM1" = ot."ORDOT1"
            LEFT JOIN iszdta."BIKCM1" c ON TRIM(o."CNOOM1") = TRIM(c."CNOCM1")
            LEFT JOIN (
                SELECT DISTINCT ON (TRIM("CNOSV1")) TRIM("CNOSV1") AS cno, TRIM("TNMSV1") AS tnm
                FROM iszdta."BIKSV1"
                WHERE "TNMSV1" IS NOT NULL AND TRIM("TNMSV1") != ''
            ) s ON TRIM(o."CNOOM1") = s.cno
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
            COALESCE(NULLIF(TRIM(c."TNMCM1"), ''), s.tnm, TRIM(o."CNOOM1")) AS customer_name,
            MAX(TRIM(ot."PRDOT1")) AS product_code,
            MAX(COALESCE(TRIM(p."TN1PM1"), TRIM(ot."PRDOT1"))) AS product_name,
            COALESCE(SUM(ot."QO1OT1"), 0) AS total_order_qty,
            COALESCE(SUM(ot."BO1OT1"), 0) AS total_balance_qty,
            COALESCE(NULLIF(o."NATOM1", 0), SUM(COALESCE(ot."QO1OT1", 0) * COALESCE(ot."UP1OT1", 0) * (1.0 - COALESCE(ot."PDCOT1", 0) / 100.0)), 0) AS total_amount,
            TRIM(o."APPOM1") AS is_approved,
            COUNT(ot."SEQOT1") AS item_count,
            MAX(TRIM(ot."RE1OT1")) AS reference_note,
            MAX(TRIM(ot."WHSOT1")) AS warehouse
        FROM iszdta."BIKOM1" o
        LEFT JOIN iszdta."BIKOT1" ot ON o."ORDOM1" = ot."ORDOT1"
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(o."CNOOM1") = TRIM(c."CNOCM1")
        LEFT JOIN (
            SELECT DISTINCT ON (TRIM("CNOSV1")) TRIM("CNOSV1") AS cno, TRIM("TNMSV1") AS tnm
            FROM iszdta."BIKSV1"
            WHERE "TNMSV1" IS NOT NULL AND TRIM("TNMSV1") != ''
        ) s ON TRIM(o."CNOOM1") = s.cno
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(ot."PRDOT1") = TRIM(p."ITNPM1")
        WHERE {where_clause}
        GROUP BY o."STSOM1", o."ORDOM1", o."ODTOM1", o."CMPOM1", o."BRNOM1", o."DEPOM1", o."CNOOM1", c."TNMCM1", s.tnm, o."NATOM1", o."APPOM1"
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


# ─── 1.1 ARM130C: List Approved / Pending Sales Orders for Delivery (OM1SFL) ──
@router.get("/orders/pending-delivery")
def list_pending_delivery_orders(
    customer_code: Optional[str] = Query(None, description="Filter by customer code"),
    limit: int = Query(100, ge=1, le=500),
    db: Session = Depends(get_db),
):
    """
    List Customer Sales Orders with outstanding balances available for delivery billing (ARM130C - OM1SFL)
    """
    conditions = ["ot.\"BO1OT1\" > 0", "o.\"STSOM1\" != 'C'"]
    params: Dict[str, Any] = {"limit": limit}

    if customer_code:
        conditions.append("TRIM(o.\"CNOOM1\") = :cno")
        params["cno"] = customer_code.strip()

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            o."ORDOM1" AS order_no,
            o."ODTOM1" AS order_date,
            TRIM(o."CNOOM1") AS customer_code,
            COALESCE(NULLIF(TRIM(c."TNMCM1"), ''), s.tnm, TRIM(o."CNOOM1")) AS customer_name,
            o."APPOM1" AS is_approved,
            o."CRTOM1" AS credit_days,
            o."DEPOM1" AS department_code,
            o."SPROM1" AS delivery_method,
            ot."SEQOT1" AS seq_no,
            TRIM(ot."PRDOT1") AS product_code,
            COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), NULLIF(TRIM(p."EN1PM1"), ''), TRIM(ot."PRDOT1")) AS product_name,
            COALESCE(ot."QO1OT1", 0) AS order_qty,
            COALESCE(ot."BO1OT1", 0) AS balance_qty,
            COALESCE(ot."UP1OT1", 0) AS unit_price,
            COALESCE(TRIM(ot."WHSOT1"), 'MKS') AS warehouse
        FROM iszdta."BIKOM1" o
        JOIN iszdta."BIKOT1" ot ON o."ORDOM1" = ot."ORDOT1"
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(o."CNOOM1") = TRIM(c."CNOCM1")
        LEFT JOIN (
            SELECT DISTINCT ON (TRIM("CNOSV1")) TRIM("CNOSV1") AS cno, TRIM("TNMSV1") AS tnm
            FROM iszdta."BIKSV1"
            WHERE "TNMSV1" IS NOT NULL AND TRIM("TNMSV1") != ''
        ) s ON TRIM(o."CNOOM1") = s.cno
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(ot."PRDOT1") = TRIM(p."ITNPM1")
        WHERE {where_clause}
        ORDER BY o."ODTOM1" DESC, o."ORDOM1" DESC, ot."SEQOT1" ASC
        LIMIT :limit
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    orders_map: Dict[int, Any] = {}

    for r in rows:
        ord_no = int(r["order_no"])
        if ord_no not in orders_map:
            orders_map[ord_no] = {
                "order_no": ord_no,
                "order_date": r["order_date"],
                "order_date_formatted": format_as400_date(r["order_date"]),
                "customer_code": r["customer_code"],
                "customer_name": r["customer_name"],
                "credit_days": r["credit_days"] or 30,
                "department_code": r["department_code"] or "62",
                "delivery_method": r["delivery_method"] or "L",
                "is_approved": r["is_approved"] == "Y",
                "items": [],
            }
        orders_map[ord_no]["items"].append({
            "order_no": ord_no,
            "seq_no": int(r["seq_no"]),
            "product_code": r["product_code"],
            "product_name": r["product_name"],
            "order_qty": float(r["order_qty"]),
            "balance_qty": float(r["balance_qty"]),
            "unit_price": float(r["unit_price"]),
            "warehouse": r["warehouse"],
            "amount": float(r["balance_qty"]) * float(r["unit_price"]),
        })

    return list(orders_map.values())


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
            COALESCE(NULLIF(TRIM(c."TNMCM1"), ''), s.tnm, TRIM(o."CNOOM1")) AS customer_name,
            TRIM(c."TA1CM1") AS customer_address1,
            TRIM(c."TA2CM1") AS customer_address2
        FROM iszdta."BIKOM1" o
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(o."CNOOM1") = TRIM(c."CNOCM1")
        LEFT JOIN (
            SELECT DISTINCT ON (TRIM("CNOSV1")) TRIM("CNOSV1") AS cno, TRIM("TNMSV1") AS tnm
            FROM iszdta."BIKSV1"
            WHERE "TNMSV1" IS NOT NULL AND TRIM("TNMSV1") != ''
        ) s ON TRIM(o."CNOOM1") = s.cno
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
            COALESCE(ot."PDCOT1", 0) AS discount_pct,
            (COALESCE(ot."QO1OT1", 0) * COALESCE(ot."UP1OT1", 0) * (1.0 - COALESCE(ot."PDCOT1", 0) / 100.0)) AS total_amount,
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
        it["discount_pct"] = float(it["discount_pct"])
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


# ─── 2.1 ARM110C: Create Customer Sales Order ────────────────────────────────
@router.post("/orders")
def create_sales_order(req: CreateSalesOrderRequest, db: Session = Depends(get_db)):
    """
    Create Customer Sales Order with Header (BIKOM1) and Line Items (BIKOT1)
    Following AS/400 ARM110 Business Logic
    """
    if not req.customer_code or not req.customer_code.strip():
        raise HTTPException(status_code=400, detail="Customer code is required")
    if not req.items or len(req.items) == 0:
        raise HTTPException(status_code=400, detail="At least one line item is required")

    odt = parse_date_to_as400_yymmdd(req.order_date)
    year_num = int(str(odt)[:2]) if len(str(odt)) >= 2 else 26

    # Generate next ORDOM1
    sql_max = text('SELECT COALESCE(MAX("ORDOM1"), 10000) FROM iszdta."BIKOM1"')
    max_ord = db.execute(sql_max).scalar() or 10000
    next_ord = int(max_ord) + 1

    # Calculate total amount
    total_amount = Decimal("0.00")
    for it in req.items:
        line_val = Decimal(str(it.order_qty)) * Decimal(str(it.unit_price)) * (Decimal("1") - Decimal(str(it.discount_pct or 0)) / Decimal("100"))
        total_amount += line_val

    # Insert Header BIKOM1
    sql_insert_header = text("""
        INSERT INTO iszdta."BIKOM1" (
            "ORDOM1", "SEQOM1", "YAROM1", "DCDOM1", "CMPOM1", "BRNOM1", "DEPOM1",
            "CNOOM1", "ODTOM1", "CRTOM1", "SPROM1", "CYTOM1", "CYROM1",
            "NATOM1", "SATOM1", "APPOM1", "STSOM1", "USROM1", "RE1OM1"
        ) VALUES (
            :ord, 1, :yar, '101', :cmp, :brn, :dep,
            :cno, :odt, :crt, :spr, 'BHT', 1.0,
            :nat, :nat, 'N', 'A', :usr, :re1
        )
    """)
    db.execute(sql_insert_header, {
        "ord": next_ord,
        "yar": year_num,
        "cmp": (req.company_code or "99").strip(),
        "brn": (req.branch_code or "00").strip(),
        "dep": (req.department_code or "62").strip(),
        "cno": req.customer_code.strip(),
        "odt": odt,
        "crt": req.credit_days or 30,
        "spr": (req.delivery_method or "L")[:1],
        "nat": float(total_amount),
        "usr": (req.user_id or "OPUSER")[:10],
        "re1": (req.reference_note or "")[:30] if req.reference_note else None,
    })

    # Insert Items BIKOT1
    sql_insert_item = text("""
        INSERT INTO iszdta."BIKOT1" (
            "ORDOT1", "SEQOT1", "YAROT1", "DCDOT1", "CMPOT1", "BRNOT1", "DEPOT1",
            "PRDOT1", "ODTOT1", "QO1OT1", "BO1OT1", "UP1OT1", "PDCOT1",
            "WHSOT1", "STSOT1", "USROT1", "RE1OT1"
        ) VALUES (
            :ord, :seq, :yar, '101', :cmp, :brn, :dep,
            :prd, :odt, :qo1, :bo1, :up1, :pdc,
            :whs, '', :usr, :re1
        )
    """)
    for idx, it in enumerate(req.items, start=1):
        db.execute(sql_insert_item, {
            "ord": next_ord,
            "seq": idx,
            "yar": year_num,
            "cmp": (req.company_code or "99").strip(),
            "brn": (req.branch_code or "00").strip(),
            "dep": (req.department_code or "62").strip(),
            "prd": it.product_code.strip()[:20],
            "odt": odt,
            "qo1": it.order_qty,
            "bo1": it.order_qty,
            "up1": it.unit_price,
            "pdc": it.discount_pct or 0.0,
            "whs": (it.warehouse or "MKS").strip()[:3],
            "usr": (req.user_id or "OPUSER")[:10],
            "re1": (it.note or "")[:30] if it.note else None,
        })

    db.commit()

    return {
        "success": True,
        "message": f"Created sales order {next_ord} successfully",
        "order_no": next_ord,
        "total_amount": float(total_amount),
    }


# ─── 2.1.1 ARM110C: Update Customer Sales Order ─────────────────────────────
@router.put("/orders/{order_no}")
def update_sales_order(order_no: int, req: UpdateSalesOrderRequest, db: Session = Depends(get_db)):
    """
    Update existing Customer Sales Order (Header BIKOM1 and Line Items BIKOT1)
    Following AS/400 ARM110 Change Routine
    """
    sql_check = text('SELECT "ORDOM1", "YAROM1", "CMPOM1", "BRNOM1", "STSOM1", "APPOM1" FROM iszdta."BIKOM1" WHERE "ORDOM1" = :ord')
    existing = db.execute(sql_check, {"ord": order_no}).mappings().first()
    if not existing:
        raise HTTPException(status_code=404, detail=f"Sales Order {order_no} not found")

    if not req.items or len(req.items) == 0:
        raise HTTPException(status_code=400, detail="At least one line item is required")

    odt = parse_date_to_as400_yymmdd(req.order_date)
    year_num = existing["YAROM1"] or int(str(odt)[:2])
    cmp = existing["CMPOM1"] or "99"
    brn = existing["BRNOM1"] or "00"
    cno = (req.customer_code or "").strip()
    if not cno:
        raise HTTPException(status_code=400, detail="Customer code is required")

    # Calculate total amount
    total_amount = Decimal("0.00")
    for it in req.items:
        line_val = Decimal(str(it.order_qty)) * Decimal(str(it.unit_price)) * (Decimal("1") - Decimal(str(it.discount_pct or 0)) / Decimal("100"))
        total_amount += line_val

    # Update Header BIKOM1
    sql_update_header = text("""
        UPDATE iszdta."BIKOM1"
        SET "CNOOM1" = :cno,
            "ODTOM1" = :odt,
            "CRTOM1" = :crt,
            "SPROM1" = :spr,
            "DEPOM1" = :dep,
            "RE1OM1" = :re1,
            "NATOM1" = :nat,
            "SATOM1" = :nat,
            "USROM1" = :usr
        WHERE "ORDOM1" = :ord
    """)
    db.execute(sql_update_header, {
        "ord": order_no,
        "cno": cno,
        "odt": odt,
        "crt": req.credit_days or 30,
        "spr": (req.delivery_method or "L")[:1],
        "dep": (req.department_code or "62").strip(),
        "re1": (req.reference_note or "")[:30] if req.reference_note else None,
        "nat": float(total_amount),
        "usr": (req.user_id or "OPUSER")[:10],
    })

    # Delete old line items
    sql_delete_items = text('DELETE FROM iszdta."BIKOT1" WHERE "ORDOT1" = :ord')
    db.execute(sql_delete_items, {"ord": order_no})

    # Insert updated items
    sql_insert_item = text("""
        INSERT INTO iszdta."BIKOT1" (
            "ORDOT1", "SEQOT1", "YAROT1", "DCDOT1", "CMPOT1", "BRNOT1", "DEPOT1",
            "PRDOT1", "ODTOT1", "QO1OT1", "BO1OT1", "UP1OT1", "PDCOT1",
            "WHSOT1", "STSOT1", "USROT1", "RE1OT1"
        ) VALUES (
            :ord, :seq, :yar, '101', :cmp, :brn, :dep,
            :prd, :odt, :qo1, :bo1, :up1, :pdc,
            :whs, '', :usr, :re1
        )
    """)
    for idx, it in enumerate(req.items, start=1):
        db.execute(sql_insert_item, {
            "ord": order_no,
            "seq": idx,
            "yar": year_num,
            "cmp": cmp,
            "brn": brn,
            "dep": (req.department_code or "62").strip(),
            "prd": it.product_code.strip()[:20],
            "odt": odt,
            "qo1": it.order_qty,
            "bo1": it.order_qty,
            "up1": it.unit_price,
            "pdc": it.discount_pct or 0.0,
            "whs": (it.warehouse or "MKS").strip()[:3],
            "usr": (req.user_id or "OPUSER")[:10],
            "re1": (it.note or "")[:30] if it.note else None,
        })

    db.commit()

    return {
        "success": True,
        "message": f"Updated sales order {order_no} successfully",
        "order_no": order_no,
        "total_amount": float(total_amount),
    }


# ─── 2.2 Lookups: Customers & Products for F4 Prompts ─────────────────────────
@router.get("/lookups/customers")
def lookup_customers(
    search: Optional[str] = Query(None, description="Search customer by code or name"),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    """
    Lookup customers from BIKCM1 union with distinct BIKSV1 (F4 Prompt SFLCNO)
    """
    cond = ""
    params: Dict[str, Any] = {"limit": limit}
    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        cond = "WHERE (customer_code ILIKE :s OR customer_name ILIKE :s)"

    sql = text(f"""
        SELECT customer_code, customer_name, address, credit_days
        FROM (
            SELECT 
                TRIM("CNOCM1") AS customer_code,
                TRIM("TNMCM1") AS customer_name,
                TRIM(COALESCE("TA1CM1", '')) AS address,
                30 AS credit_days
            FROM iszdta."BIKCM1"
            WHERE "CNOCM1" IS NOT NULL AND TRIM("CNOCM1") != ''
            
            UNION
            
            SELECT DISTINCT ON (TRIM("CNOSV1"))
                TRIM("CNOSV1") AS customer_code,
                TRIM("TNMSV1") AS customer_name,
                '' AS address,
                30 AS credit_days
            FROM iszdta."BIKSV1"
            WHERE "CNOSV1" IS NOT NULL AND TRIM("CNOSV1") != '' 
              AND "TNMSV1" IS NOT NULL AND TRIM("TNMSV1") != ''
              AND TRIM("CNOSV1") NOT IN (SELECT TRIM("CNOCM1") FROM iszdta."BIKCM1" WHERE "CNOCM1" IS NOT NULL)
        ) combined
        {cond}
        ORDER BY customer_code ASC
        LIMIT :limit
    """)
    rows = db.execute(sql, params).mappings().fetchall()
    return [dict(r) for r in rows]


@router.get("/lookups/products")
def lookup_products(
    search: Optional[str] = Query(None, description="Search product by code or name"),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    """
    Lookup products from BIKPM1 (including promo/rebate items like KB-500) (F4 Prompt SFLPRD)
    """
    cond = ""
    params: Dict[str, Any] = {"limit": limit}
    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        cond = "WHERE (product_code ILIKE :s OR product_name ILIKE :s)"

    sql = text(f"""
        SELECT product_code, product_name, unit, unit_price, warehouse
        FROM (
            SELECT 
                TRIM("ITNPM1") AS product_code,
                TRIM(COALESCE("TN1PM1", "ITNPM1")) AS product_name,
                TRIM(COALESCE("UT1PM1", 'คัน')) AS unit,
                COALESCE("UP1PM1", 0.0) AS unit_price,
                TRIM(COALESCE("WHSPM1", 'W00')) AS warehouse
            FROM iszdta."BIKPM1"
            WHERE "ITNPM1" IS NOT NULL AND TRIM("ITNPM1") != ''

            UNION ALL

            SELECT 
                'KB-500' AS product_code,
                'KICKBACK-TIS / ส่วนลดการค้าส่งเสริมการขาย' AS product_name,
                'รายการ' AS unit,
                0.0 AS unit_price,
                'MKS' AS warehouse
        ) p
        {cond}
        ORDER BY product_code ASC
        LIMIT :limit
    """)
    rows = db.execute(sql, params).mappings().fetchall()
    return [dict(r) for r in rows]


@router.get("/lookups/departments")
def lookup_departments(db: Session = Depends(get_db)):
    """
    Lookup departments from BIKCDE where CIDCDE = 'DP' (CTLDEP / SFLDEP)
    """
    sql = text("""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name
        FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'DP' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
        ORDER BY "CNOCDE" ASC
    """)
    rows = db.execute(sql).mappings().fetchall()
    return [dict(r) for r in rows]


# ─── 3. ARM120C: Approval Options & Approver / Reject Reason Codes ───────────
@router.get("/approval-options")
def get_approval_options(db: Session = Depends(get_db)):
    """
    Get approver users (BIKCDE 'AP') and reject reasons (BIKCDE 'RS') for ARM120C
    """
    sql_app = text("""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name
        FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'AP' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
        ORDER BY "CNOCDE"
    """)
    approvers = [dict(r) for r in db.execute(sql_app).mappings().fetchall()]

    sql_rej = text("""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name
        FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'RS' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
        ORDER BY "CNOCDE"
    """)
    reject_reasons = [dict(r) for r in db.execute(sql_rej).mappings().fetchall()]

    return {
        "approvers": approvers,
        "reject_reasons": reject_reasons
    }


# ─── 3.1 ARM120C: Approve Customer Sales Order ──────────────────────────────
@router.post("/orders/{order_no}/approve")
def approve_sales_order(order_no: int, req: OrderApprovalRequest, db: Session = Depends(get_db)):
    """
    Approve / Reject Customer Sales Order (ARM120C - SCRN04)
    """
    sql_check = text('SELECT COUNT(*) FROM iszdta."BIKOM1" WHERE "ORDOM1" = :ord')
    cnt = db.execute(sql_check, {"ord": order_no}).scalar() or 0
    if cnt == 0:
        raise HTTPException(status_code=404, detail=f"Sales Order {order_no} not found")

    is_approved = req.approve_code and req.approve_code.upper() == "Y"
    app_val = "Y" if is_approved else "N"

    sql_update = text("""
        UPDATE iszdta."BIKOM1"
        SET "APPOM1" = :app_val,
            "REJOM1" = :reject_reason,
            "NT1OM1" = :note1,
            "NT2OM1" = :note2,
            "NT3OM1" = :note3,
            "USROM1" = :user
        WHERE "ORDOM1" = :ord
    """)
    db.execute(sql_update, {
        "ord": order_no,
        "app_val": app_val,
        "reject_reason": (req.reject_reason[:2] if req.reject_reason else None) if not is_approved else None,
        "note1": req.note1[:30] if req.note1 else (req.notes[:30] if req.notes else None),
        "note2": req.note2[:30] if req.note2 else None,
        "note3": req.note3[:30] if req.note3 else None,
        "user": req.approved_by[:10]
    })
    db.commit()

    return {
        "message": f"Sales Order {order_no} {'approved' if is_approved else 'rejected'} successfully",
        "order_no": order_no,
        "status": "APPROVED" if is_approved else "REJECTED"
    }


# ─── 4. ARM120C: Cancel Customer Sales Order ─────────────────────────────────
@router.post("/orders/{order_no}/cancel")
def cancel_sales_order(order_no: int, req: OrderCancelRequest, db: Session = Depends(get_db)):
    """
    Cancel Customer Sales Order (ARM120C - SCRN06)
    """
    sql_check = text('SELECT COUNT(*) FROM iszdta."BIKOM1" WHERE "ORDOM1" = :ord')
    cnt = db.execute(sql_check, {"ord": order_no}).scalar() or 0
    if cnt == 0:
        raise HTTPException(status_code=404, detail=f"Sales Order {order_no} not found")

    sql_update = text("""
        UPDATE iszdta."BIKOM1"
        SET "STSOM1" = 'C',
            "APPOM1" = 'N',
            "REJOM1" = :reason,
            "USROM1" = :user
        WHERE "ORDOM1" = :ord
    """)
    db.execute(sql_update, {
        "ord": order_no,
        "reason": req.reason[:2] if req.reason else None,
        "user": req.cancelled_by[:10]
    })
    db.commit()

    return {"message": f"Sales Order {order_no} cancelled successfully", "order_no": order_no, "status": "CANCELLED"}



# ─── 5. ARM130C / ARM140C / ARM150C / BIL140C: List Invoices & Deliveries ───
@router.get("/invoices")
def list_deliveries_and_invoices(
    search: Optional[str] = Query(None, description="Search by Doc No, Customer"),
    doc_type: Optional[str] = Query(None, description="ALL, 115 (Delivery), 125 (Service), 175 (Sales Tax Inv), RETURN"),
    date_from: Optional[str] = Query(None, description="Start date DD/MM/YY or YYYY-MM-DD"),
    date_to: Optional[str] = Query(None, description="End date DD/MM/YY or YYYY-MM-DD"),
    company_code: Optional[str] = Query(None, description="Company code e.g. 99"),
    branch_code: Optional[str] = Query(None, description="Branch code e.g. 00"),
    department_code: Optional[str] = Query(None, description="Department code e.g. 62"),
    exclude_credit_notes: bool = Query(False, description="Exclude Credit Notes / negative amounts"),
    exclude_service_parts: bool = Query(True, description="Exclude Parts & Service invoices (PATIN, SVTAX, ARADT, and doc code 125)"),
    sort_by: Optional[str] = Query("DATE", description="DATE, DUE_DATE, CUSTOMER"),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List General Sales Tax Invoices & Delivery Notes (ARM130C / ARM140C / ARM150C / BIL140C - BIKAM1)
    """
    conditions = ["TRIM(a.\"DNOAM1\") != ''", "a.\"DNOAM1\" IS NOT NULL"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if date_from and date_from.strip():
        try:
            df_num = parse_date_to_as400_yymmdd(date_from)
            conditions.append('a."IDTAM1" >= :date_from_num')
            params["date_from_num"] = df_num
        except Exception:
            pass

    if date_to and date_to.strip():
        try:
            dt_num = parse_date_to_as400_yymmdd(date_to)
            conditions.append('a."IDTAM1" <= :date_to_num')
            params["date_to_num"] = dt_num
        except Exception:
            pass

    if company_code:
        conditions.append('(TRIM(a."CMPAM1") = :cmp OR a."CMPAM1" IS NULL)')
        params["cmp"] = company_code.strip()

    if branch_code:
        conditions.append('(TRIM(a."BRNAM1") = :brn OR a."BRNAM1" IS NULL)')
        params["brn"] = branch_code.strip()

    if department_code:
        conditions.append('(TRIM(a."DEPAM1") = :dep OR a."DEPAM1" IS NULL)')
        params["dep"] = department_code.strip()

    if exclude_credit_notes:
        conditions.append('(a."AMTAM1" >= 0 AND a."DCDAM1" NOT IN (\'151\', \'153\', \'154\', \'171\', \'172\') AND a."DNOAM1" NOT ILIKE \'%CN%\')')

    if exclude_service_parts:
        conditions.append('(a."DCDAM1" != \'125\' AND a."DNOAM1" NOT ILIKE \'PATIN%\' AND a."DNOAM1" NOT ILIKE \'SVTAX%\' AND a."DNOAM1" NOT ILIKE \'ARADT%\')')

    if search:
        s = f"%{search.strip()}%"
        conditions.append("""
            (TRIM(a."DNOAM1") ILIKE :s 
             OR a."CNOAM1" ILIKE :s 
             OR c."TNMCM1" ILIKE :s
             OR r4."NARRT4" ILIKE :s
             OR s1."TNMSV1" ILIKE :s)
        """)
        params["s"] = s

    if doc_type and doc_type.upper() != "ALL":
        if doc_type.upper() in ["RETURN", "CREDIT_NOTE"]:
            conditions.append('(a."AMTAM1" < 0 OR a."DCDAM1" IN (\'171\', \'172\', \'151\', \'153\', \'154\', \'131\', \'133\') OR a."DNOAM1" ILIKE \'%CN%\' OR a."DNOAM1" ILIKE \'%DN%\')')
        elif doc_type.upper() == "CREDIT_ONLY":
            conditions.append('(a."AMTAM1" < 0 OR a."DCDAM1" IN (\'171\', \'172\', \'151\', \'153\', \'154\') OR a."DNOAM1" ILIKE \'%CN%\')')
        elif doc_type.upper() == "DEBIT_ONLY":
            conditions.append('(a."DCDAM1" IN (\'131\', \'133\') OR a."DNOAM1" ILIKE \'%DN%\')')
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

    join_clause = """
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(a."CNOAM1") = TRIM(c."CNOCM1")
        LEFT JOIN LATERAL (
            SELECT "NARRT4" FROM iszdta."BIKRT4" 
            WHERE TRIM("CNORT4") = TRIM(a."CNOAM1") AND "NARRT4" IS NOT NULL AND TRIM("NARRT4") != ''
            ORDER BY "IDTRT4" DESC LIMIT 1
        ) r4 ON true
        LEFT JOIN LATERAL (
            SELECT "TNMSV1" FROM iszdta."BIKSV1" 
            WHERE TRIM("CNOSV1") = TRIM(a."CNOAM1") AND "TNMSV1" IS NOT NULL AND TRIM("TNMSV1") != ''
            ORDER BY "SDTSV1" DESC LIMIT 1
        ) s1 ON true
    """

    sql_count = text(f"""
        SELECT COUNT(*) 
        FROM iszdta."BIKAM1" a
        {join_clause}
        WHERE {where_clause}
    """)
    total = db.execute(sql_count, params).scalar() or 0

    sql_sum = text(f"""
        SELECT COALESCE(SUM(a."AMTAM1"), 0), COALESCE(SUM(a."BALAM1"), 0)
        FROM iszdta."BIKAM1" a
        {join_clause}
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
            COALESCE(
                NULLIF(TRIM(c."TNMCM1"), ''),
                NULLIF(TRIM(SUBSTRING(r4."NARRT4" FROM '(นาย.*|นางสาว.*|น\\.ส\\..*|นาง.*|บจก\\..*|บริษัท.*|หจก\\..*|MR\\..*|MS\\..*)')), ''),
                NULLIF(TRIM(r4."NARRT4"), ''),
                NULLIF(TRIM(s1."TNMSV1"), '')
            ) AS customer_name,
            COALESCE(a."AMTAM1", 0) AS total_amount,
            COALESCE(a."BALAM1", 0) AS balance_amount,
            TRIM(a."DEPAM1") AS department_code,
            TRIM(a."CYTAM1") AS currency_code
        FROM iszdta."BIKAM1" a
        {join_clause}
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
        amt = item.get("total_amount", 0.0)
        dno = str(item.get("doc_no", "")).upper()
        if code == "115":
            item["doc_name"] = "ใบส่งสินค้า"
        elif code == "175":
            item["doc_name"] = "ใบกำกับภาษี/ส่งของ"
        elif code == "125":
            item["doc_name"] = "ใบกำกับภาษีขายสด"
        elif code in ["151", "153", "154", "171", "172"] or (amt < 0 and "CN" in dno):
            if code == "151" or "PASCN" in dno:
                item["doc_name"] = "ใบลดหนี้ปรับปรุงราคา (Credit Note)"
            elif code == "153" or "SVCRN" in dno:
                item["doc_name"] = "ใบลดหนี้รับคืนสินค้า/บริการ (Credit Note)"
            elif code == "154":
                item["doc_name"] = "ใบลดหนี้ยกเลิกใบกำกับภาษี (Credit Note - Cancel)"
            else:
                item["doc_name"] = "ใบลดหนี้/รับคืน (Credit Note)"
        elif code in ["131", "133"] or (amt > 0 and "DN" in dno):
            item["doc_name"] = "ใบเพิ่มหนี้ (Debit Note)"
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





# ─── 5.2 ARM130C: Single Invoice / Delivery Note Details (with Items) ─────────
@router.get("/invoices/{doc_no}")
def get_invoice_details(doc_no: str, db: Session = Depends(get_db)):
    """
    Get General Sales Tax Invoice or Delivery Slip details with line items (ARM130C / ARM140C)
    """
    sql_header = text("""
        SELECT 
            a.*,
            COALESCE(
                NULLIF(TRIM(c."TNMCM1"), ''),
                NULLIF(TRIM(SUBSTRING(r4."NARRT4" FROM '(นาย.*|นางสาว.*|น\\.ส\\..*|นาง.*|บจก\\..*|บริษัท.*|หจก\\..*|MR\\..*|MS\\..*)')), ''),
                NULLIF(TRIM(r4."NARRT4"), ''),
                NULLIF(TRIM(s1."TNMSV1"), ''),
                TRIM(a."CNOAM1")
            ) AS customer_name,
            TRIM(c."TA1CM1") AS customer_address1,
            TRIM(c."TA2CM1") AS customer_address2
        FROM iszdta."BIKAM1" a
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(a."CNOAM1") = TRIM(c."CNOCM1")
        LEFT JOIN LATERAL (
            SELECT "NARRT4" FROM iszdta."BIKRT4" 
            WHERE TRIM("CNORT4") = TRIM(a."CNOAM1") AND "NARRT4" IS NOT NULL AND TRIM("NARRT4") != ''
            ORDER BY "IDTRT4" DESC LIMIT 1
        ) r4 ON true
        LEFT JOIN LATERAL (
            SELECT "TNMSV1" FROM iszdta."BIKSV1" 
            WHERE TRIM("CNOSV1") = TRIM(a."CNOAM1") AND "TNMSV1" IS NOT NULL AND TRIM("TNMSV1") != ''
            ORDER BY "SDTSV1" DESC LIMIT 1
        ) s1 ON true
        WHERE TRIM(a."DNOAM1") = :dno
        LIMIT 1
    """)
    header_row = db.execute(sql_header, {"dno": doc_no.strip()}).mappings().first()
    if not header_row:
        # Fallback: Check BIKAM2 (Voucher / Credit Note)
        sql_header_m2 = text("""
            SELECT 
                CAST(m2."DNOAM2" AS TEXT) AS "DNOAM1",
                TRIM(m2."DCDAM2") AS "DCDAM1",
                TRIM(m2."CMPAM2") AS "CMPAM1",
                TRIM(m2."BRNAM2") AS "BRNAM1",
                m2."YARAM2" AS "YARAM1",
                TRIM(m2."CNOAM2") AS "CNOAM1",
                m2."IDTAM2" AS "IDTAM1",
                COALESCE(m2."DDTAM2", m2."IDTAM2") AS "DDTAM1",
                TRIM(COALESCE(m2."DEPAM2", '62')) AS "DEPAM1",
                ABS(COALESCE(m2."AMTAM2", 0)) AS "AMTAM1",
                0.0 AS "BALAM1",
                COALESCE(m2."STSAM2", 'A') AS "STSAM1",
                TRIM(COALESCE(m2."RDNAM2", '')) AS "ORDAM1",
                TRIM(COALESCE(m2."SERAM2", '')) AS "SERAM1",
                COALESCE(
                    NULLIF(TRIM(c."TNMCM1"), ''),
                    NULLIF(TRIM(SUBSTRING(r4."NARRT4" FROM '(นาย.*|นางสาว.*|น\\.ส\\..*|นาง.*|บจก\\..*|บริษัท.*|หจก\\..*|MR\\..*|MS\\..*)')), ''),
                    NULLIF(TRIM(r4."NARRT4"), ''),
                    NULLIF(TRIM(s1."TNMSV1"), ''),
                    TRIM(m2."CNOAM2")
                ) AS customer_name,
                TRIM(c."TA1CM1") AS customer_address1,
                TRIM(c."TA2CM1") AS customer_address2
            FROM iszdta."BIKAM2" m2
            LEFT JOIN iszdta."BIKCM1" c ON TRIM(m2."CNOAM2") = TRIM(c."CNOCM1")
            LEFT JOIN LATERAL (
                SELECT "NARRT4" FROM iszdta."BIKRT4" 
                WHERE TRIM("CNORT4") = TRIM(m2."CNOAM2") AND "NARRT4" IS NOT NULL AND TRIM("NARRT4") != ''
                ORDER BY "IDTRT4" DESC LIMIT 1
            ) r4 ON true
            LEFT JOIN LATERAL (
                SELECT "TNMSV1" FROM iszdta."BIKSV1" 
                WHERE TRIM("CNOSV1") = TRIM(m2."CNOAM2") AND "TNMSV1" IS NOT NULL AND TRIM("TNMSV1") != ''
                ORDER BY "SDTSV1" DESC LIMIT 1
            ) s1 ON true
            WHERE CAST(m2."DNOAM2" AS TEXT) = :dno OR LPAD(CAST(m2."DNOAM2" AS TEXT), 6, '0') = LPAD(:dno, 6, '0')
            LIMIT 1
        """)
        header_row = db.execute(sql_header_m2, {"dno": doc_no.strip()}).mappings().first()

    if not header_row:
        raise HTTPException(status_code=404, detail=f"Invoice / Delivery Note {doc_no} not found")

    header = dict(header_row)
    header["doc_date_formatted"] = format_as400_date(header.get("IDTAM1"))
    header["due_date_formatted"] = format_as400_date(header.get("DDTAM1"))
    header["total_amount"] = float(header.get("AMTAM1") or 0.0)
    header["balance_amount"] = float(header.get("BALAM1") or 0.0)
    doc_code = str(header.get("DCDAM1") or "").strip()
    amt = float(header.get("AMTAM1") or 0.0)
    dno = str(header.get("DNOAM1") or "").upper()
    if doc_code == "115":
        header["doc_name"] = "ใบส่งสินค้า"
    elif doc_code == "175":
        header["doc_name"] = "ใบกำกับภาษี/ส่งของ"
    elif doc_code in ["151", "153", "154", "171", "172"] or amt < 0 or "CN" in dno:
        if doc_code == "151" or "PASCN" in dno:
            header["doc_name"] = "ใบลดหนี้ปรับปรุงราคา (Credit Note)"
        elif doc_code == "153" or "SVCRN" in dno:
            header["doc_name"] = "ใบลดหนี้รับคืนสินค้า/บริการ (Credit Note)"
        elif doc_code == "154":
            header["doc_name"] = "ใบลดหนี้ยกเลิกใบกำกับภาษี (Credit Note - Cancel)"
        else:
            header["doc_name"] = "ใบลดหนี้ (Credit Note)"
    elif doc_code in ["131", "133"] or "DN" in dno:
        header["doc_name"] = "ใบเพิ่มหนี้ (Debit Note)"
    elif doc_code == "125":
        header["doc_name"] = "ใบกำกับภาษีศูนย์บริการ"
    else:
        header["doc_name"] = f"เอกสารรหัส {doc_code}"

    # Query line items from BIKOM2
    sql_items = text("""
        SELECT 
            m2."SEQOM2" AS seq_no,
            TRIM(m2."PRDOM2") AS product_code,
            COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), NULLIF(TRIM(p."EN1PM1"), ''), TRIM(m2."PRDOM2")) AS product_name,
            COALESCE(m2."SQ1OM2", 0) AS shipped_qty,
            COALESCE(m2."UP1OM2", 0) AS unit_price,
            COALESCE(m2."SQ1OM2" * m2."UP1OM2", 0) AS total_amount,
            TRIM(m2."FWHOM2") AS warehouse,
            m2."RNOOM2" AS ref_order_no
        FROM iszdta."BIKOM2" m2
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(m2."PRDOM2") = TRIM(p."ITNPM1")
        WHERE CAST(m2."DNOOM2" AS TEXT) = :dno
        ORDER BY m2."SEQOM2" ASC
    """)
    items_rows = db.execute(sql_items, {"dno": doc_no.strip()}).mappings().fetchall()
    items = []
    for r in items_rows:
        it = dict(r)
        it["shipped_qty"] = float(it["shipped_qty"])
        it["unit_price"] = float(it["unit_price"])
        it["total_amount"] = float(it["total_amount"])
        items.append(it)

    # 1. Fallback: Query direct stock issue items from BIKST3 (ARM140C Direct Sales)
    if not items:
        clean_dno = "".join(filter(str.isdigit, doc_no)) or "0"
        sql_st3_items = text("""
            SELECT 
                st3."SEQST3" AS seq_no,
                TRIM(st3."PRDST3") AS product_code,
                COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), NULLIF(TRIM(p."EN1PM1"), ''), TRIM(st3."PRDST3")) AS product_name,
                COALESCE(st3."SQ1ST3", 1) AS shipped_qty,
                COALESCE(st3."UP1ST3", 0) AS unit_price,
                COALESCE(st3."SQ1ST3" * st3."UP1ST3", 0) AS total_amount,
                TRIM(st3."FWHST3") AS warehouse,
                st3."RNOST3" AS ref_order_no
            FROM iszdta."BIKST3" st3
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(st3."PRDST3") = TRIM(p."ITNPM1")
            WHERE CAST(st3."DNOST3" AS TEXT) = :dno_clean OR LPAD(CAST(st3."DNOST3" AS TEXT), 6, '0') = LPAD(:dno, 6, '0')
            ORDER BY st3."SEQST3" ASC
        """)
        st3_rows = db.execute(sql_st3_items, {"dno_clean": clean_dno, "dno": doc_no.strip()}).mappings().fetchall()
        for r in st3_rows:
            it = dict(r)
            it["shipped_qty"] = float(it["shipped_qty"])
            it["unit_price"] = float(it["unit_price"])
            it["total_amount"] = float(it["total_amount"])
            items.append(it)

    # 2. Fallback if no items in BIKOM2 or BIKST3 yet, check referenced SO (if numeric) or referenced invoice items
    if not items and header.get("ORDAM1"):
        ref_str = str(header["ORDAM1"]).strip()
        if ref_str.isdigit():
            ord_no = int(ref_str)
            sql_so_items = text("""
                SELECT 
                    ot."SEQOT1" AS seq_no,
                    TRIM(ot."PRDOT1") AS product_code,
                    COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), NULLIF(TRIM(p."EN1PM1"), ''), TRIM(ot."PRDOT1")) AS product_name,
                    COALESCE(ot."QO1OT1", 1) AS shipped_qty,
                    COALESCE(ot."UP1OT1", 0) AS unit_price,
                    COALESCE(ot."QO1OT1" * ot."UP1OT1", 0) AS total_amount,
                    TRIM(ot."WHSOT1") AS warehouse,
                    ot."ORDOT1" AS ref_order_no
                FROM iszdta."BIKOT1" ot
                LEFT JOIN iszdta."BIKPM1" p ON TRIM(ot."PRDOT1") = TRIM(p."ITNPM1")
                WHERE ot."ORDOT1" = :ord
                ORDER BY ot."SEQOT1" ASC
            """)
            fallback_rows = db.execute(sql_so_items, {"ord": ord_no}).mappings().fetchall()
            for r in fallback_rows:
                it = dict(r)
                it["shipped_qty"] = float(it["shipped_qty"])
                it["unit_price"] = float(it["unit_price"])
                it["total_amount"] = float(it["total_amount"])
                items.append(it)
        else:
            # Referenced tax invoice or delivery note
            clean_ref_num = "".join(filter(str.isdigit, ref_str)) or "0"
            sql_ref_items = text("""
                SELECT 
                    m2."SEQOM2" AS seq_no,
                    TRIM(m2."PRDOM2") AS product_code,
                    COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), NULLIF(TRIM(p."EN1PM1"), ''), TRIM(m2."PRDOM2")) AS product_name,
                    COALESCE(m2."SQ1OM2", 1) AS shipped_qty,
                    COALESCE(m2."UP1OM2", 0) AS unit_price,
                    COALESCE(m2."SQ1OM2" * m2."UP1OM2", 0) AS total_amount,
                    TRIM(m2."FWHOM2") AS warehouse,
                    m2."RNOOM2" AS ref_order_no
                FROM iszdta."BIKOM2" m2
                LEFT JOIN iszdta."BIKPM1" p ON TRIM(m2."PRDOM2") = TRIM(p."ITNPM1")
                WHERE CAST(m2."DNOOM2" AS TEXT) = :ref_clean
                ORDER BY m2."SEQOM2" ASC
            """)
            ref_rows = db.execute(sql_ref_items, {"ref_clean": clean_ref_num}).mappings().fetchall()
            for r in ref_rows:
                it = dict(r)
                it["shipped_qty"] = float(it["shipped_qty"])
                it["unit_price"] = float(it["unit_price"])
                it["total_amount"] = float(it["total_amount"])
                items.append(it)

    # 3. Fallback to single row matching total amount if still empty
    if not items:
        items.append({
            "seq_no": 1,
            "product_code": "GEN-SALES",
            "product_name": header.get("doc_name") or "สินค้าและบริการทั่วไป",
            "shipped_qty": 1.0,
            "unit_price": header["total_amount"],
            "total_amount": header["total_amount"],
            "warehouse": "MKS",
            "ref_order_no": header.get("ORDAM1"),
        })

    # Calculations
    subtotal = sum(i["total_amount"] for i in items)
    is_tax_doc = doc_code in ["175", "125"]
    vat_amt = round(subtotal * 0.07, 2) if is_tax_doc else 0.0
    net_total = subtotal + vat_amt if is_tax_doc else subtotal

    return {
        "header": header,
        "items": items,
        "subtotal": subtotal,
        "vat_amount": vat_amt,
        "net_total": net_total,
    }


# ─── 5.3 ARM130C & ARM140C: Create New Sales Invoice / Delivery Note ──────────
@router.post("/invoices")
def create_sales_invoice(req: CreateInvoiceRequest, db: Session = Depends(get_db)):
    """
    Create General Sales Tax Invoice or Delivery Note (ARM130C - referencing SO, ARM140C - direct sales)
    """
    doc_type = req.doc_type.strip()
    if doc_type not in ["115", "125", "175"]:
        doc_type = "175"

    # Generate document number if not provided
    doc_no = req.doc_no.strip() if req.doc_no else None
    if not doc_no:
        sql_max = text("""
            SELECT MAX(CAST(NULLIF(REGEXP_REPLACE("DNOAM1", '[^0-9]', '', 'g'), '') AS INTEGER))
            FROM iszdta."BIKAM1"
            WHERE TRIM("DCDAM1") = :dtype
        """)
        max_no = db.execute(sql_max, {"dtype": doc_type}).scalar() or 10020
        doc_no = str(max_no + 1).zfill(6)

    date_num = parse_date_to_as400_yymmdd(req.invoice_date)

    # Calculate due date
    try:
        inv_dt = datetime.datetime.strptime(str(date_num).zfill(6), "%y%m%d")
        due_dt = inv_dt + datetime.timedelta(days=req.credit_days)
        due_date_num = int(due_dt.strftime("%y%m%d"))
    except Exception:
        due_date_num = date_num

    # Calculate amounts
    subtotal = 0.0
    for it in req.items:
        subtotal += float(it.shipped_qty) * float(it.unit_price)

    has_vat = doc_type in ["175", "125"]
    vat_amount = round(subtotal * (req.vat_pct / 100.0), 2) if has_vat else 0.0
    total_amount = subtotal + vat_amount if has_vat else subtotal

    # 1. Insert Header BIKAM1
    sql_am1 = text("""
        INSERT INTO iszdta."BIKAM1" (
            "CMPAM1", "BRNAM1", "YARAM1", "CNOAM1", "DCDAM1", "DNOAM1", 
            "SEQAM1", "AMTAM1", "BALAM1", "IDTAM1", "DDTAM1", "CYTAM1", 
            "STSAM1", "DEPAM1", "CRTAM1", "ORDAM1"
        ) VALUES (
            :cmp, :brn, 26, :cno, :dcd, :dno,
            1, :amt, :amt, :idate, :ddate, 'THB',
            'A', :dep, :crt, :ord
        )
    """)
    db.execute(sql_am1, {
        "cmp": req.company_code[:2],
        "brn": req.branch_code[:2],
        "cno": req.customer_code[:10],
        "dcd": doc_type,
        "dno": doc_no,
        "amt": total_amount,
        "idate": date_num,
        "ddate": due_date_num,
        "dep": req.department_code[:2],
        "crt": req.credit_days,
        "ord": req.order_no,
    })

    # Numeric doc no for BIKOM2 and BIKST3
    try:
        doc_no_numeric = int("".join(filter(str.isdigit, doc_no)))
    except Exception:
        doc_no_numeric = 1

    # 2. Insert Items into BIKOM2 and BIKST3
    for idx, item in enumerate(req.items, start=1):
        # Insert BIKOM2 (Delivery ledger)
        sql_om2 = text("""
            INSERT INTO iszdta."BIKOM2" (
                "STSOM2", "YAROM2", "CMPOM2", "BRNOM2", "DCDOM2", "DNOOM2", 
                "SEQOM2", "IDTOM2", "RCDOM2", "RNOOM2", "RSQOM2", "RDTOM2", 
                "DEPOM2", "CNOOM2", "PRDOM2", "SQ1OM2", "UP1OM2", "FWHOM2", 
                "SPROM2", "VATOM2", "VPCOM2"
            ) VALUES (
                'A', 26, :cmp, :brn, :dcd, :dno,
                :seq, :idate, '101', :rno, :rsq, :idate,
                :dep, :cno, :prd, :sqty, :upr, :whs,
                :sp, :vat, :vp
            )
        """)
        db.execute(sql_om2, {
            "cmp": req.company_code[:2],
            "brn": req.branch_code[:2],
            "dcd": doc_type,
            "dno": doc_no_numeric,
            "seq": idx,
            "idate": date_num,
            "rno": item.order_no or req.order_no,
            "rsq": item.seq_no or idx,
            "dep": req.department_code[:2],
            "cno": req.customer_code[:10],
            "prd": item.product_code[:20],
            "sqty": item.shipped_qty,
            "upr": item.unit_price,
            "whs": (item.warehouse or "MKS")[:5],
            "sp": req.delivery_method[:1],
            "vat": "Y" if has_vat else "N",
            "vp": req.vat_pct if has_vat else 0.0,
        })

        # Insert BIKST3 (Direct sales / Stock movement ledger)
        sql_st3 = text("""
            INSERT INTO iszdta."BIKST3" (
                "STSST3", "YARST3", "CMPST3", "BRNST3", "DCDST3", "DNOST3", 
                "SEQST3", "IDTST3", "DEPST3", "CNOST3", "PRDST3", "SQ1ST3", 
                "UP1ST3", "FWHST3", "VATST3", "VPCST3", "VAMST3", "RNOST3"
            ) VALUES (
                'A', 26, :cmp, :brn, :dcd, :dno,
                :seq, :idate, :dep, :cno, :prd, :sqty,
                :upr, :whs, :vat, :vp, :vam, :rno
            )
        """)
        item_amt = float(item.shipped_qty) * float(item.unit_price)
        item_vat = round(item_amt * (req.vat_pct / 100.0), 2) if has_vat else 0.0
        db.execute(sql_st3, {
            "cmp": req.company_code[:2],
            "brn": req.branch_code[:2],
            "dcd": doc_type,
            "dno": doc_no_numeric,
            "seq": idx,
            "idate": date_num,
            "dep": req.department_code[:2],
            "cno": req.customer_code[:10],
            "prd": item.product_code[:20],
            "sqty": item.shipped_qty,
            "upr": item.unit_price,
            "whs": (item.warehouse or "MKS")[:5],
            "vat": "Y" if has_vat else "N",
            "vp": req.vat_pct if has_vat else 0.0,
            "vam": item_vat,
            "rno": item.order_no or req.order_no,
        })

        # Update remaining balance on BIKOT1 if order_no is present
        if item.order_no:
            sql_update_ot1 = text("""
                UPDATE iszdta."BIKOT1"
                SET "BO1OT1" = GREATEST(0, COALESCE("BO1OT1", 0) - :sqty)
                WHERE "ORDOT1" = :ord AND "SEQOT1" = :seq
            """)
            db.execute(sql_update_ot1, {
                "ord": item.order_no,
                "seq": item.seq_no or idx,
                "sqty": item.shipped_qty,
            })

    db.commit()

    doc_titles = {
        "115": "ใบส่งสินค้า",
        "125": "ใบกำกับภาษีขายสด",
        "175": "ใบกำกับภาษี/ส่งของ"
    }
    doc_label = doc_titles.get(doc_type, "ใบกำกับภาษี")

    return {
        "message": f"เปิดเอกสาร {doc_label} เลขที่ {doc_no} สำเร็จเรียบร้อย",
        "doc_no": doc_no,
        "doc_type": doc_type,
        "total_amount": total_amount,
    }


# ─── 5.4 ARM130C & ARM140C: Update Existing Sales Invoice / Delivery Note ─────
@router.put("/invoices/{doc_no}")
def update_sales_invoice(doc_no: str, req: UpdateInvoiceRequest, db: Session = Depends(get_db)):
    """
    Update General Sales Tax Invoice or Delivery Note (ARM130C / ARM140C)
    """
    sql_check = text("""
        SELECT * FROM iszdta."BIKAM1"
        WHERE TRIM("DNOAM1") = :dno
    """)
    existing = db.execute(sql_check, {"dno": doc_no.strip()}).mappings().first()
    if not existing:
        raise HTTPException(status_code=404, detail=f"Invoice {doc_no} not found")

    updates = []
    params: Dict[str, Any] = {"dno": doc_no.strip()}

    if req.customer_code is not None:
        updates.append('"CNOAM1" = :cno')
        params["cno"] = req.customer_code.strip()[:10]

    if req.department_code is not None:
        updates.append('"DEPAM1" = :dep')
        params["dep"] = req.department_code.strip()[:2]

    if req.credit_days is not None:
        updates.append('"CRTAM1" = :crt')
        params["crt"] = req.credit_days

    if req.status is not None:
        updates.append('"STSAM1" = :sts')
        params["sts"] = req.status.strip()[:1]

    if req.invoice_date is not None:
        date_num = parse_date_to_as400_yymmdd(req.invoice_date)
        updates.append('"IDTAM1" = :idate')
        params["idate"] = date_num

        crt = req.credit_days if req.credit_days is not None else (existing.get("CRTAM1") or 30)
        try:
            inv_dt = datetime.datetime.strptime(str(date_num).zfill(6), "%y%m%d")
            due_dt = inv_dt + datetime.timedelta(days=crt)
            params["ddate"] = int(due_dt.strftime("%y%m%d"))
            updates.append('"DDTAM1" = :ddate')
        except Exception:
            pass

    # If items are provided, recalculate total and update BIKOM2 & BIKST3
    if req.items is not None and len(req.items) > 0:
        doc_type = (existing.get("DCDAM1") or "175").strip()
        has_vat = doc_type in ["175", "125"]
        subtotal = sum(float(it.shipped_qty) * float(it.unit_price) for it in req.items)
        vat_amt = round(subtotal * 0.07, 2) if has_vat else 0.0
        total_amount = subtotal + vat_amt if has_vat else subtotal

        updates.append('"AMTAM1" = :amt')
        updates.append('"BALAM1" = :amt')
        params["amt"] = total_amount

        # Numeric doc no for BIKOM2 and BIKST3
        try:
            doc_no_numeric = int("".join(filter(str.isdigit, doc_no)))
        except Exception:
            doc_no_numeric = 1

        # Delete existing items for this invoice in BIKOM2 and BIKST3
        sql_del_om2 = text("""
            DELETE FROM iszdta."BIKOM2"
            WHERE "DNOOM2" = :dno_num
        """)
        db.execute(sql_del_om2, {"dno_num": doc_no_numeric})

        sql_del_st3 = text("""
            DELETE FROM iszdta."BIKST3"
            WHERE "DNOST3" = :dno_num
        """)
        db.execute(sql_del_st3, {"dno_num": doc_no_numeric})

        # Insert updated items
        idate = params.get("idate", existing.get("IDTAM1") or 260101)
        cno = params.get("cno", existing.get("CNOAM1") or "")
        dep = params.get("dep", existing.get("DEPAM1") or "62")
        cmp = existing.get("CMPAM1") or "99"
        brn = existing.get("BRNAM1") or "00"
        deliv_method = req.delivery_method or "L"

        for idx, item in enumerate(req.items, start=1):
            sql_om2 = text("""
                INSERT INTO iszdta."BIKOM2" (
                    "STSOM2", "YAROM2", "CMPOM2", "BRNOM2", "DCDOM2", "DNOOM2", 
                    "SEQOM2", "IDTOM2", "RCDOM2", "RNOOM2", "RSQOM2", "RDTOM2", 
                    "DEPOM2", "CNOOM2", "PRDOM2", "SQ1OM2", "UP1OM2", "FWHOM2", 
                    "SPROM2", "VATOM2", "VPCOM2"
                ) VALUES (
                    'A', 26, :cmp, :brn, :dcd, :dno,
                    :seq, :idate, '101', :rno, :rsq, :idate,
                    :dep, :cno, :prd, :sqty, :upr, :whs,
                    :sp, :vat, :vp
                )
            """)
            db.execute(sql_om2, {
                "cmp": cmp[:2],
                "brn": brn[:2],
                "dcd": doc_type,
                "dno": doc_no_numeric,
                "seq": idx,
                "idate": idate,
                "rno": item.order_no or 0,
                "rsq": item.seq_no or idx,
                "dep": dep[:2],
                "cno": cno[:10],
                "prd": item.product_code[:20],
                "sqty": item.shipped_qty,
                "upr": item.unit_price,
                "whs": (item.warehouse or "MKS")[:5],
                "sp": deliv_method[:1],
                "vat": "Y" if has_vat else "N",
                "vp": 7.0 if has_vat else 0.0,
            })

            sql_st3 = text("""
                INSERT INTO iszdta."BIKST3" (
                    "STSST3", "YARST3", "CMPST3", "BRNST3", "DCDST3", "DNOST3", 
                    "SEQST3", "IDTST3", "DEPST3", "CNOST3", "PRDST3", "SQ1ST3", 
                    "UP1ST3", "FWHST3", "VATST3", "VPCST3", "VAMST3", "RNOST3"
                ) VALUES (
                    'A', 26, :cmp, :brn, :dcd, :dno,
                    :seq, :idate, :dep, :cno, :prd, :sqty,
                    :upr, :whs, :vat, :vp, :vam, :rno
                )
            """)
            item_amt = float(item.shipped_qty) * float(item.unit_price)
            item_vat = round(item_amt * 0.07, 2) if has_vat else 0.0
            db.execute(sql_st3, {
                "cmp": cmp[:2],
                "brn": brn[:2],
                "dcd": doc_type,
                "dno": doc_no_numeric,
                "seq": idx,
                "idate": idate,
                "dep": dep[:2],
                "cno": cno[:10],
                "prd": item.product_code[:20],
                "sqty": item.shipped_qty,
                "upr": item.unit_price,
                "whs": (item.warehouse or "MKS")[:5],
                "vat": "Y" if has_vat else "N",
                "vp": 7.0 if has_vat else 0.0,
                "vam": item_vat,
                "rno": item.order_no or 0,
            })

    if updates:
        sql_update_am1 = text(f"""
            UPDATE iszdta."BIKAM1"
            SET {', '.join(updates)}
            WHERE TRIM("DNOAM1") = :dno
        """)
        db.execute(sql_update_am1, params)

    db.commit()

    return {
        "message": f"แก้ไขเอกสารเลขที่ {doc_no} สำเร็จเรียบร้อย",
        "doc_no": doc_no,
    }


# ─── 5.4 ARM150C: List Debit / Credit Notes ─────────────────────────────────
@router.get("/credit-notes")
def list_credit_notes(
    search: Optional[str] = Query(None, description="Search by Doc No, Customer, or Ref Invoice"),
    doc_type: Optional[str] = Query("ALL", description="ALL, CREDIT_ONLY, DEBIT_ONLY, RETURN"),
    date_from: Optional[str] = Query(None, description="Start date DD/MM/YY or YYYY-MM-DD"),
    date_to: Optional[str] = Query(None, description="End date DD/MM/YY or YYYY-MM-DD"),
    company_code: Optional[str] = Query("99", description="Company code"),
    branch_code: Optional[str] = Query("00", description="Branch code"),
    department_code: Optional[str] = Query(None, description="Department code"),
    limit: int = Query(200, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Credit Notes & Debit Notes from BIKAM2 & BIKAM1 (ARM150C / AS400 ARM150)
    """
    params: Dict[str, Any] = {
        "limit": limit,
        "offset": offset,
    }

    cond_m2 = []
    cond_m1 = []

    if date_from and date_from.strip():
        try:
            df_num = parse_date_to_as400_yymmdd(date_from)
            cond_m2.append('m2."DDTAM2" >= :df_num')
            cond_m1.append('m1."IDTAM1" >= :df_num')
            params["df_num"] = df_num
        except Exception:
            pass

    if date_to and date_to.strip():
        try:
            dt_num = parse_date_to_as400_yymmdd(date_to)
            cond_m2.append('m2."DDTAM2" <= :dt_num')
            cond_m1.append('m1."IDTAM1" <= :dt_num')
            params["dt_num"] = dt_num
        except Exception:
            pass

    if company_code:
        params["cmp"] = company_code.strip()
        cond_m2.append('TRIM(m2."CMPAM2") = :cmp')
        cond_m1.append('TRIM(m1."CMPAM1") = :cmp')

    if branch_code:
        params["brn"] = branch_code.strip()
        cond_m2.append('TRIM(m2."BRNAM2") = :brn')
        cond_m1.append('TRIM(m1."BRNAM1") = :brn')

    if department_code:
        params["dep"] = department_code.strip()
        cond_m2.append('TRIM(m2."DEPAM2") = :dep')
        cond_m1.append('TRIM(m1."DEPAM1") = :dep')

    where_m2 = ("WHERE " + " AND ".join(cond_m2)) if cond_m2 else ""
    where_m1_base = ("WHERE " + " AND ".join(cond_m1) + " AND ") if cond_m1 else "WHERE "
    where_m1 = (
        where_m1_base
        + "(m1.\"AMTAM1\" < 0 OR m1.\"DCDAM1\" IN ('151', '153', '154', '131', '133', '171', '172') OR m1.\"DNOAM1\" ILIKE '%CN%' OR m1.\"DNOAM1\" ILIKE '%DN%') "
        + 'AND NOT EXISTS (SELECT 1 FROM iszdta."BIKAM2" m2 WHERE CAST(m2."DNOAM2" AS TEXT) = TRIM(m1."DNOAM1") AND m2."CMPAM2" = m1."CMPAM1")'
    )

    where_clauses = []
    if doc_type and doc_type.upper() in ["CREDIT_ONLY", "RETURN"]:
        where_clauses.append("(u.action_type = 'C' OR u.doc_type_group = 'CREDIT_NOTE')")
    elif doc_type and doc_type.upper() == "DEBIT_ONLY":
        where_clauses.append("(u.action_type = 'D' OR u.doc_type_group = 'DEBIT_NOTE')")

    if search:
        s = f"%{search.strip()}%"
        params["s"] = s
        where_clauses.append("""
            (u.doc_no ILIKE :s 
             OR u.customer_code ILIKE :s 
             OR u.ref_doc_no ILIKE :s 
             OR c."TNMCM1" ILIKE :s 
             OR r4."NARRT4" ILIKE :s 
             OR s1."TNMSV1" ILIKE :s)
        """)

    filter_sql = (" AND " + " AND ".join(where_clauses)) if where_clauses else ""

    sql = f"""
    WITH unified_cn AS (
        -- 1. BIKAM2 (Voucher / Credit Note references to sales invoices)
        SELECT 
            CAST(m2."DNOAM2" AS TEXT) AS doc_no,
            TRIM(m2."DCDAM2") AS doc_code,
            CASE 
                WHEN m2."ATPAM2" = 'D' OR m2."DCDAM2" IN ('131', '133') THEN 'DEBIT_NOTE'
                ELSE 'CREDIT_NOTE'
            END AS doc_type_group,
            CASE 
                WHEN m2."DCDAM2" = '151' THEN 'ใบลดหนี้ปรับปรุงราคา (Credit Note)'
                WHEN m2."DCDAM2" = '153' THEN 'ใบลดหนี้รับคืนสินค้า/บริการ (Credit Note)'
                WHEN m2."DCDAM2" = '154' THEN 'ใบลดหนี้ยกเลิกใบกำกับภาษี'
                WHEN m2."DCDAM2" IN ('131', '133') THEN 'ใบเพิ่มหนี้ (Debit Note)'
                WHEN m2."DCDAM2" = '171' THEN 'ใบลดหนี้/รับคืนอ้างอิงใบส่งของ (Credit Note)'
                ELSE 'ใบลดหนี้ (Credit Note)'
            END AS doc_name,
            m2."IDTAM2" AS doc_date_num,
            COALESCE(m2."DDTAM2", m2."IDTAM2") AS due_date_num,
            TRIM(m2."CNOAM2") AS customer_code,
            TRIM(COALESCE(m2."RDNAM2", '')) AS ref_doc_no,
            TRIM(COALESCE(m2."RDCAM2", '')) AS ref_doc_code,
            TRIM(COALESCE(m2."DEPAM2", '62')) AS department_code,
            TRIM(m2."CMPAM2") AS company_code,
            TRIM(m2."BRNAM2") AS branch_code,
            ABS(COALESCE(m2."AMTAM2", 0)) AS total_amount,
            0.0 AS balance_amount,
            COALESCE(m2."ATPAM2", 'C') AS action_type,
            'A' AS status,
            TRIM(COALESCE(m2."SERAM2", '')) AS notes
        FROM iszdta."BIKAM2" m2
        {where_m2}

        UNION ALL

        -- 2. BIKAM1 (Credit Notes / Debit Notes directly recorded in AR Master)
        SELECT 
            TRIM(m1."DNOAM1") AS doc_no,
            TRIM(m1."DCDAM1") AS doc_code,
            CASE 
                WHEN m1."DCDAM1" IN ('131', '133') OR m1."DNOAM1" ILIKE '%DN%' THEN 'DEBIT_NOTE'
                ELSE 'CREDIT_NOTE'
            END AS doc_type_group,
            CASE 
                WHEN m1."DCDAM1" = '151' OR m1."DNOAM1" ILIKE '%PASCN%' THEN 'ใบลดหนี้ปรับปรุงราคา (Credit Note)'
                WHEN m1."DCDAM1" = '153' OR m1."DNOAM1" ILIKE '%SVCRN%' THEN 'ใบลดหนี้รับคืนสินค้า/บริการ (Credit Note)'
                WHEN m1."DCDAM1" = '154' THEN 'ใบลดหนี้ยกเลิกใบกำกับภาษี'
                WHEN m1."DCDAM1" IN ('131', '133') OR m1."DNOAM1" ILIKE '%DN%' THEN 'ใบเพิ่มหนี้ (Debit Note)'
                ELSE 'ใบลดหนี้ (Credit Note)'
            END AS doc_name,
            m1."IDTAM1" AS doc_date_num,
            COALESCE(m1."DDTAM1", m1."IDTAM1") AS due_date_num,
            TRIM(m1."CNOAM1") AS customer_code,
            TRIM(COALESCE(m1."SERAM1", '')) AS ref_doc_no,
            '' AS ref_doc_code,
            TRIM(COALESCE(m1."DEPAM1", '62')) AS department_code,
            TRIM(m1."CMPAM1") AS company_code,
            TRIM(m1."BRNAM1") AS branch_code,
            ABS(COALESCE(m1."AMTAM1", 0)) AS total_amount,
            ABS(COALESCE(m1."BALAM1", 0)) AS balance_amount,
            CASE 
                WHEN m1."DCDAM1" IN ('131', '133') OR m1."DNOAM1" ILIKE '%DN%' THEN 'D'
                ELSE 'C'
            END AS action_type,
            COALESCE(m1."STSAM1", 'A') AS status,
            TRIM(COALESCE(m1."SERAM1", '')) AS notes
        FROM iszdta."BIKAM1" m1
        {where_m1}
    )
    SELECT 
        u.*,
        COALESCE(
            NULLIF(TRIM(c."TNMCM1"), ''),
            NULLIF(TRIM(SUBSTRING(r4."NARRT4" FROM '(นาย.*|นางสาว.*|น\\.ส\\..*|นาง.*|บจก\\..*|บริษัท.*|หจก\\..*|MR\\..*|MS\\..*)')), ''),
            NULLIF(TRIM(r4."NARRT4"), ''),
            NULLIF(TRIM(s1."TNMSV1"), ''),
            u.customer_code
        ) AS customer_name
    FROM unified_cn u
    LEFT JOIN iszdta."BIKCM1" c ON u.customer_code = TRIM(c."CNOCM1")
    LEFT JOIN LATERAL (
        SELECT "NARRT4" FROM iszdta."BIKRT4" 
        WHERE TRIM("CNORT4") = u.customer_code AND "NARRT4" IS NOT NULL AND TRIM("NARRT4") != ''
        ORDER BY "IDTRT4" DESC LIMIT 1
    ) r4 ON true
    LEFT JOIN LATERAL (
        SELECT "TNMSV1" FROM iszdta."BIKSV1" 
        WHERE TRIM("CNOSV1") = u.customer_code AND "TNMSV1" IS NOT NULL AND TRIM("TNMSV1") != ''
        ORDER BY "SDTSV1" DESC LIMIT 1
    ) s1 ON true
    WHERE 1=1 {filter_sql}
    ORDER BY u.doc_date_num DESC, u.doc_no DESC
    LIMIT :limit OFFSET :offset
    """

    rows = db.execute(text(sql), params).mappings().fetchall()

    items = []
    for r in rows:
        items.append({
            "status": r["status"] or "A",
            "doc_code": r["doc_code"],
            "doc_no": r["doc_no"],
            "doc_date": int(r["doc_date_num"] or 0),
            "due_date": int(r["due_date_num"] or 0),
            "customer_code": r["customer_code"],
            "customer_name": r["customer_name"] or r["customer_code"],
            "total_amount": float(r["total_amount"] or 0.0),
            "balance_amount": float(r["balance_amount"] or 0.0),
            "department_code": r["department_code"],
            "currency_code": "THB",
            "doc_date_formatted": format_as400_date(r["doc_date_num"]),
            "due_date_formatted": format_as400_date(r["due_date_num"]),
            "doc_name": r["doc_name"],
            "ref_doc_no": r["ref_doc_no"],
            "ref_doc_code": r["ref_doc_code"],
            "action_type": r["action_type"],
            "notes": r["notes"],
        })

    return {
        "items": items,
        "total": len(items),
        "limit": limit,
        "offset": offset,
    }


# ─── 5.5 ARM150C: Create Debit / Credit Note ─────────────────────────────────
@router.post("/credit-notes")
def create_credit_note(
    req: CreateCreditNoteRequest,
    db: Session = Depends(get_db),
):
    """
    Create Debit / Credit Note by Sales Invoice (ARM150C / AS400 ARM150 - BIKAM1 & BIKAM2)
    """
    if not req.customer_code:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสลูกค้า")

    if not req.items or len(req.items) == 0:
        raise HTTPException(status_code=400, detail="กรุณาระบุรายการสินค้าอย่างน้อย 1 รายการ")

    # Combine doc_type and action to 3-digit AS/400 code (e.g. 153, 151, 154, 131, 133)
    dtype = (req.doc_type or "15").strip()
    action = (req.action or "3").strip()
    doc_code = f"{dtype}{action}"

    # Auto generate doc_no if not provided
    doc_no = req.doc_no.strip() if req.doc_no else None
    if not doc_no:
        prefix = "CN26" if dtype == "15" else "DN26"
        sql_max = text("""
            SELECT MAX(CAST(NULLIF(REGEXP_REPLACE("DNOAM1", '[^0-9]', '', 'g'), '') AS INTEGER))
            FROM iszdta."BIKAM1"
            WHERE TRIM("DCDAM1") = :dcd OR "DNOAM1" LIKE :pfx
        """)
        max_num = db.execute(sql_max, {"dcd": doc_code, "pfx": f"{prefix}%"}).scalar() or 26000000
        doc_no = f"{prefix}{str(max_num + 1)[-4:]}"

    date_num = parse_date_to_as400_yymmdd(req.process_date)

    # Calculate due date
    try:
        inv_dt = datetime.datetime.strptime(str(date_num).zfill(6), "%y%m%d")
        due_dt = inv_dt + datetime.timedelta(days=req.credit_days)
        due_date_num = int(due_dt.strftime("%y%m%d"))
    except Exception:
        due_date_num = date_num

    # Calculate line items and totals
    subtotal = 0.0
    for it in req.items:
        amt = float(it.adjust_amount) if it.adjust_amount and float(it.adjust_amount) > 0 else (float(it.return_qty or 1.0) * float(it.unit_price or 0.0))
        subtotal += amt

    has_vat = req.vat_status == "Y"
    if has_vat:
        if req.vat_type == "I":
            vat_amount = round(subtotal * (req.vat_pct / (100.0 + req.vat_pct)), 2)
            pre_vat = subtotal - vat_amount
            total_net = subtotal
        else:
            vat_amount = round(subtotal * (req.vat_pct / 100.0), 2)
            pre_vat = subtotal
            total_net = subtotal + vat_amount
    else:
        vat_amount = 0.0
        pre_vat = subtotal
        total_net = subtotal

    # For Credit Note (15), amount in BIKAM1 is negative AS/400 standard (Z-SUB)
    is_credit_note = dtype == "15"
    signed_amt = -abs(total_net) if is_credit_note else abs(total_net)

    full_notes = " ".join(filter(None, [req.note1, req.note2, req.note3])).strip()

    # 1. Insert Header BIKAM1
    sql_am1 = text("""
        INSERT INTO iszdta."BIKAM1" (
            "CMPAM1", "BRNAM1", "YARAM1", "CNOAM1", "DCDAM1", "DNOAM1", 
            "SEQAM1", "AMTAM1", "BALAM1", "IDTAM1", "DDTAM1", "CYTAM1", 
            "STSAM1", "DEPAM1", "CRTAM1", "ORDAM1", "SERAM1"
        ) VALUES (
            :cmp, :brn, 26, :cno, :dcd, :dno,
            1, :amt, :bal, :idate, :ddate, 'THB',
            'A', :dep, :crt, 0, :ref_doc
        )
    """)
    db.execute(sql_am1, {
        "cmp": req.company_code[:2],
        "brn": req.branch_code[:2],
        "cno": req.customer_code[:10],
        "dcd": doc_code,
        "dno": doc_no,
        "amt": signed_amt,
        "bal": signed_amt,
        "idate": date_num,
        "ddate": due_date_num,
        "dep": req.department_code[:2],
        "crt": req.credit_days,
        "ref_doc": (req.ref_doc_no or full_notes or "")[:20],
    })

    # Numeric doc no for BIKOM2 and BIKST3
    try:
        doc_no_numeric = int("".join(filter(str.isdigit, doc_no)))
    except Exception:
        doc_no_numeric = 1

    # 2. Insert Items into BIKOM2 and BIKST3
    for idx, item in enumerate(req.items, start=1):
        item_qty = float(item.return_qty or 1.0)
        item_upr = float(item.unit_price or 0.0)
        item_amt = float(item.adjust_amount) if item.adjust_amount and float(item.adjust_amount) > 0 else (item_qty * item_upr)
        item_vat = round(item_amt * (req.vat_pct / 100.0), 2) if has_vat else 0.0

        sql_om2 = text("""
            INSERT INTO iszdta."BIKOM2" (
                "STSOM2", "YAROM2", "CMPOM2", "BRNOM2", "DCDOM2", "DNOOM2", 
                "SEQOM2", "IDTOM2", "RCDOM2", "RNOOM2", "RSQOM2", "RDTOM2", 
                "DEPOM2", "CNOOM2", "PRDOM2", "SQ1OM2", "UP1OM2", "FWHOM2", 
                "SPROM2", "VATOM2", "VPCOM2"
            ) VALUES (
                'A', 26, :cmp, :brn, :dcd, :dno,
                :seq, :idate, '101', :rno, :rsq, :idate,
                :dep, :cno, :prd, :sqty, :upr, :whs,
                'L', :vat, :vp
            )
        """)
        db.execute(sql_om2, {
            "cmp": req.company_code[:2],
            "brn": req.branch_code[:2],
            "dcd": doc_code,
            "dno": doc_no_numeric,
            "seq": idx,
            "idate": date_num,
            "rno": int("".join(filter(str.isdigit, req.ref_doc_no or "0")) or 0),
            "rsq": item.seq_no or idx,
            "dep": req.department_code[:2],
            "cno": req.customer_code[:10],
            "prd": item.product_code[:20],
            "sqty": item_qty,
            "upr": item_upr,
            "whs": (item.warehouse or req.warehouse or "MKS")[:5],
            "vat": "Y" if has_vat else "N",
            "vp": req.vat_pct if has_vat else 0.0,
        })

        sql_st3 = text("""
            INSERT INTO iszdta."BIKST3" (
                "STSST3", "YARST3", "CMPST3", "BRNST3", "DCDST3", "DNOST3", 
                "SEQST3", "IDTST3", "DEPST3", "CNOST3", "PRDST3", "SQ1ST3", 
                "UP1ST3", "FWHST3", "VATST3", "VPCST3", "VAMST3", "RNOST3"
            ) VALUES (
                'A', 26, :cmp, :brn, :dcd, :dno,
                :seq, :idate, :dep, :cno, :prd, :sqty,
                :upr, :whs, :vat, :vp, :vam, :rno
            )
        """)
        db.execute(sql_st3, {
            "cmp": req.company_code[:2],
            "brn": req.branch_code[:2],
            "dcd": doc_code,
            "dno": doc_no_numeric,
            "seq": idx,
            "idate": date_num,
            "dep": req.department_code[:2],
            "cno": req.customer_code[:10],
            "prd": item.product_code[:20],
            "sqty": item_qty,
            "upr": item_upr,
            "whs": (item.warehouse or req.warehouse or "MKS")[:5],
            "vat": "Y" if has_vat else "N",
            "vp": req.vat_pct if has_vat else 0.0,
            "vam": item_vat,
            "rno": int("".join(filter(str.isdigit, req.ref_doc_no or "0")) or 0),
        })

    # 3. If referenced sales invoice provided, insert into BIKAM2 and offset balance
    if req.ref_doc_no:
        try:
            sql_am2 = text("""
                INSERT INTO iszdta."BIKAM2" (
                    "CMPAM2", "BRNAM2", "YARAM2", "RDCAM2", "RDNAM2", "RSQAM2",
                    "CNOAM2", "RDTAM2", "IDTAM2", "DCDAM2", "DNOAM2", "SEQAM2",
                    "AMTAM2", "ACYAM2", "STSAM2", "ATPAM2", "DEPAM2", "SERAM2"
                ) VALUES (
                    :cmp, :brn, 26, '101', :rdn, 1,
                    :cno, :idate, :idate, :dcd, :dno_num, 1,
                    :amt, :amt, 'A', :atp, :dep, :note
                )
            """)
            db.execute(sql_am2, {
                "cmp": req.company_code[:2],
                "brn": req.branch_code[:2],
                "rdn": req.ref_doc_no[:15],
                "cno": req.customer_code[:10],
                "idate": date_num,
                "dcd": doc_code,
                "dno_num": doc_no_numeric,
                "amt": abs(total_net),
                "atp": 'C' if is_credit_note else 'D',
                "dep": req.department_code[:2],
                "note": full_notes[:20],
            })
        except Exception as e_am2:
            print("Note: BIKAM2 insertion skipped:", e_am2)

        if is_credit_note:
            sql_offset = text("""
                UPDATE iszdta."BIKAM1"
                SET "BALAM1" = GREATEST(0, "BALAM1" - :adj)
                WHERE TRIM("DNOAM1") = :ref_doc
            """)
            db.execute(sql_offset, {"adj": total_net, "ref_doc": req.ref_doc_no.strip()})

    db.commit()

    return {
        "message": f"บันทึก{'ใบลดหนี้' if is_credit_note else 'ใบเพิ่มหนี้'}เลขที่ {doc_no} สำเร็จเรียบร้อย",
        "doc_no": doc_no,
        "doc_code": doc_code,
        "total_amount": round(total_net, 2),
        "signed_amount": round(signed_amt, 2),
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
             OR c."TNMCM1" ILIKE :s
             OR s.tnm ILIKE :s)
        """)
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f"""
        SELECT COUNT(*)
        FROM iszdta."BIKOM2" m2
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(m2."CNOOM2") = TRIM(c."CNOCM1")
        LEFT JOIN (
            SELECT DISTINCT ON (TRIM("CNOSV1")) TRIM("CNOSV1") AS cno, TRIM("TNMSV1") AS tnm
            FROM iszdta."BIKSV1"
            WHERE "TNMSV1" IS NOT NULL AND TRIM("TNMSV1") != ''
        ) s ON TRIM(m2."CNOOM2") = s.cno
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
            COALESCE(NULLIF(TRIM(c."TNMCM1"), ''), s.tnm, TRIM(m2."CNOOM2")) AS customer_name,
            TRIM(m2."PRDOM2") AS product_code,
            COALESCE(TRIM(p."TN1PM1"), TRIM(m2."PRDOM2")) AS product_name,
            COALESCE(m2."SQ1OM2", 0) AS shipped_qty,
            COALESCE(m2."UP1OM2", 0) AS unit_price,
            (COALESCE(m2."SQ1OM2", 0) * COALESCE(m2."UP1OM2", 0)) AS total_amount,
            TRIM(m2."FWHOM2") AS warehouse,
            TRIM(m2."SPROM2") AS delivery_method
        FROM iszdta."BIKOM2" m2
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(m2."CNOOM2") = TRIM(c."CNOCM1")
        LEFT JOIN (
            SELECT DISTINCT ON (TRIM("CNOSV1")) TRIM("CNOSV1") AS cno, TRIM("TNMSV1") AS tnm
            FROM iszdta."BIKSV1"
            WHERE "TNMSV1" IS NOT NULL AND TRIM("TNMSV1") != ''
        ) s ON TRIM(m2."CNOOM2") = s.cno
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(m2."PRDOM2") = TRIM(p."ITNPM1")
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
            COALESCE(NULLIF(TRIM(c."TNMCM1"), ''), s.tnm, TRIM(o."CNOOM1")) AS customer_name,
            COALESCE(SUM(ot."QO1OT1"), 0) AS order_qty,
            MAX(COALESCE(ot."UP1OT1", 0)) AS unit_price,
            COALESCE(SUM(ot."QO1OT1" * ot."UP1OT1"), 0) AS revenue_amount,
            COALESCE(SUM(ot."QO1OT1" * (ot."UP1OT1" * 0.78)), 0) AS estimated_cost,
            COALESCE(SUM(ot."QO1OT1" * (ot."UP1OT1" * 0.22)), 0) AS gross_profit,
            22.0 AS profit_margin_pct
        FROM iszdta."BIKOM1" o
        LEFT JOIN iszdta."BIKOT1" ot ON o."ORDOM1" = ot."ORDOT1"
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(o."CNOOM1") = TRIM(c."CNOCM1")
        LEFT JOIN (
            SELECT DISTINCT ON (TRIM("CNOSV1")) TRIM("CNOSV1") AS cno, TRIM("TNMSV1") AS tnm
            FROM iszdta."BIKSV1"
            WHERE "TNMSV1" IS NOT NULL AND TRIM("TNMSV1") != ''
        ) s ON TRIM(o."CNOOM1") = s.cno
        GROUP BY o."ORDOM1", o."ODTOM1", o."CNOOM1", c."TNMCM1", s.tnm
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
        item["order_qty"] = int(item.get("order_qty", 0))
        item["unit_price"] = float(item.get("unit_price", 0.0))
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

@router.get("/arp110c/status")
def get_arp110c_status(
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    db: Session = Depends(get_db)
):
    """
    Get ARP110C status: counts of pending BIKST3 transactions and processed BIKSM1 master records
    """
    sql_pending = text("""
        SELECT 
            COUNT(*), 
            COALESCE(SUM(COALESCE("SQ1ST3", 1) * COALESCE("UP1ST3", 0)), 0)
        FROM iszdta."BIKST3"
        WHERE "CMPST3" = :cmp 
          AND ("CNVST3" IS NULL OR "CNVST3" != 'Y')
    """)
    p_cnt, p_amt = db.execute(sql_pending, {"cmp": company_code}).first() or (0, 0)

    sql_processed = text("""
        SELECT 
            COUNT(*),
            COALESCE(SUM(
                COALESCE("S01SM1", 0) + COALESCE("S02SM1", 0) + COALESCE("S03SM1", 0) + 
                COALESCE("S04SM1", 0) + COALESCE("S05SM1", 0) + COALESCE("S06SM1", 0) + 
                COALESCE("S07SM1", 0) + COALESCE("S08SM1", 0) + COALESCE("S09SM1", 0) + 
                COALESCE("S10SM1", 0) + COALESCE("S11SM1", 0) + COALESCE("S12SM1", 0)
            ), 0)
        FROM iszdta."BIKSM1"
        WHERE "CMPSM1" = :cmp
    """)
    try:
        proc_cnt, proc_amt = db.execute(sql_processed, {"cmp": company_code}).first() or (0, 0)
    except Exception:
        proc_cnt, proc_amt = 0, 0

    return {
        "pending_count": int(p_cnt),
        "pending_amount": float(p_amt),
        "processed_count": int(proc_cnt),
        "processed_amount": float(proc_amt),
        "last_processed_date": "26/01/26",
        "company_code": company_code,
        "company_name": "บ.ระยองอีซูซุเซลส์ จก.",
        "branch_code": branch_code,
        "branch_name": "สำนักงานใหญ่",
        "status_code": "READY" if p_cnt > 0 else "UP_TO_DATE",
        "status_text": "พร้อมประมวลผลนำส่งข้อมูล" if p_cnt > 0 else "ข้อมูลเป็นปัจจุบันแล้ว",
    }


@router.get("/arp110c/pending")
def get_arp110c_pending(
    company_code: str = Query("99"),
    branch_code: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db)
):
    """
    Get pending sales transactions from BIKST3 ready for sales analysis posting
    """
    query_str = """
    SELECT 
        s."CMPST3" as company_code,
        s."BRNST3" as branch_code,
        s."YARST3" as fiscal_year,
        s."DNOST3" as doc_no,
        s."DCDST3" as doc_code,
        s."SEQST3" as seq_no,
        s."IDTST3" as doc_date_raw,
        s."CNOST3" as customer_code,
        COALESCE(TRIM(c."TNMCM1"), TRIM(s."CNOST3")) as customer_name,
        TRIM(s."PRDST3") as product_code,
        COALESCE(TRIM(p."TN1PM1"), TRIM(s."PRDST3")) as product_name,
        TRIM(s."SERST3") as chassis_no,
        COALESCE(s."SQ1ST3", 0) as qty,
        COALESCE(s."UP1ST3", 0) as unit_price,
        (COALESCE(s."SQ1ST3", 0) * COALESCE(s."UP1ST3", 0)) as total_amount,
        COALESCE(s."UC1ST3", 0) as unit_cost,
        (COALESCE(s."SQ1ST3", 0) * COALESCE(s."UC1ST3", 0)) as total_cost,
        COALESCE(s."CNVST3", 'P') as transfer_status
    FROM iszdta."BIKST3" s
    LEFT JOIN iszdta."BIKCM1" c ON TRIM(c."CNOCM1") = TRIM(s."CNOST3")
    LEFT JOIN iszdta."BIKPM1" p ON TRIM(p."ITNPM1") = TRIM(s."PRDST3")
    WHERE s."CMPST3" = :cmp
      AND (s."CNVST3" IS NULL OR s."CNVST3" != 'Y')
    """
    params = {"cmp": company_code}
    if branch_code and branch_code != "ALL":
        query_str += ' AND s."BRNST3" = :brn'
        params["brn"] = branch_code

    if search:
        query_str += """ AND (
            CAST(s."DNOST3" AS TEXT) LIKE :srch
            OR s."CNOST3" LIKE :srch
            OR c."TNMCM1" ILIKE :srch
            OR s."PRDST3" ILIKE :srch
            OR p."TN1PM1" ILIKE :srch
            OR s."SERST3" ILIKE :srch
        )"""
        params["srch"] = f"%{search.strip()}%"

    query_str += ' ORDER BY s."DNOST3" ASC, s."SEQST3" ASC'

    rows = db.execute(text(query_str), params).mappings().all()
    items = []
    tot_amt = 0
    for r in rows:
        d = dict(r)
        raw = d.get("doc_date_raw")
        if raw:
            raw_s = str(int(raw)).zfill(6)
            yy, mm, dd = raw_s[:2], raw_s[2:4], raw_s[4:6]
            d["doc_date_formatted"] = f"{dd}/{mm}/{yy}"
        else:
            d["doc_date_formatted"] = "-"
        d["doc_no"] = int(d["doc_no"])
        d["fiscal_year"] = int(d["fiscal_year"]) if d["fiscal_year"] is not None else 26
        d["qty"] = float(d["qty"])
        d["unit_price"] = float(d["unit_price"])
        d["total_amount"] = float(d["total_amount"])
        d["unit_cost"] = float(d["unit_cost"])
        d["total_cost"] = float(d["total_cost"])
        d["key"] = f"{d['company_code']}-{d['branch_code']}-{d['doc_no']}-{d['seq_no']}"
        tot_amt += d["total_amount"]
        items.append(d)

    return {
        "items": items,
        "total": len(items),
        "total_amount": round(tot_amt, 2)
    }


@router.get("/arp110c/processed")
def get_arp110c_processed(
    company_code: str = Query("99"),
    branch_code: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(50),
    offset: int = Query(0),
    db: Session = Depends(get_db)
):
    """
    Get processed sales analysis records from BIKSM1
    """
    query_str = """
    SELECT 
        m."CMPSM1" as company_code,
        m."BRNSM1" as branch_code,
        m."YARSM1" as fiscal_year,
        m."CRMSM1" as latest_month,
        TRIM(m."CNOSM1") as customer_code,
        COALESCE(TRIM(c."TNMCM1"), TRIM(m."CNOSM1")) as customer_name,
        TRIM(m."ITNSM1") as product_code,
        COALESCE(TRIM(p."TN1PM1"), TRIM(m."ITNSM1")) as product_name,
        TRIM(m."SERSM1") as chassis_no,
        COALESCE(
            COALESCE(m."Q01SM1", 0) + COALESCE(m."Q02SM1", 0) + COALESCE(m."Q03SM1", 0) + 
            COALESCE(m."Q04SM1", 0) + COALESCE(m."Q05SM1", 0) + COALESCE(m."Q06SM1", 0) + 
            COALESCE(m."Q07SM1", 0) + COALESCE(m."Q08SM1", 0) + COALESCE(m."Q09SM1", 0) + 
            COALESCE(m."Q10SM1", 0) + COALESCE(m."Q11SM1", 0) + COALESCE(m."Q12SM1", 0), 0
        ) as total_qty,
        COALESCE(
            COALESCE(m."S01SM1", 0) + COALESCE(m."S02SM1", 0) + COALESCE(m."S03SM1", 0) + 
            COALESCE(m."S04SM1", 0) + COALESCE(m."S05SM1", 0) + COALESCE(m."S06SM1", 0) + 
            COALESCE(m."S07SM1", 0) + COALESCE(m."S08SM1", 0) + COALESCE(m."S09SM1", 0) + 
            COALESCE(m."S10SM1", 0) + COALESCE(m."S11SM1", 0) + COALESCE(m."S12SM1", 0), 0
        ) as total_sales,
        COALESCE(
            COALESCE(m."T01SM1", 0) + COALESCE(m."T02SM1", 0) + COALESCE(m."T03SM1", 0) + 
            COALESCE(m."T04SM1", 0) + COALESCE(m."T05SM1", 0) + COALESCE(m."T06SM1", 0) + 
            COALESCE(m."T07SM1", 0) + COALESCE(m."T08SM1", 0) + COALESCE(m."T09SM1", 0) + 
            COALESCE(m."T10SM1", 0) + COALESCE(m."T11SM1", 0) + COALESCE(m."T12SM1", 0), 0
        ) as total_cost,
        m."STSSM1" as status
    FROM iszdta."BIKSM1" m
    LEFT JOIN iszdta."BIKCM1" c ON TRIM(c."CNOCM1") = TRIM(m."CNOSM1")
    LEFT JOIN iszdta."BIKPM1" p ON TRIM(p."ITNPM1") = TRIM(m."ITNSM1")
    WHERE m."CMPSM1" = :cmp
    """
    params = {"cmp": company_code}
    if branch_code and branch_code != "ALL":
        query_str += ' AND m."BRNSM1" = :brn'
        params["brn"] = branch_code

    if search:
        query_str += """ AND (
            m."CNOSM1" LIKE :srch
            OR c."TNMCM1" ILIKE :srch
            OR m."ITNSM1" ILIKE :srch
            OR p."TN1PM1" ILIKE :srch
            OR m."SERSM1" ILIKE :srch
        )"""
        params["srch"] = f"%{search.strip()}%"

    query_str += ' ORDER BY m."ITNSM1" ASC, m."CNOSM1" ASC'

    rows = db.execute(text(query_str), params).mappings().all()
    items = []
    tot_amt = 0
    for r in rows:
        d = dict(r)
        d["total_qty"] = float(d["total_qty"])
        d["total_sales"] = float(d["total_sales"])
        d["total_cost"] = float(d["total_cost"])
        d["gross_profit"] = round(d["total_sales"] - d["total_cost"], 2)
        tot_amt += d["total_sales"]
        items.append(d)

    return {
        "items": items[offset : offset + limit],
        "total": len(items),
        "total_amount": round(tot_amt, 2)
    }


@router.post("/process-sales-to-analysis")
@router.post("/arp110c/execute")
def execute_arp110c_batch(req: BatchProcessRequest, db: Session = Depends(get_db)):
    """
    Execute ARP110C: Post Sales Transactions from BIKST3 to Sales Analysis BIKSM1
    """
    company_code = req.company_code or "99"
    branch_code = req.branch_code or "00"

    # Select all pending records from BIKST3
    sql_st3 = text("""
        SELECT *
        FROM iszdta."BIKST3"
        WHERE "CMPST3" = :cmp
          AND ("CNVST3" IS NULL OR "CNVST3" != 'Y')
    """)
    pending_records = db.execute(sql_st3, {"cmp": company_code}).mappings().all()
    count = len(pending_records)
    total_sales = 0

    for rec in pending_records:
        yy = int(rec.get("YARST3") or 26)
        raw_date = str(int(rec.get("IDTST3") or 260101)).zfill(6)
        mm = int(raw_date[2:4])
        qty = float(rec.get("SQ1ST3") or 1)
        up = float(rec.get("UP1ST3") or 0)
        uc = float(rec.get("UC1ST3") or 0)
        sales = qty * up
        cost = qty * uc
        total_sales += sales

        q_col = f"Q{mm:02d}SM1"
        s_col = f"S{mm:02d}SM1"
        t_col = f"T{mm:02d}SM1"

        # Check if record exists in BIKSM1
        sql_check = text("""
            SELECT "CMPSM1" FROM iszdta."BIKSM1"
            WHERE "CMPSM1" = :cmp AND "BRNSM1" = :brn AND TRIM("CNOSM1") = :cno
              AND TRIM("ITNSM1") = :itn AND TRIM("SERSM1") = :ser AND "YARSM1" = :yy
        """)
        exists = db.execute(sql_check, {
            "cmp": rec["CMPST3"],
            "brn": rec["BRNST3"],
            "cno": (rec.get("CNOST3") or "").strip(),
            "itn": (rec.get("PRDST3") or "").strip(),
            "ser": (rec.get("SERST3") or "").strip(),
            "yy": yy,
        }).scalar()

        if exists:
            sql_upd = text(f"""
                UPDATE iszdta."BIKSM1"
                SET "{q_col}" = COALESCE("{q_col}", 0) + :qty,
                    "{s_col}" = COALESCE("{s_col}", 0) + :sales,
                    "{t_col}" = COALESCE("{t_col}", 0) + :cost,
                    "CRMSM1" = :mm
                WHERE "CMPSM1" = :cmp AND "BRNSM1" = :brn AND TRIM("CNOSM1") = :cno
                  AND TRIM("ITNSM1") = :itn AND TRIM("SERSM1") = :ser AND "YARSM1" = :yy
            """)
            db.execute(sql_upd, {
                "qty": qty, "sales": sales, "cost": cost, "mm": mm,
                "cmp": rec["CMPST3"], "brn": rec["BRNST3"],
                "cno": (rec.get("CNOST3") or "").strip(),
                "itn": (rec.get("PRDST3") or "").strip(),
                "ser": (rec.get("SERST3") or "").strip(),
                "yy": yy,
            })
        else:
            sql_ins = text(f"""
                INSERT INTO iszdta."BIKSM1" (
                    "CMPSM1", "BRNSM1", "CNOSM1", "ITNSM1", "SERSM1", "YARSM1", "CRMSM1",
                    "{q_col}", "{s_col}", "{t_col}", "STSSM1"
                ) VALUES (
                    :cmp, :brn, :cno, :itn, :ser, :yy, :mm,
                    :qty, :sales, :cost, 'A'
                )
            """)
            db.execute(sql_ins, {
                "cmp": rec["CMPST3"], "brn": rec["BRNST3"],
                "cno": (rec.get("CNOST3") or "").strip(),
                "itn": (rec.get("PRDST3") or "").strip(),
                "ser": (rec.get("SERST3") or "").strip(),
                "yy": yy, "mm": mm,
                "qty": qty, "sales": sales, "cost": cost,
            })

    # Mark records in BIKST3 as transferred ('Y')
    sql_mark = text("""
        UPDATE iszdta."BIKST3"
        SET "CNVST3" = 'Y'
        WHERE "CMPST3" = :cmp
          AND ("CNVST3" IS NULL OR "CNVST3" != 'Y')
    """)
    db.execute(sql_mark, {"cmp": company_code})
    db.commit()

    return {
        "success": True,
        "message": f"ประมวลผลนำส่งข้อมูลการขายเข้าแฟ้มข้อมูลระบบวิเคราะห์ขาย (ARP110C) สำเร็จเรียบร้อย",
        "processed_records": count,
        "total_amount": round(total_sales, 2),
        "company_code": company_code,
        "branch_code": branch_code,
        "batch_status": "COMPLETED",
    }


@router.post("/arp110c/reset")
def reset_arp110c_batch(req: BatchProcessRequest, db: Session = Depends(get_db)):
    """
    Reset ARP110C: Reset CNVST3 to 'P' on BIKST3 and clear BIKSM1 (matching CLRPFM in CL)
    """
    company_code = req.company_code or "99"
    # Reset BIKST3
    db.execute(text('UPDATE iszdta."BIKST3" SET "CNVST3" = \'P\' WHERE "CMPST3" = :cmp'), {"cmp": company_code})
    # Clear BIKSM1
    db.execute(text('DELETE FROM iszdta."BIKSM1" WHERE "CMPSM1" = :cmp'), {"cmp": company_code})
    db.commit()

    return {
        "success": True,
        "message": "รีเซ็ตสถานะการโอนข้อมูลการขาย (BIKST3) และล้างแฟ้มวิเคราะห์ (BIKSM1) เรียบร้อยแล้ว",
        "company_code": company_code,
        "batch_status": "RESET_DONE"
    }

