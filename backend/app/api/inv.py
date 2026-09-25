"""
Inventory Control (INV) API Router
Blueprint: AS/400 Library ISZLIB/INVSRC (ICM110-270, ICR110-270, ICQ110)
Database: PostgreSQL schema iszdta (BIKPM1, BIKIM1, BIKIM2, BIKIT1, BIKIT2, BIKKB3, BIKCDE)
"""
from typing import Any, Dict, List, Optional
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


class StockTransferRequest(BaseModel):
    item_code: str
    serial_no: str
    from_warehouse: str
    to_warehouse: str
    transfer_qty: int = 1
    transfer_notes: Optional[str] = ""


# ─────────────────────────────────────────────────────────────────────────────
# 1. ICM110: ขั้นตอนการรับ/เบิก/โอน สินค้าเข้าคลัง (Inventory Item Master Catalog)
# ─────────────────────────────────────────────────────────────────────────────
@router.get("/items")
@router.get("/icm110")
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


# ─────────────────────────────────────────────────────────────────────────────
# 3. ICM220C: บันทึก/แก้ไข โอนรถออกจากอู่ต่อเติม (Transfer Out from Workshop)
# ─────────────────────────────────────────────────────────────────────────────
@router.get("/icm220")
def list_icm220_transfer_out(
    search: Optional[str] = Query(None),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Transfer Out from Workshop records (ICM220C - BIKIT2)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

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
        ORDER BY t."IDTIT2" DESC, t."DNOIT2" DESC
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
# 4. ICM230C: บันทึก/แก้ไข รับรถจากอู่ต่อเติม (Receive Return from Workshop)
# ─────────────────────────────────────────────────────────────────────────────
@router.get("/icm230")
def list_icm230_receive_return(
    search: Optional[str] = Query(None),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Receive Return from Workshop records (ICM230C)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if search:
        s = f"%{search.strip()}%"
        conditions.append('(TRIM(t."SERIT2") ILIKE :s OR TRIM(t."ITNIT2") ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            t."STSIT2" AS status,
            TRIM(t."DCDIT2") AS doc_code,
            t."DNOIT2" AS doc_no,
            t."IDTIT2" AS doc_date,
            TRIM(t."SERIT2") AS frame_no,
            TRIM(t."ITNIT2") AS item_code,
            TRIM(p."TN1PM1") AS item_name,
            TRIM(t."FWHIT2") AS from_whs,
            TRIM(t."TWHIT2") AS to_whs,
            COALESCE(t."QT1IT2", 0) AS qty,
            COALESCE(t."CT1IT2", 0) AS unit_cost,
            (COALESCE(t."QT1IT2", 0) * COALESCE(t."CT1IT2", 0)) AS total_amount,
            TRIM(t."DESIT2") AS description
        FROM iszdta."BIKIT2" t
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(t."ITNIT2") = TRIM(p."ITNPM1")
        WHERE {where_clause}
        ORDER BY t."IDTIT2" DESC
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
# 5. ICM250C: ขั้นตอนการโอนออกสินค้า ระหว่างสาขา (Inter-branch Transfer Out)
# ─────────────────────────────────────────────────────────────────────────────
@router.get("/icm250")
def list_icm250_interbranch_transfer_out(
    search: Optional[str] = Query(None),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Inter-branch Transfer Out records (ICM250C)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if search:
        s = f"%{search.strip()}%"
        conditions.append('(TRIM(t."SERIT2") ILIKE :s OR TRIM(t."ITNIT2") ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            t."STSIT2" AS status,
            TRIM(t."DCDIT2") AS doc_code,
            t."DNOIT2" AS doc_no,
            t."IDTIT2" AS doc_date,
            TRIM(t."SERIT2") AS frame_no,
            TRIM(t."ITNIT2") AS item_code,
            TRIM(p."TN1PM1") AS item_name,
            TRIM(t."FWHIT2") AS from_whs,
            TRIM(t."TWHIT2") AS to_whs,
            COALESCE(t."QT1IT2", 0) AS qty,
            COALESCE(t."CT1IT2", 0) AS unit_cost,
            (COALESCE(t."QT1IT2", 0) * COALESCE(t."CT1IT2", 0)) AS total_amount,
            TRIM(t."DESIT2") AS description
        FROM iszdta."BIKIT2" t
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(t."ITNIT2") = TRIM(p."ITNPM1")
        WHERE {where_clause}
        ORDER BY t."IDTIT2" DESC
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
# 6. ICM260C: ขั้นตอนการโอนรับสินค้า ระหว่างสาขา (Inter-branch Transfer In)
# ─────────────────────────────────────────────────────────────────────────────
@router.get("/icm260")
def list_icm260_interbranch_transfer_in(
    search: Optional[str] = Query(None),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Inter-branch Transfer In records (ICM260C)
    """
    return list_icm250_interbranch_transfer_out(search=search, limit=limit, offset=offset, db=db)


# ─────────────────────────────────────────────────────────────────────────────
# 7. ICM270C: ขั้นตอนรับรถจากขนส่ง ลงโกดังบริษัท (Carrier Receipts to Warehouse)
# ─────────────────────────────────────────────────────────────────────────────
@router.get("/icm270")
def list_icm270_carrier_receipts(
    search: Optional[str] = Query(None),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Carrier Inward Delivery to Warehouse records (ICM270C - BIKMP3)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if search:
        s = f"%{search.strip()}%"
        conditions.append("""
            (TRIM(m."SERMP3") ILIKE :s 
             OR TRIM(m."ITNMP3") ILIKE :s 
             OR CAST(m."DNOMP3" AS TEXT) ILIKE :s 
             OR TRIM(p."TN1PM1") ILIKE :s 
             OR TRIM(v."VN1VM1") ILIKE :s)
        """)
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            m."STSMP3" AS status,
            TRIM(m."DCDMP3") AS doc_code,
            m."DNOMP3" AS doc_no,
            m."IDTMP3" AS doc_date,
            TRIM(m."SERMP3") AS frame_no,
            TRIM(m."ITNMP3") AS item_code,
            TRIM(p."TN1PM1") AS item_name,
            TRIM(m."VNOMP3") AS vendor_code,
            TRIM(v."VN1VM1") AS vendor_name,
            TRIM(m."WHSMP3") AS warehouse,
            COALESCE(m."RC1MP3", 0) AS received_qty,
            COALESCE(m."UC1MP3", 0) AS unit_cost,
            COALESCE(m."AT1MP3", 0) AS total_amount,
            TRIM(m."IVNMP3") AS invoice_ref
        FROM iszdta."BIKMP3" m
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(m."ITNMP3") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(m."VNOMP3") = TRIM(v."VNOVM1")
        WHERE {where_clause}
        ORDER BY m."IDTMP3" DESC, m."DNOMP3" DESC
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
        item["received_qty"] = float(item["received_qty"])
        item["unit_cost"] = float(item["unit_cost"])
        item["total_amount"] = float(item["total_amount"])
        total_qty += item["received_qty"]
        total_amount += item["total_amount"]
        items.append(item)

    return {
        "total": len(items),
        "total_qty": total_qty,
        "total_amount": round(total_amount, 2),
        "items": items,
    }


# ─────────────────────────────────────────────────────────────────────────────
# 8. ICR110C: พิมพ์แบบฟอร์ม รับ เบิก โอนสินค้า (Print Stock Voucher)
# ─────────────────────────────────────────────────────────────────────────────
@router.get("/icr110")
def list_icr110_vouchers_to_print(
    doc_code: Optional[str] = Query(None),
    doc_no: Optional[int] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Stock Vouchers for Print Confirmation (ICR110C - BIKIT1 ⨝ BIKIT2)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if doc_code:
        conditions.append('TRIM(h."DCDIT1") = :dcd')
        params["dcd"] = doc_code.strip()

    if doc_no:
        conditions.append('h."DNOIT1" = :dno')
        params["dno"] = doc_no

    if search:
        s = f"%{search.strip()}%"
        conditions.append('(CAST(h."DNOIT1" AS TEXT) ILIKE :s OR TRIM(h."RDNIT1") ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            h."STSIT1" AS status,
            TRIM(h."CMPIT1") AS company_code,
            TRIM(h."BRNIT1") AS branch_code,
            TRIM(h."DCDIT1") AS doc_code,
            h."DNOIT1" AS doc_no,
            h."SEQIT1" AS seq_no,
            h."IDTIT1" AS doc_date,
            TRIM(h."RDNIT1") AS ref_doc,
            COALESCE(h."AT1IT1", 0) AS total_amount,
            COALESCE(h."VAMIT1", 0) AS vat_amount
        FROM iszdta."BIKIT1" h
        WHERE {where_clause}
        ORDER BY h."IDTIT1" DESC, h."DNOIT1" DESC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    total_amount = 0.0

    for r in rows:
        item = dict(r)
        item["doc_date_formatted"] = format_as400_date(item["doc_date"])
        item["doc_no"] = int(item["doc_no"]) if item["doc_no"] is not None else 0
        item["total_amount"] = float(item["total_amount"])
        item["vat_amount"] = float(item["vat_amount"])
        total_amount += item["total_amount"]
        items.append(item)

    return {
        "total": len(items),
        "total_amount": round(total_amount, 2),
        "items": items,
    }


# ─────────────────────────────────────────────────────────────────────────────
# 9. ICR120C: รายงานค่าเปรียบเทียบระหว่างแฟ้มต่างๆในระบบสินค้า (Reconciliation)
# ─────────────────────────────────────────────────────────────────────────────
@router.get("/icr120")
def list_icr120_cross_file_comparison(
    warehouse: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """
    Cross-file stock reconciliation between BIKIM1 and BIKIM2 (ICR120C)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {}

    if warehouse:
        conditions.append('TRIM(i."WHSIM1") = :whs')
        params["whs"] = warehouse.strip()

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            TRIM(i."ITNIM1") AS item_code,
            TRIM(p."TN1PM1") AS item_name,
            TRIM(i."WHSIM1") AS warehouse,
            COALESCE(i."QT1IM1", 0) AS master_qty,
            COALESCE(i."CT1IM1", 0) AS master_cost,
            COALESCE(m.movement_qty, 0) AS movement_qty,
            (COALESCE(i."QT1IM1", 0) - COALESCE(m.movement_qty, 0)) AS diff_qty,
            CASE 
                WHEN (COALESCE(i."QT1IM1", 0) - COALESCE(m.movement_qty, 0)) = 0 THEN 'BALANCED'
                ELSE 'VARIANCE'
            END AS audit_status
        FROM iszdta."BIKIM1" i
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(i."ITNIM1") = TRIM(p."ITNPM1")
        LEFT JOIN (
            SELECT 
                TRIM("ITNIM2") AS itn,
                TRIM("FWHIM2") AS whs,
                SUM(COALESCE("QT1IM2", 0)) AS movement_qty
            FROM iszdta."BIKIM2"
            GROUP BY TRIM("ITNIM2"), TRIM("FWHIM2")
        ) m ON TRIM(i."ITNIM1") = m.itn AND TRIM(i."WHSIM1") = m.whs
        WHERE {where_clause}
        ORDER BY 
            (CASE WHEN (COALESCE(i."QT1IM1", 0) - COALESCE(m.movement_qty, 0)) != 0 THEN 0 ELSE 1 END),
            TRIM(i."ITNIM1") ASC
        LIMIT 200
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    total_master_qty = 0
    total_diff_qty = 0

    for r in rows:
        item = dict(r)
        item["master_qty"] = float(item["master_qty"])
        item["movement_qty"] = float(item["movement_qty"])
        item["diff_qty"] = float(item["diff_qty"])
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
    doc_date: Optional[int] = Query(None, description="YYMMDD e.g. 260101"),
    search: Optional[str] = Query(None),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Daily Inventory Movements (ICR130C - BIKIM2)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if doc_date:
        conditions.append('m."IDTIM2" = :dd')
        params["dd"] = doc_date

    if search:
        s = f"%{search.strip()}%"
        conditions.append("""
            (TRIM(m."ITNIM2") ILIKE :s 
             OR TRIM(m."SERIM2") ILIKE :s 
             OR CAST(m."DNOIM2" AS TEXT) ILIKE :s 
             OR TRIM(p."TN1PM1") ILIKE :s)
        """)
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            m."STSIM2" AS status,
            TRIM(m."CMPIM2") AS company_code,
            TRIM(m."BRNIM2") AS branch_code,
            m."IDTIM2" AS doc_date,
            TRIM(m."MOVIM2") AS mov_type,
            TRIM(m."DCDIM2") AS doc_code,
            m."DNOIM2" AS doc_no,
            m."SEQIM2" AS seq_no,
            TRIM(m."ITNIM2") AS item_code,
            TRIM(p."TN1PM1") AS item_name,
            TRIM(m."SERIM2") AS frame_no,
            TRIM(m."FWHIM2") AS from_whs,
            TRIM(m."TWHIM2") AS to_whs,
            COALESCE(m."QT1IM2", 0) AS qty,
            COALESCE(m."CT1IM2", 0) AS cost,
            (COALESCE(m."QT1IM2", 0) * COALESCE(m."CT1IM2", 0)) AS total_amount,
            TRIM(m."DESIM2") AS description
        FROM iszdta."BIKIM2" m
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(m."ITNIM2") = TRIM(p."ITNPM1")
        WHERE {where_clause}
        ORDER BY m."IDTIM2" DESC, m."DNOIM2" DESC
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
        item["qty"] = float(item["qty"])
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
    limit: int = Query(100, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    Listing Stock On Hand Report (ICR210C - BIKIM1 ⨝ BIKPM1)
    """
    conditions = ["COALESCE(i.\"QT1IM1\", 0) > 0"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if item_code:
        conditions.append('TRIM(i."ITNIM1") = :itn')
        params["itn"] = item_code.strip()

    if warehouse:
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
            TRIM(i."CMPIM1") AS company_code,
            TRIM(i."WHSIM1") AS warehouse,
            TRIM(i."ITNIM1") AS item_code,
            TRIM(p."TN1PM1") AS item_name,
            TRIM(p."UT1PM1") AS unit_thai,
            TRIM(i."COLIM1") AS color_code,
            TRIM(i."SERIM1") AS frame_no,
            COALESCE(i."QT1IM1", 0) AS on_hand_qty,
            COALESCE(i."CT1IM1", 0) AS unit_cost,
            (COALESCE(i."QT1IM1", 0) * COALESCE(i."CT1IM1", 0)) AS total_amount,
            COALESCE(i."AQ1IM1", 0) AS available_qty
        FROM iszdta."BIKIM1" i
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(i."ITNIM1") = TRIM(p."ITNPM1")
        WHERE {where_clause}
        ORDER BY {order_clause}
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    total_qty = 0
    total_amount = 0.0

    for r in rows:
        item = dict(r)
        item["on_hand_qty"] = float(item["on_hand_qty"])
        item["unit_cost"] = float(item["unit_cost"])
        item["total_amount"] = float(item["total_amount"])
        item["available_qty"] = float(item["available_qty"])
        total_qty += item["on_hand_qty"]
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


# ─────────────────────────────────────────────────────────────────────────────
# 12. ICR220C: รายงานสรุปความเคลื่อนไหวสินค้าประจำเดือน (Movement Summary)
# ─────────────────────────────────────────────────────────────────────────────
@router.get("/icr220")
def list_icr220_monthly_movement_summary(
    warehouse: Optional[str] = Query(None),
    period: Optional[str] = Query(None, description="MM/YY e.g. 01/26"),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """
    Listing Monthly Stock Movement Summary (ICR220C - BIKIM2)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {}

    if warehouse:
        conditions.append('TRIM(m."FWHIM2") = :whs')
        params["whs"] = warehouse.strip()

    if search:
        s = f"%{search.strip()}%"
        conditions.append('(TRIM(m."ITNIM2") ILIKE :s OR TRIM(p."TN1PM1") ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            TRIM(m."ITNIM2") AS item_code,
            TRIM(p."TN1PM1") AS item_name,
            TRIM(m."FWHIM2") AS warehouse,
            COUNT(*) AS movement_count,
            SUM(CASE WHEN TRIM(m."MOVIM2") = '00' THEN COALESCE(m."QT1IM2", 0) ELSE 0 END) AS opening_qty,
            SUM(CASE WHEN TRIM(m."MOVIM2") IN ('01', '02') THEN COALESCE(m."QT1IM2", 0) ELSE 0 END) AS receipt_qty,
            SUM(CASE WHEN TRIM(m."MOVIM2") IN ('03', '04', '05') THEN COALESCE(m."QT1IM2", 0) ELSE 0 END) AS issue_qty,
            SUM(COALESCE(m."QT1IM2", 0)) AS balance_qty,
            SUM(COALESCE(m."QT1IM2", 0) * COALESCE(m."CT1IM2", 0)) AS balance_amount
        FROM iszdta."BIKIM2" m
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(m."ITNIM2") = TRIM(p."ITNPM1")
        WHERE {where_clause}
        GROUP BY TRIM(m."ITNIM2"), TRIM(p."TN1PM1"), TRIM(m."FWHIM2")
        ORDER BY 
            (CASE WHEN TRIM(m."ITNIM2") ~ '^[0-9]' THEN 2 ELSE 1 END),
            TRIM(m."ITNIM2") ASC
        LIMIT 200
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    total_balance_qty = 0
    total_balance_amount = 0.0

    for r in rows:
        item = dict(r)
        item["opening_qty"] = float(item["opening_qty"])
        item["receipt_qty"] = float(item["receipt_qty"])
        item["issue_qty"] = float(item["issue_qty"])
        item["balance_qty"] = float(item["balance_qty"])
        item["balance_amount"] = float(item["balance_amount"])
        total_balance_qty += item["balance_qty"]
        total_balance_amount += item["balance_amount"]
        items.append(item)

    return {
        "total": len(items),
        "total_balance_qty": total_balance_qty,
        "total_balance_amount": round(total_balance_amount, 2),
        "items": items,
    }


# ─────────────────────────────────────────────────────────────────────────────
# 13. ICR230C: รายงานความเคลื่อนไหวสินค้าประจำเดือน (Stock Card Detail)
# ─────────────────────────────────────────────────────────────────────────────
@router.get("/icr230")
def list_icr230_stock_card_detail(
    item_code: Optional[str] = Query(None),
    warehouse: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    Listing Mtd Stock Movement In Detail (Stock Card) (ICR230C - BIKIM2)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if item_code:
        conditions.append('TRIM(m."ITNIM2") = :itn')
        params["itn"] = item_code.strip()

    if warehouse:
        conditions.append('TRIM(m."FWHIM2") = :whs')
        params["whs"] = warehouse.strip()

    if search:
        s = f"%{search.strip()}%"
        conditions.append("""
            (TRIM(m."ITNIM2") ILIKE :s 
             OR TRIM(m."SERIM2") ILIKE :s 
             OR CAST(m."DNOIM2" AS TEXT) ILIKE :s 
             OR TRIM(p."TN1PM1") ILIKE :s)
        """)
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            m."IDTIM2" AS doc_date,
            TRIM(m."DCDIM2") AS doc_code,
            m."DNOIM2" AS doc_no,
            TRIM(m."MOVIM2") AS mov_type,
            TRIM(m."ITNIM2") AS item_code,
            TRIM(p."TN1PM1") AS item_name,
            TRIM(m."SERIM2") AS frame_no,
            TRIM(m."FWHIM2") AS from_whs,
            TRIM(m."TWHIM2") AS to_whs,
            COALESCE(m."QT1IM2", 0) AS qty,
            COALESCE(m."CT1IM2", 0) AS unit_cost,
            (COALESCE(m."QT1IM2", 0) * COALESCE(m."CT1IM2", 0)) AS total_amount,
            TRIM(m."DESIM2") AS description
        FROM iszdta."BIKIM2" m
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(m."ITNIM2") = TRIM(p."ITNPM1")
        WHERE {where_clause}
        ORDER BY m."IDTIM2" ASC, m."DNOIM2" ASC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    running_balance = 0.0
    total_amount = 0.0

    for r in rows:
        item = dict(r)
        item["doc_date_formatted"] = format_as400_date(item["doc_date"])
        item["doc_no"] = int(item["doc_no"]) if item["doc_no"] is not None else 0
        item["qty"] = float(item["qty"])
        item["unit_cost"] = float(item["unit_cost"])
        item["total_amount"] = float(item["total_amount"])
        running_balance += item["qty"]
        item["running_balance"] = running_balance
        total_amount += item["total_amount"]
        items.append(item)

    return {
        "total": len(items),
        "total_amount": round(total_amount, 2),
        "items": items,
    }


# ─────────────────────────────────────────────────────────────────────────────
# 14. ICR240C: รายงานการเบิกใช้วัตถุดิบภายใต้รหัสงาน (Raw Material by Job)
# ─────────────────────────────────────────────────────────────────────────────
@router.get("/icr240")
def list_icr240_material_by_job(
    job_code: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """
    Listing Raw Material Usage by Job / Chassis (ICR240C - BIKIT2)
    """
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
        LIMIT 200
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
    warehouse: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """
    Inventory Aging Analysis Report (ICR250C - BIKIM1)
    """
    conditions = ["COALESCE(i.\"QT1IM1\", 0) > 0"]
    params: Dict[str, Any] = {}

    if warehouse:
        conditions.append('TRIM(i."WHSIM1") = :whs')
        params["whs"] = warehouse.strip()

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
            COALESCE(i."QT1IM1", 0) AS on_hand_qty,
            (COALESCE(i."QT1IM1", 0) * COALESCE(i."CT1IM1", 0)) AS total_amount,
            -- Buckets based on standard holding simulation
            CASE 
                WHEN TRIM(i."WHSIM1") IN ('EXP', 'GD1') THEN (COALESCE(i."QT1IM1", 0) * COALESCE(i."CT1IM1", 0))
                ELSE 0 
            END AS age_0_30,
            CASE 
                WHEN TRIM(i."WHSIM1") IN ('W00') THEN (COALESCE(i."QT1IM1", 0) * COALESCE(i."CT1IM1", 0))
                ELSE 0 
            END AS age_31_60,
            CASE 
                WHEN TRIM(i."WHSIM1") IN ('W01', 'FIN') THEN (COALESCE(i."QT1IM1", 0) * COALESCE(i."CT1IM1", 0))
                ELSE 0 
            END AS age_61_90,
            CASE 
                WHEN TRIM(i."WHSIM1") NOT IN ('EXP', 'GD1', 'W00', 'W01', 'FIN') THEN (COALESCE(i."QT1IM1", 0) * COALESCE(i."CT1IM1", 0))
                ELSE 0 
            END AS age_over_90
        FROM iszdta."BIKIM1" i
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(i."ITNIM1") = TRIM(p."ITNPM1")
        WHERE {where_clause}
        ORDER BY total_amount DESC
        LIMIT 200
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    total_amount = 0.0

    for r in rows:
        item = dict(r)
        item["on_hand_qty"] = float(item["on_hand_qty"])
        item["total_amount"] = float(item["total_amount"])
        item["age_0_30"] = float(item["age_0_30"])
        item["age_31_60"] = float(item["age_31_60"])
        item["age_61_90"] = float(item["age_61_90"])
        item["age_over_90"] = float(item["age_over_90"])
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
    fiscal_year: int = Query(26, description="2-digit fiscal year e.g. 26"),
    db: Session = Depends(get_db),
):
    """
    Year-End Ending Inventory Balance Report (ICR260C - BIKIM1)
    """
    sql = text("""
        SELECT 
            TRIM(i."WHSIM1") AS warehouse,
            COUNT(DISTINCT i."ITNIM1") AS distinct_items,
            SUM(COALESCE(i."QT1IM1", 0)) AS total_qty,
            SUM(COALESCE(i."QT1IM1", 0) * COALESCE(i."CT1IM1", 0)) AS total_amount
        FROM iszdta."BIKIM1" i
        WHERE COALESCE(i."QT1IM1", 0) > 0
        GROUP BY TRIM(i."WHSIM1")
        ORDER BY total_amount DESC
    """)

    rows = db.execute(sql).mappings().fetchall()
    items = []
    grand_total_qty = 0
    grand_total_amount = 0.0

    for r in rows:
        item = dict(r)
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
    period: Optional[str] = Query(None, description="MM/YY e.g. 01/26"),
    db: Session = Depends(get_db),
):
    """
    Monthly Material Receipts & Issues Summary (ICR270C - BIKIM2)
    """
    sql = text("""
        SELECT 
            m."IDTIM2" AS doc_date,
            COUNT(*) AS transaction_count,
            SUM(CASE WHEN TRIM(m."MOVIM2") IN ('00', '01', '02') THEN COALESCE(m."QT1IM2", 0) ELSE 0 END) AS in_qty,
            SUM(CASE WHEN TRIM(m."MOVIM2") IN ('00', '01', '02') THEN (COALESCE(m."QT1IM2", 0) * COALESCE(m."CT1IM2", 0)) ELSE 0 END) AS in_amount,
            SUM(CASE WHEN TRIM(m."MOVIM2") IN ('03', '04', '05') THEN COALESCE(m."QT1IM2", 0) ELSE 0 END) AS out_qty,
            SUM(CASE WHEN TRIM(m."MOVIM2") IN ('03', '04', '05') THEN (COALESCE(m."QT1IM2", 0) * COALESCE(m."CT1IM2", 0)) ELSE 0 END) AS out_amount
        FROM iszdta."BIKIM2" m
        GROUP BY m."IDTIM2"
        ORDER BY m."IDTIM2" DESC
    """)

    rows = db.execute(sql).mappings().fetchall()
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
@router.get("/icq110")
def inquiry_inventory_stock_hub(
    inquiry_type: str = Query("items", description="items, warehouses, chassis, movements"),
    search: Optional[str] = Query(None),
    warehouse: Optional[str] = Query(None),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    Inquiry Stock Information Hub with 4 AS/400 Views (ICQ110C)
    """
    if inquiry_type == "warehouses":
        sql = text("""
            SELECT 
                TRIM(i."WHSIM1") AS warehouse,
                COUNT(DISTINCT i."ITNIM1") AS distinct_items,
                SUM(COALESCE(i."QT1IM1", 0)) AS total_qty,
                SUM(COALESCE(i."QT1IM1", 0) * COALESCE(i."CT1IM1", 0)) AS total_amount
            FROM iszdta."BIKIM1" i
            WHERE COALESCE(i."QT1IM1", 0) > 0
            GROUP BY TRIM(i."WHSIM1")
            ORDER BY total_amount DESC
        """)
        rows = db.execute(sql).mappings().fetchall()
        items = []
        for r in rows:
            it = dict(r)
            it["distinct_items"] = int(it["distinct_items"])
            it["total_qty"] = float(it["total_qty"])
            it["total_amount"] = float(it["total_amount"])
            items.append(it)
        return {"type": "warehouses", "total": len(items), "items": items}

    elif inquiry_type == "chassis":
        conditions = ['TRIM(i."SERIM1") IS NOT NULL AND TRIM(i."SERIM1") != \'\'']
        params: Dict[str, Any] = {"limit": limit, "offset": offset}
        if search:
            s = f"%{search.strip()}%"
            conditions.append('(TRIM(i."SERIM1") ILIKE :s OR TRIM(i."ITNIM1") ILIKE :s OR TRIM(p."TN1PM1") ILIKE :s)')
            params["s"] = s
        where_clause = " AND ".join(conditions)

        sql = text(f"""
            SELECT 
                TRIM(i."SERIM1") AS frame_no,
                TRIM(i."ITNIM1") AS item_code,
                TRIM(p."TN1PM1") AS item_name,
                TRIM(i."COLIM1") AS color_code,
                TRIM(i."WHSIM1") AS warehouse,
                COALESCE(i."QT1IM1", 0) AS on_hand_qty,
                COALESCE(i."CT1IM1", 0) AS unit_cost,
                (COALESCE(i."QT1IM1", 0) * COALESCE(i."CT1IM1", 0)) AS total_amount
            FROM iszdta."BIKIM1" i
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(i."ITNIM1") = TRIM(p."ITNPM1")
            WHERE {where_clause}
            ORDER BY i."SERIM1" ASC
            LIMIT :limit OFFSET :offset
        """)
        rows = db.execute(sql, params).mappings().fetchall()
        items = []
        for r in rows:
            it = dict(r)
            it["on_hand_qty"] = float(it["on_hand_qty"])
            it["unit_cost"] = float(it["unit_cost"])
            it["total_amount"] = float(it["total_amount"])
            items.append(it)
        return {"type": "chassis", "total": len(items), "items": items}

    else:
        # Default: items view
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
