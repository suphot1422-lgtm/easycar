"""
Purchasing Order & Goods Inward (PUR) API Router
Blueprint: AS/400 Library ISZLIB/PURSRC (PUR210, PUR220, PUR230, APM110, APM130)
Database: PostgreSQL schema iszdta (BIKOM3, BIKOM4, BIKVM1, BIKPM1)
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


class PurchaseOrderCreateRequest(BaseModel):
    vendor_code: str
    item_code: str
    order_date: int  # YYMMDD
    order_qty: int = 1
    unit_price: float
    branch_code: str = "00"
    notes: Optional[str] = ""


class GoodsReceiptRequest(BaseModel):
    received_qty: int = 1
    warehouse_code: str = "W01"
    received_by: str = "RECEIVER"


# ─── 1. PUR210: List Purchase Orders (BIKOM3) ────────────────────────────────
@router.get("/orders")
def list_purchase_orders(
    search: Optional[str] = Query(None, description="Search by PO No, Vendor, or Item"),
    vendor_code: Optional[str] = Query(None),
    status: Optional[str] = Query(None, description="A or C"),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Purchase Orders (PUR210 - BIKOM3 + BIKVM1 + BIKPM1)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if vendor_code:
        conditions.append('TRIM(o3."VNOOM3") = :vno')
        params["vno"] = vendor_code.strip()

    if status:
        conditions.append('o3."STSOM3" = :st')
        params["st"] = status.strip().upper()

    if search:
        s = f"%{search.strip()}%"
        conditions.append("""
            (CAST(o3."ORDOM3" AS TEXT) ILIKE :s 
             OR TRIM(o3."VNOOM3") ILIKE :s 
             OR TRIM(v."TNMVM1") ILIKE :s 
             OR TRIM(o3."PRCOM3") ILIKE :s 
             OR TRIM(p."TN1PM1") ILIKE :s)
        """)
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f"""
        SELECT COUNT(*) 
        FROM iszdta."BIKOM3" o3
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(o3."VNOOM3") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(o3."PRCOM3") = TRIM(p."ITNPM1")
        WHERE {where_clause}
    """)
    total = db.execute(sql_count, params).scalar() or 0

    sql = text(f"""
        SELECT 
            o3."STSOM3" AS status,
            o3."YAROM3" AS fiscal_year,
            TRIM(o3."CMPOM3") AS company_code,
            TRIM(o3."BRNOM3") AS branch_code,
            TRIM(o3."DCDOM3") AS doc_code,
            o3."ORDOM3" AS order_no,
            o3."SEQOM3" AS seq_no,
            o3."ODTOM3" AS order_date,
            TRIM(o3."VNOOM3") AS vendor_code,
            TRIM(v."TNMVM1") AS vendor_name,
            TRIM(o3."PRCOM3") AS item_code,
            TRIM(p."TN1PM1") AS item_name,
            COALESCE(o3."QO1OM3", 0) AS order_qty,
            COALESCE(o3."UC1OM3", 0) AS unit_price,
            (COALESCE(o3."QO1OM3", 0) * COALESCE(o3."UC1OM3", 0)) AS total_amount
        FROM iszdta."BIKOM3" o3
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(o3."VNOOM3") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(o3."PRCOM3") = TRIM(p."ITNPM1")
        WHERE {where_clause}
        ORDER BY o3."ODTOM3" DESC, o3."ORDOM3" DESC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    total_spend = 0.0

    for r in rows:
        item = dict(r)
        item["order_date_formatted"] = format_as400_date(item.get("order_date"))
        item["order_qty"] = int(item["order_qty"])
        item["unit_price"] = float(item["unit_price"])
        item["total_amount"] = float(item["total_amount"])
        item["vendor_name"] = item.get("vendor_name") or f"Vendor {item['vendor_code']}"
        item["item_name"] = item.get("item_name") or item["item_code"] or "General Parts"
        total_spend += item["total_amount"]
        items.append(item)

    return {
        "total": total,
        "total_spend": round(total_spend, 2),
        "items": items,
        "limit": limit,
        "offset": offset,
    }


# ─── 2. PUR210: Single Purchase Order Details ────────────────────────────────
@router.get("/orders/{order_no}")
def get_purchase_order_details(order_no: int, db: Session = Depends(get_db)):
    """
    Get Single Purchase Order and Items (PUR210)
    """
    sql = text("""
        SELECT 
            o3.*,
            TRIM(v."TNMVM1") AS vendor_name,
            TRIM(p."TN1PM1") AS item_name
        FROM iszdta."BIKOM3" o3
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(o3."VNOOM3") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(o3."PRCOM3") = TRIM(p."ITNPM1")
        WHERE o3."ORDOM3" = :ord
    """)
    rows = db.execute(sql, {"ord": order_no}).mappings().fetchall()
    if not rows:
        raise HTTPException(status_code=404, detail=f"Purchase Order #{order_no} not found")

    first = dict(rows[0])
    lines = []
    for r in rows:
        d = dict(r)
        qty = int(d.get("QO1OM3") or 0)
        uc = float(d.get("UC1OM3") or 0)
        lines.append({
            "seq_no": int(d.get("SEQOM3") or 1),
            "item_code": (d.get("PRCOM3") or "").strip(),
            "item_name": (d.get("item_name") or "").strip() or "Standard Item",
            "order_qty": qty,
            "unit_price": uc,
            "total_amount": qty * uc,
        })

    return {
        "order_no": order_no,
        "order_date_formatted": format_as400_date(first.get("ODTOM3")),
        "vendor_code": (first.get("VNOOM3") or "").strip(),
        "vendor_name": first.get("vendor_name") or f"Vendor {first.get('VNOOM3')}",
        "status": first.get("STSOM3") or "A",
        "lines": lines,
    }


# ─── 3. APM110: Create New Purchase Order ────────────────────────────────────
@router.post("/orders")
def create_purchase_order(req: PurchaseOrderCreateRequest, db: Session = Depends(get_db)):
    """
    Create New Purchase Order (APM110)
    """
    sql_seq = text('SELECT COALESCE(MAX("ORDOM3"), 0) + 1 FROM iszdta."BIKOM3"')
    new_ord = db.execute(sql_seq).scalar() or 1
    total_amt = req.order_qty * req.unit_price

    sql_insert = text("""
        INSERT INTO iszdta."BIKOM3" 
            ("STSOM3", "YAROM3", "CMPOM3", "BRNOM3", "DCDOM3", "ORDOM3", "SEQOM3", "ODTOM3", "VNOOM3", "PRCOM3", "QO1OM3", "UC1OM3")
        VALUES 
            ('A', 2026, '01', :brn, 'PO', :ord, 1, :odt, :vno, :itn, :qty, :up)
    """)
    db.execute(sql_insert, {
        "brn": req.branch_code,
        "ord": new_ord,
        "odt": req.order_date,
        "vno": req.vendor_code.strip(),
        "itn": req.item_code.strip(),
        "qty": req.order_qty,
        "up": req.unit_price,
    })
    db.commit()

    return {"message": f"Successfully created Purchase Order #{new_ord}", "order_no": new_ord, "total_amount": total_amt}


# ─── 4. APM130: Process Goods Inward / Receipt ───────────────────────────────
@router.post("/orders/{order_no}/receive")
def receive_purchase_order(order_no: int, req: GoodsReceiptRequest, db: Session = Depends(get_db)):
    """
    Confirm Goods Inward for Purchase Order (APM130)
    """
    sql_check = text('SELECT COUNT(*) FROM iszdta."BIKOM3" WHERE "ORDOM3" = :ord')
    cnt = db.execute(sql_check, {"ord": order_no}).scalar() or 0
    if cnt == 0:
        raise HTTPException(status_code=404, detail=f"Purchase Order #{order_no} not found")

    sql_update = text('UPDATE iszdta."BIKOM3" SET "STSOM3" = \'C\', "QR1OM3" = :qty WHERE "ORDOM3" = :ord')
    db.execute(sql_update, {"ord": order_no, "qty": req.received_qty})
    db.commit()

    return {
        "message": f"Successfully received goods for Purchase Order #{order_no} into warehouse {req.warehouse_code}",
        "order_no": order_no,
        "received_qty": req.received_qty,
        "received_at": datetime.now().isoformat(),
    }


# ─── 5. PUR230: Purchasing Spend & Vendor Summary ────────────────────────────
@router.get("/summary")
def get_purchasing_summary(db: Session = Depends(get_db)):
    """
    Purchasing Spend & Top Vendor Summary (PUR230)
    """
    sql_vendors = text("""
        SELECT 
            TRIM(o3."VNOOM3") AS vendor_code,
            TRIM(v."TNMVM1") AS vendor_name,
            COUNT(*) AS total_orders,
            COALESCE(SUM(o3."QO1OM3"), 0) AS total_qty,
            COALESCE(SUM(o3."QO1OM3" * o3."UC1OM3"), 0) AS total_spend
        FROM iszdta."BIKOM3" o3
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(o3."VNOOM3") = TRIM(v."VNOVM1")
        GROUP BY TRIM(o3."VNOOM3"), TRIM(v."TNMVM1")
        ORDER BY total_spend DESC
        LIMIT 10
    """)
    rows = db.execute(sql_vendors).mappings().fetchall()

    sql_total = text("""
        SELECT 
            COUNT(DISTINCT "ORDOM3") AS total_orders,
            COUNT(DISTINCT "VNOOM3") AS total_vendors,
            COALESCE(SUM("QO1OM3"), 0) AS total_qty,
            COALESCE(SUM("QO1OM3" * "UC1OM3"), 0) AS total_spend
        FROM iszdta."BIKOM3"
    """)
    tot_row = db.execute(sql_total).mappings().fetchone()

    return {
        "total_orders": int(tot_row["total_orders"] if tot_row else 0),
        "total_vendors": int(tot_row["total_vendors"] if tot_row else 0),
        "total_spend": round(float(tot_row["total_spend"] if tot_row else 0), 2),
        "top_vendors": [
            {
                "vendor_code": r["vendor_code"],
                "vendor_name": r["vendor_name"] or f"Vendor {r['vendor_code']}",
                "total_orders": int(r["total_orders"]),
                "total_qty": int(r["total_qty"]),
                "total_spend": round(float(r["total_spend"]), 2),
            }
            for r in rows
        ],
    }
