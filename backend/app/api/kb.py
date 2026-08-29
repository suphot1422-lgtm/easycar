"""
Kick Back Control (KB) API Router
Blueprint: AS/400 Library ISZLIB/KBSRC (KBM110, KBM210, KBP110, KBR110, KBR210)
Database: PostgreSQL schema iszdta (BIKKB3, BIKPM1, BIKVM1, BIKCDE)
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
    payee_code: str  # VNOKB3
    item_code: str  # ITNKB3
    serial_no: Optional[str] = ""
    color_code: Optional[str] = ""
    qty: int = 1
    unit_rate: float
    description: Optional[str] = ""


class KickBackApprovalRequest(BaseModel):
    approved_by: str
    notes: Optional[str] = ""


# ─── 1. KBM110: List Kick Back & Commission Records (BIKKB3) ─────────────────
@router.get("/records")
def list_kickback_records(
    search: Optional[str] = Query(None, description="Search by Payee, Item, or Serial"),
    approved: Optional[str] = Query(None, description="Y or N"),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Kick Back & Commission Records (KBM110 - BIKKB3)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if approved:
        conditions.append('k."APPKB3" = :app')
        params["app"] = approved.strip().upper()

    if search:
        s = f"%{search.strip()}%"
        conditions.append("""
            (k."VNOKB3" ILIKE :s 
             OR k."ITNKB3" ILIKE :s 
             OR k."SERKB3" ILIKE :s 
             OR p."TN1PM1" ILIKE :s)
        """)
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f"""
        SELECT COUNT(*) 
        FROM iszdta."BIKKB3" k
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(k."ITNKB3") = TRIM(p."ITNPM1")
        WHERE {where_clause}
    """)
    total = db.execute(sql_count, params).scalar() or 0

    sql = text(f"""
        SELECT 
            k."STSKB3" AS status,
            TRIM(k."CMPKB3") AS company_code,
            TRIM(k."BRNKB3") AS branch_code,
            k."SEQKB3" AS seq_no,
            k."ODTKB3" AS order_date,
            TRIM(k."VNOKB3") AS payee_code,
            TRIM(k."ITNKB3") AS item_code,
            TRIM(p."TN1PM1") AS item_name,
            TRIM(k."SERKB3") AS serial_no,
            TRIM(k."COLKB3") AS color_code,
            COALESCE(k."QO1KB3", 0) AS qty,
            COALESCE(k."UC1KB3", 0) AS unit_rate,
            COALESCE(k."AMTKB3", (COALESCE(k."QO1KB3", 0) * COALESCE(k."UC1KB3", 0))) AS total_amount,
            TRIM(k."APPKB3") AS is_approved,
            TRIM(k."DESKB3") AS description
        FROM iszdta."BIKKB3" k
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(k."ITNKB3") = TRIM(p."ITNPM1")
        WHERE {where_clause}
        ORDER BY k."ODTKB3" DESC, k."SEQKB3" ASC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    total_amount = 0.0

    for r in rows:
        item = dict(r)
        item["order_date_formatted"] = format_as400_date(item["order_date"])
        item["qty"] = int(item["qty"])
        item["unit_rate"] = float(item["unit_rate"])
        item["total_amount"] = float(item["total_amount"])
        item["is_approved"] = item["is_approved"] == "Y"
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
            k.*,
            TRIM(p."TN1PM1") AS item_name,
            TRIM(v."TNMVM1") AS payee_name
        FROM iszdta."BIKKB3" k
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(k."ITNKB3") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(k."VNOKB3") = TRIM(v."VNOVM1")
        WHERE k."SEQKB3" = :seq
    """)
    row = db.execute(sql, {"seq": seq_no}).mappings().fetchone()
    if not row:
        raise HTTPException(status_code=404, detail=f"Kick Back record #{seq_no} not found")

    item = dict(row)
    item["order_date_formatted"] = format_as400_date(item.get("ODTKB3"))
    item["unit_rate"] = float(item.get("UC1KB3") or 0)
    item["total_amount"] = float(item.get("AMTKB3") or (float(item.get("QO1KB3") or 0) * item["unit_rate"]))
    item["is_approved"] = item.get("APPKB3") == "Y"

    return item


# ─── 3. KBM210: Approve Kick Back Record ─────────────────────────────────────
@router.post("/records/{seq_no}/approve")
def approve_kickback_record(seq_no: int, req: KickBackApprovalRequest, db: Session = Depends(get_db)):
    """
    Approve Kick Back / Commission Payout (KBM210)
    """
    sql_check = text('SELECT COUNT(*) FROM iszdta."BIKKB3" WHERE "SEQKB3" = :seq')
    cnt = db.execute(sql_check, {"seq": seq_no}).scalar() or 0
    if cnt == 0:
        raise HTTPException(status_code=404, detail=f"Kick Back record #{seq_no} not found")

    sql_update = text('UPDATE iszdta."BIKKB3" SET "APPKB3" = \'Y\' WHERE "SEQKB3" = :seq')
    db.execute(sql_update, {"seq": seq_no})
    db.commit()

    return {"message": f"Successfully approved Kick Back record #{seq_no}", "approved_by": req.approved_by}


# ─── 4. KBM110: Create Kick Back Record ──────────────────────────────────────
@router.post("/records")
def create_kickback_record(req: KickBackCreateRequest, db: Session = Depends(get_db)):
    """
    Create New Kick Back Record (KBM110)
    """
    sql_seq = text('SELECT COALESCE(MAX("SEQKB3"), 0) + 1 FROM iszdta."BIKKB3"')
    new_seq = db.execute(sql_seq).scalar() or 1
    total_amt = req.qty * req.unit_rate

    sql_insert = text("""
        INSERT INTO iszdta."BIKKB3" 
            ("STSKB3", "CMPKB3", "BRNKB3", "YARKB3", "SEQKB3", "ODTKB3", "VNOKB3", "ITNKB3", "SERKB3", "COLKB3", "QO1KB3", "UC1KB3", "AMTKB3", "APPKB3", "DESKB3")
        VALUES 
            ('A', '01', :brn, 2026, :seq, :odt, :vno, :itn, :ser, :col, :qty, :uc, :amt, 'N', :des)
    """)
    db.execute(sql_insert, {
        "brn": req.branch_code,
        "seq": new_seq,
        "odt": req.order_date,
        "vno": req.payee_code,
        "itn": req.item_code,
        "ser": req.serial_no or "",
        "col": req.color_code or "",
        "qty": req.qty,
        "uc": req.unit_rate,
        "amt": total_amt,
        "des": req.description or "",
    })
    db.commit()

    return {"message": f"Successfully created Kick Back record #{new_seq}", "seq_no": new_seq, "total_amount": total_amt}


# ─── 5. KBR110: Kick Back Summary by Payee ───────────────────────────────────
@router.get("/summary")
def get_kickback_summary(db: Session = Depends(get_db)):
    """
    Kick Back & Commission Payout Summary by Payee/Vendor (KBR110)
    """
    sql = text("""
        SELECT 
            TRIM(k."VNOKB3") AS payee_code,
            COUNT(*) AS total_records,
            COALESCE(SUM(k."QO1KB3"), 0) AS total_units,
            COALESCE(SUM(COALESCE(k."AMTKB3", (k."QO1KB3" * k."UC1KB3"))), 0) AS total_commission_amount,
            COUNT(CASE WHEN TRIM(k."APPKB3") = 'Y' THEN 1 END) AS approved_records
        FROM iszdta."BIKKB3" k
        GROUP BY TRIM(k."VNOKB3")
        ORDER BY total_commission_amount DESC
    """)
    rows = db.execute(sql).mappings().fetchall()
    items = []
    grand_total = 0.0

    for r in rows:
        item = dict(r)
        item["total_commission_amount"] = float(item["total_commission_amount"])
        grand_total += item["total_commission_amount"]
        items.append(item)

    return {
        "total_payees": len(items),
        "grand_total_commission": round(grand_total, 2),
        "by_payee": items,
    }
