"""
Inventory Control (INV) API Router
Blueprint: AS/400 Library ISZLIB/INVSRC (ICM110-270, ICR110-270, ICQ110)
Database: PostgreSQL schema iszdta (BIKPM1, BIKIM1, BIKIM2, BIKIT1, BIKIT2, BIKKB3, BIKCDE)
"""
from typing import Any, Dict, List, Optional
from datetime import datetime
from decimal import Decimal
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.database import get_db

router = APIRouter()


def format_as400_date(val: Optional[Any]) -> str:
    """Format AS/400 numeric date (YYMMDD or YYYYMMDD) to DD/MM/YY (2-digit year)"""
    if not val or val == 0:
        return ""
    try:
        s = str(int(val)).zfill(6)
        if len(s) == 6:
            yy, mm, dd = s[0:2], s[2:4], s[4:6]
            return f"{dd}/{mm}/{yy}"
        elif len(s) == 8:
            yyyy, mm, dd = s[0:4], s[4:6], s[6:8]
            return f"{dd}/{mm}/{yyyy[-2:]}"
    except Exception:
        pass
    return str(val)


def parse_date_to_as400(date_str: Optional[str]) -> Optional[int]:
    """Parse DD/MM/YY or DD/MM/YYYY or YYMMDD string to AS/400 numeric date (YYMMDD)"""
    if not date_str:
        return None
    clean = str(date_str).strip().replace("-", "/").replace(".", "/")
    parts = clean.split("/")
    if len(parts) == 3:
        dd, mm, yy = parts[0].zfill(2), parts[1].zfill(2), parts[2]
        if len(yy) == 4:
            yy = yy[2:4]
        return int(f"{yy}{mm}{dd}")
    elif len(clean) == 6 and clean.isdigit():
        return int(clean)
    return None


class StockTransferRequest(BaseModel):
    item_code: str
    serial_no: str
    from_warehouse: str
    to_warehouse: str
    transfer_qty: int = 1
    transfer_notes: Optional[str] = ""


class ICM210ItemLine(BaseModel):
    frame_no: str
    item_code: Optional[str] = ""
    item_name: Optional[str] = ""
    engine_no: Optional[str] = ""
    color_code: Optional[str] = ""
    color_name: Optional[str] = ""
    from_whs: str = "GD1"
    to_whs: str = "W00"
    qty: float = 1.0
    unit_cost: float = 0.0
    total_amount: Optional[float] = 0.0
    transfer_amount: Optional[float] = 0.0
    ref_doc: Optional[str] = ""
    ref_date: Optional[str] = ""
    remarks_1: Optional[str] = ""
    remarks_2: Optional[str] = ""
    description: Optional[str] = ""


class ICM210CreateRequest(BaseModel):
    company_code: str = "99"
    branch_code: str = "00"
    doc_code: str = "221"
    doc_date: str
    period: Optional[str] = ""
    from_whs: Optional[str] = "GD1"
    to_whs: Optional[str] = "W00"
    items: List[ICM210ItemLine] = []
    # Flat single-item fallback support (per Rule 18 in AGENTS.md)
    frame_no: Optional[str] = None
    item_code: Optional[str] = None
    item_name: Optional[str] = None
    color_code: Optional[str] = None
    qty: Optional[float] = 1.0
    unit_cost: Optional[float] = 0.0
    ref_doc: Optional[str] = None
    ref_date: Optional[str] = None
    description: Optional[str] = None
    remarks_1: Optional[str] = None
    remarks_2: Optional[str] = None


class ICM220ItemLine(BaseModel):
    frame_no: str
    item_code: Optional[str] = ""
    item_name: Optional[str] = ""
    engine_no: Optional[str] = ""
    color_code: Optional[str] = ""
    color_name: Optional[str] = ""
    from_whs: str = "W00"
    to_whs: str = "GD1"
    qty: float = 1.0
    unit_cost: float = 0.0
    total_amount: Optional[float] = 0.0
    transfer_amount: Optional[float] = 0.0
    ref_doc: Optional[str] = ""
    ref_date: Optional[str] = ""
    remarks_1: Optional[str] = ""
    remarks_2: Optional[str] = ""
    description: Optional[str] = ""


class ICM220CreateRequest(BaseModel):
    company_code: str = "99"
    branch_code: str = "00"
    doc_code: str = "222"
    doc_date: str
    period: Optional[str] = ""
    from_whs: Optional[str] = "W00"
    to_whs: Optional[str] = "GD1"
    transfer_amount: Optional[float] = 0.0
    remarks_1: Optional[str] = ""
    remarks_2: Optional[str] = ""
    description: Optional[str] = ""
    items: List[ICM220ItemLine] = []
    # Flat single-item fallback support (per Rule 18 in AGENTS.md)
    frame_no: Optional[str] = None
    item_code: Optional[str] = None
    item_name: Optional[str] = None
    color_code: Optional[str] = None
    qty: Optional[float] = 1.0
    unit_cost: Optional[float] = 0.0
    ref_doc: Optional[str] = None
    ref_date: Optional[str] = None


class ICM230ItemLine(BaseModel):
    frame_no: str
    item_code: Optional[str] = ""
    item_name: Optional[str] = ""
    engine_no: Optional[str] = ""
    color_code: Optional[str] = ""
    color_name: Optional[str] = ""
    from_whs: str = "W00"
    to_whs: str = "GD1"
    qty: float = 1.0
    unit_cost: float = 0.0
    total_amount: Optional[float] = 0.0
    transfer_amount: Optional[float] = 0.0
    ref_doc: Optional[str] = ""
    ref_date: Optional[str] = ""
    remarks_1: Optional[str] = ""
    remarks_2: Optional[str] = ""
    description: Optional[str] = ""


class ICM230CreateRequest(BaseModel):
    company_code: str = "99"
    branch_code: str = "00"
    doc_code: str = "220"
    doc_date: str
    period: Optional[str] = ""
    from_whs: Optional[str] = "W00"
    to_whs: Optional[str] = "GD1"
    transfer_amount: Optional[float] = 0.0
    remarks_1: Optional[str] = ""
    remarks_2: Optional[str] = ""
    description: Optional[str] = ""
    items: List[ICM230ItemLine] = []
    # Flat single-item fallback support (per Rule 18 in AGENTS.md)
    frame_no: Optional[str] = None
    item_code: Optional[str] = None
    item_name: Optional[str] = None
    color_code: Optional[str] = None
    qty: Optional[float] = 1.0
    unit_cost: Optional[float] = 0.0
    ref_doc: Optional[str] = None
    ref_date: Optional[str] = None


class ICM270ItemLine(BaseModel):
    chassis_no: str
    engine_no: Optional[str] = ""
    item_code: Optional[str] = ""
    item_name: Optional[str] = ""
    color_code: Optional[str] = ""
    color_name: Optional[str] = ""
    warehouse: Optional[str] = "GD1"
    qty: float = 1.0
    unit_cost: float = 0.0
    total_amount: Optional[float] = 0.0
    vat_percent: Optional[float] = 7.0
    vat_amount: Optional[float] = 0.0
    ref_delivery_no: Optional[str] = ""
    ref_doc_no: Optional[str] = ""
    remarks_1: Optional[str] = ""
    remarks_2: Optional[str] = ""
    description: Optional[str] = ""


class ICM270CreateRequest(BaseModel):
    company_code: str = "99"
    branch_code: str = "00"
    doc_code: str = "611"
    doc_date: str
    receipt_date: Optional[str] = None
    vendor_code: str = "30001"
    vendor_name: Optional[str] = ""
    warehouse: str = "GD1"
    warehouse_name: Optional[str] = ""
    ref_delivery_no: Optional[str] = ""
    ref_doc_no: Optional[str] = ""
    period: Optional[str] = ""
    remarks_1: Optional[str] = ""
    remarks_2: Optional[str] = ""
    description: Optional[str] = ""
    items: List[ICM270ItemLine] = []
    # Flat single-item fallback support (per Rule 18 in AGENTS.md)
    chassis_no: Optional[str] = None
    engine_no: Optional[str] = None
    item_code: Optional[str] = None
    item_name: Optional[str] = None
    color_code: Optional[str] = None
    color_name: Optional[str] = None
    qty: Optional[float] = 1.0
    unit_cost: Optional[float] = 0.0
    total_amount: Optional[float] = 0.0


class ICM250ItemLine(BaseModel):
    frame_no: str
    engine_no: Optional[str] = ""
    item_code: Optional[str] = ""
    item_name: Optional[str] = ""
    color_code: Optional[str] = ""
    color_name: Optional[str] = ""
    from_whs: Optional[str] = "GD1"
    to_whs: Optional[str] = "W00"
    dest_branch: Optional[str] = "W01"
    qty: float = 1.0
    unit_cost: float = 0.0
    total_amount: Optional[float] = 0.0
    freight_amount: Optional[float] = 0.0
    description: Optional[str] = ""
    remarks_1: Optional[str] = ""
    remarks_2: Optional[str] = ""


class ICM250CreateRequest(BaseModel):
    company_code: str = "99"
    company_name: Optional[str] = "บ.ระยองอีซูซุเซลส์ จก."
    branch_code: str = "00"
    branch_name: Optional[str] = "สำนักงานใหญ่"
    doc_code: str = "221"
    doc_date: str
    period: Optional[str] = ""
    from_whs: Optional[str] = "GD1"
    from_whs_name: Optional[str] = ""
    to_whs: Optional[str] = "W00"
    to_whs_name: Optional[str] = ""
    dest_branch: Optional[str] = "W01"
    freight_amount: Optional[float] = 0.0
    remarks_1: Optional[str] = ""
    remarks_2: Optional[str] = ""
    description: Optional[str] = ""
    items: List[ICM250ItemLine] = []
    # Flat single-item fallback support
    frame_no: Optional[str] = None
    engine_no: Optional[str] = None
    item_code: Optional[str] = None
    item_name: Optional[str] = None
    color_code: Optional[str] = None
    qty: Optional[float] = 1.0
    unit_cost: Optional[float] = 0.0


class ICM260ItemLine(BaseModel):
    frame_no: str
    engine_no: Optional[str] = ""
    item_code: Optional[str] = ""
    item_name: Optional[str] = ""
    color_code: Optional[str] = ""
    color_name: Optional[str] = ""
    from_whs: Optional[str] = "W00"
    to_whs: Optional[str] = "GD1"
    dest_branch: Optional[str] = "00"
    qty: float = 1.0
    unit_cost: float = 0.0
    total_amount: Optional[float] = 0.0
    freight_amount: Optional[float] = 0.0
    description: Optional[str] = ""
    remarks_1: Optional[str] = ""
    remarks_2: Optional[str] = ""


class ICM260CreateRequest(BaseModel):
    company_code: str = "99"
    company_name: Optional[str] = "บ.ระยองอีซูซุเซลส์ จก."
    branch_code: str = "00"
    branch_name: Optional[str] = "สำนักงานใหญ่"
    doc_code: str = "220"
    doc_date: str
    period: Optional[str] = ""
    from_whs: Optional[str] = "W00"
    from_whs_name: Optional[str] = ""
    to_whs: Optional[str] = "GD1"
    to_whs_name: Optional[str] = ""
    dest_branch: Optional[str] = "00"
    ref_doc_no: Optional[str] = ""
    ref_doc_date: Optional[str] = ""
    freight_amount: Optional[float] = 0.0
    remarks_1: Optional[str] = ""
    remarks_2: Optional[str] = ""
    description: Optional[str] = ""
    items: List[ICM260ItemLine] = []
    # Flat single-item fallback support
    frame_no: Optional[str] = None
    engine_no: Optional[str] = None
    item_code: Optional[str] = None
    item_name: Optional[str] = None
    color_code: Optional[str] = None
    qty: Optional[float] = 1.0
    unit_cost: Optional[float] = 0.0


# ─── ICM110 Pydantic Request Models ───
class ICM110ItemLine(BaseModel):
    seq_no: Optional[int] = None
    movement_code: Optional[str] = "29"
    from_whs: Optional[str] = None
    to_whs: Optional[str] = None
    item_code: str
    item_name: Optional[str] = None
    color_code: Optional[str] = None
    color_name: Optional[str] = None
    serial_no: Optional[str] = None
    engine_no: Optional[str] = None
    qty: Optional[float] = 1.0
    qty2: Optional[float] = 0.0
    unit_cost: Optional[float] = 0.0
    total_amount: Optional[float] = 0.0
    description: Optional[str] = None
    remarks_1: Optional[str] = None
    remarks_2: Optional[str] = None


class ICM110VoucherSaveRequest(BaseModel):
    company_code: Optional[str] = "99"
    branch_code: Optional[str] = "00"
    doc_code: Optional[str] = "211"
    period: Optional[str] = None
    doc_date: Optional[str] = None
    doc_no: Optional[int] = None
    description: Optional[str] = ""
    from_whs: Optional[str] = None
    to_whs: Optional[str] = None
    remarks_1: Optional[str] = ""
    remarks_2: Optional[str] = ""
    items: List[ICM110ItemLine] = []
    header: Optional[Dict[str, Any]] = None


# ─────────────────────────────────────────────────────────────────────────────
# 1. Product Catalog & Item Master (BIKPM1 ⨝ BIKIM1)
# ─────────────────────────────────────────────────────────────────────────────
@router.get("/items")
def list_inventory_items(
    search: Optional[str] = Query(None, description="Search by Item Code, Name, or Group"),
    warehouse: Optional[str] = Query(None),
    limit: int = Query(100, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Product Catalog & Item Master (ICM110 - BIKPM1 ⨝ BIKIM1)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if search:
        s = f"%{search.strip()}%"
        conditions.append("""
            (TRIM(p."ITNPM1") ILIKE :s 
             OR TRIM(p."TN1PM1") ILIKE :s 
             OR TRIM(p."EN1PM1") ILIKE :s)
        """)
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f'SELECT COUNT(*) FROM iszdta."BIKPM1" p WHERE {where_clause}')
    total = db.execute(sql_count, params).scalar() or 0

    sql = text(f"""
        SELECT 
            p."STSPM1" AS status,
            TRIM(p."ITNPM1") AS item_code,
            TRIM(p."TN1PM1") AS thai_name,
            TRIM(p."EN1PM1") AS eng_name,
            TRIM(p."UT1PM1") AS unit_thai,
            TRIM(p."UE1PM1") AS unit_eng,
            COALESCE(p."UC1PM1", 0) AS standard_cost,
            COALESCE(p."UP1PM1", 0) AS retail_price,
            COALESCE(i.total_on_hand, 0) AS on_hand_qty,
            COALESCE(i.total_cost, 0) AS total_cost
        FROM iszdta."BIKPM1" p
        LEFT JOIN (
            SELECT 
                TRIM("ITNIM1") AS itn,
                SUM(COALESCE("QT1IM1", 0)) AS total_on_hand,
                SUM(COALESCE("QT1IM1", 0) * COALESCE("CT1IM1", 0)) AS total_cost
            FROM iszdta."BIKIM1"
            GROUP BY TRIM("ITNIM1")
        ) i ON TRIM(p."ITNPM1") = i.itn
        WHERE {where_clause}
        ORDER BY 
            (CASE WHEN TRIM(p."ITNPM1") ~ '^[0-9]' THEN 2 ELSE 1 END),
            TRIM(p."ITNPM1") ASC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []

    for r in rows:
        item = dict(r)
        item["standard_cost"] = float(item["standard_cost"])
        item["retail_price"] = float(item["retail_price"])
        item["on_hand_qty"] = float(item["on_hand_qty"])
        item["total_cost"] = float(item["total_cost"])
        item["display_name"] = item.get("thai_name") or item.get("eng_name") or item["item_code"]
        items.append(item)

    return {
        "total": total,
        "items": items,
        "limit": limit,
        "offset": offset,
    }


# ─────────────────────────────────────────────────────────────────────────────
# 2. ICM210C: บันทึก/แก้ไข รับรถเข้าอู่ต่อเติม (Transfer In to Workshop)
# ─────────────────────────────────────────────────────────────────────────────
@router.get("/icm210")
def list_icm210_workshop_transfers(
    company: str = Query("99"),
    branch: str = Query("00"),
    period: Optional[str] = Query(None, description="MMYY e.g. 0126"),
    doc_code: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Workshop Inward Transfer records (ICM210C - BIKIT2 / BIKKB3)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if doc_code:
        conditions.append('TRIM(t."DCDIT2") = :dcd')
        params["dcd"] = doc_code.strip()

    if search:
        s = f"%{search.strip()}%"
        conditions.append("""
            (TRIM(t."SERIT2") ILIKE :s 
             OR TRIM(t."ITNIT2") ILIKE :s 
             OR CAST(t."DNOIT2" AS TEXT) ILIKE :s 
             OR TRIM(p."TN1PM1") ILIKE :s)
        """)
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f"""
        SELECT COUNT(*) 
        FROM iszdta."BIKIT2" t
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(t."ITNIT2") = TRIM(p."ITNPM1")
        WHERE {where_clause}
    """)
    total = db.execute(sql_count, params).scalar() or 0

    sql = text(f"""
        SELECT 
            t."STSIT2" AS status,
            TRIM(t."CMPIT2") AS company_code,
            TRIM(t."BRNIT2") AS branch_code,
            TRIM(t."DCDIT2") AS doc_code,
            t."DNOIT2" AS doc_no,
            t."SEQIT2" AS seq_no,
            t."IDTIT2" AS doc_date,
            TRIM(t."SERIT2") AS frame_no,
            TRIM(t."ITNIT2") AS item_code,
            TRIM(p."TN1PM1") AS item_name,
            TRIM(t."COLIT2") AS color_code,
            TRIM(t."FWHIT2") AS from_whs,
            TRIM(t."TWHIT2") AS to_whs,
            COALESCE(t."QT1IT2", 0) AS qty,
            COALESCE(t."CT1IT2", 0) AS unit_cost,
            (COALESCE(t."QT1IT2", 0) * COALESCE(t."CT1IT2", 0)) AS total_amount,
            TRIM(t."RDNIT2") AS ref_doc,
            TRIM(t."DESIT2") AS description
        FROM iszdta."BIKIT2" t
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(t."ITNIT2") = TRIM(p."ITNPM1")
        WHERE {where_clause}
        ORDER BY t."IDTIT2" DESC, t."DNOIT2" DESC, t."SEQIT2" ASC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    total_qty = 0
    total_amount = 0.0

    for r in rows:
        item = dict(r)
        item["doc_date_formatted"] = format_as400_date(item["doc_date"])
        item["doc_no"] = int(item["doc_no"]) if item["doc_no"] is not None else 0
        item["seq_no"] = int(item["seq_no"]) if item["seq_no"] is not None else 0
        item["qty"] = float(item["qty"])
        item["unit_cost"] = float(item["unit_cost"])
        item["total_amount"] = float(item["total_amount"])
        total_qty += item["qty"]
        total_amount += item["total_amount"]
        items.append(item)

    return {
        "total": total,
        "total_qty": total_qty,
        "total_amount": round(total_amount, 2),
        "items": items,
        "limit": limit,
        "offset": offset,
    }


# ─── ICM210 Lookups (F4 Lookups according to ICM210S SFLSER, SFLWHS, SFLTWH) ───
@router.get("/lookups/warehouses")
def get_warehouse_lookups(db: Session = Depends(get_db)):
    """List warehouses from BIKCDE (CIDCDE = 'WH') sorted by AS/400 EBCDIC Collation"""
    sql = text("""
        SELECT 
            TRIM("CNOCDE") AS code, 
            COALESCE(TRIM("TNMCDE"), TRIM("ENMCDE"), TRIM("CNOCDE")) AS name,
            COALESCE(TRIM("ENMCDE"), '') AS eng_name,
            COALESCE(TRIM("STSCDE"), 'A') AS status
        FROM iszdta."BIKCDE" 
        WHERE TRIM("CIDCDE") = 'WH' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
        ORDER BY (CASE WHEN TRIM("CNOCDE") ~ '^[0-9]' THEN 2 ELSE 1 END), TRIM("CNOCDE") ASC
    """)
    rows = db.execute(sql).mappings().fetchall()
    return [
        {
            "code": r["code"],
            "name": r["name"],
            "eng_name": r["eng_name"],
            "status": r["status"],
        }
        for r in rows
    ]


@router.get("/warehouses")
def list_warehouses(db: Session = Depends(get_db)):
    """List warehouses from BIKCDE (CIDCDE = 'WH') wrapped in items array"""
    return {"items": get_warehouse_lookups(db)}


@router.get("/options")
def get_inventory_options(db: Session = Depends(get_db)):
    """List departments (DP) and warehouses (WH) from BIKCDE"""
    dp_sql = text("""
        SELECT 
            TRIM("CNOCDE") AS code, 
            COALESCE(TRIM("TNMCDE"), TRIM("ENMCDE"), TRIM("CNOCDE")) AS name
        FROM iszdta."BIKCDE" 
        WHERE TRIM("CIDCDE") = 'DP' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
        ORDER BY (CASE WHEN TRIM("CNOCDE") ~ '^[0-9]' THEN 2 ELSE 1 END), TRIM("CNOCDE") ASC
    """)
    dp_rows = db.execute(dp_sql).mappings().fetchall()
    return {
        "departments": [{"code": r["code"], "name": r["name"]} for r in dp_rows],
        "warehouses": get_warehouse_lookups(db),
    }


@router.get("/lookups/colors")
def get_color_lookups(db: Session = Depends(get_db)):
    """List vehicle colors from BIKCDE (CIDCDE = 'IC')"""
    sql = text("""
        SELECT 
            TRIM("CNOCDE") AS code, 
            COALESCE(TRIM("TNMCDE"), TRIM("ENMCDE"), TRIM("CNOCDE")) AS name
        FROM iszdta."BIKCDE" 
        WHERE "CIDCDE" = 'IC' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
        ORDER BY (CASE WHEN TRIM("CNOCDE") ~ '^[0-9]' THEN 2 ELSE 1 END), TRIM("CNOCDE") ASC
    """)
    rows = db.execute(sql).mappings().fetchall()
    return [{"code": r["code"], "name": r["name"]} for r in rows]


@router.get("/lookups/branches")
def get_branch_lookups(company: Optional[str] = "99", db: Session = Depends(get_db)):
    """List branches from BIKCDE (CIDCDE = 'BN') matching company"""
    sql = text("""
        SELECT 
            TRIM("CNOCDE") AS full_code,
            RIGHT(TRIM("CNOCDE"), 2) AS code,
            COALESCE(TRIM("TNMCDE"), TRIM("ENMCDE"), TRIM("CNOCDE")) AS name
        FROM iszdta."BIKCDE" 
        WHERE "CIDCDE" = 'BN' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
        ORDER BY (CASE WHEN TRIM("CNOCDE") ~ '^[0-9]' THEN 2 ELSE 1 END), TRIM("CNOCDE") ASC
    """)
    rows = db.execute(sql).mappings().fetchall()
    items = []
    for r in rows:
        fc = r["full_code"] or ""
        code = r["code"] or fc
        name = r["name"]
        if company and fc.startswith(company):
            items.append({"code": code, "name": name, "full_code": fc})
        elif not company:
            items.append({"code": code, "name": name, "full_code": fc})
    if not items:
        items = [
            {"code": "00", "name": "สำนักงานใหญ่", "full_code": "9900"},
            {"code": "01", "name": "สาขาปลวกแดง", "full_code": "9901"},
            {"code": "02", "name": "ศูนย์บริการซ่อมสี", "full_code": "9902"},
        ]
    return items


@router.get("/lookups/vendors")
def get_vendor_lookups(
    search: Optional[str] = Query(None),
    limit: int = Query(100, ge=1, le=500),
    db: Session = Depends(get_db),
):
    """List vendors from BIKVM1 sorted by AS/400 standard (Tri Petch 30001 first)"""
    conditions = ['"VNOVM1" IS NOT NULL', 'TRIM("VNOVM1") != \'\'']
    params: Dict[str, Any] = {"limit": limit}
    if search and isinstance(search, str) and search.strip():
        conditions.append('(TRIM("VNOVM1") ILIKE :s OR TRIM("TNMVM1") ILIKE :s OR TRIM("ENMVM1") ILIKE :s)')
        params["s"] = f"%{search.strip()}%"
    where_clause = " AND ".join(conditions)
    sql = text(f"""
        SELECT 
            TRIM("VNOVM1") AS code,
            COALESCE(TRIM("TNMVM1"), TRIM("ENMVM1"), TRIM("VNOVM1")) AS name,
            COALESCE(TRIM("TA1VM1"), '') AS address1,
            COALESCE(TRIM("TA2VM1"), '') AS address2
        FROM iszdta."BIKVM1"
        WHERE {where_clause}
        ORDER BY (CASE WHEN TRIM("VNOVM1") = '30001' THEN 0 WHEN TRIM("VNOVM1") ~ '^[0-9]' THEN 2 ELSE 1 END), TRIM("VNOVM1") ASC
        LIMIT :limit
    """)
    rows = db.execute(sql, params).mappings().fetchall()
    return [{"code": r["code"], "name": r["name"], "address1": r["address1"], "address2": r["address2"]} for r in rows]


@router.get("/lookups/chassis")

def get_chassis_lookups(
    search: Optional[str] = Query(None),
    whs: Optional[str] = Query(None),
    limit: int = Query(100, ge=1, le=500),
    db: Session = Depends(get_db),
):
    """
    Search available vehicle chassis (Frame No) from BIKSTY and BIKIT2 (ICM210S/ICM220S SFLSER)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit}
    if search and isinstance(search, str):
        conditions.append("(sub.frame_no ILIKE :s OR sub.item_code ILIKE :s OR sub.item_name ILIKE :s)")
        params["s"] = f"%{search.strip()}%"
    if whs and isinstance(whs, str) and whs.strip() and whs.strip() != "ALL":
        conditions.append("sub.current_whs = :whs")
        params["whs"] = whs.strip()

    where_cond = " AND ".join(conditions)

    sql = text(f"""
        SELECT * FROM (
            SELECT DISTINCT
                TRIM(COALESCE(s."SERSTY", t."SERIT2")) AS frame_no,
                COALESCE(TRIM(s."SNOSTY"), '') AS engine_no,
                COALESCE(TRIM(t."ITNIT2"), '') AS item_code,
                COALESCE(TRIM(p."TN1PM1"), TRIM(s."TATSTY"), '') AS item_name,
                COALESCE(TRIM(t."COLIT2"), '') AS color_code,
                COALESCE(TRIM(c."TNMCDE"), '') AS color_name,
                COALESCE(TRIM(t."TWHIT2"), 'GD1') AS current_whs,
                COALESCE(t."CT1IT2", 0) AS unit_cost
            FROM iszdta."BIKIT2" t
            FULL OUTER JOIN iszdta."BIKSTY" s ON TRIM(s."SERSTY") = TRIM(t."SERIT2")
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(t."ITNIT2") = TRIM(p."ITNPM1")
            LEFT JOIN iszdta."BIKCDE" c ON c."CIDCDE" = 'IC' AND TRIM(c."CNOCDE") = TRIM(t."COLIT2")
            WHERE COALESCE(s."SERSTY", t."SERIT2") IS NOT NULL AND TRIM(COALESCE(s."SERSTY", t."SERIT2")) != ''
        ) sub
        WHERE {where_cond}
        ORDER BY (CASE WHEN sub.frame_no ~ '^[0-9]' THEN 2 ELSE 1 END), sub.frame_no ASC
        LIMIT :limit
    """)
    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    for r in rows:
        items.append({
            "frame_no": r["frame_no"],
            "engine_no": r["engine_no"],
            "item_code": r["item_code"],
            "item_name": r["item_name"],
            "color_code": r["color_code"],
            "color_name": r["color_name"],
            "current_whs": r["current_whs"],
            "unit_cost": float(r["unit_cost"]),
        })
    return items


# ─── Single ICM210 Document Detail (View / Print / Edit) ───
@router.get("/icm210/{doc_code}/{doc_no}")
def get_icm210_voucher_detail(
    doc_code: str,
    doc_no: int,
    company: str = Query("99"),
    branch: str = Query("00"),
    db: Session = Depends(get_db),
):
    """
    Get full Workshop Inward Transfer voucher details (header + line items)
    """
    sql = text("""
        SELECT 
            t."STSIT2" AS status,
            TRIM(t."CMPIT2") AS company_code,
            TRIM(t."BRNIT2") AS branch_code,
            TRIM(t."DCDIT2") AS doc_code,
            t."DNOIT2" AS doc_no,
            t."SEQIT2" AS seq_no,
            t."IDTIT2" AS doc_date,
            TRIM(t."SERIT2") AS frame_no,
            TRIM(t."ITNIT2") AS item_code,
            TRIM(p."TN1PM1") AS item_name,
            TRIM(t."COLIT2") AS color_code,
            TRIM(c."TNMCDE") AS color_name,
            TRIM(t."FWHIT2") AS from_whs,
            TRIM(wf."TNMCDE") AS from_whs_name,
            TRIM(t."TWHIT2") AS to_whs,
            TRIM(wt."TNMCDE") AS to_whs_name,
            COALESCE(t."QT1IT2", 0) AS qty,
            COALESCE(t."CT1IT2", 0) AS unit_cost,
            (COALESCE(t."QT1IT2", 0) * COALESCE(t."CT1IT2", 0)) AS total_amount,
            COALESCE(t."TRAIT2", 0) AS transfer_amount,
            TRIM(t."RDNIT2") AS ref_doc,
            t."RDTIT2" AS ref_date,
            TRIM(t."NA1IT2") AS remarks_1,
            TRIM(t."NA2IT2") AS remarks_2,
            TRIM(t."DESIT2") AS description
        FROM iszdta."BIKIT2" t
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(t."ITNIT2") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKCDE" c ON c."CIDCDE" = 'IC' AND TRIM(c."CNOCDE") = TRIM(t."COLIT2")
        LEFT JOIN iszdta."BIKCDE" wf ON wf."CIDCDE" = 'WH' AND TRIM(wf."CNOCDE") = TRIM(t."FWHIT2")
        LEFT JOIN iszdta."BIKCDE" wt ON wt."CIDCDE" = 'WH' AND TRIM(wt."CNOCDE") = TRIM(t."TWHIT2")
        WHERE TRIM(t."CMPIT2") = :cmp AND TRIM(t."BRNIT2") = :brn
          AND TRIM(t."DCDIT2") = :dcd AND t."DNOIT2" = :dno
        ORDER BY t."SEQIT2" ASC
    """)
    rows = db.execute(sql, {"cmp": company.strip(), "brn": branch.strip(), "dcd": doc_code.strip(), "dno": doc_no}).mappings().fetchall()
    if not rows:
        raise HTTPException(status_code=404, detail="Document not found")

    items = []
    total_qty = 0.0
    total_amount = 0.0
    first = dict(rows[0])
    
    for r in rows:
        d = dict(r)
        d["doc_date_formatted"] = format_as400_date(d["doc_date"])
        d["ref_date_formatted"] = format_as400_date(d["ref_date"])
        d["qty"] = float(d["qty"])
        d["unit_cost"] = float(d["unit_cost"])
        d["total_amount"] = float(d["total_amount"])
        d["transfer_amount"] = float(d["transfer_amount"])
        total_qty += d["qty"]
        total_amount += d["total_amount"]
        items.append(d)

    return {
        "company_code": first["company_code"],
        "branch_code": first["branch_code"],
        "doc_code": first["doc_code"],
        "doc_no": int(first["doc_no"]),
        "doc_date": int(first["doc_date"]),
        "doc_date_formatted": format_as400_date(first["doc_date"]),
        "from_whs": first["from_whs"],
        "from_whs_name": first["from_whs_name"],
        "to_whs": first["to_whs"],
        "to_whs_name": first["to_whs_name"],
        "total_qty": total_qty,
        "total_amount": round(total_amount, 2),
        "items": items,
    }


# ─── Create ICM210 Workshop Inward Transfer ───
@router.post("/icm210")
def create_icm210_workshop_transfer(
    req: ICM210CreateRequest,
    db: Session = Depends(get_db),
):
    """
    Create a new Workshop Inward Transfer voucher (ICM210 - BIKIT2 / BIKNB1 / BIKSTY)
    """
    company_code = (req.company_code or "99").strip()
    branch_code = (req.branch_code or "00").strip()
    doc_code = (req.doc_code or "221").strip()

    doc_date_num = parse_date_to_as400(req.doc_date)
    if not doc_date_num:
        raise HTTPException(status_code=400, detail="รูปแบบวันที่ไม่ถูกต้อง (ต้องเป็น DD/MM/YY)")

    # Extract month for BIKNB1 (e.g. 261001 -> month 10)
    date_str = str(doc_date_num).zfill(6)
    month = int(date_str[2:4]) if 1 <= int(date_str[2:4]) <= 12 else 1
    month_col = f"N{str(month).zfill(2)}NB1"

    # Normalize items list (supports both multi-item list and flat single-item payload)
    lines_to_insert = req.items
    if not lines_to_insert and req.frame_no:
        lines_to_insert = [
            ICM210ItemLine(
                frame_no=req.frame_no,
                item_code=req.item_code or "",
                item_name=req.item_name or "",
                color_code=req.color_code or "",
                from_whs=req.from_whs or "GD1",
                to_whs=req.to_whs or "W00",
                qty=req.qty or 1.0,
                unit_cost=req.unit_cost or 0.0,
                ref_doc=req.ref_doc or "",
                ref_date=req.ref_date or "",
                description=req.description or "",
                remarks_1=req.remarks_1 or "",
                remarks_2=req.remarks_2 or "",
            )
        ]

    if not lines_to_insert:
        raise HTTPException(status_code=400, detail="กรุณาระบุรายการรถยนต์อย่างน้อย 1 รายการ")

    try:
        # 1. Get next running number from BIKNB1
        base_no = month * 10000
        sql_nb = text(f"""
            SELECT "{month_col}"
            FROM iszdta."BIKNB1"
            WHERE TRIM("CMPNB1") = :c AND TRIM("BRNNB1") = :b AND TRIM("DCDNB1") = :d AND "YARNB1" = :y
            FOR UPDATE
        """)
        nb_val = db.execute(sql_nb, {"c": company_code, "b": branch_code, "d": doc_code, "y": 26}).scalar()

        sql_max = text("""
            SELECT COALESCE(MAX("DNOIT2"), :base)
            FROM iszdta."BIKIT2"
            WHERE TRIM("CMPIT2") = :c AND TRIM("BRNIT2") = :b AND TRIM("DCDIT2") = :d
              AND "DNOIT2" >= :base AND "DNOIT2" < :next_base
        """)
        max_dno = db.execute(sql_max, {
            "c": company_code, "b": branch_code, "d": doc_code,
            "base": base_no, "next_base": (month + 1) * 10000
        }).scalar() or base_no

        new_doc_no = int(max(int(nb_val or base_no), int(max_dno)) + 1)

        # 2. Update BIKNB1
        db.execute(text(f"""
            UPDATE iszdta."BIKNB1"
            SET "{month_col}" = :new_no
            WHERE TRIM("CMPNB1") = :c AND TRIM("BRNNB1") = :b AND TRIM("DCDNB1") = :d AND "YARNB1" = :y
        """), {"new_no": new_doc_no, "c": company_code, "b": branch_code, "d": doc_code, "y": 26})

        # 3. Insert each item into BIKIT2
        inserted_items = []
        for idx, it in enumerate(lines_to_insert):
            seq_no = (idx + 1) * 10
            ref_dt_num = parse_date_to_as400(it.ref_date) or doc_date_num
            desc = it.description or f"{it.to_whs} Rec. From {it.from_whs}"
            
            sql_insert = text("""
                INSERT INTO iszdta."BIKIT2" (
                    "STSIT2", "CMPIT2", "BRNIT2", "ITNIT2", "COLIT2", "SERIT2",
                    "IDTIT2", "MOVIT2", "DCDIT2", "DNOIT2", "SEQIT2", "DEPIT2",
                    "NA1IT2", "NA2IT2", "TRAIT2", "DESIT2", "FWHIT2", "TWHIT2",
                    "QT1IT2", "QT2IT2", "CT1IT2", "CT2IT2", "AT1IT2", "AT2IT2",
                    "UC1IT2", "UC2IT2", "UP1IT2", "UP2IT2", "ABBIT2", "FURIT2",
                    "RVDIT2", "RDNIT2", "RDTIT2", "RLTIT2", "PRTIT2", "USRIT2",
                    "WSTIT2", "FOMIT2"
                ) VALUES (
                    'A', :cmp, :brn, :itn, :col, :ser,
                    :idt, '01', :dcd, :dno, :seq, '00',
                    :na1, :na2, :tra, :des, :fwh, :twh,
                    :qt1, 0, :ct1, 0, 0, 0,
                    0, 0, 0, 0, 'W01', NULL,
                    NULL, :rdn, :rdt, 0, 'Y', 'Admin',
                    'WEB-APP', '1'
                )
            """)
            db.execute(sql_insert, {
                "cmp": company_code[:2],
                "brn": branch_code[:2],
                "itn": (it.item_code or "").strip()[:20],
                "col": (it.color_code or "").strip()[:4],
                "ser": it.frame_no.strip()[:20],
                "idt": doc_date_num,
                "dcd": doc_code[:3],
                "dno": new_doc_no,
                "seq": seq_no,
                "na1": (it.remarks_1 or req.remarks_1 or "").strip()[:30],
                "na2": (it.remarks_2 or req.remarks_2 or "").strip()[:30],
                "tra": float(it.transfer_amount or 0.0),
                "des": desc.strip()[:30],
                "fwh": (it.from_whs or req.from_whs or "GD1").strip()[:3],
                "twh": (it.to_whs or req.to_whs or "W00").strip()[:3],
                "qt1": float(it.qty or 1.0),
                "ct1": float(it.unit_cost or 0.0),
                "rdn": (it.ref_doc or "").strip()[:15],
                "rdt": ref_dt_num,
            })
            inserted_items.append({
                "doc_no": new_doc_no,
                "seq_no": seq_no,
                "frame_no": it.frame_no.strip(),
                "item_code": it.item_code,
                "qty": float(it.qty or 1.0),
                "unit_cost": float(it.unit_cost or 0.0),
            })

            # 4. Update or insert into BIKSTY
            sql_sty = text("""
                INSERT INTO iszdta."BIKSTY" ("STSSTY", "SERSTY", "TATSTY", "EATSTY")
                VALUES ('A', :ser, :item_name, :item_name)
                ON CONFLICT ("SERSTY") DO UPDATE
                SET "STSSTY" = 'A'
            """)
            try:
                db.execute(sql_sty, {"ser": it.frame_no.strip(), "item_name": it.item_name or ""})
            except Exception:
                pass

        db.commit()

        return {
            "success": True,
            "message": f"จัดทำใบรับรถเข้าอู่สำเร็จ เลขที่เอกสาร {doc_code}/{new_doc_no}",
            "doc_code": doc_code,
            "doc_no": new_doc_no,
            "doc_date_formatted": format_as400_date(doc_date_num),
            "item_count": len(inserted_items),
            "items": inserted_items,
        }

    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"เกิดข้อผิดพลาดในการบันทึกเอกสาร: {str(e)}")


# ─── Cancel / Void ICM210 Workshop Transfer ───
@router.delete("/icm210/{doc_code}/{doc_no}")
def cancel_icm210_workshop_transfer(
    doc_code: str,
    doc_no: int,
    company: str = Query("99"),
    branch: str = Query("00"),
    db: Session = Depends(get_db),
):
    """
    Cancel/Void Workshop Inward Transfer voucher (ICM210S SCRN04 Cancel Voucher)
    """
    sql = text("""
        SELECT COUNT(*) 
        FROM iszdta."BIKIT2"
        WHERE TRIM("CMPIT2") = :cmp AND TRIM("BRNIT2") = :brn
          AND TRIM("DCDIT2") = :dcd AND "DNOIT2" = :dno
    """)
    cnt = db.execute(sql, {"cmp": company.strip(), "brn": branch.strip(), "dcd": doc_code.strip(), "dno": doc_no}).scalar()
    if not cnt:
        raise HTTPException(status_code=404, detail="Document not found")

    try:
        db.execute(text("""
            DELETE FROM iszdta."BIKIT2"
            WHERE TRIM("CMPIT2") = :cmp AND TRIM("BRNIT2") = :brn
              AND TRIM("DCDIT2") = :dcd AND "DNOIT2" = :dno
        """), {"cmp": company.strip(), "brn": branch.strip(), "dcd": doc_code.strip(), "dno": doc_no})
        db.commit()
        return {"success": True, "message": f"ยกเลิกเอกสาร {doc_code}/{doc_no} เรียบร้อยแล้ว"}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"เกิดข้อผิดพลาดในการยกเลิกเอกสาร: {str(e)}")


# ─────────────────────────────────────────────────────────────────────────────
# 3. ICM220C: บันทึก/แก้ไข โอนรถออกจากอู่ต่อเติม (Transfer Out from Workshop)
# ─────────────────────────────────────────────────────────────────────────────
@router.get("/icm220")
def list_icm220_transfer_out(
    doc_code: Optional[str] = Query("222"),
    from_whs: Optional[str] = Query(None),
    to_whs: Optional[str] = Query(None),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Transfer Out from Workshop records (ICM220C - BIKIT2)
    Supports filtering by doc_code (222/221/ALL), warehouses, date range, and search keyword.
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if doc_code and doc_code.strip() != "ALL":
        conditions.append('TRIM(t."DCDIT2") = :dcd')
        params["dcd"] = doc_code.strip()

    if from_whs and from_whs.strip() != "ALL":
        conditions.append('TRIM(t."FWHIT2") = :fwh')
        params["fwh"] = from_whs.strip()

    if to_whs and to_whs.strip() != "ALL":
        conditions.append('TRIM(t."TWHIT2") = :twh')
        params["twh"] = to_whs.strip()

    if date_from:
        d_from = parse_date_to_as400(date_from)
        if d_from:
            conditions.append('t."IDTIT2" >= :d_from')
            params["d_from"] = d_from

    if date_to:
        d_to = parse_date_to_as400(date_to)
        if d_to:
            conditions.append('t."IDTIT2" <= :d_to')
            params["d_to"] = d_to

    if search:
        s = f"%{search.strip()}%"
        conditions.append("""
            (TRIM(t."SERIT2") ILIKE :s 
             OR TRIM(t."ITNIT2") ILIKE :s 
             OR CAST(t."DNOIT2" AS TEXT) ILIKE :s 
             OR TRIM(p."TN1PM1") ILIKE :s
             OR TRIM(t."RDNIT2") ILIKE :s
             OR TRIM(t."DESIT2") ILIKE :s)
        """)
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            t."STSIT2" AS status,
            TRIM(t."CMPIT2") AS company_code,
            TRIM(t."BRNIT2") AS branch_code,
            TRIM(t."DCDIT2") AS doc_code,
            t."DNOIT2" AS doc_no,
            t."SEQIT2" AS seq_no,
            t."IDTIT2" AS doc_date,
            TRIM(t."SERIT2") AS frame_no,
            TRIM(t."ITNIT2") AS item_code,
            TRIM(p."TN1PM1") AS item_name,
            TRIM(t."COLIT2") AS color_code,
            TRIM(c."TNMCDE") AS color_name,
            TRIM(t."FWHIT2") AS from_whs,
            TRIM(wf."TNMCDE") AS from_whs_name,
            TRIM(t."TWHIT2") AS to_whs,
            TRIM(wt."TNMCDE") AS to_whs_name,
            COALESCE(t."QT1IT2", 0) AS qty,
            COALESCE(t."CT1IT2", 0) AS unit_cost,
            (COALESCE(t."QT1IT2", 0) * COALESCE(t."CT1IT2", 0)) AS total_amount,
            COALESCE(t."TRAIT2", 0) AS transfer_amount,
            TRIM(t."RDNIT2") AS ref_doc,
            t."RDTIT2" AS ref_date,
            TRIM(t."NA1IT2") AS remarks_1,
            TRIM(t."NA2IT2") AS remarks_2,
            TRIM(t."DESIT2") AS description
        FROM iszdta."BIKIT2" t
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(t."ITNIT2") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKCDE" c ON c."CIDCDE" = 'IC' AND TRIM(c."CNOCDE") = TRIM(t."COLIT2")
        LEFT JOIN iszdta."BIKCDE" wf ON wf."CIDCDE" = 'WH' AND TRIM(wf."CNOCDE") = TRIM(t."FWHIT2")
        LEFT JOIN iszdta."BIKCDE" wt ON wt."CIDCDE" = 'WH' AND TRIM(wt."CNOCDE") = TRIM(t."TWHIT2")
        WHERE {where_clause}
        ORDER BY t."IDTIT2" DESC, t."DNOIT2" DESC, t."SEQIT2" ASC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    total_qty = 0.0
    total_amount = 0.0
    total_transfer = 0.0

    for r in rows:
        item = dict(r)
        item["doc_date_formatted"] = format_as400_date(item["doc_date"])
        item["ref_date_formatted"] = format_as400_date(item["ref_date"])
        item["doc_no"] = int(item["doc_no"]) if item["doc_no"] is not None else 0
        item["qty"] = float(item["qty"])
        item["unit_cost"] = float(item["unit_cost"])
        item["total_amount"] = float(item["total_amount"])
        item["transfer_amount"] = float(item["transfer_amount"])
        total_qty += item["qty"]
        total_amount += item["total_amount"]
        total_transfer += item["transfer_amount"]
        items.append(item)

    return {
        "total": len(items),
        "total_qty": total_qty,
        "total_amount": round(total_amount, 2),
        "total_transfer_amount": round(total_transfer, 2),
        "items": items,
    }


# ─── Single ICM220 Document Detail (View / Print / Edit) ───
@router.get("/icm220/{doc_code}/{doc_no}")
def get_icm220_voucher_detail(
    doc_code: str,
    doc_no: int,
    company: str = Query("99"),
    branch: str = Query("00"),
    db: Session = Depends(get_db),
):
    """
    Get full Workshop Outward Transfer voucher details (header + line items)
    """
    sql = text("""
        SELECT 
            t."STSIT2" AS status,
            TRIM(t."CMPIT2") AS company_code,
            TRIM(t."BRNIT2") AS branch_code,
            TRIM(t."DCDIT2") AS doc_code,
            t."DNOIT2" AS doc_no,
            t."SEQIT2" AS seq_no,
            t."IDTIT2" AS doc_date,
            TRIM(t."SERIT2") AS frame_no,
            TRIM(t."ITNIT2") AS item_code,
            TRIM(p."TN1PM1") AS item_name,
            TRIM(t."COLIT2") AS color_code,
            TRIM(c."TNMCDE") AS color_name,
            TRIM(t."FWHIT2") AS from_whs,
            TRIM(wf."TNMCDE") AS from_whs_name,
            TRIM(t."TWHIT2") AS to_whs,
            TRIM(wt."TNMCDE") AS to_whs_name,
            COALESCE(t."QT1IT2", 0) AS qty,
            COALESCE(t."CT1IT2", 0) AS unit_cost,
            (COALESCE(t."QT1IT2", 0) * COALESCE(t."CT1IT2", 0)) AS total_amount,
            COALESCE(t."TRAIT2", 0) AS transfer_amount,
            TRIM(t."RDNIT2") AS ref_doc,
            t."RDTIT2" AS ref_date,
            TRIM(t."NA1IT2") AS remarks_1,
            TRIM(t."NA2IT2") AS remarks_2,
            TRIM(t."DESIT2") AS description
        FROM iszdta."BIKIT2" t
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(t."ITNIT2") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKCDE" c ON c."CIDCDE" = 'IC' AND TRIM(c."CNOCDE") = TRIM(t."COLIT2")
        LEFT JOIN iszdta."BIKCDE" wf ON wf."CIDCDE" = 'WH' AND TRIM(wf."CNOCDE") = TRIM(t."FWHIT2")
        LEFT JOIN iszdta."BIKCDE" wt ON wt."CIDCDE" = 'WH' AND TRIM(wt."CNOCDE") = TRIM(t."TWHIT2")
        WHERE TRIM(t."CMPIT2") = :cmp AND TRIM(t."BRNIT2") = :brn
          AND TRIM(t."DCDIT2") = :dcd AND t."DNOIT2" = :dno
        ORDER BY t."SEQIT2" ASC
    """)
    rows = db.execute(sql, {"cmp": company.strip(), "brn": branch.strip(), "dcd": doc_code.strip(), "dno": doc_no}).mappings().fetchall()
    if not rows:
        raise HTTPException(status_code=404, detail="Document not found")

    items = []
    total_qty = 0.0
    total_amount = 0.0
    total_transfer = 0.0
    first = dict(rows[0])
    
    for r in rows:
        d = dict(r)
        d["doc_date_formatted"] = format_as400_date(d["doc_date"])
        d["ref_date_formatted"] = format_as400_date(d["ref_date"])
        d["qty"] = float(d["qty"])
        d["unit_cost"] = float(d["unit_cost"])
        d["total_amount"] = float(d["total_amount"])
        d["transfer_amount"] = float(d["transfer_amount"])
        total_qty += d["qty"]
        total_amount += d["total_amount"]
        total_transfer += d["transfer_amount"]
        items.append(d)

    return {
        "company_code": first["company_code"],
        "branch_code": first["branch_code"],
        "doc_code": first["doc_code"],
        "doc_no": int(first["doc_no"]),
        "doc_date": int(first["doc_date"]),
        "doc_date_formatted": format_as400_date(first["doc_date"]),
        "from_whs": first["from_whs"],
        "from_whs_name": first["from_whs_name"],
        "to_whs": first["to_whs"],
        "to_whs_name": first["to_whs_name"],
        "total_qty": total_qty,
        "total_amount": round(total_amount, 2),
        "total_transfer_amount": round(total_transfer, 2),
        "items": items,
    }


# ─── Create ICM220 Workshop Outward Transfer ───
@router.post("/icm220")
def create_icm220_transfer_out(
    req: ICM220CreateRequest,
    db: Session = Depends(get_db),
):
    """
    Create a new Workshop Outward Transfer voucher (ICM220 - BIKIT2 / BIKNB1 / BIKSTY)
    """
    company_code = (req.company_code or "99").strip()
    branch_code = (req.branch_code or "00").strip()
    doc_code = (req.doc_code or "222").strip()

    doc_date_num = parse_date_to_as400(req.doc_date)
    if not doc_date_num:
        raise HTTPException(status_code=400, detail="รูปแบบวันที่ไม่ถูกต้อง (ต้องเป็น DD/MM/YY)")

    # Extract month for BIKNB1 (e.g. 261001 -> month 10)
    date_str = str(doc_date_num).zfill(6)
    month = int(date_str[2:4]) if 1 <= int(date_str[2:4]) <= 12 else 1
    month_col = f"N{str(month).zfill(2)}NB1"

    # Normalize items list (supports both multi-item list and flat single-item payload)
    lines_to_insert = req.items
    if not lines_to_insert and req.frame_no:
        lines_to_insert = [
            ICM220ItemLine(
                frame_no=req.frame_no,
                item_code=req.item_code or "",
                item_name=req.item_name or "",
                color_code=req.color_code or "",
                from_whs=req.from_whs or "W00",
                to_whs=req.to_whs or "GD1",
                qty=req.qty or 1.0,
                unit_cost=req.unit_cost or 0.0,
                transfer_amount=req.transfer_amount or 0.0,
                ref_doc=req.ref_doc or "",
                ref_date=req.ref_date or "",
                description=req.description or "",
                remarks_1=req.remarks_1 or "",
                remarks_2=req.remarks_2 or "",
            )
        ]

    if not lines_to_insert:
        raise HTTPException(status_code=400, detail="กรุณาระบุรายการรถยนต์อย่างน้อย 1 รายการ")

    try:
        # 1. Get next running number from BIKNB1 with row lock
        base_no = month * 10000
        sql_nb = text(f"""
            SELECT "{month_col}"
            FROM iszdta."BIKNB1"
            WHERE TRIM("CMPNB1") = :c AND TRIM("BRNNB1") = :b AND TRIM("DCDNB1") = :d AND "YARNB1" = :y
            FOR UPDATE
        """)
        nb_val = db.execute(sql_nb, {"c": company_code, "b": branch_code, "d": doc_code, "y": 26}).scalar()

        sql_max = text("""
            SELECT COALESCE(MAX("DNOIT2"), :base)
            FROM iszdta."BIKIT2"
            WHERE TRIM("CMPIT2") = :c AND TRIM("BRNIT2") = :b AND TRIM("DCDIT2") = :d
              AND "DNOIT2" >= :base AND "DNOIT2" < :next_base
        """)
        max_dno = db.execute(sql_max, {
            "c": company_code, "b": branch_code, "d": doc_code,
            "base": base_no, "next_base": (month + 1) * 10000
        }).scalar() or base_no

        new_doc_no = int(max(int(nb_val or base_no), int(max_dno)) + 1)

        # 2. Update BIKNB1
        db.execute(text(f"""
            UPDATE iszdta."BIKNB1"
            SET "{month_col}" = :new_no
            WHERE TRIM("CMPNB1") = :c AND TRIM("BRNNB1") = :b AND TRIM("DCDNB1") = :d AND "YARNB1" = :y
        """), {"new_no": new_doc_no, "c": company_code, "b": branch_code, "d": doc_code, "y": 26})

        # 3. Insert each item into BIKIT2
        inserted_items = []
        for idx, it in enumerate(lines_to_insert):
            seq_no = (idx + 1) * 10
            ref_dt_num = parse_date_to_as400(it.ref_date) or doc_date_num
            desc = it.description or f"{it.to_whs} Rec. From {it.from_whs}"
            
            sql_insert = text("""
                INSERT INTO iszdta."BIKIT2" (
                    "STSIT2", "CMPIT2", "BRNIT2", "ITNIT2", "COLIT2", "SERIT2",
                    "IDTIT2", "MOVIT2", "DCDIT2", "DNOIT2", "SEQIT2", "DEPIT2",
                    "NA1IT2", "NA2IT2", "TRAIT2", "DESIT2", "FWHIT2", "TWHIT2",
                    "QT1IT2", "QT2IT2", "CT1IT2", "CT2IT2", "AT1IT2", "AT2IT2",
                    "UC1IT2", "UC2IT2", "UP1IT2", "UP2IT2", "ABBIT2", "FURIT2",
                    "RVDIT2", "RDNIT2", "RDTIT2", "RLTIT2", "PRTIT2", "USRIT2",
                    "WSTIT2", "FOMIT2"
                ) VALUES (
                    'A', :cmp, :brn, :itn, :col, :ser,
                    :idt, '01', :dcd, :dno, :seq, '00',
                    :na1, :na2, :tra, :des, :fwh, :twh,
                    :qt1, 0, :ct1, 0, 0, 0,
                    0, 0, 0, 0, 'W01', NULL,
                    NULL, :rdn, :rdt, 0, 'Y', 'Admin',
                    'WEB-APP', '1'
                )
            """)
            db.execute(sql_insert, {
                "cmp": company_code[:2],
                "brn": branch_code[:2],
                "itn": (it.item_code or "").strip()[:20],
                "col": (it.color_code or "").strip()[:4],
                "ser": it.frame_no.strip()[:20],
                "idt": doc_date_num,
                "dcd": doc_code[:3],
                "dno": new_doc_no,
                "seq": seq_no,
                "na1": (it.remarks_1 or req.remarks_1 or "").strip()[:30],
                "na2": (it.remarks_2 or req.remarks_2 or "").strip()[:30],
                "tra": float(it.transfer_amount or req.transfer_amount or 0.0),
                "des": desc.strip()[:30],
                "fwh": (it.from_whs or req.from_whs or "W00").strip()[:3],
                "twh": (it.to_whs or req.to_whs or "GD1").strip()[:3],
                "qt1": float(it.qty or 1.0),
                "ct1": float(it.unit_cost or 0.0),
                "rdn": (it.ref_doc or "").strip()[:15],
                "rdt": ref_dt_num,
            })
            inserted_items.append({
                "doc_no": new_doc_no,
                "seq_no": seq_no,
                "frame_no": it.frame_no.strip(),
                "item_code": it.item_code,
                "qty": float(it.qty or 1.0),
                "unit_cost": float(it.unit_cost or 0.0),
                "transfer_amount": float(it.transfer_amount or 0.0),
            })

            # 4. Update or insert into BIKSTY
            sql_sty = text("""
                INSERT INTO iszdta."BIKSTY" ("STSSTY", "SERSTY", "TATSTY", "EATSTY")
                VALUES ('A', :ser, :item_name, :item_name)
                ON CONFLICT ("SERSTY") DO UPDATE
                SET "STSSTY" = 'A'
            """)
            try:
                db.execute(sql_sty, {"ser": it.frame_no.strip(), "item_name": it.item_name or ""})
            except Exception:
                pass

        db.commit()

        return {
            "success": True,
            "message": f"จัดทำใบโอนรถออกจากอู่ต่อเติมสำเร็จ เลขที่เอกสาร {doc_code}/{new_doc_no}",
            "doc_code": doc_code,
            "doc_no": new_doc_no,
            "doc_date_formatted": format_as400_date(doc_date_num),
            "item_count": len(inserted_items),
            "items": inserted_items,
        }

    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"เกิดข้อผิดพลาดในการบันทึกเอกสาร: {str(e)}")


# ─── Cancel / Void ICM220 Workshop Outward Transfer ───
@router.delete("/icm220/{doc_code}/{doc_no}")
def cancel_icm220_transfer_out(
    doc_code: str,
    doc_no: int,
    company: str = Query("99"),
    branch: str = Query("00"),
    db: Session = Depends(get_db),
):
    """
    Cancel/Void Workshop Outward Transfer voucher (ICM220S SCRN04 Cancel Voucher)
    """
    sql = text("""
        SELECT COUNT(*) 
        FROM iszdta."BIKIT2"
        WHERE TRIM("CMPIT2") = :cmp AND TRIM("BRNIT2") = :brn
          AND TRIM("DCDIT2") = :dcd AND "DNOIT2" = :dno
    """)
    cnt = db.execute(sql, {"cmp": company.strip(), "brn": branch.strip(), "dcd": doc_code.strip(), "dno": doc_no}).scalar()
    if not cnt:
        raise HTTPException(status_code=404, detail="Document not found")

    try:
        db.execute(text("""
            DELETE FROM iszdta."BIKIT2"
            WHERE TRIM("CMPIT2") = :cmp AND TRIM("BRNIT2") = :brn
              AND TRIM("DCDIT2") = :dcd AND "DNOIT2" = :dno
        """), {"cmp": company.strip(), "brn": branch.strip(), "dcd": doc_code.strip(), "dno": doc_no})
        db.commit()
        return {"success": True, "message": f"ยกเลิกเอกสาร {doc_code}/{doc_no} เรียบร้อยแล้ว"}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"เกิดข้อผิดพลาดในการยกเลิกเอกสาร: {str(e)}")


# ─────────────────────────────────────────────────────────────────────────────
# 4. ICM230C: บันทึก/แก้ไข รับรถจากอู่ต่อเติม (Receive Return from Workshop)
# ─────────────────────────────────────────────────────────────────────────────
@router.get("/icm230")
def list_icm230_receive_return(
    doc_code: Optional[str] = Query(None),
    from_whs: Optional[str] = Query(None),
    to_whs: Optional[str] = Query(None),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Receive Return from Workshop records (ICM230C - BIKIT2)
    Supports filtering by doc_code, warehouses, date range, and search keyword.
    """
    if not isinstance(limit, int):
        limit = 500
    if not isinstance(offset, int):
        offset = 0

    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if isinstance(doc_code, str) and doc_code.strip() and doc_code.strip() != "ALL":
        conditions.append('TRIM(t."DCDIT2") = :dcd')
        params["dcd"] = doc_code.strip()

    if isinstance(from_whs, str) and from_whs.strip() and from_whs.strip() != "ALL":
        conditions.append('TRIM(t."FWHIT2") = :fwh')
        params["fwh"] = from_whs.strip()

    if isinstance(to_whs, str) and to_whs.strip() and to_whs.strip() != "ALL":
        conditions.append('TRIM(t."TWHIT2") = :twh')
        params["twh"] = to_whs.strip()

    if isinstance(date_from, str) and date_from.strip():
        d_from = parse_date_to_as400(date_from)
        if d_from:
            conditions.append('t."IDTIT2" >= :d_from')
            params["d_from"] = d_from

    if isinstance(date_to, str) and date_to.strip():
        d_to = parse_date_to_as400(date_to)
        if d_to:
            conditions.append('t."IDTIT2" <= :d_to')
            params["d_to"] = d_to

    if isinstance(search, str) and search.strip():
        s = f"%{search.strip()}%"
        conditions.append("""
            (TRIM(t."SERIT2") ILIKE :s 
             OR TRIM(t."ITNIT2") ILIKE :s 
             OR CAST(t."DNOIT2" AS TEXT) ILIKE :s 
             OR TRIM(p."TN1PM1") ILIKE :s
             OR TRIM(t."RDNIT2") ILIKE :s
             OR TRIM(t."DESIT2") ILIKE :s)
        """)
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            t."STSIT2" AS status,
            TRIM(t."CMPIT2") AS company_code,
            TRIM(t."BRNIT2") AS branch_code,
            TRIM(t."DCDIT2") AS doc_code,
            t."DNOIT2" AS doc_no,
            t."SEQIT2" AS seq_no,
            t."IDTIT2" AS doc_date,
            TRIM(t."SERIT2") AS frame_no,
            TRIM(t."ITNIT2") AS item_code,
            TRIM(p."TN1PM1") AS item_name,
            TRIM(t."COLIT2") AS color_code,
            TRIM(c."TNMCDE") AS color_name,
            TRIM(t."FWHIT2") AS from_whs,
            TRIM(wf."TNMCDE") AS from_whs_name,
            TRIM(t."TWHIT2") AS to_whs,
            TRIM(wt."TNMCDE") AS to_whs_name,
            COALESCE(t."QT1IT2", 0) AS qty,
            COALESCE(t."CT1IT2", 0) AS unit_cost,
            (COALESCE(t."QT1IT2", 0) * COALESCE(t."CT1IT2", 0)) AS total_amount,
            COALESCE(t."TRAIT2", 0) AS transfer_amount,
            TRIM(t."RDNIT2") AS ref_doc,
            t."RDTIT2" AS ref_date,
            TRIM(t."NA1IT2") AS remarks_1,
            TRIM(t."NA2IT2") AS remarks_2,
            TRIM(t."DESIT2") AS description
        FROM iszdta."BIKIT2" t
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(t."ITNIT2") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKCDE" c ON c."CIDCDE" = 'IC' AND TRIM(c."CNOCDE") = TRIM(t."COLIT2")
        LEFT JOIN iszdta."BIKCDE" wf ON wf."CIDCDE" = 'WH' AND TRIM(wf."CNOCDE") = TRIM(t."FWHIT2")
        LEFT JOIN iszdta."BIKCDE" wt ON wt."CIDCDE" = 'WH' AND TRIM(wt."CNOCDE") = TRIM(t."TWHIT2")
        WHERE {where_clause}
        ORDER BY t."IDTIT2" DESC, t."DNOIT2" DESC, t."SEQIT2" ASC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    total_qty = 0.0
    total_amount = 0.0
    total_transfer = 0.0

    for r in rows:
        item = dict(r)
        item["doc_date_formatted"] = format_as400_date(item["doc_date"])
        item["ref_date_formatted"] = format_as400_date(item["ref_date"])
        item["doc_no"] = int(item["doc_no"]) if item["doc_no"] is not None else 0
        item["qty"] = float(item["qty"])
        item["unit_cost"] = float(item["unit_cost"])
        item["total_amount"] = float(item["total_amount"])
        item["transfer_amount"] = float(item["transfer_amount"])
        total_qty += item["qty"]
        total_amount += item["total_amount"]
        total_transfer += item["transfer_amount"]
        items.append(item)

    return {
        "total": len(items),
        "total_qty": total_qty,
        "total_amount": round(total_amount, 2),
        "total_transfer_amount": round(total_transfer, 2),
        "items": items,
    }


# ─── Single ICM230 Document Detail (View / Print / Edit) ───
@router.get("/icm230/{doc_code}/{doc_no}")
def get_icm230_voucher_detail(
    doc_code: str,
    doc_no: int,
    company: str = Query("99"),
    branch: str = Query("00"),
    db: Session = Depends(get_db),
):
    """
    Get full Receive Return from Workshop voucher details (header + line items)
    """
    sql = text("""
        SELECT 
            t."STSIT2" AS status,
            TRIM(t."CMPIT2") AS company_code,
            TRIM(t."BRNIT2") AS branch_code,
            TRIM(t."DCDIT2") AS doc_code,
            t."DNOIT2" AS doc_no,
            t."SEQIT2" AS seq_no,
            t."IDTIT2" AS doc_date,
            TRIM(t."SERIT2") AS frame_no,
            TRIM(t."ITNIT2") AS item_code,
            TRIM(p."TN1PM1") AS item_name,
            TRIM(t."COLIT2") AS color_code,
            TRIM(c."TNMCDE") AS color_name,
            TRIM(t."FWHIT2") AS from_whs,
            TRIM(wf."TNMCDE") AS from_whs_name,
            TRIM(t."TWHIT2") AS to_whs,
            TRIM(wt."TNMCDE") AS to_whs_name,
            COALESCE(t."QT1IT2", 0) AS qty,
            COALESCE(t."CT1IT2", 0) AS unit_cost,
            (COALESCE(t."QT1IT2", 0) * COALESCE(t."CT1IT2", 0)) AS total_amount,
            COALESCE(t."TRAIT2", 0) AS transfer_amount,
            TRIM(t."RDNIT2") AS ref_doc,
            t."RDTIT2" AS ref_date,
            TRIM(t."NA1IT2") AS remarks_1,
            TRIM(t."NA2IT2") AS remarks_2,
            TRIM(t."DESIT2") AS description
        FROM iszdta."BIKIT2" t
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(t."ITNIT2") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKCDE" c ON c."CIDCDE" = 'IC' AND TRIM(c."CNOCDE") = TRIM(t."COLIT2")
        LEFT JOIN iszdta."BIKCDE" wf ON wf."CIDCDE" = 'WH' AND TRIM(wf."CNOCDE") = TRIM(t."FWHIT2")
        LEFT JOIN iszdta."BIKCDE" wt ON wt."CIDCDE" = 'WH' AND TRIM(wt."CNOCDE") = TRIM(t."TWHIT2")
        WHERE TRIM(t."CMPIT2") = :cmp AND TRIM(t."BRNIT2") = :brn
          AND TRIM(t."DCDIT2") = :dcd AND t."DNOIT2" = :dno
        ORDER BY t."SEQIT2" ASC
    """)
    cmp_val = company.strip() if isinstance(company, str) else "99"
    brn_val = branch.strip() if isinstance(branch, str) else "00"
    rows = db.execute(sql, {"cmp": cmp_val, "brn": brn_val, "dcd": doc_code.strip(), "dno": doc_no}).mappings().fetchall()
    if not rows:
        raise HTTPException(status_code=404, detail="Document not found")

    items = []
    total_qty = 0.0
    total_amount = 0.0
    total_transfer = 0.0
    first = dict(rows[0])
    
    for r in rows:
        d = dict(r)
        d["doc_date_formatted"] = format_as400_date(d["doc_date"])
        d["ref_date_formatted"] = format_as400_date(d["ref_date"])
        d["qty"] = float(d["qty"])
        d["unit_cost"] = float(d["unit_cost"])
        d["total_amount"] = float(d["total_amount"])
        d["transfer_amount"] = float(d["transfer_amount"])
        total_qty += d["qty"]
        total_amount += d["total_amount"]
        total_transfer += d["transfer_amount"]
        items.append(d)

    return {
        "company_code": first["company_code"],
        "branch_code": first["branch_code"],
        "doc_code": first["doc_code"],
        "doc_no": int(first["doc_no"]),
        "doc_date": int(first["doc_date"]),
        "doc_date_formatted": format_as400_date(first["doc_date"]),
        "from_whs": first["from_whs"],
        "from_whs_name": first["from_whs_name"],
        "to_whs": first["to_whs"],
        "to_whs_name": first["to_whs_name"],
        "total_qty": total_qty,
        "total_amount": round(total_amount, 2),
        "total_transfer_amount": round(total_transfer, 2),
        "items": items,
    }


# ─── Create ICM230 Receive Return from Workshop ───
@router.post("/icm230")
def create_icm230_receive_return(
    req: ICM230CreateRequest,
    db: Session = Depends(get_db),
):
    """
    Create a new Receive Return from Workshop voucher (ICM230 - BIKIT2 / BIKNB1 / BIKSTY)
    """
    company_code = (req.company_code or "99").strip()
    branch_code = (req.branch_code or "00").strip()
    doc_code = (req.doc_code or "220").strip()

    doc_date_num = parse_date_to_as400(req.doc_date)
    if not doc_date_num:
        raise HTTPException(status_code=400, detail="รูปแบบวันที่ไม่ถูกต้อง (ต้องเป็น DD/MM/YY)")

    # Extract month for BIKNB1 (e.g. 261001 -> month 10)
    date_str = str(doc_date_num).zfill(6)
    month = int(date_str[2:4]) if 1 <= int(date_str[2:4]) <= 12 else 1
    month_col = f"N{str(month).zfill(2)}NB1"

    # Normalize items list (supports both multi-item list and flat single-item payload)
    lines_to_insert = req.items
    if not lines_to_insert and req.frame_no:
        lines_to_insert = [
            ICM230ItemLine(
                frame_no=req.frame_no,
                item_code=req.item_code or "",
                item_name=req.item_name or "",
                color_code=req.color_code or "",
                from_whs=req.from_whs or "W00",
                to_whs=req.to_whs or "GD1",
                qty=req.qty or 1.0,
                unit_cost=req.unit_cost or 0.0,
                transfer_amount=req.transfer_amount or 0.0,
                ref_doc=req.ref_doc or "",
                ref_date=req.ref_date or "",
                description=req.description or "",
                remarks_1=req.remarks_1 or "",
                remarks_2=req.remarks_2 or "",
            )
        ]

    if not lines_to_insert:
        raise HTTPException(status_code=400, detail="กรุณาระบุรายการรถยนต์อย่างน้อย 1 รายการ")

    try:
        # 1. Get next running number from BIKNB1 with row lock
        base_no = month * 10000
        sql_nb = text(f"""
            SELECT "{month_col}"
            FROM iszdta."BIKNB1"
            WHERE TRIM("CMPNB1") = :c AND TRIM("BRNNB1") = :b AND TRIM("DCDNB1") = :d AND "YARNB1" = :y
            FOR UPDATE
        """)
        nb_val = db.execute(sql_nb, {"c": company_code, "b": branch_code, "d": doc_code, "y": 26}).scalar()

        sql_max = text("""
            SELECT COALESCE(MAX("DNOIT2"), :base)
            FROM iszdta."BIKIT2"
            WHERE TRIM("CMPIT2") = :c AND TRIM("BRNIT2") = :b AND TRIM("DCDIT2") = :d
              AND "DNOIT2" >= :base AND "DNOIT2" < :next_base
        """)
        max_dno = db.execute(sql_max, {
            "c": company_code, "b": branch_code, "d": doc_code,
            "base": base_no, "next_base": (month + 1) * 10000
        }).scalar() or base_no

        new_doc_no = int(max(int(nb_val or base_no), int(max_dno)) + 1)

        # 2. Update BIKNB1
        db.execute(text(f"""
            UPDATE iszdta."BIKNB1"
            SET "{month_col}" = :new_no
            WHERE TRIM("CMPNB1") = :c AND TRIM("BRNNB1") = :b AND TRIM("DCDNB1") = :d AND "YARNB1" = :y
        """), {"new_no": new_doc_no, "c": company_code, "b": branch_code, "d": doc_code, "y": 26})

        # 3. Insert each item into BIKIT2
        inserted_items = []
        for idx, it in enumerate(lines_to_insert):
            seq_no = (idx + 1) * 10
            ref_dt_num = parse_date_to_as400(it.ref_date) or doc_date_num
            desc = it.description or f"{it.to_whs} Rec. From {it.from_whs}"
            
            sql_insert = text("""
                INSERT INTO iszdta."BIKIT2" (
                    "STSIT2", "CMPIT2", "BRNIT2", "ITNIT2", "COLIT2", "SERIT2",
                    "IDTIT2", "MOVIT2", "DCDIT2", "DNOIT2", "SEQIT2", "DEPIT2",
                    "NA1IT2", "NA2IT2", "TRAIT2", "DESIT2", "FWHIT2", "TWHIT2",
                    "QT1IT2", "QT2IT2", "CT1IT2", "CT2IT2", "AT1IT2", "AT2IT2",
                    "UC1IT2", "UC2IT2", "UP1IT2", "UP2IT2", "ABBIT2", "FURIT2",
                    "RVDIT2", "RDNIT2", "RDTIT2", "RLTIT2", "PRTIT2", "USRIT2",
                    "WSTIT2", "FOMIT2"
                ) VALUES (
                    'A', :cmp, :brn, :itn, :col, :ser,
                    :idt, '01', :dcd, :dno, :seq, '00',
                    :na1, :na2, :tra, :des, :fwh, :twh,
                    :qt1, 0, :ct1, 0, 0, 0,
                    0, 0, 0, 0, 'GD1', NULL,
                    NULL, :rdn, :rdt, 0, 'Y', 'Admin',
                    'WEB-APP', '1'
                )
            """)
            db.execute(sql_insert, {
                "cmp": company_code[:2],
                "brn": branch_code[:2],
                "itn": (it.item_code or "").strip()[:20],
                "col": (it.color_code or "").strip()[:4],
                "ser": it.frame_no.strip()[:20],
                "idt": doc_date_num,
                "dcd": doc_code[:3],
                "dno": new_doc_no,
                "seq": seq_no,
                "na1": (it.remarks_1 or req.remarks_1 or "").strip()[:30],
                "na2": (it.remarks_2 or req.remarks_2 or "").strip()[:30],
                "tra": float(it.transfer_amount or req.transfer_amount or 0.0),
                "des": desc.strip()[:30],
                "fwh": (it.from_whs or req.from_whs or "W00").strip()[:3],
                "twh": (it.to_whs or req.to_whs or "GD1").strip()[:3],
                "qt1": float(it.qty or 1.0),
                "ct1": float(it.unit_cost or 0.0),
                "rdn": (it.ref_doc or "").strip()[:15],
                "rdt": ref_dt_num,
            })
            inserted_items.append({
                "doc_no": new_doc_no,
                "seq_no": seq_no,
                "frame_no": it.frame_no.strip(),
                "item_code": it.item_code,
                "qty": float(it.qty or 1.0),
                "unit_cost": float(it.unit_cost or 0.0),
                "transfer_amount": float(it.transfer_amount or 0.0),
            })

            # 4. Update or insert into BIKSTY (Active, updated name)
            try:
                exists = db.execute(text('SELECT 1 FROM iszdta."BIKSTY" WHERE TRIM("SERSTY") = :ser'), {"ser": it.frame_no.strip()[:20]}).scalar()
                if exists:
                    db.execute(text('UPDATE iszdta."BIKSTY" SET "STSSTY" = \'A\', "TATSTY" = :item_name WHERE TRIM("SERSTY") = :ser'), {
                        "ser": it.frame_no.strip()[:20],
                        "item_name": (it.item_name or it.item_code or "VEHICLE")[:30],
                    })
                else:
                    db.execute(text('INSERT INTO iszdta."BIKSTY" ("STSSTY", "SERSTY", "TATSTY", "EATSTY") VALUES (\'A\', :ser, :item_name, :item_name)'), {
                        "ser": it.frame_no.strip()[:20],
                        "item_name": (it.item_name or it.item_code or "VEHICLE")[:30],
                    })
            except Exception:
                pass

        db.commit()

        return {
            "success": True,
            "message": f"บันทึกรับรถจากอู่ต่อเติมสำเร็จ เลขที่เอกสาร {doc_code}/{new_doc_no}",
            "company_code": company_code,
            "branch_code": branch_code,
            "doc_code": doc_code,
            "doc_no": new_doc_no,
            "doc_date": doc_date_num,
            "doc_date_formatted": req.doc_date,
            "total_items": len(inserted_items),
            "items": inserted_items,
        }

    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"เกิดข้อผิดพลาดในการบันทึกเอกสาร: {str(e)}")


# ─── Cancel ICM230 Voucher ───
@router.post("/icm230/{doc_code}/{doc_no}/cancel")
def cancel_icm230_voucher(
    doc_code: str,
    doc_no: int,
    company: str = Query("99"),
    branch: str = Query("00"),
    db: Session = Depends(get_db),
):
    """
    Cancel Receive Return from Workshop voucher (mark STSIT2 = 'I' in BIKIT2)
    """
    try:
        sql = text("""
            UPDATE iszdta."BIKIT2"
            SET "STSIT2" = 'I'
            WHERE TRIM("CMPIT2") = :cmp AND TRIM("BRNIT2") = :brn
              AND TRIM("DCDIT2") = :dcd AND "DNOIT2" = :dno
        """)
        cmp_val = company.strip() if isinstance(company, str) else "99"
        brn_val = branch.strip() if isinstance(branch, str) else "00"
        res = db.execute(sql, {"cmp": cmp_val, "brn": brn_val, "dcd": doc_code.strip(), "dno": doc_no})
        if res.rowcount == 0:
            raise HTTPException(status_code=404, detail="ไม่พบเอกสารที่ต้องการยกเลิก")
        db.commit()
        return {"success": True, "message": f"ยกเลิกเอกสาร {doc_code}/{doc_no} เรียบร้อยแล้ว"}
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"เกิดข้อผิดพลาดในการยกเลิกเอกสาร: {str(e)}")



# ─────────────────────────────────────────────────────────────────────────────
# 5. ICM250C: ขั้นตอนการโอนออกสินค้า ระหว่างสาขา (Inter-branch Transfer Out)
# ─────────────────────────────────────────────────────────────────────────────
@router.get("/icm250")
def list_icm250_interbranch_transfer_out(
    doc_code: Optional[str] = Query("221"),
    from_whs: Optional[str] = Query(None),
    to_whs: Optional[str] = Query(None),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Inter-branch Transfer Out records (ICM250C - BIKIT2)
    Filters by MOVIT2 = '01' (Transfer Out) and doc_code (default 221).
    """
    conditions = ["t.\"MOVIT2\" = '01'"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if doc_code and isinstance(doc_code, str) and doc_code.strip() != "ALL":
        conditions.append('TRIM(t."DCDIT2") = :dcd')
        params["dcd"] = doc_code.strip()

    if from_whs and isinstance(from_whs, str) and from_whs.strip() and from_whs.strip() != "ALL":
        conditions.append('TRIM(t."FWHIT2") = :fwh')
        params["fwh"] = from_whs.strip()

    if to_whs and isinstance(to_whs, str) and to_whs.strip() and to_whs.strip() != "ALL":
        conditions.append('TRIM(t."TWHIT2") = :twh')
        params["twh"] = to_whs.strip()

    if date_from and isinstance(date_from, str) and date_from.strip():
        d_from = parse_date_to_as400(date_from)
        if d_from:
            conditions.append('t."IDTIT2" >= :d_from')
            params["d_from"] = d_from

    if date_to and isinstance(date_to, str) and date_to.strip():
        d_to = parse_date_to_as400(date_to)
        if d_to:
            conditions.append('t."IDTIT2" <= :d_to')
            params["d_to"] = d_to

    if search and isinstance(search, str) and search.strip():
        s = f"%{search.strip()}%"
        conditions.append('(TRIM(t."SERIT2") ILIKE :s OR TRIM(s."SNOSTY") ILIKE :s OR TRIM(t."ITNIT2") ILIKE :s OR TRIM(p."TN1PM1") ILIKE :s OR CAST(t."DNOIT2" AS TEXT) ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            t."STSIT2" AS status,
            t."CMPIT2" AS company_code,
            t."BRNIT2" AS branch_code,
            TRIM(t."DCDIT2") AS doc_code,
            t."DNOIT2" AS doc_no,
            t."SEQIT2" AS seq_no,
            t."IDTIT2" AS doc_date,
            TRIM(t."SERIT2") AS frame_no,
            COALESCE(TRIM(s."SNOSTY"), '') AS engine_no,
            TRIM(t."ITNIT2") AS item_code,
            COALESCE(TRIM(p."TN1PM1"), '') AS item_name,
            TRIM(t."COLIT2") AS color_code,
            COALESCE(TRIM(c."TNMCDE"), '') AS color_name,
            TRIM(t."FWHIT2") AS from_whs,
            COALESCE(TRIM(wf."TNMCDE"), TRIM(t."FWHIT2")) AS from_whs_name,
            TRIM(t."TWHIT2") AS to_whs,
            COALESCE(TRIM(wt."TNMCDE"), TRIM(t."TWHIT2")) AS to_whs_name,
            COALESCE(TRIM(t."ABBIT2"), '') AS dest_branch,
            COALESCE(t."QT1IT2", 0) AS qty,
            COALESCE(t."CT1IT2", 0) AS unit_cost,
            (COALESCE(t."QT1IT2", 0) * COALESCE(t."CT1IT2", 0)) AS total_amount,
            COALESCE(t."TRAIT2", 0) AS freight_amount,
            COALESCE(TRIM(t."DESIT2"), '') AS description,
            COALESCE(TRIM(t."NA1IT2"), '') AS remarks_1,
            COALESCE(TRIM(t."NA2IT2"), '') AS remarks_2
        FROM iszdta."BIKIT2" t
        LEFT JOIN iszdta."BIKSTY" s ON TRIM(t."SERIT2") = TRIM(s."SERSTY")
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(t."ITNIT2") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKCDE" c ON c."CIDCDE" = 'IC' AND TRIM(t."COLIT2") = TRIM(c."CNOCDE")
        LEFT JOIN iszdta."BIKCDE" wf ON wf."CIDCDE" = 'WH' AND TRIM(t."FWHIT2") = TRIM(wf."CNOCDE")
        LEFT JOIN iszdta."BIKCDE" wt ON wt."CIDCDE" = 'WH' AND TRIM(t."TWHIT2") = TRIM(wt."CNOCDE")
        WHERE {where_clause}
        ORDER BY t."DNOIT2" DESC, t."SEQIT2" ASC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    total_qty = 0.0
    total_amount = 0.0
    total_freight = 0.0

    for r in rows:
        item = dict(r)
        item["doc_date_formatted"] = format_as400_date(item["doc_date"])
        item["doc_no"] = int(item["doc_no"]) if item["doc_no"] is not None else 0
        item["seq_no"] = int(item["seq_no"]) if item["seq_no"] is not None else 0
        item["qty"] = float(item["qty"])
        item["unit_cost"] = float(item["unit_cost"])
        item["total_amount"] = float(item["total_amount"])
        item["freight_amount"] = float(item["freight_amount"])
        total_qty += item["qty"]
        total_amount += item["total_amount"]
        total_freight += item["freight_amount"]
        items.append(item)

    return {
        "total": len(items),
        "total_qty": total_qty,
        "total_amount": round(total_amount, 2),
        "total_freight": round(total_freight, 2),
        "items": items,
        "limit": limit,
        "offset": offset,
    }


# ─── Get ICM250 Voucher Detail for Preview & Print ───
@router.get("/icm250/{doc_code}/{doc_no}")
def get_icm250_voucher_detail(
    doc_code: str,
    doc_no: int,
    db: Session = Depends(get_db),
):
    """
    Get full voucher detail for Inter-branch Transfer Out (ICM250 - BIKIT2)
    Returns header, line items, totals, and 4 horizontal signatures.
    """
    clean_dcd = doc_code.strip()
    sql = text("""
        SELECT 
            t."STSIT2" AS status,
            t."CMPIT2" AS company_code,
            t."BRNIT2" AS branch_code,
            TRIM(t."DCDIT2") AS doc_code,
            t."DNOIT2" AS doc_no,
            t."SEQIT2" AS seq_no,
            t."IDTIT2" AS doc_date,
            TRIM(t."SERIT2") AS frame_no,
            COALESCE(TRIM(s."SNOSTY"), '') AS engine_no,
            TRIM(t."ITNIT2") AS item_code,
            COALESCE(TRIM(p."TN1PM1"), '') AS item_name,
            TRIM(t."COLIT2") AS color_code,
            COALESCE(TRIM(c."TNMCDE"), '') AS color_name,
            TRIM(t."FWHIT2") AS from_whs,
            COALESCE(TRIM(wf."TNMCDE"), TRIM(t."FWHIT2")) AS from_whs_name,
            TRIM(t."TWHIT2") AS to_whs,
            COALESCE(TRIM(wt."TNMCDE"), TRIM(t."TWHIT2")) AS to_whs_name,
            COALESCE(TRIM(t."ABBIT2"), '') AS dest_branch,
            COALESCE(t."QT1IT2", 0) AS qty,
            COALESCE(t."CT1IT2", 0) AS unit_cost,
            (COALESCE(t."QT1IT2", 0) * COALESCE(t."CT1IT2", 0)) AS total_amount,
            COALESCE(t."TRAIT2", 0) AS freight_amount,
            COALESCE(TRIM(t."DESIT2"), '') AS description,
            COALESCE(TRIM(t."NA1IT2"), '') AS remarks_1,
            COALESCE(TRIM(t."NA2IT2"), '') AS remarks_2
        FROM iszdta."BIKIT2" t
        LEFT JOIN iszdta."BIKSTY" s ON TRIM(t."SERIT2") = TRIM(s."SERSTY")
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(t."ITNIT2") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKCDE" c ON c."CIDCDE" = 'IC' AND TRIM(t."COLIT2") = TRIM(c."CNOCDE")
        LEFT JOIN iszdta."BIKCDE" wf ON wf."CIDCDE" = 'WH' AND TRIM(t."FWHIT2") = TRIM(wf."CNOCDE")
        LEFT JOIN iszdta."BIKCDE" wt ON wt."CIDCDE" = 'WH' AND TRIM(t."TWHIT2") = TRIM(wt."CNOCDE")
        WHERE TRIM(t."DCDIT2") = :dcd AND t."DNOIT2" = :dno AND t."MOVIT2" = '01'
        ORDER BY t."SEQIT2" ASC
    """)
    rows = db.execute(sql, {"dcd": clean_dcd, "dno": doc_no}).mappings().fetchall()
    if not rows:
        raise HTTPException(status_code=404, detail="ไม่พบใบโอนออกสินค้าระหว่างสาขาเลขที่นี้")

    first = dict(rows[0])
    items = []
    total_qty = 0.0
    total_cost = 0.0
    total_freight = 0.0

    for r in rows:
        it = dict(r)
        q = float(it["qty"] or 1)
        c = float(it["unit_cost"] or 0)
        tra = float(it["freight_amount"] or 0)
        tot = float(it["total_amount"] or (q * c))
        total_qty += q
        total_cost += tot
        total_freight += tra
        it["doc_date_formatted"] = format_as400_date(it["doc_date"])
        it["qty"] = q
        it["unit_cost"] = c
        it["total_amount"] = tot
        it["freight_amount"] = tra
        items.append(it)

    return {
        "doc_code": first["doc_code"],
        "doc_code_name": "โอนออกสินค้าระหว่างสาขา / คลังสินค้า",
        "doc_no": int(first["doc_no"]),
        "company_code": first["company_code"] or "99",
        "company_name": "บ.ระยองอีซูซุเซลส์ จก.",
        "branch_code": first["branch_code"] or "00",
        "branch_name": "สำนักงานใหญ่",
        "doc_date": int(first["doc_date"]) if first["doc_date"] else None,
        "doc_date_formatted": format_as400_date(first["doc_date"]),
        "from_whs": first["from_whs"],
        "from_whs_name": first["from_whs_name"],
        "to_whs": first["to_whs"],
        "to_whs_name": first["to_whs_name"],
        "dest_branch": first["dest_branch"],
        "description": first["description"],
        "remarks_1": first["remarks_1"],
        "remarks_2": first["remarks_2"],
        "total_qty": total_qty,
        "total_goods_cost": round(total_cost, 2),
        "total_freight_amount": round(total_freight, 2),
        "grand_total_amount": round(total_cost + total_freight, 2),
        "items": items,
        "signatures": [
            {"role": "พนักงานผู้ขอโอน / เบิกสินค้า (ผู้ส่งมอบ)", "name": "..................................................", "date": "....../....../......"},
            {"role": "พนักงานขับรถ / ขนส่ง (ผู้ควบคุมการขนย้าย)", "name": "..................................................", "date": "....../....../......"},
            {"role": "เจ้าหน้าที่ตรวจนับคลังสินค้าต้นทาง", "name": "..................................................", "date": "....../....../......"},
            {"role": "ผู้จัดการฝ่ายคลังสินค้า / ผู้มีอำนาจอนุมัติ", "name": "..................................................", "date": "....../....../......"}
        ]
    }


# ─── Create ICM250 Inter-branch Transfer Out ───
@router.post("/icm250")
def create_icm250_interbranch_transfer_out(
    req: ICM250CreateRequest,
    db: Session = Depends(get_db),
):
    """
    Create a new Inter-branch Transfer Out voucher (ICM250 - BIKIT2 / BIKNB1 / BIKSTY)
    Inserts both MOVIT2 = '01' (Outward) and MOVIT2 = '02' (Inward mirror) per AS/400 RPG lines 1207-1387!
    """
    company_code = (req.company_code or "99").strip()
    branch_code = (req.branch_code or "00").strip()
    doc_code = (req.doc_code or "221").strip()

    doc_date_num = parse_date_to_as400(req.doc_date)
    if not doc_date_num:
        raise HTTPException(status_code=400, detail="รูปแบบวันที่ไม่ถูกต้อง (ต้องเป็น DD/MM/YY)")

    # Extract month for BIKNB1 (e.g. 261001 -> month 10)
    date_str = str(doc_date_num).zfill(6)
    month = int(date_str[2:4]) if 1 <= int(date_str[2:4]) <= 12 else 1
    month_col = f"N{str(month).zfill(2)}NB1"

    # Normalize items list (supports both multi-item list and flat single-item payload)
    lines_to_insert = req.items
    if not lines_to_insert and req.frame_no:
        lines_to_insert = [
            ICM250ItemLine(
                frame_no=req.frame_no,
                engine_no=req.engine_no or "",
                item_code=req.item_code or "",
                item_name=req.item_name or "",
                color_code=req.color_code or "",
                from_whs=req.from_whs or "GD1",
                to_whs=req.to_whs or "W00",
                dest_branch=req.dest_branch or "W01",
                qty=req.qty or 1.0,
                unit_cost=req.unit_cost or 0.0,
                freight_amount=req.freight_amount or 0.0,
                description=req.description or "",
                remarks_1=req.remarks_1 or "",
                remarks_2=req.remarks_2 or "",
            )
        ]

    if not lines_to_insert:
        raise HTTPException(status_code=400, detail="กรุณาระบุรายการรถยนต์อย่างน้อย 1 รายการ")

    try:
        # 1. Get next running number from BIKNB1 with row lock
        base_no = month * 10000
        sql_nb = text(f"""
            SELECT "{month_col}"
            FROM iszdta."BIKNB1"
            WHERE TRIM("CMPNB1") = :c AND TRIM("BRNNB1") = :b AND TRIM("DCDNB1") = :d AND "YARNB1" = :y
            FOR UPDATE
        """)
        nb_val = db.execute(sql_nb, {"c": company_code, "b": branch_code, "d": doc_code, "y": 26}).scalar()

        sql_max = text("""
            SELECT COALESCE(MAX("DNOIT2"), :base)
            FROM iszdta."BIKIT2"
            WHERE TRIM("CMPIT2") = :c AND TRIM("BRNIT2") = :b AND TRIM("DCDIT2") = :d
              AND "DNOIT2" >= :base AND "DNOIT2" < :next_base
        """)
        max_dno = db.execute(sql_max, {
            "c": company_code, "b": branch_code, "d": doc_code,
            "base": base_no, "next_base": (month + 1) * 10000
        }).scalar() or base_no

        new_doc_no = int(max(int(nb_val or base_no), int(max_dno)) + 1)

        # 2. Update BIKNB1
        db.execute(text(f"""
            UPDATE iszdta."BIKNB1"
            SET "{month_col}" = :new_no
            WHERE TRIM("CMPNB1") = :c AND TRIM("BRNNB1") = :b AND TRIM("DCDNB1") = :d AND "YARNB1" = :y
        """), {"new_no": new_doc_no, "c": company_code, "b": branch_code, "d": doc_code, "y": 26})

        # 3. Insert each item into BIKIT2 (both MOV 01 Outward and MOV 02 Inward Contra)
        inserted_items = []
        for idx, it in enumerate(lines_to_insert):
            seq_out = (idx + 1) * 10
            seq_in = seq_out + 1
            f_wh = (it.from_whs or req.from_whs or "GD1").strip()[:3]
            t_wh = (it.to_whs or req.to_whs or "W00").strip()[:3]
            dest_brn = (it.dest_branch or req.dest_branch or "W01").strip()[:3]
            desc = (it.description or req.description or f"{t_wh} Rec. From {f_wh}").strip()[:30]
            na1 = (it.remarks_1 or req.remarks_1 or "").strip()[:30]
            na2 = (it.remarks_2 or req.remarks_2 or "").strip()[:30]
            tra_amt = float(it.freight_amount or req.freight_amount or 0.0)
            u_cost = float(it.unit_cost or 0.0)
            q = float(it.qty or 1.0)

            # Record 1: MOVIT2 = '01' (Transfer Out)
            sql_insert_out = text("""
                INSERT INTO iszdta."BIKIT2" (
                    "STSIT2", "CMPIT2", "BRNIT2", "ITNIT2", "COLIT2", "SERIT2",
                    "IDTIT2", "MOVIT2", "DCDIT2", "DNOIT2", "SEQIT2", "DEPIT2",
                    "NA1IT2", "NA2IT2", "TRAIT2", "DESIT2", "FWHIT2", "TWHIT2",
                    "QT1IT2", "QT2IT2", "CT1IT2", "CT2IT2", "AT1IT2", "AT2IT2",
                    "UC1IT2", "UC2IT2", "UP1IT2", "UP2IT2", "ABBIT2", "FURIT2",
                    "RVDIT2", "RDNIT2", "RDTIT2", "RLTIT2", "PRTIT2", "USRIT2",
                    "WSTIT2", "FOMIT2"
                ) VALUES (
                    'A', :cmp, :brn, :itn, :col, :ser,
                    :idt, '01', :dcd, :dno, :seq, '00',
                    :na1, :na2, :tra, :des, :fwh, :twh,
                    :qt1, 0, :ct1, 0, 0, 0,
                    0, 0, 0, 0, :abb, NULL,
                    NULL, NULL, :idt, 0, 'Y', 'Admin',
                    'WEB-APP', '1'
                )
            """)
            db.execute(sql_insert_out, {
                "cmp": company_code[:2],
                "brn": branch_code[:2],
                "itn": (it.item_code or "").strip()[:20],
                "col": (it.color_code or "").strip()[:4],
                "ser": it.frame_no.strip()[:20],
                "idt": doc_date_num,
                "dcd": doc_code[:3],
                "dno": new_doc_no,
                "seq": seq_out,
                "na1": na1,
                "na2": na2,
                "tra": tra_amt,
                "des": desc,
                "fwh": f_wh,
                "twh": t_wh,
                "qt1": q,
                "ct1": u_cost,
                "abb": dest_brn,
            })

            # Record 2: MOVIT2 = '02' (Transfer In contra - reversed warehouses per AS/400 lines 1341-1386)
            sql_insert_in = text("""
                INSERT INTO iszdta."BIKIT2" (
                    "STSIT2", "CMPIT2", "BRNIT2", "ITNIT2", "COLIT2", "SERIT2",
                    "IDTIT2", "MOVIT2", "DCDIT2", "DNOIT2", "SEQIT2", "DEPIT2",
                    "NA1IT2", "NA2IT2", "TRAIT2", "DESIT2", "FWHIT2", "TWHIT2",
                    "QT1IT2", "QT2IT2", "CT1IT2", "CT2IT2", "AT1IT2", "AT2IT2",
                    "UC1IT2", "UC2IT2", "UP1IT2", "UP2IT2", "ABBIT2", "FURIT2",
                    "RVDIT2", "RDNIT2", "RDTIT2", "RLTIT2", "PRTIT2", "USRIT2",
                    "WSTIT2", "FOMIT2"
                ) VALUES (
                    'A', :cmp, :brn, :itn, :col, :ser,
                    :idt, '02', :dcd, :dno, :seq, '00',
                    :na1, :na2, :tra, :des, :twh, :fwh,
                    :qt1, 0, :ct1, 0, 0, 0,
                    0, 0, 0, 0, :abb, NULL,
                    NULL, NULL, :idt, 0, 'Y', 'Admin',
                    'WEB-APP', '1'
                )
            """)
            db.execute(sql_insert_in, {
                "cmp": company_code[:2],
                "brn": branch_code[:2],
                "itn": (it.item_code or "").strip()[:20],
                "col": (it.color_code or "").strip()[:4],
                "ser": it.frame_no.strip()[:20],
                "idt": doc_date_num,
                "dcd": doc_code[:3],
                "dno": new_doc_no,
                "seq": seq_in,
                "na1": na1,
                "na2": na2,
                "tra": tra_amt,
                "des": desc,
                "fwh": f_wh,
                "twh": t_wh,
                "qt1": q,
                "ct1": u_cost,
                "abb": dest_brn,
            })

            inserted_items.append({
                "doc_no": new_doc_no,
                "seq_no": seq_out,
                "frame_no": it.frame_no.strip(),
                "engine_no": (it.engine_no or "").strip(),
                "item_code": it.item_code,
                "qty": q,
                "unit_cost": u_cost,
                "total_amount": round(q * u_cost, 2),
                "freight_amount": tra_amt,
            })

            # 4. Update BIKSTY
            sql_sty = text("""
                INSERT INTO iszdta."BIKSTY" ("STSSTY", "SERSTY", "SNOSTY", "TATSTY")
                VALUES ('A', :ser, :eng, :item_name)
                ON CONFLICT ("SERSTY") DO UPDATE
                SET "STSSTY" = 'A',
                    "SNOSTY" = CASE WHEN :eng != '' THEN :eng ELSE iszdta."BIKSTY"."SNOSTY" END
            """)
            try:
                db.execute(sql_sty, {
                    "ser": it.frame_no.strip(),
                    "eng": (it.engine_no or "").strip(),
                    "item_name": (it.item_name or "").strip()
                })
            except Exception:
                pass

        db.commit()

        return {
            "success": True,
            "message": f"บันทึกใบโอนออกสินค้าระหว่างสาขา เลขที่ {doc_code}/{new_doc_no} เรียบร้อยแล้ว",
            "doc_code": doc_code,
            "doc_no": new_doc_no,
            "doc_date": doc_date_num,
            "items": inserted_items,
        }
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"เกิดข้อผิดพลาดในการบันทึกเอกสาร: {str(e)}")


# ─── Cancel ICM250 Inter-branch Transfer Out ───
@router.delete("/icm250/{doc_code}/{doc_no}")
@router.post("/icm250/{doc_code}/{doc_no}/cancel")
def cancel_icm250_interbranch_transfer_out(
    doc_code: str,
    doc_no: int,
    company: str = Query("99"),
    branch: str = Query("00"),
    db: Session = Depends(get_db),
):
    """
    Cancel/Void Inter-branch Transfer Out voucher (mark STSIT2 = 'I' in BIKIT2)
    """
    clean_dcd = doc_code.strip()
    try:
        sql = text("""
            UPDATE iszdta."BIKIT2"
            SET "STSIT2" = 'I'
            WHERE TRIM("CMPIT2") = :cmp AND TRIM("BRNIT2") = :brn
              AND TRIM("DCDIT2") = :dcd AND "DNOIT2" = :dno
        """)
        cmp_val = company.strip() if isinstance(company, str) else "99"
        brn_val = branch.strip() if isinstance(branch, str) else "00"
        res = db.execute(sql, {"cmp": cmp_val, "brn": brn_val, "dcd": clean_dcd, "dno": doc_no})
        if res.rowcount == 0:
            raise HTTPException(status_code=404, detail="ไม่พบเอกสารที่ต้องการยกเลิก")
        db.commit()
        return {"success": True, "message": f"ยกเลิกเอกสาร {clean_dcd}/{doc_no} เรียบร้อยแล้ว"}
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"เกิดข้อผิดพลาดในการยกเลิกเอกสาร: {str(e)}")


# ─────────────────────────────────────────────────────────────────────────────
# 6. ICM260C: ขั้นตอนการโอนรับสินค้า ระหว่างสาขา (Inter-branch Transfer In)
# ─────────────────────────────────────────────────────────────────────────────
@router.get("/icm260")
def list_icm260_interbranch_transfer_in(
    doc_code: Optional[str] = Query("ALL"),
    from_whs: Optional[str] = Query(None),
    to_whs: Optional[str] = Query(None),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Inter-branch Transfer In records (ICM260C - BIKIT2)
    Filters by MOVIT2 = '02' (Transfer In) or fallback if legacy voucher has MOVIT2 = '01' only.
    """
    conditions = [
        """(
            t."MOVIT2" = '02' 
            OR (
                t."DCDIT2" IN ('220', '221', '222') 
                AND NOT EXISTS (
                    SELECT 1 FROM iszdta."BIKIT2" sub 
                    WHERE sub."DCDIT2" = t."DCDIT2" 
                      AND sub."DNOIT2" = t."DNOIT2" 
                      AND sub."MOVIT2" = '02'
                )
            )
        )"""
    ]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if doc_code and isinstance(doc_code, str) and doc_code.strip() != "ALL":
        conditions.append('TRIM(t."DCDIT2") = :dcd')
        params["dcd"] = doc_code.strip()
    else:
        conditions.append('TRIM(t."DCDIT2") IN (\'220\', \'221\', \'222\')')

    if from_whs and isinstance(from_whs, str) and from_whs.strip() and from_whs.strip() != "ALL":
        conditions.append('TRIM(t."FWHIT2") = :fwh')
        params["fwh"] = from_whs.strip()

    if to_whs and isinstance(to_whs, str) and to_whs.strip() and to_whs.strip() != "ALL":
        conditions.append('TRIM(t."TWHIT2") = :twh')
        params["twh"] = to_whs.strip()

    if date_from and isinstance(date_from, str) and date_from.strip():
        d_from = parse_date_to_as400(date_from)
        if d_from:
            conditions.append('t."IDTIT2" >= :d_from')
            params["d_from"] = d_from

    if date_to and isinstance(date_to, str) and date_to.strip():
        d_to = parse_date_to_as400(date_to)
        if d_to:
            conditions.append('t."IDTIT2" <= :d_to')
            params["d_to"] = d_to

    if search and isinstance(search, str) and search.strip():
        s = f"%{search.strip()}%"
        conditions.append('(TRIM(t."SERIT2") ILIKE :s OR TRIM(s."SNOSTY") ILIKE :s OR TRIM(t."ITNIT2") ILIKE :s OR TRIM(p."TN1PM1") ILIKE :s OR CAST(t."DNOIT2" AS TEXT) ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            t."STSIT2" AS status,
            t."CMPIT2" AS company_code,
            t."BRNIT2" AS branch_code,
            TRIM(t."DCDIT2") AS doc_code,
            t."DNOIT2" AS doc_no,
            t."SEQIT2" AS seq_no,
            t."IDTIT2" AS doc_date,
            TRIM(t."SERIT2") AS frame_no,
            COALESCE(TRIM(s."SNOSTY"), '') AS engine_no,
            TRIM(t."ITNIT2") AS item_code,
            COALESCE(TRIM(p."TN1PM1"), '') AS item_name,
            TRIM(t."COLIT2") AS color_code,
            COALESCE(TRIM(c."TNMCDE"), '') AS color_name,
            TRIM(t."FWHIT2") AS from_whs,
            COALESCE(TRIM(wf."TNMCDE"), TRIM(t."FWHIT2")) AS from_whs_name,
            TRIM(t."TWHIT2") AS to_whs,
            COALESCE(TRIM(wt."TNMCDE"), TRIM(t."TWHIT2")) AS to_whs_name,
            COALESCE(TRIM(t."ABBIT2"), '') AS dest_branch,
            COALESCE(t."QT1IT2", 0) AS qty,
            COALESCE(t."CT1IT2", 0) AS unit_cost,
            (COALESCE(t."QT1IT2", 0) * COALESCE(t."CT1IT2", 0)) AS total_amount,
            COALESCE(t."TRAIT2", 0) AS freight_amount,
            COALESCE(TRIM(t."DESIT2"), '') AS description,
            COALESCE(TRIM(t."NA1IT2"), '') AS remarks_1,
            COALESCE(TRIM(t."NA2IT2"), '') AS remarks_2,
            COALESCE(TRIM(t."RDNIT2"), '') AS ref_doc_no,
            t."RDTIT2" AS ref_doc_date
        FROM iszdta."BIKIT2" t
        LEFT JOIN iszdta."BIKSTY" s ON TRIM(t."SERIT2") = TRIM(s."SERSTY")
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(t."ITNIT2") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKCDE" c ON c."CIDCDE" = 'IC' AND TRIM(t."COLIT2") = TRIM(c."CNOCDE")
        LEFT JOIN iszdta."BIKCDE" wf ON wf."CIDCDE" = 'WH' AND TRIM(t."FWHIT2") = TRIM(wf."CNOCDE")
        LEFT JOIN iszdta."BIKCDE" wt ON wt."CIDCDE" = 'WH' AND TRIM(t."TWHIT2") = TRIM(wt."CNOCDE")
        WHERE {where_clause}
        ORDER BY t."DNOIT2" DESC, t."SEQIT2" ASC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    total_qty = 0.0
    total_amount = 0.0
    total_freight = 0.0

    for r in rows:
        item = dict(r)
        item["doc_date_formatted"] = format_as400_date(item["doc_date"])
        item["ref_doc_date_formatted"] = format_as400_date(item["ref_doc_date"])
        item["doc_no"] = int(item["doc_no"]) if item["doc_no"] is not None else 0
        item["seq_no"] = int(item["seq_no"]) if item["seq_no"] is not None else 0
        item["qty"] = float(item["qty"])
        item["unit_cost"] = float(item["unit_cost"])
        item["total_amount"] = float(item["total_amount"])
        item["freight_amount"] = float(item["freight_amount"])
        total_qty += item["qty"]
        total_amount += item["total_amount"]
        total_freight += item["freight_amount"]
        items.append(item)

    return {
        "total": len(items),
        "total_qty": total_qty,
        "total_amount": round(total_amount, 2),
        "total_freight": round(total_freight, 2),
        "items": items,
        "limit": limit,
        "offset": offset,
    }


# ─── Get ICM260 Voucher Detail for Preview & Print ───
@router.get("/icm260/{doc_code}/{doc_no}")
def get_icm260_voucher_detail(
    doc_code: str,
    doc_no: int,
    db: Session = Depends(get_db),
):
    """
    Get full voucher detail for Inter-branch Transfer In (ICM260 - BIKIT2)
    Returns header, line items, totals, and 4 horizontal receiving signatures.
    """
    clean_dcd = doc_code.strip()
    sql = text("""
        SELECT 
            t."STSIT2" AS status,
            t."CMPIT2" AS company_code,
            t."BRNIT2" AS branch_code,
            TRIM(t."DCDIT2") AS doc_code,
            t."DNOIT2" AS doc_no,
            t."SEQIT2" AS seq_no,
            t."IDTIT2" AS doc_date,
            TRIM(t."SERIT2") AS frame_no,
            COALESCE(TRIM(s."SNOSTY"), '') AS engine_no,
            TRIM(t."ITNIT2") AS item_code,
            COALESCE(TRIM(p."TN1PM1"), '') AS item_name,
            TRIM(t."COLIT2") AS color_code,
            COALESCE(TRIM(c."TNMCDE"), '') AS color_name,
            TRIM(t."FWHIT2") AS from_whs,
            COALESCE(TRIM(wf."TNMCDE"), TRIM(t."FWHIT2")) AS from_whs_name,
            TRIM(t."TWHIT2") AS to_whs,
            COALESCE(TRIM(wt."TNMCDE"), TRIM(t."TWHIT2")) AS to_whs_name,
            COALESCE(TRIM(t."ABBIT2"), '') AS dest_branch,
            COALESCE(t."QT1IT2", 0) AS qty,
            COALESCE(t."CT1IT2", 0) AS unit_cost,
            (COALESCE(t."QT1IT2", 0) * COALESCE(t."CT1IT2", 0)) AS total_amount,
            COALESCE(t."TRAIT2", 0) AS freight_amount,
            COALESCE(TRIM(t."DESIT2"), '') AS description,
            COALESCE(TRIM(t."NA1IT2"), '') AS remarks_1,
            COALESCE(TRIM(t."NA2IT2"), '') AS remarks_2,
            COALESCE(TRIM(t."RDNIT2"), '') AS ref_doc_no,
            t."RDTIT2" AS ref_doc_date
        FROM iszdta."BIKIT2" t
        LEFT JOIN iszdta."BIKSTY" s ON TRIM(t."SERIT2") = TRIM(s."SERSTY")
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(t."ITNIT2") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKCDE" c ON c."CIDCDE" = 'IC' AND TRIM(t."COLIT2") = TRIM(c."CNOCDE")
        LEFT JOIN iszdta."BIKCDE" wf ON wf."CIDCDE" = 'WH' AND TRIM(t."FWHIT2") = TRIM(wf."CNOCDE")
        LEFT JOIN iszdta."BIKCDE" wt ON wt."CIDCDE" = 'WH' AND TRIM(t."TWHIT2") = TRIM(wt."CNOCDE")
        WHERE TRIM(t."DCDIT2") = :dcd AND t."DNOIT2" = :dno
          AND (t."MOVIT2" = '02' OR NOT EXISTS (
              SELECT 1 FROM iszdta."BIKIT2" sub 
              WHERE sub."DCDIT2" = t."DCDIT2" AND sub."DNOIT2" = t."DNOIT2" AND sub."MOVIT2" = '02'
          ))
        ORDER BY t."SEQIT2" ASC
    """)
    rows = db.execute(sql, {"dcd": clean_dcd, "dno": doc_no}).mappings().fetchall()
    if not rows:
        raise HTTPException(status_code=404, detail="ไม่พบใบโอนรับสินค้าระหว่างสาขาเลขที่นี้")

    first = dict(rows[0])
    items = []
    total_qty = 0.0
    total_cost = 0.0
    total_freight = 0.0

    for r in rows:
        it = dict(r)
        q = float(it["qty"] or 1)
        c = float(it["unit_cost"] or 0)
        tra = float(it["freight_amount"] or 0)
        tot = float(it["total_amount"] or (q * c))
        total_qty += q
        total_cost += tot
        total_freight += tra
        it["doc_date_formatted"] = format_as400_date(it["doc_date"])
        it["ref_doc_date_formatted"] = format_as400_date(it["ref_doc_date"])
        it["qty"] = q
        it["unit_cost"] = c
        it["total_amount"] = tot
        it["freight_amount"] = tra
        items.append(it)

    return {
        "doc_code": first["doc_code"],
        "doc_code_name": "โอนรับสินค้าระหว่างสาขา / คลังสินค้า",
        "doc_no": int(first["doc_no"]),
        "company_code": first["company_code"] or "99",
        "company_name": "บ.ระยองอีซูซุเซลส์ จก.",
        "branch_code": first["branch_code"] or "00",
        "branch_name": "สำนักงานใหญ่",
        "doc_date": int(first["doc_date"]) if first["doc_date"] else None,
        "doc_date_formatted": format_as400_date(first["doc_date"]),
        "from_whs": first["from_whs"],
        "from_whs_name": first["from_whs_name"],
        "to_whs": first["to_whs"],
        "to_whs_name": first["to_whs_name"],
        "dest_branch": first["dest_branch"],
        "ref_doc_no": first["ref_doc_no"],
        "ref_doc_date": first["ref_doc_date"],
        "ref_doc_date_formatted": format_as400_date(first["ref_doc_date"]),
        "description": first["description"],
        "remarks_1": first["remarks_1"],
        "remarks_2": first["remarks_2"],
        "total_qty": total_qty,
        "total_goods_cost": round(total_cost, 2),
        "total_freight_amount": round(total_freight, 2),
        "grand_total_amount": round(total_cost + total_freight, 2),
        "items": items,
        "signatures": [
            {"role": "พนักงานผู้ขอโอน / ผู้จัดส่ง (ผู้ส่งมอบ)", "name": "..................................................", "date": "....../....../......"},
            {"role": "พนักงานขับรถ / ขนส่ง (ผู้ควบคุมการขนย้าย)", "name": "..................................................", "date": "....../....../......"},
            {"role": "เจ้าหน้าที่ตรวจรับคลังสินค้าปลายทาง (ผู้รับมอบ)", "name": "..................................................", "date": "....../....../......"},
            {"role": "ผู้จัดการฝ่ายคลังสินค้า / ผู้มีอำนาจอนุมัติ", "name": "..................................................", "date": "....../....../......"}
        ]
    }


# ─── Create ICM260 Inter-branch Transfer In ───
@router.post("/icm260")
def create_icm260_interbranch_transfer_in(
    req: ICM260CreateRequest,
    db: Session = Depends(get_db),
):
    """
    Create a new Inter-branch Transfer In voucher (ICM260 - BIKIT2 / BIKNB1 / BIKSTY)
    Inserts both MOVIT2 = '02' (Inward Receipt) and MOVIT2 = '01' (Outward Contra) per AS/400 RPG lines 1315-1368.
    """
    company_code = (req.company_code or "99").strip()
    branch_code = (req.branch_code or "00").strip()
    doc_code = (req.doc_code or "220").strip()

    doc_date_num = parse_date_to_as400(req.doc_date)
    if not doc_date_num:
        raise HTTPException(status_code=400, detail="รูปแบบวันที่ไม่ถูกต้อง (ต้องเป็น DD/MM/YY)")

    ref_doc_date_num = parse_date_to_as400(req.ref_doc_date) if req.ref_doc_date else doc_date_num

    # Extract month for BIKNB1 (e.g. 261001 -> month 10)
    date_str = str(doc_date_num).zfill(6)
    month = int(date_str[2:4]) if 1 <= int(date_str[2:4]) <= 12 else 1
    month_col = f"N{str(month).zfill(2)}NB1"

    # Normalize items list (supports both multi-item list and flat single-item payload)
    lines_to_insert = req.items
    if not lines_to_insert and req.frame_no:
        lines_to_insert = [
            ICM260ItemLine(
                frame_no=req.frame_no,
                engine_no=req.engine_no or "",
                item_code=req.item_code or "",
                item_name=req.item_name or "",
                color_code=req.color_code or "",
                from_whs=req.from_whs or "W00",
                to_whs=req.to_whs or "GD1",
                dest_branch=req.dest_branch or "00",
                qty=req.qty or 1.0,
                unit_cost=req.unit_cost or 0.0,
                freight_amount=req.freight_amount or 0.0,
                description=req.description or "",
                remarks_1=req.remarks_1 or "",
                remarks_2=req.remarks_2 or "",
            )
        ]

    if not lines_to_insert:
        raise HTTPException(status_code=400, detail="กรุณาระบุรายการรถยนต์อย่างน้อย 1 รายการ")

    try:
        # 1. Get next running number from BIKNB1 with row lock
        base_no = month * 10000
        sql_nb = text(f"""
            SELECT "{month_col}"
            FROM iszdta."BIKNB1"
            WHERE TRIM("CMPNB1") = :c AND TRIM("BRNNB1") = :b AND TRIM("DCDNB1") = :d AND "YARNB1" = :y
            FOR UPDATE
        """)
        nb_val = db.execute(sql_nb, {"c": company_code, "b": branch_code, "d": doc_code, "y": 26}).scalar()

        sql_max = text("""
            SELECT COALESCE(MAX("DNOIT2"), :base)
            FROM iszdta."BIKIT2"
            WHERE TRIM("CMPIT2") = :c AND TRIM("BRNIT2") = :b AND TRIM("DCDIT2") = :d
              AND "DNOIT2" >= :base AND "DNOIT2" < :next_base
        """)
        max_dno = db.execute(sql_max, {
            "c": company_code, "b": branch_code, "d": doc_code,
            "base": base_no, "next_base": (month + 1) * 10000
        }).scalar() or base_no

        new_doc_no = int(max(int(nb_val or base_no), int(max_dno)) + 1)

        # 2. Update BIKNB1
        db.execute(text(f"""
            UPDATE iszdta."BIKNB1"
            SET "{month_col}" = :new_no
            WHERE TRIM("CMPNB1") = :c AND TRIM("BRNNB1") = :b AND TRIM("DCDNB1") = :d AND "YARNB1" = :y
        """), {"new_no": new_doc_no, "c": company_code, "b": branch_code, "d": doc_code, "y": 26})

        # 3. Insert each item into BIKIT2
        # In AS/400 ICM260 RPG lines 1315-1368:
        # Line seq: MOVIT2 = '02' (Inward receipt) with FWH = to_whs, TWH = from_whs
        # Line seq+1: MOVIT2 = '01' (Outward contra) with FWH = from_whs, TWH = to_whs
        inserted_items = []
        for idx, it in enumerate(lines_to_insert):
            seq_in = (idx + 1) * 10
            seq_out = seq_in + 1
            f_wh = (it.from_whs or req.from_whs or "W00").strip()[:3]
            t_wh = (it.to_whs or req.to_whs or "GD1").strip()[:3]
            dest_brn = (it.dest_branch or req.dest_branch or "00").strip()[:3]
            desc = (it.description or req.description or f"{t_wh} Rec. From {f_wh}").strip()[:30]
            na1 = (it.remarks_1 or req.remarks_1 or "").strip()[:30]
            na2 = (it.remarks_2 or req.remarks_2 or "").strip()[:30]
            ref_dno = (req.ref_doc_no or "").strip()[:15]
            tra_amt = float(it.freight_amount or req.freight_amount or 0.0)
            u_cost = float(it.unit_cost or 0.0)
            q = float(it.qty or 1.0)

            # Record 1: MOVIT2 = '02' (Inward Receipt)
            sql_insert_in = text("""
                INSERT INTO iszdta."BIKIT2" (
                    "STSIT2", "CMPIT2", "BRNIT2", "ITNIT2", "COLIT2", "SERIT2",
                    "IDTIT2", "MOVIT2", "DCDIT2", "DNOIT2", "SEQIT2", "DEPIT2",
                    "NA1IT2", "NA2IT2", "TRAIT2", "DESIT2", "FWHIT2", "TWHIT2",
                    "QT1IT2", "QT2IT2", "CT1IT2", "CT2IT2", "AT1IT2", "AT2IT2",
                    "UC1IT2", "UC2IT2", "UP1IT2", "UP2IT2", "ABBIT2", "FURIT2",
                    "RVDIT2", "RDNIT2", "RDTIT2", "RLTIT2", "PRTIT2", "USRIT2",
                    "WSTIT2", "FOMIT2"
                ) VALUES (
                    'A', :cmp, :brn, :itn, :col, :ser,
                    :idt, '02', :dcd, :dno, :seq, '00',
                    :na1, :na2, :tra, :des, :twh, :fwh,
                    :qt1, 0, :ct1, 0, 0, 0,
                    0, 0, 0, 0, :abb, 'Y',
                    NULL, :rdn, :rdt, 0, 'Y', 'Admin',
                    'WEB-APP', '1'
                )
            """)
            db.execute(sql_insert_in, {
                "cmp": company_code[:2],
                "brn": branch_code[:2],
                "itn": (it.item_code or "").strip()[:20],
                "col": (it.color_code or "").strip()[:4],
                "ser": it.frame_no.strip()[:20],
                "idt": doc_date_num,
                "dcd": doc_code[:3],
                "dno": new_doc_no,
                "seq": seq_in,
                "na1": na1,
                "na2": na2,
                "tra": tra_amt,
                "des": desc,
                "fwh": f_wh,
                "twh": t_wh,
                "qt1": q,
                "ct1": u_cost,
                "abb": dest_brn,
                "rdn": ref_dno,
                "rdt": ref_doc_date_num,
            })

            # Record 2: MOVIT2 = '01' (Outward Contra)
            sql_insert_out = text("""
                INSERT INTO iszdta."BIKIT2" (
                    "STSIT2", "CMPIT2", "BRNIT2", "ITNIT2", "COLIT2", "SERIT2",
                    "IDTIT2", "MOVIT2", "DCDIT2", "DNOIT2", "SEQIT2", "DEPIT2",
                    "NA1IT2", "NA2IT2", "TRAIT2", "DESIT2", "FWHIT2", "TWHIT2",
                    "QT1IT2", "QT2IT2", "CT1IT2", "CT2IT2", "AT1IT2", "AT2IT2",
                    "UC1IT2", "UC2IT2", "UP1IT2", "UP2IT2", "ABBIT2", "FURIT2",
                    "RVDIT2", "RDNIT2", "RDTIT2", "RLTIT2", "PRTIT2", "USRIT2",
                    "WSTIT2", "FOMIT2"
                ) VALUES (
                    'A', :cmp, :brn, :itn, :col, :ser,
                    :idt, '01', :dcd, :dno, :seq, '00',
                    :na1, :na2, :tra, :des, :fwh, :twh,
                    :qt1, 0, :ct1, 0, 0, 0,
                    0, 0, 0, 0, :abb, 'Y',
                    NULL, :rdn, :rdt, 0, 'Y', 'Admin',
                    'WEB-APP', '1'
                )
            """)
            db.execute(sql_insert_out, {
                "cmp": company_code[:2],
                "brn": branch_code[:2],
                "itn": (it.item_code or "").strip()[:20],
                "col": (it.color_code or "").strip()[:4],
                "ser": it.frame_no.strip()[:20],
                "idt": doc_date_num,
                "dcd": doc_code[:3],
                "dno": new_doc_no,
                "seq": seq_out,
                "na1": na1,
                "na2": na2,
                "tra": tra_amt,
                "des": desc,
                "fwh": f_wh,
                "twh": t_wh,
                "qt1": q,
                "ct1": u_cost,
                "abb": dest_brn,
                "rdn": ref_dno,
                "rdt": ref_doc_date_num,
            })

            inserted_items.append({
                "doc_no": new_doc_no,
                "seq_no": seq_in,
                "frame_no": it.frame_no.strip(),
                "engine_no": (it.engine_no or "").strip(),
                "item_code": it.item_code,
                "qty": q,
                "unit_cost": u_cost,
                "total_amount": round(q * u_cost, 2),
                "freight_amount": tra_amt,
            })

            # Update BIKSTY with engine number if present
            sql_sty = text("""
                INSERT INTO iszdta."BIKSTY" ("STSSTY", "SERSTY", "SNOSTY", "TATSTY")
                VALUES ('A', :ser, :eng, :item_name)
                ON CONFLICT ("SERSTY") DO UPDATE
                SET "STSSTY" = 'A',
                    "SNOSTY" = CASE WHEN :eng != '' THEN :eng ELSE iszdta."BIKSTY"."SNOSTY" END
            """)
            try:
                db.execute(sql_sty, {
                    "ser": it.frame_no.strip()[:20],
                    "eng": (it.engine_no or "").strip()[:20],
                    "item_name": (it.item_name or "")[:30]
                })
            except Exception:
                pass

        db.commit()

        return {
            "success": True,
            "message": f"บันทึกใบโอนรับสินค้าระหว่างสาขา {doc_code}/{new_doc_no} สำเร็จแล้ว",
            "doc_code": doc_code,
            "doc_no": new_doc_no,
            "doc_date": doc_date_num,
            "doc_date_formatted": format_as400_date(doc_date_num),
            "total_items": len(inserted_items),
            "items": inserted_items,
        }

    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"เกิดข้อผิดพลาดในการบันทึกเอกสาร: {str(e)}")


# ─── Cancel ICM260 Inter-branch Transfer In ───
@router.delete("/icm260/{doc_code}/{doc_no}")
@router.post("/icm260/{doc_code}/{doc_no}/cancel")
def cancel_icm260_interbranch_transfer_in(
    doc_code: str,
    doc_no: int,
    db: Session = Depends(get_db),
):
    """
    Void / Cancel an Inter-branch Transfer In voucher (sets STSIT2 = 'I')
    """
    clean_dcd = doc_code.strip()
    try:
        sql = text("""
            UPDATE iszdta."BIKIT2"
            SET "STSIT2" = 'I'
            WHERE TRIM("DCDIT2") = :dcd AND "DNOIT2" = :dno
        """)
        res = db.execute(sql, {"dcd": clean_dcd, "dno": doc_no})
        if res.rowcount == 0:
            raise HTTPException(status_code=404, detail="ไม่พบเอกสารที่ต้องการยกเลิก")
        db.commit()
        return {"success": True, "message": f"ยกเลิกเอกสาร {clean_dcd}/{doc_no} เรียบร้อยแล้ว"}
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"เกิดข้อผิดพลาดในการยกเลิกเอกสาร: {str(e)}")


# ─────────────────────────────────────────────────────────────────────────────
# 7. ICM270C: ขั้นตอนรับรถจากขนส่ง ลงโกดังบริษัท (Carrier Receipts to Warehouse)
# ─────────────────────────────────────────────────────────────────────────────
@router.get("/icm270")
def list_icm270_carrier_receipts(
    search: Optional[str] = Query(None),
    doc_code: Optional[str] = Query("611"),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Carrier Inward Delivery to Warehouse records (ICM270C - BIKMP3)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if doc_code and isinstance(doc_code, str) and doc_code.strip() and doc_code.strip() != "ALL":
        conditions.append('TRIM(m."DCDMP3") = :dcd')
        params["dcd"] = doc_code.strip()

    if search and isinstance(search, str) and search.strip():
        s = f"%{search.strip()}%"
        conditions.append("""
            (TRIM(m."SERMP3") ILIKE :s 
             OR TRIM(m."PRDMP3") ILIKE :s 
             OR CAST(m."DNOMP3" AS TEXT) ILIKE :s 
             OR TRIM(p."TN1PM1") ILIKE :s 
             OR TRIM(v."TNMVM1") ILIKE :s
             OR TRIM(m."RNOMP3") ILIKE :s)
        """)
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            m."STSMP3" AS status,
            TRIM(m."DCDMP3") AS doc_code,
            m."DNOMP3" AS doc_no,
            m."SEQMP3" AS seq_no,
            m."DODMP3" AS doc_date,
            m."RDTMP3" AS receipt_date,
            TRIM(m."SERMP3") AS chassis_no,
            TRIM(s."SNOSTY") AS engine_no,
            TRIM(m."PRDMP3") AS item_code,
            TRIM(p."TN1PM1") AS item_name,
            TRIM(m."VNOMP3") AS vendor_code,
            COALESCE(TRIM(v."TNMVM1"), TRIM(m."VNOMP3")) AS vendor_name,
            TRIM(m."TWHMP3") AS warehouse,
            COALESCE(TRIM(w."TNMCDE"), TRIM(m."TWHMP3")) AS warehouse_name,
            TRIM(m."COLMP3") AS color_code,
            COALESCE(TRIM(c."TNMCDE"), TRIM(m."COLMP3")) AS color_name,
            COALESCE(m."QT1MP3", 1) AS received_qty,
            COALESCE(m."UC1MP3", 0) AS unit_cost,
            COALESCE(m."AT1MP3", 0) AS total_amount,
            COALESCE(m."VPCMP3", 7) AS vat_percent,
            COALESCE(m."VAMMP3", 0) AS vat_amount,
            TRIM(m."RNOMP3") AS ref_delivery_no,
            m."RDNMP3" AS ref_doc_no
        FROM iszdta."BIKMP3" m
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(m."PRDMP3") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(m."VNOMP3") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKSTY" s ON TRIM(m."SERMP3") = TRIM(s."SERSTY")
        LEFT JOIN iszdta."BIKCDE" w ON w."CIDCDE" = 'WH' AND TRIM(w."CNOCDE") = TRIM(m."TWHMP3")
        LEFT JOIN iszdta."BIKCDE" c ON c."CIDCDE" = 'IC' AND TRIM(c."CNOCDE") = TRIM(m."COLMP3")
        WHERE {where_clause}
        ORDER BY m."DNOMP3" DESC, m."SEQMP3" ASC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    total_qty = 0
    total_amount = 0.0

    for r in rows:
        item = dict(r)
        item["doc_date_formatted"] = format_as400_date(item["doc_date"])
        item["receipt_date_formatted"] = format_as400_date(item["receipt_date"] or item["doc_date"])
        item["doc_no"] = int(item["doc_no"]) if item["doc_no"] is not None else 0
        item["frame_no"] = item["chassis_no"]
        item["received_qty"] = float(item["received_qty"])
        item["unit_cost"] = float(item["unit_cost"])
        item["total_amount"] = float(item["total_amount"])
        item["vat_percent"] = float(item["vat_percent"]) if item.get("vat_percent") is not None else 7.0
        item["vat_amount"] = float(item["vat_amount"]) if item.get("vat_amount") is not None else 0.0
        total_qty += item["received_qty"]
        total_amount += item["total_amount"]
        items.append(item)

    return {
        "total": len(items),
        "total_qty": total_qty,
        "total_amount": round(total_amount, 2),
        "items": items,
    }


@router.get("/icm270/{doc_code}/{doc_no}")
def get_icm270_voucher_detail(
    doc_code: str,
    doc_no: int,
    db: Session = Depends(get_db),
):
    """
    Get full voucher detail for Carrier Inward Receipt (ICM270 - BIKMP3)
    """
    clean_dcd = doc_code.strip()
    sql = text("""
        SELECT 
            m."STSMP3" AS status,
            TRIM(m."DCDMP3") AS doc_code,
            m."DNOMP3" AS doc_no,
            m."SEQMP3" AS seq_no,
            m."DODMP3" AS doc_date,
            m."RDTMP3" AS receipt_date,
            TRIM(m."SERMP3") AS chassis_no,
            TRIM(s."SNOSTY") AS engine_no,
            TRIM(m."PRDMP3") AS item_code,
            TRIM(p."TN1PM1") AS item_name,
            TRIM(m."VNOMP3") AS vendor_code,
            COALESCE(TRIM(v."TNMVM1"), TRIM(m."VNOMP3")) AS vendor_name,
            TRIM(m."TWHMP3") AS warehouse,
            COALESCE(TRIM(w."TNMCDE"), TRIM(m."TWHMP3")) AS warehouse_name,
            TRIM(m."COLMP3") AS color_code,
            COALESCE(TRIM(c."TNMCDE"), TRIM(m."COLMP3")) AS color_name,
            COALESCE(m."QT1MP3", 1) AS received_qty,
            COALESCE(m."UC1MP3", 0) AS unit_cost,
            COALESCE(m."AT1MP3", 0) AS total_amount,
            COALESCE(m."VPCMP3", 7) AS vat_percent,
            COALESCE(m."VAMMP3", 0) AS vat_amount,
            TRIM(m."RNOMP3") AS ref_delivery_no,
            m."RDNMP3" AS ref_doc_no,
            TRIM(m."DEPMP3") AS dept,
            m."CRTMP3" AS credit_term
        FROM iszdta."BIKMP3" m
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(m."PRDMP3") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(m."VNOMP3") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKSTY" s ON TRIM(m."SERMP3") = TRIM(s."SERSTY")
        LEFT JOIN iszdta."BIKCDE" w ON w."CIDCDE" = 'WH' AND TRIM(w."CNOCDE") = TRIM(m."TWHMP3")
        LEFT JOIN iszdta."BIKCDE" c ON c."CIDCDE" = 'IC' AND TRIM(c."CNOCDE") = TRIM(m."COLMP3")
        WHERE TRIM(m."DCDMP3") = :dcd AND m."DNOMP3" = :dno
        ORDER BY m."SEQMP3" ASC
    """)
    rows = db.execute(sql, {"dcd": clean_dcd, "dno": doc_no}).mappings().fetchall()
    if not rows:
        raise HTTPException(status_code=404, detail="ไม่พบใบรับรถจากขนส่งนี้")

    first = dict(rows[0])
    items = []
    total_qty = 0.0
    total_net = 0.0
    total_vat = 0.0
    total_gross = 0.0

    for r in rows:
        it = dict(r)
        q = float(it["received_qty"] or 1)
        uc = float(it["unit_cost"] or 0)
        net = float(it["total_amount"] or 0)
        vat = float(it["vat_amount"] or 0)
        total_qty += q
        total_gross += (uc * q)
        total_net += net
        total_vat += vat
        it["frame_no"] = it["chassis_no"]
        it["received_qty"] = q
        it["unit_cost"] = uc
        it["total_amount"] = net
        it["vat_percent"] = float(it["vat_percent"] or 7)
        it["vat_amount"] = vat
        items.append(it)

    return {
        "doc_code": first["doc_code"],
        "doc_code_name": "รับรถยนต์จากขนส่ง ลงโกดังบริษัท",
        "doc_no": int(first["doc_no"]),
        "company_code": "99",
        "company_name": "บ.ระยองอีซูซุเซลส์ จก.",
        "branch_code": "00",
        "branch_name": "สำนักงานใหญ่",
        "doc_date": int(first["doc_date"]) if first["doc_date"] else None,
        "doc_date_formatted": format_as400_date(first["doc_date"]),
        "receipt_date": int(first["receipt_date"]) if first["receipt_date"] else None,
        "receipt_date_formatted": format_as400_date(first["receipt_date"] or first["doc_date"]),
        "vendor_code": first["vendor_code"],
        "vendor_name": first["vendor_name"],
        "warehouse": first["warehouse"],
        "warehouse_name": first["warehouse_name"],
        "ref_delivery_no": first["ref_delivery_no"],
        "ref_doc_no": str(first["ref_doc_no"]) if first["ref_doc_no"] else "",
        "total_qty": total_qty,
        "total_net_amount": round(total_net, 2),
        "total_vat_amount": round(total_vat, 2),
        "grand_total_amount": round(total_gross, 2),
        "items": items,
        "signatures": [
            {"role": "พนักงานขับรถขนส่ง (ผู้ส่งมอบ)", "name": "..................................................", "date": "....../....../......"},
            {"role": "เจ้าหน้าที่ตรวจรับสภาพรถ", "name": "..................................................", "date": "....../....../......"},
            {"role": "เจ้าหน้าที่คลังสินค้า (ผู้รับมอบ)", "name": "..................................................", "date": "....../....../......"},
            {"role": "ผู้จัดการฝ่ายตรวจรับ/ผู้มีอำนาจอนุมัติ", "name": "..................................................", "date": "....../....../......"}
        ]
    }


@router.post("/icm270")
def create_icm270_carrier_receipt(
    req: ICM270CreateRequest,
    db: Session = Depends(get_db),
):
    """
    Create a new Carrier Inward Receipt Voucher (ICM270 - BIKMP3 / BIKIT1 / BIKSTY)
    """
    company_code = (req.company_code or "99").strip()
    branch_code = (req.branch_code or "00").strip()
    doc_code = (req.doc_code or "611").strip()

    doc_date_num = parse_date_to_as400(req.doc_date)
    if not doc_date_num:
        raise HTTPException(status_code=400, detail="รูปแบบวันที่เอกสารไม่ถูกต้อง (ต้องเป็น DD/MM/YY)")

    rcv_date_num = parse_date_to_as400(req.receipt_date) if req.receipt_date else doc_date_num

    lines = req.items
    if not lines and req.chassis_no:
        lines = [
            ICM270ItemLine(
                chassis_no=req.chassis_no,
                engine_no=req.engine_no or "",
                item_code=req.item_code or "",
                item_name=req.item_name or "",
                color_code=req.color_code or "",
                color_name=req.color_name or "",
                warehouse=req.warehouse or "GD1",
                qty=req.qty or 1.0,
                unit_cost=req.unit_cost or 0.0,
                total_amount=req.total_amount or 0.0,
                ref_delivery_no=req.ref_delivery_no or "",
                ref_doc_no=req.ref_doc_no or "",
                remarks_1=req.remarks_1 or "",
                remarks_2=req.remarks_2 or "",
                description=req.description or "",
            )
        ]

    if not lines:
        raise HTTPException(status_code=400, detail="กรุณาระบุรายการรถยนต์อย่างน้อย 1 คัน")

    try:
        # Get next running doc_no for 611
        sql_max = text("""
            SELECT COALESCE(MAX("DNOMP3"), 10042)
            FROM iszdta."BIKMP3"
            WHERE TRIM("DCDMP3") = :dcd
        """)
        max_dno = db.execute(sql_max, {"dcd": doc_code}).scalar() or 10042
        new_doc_no = int(max_dno) + 1

        ref_doc_int = int(req.ref_doc_no) if (req.ref_doc_no and req.ref_doc_no.isdigit()) else 0

        for idx, line in enumerate(lines):
            seq = idx + 1
            uc = float(line.unit_cost or 0.0)
            net_amt = round(uc / 1.07, 2) if uc > 0 else 0.0
            vat_amt = round(uc - net_amt, 2)

            # 1. Insert into BIKMP3
            sql_mp3 = text("""
                INSERT INTO iszdta."BIKMP3" (
                    "STSMP3", "YARMP3", "CMPMP3", "BRNMP3", "DCDMP3", "DNOMP3", "SEQMP3",
                    "DODMP3", "DEPMP3", "RCDMP3", "RNOMP3", "RSQMP3", "RDVMP3", "RATMP3",
                    "SERMP3", "VNOMP3", "AGPMP3", "ASGMP3", "ATPMP3", "ARNMP3", "ORTMP3",
                    "SDTMP3", "CRTMP3", "TTPMP3", "RDCMP3", "RDNMP3", "RSEMP3", "RDTMP3",
                    "DDTMP3", "SHPMP3", "SBNMP3", "PRDMP3", "COLMP3", "PURMP3", "QTPMP3",
                    "QT1MP3", "QT2MP3", "QR1MP3", "QR2MP3", "CYTMP3", "CYRMP3", "UC1MP3",
                    "UC2MP3", "AC1MP3", "AC2MP3", "AT1MP3", "AT2MP3", "MOVMP3", "FWHMP3",
                    "TWHMP3", "VATMP3", "VTEMP3", "VPCMP3", "VAMMP3", "VDNMP3", "PRTMP3",
                    "CQTMP3", "LOTMP3", "ABBMP3"
                ) VALUES (
                    'A', 26, :cmp, :brn, :dcd, :dno, :seq,
                    :dod, '01', '602', :rno, 1, :dod, :rat,
                    :ser, :vno, '9', '1', '11', '01 ', 'P',
                    :dod, 30, 'C', '501', :rdn, 1, :rdt,
                    :dod, :cmp, :brn, :prd, :col, 'B', 'Y',
                    :qt1, 0, :qt1, 0, 'BHT', 1.0000, :uc1,
                    0, :net, 0, :net, 0, '11', :whs,
                    :whs, 'Y', '1', 7, :vat, :dod, 'Y',
                    0, 0, 'REC'
                )
            """)
            db.execute(sql_mp3, {
                "cmp": company_code,
                "brn": branch_code,
                "dcd": doc_code,
                "dno": new_doc_no,
                "seq": seq,
                "dod": doc_date_num,
                "rno": (line.ref_delivery_no or req.ref_delivery_no or "").strip()[:15],
                "rat": uc,
                "ser": (line.chassis_no or "").strip()[:20],
                "vno": (req.vendor_code or "30001").strip()[:5],
                "rdn": ref_doc_int,
                "rdt": rcv_date_num,
                "prd": (line.item_code or "").strip()[:8],
                "col": (line.color_code or "").strip()[:3],
                "qt1": float(line.qty or 1.0),
                "uc1": uc,
                "net": net_amt,
                "whs": (line.warehouse or req.warehouse or "GD1").strip()[:3],
                "vat": vat_amt,
            })

            # 2. Insert into BIKIT1
            sql_it1 = text("""
                INSERT INTO iszdta."BIKIT1" (
                    "STSIT1", "CMPIT1", "BRNIT1", "DCDIT1", "DNOIT1", "SEQIT1",
                    "IDTIT1", "RDCIT1", "RDNIT1", "RDSIT1", "RDDIT1", "RATIT1",
                    "DEPIT1", "ITNIT1", "COLIT1", "SERIT1", "MOVIT1", "TWHIT1",
                    "STKIT1", "QT1IT1", "QT2IT1", "CYTIT1", "CYRIT1", "CC1IT1",
                    "CC2IT1", "CT1IT1", "CT2IT1", "UC1IT1", "VNOIT1", "VCRIT1"
                ) VALUES (
                    'A', :cmp, :brn, :dcd, :dno, :seq,
                    :dod, '602', :rno, 1, :dod, 0.00,
                    '01', :prd, :col, :ser, '11', :whs,
                    'B', :qt1, 0, 'BHT', 1.0000, :net,
                    0, :net, 0, :uc1, :vno, 30
                )
            """)
            db.execute(sql_it1, {
                "cmp": company_code,
                "brn": branch_code,
                "dcd": doc_code,
                "dno": new_doc_no,
                "seq": seq,
                "dod": doc_date_num,
                "rno": (line.ref_delivery_no or req.ref_delivery_no or "").strip()[:15],
                "prd": (line.item_code or "").strip()[:8],
                "col": (line.color_code or "").strip()[:3],
                "ser": (line.chassis_no or "").strip()[:20],
                "whs": (line.warehouse or req.warehouse or "GD1").strip()[:3],
                "qt1": float(line.qty or 1.0),
                "net": net_amt,
                "uc1": uc,
                "vno": (req.vendor_code or "30001").strip()[:5],
            })

            # 3. Update or Insert BIKSTY engine no & vehicle master if provided
            ser_clean = (line.chassis_no or "").strip()
            eng_clean = (line.engine_no or "").strip()[:20]
            desc_clean = (line.item_name or line.item_code or "").strip()[:40]
            if ser_clean:
                ch_exists = db.execute(text('SELECT 1 FROM iszdta."BIKSTY" WHERE TRIM("SERSTY") = :ser'), {"ser": ser_clean}).scalar()
                if ch_exists:
                    if eng_clean:
                        db.execute(text("""
                            UPDATE iszdta."BIKSTY"
                            SET "SNOSTY" = :eng
                            WHERE TRIM("SERSTY") = :ser
                        """), {"eng": eng_clean, "ser": ser_clean})
                else:
                    db.execute(text("""
                        INSERT INTO iszdta."BIKSTY" ("STSSTY", "SERSTY", "SNOSTY", "TATSTY")
                        VALUES ('A', :ser, :eng, :tat)
                    """), {"ser": ser_clean, "eng": eng_clean, "tat": desc_clean})

        db.commit()
        return {
            "success": True,
            "doc_code": doc_code,
            "doc_no": new_doc_no,
            "message": f"บันทึกรับรถจากขนส่งเลขที่ {doc_code}-{new_doc_no} เรียบร้อยแล้ว",
        }
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"เกิดข้อผิดพลาดในการบันทึก: {str(e)}")

# ─────────────────────────────────────────────────────────────────────────────
# 8. ICM110C: ขั้นตอนการรับ/เบิก/โอน สินค้าเข้าคลัง (Internal Stock Adjustment, Issue & Transfer)
# ─────────────────────────────────────────────────────────────────────────────
@router.get("/lookups/movements")
def get_movement_lookups(doc_code: Optional[str] = None, db: Session = Depends(get_db)):
    """List movement codes from BIKCDE (CIDCDE = 'MV') according to ICM110S/ICM110 RPG logic"""
    sql = text("""
        SELECT 
            TRIM("CNOCDE") AS code, 
            COALESCE(TRIM("TNMCDE"), TRIM("ENMCDE"), TRIM("CNOCDE")) AS name
        FROM iszdta."BIKCDE" 
        WHERE "CIDCDE" = 'MV' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
        ORDER BY (CASE WHEN TRIM("CNOCDE") ~ '^[0-9]' THEN 2 ELSE 1 END), TRIM("CNOCDE") ASC
    """)
    rows = db.execute(sql).mappings().fetchall()
    all_mv = [{"code": r["code"], "name": r["name"]} for r in rows]
    if not doc_code or doc_code.strip() == "ALL":
        return all_mv

    clean_dcd = doc_code.strip()
    # Filter according to AS/400 ICM110 DCD array (lines 269-289):
    if clean_dcd == "211":
        # Issue: 21, 22, 23, 24, 25, 26, 27, 28, 29, 11, 12, 14, 15, 19
        valid = {"21", "22", "23", "24", "25", "26", "27", "28", "29", "11", "12", "14", "15", "19"}
    elif clean_dcd == "212":
        # Return: 11, 12, 13, 14, 19, 10, 21, 22, 24, 25, 26, 27, 28, 29
        valid = {"11", "12", "13", "14", "19", "10", "21", "22", "24", "25", "26", "27", "28", "29"}
    elif clean_dcd == "213":
        # Positive adjustment: 13, 31, 19, 10, 00
        valid = {"13", "31", "19", "10", "00"}
    elif clean_dcd == "214":
        # Negative adjustment: 23, 32, 29, 24
        valid = {"23", "32", "29", "24"}
    elif clean_dcd == "221":
        # Transfer out: 01, 03
        valid = {"01", "03"}
    elif clean_dcd == "222":
        # Transfer in: 02, 04
        valid = {"02", "04"}
    else:
        valid = None

    if valid:
        return [m for m in all_mv if m["code"] in valid]
    return all_mv


@router.get("/lookups/products")
def get_product_lookups(
    search: Optional[str] = Query(None),
    whs: Optional[str] = Query(None),
    limit: int = Query(100, ge=1, le=500),
    db: Session = Depends(get_db),
):
    """
    Search product master BIKPM1 with available stock per warehouse from BIKIM1 (ICM110S CTLPRD/SFLPRD)
    """
    conditions = ['p."ITNPM1" IS NOT NULL', 'TRIM(p."ITNPM1") != \'\'']
    params: Dict[str, Any] = {"limit": limit}
    if search and isinstance(search, str) and search.strip():
        s = f"%{search.strip()}%"
        conditions.append('(TRIM(p."ITNPM1") ILIKE :s OR TRIM(p."TN1PM1") ILIKE :s OR TRIM(p."EN1PM1") ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)
    whs_filter = ""
    if whs and isinstance(whs, str) and whs.strip() and whs.strip() != "ALL":
        whs_filter = 'AND TRIM(i."WHSIM1") = :whs'
        params["whs"] = whs.strip()

    sql = text(f"""
        SELECT 
            TRIM(p."ITNPM1") AS item_code,
            COALESCE(TRIM(p."TN1PM1"), TRIM(p."EN1PM1"), TRIM(p."ITNPM1")) AS item_name,
            TRIM(p."UT1PM1") AS unit,
            COALESCE(p."UC1PM1", 0) AS standard_cost,
            COALESCE(p."UP1PM1", 0) AS retail_price,
            COALESCE(SUM(i."QT1IM1"), 0) AS on_hand_qty,
            COALESCE(SUM(i."CT1IM1"), 0) AS total_cost
        FROM iszdta."BIKPM1" p
        LEFT JOIN iszdta."BIKIM1" i ON TRIM(p."ITNPM1") = TRIM(i."ITNIM1") {whs_filter}
        WHERE {where_clause}
        GROUP BY p."ITNPM1", p."TN1PM1", p."EN1PM1", p."UT1PM1", p."UC1PM1", p."UP1PM1"
        ORDER BY (CASE WHEN TRIM(p."ITNPM1") ~ '^[0-9]' THEN 2 ELSE 1 END), TRIM(p."ITNPM1") ASC
        LIMIT :limit
    """)
    rows = db.execute(sql, params).mappings().fetchall()
    return [{
        "item_code": r["item_code"],
        "item_name": r["item_name"],
        "unit": r["unit"] or "ชิ้น",
        "standard_cost": float(r["standard_cost"]),
        "retail_price": float(r["retail_price"]),
        "on_hand_qty": float(r["on_hand_qty"]),
        "total_cost": float(r["total_cost"]),
    } for r in rows]


@router.get("/lookups/serials")
def get_serial_lookups(
    search: Optional[str] = Query(None),
    whs: Optional[str] = Query(None),
    limit: int = Query(100, ge=1, le=500),
    db: Session = Depends(get_db),
):
    """
    Search serial / chassis numbers from BIKIM1 and BIKSTY (ICM110S CTLSER/SFLSER)
    """
    conditions = ['i."SERIM1" IS NOT NULL', 'TRIM(i."SERIM1") != \'\'']
    params: Dict[str, Any] = {"limit": limit}
    if search and isinstance(search, str) and search.strip():
        s = f"%{search.strip()}%"
        conditions.append('(TRIM(i."SERIM1") ILIKE :s OR TRIM(i."ITNIM1") ILIKE :s OR TRIM(s."SNOSTY") ILIKE :s)')
        params["s"] = s
    if whs and isinstance(whs, str) and whs.strip() and whs.strip() != "ALL":
        conditions.append('TRIM(i."WHSIM1") = :whs')
        params["whs"] = whs.strip()

    where_clause = " AND ".join(conditions)
    sql = text(f"""
        SELECT 
            TRIM(i."SERIM1") AS serial_no,
            TRIM(i."ITNIM1") AS item_code,
            COALESCE(TRIM(p."TN1PM1"), TRIM(p."EN1PM1"), TRIM(i."ITNIM1")) AS item_name,
            TRIM(i."COLIM1") AS color_code,
            COALESCE(TRIM(c."TNMCDE"), TRIM(i."COLIM1")) AS color_name,
            TRIM(i."WHSIM1") AS current_whs,
            COALESCE(TRIM(w."TNMCDE"), TRIM(i."WHSIM1")) AS whs_name,
            COALESCE(s."SNOSTY", '') AS engine_no,
            COALESCE(i."QT1IM1", 1) AS on_hand_qty,
            COALESCE(i."CT1IM1", p."UC1PM1", 0) AS unit_cost
        FROM iszdta."BIKIM1" i
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(i."ITNIM1") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKSTY" s ON TRIM(i."SERIM1") = TRIM(s."SERSTY")
        LEFT JOIN iszdta."BIKCDE" c ON TRIM(i."COLIM1") = TRIM(c."CNOCDE") AND c."CIDCDE" = 'IC'
        LEFT JOIN iszdta."BIKCDE" w ON TRIM(i."WHSIM1") = TRIM(w."CNOCDE") AND w."CIDCDE" = 'WH'
        WHERE {where_clause}
        ORDER BY TRIM(i."SERIM1") ASC
        LIMIT :limit
    """)
    rows = db.execute(sql, params).mappings().fetchall()
    return [{
        "serial_no": r["serial_no"],
        "frame_no": r["serial_no"],
        "engine_no": r["engine_no"],
        "item_code": r["item_code"],
        "item_name": r["item_name"],
        "color_code": r["color_code"] or "",
        "color_name": r["color_name"] or "",
        "current_whs": r["current_whs"],
        "whs_name": r["whs_name"],
        "on_hand_qty": float(r["on_hand_qty"]),
        "unit_cost": float(r["unit_cost"]),
    } for r in rows]


@router.get("/icm110")
def list_icm110_stock_vouchers(
    doc_code: Optional[str] = Query("ALL"),
    warehouse: Optional[str] = Query(None),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    period: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Internal Stock Adjustment / Issue / Transfer Vouchers (ICM110C - BIKIT2)
    Doc codes: 211, 212, 213, 214, 221, 222
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if doc_code and isinstance(doc_code, str) and doc_code.strip() != "ALL":
        conditions.append('TRIM(t."DCDIT2") = :dcd')
        params["dcd"] = doc_code.strip()
    else:
        conditions.append('TRIM(t."DCDIT2") IN (\'211\', \'212\', \'213\', \'214\', \'221\', \'222\')')

    if warehouse and isinstance(warehouse, str) and warehouse.strip() and warehouse.strip() != "ALL":
        conditions.append('(TRIM(t."FWHIT2") = :whs OR TRIM(t."TWHIT2") = :whs)')
        params["whs"] = warehouse.strip()

    if date_from and isinstance(date_from, str) and date_from.strip():
        df_num = parse_date_to_as400(date_from.strip())
        if df_num:
            conditions.append('t."IDTIT2" >= :df')
            params["df"] = df_num

    if date_to and isinstance(date_to, str) and date_to.strip():
        dt_num = parse_date_to_as400(date_to.strip())
        if dt_num:
            conditions.append('t."IDTIT2" <= :dt')
            params["dt"] = dt_num

    if period and isinstance(period, str) and period.strip():
        p_clean = period.strip().replace("/", "")
        if len(p_clean) == 4:
            mm = p_clean[:2]
            yy = p_clean[2:]
            conditions.append("""(
                LPAD(CAST(t."IDTIT2" AS TEXT), 6, '0') LIKE :p_yymm
                OR LPAD(CAST(t."IDTIT2" AS TEXT), 6, '0') LIKE :p_mmyy
            )""")
            params["p_yymm"] = f"{yy}{mm}%"
            params["p_mmyy"] = f"%{mm}{yy}"

    if search and isinstance(search, str) and search.strip():
        s = f"%{search.strip()}%"
        conditions.append("""(
            CAST(t."DNOIT2" AS TEXT) ILIKE :s
            OR TRIM(t."ITNIT2") ILIKE :s
            OR TRIM(t."SERIT2") ILIKE :s
            OR TRIM(t."DESIT2") ILIKE :s
            OR TRIM(t."NA1IT2") ILIKE :s
            OR TRIM(t."NA2IT2") ILIKE :s
        )""")
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f"""
        SELECT COUNT(DISTINCT (TRIM(t."CMPIT2"), TRIM(t."BRNIT2"), TRIM(t."DCDIT2"), t."DNOIT2"))
        FROM iszdta."BIKIT2" t
        WHERE {where_clause}
    """)
    total = db.execute(sql_count, params).scalar() or 0

    sql = text(f"""
        SELECT 
            MAX(t."STSIT2") AS status,
            TRIM(t."CMPIT2") AS company_code,
            TRIM(t."BRNIT2") AS branch_code,
            TRIM(t."DCDIT2") AS doc_code,
            t."DNOIT2" AS doc_no,
            MAX(t."IDTIT2") AS doc_date,
            MAX(TRIM(t."MOVIT2")) AS movement_code,
            MAX(TRIM(m."TNMCDE")) AS movement_name,
            MAX(TRIM(t."FWHIT2")) AS from_whs,
            MAX(TRIM(fw."TNMCDE")) AS from_whs_name,
            MAX(TRIM(t."TWHIT2")) AS to_whs,
            MAX(TRIM(tw."TNMCDE")) AS to_whs_name,
            COUNT(t."SEQIT2") AS item_count,
            SUM(COALESCE(t."QT1IT2", 0)) AS total_qty,
            SUM(COALESCE(t."CT1IT2", 0)) AS total_amount,
            MAX(TRIM(t."DESIT2")) AS description,
            MAX(TRIM(t."NA1IT2")) AS remarks_1,
            MAX(TRIM(t."NA2IT2")) AS remarks_2,
            MAX(TRIM(t."USRIT2")) AS user_id
        FROM iszdta."BIKIT2" t
        LEFT JOIN iszdta."BIKCDE" m ON TRIM(t."MOVIT2") = TRIM(m."CNOCDE") AND m."CIDCDE" = 'MV'
        LEFT JOIN iszdta."BIKCDE" fw ON TRIM(t."FWHIT2") = TRIM(fw."CNOCDE") AND fw."CIDCDE" = 'WH'
        LEFT JOIN iszdta."BIKCDE" tw ON TRIM(t."TWHIT2") = TRIM(tw."CNOCDE") AND tw."CIDCDE" = 'WH'
        WHERE {where_clause}
        GROUP BY TRIM(t."CMPIT2"), TRIM(t."BRNIT2"), TRIM(t."DCDIT2"), t."DNOIT2"
        ORDER BY MAX(t."IDTIT2") DESC, t."DNOIT2" DESC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    doc_titles = {
        "211": "ใบเบิกสินค้า/อะไหล่",
        "212": "ใบส่งคืนสินค้า/อะไหล่",
        "213": "ใบปรับปรุงยอดเพิ่ม",
        "214": "ใบปรับปรุงยอดลด",
        "221": "ใบโอนย้ายคลังภายใน",
        "222": "ใบรับโอนย้ายคลังภายใน",
    }
    items = []
    for r in rows:
        it = dict(r)
        dcd = it["doc_code"]
        it["doc_code_name"] = doc_titles.get(dcd, f"เอกสาร {dcd}")
        it["doc_no"] = int(it["doc_no"]) if it["doc_no"] is not None else 0
        it["item_count"] = int(it["item_count"]) if it["item_count"] is not None else 0
        it["total_qty"] = float(it["total_qty"]) if it["total_qty"] is not None else 0.0
        it["total_amount"] = float(it["total_amount"]) if it["total_amount"] is not None else 0.0
        it["doc_date_formatted"] = format_as400_date(it["doc_date"])
        d_str = str(int(it["doc_date"] or 0)).zfill(6)
        it["period"] = f"{d_str[2:4]}/{d_str[0:2]}"
        items.append(it)

    return {
        "total": total,
        "items": items,
        "limit": limit,
        "offset": offset,
    }


@router.get("/icm110/{doc_code}/{doc_no}")
def get_icm110_voucher_detail(
    doc_code: str,
    doc_no: int,
    company_code: Optional[str] = "99",
    branch_code: Optional[str] = "00",
    db: Session = Depends(get_db),
):
    """
    Get full ICM110 voucher details with all line items
    """
    clean_dcd = doc_code.strip()
    conditions = ['TRIM(t."DCDIT2") = :dcd', 't."DNOIT2" = :dno']
    params = {"dcd": clean_dcd, "dno": doc_no}
    if company_code and company_code.strip():
        conditions.append('TRIM(t."CMPIT2") = :cmp')
        params["cmp"] = company_code.strip()
    if branch_code and branch_code.strip() and branch_code.strip() != "ALL":
        conditions.append('TRIM(t."BRNIT2") = :brn')
        params["brn"] = branch_code.strip()
    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            t."STSIT2" AS status,
            TRIM(t."CMPIT2") AS company_code,
            TRIM(t."BRNIT2") AS branch_code,
            TRIM(t."DCDIT2") AS doc_code,
            t."DNOIT2" AS doc_no,
            t."SEQIT2" AS seq_no,
            t."IDTIT2" AS doc_date,
            TRIM(t."MOVIT2") AS movement_code,
            COALESCE(TRIM(m."TNMCDE"), TRIM(t."MOVIT2")) AS movement_name,
            TRIM(t."FWHIT2") AS from_whs,
            COALESCE(TRIM(fw."TNMCDE"), TRIM(t."FWHIT2")) AS from_whs_name,
            TRIM(t."TWHIT2") AS to_whs,
            COALESCE(TRIM(tw."TNMCDE"), TRIM(t."TWHIT2")) AS to_whs_name,
            TRIM(t."ITNIT2") AS item_code,
            COALESCE(TRIM(p."TN1PM1"), TRIM(p."EN1PM1"), TRIM(t."ITNIT2")) AS item_name,
            TRIM(t."COLIT2") AS color_code,
            COALESCE(TRIM(c."TNMCDE"), TRIM(t."COLIT2")) AS color_name,
            TRIM(t."SERIT2") AS serial_no,
            COALESCE(TRIM(s."SNOSTY"), '') AS engine_no,
            COALESCE(t."QT1IT2", 0) AS qty,
            COALESCE(t."QT2IT2", 0) AS qty2,
            COALESCE(TRIM(p."UT1PM1"), 'ชิ้น') AS unit,
            COALESCE(t."UC1IT2", 0) AS unit_cost,
            COALESCE(t."CT1IT2", 0) AS total_amount,
            TRIM(t."DESIT2") AS description,
            TRIM(t."NA1IT2") AS remarks_1,
            TRIM(t."NA2IT2") AS remarks_2,
            TRIM(t."USRIT2") AS user_id
        FROM iszdta."BIKIT2" t
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(t."ITNIT2") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKSTY" s ON TRIM(t."SERIT2") = TRIM(s."SERSTY")
        LEFT JOIN iszdta."BIKCDE" m ON TRIM(t."MOVIT2") = TRIM(m."CNOCDE") AND m."CIDCDE" = 'MV'
        LEFT JOIN iszdta."BIKCDE" c ON TRIM(t."COLIT2") = TRIM(c."CNOCDE") AND c."CIDCDE" = 'IC'
        LEFT JOIN iszdta."BIKCDE" fw ON TRIM(t."FWHIT2") = TRIM(fw."CNOCDE") AND fw."CIDCDE" = 'WH'
        LEFT JOIN iszdta."BIKCDE" tw ON TRIM(t."TWHIT2") = TRIM(tw."CNOCDE") AND tw."CIDCDE" = 'WH'
        WHERE {where_clause}
        ORDER BY t."SEQIT2" ASC
    """)

    rows = db.execute(sql, params).mappings().fetchall()

    doc_titles = {
        "211": "ใบรับสินค้า/อะไหล่ (Stock Issue In)",
        "212": "ใบส่งคืนสินค้า/อะไหล่ (Stock Issue Out)",
        "213": "ใบปรับปรุงยอดเพิ่ม (Stock Adjust In)",
        "214": "ใบปรับปรุงยอดลด (Stock Adjust Out)",
        "220": "ใบรับโอนย้ายคลังสินค้า (Transfer W/h : Rec.)",
        "221": "ใบโอนย้ายคลังสินค้า (Transfer W/h : Issue)",
        "222": "ใบรับโอนย้ายคลังภายใน (Transfer Job Number)",
        "112": "ใบขาย (Sales Voucher)",
        "611": "ใบรับสินค้าทั่วไป (Stock Receiving)",
        "614": "ใบรับสินค้าเข้าคลัง (Goods Receipt)",
        "115": "ใบโอนย้ายคลังสินค้า (Warehouse Transfer)",
    }

    if not rows:
        # Fallback to BIKIT1 if available
        c1 = ['TRIM(h."DCDIT1") = :dcd', 'h."DNOIT1" = :dno']
        p1 = {"dcd": clean_dcd, "dno": doc_no}
        if company_code and company_code.strip():
            c1.append('TRIM(h."CMPIT1") = :cmp')
            p1["cmp"] = company_code.strip()
        if branch_code and branch_code.strip() and branch_code.strip() != "ALL":
            c1.append('TRIM(h."BRNIT1") = :brn')
            p1["brn"] = branch_code.strip()
        w1 = " AND ".join(c1)

        sql_it1 = text(f"""
            SELECT 
                h."STSIT1" AS status,
                TRIM(h."CMPIT1") AS company_code,
                TRIM(h."BRNIT1") AS branch_code,
                TRIM(h."DCDIT1") AS doc_code,
                h."DNOIT1" AS doc_no,
                h."SEQIT1" AS seq_no,
                h."IDTIT1" AS doc_date,
                TRIM(h."MOVIT1") AS movement_code,
                COALESCE(TRIM(m."TNMCDE"), TRIM(h."MOVIT1"), '01') AS movement_name,
                TRIM(h."FWHIT1") AS from_whs,
                COALESCE(TRIM(fw."TNMCDE"), TRIM(h."FWHIT1"), 'ระยอง') AS from_whs_name,
                TRIM(h."TWHIT1") AS to_whs,
                COALESCE(TRIM(tw."TNMCDE"), TRIM(h."TWHIT1"), '') AS to_whs_name,
                TRIM(h."ITNIT1") AS item_code,
                COALESCE(TRIM(p."TN1PM1"), TRIM(p."EN1PM1"), TRIM(h."ITNIT1"), 'รายการสินค้า') AS item_name,
                TRIM(h."COLIT1") AS color_code,
                COALESCE(TRIM(c."TNMCDE"), TRIM(h."COLIT1"), '') AS color_name,
                TRIM(h."SERIT1") AS serial_no,
                COALESCE(TRIM(s."SNOSTY"), '') AS engine_no,
                COALESCE(h."QT1IT1", 0) AS qty,
                COALESCE(h."QT2IT1", 0) AS qty2,
                COALESCE(TRIM(p."UT1PM1"), 'คัน') AS unit,
                COALESCE(h."UC1IT1", 0) AS unit_cost,
                COALESCE(h."AT1IT1", 0) AS total_amount,
                COALESCE(TRIM(h."RDNIT1"), TRIM(h."DESIT1"), '') AS description,
                '' AS remarks_1,
                '' AS remarks_2,
                'SYS' AS user_id
            FROM iszdta."BIKIT1" h
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(h."ITNIT1") = TRIM(p."ITNPM1")
            LEFT JOIN iszdta."BIKSTY" s ON TRIM(h."SERIT1") = TRIM(s."SERSTY")
            LEFT JOIN iszdta."BIKCDE" m ON TRIM(h."MOVIT1") = TRIM(m."CNOCDE") AND m."CIDCDE" = 'MV'
            LEFT JOIN iszdta."BIKCDE" c ON TRIM(h."COLIT1") = TRIM(c."CNOCDE") AND c."CIDCDE" = 'IC'
            LEFT JOIN iszdta."BIKCDE" fw ON TRIM(h."FWHIT1") = TRIM(fw."CNOCDE") AND fw."CIDCDE" = 'WH'
            LEFT JOIN iszdta."BIKCDE" tw ON TRIM(h."TWHIT1") = TRIM(tw."CNOCDE") AND tw."CIDCDE" = 'WH'
            WHERE {w1}
            ORDER BY h."SEQIT1" ASC
        """)
        rows = db.execute(sql_it1, p1).mappings().fetchall()

        if not rows:
            raise HTTPException(status_code=404, detail=f"ไม่พบเอกสาร {clean_dcd}/{doc_no}")

    first = dict(rows[0])
    lines = []
    tot_qty = 0.0
    tot_amt = 0.0

    for r in rows:
        line = dict(r)
        line["doc_no"] = int(line["doc_no"])
        line["seq_no"] = int(line["seq_no"])
        line["qty"] = float(line["qty"])
        line["qty2"] = float(line["qty2"])
        line["unit_cost"] = float(line["unit_cost"])
        line["total_amount"] = float(line["total_amount"])
        line["doc_date_formatted"] = format_as400_date(line["doc_date"])
        tot_qty += line["qty"]
        tot_amt += line["total_amount"]
        lines.append(line)

    d_str = str(int(first["doc_date"] or 0)).zfill(6)
    period = f"{d_str[2:4]}/{d_str[0:2]}"

    header = {
        "status": first["status"],
        "company_code": first["company_code"],
        "company_name": "บ.ระยองอีซูซุเซลส์ จก." if first["company_code"] == "99" else first["company_code"],
        "branch_code": first["branch_code"],
        "branch_name": "สำนักงานใหญ่" if first["branch_code"] == "00" else f"สาขา {first['branch_code']}",
        "doc_code": first["doc_code"],
        "doc_code_name": doc_titles.get(clean_dcd, f"เอกสาร {clean_dcd}"),
        "doc_no": int(first["doc_no"]),
        "doc_date": int(first["doc_date"]),
        "doc_date_formatted": format_as400_date(first["doc_date"]),
        "period": period,
        "movement_code": first["movement_code"],
        "movement_name": first["movement_name"],
        "from_whs": first["from_whs"],
        "from_whs_name": first["from_whs_name"],
        "to_whs": first["to_whs"],
        "to_whs_name": first["to_whs_name"],
        "description": first["description"],
        "remarks_1": first["remarks_1"],
        "remarks_2": first["remarks_2"],
        "user_id": first["user_id"],
        "total_items": len(lines),
        "total_qty": round(tot_qty, 2),
        "total_amount": round(tot_amt, 2),
    }

    return {
        "header": header,
        "items": lines,
    }


@router.post("/icm110")
def create_icm110_stock_voucher(
    req: ICM110VoucherSaveRequest,
    db: Session = Depends(get_db),
):
    """
    Create a new Internal Stock Adjustment / Issue / Transfer Voucher (ICM110 - BIKIT2 / BIKNB1 / BIKIM1 / BIKSTY)
    """
    company_code = (req.company_code or "99").strip()[:2]
    branch_code = (req.branch_code or "00").strip()[:2]
    doc_code = (req.doc_code or "211").strip()[:3]

    if req.header:
        company_code = (req.header.get("company_code") or company_code).strip()[:2]
        branch_code = (req.header.get("branch_code") or branch_code).strip()[:2]
        doc_code = (req.header.get("doc_code") or doc_code).strip()[:3]

    doc_date_str = req.doc_date or (req.header and req.header.get("doc_date")) or ""
    date_num = parse_date_to_as400(doc_date_str)
    if not date_num:
        now = datetime.now()
        date_num = int(f"{str(now.year)[-2:]}{now.month:02d}{now.day:02d}")

    d_str = str(date_num).zfill(6)
    month = int(d_str[2:4])
    if month < 1 or month > 12:
        month = 1
    month_col = f"N{month:02d}NB1"

    lines_to_insert = req.items or []
    if not lines_to_insert and req.header and req.header.get("items"):
        lines_to_insert = [ICM110ItemLine(**it) for it in req.header["items"]]

    if not lines_to_insert:
        raise HTTPException(status_code=400, detail="กรุณาระบุรายการสินค้าอย่างน้อย 1 รายการ")

    try:
        # 1. Get next running number from BIKNB1 with row lock
        base_no = month * 10000
        sql_nb = text(f"""
            SELECT "{month_col}"
            FROM iszdta."BIKNB1"
            WHERE TRIM("CMPNB1") = :c AND TRIM("BRNNB1") = :b AND TRIM("DCDNB1") = :d AND "YARNB1" = :y
            FOR UPDATE
        """)
        nb_val = db.execute(sql_nb, {"c": company_code, "b": branch_code, "d": doc_code, "y": 26}).scalar()

        sql_max = text("""
            SELECT COALESCE(MAX("DNOIT2"), :base)
            FROM iszdta."BIKIT2"
            WHERE TRIM("CMPIT2") = :c AND TRIM("BRNIT2") = :b AND TRIM("DCDIT2") = :d
              AND "DNOIT2" >= :base AND "DNOIT2" < :next_base
        """)
        max_dno = db.execute(sql_max, {
            "c": company_code, "b": branch_code, "d": doc_code,
            "base": base_no, "next_base": (month + 1) * 10000
        }).scalar() or base_no

        new_doc_no = int(max(int(nb_val or base_no), int(max_dno)) + 1)

        # 2. Update BIKNB1
        db.execute(text(f"""
            UPDATE iszdta."BIKNB1"
            SET "{month_col}" = :new_no
            WHERE TRIM("CMPNB1") = :c AND TRIM("BRNNB1") = :b AND TRIM("DCDNB1") = :d AND "YARNB1" = :y
        """), {"new_no": new_doc_no, "c": company_code, "b": branch_code, "d": doc_code, "y": 26})

        # 3. Insert items into BIKIT2 and update stock
        inserted_items = []
        for idx, it in enumerate(lines_to_insert):
            seq = (idx + 1) * 10
            f_wh = (it.from_whs or req.from_whs or "W00").strip()[:3]
            t_wh = (it.to_whs or req.to_whs or "").strip()[:3]
            mv_code = (it.movement_code or "29").strip()[:2]
            it_code = (it.item_code or "").strip()[:20]
            col_code = (it.color_code or "").strip()[:4]
            ser_no = (it.serial_no or "").strip()[:20]
            desc = (it.description or req.description or "").strip()[:30]
            na1 = (it.remarks_1 or req.remarks_1 or "").strip()[:30]
            na2 = (it.remarks_2 or req.remarks_2 or "").strip()[:30]
            q1 = float(it.qty or 1.0)
            q2 = float(it.qty2 or 0.0)
            u_cost = float(it.unit_cost or 0.0)
            tot_amt = float(it.total_amount or (q1 * u_cost))

            sql_ins = text("""
                INSERT INTO iszdta."BIKIT2" (
                    "STSIT2", "CMPIT2", "BRNIT2", "ITNIT2", "COLIT2", "SERIT2",
                    "IDTIT2", "MOVIT2", "DCDIT2", "DNOIT2", "SEQIT2",
                    "FWHIT2", "TWHIT2", "QT1IT2", "QT2IT2", "UC1IT2", "CT1IT2",
                    "DESIT2", "NA1IT2", "NA2IT2", "USRIT2", "WSTIT2"
                ) VALUES (
                    'A', :cmp, :brn, :itn, :col, :ser,
                    :idt, :mov, :dcd, :dno, :seq,
                    :fwh, :twh, :qt1, :qt2, :uc1, :ct1,
                    :des, :na1, :na2, 'USER', 'WS01'
                )
            """)
            db.execute(sql_ins, {
                "cmp": company_code, "brn": branch_code, "itn": it_code, "col": col_code, "ser": ser_no,
                "idt": date_num, "mov": mv_code, "dcd": doc_code, "dno": new_doc_no, "seq": seq,
                "fwh": f_wh, "twh": t_wh, "qt1": q1, "qt2": q2, "uc1": u_cost, "ct1": tot_amt,
                "des": desc, "na1": na1, "na2": na2
            })

            # Update BIKIM1 stock balance
            # For Issue (211, 214, 221): deduct from f_wh
            if doc_code in ("211", "214", "221") and f_wh:
                db.execute(text("""
                    UPDATE iszdta."BIKIM1"
                    SET "QT1IM1" = GREATEST(0, COALESCE("QT1IM1", 0) - :q),
                        "CT1IM1" = GREATEST(0, COALESCE("CT1IM1", 0) - :c)
                    WHERE TRIM("CMPIM1") = :cmp AND TRIM("WHSIM1") = :whs AND TRIM("ITNIM1") = :itn
                      AND (:ser = '' OR TRIM("SERIM1") = :ser)
                """), {"q": q1, "c": tot_amt, "cmp": company_code, "whs": f_wh, "itn": it_code, "ser": ser_no})

            # For Return / Receive / Positive adjustment (212, 213, 222): add to t_wh or f_wh
            target_add_wh = t_wh if t_wh else f_wh
            if doc_code in ("212", "213", "222") and target_add_wh:
                cnt = db.execute(text("""
                    SELECT COUNT(*) FROM iszdta."BIKIM1"
                    WHERE TRIM("CMPIM1") = :cmp AND TRIM("WHSIM1") = :whs AND TRIM("ITNIM1") = :itn
                      AND (:ser = '' OR TRIM("SERIM1") = :ser)
                """), {"cmp": company_code, "whs": target_add_wh, "itn": it_code, "ser": ser_no}).scalar() or 0

                if cnt > 0:
                    db.execute(text("""
                        UPDATE iszdta."BIKIM1"
                        SET "QT1IM1" = COALESCE("QT1IM1", 0) + :q,
                            "CT1IM1" = COALESCE("CT1IM1", 0) + :c
                        WHERE TRIM("CMPIM1") = :cmp AND TRIM("WHSIM1") = :whs AND TRIM("ITNIM1") = :itn
                          AND (:ser = '' OR TRIM("SERIM1") = :ser)
                    """), {"q": q1, "c": tot_amt, "cmp": company_code, "whs": target_add_wh, "itn": it_code, "ser": ser_no})
                else:
                    db.execute(text("""
                        INSERT INTO iszdta."BIKIM1" (
                            "STSIM1", "ITNIM1", "COLIM1", "SERIM1", "CMPIM1", "WHSIM1", "QT1IM1", "CT1IM1"
                        ) VALUES (
                            'A', :itn, :col, :ser, :cmp, :whs, :q, :c
                        )
                    """), {"itn": it_code, "col": col_code, "ser": ser_no, "cmp": company_code, "whs": target_add_wh, "q": q1, "c": tot_amt})

            # If vehicle chassis item, ensure BIKSTY active
            if ser_no:
                db.execute(text("""
                    UPDATE iszdta."BIKSTY"
                    SET "STSSTY" = 'A'
                    WHERE TRIM("SERSTY") = :ser
                """), {"ser": ser_no})

            inserted_items.append({
                "seq_no": seq,
                "item_code": it_code,
                "qty": q1,
                "unit_cost": u_cost,
                "total_amount": tot_amt,
            })

        db.commit()
        return {
            "success": True,
            "message": f"บันทึกเอกสาร {doc_code}/{new_doc_no} สำเร็จเรียบร้อยแล้ว",
            "company_code": company_code,
            "branch_code": branch_code,
            "doc_code": doc_code,
            "doc_no": new_doc_no,
            "doc_date": date_num,
            "doc_date_formatted": format_as400_date(date_num),
            "inserted_count": len(inserted_items),
        }
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"เกิดข้อผิดพลาดในการบันทึกเอกสาร: {str(e)}")


@router.delete("/icm110/{doc_code}/{doc_no}")
@router.post("/icm110/{doc_code}/{doc_no}/cancel")
def cancel_icm110_stock_voucher(
    doc_code: str,
    doc_no: int,
    db: Session = Depends(get_db),
):
    """
    Void / Cancel an Internal Stock Adjustment voucher (sets STSIT2 = 'I')
    """
    clean_dcd = doc_code.strip()
    try:
        sql = text("""
            UPDATE iszdta."BIKIT2"
            SET "STSIT2" = 'I'
            WHERE TRIM("DCDIT2") = :dcd AND "DNOIT2" = :dno
        """)
        res = db.execute(sql, {"dcd": clean_dcd, "dno": doc_no})
        if res.rowcount == 0:
            raise HTTPException(status_code=404, detail="ไม่พบเอกสารที่ต้องการยกเลิก")
        db.commit()
        return {"success": True, "message": f"ยกเลิกเอกสาร {clean_dcd}/{doc_no} เรียบร้อยแล้ว"}
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"เกิดข้อผิดพลาดในการยกเลิกเอกสาร: {str(e)}")



# ─────────────────────────────────────────────────────────────────────────────
# 9. ICR110C: พิมพ์แบบฟอร์ม รับ เบิก โอนสินค้า (Print Stock Voucher - ICM111P)
# ─────────────────────────────────────────────────────────────────────────────
class BatchVoucherItemReq(BaseModel):
    doc_code: str
    doc_no: int
    company_code: Optional[str] = "99"
    branch_code: Optional[str] = "00"

class BatchVouchersRequest(BaseModel):
    vouchers: List[BatchVoucherItemReq]


@router.get("/icr110")
def list_icr110_vouchers_to_print(
    company_code: Optional[str] = Query("99"),
    branch_code: Optional[str] = Query(None),
    year: Optional[str] = Query(None),
    doc_code: Optional[str] = Query(None),
    doc_no_from: Optional[int] = Query(None),
    doc_no_to: Optional[int] = Query(None),
    doc_no: Optional[int] = Query(None),
    date_from: Optional[int] = Query(None),
    date_to: Optional[int] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(200, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Stock Vouchers for Print Confirmation (ICR110C - BIKIT2 ⨝ BIKIT1 ⨝ BIKCDE)
    Matches DSPF ICR11001 & PRTF ICM111P parameters.
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if company_code and company_code.strip():
        conditions.append('c.company_code = :cmp')
        params["cmp"] = company_code.strip()

    if branch_code and branch_code.strip() and branch_code.strip() != "ALL":
        conditions.append('c.branch_code = :brn')
        params["brn"] = branch_code.strip()

    if doc_code and doc_code.strip() and doc_code.strip() != "ALL":
        conditions.append('c.doc_code = :dcd')
        params["dcd"] = doc_code.strip()

    if doc_no_from is not None:
        conditions.append('c.doc_no >= :dno_from')
        params["dno_from"] = doc_no_from

    if doc_no_to is not None:
        conditions.append('c.doc_no <= :dno_to')
        params["dno_to"] = doc_no_to

    if doc_no is not None:
        conditions.append('c.doc_no = :dno')
        params["dno"] = doc_no

    if year and year.strip():
        yr_clean = year.strip()
        # year is 2-digit AS/400 year (e.g. '26')
        conditions.append('CAST(c.doc_date AS TEXT) LIKE :yr_pat')
        params["yr_pat"] = f"{yr_clean}%"

    if date_from is not None:
        conditions.append('c.doc_date >= :dt_from')
        params["dt_from"] = date_from

    if date_to is not None:
        conditions.append('c.doc_date <= :dt_to')
        params["dt_to"] = date_to

    if search and search.strip():
        s = f"%{search.strip()}%"
        conditions.append('(CAST(c.doc_no AS TEXT) ILIKE :s OR c.ref_doc ILIKE :s OR c.items_summary ILIKE :s OR c.serials_summary ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        WITH v_it2 AS (
            SELECT 
                MAX(TRIM(t."STSIT2")) AS status,
                TRIM(t."CMPIT2") AS company_code,
                TRIM(t."BRNIT2") AS branch_code,
                TRIM(t."DCDIT2") AS doc_code,
                t."DNOIT2" AS doc_no,
                1 AS seq_no,
                MIN(t."IDTIT2") AS doc_date,
                COALESCE(MIN(NULLIF(TRIM(t."RDNIT2"), '')), MIN(NULLIF(TRIM(t."DESIT2"), '')), '') AS ref_doc,
                SUM(COALESCE(t."AT1IT2", 0)) AS total_amount,
                0.0 AS vat_amount,
                COALESCE(MIN(NULLIF(TRIM(t."FWHIT2"), '')), 'W00') AS from_wh,
                COALESCE(MIN(NULLIF(TRIM(t."TWHIT2"), '')), '') AS to_wh,
                COALESCE(MIN(NULLIF(TRIM(t."MOVIT2"), '')), '01') AS movement_code,
                COUNT(*) AS line_count,
                SUM(COALESCE(t."QT1IT2", 0)) AS total_qty,
                COALESCE(STRING_AGG(DISTINCT TRIM(t."ITNIT2"), ', ') FILTER (WHERE TRIM(t."ITNIT2") != ''), '') AS items_summary,
                COALESCE(STRING_AGG(DISTINCT TRIM(t."SERIT2"), ', ') FILTER (WHERE TRIM(t."SERIT2") != ''), '') AS serials_summary
            FROM iszdta."BIKIT2" t
            GROUP BY t."CMPIT2", t."BRNIT2", t."DCDIT2", t."DNOIT2"
        ),
        v_it1 AS (
            SELECT 
                MAX(TRIM(h."STSIT1")) AS status,
                TRIM(h."CMPIT1") AS company_code,
                TRIM(h."BRNIT1") AS branch_code,
                TRIM(h."DCDIT1") AS doc_code,
                h."DNOIT1" AS doc_no,
                1 AS seq_no,
                MIN(h."IDTIT1") AS doc_date,
                COALESCE(MIN(NULLIF(TRIM(h."RDNIT1"), '')), MIN(NULLIF(TRIM(h."DESIT1"), '')), '') AS ref_doc,
                SUM(COALESCE(h."AT1IT1", 0)) AS total_amount,
                SUM(COALESCE(h."VAMIT1", 0)) AS vat_amount,
                COALESCE(MIN(NULLIF(TRIM(h."FWHIT1"), '')), 'W00') AS from_wh,
                COALESCE(MIN(NULLIF(TRIM(h."TWHIT1"), '')), '') AS to_wh,
                COALESCE(MIN(NULLIF(TRIM(h."MOVIT1"), '')), '01') AS movement_code,
                COUNT(*) AS line_count,
                SUM(COALESCE(h."QT1IT1", 0)) AS total_qty,
                COALESCE(STRING_AGG(DISTINCT TRIM(h."ITNIT1"), ', ') FILTER (WHERE TRIM(h."ITNIT1") != ''), '') AS items_summary,
                COALESCE(STRING_AGG(DISTINCT TRIM(h."SERIT1"), ', ') FILTER (WHERE TRIM(h."SERIT1") != ''), '') AS serials_summary
            FROM iszdta."BIKIT1" h
            WHERE NOT EXISTS (
                SELECT 1 FROM v_it2 
                WHERE v_it2.company_code = TRIM(h."CMPIT1")
                  AND v_it2.branch_code = TRIM(h."BRNIT1")
                  AND v_it2.doc_code = TRIM(h."DCDIT1")
                  AND v_it2.doc_no = h."DNOIT1"
            )
            GROUP BY h."CMPIT1", h."BRNIT1", h."DCDIT1", h."DNOIT1"
        ),
        combined AS (
            SELECT * FROM v_it2
            UNION ALL
            SELECT * FROM v_it1
        )
        SELECT 
            c.*,
            COALESCE(TRIM(fw."TNMCDE"), c.from_wh) AS from_wh_name,
            COALESCE(TRIM(tw."TNMCDE"), c.to_wh) AS to_wh_name,
            COALESCE(TRIM(mv."TNMCDE"), c.movement_code) AS movement_name
        FROM combined c
        LEFT JOIN iszdta."BIKCDE" fw ON c.from_wh = TRIM(fw."CNOCDE") AND fw."CIDCDE" = 'WH'
        LEFT JOIN iszdta."BIKCDE" tw ON c.to_wh = TRIM(tw."CNOCDE") AND tw."CIDCDE" = 'WH'
        LEFT JOIN iszdta."BIKCDE" mv ON c.movement_code = TRIM(mv."CNOCDE") AND mv."CIDCDE" = 'MV'
        WHERE {where_clause}
        ORDER BY c.doc_date DESC, c.doc_no DESC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    total_amount = 0.0

    doc_titles = {
        "211": "ใบรับสินค้า/อะไหล่ (Stock Issue In)",
        "212": "ใบส่งคืนสินค้า/อะไหล่ (Stock Issue Out)",
        "213": "ใบปรับปรุงยอดเพิ่ม (Stock Adjust In)",
        "214": "ใบปรับปรุงยอดลด (Stock Adjust Out)",
        "220": "ใบรับโอนย้ายคลังสินค้า (Transfer W/h : Rec.)",
        "221": "ใบโอนย้ายคลังสินค้า (Transfer W/h : Issue)",
        "222": "ใบรับโอนย้ายคลังภายใน (Transfer Job Number)",
        "112": "ใบขาย (Sales Voucher)",
        "611": "ใบรับสินค้าทั่วไป (Stock Receiving)",
        "614": "ใบรับสินค้าเข้าคลัง (Goods Receipt)",
        "115": "ใบโอนย้ายคลังสินค้า (Warehouse Transfer)",
    }

    for r in rows:
        item = dict(r)
        d_val = int(item["doc_date"]) if item["doc_date"] is not None else 0
        item["doc_date_formatted"] = format_as400_date(d_val)
        item["doc_no"] = int(item["doc_no"]) if item["doc_no"] is not None else 0
        item["total_amount"] = float(item["total_amount"])
        item["vat_amount"] = float(item["vat_amount"])
        item["line_count"] = int(item["line_count"]) if item["line_count"] is not None else 1
        item["total_qty"] = float(item["total_qty"]) if item["total_qty"] is not None else 0.0
        item["doc_code_name"] = doc_titles.get(item["doc_code"], f"เอกสาร {item['doc_code']}")
        total_amount += item["total_amount"]
        items.append(item)

    return {
        "total": len(items),
        "total_amount": round(total_amount, 2),
        "items": items,
    }


@router.post("/icr110/batch-vouchers")
def get_icr110_batch_vouchers(
    payload: BatchVouchersRequest,
    db: Session = Depends(get_db),
):
    """
    Fetch full voucher details for batch printing multiple vouchers (ICM111P batch layout)
    """
    vouchers = []
    for v in payload.vouchers:
        try:
            detail = get_icm110_voucher_detail(
                doc_code=v.doc_code,
                doc_no=v.doc_no,
                company_code=v.company_code or "99",
                branch_code=v.branch_code or "00",
                db=db
            )
            vouchers.append(detail)
        except Exception:
            continue

    return {
        "count": len(vouchers),
        "vouchers": vouchers,
    }


# ─────────────────────────────────────────────────────────────────────────────
# 9. ICR120C: รายงานค่าเปรียบเทียบระหว่างแฟ้มต่างๆในระบบสินค้า (Reconciliation)
# ─────────────────────────────────────────────────────────────────────────────
@router.get("/icr120")
def list_icr120_cross_file_comparison(
    company_code: Optional[str] = Query("99"),
    branch_code: Optional[str] = Query(None),
    check_type: Optional[str] = Query("1"),  # 1: IM1/IM2, 2: IM3/IM4, 3: IM1/IM3, 4: IM2/IM4, ALL
    warehouse: Optional[str] = Query(None),
    status_filter: Optional[str] = Query(None),  # VARIANCE vs ALL
    search: Optional[str] = Query(None),
    limit: int = Query(300, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    Cross-file stock reconciliation between BIKIM1 and BIKIM2 (ICR120C)
    Matches DSPF ICR12001 & PRTF ICR120PT.
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if company_code and company_code.strip():
        conditions.append('i."CMPIM1" = :cmp')
        params["cmp"] = company_code.strip()

    if warehouse and warehouse.strip() and warehouse.strip() != "ALL":
        conditions.append('TRIM(i."WHSIM1") = :whs')
        params["whs"] = warehouse.strip()

    if search and search.strip():
        s = f"%{search.strip()}%"
        conditions.append('(TRIM(i."ITNIM1") ILIKE :s OR TRIM(p."TN1PM1") ILIKE :s OR TRIM(i."WHSIM1") ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        WITH im2_summary AS (
            SELECT 
                TRIM("ITNIM2") AS itn,
                TRIM("FWHIM2") AS whs,
                SUM(
                    CASE 
                        WHEN TRIM("MOVIM2") IN ('00', '02', '10', '11', '12', '13', '14', '19') THEN COALESCE("QT1IM2", 0)
                        WHEN TRIM("MOVIM2") IN ('01', '21', '22', '23', '24', '25', '26', '27', '28', '29') THEN -COALESCE("QT1IM2", 0)
                        ELSE COALESCE("QT1IM2", 0)
                    END
                ) AS movement_qty,
                SUM(
                    CASE 
                        WHEN TRIM("MOVIM2") IN ('00', '02', '10', '11', '12', '13', '14', '19') THEN COALESCE("CT1IM2", 0)
                        WHEN TRIM("MOVIM2") IN ('01', '21', '22', '23', '24', '25', '26', '27', '28', '29') THEN -COALESCE("CT1IM2", 0)
                        ELSE COALESCE("CT1IM2", 0)
                    END
                ) AS movement_cost
            FROM iszdta."BIKIM2"
            GROUP BY TRIM("ITNIM2"), TRIM("FWHIM2")
        )
        SELECT 
            TRIM(i."CMPIM1") AS company_code,
            TRIM(i."ITNIM1") AS item_code,
            COALESCE(TRIM(p."TN1PM1"), TRIM(p."EN1PM1"), TRIM(i."ITNIM1")) AS item_name,
            TRIM(i."WHSIM1") AS warehouse,
            COALESCE(TRIM(w."TNMCDE"), TRIM(i."WHSIM1")) AS warehouse_name,
            COALESCE(i."QT1IM1", 0) AS master_qty,
            COALESCE(i."CT1IM1", 0) AS master_cost,
            COALESCE(m.movement_qty, 0) AS movement_qty,
            COALESCE(m.movement_cost, 0) AS movement_cost,
            (COALESCE(i."QT1IM1", 0) - COALESCE(m.movement_qty, 0)) AS diff_qty,
            (COALESCE(i."CT1IM1", 0) - COALESCE(m.movement_cost, 0)) AS diff_cost,
            CASE 
                WHEN (COALESCE(i."QT1IM1", 0) - COALESCE(m.movement_qty, 0)) = 0 
                 AND ABS(COALESCE(i."CT1IM1", 0) - COALESCE(m.movement_cost, 0)) < 0.01 
                THEN 'BALANCED'
                ELSE 'VARIANCE'
            END AS audit_status
        FROM iszdta."BIKIM1" i
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(i."ITNIM1") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKCDE" w ON TRIM(i."WHSIM1") = TRIM(w."CNOCDE") AND w."CIDCDE" = 'WH'
        LEFT JOIN im2_summary m ON TRIM(i."ITNIM1") = m.itn AND TRIM(i."WHSIM1") = m.whs
        WHERE {where_clause}
        ORDER BY 
            (CASE WHEN (COALESCE(i."QT1IM1", 0) - COALESCE(m.movement_qty, 0)) != 0 THEN 0 ELSE 1 END),
            TRIM(i."ITNIM1") ASC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    total_master_qty = 0
    total_diff_qty = 0

    for r in rows:
        item = dict(r)
        item["master_qty"] = float(item["master_qty"])
        item["master_cost"] = float(item["master_cost"])
        item["movement_qty"] = float(item["movement_qty"])
        item["movement_cost"] = float(item["movement_cost"])
        item["diff_qty"] = float(item["diff_qty"])
        item["diff_cost"] = float(item["diff_cost"])
        
        if status_filter == "VARIANCE" and item["audit_status"] != "VARIANCE":
            continue

        total_master_qty += item["master_qty"]
        total_diff_qty += item["diff_qty"]
        items.append(item)

    return {
        "total": len(items),
        "total_master_qty": total_master_qty,
        "total_diff_qty": total_diff_qty,
        "items": items,
    }


# ─────────────────────────────────────────────────────────────────────────────
# 10. ICR130C: รายงานตรวจสอบการเคลื่อนไหวประจำวันระบบสินค้า (Daily Movements)
# ─────────────────────────────────────────────────────────────────────────────
@router.get("/icr130")
def list_icr130_daily_movements(
    company_code: Optional[str] = Query("99"),
    branch_code: Optional[str] = Query(None),
    doc_date: Optional[int] = Query(None, description="YYMMDD e.g. 260101"),
    date_from: Optional[int] = Query(None),
    date_to: Optional[int] = Query(None),
    from_wh: Optional[str] = Query(None),
    to_wh: Optional[str] = Query(None),
    doc_code: Optional[str] = Query(None),
    sort_by: Optional[str] = Query("1"),  # 1: By Warehouse, 2: By Document No
    search: Optional[str] = Query(None),
    limit: int = Query(200, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Daily Inventory Movements (ICR130C - BIKIM2)
    Matches DSPF ICR13001 & PRTF ICR130PT.
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if company_code and company_code.strip():
        conditions.append('m."CMPIM2" = :cmp')
        params["cmp"] = company_code.strip()

    if branch_code and branch_code.strip() and branch_code.strip() != "ALL":
        conditions.append('m."BRNIM2" = :brn')
        params["brn"] = branch_code.strip()

    if doc_date:
        conditions.append('m."IDTIM2" = :dd')
        params["dd"] = doc_date

    if date_from:
        conditions.append('m."IDTIM2" >= :dt_from')
        params["dt_from"] = date_from

    if date_to:
        conditions.append('m."IDTIM2" <= :dt_to')
        params["dt_to"] = date_to

    if doc_code and doc_code.strip() and doc_code.strip() != "ALL":
        conditions.append('TRIM(m."DCDIM2") = :dcd')
        params["dcd"] = doc_code.strip()

    if from_wh and from_wh.strip() and from_wh.strip() != "ALL":
        conditions.append('TRIM(m."FWHIM2") = :fwh')
        params["fwh"] = from_wh.strip()

    if to_wh and to_wh.strip() and to_wh.strip() != "ALL":
        conditions.append('TRIM(m."TWHIM2") = :twh')
        params["twh"] = to_wh.strip()

    if search and search.strip():
        s = f"%{search.strip()}%"
        conditions.append("""
            (TRIM(m."ITNIM2") ILIKE :s 
             OR TRIM(m."SERIM2") ILIKE :s 
             OR CAST(m."DNOIM2" AS TEXT) ILIKE :s 
             OR TRIM(p."TN1PM1") ILIKE :s
             OR TRIM(m."DESIM2") ILIKE :s)
        """)
        params["s"] = s

    where_clause = " AND ".join(conditions)

    order_by = 'm."FWHIM2" ASC, m."IDTIM2" DESC, m."DNOIM2" DESC'
    if sort_by == "2":
        order_by = 'm."IDTIM2" DESC, m."DNOIM2" DESC, m."SEQIM2" ASC'

    sql = text(f"""
        SELECT 
            m."STSIM2" AS status,
            TRIM(m."CMPIM2") AS company_code,
            TRIM(m."BRNIM2") AS branch_code,
            m."IDTIM2" AS doc_date,
            TRIM(m."MOVIM2") AS mov_type,
            COALESCE(TRIM(mv."TNMCDE"), TRIM(m."MOVIM2"), '01') AS mov_name,
            TRIM(m."DCDIM2") AS doc_code,
            m."DNOIM2" AS doc_no,
            m."SEQIM2" AS seq_no,
            TRIM(m."ITNIM2") AS item_code,
            COALESCE(TRIM(p."TN1PM1"), TRIM(p."EN1PM1"), TRIM(m."ITNIM2")) AS item_name,
            TRIM(m."COLIM2") AS color_code,
            COALESCE(TRIM(c."TNMCDE"), TRIM(m."COLIM2"), '') AS color_name,
            TRIM(m."SERIM2") AS frame_no,
            COALESCE(TRIM(s."SNOSTY"), '') AS engine_no,
            TRIM(m."FWHIM2") AS from_whs,
            COALESCE(TRIM(fw."TNMCDE"), TRIM(m."FWHIM2"), '') AS from_wh_name,
            TRIM(m."TWHIM2") AS to_whs,
            COALESCE(TRIM(tw."TNMCDE"), TRIM(m."TWHIM2"), '') AS to_wh_name,
            COALESCE(m."QT1IM2", 0) AS qty,
            COALESCE(m."QT2IM2", 0) AS qty2,
            COALESCE(TRIM(p."UT1PM1"), 'คัน') AS unit,
            COALESCE(m."CT1IM2", 0) AS cost,
            COALESCE(m."AT1IM2", (COALESCE(m."QT1IM2", 0) * COALESCE(m."CT1IM2", 0))) AS total_amount,
            COALESCE(TRIM(m."DESIM2"), '') AS description
        FROM iszdta."BIKIM2" m
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(m."ITNIM2") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKSTY" s ON TRIM(m."SERIM2") = TRIM(s."SERSTY")
        LEFT JOIN iszdta."BIKCDE" mv ON TRIM(m."MOVIM2") = TRIM(mv."CNOCDE") AND mv."CIDCDE" = 'MV'
        LEFT JOIN iszdta."BIKCDE" c ON TRIM(m."COLIM2") = TRIM(c."CNOCDE") AND c."CIDCDE" = 'IC'
        LEFT JOIN iszdta."BIKCDE" fw ON TRIM(m."FWHIM2") = TRIM(fw."CNOCDE") AND fw."CIDCDE" = 'WH'
        LEFT JOIN iszdta."BIKCDE" tw ON TRIM(m."TWHIM2") = TRIM(tw."CNOCDE") AND tw."CIDCDE" = 'WH'
        WHERE {where_clause}
        ORDER BY {order_by}
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    total_qty = 0
    total_amount = 0.0

    for r in rows:
        item = dict(r)
        d_val = int(item["doc_date"]) if item["doc_date"] is not None else 0
        item["doc_date_formatted"] = format_as400_date(d_val)
        item["doc_no"] = int(item["doc_no"]) if item["doc_no"] is not None else 0
        item["qty"] = float(item["qty"])
        item["qty2"] = float(item["qty2"])
        item["cost"] = float(item["cost"])
        item["total_amount"] = float(item["total_amount"])
        total_qty += item["qty"]
        total_amount += item["total_amount"]
        items.append(item)

    return {
        "total": len(items),
        "total_qty": total_qty,
        "total_amount": round(total_amount, 2),
        "items": items,
    }


# ─────────────────────────────────────────────────────────────────────────────
# 11. ICR210C: รายงานสินค้าคงเหลือ (Listing Stock On Hand)
# ─────────────────────────────────────────────────────────────────────────────
@router.get("/icr210")
def list_icr210_stock_on_hand(
    company: str = Query("99"),
    select_type: str = Query("1", description="1-Product, 2-Warehouse, 3-Frame No, 4-Warehouse/Lot"),
    item_code: Optional[str] = Query(None),
    warehouse: Optional[str] = Query(None),
    frame_no: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    month_year: Optional[str] = Query(None, description="MM/YY e.g. 10/26"),
    limit: int = Query(100, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    Listing Stock On Hand Report (ICR210C - BIKIM1 ⨝ BIKPM1)
    """
    wh_sql = text("""SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = 'WH'""")
    wh_map = {r["code"]: r["name"] for r in db.execute(wh_sql).mappings().fetchall() if r["code"]}

    conditions = ["COALESCE(i.\"QT1IM1\", 0) > 0"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if item_code:
        conditions.append('TRIM(i."ITNIM1") = :itn')
        params["itn"] = item_code.strip()

    if warehouse and warehouse != "ALL":
        conditions.append('TRIM(i."WHSIM1") = :whs')
        params["whs"] = warehouse.strip()

    if frame_no:
        conditions.append('TRIM(i."SERIM1") ILIKE :frm')
        params["frm"] = f"%{frame_no.strip()}%"

    if search:
        s = f"%{search.strip()}%"
        conditions.append("""
            (TRIM(i."ITNIM1") ILIKE :s 
             OR TRIM(p."TN1PM1") ILIKE :s 
             OR TRIM(i."SERIM1") ILIKE :s 
             OR TRIM(i."WHSIM1") ILIKE :s)
        """)
        params["s"] = s

    where_clause = " AND ".join(conditions)

    # Collation & order by select_type
    order_clause = 'i."ITNIM1" ASC, i."WHSIM1" ASC'
    if select_type == "2":
        order_clause = 'i."WHSIM1" ASC, i."ITNIM1" ASC'
    elif select_type == "3":
        order_clause = 'i."SERIM1" ASC, i."ITNIM1" ASC'
    elif select_type == "4":
        order_clause = 'i."WHSIM1" ASC, i."ITNIM1" ASC'

    sql_count = text(f"""
        SELECT COUNT(*) AS total, 
               COALESCE(SUM(i."QT1IM1"), 0) AS total_qty,
               COALESCE(SUM(i."QT1IM1" * i."CT1IM1"), 0) AS total_amount
        FROM iszdta."BIKIM1" i
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(i."ITNIM1") = TRIM(p."ITNPM1")
        WHERE {where_clause}
    """)
    totals = db.execute(sql_count, params).mappings().fetchone()
    total_count = int(totals["total"]) if totals and totals["total"] else 0
    grand_total_qty = float(totals["total_qty"]) if totals and totals["total_qty"] else 0.0
    grand_total_amount = float(totals["total_amount"]) if totals and totals["total_amount"] else 0.0

    sql = text(f"""
        SELECT 
            TRIM(i."ITNIM1") AS item_code,
            TRIM(p."TN1PM1") AS item_name,
            TRIM(i."WHSIM1") AS warehouse,
            TRIM(i."SERIM1") AS frame_no,
            '' AS engine_no,
            '' AS lot_no,
            COALESCE(i."QT1IM1", 0) AS on_hand_qty,
            COALESCE(i."CT1IM1", 0) AS unit_cost,
            (COALESCE(i."QT1IM1", 0) * COALESCE(i."CT1IM1", 0)) AS total_amount,
            i."CDTIM1" AS receive_date_raw
        FROM iszdta."BIKIM1" i
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(i."ITNIM1") = TRIM(p."ITNPM1")
        WHERE {where_clause}
        ORDER BY {order_clause}
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    for r in rows:
        item = dict(r)
        item["warehouse_name"] = wh_map.get(item["warehouse"], item["warehouse"])
        item["on_hand_qty"] = float(item["on_hand_qty"])
        item["unit_cost"] = float(item["unit_cost"])
        item["total_amount"] = float(item["total_amount"])
        raw = str(item.get("receive_date_raw") or "").zfill(6)
        item["receive_date"] = f"{raw[0:2]}/{raw[2:4]}/{raw[4:6]}" if len(raw) == 6 and raw != "000000" else "-"
        items.append(item)

    return {
        "total": total_count,
        "grand_total_qty": grand_total_qty,
        "grand_total_amount": round(grand_total_amount, 2),
        "items": items,
    }


# ─────────────────────────────────────────────────────────────────────────────
# 12. ICR220C: รายงานสรุปการเคลื่อนไหวสินค้าประจำเดือน (Monthly Movement Summary)
# ─────────────────────────────────────────────────────────────────────────────
@router.get("/icr220")
def list_icr220_monthly_movement(
    company: str = Query("99"),
    warehouse: Optional[str] = Query(None),
    period: Optional[str] = Query(None, description="MM/YY e.g. 10/26"),
    item_code: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(100, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    Monthly Stock Movement Summary (ICR220C - BIKIM1 / BIKIM2)
    """
    wh_sql = text("""SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = 'WH'""")
    wh_map = {r["code"]: r["name"] for r in db.execute(wh_sql).mappings().fetchall() if r["code"]}

    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if warehouse and warehouse != "ALL":
        conditions.append('TRIM(i."WHSIM1") = :whs')
        params["whs"] = warehouse.strip()

    if item_code:
        conditions.append('TRIM(i."ITNIM1") = :itn')
        params["itn"] = item_code.strip()

    if search:
        s = f"%{search.strip()}%"
        conditions.append('(TRIM(i."ITNIM1") ILIKE :s OR TRIM(p."TN1PM1") ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            TRIM(i."ITNIM1") AS item_code,
            TRIM(p."TN1PM1") AS item_name,
            TRIM(i."WHSIM1") AS warehouse,
            COALESCE(i."QT1IM1", 0) AS opening_qty,
            COALESCE(m.in_qty, 0) AS in_qty,
            COALESCE(m.out_qty, 0) AS out_qty,
            (COALESCE(i."QT1IM1", 0) + COALESCE(m.in_qty, 0) - COALESCE(m.out_qty, 0)) AS balance_qty,
            COALESCE(i."CT1IM1", 0) AS unit_cost,
            ((COALESCE(i."QT1IM1", 0) + COALESCE(m.in_qty, 0) - COALESCE(m.out_qty, 0)) * COALESCE(i."CT1IM1", 0)) AS total_amount
        FROM iszdta."BIKIM1" i
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(i."ITNIM1") = TRIM(p."ITNPM1")
        LEFT JOIN (
            SELECT 
                TRIM("ITNIM2") AS item_code,
                TRIM("FWHIM2") AS warehouse,
                SUM(CASE WHEN TRIM("MOVIM2") IN ('00', '02', '10', '11', '12', '13', '14', '19') THEN COALESCE("QT1IM2", 0) ELSE 0 END) AS in_qty,
                SUM(CASE WHEN TRIM("MOVIM2") IN ('01', '21', '22', '23', '24', '25', '26', '27', '28', '29') THEN COALESCE("QT1IM2", 0) ELSE 0 END) AS out_qty
            FROM iszdta."BIKIM2"
            GROUP BY TRIM("ITNIM2"), TRIM("FWHIM2")
        ) m ON TRIM(i."ITNIM1") = m.item_code AND TRIM(i."WHSIM1") = m.warehouse
        WHERE {where_clause}
        ORDER BY i."ITNIM1" ASC, i."WHSIM1" ASC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    grand_total_qty = 0.0
    grand_total_amount = 0.0

    for r in rows:
        item = dict(r)
        item["warehouse_name"] = wh_map.get(item["warehouse"], item["warehouse"])
        item["opening_qty"] = float(item["opening_qty"])
        item["in_qty"] = float(item["in_qty"])
        item["out_qty"] = float(item["out_qty"])
        item["balance_qty"] = float(item["balance_qty"])
        item["unit_cost"] = float(item["unit_cost"])
        item["total_amount"] = float(item["total_amount"])
        grand_total_qty += item["balance_qty"]
        grand_total_amount += item["total_amount"]
        items.append(item)

    return {
        "total": len(items),
        "grand_total_qty": grand_total_qty,
        "grand_total_amount": round(grand_total_amount, 2),
        "items": items,
    }


# ─────────────────────────────────────────────────────────────────────────────
# 13. ICR230C: บัญชีคุมสินค้า / สต็อกการ์ด (Stock Card Ledger)
# ─────────────────────────────────────────────────────────────────────────────
@router.get("/icr230")
def list_icr230_stock_card(
    company: str = Query("99"),
    item_code: Optional[str] = Query(None, description="Item Code for Stock Card"),
    warehouse: Optional[str] = Query(None),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=2000),
    db: Session = Depends(get_db),
):
    """
    Stock Card Ledger Report (ICR230C - BIKIM2 ⨝ BIKCDE(MV))
    """
    wh_sql = text("""SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = 'WH'""")
    wh_map = {r["code"]: r["name"] for r in db.execute(wh_sql).mappings().fetchall() if r["code"]}

    mv_sql = text("""SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = 'MV'""")
    mv_map = {r["code"]: r["name"] for r in db.execute(mv_sql).mappings().fetchall() if r["code"]}

    if not item_code or not item_code.strip():
        first_row = db.execute(text('SELECT TRIM("ITNIM2") FROM iszdta."BIKIM2" WHERE TRIM("ITNIM2") != \'\' ORDER BY "IDTIM2" DESC LIMIT 1')).scalar()
        if not first_row:
            first_row = db.execute(text('SELECT TRIM("ITNIM1") FROM iszdta."BIKIM1" WHERE TRIM("ITNIM1") != \'\' LIMIT 1')).scalar()
        item_code = first_row or ""

    if not item_code:
        return {
            "item_code": "",
            "item_name": "",
            "total": 0,
            "total_in": 0.0,
            "total_out": 0.0,
            "final_balance": 0.0,
            "items": [],
        }

    # Product info
    p_sql = text("""SELECT TRIM("TN1PM1") AS name FROM iszdta."BIKPM1" WHERE TRIM("ITNPM1") = :itn LIMIT 1""")
    p_row = db.execute(p_sql, {"itn": item_code.strip()}).mappings().fetchone()
    item_name = p_row["name"] if p_row and p_row["name"] else ""

    conditions = ['TRIM(m."ITNIM2") = :itn']
    params: Dict[str, Any] = {"itn": item_code.strip(), "limit": limit}

    if warehouse and warehouse != "ALL":
        conditions.append('(TRIM(m."FWHIM2") = :whs OR TRIM(m."TWHIM2") = :whs)')
        params["whs"] = warehouse.strip()

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            m."IDTIM2" AS doc_date,
            TRIM(m."DCDIM2") AS doc_code,
            m."DNOIM2" AS doc_no,
            TRIM(m."MOVIM2") AS mov_code,
            TRIM(m."FWHIM2") AS warehouse,
            TRIM(m."TWHIM2") AS to_warehouse,
            TRIM(m."SERIM2") AS chassis_no,
            COALESCE(m."QT1IM2", 0) AS qty,
            COALESCE(m."CT1IM2", 0) AS unit_cost,
            (COALESCE(m."QT1IM2", 0) * COALESCE(m."CT1IM2", 0)) AS total_amount,
            TRIM(m."DESIM2") AS reference
        FROM iszdta."BIKIM2" m
        WHERE {where_clause}
        ORDER BY m."IDTIM2" ASC, m."DNOIM2" ASC
        LIMIT :limit
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    running_balance = 0.0
    total_in = 0.0
    total_out = 0.0

    for r in rows:
        item = dict(r)
        item["doc_date_formatted"] = format_as400_date(item["doc_date"])
        item["doc_no"] = int(item["doc_no"]) if item["doc_no"] is not None else 0
        item["warehouse_name"] = wh_map.get(item["warehouse"], item["warehouse"])
        item["mov_name"] = mv_map.get(item["mov_code"], item["mov_code"])
        item["mov_type"] = item["mov_code"]
        item["frame_no"] = item.get("chassis_no") or ""
        item["from_whs"] = item.get("warehouse") or ""
        item["to_whs"] = item.get("to_warehouse") or ""
        item["item_code"] = item_code.strip()
        item["item_name"] = item_name
        qty = float(item["qty"])
        unit_cost = float(item["unit_cost"])
        item["unit_cost"] = unit_cost
        item["total_amount"] = float(item["total_amount"])

        # Determine In or Out
        if item["mov_code"] in ('00', '02', '10', '11', '12', '13', '14', '19'):
            item["in_qty"] = qty
            item["out_qty"] = 0.0
            running_balance += qty
            total_in += qty
        else:
            item["in_qty"] = 0.0
            item["out_qty"] = qty
            running_balance -= qty
            total_out += qty

        item["balance_qty"] = running_balance
        item["running_balance"] = running_balance
        items.append(item)

    return {
        "item_code": item_code.strip(),
        "item_name": item_name,
        "total": len(items),
        "total_in": total_in,
        "total_out": total_out,
        "final_balance": running_balance,
        "items": items,
    }


# ─────────────────────────────────────────────────────────────────────────────
# 14. ICR240C: รายงานการใช้วัตถุดิบตามคัสซี/งาน (Listing Raw Material Usage by Job)
# ─────────────────────────────────────────────────────────────────────────────
@router.get("/icr240")
def list_icr240_material_by_job(
    company: str = Query("99"),
    job_code: Optional[str] = Query(None),
    warehouse: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """
    Listing Raw Material Usage by Job / Chassis (ICR240C - BIKIT2)
    """
    wh_sql = text("""SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = 'WH'""")
    wh_map = {r["code"]: r["name"] for r in db.execute(wh_sql).mappings().fetchall() if r["code"]}

    conditions = ["1=1"]
    params: Dict[str, Any] = {}

    if job_code:
        conditions.append('(TRIM(t."DEPIT2") = :job OR TRIM(t."SERIT2") ILIKE :job)')
        params["job"] = job_code.strip()

    if search:
        s = f"%{search.strip()}%"
        conditions.append('(TRIM(t."ITNIT2") ILIKE :s OR TRIM(p."TN1PM1") ILIKE :s OR TRIM(t."SERIT2") ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            TRIM(t."DEPIT2") AS job_code,
            TRIM(t."SERIT2") AS frame_no,
            t."IDTIT2" AS doc_date,
            TRIM(t."DCDIT2") AS doc_code,
            t."DNOIT2" AS doc_no,
            TRIM(t."ITNIT2") AS item_code,
            TRIM(p."TN1PM1") AS item_name,
            COALESCE(t."QT1IT2", 0) AS qty,
            COALESCE(t."CT1IT2", 0) AS unit_cost,
            (COALESCE(t."QT1IT2", 0) * COALESCE(t."CT1IT2", 0)) AS total_amount,
            TRIM(t."DESIT2") AS description
        FROM iszdta."BIKIT2" t
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(t."ITNIT2") = TRIM(p."ITNPM1")
        WHERE {where_clause}
        ORDER BY t."IDTIT2" DESC
        LIMIT 500
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    total_qty = 0
    total_amount = 0.0

    for r in rows:
        item = dict(r)
        item["doc_date_formatted"] = format_as400_date(item["doc_date"])
        item["doc_no"] = int(item["doc_no"]) if item["doc_no"] is not None else 0
        item["qty"] = float(item["qty"])
        item["unit_cost"] = float(item["unit_cost"])
        item["total_amount"] = float(item["total_amount"])
        total_qty += item["qty"]
        total_amount += item["total_amount"]
        items.append(item)

    return {
        "total": len(items),
        "total_qty": total_qty,
        "total_amount": round(total_amount, 2),
        "items": items,
    }


# ─────────────────────────────────────────────────────────────────────────────
# 15. ICR250C: รายงานวิเคราะห์อายุสินค้าคงคลัง (Inventory Aging Analysis)
# ─────────────────────────────────────────────────────────────────────────────
@router.get("/icr250")
def list_icr250_inventory_aging(
    company: str = Query("99"),
    warehouse: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """
    Inventory Aging Analysis Report (ICR250C - BIKIM1)
    Using authentic receive date arithmetic against CDTIM1 (YYMMDD)
    """
    wh_sql = text("""SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = 'WH'""")
    wh_map = {r["code"]: r["name"] for r in db.execute(wh_sql).mappings().fetchall() if r["code"]}

    conditions = ["COALESCE(i.\"QT1IM1\", 0) > 0"]
    params: Dict[str, Any] = {}

    if warehouse and warehouse != "ALL":
        conditions.append('TRIM(i."WHSIM1") = :whs')
        params["whs"] = warehouse.strip()

    if search:
        s = f"%{search.strip()}%"
        conditions.append('(TRIM(i."ITNIM1") ILIKE :s OR TRIM(p."TN1PM1") ILIKE :s OR TRIM(i."SERIM1") ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            TRIM(i."ITNIM1") AS item_code,
            TRIM(p."TN1PM1") AS item_name,
            TRIM(i."WHSIM1") AS warehouse,
            TRIM(i."SERIM1") AS frame_no,
            COALESCE(i."QT1IM1", 0) AS on_hand_qty,
            (COALESCE(i."QT1IM1", 0) * COALESCE(i."CT1IM1", 0)) AS total_amount,
            i."CDTIM1" AS receive_date_raw,
            CASE 
                WHEN i."CDTIM1" > 0 AND (CURRENT_DATE - TO_DATE(LPAD(CAST(i."CDTIM1" AS TEXT), 6, '0'), 'YYMMDD')) <= 30 
                    THEN (COALESCE(i."QT1IM1", 0) * COALESCE(i."CT1IM1", 0))
                ELSE 0 
            END AS age_0_30,
            CASE 
                WHEN i."CDTIM1" > 0 
                     AND (CURRENT_DATE - TO_DATE(LPAD(CAST(i."CDTIM1" AS TEXT), 6, '0'), 'YYMMDD')) > 30 
                     AND (CURRENT_DATE - TO_DATE(LPAD(CAST(i."CDTIM1" AS TEXT), 6, '0'), 'YYMMDD')) <= 60 
                    THEN (COALESCE(i."QT1IM1", 0) * COALESCE(i."CT1IM1", 0))
                ELSE 0 
            END AS age_31_60,
            CASE 
                WHEN i."CDTIM1" > 0 
                     AND (CURRENT_DATE - TO_DATE(LPAD(CAST(i."CDTIM1" AS TEXT), 6, '0'), 'YYMMDD')) > 60 
                     AND (CURRENT_DATE - TO_DATE(LPAD(CAST(i."CDTIM1" AS TEXT), 6, '0'), 'YYMMDD')) <= 90 
                    THEN (COALESCE(i."QT1IM1", 0) * COALESCE(i."CT1IM1", 0))
                ELSE 0 
            END AS age_61_90,
            CASE 
                WHEN i."CDTIM1" = 0 OR i."CDTIM1" IS NULL 
                     OR (CURRENT_DATE - TO_DATE(LPAD(CAST(i."CDTIM1" AS TEXT), 6, '0'), 'YYMMDD')) > 90 
                    THEN (COALESCE(i."QT1IM1", 0) * COALESCE(i."CT1IM1", 0))
                ELSE 0 
            END AS age_over_90
        FROM iszdta."BIKIM1" i
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(i."ITNIM1") = TRIM(p."ITNPM1")
        WHERE {where_clause}
        ORDER BY total_amount DESC
        LIMIT 500
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    total_amount = 0.0

    for r in rows:
        item = dict(r)
        item["warehouse_name"] = wh_map.get(item["warehouse"], item["warehouse"])
        item["on_hand_qty"] = float(item["on_hand_qty"])
        item["total_amount"] = float(item["total_amount"])
        item["age_0_30"] = float(item["age_0_30"])
        item["age_31_60"] = float(item["age_31_60"])
        item["age_61_90"] = float(item["age_61_90"])
        item["age_over_90"] = float(item["age_over_90"])
        raw = str(item.get("receive_date_raw") or "").zfill(6)
        item["receive_date"] = f"{raw[0:2]}/{raw[2:4]}/{raw[4:6]}" if len(raw) == 6 and raw != "000000" else "-"
        total_amount += item["total_amount"]
        items.append(item)

    return {
        "total": len(items),
        "total_amount": round(total_amount, 2),
        "items": items,
    }


# ─────────────────────────────────────────────────────────────────────────────
# 16. ICR260C: รายงานสินค้าคงเหลือปลายงวดต่อปี (Year-End Ending Inventory)
# ─────────────────────────────────────────────────────────────────────────────
@router.get("/icr260")
def list_icr260_ending_inventory_per_year(
    company: str = Query("99"),
    fiscal_year: int = Query(26, description="2-digit fiscal year e.g. 26"),
    warehouse: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """
    Year-End Ending Inventory Balance Report (ICR260C - BIKIM1)
    """
    wh_sql = text("""SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = 'WH'""")
    wh_map = {r["code"]: r["name"] for r in db.execute(wh_sql).mappings().fetchall() if r["code"]}

    conditions = ["COALESCE(i.\"QT1IM1\", 0) > 0"]
    params: Dict[str, Any] = {}

    if warehouse and warehouse != "ALL":
        conditions.append('TRIM(i."WHSIM1") = :whs')
        params["whs"] = warehouse.strip()

    if search:
        s = f"%{search.strip()}%"
        conditions.append('(TRIM(i."ITNIM1") ILIKE :s OR TRIM(p."TN1PM1") ILIKE :s OR TRIM(i."WHSIM1") ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            TRIM(i."WHSIM1") AS warehouse,
            COUNT(DISTINCT i."ITNIM1") AS distinct_items,
            SUM(COALESCE(i."QT1IM1", 0)) AS total_qty,
            SUM(COALESCE(i."QT1IM1", 0) * COALESCE(i."CT1IM1", 0)) AS total_amount
        FROM iszdta."BIKIM1" i
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(i."ITNIM1") = TRIM(p."ITNPM1")
        WHERE {where_clause}
        GROUP BY TRIM(i."WHSIM1")
        ORDER BY total_amount DESC
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    grand_total_qty = 0
    grand_total_amount = 0.0

    for r in rows:
        item = dict(r)
        item["warehouse_name"] = wh_map.get(item["warehouse"], item["warehouse"])
        item["distinct_items"] = int(item["distinct_items"])
        item["total_qty"] = float(item["total_qty"])
        item["total_amount"] = float(item["total_amount"])
        grand_total_qty += item["total_qty"]
        grand_total_amount += item["total_amount"]
        items.append(item)

    return {
        "fiscal_year": fiscal_year,
        "total": len(items),
        "grand_total_qty": grand_total_qty,
        "grand_total_amount": round(grand_total_amount, 2),
        "items": items,
    }


# ─────────────────────────────────────────────────────────────────────────────
# 17. ICR270C: รายงานยอดรับและเบิกวัตถุดิบประจำเดือน (Monthly Receipts & Issues)
# ─────────────────────────────────────────────────────────────────────────────
@router.get("/icr270")
def list_icr270_monthly_receipts_issues(
    company: str = Query("99"),
    period: Optional[str] = Query(None, description="MM/YY e.g. 01/26"),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """
    Monthly Material Receipts & Issues Summary (ICR270C - BIKIM2)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {}

    if search:
        s = f"%{search.strip()}%"
        conditions.append('(TRIM(m."ITNIM2") ILIKE :s OR TRIM(m."SERIM2") ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            m."IDTIM2" AS doc_date,
            COUNT(*) AS transaction_count,
            SUM(CASE WHEN TRIM(m."MOVIM2") IN ('00', '02', '10', '11', '12', '13', '14', '19') THEN COALESCE(m."QT1IM2", 0) ELSE 0 END) AS in_qty,
            SUM(CASE WHEN TRIM(m."MOVIM2") IN ('00', '02', '10', '11', '12', '13', '14', '19') THEN (COALESCE(m."QT1IM2", 0) * COALESCE(m."CT1IM2", 0)) ELSE 0 END) AS in_amount,
            SUM(CASE WHEN TRIM(m."MOVIM2") IN ('01', '21', '22', '23', '24', '25', '26', '27', '28', '29') THEN COALESCE(m."QT1IM2", 0) ELSE 0 END) AS out_qty,
            SUM(CASE WHEN TRIM(m."MOVIM2") IN ('01', '21', '22', '23', '24', '25', '26', '27', '28', '29') THEN (COALESCE(m."QT1IM2", 0) * COALESCE(m."CT1IM2", 0)) ELSE 0 END) AS out_amount
        FROM iszdta."BIKIM2" m
        WHERE {where_clause}
        GROUP BY m."IDTIM2"
        ORDER BY m."IDTIM2" DESC
        LIMIT 500
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    total_in_amount = 0.0
    total_out_amount = 0.0

    for r in rows:
        item = dict(r)
        item["doc_date_formatted"] = format_as400_date(item["doc_date"])
        item["in_qty"] = float(item["in_qty"])
        item["in_amount"] = float(item["in_amount"])
        item["out_qty"] = float(item["out_qty"])
        item["out_amount"] = float(item["out_amount"])
        total_in_amount += item["in_amount"]
        total_out_amount += item["out_amount"]
        items.append(item)

    return {
        "total": len(items),
        "total_in_amount": round(total_in_amount, 2),
        "total_out_amount": round(total_out_amount, 2),
        "items": items,
    }


# ─────────────────────────────────────────────────────────────────────────────
# 18. ICQ110C: สอบถามข้อมูลระบบสินค้าคงคลัง (Inquiry Stock Information Hub)
# ─────────────────────────────────────────────────────────────────────────────
def _parse_icq_date_to_yymmdd(date_str: Optional[str]) -> Optional[int]:
    if not date_str:
        return None
    s = date_str.strip()
    if not s:
        return None
    if "/" in s or "-" in s:
        sep = "/" if "/" in s else "-"
        parts = [p.strip() for p in s.split(sep)]
        if len(parts) == 3:
            try:
                if len(parts[0]) == 4:
                    yy = int(parts[0][-2:])
                    mm = int(parts[1])
                    dd = int(parts[2])
                else:
                    dd = int(parts[0])
                    mm = int(parts[1])
                    yy = int(parts[2][-2:])
                if 1 <= mm <= 12 and 1 <= dd <= 31:
                    return yy * 10000 + mm * 100 + dd
            except ValueError:
                return None
    digits = "".join(c for c in s if c.isdigit())
    if len(digits) == 6:
        return int(digits)
    if len(digits) == 8:
        return int(digits[2:])
    return None


@router.get("/icq110")
def inquiry_inventory_stock_hub(
    inquiry_type: str = Query(
        "f1_name",
        description="f1_name, f2_cost, f3_engine, f4_product, f5_warehouse, f6_frame, f7_lot, f8_wh_lot, f9_year_detail, f10_movement, f11_summary, warehouses",
    ),
    company: str = Query("99"),
    branch: str = Query("00"),
    warehouse: Optional[str] = Query(None),
    item_code: Optional[str] = Query(None),
    frame_no: Optional[str] = Query(None),
    name_prefix: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    dept: Optional[str] = Query(None),
    doc_type: Optional[str] = Query(None),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    limit: int = Query(1000, ge=1, le=5000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    Comprehensive Inquiry Hub matching ICQ110 (SFL01 - SFL11 & CTL01 - CTL11)
    """
    cmp_val = (company or "99").strip() or "99"
    brn_val = (branch or "00").strip() or "00"
    whs_val = (warehouse or "").strip()
    if whs_val == "ALL":
        whs_val = ""
    itn_val = (item_code or "").strip().upper()
    frm_val = (frame_no or "").strip().upper()
    sch_val = (name_prefix or "").strip()
    q_val = (search or "").strip()
    dept_val = (dept or "").strip()
    if dept_val.upper() == "ALL":
        dept_val = ""
    doc_type_val = (doc_type or "").strip().upper()
    if doc_type_val == "ALL":
        doc_type_val = ""
    d_from = _parse_icq_date_to_yymmdd(from_date)
    d_to = _parse_icq_date_to_yymmdd(to_date)
    if d_from is not None and d_to is not None and d_from > d_to:
        d_from, d_to = d_to, d_from

    # Load lookup maps from BIKCDE (CM, BN, WH, DC, MV, IC)
    cde_sql = text("""
        SELECT TRIM("CIDCDE") AS cid, TRIM("CNOCDE") AS code, TRIM("ABBCDE") AS abb, TRIM("TNMCDE") AS name
        FROM iszdta."BIKCDE"
        WHERE TRIM("CIDCDE") IN ('CM', 'BN', 'WH', 'DC', 'MV', 'IC')
    """)
    cm_map: Dict[str, str] = {}
    bn_map: Dict[str, str] = {}
    wh_map: Dict[str, str] = {}
    dc_abb_map: Dict[str, str] = {}
    dc_name_map: Dict[str, str] = {}
    mv_map: Dict[str, str] = {}
    ic_map: Dict[str, str] = {}

    for r in db.execute(cde_sql).mappings().fetchall():
        cid = r["cid"]
        code = r["code"]
        if not code:
            continue
        if cid == "CM":
            cm_map[code] = r["name"] or code
        elif cid == "BN":
            bn_map[code] = r["name"] or code
        elif cid == "WH":
            wh_map[code] = r["name"] or code
        elif cid == "DC":
            dc_abb_map[code] = (r["abb"] or "").strip() or code
            dc_name_map[code] = r["name"] or code
        elif cid == "MV":
            mv_map[code] = r["name"] or code
        elif cid == "IC":
            ic_map[code] = r["name"] or code

    cmp_name = cm_map.get(cmp_val, "บ.ระยองอีซูซุเซลส์ จก.")
    brn_name = bn_map.get(f"{cmp_val}{brn_val}") or bn_map.get(brn_val, "สำนักงานใหญ่")
    whs_name = wh_map.get(whs_val, "") if whs_val else ""

    def get_product_header(prd_code: str) -> Dict[str, Any]:
        """Match HD1SFL in ICQ110.src: lookup BIKPM1 by ITNPM1"""
        if not prd_code:
            return {
                "item_code": "",
                "item_class": "",
                "item_name": "",
                "convt_qty": 1,
                "unit_1": "",
                "unit_2": "",
            }
        pm_sql = text("""
            SELECT TRIM("ITCPM1") AS item_class, TRIM("ITNPM1") AS item_code,
                   TRIM("TN1PM1") AS item_name, COALESCE("CVTPM1", 1) AS convt_qty,
                   TRIM("UT1PM1") AS unit_1, TRIM("UT2PM1") AS unit_2
            FROM iszdta."BIKPM1"
            WHERE UPPER(TRIM("ITNPM1")) = :itn
            LIMIT 1
        """)
        pm = db.execute(pm_sql, {"itn": prd_code}).mappings().first()
        if pm:
            return {
                "item_code": pm["item_code"],
                "item_class": pm["item_class"] or "",
                "item_name": pm["item_name"] or "",
                "convt_qty": int(pm["convt_qty"] or 1),
                "unit_1": pm["unit_1"] or "",
                "unit_2": pm["unit_2"] or "",
            }
        return {
            "item_code": prd_code,
            "item_class": "",
            "item_name": "",
            "convt_qty": 1,
            "unit_1": "",
            "unit_2": "",
        }

    def get_frame_header(ser_code: str) -> Dict[str, Any]:
        """Match HD3SFL in ICQ110.src: lookup BIKSTY by SERSTY"""
        if not ser_code:
            return {"frame_no": "", "engine_no": "", "customer_name": ""}
        sty_sql = text("""
            SELECT TRIM("SERSTY") AS frame_no, TRIM("SNOSTY") AS engine_no, TRIM("TCUSTY") AS customer_name
            FROM iszdta."BIKSTY"
            WHERE UPPER(TRIM("SERSTY")) = :ser OR UPPER(TRIM("SERSTY")) ILIKE :ser_like
            ORDER BY CASE WHEN UPPER(TRIM("SERSTY")) = :ser THEN 0 ELSE 1 END, "SERSTY" ASC
            LIMIT 1
        """)
        st = db.execute(sty_sql, {"ser": ser_code, "ser_like": f"{ser_code}%"}).mappings().first()
        if st:
            return {
                "frame_no": st["frame_no"] or ser_code,
                "engine_no": st["engine_no"] or "",
                "customer_name": st["customer_name"] or "",
            }
        return {"frame_no": ser_code, "engine_no": "", "customer_name": ""}

    base_header = {
        "company_code": cmp_val,
        "company_name": cmp_name,
        "branch_code": brn_val,
        "branch_name": brn_name,
        "warehouse": whs_val,
        "warehouse_name": whs_name,
    }

    # ─────────────────────────────────────────────────────────────────────────
    # Mode 1: f1_name (RTN001 / CTL01 / SFL01 - F1 Search Name)
    # Columns: Product Thai Name (TN1PM1), Convt Qty (CVTPM1), Unit #1 (UT1PM1), Unit #2 (UT2PM1), Product Code (ITNPM1)
    # ─────────────────────────────────────────────────────────────────────────
    if inquiry_type == "f1_name":
        conditions = ["1=1"]
        params: Dict[str, Any] = {"limit": limit, "offset": offset}
        if sch_val:
            conditions.append('(TRIM(p."TN1PM1") ILIKE :sch OR TRIM(p."TN1PM1") >= :sch_exact)')
            params["sch"] = f"%{sch_val}%"
            params["sch_exact"] = sch_val
        if itn_val:
            conditions.append('UPPER(TRIM(p."ITNPM1")) ILIKE :itn')
            params["itn"] = f"%{itn_val}%"
        if q_val:
            conditions.append('(TRIM(p."TN1PM1") ILIKE :q OR TRIM(p."ITNPM1") ILIKE :q OR TRIM(p."EN1PM1") ILIKE :q)')
            params["q"] = f"%{q_val}%"
        where_clause = " AND ".join(conditions)

        sql = text(f"""
            SELECT 
                TRIM(p."TN1PM1") AS thai_name,
                COALESCE(p."CVTPM1", 1) AS convt_qty,
                TRIM(p."UT1PM1") AS unit_1,
                TRIM(p."UT2PM1") AS unit_2,
                TRIM(p."ITCPM1") AS item_class,
                TRIM(p."ITNPM1") AS item_code
            FROM iszdta."BIKPM1" p
            WHERE {where_clause}
            ORDER BY p."TN1PM1" ASC, p."ITNPM1" ASC
            LIMIT :limit OFFSET :offset
        """)
        rows = db.execute(sql, params).mappings().fetchall()
        items = []
        for r in rows:
            it = dict(r)
            it["row_type"] = "detail"
            it["convt_qty"] = int(it["convt_qty"] or 1)
            it["unit_thai"] = it["unit_1"]
            items.append(it)
        return {
            "type": "f1_name",
            "header": base_header,
            "total": len(items),
            "items": items,
        }

    # ─────────────────────────────────────────────────────────────────────────
    # Mode 2: f2_cost (RTN002 / CTL02 / SFL02 - F2 Production Fixed Infor.)
    # Columns: Product Code (ITNPM1), Thai Name (TN1PM1), Unit Cost #1 (UC1PM1), Unit Cost #2 (UC2PM1), Unit Price #1 (UP1PM1), Unit Price #2 (UP2PM1)
    # ─────────────────────────────────────────────────────────────────────────
    elif inquiry_type == "f2_cost":
        conditions = ["1=1"]
        params = {"limit": limit, "offset": offset}
        if itn_val:
            conditions.append('(UPPER(TRIM(p."ITNPM1")) ILIKE :itn OR UPPER(TRIM(p."ITNPM1")) >= :itn_exact)')
            params["itn"] = f"%{itn_val}%"
            params["itn_exact"] = itn_val
        if sch_val:
            conditions.append('TRIM(p."TN1PM1") ILIKE :sch')
            params["sch"] = f"%{sch_val}%"
        if q_val:
            conditions.append('(TRIM(p."ITNPM1") ILIKE :q OR TRIM(p."TN1PM1") ILIKE :q)')
            params["q"] = f"%{q_val}%"
        where_clause = " AND ".join(conditions)

        sql = text(f"""
            SELECT 
                TRIM(p."ITCPM1") AS item_class,
                TRIM(p."ITNPM1") AS item_code,
                TRIM(p."TN1PM1") AS thai_name,
                COALESCE(p."CVTPM1", 1) AS convt_qty,
                TRIM(p."UT1PM1") AS unit_1,
                TRIM(p."UT2PM1") AS unit_2,
                COALESCE(p."UC1PM1", 0) AS unit_cost_1,
                COALESCE(p."UC2PM1", 0) AS unit_cost_2,
                COALESCE(p."UP1PM1", 0) AS unit_price_1,
                COALESCE(p."UP2PM1", 0) AS unit_price_2
            FROM iszdta."BIKPM1" p
            WHERE {where_clause}
            ORDER BY p."ITNPM1" ASC
            LIMIT :limit OFFSET :offset
        """)
        rows = db.execute(sql, params).mappings().fetchall()
        items = []
        for r in rows:
            it = dict(r)
            it["row_type"] = "detail"
            it["convt_qty"] = int(it["convt_qty"] or 1)
            it["unit_thai"] = it["unit_1"]
            it["unit_cost_1"] = float(it["unit_cost_1"])
            it["unit_cost_2"] = float(it["unit_cost_2"])
            it["unit_price_1"] = float(it["unit_price_1"])
            it["unit_price_2"] = float(it["unit_price_2"])
            items.append(it)
        return {
            "type": "f2_cost",
            "header": base_header,
            "total": len(items),
            "items": items,
        }

    # ─────────────────────────────────────────────────────────────────────────
    # Mode 3: f3_engine (RTN003 / CTL03 / SFL03 - F3 Engine Fixed Infor.)
    # Source: BIKSTY (KSTY51) ordered by SERSTY ASC
    # Columns: Frame Code (SERSTY), Engine No. (SNOSTY), Customer Thai Name (TCUSTY)
    # ─────────────────────────────────────────────────────────────────────────
    elif inquiry_type == "f3_engine":
        conditions = ['TRIM(s."SERSTY") != \'\'']
        params = {"limit": limit, "offset": offset}
        if frm_val:
            conditions.append('(UPPER(TRIM(s."SERSTY")) ILIKE :frm OR UPPER(TRIM(s."SNOSTY")) ILIKE :frm)')
            params["frm"] = f"%{frm_val}%"
        if q_val:
            conditions.append('(TRIM(s."SERSTY") ILIKE :q OR TRIM(s."SNOSTY") ILIKE :q OR TRIM(s."TCUSTY") ILIKE :q OR TRIM(s."TATSTY") ILIKE :q)')
            params["q"] = f"%{q_val}%"
        where_clause = " AND ".join(conditions)

        sql = text(f"""
            SELECT 
                TRIM(s."SERSTY") AS frame_no,
                TRIM(s."SNOSTY") AS engine_no,
                TRIM(s."CNOSTY") AS customer_code,
                TRIM(s."TCUSTY") AS customer_name,
                TRIM(s."TATSTY") AS model_desc,
                TRIM(s."STSSTY") AS status
            FROM iszdta."BIKSTY" s
            WHERE {where_clause}
            ORDER BY s."SERSTY" ASC
            LIMIT :limit OFFSET :offset
        """)
        rows = db.execute(sql, params).mappings().fetchall()
        items = []
        for r in rows:
            it = dict(r)
            it["row_type"] = "detail"
            items.append(it)
        return {
            "type": "f3_engine",
            "header": base_header,
            "total": len(items),
            "items": items,
        }

    # ─────────────────────────────────────────────────────────────────────────
    # Mode 4: f4_product (RTN004 / CTL04 / SFL04 - F4 Stock By Product)
    # Header: Prod.Code, Product Name, Convt, Unit #1, Unit #2
    # Columns: Cm Cd, Cl, Item No., Color, Chassis No., Engine, Whs Cde, Stock Qty1, Stock Qty2, Receive Date
    # Summary Row: ** Total (TQTY@)
    # ─────────────────────────────────────────────────────────────────────────
    elif inquiry_type == "f4_product":
        prd_hdr = get_product_header(itn_val)
        header = {**base_header, **prd_hdr}

        conditions = [
            'TRIM(i."CMPIM1") = :cmp',
            'COALESCE(TRIM(i."STSIM1"), \'\') NOT IN (\'I\', \'C\')',
            '(COALESCE(i."QT1IM1", 0) * COALESCE(p."CVTPM1", 1) + COALESCE(i."QT2IM1", 0) != 0 OR COALESCE(i."CT1IM1", 0) + COALESCE(i."CT2IM1", 0) != 0)',
        ]
        params = {"cmp": cmp_val, "limit": limit, "offset": offset}
        if itn_val:
            conditions.append('UPPER(TRIM(i."ITNIM1")) ILIKE :itn')
            params["itn"] = f"%{itn_val}%"
        if whs_val:
            conditions.append('TRIM(i."WHSIM1") = :whs')
            params["whs"] = whs_val
        if frm_val:
            conditions.append('UPPER(TRIM(i."SERIM1")) ILIKE :frm')
            params["frm"] = f"%{frm_val}%"
        if d_from is not None:
            conditions.append('i."CDTIM1" >= :d_from')
            params["d_from"] = d_from
        if d_to is not None:
            conditions.append('i."CDTIM1" <= :d_to AND i."CDTIM1" > 0')
            params["d_to"] = d_to
        if q_val:
            conditions.append(
                '(TRIM(i."SERIM1") ILIKE :q OR TRIM(i."WHSIM1") ILIKE :q OR TRIM(i."COLIM1") ILIKE :q '
                'OR TRIM(i."ITNIM1") ILIKE :q OR TRIM(p."TN1PM1") ILIKE :q '
                'OR COALESCE(rec.receipt_no, \'\') ILIKE :q '
                'OR LPAD(COALESCE(rec.receipt_no, \'\'), 6, \'0\') ILIKE :q '
                'OR COALESCE(rec.tax_invoice_no, \'\') ILIKE :q)'
            )
            params["q"] = f"%{q_val}%"
        where_clause = " AND ".join(conditions)

        sql = text(f"""
            SELECT 
                TRIM(i."CMPIM1") AS company_code,
                COALESCE(NULLIF(TRIM(i."ITCIM1"), ''), TRIM(p."ITCPM1")) AS item_class,
                TRIM(i."ITNIM1") AS item_code,
                TRIM(p."TN1PM1") AS item_name,
                TRIM(i."COLIM1") AS color_code,
                TRIM(i."SERIM1") AS chassis_no,
                COALESCE(NULLIF(sty.engine_no, ''), om3.engine_no, '') AS engine_no,
                TRIM(i."WHSIM1") AS warehouse,
                COALESCE(i."QT1IM1", 0) AS qty1,
                COALESCE(i."QT2IM1", 0) AS qty2,
                (COALESCE(i."CT1IM1", 0) + COALESCE(i."CT2IM1", 0)) AS cost_amount,
                i."CDTIM1" AS receive_date_raw,
                COALESCE(rec.receipt_no, '') AS receipt_no_raw,
                COALESCE(rec.tax_invoice_no, '') AS tax_invoice_no,
                om5."YAROM5" AS ord_year,
                om5."ORDOM5" AS ord_no
            FROM iszdta."BIKIM1" i
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(i."ITNIM1") = TRIM(p."ITNPM1")
            LEFT JOIN LATERAL (
                SELECT TRIM("SNOSTY") AS engine_no
                FROM iszdta."BIKSTY"
                WHERE TRIM("SERSTY") = TRIM(i."SERIM1") AND TRIM("SERSTY") != '' AND TRIM("SNOSTY") != ''
                LIMIT 1
            ) sty ON true
            LEFT JOIN LATERAL (
                SELECT TRIM("STYOM3") AS engine_no
                FROM iszdta."BIKOM3"
                WHERE TRIM("CMPOM3") = TRIM(i."CMPIM1") AND TRIM("SEROM3") = TRIM(i."SERIM1") AND TRIM("SEROM3") != '' AND TRIM("STYOM3") != ''
                ORDER BY "YAROM3" DESC, "ORDOM3" DESC
                LIMIT 1
            ) om3 ON true
            LEFT JOIN LATERAL (
                SELECT "YAROM5", "ORDOM5"
                FROM iszdta."BIKOM5"
                WHERE TRIM("SEROM5") = TRIM(i."SERIM1") AND TRIM("SEROM5") != ''
                ORDER BY "YAROM5" DESC, "ORDOM5" DESC
                LIMIT 1
            ) om5 ON true
            LEFT JOIN LATERAL (
                SELECT receipt_no, tax_invoice_no
                FROM (
                    SELECT CAST(pt1."DNOPT1" AS TEXT) AS receipt_no,
                           TRIM(COALESCE(pt1."RNOPT1", '')) AS tax_invoice_no,
                           1 AS prio,
                           CASE WHEN pt1."DODPT1" = i."CDTIM1" OR pt1."RDVPT1" = i."CDTIM1" THEN 0 ELSE 1 END AS dt_match,
                           COALESCE(pt1."DODPT1", 0) AS doc_date,
                           COALESCE(pt1."DNOPT1", 0) AS doc_no
                    FROM iszdta."BIKPT1" pt1
                    WHERE TRIM(pt1."CMPPT1") = TRIM(i."CMPIM1")
                      AND COALESCE(TRIM(pt1."STSPT1"), 'A') != 'I'
                      AND (
                          (TRIM(i."SERIM1") != '' AND TRIM(pt1."SERPT1") = TRIM(i."SERIM1"))
                          OR (TRIM(i."SERIM1") = '' AND TRIM(pt1."PRDPT1") = TRIM(i."ITNIM1") AND TRIM(COALESCE(pt1."COLPT1", '')) = TRIM(COALESCE(i."COLIM1", '')))
                      )
                    UNION ALL
                    SELECT CAST(om4."DNOOM4" AS TEXT) AS receipt_no,
                           TRIM(COALESCE(om4."RNOOM4", '')) AS tax_invoice_no,
                           2 AS prio,
                           CASE WHEN om4."DODOM4" = i."CDTIM1" OR om4."RDVOM4" = i."CDTIM1" THEN 0 ELSE 1 END AS dt_match,
                           COALESCE(om4."DODOM4", 0) AS doc_date,
                           COALESCE(om4."DNOOM4", 0) AS doc_no
                    FROM iszdta."BIKOM4" om4
                    WHERE TRIM(om4."CMPOM4") = TRIM(i."CMPIM1")
                      AND COALESCE(TRIM(om4."STSOM4"), 'A') != 'I'
                      AND (
                          (TRIM(i."SERIM1") != '' AND TRIM(om4."SEROM4") = TRIM(i."SERIM1"))
                          OR (TRIM(i."SERIM1") = '' AND TRIM(om4."PRDOM4") = TRIM(i."ITNIM1") AND TRIM(COALESCE(om4."COLOM4", '')) = TRIM(COALESCE(i."COLIM1", '')))
                      )
                    UNION ALL
                    SELECT CAST(mp3."DNOMP3" AS TEXT) AS receipt_no,
                           TRIM(COALESCE(mp3."RNOMP3", '')) AS tax_invoice_no,
                           3 AS prio,
                           CASE WHEN mp3."DODMP3" = i."CDTIM1" OR mp3."RDVMP3" = i."CDTIM1" THEN 0 ELSE 1 END AS dt_match,
                           COALESCE(mp3."DODMP3", 0) AS doc_date,
                           COALESCE(mp3."DNOMP3", 0) AS doc_no
                    FROM iszdta."BIKMP3" mp3
                    WHERE TRIM(mp3."CMPMP3") = TRIM(i."CMPIM1")
                      AND COALESCE(TRIM(mp3."STSMP3"), 'A') != 'I'
                      AND (
                          (TRIM(i."SERIM1") != '' AND TRIM(mp3."SERMP3") = TRIM(i."SERIM1"))
                          OR (TRIM(i."SERIM1") = '' AND TRIM(mp3."PRDMP3") = TRIM(i."ITNIM1") AND TRIM(COALESCE(mp3."COLMP3", '')) = TRIM(COALESCE(i."COLIM1", '')))
                      )
                    UNION ALL
                    SELECT CAST(it1."DNOIT1" AS TEXT) AS receipt_no,
                           TRIM(COALESCE(it1."RDNIT1", '')) AS tax_invoice_no,
                           4 AS prio,
                           CASE WHEN it1."IDTIT1" = i."CDTIM1" THEN 0 ELSE 1 END AS dt_match,
                           COALESCE(it1."IDTIT1", 0) AS doc_date,
                           COALESCE(it1."DNOIT1", 0) AS doc_no
                    FROM iszdta."BIKIT1" it1
                    WHERE TRIM(it1."CMPIT1") = TRIM(i."CMPIM1")
                      AND COALESCE(TRIM(it1."STSIT1"), 'A') != 'I'
                      AND TRIM(COALESCE(it1."MOVIT1", '')) IN ('11', '12', '13', '15')
                      AND (
                          (TRIM(i."SERIM1") != '' AND TRIM(it1."SERIT1") = TRIM(i."SERIM1"))
                          OR (TRIM(i."SERIM1") = '' AND TRIM(it1."ITNIT1") = TRIM(i."ITNIM1") AND TRIM(COALESCE(it1."COLIT1", '')) = TRIM(COALESCE(i."COLIM1", '')))
                      )
                ) u
                WHERE u.receipt_no IS NOT NULL AND u.receipt_no != '' AND u.receipt_no != '0'
                ORDER BY u.dt_match ASC, u.prio ASC, u.doc_date DESC, u.doc_no DESC
                LIMIT 1
            ) rec ON true
            WHERE {where_clause}
            ORDER BY i."CMPIM1" ASC, i."ITNIM1" ASC, i."COLIM1" ASC, i."SERIM1" ASC, i."WHSIM1" ASC
            LIMIT :limit OFFSET :offset
        """)
        rows = db.execute(sql, params).mappings().fetchall()
        items = []
        grp_itn: Optional[str] = None
        grp_qty1 = 0.0
        grp_qty2 = 0.0
        grp_cost = 0.0
        total_qty1 = 0.0
        total_qty2 = 0.0
        total_cost = 0.0

        def flush_f4_group(gq1: float, gq2: float, gcst: float):
            items.append({
                "row_type": "subtotal",
                "company_code": "",
                "display_company": "",
                "item_class": "",
                "item_code": "",
                "display_item_code": "",
                "item_name": "",
                "color_code": "",
                "chassis_no": "** Total By Item No.",
                "engine_no": "",
                "warehouse": "",
                "warehouse_name": "",
                "qty1": gq1,
                "qty2": gq2,
                "cost_amount": round(gcst, 2),
                "unit_cost": round(gcst, 2),
                "total_cost": round(gcst, 2),
                "receipt_no": "",
                "receive_date": "",
                "tax_invoice_no": "",
                "is_reserved": False,
                "order_no": "",
            })

        for idx, r in enumerate(rows):
            it = dict(r)
            cur_itn = it["item_code"]
            if grp_itn is not None and cur_itn != grp_itn:
                flush_f4_group(grp_qty1, grp_qty2, grp_cost)
                grp_qty1 = 0.0
                grp_qty2 = 0.0
                grp_cost = 0.0
            grp_itn = cur_itn

            it["row_type"] = "detail"
            it["warehouse_name"] = wh_map.get(it["warehouse"], it["warehouse"])
            it["color_name"] = ic_map.get(it["color_code"], "")
            it["qty1"] = float(it["qty1"] or 0)
            it["qty2"] = float(it["qty2"] or 0)
            it["cost_amount"] = float(it["cost_amount"] or 0)
            it["unit_cost"] = it["cost_amount"]
            it["total_cost"] = it["cost_amount"]
            raw_rno = str(it.get("receipt_no_raw") or "").strip()
            if raw_rno and raw_rno != "0":
                it["receipt_no"] = raw_rno.zfill(6) if raw_rno.isdigit() else raw_rno
            else:
                it["receipt_no"] = "-"
            it["tax_invoice_no"] = str(it.get("tax_invoice_no") or "").strip() or "-"
            it["receive_date"] = format_as400_date(it.get("receive_date_raw")) or "-"
            has_ord = bool(it.get("ord_no") and int(it["ord_no"]) > 0)
            it["is_reserved"] = has_ord
            it["order_no"] = f"{int(it['ord_year'] or 0):02d}-{int(it['ord_no']):06d}" if has_ord else ""
            it["display_company"] = it["company_code"]
            it["display_item_code"] = it["item_code"]

            grp_qty1 += it["qty1"]
            grp_qty2 += it["qty2"]
            grp_cost += it["cost_amount"]
            total_qty1 += it["qty1"]
            total_qty2 += it["qty2"]
            total_cost += it["cost_amount"]
            items.append(it)

        if grp_itn is not None:
            flush_f4_group(grp_qty1, grp_qty2, grp_cost)

        return {
            "type": "f4_product",
            "header": header,
            "total": len([x for x in items if x["row_type"] == "detail"]),
            "summary": {"total_qty1": total_qty1, "total_qty2": total_qty2, "total_cost": round(total_cost, 2)},
            "items": items,
        }

    # ─────────────────────────────────────────────────────────────────────────
    # Mode 5: f5_warehouse (RTN005 / CTL05 / SFL05 - F5 Stock By Warehouse)
    # Header: Company Code + Name, Warehouse + Name
    # Columns: Product Code, Col, Chassis No., Engine, Qty1, Qty2, Cost Amount, Order#
    # Group Subtotal Row: ** Total By Item No. (green)
    # ─────────────────────────────────────────────────────────────────────────
    elif inquiry_type == "f5_warehouse":
        header = {**base_header}
        conditions = [
            'TRIM(i."CMPIM1") = :cmp',
            'COALESCE(TRIM(i."STSIM1"), \'\') NOT IN (\'I\', \'C\')',
            '(COALESCE(i."QT1IM1", 0) * COALESCE(p."CVTPM1", 1) + COALESCE(i."QT2IM1", 0) != 0 OR COALESCE(i."CT1IM1", 0) + COALESCE(i."CT2IM1", 0) != 0)',
        ]
        params = {"cmp": cmp_val, "limit": limit, "offset": offset}
        if whs_val:
            conditions.append('TRIM(i."WHSIM1") = :whs')
            params["whs"] = whs_val
        if itn_val:
            conditions.append('UPPER(TRIM(i."ITNIM1")) ILIKE :itn')
            params["itn"] = f"%{itn_val}%"
        if frm_val:
            conditions.append('UPPER(TRIM(i."SERIM1")) ILIKE :frm')
            params["frm"] = f"%{frm_val}%"
        if d_from is not None:
            conditions.append('i."CDTIM1" >= :d_from')
            params["d_from"] = d_from
        if d_to is not None:
            conditions.append('i."CDTIM1" <= :d_to AND i."CDTIM1" > 0')
            params["d_to"] = d_to
        if q_val:
            conditions.append('(TRIM(i."ITNIM1") ILIKE :q OR TRIM(p."TN1PM1") ILIKE :q OR TRIM(i."SERIM1") ILIKE :q OR TRIM(i."COLIM1") ILIKE :q)')
            params["q"] = f"%{q_val}%"
        where_clause = " AND ".join(conditions)

        sql = text(f"""
            SELECT 
                TRIM(i."CMPIM1") AS company_code,
                TRIM(i."WHSIM1") AS warehouse,
                TRIM(i."ITNIM1") AS item_code,
                TRIM(p."TN1PM1") AS item_name,
                TRIM(i."COLIM1") AS color_code,
                TRIM(i."SERIM1") AS chassis_no,
                COALESCE(NULLIF(sty.engine_no, ''), om3.engine_no, '') AS engine_no,
                COALESCE(i."QT1IM1", 0) AS qty1,
                COALESCE(i."QT2IM1", 0) AS qty2,
                (COALESCE(i."CT1IM1", 0) + COALESCE(i."CT2IM1", 0)) AS cost_amount,
                i."CDTIM1" AS receive_date_raw,
                om5."YAROM5" AS ord_year,
                om5."ORDOM5" AS ord_no
            FROM iszdta."BIKIM1" i
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(i."ITNIM1") = TRIM(p."ITNPM1")
            LEFT JOIN LATERAL (
                SELECT TRIM("SNOSTY") AS engine_no
                FROM iszdta."BIKSTY"
                WHERE TRIM("SERSTY") = TRIM(i."SERIM1") AND TRIM("SERSTY") != '' AND TRIM("SNOSTY") != ''
                LIMIT 1
            ) sty ON true
            LEFT JOIN LATERAL (
                SELECT TRIM("STYOM3") AS engine_no
                FROM iszdta."BIKOM3"
                WHERE TRIM("CMPOM3") = TRIM(i."CMPIM1") AND TRIM("SEROM3") = TRIM(i."SERIM1") AND TRIM("SEROM3") != '' AND TRIM("STYOM3") != ''
                ORDER BY "YAROM3" DESC, "ORDOM3" DESC
                LIMIT 1
            ) om3 ON true
            LEFT JOIN LATERAL (
                SELECT "YAROM5", "ORDOM5"
                FROM iszdta."BIKOM5"
                WHERE TRIM("SEROM5") = TRIM(i."SERIM1") AND TRIM("SEROM5") != ''
                ORDER BY "YAROM5" DESC, "ORDOM5" DESC
                LIMIT 1
            ) om5 ON true
            WHERE {where_clause}
            ORDER BY i."WHSIM1" ASC, i."ITNIM1" ASC, i."COLIM1" ASC, i."SERIM1" ASC
            LIMIT :limit OFFSET :offset
        """)
        rows = db.execute(sql, params).mappings().fetchall()
        items = []
        grp_itn: Optional[str] = None
        grp_qty1 = 0.0
        grp_qty2 = 0.0
        grp_cost = 0.0
        grand_qty1 = 0.0
        grand_qty2 = 0.0
        grand_cost = 0.0

        def flush_f5_group(itn_code: str, gq1: float, gq2: float, gcst: float):
            items.append({
                "row_type": "subtotal",
                "warehouse": whs_val,
                "warehouse_name": whs_name,
                "item_code": "",
                "item_name": "",
                "color_code": "",
                "chassis_no": "** Total By Item No.",
                "engine_no": "",
                "qty1": gq1,
                "qty2": gq2,
                "cost_amount": round(gcst, 2),
                "unit_cost": round(gcst, 2),
                "total_cost": round(gcst, 2),
                "receive_date": "",
                "is_reserved": False,
                "order_no": "",
            })

        for r in rows:
            it = dict(r)
            cur_itn = it["item_code"]
            if grp_itn is not None and cur_itn != grp_itn:
                flush_f5_group(grp_itn, grp_qty1, grp_qty2, grp_cost)
                grp_qty1 = 0.0
                grp_qty2 = 0.0
                grp_cost = 0.0
            grp_itn = cur_itn

            it["row_type"] = "detail"
            it["warehouse_name"] = wh_map.get(it["warehouse"], it["warehouse"])
            it["qty1"] = float(it["qty1"] or 0)
            it["qty2"] = float(it["qty2"] or 0)
            it["cost_amount"] = float(it["cost_amount"] or 0)
            it["unit_cost"] = it["cost_amount"]
            it["total_cost"] = it["cost_amount"]
            it["receive_date"] = format_as400_date(it.get("receive_date_raw")) or "-"
            has_ord = bool(it.get("ord_no") and int(it["ord_no"]) > 0)
            it["is_reserved"] = has_ord
            it["order_no"] = f"{int(it['ord_year'] or 0):02d}-{int(it['ord_no']):06d}" if has_ord else ""

            grp_qty1 += it["qty1"]
            grp_qty2 += it["qty2"]
            grp_cost += it["cost_amount"]
            grand_qty1 += it["qty1"]
            grand_qty2 += it["qty2"]
            grand_cost += it["cost_amount"]
            items.append(it)

        if grp_itn is not None:
            flush_f5_group(grp_itn, grp_qty1, grp_qty2, grp_cost)

        return {
            "type": "f5_warehouse",
            "header": header,
            "total": len([x for x in items if x["row_type"] == "detail"]),
            "summary": {"total_qty1": grand_qty1, "total_qty2": grand_qty2, "total_cost": round(grand_cost, 2)},
            "items": items,
        }

    # ─────────────────────────────────────────────────────────────────────────
    # Mode 6: f6_frame (RTN006 / CTL06 / SFL06 - F6 Stock By Frame No.)
    # Header: Company Code + Name, Frame/Serial + Engine No. (SNOSTY)
    # Columns: Product Code (Cl / Item No. / Color), Product Name, Whs Cde, Qty1, Qty2, Cost Amount
    # Subtotals: Total By Item No., ** Total By Frame
    # ─────────────────────────────────────────────────────────────────────────
    elif inquiry_type == "f6_frame":
        frm_hdr = get_frame_header(frm_val)
        header = {**base_header, **frm_hdr}

        conditions = [
            'TRIM(i."CMPIM1") = :cmp',
            'TRIM(i."SERIM1") != \'\'',
            'COALESCE(TRIM(i."STSIM1"), \'\') NOT IN (\'I\', \'C\')',
            '(COALESCE(i."QT1IM1", 0) * COALESCE(p."CVTPM1", 1) + COALESCE(i."QT2IM1", 0) != 0 OR COALESCE(i."CT1IM1", 0) + COALESCE(i."CT2IM1", 0) != 0)',
        ]
        params = {"cmp": cmp_val, "limit": limit, "offset": offset}
        if frm_val:
            conditions.append('UPPER(TRIM(i."SERIM1")) ILIKE :frm')
            params["frm"] = f"%{frm_val}%"
        if whs_val:
            conditions.append('TRIM(i."WHSIM1") = :whs')
            params["whs"] = whs_val
        if itn_val:
            conditions.append('UPPER(TRIM(i."ITNIM1")) ILIKE :itn')
            params["itn"] = f"%{itn_val}%"
        if d_from is not None:
            conditions.append('i."CDTIM1" >= :d_from')
            params["d_from"] = d_from
        if d_to is not None:
            conditions.append('i."CDTIM1" <= :d_to AND i."CDTIM1" > 0')
            params["d_to"] = d_to
        if q_val:
            conditions.append('(TRIM(i."SERIM1") ILIKE :q OR TRIM(i."ITNIM1") ILIKE :q OR TRIM(p."TN1PM1") ILIKE :q)')
            params["q"] = f"%{q_val}%"
        where_clause = " AND ".join(conditions)

        sql = text(f"""
            SELECT 
                TRIM(i."SERIM1") AS frame_no,
                COALESCE(NULLIF(TRIM(i."ITCIM1"), ''), TRIM(p."ITCPM1")) AS item_class,
                TRIM(i."ITNIM1") AS item_code,
                TRIM(i."COLIM1") AS color_code,
                TRIM(p."TN1PM1") AS item_name,
                TRIM(i."WHSIM1") AS warehouse,
                COALESCE(i."QT1IM1", 0) AS qty1,
                COALESCE(i."QT2IM1", 0) AS qty2,
                (COALESCE(i."CT1IM1", 0) + COALESCE(i."CT2IM1", 0)) AS cost_amount
            FROM iszdta."BIKIM1" i
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(i."ITNIM1") = TRIM(p."ITNPM1")
            WHERE {where_clause}
            ORDER BY i."SERIM1" ASC, i."ITNIM1" ASC, i."WHSIM1" ASC
            LIMIT :limit OFFSET :offset
        """)
        rows = db.execute(sql, params).mappings().fetchall()
        items = []
        grp_itn = None
        grp_q1 = 0.0
        grp_q2 = 0.0
        grp_cst = 0.0
        tot_q1 = 0.0
        tot_q2 = 0.0
        tot_cst = 0.0

        def flush_f6_item(gq1: float, gq2: float, gcst: float):
            items.append({
                "row_type": "subtotal",
                "frame_no": "",
                "item_class": "",
                "item_code": "",
                "color_code": "",
                "item_name": "Total By Item No.",
                "warehouse": "",
                "warehouse_name": "",
                "qty1": gq1,
                "qty2": gq2,
                "cost_amount": round(gcst, 2),
                "unit_cost": round(gcst, 2),
                "total_cost": round(gcst, 2),
            })

        for r in rows:
            it = dict(r)
            cur_itn = it["item_code"]
            if grp_itn is not None and cur_itn != grp_itn:
                flush_f6_item(grp_q1, grp_q2, grp_cst)
                grp_q1 = 0.0
                grp_q2 = 0.0
                grp_cst = 0.0
            grp_itn = cur_itn

            it["row_type"] = "detail"
            it["warehouse_name"] = wh_map.get(it["warehouse"], it["warehouse"])
            it["qty1"] = float(it["qty1"] or 0)
            it["qty2"] = float(it["qty2"] or 0)
            it["cost_amount"] = float(it["cost_amount"] or 0)
            it["unit_cost"] = it["cost_amount"]
            it["total_cost"] = it["cost_amount"]

            grp_q1 += it["qty1"]
            grp_q2 += it["qty2"]
            grp_cst += it["cost_amount"]
            tot_q1 += it["qty1"]
            tot_q2 += it["qty2"]
            tot_cst += it["cost_amount"]
            items.append(it)

        if grp_itn is not None:
            flush_f6_item(grp_q1, grp_q2, grp_cst)
            items.append({
                "row_type": "total",
                "frame_no": "",
                "item_class": "",
                "item_code": "",
                "color_code": "",
                "item_name": "** Total By Frame",
                "warehouse": "",
                "warehouse_name": "",
                "qty1": tot_q1,
                "qty2": tot_q2,
                "cost_amount": round(tot_cst, 2),
                "unit_cost": round(tot_cst, 2),
                "total_cost": round(tot_cst, 2),
            })

        return {
            "type": "f6_frame",
            "header": header,
            "total": len([x for x in items if x["row_type"] == "detail"]),
            "summary": {"total_qty1": tot_q1, "total_qty2": tot_q2, "total_cost": round(tot_cst, 2)},
            "items": items,
        }

    # ─────────────────────────────────────────────────────────────────────────
    # Mode 7: f7_lot (RTN007 / CTL07 / SFL07 - F7 Stock By Product/Lot)
    # Source: BIKIM3 (KIM352)
    # Columns: Cm Cd, Prod.Code (Cl / Item No. / Color), Frame No., Whs Cde, Lot No., Qty1, Qty2, Cost Amount
    # ─────────────────────────────────────────────────────────────────────────
    elif inquiry_type == "f7_lot":
        prd_hdr = get_product_header(itn_val)
        header = {**base_header, **prd_hdr}

        conditions = ['TRIM(i."CMPIM3") = :cmp', 'COALESCE(TRIM(i."STSIM3"), \'\') NOT IN (\'I\', \'C\')']
        params = {"cmp": cmp_val, "limit": limit, "offset": offset}
        if itn_val:
            conditions.append('UPPER(TRIM(i."ITNIM3")) ILIKE :itn')
            params["itn"] = f"%{itn_val}%"
        if whs_val:
            conditions.append('TRIM(i."WHSIM3") = :whs')
            params["whs"] = whs_val
        if frm_val:
            conditions.append('UPPER(TRIM(i."SERIM3")) ILIKE :frm')
            params["frm"] = f"%{frm_val}%"
        if d_from is not None:
            conditions.append('i."CDTIM3" >= :d_from')
            params["d_from"] = d_from
        if d_to is not None:
            conditions.append('i."CDTIM3" <= :d_to AND i."CDTIM3" > 0')
            params["d_to"] = d_to
        if q_val:
            conditions.append('(TRIM(i."ITNIM3") ILIKE :q OR TRIM(i."SERIM3") ILIKE :q OR TRIM(i."WHSIM3") ILIKE :q)')
            params["q"] = f"%{q_val}%"
        where_clause = " AND ".join(conditions)

        sql = text(f"""
            SELECT 
                TRIM(i."CMPIM3") AS company_code,
                TRIM(p."ITCPM1") AS item_class,
                TRIM(i."ITNIM3") AS item_code,
                TRIM(p."TN1PM1") AS item_name,
                TRIM(i."COLIM3") AS color_code,
                TRIM(i."SERIM3") AS chassis_no,
                TRIM(i."WHSIM3") AS warehouse,
                COALESCE(i."LOTIM3", 0) AS lot_no,
                COALESCE(i."QT1IM3", 0) AS qty1,
                COALESCE(i."QT2IM3", 0) AS qty2,
                (COALESCE(i."CT1IM3", 0) + COALESCE(i."CT2IM3", 0)) AS cost_amount
            FROM iszdta."BIKIM3" i
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(i."ITNIM3") = TRIM(p."ITNPM1")
            WHERE {where_clause}
            ORDER BY i."CMPIM3" ASC, i."ITNIM3" ASC, i."SERIM3" ASC, i."WHSIM3" ASC, i."LOTIM3" ASC
            LIMIT :limit OFFSET :offset
        """)
        rows = db.execute(sql, params).mappings().fetchall()
        items = []
        tot_q1 = 0.0
        tot_q2 = 0.0
        tot_cst = 0.0

        for r in rows:
            it = dict(r)
            it["row_type"] = "detail"
            it["warehouse_name"] = wh_map.get(it["warehouse"], it["warehouse"])
            it["lot_no"] = int(it["lot_no"] or 0)
            it["qty1"] = float(it["qty1"] or 0)
            it["qty2"] = float(it["qty2"] or 0)
            it["cost_amount"] = float(it["cost_amount"] or 0)
            it["unit_cost"] = it["cost_amount"]
            it["total_cost"] = it["cost_amount"]
            tot_q1 += it["qty1"]
            tot_q2 += it["qty2"]
            tot_cst += it["cost_amount"]
            items.append(it)

        if items:
            items.append({
                "row_type": "subtotal",
                "company_code": "",
                "item_class": "",
                "item_code": "**",
                "item_name": "Total By Lot",
                "color_code": "",
                "chassis_no": "Total By Lot",
                "warehouse": "",
                "warehouse_name": "",
                "lot_no": "",
                "qty1": tot_q1,
                "qty2": tot_q2,
                "cost_amount": round(tot_cst, 2),
                "unit_cost": round(tot_cst, 2),
                "total_cost": round(tot_cst, 2),
            })
            items.append({
                "row_type": "total",
                "company_code": "",
                "item_class": "",
                "item_code": "**",
                "item_name": "Total By Company",
                "color_code": "",
                "chassis_no": "Total By Company",
                "warehouse": "",
                "warehouse_name": "",
                "lot_no": "",
                "qty1": tot_q1,
                "qty2": tot_q2,
                "cost_amount": round(tot_cst, 2),
                "unit_cost": round(tot_cst, 2),
                "total_cost": round(tot_cst, 2),
            })

        return {
            "type": "f7_lot",
            "header": header,
            "total": len([x for x in items if x["row_type"] == "detail"]),
            "summary": {"total_qty1": tot_q1, "total_qty2": tot_q2, "total_cost": round(tot_cst, 2)},
            "items": items,
        }

    # ─────────────────────────────────────────────────────────────────────────
    # Mode 8: f8_wh_lot (RTN008 / CTL08 / SFL08 - F8 Stock By W.H / Lot)
    # Source: BIKIM3 (KIM354)
    # Columns: Prod.Code (Cl / Item No. / Color), Frame No., Lot No., Qty #1, Qty #2, Cost Amount
    # ─────────────────────────────────────────────────────────────────────────
    elif inquiry_type in ("f8_wh_lot", "warehouses"):
        header = {**base_header}
        conditions = ['TRIM(i."CMPIM3") = :cmp', 'COALESCE(TRIM(i."STSIM3"), \'\') NOT IN (\'I\', \'C\')']
        params = {"cmp": cmp_val, "limit": limit, "offset": offset}
        if whs_val:
            conditions.append('TRIM(i."WHSIM3") = :whs')
            params["whs"] = whs_val
        if itn_val:
            conditions.append('UPPER(TRIM(i."ITNIM3")) ILIKE :itn')
            params["itn"] = f"%{itn_val}%"
        if frm_val:
            conditions.append('UPPER(TRIM(i."SERIM3")) ILIKE :frm')
            params["frm"] = f"%{frm_val}%"
        if q_val:
            conditions.append('(TRIM(i."ITNIM3") ILIKE :q OR TRIM(i."SERIM3") ILIKE :q OR TRIM(p."TN1PM1") ILIKE :q)')
            params["q"] = f"%{q_val}%"
        if d_from > 0:
            conditions.append('COALESCE(i."CDTIM3", 0) >= :d_from')
            params["d_from"] = d_from
        if d_to > 0:
            conditions.append('COALESCE(i."CDTIM3", 0) <= :d_to')
            params["d_to"] = d_to
        where_clause = " AND ".join(conditions)

        sql = text(f"""
            SELECT 
                TRIM(i."CMPIM3") AS company_code,
                TRIM(i."WHSIM3") AS warehouse,
                TRIM(p."ITCPM1") AS item_class,
                TRIM(i."ITNIM3") AS item_code,
                TRIM(p."TN1PM1") AS item_name,
                TRIM(i."COLIM3") AS color_code,
                TRIM(i."SERIM3") AS chassis_no,
                COALESCE(i."LOTIM3", 0) AS lot_no,
                COALESCE(i."QT1IM3", 0) AS qty1,
                COALESCE(i."QT2IM3", 0) AS qty2,
                (COALESCE(i."CT1IM3", 0) + COALESCE(i."CT2IM3", 0)) AS cost_amount
            FROM iszdta."BIKIM3" i
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(i."ITNIM3") = TRIM(p."ITNPM1")
            WHERE {where_clause}
            ORDER BY i."WHSIM3" ASC, i."ITNIM3" ASC, i."SERIM3" ASC, i."LOTIM3" ASC
            LIMIT :limit OFFSET :offset
        """)
        rows = db.execute(sql, params).mappings().fetchall()
        items = []
        tot_q1 = 0.0
        tot_q2 = 0.0
        tot_cst = 0.0

        for r in rows:
            it = dict(r)
            it["row_type"] = "detail"
            it["warehouse_name"] = wh_map.get(it["warehouse"], it["warehouse"])
            it["lot_no"] = int(it["lot_no"] or 0)
            it["qty1"] = float(it["qty1"] or 0)
            it["qty2"] = float(it["qty2"] or 0)
            it["cost_amount"] = float(it["cost_amount"] or 0)
            it["unit_cost"] = it["cost_amount"]
            it["total_cost"] = it["cost_amount"]
            tot_q1 += it["qty1"]
            tot_q2 += it["qty2"]
            tot_cst += it["cost_amount"]
            items.append(it)

        if items:
            items.append({
                "row_type": "subtotal",
                "warehouse": whs_val,
                "warehouse_name": whs_name,
                "item_class": "",
                "item_code": "",
                "item_name": "Total By Lot",
                "color_code": "",
                "chassis_no": "Total By Lot",
                "lot_no": "",
                "qty1": tot_q1,
                "qty2": tot_q2,
                "cost_amount": round(tot_cst, 2),
                "unit_cost": round(tot_cst, 2),
                "total_cost": round(tot_cst, 2),
            })
            items.append({
                "row_type": "total",
                "warehouse": whs_val,
                "warehouse_name": whs_name,
                "item_class": "",
                "item_code": "",
                "item_name": "** Total By Warehouse",
                "color_code": "",
                "chassis_no": "** Total By Warehouse",
                "lot_no": "",
                "qty1": tot_q1,
                "qty2": tot_q2,
                "cost_amount": round(tot_cst, 2),
                "unit_cost": round(tot_cst, 2),
                "total_cost": round(tot_cst, 2),
            })

        return {
            "type": "f8_wh_lot",
            "header": header,
            "total": len([x for x in items if x["row_type"] == "detail"]),
            "summary": {"total_qty1": tot_q1, "total_qty2": tot_q2, "total_cost": round(tot_cst, 2)},
            "items": items,
        }

    # ─────────────────────────────────────────────────────────────────────────
    # Mode 9 & 10: f9_year_detail (RTN09 -> BIKIT2) & f10_movement (RTN010 -> BIKIM2)
    # CTL10 / SFL10 - Movement In Detail
    # Header: Company, Warehouse, Item Code + Name + Convt + Unit1 + Unit2, ** Balance Forward
    # Columns: Document Date, Doc Cde (ABBCDE), Doc No., Mv Cd, Mv Name, Job No./Serial, Whs Frm, Whs To, Qty#1, Qty#2, Cost Amount
    # Bottom Row: ** Balance Left (via BALANL / BALAN@)
    # ─────────────────────────────────────────────────────────────────────────
    elif inquiry_type in ("f9_year_detail", "f10_movement"):
        prd_hdr = get_product_header(itn_val)
        cvt = int(prd_hdr.get("convt_qty") or 1)
        is_year = inquiry_type == "f9_year_detail"
        tbl = 'iszdta."BIKIT2"' if is_year else 'iszdta."BIKIM2"'
        sfx = "IT2" if is_year else "IM2"

        conditions = [f'TRIM(m."CMP{sfx}") = :cmp', f'COALESCE(TRIM(m."STS{sfx}"), \'\') NOT IN (\'I\', \'C\')']
        params = {"cmp": cmp_val, "limit": limit, "offset": offset}
        if itn_val:
            conditions.append(f'UPPER(TRIM(m."ITN{sfx}")) ILIKE :itn')
            params["itn"] = f"%{itn_val}%"
        if whs_val:
            conditions.append(f'(TRIM(m."FWH{sfx}") = :whs OR (TRIM(m."FWH{sfx}") = \'\' AND TRIM(m."TWH{sfx}") = :whs))')
            params["whs"] = whs_val
        if frm_val:
            conditions.append(f'UPPER(TRIM(m."SER{sfx}")) ILIKE :frm')
            params["frm"] = f"%{frm_val}%"
        if q_val:
            conditions.append(f'(TRIM(m."SER{sfx}") ILIKE :q OR TRIM(m."DCD{sfx}") ILIKE :q OR CAST(m."DNO{sfx}" AS TEXT) ILIKE :q)')
            params["q"] = f"%{q_val}%"
        if dept_val:
            conditions.append(f'(TRIM(m."MOV{sfx}") = \'00\' OR TRIM(m."DEP{sfx}") = :dept)')
            params["dept"] = dept_val
        if doc_type_val:
            if doc_type_val == "REC":
                conditions.append(f'(TRIM(m."MOV{sfx}") = \'00\' OR TRIM(m."MOV{sfx}") LIKE \'1%\' OR TRIM(m."MOV{sfx}") = \'31\' OR TRIM(m."DCD{sfx}") = :doc_type)')
            elif doc_type_val == "ISS":
                conditions.append(f'(TRIM(m."MOV{sfx}") = \'00\' OR TRIM(m."MOV{sfx}") IN (\'22\', \'23\', \'24\', \'32\') OR TRIM(m."DCD{sfx}") = :doc_type)')
            elif doc_type_val == "INV":
                conditions.append(f'(TRIM(m."MOV{sfx}") = \'00\' OR TRIM(m."MOV{sfx}") = \'21\' OR TRIM(m."DCD{sfx}") = :doc_type)')
            elif doc_type_val in ("01", "TRN"):
                conditions.append(f'(TRIM(m."MOV{sfx}") = \'00\' OR TRIM(m."MOV{sfx}") IN (\'01\', \'02\', \'03\', \'04\') OR TRIM(m."DCD{sfx}") = :doc_type)')
            elif doc_type_val == "31":
                conditions.append(f'(TRIM(m."MOV{sfx}") = \'00\' OR TRIM(m."MOV{sfx}") IN (\'31\', \'32\') OR TRIM(m."DCD{sfx}") = :doc_type)')
            else:
                conditions.append(f'(TRIM(m."MOV{sfx}") = \'00\' OR TRIM(m."MOV{sfx}") = :doc_type OR TRIM(m."DCD{sfx}") = :doc_type)')
            params["doc_type"] = doc_type_val
        if d_from > 0:
            conditions.append(f'(TRIM(m."MOV{sfx}") = \'00\' OR COALESCE(m."IDT{sfx}", 0) >= :d_from)')
            params["d_from"] = d_from
        if d_to > 0:
            conditions.append(f'(TRIM(m."MOV{sfx}") = \'00\' OR COALESCE(m."IDT{sfx}", 0) <= :d_to)')
            params["d_to"] = d_to
        where_clause = " AND ".join(conditions)

        sql = text(f"""
            SELECT 
                m."IDT{sfx}" AS doc_date_raw,
                TRIM(m."DCD{sfx}") AS doc_code_raw,
                m."DNO{sfx}" AS doc_no,
                TRIM(m."MOV{sfx}") AS mov_code,
                TRIM(m."ITN{sfx}") AS item_code,
                TRIM(m."SER{sfx}") AS chassis_no,
                TRIM(m."FWH{sfx}") AS from_wh,
                TRIM(m."TWH{sfx}") AS to_wh,
                COALESCE(m."QT1{sfx}", 0) AS qty1,
                COALESCE(m."QT2{sfx}", 0) AS qty2,
                (COALESCE(m."CT1{sfx}", 0) + COALESCE(m."CT2{sfx}", 0)) AS cost_amount
            FROM {tbl} m
            WHERE {where_clause}
            ORDER BY m."IDT{sfx}" ASC, m."DCD{sfx}" ASC, m."DNO{sfx}" ASC, m."MOV{sfx}" ASC, m."SEQ{sfx}" ASC
            LIMIT :limit OFFSET :offset
        """)
        rows = db.execute(sql, params).mappings().fetchall()

        fqt1 = 0.0
        fqt2 = 0.0
        fcst = 0.0
        tqt1 = 0.0
        tqt2 = 0.0
        ttcst = 0.0
        detail_rows: List[Dict[str, Any]] = []

        for r in rows:
            mov = (r["mov_code"] or "").strip()
            qt1 = float(r["qty1"] or 0)
            qt2 = float(r["qty2"] or 0)
            cst = float(r["cost_amount"] or 0)
            fwh = (r["from_wh"] or "").strip()
            twh = (r["to_wh"] or "").strip()

            if mov == "00":
                fqt1 += qt1
                fqt2 += qt2
                fcst += cst
                continue

            # BALANL / BALAN@ logic in ICQ110.src (lines 3009-3127)
            chkmov = mov[:1] if mov else ""
            fwh_disp = fwh
            twh_disp = twh
            if chkmov == "1" or mov == "31":
                tqt1 += qt1
                tqt2 += qt2
                ttcst += cst
                fwh_disp = ""
            elif mov in ("02", "04"):
                tqt1 += qt1
                tqt2 += qt2
                ttcst += cst
            elif chkmov == "2" or mov == "32":
                tqt1 -= qt1
                tqt2 -= qt2
                ttcst -= cst
                twh_disp = ""
            elif mov in ("01", "03"):
                tqt1 -= qt1
                tqt2 -= qt2
                ttcst -= cst

            if cvt > 0:
                amt1 = tqt1 * cvt + tqt2
                tqt1 = float(int(amt1 // cvt))
                tqt2 = float(amt1 % cvt)

            dcd_raw = (r["doc_code_raw"] or "").strip()
            dcd_abb = dc_abb_map.get(dcd_raw) or dcd_raw
            detail_rows.append({
                "row_type": "detail",
                "doc_date": format_as400_date(r["doc_date_raw"]) or "-",
                "doc_code_raw": dcd_raw,
                "doc_code": dcd_abb,
                "doc_no": int(r["doc_no"] or 0),
                "mov_code": mov,
                "mov_name": mv_map.get(mov, mov),
                "item_code": r["item_code"] or "",
                "chassis_no": r["chassis_no"] or "",
                "from_wh": fwh_disp,
                "to_wh": twh_disp,
                "qty1": qt1,
                "qty2": qt2,
                "cost_amount": round(cst, 2),
                "unit_cost": round(cst, 2),
                "total_cost": round(cst, 2),
            })

        bal_left_q1 = fqt1 + tqt1
        bal_left_q2 = fqt2 + tqt2
        bal_left_cst = round(fcst + ttcst, 2)

        items = []
        if rows:
            items.append({
                "row_type": "balance_forward",
                "doc_date": "",
                "doc_code_raw": "",
                "doc_code": "",
                "doc_no": "",
                "mov_code": "",
                "mov_name": "** Balance Forward",
                "item_code": prd_hdr["item_code"],
                "chassis_no": "",
                "from_wh": "",
                "to_wh": "",
                "qty1": fqt1,
                "qty2": fqt2,
                "cost_amount": round(fcst, 2),
                "unit_cost": round(fcst, 2),
                "total_cost": round(fcst, 2),
            })
            items.extend(detail_rows)
            items.append({
                "row_type": "balance_left",
                "doc_date": "",
                "doc_code_raw": "",
                "doc_code": "",
                "doc_no": "",
                "mov_code": "",
                "mov_name": "** Balance Left",
                "item_code": prd_hdr["item_code"],
                "chassis_no": "",
                "from_wh": "",
                "to_wh": "",
                "qty1": bal_left_q1,
                "qty2": bal_left_q2,
                "cost_amount": bal_left_cst,
                "unit_cost": bal_left_cst,
                "total_cost": bal_left_cst,
            })

        header = {
            **base_header,
            **prd_hdr,
            "balance_forward": {"qty1": fqt1, "qty2": fqt2, "cost_amount": round(fcst, 2)},
            "balance_left": {"qty1": bal_left_q1, "qty2": bal_left_q2, "cost_amount": bal_left_cst},
        }
        return {
            "type": inquiry_type,
            "header": header,
            "total": len(detail_rows),
            "summary": {"total_qty1": bal_left_q1, "total_qty2": bal_left_q2, "total_cost": bal_left_cst},
            "items": items,
        }

    # ─────────────────────────────────────────────────────────────────────────
    # Mode 11: f11_summary (RTN011 / CTL11 / SFL11 - F11 Movement In Summary)
    # Header: Company, Warehouse, Item Code + Name + Convt + Unit1 + Unit2
    # Rows:
    #   1. ** Balance Forward (from MOVIM2 = '00')
    #   2. Grouped by (DCDIM2, MOVIM2) -> Code: ABBCDE-MOV (e.g. INV-21), Name: TNMCDE (e.g. ขายสินค้า), Qty#1, Qty#2, Cost Amount
    #   3. ** Balance Left (FQT + net TQT, FCST + net TTCST)
    # ─────────────────────────────────────────────────────────────────────────
    elif inquiry_type == "f11_summary":
        prd_hdr = get_product_header(itn_val)
        cvt = int(prd_hdr.get("convt_qty") or 1)

        conditions = ['TRIM(m."CMPIM2") = :cmp', 'COALESCE(TRIM(m."STSIM2"), \'\') NOT IN (\'I\', \'C\')']
        params = {"cmp": cmp_val}
        if itn_val:
            conditions.append('UPPER(TRIM(m."ITNIM2")) ILIKE :itn')
            params["itn"] = f"%{itn_val}%"
        if whs_val:
            conditions.append('(TRIM(m."FWHIM2") = :whs OR (TRIM(m."FWHIM2") = \'\' AND TRIM(m."TWHIM2") = :whs))')
            params["whs"] = whs_val
        if frm_val:
            conditions.append('UPPER(TRIM(m."SERIM2")) ILIKE :frm')
            params["frm"] = f"%{frm_val}%"
        if q_val:
            conditions.append('(TRIM(m."SERIM2") ILIKE :q OR TRIM(m."DCDIM2") ILIKE :q OR CAST(m."DNOIM2" AS TEXT) ILIKE :q)')
            params["q"] = f"%{q_val}%"
        if dept_val:
            conditions.append('(TRIM(m."MOVIM2") = \'00\' OR TRIM(m."DEPIM2") = :dept)')
            params["dept"] = dept_val
        if doc_type_val:
            if doc_type_val == "REC":
                conditions.append('(TRIM(m."MOVIM2") = \'00\' OR TRIM(m."MOVIM2") LIKE \'1%\' OR TRIM(m."MOVIM2") = \'31\' OR TRIM(m."DCDIM2") = :doc_type)')
            elif doc_type_val == "ISS":
                conditions.append('(TRIM(m."MOVIM2") = \'00\' OR TRIM(m."MOVIM2") IN (\'22\', \'23\', \'24\', \'32\') OR TRIM(m."DCDIM2") = :doc_type)')
            elif doc_type_val == "INV":
                conditions.append('(TRIM(m."MOVIM2") = \'00\' OR TRIM(m."MOVIM2") = \'21\' OR TRIM(m."DCDIM2") = :doc_type)')
            elif doc_type_val in ("01", "TRN"):
                conditions.append('(TRIM(m."MOVIM2") = \'00\' OR TRIM(m."MOVIM2") IN (\'01\', \'02\', \'03\', \'04\') OR TRIM(m."DCDIM2") = :doc_type)')
            elif doc_type_val == "31":
                conditions.append('(TRIM(m."MOVIM2") = \'00\' OR TRIM(m."MOVIM2") IN (\'31\', \'32\') OR TRIM(m."DCDIM2") = :doc_type)')
            else:
                conditions.append('(TRIM(m."MOVIM2") = \'00\' OR TRIM(m."MOVIM2") = :doc_type OR TRIM(m."DCDIM2") = :doc_type)')
            params["doc_type"] = doc_type_val
        if d_from > 0:
            conditions.append('(TRIM(m."MOVIM2") = \'00\' OR COALESCE(m."IDTIM2", 0) >= :d_from)')
            params["d_from"] = d_from
        if d_to > 0:
            conditions.append('(TRIM(m."MOVIM2") = \'00\' OR COALESCE(m."IDTIM2", 0) <= :d_to)')
            params["d_to"] = d_to
        where_clause = " AND ".join(conditions)

        sql = text(f"""
            SELECT 
                TRIM(m."DCDIM2") AS doc_code_raw,
                TRIM(m."MOVIM2") AS mov_code,
                COALESCE(m."QT1IM2", 0) AS qty1,
                COALESCE(m."QT2IM2", 0) AS qty2,
                (COALESCE(m."CT1IM2", 0) + COALESCE(m."CT2IM2", 0)) AS cost_amount
            FROM iszdta."BIKIM2" m
            WHERE {where_clause}
            ORDER BY m."DCDIM2" ASC, m."MOVIM2" ASC
        """)
        rows = db.execute(sql, params).mappings().fetchall()

        fqt1 = 0.0
        fqt2 = 0.0
        fcst = 0.0
        tqt1 = 0.0
        tqt2 = 0.0
        ttcst = 0.0

        grouped: Dict[str, Dict[str, Any]] = {}
        for r in rows:
            dcd_raw = (r["doc_code_raw"] or "").strip()
            mov = (r["mov_code"] or "").strip()
            qt1 = float(r["qty1"] or 0)
            qt2 = float(r["qty2"] or 0)
            cst = float(r["cost_amount"] or 0)

            if mov == "00":
                fqt1 += qt1
                fqt2 += qt2
                fcst += cst
                continue

            # BALANL net calculation
            chkmov = mov[:1] if mov else ""
            if chkmov == "1" or mov == "31" or mov in ("02", "04"):
                tqt1 += qt1
                tqt2 += qt2
                ttcst += cst
            elif chkmov == "2" or mov == "32" or mov in ("01", "03"):
                tqt1 -= qt1
                tqt2 -= qt2
                ttcst -= cst

            if cvt > 0:
                amt1 = tqt1 * cvt + tqt2
                tqt1 = float(int(amt1 // cvt))
                tqt2 = float(amt1 % cvt)

            dcd_abb = dc_abb_map.get(dcd_raw) or dcd_raw
            mov_cde_str = f"{dcd_abb}-{mov}" if dcd_abb else mov
            gkey = f"{dcd_raw}|{mov}"
            if gkey not in grouped:
                grouped[gkey] = {
                    "row_type": "detail",
                    "mov_code": mov_cde_str,
                    "mov_name": mv_map.get(mov, mov),
                    "qty1": 0.0,
                    "qty2": 0.0,
                    "cost_amount": 0.0,
                    "total_qty1": 0.0,
                    "total_cost": 0.0,
                }
            grouped[gkey]["qty1"] += qt1
            grouped[gkey]["qty2"] += qt2
            grouped[gkey]["cost_amount"] = round(grouped[gkey]["cost_amount"] + cst, 2)
            grouped[gkey]["total_qty1"] = grouped[gkey]["qty1"]
            grouped[gkey]["total_cost"] = grouped[gkey]["cost_amount"]

        bal_left_q1 = fqt1 + tqt1
        bal_left_q2 = fqt2 + tqt2
        bal_left_cst = round(fcst + ttcst, 2)

        items = []
        if rows:
            items.append({
                "row_type": "balance_forward",
                "mov_code": "",
                "mov_name": "** Balance Forward",
                "qty1": fqt1,
                "qty2": fqt2,
                "cost_amount": round(fcst, 2),
                "total_qty1": fqt1,
                "total_cost": round(fcst, 2),
            })
            items.extend(list(grouped.values()))
            items.append({
                "row_type": "balance_left",
                "mov_code": "",
                "mov_name": "** Balance Left",
                "qty1": bal_left_q1,
                "qty2": bal_left_q2,
                "cost_amount": bal_left_cst,
                "total_qty1": bal_left_q1,
                "total_cost": bal_left_cst,
            })

        header = {
            **base_header,
            **prd_hdr,
            "balance_forward": {"qty1": fqt1, "qty2": fqt2, "cost_amount": round(fcst, 2)},
            "balance_left": {"qty1": bal_left_q1, "qty2": bal_left_q2, "cost_amount": bal_left_cst},
        }
        return {
            "type": "f11_summary",
            "header": header,
            "total": len(grouped),
            "summary": {"total_qty1": bal_left_q1, "total_qty2": bal_left_q2, "total_cost": bal_left_cst},
            "items": items,
        }

    # Default fallback to items
    else:
        return list_inventory_items(search=search, warehouse=warehouse, limit=limit, offset=offset, db=db)


# ─────────────────────────────────────────────────────────────────────────────
# Stock Transfer Action (Existing)
# ─────────────────────────────────────────────────────────────────────────────
@router.post("/transfer")
def transfer_stock_unit(req: StockTransferRequest, db: Session = Depends(get_db)):
    """
    Transfer Physical Stock Unit between Warehouses (ICM210 Action)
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
