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
from app.utils.unit_conversion import (
    effective_cvt,
    to_minor_qty,
    add_dual_qty,
    split_dual_cost,
    calc_level2_unit,
)

router = APIRouter()


def _get_item_cvt(db: Session, item_code: str) -> int:
    clean = (item_code or "").strip()
    if not clean:
        return 1
    val = db.execute(
        text('SELECT GREATEST(1, COALESCE("CVTPM1", 1)) FROM iszdta."BIKPM1" WHERE UPPER(TRIM("ITNPM1")) = UPPER(:itn) LIMIT 1'),
        {"itn": clean},
    ).scalar()
    return effective_cvt(val)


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
             OR TRIM(o3."PRDOM3") ILIKE :s 
             OR TRIM(p."TN1PM1") ILIKE :s)
        """)
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f"""
        SELECT COUNT(*) 
        FROM iszdta."BIKOM3" o3
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(o3."VNOOM3") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(o3."PRDOM3") = TRIM(p."ITNPM1")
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
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(o3."PRDOM3") = TRIM(p."ITNPM1")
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
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(o3."PRDOM3") = TRIM(p."ITNPM1")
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


# ══════════════════════════════════════════════════════════════════════════════
# ─── APM110: บันทึกและพิมพ์ใบสั่งซื้อ ไม่อ้างใบขอเสนอซื้อ (AS/400 Blueprint) ──
# ══════════════════════════════════════════════════════════════════════════════

class APM110ItemSchema(BaseModel):
    seq_no: int = 1
    item_code: str
    item_name: Optional[str] = ""
    qty1: float = 0.0
    qty2: float = 0.0
    qr1: Optional[float] = None
    qr2: Optional[float] = None
    is_locked: Optional[bool] = False
    unit_cost1: float = 0.0
    unit_cost2: float = 0.0
    amount: float = 0.0
    status: str = "A"
    branch_code: Optional[str] = ""
    dept_code: Optional[str] = ""
    frame_no: Optional[str] = ""
    engine_no: Optional[str] = ""
    color_code: Optional[str] = ""
    note: Optional[str] = ""


class APM110OrderCreate(BaseModel):
    po_type: str = "N"  # Y = Car (501), N = Other (502)
    trans_month: str = "09/26"
    doc_code: str = "502"
    company_code: str = "99"
    branch_code: str = "00"
    order_no: Optional[int] = None
    existing_order_no: Optional[int] = None
    vendor_code: str
    dept_code: str = "01"
    order_date: str  # DD/MM/YY
    order_type: str = "P"
    req_no: Optional[str] = ""
    credit_term: int = 0
    due_date: Optional[str] = ""
    customer_code: Optional[str] = ""
    customer_name: Optional[str] = ""
    invoice_no: Optional[str] = ""
    invoice_date: Optional[str] = ""
    warehouse_code: str = "GD1"
    ship_to_company: str = "99"
    ship_to_branch: str = "00"
    vat_flag: str = "Y"
    currency_code: str = "BHT"
    exchange_rate: float = 1.0
    area_code: Optional[str] = ""
    sub_area_code: Optional[str] = ""
    changwat_code: Optional[str] = ""
    desc1: Optional[str] = ""
    desc2: Optional[str] = ""
    desc3: Optional[str] = ""
    print_lang: str = "1"  # 1 = Thai, 2 = English
    is_edit: bool = False
    items: List[APM110ItemSchema] = []
    total_amount: float = 0.0
    vat_amount: float = 0.0
    net_amount: float = 0.0


def parse_dmy_to_yymmdd(dmy_str: Optional[str]) -> int:
    """Convert DD/MM/YY string to AS/400 YYMMDD integer (e.g. '22/09/26' -> 260922)"""
    if not dmy_str:
        return 0
    clean = dmy_str.strip().replace("/", "").replace("-", "")
    if len(clean) == 6:
        dd, mm, yy = clean[0:2], clean[2:4], clean[4:6]
        return int(f"{yy}{mm}{dd}")
    elif len(clean) == 8:
        # DDMMYYYY or YYYYMMDD
        if int(clean[0:2]) > 31:  # YYYYMMDD
            yy, mm, dd = clean[2:4], clean[4:6], clean[6:8]
            return int(f"{yy}{mm}{dd}")
        else:  # DDMMYYYY
            dd, mm, yyyy = clean[0:2], clean[2:4], clean[4:8]
            yy = yyyy[2:4]
            return int(f"{yy}{mm}{dd}")
    return 0


def format_yymmdd_to_dmy(val: Optional[int]) -> str:
    """Convert AS/400 YYMMDD numeric to 'DD/MM/YY'"""
    if not val or val == 0:
        return ""
    s = str(int(val)).zfill(6)
    yy, mm, dd = s[0:2], s[2:4], s[4:6]
    return f"{dd}/{mm}/{yy}"


@router.get("/apm110/lookups")
def get_apm110_lookups(db: Session = Depends(get_db)):
    """
    Get Master Data Lookups for APM110 (Companies, Branches, Departments, Currencies, Colors, Warehouses)
    """
    # 1. Companies (CIDCDE = 'CM')
    sql_cm = text("""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name
        FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'CM' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
        ORDER BY "CNOCDE"
    """)
    companies = [dict(r) for r in db.execute(sql_cm).mappings().fetchall()]

    # 2. Branches (CIDCDE = 'BN')
    sql_bn = text("""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name
        FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'BN' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
        ORDER BY "CNOCDE"
    """)
    branches_raw = db.execute(sql_bn).mappings().fetchall()
    branches = []
    for b in branches_raw:
        code = b["code"]
        # In AS/400 BIKCDE, Branch codes are 4 chars (e.g. '9900' -> company '99', branch '00')
        cmp_part = code[0:2] if len(code) >= 4 else "99"
        brn_part = code[2:4] if len(code) >= 4 else code
        branches.append({
            "code": brn_part,
            "full_code": code,
            "company_code": cmp_part,
            "branch_code": brn_part,
            "name": b["name"]
        })

    # 3. Departments (CIDCDE = 'DP')
    sql_dp = text("""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name
        FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'DP' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
        ORDER BY "CNOCDE"
    """)
    departments = [dict(r) for r in db.execute(sql_dp).mappings().fetchall()]

    # 4. Currencies (CIDCDE = 'CU')
    sql_cu = text("""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name, COALESCE("VA2CDE", 1.0) AS rate
        FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'CU' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
        ORDER BY "CNOCDE"
    """)
    currencies = [dict(r) for r in db.execute(sql_cu).mappings().fetchall()]

    # 5. Colors (CIDCDE = 'IC')
    sql_ic = text("""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name
        FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'IC' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
        ORDER BY "CNOCDE"
    """)
    colors = [dict(r) for r in db.execute(sql_ic).mappings().fetchall()]

    # 6. Warehouses
    warehouses = [
        {"code": "GD1", "name": "คลังสินค้าทั่วไป GD1"},
        {"code": "W00", "name": "คลังกลางสำนักงานใหญ่ W00"},
        {"code": "W01", "name": "คลังอะไหล่ศูนย์บริการ W01"},
        {"code": "W02", "name": "คลังสีและตัวถัง W02"},
    ]

    # 7. Document Types (CIDCDE = 'DC' and CNOCDE LIKE '50%') from BIKCDE
    sql_dc = text("""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name
        FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'DC' AND "CNOCDE" LIKE '50%' AND "STSCDE" = 'A' AND "CNOCDE" != '500'
        ORDER BY "CNOCDE" ASC
    """)
    doc_types = [dict(r) for r in db.execute(sql_dc).mappings().fetchall()]

    return {
        "companies": companies,
        "branches": branches,
        "departments": departments,
        "currencies": currencies,
        "colors": colors,
        "warehouses": warehouses,
        "doc_types": doc_types,
    }


@router.get("/apm110/next-po-number")
def get_apm110_next_po_number(
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    doc_code: str = Query("502"),
    trans_month: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """
    Generate next PO Number from BIKNB1 (GENVOU logic) with collision prevention
    """
    now = datetime.now()
    month_val = now.month
    year_val = now.year % 100
    if isinstance(trans_month, str) and trans_month.strip():
        tm = trans_month.strip()
        if "/" in tm:
            parts = tm.split("/")
            if len(parts) >= 3:
                try:
                    month_val = int(parts[1])
                    year_val = int(parts[2])
                except Exception:
                    pass
            elif len(parts) == 2:
                try:
                    month_val = int(parts[0])
                    year_val = int(parts[1])
                except Exception:
                    pass
        elif len(tm) == 6:
            try:
                year_val = int(tm[0:2])
                month_val = int(tm[2:4])
            except Exception:
                pass
        elif len(tm) == 4:
            try:
                month_val = int(tm[0:2])
                year_val = int(tm[2:4])
            except Exception:
                pass

    col_name = f"N{str(month_val).zfill(2)}NB1"

    # Query BIKNB1
    sql_nb1 = text(f"""
        SELECT "{col_name}" AS current_num
        FROM iszdta."BIKNB1"
        WHERE TRIM("CMPNB1") = :cmp
          AND TRIM("BRNNB1") = :brn
          AND TRIM("DCDNB1") = :dcd
          AND "YARNB1" = :yar
        LIMIT 1
    """)
    row = db.execute(sql_nb1, {
        "cmp": company_code.strip(),
        "brn": branch_code.strip(),
        "dcd": doc_code.strip(),
        "yar": year_val,
    }).mappings().fetchone()

    next_num = 90001
    if row and row["current_num"] is not None:
        curr = int(row["current_num"])
        next_num = curr + 1
    else:
        # Fallback to max in BIKOT3
        sql_max = text("""
            SELECT COALESCE(MAX("ORDOT3"), 90000) + 1 AS next_val
            FROM iszdta."BIKOT3"
            WHERE TRIM("DCDOT3") = :dcd
        """)
        val = db.execute(sql_max, {"dcd": doc_code.strip()}).scalar()
        if val:
            next_num = int(val)

    # Collision check: ensure next_num is not already present in BIKOM3 or BIKOT3
    for _ in range(1000):
        exists_chk = db.execute(text("""
            SELECT 1 FROM iszdta."BIKOT3"
            WHERE TRIM("CMPOT3") = :cmp AND TRIM("BRNOT3") = :brn AND "YAROT3" = :yar AND TRIM("DCDOT3") = :dcd AND "ORDOT3" = :ord
            UNION
            SELECT 1 FROM iszdta."BIKOM3"
            WHERE TRIM("CMPOM3") = :cmp AND TRIM("BRNOM3") = :brn AND "YAROM3" = :yar AND TRIM("DCDOM3") = :dcd AND "ORDOM3" = :ord
            LIMIT 1
        """), {
            "cmp": company_code.strip(),
            "brn": branch_code.strip(),
            "yar": year_val,
            "dcd": doc_code.strip(),
            "ord": next_num
        }).scalar()
        if not exists_chk:
            break
        next_num += 1

    return {"po_number": next_num, "next_po_number": next_num}


@router.get("/apm110/vendors")
def search_apm110_vendors(
    search: Optional[str] = Query(None),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    """
    Search Vendors for APM110 (BIKVM1)
    """
    where_cond = 'WHERE TRIM("VNOVM1") IS NOT NULL AND TRIM("VNOVM1") != \'\''
    lim = int(limit) if str(type(limit)).find("Query") == -1 else 50
    params: Dict[str, Any] = {"lim": lim}

    if isinstance(search, str) and search.strip():
        s = f"%{search.strip()}%"
        where_cond += ' AND (TRIM("VNOVM1") ILIKE :s OR TRIM("TNMVM1") ILIKE :s OR TRIM("ENMVM1") ILIKE :s)'
        params["s"] = s

    sql = text(f"""
        SELECT 
            TRIM("VNOVM1") AS vendor_code,
            TRIM("TNMVM1") AS vendor_name_th,
            TRIM("ENMVM1") AS vendor_name_en,
            TRIM("TA1VM1") AS address1,
            TRIM("TA2VM1") AS address2,
            TRIM("AREVM1") AS area_code,
            TRIM("SUBVM1") AS sub_area_code,
            TRIM("AMPVM1") AS changwat_code,
            TRIM("OTPVM1") AS order_type,
            TRIM(COALESCE("CPSVM1", '')) AS contact_person
        FROM iszdta."BIKVM1"
        {where_cond}
        ORDER BY TRIM("VNOVM1") ASC
        LIMIT :lim
    """)
    rows = db.execute(sql, params).mappings().fetchall()
    return [dict(r) for r in rows]


@router.get("/apm110/vendor-info")
def get_apm110_vendor_info(
    vendor_code: str = Query(...),
    company_code: str = Query("99"),
    dept_code: str = Query("01"),
    db: Session = Depends(get_db),
):
    """
    Get Detailed Vendor Info for APM110 SCRN02/SCRN03 confirmation:
    Retrieves Tax ID from BIKVM3, Head/Branch from BIKCDE (CQ), Address from BIKVM1, and Terms from BIKYM3.
    """
    vno = vendor_code.strip()
    sql = text("""
        SELECT 
            TRIM(v."VNOVM1") AS vendor_code,
            TRIM(v."TNMVM1") AS vendor_name_th,
            TRIM(v."ENMVM1") AS vendor_name_en,
            TRIM(v."TA1VM1") AS address1,
            TRIM(v."TA2VM1") AS address2,
            TRIM(v."AREVM1") AS area_code,
            TRIM(v."SUBVM1") AS sub_area_code,
            TRIM(v."AMPVM1") AS changwat_code,
            TRIM(v."OTPVM1") AS order_type,
            TRIM(COALESCE(v."CPSVM1", '')) AS contact_person,
            TRIM(vm3."TAXVM3") AS tax_id,
            TRIM(vm3."TTXVM3") AS tax_suffix,
            TRIM(cq."TNMCDE") AS branch_head_name
        FROM iszdta."BIKVM1" v
        LEFT JOIN iszdta."BIKVM3" vm3 ON TRIM(vm3."VNOVM3") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKCDE" cq ON cq."CIDCDE" = 'CQ' AND TRIM(cq."CNOCDE") = TRIM(v."AMPVM1")
        WHERE TRIM(v."VNOVM1") = :vno
           OR UPPER(TRIM(v."VNOVM1")) = UPPER(:vno)
           OR TRIM(v."VNOVM1") = LPAD(:vno, 5, '0')
           OR LPAD(TRIM(v."VNOVM1"), 5, '0') = LPAD(:vno, 5, '0')
        ORDER BY CASE WHEN TRIM(v."VNOVM1") = :vno THEN 1 ELSE 2 END
        LIMIT 1
    """)
    row = db.execute(sql, {"vno": vno}).mappings().fetchone()
    if not row:
        raise HTTPException(status_code=404, detail=f"ไม่พบข้อมูลผู้ขายรหัส {vno} ในระบบ")

    d = dict(row)
    branch_name = d.get("branch_head_name") or ("สำนักงานใหญ่" if d.get("changwat_code") == "00" else "สำนักงานใหญ่")
    tax_id = d.get("tax_id") or ""
    full_tax_branch = f"{branch_name} / {tax_id}" if tax_id else branch_name

    # Default department logic from AS/400 (30001, 30014, 74194, 30028 -> 01)
    default_dept = "01" if vno in ["30001", "30014", "74194", "30028"] else (dept_code or "01")

    # Terms from BIKYM3
    acc_key = f"{company_code.strip()}{default_dept.strip()}"
    credit_term = 30
    try:
        sql_terms = text("""
            SELECT "CRTYM3" AS credit_term
            FROM iszdta."BIKYM3"
            WHERE (TRIM("VNOYM3") = :vno OR UPPER(TRIM("VNOYM3")) = UPPER(:vno) OR TRIM("VNOYM3") = LPAD(:vno, 5, '0'))
              AND (TRIM("ACCYM3") = :acc OR TRIM("ACCYM3") = :cmp || '00' OR TRIM("ACCYM3") LIKE :cmp || '%')
            LIMIT 1
        """)
        term_row = db.execute(sql_terms, {"vno": vno, "acc": acc_key, "cmp": company_code.strip()}).mappings().fetchone()
        if term_row and term_row["credit_term"]:
            credit_term = int(term_row["credit_term"])
    except Exception:
        credit_term = 30

    d["full_tax_branch_line"] = full_tax_branch
    d["default_dept"] = default_dept
    d["credit_term"] = credit_term
    d["order_type"] = d.get("order_type") or "P"
    return d


@router.get("/apm110/customers")
def search_apm110_customers(
    search: Optional[str] = Query(None),
    customer_group: Optional[str] = Query("ALL"),
    limit: int = Query(100, ge=1, le=500),
    db: Session = Depends(get_db),
):
    """
    Search Customers for APM110 Customer Code field (บุคคลธรรมดา = BIKMAS, นิติบุคคล = BIKCM1)
    """
    from app.api.shared.customer_master import fetch_master_customers

    lim = int(limit) if str(type(limit)).find("Query") == -1 else 100
    rows, _ = fetch_master_customers(
        db,
        search=search if isinstance(search, str) else None,
        customer_group=customer_group if isinstance(customer_group, str) else "ALL",
        limit=lim,
        offset=0,
        include_credit=False,
    )
    return [
        {
            "customer_code": r["customer_code"],
            "customer_code_formatted": r["customer_code_formatted"],
            "customer_group": r["customer_group"],
            "customer_group_label": r["customer_group_label"],
            "customer_name": r["customer_name"],
        }
        for r in rows
    ]


@router.get("/apm110/products")
def search_apm110_products(
    po_type: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    pre_vat: bool = Query(False),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    """
    Search Products for APM110 / APM150 (BIKPM1) filtered by po_type:
    - Y (Car): ITCPM1 IN ('1', '2', '3', '4', '5', '6', '7')
    - N (Other): ITCPM1 NOT IN ('1', '2', '3', '4', '5', '6', '7') or NULL
    When pre_vat=True (used by APM150), cost1 returns the pre-VAT stock unit value
    from BIKIM1 (CT1IM1 / QT1IM1) or BIKIT1, matching ICQ110C and AS/400 APM150.
    """
    where_cond = 'WHERE TRIM(p."ITNPM1") IS NOT NULL AND TRIM(p."ITNPM1") != \'\''
    lim = int(limit) if str(type(limit)).find("Query") == -1 else 50
    is_pre_vat = bool(pre_vat) if str(type(pre_vat)).find("Query") == -1 else False
    params: Dict[str, Any] = {"lim": lim}

    if po_type and po_type.strip().upper() == "Y":
        where_cond += ' AND TRIM(p."ITCPM1") IN (\'1\', \'2\', \'3\', \'4\', \'5\', \'6\', \'7\')'
    elif po_type and po_type.strip().upper() == "N":
        where_cond += ' AND (TRIM(p."ITCPM1") NOT IN (\'1\', \'2\', \'3\', \'4\', \'5\', \'6\', \'7\') OR p."ITCPM1" IS NULL)'

    if isinstance(search, str) and search.strip():
        s = f"%{search.strip()}%"
        where_cond += ' AND (TRIM(p."ITNPM1") ILIKE :s OR TRIM(p."TN1PM1") ILIKE :s OR TRIM(p."EN1PM1") ILIKE :s)'
        params["s"] = s

    sql = text(f"""
        SELECT * FROM (
            SELECT 
                TRIM(p."ITNPM1") AS product_code,
                TRIM(p."TN1PM1") AS name_th,
                TRIM(p."EN1PM1") AS name_en,
                TRIM(p."ITCPM1") AS item_type,
                COALESCE(TRIM(itc."TNMCDE"), '') AS item_type_name,
                TRIM(p."UT1PM1") AS unit1,
                TRIM(p."UT2PM1") AS unit2,
                GREATEST(1, COALESCE(p."CVTPM1", 1)) AS conv_qty,
                COALESCE(p."UC1PM1", 0) AS cost1,
                COALESCE(
                    (SELECT ROUND(im."CT1IM1" / COALESCE(NULLIF(im."QT1IM1", 0), NULLIF(im."AQ1IM1", 0), 1), 2)
                     FROM iszdta."BIKIM1" im
                     WHERE TRIM(im."ITNIM1") = TRIM(p."ITNPM1")
                       AND COALESCE(TRIM(im."STSIM1"), 'A') != 'I'
                       AND COALESCE(im."CT1IM1", 0) > 0
                       AND (COALESCE(im."QT1IM1", 0) > 0 OR COALESCE(im."AQ1IM1", 0) > 0)
                     ORDER BY CASE WHEN COALESCE(im."QT1IM1", 0) > 0 THEN 0 ELSE 1 END, im."CT1IM1" DESC
                     LIMIT 1),
                    (SELECT ROUND(it1."CT1IT1" / COALESCE(NULLIF(it1."QT1IT1", 0), 1), 2)
                     FROM iszdta."BIKIT1" it1
                     WHERE TRIM(it1."ITNIT1") = TRIM(p."ITNPM1")
                       AND COALESCE(TRIM(it1."STSIT1"), 'A') != 'I'
                       AND TRIM(it1."DCDIT1") IN ('611', '614', '602')
                       AND COALESCE(it1."QT1IT1", 0) > 0
                       AND COALESCE(it1."CT1IT1", 0) > 0
                     ORDER BY it1."IDTIT1" DESC, it1."DNOIT1" DESC
                     LIMIT 1),
                    (SELECT ROUND(
                        (CASE
                            WHEN TRIM(COALESCE(pt1."VATPT1", 'Y')) = 'I'
                            THEN CASE
                                WHEN COALESCE(pt1."VAMPT1", 0) > 0 AND pt1."AT1PT1" > pt1."VAMPT1"
                                THEN pt1."AT1PT1" - pt1."VAMPT1"
                                ELSE pt1."AT1PT1" / 1.07
                            END
                            ELSE pt1."AT1PT1"
                        END) / COALESCE(NULLIF(pt1."QR1PT1", 0), 1), 2)
                     FROM iszdta."BIKPT1" pt1
                     WHERE TRIM(pt1."PRDPT1") = TRIM(p."ITNPM1")
                       AND COALESCE(TRIM(pt1."STSPT1"), 'A') != 'I'
                       AND COALESCE(pt1."QR1PT1", 0) > 0
                       AND COALESCE(pt1."AT1PT1", 0) > 0
                     ORDER BY pt1."DODPT1" DESC, pt1."DNOPT1" DESC
                     LIMIT 1),
                    CASE
                        WHEN TRIM(p."ITCPM1") IN ('1', '2', '3', '4', '5', '6', '7')
                        THEN ROUND(COALESCE(p."UC1PM1", 0) / 1.07, 2)
                        ELSE ROUND(COALESCE(p."UC1PM1", 0), 2)
                    END
                ) AS cost1_before_vat,
                COALESCE(p."UC2PM1", 0) AS cost2,
                COALESCE(p."UP1PM1", 0) AS price1,
                COALESCE(p."UP2PM1", 0) AS price2,
                TRIM(p."WHSPM1") AS default_warehouse
            FROM iszdta."BIKPM1" p
            LEFT JOIN iszdta."BIKCDE" itc ON itc."CIDCDE" = 'IT' AND TRIM(itc."CNOCDE") = TRIM(p."ITCPM1")
            {where_cond}
            UNION ALL
            SELECT
                'OX-' || TRIM(ac."AGPAC1") || TRIM(ac."ASGAC1") || TRIM(ac."ATPAC1") || TRIM(ac."ARNAC1") AS product_code,
                TRIM(ac."TNMAC1") AS name_th,
                TRIM(COALESCE(ac."ENMAC1", '')) AS name_en,
                'X' AS item_type,
                'ค่าใช้จ่าย/บัญชี' AS item_type_name,
                'รายการ' AS unit1,
                '' AS unit2,
                1 AS conv_qty,
                0 AS cost1,
                0 AS cost1_before_vat,
                0 AS cost2,
                0 AS price1,
                0 AS price2,
                'W00' AS default_warehouse
            FROM iszdta."GSKAC1" ac
            WHERE COALESCE(:po_type_flag, 'N') != 'Y'
              AND TRIM(ac."CMPAC1") = '99'
              AND TRIM(ac."STSAC1") != 'I'
              AND TRIM(ac."AGPAC1") IN ('9', '0', '1', '5')
              AND (
                  :has_search = 0
                  OR ('OX-' || TRIM(ac."AGPAC1") || TRIM(ac."ASGAC1") || TRIM(ac."ATPAC1") || TRIM(ac."ARNAC1")) ILIKE :s_val
                  OR ('MK-' || TRIM(ac."AGPAC1") || TRIM(ac."ASGAC1") || TRIM(ac."ATPAC1") || TRIM(ac."ARNAC1")) ILIKE :s_val
                  OR ('SX-' || TRIM(ac."AGPAC1") || TRIM(ac."ASGAC1") || TRIM(ac."ATPAC1") || TRIM(ac."ARNAC1")) ILIKE :s_val
                  OR (TRIM(ac."AGPAC1") || TRIM(ac."ASGAC1") || TRIM(ac."ATPAC1") || TRIM(ac."ARNAC1")) ILIKE :s_val
                  OR TRIM(ac."TNMAC1") ILIKE :s_val
              )
        ) combined
        ORDER BY CASE WHEN combined.item_type = 'X' THEN 1 ELSE 0 END, combined.product_code ASC
        LIMIT :lim
    """)
    params["po_type_flag"] = (po_type or "N").strip().upper()
    params["has_search"] = 1 if (isinstance(search, str) and search.strip()) else 0
    params["s_val"] = f"%{search.strip()}%" if (isinstance(search, str) and search.strip()) else "%"
    rows = db.execute(sql, params).mappings().fetchall()
    result = []
    for r in rows:
        d = dict(r)
        cvt = effective_cvt(d.get("conv_qty"))
        d["conv_qty"] = cvt
        c1 = round(float(d["cost1_before_vat"]) if is_pre_vat else float(d["cost1"]), 2)
        c2 = round(float(d.get("cost2") or 0), 3)
        if cvt > 1 and c1 > 0 and c2 == 0:
            c2 = calc_level2_unit(c1, cvt)
        elif cvt <= 1:
            c2 = 0.0
        p1 = round(float(d.get("price1") or 0), 2)
        p2 = round(float(d.get("price2") or 0), 3)
        if cvt > 1 and p1 > 0 and p2 == 0:
            p2 = calc_level2_unit(p1, cvt)
        d["cost1"] = c1
        d["cost1_before_vat"] = float(d["cost1_before_vat"])
        d["cost2"] = c2
        d["price1"] = p1
        d["price2"] = p2
        result.append(d)
    return result


@router.get("/apm110/orders")
def list_apm110_orders(
    company_code: Optional[str] = Query(None),
    branch_code: Optional[str] = Query(None),
    dept_code: Optional[str] = Query(None),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    doc_code: Optional[str] = Query(None),
    order_type: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    po_status: Optional[str] = Query(None),
    action_mode: Optional[str] = Query(None),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Purchase Orders for APM110 Main Screen (Deduplicated Header per Order).
    Guarantees 1 Order = 1 Row in the list table.
    """
    lim = int(limit) if str(type(limit)).find("Query") == -1 else 100
    off = int(offset) if str(type(offset)).find("Query") == -1 else 0

    cte_query = """
        WITH order_headers AS (
            SELECT 
                ot3."ORDOT3" AS order_no,
                MAX(ot3."ODTOT3") AS order_date,
                MAX(ot3."SDTOT3") AS delivery_date,
                TRIM(ot3."DCDOT3") AS doc_code,
                TRIM(ot3."CMPOT3") AS company_code,
                TRIM(ot3."BRNOT3") AS branch_code,
                TRIM(MAX(ot3."DEPOT3")) AS dept_code,
                TRIM(MAX(ot3."VNOOT3")) AS vendor_code,
                TRIM(MAX(ot3."TWHOT3")) AS warehouse_code,
                TRIM(MAX(ot3."ORTOT3")) AS order_type,
                MAX(ot3."CRTOT3") AS credit_term,
                MAX(ot3."YAROT3") AS fiscal_year,
                TRIM(MAX(ot3."RECOT3")) AS vat_flag,
                TRIM(MAX(ot3."DS1OT3")) AS remark,
                COALESCE(
                    NULLIF((SELECT SUM(COALESCE(om."QO1OM3", 0)) FROM iszdta."BIKOM3" om WHERE om."ORDOM3" = ot3."ORDOT3" AND TRIM(om."DCDOM3") = TRIM(ot3."DCDOT3") AND TRIM(om."CMPOM3") = TRIM(ot3."CMPOT3") AND TRIM(om."BRNOM3") = TRIM(ot3."BRNOT3") AND COALESCE(om."STSOM3", 'A') = 'A'), 0),
                    MAX(COALESCE(ot3."QO1OT3", 0))
                ) AS total_qty,
                CASE
                    WHEN COALESCE((SELECT COUNT(*) FROM iszdta."BIKOM3" om WHERE om."ORDOM3" = ot3."ORDOT3" AND TRIM(om."DCDOM3") = TRIM(ot3."DCDOT3") AND TRIM(om."CMPOM3") = TRIM(ot3."CMPOT3") AND TRIM(om."BRNOM3") = TRIM(ot3."BRNOT3") AND COALESCE(om."STSOM3", 'A') = 'A'), 0) > 0
                    THEN (SELECT SUM(COALESCE(om."QO1OM3", 1) * COALESCE(om."UC1OM3", 0)) FROM iszdta."BIKOM3" om WHERE om."ORDOM3" = ot3."ORDOT3" AND TRIM(om."DCDOM3") = TRIM(ot3."DCDOT3") AND TRIM(om."CMPOM3") = TRIM(ot3."CMPOT3") AND TRIM(om."BRNOM3") = TRIM(ot3."BRNOT3") AND COALESCE(om."STSOM3", 'A') = 'A')
                    WHEN (SELECT COUNT(*) FROM iszdta."BIKOM3" om WHERE om."ORDOM3" = ot3."ORDOT3" AND TRIM(om."DCDOM3") = TRIM(ot3."DCDOT3") AND TRIM(om."CMPOM3") = TRIM(ot3."CMPOT3") AND TRIM(om."BRNOM3") = TRIM(ot3."BRNOT3")) > 0
                    THEN COALESCE((SELECT SUM(COALESCE(om."QO1OM3", 1) * COALESCE(om."UC1OM3", 0)) FROM iszdta."BIKOM3" om WHERE om."ORDOM3" = ot3."ORDOT3" AND TRIM(om."DCDOM3") = TRIM(ot3."DCDOT3") AND TRIM(om."CMPOM3") = TRIM(ot3."CMPOT3") AND TRIM(om."BRNOM3") = TRIM(ot3."BRNOT3")), 0)
                    ELSE MAX(COALESCE(ot3."UC1OT3", 0))
                END AS total_amount,
                CASE 
                    WHEN COUNT(CASE WHEN COALESCE(ot3."STSOT3", 'A') = 'A' THEN 1 END) = 0 
                         AND COALESCE((SELECT COUNT(*) FROM iszdta."BIKOM3" om WHERE om."ORDOM3" = ot3."ORDOT3" AND TRIM(om."DCDOM3") = TRIM(ot3."DCDOT3") AND TRIM(om."CMPOM3") = TRIM(ot3."CMPOT3") AND TRIM(om."BRNOM3") = TRIM(ot3."BRNOT3") AND COALESCE(om."STSOM3", 'A') = 'A'), 0) = 0
                    THEN 'I'
                    ELSE 'A'
                END AS status,
                CASE
                    WHEN (SELECT COUNT(*) FROM iszdta."BIKOM3" om WHERE om."ORDOM3" = ot3."ORDOT3" AND TRIM(om."DCDOM3") = TRIM(ot3."DCDOT3") AND TRIM(om."CMPOM3") = TRIM(ot3."CMPOT3") AND TRIM(om."BRNOM3") = TRIM(ot3."BRNOT3")) = 0 THEN 'RECEIVED'
                    WHEN EXISTS (
                        SELECT 1 FROM iszdta."BIKOM3" om 
                        WHERE om."ORDOM3" = ot3."ORDOT3" 
                          AND TRIM(om."DCDOM3") = TRIM(ot3."DCDOT3")
                          AND TRIM(om."CMPOM3") = TRIM(ot3."CMPOT3")
                          AND TRIM(om."BRNOM3") = TRIM(ot3."BRNOT3")
                          AND (COALESCE(om."QO1OM3", 0) != COALESCE(om."QR1OM3", 0) 
                            OR COALESCE(om."QO2OM3", 0) != COALESCE(om."QR2OM3", 0))
                    ) THEN 'RECEIVED'
                    ELSE 'OUTSTANDING'
                END AS po_status,
                CASE
                    WHEN (SELECT COUNT(*) FROM iszdta."BIKOM3" om WHERE om."ORDOM3" = ot3."ORDOT3" AND TRIM(om."DCDOM3") = TRIM(ot3."DCDOT3") AND TRIM(om."CMPOM3") = TRIM(ot3."CMPOT3") AND TRIM(om."BRNOM3") = TRIM(ot3."BRNOT3")) = 0 THEN false
                    WHEN EXISTS (
                        SELECT 1 FROM iszdta."BIKOM3" om 
                        WHERE om."ORDOM3" = ot3."ORDOT3" 
                          AND TRIM(om."DCDOM3") = TRIM(ot3."DCDOT3")
                          AND TRIM(om."CMPOM3") = TRIM(ot3."CMPOT3")
                          AND TRIM(om."BRNOM3") = TRIM(ot3."BRNOT3")
                          AND (COALESCE(om."QO1OM3", 0) != COALESCE(om."QR1OM3", 0) 
                            OR COALESCE(om."QO2OM3", 0) != COALESCE(om."QR2OM3", 0))
                    ) THEN false
                    WHEN COUNT(CASE WHEN COALESCE(ot3."STSOT3", 'A') = 'A' THEN 1 END) = 0 THEN false
                    ELSE true
                END AS is_cancellable,
                CASE
                    WHEN COUNT(CASE WHEN COALESCE(ot3."STSOT3", 'A') = 'A' THEN 1 END) = 0
                         AND COALESCE((SELECT COUNT(*) FROM iszdta."BIKOM3" om WHERE om."ORDOM3" = ot3."ORDOT3" AND TRIM(om."DCDOM3") = TRIM(ot3."DCDOT3") AND TRIM(om."CMPOM3") = TRIM(ot3."CMPOT3") AND TRIM(om."BRNOM3") = TRIM(ot3."BRNOT3") AND COALESCE(om."STSOM3", 'A') = 'A'), 0) = 0
                    THEN false
                    WHEN EXISTS (
                        SELECT 1 FROM iszdta."BIKOM3" om
                        WHERE om."ORDOM3" = ot3."ORDOT3"
                          AND TRIM(om."DCDOM3") = TRIM(ot3."DCDOT3")
                          AND TRIM(om."CMPOM3") = TRIM(ot3."CMPOT3")
                          AND TRIM(om."BRNOM3") = TRIM(ot3."BRNOT3")
                          AND COALESCE(om."STSOM3", 'A') = 'A'
                          AND COALESCE(om."QO1OM3", 0) = COALESCE(om."QR1OM3", 0)
                          AND COALESCE(om."QO2OM3", 0) = COALESCE(om."QR2OM3", 0)
                    ) THEN true
                    ELSE false
                END AS is_editable
            FROM iszdta."BIKOT3" ot3
            GROUP BY ot3."CMPOT3", ot3."BRNOT3", ot3."DCDOT3", ot3."ORDOT3"
        )
    """

    conditions = ["1=1"]
    params: Dict[str, Any] = {"lim": lim, "off": off}

    if isinstance(company_code, str) and company_code.strip() and company_code.strip() != "ALL":
        conditions.append('oh.company_code = :cmp')
        params["cmp"] = company_code.strip()

    if isinstance(branch_code, str) and branch_code.strip() and branch_code.strip() != "ALL":
        conditions.append('oh.branch_code = :brn')
        params["brn"] = branch_code.strip()

    if isinstance(dept_code, str) and dept_code.strip() and dept_code.strip() != "ALL":
        conditions.append('oh.dept_code = :dep')
        params["dep"] = dept_code.strip()

    if isinstance(date_from, str) and date_from.strip():
        df_val = parse_dmy_to_yymmdd(date_from.strip())
        if df_val > 0:
            conditions.append('oh.order_date >= :df')
            params["df"] = df_val

    if isinstance(date_to, str) and date_to.strip():
        dt_val = parse_dmy_to_yymmdd(date_to.strip())
        if dt_val > 0:
            conditions.append('oh.order_date <= :dt')
            params["dt"] = dt_val

    if isinstance(doc_code, str) and doc_code.strip() and doc_code.strip() != "ALL":
        conditions.append('oh.doc_code = :dcd')
        params["dcd"] = doc_code.strip()

    if isinstance(order_type, str) and order_type.strip() and order_type.strip() != "ALL":
        ot_val = order_type.strip().upper()
        if ot_val == "Y":
            conditions.append('(oh.doc_code = \'501\' OR oh.order_type = \'Y\')')
        elif ot_val == "N":
            conditions.append('(oh.doc_code != \'501\')')

    if isinstance(status, str) and status.strip():
        conditions.append('oh.status = :st')
        params["st"] = status.strip().upper()

    if isinstance(action_mode, str) and action_mode.strip():
        am_val = action_mode.strip().upper()
        if am_val == "CANCEL":
            conditions.append('oh.is_cancellable = true')
            conditions.append("oh.status = 'A'")

    if isinstance(po_status, str) and po_status.strip() and po_status.strip().upper() != "ALL":
        ps_val = po_status.strip().upper()
        if ps_val in ("OUTSTANDING", "RECEIVED"):
            conditions.append('oh.po_status = :ps')
            params["ps"] = ps_val

    if isinstance(search, str) and search.strip():
        s = f"%{search.strip()}%"
        conditions.append('''
            (CAST(oh.order_no AS TEXT) ILIKE :s 
             OR LPAD(CAST(oh.order_no AS TEXT), 6, '0') ILIKE :s
             OR oh.vendor_code ILIKE :s 
             OR TRIM(v."TNMVM1") ILIKE :s 
             OR oh.dept_code ILIKE :s 
             OR oh.remark ILIKE :s
             OR EXISTS (SELECT 1 FROM iszdta."BIKOM3" om3 WHERE om3."ORDOM3" = oh.order_no AND TRIM(om3."DCDOM3") = oh.doc_code AND TRIM(om3."CMPOM3") = oh.company_code AND TRIM(om3."BRNOM3") = oh.branch_code AND (TRIM(om3."PRDOM3") ILIKE :s OR TRIM(om3."NTEOM3") ILIKE :s))
            )
        ''')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f"""
        {cte_query}
        SELECT COUNT(*), COALESCE(SUM(oh.total_amount), 0) AS grand_total
        FROM order_headers oh
        LEFT JOIN iszdta."BIKVM1" v ON oh.vendor_code = TRIM(v."VNOVM1")
        WHERE {where_clause}
    """)
    count_row = db.execute(sql_count, params).mappings().fetchone()
    total = int(count_row["count"] or 0) if count_row else 0
    total_val = float(count_row["grand_total"] or 0.0) if count_row else 0.0

    sql = text(f"""
        {cte_query}
        SELECT 
            oh.status,
            oh.po_status,
            oh.is_cancellable,
            oh.is_editable,
            oh.fiscal_year,
            oh.company_code,
            oh.branch_code,
            oh.doc_code,
            oh.order_no,
            oh.order_date,
            oh.delivery_date,
            oh.dept_code,
            TRIM(dp."TNMCDE") AS dept_name,
            oh.vendor_code,
            TRIM(v."TNMVM1") AS vendor_name,
            oh.warehouse_code,
            oh.credit_term,
            oh.total_qty,
            oh.total_amount,
            oh.vat_flag,
            oh.remark,
            (SELECT TRIM(om3."PRDOM3") FROM iszdta."BIKOM3" om3 WHERE om3."ORDOM3" = oh.order_no AND TRIM(om3."DCDOM3") = oh.doc_code AND TRIM(om3."CMPOM3") = oh.company_code AND TRIM(om3."BRNOM3") = oh.branch_code ORDER BY om3."SEQOM3" ASC LIMIT 1) AS first_item_code,
            (SELECT COUNT(*) FROM iszdta."BIKOM3" om3 WHERE om3."ORDOM3" = oh.order_no AND TRIM(om3."DCDOM3") = oh.doc_code AND TRIM(om3."CMPOM3") = oh.company_code AND TRIM(om3."BRNOM3") = oh.branch_code) AS item_count
        FROM order_headers oh
        LEFT JOIN iszdta."BIKVM1" v ON oh.vendor_code = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKCDE" dp ON dp."CIDCDE" = 'DP' AND TRIM(dp."CNOCDE") = oh.dept_code
        WHERE {where_clause}
        ORDER BY oh.order_date DESC, oh.order_no DESC, oh.doc_code ASC
        LIMIT :lim OFFSET :off
    """)
    rows = db.execute(sql, params).mappings().fetchall()

    items = []
    for r in rows:
        d = dict(r)
        d["order_date_formatted"] = format_yymmdd_to_dmy(d.get("order_date"))
        d["delivery_date_formatted"] = format_yymmdd_to_dmy(d.get("delivery_date"))
        gross_amount = float(d.get("total_amount") or 0.0)
        d["is_cancellable"] = bool(d.get("is_cancellable"))
        d["is_editable"] = bool(d.get("is_editable"))
        d["total_qty"] = int(d.get("total_qty") or 0)
        d["item_count"] = int(d.get("item_count") or 0)
        d["credit_term"] = int(d.get("credit_term") or 0)
        d["vendor_name"] = d.get("vendor_name") or d.get("remark") or f"Vendor {d.get('vendor_code')}"
        d["dept_name"] = d.get("dept_name") or f"แผนก {d.get('dept_code')}"

        # Calculate Before VAT & After VAT
        vat_f = (d.get("vat_flag") or "E").strip().upper()
        if vat_f == "I":
            # รวมใน: gross amount includes 7% VAT -> extract VAT
            vat_amt = round(gross_amount * 7.0 / 107.0, 2)
            before_vat = round(gross_amount - vat_amt, 2)
            after_vat = gross_amount
        elif vat_f == "N":
            # ยกเว้นภาษี
            vat_amt = 0.0
            before_vat = gross_amount
            after_vat = gross_amount
        else:
            # แยกนอก (E) หรือ default: gross amount is before VAT -> add 7% VAT
            vat_amt = round(gross_amount * 0.07, 2)
            before_vat = gross_amount
            after_vat = round(gross_amount + vat_amt, 2)

        d["amount_before_vat"] = before_vat
        d["amount_after_vat"] = after_vat
        d["vat_amount"] = vat_amt
        d["total_amount"] = before_vat
        doc = (d.get("doc_code") or "").strip()
        if doc == "501":
            d["po_type_name"] = "ใบสั่งซื้อ (รถยนต์)"
            d["po_type_code"] = "Y"
        elif doc == "502":
            d["po_type_name"] = "ใบสั่งซื้อ (ทั่วไป)"
            d["po_type_code"] = "N"
        elif doc == "503":
            d["po_type_name"] = "การติดตั้งของแถม"
            d["po_type_code"] = "N"
        elif doc == "504":
            d["po_type_name"] = "แคมเปญ TIS"
            d["po_type_code"] = "N"
        else:
            d["po_type_name"] = f"เอกสาร {doc}" if doc else "ทั่วไป"
            d["po_type_code"] = "N"
        items.append(d)

    return {
        "total": total,
        "total_amount_sum": round(total_val, 2),
        "items": items,
        "limit": limit,
        "offset": offset,
    }


@router.get("/apm110/orders/{order_no}")
def get_apm110_order_detail(
    order_no: int,
    doc_code: Optional[str] = Query(None),
    company_code: Optional[str] = Query(None),
    branch_code: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """
    Get Full Purchase Order Details and Line Items (BIKOT3 + BIKOM3)
    """
    hdr_conds = ['ot3."ORDOT3" = :ord']
    hdr_params: Dict[str, Any] = {"ord": order_no}
    if isinstance(doc_code, str) and doc_code.strip() and doc_code.strip() != "ALL":
        hdr_conds.append('TRIM(ot3."DCDOT3") = :dcd')
        hdr_params["dcd"] = doc_code.strip()
    if isinstance(company_code, str) and company_code.strip() and company_code.strip() != "ALL":
        hdr_conds.append('TRIM(ot3."CMPOT3") = :cmp')
        hdr_params["cmp"] = company_code.strip()
    if isinstance(branch_code, str) and branch_code.strip() and branch_code.strip() != "ALL":
        hdr_conds.append('TRIM(ot3."BRNOT3") = :brn')
        hdr_params["brn"] = branch_code.strip()

    hdr_where = " AND ".join(hdr_conds)
    sql_hdr = text(f"""
        SELECT 
            ot3.*,
            TRIM(v."TNMVM1") AS vendor_name,
            TRIM(v."ENMVM1") AS vendor_name_en,
            TRIM(v."TA1VM1") AS vendor_address1,
            TRIM(v."TA2VM1") AS vendor_address2,
            TRIM(dp."TNMCDE") AS dept_name,
            TRIM(cmp."TNMCDE") AS company_name,
            TRIM(brn."TNMCDE") AS branch_name
        FROM iszdta."BIKOT3" ot3
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(ot3."VNOOT3") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKCDE" dp ON dp."CIDCDE" = 'DP' AND TRIM(dp."CNOCDE") = TRIM(ot3."DEPOT3")
        LEFT JOIN iszdta."BIKCDE" cmp ON cmp."CIDCDE" = 'CM' AND TRIM(cmp."CNOCDE") = TRIM(ot3."CMPOT3")
        LEFT JOIN iszdta."BIKCDE" brn ON brn."CIDCDE" = 'BN' AND TRIM(brn."CNOCDE") = CONCAT(TRIM(ot3."CMPOT3"), TRIM(ot3."BRNOT3"))
        WHERE {hdr_where}
        ORDER BY ot3."ODTOT3" DESC
        LIMIT 1
    """)
    hdr = db.execute(sql_hdr, hdr_params).mappings().fetchone()
    if not hdr:
        raise HTTPException(status_code=404, detail=f"ไม่พบใบสั่งซื้อ #{order_no}")

    d_hdr = dict(hdr)
    d_hdr["order_no"] = d_hdr.get("ORDOT3")
    d_hdr["order_date_formatted"] = format_yymmdd_to_dmy(d_hdr.get("ODTOT3"))
    d_hdr["doc_code"] = (d_hdr.get("DCDOT3") or "").strip()
    d_hdr["company_code"] = (d_hdr.get("CMPOT3") or "").strip()
    d_hdr["branch_code"] = (d_hdr.get("BRNOT3") or "").strip()
    d_hdr["dept_code"] = (d_hdr.get("DEPOT3") or "").strip()
    d_hdr["vendor_code"] = (d_hdr.get("VNOOT3") or "").strip()
    d_hdr["warehouse_code"] = (d_hdr.get("TWHOT3") or "").strip()
    d_hdr["area_code"] = (d_hdr.get("AREOT3") or "").strip()
    d_hdr["sub_area_code"] = (d_hdr.get("SUBOT3") or "").strip()
    d_hdr["changwat_code"] = (d_hdr.get("AMPOT3") or "").strip()
    d_hdr["order_type"] = (d_hdr.get("ORTOT3") or "P").strip()
    d_hdr["credit_term"] = int(d_hdr.get("CRTOT3") or 0)
    d_hdr["req_no"] = (d_hdr.get("PPOOT3") or "").strip()
    d_hdr["customer_code"] = (d_hdr.get("CNOOT3") or "").strip()
    d_hdr["invoice_no"] = (d_hdr.get("LCOT3") or "").strip()
    d_hdr["invoice_date_formatted"] = format_yymmdd_to_dmy(d_hdr.get("SDTOT3"))
    d_hdr["delivery_date_formatted"] = format_yymmdd_to_dmy(d_hdr.get("DDTOT3"))
    d_hdr["ship_to_company"] = (d_hdr.get("STOOT3") or "99").strip()
    d_hdr["ship_to_branch"] = (d_hdr.get("SBNOT3") or "00").strip()
    d_hdr["currency_code"] = (d_hdr.get("CYTOT3") or "BHT").strip()
    d_hdr["exchange_rate"] = float(d_hdr.get("CYROT3") or 1.0)
    d_hdr["desc1"] = (d_hdr.get("DS1OT3") or "").strip()
    d_hdr["desc2"] = (d_hdr.get("DS2OT3") or "").strip()
    d_hdr["desc3"] = (d_hdr.get("DS3OT3") or "").strip()
    d_hdr["vat_flag"] = (d_hdr.get("RECOT3") or "Y").strip()
    d_hdr["status"] = (d_hdr.get("STSOT3") or "A").strip()

    # Fallback vendor details from desc1/desc2/desc3 if vendor not found in BIKVM1
    if not d_hdr.get("vendor_name"):
        d_hdr["vendor_name"] = d_hdr["desc1"]
    if not d_hdr.get("vendor_address1"):
        d_hdr["vendor_address1"] = d_hdr["desc2"]
    if not d_hdr.get("vendor_address2"):
        d_hdr["vendor_address2"] = d_hdr["desc3"]

    # Look up customer name if CNOOT3 is present
    cust_code = d_hdr["customer_code"]
    cust_name = ""
    if cust_code:
        sql_c = text('SELECT TRIM("TNMCM1") FROM iszdta."BIKCM1" WHERE TRIM("CNOCM1") = :c LIMIT 1')
        c_val = db.execute(sql_c, {"c": cust_code}).scalar()
        if c_val:
            cust_name = c_val.strip()
    d_hdr["customer_name"] = cust_name

    line_params = {
        "ord": order_no,
        "dcd": d_hdr["doc_code"],
        "cmp": d_hdr["company_code"],
        "brn": d_hdr["branch_code"],
    }

    # Check if lines exist in BIKOM3 first (line items table), fallback to BIKOT3
    has_om3 = db.execute(
        text('SELECT COUNT(*) FROM iszdta."BIKOM3" WHERE "ORDOM3" = :ord AND TRIM("DCDOM3") = :dcd AND TRIM("CMPOM3") = :cmp AND TRIM("BRNOM3") = :brn'),
        line_params
    ).scalar() or 0

    if has_om3 > 0:
        sql_lines = text("""
            SELECT 
                TRIM(om3."PRDOM3") AS item_code,
                COALESCE(NULLIF(TRIM(om3."NTEOM3"), ''), '') AS note,
                COALESCE(TRIM(p."TN1PM1"), TRIM(p."EN1PM1"), '') AS item_name,
                GREATEST(1, COALESCE(p."CVTPM1", 1)) AS conv_qty,
                TRIM(COALESCE(p."UT1PM1", '')) AS unit1,
                TRIM(COALESCE(p."UT2PM1", '')) AS unit2,
                COALESCE(om3."QO1OM3", 1) AS qty1,
                COALESCE(om3."QO2OM3", 0) AS qty2,
                COALESCE(om3."QR1OM3", 0) AS qr1,
                COALESCE(om3."QR2OM3", 0) AS qr2,
                COALESCE(om3."UC1OM3", 0) AS unit_cost1,
                COALESCE(om3."UC2OM3", 0) AS unit_cost2,
                TRIM(om3."STYOM3") AS frame_no,
                TRIM(om3."SEROM3") AS engine_no,
                TRIM(om3."COLOM3") AS color_code,
                COALESCE(om3."SEQOM3", 1) AS seq_no,
                COALESCE(om3."STSOM3", 'A') AS status
            FROM iszdta."BIKOM3" om3
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(p."ITNPM1") = TRIM(om3."PRDOM3")
            WHERE om3."ORDOM3" = :ord
              AND TRIM(om3."DCDOM3") = :dcd
              AND TRIM(om3."CMPOM3") = :cmp
              AND TRIM(om3."BRNOM3") = :brn
            ORDER BY om3."SEQOM3" ASC
        """)
    else:
        sql_lines = text("""
            SELECT 
                TRIM(ot3."PRDOT3") AS item_code,
                COALESCE(NULLIF(TRIM(ot3."NTEOT3"), ''), '') AS note,
                COALESCE(TRIM(p."TN1PM1"), TRIM(p."EN1PM1"), '') AS item_name,
                GREATEST(1, COALESCE(p."CVTPM1", 1)) AS conv_qty,
                TRIM(COALESCE(p."UT1PM1", '')) AS unit1,
                TRIM(COALESCE(p."UT2PM1", '')) AS unit2,
                COALESCE(ot3."QO1OT3", 1) AS qty1,
                COALESCE(ot3."QO2OT3", 0) AS qty2,
                COALESCE(ot3."QR1OT3", 0) AS qr1,
                COALESCE(ot3."QR2OT3", 0) AS qr2,
                COALESCE(ot3."UC1OT3", 0) AS unit_cost1,
                COALESCE(ot3."UC2OT3", 0) AS unit_cost2,
                TRIM(ot3."STYOT3") AS frame_no,
                TRIM(ot3."SEROT3") AS engine_no,
                TRIM(ot3."COLOT3") AS color_code,
                COALESCE(ot3."SEQOT3", 1) AS seq_no,
                COALESCE(ot3."STSOT3", 'A') AS status
            FROM iszdta."BIKOT3" ot3
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(p."ITNPM1") = TRIM(ot3."PRDOT3")
            WHERE ot3."ORDOT3" = :ord
              AND TRIM(ot3."DCDOT3") = :dcd
              AND TRIM(ot3."CMPOT3") = :cmp
              AND TRIM(ot3."BRNOT3") = :brn
            ORDER BY ot3."SEQOT3" ASC
        """)

    lines_raw = db.execute(sql_lines, line_params).mappings().fetchall()
    lines = []
    for r in lines_raw:
        item = dict(r)
        q1 = float(item.get("qty1") or 0.0)
        q2 = float(item.get("qty2") or 0.0)
        qr1 = float(item.get("qr1") if item.get("qr1") is not None else 0.0)
        qr2 = float(item.get("qr2") if item.get("qr2") is not None else 0.0)
        u1 = float(item.get("unit_cost1") or 0.0)
        u2 = float(item.get("unit_cost2") or 0.0)
        amt = round((q1 * u1) + (q2 * u2), 2)
        st = (item.get("status") or "A").strip().upper()
        # A line is locked (non-editable) when QO1 != QR1 OR QO2 != QR2 (partially or fully received, per AS/400 APM110)
        is_locked = (q1 != qr1) or (q2 != qr2)
        lines.append({
            "seq_no": int(item.get("seq_no") or 1),
            "item_code": (item.get("item_code") or "").strip(),
            "item_name": (item.get("item_name") or "").strip(),
            "note": (item.get("note") or "").strip(),
            "color_code": (item.get("color_code") or "").strip(),
            "frame_no": (item.get("frame_no") or "").strip(),
            "engine_no": (item.get("engine_no") or "").strip(),
            "qty1": q1,
            "qty2": q2,
            "qr1": qr1,
            "qr2": qr2,
            "conv_qty": effective_cvt(item.get("conv_qty")),
            "unit1": (item.get("unit1") or "").strip(),
            "unit2": (item.get("unit2") or "").strip(),
            "is_locked": is_locked,
            "unit_cost1": u1,
            "unit_cost2": u2,
            "amount": amt,
            "status": st,
            "branch_code": d_hdr.get("branch_code") or "00",
            "dept_code": d_hdr.get("dept_code") or "01",
        })

    d_hdr["all_lines_locked"] = bool(lines and all(l["is_locked"] for l in lines))
    if lines:
        has_diff = any((float(l.get("qty1") or 0.0) != float(l.get("qr1") or 0.0) or float(l.get("qty2") or 0.0) != float(l.get("qr2") or 0.0)) for l in lines)
        d_hdr["is_cancellable"] = bool(d_hdr.get("status") != "I" and not has_diff)
    else:
        d_hdr["is_cancellable"] = False

    return {
        "header": d_hdr,
        "lines": lines,
    }


@router.post("/apm110/orders")
def create_apm110_order(req: APM110OrderCreate, db: Session = Depends(get_db)):
    """
    Create or Update Purchase Order Header (BIKOT3) & Line Items (BIKOM3), and update BIKNB1
    """
    # 1. Determine or validate PO Number
    po_num = req.order_no or req.existing_order_no
    if req.is_edit and (not po_num or po_num <= 0):
        raise HTTPException(status_code=400, detail="กรุณาระบุเลขที่ใบสั่งซื้อสำหรับการแก้ไข")

    now = datetime.now()
    month_val = now.month
    year_val = now.year % 100
    if req.trans_month and "/" in req.trans_month:
        parts = req.trans_month.split("/")
        try:
            month_val = int(parts[0])
            year_val = int(parts[1])
        except Exception:
            pass

    col_name = f"N{str(month_val).zfill(2)}NB1"

    if not req.is_edit and (not po_num or po_num <= 0):
        # Generate next from BIKNB1
        sql_nb1 = text(f"""
            SELECT "{col_name}" AS current_num
            FROM iszdta."BIKNB1"
            WHERE TRIM("CMPNB1") = :cmp
              AND TRIM("BRNNB1") = :brn
              AND TRIM("DCDNB1") = :dcd
              AND "YARNB1" = :yar
            LIMIT 1
        """)
        row = db.execute(sql_nb1, {
            "cmp": req.company_code.strip(),
            "brn": req.branch_code.strip(),
            "dcd": req.doc_code.strip(),
            "yar": year_val,
        }).mappings().fetchone()

        if row and row["current_num"] is not None:
            po_num = int(row["current_num"]) + 1
        else:
            sql_max = text("""
                SELECT COALESCE(MAX("ORDOT3"), 90000) + 1 AS next_val
                FROM iszdta."BIKOT3"
                WHERE TRIM("DCDOT3") = :dcd
            """)
            po_num = int(db.execute(sql_max, {"dcd": req.doc_code.strip()}).scalar() or 90001)

    # If creating a new order, ensure po_num does not collide with existing BIKOM3 or BIKOT3
    if not req.is_edit and po_num and po_num > 0:
        for _ in range(1000):
            exists_chk = db.execute(text("""
                SELECT 1 FROM iszdta."BIKOT3"
                WHERE TRIM("CMPOT3") = :cmp AND TRIM("BRNOT3") = :brn AND "YAROT3" = :yar AND TRIM("DCDOT3") = :dcd AND "ORDOT3" = :ord
                UNION
                SELECT 1 FROM iszdta."BIKOM3"
                WHERE TRIM("CMPOM3") = :cmp AND TRIM("BRNOM3") = :brn AND "YAROM3" = :yar AND TRIM("DCDOM3") = :dcd AND "ORDOM3" = :ord
                LIMIT 1
            """), {
                "cmp": (req.company_code or "").strip(),
                "brn": (req.branch_code or "").strip(),
                "yar": year_val,
                "dcd": (req.doc_code or "").strip(),
                "ord": po_num
            }).scalar()
            if not exists_chk:
                break
            po_num += 1

    order_date_num = parse_dmy_to_yymmdd(req.order_date)
    invoice_date_num = parse_dmy_to_yymmdd(req.invoice_date)
    active_items = [item for item in req.items if (item.status or "A").strip().upper() != "I"]
    total_qty = sum(item.qty1 for item in active_items)
    total_qty2 = sum(item.qty2 for item in active_items)
    
    total_amount = req.total_amount
    if not total_amount or total_amount <= 0:
        total_amount = sum(item.amount if item.amount > 0 else (item.qty1 * item.unit_cost1 + item.qty2 * item.unit_cost2) for item in active_items)

    first_item = req.items[0] if req.items else None
    clean_prd = (first_item.item_code.strip() if first_item else "")[:20]
    clean_col = (first_item.color_code.strip() if (first_item and first_item.color_code) else "")[:4]
    clean_sty = (first_item.frame_no.strip() if (first_item and first_item.frame_no) else "")[:20]
    clean_ser = (first_item.engine_no.strip() if (first_item and first_item.engine_no) else "")[:20]
    clean_nte = (first_item.note.strip() if (first_item and first_item.note) else "")[:25]
    clean_amt2 = float(first_item.unit_cost2) if (first_item and first_item.unit_cost2) else 0.0

    # Clean and safely truncate header fields to prevent StringDataRightTruncation
    clean_cmp = (req.company_code or "").strip()[:2]
    clean_brn = (req.branch_code or "").strip()[:2]
    clean_dcd = (req.doc_code or "").strip()[:3]
    clean_dep = (req.dept_code or "").strip()[:2]
    clean_vno = (req.vendor_code or "").strip()[:5]
    clean_cur = (req.currency_code or "").strip()[:3]
    clean_twh = (req.warehouse_code or "").strip()[:3]
    clean_sto = (req.ship_to_company or "").strip()[:2]
    clean_sbn = (req.ship_to_branch or "").strip()[:2]
    clean_ort = (req.order_type or "").strip()[:1]
    clean_are = (req.area_code or "").strip()[:1]
    clean_sub = (req.sub_area_code or "").strip()[:1]
    clean_amp = (req.changwat_code or "00").strip()[:2]
    clean_lc  = (req.invoice_no or "").strip()[:14]
    clean_cno = (req.customer_code or "").strip()[:7]
    clean_rec = (req.vat_flag or "Y").strip()[:1]

    # AS/400 DESC1#, DESC2#, DESC3# - strictly max 30 chars each
    desc_raw_parts = [p.strip() for p in f"{req.desc1 or ''}\n{req.desc2 or ''}\n{req.desc3 or ''}".split("\n") if p.strip()]
    desc_chunks = []
    for part in desc_raw_parts:
        while part and len(desc_chunks) < 3:
            desc_chunks.append(part[:30])
            part = part[30:].strip()
    clean_ds1 = (desc_chunks[0] if len(desc_chunks) > 0 else "")[:30]
    clean_ds2 = (desc_chunks[1] if len(desc_chunks) > 1 else "")[:30]
    clean_ds3 = (desc_chunks[2] if len(desc_chunks) > 2 else "")[:30]

    # Determine overall status: if all items are 'I', order is 'I', otherwise 'A'
    all_cancelled = bool(req.items and all((it.status or "A").strip().upper() == "I" for it in req.items))
    header_status = "I" if all_cancelled else "A"

    try:
        if req.is_edit and po_num:
            # Update existing BIKOT3 scoped by (ORDOT3, DCDOT3, CMPOT3, BRNOT3)
            # In AS/400 APM110, QO1 and QR1 (and QO2 and QR2) must be written together when unreceived
            sql_upd_ot3 = text("""
                UPDATE iszdta."BIKOT3"
                SET "STSOT3" = :sts, "ODTOT3" = :odt, "DEPOT3" = :dep, "VNOOT3" = :vno, "CRTOT3" = :crt,
                    "QO1OT3" = :qty, "QO2OT3" = :qty2, "QR1OT3" = :qty, "QR2OT3" = :qty2,
                    "UC1OT3" = :amt, "UC2OT3" = :amt2, "CYTOT3" = :cur, "CYROT3" = :exg,
                    "TWHOT3" = :twh, "STOOT3" = :sto, "SBNOT3" = :sbn, "ORTOT3" = :ort,
                    "AREOT3" = :are, "SUBOT3" = :sub, "AMPOT3" = :amp, "LCOT3" = :lc,
                    "SDTOT3" = :sdt, "CNOOT3" = :cno, "RECOT3" = :rec,
                    "DS1OT3" = :ds1, "DS2OT3" = :ds2, "DS3OT3" = :ds3,
                    "PRDOT3" = :prd, "COLOT3" = :col, "STYOT3" = :sty, "SEROT3" = :ser,
                    "NTEOT3" = :nte
                WHERE "ORDOT3" = :ord
                  AND TRIM("DCDOT3") = :dcd
                  AND TRIM("CMPOT3") = :cmp
                  AND TRIM("BRNOT3") = :brn
            """)
            db.execute(sql_upd_ot3, {
                "ord": po_num, "dcd": clean_dcd, "cmp": clean_cmp, "brn": clean_brn,
                "sts": header_status, "odt": order_date_num, "dep": clean_dep,
                "vno": clean_vno, "crt": req.credit_term, "qty": total_qty, "qty2": total_qty2,
                "amt": total_amount, "amt2": clean_amt2, "cur": clean_cur, "exg": req.exchange_rate,
                "twh": clean_twh, "sto": clean_sto, "sbn": clean_sbn, "ort": clean_ort,
                "are": clean_are, "sub": clean_sub,
                "amp": clean_amp, "lc": clean_lc,
                "sdt": invoice_date_num, "cno": clean_cno,
                "rec": clean_rec,
                "ds1": clean_ds1, "ds2": clean_ds2, "ds3": clean_ds3,
                "prd": clean_prd, "col": clean_col, "sty": clean_sty, "ser": clean_ser, "nte": clean_nte
            })
            # Delete old lines in BIKOM3 to replace (scoped by ORDOM3, DCDOM3, CMPOM3, BRNOM3)
            db.execute(
                text('DELETE FROM iszdta."BIKOM3" WHERE "ORDOM3" = :ord AND TRIM("DCDOM3") = :dcd AND TRIM("CMPOM3") = :cmp AND TRIM("BRNOM3") = :brn'),
                {"ord": po_num, "dcd": clean_dcd, "cmp": clean_cmp, "brn": clean_brn}
            )
        else:
            # Insert BIKOT3 Header
            sql_ins_ot3 = text("""
                INSERT INTO iszdta."BIKOT3" (
                    "STSOT3", "YAROT3", "CMPOT3", "BRNOT3", "DCDOT3", "ORDOT3", "SEQOT3",
                    "ODTOT3", "DEPOT3", "VNOOT3", "CRTOT3", "QO1OT3", "QO2OT3", "QR1OT3", "QR2OT3", "UC1OT3", "UC2OT3",
                    "CYTOT3", "CYROT3", "TWHOT3", "STOOT3", "SBNOT3", "ORTOT3",
                    "AREOT3", "SUBOT3", "AMPOT3", "LCOT3", "SDTOT3", "CNOOT3", "RECOT3",
                    "PRDOT3", "COLOT3", "STYOT3", "SEROT3", "NTEOT3",
                    "PRTOT3", "USROT3", "DS1OT3", "DS2OT3", "DS3OT3"
                ) VALUES (
                    :sts, :yar, :cmp, :brn, :dcd, :ord, 1,
                    :odt, :dep, :vno, :crt, :qty, :qty2, :qty, :qty2, :amt, :amt2,
                    :cur, :exg, :twh, :sto, :sbn, :ort,
                    :are, :sub, :amp, :lc, :sdt, :cno, :rec,
                    :prd, :col, :sty, :ser, :nte,
                    'Y', 'ADMIN', :ds1, :ds2, :ds3
                )
            """)
            db.execute(sql_ins_ot3, {
                "sts": header_status, "yar": year_val, "cmp": clean_cmp, "brn": clean_brn, "dcd": clean_dcd, "ord": po_num, "odt": order_date_num,
                "dep": clean_dep, "vno": clean_vno, "crt": req.credit_term,
                "qty": total_qty, "qty2": total_qty2, "amt": total_amount, "amt2": clean_amt2, "cur": clean_cur,
                "exg": req.exchange_rate, "twh": clean_twh,
                "sto": clean_sto, "sbn": clean_sbn,
                "ort": clean_ort,
                "are": clean_are, "sub": clean_sub,
                "amp": clean_amp, "lc": clean_lc,
                "sdt": invoice_date_num, "cno": clean_cno,
                "rec": clean_rec,
                "ds1": clean_ds1, "ds2": clean_ds2, "ds3": clean_ds3,
                "prd": clean_prd, "col": clean_col, "sty": clean_sty, "ser": clean_ser, "nte": clean_nte
            })

        # Insert BIKOM3 Items
        sql_ins_om3 = text("""
            INSERT INTO iszdta."BIKOM3" (
                "STSOM3", "YAROM3", "CMPOM3", "BRNOM3", "DCDOM3", "ORDOM3", "SEQOM3",
                "ODTOM3", "DEPOM3", "VNOOM3", "CRTOM3", "PRCOM3", "PRDOM3",
                "COLOM3", "STYOM3", "SEROM3", "QO1OM3", "QR1OM3", "QO2OM3", "QR2OM3", "UC1OM3",
                "UC2OM3", "CYTOM3", "CYROM3", "TWHOM3", "NTEOM3", "ORTOM3",
                "AREOM3", "SUBOM3", "AMPOM3", "LCOM3", "SDTOM3", "CNOOM3", "RECOM3",
                "DS1OM3", "DS2OM3", "DS3OM3"
            ) VALUES (
                :sts, :yar, :cmp, :brn, :dcd, :ord, :seq,
                :odt, :dep, :vno, :crt, :prc, :prd,
                :col, :sty, :ser, :q1, :qr1, :q2, :qr2, :u1,
                :u2, :cur, :exg, :twh, :nte, :ort,
                :are, :sub, :amp, :lc, :sdt, :cno, :rec,
                :ds1, :ds2, :ds3
            )
        """)

        for idx, item in enumerate(req.items, start=1):
            item_brn = (item.branch_code.strip() if item.branch_code else clean_brn)[:2]
            item_dep = (item.dept_code.strip() if item.dept_code else clean_dep)[:2]
            item_sts = (item.status or "A").strip().upper()[:1]
            if item_sts not in ("A", "I"):
                item_sts = "A"
            is_locked_line = bool(
                req.is_edit
                and item.is_locked
                and item.qr1 is not None
                and item.qr2 is not None
            )
            prd_code = (item.item_code or "").strip()[:20]
            cvt = _get_item_cvt(db, prd_code)
            nq1, nq2 = add_dual_qty(0, 0, item.qty1, item.qty2, cvt)
            u1_clean = round(float(item.unit_cost1 or 0.0), 2)
            u2_clean = round(float(item.unit_cost2 or 0.0), 3) if cvt > 1 else 0.0
            if cvt > 1 and u1_clean > 0 and u2_clean == 0:
                u2_clean = calc_level2_unit(u1_clean, cvt)
            qr1_val = float(item.qr1) if is_locked_line else float(nq1)
            qr2_val = float(item.qr2) if is_locked_line else float(nq2)
            db.execute(sql_ins_om3, {
                "sts": item_sts,
                "yar": year_val, "cmp": clean_cmp, "brn": item_brn,
                "dcd": clean_dcd, "ord": po_num,
                "seq": item.seq_no if item.seq_no > 0 else idx,
                "odt": order_date_num, "dep": item_dep, "vno": clean_vno,
                "crt": req.credit_term, "prc": "P", "prd": prd_code,
                "col": (item.color_code.strip() if item.color_code else "")[:4],
                "sty": (item.frame_no.strip() if item.frame_no else "")[:20],
                "ser": (item.engine_no.strip() if item.engine_no else "")[:20],
                "q1": nq1, "qr1": qr1_val, "q2": nq2, "qr2": qr2_val, "u1": u1_clean, "u2": u2_clean,
                "cur": clean_cur, "exg": req.exchange_rate,
                "twh": clean_twh, "nte": (item.note or "").strip()[:25], "ort": clean_ort,
                "are": clean_are, "sub": clean_sub,
                "amp": clean_amp, "lc": clean_lc,
                "sdt": invoice_date_num, "cno": clean_cno,
                "rec": clean_rec,
                "ds1": clean_ds1, "ds2": clean_ds2, "ds3": clean_ds3
            })

        # Update BIKNB1 if new PO
        if not req.is_edit:
            col_name = f"N{str(month_val).zfill(2)}NB1"
            sql_upd_nb1 = text(f"""
                UPDATE iszdta."BIKNB1"
                SET "{col_name}" = :num
                WHERE TRIM("CMPNB1") = :cmp
                  AND TRIM("BRNNB1") = :brn
                  AND TRIM("DCDNB1") = :dcd
                  AND "YARNB1" = :yar
            """)
            db.execute(sql_upd_nb1, {
                "num": po_num,
                "cmp": clean_cmp,
                "brn": clean_brn,
                "dcd": clean_dcd,
                "yar": year_val,
            })

        db.commit()
    except Exception as e:
        db.rollback()
        print(f"Error in create_apm110_order: {e}")
        raise HTTPException(status_code=500, detail=f"เกิดข้อผิดพลาดในการบันทึก: {str(e)}")

    action_msg = "แก้ไข" if req.is_edit else "บันทึก"
    return {
        "success": True,
        "message": f"{action_msg}ใบสั่งซื้อ #{po_num} เรียบร้อยแล้ว",
        "order_no": po_num,
        "total_amount": req.total_amount,
        "item_count": len(req.items),
    }


@router.get("/apm120/orders")
def get_apm120_orders(
    company_code: Optional[str] = Query(None),
    branch_code: Optional[str] = Query(None),
    dept_code: Optional[str] = Query(None),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    doc_code: Optional[str] = Query(None),
    order_type: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    action_mode: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(20, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db)
):
    return list_apm110_orders(
        company_code=company_code,
        branch_code=branch_code,
        dept_code=dept_code,
        date_from=date_from,
        date_to=date_to,
        doc_code=doc_code,
        order_type=order_type,
        status=status,
        action_mode=action_mode,
        search=search,
        limit=limit,
        offset=offset,
        db=db
    )


@router.get("/apm120/orders/{order_no}")
def get_apm120_order_detail(
    order_no: int,
    doc_code: Optional[str] = Query(None),
    company_code: Optional[str] = Query(None),
    branch_code: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return get_apm110_order_detail(
        order_no=order_no,
        doc_code=doc_code,
        company_code=company_code,
        branch_code=branch_code,
        db=db,
    )


@router.post("/apm120/orders/{order_no}/cancel")
@router.put("/apm120/orders/{order_no}/cancel")
@router.put("/apm110/orders/{order_no}/cancel")
def cancel_order_as400(
    order_no: int,
    doc_code: Optional[str] = Query(None),
    company_code: Optional[str] = Query(None),
    branch_code: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """
    Cancel Purchase Order (AS/400 APM120 UPDOT3 & UPDOM3):
    Set STSOT3 = 'I' in BIKOT3 and STSOM3 = 'I' in BIKOM3
    Enforce rule: A PO can only be cancelled if EVERY record in BIKOM3 has QO1OM3 = QR1OM3 and QO2OM3 = QR2OM3
    """
    hdr_conds = ['"ORDOT3" = :ord']
    hdr_params: Dict[str, Any] = {"ord": order_no}
    if isinstance(doc_code, str) and doc_code.strip() and doc_code.strip() != "ALL":
        hdr_conds.append('TRIM("DCDOT3") = :dcd')
        hdr_params["dcd"] = doc_code.strip()
    if isinstance(company_code, str) and company_code.strip() and company_code.strip() != "ALL":
        hdr_conds.append('TRIM("CMPOT3") = :cmp')
        hdr_params["cmp"] = company_code.strip()
    if isinstance(branch_code, str) and branch_code.strip() and branch_code.strip() != "ALL":
        hdr_conds.append('TRIM("BRNOT3") = :brn')
        hdr_params["brn"] = branch_code.strip()

    hdr_where = " AND ".join(hdr_conds)
    hdr = db.execute(
        text(f'SELECT "ORDOT3", "STSOT3", TRIM("DCDOT3") AS dcd, TRIM("CMPOT3") AS cmp, TRIM("BRNOT3") AS brn FROM iszdta."BIKOT3" WHERE {hdr_where} LIMIT 1'),
        hdr_params,
    ).mappings().fetchone()
    if not hdr:
        raise HTTPException(status_code=404, detail=f"ไม่พบใบสั่งซื้อ #{order_no}")

    curr_sts = (hdr.get("STSOT3") or "").strip().upper()
    if curr_sts == "I":
        raise HTTPException(status_code=400, detail=f"ใบสั่งซื้อ #{order_no} ได้ถูกยกเลิกไปแล้ว")

    target_params = {
        "ord": order_no,
        "dcd": hdr["dcd"],
        "cmp": hdr["cmp"],
        "brn": hdr["brn"],
    }

    # AS/400 APM120 rule: Every line in BIKOM3 must have QO1OM3 = QR1OM3 and QO2OM3 = QR2OM3
    received_items = db.execute(text('''
        SELECT "SEQOM3", "PRDOM3", "QO1OM3", "QR1OM3", "QO2OM3", "QR2OM3"
        FROM iszdta."BIKOM3"
        WHERE "ORDOM3" = :ord
          AND TRIM("DCDOM3") = :dcd
          AND TRIM("CMPOM3") = :cmp
          AND TRIM("BRNOM3") = :brn
          AND (COALESCE("QO1OM3", 0) != COALESCE("QR1OM3", 0) 
            OR COALESCE("QO2OM3", 0) != COALESCE("QR2OM3", 0))
    '''), target_params).mappings().fetchall()

    if received_items:
        raise HTTPException(
            status_code=400,
            detail=f"ไม่สามารถยกเลิกใบสั่งซื้อ #{order_no} ได้ เนื่องจากมีการรับสินค้าไปแล้วบางส่วนหรือทั้งหมด (เงื่อนไขการยกเลิกคือทุกรายการต้อง QO1=QR1 และ QO2=QR2)"
        )

    # Verify order has lines in BIKOM3
    lines_count = db.execute(
        text('SELECT COUNT(*) FROM iszdta."BIKOM3" WHERE "ORDOM3" = :ord AND TRIM("DCDOM3") = :dcd AND TRIM("CMPOM3") = :cmp AND TRIM("BRNOM3") = :brn'),
        target_params
    ).scalar() or 0
    if lines_count == 0:
        raise HTTPException(
            status_code=400,
            detail=f"ไม่พบรายการสินค้าของใบสั่งซื้อ #{order_no} ในระบบ จึงไม่สามารถยกเลิกได้"
        )

    db.execute(
        text('UPDATE iszdta."BIKOT3" SET "STSOT3" = \'I\' WHERE "ORDOT3" = :ord AND TRIM("DCDOT3") = :dcd AND TRIM("CMPOT3") = :cmp AND TRIM("BRNOT3") = :brn'),
        target_params
    )
    db.execute(
        text('UPDATE iszdta."BIKOM3" SET "STSOM3" = \'I\' WHERE "ORDOM3" = :ord AND TRIM("DCDOM3") = :dcd AND TRIM("CMPOM3") = :cmp AND TRIM("BRNOM3") = :brn'),
        target_params
    )
    db.commit()

    return {
        "success": True,
        "order_no": order_no,
        "new_status": "I",
        "message": f"ยกเลิกใบสั่งซื้อ #{order_no} เรียบร้อยแล้ว (สถานะ Inactive)"
    }


# ─── 7. APM130: Process Delivery Note / Goods Receipt (BIKOM4 + BIKOM3) ────────

class APM130ReceiptItem(BaseModel):
    seq_no: int = 1
    po_no: int
    po_seq_no: int = 1
    item_code: str
    item_name: Optional[str] = ""
    chassis_no: Optional[str] = ""
    engine_no: Optional[str] = ""
    color_code: Optional[str] = ""
    order_qty: int = 1
    order_qty1: Optional[float] = 1.0
    order_qty2: Optional[float] = 0.0
    already_received_qty: int = 0
    already_received_qty1: Optional[float] = 0.0
    already_received_qty2: Optional[float] = 0.0
    balance_qty: int = 1
    balance_qty1: Optional[float] = 1.0
    balance_qty2: Optional[float] = 0.0
    received_qty: int = 1
    received_qty1: Optional[float] = 1.0
    received_qty2: Optional[float] = 0.0
    unit_cost: float = 0.0
    unit_cost1: Optional[float] = 0.0
    unit_cost2: Optional[float] = 0.0
    discount_pct: float = 0.0
    adjusted_amount: float = 0.0
    warehouse_code: str = "GD1"
    branch_code: Optional[str] = "00"
    dept_code: Optional[str] = "01"
    note: Optional[str] = ""


class APM130ReceiptCreate(BaseModel):
    doc_code: str = "611"  # 611 = Car, 614 = General
    fiscal_period: str = "10/26"
    company_code: str = "99"
    branch_code: str = "00"
    dept_code: str = "01"
    receipt_no: Optional[int] = None
    receipt_date: str  # DD/MM/YY
    vendor_code: str
    delivery_note_no: str  # DNO# (เลขที่ใบส่งของ/ใบกำกับ)
    delivery_date: Optional[str] = ""
    credit_term: int = 30
    due_date: Optional[str] = ""
    remark: Optional[str] = ""
    invoice_amount: float = 0.0
    receipt_amount: float = 0.0
    vat_flag: str = "Y"  # Y, N, I
    vat_type: str = "1"  # 1 = VAT, 2 = Undue, 3 = Ban VAT
    vat_pct: float = 7.0
    vat_amount: float = 0.0
    vat_included: str = "I"  # I = Include, E = Exclude, N = No VAT
    warehouse_code: str = "GD1"
    items: List[APM130ReceiptItem] = []
    gl_entries: Optional[List[Dict[str, Any]]] = None


def _get_next_nb1_number(db: Session, company_code: str, branch_code: str, doc_code: str, date_str: Optional[str]) -> tuple[int, int, int, str]:
    """
    Strictly read next document number from iszdta."BIKNB1" monthly column (N01NB1..N12NB1).
    Rule 2 & 28: Never use SELECT MAX + 1 on transaction tables!
    Returns (next_num, month_val, year_val, col_name).
    """
    clean_date = (date_str or "").strip().replace("/", "").replace("-", "")
    month_val = int(clean_date[2:4]) if len(clean_date) >= 4 and clean_date[2:4].isdigit() else 10
    if month_val < 1 or month_val > 12:
        month_val = 10
    year_val = int(clean_date[4:6]) if len(clean_date) >= 6 and clean_date[4:6].isdigit() else 26
    col_name = f"N{str(month_val).zfill(2)}NB1"

    sql_nb = text(f"""
        SELECT "{col_name}"
        FROM iszdta."BIKNB1"
        WHERE TRIM("CMPNB1") = :cmp 
          AND TRIM("BRNNB1") = :brn 
          AND TRIM("DCDNB1") = :dcd 
          AND "YARNB1" = :yar
        LIMIT 1
    """)
    curr_num = db.execute(sql_nb, {
        "cmp": company_code.strip(),
        "brn": branch_code.strip(),
        "dcd": doc_code.strip(),
        "yar": year_val,
    }).scalar()

    base_num = month_val * 10000
    if curr_num is not None and int(curr_num) >= base_num:
        next_num = int(curr_num) + 1
    elif curr_num is not None and int(curr_num) > 0:
        next_num = int(curr_num) + 1
    else:
        next_num = base_num + 1

    return next_num, month_val, year_val, col_name


@router.get("/apm130/next-receipt-number")
def get_apm130_next_receipt_number(
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    doc_code: str = Query("611"),
    receipt_date: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """
    Generate next Goods Receipt Number (RVNO) strictly from BIKNB1 monthly column (N01NB1-N12NB1).
    """
    rv_num, _, _, _ = _get_next_nb1_number(db, company_code, branch_code, doc_code, receipt_date)
    return {"next_receipt_number": rv_num}


@router.get("/apm130/receipts")
def list_apm130_receipts(
    company_code: Optional[str] = Query("99"),
    branch_code: Optional[str] = Query(None),
    dept_code: Optional[str] = Query(None),
    doc_code: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    rv_status: Optional[str] = Query(None, description="ALL, EDITABLE, LOCKED"),
    action_mode: Optional[str] = Query(None, description="EDIT, REPRINT, CANCEL"),
    search: Optional[str] = Query(None),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    limit: int = Query(15, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Goods Receipts / Delivery Notes from AS/400 BIKOM4, joined with BIKYM1 for CHKVAL editability/cancellability.
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if company_code and company_code != "ALL":
        conditions.append('TRIM(m4."CMPOM4") = :cmp')
        params["cmp"] = company_code.strip()

    if branch_code and branch_code != "ALL":
        conditions.append('TRIM(m4."BRNOM4") = :brn')
        params["brn"] = branch_code.strip()

    if dept_code and dept_code != "ALL":
        conditions.append('TRIM(m4."DEPOM4") = :dep')
        params["dep"] = dept_code.strip()

    if doc_code and doc_code != "ALL":
        conditions.append('TRIM(m4."DCDOM4") = :dcd')
        params["dcd"] = doc_code.strip()

    if status and status != "ALL":
        if status.upper() == "A":
            conditions.append('(m4."STSOM4" IS NULL OR m4."STSOM4" = \'A\')')
        elif status.upper() == "I":
            conditions.append('m4."STSOM4" = \'I\'')

    if date_from:
        d_from_num = parse_dmy_to_yymmdd(date_from)
        if d_from_num > 0:
            conditions.append('m4."DODOM4" >= :d_from')
            params["d_from"] = d_from_num

    if date_to:
        d_to_num = parse_dmy_to_yymmdd(date_to)
        if d_to_num > 0:
            conditions.append('m4."DODOM4" <= :d_to')
            params["d_to"] = d_to_num

    if search:
        s = f"%{search.strip()}%"
        conditions.append("""
            (CAST(m4."DNOOM4" AS TEXT) ILIKE :s
             OR LPAD(CAST(m4."DNOOM4" AS TEXT), 6, '0') ILIKE :s
             OR CAST(m4."RDNOM4" AS TEXT) ILIKE :s
             OR LPAD(CAST(m4."RDNOM4" AS TEXT), 6, '0') ILIKE :s
             OR TRIM(m4."RNOOM4") ILIKE :s
             OR TRIM(m4."VNOOM4") ILIKE :s
             OR TRIM(v."TNMVM1") ILIKE :s
             OR TRIM(m4."PRDOM4") ILIKE :s
             OR TRIM(p."TN1PM1") ILIKE :s
             OR TRIM(m4."SEROM4") ILIKE :s)
        """)
        params["s"] = s

    where_clause = " AND ".join(conditions)

    # Filter conditions on grouped document level (AS/400 CHKVAL logic)
    doc_filter_clauses = ["1=1"]
    if action_mode and action_mode.upper() == "CANCEL":
        doc_filter_clauses.append("doc.is_cancellable = TRUE")
    elif rv_status and rv_status.upper() == "EDITABLE":
        doc_filter_clauses.append("doc.is_editable = TRUE")
    elif rv_status and rv_status.upper() == "LOCKED":
        doc_filter_clauses.append("doc.is_editable = FALSE")

    doc_where_clause = " AND ".join(doc_filter_clauses)

    cte_query = f"""
        WITH raw_lines AS (
            SELECT 
                m4."CMPOM4", m4."BRNOM4", m4."DCDOM4", m4."DNOOM4", m4."SEQOM4",
                m4."DODOM4", m4."DEPOM4", m4."RNOOM4", m4."RDVOM4", m4."SEROM4", m4."VNOOM4",
                m4."CRTOM4", m4."RDCOM4", m4."RDNOM4", m4."RDTOM4", m4."DDTOM4", m4."PRDOM4", m4."COLOM4",
                m4."QO1OM4", m4."QR1OM4", m4."UC1OM4", m4."AC1OM4", m4."TWHOM4", m4."NTEOM4",
                m4."USROM4", m4."STSOM4", m4."YAROM4",
                v."TNMVM1", p."TN1PM1",
                dp."TNMCDE" AS dept_name,
                COALESCE(NULLIF(TRIM(pt1."VTEPT1"), ''), NULLIF(TRIM(m4."VTPOM4"), ''), '1') AS vat_type,
                COALESCE(NULLIF(TRIM(m4."VTPOM4"), ''), (SELECT TRIM(ot."RECOT3") FROM iszdta."BIKOT3" ot WHERE ot."ORDOT3" = m4."RDNOM4" AND TRIM(ot."DCDOT3") = TRIM(m4."RDCOM4") AND TRIM(ot."CMPOT3") = TRIM(m4."CMPOM4") LIMIT 1), 'Y') AS vat_flag,
                COALESCE(m4."AC1OM4", m4."UC1OM4" * m4."QR1OM4", 0) AS line_ac1,
                ROUND(COALESCE(m4."UC1OM4", 0) * COALESCE(m4."QR1OM4", 0), 2) AS line_uc1_total,
                COALESCE(TRIM(pt1."STSPT1"), 'A') AS pt1_status,
                COALESCE(TRIM(pt1."PUPPT1"), 'Y') AS pt1_pup,
                COALESCE(pt1."QR1PT1", m4."QR1OM4", 0) AS rec_qr1,
                COALESCE(pt1."QR2PT1", m4."QR2OM4", 0) AS rec_qr2,
                COALESCE(TRIM(p."STKPM1"), 'N') AS stk_flag,
                GREATEST(1, COALESCE(p."CVTPM1", 1)) AS cvt_qty,
                im."ITNIM1" AS im_exists,
                COALESCE(TRIM(im."STSIM1"), 'A') AS im_status,
                COALESCE(im."QT1IM1", 0) AS im_qt1,
                COALESCE(im."QT2IM1", 0) AS im_qt2,
                COALESCE(TRIM(pv.pv_vup), 'N') AS pv_vup,
                COALESCE(pv.pv_vpr, 0) AS pv_vpr,
                COALESCE(pv.pv_vdn, 0) AS pv_vdn,
                ym.ym_amt,
                ym.ym_bal,
                ym.ym_avb
            FROM iszdta."BIKOM4" m4
            LEFT JOIN iszdta."BIKPT1" pt1 
              ON TRIM(pt1."CMPPT1") = TRIM(m4."CMPOM4") 
             AND TRIM(pt1."BRNPT1") = TRIM(m4."BRNOM4") 
             AND pt1."DNOPT1" = m4."DNOOM4" 
             AND TRIM(pt1."DCDPT1") = TRIM(m4."DCDOM4")
             AND pt1."SEQPT1" = m4."SEQOM4"
            LEFT JOIN iszdta."BIKVM1" v ON TRIM(m4."VNOOM4") = TRIM(v."VNOVM1")
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(m4."PRDOM4") = TRIM(p."ITNPM1")
            LEFT JOIN iszdta."BIKIM1" im
              ON TRIM(im."CMPIM1") = TRIM(m4."CMPOM4")
             AND TRIM(im."ITNIM1") = TRIM(m4."PRDOM4")
             AND TRIM(im."COLIM1") = TRIM(m4."COLOM4")
             AND TRIM(im."SERIM1") = TRIM(m4."SEROM4")
             AND TRIM(im."WHSIM1") = TRIM(m4."TWHOM4")
            LEFT JOIN iszdta."BIKCDE" dp ON TRIM(dp."CIDCDE") = 'DP' AND TRIM(dp."CNOCDE") = TRIM(m4."DEPOM4")
            LEFT JOIN LATERAL (
                SELECT 
                    pv1."VUPPV1" AS pv_vup,
                    pv1."VPRPV1" AS pv_vpr,
                    pv1."VDNPV1" AS pv_vdn
                FROM iszdta."BIKPV1" pv1
                WHERE TRIM(pv1."CMPPV1") = TRIM(m4."CMPOM4")
                  AND TRIM(pv1."VNOPV1") = TRIM(m4."VNOOM4")
                  AND TRIM(pv1."RNOPV1") = TRIM(m4."RNOOM4")
                  AND COALESCE(TRIM(pv1."STSPV1"), 'A') != 'I'
                ORDER BY pv1."RDTPV1" DESC
                LIMIT 1
            ) pv ON TRUE
            LEFT JOIN LATERAL (
                SELECT 
                    COALESCE(y."AMTYM1", 0) AS ym_amt,
                    COALESCE(y."BALYM1", 0) AS ym_bal,
                    COALESCE(y."AVBYM1", 0) AS ym_avb
                FROM iszdta."BIKYM1" y
                WHERE TRIM(y."CMPYM1") = TRIM(m4."CMPOM4")
                  AND TRIM(y."VNOYM1") = TRIM(m4."VNOOM4")
                  AND TRIM(y."DNOYM1") = TRIM(m4."RNOOM4")
                  AND COALESCE(TRIM(y."STSYM1"), 'A') != 'I'
                ORDER BY y."IDTYM1" DESC
                LIMIT 1
            ) ym ON TRUE
            WHERE {where_clause}
        ),
        calculated_lines AS (
            SELECT 
                *,
                CASE 
                    WHEN ABS(line_ac1 - line_uc1_total) > 0.01 AND line_uc1_total > line_ac1 THEN line_ac1
                    WHEN vat_flag = 'I' THEN ROUND(line_ac1 - (line_ac1 * 7.0 / 107.0), 2)
                    WHEN vat_flag = 'N' THEN line_ac1
                    ELSE line_ac1
                END AS line_before_vat,
                CASE 
                    WHEN ABS(line_ac1 - line_uc1_total) > 0.01 AND line_uc1_total > line_ac1 THEN line_uc1_total
                    WHEN vat_flag = 'I' THEN line_ac1
                    WHEN vat_flag = 'N' THEN line_ac1
                    ELSE ROUND(line_ac1 * 1.07, 2)
                END AS line_after_vat
            FROM raw_lines
        ),
        grouped_docs AS (
            SELECT 
                CASE WHEN BOOL_OR(TRIM("STSOM4") = 'I') THEN 'I' ELSE 'A' END AS status,
                MAX("YAROM4") AS fiscal_year,
                TRIM("CMPOM4") AS company_code,
                TRIM("BRNOM4") AS branch_code,
                TRIM("DCDOM4") AS doc_code,
                "DNOOM4" AS receipt_no,
                1 AS seq_no,
                COUNT(*) AS item_count,
                MAX("DODOM4") AS receipt_date,
                MAX("RDVOM4") AS delivery_date,
                MAX("DDTOM4") AS due_date,
                MAX(COALESCE("CRTOM4", 30)) AS credit_term,
                MAX(TRIM("DEPOM4")) AS dept_code,
                COALESCE(MAX(TRIM(dept_name)), MAX(TRIM("DEPOM4"))) AS dept_name,
                MAX(TRIM("RNOOM4")) AS invoice_no,
                MAX(TRIM("SEROM4")) AS chassis_no,
                MAX(TRIM("VNOOM4")) AS vendor_code,
                COALESCE(MAX(TRIM("TNMVM1")), 'ผู้จำหน่าย ' || MAX(TRIM("VNOOM4"))) AS vendor_name,
                MAX(TRIM("RDCOM4")) AS po_doc_code,
                MAX("RDNOM4") AS po_no,
                MAX("RDTOM4") AS po_date,
                MAX(TRIM("PRDOM4")) AS item_code,
                COALESCE(MAX(TRIM("TN1PM1")), MAX(TRIM("PRDOM4"))) AS item_name,
                MAX(TRIM("COLOM4")) AS color_code,
                MAX(TRIM("NTEOM4")) AS remark,
                SUM(COALESCE("QO1OM4", 0)) AS order_qty,
                SUM(COALESCE("QR1OM4", 0)) AS received_qty,
                SUM(GREATEST(0, COALESCE("QO1OM4", 0) - COALESCE("QR1OM4", 0))) AS balance_qty,
                AVG(COALESCE("UC1OM4", 0)) AS unit_cost,
                SUM(line_ac1) AS received_amount,
                SUM(line_before_vat) AS amount_before_vat,
                SUM(line_after_vat) AS amount_after_vat,
                MAX(TRIM("TWHOM4")) AS warehouse_code,
                MAX(TRIM("USROM4")) AS created_by,
                MAX(vat_type) AS vat_type,
                MAX(vat_flag) AS vat_flag,
                CASE 
                    -- ขั้นตั้งต้น: BIKPT1 / BIKOM4 ต้องปกติ ('A') และเป็นใบรับอ้าง PO (PUPPT1 = 'Y')
                    WHEN BOOL_OR(TRIM("STSOM4") = 'I' OR pt1_status = 'I' OR pt1_pup = 'N') THEN FALSE
                    -- เงื่อนไขที่ 1: เบิกอนุมัติจ่าย / ตัดจ่ายแล้วใน BIKYM1 (AMTYM1 ≠ AVBYM1 หรือ AMTYM1 ≠ BALYM1)
                    WHEN MAX(ym_amt) IS NOT NULL AND (ABS(MAX(ym_amt) - MAX(ym_avb)) > 0.01 OR ABS(MAX(ym_amt) - MAX(ym_bal)) > 0.01) THEN FALSE
                    -- เงื่อนไขที่ 2: สินค้าควบคุมสต็อก (STKPM1 = 'Y') แต่ Stock ไม่พอคืนกลับ (คิดหน่วยย่อยรวมตาม CVTPM1)
                    WHEN BOOL_OR(stk_flag = 'Y' AND im_exists IS NOT NULL AND (im_status != 'A' OR (rec_qr1 * cvt_qty + rec_qr2) > (im_qt1 * cvt_qty + im_qt2))) THEN FALSE
                    -- เงื่อนไขที่ 3: ภาษีซื้อถูกยื่นไปแล้วใน BIKPV1 (VUPPV1 = 'Y' หรือ VPRPV1 ≠ 0 หรือ VDNPV1 ≠ 0)
                    WHEN BOOL_OR(pv_vup = 'Y' OR pv_vpr != 0 OR pv_vdn != 0) THEN FALSE
                    ELSE TRUE
                END AS is_editable,
                CASE 
                    WHEN BOOL_OR(TRIM("STSOM4") = 'I' OR pt1_status = 'I' OR pt1_pup = 'N') THEN FALSE
                    WHEN MAX(ym_amt) IS NOT NULL AND (ABS(MAX(ym_amt) - MAX(ym_avb)) > 0.01 OR ABS(MAX(ym_amt) - MAX(ym_bal)) > 0.01) THEN FALSE
                    WHEN BOOL_OR(stk_flag = 'Y' AND im_exists IS NOT NULL AND (im_status != 'A' OR (rec_qr1 * cvt_qty + rec_qr2) > (im_qt1 * cvt_qty + im_qt2))) THEN FALSE
                    WHEN BOOL_OR(pv_vup = 'Y' OR pv_vpr != 0 OR pv_vdn != 0) THEN FALSE
                    ELSE TRUE
                END AS is_cancellable,
                CASE 
                    WHEN BOOL_OR(TRIM("STSOM4") = 'I' OR pt1_status = 'I') THEN 'CANCELLED'
                    WHEN MAX(ym_amt) IS NOT NULL AND (ABS(MAX(ym_amt) - MAX(ym_avb)) > 0.01 OR ABS(MAX(ym_amt) - MAX(ym_bal)) > 0.01) THEN 'SETTLED'
                    WHEN BOOL_OR(stk_flag = 'Y' AND im_exists IS NOT NULL AND (im_status != 'A' OR (rec_qr1 * cvt_qty + rec_qr2) > (im_qt1 * cvt_qty + im_qt2))) THEN 'STOCK_LOCKED'
                    WHEN BOOL_OR(pv_vup = 'Y' OR pv_vpr != 0 OR pv_vdn != 0) THEN 'TAX_FILED'
                    ELSE 'OPEN'
                END AS ap_status
            FROM calculated_lines
            GROUP BY TRIM("CMPOM4"), TRIM("BRNOM4"), TRIM("DCDOM4"), "DNOOM4"
        )
    """

    sql_count = text(f"""
        {cte_query}
        SELECT 
            COUNT(*) AS total_docs,
            COALESCE(SUM(doc.amount_after_vat), 0) AS total_amount,
            COALESCE(SUM(doc.amount_before_vat), 0) AS total_before_vat
        FROM grouped_docs doc
        WHERE {doc_where_clause}
    """)
    totals_row = db.execute(sql_count, params).mappings().first()
    total = int(totals_row["total_docs"]) if totals_row else 0
    total_received_amount = float(totals_row["total_amount"]) if totals_row else 0.0
    grand_before_vat = float(totals_row["total_before_vat"]) if totals_row else 0.0

    sql_data = text(f"""
        {cte_query}
        SELECT doc.*
        FROM grouped_docs doc
        WHERE {doc_where_clause}
        ORDER BY doc.receipt_date DESC, doc.receipt_no DESC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql_data, params).mappings().fetchall()
    items = []

    for r in rows:
        it = dict(r)
        it["receipt_date_formatted"] = format_yymmdd_to_dmy(it.get("receipt_date"))
        it["delivery_date_formatted"] = format_yymmdd_to_dmy(it.get("delivery_date") or it.get("receipt_date"))
        it["due_date_formatted"] = format_yymmdd_to_dmy(it.get("due_date") or it.get("receipt_date"))
        it["po_date_formatted"] = format_yymmdd_to_dmy(it.get("po_date"))
        it["credit_term"] = int(it.get("credit_term") or 30)
        it["order_qty"] = int(it["order_qty"])
        it["received_qty"] = int(it["received_qty"])
        it["balance_qty"] = int(it["balance_qty"])
        it["unit_cost"] = float(it["unit_cost"])
        it["received_amount"] = float(it["received_amount"])
        it["amount_before_vat"] = float(it["amount_before_vat"])
        it["amount_after_vat"] = float(it["amount_after_vat"])
        it["vat_flag"] = (it.get("vat_flag") or "Y").strip()
        it["vat_type"] = (it.get("vat_type") or "1").strip()
        it["item_count"] = int(it["item_count"])
        it["is_editable"] = bool(it.get("is_editable", True))
        it["is_cancellable"] = bool(it.get("is_cancellable", True))
        it["ap_status"] = it.get("ap_status") or "OPEN"
        items.append(it)

    return {
        "total": total,
        "total_amount": round(total_received_amount, 2),
        "total_before_vat": round(grand_before_vat, 2),
        "total_after_vat": round(total_received_amount, 2),
        "items": items,
        "limit": limit,
        "offset": offset,
    }


@router.get("/apm130/pending-orders")
def get_apm130_pending_orders(
    company_code: str = Query("99"),
    branch_code: Optional[str] = Query("00"),
    vendor_code: Optional[str] = Query(None),
    doc_code: Optional[str] = Query(None),
    receipt_no: Optional[int] = Query(None),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """
    Get Open Purchase Orders (BIKOM3 + BIKOT3) that have unreceived balance (QR1OM3 > 0 OR QR2OM3 > 0).
    If receipt_no is provided (editing mode), add back the quantities received in that receipt
    so that if a user removes a line during edit, that PO item becomes available in the modal again.
    """
    conditions = [
        '((COALESCE(m3."QR1OM3", m3."QO1OM3", 0) + COALESCE(curr_m4.rec1, 0)) > 0 OR (COALESCE(m3."QR2OM3", m3."QO2OM3", 0) + COALESCE(curr_m4.rec2, 0)) > 0)',
        "COALESCE(TRIM(m3.\"STSOM3\"), 'A') != 'I'",
        "COALESCE(TRIM(o3.\"STSOT3\"), 'A') != 'I'"
    ]
    params: Dict[str, Any] = {
        "receipt_no": receipt_no if receipt_no is not None else -1
    }

    if company_code and company_code != "ALL":
        conditions.append('TRIM(o3."CMPOT3") = :cmp')
        params["cmp"] = company_code.strip()

    if branch_code and branch_code != "ALL":
        conditions.append('TRIM(m3."BRNOM3") = :brn')
        params["brn"] = branch_code.strip()

    if vendor_code:
        conditions.append('TRIM(o3."VNOOT3") = :vno')
        params["vno"] = vendor_code.strip()

    if doc_code and doc_code != "ALL":
        conditions.append('TRIM(o3."DCDOT3") = :dcd')
        params["dcd"] = doc_code.strip()

    if search:
        s = f"%{search.strip()}%"
        conditions.append("""
            (CAST(m3."ORDOM3" AS TEXT) ILIKE :s
             OR LPAD(CAST(m3."ORDOM3" AS TEXT), 6, '0') ILIKE :s
             OR TRIM(o3."VNOOT3") ILIKE :s
             OR TRIM(v."TNMVM1") ILIKE :s
             OR TRIM(m3."PRDOM3") ILIKE :s
             OR TRIM(p."TN1PM1") ILIKE :s
             OR TRIM(m3."STYOM3") ILIKE :s
             OR TRIM(m3."SEROM3") ILIKE :s)
        """)
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            m3."ORDOM3" AS po_no,
            m3."SEQOM3" AS seq_no,
            o3."ODTOT3" AS po_date,
            TRIM(o3."CMPOT3") AS company_code,
            TRIM(m3."BRNOM3") AS branch_code,
            TRIM(m3."DEPOM3") AS dept_code,
            TRIM(o3."DCDOT3") AS doc_code,
            TRIM(o3."VNOOT3") AS vendor_code,
            COALESCE(TRIM(v."TNMVM1"), 'ผู้จำหน่าย ' || TRIM(o3."VNOOT3")) AS vendor_name,
            COALESCE(o3."CRTOT3", 30) AS credit_term,
            TRIM(m3."PRDOM3") AS item_code,
            COALESCE(TRIM(p."TN1PM1"), TRIM(m3."PRDOM3")) AS item_name,
            GREATEST(1, COALESCE(p."CVTPM1", 1)) AS conv_qty,
            TRIM(COALESCE(p."UT1PM1", '')) AS unit1,
            TRIM(COALESCE(p."UT2PM1", '')) AS unit2,
            TRIM(m3."COLOM3") AS color_code,
            TRIM(COALESCE(m3."SEROM3", o3."SEROT3")) AS chassis_no,
            TRIM(COALESCE(m3."STYOM3", o3."STYOT3")) AS engine_no,
            COALESCE(m3."QO1OM3", 0) AS order_qty1,
            COALESCE(m3."QO2OM3", 0) AS order_qty2,
            GREATEST(0, (COALESCE(m3."QO1OM3", 0) - (COALESCE(m3."QR1OM3", m3."QO1OM3", 0) + COALESCE(curr_m4.rec1, 0)))) AS received_qty1,
            GREATEST(0, (COALESCE(m3."QO2OM3", 0) - (COALESCE(m3."QR2OM3", m3."QO2OM3", 0) + COALESCE(curr_m4.rec2, 0)))) AS received_qty2,
            GREATEST(0, (COALESCE(m3."QR1OM3", m3."QO1OM3", 0) + COALESCE(curr_m4.rec1, 0))) AS balance_qty1,
            GREATEST(0, (COALESCE(m3."QR2OM3", m3."QO2OM3", 0) + COALESCE(curr_m4.rec2, 0))) AS balance_qty2,
            COALESCE(m3."UC1OM3", 0) AS unit_cost1,
            COALESCE(m3."UC2OM3", 0) AS unit_cost2,
            TRIM(m3."TWHOM3") AS warehouse_code,
            TRIM(m3."NTEOM3") AS note,
            COALESCE(TRIM(o3."RECOT3"), 'Y') AS vat_flag
        FROM iszdta."BIKOM3" m3
        JOIN iszdta."BIKOT3" o3
          ON m3."ORDOM3" = o3."ORDOT3"
         AND TRIM(m3."DCDOM3") = TRIM(o3."DCDOT3")
         AND TRIM(m3."CMPOM3") = TRIM(o3."CMPOT3")
         AND TRIM(m3."BRNOM3") = TRIM(o3."BRNOT3")
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(o3."VNOOT3") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(m3."PRDOM3") = TRIM(p."ITNPM1")
        LEFT JOIN (
            SELECT TRIM("RDCOM4") AS po_dcd, "RDNOM4" AS po_no, "RSEOM4" AS po_seq, TRIM("CMPOM4") AS cmp,
                   SUM(COALESCE("QR1OM4", 0)) AS rec1,
                   SUM(COALESCE("QR2OM4", 0)) AS rec2
            FROM iszdta."BIKOM4"
            WHERE "DNOOM4" = :receipt_no AND "STSOM4" != 'I'
            GROUP BY TRIM("RDCOM4"), "RDNOM4", "RSEOM4", TRIM("CMPOM4")
        ) curr_m4 ON m3."ORDOM3" = curr_m4.po_no AND m3."SEQOM3" = curr_m4.po_seq AND TRIM(m3."DCDOM3") = curr_m4.po_dcd AND TRIM(o3."CMPOT3") = curr_m4.cmp
        WHERE {where_clause}
        ORDER BY o3."ODTOT3" DESC, m3."ORDOM3" DESC, m3."SEQOM3" ASC
        LIMIT 100
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    results = []
    for r in rows:
        it = dict(r)
        it["po_date_formatted"] = format_yymmdd_to_dmy(it.get("po_date"))
        it["credit_term"] = int(it.get("credit_term") or 30)
        it["order_qty1"] = int(it.get("order_qty1") or 0)
        it["order_qty2"] = int(it.get("order_qty2") or 0)
        it["order_qty"] = it["order_qty1"]
        it["received_qty1"] = int(it.get("received_qty1") or 0)
        it["received_qty2"] = int(it.get("received_qty2") or 0)
        it["received_qty"] = it["received_qty1"]
        it["balance_qty1"] = int(it.get("balance_qty1") or 0)
        it["balance_qty2"] = int(it.get("balance_qty2") or 0)
        it["balance_qty"] = it["balance_qty1"]
        it["unit_cost1"] = round(float(it.get("unit_cost1") or 0.0), 2)
        cvt = effective_cvt(it.get("conv_qty"))
        it["conv_qty"] = cvt
        uc2 = round(float(it.get("unit_cost2") or 0.0), 3)
        if cvt > 1 and it["unit_cost1"] > 0 and uc2 == 0:
            uc2 = calc_level2_unit(it["unit_cost1"], cvt)
        it["unit_cost2"] = uc2
        it["unit_cost"] = it["unit_cost1"]
        results.append(it)

    return {"count": len(results), "items": results}


@router.get("/apm130/receipts/{receipt_no}")
def get_apm130_receipt_detail(
    receipt_no: int,
    doc_code: Optional[str] = Query(None),
    company_code: str = Query("99"),
    db: Session = Depends(get_db),
):
    """
    Get detailed Goods Receipt and its line items from BIKOM4, including CHKVAL editability status.
    """
    conditions = ['m4."DNOOM4" = :rvno', 'TRIM(m4."CMPOM4") = :cmp']
    params: Dict[str, Any] = {"rvno": receipt_no, "cmp": company_code.strip()}

    if doc_code and doc_code != "ALL":
        conditions.append('TRIM(m4."DCDOM4") = :dcd')
        params["dcd"] = doc_code.strip()

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            COALESCE(m4."STSOM4", 'A') AS status,
            m4."YAROM4" AS fiscal_year,
            TRIM(m4."CMPOM4") AS company_code,
            TRIM(m4."BRNOM4") AS branch_code,
            TRIM(m4."DCDOM4") AS doc_code,
            m4."DNOOM4" AS receipt_no,
            m4."SEQOM4" AS seq_no,
            m4."DODOM4" AS receipt_date,
            m4."RDVOM4" AS delivery_date,
            m4."DDTOM4" AS due_date,
            COALESCE(m4."CRTOM4", 30) AS credit_term,
            TRIM(m4."DEPOM4") AS dept_code,
            COALESCE(TRIM(dp."TNMCDE"), TRIM(m4."DEPOM4")) AS dept_name,
            TRIM(m4."RNOOM4") AS invoice_no,
            TRIM(m4."SEROM4") AS chassis_no,
            COALESCE(NULLIF(TRIM(sty."SNOSTY"), ''), TRIM(COALESCE(m3."STYOM3", ''))) AS engine_no,
            TRIM(m4."VNOOM4") AS vendor_code,
            COALESCE(TRIM(v."TNMVM1"), 'ผู้จำหน่าย ' || TRIM(m4."VNOOM4")) AS vendor_name,
            TRIM(m4."RDCOM4") AS po_doc_code,
            m4."RDNOM4" AS po_no,
            COALESCE(m4."RSEOM4", 1) AS po_seq_no,
            m4."RDTOM4" AS po_date,
            TRIM(m4."PRDOM4") AS item_code,
            COALESCE(TRIM(p."TN1PM1"), TRIM(m4."PRDOM4")) AS item_name,
            GREATEST(1, COALESCE(p."CVTPM1", 1)) AS conv_qty,
            TRIM(COALESCE(p."UT1PM1", '')) AS unit1,
            TRIM(COALESCE(p."UT2PM1", '')) AS unit2,
            TRIM(m4."COLOM4") AS color_code,
            TRIM(COALESCE(m4."NTEOM4", m3."NTEOM3", '')) AS note,
            COALESCE(m4."QO1OM4", 0) AS order_qty,
            COALESCE(m4."QO1OM4", 0) AS order_qty1,
            COALESCE(m4."QO2OM4", 0) AS order_qty2,
            COALESCE(m4."QR1OM4", 0) AS received_qty,
            COALESCE(m4."QR1OM4", 0) AS received_qty1,
            COALESCE(m4."QR2OM4", 0) AS received_qty2,
            GREATEST(0, COALESCE(m4."QO1OM4", 0) - COALESCE(m4."QR1OM4", 0)) AS balance_qty,
            CASE WHEN COALESCE(TRIM(m4."STSOM4"), 'A') = 'I' THEN COALESCE(m3."QR1OM3", 0) ELSE COALESCE(m3."QR1OM3", 0) + COALESCE(m4."QR1OM4", 0) END AS balance_qty1,
            CASE WHEN COALESCE(TRIM(m4."STSOM4"), 'A') = 'I' THEN COALESCE(m3."QR2OM3", 0) ELSE COALESCE(m3."QR2OM3", 0) + COALESCE(m4."QR2OM4", 0) END AS balance_qty2,
            COALESCE(m4."UC1OM4", 0) AS unit_cost,
            COALESCE(m4."UC1OM4", 0) AS unit_cost1,
            COALESCE(m4."UC2OM4", 0) AS unit_cost2,
            COALESCE(m4."AC1OM4", m4."UC1OM4" * m4."QR1OM4", 0) AS received_amount,
            TRIM(m4."TWHOM4") AS warehouse_code,
            TRIM(m4."USROM4") AS created_by,
            COALESCE(NULLIF(TRIM(pt1."VTEPT1"), ''), NULLIF(TRIM(m4."VTPOM4"), ''), '1') AS vat_type,
            COALESCE(NULLIF(TRIM(m4."VTPOM4"), ''), (SELECT TRIM(ot."RECOT3") FROM iszdta."BIKOT3" ot WHERE ot."ORDOT3" = m4."RDNOM4" AND TRIM(ot."DCDOT3") = TRIM(m4."RDCOM4") AND TRIM(ot."CMPOT3") = TRIM(m4."CMPOM4") LIMIT 1), 'Y') AS vat_flag
        FROM iszdta."BIKOM4" m4
        LEFT JOIN iszdta."BIKOM3" m3
          ON m3."ORDOM3" = m4."RDNOM4"
         AND m3."SEQOM3" = COALESCE(m4."RSEOM4", 1)
         AND TRIM(m3."DCDOM3") = TRIM(m4."RDCOM4")
         AND TRIM(m3."CMPOM3") = TRIM(m4."CMPOM4")
        LEFT JOIN iszdta."BIKPT1" pt1 
          ON TRIM(pt1."CMPPT1") = TRIM(m4."CMPOM4") 
         AND TRIM(pt1."BRNPT1") = TRIM(m4."BRNOM4") 
         AND pt1."DNOPT1" = m4."DNOOM4" 
         AND TRIM(pt1."DCDPT1") = TRIM(m4."DCDOM4")
         AND pt1."SEQPT1" = m4."SEQOM4"
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(m4."VNOOM4") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(m4."PRDOM4") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKSTY" sty ON NULLIF(TRIM(m4."SEROM4"), '') IS NOT NULL AND TRIM(sty."SERSTY") = TRIM(m4."SEROM4")
        LEFT JOIN iszdta."BIKCDE" dp ON TRIM(dp."CIDCDE") = 'DP' AND TRIM(dp."CNOCDE") = TRIM(m4."DEPOM4")
        WHERE {where_clause}
        ORDER BY m4."SEQOM4" ASC
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    if not rows:
        raise HTTPException(status_code=404, detail=f"ไม่พบใบรับสินค้า #{receipt_no}")

    first = dict(rows[0])
    items = []
    total_amt = 0.0
    total_before = 0.0
    total_after = 0.0

    for r in rows:
        it = dict(r)
        it["receipt_date_formatted"] = format_yymmdd_to_dmy(it.get("receipt_date"))
        it["po_date_formatted"] = format_yymmdd_to_dmy(it.get("po_date"))
        it["order_qty"] = int(it["order_qty"])
        it["order_qty1"] = int(it["order_qty1"])
        it["order_qty2"] = int(it["order_qty2"])
        it["received_qty"] = int(it["received_qty"])
        it["received_qty1"] = int(it["received_qty1"])
        it["received_qty2"] = int(it["received_qty2"])
        it["balance_qty"] = int(it["balance_qty"])
        it["balance_qty1"] = int(it["balance_qty1"])
        it["balance_qty2"] = int(it["balance_qty2"])
        it["unit_cost"] = round(float(it["unit_cost"]), 2)
        it["unit_cost1"] = round(float(it["unit_cost1"]), 2)
        cvt = effective_cvt(it.get("conv_qty"))
        it["conv_qty"] = cvt
        it["unit_cost2"] = round(float(it["unit_cost2"]), 3)
        it["received_amount"] = float(it["received_amount"])

        ac1 = it["received_amount"]
        uc1_total = round(it["unit_cost"] * float(it["received_qty"]), 2)
        vat_f = (it.get("vat_flag") or "Y").strip().upper()

        if abs(ac1 - uc1_total) > 0.01 and uc1_total > ac1:
            before_vat = ac1
            after_vat = uc1_total
        elif vat_f == "I":
            before_vat = round(ac1 - (ac1 * 7.0 / 107.0), 2)
            after_vat = ac1
        elif vat_f == "N":
            before_vat = ac1
            after_vat = ac1
        else:
            before_vat = ac1
            after_vat = round(ac1 * 1.07, 2)

        it["amount_before_vat"] = before_vat
        it["amount_after_vat"] = after_vat
        total_amt += it["received_amount"]
        total_before += before_vat
        total_after += after_vat
        items.append(it)

    # Check CHKVAL in BIKYM1
    sql_ym = text("""
        SELECT COALESCE("AMTYM1", 0) AS amt, COALESCE("BALYM1", 0) AS bal, COALESCE("AVBYM1", 0) AS avb,
               TRIM(COALESCE("NTEYM1", '')) AS ym_note
        FROM iszdta."BIKYM1"
        WHERE TRIM("CMPYM1") = :cmp
          AND TRIM("VNOYM1") = :vno
          AND TRIM("DNOYM1") = :rno
          AND COALESCE(TRIM("STSYM1"), 'A') != 'I'
        ORDER BY "IDTYM1" DESC
        LIMIT 1
    """)
    ym_row = db.execute(sql_ym, {
        "cmp": str(first.get("company_code", "99")).strip(),
        "vno": str(first.get("vendor_code", "")).strip(),
        "rno": str(first.get("invoice_no", "")).strip(),
    }).mappings().first()

    doc_status = str(first.get("status", "A")).strip()
    is_editable = True
    ap_status = "OPEN"
    lock_reason = ""
    if doc_status == "I":
        is_editable = False
        ap_status = "CANCELLED"
        lock_reason = "ใบรับสินค้านี้ถูกยกเลิกแล้ว (STSPT1/STSOM4 = 'I')"
    elif ym_row is not None:
        amt_y = float(ym_row["amt"] or 0.0)
        bal_y = float(ym_row["bal"] or 0.0)
        avb_y = float(ym_row["avb"] or 0.0)
        if abs(amt_y - avb_y) > 0.01 or abs(amt_y - bal_y) > 0.01:
            is_editable = False
            ap_status = "SETTLED"
            lock_reason = "ใบรับสินค้านี้ถูกนำไปตั้งเบิกอนุมัติจ่ายหรือตัดจ่ายชำระหนี้แล้ว (BIKYM1: AMTYM1 ≠ AVBYM1)"

    # เงื่อนไขที่ 2: ตรวจสอบ BIKPM1 (STKPM1 = 'Y') -> BIKIM1 (คิดหน่วยย่อยรวมตาม CVTPM1)
    if is_editable:
        for it in items:
            sql_im = text("""
                SELECT COALESCE(TRIM(p."STKPM1"), 'N') AS stk_flag,
                       GREATEST(1, COALESCE(p."CVTPM1", 1)) AS cvt_qty,
                       im."ITNIM1" AS im_exists,
                       COALESCE(TRIM(im."STSIM1"), 'A') AS im_status,
                       COALESCE(im."QT1IM1", 0) AS qt1,
                       COALESCE(im."QT2IM1", 0) AS qt2
                FROM iszdta."BIKPM1" p
                LEFT JOIN iszdta."BIKIM1" im
                  ON TRIM(im."CMPIM1") = :cmp
                 AND TRIM(im."ITNIM1") = TRIM(p."ITNPM1")
                 AND TRIM(im."COLIM1") = :col
                 AND TRIM(im."SERIM1") = :ser
                 AND TRIM(im."WHSIM1") = :whs
                WHERE TRIM(p."ITNPM1") = :prd
                LIMIT 1
            """)
            im_row = db.execute(sql_im, {
                "cmp": str(first.get("company_code", "99")).strip(),
                "prd": str(it.get("item_code", "")).strip(),
                "col": str(it.get("color_code", "")).strip(),
                "ser": str(it.get("chassis_no", "")).strip(),
                "whs": str(it.get("warehouse_code", "")).strip(),
            }).mappings().first()
            if im_row and im_row["stk_flag"] == "Y" and im_row["im_exists"] is not None:
                cvt = effective_cvt(im_row["cvt_qty"])
                rec_minor = to_minor_qty(it.get("received_qty1") or it.get("received_qty") or 0, it.get("received_qty2") or 0, cvt)
                stk_minor = to_minor_qty(im_row["qt1"] or 0, im_row["qt2"] or 0, cvt)
                if im_row["im_status"] != "A" or rec_minor > stk_minor:
                    is_editable = False
                    ap_status = "STOCK_LOCKED"
                    lock_reason = f"สินค้าควบคุมสต็อก ({it.get('item_code')}) มีสต็อกคงเหลือไม่พอคืนกลับ (รับ {it.get('received_qty1') or 0}/{it.get('received_qty2') or 0} > คงเหลือ {int(im_row['qt1'] or 0)}/{int(im_row['qt2'] or 0)})"
                    break

    # เงื่อนไขที่ 3: ตรวจสอบภาษีซื้อถูกยื่นไปแล้วใน BIKPV1 (VUPPV1 = 'Y' / VPRPV1 != 0 / VDNPV1 != 0)
    if is_editable:
        sql_pv = text("""
            SELECT COALESCE(TRIM("VUPPV1"), 'N') AS vup,
                   COALESCE("VPRPV1", 0) AS vpr,
                   COALESCE("VDNPV1", 0) AS vdn
            FROM iszdta."BIKPV1"
            WHERE TRIM("CMPPV1") = :cmp
              AND TRIM("VNOPV1") = :vno
              AND TRIM("RNOPV1") = :rno
              AND COALESCE(TRIM("STSPV1"), 'A') != 'I'
            ORDER BY "RDTPV1" DESC
            LIMIT 1
        """)
        pv_row = db.execute(sql_pv, {
            "cmp": str(first.get("company_code", "99")).strip(),
            "vno": str(first.get("vendor_code", "")).strip(),
            "rno": str(first.get("invoice_no", "")).strip(),
        }).mappings().first()
        if pv_row and (pv_row["vup"] == "Y" or float(pv_row["vpr"] or 0) != 0 or float(pv_row["vdn"] or 0) != 0):
            is_editable = False
            ap_status = "TAX_FILED"
            lock_reason = "ใบรับสินค้านี้ถูกยื่นภาษีซื้อไปแล้ว (BIKPV1: VUPPV1 = 'Y')"

    # Fetch G/L distribution from iszdta."GSKGT1"
    gl_dcd = "405" if str(first.get("doc_code", "")).strip() == "611" else "404"
    sql_gl = text("""
        SELECT 
            gt."SEQGT1" AS seq_no,
            gt."SEQGT1" AS rc_no,
            1 AS sq_no,
            TRIM(COALESCE(gt."PFXGT1", '')) AS prefix_code,
            TRIM(gt."AGPGT1") || '-' || TRIM(gt."ASGGT1") || '-' || LPAD(TRIM(COALESCE(gt."ATPGT1", '00')), 2, '0') || '-' || LPAD(TRIM(COALESCE(gt."ARNGT1", '00')), 2, '0') AS account_code,
            TRIM(COALESCE(gt."NARGT1", '')) AS description,
            COALESCE(NULLIF(TRIM(ac."TNMAC1"), ''), TRIM(COALESCE(gt."NARGT1", ''))) AS account_name,
            TRIM(COALESCE(gt."CHQGT1", '')) AS cheque_no,
            CASE WHEN TRIM(gt."DCRGT1") = 'D' THEN COALESCE(gt."AMTGT1", 0.0) ELSE 0.0 END AS debit,
            CASE WHEN TRIM(gt."DCRGT1") = 'C' THEN COALESCE(gt."AMTGT1", 0.0) ELSE 0.0 END AS credit,
            TRIM(COALESCE(gt."STSGT1", 'A')) AS status
        FROM iszdta."GSKGT1" gt
        LEFT JOIN LATERAL (
            SELECT ac1."TNMAC1"
            FROM iszdta."GSKAC1" ac1
            WHERE TRIM(ac1."AGPAC1") = TRIM(gt."AGPGT1")
              AND TRIM(ac1."ASGAC1") = TRIM(gt."ASGGT1")
              AND TRIM(ac1."ATPAC1") = LPAD(TRIM(COALESCE(gt."ATPGT1", '00')), 2, '0')
              AND TRIM(ac1."ARNAC1") = LPAD(TRIM(COALESCE(gt."ARNGT1", '00')), 2, '0')
            ORDER BY CASE WHEN TRIM(ac1."CMPAC1") = TRIM(gt."CMPGT1") THEN 0 ELSE 1 END
            LIMIT 1
        ) ac ON TRUE
        WHERE TRIM(gt."CMPGT1") = :cmp
          AND TRIM(gt."DCDGT1") = :dcd
          AND gt."DNOGT1" = :dno
        ORDER BY gt."SEQGT1" ASC
    """)
    gl_rows = db.execute(sql_gl, {
        "cmp": str(first.get("company_code", "")).strip(),
        "dcd": gl_dcd,
        "dno": receipt_no,
    }).mappings().fetchall()
    gl_entries = []
    for r in gl_rows:
        g = dict(r)
        raw_pfx = (g.get("prefix_code") or "").strip()
        if len(raw_pfx) == 4 and "-" not in raw_pfx:
            g["prefix_code"] = f"{raw_pfx[:2]}-{raw_pfx[2:]}"
        elif not raw_pfx:
            g["prefix_code"] = f"{first['branch_code']}-{first['dept_code']}"
        g["debit"] = float(g.get("debit") or 0.0)
        g["credit"] = float(g.get("credit") or 0.0)
        gl_entries.append(g)

    remark_val = first.get("note") or (ym_row["ym_note"] if ym_row else "") or ""

    return {
        "receipt_no": first["receipt_no"],
        "doc_code": first["doc_code"],
        "company_code": first["company_code"],
        "branch_code": first["branch_code"],
        "dept_code": first["dept_code"],
        "dept_name": first.get("dept_name") or first["dept_code"],
        "status": doc_status,
        "is_editable": is_editable,
        "is_cancellable": is_editable,
        "ap_status": ap_status,
        "lock_reason": lock_reason,
        "receipt_date": first["receipt_date"],
        "receipt_date_formatted": format_yymmdd_to_dmy(first.get("receipt_date")),
        "delivery_date": first.get("delivery_date") or first["receipt_date"],
        "delivery_date_formatted": format_yymmdd_to_dmy(first.get("delivery_date") or first.get("receipt_date")),
        "due_date": first.get("due_date") or first["receipt_date"],
        "due_date_formatted": format_yymmdd_to_dmy(first.get("due_date") or first.get("receipt_date")),
        "credit_term": int(first.get("credit_term") or 30),
        "remark": remark_val,
        "created_by": first.get("created_by") or "ADMIN",
        "vendor_code": first["vendor_code"],
        "vendor_name": first["vendor_name"],
        "invoice_no": first["invoice_no"],
        "po_no": first["po_no"],
        "warehouse_code": first["warehouse_code"],
        "total_amount": round(total_amt, 2),
        "total_before_vat": round(total_before, 2),
        "total_after_vat": round(total_after, 2),
        "vat_flag": (first.get("vat_flag") or "Y").strip(),
        "vat_type": (first.get("vat_type") or "1").strip(),
        "items": items,
        "gl_entries": gl_entries,
    }


def _check_duplicate_vendor_invoice(
    db: Session,
    company_code: str,
    vendor_code: str,
    invoice_no: str,
    year_val: int,
    exclude_receipt_no: Optional[int] = None,
) -> Dict[str, Any]:
    """
    AS/400 APM130.src (lines 2693-2715) & APM140.src (lines 2258-2279) Duplicate Delivery Note / Tax Invoice Check:
    Checks KYM1 (BIKYM1), KPV1 (BIKPV1), BIKOM4, and BIKPT1 for the same:
      - Company (CMPYM1)
      - Vendor (VNOYM1)
      - Fiscal Year (YARYM1, 2-digit e.g. 26)
      - Delivery Note / Tax Invoice No. (DNOYM1 / RNOOM4 / RNOPT1 / RNOPV1)
    Excludes cancelled records (STS != 'I') and, when editing, excludes `exclude_receipt_no`.
    """
    cmp_val = (company_code or "99").strip()[:2]
    vno_val = (vendor_code or "").strip()[:5]
    dno_val = (invoice_no or "").strip()[:15]
    year_num = int(year_val) if isinstance(year_val, (int, float, str)) and str(year_val).strip().isdigit() else (datetime.now().year % 100)

    if not vno_val or not dno_val:
        return {"is_duplicate": False, "message": ""}

    try:
        excl_no = int(exclude_receipt_no) if isinstance(exclude_receipt_no, (int, float, str)) and str(exclude_receipt_no).strip().isdigit() and int(exclude_receipt_no) > 0 else 0
    except (ValueError, TypeError):
        excl_no = 0
    excl_str = str(excl_no) if excl_no > 0 else ""
    excl_pad = str(excl_no).zfill(6) if excl_no > 0 else ""

    # 1. Check BIKYM1 (Primary A/P Open Invoice Master — KYM1 CHAIN RYM1)
    sql_ym1 = text("""
        SELECT TRIM("DNOYM1") AS dno, 
               TRIM(COALESCE(CAST("INVYM1" AS TEXT), '')) AS inv_no, 
               "POYM1" AS po_no, 
               "IDTYM1" AS doc_date
        FROM iszdta."BIKYM1"
        WHERE TRIM("CMPYM1") = :cmp
          AND TRIM("VNOYM1") = :vno
          AND "YARYM1" = :yar
          AND UPPER(TRIM("DNOYM1")) = UPPER(:dno)
          AND COALESCE(TRIM("STSYM1"), 'A') != 'I'
          AND (:excl_no = 0 OR TRIM(COALESCE(CAST("INVYM1" AS TEXT), '')) NOT IN (:excl_str, :excl_pad))
        LIMIT 1
    """)
    ym_row = db.execute(sql_ym1, {
        "cmp": cmp_val,
        "vno": vno_val,
        "yar": year_num,
        "dno": dno_val,
        "excl_no": excl_no,
        "excl_str": excl_str,
        "excl_pad": excl_pad,
    }).mappings().first()

    if ym_row:
        ref_rv = str(ym_row["inv_no"]).strip() if ym_row["inv_no"] else ""
        ref_info = f" (ใบรับสินค้า #{ref_rv.zfill(6)})" if ref_rv and ref_rv != "0" else ""
        return {
            "is_duplicate": True,
            "source": "BIKYM1",
            "existing_receipt_no": ref_rv,
            "message": f"เลขที่ใบส่งของ/ใบกำกับ ของผู้จำหน่ายรหัส {vno_val} ในปี {year_num} ซ้ำกับข้อมูลในระบบ{ref_info} ไม่สามารถบันทึกซ้ำได้",
        }

    # 2. Check BIKOM4 (PO Goods Receipt File)
    sql_om4 = text("""
        SELECT "DNOOM4" AS rv_no, "DODOM4" AS doc_date
        FROM iszdta."BIKOM4"
        WHERE TRIM("CMPOM4") = :cmp
          AND TRIM("VNOOM4") = :vno
          AND "YAROM4" = :yar
          AND UPPER(TRIM("RNOOM4")) = UPPER(:dno)
          AND COALESCE(TRIM("STSOM4"), 'A') != 'I'
          AND (:excl_no = 0 OR "DNOOM4" != :excl_no)
        LIMIT 1
    """)
    om4_row = db.execute(sql_om4, {
        "cmp": cmp_val,
        "vno": vno_val,
        "yar": year_num,
        "dno": dno_val,
        "excl_no": excl_no,
    }).mappings().first()

    if om4_row:
        ref_rv = str(om4_row["rv_no"]).zfill(6)
        return {
            "is_duplicate": True,
            "source": "BIKOM4",
            "existing_receipt_no": ref_rv,
            "message": f"เลขที่ใบส่งของ/ใบกำกับ ของผู้จำหน่ายรหัส {vno_val} ในปี {year_num} ซ้ำกับข้อมูลในระบบ (ใบรับสินค้า #{ref_rv}) ไม่สามารถบันทึกซ้ำได้",
        }

    # 3. Check BIKPT1 (Purchase Transaction File — Non-PO & PO Receipts)
    sql_pt1 = text("""
        SELECT "DNOPT1" AS rv_no, "DODPT1" AS doc_date
        FROM iszdta."BIKPT1"
        WHERE TRIM("CMPPT1") = :cmp
          AND TRIM("VNOPT1") = :vno
          AND "YARPT1" = :yar
          AND UPPER(TRIM("RNOPT1")) = UPPER(:dno)
          AND COALESCE(TRIM("STSPT1"), 'A') != 'I'
          AND (:excl_no = 0 OR "DNOPT1" != :excl_no)
        LIMIT 1
    """)
    pt1_row = db.execute(sql_pt1, {
        "cmp": cmp_val,
        "vno": vno_val,
        "yar": year_num,
        "dno": dno_val,
        "excl_no": excl_no,
    }).mappings().first()

    if pt1_row:
        ref_rv = str(pt1_row["rv_no"]).zfill(6)
        return {
            "is_duplicate": True,
            "source": "BIKPT1",
            "existing_receipt_no": ref_rv,
            "message": f"เลขที่ใบส่งของ/ใบกำกับ ของผู้จำหน่ายรหัส {vno_val} ในปี {year_num} ซ้ำกับข้อมูลในระบบ (ใบรับสินค้า #{ref_rv}) ไม่สามารถบันทึกซ้ำได้",
        }

    # 4. Check BIKPV1 (Purchase VAT File — KPV1 CHAIN RPV156)
    sql_pv1 = text("""
        SELECT COALESCE("RDNPV1", 0) AS rv_no, "RCDPV1" AS rcd, "YARPV1" AS yar
        FROM iszdta."BIKPV1"
        WHERE TRIM("CMPPV1") = :cmp
          AND TRIM("VNOPV1") = :vno
          AND UPPER(TRIM("RNOPV1")) = UPPER(:dno)
          AND COALESCE(TRIM("STSPV1"), 'A') != 'I'
          AND (:excl_no = 0 OR COALESCE("RDNPV1", 0) != :excl_no)
        ORDER BY CASE WHEN "YARPV1" = :yar THEN 0 ELSE 1 END, "YARPV1" DESC
        LIMIT 1
    """)
    pv1_row = db.execute(sql_pv1, {
        "cmp": cmp_val,
        "vno": vno_val,
        "yar": year_num,
        "dno": dno_val,
        "excl_no": excl_no,
    }).mappings().first()

    if pv1_row:
        ref_rv = str(int(pv1_row["rv_no"])).zfill(6) if pv1_row["rv_no"] and pv1_row["rv_no"] > 0 else ""
        ref_rcd = (pv1_row["rcd"] or "").strip()
        ref_yar = int(pv1_row["yar"]) if pv1_row["yar"] is not None else year_num
        ref_info = f" (เอกสาร #{ref_rv} เล่ม {ref_rcd})" if ref_rv else ""
        return {
            "is_duplicate": True,
            "source": "BIKPV1",
            "existing_receipt_no": ref_rv,
            "existing_doc_code": ref_rcd,
            "fiscal_year": ref_yar,
            "message": f"เลขที่ใบกำกับภาษี {dno_val} ของผู้จำหน่ายรหัส {vno_val} ในปี {ref_yar} ซ้ำกับข้อมูลภาษีซื้อในระบบ (BIKPV1){ref_info} ไม่สามารถบันทึกซ้ำได้",
        }

    return {"is_duplicate": False, "message": ""}


@router.get("/check-duplicate-invoice")
def check_duplicate_vendor_invoice_api(
    company_code: str = Query("99"),
    vendor_code: str = Query(...),
    invoice_no: str = Query(...),
    receipt_date: Optional[str] = Query(None, description="DD/MM/YY"),
    year: Optional[int] = Query(None, description="2-digit year e.g. 26"),
    exclude_receipt_no: Optional[int] = Query(None),
    db: Session = Depends(get_db),
):
    """
    Real-time validation endpoint for APM130 / APM140 / APM136:
    Checks whether `invoice_no` (เลขที่ใบส่งของ / ใบกำกับ) is already used by `vendor_code` in the same year (`BIKYM1`).
    """
    year_val = year
    if not year_val and receipt_date:
        clean_d = receipt_date.strip().replace("/", "").replace("-", "")
        if len(clean_d) >= 6 and clean_d[4:6].isdigit():
            year_val = int(clean_d[4:6])
    if not year_val:
        year_val = int(datetime.now().strftime("%y"))

    res = _check_duplicate_vendor_invoice(
        db=db,
        company_code=company_code,
        vendor_code=vendor_code,
        invoice_no=invoice_no,
        year_val=year_val,
        exclude_receipt_no=exclude_receipt_no,
    )
    return {
        "success": True,
        "year": year_val,
        **res,
    }


def _reverse_im1_for_receipt(
    db: Session,
    cmp_val: str,
    dcd_val: str,
    rv_num: int,
):
    """
    Reverse inventory stock on-hand in BIKIM1 (AS/400 RTNIM1) for an existing receipt
    before updating or cancelling it.
    Reads active BIKIM2 rows (or falls back to BIKPT1 joined with BIKPM1 where STKPM1='Y').
    """
    im2_rows = db.execute(text("""
        SELECT TRIM("ITNIM2") AS prd,
               TRIM(COALESCE("COLIM2", '')) AS col,
               TRIM(COALESCE("SERIM2", '')) AS ser,
               TRIM(COALESCE(NULLIF(TRIM("TWHIM2"), ''), NULLIF(TRIM("FWHIM2"), ''), 'W00')) AS wh,
               COALESCE("QT1IM2", 0) AS q1,
               COALESCE("QT2IM2", 0) AS q2,
               COALESCE("CT1IM2", 0) AS ct1,
               COALESCE("CT2IM2", 0) AS ct2
        FROM iszdta."BIKIM2"
        WHERE TRIM("CMPIM2") = :cmp
          AND TRIM("DCDIM2") = :dcd
          AND "DNOIM2" = :dno
          AND COALESCE(TRIM("STSIM2"), 'A') = 'A'
    """), {"cmp": cmp_val, "dcd": dcd_val, "dno": rv_num}).mappings().fetchall()

    if not im2_rows:
        im2_rows = db.execute(text("""
            SELECT TRIM(pt1."PRDPT1") AS prd,
                   TRIM(COALESCE(pt1."COLPT1", '')) AS col,
                   TRIM(COALESCE(pt1."SERPT1", '')) AS ser,
                   TRIM(COALESCE(NULLIF(TRIM(pt1."TWHPT1"), ''), NULLIF(TRIM(pt1."FWHPT1"), ''), 'W00')) AS wh,
                   COALESCE(pt1."QR1PT1", 0) AS q1,
                   COALESCE(pt1."QR2PT1", 0) AS q2,
                   CASE WHEN TRIM(COALESCE(pt1."VATPT1", 'E')) = 'I'
                        THEN ROUND(COALESCE(pt1."AC1PT1", 0) / 1.07, 2)
                        ELSE COALESCE(pt1."AC1PT1", 0) END AS ct1,
                   CASE WHEN TRIM(COALESCE(pt1."VATPT1", 'E')) = 'I'
                        THEN ROUND(COALESCE(pt1."AC2PT1", 0) / 1.07, 2)
                        ELSE COALESCE(pt1."AC2PT1", 0) END AS ct2
            FROM iszdta."BIKPT1" pt1
            INNER JOIN iszdta."BIKPM1" p ON TRIM(p."ITNPM1") = TRIM(pt1."PRDPT1")
            WHERE TRIM(pt1."CMPPT1") = :cmp
              AND TRIM(pt1."DCDPT1") = :dcd
              AND pt1."DNOPT1" = :dno
              AND COALESCE(TRIM(pt1."STSPT1"), 'A') = 'A'
              AND COALESCE(TRIM(p."STKPM1"), 'N') = 'Y'
        """), {"cmp": cmp_val, "dcd": dcd_val, "dno": rv_num}).mappings().fetchall()

    sql_rev_im3 = text("""
        DELETE FROM iszdta."BIKIM3"
        WHERE ctid IN (
            SELECT ctid FROM iszdta."BIKIM3"
            WHERE TRIM("CMPIM3") = :cmp
              AND TRIM("ITNIM3") = :prd
              AND TRIM(COALESCE("COLIM3", '')) = :col
              AND TRIM(COALESCE("SERIM3", '')) = :ser
              AND TRIM(COALESCE("WHSIM3", '')) = :wh
              AND COALESCE("QT1IM3", 0) = :q1
              AND COALESCE("QT2IM3", 0) = :q2
            ORDER BY "LOTIM3" DESC
            LIMIT 1
        )
    """)

    for r in im2_rows:
        cvt = _get_item_cvt(db, r["prd"])
        q1_r = float(r["q1"] or 0.0)
        q2_r = float(r["q2"] or 0.0)
        ct1_r = float(r["ct1"] or 0.0)
        ct2_r = float(r["ct2"] or 0.0)
        cur_im1 = db.execute(text("""
            SELECT COALESCE("QT1IM1", 0) AS qt1, COALESCE("QT2IM1", 0) AS qt2,
                   COALESCE("CT1IM1", 0) AS ct1, COALESCE("CT2IM1", 0) AS ct2,
                   COALESCE("RQ1IM1", 0) AS rq1, COALESCE("RQ2IM1", 0) AS rq2,
                   COALESCE("RC1IM1", 0) AS rc1, COALESCE("RC2IM1", 0) AS rc2
            FROM iszdta."BIKIM1"
            WHERE TRIM("CMPIM1") = :cmp AND TRIM("ITNIM1") = :prd
              AND TRIM(COALESCE("COLIM1", '')) = :col AND TRIM(COALESCE("SERIM1", '')) = :ser
              AND TRIM(COALESCE("WHSIM1", '')) = :wh
            LIMIT 1 FOR UPDATE
        """), {"cmp": cmp_val, "prd": r["prd"], "col": r["col"], "ser": r["ser"], "wh": r["wh"]}).mappings().first()
        if cur_im1 is not None:
            nq1, nq2 = add_dual_qty(cur_im1["qt1"], cur_im1["qt2"], -q1_r, -q2_r, cvt)
            new_cos = max(0.0, round(float(cur_im1["ct1"] or 0) + float(cur_im1["ct2"] or 0) - ct1_r - ct2_r, 2))
            nc1, nc2 = split_dual_cost(nq1, nq2, new_cos, cvt)
            naq1, naq2 = add_dual_qty(nq1, nq2, -float(cur_im1["rq1"] or 0), -float(cur_im1["rq2"] or 0), cvt)
            nac1 = max(0.0, round(nc1 - float(cur_im1["rc1"] or 0), 2))
            nac2 = max(0.0, round(nc2 - float(cur_im1["rc2"] or 0), 2))
            db.execute(text("""
                UPDATE iszdta."BIKIM1"
                SET "QT1IM1" = :qt1, "QT2IM1" = :qt2, "CT1IM1" = :ct1, "CT2IM1" = :ct2,
                    "AQ1IM1" = :aq1, "AQ2IM1" = :aq2, "AC1IM1" = :ac1, "AC2IM1" = :ac2
                WHERE TRIM("CMPIM1") = :cmp AND TRIM("ITNIM1") = :prd
                  AND TRIM(COALESCE("COLIM1", '')) = :col AND TRIM(COALESCE("SERIM1", '')) = :ser
                  AND TRIM(COALESCE("WHSIM1", '')) = :wh
            """), {
                "cmp": cmp_val, "prd": r["prd"], "col": r["col"], "ser": r["ser"], "wh": r["wh"],
                "qt1": nq1, "qt2": nq2, "ct1": nc1, "ct2": nc2,
                "aq1": naq1, "aq2": naq2, "ac1": nac1, "ac2": nac2,
            })
        db.execute(sql_rev_im3, {
            "cmp": cmp_val, "prd": r["prd"], "col": r["col"], "ser": r["ser"], "wh": r["wh"],
            "q1": q1_r, "q2": q2_r,
        })

    # Also reverse old MINYM3 on BIKYM3 (AS/400 RTNYM3) before updating/cancelling
    dno_str = str(rv_num)
    dno_pad = str(rv_num).zfill(6)
    old_ym1 = db.execute(text("""
        SELECT TRIM("VNOYM1") AS vno, COALESCE("AMTYM1", 0) AS amt
        FROM iszdta."BIKYM1"
        WHERE TRIM("CMPYM1") = :cmp
          AND TRIM("DCDYM1") = '602'
          AND TRIM(COALESCE(CAST("INVYM1" AS TEXT), '')) IN (:dno_str, :dno_pad)
          AND COALESCE(TRIM("STSYM1"), 'A') = 'A'
        LIMIT 1
    """), {"cmp": cmp_val, "dno_str": dno_str, "dno_pad": dno_pad}).mappings().first()
    if old_ym1 and float(old_ym1["amt"] or 0) > 0:
        db.execute(text("""
            UPDATE iszdta."BIKYM3"
            SET "MINYM3" = GREATEST(0, COALESCE("MINYM3", 0) - :amt)
            WHERE TRIM("VNOYM3") = :vno
        """), {"vno": old_ym1["vno"], "amt": float(old_ym1["amt"])})


def _upsert_im3_im4_and_sty(
    db: Session,
    cmp_val: str,
    brn_val: str,
    dcd_val: str,
    rv_num: int,
    seq_no: int,
    dep_val: str,
    vno_val: str,
    prd: str,
    col: str,
    ser: str,
    eng: str,
    wh: str,
    q1: float,
    q2: float,
    u1: float,
    u2: float,
    wl1_amt: float,
    wl2_amt: float,
    line_amt1: float,
    line_amt2: float,
    rec_date_num: int,
    cdt_num: int,
    note_str: str,
    ord_str: str,
    crt_val: int,
    abb_str: str,
):
    """
    Execute AS/400 UPDIM3 (BIKIM3 Lot Stock), UPDIM4 (BIKIM4 Lot Movement),
    and BIKSTY (Serial / Chassis Master Registry when SER is present).
    """
    # 1. UPDIM3: Find next LOTIM3 for (CMPIM3, ITNIM3, COLIM3, SERIM3, WHSIM3)
    max_lot = int(db.execute(text("""
        SELECT COALESCE(MAX("LOTIM3"), 0)
        FROM iszdta."BIKIM3"
        WHERE TRIM("CMPIM3") = :cmp
          AND TRIM("ITNIM3") = :prd
          AND TRIM(COALESCE("COLIM3", '')) = :col
          AND TRIM(COALESCE("SERIM3", '')) = :ser
          AND TRIM(COALESCE("WHSIM3", '')) = :wh
    """), {"cmp": cmp_val, "prd": prd, "col": col, "ser": ser, "wh": wh}).scalar() or 0)

    db.execute(text("""
        INSERT INTO iszdta."BIKIM3" (
            "STSIM3", "CMPIM3", "ITNIM3", "COLIM3", "SERIM3", "WHSIM3",
            "LOTIM3", "QT1IM3", "QT2IM3", "CT1IM3", "CT2IM3", "CDTIM3"
        ) VALUES (
            'A', :cmp, :prd, :col, :ser, :wh,
            :lot, :qt1, :qt2, :ct1, :ct2, :cdt
        )
    """), {
        "cmp": cmp_val,
        "prd": prd,
        "col": col,
        "ser": ser,
        "wh": wh,
        "lot": max_lot + 1,
        "qt1": round(q1, 2),
        "qt2": round(q2, 2),
        "ct1": round(wl1_amt, 2),
        "ct2": round(wl2_amt, 2),
        "cdt": cdt_num,
    })

    # 2. UPDIM4: Insert Lot Movement record
    db.execute(text("""
        INSERT INTO iszdta."BIKIM4" (
            "STSIM4", "CMPIM4", "BRNIM4", "ITNIM4", "COLIM4", "SERIM4",
            "IDTIM4", "MOVIM4", "DCDIM4", "DNOIM4", "SEQIM4", "DEPIM4",
            "DESIM4", "FWHIM4", "TWHIM4", "QT1IM4", "QT2IM4", "CT1IM4",
            "CT2IM4", "AT1IM4", "AT2IM4", "UC1IM4", "UC2IM4", "UP1IM4",
            "UP2IM4", "ORDIM4", "VNOIM4", "VCTIM4", "ABBIM4"
        ) VALUES (
            'A', :cmp, :brn, :prd, :col, :ser,
            :idt, '11', :dcd, :dno, :seq, :dep,
            :des, :fwh, :twh, :qt1, :qt2, :ct1,
            :ct2, :at1, :at2, :uc1, :uc2, 0.0,
            0.0, :ord, :vno, :vct, :abb
        )
    """), {
        "cmp": cmp_val,
        "brn": brn_val,
        "prd": prd,
        "col": col,
        "ser": ser,
        "idt": rec_date_num,
        "dcd": dcd_val,
        "dno": rv_num,
        "seq": seq_no,
        "dep": dep_val,
        "des": note_str,
        "fwh": wh,
        "twh": wh,
        "qt1": round(q1, 2),
        "qt2": round(q2, 2),
        "ct1": round(wl1_amt, 2),
        "ct2": round(wl2_amt, 2),
        "at1": round(line_amt1, 2),
        "at2": round(line_amt2, 2),
        "uc1": u1,
        "uc2": u2,
        "ord": ord_str,
        "vno": vno_val,
        "vct": crt_val,
        "abb": abb_str,
    })

    # 3. BIKSTY: Upsert Serial / Chassis Registry when SER is non-blank (APM140 lines 3261-3279)
    if ser:
        vm1_row = db.execute(text("""
            SELECT TRIM(COALESCE("ENMVM1", '')) AS enm,
                   TRIM(COALESCE("TNMVM1", '')) AS tnm
            FROM iszdta."BIKVM1"
            WHERE TRIM("VNOVM1") = :vno
            LIMIT 1
        """), {"vno": vno_val}).mappings().first()
        enm_str = (vm1_row["enm"] if vm1_row else "")[:40]
        tnm_str = (vm1_row["tnm"] if vm1_row else "")[:40]
        acc_sty = f"{cmp_val}{dep_val}"[:4]

        sty_exists = db.execute(text("""
            SELECT 1 FROM iszdta."BIKSTY" WHERE TRIM("SERSTY") = :ser LIMIT 1
        """), {"ser": ser}).first()

        if sty_exists:
            db.execute(text("""
                UPDATE iszdta."BIKSTY"
                SET "STSSTY" = 'A',
                    "ECUSTY" = :enm,
                    "TCUSTY" = :tnm,
                    "CNOSTY" = :vno,
                    "ACCSTY" = :acc,
                    "SNOSTY" = :eng
                WHERE TRIM("SERSTY") = :ser
            """), {"ser": ser, "enm": enm_str, "tnm": tnm_str, "vno": vno_val, "acc": acc_sty, "eng": eng})
        else:
            db.execute(text("""
                INSERT INTO iszdta."BIKSTY" (
                    "SERSTY", "STSSTY", "EATSTY", "TATSTY",
                    "ECUSTY", "TCUSTY", "CNOSTY", "ACCSTY", "SNOSTY"
                ) VALUES (
                    :ser, 'A', '', '',
                    :enm, :tnm, :vno, :acc, :eng
                )
            """), {"ser": ser, "enm": enm_str, "tnm": tnm_str, "vno": vno_val, "acc": acc_sty, "eng": eng})


def _upsert_pv1_and_ym3(
    db: Session,
    year_val: int,
    cmp_val: str,
    brn_val: str,
    dep_val: str,
    dcd_val: str,
    rv_num: int,
    rno_val: str,
    vno_val: str,
    rec_date_num: int,
    del_date_num: int,
    due_date_num: int,
    crt_val: int,
    first_prd: str,
    first_col: str,
    first_ser: str,
    before_vat: float,
    vat_val: float,
    net_val: float,
    vat_flag_str: str,
    vte_val: str,
    vat_pct_val: float,
    abb_str: str,
):
    """
    Execute AS/400 UPDPV1 (iszdta."BIKPV1" Purchase VAT Tax Register)
    and UPDYM3 (iszdta."BIKYM3" Vendor Credit Balance MINYM3).
    """
    gl_dcd = "405" if dcd_val == "611" else "404"
    rcd_pv1 = "602" if vte_val in ("1", "3") else "600"

    db.execute(text("""
        DELETE FROM iszdta."BIKPV1"
        WHERE TRIM("CMPPV1") = :cmp
          AND TRIM("BRNPV1") = :brn
          AND "YARPV1" = :yar
          AND TRIM(COALESCE("RDCPV1", '')) = :gl_dcd
          AND ("RDNPV1" = :dno OR (TRIM("VNOPV1") = :vno AND TRIM("RNOPV1") = :rno AND COALESCE(TRIM("STSPV1"), 'A') = 'I'))
    """), {"cmp": cmp_val, "brn": brn_val, "yar": year_val, "gl_dcd": gl_dcd, "dno": rv_num, "vno": vno_val, "rno": rno_val})

    vm1_info = db.execute(text("""
        SELECT TRIM(COALESCE("TNMVM1", '')) AS tnm,
               TRIM(COALESCE("REGVM1", '')) AS reg,
               TRIM(COALESCE("AREVM1", '')) AS are
        FROM iszdta."BIKVM1"
        WHERE TRIM("VNOVM1") = :vno
        LIMIT 1
    """), {"vno": vno_val}).mappings().first()
    tnm_pv1 = (vm1_info["tnm"] if vm1_info else "")[:40]
    reg_pv1 = (vm1_info["reg"] if vm1_info else "")[:1]
    are_pv1 = (vm1_info["are"] if vm1_info else "")[:1]

    db.execute(text("""
        INSERT INTO iszdta."BIKPV1" (
            "STSPV1", "YARPV1", "CMPPV1", "BRNPV1", "DEPPV1",
            "RCDPV1", "RNOPV1", "RSQPV1", "RDVPV1", "SERPV1",
            "VNOPV1", "REGPV1", "AREPV1", "SUBPV1", "AMPPV1",
            "VTPPV1", "AGPPV1", "ASGPV1", "ATPPV1", "ARNPV1",
            "TNMPV1", "ORTPV1", "CPSPV1", "SDTPV1", "CRTPV1",
            "TTPPV1", "RDCPV1", "RDNPV1", "RSEPV1", "RDTPV1",
            "DDTPV1", "SHPPV1", "SBNPV1", "PRDPV1", "COLPV1",
            "CYTPV1", "CYRPV1", "AC1PV1", "AC2PV1", "AT1PV1",
            "AT2PV1", "VATPV1", "VTEPV1", "VPCPV1", "VAMPV1",
            "VDNPV1", "VUPPV1", "VTMPV1", "PRTPV1", "ABBPV1",
            "VPRPV1"
        ) VALUES (
            'A', :yar, :cmp, :brn, :dep,
            :rcd, :rno, 1, :rdv, :ser,
            :vno, :reg, :are, ' ', ' ',
            :vte, '5', '4', '10', '00',
            :tnm, 'P', ' ', :rdv, :crt,
            'C', :rdc, :dno, 1, :rdt,
            :ddt, ' ', :brn, :prd, :col,
            'BHT', 1.0, :bvat, 0.0, :bvat,
            0.0, :vat_flag, :vte, :vpc, :vam,
            0, :vup, 0, 'N', :abb,
            :vpr
        )
    """), {
        "yar": year_val,
        "cmp": cmp_val,
        "brn": brn_val,
        "dep": dep_val,
        "rcd": rcd_pv1,
        "rno": rno_val,
        "rdv": del_date_num,
        "ser": first_ser,
        "vno": vno_val,
        "reg": reg_pv1,
        "are": are_pv1,
        "vte": vte_val,
        "tnm": tnm_pv1,
        "crt": crt_val,
        "rdc": gl_dcd,
        "dno": rv_num,
        "rdt": rec_date_num,
        "ddt": due_date_num,
        "prd": first_prd,
        "col": first_col,
        "bvat": round(before_vat, 2),
        "vat_flag": vat_flag_str,
        "vpc": vat_pct_val,
        "vam": round(vat_val, 2),
        "vup": "Y" if vte_val == "3" else "N",
        "abb": abb_str,
        "vpr": (del_date_num // 100) if vte_val == "3" else 0,
    })

    # UPDYM3: Add net_val to MINYM3 in BIKYM3
    db.execute(text("""
        UPDATE iszdta."BIKYM3"
        SET "MINYM3" = COALESCE("MINYM3", 0) + :amt
        WHERE TRIM("VNOYM3") = :vno
    """), {"vno": vno_val, "amt": round(net_val, 2)})


def _insert_gmm_mirror_entries(
    db: Session,
    cmp_val: str,
    brn_val: str,
    year_val: int,
    month_val: int,
    gl_dcd: str,
    rv_num: int,
    net_val: float,
    rec_date_num: int,
    vno_val: str,
    rcd_val: str,
    rno_val: str,
    today_num: int,
    time_num: int,
    entries_to_save: list,
):
    """
    Mirror GSKGT1 G/L entries into iszdta."GSKGMM" (AS/400 FSTCG1/UPDGT1..UPDGT6).
    """
    db.execute(text("""
        DELETE FROM iszdta."GSKGMM"
        WHERE TRIM("CMPGMM") = :cmp AND TRIM("DCDGMM") = :dcd AND "DNOGMM" = :dno
    """), {"cmp": cmp_val, "dcd": gl_dcd, "dno": rv_num})

    sql_ins_gmm = text("""
        INSERT INTO iszdta."GSKGMM" (
            "STSGMM", "YARGMM", "CMPGMM", "BRNGMM", "PRDGMM",
            "DCDGMM", "DNOGMM", "SEQGMM", "BATGMM", "DDTGMM",
            "NARGMM", "RVCGMM", "RCDGMM", "RNOGMM", "RSQGMM",
            "RDTGMM", "PFXGMM", "AGPGMM", "ASGGMM", "ATPGMM",
            "ARNGMM", "DCRGMM", "AMTGMM", "CHQGMM", "BNOGMM",
            "VATGMM", "LNKGMM", "USRGMM", "UDTGMM", "TIMGMM"
        ) VALUES (
            'A', :yar, :cmp, :brn, :prd,
            :dcd, :dno, :seq, :bat, :ddt,
            :nar, :rvc, :rcd, :rno, 1,
            :rdt, :pfx, :agp, :asg, :atp,
            :arn, :dcr, :amt, ' ', 0,
            :vat, ' ', 'ADMIN', :udt, :tim
        )
    """)
    for entry in entries_to_save:
        db.execute(sql_ins_gmm, {
            "yar": year_val,
            "cmp": cmp_val,
            "brn": brn_val,
            "prd": month_val,
            "dcd": gl_dcd,
            "dno": rv_num,
            "seq": entry["seq"],
            "bat": round(net_val, 2),
            "ddt": rec_date_num,
            "nar": entry["nar"],
            "rvc": vno_val,
            "rcd": rcd_val,
            "rno": rno_val,
            "rdt": rec_date_num,
            "pfx": entry["pfx"],
            "agp": entry["agp"],
            "asg": entry["asg"],
            "atp": entry["atp"],
            "arn": entry["arn"],
            "dcr": entry["dcr"],
            "amt": round(entry["amt"], 2),
            "vat": entry["vat"],
            "udt": today_num,
            "tim": time_num,
        })


def _upsert_im1_stock_row(
    db: Session,
    cmp_val: str,
    prd: str,
    col: str,
    ser: str,
    wh: str,
    q1: float,
    q2: float,
    wl1_amt: float,
    wl2_amt: float,
    itc: str,
    brd: str,
    srs: str,
    cdt_num: int,
):
    """
    Upsert a stock item row into iszdta."BIKIM1" (AS/400 UPDIM1 subroutine).
    If row exists with STSIM1='A', adds QT1IM1/QT2IM1 and CT1IM1/CT2IM1 and recalculates AQ1/AQ2/AC1/AC2.
    Otherwise inserts or overwrites with fresh quantities and costs.
    """
    existing_im1 = db.execute(text("""
        SELECT "STSIM1",
               COALESCE("QT1IM1", 0) AS qt1,
               COALESCE("QT2IM1", 0) AS qt2,
               COALESCE("CT1IM1", 0) AS ct1,
               COALESCE("CT2IM1", 0) AS ct2,
               COALESCE("RQ1IM1", 0) AS rq1,
               COALESCE("RQ2IM1", 0) AS rq2,
               COALESCE("RC1IM1", 0) AS rc1,
               COALESCE("RC2IM1", 0) AS rc2
        FROM iszdta."BIKIM1"
        WHERE TRIM("CMPIM1") = :cmp
          AND TRIM("ITNIM1") = :prd
          AND TRIM(COALESCE("COLIM1", '')) = :col
          AND TRIM(COALESCE("SERIM1", '')) = :ser
          AND TRIM(COALESCE("WHSIM1", '')) = :wh
        LIMIT 1
    """), {"cmp": cmp_val, "prd": prd, "col": col, "ser": ser, "wh": wh}).mappings().first()

    cvt = _get_item_cvt(db, prd)
    if existing_im1 is not None:
        if str(existing_im1["STSIM1"] or "").strip() == "A":
            new_qt1, new_qt2 = add_dual_qty(existing_im1["qt1"], existing_im1["qt2"], q1, q2, cvt)
            tot_cos = round(float(existing_im1["ct1"]) + float(existing_im1["ct2"]) + float(wl1_amt) + float(wl2_amt), 2)
            new_ct1, new_ct2 = split_dual_cost(new_qt1, new_qt2, tot_cos, cvt)
            rq1 = float(existing_im1["rq1"])
            rq2 = float(existing_im1["rq2"])
            rc1 = float(existing_im1["rc1"])
            rc2 = float(existing_im1["rc2"])
        else:
            new_qt1, new_qt2 = add_dual_qty(0, 0, q1, q2, cvt)
            tot_cos = round(float(wl1_amt) + float(wl2_amt), 2)
            new_ct1, new_ct2 = split_dual_cost(new_qt1, new_qt2, tot_cos, cvt)
            rq1, rq2, rc1, rc2 = 0.0, 0.0, 0.0, 0.0

        new_aq1, new_aq2 = add_dual_qty(new_qt1, new_qt2, -rq1, -rq2, cvt)
        new_ac1 = max(0.0, round(new_ct1 - rc1, 2))
        new_ac2 = max(0.0, round(new_ct2 - rc2, 2))

        db.execute(text("""
            UPDATE iszdta."BIKIM1"
            SET "STSIM1" = 'A',
                "QT1IM1" = :qt1,
                "QT2IM1" = :qt2,
                "CT1IM1" = :ct1,
                "CT2IM1" = :ct2,
                "RQ1IM1" = :rq1,
                "RQ2IM1" = :rq2,
                "RC1IM1" = :rc1,
                "RC2IM1" = :rc2,
                "AQ1IM1" = :aq1,
                "AQ2IM1" = :aq2,
                "AC1IM1" = :ac1,
                "AC2IM1" = :ac2,
                "ITCIM1" = :itc,
                "BRDIM1" = :brd,
                "SRSIM1" = :srs,
                "CDTIM1" = :cdt,
                "RSSIM1" = '3'
            WHERE TRIM("CMPIM1") = :cmp
              AND TRIM("ITNIM1") = :prd
              AND TRIM(COALESCE("COLIM1", '')) = :col
              AND TRIM(COALESCE("SERIM1", '')) = :ser
              AND TRIM(COALESCE("WHSIM1", '')) = :wh
        """), {
            "cmp": cmp_val,
            "prd": prd,
            "col": col,
            "ser": ser,
            "wh": wh,
            "qt1": new_qt1,
            "qt2": new_qt2,
            "ct1": new_ct1,
            "ct2": new_ct2,
            "rq1": rq1,
            "rq2": rq2,
            "rc1": rc1,
            "rc2": rc2,
            "aq1": new_aq1,
            "aq2": new_aq2,
            "ac1": new_ac1,
            "ac2": new_ac2,
            "itc": itc,
            "brd": brd,
            "srs": srs,
            "cdt": cdt_num,
        })
    else:
        db.execute(text("""
            INSERT INTO iszdta."BIKIM1" (
                "STSIM1", "CMPIM1", "ITNIM1", "COLIM1", "SERIM1", "WHSIM1",
                "QT1IM1", "QT2IM1", "CT1IM1", "CT2IM1",
                "RQ1IM1", "RQ2IM1", "RC1IM1", "RC2IM1",
                "AQ1IM1", "AQ2IM1", "AC1IM1", "AC2IM1",
                "ITCIM1", "BRDIM1", "SRSIM1", "CDTIM1", "RSSIM1"
            ) VALUES (
                'A', :cmp, :prd, :col, :ser, :wh,
                :qt1, :qt2, :ct1, :ct2,
                0, 0, 0, 0,
                :qt1, :qt2, :ct1, :ct2,
                :itc, :brd, :srs, :cdt, '3'
            )
        """), {
            "cmp": cmp_val,
            "prd": prd,
            "col": col,
            "ser": ser,
            "wh": wh,
            "qt1": round(q1, 2),
            "qt2": round(q2, 2),
            "ct1": round(wl1_amt, 2),
            "ct2": round(wl2_amt, 2),
            "itc": itc,
            "brd": brd,
            "srs": srs,
            "cdt": cdt_num,
        })


def _sync_pt1_and_ym1(
    db: Session,
    req: APM130ReceiptCreate,
    rv_num: int,
    year_val: int,
    rec_date_num: int,
    del_date_num: int,
    due_date_num: int,
    total_rec_amt: float,
    before_vat: float,
    vat_val: float,
    net_val: float,
):
    """
    Sync BIKPT1 (UPDPT1), BIKIM1 (UPDIM1), BIKIM2 (UPDIM2), BIKIT1 (UPDIT1), and BIKYM1 (UPDYM1)
    following AS/400 APM130 RPG specification (UPDVAL subroutine lines 3567-3596).
    """
    cmp_val = req.company_code.strip()[:2]
    brn_val = req.branch_code.strip()[:2]
    dcd_val = req.doc_code.strip()[:3]
    dep_val = req.dept_code.strip()[:2]
    vno_val = req.vendor_code.strip()[:5]
    rno_val = req.delivery_note_no.strip()[:15]
    wh_val = req.warehouse_code.strip()[:3]
    is_vat_inc = (req.vat_included == "I" or req.vat_flag == "I")
    vat_flag_str = (req.vat_flag or "Y").strip()[:1]
    vat_pct_val = float(req.vat_pct or 7.0)
    crt_val = int(req.credit_term or 30)

    # 1. Remove old BIKPT1, BIKIM2, and BIKIT1 rows for this RV and insert fresh rows
    db.execute(text("""
        DELETE FROM iszdta."BIKPT1"
        WHERE TRIM("CMPPT1") = :cmp AND TRIM("DCDPT1") = :dcd AND "DNOPT1" = :dno
    """), {"cmp": cmp_val, "dcd": dcd_val, "dno": rv_num})

    db.execute(text("""
        DELETE FROM iszdta."BIKIM2"
        WHERE TRIM("CMPIM2") = :cmp AND TRIM("DCDIM2") = :dcd AND "DNOIM2" = :dno
    """), {"cmp": cmp_val, "dcd": dcd_val, "dno": rv_num})

    db.execute(text("""
        DELETE FROM iszdta."BIKIM4"
        WHERE TRIM("CMPIM4") = :cmp AND TRIM("DCDIM4") = :dcd AND "DNOIM4" = :dno
    """), {"cmp": cmp_val, "dcd": dcd_val, "dno": rv_num})

    db.execute(text("""
        DELETE FROM iszdta."BIKIT1"
        WHERE TRIM("CMPIT1") = :cmp AND TRIM("DCDIT1") = :dcd AND "DNOIT1" = :dno
    """), {"cmp": cmp_val, "dcd": dcd_val, "dno": rv_num})

    sql_ins_pt1 = text("""
        INSERT INTO iszdta."BIKPT1" (
            "STSPT1", "YARPT1", "CMPPT1", "BRNPT1", "DCDPT1", "DNOPT1", "SEQPT1",
            "DODPT1", "DEPPT1", "RCDPT1", "RNOPT1", "RSQPT1", "RDVPT1", "RATPT1",
            "SERPT1", "VNOPT1", "VTPPT1", "ORTPT1", "SDTPT1", "CRTPT1", "TTPPT1",
            "RDCPT1", "RDNPT1", "RSEPT1", "RDTPT1", "DDTPT1", "PRDPT1", "COLPT1",
            "PURPT1", "STKPT1", "QTPPT1", "PUPPT1", "QO1PT1", "QO2PT1", "QR1PT1",
            "QR2PT1", "CYTPT1", "CYRPT1", "UC1PT1", "UC2PT1", "AC1PT1", "AC2PT1",
            "AT1PT1", "AT2PT1", "MOVPT1", "FWHPT1", "TWHPT1", "NTEPT1", "VATPT1",
            "VTEPT1", "VPCPT1", "VAMPT1", "PRTPT1", "ABBPT1", "USRPT1"
        ) VALUES (
            'A', :yar, :cmp, :brn, :dcd, :dno, :seq,
            :dod, :dep, '602', :rno, :rsq, :rdv, :rat,
            :ser, :vno, :vtp, 'P', :sdt, :crt, 'C',
            :rdc, :rdn, :rse, :rdt, :ddt, :prd, :col,
            'B', 'B', '1', 'Y', :qo1, :qo2, :qr1,
            :qr2, 'BHT', 1.0, :uc1, :uc2, :ac1, :ac2,
            :at1, :at2, '11', :fwh, :twh, :nte, :vat_flag,
            :vte, :vpc, :vam, 'N', 'REC', 'ADMIN'
        )
    """)

    sql_ins_im2 = text("""
        INSERT INTO iszdta."BIKIM2" (
            "STSIM2", "CMPIM2", "BRNIM2", "ITNIM2", "COLIM2", "SERIM2",
            "IDTIM2", "MOVIM2", "DCDIM2", "DNOIM2", "SEQIM2", "DEPIM2",
            "DESIM2", "FWHIM2", "TWHIM2", "QT1IM2", "QT2IM2", "CT1IM2",
            "CT2IM2", "AT1IM2", "AT2IM2", "UC1IM2", "UC2IM2", "UP1IM2",
            "UP2IM2", "RORIM2", "ORDIM2", "VNOIM2", "VCTIM2", "ABBIM2"
        ) VALUES (
            'A', :cmp, :brn, :prd, :col, :ser,
            :idt, '11', :dcd, :dno, :seq, :dep,
            :des, :fwh, :twh, :qt1, :qt2, :ct1,
            :ct2, :at1, :at2, :uc1, :uc2, 0.0,
            0.0, :ror, :ord, :vno, :vct, 'REC'
        )
    """)

    sql_ins_it1 = text("""
        INSERT INTO iszdta."BIKIT1" (
            "STSIT1", "CMPIT1", "BRNIT1", "DCDIT1", "DNOIT1", "SEQIT1",
            "IDTIT1", "RCDIT1", "RNOIT1", "RSQIT1", "RDCIT1", "RDNIT1", "RDSIT1",
            "RDDIT1", "RATIT1", "DEPIT1", "ITNIT1", "COLIT1", "SERIT1", "MOVIT1",
            "DESIT1", "FWHIT1", "TWHIT1", "STKIT1", "QT1IT1", "QT2IT1", "CYTIT1",
            "CYRIT1", "CC1IT1", "CC2IT1", "CT1IT1", "CT2IT1", "AT1IT1", "AT2IT1",
            "UC1IT1", "UC2IT1", "UP1IT1", "UP2IT1", "RORIT1", "ORDIT1", "VNOIT1",
            "VCRIT1", "VATIT1", "VPCIT1", "VAMIT1", "ABBIT1", "LOTIT1"
        ) VALUES (
            'A', :cmp, :brn, :dcd, :dno, :seq,
            :idt, '602', :dno, :seq, '602', :rno, :seq,
            :rdd, :rat, :dep, :prd, :col, :ser, '11',
            :des, :fwh, :twh, 'B', :qt1, :qt2, 'BHT',
            1.0, :ct1, :ct2, :ct1, :ct2, :at1, :at2,
            :uc1, :uc2, 0.0, 0.0, :ror, :ord, :vno,
            :vcr, :vat_flag, :vpc, :vam, 'REC', 0
        )
    """)

    for idx, item in enumerate(req.items, start=1):
        prd_str = item.item_code.strip()[:20]
        cvt = _get_item_cvt(db, prd_str)
        raw_q1 = float(item.received_qty1 if item.received_qty1 is not None else item.received_qty)
        raw_q2 = float(item.received_qty2 if item.received_qty2 is not None else 0.0)
        q1, q2 = add_dual_qty(0, 0, raw_q1, raw_q2, cvt)
        u1 = round(float(item.unit_cost1 if item.unit_cost1 is not None else item.unit_cost), 2)
        u2 = round(float(item.unit_cost2 if item.unit_cost2 is not None else 0.0), 3) if cvt > 1 else 0.0
        if cvt > 1 and u1 > 0 and u2 == 0:
            u2 = calc_level2_unit(u1, cvt)
        line_amt1 = round(q1 * u1, 2)
        line_amt2 = round(q2 * u2, 2)
        line_amt = round(line_amt1 + line_amt2, 2)
        wl1_amt = round(line_amt1 / 1.07, 2) if is_vat_inc else line_amt1
        wl2_amt = round(line_amt2 / 1.07, 2) if is_vat_inc else line_amt2
        note_str = (item.note or req.remark or "").strip()[:25]
        col_str = (item.color_code or "").strip()[:4]
        ser_str = (item.chassis_no or "").strip()[:20]
        po_str = str(item.po_no or "")[:10]

        db.execute(sql_ins_pt1, {
            "yar": year_val,
            "cmp": cmp_val,
            "brn": brn_val,
            "dcd": dcd_val,
            "dno": rv_num,
            "seq": idx,
            "dod": rec_date_num,
            "dep": dep_val,
            "rno": rno_val,
            "rsq": idx,
            "rdv": del_date_num,
            "rat": round(net_val, 2),
            "ser": ser_str,
            "vno": vno_val,
            "vtp": req.vat_type.strip()[:2],
            "sdt": del_date_num,
            "crt": crt_val,
            "rdc": "501" if dcd_val == "611" else "502",
            "rdn": item.po_no,
            "rse": item.po_seq_no,
            "rdt": rec_date_num,
            "ddt": due_date_num,
            "prd": prd_str,
            "col": col_str,
            "qo1": item.order_qty1 if item.order_qty1 is not None else item.order_qty,
            "qo2": item.order_qty2 if item.order_qty2 is not None else 0.0,
            "qr1": q1,
            "qr2": q2,
            "uc1": u1,
            "uc2": u2,
            "ac1": line_amt1,
            "ac2": line_amt2,
            "at1": line_amt,
            "at2": 0.0,
            "fwh": wh_val,
            "twh": wh_val,
            "nte": note_str,
            "vat_flag": vat_flag_str,
            "vte": (req.vat_type or "1").strip()[:1],
            "vpc": vat_pct_val,
            "vam": round(vat_val, 2),
        })

        # Look up item master BIKPM1 for STKPM1, ITCPM1, BRDPM1, SRSPM1
        pm1_row = db.execute(text("""
            SELECT COALESCE(TRIM("STKPM1"), 'N') AS stk,
                   TRIM(COALESCE("ITCPM1", '')) AS itc,
                   TRIM(COALESCE("BRDPM1", '')) AS brd,
                   TRIM(COALESCE("SRSPM1", '')) AS srs
            FROM iszdta."BIKPM1"
            WHERE TRIM("ITNPM1") = :prd
            LIMIT 1
        """), {"prd": prd_str}).mappings().first()

        is_stk = (pm1_row and pm1_row["stk"] == "Y")
        if is_stk:
            _upsert_im1_stock_row(
                db=db,
                cmp_val=cmp_val,
                prd=prd_str,
                col=col_str,
                ser=ser_str,
                wh=wh_val,
                q1=q1,
                q2=q2,
                wl1_amt=wl1_amt,
                wl2_amt=wl2_amt,
                itc=(pm1_row["itc"] or "")[:4],
                brd=(pm1_row["brd"] or "")[:3],
                srs=(pm1_row["srs"] or "")[:3],
                cdt_num=del_date_num,
            )

            db.execute(sql_ins_im2, {
                "cmp": cmp_val,
                "brn": brn_val,
                "prd": prd_str,
                "col": col_str,
                "ser": ser_str,
                "idt": rec_date_num,
                "dcd": dcd_val,
                "dno": rv_num,
                "seq": idx,
                "dep": dep_val,
                "des": note_str,
                "fwh": wh_val,
                "twh": wh_val,
                "qt1": q1,
                "qt2": q2,
                "ct1": wl1_amt,
                "ct2": wl2_amt,
                "at1": line_amt1,
                "at2": line_amt2,
                "uc1": u1,
                "uc2": u2,
                "ror": po_str,
                "ord": po_str,
                "vno": vno_val,
                "vct": crt_val,
            })

            _upsert_im3_im4_and_sty(
                db=db,
                cmp_val=cmp_val,
                brn_val=brn_val,
                dcd_val=dcd_val,
                rv_num=rv_num,
                seq_no=idx,
                dep_val=dep_val,
                vno_val=vno_val,
                prd=prd_str,
                col=col_str,
                ser=ser_str,
                eng=(getattr(item, "engine_no", None) or "").strip()[:20],
                wh=wh_val,
                q1=q1,
                q2=q2,
                u1=u1,
                u2=u2,
                wl1_amt=wl1_amt,
                wl2_amt=wl2_amt,
                line_amt1=line_amt1,
                line_amt2=line_amt2,
                rec_date_num=rec_date_num,
                cdt_num=del_date_num,
                note_str=note_str,
                ord_str=po_str,
                crt_val=crt_val,
                abb_str="REC",
            )

        # UPDIT1 runs for all items
        db.execute(sql_ins_it1, {
            "yar": year_val,
            "cmp": cmp_val,
            "brn": brn_val,
            "dcd": dcd_val,
            "dno": rv_num,
            "seq": idx,
            "idt": rec_date_num,
            "rno": rno_val,
            "rdd": del_date_num,
            "rat": round(net_val, 2),
            "dep": dep_val,
            "prd": prd_str,
            "col": col_str,
            "ser": ser_str,
            "des": note_str,
            "fwh": wh_val,
            "twh": wh_val,
            "qt1": q1,
            "qt2": q2,
            "ct1": wl1_amt,
            "ct2": wl2_amt,
            "at1": line_amt1,
            "at2": line_amt2,
            "uc1": u1,
            "uc2": u2,
            "ror": po_str,
            "ord": po_str,
            "vno": vno_val,
            "vcr": crt_val,
            "vat_flag": vat_flag_str,
            "vpc": vat_pct_val,
            "vam": round(vat_val, 2),
        })

    # 2. Upsert BIKYM1 (A/P Open Invoice Master — UPDYM1)
    # Only delete the BIKYM1 record belonging to this specific receipt (INVYM1 = rv_num)
    # or a previously cancelled ('I') record with the same key
    dno_str = str(rv_num)
    dno_pad = str(rv_num).zfill(6)
    db.execute(text("""
        DELETE FROM iszdta."BIKYM1"
        WHERE TRIM("CMPYM1") = :cmp
          AND TRIM("DCDYM1") = '602'
          AND (
              TRIM(COALESCE(CAST("INVYM1" AS TEXT), '')) IN (:dno_str, :dno_pad)
              OR (TRIM("VNOYM1") = :vno AND TRIM("DNOYM1") = :dno AND COALESCE(TRIM("STSYM1"), 'A') = 'I')
          )
    """), {"cmp": cmp_val, "vno": vno_val, "dno": rno_val, "dno_str": dno_str, "dno_pad": dno_pad})

    first_item = req.items[0] if req.items else None
    first_po = first_item.po_no if first_item else 0
    first_ser = (first_item.chassis_no or "").strip()[:20] if first_item else ""

    # Calculate any already-approved amount in BIKRT3 (APM260) or paid amount in BIKYM2 (APM270)
    # so editing a receipt preserves the remaining BALYM1 / AVBYM1 / AVCYM1
    rt3_app_amt = float(db.execute(text("""
        SELECT COALESCE(SUM(COALESCE("AMTRT3", 0) + COALESCE("CATRT3", 0)), 0)
        FROM iszdta."BIKRT3"
        WHERE "DCDRT3" = '171'
          AND COALESCE(TRIM("STSRT3"), 'A') = 'A'
          AND TRIM("CMPRT3") = :cmp
          AND TRIM("VNORT3") = :vno
          AND TRIM("RDNRT3") = :dno
    """), {"cmp": cmp_val, "vno": vno_val, "dno": rno_val}).scalar() or 0.0)

    ym2_paid_amt = float(db.execute(text("""
        SELECT COALESCE(SUM(COALESCE("AMTYM2", 0)), 0)
        FROM iszdta."BIKYM2"
        WHERE "DCDYM2" = '171'
          AND COALESCE(TRIM("STSYM2"), 'A') = 'A'
          AND TRIM("CMPYM2") = :cmp
          AND TRIM("VNOYM2") = :vno
          AND TRIM("RDNYM2") = :dno
    """), {"cmp": cmp_val, "vno": vno_val, "dno": rno_val}).scalar() or 0.0)

    amt_val = round(net_val, 2)
    bal_val = round(max(0.0, amt_val - ym2_paid_amt), 2)
    avb_val = round(max(0.0, min(bal_val, amt_val - rt3_app_amt)), 2)

    sql_ins_ym1 = text("""
        INSERT INTO iszdta."BIKYM1" (
            "STSYM1", "YARYM1", "VNOYM1", "CMPYM1", "BRNYM1", "IDTYM1",
            "DCDYM1", "DNOYM1", "SEQYM1", "DEPYM1", "PRTYM1", "PRCYM1",
            "CQPYM1", "CQSYM1", "ATPYM1", "CYTYM1", "CYRYM1",
            "ACYYM1", "BALYM1", "BCYYM1", "AMTYM1", "AVCYM1", "AVBYM1",
            "VTPYM1", "RDTYM1", "CRTYM1", "NTEYM1", "POYM1", "DDTYM1",
            "INVYM1", "ITPYM1", "ABBYM1", "SERYM1"
        ) VALUES (
            'A', :yar, :vno, :cmp, :brn, :idt,
            '602', :dno, 0, :dep, 'N', ' ',
            'N', ' ', 'T', 'BHT', 1.0,
            :amt, :bal, :bal, :amt, :avb, :avb,
            :vtp, :rdt, :crt, :nte, :po, :ddt,
            :inv, :itp, 'REC', :ser
        )
    """)
    db.execute(sql_ins_ym1, {
        "yar": year_val,
        "vno": vno_val,
        "cmp": cmp_val,
        "brn": brn_val,
        "idt": del_date_num,
        "dno": rno_val,
        "dep": dep_val,
        "amt": amt_val,
        "bal": bal_val,
        "avb": avb_val,
        "vtp": req.vat_type.strip()[:2],
        "rdt": rec_date_num,
        "crt": int(req.credit_term or 30),
        "nte": (req.remark or "").strip()[:25],
        "po": first_po,
        "ddt": due_date_num,
        "inv": str(rv_num).zfill(6),
        "itp": "1" if dcd_val == "611" else "2",
        "ser": first_ser,
    })

    # 3. Upsert BIKPV1 (UPDPV1) and BIKYM3 (UPDYM3)
    first_prd = (first_item.item_code or "").strip()[:20] if first_item else ""
    first_col = (first_item.color_code or "").strip()[:4] if first_item else ""
    _upsert_pv1_and_ym3(
        db=db,
        year_val=year_val,
        cmp_val=cmp_val,
        brn_val=brn_val,
        dep_val=dep_val,
        dcd_val=dcd_val,
        rv_num=rv_num,
        rno_val=rno_val,
        vno_val=vno_val,
        rec_date_num=rec_date_num,
        del_date_num=del_date_num,
        due_date_num=due_date_num,
        crt_val=crt_val,
        first_prd=first_prd,
        first_col=first_col,
        first_ser=first_ser,
        before_vat=before_vat,
        vat_val=vat_val,
        net_val=net_val,
        vat_flag_str=vat_flag_str,
        vte_val=(req.vat_type or "1").strip()[:1],
        vat_pct_val=vat_pct_val,
        abb_str="REC",
    )


@router.post("/apm130/receipts")
def create_apm130_receipt(req: APM130ReceiptCreate, db: Session = Depends(get_db)):
    """
    Create Goods Receipt / Process Delivery Note (AS/400 APM130):
    1. Generate next RVNO# strictly from BIKNB1
    2. Insert records into BIKOM4
    3. Update received quantity (QR1OM3, QR2OM3) and balance in BIKOM3 & BIKOT3
    4. Sync BIKPT1 and BIKYM1
    5. Update running number in BIKNB1
    6. Save G/L distribution in GSKGT1
    """
    if not req.items:
        raise HTTPException(status_code=400, detail="กรุณาระบุรายการสินค้าที่จะรับเข้าอย่างน้อย 1 รายการ")

    # Date parsing
    rec_date_num = parse_dmy_to_yymmdd(req.receipt_date)
    del_date_num = parse_dmy_to_yymmdd(req.delivery_date) if req.delivery_date else rec_date_num
    due_date_num = parse_dmy_to_yymmdd(req.due_date) if req.due_date else del_date_num

    # Strictly determine Receipt Number (RVNO) from BIKNB1
    next_nb_num, month_val, year_val, col_name = _get_next_nb1_number(
        db, req.company_code, req.branch_code, req.doc_code, req.receipt_date
    )
    rv_num = req.receipt_no if (req.receipt_no and req.receipt_no > 0) else next_nb_num

    # AS/400 KYM1 / KPV1 Duplicate Delivery Note / Tax Invoice Check
    dup_chk = _check_duplicate_vendor_invoice(
        db=db,
        company_code=req.company_code,
        vendor_code=req.vendor_code,
        invoice_no=req.delivery_note_no,
        year_val=year_val,
        exclude_receipt_no=None,
    )
    if dup_chk["is_duplicate"]:
        raise HTTPException(status_code=400, detail=dup_chk["message"])

    # Insert into BIKOM4
    sql_ins_m4 = text("""
        INSERT INTO iszdta."BIKOM4" (
            "STSOM4", "YAROM4", "CMPOM4", "BRNOM4", "DCDOM4", "DNOOM4", "SEQOM4",
            "DODOM4", "DEPOM4", "RCDOM4", "RNOOM4", "RSQOM4", "RDVOM4", "SEROM4",
            "VNOOM4", "VTPOM4", "ORTOM4", "SDTOM4", "CRTOM4", "TTPOM4", "RDCOM4",
            "RDNOM4", "RSEOM4", "RDTOM4", "DDTOM4", "PRDOM4", "COLOM4", "PUROM4",
            "STKOM4", "QTPOM4", "QO1OM4", "QO2OM4", "QR1OM4", "QR2OM4", "CYTOM4",
            "CYROM4", "UC1OM4", "UC2OM4", "AC1OM4", "AC2OM4", "AT1OM4", "AT2OM4",
            "MOVOM4", "FWHOM4", "TWHOM4", "NTEOM4", "PRTOM4", "ABBOM4", "USROM4"
        ) VALUES (
            'A', :yar, :cmp, :brn, :dcd, :dno, :seq,
            :dod, :dep, '602', :rno, :rsq, :rdv, :ser,
            :vno, :vtp, 'P', :sdt, :crt, 'C', :rdc,
            :rdn, :rse, :rdt, :ddt, :prd, :col, 'B',
            'B', '1', :qo1, :qo2, :qr1, :qr2, 'BHT',
            1.0, :uc1, :uc2, :ac1, :ac2, :at1, :at2,
            '11', :fwh, :twh, :nte, 'N', 'REC', 'ADMIN'
        )
    """)

    # Update remaining balance on BIKOM3 (AS/400 UPDOM3 lines 6759-6769: QR1=0 & QR2=0 -> PRCOM3='P', else 'U')
    sql_upd_om3 = text("""
        UPDATE iszdta."BIKOM3"
        SET 
            "QR1OM3" = GREATEST(0, COALESCE("QR1OM3", "QO1OM3", 0) - :rec_qty1),
            "QR2OM3" = GREATEST(0, COALESCE("QR2OM3", "QO2OM3", 0) - :rec_qty2),
            "PRCOM3" = (CASE WHEN (GREATEST(0, COALESCE("QR1OM3", "QO1OM3", 0) - :rec_qty1) = 0 AND GREATEST(0, COALESCE("QR2OM3", "QO2OM3", 0) - :rec_qty2) = 0) THEN 'P' ELSE 'U' END)
        WHERE "ORDOM3" = :po_no 
          AND "SEQOM3" = :po_seq 
          AND TRIM("DCDOM3") = :po_dcd
          AND TRIM("CMPOM3") = :cmp
    """)

    # Update remaining balance on BIKOT3
    sql_upd_ot3 = text("""
        UPDATE iszdta."BIKOT3"
        SET 
            "QR1OT3" = GREATEST(0, COALESCE("QR1OT3", "QO1OT3", 0) - :rec_qty1),
            "QR2OT3" = GREATEST(0, COALESCE("QR2OT3", "QO2OT3", 0) - :rec_qty2)
        WHERE "ORDOT3" = :po_no 
          AND ("SEQOT3" = :po_seq OR "SEQOT3" IS NULL)
          AND TRIM("DCDOT3") = :po_dcd
          AND TRIM("CMPOT3") = :cmp
    """)

    total_rec_amt = 0.0
    po_dcd_val = "501" if req.doc_code.strip() == "611" else "502"

    for idx, item in enumerate(req.items, start=1):
        q1 = float(item.received_qty1 if item.received_qty1 is not None else item.received_qty)
        q2 = float(item.received_qty2 if item.received_qty2 is not None else 0.0)
        u1 = float(item.unit_cost1 if item.unit_cost1 is not None else item.unit_cost)
        u2 = float(item.unit_cost2 if item.unit_cost2 is not None else 0.0)
        line_amt1 = round(q1 * u1, 2)
        line_amt2 = round(q2 * u2, 2)
        line_amt = round(line_amt1 + line_amt2, 2)
        total_rec_amt += line_amt
        note_str = (item.note or req.remark or "").strip()[:25]

        db.execute(sql_ins_m4, {
            "yar": year_val,
            "cmp": req.company_code.strip(),
            "brn": req.branch_code.strip(),
            "dcd": req.doc_code.strip(),
            "dno": rv_num,
            "seq": idx,
            "dod": rec_date_num,
            "dep": req.dept_code.strip(),
            "rno": req.delivery_note_no.strip(),
            "rsq": idx,
            "rdv": del_date_num,
            "ser": item.chassis_no.strip() if item.chassis_no else "",
            "vno": req.vendor_code.strip(),
            "vtp": (req.vat_flag if req.vat_flag in ("I", "N", "Y") else req.vat_type).strip()[:2],
            "sdt": del_date_num,
            "crt": int(req.credit_term or 30),
            "rdc": po_dcd_val,
            "rdn": item.po_no,
            "rse": item.po_seq_no,
            "rdt": rec_date_num,
            "ddt": due_date_num,
            "prd": item.item_code.strip(),
            "col": item.color_code.strip() if item.color_code else "",
            "qo1": item.order_qty1 if item.order_qty1 is not None else item.order_qty,
            "qo2": item.order_qty2 if item.order_qty2 is not None else 0.0,
            "qr1": q1,
            "qr2": q2,
            "uc1": u1,
            "uc2": u2,
            "ac1": line_amt1,
            "ac2": line_amt2,
            "at1": line_amt,
            "at2": 0.0,
            "fwh": req.warehouse_code.strip(),
            "twh": req.warehouse_code.strip(),
            "nte": note_str,
        })

        # Update remaining qty on BIKOM3
        db.execute(sql_upd_om3, {
            "rec_qty1": q1,
            "rec_qty2": q2,
            "po_no": item.po_no,
            "po_seq": item.po_seq_no,
            "po_dcd": po_dcd_val,
            "cmp": req.company_code.strip(),
        })

        # Update remaining qty on BIKOT3
        db.execute(sql_upd_ot3, {
            "rec_qty1": q1,
            "rec_qty2": q2,
            "po_no": item.po_no,
            "po_seq": item.po_seq_no,
            "po_dcd": po_dcd_val,
            "cmp": req.company_code.strip(),
        })

    # Compute VAT amounts
    if req.vat_included == "I" or req.vat_flag == "I":
        vat_val = round(total_rec_amt * 7.0 / 107.0, 2)
        before_vat = round(total_rec_amt - vat_val, 2)
        net_val = total_rec_amt
    elif req.vat_flag == "N" or req.vat_included == "N":
        before_vat = total_rec_amt
        vat_val = 0.0
        net_val = total_rec_amt
    else:
        before_vat = total_rec_amt
        vat_val = round(total_rec_amt * 0.07, 2)
        net_val = round(before_vat + vat_val, 2)

    # Sync BIKPT1 and BIKYM1
    _sync_pt1_and_ym1(
        db=db,
        req=req,
        rv_num=rv_num,
        year_val=year_val,
        rec_date_num=rec_date_num,
        del_date_num=del_date_num,
        due_date_num=due_date_num,
        total_rec_amt=total_rec_amt,
        before_vat=before_vat,
        vat_val=vat_val,
        net_val=net_val,
    )

    # Update BIKNB1
    sql_upd_nb1 = text(f"""
        UPDATE iszdta."BIKNB1"
        SET "{col_name}" = :num
        WHERE TRIM("CMPNB1") = :cmp
          AND TRIM("BRNNB1") = :brn
          AND TRIM("DCDNB1") = :dcd
          AND "YARNB1" = :yar
    """)
    db.execute(sql_upd_nb1, {
        "num": rv_num,
        "cmp": req.company_code.strip(),
        "brn": req.branch_code.strip(),
        "dcd": req.doc_code.strip(),
        "yar": year_val,
    })

    # ── Save G/L Entries to iszdta."GSKGT1" (AS/400 G/L Distribution) ──
    gl_dcd = "405" if req.doc_code.strip() == "611" else "404"
    today_num = int(datetime.now().strftime("%y%m%d"))
    time_num = int(datetime.now().strftime("%H%M%S"))

    sql_ins_gt1 = text("""
        INSERT INTO iszdta."GSKGT1" (
            "STSGT1", "YARGT1", "CMPGT1", "BRNGT1", "PRDGT1",
            "DCDGT1", "DNOGT1", "SEQGT1", "BATGT1", "DDTGT1",
            "NARGT1", "RVCGT1", "RCDGT1", "RNOGT1", "RSQGT1",
            "RDTGT1", "PFXGT1", "AGPGT1", "ASGGT1", "ATPGT1",
            "ARNGT1", "DCRGT1", "AMTGT1", "CHQGT1", "BNOGT1",
            "VATGT1", "LNKGT1", "USRGT1", "UDTGT1", "TIMGT1"
        ) VALUES (
            'A', :yar, :cmp, :brn, :prd,
            :dcd, :dno, :seq, :bat, :ddt,
            :nar, :rvc, :rcd, :rno, :rsq,
            :rdt, :pfx, :agp, :asg, :atp,
            :arn, :dcr, :amt, ' ', 0,
            :vat, ' ', 'ADMIN', :udt, :tim
        )
    """)

    entries_to_save = []
    if req.gl_entries and len(req.gl_entries) > 0:
        for idx, entry in enumerate(req.gl_entries, start=1):
            acc_raw = (entry.get("account_code") or "0-0-00-00").replace(" ", "").split("-")
            agp = acc_raw[0][:1] if len(acc_raw) > 0 else "0"
            asg = acc_raw[1][:1] if len(acc_raw) > 1 else "0"
            atp = acc_raw[2][:2] if len(acc_raw) > 2 else "00"
            arn = acc_raw[3][:3] if len(acc_raw) > 3 else "00"

            deb = float(entry.get("debit") or 0.0)
            crd = float(entry.get("credit") or 0.0)
            dcr = "D" if deb > 0 else "C"
            amt = deb if deb > 0 else crd
            acc_str = entry.get("account_code") or ""
            desc_str = entry.get("description") or ""
            is_vat = "Y" if ("5-4-10-00" in acc_str or "0-9-30-00" in acc_str or "ภาษี" in desc_str) else "N"
            pfx = (entry.get("prefix_code") or f"{req.branch_code}{req.dept_code}").replace("-", "").strip()[:6]
            nar = (entry.get("description") or f"INV.{req.delivery_note_no[:15]},{req.vendor_code[:7]}")[:60]

            entries_to_save.append({
                "seq": idx,
                "agp": agp,
                "asg": asg,
                "atp": atp,
                "arn": arn,
                "dcr": dcr,
                "amt": amt,
                "vat": is_vat,
                "pfx": pfx,
                "nar": nar,
            })
    else:
        pfx = f"{req.branch_code.strip()}{req.dept_code.strip()}"[:6]
        first_item = req.items[0] if req.items else None
        chassis_or_item = (first_item.chassis_no if first_item and first_item.chassis_no else (first_item.item_code if first_item else ""))[:10]
        nar = f"INV.{req.delivery_note_no[:15]:<15},{chassis_or_item:<10},{req.vendor_code[:7]}"[:60]

        if gl_dcd == "405":
            entries_to_save = [
                {"seq": 1, "agp": "0", "asg": "7", "atp": "21", "arn": "01", "dcr": "D", "amt": before_vat, "vat": "N", "pfx": pfx, "nar": nar},
                {"seq": 2, "agp": "9", "asg": "1", "atp": "21", "arn": "01", "dcr": "C", "amt": before_vat, "vat": "N", "pfx": pfx, "nar": nar},
                {"seq": 3, "agp": "9", "asg": "1", "atp": "11", "arn": "01", "dcr": "D", "amt": before_vat, "vat": "N", "pfx": pfx, "nar": nar},
            ]
            if vat_val > 0:
                entries_to_save.append({"seq": 4, "agp": "5", "asg": "4", "atp": "10", "arn": "00", "dcr": "D", "amt": vat_val, "vat": "Y", "pfx": pfx, "nar": nar})
                entries_to_save.append({"seq": 5, "agp": "5", "asg": "3", "atp": "01", "arn": "00", "dcr": "C", "amt": net_val, "vat": "N", "pfx": pfx, "nar": nar})
            else:
                entries_to_save.append({"seq": 4, "agp": "5", "asg": "3", "atp": "01", "arn": "00", "dcr": "C", "amt": net_val, "vat": "N", "pfx": pfx, "nar": nar})
        else:
            entries_to_save = [
                {"seq": 1, "agp": "1", "asg": "1", "atp": "20", "arn": "00", "dcr": "D", "amt": before_vat, "vat": "N", "pfx": pfx, "nar": nar},
            ]
            if vat_val > 0:
                entries_to_save.append({"seq": 2, "agp": "0", "asg": "9", "atp": "30", "arn": "00", "dcr": "D", "amt": vat_val, "vat": "Y", "pfx": pfx, "nar": nar})
                entries_to_save.append({"seq": 3, "agp": "5", "asg": "3", "atp": "55", "arn": "00", "dcr": "C", "amt": net_val, "vat": "N", "pfx": pfx, "nar": nar})
            else:
                entries_to_save.append({"seq": 2, "agp": "5", "asg": "3", "atp": "55", "arn": "00", "dcr": "C", "amt": net_val, "vat": "N", "pfx": pfx, "nar": nar})

    for entry in entries_to_save:
        db.execute(sql_ins_gt1, {
            "yar": year_val,
            "cmp": req.company_code.strip()[:2],
            "brn": req.branch_code.strip()[:2],
            "prd": month_val,
            "dcd": gl_dcd,
            "dno": rv_num,
            "seq": entry["seq"],
            "bat": round(net_val, 2),
            "ddt": rec_date_num,
            "nar": entry["nar"],
            "rvc": req.vendor_code.strip()[:7],
            "rcd": req.doc_code.strip()[:3],
            "rno": req.delivery_note_no.strip()[:15],
            "rsq": 1,
            "rdt": rec_date_num,
            "pfx": entry["pfx"],
            "agp": entry["agp"],
            "asg": entry["asg"],
            "atp": entry["atp"],
            "arn": entry["arn"],
            "dcr": entry["dcr"],
            "amt": round(entry["amt"], 2),
            "vat": entry["vat"],
            "udt": today_num,
            "tim": time_num,
        })

    _insert_gmm_mirror_entries(
        db=db,
        cmp_val=req.company_code.strip()[:2],
        brn_val=req.branch_code.strip()[:2],
        year_val=year_val,
        month_val=month_val,
        gl_dcd=gl_dcd,
        rv_num=rv_num,
        net_val=net_val,
        rec_date_num=rec_date_num,
        vno_val=req.vendor_code.strip()[:7],
        rcd_val=req.doc_code.strip()[:3],
        rno_val=req.delivery_note_no.strip()[:15],
        today_num=today_num,
        time_num=time_num,
        entries_to_save=entries_to_save,
    )

    db.commit()

    return {
        "success": True,
        "message": f"บันทึกรับสินค้าเลขที่ #{str(rv_num).zfill(6)} เรียบร้อยแล้ว",
        "receipt_no": rv_num,
        "total_amount": round(net_val, 2),
        "item_count": len(req.items),
    }


@router.put("/apm130/receipts/{receipt_no}")
def update_apm130_receipt(
    receipt_no: int,
    req: APM130ReceiptCreate,
    db: Session = Depends(get_db),
):
    """
    Update Goods Receipt / Process Delivery Note (AS/400 APM130):
    0. Enforce CHKVAL guard (cannot edit if settled/approved in BIKYM1)
    1. Revert previous received quantities on BIKOM3 and BIKOT3
    2. Delete old line items from BIKOM4
    3. Insert updated line items into BIKOM4
    4. Update received quantities and balances on BIKOM3 and BIKOT3
    5. Sync BIKPT1, BIKYM1, and GSKGT1
    """
    if not req.items:
        raise HTTPException(status_code=400, detail="กรุณาระบุรายการสินค้าที่จะรับเข้าอย่างน้อย 1 รายการ")

    # Check if receipt exists
    sql_check = text("""
        SELECT "STSOM4", TRIM("VNOOM4") AS vno, TRIM("RNOOM4") AS rno,
               TRIM("RDCOM4") AS po_dcd, "RDNOM4" AS po_no, "RSEOM4" AS po_seq, "QR1OM4" AS rec_qty1, "QR2OM4" AS rec_qty2
        FROM iszdta."BIKOM4"
        WHERE "DNOOM4" = :rvno 
          AND TRIM("CMPOM4") = :cmp 
          AND TRIM("DCDOM4") = :dcd
    """)
    old_lines = db.execute(sql_check, {
        "rvno": receipt_no,
        "cmp": req.company_code.strip(),
        "dcd": req.doc_code.strip(),
    }).mappings().fetchall()

    if not old_lines:
        raise HTTPException(status_code=404, detail=f"ไม่พบใบรับสินค้า #{str(receipt_no).zfill(6)}")

    if any(str(line["STSOM4"]).strip() == "I" for line in old_lines):
        raise HTTPException(status_code=400, detail=f"ใบรับสินค้า #{str(receipt_no).zfill(6)} ถูกยกเลิกไปแล้ว ไม่สามารถแก้ไขได้")

    # Enforce AS/400 CHKVAL guard on BIKYM1
    old_vno = old_lines[0]["vno"]
    old_rno = old_lines[0]["rno"]
    ym_chk = db.execute(text("""
        SELECT COALESCE("AMTYM1", 0) AS amt, COALESCE("BALYM1", 0) AS bal, COALESCE("AVBYM1", 0) AS avb
        FROM iszdta."BIKYM1"
        WHERE TRIM("CMPYM1") = :cmp AND TRIM("VNOYM1") = :vno AND TRIM("DNOYM1") = :rno
          AND COALESCE(TRIM("STSYM1"), 'A') != 'I'
        ORDER BY "IDTYM1" DESC LIMIT 1
    """), {"cmp": req.company_code.strip(), "vno": old_vno, "rno": old_rno}).mappings().first()

    if ym_chk is not None:
        if abs(float(ym_chk["amt"]) - float(ym_chk["bal"])) > 0.01 or abs(float(ym_chk["amt"]) - float(ym_chk["avb"])) > 0.01:
            raise HTTPException(
                status_code=400,
                detail=f"ไม่สามารถแก้ไขใบรับสินค้า #{str(receipt_no).zfill(6)} ได้ เนื่องจากถูกนำไปตั้งเบิกอนุมัติจ่ายหรือตัดจ่ายชำระหนี้แล้ว",
            )

    # Check duplicate delivery note / tax invoice in BIKYM1 / BIKOM4 / BIKPT1 (excluding this receipt)
    clean_date_chk = req.receipt_date.strip().replace("/", "").replace("-", "")
    year_val_chk = int(clean_date_chk[4:6]) if len(clean_date_chk) >= 6 and clean_date_chk[4:6].isdigit() else 26
    dup_chk = _check_duplicate_vendor_invoice(
        db=db,
        company_code=req.company_code,
        vendor_code=req.vendor_code,
        invoice_no=req.delivery_note_no,
        year_val=year_val_chk,
        exclude_receipt_no=receipt_no,
    )
    if dup_chk["is_duplicate"]:
        raise HTTPException(status_code=400, detail=dup_chk["message"])

    # 1. Revert previous received quantities on BIKOM3 and BIKOT3 (AS/400 RTNOM3 lines 1476-1520)
    sql_revert_om3 = text("""
        UPDATE iszdta."BIKOM3"
        SET 
            "QR1OM3" = LEAST(COALESCE("QO1OM3", 0), COALESCE("QR1OM3", 0) + :rec_qty1),
            "QR2OM3" = LEAST(COALESCE("QO2OM3", 0), COALESCE("QR2OM3", 0) + :rec_qty2),
            "STSOM3" = 'A',
            "PRCOM3" = 'U'
        WHERE "ORDOM3" = :po_no AND "SEQOM3" = :po_seq AND TRIM("DCDOM3") = :po_dcd AND TRIM("CMPOM3") = :cmp
    """)
    sql_revert_ot3 = text("""
        UPDATE iszdta."BIKOT3"
        SET 
            "QR1OT3" = LEAST(COALESCE("QO1OT3", 0), COALESCE("QR1OT3", 0) + :rec_qty1),
            "QR2OT3" = LEAST(COALESCE("QO2OT3", 0), COALESCE("QR2OT3", 0) + :rec_qty2),
            "STSOT3" = 'A'
        WHERE "ORDOT3" = :po_no AND ("SEQOT3" = :po_seq OR "SEQOT3" IS NULL) AND TRIM("DCDOT3") = :po_dcd AND TRIM("CMPOT3") = :cmp
    """)
    for line in old_lines:
        po_dcd_old = (line["po_dcd"] or ("501" if req.doc_code.strip() == "611" else "502")).strip()
        db.execute(sql_revert_om3, {
            "rec_qty1": float(line["rec_qty1"] or 0),
            "rec_qty2": float(line["rec_qty2"] or 0),
            "po_no": line["po_no"],
            "po_seq": line["po_seq"],
            "po_dcd": po_dcd_old,
            "cmp": req.company_code.strip(),
        })
        db.execute(sql_revert_ot3, {
            "rec_qty1": float(line["rec_qty1"] or 0),
            "rec_qty2": float(line["rec_qty2"] or 0),
            "po_no": line["po_no"],
            "po_seq": line["po_seq"],
            "po_dcd": po_dcd_old,
            "cmp": req.company_code.strip(),
        })

    # 1b. Reverse previous inventory stock on-hand in BIKIM1 (AS/400 RTNIM1)
    _reverse_im1_for_receipt(
        db=db,
        cmp_val=req.company_code.strip()[:2],
        dcd_val=req.doc_code.strip()[:3],
        rv_num=receipt_no,
    )

    # If vendor or delivery note changed, clean up old BIKYM1 record belonging to this receipt
    dno_str = str(receipt_no)
    dno_pad = str(receipt_no).zfill(6)
    if old_vno != req.vendor_code.strip() or old_rno != req.delivery_note_no.strip():
        db.execute(text("""
            DELETE FROM iszdta."BIKYM1"
            WHERE TRIM("CMPYM1") = :cmp AND TRIM("VNOYM1") = :vno AND TRIM("DCDYM1") = '602'
              AND TRIM(COALESCE(CAST("INVYM1" AS TEXT), '')) IN (:dno_str, :dno_pad)
        """), {"cmp": req.company_code.strip(), "vno": old_vno, "dno_str": dno_str, "dno_pad": dno_pad})

    # 2. Delete old items in BIKOM4
    sql_del_m4 = text("""
        DELETE FROM iszdta."BIKOM4"
        WHERE "DNOOM4" = :rvno 
          AND TRIM("CMPOM4") = :cmp 
          AND TRIM("DCDOM4") = :dcd
    """)
    db.execute(sql_del_m4, {
        "rvno": receipt_no,
        "cmp": req.company_code.strip(),
        "dcd": req.doc_code.strip(),
    })

    # Date parsing
    rec_date_num = parse_dmy_to_yymmdd(req.receipt_date)
    del_date_num = parse_dmy_to_yymmdd(req.delivery_date) if req.delivery_date else rec_date_num
    due_date_num = parse_dmy_to_yymmdd(req.due_date) if req.due_date else del_date_num
    
    clean_date = req.receipt_date.strip().replace("/", "").replace("-", "")
    month_val = int(clean_date[2:4]) if len(clean_date) >= 4 and clean_date[2:4].isdigit() else 10
    year_val = int(clean_date[4:6]) if len(clean_date) >= 6 and clean_date[4:6].isdigit() else 26

    # 3. Insert updated lines into BIKOM4
    sql_ins_m4 = text("""
        INSERT INTO iszdta."BIKOM4" (
            "STSOM4", "YAROM4", "CMPOM4", "BRNOM4", "DCDOM4", "DNOOM4", "SEQOM4",
            "DODOM4", "DEPOM4", "RCDOM4", "RNOOM4", "RSQOM4", "RDVOM4", "SEROM4",
            "VNOOM4", "VTPOM4", "ORTOM4", "SDTOM4", "CRTOM4", "TTPOM4", "RDCOM4",
            "RDNOM4", "RSEOM4", "RDTOM4", "DDTOM4", "PRDOM4", "COLOM4", "PUROM4",
            "STKOM4", "QTPOM4", "QO1OM4", "QO2OM4", "QR1OM4", "QR2OM4", "CYTOM4",
            "CYROM4", "UC1OM4", "UC2OM4", "AC1OM4", "AC2OM4", "AT1OM4", "AT2OM4",
            "MOVOM4", "FWHOM4", "TWHOM4", "NTEOM4", "PRTOM4", "ABBOM4", "USROM4"
        ) VALUES (
            'A', :yar, :cmp, :brn, :dcd, :dno, :seq,
            :dod, :dep, '602', :rno, :rsq, :rdv, :ser,
            :vno, :vtp, 'P', :sdt, :crt, 'C', :rdc,
            :rdn, :rse, :rdt, :ddt, :prd, :col, 'B',
            'B', '1', :qo1, :qo2, :qr1, :qr2, 'BHT',
            1.0, :uc1, :uc2, :ac1, :ac2, :at1, :at2,
            '11', :fwh, :twh, :nte, 'N', 'REC', 'ADMIN'
        )
    """)

    # 4. Update new balances on BIKOM3 & BIKOT3 (AS/400 UPDOM3 lines 6759-6769: QR1=0 & QR2=0 -> PRCOM3='P', else 'U')
    sql_upd_om3 = text("""
        UPDATE iszdta."BIKOM3"
        SET 
            "QR1OM3" = GREATEST(0, COALESCE("QR1OM3", "QO1OM3", 0) - :rec_qty1),
            "QR2OM3" = GREATEST(0, COALESCE("QR2OM3", "QO2OM3", 0) - :rec_qty2),
            "PRCOM3" = (CASE WHEN (GREATEST(0, COALESCE("QR1OM3", "QO1OM3", 0) - :rec_qty1) = 0 AND GREATEST(0, COALESCE("QR2OM3", "QO2OM3", 0) - :rec_qty2) = 0) THEN 'P' ELSE 'U' END)
        WHERE "ORDOM3" = :po_no 
          AND "SEQOM3" = :po_seq 
          AND TRIM("DCDOM3") = :po_dcd
          AND TRIM("CMPOM3") = :cmp
    """)
    sql_upd_ot3 = text("""
        UPDATE iszdta."BIKOT3"
        SET 
            "QR1OT3" = GREATEST(0, COALESCE("QR1OT3", "QO1OT3", 0) - :rec_qty1),
            "QR2OT3" = GREATEST(0, COALESCE("QR2OT3", "QO2OT3", 0) - :rec_qty2)
        WHERE "ORDOT3" = :po_no 
          AND ("SEQOT3" = :po_seq OR "SEQOT3" IS NULL)
          AND TRIM("DCDOT3") = :po_dcd
          AND TRIM("CMPOT3") = :cmp
    """)

    total_rec_amt = 0.0
    po_dcd_val = "501" if req.doc_code.strip() == "611" else "502"

    for idx, item in enumerate(req.items, start=1):
        q1 = float(item.received_qty1 if item.received_qty1 is not None else item.received_qty)
        q2 = float(item.received_qty2 if item.received_qty2 is not None else 0.0)
        u1 = float(item.unit_cost1 if item.unit_cost1 is not None else item.unit_cost)
        u2 = float(item.unit_cost2 if item.unit_cost2 is not None else 0.0)
        line_amt1 = round(q1 * u1, 2)
        line_amt2 = round(q2 * u2, 2)
        line_amt = round(line_amt1 + line_amt2, 2)
        total_rec_amt += line_amt
        note_str = (item.note or req.remark or "").strip()[:25]

        db.execute(sql_ins_m4, {
            "yar": year_val,
            "cmp": req.company_code.strip(),
            "brn": req.branch_code.strip(),
            "dcd": req.doc_code.strip(),
            "dno": receipt_no,
            "seq": idx,
            "dod": rec_date_num,
            "dep": req.dept_code.strip(),
            "rno": req.delivery_note_no.strip(),
            "rsq": idx,
            "rdv": del_date_num,
            "ser": item.chassis_no.strip() if item.chassis_no else "",
            "vno": req.vendor_code.strip(),
            "vtp": (req.vat_flag if req.vat_flag in ("I", "N", "Y") else req.vat_type).strip()[:2],
            "sdt": del_date_num,
            "crt": int(req.credit_term or 30),
            "rdc": po_dcd_val,
            "rdn": item.po_no,
            "rse": item.po_seq_no,
            "rdt": rec_date_num,
            "ddt": due_date_num,
            "prd": item.item_code.strip(),
            "col": item.color_code.strip() if item.color_code else "",
            "qo1": item.order_qty1 if item.order_qty1 is not None else item.order_qty,
            "qo2": item.order_qty2 if item.order_qty2 is not None else 0.0,
            "qr1": q1,
            "qr2": q2,
            "uc1": u1,
            "uc2": u2,
            "ac1": line_amt1,
            "ac2": line_amt2,
            "at1": line_amt,
            "at2": 0.0,
            "fwh": req.warehouse_code.strip(),
            "twh": req.warehouse_code.strip(),
            "nte": note_str,
        })

        db.execute(sql_upd_om3, {
            "rec_qty1": q1,
            "rec_qty2": q2,
            "po_no": item.po_no,
            "po_seq": item.po_seq_no,
            "po_dcd": po_dcd_val,
            "cmp": req.company_code.strip(),
        })

        db.execute(sql_upd_ot3, {
            "rec_qty1": q1,
            "rec_qty2": q2,
            "po_no": item.po_no,
            "po_seq": item.po_seq_no,
            "po_dcd": po_dcd_val,
            "cmp": req.company_code.strip(),
        })

    # Compute VAT amounts
    if req.vat_included == "I" or req.vat_flag == "I":
        vat_val = round(total_rec_amt * 7.0 / 107.0, 2)
        before_vat = round(total_rec_amt - vat_val, 2)
        net_val = total_rec_amt
    elif req.vat_flag == "N" or req.vat_included == "N":
        before_vat = total_rec_amt
        vat_val = 0.0
        net_val = total_rec_amt
    else:
        before_vat = total_rec_amt
        vat_val = round(total_rec_amt * 0.07, 2)
        net_val = round(before_vat + vat_val, 2)

    # Sync BIKPT1 and BIKYM1
    _sync_pt1_and_ym1(
        db=db,
        req=req,
        rv_num=receipt_no,
        year_val=year_val,
        rec_date_num=rec_date_num,
        del_date_num=del_date_num,
        due_date_num=due_date_num,
        total_rec_amt=total_rec_amt,
        before_vat=before_vat,
        vat_val=vat_val,
        net_val=net_val,
    )

    # ── Re-sync G/L Entries in iszdta."GSKGT1" ──
    gl_dcd = "405" if req.doc_code.strip() == "611" else "404"
    today_num = int(datetime.now().strftime("%y%m%d"))
    time_num = int(datetime.now().strftime("%H%M%S"))

    # Remove existing G/L entries for this receipt
    db.execute(text("""
        DELETE FROM iszdta."GSKGT1"
        WHERE TRIM("CMPGT1") = :cmp
          AND TRIM("DCDGT1") = :dcd
          AND "DNOGT1" = :dno
    """), {
        "cmp": req.company_code.strip()[:2],
        "dcd": gl_dcd,
        "dno": receipt_no,
    })

    sql_ins_gt1 = text("""
        INSERT INTO iszdta."GSKGT1" (
            "STSGT1", "YARGT1", "CMPGT1", "BRNGT1", "PRDGT1",
            "DCDGT1", "DNOGT1", "SEQGT1", "BATGT1", "DDTGT1",
            "NARGT1", "RVCGT1", "RCDGT1", "RNOGT1", "RSQGT1",
            "RDTGT1", "PFXGT1", "AGPGT1", "ASGGT1", "ATPGT1",
            "ARNGT1", "DCRGT1", "AMTGT1", "CHQGT1", "BNOGT1",
            "VATGT1", "LNKGT1", "USRGT1", "UDTGT1", "TIMGT1"
        ) VALUES (
            'A', :yar, :cmp, :brn, :prd,
            :dcd, :dno, :seq, :bat, :ddt,
            :nar, :rvc, :rcd, :rno, :rsq,
            :rdt, :pfx, :agp, :asg, :atp,
            :arn, :dcr, :amt, ' ', 0,
            :vat, ' ', 'ADMIN', :udt, :tim
        )
    """)

    entries_to_save = []
    if req.gl_entries and len(req.gl_entries) > 0:
        for idx, entry in enumerate(req.gl_entries, start=1):
            acc_raw = (entry.get("account_code") or "0-0-00-00").replace(" ", "").split("-")
            agp = acc_raw[0][:1] if len(acc_raw) > 0 else "0"
            asg = acc_raw[1][:1] if len(acc_raw) > 1 else "0"
            atp = acc_raw[2][:2] if len(acc_raw) > 2 else "00"
            arn = acc_raw[3][:3] if len(acc_raw) > 3 else "00"

            deb = float(entry.get("debit") or 0.0)
            crd = float(entry.get("credit") or 0.0)
            dcr = "D" if deb > 0 else "C"
            amt = deb if deb > 0 else crd
            acc_str = entry.get("account_code") or ""
            desc_str = entry.get("description") or ""
            is_vat = "Y" if ("5-4-10-00" in acc_str or "0-9-30-00" in acc_str or "ภาษี" in desc_str) else "N"
            pfx = (entry.get("prefix_code") or f"{req.branch_code}{req.dept_code}").replace("-", "").strip()[:6]
            nar = (entry.get("description") or f"INV.{req.delivery_note_no[:15]},{req.vendor_code[:7]}")[:60]

            entries_to_save.append({
                "seq": idx,
                "agp": agp,
                "asg": asg,
                "atp": atp,
                "arn": arn,
                "dcr": dcr,
                "amt": amt,
                "vat": is_vat,
                "pfx": pfx,
                "nar": nar,
            })
    else:
        pfx = f"{req.branch_code.strip()}{req.dept_code.strip()}"[:6]
        first_item = req.items[0] if req.items else None
        chassis_or_item = (first_item.chassis_no if first_item and first_item.chassis_no else (first_item.item_code if first_item else ""))[:10]
        nar = f"INV.{req.delivery_note_no[:15]:<15},{chassis_or_item:<10},{req.vendor_code[:7]}"[:60]

        if gl_dcd == "405":
            entries_to_save = [
                {"seq": 1, "agp": "0", "asg": "7", "atp": "21", "arn": "01", "dcr": "D", "amt": before_vat, "vat": "N", "pfx": pfx, "nar": nar},
                {"seq": 2, "agp": "9", "asg": "1", "atp": "21", "arn": "01", "dcr": "C", "amt": before_vat, "vat": "N", "pfx": pfx, "nar": nar},
                {"seq": 3, "agp": "9", "asg": "1", "atp": "11", "arn": "01", "dcr": "D", "amt": before_vat, "vat": "N", "pfx": pfx, "nar": nar},
            ]
            if vat_val > 0:
                entries_to_save.append({"seq": 4, "agp": "5", "asg": "4", "atp": "10", "arn": "00", "dcr": "D", "amt": vat_val, "vat": "Y", "pfx": pfx, "nar": nar})
                entries_to_save.append({"seq": 5, "agp": "5", "asg": "3", "atp": "01", "arn": "00", "dcr": "C", "amt": net_val, "vat": "N", "pfx": pfx, "nar": nar})
            else:
                entries_to_save.append({"seq": 4, "agp": "5", "asg": "3", "atp": "01", "arn": "00", "dcr": "C", "amt": net_val, "vat": "N", "pfx": pfx, "nar": nar})
        else:
            entries_to_save = [
                {"seq": 1, "agp": "1", "asg": "1", "atp": "20", "arn": "00", "dcr": "D", "amt": before_vat, "vat": "N", "pfx": pfx, "nar": nar},
            ]
            if vat_val > 0:
                entries_to_save.append({"seq": 2, "agp": "0", "asg": "9", "atp": "30", "arn": "00", "dcr": "D", "amt": vat_val, "vat": "Y", "pfx": pfx, "nar": nar})
                entries_to_save.append({"seq": 3, "agp": "5", "asg": "3", "atp": "55", "arn": "00", "dcr": "C", "amt": net_val, "vat": "N", "pfx": pfx, "nar": nar})
            else:
                entries_to_save.append({"seq": 2, "agp": "5", "asg": "3", "atp": "55", "arn": "00", "dcr": "C", "amt": net_val, "vat": "N", "pfx": pfx, "nar": nar})

    for entry in entries_to_save:
        db.execute(sql_ins_gt1, {
            "yar": year_val,
            "cmp": req.company_code.strip()[:2],
            "brn": req.branch_code.strip()[:2],
            "prd": month_val,
            "dcd": gl_dcd,
            "dno": receipt_no,
            "seq": entry["seq"],
            "bat": round(net_val, 2),
            "ddt": rec_date_num,
            "nar": entry["nar"],
            "rvc": req.vendor_code.strip()[:7],
            "rcd": req.doc_code.strip()[:3],
            "rno": req.delivery_note_no.strip()[:15],
            "rsq": 1,
            "rdt": rec_date_num,
            "pfx": entry["pfx"],
            "agp": entry["agp"],
            "asg": entry["asg"],
            "atp": entry["atp"],
            "arn": entry["arn"],
            "dcr": entry["dcr"],
            "amt": round(entry["amt"], 2),
            "vat": entry["vat"],
            "udt": today_num,
            "tim": time_num,
        })

    _insert_gmm_mirror_entries(
        db=db,
        cmp_val=req.company_code.strip()[:2],
        brn_val=req.branch_code.strip()[:2],
        year_val=year_val,
        month_val=month_val,
        gl_dcd=gl_dcd,
        rv_num=receipt_no,
        net_val=net_val,
        rec_date_num=rec_date_num,
        vno_val=req.vendor_code.strip()[:7],
        rcd_val=req.doc_code.strip()[:3],
        rno_val=req.delivery_note_no.strip()[:15],
        today_num=today_num,
        time_num=time_num,
        entries_to_save=entries_to_save,
    )

    db.commit()

    return {
        "success": True,
        "message": f"แก้ไขบันทึกรับสินค้าเลขที่ #{str(receipt_no).zfill(6)} เรียบร้อยแล้ว",
        "receipt_no": receipt_no,
        "total_amount": round(net_val, 2),
        "item_count": len(req.items),
    }


@router.post("/apm130/receipts/{receipt_no}/cancel")
def cancel_apm130_receipt(
    receipt_no: int,
    company_code: str = Query("99"),
    doc_code: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """
    Cancel Goods Receipt (AS/400 APM130 F21 Cancel R.V.):
    0. Enforce CHKVAL guard (cannot cancel if BIKYM1 has been paid/approved)
    1. Add back received quantity (QR1OM3, QR2OM3) to BIKOM3 & BIKOT3
    2. Mark BIKOM4 status = 'I'
    3. Mark BIKPT1 status = 'I', BIKYM1 status = 'I', and GSKGT1 status = 'I'
    """
    conditions = ['m4."DNOOM4" = :rvno', 'TRIM(m4."CMPOM4") = :cmp']
    params: Dict[str, Any] = {"rvno": receipt_no, "cmp": company_code.strip()}
    if doc_code and doc_code != "ALL":
        conditions.append('TRIM(m4."DCDOM4") = :dcd')
        params["dcd"] = doc_code.strip()

    where_clause = " AND ".join(conditions)

    sql_get = text(f"""
        SELECT TRIM(m4."STSOM4") AS sts, TRIM(m4."DCDOM4") AS dcd,
               TRIM(m4."VNOOM4") AS vno, TRIM(m4."RNOOM4") AS rno,
               TRIM(m4."RDCOM4") AS po_dcd, m4."RDNOM4" AS po_no, COALESCE(m4."RSEOM4", 1) AS po_seq,
               COALESCE(m4."QR1OM4", 0) AS rec_qty1, COALESCE(m4."QR2OM4", 0) AS rec_qty2
        FROM iszdta."BIKOM4" m4
        WHERE {where_clause}
    """)
    lines = db.execute(sql_get, params).mappings().fetchall()
    if not lines:
        raise HTTPException(status_code=404, detail=f"ไม่พบใบรับสินค้า #{str(receipt_no).zfill(6)}")

    if any(line["sts"] == "I" for line in lines):
        raise HTTPException(status_code=400, detail=f"ใบรับสินค้า #{str(receipt_no).zfill(6)} ถูกยกเลิกไปแล้ว")

    vno_val = lines[0]["vno"]
    rno_val = lines[0]["rno"]
    dcd_val = lines[0]["dcd"]

    # Enforce AS/400 CHKVAL guard on BIKYM1
    ym_chk = db.execute(text("""
        SELECT COALESCE("AMTYM1", 0) AS amt, COALESCE("BALYM1", 0) AS bal, COALESCE("AVBYM1", 0) AS avb
        FROM iszdta."BIKYM1"
        WHERE TRIM("CMPYM1") = :cmp AND TRIM("VNOYM1") = :vno AND TRIM("DNOYM1") = :rno
          AND COALESCE(TRIM("STSYM1"), 'A') != 'I'
        ORDER BY "IDTYM1" DESC LIMIT 1
    """), {"cmp": company_code.strip(), "vno": vno_val, "rno": rno_val}).mappings().first()

    if ym_chk is not None:
        if abs(float(ym_chk["amt"]) - float(ym_chk["bal"])) > 0.01 or abs(float(ym_chk["amt"]) - float(ym_chk["avb"])) > 0.01:
            raise HTTPException(
                status_code=400,
                detail=f"ไม่สามารถยกเลิกใบรับสินค้า #{str(receipt_no).zfill(6)} ได้ เนื่องจากถูกนำไปตั้งเบิกอนุมัติจ่ายหรือตัดจ่ายชำระหนี้แล้ว",
            )

    # Revert BIKOM3 & BIKOT3 received qty (AS/400 RTNOM3 lines 1476-1520: restore QR1/QR2 capped at QO1/QO2, STSOM3='A', PRCOM3='U')
    sql_revert_om3 = text("""
        UPDATE iszdta."BIKOM3"
        SET 
            "QR1OM3" = LEAST(COALESCE("QO1OM3", 0), COALESCE("QR1OM3", 0) + :rec_qty1),
            "QR2OM3" = LEAST(COALESCE("QO2OM3", 0), COALESCE("QR2OM3", 0) + :rec_qty2),
            "STSOM3" = 'A',
            "PRCOM3" = 'U'
        WHERE "ORDOM3" = :po_no AND "SEQOM3" = :po_seq AND TRIM("DCDOM3") = :po_dcd AND TRIM("CMPOM3") = :cmp
    """)
    sql_revert_ot3 = text("""
        UPDATE iszdta."BIKOT3"
        SET 
            "QR1OT3" = LEAST(COALESCE("QO1OT3", 0), COALESCE("QR1OT3", 0) + :rec_qty1),
            "QR2OT3" = LEAST(COALESCE("QO2OT3", 0), COALESCE("QR2OT3", 0) + :rec_qty2),
            "STSOT3" = 'A'
        WHERE "ORDOT3" = :po_no AND ("SEQOT3" = :po_seq OR "SEQOT3" IS NULL) AND TRIM("DCDOT3") = :po_dcd AND TRIM("CMPOT3") = :cmp
    """)
    for line in lines:
        po_dcd_val = (line["po_dcd"] or ("501" if dcd_val == "611" else "502")).strip()
        db.execute(sql_revert_om3, {
            "rec_qty1": float(line["rec_qty1"] or 0),
            "rec_qty2": float(line["rec_qty2"] or 0),
            "po_no": line["po_no"],
            "po_seq": line["po_seq"],
            "po_dcd": po_dcd_val,
            "cmp": company_code.strip(),
        })
        db.execute(sql_revert_ot3, {
            "rec_qty1": float(line["rec_qty1"] or 0),
            "rec_qty2": float(line["rec_qty2"] or 0),
            "po_no": line["po_no"],
            "po_seq": line["po_seq"],
            "po_dcd": po_dcd_val,
            "cmp": company_code.strip(),
        })

    # Reverse inventory stock on-hand in BIKIM1 (AS/400 RTNIM1)
    _reverse_im1_for_receipt(
        db=db,
        cmp_val=company_code.strip()[:2],
        dcd_val=dcd_val,
        rv_num=receipt_no,
    )

    # Set BIKOM4 status = 'I'
    sql_cancel_m4 = text(f"""
        UPDATE iszdta."BIKOM4" m4
        SET "STSOM4" = 'I'
        WHERE {where_clause}
    """)
    db.execute(sql_cancel_m4, params)

    # Set BIKPT1 status = 'I'
    db.execute(text("""
        UPDATE iszdta."BIKPT1"
        SET "STSPT1" = 'I'
        WHERE TRIM("CMPPT1") = :cmp AND "DNOPT1" = :dno AND TRIM("DCDPT1") = :dcd
    """), {"cmp": company_code.strip(), "dno": receipt_no, "dcd": dcd_val})

    # Set BIKIM2 status = 'I' (AS/400 RTNIM2)
    db.execute(text("""
        UPDATE iszdta."BIKIM2"
        SET "STSIM2" = 'I'
        WHERE TRIM("CMPIM2") = :cmp AND "DNOIM2" = :dno AND TRIM("DCDIM2") = :dcd
    """), {"cmp": company_code.strip()[:2], "dno": receipt_no, "dcd": dcd_val})

    # Set BIKIM4 status = 'I' (AS/400 RTNIM4)
    db.execute(text("""
        UPDATE iszdta."BIKIM4"
        SET "STSIM4" = 'I'
        WHERE TRIM("CMPIM4") = :cmp AND "DNOIM4" = :dno AND TRIM("DCDIM4") = :dcd
    """), {"cmp": company_code.strip()[:2], "dno": receipt_no, "dcd": dcd_val})

    # Set BIKIT1 status = 'I' (AS/400 RTNIT1)
    db.execute(text("""
        UPDATE iszdta."BIKIT1"
        SET "STSIT1" = 'I'
        WHERE TRIM("CMPIT1") = :cmp AND "DNOIT1" = :dno AND TRIM("DCDIT1") = :dcd
    """), {"cmp": company_code.strip()[:2], "dno": receipt_no, "dcd": dcd_val})

    # Reverse vendor monthly summary in BIKYM3 (AS/400 APM130 RTNYM3 line 1614: MINYM3 SUB WVAT MINYM3)
    pt1_totals = db.execute(text("""
        SELECT COALESCE(SUM("AT1PT1" + "AT2PT1"), 0) AS subtotal,
               COALESCE(MAX("VPCPT1"), 7) AS vat_pct,
               MAX(TRIM(COALESCE("VATPT1", 'Y'))) AS vat_flag,
               MAX(TRIM("DEPPT1")) AS dept
        FROM iszdta."BIKPT1"
        WHERE TRIM("CMPPT1") = :cmp AND "DNOPT1" = :dno AND TRIM("DCDPT1") = :dcd
    """), {"cmp": company_code.strip()[:2], "dno": receipt_no, "dcd": dcd_val}).mappings().first()

    if pt1_totals and float(pt1_totals["subtotal"]) > 0:
        subtotal = float(pt1_totals["subtotal"])
        vat_pct = float(pt1_totals["vat_pct"] or 7)
        vat_flg = (pt1_totals["vat_flag"] or "Y").strip().upper()
        total_inv = round(subtotal, 2) if vat_flg in ("I", "N") else round(subtotal * (1 + vat_pct / 100.0), 2)
        dept_code = (pt1_totals["dept"] or "01").strip()
        dept_cmp = f"{dept_code[:2]}{company_code.strip()[:2]}"
        db.execute(text("""
            UPDATE iszdta."BIKYM3"
            SET "MINYM3" = GREATEST(0, COALESCE("MINYM3", 0) - :total_amt)
            WHERE TRIM("VNOYM3") = :vno
              AND (
                  TRIM("ACCYM3") = :dept_cmp
                  OR (TRIM("CNOYM3") = :cmp AND TRIM("DEPYM3") = :dept)
              )
        """), {
            "total_amt": total_inv,
            "vno": vno_val,
            "dept_cmp": dept_cmp,
            "cmp": company_code.strip()[:2],
            "dept": dept_code[:2],
        })

    # Delete / Clear BIKYM1 (AS/400 RTNYM1 line 1578: DELETE RYM1)
    db.execute(text("""
        DELETE FROM iszdta."BIKYM1"
        WHERE TRIM("CMPYM1") = :cmp AND TRIM("VNOYM1") = :vno
          AND (TRIM("DNOYM1") = :rno OR TRIM("DNOYM1") = :dno_str)
    """), {"cmp": company_code.strip()[:2], "vno": vno_val, "rno": rno_val, "dno_str": str(receipt_no)})

    # Delete / Clear BIKPV1 (AS/400 RTNPV1 line 2047: DELETE RPV1)
    gl_dcd = "405" if dcd_val == "611" else "404"
    db.execute(text("""
        DELETE FROM iszdta."BIKPV1"
        WHERE TRIM("CMPPV1") = :cmp
          AND TRIM(COALESCE("RDCPV1", '')) = :gl_dcd
          AND ("RDNPV1" = :dno OR (TRIM("VNOPV1") = :vno AND TRIM("RNOPV1") = :rno))
    """), {"cmp": company_code.strip()[:2], "gl_dcd": gl_dcd, "dno": receipt_no, "vno": vno_val, "rno": rno_val})

    # Set GSKGT1 & GSKGMM status = 'I'
    db.execute(text("""
        UPDATE iszdta."GSKGT1"
        SET "STSGT1" = 'I'
        WHERE TRIM("CMPGT1") = :cmp
          AND TRIM("DCDGT1") = :gl_dcd
          AND "DNOGT1" = :dno
    """), {
        "cmp": company_code.strip()[:2],
        "gl_dcd": gl_dcd,
        "dno": receipt_no,
    })

    db.execute(text("""
        UPDATE iszdta."GSKGMM"
        SET "STSGMM" = 'I'
        WHERE TRIM("CMPGMM") = :cmp
          AND TRIM("DCDGMM") = :gl_dcd
          AND "DNOGMM" = :dno
    """), {
        "cmp": company_code.strip()[:2],
        "gl_dcd": gl_dcd,
        "dno": receipt_no,
    })

    db.commit()

    return {
        "success": True,
        "receipt_no": receipt_no,
        "new_status": "I",
        "message": f"ยกเลิกใบรับสินค้า #{str(receipt_no).zfill(6)} เรียบร้อยแล้ว",
    }


# ─── 9. APM150: Process Debit/Credit Note (BIKRT1 + BIKVM1) ───────────────────

class APM150NoteCreate(BaseModel):
    company_code: str = "99"
    branch_code: str = "00"
    doc_code: str = "171"  # 171=Credit Payment/Adj, 176=Note
    note_type: str = "C"  # 'C' = Credit Note, 'D' = Debit Note
    action_type: str = "1"  # 1=Adj.Cost, 3=Goods Ret, 4=Cancel RV
    process_date: str  # DD/MM/YY
    vendor_code: str
    department_code: str = "01"
    ref_doc_no: Optional[str] = ""
    ref_doc_date: Optional[str] = ""
    amount: float = 0.0
    vat_flag: Optional[str] = "Y"
    vat_rate: Optional[float] = 7.0
    narrative: Optional[str] = ""
    product_type: Optional[str] = "CAR"


class APM150WorkflowItem(BaseModel):
    seq_no: int = 1
    product_code: str
    chassis_no: Optional[str] = ""
    engine_no: Optional[str] = ""
    color_code: Optional[str] = ""
    qty1: float = 1.0
    qty2: float = 0.0
    unit_cost1: float = 0.0
    unit_cost2: float = 0.0
    amount: float = 0.0
    status: str = "A"


class APM150WorkflowSettlement(BaseModel):
    seq_no: int = 1
    voucher_no: str
    voucher_doc_code: Optional[str] = "602"
    voucher_date: Optional[str] = ""
    voucher_due_date: Optional[str] = ""
    voucher_orig_amount: float = 0.0
    voucher_orig_balance: float = 0.0
    adjust_amount: float = 0.0
    balance_after: float = 0.0


class APM150WorkflowRequest(BaseModel):
    company_code: str = "99"
    branch_code: str = "00"
    period_for_gl: Optional[str] = ""
    process_date: str  # DD/MM/YY
    doc_no: Optional[int] = None
    doc_type: str = "25"  # "23"=Debit Note, "25"=Credit Note
    action_type: str = "3"  # "1"=Adj.Cost, "3"=Goods Ret, "4"=Cancel RV
    doc_code: str = "253"
    vendor_code: str
    vendor_name: Optional[str] = ""
    department_code: str = "01"
    product_type: Optional[str] = "CAR"
    warehouse_code: Optional[str] = "GD1"
    tax_inv_no: Optional[str] = ""
    tax_inv_date: Optional[str] = ""
    tax_inv_amount: float = 0.0
    vat_flag: Optional[str] = "Y"
    vat_rate: Optional[float] = 7.0
    vat_amount: float = 0.0
    total_amount: float = 0.0
    narrative: Optional[str] = ""
    items: List[APM150WorkflowItem] = []
    settlements: List[APM150WorkflowSettlement] = []
    gl_entries: Optional[List[Dict[str, Any]]] = None


@router.get("/apm150/notes")
def list_apm150_notes(
    search: Optional[str] = Query(None, description="Search doc no, vendor, ref no, narrative"),
    note_type: Optional[str] = Query(None, description="C or D or ALL"),
    doc_code: Optional[str] = Query(None, description="171, 176 or ALL"),
    company_code: Optional[str] = Query("99"),
    branch_code: Optional[str] = Query(None),
    department: Optional[str] = Query(None),
    status: Optional[str] = Query(None, description="ALL, EDITABLE, LOCKED, A, I"),
    rv_status: Optional[str] = Query(None, description="ALL, EDITABLE, LOCKED (AS/400 CHKVAL / BIKPV1)"),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    limit: int = Query(100, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Debit / Credit Notes (AS/400 APM150 - BIKRT1 + BIKVM1 + BIKPV1)
    Supports Status Filtering matching APM130:
    - ALL: all notes
    - EDITABLE: active notes where VAT has NOT been filed to Revenue Dept (BIKPV1: VUP != 'Y' and VPR = 0 and VDN = 0)
    - LOCKED: cancelled notes or notes where VAT has already been filed to Revenue Dept (reprint only)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if company_code and company_code != "ALL":
        conditions.append('TRIM(rt1."CMPRT1") = :company_code')
        params["company_code"] = company_code.strip()

    if branch_code and branch_code != "ALL":
        conditions.append('TRIM(rt1."BRNRT1") = :branch_code')
        params["branch_code"] = branch_code.strip()

    # AS/400 APM150 strictly processes Debit / Credit Notes only:
    # 251-254 (Credit Note / ใบลดหนี้) and 231-234 (Debit Note / ใบเพิ่มหนี้)
    if doc_code and doc_code != "ALL":
        conditions.append('TRIM(rt1."DCDRT1") = :doc_code')
        params["doc_code"] = doc_code.strip()
    elif note_type and note_type != "ALL":
        if note_type == "C":
            conditions.append('TRIM(rt1."DCDRT1") IN (\'251\', \'252\', \'253\', \'254\')')
        elif note_type == "D":
            conditions.append('TRIM(rt1."DCDRT1") IN (\'231\', \'232\', \'233\', \'234\')')
        else:
            conditions.append('TRIM(rt1."DCDRT1") IN (\'231\', \'232\', \'233\', \'234\', \'251\', \'252\', \'253\', \'254\')')
    else:
        conditions.append('TRIM(rt1."DCDRT1") IN (\'231\', \'232\', \'233\', \'234\', \'251\', \'252\', \'253\', \'254\')')

    if department and department != "ALL":
        conditions.append('TRIM(rt1."DEPRT1") = :department')
        params["department"] = department.strip()

    # Date Filtering (IDTRT1 is YYMMDD)
    if date_from:
        d_from = parse_date_to_yymmdd(date_from)
        if d_from:
            conditions.append('rt1."IDTRT1" >= :date_from')
            params["date_from"] = d_from

    if date_to:
        d_to = parse_date_to_yymmdd(date_to)
        if d_to:
            conditions.append('rt1."IDTRT1" <= :date_to')
            params["date_to"] = d_to

    if search:
        s_clean = search.strip()
        conditions.append("""(
            CAST(rt1."DNORT1" AS TEXT) ILIKE :search
            OR TRIM(rt1."VNORT1") ILIKE :search
            OR TRIM(v."TNMVM1") ILIKE :search
            OR TRIM(rt1."RDNRT1") ILIKE :search
            OR TRIM(rt1."RRCRT1") ILIKE :search
            OR TRIM(rt1."NARRT1") ILIKE :search
        )""")
        params["search"] = f"%{s_clean}%"

    where_clause = " AND ".join(conditions)

    # Outer Filter for Document Status (EDITABLE / LOCKED matching APM130 CHKVAL)
    outer_conditions = ["1=1"]
    effective_status = (rv_status or status or "ALL").strip().upper()
    if effective_status == "EDITABLE":
        outer_conditions.append("status = 'A' AND is_tax_filed = FALSE")
    elif effective_status == "LOCKED":
        outer_conditions.append("(status = 'I' OR is_tax_filed = TRUE)")
    elif effective_status == "A":
        outer_conditions.append("status = 'A'")
    elif effective_status == "I":
        outer_conditions.append("status = 'I'")

    outer_where = " AND ".join(outer_conditions)

    cte_sql = f"""
        WITH raw_docs AS (
            SELECT 
                CASE WHEN BOOL_OR(TRIM(rt1."STSRT1") = 'I') THEN 'I' ELSE 'A' END AS status,
                MAX(rt1."YARRT1") AS fiscal_year,
                TRIM(rt1."CMPRT1") AS company_code,
                TRIM(rt1."BRNRT1") AS branch_code,
                MAX(TRIM(rt1."DCDRT1")) AS doc_code,
                rt1."DNORT1" AS doc_no,
                COUNT(*) AS item_count,
                MAX(rt1."IDTRT1") AS process_date,
                MAX(TRIM(rt1."VNORT1")) AS vendor_code,
                COALESCE(MAX(TRIM(v."TNMVM1")), 'ผู้จำหน่าย ' || MAX(TRIM(rt1."VNORT1"))) AS vendor_name,
                MAX(TRIM(rt1."DEPRT1")) AS department_code,
                MAX(TRIM(rt1."ATPRT1")) AS note_type,
                SUM(COALESCE(rt1."AMTRT1", 0.0)) AS amount,
                MAX(TRIM(rt1."RDNRT1")) AS ref_doc_no,
                MAX(rt1."RDTRT1") AS ref_doc_date,
                MAX(TRIM(rt1."RRCRT1")) AS tax_inv_no,
                MAX(TRIM(rt1."NARRT1")) AS narrative,
                MAX(COALESCE(rt1."VPCRT1", 7.0)) AS vat_rate,
                COALESCE(BOOL_OR(COALESCE(TRIM(pv.pv_vup), 'N') = 'Y' OR COALESCE(pv.pv_vpr, 0) != 0 OR COALESCE(pv.pv_vdn, 0) != 0), FALSE) AS is_tax_filed
            FROM iszdta."BIKRT1" rt1
            LEFT JOIN iszdta."BIKVM1" v ON TRIM(rt1."VNORT1") = TRIM(v."VNOVM1")
            LEFT JOIN LATERAL (
                SELECT 
                    pv1."VUPPV1" AS pv_vup,
                    pv1."VPRPV1" AS pv_vpr,
                    pv1."VDNPV1" AS pv_vdn
                FROM iszdta."BIKPV1" pv1
                WHERE pv1."RDNPV1" = rt1."DNORT1"
                  AND TRIM(pv1."CMPPV1") = TRIM(rt1."CMPRT1")
                  AND COALESCE(TRIM(pv1."STSPV1"), 'A') != 'I'
                ORDER BY pv1."RDTPV1" DESC
                LIMIT 1
            ) pv ON TRUE
            WHERE {where_clause}
            GROUP BY TRIM(rt1."CMPRT1"), TRIM(rt1."BRNRT1"), rt1."DNORT1"
        )
    """

    # 1. Total Count & Sum of AMTRT1
    sql_totals = text(f"""
        {cte_sql}
        SELECT 
            COUNT(*) AS total_count,
            COALESCE(SUM(amount), 0) AS total_amount_sum
        FROM raw_docs
        WHERE {outer_where}
    """)
    totals = db.execute(sql_totals, params).mappings().first()
    total_count = totals["total_count"] if totals else 0
    total_amount_sum = float(totals["total_amount_sum"]) if totals else 0.0

    # 2. Main Query: GROUP BY document (1 Document = 1 Row Header Summary)
    sql_main = text(f"""
        {cte_sql}
        SELECT *
        FROM raw_docs
        WHERE {outer_where}
        ORDER BY process_date DESC, doc_no DESC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql_main, params).mappings().fetchall()

    notes = []
    for r in rows:
        net_amt = float(r["amount"])
        v_rate = float(r["vat_rate"])
        if v_rate > 0:
            pre_tax_amt = round(net_amt / (1.0 + (v_rate / 100.0)), 2)
            v_amt = round(net_amt - pre_tax_amt, 2)
        else:
            pre_tax_amt = net_amt
            v_amt = 0.0

        d_code = (r["doc_code"] or "").strip()
        doc_labels = {
            "251": "ลดหนี้-ปรับราคาซื้อ",
            "252": "ลดหนี้-เจ้าหนี้การค้า",
            "253": "ลดหนี้-ส่งคืนสินค้าผู้ขาย",
            "254": "ลดหนี้-ยกเลิกใบรับสินค้า",
            "231": "เพิ่มหนี้-ปรับราคาซื้อ",
            "232": "เพิ่มหนี้-เจ้าหนี้การค้า",
            "233": "ปรับเพิ่ม-คืนซื้อสินค้า",
            "234": "เพิ่มหนี้-ยกเลิกใบรับสินค้า",
        }
        n_type = "C" if d_code.startswith("25") else ("D" if d_code.startswith("23") else (r["note_type"] or "C"))
        n_label = doc_labels.get(d_code, "ใบลดหนี้ (Credit Note)" if n_type == "C" else "ใบเพิ่มหนี้ (Debit Note)")

        is_tax_filed = bool(r["is_tax_filed"])
        is_cancelled = (r["status"] == "I")
        can_edit = (not is_cancelled and not is_tax_filed)
        lock_reason = "ยื่นภาษีให้สรรพากรแล้ว ไม่สามารถแก้ไขได้ (BIKPV1)" if is_tax_filed else ("เอกสารยกเลิกแล้ว" if is_cancelled else "")

        notes.append({
            "status": r["status"],
            "fiscal_year": r["fiscal_year"],
            "company_code": r["company_code"],
            "branch_code": r["branch_code"],
            "doc_code": r["doc_code"],
            "doc_no": r["doc_no"],
            "seq_no": 1,
            "item_count": int(r["item_count"]),
            "process_date": r["process_date"],
            "process_date_formatted": format_as400_date_2digit(r["process_date"]),
            "vendor_code": r["vendor_code"],
            "vendor_name": r["vendor_name"],
            "department_code": r["department_code"],
            "note_type": n_type,
            "note_type_label": n_label,
            "amount": pre_tax_amt,
            "vat_rate": v_rate,
            "vat_amount": v_amt,
            "net_amount": net_amt,
            "tax_inv_no": (r["tax_inv_no"] or "").strip(),
            "ref_doc_no": r["ref_doc_no"] or "-",
            "ref_doc_date": r["ref_doc_date"],
            "ref_doc_date_formatted": format_as400_date_2digit(r["ref_doc_date"]),
            "narrative": r["narrative"] or "-",
            "is_tax_filed": is_tax_filed,
            "can_edit": can_edit,
            "is_editable": can_edit,
            "lock_reason": lock_reason,
        })

    return {
        "success": True,
        "total_count": total_count,
        "total_amount_sum": total_amount_sum,
        "notes": notes,
    }


@router.get("/apm150/notes/{doc_no}")
def get_apm150_note_detail(
    doc_no: int,
    doc_code: Optional[str] = Query(None, description="Document Code e.g. 171, 176, etc."),
    company_code: str = Query("99"),
    db: Session = Depends(get_db),
):
    """
    Get detailed Debit/Credit Note (AS/400 APM150 - BIKRT1)
    """
    conditions = ['rt1."DNORT1" = :doc_no']
    params: Dict[str, Any] = {"doc_no": doc_no, "company_code": company_code.strip()}
    if company_code and company_code != "ALL":
        conditions.append('TRIM(rt1."CMPRT1") = :company_code')
    if doc_code and doc_code != "ALL":
        conditions.append('TRIM(rt1."DCDRT1") = :doc_code')
        params["doc_code"] = doc_code.strip()

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            CASE WHEN TRIM(rt1."STSRT1") = 'I' THEN 'I' ELSE 'A' END AS status,
            rt1."YARRT1" AS fiscal_year,
            TRIM(rt1."CMPRT1") AS company_code,
            TRIM(rt1."BRNRT1") AS branch_code,
            TRIM(rt1."DCDRT1") AS doc_code,
            rt1."DNORT1" AS doc_no,
            rt1."SEQRT1" AS seq_no,
            rt1."IDTRT1" AS process_date,
            TRIM(rt1."VNORT1") AS vendor_code,
            COALESCE(TRIM(v."TNMVM1"), 'ผู้จำหน่าย ' || TRIM(rt1."VNORT1")) AS vendor_name,
            TRIM(rt1."DEPRT1") AS department_code,
            TRIM(rt1."ATPRT1") AS note_type,
            COALESCE(rt1."AMTRT1", 0.0) AS amount,
            TRIM(rt1."RDNRT1") AS ref_doc_no,
            rt1."RDTRT1" AS ref_doc_date,
            TRIM(rt1."RRCRT1") AS tax_inv_no,
            rt1."DDTRT1" AS tax_inv_date,
            TRIM(rt1."NARRT1") AS narrative,
            COALESCE(rt1."VPCRT1", 7.0) AS vat_rate
        FROM iszdta."BIKRT1" rt1
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(rt1."VNORT1") = TRIM(v."VNOVM1")
        WHERE {where_clause}
        ORDER BY rt1."SEQRT1" ASC
    """)
    rows = db.execute(sql, params).mappings().fetchall()
    if not rows:
        raise HTTPException(status_code=404, detail=f"ไม่พบเอกสารเดบิต/เครดิตโน้ต #{doc_no}")

    first = rows[0]
    v_rate = float(first["vat_rate"])

    items = []
    total_net_amount = 0.0
    for idx, r in enumerate(rows):
        net_amt = float(r["amount"])
        if v_rate > 0:
            pre_amt = round(net_amt / (1.0 + (v_rate / 100.0)), 2)
            v_amt = round(net_amt - pre_amt, 2)
        else:
            pre_amt = net_amt
            v_amt = 0.0
        total_net_amount += net_amt
        items.append({
            "seq_no": idx + 1,
            "amount": pre_amt,
            "vat_rate": v_rate,
            "vat_amount": v_amt,
            "net_amount": net_amt,
            "ref_doc_no": r["ref_doc_no"] or "-",
            "ref_doc_date": r["ref_doc_date"],
            "ref_doc_date_formatted": format_as400_date_2digit(r["ref_doc_date"]),
            "narrative": r["narrative"] or "-",
        })

    # Also query BIKIT1 for line item records (chassis, engine, product details)
    sql_it1 = text("""
        SELECT 
            it1."SEQIT1" AS seq_no,
            TRIM(it1."ITNIT1") AS product_code,
            TRIM(it1."SERIT1") AS chassis_no,
            TRIM(it1."COLIT1") AS color_code,
            COALESCE(it1."QT1IT1", 1) AS qty1,
            COALESCE(it1."QT2IT1", 0) AS qty2,
            COALESCE(it1."UC1IT1", 0.0) AS unit_cost1,
            COALESCE(it1."UC2IT1", 0.0) AS unit_cost2,
            COALESCE(NULLIF(it1."CT1IT1", 0.0), it1."AT1IT1", 0.0) AS amount,
            COALESCE(it1."VAMIT1", 0.0) AS vat_amount,
            TRIM(it1."FWHIT1") AS warehouse_code,
            TRIM(it1."STSIT1") AS status,
            TRIM(it1."RDNIT1") AS it1_tax_inv_no,
            TRIM(sty."SNOSTY") AS engine_no,
            GREATEST(1, COALESCE(pm1."CVTPM1", 1)) AS conv_qty,
            TRIM(COALESCE(pm1."UT1PM1", '')) AS unit1,
            TRIM(COALESCE(pm1."UT2PM1", '')) AS unit2,
            COALESCE(NULLIF(TRIM(pm1."TN1PM1"), ''), NULLIF(TRIM(pm1."EN1PM1"), ''), 'รถยนต์ / อุปกรณ์') AS product_name
        FROM iszdta."BIKIT1" it1
        LEFT JOIN iszdta."BIKSTY" sty ON TRIM(it1."SERIT1") = TRIM(sty."SERSTY")
        LEFT JOIN iszdta."BIKPM1" pm1 ON TRIM(it1."ITNIT1") = TRIM(pm1."ITNPM1")
        WHERE it1."DNOIT1" = :doc_no AND TRIM(it1."CMPIT1") = :company_code
        ORDER BY it1."SEQIT1" ASC
    """)
    it1_rows = db.execute(sql_it1, {"doc_no": doc_no, "company_code": company_code.strip()[:2]}).mappings().fetchall()
    workflow_items = []
    if it1_rows:
        for it in it1_rows:
            workflow_items.append({
                "seq_no": int(it["seq_no"]),
                "product_code": it["product_code"] or "",
                "product_name": it["product_name"] or "รถยนต์ / อุปกรณ์",
                "chassis_no": it["chassis_no"] or "",
                "engine_no": it["engine_no"] or "-",
                "color_code": it["color_code"] or "",
                "qty1": float(it["qty1"]),
                "qty2": float(it["qty2"]),
                "conv_qty": effective_cvt(it["conv_qty"]),
                "unit1": (it["unit1"] or "").strip(),
                "unit2": (it["unit2"] or "").strip(),
                "unit_cost1": round(float(it["unit_cost1"]), 2),
                "unit_cost2": round(float(it["unit_cost2"]), 3),
                "amount": float(it["amount"]),
                "vat_amount": float(it["vat_amount"]),
                "net_amount": float(it["amount"]) + float(it["vat_amount"]),
                "warehouse_code": it["warehouse_code"] or "GD1",
                "status": it["status"] or "A",
                "tax_inv_no": it["it1_tax_inv_no"] or "",
            })

    # Retrieve tax invoice number & VAT flag from BIKPT1
    tax_inv_no = (first["tax_inv_no"] or "").strip()
    if not tax_inv_no and workflow_items:
        tax_inv_no = (workflow_items[0].get("tax_inv_no") or "").strip()
    pt_row = db.execute(
        text('SELECT TRIM("RNOPT1") AS rno, TRIM("VATPT1") AS vat_flag FROM iszdta."BIKPT1" WHERE "DNOPT1" = :dno AND TRIM("CMPPT1") = :cmp LIMIT 1'),
        {"dno": doc_no, "cmp": company_code.strip()[:2]}
    ).mappings().first()
    if not tax_inv_no and pt_row and pt_row["rno"]:
        tax_inv_no = pt_row["rno"]

    raw_pt_vat = (pt_row["vat_flag"] if pt_row and pt_row["vat_flag"] else "").upper()
    if raw_pt_vat in ("I", "E", "N"):
        vat_flag_val = raw_pt_vat
    elif v_rate <= 0:
        vat_flag_val = "N"
    else:
        vat_flag_val = "I" if (first["department_code"] or "01").strip() == "01" else "E"

    tax_inv_date = first["tax_inv_date"] or first["process_date"]

    if v_rate > 0:
        total_pre_tax = round(total_net_amount / (1.0 + (v_rate / 100.0)), 2)
        total_vat = round(total_net_amount - total_pre_tax, 2)
    else:
        total_pre_tax = total_net_amount
        total_vat = 0.0

    n_type = first["note_type"] or "C"
    n_label = "ใบเครดิตโน้ต (Credit Note)" if n_type == "C" else "ใบเดบิตโน้ต (Debit Note)"
    status_val = first["status"] or "A"
    wh_code = workflow_items[0]["warehouse_code"] if workflow_items else "GD1"
    is_car_doc = (first["department_code"] or "01").strip() == "01" or any(bool(it.get("chassis_no")) for it in workflow_items)
    gl_dcd = "405" if is_car_doc else "404"

    # Fetch G/L distribution from iszdta."GSKGT1"
    sql_gl = text("""
        SELECT
            gt."SEQGT1" AS seq_no,
            gt."SEQGT1" AS rc_no,
            1 AS sq_no,
            TRIM(COALESCE(gt."PFXGT1", '')) AS prefix_code,
            TRIM(gt."AGPGT1") || '-' || TRIM(gt."ASGGT1") || '-' || LPAD(TRIM(COALESCE(gt."ATPGT1", '00')), 2, '0') || '-' || LPAD(TRIM(COALESCE(gt."ARNGT1", '00')), 2, '0') AS account_code,
            TRIM(COALESCE(gt."NARGT1", '')) AS description,
            COALESCE(NULLIF(TRIM(ac."TNMAC1"), ''), TRIM(COALESCE(gt."NARGT1", ''))) AS account_name,
            CASE WHEN TRIM(gt."DCRGT1") = 'D' THEN COALESCE(gt."AMTGT1", 0.0) ELSE 0.0 END AS debit,
            CASE WHEN TRIM(gt."DCRGT1") = 'C' THEN COALESCE(gt."AMTGT1", 0.0) ELSE 0.0 END AS credit,
            TRIM(COALESCE(gt."STSGT1", 'A')) AS status
        FROM iszdta."GSKGT1" gt
        LEFT JOIN LATERAL (
            SELECT ac1."TNMAC1"
            FROM iszdta."GSKAC1" ac1
            WHERE TRIM(ac1."AGPAC1") = TRIM(gt."AGPGT1")
              AND TRIM(ac1."ASGAC1") = TRIM(gt."ASGGT1")
              AND TRIM(ac1."ATPAC1") = LPAD(TRIM(COALESCE(gt."ATPGT1", '00')), 2, '0')
              AND TRIM(ac1."ARNAC1") = LPAD(TRIM(COALESCE(gt."ARNGT1", '00')), 2, '0')
            ORDER BY CASE WHEN TRIM(ac1."CMPAC1") = TRIM(gt."CMPGT1") THEN 0 ELSE 1 END
            LIMIT 1
        ) ac ON TRUE
        WHERE TRIM(gt."CMPGT1") = :cmp
          AND gt."DNOGT1" = :dno
          AND TRIM(gt."RCDGT1") = :rcd
        ORDER BY gt."SEQGT1" ASC
    """)
    gl_rows = db.execute(sql_gl, {
        "cmp": (first["company_code"] or "99").strip()[:2],
        "dno": doc_no,
        "rcd": (first["doc_code"] or "253").strip()[:3],
    }).mappings().fetchall()

    gl_entries = []
    for r in gl_rows:
        g = dict(r)
        raw_pfx = (g.get("prefix_code") or "").strip()
        if len(raw_pfx) == 4 and "-" not in raw_pfx:
            g["prefix_code"] = f"{raw_pfx[:2]}-{raw_pfx[2:]}"
        elif not raw_pfx:
            g["prefix_code"] = f"{first['branch_code']}-{first['department_code']}"
        g["debit"] = float(g.get("debit") or 0.0)
        g["credit"] = float(g.get("credit") or 0.0)
        gl_entries.append(g)

    # Check if VAT has been filed to Revenue Dept (BIKPV1)
    sql_pv = text("""
        SELECT 
            COALESCE(TRIM("VUPPV1"), 'N') AS vup,
            COALESCE("VPRPV1", 0) AS vpr,
            COALESCE("VDNPV1", 0) AS vdn
        FROM iszdta."BIKPV1"
        WHERE "RDNPV1" = :doc_no
          AND TRIM("CMPPV1") = :cmp
          AND COALESCE(TRIM("STSPV1"), 'A') != 'I'
        ORDER BY "RDTPV1" DESC
        LIMIT 1
    """)
    pv_row = db.execute(sql_pv, {"doc_no": doc_no, "cmp": (first["company_code"] or "99").strip()[:2]}).mappings().first()
    is_tax_filed = False
    if pv_row and (pv_row["vup"] == "Y" or float(pv_row["vpr"] or 0) != 0 or float(pv_row["vdn"] or 0) != 0):
        is_tax_filed = True

    is_editable = (status_val == "A" and not is_tax_filed)
    lock_reason = "ยื่นภาษีให้สรรพากรแล้ว ไม่สามารถแก้ไขได้ (BIKPV1)" if is_tax_filed else ("เอกสารยกเลิกแล้ว" if status_val == "I" else "")

    return {
        "success": True,
        "note": {
            "status": status_val,
            "status_text": "ปกติ" if status_val == "A" else "ยกเลิก",
            "is_tax_filed": is_tax_filed,
            "is_editable": is_editable,
            "can_edit": is_editable,
            "lock_reason": lock_reason,
            "company_code": first["company_code"],
            "branch_code": first["branch_code"],
            "doc_code": first["doc_code"],
            "doc_no": first["doc_no"],
            "process_date": first["process_date"],
            "process_date_formatted": format_as400_date_2digit(first["process_date"]),
            "vendor_code": first["vendor_code"],
            "vendor_name": first["vendor_name"],
            "department_code": first["department_code"],
            "warehouse_code": wh_code,
            "tax_inv_no": tax_inv_no,
            "tax_inv_date": tax_inv_date,
            "tax_inv_date_formatted": format_as400_date_2digit(tax_inv_date) if tax_inv_date else "",
            "ref_doc_no": first["ref_doc_no"] or "-",
            "ref_doc_date": first["ref_doc_date"],
            "ref_doc_date_formatted": format_as400_date_2digit(first["ref_doc_date"]) if first["ref_doc_date"] else "",
            "narrative": first["narrative"] or "",
            "note_type": n_type,
            "note_type_label": n_label,
            "amount": total_pre_tax,
            "vat_flag": vat_flag_val,
            "vat_rate": v_rate,
            "vat_amount": total_vat,
            "total_amount": total_net_amount,
            "gl_book": gl_dcd,
            "gl_entries": gl_entries,
            "items": items,
            "workflow_items": workflow_items,
        }
    }


def get_or_allocate_apm150_doc_no(
    db: Session,
    company_code: str = "99",
    branch_code: str = "00",
    proc_date_num: int = 261016,
    is_car: bool = True,
    commit_increment: bool = True,
) -> int:
    """
    Generate next Document Number (DNORT1) matching AS/400 GENVOU/ADDVOU & BIKNB1 logic:
    - Car (ACCFA = 'Y'): Book Code (DCDNB1) = '611'
    - Non-Car (ACCFA = 'N'): Book Code (DCDNB1) = '614'
    - Month (01-12) and Year (YY) parsed from proc_date_num
    - Reads N01NB1 - N12NB1 from iszdta."BIKNB1"
    - If commit_increment == True, increments N{month}NB1 and updates BIKNB1
    """
    s_date = str(proc_date_num).zfill(6)
    try:
        year = int(s_date[:2])
    except (ValueError, IndexError):
        year = 26

    try:
        month = int(s_date[2:4])
    except (ValueError, IndexError):
        month = 10

    if month < 1 or month > 12:
        month = 10
    if year < 1:
        year = 26

    cmp_code = (company_code or "99").strip()[:2]
    brn_code = (branch_code or "00").strip()[:2]
    book_code = "611" if is_car else "614"
    col_name = f"N{month:02d}NB1"
    base_no = month * 10000

    # 1. Query BIKNB1 for current running number
    lock_clause = "FOR UPDATE" if commit_increment else ""
    sql_check = text(f"""
        SELECT "{col_name}" AS cur_val
        FROM iszdta."BIKNB1"
        WHERE TRIM("CMPNB1") = :cmp
          AND TRIM("BRNNB1") = :brn
          AND TRIM("DCDNB1") = :book_code
          AND "YARNB1" = :year
        {lock_clause}
    """)
    row = db.execute(sql_check, {
        "cmp": cmp_code,
        "brn": brn_code,
        "book_code": book_code,
        "year": year
    }).mappings().fetchone()

    cur_no = None
    if row and row["cur_val"] is not None and row["cur_val"] > 0:
        cur_no = int(row["cur_val"])
    else:
        # Check if row exists in BIKNB1 at all
        sql_exists = text("""
            SELECT 1 FROM iszdta."BIKNB1"
            WHERE TRIM("CMPNB1") = :cmp
              AND TRIM("BRNNB1") = :brn
              AND TRIM("DCDNB1") = :book_code
              AND "YARNB1" = :year
        """)
        exists = db.execute(sql_exists, {
            "cmp": cmp_code,
            "brn": brn_code,
            "book_code": book_code,
            "year": year
        }).scalar()

        if not exists:
            # Insert initial control record into BIKNB1
            sql_insert_nb1 = text("""
                INSERT INTO iszdta."BIKNB1" (
                    "CMPNB1", "BRNNB1", "DCDNB1", "YARNB1", "STSNB1",
                    "N01NB1", "N02NB1", "N03NB1", "N04NB1", "N05NB1", "N06NB1",
                    "N07NB1", "N08NB1", "N09NB1", "N10NB1", "N11NB1", "N12NB1"
                ) VALUES (
                    :cmp, :brn, :book_code, :year, 'A',
                    10000, 20000, 30000, 40000, 50000, 60000,
                    70000, 80000, 90000, 100000, 110000, 120000
                )
            """)
            try:
                db.execute(sql_insert_nb1, {
                    "cmp": cmp_code,
                    "brn": brn_code,
                    "book_code": book_code,
                    "year": year
                })
            except Exception:
                pass

        # Check existing max in BIKRT1
        sql_rt1 = text("""
            SELECT COALESCE(MAX("DNORT1"), :base_no) AS max_rt1
            FROM iszdta."BIKRT1"
            WHERE "DNORT1" >= :min_no AND "DNORT1" <= :max_no
              AND TRIM("CMPRT1") = :cmp
        """)
        max_rt1 = db.execute(sql_rt1, {
            "base_no": base_no,
            "min_no": base_no,
            "max_no": base_no + 9999,
            "cmp": cmp_code
        }).scalar() or base_no
        cur_no = max(int(max_rt1), base_no)

    next_no = cur_no + 1

    # Ensure no collision with BIKRT1
    while True:
        exists_in_rt1 = db.execute(text("""
            SELECT 1 FROM iszdta."BIKRT1"
            WHERE "DNORT1" = :check_no AND TRIM("CMPRT1") = :cmp
        """), {"check_no": next_no, "cmp": cmp_code}).scalar()
        if not exists_in_rt1:
            break
        next_no += 1

    if commit_increment:
        sql_update = text(f"""
            UPDATE iszdta."BIKNB1"
            SET "{col_name}" = :next_no
            WHERE TRIM("CMPNB1") = :cmp
              AND TRIM("BRNNB1") = :brn
              AND TRIM("DCDNB1") = :book_code
              AND "YARNB1" = :year
        """)
        db.execute(sql_update, {
            "next_no": next_no,
            "cmp": cmp_code,
            "brn": brn_code,
            "book_code": book_code,
            "year": year
        })

    return next_no


def get_next_apm150_doc_no(
    db: Session,
    company_code: str,
    proc_date_num: int,
    is_car: bool = True,
    branch_code: str = "00"
) -> int:
    return get_or_allocate_apm150_doc_no(
        db,
        company_code=company_code,
        branch_code=branch_code,
        proc_date_num=proc_date_num,
        is_car=is_car,
        commit_increment=True
    )


@router.get("/apm150/next-doc-no")
def get_apm150_next_doc_no_preview(
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    process_date: str = Query(""),
    department_code: str = Query("01"),
    product_type: str = Query("CAR"),
    db: Session = Depends(get_db),
):
    """
    Preview next Document Number (DNORT1) according to AS/400 GENVOU logic:
    - CAR / Dept 01 -> Book 611
    - Non-CAR / Parts -> Book 614
    - Does NOT commit increment to BIKNB1 (read-only preview).
    """
    proc_date_num = parse_date_to_yymmdd(process_date) if process_date else 261016
    if not proc_date_num:
        proc_date_num = 261016

    is_car = (product_type.upper() == "CAR" or department_code.strip() == "01")
    book_code = "611" if is_car else "614"

    next_no = get_or_allocate_apm150_doc_no(
        db,
        company_code=company_code,
        branch_code=branch_code,
        proc_date_num=proc_date_num,
        is_car=is_car,
        commit_increment=False
    )

    s_date = str(proc_date_num).zfill(6)
    year = int(s_date[:2])
    month = int(s_date[2:4])

    return {
        "success": True,
        "next_doc_no": next_no,
        "book_code": book_code,
        "book_label": f"เล่มรถยนต์ ({book_code})" if is_car else f"เล่มไม่ใช่รถยนต์ ({book_code})",
        "is_car": is_car,
        "period_month": month,
        "period_year": year
    }


@router.post("/apm150/notes")
def create_apm150_note(
    req: APM150NoteCreate,
    db: Session = Depends(get_db),
):
    """
    Create Debit/Credit Note (AS/400 APM150 - BIKRT1)
    """
    proc_date_num = parse_date_to_yymmdd(req.process_date)
    if not proc_date_num:
        raise HTTPException(status_code=400, detail="รูปแบบวันที่ทำรายการไม่ถูกต้อง (DD/MM/YY)")

    ref_date_num = parse_date_to_yymmdd(req.ref_doc_date) if req.ref_doc_date else 0

    # Get Next Document Number (DNORT1) matching AS/400 BIKNB1 Standard
    is_car = (
        (getattr(req, "product_type", None) and req.product_type.upper() == "CAR")
        or req.department_code.strip() == "01"
    )
    next_doc_no = get_or_allocate_apm150_doc_no(
        db,
        company_code=req.company_code,
        branch_code=req.branch_code,
        proc_date_num=proc_date_num,
        is_car=is_car,
        commit_increment=True
    )

    sql_insert_rt1 = text("""
        INSERT INTO iszdta."BIKRT1" (
            "STSRT1", "YARRT1", "CMPRT1", "BRNRT1", "DCDRT1",
            "DNORT1", "SEQRT1", "IDTRT1", "VNORT1", "DEPRT1",
            "ATPRT1", "AMTRT1", "CATRT1", "RDNRT1", "RDTRT1",
            "NARRT1", "VPCRT1"
        ) VALUES (
            'A', :fiscal_year, :cmp, :brn, :dcd,
            :dn_no, 1, :idt, :vno, :dep,
            :atp, :amt, :cat, :rdn, :rdt,
            :nar, :vpc
        )
    """)

    fiscal_year = int(str(proc_date_num)[:2])
    raw_vat_flag = (req.vat_flag or "I").strip().upper()[:1]
    vat_pct = float(req.vat_rate or 7.0) if raw_vat_flag in ("I", "E", "Y") else 0.0

    db.execute(sql_insert_rt1, {
        "fiscal_year": fiscal_year,
        "cmp": req.company_code.strip()[:2],
        "brn": req.branch_code.strip()[:2],
        "dcd": req.doc_code.strip()[:3],
        "dn_no": next_doc_no,
        "idt": proc_date_num,
        "vno": req.vendor_code.strip()[:5],
        "dep": req.department_code.strip()[:2],
        "atp": req.note_type.strip()[:1],
        "amt": req.amount,
        "cat": req.amount,
        "rdn": (req.ref_doc_no or "").strip()[:15],
        "rdt": ref_date_num,
        "nar": (req.narrative or "").strip()[:60],
        "vpc": vat_pct,
    })

    db.commit()

    label = "ใบเครดิตโน้ต" if req.note_type == "C" else "ใบเดบิตโน้ต"
    return {
        "success": True,
        "doc_no": next_doc_no,
        "note_type": req.note_type,
        "message": f"บันทึก{label} เลขที่ #{next_doc_no} เรียบร้อยแล้ว",
    }


@router.post("/apm150/notes/{doc_no}/cancel")
def cancel_apm150_note(
    doc_no: int,
    doc_code: Optional[str] = Query(None, description="Document Code e.g. 171, 176, etc."),
    company_code: str = Query("99"),
    db: Session = Depends(get_db),
):
    """
    Cancel Debit/Credit Note (AS/400 APM150 F4 Cancel)
    Sets STSRT1 = 'I' in iszdta."BIKRT1"
    """
    conditions = ['rt1."DNORT1" = :doc_no']
    params: Dict[str, Any] = {"doc_no": doc_no}
    if company_code and company_code != "ALL":
        conditions.append('TRIM(rt1."CMPRT1") = :cmp')
        params["cmp"] = company_code.strip()
    if doc_code and doc_code != "ALL":
        conditions.append('TRIM(rt1."DCDRT1") = :dcd')
        params["dcd"] = doc_code.strip()

    where_clause = " AND ".join(conditions)

    sql_check = text(f"""
        SELECT COUNT(*) 
        FROM iszdta."BIKRT1" rt1
        WHERE {where_clause}
    """)
    cnt = db.execute(sql_check, params).scalar() or 0
    if cnt == 0:
        raise HTTPException(status_code=404, detail=f"ไม่พบเอกสาร #{doc_no}")

    cmp_clean = (company_code or "99").strip()[:2] if company_code and company_code != "ALL" else "99"

    # Enforce VAT filing lock: cannot cancel if VAT has already been filed to Revenue Dept (BIKPV1: VUPPV1 = 'Y')
    sql_pv_chk = text("""
        SELECT 
            COALESCE(TRIM("VUPPV1"), 'N') AS vup,
            COALESCE("VPRPV1", 0) AS vpr,
            COALESCE("VDNPV1", 0) AS vdn
        FROM iszdta."BIKPV1"
        WHERE "RDNPV1" = :doc_no
          AND TRIM("CMPPV1") = :cmp
          AND COALESCE(TRIM("STSPV1"), 'A') != 'I'
        ORDER BY "RDTPV1" DESC
        LIMIT 1
    """)
    pv_chk = db.execute(sql_pv_chk, {"doc_no": doc_no, "cmp": cmp_clean}).mappings().first()
    if pv_chk and (pv_chk["vup"] == "Y" or float(pv_chk["vpr"] or 0) != 0 or float(pv_chk["vdn"] or 0) != 0):
        raise HTTPException(
            status_code=400,
            detail=f"ไม่สามารถยกเลิกเอกสาร #{doc_no} ได้ เนื่องจากภาษีซื้อถูกยื่นให้สรรพากรแล้ว (BIKPV1)"
        )

    # Revert previous BIKYM1 balance adjustments from existing active BIKRT1 settlements (AS/400 RTNYM1 / RTNYM2 / RTNYM3)
    sql_prev_rt1 = text("""
        SELECT "RDNRT1", "AMTRT1", "VNORT1", "CMPRT1", "DEPRT1", "ATPRT1", "DCDRT1"
        FROM iszdta."BIKRT1"
        WHERE "DNORT1" = :doc_no
          AND COALESCE(TRIM("STSRT1"), 'A') = 'A'
    """)
    prev_rows = db.execute(sql_prev_rt1, {"doc_no": doc_no}).mappings().fetchall()
    for pr in prev_rows:
        cmp_val = (pr["CMPRT1"] or "99").strip()[:2]
        vno_val = (pr["VNORT1"] or "").strip()[:5]
        dep_val = (pr["DEPRT1"] or "01").strip()[:2]
        atp_val = (pr["ATPRT1"] or "C").strip().upper()[:1]
        amt_val = float(pr["AMTRT1"] or 0.0)
        if pr["RDNRT1"] and amt_val > 0:
            delta_amt = amt_val if atp_val == "C" else -amt_val
            sql_revert_ym1 = text("""
                UPDATE iszdta."BIKYM1"
                SET "BALYM1" = GREATEST(0.0, COALESCE("BALYM1", 0.0) + :delta_amt),
                    "BCYYM1" = GREATEST(0.0, COALESCE("BCYYM1", 0.0) + :delta_amt),
                    "AVBYM1" = GREATEST(0.0, COALESCE("AVBYM1", 0.0) + :delta_amt),
                    "AVCYM1" = GREATEST(0.0, COALESCE("AVCYM1", 0.0) + :delta_amt),
                    "PRCYM1" = CASE WHEN GREATEST(0.0, COALESCE("BALYM1", 0.0) + :delta_amt) <= 0.01 THEN 'P' ELSE ' ' END
                WHERE TRIM("CMPYM1") = :cmp AND TRIM("VNOYM1") = :vno AND TRIM("DNOYM1") = :dno_ym1
            """)
            db.execute(sql_revert_ym1, {
                "delta_amt": delta_amt,
                "cmp": cmp_val,
                "vno": vno_val,
                "dno_ym1": pr["RDNRT1"].strip(),
            })
        if amt_val > 0 and vno_val:
            if atp_val == "C":
                db.execute(text("""
                    UPDATE iszdta."BIKYM3"
                    SET "MCNYM3" = GREATEST(0.0, COALESCE("MCNYM3", 0.0) - :amt)
                    WHERE TRIM("VNOYM3") = :vno AND TRIM("DEPYM3") = :dep
                """), {"amt": amt_val, "vno": vno_val, "dep": dep_val})
            else:
                db.execute(text("""
                    UPDATE iszdta."BIKYM3"
                    SET "MDNYM3" = GREATEST(0.0, COALESCE("MDNYM3", 0.0) - :amt)
                    WHERE TRIM("VNOYM3") = :vno AND TRIM("DEPYM3") = :dep
                """), {"amt": amt_val, "vno": vno_val, "dep": dep_val})

    cmp_clean = (company_code or "99").strip()[:2] if company_code and company_code != "ALL" else "99"
    # Cancel matching BIKYM2 A/P settlement rows (AS/400 RTNYM2)
    db.execute(text("""
        UPDATE iszdta."BIKYM2"
        SET "STSYM2" = 'I'
        WHERE "DNOYM2" = :doc_no AND TRIM("CMPYM2") = :cmp AND TRIM("DCDYM2") LIKE '2%'
    """), {"doc_no": doc_no, "cmp": cmp_clean})
    # Cancel matching GSKGT1 and GSKGMM G/L distribution rows (AS/400 FLGGT1 / FLGGMM)
    db.execute(text("""
        UPDATE iszdta."GSKGT1"
        SET "STSGT1" = 'I'
        WHERE "DNOGT1" = :doc_no AND TRIM("CMPGT1") = :cmp AND TRIM("RCDGT1") LIKE '2%'
    """), {"doc_no": doc_no, "cmp": cmp_clean})
    db.execute(text("""
        UPDATE iszdta."GSKGMM"
        SET "STSGMM" = 'I'
        WHERE "DNOGMM" = :doc_no AND TRIM("CMPGMM") = :cmp AND TRIM("RCDGMM") LIKE '2%'
    """), {"doc_no": doc_no, "cmp": cmp_clean})
    # Cancel matching BIKPV1 Purchase VAT rows (AS/400 DELPV1 / UP#PV1)
    db.execute(text("""
        UPDATE iszdta."BIKPV1"
        SET "STSPV1" = 'I'
        WHERE "RDNPV1" = :doc_no AND TRIM("CMPPV1") = :cmp AND TRIM("RCDPV1") LIKE '2%'
    """), {"doc_no": doc_no, "cmp": cmp_clean})
    _revert_apm150_stock(db=db, cmp_val=cmp_clean, doc_no=doc_no, mark_cancelled=True)

    sql_cancel = text(f"""
        UPDATE iszdta."BIKRT1" rt1
        SET "STSRT1" = 'I'
        WHERE {where_clause}
    """)
    db.execute(sql_cancel, params)
    db.commit()

    return {
        "success": True,
        "doc_no": doc_no,
        "new_status": "I",
    }


@router.get("/apm150/vendors")
def search_apm150_vendors(
    search: Optional[str] = Query(None),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    """Search vendors for APM150 (BIKVM1)"""
    return search_apm110_vendors(search=search, limit=limit, db=db)


@router.get("/apm150/vendor-vouchers")
def get_apm150_vendor_vouchers(
    vendor_code: str = Query(...),
    company_code: str = Query("99"),
    branch_code: Optional[str] = Query(None),
    department: Optional[str] = Query(None),
    edit_doc_no: Optional[int] = Query(None, description="Document number being edited to revert its balance in preview"),
    db: Session = Depends(get_db),
):
    """
    Get Pending Receipt Vouchers / Tax Invoices from BIKYM1 for Vendor (AS/400 SCRDA2 / SCRCT2)
    If edit_doc_no is provided, restores previously cut amounts from BIKRT1 so the user can re-allocate.
    """
    v_code = vendor_code.strip()
    c_code = company_code.strip()

    prev_cuts: Dict[str, float] = {}
    if edit_doc_no and edit_doc_no > 0:
        sql_prev = text("""
            SELECT TRIM("RDNRT1") AS voucher_no, "ATPRT1", SUM(COALESCE("AMTRT1", 0.0)) AS cut_amt
            FROM iszdta."BIKRT1"
            WHERE "DNORT1" = :doc_no AND TRIM("CMPRT1") = :cmp
            GROUP BY TRIM("RDNRT1"), "ATPRT1"
        """)
        rows_prev = db.execute(sql_prev, {"doc_no": edit_doc_no, "cmp": c_code[:2]}).fetchall()
        for r in rows_prev:
            if r[0]:
                atp_val = (r[1] or "C").strip().upper()[:1]
                signed_amt = float(r[2]) if atp_val == "C" else -float(r[2])
                prev_cuts[r[0].strip()] = signed_amt

    conditions = ['TRIM(ym1."VNOYM1") = :v_code', 'TRIM(ym1."CMPYM1") = :c_code', "COALESCE(TRIM(ym1.\"STSYM1\"), 'A') != 'I'"]
    params: Dict[str, Any] = {"v_code": v_code, "c_code": c_code}

    if branch_code and branch_code != "ALL":
        conditions.append('TRIM(ym1."BRNYM1") = :branch_code')
        params["branch_code"] = branch_code.strip()
    if department and department != "ALL":
        conditions.append('TRIM(ym1."DEPYM1") = :dept')
        params["dept"] = department.strip()

    where_clause = " AND ".join(conditions)

    if prev_cuts:
        params["prev_vouchers"] = tuple(prev_cuts.keys())
        balance_filter = '(COALESCE(ym1."BALYM1", ym1."AMTYM1", 0.0) > 0 OR TRIM(ym1."DNOYM1") IN :prev_vouchers)'
    else:
        balance_filter = 'COALESCE(ym1."BALYM1", ym1."AMTYM1", 0.0) > 0'

    sql = text(f"""
        SELECT 
            ROW_NUMBER() OVER(ORDER BY ym1."IDTYM1" ASC, ym1."DNOYM1" ASC) AS rc_no,
            TRIM(ym1."CMPYM1") AS company_code,
            TRIM(ym1."BRNYM1") AS branch_code,
            TRIM(ym1."DEPYM1") AS dept_code,
            ym1."YARYM1" AS fiscal_year,
            TRIM(ym1."DCDYM1") AS doc_code,
            TRIM(ym1."DNOYM1") AS voucher_no,
            ym1."IDTYM1" AS doc_date,
            ym1."DDTYM1" AS due_date,
            COALESCE(ym1."AMTYM1", 0.0) AS orig_amount,
            COALESCE(ym1."BALYM1", ym1."AMTYM1", 0.0) AS balance
        FROM iszdta."BIKYM1" ym1
        WHERE {where_clause}
          AND (TRIM(ym1."DCDYM1") = '602' OR TRIM(ym1."DCDYM1") LIKE '6%')
          AND {balance_filter}
        ORDER BY ym1."IDTYM1" ASC, ym1."DNOYM1" ASC
    """)

    rows = db.execute(sql, params).mappings().fetchall()

    if not rows:
        sql_all = text(f"""
            SELECT 
                ROW_NUMBER() OVER(ORDER BY ym1."IDTYM1" ASC, ym1."DNOYM1" ASC) AS rc_no,
                TRIM(ym1."CMPYM1") AS company_code,
                TRIM(ym1."BRNYM1") AS branch_code,
                TRIM(ym1."DEPYM1") AS dept_code,
                ym1."YARYM1" AS fiscal_year,
                TRIM(ym1."DCDYM1") AS doc_code,
                TRIM(ym1."DNOYM1") AS voucher_no,
                ym1."IDTYM1" AS doc_date,
                ym1."DDTYM1" AS due_date,
                COALESCE(ym1."AMTYM1", 0.0) AS orig_amount,
                COALESCE(ym1."BALYM1", ym1."AMTYM1", 0.0) AS balance
            FROM iszdta."BIKYM1" ym1
            WHERE {where_clause}
              AND (TRIM(ym1."DCDYM1") = '602' OR TRIM(ym1."DCDYM1") LIKE '6%')
            ORDER BY ym1."IDTYM1" ASC, ym1."DNOYM1" ASC
            LIMIT 50
        """)
        rows = db.execute(sql_all, params).mappings().fetchall()

    results = []
    for r in rows:
        v_no = (r["voucher_no"] or "").strip()
        cut_amt = prev_cuts.get(v_no, 0.0)
        curr_bal = float(r["balance"]) if float(r["balance"]) > 0 else float(r["orig_amount"])
        restored_bal = round(curr_bal + cut_amt, 2)
        results.append({
            "rc_no": r["rc_no"],
            "company_code": r["company_code"],
            "branch_code": r["branch_code"],
            "dept_code": r["dept_code"],
            "fiscal_year": r["fiscal_year"],
            "doc_code": r["doc_code"],
            "voucher_no": v_no,
            "doc_date": r["doc_date"],
            "doc_date_formatted": format_as400_date_2digit(r["doc_date"]),
            "due_date": r["due_date"],
            "due_date_formatted": format_as400_date_2digit(r["due_date"]),
            "amount": float(r["orig_amount"]),
            "balance": restored_bal,
            "previous_cut_amount": abs(cut_amt),
        })

    return {"success": True, "vouchers": results, "count": len(results)}


@router.get("/apm150/vehicles")
def get_apm150_vehicles(
    vendor_code: Optional[str] = Query(None),
    company_code: str = Query("99"),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """
    Get Available / Received Vehicles for Goods Return (AS/400 BIKOM4 / BIKSTY / BIKPM1)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {}

    if vendor_code and vendor_code != "ALL":
        conditions.append('TRIM(om4."VNOOM4") = :v_code')
        params["v_code"] = vendor_code.strip()
    if company_code and company_code != "ALL":
        conditions.append('TRIM(om4."CMPOM4") = :c_code')
        params["c_code"] = company_code.strip()

    if search:
        s = f"%{search.strip()}%"
        conditions.append('(TRIM(om4."SEROM4") ILIKE :s OR TRIM(om4."PRDOM4") ILIKE :s OR TRIM(sty."SNOSTY") ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT DISTINCT
            TRIM(om4."SEROM4") AS chassis_no,
            COALESCE(TRIM(sty."SNOSTY"), TRIM(sty."SERSTY"), '') AS engine_no,
            TRIM(om4."PRDOM4") AS product_code,
            COALESCE(TRIM(pm."TN1PM1"), '') AS product_name,
            TRIM(om4."COLOM4") AS color_code,
            COALESCE(
                (SELECT ROUND(im."CT1IM1" / COALESCE(NULLIF(im."QT1IM1", 0), NULLIF(im."AQ1IM1", 0), 1), 2)
                 FROM iszdta."BIKIM1" im
                 WHERE TRIM(im."SERIM1") = TRIM(om4."SEROM4")
                   AND COALESCE(TRIM(im."STSIM1"), 'A') != 'I'
                   AND COALESCE(im."CT1IM1", 0) > 0
                   AND (COALESCE(im."QT1IM1", 0) > 0 OR COALESCE(im."AQ1IM1", 0) > 0)
                 ORDER BY CASE WHEN COALESCE(im."QT1IM1", 0) > 0 THEN 0 ELSE 1 END, im."CT1IM1" DESC
                 LIMIT 1),
                (SELECT ROUND(it1."CT1IT1" / COALESCE(NULLIF(it1."QT1IT1", 0), 1), 2)
                 FROM iszdta."BIKIT1" it1
                 WHERE TRIM(it1."SERIT1") = TRIM(om4."SEROM4")
                   AND COALESCE(TRIM(it1."STSIT1"), 'A') != 'I'
                   AND TRIM(it1."DCDIT1") IN ('611', '614', '602')
                   AND COALESCE(it1."QT1IT1", 0) > 0
                   AND COALESCE(it1."CT1IT1", 0) > 0
                 ORDER BY it1."IDTIT1" DESC, it1."DNOIT1" DESC
                 LIMIT 1),
                ROUND(COALESCE(om4."UC1OM4", 0.0) / 1.07, 2)
            ) AS unit_cost1,
            COALESCE(om4."UC2OM4", 0.0) AS unit_cost2,
            GREATEST(1, COALESCE(pm."CVTPM1", 1)) AS conv_qty,
            TRIM(COALESCE(pm."UT1PM1", '')) AS unit1,
            TRIM(COALESCE(pm."UT2PM1", '')) AS unit2,
            om4."DNOOM4" AS receipt_doc_no,
            om4."RDTOM4" AS receipt_date
        FROM iszdta."BIKOM4" om4
        LEFT JOIN iszdta."BIKSTY" sty ON TRIM(om4."SEROM4") = TRIM(sty."SERSTY") OR TRIM(om4."SEROM4") = TRIM(sty."SNOSTY")
        LEFT JOIN iszdta."BIKPM1" pm ON TRIM(om4."PRDOM4") = TRIM(pm."ITNPM1")
        WHERE {where_clause}
          AND TRIM(om4."SEROM4") IS NOT NULL AND TRIM(om4."SEROM4") != ''
        ORDER BY om4."DNOOM4" DESC
        LIMIT 100
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    results = []
    for r in rows:
        results.append({
            "chassis_no": r["chassis_no"],
            "engine_no": r["engine_no"],
            "product_code": r["product_code"],
            "product_name": r["product_name"],
            "color_code": r["color_code"],
            "unit_cost1": round(float(r["unit_cost1"]), 2),
            "unit_cost2": round(float(r["unit_cost2"]), 3),
            "conv_qty": effective_cvt(r["conv_qty"]),
            "unit1": (r["unit1"] or "").strip(),
            "unit2": (r["unit2"] or "").strip(),
            "receipt_doc_no": r["receipt_doc_no"],
            "receipt_date": r["receipt_date"],
            "receipt_date_formatted": format_as400_date_2digit(r["receipt_date"]) if r["receipt_date"] else "",
        })
    return {"success": True, "vehicles": results, "count": len(results)}


@router.get("/apm150/chassis-lookup")
def lookup_apm150_chassis(
    search: Optional[str] = Query(None, description="ค้นหาหมายเลขคัสซี, เครื่อง, รุ่น หรือ รหัสสินค้า"),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    """
    Search vehicle chassis / frame numbers from iszdta.BIKSTY (with joined BIKOM4 and BIKPM1 attributes)
    """
    params: Dict[str, Any] = {"limit": limit}
    conditions = ["s.\"SERSTY\" IS NOT NULL", "TRIM(s.\"SERSTY\") != ''"]

    if search and search.strip():
        s = f"%{search.strip()}%"
        params["s"] = s
        conditions.append("""(
            s."SERSTY" ILIKE :s OR 
            s."SNOSTY" ILIKE :s OR 
            s."TCUSTY" ILIKE :s OR 
            s."TATSTY" ILIKE :s OR 
            m4."PRDOM4" ILIKE :s OR 
            pm."TN1PM1" ILIKE :s
        )""")

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT DISTINCT ON (TRIM(s."SERSTY"))
            TRIM(s."SERSTY") AS chassis_no,
            TRIM(COALESCE(s."SNOSTY", '')) AS engine_no,
            TRIM(COALESCE(s."STSSTY", '')) AS status,
            TRIM(COALESCE(s."CNOSTY", '')) AS customer_code,
            TRIM(COALESCE(s."TCUSTY", '')) AS customer_name,
            TRIM(COALESCE(s."TATSTY", '')) AS model_name,
            TRIM(COALESCE(m4."PRDOM4", '')) AS product_code,
            TRIM(COALESCE(pm."TN1PM1", s."TATSTY", '')) AS product_name,
            TRIM(COALESCE(m4."COLOM4", '')) AS color_code,
            COALESCE(
                (SELECT ROUND(im."CT1IM1" / COALESCE(NULLIF(im."QT1IM1", 0), NULLIF(im."AQ1IM1", 0), 1), 2)
                 FROM iszdta."BIKIM1" im
                 WHERE TRIM(im."SERIM1") = TRIM(s."SERSTY")
                   AND COALESCE(TRIM(im."STSIM1"), 'A') != 'I'
                   AND COALESCE(im."CT1IM1", 0) > 0
                   AND (COALESCE(im."QT1IM1", 0) > 0 OR COALESCE(im."AQ1IM1", 0) > 0)
                 ORDER BY CASE WHEN COALESCE(im."QT1IM1", 0) > 0 THEN 0 ELSE 1 END, im."CT1IM1" DESC
                 LIMIT 1),
                (SELECT ROUND(it1."CT1IT1" / COALESCE(NULLIF(it1."QT1IT1", 0), 1), 2)
                 FROM iszdta."BIKIT1" it1
                 WHERE TRIM(it1."SERIT1") = TRIM(s."SERSTY")
                   AND COALESCE(TRIM(it1."STSIT1"), 'A') != 'I'
                   AND TRIM(it1."DCDIT1") IN ('611', '614', '602')
                   AND COALESCE(it1."QT1IT1", 0) > 0
                   AND COALESCE(it1."CT1IT1", 0) > 0
                 ORDER BY it1."IDTIT1" DESC, it1."DNOIT1" DESC
                 LIMIT 1),
                ROUND(COALESCE(m4."UC1OM4", 0.0) / 1.07, 2)
            ) AS unit_cost1
        FROM iszdta."BIKSTY" s
        LEFT JOIN iszdta."BIKOM4" m4 ON TRIM(m4."SEROM4") = TRIM(s."SERSTY")
        LEFT JOIN iszdta."BIKPM1" pm ON TRIM(m4."PRDOM4") = TRIM(pm."ITNPM1")
        WHERE {where_clause}
        ORDER BY TRIM(s."SERSTY") ASC
        LIMIT :limit
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    results = []
    for r in rows:
        results.append({
            "chassis_no": r["chassis_no"],
            "engine_no": r["engine_no"],
            "status": r["status"],
            "customer_code": r["customer_code"],
            "customer_name": r["customer_name"],
            "model_name": r["model_name"],
            "product_code": r["product_code"],
            "product_name": r["product_name"],
            "color_code": r["color_code"],
            "unit_cost1": float(r["unit_cost1"]),
        })

    return {"success": True, "items": results, "count": len(results)}


class APM150ValidateItemsRequest(BaseModel):
    company_code: str = "99"
    warehouse_code: str = "GD1"
    doc_type: str = "25"
    action_type: str = "3"
    product_type: Optional[str] = "CAR"
    edit_doc_no: Optional[int] = None
    vendor_code: Optional[str] = None
    tax_inv_no: Optional[str] = None
    tax_inv_date: Optional[str] = None
    items: List[APM150WorkflowItem] = []


def _revert_apm150_stock(
    db: Session,
    cmp_val: str,
    doc_no: int,
    mark_cancelled: bool = False,
):
    """
    Revert inventory stock on-hand in BIKIM1 (AS/400 RTNIM1) for an existing APM150 Credit Note
    (DCDIT1 IN ('253', '254')) before updating or cancelling it.
    """
    old_it1_rows = db.execute(text("""
        SELECT TRIM(it1."DCDIT1") AS dcd,
               TRIM(it1."ITNIT1") AS prd,
               TRIM(COALESCE(it1."COLIT1", '')) AS col,
               TRIM(COALESCE(it1."SERIT1", '')) AS ser,
               TRIM(COALESCE(NULLIF(TRIM(it1."FWHIT1"), ''), 'GD1')) AS wh,
               COALESCE(it1."QT1IT1", 0) AS q1,
               COALESCE(it1."QT2IT1", 0) AS q2,
               COALESCE(it1."CT1IT1", 0) AS ct1,
               COALESCE(it1."CT2IT1", 0) AS ct2
        FROM iszdta."BIKIT1" it1
        INNER JOIN iszdta."BIKPM1" p ON UPPER(TRIM(p."ITNPM1")) = UPPER(TRIM(it1."ITNIT1"))
        WHERE TRIM(it1."CMPIT1") = :cmp
          AND it1."DNOIT1" = :dno
          AND COALESCE(TRIM(it1."STSIT1"), 'A') = 'A'
          AND TRIM(it1."DCDIT1") IN ('253', '254')
          AND COALESCE(TRIM(p."STKPM1"), 'N') = 'Y'
    """), {"cmp": cmp_val, "dno": doc_no}).mappings().fetchall()

    for r in old_it1_rows:
        cvt = _get_item_cvt(db, r["prd"])
        q1_r = float(r["q1"] or 0.0)
        q2_r = float(r["q2"] or 0.0)
        ct1_r = float(r["ct1"] or 0.0)
        ct2_r = float(r["ct2"] or 0.0)
        im1 = db.execute(text("""
            SELECT COALESCE("QT1IM1", 0) AS qt1, COALESCE("QT2IM1", 0) AS qt2,
                   COALESCE("CT1IM1", 0) AS ct1, COALESCE("CT2IM1", 0) AS ct2,
                   COALESCE("RQ1IM1", 0) AS rq1, COALESCE("RQ2IM1", 0) AS rq2,
                   COALESCE("RC1IM1", 0) AS rc1, COALESCE("RC2IM1", 0) AS rc2
            FROM iszdta."BIKIM1"
            WHERE TRIM("CMPIM1") = :cmp AND UPPER(TRIM("ITNIM1")) = UPPER(:prd)
              AND UPPER(TRIM(COALESCE("COLIM1", ''))) = UPPER(:col)
              AND UPPER(TRIM(COALESCE("SERIM1", ''))) = UPPER(:ser)
              AND UPPER(TRIM(COALESCE("WHSIM1", ''))) = UPPER(:wh)
            LIMIT 1 FOR UPDATE
        """), {"cmp": cmp_val, "prd": r["prd"], "col": r["col"], "ser": r["ser"], "wh": r["wh"]}).mappings().first()
        if im1 is not None:
            nq1, nq2 = add_dual_qty(im1["qt1"], im1["qt2"], q1_r, q2_r, cvt)
            tot_cos = round(float(im1["ct1"] or 0) + float(im1["ct2"] or 0) + ct1_r + ct2_r, 2)
            nc1, nc2 = split_dual_cost(nq1, nq2, tot_cos, cvt)
            naq1, naq2 = add_dual_qty(nq1, nq2, -float(im1["rq1"] or 0), -float(im1["rq2"] or 0), cvt)
            nac1 = max(0.0, round(nc1 - float(im1["rc1"] or 0), 2))
            nac2 = max(0.0, round(nc2 - float(im1["rc2"] or 0), 2))
            db.execute(text("""
                UPDATE iszdta."BIKIM1"
                SET "QT1IM1" = :qt1, "QT2IM1" = :qt2, "CT1IM1" = :ct1, "CT2IM1" = :ct2,
                    "AQ1IM1" = :aq1, "AQ2IM1" = :aq2, "AC1IM1" = :ac1, "AC2IM1" = :ac2
                WHERE TRIM("CMPIM1") = :cmp AND UPPER(TRIM("ITNIM1")) = UPPER(:prd)
                  AND UPPER(TRIM(COALESCE("COLIM1", ''))) = UPPER(:col)
                  AND UPPER(TRIM(COALESCE("SERIM1", ''))) = UPPER(:ser)
                  AND UPPER(TRIM(COALESCE("WHSIM1", ''))) = UPPER(:wh)
            """), {
                "cmp": cmp_val, "prd": r["prd"], "col": r["col"], "ser": r["ser"], "wh": r["wh"],
                "qt1": nq1, "qt2": nq2, "ct1": nc1, "ct2": nc2,
                "aq1": naq1, "aq2": naq2, "ac1": nac1, "ac2": nac2,
            })

    if mark_cancelled:
        db.execute(text("""
            UPDATE iszdta."BIKIT1"
            SET "STSIT1" = 'I'
            WHERE TRIM("CMPIT1") = :cmp AND "DNOIT1" = :dno
        """), {"cmp": cmp_val, "dno": doc_no})
        db.execute(text("""
            UPDATE iszdta."BIKPT1"
            SET "STSPT1" = 'I'
            WHERE TRIM("CMPPT1") = :cmp AND "DNOPT1" = :dno
        """), {"cmp": cmp_val, "dno": doc_no})
        db.execute(text("""
            UPDATE iszdta."BIKIM2"
            SET "STSIM2" = 'I'
            WHERE TRIM("CMPIM2") = :cmp AND "DNOIM2" = :dno
        """), {"cmp": cmp_val, "dno": doc_no})


def _validate_apm150_items_and_stock(
    db: Session,
    company_code: str,
    warehouse_code: str,
    doc_type: str,
    action_type: str,
    items: List[APM150WorkflowItem],
    edit_doc_no: Optional[int] = None,
) -> Dict[str, Any]:
    """
    Validate APM150 line items and stock on-hand (AS/400 EDTNEW & STKNLT):
    - Only validates stock for Credit Note (`doc_type == '25'`) with Goods Return / Cancel RV (`action_type in ('3', '4')`).
    - Debit Note (`doc_type == '23'`) skips stock checking completely.
    - Checks product existence in BIKPM1 and if STKPM1 == 'Y', verifies available stock in BIKIM1
      for the selected warehouse, color, and chassis >= return quantity.
    """
    cmp_val = (company_code or "99").strip()[:2]
    wh_val = (warehouse_code or "").strip().upper()
    d_type = (doc_type or "25").strip()
    a_type = (action_type or "3").strip()

    # Debit Note (23 - ใบเพิ่มหนี้) does not require stock check
    if d_type != "25":
        return {"valid": True}

    active_items = [
        (idx, it)
        for idx, it in enumerate(items)
        if (it.status or "A").strip().upper() not in ("I", "ยกเลิก")
    ]

    if a_type in ("3", "4") and not active_items:
        return {
            "valid": False,
            "message": "กรุณาระบุรายการสินค้าหรือรถยนต์ที่ต้องการส่งคืนอย่างน้อย 1 รายการ",
            "field": "product_code",
            "row_index": 0,
            "row_field": "product_code",
        }

    # Preload old quantities if editing an existing Credit Note
    old_qty_map: Dict[tuple, tuple] = {}
    if edit_doc_no and edit_doc_no > 0:
        old_rows = db.execute(text("""
            SELECT UPPER(TRIM("ITNIT1")) AS itn,
                   UPPER(TRIM(COALESCE("COLIT1", ''))) AS col,
                   UPPER(TRIM(COALESCE("SERIT1", ''))) AS ser,
                   UPPER(TRIM(COALESCE(NULLIF(TRIM("FWHIT1"), ''), 'GD1'))) AS wh,
                   SUM(COALESCE("QT1IT1", 0)) AS q1,
                   SUM(COALESCE("QT2IT1", 0)) AS q2
            FROM iszdta."BIKIT1"
            WHERE TRIM("CMPIT1") = :cmp
              AND "DNOIT1" = :dno
              AND COALESCE(TRIM("STSIT1"), 'A') = 'A'
              AND TRIM("DCDIT1") IN ('253', '254')
            GROUP BY 1, 2, 3, 4
        """), {"cmp": cmp_val, "dno": edit_doc_no}).mappings().fetchall()
        for r in old_rows:
            old_qty_map[(r["itn"], r["col"], r["ser"], r["wh"])] = (float(r["q1"] or 0.0), float(r["q2"] or 0.0))

    cumulative_req_map: Dict[tuple, float] = {}

    for row_idx, item in active_items:
        seq_num = row_idx + 1
        prd = (item.product_code or "").strip().upper()
        if not prd:
            if a_type in ("3", "4"):
                return {
                    "valid": False,
                    "message": f"แถวที่ {seq_num}: กรุณาระบุรหัสสินค้าที่ต้องการทำรายการ",
                    "field": "product_code",
                    "row_index": row_idx,
                    "row_field": "product_code",
                }
            continue

        # Step 1: Check product existence and STKPM1 in BIKPM1
        pm1 = db.execute(text("""
            SELECT TRIM("ITNPM1") AS item_code,
                   TRIM(COALESCE("TN1PM1", '')) AS item_name,
                   COALESCE(TRIM("STSPM1"), 'A') AS status,
                   COALESCE(TRIM("STKPM1"), 'N') AS stk_flag,
                   COALESCE("CVTPM1", 1) AS conv_qty
            FROM iszdta."BIKPM1"
            WHERE UPPER(TRIM("ITNPM1")) = :prd
            LIMIT 1
        """), {"prd": prd}).mappings().first()

        if pm1 is None:
            return {
                "valid": False,
                "message": f"แถวที่ {seq_num}: ไม่พบรหัสสินค้า '{prd}' ในทะเบียนสินค้า กรุณาตรวจสอบรหัสสินค้า",
                "field": "product_code",
                "row_index": row_idx,
                "row_field": "product_code",
            }

        if pm1["status"] == "I":
            return {
                "valid": False,
                "message": f"แถวที่ {seq_num}: รหัสสินค้า '{prd}' มีสถานะยกเลิกในระบบ ไม่สามารถนำมาทำรายการได้",
                "field": "product_code",
                "row_index": row_idx,
                "row_field": "product_code",
            }

        # Only check quantity and stock for Goods Return (3) or Cancel RV (4)
        if a_type not in ("3", "4"):
            continue

        q1 = float(item.qty1 or 0.0)
        q2 = float(item.qty2 or 0.0)
        cvt = max(1.0, float(pm1["conv_qty"] or 1.0))
        req_total_qty = (q1 * cvt) + q2

        if req_total_qty <= 0:
            return {
                "valid": False,
                "message": f"แถวที่ {seq_num}: กรุณาระบุจำนวน (#1) หรือจำนวน (#2) ของสินค้า '{prd}' ให้มากกว่า 0",
                "field": "qty1",
                "row_index": row_idx,
                "row_field": "qty1",
            }

        # Step 2: Check if STKPM1 == 'Y'
        if pm1["stk_flag"] != "Y":
            continue

        # Step 3: Check available stock in BIKIM1 for (cmp, prd, col, ser, wh)
        col_val = (item.color_code or "").strip().upper()
        ser_val = (item.chassis_no or "").strip().upper()
        key = (prd, col_val, ser_val, wh_val)
        cumulative_req_map[key] = cumulative_req_map.get(key, 0.0) + req_total_qty

        im1 = db.execute(text("""
            SELECT COALESCE(TRIM("STSIM1"), 'A') AS stsim1,
                   COALESCE("QT1IM1", 0) AS qt1,
                   COALESCE("QT2IM1", 0) AS qt2
            FROM iszdta."BIKIM1"
            WHERE TRIM("CMPIM1") = :cmp
              AND UPPER(TRIM("ITNIM1")) = :itn
              AND UPPER(TRIM(COALESCE("COLIM1", ''))) = :col
              AND UPPER(TRIM(COALESCE("SERIM1", ''))) = :ser
              AND UPPER(TRIM(COALESCE("WHSIM1", ''))) = :whs
            LIMIT 1
        """), {
            "cmp": cmp_val,
            "itn": prd,
            "col": col_val,
            "ser": ser_val,
            "whs": wh_val,
        }).mappings().first()

        old_q1, old_q2 = old_qty_map.get(key, (0.0, 0.0))
        avail_q1 = (float(im1["qt1"] or 0.0) if (im1 and im1["stsim1"] == "A") else 0.0) + old_q1
        avail_q2 = (float(im1["qt2"] or 0.0) if (im1 and im1["stsim1"] == "A") else 0.0) + old_q2
        avail_total_qty = (avail_q1 * cvt) + avail_q2

        if im1 is None or im1["stsim1"] != "A" or avail_total_qty < cumulative_req_map[key]:
            # Look up where stock of this item actually exists in BIKIM1
            alt_rows = db.execute(text("""
                SELECT TRIM(COALESCE("WHSIM1", '')) AS whs,
                       TRIM(COALESCE("COLIM1", '')) AS col,
                       TRIM(COALESCE("SERIM1", '')) AS ser,
                       COALESCE("QT1IM1", 0) AS qt1,
                       COALESCE("QT2IM1", 0) AS qt2
                FROM iszdta."BIKIM1"
                WHERE TRIM("CMPIM1") = :cmp
                  AND UPPER(TRIM("ITNIM1")) = :itn
                  AND COALESCE(TRIM("STSIM1"), 'A') = 'A'
                  AND (COALESCE("QT1IM1", 0) * :cvt + COALESCE("QT2IM1", 0)) > 0
                ORDER BY CASE WHEN UPPER(TRIM(COALESCE("WHSIM1", ''))) = :whs THEN 0 ELSE 1 END,
                         "QT1IM1" DESC
                LIMIT 5
            """), {"cmp": cmp_val, "itn": prd, "cvt": cvt, "whs": wh_val}).mappings().fetchall()

            same_wh_rows = [r for r in alt_rows if r["whs"].upper() == wh_val]
            other_wh_rows = [r for r in alt_rows if r["whs"].upper() != wh_val]

            # Case A: Stock exists in the selected warehouse, but color_code or chassis_no was not specified or mismatched
            if avail_total_qty <= 0 and same_wh_rows:
                s0 = same_wh_rows[0]
                parts = []
                if s0["col"]:
                    parts.append(f"สี {s0['col']}")
                if s0["ser"]:
                    parts.append(f"เลขคัสซี {s0['ser']}")
                detail_str = f" (ในคลัง {wh_val} มีสต็อก{': ' + ', '.join(parts) if parts else ''} คงเหลือ #1 = {float(s0['qt1']):g})"
                target_row_field = "chassis_no" if (s0["ser"] and ser_val != s0["ser"].upper()) else ("color_code" if (s0["col"] and col_val != s0["col"].upper()) else "qty1")
                return {
                    "valid": False,
                    "message": f"แถวที่ {seq_num}: ไม่พบสต็อกสินค้า {prd} ตามรหัสสีหรือเลขคัสซีที่ระบุในคลังสินค้า {wh_val}{detail_str} กรุณาระบุข้อมูลให้ตรงกับสต็อกที่มีอยู่",
                    "field": target_row_field,
                    "row_index": row_idx,
                    "row_field": target_row_field,
                }

            # Case B: No stock in selected warehouse, but stock exists in another warehouse (e.g. W00 vs GD1)
            if avail_total_qty <= 0 and other_wh_rows:
                o0 = other_wh_rows[0]
                parts = []
                if o0["col"]:
                    parts.append(f"สี {o0['col']}")
                if o0["ser"]:
                    parts.append(f"เลขคัสซี {o0['ser']}")
                extra_str = f" ({', '.join(parts)})" if parts else ""
                return {
                    "valid": False,
                    "message": f"แถวที่ {seq_num}: ไม่พบสต็อกสินค้า {prd} ในคลังสินค้า {wh_val} (พบสต็อกอยู่ในคลังสินค้า {o0['whs']}{extra_str} คงเหลือ #1 = {float(o0['qt1']):g}) ไม่สามารถส่งคืนสินค้าข้ามคลังได้",
                    "field": "warehouse",
                    "row_index": row_idx,
                    "row_field": "qty1",
                }

            # Case C: Stock exists for this exact key in the selected warehouse, but quantity is less than return quantity
            if avail_total_qty > 0 and avail_total_qty < cumulative_req_map[key]:
                return {
                    "valid": False,
                    "message": f"แถวที่ {seq_num}: สต็อกสินค้า {prd} ในคลังสินค้า {wh_val} มีไม่พอสำหรับการส่งคืน (คงเหลือในคลัง #1 = {avail_q1:g}, จำนวนที่ต้องการคืน #1 = {q1:g})",
                    "field": "qty1",
                    "row_index": row_idx,
                    "row_field": "qty1",
                }

            # Case D: 0 stock across all warehouses
            return {
                "valid": False,
                "message": f"แถวที่ {seq_num}: ไม่พบสต็อกคงเหลือของสินค้า {prd} ในคลังสินค้า {wh_val} (คงเหลือ #1 = 0) ไม่สามารถทำใบลดหนี้ส่งคืนสินค้าได้",
                "field": "qty1",
                "row_index": row_idx,
                "row_field": "qty1",
            }

    return {"valid": True}


@router.get("/apm150/check-tax-inv")
def check_apm150_tax_inv_duplicate(
    company_code: str = Query("99"),
    vendor_code: str = Query(...),
    tax_inv_no: str = Query(...),
    tax_inv_date: Optional[str] = Query(None, description="DD/MM/YY"),
    fiscal_year: Optional[int] = Query(None, description="2-digit year e.g. 26"),
    current_doc_no: Optional[int] = Query(None),
    db: Session = Depends(get_db),
):
    """
    APM150 Duplicate Tax Invoice Check (AS/400 APM150 line 1285: KPV156 CHAIN RPV156):
    Validates if tax invoice number already exists in iszdta."BIKPV1" / BIKYM1.
    """
    year_val = fiscal_year if isinstance(fiscal_year, int) else None
    if not year_val and tax_inv_date and isinstance(tax_inv_date, str):
        clean_d = tax_inv_date.strip().replace("/", "").replace("-", "")
        if len(clean_d) >= 6 and clean_d[4:6].isdigit():
            year_val = int(clean_d[4:6])
        elif len(clean_d) >= 2 and clean_d[-2:].isdigit():
            year_val = int(clean_d[-2:])
    if not year_val:
        year_val = datetime.now().year % 100

    cur_doc = current_doc_no if isinstance(current_doc_no, int) else None
    return _check_duplicate_vendor_invoice(
        db=db,
        company_code=company_code if isinstance(company_code, str) else "99",
        vendor_code=vendor_code if isinstance(vendor_code, str) else "",
        invoice_no=tax_inv_no if isinstance(tax_inv_no, str) else "",
        year_val=year_val,
        exclude_receipt_no=cur_doc,
    )


@router.post("/apm150/validate-items")
def validate_apm150_items_endpoint(
    req: APM150ValidateItemsRequest,
    db: Session = Depends(get_db),
):
    """
    Validate APM150 items & stock and duplicate tax invoice before advancing from Step 1 to Step 2.
    """
    # 1. Tax Invoice Duplication Check (AS/400 APM150 line 1285: KPV156 CHAIN RPV156)
    if req.tax_inv_no and req.tax_inv_no.strip() and req.vendor_code and req.vendor_code.strip():
        year_val = None
        if req.tax_inv_date:
            clean_d = req.tax_inv_date.strip().replace("/", "").replace("-", "")
            if len(clean_d) >= 6 and clean_d[4:6].isdigit():
                year_val = int(clean_d[4:6])
            elif len(clean_d) >= 2 and clean_d[-2:].isdigit():
                year_val = int(clean_d[-2:])
        if not year_val:
            year_val = datetime.now().year % 100

        dup_chk = _check_duplicate_vendor_invoice(
            db=db,
            company_code=req.company_code,
            vendor_code=req.vendor_code,
            invoice_no=req.tax_inv_no,
            year_val=year_val,
            exclude_receipt_no=req.edit_doc_no,
        )
        if dup_chk.get("is_duplicate"):
            raise HTTPException(
                status_code=400,
                detail={
                    "valid": False,
                    "field": "tax_inv_no",
                    "message": dup_chk.get("message") or "เลขที่ใบกำกับภาษีซ้ำกับข้อมูลในระบบ (BIKPV1) ไม่สามารถบันทึกซ้ำได้",
                }
            )

    res = _validate_apm150_items_and_stock(
        db=db,
        company_code=req.company_code,
        warehouse_code=req.warehouse_code,
        doc_type=req.doc_type,
        action_type=req.action_type,
        items=req.items,
        edit_doc_no=req.edit_doc_no,
    )
    if not res.get("valid"):
        raise HTTPException(status_code=400, detail=res)
    return {"success": True, **res}


@router.post("/apm150/workflow")
def save_apm150_workflow(
    req: APM150WorkflowRequest,
    db: Session = Depends(get_db),
):
    """
    Save Complete APM150 Debit/Credit Note Workflow (AS/400 SCRN02, SCRN04, SCRN08)
    Inserts BIKIT1 (Items), BIKRT1 (Header & Allocation), Updates BIKYM1 (Balances)
    """
    proc_date_num = parse_date_to_yymmdd(req.process_date)
    if not proc_date_num:
        raise HTTPException(status_code=400, detail="รูปแบบวันที่ทำรายการไม่ถูกต้อง (DD/MM/YY)")
    tax_inv_date_num = parse_date_to_yymmdd(req.tax_inv_date) if req.tax_inv_date else proc_date_num

    # 1. Tax Invoice Duplication Check (AS/400 APM150 line 1285: KPV156 CHAIN RPV156)
    if req.tax_inv_no and req.tax_inv_no.strip() and req.vendor_code and req.vendor_code.strip():
        inv_year = (tax_inv_date_num // 10000) if tax_inv_date_num else (datetime.now().year % 100)
        dup_chk = _check_duplicate_vendor_invoice(
            db=db,
            company_code=req.company_code,
            vendor_code=req.vendor_code,
            invoice_no=req.tax_inv_no,
            year_val=inv_year,
            exclude_receipt_no=req.doc_no if (req.doc_no and req.doc_no > 0) else None,
        )
        if dup_chk.get("is_duplicate"):
            raise HTTPException(
                status_code=400,
                detail=dup_chk.get("message") or "เลขที่ใบกำกับภาษีซ้ำกับข้อมูลในระบบ (BIKPV1) ไม่สามารถบันทึกซ้ำได้",
            )

    # Enforce VAT filing lock: cannot edit if VAT has already been filed to Revenue Dept (BIKPV1: VUPPV1 = 'Y')
    if req.doc_no and req.doc_no > 0:
        sql_pv_chk = text("""
            SELECT 
                COALESCE(TRIM("VUPPV1"), 'N') AS vup,
                COALESCE("VPRPV1", 0) AS vpr,
                COALESCE("VDNPV1", 0) AS vdn
            FROM iszdta."BIKPV1"
            WHERE "RDNPV1" = :doc_no
              AND TRIM("CMPPV1") = :cmp
              AND COALESCE(TRIM("STSPV1"), 'A') != 'I'
            ORDER BY "RDTPV1" DESC
            LIMIT 1
        """)
        pv_chk = db.execute(sql_pv_chk, {
            "doc_no": req.doc_no,
            "cmp": req.company_code.strip()[:2]
        }).mappings().first()
        if pv_chk and (pv_chk["vup"] == "Y" or float(pv_chk["vpr"] or 0) != 0 or float(pv_chk["vdn"] or 0) != 0):
            raise HTTPException(
                status_code=400,
                detail=f"ไม่สามารถแก้ไขเอกสาร #{req.doc_no} ได้ เนื่องจากภาษีซื้อถูกยื่นให้สรรพากรแล้ว (BIKPV1)"
            )

    # Validate items & stock for Credit Note (253 / 254) before modifying database
    val_res = _validate_apm150_items_and_stock(
        db=db,
        company_code=req.company_code,
        warehouse_code=req.warehouse_code or "GD1",
        doc_type=req.doc_type,
        action_type=req.action_type,
        items=req.items,
        edit_doc_no=req.doc_no if (req.doc_no and req.doc_no > 0) else None,
    )
    if not val_res.get("valid"):
        raise HTTPException(status_code=400, detail=val_res.get("message") or "ข้อมูลรายการสินค้าไม่ผ่านการตรวจสอบสต็อก")

    # 1. Determine or validate doc_no
    doc_no = req.doc_no
    is_edit_mode = False
    if doc_no and doc_no > 0:
        sql_exists = text("""
            SELECT COUNT(*) FROM iszdta."BIKRT1"
            WHERE "DNORT1" = :doc_no AND TRIM("CMPRT1") = :cmp
        """)
        exists_count = db.execute(sql_exists, {"doc_no": doc_no, "cmp": req.company_code.strip()[:2]}).scalar() or 0
        if exists_count > 0:
            is_edit_mode = True
            # Revert previous BIKYM1 balance adjustments from existing active BIKRT1 settlements (AS/400 RTNYM1 / RTNYM2 / RTNYM3)
            sql_prev_rt1 = text("""
                SELECT "RDNRT1", "AMTRT1", "ATPRT1", "DEPRT1"
                FROM iszdta."BIKRT1"
                WHERE "DNORT1" = :doc_no AND TRIM("CMPRT1") = :cmp
                  AND COALESCE(TRIM("STSRT1"), 'A') = 'A'
            """)
            prev_rows = db.execute(sql_prev_rt1, {"doc_no": doc_no, "cmp": req.company_code.strip()[:2]}).mappings().fetchall()
            for pr in prev_rows:
                atp_val = (pr["ATPRT1"] or "C").strip().upper()[:1]
                amt_val = float(pr["AMTRT1"] or 0.0)
                dep_val = (pr["DEPRT1"] or req.department_code or "01").strip()[:2]
                if pr["RDNRT1"] and amt_val > 0:
                    delta_amt = amt_val if atp_val == "C" else -amt_val
                    sql_revert_ym1 = text("""
                        UPDATE iszdta."BIKYM1"
                        SET "BALYM1" = GREATEST(0.0, COALESCE("BALYM1", 0.0) + :delta_amt),
                            "BCYYM1" = GREATEST(0.0, COALESCE("BCYYM1", 0.0) + :delta_amt),
                            "AVBYM1" = GREATEST(0.0, COALESCE("AVBYM1", 0.0) + :delta_amt),
                            "AVCYM1" = GREATEST(0.0, COALESCE("AVCYM1", 0.0) + :delta_amt),
                            "PRCYM1" = CASE WHEN GREATEST(0.0, COALESCE("BALYM1", 0.0) + :delta_amt) <= 0.01 THEN 'P' ELSE ' ' END
                        WHERE TRIM("CMPYM1") = :cmp AND TRIM("VNOYM1") = :vno AND TRIM("DNOYM1") = :dno_ym1
                    """)
                    db.execute(sql_revert_ym1, {
                        "delta_amt": delta_amt,
                        "cmp": req.company_code.strip()[:2],
                        "vno": req.vendor_code.strip()[:5],
                        "dno_ym1": pr["RDNRT1"].strip(),
                    })
                if amt_val > 0:
                    if atp_val == "C":
                        db.execute(text("""
                            UPDATE iszdta."BIKYM3"
                            SET "MCNYM3" = GREATEST(0.0, COALESCE("MCNYM3", 0.0) - :amt)
                            WHERE TRIM("VNOYM3") = :vno AND TRIM("DEPYM3") = :dep
                        """), {"amt": amt_val, "vno": req.vendor_code.strip()[:5], "dep": dep_val})
                    else:
                        db.execute(text("""
                            UPDATE iszdta."BIKYM3"
                            SET "MDNYM3" = GREATEST(0.0, COALESCE("MDNYM3", 0.0) - :amt)
                            WHERE TRIM("VNOYM3") = :vno AND TRIM("DEPYM3") = :dep
                        """), {"amt": amt_val, "vno": req.vendor_code.strip()[:5], "dep": dep_val})
            # Revert previous stock deductions in BIKIM1 before deleting old BIKIT1 rows
            _revert_apm150_stock(
                db=db,
                cmp_val=req.company_code.strip()[:2],
                doc_no=doc_no,
                mark_cancelled=False,
            )
            # Delete old records before inserting updated ones (F5 Correct Document standard)
            db.execute(text("""
                DELETE FROM iszdta."BIKRT1"
                WHERE "DNORT1" = :doc_no AND TRIM("CMPRT1") = :cmp
            """), {"doc_no": doc_no, "cmp": req.company_code.strip()[:2]})
            db.execute(text("""
                DELETE FROM iszdta."BIKYM2"
                WHERE "DNOYM2" = :doc_no AND TRIM("CMPYM2") = :cmp AND TRIM("DCDYM2") LIKE '2%'
            """), {"doc_no": doc_no, "cmp": req.company_code.strip()[:2]})
            db.execute(text("""
                DELETE FROM iszdta."BIKIT1"
                WHERE "DNOIT1" = :doc_no AND TRIM("CMPIT1") = :cmp
            """), {"doc_no": doc_no, "cmp": req.company_code.strip()[:2]})
            db.execute(text("""
                DELETE FROM iszdta."BIKPT1"
                WHERE "DNOPT1" = :doc_no AND TRIM("CMPPT1") = :cmp
            """), {"doc_no": doc_no, "cmp": req.company_code.strip()[:2]})
            db.execute(text("""
                DELETE FROM iszdta."BIKIM2"
                WHERE "DNOIM2" = :doc_no AND TRIM("CMPIM2") = :cmp
            """), {"doc_no": doc_no, "cmp": req.company_code.strip()[:2]})
            db.execute(text("""
                DELETE FROM iszdta."GSKGT1"
                WHERE "DNOGT1" = :doc_no AND TRIM("CMPGT1") = :cmp AND TRIM("RCDGT1") LIKE '2%'
            """), {"doc_no": doc_no, "cmp": req.company_code.strip()[:2]})
            db.execute(text("""
                DELETE FROM iszdta."GSKGMM"
                WHERE "DNOGMM" = :doc_no AND TRIM("CMPGMM") = :cmp AND TRIM("RCDGMM") LIKE '2%'
            """), {"doc_no": doc_no, "cmp": req.company_code.strip()[:2]})
            db.execute(text("""
                DELETE FROM iszdta."BIKPV1"
                WHERE "RDNPV1" = :doc_no AND TRIM("CMPPV1") = :cmp AND TRIM("RCDPV1") LIKE '2%'
            """), {"doc_no": doc_no, "cmp": req.company_code.strip()[:2]})
    else:
        is_car = (
            (getattr(req, "product_type", None) and req.product_type.upper() == "CAR")
            or req.department_code.strip() == "01"
            or any(bool(item.chassis_no and item.chassis_no.strip()) for item in req.items)
        )
        doc_no = get_or_allocate_apm150_doc_no(
            db,
            company_code=req.company_code,
            branch_code=req.branch_code,
            proc_date_num=proc_date_num,
            is_car=is_car,
            commit_increment=True
        )

    fiscal_year = int(str(proc_date_num)[:2])
    doc_code = req.doc_code.strip() if req.doc_code else f"{req.doc_type}{req.action_type}"
    note_type = "C" if req.doc_type == "25" else "D"
    raw_vat_flag = (req.vat_flag or "I").strip().upper()[:1]
    vat_pct = float(req.vat_rate or 7.0) if raw_vat_flag in ("I", "E", "Y") else 0.0

    tax_inv_date_num = parse_date_to_yymmdd(req.tax_inv_date) if req.tax_inv_date else proc_date_num

    # 2. Insert Items into BIKIT1 & BIKPT1 (AS/400 APM150 standard: unit_cost1 & amount are pre-VAT stock cost)
    for idx, item in enumerate(req.items, start=1):
        prd_clean = (item.product_code or "").strip()[:20]
        cvt_it = _get_item_cvt(db, prd_clean)
        q1_norm, q2_norm = add_dual_qty(0, 0, item.qty1, item.qty2, cvt_it)
        u1_clean = round(float(item.unit_cost1 or 0.0), 2)
        u2_clean = round(float(item.unit_cost2 or 0.0), 3) if cvt_it > 1 else 0.0
        if cvt_it > 1 and u1_clean > 0 and u2_clean == 0:
            u2_clean = calc_level2_unit(u1_clean, cvt_it)
        item_gross = round(float(item.amount or (q1_norm * u1_clean + q2_norm * u2_clean)), 2)
        if raw_vat_flag in ("I", "E", "Y") and vat_pct > 0:
            item_at1 = item_gross
            item_vam = round(item_at1 * (vat_pct / 100.0), 2)
        else:
            item_at1 = item_gross
            item_vam = 0.0

        sql_ins_it1 = text("""
            INSERT INTO iszdta."BIKIT1" (
                "CMPIT1", "BRNIT1", "DCDIT1", "DNOIT1", "SEQIT1",
                "IDTIT1", "STSIT1", "DEPIT1", "ITNIT1", "COLIT1",
                "SERIT1", "QT1IT1", "QT2IT1", "UC1IT1", "UC2IT1",
                "CT1IT1", "CT2IT1", "VNOIT1", "FWHIT1",
                "AT1IT1", "VAMIT1", "AT2IT1", "VPCIT1", "RDNIT1"
            ) VALUES (
                :cmp, :brn, :dcd, :dno, :seq,
                :idt, :sts, :dep, :itn, :col,
                :ser, :qt1, :qt2, :uc1, :uc2,
                :ct1, :ct2, :vno, :fwh,
                :at1, :vam, :at2, :vpc, :rdn
            )
        """)
        db.execute(sql_ins_it1, {
            "cmp": req.company_code.strip()[:2],
            "brn": req.branch_code.strip()[:2],
            "dcd": doc_code[:3],
            "dno": doc_no,
            "seq": idx,
            "idt": proc_date_num,
            "sts": item.status[:1] if item.status else "A",
            "dep": req.department_code.strip()[:2],
            "itn": prd_clean,
            "col": (item.color_code or "").strip()[:4],
            "ser": (item.chassis_no or "").strip()[:20],
            "qt1": q1_norm,
            "qt2": q2_norm,
            "uc1": u1_clean,
            "uc2": u2_clean,
            "ct1": item_gross,
            "ct2": 0.0,
            "vno": req.vendor_code.strip()[:5],
            "fwh": (req.warehouse_code or "GD1").strip()[:3],
            "at1": item_at1,
            "vam": item_vam,
            "at2": 0.0,
            "vpc": int(vat_pct),
            "rdn": (req.tax_inv_no or "").strip()[:15],
        })

        # Insert BIKPT1 (FBIKPT101 in AS/400 APM150)
        sql_ins_pt1 = text("""
            INSERT INTO iszdta."BIKPT1" (
                "CMPPT1", "BRNPT1", "DCDPT1", "DNOPT1", "SEQPT1",
                "YARPT1", "DODPT1", "DEPPT1", "VNOPT1", "RNOPT1",
                "PRDPT1", "COLPT1", "SERPT1", "QR1PT1", "QR2PT1",
                "UC1PT1", "UC2PT1", "AT1PT1", "AT2PT1", "VATPT1",
                "VPCPT1", "VAMPT1", "STSPT1", "FWHPT1", "TWHPT1"
            ) VALUES (
                :cmp, :brn, :dcd, :dno, :seq,
                :yar, :idt, :dep, :vno, :rno,
                :prd, :col, :ser, :qr1, :qr2,
                :uc1, :uc2, :at1, :at2, :vat,
                :vpc, :vam, :sts, :fwh, :twh
            )
        """)
        db.execute(sql_ins_pt1, {
            "cmp": req.company_code.strip()[:2],
            "brn": req.branch_code.strip()[:2],
            "dcd": doc_code[:3],
            "dno": doc_no,
            "seq": idx,
            "yar": fiscal_year,
            "idt": proc_date_num,
            "dep": req.department_code.strip()[:2],
            "vno": req.vendor_code.strip()[:5],
            "rno": (req.tax_inv_no or "").strip()[:15],
            "prd": prd_clean,
            "col": (item.color_code or "").strip()[:4],
            "ser": (item.chassis_no or "").strip()[:20],
            "qr1": q1_norm,
            "qr2": q2_norm,
            "uc1": u1_clean,
            "uc2": u2_clean,
            "at1": item_at1,
            "at2": 0.0,
            "vat": raw_vat_flag if raw_vat_flag in ("I", "E", "N") else "I",
            "vpc": vat_pct,
            "vam": item_vam,
            "sts": item.status[:1] if item.status else "A",
            "fwh": (req.warehouse_code or "GD1").strip()[:3],
            "twh": (req.warehouse_code or "GD1").strip()[:3],
        })

        # Update Stock On-Hand in BIKIM1 & Insert Movement in BIKIM2 for Credit Note Goods Return / Cancel RV (253 / 254)
        item_sts = (item.status[:1] if item.status else "A").upper()
        prd_clean = (item.product_code or "").strip()[:20]
        if item_sts == "A" and prd_clean and doc_code[:3] in ("253", "254"):
            pm1_stk = db.execute(text("""
                SELECT COALESCE(TRIM("STKPM1"), 'N') AS stk
                FROM iszdta."BIKPM1"
                WHERE UPPER(TRIM("ITNPM1")) = UPPER(:prd)
                LIMIT 1
            """), {"prd": prd_clean}).mappings().first()
            if pm1_stk and pm1_stk["stk"] == "Y":
                wh_clean = (req.warehouse_code or "GD1").strip()[:3]
                col_clean = (item.color_code or "").strip()[:4]
                ser_clean = (item.chassis_no or "").strip()[:20]
                q1_val = float(q1_norm)
                q2_val = float(q2_norm)
                amt_val = float(item_gross)
                cur_im1 = db.execute(text("""
                    SELECT COALESCE("QT1IM1", 0) AS qt1, COALESCE("QT2IM1", 0) AS qt2,
                           COALESCE("CT1IM1", 0) AS ct1, COALESCE("CT2IM1", 0) AS ct2,
                           COALESCE("RQ1IM1", 0) AS rq1, COALESCE("RQ2IM1", 0) AS rq2,
                           COALESCE("RC1IM1", 0) AS rc1, COALESCE("RC2IM1", 0) AS rc2
                    FROM iszdta."BIKIM1"
                    WHERE TRIM("CMPIM1") = :cmp
                      AND UPPER(TRIM("ITNIM1")) = UPPER(:prd)
                      AND UPPER(TRIM(COALESCE("COLIM1", ''))) = UPPER(:col)
                      AND UPPER(TRIM(COALESCE("SERIM1", ''))) = UPPER(:ser)
                      AND UPPER(TRIM(COALESCE("WHSIM1", ''))) = UPPER(:wh)
                    LIMIT 1 FOR UPDATE
                """), {
                    "cmp": req.company_code.strip()[:2],
                    "prd": prd_clean,
                    "col": col_clean,
                    "ser": ser_clean,
                    "wh": wh_clean,
                }).mappings().first()
                if cur_im1 is not None:
                    nq1, nq2 = add_dual_qty(cur_im1["qt1"], cur_im1["qt2"], -q1_val, -q2_val, cvt_it)
                    new_cos = max(0.0, round(float(cur_im1["ct1"] or 0) + float(cur_im1["ct2"] or 0) - amt_val, 2))
                    nc1, nc2 = split_dual_cost(nq1, nq2, new_cos, cvt_it)
                    naq1, naq2 = add_dual_qty(nq1, nq2, -float(cur_im1["rq1"] or 0), -float(cur_im1["rq2"] or 0), cvt_it)
                    nac1 = max(0.0, round(nc1 - float(cur_im1["rc1"] or 0), 2))
                    nac2 = max(0.0, round(nc2 - float(cur_im1["rc2"] or 0), 2))
                    db.execute(text("""
                        UPDATE iszdta."BIKIM1"
                        SET "QT1IM1" = :qt1, "QT2IM1" = :qt2, "CT1IM1" = :ct1, "CT2IM1" = :ct2,
                            "AQ1IM1" = :aq1, "AQ2IM1" = :aq2, "AC1IM1" = :ac1, "AC2IM1" = :ac2
                        WHERE TRIM("CMPIM1") = :cmp
                          AND UPPER(TRIM("ITNIM1")) = UPPER(:prd)
                          AND UPPER(TRIM(COALESCE("COLIM1", ''))) = UPPER(:col)
                          AND UPPER(TRIM(COALESCE("SERIM1", ''))) = UPPER(:ser)
                          AND UPPER(TRIM(COALESCE("WHSIM1", ''))) = UPPER(:wh)
                    """), {
                        "cmp": req.company_code.strip()[:2], "prd": prd_clean,
                        "col": col_clean, "ser": ser_clean, "wh": wh_clean,
                        "qt1": nq1, "qt2": nq2, "ct1": nc1, "ct2": nc2,
                        "aq1": naq1, "aq2": naq2, "ac1": nac1, "ac2": nac2,
                    })

                db.execute(text("""
                    INSERT INTO iszdta."BIKIM2" (
                        "STSIM2", "CMPIM2", "BRNIM2", "ITNIM2", "COLIM2", "SERIM2",
                        "IDTIM2", "MOVIM2", "DCDIM2", "DNOIM2", "SEQIM2", "DEPIM2",
                        "DESIM2", "FWHIM2", "TWHIM2", "QT1IM2", "QT2IM2", "CT1IM2",
                        "CT2IM2", "AT1IM2", "AT2IM2", "UC1IM2", "UC2IM2", "UP1IM2",
                        "UP2IM2", "RORIM2", "ORDIM2", "VNOIM2", "VCTIM2", "ABBIM2"
                    ) VALUES (
                        'A', :cmp, :brn, :prd, :col, :ser,
                        :idt, '24', :dcd, :dno, :seq, :dep,
                        :nar, :fwh, :twh, :q1, :q2, :ct1,
                        0.0, :at1, 0.0, :uc1, :uc2, 0.0,
                        0.0, '', '', :vno, 0, 'RET'
                    )
                """), {
                    "cmp": req.company_code.strip()[:2],
                    "brn": req.branch_code.strip()[:2],
                    "prd": prd_clean,
                    "col": col_clean,
                    "ser": ser_clean,
                    "idt": proc_date_num,
                    "dcd": doc_code[:3],
                    "dno": doc_no,
                    "seq": idx,
                    "dep": req.department_code.strip()[:2],
                    "nar": (req.narrative or "").strip()[:25],
                    "fwh": wh_clean,
                    "twh": wh_clean,
                    "q1": q1_val,
                    "q2": q2_val,
                    "ct1": amt_val,
                    "at1": amt_val,
                    "uc1": u1_clean,
                    "uc2": u2_clean,
                    "vno": req.vendor_code.strip()[:5],
                })

    # 3. Insert Settlements into BIKRT1, BIKYM2 and update BIKYM1, BIKYM3 (AS/400 EDIT07: UPDRT1, UPDYM1, UPDYM2, UPDYM3)
    active_settlements = [s for s in (req.settlements or []) if s.adjust_amount > 0]
    if active_settlements:
        for s_idx, s in enumerate(active_settlements, start=1):
            s_date_num = parse_date_to_yymmdd(s.voucher_date) if s.voucher_date else proc_date_num
            v_no_clean = s.voucher_no.strip()[:15]

            # Fetch target invoice row from BIKYM1 to get exact RDT, RDC, RSQ, YAR
            ym1_row = db.execute(text("""
                SELECT "YARYM1", "IDTYM1", "DCDYM1", "SEQYM1", "DEPYM1"
                FROM iszdta."BIKYM1"
                WHERE TRIM("CMPYM1") = :cmp AND TRIM("VNOYM1") = :vno AND TRIM("DNOYM1") = :dno_ym1
                LIMIT 1
            """), {
                "cmp": req.company_code.strip()[:2],
                "vno": req.vendor_code.strip()[:5],
                "dno_ym1": v_no_clean,
            }).mappings().fetchone()

            ref_doc_code = (
                (ym1_row["DCDYM1"].strip()[:3] if ym1_row and ym1_row["DCDYM1"] else None)
                or (s.voucher_doc_code or "602").strip()[:3]
            )
            ref_date_num = int(ym1_row["IDTYM1"]) if (ym1_row and ym1_row["IDTYM1"]) else s_date_num
            ref_seq_no = int(ym1_row["SEQYM1"] or 0) if ym1_row else 0
            ref_year = int(ym1_row["YARYM1"]) if (ym1_row and ym1_row["YARYM1"]) else fiscal_year

            sql_ins_rt1 = text("""
                INSERT INTO iszdta."BIKRT1" (
                    "STSRT1", "YARRT1", "CMPRT1", "BRNRT1", "DCDRT1",
                    "DNORT1", "SEQRT1", "IDTRT1", "VNORT1", "DEPRT1",
                    "ATPRT1", "AMTRT1", "CATRT1", "RDCRT1", "RDNRT1",
                    "RDTRT1", "RRCRT1", "DDTRT1", "NARRT1", "VPCRT1"
                ) VALUES (
                    'A', :fiscal_year, :cmp, :brn, :dcd,
                    :dno, :seq, :idt, :vno, :dep,
                    :atp, :amt, :cat, :rdc, :rdn,
                    :rdt, :rrc, :ddt, :nar, :vpc
                )
            """)
            db.execute(sql_ins_rt1, {
                "fiscal_year": fiscal_year,
                "cmp": req.company_code.strip()[:2],
                "brn": req.branch_code.strip()[:2],
                "dcd": doc_code[:3],
                "dno": doc_no,
                "seq": s_idx,
                "idt": proc_date_num,
                "vno": req.vendor_code.strip()[:5],
                "dep": req.department_code.strip()[:2],
                "atp": note_type,
                "amt": s.adjust_amount,
                "cat": s.adjust_amount,
                "rdc": ref_doc_code,
                "rdn": v_no_clean,
                "rdt": ref_date_num,
                "rrc": (req.tax_inv_no or "").strip()[:15],
                "ddt": tax_inv_date_num,
                "nar": (req.narrative or "").strip()[:60],
                "vpc": vat_pct,
            })

            # Update BIKYM1 balance (Credit Note 'C' subtracts from balance; Debit Note 'D' adds to balance)
            delta_ym1 = -float(s.adjust_amount) if note_type == "C" else float(s.adjust_amount)
            sql_upd_ym1 = text("""
                UPDATE iszdta."BIKYM1"
                SET "BALYM1" = GREATEST(0.0, COALESCE("BALYM1", 0.0) + :delta_amt),
                    "BCYYM1" = GREATEST(0.0, COALESCE("BCYYM1", COALESCE("BALYM1", 0.0)) + :delta_amt),
                    "AVBYM1" = GREATEST(0.0, COALESCE("AVBYM1", COALESCE("BALYM1", 0.0)) + :delta_amt),
                    "AVCYM1" = GREATEST(0.0, COALESCE("AVCYM1", COALESCE("BALYM1", 0.0)) + :delta_amt),
                    "PRCYM1" = CASE WHEN GREATEST(0.0, COALESCE("BALYM1", 0.0) + :delta_amt) <= 0.01 THEN 'P' ELSE ' ' END
                WHERE TRIM("CMPYM1") = :cmp AND TRIM("VNOYM1") = :vno AND TRIM("DNOYM1") = :dno_ym1
            """)
            db.execute(sql_upd_ym1, {
                "delta_amt": delta_ym1,
                "cmp": req.company_code.strip()[:2],
                "vno": req.vendor_code.strip()[:5],
                "dno_ym1": v_no_clean,
            })

            # Insert A/P transaction into BIKYM2 (AS/400 UPDYM2)
            sql_ins_ym2 = text("""
                INSERT INTO iszdta."BIKYM2" (
                    "YARYM2", "CMPYM2", "BRNYM2", "DCDYM2", "DNOYM2", "SEQYM2",
                    "STSYM2", "ATPYM2", "VNOYM2", "DEPYM2", "RDCYM2", "RDNYM2",
                    "RSQYM2", "RDTYM2", "IDTYM2", "AMTYM2", "ACYYM2", "VTPYM2",
                    "NTEYM2", "DDTYM2", "PRTYM2"
                ) VALUES (
                    :fiscal_year, :cmp, :brn, :dcd, :dno, :seq,
                    'A', :atp, :vno, :dep, :rdc, :rdn,
                    :rsq, :rdt, :idt, :amt, :acy, :vtp,
                    :nte, :ddt, 'N'
                )
            """)
            db.execute(sql_ins_ym2, {
                "fiscal_year": fiscal_year,
                "cmp": req.company_code.strip()[:2],
                "brn": req.branch_code.strip()[:2],
                "dcd": doc_code[:3],
                "dno": doc_no,
                "seq": s_idx,
                "atp": note_type,
                "vno": req.vendor_code.strip()[:5],
                "dep": req.department_code.strip()[:2],
                "rdc": ref_doc_code,
                "rdn": v_no_clean,
                "rsq": ref_seq_no,
                "rdt": ref_date_num,
                "idt": proc_date_num,
                "amt": float(s.adjust_amount),
                "acy": float(s.adjust_amount),
                "vtp": str(ref_year)[:2],
                "nte": ((req.tax_inv_no or "").strip() or v_no_clean)[:8],
                "ddt": tax_inv_date_num if tax_inv_date_num else proc_date_num,
            })

            # Update vendor summary in BIKYM3 (AS/400 UPDYM3)
            if note_type == "C":
                db.execute(text("""
                    UPDATE iszdta."BIKYM3"
                    SET "MCNYM3" = COALESCE("MCNYM3", 0.0) + :amt
                    WHERE TRIM("VNOYM3") = :vno AND TRIM("DEPYM3") = :dep
                """), {
                    "amt": float(s.adjust_amount),
                    "vno": req.vendor_code.strip()[:5],
                    "dep": req.department_code.strip()[:2],
                })
            else:
                db.execute(text("""
                    UPDATE iszdta."BIKYM3"
                    SET "MDNYM3" = COALESCE("MDNYM3", 0.0) + :amt
                    WHERE TRIM("VNOYM3") = :vno AND TRIM("DEPYM3") = :dep
                """), {
                    "amt": float(s.adjust_amount),
                    "vno": req.vendor_code.strip()[:5],
                    "dep": req.department_code.strip()[:2],
                })
    else:
        # Fallback single row in BIKRT1 if no settlements selected
        sql_ins_rt1_single = text("""
            INSERT INTO iszdta."BIKRT1" (
                "STSRT1", "YARRT1", "CMPRT1", "BRNRT1", "DCDRT1",
                "DNORT1", "SEQRT1", "IDTRT1", "VNORT1", "DEPRT1",
                "ATPRT1", "AMTRT1", "CATRT1", "RDCRT1", "RDNRT1",
                "RDTRT1", "RRCRT1", "DDTRT1", "NARRT1", "VPCRT1"
            ) VALUES (
                'A', :fiscal_year, :cmp, :brn, :dcd,
                :dno, 1, :idt, :vno, :dep,
                :atp, :amt, :cat, '', '',
                0, :rrc, :ddt, :nar, :vpc
            )
        """)
        db.execute(sql_ins_rt1_single, {
            "fiscal_year": fiscal_year,
            "cmp": req.company_code.strip()[:2],
            "brn": req.branch_code.strip()[:2],
            "dcd": doc_code[:3],
            "dno": doc_no,
            "idt": proc_date_num,
            "vno": req.vendor_code.strip()[:5],
            "dep": req.department_code.strip()[:2],
            "atp": note_type,
            "amt": req.total_amount if req.total_amount > 0 else req.tax_inv_amount,
            "cat": req.total_amount if req.total_amount > 0 else req.tax_inv_amount,
            "rrc": (req.tax_inv_no or "").strip()[:15],
            "ddt": tax_inv_date_num,
            "nar": (req.narrative or "").strip()[:60],
            "vpc": vat_pct,
        })

    # 4. Save G/L Entries to iszdta."GSKGT1" and "GSKGMM" (AS/400 APM150 ALLGT1: FSTCG1..4, UPDGT1..4)
    is_car_gl = (
        (getattr(req, "product_type", None) and req.product_type.upper() == "CAR")
        or req.department_code.strip() == "01"
        or any(bool(item.chassis_no and item.chassis_no.strip()) for item in req.items)
    )
    gl_dcd = "405" if is_car_gl else "404"
    s_proc = str(proc_date_num).zfill(6)
    month_val = int(s_proc[2:4]) if len(s_proc) >= 4 and 1 <= int(s_proc[2:4]) <= 12 else 11
    today_num = int(datetime.now().strftime("%y%m%d"))
    time_num = int(datetime.now().strftime("%H%M%S"))

    before_vat_gl = round(float(req.tax_inv_amount or 0.0), 2)
    vat_val_gl = round(float(req.vat_amount or 0.0), 2)
    net_val_gl = round(float(req.total_amount or (before_vat_gl + vat_val_gl)), 2)
    if before_vat_gl <= 0 and net_val_gl > 0:
        if vat_pct > 0:
            before_vat_gl = round(net_val_gl / (1.0 + vat_pct / 100.0), 2)
            vat_val_gl = round(net_val_gl - before_vat_gl, 2)
        else:
            before_vat_gl = net_val_gl
            vat_val_gl = 0.0

    ref_inv_str = (
        (req.tax_inv_no or "").strip()
        or (active_settlements[0].voucher_no.strip() if active_settlements else "")
        or str(doc_no)
    )[:15]
    first_item_gl = req.items[0] if req.items else None
    chassis_or_item_gl = (
        (first_item_gl.chassis_no if first_item_gl and first_item_gl.chassis_no else (first_item_gl.product_code if first_item_gl else ""))
        or ""
    ).strip()[:10]
    vendor_name_row = db.execute(
        text('SELECT TRIM("TNMVM1") AS vname FROM iszdta."BIKVM1" WHERE TRIM("VNOVM1") = :vno LIMIT 1'),
        {"vno": req.vendor_code.strip()[:5]}
    ).mappings().first()
    vendor_short_gl = ((vendor_name_row["vname"] if vendor_name_row and vendor_name_row["vname"] else req.vendor_code) or "")[:20]
    default_nar_gl = f"INV.{ref_inv_str:<15},{chassis_or_item_gl:<10},{vendor_short_gl}"[:60]
    pfx_gl = f"{req.branch_code.strip()[:2]}{req.department_code.strip()[:2]}"[:6]

    entries_to_save = []
    if req.gl_entries and len(req.gl_entries) > 0:
        for idx, entry in enumerate(req.gl_entries, start=1):
            acc_raw = (entry.get("account_code") or "0-0-00-00").replace(" ", "").split("-")
            agp = acc_raw[0][:1] if len(acc_raw) > 0 else "0"
            asg = acc_raw[1][:1] if len(acc_raw) > 1 else "0"
            atp = acc_raw[2][:2] if len(acc_raw) > 2 else "00"
            arn = acc_raw[3][:3] if len(acc_raw) > 3 else "00"
            deb = float(entry.get("debit") or 0.0)
            crd = float(entry.get("credit") or 0.0)
            dcr = "D" if deb > 0 else "C"
            amt = deb if deb > 0 else crd
            acc_str = entry.get("account_code") or ""
            desc_str = entry.get("description") or ""
            is_vat = "Y" if ("5-4-10-00" in acc_str or "0-9-30-00" in acc_str or "ภาษี" in desc_str) else "N"
            pfx = (entry.get("prefix_code") or pfx_gl).replace("-", "").strip()[:6]
            nar = (entry.get("description") or default_nar_gl)[:60]
            entries_to_save.append({
                "seq": idx,
                "agp": agp,
                "asg": asg,
                "atp": atp,
                "arn": arn,
                "dcr": dcr,
                "amt": amt,
                "vat": is_vat,
                "pfx": pfx,
                "nar": nar,
            })
    else:
        # Credit Note ('C') reverses Dr/Cr; Debit Note ('D') uses standard receipt Dr/Cr
        dr_stock = "C" if note_type == "C" else "D"
        cr_stock = "D" if note_type == "C" else "C"
        if gl_dcd == "405":
            entries_to_save = [
                {"seq": 1, "agp": "0", "asg": "7", "atp": "21", "arn": "01", "dcr": dr_stock, "amt": before_vat_gl, "vat": "N", "pfx": pfx_gl, "nar": default_nar_gl},
                {"seq": 2, "agp": "9", "asg": "1", "atp": "21", "arn": "01", "dcr": cr_stock, "amt": before_vat_gl, "vat": "N", "pfx": pfx_gl, "nar": default_nar_gl},
                {"seq": 3, "agp": "9", "asg": "1", "atp": "11", "arn": "01", "dcr": dr_stock, "amt": before_vat_gl, "vat": "N", "pfx": pfx_gl, "nar": default_nar_gl},
            ]
            if vat_val_gl > 0:
                entries_to_save.append({"seq": 4, "agp": "5", "asg": "4", "atp": "10", "arn": "00", "dcr": dr_stock, "amt": vat_val_gl, "vat": "Y", "pfx": pfx_gl, "nar": default_nar_gl})
                entries_to_save.append({"seq": 5, "agp": "5", "asg": "3", "atp": "01", "arn": "00", "dcr": cr_stock, "amt": net_val_gl, "vat": "N", "pfx": pfx_gl, "nar": default_nar_gl})
            else:
                entries_to_save.append({"seq": 4, "agp": "5", "asg": "3", "atp": "01", "arn": "00", "dcr": cr_stock, "amt": net_val_gl, "vat": "N", "pfx": pfx_gl, "nar": default_nar_gl})
        else:
            entries_to_save = [
                {"seq": 1, "agp": "1", "asg": "1", "atp": "20", "arn": "00", "dcr": dr_stock, "amt": before_vat_gl, "vat": "N", "pfx": pfx_gl, "nar": default_nar_gl},
            ]
            if vat_val_gl > 0:
                entries_to_save.append({"seq": 2, "agp": "0", "asg": "9", "atp": "30", "arn": "00", "dcr": dr_stock, "amt": vat_val_gl, "vat": "Y", "pfx": pfx_gl, "nar": default_nar_gl})
                entries_to_save.append({"seq": 3, "agp": "5", "asg": "3", "atp": "55", "arn": "00", "dcr": cr_stock, "amt": net_val_gl, "vat": "N", "pfx": pfx_gl, "nar": default_nar_gl})
            else:
                entries_to_save.append({"seq": 2, "agp": "5", "asg": "3", "atp": "55", "arn": "00", "dcr": cr_stock, "amt": net_val_gl, "vat": "N", "pfx": pfx_gl, "nar": default_nar_gl})

    sql_ins_gt1 = text("""
        INSERT INTO iszdta."GSKGT1" (
            "STSGT1", "YARGT1", "CMPGT1", "BRNGT1", "PRDGT1",
            "DCDGT1", "DNOGT1", "SEQGT1", "BATGT1", "DDTGT1",
            "NARGT1", "RVCGT1", "RCDGT1", "RNOGT1", "RSQGT1",
            "RDTGT1", "PFXGT1", "AGPGT1", "ASGGT1", "ATPGT1",
            "ARNGT1", "DCRGT1", "AMTGT1", "CHQGT1", "BNOGT1",
            "VATGT1", "LNKGT1", "USRGT1", "UDTGT1", "TIMGT1"
        ) VALUES (
            'A', :yar, :cmp, :brn, :prd,
            :dcd, :dno, :seq, :bat, :ddt,
            :nar, :rvc, :rcd, :rno, :rsq,
            :rdt, :pfx, :agp, :asg, :atp,
            :arn, :dcr, :amt, ' ', 0,
            :vat, ' ', 'ADMIN', :udt, :tim
        )
    """)

    for entry in entries_to_save:
        db.execute(sql_ins_gt1, {
            "yar": fiscal_year,
            "cmp": req.company_code.strip()[:2],
            "brn": req.branch_code.strip()[:2],
            "prd": month_val,
            "dcd": gl_dcd,
            "dno": doc_no,
            "seq": entry["seq"],
            "bat": net_val_gl,
            "ddt": proc_date_num,
            "nar": entry["nar"],
            "rvc": req.vendor_code.strip()[:7],
            "rcd": doc_code[:3],
            "rno": ref_inv_str,
            "rsq": 1,
            "rdt": tax_inv_date_num if tax_inv_date_num else proc_date_num,
            "pfx": entry["pfx"],
            "agp": entry["agp"],
            "asg": entry["asg"],
            "atp": entry["atp"],
            "arn": entry["arn"],
            "dcr": entry["dcr"],
            "amt": round(entry["amt"], 2),
            "vat": entry["vat"],
            "udt": today_num,
            "tim": time_num,
        })

    _insert_gmm_mirror_entries(
        db=db,
        cmp_val=req.company_code.strip()[:2],
        brn_val=req.branch_code.strip()[:2],
        year_val=fiscal_year,
        month_val=month_val,
        gl_dcd=gl_dcd,
        rv_num=doc_no,
        net_val=net_val_gl,
        rec_date_num=proc_date_num,
        vno_val=req.vendor_code.strip()[:7],
        rcd_val=doc_code[:3],
        rno_val=ref_inv_str,
        today_num=today_num,
        time_num=time_num,
        entries_to_save=entries_to_save,
    )

    # 5. Save Purchase VAT record into iszdta."BIKPV1" (AS/400 APM150 UPDPV1 lines 4000-4134)
    vm1_pv = db.execute(text("""
        SELECT TRIM(COALESCE("TNMVM1", '')) AS tnm,
               TRIM(COALESCE("REGVM1", '')) AS reg,
               TRIM(COALESCE("AREVM1", '')) AS are,
               TRIM(COALESCE("VTPVM1", '')) AS vtp,
               TRIM(COALESCE("OTPVM1", '')) AS otp,
               TRIM(COALESCE("CPSVM1", '')) AS cps
        FROM iszdta."BIKVM1"
        WHERE TRIM("VNOVM1") = :vno
        LIMIT 1
    """), {"vno": req.vendor_code.strip()[:5]}).mappings().first()

    tnm_pv1 = (vm1_pv["tnm"] if vm1_pv and vm1_pv["tnm"] else vendor_short_gl)[:40]
    reg_pv1 = (vm1_pv["reg"] if vm1_pv and vm1_pv["reg"] else " ")[:1]
    are_pv1 = (vm1_pv["are"] if vm1_pv and vm1_pv["are"] else " ")[:1]
    vtp_pv1 = (vm1_pv["vtp"] if vm1_pv and vm1_pv["vtp"] else "1")[:2]
    ort_pv1 = (vm1_pv["otp"] if vm1_pv and vm1_pv["otp"] else "P")[:1]
    cps_pv1 = (vm1_pv["cps"] if vm1_pv and vm1_pv["cps"] else " ")[:4]

    first_chassis_pv1 = ((first_item_gl.chassis_no or "") if first_item_gl else "").strip()[:20]
    first_prd_pv1 = ((first_item_gl.product_code or "") if first_item_gl else "").strip()[:20]
    first_col_pv1 = (req.items[0].color_code or "").strip()[:4] if req.items else ""
    pv1_sign = -1.0 if note_type == "C" else 1.0
    pv1_bvat = round(abs(before_vat_gl) * pv1_sign, 2)
    pv1_vam = round(abs(vat_val_gl) * pv1_sign, 2)
    pv1_rse = 3 if note_type == "C" else 2
    pv1_vat_flag = "Y" if abs(vat_val_gl) > 0 else "N"
    pv1_abb = "CN" if note_type == "C" else "DN"
    pv1_agp = "5" if is_car_gl else "0"
    pv1_asg = "4" if is_car_gl else "9"
    pv1_atp = "10" if is_car_gl else "30"
    pv1_arn = "00"

    db.execute(text("""
        DELETE FROM iszdta."BIKPV1"
        WHERE "RDNPV1" = :dno AND TRIM("CMPPV1") = :cmp AND TRIM("RCDPV1") = :rcd
    """), {
        "dno": doc_no,
        "cmp": req.company_code.strip()[:2],
        "rcd": doc_code[:3],
    })

    db.execute(text("""
        INSERT INTO iszdta."BIKPV1" (
            "STSPV1", "YARPV1", "CMPPV1", "BRNPV1", "DEPPV1",
            "RCDPV1", "RNOPV1", "RSQPV1", "RDVPV1", "SERPV1",
            "VNOPV1", "REGPV1", "AREPV1", "SUBPV1", "AMPPV1",
            "VTPPV1", "AGPPV1", "ASGPV1", "ATPPV1", "ARNPV1",
            "TNMPV1", "ORTPV1", "CPSPV1", "SDTPV1", "CRTPV1",
            "TTPPV1", "RDCPV1", "RDNPV1", "RSEPV1", "RDTPV1",
            "DDTPV1", "SHPPV1", "SBNPV1", "PRDPV1", "COLPV1",
            "CYTPV1", "CYRPV1", "AC1PV1", "AC2PV1", "AT1PV1",
            "AT2PV1", "VATPV1", "VTEPV1", "VPCPV1", "VAMPV1",
            "VDNPV1", "VUPPV1", "VTMPV1", "PRTPV1", "ABBPV1",
            "VPRPV1"
        ) VALUES (
            'A', :yar, :cmp, :brn, :dep,
            :rcd, :rno, 1, :rdv, :ser,
            :vno, :reg, :are, ' ', ' ',
            :vtp, :agp, :asg, :atp, :arn,
            :tnm, :ort, :cps, :rdv, 30,
            'C', :rdc, :dno, :rse, :rdt,
            :ddt, ' ', :brn, :prd, :col,
            'BHT', 1.0, :bvat, 0.0, :bvat,
            0.0, :vat_flag, '1', :vpc, :vam,
            0, 'N', 0, 'N', :abb,
            0
        )
    """), {
        "yar": fiscal_year,
        "cmp": req.company_code.strip()[:2],
        "brn": req.branch_code.strip()[:2],
        "dep": req.department_code.strip()[:2],
        "rcd": doc_code[:3],
        "rno": ref_inv_str[:15],
        "rdv": tax_inv_date_num if tax_inv_date_num else proc_date_num,
        "ser": first_chassis_pv1,
        "vno": req.vendor_code.strip()[:5],
        "reg": reg_pv1,
        "are": are_pv1,
        "vtp": vtp_pv1,
        "agp": pv1_agp,
        "asg": pv1_asg,
        "atp": pv1_atp,
        "arn": pv1_arn,
        "tnm": tnm_pv1,
        "ort": ort_pv1,
        "cps": cps_pv1,
        "rdc": gl_dcd,
        "dno": doc_no,
        "rse": pv1_rse,
        "rdt": proc_date_num,
        "ddt": tax_inv_date_num if tax_inv_date_num else proc_date_num,
        "prd": first_prd_pv1,
        "col": first_col_pv1,
        "bvat": pv1_bvat,
        "vat_flag": pv1_vat_flag,
        "vpc": vat_pct,
        "vam": pv1_vam,
        "abb": pv1_abb,
    })

    db.commit()

    label = "ใบลดหนี้" if note_type == "C" else "ใบเพิ่มหนี้"
    return {
        "success": True,
        "doc_no": doc_no,
        "doc_code": doc_code,
        "note_type": note_type,
        "message": f"บันทึก{label} (#{doc_no}) รหัสเอกสาร {doc_code} เรียบร้อยแล้ว",
    }



# ─── 8. APM140: Non-PO Goods Receipt (BIKPT1 + BIKVM1 + BIKPM1) ───────────────

def format_as400_date_2digit(num_date: Optional[int]) -> str:
    """Format YYMMDD to DD/MM/YY (AS/400 2-digit year standard)"""
    if not num_date or num_date == 0:
        return ""
    s = str(int(num_date)).zfill(6)
    if len(s) == 6:
        yy, mm, dd = s[0:2], s[2:4], s[4:6]
        return f"{dd}/{mm}/{yy}"
    elif len(s) == 8:
        yy, mm, dd = s[2:4], s[4:6], s[6:8]
        return f"{dd}/{mm}/{yy}"
    return str(num_date)


def parse_date_to_yymmdd(date_str: str) -> Optional[int]:
    """Parse DD/MM/YY, DD/MM/YYYY, or YYMMDD into integer YYMMDD"""
    if not date_str:
        return None
    cleaned = date_str.strip()
    if "/" in cleaned:
        parts = cleaned.split("/")
        if len(parts) == 3:
            dd = parts[0].zfill(2)
            mm = parts[1].zfill(2)
            yy = parts[2][-2:]
            return int(f"{yy}{mm}{dd}")
    elif len(cleaned) == 6 and cleaned.isdigit():
        return int(cleaned)
    elif len(cleaned) == 8 and cleaned.isdigit():
        # YYYYMMDD
        return int(cleaned[2:])
    return None


class APM140ReceiptItem(BaseModel):
    item_code: str
    item_name: Optional[str] = ""
    chassis_no: Optional[str] = ""
    engine_no: Optional[str] = ""
    color_code: Optional[str] = ""
    received_qty: float = 1.0
    received_qty2: float = 0.0
    unit_cost: float = 0.0
    unit_cost2: float = 0.0
    received_amount: Optional[float] = None
    warehouse_code: Optional[str] = "W00"
    notes: Optional[str] = ""
    status: Optional[str] = "A"


class APM140ReceiptCreate(BaseModel):
    company_code: str = "99"
    branch_code: str = "00"
    doc_code: str = "614"  # 614=General/Parts (ACCFA=N), 611=Asset/Car (ACCFA=Y)
    receipt_date: str  # DD/MM/YY or YYMMDD
    vendor_code: str
    contact_person: Optional[str] = ""
    due_date: Optional[str] = ""
    department_code: str = "01"
    warehouse_code: Optional[str] = "W00"
    tax_invoice_no: Optional[str] = ""
    tax_invoice_date: Optional[str] = ""
    order_type: Optional[str] = "P"
    payment_type: Optional[str] = "C"
    credit_term: Optional[int] = 30
    vat_flag: Optional[str] = "Y"
    vat_type: Optional[str] = "1"  # 1=VAT, 2=Undue VAT, 3=Ban
    vat_included: Optional[str] = "E"  # E=Exclude, I=Include, N=No VAT
    vat_rate: Optional[float] = 7.0
    vat_amount_override: Optional[float] = None
    currency_type: Optional[str] = "BHT"
    exchange_rate: Optional[float] = 1.0000
    notes: Optional[str] = ""
    gl_entries: Optional[List[Dict[str, Any]]] = None
    items: List[APM140ReceiptItem] = []


@router.get("/apm140/next-receipt-number")
def get_apm140_next_receipt_number(
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    doc_code: str = Query("614"),
    receipt_date: str = Query(""),
    db: Session = Depends(get_db),
):
    """
    Preview next Non-PO Goods Receipt number from iszdta."BIKNB1" (AS/400 APM140 GENVOU).
    Strictly uses monthly columns N01NB1..N12NB1 for doc_code 614 or 611.
    """
    date_str = receipt_date.strip() if receipt_date else datetime.now().strftime("%d/%m/%y")
    dcd = doc_code.strip() if doc_code and doc_code.strip() in ("611", "614") else "614"
    next_no, month_val, year_val, col_name = _get_next_nb1_number(
        db,
        company_code.strip() or "99",
        branch_code.strip() or "00",
        dcd,
        date_str,
    )
    return {
        "success": True,
        "next_receipt_no": next_no,
        "next_receipt_no_formatted": str(next_no).zfill(6),
        "doc_code": dcd,
        "column": col_name,
        "month": month_val,
        "year": year_val,
    }


@router.get("/apm140/receipts")
def list_apm140_receipts(
    search: Optional[str] = Query(None, description="Search receipt no, vendor, item, tax inv, chassis"),
    doc_code: Optional[str] = Query(None, description="Filter doc code: 611, 614, or ALL"),
    company_code: Optional[str] = Query("99"),
    branch_code: Optional[str] = Query(None),
    department: Optional[str] = Query(None),
    status: Optional[str] = Query(None, description="A or I"),
    rv_status: Optional[str] = Query("ALL", description="ALL, EDITABLE, or LOCKED (BIKYM1 CHKVAL check)"),
    action_mode: Optional[str] = Query("EDIT", description="EDIT, REPRINT, or CANCEL"),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    limit: int = Query(100, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Goods Receipts without PO (AS/400 APM140 - BIKPT1 + BIKYM1 + BIKVM1 + BIKPM1 + BIKCDE).
    Quadruple-Check Verified:
    1. Strictly filters PUPPT1 != 'Y' AND COALESCE(RDNPT1, 0) = 0 (excludes APM130 PO-based receipts).
    2. Reads line amount from COALESCE(NULLIF(AT1PT1, 0), NULLIF(AC1PT1, 0), QR1PT1 * UC1PT1, 0).
    3. Joins BIKYM1 (DCDYM1='602', DNOYM1=RNOPT1) to evaluate AS/400 EDIT13/CHKVAL formula:
       is_editable / is_cancellable = (STSPT1 == 'A') AND (AMTYM1 == BALYM1 AND AMTYM1 == AVBYM1).
    """
    conditions = [
        "COALESCE(TRIM(pt1.\"PUPPT1\"), 'N') != 'Y'",
        "COALESCE(pt1.\"RDNPT1\", 0) = 0",
        "TRIM(pt1.\"DCDPT1\") IN ('611', '614')",
    ]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if company_code and company_code != "ALL":
        conditions.append('TRIM(pt1."CMPPT1") = :company_code')
        params["company_code"] = company_code.strip()

    if branch_code and branch_code != "ALL":
        conditions.append('TRIM(pt1."BRNPT1") = :branch_code')
        params["branch_code"] = branch_code.strip()

    if doc_code and doc_code != "ALL":
        conditions.append('TRIM(pt1."DCDPT1") = :doc_code')
        params["doc_code"] = doc_code.strip()

    if department and department != "ALL":
        conditions.append('TRIM(pt1."DEPPT1") = :department')
        params["department"] = department.strip()

    if status and status != "ALL":
        if status == "A":
            conditions.append("COALESCE(TRIM(pt1.\"STSPT1\"), '') != 'I'")
        elif status == "I":
            conditions.append("TRIM(pt1.\"STSPT1\") = 'I'")

    # Date Filtering (DODPT1 is YYMMDD)
    if date_from:
        d_from = parse_date_to_yymmdd(date_from)
        if d_from:
            conditions.append('pt1."DODPT1" >= :date_from')
            params["date_from"] = d_from

    if date_to:
        d_to = parse_date_to_yymmdd(date_to)
        if d_to:
            conditions.append('pt1."DODPT1" <= :date_to')
            params["date_to"] = d_to

    if search:
        s_clean = search.strip()
        conditions.append("""(
            CAST(pt1."DNOPT1" AS TEXT) ILIKE :search
            OR LPAD(CAST(pt1."DNOPT1" AS TEXT), 6, '0') ILIKE :search
            OR TRIM(pt1."VNOPT1") ILIKE :search
            OR TRIM(v."TNMVM1") ILIKE :search
            OR TRIM(pt1."PRDPT1") ILIKE :search
            OR TRIM(p."TN1PM1") ILIKE :search
            OR TRIM(pt1."RNOPT1") ILIKE :search
            OR TRIM(pt1."SERPT1") ILIKE :search
            OR TRIM(pt1."NTEPT1") ILIKE :search
        )""")
        params["search"] = f"%{s_clean}%"

    where_clause = " AND ".join(conditions)

    # Outer filter for R.V. Status (BIKYM1 CHKVAL) & Action Mode
    outer_conditions = ["1=1"]
    rv_mode = (rv_status or "ALL").strip().upper()
    act_mode = (action_mode or "EDIT").strip().upper()

    if act_mode == "CANCEL":
        outer_conditions.append("f.is_cancellable = TRUE")

    if rv_mode == "EDITABLE":
        outer_conditions.append("f.is_editable = TRUE")
    elif rv_mode == "LOCKED":
        outer_conditions.append("(f.status = 'A' AND f.is_editable = FALSE)")

    outer_where = " AND ".join(outer_conditions)

    cte_sql = f"""
        WITH doc_summary AS (
            SELECT 
                CASE WHEN BOOL_OR(TRIM(pt1."STSPT1") = 'I') THEN 'I' ELSE 'A' END AS status,
                MAX(pt1."YARPT1") AS fiscal_year,
                TRIM(pt1."CMPPT1") AS company_code,
                TRIM(pt1."BRNPT1") AS branch_code,
                TRIM(pt1."DCDPT1") AS doc_code,
                pt1."DNOPT1" AS receipt_no,
                1 AS seq_no,
                COUNT(*) AS item_count,
                MAX(pt1."DODPT1") AS receipt_date,
                MAX(TRIM(pt1."DEPPT1")) AS department_code,
                COALESCE(MAX(TRIM(dp."TNMCDE")), MAX(TRIM(pt1."DEPPT1")), 'ทั่วไป') AS dept_name,
                MAX(TRIM(COALESCE(pt1."RNOPT1", ''))) AS tax_invoice_no,
                MAX(COALESCE(NULLIF(pt1."RDVPT1", 0), pt1."RDTPT1", 0)) AS tax_invoice_date,
                MAX(TRIM(pt1."VNOPT1")) AS vendor_code,
                COALESCE(MAX(TRIM(v."TNMVM1")), 'ผู้จำหน่าย ' || MAX(TRIM(pt1."VNOPT1"))) AS vendor_name,
                MAX(TRIM(pt1."PRDPT1")) AS item_code,
                COALESCE(NULLIF(MAX(TRIM(p."TN1PM1")), ''), NULLIF(MAX(TRIM(ac."TNMAC1")), ''), MAX(TRIM(pt1."PRDPT1"))) AS item_name,
                MAX(TRIM(pt1."SERPT1")) AS chassis_no,
                MAX(TRIM(pt1."COLPT1")) AS color_code,
                MAX(COALESCE(NULLIF(TRIM(pt1."TWHPT1"), ''), NULLIF(TRIM(pt1."FWHPT1"), ''), 'W00')) AS warehouse_code,
                SUM(COALESCE(pt1."QR1PT1", 0)) AS received_qty,
                SUM(COALESCE(pt1."QR2PT1", 0)) AS received_qty2,
                SUM(COALESCE(pt1."UC1PT1", 0.0)) AS unit_cost,
                SUM(COALESCE(pt1."UC2PT1", 0.0)) AS unit_cost2,
                SUM(COALESCE(NULLIF(pt1."AT1PT1", 0), NULLIF(pt1."AC1PT1", 0), COALESCE(pt1."QR1PT1", 0) * COALESCE(pt1."UC1PT1", 0.0), 0.0)) AS base_amount,
                MAX(COALESCE(pt1."RATPT1", 0.0)) AS header_rat_amount,
                MAX(TRIM(pt1."TTPPT1")) AS payment_type,
                MAX(COALESCE(pt1."CRTPT1", 0)) AS credit_term,
                MAX(TRIM(pt1."VATPT1")) AS vat_flag,
                MAX(COALESCE(NULLIF(TRIM(pt1."VTEPT1"), ''), NULLIF(TRIM(pt1."VTPPT1"), ''), '1')) AS vat_type,
                MAX(COALESCE(pt1."VPCPT1", 7.0)) AS vat_rate,
                MAX(COALESCE(pt1."VAMPT1", 0.0)) AS max_vam,
                MAX(TRIM(pt1."NTEPT1")) AS notes,
                MAX(TRIM(pt1."USRPT1")) AS created_by,
                BOOL_OR(
                    COALESCE(TRIM(p."STKPM1"), 'N') = 'Y'
                    AND im."ITNIM1" IS NOT NULL
                    AND (
                        COALESCE(TRIM(im."STSIM1"), 'A') != 'A'
                        OR (COALESCE(pt1."QR1PT1", 0) * GREATEST(1, COALESCE(p."CVTPM1", 1)) + COALESCE(pt1."QR2PT1", 0)) > (COALESCE(im."QT1IM1", 0) * GREATEST(1, COALESCE(p."CVTPM1", 1)) + COALESCE(im."QT2IM1", 0))
                    )
                ) AS has_stock_shortage,
                BOOL_OR(
                    COALESCE(TRIM(pv."VUPPV1"), 'N') = 'Y'
                    OR COALESCE(pv."VPRPV1", 0) != 0
                    OR COALESCE(pv."VDNPV1", 0) != 0
                ) AS has_tax_filed
            FROM iszdta."BIKPT1" pt1
            LEFT JOIN iszdta."BIKVM1" v ON TRIM(pt1."VNOPT1") = TRIM(v."VNOVM1")
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(pt1."PRDPT1") = TRIM(p."ITNPM1")
            LEFT JOIN LATERAL (
                SELECT ac1."TNMAC1"
                FROM iszdta."GSKAC1" ac1
                WHERE LENGTH(TRIM(pt1."PRDPT1")) >= 9
                  AND SUBSTRING(TRIM(pt1."PRDPT1") FROM 3 FOR 1) = '-'
                  AND TRIM(ac1."AGPAC1") || TRIM(ac1."ASGAC1") || TRIM(ac1."ATPAC1") || TRIM(ac1."ARNAC1") = SUBSTRING(TRIM(pt1."PRDPT1") FROM 4 FOR 6)
                LIMIT 1
            ) ac ON TRUE
            LEFT JOIN iszdta."BIKCDE" dp ON TRIM(dp."CIDCDE") = 'DP' AND TRIM(dp."CNOCDE") = TRIM(pt1."DEPPT1")
            LEFT JOIN iszdta."BIKIM1" im
                ON TRIM(im."CMPIM1") = TRIM(pt1."CMPPT1")
                AND TRIM(im."ITNIM1") = TRIM(pt1."PRDPT1")
                AND TRIM(COALESCE(im."COLIM1", '')) = TRIM(COALESCE(pt1."COLPT1", ''))
                AND TRIM(COALESCE(im."SERIM1", '')) = TRIM(COALESCE(pt1."SERPT1", ''))
                AND TRIM(COALESCE(im."WHSIM1", '')) = TRIM(COALESCE(NULLIF(TRIM(pt1."TWHPT1"), ''), NULLIF(TRIM(pt1."FWHPT1"), ''), 'W00'))
            LEFT JOIN LATERAL (
                SELECT pv1."VUPPV1", pv1."VPRPV1", pv1."VDNPV1"
                FROM iszdta."BIKPV1" pv1
                WHERE TRIM(pv1."CMPPV1") = TRIM(pt1."CMPPT1")
                  AND TRIM(pv1."VNOPV1") = TRIM(pt1."VNOPT1")
                  AND (
                      (TRIM(COALESCE(pt1."RNOPT1", '')) != '' AND TRIM(pv1."RNOPV1") = TRIM(pt1."RNOPT1"))
                      OR pv1."RDNPV1" = pt1."DNOPT1"
                  )
                ORDER BY CASE WHEN COALESCE(TRIM(pv1."STSPV1"), 'A') != 'I' THEN 0 ELSE 1 END, pv1."RDTPV1" DESC
                LIMIT 1
            ) pv ON TRUE
            WHERE {where_clause}
            GROUP BY TRIM(pt1."CMPPT1"), TRIM(pt1."BRNPT1"), TRIM(pt1."DCDPT1"), pt1."DNOPT1"
        ),
        doc_with_ym AS (
            SELECT
                d.*,
                ym_lat.ym_amt,
                ym_lat.ym_bal,
                ym_lat.ym_avb,
                CASE
                    WHEN d.status != 'A' THEN FALSE
                    WHEN ym_lat.ym_amt IS NOT NULL AND (
                        ABS(ym_lat.ym_amt - ym_lat.ym_bal) > 0.01
                        OR ABS(ym_lat.ym_amt - ym_lat.ym_avb) > 0.01
                    ) THEN FALSE
                    WHEN COALESCE(d.has_stock_shortage, FALSE) = TRUE THEN FALSE
                    WHEN COALESCE(d.has_tax_filed, FALSE) = TRUE THEN FALSE
                    ELSE TRUE
                END AS is_editable,
                CASE
                    WHEN d.status != 'A' THEN FALSE
                    WHEN ym_lat.ym_amt IS NOT NULL AND (
                        ABS(ym_lat.ym_amt - ym_lat.ym_bal) > 0.01
                        OR ABS(ym_lat.ym_amt - ym_lat.ym_avb) > 0.01
                    ) THEN FALSE
                    WHEN COALESCE(d.has_stock_shortage, FALSE) = TRUE THEN FALSE
                    WHEN COALESCE(d.has_tax_filed, FALSE) = TRUE THEN FALSE
                    ELSE TRUE
                END AS is_cancellable,
                CASE
                    WHEN d.status != 'A' THEN 'CANCELLED'
                    WHEN ym_lat.ym_amt IS NOT NULL AND (
                        ABS(ym_lat.ym_amt - ym_lat.ym_bal) > 0.01
                        OR ABS(ym_lat.ym_amt - ym_lat.ym_avb) > 0.01
                    ) THEN 'SETTLED'
                    WHEN COALESCE(d.has_stock_shortage, FALSE) = TRUE THEN 'STOCK_LOCKED'
                    WHEN COALESCE(d.has_tax_filed, FALSE) = TRUE THEN 'TAX_LOCKED'
                    ELSE 'OPEN'
                END AS ap_status
            FROM doc_summary d
            LEFT JOIN LATERAL (
                SELECT
                    COALESCE(ym."AMTYM1", 0.0) AS ym_amt,
                    COALESCE(ym."BALYM1", 0.0) AS ym_bal,
                    COALESCE(ym."AVBYM1", 0.0) AS ym_avb
                FROM iszdta."BIKYM1" ym
                WHERE TRIM(ym."CMPYM1") = d.company_code
                  AND TRIM(ym."VNOYM1") = d.vendor_code
                  AND (
                      (d.tax_invoice_no != '' AND TRIM(ym."DNOYM1") = d.tax_invoice_no)
                      OR TRIM(COALESCE(CAST(ym."INVYM1" AS TEXT), '')) = CAST(d.receipt_no AS TEXT)
                      OR TRIM(COALESCE(CAST(ym."INVYM1" AS TEXT), '')) = LPAD(CAST(d.receipt_no AS TEXT), 6, '0')
                  )
                ORDER BY CASE WHEN COALESCE(TRIM(ym."STSYM1"), 'A') != 'I' THEN 0 ELSE 1 END, ym."IDTYM1" DESC
                LIMIT 1
            ) ym_lat ON TRUE
        )
    """

    sql_totals = text(f"""
        {cte_sql}
        SELECT
            COUNT(*) AS total_count,
            COALESCE(SUM(
                CASE
                    WHEN COALESCE(TRIM(f.vat_flag), 'Y') = 'N' THEN f.base_amount
                    WHEN COALESCE(TRIM(f.vat_flag), 'Y') = 'I' THEN f.base_amount
                    ELSE f.base_amount + (CASE WHEN f.max_vam > 0 THEN f.max_vam ELSE ROUND(f.base_amount * 0.07, 2) END)
                END
            ), 0.0) AS total_amount_sum
        FROM doc_with_ym f
        WHERE {outer_where}
    """)
    totals = db.execute(sql_totals, params).mappings().first()
    total_count = int(totals["total_count"]) if totals and totals["total_count"] is not None else 0
    total_amount_sum = float(totals["total_amount_sum"]) if totals and totals["total_amount_sum"] is not None else 0.0

    sql_main = text(f"""
        {cte_sql}
        SELECT f.*
        FROM doc_with_ym f
        WHERE {outer_where}
        ORDER BY f.receipt_date DESC, f.receipt_no DESC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql_main, params).mappings().fetchall()

    receipts = []
    for r in rows:
        base_amt = float(r["base_amount"]) if r["base_amount"] is not None else 0.0
        max_vam = float(r["max_vam"]) if r["max_vam"] is not None else 0.0
        vat_flag = (r["vat_flag"] or "Y").strip().upper()
        doc = (r["doc_code"] or "").strip()

        if doc == "611":
            doc_code_name = "รับรถยนต์/สินทรัพย์"
            po_type_name = "611 — ใบรับสินทรัพย์/รถยนต์"
        elif doc == "614":
            doc_code_name = "รับทั่วไป/อะไหล่"
            po_type_name = "614 — ใบรับสินค้าทั่วไป/อะไหล่"
        else:
            doc_code_name = f"รับสินค้า ({doc})"
            po_type_name = f"ประเภท {doc}"

        if vat_flag == "N":
            before_vat = base_amt
            vat_amt = 0.0
            after_vat = base_amt
        elif vat_flag == "I":
            vat_amt = max_vam if max_vam > 0 else round(base_amt * 7.0 / 107.0, 2)
            before_vat = round(base_amt - vat_amt, 2)
            after_vat = base_amt
        else:  # E or Y (Exclude VAT)
            vat_amt = max_vam if max_vam > 0 else round(base_amt * 0.07, 2)
            before_vat = base_amt
            after_vat = round(base_amt + vat_amt, 2)

        is_editable = bool(r["is_editable"])
        is_cancellable = bool(r["is_cancellable"])
        ap_status = str(r["ap_status"] or "OPEN")

        receipts.append({
            "status": r["status"],
            "status_text": "ปกติ" if r["status"] == "A" else "ยกเลิก",
            "fiscal_year": r["fiscal_year"],
            "company_code": r["company_code"],
            "branch_code": r["branch_code"],
            "doc_code": doc,
            "doc_code_name": doc_code_name,
            "po_type_name": po_type_name,
            "receipt_no": r["receipt_no"],
            "seq_no": r["seq_no"],
            "item_count": int(r["item_count"]),
            "receipt_date": r["receipt_date"],
            "receipt_date_formatted": format_as400_date_2digit(r["receipt_date"]),
            "department_code": r["department_code"],
            "dept_name": r["dept_name"] or r["department_code"] or "ทั่วไป",
            "tax_invoice_no": r["tax_invoice_no"] or "-",
            "tax_invoice_date": r["tax_invoice_date"],
            "tax_invoice_date_formatted": format_as400_date_2digit(r["tax_invoice_date"]),
            "vendor_code": r["vendor_code"],
            "vendor_name": r["vendor_name"],
            "item_code": r["item_code"],
            "item_name": r["item_name"],
            "chassis_no": r["chassis_no"] or "",
            "color_code": r["color_code"] or "",
            "warehouse_code": r["warehouse_code"],
            "received_qty": float(r["received_qty"]),
            "received_qty2": float(r["received_qty2"]),
            "conv_qty": effective_cvt(r["conv_qty"]),
            "unit1": (r["unit1"] or "").strip(),
            "unit2": (r["unit2"] or "").strip(),
            "unit_cost": round(float(r["unit_cost"]), 2),
            "unit_cost2": round(float(r["unit_cost2"]), 3),
            "amount_before_vat": before_vat,
            "amount_after_vat": after_vat,
            "received_amount": after_vat,
            "payment_type": r["payment_type"] or "C",
            "credit_term": int(r["credit_term"]),
            "vat_flag": vat_flag,
            "vat_type": r["vat_type"] or "1",
            "vat_rate": float(r["vat_rate"]),
            "vat_amount": vat_amt,
            "notes": r["notes"] or "",
            "created_by": r["created_by"] or "ADMIN",
            "is_editable": is_editable,
            "is_cancellable": is_cancellable,
            "ap_status": ap_status,
            "ym_amt": float(r["ym_amt"]) if r["ym_amt"] is not None else None,
            "ym_bal": float(r["ym_bal"]) if r["ym_bal"] is not None else None,
            "ym_avb": float(r["ym_avb"]) if r["ym_avb"] is not None else None,
        })

    return {
        "success": True,
        "total_count": total_count,
        "total_amount_sum": round(total_amount_sum, 2),
        "receipts": receipts,
    }


@router.get("/apm140/receipts/{receipt_no}")
def get_apm140_receipt_detail(
    receipt_no: int,
    company_code: str = Query("99"),
    branch_code: Optional[str] = Query(None),
    doc_code: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """
    Get detailed Goods Receipt without PO (AS/400 APM140 - BIKPT1 + BIKYM1 + GSKGT1)
    """
    conditions = [
        'pt1."DNOPT1" = :receipt_no',
        "COALESCE(TRIM(pt1.\"PUPPT1\"), 'N') != 'Y'",
    ]
    params: Dict[str, Any] = {"receipt_no": receipt_no}
    if company_code and company_code != "ALL":
        conditions.append('TRIM(pt1."CMPPT1") = :company_code')
        params["company_code"] = company_code.strip()
    if branch_code and branch_code != "ALL":
        conditions.append('TRIM(pt1."BRNPT1") = :branch_code')
        params["branch_code"] = branch_code.strip()
    if doc_code and doc_code != "ALL":
        conditions.append('TRIM(pt1."DCDPT1") = :doc_code')
        params["doc_code"] = doc_code.strip()
    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            CASE WHEN TRIM(pt1."STSPT1") = 'I' THEN 'I' ELSE 'A' END AS status,
            pt1."YARPT1" AS fiscal_year,
            TRIM(pt1."CMPPT1") AS company_code,
            TRIM(pt1."BRNPT1") AS branch_code,
            TRIM(pt1."DCDPT1") AS doc_code,
            pt1."DNOPT1" AS receipt_no,
            pt1."SEQPT1" AS seq_no,
            pt1."DODPT1" AS receipt_date,
            TRIM(pt1."DEPPT1") AS department_code,
            COALESCE(TRIM(dp."TNMCDE"), TRIM(pt1."DEPPT1"), 'ทั่วไป') AS dept_name,
            TRIM(COALESCE(pt1."RNOPT1", '')) AS tax_invoice_no,
            COALESCE(NULLIF(pt1."RDVPT1", 0), pt1."RDTPT1", 0) AS tax_invoice_date,
            TRIM(pt1."VNOPT1") AS vendor_code,
            COALESCE(TRIM(v."TNMVM1"), 'ผู้จำหน่าย ' || TRIM(pt1."VNOPT1")) AS vendor_name,
            TRIM(COALESCE(pt1."CPSPT1", '')) AS contact_person,
            pt1."DDTPT1" AS due_date,
            TRIM(pt1."PRDPT1") AS item_code,
            COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), NULLIF(TRIM(ac."TNMAC1"), ''), TRIM(pt1."PRDPT1")) AS item_name,
            GREATEST(1, COALESCE(p."CVTPM1", 1)) AS conv_qty,
            TRIM(COALESCE(p."UT1PM1", '')) AS unit1,
            TRIM(COALESCE(p."UT2PM1", '')) AS unit2,
            TRIM(pt1."SERPT1") AS chassis_no,
            TRIM(COALESCE(sty."SNOSTY", '')) AS engine_no,
            TRIM(pt1."COLPT1") AS color_code,
            COALESCE(NULLIF(TRIM(pt1."TWHPT1"), ''), NULLIF(TRIM(pt1."FWHPT1"), ''), 'W00') AS warehouse_code,
            COALESCE(pt1."QR1PT1", 0) AS received_qty,
            COALESCE(pt1."QR2PT1", 0) AS received_qty2,
            COALESCE(pt1."UC1PT1", 0.0) AS unit_cost,
            COALESCE(pt1."UC2PT1", 0.0) AS unit_cost2,
            COALESCE(NULLIF(pt1."AT1PT1", 0), NULLIF(pt1."AC1PT1", 0), COALESCE(pt1."QR1PT1", 0) * COALESCE(pt1."UC1PT1", 0.0), 0.0) AS received_amount,
            COALESCE(pt1."RATPT1", 0.0) AS header_rat_amount,
            TRIM(pt1."TTPPT1") AS payment_type,
            COALESCE(pt1."CRTPT1", 0) AS credit_term,
            COALESCE(TRIM(pt1."CYTPT1"), 'BHT') AS currency_type,
            COALESCE(pt1."CYRPT1", 1.0000) AS exchange_rate,
            TRIM(pt1."VATPT1") AS vat_flag,
            COALESCE(NULLIF(TRIM(pt1."VTEPT1"), ''), NULLIF(TRIM(pt1."VTPPT1"), ''), '1') AS vat_type,
            COALESCE(pt1."VPCPT1", 7.0) AS vat_rate,
            COALESCE(pt1."VAMPT1", 0.0) AS vat_amount,
            TRIM(pt1."NTEPT1") AS notes,
            TRIM(pt1."USRPT1") AS created_by
        FROM iszdta."BIKPT1" pt1
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(pt1."VNOPT1") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(pt1."PRDPT1") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKSTY" sty ON NULLIF(TRIM(pt1."SERPT1"), '') IS NOT NULL AND TRIM(sty."SERSTY") = TRIM(pt1."SERPT1")
        LEFT JOIN LATERAL (
            SELECT ac1."TNMAC1"
            FROM iszdta."GSKAC1" ac1
            WHERE LENGTH(TRIM(pt1."PRDPT1")) >= 9
              AND SUBSTRING(TRIM(pt1."PRDPT1") FROM 3 FOR 1) = '-'
              AND TRIM(ac1."AGPAC1") || TRIM(ac1."ASGAC1") || TRIM(ac1."ATPAC1") || TRIM(ac1."ARNAC1") = SUBSTRING(TRIM(pt1."PRDPT1") FROM 4 FOR 6)
            LIMIT 1
        ) ac ON TRUE
        LEFT JOIN iszdta."BIKCDE" dp ON TRIM(dp."CIDCDE") = 'DP' AND TRIM(dp."CNOCDE") = TRIM(pt1."DEPPT1")
        WHERE {where_clause}
        ORDER BY pt1."SEQPT1" ASC
    """)
    rows = db.execute(sql, params).mappings().fetchall()
    if not rows:
        raise HTTPException(status_code=404, detail=f"ไม่พบใบรับสินค้าไม่อ้างอิง PO #{str(receipt_no).zfill(6)}")

    first = rows[0]
    items = []
    total_amount = 0.0
    for r in rows:
        amt = float(r["received_amount"])
        total_amount += amt
        items.append({
            "seq_no": r["seq_no"],
            "item_code": r["item_code"],
            "item_name": r["item_name"],
            "chassis_no": r["chassis_no"] or "",
            "engine_no": r["engine_no"] or "",
            "color_code": r["color_code"] or "",
            "warehouse_code": r["warehouse_code"],
            "received_qty": float(r["received_qty"]),
            "received_qty2": float(r["received_qty2"]),
            "conv_qty": effective_cvt(r["conv_qty"]),
            "unit1": (r["unit1"] or "").strip(),
            "unit2": (r["unit2"] or "").strip(),
            "unit_cost": round(float(r["unit_cost"]), 2),
            "unit_cost2": round(float(r["unit_cost2"]), 3),
            "received_amount": amt,
            "notes": r["notes"] or "",
            "status": "A" if r["status"] == "A" else "I",
        })

    vat_flag_raw = (first["vat_flag"] or "Y").strip().upper()
    vat_type_db = (first["vat_type"] or "1").strip()
    if vat_flag_raw == "N":
        vat_included_db = "N"
    elif vat_flag_raw == "I":
        vat_included_db = "I"
    else:
        vat_included_db = "E"

    header_vat = float(first["vat_amount"] or 0.0)
    if vat_included_db == "N":
        before_vat = round(total_amount, 2)
        vat_val = 0.0
        net_val = round(total_amount, 2)
    elif vat_included_db == "I":
        vat_val = header_vat if header_vat > 0 else round(total_amount * 7.0 / 107.0, 2)
        before_vat = round(total_amount - vat_val, 2)
        net_val = round(total_amount, 2)
    else:
        before_vat = round(total_amount, 2)
        vat_val = header_vat if header_vat > 0 else round(total_amount * 0.07, 2)
        net_val = round(before_vat + vat_val, 2)

    dno_str = str(receipt_no)
    dno_pad = str(receipt_no).zfill(6)

    # Check BIKYM1 (AS/400 EDIT13 / CHKVAL guard)
    ym_row = db.execute(text("""
        SELECT
            COALESCE("AMTYM1", 0.0) AS ym_amt,
            COALESCE("BALYM1", 0.0) AS ym_bal,
            COALESCE("AVBYM1", 0.0) AS ym_avb,
            COALESCE(TRIM("STSYM1"), 'A') AS ym_sts
        FROM iszdta."BIKYM1"
        WHERE TRIM("CMPYM1") = :cmp
          AND TRIM("VNOYM1") = :vno
          AND (
              (:rno != '' AND TRIM("DNOYM1") = :rno)
              OR TRIM(COALESCE(CAST("INVYM1" AS TEXT), '')) IN (:dno_str, :dno_pad)
          )
        ORDER BY CASE WHEN COALESCE(TRIM("STSYM1"), 'A') != 'I' THEN 0 ELSE 1 END, "IDTYM1" DESC
        LIMIT 1
    """), {
        "cmp": first["company_code"],
        "vno": first["vendor_code"],
        "rno": (first["tax_invoice_no"] or "").strip(),
        "dno_str": dno_str,
        "dno_pad": dno_pad,
    }).mappings().first()

    doc_status = "I" if any(r["status"] == "I" for r in rows) else "A"
    is_editable = True
    is_cancellable = True
    ap_status = "OPEN"
    lock_reason = ""

    if doc_status == "I":
        is_editable = False
        is_cancellable = False
        ap_status = "CANCELLED"
        lock_reason = "เอกสารใบรับสินค้านี้ถูกยกเลิกไปแล้ว (สถานะ: ยกเลิก)"
    elif ym_row is not None and (
        abs(float(ym_row["ym_amt"]) - float(ym_row["ym_bal"])) > 0.01
        or abs(float(ym_row["ym_amt"]) - float(ym_row["ym_avb"])) > 0.01
    ):
        ym_amt = float(ym_row["ym_amt"])
        ym_bal = float(ym_row["ym_bal"])
        ym_avb = float(ym_row["ym_avb"])
        is_editable = False
        is_cancellable = False
        ap_status = "SETTLED"
        lock_reason = (
            f"เอกสารถูกนำไปเบิกอนุมัติจ่ายหรือตัดจ่ายในระบบเจ้าหนี้แล้ว (BIKYM1: AMTYM1 ≠ AVBYM1) "
            f"(ยอดตั้งหนี้ {ym_amt:,.2f} บาท / คงเหลือ {ym_bal:,.2f} บาท / พร้อมตั้งเบิก {ym_avb:,.2f} บาท)"
        )
    else:
        # Condition 2: Stock shortage check (STKPM1 = 'Y' -> compare total minor units using CVTPM1)
        stk_check = db.execute(text("""
            SELECT
                TRIM(pt1."PRDPT1") AS item_code,
                TRIM(COALESCE(pt1."SERPT1", '')) AS ser_no,
                (COALESCE(pt1."QR1PT1", 0) * GREATEST(1, COALESCE(p."CVTPM1", 1)) + COALESCE(pt1."QR2PT1", 0)) AS rec_qty,
                (COALESCE(im."QT1IM1", 0) * GREATEST(1, COALESCE(p."CVTPM1", 1)) + COALESCE(im."QT2IM1", 0)) AS stk_qty
            FROM iszdta."BIKPT1" pt1
            INNER JOIN iszdta."BIKPM1" p ON TRIM(p."ITNPM1") = TRIM(pt1."PRDPT1")
            INNER JOIN iszdta."BIKIM1" im
                ON TRIM(im."CMPIM1") = TRIM(pt1."CMPPT1")
                AND TRIM(im."ITNIM1") = TRIM(pt1."PRDPT1")
                AND TRIM(COALESCE(im."COLIM1", '')) = TRIM(COALESCE(pt1."COLPT1", ''))
                AND TRIM(COALESCE(im."SERIM1", '')) = TRIM(COALESCE(pt1."SERPT1", ''))
                AND TRIM(COALESCE(im."WHSIM1", '')) = TRIM(COALESCE(NULLIF(TRIM(pt1."TWHPT1"), ''), NULLIF(TRIM(pt1."FWHPT1"), ''), 'W00'))
            WHERE TRIM(pt1."CMPPT1") = :cmp
              AND TRIM(pt1."BRNPT1") = :brn
              AND TRIM(pt1."DCDPT1") = :dcd
              AND pt1."DNOPT1" = :dno
              AND COALESCE(TRIM(p."STKPM1"), 'N') = 'Y'
              AND (
                  COALESCE(TRIM(im."STSIM1"), 'A') != 'A'
                  OR (COALESCE(pt1."QR1PT1", 0) * GREATEST(1, COALESCE(p."CVTPM1", 1)) + COALESCE(pt1."QR2PT1", 0)) > (COALESCE(im."QT1IM1", 0) * GREATEST(1, COALESCE(p."CVTPM1", 1)) + COALESCE(im."QT2IM1", 0))
              )
            LIMIT 1
        """), {
            "cmp": first["company_code"],
            "brn": first["branch_code"],
            "dcd": first["doc_code"],
            "dno": receipt_no,
        }).mappings().first()

        if stk_check is not None:
            is_editable = False
            is_cancellable = False
            ap_status = "STOCK_LOCKED"
            lock_reason = (
                f"สต็อกไม่พอคืนกลับ (BIKPM1 STKPM1='Y': QR1PT1+QR2PT1 > QT1IM1+QT2IM1 สำหรับสินค้า {stk_check['item_code']} "
                f"รับเข้า {float(stk_check['rec_qty']):,.0f} / คงเหลือในคลัง {float(stk_check['stk_qty']):,.0f})"
            )
        else:
            # Condition 3: Tax filed check (BIKPV1: VUPPV1 = 'Y' or VPRPV1 != 0 or VDNPV1 != 0)
            pv_check = db.execute(text("""
                SELECT
                    COALESCE(TRIM("VUPPV1"), 'N') AS vup,
                    COALESCE("VPRPV1", 0) AS vpr,
                    COALESCE("VDNPV1", 0) AS vdn
                FROM iszdta."BIKPV1"
                WHERE TRIM("CMPPV1") = :cmp
                  AND TRIM("VNOPV1") = :vno
                  AND (
                      (:rno != '' AND TRIM("RNOPV1") = :rno)
                      OR "RDNPV1" = :dno
                  )
                  AND (
                      COALESCE(TRIM("VUPPV1"), 'N') = 'Y'
                      OR COALESCE("VPRPV1", 0) != 0
                      OR COALESCE("VDNPV1", 0) != 0
                  )
                LIMIT 1
            """), {
                "cmp": first["company_code"],
                "vno": first["vendor_code"],
                "rno": (first["tax_invoice_no"] or "").strip(),
                "dno": receipt_no,
            }).mappings().first()

            if pv_check is not None:
                is_editable = False
                is_cancellable = False
                ap_status = "TAX_LOCKED"
                lock_reason = (
                    f"ภาษีซื้อของใบรับนี้ถูกยื่นภาษีไปแล้วในระบบบัญชี (BIKPV1: VUPPV1='{pv_check['vup']}', "
                    f"งวดภาษี {pv_check['vpr']}, เลขที่ใบสำคัญภาษี {pv_check['vdn']})"
                )

    # Load G/L Entries from GSKGT1 (Book 405 for 611, Book 404 for 614)
    gl_dcd = "405" if first["doc_code"] == "611" else "404"
    gl_rows = db.execute(text("""
        SELECT
            gt."SEQGT1" AS seq_no,
            TRIM(COALESCE(gt."PFXGT1", '')) AS prefix_code,
            TRIM(COALESCE(gt."AGPGT1", '0')) || '-' || TRIM(COALESCE(gt."ASGGT1", '0')) || '-' ||
            LPAD(TRIM(COALESCE(gt."ATPGT1", '00')), 2, '0') || '-' || LPAD(TRIM(COALESCE(gt."ARNGT1", '00')), 2, '0') AS account_code,
            COALESCE(NULLIF(TRIM(ac."TNMAC1"), ''), TRIM(COALESCE(gt."NARGT1", ''))) AS account_name,
            TRIM(COALESCE(gt."NARGT1", '')) AS description,
            TRIM(COALESCE(gt."DCRGT1", 'D')) AS dcr,
            COALESCE(gt."AMTGT1", 0.0) AS amount,
            TRIM(COALESCE(gt."VATGT1", 'N')) AS vat_flag,
            TRIM(COALESCE(gt."STSGT1", 'A')) AS status
        FROM iszdta."GSKGT1" gt
        LEFT JOIN LATERAL (
            SELECT ac1."TNMAC1"
            FROM iszdta."GSKAC1" ac1
            WHERE TRIM(ac1."AGPAC1") = TRIM(gt."AGPGT1")
              AND TRIM(ac1."ASGAC1") = TRIM(gt."ASGGT1")
              AND TRIM(ac1."ATPAC1") = LPAD(TRIM(COALESCE(gt."ATPGT1", '00')), 2, '0')
              AND TRIM(ac1."ARNAC1") = LPAD(TRIM(COALESCE(gt."ARNGT1", '00')), 2, '0')
            ORDER BY CASE WHEN TRIM(ac1."CMPAC1") = TRIM(gt."CMPGT1") THEN 0 ELSE 1 END
            LIMIT 1
        ) ac ON TRUE
        WHERE TRIM(gt."CMPGT1") = :cmp
          AND TRIM(gt."DCDGT1") = :dcd
          AND gt."DNOGT1" = :dno
          AND TRIM(gt."BRNGT1") = :brn
        ORDER BY gt."SEQGT1" ASC
    """), {
        "cmp": first["company_code"],
        "dcd": gl_dcd,
        "dno": receipt_no,
        "brn": first["branch_code"],
    }).mappings().fetchall()

    gl_entries = []
    for g in gl_rows:
        amt_g = float(g["amount"] or 0.0)
        dcr_g = (g["dcr"] or "D").upper()
        raw_pfx = (g["prefix_code"] or "").strip()
        if len(raw_pfx) == 4 and "-" not in raw_pfx:
            formatted_pfx = f"{raw_pfx[:2]}-{raw_pfx[2:]}"
        elif raw_pfx:
            formatted_pfx = raw_pfx
        else:
            formatted_pfx = f"{first['branch_code']}-{first['department_code']}"
        gl_entries.append({
            "seq": int(g["seq_no"] or 1),
            "rc_no": int(g["seq_no"] or 1),
            "sq_no": 1,
            "prefix_code": formatted_pfx,
            "account_code": g["account_code"],
            "account_name": g["account_name"] or g["description"],
            "description": g["description"],
            "debit": amt_g if dcr_g == "D" else 0.0,
            "credit": amt_g if dcr_g == "C" else 0.0,
            "status": "ยกเลิก" if g["status"] == "I" else "ปกติ",
        })

    return {
        "success": True,
        "receipt": {
            "status": doc_status,
            "status_text": "ปกติ" if doc_status == "A" else "ยกเลิก",
            "company_code": first["company_code"],
            "branch_code": first["branch_code"],
            "doc_code": first["doc_code"],
            "receipt_no": first["receipt_no"],
            "receipt_date": first["receipt_date"],
            "receipt_date_formatted": format_as400_date_2digit(first["receipt_date"]),
            "department_code": first["department_code"],
            "dept_name": first["dept_name"],
            "warehouse_code": first["warehouse_code"],
            "tax_invoice_no": first["tax_invoice_no"] or "",
            "tax_invoice_date": first["tax_invoice_date"],
            "tax_invoice_date_formatted": format_as400_date_2digit(first["tax_invoice_date"]),
            "vendor_code": first["vendor_code"],
            "vendor_name": first["vendor_name"],
            "contact_person": first["contact_person"] or "",
            "payment_type": first["payment_type"] or "C",
            "credit_term": int(first["credit_term"] or 0),
            "due_date": first["due_date"],
            "due_date_formatted": format_as400_date_2digit(first["due_date"]) if first["due_date"] else "",
            "currency_type": first["currency_type"] or "BHT",
            "exchange_rate": float(first["exchange_rate"] or 1.0),
            "vat_flag": first["vat_flag"] or "Y",
            "vat_type": vat_type_db,
            "vat_included": vat_included_db,
            "vat_rate": float(first["vat_rate"] or 7.0),
            "vat_amount": vat_val,
            "amount_before_vat": before_vat,
            "amount_after_vat": net_val,
            "notes": first["notes"] or "",
            "created_by": first["created_by"] or "ADMIN",
            "total_amount": total_amount,
            "is_editable": is_editable,
            "is_cancellable": is_cancellable,
            "ap_status": ap_status,
            "lock_reason": lock_reason,
            "gl_book": gl_dcd,
            "gl_entries": gl_entries,
            "items": items,
        }
    }


def _sync_apm140_tables(
    db: Session,
    req: APM140ReceiptCreate,
    receipt_no: int,
    rec_date_num: int,
    tax_date_num: int,
    due_date_num: int,
):
    """
    Synchronize BIKPT1, BIKIT1, BIKYM1, and GSKGT1 for APM140 Non-PO Goods Receipt
    matching AS/400 APM140.src (UPDPT1, UPDIT1, BIKYM1, UPDGT1..UPDGT6).
    """
    cmp_code = req.company_code.strip()[:2] or "99"
    brn_code = req.branch_code.strip()[:2] or "00"
    dcd_code = req.doc_code.strip()[:3] if req.doc_code and req.doc_code.strip() in ("611", "614") else "614"
    dep_code = req.department_code.strip()[:2] or "01"
    vno_code = req.vendor_code.strip()[:5]
    rno_str = (req.tax_invoice_no or f"RV-{receipt_no}").strip()[:15]

    s_date = str(rec_date_num).zfill(6)
    fiscal_year = int(s_date[:2])
    period_month = int(s_date[2:4])

    vat_included = (req.vat_included or "E").strip().upper()
    is_vat = (req.vat_flag != "N") and (vat_included != "N")
    vat_pct = float(req.vat_rate or 7.0) if is_vat else 0.0
    vte_val = (req.vat_type or "1").strip()[:1] if is_vat else "1"
    vat_flag_db = "N" if not is_vat else ("I" if vat_included == "I" else "Y")

    # Calculate totals across items
    raw_lines = []
    sum_lines = 0.0
    for idx, item in enumerate(req.items, start=1):
        cvt = _get_item_cvt(db, item.item_code)
        q1, q2 = add_dual_qty(0, 0, float(item.received_qty or 0.0), float(item.received_qty2 or 0.0), cvt)
        u1 = round(float(item.unit_cost or 0.0), 2)
        u2 = round(float(item.unit_cost2 or 0.0), 3) if cvt > 1 else 0.0
        if cvt > 1 and u1 > 0 and u2 == 0:
            u2 = calc_level2_unit(u1, cvt)
        line_amt = round(item.received_amount if item.received_amount is not None and item.received_amount > 0 else (q1 * u1 + q2 * u2), 2)
        sum_lines = round(sum_lines + line_amt, 2)
        raw_lines.append((idx, item, float(q1), float(q2), u1, u2, line_amt))

    if not is_vat:
        before_vat = sum_lines
        vat_val = 0.0
        net_val = sum_lines
    elif vat_included == "I":
        vat_val = round(req.vat_amount_override, 2) if req.vat_amount_override is not None else round(sum_lines * 7.0 / 107.0, 2)
        before_vat = round(sum_lines - vat_val, 2)
        net_val = sum_lines
    else:
        before_vat = sum_lines
        vat_val = round(req.vat_amount_override, 2) if req.vat_amount_override is not None else round(sum_lines * (vat_pct / 100.0), 2)
        net_val = round(before_vat + vat_val, 2)

    # 1. Insert lines into BIKPT1 (PUPPT1 = 'N', RDCPT1 = '', RDNPT1 = 0)
    sql_insert_pt1 = text("""
        INSERT INTO iszdta."BIKPT1" (
            "STSPT1", "YARPT1", "CMPPT1", "BRNPT1", "DCDPT1",
            "DNOPT1", "SEQPT1", "DODPT1", "DEPPT1", "RCDPT1",
            "RNOPT1", "RSQPT1", "RDVPT1", "RDTPT1", "RATPT1",
            "VNOPT1", "CPSPT1", "ORTPT1", "SDTPT1", "CRTPT1",
            "DDTPT1", "TTPPT1", "RDCPT1", "RDNPT1", "RSEPT1",
            "PRDPT1", "COLPT1", "PURPT1", "QTPPT1", "PUPPT1",
            "QO1PT1", "QO2PT1", "QR1PT1", "QR2PT1", "CYTPT1",
            "CYRPT1", "UC1PT1", "UC2PT1", "AC1PT1", "AC2PT1",
            "AT1PT1", "AT2PT1", "MOVPT1", "FWHPT1", "TWHPT1",
            "VATPT1", "VTEPT1", "VTPPT1", "VPCPT1", "VAMPT1",
            "VDNPT1", "PRTPT1", "SERPT1", "NTEPT1", "USRPT1"
        ) VALUES (
            'A', :fiscal_year, :cmp, :brn, :dcd,
            :dn_no, :seq_no, :dod, :dep, '602',
            :rno, 0, :rdv, :rdt, :rat,
            :vno, :cps, :ort, :dod, :crt,
            :ddt, :ttp, '', 0, 0,
            :prd, :col, 'B', 'Y', 'N',
            :qo1, :qo2, :qr1, :qr2, :cyt,
            :cyr, :uc1, :uc2, :ac1, 0.0,
            :at1, 0.0, '11', :fwh, :twh,
            :vat, :vte, :vtp, :vpc, :vam,
            :dod, 'Y', :ser, :nte, :usr
        )
    """)

    # 2. Insert stock lines into BIKIM2 (UPDIM2), BIKIM4 (UPDIM4), and BIKIT1 (UPDIT1)
    db.execute(text("""
        DELETE FROM iszdta."BIKIM2"
        WHERE TRIM("CMPIM2") = :cmp AND TRIM("DCDIM2") = :dcd AND "DNOIM2" = :dno
    """), {"cmp": cmp_code, "dcd": dcd_code, "dno": receipt_no})

    db.execute(text("""
        DELETE FROM iszdta."BIKIM4"
        WHERE TRIM("CMPIM4") = :cmp AND TRIM("DCDIM4") = :dcd AND "DNOIM4" = :dno
    """), {"cmp": cmp_code, "dcd": dcd_code, "dno": receipt_no})

    db.execute(text("""
        DELETE FROM iszdta."BIKIT1"
        WHERE TRIM("CMPIT1") = :cmp AND TRIM("DCDIT1") = :dcd AND "DNOIT1" = :dno
    """), {"cmp": cmp_code, "dcd": dcd_code, "dno": receipt_no})

    sql_insert_im2 = text("""
        INSERT INTO iszdta."BIKIM2" (
            "STSIM2", "CMPIM2", "BRNIM2", "ITNIM2", "COLIM2", "SERIM2",
            "IDTIM2", "MOVIM2", "DCDIM2", "DNOIM2", "SEQIM2", "DEPIM2",
            "DESIM2", "FWHIM2", "TWHIM2", "QT1IM2", "QT2IM2", "CT1IM2",
            "CT2IM2", "AT1IM2", "AT2IM2", "UC1IM2", "UC2IM2", "UP1IM2",
            "UP2IM2", "RORIM2", "ORDIM2", "VNOIM2", "VCTIM2", "ABBIM2"
        ) VALUES (
            'A', :cmp, :brn, :prd, :col, :ser,
            :dod, '11', :dcd, :dn_no, :seq_no, :dep,
            :nte, :fwh, :twh, :qr1, :qr2, :ct1,
            :ct2, :at1, 0.0, :uc1, :uc2, 0.0,
            0.0, '', '', :vno, :crt, 'REV'
        )
    """)

    sql_insert_it1 = text("""
        INSERT INTO iszdta."BIKIT1" (
            "STSIT1", "CMPIT1", "BRNIT1", "DCDIT1",
            "DNOIT1", "SEQIT1", "IDTIT1", "RCDIT1", "RNOIT1",
            "RSQIT1", "RDCIT1", "RDNIT1", "RDSIT1", "RDDIT1",
            "RATIT1", "DEPIT1", "ITNIT1", "COLIT1", "SERIT1",
            "MOVIT1", "DESIT1", "FWHIT1", "TWHIT1", "STKIT1",
            "QT1IT1", "QT2IT1", "CYTIT1", "CYRIT1", "CC1IT1",
            "CC2IT1", "CT1IT1", "CT2IT1", "AT1IT1", "AT2IT1",
            "UC1IT1", "UC2IT1", "UP1IT1", "UP2IT1", "RORIT1",
            "ORDIT1", "VNOIT1", "VCRIT1", "VATIT1", "VPCIT1",
            "VAMIT1", "ABBIT1", "LOTIT1"
        ) VALUES (
            'A', :cmp, :brn, :dcd,
            :dn_no, :seq_no, :dod, '602', :dn_no,
            :seq_no, '602', :rno, :seq_no, :rdv,
            :rat, :dep, :prd, :col, :ser,
            '11', :nte, :fwh, :twh, 'B',
            :qr1, :qr2, :cyt, :cyr, :ct1,
            :ct2, :ct1, :ct2, :at1, 0.0,
            :uc1, :uc2, 0.0, 0.0, '',
            '', :vno, :crt, :vat, :vpc,
            :vam, 'REV', 0
        )
    """)

    for idx, item, q1, q2, u1, u2, line_amt in raw_lines:
        wh = (item.warehouse_code or req.warehouse_code or "W00").strip()[:3]
        note_str = (item.notes or req.notes or "").strip()[:25]
        prd_str = item.item_code.strip()[:20]
        col_str = (item.color_code or "").strip()[:4]
        ser_str = (item.chassis_no or "").strip()[:20]
        wl1_amt = round(line_amt / 1.07, 2) if (is_vat and vat_included == "I") else line_amt
        wl2_amt = 0.0

        params_line = {
            "fiscal_year": fiscal_year,
            "cmp": cmp_code,
            "brn": brn_code,
            "dcd": dcd_code,
            "dn_no": receipt_no,
            "seq_no": idx,
            "dod": rec_date_num,
            "dep": dep_code,
            "rno": rno_str,
            "rdv": tax_date_num or rec_date_num,
            "rdt": tax_date_num or rec_date_num,
            "rat": net_val,
            "vno": vno_code,
            "cps": (req.contact_person or "").strip()[:4],
            "ort": (req.order_type or "P").strip()[:1],
            "crt": int(req.credit_term or 0),
            "ddt": due_date_num or rec_date_num,
            "ttp": (req.payment_type or "C").strip()[:1],
            "prd": prd_str,
            "col": col_str,
            "qo1": q1,
            "qo2": q2,
            "qr1": q1,
            "qr2": q2,
            "cyt": (req.currency_type or "BHT").strip()[:3],
            "cyr": float(req.exchange_rate or 1.0),
            "uc1": u1,
            "uc2": u2,
            "ac1": line_amt,
            "at1": line_amt,
            "ct1": wl1_amt,
            "ct2": wl2_amt,
            "fwh": wh,
            "twh": wh,
            "vat": vat_flag_db,
            "vte": vte_val,
            "vtp": vte_val,
            "vpc": vat_pct,
            "vam": vat_val,
            "ser": ser_str,
            "nte": note_str,
            "usr": "ADMIN",
        }
        db.execute(sql_insert_pt1, params_line)

        pm1_row = db.execute(text("""
            SELECT COALESCE(TRIM("STKPM1"), 'N') AS stk,
                   TRIM(COALESCE("ITCPM1", '')) AS itc,
                   TRIM(COALESCE("BRDPM1", '')) AS brd,
                   TRIM(COALESCE("SRSPM1", '')) AS srs
            FROM iszdta."BIKPM1"
            WHERE TRIM("ITNPM1") = :prd
            LIMIT 1
        """), {"prd": prd_str}).mappings().first()

        if pm1_row and pm1_row["stk"] == "Y":
            _upsert_im1_stock_row(
                db=db,
                cmp_val=cmp_code,
                prd=prd_str,
                col=col_str,
                ser=ser_str,
                wh=wh,
                q1=q1,
                q2=q2,
                wl1_amt=wl1_amt,
                wl2_amt=wl2_amt,
                itc=(pm1_row["itc"] or "")[:4],
                brd=(pm1_row["brd"] or "")[:3],
                srs=(pm1_row["srs"] or "")[:3],
                cdt_num=tax_date_num or rec_date_num,
            )
            db.execute(sql_insert_im2, params_line)
            _upsert_im3_im4_and_sty(
                db=db,
                cmp_val=cmp_code,
                brn_val=brn_code,
                dcd_val=dcd_code,
                rv_num=receipt_no,
                seq_no=idx,
                dep_val=dep_code,
                vno_val=vno_code,
                prd=prd_str,
                col=col_str,
                ser=ser_str,
                eng=(getattr(item, "engine_no", None) or "").strip()[:20],
                wh=wh,
                q1=q1,
                q2=q2,
                u1=u1,
                u2=u2,
                wl1_amt=wl1_amt,
                wl2_amt=wl2_amt,
                line_amt1=line_amt,
                line_amt2=0.0,
                rec_date_num=rec_date_num,
                cdt_num=tax_date_num or rec_date_num,
                note_str=note_str,
                ord_str="",
                crt_val=int(req.credit_term or 0),
                abb_str="REV",
            )

        db.execute(sql_insert_it1, params_line)

    dno_str = str(receipt_no)
    dno_pad = str(receipt_no).zfill(6)

    # 3. Upsert A/P Invoice in BIKYM1 (DCDYM1 = '602', DNOYM1 = rno_str, AMTYM1 = BALYM1 = AVBYM1 = net_val)
    # Only delete the BIKYM1 record belonging to this specific receipt (INVYM1 = receipt_no)
    # or a previously cancelled ('I') record with the same key
    db.execute(text("""
        DELETE FROM iszdta."BIKYM1"
        WHERE TRIM("CMPYM1") = :cmp
          AND TRIM("DCDYM1") = '602'
          AND (
              TRIM(COALESCE(CAST("INVYM1" AS TEXT), '')) IN (:dno_str, :dno_pad)
              OR (TRIM("VNOYM1") = :vno AND TRIM("DNOYM1") = :rno AND COALESCE(TRIM("STSYM1"), 'A') = 'I')
          )
    """), {"cmp": cmp_code, "vno": vno_code, "rno": rno_str, "dno_str": dno_str, "dno_pad": dno_pad})

    rt3_app_amt = float(db.execute(text("""
        SELECT COALESCE(SUM(COALESCE("AMTRT3", 0) + COALESCE("CATRT3", 0)), 0)
        FROM iszdta."BIKRT3"
        WHERE "DCDRT3" = '171'
          AND COALESCE(TRIM("STSRT3"), 'A') = 'A'
          AND TRIM("CMPRT3") = :cmp
          AND TRIM("VNORT3") = :vno
          AND TRIM("RDNRT3") = :rno
    """), {"cmp": cmp_code, "vno": vno_code, "rno": rno_str}).scalar() or 0.0)

    ym2_paid_amt = float(db.execute(text("""
        SELECT COALESCE(SUM(COALESCE("AMTYM2", 0)), 0)
        FROM iszdta."BIKYM2"
        WHERE "DCDYM2" = '171'
          AND COALESCE(TRIM("STSYM2"), 'A') = 'A'
          AND TRIM("CMPYM2") = :cmp
          AND TRIM("VNOYM2") = :vno
          AND TRIM("RDNYM2") = :rno
    """), {"cmp": cmp_code, "vno": vno_code, "rno": rno_str}).scalar() or 0.0)

    bal_val = round(max(0.0, net_val - ym2_paid_amt), 2)
    avb_val = round(max(0.0, min(bal_val, net_val - rt3_app_amt)), 2)

    db.execute(text("""
        INSERT INTO iszdta."BIKYM1" (
            "STSYM1", "YARYM1", "VNOYM1", "CMPYM1", "BRNYM1",
            "IDTYM1", "DCDYM1", "DNOYM1", "SEQYM1", "DEPYM1",
            "PRTYM1", "PRCYM1", "ATPYM1", "CYTYM1", "CYRYM1",
            "ACYYM1", "BALYM1", "BCYYM1", "AMTYM1", "AVCYM1",
            "AVBYM1", "AMPYM1", "VTPYM1", "CPSYM1", "RDTYM1",
            "CRTYM1", "DDTYM1", "INVYM1", "NTEYM1", "FLGYM1",
            "POYM1", "ABBYM1"
        ) VALUES (
            'A', :yar, :vno, :cmp, :brn,
            :idt, '602', :rno, 0, :dep,
            'Y', ' ', 'D', :cyt, :cyr,
            :net_val, :bal_val, :bal_val, :net_val, :avb_val,
            :avb_val, 'NN', :vte, :cps, :dod,
            :crt, :ddt, :dno_pad, :nte, 'N',
            0, 'REV'
        )
    """), {
        "yar": fiscal_year,
        "vno": vno_code,
        "cmp": cmp_code,
        "brn": brn_code,
        "idt": tax_date_num or rec_date_num,
        "rno": rno_str,
        "dep": dep_code,
        "cyt": (req.currency_type or "BHT").strip()[:3],
        "cyr": float(req.exchange_rate or 1.0),
        "net_val": net_val,
        "bal_val": bal_val,
        "avb_val": avb_val,
        "vte": vte_val,
        "cps": (req.contact_person or "").strip()[:4],
        "dod": rec_date_num,
        "crt": int(req.credit_term or 0),
        "ddt": due_date_num or rec_date_num,
        "dno_pad": dno_pad,
        "nte": (req.notes or "").strip()[:25],
    })

    # 3b. Upsert BIKPV1 (UPDPV1) and BIKYM3 (UPDYM3)
    first_item_140 = req.items[0] if req.items else None
    _upsert_pv1_and_ym3(
        db=db,
        year_val=fiscal_year,
        cmp_val=cmp_code,
        brn_val=brn_code,
        dep_val=dep_code,
        dcd_val=dcd_code,
        rv_num=receipt_no,
        rno_val=rno_str,
        vno_val=vno_code,
        rec_date_num=rec_date_num,
        del_date_num=tax_date_num or rec_date_num,
        due_date_num=due_date_num or rec_date_num,
        crt_val=int(req.credit_term or 0),
        first_prd=(first_item_140.item_code or "").strip()[:20] if first_item_140 else "",
        first_col=(first_item_140.color_code or "").strip()[:4] if first_item_140 else "",
        first_ser=(first_item_140.chassis_no or "").strip()[:20] if first_item_140 else "",
        before_vat=before_vat,
        vat_val=vat_val,
        net_val=net_val,
        vat_flag_str=vat_flag_db,
        vte_val=vte_val,
        vat_pct_val=vat_pct,
        abb_str="REV",
    )

    # 4. Sync G/L Entries in GSKGT1 (Book 405 for 611, Book 404 for 614)
    gl_dcd = "405" if dcd_code == "611" else "404"
    today_num = int(datetime.now().strftime("%y%m%d"))
    time_num = int(datetime.now().strftime("%H%M%S"))

    db.execute(text("""
        DELETE FROM iszdta."GSKGT1"
        WHERE TRIM("CMPGT1") = :cmp AND TRIM("DCDGT1") = :dcd AND "DNOGT1" = :dno
    """), {"cmp": cmp_code, "dcd": gl_dcd, "dno": receipt_no})

    sql_ins_gt1 = text("""
        INSERT INTO iszdta."GSKGT1" (
            "STSGT1", "YARGT1", "CMPGT1", "BRNGT1", "PRDGT1",
            "DCDGT1", "DNOGT1", "SEQGT1", "BATGT1", "DDTGT1",
            "NARGT1", "RVCGT1", "RCDGT1", "RNOGT1", "RSQGT1",
            "RDTGT1", "PFXGT1", "AGPGT1", "ASGGT1", "ATPGT1",
            "ARNGT1", "DCRGT1", "AMTGT1", "CHQGT1", "BNOGT1",
            "VATGT1", "LNKGT1", "USRGT1", "UDTGT1", "TIMGT1"
        ) VALUES (
            'A', :yar, :cmp, :brn, :prd,
            :dcd, :dno, :seq, :bat, :ddt,
            :nar, :rvc, :rcd, :rno, 1,
            :rdt, :pfx, :agp, :asg, :atp,
            :arn, :dcr, :amt, ' ', 0,
            :vat, ' ', 'ADMIN', :udt, :tim
        )
    """)

    entries_to_save = []
    if req.gl_entries and len(req.gl_entries) > 0:
        for idx, entry in enumerate(req.gl_entries, start=1):
            acc_raw = (entry.get("account_code") or "0-0-00-00").replace(" ", "").split("-")
            agp = acc_raw[0][:1] if len(acc_raw) > 0 else "0"
            asg = acc_raw[1][:1] if len(acc_raw) > 1 else "0"
            atp = acc_raw[2][:2] if len(acc_raw) > 2 else "00"
            arn = acc_raw[3][:3] if len(acc_raw) > 3 else "00"

            deb = float(entry.get("debit") or 0.0)
            crd = float(entry.get("credit") or 0.0)
            dcr = "D" if deb > 0 else "C"
            amt = deb if deb > 0 else crd
            acc_str = entry.get("account_code") or ""
            desc_str = entry.get("description") or ""
            is_vat_line = "Y" if ("5-4-10-00" in acc_str or "0-9-30-00" in acc_str or "ภาษี" in desc_str) else "N"
            pfx = (entry.get("prefix_code") or f"{brn_code}{dep_code}").replace("-", "").strip()[:6]
            nar = (entry.get("description") or f"INV.{rno_str},{vno_code}")[:60]

            entries_to_save.append({
                "seq": idx,
                "agp": agp,
                "asg": asg,
                "atp": atp,
                "arn": arn,
                "dcr": dcr,
                "amt": amt,
                "vat": is_vat_line,
                "pfx": pfx,
                "nar": nar,
            })
    else:
        pfx = f"{brn_code}{dep_code}"[:6]
        first_item = req.items[0] if req.items else None
        item_label = (first_item.chassis_no if first_item and first_item.chassis_no else (first_item.item_code if first_item else ""))[:10]
        nar = f"INV.{rno_str:<15},{item_label:<10},{vno_code}"[:60]

        if gl_dcd == "405":
            entries_to_save = [
                {"seq": 1, "agp": "0", "asg": "7", "atp": "21", "arn": "01", "dcr": "D", "amt": before_vat, "vat": "N", "pfx": pfx, "nar": nar},
                {"seq": 2, "agp": "9", "asg": "1", "atp": "21", "arn": "01", "dcr": "C", "amt": before_vat, "vat": "N", "pfx": pfx, "nar": nar},
                {"seq": 3, "agp": "9", "asg": "1", "atp": "11", "arn": "01", "dcr": "D", "amt": before_vat, "vat": "N", "pfx": pfx, "nar": nar},
            ]
            if vat_val > 0:
                entries_to_save.append({"seq": 4, "agp": "5", "asg": "4", "atp": "10", "arn": "00", "dcr": "D", "amt": vat_val, "vat": "Y", "pfx": pfx, "nar": nar})
                entries_to_save.append({"seq": 5, "agp": "5", "asg": "3", "atp": "01", "arn": "00", "dcr": "C", "amt": net_val, "vat": "N", "pfx": pfx, "nar": nar})
            else:
                entries_to_save.append({"seq": 4, "agp": "5", "asg": "3", "atp": "01", "arn": "00", "dcr": "C", "amt": net_val, "vat": "N", "pfx": pfx, "nar": nar})
        else:
            entries_to_save = [
                {"seq": 1, "agp": "1", "asg": "1", "atp": "20", "arn": "00", "dcr": "D", "amt": before_vat, "vat": "N", "pfx": pfx, "nar": nar},
            ]
            if vat_val > 0:
                entries_to_save.append({"seq": 2, "agp": "0", "asg": "9", "atp": "30", "arn": "00", "dcr": "D", "amt": vat_val, "vat": "Y", "pfx": pfx, "nar": nar})
                entries_to_save.append({"seq": 3, "agp": "5", "asg": "3", "atp": "55", "arn": "00", "dcr": "C", "amt": net_val, "vat": "N", "pfx": pfx, "nar": nar})
            else:
                entries_to_save.append({"seq": 2, "agp": "5", "asg": "3", "atp": "55", "arn": "00", "dcr": "C", "amt": net_val, "vat": "N", "pfx": pfx, "nar": nar})

    for entry in entries_to_save:
        db.execute(sql_ins_gt1, {
            "yar": fiscal_year,
            "cmp": cmp_code,
            "brn": brn_code,
            "prd": period_month,
            "dcd": gl_dcd,
            "dno": receipt_no,
            "seq": entry["seq"],
            "bat": round(net_val, 2),
            "ddt": rec_date_num,
            "nar": entry["nar"],
            "rvc": vno_code,
            "rcd": dcd_code,
            "rno": rno_str,
            "rdt": rec_date_num,
            "pfx": entry["pfx"],
            "agp": entry["agp"],
            "asg": entry["asg"],
            "atp": entry["atp"],
            "arn": entry["arn"],
            "dcr": entry["dcr"],
            "amt": round(entry["amt"], 2),
            "vat": entry["vat"],
            "udt": today_num,
            "tim": time_num,
        })

    _insert_gmm_mirror_entries(
        db=db,
        cmp_val=cmp_code,
        brn_val=brn_code,
        year_val=fiscal_year,
        month_val=period_month,
        gl_dcd=gl_dcd,
        rv_num=receipt_no,
        net_val=net_val,
        rec_date_num=rec_date_num,
        vno_val=vno_code,
        rcd_val=dcd_code,
        rno_val=rno_str,
        today_num=today_num,
        time_num=time_num,
        entries_to_save=entries_to_save,
    )

    return before_vat, vat_val, net_val


@router.post("/apm140/receipts")
def create_apm140_receipt(
    req: APM140ReceiptCreate,
    db: Session = Depends(get_db),
):
    """
    Create Goods Receipt without PO (AS/400 APM140 - BIKNB1 + BIKPT1 + BIKIT1 + BIKYM1 + GSKGT1).
    """
    if not req.items:
        raise HTTPException(status_code=400, detail="กรุณาระบุรายการสินค้าอย่างน้อย 1 รายการ")

    rec_date_num = parse_date_to_yymmdd(req.receipt_date)
    if not rec_date_num:
        raise HTTPException(status_code=400, detail="รูปแบบวันที่รับของไม่ถูกต้อง (DD/MM/YY)")

    tax_date_num = parse_date_to_yymmdd(req.tax_invoice_date) if req.tax_invoice_date else rec_date_num

    due_date_num = parse_date_to_yymmdd(req.due_date) if req.due_date else 0
    if not due_date_num and req.credit_term and rec_date_num:
        try:
            from datetime import date as dt_date, timedelta as dt_timedelta
            y = int(str(rec_date_num)[:2]) + 2000
            m = int(str(rec_date_num)[2:4])
            d = int(str(rec_date_num)[4:6])
            due_dt = dt_date(y, m, d) + dt_timedelta(days=int(req.credit_term))
            due_date_num = int(due_dt.strftime("%y%m%d"))
        except Exception:
            due_date_num = rec_date_num

    dcd_code = req.doc_code.strip()[:3] if req.doc_code and req.doc_code.strip() in ("611", "614") else "614"

    # Allocate Next Receipt Voucher No from BIKNB1 (Monthly column N01NB1..N12NB1)
    next_receipt_no, month_val, year_val, col_name = _get_next_nb1_number(
        db,
        req.company_code.strip() or "99",
        req.branch_code.strip() or "00",
        dcd_code,
        req.receipt_date,
    )

    # AS/400 KYM1 / KPV1 Duplicate Tax Invoice / Delivery Note Check
    dup_chk = _check_duplicate_vendor_invoice(
        db=db,
        company_code=req.company_code,
        vendor_code=req.vendor_code,
        invoice_no=req.tax_invoice_no or "",
        year_val=year_val,
        exclude_receipt_no=None,
    )
    if dup_chk["is_duplicate"]:
        raise HTTPException(status_code=400, detail=dup_chk["message"])

    # Update BIKNB1
    db.execute(text(f"""
        UPDATE iszdta."BIKNB1"
        SET "{col_name}" = :num
        WHERE TRIM("CMPNB1") = :cmp
          AND TRIM("BRNNB1") = :brn
          AND TRIM("DCDNB1") = :dcd
          AND "YARNB1" = :yar
    """), {
        "num": next_receipt_no,
        "cmp": req.company_code.strip()[:2],
        "brn": req.branch_code.strip()[:2],
        "dcd": dcd_code,
        "yar": year_val,
    })

    before_vat, vat_val, net_val = _sync_apm140_tables(
        db=db,
        req=req,
        receipt_no=next_receipt_no,
        rec_date_num=rec_date_num,
        tax_date_num=tax_date_num,
        due_date_num=due_date_num,
    )

    db.commit()

    return {
        "success": True,
        "receipt_no": next_receipt_no,
        "doc_code": dcd_code,
        "amount_before_vat": before_vat,
        "vat_amount": vat_val,
        "total_amount": net_val,
        "message": f"บันทึกใบรับสินค้าทั่วไปไม่อ้าง PO เลขที่ #{str(next_receipt_no).zfill(6)} เรียบร้อยแล้ว",
    }


@router.put("/apm140/receipts/{receipt_no}")
def update_apm140_receipt(
    receipt_no: int,
    req: APM140ReceiptCreate,
    db: Session = Depends(get_db),
):
    """
    Update Goods Receipt without PO (AS/400 APM140 - BIKPT1 + BIKIT1 + BIKYM1 + GSKGT1).
    Enforces AS/400 EDIT13 / CHKVAL guard on BIKYM1 before allowing edits.
    """
    if not req.items:
        raise HTTPException(status_code=400, detail="กรุณาระบุรายการสินค้าอย่างน้อย 1 รายการ")

    rec_date_num = parse_date_to_yymmdd(req.receipt_date)
    if not rec_date_num:
        raise HTTPException(status_code=400, detail="รูปแบบวันที่รับของไม่ถูกต้อง (DD/MM/YY)")

    tax_date_num = parse_date_to_yymmdd(req.tax_invoice_date) if req.tax_invoice_date else rec_date_num

    due_date_num = parse_date_to_yymmdd(req.due_date) if req.due_date else 0
    if not due_date_num and req.credit_term and rec_date_num:
        try:
            from datetime import date as dt_date, timedelta as dt_timedelta
            y = int(str(rec_date_num)[:2]) + 2000
            m = int(str(rec_date_num)[2:4])
            d = int(str(rec_date_num)[4:6])
            due_dt = dt_date(y, m, d) + dt_timedelta(days=int(req.credit_term))
            due_date_num = int(due_dt.strftime("%y%m%d"))
        except Exception:
            due_date_num = rec_date_num

    cmp_code = req.company_code.strip()[:2]
    dcd_code = req.doc_code.strip()[:3]

    # Check if receipt exists
    sql_check = text("""
        SELECT "STSPT1", TRIM("VNOPT1") AS vno, TRIM(COALESCE("RNOPT1", '')) AS rno
        FROM iszdta."BIKPT1"
        WHERE "DNOPT1" = :receipt_no 
          AND TRIM("CMPPT1") = :cmp 
          AND TRIM("DCDPT1") = :dcd
          AND COALESCE(TRIM("PUPPT1"), 'N') != 'Y'
    """)
    existing = db.execute(sql_check, {
        "receipt_no": receipt_no,
        "cmp": cmp_code,
        "dcd": dcd_code,
    }).mappings().fetchall()

    if not existing:
        raise HTTPException(status_code=404, detail=f"ไม่พบใบรับสินค้า #{str(receipt_no).zfill(6)}")

    if any(str(line["STSPT1"] or "").strip() == "I" for line in existing):
        raise HTTPException(status_code=400, detail=f"ใบรับสินค้า #{str(receipt_no).zfill(6)} ถูกยกเลิกไปแล้ว ไม่สามารถแก้ไขได้")

    old_vno = existing[0]["vno"]
    old_rno = existing[0]["rno"]
    dno_str = str(receipt_no)
    dno_pad = str(receipt_no).zfill(6)

    # 1. Enforce AS/400 EDIT13 / CHKVAL guard on BIKYM1
    ym_chk = db.execute(text("""
        SELECT COALESCE("AMTYM1", 0.0) AS amt, COALESCE("BALYM1", 0.0) AS bal, COALESCE("AVBYM1", 0.0) AS avb
        FROM iszdta."BIKYM1"
        WHERE TRIM("CMPYM1") = :cmp
          AND TRIM("VNOYM1") = :vno
          AND ((:rno != '' AND TRIM("DNOYM1") = :rno) OR TRIM(COALESCE(CAST("INVYM1" AS TEXT), '')) IN (:dno_str, :dno_pad))
          AND COALESCE(TRIM("STSYM1"), 'A') != 'I'
        ORDER BY "IDTYM1" DESC LIMIT 1
    """), {"cmp": cmp_code, "vno": old_vno, "rno": old_rno, "dno_str": dno_str, "dno_pad": dno_pad}).mappings().first()

    if ym_chk is not None:
        if abs(float(ym_chk["amt"]) - float(ym_chk["bal"])) > 0.01 or abs(float(ym_chk["amt"]) - float(ym_chk["avb"])) > 0.01:
            raise HTTPException(
                status_code=400,
                detail=f"ไม่สามารถแก้ไขใบรับสินค้า #{str(receipt_no).zfill(6)} ได้ เนื่องจากถูกนำไปตั้งเบิกอนุมัติจ่ายหรือตัดจ่ายชำระหนี้แล้ว",
            )

    # Check duplicate delivery note / tax invoice in BIKYM1 / BIKOM4 / BIKPT1 (excluding this receipt)
    clean_date_chk = req.receipt_date.strip().replace("/", "").replace("-", "")
    year_val_chk = int(clean_date_chk[4:6]) if len(clean_date_chk) >= 6 and clean_date_chk[4:6].isdigit() else 26
    dup_chk = _check_duplicate_vendor_invoice(
        db=db,
        company_code=req.company_code,
        vendor_code=req.vendor_code,
        invoice_no=req.tax_invoice_no or "",
        year_val=year_val_chk,
        exclude_receipt_no=receipt_no,
    )
    if dup_chk["is_duplicate"]:
        raise HTTPException(status_code=400, detail=dup_chk["message"])

    # 2. Enforce Stock shortage guard (BIKPM1 STKPM1='Y' -> BIKIM1)
    stk_chk = db.execute(text("""
        SELECT TRIM(pt1."PRDPT1") AS item_code
        FROM iszdta."BIKPT1" pt1
        INNER JOIN iszdta."BIKPM1" p ON TRIM(p."ITNPM1") = TRIM(pt1."PRDPT1")
        INNER JOIN iszdta."BIKIM1" im
            ON TRIM(im."CMPIM1") = TRIM(pt1."CMPPT1")
            AND TRIM(im."ITNIM1") = TRIM(pt1."PRDPT1")
            AND TRIM(COALESCE(im."COLIM1", '')) = TRIM(COALESCE(pt1."COLPT1", ''))
            AND TRIM(COALESCE(im."SERIM1", '')) = TRIM(COALESCE(pt1."SERPT1", ''))
            AND TRIM(COALESCE(im."WHSIM1", '')) = TRIM(COALESCE(NULLIF(TRIM(pt1."TWHPT1"), ''), NULLIF(TRIM(pt1."FWHPT1"), ''), 'W00'))
        WHERE TRIM(pt1."CMPPT1") = :cmp
          AND TRIM(pt1."DCDPT1") = :dcd
          AND pt1."DNOPT1" = :dno
          AND COALESCE(TRIM(p."STKPM1"), 'N') = 'Y'
          AND (
              COALESCE(TRIM(im."STSIM1"), 'A') != 'A'
              OR (COALESCE(pt1."QR1PT1", 0) * GREATEST(1, COALESCE(p."CVTPM1", 1)) + COALESCE(pt1."QR2PT1", 0)) > (COALESCE(im."QT1IM1", 0) * GREATEST(1, COALESCE(p."CVTPM1", 1)) + COALESCE(im."QT2IM1", 0))
          )
        LIMIT 1
    """), {"cmp": cmp_code, "dcd": dcd_code, "dno": receipt_no}).mappings().first()
    if stk_chk is not None:
        raise HTTPException(
            status_code=400,
            detail=f"ไม่สามารถแก้ไขใบรับสินค้า #{str(receipt_no).zfill(6)} ได้ เนื่องจากสต็อกสินค้า {stk_chk['item_code']} ไม่พอคืนกลับ",
        )

    # 3. Enforce Tax filed guard (BIKPV1: VUPPV1='Y' / VPRPV1!=0 / VDNPV1!=0)
    pv_chk = db.execute(text("""
        SELECT 1
        FROM iszdta."BIKPV1"
        WHERE TRIM("CMPPV1") = :cmp
          AND TRIM("VNOPV1") = :vno
          AND ((:rno != '' AND TRIM("RNOPV1") = :rno) OR "RDNPV1" = :dno)
          AND (
              COALESCE(TRIM("VUPPV1"), 'N') = 'Y'
              OR COALESCE("VPRPV1", 0) != 0
              OR COALESCE("VDNPV1", 0) != 0
          )
        LIMIT 1
    """), {"cmp": cmp_code, "vno": old_vno, "rno": old_rno, "dno": receipt_no}).mappings().first()
    if pv_chk is not None:
        raise HTTPException(
            status_code=400,
            detail=f"ไม่สามารถแก้ไขใบรับสินค้า #{str(receipt_no).zfill(6)} ได้ เนื่องจากภาษีซื้อถูกยื่นไปแล้วในระบบบัญชี",
        )

    # Reverse old inventory stock on-hand in BIKIM1 (AS/400 RTNIM1)
    _reverse_im1_for_receipt(
        db=db,
        cmp_val=cmp_code,
        dcd_val=dcd_code,
        rv_num=receipt_no,
    )

    # Clean up old BIKYM1 if vendor or tax invoice changed
    if old_vno != req.vendor_code.strip()[:5] or old_rno != (req.tax_invoice_no or "").strip()[:15]:
        db.execute(text("""
            DELETE FROM iszdta."BIKYM1"
            WHERE TRIM("CMPYM1") = :cmp AND TRIM("VNOYM1") = :vno AND TRIM("DCDYM1") = '602'
              AND ((:rno != '' AND TRIM("DNOYM1") = :rno) OR TRIM(COALESCE(CAST("INVYM1" AS TEXT), '')) IN (:dno_str, :dno_pad))
        """), {"cmp": cmp_code, "vno": old_vno, "rno": old_rno, "dno_str": dno_str, "dno_pad": dno_pad})

    # Delete existing lines in BIKPT1 for this receipt
    db.execute(text("""
        DELETE FROM iszdta."BIKPT1"
        WHERE "DNOPT1" = :receipt_no 
          AND TRIM("CMPPT1") = :cmp 
          AND TRIM("DCDPT1") = :dcd
          AND COALESCE(TRIM("PUPPT1"), 'N') != 'Y'
    """), {
        "receipt_no": receipt_no,
        "cmp": cmp_code,
        "dcd": dcd_code,
    })

    before_vat, vat_val, net_val = _sync_apm140_tables(
        db=db,
        req=req,
        receipt_no=receipt_no,
        rec_date_num=rec_date_num,
        tax_date_num=tax_date_num,
        due_date_num=due_date_num,
    )

    db.commit()

    return {
        "success": True,
        "receipt_no": receipt_no,
        "doc_code": dcd_code,
        "amount_before_vat": before_vat,
        "vat_amount": vat_val,
        "total_amount": net_val,
        "message": f"แก้ไขใบรับสินค้าทั่วไปไม่อ้าง PO เลขที่ #{str(receipt_no).zfill(6)} เรียบร้อยแล้ว",
    }


@router.post("/apm140/receipts/{receipt_no}/cancel")
def cancel_apm140_receipt(
    receipt_no: int,
    company_code: str = Query("99"),
    branch_code: Optional[str] = Query(None),
    doc_code: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """
    Cancel Goods Receipt without PO (AS/400 APM140 F4 Cancel R.V. — R011 / CEL#03).
    Enforces BIKYM1 CHKVAL guard and sets STS = 'I' across BIKPT1, BIKIT1, BIKYM1, and GSKGT1.
    """
    conditions = [
        'pt1."DNOPT1" = :receipt_no',
        "COALESCE(TRIM(pt1.\"PUPPT1\"), 'N') != 'Y'",
    ]
    params: Dict[str, Any] = {"receipt_no": receipt_no}
    if company_code and company_code != "ALL":
        conditions.append('TRIM(pt1."CMPPT1") = :cmp')
        params["cmp"] = company_code.strip()
    if branch_code and branch_code != "ALL":
        conditions.append('TRIM(pt1."BRNPT1") = :brn')
        params["brn"] = branch_code.strip()
    if doc_code and doc_code != "ALL":
        conditions.append('TRIM(pt1."DCDPT1") = :dcd')
        params["dcd"] = doc_code.strip()

    where_clause = " AND ".join(conditions)

    rows = db.execute(text(f"""
        SELECT "STSPT1", TRIM("CMPPT1") AS cmp, TRIM("DCDPT1") AS dcd,
               TRIM("VNOPT1") AS vno, TRIM(COALESCE("RNOPT1", '')) AS rno
        FROM iszdta."BIKPT1" pt1
        WHERE {where_clause}
    """), params).mappings().fetchall()

    if not rows:
        raise HTTPException(status_code=404, detail=f"ไม่พบใบรับสินค้า #{str(receipt_no).zfill(6)}")

    if any(str(r["STSPT1"] or "").strip() == "I" for r in rows):
        raise HTTPException(status_code=400, detail=f"ใบรับสินค้า #{str(receipt_no).zfill(6)} ถูกยกเลิกไปแล้ว")

    first = rows[0]
    cmp_val = first["cmp"]
    dcd_val = first["dcd"]
    vno_val = first["vno"]
    rno_val = first["rno"]
    dno_str = str(receipt_no)
    dno_pad = str(receipt_no).zfill(6)

    # 1. Check BIKYM1 guard (AMTYM1 == BALYM1 == AVBYM1)
    ym_chk = db.execute(text("""
        SELECT COALESCE("AMTYM1", 0.0) AS amt, COALESCE("BALYM1", 0.0) AS bal, COALESCE("AVBYM1", 0.0) AS avb
        FROM iszdta."BIKYM1"
        WHERE TRIM("CMPYM1") = :cmp
          AND TRIM("VNOYM1") = :vno
          AND ((:rno != '' AND TRIM("DNOYM1") = :rno) OR TRIM(COALESCE(CAST("INVYM1" AS TEXT), '')) IN (:dno_str, :dno_pad))
          AND COALESCE(TRIM("STSYM1"), 'A') != 'I'
        ORDER BY "IDTYM1" DESC LIMIT 1
    """), {"cmp": cmp_val, "vno": vno_val, "rno": rno_val, "dno_str": dno_str, "dno_pad": dno_pad}).mappings().first()

    if ym_chk is not None:
        if abs(float(ym_chk["amt"]) - float(ym_chk["bal"])) > 0.01 or abs(float(ym_chk["amt"]) - float(ym_chk["avb"])) > 0.01:
            raise HTTPException(
                status_code=400,
                detail=f"ไม่สามารถยกเลิกใบรับสินค้า #{str(receipt_no).zfill(6)} ได้ เนื่องจากถูกนำไปตั้งเบิกอนุมัติจ่ายหรือตัดจ่ายชำระหนี้แล้ว",
            )

    # 2. Enforce Stock shortage guard (BIKPM1 STKPM1='Y' -> BIKIM1)
    stk_chk = db.execute(text("""
        SELECT TRIM(pt1."PRDPT1") AS item_code
        FROM iszdta."BIKPT1" pt1
        INNER JOIN iszdta."BIKPM1" p ON TRIM(p."ITNPM1") = TRIM(pt1."PRDPT1")
        INNER JOIN iszdta."BIKIM1" im
            ON TRIM(im."CMPIM1") = TRIM(pt1."CMPPT1")
            AND TRIM(im."ITNIM1") = TRIM(pt1."PRDPT1")
            AND TRIM(COALESCE(im."COLIM1", '')) = TRIM(COALESCE(pt1."COLPT1", ''))
            AND TRIM(COALESCE(im."SERIM1", '')) = TRIM(COALESCE(pt1."SERPT1", ''))
            AND TRIM(COALESCE(im."WHSIM1", '')) = TRIM(COALESCE(NULLIF(TRIM(pt1."TWHPT1"), ''), NULLIF(TRIM(pt1."FWHPT1"), ''), 'W00'))
        WHERE TRIM(pt1."CMPPT1") = :cmp
          AND TRIM(pt1."DCDPT1") = :dcd
          AND pt1."DNOPT1" = :dno
          AND COALESCE(TRIM(p."STKPM1"), 'N') = 'Y'
          AND (
              COALESCE(TRIM(im."STSIM1"), 'A') != 'A'
              OR (COALESCE(pt1."QR1PT1", 0) * GREATEST(1, COALESCE(p."CVTPM1", 1)) + COALESCE(pt1."QR2PT1", 0)) > (COALESCE(im."QT1IM1", 0) * GREATEST(1, COALESCE(p."CVTPM1", 1)) + COALESCE(im."QT2IM1", 0))
          )
        LIMIT 1
    """), {"cmp": cmp_val, "dcd": dcd_val, "dno": receipt_no}).mappings().first()
    if stk_chk is not None:
        raise HTTPException(
            status_code=400,
            detail=f"ไม่สามารถยกเลิกใบรับสินค้า #{str(receipt_no).zfill(6)} ได้ เนื่องจากสต็อกสินค้า {stk_chk['item_code']} ไม่พอคืนกลับ",
        )

    # 3. Enforce Tax filed guard (BIKPV1: VUPPV1='Y' / VPRPV1!=0 / VDNPV1!=0)
    pv_chk = db.execute(text("""
        SELECT 1
        FROM iszdta."BIKPV1"
        WHERE TRIM("CMPPV1") = :cmp
          AND TRIM("VNOPV1") = :vno
          AND ((:rno != '' AND TRIM("RNOPV1") = :rno) OR "RDNPV1" = :dno)
          AND (
              COALESCE(TRIM("VUPPV1"), 'N') = 'Y'
              OR COALESCE("VPRPV1", 0) != 0
              OR COALESCE("VDNPV1", 0) != 0
          )
        LIMIT 1
    """), {"cmp": cmp_val, "vno": vno_val, "rno": rno_val, "dno": receipt_no}).mappings().first()
    if pv_chk is not None:
        raise HTTPException(
            status_code=400,
            detail=f"ไม่สามารถยกเลิกใบรับสินค้า #{str(receipt_no).zfill(6)} ได้ เนื่องจากภาษีซื้อถูกยื่นไปแล้วในระบบบัญชี",
        )

    # Reverse inventory stock on-hand in BIKIM1 (AS/400 RTNIM1)
    _reverse_im1_for_receipt(
        db=db,
        cmp_val=cmp_val,
        dcd_val=dcd_val,
        rv_num=receipt_no,
    )

    # 1. Cancel BIKPT1
    db.execute(text(f"""
        UPDATE iszdta."BIKPT1" pt1
        SET "STSPT1" = 'I'
        WHERE {where_clause}
    """), params)

    # 2. Cancel BIKIM2, BIKIM4 & BIKIT1
    db.execute(text("""
        UPDATE iszdta."BIKIM2"
        SET "STSIM2" = 'I'
        WHERE TRIM("CMPIM2") = :cmp AND TRIM("DCDIM2") = :dcd AND "DNOIM2" = :dno
    """), {"cmp": cmp_val, "dcd": dcd_val, "dno": receipt_no})

    db.execute(text("""
        UPDATE iszdta."BIKIM4"
        SET "STSIM4" = 'I'
        WHERE TRIM("CMPIM4") = :cmp AND TRIM("DCDIM4") = :dcd AND "DNOIM4" = :dno
    """), {"cmp": cmp_val, "dcd": dcd_val, "dno": receipt_no})

    db.execute(text("""
        UPDATE iszdta."BIKIT1"
        SET "STSIT1" = 'I'
        WHERE TRIM("CMPIT1") = :cmp AND TRIM("DCDIT1") = :dcd AND "DNOIT1" = :dno
    """), {"cmp": cmp_val, "dcd": dcd_val, "dno": receipt_no})

    # 3. Reverse vendor monthly summary in BIKYM3 (AS/400 APM140 line 9079: MINYM3 SUB WVAT MINYM3)
    pt1_totals = db.execute(text("""
        SELECT COALESCE(SUM("AT1PT1" + "AT2PT1"), 0) AS subtotal,
               COALESCE(MAX("VPCPT1"), 7) AS vat_pct,
               MAX(TRIM(COALESCE("VATPT1", 'Y'))) AS vat_flag,
               MAX(TRIM("DEPPT1")) AS dept
        FROM iszdta."BIKPT1"
        WHERE TRIM("CMPPT1") = :cmp AND "DNOPT1" = :dno AND TRIM("DCDPT1") = :dcd
    """), {"cmp": cmp_val, "dno": receipt_no, "dcd": dcd_val}).mappings().first()

    if pt1_totals and float(pt1_totals["subtotal"]) > 0:
        subtotal = float(pt1_totals["subtotal"])
        vat_pct = float(pt1_totals["vat_pct"] or 7)
        vat_flg = (pt1_totals["vat_flag"] or "Y").strip().upper()
        total_inv = round(subtotal, 2) if vat_flg in ("I", "N") else round(subtotal * (1 + vat_pct / 100.0), 2)
        dept_code = (pt1_totals["dept"] or "01").strip()
        dept_cmp = f"{dept_code[:2]}{cmp_val[:2]}"
        db.execute(text("""
            UPDATE iszdta."BIKYM3"
            SET "MINYM3" = GREATEST(0, COALESCE("MINYM3", 0) - :total_amt)
            WHERE TRIM("VNOYM3") = :vno
              AND (
                  TRIM("ACCYM3") = :dept_cmp
                  OR (TRIM("CNOYM3") = :cmp AND TRIM("DEPYM3") = :dept)
              )
        """), {
            "total_amt": total_inv,
            "vno": vno_val,
            "dept_cmp": dept_cmp,
            "cmp": cmp_val[:2],
            "dept": dept_code[:2],
        })

    # Delete / Clear BIKYM1 (AS/400 line 9039: DELETE RYM1)
    db.execute(text("""
        DELETE FROM iszdta."BIKYM1"
        WHERE TRIM("CMPYM1") = :cmp AND TRIM("VNOYM1") = :vno
          AND ((:rno != '' AND TRIM("DNOYM1") = :rno) OR TRIM(COALESCE(CAST("INVYM1" AS TEXT), '')) IN (:dno_str, :dno_pad))
    """), {"cmp": cmp_val, "vno": vno_val, "rno": rno_val, "dno_str": dno_str, "dno_pad": dno_pad})

    # Delete / Clear BIKPV1 (AS/400 line 9065: DELETE RPV1)
    gl_dcd = "405" if dcd_val == "611" else "404"
    db.execute(text("""
        DELETE FROM iszdta."BIKPV1"
        WHERE TRIM("CMPPV1") = :cmp
          AND TRIM(COALESCE("RDCPV1", '')) = :gl_dcd
          AND ("RDNPV1" = :dno OR (:rno != '' AND TRIM("VNOPV1") = :vno AND TRIM("RNOPV1") = :rno))
    """), {"cmp": cmp_val, "gl_dcd": gl_dcd, "dno": receipt_no, "vno": vno_val, "rno": rno_val})

    # 4. Cancel GSKGT1 & GSKGMM
    db.execute(text("""
        UPDATE iszdta."GSKGT1"
        SET "STSGT1" = 'I'
        WHERE TRIM("CMPGT1") = :cmp AND TRIM("DCDGT1") = :dcd AND "DNOGT1" = :dno
    """), {"cmp": cmp_val, "dcd": gl_dcd, "dno": receipt_no})

    db.execute(text("""
        UPDATE iszdta."GSKGMM"
        SET "STSGMM" = 'I'
        WHERE TRIM("CMPGMM") = :cmp AND TRIM("DCDGMM") = :dcd AND "DNOGMM" = :dno
    """), {"cmp": cmp_val, "dcd": gl_dcd, "dno": receipt_no})

    db.commit()

    return {
        "success": True,
        "receipt_no": receipt_no,
        "new_status": "I",
        "message": f"ยกเลิกใบรับสินค้าทั่วไป #{str(receipt_no).zfill(6)} เรียบร้อยแล้ว (สถานะเปลี่ยนเป็น ยกเลิก)",
    }


# ─── APM135: Online Select P/O - Issue R.V.(Car into Warehouse GD1) ───────────
# Blueprint: IBM AS/400 PURSRC (APM135S, APM135)
# Tables: iszdta."BIKOT3" (Car Orders), iszdta."BIKOM4" (Receipts), iszdta."BIKVM1", iszdta."BIKPM1"

class APM135ReceiveCarRequest(BaseModel):
    po_no: int
    seq_no: int = 1
    receipt_date: str  # DD/MM/YY or YYMMDD
    delivery_no: Optional[str] = ""
    delivery_date: Optional[str] = ""
    warehouse_code: str = "GD1"
    department_code: str = "01"
    notes: Optional[str] = ""


@router.get("/apm135/car-orders")
def list_apm135_car_orders(
    warehouse: str = Query("ALL", description="Target warehouse e.g. GD1 or ALL"),
    receipt_status: str = Query("ALL", description="ALL, PENDING, or RECEIVED"),
    vendor_code: Optional[str] = Query(None),
    company_code: str = Query("99"),
    branch_code: Optional[str] = Query("00"),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Car Purchase Orders from iszdta."BIKOT3" joined with BIKVM1, BIKPM1, and BIKOM4
    for APM135: Online Select P/O - Issue R.V.(Car)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if company_code and company_code != "ALL":
        conditions.append('TRIM(ot3."CMPOT3") = :cmp')
        params["cmp"] = company_code.strip()

    if branch_code and branch_code != "ALL":
        conditions.append('TRIM(ot3."BRNOT3") = :brn')
        params["brn"] = branch_code.strip()

    if warehouse and warehouse != "ALL":
        conditions.append('TRIM(ot3."TWHOT3") = :whs')
        params["whs"] = warehouse.strip()

    if vendor_code and vendor_code != "ALL":
        conditions.append('TRIM(ot3."VNOOT3") = :vno')
        params["vno"] = vendor_code.strip()

    if receipt_status == "PENDING":
        conditions.append('(m4."DNOOM4" IS NULL AND (ot3."RECOT3" IS NULL OR TRIM(ot3."RECOT3") NOT IN (\'Y\', \'R\')))')
    elif receipt_status == "RECEIVED":
        conditions.append('(m4."DNOOM4" IS NOT NULL OR TRIM(ot3."RECOT3") IN (\'Y\', \'R\'))')

    if date_from:
        d_from_int = parse_date_to_yymmdd(date_from)
        if d_from_int:
            conditions.append('ot3."ODTOT3" >= :d_from')
            params["d_from"] = d_from_int

    if date_to:
        d_to_int = parse_date_to_yymmdd(date_to)
        if d_to_int:
            conditions.append('ot3."ODTOT3" <= :d_to')
            params["d_to"] = d_to_int

    if search:
        s = f"%{search.strip().lower()}%"
        conditions.append("""(
            LOWER(CAST(ot3."ORDOT3" AS TEXT)) LIKE :search OR
            LOWER(TRIM(ot3."SEROT3")) LIKE :search OR
            LOWER(TRIM(ot3."STYOT3")) LIKE :search OR
            LOWER(TRIM(ot3."PRDOT3")) LIKE :search OR
            LOWER(TRIM(COALESCE(p."TN1PM1", ''))) LIKE :search OR
            LOWER(TRIM(ot3."VNOOT3")) LIKE :search OR
            LOWER(TRIM(COALESCE(v."TNMVM1", ''))) LIKE :search
        )""")
        params["search"] = s

    where_clause = " AND ".join(conditions)

    # 1. Total counts and aggregations
    sql_summary = text(f"""
        SELECT 
            COUNT(*) as total_cars,
            COALESCE(SUM(ot3."UC1OT3"), 0) as total_value,
            COUNT(CASE WHEN m4."DNOOM4" IS NULL AND (ot3."RECOT3" IS NULL OR TRIM(ot3."RECOT3") NOT IN ('Y', 'R')) THEN 1 END) as pending_cars,
            COUNT(CASE WHEN m4."DNOOM4" IS NOT NULL OR TRIM(ot3."RECOT3") IN ('Y', 'R') THEN 1 END) as received_cars
        FROM iszdta."BIKOT3" ot3
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(ot3."VNOOT3") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(ot3."PRDOT3") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKOM4" m4 ON m4."RDCOM4" = '501' AND m4."RDNOM4" = ot3."ORDOT3" AND m4."RSEOM4" = ot3."SEQOT3"
        WHERE {where_clause}
    """)
    summary_row = db.execute(sql_summary, params).mappings().fetchone()
    total_cars = int(summary_row["total_cars"]) if summary_row else 0
    total_value = float(summary_row["total_value"] if summary_row else 0)
    pending_cars = int(summary_row["pending_cars"]) if summary_row else 0
    received_cars = int(summary_row["received_cars"]) if summary_row else 0

    # 2. Main data query
    sql_data = text(f"""
        SELECT 
            ot3."STSOT3" as status,
            ot3."YAROT3" as fiscal_year,
            TRIM(ot3."CMPOT3") as company_code,
            TRIM(ot3."BRNOT3") as branch_code,
            TRIM(ot3."DEPOT3") as department_code,
            ot3."ORDOT3" as po_no,
            ot3."SEQOT3" as seq_no,
            ot3."ODTOT3" as po_date,
            TRIM(ot3."VNOOT3") as vendor_code,
            TRIM(COALESCE(v."TNMVM1", '')) as vendor_name,
            TRIM(ot3."SEROT3") as chassis_no,
            TRIM(ot3."PRDOT3") as model_code,
            TRIM(COALESCE(p."TN1PM1", p."ITNPM1", '')) as model_name,
            TRIM(ot3."COLOT3") as color_code,
            TRIM(ot3."STYOT3") as engine_no,
            TRIM(ot3."TWHOT3") as warehouse_code,
            COALESCE(ot3."QO1OT3", 1) as ordered_qty,
            COALESCE(ot3."QR1OT3", 0) as received_qty,
            COALESCE(ot3."UC1OT3", 0) as unit_cost,
            TRIM(COALESCE(ot3."LCOT3", '')) as invoice_ref,
            TRIM(COALESCE(ot3."RECOT3", '')) as receipt_flag,
            ot3."RDTOT3" as receipt_date,
            m4."DNOOM4" as receipt_no,
            m4."DODOM4" as actual_receipt_date
        FROM iszdta."BIKOT3" ot3
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(ot3."VNOOT3") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(ot3."PRDOT3") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKOM4" m4 ON m4."RDCOM4" = '501' AND m4."RDNOM4" = ot3."ORDOT3" AND m4."RSEOM4" = ot3."SEQOT3"
        WHERE {where_clause}
        ORDER BY 
            (CASE WHEN m4."DNOOM4" IS NULL THEN 0 ELSE 1 END) ASC,
            ot3."ODTOT3" DESC, 
            ot3."ORDOT3" DESC, 
            ot3."SEQOT3" ASC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql_data, params).mappings().fetchall()
    items = []

    for r in rows:
        row_dict = dict(r)
        is_rec = bool(row_dict.get("receipt_no") or row_dict.get("receipt_flag") in ("Y", "R"))
        row_dict["is_received"] = is_rec
        row_dict["receipt_status_label"] = "รับเข้า GD1 แล้ว" if is_rec else "ค้างรับเข้า GD1"
        row_dict["po_date_formatted"] = format_as400_date_2digit(row_dict.get("po_date"))
        row_dict["receipt_date_formatted"] = format_as400_date_2digit(row_dict.get("actual_receipt_date") or row_dict.get("receipt_date"))
        row_dict["unit_cost"] = float(row_dict.get("unit_cost") or 0)
        row_dict["ordered_qty"] = int(row_dict.get("ordered_qty") or 1)
        row_dict["received_qty"] = int(row_dict.get("received_qty") or 0)
        items.append(row_dict)

    return {
        "success": True,
        "total_cars": total_cars,
        "total_value": total_value,
        "pending_cars": pending_cars,
        "received_cars": received_cars,
        "items": items,
        "limit": limit,
        "offset": offset,
    }


@router.get("/apm135/car-orders/{po_no}/{seq_no}")
def get_apm135_car_order_detail(
    po_no: int,
    seq_no: int = 1,
    db: Session = Depends(get_db),
):
    """
    Get single car order detail by PO No and Sequence for APM135
    """
    sql = text("""
        SELECT 
            ot3."STSOT3" as status,
            ot3."YAROT3" as fiscal_year,
            TRIM(ot3."CMPOT3") as company_code,
            TRIM(ot3."BRNOT3") as branch_code,
            TRIM(ot3."DEPOT3") as department_code,
            ot3."ORDOT3" as po_no,
            ot3."SEQOT3" as seq_no,
            ot3."ODTOT3" as po_date,
            TRIM(ot3."VNOOT3") as vendor_code,
            TRIM(COALESCE(v."TNMVM1", '')) as vendor_name,
            TRIM(ot3."SEROT3") as chassis_no,
            TRIM(ot3."PRDOT3") as model_code,
            TRIM(COALESCE(p."TN1PM1", p."ITNPM1", '')) as model_name,
            TRIM(ot3."COLOT3") as color_code,
            TRIM(ot3."STYOT3") as engine_no,
            TRIM(ot3."TWHOT3") as warehouse_code,
            COALESCE(ot3."QO1OT3", 1) as ordered_qty,
            COALESCE(ot3."QR1OT3", 0) as received_qty,
            COALESCE(ot3."UC1OT3", 0) as unit_cost,
            TRIM(COALESCE(ot3."LCOT3", '')) as invoice_ref,
            TRIM(COALESCE(ot3."RECOT3", '')) as receipt_flag,
            ot3."RDTOT3" as receipt_date,
            m4."DNOOM4" as receipt_no,
            m4."DODOM4" as actual_receipt_date,
            TRIM(COALESCE(m4."RNOOM4", '')) as delivery_no,
            m4."DDTOM4" as delivery_date,
            TRIM(COALESCE(m4."DEPOM4", '')) as receiving_dept,
            TRIM(COALESCE(m4."NTEOM4", '')) as notes
        FROM iszdta."BIKOT3" ot3
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(ot3."VNOOT3") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(ot3."PRDOT3") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKOM4" m4 ON m4."RDCOM4" = '501' AND m4."RDNOM4" = ot3."ORDOT3" AND m4."RSEOM4" = ot3."SEQOT3"
        WHERE ot3."ORDOT3" = :po_no AND ot3."SEQOT3" = :seq_no
    """)
    row = db.execute(sql, {"po_no": po_no, "seq_no": seq_no}).mappings().fetchone()
    if not row:
        raise HTTPException(status_code=404, detail=f"ไม่พบข้อมูลรถยนต์ตาม PO #{po_no} ลำดับ {seq_no}")

    res = dict(row)
    is_rec = bool(res.get("receipt_no") or res.get("receipt_flag") in ("Y", "R"))
    res["is_received"] = is_rec
    res["po_date_formatted"] = format_as400_date_2digit(res.get("po_date"))
    res["receipt_date_formatted"] = format_as400_date_2digit(res.get("actual_receipt_date") or res.get("receipt_date"))
    res["delivery_date_formatted"] = format_as400_date_2digit(res.get("delivery_date")) if res.get("delivery_date") else ""
    res["unit_cost"] = float(res.get("unit_cost") or 0)
    return {"success": True, "car": res}


@router.post("/apm135/receive-car")
def receive_car_into_gd1(
    req: APM135ReceiveCarRequest,
    db: Session = Depends(get_db),
):
    """
    Process Goods Receipt for Car into Warehouse GD1 (AS/400 APM135 SCRN03 / BIKOM4)
    """
    # 1. Check order
    sql_check = text("""
        SELECT * FROM iszdta."BIKOT3"
        WHERE "ORDOT3" = :po_no AND "SEQOT3" = :seq_no
    """)
    order = db.execute(sql_check, {"po_no": req.po_no, "seq_no": req.seq_no}).mappings().fetchone()
    if not order:
        raise HTTPException(status_code=404, detail=f"ไม่พบรายการสั่งซื้อ PO #{req.po_no} ลำดับ {req.seq_no}")

    receipt_date_int = parse_date_to_yymmdd(req.receipt_date)
    if not receipt_date_int:
        receipt_date_int = int(datetime.now().strftime("%y%m%d"))

    delivery_date_int = parse_date_to_yymmdd(req.delivery_date) if req.delivery_date else receipt_date_int

    # 2. Generate next receipt voucher number DNOOM4 for doc code 611 (Car Receipt)
    sql_max = text("""
        SELECT COALESCE(MAX("DNOOM4"), 10000) as max_dno
        FROM iszdta."BIKOM4"
        WHERE "DCDOM4" = '611'
    """)
    max_dno = db.execute(sql_max).scalar() or 10000
    next_receipt_no = int(max_dno) + 1

    chassis_no = (order["SEROT3"] or "").strip()
    model_code = (order["PRDOT3"] or "").strip()
    color_code = (order["COLOT3"] or "").strip()
    vendor_code = (order["VNOOT3"] or "").strip()
    unit_cost = float(order["UC1OT3"] or 0)
    company_code = (order["CMPOT3"] or "99").strip()
    branch_code = (order["BRNOT3"] or "00").strip()
    department_code = (req.department_code or order["DEPOT3"] or "01").strip()
    warehouse_code = (req.warehouse_code or "GD1").strip()

    # 3. Insert receipt line into iszdta."BIKOM4"
    sql_insert_m4 = text("""
        INSERT INTO iszdta."BIKOM4" (
            "STSOM4", "YAROM4", "CMPOM4", "BRNOM4", "DCDOM4", "DNOOM4", "SEQOM4",
            "DODOM4", "DEPOM4", "RCDOM4", "RNOOM4", "RSQOM4", "SEROM4", "VNOOM4",
            "PRDOM4", "COLOM4", "QO1OM4", "QR1OM4", "UC1OM4", "AC1OM4", "TWHOM4",
            "RDCOM4", "RDNOM4", "RSEOM4", "RDTOM4", "DDTOM4", "USROM4", "NTEOM4"
        ) VALUES (
            'A', 26, :cmp, :brn, '611', :receipt_no, 1,
            :dod, :dep, '501', :delivery_no, 1, :ser, :vno,
            :prd, :col, 1, 1, :uc1, :ac1, :twh,
            '501', :po_no, :seq_no, :podt, :ddt, 'ADMIN', :nte
        )
    """)
    db.execute(sql_insert_m4, {
        "cmp": company_code,
        "brn": branch_code,
        "receipt_no": next_receipt_no,
        "dod": receipt_date_int,
        "dep": department_code,
        "delivery_no": (req.delivery_no or str(req.po_no))[:15],
        "ser": chassis_no[:20],
        "vno": vendor_code[:5],
        "prd": model_code[:20],
        "col": color_code[:4],
        "uc1": unit_cost,
        "ac1": unit_cost,
        "twh": warehouse_code[:3],
        "po_no": req.po_no,
        "seq_no": req.seq_no,
        "podt": int(order["ODTOT3"] or receipt_date_int),
        "ddt": delivery_date_int,
        "nte": (req.notes or "").strip()[:25],
    })

    # 4. Update iszdta."BIKOT3" received status
    sql_update_ot3 = text("""
        UPDATE iszdta."BIKOT3"
        SET "QR1OT3" = 1,
            "RECOT3" = 'Y',
            "RDTOT3" = :rdt,
            "TWHOT3" = :twh
        WHERE "ORDOT3" = :po_no AND "SEQOT3" = :seq_no
    """)
    db.execute(sql_update_ot3, {
        "rdt": receipt_date_int,
        "twh": warehouse_code[:3],
        "po_no": req.po_no,
        "seq_no": req.seq_no,
    })

    # 5. Also update iszdta."BIKOM3" received quantity
    sql_update_om3 = text("""
        UPDATE iszdta."BIKOM3"
        SET "QR1OM3" = COALESCE("QR1OM3", 0) + 1
        WHERE "ORDOT3" = :po_no AND "SEQOT3" = :seq_no
    """)
    db.execute(sql_update_om3, {
        "po_no": req.po_no,
        "seq_no": req.seq_no,
    })

    db.commit()

    return {
        "success": True,
        "receipt_no": next_receipt_no,
        "chassis_no": chassis_no,
        "warehouse": warehouse_code,
        "message": f"รับรถยนต์เลขตัวถัง {chassis_no} เข้าโกดัง {warehouse_code} เรียบร้อยแล้ว (ใบรับเลขที่ #{next_receipt_no})"
    }


# ==============================================================================
# APM136: เลือกใบสั่งซื้อประเภทค่าพ่นกันสนิม/ค่าล้างรถ (Issue R.V. Other)
# IBM AS/400 Blueprint: DSPF APM136S / RPG APM136
# Real DB: iszdta."BIKOM3" (DCDOM3='502'), iszdta."BIKOM4" (DCDOM4='614')
# ==============================================================================

class APM136ReceiveExpenseRequest(BaseModel):
    po_no: int
    seq_no: int = 1
    receipt_date: str  # DD/MM/YY or YYMMDD
    invoice_no: Optional[str] = ""
    invoice_date: Optional[str] = ""
    invoice_amount: Optional[float] = 0.0
    vat_amount: Optional[float] = 0.0
    warehouse_code: Optional[str] = "GD1"
    department_code: Optional[str] = "01"
    company_code: Optional[str] = "99"
    branch_code: Optional[str] = "00"
    notes: Optional[str] = ""


@router.get("/apm136/orders")
def list_apm136_orders(
    expense_type: str = Query("ALL", description="ALL, 1 (Rust Proofing), 2 (Car Wash), OTHER"),
    receipt_status: str = Query("ALL", description="ALL, PENDING, or RECEIVED"),
    doc_status: str = Query("ALL", description="ALL, A (Active), or I (Cancelled)"),
    rv_status: str = Query("ALL", description="ALL, EDITABLE, or LOCKED"),
    vendor_code: Optional[str] = Query(None),
    company_code: str = Query("99"),
    branch_code: Optional[str] = Query("00"),
    department_code: Optional[str] = Query("ALL"),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Special Expense Purchase Orders (DCDOM3 = '502') from iszdta."BIKOM3"
    joined with BIKOT3 (chassis/engine), BIKVM1 (vendor), BIKPM1 (product), and BIKOM4 (receipt 614)
    for APM136: Online Select P/O - Issue R.V.(Other - Rust Proofing / Car Wash)
    """
    conditions = ["m3.\"DCDOM3\" = '502'"]
    params: Dict[str, Any] = {}

    if company_code and company_code != "ALL":
        conditions.append('TRIM(m3."CMPOM3") = :cmp')
        params["cmp"] = company_code.strip()

    if branch_code and branch_code != "ALL":
        conditions.append('TRIM(m3."BRNOM3") = :brn')
        params["brn"] = branch_code.strip()

    if department_code and department_code != "ALL":
        conditions.append('TRIM(COALESCE(m4."DEPOM4", m3."DEPOM3")) = :dep')
        params["dep"] = department_code.strip()

    if vendor_code and vendor_code.strip():
        conditions.append('TRIM(m3."VNOOM3") = :vno')
        params["vno"] = vendor_code.strip()

    if expense_type == "1":
        conditions.append('TRIM(COALESCE(ot3."PRDOT3", m3."PRDOM3", \'\')) IN (\'CP105001\', \'CP105004\')')
    elif expense_type == "2":
        conditions.append('TRIM(COALESCE(ot3."PRDOT3", m3."PRDOM3", \'\')) IN (\'CP120015\', \'CP109829\')')
    elif expense_type == "OTHER":
        conditions.append('TRIM(COALESCE(ot3."PRDOT3", m3."PRDOM3", \'\')) NOT IN (\'CP105001\', \'CP105004\', \'CP120015\', \'CP109829\')')

    if receipt_status == "PENDING":
        conditions.append('m4."DNOOM4" IS NULL AND (m3."RECOM3" IS NULL OR TRIM(m3."RECOM3") != \'R\')')
    elif receipt_status == "RECEIVED":
        conditions.append('m4."DNOOM4" IS NOT NULL AND COALESCE(TRIM(m4."STSOM4"), \'A\') NOT IN (\'I\', \'C\')')
    elif receipt_status == "CANCELLED":
        conditions.append('m4."DNOOM4" IS NOT NULL AND COALESCE(TRIM(m4."STSOM4"), \'\') IN (\'I\', \'C\')')

    if date_from:
        d_from_num = parse_dmy_to_yymmdd(date_from)
        if d_from_num > 0:
            conditions.append('COALESCE(m4."DODOM4", m3."ODTOM3") >= :d_from')
            params["d_from"] = d_from_num

    if date_to:
        d_to_num = parse_dmy_to_yymmdd(date_to)
        if d_to_num > 0:
            conditions.append('COALESCE(m4."DODOM4", m3."ODTOM3") <= :d_to')
            params["d_to"] = d_to_num

    if search:
        s = f"%{search.strip()}%"
        conditions.append("""
            (CAST(m3."ORDOM3" AS TEXT) ILIKE :s
             OR TRIM(ot3."SEROT3") ILIKE :s
             OR TRIM(ot3."STYOT3") ILIKE :s
             OR TRIM(m3."VNOOM3") ILIKE :s
             OR TRIM(v."TNMVM1") ILIKE :s
             OR TRIM(COALESCE(ot3."PRDOT3", m3."PRDOM3", '')) ILIKE :s
             OR TRIM(COALESCE(p."TN1PM1", '')) ILIKE :s
             OR CAST(m4."DNOOM4" AS TEXT) ILIKE :s
             OR TRIM(m4."RNOOM4") ILIKE :s)
        """)
        params["s"] = s

    where_clause = " AND ".join(conditions)

    cte_query = f"""
        WITH base AS (
            SELECT 
                COALESCE(m4."STSOM4", m3."STSOM3", 'A') as status,
                TRIM(COALESCE(m4."CMPOM4", m3."CMPOM3")) as company_code,
                TRIM(COALESCE(m4."BRNOM4", m3."BRNOM3")) as branch_code,
                TRIM(COALESCE(m4."DEPOM4", m3."DEPOM3")) as department_code,
                TRIM(m3."DCDOM3") as po_doc_code,
                m3."ORDOM3" as po_no,
                m3."SEQOM3" as seq_no,
                m3."ODTOM3" as po_date,
                TRIM(COALESCE(m4."VNOOM4", m3."VNOOM3")) as vendor_code,
                TRIM(COALESCE(v."TNMVM1", '')) as vendor_name,
                TRIM(COALESCE(m4."SEROM4", ot3."SEROT3", m3."SEROM3", '')) as chassis_no,
                TRIM(COALESCE(m4."PRDOM4", ot3."PRDOT3", m3."PRDOM3", '')) as product_code,
                TRIM(COALESCE(p."TN1PM1", '')) as product_name,
                TRIM(COALESCE(ot3."STYOT3", '')) as engine_no,
                TRIM(COALESCE(m4."TWHOM4", m3."TWHOM3", 'GD1')) as warehouse_code,
                COALESCE(m3."QO1OM3", 1) as ordered_qty,
                COALESCE(m4."QR1OM4", m3."QR1OM3", 0) as received_qty,
                COALESCE(m4."UC1OM4", m3."UC1OM3", 0) as unit_cost,
                TRIM(COALESCE(m3."RECOM3", '')) as receipt_flag,
                m4."DNOOM4" as receipt_no,
                m4."DODOM4" as actual_receipt_date,
                TRIM(COALESCE(m4."RNOOM4", '')) as invoice_no
            FROM iszdta."BIKOM3" m3
            LEFT JOIN iszdta."BIKOT3" ot3 ON ot3."ORDOT3" = m3."ORDOM3" AND ot3."SEQOT3" = m3."SEQOM3" AND TRIM(ot3."VNOOT3") = TRIM(m3."VNOOM3")
            LEFT JOIN iszdta."BIKVM1" v ON TRIM(m3."VNOOM3") = TRIM(v."VNOVM1")
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(COALESCE(ot3."PRDOT3", m3."PRDOM3", '')) = TRIM(p."ITNPM1")
            LEFT JOIN iszdta."BIKOM4" m4 ON m4."RDCOM4" = m3."DCDOM3" AND m4."RDNOM4" = m3."ORDOM3" AND m4."RSEOM4" = m3."SEQOM3" AND TRIM(m4."CMPOM4") = TRIM(m3."CMPOM3") AND TRIM(m4."BRNOM4") = TRIM(m3."BRNOM3") AND m4."DCDOM4" = '614'
            WHERE {where_clause}
        ),
        grouped AS (
            SELECT 
                CASE WHEN 'I' = ANY(ARRAY_AGG(status)) THEN 'I' ELSE 'A' END as status,
                company_code,
                branch_code,
                department_code,
                MAX(po_doc_code) as po_doc_code,
                MIN(po_no) as po_no,
                MIN(seq_no) as seq_no,
                MAX(po_date) as po_date,
                vendor_code,
                MAX(vendor_name) as vendor_name,
                MAX(chassis_no) as chassis_no,
                MAX(product_code) as product_code,
                MAX(product_name) as product_name,
                MAX(engine_no) as engine_no,
                MAX(warehouse_code) as warehouse_code,
                SUM(ordered_qty) as ordered_qty,
                SUM(received_qty) as received_qty,
                SUM(unit_cost) as unit_cost,
                MAX(receipt_flag) as receipt_flag,
                receipt_no,
                MAX(actual_receipt_date) as actual_receipt_date,
                MAX(invoice_no) as invoice_no,
                COUNT(*) as item_count
            FROM base
            GROUP BY 
                company_code,
                branch_code,
                department_code,
                vendor_code,
                receipt_no,
                CASE WHEN receipt_no IS NULL THEN po_no ELSE NULL END,
                CASE WHEN receipt_no IS NULL THEN seq_no ELSE NULL END
        )
    """

    sql_summary = text(f"""
        {cte_query}
        SELECT 
            COUNT(*) as total_orders,
            COALESCE(SUM(unit_cost), 0) as total_amount,
            COUNT(CASE WHEN receipt_no IS NOT NULL OR receipt_flag = 'R' THEN 1 END) as received_count,
            COUNT(CASE WHEN receipt_no IS NULL AND (receipt_flag IS NULL OR receipt_flag != 'R') THEN 1 END) as pending_count,
            COALESCE(SUM(CASE WHEN receipt_no IS NOT NULL OR receipt_flag = 'R' THEN unit_cost ELSE 0 END), 0) as received_amount,
            COALESCE(SUM(CASE WHEN receipt_no IS NULL AND (receipt_flag IS NULL OR receipt_flag != 'R') THEN unit_cost ELSE 0 END), 0) as pending_amount
        FROM grouped
    """)
    sum_row = db.execute(sql_summary, params).mappings().fetchone()
    summary = dict(sum_row) if sum_row else {}

    sql_data = text(f"""
        {cte_query}
        SELECT 
            status,
            company_code,
            branch_code,
            department_code,
            po_doc_code,
            po_no,
            seq_no,
            po_date,
            vendor_code,
            vendor_name,
            chassis_no,
            product_code,
            product_name,
            engine_no,
            warehouse_code,
            ordered_qty,
            received_qty,
            unit_cost,
            receipt_flag,
            receipt_no,
            actual_receipt_date,
            invoice_no,
            item_count
        FROM grouped
        ORDER BY 
            COALESCE(actual_receipt_date, po_date) DESC,
            receipt_no DESC,
            po_no DESC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql_data, {**params, "limit": limit, "offset": offset}).mappings().fetchall()

    # Batch-check A/P lock (BIKYM1) and Purchase Tax lock (BIKPV1) for issued receipts
    receipt_nos = list({int(r["receipt_no"]) for r in rows if r.get("receipt_no")})
    locked_pv1_set = set()
    locked_ym1_pairs = set()
    if receipt_nos:
        pv1_locked = db.execute(text("""
            SELECT DISTINCT "RDNPV1" AS rdn
            FROM iszdta."BIKPV1"
            WHERE "RDNPV1" = ANY(:rdns)
              AND COALESCE(TRIM("STSPV1"), 'A') != 'I'
              AND TRIM(COALESCE("VUPPV1", 'N')) = 'Y'
        """), {"rdns": receipt_nos}).fetchall()
        locked_pv1_set = {int(x[0]) for x in pv1_locked if x[0] is not None}

        inv_nos = list({(r.get("invoice_no") or "").strip() for r in rows if r.get("receipt_no") and (r.get("invoice_no") or "").strip()})
        if inv_nos:
            ym1_locked = db.execute(text("""
                SELECT DISTINCT TRIM("CMPYM1"), TRIM("VNOYM1"), TRIM("DNOYM1")
                FROM iszdta."BIKYM1"
                WHERE TRIM("DNOYM1") = ANY(:invs)
                  AND COALESCE(TRIM("STSYM1"), 'A') != 'I'
                  AND COALESCE("AMTYM1", 0) > 0
                  AND (ABS(COALESCE("AMTYM1", 0) - COALESCE("BALYM1", 0)) > 0.01
                       OR ABS(COALESCE("AMTYM1", 0) - COALESCE("AVBYM1", 0)) > 0.01)
            """), {"invs": inv_nos}).fetchall()
            locked_ym1_pairs = {(x[0], x[1], x[2]) for x in ym1_locked}

    items = []
    for r in rows:
        item = dict(r)
        is_rec = bool(item.get("receipt_no") or item.get("receipt_flag") == "R")
        item["is_received"] = is_rec
        item["po_date_formatted"] = format_as400_date_2digit(item.get("po_date"))
        item["receipt_date_formatted"] = format_as400_date_2digit(item.get("actual_receipt_date")) if item.get("actual_receipt_date") else "-"
        item["unit_cost"] = float(item.get("unit_cost") or 0)
        item["total_amount"] = float(item.get("unit_cost") or 0) * (1 if item.get("receipt_no") else float(item.get("ordered_qty") or 1))
        item["item_count"] = int(item.get("item_count") or 1)

        # Determine editability & lock status (matches reprint_apm136_receipt)
        st = (item.get("status") or "A").strip()
        rno_int = int(item["receipt_no"]) if item.get("receipt_no") else None
        cmp_v = (item.get("company_code") or "").strip()
        vno_v = (item.get("vendor_code") or "").strip()
        inv_v = (item.get("invoice_no") or "").strip()

        is_editable = (st == "A")
        is_cancellable = (st == "A" and rno_int is not None)
        lock_reason = ""
        if st != "A":
            lock_reason = "เอกสารถูกยกเลิกแล้ว"
        elif rno_int is not None:
            if (cmp_v, vno_v, inv_v) in locked_ym1_pairs:
                is_editable = False
                is_cancellable = False
                lock_reason = "ตั้งเบิกอนุมัติจ่ายหรือตัดจ่ายชำระหนี้แล้ว"
            elif rno_int in locked_pv1_set:
                is_editable = False
                is_cancellable = False
                lock_reason = "ยื่นภาษีซื้อแล้ว"

        item["is_editable"] = is_editable
        item["is_cancellable"] = is_cancellable
        item["lock_reason"] = lock_reason

        # Apply doc_status & rv_status filters
        if doc_status in ("A", "I") and st != doc_status:
            continue
        if rv_status == "EDITABLE" and not is_editable:
            continue
        if rv_status == "LOCKED" and is_editable:
            continue

        # Expense category display
        vno = item.get("vendor_code") or ""
        prd = item.get("product_code") or ""
        if vno == "74194" or prd in ("CP105001", "CP105004"):
            item["expense_category"] = "ค่าพ่นกันสนิม"
        elif vno == "74284" or prd in ("CP120015", "CP109829"):
            item["expense_category"] = "ค่าล้างรถ"
        else:
            item["expense_category"] = "ค่าใช้จ่าย/อุปกรณ์พิเศษ"

        items.append(item)

    filtered_total = len(items)
    filtered_received_cnt = sum(1 for x in items if x["is_received"])
    filtered_pending_cnt = filtered_total - filtered_received_cnt
    filtered_total_amt = round(sum(x["unit_cost"] for x in items), 2)
    filtered_received_amt = round(sum(x["unit_cost"] for x in items if x["is_received"]), 2)
    filtered_pending_amt = round(sum(x["unit_cost"] for x in items if not x["is_received"]), 2)

    return {
        "success": True,
        "total": filtered_total,
        "summary": {
            "total_orders": filtered_total,
            "pending_count": filtered_pending_cnt,
            "received_count": filtered_received_cnt,
            "total_amount": filtered_total_amt,
            "pending_amount": filtered_pending_amt,
            "received_amount": filtered_received_amt,
        },
        "orders": items,
        "limit": limit,
        "offset": offset,
    }


@router.get("/apm136/orders/{po_no}/{seq_no}")
def get_apm136_order_detail(
    po_no: int,
    seq_no: int = 1,
    db: Session = Depends(get_db),
):
    sql = text("""
        SELECT 
            COALESCE(m3."STSOM3", 'A') as status,
            TRIM(m3."CMPOM3") as company_code,
            TRIM(m3."BRNOM3") as branch_code,
            TRIM(m3."DEPOM3") as department_code,
            TRIM(m3."DCDOM3") as po_doc_code,
            m3."ORDOM3" as po_no,
            m3."SEQOM3" as seq_no,
            m3."ODTOM3" as po_date,
            TRIM(m3."VNOOM3") as vendor_code,
            TRIM(COALESCE(v."TNMVM1", '')) as vendor_name,
            TRIM(COALESCE(ot3."SEROT3", m3."SEROM3", '')) as chassis_no,
            TRIM(COALESCE(ot3."PRDOT3", m3."PRDOM3", '')) as product_code,
            TRIM(COALESCE(p."TN1PM1", '')) as product_name,
            TRIM(COALESCE(ot3."STYOT3", '')) as engine_no,
            TRIM(COALESCE(m3."TWHOM3", 'GD1')) as warehouse_code,
            COALESCE(m3."QO1OM3", 1) as ordered_qty,
            COALESCE(m3."QR1OM3", 0) as received_qty,
            COALESCE(m3."UC1OM3", 0) as unit_cost,
            TRIM(COALESCE(m3."RECOM3", '')) as receipt_flag,
            m4."DNOOM4" as receipt_no,
            m4."DODOM4" as actual_receipt_date,
            TRIM(COALESCE(m4."RNOOM4", '')) as invoice_no,
            m4."DDTOM4" as invoice_date
        FROM iszdta."BIKOM3" m3
        LEFT JOIN iszdta."BIKOT3" ot3 ON ot3."ORDOT3" = m3."ORDOM3" AND ot3."SEQOT3" = m3."SEQOM3" AND TRIM(ot3."VNOOT3") = TRIM(m3."VNOOM3")
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(m3."VNOOM3") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(COALESCE(ot3."PRDOT3", m3."PRDOM3", '')) = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKOM4" m4 ON m4."RDCOM4" = m3."DCDOM3" AND m4."RDNOM4" = m3."ORDOM3" AND m4."RSEOM4" = m3."SEQOM3" AND m4."CMPOM4" = m3."CMPOM3" AND m4."BRNOM4" = m3."BRNOM3" AND m4."DCDOM4" = '614'
        WHERE m3."DCDOM3" = '502' AND m3."ORDOM3" = :po_no AND m3."SEQOM3" = :seq_no
    """)
    row = db.execute(sql, {"po_no": po_no, "seq_no": seq_no}).mappings().fetchone()
    if not row:
        raise HTTPException(status_code=404, detail=f"ไม่พบข้อมูลใบสั่งซื้อ #{po_no} ลำดับ {seq_no}")

    res = dict(row)
    is_rec = bool(res.get("receipt_no") or res.get("receipt_flag") == "R")
    res["is_received"] = is_rec
    res["po_date_formatted"] = format_as400_date_2digit(res.get("po_date"))
    res["receipt_date_formatted"] = format_as400_date_2digit(res.get("actual_receipt_date")) if res.get("actual_receipt_date") else "-"
    res["invoice_date_formatted"] = format_as400_date_2digit(res.get("invoice_date")) if res.get("invoice_date") else "-"
    res["unit_cost"] = float(res.get("unit_cost") or 0)
    res["total_amount"] = float(res.get("unit_cost") or 0) * float(res.get("ordered_qty") or 1)
    return {"success": True, "order": res}


@router.post("/apm136/receive")
def receive_expense_order(
    req: APM136ReceiveExpenseRequest,
    db: Session = Depends(get_db),
):
    """
    Process Goods Receipt for Special Expense / Rust Proofing / Car Wash (AS/400 APM136 SCRN03 / BIKOM4 doc code 614)
    Delegates to issue_apm136_rv for full 14-table persistence and BIKNB1 running number.
    """
    sql_check = text("""
        SELECT m3.*, ot3."SEROT3", ot3."PRDOT3" as ot3_prd
        FROM iszdta."BIKOM3" m3
        LEFT JOIN iszdta."BIKOT3" ot3 ON ot3."ORDOT3" = m3."ORDOM3" AND ot3."SEQOT3" = m3."SEQOM3" AND TRIM(ot3."VNOOT3") = TRIM(m3."VNOOM3")
        WHERE m3."DCDOM3" = '502' AND m3."ORDOM3" = :po_no AND m3."SEQOM3" = :seq_no
    """)
    order = db.execute(sql_check, {"po_no": req.po_no, "seq_no": req.seq_no}).mappings().fetchone()
    if not order:
        raise HTTPException(status_code=404, detail=f"ไม่พบรายการสั่งซื้อ PO #{req.po_no} ลำดับ {req.seq_no}")

    chassis_no = (order.get("SEROT3") or order.get("SEROM3") or "").strip()
    prd_code = (order.get("ot3_prd") or order.get("PRDOM3") or "CP105001").strip()
    vendor_code = (order.get("VNOOM3") or "74194").strip()
    unit_cost = float(order.get("UC1OM3") or 0)
    company_code = (order.get("CMPOM3") or req.company_code or "99").strip()
    branch_code = (order.get("BRNOM3") or req.branch_code or "00").strip()
    department_code = (req.department_code or order.get("DEPOM3") or "01").strip()

    rv_res = issue_apm136_rv(
        APM136IssueRvRequest(
            company_code=company_code,
            branch_code=branch_code,
            department_code=department_code,
            service_type="2" if vendor_code == "74284" else "1",
            vendor_code=vendor_code,
            invoice_no=(req.invoice_no or str(req.po_no))[:15],
            invoice_date=req.invoice_date or req.receipt_date,
            invoice_amount=unit_cost,
            vat_amount=round(unit_cost * 0.07, 2),
            receipt_no=0,
            receipt_date=req.receipt_date,
            items=[
                APM136IssueRvItem(
                    po_no=req.po_no,
                    seq_no=req.seq_no,
                    product_code=prd_code,
                    chassis_no=chassis_no,
                    unit_cost=unit_cost,
                    whs=(req.warehouse_code or "W00")[:3],
                    doc_code="502",
                    po_date=int(order.get("ODTOM3") or 0),
                )
            ],
        ),
        db=db,
    )
    return {
        "success": True,
        "receipt_no": rv_res["receipt_no"],
        "po_no": req.po_no,
        "vendor_code": vendor_code,
        "chassis_no": chassis_no,
        "message": rv_res["message"],
    }


# ─── APM136 AS/400 Direct Workflow Endpoints (Images 2-5) ─────────────

class APM136IssueRvItem(BaseModel):
    po_no: int
    seq_no: int = 1
    product_code: Optional[str] = ""
    chassis_no: str = ""
    engine_no: Optional[str] = ""
    unit_cost: float
    whs: Optional[str] = "W00"
    doc_code: Optional[str] = "502"
    po_date: Optional[int] = None
    note: Optional[str] = ""


class APM136IssueRvRequest(BaseModel):
    company_code: str = "99"
    branch_code: str = "00"
    department_code: Optional[str] = "01"
    dept_code: Optional[str] = None
    service_type: str = "1"
    vendor_code: str = "74194"
    invoice_no: str
    invoice_date: str  # DD/MM/YY
    invoice_amount: float = 0.0
    vat_amount: float = 0.0
    receipt_no: int = 0
    receipt_date: str  # DD/MM/YY
    due_date: Optional[str] = None
    credit_term: Optional[int] = 30
    vat_type: Optional[str] = "2"
    vat_flag: Optional[str] = "Y"
    notes: Optional[str] = ""
    period_gl: Optional[str] = None
    items: Optional[List[APM136IssueRvItem]] = None
    selected_orders: Optional[List[APM136IssueRvItem]] = None
    gl_entries: Optional[List[Dict[str, Any]]] = None


@router.get("/apm136/next-receipt-no")
def get_apm136_next_receipt_no(
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    month: int = Query(11),
    year: int = Query(26),
    receipt_date: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """
    Retrieve Next Receipt No for Document Code 614 from iszdta."BIKNB1"
    AS/400 Blueprint: lines 743-750 in APM136.src (KNB1 CHAIN RNB1 / NB1(WI) + 1)
    Strictly uses _get_next_nb1_number (Rule 28 — no SELECT MAX + 1).
    """
    dt_str = receipt_date if receipt_date else f"01/{month:02d}/{year:02d}"
    next_val, _, _, _ = _get_next_nb1_number(db, company_code.strip(), branch_code.strip(), "614", dt_str)
    return {"success": True, "next_receipt_no": next_val}


@router.get("/apm136/subfile-orders")
def get_apm136_subfile_orders(
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    dept_code: str = Query("01"),
    service_type: str = Query("1"),
    vendor_code: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """
    Subfile of P/O orders available for R.V. issue (AS/400 APM136 CTL03 / SFL03)
    Matches pending POs in BIKOM3 (DCDOM3 = '502') that have not been received in an active BIKOM4 (DCDOM4 = '614').
    """
    eff_vendor = vendor_code.strip() if vendor_code and vendor_code.strip() else ("74194" if service_type == "1" else "74284")

    where_clauses = [
        "m3.\"DCDOM3\" IN ('502', '503')",
        "COALESCE(TRIM(m3.\"STSOM3\"), 'A') != 'I'",
        "TRIM(m3.\"CMPOM3\") = :cmp",
        "TRIM(m3.\"BRNOM3\") = :brn",
        "m4.\"DNOOM4\" IS NULL",
        "(m3.\"RECOM3\" IS NULL OR TRIM(m3.\"RECOM3\") != 'R')",
        "COALESCE(m3.\"UC1OM3\", 0) > 0",
    ]
    params: Dict[str, Any] = {
        "cmp": company_code.strip(),
        "brn": branch_code.strip(),
        "vno": eff_vendor,
    }

    # AS/400 APM136 RPG lines 713-729 & 959-963:
    # PROD# / PROD#1 filtering strictly per Service Type & Branch:
    # Service Type 1 (พ่นกันสนิม):
    #   - Branch '00' -> 'CP105001' only
    #   - Branch '01' -> 'CP105004' only
    #   - Other branches -> 'CP105001' or 'CP105004'
    # Service Type 2 (ล้างรถ):
    #   - 'CP120015' and 'CP109829'
    clean_brn = branch_code.strip()
    if service_type == "1":
        if clean_brn == "00":
            where_clauses.append("TRIM(COALESCE(ot3.\"PRDOT3\", m3.\"PRDOM3\", '')) = 'CP105001'")
        elif clean_brn == "01":
            where_clauses.append("TRIM(COALESCE(ot3.\"PRDOT3\", m3.\"PRDOM3\", '')) = 'CP105004'")
        else:
            where_clauses.append("TRIM(COALESCE(ot3.\"PRDOT3\", m3.\"PRDOM3\", '')) IN ('CP105001', 'CP105004')")
    elif service_type == "2":
        where_clauses.append("TRIM(COALESCE(ot3.\"PRDOT3\", m3.\"PRDOM3\", '')) IN ('CP120015', 'CP109829')")
    else:
        where_clauses.append("TRIM(m3.\"VNOOM3\") = :vno")

    where_sql = " AND ".join(where_clauses)

    sql = text(f"""
        SELECT 
            m3."ORDOM3" as po_no,
            m3."SEQOM3" as seq_no,
            TRIM(m3."DCDOM3") as doc_code,
            m3."ODTOM3" as po_date,
            TRIM(COALESCE(NULLIF(TRIM(ot3."PRDOT3"), ''), NULLIF(TRIM(m3."PRDOM3"), ''), 'CP105001')) as product_code,
            TRIM(COALESCE(p."TN1PM1", '')) as product_name,
            TRIM(COALESCE(NULLIF(TRIM(ot3."SEROT3"), ''), NULLIF(TRIM(m3."SEROM3"), ''), '')) as chassis_no,
            TRIM(COALESCE(sty."SNOSTY", ot3."STYOT3", m3."STYOM3", '')) as engine_no,
            COALESCE(m3."QO1OM3", 1) as ordered_qty,
            COALESCE(m3."QR1OM3", m3."QO1OM3", 1) as remaining_qty,
            COALESCE(m3."UC1OM3", 0) as unit_cost,
            TRIM(COALESCE(m3."TWHOM3", 'W00')) as whs,
            TRIM(m3."VNOOM3") as vendor_code,
            TRIM(COALESCE(v."TNMVM1", '')) as vendor_name
        FROM iszdta."BIKOM3" m3
        LEFT JOIN iszdta."BIKOT3" ot3 ON ot3."ORDOT3" = m3."ORDOM3" AND ot3."SEQOT3" = m3."SEQOM3" AND TRIM(ot3."VNOOT3") = TRIM(m3."VNOOM3")
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(COALESCE(NULLIF(TRIM(ot3."PRDOT3"), ''), NULLIF(TRIM(m3."PRDOM3"), ''), 'CP105001')) = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKSTY" sty ON TRIM(sty."SERSTY") = TRIM(COALESCE(NULLIF(TRIM(ot3."SEROT3"), ''), NULLIF(TRIM(m3."SEROM3"), ''), ''))
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(m3."VNOOM3") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKOM4" m4 ON m4."RDCOM4" = m3."DCDOM3"
                                       AND m4."RDNOM4" = m3."ORDOM3" 
                                       AND m4."RSEOM4" = m3."SEQOM3" 
                                       AND TRIM(m4."CMPOM4") = TRIM(m3."CMPOM3")
                                       AND TRIM(m4."BRNOM4") = TRIM(m3."BRNOM3")
                                       AND m4."DCDOM4" = '614'
                                       AND COALESCE(TRIM(m4."STSOM4"), 'A') NOT IN ('I', 'C')
        WHERE {where_sql}
        ORDER BY m3."ODTOM3" DESC, m3."ORDOM3" DESC, m3."SEQOM3" ASC
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    orders = []
    for r in rows:
        po_int = int(r["po_no"])
        po_date_int = int(r["po_date"]) if r["po_date"] else 0
        po_date_disp = format_as400_date_2digit(po_date_int)

        orders.append({
            "po_no": po_int,
            "seq_no": int(r["seq_no"]),
            "doc_code": r["doc_code"] or "502",
            "po_no_display": f"{po_int:06d}",
            "po_date": po_date_int,
            "po_date_formatted": po_date_disp,
            "product_code": r["product_code"],
            "product_name": r["product_name"] or "",
            "chassis_no": r["chassis_no"],
            "engine_no": r["engine_no"] or "",
            "ordered_qty": float(r["ordered_qty"] or 1),
            "remaining_qty": float(r["remaining_qty"] or 1),
            "unit_cost": float(r["unit_cost"]),
            "whs": r["whs"],
            "vendor_code": r["vendor_code"],
            "vendor_name": r["vendor_name"],
        })

    return {"success": True, "orders": orders, "count": len(orders)}


def _lookup_apm136_gl_accounts(
    db: Session,
    cmp_val: str,
    brn_val: str,
    vno_val: str,
    prd_val: str,
    vte_val: str,
) -> Dict[str, Any]:
    """
    Look up exact G/L accounts for APM136 from GSKPM3 (SCHACT), BIKCDE ('AV'), GSKVM2, and GSKAC1.
    ACCPM3 (7 chars): AGP(1) ASG(1) ATP(2) ARN(3)
    """
    exp_agp, exp_asg, exp_atp, exp_arn = "9", "3", "12", "50"
    exp_name = "ของแถมรถใหม่-จากร้านนอก"

    clean_cmp = (cmp_val or "99").strip()
    clean_vno = (vno_val or "").strip()
    clean_prd = (prd_val or "").strip()

    try:
        # 1. Look up expense account from GSKPM3 (AS/400 SCHACT subroutine)
        pm3_row = db.execute(text("""
            SELECT TRIM("ACCPM3") AS acc
            FROM iszdta."GSKPM3"
            WHERE TRIM("CMPPM3") = :cmp
              AND :vno BETWEEN TRIM("FVNPM3") AND TRIM("TVNPM3")
              AND :prd BETWEEN TRIM("FTNPM3") AND TRIM("TTNPM3")
            ORDER BY "LVLPM3" ASC
            LIMIT 1
        """), {"cmp": clean_cmp, "vno": clean_vno, "prd": clean_prd}).mappings().first()

        if not pm3_row or not pm3_row.get("acc"):
            # Fallback without vendor filter
            pm3_row = db.execute(text("""
                SELECT TRIM("ACCPM3") AS acc
                FROM iszdta."GSKPM3"
                WHERE TRIM("CMPPM3") = :cmp
                  AND :prd BETWEEN TRIM("FTNPM3") AND TRIM("TTNPM3")
                ORDER BY "LVLPM3" ASC
                LIMIT 1
            """), {"cmp": clean_cmp, "prd": clean_prd}).mappings().first()

        if pm3_row and pm3_row.get("acc"):
            acc = str(pm3_row["acc"]).strip()
            if len(acc) >= 6:
                exp_agp = acc[0:1]
                exp_asg = acc[1:2]
                exp_atp = acc[2:4]
                exp_arn = acc[4:7]
            elif len(acc) >= 4:
                exp_agp = acc[0:1]
                exp_asg = acc[1:2]
                exp_atp = acc[2:4]
                exp_arn = acc[4:] or "50"
    except Exception as e:
        logger.warning(f"Error querying GSKPM3: {e}")

    try:
        exp_ac1 = db.execute(text("""
            SELECT TRIM(COALESCE("TNMAC1", '')) AS tnm
            FROM iszdta."GSKAC1"
            WHERE TRIM("CMPAC1") = :cmp AND TRIM("AGPAC1") = :agp AND TRIM("ASGAC1") = :asg
              AND TRIM("ATPAC1") = :atp AND TRIM("ARNAC1") LIKE :arn_prefix
            ORDER BY "ARNAC1" ASC
            LIMIT 1
        """), {"cmp": clean_cmp, "agp": exp_agp, "asg": exp_asg, "atp": exp_atp, "arn_prefix": f"{exp_arn.strip()}%"}).mappings().first()
        if exp_ac1 and exp_ac1.get("tnm"):
            exp_name = str(exp_ac1["tnm"]).strip()[:40]
    except Exception as e:
        logger.warning(f"Error querying GSKAC1 for expense: {e}")

    # 2. VAT account
    if str(vte_val or "2").strip() in ("2", "0"):
        vat_agp, vat_asg, vat_atp, vat_arn = "0", "9", "30", "00"
        vat_name = "ภาษีมูลค่าเพิ่ม-ซื้อที่ยังไม่ครบกำหนด"
    else:
        vat_agp, vat_asg, vat_atp, vat_arn = "5", "4", "10", "00"
        vat_name = "ภาษีซื้อ"

    # 3. A/P account from GSKVM2
    ap_agp, ap_asg, ap_atp, ap_arn = "5", "3", "56", "00"
    ap_name = "เจ้าหนี้อื่น ๆ-ค่าใช้จ่ายในการขาย"
    try:
        vm2_row = db.execute(text("""
            SELECT TRIM("ACCVM2") AS acc
            FROM iszdta."GSKVM2"
            WHERE TRIM("CMPVM2") = :cmp
              AND :vno BETWEEN TRIM("FVDVM2") AND TRIM("TVDVM2")
            ORDER BY "LVLVM2" ASC
            LIMIT 1
        """), {"cmp": clean_cmp, "vno": clean_vno}).mappings().first()

        if vm2_row and vm2_row.get("acc"):
            acc = str(vm2_row["acc"]).strip()
            if len(acc) >= 6:
                ap_agp = acc[0:1]
                ap_asg = acc[1:2]
                ap_atp = acc[2:4]
                ap_arn = acc[4:7]
            elif len(acc) >= 4:
                ap_agp = acc[0:1]
                ap_asg = acc[1:2]
                ap_atp = acc[2:4]
                ap_arn = acc[4:] or "00"
    except Exception as e:
        logger.warning(f"Error querying GSKVM2: {e}")

    try:
        ap_ac1 = db.execute(text("""
            SELECT TRIM(COALESCE("TNMAC1", '')) AS tnm
            FROM iszdta."GSKAC1"
            WHERE TRIM("CMPAC1") = :cmp AND TRIM("AGPAC1") = :agp AND TRIM("ASGAC1") = :asg
              AND TRIM("ATPAC1") = :atp AND TRIM("ARNAC1") LIKE :arn_prefix
            ORDER BY "ARNAC1" ASC
            LIMIT 1
        """), {"cmp": clean_cmp, "agp": ap_agp, "asg": ap_asg, "atp": ap_atp, "arn_prefix": f"{ap_arn.strip()}%"}).mappings().first()
        if ap_ac1 and ap_ac1.get("tnm"):
            ap_name = str(ap_ac1["tnm"]).strip()[:40]
    except Exception as e:
        logger.warning(f"Error querying GSKAC1 for AP: {e}")

    return {
        "exp": {"agp": exp_agp, "asg": exp_asg, "atp": exp_atp, "arn": exp_arn, "code": f"{exp_agp}-{exp_asg}-{exp_atp}-{exp_arn}", "name": exp_name},
        "vat": {"agp": vat_agp, "asg": vat_asg, "atp": vat_atp, "arn": vat_arn, "code": f"{vat_agp}-{vat_asg}-{vat_atp}-{vat_arn}", "name": vat_name},
        "ap": {"agp": ap_agp, "asg": ap_asg, "atp": ap_atp, "arn": ap_arn, "code": f"{ap_agp}-{ap_asg}-{ap_atp}-{ap_arn}", "name": ap_name},
    }


def _sync_apm136_all_tables(
    db: Session,
    cmp_val: str,
    brn_val: str,
    dep_val: str,
    vno_val: str,
    rno_val: str,
    rv_num: int,
    rec_year: int,
    rec_month: int,
    receipt_date_int: int,
    invoice_date_int: int,
    due_date_int: int,
    crt_val: int,
    vat_flag_str: str,
    vte_val: str,
    before_vat: float,
    vat_val: float,
    net_val: float,
    notes_str: str,
    order_items: List[Dict[str, Any]],
    gl_entries: Optional[List[Dict[str, Any]]] = None,
):
    """
    Full 14-table persistence for APM136 per AS/400 APM136.src:
    BIKOM4, BIKOM3, BIKOT3, BIKPT1, BIKIT1, BIKIM1..4, BIKYM1, BIKYM3, BIKPV1, GSKGT1, GSKGMM.
    """
    _reverse_im1_for_receipt(db=db, cmp_val=cmp_val, dcd_val="614", rv_num=rv_num)

    db.execute(text("""
        DELETE FROM iszdta."BIKPT1"
        WHERE TRIM("CMPPT1") = :cmp AND TRIM("DCDPT1") = '614' AND "DNOPT1" = :dno
    """), {"cmp": cmp_val, "dno": rv_num})

    db.execute(text("""
        DELETE FROM iszdta."BIKIM2"
        WHERE TRIM("CMPIM2") = :cmp AND TRIM("DCDIM2") = '614' AND "DNOIM2" = :dno
    """), {"cmp": cmp_val, "dno": rv_num})

    db.execute(text("""
        DELETE FROM iszdta."BIKIM4"
        WHERE TRIM("CMPIM4") = :cmp AND TRIM("DCDIM4") = '614' AND "DNOIM4" = :dno
    """), {"cmp": cmp_val, "dno": rv_num})

    db.execute(text("""
        DELETE FROM iszdta."BIKIT1"
        WHERE TRIM("CMPIT1") = :cmp AND TRIM("DCDIT1") = '614' AND "DNOIT1" = :dno
    """), {"cmp": cmp_val, "dno": rv_num})

    first_prd = (order_items[0].get("product_code") or "CP105001").strip()[:20] if order_items else "CP105001"
    first_ser = (order_items[0].get("chassis_no") or "").strip()[:20] if order_items else ""
    first_po = int(order_items[0].get("po_no") or 0) if order_items else 0
    accts = _lookup_apm136_gl_accounts(db, cmp_val, brn_val, vno_val, first_prd, vte_val)

    sql_ins_pt1 = text("""
        INSERT INTO iszdta."BIKPT1" (
            "STSPT1", "YARPT1", "CMPPT1", "BRNPT1", "DCDPT1", "DNOPT1", "SEQPT1",
            "DODPT1", "DEPPT1", "RCDPT1", "RNOPT1", "RSQPT1", "RDVPT1", "RATPT1",
            "SERPT1", "VNOPT1", "VTPPT1", "AGPPT1", "ASGPT1", "ATPPT1", "ARNPT1",
            "ORTPT1", "SDTPT1", "CRTPT1", "TTPPT1", "RDCPT1", "RDNPT1", "RSEPT1",
            "RDTPT1", "DDTPT1", "SHPPT1", "SBNPT1", "PRDPT1", "COLPT1", "PURPT1",
            "STKPT1", "QTPPT1", "PUPPT1", "QO1PT1", "QO2PT1", "QR1PT1", "QR2PT1",
            "CYTPT1", "CYRPT1", "UC1PT1", "UC2PT1", "AC1PT1", "AC2PT1", "AT1PT1",
            "AT2PT1", "MOVPT1", "FWHPT1", "TWHPT1", "NTEPT1", "VATPT1", "VTEPT1",
            "VPCPT1", "VAMPT1", "PRTPT1", "ABBPT1", "USRPT1"
        ) VALUES (
            'A', :yar, :cmp, :brn, '614', :dno, :seq,
            :dod, :dep, '602', :rno, :seq, :rdv, :rat,
            :ser, :vno, :vtp, :agp, :asg, :atp, :arn,
            'P', :rdv, :crt, 'C', :rdc, :rdn, :rse,
            :rdt, :ddt, :brn, :dep, :prd, '', 'B',
            'B', '1', 'Y', 1, 0, 1, 0,
            'BHT', 1.0, :uc1, 0.0, :ac1, 0.0, :ac1,
            0.0, '11', :whs, :whs, :nte, :vat_flag, :vte,
            7.0, :vam, 'N', 'REV', 'ADMIN'
        )
    """)

    sql_ins_it1 = text("""
        INSERT INTO iszdta."BIKIT1" (
            "STSIT1", "CMPIT1", "BRNIT1", "DCDIT1", "DNOIT1", "SEQIT1",
            "IDTIT1", "RCDIT1", "RNOIT1", "RSQIT1", "RDCIT1", "RDNIT1", "RDSIT1",
            "RDDIT1", "RATIT1", "DEPIT1", "ITNIT1", "COLIT1", "SERIT1", "MOVIT1",
            "DESIT1", "FWHIT1", "TWHIT1", "STKIT1", "QT1IT1", "QT2IT1", "CYTIT1",
            "CYRIT1", "CC1IT1", "CC2IT1", "CT1IT1", "CT2IT1", "AT1IT1", "AT2IT1",
            "UC1IT1", "UC2IT1", "UP1IT1", "UP2IT1", "RORIT1", "ORDIT1", "VNOIT1",
            "VCRIT1", "VATIT1", "VPCIT1", "VAMIT1", "ABBIT1", "LOTIT1"
        ) VALUES (
            'A', :cmp, :brn, '614', :dno, :seq,
            :idt, '602', :dno, :seq, '602', :rno, :seq,
            :rdd, :rat, :dep, :prd, '', :ser, '11',
            :des, :whs, :whs, 'B', 1, 0, 'BHT',
            1.0, :uc1, 0.0, :uc1, 0.0, :uc1, 0.0,
            :uc1, 0.0, 0.0, 0.0, :ord, :ord, :vno,
            :crt, :vat_flag, 7.0, :vam, 'REV', 0
        )
    """)

    for idx, itm in enumerate(order_items, start=1):
        u1 = float(itm.get("unit_cost") or 0.0)
        prd_str = (itm.get("product_code") or "CP105001").strip()[:20]
        ser_str = (itm.get("chassis_no") or "").strip()[:20]
        wh_str = (itm.get("whs") or "W00").strip()[:3]
        po_no_int = int(itm.get("po_no") or 0)
        po_seq_int = int(itm.get("seq_no") or 1)
        po_dt_int = int(itm.get("po_date") or receipt_date_int)
        doc_code_str = (itm.get("doc_code") or "502").strip()[:3]
        item_accts = _lookup_apm136_gl_accounts(db, cmp_val, brn_val, vno_val, prd_str, vte_val)

        db.execute(sql_ins_pt1, {
            "yar": rec_year,
            "cmp": cmp_val,
            "brn": brn_val,
            "dno": rv_num,
            "seq": idx,
            "dod": receipt_date_int,
            "dep": dep_val,
            "rno": rno_val,
            "rdv": invoice_date_int,
            "rat": round(net_val, 2),
            "ser": ser_str,
            "vno": vno_val,
            "vtp": vte_val[:2],
            "agp": item_accts["exp"]["agp"],
            "asg": item_accts["exp"]["asg"],
            "atp": item_accts["exp"]["atp"],
            "arn": item_accts["exp"]["arn"],
            "crt": crt_val,
            "rdc": doc_code_str,
            "rdn": po_no_int,
            "rse": po_seq_int,
            "rdt": po_dt_int,
            "ddt": due_date_int,
            "prd": prd_str,
            "uc1": round(u1, 2),
            "ac1": round(u1, 2),
            "whs": wh_str,
            "nte": notes_str[:25],
            "vat_flag": vat_flag_str,
            "vte": vte_val[:1],
            "vam": round(vat_val, 2),
        })

        db.execute(sql_ins_it1, {
            "cmp": cmp_val,
            "brn": brn_val,
            "dno": rv_num,
            "seq": idx,
            "idt": receipt_date_int,
            "rno": rno_val,
            "rdd": invoice_date_int,
            "rat": round(net_val, 2),
            "dep": dep_val,
            "prd": prd_str,
            "ser": ser_str,
            "des": notes_str[:25],
            "whs": wh_str,
            "uc1": round(u1, 2),
            "ord": str(po_no_int)[:10],
            "vno": vno_val,
            "crt": crt_val,
            "vat_flag": vat_flag_str,
            "vam": round(vat_val, 2),
        })

        pm1_row = db.execute(text("""
            SELECT COALESCE(TRIM("STKPM1"), 'N') AS stk,
                   TRIM(COALESCE("ITCPM1", '')) AS itc,
                   TRIM(COALESCE("BRDPM1", '')) AS brd,
                   TRIM(COALESCE("SRSPM1", '')) AS srs
            FROM iszdta."BIKPM1"
            WHERE TRIM("ITNPM1") = :prd
            LIMIT 1
        """), {"prd": prd_str}).mappings().first()

        if pm1_row and pm1_row["stk"] == "Y":
            _upsert_im1_stock_row(
                db=db,
                cmp_val=cmp_val,
                prd=prd_str,
                col="",
                ser=ser_str,
                wh=wh_str,
                q1=1.0,
                q2=0.0,
                wl1_amt=round(u1, 2),
                wl2_amt=0.0,
                itc=(pm1_row["itc"] or "")[:4],
                brd=(pm1_row["brd"] or "")[:3],
                srs=(pm1_row["srs"] or "")[:3],
                cdt_num=invoice_date_int,
            )

    # Upsert BIKYM1 (UPDYM1)
    dno_str = str(rv_num)
    dno_pad = str(rv_num).zfill(6)
    db.execute(text("""
        DELETE FROM iszdta."BIKYM1"
        WHERE TRIM("CMPYM1") = :cmp
          AND TRIM("DCDYM1") = '602'
          AND (
              TRIM(COALESCE(CAST("INVYM1" AS TEXT), '')) IN (:dno_str, :dno_pad)
              OR (TRIM("VNOYM1") = :vno AND TRIM("DNOYM1") = :dno AND COALESCE(TRIM("STSYM1"), 'A') = 'I')
          )
    """), {"cmp": cmp_val, "vno": vno_val, "dno": rno_val, "dno_str": dno_str, "dno_pad": dno_pad})

    rt3_app_amt = float(db.execute(text("""
        SELECT COALESCE(SUM(COALESCE("AMTRT3", 0) + COALESCE("CATRT3", 0)), 0)
        FROM iszdta."BIKRT3"
        WHERE "DCDRT3" = '171'
          AND COALESCE(TRIM("STSRT3"), 'A') = 'A'
          AND TRIM("CMPRT3") = :cmp
          AND TRIM("VNORT3") = :vno
          AND TRIM("RDNRT3") = :dno
    """), {"cmp": cmp_val, "vno": vno_val, "dno": rno_val}).scalar() or 0.0)

    ym2_paid_amt = float(db.execute(text("""
        SELECT COALESCE(SUM(COALESCE("AMTYM2", 0)), 0)
        FROM iszdta."BIKYM2"
        WHERE "DCDYM2" IN ('171', '253', '254')
          AND COALESCE(TRIM("STSYM2"), 'A') = 'A'
          AND TRIM("CMPYM2") = :cmp
          AND TRIM("VNOYM2") = :vno
          AND TRIM("RDNYM2") = :dno
    """), {"cmp": cmp_val, "vno": vno_val, "dno": rno_val}).scalar() or 0.0)

    amt_val = round(net_val, 2)
    bal_val = round(max(0.0, amt_val - ym2_paid_amt), 2)
    avb_val = round(max(0.0, min(bal_val, amt_val - rt3_app_amt)), 2)

    db.execute(text("""
        INSERT INTO iszdta."BIKYM1" (
            "STSYM1", "YARYM1", "VNOYM1", "CMPYM1", "BRNYM1", "IDTYM1",
            "DCDYM1", "DNOYM1", "SEQYM1", "DEPYM1", "PRTYM1", "PRCYM1",
            "CQPYM1", "CQSYM1", "ATPYM1", "CYTYM1", "CYRYM1",
            "ACYYM1", "BALYM1", "BCYYM1", "AMTYM1", "AVCYM1", "AVBYM1",
            "VTPYM1", "RDTYM1", "CRTYM1", "NTEYM1", "POYM1", "DDTYM1",
            "INVYM1", "ITPYM1", "ABBYM1", "SERYM1"
        ) VALUES (
            'A', :yar, :vno, :cmp, :brn, :idt,
            '602', :dno, 0, :dep, 'N', ' ',
            'N', ' ', 'D', 'BHT', 1.0,
            :amt, :bal, :bal, :amt, :avb, :avb,
            :vtp, :rdt, :crt, :nte, :po, :ddt,
            :inv, '2', 'REV', :ser
        )
    """), {
        "yar": rec_year,
        "vno": vno_val,
        "cmp": cmp_val,
        "brn": brn_val,
        "idt": invoice_date_int,
        "dno": rno_val,
        "dep": dep_val,
        "amt": amt_val,
        "bal": bal_val,
        "avb": avb_val,
        "vtp": vte_val[:2],
        "rdt": receipt_date_int,
        "crt": crt_val,
        "nte": notes_str[:25],
        "po": first_po,
        "ddt": due_date_int,
        "inv": dno_pad,
        "ser": first_ser,
    })

    # Upsert BIKPV1 (UPDPV1) & BIKYM3 (UPDYM3)
    rcd_pv1 = "600" if str(vte_val).strip() in ("2", "0") else "602"
    vte_pv1 = "0" if str(vte_val).strip() in ("2", "0") else "1"
    db.execute(text("""
        DELETE FROM iszdta."BIKPV1"
        WHERE TRIM("CMPPV1") = :cmp
          AND TRIM("BRNPV1") = :brn
          AND "YARPV1" = :yar
          AND TRIM(COALESCE("RDCPV1", '')) = '404'
          AND ("RDNPV1" = :dno OR (TRIM("VNOPV1") = :vno AND TRIM("RNOPV1") = :rno AND COALESCE(TRIM("STSPV1"), 'A') = 'I'))
    """), {"cmp": cmp_val, "brn": brn_val, "yar": rec_year, "dno": rv_num, "vno": vno_val, "rno": rno_val})

    vm1_info = db.execute(text("""
        SELECT TRIM(COALESCE("TNMVM1", '')) AS tnm,
               TRIM(COALESCE("REGVM1", '')) AS reg,
               TRIM(COALESCE("AREVM1", '')) AS are
        FROM iszdta."BIKVM1"
        WHERE TRIM("VNOVM1") = :vno
        LIMIT 1
    """), {"vno": vno_val}).mappings().first()
    vendor_name_str = (vm1_info["tnm"] if vm1_info else "")[:40]
    reg_pv1 = (vm1_info["reg"] if vm1_info else "")[:1]
    are_pv1 = (vm1_info["are"] if vm1_info else "")[:1]

    db.execute(text("""
        INSERT INTO iszdta."BIKPV1" (
            "STSPV1", "YARPV1", "CMPPV1", "BRNPV1", "DEPPV1",
            "RCDPV1", "RNOPV1", "RSQPV1", "RDVPV1", "SERPV1",
            "VNOPV1", "REGPV1", "AREPV1", "SUBPV1", "AMPPV1",
            "VTPPV1", "AGPPV1", "ASGPV1", "ATPPV1", "ARNPV1",
            "TNMPV1", "ORTPV1", "CPSPV1", "SDTPV1", "CRTPV1",
            "TTPPV1", "RDCPV1", "RDNPV1", "RSEPV1", "RDTPV1",
            "DDTPV1", "SHPPV1", "SBNPV1", "PRDPV1", "COLPV1",
            "CYTPV1", "CYRPV1", "AC1PV1", "AC2PV1", "AT1PV1",
            "AT2PV1", "VATPV1", "VTEPV1", "VPCPV1", "VAMPV1",
            "VDNPV1", "VUPPV1", "VTMPV1", "PRTPV1", "ABBPV1",
            "VPRPV1"
        ) VALUES (
            'A', :yar, :cmp, :brn, :dep,
            :rcd, :rno, 1, :rdv, :ser,
            :vno, :reg, :are, ' ', ' ',
            :vte, :agp, :asg, :atp, :arn,
            :tnm, 'P', ' ', :rdv, :crt,
            'C', '404', :dno, 1, :rdt,
            :ddt, :brn, :dep, :prd, '',
            'BHT', 1.0, :bvat, 0.0, :bvat,
            0.0, :vat_flag, :vte, 7.0, :vam,
            0, 'N', 0, 'N', 'REV',
            0
        )
    """), {
        "yar": rec_year,
        "cmp": cmp_val,
        "brn": brn_val,
        "dep": dep_val,
        "rcd": rcd_pv1,
        "rno": rno_val,
        "rdv": invoice_date_int,
        "ser": first_ser,
        "vno": vno_val,
        "reg": reg_pv1,
        "are": are_pv1,
        "vte": vte_pv1,
        "agp": accts["exp"]["agp"],
        "asg": accts["exp"]["asg"],
        "atp": accts["exp"]["atp"],
        "arn": accts["exp"]["arn"],
        "tnm": accts["exp"]["name"],
        "crt": crt_val,
        "dno": rv_num,
        "rdt": receipt_date_int,
        "ddt": due_date_int,
        "prd": first_prd,
        "bvat": round(before_vat, 2),
        "vat_flag": vat_flag_str,
        "vam": round(vat_val, 2),
    })

    ym3_exists = db.execute(text("""
        SELECT 1 FROM iszdta."BIKYM3" WHERE TRIM("VNOYM3") = :vno LIMIT 1
    """), {"vno": vno_val}).first()
    if ym3_exists:
        db.execute(text("""
            UPDATE iszdta."BIKYM3"
            SET "MINYM3" = COALESCE("MINYM3", 0) + :amt
            WHERE TRIM("VNOYM3") = :vno
        """), {"vno": vno_val, "amt": round(net_val, 2)})
    else:
        acc_val = f"{cmp_val[:2]}{dep_val[:2]}"[:4]
        db.execute(text("""
            INSERT INTO iszdta."BIKYM3" ("STSYM3", "VNOYM3", "CNOYM3", "ACCYM3", "DEPYM3", "MINYM3")
            VALUES ('A', :vno, :vno, :acc, :dep, :amt)
        """), {"vno": vno_val, "acc": acc_val, "dep": dep_val[:2], "amt": round(net_val, 2)})

    # Upsert GSKGT1 & GSKGMM (UPDGT1..UPDGT4 in Book '404')
    db.execute(text("""
        DELETE FROM iszdta."GSKGT1"
        WHERE TRIM("CMPGT1") = :cmp AND TRIM("DCDGT1") = '404' AND "DNOGT1" = :dno
    """), {"cmp": cmp_val, "dno": rv_num})

    pfx = f"{brn_val}{dep_val}"[:6]
    chassis_or_item = (first_ser if first_ser else first_prd)[:10]
    nar = f"INV.{rno_val[:15]:<15},{chassis_or_item:<10},{(vendor_name_str or vno_val)[:20]}"[:60]

    entries_to_save = []
    if gl_entries and len(gl_entries) > 0:
        for idx, entry in enumerate(gl_entries, start=1):
            acc_raw = (entry.get("account_code") or "0-0-00-00").replace(" ", "").split("-")
            agp = acc_raw[0][:1] if len(acc_raw) > 0 else "0"
            asg = acc_raw[1][:1] if len(acc_raw) > 1 else "0"
            atp = acc_raw[2][:2] if len(acc_raw) > 2 else "00"
            arn = acc_raw[3][:3] if len(acc_raw) > 3 else "00"
            deb = float(entry.get("debit") or 0.0)
            crd = float(entry.get("credit") or 0.0)
            dcr = "D" if deb > 0 else "C"
            amt = deb if deb > 0 else crd
            acc_str = entry.get("account_code") or ""
            is_vat = "Y" if ("5-4-10-00" in acc_str or "0-9-30-00" in acc_str) else "N"
            epfx = (entry.get("prefix_code") or pfx).replace("-", "").strip()[:6]
            enar = (entry.get("description") or nar)[:60]
            entries_to_save.append({
                "seq": idx, "agp": agp, "asg": asg, "atp": atp, "arn": arn,
                "dcr": dcr, "amt": amt, "vat": is_vat, "pfx": epfx, "nar": enar,
            })
    else:
        entries_to_save.append({
            "seq": 1,
            "agp": accts["exp"]["agp"],
            "asg": accts["exp"]["asg"],
            "atp": accts["exp"]["atp"],
            "arn": accts["exp"]["arn"],
            "dcr": "D",
            "amt": round(before_vat, 2),
            "vat": "N",
            "pfx": pfx,
            "nar": nar,
        })
        if vat_val > 0:
            entries_to_save.append({
                "seq": 2,
                "agp": accts["vat"]["agp"],
                "asg": accts["vat"]["asg"],
                "atp": accts["vat"]["atp"],
                "arn": accts["vat"]["arn"],
                "dcr": "D",
                "amt": round(vat_val, 2),
                "vat": "Y",
                "pfx": f"{brn_val}01"[:6],
                "nar": nar,
            })
            entries_to_save.append({
                "seq": 3,
                "agp": accts["ap"]["agp"],
                "asg": accts["ap"]["asg"],
                "atp": accts["ap"]["atp"],
                "arn": accts["ap"]["arn"],
                "dcr": "C",
                "amt": round(net_val, 2),
                "vat": "N",
                "pfx": f"{brn_val}00"[:6],
                "nar": nar,
            })
        else:
            entries_to_save.append({
                "seq": 2,
                "agp": accts["ap"]["agp"],
                "asg": accts["ap"]["asg"],
                "atp": accts["ap"]["atp"],
                "arn": accts["ap"]["arn"],
                "dcr": "C",
                "amt": round(net_val, 2),
                "vat": "N",
                "pfx": f"{brn_val}00"[:6],
                "nar": nar,
            })

    today_num = int(datetime.now().strftime("%y%m%d"))
    time_num = int(datetime.now().strftime("%H%M%S"))
    sql_ins_gt1 = text("""
        INSERT INTO iszdta."GSKGT1" (
            "STSGT1", "YARGT1", "CMPGT1", "BRNGT1", "PRDGT1",
            "DCDGT1", "DNOGT1", "SEQGT1", "BATGT1", "DDTGT1",
            "NARGT1", "RVCGT1", "RCDGT1", "RNOGT1", "RSQGT1",
            "RDTGT1", "PFXGT1", "AGPGT1", "ASGGT1", "ATPGT1",
            "ARNGT1", "DCRGT1", "AMTGT1", "CHQGT1", "BNOGT1",
            "VATGT1", "LNKGT1", "USRGT1", "UDTGT1", "TIMGT1"
        ) VALUES (
            'A', :yar, :cmp, :brn, :prd,
            '404', :dno, :seq, :bat, :ddt,
            :nar, :rvc, '602', :rno, :seq,
            :rdt, :pfx, :agp, :asg, :atp,
            :arn, :dcr, :amt, ' ', 0,
            :vat, :lnk, 'ADMIN', :udt, :tim
        )
    """)
    for entry in entries_to_save:
        db.execute(sql_ins_gt1, {
            "yar": rec_year,
            "cmp": cmp_val,
            "brn": brn_val,
            "prd": rec_month,
            "dno": rv_num,
            "seq": entry["seq"],
            "bat": round(net_val, 2),
            "ddt": receipt_date_int,
            "nar": entry["nar"],
            "rvc": vno_val,
            "rno": rno_val,
            "rdt": receipt_date_int,
            "pfx": entry["pfx"],
            "agp": entry["agp"],
            "asg": entry["asg"],
            "atp": entry["atp"],
            "arn": entry["arn"],
            "dcr": entry["dcr"],
            "amt": round(entry["amt"], 2),
            "vat": entry["vat"],
            "lnk": "1" if entry["vat"] == "Y" else "N",
            "udt": today_num,
            "tim": time_num,
        })

    _insert_gmm_mirror_entries(
        db=db,
        cmp_val=cmp_val,
        brn_val=brn_val,
        year_val=rec_year,
        month_val=rec_month,
        gl_dcd="404",
        rv_num=rv_num,
        net_val=net_val,
        rec_date_num=receipt_date_int,
        vno_val=vno_val,
        rcd_val="602",
        rno_val=rno_val,
        today_num=today_num,
        time_num=time_num,
        entries_to_save=entries_to_save,
    )


@router.post("/apm136/issue-rv")
def issue_apm136_rv(
    req: APM136IssueRvRequest,
    db: Session = Depends(get_db),
):
    """
    Process Batch Goods Receipt Issue for Special Expense (AS/400 APM136 SCRN03 / BIKOM4 doc code 614).
    Persists all 14 AS/400 tables: BIKNB1, BIKOM4, BIKOM3, BIKOT3, BIKPT1, BIKIT1, BIKIM1..4, BIKYM1, BIKYM3, BIKPV1, GSKGT1, GSKGMM.
    """
    order_items = req.items or req.selected_orders or []
    if not order_items or len(order_items) == 0:
        raise HTTPException(status_code=400, detail="กรุณาเลือกรายการใบสั่งซื้ออย่างน้อย 1 รายการ")

    if not req.invoice_no or not req.invoice_no.strip():
        raise HTTPException(status_code=400, detail="กรุณาระบุเลขที่ใบส่งของ / ใบกำกับภาษีของผู้จำหน่าย")

    receipt_date_int = parse_date_to_yymmdd(req.receipt_date)
    if not receipt_date_int:
        receipt_date_int = int(datetime.now().strftime("%y%m%d"))

    invoice_date_int = parse_date_to_yymmdd(req.invoice_date) if req.invoice_date else receipt_date_int
    due_date_int = parse_date_to_yymmdd(req.due_date) if req.due_date else invoice_date_int
    dept = (req.department_code or req.dept_code or "01").strip()[:2]
    cmp_val = req.company_code.strip()[:2]
    brn_val = req.branch_code.strip()[:2]
    vno_val = req.vendor_code.strip()[:5]
    inv_no_val = req.invoice_no.strip()[:15]
    crt_val = int(req.credit_term or 30)
    vte_val = (req.vat_type or "2").strip()[:1]
    vat_flag_str = (req.vat_flag or "Y").strip()[:1]
    notes_str = (req.notes or "").strip()[:25]

    next_nb_num, rec_month, rec_year, col_name = _get_next_nb1_number(
        db, cmp_val, brn_val, "614", req.receipt_date
    )
    rv_num = req.receipt_no if (req.receipt_no and req.receipt_no > 0) else next_nb_num

    # Duplicate invoice validation per APM136.src RTN002 (lines 824-841)
    dup_chk = _check_duplicate_vendor_invoice(
        db=db,
        company_code=cmp_val,
        vendor_code=vno_val,
        invoice_no=inv_no_val,
        year_val=rec_year,
        exclude_receipt_no=None,
    )
    if dup_chk["is_duplicate"]:
        raise HTTPException(status_code=400, detail=dup_chk["message"])

    total_cost = 0.0
    normalized_items = []
    for idx, itm in enumerate(order_items, start=1):
        po_dt = int(itm.po_date) if itm.po_date else receipt_date_int
        doc_code = (itm.doc_code or "502").strip()[:3]
        uc1 = float(itm.unit_cost or 0.0)
        total_cost += uc1

        sql_insert_m4 = text("""
            INSERT INTO iszdta."BIKOM4" (
                "STSOM4", "YAROM4", "CMPOM4", "BRNOM4", "DCDOM4", "DNOOM4", "SEQOM4",
                "DODOM4", "DEPOM4", "RCDOM4", "RNOOM4", "RSQOM4", "RDVOM4", "SEROM4",
                "VNOOM4", "VTPOM4", "ORTOM4", "SDTOM4", "CRTOM4", "TTPOM4", "RDCOM4",
                "RDNOM4", "RSEOM4", "RDTOM4", "DDTOM4", "PRDOM4", "COLOM4", "PUROM4",
                "STKOM4", "QTPOM4", "QO1OM4", "QO2OM4", "QR1OM4", "QR2OM4", "CYTOM4",
                "CYROM4", "UC1OM4", "UC2OM4", "AC1OM4", "AC2OM4", "AT1OM4", "AT2OM4",
                "MOVOM4", "FWHOM4", "TWHOM4", "NTEOM4", "PRTOM4", "ABBOM4", "USROM4"
            ) VALUES (
                'A', :yr, :cmp, :brn, '614', :receipt_no, :seq,
                :dod, :dep, '602', :inv_no, :seq, :rdv, :ser,
                :vno, :vtp, 'P', :rdv, :crt, 'C', :dcd,
                :po_no, :po_seq, :podt, :ddt, :prd, '', 'B',
                'B', '1', 1, 0, 1, 0, 'BHT',
                1.0, :uc1, 0.0, :ac1, 0.0, :ac1, 0.0,
                '11', :twh, :twh, :nte, 'N', 'REV', 'ADMIN'
            )
        """)
        db.execute(sql_insert_m4, {
            "yr": rec_year,
            "cmp": cmp_val,
            "brn": brn_val,
            "receipt_no": rv_num,
            "seq": idx,
            "dod": receipt_date_int,
            "dep": dept,
            "inv_no": inv_no_val,
            "rdv": invoice_date_int,
            "ser": (itm.chassis_no or "").strip()[:20],
            "vno": vno_val,
            "vtp": vte_val[:2],
            "crt": crt_val,
            "dcd": doc_code,
            "po_no": itm.po_no,
            "po_seq": itm.seq_no,
            "podt": po_dt,
            "ddt": due_date_int,
            "prd": (itm.product_code or "CP105001").strip()[:20],
            "uc1": round(uc1, 2),
            "ac1": round(uc1, 2),
            "twh": (itm.whs or "W00").strip()[:3],
            "nte": (itm.note or notes_str)[:25],
        })

        # Update BIKOM3 & BIKOT3 per UPDOM3 (lines 3277-3287)
        db.execute(text("""
            UPDATE iszdta."BIKOM3"
            SET "QR1OM3" = 0,
                "PRCOM3" = 'P',
                "RECOM3" = 'R',
                "RDTOM3" = :rdt
            WHERE "ORDOM3" = :po_no AND "SEQOM3" = :seq_no AND TRIM("CMPOM3") = :cmp
        """), {"rdt": receipt_date_int, "po_no": itm.po_no, "seq_no": itm.seq_no, "cmp": cmp_val})

        db.execute(text("""
            UPDATE iszdta."BIKOT3"
            SET "QR1OT3" = 0
            WHERE "ORDOT3" = :po_no AND "SEQOT3" = :seq_no AND TRIM("CMPOT3") = :cmp
        """), {"po_no": itm.po_no, "seq_no": itm.seq_no, "cmp": cmp_val})

        normalized_items.append({
            "po_no": itm.po_no,
            "seq_no": itm.seq_no,
            "doc_code": doc_code,
            "po_date": po_dt,
            "product_code": (itm.product_code or "CP105001").strip()[:20],
            "chassis_no": (itm.chassis_no or "").strip()[:20],
            "engine_no": (itm.engine_no or "").strip()[:20],
            "unit_cost": uc1,
            "whs": (itm.whs or "W00").strip()[:3],
        })

    before_vat = round(total_cost, 2)
    # AS/400 APM136 MSG 0247: Check over-allocation against invoice amount
    if req.invoice_amount and float(req.invoice_amount) > 0:
        inv_amt = float(req.invoice_amount)
        if before_vat > inv_amt + 0.05:
            raise HTTPException(
                status_code=400,
                detail=f"ยอดเงินรวมที่เลือกตัดรับ ({before_vat:,.2f} บาท) เกินกว่ายอดตามใบกำกับภาษี ({inv_amt:,.2f} บาท) กรุณาตรวจสอบรายการที่เลือก",
            )
    vat_val = round(float(req.vat_amount) if (req.vat_amount and req.vat_amount > 0) else round(before_vat * 0.07, 2), 2)
    if vat_flag_str == "N":
        vat_val = 0.0
    net_val = round(before_vat + vat_val, 2)

    _sync_apm136_all_tables(
        db=db,
        cmp_val=cmp_val,
        brn_val=brn_val,
        dep_val=dept,
        vno_val=vno_val,
        rno_val=inv_no_val,
        rv_num=rv_num,
        rec_year=rec_year,
        rec_month=rec_month,
        receipt_date_int=receipt_date_int,
        invoice_date_int=invoice_date_int,
        due_date_int=due_date_int,
        crt_val=crt_val,
        vat_flag_str=vat_flag_str,
        vte_val=vte_val,
        before_vat=before_vat,
        vat_val=vat_val,
        net_val=net_val,
        notes_str=notes_str,
        order_items=normalized_items,
        gl_entries=req.gl_entries,
    )

    # Update BIKNB1 running number
    sql_upd_nb1 = text(f"""
        UPDATE iszdta."BIKNB1"
        SET "{col_name}" = :receipt_no
        WHERE "DCDNB1" = '614' 
          AND TRIM("CMPNB1") = :cmp 
          AND TRIM("BRNNB1") = :brn 
          AND "YARNB1" = :yr
    """)
    db.execute(sql_upd_nb1, {
        "receipt_no": rv_num,
        "cmp": cmp_val,
        "brn": brn_val,
        "yr": rec_year,
    })

    db.commit()

    return {
        "success": True,
        "receipt_no": rv_num,
        "item_count": len(order_items),
        "invoice_no": inv_no_val,
        "total_cost": before_vat,
        "vat_amount": vat_val,
        "net_amount": net_val,
        "message": f"ออกใบรับของค่าพ่นกันสนิม/ล้างรถ เรียบร้อยแล้ว (เลขที่ใบรับ #{rv_num})",
    }


@router.get("/apm136/reprint")
def reprint_apm136_receipt(
    receipt_no: int = Query(...),
    year: int = Query(26),
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    db: Session = Depends(get_db),
):
    """
    Reprint / Get Receipt Voucher Detail for Document Code 614 (AS/400 APM136)
    Includes lock status (BIKYM1 / BIKPV1) and saved G/L distribution rows from GSKGT1.
    """
    sql = text("""
        SELECT 
            COALESCE(TRIM(m4."STSOM4"), 'A') as status,
            m4."YAROM4" as fiscal_year,
            m4."DNOOM4" as receipt_no,
            m4."SEQOM4" as seq_no,
            m4."DODOM4" as receipt_date,
            TRIM(m4."CMPOM4") as company_code,
            TRIM(m4."BRNOM4") as branch_code,
            TRIM(m4."DEPOM4") as department_code,
            TRIM(m4."RNOOM4") as invoice_no,
            COALESCE(NULLIF(m4."RDVOM4", 0), m4."DDTOM4", m4."DODOM4") as invoice_date,
            COALESCE(NULLIF(m4."DDTOM4", 0), m4."DODOM4") as due_date,
            COALESCE(m4."CRTOM4", 30) as credit_term,
            TRIM(COALESCE(m4."VTPOM4", '2')) as vat_type,
            TRIM(COALESCE(m4."NTEOM4", '')) as notes,
            TRIM(COALESCE(m4."USROM4", 'ADMIN')) as created_by,
            TRIM(m4."VNOOM4") as vendor_code,
            TRIM(COALESCE(v."TNMVM1", '')) as vendor_name,
            TRIM(COALESCE(m4."RDCOM4", '502')) as po_doc_code,
            m4."RDNOM4" as po_no,
            COALESCE(m4."RSEOM4", 1) as po_seq_no,
            m4."RDTOM4" as po_date,
            TRIM(m4."PRDOM4") as product_code,
            TRIM(COALESCE(p."TN1PM1", '')) as product_name,
            TRIM(m4."SEROM4") as chassis_no,
            TRIM(COALESCE(sty."SNOSTY", '')) as engine_no,
            COALESCE(m4."UC1OM4", 0) as unit_cost,
            TRIM(COALESCE(m4."TWHOM4", 'W00')) as whs
        FROM iszdta."BIKOM4" m4
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(m4."VNOOM4") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(m4."PRDOM4") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKSTY" sty ON TRIM(sty."SERSTY") = TRIM(m4."SEROM4")
        WHERE m4."DCDOM4" = '614' 
          AND m4."DNOOM4" = :receipt_no
          AND TRIM(m4."CMPOM4") = :cmp
        ORDER BY m4."SEQOM4" ASC
    """)
    rows = db.execute(sql, {"receipt_no": receipt_no, "cmp": company_code.strip()}).mappings().fetchall()
    if not rows:
        raise HTTPException(status_code=404, detail=f"ไม่พบข้อมูลใบรับสินค้าเลขที่ #{receipt_no}")

    first = dict(rows[0])
    items = []
    total_cost = 0.0
    for r in rows:
        c = float(r["unit_cost"])
        total_cost += c
        po_num = int(r["po_no"]) if r["po_no"] else 0
        items.append({
            "seq_no": int(r["po_seq_no"] or r["seq_no"] or 1),
            "line_seq": int(r["seq_no"]),
            "doc_code": r["po_doc_code"] or "502",
            "po_no": po_num,
            "po_no_display": f"{po_num:06d}" if po_num > 0 else "-",
            "po_date": int(r["po_date"] or 0),
            "po_date_formatted": format_as400_date_2digit(r["po_date"]),
            "product_code": r["product_code"],
            "product_name": r["product_name"],
            "chassis_no": r["chassis_no"],
            "engine_no": r["engine_no"],
            "unit_cost": c,
            "whs": r["whs"],
        })

    # Check BIKPT1 / BIKPV1 for saved VAT amount & type
    pv1_row = db.execute(text("""
        SELECT COALESCE("VAMPV1", 0) AS vam,
               TRIM(COALESCE("VTEPV1", '0')) AS vte,
               TRIM(COALESCE("VATPV1", 'Y')) AS vat_flag,
               TRIM(COALESCE("VUPPV1", 'N')) AS vup
        FROM iszdta."BIKPV1"
        WHERE TRIM("CMPPV1") = :cmp AND "RDNPV1" = :dno AND COALESCE(TRIM("STSPV1"), 'A') != 'I'
        LIMIT 1
    """), {"cmp": company_code.strip()[:2], "dno": receipt_no}).mappings().first()

    vat_flag = pv1_row["vat_flag"] if pv1_row else "Y"
    vte_type = ("2" if pv1_row["vte"] == "0" else "1") if pv1_row else (first.get("vat_type") or "2")
    vat_amt = float(pv1_row["vam"]) if (pv1_row and float(pv1_row["vam"] or 0) > 0) else (0.0 if vat_flag == "N" else round(total_cost * 0.07, 2))
    net_amt = round(total_cost + vat_amt, 2)

    # Check A/P lock status in BIKYM1
    vno_val = (first.get("vendor_code") or "").strip()
    rno_val = (first.get("invoice_no") or "").strip()
    doc_status = first.get("status") or "A"
    is_editable = (doc_status != "I")
    is_cancellable = (doc_status != "I")
    ap_status = "OPEN"
    lock_reason = ""

    ym1_row = db.execute(text("""
        SELECT COALESCE("AMTYM1", 0) AS amt, COALESCE("BALYM1", 0) AS bal, COALESCE("AVBYM1", 0) AS avb
        FROM iszdta."BIKYM1"
        WHERE TRIM("CMPYM1") = :cmp AND TRIM("VNOYM1") = :vno AND TRIM("DNOYM1") = :rno
          AND COALESCE(TRIM("STSYM1"), 'A') != 'I'
        ORDER BY "IDTYM1" DESC LIMIT 1
    """), {"cmp": company_code.strip()[:2], "vno": vno_val, "rno": rno_val}).mappings().first()

    if ym1_row:
        amt_y = float(ym1_row["amt"] or 0)
        bal_y = float(ym1_row["bal"] or 0)
        avb_y = float(ym1_row["avb"] or 0)
        if amt_y > 0 and (abs(amt_y - bal_y) > 0.01 or abs(amt_y - avb_y) > 0.01):
            is_editable = False
            is_cancellable = False
            ap_status = "PAID_OR_APPROVED"
            lock_reason = "ตั้งเบิกอนุมัติจ่ายหรือตัดจ่ายชำระหนี้แล้ว"

    if pv1_row and pv1_row["vup"] == "Y":
        is_editable = False
        is_cancellable = False
        lock_reason = "ยื่นภาษีซื้อแล้ว"

    # Fetch G/L entries from GSKGT1 (Book 404)
    gl_rows = db.execute(text("""
        SELECT g."SEQGT1" as seq_no,
               TRIM(COALESCE(g."PFXGT1", '')) as prefix_code,
               TRIM(COALESCE(g."AGPGT1", '')) as agp,
               TRIM(COALESCE(g."ASGGT1", '')) as asg,
               TRIM(COALESCE(g."ATPGT1", '')) as atp,
               TRIM(COALESCE(g."ARNGT1", '')) as arn,
               TRIM(COALESCE(g."DCRGT1", 'D')) as dcr,
               COALESCE(g."AMTGT1", 0) as amt,
               TRIM(COALESCE(g."NARGT1", '')) as nar,
               COALESCE(TRIM(g."STSGT1"), 'A') as status,
               TRIM(COALESCE(ac."TNMAC1", '')) as account_name
        FROM iszdta."GSKGT1" g
        LEFT JOIN iszdta."GSKAC1" ac
          ON TRIM(ac."CMPAC1") = TRIM(g."CMPGT1")
         AND TRIM(ac."AGPAC1") = TRIM(g."AGPGT1")
         AND TRIM(ac."ASGAC1") = TRIM(g."ASGGT1")
         AND TRIM(ac."ATPAC1") = TRIM(g."ATPGT1")
         AND TRIM(ac."ARNAC1") = TRIM(g."ARNGT1")
        WHERE TRIM(g."CMPGT1") = :cmp
          AND TRIM(g."DCDGT1") = '404'
          AND g."DNOGT1" = :dno
        ORDER BY g."SEQGT1" ASC
    """), {"cmp": company_code.strip()[:2], "dno": receipt_no}).mappings().fetchall()

    gl_entries = []
    for gr in gl_rows:
        pfx_raw = gr["prefix_code"] or "0001"
        pfx_fmt = f"{pfx_raw[:2]}-{pfx_raw[2:4]}" if len(pfx_raw) >= 4 and "-" not in pfx_raw else pfx_raw
        acc_code = f"{gr['agp']}-{gr['asg']}-{gr['atp']}-{gr['arn']}"
        amt_g = float(gr["amt"] or 0.0)
        gl_entries.append({
            "seq_no": int(gr["seq_no"]),
            "rc_no": int(gr["seq_no"]),
            "sq_no": 1,
            "prefix_code": pfx_fmt,
            "account_code": acc_code,
            "account_name": gr["account_name"] or gr["nar"],
            "description": gr["nar"],
            "debit": amt_g if gr["dcr"] == "D" else 0.0,
            "credit": amt_g if gr["dcr"] == "C" else 0.0,
            "status": "ยกเลิก" if gr["status"] == "I" else "ปกติ",
        })

    return {
        "success": True,
        "status": doc_status,
        "is_editable": is_editable,
        "is_cancellable": is_cancellable,
        "ap_status": ap_status,
        "lock_reason": lock_reason,
        "receipt_no": receipt_no,
        "receipt_date_formatted": format_as400_date_2digit(first.get("receipt_date")),
        "company_code": first.get("company_code"),
        "branch_code": first.get("branch_code"),
        "department_code": first.get("department_code"),
        "vendor_code": first.get("vendor_code"),
        "vendor_name": first.get("vendor_name"),
        "invoice_no": first.get("invoice_no"),
        "invoice_date_formatted": format_as400_date_2digit(first.get("invoice_date")),
        "due_date_formatted": format_as400_date_2digit(first.get("due_date")),
        "credit_term": int(first.get("credit_term") or 30),
        "vat_type": vte_type,
        "vat_flag": vat_flag,
        "notes": first.get("notes") or "",
        "created_by": first.get("created_by") or "ADMIN",
        "total_cost": round(total_cost, 2),
        "vat_amount": round(vat_amt, 2),
        "net_amount": round(net_amt, 2),
        "items": items,
        "gl_entries": gl_entries,
    }


class APM136UpdateReceiptRequest(BaseModel):
    company_code: str = "99"
    branch_code: str = "00"
    department_code: Optional[str] = "01"
    vendor_code: Optional[str] = None
    invoice_no: Optional[str] = None
    invoice_date: Optional[str] = None
    receipt_date: Optional[str] = None
    due_date: Optional[str] = None
    credit_term: Optional[int] = 30
    vat_type: Optional[str] = "2"
    vat_flag: Optional[str] = "Y"
    vat_amount: Optional[float] = None
    notes: Optional[str] = None
    items: Optional[List[Dict[str, Any]]] = None
    gl_entries: Optional[List[Dict[str, Any]]] = None


@router.put("/apm136/receipts/{receipt_no}")
def update_apm136_receipt(
    receipt_no: int,
    req: APM136UpdateReceiptRequest,
    db: Session = Depends(get_db),
):
    """
    Update receipt details in BIKOM4 and re-synchronize all 14 AS/400 tables
    (BIKOM4, BIKOM3, BIKOT3, BIKPT1, BIKIT1, BIKIM1..4, BIKYM1, BIKYM3, BIKPV1, GSKGT1, GSKGMM).
    """
    cmp = req.company_code.strip()[:2]
    brn = req.branch_code.strip()[:2]

    existing_rows = db.execute(text("""
        SELECT "STSOM4" as sts, "RDNOM4" as po_no, COALESCE("RSEOM4", 1) as seq_no, "SEQOM4" as seq,
               "DODOM4" as dod, "RDVOM4" as rdv, "DDTOM4" as ddt, "CRTOM4" as crt,
               "DEPOM4" as dep, "VNOOM4" as vno, "YAROM4" as yr, "RNOOM4" as inv_no,
               "PRDOM4" as prd, "SEROM4" as ser, "UC1OM4" as uc1, "TWHOM4" as whs,
               "RDCOM4" as doc_code, "RDTOM4" as po_date, "NTEOM4" as nte, "VTPOM4" as vtp
        FROM iszdta."BIKOM4"
        WHERE "DCDOM4" = '614' AND "DNOOM4" = :receipt_no AND TRIM("CMPOM4") = :cmp
        ORDER BY "SEQOM4" ASC
    """), {"receipt_no": receipt_no, "cmp": cmp}).mappings().fetchall()

    if not existing_rows:
        raise HTTPException(status_code=404, detail=f"ไม่พบใบรับสินค้าเลขที่ #{receipt_no}")

    if any((r["sts"] or "").strip() == "I" for r in existing_rows):
        raise HTTPException(status_code=400, detail=f"ใบรับสินค้า #{receipt_no} ถูกยกเลิกไปแล้ว ไม่สามารถแก้ไขได้")

    base_row = existing_rows[0]
    base_vno = (req.vendor_code or base_row["vno"] or "74194").strip()[:5]
    old_inv_no = (base_row["inv_no"] or "").strip()[:15]
    new_inv_no = (req.invoice_no.strip()[:15] if req.invoice_no is not None else old_inv_no)

    # Check if locked in BIKYM1
    ym_chk = db.execute(text("""
        SELECT COALESCE("AMTYM1", 0) AS amt, COALESCE("BALYM1", 0) AS bal, COALESCE("AVBYM1", 0) AS avb
        FROM iszdta."BIKYM1"
        WHERE TRIM("CMPYM1") = :cmp AND TRIM("VNOYM1") = :vno AND TRIM("DNOYM1") = :rno
          AND COALESCE(TRIM("STSYM1"), 'A') != 'I'
        ORDER BY "IDTYM1" DESC LIMIT 1
    """), {"cmp": cmp, "vno": base_vno, "rno": old_inv_no}).mappings().first()
    if ym_chk and (abs(float(ym_chk["amt"]) - float(ym_chk["bal"])) > 0.01 or abs(float(ym_chk["amt"]) - float(ym_chk["avb"])) > 0.01):
        raise HTTPException(
            status_code=400,
            detail=f"ไม่สามารถแก้ไขใบรับสินค้า #{receipt_no} ได้ เนื่องจากถูกนำไปตั้งเบิกอนุมัติจ่ายหรือตัดจ่ายชำระหนี้แล้ว",
        )

    base_dod = parse_date_to_yymmdd(req.receipt_date) if req.receipt_date else int(base_row["dod"] or int(datetime.now().strftime("%y%m%d")))
    base_rdv = parse_date_to_yymmdd(req.invoice_date) if req.invoice_date else int(base_row["rdv"] or base_row["ddt"] or base_dod)
    base_ddt = parse_date_to_yymmdd(req.due_date) if req.due_date else int(base_row["ddt"] or base_rdv)
    base_crt = int(req.credit_term if req.credit_term is not None else (base_row["crt"] or 30))
    base_dep = (req.department_code or base_row["dep"] or "01").strip()[:2]
    base_nte = (req.notes if req.notes is not None else (base_row["nte"] or "")).strip()[:25]
    vte_val = (req.vat_type or base_row["vtp"] or "2").strip()[:1]
    vat_flag_str = (req.vat_flag or "Y").strip()[:1]

    rd_str = str(base_dod).zfill(6)
    rec_year = int(rd_str[0:2])
    rec_month = int(rd_str[2:4])

    # Duplicate invoice check excluding this receipt
    dup_chk = _check_duplicate_vendor_invoice(
        db=db,
        company_code=cmp,
        vendor_code=base_vno,
        invoice_no=new_inv_no,
        year_val=rec_year,
        exclude_receipt_no=receipt_no,
    )
    if dup_chk["is_duplicate"]:
        raise HTTPException(status_code=400, detail=dup_chk["message"])

    # Restore previous BIKOM3 & BIKOT3 quantities before applying new items
    for r in existing_rows:
        if r["po_no"]:
            db.execute(text("""
                UPDATE iszdta."BIKOM3"
                SET "QR1OM3" = COALESCE("QO1OM3", 1),
                    "STSOM3" = 'A',
                    "PRCOM3" = 'U',
                    "RECOM3" = NULL,
                    "RDTOM3" = 0
                WHERE "ORDOM3" = :po_no AND "SEQOM3" = :seq_no AND TRIM("CMPOM3") = :cmp
            """), {"po_no": int(r["po_no"]), "seq_no": int(r["seq_no"] or 1), "cmp": cmp})
            db.execute(text("""
                UPDATE iszdta."BIKOT3"
                SET "QR1OT3" = COALESCE("QO1OT3", 1),
                    "STSOT3" = 'A'
                WHERE "ORDOT3" = :po_no AND "SEQOT3" = :seq_no AND TRIM("CMPOT3") = :cmp
            """), {"po_no": int(r["po_no"]), "seq_no": int(r["seq_no"] or 1), "cmp": cmp})

    db.execute(text("""
        DELETE FROM iszdta."BIKOM4"
        WHERE "DCDOM4" = '614' AND "DNOOM4" = :receipt_no AND TRIM("CMPOM4") = :cmp
    """), {"receipt_no": receipt_no, "cmp": cmp})

    items_source = req.items if req.items is not None else [
        {
            "po_no": int(r["po_no"] or 0),
            "seq_no": int(r["seq_no"] or 1),
            "doc_code": (r["doc_code"] or "502").strip(),
            "po_date": int(r["po_date"] or base_dod),
            "product_code": (r["prd"] or "CP105001").strip(),
            "chassis_no": (r["ser"] or "").strip(),
            "unit_cost": float(r["uc1"] or 0.0),
            "whs": (r["whs"] or "W00").strip(),
        }
        for r in existing_rows
    ]

    total_cost = 0.0
    normalized_items = []
    for idx, itm in enumerate(items_source, start=1):
        po_no = int(itm.get("po_no") or 0)
        seq_no = int(itm.get("seq_no") or 1)
        po_dt = int(itm.get("po_date") or base_dod)
        doc_code = (itm.get("doc_code") or "502").strip()[:3]
        uc1 = float(itm.get("unit_cost") or 0.0)
        prd_str = (itm.get("product_code") or "CP105001").strip()[:20]
        ser_str = (itm.get("chassis_no") or "").strip()[:20]
        wh_str = (itm.get("whs") or "W00").strip()[:3]
        total_cost += uc1

        db.execute(text("""
            INSERT INTO iszdta."BIKOM4" (
                "STSOM4", "YAROM4", "CMPOM4", "BRNOM4", "DCDOM4", "DNOOM4", "SEQOM4",
                "DODOM4", "DEPOM4", "RCDOM4", "RNOOM4", "RSQOM4", "RDVOM4", "SEROM4",
                "VNOOM4", "VTPOM4", "ORTOM4", "SDTOM4", "CRTOM4", "TTPOM4", "RDCOM4",
                "RDNOM4", "RSEOM4", "RDTOM4", "DDTOM4", "PRDOM4", "COLOM4", "PUROM4",
                "STKOM4", "QTPOM4", "QO1OM4", "QO2OM4", "QR1OM4", "QR2OM4", "CYTOM4",
                "CYROM4", "UC1OM4", "UC2OM4", "AC1OM4", "AC2OM4", "AT1OM4", "AT2OM4",
                "MOVOM4", "FWHOM4", "TWHOM4", "NTEOM4", "PRTOM4", "ABBOM4", "USROM4"
            ) VALUES (
                'A', :yr, :cmp, :brn, '614', :receipt_no, :seq,
                :dod, :dep, '602', :inv_no, :seq, :rdv, :ser,
                :vno, :vtp, 'P', :rdv, :crt, 'C', :dcd,
                :po_no, :po_seq, :podt, :ddt, :prd, '', 'B',
                'B', '1', 1, 0, 1, 0, 'BHT',
                1.0, :uc1, 0.0, :ac1, 0.0, :ac1, 0.0,
                '11', :twh, :twh, :nte, 'N', 'REV', 'ADMIN'
            )
        """), {
            "yr": rec_year,
            "cmp": cmp,
            "brn": brn,
            "receipt_no": receipt_no,
            "seq": idx,
            "dod": base_dod,
            "dep": base_dep,
            "inv_no": new_inv_no,
            "rdv": base_rdv,
            "ser": ser_str,
            "vno": base_vno,
            "vtp": vte_val[:2],
            "crt": base_crt,
            "dcd": doc_code,
            "po_no": po_no,
            "po_seq": seq_no,
            "podt": po_dt,
            "ddt": base_ddt,
            "prd": prd_str,
            "uc1": round(uc1, 2),
            "ac1": round(uc1, 2),
            "twh": wh_str,
            "nte": base_nte,
        })

        db.execute(text("""
            UPDATE iszdta."BIKOM3"
            SET "QR1OM3" = 0,
                "PRCOM3" = 'P',
                "RECOM3" = 'R',
                "RDTOM3" = :rdt
            WHERE "ORDOM3" = :po_no AND "SEQOM3" = :seq_no AND TRIM("CMPOM3") = :cmp
        """), {"rdt": base_dod, "po_no": po_no, "seq_no": seq_no, "cmp": cmp})

        db.execute(text("""
            UPDATE iszdta."BIKOT3"
            SET "QR1OT3" = 0
            WHERE "ORDOT3" = :po_no AND "SEQOT3" = :seq_no AND TRIM("CMPOT3") = :cmp
        """), {"po_no": po_no, "seq_no": seq_no, "cmp": cmp})

        normalized_items.append({
            "po_no": po_no,
            "seq_no": seq_no,
            "doc_code": doc_code,
            "po_date": po_dt,
            "product_code": prd_str,
            "chassis_no": ser_str,
            "unit_cost": uc1,
            "whs": wh_str,
        })

    before_vat = round(total_cost, 2)
    # AS/400 APM136 MSG 0247: Check over-allocation against invoice amount
    if req.invoice_amount and float(req.invoice_amount) > 0:
        inv_amt = float(req.invoice_amount)
        if before_vat > inv_amt + 0.05:
            raise HTTPException(
                status_code=400,
                detail=f"ยอดเงินรวมที่เลือกตัดรับ ({before_vat:,.2f} บาท) เกินกว่ายอดตามใบกำกับภาษี ({inv_amt:,.2f} บาท) กรุณาตรวจสอบรายการที่เลือก",
            )
    vat_val = round(float(req.vat_amount) if (req.vat_amount is not None and req.vat_amount >= 0) else round(before_vat * 0.07, 2), 2)
    if vat_flag_str == "N":
        vat_val = 0.0
    net_val = round(before_vat + vat_val, 2)

    # If invoice_no changed, remove old BIKYM1 row for this receipt
    if old_inv_no and old_inv_no != new_inv_no:
        db.execute(text("""
            DELETE FROM iszdta."BIKYM1"
            WHERE TRIM("CMPYM1") = :cmp AND TRIM("VNOYM1") = :vno AND TRIM("DNOYM1") = :old_inv
        """), {"cmp": cmp, "vno": base_vno, "old_inv": old_inv_no})

    _sync_apm136_all_tables(
        db=db,
        cmp_val=cmp,
        brn_val=brn,
        dep_val=base_dep,
        vno_val=base_vno,
        rno_val=new_inv_no,
        rv_num=receipt_no,
        rec_year=rec_year,
        rec_month=rec_month,
        receipt_date_int=base_dod,
        invoice_date_int=base_rdv,
        due_date_int=base_ddt,
        crt_val=base_crt,
        vat_flag_str=vat_flag_str,
        vte_val=vte_val,
        before_vat=before_vat,
        vat_val=vat_val,
        net_val=net_val,
        notes_str=base_nte,
        order_items=normalized_items,
        gl_entries=req.gl_entries,
    )

    db.commit()
    return {
        "success": True,
        "receipt_no": receipt_no,
        "total_cost": before_vat,
        "vat_amount": vat_val,
        "net_amount": net_val,
        "message": f"ปรับปรุงข้อมูลใบรับสินค้า #{receipt_no} เรียบร้อยแล้ว",
    }


@router.post("/apm136/receipts/{receipt_no}/cancel")
def cancel_apm136_receipt(
    receipt_no: int,
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    db: Session = Depends(get_db),
):
    """
    Cancel Special Expense Goods Receipt (F21 ขอยกเลิกใบรับของ):
    1. Enforces lock check on BIKYM1 (cannot cancel if paid/approved) and BIKPV1 (cannot cancel if tax filed)
    2. Restores PO pending quantity in BIKOM3 & BIKOT3
    3. Reverses BIKIM1..3 stock and BIKYM3 vendor balance
    4. Marks STS = 'I' across BIKOM4, BIKPT1, BIKIM2, BIKIM4, BIKIT1, BIKYM1, BIKPV1, GSKGT1, GSKGMM
    """
    cmp = company_code.strip()[:2]
    lines = db.execute(text("""
        SELECT TRIM(m4."STSOM4") AS sts,
               TRIM(m4."VNOOM4") AS vno,
               TRIM(m4."RNOOM4") AS rno,
               TRIM(COALESCE(m4."RDCOM4", '502')) AS po_dcd,
               m4."RDNOM4" AS po_no,
               COALESCE(m4."RSEOM4", 1) AS po_seq
        FROM iszdta."BIKOM4" m4
        WHERE m4."DCDOM4" = '614' AND m4."DNOOM4" = :rvno AND TRIM(m4."CMPOM4") = :cmp
    """), {"rvno": receipt_no, "cmp": cmp}).mappings().fetchall()

    if not lines:
        raise HTTPException(status_code=404, detail=f"ไม่พบใบรับสินค้า #{receipt_no}")

    if any(line["sts"] in ("I", "C") for line in lines):
        raise HTTPException(status_code=400, detail=f"ใบรับสินค้า #{receipt_no} ถูกยกเลิกไปแล้ว")

    vno_val = lines[0]["vno"]
    rno_val = lines[0]["rno"]

    # 1. Check BIKYM1 paid/approved lock
    ym_chk = db.execute(text("""
        SELECT COALESCE("AMTYM1", 0) AS amt, COALESCE("BALYM1", 0) AS bal, COALESCE("AVBYM1", 0) AS avb
        FROM iszdta."BIKYM1"
        WHERE TRIM("CMPYM1") = :cmp AND TRIM("VNOYM1") = :vno AND TRIM("DNOYM1") = :rno
          AND COALESCE(TRIM("STSYM1"), 'A') != 'I'
        ORDER BY "IDTYM1" DESC LIMIT 1
    """), {"cmp": cmp, "vno": vno_val, "rno": rno_val}).mappings().first()

    if ym_chk is not None:
        if abs(float(ym_chk["amt"]) - float(ym_chk["bal"])) > 0.01 or abs(float(ym_chk["amt"]) - float(ym_chk["avb"])) > 0.01:
            raise HTTPException(
                status_code=400,
                detail=f"ไม่สามารถยกเลิกใบรับสินค้า #{receipt_no} ได้ เนื่องจากถูกนำไปตั้งเบิกอนุมัติจ่ายหรือตัดจ่ายชำระหนี้แล้ว",
            )

    # 2. Check BIKPV1 tax filed lock
    pv_chk = db.execute(text("""
        SELECT TRIM(COALESCE("VUPPV1", 'N')) AS vup
        FROM iszdta."BIKPV1"
        WHERE TRIM("CMPPV1") = :cmp AND "RDNPV1" = :dno AND COALESCE(TRIM("STSPV1"), 'A') != 'I'
        LIMIT 1
    """), {"cmp": cmp, "dno": receipt_no}).mappings().first()
    if pv_chk and pv_chk["vup"] == "Y":
        raise HTTPException(
            status_code=400,
            detail=f"ไม่สามารถยกเลิกใบรับสินค้า #{receipt_no} ได้ เนื่องจากยื่นภาษีซื้อแล้ว",
        )

    # 3. Restore BIKOM3 & BIKOT3
    for line in lines:
        if line["po_no"]:
            db.execute(text("""
                UPDATE iszdta."BIKOM3"
                SET "QR1OM3" = COALESCE("QO1OM3", 1),
                    "STSOM3" = 'A',
                    "PRCOM3" = 'U',
                    "RECOM3" = NULL,
                    "RDTOM3" = 0
                WHERE "ORDOM3" = :po_no AND "SEQOM3" = :po_seq AND TRIM("CMPOM3") = :cmp
            """), {"po_no": line["po_no"], "po_seq": line["po_seq"], "cmp": cmp})
            db.execute(text("""
                UPDATE iszdta."BIKOT3"
                SET "QR1OT3" = COALESCE("QO1OT3", 1),
                    "STSOT3" = 'A'
                WHERE "ORDOT3" = :po_no AND "SEQOT3" = :po_seq AND TRIM("CMPOT3") = :cmp
            """), {"po_no": line["po_no"], "po_seq": line["po_seq"], "cmp": cmp})

    # 4. Reverse BIKIM1..3 and BIKYM3 MINYM3
    _reverse_im1_for_receipt(db=db, cmp_val=cmp, dcd_val="614", rv_num=receipt_no)

    # 5. Mark STS = 'I' across all transaction tables
    db.execute(text("""
        UPDATE iszdta."BIKOM4" SET "STSOM4" = 'I'
        WHERE "DCDOM4" = '614' AND "DNOOM4" = :dno AND TRIM("CMPOM4") = :cmp
    """), {"dno": receipt_no, "cmp": cmp})

    db.execute(text("""
        UPDATE iszdta."BIKPT1" SET "STSPT1" = 'I'
        WHERE "DCDPT1" = '614' AND "DNOPT1" = :dno AND TRIM("CMPPT1") = :cmp
    """), {"dno": receipt_no, "cmp": cmp})

    db.execute(text("""
        UPDATE iszdta."BIKIM2" SET "STSIM2" = 'I'
        WHERE "DCDIM2" = '614' AND "DNOIM2" = :dno AND TRIM("CMPIM2") = :cmp
    """), {"dno": receipt_no, "cmp": cmp})

    db.execute(text("""
        UPDATE iszdta."BIKIM4" SET "STSIM4" = 'I'
        WHERE "DCDIM4" = '614' AND "DNOIM4" = :dno AND TRIM("CMPIM4") = :cmp
    """), {"dno": receipt_no, "cmp": cmp})

    db.execute(text("""
        UPDATE iszdta."BIKIT1" SET "STSIT1" = 'I'
        WHERE "DCDIT1" = '614' AND "DNOIT1" = :dno AND TRIM("CMPIT1") = :cmp
    """), {"dno": receipt_no, "cmp": cmp})

    dno_str = str(receipt_no)
    dno_pad = str(receipt_no).zfill(6)
    db.execute(text("""
        UPDATE iszdta."BIKYM1" SET "STSYM1" = 'I'
        WHERE TRIM("CMPYM1") = :cmp
          AND (TRIM(COALESCE(CAST("INVYM1" AS TEXT), '')) IN (:dno_str, :dno_pad)
               OR (TRIM("VNOYM1") = :vno AND TRIM("DNOYM1") = :rno))
    """), {"cmp": cmp, "vno": vno_val, "rno": rno_val, "dno_str": dno_str, "dno_pad": dno_pad})

    db.execute(text("""
        UPDATE iszdta."BIKPV1" SET "STSPV1" = 'I'
        WHERE TRIM("CMPPV1") = :cmp AND ("RDNPV1" = :dno OR (TRIM("VNOPV1") = :vno AND TRIM("RNOPV1") = :rno))
    """), {"cmp": cmp, "dno": receipt_no, "vno": vno_val, "rno": rno_val})

    db.execute(text("""
        UPDATE iszdta."GSKGT1" SET "STSGT1" = 'I'
        WHERE TRIM("CMPGT1") = :cmp AND "DCDGT1" = '404' AND "DNOGT1" = :dno
    """), {"cmp": cmp, "dno": receipt_no})

    db.execute(text("""
        UPDATE iszdta."GSKGMM" SET "STSGMM" = 'I'
        WHERE TRIM("CMPGMM") = :cmp AND "DCDGMM" = '404' AND "DNOGMM" = :dno
    """), {"cmp": cmp, "dno": receipt_no})

    db.commit()
    return {
        "success": True,
        "receipt_no": receipt_no,
        "message": f"ยกเลิกใบรับสินค้า #{receipt_no} เรียบร้อยแล้ว",
    }




# ─── 11. APM170: ปล่อยใบกำกับภาษี ตามวงเงิน เพื่อทำจ่าย (Online Approved Invoice Amount As Request) ───

class APM170ApprovalItem(BaseModel):
    company_code: str
    branch_code: str
    dept_code: Optional[str] = "03"
    vendor_code: str
    doc_code: str = "602"
    invoice_no: str
    seq_no: int = 0
    amount: float
    invoice_date: Optional[str] = None


class APM170ApprovalRequest(BaseModel):
    approved_date: str  # DD/MM/YY e.g. 22/09/26
    user_id: Optional[str] = "ADMIN"
    company_code: Optional[str] = "99"
    branch_code: Optional[str] = "00"
    items: List[APM170ApprovalItem]


class APM170UnapprovalRequest(BaseModel):
    items: List[APM170ApprovalItem]


@router.get("/apm170/invoices")
def list_apm170_invoices(
    company_code: Optional[str] = Query("99"),
    branch_code: Optional[str] = Query("ALL"),
    dept_code: Optional[str] = Query(None),
    vendor_code: Optional[str] = Query(None),
    status: str = Query("ALL", description="ALL, PENDING, APPROVED"),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Tax Invoices for Approval / Release for Payment (AS/400 APM170 SFL03 / CTL03 / BIKYM1)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {}

    if company_code and company_code != "ALL":
        conditions.append('TRIM(ym1."CMPYM1") = :cmp')
        params["cmp"] = company_code.strip()

    if branch_code and branch_code != "ALL":
        conditions.append('TRIM(ym1."BRNYM1") = :brn')
        params["brn"] = branch_code.strip()

    if dept_code and dept_code != "ALL":
        conditions.append('TRIM(ym1."DEPYM1") = :dept')
        params["dept"] = dept_code.strip()

    if vendor_code and vendor_code != "ALL":
        conditions.append('TRIM(ym1."VNOYM1") = :vno')
        params["vno"] = vendor_code.strip()

    if status == "PENDING":
        conditions.append('(ym1."AP1YM1" IS NULL OR TRIM(ym1."AP1YM1") = \'\' OR TRIM(ym1."AP1YM1") != \'Y\')')
    elif status == "APPROVED":
        conditions.append('TRIM(ym1."AP1YM1") = \'Y\'')

    if date_from:
        d_from = parse_date_to_yymmdd(date_from)
        if d_from:
            conditions.append('ym1."IDTYM1" >= :date_from')
            params["date_from"] = d_from

    if date_to:
        d_to = parse_date_to_yymmdd(date_to)
        if d_to:
            conditions.append('ym1."IDTYM1" <= :date_to')
            params["date_to"] = d_to

    if search:
        s = f"%{search.strip()}%"
        conditions.append(
            '(ym1."DNOYM1" ILIKE :search OR ym1."VNOYM1" ILIKE :search OR v."TNMVM1" ILIKE :search OR pt1."PRDPT1" ILIKE :search OR p."TN1PM1" ILIKE :search)'
        )
        params["search"] = s

    where_clause = " AND ".join(conditions)

    # 1. Summary aggregations
    sql_summary = text(f"""
        SELECT 
            COUNT(*) AS total_count,
            COUNT(*) FILTER (WHERE ym1."AP1YM1" IS NULL OR TRIM(ym1."AP1YM1") = '' OR TRIM(ym1."AP1YM1") != 'Y') AS pending_count,
            COUNT(*) FILTER (WHERE TRIM(ym1."AP1YM1") = 'Y') AS approved_count,
            COALESCE(SUM(ym1."AMTYM1"), 0) AS total_amount,
            COALESCE(SUM(ym1."AMTYM1") FILTER (WHERE ym1."AP1YM1" IS NULL OR TRIM(ym1."AP1YM1") = '' OR TRIM(ym1."AP1YM1") != 'Y'), 0) AS pending_amount,
            COALESCE(SUM(ym1."AMTYM1") FILTER (WHERE TRIM(ym1."AP1YM1") = 'Y'), 0) AS approved_amount
        FROM iszdta."BIKYM1" ym1
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(ym1."VNOYM1") = TRIM(v."VNOVM1")
        LEFT JOIN LATERAL (
            SELECT "PRDPT1"
            FROM iszdta."BIKPT1"
            WHERE "CMPPT1" = ym1."CMPYM1" AND "BRNPT1" = ym1."BRNYM1" 
              AND TRIM("VNOPT1") = TRIM(ym1."VNOYM1") AND TRIM("RNOPT1") = TRIM(ym1."DNOYM1")
            LIMIT 1
        ) pt1 ON true
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(pt1."PRDPT1") = TRIM(p."ITNPM1")
        WHERE {where_clause}
    """)
    sum_row = db.execute(sql_summary, params).mappings().fetchone() or {}

    summary = {
        "total_count": int(sum_row.get("total_count") or 0),
        "pending_count": int(sum_row.get("pending_count") or 0),
        "approved_count": int(sum_row.get("approved_count") or 0),
        "total_amount": float(sum_row.get("total_amount") or 0),
        "pending_amount": float(sum_row.get("pending_amount") or 0),
        "approved_amount": float(sum_row.get("approved_amount") or 0),
    }

    # 2. Main query
    sql_main = text(f"""
        SELECT 
            TRIM(ym1."CMPYM1") AS company_code,
            COALESCE(TRIM(cm."TNMCDE"), 'บริษัท ' || TRIM(ym1."CMPYM1")) AS company_name,
            TRIM(ym1."BRNYM1") AS branch_code,
            COALESCE(TRIM(bn."TNMCDE"), 'สาขา ' || TRIM(ym1."BRNYM1")) AS branch_name,
            TRIM(ym1."DEPYM1") AS dept_code,
            COALESCE(TRIM(dp."TNMCDE"), 'แผนก ' || TRIM(ym1."DEPYM1")) AS dept_name,
            ym1."YARYM1" AS fiscal_year,
            TRIM(ym1."VNOYM1") AS vendor_code,
            COALESCE(TRIM(v."TNMVM1"), 'ผู้จำหน่าย ' || TRIM(ym1."VNOYM1")) AS vendor_name,
            TRIM(ym1."DCDYM1") AS doc_code,
            TRIM(ym1."DNOYM1") AS invoice_no,
            ym1."SEQYM1" AS seq_no,
            ym1."IDTYM1" AS invoice_date,
            ym1."DDTYM1" AS due_date,
            COALESCE(ym1."AMTYM1", 0) AS invoice_amount,
            COALESCE(ym1."BALYM1", 0) AS balance_amount,
            COALESCE(TRIM(ym1."AP1YM1"), '') AS approval_status,
            COALESCE(TRIM(pt1."PRDPT1"), '') AS expense_code,
            COALESCE(TRIM(p."TN1PM1"), TRIM(pt1."PRDPT1"), '') AS expense_name,
            COALESCE(TRIM(apv."USRAPV"), '') AS approved_by,
            apv."IDTAPV" AS approved_date
        FROM iszdta."BIKYM1" ym1
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(ym1."VNOYM1") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKCDE" cm ON cm."CIDCDE" = 'CM' AND TRIM(cm."CNOCDE") = TRIM(ym1."CMPYM1")
        LEFT JOIN iszdta."BIKCDE" bn ON bn."CIDCDE" = 'BN' AND TRIM(bn."CNOCDE") = TRIM(ym1."CMPYM1") || TRIM(ym1."BRNYM1")
        LEFT JOIN iszdta."BIKCDE" dp ON dp."CIDCDE" = 'DP' AND TRIM(dp."CNOCDE") = TRIM(ym1."DEPYM1")
        LEFT JOIN LATERAL (
            SELECT "PRDPT1"
            FROM iszdta."BIKPT1"
            WHERE "CMPPT1" = ym1."CMPYM1" AND "BRNPT1" = ym1."BRNYM1" 
              AND TRIM("VNOPT1") = TRIM(ym1."VNOYM1") AND TRIM("RNOPT1") = TRIM(ym1."DNOYM1")
            LIMIT 1
        ) pt1 ON true
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(pt1."PRDPT1") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKAPV" apv ON apv."CMPAPV" = ym1."CMPYM1" AND apv."BRNAPV" = ym1."BRNYM1" 
              AND TRIM(apv."VNOAPV") = TRIM(ym1."VNOYM1") AND TRIM(apv."DNOAPV") = TRIM(ym1."DNOYM1") 
              AND apv."SEQAPV" = ym1."SEQYM1"
        WHERE {where_clause}
        ORDER BY 
            (CASE WHEN ym1."AP1YM1" IS NULL OR TRIM(ym1."AP1YM1") = '' OR TRIM(ym1."AP1YM1") != 'Y' THEN 0 ELSE 1 END) ASC,
            ym1."IDTYM1" DESC,
            ym1."DNOYM1" ASC
        LIMIT :limit OFFSET :offset
    """)
    params["limit"] = limit
    params["offset"] = offset

    rows = db.execute(sql_main, params).mappings().fetchall()

    items = []
    for r in rows:
        it = dict(r)
        it["invoice_amount"] = float(it["invoice_amount"])
        it["balance_amount"] = float(it["balance_amount"])
        it["is_approved"] = it["approval_status"] == "Y"
        it["invoice_date_formatted"] = format_yymmdd_to_dmy(it.get("invoice_date"))
        it["due_date_formatted"] = format_yymmdd_to_dmy(it.get("due_date"))
        it["approved_date_formatted"] = format_yymmdd_to_dmy(it.get("approved_date"))
        items.append(it)

    return {
        "summary": summary,
        "count": len(items),
        "items": items,
    }


@router.post("/apm170/approve")
def approve_apm170_invoices(req: APM170ApprovalRequest, db: Session = Depends(get_db)):
    """
    Approve Tax Invoices for Payment (AS/400 APM170 Routine UPDYM1 / BIKYM1 AP1YM1='Y' / BIKAPV)
    """
    if not req.items:
        raise HTTPException(status_code=400, detail="กรุณาเลือกใบกำกับภาษีที่ต้องการอนุมัติอย่างน้อย 1 รายการ")

    # Date parsing
    app_date_int = parse_date_to_yymmdd(req.approved_date)
    if not app_date_int:
        app_date_int = int(datetime.now().strftime("%y%m%d"))

    current_sys_date = int(datetime.now().strftime("%Y%m%d"))
    user_id = (req.user_id or "ADMIN").strip().upper()[:10]

    approved_count = 0
    total_approved_amount = 0.0

    for item in req.items:
        cmp = item.company_code.strip()
        brn = item.branch_code.strip()
        vno = item.vendor_code.strip()
        dcd = item.doc_code.strip() if item.doc_code else "602"
        dno = item.invoice_no.strip()
        seq = item.seq_no
        dep = (item.dept_code or "03").strip()
        amt = float(item.amount or 0)

        # 1. Update BIKYM1: set AP1YM1 = 'Y'
        sql_upd_ym1 = text("""
            UPDATE iszdta."BIKYM1"
            SET "AP1YM1" = 'Y'
            WHERE TRIM("CMPYM1") = :cmp 
              AND TRIM("BRNYM1") = :brn 
              AND TRIM("VNOYM1") = :vno 
              AND TRIM("DNOYM1") = :dno 
              AND "SEQYM1" = :seq
        """)
        db.execute(sql_upd_ym1, {"cmp": cmp, "brn": brn, "vno": vno, "dno": dno, "seq": seq})

        # 2. Check and Insert/Update BIKAPV
        sql_check_apv = text("""
            SELECT COUNT(*) FROM iszdta."BIKAPV"
            WHERE TRIM("CMPAPV") = :cmp 
              AND TRIM("BRNAPV") = :brn 
              AND TRIM("VNOAPV") = :vno 
              AND TRIM("DNOAPV") = :dno 
              AND "SEQAPV" = :seq
        """)
        exists_apv = db.execute(sql_check_apv, {"cmp": cmp, "brn": brn, "vno": vno, "dno": dno, "seq": seq}).scalar() or 0

        if exists_apv > 0:
            sql_upd_apv = text("""
                UPDATE iszdta."BIKAPV"
                SET "STSAPV" = 'A',
                    "AP1APV" = 'Y',
                    "IDTAPV" = :idtapv,
                    "SDTAPV" = :sdtapv,
                    "USRAPV" = :usr,
                    "AMTAPV" = :amt,
                    "DEPAPV" = :dep
                WHERE TRIM("CMPAPV") = :cmp 
                  AND TRIM("BRNAPV") = :brn 
                  AND TRIM("VNOAPV") = :vno 
                  AND TRIM("DNOAPV") = :dno 
                  AND "SEQAPV" = :seq
            """)
            db.execute(sql_upd_apv, {
                "idtapv": app_date_int,
                "sdtapv": current_sys_date,
                "usr": user_id,
                "amt": amt,
                "dep": dep,
                "cmp": cmp,
                "brn": brn,
                "vno": vno,
                "dno": dno,
                "seq": seq,
            })
        else:
            sql_ins_apv = text("""
                INSERT INTO iszdta."BIKAPV" (
                    "STSAPV", "YARAPV", "CMPAPV", "VNOAPV", "DCDAPV", "DNOAPV", "SEQAPV",
                    "IDTAPV", "BRNAPV", "DEPAPV", "AMTAPV", "SERAPV", "AP1APV", "APRAPV",
                    "REJAPV", "USRAPV", "SDTAPV"
                ) VALUES (
                    'A', 26, :cmp, :vno, :dcd, :dno, :seq,
                    :idtapv, :brn, :dep, :amt, '', 'Y', '',
                    '', :usr, :sdtapv
                )
            """)
            db.execute(sql_ins_apv, {
                "cmp": cmp,
                "vno": vno,
                "dcd": dcd,
                "dno": dno,
                "seq": seq,
                "idtapv": app_date_int,
                "brn": brn,
                "dep": dep,
                "amt": amt,
                "usr": user_id,
                "sdtapv": current_sys_date,
            })

        approved_count += 1
        total_approved_amount += amt

    db.commit()

    return {
        "success": True,
        "approved_count": approved_count,
        "total_amount": round(total_approved_amount, 2),
        "approved_date": req.approved_date,
        "approved_by": user_id,
        "message": f"อนุมัติปล่อยใบกำกับภาษีเพื่อทำจ่ายสำเร็จ {approved_count} รายการ (ยอดเงินรวม {total_approved_amount:,.2f} บาท)"
    }


@router.post("/apm170/unapprove")
def unapprove_apm170_invoices(req: APM170UnapprovalRequest, db: Session = Depends(get_db)):
    """
    Cancel Approval / Revert Tax Invoices to Pending (AP1YM1='')
    """
    if not req.items:
        raise HTTPException(status_code=400, detail="กรุณาเลือกรายการที่ต้องการยกเลิกการอนุมัติ")

    reverted_count = 0
    for item in req.items:
        cmp = item.company_code.strip()
        brn = item.branch_code.strip()
        vno = item.vendor_code.strip()
        dno = item.invoice_no.strip()
        seq = item.seq_no

        sql_rev_ym1 = text("""
            UPDATE iszdta."BIKYM1"
            SET "AP1YM1" = ''
            WHERE TRIM("CMPYM1") = :cmp 
              AND TRIM("BRNYM1") = :brn 
              AND TRIM("VNOYM1") = :vno 
              AND TRIM("DNOYM1") = :dno 
              AND "SEQYM1" = :seq
        """)
        db.execute(sql_rev_ym1, {"cmp": cmp, "brn": brn, "vno": vno, "dno": dno, "seq": seq})

        sql_del_apv = text("""
            DELETE FROM iszdta."BIKAPV"
            WHERE TRIM("CMPAPV") = :cmp 
              AND TRIM("BRNAPV") = :brn 
              AND TRIM("VNOAPV") = :vno 
              AND TRIM("DNOAPV") = :dno 
              AND "SEQAPV" = :seq
        """)
        db.execute(sql_del_apv, {"cmp": cmp, "brn": brn, "vno": vno, "dno": dno, "seq": seq})
        reverted_count += 1

    db.commit()

    return {
        "success": True,
        "reverted_count": reverted_count,
        "message": f"ยกเลิกการอนุมัติเรียบร้อยแล้ว {reverted_count} รายการ"
    }


# ─── APP110C: Batch Processing (รายการรับสินค้าเข้าแฟ้มข้อมูลระบบวิเคราะห์จัดซื้อ) ───────

class APP110CProcessRequest(BaseModel):
    company_code: Optional[str] = ""
    branch_code: Optional[str] = ""
    fiscal_year: Optional[int] = None
    month: Optional[int] = None  # 1-12 or None for all
    cutoff_date: Optional[int] = None  # YYMMDD
    selected_keys: Optional[List[str]] = None  # "DCD|DNO|SEQ"


class APP110CResetRequest(BaseModel):
    company_code: Optional[str] = ""
    branch_code: Optional[str] = ""
    fiscal_year: Optional[int] = None
    month: Optional[int] = None  # 1-12 or None for all
    selected_keys: Optional[List[str]] = None
    reset_all: Optional[bool] = False


def _apply_app110c_period_filter(
    conds: List[str],
    params: Dict[str, Any],
    yar_col: str,
    dod_col: str,
    fiscal_year: Optional[int],
    month: Optional[int],
) -> None:
    """Filter BIKPT1/BIKMP3 by 2-digit fiscal year and optional month (1-12) using YYMMDD date column."""
    if fiscal_year is None and month is None:
        return
    yar = (fiscal_year % 100) if fiscal_year and fiscal_year > 100 else (fiscal_year or 26)
    if month and 1 <= month <= 12:
        params["dt_from"] = yar * 10000 + month * 100 + 1
        params["dt_to"] = yar * 10000 + month * 100 + 31
        conds.append(f'{dod_col} BETWEEN :dt_from AND :dt_to')
    elif fiscal_year is not None:
        params["yar_filter"] = yar
        conds.append(f'{yar_col} = :yar_filter')


@router.get("/app110c/status")
def get_app110c_status(
    company_code: Optional[str] = Query(None),
    branch_code: Optional[str] = Query(None),
    fiscal_year: Optional[int] = Query(None),
    month: Optional[int] = Query(None),
    db: Session = Depends(get_db),
):
    """
    Get current Batch Processing status for APP110C:
    Counts active pending goods receipts in BIKPT1 (CNVPT1 != 'P') and processed records in BIKMP3.
    """
    pt_conds = ["COALESCE(TRIM(\"STSPT1\"), '') NOT IN ('I', 'C')"]
    mp3_conds = ["COALESCE(TRIM(\"STSMP3\"), '') NOT IN ('I', 'C')"]
    params: Dict[str, Any] = {}

    if company_code and company_code.strip():
        pt_conds.append('TRIM("CMPPT1") = :cmp')
        mp3_conds.append('TRIM("CMPMP3") = :cmp')
        params["cmp"] = company_code.strip()

    if branch_code and branch_code.strip():
        pt_conds.append('TRIM("BRNPT1") = :brn')
        mp3_conds.append('TRIM("BRNMP3") = :brn')
        params["brn"] = branch_code.strip()

    _apply_app110c_period_filter(pt_conds, params, '"YARPT1"', '"DODPT1"', fiscal_year, month)
    _apply_app110c_period_filter(mp3_conds, params, '"YARMP3"', '"DODMP3"', fiscal_year, month)

    pt_where = " AND ".join(pt_conds)
    mp3_where = " AND ".join(mp3_conds)

    sql_status = text(f"""
        SELECT 
            COUNT(*) FILTER (WHERE "CNVPT1" IS NULL OR TRIM("CNVPT1") = '' OR "CNVPT1" != 'P') AS pending_count,
            COALESCE(SUM("AT1PT1") FILTER (WHERE "CNVPT1" IS NULL OR TRIM("CNVPT1") = '' OR "CNVPT1" != 'P'), 0) AS pending_amount,
            COUNT(*) FILTER (WHERE "CNVPT1" = 'P') AS processed_count,
            COALESCE(SUM("AT1PT1") FILTER (WHERE "CNVPT1" = 'P'), 0) AS processed_amount,
            COUNT(*) AS total_receipts
        FROM iszdta."BIKPT1"
        WHERE {pt_where}
    """)
    res = db.execute(sql_status, params).fetchone()
    pending_cnt = res.pending_count or 0
    pending_amt = float(res.pending_amount or 0)
    processed_cnt = res.processed_count or 0
    processed_amt = float(res.processed_amount or 0)
    total_cnt = res.total_receipts or 0

    sql_mp3 = text(f'SELECT COUNT(*) AS cnt, COALESCE(SUM("AT1MP3"), 0) AS amt FROM iszdta."BIKMP3" WHERE {mp3_where}')
    res_mp3 = db.execute(sql_mp3, params).fetchone()
    mp3_cnt = res_mp3.cnt or 0
    mp3_amt = float(res_mp3.amt or 0)

    # Get max date from BIKMP3
    sql_max_date = text(f'SELECT MAX("DODMP3") FROM iszdta."BIKMP3" WHERE {mp3_where}')
    max_d = db.execute(sql_max_date, params).scalar()

    return {
        "success": True,
        "pending_count": pending_cnt,
        "pending_amount": round(pending_amt, 2),
        "processed_count": processed_cnt,
        "processed_amount": round(processed_amt, 2),
        "total_receipts": total_cnt,
        "master_analysis_count": mp3_cnt,
        "master_analysis_amount": round(mp3_amt, 2),
        "last_processed_date": format_as400_date(max_d) if max_d else "",
        "status_code": "READY" if pending_cnt > 0 else "UP_TO_DATE",
        "status_text": f"มี {pending_cnt} รายการรอโอนเข้าแฟ้มวิเคราะห์จัดซื้อ" if pending_cnt > 0 else "ข้อมูลทั้งหมดถูกโอนเป็นปัจจุบันแล้ว"
    }


@router.get("/app110c/pending")
def list_app110c_pending(
    search: Optional[str] = Query(None),
    company_code: Optional[str] = Query(None),
    branch_code: Optional[str] = Query(None),
    fiscal_year: Optional[int] = Query(None),
    month: Optional[int] = Query(None),
    db: Session = Depends(get_db),
):
    """
    List active Goods Receipts pending transfer to Purchase Analysis (BIKPT1 where CNVPT1 != 'P')
    """
    conditions = [
        "(pt.\"CNVPT1\" IS NULL OR TRIM(pt.\"CNVPT1\") = '' OR pt.\"CNVPT1\" != 'P')",
        "COALESCE(TRIM(pt.\"STSPT1\"), '') NOT IN ('I', 'C')"
    ]
    params: Dict[str, Any] = {}

    if company_code and company_code.strip():
        conditions.append('TRIM(pt."CMPPT1") = :cmp')
        params["cmp"] = company_code.strip()

    if branch_code and branch_code.strip():
        conditions.append('TRIM(pt."BRNPT1") = :brn')
        params["brn"] = branch_code.strip()

    _apply_app110c_period_filter(conditions, params, 'pt."YARPT1"', 'pt."DODPT1"', fiscal_year, month)

    if search and search.strip():
        s = f"%{search.strip()}%"
        conditions.append("""
            (CAST(pt."DNOPT1" AS TEXT) ILIKE :s
             OR TRIM(pt."VNOPT1") ILIKE :s
             OR TRIM(v."TNMVM1") ILIKE :s
             OR TRIM(pt."PRDPT1") ILIKE :s
             OR TRIM(p."TN1PM1") ILIKE :s
             OR TRIM(pt."DCDPT1") ILIKE :s)
        """)
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            pt."STSPT1" AS status,
            pt."YARPT1" AS fiscal_year,
            TRIM(pt."CMPPT1") AS company_code,
            TRIM(pt."BRNPT1") AS branch_code,
            TRIM(pt."DCDPT1") AS doc_code,
            pt."DNOPT1" AS doc_no,
            pt."SEQPT1" AS seq_no,
            pt."DODPT1" AS doc_date,
            TRIM(pt."VNOPT1") AS vendor_code,
            COALESCE(TRIM(v."TNMVM1"), TRIM(pt."VNOPT1")) AS vendor_name,
            TRIM(pt."PRDPT1") AS item_code,
            COALESCE(TRIM(p."TN1PM1"), TRIM(pt."PRDPT1")) AS item_name,
            COALESCE(pt."QR1PT1", 0) AS received_qty,
            COALESCE(pt."UC1PT1", 0) AS unit_price,
            COALESCE(pt."AT1PT1", 0) AS total_amount,
            TRIM(COALESCE(pt."CNVPT1", '')) AS transfer_status
        FROM iszdta."BIKPT1" pt
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(pt."VNOPT1") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(pt."PRDPT1") = TRIM(p."ITNPM1")
        WHERE {where_clause}
        ORDER BY pt."DODPT1" DESC, pt."DNOPT1" ASC, pt."SEQPT1" ASC
    """)

    rows = db.execute(sql, params).mappings().all()

    items = []
    total_amt = 0.0
    for r in rows:
        amt = float(r["total_amount"] or 0)
        total_amt += amt
        items.append({
            "status": r["status"] or "A",
            "fiscal_year": int(r["fiscal_year"] or 0),
            "company_code": r["company_code"] or "",
            "branch_code": r["branch_code"] or "",
            "doc_code": r["doc_code"] or "",
            "doc_no": int(r["doc_no"] or 0),
            "seq_no": int(r["seq_no"] or 0),
            "doc_date": int(r["doc_date"] or 0),
            "doc_date_formatted": format_as400_date(r["doc_date"]),
            "vendor_code": r["vendor_code"] or "",
            "vendor_name": r["vendor_name"] or "",
            "item_code": r["item_code"] or "",
            "item_name": r["item_name"] or "",
            "received_qty": int(r["received_qty"] or 0),
            "unit_price": float(r["unit_price"] or 0),
            "total_amount": amt,
            "transfer_status": r["transfer_status"] or "",
            "key": f"{r['doc_code']}|{r['doc_no']}|{r['seq_no']}"
        })

    return {
        "success": True,
        "total": len(items),
        "total_amount": round(total_amt, 2),
        "items": items
    }


@router.get("/app110c/processed")
def list_app110c_processed(
    search: Optional[str] = Query(None),
    company_code: Optional[str] = Query(None),
    branch_code: Optional[str] = Query(None),
    doc_code: Optional[str] = Query(None),
    fiscal_year: Optional[int] = Query(None),
    month: Optional[int] = Query(None),
    limit: int = Query(50, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List active Goods Receipts that have been transferred to Purchase Analysis Master (BIKMP3)
    """
    conditions = ["COALESCE(TRIM(mp.\"STSMP3\"), '') NOT IN ('I', 'C')"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if company_code and company_code.strip():
        conditions.append('TRIM(mp."CMPMP3") = :cmp')
        params["cmp"] = company_code.strip()

    if branch_code and branch_code.strip():
        conditions.append('TRIM(mp."BRNMP3") = :brn')
        params["brn"] = branch_code.strip()

    if doc_code and doc_code.strip():
        conditions.append('TRIM(mp."DCDMP3") = :dcd')
        params["dcd"] = doc_code.strip()

    _apply_app110c_period_filter(conditions, params, 'mp."YARMP3"', 'mp."DODMP3"', fiscal_year, month)

    if search and search.strip():
        s = f"%{search.strip()}%"
        conditions.append("""
            (CAST(mp."DNOMP3" AS TEXT) ILIKE :s
             OR TRIM(mp."VNOMP3") ILIKE :s
             OR TRIM(v."TNMVM1") ILIKE :s
             OR TRIM(mp."PRDMP3") ILIKE :s
             OR TRIM(p."TN1PM1") ILIKE :s
             OR TRIM(mp."DCDMP3") ILIKE :s)
        """)
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f"""
        SELECT COUNT(*), COALESCE(SUM(mp."AT1MP3"), 0)
        FROM iszdta."BIKMP3" mp
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(mp."VNOMP3") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(mp."PRDMP3") = TRIM(p."ITNPM1")
        WHERE {where_clause}
    """)
    res_cnt = db.execute(sql_count, params).fetchone()
    total_count = res_cnt[0] or 0
    total_amount = float(res_cnt[1] or 0)

    sql = text(f"""
        SELECT 
            mp."STSMP3" AS status,
            mp."YARMP3" AS fiscal_year,
            TRIM(mp."CMPMP3") AS company_code,
            TRIM(mp."BRNMP3") AS branch_code,
            TRIM(mp."DCDMP3") AS doc_code,
            mp."DNOMP3" AS doc_no,
            mp."SEQMP3" AS seq_no,
            mp."DODMP3" AS doc_date,
            TRIM(mp."VNOMP3") AS vendor_code,
            COALESCE(TRIM(v."TNMVM1"), TRIM(mp."VNOMP3")) AS vendor_name,
            TRIM(mp."PRDMP3") AS item_code,
            COALESCE(TRIM(p."TN1PM1"), TRIM(mp."PRDMP3")) AS item_name,
            COALESCE(mp."QR1MP3", 0) AS received_qty,
            COALESCE(mp."UC1MP3", 0) AS unit_price,
            COALESCE(mp."AT1MP3", 0) AS total_amount,
            'P' AS transfer_status
        FROM iszdta."BIKMP3" mp
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(mp."VNOMP3") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(mp."PRDMP3") = TRIM(p."ITNPM1")
        WHERE {where_clause}
        ORDER BY mp."DODMP3" DESC, mp."DNOMP3" DESC, mp."SEQMP3" ASC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().all()

    items = []
    for r in rows:
        items.append({
            "status": r["status"] or "A",
            "fiscal_year": int(r["fiscal_year"] or 0),
            "company_code": r["company_code"] or "",
            "branch_code": r["branch_code"] or "",
            "doc_code": r["doc_code"] or "",
            "doc_no": int(r["doc_no"] or 0),
            "seq_no": int(r["seq_no"] or 0),
            "doc_date": int(r["doc_date"] or 0),
            "doc_date_formatted": format_as400_date(r["doc_date"]),
            "vendor_code": r["vendor_code"] or "",
            "vendor_name": r["vendor_name"] or "",
            "item_code": r["item_code"] or "",
            "item_name": r["item_name"] or "",
            "received_qty": int(r["received_qty"] or 0),
            "unit_price": float(r["unit_price"] or 0),
            "total_amount": float(r["total_amount"] or 0),
            "transfer_status": "P",
            "key": f"{r['doc_code']}|{r['doc_no']}|{r['seq_no']}"
        })

    return {
        "success": True,
        "total": total_count,
        "total_amount": round(total_amount, 2),
        "limit": limit,
        "offset": offset,
        "items": items
    }


def _rebuild_app110c_summaries_and_rankings(
    db: Session,
    yar: int = 26,
    target_months: Optional[List[int]] = None,
):
    """
    Execute AS/400 APP110 (BIKMP1, BIKMP4, BIKMP2 monthly accumulations)
    and APP111-APP118 (BIKPW1-BIKPW4 monthly & YTD summaries and rankings)
    for the specified months (defaults to Months 10 and 11).
    """
    if not target_months:
        target_months = [10, 11]

    for m in sorted(set(target_months)):
        if m < 1 or m > 12:
            continue
        mm_str = f"{m:02d}"
        ym_prefix = f"{yar:02d}{mm_str}"
        q1_col = f"Q{m:02d}"
        q2_col = f"Q{m+12:02d}"
        c_col = f"C{m:02d}"
        r1_col = f"R{m:02d}"
        r2_col = f"R{m+12:02d}"
        t_col = f"T{m:02d}"

        # 1. Zero out Month m columns in BIKMP1 and BIKMP4 before re-accumulating from BIKMP3
        db.execute(text(f"""
            UPDATE iszdta."BIKMP1"
            SET "{q1_col}MP1" = 0, "{q2_col}MP1" = 0, "{c_col}MP1" = 0,
                "{r1_col}MP1" = 0, "{r2_col}MP1" = 0, "{t_col}MP1" = 0
            WHERE "YARMP1" = :yar
        """), {"yar": yar})

        db.execute(text(f"""
            UPDATE iszdta."BIKMP4"
            SET "{q1_col}MP4" = 0, "{q2_col}MP4" = 0, "{c_col}MP4" = 0,
                "{r1_col}MP4" = 0, "{r2_col}MP4" = 0, "{t_col}MP4" = 0
            WHERE "YARMP4" = :yar
        """), {"yar": yar})

        # Delete Month m rows in BIKMP2
        db.execute(text("""
            DELETE FROM iszdta."BIKMP2"
            WHERE SUBSTRING(LPAD(CAST("PDTMP2" AS TEXT), 6, '0'), 1, 4) = :ym_prefix
        """), {"ym_prefix": ym_prefix})

        # 2. Fetch active processed rows in BIKMP3 for Year yar & Month m
        mp3_rows = db.execute(text("""
            SELECT
                TRIM(mp."CMPMP3") AS cmp,
                TRIM(mp."BRNMP3") AS brn,
                TRIM(mp."DCDMP3") AS dcd,
                mp."DODMP3" AS dod,
                TRIM(mp."VNOMP3") AS vno,
                TRIM(mp."PRDMP3") AS itn,
                COALESCE(mp."SERMP3", '') AS ser,
                COALESCE(NULLIF(TRIM(mp."FWHMP3"), ''), NULLIF(TRIM(mp."TWHMP3"), ''), 'W00') AS fwh,
                COALESCE(v."REGVM1", mp."REGMP3", '') AS reg,
                COALESCE(v."AREVM1", mp."AREMP3", '') AS are,
                COALESCE(v."SUBVM1", mp."SUBMP3", '') AS sub,
                COALESCE(v."AMPVM1", mp."AMPMP3", '') AS amp,
                COALESCE(NULLIF(mp."QR1MP3", 0), mp."QT1MP3", 0) AS qty1,
                COALESCE(NULLIF(mp."QR2MP3", 0), mp."QT2MP3", 0) AS qty2,
                COALESCE(mp."AT1MP3", 0) + COALESCE(mp."AT2MP3", 0) AS cost_amt,
                COALESCE(pm."CVTPM1", 0) AS cvtpm1
            FROM iszdta."BIKMP3" mp
            LEFT JOIN iszdta."BIKVM1" v ON TRIM(mp."VNOMP3") = TRIM(v."VNOVM1")
            LEFT JOIN iszdta."BIKPM1" pm ON TRIM(mp."PRDMP3") = TRIM(pm."ITNPM1")
            WHERE mp."YARMP3" = :yar
              AND SUBSTRING(LPAD(CAST(mp."DODMP3" AS TEXT), 6, '0'), 3, 2) = :mm_str
              AND COALESCE(TRIM(mp."STSMP3"), '') NOT IN ('I', 'C')
        """), {"yar": yar, "mm_str": mm_str}).mappings().all()

        # 3. Accumulate into BIKMP1, BIKMP4, BIKMP2 (APP110 logic)
        for r in mp3_rows:
            cmp = r["cmp"] or "99"
            brn = r["brn"] or "00"
            vno = r["vno"] or ""
            itn = r["itn"] or ""
            ser = (r["ser"] or "").strip()
            fwh = (r["fwh"] or "W00").strip()
            dod = int(r["dod"] or 0)
            dcd = r["dcd"] or ""
            qty1 = float(r["qty1"] or 0)
            qty2 = float(r["qty2"] or 0)
            cvtpm1 = float(r["cvtpm1"] or 0)
            if cvtpm1 > 1 and qty2 >= cvtpm1:
                qty1 += int(qty2 // cvtpm1)
                qty2 = qty2 % cvtpm1
                qty2 = qty2 % cvtpm1
            cost_amt = float(r["cost_amt"] or 0)
            is_return = dcd.startswith("25")
            q1_v = 0.0 if is_return else qty1
            q2_v = 0.0 if is_return else qty2
            c1_v = 0.0 if is_return else cost_amt
            r1_v = qty1 if is_return else 0.0
            r2_v = qty2 if is_return else 0.0
            t1_v = cost_amt if is_return else 0.0

            # --- BIKMP1 (by CMP, BRN, VNO, ITN, SER, YAR) ---
            upd_mp1 = db.execute(text(f"""
                UPDATE iszdta."BIKMP1"
                SET "{q1_col}MP1" = COALESCE("{q1_col}MP1", 0) + :q1,
                    "{q2_col}MP1" = COALESCE("{q2_col}MP1", 0) + :q2,
                    "{c_col}MP1"  = COALESCE("{c_col}MP1", 0) + :c1,
                    "{r1_col}MP1" = COALESCE("{r1_col}MP1", 0) + :r1,
                    "{r2_col}MP1" = COALESCE("{r2_col}MP1", 0) + :r2,
                    "{t_col}MP1"  = COALESCE("{t_col}MP1", 0) + :t1,
                    "CRMMP1"      = GREATEST(COALESCE("CRMMP1", 0), :m)
                WHERE TRIM("CMPMP1") = :cmp AND TRIM("BRNMP1") = :brn
                  AND TRIM("VNOMP1") = :vno AND TRIM("ITNMP1") = :itn
                  AND TRIM(COALESCE("SERMP1", '')) = :ser AND "YARMP1" = :yar
            """), {
                "q1": q1_v, "q2": q2_v, "c1": c1_v, "r1": r1_v, "r2": r2_v, "t1": t1_v, "m": m,
                "cmp": cmp, "brn": brn, "vno": vno, "itn": itn, "ser": ser, "yar": yar
            })
            if upd_mp1.rowcount == 0:
                cols_zero = ", ".join([
                    f'"Q{i:02d}MP1", "Q{i+12:02d}MP1", "C{i:02d}MP1", "R{i:02d}MP1", "R{i+12:02d}MP1", "T{i:02d}MP1"'
                    for i in range(1, 13)
                ])
                vals_zero = ", ".join([
                    f":q1, :q2, :c1, :r1, :r2, :t1" if i == m else "0, 0, 0, 0, 0, 0"
                    for i in range(1, 13)
                ])
                db.execute(text(f"""
                    INSERT INTO iszdta."BIKMP1" (
                        "STSMP1", "CMPMP1", "BRNMP1", "VNOMP1", "ITNMP1", "SERMP1",
                        "REGMP1", "AREMP1", "SUBMP1", "AMPMP1", "YARMP1", "CRMMP1",
                        {cols_zero}
                    ) VALUES (
                        'A', :cmp, :brn, :vno, :itn, :ser,
                        :reg, :are, :sub, :amp, :yar, :m,
                        {vals_zero}
                    )
                """), {
                    "cmp": cmp, "brn": brn, "vno": vno, "itn": itn, "ser": ser,
                    "reg": r["reg"], "are": r["are"], "sub": r["sub"], "amp": r["amp"],
                    "yar": yar, "m": m, "q1": q1_v, "q2": q2_v, "c1": c1_v, "r1": r1_v, "r2": r2_v, "t1": t1_v
                })

            # --- BIKMP4 (by CMP, BRN, FWH, ITN, SER, YAR) ---
            upd_mp4 = db.execute(text(f"""
                UPDATE iszdta."BIKMP4"
                SET "{q1_col}MP4" = COALESCE("{q1_col}MP4", 0) + :q1,
                    "{q2_col}MP4" = COALESCE("{q2_col}MP4", 0) + :q2,
                    "{c_col}MP4"  = COALESCE("{c_col}MP4", 0) + :c1,
                    "{r1_col}MP4" = COALESCE("{r1_col}MP4", 0) + :r1,
                    "{r2_col}MP4" = COALESCE("{r2_col}MP4", 0) + :r2,
                    "{t_col}MP4"  = COALESCE("{t_col}MP4", 0) + :t1,
                    "CRMMP4"      = GREATEST(COALESCE("CRMMP4", 0), :m)
                WHERE TRIM("CMPMP4") = :cmp AND TRIM("BRNMP4") = :brn
                  AND TRIM("FWHMP4") = :fwh AND TRIM("ITNMP4") = :itn
                  AND TRIM(COALESCE("SERMP4", '')) = :ser AND "YARMP4" = :yar
            """), {
                "q1": q1_v, "q2": q2_v, "c1": c1_v, "r1": r1_v, "r2": r2_v, "t1": t1_v, "m": m,
                "cmp": cmp, "brn": brn, "fwh": fwh, "itn": itn, "ser": ser, "yar": yar
            })
            if upd_mp4.rowcount == 0:
                cols_zero4 = ", ".join([
                    f'"Q{i:02d}MP4", "Q{i+12:02d}MP4", "C{i:02d}MP4", "R{i:02d}MP4", "R{i+12:02d}MP4", "T{i:02d}MP4"'
                    for i in range(1, 13)
                ])
                vals_zero4 = ", ".join([
                    f":q1, :q2, :c1, :r1, :r2, :t1" if i == m else "0, 0, 0, 0, 0, 0"
                    for i in range(1, 13)
                ])
                db.execute(text(f"""
                    INSERT INTO iszdta."BIKMP4" (
                        "STSMP4", "CMPMP4", "BRNMP4", "FWHMP4", "ITNMP4", "SERMP4",
                        "REGMP4", "AREMP4", "SUBMP4", "AMPMP4", "YARMP4", "CRMMP4",
                        {cols_zero4}
                    ) VALUES (
                        'A', :cmp, :brn, :fwh, :itn, :ser,
                        :reg, :are, :sub, :amp, :yar, :m,
                        {vals_zero4}
                    )
                """), {
                    "cmp": cmp, "brn": brn, "fwh": fwh, "itn": itn, "ser": ser,
                    "reg": r["reg"], "are": r["are"], "sub": r["sub"], "amp": r["amp"],
                    "yar": yar, "m": m, "q1": q1_v, "q2": q2_v, "c1": c1_v, "r1": r1_v, "r2": r2_v, "t1": t1_v
                })

            # --- BIKMP2 (by CMP, BRN, VNO, ITN, SER, PDT) ---
            qt1_mp2 = 0.0 if is_return else qty1
            qt2_mp2 = 0.0 if is_return else qty2
            cst_mp2 = 0.0 if is_return else cost_amt
            rt1_mp2 = qty1 if is_return else 0.0
            rt2_mp2 = qty2 if is_return else 0.0
            rct_mp2 = cost_amt if is_return else 0.0

            upd_mp2 = db.execute(text("""
                UPDATE iszdta."BIKMP2"
                SET "QT1MP2" = COALESCE("QT1MP2", 0) + :qt1,
                    "QT2MP2" = COALESCE("QT2MP2", 0) + :qt2,
                    "CSTMP2" = COALESCE("CSTMP2", 0) + :cst,
                    "RT1MP2" = COALESCE("RT1MP2", 0) + :rt1,
                    "RT2MP2" = COALESCE("RT2MP2", 0) + :rt2,
                    "RCTMP2" = COALESCE("RCTMP2", 0) + :rct
                WHERE TRIM("CMPMP2") = :cmp AND TRIM("BRNMP2") = :brn
                  AND TRIM("VNOMP2") = :vno AND TRIM("ITNMP2") = :itn
                  AND TRIM(COALESCE("SERMP2", '')) = :ser AND "PDTMP2" = :pdt
            """), {
                "qt1": qt1_mp2, "qt2": qt2_mp2, "cst": cst_mp2,
                "rt1": rt1_mp2, "rt2": rt2_mp2, "rct": rct_mp2,
                "cmp": cmp, "brn": brn, "vno": vno, "itn": itn, "ser": ser, "pdt": dod
            })
            if upd_mp2.rowcount == 0:
                db.execute(text("""
                    INSERT INTO iszdta."BIKMP2" (
                        "STSMP2", "CMPMP2", "BRNMP2", "VNOMP2", "ITNMP2", "SERMP2", "PDTMP2",
                        "QT1MP2", "QT2MP2", "CSTMP2", "RT1MP2", "RT2MP2", "RCTMP2"
                    ) VALUES (
                        'A', :cmp, :brn, :vno, :itn, :ser, :pdt,
                        :qt1, :qt2, :cst, :rt1, :rt2, :rct
                    )
                """), {
                    "cmp": cmp, "brn": brn, "vno": vno, "itn": itn, "ser": ser, "pdt": dod,
                    "qt1": qt1_mp2, "qt2": qt2_mp2, "cst": cst_mp2,
                    "rt1": rt1_mp2, "rt2": rt2_mp2, "rct": rct_mp2
                })

    # Clean up any BIKMP1 / BIKMP4 rows where all 12 months are 0
    zero_check_mp1 = " AND ".join([f'COALESCE("C{i:02d}MP1", 0) = 0 AND COALESCE("Q{i:02d}MP1", 0) = 0 AND COALESCE("R{i:02d}MP1", 0) = 0 AND COALESCE("T{i:02d}MP1", 0) = 0' for i in range(1, 13)])
    db.execute(text(f'DELETE FROM iszdta."BIKMP1" WHERE "YARMP1" = :yar AND {zero_check_mp1}'), {"yar": yar})

    zero_check_mp4 = " AND ".join([f'COALESCE("C{i:02d}MP4", 0) = 0 AND COALESCE("Q{i:02d}MP4", 0) = 0 AND COALESCE("R{i:02d}MP4", 0) = 0 AND COALESCE("T{i:02d}MP4", 0) = 0' for i in range(1, 13)])
    db.execute(text(f'DELETE FROM iszdta."BIKMP4" WHERE "YARMP4" = :yar AND {zero_check_mp4}'), {"yar": yar})

    # 4. Recompute BIKPW1 - BIKPW4 for target_months (APP110 ADDPW1-ADDPW4 & RNKPW1-RNKPW4)
    sorted_months = sorted(set(m for m in target_months if 1 <= m <= 12))
    for m in sorted_months:
        for pw_idx in range(1, 5):
            db.execute(text(f"""
                DELETE FROM iszdta."BIKPW{pw_idx}"
                WHERE "YARPW{pw_idx}" = :yar AND "CYMPW{pw_idx}" = :m
            """), {"yar": yar, "m": m})

        has_activity = db.execute(text(f"""
            SELECT 1 FROM iszdta."BIKMP1"
            WHERE "YARMP1" = :yar
              AND (COALESCE("Q{m:02d}MP1", 0) != 0 OR COALESCE("Q{m+12:02d}MP1", 0) != 0
                   OR COALESCE("C{m:02d}MP1", 0) != 0 OR COALESCE("R{m:02d}MP1", 0) != 0
                   OR COALESCE("T{m:02d}MP1", 0) != 0)
            LIMIT 1
        """), {"yar": yar}).scalar()
        if not has_activity:
            continue

        # Cumulative YTD range from Month 1 up to month m using (QO1-RO1), (QO2-RO2), (COS-RCS) (APP110 ADDPW1-4)
        ytd_months = list(range(1, m + 1))
        tq1_expr = " + ".join([f'(COALESCE("Q{x:02d}MP1", 0) - COALESCE("R{x:02d}MP1", 0))' for x in ytd_months])
        tq2_expr = " + ".join([f'(COALESCE("Q{x+12:02d}MP1", 0) - COALESCE("R{x+12:02d}MP1", 0))' for x in ytd_months])
        tct_expr = " + ".join([f'(COALESCE("C{x:02d}MP1", 0) - COALESCE("T{x:02d}MP1", 0))' for x in ytd_months])
        mq1_expr = f'(COALESCE("Q{m:02d}MP1", 0) - COALESCE("R{m:02d}MP1", 0))'
        mq2_expr = f'(COALESCE("Q{m+12:02d}MP1", 0) - COALESCE("R{m+12:02d}MP1", 0))'
        mct_expr = f'(COALESCE("C{m:02d}MP1", 0) - COALESCE("T{m:02d}MP1", 0))'
        prev_yar = yar - 1

        # APP110 ADDPW1 + RNKPW1: BIKPW1 (Vendor Ranking)
        db.execute(text(f"""
            INSERT INTO iszdta."BIKPW1" (
                "STSPW1", "CMPPW1", "BRNPW1", "VNOPW1", "YARPW1", "CYMPW1",
                "RK1PW1", "QT1PW1", "QT2PW1", "TQ1PW1", "TQ2PW1", "CSTPW1", "TCTPW1",
                "RK2PW1", "LQ1PW1", "LQ2PW1", "LT1PW1", "LT2PW1", "LCTPW1", "LTCPW1"
            )
            SELECT
                'A', sub.cmp, sub.brn, sub.vno, :yar, :m,
                ROW_NUMBER() OVER (PARTITION BY sub.cmp, sub.brn ORDER BY sub.cst DESC, sub.tct DESC, sub.vno ASC),
                sub.qt1, sub.qt2, sub.tq1, sub.tq2, sub.cst, sub.tct,
                COALESCE(prev."RK1PW1", 0), COALESCE(prev."QT1PW1", 0), COALESCE(prev."QT2PW1", 0),
                COALESCE(prev."TQ1PW1", 0), COALESCE(prev."TQ2PW1", 0), COALESCE(prev."CSTPW1", 0), COALESCE(prev."TCTPW1", 0)
            FROM (
                SELECT
                    TRIM("CMPMP1") AS cmp,
                    TRIM("BRNMP1") AS brn,
                    TRIM("VNOMP1") AS vno,
                    SUM({mq1_expr}) AS qt1,
                    SUM({mq2_expr}) AS qt2,
                    SUM({tq1_expr}) AS tq1,
                    SUM({tq2_expr}) AS tq2,
                    SUM({mct_expr}) AS cst,
                    SUM({tct_expr}) AS tct
                FROM iszdta."BIKMP1"
                WHERE "YARMP1" = :yar
                GROUP BY TRIM("CMPMP1"), TRIM("BRNMP1"), TRIM("VNOMP1")
                HAVING SUM({tct_expr}) != 0 OR SUM({mct_expr}) != 0 OR SUM({tq1_expr}) != 0
            ) sub
            LEFT JOIN iszdta."BIKPW1" prev
              ON TRIM(prev."CMPPW1") = sub.cmp AND TRIM(prev."BRNPW1") = sub.brn
             AND TRIM(prev."VNOPW1") = sub.vno AND prev."YARPW1" = :prev_yar AND prev."CYMPW1" = :m
        """), {"yar": yar, "prev_yar": prev_yar, "m": m})

        # APP110 ADDPW2 + RNKPW2: BIKPW2 (Product Ranking)
        db.execute(text(f"""
            INSERT INTO iszdta."BIKPW2" (
                "STSPW2", "CMPPW2", "BRNPW2", "ITNPW2", "YARPW2", "CYMPW2",
                "RK1PW2", "QT1PW2", "QT2PW2", "TQ1PW2", "TQ2PW2", "CSTPW2", "TCTPW2",
                "RK2PW2", "LQ1PW2", "LQ2PW2", "LT1PW2", "LT2PW2", "LCTPW2", "LTCPW2"
            )
            SELECT
                'A', sub.cmp, sub.brn, sub.itn, :yar, :m,
                ROW_NUMBER() OVER (PARTITION BY sub.cmp, sub.brn ORDER BY sub.cst DESC, sub.tct DESC, sub.itn ASC),
                sub.qt1, sub.qt2, sub.tq1, sub.tq2, sub.cst, sub.tct,
                COALESCE(prev."RK1PW2", 0), COALESCE(prev."QT1PW2", 0), COALESCE(prev."QT2PW2", 0),
                COALESCE(prev."TQ1PW2", 0), COALESCE(prev."TQ2PW2", 0), COALESCE(prev."CSTPW2", 0), COALESCE(prev."TCTPW2", 0)
            FROM (
                SELECT
                    TRIM("CMPMP1") AS cmp,
                    TRIM("BRNMP1") AS brn,
                    TRIM("ITNMP1") AS itn,
                    SUM({mq1_expr}) AS qt1,
                    SUM({mq2_expr}) AS qt2,
                    SUM({tq1_expr}) AS tq1,
                    SUM({tq2_expr}) AS tq2,
                    SUM({mct_expr}) AS cst,
                    SUM({tct_expr}) AS tct
                FROM iszdta."BIKMP1"
                WHERE "YARMP1" = :yar
                GROUP BY TRIM("CMPMP1"), TRIM("BRNMP1"), TRIM("ITNMP1")
                HAVING SUM({tct_expr}) != 0 OR SUM({mct_expr}) != 0 OR SUM({tq1_expr}) != 0
            ) sub
            LEFT JOIN iszdta."BIKPW2" prev
              ON TRIM(prev."CMPPW2") = sub.cmp AND TRIM(prev."BRNPW2") = sub.brn
             AND TRIM(prev."ITNPW2") = sub.itn AND prev."YARPW2" = :prev_yar AND prev."CYMPW2" = :m
        """), {"yar": yar, "prev_yar": prev_yar, "m": m})

        # APP110 ADDPW3 + RNKPW3: BIKPW3 (Vendor + Product Ranking)
        db.execute(text(f"""
            INSERT INTO iszdta."BIKPW3" (
                "STSPW3", "CMPPW3", "BRNPW3", "VNOPW3", "ITNPW3", "YARPW3", "CYMPW3",
                "RK1PW3", "QT1PW3", "QT2PW3", "TQ1PW3", "TQ2PW3", "CSTPW3", "TCTPW3",
                "RK2PW3", "LQ1PW3", "LQ2PW3", "LT1PW3", "LT2PW3", "LCTPW3", "LTCPW3"
            )
            SELECT
                'A', sub.cmp, sub.brn, sub.vno, sub.itn, :yar, :m,
                ROW_NUMBER() OVER (PARTITION BY sub.cmp, sub.brn, sub.vno ORDER BY sub.cst DESC, sub.tct DESC, sub.itn ASC),
                sub.qt1, sub.qt2, sub.tq1, sub.tq2, sub.cst, sub.tct,
                COALESCE(prev."RK1PW3", 0), COALESCE(prev."QT1PW3", 0), COALESCE(prev."QT2PW3", 0),
                COALESCE(prev."TQ1PW3", 0), COALESCE(prev."TQ2PW3", 0), COALESCE(prev."CSTPW3", 0), COALESCE(prev."TCTPW3", 0)
            FROM (
                SELECT
                    TRIM("CMPMP1") AS cmp,
                    TRIM("BRNMP1") AS brn,
                    TRIM("VNOMP1") AS vno,
                    TRIM("ITNMP1") AS itn,
                    SUM({mq1_expr}) AS qt1,
                    SUM({mq2_expr}) AS qt2,
                    SUM({tq1_expr}) AS tq1,
                    SUM({tq2_expr}) AS tq2,
                    SUM({mct_expr}) AS cst,
                    SUM({tct_expr}) AS tct
                FROM iszdta."BIKMP1"
                WHERE "YARMP1" = :yar
                GROUP BY TRIM("CMPMP1"), TRIM("BRNMP1"), TRIM("VNOMP1"), TRIM("ITNMP1")
                HAVING SUM({tct_expr}) != 0 OR SUM({mct_expr}) != 0 OR SUM({tq1_expr}) != 0
            ) sub
            LEFT JOIN iszdta."BIKPW3" prev
              ON TRIM(prev."CMPPW3") = sub.cmp AND TRIM(prev."BRNPW3") = sub.brn
             AND TRIM(prev."VNOPW3") = sub.vno AND TRIM(prev."ITNPW3") = sub.itn
             AND prev."YARPW3" = :prev_yar AND prev."CYMPW3" = :m
        """), {"yar": yar, "prev_yar": prev_yar, "m": m})

        # APP110 ADDPW4 + RNKPW4: BIKPW4 (Chassis / Serial Ranking; skip blank SERMP1)
        db.execute(text(f"""
            INSERT INTO iszdta."BIKPW4" (
                "STSPW4", "CMPPW4", "BRNPW4", "SERPW4", "YARPW4", "CYMPW4",
                "RK1PW4", "QT1PW4", "QT2PW4", "TQ1PW4", "TQ2PW4", "CSTPW4", "TCTPW4",
                "RK2PW4", "LQ1PW4", "LQ2PW4", "LT1PW4", "LT2PW4", "LCTPW4", "LTCPW4"
            )
            SELECT
                'A', sub.cmp, sub.brn, sub.ser, :yar, :m,
                ROW_NUMBER() OVER (PARTITION BY sub.cmp, sub.brn ORDER BY sub.cst DESC, sub.tct DESC, sub.ser ASC),
                sub.qt1, sub.qt2, sub.tq1, sub.tq2, sub.cst, sub.tct,
                COALESCE(prev."RK1PW4", 0), COALESCE(prev."QT1PW4", 0), COALESCE(prev."QT2PW4", 0),
                COALESCE(prev."TQ1PW4", 0), COALESCE(prev."TQ2PW4", 0), COALESCE(prev."CSTPW4", 0), COALESCE(prev."TCTPW4", 0)
            FROM (
                SELECT
                    TRIM("CMPMP1") AS cmp,
                    TRIM("BRNMP1") AS brn,
                    TRIM("SERMP1") AS ser,
                    SUM({mq1_expr}) AS qt1,
                    SUM({mq2_expr}) AS qt2,
                    SUM({tq1_expr}) AS tq1,
                    SUM({tq2_expr}) AS tq2,
                    SUM({mct_expr}) AS cst,
                    SUM({tct_expr}) AS tct
                FROM iszdta."BIKMP1"
                WHERE "YARMP1" = :yar
                  AND TRIM(COALESCE("SERMP1", '')) != ''
                GROUP BY TRIM("CMPMP1"), TRIM("BRNMP1"), TRIM("SERMP1")
                HAVING SUM({tct_expr}) != 0 OR SUM({mct_expr}) != 0 OR SUM({tq1_expr}) != 0
            ) sub
            LEFT JOIN iszdta."BIKPW4" prev
              ON TRIM(prev."CMPPW4") = sub.cmp AND TRIM(prev."BRNPW4") = sub.brn
             AND TRIM(prev."SERPW4") = sub.ser AND prev."YARPW4" = :prev_yar AND prev."CYMPW4" = :m
        """), {"yar": yar, "prev_yar": prev_yar, "m": m})


@router.post("/app110c/process")
def process_app110c_batch(req: APP110CProcessRequest, db: Session = Depends(get_db)):
    """
    Execute AS/400 APP110C CLP Batch Processing (APP110 + APP111-APP118):
    1. Transfers active pending Goods Receipts (BIKPT1) into Purchase Analysis Master (BIKMP3)
       and updates CNVPT1 = 'P'.
    2. Accumulates monthly totals in BIKMP1, BIKMP4, BIKMP2.
    3. Recomputes monthly & YTD summaries and rankings in BIKPW1, BIKPW2, BIKPW3, BIKPW4.
    """
    # 0. Clean up any cancelled BIKPT1 records (STSPT1 IN ('I', 'C')) from BIKMP3
    db.execute(text("""
        UPDATE iszdta."BIKPT1"
        SET "CNVPT1" = ''
        WHERE COALESCE(TRIM("STSPT1"), '') IN ('I', 'C')
          AND COALESCE(TRIM("CNVPT1"), '') != ''
    """))
    db.execute(text("""
        DELETE FROM iszdta."BIKMP3" mp
        USING iszdta."BIKPT1" pt
        WHERE mp."YARMP3" = pt."YARPT1"
          AND TRIM(mp."CMPMP3") = TRIM(pt."CMPPT1")
          AND TRIM(mp."BRNMP3") = TRIM(pt."BRNPT1")
          AND TRIM(mp."DCDMP3") = TRIM(pt."DCDPT1")
          AND mp."DNOMP3" = pt."DNOPT1"
          AND mp."SEQMP3" = pt."SEQPT1"
          AND COALESCE(TRIM(pt."STSPT1"), '') IN ('I', 'C')
    """))

    # 1. Build base filter (APP110C OPNQRYF: DODPT1 *GE 260100 *AND DODPT1 *LE 999999)
    base_conds = [
        'pt."DODPT1" >= 260100 AND pt."DODPT1" <= 999999',
        "COALESCE(TRIM(pt.\"STSPT1\"), '') NOT IN ('I', 'C')"
    ]
    params: Dict[str, Any] = {}

    if req.company_code and req.company_code.strip():
        base_conds.append('TRIM(pt."CMPPT1") = :cmp')
        params["cmp"] = req.company_code.strip()

    if req.branch_code and req.branch_code.strip():
        base_conds.append('TRIM(pt."BRNPT1") = :brn')
        params["brn"] = req.branch_code.strip()

    if req.fiscal_year:
        base_conds.append('pt."YARPT1" = :yar')
        params["yar"] = req.fiscal_year

    if req.month and 1 <= req.month <= 12:
        yar_val = req.fiscal_year or 26
        start_dod = yar_val * 10000 + req.month * 100
        end_dod = yar_val * 10000 + req.month * 100 + 99
        base_conds.append('pt."DODPT1" >= :start_dod AND pt."DODPT1" <= :end_dod')
        params["start_dod"] = start_dod
        params["end_dod"] = end_dod

    if req.cutoff_date and req.cutoff_date > 0:
        base_conds.append('pt."DODPT1" <= :cutoff')
        params["cutoff"] = req.cutoff_date

    # Step 1 of APP110C: CALL PGM(APP11A) resets CNVPT1 = '' for DODPT1 260100..999999 when running full batch
    if not req.selected_keys or len(req.selected_keys) == 0:
        base_where = " AND ".join(base_conds)
        db.execute(text(f'UPDATE iszdta."BIKPT1" pt SET "CNVPT1" = \'\' WHERE {base_where}'), params)

    conditions = base_conds + [
        "(pt.\"CNVPT1\" IS NULL OR TRIM(pt.\"CNVPT1\") = '' OR pt.\"CNVPT1\" != 'P')"
    ]
    where_clause = " AND ".join(conditions)

    # 2. Select pending items to process
    sql_pending = text(f"""
        SELECT 
            pt."STSPT1", pt."YARPT1", pt."CMPPT1", pt."BRNPT1", pt."DCDPT1", pt."DNOPT1", pt."SEQPT1", pt."DODPT1",
            pt."DEPPT1", pt."RRCPT1", pt."RDRPT1", pt."RSRPT1", pt."RCDPT1", pt."RNOPT1", pt."RSQPT1", pt."RDVPT1",
            pt."RATPT1", pt."SERPT1", pt."VNOPT1", pt."REGPT1", pt."AREPT1", pt."SUBPT1", pt."AMPPT1", pt."VTPPT1",
            pt."AGPPT1", pt."ASGPT1", pt."ATPPT1", pt."ARNPT1", pt."ORTPT1", pt."CPSPT1", pt."SDTPT1", pt."CRTPT1",
            pt."TTPPT1", pt."RDCPT1", pt."RDNPT1", pt."LCPT1", pt."RSEPT1", pt."RDTPT1", pt."DDTPT1", pt."SHPPT1",
            pt."SBNPT1", pt."PRDPT1", pt."COLPT1", pt."PURPT1", pt."STKPT1", pt."QTPPT1", pt."QO1PT1", pt."QO2PT1",
            pt."QR1PT1", pt."QR2PT1", pt."CYTPT1", pt."CYRPT1", pt."UC1PT1", pt."UC2PT1", pt."AC1PT1", pt."AC2PT1",
            pt."AT1PT1", pt."AT2PT1", pt."MOVPT1", pt."FWHPT1", pt."TWHPT1", pt."NTEPT1", pt."VATPT1", pt."VTEPT1",
            pt."VPCPT1", pt."VAMPT1", pt."VDNPT1", pt."PRTPT1", pt."CQTPT1", pt."LOTPT1", pt."ABBPT1"
        FROM iszdta."BIKPT1" pt
        WHERE {where_clause}
    """)
    rows = db.execute(sql_pending, params).mappings().all()

    if not rows:
        return {
            "success": True,
            "processed_count": 0,
            "total_amount": 0.0,
            "message": "ไม่มีรายการรับสินค้าที่รอประมวลผลตามเงื่อนไขที่กำหนด"
        }

    processed_count = 0
    total_amount = 0.0
    affected_months: set[int] = set()
    if req.month and 1 <= req.month <= 12:
        affected_months.add(req.month)
    target_yar = int(req.fiscal_year or 26)

    sql_insert_mp3 = text("""
        INSERT INTO iszdta."BIKMP3" (
            "STSMP3", "YARMP3", "CMPMP3", "DCDMP3", "DNOMP3", "SEQMP3", "DODMP3", "BRNMP3",
            "DEPMP3", "RRCMP3", "RDRMP3", "RSRMP3", "RCDMP3", "RNOMP3", "RSQMP3", "RDVMP3",
            "RATMP3", "SERMP3", "VNOMP3", "REGMP3", "AREMP3", "SUBMP3", "AMPMP3", "VTPMP3",
            "AGPMP3", "ASGMP3", "ATPMP3", "ARNMP3", "ORTMP3", "CPSMP3", "SDTMP3", "CRTMP3",
            "TTPMP3", "RDCMP3", "RDNMP3", "LCMP3", "RSEMP3", "RDTMP3", "DDTMP3", "SHPMP3",
            "SBNMP3", "PRDMP3", "COLMP3", "PURMP3", "STKMP3", "QTPMP3", "QT1MP3", "QT2MP3",
            "QR1MP3", "QR2MP3", "CYTMP3", "CYRMP3", "UC1MP3", "UC2MP3", "AC1MP3", "AC2MP3",
            "AT1MP3", "AT2MP3", "MOVMP3", "FWHMP3", "TWHMP3", "NTEMP3", "VATMP3", "VTEMP3",
            "VPCMP3", "VAMMP3", "VDNMP3", "PRTMP3", "CVTMP3", "CQTMP3", "LOTMP3", "ABBMP3"
        ) VALUES (
            :sts, :yar, :cmp, :dcd, :dno, :seq, :dod, :brn,
            :dep, :rrc, :rdr, :rsr, :rcd, :rno, :rsq, :rdv,
            :rat, :ser, :vno, :reg, :are, :sub, :amp, :vtp,
            :agp, :asg, :atp, :arn, :ort, :cps, :sdt, :crt,
            :ttp, :rdc, :rdn, :lc,  :rse, :rdt, :ddt, :shp,
            :sbn, :prd, :col, :pur, :stk, :qtp, :qt1, :qt2,
            :qr1, :qr2, :cyt, :cyr, :uc1, :uc2, :ac1, :ac2,
            :at1, :at2, :mov, :fwh, :twh, :nte, :vat, :vte,
            :vpc, :vam, :vdn, :prt, '',   :cqt, :lot, :abb
        )
    """)

    sql_delete_existing_mp3 = text("""
        DELETE FROM iszdta."BIKMP3"
        WHERE "YARMP3" = :yar AND TRIM("CMPMP3") = :cmp AND TRIM("BRNMP3") = :brn
          AND TRIM("DCDMP3") = :dcd AND "DNOMP3" = :dno AND "SEQMP3" = :seq
    """)

    sql_update_pt1 = text("""
        UPDATE iszdta."BIKPT1"
        SET "CNVPT1" = 'P'
        WHERE "YARPT1" = :yar AND TRIM("CMPPT1") = :cmp AND TRIM("BRNPT1") = :brn
          AND TRIM("DCDPT1") = :dcd AND "DNOPT1" = :dno AND "SEQPT1" = :seq
    """)

    for row in rows:
        yar = int(row["YARPT1"] or 26)
        target_yar = yar
        cmp = (row["CMPPT1"] or "").strip()
        brn = (row["BRNPT1"] or "").strip()
        dcd = (row["DCDPT1"] or "").strip()
        dno = int(row["DNOPT1"] or 0)
        seq = int(row["SEQPT1"] or 0)
        dod = int(row["DODPT1"] or 0)

        # Check filter if specific selected_keys were given
        if req.selected_keys and len(req.selected_keys) > 0:
            k = f"{dcd}|{dno}|{seq}"
            if k not in req.selected_keys:
                continue

        dod_str = f"{dod:06d}"
        if len(dod_str) == 6 and dod_str[2:4].isdigit():
            m_val = int(dod_str[2:4])
            if 1 <= m_val <= 12:
                affected_months.add(m_val)

        amt = float(row["AT1PT1"] or 0)
        ac1_val = float(row["AC1PT1"] if row["AC1PT1"] is not None else amt)
        qr1_val = float(row["QR1PT1"] if row["QR1PT1"] is not None else (row["QO1PT1"] or 0))
        qo1_val = float(row["QO1PT1"] if row["QO1PT1"] is not None else qr1_val)
        total_amount += amt

        # Delete any existing record in BIKMP3 to avoid duplicates
        db.execute(sql_delete_existing_mp3, {
            "yar": yar, "cmp": cmp, "brn": brn, "dcd": dcd, "dno": dno, "seq": seq
        })

        # Insert into BIKMP3
        db.execute(sql_insert_mp3, {
            "sts": "A",
            "yar": yar,
            "cmp": cmp,
            "dcd": dcd,
            "dno": dno,
            "seq": seq,
            "dod": dod,
            "brn": brn,
            "dep": row["DEPPT1"] or "",
            "rrc": row["RRCPT1"] or "",
            "rdr": int(row["RDRPT1"] or 0),
            "rsr": int(row["RSRPT1"] or 0),
            "rcd": row["RCDPT1"] or "",
            "rno": row["RNOPT1"] or "",
            "rsq": int(row["RSQPT1"] or 0),
            "rdv": int(row["RDVPT1"] or 0),
            "rat": float(row["RATPT1"] or 0),
            "ser": row["SERPT1"] or "",
            "vno": row["VNOPT1"] or "",
            "reg": row["REGPT1"] or "",
            "are": row["AREPT1"] or "",
            "sub": row["SUBPT1"] or "",
            "amp": row["AMPPT1"] or "",
            "vtp": row["VTPPT1"] or "",
            "agp": row["AGPPT1"] or "",
            "asg": row["ASGPT1"] or "",
            "atp": row["ATPPT1"] or "",
            "arn": row["ARNPT1"] or "",
            "ort": row["ORTPT1"] or "",
            "cps": row["CPSPT1"] or "",
            "sdt": int(row["SDTPT1"] or 0),
            "crt": int(row["CRTPT1"] or 0),
            "ttp": row["TTPPT1"] or "",
            "rdc": row["RDCPT1"] or "",
            "rdn": int(row["RDNPT1"] or 0),
            "lc":  row["LCPT1"] or "",
            "rse": int(row["RSEPT1"] or 0),
            "rdt": int(row["RDTPT1"] or 0),
            "ddt": int(row["DDTPT1"] or 0),
            "shp": row["SHPPT1"] or "",
            "sbn": row["SBNPT1"] or "",
            "prd": row["PRDPT1"] or "",
            "col": row["COLPT1"] or "",
            "pur": row["PURPT1"] or "",
            "stk": row["STKPT1"] or "",
            "qtp": row["QTPPT1"] or "",
            "qt1": qo1_val,
            "qt2": float(row["QO2PT1"] or 0),
            "qr1": qr1_val,
            "qr2": float(row["QR2PT1"] or 0),
            "cyt": row["CYTPT1"] or "",
            "cyr": float(row["CYRPT1"] or 0),
            "uc1": float(row["UC1PT1"] or 0),
            "uc2": float(row["UC2PT1"] or 0),
            "ac1": ac1_val,
            "ac2": float(row["AC2PT1"] or 0),
            "at1": amt,
            "at2": float(row["AT2PT1"] or 0),
            "mov": row["MOVPT1"] or "",
            "fwh": row["FWHPT1"] or row["TWHPT1"] or "W00",
            "twh": row["TWHPT1"] or row["FWHPT1"] or "W00",
            "nte": row["NTEPT1"] or "",
            "vat": row["VATPT1"] or "",
            "vte": row["VTEPT1"] or "",
            "vpc": float(row["VPCPT1"] or 0),
            "vam": float(row["VAMPT1"] or 0),
            "vdn": float(row["VDNPT1"] or 0),
            "prt": row["PRTPT1"] or "",
            "cqt": float(row["CQTPT1"] or 0),
            "lot": int(row["LOTPT1"] or 0),
            "abb": row["ABBPT1"] or ""
        })

        # Mark CNVPT1 = 'P' in BIKPT1
        db.execute(sql_update_pt1, {
            "yar": yar, "cmp": cmp, "brn": brn, "dcd": dcd, "dno": dno, "seq": seq
        })

        processed_count += 1

    # 3. Rebuild monthly accumulations (BIKMP1, BIKMP4, BIKMP2) and rankings (BIKPW1-BIKPW4)
    # Keep Month 01 historical summary (migrated from AS/400 ISZDTA1) intact; rebuild Months 2..12 from BIKMP3
    rebuild_months = [m for m in sorted(affected_months) if 2 <= m <= 12]
    if rebuild_months:
        _rebuild_app110c_summaries_and_rankings(db, yar=target_yar, target_months=rebuild_months)

    db.commit()

    return {
        "success": True,
        "processed_count": processed_count,
        "total_amount": round(total_amount, 2),
        "message": f"ประมวลผลโอนรายการรับสินค้าและคำนวณข้อมูลระบบวิเคราะห์จัดซื้อสำเร็จ {processed_count} รายการ (ยอดเงินรวม {total_amount:,.2f} บาท)"
    }


@router.post("/app110c/reset")
def reset_app110c_status(req: APP110CResetRequest, db: Session = Depends(get_db)):
    """
    Execute APP11A step of APP110C (OPNQRYF QRYSLT('DODPT1 *GE 260100 *AND DODPT1 *LE 999999')):
    Reset receipt transfer status (CNVPT1 = '') and clean up BIKMP3 & monthly summaries for re-processing.
    """
    if req.selected_keys and len(req.selected_keys) > 0:
        reset_count = 0
        for k in req.selected_keys:
            parts = k.split("|")
            if len(parts) == 3:
                dcd, dno, seq = parts[0], int(parts[1]), int(parts[2])
                res = db.execute(text("""
                    UPDATE iszdta."BIKPT1"
                    SET "CNVPT1" = ''
                    WHERE TRIM("DCDPT1") = :dcd AND "DNOPT1" = :dno AND "SEQPT1" = :seq
                      AND COALESCE(TRIM("STSPT1"), '') NOT IN ('I', 'C')
                """), {"dcd": dcd, "dno": dno, "seq": seq})
                db.execute(text("""
                    DELETE FROM iszdta."BIKMP3"
                    WHERE TRIM("DCDMP3") = :dcd AND "DNOMP3" = :dno AND "SEQMP3" = :seq
                """), {"dcd": dcd, "dno": dno, "seq": seq})
                reset_count += res.rowcount
    else:
        yar = req.fiscal_year or 26
        if req.month and 1 <= req.month <= 12:
            start_dod = yar * 10000 + req.month * 100
            end_dod = yar * 10000 + req.month * 100 + 99
            target_months = list(range(req.month, 13))
        else:
            start_dod = 260100
            end_dod = 999999
            target_months = list(range(2, 13))

        pt_conds = [
            '"DODPT1" >= :start_dod AND "DODPT1" <= :end_dod',
            "COALESCE(TRIM(\"STSPT1\"), '') NOT IN ('I', 'C')"
        ]
        mp3_conds = ['"DODMP3" >= :start_dod AND "DODMP3" <= :end_dod']
        params: Dict[str, Any] = {"start_dod": start_dod, "end_dod": end_dod}

        if req.company_code and req.company_code.strip():
            pt_conds.append('TRIM("CMPPT1") = :cmp')
            mp3_conds.append('TRIM("CMPMP3") = :cmp')
            params["cmp"] = req.company_code.strip()
        if req.branch_code and req.branch_code.strip():
            pt_conds.append('TRIM("BRNPT1") = :brn')
            mp3_conds.append('TRIM("BRNMP3") = :brn')
            params["brn"] = req.branch_code.strip()

        db.execute(text("""
            UPDATE iszdta."BIKPT1"
            SET "CNVPT1" = ''
            WHERE COALESCE(TRIM("STSPT1"), '') IN ('I', 'C')
              AND COALESCE(TRIM("CNVPT1"), '') != ''
        """))
        res = db.execute(text(f"""
            UPDATE iszdta."BIKPT1"
            SET "CNVPT1" = ''
            WHERE {' AND '.join(pt_conds)}
        """), params)
        reset_count = res.rowcount
        db.execute(text(f"""
            DELETE FROM iszdta."BIKMP3"
            WHERE {' AND '.join(mp3_conds)}
        """), params)

        _rebuild_app110c_summaries_and_rankings(db, yar=yar, target_months=target_months)
        db.commit()

        scope_label = f"เดือน {req.month:02d}/{yar}" if (req.month and 1 <= req.month <= 12) else "ทั้งหมด"
        return {
            "success": True,
            "reset_count": reset_count,
            "message": f"อัปเดตสถานะรอประมวลผล ({scope_label}) เรียบร้อยแล้ว {reset_count} รายการ"
        }

    _rebuild_app110c_summaries_and_rankings(db, yar=req.fiscal_year or 26, target_months=list(range(2, 13)))
    db.commit()

    return {
        "success": True,
        "reset_count": reset_count,
        "message": f"ย้อนสถานะรายการรับสินค้ากลับเป็น 'รอประมวลผล' เรียบร้อยแล้ว {reset_count} รายการ"
    }


# ─────────────────────────────────────────────────────────────────────────────
# Helper Date Functions for PUR110C - PUR140C
# ─────────────────────────────────────────────────────────────────────────────
def _format_as400_dmy(num_date: Optional[Any]) -> str:
    """Format AS/400 numeric YYMMDD or YYYYMMDD to DD/MM/YY string"""
    if num_date is None:
        return ""
    try:
        val = int(num_date)
        if val == 0:
            return ""
        s = str(val).zfill(6)
        if len(s) == 6:
            yy, mm, dd = s[0:2], s[2:4], s[4:6]
            return f"{dd}/{mm}/{yy}"
        elif len(s) == 8:
            yyyy, mm, dd = s[0:4], s[4:6], s[6:8]
            return f"{dd}/{mm}/{yyyy[2:]}"
    except Exception:
        pass
    return str(num_date)


def _parse_dmy_to_yymmdd(date_str: Optional[str]) -> Optional[int]:
    """Parse user date string (DD/MM/YY or DD/MM/YYYY or DDMMYY) to AS/400 YYMMDD integer"""
    if not date_str or not date_str.strip():
        return None
    clean = date_str.strip().replace("/", "").replace("-", "")
    try:
        if len(clean) == 6:
            # Assumes DDMMYY -> convert to YYMMDD
            dd, mm, yy = clean[0:2], clean[2:4], clean[4:6]
            return int(f"{yy}{mm}{dd}")
        elif len(clean) == 8:
            # Assumes DDMMYYYY -> convert to YYMMDD
            dd, mm, yyyy = clean[0:2], clean[2:4], clean[4:8]
            return int(f"{yyyy[2:]}{mm}{dd}")
    except Exception:
        pass
    return None


# ─────────────────────────────────────────────────────────────────────────────
# PUR110C: รายงาน ตรวจสอบใบสั่งซื้อวัตถุดิบประจำวัน (Listing Daily Purchase Order)
# Blueprint: AS/400 Library DAYSRC (PUR110C / PUR110 / PUR110S / PUR110PT)
# Database: iszdta."BIKOT3" JOIN BIKVM1, BIKPM1
# ─────────────────────────────────────────────────────────────────────────────
@router.get("/pur110c")
def get_pur110c_report(
    company_code: str = Query("99"),
    branch_code: str = Query(""),
    date: Optional[str] = Query(None),
    order_type: str = Query("3", description="1-Car, 2-Other, 3-Both"),
    search: Optional[str] = Query(None),
    sort_by: str = Query("1", description="1-By Code/Order No, 2-By Date"),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if company_code.strip():
        conditions.append('TRIM(o."CMPOT3") = :cmp')
        params["cmp"] = company_code.strip()

    if branch_code.strip():
        conditions.append('TRIM(o."BRNOT3") = :brn')
        params["brn"] = branch_code.strip()

    date_num = _parse_dmy_to_yymmdd(date)
    if date_num is not None:
        conditions.append('o."ODTOT3" = :odt')
        params["odt"] = date_num

    if order_type == "1":
        # รถยนต์
        conditions.append('TRIM(o."DCDOT3") IN (\'501\', \'502\')')
    elif order_type == "2":
        # อื่นๆ / อะไหล่
        conditions.append('TRIM(o."DCDOT3") NOT IN (\'501\', \'502\')')

    if search and search.strip():
        s = f"%{search.strip()}%"
        conditions.append("""(
            CAST(o."ORDOT3" AS TEXT) ILIKE :s
            OR TRIM(o."VNOOT3") ILIKE :s
            OR TRIM(v."TNMVM1") ILIKE :s
            OR TRIM(o."PRDOT3") ILIKE :s
            OR TRIM(pm."TN1PM1") ILIKE :s
            OR TRIM(o."SEROT3") ILIKE :s
        )""")
        params["s"] = s

    where_clause = " AND ".join(conditions)

    order_clause = (
        'ORDER BY o."ODTOT3" DESC, o."ORDOT3" ASC, o."SEQOT3" ASC'
        if sort_by == "2"
        else 'ORDER BY o."DCDOT3" ASC, o."ORDOT3" ASC, o."SEQOT3" ASC'
    )

    sql = text(f"""
        SELECT 
            COALESCE(o."STSOT3", 'A') AS status,
            TRIM(o."CMPOT3") AS company_code,
            TRIM(o."BRNOT3") AS branch_code,
            TRIM(o."DCDOT3") AS doc_code,
            o."ORDOT3" AS order_no,
            o."SEQOT3" AS seq,
            o."ODTOT3" AS order_date_num,
            o."SDTOT3" AS ship_date_num,
            TRIM(o."VNOOT3") AS vendor_code,
            COALESCE(TRIM(v."TNMVM1"), TRIM(o."VNOOT3")) AS vendor_name,
            TRIM(o."PRDOT3") AS item_code,
            COALESCE(TRIM(pm."TN1PM1"), TRIM(o."PRDOT3")) AS item_name,
            TRIM(o."SEROT3") AS frame_no,
            COALESCE(o."QO1OT3", 0) AS order_qty,
            COALESCE(TRIM(pm."UE1PM1"), TRIM(pm."UT1PM1"), 'ชิ้น') AS unit_name,
            COALESCE(o."UC1OT3", 0) AS unit_price,
            (COALESCE(o."QO1OT3", 0) * COALESCE(o."UC1OT3", 0)) AS total_amount,
            TRIM(o."TWHOT3") AS warehouse,
            TRIM(o."DEPOT3") AS dept_code
        FROM iszdta."BIKOT3" o
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(v."VNOVM1") = TRIM(o."VNOOT3")
        LEFT JOIN iszdta."BIKPM1" pm ON TRIM(pm."ITNPM1") = TRIM(o."PRDOT3")
        WHERE {where_clause}
        {order_clause}
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()

    # Total count and sum
    sql_totals = text(f"""
        SELECT 
            COUNT(*) AS total_count,
            COALESCE(SUM(COALESCE(o."QO1OT3", 0) * COALESCE(o."UC1OT3", 0)), 0) AS total_sum
        FROM iszdta."BIKOT3" o
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(v."VNOVM1") = TRIM(o."VNOOT3")
        LEFT JOIN iszdta."BIKPM1" pm ON TRIM(pm."ITNPM1") = TRIM(o."PRDOT3")
        WHERE {where_clause}
    """)
    totals = db.execute(sql_totals, params).mappings().fetchone()

    items = []
    for r in rows:
        item = dict(r)
        item["order_no"] = int(item["order_no"]) if item["order_no"] is not None else 0
        item["seq"] = int(item["seq"]) if item["seq"] is not None else 1
        item["order_qty"] = float(item["order_qty"])
        item["unit_price"] = float(item["unit_price"])
        item["total_amount"] = float(item["total_amount"])
        item["order_date"] = _format_as400_dmy(item["order_date_num"])
        item["ship_date"] = _format_as400_dmy(item["ship_date_num"])
        items.append(item)

    return {
        "items": items,
        "total": int(totals["total_count"] if totals else 0),
        "total_amount": float(totals["total_sum"] if totals else 0),
    }


# ─────────────────────────────────────────────────────────────────────────────
# PUR120C: รายงาน ตรวจสอบการเคลื่อนไหวประจำวันระบบเจ้าหนี้ (Listing Daily A/P Movement)
# Blueprint: AS/400 Library DAYSRC (PUR120C / PUR120 / PUR120S / PUR120PT)
# Database: iszdta."BIKPT1" JOIN BIKVM1, BIKPM1
# ─────────────────────────────────────────────────────────────────────────────
@router.get("/pur120c")
def get_pur120c_report(
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    date: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if company_code.strip():
        conditions.append('TRIM(p."CMPPT1") = :cmp')
        params["cmp"] = company_code.strip()

    if branch_code.strip():
        conditions.append('TRIM(p."BRNPT1") = :brn')
        params["brn"] = branch_code.strip()

    date_num = _parse_dmy_to_yymmdd(date)
    if date_num is not None:
        conditions.append('p."DODPT1" = :dod')
        params["dod"] = date_num

    if search and search.strip():
        s = f"%{search.strip()}%"
        conditions.append("""(
            CAST(p."DNOPT1" AS TEXT) ILIKE :s
            OR TRIM(p."DCDPT1") ILIKE :s
            OR TRIM(p."VNOPT1") ILIKE :s
            OR TRIM(v."TNMVM1") ILIKE :s
            OR TRIM(p."PRDPT1") ILIKE :s
            OR TRIM(pm."TN1PM1") ILIKE :s
            OR CAST(p."RDNPT1" AS TEXT) ILIKE :s
        )""")
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            COALESCE(p."STSPT1", 'A') AS status,
            TRIM(p."CMPPT1") AS company_code,
            TRIM(p."BRNPT1") AS branch_code,
            TRIM(p."DCDPT1") AS doc_code,
            p."DNOPT1" AS doc_no,
            p."SEQPT1" AS seq,
            p."DODPT1" AS doc_date_num,
            TRIM(p."VNOPT1") AS vendor_code,
            COALESCE(TRIM(v."TNMVM1"), TRIM(p."VNOPT1")) AS vendor_name,
            p."RDNPT1" AS ref_po_no,
            p."RDTPT1" AS receipt_date_num,
            p."DDTPT1" AS due_date_num,
            TRIM(p."PRDPT1") AS item_code,
            COALESCE(TRIM(pm."TN1PM1"), TRIM(p."PRDPT1")) AS item_name,
            COALESCE(p."QO1PT1", 0) AS received_qty,
            COALESCE(TRIM(pm."UT1PM1"), 'ชิ้น') AS unit_name,
            COALESCE(p."UC1PT1", 0) AS unit_cost,
            COALESCE(p."AT1PT1", 0) AS voucher_amount,
            TRIM(p."CYTPT1") AS currency,
            TRIM(p."SERPT1") AS serial_no,
            TRIM(p."TWHPT1") AS warehouse
        FROM iszdta."BIKPT1" p
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(v."VNOVM1") = TRIM(p."VNOPT1")
        LEFT JOIN iszdta."BIKPM1" pm ON TRIM(pm."ITNPM1") = TRIM(p."PRDPT1")
        WHERE {where_clause}
        ORDER BY p."DCDPT1" ASC, p."DNOPT1" ASC, p."SEQPT1" ASC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()

    sql_totals = text(f"""
        SELECT 
            COUNT(*) AS total_count,
            COALESCE(SUM(COALESCE(p."AT1PT1", 0)), 0) AS total_sum
        FROM iszdta."BIKPT1" p
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(v."VNOVM1") = TRIM(p."VNOPT1")
        LEFT JOIN iszdta."BIKPM1" pm ON TRIM(pm."ITNPM1") = TRIM(p."PRDPT1")
        WHERE {where_clause}
    """)
    totals = db.execute(sql_totals, params).mappings().fetchone()

    items = []
    for r in rows:
        item = dict(r)
        item["doc_no"] = int(item["doc_no"]) if item["doc_no"] is not None else 0
        item["seq"] = int(item["seq"]) if item["seq"] is not None else 1
        item["ref_po_no"] = int(item["ref_po_no"]) if item["ref_po_no"] is not None and int(item["ref_po_no"]) > 0 else None
        item["received_qty"] = float(item["received_qty"])
        item["unit_cost"] = float(item["unit_cost"])
        item["voucher_amount"] = float(item["voucher_amount"])
        item["doc_date"] = _format_as400_dmy(item["doc_date_num"])
        item["receipt_date"] = _format_as400_dmy(item["receipt_date_num"])
        item["due_date"] = _format_as400_dmy(item["due_date_num"])
        items.append(item)

    return {
        "items": items,
        "total": int(totals["total_count"] if totals else 0),
        "total_amount": float(totals["total_sum"] if totals else 0),
    }


# ─────────────────────────────────────────────────────────────────────────────
# PUR130C: รายงาน ตรวจสอบใบกำกับภาษีประจำวัน / การเคลื่อนไหวรายคลัง
# Blueprint: AS/400 Library DAYSRC (PUR130C / PUR130 / PUR130S / PUR130PT)
# Database: iszdta."BIKPT1" JOIN BIKVM1, BIKPM1
# ─────────────────────────────────────────────────────────────────────────────
@router.get("/pur130c")
def get_pur130c_report(
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    vendor_code: Optional[str] = Query(None),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    sort_by: str = Query("1", description="1-By Warehouse, 2-By Vendor"),
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if company_code.strip():
        conditions.append('TRIM(p."CMPPT1") = :cmp')
        params["cmp"] = company_code.strip()

    if branch_code.strip():
        conditions.append('TRIM(p."BRNPT1") = :brn')
        params["brn"] = branch_code.strip()

    if vendor_code and vendor_code.strip():
        conditions.append('TRIM(p."VNOPT1") = :vno')
        params["vno"] = vendor_code.strip()

    from_d = _parse_dmy_to_yymmdd(from_date)
    if from_d is not None:
        conditions.append('p."DODPT1" >= :from_d')
        params["from_d"] = from_d

    to_d = _parse_dmy_to_yymmdd(to_date)
    if to_d is not None:
        conditions.append('p."DODPT1" <= :to_d')
        params["to_d"] = to_d

    if search and search.strip():
        s = f"%{search.strip()}%"
        conditions.append("""(
            CAST(p."DNOPT1" AS TEXT) ILIKE :s
            OR TRIM(p."DCDPT1") ILIKE :s
            OR TRIM(p."VNOPT1") ILIKE :s
            OR TRIM(v."TNMVM1") ILIKE :s
            OR TRIM(p."PRDPT1") ILIKE :s
            OR TRIM(pm."TN1PM1") ILIKE :s
            OR TRIM(p."TWHPT1") ILIKE :s
        )""")
        params["s"] = s

    where_clause = " AND ".join(conditions)

    order_clause = (
        'ORDER BY TRIM(v."TNMVM1") ASC, p."DCDPT1" ASC, p."DNOPT1" ASC, p."SEQPT1" ASC'
        if sort_by == "2"
        else 'ORDER BY COALESCE(TRIM(p."TWHPT1"), TRIM(p."FWHPT1"), \'01\') ASC, p."DCDPT1" ASC, p."DNOPT1" ASC, p."SEQPT1" ASC'
    )

    sql = text(f"""
        SELECT 
            COALESCE(p."STSPT1", 'A') AS status,
            TRIM(p."CMPPT1") AS company_code,
            TRIM(p."BRNPT1") AS branch_code,
            COALESCE(TRIM(p."TWHPT1"), TRIM(p."FWHPT1"), '01') AS warehouse,
            TRIM(p."DCDPT1") AS doc_code,
            p."DNOPT1" AS doc_no,
            p."SEQPT1" AS seq,
            p."DODPT1" AS doc_date_num,
            TRIM(p."VNOPT1") AS vendor_code,
            COALESCE(TRIM(v."TNMVM1"), TRIM(p."VNOPT1")) AS vendor_name,
            TRIM(p."PRDPT1") AS item_code,
            COALESCE(TRIM(pm."TN1PM1"), TRIM(p."PRDPT1")) AS item_name,
            COALESCE(p."QO1PT1", 0) AS quantity,
            COALESCE(TRIM(pm."UT1PM1"), 'ชิ้น') AS unit_name,
            COALESCE(p."UC1PT1", 0) AS unit_price,
            COALESCE(p."AT1PT1", 0) AS total_amount
        FROM iszdta."BIKPT1" p
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(v."VNOVM1") = TRIM(p."VNOPT1")
        LEFT JOIN iszdta."BIKPM1" pm ON TRIM(pm."ITNPM1") = TRIM(p."PRDPT1")
        WHERE {where_clause}
        {order_clause}
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()

    sql_totals = text(f"""
        SELECT 
            COUNT(*) AS total_count,
            COALESCE(SUM(COALESCE(p."AT1PT1", 0)), 0) AS total_sum
        FROM iszdta."BIKPT1" p
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(v."VNOVM1") = TRIM(p."VNOPT1")
        LEFT JOIN iszdta."BIKPM1" pm ON TRIM(pm."ITNPM1") = TRIM(p."PRDPT1")
        WHERE {where_clause}
    """)
    totals = db.execute(sql_totals, params).mappings().fetchone()

    items = []
    for r in rows:
        item = dict(r)
        item["doc_no"] = int(item["doc_no"]) if item["doc_no"] is not None else 0
        item["seq"] = int(item["seq"]) if item["seq"] is not None else 1
        item["quantity"] = float(item["quantity"])
        item["unit_price"] = float(item["unit_price"])
        item["total_amount"] = float(item["total_amount"])
        item["doc_date"] = _format_as400_dmy(item["doc_date_num"])
        items.append(item)

    return {
        "items": items,
        "total": int(totals["total_count"] if totals else 0),
        "total_amount": float(totals["total_sum"] if totals else 0),
    }


# ─────────────────────────────────────────────────────────────────────────────
# PUR140C: รายงาน ตรวจสอบใบรับสินค้าประจำวัน (Listing Daily Receipt Transaction)
# Blueprint: AS/400 Library DAYSRC (PUR140C / PUR140 / PUR140S / PUR140PT)
# Database: iszdta."BIKPT1" JOIN BIKVM1, BIKPM1
# ─────────────────────────────────────────────────────────────────────────────
@router.get("/pur140c")
def get_pur140c_report(
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    from_vendor: Optional[str] = Query(None),
    to_vendor: Optional[str] = Query(None),
    from_wh: Optional[str] = Query(None),
    to_wh: Optional[str] = Query(None),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    doc_code: Optional[str] = Query(None),
    sort_by: str = Query("1", description="1-By Warehouse, 2-By Vendor, 3-Summary"),
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if company_code.strip():
        conditions.append('TRIM(p."CMPPT1") = :cmp')
        params["cmp"] = company_code.strip()

    if branch_code.strip():
        conditions.append('TRIM(p."BRNPT1") = :brn')
        params["brn"] = branch_code.strip()

    if from_vendor and from_vendor.strip():
        conditions.append('TRIM(p."VNOPT1") >= :from_vno')
        params["from_vno"] = from_vendor.strip()

    if to_vendor and to_vendor.strip():
        conditions.append('TRIM(p."VNOPT1") <= :to_vno')
        params["to_vno"] = to_vendor.strip()

    if from_wh and from_wh.strip():
        conditions.append('COALESCE(TRIM(p."TWHPT1"), TRIM(p."FWHPT1"), \'01\') >= :from_wh')
        params["from_wh"] = from_wh.strip()

    if to_wh and to_wh.strip():
        conditions.append('COALESCE(TRIM(p."TWHPT1"), TRIM(p."FWHPT1"), \'01\') <= :to_wh')
        params["to_wh"] = to_wh.strip()

    from_d = _parse_dmy_to_yymmdd(from_date)
    if from_d is not None:
        conditions.append('p."DODPT1" >= :from_d')
        params["from_d"] = from_d

    to_d = _parse_dmy_to_yymmdd(to_date)
    if to_d is not None:
        conditions.append('p."DODPT1" <= :to_d')
        params["to_d"] = to_d

    if doc_code and doc_code.strip() and doc_code.strip() != "ALL":
        conditions.append('TRIM(p."DCDPT1") = :dcd')
        params["dcd"] = doc_code.strip()

    if search and search.strip():
        s = f"%{search.strip()}%"
        conditions.append("""(
            CAST(p."DNOPT1" AS TEXT) ILIKE :s
            OR TRIM(p."DCDPT1") ILIKE :s
            OR TRIM(p."VNOPT1") ILIKE :s
            OR TRIM(v."TNMVM1") ILIKE :s
            OR TRIM(p."PRDPT1") ILIKE :s
            OR TRIM(pm."TN1PM1") ILIKE :s
            OR TRIM(p."TWHPT1") ILIKE :s
        )""")
        params["s"] = s

    where_clause = " AND ".join(conditions)

    if sort_by == "2":
        order_clause = 'ORDER BY TRIM(v."TNMVM1") ASC, p."DCDPT1" ASC, p."DNOPT1" ASC, p."SEQPT1" ASC'
    else:
        order_clause = 'ORDER BY COALESCE(TRIM(p."TWHPT1"), TRIM(p."FWHPT1"), \'01\') ASC, p."DCDPT1" ASC, p."DNOPT1" ASC, p."SEQPT1" ASC'

    sql = text(f"""
        SELECT 
            COALESCE(p."STSPT1", 'A') AS status,
            TRIM(p."CMPPT1") AS company_code,
            TRIM(p."BRNPT1") AS branch_code,
            TRIM(p."DCDPT1") AS doc_code,
            p."DNOPT1" AS receipt_no,
            p."SEQPT1" AS seq,
            p."DODPT1" AS receipt_date_num,
            TRIM(p."VNOPT1") AS vendor_code,
            COALESCE(TRIM(v."TNMVM1"), TRIM(p."VNOPT1")) AS vendor_name,
            COALESCE(TRIM(p."TWHPT1"), TRIM(p."FWHPT1"), '01') AS warehouse,
            TRIM(p."PRDPT1") AS item_code,
            COALESCE(TRIM(pm."TN1PM1"), TRIM(p."PRDPT1")) AS item_name,
            COALESCE(p."QO1PT1", 0) AS quantity,
            COALESCE(TRIM(pm."UT1PM1"), 'ชิ้น') AS unit_name,
            COALESCE(p."UC1PT1", 0) AS unit_price,
            COALESCE(p."AT1PT1", 0) AS total_amount
        FROM iszdta."BIKPT1" p
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(v."VNOVM1") = TRIM(p."VNOPT1")
        LEFT JOIN iszdta."BIKPM1" pm ON TRIM(pm."ITNPM1") = TRIM(p."PRDPT1")
        WHERE {where_clause}
        {order_clause}
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()

    sql_totals = text(f"""
        SELECT 
            COUNT(*) AS total_count,
            COALESCE(SUM(COALESCE(p."AT1PT1", 0)), 0) AS total_sum
        FROM iszdta."BIKPT1" p
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(v."VNOVM1") = TRIM(p."VNOPT1")
        LEFT JOIN iszdta."BIKPM1" pm ON TRIM(pm."ITNPM1") = TRIM(p."PRDPT1")
        WHERE {where_clause}
    """)
    totals = db.execute(sql_totals, params).mappings().fetchone()

    items = []
    for r in rows:
        item = dict(r)
        item["receipt_no"] = int(item["receipt_no"]) if item["receipt_no"] is not None else 0
        item["seq"] = int(item["seq"]) if item["seq"] is not None else 1
        item["quantity"] = float(item["quantity"])
        item["unit_price"] = float(item["unit_price"])
        item["total_amount"] = float(item["total_amount"])
        item["receipt_date"] = _format_as400_dmy(item["receipt_date_num"])
        items.append(item)

    return {
        "items": items,
        "total": int(totals["total_count"] if totals else 0),
        "total_amount": float(totals["total_sum"] if totals else 0),
    }


# ==============================================================================
# ==============================================================================
# PUR210C: รายงาน ใบสั่งซื้อคงค้าง (Listing Purchase Order Outstanding)
# Blueprint: AS/400 Library PURSRC (PUR210C / PUR210 / PUR210S / PUR210PT)
# Database: iszdta."BIKOT3" + BIKVM1 + BIKPM1
# ==============================================================================
@router.get("/pur210c")
def get_pur210c_report(
    company_code: str = Query("99", description="รหัสบริษัท"),
    branch_code: str = Query("", description="รหัสสาขา (ว่าง = ทั้งหมด)"),
    sort_by: str = Query("1", description="1-ตามเลขที่ P/O, 2-ตามผู้ขาย, 3-ตามเลขตัวถัง, ว่าง=ทั้งหมด"),
    from_date: Optional[str] = Query(None, description="จากวันที่สั่งซื้อ DD/MM/YY"),
    to_date: Optional[str] = Query(None, description="ถึงวันที่สั่งซื้อ DD/MM/YY"),
    from_vendor: Optional[str] = Query(None, description="จากรหัสผู้ขาย"),
    to_vendor: Optional[str] = Query(None, description="ถึงรหัสผู้ขาย"),
    from_product: Optional[str] = Query(None, description="จากรหัสสินค้า"),
    to_product: Optional[str] = Query(None, description="ถึงรหัสสินค้า"),
    from_frame: Optional[str] = Query(None, description="จากเลขตัวถัง"),
    to_frame: Optional[str] = Query(None, description="ถึงเลขตัวถัง"),
    print_balance_zero: str = Query("N", description="แสดงยอดคงเหลือศูนย์ Y/N (N=เฉพาะคงค้าง)"),
    search: Optional[str] = Query(None, description="ค้นหาทั่วไป"),
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=1000),
    db: Session = Depends(get_db),
):
    offset = (page - 1) * page_size
    conditions = ["1=1"]
    params: dict = {"limit": page_size, "offset": offset}

    if company_code.strip():
        conditions.append('TRIM(ot3."CMPOT3") = :cmp')
        params["cmp"] = company_code.strip()

    if branch_code.strip():
        conditions.append('TRIM(ot3."BRNOT3") = :brn')
        params["brn"] = branch_code.strip()

    if print_balance_zero.strip().upper() != "Y":
        conditions.append('COALESCE(ot3."QR1OT3", 0) > 0')

    from_d = _parse_dmy_to_yymmdd(from_date)
    if from_d is not None:
        conditions.append('ot3."ODTOT3" >= :from_d')
        params["from_d"] = from_d

    to_d = _parse_dmy_to_yymmdd(to_date)
    if to_d is not None:
        conditions.append('ot3."ODTOT3" <= :to_d')
        params["to_d"] = to_d

    if from_vendor and from_vendor.strip():
        conditions.append('TRIM(ot3."VNOOT3") >= :from_vno')
        params["from_vno"] = from_vendor.strip()

    if to_vendor and to_vendor.strip():
        conditions.append('TRIM(ot3."VNOOT3") <= :to_vno')
        params["to_vno"] = to_vendor.strip()

    if from_product and from_product.strip():
        conditions.append('TRIM(ot3."PRDOT3") >= :from_prd')
        params["from_prd"] = from_product.strip()

    if to_product and to_product.strip():
        conditions.append('TRIM(ot3."PRDOT3") <= :to_prd')
        params["to_prd"] = to_product.strip()

    if from_frame and from_frame.strip():
        conditions.append('TRIM(ot3."STYOT3") >= :from_frame')
        params["from_frame"] = from_frame.strip()

    if to_frame and to_frame.strip():
        conditions.append('TRIM(ot3."STYOT3") <= :to_frame')
        params["to_frame"] = to_frame.strip()

    if search and search.strip():
        s = f"%{search.strip()}%"
        conditions.append("""(
            CAST(ot3."ORDOT3" AS TEXT) ILIKE :s
            OR TRIM(ot3."VNOOT3") ILIKE :s
            OR TRIM(v."TNMVM1") ILIKE :s
            OR TRIM(ot3."PRDOT3") ILIKE :s
            OR TRIM(pm."TN1PM1") ILIKE :s
            OR TRIM(ot3."STYOT3") ILIKE :s
            OR TRIM(ot3."SEROT3") ILIKE :s
        )""")
        params["s"] = s

    where_clause = " AND ".join(conditions)

    if sort_by == "2":
        order_clause = 'ORDER BY TRIM(v."TNMVM1") ASC, ot3."ORDOT3" ASC, ot3."SEQOT3" ASC'
    elif sort_by == "3":
        order_clause = 'ORDER BY TRIM(ot3."STYOT3") ASC, ot3."ORDOT3" ASC, ot3."SEQOT3" ASC'
    else:
        order_clause = 'ORDER BY ot3."ORDOT3" ASC, ot3."SEQOT3" ASC'

    sql = text(f"""
        SELECT 
            COALESCE(ot3."STSOT3", 'A') AS status,
            TRIM(ot3."CMPOT3") AS company_code,
            TRIM(ot3."BRNOT3") AS branch_code,
            ot3."ORDOT3" AS order_no,
            ot3."SEQOT3" AS seq,
            ot3."ODTOT3" AS order_date_num,
            ot3."SDTOT3" AS ship_date_num,
            TRIM(ot3."VNOOT3") AS vendor_code,
            COALESCE(TRIM(v."TNMVM1"), TRIM(ot3."VNOOT3")) AS vendor_name,
            TRIM(ot3."STYOT3") AS frame_no,
            TRIM(ot3."SEROT3") AS engine_no,
            TRIM(ot3."PRDOT3") AS item_code,
            COALESCE(TRIM(pm."TN1PM1"), TRIM(ot3."PRDOT3")) AS item_name,
            COALESCE(TRIM(pm."UT1PM1"), 'คัน') AS unit_name,
            COALESCE(ot3."QO1OT3", 0) AS order_qty,
            COALESCE(ot3."QR1OT3", 0) AS balance_qty,
            COALESCE(ot3."UC1OT3", 0) AS unit_price,
            (COALESCE(ot3."QR1OT3", 0) * COALESCE(ot3."UC1OT3", 0)) AS balance_amount,
            (COALESCE(ot3."QO1OT3", 0) * COALESCE(ot3."UC1OT3", 0)) AS total_amount
        FROM iszdta."BIKOT3" ot3
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(v."VNOVM1") = TRIM(ot3."VNOOT3")
        LEFT JOIN iszdta."BIKPM1" pm ON TRIM(pm."ITNPM1") = TRIM(ot3."PRDOT3")
        WHERE {where_clause}
        {order_clause}
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()

    sql_totals = text(f"""
        SELECT 
            COUNT(*) AS total_count,
            COALESCE(SUM(COALESCE(ot3."QO1OT3", 0)), 0) AS total_order_qty,
            COALESCE(SUM(COALESCE(ot3."QR1OT3", 0)), 0) AS total_balance_qty,
            COALESCE(SUM(COALESCE(ot3."QR1OT3", 0) * COALESCE(ot3."UC1OT3", 0)), 0) AS total_balance_sum
        FROM iszdta."BIKOT3" ot3
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(v."VNOVM1") = TRIM(ot3."VNOOT3")
        LEFT JOIN iszdta."BIKPM1" pm ON TRIM(pm."ITNPM1") = TRIM(ot3."PRDOT3")
        WHERE {where_clause}
    """)
    totals = db.execute(sql_totals, params).mappings().fetchone()

    items = []
    for r in rows:
        item = dict(r)
        item["order_no"] = int(item["order_no"]) if item["order_no"] is not None else 0
        item["seq"] = int(item["seq"]) if item["seq"] is not None else 1
        item["order_qty"] = float(item["order_qty"])
        item["balance_qty"] = float(item["balance_qty"])
        item["unit_price"] = float(item["unit_price"])
        item["balance_amount"] = float(item["balance_amount"])
        item["total_amount"] = float(item["total_amount"])
        item["order_date"] = _format_as400_dmy(item["order_date_num"])
        item["ship_date"] = _format_as400_dmy(item["ship_date_num"])
        items.append(item)

    return {
        "items": items,
        "total": int(totals["total_count"] if totals else 0),
        "total_order_qty": float(totals["total_order_qty"] if totals else 0),
        "total_balance_qty": float(totals["total_balance_qty"] if totals else 0),
        "total_balance_amount": float(totals["total_balance_sum"] if totals else 0),
    }


# ==============================================================================
# PUR220C: รายงาน การรับสินค้าตามใบสั่งซื้อ (Listing Purchase Order Statement)
# Blueprint: AS/400 Library PURSRC (PUR220C / PUR220 / PUR220S / PUR220PT)
# Database: iszdta."BIKOT3" + BIKOM4 + BIKVM1 + BIKPM1
# ==============================================================================
@router.get("/pur220c")
def get_pur220c_report(
    company_code: str = Query("99", description="รหัสบริษัท"),
    branch_code: str = Query("", description="รหัสสาขา"),
    select_by: str = Query("1", description="1-ตาม P/O, 2-ตามผู้ขาย, 3-ตามเลขตัวถัง, ว่าง=ทั้งหมด"),
    from_date: Optional[str] = Query(None, description="จากวันที่ DD/MM/YY"),
    to_date: Optional[str] = Query(None, description="ถึงวันที่ DD/MM/YY"),
    from_vendor: Optional[str] = Query(None, description="จากรหัสผู้ขาย"),
    to_vendor: Optional[str] = Query(None, description="ถึงรหัสผู้ขาย"),
    from_frame: Optional[str] = Query(None, description="จากเลขตัวถัง"),
    to_frame: Optional[str] = Query(None, description="ถึงเลขตัวถัง"),
    search: Optional[str] = Query(None, description="ค้นหาทั่วไป"),
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=1000),
    db: Session = Depends(get_db),
):
    offset = (page - 1) * page_size
    conditions = ["1=1"]
    params: dict = {"limit": page_size, "offset": offset}

    if company_code.strip():
        conditions.append('TRIM(ot3."CMPOT3") = :cmp')
        params["cmp"] = company_code.strip()

    if branch_code.strip():
        conditions.append('TRIM(ot3."BRNOT3") = :brn')
        params["brn"] = branch_code.strip()

    from_d = _parse_dmy_to_yymmdd(from_date)
    if from_d is not None:
        conditions.append('ot3."ODTOT3" >= :from_d')
        params["from_d"] = from_d

    to_d = _parse_dmy_to_yymmdd(to_date)
    if to_d is not None:
        conditions.append('ot3."ODTOT3" <= :to_d')
        params["to_d"] = to_d

    if from_vendor and from_vendor.strip():
        conditions.append('TRIM(ot3."VNOOT3") >= :from_vno')
        params["from_vno"] = from_vendor.strip()

    if to_vendor and to_vendor.strip():
        conditions.append('TRIM(ot3."VNOOT3") <= :to_vno')
        params["to_vno"] = to_vendor.strip()

    if from_frame and from_frame.strip():
        conditions.append('TRIM(ot3."STYOT3") >= :from_frame')
        params["from_frame"] = from_frame.strip()

    if to_frame and to_frame.strip():
        conditions.append('TRIM(ot3."STYOT3") <= :to_frame')
        params["to_frame"] = to_frame.strip()

    if search and search.strip():
        s = f"%{search.strip()}%"
        conditions.append("""(
            CAST(ot3."ORDOT3" AS TEXT) ILIKE :s
            OR CAST(om4."DNOOM4" AS TEXT) ILIKE :s
            OR TRIM(om4."RNOOM4") ILIKE :s
            OR TRIM(ot3."VNOOT3") ILIKE :s
            OR TRIM(v."TNMVM1") ILIKE :s
            OR TRIM(ot3."PRDOT3") ILIKE :s
            OR TRIM(pm."TN1PM1") ILIKE :s
            OR TRIM(ot3."STYOT3") ILIKE :s
        )""")
        params["s"] = s

    where_clause = " AND ".join(conditions)

    if select_by == "2":
        order_clause = 'ORDER BY TRIM(v."TNMVM1") ASC, ot3."ORDOT3" ASC, ot3."SEQOT3" ASC'
    elif select_by == "3":
        order_clause = 'ORDER BY TRIM(ot3."STYOT3") ASC, ot3."ORDOT3" ASC, ot3."SEQOT3" ASC'
    else:
        order_clause = 'ORDER BY ot3."ORDOT3" ASC, ot3."SEQOT3" ASC, om4."DNOOM4" ASC NULLS FIRST'

    sql = text(f"""
        SELECT 
            COALESCE(ot3."STSOT3", 'A') AS status,
            TRIM(ot3."CMPOT3") AS company_code,
            TRIM(ot3."BRNOT3") AS branch_code,
            ot3."ORDOT3" AS order_no,
            ot3."SEQOT3" AS seq,
            ot3."ODTOT3" AS order_date_num,
            om4."DNOOM4" AS receipt_no,
            om4."DODOM4" AS receipt_date_num,
            TRIM(om4."RNOOM4") AS tax_invoice_no,
            TRIM(ot3."VNOOT3") AS vendor_code,
            COALESCE(TRIM(v."TNMVM1"), TRIM(ot3."VNOOT3")) AS vendor_name,
            COALESCE(TRIM(om4."SEROM4"), TRIM(ot3."STYOT3")) AS frame_no,
            TRIM(ot3."SEROT3") AS engine_no,
            TRIM(ot3."PRDOT3") AS item_code,
            COALESCE(TRIM(pm."TN1PM1"), TRIM(ot3."PRDOT3")) AS item_name,
            COALESCE(TRIM(om4."TWHOM4"), TRIM(ot3."TWHOT3"), '01') AS warehouse,
            COALESCE(ot3."QO1OT3", 0) AS order_qty,
            (COALESCE(ot3."QO1OT3", 0) * COALESCE(ot3."UC1OT3", 0)) AS order_amount,
            COALESCE(om4."QR1OM4", 0) AS received_qty,
            COALESCE(om4."AT1OM4", 0) AS received_amount,
            COALESCE(ot3."QR1OT3", 0) AS balance_qty,
            (COALESCE(ot3."QR1OT3", 0) * COALESCE(ot3."UC1OT3", 0)) AS balance_amount
        FROM iszdta."BIKOT3" ot3
        LEFT JOIN iszdta."BIKOM4" om4 ON om4."RDNOM4" = ot3."ORDOT3" AND om4."RSEOM4" = ot3."SEQOT3"
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(v."VNOVM1") = TRIM(ot3."VNOOT3")
        LEFT JOIN iszdta."BIKPM1" pm ON TRIM(pm."ITNPM1") = TRIM(ot3."PRDOT3")
        WHERE {where_clause}
        {order_clause}
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()

    sql_totals = text(f"""
        SELECT 
            COUNT(*) AS total_count,
            COALESCE(SUM(COALESCE(ot3."QO1OT3", 0) * COALESCE(ot3."UC1OT3", 0)), 0) AS total_order_sum,
            COALESCE(SUM(COALESCE(om4."AT1OM4", 0)), 0) AS total_received_sum,
            COALESCE(SUM(COALESCE(ot3."QR1OT3", 0) * COALESCE(ot3."UC1OT3", 0)), 0) AS total_balance_sum
        FROM iszdta."BIKOT3" ot3
        LEFT JOIN iszdta."BIKOM4" om4 ON om4."RDNOM4" = ot3."ORDOT3" AND om4."RSEOM4" = ot3."SEQOT3"
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(v."VNOVM1") = TRIM(ot3."VNOOT3")
        LEFT JOIN iszdta."BIKPM1" pm ON TRIM(pm."ITNPM1") = TRIM(ot3."PRDOT3")
        WHERE {where_clause}
    """)
    totals = db.execute(sql_totals, params).mappings().fetchone()

    items = []
    for r in rows:
        item = dict(r)
        item["order_no"] = int(item["order_no"]) if item["order_no"] is not None else 0
        item["receipt_no"] = int(item["receipt_no"]) if item["receipt_no"] is not None else None
        item["seq"] = int(item["seq"]) if item["seq"] is not None else 1
        item["order_qty"] = float(item["order_qty"])
        item["order_amount"] = float(item["order_amount"])
        item["received_qty"] = float(item["received_qty"])
        item["received_amount"] = float(item["received_amount"])
        item["balance_qty"] = float(item["balance_qty"])
        item["balance_amount"] = float(item["balance_amount"])
        item["order_date"] = _format_as400_dmy(item["order_date_num"])
        item["receipt_date"] = _format_as400_dmy(item["receipt_date_num"]) if item["receipt_date_num"] else "-"
        items.append(item)

    return {
        "items": items,
        "total": int(totals["total_count"] if totals else 0),
        "total_order_amount": float(totals["total_order_sum"] if totals else 0),
        "total_received_amount": float(totals["total_received_sum"] if totals else 0),
        "total_balance_amount": float(totals["total_balance_sum"] if totals else 0),
    }


# ==============================================================================
# PUR230C: รายงาน ปล่อยการจ่ายใบกำกับภาษี ตามวงเงิน / ใบสั่งซื้อคงค้างตามกำหนดส่ง
# Blueprint: AS/400 Library PURSRC (PUR230C / PUR230 / PUR230S / PUR230PT)
# Database: iszdta."BIKOT3" + BIKVM1 + BIKPM1
# ==============================================================================
@router.get("/pur230c")
def get_pur230c_report(
    company_code: str = Query("99", description="รหัสบริษัท"),
    branch_code: str = Query("", description="รหัสสาขา"),
    from_month: Optional[str] = Query(None, description="จากเดือนกำหนดส่ง (MMYY)"),
    to_month: Optional[str] = Query(None, description="ถึงเดือนกำหนดส่ง (MMYY)"),
    sort_by: str = Query("1", description="1-ตาม P/O No, 2-ตามผู้ขาย, 3-ตามเลขตัวถัง, ว่าง=ทั้งหมด"),
    print_balance_zero: str = Query("Y", description="แสดงยอดคงเหลือศูนย์ Y/N"),
    search: Optional[str] = Query(None, description="ค้นหาทั่วไป"),
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=1000),
    db: Session = Depends(get_db),
):
    offset = (page - 1) * page_size
    conditions = ["1=1"]
    params: dict = {"limit": page_size, "offset": offset}

    if company_code.strip():
        conditions.append('TRIM(ot3."CMPOT3") = :cmp')
        params["cmp"] = company_code.strip()

    if branch_code.strip():
        conditions.append('TRIM(ot3."BRNOT3") = :brn')
        params["brn"] = branch_code.strip()

    if print_balance_zero.strip().upper() != "Y":
        conditions.append('COALESCE(ot3."QR1OT3", 0) > 0')

    # Convert MMYY (e.g. "0126") to numeric comparison on SDTOT3 (YYMMDD)
    if from_month and len(from_month.strip()) == 4:
        mm = from_month.strip()[:2]
        yy = from_month.strip()[2:]
        try:
            from_num = int(f"{yy}{mm}01")
            conditions.append('ot3."SDTOT3" >= :from_sdt')
            params["from_sdt"] = from_num
        except Exception:
            pass

    if to_month and len(to_month.strip()) == 4:
        mm = to_month.strip()[:2]
        yy = to_month.strip()[2:]
        try:
            to_num = int(f"{yy}{mm}31")
            conditions.append('ot3."SDTOT3" <= :to_sdt')
            params["to_sdt"] = to_num
        except Exception:
            pass

    if search and search.strip():
        s = f"%{search.strip()}%"
        conditions.append("""(
            CAST(ot3."ORDOT3" AS TEXT) ILIKE :s
            OR TRIM(ot3."VNOOT3") ILIKE :s
            OR TRIM(v."TNMVM1") ILIKE :s
            OR TRIM(ot3."PRDOT3") ILIKE :s
            OR TRIM(pm."TN1PM1") ILIKE :s
            OR TRIM(ot3."STYOT3") ILIKE :s
        )""")
        params["s"] = s

    where_clause = " AND ".join(conditions)

    if sort_by == "2":
        order_clause = 'ORDER BY TRIM(v."TNMVM1") ASC, ot3."SDTOT3" ASC, ot3."ORDOT3" ASC'
    elif sort_by == "3":
        order_clause = 'ORDER BY TRIM(ot3."STYOT3") ASC, ot3."SDTOT3" ASC, ot3."ORDOT3" ASC'
    else:
        order_clause = 'ORDER BY ot3."SDTOT3" ASC, ot3."ORDOT3" ASC, ot3."SEQOT3" ASC'

    sql = text(f"""
        SELECT 
            COALESCE(ot3."STSOT3", 'A') AS status,
            TRIM(ot3."CMPOT3") AS company_code,
            TRIM(ot3."BRNOT3") AS branch_code,
            ot3."ORDOT3" AS order_no,
            ot3."SEQOT3" AS seq,
            ot3."SDTOT3" AS ship_date_num,
            ot3."ODTOT3" AS order_date_num,
            TRIM(ot3."VNOOT3") AS vendor_code,
            COALESCE(TRIM(v."TNMVM1"), TRIM(ot3."VNOOT3")) AS vendor_name,
            TRIM(ot3."STYOT3") AS frame_no,
            TRIM(ot3."SEROT3") AS engine_no,
            TRIM(ot3."PRDOT3") AS item_code,
            COALESCE(TRIM(pm."TN1PM1"), TRIM(ot3."PRDOT3")) AS item_name,
            COALESCE(ot3."QO1OT3", 0) AS order_qty,
            COALESCE(ot3."QR1OT3", 0) AS balance_qty,
            COALESCE(ot3."UC1OT3", 0) AS unit_price,
            (COALESCE(ot3."QR1OT3", 0) * COALESCE(ot3."UC1OT3", 0)) AS balance_amount,
            (COALESCE(ot3."QO1OT3", 0) * COALESCE(ot3."UC1OT3", 0)) AS total_amount
        FROM iszdta."BIKOT3" ot3
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(v."VNOVM1") = TRIM(ot3."VNOOT3")
        LEFT JOIN iszdta."BIKPM1" pm ON TRIM(pm."ITNPM1") = TRIM(ot3."PRDOT3")
        WHERE {where_clause}
        {order_clause}
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()

    sql_totals = text(f"""
        SELECT 
            COUNT(*) AS total_count,
            COALESCE(SUM(COALESCE(ot3."QO1OT3", 0) * COALESCE(ot3."UC1OT3", 0)), 0) AS total_sum,
            COALESCE(SUM(COALESCE(ot3."QR1OT3", 0) * COALESCE(ot3."UC1OT3", 0)), 0) AS total_balance_sum
        FROM iszdta."BIKOT3" ot3
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(v."VNOVM1") = TRIM(ot3."VNOOT3")
        LEFT JOIN iszdta."BIKPM1" pm ON TRIM(pm."ITNPM1") = TRIM(ot3."PRDOT3")
        WHERE {where_clause}
    """)
    totals = db.execute(sql_totals, params).mappings().fetchone()

    items = []
    for r in rows:
        item = dict(r)
        item["order_no"] = int(item["order_no"]) if item["order_no"] is not None else 0
        item["seq"] = int(item["seq"]) if item["seq"] is not None else 1
        item["order_qty"] = float(item["order_qty"])
        item["balance_qty"] = float(item["balance_qty"])
        item["unit_price"] = float(item["unit_price"])
        item["balance_amount"] = float(item["balance_amount"])
        item["total_amount"] = float(item["total_amount"])
        item["ship_date"] = _format_as400_dmy(item["ship_date_num"])
        item["order_date"] = _format_as400_dmy(item["order_date_num"])
        items.append(item)

    return {
        "items": items,
        "total": int(totals["total_count"] if totals else 0),
        "total_amount": float(totals["total_sum"] if totals else 0),
        "total_balance_amount": float(totals["total_balance_sum"] if totals else 0),
    }


# ==============================================================================
# VTQ120C: สอบถามข้อมูลระบบจัดซื้อ/รับสินค้า (Inquiry Purchase Tax Invoice - V.A.T.)
# Blueprint: AS/400 Library PURSRC (VTQ120C / VTQ120 / VTQ120S)
# Database: iszdta."BIKPV1" + BIKVM1
# ==============================================================================
@router.get("/vtq120c")
def get_vtq120c_report(
    company_code: str = Query("99", description="รหัสบริษัท"),
    branch_code: str = Query("", description="รหัสสาขา"),
    search_invoice: Optional[str] = Query(None, description="ค้นหาเลขที่ใบกำกับภาษี (F2)"),
    from_date: Optional[str] = Query(None, description="จากวันที่ DD/MM/YY"),
    to_date: Optional[str] = Query(None, description="ถึงวันที่ DD/MM/YY"),
    search: Optional[str] = Query(None, description="ค้นหาทั่วไป"),
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=1000),
    db: Session = Depends(get_db),
):
    offset = (page - 1) * page_size
    conditions = ["1=1"]
    params: dict = {"limit": page_size, "offset": offset}

    if company_code.strip():
        conditions.append('TRIM(pv1."CMPPV1") = :cmp')
        params["cmp"] = company_code.strip()

    if branch_code.strip():
        conditions.append('TRIM(pv1."BRNPV1") = :brn')
        params["brn"] = branch_code.strip()

    if search_invoice and search_invoice.strip():
        conditions.append('TRIM(pv1."RNOPV1") ILIKE :inv')
        params["inv"] = f"%{search_invoice.strip()}%"

    from_d = _parse_dmy_to_yymmdd(from_date)
    if from_d is not None:
        conditions.append('pv1."RDVPV1" >= :from_d')
        params["from_d"] = from_d

    to_d = _parse_dmy_to_yymmdd(to_date)
    if to_d is not None:
        conditions.append('pv1."RDVPV1" <= :to_d')
        params["to_d"] = to_d

    if search and search.strip():
        s = f"%{search.strip()}%"
        conditions.append("""(
            TRIM(pv1."RNOPV1") ILIKE :s
            OR TRIM(pv1."VNOPV1") ILIKE :s
            OR TRIM(v."TNMVM1") ILIKE :s
            OR CAST(pv1."RDNPV1" AS TEXT) ILIKE :s
            OR TRIM(pv1."RDCPV1") ILIKE :s
        )""")
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            pv1."RDVPV1" AS tax_inv_date_num,
            TRIM(pv1."RNOPV1") AS tax_invoice_no,
            TRIM(pv1."VNOPV1") AS vendor_code,
            COALESCE(TRIM(v."TNMVM1"), TRIM(pv1."VNOPV1")) AS vendor_name,
            (COALESCE(pv1."AT1PV1", 0) + COALESCE(pv1."AT2PV1", 0)) AS amount,
            COALESCE(pv1."VAMPV1", 0) AS vat,
            ((COALESCE(pv1."AT1PV1", 0) + COALESCE(pv1."AT2PV1", 0)) + COALESCE(pv1."VAMPV1", 0)) AS total_amount,
            TRIM(pv1."BRNPV1") AS branch_code,
            TRIM(pv1."RDCPV1") AS doc_code,
            pv1."RDNPV1" AS doc_no,
            pv1."RDTPV1" AS doc_date_num
        FROM iszdta."BIKPV1" pv1
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(v."VNOVM1") = TRIM(pv1."VNOPV1")
        WHERE {where_clause}
        ORDER BY pv1."RDVPV1" DESC, pv1."RNOPV1" ASC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()

    sql_totals = text(f"""
        SELECT 
            COUNT(*) AS total_count,
            COALESCE(SUM(COALESCE(pv1."AT1PV1", 0) + COALESCE(pv1."AT2PV1", 0)), 0) AS total_amt_sum,
            COALESCE(SUM(COALESCE(pv1."VAMPV1", 0)), 0) AS total_vat_sum,
            COALESCE(SUM((COALESCE(pv1."AT1PV1", 0) + COALESCE(pv1."AT2PV1", 0)) + COALESCE(pv1."VAMPV1", 0)), 0) AS total_grand_sum
        FROM iszdta."BIKPV1" pv1
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(v."VNOVM1") = TRIM(pv1."VNOPV1")
        WHERE {where_clause}
    """)
    totals = db.execute(sql_totals, params).mappings().fetchone()

    items = []
    for r in rows:
        item = dict(r)
        item["doc_no"] = int(item["doc_no"]) if item["doc_no"] is not None else 0
        item["amount"] = float(item["amount"])
        item["vat"] = float(item["vat"])
        item["total_amount"] = float(item["total_amount"])
        item["tax_invoice_date"] = _format_as400_dmy(item["tax_inv_date_num"])
        item["doc_date"] = _format_as400_dmy(item["doc_date_num"]) if item["doc_date_num"] else "-"
        items.append(item)

    return {
        "items": items,
        "total": int(totals["total_count"] if totals else 0),
        "total_amount": float(totals["total_amt_sum"] if totals else 0),
        "total_vat": float(totals["total_vat_sum"] if totals else 0),
        "total_grand_amount": float(totals["total_grand_sum"] if totals else 0),
    }






