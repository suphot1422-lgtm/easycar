"""
Accounts Receivable (AR) API Router
Blueprint: AS/400 Library ISZLIB/ARSRC (ARQ110 Inquiry A/R Information By Customer)
Database: PostgreSQL schema iszdta (BIKCM1, BIKAM1, BIKAM3, BIKOM1, BIKPM1, BIKCDE, BIKSTY)
"""
from datetime import datetime
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.database import get_db
from app.api.arq110_service import (
    get_arq110_metadata,
    query_arq110_customers,
    query_arq110_co_outstanding,
    query_arq110_co_statement,
    query_arq110_fix_info,
    query_arq110_outstanding,
    query_arq110_statement,
    query_arq110_summary,
    query_arq110_aging,
    query_arq110_cheques,
    query_arq110_styles,
    query_arq110_documents,
)

router = APIRouter()


def format_as400_date(num_date: Optional[Any]) -> str:
    """Format YYMMDD or YYYYMMDD to DD/MM/YY AS/400 2-digit year standard"""
    if num_date is None or num_date == "" or num_date == 0:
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
            return f"{dd}/{mm}/{yyyy[-2:]}"
        return str(val)
    except Exception:
        return str(num_date)


def parse_date_to_as400(date_str: Optional[str]) -> Optional[int]:
    """Parse DD/MM/YY, DD/MM/YYYY, or YYMMDD into integer YYMMDD"""
    if not date_str:
        return None
    s = date_str.strip()
    if "/" in s:
        parts = s.split("/")
        if len(parts) == 3:
            dd = parts[0].zfill(2)
            mm = parts[1].zfill(2)
            yy = parts[2][-2:].zfill(2)
            return int(f"{yy}{mm}{dd}")
    elif len(s) == 6 and s.isdigit():
        return int(s)
    elif len(s) == 8 and s.isdigit():
        return int(s[2:])
    return None


# ─── 1. F1: Search Customers / List Customers (BIKCM1 / BIKAM1) ───────────────────
@router.get("/customers")
def list_customers(
    search: Optional[str] = Query(None, description="Search by code, Thai name, English name"),
    customer_type: Optional[str] = Query(None, description="Filter by Customer Type"),
    limit: int = Query(200, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    Inquiry Customer List (F1 - Search Name / SCRDA01)
    Supports both BIKCM1 masters and all active customers in BIKAM1 ledger.
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if search:
        s = f"%{search.strip()}%"
        conditions.append(
            '(TRIM(cust_codes.code) ILIKE :s OR c."TNMCM1" ILIKE :s OR c."ENMCM1" ILIKE :s OR c."TA1CM1" ILIKE :s)'
        )
        params["s"] = s

    if customer_type:
        conditions.append('COALESCE(c."CTPCM1", \'01\') = :ctp')
        params["ctp"] = customer_type.strip()

    where_clause = " AND ".join(conditions)

    sql_count = text(f"""
        SELECT COUNT(*) FROM (
            SELECT "CNOCM1" AS code FROM iszdta."BIKCM1"
            UNION
            SELECT "CNOAM1" AS code FROM iszdta."BIKAM1" WHERE "CNOAM1" IS NOT NULL AND TRIM("CNOAM1") != ''
        ) cust_codes
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(cust_codes.code) = TRIM(c."CNOCM1")
        WHERE {where_clause}
    """)
    total = db.execute(sql_count, params).scalar() or 0

    sql = text(f"""
        SELECT 
            COALESCE(c."STSCM1", 'A') AS status,
            TRIM(cust_codes.code) AS customer_code,
            COALESCE(TRIM(c."ENMCM1"), '') AS eng_name,
            COALESCE(TRIM(c."TNMCM1"), 'ลูกค้าทั่วไป (' || TRIM(cust_codes.code) || ')') AS thai_name,
            COALESCE(TRIM(c."TA1CM1"), '') AS address1,
            COALESCE(TRIM(c."TA2CM1"), '') AS address2,
            COALESCE(TRIM(c."REGCM1"), '') AS region_code,
            COALESCE(TRIM(c."ARECM1"), '') AS area_code,
            COALESCE(TRIM(c."SUBCM1"), '') AS sub_area_code,
            COALESCE(TRIM(c."AMPCM1"), '') AS amphur_code,
            COALESCE(TRIM(c."CTPCM1"), '01') AS customer_type,
            COALESCE(TRIM(c."DTLCM1"), '') AS detailer_code,
            COALESCE(TRIM(c."CPSCM1"), '') AS contact_person,
            COALESCE(TRIM(c."CURCM1"), 'THB') AS currency_code,
            COALESCE(TRIM(c."SHPCM1"), 'S') AS order_type,
            COALESCE(c."SDTCM1", 0) AS start_date
        FROM (
            SELECT "CNOCM1" AS code FROM iszdta."BIKCM1"
            UNION
            SELECT "CNOAM1" AS code FROM iszdta."BIKAM1" WHERE "CNOAM1" IS NOT NULL AND TRIM("CNOAM1") != ''
        ) cust_codes
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(cust_codes.code) = TRIM(c."CNOCM1")
        WHERE {where_clause}
        ORDER BY 
            (CASE WHEN TRIM(cust_codes.code) ~ '^[0-9]' THEN 2 ELSE 1 END),
            TRIM(cust_codes.code) ASC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    for r in rows:
        item = dict(r)
        item["start_date_formatted"] = format_as400_date(item["start_date"])
        addr_parts = [item["address1"], item["address2"]]
        item["full_address"] = " ".join([p for p in addr_parts if p]) or "-"
        items.append(item)

    return {
        "total": total,
        "items": items,
        "limit": limit,
        "offset": offset,
    }


# ─── 2. F5: Customer Fix Information Details (SCRN02) ──────────────────────────
@router.get("/customers/{cno}/fix-info")
def get_customer_fix_info(cno: str, db: Session = Depends(get_db)):
    """
    A/R Fix Information (F5 - SCRN02)
    """
    code = cno.strip().upper()
    sql = text("""
        SELECT 
            "STSCM1" AS status,
            TRIM("CNOCM1") AS customer_code,
            TRIM("ENMCM1") AS eng_name,
            TRIM("TNMCM1") AS thai_name,
            TRIM("TA1CM1") AS address1,
            TRIM("TA2CM1") AS address2,
            TRIM("REGCM1") AS region_code,
            TRIM("ARECM1") AS area_code,
            TRIM("SUBCM1") AS sub_area_code,
            TRIM("AMPCM1") AS amphur_code,
            TRIM("CTPCM1") AS customer_type,
            TRIM("DTLCM1") AS detailer_code,
            TRIM("CPSCM1") AS contact_person,
            TRIM("CURCM1") AS currency_code,
            TRIM("SHPCM1") AS order_type,
            "SDTCM1" AS start_date
        FROM iszdta."BIKCM1"
        WHERE TRIM("CNOCM1") = :code
        LIMIT 1
    """)
    row = db.execute(sql, {"code": code}).mappings().fetchone()
    if not row:
        # Fallback for customers with transactions in BIKAM1 but not in BIKCM1 master
        return {
            "status": "A",
            "customer_code": code,
            "eng_name": "",
            "thai_name": f"ลูกค้าทั่วไป ({code})",
            "address1": "-",
            "address2": "",
            "full_address": "-",
            "region_code": "",
            "area_code": "",
            "sub_area_code": "",
            "amphur_code": "",
            "customer_type": "01",
            "detailer_code": "",
            "contact_person": "-",
            "currency_code": "THB",
            "order_type": "S",
            "start_date": 0,
            "start_date_formatted": "-",
            "region_name": "",
            "area_name": "",
            "customer_type_name": "ลูกค้าทั่วไป",
            "order_type_desc": "Salesman",
        }

    data = dict(row)
    data["start_date_formatted"] = format_as400_date(data["start_date"])
    data["full_address"] = " ".join([p for p in [data.get("address1"), data.get("address2")] if p]) or "-"

    # Lookup Region Name from BIKCDE
    if data["region_code"]:
        r_sql = text('SELECT TRIM("TNMCDE") FROM iszdta."BIKCDE" WHERE "CIDCDE" = \'RG\' AND TRIM("CNOCDE") = :c')
        r_name = db.execute(r_sql, {"c": data["region_code"]}).scalar()
        data["region_name"] = r_name or ""
    else:
        data["region_name"] = ""

    # Lookup Area Name
    if data["area_code"]:
        a_sql = text('SELECT TRIM("TNMCDE") FROM iszdta."BIKCDE" WHERE "CIDCDE" = \'AR\' AND TRIM("CNOCDE") = :c')
        a_name = db.execute(a_sql, {"c": data["area_code"]}).scalar()
        data["area_name"] = a_name or ""
    else:
        data["area_name"] = ""

    # Lookup Customer Type Name
    if data["customer_type"]:
        c_sql = text('SELECT TRIM("TNMCDE") FROM iszdta."BIKCDE" WHERE "CIDCDE" = \'CT\' AND TRIM("CNOCDE") = :c')
        c_name = db.execute(c_sql, {"c": data["customer_type"]}).scalar()
        data["customer_type_name"] = c_name or ""
    else:
        data["customer_type_name"] = ""

    order_type_map = {
        "P": "Phone",
        "T": "Telex",
        "S": "Salesman",
        "L": "Letter",
    }
    data["order_type_desc"] = order_type_map.get(data["order_type"], data["order_type"])

    return data


# ─── 3. F6: A/R Outstanding (SCRDA04) ──────────────────────────────────────────
@router.get("/customers/{cno}/outstanding")
def get_ar_outstanding(
    cno: str,
    account_type: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """
    A/R Outstanding List (F6 - SCRDA04)
    """
    code = cno.strip().upper()
    conditions = ['TRIM("CNOAM1") = :code', '"BALAM1" != 0']
    params: Dict[str, Any] = {"code": code}

    if account_type:
        conditions.append('TRIM("ABBAM1") = :acct')
        params["acct"] = account_type.strip()

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            "STSAM1" AS status,
            TRIM("CNOAM1") AS customer_code,
            TRIM("ABBAM1") AS account_type,
            TRIM("DCDAM1") AS doc_code,
            TRIM("DNOAM1") AS doc_no,
            "IDTAM1" AS doc_date,
            "ORDAM1" AS order_no,
            TRIM("CQPAM1") AS payment_type,
            TRIM("BNKAM1") AS bank_code,
            TRIM("NTEAM1") AS cheque_no,
            "CPDAM1" AS cheque_due_date,
            "DDTAM1" AS doc_due_date,
            COALESCE("AMTAM1", 0) AS doc_amount,
            COALESCE("BALAM1", 0) AS balance_amount
        FROM iszdta."BIKAM1"
        WHERE {where_clause}
        ORDER BY "IDTAM1" ASC, "DNOAM1" ASC
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    total_doc_amount = 0.0
    total_balance_amount = 0.0

    for r in rows:
        item = dict(r)
        item["doc_date_formatted"] = format_as400_date(item["doc_date"])
        item["cheque_due_date_formatted"] = format_as400_date(item["cheque_due_date"])
        item["doc_due_date_formatted"] = format_as400_date(item["doc_due_date"])
        item["doc_amount"] = float(item["doc_amount"])
        item["balance_amount"] = float(item["balance_amount"])
        total_doc_amount += item["doc_amount"]
        total_balance_amount += item["balance_amount"]
        items.append(item)

    return {
        "customer_code": code,
        "count": len(items),
        "total_doc_amount": round(total_doc_amount, 2),
        "total_balance_amount": round(total_balance_amount, 2),
        "items": items,
    }


# ─── 4. F7: A/R Statement (SCRDA05) ────────────────────────────────────────────
@router.get("/customers/{cno}/statement")
def get_ar_statement(
    cno: str,
    from_date: Optional[int] = Query(None, description="From YYMMDD"),
    to_date: Optional[int] = Query(None, description="To YYMMDD"),
    db: Session = Depends(get_db),
):
    """
    A/R Statement (F7 - SCRDA05)
    """
    code = cno.strip().upper()
    conditions = ['TRIM("CNOAM1") = :code']
    params: Dict[str, Any] = {"code": code}

    if from_date:
        conditions.append('"IDTAM1" >= :from_date')
        params["from_date"] = from_date
    if to_date:
        conditions.append('"IDTAM1" <= :to_date')
        params["to_date"] = to_date

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            "STSAM1" AS status,
            TRIM("CNOAM1") AS customer_code,
            TRIM("ABBAM1") AS account_type,
            TRIM("DCDAM1") AS doc_code,
            TRIM("DNOAM1") AS doc_no,
            "IDTAM1" AS doc_date,
            "ORDAM1" AS order_no,
            TRIM("CQPAM1") AS payment_type,
            TRIM("BNKAM1") AS bank_code,
            TRIM("NTEAM1") AS cheque_no,
            "CPDAM1" AS cheque_due_date,
            "DDTAM1" AS doc_due_date,
            COALESCE("AMTAM1", 0) AS dr_cr_amount,
            COALESCE("BALAM1", 0) AS balance_amount
        FROM iszdta."BIKAM1"
        WHERE {where_clause}
        ORDER BY "IDTAM1" ASC, "DNOAM1" ASC
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    running_balance = 0.0

    for r in rows:
        item = dict(r)
        item["doc_date_formatted"] = format_as400_date(item["doc_date"])
        item["cheque_due_date_formatted"] = format_as400_date(item["cheque_due_date"])
        item["doc_due_date_formatted"] = format_as400_date(item["doc_due_date"])
        item["dr_cr_amount"] = float(item["dr_cr_amount"])
        item["balance_amount"] = float(item["balance_amount"])
        running_balance += item["dr_cr_amount"]
        item["running_balance"] = round(running_balance, 2)
        items.append(item)

    return {
        "customer_code": code,
        "count": len(items),
        "total_dr_cr": round(sum(i["dr_cr_amount"] for i in items), 2),
        "ending_balance": round(items[-1]["balance_amount"] if items else 0.0, 2),
        "items": items,
    }


# ─── 5. F2: C.O. Outstanding (SCRDA02) ─────────────────────────────────────────
@router.get("/customers/{cno}/co-outstanding")
def get_co_outstanding(cno: str, db: Session = Depends(get_db)):
    """
    C.O. Outstanding List (F2 - SCRDA02)
    """
    code = cno.strip().upper()
    sql = text("""
        SELECT 
            TRIM("DEPOM1") AS account_type,
            "ORDOM1" AS order_no,
            "ODTOM1" AS order_date,
            TRIM("CNOOM1") AS customer_code,
            TRIM("SEROM1") AS serial_no,
            TRIM("PRDOM1") AS product_code,
            COALESCE("QO1OM1", 0) AS order_qty1,
            COALESCE("QO2OM1", 0) AS order_qty2,
            COALESCE("BO1OM1", 0) AS balance_qty1,
            COALESCE("BO2OM1", 0) AS balance_qty2,
            COALESCE("UP1OM1", 0) AS unit_price1
        FROM iszdta."BIKOM1"
        WHERE TRIM("CNOOM1") = :code
        ORDER BY "ODTOM1" DESC, "ORDOM1" DESC
    """)

    rows = db.execute(sql, {"code": code}).mappings().fetchall()
    items = []
    for r in rows:
        item = dict(r)
        item["order_date_formatted"] = format_as400_date(item["order_date"])
        item["unit_price1"] = float(item["unit_price1"])
        items.append(item)

    return {
        "customer_code": code,
        "count": len(items),
        "items": items,
    }


# ─── 6. F3: C.O. Statement (SCRDA03) ───────────────────────────────────────────
@router.get("/customers/{cno}/co-statement")
def get_co_statement(cno: str, db: Session = Depends(get_db)):
    """
    C.O. Statement History (F3 - SCRDA03)
    """
    code = cno.strip().upper()
    sql = text("""
        SELECT 
            TRIM("DEPOM1") AS account_type,
            TRIM("DCDOM1") AS doc_code,
            "ORDOM1" AS doc_order_no,
            "ODTOM1" AS doc_date,
            TRIM("SEROM1") AS serial_no,
            TRIM("PRDOM1") AS product_code,
            COALESCE("QO1OM1", 0) AS qty1,
            COALESCE("QO2OM1", 0) AS qty2,
            COALESCE("QR1OM1", 0) AS shipped_qty1,
            COALESCE("QR2OM1", 0) AS shipped_qty2,
            (COALESCE("QO1OM1", 0) - COALESCE("QR1OM1", 0)) AS balance_qty1,
            (COALESCE("QO2OM1", 0) - COALESCE("QR2OM1", 0)) AS balance_qty2
        FROM iszdta."BIKOM1"
        WHERE TRIM("CNOOM1") = :code
        ORDER BY "ODTOM1" DESC, "ORDOM1" DESC
    """)

    rows = db.execute(sql, {"code": code}).mappings().fetchall()
    items = []
    for r in rows:
        item = dict(r)
        item["doc_date_formatted"] = format_as400_date(item["doc_date"])
        items.append(item)

    return {
        "customer_code": code,
        "count": len(items),
        "items": items,
    }


# ─── 7. F8: A/R Summary (SCRN03) ───────────────────────────────────────────────
@router.get("/customers/{cno}/summary")
def get_ar_summary(cno: str, db: Session = Depends(get_db)):
    """
    A/R Summary by Customer (F8 - SCRN03)
    """
    code = cno.strip().upper()

    c_sql = text('SELECT TRIM("TNMCM1") AS name FROM iszdta."BIKCM1" WHERE TRIM("CNOCM1") = :code')
    c_name = db.execute(c_sql, {"code": code}).scalar() or ""

    sql = text("""
        SELECT 
            COALESCE(SUM(CASE WHEN "DCDAM1" = 'INV' OR "DCDAM1" = '125' THEN "AMTAM1" ELSE 0 END), 0) AS mtd_sales_invoice,
            COALESCE(SUM(CASE WHEN "DCDAM1" = 'REC' OR "DCDAM1" = 'PAY' THEN "AMTAM1" ELSE 0 END), 0) AS mtd_receipt,
            COALESCE(SUM(CASE WHEN "DCDAM1" = 'DRN' THEN "AMTAM1" ELSE 0 END), 0) AS mtd_debit_note,
            COALESCE(SUM(CASE WHEN "DCDAM1" = 'CRN' THEN "AMTAM1" ELSE 0 END), 0) AS mtd_credit_note,
            COALESCE(SUM(CASE WHEN "DCDAM1" = 'ADJ' THEN "AMTAM1" ELSE 0 END), 0) AS mtd_adjustment,
            COALESCE(SUM(CASE WHEN "CQSAM1" = 'P' THEN "BALAM1" ELSE 0 END), 0) AS post_date_cheque_bal,
            COALESCE(SUM(CASE WHEN "CQSAM1" = 'U' THEN "BALAM1" ELSE 0 END), 0) AS unclear_cheque_bal,
            COALESCE(SUM(CASE WHEN "CQSAM1" = 'R' THEN "BALAM1" ELSE 0 END), 0) AS cheque_return_bal,
            COALESCE(SUM("BALAM1"), 0) AS total_balance
        FROM iszdta."BIKAM1"
        WHERE TRIM("CNOAM1") = :code
    """)

    row = db.execute(sql, {"code": code}).mappings().fetchone()
    res = dict(row) if row else {}

    for k, v in res.items():
        res[k] = float(v)

    res["customer_code"] = code
    res["customer_name"] = c_name
    res["balance_forward"] = 0.0
    res["advance_debit_note"] = 0.0
    res["advance_credit_note"] = 0.0
    res["advance_payment_bal"] = 0.0
    res["ytd_sales_order"] = 0.0
    res["ytd_receipt"] = res.get("mtd_receipt", 0.0)

    return res


# ─── 8. F9: Age By Customer (SCRN04) ───────────────────────────────────────────
@router.get("/customers/{cno}/aging")
def get_ar_aging(cno: str, db: Session = Depends(get_db)):
    """
    A/R Aging Buckets (F9 - SCRN04)
    Buckets: 1-30, 31-60, 61-90, Over 90 (Not Yet Due vs Over Due)
    """
    code = cno.strip().upper()

    c_sql = text('SELECT TRIM("TNMCM1") AS name FROM iszdta."BIKCM1" WHERE TRIM("CNOCM1") = :code')
    c_name = db.execute(c_sql, {"code": code}).scalar() or ""

    sql = text("""
        SELECT 
            "DCDAM1" AS doc_code,
            "DDTAM1" AS due_date,
            "IDTAM1" AS doc_date,
            COALESCE("BALAM1", 0) AS balance_amount,
            "CQSAM1" AS cheque_status
        FROM iszdta."BIKAM1"
        WHERE TRIM("CNOAM1") = :code AND "BALAM1" != 0
    """)

    rows = db.execute(sql, {"code": code}).mappings().fetchall()

    today_int = int(datetime.now().strftime("%y%m%d"))

    inv_nyd = [0.0, 0.0, 0.0, 0.0]
    inv_ovd = [0.0, 0.0, 0.0, 0.0]

    chq_nyd = [0.0, 0.0, 0.0, 0.0]
    chq_ovd = [0.0, 0.0, 0.0, 0.0]

    for r in rows:
        amt = float(r["balance_amount"])
        dd = r["due_date"] or r["doc_date"] or today_int
        diff_days = abs(today_int - dd)

        bucket_idx = 0
        if diff_days <= 30:
            bucket_idx = 0
        elif diff_days <= 60:
            bucket_idx = 1
        elif diff_days <= 90:
            bucket_idx = 2
        else:
            bucket_idx = 3

        is_overdue = dd < today_int

        if r["cheque_status"]:
            if is_overdue:
                chq_ovd[bucket_idx] += amt
            else:
                chq_nyd[bucket_idx] += amt
        else:
            if is_overdue:
                inv_ovd[bucket_idx] += amt
            else:
                inv_nyd[bucket_idx] += amt

    return {
        "customer_code": code,
        "customer_name": c_name,
        "sales_invoice": {
            "not_yet_due": [round(x, 2) for x in inv_nyd],
            "over_due": [round(x, 2) for x in inv_ovd],
            "total_not_yet_due": round(sum(inv_nyd), 2),
            "total_over_due": round(sum(inv_ovd), 2),
        },
        "cheque": {
            "not_yet_due": [round(x, 2) for x in chq_nyd],
            "over_due": [round(x, 2) for x in chq_ovd],
            "total_not_yet_due": round(sum(chq_nyd), 2),
            "total_over_due": round(sum(chq_ovd), 2),
        },
        "grand_total": round(sum(inv_nyd) + sum(inv_ovd) + sum(chq_nyd) + sum(chq_ovd), 2),
    }


# ─── 9. F11: Cheque By Due Date (SCRDA06) ─────────────────────────────────────
@router.get("/cheques-by-due")
def get_ar_cheques_by_due_date(
    from_date: Optional[int] = Query(None, description="Due date from YYMMDD"),
    to_date: Optional[int] = Query(None, description="Due date to YYMMDD"),
    bank_code: Optional[str] = Query(None),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    A/R Cheques by Due Date (F11 - SCRDA06)
    """
    conditions = ['"NTEAM1" IS NOT NULL AND TRIM("NTEAM1") != \'\'']
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if from_date:
        conditions.append('"CPDAM1" >= :from_date')
        params["from_date"] = from_date
    if to_date:
        conditions.append('"CPDAM1" <= :to_date')
        params["to_date"] = to_date
    if bank_code:
        conditions.append('TRIM("BNKAM1") = :bank')
        params["bank"] = bank_code.strip()

    where_clause = " AND ".join(conditions)

    sql_count = text(f'SELECT COUNT(*) FROM iszdta."BIKAM1" WHERE {where_clause}')
    total = db.execute(sql_count, params).scalar() or 0

    sql = text(f"""
        SELECT 
            "CPDAM1" AS due_date,
            TRIM("PRCAM1") AS process_code,
            TRIM("CQSAM1") AS status_code,
            TRIM("CQPAM1") AS payment_type,
            TRIM("BNKAM1") AS bank_code,
            TRIM("NTEAM1") AS cheque_no,
            TRIM("DCDAM1") AS doc_code,
            TRIM("DNOAM1") AS doc_no,
            "IDTAM1" AS doc_date,
            TRIM("ABBAM1") AS account_type,
            TRIM("CNOAM1") AS customer_code,
            COALESCE("AMTAM1", 0) AS cheque_amount
        FROM iszdta."BIKAM1"
        WHERE {where_clause}
        ORDER BY "CPDAM1" ASC, "NTEAM1" ASC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    total_amount = 0.0

    for r in rows:
        item = dict(r)
        item["due_date_formatted"] = format_as400_date(item["due_date"])
        item["doc_date_formatted"] = format_as400_date(item["doc_date"])
        item["cheque_amount"] = float(item["cheque_amount"])
        total_amount += item["cheque_amount"]
        items.append(item)

    return {
        "total": total,
        "total_amount": round(total_amount, 2),
        "items": items,
        "limit": limit,
        "offset": offset,
    }


# ─── 10. System 12 Summary KPIs ──────────────────────────────────────────────
@router.get("/kpis")
@router.get("/summary")
def get_ar_kpis(db: Session = Depends(get_db)):
    """
    Live DB Metrics for System 12 Hub Page
    """
    sql_inv = text("""
        SELECT 
            COUNT(*) as total_invoices,
            COUNT(CASE WHEN "BALAM1" > 0 THEN 1 END) as open_invoices,
            COALESCE(SUM("AMTAM1"), 0) as total_amount,
            COALESCE(SUM("BALAM1"), 0) as total_balance
        FROM iszdta."BIKAM1"
    """)
    inv_row = db.execute(sql_inv).mappings().first()

    sql_chq = text('SELECT COUNT(*), COALESCE(SUM("AMTRT2"), 0) FROM iszdta."BIKRT2"')
    c_cnt, c_sum = db.execute(sql_chq).fetchone() or (0, 0)

    sql_rec = text('SELECT COUNT(*), COALESCE(SUM("AMTAM2"), 0) FROM iszdta."BIKAM2"')
    r_cnt, r_sum = db.execute(sql_rec).fetchone() or (0, 0)

    return {
        "open_invoices": int(inv_row["open_invoices"] if inv_row else 0),
        "open_balance": float(inv_row["total_balance"] if inv_row else 0),
        "total_invoices": int(inv_row["total_invoices"] if inv_row else 0),
        "total_invoice_amount": float(inv_row["total_amount"] if inv_row else 0),
        "cheques_count": int(c_cnt or 0),
        "cheques_amount": float(c_sum or 0),
        "receipts_count": int(r_cnt or 0),
        "receipts_amount": float(r_sum or 0),
    }


# ─── 11. ARR310C: รายงานลูกหนี้คงค้าง (BIKAM1 where BALAM1 > 0) ────────────────
@router.get("/reports/outstanding")
def report_ar_outstanding(
    search: Optional[str] = Query(None),
    customer_code: Optional[str] = Query(None),
    dept_code: Optional[str] = Query(None),
    open_only: Optional[str] = Query("Y", description="Y or N"),
    sort_by: Optional[str] = Query("tax_date", description="tax_date, due_date, customer"),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    ARR310C: รายงานลูกหนี้คงค้าง
    Source: BIKAM1 joined with BIKCM1
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if open_only == "Y":
        conditions.append('a."BALAM1" > 0')

    if customer_code:
        conditions.append('TRIM(a."CNOAM1") ILIKE :cust')
        params["cust"] = f"%{customer_code.strip()}%"

    if dept_code and dept_code != "ALL":
        conditions.append('TRIM(a."DEPAM1") = :dept')
        params["dept"] = dept_code.strip()

    f_date = parse_date_to_as400(from_date)
    if f_date:
        conditions.append('a."IDTAM1" >= :f_date')
        params["f_date"] = f_date

    t_date = parse_date_to_as400(to_date)
    if t_date:
        conditions.append('a."IDTAM1" <= :t_date')
        params["t_date"] = t_date

    if search:
        s = f"%{search.strip()}%"
        conditions.append('(TRIM(a."DNOAM1") ILIKE :s OR TRIM(a."CNOAM1") ILIKE :s OR c."TNMCM1" ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    # Sort logic per AS/400 ARR310 options
    if sort_by == "due_date":
        order_clause = 'a."DDTAM1" ASC, a."DNOAM1" ASC'
    elif sort_by == "customer":
        order_clause = """
            (CASE WHEN TRIM(a."CNOAM1") ~ '^[0-9]' THEN 2 ELSE 1 END),
            TRIM(a."CNOAM1") ASC,
            a."DDTAM1" ASC
        """
    else:  # tax_date (default)
        order_clause = 'a."IDTAM1" DESC, a."DNOAM1" DESC'

    sql_count = text(f"""
        SELECT COUNT(*) as total_count, COALESCE(SUM(a."BALAM1"), 0) as total_balance, COALESCE(SUM(a."AMTAM1"), 0) as total_amount
        FROM iszdta."BIKAM1" a
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(a."CNOAM1") = TRIM(c."CNOCM1")
        WHERE {where_clause}
    """)
    totals = db.execute(sql_count, params).mappings().first()
    total_count = totals["total_count"] if totals else 0
    total_balance = float(totals["total_balance"]) if totals else 0.0
    total_amount = float(totals["total_amount"]) if totals else 0.0

    sql = text(f"""
        SELECT 
            TRIM(a."CNOAM1") as customer_code,
            COALESCE(TRIM(c."TNMCM1"), 'ลูกค้าทั่วไป (' || TRIM(a."CNOAM1") || ')') as customer_name,
            TRIM(COALESCE(a."DEPAM1", '00')) as dept_code,
            TRIM(COALESCE(a."DCDAM1", '')) as doc_code,
            TRIM(a."DNOAM1") as doc_no,
            a."IDTAM1" as doc_date_num,
            a."DDTAM1" as due_date_num,
            a."ORDAM1" as order_no,
            COALESCE(a."AMTAM1", 0) as amount,
            COALESCE(a."BALAM1", 0) as balance_amount,
            COALESCE(a."CRTAM1", 0) as credit_term,
            TRIM(COALESCE(a."STSAM1", 'A')) as status
        FROM iszdta."BIKAM1" a
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(a."CNOAM1") = TRIM(c."CNOCM1")
        WHERE {where_clause}
        ORDER BY {order_clause}
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(sql, params).mappings().fetchall()

    items = []
    for r in rows:
        bal = float(r["balance_amount"])
        items.append({
            "customer_code": r["customer_code"],
            "customer_name": r["customer_name"],
            "dept_code": r["dept_code"],
            "doc_code": r["doc_code"],
            "doc_no": r["doc_no"],
            "doc_date": format_as400_date(r["doc_date_num"]),
            "due_date": format_as400_date(r["due_date_num"]),
            "order_no": str(int(r["order_no"])) if r["order_no"] is not None and r["order_no"] != 0 else "-",
            "amount": float(r["amount"]),
            "balance_amount": bal,
            "credit_term": int(r["credit_term"]),
            "status": "คงค้างชำระ" if bal > 0 else "ชำระครบแล้ว",
        })

    return {
        "items": items,
        "total": total_count,
        "total_balance": total_balance,
        "total_amount": total_amount,
        "limit": limit,
        "offset": offset,
    }


# ─── 12. ARR320C: รายงานทะเบียนเช็ค (BIKRT2 - 159 rows) ────────────────────────
@router.get("/reports/cheques")
def report_ar_cheques(
    search: Optional[str] = Query(None),
    bank_code: Optional[str] = Query(None),
    sort_by: Optional[str] = Query("cheque_no", description="cheque_no, received_date, due_date"),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    ARR320C: รายงานทะเบียนเช็ค
    Source: BIKRT2 joined with BIKCM1
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if bank_code and bank_code != "ALL":
        conditions.append('TRIM(r."BAKRT2") = :bank')
        params["bank"] = bank_code.strip()

    f_date = parse_date_to_as400(from_date)
    if f_date:
        conditions.append('r."IDTRT2" >= :f_date')
        params["f_date"] = f_date

    t_date = parse_date_to_as400(to_date)
    if t_date:
        conditions.append('r."IDTRT2" <= :t_date')
        params["t_date"] = t_date

    if search:
        s = f"%{search.strip()}%"
        conditions.append('(r."DNORT2"::text ILIKE :s OR TRIM(r."NOTRT2") ILIKE :s OR TRIM(r."CNORT2") ILIKE :s OR c."TNMCM1" ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    if sort_by == "received_date":
        order_clause = 'r."IDTRT2" DESC, r."DNORT2" DESC'
    elif sort_by == "due_date":
        order_clause = 'r."DDTRT2" ASC, r."DNORT2" ASC'
    else:  # cheque_no
        order_clause = 'r."DNORT2" ASC'

    sql_count = text(f"""
        SELECT COUNT(*) as total_count, COALESCE(SUM(r."AMTRT2"), 0) as total_amount
        FROM iszdta."BIKRT2" r
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(r."CNORT2") = TRIM(c."CNOCM1")
        WHERE {where_clause}
    """)
    totals = db.execute(sql_count, params).mappings().first()
    total_count = totals["total_count"] if totals else 0
    total_amount = float(totals["total_amount"]) if totals else 0.0

    sql = text(f"""
        SELECT 
            TRIM(COALESCE(r."DNORT2"::text, '')) as cheque_no,
            TRIM(COALESCE(r."NOTRT2", '')) as cheque_ref,
            TRIM(COALESCE(r."BAKRT2", '')) as bank_code,
            TRIM(r."CNORT2") as customer_code,
            COALESCE(TRIM(c."TNMCM1"), 'ลูกค้าทั่วไป (' || TRIM(r."CNORT2") || ')') as customer_name,
            TRIM(COALESCE(r."RDNRT2", '')) as ref_doc_no,
            r."IDTRT2" as received_date_num,
            r."DDTRT2" as due_date_num,
            COALESCE(r."AMTRT2", 0) as amount,
            TRIM(COALESCE(r."STSRT2", 'A')) as status
        FROM iszdta."BIKRT2" r
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(r."CNORT2") = TRIM(c."CNOCM1")
        WHERE {where_clause}
        ORDER BY {order_clause}
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(sql, params).mappings().fetchall()

    items = []
    for r in rows:
        st = r["status"]
        st_name = "ยังไม่ผ่านบัญชี" if st == "A" else "ผ่านบัญชีแล้ว" if st == "C" else st
        items.append({
            "cheque_no": r["cheque_no"] or r["cheque_ref"],
            "cheque_ref": r["cheque_ref"],
            "bank_code": r["bank_code"],
            "customer_code": r["customer_code"],
            "customer_name": r["customer_name"],
            "ref_doc_no": r["ref_doc_no"],
            "received_date": format_as400_date(r["received_date_num"]),
            "due_date": format_as400_date(r["due_date_num"]),
            "amount": float(r["amount"]),
            "status": st_name,
            "raw_status": st,
        })

    return {
        "items": items,
        "total": total_count,
        "total_amount": total_amount,
        "limit": limit,
        "offset": offset,
    }


# ─── 13. ARR330C: รายงานวิเคราะห์อายุลูกหนี้ (Aging Summary) ───────────────────
@router.get("/reports/aging-summary")
def report_ar_aging_summary(
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    ARR330C: รายงานวิเคราะห์อายุลูกหนี้
    Group by Customer with buckets: Not Yet Due, 1-30, 31-60, 61-90, Over 90
    """
    conditions = ['a."BALAM1" > 0']
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if search:
        s = f"%{search.strip()}%"
        conditions.append('(TRIM(a."CNOAM1") ILIKE :s OR c."TNMCM1" ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    # Reference date is latest date in dataset (~260110)
    ref_date_int = 260110

    sql = text(f"""
        SELECT 
            TRIM(a."CNOAM1") as customer_code,
            COALESCE(TRIM(c."TNMCM1"), 'ลูกค้าทั่วไป (' || TRIM(a."CNOAM1") || ')') as customer_name,
            COUNT(*) as invoice_count,
            COALESCE(SUM(a."BALAM1"), 0) as total_balance,
            COALESCE(SUM(CASE WHEN a."DDTAM1" >= {ref_date_int} THEN a."BALAM1" ELSE 0 END), 0) as not_yet_due,
            COALESCE(SUM(CASE WHEN a."DDTAM1" < {ref_date_int} AND a."DDTAM1" >= {ref_date_int - 100} THEN a."BALAM1" ELSE 0 END), 0) as overdue_1_30,
            COALESCE(SUM(CASE WHEN a."DDTAM1" < {ref_date_int - 100} AND a."DDTAM1" >= {ref_date_int - 200} THEN a."BALAM1" ELSE 0 END), 0) as overdue_31_60,
            COALESCE(SUM(CASE WHEN a."DDTAM1" < {ref_date_int - 200} AND a."DDTAM1" >= {ref_date_int - 300} THEN a."BALAM1" ELSE 0 END), 0) as overdue_61_90,
            COALESCE(SUM(CASE WHEN a."DDTAM1" < {ref_date_int - 300} THEN a."BALAM1" ELSE 0 END), 0) as overdue_over_90
        FROM iszdta."BIKAM1" a
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(a."CNOAM1") = TRIM(c."CNOCM1")
        WHERE {where_clause}
        GROUP BY a."CNOAM1", c."TNMCM1"
        ORDER BY 
            (CASE WHEN TRIM(a."CNOAM1") ~ '^[0-9]' THEN 2 ELSE 1 END),
            TRIM(a."CNOAM1") ASC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(sql, params).mappings().fetchall()

    sql_count = text(f"""
        SELECT COUNT(DISTINCT a."CNOAM1") as cust_count, COALESCE(SUM(a."BALAM1"), 0) as grand_total
        FROM iszdta."BIKAM1" a
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(a."CNOAM1") = TRIM(c."CNOCM1")
        WHERE {where_clause}
    """)
    totals = db.execute(sql_count, params).mappings().first()

    items = []
    for r in rows:
        items.append({
            "customer_code": r["customer_code"],
            "customer_name": r["customer_name"],
            "invoice_count": int(r["invoice_count"]),
            "not_yet_due": float(r["not_yet_due"]),
            "overdue_1_30": float(r["overdue_1_30"]),
            "overdue_31_60": float(r["overdue_31_60"]),
            "overdue_61_90": float(r["overdue_61_90"]),
            "overdue_over_90": float(r["overdue_over_90"]),
            "total_balance": float(r["total_balance"]),
        })

    return {
        "items": items,
        "total": totals["cust_count"] if totals else len(items),
        "total_balance": float(totals["grand_total"] if totals else 0.0),
        "limit": limit,
        "offset": offset,
    }


# ─── 14. ARR340C: รายงานแสดงรายละเอียดวิเคราะห์อายุลูกหนี้ (Aging Details) ───────
@router.get("/reports/aging-details")
def report_ar_aging_details(
    search: Optional[str] = Query(None),
    customer_code: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    ARR340C: รายงานแสดงรายละเอียดวิเคราะห์อายุลูกหนี้
    Detailed open invoices with days overdue & aging bucket
    """
    conditions = ['a."BALAM1" > 0']
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if customer_code:
        conditions.append('TRIM(a."CNOAM1") ILIKE :cust')
        params["cust"] = f"%{customer_code.strip()}%"

    if search:
        s = f"%{search.strip()}%"
        conditions.append('(TRIM(a."DNOAM1") ILIKE :s OR TRIM(a."CNOAM1") ILIKE :s OR c."TNMCM1" ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f"""
        SELECT COUNT(*) as total_count, COALESCE(SUM(a."BALAM1"), 0) as total_balance
        FROM iszdta."BIKAM1" a
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(a."CNOAM1") = TRIM(c."CNOCM1")
        WHERE {where_clause}
    """)
    totals = db.execute(sql_count, params).mappings().first()

    sql = text(f"""
        SELECT 
            TRIM(a."CNOAM1") as customer_code,
            COALESCE(TRIM(c."TNMCM1"), 'ลูกค้าทั่วไป (' || TRIM(a."CNOAM1") || ')') as customer_name,
            TRIM(a."DNOAM1") as doc_no,
            TRIM(COALESCE(a."DCDAM1", '')) as doc_code,
            a."IDTAM1" as doc_date_num,
            a."DDTAM1" as due_date_num,
            COALESCE(a."AMTAM1", 0) as amount,
            COALESCE(a."BALAM1", 0) as balance_amount
        FROM iszdta."BIKAM1" a
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(a."CNOAM1") = TRIM(c."CNOCM1")
        WHERE {where_clause}
        ORDER BY 
            (CASE WHEN TRIM(a."CNOAM1") ~ '^[0-9]' THEN 2 ELSE 1 END),
            TRIM(a."CNOAM1") ASC,
            a."DDTAM1" ASC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(sql, params).mappings().fetchall()

    ref_date = 260110
    items = []
    for r in rows:
        dd = int(r["due_date_num"]) if r["due_date_num"] else ref_date
        bal = float(r["balance_amount"])

        diff = ref_date - dd
        if diff <= 0:
            bucket = "ยังไม่ถึงกำหนด"
            days_str = "0 วัน"
        elif diff <= 100:
            bucket = "เกินกำหนด 1-30 วัน"
            days_str = f"{diff % 100} วัน"
        elif diff <= 200:
            bucket = "เกินกำหนด 31-60 วัน"
            days_str = f"30-60 วัน"
        elif diff <= 300:
            bucket = "เกินกำหนด 61-90 วัน"
            days_str = f"60-90 วัน"
        else:
            bucket = "เกินกำหนด > 90 วัน"
            days_str = "> 90 วัน"

        items.append({
            "customer_code": r["customer_code"],
            "customer_name": r["customer_name"],
            "doc_no": r["doc_no"],
            "doc_code": r["doc_code"],
            "doc_date": format_as400_date(r["doc_date_num"]),
            "due_date": format_as400_date(r["due_date_num"]),
            "amount": float(r["amount"]),
            "balance_amount": bal,
            "days_overdue": days_str,
            "bucket_name": bucket,
            "status": bucket,
        })

    return {
        "items": items,
        "total": totals["total_count"] if totals else len(items),
        "total_balance": float(totals["total_balance"] if totals else 0.0),
        "limit": limit,
        "offset": offset,
    }


# ─── 15. ARR350C: รายงานความเคลื่อนไหวลูกหนี้ (Movements) ──────────────────────
@router.get("/reports/movements")
def report_ar_movements(
    search: Optional[str] = Query(None),
    customer_code: Optional[str] = Query(None),
    company_code: Optional[str] = Query("99"),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    ARR350C: รายงานความเคลื่อนไหวลูกหนี้
    Source: BIKAM1 (Invoices / Debits) and BIKAM2 (Receipts / Credits)
    """
    cmp_code = company_code.strip() if company_code and isinstance(company_code, str) else "99"
    cond_m1 = ["1=1"]
    cond_m2 = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset, "cmp": cmp_code}

    if cmp_code and cmp_code != "ALL":
        cond_m1.append('m."CMPAM1" = :cmp')
        cond_m2.append('r."CMPAM2" = :cmp')

    if customer_code and isinstance(customer_code, str):
        c_code = f"%{customer_code.strip()}%"
        cond_m1.append('TRIM(m."CNOAM1") ILIKE :cust')
        cond_m2.append('TRIM(r."CNOAM2") ILIKE :cust')
        params["cust"] = c_code

    f_date = parse_date_to_as400(from_date) if from_date and isinstance(from_date, str) else None
    if f_date:
        cond_m1.append('m."IDTAM1" >= :f_date')
        cond_m2.append('r."RDTAM2" >= :f_date')
        params["f_date"] = f_date

    t_date = parse_date_to_as400(to_date) if to_date and isinstance(to_date, str) else None
    if t_date:
        cond_m1.append('m."IDTAM1" <= :t_date')
        cond_m2.append('r."RDTAM2" <= :t_date')
        params["t_date"] = t_date

    if search and isinstance(search, str):
        s = f"%{search.strip()}%"
        cond_m1.append('(m."DNOAM1"::text ILIKE :s OR TRIM(m."CNOAM1") ILIKE :s OR c."TNMCM1" ILIKE :s)')
        cond_m2.append('(r."RDNAM2"::text ILIKE :s OR TRIM(r."CNOAM2") ILIKE :s OR c."TNMCM1" ILIKE :s)')
        params["s"] = s

    where_m1 = " AND ".join(cond_m1)
    where_m2 = " AND ".join(cond_m2)

    sql_count = text(f"""
        SELECT 
            (SELECT COUNT(*) FROM iszdta."BIKAM1" m LEFT JOIN iszdta."BIKCM1" c ON TRIM(m."CNOAM1") = TRIM(c."CNOCM1") WHERE {where_m1}) +
            (SELECT COUNT(*) FROM iszdta."BIKAM2" r LEFT JOIN iszdta."BIKCM1" c ON TRIM(r."CNOAM2") = TRIM(c."CNOCM1") WHERE {where_m2}) as total_count,
            (SELECT COALESCE(SUM(m."AMTAM1"), 0) FROM iszdta."BIKAM1" m LEFT JOIN iszdta."BIKCM1" c ON TRIM(m."CNOAM1") = TRIM(c."CNOCM1") WHERE {where_m1}) as total_dr,
            (SELECT COALESCE(SUM(r."AMTAM2"), 0) FROM iszdta."BIKAM2" r LEFT JOIN iszdta."BIKCM1" c ON TRIM(r."CNOAM2") = TRIM(c."CNOCM1") WHERE {where_m2}) as total_cr
    """)
    totals = db.execute(sql_count, params).mappings().first()

    sql = text(f"""
        SELECT 
            TRIM(m."CNOAM1") as customer_code,
            COALESCE(TRIM(c."TNMCM1"), 'ลูกค้าทั่วไป (' || TRIM(m."CNOAM1") || ')') as customer_name,
            TRIM(COALESCE(m."DEPAM1", '00')) as dept_code,
            m."IDTAM1" as doc_date_num,
            TRIM(COALESCE(m."DCDAM1", '')) as doc_code,
            TRIM(m."DNOAM1"::text) as doc_no,
            m."DDTAM1" as due_date_num,
            COALESCE(m."AMTAM1", 0) as dr_amount,
            0 as cr_amount,
            COALESCE(m."BALAM1", 0) as balance_amount,
            TRIM(COALESCE(m."ABBAM1", '')) as narration,
            'ตั้งหนี้' as trans_type
        FROM iszdta."BIKAM1" m
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(m."CNOAM1") = TRIM(c."CNOCM1")
        WHERE {where_m1}

        UNION ALL

        SELECT
            TRIM(r."CNOAM2") as customer_code,
            COALESCE(TRIM(c."TNMCM1"), 'ลูกค้าทั่วไป (' || TRIM(r."CNOAM2") || ')') as customer_name,
            TRIM(COALESCE(r."DEPAM2", '00')) as dept_code,
            r."RDTAM2" as doc_date_num,
            TRIM(COALESCE(r."RDCAM2", '')) as doc_code,
            TRIM(r."RDNAM2"::text) as doc_no,
            r."DDTAM2" as due_date_num,
            0 as dr_amount,
            COALESCE(r."AMTAM2", 0) as cr_amount,
            0 as balance_amount,
            TRIM(COALESCE(r."ABBAM2", '')) as narration,
            'รับชำระ' as trans_type
        FROM iszdta."BIKAM2" r
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(r."CNOAM2") = TRIM(c."CNOCM1")
        WHERE {where_m2}

        ORDER BY doc_date_num DESC, doc_no DESC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(sql, params).mappings().fetchall()

    items = []
    for r in rows:
        items.append({
            "customer_code": r["customer_code"],
            "customer_name": r["customer_name"],
            "dept_code": r["dept_code"],
            "doc_date": format_as400_date(r["doc_date_num"]),
            "doc_code": r["doc_code"],
            "doc_no": r["doc_no"],
            "due_date": format_as400_date(r["due_date_num"]),
            "dr_amount": float(r["dr_amount"]),
            "cr_amount": float(r["cr_amount"]),
            "balance_amount": float(r["balance_amount"]),
            "narration": r["narration"] or (f"{r['trans_type']} ({r['doc_code']})"),
            "trans_type": r["trans_type"],
        })

    return {
        "items": items,
        "total": totals["total_count"] if totals else len(items),
        "total_dr": float(totals["total_dr"] if totals else 0.0),
        "total_cr": float(totals["total_cr"] if totals else 0.0),
        "total_amount": float(totals["total_dr"] if totals else 0.0),
        "limit": limit,
        "offset": offset,
    }


# ─── 16. ARR360C: รายงานสรุปความเคลื่อนไหวลูกหนี้ (Summary Control) ─────────────
@router.get("/reports/summary-control")
def report_ar_summary_control(
    search: Optional[str] = Query(None),
    company_code: Optional[str] = Query("99"),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    ARR360C: รายงานสรุปความเคลื่อนไหวลูกหนี้
    Summary control sheet by customer
    """
    cmp_code = company_code.strip() if company_code and isinstance(company_code, str) else "99"
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset, "cmp": cmp_code}

    if cmp_code and cmp_code != "ALL":
        conditions.append('a."CMPAM1" = :cmp')

    if search and isinstance(search, str):
        s = f"%{search.strip()}%"
        conditions.append('(TRIM(a."CNOAM1") ILIKE :s OR c."TNMCM1" ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            TRIM(a."CNOAM1") as customer_code,
            COALESCE(TRIM(c."TNMCM1"), 'ลูกค้าทั่วไป (' || TRIM(a."CNOAM1") || ')') as customer_name,
            COUNT(*) as invoice_count,
            COALESCE(SUM(a."AMTAM1"), 0) as mtd_invoices,
            COALESCE(SUM(a."AMTAM1" - a."BALAM1"), 0) as mtd_receipts,
            COALESCE(SUM(a."BALAM1"), 0) as net_balance
        FROM iszdta."BIKAM1" a
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(a."CNOAM1") = TRIM(c."CNOCM1")
        WHERE {where_clause}
        GROUP BY a."CNOAM1", c."TNMCM1"
        ORDER BY 
            (CASE WHEN TRIM(a."CNOAM1") ~ '^[0-9]' THEN 2 ELSE 1 END),
            TRIM(a."CNOAM1") ASC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(sql, params).mappings().fetchall()

    sql_totals = text(f"""
        SELECT 
            COUNT(DISTINCT a."CNOAM1") as cust_count,
            COALESCE(SUM(a."AMTAM1"), 0) as total_invoices,
            COALESCE(SUM(a."AMTAM1" - a."BALAM1"), 0) as total_receipts,
            COALESCE(SUM(a."BALAM1"), 0) as grand_net_balance
        FROM iszdta."BIKAM1" a
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(a."CNOAM1") = TRIM(c."CNOCM1")
        WHERE {where_clause}
    """)
    totals = db.execute(sql_totals, params).mappings().first()

    items = []
    for r in rows:
        items.append({
            "customer_code": r["customer_code"],
            "customer_name": r["customer_name"],
            "invoice_count": int(r["invoice_count"]),
            "bf_balance": 0.0,
            "mtd_invoices": float(r["mtd_invoices"]),
            "mtd_receipts": float(r["mtd_receipts"]),
            "net_balance": float(r["net_balance"]),
            "status": "มีหนี้ค้าง" if float(r["net_balance"]) > 0 else "ไม่มีหนี้ค้าง",
        })

    return {
        "items": items,
        "total": totals["cust_count"] if totals else len(items),
        "total_invoices": float(totals["total_invoices"] if totals else 0.0),
        "total_receipts": float(totals["total_receipts"] if totals else 0.0),
        "total_balance": float(totals["grand_net_balance"] if totals else 0.0),
        "limit": limit,
        "offset": offset,
    }


# ─── 17. AR Prompt Lookups (Customers, Invoices, Cheques) ────────────────────────
@router.get("/lookup/customers")
def lookup_ar_customers(
    search: Optional[str] = Query(None, description="Search by code or Thai name"),
    limit: int = Query(10, ge=1, le=100),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    F4 Customer Lookup: Search customers from BIKCM1 + active debtors from BIKAM1
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if search and isinstance(search, str):
        s = f"%{search.strip()}%"
        conditions.append('(TRIM(cust_codes.code) ILIKE :s OR c."TNMCM1" ILIKE :s OR c."ENMCM1" ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f"""
        SELECT COUNT(*) FROM (
            SELECT "CNOCM1" AS code FROM iszdta."BIKCM1"
            UNION
            SELECT "CNOAM1" AS code FROM iszdta."BIKAM1" WHERE "CNOAM1" IS NOT NULL AND TRIM("CNOAM1") != ''
        ) cust_codes
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(cust_codes.code) = TRIM(c."CNOCM1")
        WHERE {where_clause}
    """)
    total = db.execute(sql_count, params).scalar() or 0

    sql = text(f"""
        SELECT 
            TRIM(cust_codes.code) AS customer_code,
            COALESCE(TRIM(c."TNMCM1"), 'ลูกค้าทั่วไป (' || TRIM(cust_codes.code) || ')') AS customer_name,
            COALESCE(TRIM(c."ENMCM1"), '') AS customer_eng_name,
            COALESCE(TRIM(c."CTPCM1"), '01') AS customer_type,
            COALESCE(TRIM(c."STSCM1"), 'A') AS status
        FROM (
            SELECT "CNOCM1" AS code FROM iszdta."BIKCM1"
            UNION
            SELECT "CNOAM1" AS code FROM iszdta."BIKAM1" WHERE "CNOAM1" IS NOT NULL AND TRIM("CNOAM1") != ''
        ) cust_codes
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(cust_codes.code) = TRIM(c."CNOCM1")
        WHERE {where_clause}
        ORDER BY 
            (CASE WHEN TRIM(cust_codes.code) ~ '^[0-9]' THEN 2 ELSE 1 END),
            TRIM(cust_codes.code) ASC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(sql, params).mappings().fetchall()

    return {
        "items": [
            {
                "customer_code": r["customer_code"],
                "customer_name": r["customer_name"],
                "customer_eng_name": r["customer_eng_name"],
                "customer_type": r["customer_type"],
                "status": "ปกติ" if r["status"] == "A" else "ยกเลิก",
            }
            for r in rows
        ],
        "total": total,
        "limit": limit,
        "offset": offset,
    }


@router.get("/lookup/invoices")
def lookup_ar_invoices(
    search: Optional[str] = Query(None, description="Search by doc_no, customer_code or name"),
    company_code: Optional[str] = Query("99"),
    open_only: Optional[str] = Query("Y"),
    limit: int = Query(10, ge=1, le=100),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    F4 Invoice Lookup: Search active AR invoices from BIKAM1
    """
    cmp_code = company_code.strip() if company_code and isinstance(company_code, str) else "99"
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset, "cmp": cmp_code}

    if cmp_code and cmp_code != "ALL":
        conditions.append('a."CMPAM1" = :cmp')

    if open_only == "Y":
        conditions.append('a."BALAM1" > 0')

    if search and isinstance(search, str):
        s = f"%{search.strip()}%"
        conditions.append('(a."DNOAM1"::text ILIKE :s OR TRIM(a."CNOAM1") ILIKE :s OR c."TNMCM1" ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f"""
        SELECT COUNT(*) FROM iszdta."BIKAM1" a
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(a."CNOAM1") = TRIM(c."CNOCM1")
        WHERE {where_clause}
    """)
    total = db.execute(sql_count, params).scalar() or 0

    sql = text(f"""
        SELECT 
            TRIM(a."DNOAM1"::text) AS doc_no,
            TRIM(COALESCE(a."DCDAM1", '')) AS doc_code,
            a."IDTAM1" AS doc_date_num,
            a."DDTAM1" AS due_date_num,
            TRIM(a."CNOAM1") AS customer_code,
            COALESCE(TRIM(c."TNMCM1"), 'ลูกค้าทั่วไป (' || TRIM(a."CNOAM1") || ')') AS customer_name,
            COALESCE(a."AMTAM1", 0) AS amount,
            COALESCE(a."BALAM1", 0) AS balance_amount
        FROM iszdta."BIKAM1" a
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(a."CNOAM1") = TRIM(c."CNOCM1")
        WHERE {where_clause}
        ORDER BY a."IDTAM1" DESC, a."DNOAM1" DESC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(sql, params).mappings().fetchall()

    return {
        "items": [
            {
                "doc_no": r["doc_no"],
                "doc_code": r["doc_code"],
                "doc_date": format_as400_date(r["doc_date_num"]),
                "due_date": format_as400_date(r["due_date_num"]),
                "customer_code": r["customer_code"],
                "customer_name": r["customer_name"],
                "amount": float(r["amount"]),
                "balance_amount": float(r["balance_amount"]),
            }
            for r in rows
        ],
        "total": total,
        "limit": limit,
        "offset": offset,
    }


@router.get("/lookup/cheques")
def lookup_ar_cheques(
    search: Optional[str] = Query(None, description="Search by cheque_no, customer_code or bank"),
    company_code: Optional[str] = Query("99"),
    limit: int = Query(10, ge=1, le=100),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    F4 Cheque Lookup: Search customer cheques from BIKRT2
    """
    cmp_code = company_code.strip() if company_code and isinstance(company_code, str) else "99"
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset, "cmp": cmp_code}

    if cmp_code and cmp_code != "ALL":
        conditions.append('r."CMPRT2" = :cmp')

    if search and isinstance(search, str):
        s = f"%{search.strip()}%"
        conditions.append('(r."DNORT2"::text ILIKE :s OR TRIM(r."NOTRT2") ILIKE :s OR TRIM(r."CNORT2") ILIKE :s OR c."TNMCM1" ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f"""
        SELECT COUNT(*) FROM iszdta."BIKRT2" r
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(r."CNORT2") = TRIM(c."CNOCM1")
        WHERE {where_clause}
    """)
    total = db.execute(sql_count, params).scalar() or 0

    sql = text(f"""
        SELECT 
            TRIM(r."DNORT2"::text) AS cheque_no,
            TRIM(COALESCE(r."NOTRT2", '')) AS cheque_ref,
            TRIM(COALESCE(r."BAKRT2", '')) AS bank_code,
            r."IDTRT2" AS received_date_num,
            r."DDTRT2" AS due_date_num,
            TRIM(r."CNORT2") AS customer_code,
            COALESCE(TRIM(c."TNMCM1"), 'ลูกค้าทั่วไป (' || TRIM(r."CNORT2") || ')') AS customer_name,
            COALESCE(r."AMTRT2", 0) AS amount,
            TRIM(COALESCE(r."STSRT2", 'A')) AS status
        FROM iszdta."BIKRT2" r
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(r."CNORT2") = TRIM(c."CNOCM1")
        WHERE {where_clause}
        ORDER BY r."IDTRT2" DESC, r."DNORT2" DESC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(sql, params).mappings().fetchall()

    return {
        "items": [
            {
                "cheque_no": r["cheque_no"],
                "cheque_ref": r["cheque_ref"],
                "bank_code": r["bank_code"],
                "received_date": format_as400_date(r["received_date_num"]),
                "due_date": format_as400_date(r["due_date_num"]),
                "customer_code": r["customer_code"],
                "customer_name": r["customer_name"],
                "amount": float(r["amount"]),
                "status": "รอเรียกเก็บ" if r["status"] == "A" else "ผ่านบัญชีแล้ว",
            }
            for r in rows
        ],
        "total": total,
        "limit": limit,
        "offset": offset,
    }



# ─── ARQ110C Modernized Full AS/400 Inquiry Endpoints (F1–F11) ─────────────────
@router.get("/arq110/metadata")
def arq110_metadata(company_code: str = Query("99"), db: Session = Depends(get_db)):
    return get_arq110_metadata(db, company_code)


@router.get("/arq110/customers")
def arq110_customers(
    company_code: str = Query("99"),
    branch_code: str = Query("ALL"),
    search: str = Query(""),
    customer_type: str = Query("ALL"),
    customer_group: str = Query("ALL"),
    db: Session = Depends(get_db),
):
    return query_arq110_customers(
        db=db, search=search, customer_type=customer_type, company_code=company_code,
        branch_code=branch_code, customer_group=customer_group,
    )


@router.get("/arq110/co-outstanding")
def arq110_co_outstanding(
    company_code: str = Query("99"),
    branch_code: str = Query("ALL"),
    dept_code: str = Query("ALL"),
    customer_code: str = Query(""),
    doc_no: str = Query(""),
    frame_no: str = Query(""),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    status_filter: str = Query("OUTSTANDING"),
    db: Session = Depends(get_db),
):
    return query_arq110_co_outstanding(
        db=db, company_code=company_code, branch_code=branch_code, department_code=dept_code,
        customer_code=customer_code, order_no=doc_no, frame_no=frame_no,
        date_from=date_from, date_to=date_to, status_filter=status_filter,
    )


@router.get("/arq110/co-statement")
def arq110_co_statement(
    company_code: str = Query("99"),
    branch_code: str = Query("ALL"),
    dept_code: str = Query("ALL"),
    customer_code: str = Query(""),
    doc_no: str = Query(""),
    frame_no: str = Query(""),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    by_style: bool = Query(False),
    db: Session = Depends(get_db),
):
    return query_arq110_co_statement(
        db=db, company_code=company_code, branch_code=branch_code, department_code=dept_code,
        customer_code=customer_code, order_no=doc_no, frame_no=frame_no,
        date_from=date_from, date_to=date_to, by_style=by_style,
    )


@router.get("/arq110/fix-info")
def arq110_fix_info(
    customer_code: str = Query(""),
    direction: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return query_arq110_fix_info(db=db, customer_code=customer_code, direction=direction)


@router.get("/arq110/outstanding")
def arq110_outstanding(
    company_code: str = Query("99"),
    branch_code: str = Query("ALL"),
    dept_code: str = Query("ALL"),
    customer_code: str = Query(""),
    doc_code: str = Query("ALL"),
    doc_no: str = Query(""),
    frame_no: str = Query(""),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    balance_filter: str = Query("OPEN"),
    db: Session = Depends(get_db),
):
    return query_arq110_outstanding(
        db=db, company_code=company_code, branch_code=branch_code, department_code=dept_code,
        customer_code=customer_code, doc_code=doc_code, doc_no=doc_no, frame_no=frame_no,
        date_from=date_from, date_to=date_to, status_filter=balance_filter,
    )


@router.get("/arq110/statement")
def arq110_statement(
    company_code: str = Query("99"),
    branch_code: str = Query("ALL"),
    dept_code: str = Query("ALL"),
    customer_code: str = Query(""),
    doc_code: str = Query("ALL"),
    doc_no: str = Query(""),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return query_arq110_statement(
        db, company_code, branch_code, dept_code, customer_code, doc_code, doc_no, date_from, date_to
    )


@router.get("/arq110/summary")
def arq110_summary(
    customer_code: str = Query(""),
    direction: Optional[str] = Query(None),
    company_code: str = Query("99"),
    branch_code: str = Query("ALL"),
    db: Session = Depends(get_db),
):
    return query_arq110_summary(db, customer_code, direction, company_code, branch_code)


@router.get("/arq110/aging")
def arq110_aging(
    company_code: str = Query("99"),
    branch_code: str = Query("ALL"),
    dept_code: str = Query("ALL"),
    customer_code: str = Query(""),
    as_of_date: Optional[str] = Query(None),
    period_days: int = Query(30),
    db: Session = Depends(get_db),
):
    return query_arq110_aging(db, company_code, branch_code, dept_code, customer_code, as_of_date, period_days)


@router.get("/arq110/cheques")
def arq110_cheques(
    company_code: str = Query("99"),
    branch_code: str = Query("ALL"),
    dept_code: str = Query("ALL"),
    customer_code: str = Query(""),
    doc_no: str = Query(""),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    cheque_status: str = Query("ALL"),
    db: Session = Depends(get_db),
):
    return query_arq110_cheques(
        db, company_code, branch_code, dept_code, customer_code, doc_no, date_from, date_to, cheque_status
    )


@router.get("/arq110/styles")
def arq110_styles(search: str = Query(""), db: Session = Depends(get_db)):
    return query_arq110_styles(db, search)


@router.get("/arq110/documents")
def arq110_documents(
    company_code: str = Query("99"),
    branch_code: str = Query("ALL"),
    customer_code: str = Query(""),
    search: str = Query(""),
    db: Session = Depends(get_db),
):
    return query_arq110_documents(db, company_code, branch_code, customer_code, search)
