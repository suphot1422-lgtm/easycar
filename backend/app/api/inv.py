"""
Inventory Control (INV) API Router
Blueprint: AS/400 Library ISZLIB/INVSRC (ICM110, ICM120, ICM210, ICQ110, ICR110)
Database: PostgreSQL schema iszdta (BIKPM1, BIKIM1, BIKSTY, BIKCDE)
"""
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.database import get_db

router = APIRouter()


class StockTransferRequest(BaseModel):
    item_code: str
    serial_no: str
    from_warehouse: str
    to_warehouse: str
    transfer_qty: int = 1
    transfer_notes: Optional[str] = ""


# ─── 1. ICM110: List Product Master Catalog (BIKPM1) ─────────────────────────
@router.get("/items")
def list_inventory_items(
    search: Optional[str] = Query(None, description="Search by Item Code, Name, or Group"),
    limit: int = Query(100, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Product Catalog & Item Master (ICM110 - BIKPM1)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if search:
        s = f"%{search.strip()}%"
        conditions.append("""
            (TRIM("ITNPM1") ILIKE :s 
             OR TRIM("TN1PM1") ILIKE :s 
             OR TRIM("EN1PM1") ILIKE :s)
        """)
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f'SELECT COUNT(*) FROM iszdta."BIKPM1" WHERE {where_clause}')
    total = db.execute(sql_count, params).scalar() or 0

    sql = text(f"""
        SELECT 
            "STSPM1" AS status,
            TRIM("ITNPM1") AS item_code,
            TRIM("TN1PM1") AS thai_name,
            TRIM("EN1PM1") AS eng_name,
            TRIM("UT1PM1") AS unit_thai,
            TRIM("UE1PM1") AS unit_eng,
            COALESCE("UC1PM1", 0) AS standard_cost,
            COALESCE("UP1PM1", 0) AS retail_price
        FROM iszdta."BIKPM1"
        WHERE {where_clause}
        ORDER BY "ITNPM1" ASC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []

    for r in rows:
        item = dict(r)
        item["standard_cost"] = float(item["standard_cost"])
        item["retail_price"] = float(item["retail_price"])
        item["display_name"] = item.get("thai_name") or item.get("eng_name") or item["item_code"]
        items.append(item)

    return {
        "total": total,
        "items": items,
        "limit": limit,
        "offset": offset,
    }


# ─── 2. ICM120 / ICQ110: List Physical Stock & Serial Units (BIKIM1) ─────────
@router.get("/stock")
def list_physical_stock(
    item_code: Optional[str] = Query(None),
    warehouse: Optional[str] = Query(None),
    search: Optional[str] = Query(None, description="Search by Serial No or Item Code"),
    limit: int = Query(100, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Physical Stock Units with Chassis/Serial Numbers (ICM120 / ICQ110 - BIKIM1)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if item_code:
        conditions.append('TRIM(i."ITNIM1") = :itn')
        params["itn"] = item_code.strip()

    if warehouse:
        conditions.append('TRIM(i."WHSIM1") = :whs')
        params["whs"] = warehouse.strip()

    if search:
        s = f"%{search.strip()}%"
        conditions.append('(TRIM(i."ITNIM1") ILIKE :s OR TRIM(i."SERIM1") ILIKE :s OR TRIM(p."TN1PM1") ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f"""
        SELECT COUNT(*) 
        FROM iszdta."BIKIM1" i
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(i."ITNIM1") = TRIM(p."ITNPM1")
        WHERE {where_clause}
    """)
    total = db.execute(sql_count, params).scalar() or 0

    sql = text(f"""
        SELECT 
            i."STSIM1" AS status,
            TRIM(i."ITNIM1") AS item_code,
            TRIM(p."TN1PM1") AS item_name,
            TRIM(i."COLIM1") AS color_code,
            TRIM(i."SERIM1") AS serial_no,
            TRIM(i."WHSIM1") AS warehouse_code,
            COALESCE(i."QT1IM1", 0) AS on_hand_qty,
            COALESCE(i."CT1IM1", 0) AS unit_cost,
            (COALESCE(i."QT1IM1", 0) * COALESCE(i."CT1IM1", 0)) AS total_cost
        FROM iszdta."BIKIM1" i
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(i."ITNIM1") = TRIM(p."ITNPM1")
        WHERE {where_clause}
        ORDER BY i."ITNIM1" ASC, i."SERIM1" ASC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    total_qty = 0
    total_val = 0.0

    for r in rows:
        item = dict(r)
        item["on_hand_qty"] = int(item["on_hand_qty"])
        item["unit_cost"] = float(item["unit_cost"])
        item["total_cost"] = float(item["total_cost"])
        total_qty += item["on_hand_qty"]
        total_val += item["total_cost"]
        items.append(item)

    return {
        "total": total,
        "total_on_hand_qty": total_qty,
        "total_stock_value": round(total_val, 2),
        "items": items,
        "limit": limit,
        "offset": offset,
    }


# ─── 3. ICQ110: Stock Summary & Valuation by Warehouse ───────────────────────
@router.get("/summary")
def get_inventory_summary(db: Session = Depends(get_db)):
    """
    Get Inventory Stock Valuation grouped by Warehouse and Item (ICQ110)
    """
    sql_whs = text("""
        SELECT 
            TRIM("WHSIM1") AS warehouse_code,
            COUNT(*) AS total_units,
            COALESCE(SUM("QT1IM1"), 0) AS total_qty,
            COALESCE(SUM("QT1IM1" * "CT1IM1"), 0) AS total_value
        FROM iszdta."BIKIM1"
        GROUP BY TRIM("WHSIM1")
        ORDER BY TRIM("WHSIM1") ASC
    """)
    whs_rows = db.execute(sql_whs).mappings().fetchall()

    sql_total = text("""
        SELECT 
            COUNT(DISTINCT "ITNIM1") AS distinct_items,
            COUNT(*) AS total_units,
            COALESCE(SUM("QT1IM1"), 0) AS total_qty,
            COALESCE(SUM("QT1IM1" * "CT1IM1"), 0) AS total_value
        FROM iszdta."BIKIM1"
    """)
    tot_row = db.execute(sql_total).mappings().fetchone()

    return {
        "distinct_items": int(tot_row["distinct_items"] if tot_row else 0),
        "total_units": int(tot_row["total_units"] if tot_row else 0),
        "total_qty": int(tot_row["total_qty"] if tot_row else 0),
        "total_value": round(float(tot_row["total_value"] if tot_row else 0), 2),
        "by_warehouse": [
            {
                "warehouse_code": r["warehouse_code"] or "MAIN",
                "total_units": int(r["total_units"]),
                "total_qty": int(r["total_qty"]),
                "total_value": round(float(r["total_value"]), 2),
            }
            for r in whs_rows
        ],
    }


# ─── 4. ICM210: Stock Transfer Between Warehouses ────────────────────────────
@router.post("/transfer")
def transfer_stock_unit(req: StockTransferRequest, db: Session = Depends(get_db)):
    """
    Transfer Physical Stock Unit between Warehouses (ICM210)
    """
    itn = req.item_code.strip()
    ser = req.serial_no.strip()
    to_whs = req.to_warehouse.strip()

    sql_check = text("""
        SELECT COUNT(*) FROM iszdta."BIKIM1"
        WHERE TRIM("ITNIM1") = :itn AND TRIM("SERIM1") = :ser
    """)
    cnt = db.execute(sql_check, {"itn": itn, "ser": ser}).scalar() or 0
    if cnt == 0:
        raise HTTPException(status_code=404, detail=f"Stock item {itn} serial {ser} not found")

    sql_update = text("""
        UPDATE iszdta."BIKIM1"
        SET "WHSIM1" = :to_whs
        WHERE TRIM("ITNIM1") = :itn AND TRIM("SERIM1") = :ser
    """)
    db.execute(sql_update, {"to_whs": to_whs, "itn": itn, "ser": ser})
    db.commit()

    return {
        "message": f"Successfully transferred item {itn} serial {ser} to warehouse {to_whs}",
        "item_code": itn,
        "serial_no": ser,
        "new_warehouse": to_whs,
    }
