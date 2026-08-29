"""
Car Sales (CAR) API Router
Blueprint: AS/400 Library ISZLIB/CARSRC (CRM110, CRM120, CRM130, CRM140, CRM200, CRM210, CRM220, CRM280)
Database: PostgreSQL schema iszdta (BIKOM5, BIKRT4, BIKAM4, BIKAM5, BIKIM1, BIKMAS, BIKCM1, BIKCDE, BIKSTY)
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


# ─── Pydantic Models ─────────────────────────────────────────────────────────
class ApprovalRequest(BaseModel):
    approved_by: str
    is_override: bool = False
    notes: Optional[str] = None


class FinanceCalcRequest(BaseModel):
    car_price: float
    down_payment: float
    interest_rate: float  # e.g. 2.5%
    terms_months: int     # e.g. 48, 60, 72, 84


# ─── 1. CRM110: List Car Sales Requests / Quotations (BIKOM5 + BIKCM1) ───────
@router.get("/orders")
def list_car_orders(
    search: Optional[str] = Query(None, description="Search by Order No, Customer, Model, Chassis"),
    status: Optional[str] = Query(None, description="Filter by Approval Status (Y/N/P)"),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Car Sales Requests / Orders (CRM110)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if search:
        s = f"%{search.strip()}%"
        conditions.append("""
            (CAST(o."ORDOM5" AS TEXT) ILIKE :s 
             OR o."CNOOM5" ILIKE :s 
             OR o."PRDOM5" ILIKE :s 
             OR o."SEROM5" ILIKE :s 
             OR c."TNMCM1" ILIKE :s)
        """)
        params["s"] = s

    if status:
        if status.upper() == "Y":
            conditions.append('o."APPOM5" = \'Y\'')
        elif status.upper() == "N":
            conditions.append('(o."APPOM5" IS NULL OR o."APPOM5" != \'Y\')')

    where_clause = " AND ".join(conditions)

    sql_count = text(f"""
        SELECT COUNT(*) 
        FROM iszdta."BIKOM5" o
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(o."CNOOM5") = TRIM(c."CNOCM1")
        WHERE {where_clause}
    """)
    total = db.execute(sql_count, params).scalar() or 0

    sql = text(f"""
        SELECT 
            o."STSOM5" AS status,
            o."ORDOM5" AS order_no,
            o."ODTOM5" AS order_date,
            TRIM(o."CMPOM5") AS company_code,
            TRIM(o."BRNOM5") AS branch_code,
            TRIM(o."DEPOM5") AS department_code,
            TRIM(o."CNOOM5") AS customer_code,
            TRIM(c."TNMCM1") AS customer_name,
            TRIM(o."PRDOM5") AS model_code,
            TRIM(o."COLOM5") AS color_code,
            TRIM(o."SEROM5") AS chassis_no,
            COALESCE(o."UP1OM5", 0) AS unit_price,
            COALESCE(o."NETOM5", 0) AS net_amount,
            COALESCE(o."TAXOM5", 0) AS tax_amount,
            COALESCE(o."DWTOM5", 0) AS down_payment,
            TRIM(o."FCDOM5") AS finance_code,
            COALESCE(o."NLEOM5", 0) AS terms_months,
            COALESCE(o."RATOM5", 0) AS interest_rate,
            COALESCE(o."PMMOM5", 0) AS monthly_payment,
            TRIM(o."APPOM5") AS is_approved,
            o."APDOM5" AS approved_date,
            o."SMNOM5" AS salesman_code
        FROM iszdta."BIKOM5" o
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(o."CNOOM5") = TRIM(c."CNOCM1")
        WHERE {where_clause}
        ORDER BY o."ODTOM5" DESC, o."ORDOM5" DESC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []

    for r in rows:
        item = dict(r)
        item["order_date_formatted"] = format_as400_date(item["order_date"])
        item["approved_date_formatted"] = format_as400_date(item["approved_date"])
        item["unit_price"] = float(item["unit_price"])
        item["net_amount"] = float(item["net_amount"])
        item["tax_amount"] = float(item["tax_amount"])
        item["down_payment"] = float(item["down_payment"])
        item["monthly_payment"] = float(item["monthly_payment"])
        item["interest_rate"] = float(item["interest_rate"])
        item["terms_months"] = int(item["terms_months"])
        item["is_approved"] = item["is_approved"] == "Y"
        items.append(item)

    return {
        "total": total,
        "items": items,
        "limit": limit,
        "offset": offset,
    }


# ─── 2. CRM110: Single Order Details ─────────────────────────────────────────
@router.get("/orders/{order_no}")
def get_car_order_details(order_no: int, db: Session = Depends(get_db)):
    """
    Get detailed car sales order (CRM110)
    """
    sql = text("""
        SELECT 
            o.*,
            TRIM(c."TNMCM1") AS customer_name,
            TRIM(c."TA1CM1") AS customer_address1,
            TRIM(c."TA2CM1") AS customer_address2
        FROM iszdta."BIKOM5" o
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(o."CNOOM5") = TRIM(c."CNOCM1")
        WHERE o."ORDOM5" = :ord
        LIMIT 1
    """)
    row = db.execute(sql, {"ord": order_no}).mappings().fetchone()
    if not row:
        raise HTTPException(status_code=404, detail=f"Car Order {order_no} not found")

    data = dict(row)
    data["order_date_formatted"] = format_as400_date(data.get("ODTOM5"))
    data["approved_date_formatted"] = format_as400_date(data.get("APDOM5"))
    data["unit_price"] = float(data.get("UP1OM5") or 0)
    data["net_amount"] = float(data.get("NETOM5") or 0)
    data["down_payment"] = float(data.get("DWTOM5") or 0)
    data["monthly_payment"] = float(data.get("PMMOM5") or 0)

    # Get deposit receipts linked to this customer
    cno = data.get("CNOOM5", "").strip()
    if cno:
        dep_sql = text("""
            SELECT 
                "RDNRT4" AS deposit_doc_no,
                "RDTRT4" AS deposit_date,
                COALESCE("AMTRT4", 0) AS deposit_amount,
                TRIM("BAKRT4") AS bank_code,
                TRIM("NOTRT4") AS cheque_no
            FROM iszdta."BIKRT4"
            WHERE TRIM("CNORT4") = :cno
            ORDER BY "RDTRT4" DESC
        """)
        dep_rows = db.execute(dep_sql, {"cno": cno}).mappings().fetchall()
        data["deposit_history"] = [
            {
                "deposit_doc_no": d["deposit_doc_no"],
                "deposit_date_formatted": format_as400_date(d["deposit_date"]),
                "deposit_amount": float(d["deposit_amount"]),
                "bank_code": d["bank_code"],
                "cheque_no": d["cheque_no"],
            }
            for d in dep_rows
        ]
    else:
        data["deposit_history"] = []

    return data


# ─── 3. CRM130 / CRM280: Approve Car Sales Order ─────────────────────────────
@router.post("/orders/{order_no}/approve")
def approve_car_order(order_no: int, req: ApprovalRequest, db: Session = Depends(get_db)):
    """
    Approve Car Sales Order (CRM130 standard / CRM280 override)
    """
    sql_check = text('SELECT COUNT(*) FROM iszdta."BIKOM5" WHERE "ORDOM5" = :ord')
    cnt = db.execute(sql_check, {"ord": order_no}).scalar() or 0
    if cnt == 0:
        raise HTTPException(status_code=404, detail=f"Car Order {order_no} not found")

    import datetime
    today_int = int(datetime.datetime.now().strftime("%y%m%d"))

    sql_update = text("""
        UPDATE iszdta."BIKOM5"
        SET "APPOM5" = 'Y',
            "APDOM5" = :today,
            "USROM5" = :user
        WHERE "ORDOM5" = :ord
    """)
    db.execute(sql_update, {"ord": order_no, "today": today_int, "user": req.approved_by})
    db.commit()

    return {
        "message": f"Successfully approved Car Order {order_no}",
        "order_no": order_no,
        "approved_by": req.approved_by,
        "is_override": req.is_override,
    }


# ─── 4. CRM120: List Car Deposit Receipts (BIKRT4) ───────────────────────────
@router.get("/deposits")
def list_car_deposits(
    search: Optional[str] = Query(None, description="Search by Doc No, Customer, Cheque"),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Car Deposits & Advance Payments (CRM120 - BIKRT4)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if search:
        s = f"%{search.strip()}%"
        conditions.append("""
            (CAST(r."RDNRT4" AS TEXT) ILIKE :s 
             OR r."CNORT4" ILIKE :s 
             OR r."NOTRT4" ILIKE :s 
             OR c."TNMCM1" ILIKE :s)
        """)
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
            r."RDNRT4" AS deposit_doc_no,
            r."RDTRT4" AS deposit_date,
            TRIM(r."CNORT4") AS customer_code,
            TRIM(c."TNMCM1") AS customer_name,
            TRIM(r."PTPRT4") AS payment_type,
            TRIM(r."BAKRT4") AS bank_code,
            TRIM(r."NOTRT4") AS cheque_no,
            r."DDTRT4" AS due_date,
            COALESCE(r."AMTRT4", 0) AS deposit_amount,
            TRIM(r."NARRT4") AS narration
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
        item["deposit_date_formatted"] = format_as400_date(item["deposit_date"])
        item["due_date_formatted"] = format_as400_date(item["due_date"])
        item["deposit_amount"] = float(item["deposit_amount"])
        total_amount += item["deposit_amount"]
        items.append(item)

    return {
        "total": total,
        "total_amount": round(total_amount, 2),
        "items": items,
        "limit": limit,
        "offset": offset,
    }


# ─── 5. Vehicle Stock & Inventory (BIKIM1) ───────────────────────────────────
@router.get("/inventory")
def list_vehicle_inventory(
    search: Optional[str] = Query(None, description="Search by Model, Color, Chassis No"),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Vehicle Stock Inventory (BIKIM1)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if search:
        s = f"%{search.strip()}%"
        conditions.append('(TRIM("ITNIM1") ILIKE :s OR TRIM("COLIM1") ILIKE :s OR TRIM("SERIM1") ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f'SELECT COUNT(*) FROM iszdta."BIKIM1" WHERE {where_clause}')
    total = db.execute(sql_count, params).scalar() or 0

    sql = text(f"""
        SELECT 
            "STSIM1" AS status,
            TRIM("ITNIM1") AS model_code,
            TRIM("COLIM1") AS color_code,
            TRIM("SERIM1") AS chassis_no,
            TRIM("CMPIM1") AS company_code,
            TRIM("WHSIM1") AS warehouse_code,
            COALESCE("QT1IM1", 0) AS on_hand_qty,
            COALESCE("CT1IM1", 0) AS unit_cost
        FROM iszdta."BIKIM1"
        WHERE {where_clause}
        ORDER BY "ITNIM1" ASC, "SERIM1" ASC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []

    for r in rows:
        item = dict(r)
        item["on_hand_qty"] = int(item["on_hand_qty"])
        item["unit_cost"] = float(item["unit_cost"])
        items.append(item)

    return {
        "total": total,
        "items": items,
        "limit": limit,
        "offset": offset,
    }


# ─── 6. CRM220: Finance Installment Calculator ───────────────────────────────
@router.post("/finance-calculate")
def calculate_finance(req: FinanceCalcRequest):
    """
    Calculate Finance installments, flat interest, and monthly payments (CRM220)
    """
    car_price = req.car_price
    down = req.down_payment
    financed_amt = max(0.0, car_price - down)
    years = req.terms_months / 12.0
    total_interest = financed_amt * (req.interest_rate / 100.0) * years
    total_payable = financed_amt + total_interest
    monthly_payment = total_payable / req.terms_months if req.terms_months > 0 else 0.0

    return {
        "car_price": round(car_price, 2),
        "down_payment": round(down, 2),
        "financed_amount": round(financed_amt, 2),
        "interest_rate_percent": req.interest_rate,
        "terms_months": req.terms_months,
        "total_interest": round(total_interest, 2),
        "total_payable": round(total_payable, 2),
        "monthly_payment": round(monthly_payment, 2),
    }
