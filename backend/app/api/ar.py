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


# ─── 1. F1: Search Customers / List Customers (BIKCM1) ─────────────────────────
@router.get("/customers")
def list_customers(
    search: Optional[str] = Query(None, description="Search by code, Thai name, English name"),
    customer_type: Optional[str] = Query(None, description="Filter by Customer Type"),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    Inquiry Customer List (F1 - Search Name / SCRDA01)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if search:
        s = f"%{search.strip()}%"
        conditions.append(
            '("CNOCM1" ILIKE :s OR "TNMCM1" ILIKE :s OR "ENMCM1" ILIKE :s OR "TA1CM1" ILIKE :s)'
        )
        params["s"] = s

    if customer_type:
        conditions.append('"CTPCM1" = :ctp')
        params["ctp"] = customer_type.strip()

    where_clause = " AND ".join(conditions)

    sql_count = text(f'SELECT COUNT(*) FROM iszdta."BIKCM1" WHERE {where_clause}')
    total = db.execute(sql_count, params).scalar() or 0

    sql = text(f"""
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
        WHERE {where_clause}
        ORDER BY "CNOCM1" ASC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    for r in rows:
        item = dict(r)
        item["start_date_formatted"] = format_as400_date(item["start_date"])
        addr_parts = [item["address1"], item["address2"]]
        item["full_address"] = " ".join([p for p in addr_parts if p])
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
        raise HTTPException(status_code=404, detail=f"Customer {code} not found")

    data = dict(row)
    data["start_date_formatted"] = format_as400_date(data["start_date"])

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
            (COALESCE("QO1OM1", 0) - COALESCE("QR1OM1", 0)) AS balance_qty1,
            (COALESCE("QO2OM1", 0) - COALESCE("QR2OM1", 0)) AS balance_qty2,
            COALESCE("UC1OM1", 0) AS unit_price1
        FROM iszdta."BIKOM1"
        WHERE TRIM("CNOOM1") = :code
          AND ("QO1OM1" > COALESCE("QR1OM1", 0) OR "QO2OM1" > COALESCE("QR2OM1", 0))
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
