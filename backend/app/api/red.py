"""
Red Plates Management (RED - System 11) API Router
Blueprint: IBM AS/400 Library ISZLIB/REDSRC
Programs: RPM110C, RPM210C, RPM220C, RPM230C, RPM240C, RPR310C, RPR320C, RPR330C, RPR340C, RPR350C, RPR370C
Database: PostgreSQL schema iszdta (BIKRM1, BIKYM4, BIKYM5, BIKYM1, BIKRT7, BIKAM6, BIKCM1, BIKCDE)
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
class RedPlateCreateRequest(BaseModel):
    company_code: str = "99"
    plate_prefix: str = "ก"
    plate_no: int
    province_code: str = "01"
    deposit_amount: float = 3000.0
    fee_amount: float = 0.0
    book_no: Optional[str] = None
    branch_code: str = "00"
    is_available: bool = True


class RedPlateDepositCreateRequest(BaseModel):
    company_code: str = "99"
    branch_code: str = "00"
    customer_code: str
    order_no: Optional[str] = "0"
    chassis_no: Optional[str] = ""
    deposit_date: Optional[str] = None
    amount: float = 3000.0
    payment_type: str = "L"  # L=Cash, C=Cheque, T=Transfer
    bank_code: Optional[str] = "SSR"
    cheque_no: Optional[str] = None


class RedPlateAdvanceCreateRequest(BaseModel):
    company_code: str = "99"
    branch_code: str = "00"
    customer_code: str
    advance_date: Optional[str] = None
    amount: float = 3000.0
    chassis_no: Optional[str] = ""
    payment_type: str = "L"
    bank_code: Optional[str] = "SSR"
    cheque_no: Optional[str] = None


class RedPlateRefundCreateRequest(BaseModel):
    company_code: str = "99"
    branch_code: str = "00"
    customer_code: str
    customer_name: Optional[str] = None
    refund_date: Optional[str] = None
    amount: float = 3000.0
    chassis_no: Optional[str] = ""
    engine_no: Optional[str] = ""
    red_plate_no: Optional[str] = ""
    adv_pay_no: Optional[str] = ""
    payment_type: str = "L"
    bank_code: Optional[str] = "SSR"
    cheque_no: Optional[str] = None


class RedPlateChequeClearRequest(BaseModel):
    cheque_no: Optional[str] = None
    cheque_nos: Optional[List[str]] = None
    clear_date: Optional[str] = None
    bank_code: str = "SCB"


class RedPlateChequeCancelClearRequest(BaseModel):
    cheque_no: Optional[str] = None
    cheque_nos: Optional[List[str]] = None
    cancel_date: Optional[str] = None


# ─── Prompt F4 Lookup Endpoints ──────────────────────────────────────────────
@router.get("/lookup/customers")
def lookup_customers(
    search: Optional[str] = Query(None),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    Prompt F4 Lookup: ค้นหารหัสลูกค้าและชื่อลูกค้า (BIKCM1)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}
    if search and isinstance(search, str) and search.strip():
        s = f"%{search.strip()}%"
        conditions.append('(TRIM(c."CNOCM1") ILIKE :s OR TRIM(c."TNMCM1") ILIKE :s OR TRIM(c."TA1CM1") ILIKE :s)')
        params["s"] = s
    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            TRIM(c."CNOCM1") as customer_code,
            TRIM(COALESCE(c."TNMCM1", '')) as customer_name,
            TRIM(COALESCE(c."TA1CM1", '')) as address_line1,
            TRIM(COALESCE(c."TA2CM1", '')) as address_line2,
            TRIM(COALESCE(c."STSCM1", 'A')) as status
        FROM iszdta."BIKCM1" c
        WHERE {where_clause}
        ORDER BY 
            (CASE WHEN TRIM(c."CNOCM1") ~ '^[0-9]' THEN 2 ELSE 1 END),
            TRIM(c."CNOCM1") ASC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(sql, params).mappings().fetchall()

    sql_count = text(f'SELECT COUNT(*) FROM iszdta."BIKCM1" c WHERE {where_clause}')
    total = db.execute(sql_count, params).scalar() or 0
    return {
        "items": [
            {
                "customer_code": r["customer_code"],
                "customer_name": r["customer_name"],
                "address": f"{r['address_line1']} {r['address_line2']}".strip(),
                "status": "ปกติ (Active)" if r["status"] == "A" else "ยกเลิก (Inactive)",
            }
            for r in rows
        ],
        "total": total,
        "limit": limit,
        "offset": offset,
    }


@router.get("/lookup/chassis")
def lookup_chassis(
    search: Optional[str] = Query(None),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    """
    Prompt F4 Lookup: ค้นหาเลขคัสซี / ตัวถัง (BIKSTY / BIKST3 / BIKYM4)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit}
    if search and isinstance(search, str) and search.strip():
        s = f"%{search.strip()}%"
        conditions.append('(TRIM(s."SERSTY") ILIKE :s OR TRIM(s."CNOSTY") ILIKE :s)')
        params["s"] = s
    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT DISTINCT ON (TRIM(s."SERSTY"))
            TRIM(s."SERSTY") as chassis_no,
            TRIM(COALESCE(s."CNOSTY", '')) as customer_code,
            COALESCE(TRIM(c."TNMCM1"), '') as customer_name
        FROM iszdta."BIKSTY" s
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(s."CNOSTY") = TRIM(c."CNOCM1")
        WHERE {where_clause} AND TRIM(s."SERSTY") != ''
        ORDER BY TRIM(s."SERSTY") ASC
        LIMIT :limit
    """)
    rows = db.execute(sql, params).mappings().fetchall()
    return {
        "items": [
            {
                "chassis_no": r["chassis_no"],
                "customer_code": r["customer_code"],
                "customer_name": r["customer_name"],
            }
            for r in rows
        ]
    }


@router.get("/lookup/available-plates")
def lookup_available_plates(
    search: Optional[str] = Query(None),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    """
    Prompt F4 Lookup: ดึงรายการป้ายแดงที่ว่าง พร้อมใช้งาน (BIKRM1 where AVLRM1='Y')
    """
    conditions = ['r."AVLRM1" = \'Y\'']
    params: Dict[str, Any] = {"limit": limit}
    if search and isinstance(search, str) and search.strip():
        s = f"%{search.strip()}%"
        conditions.append('(TRIM(r."REGRM1") ILIKE :s OR CAST(r."RGNRM1" AS TEXT) ILIKE :s)')
        params["s"] = s
    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            TRIM(r."REGRM1") as prefix,
            r."RGNRM1" as plate_no,
            TRIM(COALESCE(r."PRVRM1", '01')) as province_code,
            COALESCE(r."PATRM1", 3000) as deposit_amount,
            TRIM(COALESCE(r."PMNRM1", '')) as book_no
        FROM iszdta."BIKRM1" r
        WHERE {where_clause}
        ORDER BY TRIM(r."REGRM1") ASC, r."RGNRM1" ASC
        LIMIT :limit
    """)
    rows = db.execute(sql, params).mappings().fetchall()
    return {
        "items": [
            {
                "prefix": r["prefix"],
                "plate_no": str(int(r["plate_no"])),
                "full_plate": f"{r['prefix']} {int(r['plate_no'])}",
                "province_code": r["province_code"],
                "deposit_amount": float(r["deposit_amount"]),
                "book_no": r["book_no"] or "-",
            }
            for r in rows
        ]
    }


@router.get("/lookup/banks")
def lookup_banks():
    """
    Prompt F4 Lookup: รหัสธนาคารมาตรฐาน
    """
    return {
        "items": [
            {"code": "SCB", "name": "ธนาคารไทยพาณิชย์ (SCB)"},
            {"code": "BBL", "name": "ธนาคารกรุงเทพ (BBL)"},
            {"code": "KBANK", "name": "ธนาคารกสิกรไทย (KBANK)"},
            {"code": "KTB", "name": "ธนาคารกรุงไทย (KTB)"},
            {"code": "BAY", "name": "ธนาคารกรุงศรีอยุธยา (BAY)"},
            {"code": "TTB", "name": "ธนาคารทหารไทยธนชาต (TTB)"},
            {"code": "GSB", "name": "ธนาคารออมสิน (GSB)"},
            {"code": "SSR", "name": "เงินสดย่อยสำนักงาน (SSR)"},
        ]
    }


# ─── 1. RPM110C: กำหนดค่าเริ่มต้นทะเบียนป้ายแดง (Master BIKRM1 - 574 rows) ─────
@router.get("/plates")
def list_red_plates_master(
    search: Optional[str] = Query(None),
    available_only: Optional[str] = Query(None, description="Y or N"),
    prefix: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    RPM110C / RPR310C: กำหนดค่าเริ่มต้น และรายงานทะเบียนป้ายแดงคงเหลือ
    Source: BIKRM1 (574 rows)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if available_only:
        conditions.append('TRIM(r."AVLRM1") = :avl')
        params["avl"] = available_only.strip().upper()

    if prefix and prefix != "ALL":
        conditions.append('TRIM(r."REGRM1") = :pfx')
        params["pfx"] = prefix.strip()

    if search:
        s = f"%{search.strip()}%"
        conditions.append('(TRIM(r."REGRM1") ILIKE :s OR CAST(r."RGNRM1" AS TEXT) ILIKE :s OR TRIM(r."PMNRM1") ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f"""
        SELECT COUNT(*) as total_count, COALESCE(SUM(r."PATRM1"), 0) as total_deposit
        FROM iszdta."BIKRM1" r
        WHERE {where_clause}
    """)
    totals = db.execute(sql_count, params).mappings().first()
    total_count = totals["total_count"] if totals else 0
    total_deposit = float(totals["total_deposit"]) if totals else 0.0

    sql = text(f"""
        SELECT 
            TRIM(COALESCE(r."STSRM1", 'A')) as status,
            TRIM(COALESCE(r."CMPRM1", '99')) as company_code,
            TRIM(COALESCE(r."BRNRM1", '00')) as branch_code,
            TRIM(COALESCE(r."DEPRM1", '01')) as department,
            TRIM(COALESCE(r."REGRM1", '')) as plate_prefix,
            r."RGNRM1" as plate_no,
            TRIM(COALESCE(r."PRVRM1", '01')) as province_code,
            r."PDTRM1" as purchase_date_num,
            COALESCE(r."PATRM1", 0) as deposit_amount,
            COALESCE(r."OATRM1", 0) as fee_amount,
            TRIM(COALESCE(r."AVLRM1", 'Y')) as available_flag,
            TRIM(COALESCE(r."PMNRM1", '')) as book_no
        FROM iszdta."BIKRM1" r
        WHERE {where_clause}
        ORDER BY 
            (CASE WHEN TRIM(r."REGRM1") ~ '^[0-9]' THEN 2 ELSE 1 END),
            TRIM(r."REGRM1") ASC,
            r."RGNRM1" ASC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(sql, params).mappings().fetchall()

    items = []
    for r in rows:
        pnum = int(r["plate_no"]) if r["plate_no"] is not None else 0
        pfx = r["plate_prefix"]
        full_plate = f"{pfx} {pnum}".strip()
        avl = (r["available_flag"] == "Y")
        items.append({
            "company_code": r["company_code"],
            "branch_code": r["branch_code"],
            "plate_prefix": pfx,
            "plate_no": str(pnum),
            "full_plate_number": full_plate,
            "province_code": r["province_code"],
            "deposit_amount": float(r["deposit_amount"]),
            "fee_amount": float(r["fee_amount"]),
            "total_value": float(r["deposit_amount"]) + float(r["fee_amount"]),
            "purchase_date": format_as400_date(r["purchase_date_num"]),
            "available_flag": r["available_flag"],
            "is_available": avl,
            "status": "พร้อมใช้งาน (ว่าง)" if avl else "กำลังใช้งาน (ยืม)",
            "book_no": r["book_no"] or "-",
        })

    return {
        "items": items,
        "total": total_count,
        "total_deposit": total_deposit,
        "limit": limit,
        "offset": offset,
    }


@router.post("/plates")
def create_or_update_red_plate(
    req: RedPlateCreateRequest,
    db: Session = Depends(get_db),
):
    """
    RPM110C: บันทึก/ปรับปรุงข้อมูลทะเบียนป้ายแดง
    """
    sql_check = text('SELECT COUNT(*) FROM iszdta."BIKRM1" WHERE TRIM("REGRM1") = :pfx AND "RGNRM1" = :num')
    exists = db.execute(sql_check, {"pfx": req.plate_prefix.strip(), "num": req.plate_no}).scalar() or 0

    avl = "Y" if req.is_available else "N"

    if exists > 0:
        sql_update = text("""
            UPDATE iszdta."BIKRM1"
            SET "PATRM1" = :pat, "OATRM1" = :oat, "AVLRM1" = :avl, "PMNRM1" = :pmn, "PRVRM1" = :prv
            WHERE TRIM("REGRM1") = :pfx AND "RGNRM1" = :num
        """)
        db.execute(sql_update, {
            "pat": req.deposit_amount,
            "oat": req.fee_amount,
            "avl": avl,
            "pmn": (req.book_no or "")[:20],
            "prv": req.province_code[:2],
            "pfx": req.plate_prefix.strip(),
            "num": req.plate_no,
        })
        msg = f"แก้ไขข้อมูลทะเบียนป้ายแดง {req.plate_prefix} {req.plate_no} เรียบร้อยแล้ว"
    else:
        now_dt = int(datetime.now().strftime("%y%m%d"))
        sql_insert = text("""
            INSERT INTO iszdta."BIKRM1" (
                "STSRM1", "CMPRM1", "BRNRM1", "DEPRM1", "WHSRM1",
                "REGRM1", "RGNRM1", "PRVRM1", "PDTRM1", "PATRM1",
                "OATRM1", "AVLRM1", "PMNRM1", "PMDRM1"
            ) VALUES (
                'A', :cmp, :brn, '01', '00',
                :pfx, :num, :prv, :pdt, :pat,
                :oat, :avl, :pmn, :pmd
            )
        """)
        db.execute(sql_insert, {
            "cmp": (req.company_code or "99")[:2],
            "brn": req.branch_code[:2],
            "pfx": req.plate_prefix[:3],
            "num": req.plate_no,
            "prv": req.province_code[:2],
            "pdt": now_dt,
            "pat": req.deposit_amount,
            "oat": req.fee_amount,
            "avl": avl,
            "pmn": (req.book_no or "")[:20],
            "pmd": now_dt,
        })
        msg = f"เพิ่มทะเบียนป้ายแดง {req.plate_prefix} {req.plate_no} สำเร็จ"

    db.commit()
    return {"success": True, "message": msg}


# ─── 2. RPM210C: บันทึก/แก้ไข รับเงินมัดจำป้ายแดง (BIKYM4 - 27 rows) ───────────
@router.get("/deposits")
def list_red_plate_deposits(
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
    RPM210C / RPR340C: รับเงินมัดจำป้ายแดง และ รายงานสถานะใบรับเงินมัดจำป้ายแดง
    Source: BIKYM4 joined with BIKCM1 (27 rows)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if isinstance(customer_code, str) and customer_code.strip():
        conditions.append('TRIM(m."CNOYM4") ILIKE :cust')
        params["cust"] = f"%{customer_code.strip()}%"

    if isinstance(payment_type, str) and payment_type.strip() and payment_type.strip() != "ALL":
        conditions.append('TRIM(m."PAYYM4") = :pt')
        params["pt"] = payment_type.strip().upper()

    f_date = parse_date_to_as400(from_date if isinstance(from_date, str) else None)
    if f_date:
        conditions.append('m."IDTYM4" >= :f_date')
        params["f_date"] = f_date

    t_date = parse_date_to_as400(to_date if isinstance(to_date, str) else None)
    if t_date:
        conditions.append('m."IDTYM4" <= :t_date')
        params["t_date"] = t_date

    if isinstance(search, str) and search.strip():
        s = f"%{search.strip()}%"
        conditions.append('(m."DNOYM4"::text ILIKE :s OR m."CNOYM4" ILIKE :s OR c."TNMCM1" ILIKE :s OR m."SERYM4" ILIKE :s OR m."NTEYM4" ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f"""
        SELECT COUNT(*) as total_count, COALESCE(SUM(m."AMTYM4"), 0) as total_amount
        FROM iszdta."BIKYM4" m
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(m."CNOYM4") = TRIM(c."CNOCM1")
        WHERE {where_clause}
    """)
    totals = db.execute(sql_count, params).mappings().first()
    total_count = totals["total_count"] if totals else 0
    total_amount = float(totals["total_amount"]) if totals else 0.0

    sql = text(f"""
        SELECT 
            m."DNOYM4" as doc_no,
            TRIM(COALESCE(m."DCDYM4", '120')) as doc_code,
            TRIM(m."CNOYM4") as customer_code,
            COALESCE(TRIM(c."TNMCM1"), 'ลูกค้าทั่วไป (' || TRIM(m."CNOYM4") || ')') as customer_name,
            m."IDTYM4" as deposit_date_num,
            COALESCE(m."AMTYM4", 0) as amount,
            COALESCE(m."BALYM4", 0) as balance_amount,
            TRIM(COALESCE(m."PAYYM4", 'L')) as payment_type,
            TRIM(COALESCE(m."BNKYM4", '')) as bank_code,
            TRIM(COALESCE(m."NTEYM4", '')) as cheque_no,
            TRIM(COALESCE(m."SERYM4", '')) as chassis_no,
            m."ORDYM4" as order_no
        FROM iszdta."BIKYM4" m
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(m."CNOYM4") = TRIM(c."CNOCM1")
        WHERE {where_clause}
        ORDER BY 
            (CASE WHEN TRIM(m."CNOYM4") ~ '^[0-9]' THEN 2 ELSE 1 END),
            TRIM(m."CNOYM4") ASC,
            m."DNOYM4" DESC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(sql, params).mappings().fetchall()

    pay_names = {"L": "เงินสด", "C": "เช็ค", "T": "โอนเงิน"}

    items = []
    for r in rows:
        pt = r["payment_type"]
        bal = float(r["balance_amount"])
        items.append({
            "doc_no": str(int(r["doc_no"])) if r["doc_no"] is not None else "",
            "doc_code": r["doc_code"],
            "customer_code": r["customer_code"],
            "customer_name": r["customer_name"],
            "deposit_date": format_as400_date(r["deposit_date_num"]),
            "amount": float(r["amount"]),
            "balance_amount": bal,
            "payment_type": pt,
            "payment_type_name": pay_names.get(pt, pt),
            "bank_code": r["bank_code"],
            "cheque_no": r["cheque_no"],
            "chassis_no": r["chassis_no"] or "-",
            "order_no": str(int(r["order_no"])) if r["order_no"] is not None else "",
            "status": "ยังไม่คืนมัดจำ" if bal > 0 else "คืนมัดจำแล้ว",
        })

    return {
        "items": items,
        "total": total_count,
        "total_amount": total_amount,
        "limit": limit,
        "offset": offset,
    }


@router.post("/deposits")
def create_red_plate_deposit(
    req: RedPlateDepositCreateRequest,
    db: Session = Depends(get_db),
):
    """
    RPM210C: บันทึกรับเงินมัดจำป้ายแดง
    """
    sql_seq = text('SELECT COALESCE(MAX("DNOYM4"), 10000) FROM iszdta."BIKYM4"')
    max_no = db.execute(sql_seq).scalar() or 10000
    new_doc_no = int(max_no) + 1

    d_date = parse_date_to_as400(req.deposit_date) or int(datetime.now().strftime("%y%m%d"))
    amt = Decimal(str(req.amount))
    ord_no = int(req.order_no) if (req.order_no and req.order_no.isdigit()) else 0

    sql_insert = text("""
        INSERT INTO iszdta."BIKYM4" (
            "CMPYM4", "BRNYM4", "YARYM4", "CNOYM4", "DCDYM4",
            "DNOYM4", "SEQYM4", "IDTYM4", "AMTYM4", "BALYM4",
            "PAYYM4", "BNKYM4", "NTEYM4", "SERYM4", "ORDYM4",
            "FLGYM4", "PRTYM4"
        ) VALUES (
            :cmp, :brn, :yar, :cno, '120',
            :dno, 0, :dt, :amt, :amt,
            :pay, :bnk, :nte, :ser, :ord,
            'Y', 'Y'
        )
    """)
    db.execute(sql_insert, {
        "cmp": req.company_code[:2],
        "brn": req.branch_code[:2],
        "yar": int(str(d_date)[:2]),
        "cno": req.customer_code.strip()[:7],
        "dno": new_doc_no,
        "dt": d_date,
        "amt": amt,
        "pay": req.payment_type[:1].upper(),
        "bnk": (req.bank_code or "")[:3],
        "nte": (req.cheque_no or "")[:20],
        "ser": (req.chassis_no or "")[:20],
        "ord": ord_no,
    })
    db.commit()

    return {
        "success": True,
        "doc_no": str(new_doc_no),
        "amount": float(amt),
        "message": f"บันทึกรับเงินมัดจำป้ายแดงเลขที่ {new_doc_no} สำเร็จ",
    }


# ─── 3. RPM220C: บันทึก/แก้ไข เบิกเงินทดรองจ่าย เงินมัดจำป้ายแดง (BIKYM5 ATP='D') ──
@router.get("/advances")
def list_red_plate_advances(
    search: Optional[str] = Query(None),
    customer_code: Optional[str] = Query(None),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    RPM220C: บันทึก/แก้ไข เบิกเงินทดรองจ่าย เงินมัดจำป้ายแดง
    Source: BIKYM5 where ATPYM5 = 'D'
    """
    params: Dict[str, Any] = {"limit": limit, "offset": offset}
    sql_check_d = text("SELECT COUNT(*) FROM iszdta.\"BIKYM5\" WHERE TRIM(\"ATPYM5\") = 'D'")
    has_d = (db.execute(sql_check_d).scalar() or 0) > 0

    if has_d:
        conditions = ["TRIM(m.\"ATPYM5\") = 'D'"]
        if customer_code:
            conditions.append('TRIM(m."CNOYM5") ILIKE :cust')
            params["cust"] = f"%{customer_code.strip()}%"
        f_date = parse_date_to_as400(from_date)
        if f_date:
            conditions.append('m."IDTYM5" >= :f_date')
            params["f_date"] = f_date
        t_date = parse_date_to_as400(to_date)
        if t_date:
            conditions.append('m."IDTYM5" <= :t_date')
            params["t_date"] = t_date
        if search:
            s = f"%{search.strip()}%"
            conditions.append('(m."DNOYM5"::text ILIKE :s OR m."CNOYM5" ILIKE :s OR c."TNMCM1" ILIKE :s OR m."SERYM5" ILIKE :s)')
            params["s"] = s
        where_clause = " AND ".join(conditions)

        sql_count = text(f"""
            SELECT COUNT(*) as total_count, COALESCE(SUM(m."AMTYM5"), 0) as total_amount
            FROM iszdta."BIKYM5" m
            LEFT JOIN iszdta."BIKCM1" c ON TRIM(m."CNOYM5") = TRIM(c."CNOCM1")
            WHERE {where_clause}
        """)
        totals = db.execute(sql_count, params).mappings().first()
        total_count = totals["total_count"] if totals else 0
        total_amount = float(totals["total_amount"]) if totals else 0.0

        sql = text(f"""
            SELECT 
                m."DNOYM5" as doc_no,
                TRIM(COALESCE(m."DCDYM5", '172')) as doc_code,
                TRIM(m."CNOYM5") as customer_code,
                COALESCE(TRIM(c."TNMCM1"), 'ลูกค้าทั่วไป (' || TRIM(m."CNOYM5") || ')') as customer_name,
                m."IDTYM5" as advance_date_num,
                COALESCE(m."AMTYM5", 0) as amount,
                COALESCE(m."BALYM5", 0) as balance_amount,
                TRIM(COALESCE(m."PAYYM5", 'L')) as payment_type,
                TRIM(COALESCE(m."BNKYM5", '')) as bank_code,
                TRIM(COALESCE(m."NTEYM5", '')) as cheque_no,
                TRIM(COALESCE(m."SERYM5", '')) as chassis_no
            FROM iszdta."BIKYM5" m
            LEFT JOIN iszdta."BIKCM1" c ON TRIM(m."CNOYM5") = TRIM(c."CNOCM1")
            WHERE {where_clause}
            ORDER BY m."DNOYM5" DESC
            LIMIT :limit OFFSET :offset
        """)
        rows = db.execute(sql, params).mappings().fetchall()
    else:
        # Fallback to BIKAM6 (Red Plate advances in AS/400)
        conditions = ["1=1"]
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
            SELECT COUNT(*) as total_count, COALESCE(SUM(m."ARGAM6"), 0) as total_amount
            FROM iszdta."BIKAM6" m
            LEFT JOIN iszdta."BIKCM1" c ON TRIM(m."CNOAM6") = TRIM(c."CNOCM1")
            WHERE {where_clause}
        """)
        totals = db.execute(sql_count, params).mappings().first()
        total_count = totals["total_count"] if totals else 0
        total_amount = float(totals["total_amount"]) if totals else 0.0

        sql = text(f"""
            SELECT 
                m."DNOAM6" as doc_no,
                TRIM(COALESCE(m."DCDAM6", '423')) as doc_code,
                TRIM(m."CNOAM6") as customer_code,
                COALESCE(TRIM(c."TNMCM1"), 'ลูกค้าทั่วไป (' || TRIM(m."CNOAM6") || ')') as customer_name,
                m."IDTAM6" as advance_date_num,
                COALESCE(m."ARGAM6", 0) as amount,
                COALESCE(m."ABLAM6", 0) as balance_amount,
                'L' as payment_type,
                'SSR' as bank_code,
                '' as cheque_no,
                TRIM(COALESCE(m."SERAM6", '')) as chassis_no
            FROM iszdta."BIKAM6" m
            LEFT JOIN iszdta."BIKCM1" c ON TRIM(m."CNOAM6") = TRIM(c."CNOCM1")
            WHERE {where_clause}
            ORDER BY m."DNOAM6" DESC
            LIMIT :limit OFFSET :offset
        """)
        rows = db.execute(sql, params).mappings().fetchall()

    items = []
    for r in rows:
        items.append({
            "doc_no": str(int(r["doc_no"])) if r["doc_no"] is not None else "",
            "doc_code": r["doc_code"],
            "customer_code": r["customer_code"],
            "customer_name": r["customer_name"],
            "advance_date": format_as400_date(r["advance_date_num"]),
            "amount": float(r["amount"]),
            "balance_amount": float(r["balance_amount"]),
            "payment_type": r["payment_type"],
            "bank_code": r["bank_code"],
            "cheque_no": r["cheque_no"],
            "chassis_no": r["chassis_no"] or "-",
            "status": "เบิกทดรองจ่ายแล้ว",
        })

    return {
        "items": items,
        "total": total_count,
        "total_amount": total_amount,
        "limit": limit,
        "offset": offset,
    }


@router.post("/advances")
def create_red_plate_advance(
    req: RedPlateAdvanceCreateRequest,
    db: Session = Depends(get_db),
):
    """
    RPM220C: บันทึกเบิกเงินทดรองจ่าย เงินมัดจำป้ายแดง
    """
    sql_seq = text('SELECT COALESCE(MAX("DNOYM5"), 10000) FROM iszdta."BIKYM5"')
    max_no = db.execute(sql_seq).scalar() or 10000
    new_doc_no = int(max_no) + 1

    d_date = parse_date_to_as400(req.advance_date) or int(datetime.now().strftime("%y%m%d"))
    amt = Decimal(str(req.amount))

    sql_insert = text("""
        INSERT INTO iszdta."BIKYM5" (
            "CMPYM5", "BRNYM5", "YARYM5", "CNOYM5", "DCDYM5",
            "DNOYM5", "SEQYM5", "IDTYM5", "AMTYM5", "BALYM5",
            "PAYYM5", "BNKYM5", "NTEYM5", "SERYM5", "ATPYM5",
            "FLGYM5", "PRTYM5"
        ) VALUES (
            :cmp, :brn, :yar, :cno, '172',
            :dno, 1, :dt, :amt, :amt,
            :pay, :bnk, :nte, :ser, 'D',
            'Y', 'Y'
        )
    """)
    db.execute(sql_insert, {
        "cmp": req.company_code[:2],
        "brn": req.branch_code[:2],
        "yar": int(str(d_date)[:2]),
        "cno": req.customer_code.strip()[:7],
        "dno": new_doc_no,
        "dt": d_date,
        "amt": amt,
        "pay": req.payment_type[:1].upper(),
        "bnk": (req.bank_code or "")[:3],
        "nte": (req.cheque_no or "")[:20],
        "ser": (req.chassis_no or "")[:20],
    })
    db.commit()

    return {
        "success": True,
        "doc_no": str(new_doc_no),
        "amount": float(amt),
        "message": f"บันทึกเบิกเงินทดรองจ่ายมัดจำป้ายแดงเลขที่ {new_doc_no} สำเร็จ",
    }


# ─── 4. RPM230C: บันทึก/แก้ไข คืนเงินทดรองจ่าย เงินมัดจำป้ายแดง (BIKYM5 ATP='C') ──
@router.get("/refunds")
def list_red_plate_refunds(
    search: Optional[str] = Query(None),
    customer_code: Optional[str] = Query(None),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    RPM230C: บันทึก/แก้ไข คืนเงินทดรองจ่าย เงินมัดจำป้ายแดง
    Source: BIKYM5 where ATPYM5 = 'C' & BIKAM7 (DCD='424')
    """
    conditions = ["TRIM(m.\"ATPYM5\") = 'C'"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if customer_code:
        conditions.append('TRIM(m."CNOYM5") ILIKE :cust')
        params["cust"] = f"%{customer_code.strip()}%"

    f_date = parse_date_to_as400(from_date)
    if f_date:
        conditions.append('m."IDTYM5" >= :f_date')
        params["f_date"] = f_date

    t_date = parse_date_to_as400(to_date)
    if t_date:
        conditions.append('m."IDTYM5" <= :t_date')
        params["t_date"] = t_date

    if search:
        s = f"%{search.strip()}%"
        conditions.append('(m."DNOYM5"::text ILIKE :s OR m."CNOYM5" ILIKE :s OR c."TNMCM1" ILIKE :s OR m."SERYM5" ILIKE :s OR a."STYAM7" ILIKE :s OR a."RNOAM7"::text ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f"""
        SELECT COUNT(DISTINCT m."DNOYM5") as total_count, COALESCE(SUM(m."AMTYM5"), 0) as total_amount
        FROM iszdta."BIKYM5" m
        LEFT JOIN iszdta."BIKAM7" a ON m."DNOYM5" = a."DNOAM7" AND a."DCDAM7" = '424'
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(m."CNOYM5") = TRIM(c."CNOCM1")
        WHERE {where_clause}
    """)
    totals = db.execute(sql_count, params).mappings().first()
    total_count = totals["total_count"] if totals else 0
    total_amount = float(totals["total_amount"]) if totals else 0.0

    sql = text(f"""
        SELECT DISTINCT ON (m."DNOYM5")
            m."DNOYM5" as doc_no,
            TRIM(COALESCE(m."DCDYM5", '173')) as doc_code,
            TRIM(m."CNOYM5") as customer_code,
            COALESCE(
                NULLIF(TRIM(c."TNMCM1"), ''),
                (SELECT TRIM(REGEXP_REPLACE(rt."NARRT4", '^รับเงินค่า[^\\s]+\\s+', '')) FROM iszdta."BIKRT4" rt WHERE TRIM(rt."CNORT4") = TRIM(m."CNOYM5") AND rt."NARRT4" IS NOT NULL LIMIT 1),
                (SELECT TRIM(mas."FNMMAS") || ' ' || TRIM(mas."LNMMAS") FROM iszdta."BIKMAS" mas WHERE mas."EPNMAS"::text = TRIM(m."CNOYM5") LIMIT 1),
                'ลูกค้าทั่วไป (' || TRIM(m."CNOYM5") || ')'
            ) as customer_name,
            m."IDTYM5" as refund_date_num,
            COALESCE(m."AMTYM5", 0) as amount,
            COALESCE(m."BALYM5", 0) as balance_amount,
            TRIM(COALESCE(m."PAYYM5", 'L')) as payment_type,
            TRIM(COALESCE(m."BNKYM5", '')) as bank_code,
            TRIM(COALESCE(m."NTEYM5", '')) as cheque_no,
            TRIM(COALESCE(m."SERYM5", '')) as chassis_no,
            TRIM(COALESCE(a."STYAM7", '')) as engine_no,
            CASE 
                WHEN a."RCNAM7" IS NOT NULL AND a."RNOAM7" IS NOT NULL AND TRIM(a."RNOAM7") != '' 
                THEN TRIM(a."RCNAM7") || '-' || TRIM(a."RNOAM7")
                ELSE ''
            END as red_plate_no,
            a."RDNAM7" as adv_pay_no
        FROM iszdta."BIKYM5" m
        LEFT JOIN iszdta."BIKAM7" a ON m."DNOYM5" = a."DNOAM7" AND a."DCDAM7" = '424'
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(m."CNOYM5") = TRIM(c."CNOCM1")
        WHERE {where_clause}
        ORDER BY m."DNOYM5" DESC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(sql, params).mappings().fetchall()

    items = []
    for r in rows:
        items.append({
            "doc_no": str(int(r["doc_no"])) if r["doc_no"] is not None else "",
            "doc_code": r["doc_code"],
            "customer_code": r["customer_code"],
            "customer_name": r["customer_name"],
            "refund_date": format_as400_date(r["refund_date_num"]),
            "amount": float(r["amount"]),
            "balance_amount": float(r["balance_amount"]),
            "payment_type": r["payment_type"],
            "bank_code": r["bank_code"],
            "cheque_no": r["cheque_no"],
            "chassis_no": r["chassis_no"] or "-",
            "engine_no": r["engine_no"] or "-",
            "red_plate_no": r["red_plate_no"] or "-",
            "adv_pay_no": str(int(r["adv_pay_no"])) if r["adv_pay_no"] else "-",
            "status": "คืนเงินทดรองแล้ว",
        })

    return {
        "items": items,
        "total": total_count,
        "total_amount": total_amount,
        "limit": limit,
        "offset": offset,
    }


@router.get("/pending-advances")
def list_pending_advances(
    search: Optional[str] = Query(None),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    """
    RPM230C: ดึงรายการใบเบิกเงินทดรองจ่ายค้างคืน (BIKAM6 DCD='423') เพื่อนำมาออกใบคืนเงิน
    """
    conditions = ["a.\"DCDAM6\" = '423'"]
    params: Dict[str, Any] = {"limit": limit}

    if search:
        s = f"%{search.strip()}%"
        conditions.append('(a."DNOAM6"::text ILIKE :s OR a."CNOAM6" ILIKE :s OR a."SERAM6" ILIKE :s OR a."STYAM6" ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            a."DNOAM6" as adv_no,
            a."IDTAM6" as adv_date_num,
            a."CNOAM6" as customer_code,
            COALESCE(
                NULLIF(TRIM(c."TNMCM1"), ''),
                (SELECT TRIM(REGEXP_REPLACE(rt."NARRT4", '^รับเงินค่า[^\\s]+\\s+', '')) FROM iszdta."BIKRT4" rt WHERE TRIM(rt."CNORT4") = TRIM(a."CNOAM6") AND rt."NARRT4" IS NOT NULL LIMIT 1),
                (SELECT TRIM(mas."FNMMAS") || ' ' || TRIM(mas."LNMMAS") FROM iszdta."BIKMAS" mas WHERE mas."EPNMAS"::text = TRIM(a."CNOAM6") LIMIT 1),
                'ลูกค้าทั่วไป (' || TRIM(a."CNOAM6") || ')'
            ) as customer_name,
            TRIM(COALESCE(a."SERAM6", '')) as chassis_no,
            TRIM(COALESCE(a."STYAM6", '')) as engine_no,
            COALESCE(a."ARSAM6", 3000) as amount,
            a."ORDAM6" as order_no,
            a."RDNAM6" as deposit_ref_no
        FROM iszdta."BIKAM6" a
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(a."CNOAM6") = TRIM(c."CNOCM1")
        WHERE {where_clause}
        ORDER BY a."DNOAM6" DESC
        LIMIT :limit
    """)
    rows = db.execute(sql, params).mappings().fetchall()

    items = []
    for r in rows:
        items.append({
            "adv_no": str(int(r["adv_no"])) if r["adv_no"] is not None else "",
            "adv_date": format_as400_date(r["adv_date_num"]),
            "customer_code": r["customer_code"],
            "customer_name": r["customer_name"],
            "chassis_no": r["chassis_no"],
            "engine_no": r["engine_no"],
            "amount": float(r["amount"]),
            "order_no": str(int(r["order_no"])) if r["order_no"] else "",
            "deposit_ref_no": str(int(r["deposit_ref_no"])) if r["deposit_ref_no"] else "",
        })

    return {"items": items}


@router.post("/refunds")
def create_red_plate_refund(
    req: RedPlateRefundCreateRequest,
    db: Session = Depends(get_db),
):
    """
    RPM230C: บันทึกคืนเงินทดรองจ่าย เงินมัดจำป้ายแดง
    """
    sql_seq = text('SELECT COALESCE(MAX("DNOYM5"), 10000) FROM iszdta."BIKYM5"')
    max_no = db.execute(sql_seq).scalar() or 10000
    new_doc_no = int(max_no) + 1

    d_date = parse_date_to_as400(req.refund_date) or int(datetime.now().strftime("%y%m%d"))
    amt = Decimal(str(req.amount))

    sql_insert = text("""
        INSERT INTO iszdta."BIKYM5" (
            "CMPYM5", "BRNYM5", "YARYM5", "CNOYM5", "DCDYM5",
            "DNOYM5", "SEQYM5", "IDTYM5", "AMTYM5", "BALYM5",
            "PAYYM5", "BNKYM5", "NTEYM5", "SERYM5", "ATPYM5",
            "FLGYM5", "PRTYM5"
        ) VALUES (
            :cmp, :brn, :yar, :cno, '173',
            :dno, 1, :dt, :amt, :amt,
            :pay, :bnk, :nte, :ser, 'C',
            'Y', 'Y'
        )
    """)
    db.execute(sql_insert, {
        "cmp": req.company_code[:2],
        "brn": req.branch_code[:2],
        "yar": int(str(d_date)[:2]),
        "cno": req.customer_code.strip()[:7],
        "dno": new_doc_no,
        "dt": d_date,
        "amt": amt,
        "pay": req.payment_type[:1].upper(),
        "bnk": (req.bank_code or "")[:3],
        "nte": (req.cheque_no or "")[:20],
        "ser": (req.chassis_no or "")[:20],
    })

    # Also insert into BIKAM7 (Doc 424 - คืนเงินทดรองจ่าย ป้ายแดง)
    try:
        plate_rcn = ""
        plate_rno = ""
        if req.red_plate_no and "-" in req.red_plate_no:
            parts = req.red_plate_no.split("-", 1)
            plate_rcn = parts[0].strip()
            plate_rno = parts[1].strip()
        elif req.red_plate_no:
            plate_rno = req.red_plate_no.strip()

        adv_no_num = int(req.adv_pay_no) if (req.adv_pay_no and req.adv_pay_no.isdigit()) else new_doc_no

        sql_am7 = text("""
            INSERT INTO iszdta."BIKAM7" (
                "CMPAM7", "BRNAM7", "YARAM7", "CNOAM7", "DCDAM7",
                "DNOAM7", "SEQAM7", "RCDAM7", "RDNAM7", "RSQAM7",
                "RDTAM7", "DEPAM7", "PRTAM7", "PRCAM7", "ATPAM7",
                "CYTAM7", "CYRAM7", "ARSAM7", "ABLAM7", "SERAM7",
                "STYAM7", "RCNAM7", "RNOAM7", "IDTAM7"
            ) VALUES (
                :cmp, :brn, :yar, :cno, '424',
                :dno, 1, '423', :adv_no, 1,
                :dt, '01', 'Y', 'U', 'C',
                'BHT', 1.0, :amt, :amt, :ser,
                :sty, :rcn, :rno, :dt
            )
        """)
        db.execute(sql_am7, {
            "cmp": req.company_code[:2],
            "brn": req.branch_code[:2],
            "yar": int(str(d_date)[:2]),
            "cno": req.customer_code.strip()[:7],
            "dno": new_doc_no,
            "adv_no": adv_no_num,
            "dt": d_date,
            "amt": amt,
            "ser": (req.chassis_no or "")[:20],
            "sty": (req.engine_no or "")[:20],
            "rcn": plate_rcn[:2],
            "rno": plate_rno[:4],
        })
    except Exception as e:
        print("Optional BIKAM7 insert skipped:", e)

    db.commit()

    return {
        "success": True,
        "doc_no": str(new_doc_no),
        "amount": float(amt),
        "message": f"บันทึกคืนเงินทดรองจ่ายมัดจำป้ายแดงเลขที่ {new_doc_no} สำเร็จ",
    }


# ─── 5. RPM240C / RPR370C: เช็คหักบัญชีธนาคาร ตามเลขที่เช็ค (BIKRT7 - 37 rows) ──
@router.get("/cheques")
def list_red_plate_cheques(
    search: Optional[str] = Query(None),
    bank_code: Optional[str] = Query(None),
    status_filter: Optional[str] = Query("ALL", description="ALL, PENDING, CLEARED"),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    RPM240C / RPR370C: บันทึก/แก้ไข และรายงานเช็คหักบัญชีธนาคารป้ายแดง
    Source: BIKRT7 (37 rows)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if isinstance(bank_code, str) and bank_code.strip() and bank_code.strip() != "ALL":
        conditions.append('TRIM(m."BAKRT7") = :bnk')
        params["bnk"] = bank_code.strip()

    status_val = status_filter.strip() if isinstance(status_filter, str) else "ALL"
    if status_val == "PENDING":
        conditions.append('(m."STSRT7" IS NULL OR TRIM(m."STSRT7") != \'C\')')
    elif status_val == "CLEARED":
        conditions.append('TRIM(m."STSRT7") = \'C\'')

    if from_date:
        f_num = parse_date_to_as400(from_date)
        if f_num:
            conditions.append('m."DDTRT7" >= :from_date')
            params["from_date"] = f_num

    if to_date:
        t_num = parse_date_to_as400(to_date)
        if t_num:
            conditions.append('m."DDTRT7" <= :to_date')
            params["to_date"] = t_num

    if search:
        s = f"%{search.strip()}%"
        conditions.append('(m."DNORT7"::text ILIKE :s OR m."CNORT7" ILIKE :s OR c."TNMCM1" ILIKE :s OR m."BAKRT7" ILIKE :s OR y."SERYM5" ILIKE :s OR a."SERAM6" ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f"""
        SELECT COUNT(DISTINCT m."DNORT7") as total_count, COALESCE(SUM(m."AMTRT7"), 0) as total_amount
        FROM iszdta."BIKRT7" m
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(m."CNORT7") = TRIM(c."CNOCM1")
        LEFT JOIN iszdta."BIKYM5" y ON TRIM(m."CNORT7") = TRIM(y."CNOYM5")
        LEFT JOIN iszdta."BIKAM6" a ON TRIM(m."CNORT7") = TRIM(a."CNOAM6")
        WHERE {where_clause}
    """)
    totals = db.execute(sql_count, params).mappings().first()
    total_count = totals["total_count"] if totals else 0
    total_amount = float(totals["total_amount"]) if totals else 0.0

    sql = text(f"""
        SELECT DISTINCT ON (m."DNORT7")
            m."CMPRT7" as company_code,
            m."BRNRT7" as branch_code,
            m."DNORT7" as cheque_no,
            m."IDTRT7" as cheque_date_num,
            m."DDTRT7" as due_date_num,
            TRIM(COALESCE(m."BAKRT7", '')) as bank_code,
            TRIM(m."CNORT7") as customer_code,
            COALESCE(
                NULLIF(TRIM(c."TNMCM1"), ''),
                (SELECT TRIM(REGEXP_REPLACE(rt."NARRT4", '^รับเงินค่า[^\\s]+\\s+', '')) FROM iszdta."BIKRT4" rt WHERE TRIM(rt."CNORT4") = TRIM(m."CNORT7") AND rt."NARRT4" IS NOT NULL LIMIT 1),
                (SELECT TRIM(mas."FNMMAS") || ' ' || TRIM(mas."LNMMAS") FROM iszdta."BIKMAS" mas WHERE mas."EPNMAS"::text = TRIM(m."CNORT7") LIMIT 1),
                'ลูกค้าทั่วไป (' || TRIM(m."CNORT7") || ')'
            ) as customer_name,
            COALESCE(m."CATRT7", m."AMTRT7", 0) as amount,
            TRIM(COALESCE(m."STSRT7", 'A')) as status,
            COALESCE(m."RGDRT7", 0) as adv_doc_no,
            COALESCE(NULLIF(TRIM(y."SERYM5"), ''), NULLIF(TRIM(a."SERAM6"), ''), '-') as chassis_no,
            COALESCE(NULLIF(TRIM(a."STYAM6"), ''), '-') as engine_no
        FROM iszdta."BIKRT7" m
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(m."CNORT7") = TRIM(c."CNOCM1")
        LEFT JOIN iszdta."BIKYM5" y ON TRIM(m."CNORT7") = TRIM(y."CNOYM5")
        LEFT JOIN iszdta."BIKAM6" a ON TRIM(m."CNORT7") = TRIM(a."CNOAM6")
        WHERE {where_clause}
        ORDER BY 
            m."DNORT7" DESC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(sql, params).mappings().fetchall()

    items = []
    for r in rows:
        is_cleared = r["status"] == "C"
        items.append({
            "cheque_no": str(int(r["cheque_no"])) if r["cheque_no"] is not None else "",
            "cheque_date": format_as400_date(r["cheque_date_num"]),
            "due_date": format_as400_date(r["due_date_num"]),
            "bank_code": r["bank_code"] or "SCB",
            "customer_code": r["customer_code"],
            "customer_name": r["customer_name"],
            "amount": float(r["amount"]),
            "adv_doc_no": str(int(r["adv_doc_no"])) if r["adv_doc_no"] else "-",
            "chassis_no": r["chassis_no"],
            "engine_no": r["engine_no"],
            "status": "หักบัญชีแล้ว" if is_cleared else "รอหักบัญชี",
            "raw_status": "C" if is_cleared else "A",
            "is_cleared": is_cleared,
        })

    return {
        "items": items,
        "total": total_count,
        "total_amount": total_amount,
        "limit": limit,
        "offset": offset,
    }


@router.post("/cheques/clear")
def clear_red_plate_cheque(
    req: RedPlateChequeClearRequest,
    db: Session = Depends(get_db),
):
    """
    RPM240C Action: บันทึกหักบัญชีเช็คธนาคาร (รองรับทั้งรายการเดี่ยวและกลุ่ม)
    """
    chks = []
    if req.cheque_nos:
        chks = [c.strip() for c in req.cheque_nos if c.strip()]
    elif req.cheque_no:
        chks = [req.cheque_no.strip()]

    if not chks:
        return {"success": False, "message": "กรุณาระบุเลขที่เช็ค"}

    sql_upd = text("""
        UPDATE iszdta."BIKRT7"
        SET "STSRT7" = 'C'
        WHERE "DNORT7"::text = ANY(:chks)
    """)
    res = db.execute(sql_upd, {"chks": chks})
    db.commit()

    return {
        "success": True,
        "message": f"บันทึกหักบัญชีเช็คจำนวน {len(chks)} ฉบับ สำเร็จ",
        "rows_affected": res.rowcount,
        "cleared_cheques": chks,
    }


@router.post("/cheques/cancel-clear")
def cancel_clear_red_plate_cheque(
    req: RedPlateChequeCancelClearRequest,
    db: Session = Depends(get_db),
):
    """
    RPM240C Action (F5 Cancel Clear Date): ยกเลิกการหักบัญชีเช็ค คืนสถานะรอหักบัญชี
    """
    chks = []
    if req.cheque_nos:
        chks = [c.strip() for c in req.cheque_nos if c.strip()]
    elif req.cheque_no:
        chks = [req.cheque_no.strip()]

    if not chks:
        return {"success": False, "message": "กรุณาระบุเลขที่เช็คที่ต้องการยกเลิก"}

    sql_upd = text("""
        UPDATE iszdta."BIKRT7"
        SET "STSRT7" = NULL
        WHERE "DNORT7"::text = ANY(:chks)
    """)
    res = db.execute(sql_upd, {"chks": chks})
    db.commit()

    return {
        "success": True,
        "message": f"ยกเลิกการหักบัญชีเช็คจำนวน {len(chks)} ฉบับ คืนสถานะรอหักบัญชีสำเร็จ",
        "rows_affected": res.rowcount,
        "unmarked_cheques": chks,
    }


# ─── 6. RPR310C: ทะเบียนป้ายแดงคงเหลือ (BIKRM1 where AVLRM1='Y') ───────────────
@router.get("/reports/available")
def report_available_red_plates(
    search: Optional[str] = Query(None),
    prefix: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    RPR310C: รายงาน ทะเบียนป้ายแดงคงเหลือ
    Source: BIKRM1 where AVLRM1 = 'Y'
    """
    return list_red_plates_master(
        search=search,
        available_only="Y",
        prefix=prefix,
        limit=limit,
        offset=offset,
        db=db,
    )


# ─── 7. RPR320C: รายงาน ประวัติการใช้งาน ทะเบียนป้ายแดง (BIKYM1 / BIKRM1) ──────
@router.get("/reports/history")
def report_red_plate_usage_history(
    search: Optional[str] = Query(None),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    RPR320C: รายงาน ประวัติการใช้งาน ทะเบียนป้ายแดง
    Source: BIKYM1 (266 rows)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    f_date = parse_date_to_as400(from_date)
    if f_date:
        conditions.append('m."IDTYM1" >= :f_date')
        params["f_date"] = f_date

    t_date = parse_date_to_as400(to_date)
    if t_date:
        conditions.append('m."IDTYM1" <= :t_date')
        params["t_date"] = t_date

    if search:
        s = f"%{search.strip()}%"
        conditions.append('(m."DNOYM1"::text ILIKE :s OR m."VNOYM1" ILIKE :s OR m."SERYM1" ILIKE :s OR m."REGYM1" ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f"""
        SELECT COUNT(*) as total_count, COALESCE(SUM(m."AMTYM1"), 0) as total_amount
        FROM iszdta."BIKYM1" m
        WHERE {where_clause}
    """)
    totals = db.execute(sql_count, params).mappings().first()
    total_count = totals["total_count"] if totals else 0
    total_amount = float(totals["total_amount"]) if totals else 0.0

    sql = text(f"""
        SELECT 
            m."DNOYM1" as doc_no,
            m."VNOYM1" as plate_or_vendor,
            m."IDTYM1" as doc_date_num,
            m."DDTYM1" as due_date_num,
            COALESCE(m."AMTYM1", 0) as amount,
            COALESCE(m."BALYM1", 0) as balance_amount,
            TRIM(COALESCE(m."SERYM1", '')) as chassis_no,
            TRIM(COALESCE(m."REGYM1", '')) as plate_no,
            TRIM(COALESCE(m."STSYM1", 'A')) as status
        FROM iszdta."BIKYM1" m
        WHERE {where_clause}
        ORDER BY m."IDTYM1" DESC, m."DNOYM1" DESC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(sql, params).mappings().fetchall()

    items = []
    for r in rows:
        items.append({
            "doc_no": str(r["doc_no"] or ""),
            "plate_ref": str(r["plate_or_vendor"] or ""),
            "doc_date": format_as400_date(r["doc_date_num"]),
            "due_date": format_as400_date(r["due_date_num"]),
            "amount": float(r["amount"]),
            "balance_amount": float(r["balance_amount"]),
            "chassis_no": r["chassis_no"] or "-",
            "plate_no": r["plate_no"] or "-",
            "status": "บันทึกการใช้" if r["status"] == "A" else "ยกเลิก",
        })

    return {
        "items": items,
        "total": total_count,
        "total_amount": total_amount,
        "limit": limit,
        "offset": offset,
    }


# ─── 8. RPR330C: รายงาน เงินมัดจำป้ายแดงที่ยังไม่คืนเงินทดรองจ่าย ──────────────
@router.get("/reports/pending-advances")
def report_pending_deposit_advances(
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    RPR330C: รายงาน เงินมัดจำป้ายแดงที่ยังไม่คืนเงินทดรองจ่าย
    Source: BIKAM6 (11 rows) joined with BIKCM1
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if search:
        s = f"%{search.strip()}%"
        conditions.append('(m."DNOAM6"::text ILIKE :s OR m."CNOAM6" ILIKE :s OR c."TNMCM1" ILIKE :s OR m."SERAM6" ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f"""
        SELECT COUNT(*) as total_count, COALESCE(SUM(m."ARGAM6"), 0) as total_amount
        FROM iszdta."BIKAM6" m
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(m."CNOAM6") = TRIM(c."CNOCM1")
        WHERE {where_clause}
    """)
    totals = db.execute(sql_count, params).mappings().first()
    total_count = totals["total_count"] if totals else 0
    total_amount = float(totals["total_amount"]) if totals else 0.0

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
            COALESCE(m."ABLAM6", 0) as balance_amount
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
            "status": "ยังไม่คืนเงินทดรอง",
        })

    return {
        "items": items,
        "total": total_count,
        "total_amount": total_amount,
        "limit": limit,
        "offset": offset,
    }


# ─── 9. RPR340C: รายงาน สถานะใบรับเงินมัดจำป้ายแดง ───────────────────────────
@router.get("/reports/deposit-status")
def report_red_plate_deposit_status(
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
    RPR340C: รายงาน สถานะใบรับเงินมัดจำป้ายแดง
    Source: BIKYM4
    """
    return list_red_plate_deposits(
        search=search,
        customer_code=customer_code,
        payment_type=payment_type,
        from_date=from_date,
        to_date=to_date,
        limit=limit,
        offset=offset,
        db=db,
    )


# ─── 10. RPR350C: รายงาน เคลื่อนไหวเงินมัดจำป้ายแดง ──────────────────────────
@router.get("/reports/movements")
def report_red_plate_movements(
    search: Optional[str] = Query(None),
    customer_code: Optional[str] = Query(None),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    RPR350C: รายงาน เคลื่อนไหวเงินมัดจำป้ายแดง (เบิกและคืนเงินทดรองจ่าย)
    Source: BIKYM5 (32 rows)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if customer_code:
        conditions.append('TRIM(m."CNOYM5") ILIKE :cust')
        params["cust"] = f"%{customer_code.strip()}%"

    f_date = parse_date_to_as400(from_date)
    if f_date:
        conditions.append('m."IDTYM5" >= :f_date')
        params["f_date"] = f_date

    t_date = parse_date_to_as400(to_date)
    if t_date:
        conditions.append('m."IDTYM5" <= :t_date')
        params["t_date"] = t_date

    if search:
        s = f"%{search.strip()}%"
        conditions.append('(m."DNOYM5"::text ILIKE :s OR m."CNOYM5" ILIKE :s OR c."TNMCM1" ILIKE :s OR m."SERYM5" ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f"""
        SELECT COUNT(*) as total_count, COALESCE(SUM(m."AMTYM5"), 0) as total_amount
        FROM iszdta."BIKYM5" m
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(m."CNOYM5") = TRIM(c."CNOCM1")
        WHERE {where_clause}
    """)
    totals = db.execute(sql_count, params).mappings().first()
    total_count = totals["total_count"] if totals else 0
    total_amount = float(totals["total_amount"]) if totals else 0.0

    sql = text(f"""
        SELECT 
            m."DNOYM5" as doc_no,
            TRIM(COALESCE(m."DCDYM5", '172')) as doc_code,
            TRIM(m."CNOYM5") as customer_code,
            COALESCE(TRIM(c."TNMCM1"), 'ลูกค้าทั่วไป (' || TRIM(m."CNOYM5") || ')') as customer_name,
            m."IDTYM5" as doc_date_num,
            COALESCE(m."AMTYM5", 0) as amount,
            TRIM(COALESCE(m."ATPYM5", 'D')) as trans_type,
            TRIM(COALESCE(m."PAYYM5", 'L')) as payment_type,
            TRIM(COALESCE(m."BNKYM5", '')) as bank_code,
            TRIM(COALESCE(m."NTEYM5", '')) as cheque_no,
            TRIM(COALESCE(m."SERYM5", '')) as chassis_no
        FROM iszdta."BIKYM5" m
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(m."CNOYM5") = TRIM(c."CNOCM1")
        WHERE {where_clause}
        ORDER BY m."IDTYM5" DESC, m."DNOYM5" DESC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(sql, params).mappings().fetchall()

    items = []
    for r in rows:
        tt = r["trans_type"]
        items.append({
            "doc_no": str(int(r["doc_no"])) if r["doc_no"] is not None else "",
            "doc_code": r["doc_code"],
            "customer_code": r["customer_code"],
            "customer_name": r["customer_name"],
            "doc_date": format_as400_date(r["doc_date_num"]),
            "amount": float(r["amount"]),
            "trans_type": tt,
            "trans_type_name": "เบิกเงินทดรอง (Debit)" if tt == "D" else "คืนเงินทดรอง (Credit)",
            "payment_type": r["payment_type"],
            "bank_code": r["bank_code"],
            "cheque_no": r["cheque_no"],
            "chassis_no": r["chassis_no"] or "-",
            "status": "บันทึกแล้ว",
        })

    return {
        "items": items,
        "total": total_count,
        "total_amount": total_amount,
        "limit": limit,
        "offset": offset,
    }


# ─── 11. RPR370C: รายงาน การเคลื่อนไหวเอกสาร เช็คหักบัญชีธนาคาร ───────────────
@router.get("/reports/cheques")
def report_red_plate_cheques_movement(
    search: Optional[str] = Query(None),
    bank_code: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    RPR370C: รายงาน การเคลื่อนไหวเอกสาร เช็คหักบัญชีธนาคาร
    Source: BIKRT7
    """
    return list_red_plate_cheques(
        search=search,
        bank_code=bank_code,
        limit=limit,
        offset=offset,
        db=db,
    )


# ─── 12. System 11 Summary KPIs ──────────────────────────────────────────────
@router.get("/kpis")
@router.get("/summary")
def get_red_plate_kpis(db: Session = Depends(get_db)):
    """
    Live DB Metrics for System 11 Hub Page
    """
    sql_plates = text("""
        SELECT 
            COUNT(*) as total_plates,
            COUNT(CASE WHEN "AVLRM1" = 'Y' THEN 1 END) as available_plates,
            COUNT(CASE WHEN "AVLRM1" = 'N' THEN 1 END) as borrowed_plates,
            COALESCE(SUM("PATRM1"), 0) as total_deposit_value
        FROM iszdta."BIKRM1"
    """)
    p_row = db.execute(sql_plates).mappings().first()

    sql_deposits = text('SELECT COUNT(*), COALESCE(SUM("AMTYM4"), 0) FROM iszdta."BIKYM4"')
    d_cnt, d_sum = db.execute(sql_deposits).fetchone() or (0, 0)

    sql_movements = text('SELECT COUNT(*), COALESCE(SUM("AMTYM5"), 0) FROM iszdta."BIKYM5"')
    m_cnt, m_sum = db.execute(sql_movements).fetchone() or (0, 0)

    sql_cheques = text('SELECT COUNT(*), COALESCE(SUM("AMTRT7"), 0) FROM iszdta."BIKRT7"')
    c_cnt, c_sum = db.execute(sql_cheques).fetchone() or (0, 0)

    return {
        "total_plates": int(p_row["total_plates"] if p_row else 0),
        "available_plates": int(p_row["available_plates"] if p_row else 0),
        "borrowed_plates": int(p_row["borrowed_plates"] if p_row else 0),
        "total_deposit_value": float(p_row["total_deposit_value"] if p_row else 0),
        "deposit_receipts_count": int(d_cnt or 0),
        "deposit_receipts_amount": float(d_sum or 0),
        "advance_refunds_count": int(m_cnt or 0),
        "advance_refunds_amount": float(m_sum or 0),
        "cheques_count": int(c_cnt or 0),
        "cheques_amount": float(c_sum or 0),
    }
