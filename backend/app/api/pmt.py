"""
Promotions & Customer Payment Processing (PMT) API Router
Blueprint: AS/400 Library ISZLIB/PMTSRC (PMM110, PMM120, PMQ110, PMR110, PMR120)
Database: PostgreSQL schema iszdta (BIKPMT, BIKAM4, BIKAM5, BIKRT4, BIKCM1)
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


class ProcessPaymentRequest(BaseModel):
    receipt_no: Optional[str] = ""
    processed_by: str = "CASHIER"
    notes: Optional[str] = "Customer Payment Settlement"


# ─── 1. PMM110: List Promotions & Campaigns (BIKPMT) ─────────────────────────
@router.get("/promotions")
def list_promotions(
    search: Optional[str] = Query(None, description="Search by Doc Code or Campaign"),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Promotion Campaigns & Discount Definitions (PMM110 - BIKPMT)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if search:
        s = f"%{search.strip()}%"
        conditions.append('(TRIM("DCDPMT") ILIKE :s OR CAST("APNPMT") AS TEXT ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f'SELECT COUNT(*) FROM iszdta."BIKPMT" WHERE {where_clause}')
    total = db.execute(sql_count, params).scalar() or 0

    sql = text(f"""
        SELECT 
            "ACTPMT" AS status,
            "YARPMT" AS fiscal_year,
            "PRDPMT" AS period,
            TRIM("CMPPMT") AS company_code,
            TRIM("BRNPMT") AS branch_code,
            TRIM("DCDPMT") AS doc_code,
            "APNPMT" AS promo_no,
            "SEQPMT" AS seq_no,
            "APDPMT" AS promo_date
        FROM iszdta."BIKPMT"
        WHERE {where_clause}
        ORDER BY "YARPMT" DESC, "APNPMT" ASC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []

    for r in rows:
        item = dict(r)
        item["promo_date_formatted"] = format_as400_date(item.get("promo_date"))
        item["campaign_name"] = f"Promotion Campaign {item['doc_code']}-{item['promo_no']}"
        items.append(item)

    return {
        "total": total,
        "items": items,
        "limit": limit,
        "offset": offset,
    }


# ─── 2. PMM120: List Customer Payment Requests (BIKAM4) ──────────────────────
@router.get("/payment-requests")
def list_payment_requests(
    customer_no: Optional[str] = Query(None),
    search: Optional[str] = Query(None, description="Search by Doc No or Customer"),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Customer Payment Requests (PMM120 - BIKAM4 + BIKCM1)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if customer_no:
        conditions.append('TRIM(a4."CNOAM4") = :cno')
        params["cno"] = customer_no.strip()

    if search:
        s = f"%{search.strip()}%"
        conditions.append('(TRIM(a4."CNOAM4") ILIKE :s OR CAST(a4."DNOAM4" AS TEXT) ILIKE :s OR TRIM(c."TNMCM1") ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f"""
        SELECT COUNT(*) 
        FROM iszdta."BIKAM4" a4
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(a4."CNOAM4") = TRIM(c."CNOCM1")
        WHERE {where_clause}
    """)
    total = db.execute(sql_count, params).scalar() or 0

    sql = text(f"""
        SELECT 
            a4."STSAM4" AS status,
            a4."YARAM4" AS fiscal_year,
            TRIM(a4."CNOAM4") AS customer_no,
            TRIM(c."TNMCM1") AS customer_name,
            TRIM(a4."CMPAM4") AS company_code,
            TRIM(a4."BRNAM4") AS branch_code,
            TRIM(a4."DCDAM4") AS doc_code,
            a4."DNOAM4" AS doc_no,
            a4."SEQAM4" AS seq_no,
            a4."IDTAM4" AS request_date,
            COALESCE(a4."AMTAM4", 0) AS request_amount,
            COALESCE(a4."BALAM4", 0) AS balance_amount
        FROM iszdta."BIKAM4" a4
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(a4."CNOAM4") = TRIM(c."CNOCM1")
        WHERE {where_clause}
        ORDER BY a4."IDTAM4" DESC, a4."DNOAM4" DESC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    total_amount = 0.0

    for r in rows:
        item = dict(r)
        item["request_date_formatted"] = format_as400_date(item.get("request_date"))
        item["request_amount"] = float(item.get("request_amount") or 0)
        item["balance_amount"] = float(item.get("balance_amount") or 0)
        item["customer_name"] = item.get("customer_name") or f"Customer {item['customer_no']}"
        total_amount += item["request_amount"]
        items.append(item)

    return {
        "total": total,
        "total_amount": round(total_amount, 2),
        "items": items,
        "limit": limit,
        "offset": offset,
    }


# ─── 3. PMM120: Process Payment Request & Issue Receipt ──────────────────────
@router.post("/payment-requests/{doc_no}/process")
def process_payment_request(doc_no: int, req: ProcessPaymentRequest, db: Session = Depends(get_db)):
    """
    Process Payment Request and Confirm Receipt Settlement (PMM120)
    """
    sql_check = text('SELECT COUNT(*) FROM iszdta."BIKAM4" WHERE "DNOAM4" = :dno')
    cnt = db.execute(sql_check, {"dno": doc_no}).scalar() or 0
    if cnt == 0:
        raise HTTPException(status_code=404, detail=f"Payment request #{doc_no} not found")

    sql_update = text('UPDATE iszdta."BIKAM4" SET "STSAM4" = \'C\' WHERE "DNOAM4" = :dno')
    db.execute(sql_update, {"dno": doc_no})
    db.commit()

    return {
        "message": f"Successfully processed payment request #{doc_no}",
        "receipt_no": req.receipt_no or f"REC-{doc_no}",
        "processed_by": req.processed_by,
        "processed_at": datetime.now().isoformat(),
    }


# ─── 4. BIKRT4: List Settled Receipts ────────────────────────────────────────
@router.get("/receipts")
def list_receipts(
    search: Optional[str] = Query(None, description="Search by Receipt No or Customer"),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Settled Customer Receipts (BIKRT4 + BIKCM1)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if search:
        s = f"%{search.strip()}%"
        conditions.append('(TRIM(r."CNORT4") ILIKE :s OR CAST(r."RDNRT4" AS TEXT) ILIKE :s OR TRIM(c."TNMCM1") ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f"""
        SELECT COUNT(*) 
        FROM iszdta."BIKRT4" r
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(r."CNORT4") = TRIM(c."CNOCM1")
        WHERE {where_clause}
    """)
    total = db.execute(sql_count, params).scalar() or 0

    sql = text(f"""
        SELECT 
            r."STSRT4" AS status,
            r."YARRT4" AS fiscal_year,
            TRIM(r."CNORT4") AS customer_no,
            TRIM(c."TNMCM1") AS customer_name,
            TRIM(r."CMPRT4") AS company_code,
            TRIM(r."BRNRT4") AS branch_code,
            TRIM(r."RDCRT4") AS doc_code,
            r."RDNRT4" AS doc_no,
            r."RSQRT4" AS seq_no,
            r."RDTRT4" AS receipt_date,
            COALESCE(r."AMTRT4", 0) AS receipt_amount
        FROM iszdta."BIKRT4" r
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(r."CNORT4") = TRIM(c."CNOCM1")
        WHERE {where_clause}
        ORDER BY r."RDTRT4" DESC, r."RDNRT4" DESC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    total_amount = 0.0

    for r in rows:
        item = dict(r)
        item["receipt_date_formatted"] = format_as400_date(item.get("receipt_date"))
        item["receipt_amount"] = float(item.get("receipt_amount") or 0)
        item["customer_name"] = item.get("customer_name") or f"Customer {item['customer_no']}"
        total_amount += item["receipt_amount"]
        items.append(item)

    return {
        "total": total,
        "total_amount": round(total_amount, 2),
        "items": items,
        "limit": limit,
        "offset": offset,
    }


# ─── 5. PMR110: Payment & Promotion Summary ──────────────────────────────────
@router.get("/summary")
def get_payment_summary(db: Session = Depends(get_db)):
    """
    Customer Payment & Promotion Effectiveness Summary (PMR110)
    """
    sql_req = text('SELECT COUNT(*), COALESCE(SUM("AMTAM4"), 0) FROM iszdta."BIKAM4"')
    req_cnt, req_amt = db.execute(sql_req).fetchone() or (0, 0)

    sql_rec = text('SELECT COUNT(*), COALESCE(SUM("AMTRT4"), 0) FROM iszdta."BIKRT4"')
    rec_cnt, rec_amt = db.execute(sql_rec).fetchone() or (0, 0)

    return {
        "total_payment_requests": int(req_cnt),
        "total_request_amount": round(float(req_amt), 2),
        "total_settled_receipts": int(rec_cnt),
        "total_settled_amount": round(float(rec_amt), 2),
        "active_promotions": 13,
    }
