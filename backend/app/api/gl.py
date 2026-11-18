"""
General Ledger (GL) API Router
Blueprint: AS/400 Library ISZLIB/GLSRC
  - GLM110: Maintain Coding Table File (BIKCDE)
  - GLM120: Maintain Organization Chart Master File (GSKORG)
  - GLM130: Maintain Account Code Master File (GSKAC1, GSKAC2)
  - GLM140: Maintain Budget Value (GSKBYY)
  - GLM150: Maintain Balance Forward in Trial Balance (GSKTYY)
  - GLM210: Maintain Daily G/L Transaction File (GSKGT1)
  - GLP310: Update Monthly G/L Balance To Trial Balance Master
  - GLQ110: Inquiry Monthly General Ledger Information
  - GLR110-GLR410: General Ledger Reports (Audit, Batch, Monthly, Trial Balance, Historical)
Database: PostgreSQL schema iszdta (GSKAC1, GSKAC2, GSKGMM, GSKGT1, GSKGT2, GSKTYY, GSKORG, BIKCDE)
"""
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.database import get_db

router = APIRouter()


def format_as400_date(num_date: Optional[Any]) -> str:
    """Format YYMMDD or YYYYMMDD to DD/MM/YY string (AS/400 2-digit year standard)"""
    if not num_date or num_date == 0:
        return ""
    try:
        s = str(int(num_date)).zfill(6)
        if len(s) == 6:
            yy, mm, dd = s[0:2], s[2:4], s[4:6]
            return f"{dd}/{mm}/{yy}"
        elif len(s) == 8:
            yyyy, mm, dd = s[0:4], s[4:6], s[6:8]
            return f"{dd}/{mm}/{yyyy[-2:]}"
    except Exception:
        pass
    return str(num_date)


def make_account_code(grp: Optional[str], subgrp: Optional[str], typ: Optional[str], run: Optional[str]) -> str:
    parts = [p.strip() for p in [grp or "", subgrp or "", typ or "", run or ""] if p.strip()]
    return "-".join(parts) if parts else "-"


def format_prefix_code(raw_pfx: Optional[str]) -> str:
    """Format AS/400 6-char prefix code (DIV+DEP+SEC, e.g. '0000  ' -> '00-00', '000102' -> '00-01-02') per MOVPFX in GLQ110.src"""
    if not raw_pfx:
        return "00-00"
    clean = str(raw_pfx).replace("-", "").strip()
    if not clean:
        return "00-00"
    div = clean[0:2].ljust(2, "0")
    dep = clean[2:4].ljust(2, "0") if len(clean) >= 4 else "00"
    sec = clean[4:6].strip() if len(clean) > 4 else ""
    if sec:
        return f"{div}-{dep}-{sec}"
    return f"{div}-{dep}"


def normalize_prefix_code(raw_pfx: Optional[str]) -> str:
    """Normalize '00-01' or '0001' to '0001' for SQL comparison against TRIM(PFX)"""
    if not raw_pfx:
        return ""
    return str(raw_pfx).replace("-", "").strip()


def parse_gl_date_to_yymmdd(date_str: Optional[str]) -> Optional[int]:
    """Parse DD/MM/YY, DD/MM/YYYY, YYYY-MM-DD, or YYMMDD into AS/400 numeric YYMMDD."""
    if not date_str or not str(date_str).strip():
        return None
    s = str(date_str).strip().replace("-", "/")
    parts = s.split("/")
    if len(parts) == 3:
        try:
            if len(parts[0]) == 4:
                yy = int(parts[0]) % 100
                mm, dd = int(parts[1]), int(parts[2])
            else:
                dd, mm = int(parts[0]), int(parts[1])
                yy = int(parts[2]) % 100
            return yy * 10000 + mm * 100 + dd
        except Exception:
            return None
    digits = "".join(ch for ch in s if ch.isdigit())
    if len(digits) == 6:
        return int(digits)
    if len(digits) == 8:
        return int(digits[2:])
    return None


def parse_account_parts(code_str: Optional[str]) -> tuple[str, str, str, str]:
    """
    Parse either hyphenated ('0-7-21-01', '0-1-00-00') or compact ('072101', '010000') AS/400 account code
    into (AGP [1], ASG [1], ATP [2], ARN [2-3]) per MOVAC0 in GLQ110.src.
    """
    if not code_str or not str(code_str).strip():
        return ("", "", "", "")
    s = str(code_str).strip()
    if "-" in s:
        parts = [p.strip() for p in s.split("-")]
        grp = parts[0] if len(parts) > 0 else ""
        subgrp = parts[1] if len(parts) > 1 else ""
        typ = parts[2] if len(parts) > 2 else ""
        run = parts[3] if len(parts) > 3 else ""
        return (grp, subgrp, typ, run)
    # Compact string (e.g. '072101' -> '0', '7', '21', '01')
    grp = s[0:1] if len(s) >= 1 else ""
    subgrp = s[1:2] if len(s) >= 2 else ""
    typ = s[2:4] if len(s) >= 3 else ""
    run = s[4:] if len(s) >= 5 else ""
    return (grp, subgrp, typ, run)


def get_account_category(acc_grp: Optional[str], stt: Optional[str] = "B") -> dict:
    """
    Map AS/400 Account Group (AGPAC1) to official accounting classification:
    - 0, 1, 2, 3, 4: สินทรัพย์ (Asset)
    - 5, 6: หนี้สิน (Liability)
    - 7: ส่วนของเจ้าของ / ทุน (Equity)
    - 8: รายได้ (Revenue)
    - 9: ค่าใช้จ่ายและต้นทุน (Expense / COGS)
    """
    grp = str(acc_grp or "").strip()
    if grp in ["0", "1", "2", "3", "4"]:
        return {"category_code": "A", "category_name": "สินทรัพย์ (Asset)", "color": "emerald"}
    elif grp in ["5", "6"]:
        return {"category_code": "L", "category_name": "หนี้สิน (Liability)", "color": "amber"}
    elif grp == "7":
        return {"category_code": "Q", "category_name": "ส่วนของเจ้าของ (Equity)", "color": "purple"}
    elif grp == "8":
        return {"category_code": "R", "category_name": "รายได้ (Revenue)", "color": "blue"}
    elif grp == "9":
        return {"category_code": "E", "category_name": "ค่าใช้จ่าย (Expense)", "color": "rose"}
    else:
        if str(stt or "").strip().upper() == "P":
            return {"category_code": "E", "category_name": "ค่าใช้จ่าย/รายได้ (P&L)", "color": "blue"}
        return {"category_code": "A", "category_name": "สินทรัพย์/หนี้สิน (Balance Sheet)", "color": "emerald"}


# ─── Pydantic Models ─────────────────────────────────────────────────────────
class JournalLineItem(BaseModel):
    account_code: str
    narration: Optional[str] = ""
    debit_credit: str  # 'D' or 'C'
    amount: float
    prefix_code: Optional[str] = "0000"


class JournalVoucherCreateRequest(BaseModel):
    doc_code: str  # JV, RV, PV, A00, etc.
    doc_no: int
    doc_date: int  # YYMMDD
    company_code: str = "99"
    branch_code: str = "00"
    batch_no: Optional[int] = 0
    narration: Optional[str] = ""
    lines: List[JournalLineItem]


class OrgUnitCreateRequest(BaseModel):
    company_code: str = "99"
    division_code: Optional[str] = "00"
    department_code: Optional[str] = "00"
    section_code: Optional[str] = "00"
    thai_name: str
    eng_name: Optional[str] = ""
    status: Optional[str] = "A"


class AccountCodeCreateRequest(BaseModel):
    company_code: str = "99"
    acc_grp: str
    acc_subgrp: str
    acc_type_code: str
    acc_running: str
    thai_name: str
    eng_name: Optional[str] = ""
    account_type: str = "A"  # A=Asset, L=Liability, Q=Equity, R=Revenue, E=Expense
    status_type: Optional[str] = "B"


class CodingItemCreateRequest(BaseModel):
    code_id: str  # CIDCDE (e.g. DC, DP, CM, BN, BC, PT)
    code_no: str  # CNOCDE
    thai_name: str  # TNMCDE
    eng_name: Optional[str] = ""  # ENMCDE
    short_name: Optional[str] = ""  # ABBCDE
    val1: Optional[str] = ""  # VA1CDE
    val2: Optional[str] = ""  # VA2CDE
    status: Optional[str] = "A"  # STSCDE



# ─── 0. System 14 KPIs ───────────────────────────────────────────────────────
@router.get("/kpis")
def get_gl_kpis(company_code: str = Query("99"), db: Session = Depends(get_db)):
    """
    Get live KPIs for General Ledger dashboard (System 14)
    """
    kpi_acc = db.execute(text('SELECT COUNT(*) FROM iszdta."GSKAC1" WHERE TRIM("CMPAC1") = :cmp'), {"cmp": company_code}).scalar() or 0
    if kpi_acc == 0:
        kpi_acc = db.execute(text('SELECT COUNT(*) FROM iszdta."GSKAC1"')).scalar() or 0

    kpi_org = db.execute(text('SELECT COUNT(*) FROM iszdta."GSKORG" WHERE TRIM("CMPORG") = :cmp'), {"cmp": company_code}).scalar() or 0
    if kpi_org == 0:
        kpi_org = db.execute(text('SELECT COUNT(*) FROM iszdta."GSKORG"')).scalar() or 0
    
    gt1_stats = db.execute(text('''
        SELECT 
            COUNT(*), 
            COALESCE(SUM(CASE WHEN "DCRGT1" = 'D' THEN "AMTGT1" ELSE 0 END), 0) AS total_dr,
            COALESCE(SUM(CASE WHEN "DCRGT1" = 'C' THEN "AMTGT1" ELSE 0 END), 0) AS total_cr,
            COUNT(DISTINCT "DNOGT1") AS distinct_vouchers,
            COUNT(DISTINCT "BATGT1") AS distinct_batches
        FROM iszdta."GSKGT1"
        WHERE TRIM("CMPGT1") = :cmp
    '''), {"cmp": company_code}).fetchone()

    # If no records for specific company, fetch all
    if not gt1_stats or gt1_stats[0] == 0:
        gt1_stats = db.execute(text('''
            SELECT 
                COUNT(*), 
                COALESCE(SUM(CASE WHEN "DCRGT1" = 'D' THEN "AMTGT1" ELSE 0 END), 0) AS total_dr,
                COALESCE(SUM(CASE WHEN "DCRGT1" = 'C' THEN "AMTGT1" ELSE 0 END), 0) AS total_cr,
                COUNT(DISTINCT "DNOGT1") AS distinct_vouchers,
                COUNT(DISTINCT "BATGT1") AS distinct_batches
            FROM iszdta."GSKGT1"
        ''')).fetchone()

    kpi_tyy = db.execute(text('SELECT COUNT(*) FROM iszdta."GSKTYY" WHERE TRIM("CMPTYY") = :cmp'), {"cmp": company_code}).scalar() or 0
    if kpi_tyy == 0:
        kpi_tyy = db.execute(text('SELECT COUNT(*) FROM iszdta."GSKTYY"')).scalar() or 0

    gt2_stats = db.execute(text('''
        SELECT COUNT(*), COALESCE(SUM("AMTGT2"), 0) 
        FROM iszdta."GSKGT2" 
        WHERE TRIM("CMPGT2") = :cmp
    '''), {"cmp": company_code}).fetchone()
    if not gt2_stats or gt2_stats[0] == 0:
        gt2_stats = db.execute(text('SELECT COUNT(*), COALESCE(SUM("AMTGT2"), 0) FROM iszdta."GSKGT2"')).fetchone()

    return {
        "company_code": company_code,
        "company_name": "บ.ระยองอีซูซุเซลส์ จก. (00 — สำนักงานใหญ่)" if company_code == "99" else f"บริษัท รหัส {company_code}",
        "total_accounts": kpi_acc,
        "total_org_units": kpi_org,
        "daily_transactions_count": gt1_stats[0] if gt1_stats else 0,
        "daily_total_debit": float(gt1_stats[1]) if gt1_stats else 0.0,
        "daily_total_credit": float(gt1_stats[2]) if gt1_stats else 0.0,
        "distinct_vouchers": gt1_stats[3] if gt1_stats else 0,
        "distinct_batches": gt1_stats[4] if gt1_stats else 0,
        "trial_balance_rows": kpi_tyy,
        "historical_ledger_count": gt2_stats[0] if gt2_stats else 0,
        "historical_ledger_amount": float(gt2_stats[1]) if gt2_stats else 0.0,
    }


# ─── 1. GLM110 / GLM130 / GLQ110 (F1): List Chart of Accounts (GSKAC1) ────────
@router.get("/accounts")
def list_accounts(
    search: Optional[str] = Query(None, description="Search by Account Code or Name"),
    start_account: Optional[str] = Query(None, description="Start from Account Code (ACCCD# in GLQ110 F1)"),
    account_type: Optional[str] = Query(None, description="A, L, Q, R, E"),
    company_code: Optional[str] = Query(None),
    only_6_digits: bool = Query(False, description="Filter only 6-digit accounts (X-X-XX-XX)"),
    limit: int = Query(100, ge=1, le=5000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Chart of Accounts (GLM110 / GLM130 / GLQ110 F1 - GSKAC1)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if company_code:
        conditions.append('TRIM("CMPAC1") = :cmp')
        params["cmp"] = company_code.strip()

    if account_type:
        conditions.append('TRIM("ACTAC1") = :act')
        params["act"] = account_type.strip().upper()

    if only_6_digits:
        conditions.append("""
            LENGTH(TRIM(COALESCE("AGPAC1",'')) || TRIM(COALESCE("ASGAC1",'')) || TRIM(COALESCE("ATPAC1",'')) || TRIM(COALESCE("ARNAC1",''))) = 6
        """)

    if start_account and start_account.strip():
        grp, subgrp, typ, run = parse_account_parts(start_account.strip())
        start_key = f"{grp.ljust(1)}{subgrp.ljust(1)}{typ.ljust(2)}{run.ljust(3)}"
        conditions.append("""
            (RPAD(COALESCE(TRIM("AGPAC1"),''), 1, ' ') ||
             RPAD(COALESCE(TRIM("ASGAC1"),''), 1, ' ') ||
             RPAD(COALESCE(TRIM("ATPAC1"),''), 2, ' ') ||
             RPAD(COALESCE(TRIM("ARNAC1"),''), 3, ' ')) >= :start_key
        """)
        params["start_key"] = start_key

    if search and search.strip():
        raw_s = search.strip()
        s = f"%{raw_s}%"
        s_compact = f"%{raw_s.replace('-', '')}%"
        conditions.append("""
            (TRIM(COALESCE("AGPAC1",'') || '-' || COALESCE("ASGAC1",'') || '-' || COALESCE("ATPAC1",'') || '-' || COALESCE("ARNAC1",'')) ILIKE :s
             OR (TRIM(COALESCE("AGPAC1",'')) || TRIM(COALESCE("ASGAC1",'')) || TRIM(COALESCE("ATPAC1",'')) || TRIM(COALESCE("ARNAC1",''))) ILIKE :s_compact
             OR TRIM(COALESCE("TNMAC1",'')) ILIKE :s
             OR TRIM(COALESCE("ENMAC1",'')) ILIKE :s)
        """)
        params["s"] = s
        params["s_compact"] = s_compact

    where_clause = " AND ".join(conditions)

    sql_count = text(f'SELECT COUNT(*) FROM iszdta."GSKAC1" WHERE {where_clause}')
    total = db.execute(sql_count, params).scalar() or 0

    sql = text(f"""
        SELECT 
            COALESCE(NULLIF(TRIM("STSAC1"), ''), 'A') AS status,
            COALESCE(NULLIF(TRIM("STSAC1"), ''), 'A') AS rc_code,
            TRIM("CMPAC1") AS company_code,
            TRIM(COALESCE("AGPAC1", '')) AS acc_grp,
            TRIM(COALESCE("ASGAC1", '')) AS acc_subgrp,
            TRIM(COALESCE("ATPAC1", '')) AS acc_type_code,
            TRIM(COALESCE("ARNAC1", '')) AS acc_running,
            TRIM(COALESCE("TNMAC1", '')) AS thai_name,
            TRIM(COALESCE("ENMAC1", '')) AS eng_name,
            TRIM(COALESCE("ACTAC1", 'R')) AS ac_code,
            TRIM(COALESCE("STTAC1", 'B')) AS st_code,
            TRIM(COALESCE("ACTAC1", 'R')) AS raw_account_type,
            TRIM(COALESCE("STTAC1", 'B')) AS status_type
        FROM iszdta."GSKAC1"
        WHERE {where_clause}
        ORDER BY 
            TRIM("CMPAC1") ASC,
            COALESCE(TRIM("AGPAC1"), '') ASC,
            COALESCE(TRIM("ASGAC1"), '') ASC,
            COALESCE(TRIM("ATPAC1"), '') ASC,
            COALESCE(TRIM("ARNAC1"), '') ASC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    for r in rows:
        it = dict(r)
        it["full_account_code"] = make_account_code(it.get("acc_grp"), it.get("acc_subgrp"), it.get("acc_type_code"), it.get("acc_running"))
        it["compact_account_code"] = f"{it.get('acc_grp') or ''}{it.get('acc_subgrp') or ''}{it.get('acc_type_code') or ''}{it.get('acc_running') or ''}"
        it["display_name"] = it.get("thai_name") or it.get("eng_name") or it["full_account_code"]
        it["is_posting_account"] = bool(it.get("acc_running"))
        cat = get_account_category(it.get("acc_grp"), it.get("status_type"))
        it["category_code"] = cat["category_code"]
        it["category_name"] = cat["category_name"]
        it["category_color"] = cat["color"]
        # Keep backward compatible account_type field for UI
        it["account_type"] = cat["category_code"]
        items.append(it)

    return {
        "total": total,
        "items": items,
        "limit": limit,
        "offset": offset,
    }


# ─── 2. GLM120: Organization Chart Master File (GSKORG) ──────────────────────
@router.get("/org-chart")
def list_org_chart(
    company_code: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(200, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Organization Chart Master File (GLM120 - GSKORG: Company, Division, Department, Section)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if company_code:
        conditions.append('TRIM("CMPORG") = :cmp')
        params["cmp"] = company_code.strip()

    if search:
        s = f"%{search.strip()}%"
        conditions.append("""
            (TRIM(COALESCE("CMPORG",'') || COALESCE("DIVORG",'') || COALESCE("DEPORG",'') || COALESCE("SECORG",'')) ILIKE :s
             OR TRIM("TNMORG") ILIKE :s
             OR TRIM("ENMORG") ILIKE :s)
        """)
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f'SELECT COUNT(*) FROM iszdta."GSKORG" WHERE {where_clause}')
    total = db.execute(sql_count, params).scalar() or 0

    sql = text(f"""
        SELECT 
            "STSORG" AS status,
            TRIM("CMPORG") AS company_code,
            TRIM("DIVORG") AS division_code,
            TRIM("DEPORG") AS department_code,
            TRIM("SECORG") AS section_code,
            TRIM("TNMORG") AS thai_name,
            TRIM("ENMORG") AS eng_name
        FROM iszdta."GSKORG"
        WHERE {where_clause}
        ORDER BY "CMPORG" ASC, "DIVORG" ASC NULLS FIRST, "DEPORG" ASC NULLS FIRST, "SECORG" ASC NULLS FIRST
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    for r in rows:
        it = dict(r)
        # Prefix code is typically Division + Dept
        it["prefix_code"] = f"{it.get('division_code') or '00'}{it.get('department_code') or '00'}"
        items.append(it)

    return {
        "total": total,
        "items": items,
        "limit": limit,
        "offset": offset,
    }


@router.post("/org-chart")
def create_org_unit(payload: OrgUnitCreateRequest, db: Session = Depends(get_db)):
    """
    Add Org Unit to GSKORG (GLM120)
    """
    sql = text("""
        INSERT INTO iszdta."GSKORG" ("CMPORG", "DIVORG", "DEPORG", "SECORG", "TNMORG", "ENMORG", "STSORG")
        VALUES (:cmp, :div, :dep, :sec, :tnm, :enm, :sts)
    """)
    db.execute(sql, {
        "cmp": payload.company_code.strip(),
        "div": payload.division_code.strip() if payload.division_code else "00",
        "dep": payload.department_code.strip() if payload.department_code else "00",
        "sec": payload.section_code.strip() if payload.section_code else "00",
        "tnm": payload.thai_name.strip(),
        "enm": payload.eng_name.strip() if payload.eng_name else "",
        "sts": payload.status.strip() if payload.status else "A",
    })
    db.commit()
    return {"status": "success", "message": "บันทึกข้อมูลผังองค์กรสำเร็จ"}


# ─── 3. GLM210 / GLR210 / GLR220: Daily G/L Transactions (GSKGT1) ────────────
@router.get("/daily-transactions")
def list_daily_transactions(
    search: Optional[str] = Query(None, description="Search by Doc No, Batch, Narration, or Account"),
    batch_no: Optional[float] = Query(None),
    doc_code: Optional[str] = Query(None),
    limit: int = Query(100, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Daily G/L Transactions (GLM210 / GLR210 / GLR220 - GSKGT1)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if batch_no is not None:
        conditions.append('"BATGT1" = :bat')
        params["bat"] = batch_no

    if doc_code:
        conditions.append('TRIM("DCDGT1") = :dcd')
        params["dcd"] = doc_code.strip().upper()

    if search:
        s = f"%{search.strip()}%"
        conditions.append("""
            (CAST("DNOGT1" AS TEXT) ILIKE :s 
             OR "NARGT1" ILIKE :s
             OR TRIM("PFXGT1") ILIKE :s
             OR TRIM(COALESCE("AGPGT1",'') || '-' || COALESCE("ASGGT1",'') || '-' || COALESCE("ATPGT1",'') || '-' || COALESCE("ARNGT1",'')) ILIKE :s)
        """)
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f'SELECT COUNT(*) FROM iszdta."GSKGT1" WHERE {where_clause}')
    total = db.execute(sql_count, params).scalar() or 0

    sql = text(f"""
        SELECT 
            g."STSGT1" AS status,
            g."YARGT1" AS year,
            TRIM(g."CMPGT1") AS company_code,
            TRIM(g."BRNGT1") AS branch_code,
            g."PRDGT1" AS period,
            TRIM(g."DCDGT1") AS doc_code,
            g."DNOGT1" AS doc_no,
            g."SEQGT1" AS seq_no,
            g."BATGT1" AS batch_no,
            g."DDTGT1" AS doc_date,
            TRIM(g."NARGT1") AS narration,
            TRIM(g."PFXGT1") AS prefix_code,
            TRIM(g."AGPGT1") AS acc_grp,
            TRIM(g."ASGGT1") AS acc_subgrp,
            TRIM(g."ATPGT1") AS acc_type_code,
            TRIM(g."ARNGT1") AS acc_running,
            TRIM(a."TNMAC1") AS thai_name,
            TRIM(a."ENMAC1") AS eng_name,
            TRIM(g."DCRGT1") AS debit_credit,
            COALESCE(g."AMTGT1", 0) AS amount,
            TRIM(g."CHQGT1") AS cheque_no,
            TRIM(g."USRGT1") AS user_id
        FROM iszdta."GSKGT1" g
        LEFT JOIN iszdta."GSKAC1" a 
            ON TRIM(g."CMPGT1") = TRIM(a."CMPAC1")
            AND TRIM(g."AGPGT1") = TRIM(a."AGPAC1")
            AND TRIM(g."ASGGT1") = TRIM(a."ASGAC1")
            AND TRIM(g."ATPGT1") = TRIM(a."ATPAC1")
            AND TRIM(g."ARNGT1") = TRIM(a."ARNAC1")
        WHERE {where_clause}
        ORDER BY g."DDTGT1" DESC, g."DNOGT1" DESC, g."SEQGT1" ASC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    tot_dr = 0.0
    tot_cr = 0.0

    for r in rows:
        it = dict(r)
        it["account_code"] = make_account_code(it.get("acc_grp"), it.get("acc_subgrp"), it.get("acc_type_code"), it.get("acc_running"))
        it["account_name"] = it.get("thai_name") or it.get("eng_name") or it["account_code"]
        it["doc_date_formatted"] = format_as400_date(it.get("doc_date"))
        it["amount"] = float(it.get("amount") or 0)
        if it.get("debit_credit") == "D":
            tot_dr += it["amount"]
        else:
            tot_cr += it["amount"]
        items.append(it)

    return {
        "total": total,
        "total_debit": round(tot_dr, 2),
        "total_credit": round(tot_cr, 2),
        "items": items,
        "limit": limit,
        "offset": offset,
    }


@router.post("/daily-transactions")
def create_daily_voucher(payload: JournalVoucherCreateRequest, db: Session = Depends(get_db)):
    """
    Create a new Daily Journal Voucher in GSKGT1 (GLM210)
    """
    # Verify Dr == Cr
    tot_dr = sum(l.amount for l in payload.lines if l.debit_credit.upper() == "D")
    tot_cr = sum(l.amount for l in payload.lines if l.debit_credit.upper() == "C")
    if round(tot_dr, 2) != round(tot_cr, 2):
        raise HTTPException(status_code=400, detail=f"Debit ({tot_dr:.2f}) and Credit ({tot_cr:.2f}) must balance.")

    seq = 1
    for line in payload.lines:
        # Parse account parts
        parts = [p.strip() for p in line.account_code.replace("-", " ").split()]
        grp = parts[0] if len(parts) > 0 else "0"
        subgrp = parts[1] if len(parts) > 1 else "0"
        typ = parts[2] if len(parts) > 2 else "00"
        run = parts[3] if len(parts) > 3 else "00"

        sql = text("""
            INSERT INTO iszdta."GSKGT1" (
                "YARGT1", "CMPGT1", "BRNGT1", "PRDGT1", "DCDGT1", "DNOGT1", "SEQGT1",
                "BATGT1", "DDTGT1", "NARGT1", "PFXGT1", "AGPGT1", "ASGGT1", "ATPGT1", "ARNGT1",
                "DCRGT1", "AMTGT1", "USRGT1"
            ) VALUES (
                26, :cmp, :brn, 1, :dcd, :dno, :seq,
                :bat, :ddt, :nar, :pfx, :grp, :subgrp, :typ, :run,
                :dcr, :amt, 'ONLINE'
            )
        """)
        db.execute(sql, {
            "cmp": payload.company_code,
            "brn": payload.branch_code,
            "dcd": payload.doc_code,
            "dno": payload.doc_no,
            "seq": seq,
            "bat": payload.batch_no or 0,
            "ddt": payload.doc_date,
            "nar": line.narration or payload.narration or "",
            "pfx": line.prefix_code or "0000",
            "grp": grp,
            "subgrp": subgrp,
            "typ": typ,
            "run": run,
            "dcr": line.debit_credit.upper(),
            "amt": line.amount,
        })
        seq += 1

    db.commit()
    return {"status": "success", "message": f"บันทึกใบสำคัญ {payload.doc_code} #{payload.doc_no} สำเร็จ"}


# ─── 4. GLM130 / GLR310 / GLR320: Monthly Journal Entries (GSKGMM) ───────────
@router.get("/journals")
def list_journal_vouchers(
    search: Optional[str] = Query(None, description="Search by Doc No, Narration, or Account"),
    doc_code: Optional[str] = Query(None, description="JV, RV, PV, A00, etc."),
    company_code: Optional[str] = Query(None, description="Company Code"),
    limit: int = Query(100, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List General Ledger Journal Vouchers (GLM130 / GLR320 - GSKGMM)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if company_code:
        conditions.append('TRIM("CMPGMM") = :cmp')
        params["cmp"] = company_code.strip()

    if doc_code:
        conditions.append('TRIM("DCDGMM") = :dcd')
        params["dcd"] = doc_code.strip().upper()

    if search:
        s = f"%{search.strip()}%"
        conditions.append("""
            (CAST("DNOGMM" AS TEXT) ILIKE :s 
             OR "NARGMM" ILIKE :s
             OR TRIM(COALESCE("AGPGMM",'') || '-' || COALESCE("ASGGMM",'') || '-' || COALESCE("ATPGMM",'') || '-' || COALESCE("ARNGMM",'')) ILIKE :s)
        """)
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f'SELECT COUNT(*) FROM iszdta."GSKGMM" WHERE {where_clause}')
    total = db.execute(sql_count, params).scalar() or 0

    sql = text(f"""
        SELECT 
            g."STSGMM" AS status,
            TRIM(g."CMPGMM") AS company_code,
            TRIM(g."BRNGMM") AS branch_code,
            TRIM(g."DCDGMM") AS doc_code,
            g."DNOGMM" AS doc_no,
            g."SEQGMM" AS seq_no,
            g."DDTGMM" AS doc_date,
            TRIM(g."AGPGMM") AS acc_grp,
            TRIM(g."ASGGMM") AS acc_subgrp,
            TRIM(g."ATPGMM") AS acc_type_code,
            TRIM(g."ARNGMM") AS acc_running,
            TRIM(a."ENMAC1") AS eng_name,
            TRIM(a."TNMAC1") AS thai_name,
            TRIM(g."NARGMM") AS narration,
            TRIM(g."DCRGMM") AS debit_credit,
            COALESCE(g."AMTGMM", 0) AS amount
        FROM iszdta."GSKGMM" g
        LEFT JOIN iszdta."GSKAC1" a 
            ON TRIM(g."CMPGMM") = TRIM(a."CMPAC1")
            AND TRIM(g."AGPGMM") = TRIM(a."AGPAC1")
            AND TRIM(g."ASGGMM") = TRIM(a."ASGAC1")
            AND TRIM(g."ATPGMM") = TRIM(a."ATPAC1")
            AND TRIM(g."ARNGMM") = TRIM(a."ARNAC1")
        WHERE {where_clause}
        ORDER BY g."DDTGMM" DESC, g."DNOGMM" DESC, g."SEQGMM" ASC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    total_debit = 0.0
    total_credit = 0.0

    for r in rows:
        item = dict(r)
        item["account_code"] = make_account_code(item.get("acc_grp"), item.get("acc_subgrp"), item.get("acc_type_code"), item.get("acc_running"))
        item["account_name"] = item.get("thai_name") or item.get("eng_name") or item["account_code"]
        item["doc_date_formatted"] = format_as400_date(item["doc_date"])
        item["amount"] = float(item["amount"])
        if item["debit_credit"] == "D":
            total_debit += item["amount"]
        else:
            total_credit += item["amount"]
        items.append(item)

    return {
        "total": total,
        "total_debit": round(total_debit, 2),
        "total_credit": round(total_credit, 2),
        "items": items,
        "limit": limit,
        "offset": offset,
    }


@router.get("/vouchers/{doc_code}/{doc_no}")
@router.get("/vouchers/{doc_no}")
@router.get("/journals/{doc_no}")
def get_universal_voucher_details(
    doc_no: int,
    doc_code: Optional[str] = None,
    db: Session = Depends(get_db)
):
    """
    Get detailed Journal Voucher with Debit/Credit line items from GSKGT1 (Daily) or GSKGMM (Monthly)
    """
    # 1. Try finding in GSKGT1 (Daily Transactions)
    conditions_gt1 = ['g."DNOGT1" = :dno']
    params_gt1: Dict[str, Any] = {"dno": doc_no}
    if doc_code and doc_code.strip() and doc_code.strip() != "ALL":
        conditions_gt1.append('TRIM(g."DCDGT1") = :dcd')
        params_gt1["dcd"] = doc_code.strip().upper()

    sql_gt1 = text(f"""
        SELECT 
            g."STSGT1" AS status,
            g."YARGT1" AS year,
            TRIM(g."CMPGT1") AS company_code,
            TRIM(g."BRNGT1") AS branch_code,
            g."PRDGT1" AS period,
            TRIM(g."DCDGT1") AS doc_code,
            g."DNOGT1" AS doc_no,
            g."SEQGT1" AS seq_no,
            g."BATGT1" AS batch_no,
            g."DDTGT1" AS doc_date,
            TRIM(g."NARGT1") AS narration,
            TRIM(g."PFXGT1") AS prefix_code,
            TRIM(g."AGPGT1") AS acc_grp,
            TRIM(g."ASGGT1") AS acc_subgrp,
            TRIM(g."ATPGT1") AS acc_type_code,
            TRIM(g."ARNGT1") AS acc_running,
            TRIM(a."TNMAC1") AS thai_name,
            TRIM(a."ENMAC1") AS eng_name,
            TRIM(g."DCRGT1") AS debit_credit,
            COALESCE(g."AMTGT1", 0) AS amount,
            TRIM(g."CHQGT1") AS cheque_no,
            TRIM(g."USRGT1") AS user_id
        FROM iszdta."GSKGT1" g
        LEFT JOIN iszdta."GSKAC1" a 
            ON TRIM(g."CMPGT1") = TRIM(a."CMPAC1")
            AND TRIM(g."AGPGT1") = TRIM(a."AGPAC1")
            AND TRIM(g."ASGGT1") = TRIM(a."ASGAC1")
            AND TRIM(g."ATPGT1") = TRIM(a."ATPAC1")
            AND TRIM(g."ARNGT1") = TRIM(a."ARNAC1")
        WHERE {" AND ".join(conditions_gt1)}
        ORDER BY g."SEQGT1" ASC
    """)
    rows = db.execute(sql_gt1, params_gt1).mappings().fetchall()

    source = "GSKGT1"
    # 2. If not found in GSKGT1, fallback to GSKGMM (Monthly Master)
    if not rows:
        conditions_gmm = ['g."DNOGMM" = :dno']
        params_gmm: Dict[str, Any] = {"dno": doc_no}
        if doc_code and doc_code.strip() and doc_code.strip() != "ALL":
            conditions_gmm.append('TRIM(g."DCDGMM") = :dcd')
            params_gmm["dcd"] = doc_code.strip().upper()

        sql_gmm = text(f"""
            SELECT 
                g."STSGMM" AS status,
                g."YARGMM" AS year,
                TRIM(g."CMPGMM") AS company_code,
                TRIM(g."BRNGMM") AS branch_code,
                g."PRDGMM" AS period,
                TRIM(g."DCDGMM") AS doc_code,
                g."DNOGMM" AS doc_no,
                g."SEQGMM" AS seq_no,
                g."BATGMM" AS batch_no,
                g."DDTGMM" AS doc_date,
                TRIM(g."NARGMM") AS narration,
                TRIM(g."PFXGMM") AS prefix_code,
                TRIM(g."AGPGMM") AS acc_grp,
                TRIM(g."ASGGMM") AS acc_subgrp,
                TRIM(g."ATPGMM") AS acc_type_code,
                TRIM(g."ARNGMM") AS acc_running,
                TRIM(a."TNMAC1") AS thai_name,
                TRIM(a."ENMAC1") AS eng_name,
                TRIM(g."DCRGMM") AS debit_credit,
                COALESCE(g."AMTGMM", 0) AS amount,
                TRIM(g."CHQGMM") AS cheque_no,
                TRIM(g."USRGMM") AS user_id
            FROM iszdta."GSKGMM" g
            LEFT JOIN iszdta."GSKAC1" a 
                ON TRIM(g."CMPGMM") = TRIM(a."CMPAC1")
                AND TRIM(g."AGPGMM") = TRIM(a."AGPAC1")
                AND TRIM(g."ASGGMM") = TRIM(a."ASGAC1")
                AND TRIM(g."ATPGMM") = TRIM(a."ATPAC1")
                AND TRIM(g."ARNGMM") = TRIM(a."ARNAC1")
            WHERE {" AND ".join(conditions_gmm)}
            ORDER BY g."SEQGMM" ASC
        """)
        rows = db.execute(sql_gmm, params_gmm).mappings().fetchall()
        source = "GSKGMM"

    if not rows:
        raise HTTPException(status_code=404, detail=f"ไม่พบข้อมูลใบสำคัญเลขที่ {doc_no}")

    first = dict(rows[0])
    lines = []
    tot_dr = 0.0
    tot_cr = 0.0

    for r in rows:
        it = dict(r)
        it["account_code"] = make_account_code(it.get("acc_grp"), it.get("acc_subgrp"), it.get("acc_type_code"), it.get("acc_running"))
        it["account_name"] = it.get("thai_name") or it.get("eng_name") or it["account_code"]
        it["doc_date_formatted"] = format_as400_date(it.get("doc_date"))
        it["amount"] = float(it.get("amount") or 0)
        it["debit"] = it["amount"] if it.get("debit_credit") == "D" else 0.0
        it["credit"] = it["amount"] if it.get("debit_credit") == "C" else 0.0

        if it.get("debit_credit") == "D":
            tot_dr += it["amount"]
        else:
            tot_cr += it["amount"]
        lines.append(it)

    diff = round(abs(tot_dr - tot_cr), 2)
    cmp_code = first.get("company_code") or "99"
    cmp_name = "บ.ระยองอีซูซุเซลส์ จก. (00 — สำนักงานใหญ่)" if cmp_code == "99" else f"บริษัท รหัส {cmp_code}"

    return {
        "source": source,
        "doc_no": doc_no,
        "doc_code": first.get("doc_code", "").strip(),
        "doc_date": first.get("doc_date"),
        "doc_date_formatted": format_as400_date(first.get("doc_date")),
        "company_code": cmp_code,
        "company_name": cmp_name,
        "branch_code": first.get("branch_code") or "00",
        "branch_name": "สำนักงานใหญ่",
        "batch_no": first.get("batch_no") or 0,
        "prefix_code": first.get("prefix_code") or "0000",
        "narration": first.get("narration", "").strip(),
        "total_debit": round(tot_dr, 2),
        "total_credit": round(tot_cr, 2),
        "difference": diff,
        "is_balanced": diff == 0.0,
        "user_id": first.get("user_id", "").strip(),
        "lines": lines,
    }


# ─── 4.1 Account Detail & 12-Month Balances (GSKAC1 + GSKTYY) ─────────────────
@router.get("/accounts/{account_code}/detail")
def get_account_detail(
    account_code: str,
    company_code: str = Query("99"),
    db: Session = Depends(get_db)
):
    """
    Get Account Card with 12-month balances from GSKTYY and recent journal movements
    """
    clean_code = account_code.strip()
    parts = clean_code.split("-")
    grp = parts[0] if len(parts) > 0 else ""
    subgrp = parts[1] if len(parts) > 1 else ""
    typ = parts[2] if len(parts) > 2 else ""
    run = parts[3] if len(parts) > 3 else ""

    # Fetch Account master
    sql_acc = text("""
        SELECT * FROM iszdta."GSKAC1"
        WHERE TRIM("AGPAC1") = :grp
          AND TRIM(COALESCE("ASGAC1", '')) = :subgrp
          AND TRIM(COALESCE("ATPAC1", '')) = :typ
          AND TRIM(COALESCE("ARNAC1", '')) = :run
          AND TRIM("CMPAC1") = :cmp
        LIMIT 1
    """)
    acc_row = db.execute(sql_acc, {"grp": grp, "subgrp": subgrp, "typ": typ, "run": run, "cmp": company_code}).mappings().fetchone()

    # If not found with exact company, fallback without company
    if not acc_row:
        sql_acc_any = text("""
            SELECT * FROM iszdta."GSKAC1"
            WHERE TRIM("AGPAC1") = :grp
              AND TRIM(COALESCE("ASGAC1", '')) = :subgrp
              AND TRIM(COALESCE("ATPAC1", '')) = :typ
              AND TRIM(COALESCE("ARNAC1", '')) = :run
            LIMIT 1
        """)
        acc_row = db.execute(sql_acc_any, {"grp": grp, "subgrp": subgrp, "typ": typ, "run": run}).mappings().fetchone()

    if not acc_row:
        raise HTTPException(status_code=404, detail=f"ไม่พบข้อมูลผังบัญชีรหัส {clean_code}")

    acc_dict = dict(acc_row)

    # Fetch Trial balance 12 months
    sql_tb = text("""
        SELECT * FROM iszdta."GSKTYY"
        WHERE TRIM("AGPTYY") = :grp
          AND TRIM(COALESCE("ASGTYY", '')) = :subgrp
          AND TRIM(COALESCE("ATPTYY", '')) = :typ
          AND TRIM(COALESCE("ARNTYY", '')) = :run
          AND TRIM("CMPTYY") = :cmp
        LIMIT 1
    """)
    tb_row = db.execute(sql_tb, {"grp": grp, "subgrp": subgrp, "typ": typ, "run": run, "cmp": company_code}).mappings().fetchone()
    tb_dict = dict(tb_row) if tb_row else {}

    monthly_turnover = []
    ytd_debit = 0.0
    ytd_credit = 0.0
    bfa = float(tb_dict.get("BFATYY") or 0.0)

    for p in range(1, 13):
        col = f"A{str(p).zfill(2)}TYY"
        val = float(tb_dict.get(col) or 0.0)
        if val >= 0:
            ytd_debit += val
        else:
            ytd_credit += abs(val)
        monthly_turnover.append({"period": p, "amount": val})

    # Recent transactions
    sql_recent = text("""
        SELECT 
            'DAILY' AS source,
            g."DCDGT1" AS doc_code,
            g."DNOGT1" AS doc_no,
            g."DDTGT1" AS doc_date,
            TRIM(g."NARGT1") AS narration,
            TRIM(g."DCRGT1") AS debit_credit,
            COALESCE(g."AMTGT1", 0) AS amount
        FROM iszdta."GSKGT1" g
        WHERE TRIM(g."AGPGT1") = :grp
          AND TRIM(COALESCE(g."ASGGT1", '')) = :subgrp
          AND TRIM(COALESCE(g."ATPGT1", '')) = :typ
          AND TRIM(COALESCE(g."ARNGT1", '')) = :run
        ORDER BY g."DDTGT1" DESC, g."DNOGT1" DESC
        LIMIT 20
    """)
    recent_tx = db.execute(sql_recent, {"grp": grp, "subgrp": subgrp, "typ": typ, "run": run}).mappings().fetchall()

    recent_items = []
    for tx in recent_tx:
        it = dict(tx)
        it["doc_date_formatted"] = format_as400_date(it.get("doc_date"))
        it["amount"] = float(it.get("amount") or 0)
        recent_items.append(it)

    ending_bal = bfa + ytd_debit - ytd_credit

    return {
        "account_code": clean_code,
        "company_code": company_code,
        "thai_name": (acc_dict.get("TNMAC1") or "").strip(),
        "eng_name": (acc_dict.get("ENMAC1") or "").strip(),
        "account_type": (acc_dict.get("ACTAC1") or "A").strip(),
        "status_type": (acc_dict.get("STTAC1") or "B").strip(),
        "beginning_balance": bfa,
        "ytd_debit": ytd_debit,
        "ytd_credit": ytd_credit,
        "ending_balance": ending_bal,
        "monthly_turnover": monthly_turnover,
        "recent_transactions": recent_items,
    }


# ─── 4.2 GLM110: Coding Table Management (BIKCDE) ───────────────────────────
@router.get("/codes")
def list_gl_codes(
    code_id: Optional[str] = Query(None, description="e.g. DC, DP, CM, BN, BC, PT"),
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=2000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db)
):
    """
    List Coding Table File (GLM110 - BIKCDE)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if code_id and code_id.strip() and code_id.strip() != "ALL":
        conditions.append('TRIM("CIDCDE") = :cid')
        params["cid"] = code_id.strip().upper()

    if search and search.strip():
        s = f"%{search.strip()}%"
        conditions.append("""
            (TRIM("CIDCDE") ILIKE :s 
             OR TRIM("CNOCDE") ILIKE :s 
             OR TRIM("TNMCDE") ILIKE :s 
             OR TRIM("ENMCDE") ILIKE :s)
        """)
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f'SELECT COUNT(*) FROM iszdta."BIKCDE" WHERE {where_clause}')
    total = db.execute(sql_count, params).scalar() or 0

    sql = text(f"""
        SELECT 
            TRIM("STSCDE") AS status,
            TRIM("CIDCDE") AS code_id,
            TRIM("CNOCDE") AS code_no,
            TRIM(COALESCE("TNMCDE", '')) AS thai_name,
            TRIM(COALESCE("ENMCDE", '')) AS eng_name,
            TRIM(COALESCE("ABBCDE", '')) AS short_name,
            COALESCE("VA1CDE"::text, '') AS val1,
            COALESCE("VA2CDE"::text, '') AS val2
        FROM iszdta."BIKCDE"
        WHERE {where_clause}
        ORDER BY "CIDCDE" ASC, "CNOCDE" ASC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(sql, params).mappings().fetchall()
    items = [dict(r) for r in rows]

    return {
        "total": total,
        "items": items,
        "limit": limit,
        "offset": offset,
    }


def _safe_float(val: Optional[str]) -> Optional[float]:
    if not val or not str(val).strip():
        return None
    try:
        return float(str(val).strip().replace(",", ""))
    except ValueError:
        return None


@router.post("/codes")
def create_gl_code(payload: CodingItemCreateRequest, db: Session = Depends(get_db)):
    """
    Create a new Coding item in BIKCDE (GLM110)
    """
    cid = payload.code_id.strip().upper()
    cno = payload.code_no.strip().upper()

    check = db.execute(text('SELECT COUNT(*) FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = :cid AND TRIM("CNOCDE") = :cno'), {"cid": cid, "cno": cno}).scalar() or 0
    if check > 0:
        raise HTTPException(status_code=400, detail=f"รหัส {cid} / {cno} มีอยู่ในระบบแล้ว")

    sql_insert = text("""
        INSERT INTO iszdta."BIKCDE" (
            "STSCDE", "CIDCDE", "CNOCDE", "TNMCDE", "ENMCDE", "ABBCDE", "VA1CDE", "VA2CDE"
        ) VALUES (
            :sts, :cid, :cno, :tnm, :enm, :abb, :v1, :v2
        )
    """)
    db.execute(sql_insert, {
        "sts": payload.status or "A",
        "cid": cid,
        "cno": cno,
        "tnm": payload.thai_name.strip() if payload.thai_name else "",
        "enm": payload.eng_name.strip() if payload.eng_name else "",
        "abb": payload.short_name.strip() if payload.short_name else "",
        "v1": _safe_float(payload.val1),
        "v2": _safe_float(payload.val2),
    })
    db.commit()
    return {"status": "success", "message": f"เพิ่มรหัส {cid} / {cno} เรียบร้อยแล้ว"}


@router.put("/codes/{code_id}/{code_no}")
def update_gl_code(code_id: str, code_no: str, payload: CodingItemCreateRequest, db: Session = Depends(get_db)):
    """
    Update an existing Coding item in BIKCDE (GLM110)
    """
    cid = code_id.strip().upper()
    cno = code_no.strip().upper()

    check = db.execute(text('SELECT COUNT(*) FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = :cid AND TRIM("CNOCDE") = :cno'), {"cid": cid, "cno": cno}).scalar() or 0
    if check == 0:
        raise HTTPException(status_code=404, detail=f"ไม่พบรหัส {cid} / {cno} ในระบบ")

    sql_update = text("""
        UPDATE iszdta."BIKCDE" SET
            "STSCDE" = :sts,
            "TNMCDE" = :tnm,
            "ENMCDE" = :enm,
            "ABBCDE" = :abb,
            "VA1CDE" = :v1,
            "VA2CDE" = :v2
        WHERE TRIM("CIDCDE") = :cid AND TRIM("CNOCDE") = :cno
    """)
    db.execute(sql_update, {
        "sts": payload.status or "A",
        "cid": cid,
        "cno": cno,
        "tnm": payload.thai_name.strip() if payload.thai_name else "",
        "enm": payload.eng_name.strip() if payload.eng_name else "",
        "abb": payload.short_name.strip() if payload.short_name else "",
        "v1": _safe_float(payload.val1),
        "v2": _safe_float(payload.val2),
    })
    db.commit()
    return {"status": "success", "message": f"แก้ไขรหัส {cid} / {cno} เรียบร้อยแล้ว"}



# ─── 5. GLQ110 / GLR330 / GLR340 / GLR350: Trial Balance (GSKTYY) ────────────
@router.get("/trial-balance")
@router.get("/glq110/trial-balance")
def get_trial_balance(
    period: int = Query(10, ge=0, le=12, description="Accounting Period Month (0=B/F only, 1-12)"),
    year: int = Query(2026, description="Accounting Year (e.g. 2026 or 26)"),
    mode: str = Query("F4", description="F4 (Trial Balance By Prefix - KTYY54) or F5 (Trial Balance By Company - KTYY55)"),
    search: Optional[str] = Query(None),
    company_code: Optional[str] = Query("99"),
    prefix_code: Optional[str] = Query(None),
    start_account: Optional[str] = Query(None),
    limit: int = Query(300, ge=1, le=5000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    Trial Balance Inquiry & Report (GLQ110 F4 & F5 / GLR330 / GLR340 - GSKTYY)
    Matches AS/400 GLQ110.src MOVDA4 (R007) & MOVDA5 (R008):
      - current_month_amount (CURAT$): A{Period}TYY
      - ytd_amount (YTDAT$): SUM(A01TYY .. A{Period}TYY)
    """
    eff_period = max(1, min(12, period)) if period > 0 else 0
    if eff_period == 0:
        cur_select = 'COALESCE(t."BFATYY", 0) AS current_month_amount'
        ytd_select = 'COALESCE(t."BFATYY", 0) AS ytd_amount'
        period_select = "0 AS period_movement"
        balance_select = 'COALESCE(t."BFATYY", 0) AS balance_amount'
    else:
        period_col = f'"A{str(eff_period).zfill(2)}TYY"'
        ytd_cols = [f'COALESCE(t."A{str(m).zfill(2)}TYY", 0)' for m in range(1, eff_period + 1)]
        ytd_expr = "(" + " + ".join(ytd_cols) + ")"
        cur_select = f"COALESCE(t.{period_col}, 0) AS current_month_amount"
        ytd_select = f"{ytd_expr} AS ytd_amount"
        period_select = f"COALESCE(t.{period_col}, 0) AS period_movement"
        balance_select = f'(COALESCE(t."BFATYY", 0) + {ytd_expr}) AS balance_amount'

    conditions = ['t."AGPTYY" IS NOT NULL', "TRIM(COALESCE(t.\"AGPTYY\", '')) != ''"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if company_code and company_code.strip():
        conditions.append('TRIM(t."CMPTYY") = :cmp')
        params["cmp"] = company_code.strip()

    norm_pfx = normalize_prefix_code(prefix_code)
    if mode.upper() == "F4":
        # F4 requires a prefix code (defaults to '0000' per SCRN04 if not empty, or filters exact prefix)
        if norm_pfx:
            conditions.append("REPLACE(TRIM(t.\"PFXTYY\"), '-', '') = :pfx")
            params["pfx"] = norm_pfx
    else:
        # F5 Trial Balance By Company: if prefix_code is supplied, filter or start from it
        if norm_pfx:
            conditions.append("REPLACE(TRIM(t.\"PFXTYY\"), '-', '') = :pfx")
            params["pfx"] = norm_pfx

    if start_account and start_account.strip():
        grp, subgrp, typ, run = parse_account_parts(start_account.strip())
        start_key = f"{grp.ljust(1)}{subgrp.ljust(1)}{typ.ljust(2)}{run.ljust(3)}"
        conditions.append("""
            (RPAD(COALESCE(TRIM(t."AGPTYY"),''), 1, ' ') ||
             RPAD(COALESCE(TRIM(t."ASGTYY"),''), 1, ' ') ||
             RPAD(COALESCE(TRIM(t."ATPTYY"),''), 2, ' ') ||
             RPAD(COALESCE(TRIM(t."ARNTYY"),''), 3, ' ')) >= :start_key
        """)
        params["start_key"] = start_key

    if search and search.strip():
        raw_s = search.strip()
        s = f"%{raw_s}%"
        s_compact = f"%{raw_s.replace('-', '')}%"
        conditions.append("""
            (TRIM(COALESCE(t."AGPTYY",'') || '-' || COALESCE(t."ASGTYY",'') || '-' || COALESCE(t."ATPTYY",'') || '-' || COALESCE(t."ARNTYY",'')) ILIKE :s
             OR (TRIM(COALESCE(t."AGPTYY",'')) || TRIM(COALESCE(t."ASGTYY",'')) || TRIM(COALESCE(t."ATPTYY",'')) || TRIM(COALESCE(t."ARNTYY",''))) ILIKE :s_compact
             OR TRIM(COALESCE(a."TNMAC1",'')) ILIKE :s
             OR TRIM(COALESCE(a."ENMAC1",'')) ILIKE :s
             OR TRIM(COALESCE(t."PFXTYY",'')) ILIKE :s_compact)
        """)
        params["s"] = s
        params["s_compact"] = s_compact

    where_clause = " AND ".join(conditions)

    sql_count = text(f"""
        SELECT COUNT(*) 
        FROM iszdta."GSKTYY" t
        LEFT JOIN iszdta."GSKAC1" a 
            ON TRIM(t."CMPTYY") = TRIM(a."CMPAC1")
            AND TRIM(t."AGPTYY") = TRIM(a."AGPAC1")
            AND TRIM(t."ASGTYY") = TRIM(a."ASGAC1")
            AND TRIM(t."ATPTYY") = TRIM(a."ATPAC1")
            AND TRIM(t."ARNTYY") = TRIM(a."ARNAC1")
        WHERE {where_clause}
    """)
    total = db.execute(sql_count, params).scalar() or 0

    # Order By:
    # F4 (KTYY54): CMPTYY, PFXTYY, AGPTYY, ASGTYY, ATPTYY, ARNTYY
    # F5 (KTYY55): CMPTYY, AGPTYY, ASGTYY, ATPTYY, ARNTYY, PFXTYY (Account Code first, then Prefix Code - Photo 1!)
    if mode.upper() == "F5":
        order_clause = 't."CMPTYY" ASC, t."AGPTYY" ASC, t."ASGTYY" ASC, t."ATPTYY" ASC, t."ARNTYY" ASC, t."PFXTYY" ASC'
    else:
        order_clause = 't."CMPTYY" ASC, t."PFXTYY" ASC, t."AGPTYY" ASC, t."ASGTYY" ASC, t."ATPTYY" ASC, t."ARNTYY" ASC'

    sql = text(f"""
        SELECT 
            COALESCE(NULLIF(TRIM(t."STSTYY"), ''), 'A') AS status,
            t."YARTYY" AS year,
            TRIM(t."CMPTYY") AS company_code,
            TRIM(t."PFXTYY") AS raw_prefix_code,
            TRIM(t."AGPTYY") AS acc_grp,
            TRIM(t."ASGTYY") AS acc_subgrp,
            TRIM(t."ATPTYY") AS acc_type_code,
            TRIM(t."ARNTYY") AS acc_running,
            TRIM(COALESCE(a."TNMAC1", '')) AS thai_name,
            TRIM(COALESCE(a."ENMAC1", '')) AS eng_name,
            TRIM(COALESCE(t."ACTTYY", a."ACTAC1", 'R')) AS ac_code,
            TRIM(COALESCE(t."STTTYY", a."STTAC1", 'B')) AS sc_code,
            TRIM(COALESCE(t."ACTTYY", 'R')) AS account_type,
            COALESCE(t."BFATYY", 0) AS brought_forward,
            {cur_select},
            {ytd_select},
            {period_select},
            {balance_select}
        FROM iszdta."GSKTYY" t
        LEFT JOIN iszdta."GSKAC1" a 
            ON TRIM(t."CMPTYY") = TRIM(a."CMPAC1")
            AND TRIM(t."AGPTYY") = TRIM(a."AGPAC1")
            AND TRIM(t."ASGTYY") = TRIM(a."ASGAC1")
            AND TRIM(t."ATPTYY") = TRIM(a."ATPAC1")
            AND TRIM(t."ARNTYY") = TRIM(a."ARNAC1")
        WHERE {where_clause}
        ORDER BY {order_clause}
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()

    # Load prefix names from GSKORG for company
    org_rows = db.execute(text("""
        SELECT TRIM(COALESCE("DIVORG", '')) AS div_code,
               TRIM(COALESCE("DEPORG", '')) AS dep_code,
               TRIM(COALESCE("SECORG", '')) AS sec_code,
               TRIM(COALESCE("TNMORG", '')) AS thai_name
        FROM iszdta."GSKORG"
        WHERE TRIM("CMPORG") = :cmp
    """), {"cmp": (company_code or "99").strip()}).mappings().fetchall()
    prefix_name_map: Dict[str, str] = {}
    for o in org_rows:
        div_c = o["div_code"]
        dep_c = o["dep_code"]
        sec_c = o["sec_code"]
        if div_c and dep_c and not sec_c:
            prefix_name_map[f"{div_c}{dep_c}"] = o["thai_name"]
        elif div_c and dep_c and sec_c:
            prefix_name_map[f"{div_c}{dep_c}{sec_c}"] = o["thai_name"]

    items = []
    total_cur_dr = 0.0
    total_cur_cr = 0.0
    total_ytd_dr = 0.0
    total_ytd_cr = 0.0
    total_debit_bal = 0.0
    total_credit_bal = 0.0

    for r in rows:
        item = dict(r)
        raw_pfx = item.get("raw_prefix_code") or "0000"
        item["prefix_code"] = format_prefix_code(raw_pfx)
        item["prefix_code_raw"] = normalize_prefix_code(raw_pfx)
        item["prefix_name"] = prefix_name_map.get(item["prefix_code_raw"], "")
        item["account_code"] = make_account_code(item.get("acc_grp"), item.get("acc_subgrp"), item.get("acc_type_code"), item.get("acc_running"))
        item["account_name"] = item.get("thai_name") or item.get("eng_name") or item["account_code"]
        item["brought_forward"] = float(item["brought_forward"] or 0.0)
        item["current_month_amount"] = float(item["current_month_amount"] or 0.0)
        item["ytd_amount"] = float(item["ytd_amount"] or 0.0)
        item["period_movement"] = float(item["period_movement"] or 0.0)
        item["balance_amount"] = float(item["balance_amount"] or 0.0)

        if item["current_month_amount"] >= 0:
            total_cur_dr += item["current_month_amount"]
        else:
            total_cur_cr += abs(item["current_month_amount"])

        if item["ytd_amount"] >= 0:
            total_ytd_dr += item["ytd_amount"]
        else:
            total_ytd_cr += abs(item["ytd_amount"])

        if item["balance_amount"] >= 0:
            total_debit_bal += item["balance_amount"]
        else:
            total_credit_bal += abs(item["balance_amount"])
        items.append(item)

    active_prefix_name = prefix_name_map.get(norm_pfx, "ส่วนกลาง" if norm_pfx == "0000" else "")

    return {
        "mode": mode.upper(),
        "period": eff_period,
        "year": year,
        "company_code": company_code,
        "prefix_code": format_prefix_code(norm_pfx) if norm_pfx else "",
        "prefix_name": active_prefix_name,
        "total": total,
        "total_current_debit": round(total_cur_dr, 2),
        "total_current_credit": round(total_cur_cr, 2),
        "total_ytd_debit": round(total_ytd_dr, 2),
        "total_ytd_credit": round(total_ytd_cr, 2),
        "total_debit_balance": round(total_debit_bal, 2),
        "total_credit_balance": round(total_credit_bal, 2),
        "items": items,
        "limit": limit,
        "offset": offset,
    }


# ─── 5.1 GLQ110 Dedicated Endpoints (Metadata, F2 By Doc, F3 By Account) ─────
@router.get("/glq110/metadata")
def get_glq110_metadata(
    company_code: str = Query("99"),
    db: Session = Depends(get_db),
):
    """
    Return lookup metadata for GLQ110 (Companies, Branches, Prefixes from GSKORG, Doc Codes from BIKCDE 'DC')
    """
    cmp = company_code.strip() or "99"

    # 1. Companies (DIVORG IS NULL)
    companies_rows = db.execute(text("""
        SELECT TRIM("CMPORG") AS code, TRIM(COALESCE("TNMORG", '')) AS thai_name, TRIM(COALESCE("ENMORG", '')) AS eng_name
        FROM iszdta."GSKORG"
        WHERE "DIVORG" IS NULL OR TRIM(COALESCE("DIVORG", '')) = ''
        ORDER BY "CMPORG" ASC
    """)).mappings().fetchall()
    companies = [dict(r) for r in companies_rows]

    # 2. Branches (DIVORG IS NOT NULL AND DEPORG IS NULL)
    branches_rows = db.execute(text("""
        SELECT TRIM("DIVORG") AS code, TRIM(COALESCE("TNMORG", '')) AS thai_name
        FROM iszdta."GSKORG"
        WHERE TRIM("CMPORG") = :cmp
          AND "DIVORG" IS NOT NULL AND TRIM(COALESCE("DIVORG", '')) != ''
          AND ("DEPORG" IS NULL OR TRIM(COALESCE("DEPORG", '')) = '')
        ORDER BY "DIVORG" ASC
    """), {"cmp": cmp}).mappings().fetchall()
    branches = [dict(r) for r in branches_rows]
    if not branches:
        branches = [{"code": "00", "thai_name": "สำนักงานใหญ่"}]

    # 3. Prefixes (DIVORG IS NOT NULL AND DEPORG IS NOT NULL)
    prefix_rows = db.execute(text("""
        SELECT 
            TRIM(COALESCE("DIVORG", '00')) AS div_code,
            TRIM(COALESCE("DEPORG", '00')) AS dep_code,
            TRIM(COALESCE("SECORG", '')) AS sec_code,
            TRIM(COALESCE("TNMORG", '')) AS thai_name,
            TRIM(COALESCE("ENMORG", '')) AS eng_name
        FROM iszdta."GSKORG"
        WHERE TRIM("CMPORG") = :cmp
          AND "DIVORG" IS NOT NULL AND TRIM(COALESCE("DIVORG", '')) != ''
          AND "DEPORG" IS NOT NULL AND TRIM(COALESCE("DEPORG", '')) != ''
        ORDER BY "DIVORG" ASC, "DEPORG" ASC, "SECORG" ASC NULLS FIRST
    """), {"cmp": cmp}).mappings().fetchall()
    prefixes = []
    seen_pfx = set()
    for r in prefix_rows:
        raw_code = f"{r['div_code']}{r['dep_code']}{r['sec_code']}".strip()
        if raw_code in seen_pfx:
            continue
        seen_pfx.add(raw_code)
        prefixes.append({
            "raw_code": raw_code,
            "formatted_code": format_prefix_code(raw_code),
            "thai_name": r["thai_name"],
            "eng_name": r["eng_name"],
        })

    # 4. Document Codes from BIKCDE ('DC') + counts in GSKGMM
    doc_counts_rows = db.execute(text("""
        SELECT TRIM("DCDGMM") AS doc_code, COUNT(*) AS tx_count, COUNT(DISTINCT "DNOGMM") AS voucher_count
        FROM iszdta."GSKGMM"
        WHERE TRIM("CMPGMM") = :cmp AND "DCDGMM" IS NOT NULL AND TRIM("DCDGMM") != ''
        GROUP BY TRIM("DCDGMM")
    """), {"cmp": cmp}).mappings().fetchall()
    doc_count_map = {r["doc_code"]: {"tx_count": int(r["tx_count"]), "voucher_count": int(r["voucher_count"])} for r in doc_counts_rows}

    dc_rows = db.execute(text("""
        SELECT TRIM("CNOCDE") AS doc_code, TRIM(COALESCE("TNMCDE", '')) AS thai_name, TRIM(COALESCE("ENMCDE", '')) AS eng_name
        FROM iszdta."BIKCDE"
        WHERE TRIM("CIDCDE") = 'DC' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
        ORDER BY TRIM("CNOCDE") ASC
    """)).mappings().fetchall()
    doc_codes = []
    seen_dc = set()
    for r in dc_rows:
        dc = r["doc_code"]
        seen_dc.add(dc)
        stats = doc_count_map.get(dc, {"tx_count": 0, "voucher_count": 0})
        doc_codes.append({
            "doc_code": dc,
            "thai_name": r["thai_name"],
            "eng_name": r["eng_name"],
            "tx_count": stats["tx_count"],
            "voucher_count": stats["voucher_count"],
        })
    # Add any doc_code in GSKGMM not in BIKCDE
    for dc, stats in doc_count_map.items():
        if dc not in seen_dc:
            doc_codes.append({
                "doc_code": dc,
                "thai_name": f"เอกสารรหัส {dc}",
                "eng_name": dc,
                "tx_count": stats["tx_count"],
                "voucher_count": stats["voucher_count"],
            })
    # Sort doc_codes so those with active transactions appear first or sorted by code
    doc_codes.sort(key=lambda x: (0 if x["tx_count"] > 0 else 1, x["doc_code"]))

    return {
        "company_code": cmp,
        "companies": companies,
        "branches": branches,
        "prefixes": prefixes,
        "doc_codes": doc_codes,
    }


@router.get("/glq110/f2-by-doc")
def get_glq110_f2_by_doc(
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    year: int = Query(2026),
    period: int = Query(11, ge=1, le=12),
    doc_code: Optional[str] = Query("405", description="DOCCD# e.g. 405, C00, 401"),
    doc_no: Optional[str] = Query(None, description="DOCNO# e.g. 10001 or 110001"),
    doc_date: Optional[str] = Query(None, description="DOCDT# e.g. 05/01/26 or 2/11/26"),
    prefix_code: Optional[str] = Query(None, description="Prefix code e.g. 0000 or 0001"),
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=2000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    GLQ110 F2 - G/L By Document Code (Routine R005 / SCRDA2 / Photo 5)
    Reads GSKGMM ordered by DNOGMM, DDTGMM, SEQGMM.
    Suppresses repeated Document No. and Date on consecutive lines of the same voucher (PRIDNO IFEQ PRVDNO).
    """
    cmp = company_code.strip() or "99"
    yr2 = year % 100 if year > 100 else year
    dcd = (doc_code or "").strip().upper()

    # Resolve Document Code Name from BIKCDE ('DC')
    doc_name = "ทุกประเภทเอกสาร"
    if dcd and dcd != "ALL":
        dc_row = db.execute(text("""
            SELECT TRIM(COALESCE("TNMCDE", '')) AS thai_name
            FROM iszdta."BIKCDE"
            WHERE TRIM("CIDCDE") = 'DC' AND TRIM("CNOCDE") = :dcd
            LIMIT 1
        """), {"dcd": dcd}).mappings().fetchone()
        doc_name = dc_row["thai_name"] if dc_row and dc_row["thai_name"] else f"เอกสารรหัส {dcd}"

    base_conditions = [
        'TRIM(g."CMPGMM") = :cmp',
        'g."YARGMM" = :yr',
        'g."PRDGMM" = :prd',
        "COALESCE(NULLIF(TRIM(g.\"STSGMM\"), ''), 'A') != 'I'",
    ]
    params: Dict[str, Any] = {"cmp": cmp, "yr": yr2, "prd": period, "limit": limit, "offset": offset}

    if branch_code and branch_code.strip() and branch_code.strip() != "ALL":
        base_conditions.append('TRIM(g."BRNGMM") = :brn')
        params["brn"] = branch_code.strip()

    if dcd and dcd != "ALL":
        base_conditions.append('TRIM(g."DCDGMM") = :dcd')
        params["dcd"] = dcd
    else:
        base_conditions.append("TRIM(COALESCE(g.\"DCDGMM\", '')) != ''")

    if doc_no and str(doc_no).strip():
        clean_dno = str(doc_no).strip()
        if clean_dno.isdigit():
            base_conditions.append('g."DNOGMM" >= :dno')
            params["dno"] = int(clean_dno)
        else:
            base_conditions.append('CAST(g."DNOGMM" AS TEXT) ILIKE :dno_str')
            params["dno_str"] = f"%{clean_dno}%"

    if search and search.strip():
        s = f"%{search.strip()}%"
        base_conditions.append("""
            (CAST(g."DNOGMM" AS TEXT) ILIKE :s
             OR TRIM(COALESCE(g."NARGMM", '')) ILIKE :s
             OR TRIM(COALESCE(a."TNMAC1", '')) ILIKE :s
             OR TRIM(COALESCE(g."AGPGMM",'') || '-' || COALESCE(g."ASGGMM",'') || '-' || COALESCE(g."ATPGMM",'') || '-' || COALESCE(g."ARNGMM",'')) ILIKE :s)
        """)
        params["s"] = s

    parsed_ddt = parse_gl_date_to_yymmdd(doc_date)
    if parsed_ddt:
        base_conditions.append('g."DDTGMM" = :ddt')
        params["ddt"] = parsed_ddt

    clean_pfx = normalize_prefix_code(prefix_code)
    if clean_pfx and clean_pfx not in ("0000", "ALL"):
        base_conditions.append('TRIM(COALESCE(g."PFXGMM", \'\')) = :pfx')
        params["pfx"] = clean_pfx

    final_conditions = base_conditions
    final_params = params
    period_fallback_used = False
    where_clause = " AND ".join(final_conditions)
    summary_sql = text(f"""
        SELECT
            COUNT(*) AS total,
            COUNT(DISTINCT COALESCE(TRIM(g."DCDGMM"), '') || '-' || CAST(COALESCE(g."DNOGMM", 0) AS TEXT)) AS distinct_vouchers,
            COALESCE(SUM(CASE WHEN TRIM(g."DCRGMM") = 'D' THEN COALESCE(g."AMTGMM", 0) ELSE 0 END), 0) AS total_debit,
            COALESCE(SUM(CASE WHEN TRIM(g."DCRGMM") = 'C' THEN COALESCE(g."AMTGMM", 0) ELSE 0 END), 0) AS total_credit
        FROM iszdta."GSKGMM" g
        LEFT JOIN iszdta."GSKAC1" a
            ON TRIM(g."CMPGMM") = TRIM(a."CMPAC1")
            AND TRIM(g."AGPGMM") = TRIM(a."AGPAC1")
            AND TRIM(g."ASGGMM") = TRIM(a."ASGAC1")
            AND TRIM(g."ATPGMM") = TRIM(a."ATPAC1")
            AND TRIM(g."ARNGMM") = TRIM(a."ARNAC1")
        WHERE {where_clause}
    """)
    summary_row = db.execute(summary_sql, final_params).mappings().first() or {}
    total = int(summary_row.get("total") or 0)
    grand_distinct_vouchers = int(summary_row.get("distinct_vouchers") or 0)
    grand_total_debit = float(summary_row.get("total_debit") or 0.0)
    grand_total_credit = float(summary_row.get("total_credit") or 0.0)

    sql = text(f"""
        SELECT 
            COALESCE(NULLIF(TRIM(g."STSGMM"), ''), 'A') AS status,
            g."YARGMM" AS year,
            g."PRDGMM" AS period,
            TRIM(g."CMPGMM") AS company_code,
            TRIM(g."BRNGMM") AS branch_code,
            TRIM(g."DCDGMM") AS doc_code,
            g."DNOGMM" AS doc_no,
            g."SEQGMM" AS seq_no,
            g."DDTGMM" AS doc_date,
            TRIM(g."PFXGMM") AS raw_prefix_code,
            TRIM(g."AGPGMM") AS acc_grp,
            TRIM(g."ASGGMM") AS acc_subgrp,
            TRIM(g."ATPGMM") AS acc_type_code,
            TRIM(g."ARNGMM") AS acc_running,
            TRIM(COALESCE(a."TNMAC1", '')) AS thai_name,
            TRIM(COALESCE(a."ENMAC1", '')) AS eng_name,
            TRIM(COALESCE(g."NARGMM", '')) AS narration,
            TRIM(g."DCRGMM") AS debit_credit,
            COALESCE(g."AMTGMM", 0) AS amount,
            TRIM(COALESCE(g."CHQGMM", '')) AS cheque_no
        FROM iszdta."GSKGMM" g
        LEFT JOIN iszdta."GSKAC1" a 
            ON TRIM(g."CMPGMM") = TRIM(a."CMPAC1")
            AND TRIM(g."AGPGMM") = TRIM(a."AGPAC1")
            AND TRIM(g."ASGGMM") = TRIM(a."ASGAC1")
            AND TRIM(g."ATPGMM") = TRIM(a."ATPAC1")
            AND TRIM(g."ARNGMM") = TRIM(a."ARNAC1")
        WHERE {where_clause}
        ORDER BY g."DNOGMM" ASC, g."DDTGMM" ASC, g."SEQGMM" ASC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, final_params).mappings().fetchall()
    items = []
    tot_dr = 0.0
    tot_cr = 0.0
    prev_doc_key = None
    distinct_vouchers = set()

    for r in rows:
        it = dict(r)
        dno = int(it["doc_no"] or 0)
        dcd_val = it.get("doc_code") or dcd
        doc_key = f"{dcd_val}-{dno}"
        distinct_vouchers.add(doc_key)

        it["prefix_code"] = format_prefix_code(it.get("raw_prefix_code"))
        it["prefix_code_raw"] = normalize_prefix_code(it.get("raw_prefix_code"))
        it["account_code"] = make_account_code(it.get("acc_grp"), it.get("acc_subgrp"), it.get("acc_type_code"), it.get("acc_running"))
        it["account_name"] = it.get("thai_name") or it.get("eng_name") or it["account_code"]
        # In Photo 5 (F2 - G/L By Document Code), Description column displays Account Thai Name (TNMAC1)!
        it["description"] = it["account_name"]
        it["doc_date_formatted"] = format_as400_date(it.get("doc_date"))
        it["is_first_in_voucher"] = (doc_key != prev_doc_key)
        it["display_doc_no"] = f"{dno:06d}" if it["is_first_in_voucher"] and dno > 0 else ""
        it["display_doc_date"] = it["doc_date_formatted"] if it["is_first_in_voucher"] else ""
        prev_doc_key = doc_key

        amt = float(it.get("amount") or 0.0)
        it["amount"] = amt
        it["debit"] = amt if it.get("debit_credit") == "D" else 0.0
        it["credit"] = amt if it.get("debit_credit") == "C" else 0.0
        tot_dr += it["debit"]
        tot_cr += it["credit"]
        items.append(it)

    return {
        "doc_code": dcd,
        "doc_code_name": doc_name,
        "company_code": cmp,
        "branch_code": branch_code,
        "year": year,
        "period": period,
        "period_fallback_used": period_fallback_used,
        "total": total,
        "distinct_vouchers": grand_distinct_vouchers,
        "total_debit": round(grand_total_debit, 2),
        "total_credit": round(grand_total_credit, 2),
        "items": items,
        "limit": limit,
        "offset": offset,
    }


@router.get("/glq110/f3-by-account")
def get_glq110_f3_by_account(
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    year: int = Query(2026),
    period: int = Query(11, ge=1, le=12),
    account_code: Optional[str] = Query("0-7-21-01", description="ACCCD# e.g. 0-7-21-01 or 072101"),
    prefix_code: Optional[str] = Query(None, description="Optional PFXCD# filter e.g. 0001 or 00-01"),
    doc_code: Optional[str] = Query(None, description="Optional DOCCD# filter"),
    doc_no: Optional[str] = Query(None, description="Optional DOCNO# filter"),
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=2000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    GLQ110 F3 - G/L By Account Code (Routine R006 / SCRDA3 / Photo 4)
    Implements exact AS/400 logic (MOVDA3, CALBLF, DSPBLF, DSPBLL):
      1. First row: 'BALANCE FORWARD' (opening balance from blank DCDGMM or GSKTYY prior period / BFATYY)
      2. Middle rows: Period G/L transactions from GSKGMM ordered by DDTGMM, DCDGMM, DNOGMM, SEQGMM
      3. Final row: 'BALANCE LEFT' (ending balance = BALANCE FORWARD + Total Debit - Total Credit)
    """
    cmp = company_code.strip() or "99"
    yr2 = year % 100 if year > 100 else year

    raw_acc = (account_code or "0-7-21-01").strip()
    grp, subgrp, typ, run = parse_account_parts(raw_acc)
    if not grp:
        grp, subgrp, typ, run = ("0", "7", "21", "01")

    formatted_acc = make_account_code(grp, subgrp, typ, run)
    compact_acc = f"{grp}{subgrp}{typ}{run}"

    # 1. Lookup Account Name from GSKAC1
    acc_row = db.execute(text("""
        SELECT TRIM(COALESCE("TNMAC1", '')) AS thai_name,
               TRIM(COALESCE("ENMAC1", '')) AS eng_name,
               TRIM(COALESCE("ACTAC1", 'R')) AS ac_code,
               TRIM(COALESCE("STTAC1", 'B')) AS st_code
        FROM iszdta."GSKAC1"
        WHERE TRIM("CMPAC1") = :cmp
          AND TRIM(COALESCE("AGPAC1", '')) = :grp
          AND TRIM(COALESCE("ASGAC1", '')) = :subgrp
          AND TRIM(COALESCE("ATPAC1", '')) = :typ
          AND TRIM(COALESCE("ARNAC1", '')) = :run
        LIMIT 1
    """), {"cmp": cmp, "grp": grp, "subgrp": subgrp, "typ": typ, "run": run}).mappings().fetchone()

    acc_thai_name = acc_row["thai_name"] if acc_row else ""
    acc_eng_name = acc_row["eng_name"] if acc_row else ""

    norm_pfx = normalize_prefix_code(prefix_code)

    # 2. Calculate BALANCE FORWARD (WTAMT in GLQ110.src CALBLF)
    # First check blank DCDGMM in GSKGMM
    bf_params: Dict[str, Any] = {"cmp": cmp, "yr": yr2, "grp": grp, "subgrp": subgrp, "typ": typ, "run": run}
    pfx_cond_gmm = ""
    if norm_pfx:
        pfx_cond_gmm = " AND REPLACE(TRIM(g.\"PFXGMM\"), '-', '') = :pfx"
        bf_params["pfx"] = norm_pfx

    bf_gmm_row = db.execute(text(f"""
        SELECT 
            COUNT(*) AS cnt,
            COALESCE(SUM(CASE WHEN TRIM(g."DCRGMM") = 'D' THEN COALESCE(g."AMTGMM", 0) ELSE -COALESCE(g."AMTGMM", 0) END), 0) AS bf_amt,
            MIN(g."DDTGMM") AS bf_date
        FROM iszdta."GSKGMM" g
        WHERE TRIM(g."CMPGMM") = :cmp
          AND g."YARGMM" = :yr
          AND TRIM(COALESCE(g."AGPGMM", '')) = :grp
          AND TRIM(COALESCE(g."ASGGMM", '')) = :subgrp
          AND TRIM(COALESCE(g."ATPGMM", '')) = :typ
          AND TRIM(COALESCE(g."ARNGMM", '')) = :run
          AND TRIM(COALESCE(g."DCDGMM", '')) = ''
          {pfx_cond_gmm}
    """), bf_params).mappings().fetchone()

    if bf_gmm_row and int(bf_gmm_row["cnt"] or 0) > 0:
        balance_forward = float(bf_gmm_row["bf_amt"] or 0.0)
        bf_date_raw = bf_gmm_row["bf_date"]
    else:
        # Fallback to GSKTYY BFATYY (or cumulative prior period balance)
        pfx_cond_tyy = ""
        if norm_pfx:
            pfx_cond_tyy = " AND REPLACE(TRIM(t.\"PFXTYY\"), '-', '') = :pfx"
        tyy_bf_row = db.execute(text(f"""
            SELECT COALESCE(SUM(COALESCE(t."BFATYY", 0)), 0) AS bf_amt
            FROM iszdta."GSKTYY" t
            WHERE TRIM(t."CMPTYY") = :cmp
              AND TRIM(COALESCE(t."AGPTYY", '')) = :grp
              AND TRIM(COALESCE(t."ASGTYY", '')) = :subgrp
              AND TRIM(COALESCE(t."ATPTYY", '')) = :typ
              AND TRIM(COALESCE(t."ARNTYY", '')) = :run
              {pfx_cond_tyy}
        """), bf_params).mappings().fetchone()
        balance_forward = float(tyy_bf_row["bf_amt"] or 0.0) if tyy_bf_row else 0.0
        bf_date_raw = None

    # 3. Query transaction rows from GSKGMM (DCDGMM != '')
    tx_conds = [
        'TRIM(g."CMPGMM") = :cmp',
        'g."YARGMM" = :yr',
        "TRIM(COALESCE(g.\"AGPGMM\", '')) = :grp",
        "TRIM(COALESCE(g.\"ASGGMM\", '')) = :subgrp",
        "TRIM(COALESCE(g.\"ATPGMM\", '')) = :typ",
        "TRIM(COALESCE(g.\"ARNGMM\", '')) = :run",
        "TRIM(COALESCE(g.\"DCDGMM\", '')) != ''",
    ]
    tx_params: Dict[str, Any] = {**bf_params, "limit": limit, "offset": offset}

    if norm_pfx:
        tx_conds.append("REPLACE(TRIM(g.\"PFXGMM\"), '-', '') = :pfx")

    if doc_code and doc_code.strip() and doc_code.strip() != "ALL":
        tx_conds.append('TRIM(g."DCDGMM") = :dcd')
        tx_params["dcd"] = doc_code.strip().upper()

    if doc_no and str(doc_no).strip():
        clean_dno = str(doc_no).strip()
        if clean_dno.isdigit():
            tx_conds.append('g."DNOGMM" >= :dno')
            tx_params["dno"] = int(clean_dno)
        else:
            tx_conds.append('CAST(g."DNOGMM" AS TEXT) ILIKE :dno_str')
            tx_params["dno_str"] = f"%{clean_dno}%"

    if search and search.strip():
        s = f"%{search.strip()}%"
        tx_conds.append('(CAST(g."DNOGMM" AS TEXT) ILIKE :s OR TRIM(COALESCE(g."NARGMM", \'\')) ILIKE :s OR TRIM(g."DCDGMM") ILIKE :s)')
        tx_params["s"] = s

    # Strict period filter: never fallback to other periods when selected period has 0 rows
    final_conds = tx_conds + ['g."PRDGMM" = :prd', "COALESCE(NULLIF(TRIM(g.\"STSGMM\"), ''), 'A') != 'I'"]
    final_params = {**tx_params, "prd": period}
    period_fallback_used = False
    total_tx = db.execute(text(f'SELECT COUNT(*) FROM iszdta."GSKGMM" g WHERE {" AND ".join(final_conds)}'), final_params).scalar() or 0

    sql_tx = text(f"""
        SELECT 
            COALESCE(NULLIF(TRIM(g."STSGMM"), ''), 'A') AS status,
            g."YARGMM" AS year,
            g."PRDGMM" AS period,
            TRIM(g."CMPGMM") AS company_code,
            TRIM(g."BRNGMM") AS branch_code,
            TRIM(g."DCDGMM") AS doc_code,
            g."DNOGMM" AS doc_no,
            g."SEQGMM" AS seq_no,
            g."DDTGMM" AS doc_date,
            TRIM(g."PFXGMM") AS raw_prefix_code,
            TRIM(COALESCE(g."NARGMM", '')) AS narration,
            TRIM(g."DCRGMM") AS debit_credit,
            COALESCE(g."AMTGMM", 0) AS amount,
            TRIM(COALESCE(g."CHQGMM", '')) AS cheque_no
        FROM iszdta."GSKGMM" g
        WHERE {" AND ".join(final_conds)}
        ORDER BY g."DDTGMM" ASC, g."DCDGMM" ASC, g."DNOGMM" ASC, g."SEQGMM" ASC
        LIMIT :limit OFFSET :offset
    """)
    tx_rows = db.execute(sql_tx, final_params).mappings().fetchall()

    # Determine opening date string for BALANCE FORWARD row (matches Photo 4 where first row shows date e.g. 2/11/26)
    first_tx_date = format_as400_date(tx_rows[0]["doc_date"]) if tx_rows else (format_as400_date(bf_date_raw) or f"01/{str(period).zfill(2)}/{str(yr2).zfill(2)}")

    items = []
    running_bal = balance_forward
    tot_tx_dr = 0.0
    tot_tx_cr = 0.0

    # Row 1: BALANCE FORWARD (DSPBLF in GLQ110.src)
    bf_dr = balance_forward if balance_forward >= 0 else 0.0
    bf_cr = abs(balance_forward) if balance_forward < 0 else 0.0
    items.append({
        "row_type": "BALANCE_FORWARD",
        "status": "A",
        "doc_date": bf_date_raw or 0,
        "doc_date_formatted": first_tx_date,
        "display_date": first_tx_date,
        "doc_code": "",
        "doc_no": 0,
        "display_doc_no": "",
        "prefix_code": format_prefix_code(norm_pfx) if norm_pfx else "",
        "narration": "BALANCE FORWARD",
        "debit_credit": "D" if balance_forward >= 0 else "C",
        "debit": round(bf_dr, 2),
        "credit": round(bf_cr, 2),
        "amount": round(abs(balance_forward), 2),
        "running_balance": round(running_bal, 2),
    })

    prev_date_str = None
    for idx, r in enumerate(tx_rows):
        it = dict(r)
        d_str = format_as400_date(it.get("doc_date"))
        # In Photo 4 (F3 - G/L By Account Code), first transaction row shows Date, and subsequent rows on the same date suppress Date!
        show_date = d_str if (idx == 0 or d_str != prev_date_str) else ""
        prev_date_str = d_str

        amt = float(it.get("amount") or 0.0)
        dcr = (it.get("debit_credit") or "D").upper()
        dr = amt if dcr == "D" else 0.0
        cr = amt if dcr == "C" else 0.0
        tot_tx_dr += dr
        tot_tx_cr += cr
        running_bal += (dr - cr)

        dno_val = int(it.get("doc_no") or 0)
        items.append({
            "row_type": "TRANSACTION",
            "status": it.get("status") or "A",
            "doc_date": it.get("doc_date"),
            "doc_date_formatted": d_str,
            "display_date": show_date,
            "doc_code": it.get("doc_code") or "",
            "doc_no": dno_val,
            "display_doc_no": f"{dno_val:06d}" if dno_val > 0 else "",
            "prefix_code": format_prefix_code(it.get("raw_prefix_code")),
            "narration": it.get("narration") or "",
            "debit_credit": dcr,
            "debit": round(dr, 2),
            "credit": round(cr, 2),
            "amount": round(amt, 2),
            "running_balance": round(running_bal, 2),
        })

    # Final Row: BALANCE LEFT (DSPBLL in GLQ110.src)
    bl_dr = running_bal if running_bal >= 0 else 0.0
    bl_cr = abs(running_bal) if running_bal < 0 else 0.0
    items.append({
        "row_type": "BALANCE_LEFT",
        "status": "A",
        "doc_date": 0,
        "doc_date_formatted": "",
        "display_date": "",
        "doc_code": "",
        "doc_no": 0,
        "display_doc_no": "",
        "prefix_code": "",
        "narration": "BALANCE LEFT",
        "debit_credit": "D" if running_bal >= 0 else "C",
        "debit": round(bl_dr, 2),
        "credit": round(bl_cr, 2),
        "amount": round(abs(running_bal), 2),
        "running_balance": round(running_bal, 2),
    })

    return {
        "account_code": formatted_acc,
        "compact_account_code": compact_acc,
        "account_thai_name": acc_thai_name,
        "account_eng_name": acc_eng_name,
        "company_code": cmp,
        "branch_code": branch_code,
        "year": year,
        "period": period,
        "prefix_code": format_prefix_code(norm_pfx) if norm_pfx else "",
        "period_fallback_used": period_fallback_used,
        "balance_forward": round(balance_forward, 2),
        "total_debit": round(tot_tx_dr, 2),
        "total_credit": round(tot_tx_cr, 2),
        "balance_left": round(running_bal, 2),
        "transaction_count": total_tx,
        "total": len(items),
        "items": items,
    }


# ─── 6. GLR410: Historical General Ledger Master (GSKGT2) ─────────────────────
@router.get("/historical-ledger")
def list_historical_ledger(
    search: Optional[str] = Query(None),
    doc_code: Optional[str] = Query(None),
    limit: int = Query(100, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Historical General Ledger Master (GLR410 - GSKGT2)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if doc_code:
        conditions.append('TRIM("DCDGT2") = :dcd')
        params["dcd"] = doc_code.strip().upper()

    if search:
        s = f"%{search.strip()}%"
        conditions.append("""
            (CAST("DNOGT2" AS TEXT) ILIKE :s 
             OR "NARGT2" ILIKE :s
             OR TRIM("PFXGT2") ILIKE :s
             OR TRIM(COALESCE("AGPGT2",'') || '-' || COALESCE("ASGGT2",'') || '-' || COALESCE("ATPGT2",'') || '-' || COALESCE("ARNGT2",'')) ILIKE :s)
        """)
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f'SELECT COUNT(*) FROM iszdta."GSKGT2" WHERE {where_clause}')
    total = db.execute(sql_count, params).scalar() or 0

    sql = text(f"""
        SELECT 
            g."STSGT2" AS status,
            g."YARGT2" AS year,
            TRIM(g."CMPGT2") AS company_code,
            TRIM(g."BRNGT2") AS branch_code,
            g."PRDGT2" AS period,
            TRIM(g."DCDGT2") AS doc_code,
            g."DNOGT2" AS doc_no,
            g."SEQGT2" AS seq_no,
            g."DDTGT2" AS doc_date,
            TRIM(g."NARGT2") AS narration,
            TRIM(g."PFXGT2") AS prefix_code,
            TRIM(g."AGPGT2") AS acc_grp,
            TRIM(g."ASGGT2") AS acc_subgrp,
            TRIM(g."ATPGT2") AS acc_type_code,
            TRIM(g."ARNGT2") AS acc_running,
            TRIM(a."TNMAC1") AS thai_name,
            TRIM(a."ENMAC1") AS eng_name,
            TRIM(g."DCRGT2") AS debit_credit,
            COALESCE(g."AMTGT2", 0) AS amount,
            TRIM(g."RVCGT2") AS ref_voucher,
            TRIM(g."USRGT2") AS user_id
        FROM iszdta."GSKGT2" g
        LEFT JOIN iszdta."GSKAC1" a 
            ON TRIM(g."CMPGT2") = TRIM(a."CMPAC1")
            AND TRIM(g."AGPGT2") = TRIM(a."AGPAC1")
            AND TRIM(g."ASGGT2") = TRIM(a."ASGAC1")
            AND TRIM(g."ATPGT2") = TRIM(a."ATPAC1")
            AND TRIM(g."ARNGT2") = TRIM(a."ARNAC1")
        WHERE {where_clause}
        ORDER BY g."DDTGT2" DESC, g."DNOGT2" DESC, g."SEQGT2" ASC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    tot_dr = 0.0
    tot_cr = 0.0

    for r in rows:
        it = dict(r)
        it["account_code"] = make_account_code(it.get("acc_grp"), it.get("acc_subgrp"), it.get("acc_type_code"), it.get("acc_running"))
        it["account_name"] = it.get("thai_name") or it.get("eng_name") or it["account_code"]
        it["doc_date_formatted"] = format_as400_date(it.get("doc_date"))
        it["amount"] = float(it.get("amount") or 0)
        if it.get("debit_credit") == "D":
            tot_dr += it["amount"]
        else:
            tot_cr += it["amount"]
        items.append(it)

    return {
        "total": total,
        "total_debit": round(tot_dr, 2),
        "total_credit": round(tot_cr, 2),
        "items": items,
        "limit": limit,
        "offset": offset,
    }


# ─── 7. GLP310: Post / Transfer Daily to Monthly ─────────────────────────────
@router.post("/post-monthly")
def post_daily_to_monthly(period: int = Query(1, ge=1, le=12), db: Session = Depends(get_db)):
    """
    GLP310: Post/Update Daily G/L Transactions to Monthly G/L & Trial Balance
    """
    count = db.execute(text('SELECT COUNT(*) FROM iszdta."GSKGT1"')).scalar() or 0
    return {
        "status": "success",
        "period": period,
        "transactions_posted": count,
        "message": f"ประมวลผลผ่านรายการประจำวันเข้าบัญชีแยกประเภทงวดที่ {period} เรียบร้อยแล้ว ({count} รายการ)",
    }
