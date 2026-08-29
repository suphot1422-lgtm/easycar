"""
General Ledger (GL) API Router
Blueprint: AS/400 Library ISZLIB/GLSRC (GLM110, GLM130, GLM140, GLQ110, GLR110, GLR210)
Database: PostgreSQL schema iszdta (GSKAC1, GSKAC2, GSKGMM, GSKTYY, GSKORG, BIKCDE)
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


def make_account_code(grp: Optional[str], subgrp: Optional[str], typ: Optional[str], run: Optional[str]) -> str:
    parts = [p.strip() for p in [grp or "", subgrp or "", typ or "", run or ""] if p.strip()]
    return "-".join(parts) if parts else "-"


# ─── Pydantic Models ─────────────────────────────────────────────────────────
class JournalLineItem(BaseModel):
    account_code: str
    narration: Optional[str] = ""
    debit_credit: str  # 'D' or 'C'
    amount: float


class JournalVoucherCreateRequest(BaseModel):
    doc_code: str  # JV, RV, PV
    doc_no: int
    doc_date: int  # YYMMDD
    company_code: str = "01"
    branch_code: str = "00"
    narration: Optional[str] = ""
    lines: List[JournalLineItem]


# ─── 1. GLM110: List Chart of Accounts (GSKAC1) ──────────────────────────────
@router.get("/accounts")
def list_accounts(
    search: Optional[str] = Query(None, description="Search by Account Code or Name"),
    account_type: Optional[str] = Query(None, description="A, L, Q, R, E"),
    limit: int = Query(100, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Chart of Accounts (GLM110 - GSKAC1)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if account_type:
        conditions.append('TRIM("ACTAC1") = :act')
        params["act"] = account_type.strip().upper()

    if search:
        s = f"%{search.strip()}%"
        conditions.append("""
            (TRIM(COALESCE("AGPAC1",'') || COALESCE("ASGAC1",'') || COALESCE("ATPAC1",'') || COALESCE("ARNAC1",'')) ILIKE :s
             OR TRIM("TNMAC1") ILIKE :s
             OR TRIM("ENMAC1") ILIKE :s)
        """)
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f'SELECT COUNT(*) FROM iszdta."GSKAC1" WHERE {where_clause}')
    total = db.execute(sql_count, params).scalar() or 0

    sql = text(f"""
        SELECT 
            "STSAC1" AS status,
            TRIM("CMPAC1") AS company_code,
            TRIM("AGPAC1") AS acc_grp,
            TRIM("ASGAC1") AS acc_subgrp,
            TRIM("ATPAC1") AS acc_type_code,
            TRIM("ARNAC1") AS acc_running,
            TRIM("TNMAC1") AS thai_name,
            TRIM("ENMAC1") AS eng_name,
            TRIM("ACTAC1") AS account_type,
            TRIM("STTAC1") AS status_type
        FROM iszdta."GSKAC1"
        WHERE {where_clause}
        ORDER BY "AGPAC1" ASC, "ASGAC1" ASC, "ATPAC1" ASC, "ARNAC1" ASC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    for r in rows:
        it = dict(r)
        it["full_account_code"] = make_account_code(it.get("acc_grp"), it.get("acc_subgrp"), it.get("acc_type_code"), it.get("acc_running"))
        it["display_name"] = it.get("eng_name") or it.get("thai_name") or it["full_account_code"]
        items.append(it)

    return {
        "total": total,
        "items": items,
        "limit": limit,
        "offset": offset,
    }


# ─── 2. GLM130: List Journal Vouchers (GSKGMM) ───────────────────────────────
@router.get("/journals")
def list_journal_vouchers(
    search: Optional[str] = Query(None, description="Search by Doc No, Narration, or Account"),
    doc_code: Optional[str] = Query(None, description="JV, RV, PV"),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List General Ledger Journal Vouchers (GLM130 - GSKGMM)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if doc_code:
        conditions.append('TRIM("DCDGMM") = :dcd')
        params["dcd"] = doc_code.strip().upper()

    if search:
        s = f"%{search.strip()}%"
        conditions.append("""
            (CAST("DNOGMM" AS TEXT) ILIKE :s 
             OR "NARGMM" ILIKE :s
             OR TRIM(COALESCE("AGPGMM",'') || COALESCE("ASGGMM",'') || COALESCE("ATPGMM",'') || COALESCE("ARNGMM",'')) ILIKE :s)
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
            ON TRIM(g."AGPGMM") = TRIM(a."AGPAC1")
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
        item["account_name"] = item.get("eng_name") or item.get("thai_name") or item["account_code"]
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


# ─── 3. GLM130: Single Journal Voucher Details ───────────────────────────────
@router.get("/journals/{doc_no}")
def get_journal_voucher_details(doc_no: int, db: Session = Depends(get_db)):
    """
    Get detailed Journal Voucher with Debit/Credit line items (GLM130)
    """
    sql = text("""
        SELECT 
            g.*,
            TRIM(g."AGPGMM") AS acc_grp,
            TRIM(g."ASGGMM") AS acc_subgrp,
            TRIM(g."ATPGMM") AS acc_type_code,
            TRIM(g."ARNGMM") AS acc_running,
            TRIM(a."ENMAC1") AS eng_name,
            TRIM(a."TNMAC1") AS thai_name
        FROM iszdta."GSKGMM" g
        LEFT JOIN iszdta."GSKAC1" a 
            ON TRIM(g."AGPGMM") = TRIM(a."AGPAC1")
            AND TRIM(g."ASGGMM") = TRIM(a."ASGAC1")
            AND TRIM(g."ATPGMM") = TRIM(a."ATPAC1")
            AND TRIM(g."ARNGMM") = TRIM(a."ARNAC1")
        WHERE g."DNOGMM" = :dno
        ORDER BY g."SEQGMM" ASC
    """)
    rows = db.execute(sql, {"dno": doc_no}).mappings().fetchall()
    if not rows:
        raise HTTPException(status_code=404, detail=f"Journal Voucher {doc_no} not found")

    first = dict(rows[0])
    lines = []
    tot_dr = 0.0
    tot_cr = 0.0

    for r in rows:
        it = dict(r)
        it["account_code"] = make_account_code(it.get("acc_grp"), it.get("acc_subgrp"), it.get("acc_type_code"), it.get("acc_running"))
        it["account_name"] = it.get("eng_name") or it.get("thai_name") or it["account_code"]
        it["doc_date_formatted"] = format_as400_date(it.get("DDTGMM"))
        it["amount"] = float(it.get("AMTGMM") or 0)
        if it.get("DCRGMM") == "D":
            tot_dr += it["amount"]
        else:
            tot_cr += it["amount"]
        lines.append(it)

    return {
        "doc_no": doc_no,
        "doc_code": first.get("DCDGMM", "").strip(),
        "doc_date_formatted": format_as400_date(first.get("DDTGMM")),
        "narration": first.get("NARGMM", "").strip(),
        "total_debit": round(tot_dr, 2),
        "total_credit": round(tot_cr, 2),
        "is_balanced": round(tot_dr, 2) == round(tot_cr, 2),
        "lines": lines,
    }


# ─── 4. GLQ110 / GLR110: Trial Balance (GSKTYY + GSKAC1) ─────────────────────
@router.get("/trial-balance")
def get_trial_balance(
    period: int = Query(1, ge=1, le=12, description="Accounting Period Month (1-12)"),
    search: Optional[str] = Query(None),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    Trial Balance Inquiry & Report (GLQ110 / GLR110 - GSKTYY)
    """
    period_col = f'"A{str(period).zfill(2)}TYY"'
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if search:
        s = f"%{search.strip()}%"
        conditions.append("""
            (TRIM(COALESCE(t."AGPTYY",'') || COALESCE(t."ASGTYY",'') || COALESCE(t."ATPTYY",'') || COALESCE(t."ARNTYY",'')) ILIKE :s
             OR TRIM(a."ENMAC1") ILIKE :s)
        """)
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f'SELECT COUNT(*) FROM iszdta."GSKTYY" t WHERE {where_clause}')
    total = db.execute(sql_count, params).scalar() or 0

    sql = text(f"""
        SELECT 
            t."STSTYY" AS status,
            t."YARTYY" AS year,
            TRIM(t."AGPTYY") AS acc_grp,
            TRIM(t."ASGTYY") AS acc_subgrp,
            TRIM(t."ATPTYY") AS acc_type_code,
            TRIM(t."ARNTYY") AS acc_running,
            TRIM(a."ENMAC1") AS eng_name,
            TRIM(a."TNMAC1") AS thai_name,
            TRIM(t."ACTTYY") AS account_type,
            COALESCE(t."BFATYY", 0) AS brought_forward,
            COALESCE(t.{period_col}, 0) AS period_movement,
            (COALESCE(t."BFATYY", 0) + COALESCE(t.{period_col}, 0)) AS balance_amount
        FROM iszdta."GSKTYY" t
        LEFT JOIN iszdta."GSKAC1" a 
            ON TRIM(t."AGPTYY") = TRIM(a."AGPAC1")
            AND TRIM(t."ASGTYY") = TRIM(a."ASGAC1")
            AND TRIM(t."ATPTYY") = TRIM(a."ATPAC1")
            AND TRIM(t."ARNTYY") = TRIM(a."ARNAC1")
        WHERE {where_clause}
        ORDER BY t."AGPTYY" ASC, t."ASGTYY" ASC, t."ATPTYY" ASC, t."ARNTYY" ASC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    total_debit_bal = 0.0
    total_credit_bal = 0.0

    for r in rows:
        item = dict(r)
        item["account_code"] = make_account_code(item.get("acc_grp"), item.get("acc_subgrp"), item.get("acc_type_code"), item.get("acc_running"))
        item["account_name"] = item.get("eng_name") or item.get("thai_name") or item["account_code"]
        item["brought_forward"] = float(item["brought_forward"])
        item["period_movement"] = float(item["period_movement"])
        item["balance_amount"] = float(item["balance_amount"])
        if item["balance_amount"] >= 0:
            total_debit_bal += item["balance_amount"]
        else:
            total_credit_bal += abs(item["balance_amount"])
        items.append(item)

    return {
        "period": period,
        "total": total,
        "total_debit_balance": round(total_debit_bal, 2),
        "total_credit_balance": round(total_credit_bal, 2),
        "items": items,
        "limit": limit,
        "offset": offset,
    }
