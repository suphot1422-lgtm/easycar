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
    seq_no: int
    item_code: str
    item_name: Optional[str] = ""
    qty1: float = 0.0
    qty2: float = 0.0
    unit_cost1: float = 0.0
    unit_cost2: float = 0.0
    amount: float = 0.0
    status: str = "A"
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
    vendor_code: str
    dept_code: str = "01"
    order_date: str  # DD/MM/YY
    order_type: str = "P"
    req_no: Optional[str] = ""
    credit_term: int = 0
    due_date: Optional[str] = ""
    customer_code: Optional[str] = ""
    warehouse_code: str = "GD1"
    ship_to_company: str = "99"
    ship_to_branch: str = "00"
    vat_flag: str = "Y"
    currency_code: str = "BHT"
    exchange_rate: float = 1.0
    desc1: Optional[str] = ""
    desc2: Optional[str] = ""
    desc3: Optional[str] = ""
    print_lang: str = "1"  # 1 = Thai, 2 = English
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

    return {
        "companies": companies,
        "branches": branches,
        "departments": departments,
        "currencies": currencies,
        "colors": colors,
        "warehouses": warehouses,
    }


@router.get("/apm110/next-po-number")
def get_apm110_next_po_number(
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    doc_code: str = Query("502"),
    trans_month: str = Query("09/26"),
    db: Session = Depends(get_db),
):
    """
    Generate next PO Number from BIKNB1 (GENVOU logic)
    """
    month_val = 9
    year_val = 26
    if isinstance(trans_month, str):
        if "/" in trans_month:
            parts = trans_month.split("/")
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
        elif len(trans_month) == 6:
            try:
                year_val = int(trans_month[0:2])
                month_val = int(trans_month[2:4])
            except Exception:
                pass
        elif len(trans_month) == 4:
            try:
                month_val = int(trans_month[0:2])
                year_val = int(trans_month[2:4])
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

    return {"po_number": next_num}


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
            TRIM("OTPVM1") AS order_type
        FROM iszdta."BIKVM1"
        {where_cond}
        ORDER BY TRIM("VNOVM1") ASC
        LIMIT :lim
    """)
    rows = db.execute(sql, params).mappings().fetchall()
    return [dict(r) for r in rows]


@router.get("/apm110/vendor-terms")
def get_apm110_vendor_terms(
    vendor_code: str = Query(...),
    company_code: str = Query("99"),
    dept_code: str = Query("01"),
    db: Session = Depends(get_db),
):
    """
    Get Vendor Credit Terms for Company + Dept (BIKYM3)
    """
    acc_key = f"{company_code.strip()}{dept_code.strip()}"
    sql = text("""
        SELECT 
            "CRTYM3" AS credit_term,
            "CRLYM3" AS credit_limit,
            TRIM("STSYM3") AS status
        FROM iszdta."BIKYM3"
        WHERE TRIM("VNOYM3") = :vno AND TRIM("ACCYM3") = :acc
        LIMIT 1
    """)
    row = db.execute(sql, {"vno": vendor_code.strip(), "acc": acc_key}).mappings().fetchone()
    if row:
        return {
            "credit_term": int(row["credit_term"] or 30),
            "credit_limit": float(row["credit_limit"] or 0),
            "status": row["status"] or "A",
        }
    return {"credit_term": 30, "credit_limit": 0, "status": "A"}


@router.get("/apm110/products")
def search_apm110_products(
    search: Optional[str] = Query(None),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    """
    Search Products for APM110 (BIKPM1)
    """
    where_cond = 'WHERE TRIM("ITNPM1") IS NOT NULL AND TRIM("ITNPM1") != \'\''
    lim = int(limit) if str(type(limit)).find("Query") == -1 else 50
    params: Dict[str, Any] = {"lim": lim}

    if isinstance(search, str) and search.strip():
        s = f"%{search.strip()}%"
        where_cond += ' AND (TRIM("ITNPM1") ILIKE :s OR TRIM("TN1PM1") ILIKE :s OR TRIM("EN1PM1") ILIKE :s)'
        params["s"] = s

    sql = text(f"""
        SELECT 
            TRIM("ITNPM1") AS product_code,
            TRIM("TN1PM1") AS name_th,
            TRIM("EN1PM1") AS name_en,
            TRIM("UT1PM1") AS unit1,
            TRIM("UT2PM1") AS unit2,
            COALESCE("UC1PM1", 0) AS cost1,
            COALESCE("UC2PM1", 0) AS cost2,
            COALESCE("UP1PM1", 0) AS price1,
            COALESCE("UP2PM1", 0) AS price2,
            TRIM("WHSPM1") AS default_warehouse
        FROM iszdta."BIKPM1"
        {where_cond}
        ORDER BY TRIM("ITNPM1") ASC
        LIMIT :lim
    """)
    rows = db.execute(sql, params).mappings().fetchall()
    return [dict(r) for r in rows]


@router.get("/apm110/orders")
def list_apm110_orders(
    search: Optional[str] = Query(None),
    doc_code: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Purchase Orders for APM110 Main Screen (BIKOT3 + BIKVM1 + BIKOM3 item count)
    """
    lim = int(limit) if str(type(limit)).find("Query") == -1 else 100
    off = int(offset) if str(type(offset)).find("Query") == -1 else 0
    conditions = ["1=1"]
    params: Dict[str, Any] = {"lim": lim, "off": off}

    if isinstance(doc_code, str) and doc_code.strip():
        conditions.append('TRIM(ot3."DCDOT3") = :dcd')
        params["dcd"] = doc_code.strip()

    if isinstance(status, str) and status.strip():
        conditions.append('COALESCE(ot3."STSOT3", \'A\') = :st')
        params["st"] = status.strip().upper()

    if isinstance(search, str) and search.strip():
        s = f"%{search.strip()}%"
        conditions.append('(CAST(ot3."ORDOT3" AS TEXT) ILIKE :s OR TRIM(ot3."VNOOT3") ILIKE :s OR TRIM(v."TNMVM1") ILIKE :s OR TRIM(ot3."DEPOT3") ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f"""
        SELECT COUNT(*)
        FROM iszdta."BIKOT3" ot3
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(ot3."VNOOT3") = TRIM(v."VNOVM1")
        WHERE {where_clause}
    """)
    total = db.execute(sql_count, params).scalar() or 0

    sql = text(f"""
        SELECT 
            COALESCE(ot3."STSOT3", 'A') AS status,
            ot3."YAROT3" AS fiscal_year,
            TRIM(ot3."CMPOT3") AS company_code,
            TRIM(ot3."BRNOT3") AS branch_code,
            TRIM(ot3."DCDOT3") AS doc_code,
            ot3."ORDOT3" AS order_no,
            ot3."ODTOT3" AS order_date,
            TRIM(ot3."DEPOT3") AS dept_code,
            TRIM(dp."TNMCDE") AS dept_name,
            TRIM(ot3."VNOOT3") AS vendor_code,
            TRIM(v."TNMVM1") AS vendor_name,
            TRIM(ot3."TWHOT3") AS warehouse_code,
            ot3."CRTOT3" AS credit_term,
            COALESCE(ot3."QO1OT3", 0) AS total_qty,
            COALESCE(ot3."UC1OT3", 0) AS total_amount,
            (SELECT COUNT(*) FROM iszdta."BIKOM3" om3 WHERE om3."ORDOM3" = ot3."ORDOT3") AS item_count
        FROM iszdta."BIKOT3" ot3
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(ot3."VNOOT3") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKCDE" dp ON dp."CIDCDE" = 'DP' AND TRIM(dp."CNOCDE") = TRIM(ot3."DEPOT3")
        WHERE {where_clause}
        ORDER BY ot3."ODTOT3" DESC, ot3."ORDOT3" DESC
        LIMIT :lim OFFSET :off
    """)
    rows = db.execute(sql, params).mappings().fetchall()

    items = []
    total_val = 0.0
    for r in rows:
        d = dict(r)
        d["order_date_formatted"] = format_yymmdd_to_dmy(d.get("order_date"))
        d["total_amount"] = float(d.get("total_amount") or 0.0)
        d["total_qty"] = int(d.get("total_qty") or 0)
        d["item_count"] = int(d.get("item_count") or 0)
        d["vendor_name"] = d.get("vendor_name") or f"Vendor {d.get('vendor_code')}"
        d["dept_name"] = d.get("dept_name") or f"แผนก {d.get('dept_code')}"
        total_val += d["total_amount"]
        items.append(d)

    return {
        "total": total,
        "total_amount_sum": round(total_val, 2),
        "items": items,
        "limit": limit,
        "offset": offset,
    }


@router.get("/apm110/orders/{order_no}")
def get_apm110_order_detail(order_no: int, db: Session = Depends(get_db)):
    """
    Get Full Purchase Order Details and Line Items (BIKOT3 + BIKOM3)
    """
    sql_hdr = text("""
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
        WHERE ot3."ORDOT3" = :ord
        LIMIT 1
    """)
    hdr = db.execute(sql_hdr, {"ord": order_no}).mappings().fetchone()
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

    sql_lines = text("""
        SELECT 
            om3.*,
            TRIM(p."TN1PM1") AS item_name_th,
            TRIM(p."EN1PM1") AS item_name_en,
            TRIM(p."UT1PM1") AS unit_name1,
            TRIM(p."UT2PM1") AS unit_name2
        FROM iszdta."BIKOM3" om3
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(om3."PRDOM3") = TRIM(p."ITNPM1")
        WHERE om3."ORDOM3" = :ord
        ORDER BY om3."SEQOM3" ASC
    """)
    lines_raw = db.execute(sql_lines, {"ord": order_no}).mappings().fetchall()
    lines = []
    for r in lines_raw:
        item = dict(r)
        q1 = float(item.get("QO1OM3") or 0.0)
        u1 = float(item.get("UC1OM3") or 0.0)
        lines.append({
            "seq_no": int(item.get("SEQOM3") or 1),
            "item_code": (item.get("PRDOM3") or "").strip(),
            "item_name": (item.get("item_name_th") or item.get("item_name_en") or (item.get("PRDOM3") or "")).strip(),
            "qty1": q1,
            "qty2": float(item.get("QO2OM3") or 0.0),
            "unit_cost1": u1,
            "unit_cost2": float(item.get("UC2OM3") or 0.0),
            "amount": q1 * u1,
            "status": item.get("STSOM3") or "A",
            "frame_no": (item.get("STYOM3") or "").strip(),
            "engine_no": (item.get("SEROM3") or "").strip(),
            "color_code": (item.get("COLOM3") or "").strip(),
            "note": (item.get("NTEOM3") or "").strip(),
        })

    return {
        "header": d_hdr,
        "lines": lines,
    }


@router.post("/apm110/orders")
def create_apm110_order(req: APM110OrderCreate, db: Session = Depends(get_db)):
    """
    Create Purchase Order Header (BIKOT3) & Line Items (BIKOM3), and update BIKNB1
    """
    # 1. Determine or validate PO Number
    po_num = req.order_no
    month_val = 9
    year_val = 26
    if "/" in req.trans_month:
        parts = req.trans_month.split("/")
        try:
            month_val = int(parts[0])
            year_val = int(parts[1])
        except Exception:
            pass

    if not po_num or po_num <= 0:
        # Generate next from BIKNB1
        col_name = f"N{str(month_val).zfill(2)}NB1"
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

    order_date_num = parse_dmy_to_yymmdd(req.order_date)

    # 2. Insert BIKOT3 Header
    sql_ins_ot3 = text("""
        INSERT INTO iszdta."BIKOT3" (
            "STSOT3", "YAROT3", "CMPOT3", "BRNOT3", "DCDOT3", "ORDOT3", "SEQOT3",
            "ODTOT3", "DEPOT3", "VNOOT3", "CRTOT3", "QO1OT3", "UC1OT3",
            "CYTOT3", "CYROT3", "TWHOT3", "STOOT3", "SBNOT3", "ORTOT3",
            "PRTOT3", "USROT3", "DS1OT3", "DS2OT3", "DS3OT3"
        ) VALUES (
            'A', :yar, :cmp, :brn, :dcd, :ord, 1,
            :odt, :dep, :vno, :crt, :qty, :amt,
            :cur, :exg, :twh, :sto, :sbn, :ort,
            'Y', 'ADMIN', :ds1, :ds2, :ds3
        )
    """)
    total_qty = sum(item.qty1 for item in req.items)
    db.execute(sql_ins_ot3, {
        "yar": year_val,
        "cmp": req.company_code.strip(),
        "brn": req.branch_code.strip(),
        "dcd": req.doc_code.strip(),
        "ord": po_num,
        "odt": order_date_num,
        "dep": req.dept_code.strip(),
        "vno": req.vendor_code.strip(),
        "crt": req.credit_term,
        "qty": total_qty,
        "amt": req.total_amount,
        "cur": req.currency_code.strip(),
        "exg": req.exchange_rate,
        "twh": req.warehouse_code.strip(),
        "sto": req.ship_to_company.strip(),
        "sbn": req.ship_to_branch.strip(),
        "ort": req.order_type.strip(),
        "ds1": req.desc1 or "",
        "ds2": req.desc2 or "",
        "ds3": req.desc3 or "",
    })

    # 3. Insert BIKOM3 Items
    sql_ins_om3 = text("""
        INSERT INTO iszdta."BIKOM3" (
            "STSOM3", "YAROM3", "CMPOM3", "BRNOM3", "DCDOM3", "ORDOM3", "SEQOM3",
            "ODTOM3", "DEPOM3", "VNOOM3", "CRTOM3", "PRCOM3", "PRDOM3",
            "COLOM3", "STYOM3", "SEROM3", "QO1OM3", "QO2OM3", "UC1OM3",
            "UC2OM3", "CYTOM3", "CYROM3", "TWHOM3", "NTEOM3", "ORTOM3"
        ) VALUES (
            'A', :yar, :cmp, :brn, :dcd, :ord, :seq,
            :odt, :dep, :vno, :crt, :prc, :prd,
            :col, :sty, :ser, :q1, :q2, :u1,
            :u2, :cur, :exg, :twh, :nte, :ort
        )
    """)

    for idx, item in enumerate(req.items, start=1):
        db.execute(sql_ins_om3, {
            "yar": year_val,
            "cmp": req.company_code.strip(),
            "brn": req.branch_code.strip(),
            "dcd": req.doc_code.strip(),
            "ord": po_num,
            "seq": item.seq_no if item.seq_no > 0 else idx,
            "odt": order_date_num,
            "dep": req.dept_code.strip(),
            "vno": req.vendor_code.strip(),
            "crt": req.credit_term,
            "prc": "P",
            "prd": item.item_code.strip(),
            "col": item.color_code.strip() if item.color_code else "",
            "sty": item.frame_no.strip() if item.frame_no else "",
            "ser": item.engine_no.strip() if item.engine_no else "",
            "q1": item.qty1,
            "q2": item.qty2,
            "u1": item.unit_cost1,
            "u2": item.unit_cost2,
            "cur": req.currency_code.strip(),
            "exg": req.exchange_rate,
            "twh": req.warehouse_code.strip(),
            "nte": item.note or "",
            "ort": req.order_type.strip(),
        })

    # 4. Update BIKNB1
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
        "cmp": req.company_code.strip(),
        "brn": req.branch_code.strip(),
        "dcd": req.doc_code.strip(),
        "yar": year_val,
    })

    db.commit()

    return {
        "success": True,
        "message": f"บันทึกใบสั่งซื้อ #{po_num} เรียบร้อยแล้ว",
        "order_no": po_num,
        "total_amount": req.total_amount,
        "item_count": len(req.items),
    }


@router.put("/apm110/orders/{order_no}/cancel")
def cancel_apm110_order(order_no: int, db: Session = Depends(get_db)):
    """
    Cancel Purchase Order (Sets STOT3 = 'C' and STSOM3 = 'C')
    """
    sql_hdr = text('UPDATE iszdta."BIKOT3" SET "STSOT3" = \'C\' WHERE "ORDOT3" = :ord')
    res = db.execute(sql_hdr, {"ord": order_no})
    sql_det = text('UPDATE iszdta."BIKOM3" SET "STSOM3" = \'C\' WHERE "ORDOT3" = :ord')
    db.execute(sql_det, {"ord": order_no})
    db.commit()

    if res.rowcount == 0:
        raise HTTPException(status_code=404, detail=f"ไม่พบใบสั่งซื้อ #{order_no}")

    return {"success": True, "message": f"ยกเลิกใบสั่งซื้อ #{order_no} เรียบร้อยแล้ว"}
