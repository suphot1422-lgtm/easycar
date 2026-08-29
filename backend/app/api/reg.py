"""
Vehicle Registration & Road Tax (REG) API Router
Blueprint: AS/400 Library ISZLIB/REGSRC (RGM110, RGM210, RGM220, RGM260, RGR310)
Database: PostgreSQL schema iszdta (BIKAM7, BIKAM6, BIKEXP, BIKCM1)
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


class RegistrationCreateRequest(BaseModel):
    customer_no: str
    plate_no: str
    doc_date: int = 260115  # YYMMDD
    road_tax_amount: float = 1800.0
    compulsory_ins_amount: float = 645.21
    reg_fee_amount: float = 1200.0
    province_code: str = "10"
    branch_code: str = "00"


# ─── 1. RGM210: List Registrations & Road Tax Records (BIKAM7) ───────────────
@router.get("/registrations")
def list_registrations(
    search: Optional[str] = Query(None, description="Search by Doc No, Customer, or Plate"),
    status: Optional[str] = Query(None, description="A or C"),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Vehicle Registrations & Road Tax Records (RGM210 - BIKAM7 + BIKCM1)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if status:
        conditions.append('a7."STSAM7" = :st')
        params["st"] = status.strip().upper()

    if search:
        s = f"%{search.strip()}%"
        conditions.append("""
            (CAST(a7."DNOAM7" AS TEXT) ILIKE :s 
             OR TRIM(a7."CNOAM7") ILIKE :s 
             OR TRIM(c."TNMCM1") ILIKE :s 
             OR TRIM(a7."RNOAM7") ILIKE :s)
        """)
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f"""
        SELECT COUNT(*) 
        FROM iszdta."BIKAM7" a7
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(a7."CNOAM7") = TRIM(c."CNOCM1")
        WHERE {where_clause}
    """)
    total = db.execute(sql_count, params).scalar() or 0

    sql = text(f"""
        SELECT 
            a7."STSAM7" AS status,
            a7."YARAM7" AS fiscal_year,
            TRIM(a7."CNOAM7") AS customer_no,
            TRIM(c."TNMCM1") AS customer_name,
            TRIM(a7."CMPAM7") AS company_code,
            TRIM(a7."BRNAM7") AS branch_code,
            TRIM(a7."DCDAM7") AS doc_code,
            a7."DNOAM7" AS doc_no,
            a7."SEQAM7" AS seq_no,
            a7."IDTAM7" AS doc_date,
            TRIM(a7."RNOAM7") AS plate_no,
            TRIM(a7."PRVAM7") AS province_code,
            COALESCE(a7."ARSAM7", 0) AS road_tax_amount,
            COALESCE(a7."ARGAM7", 0) AS reg_fee_amount,
            COALESCE(a7."ARAAM7", (COALESCE(a7."ARSAM7", 0) + COALESCE(a7."ARGAM7", 0))) AS total_fee_amount
        FROM iszdta."BIKAM7" a7
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(a7."CNOAM7") = TRIM(c."CNOCM1")
        WHERE {where_clause}
        ORDER BY a7."IDTAM7" DESC, a7."DNOAM7" DESC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    total_fee = 0.0

    for r in rows:
        item = dict(r)
        item["doc_date_formatted"] = format_as400_date(item.get("doc_date"))
        item["road_tax_amount"] = float(item["road_tax_amount"])
        item["reg_fee_amount"] = float(item["reg_fee_amount"])
        item["total_fee_amount"] = float(item["total_fee_amount"])
        item["customer_name"] = item.get("customer_name") or f"Customer {item['customer_no']}"
        total_fee += item["total_fee_amount"]
        items.append(item)

    return {
        "total": total,
        "total_fee_value": round(total_fee, 2),
        "items": items,
        "limit": limit,
        "offset": offset,
    }


# ─── 2. RGM210: Create Registration & Road Tax Job ──────────────────────────
@router.post("/registrations")
def create_registration(req: RegistrationCreateRequest, db: Session = Depends(get_db)):
    """
    Record New Vehicle Registration / Road Tax Job (RGM210)
    """
    sql_seq = text('SELECT COALESCE(MAX("DNOAM7"), 0) + 1 FROM iszdta."BIKAM7"')
    new_doc = db.execute(sql_seq).scalar() or 1
    total_fee = req.road_tax_amount + req.compulsory_ins_amount + req.reg_fee_amount

    sql_insert = text("""
        INSERT INTO iszdta."BIKAM7" 
            ("STSAM7", "YARAM7", "CMPAM7", "BRNAM7", "DCDAM7", "DNOAM7", "SEQAM7", "IDTAM7", "CNOAM7", "RNOAM7", "PRVAM7", "ARSAM7", "ARGAM7", "ARAAM7")
        VALUES 
            ('A', 2026, '01', :brn, 'RG', :dno, 1, :dt, :cno, :rno, :prv, :ars, :arg, :ara)
    """)
    db.execute(sql_insert, {
        "brn": req.branch_code,
        "dno": new_doc,
        "dt": req.doc_date,
        "cno": req.customer_no.strip(),
        "rno": req.plate_no.strip(),
        "prv": req.province_code[:2],
        "ars": req.road_tax_amount,
        "arg": req.reg_fee_amount,
        "ara": total_fee,
    })
    db.commit()

    return {"message": f"Successfully created Registration Job #{new_doc}", "doc_no": new_doc, "total_fee": total_fee}


# ─── 3. RGM220: Complete Registration & Settle ──────────────────────────────
@router.post("/registrations/{doc_no}/complete")
def complete_registration(doc_no: int, db: Session = Depends(get_db)):
    """
    Complete Registration & Settle Job (RGM220)
    """
    sql_check = text('SELECT COUNT(*) FROM iszdta."BIKAM7" WHERE "DNOAM7" = :dno')
    cnt = db.execute(sql_check, {"dno": doc_no}).scalar() or 0
    if cnt == 0:
        raise HTTPException(status_code=404, detail=f"Registration Job #{doc_no} not found")

    sql_update = text('UPDATE iszdta."BIKAM7" SET "STSAM7" = \'C\' WHERE "DNOAM7" = :dno')
    db.execute(sql_update, {"dno": doc_no})
    db.commit()

    return {
        "message": f"Successfully completed Registration Job #{doc_no}",
        "doc_no": doc_no,
        "completed_at": datetime.now().isoformat(),
    }


# ─── 4. BIKEXP: List Registration Fee Breakdown ─────────────────────────────
@router.get("/expenses")
def list_registration_expenses(
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    """
    List Registration Fee & Expense Breakdown (BIKEXP)
    """
    sql = text("""
        SELECT 
            e."STSEXP" AS status,
            e."YAREXP" AS fiscal_year,
            TRIM(e."CMPEXP") AS company_code,
            TRIM(e."BRNEXP") AS branch_code,
            TRIM(e."DCDEXP") AS doc_code,
            e."ORDEXP" AS order_no,
            e."SEQEXP" AS seq_no,
            TRIM(e."CDCEXP") AS expense_code,
            COALESCE(e."AMTEXP", 0) AS expense_amount,
            TRIM(e."DCREXP") AS description
        FROM iszdta."BIKEXP" e
        ORDER BY e."ORDEXP" DESC, e."SEQEXP" ASC
        LIMIT :limit
    """)
    rows = db.execute(sql, {"limit": limit}).mappings().fetchall()
    items = []

    for r in rows:
        item = dict(r)
        item["expense_amount"] = float(item["expense_amount"])
        items.append(item)

    return {"total": len(items), "items": items}


# ─── 5. RGR310: Registration & Tax Overview Summary ──────────────────────────
@router.get("/summary")
def get_registration_summary(db: Session = Depends(get_db)):
    """
    Registration Status and Road Tax Overview (RGR310)
    """
    sql = text("""
        SELECT 
            COUNT(*) AS total_jobs,
            COUNT(CASE WHEN "STSAM7" = 'C' THEN 1 END) AS completed_jobs,
            COUNT(CASE WHEN "STSAM7" = 'A' THEN 1 END) AS pending_jobs,
            COALESCE(SUM("ARAAM7"), 0) AS total_fees,
            COALESCE(SUM("ARSAM7"), 0) AS total_road_tax
        FROM iszdta."BIKAM7"
    """)
    row = db.execute(sql).mappings().fetchone()

    return {
        "total_jobs": int(row["total_jobs"] if row else 0),
        "completed_jobs": int(row["completed_jobs"] if row else 0),
        "pending_jobs": int(row["pending_jobs"] if row else 0),
        "total_fees": round(float(row["total_fees"] if row else 0), 2),
        "total_road_tax": round(float(row["total_road_tax"] if row else 0), 2),
    }
