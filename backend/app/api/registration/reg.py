"""
Vehicle Registration & Road Tax (REG - System 10) API Router
Blueprint: IBM AS/400 Library ISZLIB/REGSRC
Programs: RGM110C, RGR110C, RGM260C, RGM220C, RGM270C, RGR310C, RGR320C, RGR330C, RGR340C
Database: PostgreSQL schema iszdta (BIKAM5, BIKAM7, BIKAM6, BIKRT7, BIKAM4, BIKCM1, PAYCDE, BIKCDE)
"""
from datetime import datetime
from decimal import Decimal
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.database import get_db
from app.api.registration.rgm110c_router import router as rgm110c_router
from app.api.registration.rgm220c_router import router as rgm220c_router
from app.api.registration.rgm270c_router import router as rgm270c_router
from app.api.registration.rgr_reports_router import router as rgr_reports_router

router = APIRouter()
router.include_router(rgm110c_router)
router.include_router(rgm220c_router)
router.include_router(rgm270c_router)
router.include_router(rgr_reports_router)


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


# ─── Pydantic Request Models ──────────────────────────────────────────────────
class RegistrationPaymentCreateRequest(BaseModel):
    company_code: str = "99"
    branch_code: str = "00"
    customer_code: str
    ref_doc_no: str
    payment_date: Optional[str] = None
    amount: float
    payment_type: str = "L"  # L=Cash, C=Cheque, T=Transfer
    bank_code: Optional[str] = "SSR"
    cheque_no: Optional[str] = None
    department: str = "01"
    notes: Optional[str] = None


# ─── 0. Registration KPIs & Lookups ───────────────────────────────────────────
@router.get("/kpis")
def get_registration_kpis(
    company_code: str = Query("99"),
    db: Session = Depends(get_db),
):
    """
    KPI Metrics for System 10 Dashboard
    """
    sql_bikam5 = text('SELECT COUNT(*) FROM iszdta."BIKAM5" WHERE "CMPAM5" = :cmp')
    sql_bikam7 = text('SELECT COUNT(*) FROM iszdta."BIKAM7" WHERE "CMPAM7" = :cmp')
    sql_bikrt7 = text('SELECT COUNT(*) FROM iszdta."BIKRT7" WHERE "CMPRT7" = :cmp')
    sql_bikam6 = text('SELECT COUNT(*) FROM iszdta."BIKAM6" WHERE "CMPAM6" = :cmp')

    cnt_am5 = db.execute(sql_bikam5, {"cmp": company_code}).scalar() or 0
    cnt_am7 = db.execute(sql_bikam7, {"cmp": company_code}).scalar() or 0
    cnt_rt7 = db.execute(sql_bikrt7, {"cmp": company_code}).scalar() or 0
    cnt_am6 = db.execute(sql_bikam6, {"cmp": company_code}).scalar() or 0

    return {
        "company_code": company_code,
        "company_name": "บ.ระยองอีซูซุเซลส์ จก.",
        "branch_name": "สำนักงานใหญ่",
        "payments_count": cnt_am5,
        "clearances_count": cnt_am7,
        "cheques_count": cnt_rt7,
        "advances_pending_count": cnt_am6,
    }


@router.get("/lookups/customers")
def lookup_registration_customers(
    q: Optional[str] = Query(None),
    customer_group: Optional[str] = Query("ALL"),
    limit: int = Query(50, ge=1, le=500),
    db: Session = Depends(get_db),
):
    """
    F4 Lookup: ทะเบียนลูกค้า/ผู้ครอบครอง (บุคคลธรรมดา = BIKMAS, นิติบุคคล = BIKCM1)
    """
    from app.api.shared.customer_master import fetch_master_customers

    rows, total = fetch_master_customers(
        db,
        search=q,
        customer_group=customer_group,
        limit=limit,
        offset=0,
        include_credit=False,
    )
    items = [
        {
            "customer_code": r["customer_code"],
            "customer_code_formatted": r["customer_code_formatted"],
            "customer_name": r["customer_name"],
            "customer_eng_name": r["eng_name"],
            "customer_type": r["customer_group_label"],
            "customer_group": r["customer_group"],
            "status": "ใช้งาน",
        }
        for r in rows
    ]
    return {"items": items, "total": total}


@router.get("/lookups/chassis")
def lookup_registration_chassis(
    q: Optional[str] = Query(None),
    limit: int = Query(25, ge=1, le=100),
    db: Session = Depends(get_db),
):
    """
    F4 Lookup: ข้อมูลคัสซี/ตัวถัง และรุ่นรถ (BIKSTY / BIKAM6)
    """
    conditions = ["TRIM(s.\"SERSTY\") != ''"]
    params: Dict[str, Any] = {"limit": limit}
    if q and q.strip():
        s = f"%{q.strip()}%"
        conditions.append('(s."SERSTY" ILIKE :s OR s."CNOSTY" ILIKE :s OR s."TCUSTY" ILIKE :s OR s."EATSTY" ILIKE :s OR s."TATSTY" ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)
    sql = text(f"""
        SELECT 
            TRIM(s."SERSTY") as chassis_no,
            TRIM(COALESCE(s."EATSTY", s."TATSTY", 'ISUZU D-MAX')) as model_code,
            TRIM(COALESCE(s."TATSTY", s."EATSTY", '')) as model_name,
            TRIM(COALESCE(s."CNOSTY", '')) as customer_code,
            TRIM(COALESCE(s."TCUSTY", s."ECUSTY", '')) as customer_name,
            TRIM(COALESCE(s."SNOSTY", '')) as engine_no,
            TRIM(COALESCE(s."STSSTY", 'A')) as status
        FROM iszdta."BIKSTY" s
        WHERE {where_clause}
        ORDER BY s."SERSTY" ASC
        LIMIT :limit
    """)
    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    for r in rows:
        m_code = r["model_code"]
        if not m_code or m_code == "":
            m_code = "D-MAX"
        items.append({
            "chassis_no": r["chassis_no"],
            "model_code": m_code,
            "model_name": r["model_name"] or m_code,
            "customer_code": r["customer_code"],
            "customer_name": r["customer_name"],
            "engine_no": r["engine_no"],
            "status": r["status"],
        })
    return {"items": items, "total": len(items)}


# ─── 1. RGM110C / RGR110C & Reports moved to rgm110c_router / rgr_reports_router ──
# ─── 2. RGM260C: บันทึก/แก้ไข เงินรับแทนทะเบียน (Registration Payments - BIKAM5) ─

# ─── 2. RGM260C: บันทึก/แก้ไข เงินรับแทนทะเบียน (Registration Payments - BIKAM5) ─
@router.get("/payments")
def list_registration_payments(
    search: Optional[str] = Query(None, description="Search doc no, customer, ref no, note"),
    customer_code: Optional[str] = Query(None),
    payment_type: Optional[str] = Query(None, description="L, C, T"),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    RGM260C: บันทึก/แก้ไข เงินรับแทนทะเบียน
    Source: BIKAM5 joined with BIKCM1 (851 rows)
    """
    conditions = ["1=1"]
    lim = limit if isinstance(limit, int) else 500
    off = offset if isinstance(offset, int) else 0
    params: Dict[str, Any] = {"limit": lim, "offset": off}

    if customer_code and isinstance(customer_code, str):
        conditions.append('TRIM(m."CNOAM5") ILIKE :cust')
        params["cust"] = f"%{customer_code.strip()}%"

    if payment_type and isinstance(payment_type, str) and payment_type.upper() != "ALL":
        conditions.append('TRIM(m."PAYAM5") = :pt')
        params["pt"] = payment_type.strip().upper()

    if from_date and isinstance(from_date, str):
        f_date = parse_date_to_as400(from_date)
        if f_date:
            conditions.append('m."RDTAM5" >= :f_date')
            params["f_date"] = f_date

    if to_date and isinstance(to_date, str):
        t_date = parse_date_to_as400(to_date)
        if t_date:
            conditions.append('m."RDTAM5" <= :t_date')
            params["t_date"] = t_date

    if search and isinstance(search, str):
        s = f"%{search.strip()}%"
        conditions.append('(m."DNOAM5"::text ILIKE :s OR m."CNOAM5" ILIKE :s OR c."TNMCM1" ILIKE :s OR m."RDNAM5" ILIKE :s OR m."NTEAM5" ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f"""
        SELECT COUNT(*) as total_count, COALESCE(SUM(m."AMTAM5"), 0) as total_amount
        FROM iszdta."BIKAM5" m
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(m."CNOAM5") = TRIM(c."CNOCM1")
        WHERE {where_clause}
    """)
    totals = db.execute(sql_count, params).mappings().first()
    total_count = totals["total_count"] if totals else 0
    total_amount = float(totals["total_amount"]) if totals else 0.0

    sql = text(f"""
        SELECT 
            m."CMPAM5" as company_code,
            m."BRNAM5" as branch_code,
            m."DNOAM5" as doc_no,
            TRIM(COALESCE(m."DCDAM5", '171')) as doc_code,
            TRIM(m."CNOAM5") as customer_code,
            COALESCE(TRIM(c."TNMCM1"), 'ลูกค้าทั่วไป (' || TRIM(m."CNOAM5") || ')') as customer_name,
            TRIM(COALESCE(m."RDNAM5", '')) as ref_invoice_no,
            m."RDTAM5" as receipt_date_num,
            COALESCE(m."AMTAM5", 0) as amount,
            TRIM(COALESCE(m."PAYAM5", 'L')) as payment_type,
            TRIM(COALESCE(m."BNKAM5", '')) as bank_code,
            TRIM(COALESCE(m."NTEAM5", '')) as cheque_no,
            TRIM(COALESCE(m."DEPAM5", '01')) as department,
            TRIM(COALESCE(m."STSAM5", 'A')) as status
        FROM iszdta."BIKAM5" m
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(m."CNOAM5") = TRIM(c."CNOCM1")
        WHERE {where_clause}
        ORDER BY 
            (CASE WHEN TRIM(m."CNOAM5") ~ '^[0-9]' THEN 2 ELSE 1 END),
            TRIM(m."CNOAM5") ASC,
            m."DNOAM5" DESC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(sql, params).mappings().fetchall()

    pay_names = {"L": "เงินสด", "C": "เช็ค", "T": "โอนเงิน", "B": "ธนาคาร"}

    items = []
    for r in rows:
        pt = r["payment_type"]
        items.append({
            "company_code": (r["company_code"] or "").strip(),
            "branch_code": (r["branch_code"] or "").strip(),
            "doc_no": str(int(r["doc_no"])) if r["doc_no"] is not None else "",
            "doc_code": r["doc_code"],
            "customer_code": r["customer_code"],
            "customer_name": r["customer_name"],
            "ref_invoice_no": r["ref_invoice_no"],
            "receipt_date": format_as400_date(r["receipt_date_num"]),
            "amount": float(r["amount"]),
            "payment_type": pt,
            "payment_type_name": pay_names.get(pt, pt),
            "bank_code": r["bank_code"],
            "cheque_no": r["cheque_no"],
            "department": r["department"],
            "status": "บันทึกแล้ว" if r["status"] == "A" else "ยกเลิก",
            "raw_status": r["status"],
        })

    return {
        "items": items,
        "total": total_count,
        "total_amount": total_amount,
        "limit": limit,
        "offset": offset,
    }


@router.post("/payments")
def create_registration_payment(
    req: RegistrationPaymentCreateRequest,
    db: Session = Depends(get_db),
):
    """
    RGM260C: บันทึกเงินรับแทนทะเบียนใหม่
    """
    sql_seq = text('SELECT COALESCE(MAX("DNOAM5"), 10000) FROM iszdta."BIKAM5"')
    max_no = db.execute(sql_seq).scalar() or 10000
    new_doc_no = int(max_no) + 1

    r_date = parse_date_to_as400(req.payment_date) or int(datetime.now().strftime("%y%m%d"))
    amt = Decimal(str(req.amount))

    sql_insert = text("""
        INSERT INTO iszdta."BIKAM5" (
            "CMPAM5", "BRNAM5", "YARAM5", "CNOAM5", "RDCAM5",
            "RDNAM5", "DCDAM5", "DNOAM5", "SEQAM5", "AMTAM5",
            "RDTAM5", "PAYAM5", "BNKAM5", "NTEAM5", "DEPAM5",
            "STSAM5"
        ) VALUES (
            :cmp, :brn, :yar, :cno, '123',
            :rdn, '171', :dno, 1, :amt,
            :rdt, :pay, :bnk, :nte, :dep,
            'A'
        )
    """)
    db.execute(sql_insert, {
        "cmp": req.company_code[:2],
        "brn": req.branch_code[:2],
        "yar": int(str(r_date)[:2]),
        "cno": req.customer_code.strip()[:7],
        "rdn": req.ref_doc_no[:30],
        "dno": new_doc_no,
        "amt": amt,
        "rdt": r_date,
        "pay": req.payment_type[:1].upper(),
        "bnk": (req.bank_code or "")[:3],
        "nte": (req.cheque_no or "")[:20],
        "dep": req.department[:2],
    })
    db.commit()

    return {
        "success": True,
        "doc_no": str(new_doc_no),
        "amount": float(amt),
        "message": f"บันทึกเงินรับแทนทะเบียนเลขที่ {new_doc_no} สำเร็จ",
    }


# ─── 3–8. RGM220C, RGM270C & Reports moved to dedicated routers ───────────────
