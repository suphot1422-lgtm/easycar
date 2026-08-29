"""
Kick Back Control (KB) API Router
Blueprint: AS/400 Library ISZLIB/KBSRC (KBM110, KBM210, KBP110, KBR110, KBR210)
Database: PostgreSQL schema iszdta (BIKAM6, BIKPM1, BIKVM1, BIKCDE)
"""
from typing import Any, Dict, List, Optional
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


class KickBackCreateRequest(BaseModel):
    branch_code: str = "00"
    order_date: int  # YYMMDD
    payee_code: str
    item_code: str
    serial_no: Optional[str] = ""
    color_code: Optional[str] = ""
    qty: int = 1
    unit_rate: float
    description: Optional[str] = ""


class KickBackApprovalRequest(BaseModel):
    approved_by: str
    notes: Optional[str] = ""


# ─── 1. KBM110: List Kick Back & Commission Records (BIKAM6) ─────────────────
@router.get("/records")
def list_kickback_records(
    search: Optional[str] = Query(None, description="Search by Payee, Item, or Doc No"),
    approved: Optional[str] = Query(None, description="Y or N"),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Kick Back & Commission Records (KBM110 - BIKAM6)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if approved:
        conditions.append('k."STSAM6" = :app')
        params["app"] = approved.strip().upper()

    if search:
        s = f"%{search.strip()}%"
        conditions.append("""
            (k."CNOAM6" ILIKE :s 
             OR k."DCDAM6" ILIKE :s 
             OR CAST(k."DNOAM6" AS TEXT) ILIKE :s 
             OR p."TN1PM1" ILIKE :s)
        """)
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f"""
        SELECT COUNT(*) 
        FROM iszdta."BIKAM6" k
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(k."DCDAM6") = TRIM(p."ITNPM1")
        WHERE {where_clause}
    """)
    total = db.execute(sql_count, params).scalar() or 0

    sql = text(f"""
        SELECT 
            k."STSAM6" AS status,
            TRIM(k."CMPAM6") AS company_code,
            TRIM(k."BRNAM6") AS branch_code,
            k."SEQAM6" AS seq_no,
            k."IDTAM6" AS order_date,
            TRIM(k."CNOAM6") AS payee_code,
            TRIM(k."DCDAM6") AS item_code,
            TRIM(p."TN1PM1") AS item_name,
            CAST(k."DNOAM6" AS TEXT) AS serial_no,
            TRIM(k."DEPAM6") AS color_code,
            COALESCE(k."SEQAM6", 1) AS qty,
            COALESCE(k."ARSAM6", 0) AS unit_rate,
            COALESCE(k."ABLAM6", COALESCE(k."ARSAM6", 0)) AS total_amount,
            TRIM(k."STSAM6") AS is_approved,
            TRIM(k."RCDAM6") AS description
        FROM iszdta."BIKAM6" k
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(k."DCDAM6") = TRIM(p."ITNPM1")
        WHERE {where_clause}
        ORDER BY k."IDTAM6" DESC, k."SEQAM6" ASC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    total_amount = 0.0

    for r in rows:
        item = dict(r)
        item["order_date_formatted"] = format_as400_date(item["order_date"])
        item["qty"] = int(item["qty"]) if item["qty"] is not None else 1
        item["unit_rate"] = float(item["unit_rate"]) if item["unit_rate"] is not None else 0.0
        item["total_amount"] = float(item["total_amount"]) if item["total_amount"] is not None else 0.0
        item["is_approved"] = item["is_approved"] == "A" or item["is_approved"] == "Y"
        total_amount += item["total_amount"]
        items.append(item)

    return {
        "total": total,
        "total_amount": round(total_amount, 2),
        "items": items,
        "limit": limit,
        "offset": offset,
    }


# ─── 2. KBM110: Single Kick Back Details ─────────────────────────────────────
@router.get("/records/{seq_no}")
def get_kickback_details(seq_no: int, db: Session = Depends(get_db)):
    """
    Get Single Kick Back Record Details (KBM110)
    """
    sql = text("""
        SELECT 
            k."STSAM6" AS status,
            TRIM(k."CMPAM6") AS company_code,
            TRIM(k."BRNAM6") AS branch_code,
            k."SEQAM6" AS seq_no,
            k."IDTAM6" AS order_date,
            TRIM(k."CNOAM6") AS payee_code,
            TRIM(k."DCDAM6") AS item_code,
            TRIM(p."TN1PM1") AS item_name,
            CAST(k."DNOAM6" AS TEXT) AS serial_no,
            TRIM(k."DEPAM6") AS color_code,
            COALESCE(k."SEQAM6", 1) AS qty,
            COALESCE(k."ARSAM6", 0) AS unit_rate,
            COALESCE(k."ABLAM6", COALESCE(k."ARSAM6", 0)) AS total_amount,
            TRIM(k."STSAM6") AS is_approved,
            TRIM(k."RCDAM6") AS description
        FROM iszdta."BIKAM6" k
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(k."DCDAM6") = TRIM(p."ITNPM1")
        WHERE k."SEQAM6" = :seq
    """)
    row = db.execute(sql, {"seq": seq_no}).mappings().first()
    if not row:
        raise HTTPException(status_code=404, detail=f"Kick Back record {seq_no} not found")

    it = dict(row)
    it["order_date_formatted"] = format_as400_date(it["order_date"])
    it["qty"] = int(it["qty"]) if it["qty"] is not None else 1
    it["unit_rate"] = float(it["unit_rate"]) if it["unit_rate"] is not None else 0.0
    it["total_amount"] = float(it["total_amount"]) if it["total_amount"] is not None else 0.0
    it["is_approved"] = it["is_approved"] == "A" or it["is_approved"] == "Y"

    return it


# ─── 3. KBM210: Create Kick Back Record ─────────────────────────────────────
@router.post("/records")
def create_kickback_record(req: KickBackCreateRequest, db: Session = Depends(get_db)):
    """
    Create New Kick Back Record (KBM210)
    """
    sql_max = text('SELECT COALESCE(MAX("SEQAM6"), 0) FROM iszdta."BIKAM6"')
    next_seq = (db.execute(sql_max).scalar() or 0) + 1
    total_amt = req.qty * req.unit_rate

    sql_insert = text("""
        INSERT INTO iszdta."BIKAM6" (
            "STSAM6", "CMPAM6", "BRNAM6", "SEQAM6", "IDTAM6", 
            "CNOAM6", "DCDAM6", "DNOAM6", "DEPAM6", "ARSAM6", "ABLAM6"
        ) VALUES (
            'A', '99', :brn, :seq, :odt, :payee, :item, 0, :color, :rate, :amt
        )
    """)
    db.execute(sql_insert, {
        "brn": req.branch_code,
        "seq": next_seq,
        "odt": req.order_date,
        "payee": req.payee_code,
        "item": req.item_code,
        "color": req.color_code,
        "rate": req.unit_rate,
        "amt": total_amt,
    })
    db.commit()

    return {"message": f"Successfully created Kick Back record #{next_seq}", "seq_no": next_seq}


# ─── 4. KBP110: Approve Kick Back ───────────────────────────────────────────
@router.post("/records/{seq_no}/approve")
def approve_kickback(seq_no: int, req: KickBackApprovalRequest, db: Session = Depends(get_db)):
    """
    Approve Kick Back Record (KBP110)
    """
    sql_check = text('SELECT COUNT(*) FROM iszdta."BIKAM6" WHERE "SEQAM6" = :seq')
    cnt = db.execute(sql_check, {"seq": seq_no}).scalar() or 0
    if cnt == 0:
        raise HTTPException(status_code=404, detail=f"Kick Back record {seq_no} not found")

    sql_update = text('UPDATE iszdta."BIKAM6" SET "STSAM6" = \'A\' WHERE "SEQAM6" = :seq')
    db.execute(sql_update, {"seq": seq_no})
    db.commit()

    return {"message": f"Successfully approved Kick Back record #{seq_no}", "approved_by": req.approved_by}


# ─── 5. KBR110 / KBR210: Summary by Partner ─────────────────────────────────
@router.get("/summary")
def get_kickback_summary(db: Session = Depends(get_db)):
    """
    Summary of Kick Backs by Partner / Payee (KBR110)
    """
    sql = text("""
        SELECT 
            TRIM(k."CNOAM6") AS payee_code,
            COUNT(*) AS record_count,
            COALESCE(SUM(k."ABLAM6"), 0) AS total_rebate_amount
        FROM iszdta."BIKAM6" k
        GROUP BY TRIM(k."CNOAM6")
        ORDER BY total_rebate_amount DESC
        LIMIT 20
    """)
    rows = db.execute(sql).mappings().fetchall()

    return {
        "summary": [
            {
                "payee_code": r["payee_code"],
                "record_count": int(r["record_count"]),
                "total_rebate_amount": float(r["total_rebate_amount"]),
            }
            for r in rows
        ]
    }
