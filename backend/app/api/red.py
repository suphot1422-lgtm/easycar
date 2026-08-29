"""
Red Plates Management (RED) API Router
Blueprint: AS/400 Library ISZLIB/REDSRC (RPM110, RPM210, RPM220, RPM230, RPR310)
Database: PostgreSQL schema iszdta (BIKRM1, BIKRM2, BIKRM3, BIKRT7)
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


class RedPlateCreateRequest(BaseModel):
    plate_prefix: str = "ก"
    plate_no: int
    province_code: str = "10"
    deposit_amount: float = 3000.0
    branch_code: str = "00"


class RedPlateBorrowRequest(BaseModel):
    customer_no: str
    customer_name: Optional[str] = ""
    sales_rep: str = "SALE01"
    deposit_amount: float = 3000.0
    borrow_date: int = 260115


class RedPlateReturnRequest(BaseModel):
    return_date: int = 260120
    refund_deposit: bool = True
    notes: Optional[str] = "Normal Return"


# ─── 1. RPM110: List Red Plates Master (BIKRM1) ──────────────────────────────
@router.get("/plates")
def list_red_plates(
    search: Optional[str] = Query(None, description="Search by Plate Prefix or Number"),
    available_only: Optional[bool] = Query(None),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Red Plates Inventory & Availability (RPM110 - BIKRM1)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if available_only is True:
        conditions.append('r."AVLRM1" = \'Y\'')
    elif available_only is False:
        conditions.append('r."AVLRM1" = \'N\'')

    if search:
        s = f"%{search.strip()}%"
        conditions.append('(TRIM(r."REGRM1") ILIKE :s OR CAST(r."RGNRM1" AS TEXT) ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f'SELECT COUNT(*) FROM iszdta."BIKRM1" r WHERE {where_clause}')
    total = db.execute(sql_count, params).scalar() or 0

    sql = text(f"""
        SELECT 
            r."STSRM1" AS status,
            TRIM(r."CMPRM1") AS company_code,
            TRIM(r."BRNRM1") AS branch_code,
            TRIM(r."DEPRM1") AS department,
            TRIM(r."WHSRM1") AS warehouse,
            TRIM(r."REGRM1") AS plate_prefix,
            r."RGNRM1" AS plate_no,
            TRIM(r."PRVRM1") AS province_code,
            r."PDTRM1" AS purchase_date,
            COALESCE(r."PATRM1", 3000) AS deposit_amount,
            r."AVLRM1" AS available_flag,
            TRIM(r."NARRM1") AS remarks
        FROM iszdta."BIKRM1" r
        WHERE {where_clause}
        ORDER BY r."REGRM1" ASC, r."RGNRM1" ASC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    total_deposit = 0.0

    for r in rows:
        item = dict(r)
        item["plate_no"] = int(item["plate_no"])
        item["deposit_amount"] = float(item["deposit_amount"])
        item["full_plate_number"] = f"{item['plate_prefix']}-{item['plate_no']}"
        item["purchase_date_formatted"] = format_as400_date(item.get("purchase_date"))
        item["is_available"] = (item["available_flag"] == "Y")
        total_deposit += item["deposit_amount"]
        items.append(item)

    return {
        "total": total,
        "total_deposit_value": round(total_deposit, 2),
        "items": items,
        "limit": limit,
        "offset": offset,
    }


# ─── 2. RPM110: Register New Red Plate ───────────────────────────────────────
@router.post("/plates")
def register_red_plate(req: RedPlateCreateRequest, db: Session = Depends(get_db)):
    """
    Register New Red Plate into Master Inventory (RPM110)
    """
    sql_check = text('SELECT COUNT(*) FROM iszdta."BIKRM1" WHERE "REGRM1" = :pfx AND "RGNRM1" = :num')
    cnt = db.execute(sql_check, {"pfx": req.plate_prefix, "num": req.plate_no}).scalar() or 0
    if cnt > 0:
        raise HTTPException(status_code=400, detail=f"Red Plate {req.plate_prefix}-{req.plate_no} already exists")

    sql_insert = text("""
        INSERT INTO iszdta."BIKRM1" 
            ("STSRM1", "CMPRM1", "BRNRM1", "DEPRM1", "WHSRM1", "REGRM1", "RGNRM1", "PRVRM1", "PDTRM1", "PATRM1", "AVLRM1")
        VALUES 
            ('A', '01', :brn, 'SAL', 'W01', :pfx, :num, :prv, 260115, :dep, 'Y')
    """)
    db.execute(sql_insert, {
        "brn": req.branch_code,
        "pfx": req.plate_prefix[:1],
        "num": req.plate_no,
        "prv": req.province_code[:2],
        "dep": req.deposit_amount,
    })
    db.commit()

    return {"message": f"Successfully registered Red Plate {req.plate_prefix}-{req.plate_no}", "plate_number": f"{req.plate_prefix}-{req.plate_no}"}


# ─── 3. RPM210: Borrow / Issue Red Plate ─────────────────────────────────────
@router.post("/plates/{plate_id}/borrow")
def borrow_red_plate(plate_id: str, req: RedPlateBorrowRequest, db: Session = Depends(get_db)):
    """
    Issue Red Plate to Customer with Deposit (RPM210)
    """
    parts = plate_id.split("-")
    pfx = parts[0] if len(parts) > 1 else "ก"
    pnum = int(parts[1] if len(parts) > 1 else plate_id)

    sql_check = text('SELECT "AVLRM1" FROM iszdta."BIKRM1" WHERE "REGRM1" = :pfx AND "RGNRM1" = :num')
    avl = db.execute(sql_check, {"pfx": pfx, "num": pnum}).scalar()
    if avl is None:
        raise HTTPException(status_code=404, detail=f"Red Plate {plate_id} not found")
    if avl == "N":
        raise HTTPException(status_code=400, detail=f"Red Plate {plate_id} is already borrowed/in-use")

    sql_update = text('UPDATE iszdta."BIKRM1" SET "AVLRM1" = \'N\' WHERE "REGRM1" = :pfx AND "RGNRM1" = :num')
    db.execute(sql_update, {"pfx": pfx, "num": pnum})

    sql_log = text("""
        INSERT INTO iszdta."BIKRM2" 
            ("STSRM2", "YARRM2", "CMPRM2", "BRNRM2", "REGRM2", "RGNRM2", "PRVRM2", "IDTRM2", "MOVRM2", "DEPRM2", "DESRM2")
        VALUES 
            ('A', 2026, '01', '00', :pfx, :num, '10', :dt, 'I', 'SAL', :cno)
    """)
    db.execute(sql_log, {"pfx": pfx, "num": pnum, "dt": req.borrow_date, "cno": req.customer_no[:30]})
    db.commit()

    return {
        "message": f"Successfully issued Red Plate {plate_id} to customer {req.customer_no}",
        "plate_id": plate_id,
        "deposit_collected": req.deposit_amount,
        "borrowed_at": datetime.now().isoformat(),
    }


# ─── 4. RPM220: Return Red Plate & Settle Deposit ────────────────────────────
@router.post("/plates/{plate_id}/return")
def return_red_plate(plate_id: str, req: RedPlateReturnRequest, db: Session = Depends(get_db)):
    """
    Return Red Plate to Inventory and Refund Deposit (RPM220)
    """
    parts = plate_id.split("-")
    pfx = parts[0] if len(parts) > 1 else "ก"
    pnum = int(parts[1] if len(parts) > 1 else plate_id)

    sql_update = text('UPDATE iszdta."BIKRM1" SET "AVLRM1" = \'Y\' WHERE "REGRM1" = :pfx AND "RGNRM1" = :num')
    db.execute(sql_update, {"pfx": pfx, "num": pnum})

    sql_log = text("""
        INSERT INTO iszdta."BIKRM2" 
            ("STSRM2", "YARRM2", "CMPRM2", "BRNRM2", "REGRM2", "RGNRM2", "PRVRM2", "IDTRM2", "MOVRM2", "DEPRM2", "DESRM2")
        VALUES 
            ('A', 2026, '01', '00', :pfx, :num, '10', :dt, 'R', 'SAL', 'RETURNED')
    """)
    db.execute(sql_log, {"pfx": pfx, "num": pnum, "dt": req.return_date})
    db.commit()

    return {
        "message": f"Successfully returned Red Plate {plate_id} into inventory",
        "plate_id": plate_id,
        "deposit_refunded": req.refund_deposit,
        "returned_at": datetime.now().isoformat(),
    }


# ─── 5. BIKRM2: Red Plate Movement History ───────────────────────────────────
@router.get("/transactions")
def list_red_plate_transactions(
    limit: int = Query(100, ge=1, le=500),
    db: Session = Depends(get_db),
):
    """
    List Red Plate Borrow & Return Movement Transactions (BIKRM2)
    """
    sql = text("""
        SELECT 
            m2."STSRM2" AS status,
            m2."YARRM2" AS fiscal_year,
            TRIM(m2."CMPRM2") AS company_code,
            TRIM(m2."BRNRM2") AS branch_code,
            TRIM(m2."REGRM2") AS plate_prefix,
            m2."RGNRM2" AS plate_no,
            m2."IDTRM2" AS trans_date,
            m2."MOVRM2" AS movement_type,
            TRIM(m2."DESRM2") AS customer_ref
        FROM iszdta."BIKRM2" m2
        ORDER BY m2."IDTRM2" DESC
        LIMIT :limit
    """)
    rows = db.execute(sql, {"limit": limit}).mappings().fetchall()
    items = []

    for r in rows:
        item = dict(r)
        item["full_plate_number"] = f"{item['plate_prefix']}-{int(item['plate_no'])}"
        item["trans_date_formatted"] = format_as400_date(item.get("trans_date"))
        item["movement_name"] = "เบิก/ยืม (Issue)" if item["movement_type"] == "I" else "รับคืน (Return)"
        items.append(item)

    return {"total": len(items), "items": items}


# ─── 6. RPR310: Red Plate Status & Deposit Summary ───────────────────────────
@router.get("/summary")
def get_red_plate_summary(db: Session = Depends(get_db)):
    """
    Red Plate Stock Status and Deposit Summary (RPR310)
    """
    sql = text("""
        SELECT 
            COUNT(*) AS total_plates,
            COUNT(CASE WHEN "AVLRM1" = 'Y' THEN 1 END) AS available_plates,
            COUNT(CASE WHEN "AVLRM1" = 'N' THEN 1 END) AS borrowed_plates,
            COALESCE(SUM("PATRM1"), 0) AS total_deposit_value,
            COALESCE(SUM(CASE WHEN "AVLRM1" = 'N' THEN "PATRM1" ELSE 0 END), 0) AS held_deposit_value
        FROM iszdta."BIKRM1"
    """)
    row = db.execute(sql).mappings().fetchone()

    return {
        "total_plates": int(row["total_plates"] if row else 0),
        "available_plates": int(row["available_plates"] if row else 0),
        "borrowed_plates": int(row["borrowed_plates"] if row else 0),
        "total_deposit_value": round(float(row["total_deposit_value"] if row else 0), 2),
        "held_deposit_value": round(float(row["held_deposit_value"] if row else 0), 2),
    }
