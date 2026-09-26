"""
Car Sales (CAR) API Router - System 7: ระบบขายรถยนต์
Blueprint: AS/400 Library ISZLIB/CARSRC
Database: PostgreSQL schema iszdta (BIKOM5, BIKRT4, BIKAM4, BIKAM5, BIKIM1, BIKCM1, BIKCM3, BIKCDE, BIKPM1)
Clean, high-performance, standardized API per AGENTS.md Gold Standard.
"""
from typing import Any, Dict, List, Optional
import datetime
from decimal import Decimal
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.database import get_db

router = APIRouter()


def format_as400_date(num_date: Optional[Any]) -> str:
    """Format AS/400 2-digit year YYMMDD or YYYYMMDD to DD/MM/YY per AS/400 standard."""
    if not num_date or num_date == 0:
        return ""
    try:
        s = str(int(num_date)).zfill(6)
        if len(s) == 6:
            yy, mm, dd = s[0:2], s[2:4], s[4:6]
            return f"{dd}/{mm}/{yy}"
        elif len(s) == 8:
            yyyy, mm, dd = s[0:4], s[4:6], s[6:8]
            return f"{dd}/{mm}/{yyyy[2:4]}"
        return str(num_date)
    except Exception:
        return str(num_date)


# ─── Pydantic Models ─────────────────────────────────────────────────────────
class ApprovalRequest(BaseModel):
    approved_by: str = "Admin"
    is_override: bool = False
    notes: Optional[str] = None


class FinanceCalcRequest(BaseModel):
    car_price: float
    down_payment: float
    interest_rate: float  # e.g. 2.50%
    terms_months: int     # e.g. 48, 60, 72, 84


# ─── 1. CRM210 / CRM230 / CRR210-260: Car Orders & Approvals ────────────────
@router.get("/orders")
def list_car_orders(
    search: Optional[str] = Query(None, description="Search Order No, Customer, Model, Chassis"),
    status: Optional[str] = Query(None, description="Approval Status (ALL, Y=Approved, N=Pending)"),
    salesman: Optional[str] = Query(None, description="Salesman code"),
    limit: int = Query(200, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Car Sales Orders / Quotations (CRM210, CRM230, CRR210, CRR240, CRR250, CRR260)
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
             OR c."TNMCM1" ILIKE :s
             OR p."TNMBD1" ILIKE :s)
        """)
        params["s"] = s

    if status and status.upper() != "ALL":
        if status.upper() == "Y":
            conditions.append('o."APPOM5" = \'Y\'')
        elif status.upper() == "N":
            conditions.append('(o."APPOM5" IS NULL OR o."APPOM5" != \'Y\')')

    if salesman:
        conditions.append('CAST(o."SMNOM5" AS TEXT) = :salesman')
        params["salesman"] = salesman.strip()

    where_clause = " AND ".join(conditions)

    sql_count = text(f"""
        SELECT COUNT(DISTINCT o."ORDOM5") 
        FROM iszdta."BIKOM5" o
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(o."CNOOM5") = TRIM(c."CNOCM1")
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(o."PRDOM5") = TRIM(p."ITNPM1")
        WHERE {where_clause}
    """)
    total = db.execute(sql_count, params).scalar() or 0

    sql = text(f"""
        SELECT DISTINCT ON (o."ORDOM5")
            o."STSOM5" AS status,
            o."ORDOM5" AS order_no,
            o."ODTOM5" AS order_date,
            TRIM(o."CMPOM5") AS company_code,
            TRIM(o."BRNOM5") AS branch_code,
            TRIM(o."DEPOM5") AS department_code,
            TRIM(o."CNOOM5") AS customer_code,
            COALESCE(TRIM(c."TNMCM1"), TRIM(o."CNOOM5")) AS customer_name,
            TRIM(o."PRDOM5") AS model_code,
            COALESCE(TRIM(p."TNMBD1"), TRIM(o."PRDOM5")) AS model_name,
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
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(o."PRDOM5") = TRIM(p."ITNPM1")
        WHERE {where_clause}
        ORDER BY o."ORDOM5" DESC, o."ODTOM5" DESC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    total_net = 0.0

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
        total_net += item["net_amount"]
        items.append(item)

    return {
        "total": total,
        "total_net_amount": round(total_net, 2),
        "items": items,
        "limit": limit,
        "offset": offset,
    }


# ─── 2. CRM210 Details: Single Order with Lines, Deposits, and Accessories ───
@router.get("/orders/{order_no}")
def get_car_order_details(order_no: int, db: Session = Depends(get_db)):
    """
    Get detailed car sales order (CRM210) with Customer, Deposits, and Accessories
    """
    sql = text("""
        SELECT 
            o.*,
            TRIM(c."TNMCM1") AS customer_name,
            TRIM(c."TA1CM1") AS customer_address1,
            TRIM(c."TA2CM1") AS customer_address2,
            TRIM(c."TELCM1") AS customer_tel,
            TRIM(p."TNMBD1") AS model_name
        FROM iszdta."BIKOM5" o
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(o."CNOOM5") = TRIM(c."CNOCM1")
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(o."PRDOM5") = TRIM(p."ITNPM1")
        WHERE o."ORDOM5" = :ord
        ORDER BY o."SEQOM5" ASC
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
    data["tax_amount"] = float(data.get("TAXOM5") or 0)
    data["down_payment"] = float(data.get("DWTOM5") or 0)
    data["monthly_payment"] = float(data.get("PMMOM5") or 0)
    data["interest_rate"] = float(data.get("RATOM5") or 0)
    data["terms_months"] = int(data.get("NLEOM5") or 0)
    data["is_approved"] = (data.get("APPOM5") or "").strip() == "Y"

    # 1. Deposit receipts linked to this customer from BIKRT4
    cno = (data.get("CNOOM5") or "").strip()
    if cno:
        dep_sql = text("""
            SELECT 
                "RDNRT4" AS deposit_doc_no,
                "RDTRT4" AS deposit_date,
                COALESCE("AMTRT4", 0) AS deposit_amount,
                TRIM("PTPRT4") AS payment_type,
                TRIM("BAKRT4") AS bank_code,
                TRIM("NOTRT4") AS cheque_no,
                TRIM("NARRT4") AS narration
            FROM iszdta."BIKRT4"
            WHERE TRIM("CNORT4") = :cno
            ORDER BY "RDTRT4" DESC
        """)
        dep_rows = db.execute(dep_sql, {"cno": cno}).mappings().fetchall()
        data["deposits"] = [
            {
                "deposit_doc_no": int(d["deposit_doc_no"]),
                "deposit_date_formatted": format_as400_date(d["deposit_date"]),
                "deposit_amount": float(d["deposit_amount"]),
                "payment_type": d["payment_type"],
                "bank_code": d["bank_code"],
                "cheque_no": d["cheque_no"],
                "narration": d["narration"],
            }
            for d in dep_rows
        ]
    else:
        data["deposits"] = []

    # 2. Accessories & Options linked from BIKAM4
    acc_sql = text("""
        SELECT 
            "ORDAM4" AS order_no,
            COALESCE("AMTAM4", 0) AS amount,
            COALESCE("BALAM4", 0) AS balance,
            TRIM("SERAM4") AS chassis_no,
            TRIM("DTLAM4") AS detail
        FROM iszdta."BIKAM4"
        WHERE "ORDAM4" = :ord OR TRIM("CNOAM4") = :cno
        LIMIT 50
    """)
    acc_rows = db.execute(acc_sql, {"ord": order_no, "cno": cno}).mappings().fetchall()
    data["accessories"] = [
        {
            "order_no": int(a["order_no"] or 0),
            "amount": float(a["amount"]),
            "balance": float(a["balance"]),
            "chassis_no": a["chassis_no"] or "-",
            "detail": a["detail"] or "อุปกรณ์ตกแต่ง",
        }
        for a in acc_rows
    ]

    return data


# ─── 3. CRM230: Approve Car Sales Order ──────────────────────────────────────
@router.post("/orders/{order_no}/approve")
def approve_car_order(order_no: int, req: ApprovalRequest, db: Session = Depends(get_db)):
    """
    Approve Car Sales Order (CRM230)
    """
    sql_check = text('SELECT COUNT(*) FROM iszdta."BIKOM5" WHERE "ORDOM5" = :ord')
    cnt = db.execute(sql_check, {"ord": order_no}).scalar() or 0
    if cnt == 0:
        raise HTTPException(status_code=404, detail=f"Car Order {order_no} not found")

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
        "success": True,
        "message": f"อนุมัติใบขอซื้อรถยนต์เลขที่ {order_no} เรียบร้อยแล้ว",
        "order_no": order_no,
        "approved_by": req.approved_by,
        "approval_date": format_as400_date(today_int),
    }


# ─── 4. CRM290: Override Car Sales Order Approval ────────────────────────────
@router.post("/orders/{order_no}/override")
def override_car_order(order_no: int, req: ApprovalRequest, db: Session = Depends(get_db)):
    """
    Approve Unqualified Car Sales Order / Override (CRM290)
    """
    sql_check = text('SELECT COUNT(*) FROM iszdta."BIKOM5" WHERE "ORDOM5" = :ord')
    cnt = db.execute(sql_check, {"ord": order_no}).scalar() or 0
    if cnt == 0:
        raise HTTPException(status_code=404, detail=f"Car Order {order_no} not found")

    today_int = int(datetime.datetime.now().strftime("%y%m%d"))
    sql_update = text("""
        UPDATE iszdta."BIKOM5"
        SET "APPOM5" = 'Y',
            "APDOM5" = :today,
            "USROM5" = :user,
            "REJOM5" = 'O'
        WHERE "ORDOM5" = :ord
    """)
    db.execute(sql_update, {"ord": order_no, "today": today_int, "user": req.approved_by})
    db.commit()

    return {
        "success": True,
        "message": f"ปล่อยอนุมัติพิเศษ (Override) ใบขอซื้อรถยนต์ {order_no} สำเร็จ",
        "order_no": order_no,
        "approved_by": req.approved_by,
        "approval_date": format_as400_date(today_int),
    }


# ─── 5. CRM220 / CRM280 / CRR220 / CRR280: Deposit & Advance Receipts ────────
@router.get("/deposits")
def list_car_deposits(
    search: Optional[str] = Query(None, description="Search Doc No, Customer, Bank, Cheque"),
    limit: int = Query(200, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Car Deposits & Advance Payments (CRM220, CRM280, CRR220, CRR280, CRR281 - BIKRT4)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if search:
        s = f"%{search.strip()}%"
        conditions.append("""
            (CAST(r."RDNRT4" AS TEXT) ILIKE :s 
             OR r."CNORT4" ILIKE :s 
             OR r."NOTRT4" ILIKE :s 
             OR r."BAKRT4" ILIKE :s 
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
            COALESCE(TRIM(c."TNMCM1"), TRIM(r."CNORT4")) AS customer_name,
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
        item["deposit_doc_no"] = int(item["deposit_doc_no"] or 0)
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


# ─── 6. CRM110 / CRR110 / CRR130: Customer Master for Car Sales ──────────────
@router.get("/customers")
def list_car_customers(
    search: Optional[str] = Query(None, description="Search Customer Code, Name, Tax ID, Phone"),
    customer_type: Optional[str] = Query(None, description="Customer type prefix (1=Individual, 2=Corporate)"),
    limit: int = Query(200, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Customers for Car Sales (CRM110, CRR110, CRR130 - BIKCM1)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if search:
        s = f"%{search.strip()}%"
        conditions.append("""
            (c."CNOCM1" ILIKE :s 
             OR c."TNMCM1" ILIKE :s 
             OR c."ENMCM1" ILIKE :s 
             OR c."CIDCDE" ILIKE :s 
             OR c."TELCM1" ILIKE :s)
        """)
        params["s"] = s

    if customer_type:
        conditions.append('SUBSTRING(c."CNOCM1", 1, 1) = :ctype')
        params["ctype"] = customer_type

    where_clause = " AND ".join(conditions)

    sql_count = text(f'SELECT COUNT(*) FROM iszdta."BIKCM1" c WHERE {where_clause}')
    total = db.execute(sql_count, params).scalar() or 0

    sql = text(f"""
        SELECT 
            c."STSCM1" AS status,
            TRIM(c."CNOCM1") AS customer_code,
            TRIM(c."TNMCM1") AS customer_name_thai,
            TRIM(c."ENMCM1") AS customer_name_eng,
            TRIM(c."TA1CM1") AS address_line1,
            TRIM(c."TA2CM1") AS address_line2,
            TRIM(c."CIDCDE") AS tax_id,
            TRIM(c."TELCM1") AS telephone,
            TRIM(c."SPRCM1") AS delivery_mode,
            TRIM(c."SHPCM1") AS shipping_address
        FROM iszdta."BIKCM1" c
        WHERE {where_clause}
        ORDER BY c."CNOCM1" ASC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    for r in rows:
        item = dict(r)
        code = item["customer_code"]
        item["customer_type"] = "บุคคลทั่วไป" if code.startswith("1") else "นิติบุคคล" if code.startswith("2") else "ทั่วไป"
        items.append(item)

    return {
        "total": total,
        "items": items,
        "limit": limit,
        "offset": offset,
    }


# ─── 7. CRM120 / CRR120: Customer Guarantor Master ───────────────────────────
@router.get("/guarantors")
def list_car_guarantors(
    search: Optional[str] = Query(None, description="Search Guarantor Name, Address, Tax ID"),
    limit: int = Query(200, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Guarantors (CRM120, CRR120 - BIKCM3)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if search:
        s = f"%{search.strip()}%"
        conditions.append("""
            (g."TNMCM3" ILIKE :s 
             OR g."TA1CM3" ILIKE :s 
             OR g."TA2CM3" ILIKE :s 
             OR g."TIDCM3" ILIKE :s)
        """)
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f'SELECT COUNT(*) FROM iszdta."BIKCM3" g WHERE {where_clause}')
    total = db.execute(sql_count, params).scalar() or 0

    sql = text(f"""
        SELECT 
            g."STSCM3" AS status,
            TRIM(g."CMPCM3") AS company_code,
            TRIM(g."BRNCM3") AS branch_code,
            TRIM(g."TNMCM3") AS guarantor_name,
            TRIM(g."ENMCM3") AS guarantor_name_eng,
            TRIM(g."TA1CM3") AS address_line1,
            TRIM(g."TA2CM3") AS address_line2,
            TRIM(g."TIDCM3") AS id_card_tax_no
        FROM iszdta."BIKCM3" g
        WHERE {where_clause}
        ORDER BY g."TNMCM3" ASC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    return {
        "total": total,
        "items": [dict(r) for r in rows],
        "limit": limit,
        "offset": offset,
    }


# ─── 8. CRM130 / CRM250 / CRM260 / CRR330: Accessories & Gifts ───────────────
@router.get("/accessories")
def list_car_accessories(
    search: Optional[str] = Query(None, description="Search Order No, Customer, Chassis"),
    limit: int = Query(200, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Car Accessories, Options & Free Gifts (CRM130, CRM250, CRM260, CRR330 - BIKAM4)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if search:
        s = f"%{search.strip()}%"
        conditions.append("""
            (CAST(a."ORDAM4" AS TEXT) ILIKE :s 
             OR a."CNOAM4" ILIKE :s 
             OR a."SERAM4" ILIKE :s 
             OR a."DTLAM4" ILIKE :s)
        """)
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f'SELECT COUNT(*) FROM iszdta."BIKAM4" a WHERE {where_clause}')
    total = db.execute(sql_count, params).scalar() or 0

    sql = text(f"""
        SELECT 
            a."STSAM4" AS status,
            a."ORDAM4" AS order_no,
            TRIM(a."CNOAM4") AS customer_code,
            TRIM(a."CMPAM4") AS company_code,
            TRIM(a."BRNAM4") AS branch_code,
            TRIM(a."DEPAM4") AS department_code,
            a."IDTAM4" AS install_date,
            a."INVAM4" AS invoice_no,
            TRIM(a."SERAM4") AS chassis_no,
            COALESCE(a."AMTAM4", 0) AS amount,
            COALESCE(a."BALAM4", 0) AS balance,
            TRIM(a."DTLAM4") AS detail
        FROM iszdta."BIKAM4" a
        WHERE {where_clause}
        ORDER BY a."ORDAM4" DESC, a."IDTAM4" DESC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    total_amount = 0.0

    for r in rows:
        item = dict(r)
        item["order_no"] = int(item["order_no"] or 0)
        item["invoice_no"] = int(item["invoice_no"] or 0)
        item["install_date_formatted"] = format_as400_date(item["install_date"])
        item["amount"] = float(item["amount"])
        item["balance"] = float(item["balance"])
        total_amount += item["amount"]
        items.append(item)

    return {
        "total": total,
        "total_amount": round(total_amount, 2),
        "items": items,
        "limit": limit,
        "offset": offset,
    }


# ─── 9. CRR270: Sales Commissions ───────────────────────────────────────────
@router.get("/commissions")
def list_sales_commissions(
    salesman: Optional[str] = Query(None, description="Salesman code"),
    limit: int = Query(200, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    Sales Commission Report (CRR270 - BIKOM5 grouped by Salesman)
    """
    sql = text("""
        SELECT 
            o."SMNOM5" AS salesman_code,
            COUNT(DISTINCT o."ORDOM5") AS total_orders,
            SUM(COALESCE(o."NETOM5", 0)) AS total_sales_amount,
            SUM(COALESCE(o."NETOM5", 0) * 0.01) AS estimated_commission
        FROM iszdta."BIKOM5" o
        WHERE o."SMNOM5" IS NOT NULL AND o."SMNOM5" > 0
        GROUP BY o."SMNOM5"
        ORDER BY total_sales_amount DESC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(sql, {"limit": limit, "offset": offset}).mappings().fetchall()
    items = []
    for r in rows:
        item = dict(r)
        item["salesman_code"] = int(item["salesman_code"])
        item["total_orders"] = int(item["total_orders"])
        item["total_sales_amount"] = float(item["total_sales_amount"] or 0)
        item["estimated_commission"] = float(item["estimated_commission"] or 0)
        items.append(item)

    return {
        "total": len(items),
        "items": items,
    }


# ─── 10. CRR310: Daily Service Center Invoices ───────────────────────────────
@router.get("/service-invoices")
def list_service_invoices(
    search: Optional[str] = Query(None, description="Search Invoice, Customer, Chassis"),
    limit: int = Query(200, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    Daily Service Center Invoices (CRR310)
    """
    conditions = ['a."INVAM4" IS NOT NULL AND a."INVAM4" > 0']
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if search:
        s = f"%{search.strip()}%"
        conditions.append("""
            (CAST(a."INVAM4" AS TEXT) ILIKE :s 
             OR a."CNOAM4" ILIKE :s 
             OR a."SERAM4" ILIKE :s)
        """)
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            a."INVAM4" AS invoice_no,
            a."IDTAM4" AS invoice_date,
            TRIM(a."CNOAM4") AS customer_code,
            COALESCE(TRIM(c."TNMCM1"), TRIM(a."CNOAM4")) AS customer_name,
            TRIM(a."SERAM4") AS chassis_no,
            COALESCE(a."AMTAM4", 0) AS total_amount,
            COALESCE(a."BALAM4", 0) AS balance_amount
        FROM iszdta."BIKAM4" a
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(a."CNOAM4") = TRIM(c."CNOCM1")
        WHERE {where_clause}
        ORDER BY a."INVAM4" DESC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    total_val = 0.0

    for r in rows:
        item = dict(r)
        item["invoice_no"] = int(item["invoice_no"])
        item["invoice_date_formatted"] = format_as400_date(item["invoice_date"])
        item["total_amount"] = float(item["total_amount"])
        item["balance_amount"] = float(item["balance_amount"])
        total_val += item["total_amount"]
        items.append(item)

    return {
        "total": len(items),
        "total_amount": round(total_val, 2),
        "items": items,
    }


# ─── 11. CRM220: Finance Calculator ─────────────────────────────────────────
@router.post("/finance-calculate")
def calculate_finance(req: FinanceCalcRequest):
    """
    Calculate installments, flat interest, and monthly payment (CRM220)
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
