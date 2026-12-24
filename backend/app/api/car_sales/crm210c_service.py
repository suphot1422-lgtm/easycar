"""
CRM210C Service — บันทึก/แก้ไข ใบขอซื้อรถยนต์ (Car Booking Order)
อ้างอิง Business Logic จาก AS/400 CRM210 / CRM211P และตาราง iszdta:
- BIKOT5, BIKOM5 (หัวเอกสาร SEQ=0 และของแถม SEQ>0, DCD='102')
- BIKNB1 (คุมเลขที่เอกสารรายเดือน N01NB1..N12NB1)
- BIKSTY (จอง/ปลดล็อกเลขตัวถัง STSSTY='A'/' ')
- BIKNAR (บันทึกช่วยจำ 6 บรรทัด)
- BIKAM4, BIKDC1 (ตรวจสอบสิทธิ์แก้ไข/ยกเลิก)
"""
from __future__ import annotations

import datetime
from typing import Any, Dict, List, Optional

from fastapi import HTTPException
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session


# ─── Date & Formatting Helpers ──────────────────────────────────────────────

def parse_date_to_yymmdd(date_str: Optional[str]) -> int:
    """Convert DD/MM/YY, DD/MM/YYYY, YYYY-MM-DD, or YYMMDD string to YYMMDD integer."""
    if not date_str:
        return 0
    s = str(date_str).strip()
    if not s:
        return 0
    if s.isdigit() and len(s) == 6:
        return int(s)
    if "/" in s:
        parts = s.split("/")
        if len(parts) == 3:
            dd = int(parts[0])
            mm = int(parts[1])
            yy_raw = int(parts[2])
            if yy_raw > 2500:
                yy_raw -= 543
            yy = yy_raw % 100
            return yy * 10000 + mm * 100 + dd
    if "-" in s:
        parts = s.split("-")
        if len(parts) == 3:
            yy_raw = int(parts[0])
            if yy_raw > 2500:
                yy_raw -= 543
            yy = yy_raw % 100
            mm = int(parts[1])
            dd = int(parts[2])
            return yy * 10000 + mm * 100 + dd
    return 0


def format_yymmdd_date(val: Any) -> str:
    """Format numeric YYMMDD (or YYYYMMDD) to DD/MM/YY."""
    if not val:
        return ""
    try:
        n = int(val)
    except (ValueError, TypeError):
        return ""
    if n <= 0:
        return ""
    s = str(n).zfill(6)
    if len(s) == 8:
        s = s[2:]
    if len(s) != 6:
        return ""
    yy, mm, dd = s[0:2], s[2:4], s[4:6]
    return f"{dd}/{mm}/{yy}"


def extract_ym_from_order_date(order_date: Optional[str]) -> tuple[int, int]:
    """Return (year_2d, month) from order_date or current date."""
    num = parse_date_to_yymmdd(order_date)
    if num > 0:
        s = str(num).zfill(6)
        yy = int(s[0:2])
        mm = int(s[2:4])
        if 1 <= mm <= 12:
            return yy, mm
    now = datetime.datetime.now()
    return int(now.strftime("%y")), now.month


# ─── Pydantic Schemas ───────────────────────────────────────────────────────

class Crm210AccessoryItem(BaseModel):
    item_code: Optional[str] = None
    item_name: str = ""
    color_code: Optional[str] = ""
    serial_no: Optional[str] = ""
    quantity: float = 1
    quantity2: float = 0.0
    unit_price: float = 0.0
    unit_price2: float = 0.0
    discount_pct: float = 0.0
    discount_amount: float = 0.0
    total_amount: float = 0.0
    is_free: bool = True
    warehouse: str = "GD1"
    status: str = "A"
    note: Optional[str] = None


class Crm210ExpenseItem(BaseModel):
    seq_no: Optional[int] = None
    expense_code: str = ""
    expense_name: Optional[str] = ""
    amount: float = 0.0
    payer_type: str = "1"      # 1-ลูกค้า, 2-บริษัท, 3-TIS, 4-ไฟแนนซ์, 5-โบรกเกอร์
    collector_type: str = "1"  # 1-บริษัท, 2-ไฟแนนซ์
    status: str = "A"          # A/I


class Crm210OrderPayload(BaseModel):
    company_code: str = "99"
    branch_code: str = "00"
    department_code: str = "00"
    order_no: Optional[int] = None
    order_date: Optional[str] = None
    customer_type: str = "1"
    customer_code: str
    customer_name: Optional[str] = None
    salesman_code: Optional[int] = None
    broker_code: Optional[str] = None
    co_buyer_1: Optional[str] = ""
    co_buyer_2: Optional[str] = ""

    # Vehicle Specifications (SCRN04)
    model_code: str
    color_code: Optional[str] = ""
    chassis_no: Optional[str] = ""
    engine_no: Optional[str] = ""
    product_type: str = "N"
    warehouse: str = "W00"
    delivery_date: Optional[str] = None

    # Financial Terms (SCRN04)
    car_price: float = 0.0
    discount_pct: float = 0.0
    discount_amount: float = 0.0
    net_price: float = 0.0
    tax_amount: float = 0.0
    vat_included: str = "Y"
    sale_type: str = "S"  # S=Cash, F=Finance

    # Finance Details
    finance_code: Optional[str] = ""
    down_payment: float = 0.0
    finance_amount: float = 0.0
    terms_months: int = 0
    interest_rate: float = 0.0
    monthly_payment: float = 0.0

    # Additional Fees (CM1..CM5)
    other_expenses: float = 0.0
    red_plate_deposit: float = 0.0
    reg_fee: float = 0.0
    booking_deposit: float = 0.0
    insurance_fee: float = 0.0

    # Insurance & Payment Info (SCRN10)
    compulsory_ins_code: Optional[str] = ""
    compulsory_contract_no: Optional[str] = ""
    compulsory_premium: float = 0.0
    compulsory_start_date: Optional[str] = None
    compulsory_end_date: Optional[str] = None
    voluntary_ins_code: Optional[str] = ""
    voluntary_sum_insured: float = 0.0
    voluntary_premium: float = 0.0
    voluntary_start_date: Optional[str] = None
    voluntary_end_date: Optional[str] = None
    receive_doc_date: Optional[str] = None
    receive_doc_no: Optional[str] = ""
    receive_person: Optional[str] = ""
    payment_method: Optional[str] = ""

    # Optional order_year for composite-key updates (ignored on create)
    order_year: Optional[int] = None
    # Notes & Narration (SCRN11 / NT1..NT6)
    notes: Optional[str] = ""
    narration_lines: List[str] = []
    accessories: List[Crm210AccessoryItem] = []
    expenses: List[Crm210ExpenseItem] = []


# ─── BIKNB1 Monthly Running Number (GENVOU / ADDVOU) ─────────────────────────

def peek_next_order_no(
    db: Session,
    company_code: str = "99",
    branch_code: str = "00",
    order_date: Optional[str] = None,
) -> Dict[str, Any]:
    """Read next available order number from iszdta.BIKNB1 (DCDNB1='102') without incrementing."""
    year_2d, month = extract_ym_from_order_date(order_date)
    col_name = f"N{month:02d}NB1"
    row = db.execute(
        text(f"""
            SELECT "{col_name}"
            FROM iszdta."BIKNB1"
            WHERE TRIM("CMPNB1") = :cmp
              AND TRIM("BRNNB1") = :brn
              AND TRIM("DCDNB1") = '102'
              AND "YARNB1" = :yar
        """),
        {"cmp": company_code.strip(), "brn": branch_code.strip(), "yar": year_2d},
    ).fetchone()
    base_val = month * 10000
    current_num = int(row[0]) if (row and row[0] is not None and int(row[0]) >= base_val) else base_val
    return {
        "company_code": company_code.strip(),
        "branch_code": branch_code.strip(),
        "year": year_2d,
        "month": month,
        "current_no": current_num,
        "next_order_no": current_num + 1,
    }


def allocate_next_order_no(
    db: Session,
    company_code: str,
    branch_code: str,
    year_2d: int,
    month: int,
) -> int:
    """Atomically increment and return next order number from iszdta.BIKNB1 (DCDNB1='102')."""
    cmp_val = company_code.strip() or "99"
    brn_val = branch_code.strip() or "00"
    col_name = f"N{month:02d}NB1"
    base_val = month * 10000

    row = db.execute(
        text(f"""
            SELECT "{col_name}"
            FROM iszdta."BIKNB1"
            WHERE TRIM("CMPNB1") = :cmp
              AND TRIM("BRNNB1") = :brn
              AND TRIM("DCDNB1") = '102'
              AND "YARNB1" = :yar
            FOR UPDATE
        """),
        {"cmp": cmp_val, "brn": brn_val, "yar": year_2d},
    ).fetchone()

    if not row:
        init_vals = {f"n{m:02d}": m * 10000 for m in range(1, 13)}
        next_no = base_val + 1
        init_vals[f"n{month:02d}"] = next_no
        db.execute(
            text("""
                INSERT INTO iszdta."BIKNB1" (
                    "STSNB1", "CMPNB1", "BRNNB1", "DCDNB1", "YARNB1",
                    "N01NB1", "N02NB1", "N03NB1", "N04NB1", "N05NB1", "N06NB1",
                    "N07NB1", "N08NB1", "N09NB1", "N10NB1", "N11NB1", "N12NB1"
                ) VALUES (
                    'A', :cmp, :brn, '102', :yar,
                    :n01, :n02, :n03, :n04, :n05, :n06,
                    :n07, :n08, :n09, :n10, :n11, :n12
                )
            """),
            {"cmp": cmp_val, "brn": brn_val, "yar": year_2d, **init_vals},
        )
        return next_no

    current_val = int(row[0]) if row[0] is not None else base_val
    if current_val < base_val:
        current_val = base_val
    next_no = current_val + 1

    db.execute(
        text(f"""
            UPDATE iszdta."BIKNB1"
            SET "{col_name}" = :next_no
            WHERE TRIM("CMPNB1") = :cmp
              AND TRIM("BRNNB1") = :brn
              AND TRIM("DCDNB1") = '102'
              AND "YARNB1" = :yar
        """),
        {"next_no": next_no, "cmp": cmp_val, "brn": brn_val, "yar": year_2d},
    )
    return next_no


# ─── Edit / Cancel Guard (AS/400 R0020: BIKAM4, BIKDC1, APPOT5) ─────────────

def check_order_locks(
    db: Session,
    order_no: int,
    company_code: str,
    branch_code: str,
    department_code: str,
    chassis_no: str,
    model_code: str,
    status: str,
    is_approved: bool,
) -> tuple[bool, bool, str]:
    """
    Return (is_editable, is_cancellable, lock_reason) per AS/400 R0020.
    """
    st = (status or "A").strip().upper()
    if st in ("I", "C"):
        return False, False, "เอกสารนี้ถูกยกเลิกแล้ว"
    if is_approved:
        return False, False, "เอกสารนี้อนุมัติแล้ว ไม่สามารถแก้ไขหรือยกเลิกได้"

    # Check BIKAM4 payment mismatch (AMTAM4 != BALAM4) — blocks CANCEL only; pending orders remain EDITABLE until approved
    am4_mismatch = db.execute(
        text("""
            SELECT 1 FROM iszdta."BIKAM4"
            WHERE TRIM("CMPAM4") = :cmp
              AND TRIM("BRNAM4") = :brn
              AND TRIM("DCDAM4") = '102'
              AND "DNOAM4" = :ord
              AND COALESCE("AMTAM4", 0) != COALESCE("BALAM4", 0)
            LIMIT 1
        """),
        {"cmp": company_code, "brn": branch_code, "ord": order_no},
    ).fetchone()
    if am4_mismatch:
        return True, False, "มีการรับชำระเงินมัดจำแล้ว (แก้ไขได้จนกว่าจะอนุมัติขาย แต่ไม่สามารถยกเลิกเอกสารได้)"

    # Check BIKDC1 delivery control — blocks CANCEL only; pending orders remain EDITABLE until approved
    if chassis_no:
        dc1_exists = db.execute(
            text("""
                SELECT 1 FROM iszdta."BIKDC1"
                WHERE TRIM("CMPDC1") = :cmp
                  AND TRIM("BRNDC1") = :brn
                  AND TRIM("DEPDC1") = :dep
                  AND TRIM("FRMDC1") = :ser
                  AND TRIM("PRDDC1") = :prd
                  AND "SEQDC1" = 1
                LIMIT 1
            """),
            {
                "cmp": company_code,
                "brn": branch_code,
                "dep": department_code,
                "ser": chassis_no,
                "prd": model_code,
            },
        ).fetchone()
        if dc1_exists:
            return True, False, "รถคันนี้อยู่ระหว่างดำเนินการส่งมอบ (ไม่สามารถยกเลิกเอกสารได้)"

    return True, True, ""


# ─── 1. List Orders (Screen 1) ─────────────────────────────────────────────

def list_crm210_orders(
    db: Session,
    company_code: str = "99",
    branch_code: str = "00",
    department_code: str = "ALL",
    status: str = "ALL",
    action_mode: str = "ALL",
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    search: Optional[str] = None,
    page: int = 1,
    limit: int = 10,
) -> Dict[str, Any]:
    """List Car Booking Orders (BIKOT5 SEQOT5=0, DCDOT5='102') with Dual Filter & Lock Checks."""
    conditions = ['TRIM(o."DCDOT5") = \'102\'', 'o."SEQOT5" = 0']
    params: Dict[str, Any] = {}

    if company_code and company_code != "ALL":
        conditions.append('TRIM(o."CMPOT5") = :cmp')
        params["cmp"] = company_code.strip()

    if branch_code and branch_code != "ALL":
        conditions.append('TRIM(o."BRNOT5") = :brn')
        params["brn"] = branch_code.strip()

    if department_code and department_code != "ALL":
        conditions.append('TRIM(o."DEPOT5") = :dep')
        params["dep"] = department_code.strip()

    if status and status.upper() != "ALL":
        st = status.upper()
        if st == "A":
            conditions.append('(o."STSOT5" IS NULL OR TRIM(o."STSOT5") IN (\'\', \'A\'))')
        elif st in ("I", "C"):
            conditions.append('TRIM(o."STSOT5") IN (\'I\', \'C\')')

    if date_from:
        n_from = parse_date_to_yymmdd(date_from)
        if n_from > 0:
            conditions.append('o."ODTOT5" >= :date_from')
            params["date_from"] = n_from

    if date_to:
        n_to = parse_date_to_yymmdd(date_to)
        if n_to > 0:
            conditions.append('o."ODTOT5" <= :date_to')
            params["date_to"] = n_to

    if search and search.strip():
        s = f"%{search.strip()}%"
        conditions.append("""
            (CAST(o."ORDOT5" AS TEXT) ILIKE :s
             OR LPAD(CAST(o."ORDOT5" AS TEXT), 6, '0') ILIKE :s
             OR o."CNOOT5" ILIKE :s
             OR o."PRDOT5" ILIKE :s
             OR o."SEROT5" ILIKE :s
             OR o."STYOT5" ILIKE :s
             OR c."TNMCM1" ILIKE :s
             OR m."FNMMAS" ILIKE :s
             OR m."LNMMAS" ILIKE :s
             OR p."TN1PM1" ILIKE :s
             OR sm."MASFNM" ILIKE :s
             OR sm."MASLNM" ILIKE :s)
        """)
        params["s"] = s

    # Action Mode SQL Filter (EDITABLE = ปกติ + ยังไม่อนุมัติขาย; VIEW_ONLY = อนุมัติแล้วหรือยกเลิก)
    editable_expr = """
        (COALESCE(NULLIF(TRIM(o."STSOT5"), ''), 'A') = 'A'
         AND COALESCE(TRIM(o."APPOT5"), 'N') != 'Y')
    """
    cancellable_expr = """
        (COALESCE(NULLIF(TRIM(o."STSOT5"), ''), 'A') = 'A'
         AND COALESCE(TRIM(o."APPOT5"), 'N') != 'Y'
         AND NOT EXISTS (
             SELECT 1 FROM iszdta."BIKAM4" a4
             WHERE TRIM(a4."CMPAM4") = TRIM(o."CMPOT5")
               AND TRIM(a4."BRNAM4") = TRIM(o."BRNOT5")
               AND TRIM(a4."DCDAM4") = '102'
               AND a4."DNOAM4" = o."ORDOT5"
               AND COALESCE(a4."AMTAM4", 0) != COALESCE(a4."BALAM4", 0)
         )
         AND NOT EXISTS (
             SELECT 1 FROM iszdta."BIKDC1" dc
             WHERE TRIM(dc."CMPDC1") = TRIM(o."CMPOT5")
               AND TRIM(dc."BRNDC1") = TRIM(o."BRNOT5")
               AND TRIM(dc."DEPDC1") = TRIM(o."DEPOT5")
               AND TRIM(dc."FRMDC1") = TRIM(o."SEROT5")
               AND TRIM(dc."PRDDC1") = TRIM(o."PRDOT5")
               AND dc."SEQDC1" = 1
         ))
    """
    if action_mode and action_mode.upper() == "EDITABLE":
        conditions.append(editable_expr)
    elif action_mode and action_mode.upper() == "VIEW_ONLY":
        conditions.append(f"NOT ({editable_expr})")

    where_clause = " AND ".join(conditions)
    offset = (page - 1) * limit
    params["limit"] = limit
    params["offset"] = offset
    has_search = bool(search and search.strip())

    if has_search:
        sql_stats = text(f"""
            SELECT
                COUNT(*) AS total_count,
                COALESCE(SUM(CASE WHEN COALESCE(NULLIF(TRIM(o."STSOT5"), ''), 'A') = 'A' THEN o."NETOT5" ELSE 0 END), 0) AS total_net
            FROM iszdta."BIKOT5" o
            LEFT JOIN iszdta."BIKCM1" c ON TRIM(o."CNOOT5") = TRIM(c."CNOCM1")
            LEFT JOIN iszdta."BIKMAS" m
              ON TRIM(m."CMPMAS") = TRIM(o."CMPOT5")
             AND TRIM(m."DIVMAS") = TRIM(o."BRNOT5")
             AND TRIM(m."ETYMAS") = '1'
             AND m."EPNMAS" = CAST(NULLIF(REGEXP_REPLACE(SUBSTRING(TRIM(o."CNOOT5"), 2), '[^0-9]', '', 'g'), '') AS NUMERIC)
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(o."PRDOT5") = TRIM(p."ITNPM1")
            LEFT JOIN iszdta."PAYMAS" sm ON o."SMNOT5" = sm."MASEPN"
            WHERE {where_clause}
        """)
    else:
        sql_stats = text(f"""
            SELECT
                COUNT(*) AS total_count,
                COALESCE(SUM(CASE WHEN COALESCE(NULLIF(TRIM(o."STSOT5"), ''), 'A') = 'A' THEN o."NETOT5" ELSE 0 END), 0) AS total_net
            FROM iszdta."BIKOT5" o
            WHERE {where_clause}
        """)
    stats = db.execute(sql_stats, params).mappings().fetchone()
    total = int(stats["total_count"] or 0) if stats else 0
    total_net = float(stats["total_net"] or 0) if stats else 0.0

    from_source = (
        f'(SELECT * FROM iszdta."BIKOT5" o WHERE {where_clause} ORDER BY o."ORDOT5" DESC LIMIT :limit OFFSET :offset) o'
        if not has_search
        else 'iszdta."BIKOT5" o'
    )
    outer_where = "1=1" if not has_search else where_clause
    outer_limit = "" if not has_search else "LIMIT :limit OFFSET :offset"

    sql_rows = text(f"""
        SELECT
            COALESCE(NULLIF(TRIM(o."STSOT5"), ''), 'A') AS status,
            o."YAROT5" AS order_year,
            o."ORDOT5" AS order_no,
            o."ODTOT5" AS order_date,
            TRIM(o."CMPOT5") AS company_code,
            TRIM(o."BRNOT5") AS branch_code,
            TRIM(o."DEPOT5") AS department_code,
            COALESCE(TRIM(dep."TNMCDE"), '') AS department_name,
            TRIM(o."CNOOT5") AS customer_code,
            COALESCE(
                NULLIF(TRIM(c."TNMCM1"), ''),
                NULLIF(TRIM(CONCAT(
                    CASE WHEN m."PREMAS" = '1' THEN 'นาย'
                         WHEN m."PREMAS" = '2' THEN 'นาง'
                         WHEN m."PREMAS" = '3' THEN 'น.ส.'
                         ELSE '' END,
                    m."FNMMAS", ' ', m."LNMMAS"
                )), ''),
                TRIM(o."CNOOT5")
            ) AS customer_name,
            TRIM(o."PRDOT5") AS model_code,
            COALESCE(TRIM(p."TN1PM1"), TRIM(o."PRDOT5")) AS model_name,
            TRIM(o."COLOT5") AS color_code,
            COALESCE(TRIM(col."TNMCDE"), '') AS color_name,
            TRIM(o."SEROT5") AS chassis_no,
            TRIM(o."STYOT5") AS engine_no,
            COALESCE(o."UP1OT5", 0) AS unit_price,
            COALESCE(o."NETOT5", 0) AS net_amount,
            TRIM(o."STPOT5") AS sale_type,
            o."SMNOT5" AS salesman_code,
            COALESCE(NULLIF(TRIM(sm."MASFNM") || ' ' || TRIM(sm."MASLNM"), ' '), '') AS salesman_name,
            COALESCE(TRIM(o."APPOT5"), 'N') AS app_flag,
            COALESCE(TRIM(o."PRTOT5"), 'N') AS prt_flag,
            {editable_expr} AS is_editable,
            {cancellable_expr} AS is_cancellable
        FROM {from_source}
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(o."CNOOT5") = TRIM(c."CNOCM1")
        LEFT JOIN iszdta."BIKMAS" m
          ON TRIM(m."CMPMAS") = TRIM(o."CMPOT5")
         AND TRIM(m."DIVMAS") = TRIM(o."BRNOT5")
         AND TRIM(m."ETYMAS") = '1'
         AND m."EPNMAS" = CAST(NULLIF(REGEXP_REPLACE(SUBSTRING(TRIM(o."CNOOT5"), 2), '[^0-9]', '', 'g'), '') AS NUMERIC)
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(o."PRDOT5") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKCDE" col ON col."CIDCDE" = 'IC' AND TRIM(col."CNOCDE") = TRIM(o."COLOT5")
        LEFT JOIN iszdta."BIKCDE" dep ON dep."CIDCDE" = 'DP' AND TRIM(dep."CNOCDE") = TRIM(o."DEPOT5")
        LEFT JOIN iszdta."PAYMAS" sm ON o."SMNOT5" = sm."MASEPN"
        WHERE {outer_where}
        ORDER BY o."ORDOT5" DESC
        {outer_limit}
    """)
    rows = db.execute(sql_rows, params).mappings().fetchall()
    items = []
    for r in rows:
        st = (r["status"] or "A").strip().upper()
        is_cancelled = st in ("I", "C")
        is_editable = bool(r["is_editable"])
        is_cancellable = bool(r["is_cancellable"])
        items.append({
            "status": "I" if is_cancelled else "A",
            "order_year": int(r["order_year"] or 0),
            "order_no": int(r["order_no"] or 0),
            "order_date": int(r["order_date"] or 0),
            "order_date_formatted": format_yymmdd_date(r["order_date"]),
            "company_code": r["company_code"] or "99",
            "branch_code": r["branch_code"] or "00",
            "department_code": r["department_code"] or "00",
            "department_name": r["department_name"] or "",
            "customer_code": r["customer_code"] or "",
            "customer_name": r["customer_name"] or "",
            "model_code": r["model_code"] or "",
            "model_name": r["model_name"] or "",
            "color_code": r["color_code"] or "",
            "color_name": r["color_name"] or "",
            "chassis_no": r["chassis_no"] or "",
            "engine_no": r["engine_no"] or "",
            "unit_price": float(r["unit_price"] or 0),
            "net_amount": float(r["net_amount"] or 0),
            "sale_type": (r["sale_type"] or "S").strip(),
            "salesman_code": int(r["salesman_code"] or 0),
            "salesman_name": r["salesman_name"] or "",
            "is_approved": r["app_flag"] == "Y",
            "is_printed": r["prt_flag"] == "Y",
            "is_editable": is_editable,
            "is_cancellable": is_cancellable,
        })

    return {
        "total": total,
        "total_net_amount": round(total_net, 2),
        "items": items,
        "page": page,
        "limit": limit,
    }


# ─── 2. Get Order Detail ────────────────────────────────────────────────────

def get_crm210_order_detail(
    db: Session,
    order_no: int,
    year: Optional[int] = None,
    company_code: Optional[str] = None,
    branch_code: Optional[str] = None,
) -> Dict[str, Any]:
    """Get full car booking order detail from BIKOT5, BIKOM5, BIKNAR, BIKRT4."""
    key_conds = ['TRIM(o."DCDOT5") = \'102\'', 'o."ORDOT5" = :ord', 'o."SEQOT5" = 0']
    key_params: Dict[str, Any] = {"ord": order_no}
    if year is not None:
        key_conds.append('o."YAROT5" = :yar')
        key_params["yar"] = year
    if company_code:
        key_conds.append('TRIM(o."CMPOT5") = :cmp')
        key_params["cmp"] = company_code.strip()
    if branch_code:
        key_conds.append('TRIM(o."BRNOT5") = :brn')
        key_params["brn"] = branch_code.strip()
    where_key = " AND ".join(key_conds)
    sql = text(f"""
        SELECT
            COALESCE(NULLIF(TRIM(o."STSOT5"), ''), 'A') AS status,
            o."YAROT5" AS order_year,
            o."ORDOT5" AS order_no,
            o."ODTOT5" AS order_date,
            TRIM(o."CMPOT5") AS company_code,
            TRIM(o."BRNOT5") AS branch_code,
            TRIM(o."DEPOT5") AS department_code,
            COALESCE(TRIM(dep."TNMCDE"), '') AS department_name,
            TRIM(o."CNOOT5") AS customer_code,
            COALESCE(
                NULLIF(TRIM(c."TNMCM1"), ''),
                NULLIF(TRIM(CONCAT(
                    CASE WHEN m."PREMAS" = '1' THEN 'นาย'
                         WHEN m."PREMAS" = '2' THEN 'นาง'
                         WHEN m."PREMAS" = '3' THEN 'น.ส.'
                         ELSE '' END,
                    m."FNMMAS", ' ', m."LNMMAS"
                )), ''),
                TRIM(o."CNOOT5")
            ) AS customer_name,
            COALESCE(TRIM(c."TA1CM1"), TRIM(m."AD1MAS"), '') AS customer_address1,
            COALESCE(TRIM(c."TA2CM1"), TRIM(m."AD2MAS"), '') AS customer_address2,
            COALESCE(TRIM(m."PHNMAS"), '') AS customer_phone,
            COALESCE(TRIM(e."CDNECI"), '') AS customer_tax_id,
            o."SMNOT5" AS salesman_code,
            COALESCE(NULLIF(TRIM(sm."MASFNM") || ' ' || TRIM(sm."MASLNM"), ' '), '') AS salesman_name,
            COALESCE(TRIM(o."GN1OT5"), TRIM(o."BRKOT5"), '') AS broker_code,
            COALESCE(TRIM(brk."TNMCM1"), '') AS broker_name,
            TRIM(o."PRDOT5") AS model_code,
            COALESCE(TRIM(p."TN1PM1"), TRIM(o."PRDOT5")) AS model_name,
            COALESCE((
                SELECT TRIM(sp.image_url)
                FROM iszdta.setup_products sp
                WHERE UPPER(TRIM(sp.item_no)) = UPPER(TRIM(o."PRDOT5"))
                  AND sp.image_url IS NOT NULL
                  AND TRIM(sp.image_url) != ''
                ORDER BY CASE WHEN TRIM(sp.company) = TRIM(o."CMPOT5") THEN 0 ELSE 1 END
                LIMIT 1
            ), '') AS model_image_url,
            TRIM(o."COLOT5") AS color_code,
            COALESCE(TRIM(col."TNMCDE"), '') AS color_name,
            TRIM(o."SEROT5") AS chassis_no,
            TRIM(o."STYOT5") AS engine_no,
            TRIM(o."WHSOT5") AS warehouse,
            COALESCE(TRIM(wh."TNMCDE"), '') AS warehouse_name,
            TRIM(o."PTYOT5") AS product_type,
            o."EPDOT5" AS delivery_date,
            COALESCE(o."UP1OT5", 0) AS car_price,
            COALESCE(o."PDCOT5", 0) AS discount_pct,
            COALESCE(o."PDAOT5", 0) AS discount_amount,
            COALESCE(o."NETOT5", 0) AS net_price,
            COALESCE(o."TAXOT5", 0) AS tax_amount,
            TRIM(o."STPOT5") AS sale_type,
            TRIM(o."FCDOT5") AS finance_code,
            COALESCE(TRIM(fc."TNMCM1"), '') AS finance_name,
            COALESCE(o."DWTOT5", 0) AS down_payment,
            COALESCE(o."PPYOT5", 0) AS finance_amount,
            COALESCE(o."NLEOT5", 0) AS terms_months,
            COALESCE(o."RATOT5", 0) AS interest_rate,
            COALESCE(o."PMMOT5", 0) AS monthly_payment,
            COALESCE(o."CM1OT5", 0) AS other_expenses,
            COALESCE(o."CM2OT5", 0) AS red_plate_deposit,
            COALESCE(om."CM3OM5", 0) AS reg_fee,
            COALESCE(om."CM4OM5", 0) AS booking_deposit,
            COALESCE(om."CM5OM5", 0) AS insurance_fee,
            TRIM(o."ICDOT5") AS compulsory_ins_code,
            COALESCE(TRIM(ic."TNMCM1"), '') AS compulsory_ins_name,
            TRIM(o."CN1OT5") AS compulsory_contract_no,
            COALESCE(o."ITSOT5", 0) AS compulsory_premium,
            o."SDTOT5" AS compulsory_start_date,
            o."EDTOT5" AS compulsory_end_date,
            TRIM(o."ISDOT5") AS voluntary_ins_code,
            COALESCE(TRIM(vc."TNMCM1"), '') AS voluntary_ins_name,
            COALESCE(o."IVSOT5", 0) AS voluntary_sum_insured,
            COALESCE(o."INTOT5", 0) AS voluntary_premium,
            o."BDTOT5" AS voluntary_start_date,
            o."FDTOT5" AS voluntary_end_date,
            o."RDTOT5" AS receive_doc_date,
            TRIM(o."DNOOT5") AS receive_doc_no,
            TRIM(o."PSROT5") AS receive_person,
            TRIM(o."PAYOT5") AS payment_method,
            TRIM(o."APPOT5") AS app_flag,
            o."APDOT5" AS approved_date,
            COALESCE(om."APNOM5", 0) AS approval_no,
            TRIM(o."PRTOT5") AS prt_flag,
            TRIM(o."NT1OT5") AS note1,
            TRIM(o."NT2OT5") AS note2,
            TRIM(o."NT3OT5") AS note3,
            TRIM(o."NT4OT5") AS note4,
            TRIM(o."NT5OT5") AS note5,
            TRIM(o."NT6OT5") AS note6,
            TRIM(o."USROT5") AS user_code
        FROM iszdta."BIKOT5" o
        LEFT JOIN iszdta."BIKOM5" om
          ON om."YAROM5" = o."YAROT5"
         AND TRIM(om."CMPOM5") = TRIM(o."CMPOT5")
         AND TRIM(om."BRNOM5") = TRIM(o."BRNOT5")
         AND TRIM(om."DCDOM5") = '102'
         AND om."ORDOM5" = o."ORDOT5"
         AND om."SEQOM5" = 0
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(o."CNOOT5") = TRIM(c."CNOCM1")
        LEFT JOIN iszdta."BIKMAS" m
          ON TRIM(m."CMPMAS") = TRIM(o."CMPOT5")
         AND TRIM(m."DIVMAS") = TRIM(o."BRNOT5")
         AND TRIM(m."ETYMAS") = '1'
         AND m."EPNMAS" = CAST(NULLIF(REGEXP_REPLACE(SUBSTRING(TRIM(o."CNOOT5"), 2), '[^0-9]', '', 'g'), '') AS NUMERIC)
        LEFT JOIN iszdta."BIKECI" e ON e."EPNECI" = m."EPNMAS" AND (e."CDCECI" = '001' OR e."CDCECI" IS NULL)
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(o."PRDOT5") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKCDE" col ON col."CIDCDE" = 'IC' AND TRIM(col."CNOCDE") = TRIM(o."COLOT5")
        LEFT JOIN iszdta."BIKCDE" wh ON wh."CIDCDE" = 'WH' AND TRIM(wh."CNOCDE") = TRIM(o."WHSOT5")
        LEFT JOIN iszdta."BIKCDE" dep ON dep."CIDCDE" = 'DP' AND TRIM(dep."CNOCDE") = TRIM(o."DEPOT5")
        LEFT JOIN iszdta."BIKCM1" fc ON TRIM(o."FCDOT5") = TRIM(fc."CNOCM1")
        LEFT JOIN iszdta."BIKCM1" brk ON TRIM(COALESCE(o."GN1OT5", o."BRKOT5")) = TRIM(brk."CNOCM1")
        LEFT JOIN iszdta."BIKCM1" ic ON TRIM(o."ICDOT5") = TRIM(ic."CNOCM1")
        LEFT JOIN iszdta."BIKCM1" vc ON TRIM(o."ISDOT5") = TRIM(vc."CNOCM1")
        LEFT JOIN iszdta."PAYMAS" sm ON o."SMNOT5" = sm."MASEPN"
        WHERE {where_key}
        ORDER BY o."YAROT5" DESC
        LIMIT 1
    """)
    row = db.execute(sql, key_params).mappings().fetchone()
    if not row:
        raise HTTPException(status_code=404, detail=f"ไม่พบใบขอซื้อรถยนต์เลขที่ {order_no}")

    d = dict(row)
    st = (d["status"] or "A").strip().upper()
    is_cancelled = st in ("I", "C")
    is_approved = (d["app_flag"] or "").strip() == "Y"
    is_editable, is_cancellable, lock_reason = check_order_locks(
        db,
        order_no=order_no,
        company_code=d["company_code"] or "99",
        branch_code=d["branch_code"] or "00",
        department_code=d["department_code"] or "00",
        chassis_no=d["chassis_no"] or "",
        model_code=d["model_code"] or "",
        status=st,
        is_approved=is_approved,
    )

    cno = d["customer_code"] or ""
    customer_type = "2" if cno.startswith("2") else "1"

    # Narration from BIKNAR (fallback to NT1OT5..NT6OT5)
    ord_yar = int(d["order_year"] or 0)
    ord_cmp = (d["company_code"] or "99").strip()
    ord_brn = (d["branch_code"] or "00").strip()
    nar_row = db.execute(
        text("""
            SELECT "NA1NAR", "NA2NAR", "NA3NAR", "NA4NAR", "NA5NAR", "NA6NAR"
            FROM iszdta."BIKNAR"
            WHERE "YARNAR" = :yar AND TRIM("CMPNAR") = :cmp AND TRIM("BRNNAR") = :brn
              AND TRIM("DCDNAR") = '102' AND "ORDNAR" = :ord AND "SEQNAR" = 0
            LIMIT 1
        """),
        {"yar": ord_yar, "cmp": ord_cmp, "brn": ord_brn, "ord": order_no},
    ).mappings().fetchone()
    if nar_row:
        narration_lines = [
            (nar_row["NA1NAR"] or "").strip(),
            (nar_row["NA2NAR"] or "").strip(),
            (nar_row["NA3NAR"] or "").strip(),
            (nar_row["NA4NAR"] or "").strip(),
            (nar_row["NA5NAR"] or "").strip(),
            (nar_row["NA6NAR"] or "").strip(),
        ]
    else:
        narration_lines = [
            (d.get("note1") or "").strip(),
            (d.get("note2") or "").strip(),
            (d.get("note3") or "").strip(),
            (d.get("note4") or "").strip(),
            (d.get("note5") or "").strip(),
            (d.get("note6") or "").strip(),
        ]

    # Accessories SEQOT5 > 0
    acc_rows = db.execute(
        text("""
            SELECT
                a."SEQOT5" AS seq_no,
                TRIM(a."FPDOT5") AS item_code,
                COALESCE(TRIM(p."TN1PM1"), TRIM(a."FPDOT5")) AS item_name,
                TRIM(a."FCLOT5") AS color_code,
                TRIM(a."FSROT5") AS serial_no,
                COALESCE(a."FQ1OT5", 1) AS quantity,
                COALESCE(a."FQ2OT5", 0) AS quantity2,
                COALESCE(a."FU1OT5", 0) AS unit_price,
                COALESCE(a."FU2OT5", 0) AS unit_price2,
                COALESCE(a."FDSOT5", 0) AS discount_pct,
                COALESCE(a."FPAOT5", 0) AS total_amount,
                TRIM(a."FGDOT5") AS is_free_raw,
                TRIM(a."FWHOT5") AS warehouse,
                COALESCE(NULLIF(TRIM(a."STSOT5"), ''), 'A') AS status
            FROM iszdta."BIKOT5" a
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(a."FPDOT5") = TRIM(p."ITNPM1")
            WHERE a."YAROT5" = :yar AND TRIM(a."CMPOT5") = :cmp AND TRIM(a."BRNOT5") = :brn
              AND TRIM(a."DCDOT5") = '102' AND a."ORDOT5" = :ord AND a."SEQOT5" > 0
            ORDER BY a."SEQOT5" ASC
        """),
        {"yar": ord_yar, "cmp": ord_cmp, "brn": ord_brn, "ord": order_no},
    ).mappings().fetchall()

    accessories = []
    for a in acc_rows:
        q1 = float(a["quantity"] or 0)
        q2 = float(a["quantity2"] or 0)
        u1 = float(a["unit_price"] or 0)
        u2 = float(a["unit_price2"] or 0)
        dp = float(a["discount_pct"] or 0)
        gross = q1 * u1 + q2 * u2
        computed_total = round(max(0.0, gross - (gross * dp / 100.0)), 2)
        accessories.append({
            "seq_no": int(a["seq_no"]),
            "item_code": a["item_code"] or "",
            "item_name": a["item_name"] or a["item_code"] or "",
            "color_code": a["color_code"] or "",
            "serial_no": a["serial_no"] or "",
            "quantity": float(a["quantity"] or 1),
            "quantity2": q2,
            "unit_price": u1,
            "unit_price2": u2,
            "discount_pct": dp,
            "total_amount": computed_total,
            "is_free": (a["is_free_raw"] or "1") in ("1", "Y", "0", ""),
            "warehouse": a["warehouse"] or "GD1",
            "status": (a["status"] or "A").strip() or "A",
        })

    # Expenses from iszdta."BIKEXP" (SCRN06)
    exp_rows = db.execute(
        text("""
            SELECT
                e."SEQEXP" AS seq_no,
                TRIM(e."CDCEXP") AS expense_code,
                COALESCE(TRIM(c."TNMCDE"), TRIM(e."CDCEXP"), '') AS expense_name,
                COALESCE(e."AMTEXP", 0) AS amount,
                COALESCE(NULLIF(TRIM(e."TP1EXP"), ''), '1') AS payer_type,
                COALESCE(NULLIF(TRIM(e."TP2EXP"), ''), '1') AS collector_type,
                COALESCE(NULLIF(TRIM(e."STSEXP"), ''), 'A') AS status
            FROM iszdta."BIKEXP" e
            LEFT JOIN iszdta."BIKCDE" c
              ON TRIM(c."CIDCDE") = 'ET' AND TRIM(c."CNOCDE") = TRIM(e."CDCEXP")
            WHERE e."YAREXP" = :yar AND TRIM(e."CMPEXP") = :cmp AND TRIM(e."BRNEXP") = :brn
              AND TRIM(e."DCDEXP") = '102' AND e."ORDEXP" = :ord
            ORDER BY e."SEQEXP" ASC
        """),
        {"yar": ord_yar, "cmp": ord_cmp, "brn": ord_brn, "ord": order_no},
    ).mappings().fetchall()

    expenses = [
        {
            "seq_no": int(e["seq_no"] or 0),
            "expense_code": e["expense_code"] or "",
            "expense_name": e["expense_name"] or e["expense_code"] or "",
            "amount": float(e["amount"] or 0),
            "payer_type": (e["payer_type"] or "1").strip(),
            "collector_type": (e["collector_type"] or "1").strip(),
            "status": (e["status"] or "A").strip() or "A",
        }
        for e in exp_rows
    ]

    return {
        "status": "I" if is_cancelled else "A",
        "order_year": ord_yar,
        "order_no": int(d["order_no"]),
        "order_date": format_yymmdd_date(d["order_date"]),
        "order_date_num": int(d["order_date"] or 0),
        "company_code": d["company_code"] or "99",
        "branch_code": d["branch_code"] or "00",
        "department_code": d["department_code"] or "00",
        "department_name": d["department_name"] or "",
        "customer_type": customer_type,
        "customer_code": cno,
        "customer_name": d["customer_name"] or "",
        "customer_address1": d["customer_address1"] or "",
        "customer_address2": d["customer_address2"] or "",
        "customer_phone": d["customer_phone"] or "",
        "customer_tax_id": d["customer_tax_id"] or "",
        "salesman_code": int(d["salesman_code"] or 0),
        "salesman_name": d["salesman_name"] or "",
        "broker_code": d["broker_code"] or "",
        "broker_name": d["broker_name"] or "",
        "model_code": d["model_code"] or "",
        "model_name": d["model_name"] or "",
        "model_image_url": d["model_image_url"] or "",
        "color_code": d["color_code"] or "",
        "color_name": d["color_name"] or "",
        "chassis_no": d["chassis_no"] or "",
        "engine_no": d["engine_no"] or "",
        "warehouse": d["warehouse"] or "W00",
        "warehouse_name": d["warehouse_name"] or "",
        "product_type": (d["product_type"] or "N").strip(),
        "delivery_date": format_yymmdd_date(d["delivery_date"]),
        "car_price": float(d["car_price"] or 0),
        "discount_pct": float(d["discount_pct"] or 0),
        "discount_amount": float(d["discount_amount"] or 0),
        "net_price": float(d["net_price"] or 0),
        "tax_amount": float(d["tax_amount"] or 0),
        "vat_included": "Y" if float(d["tax_amount"] or 0) > 0 else "N",
        "sale_type": (d["sale_type"] or "S").strip(),
        "finance_code": d["finance_code"] or "",
        "finance_name": d["finance_name"] or "",
        "down_payment": float(d["down_payment"] or 0),
        "finance_amount": (
            max(0.0, round(float(d["net_price"] or 0) - float(d["down_payment"] or 0), 2))
            if (d["sale_type"] or "S").strip() == "F"
            else 0.0
        ),
        "terms_months": int(d["terms_months"] or 0),
        "interest_rate": float(d["interest_rate"] or 0),
        "monthly_payment": float(d["monthly_payment"] or 0),
        "other_expenses": float(d["other_expenses"] or 0),
        "red_plate_deposit": float(d["red_plate_deposit"] or 0),
        "reg_fee": float(d["reg_fee"] or 0),
        "booking_deposit": float(d["booking_deposit"] or 0),
        "insurance_fee": float(d["insurance_fee"] or 0),
        "compulsory_ins_code": d["compulsory_ins_code"] or "",
        "compulsory_ins_name": d["compulsory_ins_name"] or "",
        "compulsory_contract_no": d["compulsory_contract_no"] or "",
        "compulsory_premium": float(d["compulsory_premium"] or 0),
        "compulsory_start_date": format_yymmdd_date(d["compulsory_start_date"]),
        "compulsory_end_date": format_yymmdd_date(d["compulsory_end_date"]),
        "voluntary_ins_code": d["voluntary_ins_code"] or "",
        "voluntary_ins_name": d["voluntary_ins_name"] or "",
        "voluntary_sum_insured": float(d["voluntary_sum_insured"] or 0),
        "voluntary_premium": float(d["voluntary_premium"] or 0),
        "voluntary_start_date": format_yymmdd_date(d["voluntary_start_date"]),
        "voluntary_end_date": format_yymmdd_date(d["voluntary_end_date"]),
        "receive_doc_date": format_yymmdd_date(d["receive_doc_date"]),
        "receive_doc_no": d["receive_doc_no"] or "",
        "receive_person": d["receive_person"] or "",
        "payment_method": d["payment_method"] or "",
        "is_approved": is_approved,
        "approved_date": format_yymmdd_date(d["approved_date"]),
        "approval_no": int(d["approval_no"] or 0),
        "is_printed": (d["prt_flag"] or "").strip() == "Y",
        "is_editable": is_editable,
        "is_cancellable": is_cancellable,
        "lock_reason": lock_reason,
        "notes": (d.get("note1") or "").strip(),
        "narration_lines": narration_lines,
        "accessories": accessories,
        "expenses": expenses,
    }


def list_crm210_expense_types(db: Session, search: Optional[str] = None) -> List[Dict[str, Any]]:
    """List expense type codes from iszdta.BIKCDE (CIDCDE='ET') for SCRN06."""
    params: Dict[str, Any] = {}
    where = 'TRIM("CIDCDE") = \'ET\' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != \'\''
    if search and search.strip():
        where += ' AND (TRIM("CNOCDE") ILIKE :q OR TRIM("TNMCDE") ILIKE :q)'
        params["q"] = f"%{search.strip()}%"
    rows = db.execute(
        text(f"""
            SELECT TRIM("CNOCDE") AS code, COALESCE(TRIM("TNMCDE"), TRIM("CNOCDE")) AS name
            FROM iszdta."BIKCDE"
            WHERE {where}
            ORDER BY TRIM("CNOCDE") ASC
        """),
        params,
    ).mappings().fetchall()
    return [{"code": r["code"], "name": r["name"]} for r in rows]


# ─── 3. Create / Update / Cancel Helpers ────────────────────────────────────

def _validate_order_payload(req: Crm210OrderPayload) -> tuple[int, int, int, int]:
    """Validate required fields and return (year_2d, month, order_date_num, delivery_date_num)."""
    if not (req.customer_code or "").strip():
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสลูกค้า")
    if not (req.model_code or "").strip():
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสรุ่นรถยนต์")
    order_date_num = parse_date_to_yymmdd(req.order_date)
    if order_date_num <= 0:
        raise HTTPException(status_code=400, detail="กรุณาระบุวันที่เอกสารให้ถูกต้อง")
    delivery_date_num = parse_date_to_yymmdd(req.delivery_date) if req.delivery_date else 0
    year_2d, month = extract_ym_from_order_date(req.order_date)
    return year_2d, month, order_date_num, delivery_date_num


def _reserve_chassis_with_lock(
    db: Session,
    chassis_no: str,
    customer_code: str,
    current_order_key: Optional[tuple[int, str, str, int]] = None,
) -> None:
    """Lock BIKSTY row FOR UPDATE and reserve chassis; raise 400 if already reserved by another active order."""
    ser = (chassis_no or "").strip()
    if not ser:
        return
    sty = db.execute(
        text('SELECT TRIM(COALESCE("STSSTY", \'\')) AS sts, TRIM(COALESCE("CNOSTY", \'\')) AS cno FROM iszdta."BIKSTY" WHERE TRIM("SERSTY") = :ser FOR UPDATE'),
        {"ser": ser},
    ).mappings().first()
    if sty and sty["sts"] == "A":
        other_cond = ""
        params: Dict[str, Any] = {"ser": ser}
        if current_order_key:
            other_cond = 'AND NOT ("YAROT5" = :yar AND TRIM("CMPOT5") = :cmp AND TRIM("BRNOT5") = :brn AND "ORDOT5" = :ord)'
            params.update({"yar": current_order_key[0], "cmp": current_order_key[1], "brn": current_order_key[2], "ord": current_order_key[3]})
        other = db.execute(
            text(f"""
                SELECT "ORDOT5", "YAROT5" FROM iszdta."BIKOT5"
                WHERE TRIM("DCDOT5") = '102' AND "SEQOT5" = 0
                  AND TRIM("SEROT5") = :ser
                  AND COALESCE(NULLIF(TRIM("STSOT5"), ''), 'A') = 'A'
                  {other_cond}
                LIMIT 1
            """),
            params,
        ).mappings().first()
        if other:
            raise HTTPException(
                status_code=400,
                detail=f"เลขตัวถัง {ser} ถูกจองในใบขอซื้อรถยนต์เลขที่ {int(other['ORDOT5']):06d} (ปี {int(other['YAROT5'])}) แล้ว",
            )
    db.execute(
        text('UPDATE iszdta."BIKSTY" SET "STSSTY" = \'A\', "CNOSTY" = :cno WHERE TRIM("SERSTY") = :ser'),
        {"cno": customer_code, "ser": ser},
    )


def _sync_biknar_and_accessories(
    db: Session,
    req: Crm210OrderPayload,
    order_no: int,
    year_2d: int,
    order_date_num: int,
    company_code: Optional[str] = None,
    branch_code: Optional[str] = None,
    user_id: str = "WEBSYS",
) -> None:
    """Sync BIKNAR (6 narration lines) and accessory lines (SEQ > 0) in BIKOT5 & BIKOM5."""
    company = (company_code or req.company_code or "99").strip() or "99"
    branch = (branch_code or req.branch_code or "00").strip() or "00"
    usr = (user_id or "WEBSYS").strip()[:10]
    dept = req.department_code.strip() or "00"
    cno = req.customer_code.strip()
    ser = (req.chassis_no or "").strip()

    # Sync BIKNAR
    lines = [(x or "")[:75] for x in (req.narration_lines or [])]
    while len(lines) < 6:
        lines.append("")
    if not lines[0] and req.notes:
        lines[0] = req.notes[:75]

    key_params = {"yar": year_2d, "cmp": company, "brn": branch, "ord": order_no}
    db.execute(
        text("""
            DELETE FROM iszdta."BIKNAR"
            WHERE "YARNAR" = :yar AND TRIM("CMPNAR") = :cmp AND TRIM("BRNNAR") = :brn
              AND TRIM("DCDNAR") = '102' AND "ORDNAR" = :ord AND "SEQNAR" = 0
        """),
        key_params,
    )
    if any(lines):
        db.execute(
            text("""
                INSERT INTO iszdta."BIKNAR" (
                    "STSNAR", "YARNAR", "CMPNAR", "BRNNAR", "DCDNAR", "ORDNAR", "SEQNAR",
                    "NA1NAR", "NA2NAR", "NA3NAR", "NA4NAR", "NA5NAR", "NA6NAR", "NA7NAR"
                ) VALUES (
                    'A', :yar, :cmp, :brn, '102', :ord, 0,
                    :n1, :n2, :n3, :n4, :n5, :n6, ''
                )
            """),
            {
                "yar": year_2d, "cmp": company, "brn": branch, "ord": order_no,
                "n1": lines[0], "n2": lines[1], "n3": lines[2],
                "n4": lines[3], "n5": lines[4], "n6": lines[5],
            },
        )

    # Replace Accessories (SEQ > 0)
    db.execute(
        text("""
            DELETE FROM iszdta."BIKOT5"
            WHERE "YAROT5" = :yar AND TRIM("CMPOT5") = :cmp AND TRIM("BRNOT5") = :brn
              AND TRIM("DCDOT5") = '102' AND "ORDOT5" = :ord AND "SEQOT5" > 0
        """),
        key_params,
    )
    db.execute(
        text("""
            DELETE FROM iszdta."BIKOM5"
            WHERE "YAROM5" = :yar AND TRIM("CMPOM5") = :cmp AND TRIM("BRNOM5") = :brn
              AND TRIM("DCDOM5") = '102' AND "ORDOM5" = :ord AND "SEQOM5" > 0
        """),
        key_params,
    )

    for idx, acc in enumerate(req.accessories, start=1):
        is_free_val = "1" if acc.is_free else "0"
        fpd = (acc.item_code or acc.item_name or "")[:20]
        if not fpd:
            continue
        acc_sts = "I" if (acc.status or "A").strip().upper() == "I" else "A"
        db.execute(
            text("""
                INSERT INTO iszdta."BIKOT5" (
                    "STSOT5", "YAROT5", "CMPOT5", "BRNOT5", "DCDOT5", "ORDOT5", "SEQOT5",
                    "ODTOT5", "DEPOT5", "CNOOT5", "SEROT5",
                    "FPDOT5", "FCLOT5", "FSROT5", "FQ1OT5", "FQ2OT5", "FU1OT5", "FU2OT5",
                    "FDSOT5", "FPAOT5", "FGDOT5", "FWHOT5", "USROT5"
                ) VALUES (
                    :sts, :yar, :cmp, :brn, '102', :ord, :seq,
                    :odte, :dep, :cno, :ser,
                    :fpd, :fcl, :fsr, :fqty1, :fqty2, :funt1, :funt2,
                    :fdct, :fpa, :fgd, :fwh, :usr
                )
            """),
            {
                "sts": acc_sts, "yar": year_2d, "cmp": company, "brn": branch, "ord": order_no, "seq": idx,
                "odte": order_date_num, "dep": dept, "cno": cno, "ser": ser,
                "fpd": fpd, "fcl": (acc.color_code or "")[:4], "fsr": (acc.serial_no or "")[:20],
                "fqty1": acc.quantity, "fqty2": acc.quantity2,
                "funt1": acc.unit_price, "funt2": acc.unit_price2,
                "fdct": acc.discount_pct, "fpa": acc.total_amount,
                "fgd": is_free_val, "fwh": (acc.warehouse or "GD1")[:3], "usr": usr,
            },
        )
        db.execute(
            text("""
                INSERT INTO iszdta."BIKOM5" (
                    "STSOM5", "YAROM5", "CMPOM5", "BRNOM5", "DCDOM5", "ORDOM5", "SEQOM5",
                    "ODTOM5", "DEPOM5", "CNOOM5", "SEROM5",
                    "FPDOM5", "FCLOM5", "FSROM5", "FQ1OM5", "FQ2OM5", "FU1OM5", "FU2OM5",
                    "FDSOM5", "FPAOM5", "FGDOM5", "FWHOM5", "USROM5"
                ) VALUES (
                    :sts, :yar, :cmp, :brn, '102', :ord, :seq,
                    :odte, :dep, :cno, :ser,
                    :fpd, :fcl, :fsr, :fqty1, :fqty2, :funt1, :funt2,
                    :fdct, :fpa, :fgd, :fwh, :usr
                )
            """),
            {
                "sts": acc_sts, "yar": year_2d, "cmp": company, "brn": branch, "ord": order_no, "seq": idx,
                "odte": order_date_num, "dep": dept, "cno": cno, "ser": ser,
                "fpd": fpd, "fcl": (acc.color_code or "")[:4], "fsr": (acc.serial_no or "")[:20],
                "fqty1": acc.quantity, "fqty2": acc.quantity2,
                "funt1": acc.unit_price, "funt2": acc.unit_price2,
                "fdct": acc.discount_pct, "fpa": acc.total_amount,
                "fgd": is_free_val, "fwh": (acc.warehouse or "GD1")[:3], "usr": usr,
            },
        )

    # Sync Expenses (BIKEXP — SCRN06)
    db.execute(
        text("""
            DELETE FROM iszdta."BIKEXP"
            WHERE "YAREXP" = :yar AND TRIM("CMPEXP") = :cmp AND TRIM("BRNEXP") = :brn
              AND TRIM("DCDEXP") = '102' AND "ORDEXP" = :ord
        """),
        key_params,
    )
    exp_seq = 0
    for exp in (req.expenses or []):
        cdc = (exp.expense_code or "").strip()[:3]
        if not cdc:
            continue
        exp_seq += 1
        exp_sts = "I" if (exp.status or "A").strip().upper() == "I" else "A"
        tp1 = (exp.payer_type or "1").strip()[:1] or "1"
        tp2 = (exp.collector_type or "1").strip()[:1] or "1"
        db.execute(
            text("""
                INSERT INTO iszdta."BIKEXP" (
                    "STSEXP", "YAREXP", "CMPEXP", "BRNEXP", "DCDEXP", "ORDEXP", "SEQEXP",
                    "CDCEXP", "AMTEXP", "TP1EXP", "TP2EXP", "DCREXP"
                ) VALUES (
                    :sts, :yar, :cmp, :brn, '102', :ord, :seq,
                    :cdc, :amt, :tp1, :tp2, ''
                )
            """),
            {
                "sts": exp_sts, "yar": year_2d, "cmp": company, "brn": branch,
                "ord": order_no, "seq": exp_seq, "cdc": cdc,
                "amt": float(exp.amount or 0), "tp1": tp1, "tp2": tp2,
            },
        )


def create_crm210_order(
    db: Session,
    req: Crm210OrderPayload,
    user_id: str = "WEBSYS",
) -> Dict[str, Any]:
    """Create new Car Booking Order (BIKOT5, BIKOM5, BIKNAR, BIKSTY, BIKNB1)."""
    year_2d, month, order_date_num, delivery_date_num = _validate_order_payload(req)
    usr = (user_id or "WEBSYS").strip()[:10]
    company = req.company_code.strip() or "99"
    branch = req.branch_code.strip() or "00"
    dept = req.department_code.strip() or "00"
    cno = req.customer_code.strip()
    ser = (req.chassis_no or "").strip()
    eng = (req.engine_no or "").strip()
    prd = req.model_code.strip()
    col = (req.color_code or "").strip()

    order_no = allocate_next_order_no(db, company, branch, year_2d, month)

    lines = [(x or "")[:30] for x in (req.narration_lines or [])]
    while len(lines) < 6:
        lines.append("")
    if not lines[0] and req.notes:
        lines[0] = req.notes[:30]

    common_params = {
        "yar": year_2d, "cmp": company, "brn": branch, "ord": order_no,
        "odte": order_date_num, "dep": dept, "cno": cno, "ety": (cno[:1] or req.customer_type[:1] or "1"),
        "smn": req.salesman_code or 0, "brk": (req.broker_code or "")[:7],
        "ser": ser, "eng": eng, "whs": (req.warehouse or "W00")[:3], "pty": (req.product_type or "N")[:1],
        "prd": prd, "col": col, "price": req.car_price, "dpct": req.discount_pct,
        "damt": req.discount_amount, "net": req.net_price, "tax": req.tax_amount,
        "styp": (req.sale_type or "S")[:1], "fcd": (req.finance_code or "")[:7],
        "dwat": req.down_payment, "famt": req.net_price, "nle": req.terms_months,
        "rat": req.interest_rate, "pmm": req.monthly_payment,
        "cm1": req.other_expenses, "cm2": req.red_plate_deposit,
        "cm3": req.reg_fee, "cm4": req.booking_deposit, "cm5": req.insurance_fee,
        "rdte": parse_date_to_yymmdd(req.receive_doc_date),
        "epd": delivery_date_num,
        "icd": (req.compulsory_ins_code or "")[:7], "cn1": (req.compulsory_contract_no or "")[:15],
        "its": req.compulsory_premium,
        "sdt": parse_date_to_yymmdd(req.compulsory_start_date),
        "edt": parse_date_to_yymmdd(req.compulsory_end_date),
        "isd": (req.voluntary_ins_code or "")[:7],
        "ivs": req.voluntary_sum_insured, "int_p": req.voluntary_premium,
        "bdt": parse_date_to_yymmdd(req.voluntary_start_date),
        "fdt": parse_date_to_yymmdd(req.voluntary_end_date),
        "dno": (req.receive_doc_no or "")[:15], "psr": (req.receive_person or "")[:30],
        "pay": (req.payment_method or "")[:30],
        "nt1": lines[0], "nt2": lines[1], "nt3": lines[2],
        "nt4": lines[3], "nt5": lines[4], "nt6": lines[5],
        "usr": usr,
    }

    db.execute(
        text("""
            INSERT INTO iszdta."BIKOT5" (
                "STSOT5", "YAROT5", "CMPOT5", "BRNOT5", "DCDOT5", "ORDOT5", "SEQOT5",
                "ODTOT5", "DEPOT5", "CNOOT5", "ETYOT5", "SMNOT5", "BRKOT5", "GN1OT5",
                "SEROT5", "STYOT5", "EPDOT5", "CYTOT5", "CYROT5", "WHSOT5", "PRCOT5",
                "PTYOT5", "PRDOT5", "COLOT5", "QO1OT5", "BO1OT5",
                "UP1OT5", "PDCOT5", "PDAOT5", "NETOT5", "PPYOT5", "TAXOT5",
                "STPOT5", "FCDOT5", "DWTOT5", "NLEOT5", "RATOT5", "PMMOT5",
                "CM1OT5", "CM2OT5", "APPOT5", "RDTOT5",
                "ICDOT5", "CN1OT5", "ITSOT5", "SDTOT5", "EDTOT5",
                "ISDOT5", "IVSOT5", "INTOT5", "BDTOT5", "FDTOT5",
                "DNOOT5", "PSROT5", "PAYOT5",
                "NT1OT5", "NT2OT5", "NT3OT5", "NT4OT5", "NT5OT5", "NT6OT5",
                "PRTOT5", "USROT5"
            ) VALUES (
                'A', :yar, :cmp, :brn, '102', :ord, 0,
                :odte, :dep, :cno, :ety, :smn, :brk, :brk,
                :ser, :eng, :epd, 'BHT', 1, :whs, 'U',
                :pty, :prd, :col, 1, 1,
                :price, :dpct, :damt, :net, :famt, :tax,
                :styp, :fcd, :dwat, :nle, :rat, :pmm,
                :cm1, :cm2, 'N', :rdte,
                :icd, :cn1, :its, :sdt, :edt,
                :isd, :ivs, :int_p, :bdt, :fdt,
                :dno, :psr, :pay,
                :nt1, :nt2, :nt3, :nt4, :nt5, :nt6,
                'N', :usr
            )
        """),
        common_params,
    )

    db.execute(
        text("""
            INSERT INTO iszdta."BIKOM5" (
                "STSOM5", "YAROM5", "CMPOM5", "BRNOM5", "DCDOM5", "ORDOM5", "SEQOM5",
                "ODTOM5", "DEPOM5", "CNOOM5", "ETYOM5", "SMNOM5", "BRKOM5", "GN1OM5",
                "SEROM5", "STYOM5", "EPDOM5", "CYTOM5", "CYROM5", "WHSOM5", "PRCOM5",
                "PTYOM5", "PRDOM5", "COLOM5", "QO1OM5", "BO1OM5",
                "UP1OM5", "PDCOM5", "PDAOM5", "NETOM5", "PPYOM5", "TAXOM5",
                "STPOM5", "FCDOM5", "DWTOM5", "NLEOM5", "RATOM5", "PMMOM5",
                "CM1OM5", "CM2OM5", "CM3OM5", "CM4OM5", "CM5OM5",
                "APPOM5", "RDTOM5",
                "ICDOM5", "CN1OM5", "ITSOM5", "SDTOM5", "EDTOM5",
                "ISDOM5", "IVSOM5", "INTOM5", "BDTOM5", "FDTOM5",
                "DNOOM5", "PSROM5", "PAYOM5",
                "NT1OM5", "NT2OM5", "NT3OM5", "NT4OM5", "NT5OM5", "NT6OM5",
                "PRTOM5", "USROM5"
            ) VALUES (
                'A', :yar, :cmp, :brn, '102', :ord, 0,
                :odte, :dep, :cno, :ety, :smn, :brk, :brk,
                :ser, :eng, :epd, 'BHT', 1, :whs, 'U',
                :pty, :prd, :col, 1, 1,
                :price, :dpct, :damt, :net, :famt, :tax,
                :styp, :fcd, :dwat, :nle, :rat, :pmm,
                :cm1, :cm2, :cm3, :cm4, :cm5,
                'N', :rdte,
                :icd, :cn1, :its, :sdt, :edt,
                :isd, :ivs, :int_p, :bdt, :fdt,
                :dno, :psr, :pay,
                :nt1, :nt2, :nt3, :nt4, :nt5, :nt6,
                'N', :usr
            )
        """),
        common_params,
    )

    _sync_biknar_and_accessories(
        db, req, order_no, year_2d, order_date_num,
        company_code=company, branch_code=branch, user_id=usr,
    )

    if ser:
        _reserve_chassis_with_lock(db, ser, cno)

    db.commit()
    return {
        "success": True,
        "message": f"บันทึกใบขอซื้อรถยนต์เลขที่ {order_no:06d} เรียบร้อยแล้ว",
        "order_year": year_2d,
        "order_no": order_no,
        "company_code": company,
        "branch_code": branch,
        "order_date_formatted": format_yymmdd_date(order_date_num),
    }


# ─── 4. Update & Cancel Order ───────────────────────────────────────────────

def update_crm210_order(
    db: Session,
    order_no: int,
    req: Crm210OrderPayload,
    year: Optional[int] = None,
    company_code: Optional[str] = None,
    branch_code: Optional[str] = None,
    user_id: str = "WEBSYS",
) -> Dict[str, Any]:
    """Update Car Booking Order (BIKOT5, BIKOM5, BIKNAR, BIKSTY) with AS/400 lock checks."""
    usr = (user_id or "WEBSYS").strip()[:10]
    eff_yar = year if year is not None else req.order_year
    eff_cmp = (company_code or req.company_code or "").strip() or None
    eff_brn = (branch_code or req.branch_code or "").strip() or None
    key_conds = ['TRIM("DCDOT5") = \'102\'', '"ORDOT5" = :ord', '"SEQOT5" = 0']
    key_params: Dict[str, Any] = {"ord": order_no}
    if eff_yar is not None:
        key_conds.append('"YAROT5" = :yar')
        key_params["yar"] = eff_yar
    if eff_cmp:
        key_conds.append('TRIM("CMPOT5") = :cmp')
        key_params["cmp"] = eff_cmp
    if eff_brn:
        key_conds.append('TRIM("BRNOT5") = :brn')
        key_params["brn"] = eff_brn
    existing = db.execute(
        text(f"""
            SELECT "YAROT5", "STSOT5", "CMPOT5", "BRNOT5", "DEPOT5", "SEROT5", "PRDOT5", "APPOT5"
            FROM iszdta."BIKOT5"
            WHERE {" AND ".join(key_conds)}
            ORDER BY "YAROT5" DESC
            LIMIT 1
        """),
        key_params,
    ).mappings().fetchone()
    if not existing:
        raise HTTPException(status_code=404, detail=f"ไม่พบใบขอซื้อรถยนต์เลขที่ {order_no}")

    ord_yar = int(existing["YAROT5"])
    ord_cmp = (existing["CMPOT5"] or "99").strip()
    ord_brn = (existing["BRNOT5"] or "00").strip()
    st = (existing["STSOT5"] or "A").strip().upper()
    is_approved = (existing["APPOT5"] or "").strip() == "Y"
    old_ser = (existing["SEROT5"] or "").strip()

    is_editable, _, lock_reason = check_order_locks(
        db,
        order_no=order_no,
        company_code=(existing["CMPOT5"] or "99").strip(),
        branch_code=(existing["BRNOT5"] or "00").strip(),
        department_code=(existing["DEPOT5"] or "00").strip(),
        chassis_no=old_ser,
        model_code=(existing["PRDOT5"] or "").strip(),
        status=st,
        is_approved=is_approved,
    )
    if not is_editable:
        raise HTTPException(status_code=400, detail=lock_reason or "เอกสารนี้ถูกล็อก ไม่สามารถแก้ไขได้")

    year_2d, _, order_date_num, delivery_date_num = _validate_order_payload(req)
    cno = req.customer_code.strip()
    ser = (req.chassis_no or "").strip()
    eng = (req.engine_no or "").strip()
    prd = req.model_code.strip()
    col = (req.color_code or "").strip()
    dept = req.department_code.strip() or "00"

    lines = [(x or "")[:30] for x in (req.narration_lines or [])]
    while len(lines) < 6:
        lines.append("")
    if not lines[0] and req.notes:
        lines[0] = req.notes[:30]

    params = {
        "yar": ord_yar, "cmp": ord_cmp, "brn": ord_brn,
        "ord": order_no, "odte": order_date_num, "dep": dept, "cno": cno, "ety": (cno[:1] or req.customer_type[:1] or "1"),
        "smn": req.salesman_code or 0, "brk": (req.broker_code or "")[:7],
        "ser": ser, "eng": eng, "whs": (req.warehouse or "W00")[:3], "pty": (req.product_type or "N")[:1],
        "prd": prd, "col": col, "price": req.car_price, "dpct": req.discount_pct,
        "damt": req.discount_amount, "net": req.net_price, "tax": req.tax_amount,
        "styp": (req.sale_type or "S")[:1], "fcd": (req.finance_code or "")[:7],
        "dwat": req.down_payment, "famt": req.net_price, "nle": req.terms_months,
        "rat": req.interest_rate, "pmm": req.monthly_payment,
        "cm1": req.other_expenses, "cm2": req.red_plate_deposit,
        "cm3": req.reg_fee, "cm4": req.booking_deposit, "cm5": req.insurance_fee,
        "rdte": parse_date_to_yymmdd(req.receive_doc_date),
        "epd": delivery_date_num,
        "icd": (req.compulsory_ins_code or "")[:7], "cn1": (req.compulsory_contract_no or "")[:15],
        "its": req.compulsory_premium,
        "sdt": parse_date_to_yymmdd(req.compulsory_start_date),
        "edt": parse_date_to_yymmdd(req.compulsory_end_date),
        "isd": (req.voluntary_ins_code or "")[:7],
        "ivs": req.voluntary_sum_insured, "int_p": req.voluntary_premium,
        "bdt": parse_date_to_yymmdd(req.voluntary_start_date),
        "fdt": parse_date_to_yymmdd(req.voluntary_end_date),
        "dno": (req.receive_doc_no or "")[:15], "psr": (req.receive_person or "")[:30],
        "pay": (req.payment_method or "")[:30],
        "nt1": lines[0], "nt2": lines[1], "nt3": lines[2],
        "nt4": lines[3], "nt5": lines[4], "nt6": lines[5],
        "usr": usr,
    }

    db.execute(
        text("""
            UPDATE iszdta."BIKOT5"
            SET "ODTOT5" = :odte, "DEPOT5" = :dep, "CNOOT5" = :cno, "ETYOT5" = :ety,
                "SMNOT5" = :smn, "BRKOT5" = :brk, "GN1OT5" = :brk,
                "SEROT5" = :ser, "STYOT5" = :eng, "EPDOT5" = :epd, "WHSOT5" = :whs,
                "PTYOT5" = :pty, "PRDOT5" = :prd, "COLOT5" = :col,
                "UP1OT5" = :price, "PDCOT5" = :dpct, "PDAOT5" = :damt,
                "NETOT5" = :net, "PPYOT5" = :famt, "TAXOT5" = :tax,
                "STPOT5" = :styp, "FCDOT5" = :fcd, "DWTOT5" = :dwat,
                "NLEOT5" = :nle, "RATOT5" = :rat, "PMMOT5" = :pmm,
                "CM1OT5" = :cm1, "CM2OT5" = :cm2, "RDTOT5" = :rdte,
                "ICDOT5" = :icd, "CN1OT5" = :cn1, "ITSOT5" = :its, "SDTOT5" = :sdt, "EDTOT5" = :edt,
                "ISDOT5" = :isd, "IVSOT5" = :ivs, "INTOT5" = :int_p, "BDTOT5" = :bdt, "FDTOT5" = :fdt,
                "DNOOT5" = :dno, "PSROT5" = :psr, "PAYOT5" = :pay,
                "NT1OT5" = :nt1, "NT2OT5" = :nt2, "NT3OT5" = :nt3,
                "NT4OT5" = :nt4, "NT5OT5" = :nt5, "NT6OT5" = :nt6,
                "USROT5" = :usr
            WHERE "YAROT5" = :yar AND TRIM("CMPOT5") = :cmp AND TRIM("BRNOT5") = :brn
              AND TRIM("DCDOT5") = '102' AND "ORDOT5" = :ord AND "SEQOT5" = 0
        """),
        params,
    )

    db.execute(
        text("""
            UPDATE iszdta."BIKOM5"
            SET "ODTOM5" = :odte, "DEPOM5" = :dep, "CNOOM5" = :cno, "ETYOM5" = :ety,
                "SMNOM5" = :smn, "BRKOM5" = :brk, "GN1OM5" = :brk,
                "SEROM5" = :ser, "STYOM5" = :eng, "EPDOM5" = :epd, "WHSOM5" = :whs,
                "PTYOM5" = :pty, "PRDOM5" = :prd, "COLOM5" = :col,
                "UP1OM5" = :price, "PDCOM5" = :dpct, "PDAOM5" = :damt,
                "NETOM5" = :net, "PPYOM5" = :famt, "TAXOM5" = :tax,
                "STPOM5" = :styp, "FCDOM5" = :fcd, "DWTOM5" = :dwat,
                "NLEOM5" = :nle, "RATOM5" = :rat, "PMMOM5" = :pmm,
                "CM1OM5" = :cm1, "CM2OM5" = :cm2, "CM3OM5" = :cm3, "CM4OM5" = :cm4, "CM5OM5" = :cm5,
                "RDTOM5" = :rdte,
                "ICDOM5" = :icd, "CN1OM5" = :cn1, "ITSOM5" = :its, "SDTOM5" = :sdt, "EDTOM5" = :edt,
                "ISDOM5" = :isd, "IVSOM5" = :ivs, "INTOM5" = :int_p, "BDTOM5" = :bdt, "FDTOM5" = :fdt,
                "DNOOM5" = :dno, "PSROM5" = :psr, "PAYOM5" = :pay,
                "NT1OM5" = :nt1, "NT2OM5" = :nt2, "NT3OM5" = :nt3,
                "NT4OM5" = :nt4, "NT5OM5" = :nt5, "NT6OM5" = :nt6,
                "USROM5" = :usr
            WHERE "YAROM5" = :yar AND TRIM("CMPOM5") = :cmp AND TRIM("BRNOM5") = :brn
              AND TRIM("DCDOM5") = '102' AND "ORDOM5" = :ord AND "SEQOM5" = 0
        """),
        params,
    )

    _sync_biknar_and_accessories(
        db, req, order_no, ord_yar, order_date_num,
        company_code=ord_cmp, branch_code=ord_brn, user_id=usr,
    )

    if old_ser and old_ser != ser:
        db.execute(
            text('UPDATE iszdta."BIKSTY" SET "STSSTY" = \' \', "CNOSTY" = \'\' WHERE TRIM("SERSTY") = :ser'),
            {"ser": old_ser},
        )
    if ser:
        _reserve_chassis_with_lock(db, ser, cno, current_order_key=(ord_yar, ord_cmp, ord_brn, order_no))

    db.commit()
    return {
        "success": True,
        "message": f"แก้ไขใบขอซื้อรถยนต์เลขที่ {order_no:06d} เรียบร้อยแล้ว",
        "order_year": ord_yar,
        "order_no": order_no,
        "company_code": ord_cmp,
        "branch_code": ord_brn,
    }


def cancel_crm210_order(
    db: Session,
    order_no: int,
    year: Optional[int] = None,
    company_code: Optional[str] = None,
    branch_code: Optional[str] = None,
    user_id: str = "WEBSYS",
) -> Dict[str, Any]:
    """Cancel Car Booking Order (AS/400 CANCEL SR: STS='I', release BIKSTY)."""
    usr = (user_id or "WEBSYS").strip()[:10]
    key_conds = ['TRIM("DCDOT5") = \'102\'', '"ORDOT5" = :ord', '"SEQOT5" = 0']
    key_params: Dict[str, Any] = {"ord": order_no}
    if year is not None:
        key_conds.append('"YAROT5" = :yar')
        key_params["yar"] = year
    if company_code:
        key_conds.append('TRIM("CMPOT5") = :cmp')
        key_params["cmp"] = company_code.strip()
    if branch_code:
        key_conds.append('TRIM("BRNOT5") = :brn')
        key_params["brn"] = branch_code.strip()
    existing = db.execute(
        text(f"""
            SELECT "YAROT5", "STSOT5", "CMPOT5", "BRNOT5", "DEPOT5", "SEROT5", "PRDOT5", "APPOT5"
            FROM iszdta."BIKOT5"
            WHERE {" AND ".join(key_conds)}
            ORDER BY "YAROT5" DESC
            LIMIT 1
        """),
        key_params,
    ).mappings().fetchone()
    if not existing:
        raise HTTPException(status_code=404, detail=f"ไม่พบใบขอซื้อรถยนต์เลขที่ {order_no}")

    ord_yar = int(existing["YAROT5"])
    ord_cmp = (existing["CMPOT5"] or "99").strip()
    ord_brn = (existing["BRNOT5"] or "00").strip()
    st = (existing["STSOT5"] or "A").strip().upper()
    is_approved = (existing["APPOT5"] or "").strip() == "Y"
    chassis_no = (existing["SEROT5"] or "").strip()

    _, is_cancellable, lock_reason = check_order_locks(
        db,
        order_no=order_no,
        company_code=(existing["CMPOT5"] or "99").strip(),
        branch_code=(existing["BRNOT5"] or "00").strip(),
        department_code=(existing["DEPOT5"] or "00").strip(),
        chassis_no=chassis_no,
        model_code=(existing["PRDOT5"] or "").strip(),
        status=st,
        is_approved=is_approved,
    )
    if not is_cancellable:
        raise HTTPException(status_code=400, detail=lock_reason or "เอกสารนี้ไม่สามารถยกเลิกได้")

    ck = {"yar": ord_yar, "cmp": ord_cmp, "brn": ord_brn, "ord": order_no, "usr": usr}
    db.execute(
        text('UPDATE iszdta."BIKOT5" SET "STSOT5" = \'I\', "USROT5" = :usr WHERE "YAROT5" = :yar AND TRIM("CMPOT5") = :cmp AND TRIM("BRNOT5") = :brn AND TRIM("DCDOT5") = \'102\' AND "ORDOT5" = :ord'),
        ck,
    )
    db.execute(
        text('UPDATE iszdta."BIKOM5" SET "STSOM5" = \'I\', "USROM5" = :usr WHERE "YAROM5" = :yar AND TRIM("CMPOM5") = :cmp AND TRIM("BRNOM5") = :brn AND TRIM("DCDOM5") = \'102\' AND "ORDOM5" = :ord'),
        ck,
    )
    db.execute(
        text('UPDATE iszdta."BIKEXP" SET "STSEXP" = \'I\' WHERE "YAREXP" = :yar AND TRIM("CMPEXP") = :cmp AND TRIM("BRNEXP") = :brn AND TRIM("DCDEXP") = \'102\' AND "ORDEXP" = :ord'),
        ck,
    )
    db.execute(
        text('UPDATE iszdta."BIKNAR" SET "STSNAR" = \'I\' WHERE "YARNAR" = :yar AND TRIM("CMPNAR") = :cmp AND TRIM("BRNNAR") = :brn AND TRIM("DCDNAR") = \'102\' AND "ORDNAR" = :ord'),
        ck,
    )

    if chassis_no:
        db.execute(
            text('UPDATE iszdta."BIKSTY" SET "STSSTY" = \' \', "CNOSTY" = \'\' WHERE TRIM("SERSTY") = :ser'),
            {"ser": chassis_no},
        )

    db.commit()
    return {
        "success": True,
        "message": f"ยกเลิกใบขอซื้อรถยนต์เลขที่ {order_no:06d} เรียบร้อยแล้ว",
        "order_year": ord_yar,
        "order_no": order_no,
        "company_code": ord_cmp,
        "branch_code": ord_brn,
    }


def list_crm210_warehouses(db: Session, search: Optional[str] = None) -> List[Dict[str, str]]:
    """Lookup warehouses from iszdta.BIKCDE (CIDCDE = 'WH')."""
    params: Dict[str, Any] = {}
    search_sql = ""
    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        search_sql = 'AND ("CNOCDE" ILIKE :s OR "TNMCDE" ILIKE :s)'

    rows = db.execute(
        text(f"""
            SELECT TRIM("CNOCDE") AS code, TRIM(COALESCE("TNMCDE", '')) AS name
            FROM iszdta."BIKCDE"
            WHERE "CIDCDE" = 'WH'
              AND TRIM(COALESCE("CNOCDE", '')) != ''
              AND COALESCE(TRIM("STSCDE"), 'A') != 'I'
              {search_sql}
            ORDER BY TRIM("CNOCDE") ASC
            LIMIT 100
        """),
        params,
    ).mappings().fetchall()
    return [{"code": r["code"], "name": r["name"]} for r in rows]
