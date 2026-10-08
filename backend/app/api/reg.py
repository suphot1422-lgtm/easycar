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


# ─── Pydantic Request Models ──────────────────────────────────────────────────
class RateItemRequest(BaseModel):
    record_no: Optional[int] = 1
    branch_code: Optional[str] = "00"
    code_no: str
    product_code: str
    thai_name: str
    expense_reg: float = 0.0
    expense_other: float = 0.0
    income_reg: float = 0.0
    status: str = "A"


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


class RegistrationClearanceRequest(BaseModel):
    company_code: str = "99"
    branch_code: str = "00"
    customer_code: str
    chassis_no: str
    model_code: str
    plate_category: str
    plate_number: str
    province_code: str = "01"
    reg_fee: float = 0.0
    road_tax: float = 0.0
    service_fee: float = 0.0
    total_amount: float = 0.0
    doc_date: Optional[str] = None
    expiry_date: Optional[str] = None


class ChequeClearanceRequest(BaseModel):
    cheque_no: str
    clear_date: Optional[str] = None
    bank_code: str = "SCB"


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
    limit: int = Query(25, ge=1, le=100),
    db: Session = Depends(get_db),
):
    """
    F4 Lookup: ทะเบียนลูกค้า/ผู้ครอบครอง (BIKCM1)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit}
    if q and q.strip():
        s = f"%{q.strip()}%"
        conditions.append('("CNOCM1" ILIKE :s OR "TNMCM1" ILIKE :s OR "ENMCM1" ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)
    sql = text(f"""
        SELECT 
            TRIM("CNOCM1") as customer_code,
            TRIM("TNMCM1") as customer_name,
            TRIM(COALESCE("ENMCM1", '')) as customer_eng_name,
            TRIM(COALESCE("STSCM1", 'A')) as status
        FROM iszdta."BIKCM1"
        WHERE {where_clause}
        ORDER BY (CASE WHEN TRIM("CNOCM1") ~ '^[0-9]' THEN 2 ELSE 1 END), "CNOCM1" ASC
        LIMIT :limit
    """)
    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    for r in rows:
        code = r["customer_code"]
        cust_type = "บุคคลธรรมดา" if code.startswith("1") else ("นิติบุคคล" if code.startswith("2") else "ทั่วไป")
        items.append({
            "customer_code": code,
            "customer_name": r["customer_name"],
            "customer_eng_name": r["customer_eng_name"],
            "customer_type": cust_type,
            "status": "ใช้งาน" if r["status"] == "A" else "ยกเลิก",
        })
    return {"items": items, "total": len(items)}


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


@router.get("/lookups/cheques")
def lookup_registration_cheques(
    q: Optional[str] = Query(None),
    company_code: str = Query("99"),
    limit: int = Query(25, ge=1, le=100),
    db: Session = Depends(get_db),
):
    """
    F4 Lookup: เช็คที่รอหักบัญชี (BIKRT7 where STSRT7 != 'C')
    """
    conditions = ['(m."STSRT7" IS NULL OR TRIM(m."STSRT7") != \'C\')']
    params: Dict[str, Any] = {"limit": limit}
    if company_code and company_code != "ALL":
        conditions.append('m."CMPRT7" = :cmp')
        params["cmp"] = company_code

    if q and q.strip():
        s = f"%{q.strip()}%"
        conditions.append('(m."DNORT7"::text ILIKE :s OR m."CNORT7" ILIKE :s OR c."TNMCM1" ILIKE :s OR m."BAKRT7" ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)
    sql = text(f"""
        SELECT 
            m."DNORT7" as cheque_no,
            TRIM(COALESCE(m."BAKRT7", '')) as bank_code,
            TRIM(m."CNORT7") as customer_code,
            COALESCE(TRIM(c."TNMCM1"), 'ลูกค้าทั่วไป (' || TRIM(m."CNORT7") || ')') as customer_name,
            COALESCE(m."AMTRT7", 0) as amount,
            m."IDTRT7" as cheque_date_num,
            m."DDTRT7" as due_date_num,
            TRIM(COALESCE(m."STSRT7", 'A')) as status
        FROM iszdta."BIKRT7" m
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(m."CNORT7") = TRIM(c."CNOCM1")
        WHERE {where_clause}
        ORDER BY m."DNORT7" ASC
        LIMIT :limit
    """)
    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    for r in rows:
        items.append({
            "cheque_no": str(int(r["cheque_no"])) if r["cheque_no"] is not None else "",
            "bank_code": r["bank_code"],
            "customer_code": r["customer_code"],
            "customer_name": r["customer_name"],
            "amount": float(r["amount"]),
            "cheque_date": format_as400_date(r["cheque_date_num"]),
            "due_date": format_as400_date(r["due_date_num"]),
            "status": "รอหักบัญชี",
        })
    return {"items": items, "total": len(items)}


# ─── 1. RGM110C / RGR110C: รหัสเริ่มต้นของระบบทะเบียน (Registration Rate Setup) ──
@router.get("/rates")
def list_registration_rates(
    search: Optional[str] = Query(None),
    branch_code: Optional[str] = Query(None),
    status: Optional[str] = Query("all"),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    RGM110C / RGR110C: ปรับปรุงและรายงานรหัสเริ่มต้นของระบบทะเบียน
    Source: PAYCDE / BIKCDE
    """
    sql_check = text('SELECT COUNT(*) FROM iszdta."PAYCDE"')
    cnt = db.execute(sql_check).scalar() or 0

    if cnt == 0:
        # Seed standard default rates if empty so the screen immediately works with rich AS/400 data
        defaults = [
            ("00", "RG01", "FKH905", "ค่าจดทะเบียนรถกระบะ 4 ประตู", 3300.0, 835.0, 4500.0),
            ("00", "RG02", "FKC709", "ค่าจดทะเบียนรถปิคอัพตอนเดียว", 3000.0, 500.0, 4000.0),
            ("00", "RG03", "FLR909", "ค่าจดทะเบียนรถยนต์นั่งส่วนบุคคล", 3500.0, 950.0, 4800.0),
            ("00", "RG04", "FLT292", "ค่าจดทะเบียนรถบรรทุก 4 ล้อ", 3200.0, 750.0, 4200.0),
            ("00", "RG05", "FKK746", "ค่าต่อภาษีและ พ.ร.บ. ประจำปี", 1800.0, 645.21, 2800.0),
            ("00", "RG06", "FLD835", "ค่าธรรมเนียมโอนกรรมสิทธิ์รถ", 1200.0, 350.0, 1800.0),
        ]
        for idx, (cid, cno, pcode, tname, exp, oth, inc) in enumerate(defaults, 1):
            db.execute(text("""
                INSERT INTO iszdta."PAYCDE" (
                    "CDEFMT", "CDECID", "CDECNO", "CDETNM", "CDEENM", "CDESTS",
                    "CDEVA1", "CDEVA2", "CDEPCT", "CDESEQ"
                ) VALUES (
                    '1', :cid, :cno, :tnm, :enm, 'A', :va1, :va2, :pct, :seq
                )
            """), {
                "cid": cid,
                "cno": cno,
                "tnm": tname,
                "enm": pcode,
                "va1": inc,
                "va2": exp,
                "pct": oth,
                "seq": idx,
            })
        db.commit()

    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if branch_code and branch_code != "ALL":
        conditions.append('TRIM("CDECID") = :brn')
        params["brn"] = branch_code.strip()

    if status and status != "all":
        conditions.append('TRIM("CDESTS") = :sts')
        params["sts"] = "A" if status in ("A", "active", "ใช้งาน") else "I"

    if search:
        s = f"%{search.strip()}%"
        conditions.append('("CDECNO" ILIKE :s OR "CDETNM" ILIKE :s OR "CDEENM" ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            "CDESEQ" as record_no,
            TRIM("CDECID") as branch_code,
            TRIM("CDECNO") as code_no,
            TRIM("CDEENM") as product_code,
            TRIM("CDETNM") as thai_name,
            COALESCE("CDEVA2", 0) as expense_reg,
            COALESCE("CDEPCT", 0) as expense_other,
            COALESCE("CDEVA1", 0) as income_reg,
            TRIM(COALESCE("CDESTS", 'A')) as status
        FROM iszdta."PAYCDE"
        WHERE {where_clause}
        ORDER BY (CASE WHEN TRIM("CDECNO") ~ '^[0-9]' THEN 2 ELSE 1 END), "CDESEQ" ASC, "CDECNO" ASC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(sql, params).mappings().fetchall()

    items = []
    for r in rows:
        items.append({
            "record_no": int(r["record_no"] or 0),
            "branch_code": r["branch_code"] or "00",
            "code_no": r["code_no"],
            "product_code": r["product_code"],
            "thai_name": r["thai_name"],
            "expense_reg": float(r["expense_reg"]),
            "expense_other": float(r["expense_other"]),
            "income_reg": float(r["income_reg"]),
            "status": "ใช้งาน (Active)" if r["status"] == "A" else "ยกเลิก (Inactive)",
            "raw_status": r["status"],
        })

    return {"items": items, "total": len(items)}


@router.post("/rates")
def save_registration_rate(
    req: RateItemRequest,
    db: Session = Depends(get_db),
):
    """
    RGM110C: บันทึก/ปรับปรุงรหัสเริ่มต้นระบบทะเบียน
    """
    now = datetime.now()
    cur_ymd = int(now.strftime("%y%m%d"))
    cur_time = int(now.strftime("%H%M%S"))
    branch_val = req.branch_code.strip() if req.branch_code else "00"

    sql_check = text('SELECT COUNT(*) FROM iszdta."PAYCDE" WHERE TRIM("CDECNO") = TRIM(:cno)')
    exists = db.execute(sql_check, {"cno": req.code_no.strip()}).scalar() or 0

    if exists > 0:
        sql_update = text("""
            UPDATE iszdta."PAYCDE"
            SET "CDETNM" = :tnm, 
                "CDEENM" = :enm, 
                "CDEVA1" = :va1, 
                "CDEVA2" = :va2, 
                "CDEPCT" = :pct, 
                "CDESTS" = :sts,
                "CDEUPD" = :upd,
                "CDEUPT" = :upt,
                "CDEUSR" = 'ADMIN'
            WHERE TRIM("CDECNO") = TRIM(:cno)
        """)
        db.execute(sql_update, {
            "tnm": req.thai_name[:40],
            "enm": req.product_code[:35],
            "va1": req.income_reg,
            "va2": req.expense_reg,
            "pct": req.expense_other,
            "sts": req.status[:1],
            "upd": cur_ymd,
            "upt": cur_time,
            "cno": req.code_no.strip(),
        })
        msg = f"แก้ไขรหัสค่าใช้จ่าย {req.code_no} เรียบร้อยแล้ว"
    else:
        sql_seq = text('SELECT COALESCE(MAX("CDESEQ"), 0) + 1 FROM iszdta."PAYCDE"')
        next_seq = db.execute(sql_seq).scalar() or 1
        sql_insert = text("""
            INSERT INTO iszdta."PAYCDE" (
                "CDEFMT", "CDECID", "CDECNO", "CDETNM", "CDEENM", "CDESTS",
                "CDEVA1", "CDEVA2", "CDEPCT", "CDESEQ", "CDEUPD", "CDEUPT", "CDEUSR"
            ) VALUES (
                '1', :cid, :cno, :tnm, :enm, :sts, :va1, :va2, :pct, :seq, :upd, :upt, 'ADMIN'
            )
        """)
        db.execute(sql_insert, {
            "cid": branch_val[:3],
            "cno": req.code_no.strip()[:5],
            "tnm": req.thai_name[:40],
            "enm": req.product_code[:35],
            "sts": req.status[:1],
            "va1": req.income_reg,
            "va2": req.expense_reg,
            "pct": req.expense_other,
            "seq": next_seq,
            "upd": cur_ymd,
            "upt": cur_time,
        })
        msg = f"เพิ่มรหัสค่าใช้จ่าย {req.code_no} เรียบร้อยแล้ว"

    db.commit()
    return {"success": True, "message": msg}


@router.post("/rates/{code_no}/toggle-status")
def toggle_registration_rate_status(
    code_no: str,
    db: Session = Depends(get_db),
):
    """
    RGM110C: สลับสถานะ Active / Inactive รหัสเริ่มต้นงานทะเบียน
    """
    sql_get = text('SELECT "CDESTS" FROM iszdta."PAYCDE" WHERE TRIM("CDECNO") = TRIM(:cno)')
    cur_sts = db.execute(sql_get, {"cno": code_no.strip()}).scalar()
    if not cur_sts:
        raise HTTPException(status_code=404, detail=f"ไม่พบรหัส {code_no}")

    new_sts = "I" if cur_sts == "A" else "A"
    now = datetime.now()
    sql_upd = text("""
        UPDATE iszdta."PAYCDE"
        SET "CDESTS" = :sts, "CDEUPD" = :upd, "CDEUPT" = :upt, "CDEUSR" = 'ADMIN'
        WHERE TRIM("CDECNO") = TRIM(:cno)
    """)
    db.execute(sql_upd, {
        "sts": new_sts,
        "upd": int(now.strftime("%y%m%d")),
        "upt": int(now.strftime("%H%M%S")),
        "cno": code_no.strip(),
    })
    db.commit()
    return {
        "success": True,
        "code_no": code_no,
        "status": "ใช้งาน (Active)" if new_sts == "A" else "ยกเลิก (Inactive)",
        "raw_status": new_sts,
        "message": f"เปลี่ยนสถานะรหัส {code_no} เป็น {'ใช้งาน' if new_sts == 'A' else 'ยกเลิก'} สำเร็จ"
    }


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


# ─── 3. RGM220C: บันทึก/แก้ไข เคลียร์เงินทะเบียน (Registration Clearance - BIKAM7) ──
@router.get("/clearances")
def list_registration_clearances(
    search: Optional[str] = Query(None, description="Search doc no, customer, chassis, plate"),
    status: Optional[str] = Query(None, description="A or C"),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    RGM220C: บันทึก/แก้ไข เคลียร์เงินทะเบียน
    Source: BIKAM7 joined with BIKCM1 (92 rows)
    """
    conditions = ["1=1"]
    lim = limit if isinstance(limit, int) else 500
    off = offset if isinstance(offset, int) else 0
    params: Dict[str, Any] = {"limit": lim, "offset": off}

    if status and isinstance(status, str) and status.upper() != "ALL":
        conditions.append('TRIM(m."STSAM7") = :st')
        params["st"] = status.strip().upper()

    if from_date and isinstance(from_date, str):
        f_date = parse_date_to_as400(from_date)
        if f_date:
            conditions.append('m."IDTAM7" >= :f_date')
            params["f_date"] = f_date

    if to_date and isinstance(to_date, str):
        t_date = parse_date_to_as400(to_date)
        if t_date:
            conditions.append('m."IDTAM7" <= :t_date')
            params["t_date"] = t_date

    if search and isinstance(search, str):
        s = f"%{search.strip()}%"
        conditions.append('(m."DNOAM7"::text ILIKE :s OR m."CNOAM7" ILIKE :s OR c."TNMCM1" ILIKE :s OR m."SERAM7" ILIKE :s OR m."RNOAM7" ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f"""
        SELECT COUNT(*) as total_count, COALESCE(SUM(m."ABLAM7"), 0) as total_amount
        FROM iszdta."BIKAM7" m
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(m."CNOAM7") = TRIM(c."CNOCM1")
        WHERE {where_clause}
    """)
    totals = db.execute(sql_count, params).mappings().first()
    total_count = totals["total_count"] if totals else 0
    total_amount = float(totals["total_amount"]) if totals else 0.0

    sql = text(f"""
        SELECT 
            m."CMPAM7" as company_code,
            m."BRNAM7" as branch_code,
            m."DNOAM7" as doc_no,
            TRIM(COALESCE(m."DCDAM7", '424')) as doc_code,
            TRIM(m."CNOAM7") as customer_code,
            COALESCE(TRIM(c."TNMCM1"), 'ลูกค้าทั่วไป (' || TRIM(m."CNOAM7") || ')') as customer_name,
            TRIM(COALESCE(m."SERAM7", '')) as chassis_no,
            TRIM(COALESCE(m."STYAM7", '')) as model_code,
            TRIM(COALESCE(m."RCNAM7", '')) as plate_category,
            TRIM(COALESCE(m."RNOAM7", '')) as plate_number,
            TRIM(COALESCE(m."PRVAM7", '')) as province_code,
            COALESCE(m."ARSAM7", 0) as reg_fee,
            COALESCE(m."ARAAM7", 0) as road_tax,
            COALESCE(m."AOAAM7", 0) as service_fee,
            COALESCE(m."ABLAM7", 0) as total_amount,
            m."IDTAM7" as reg_date_num,
            m."RVDAM7" as expiry_date_num,
            TRIM(COALESCE(m."STSAM7", 'A')) as status
        FROM iszdta."BIKAM7" m
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(m."CNOAM7") = TRIM(c."CNOCM1")
        WHERE {where_clause}
        ORDER BY 
            (CASE WHEN TRIM(m."CNOAM7") ~ '^[0-9]' THEN 2 ELSE 1 END),
            TRIM(m."CNOAM7") ASC,
            m."DNOAM7" DESC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(sql, params).mappings().fetchall()

    items = []
    for r in rows:
        plate = f"{r['plate_category']} {r['plate_number']}".strip()
        items.append({
            "company_code": (r["company_code"] or "").strip(),
            "branch_code": (r["branch_code"] or "").strip(),
            "doc_no": str(int(r["doc_no"])) if r["doc_no"] is not None else "",
            "doc_code": r["doc_code"],
            "customer_code": r["customer_code"],
            "customer_name": r["customer_name"],
            "chassis_no": r["chassis_no"],
            "model_code": r["model_code"],
            "plate_no": plate or "-",
            "province_code": r["province_code"],
            "reg_fee": float(r["reg_fee"]),
            "road_tax": float(r["road_tax"]),
            "service_fee": float(r["service_fee"]),
            "total_amount": float(r["total_amount"]),
            "reg_date": format_as400_date(r["reg_date_num"]),
            "expiry_date": format_as400_date(r["expiry_date_num"]),
            "status": "จดทะเบียนแล้ว" if r["status"] == "C" else "รอดำเนินการ",
            "raw_status": r["status"],
        })

    return {
        "items": items,
        "total": total_count,
        "total_amount": total_amount,
        "limit": limit,
        "offset": offset,
    }


@router.post("/clearances")
def create_registration_clearance(
    req: RegistrationClearanceRequest,
    db: Session = Depends(get_db),
):
    """
    RGM220C: บันทึกข้อมูลการจดทะเบียนและเคลียร์เงิน
    """
    sql_seq = text('SELECT COALESCE(MAX("DNOAM7"), 20000) FROM iszdta."BIKAM7"')
    max_no = db.execute(sql_seq).scalar() or 20000
    new_doc_no = int(max_no) + 1

    d_date = parse_date_to_as400(req.doc_date) or int(datetime.now().strftime("%y%m%d"))
    exp_date = parse_date_to_as400(req.expiry_date) or (d_date + 10000)  # +1 year

    tot = Decimal(str(req.total_amount or (req.reg_fee + req.road_tax + req.service_fee)))

    sql_insert = text("""
        INSERT INTO iszdta."BIKAM7" (
            "CMPAM7", "BRNAM7", "YARAM7", "CNOAM7", "DCDAM7",
            "DNOAM7", "SEQAM7", "IDTAM7", "SERAM7", "STYAM7",
            "RCNAM7", "RNOAM7", "PRVAM7", "ARSAM7", "ARAAM7",
            "AOAAM7", "ABLAM7", "RVDAM7", "STSAM7"
        ) VALUES (
            :cmp, :brn, :yar, :cno, '424',
            :dno, 1, :dt, :ser, :sty,
            :rcn, :rno, :prv, :ars, :ara,
            :aoa, :abl, :rvd, 'C'
        )
    """)
    db.execute(sql_insert, {
        "cmp": req.company_code[:2],
        "brn": req.branch_code[:2],
        "yar": int(str(d_date)[:2]),
        "cno": req.customer_code.strip()[:7],
        "dno": new_doc_no,
        "dt": d_date,
        "ser": req.chassis_no[:20],
        "sty": req.model_code[:20],
        "rcn": req.plate_category[:3],
        "rno": req.plate_number[:10],
        "prv": req.province_code[:2],
        "ars": req.reg_fee,
        "ara": req.road_tax,
        "aoa": req.service_fee,
        "abl": tot,
        "rvd": exp_date,
    })
    db.commit()

    return {
        "success": True,
        "doc_no": str(new_doc_no),
        "total_amount": float(tot),
        "message": f"บันทึกข้อมูลจดทะเบียนเลขที่ {new_doc_no} (ทะเบียน {req.plate_category} {req.plate_number}) สำเร็จ",
    }


# ─── 4. RGM270C: เช็คหักบัญชีธนาคาร ตามเลขที่เช็ค (BIKRT7 - 37 rows) ──────────
@router.get("/cheques")
def list_registration_cheques(
    search: Optional[str] = Query(None),
    bank_code: Optional[str] = Query(None),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    limit: int = Query(200, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    RGM270C: บันทึก/แก้ไข เช็คหักบัญชีธนาคาร ตามเลขที่เช็ค
    Source: BIKRT7 (37 rows)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if bank_code:
        conditions.append('TRIM(m."BAKRT7") = :bnk')
        params["bnk"] = bank_code.strip()

    f_date = parse_date_to_as400(from_date)
    if f_date:
        conditions.append('m."IDTRT7" >= :f_date')
        params["f_date"] = f_date

    t_date = parse_date_to_as400(to_date)
    if t_date:
        conditions.append('m."IDTRT7" <= :t_date')
        params["t_date"] = t_date

    if search:
        s = f"%{search.strip()}%"
        conditions.append('(m."DNORT7"::text ILIKE :s OR m."CNORT7" ILIKE :s OR c."TNMCM1" ILIKE :s OR m."BAKRT7" ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f"""
        SELECT COUNT(*) as total_count, COALESCE(SUM(m."AMTRT7"), 0) as total_amount
        FROM iszdta."BIKRT7" m
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(m."CNORT7") = TRIM(c."CNOCM1")
        WHERE {where_clause}
    """)
    totals = db.execute(sql_count, params).mappings().first()
    total_count = totals["total_count"] if totals else 0
    total_amount = float(totals["total_amount"]) if totals else 0.0

    sql = text(f"""
        SELECT 
            m."CMPRT7" as company_code,
            m."BRNRT7" as branch_code,
            m."DNORT7" as cheque_no,
            m."IDTRT7" as cheque_date_num,
            m."DDTRT7" as due_date_num,
            TRIM(COALESCE(m."BAKRT7", '')) as bank_code,
            TRIM(m."CNORT7") as customer_code,
            COALESCE(TRIM(c."TNMCM1"), 'ลูกค้าทั่วไป (' || TRIM(m."CNORT7") || ')') as customer_name,
            COALESCE(m."AMTRT7", 0) as amount,
            TRIM(COALESCE(m."STSRT7", 'A')) as status
        FROM iszdta."BIKRT7" m
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(m."CNORT7") = TRIM(c."CNOCM1")
        WHERE {where_clause}
        ORDER BY 
            (CASE WHEN TRIM(m."CNORT7") ~ '^[0-9]' THEN 2 ELSE 1 END),
            TRIM(m."CNORT7") ASC,
            m."DNORT7" DESC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(sql, params).mappings().fetchall()

    items = []
    for r in rows:
        items.append({
            "company_code": (r["company_code"] or "").strip(),
            "branch_code": (r["branch_code"] or "").strip(),
            "cheque_no": str(int(r["cheque_no"])) if r["cheque_no"] is not None else "",
            "cheque_date": format_as400_date(r["cheque_date_num"]),
            "due_date": format_as400_date(r["due_date_num"]),
            "bank_code": r["bank_code"],
            "customer_code": r["customer_code"],
            "customer_name": r["customer_name"],
            "amount": float(r["amount"]),
            "status": "หักบัญชีแล้ว" if r["status"] == "C" else "รอหักบัญชี",
            "raw_status": r["status"],
        })

    return {
        "items": items,
        "total": total_count,
        "total_amount": total_amount,
        "limit": limit,
        "offset": offset,
    }


@router.post("/cheques/clear")
def clear_registration_cheque(
    req: ChequeClearanceRequest,
    db: Session = Depends(get_db),
):
    """
    RGM270C Action: บันทึกหักบัญชีธนาคารตามเลขที่เช็ค
    """
    sql_upd = text("""
        UPDATE iszdta."BIKRT7"
        SET "STSRT7" = 'C'
        WHERE "DNORT7"::text = :chk
    """)
    res = db.execute(sql_upd, {"chk": req.cheque_no.strip()})
    db.commit()

    return {
        "success": True,
        "message": f"บันทึกหักบัญชีเช็คเลขที่ {req.cheque_no} สำเร็จ",
        "rows_affected": res.rowcount,
    }


# ─── 5. RGR310C: ค่าทะเบียนที่ยังไม่คืนเงินทดรองจ่าย (Pending Refund Advances) ─
@router.get("/reports/pending-refunds")
def report_pending_refund_advances(
    search: Optional[str] = Query(None),
    customer_code: Optional[str] = Query(None),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    limit: int = Query(200, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    RGR310C: รายงาน ค่าทะเบียนที่ยังไม่คืนเงินทดรองจ่าย
    Source: BIKAM6 (11 rows)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if customer_code:
        conditions.append('TRIM(m."CNOAM6") ILIKE :cust')
        params["cust"] = f"%{customer_code.strip()}%"

    f_date = parse_date_to_as400(from_date)
    if f_date:
        conditions.append('m."IDTAM6" >= :f_date')
        params["f_date"] = f_date

    t_date = parse_date_to_as400(to_date)
    if t_date:
        conditions.append('m."IDTAM6" <= :t_date')
        params["t_date"] = t_date

    if search:
        s = f"%{search.strip()}%"
        conditions.append('(m."DNOAM6"::text ILIKE :s OR m."CNOAM6" ILIKE :s OR c."TNMCM1" ILIKE :s OR m."SERAM6" ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f"""
        SELECT COUNT(*) as total_count, COALESCE(SUM(m."ARGAM6"), 0) as total_advance, COALESCE(SUM(m."ARSAM6"), 0) as total_expense
        FROM iszdta."BIKAM6" m
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(m."CNOAM6") = TRIM(c."CNOCM1")
        WHERE {where_clause}
    """)
    totals = db.execute(sql_count, params).mappings().first()
    total_count = totals["total_count"] if totals else 0
    total_advance = float(totals["total_advance"]) if totals else 0.0

    sql = text(f"""
        SELECT 
            m."DNOAM6" as advance_no,
            TRIM(COALESCE(m."DCDAM6", '423')) as doc_code,
            TRIM(m."CNOAM6") as customer_code,
            COALESCE(TRIM(c."TNMCM1"), 'ลูกค้าทั่วไป (' || TRIM(m."CNOAM6") || ')') as customer_name,
            TRIM(COALESCE(m."SERAM6", '')) as chassis_no,
            TRIM(COALESCE(m."STYAM6", '')) as model_code,
            m."ORDAM6" as order_no,
            m."IDTAM6" as doc_date_num,
            COALESCE(m."ARSAM6", 0) as expense_amount,
            COALESCE(m."ARGAM6", 0) as advance_amount,
            COALESCE(m."ABLAM6", 0) as balance_amount,
            TRIM(COALESCE(m."STSAM6", 'A')) as status
        FROM iszdta."BIKAM6" m
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(m."CNOAM6") = TRIM(c."CNOCM1")
        WHERE {where_clause}
        ORDER BY 
            (CASE WHEN TRIM(m."CNOAM6") ~ '^[0-9]' THEN 2 ELSE 1 END),
            TRIM(m."CNOAM6") ASC,
            m."DNOAM6" ASC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(sql, params).mappings().fetchall()

    items = []
    for r in rows:
        items.append({
            "advance_no": str(int(r["advance_no"])) if r["advance_no"] is not None else "",
            "doc_code": r["doc_code"],
            "customer_code": r["customer_code"],
            "customer_name": r["customer_name"],
            "chassis_no": r["chassis_no"],
            "model_code": r["model_code"],
            "order_no": str(int(r["order_no"])) if r["order_no"] is not None else "",
            "doc_date": format_as400_date(r["doc_date_num"]),
            "expense_amount": float(r["expense_amount"]),
            "advance_amount": float(r["advance_amount"]),
            "balance_amount": float(r["balance_amount"]),
            "status": "ยังไม่คืนเงินทดรอง" if float(r["balance_amount"]) == 0 else "คืนเงินแล้ว",
        })

    return {
        "title": "รายงานค่าทะเบียนที่ยังไม่คืนเงินทดรองจ่าย (RGR310C)",
        "items": items,
        "total_records": total_count,
        "total_advance": total_advance,
    }


# ─── 6. RGR320C: รายงาน สถานะค่าจดทะเบียน (Registration Status) ────────────────
@router.get("/reports/status")
def report_registration_status(
    search: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    limit: int = Query(200, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    RGR320C: รายงาน สถานะค่าจดทะเบียน
    Source: BIKAM7
    """
    s_val = search if isinstance(search, str) else None
    st_val = status if isinstance(status, str) else None
    fd_val = from_date if isinstance(from_date, str) else None
    td_val = to_date if isinstance(to_date, str) else None
    lim_val = limit if isinstance(limit, int) else 200
    off_val = offset if isinstance(offset, int) else 0

    return list_registration_clearances(
        search=s_val,
        status=st_val,
        from_date=fd_val,
        to_date=td_val,
        limit=lim_val,
        offset=off_val,
        db=db,
    )


# ─── 7. RGR330C: รายงาน เคลื่อนไหวจดทะเบียน (Registration Activity Movements) ──
@router.get("/reports/movements")
def report_registration_movements(
    search: Optional[str] = Query(None),
    customer_code: Optional[str] = Query(None),
    payment_type: Optional[str] = Query(None),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    RGR330C: รายงาน เคลื่อนไหวจดทะเบียน
    Source: BIKAM5 (Payments) + BIKAM7 (Registration)
    """
    s_val = search if isinstance(search, str) else None
    c_val = customer_code if isinstance(customer_code, str) else None
    p_val = payment_type if isinstance(payment_type, str) else None
    fd_val = from_date if isinstance(from_date, str) else None
    td_val = to_date if isinstance(to_date, str) else None
    lim_val = limit if isinstance(limit, int) else 500
    off_val = offset if isinstance(offset, int) else 0

    return list_registration_payments(
        search=s_val,
        customer_code=c_val,
        payment_type=p_val,
        from_date=fd_val,
        to_date=td_val,
        limit=lim_val,
        offset=off_val,
        db=db,
    )


# ─── 8. RGR340C: รายงาน การจดทะเบียน ประจำเดือน (Monthly Vehicle Registration) ──
@router.get("/reports/monthly")
def report_monthly_registration(
    year_month: Optional[str] = Query(None, description="YYMM e.g. 2601, 2602, 2603"),
    db: Session = Depends(get_db),
):
    """
    RGR340C: รายงาน การจดทะเบียน ประจำเดือน
    Source: BIKAM7
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {}

    if year_month:
        ym = int(year_month.strip())
        conditions.append('FLOOR(m."IDTAM7" / 100) = :ym')
        params["ym"] = ym

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            m."DNOAM7" as doc_no,
            m."CNOAM7" as customer_code,
            COALESCE(TRIM(c."TNMCM1"), 'ลูกค้าทั่วไป (' || TRIM(m."CNOAM7") || ')') as customer_name,
            TRIM(COALESCE(m."SERAM7", '')) as chassis_no,
            TRIM(COALESCE(m."STYAM7", '')) as model_code,
            TRIM(COALESCE(m."RCNAM7", '')) as plate_category,
            TRIM(COALESCE(m."RNOAM7", '')) as plate_number,
            COALESCE(m."ARSAM7", 0) as reg_fee,
            COALESCE(m."ARAAM7", 0) as road_tax,
            COALESCE(m."AOAAM7", 0) as service_fee,
            COALESCE(m."ABLAM7", 0) as total_amount,
            m."IDTAM7" as reg_date_num,
            m."RVDAM7" as expiry_date_num
        FROM iszdta."BIKAM7" m
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(m."CNOAM7") = TRIM(c."CNOCM1")
        WHERE {where_clause}
        ORDER BY m."IDTAM7" ASC, m."DNOAM7" ASC
    """)
    rows = db.execute(sql, params).mappings().fetchall()

    items = []
    tot_reg = Decimal("0.00")
    tot_tax = Decimal("0.00")
    tot_svc = Decimal("0.00")
    tot_all = Decimal("0.00")

    for r in rows:
        rf = Decimal(str(r["reg_fee"]))
        rt = Decimal(str(r["road_tax"]))
        sf = Decimal(str(r["service_fee"]))
        tot = Decimal(str(r["total_amount"]))

        tot_reg += rf
        tot_tax += rt
        tot_svc += sf
        tot_all += tot

        plate = f"{r['plate_category']} {r['plate_number']}".strip()
        items.append({
            "doc_no": str(int(r["doc_no"])) if r["doc_no"] is not None else "",
            "customer_code": r["customer_code"].strip(),
            "customer_name": r["customer_name"].strip(),
            "chassis_no": r["chassis_no"],
            "model_code": r["model_code"],
            "plate_no": plate or "-",
            "reg_fee": float(rf),
            "road_tax": float(rt),
            "service_fee": float(sf),
            "total_amount": float(tot),
            "reg_date": format_as400_date(r["reg_date_num"]),
            "expiry_date": format_as400_date(r["expiry_date_num"]),
        })

    return {
        "title": "รายงานการจดทะเบียน ประจำเดือน (RGR340C)",
        "items": items,
        "total_records": len(items),
        "total_reg_fee": float(tot_reg),
        "total_road_tax": float(tot_tax),
        "total_service_fee": float(tot_svc),
        "total_amount": float(tot_all),
    }
