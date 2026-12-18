"""
Shared Finance Services & Lookup Endpoints (FN*)
Database: PostgreSQL schema iszdta (GSKORG, GSKAC1, GSKTYY, GSKGT2)
"""
from typing import Any, Dict, List, Optional, Tuple
from fastapi import APIRouter, Depends, Query
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.database import get_db

router = APIRouter()

FALLBACK_COMPANIES: List[Dict[str, Any]] = [
    {"code": "11", "name": "บริษัท เอ.ที.พร็อพเพอตี้ แลนด์ จำกัด", "eng_name": "A.T.Property Land Co.,Ltd", "branch": "00 — สำนักงานใหญ่", "is_default": False},
    {"code": "77", "name": "บริษัทระยองอีซูซุ บอดี้แอนด์เพ้นท์ จำกัด", "eng_name": "RAYONG ISUZU BODY/PAINT", "branch": "00 — สำนักงานใหญ่", "is_default": False},
    {"code": "88", "name": "บัญชีผู้บริหาร", "eng_name": "MANAGEMENT ACCOUNT", "branch": "00 — สำนักงานใหญ่", "is_default": False},
    {"code": "99", "name": "บริษัท ระยองอีซูซุเซลส์ จำกัด", "eng_name": "RAYONG ISUZU SALES CO.LTD", "branch": "00 — สำนักงานใหญ่", "is_default": True},
]


def make_account_code(
    grp: Optional[str],
    subgrp: Optional[str],
    typ: Optional[str],
    run: Optional[str],
) -> str:
    parts = [p.strip() for p in [grp or "", subgrp or "", typ or "", run or ""] if p and p.strip()]
    return "-".join(parts) if parts else "-"


def format_account_1123(
    grp: Optional[str],
    subgrp: Optional[str],
    typ: Optional[str],
    run: Optional[str],
) -> str:
    """Format 1-1-2-3 account parts consistently (e.g. 0-1-00-000)."""
    g = (grp or "").strip()
    s = (subgrp or "").strip()
    t = (typ or "").strip()
    r = (run or "").strip()
    if not any([g, s, t, r]):
        return ""
    return f"{g}-{s}-{t}-{r}"


def parse_account_parts(acc_str: str, pad_end: bool = False) -> Tuple[str, str, str, str]:
    """Parse hyphenated or 7-char compact account string into (agp 1, asg 1, atp 2, arn 3)."""
    raw = (acc_str or "").strip()
    if not raw:
        return ("", "", "", "")
    if "-" in raw:
        parts = [p.strip() for p in raw.split("-")]
        parts = (parts + ["", "", "", ""])[:4]
        agp = parts[0][:1]
        asg = parts[1][:1]
        atp = parts[2][:2]
        arn = parts[3][:3]
    else:
        clean = raw.replace(" ", "")
        agp = clean[0:1]
        asg = clean[1:2]
        atp = clean[2:4]
        arn = clean[4:7]
    if pad_end:
        agp = agp or "9"
        asg = asg or "9"
        atp = (atp or "99").ljust(2, "9")[:2]
        arn = (arn or "999").ljust(3, "9")[:3]
    return (agp, asg, atp, arn)


def format_prefix_code(prefix: Optional[str]) -> str:
    clean = (prefix or "").strip()
    if not clean:
        return "00-00-00"
    p = clean.ljust(6, "0")[:6]
    return f"{p[0:2]}-{p[2:4]}-{p[4:6]}"


def get_company_name_map(db: Session) -> Dict[str, str]:
    names = {c["code"]: c["name"] for c in FALLBACK_COMPANIES}
    try:
        rows = db.execute(text('''
            SELECT TRIM("CMPORG") AS cmp, TRIM(COALESCE("TNMORG", '')) AS tnm, TRIM(COALESCE("ENMORG", '')) AS enm
            FROM iszdta."GSKORG"
            WHERE TRIM(COALESCE("DIVORG", '')) = ''
              AND TRIM(COALESCE("STSORG", '')) != 'I'
            ORDER BY "CMPORG" ASC
        ''')).mappings().fetchall()
        for r in rows:
            cmp_code = str(r["cmp"] or "").strip()
            if cmp_code:
                names[cmp_code] = str(r["tnm"] or r["enm"] or f"บริษัท {cmp_code}").strip()
    except Exception:
        pass
    return names


def resolve_company_name(db: Session, company_code: str) -> str:
    cmp_clean = (company_code or "").strip()
    return get_company_name_map(db).get(cmp_clean, f"บริษัท {cmp_clean}")


@router.get("/companies")
def get_finance_companies(db: Session = Depends(get_db)):
    """List active companies from iszdta.GSKORG (DIVORG='')."""
    try:
        rows = db.execute(text('''
            SELECT
                TRIM("CMPORG") AS code,
                TRIM(COALESCE("TNMORG", '')) AS name_th,
                TRIM(COALESCE("ENMORG", '')) AS name_en
            FROM iszdta."GSKORG"
            WHERE TRIM(COALESCE("DIVORG", '')) = ''
              AND TRIM(COALESCE("STSORG", '')) != 'I'
            ORDER BY "CMPORG" ASC
        ''')).mappings().fetchall()
        if rows:
            items = []
            for r in rows:
                code = str(r["code"] or "").strip()
                if not code:
                    continue
                items.append({
                    "code": code,
                    "name": str(r["name_th"] or r["name_en"] or f"บริษัท {code}").strip(),
                    "eng_name": str(r["name_en"] or "").strip(),
                    "branch": "00 — สำนักงานใหญ่",
                    "is_default": code == "99",
                })
            if items:
                return items
    except Exception:
        pass
    return FALLBACK_COMPANIES


@router.get("/lookup/orgs")
def lookup_finance_orgs(
    company_code: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    q: Optional[str] = Query(None),
    limit: int = Query(200, ge=1, le=500),
    db: Session = Depends(get_db),
):
    """Live search organization hierarchy from iszdta.GSKORG."""
    term_raw = (search if search is not None else q) or ""
    where_clauses = [
        "TRIM(COALESCE(\"DIVORG\", '')) != ''",
        "TRIM(COALESCE(\"STSORG\", '')) != 'I'",
    ]
    params: Dict[str, Any] = {"limit": limit}

    if company_code and company_code.strip():
        where_clauses.append('TRIM("CMPORG") = :cmp')
        params["cmp"] = company_code.strip()

    if term_raw.strip():
        term = f"%{term_raw.strip()}%"
        where_clauses.append('''(
            TRIM(COALESCE("TNMORG", '')) ILIKE :term
            OR TRIM(COALESCE("ENMORG", '')) ILIKE :term
            OR TRIM(COALESCE("DIVORG", '')) ILIKE :term
            OR TRIM(COALESCE("DEPORG", '')) ILIKE :term
            OR TRIM(COALESCE("SECORG", '')) ILIKE :term
            OR (TRIM(COALESCE("DIVORG", '')) || TRIM(COALESCE("DEPORG", '')) || TRIM(COALESCE("SECORG", ''))) ILIKE :term
            OR (TRIM(COALESCE("DIVORG", '')) || '-' || TRIM(COALESCE("DEPORG", '')) || '-' || TRIM(COALESCE("SECORG", ''))) ILIKE :term
        )''')
        params["term"] = term

    where_sql = " AND ".join(where_clauses)
    sql = text(f'''
        SELECT
            TRIM("CMPORG") AS company_code,
            TRIM(COALESCE("DIVORG", '')) AS div,
            TRIM(COALESCE("DEPORG", '')) AS dep,
            TRIM(COALESCE("SECORG", '')) AS sec,
            TRIM(COALESCE("TNMORG", '')) AS name_th,
            TRIM(COALESCE("ENMORG", '')) AS name_en
        FROM iszdta."GSKORG"
        WHERE {where_sql}
        ORDER BY "CMPORG" ASC, "DIVORG" ASC, "DEPORG" ASC, "SECORG" ASC
        LIMIT :limit
    ''')
    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    for r in rows:
        div = str(r["div"] or "").strip()
        dep = str(r["dep"] or "").strip()
        sec = str(r["sec"] or "").strip()
        items.append({
            "company_code": str(r["company_code"] or "").strip(),
            "div": div,
            "dep": dep,
            "sec": sec,
            "prefix_code": f"{div}{dep}{sec}",
            "name_th": str(r["name_th"] or r["name_en"] or "").strip(),
            "name_en": str(r["name_en"] or "").strip(),
        })
    return {"items": items, "total": len(items)}


@router.get("/lookup/accounts")
def lookup_finance_accounts(
    company_code: str = Query("99"),
    q: Optional[str] = Query(None, description="Search by code or name"),
    search: Optional[str] = Query(None),
    group: Optional[str] = Query(None, description="Account group 0-9"),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """Prompt F4 Lookup: Chart of Accounts from iszdta.GSKAC1."""
    term_raw = (q if q is not None else search) or ""
    where_clauses = [
        'TRIM("CMPAC1") = :cmp',
        "TRIM(COALESCE(\"STSAC1\", '')) != 'I'",
    ]
    params: Dict[str, Any] = {"cmp": company_code.strip(), "limit": limit, "offset": offset}

    if group and group.strip():
        where_clauses.append('TRIM("AGPAC1") = :grp')
        params["grp"] = group.strip()

    if term_raw.strip():
        clean_term = term_raw.strip()
        raw_nodash = clean_term.replace("-", "").replace(" ", "")
        where_clauses.append('''(
            TRIM(COALESCE("TNMAC1", '')) ILIKE :q
            OR TRIM(COALESCE("ENMAC1", '')) ILIKE :q
            OR (TRIM(COALESCE("AGPAC1", '')) || '-' || TRIM(COALESCE("ASGAC1", '')) || '-' || TRIM(COALESCE("ATPAC1", '')) || '-' || TRIM(COALESCE("ARNAC1", ''))) ILIKE :q
            OR (TRIM(COALESCE("AGPAC1", '')) || TRIM(COALESCE("ASGAC1", '')) || TRIM(COALESCE("ATPAC1", '')) || TRIM(COALESCE("ARNAC1", ''))) ILIKE :q_raw
            OR TRIM(COALESCE("AGPAC1", '')) ILIKE :q
            OR TRIM(COALESCE("ATPAC1", '')) ILIKE :q
        )''')
        params["q"] = f"%{clean_term}%"
        params["q_raw"] = f"%{raw_nodash}%"

    where_sql = " AND ".join(where_clauses)
    total_count = db.execute(text(f'SELECT COUNT(*) FROM iszdta."GSKAC1" WHERE {where_sql}'), params).scalar() or 0

    sql = text(f'''
        SELECT
            COALESCE(NULLIF(TRIM("STSAC1"), ''), 'A') AS status,
            TRIM("CMPAC1") AS company,
            TRIM(COALESCE("AGPAC1", '')) AS acc_grp,
            TRIM(COALESCE("ASGAC1", '')) AS acc_subgrp,
            TRIM(COALESCE("ATPAC1", '')) AS acc_type,
            TRIM(COALESCE("ARNAC1", '')) AS acc_run,
            TRIM(COALESCE("TNMAC1", '')) AS thai_name,
            TRIM(COALESCE("ENMAC1", '')) AS eng_name,
            TRIM(COALESCE("ACTAC1", '')) AS act_type,
            TRIM(COALESCE("STTAC1", '')) AS stt_type
        FROM iszdta."GSKAC1"
        WHERE {where_sql}
        ORDER BY "AGPAC1" ASC, "ASGAC1" ASC NULLS FIRST, "ATPAC1" ASC NULLS FIRST, "ARNAC1" ASC NULLS FIRST
        LIMIT :limit OFFSET :offset
    ''')
    rows = db.execute(sql, params).mappings().fetchall()
    results = []
    for r in rows:
        code = make_account_code(r["acc_grp"], r["acc_subgrp"], r["acc_type"], r["acc_run"])
        results.append({
            "account_code": code,
            "acc_grp": str(r["acc_grp"] or "").strip(),
            "acc_subgrp": str(r["acc_subgrp"] or "").strip(),
            "acc_type": str(r["acc_type"] or "").strip(),
            "acc_run": str(r["acc_run"] or "").strip(),
            "account_name": str(r["thai_name"] or r["eng_name"] or code).strip(),
            "eng_name": str(r["eng_name"] or "").strip(),
            "status": str(r["status"] or "A").strip() or "A",
            "act_type": str(r["act_type"] or "").strip(),
            "stt_type": str(r["stt_type"] or "").strip(),
        })

    return {
        "company_code": company_code.strip(),
        "total": total_count,
        "items": results,
        "limit": limit,
        "offset": offset,
    }


@router.get("/account-details/{account_code}")
def get_finance_account_details(
    account_code: str,
    company_code: str = Query("99"),
    year: Optional[int] = Query(None),
    db: Session = Depends(get_db),
):
    """Drill-down Account Details: 12-month balances (GSKTYY), profile (GSKAC1), recent entries (GSKGT2)."""
    grp, subgrp, typ, run = parse_account_parts(account_code)
    cmp_clean = company_code.strip()

    row_ac1 = db.execute(text('''
        SELECT TRIM("CMPAC1") AS cmp, "AGPAC1", "ASGAC1", "ATPAC1", "ARNAC1",
               TRIM(COALESCE("TNMAC1", '')) AS "TNMAC1",
               TRIM(COALESCE("ENMAC1", '')) AS "ENMAC1",
               COALESCE(NULLIF(TRIM("STSAC1"), ''), 'A') AS "STSAC1",
               TRIM(COALESCE("ACTAC1", '')) AS "ACTAC1"
        FROM iszdta."GSKAC1"
        WHERE TRIM("CMPAC1") = :cmp
          AND TRIM(COALESCE("AGPAC1", '')) = :grp
          AND (:subgrp = '' OR TRIM(COALESCE("ASGAC1", '')) = :subgrp)
          AND (:typ = '' OR TRIM(COALESCE("ATPAC1", '')) = :typ)
          AND (:run = '' OR TRIM(COALESCE("ARNAC1", '')) = :run)
        LIMIT 1
    '''), {"cmp": cmp_clean, "grp": grp, "subgrp": subgrp, "typ": typ, "run": run}).mappings().first()

    year_filter = ' AND "YARTYY" = :yr' if year is not None else ""
    tyy_params: Dict[str, Any] = {"cmp": cmp_clean, "grp": grp, "subgrp": subgrp, "typ": typ, "run": run}
    if year is not None:
        tyy_params["yr"] = int(year)

    row_tyy = db.execute(text(f'''
        SELECT
            SUM(COALESCE("BFATYY", 0)) AS bf,
            SUM(COALESCE("A01TYY", 0)) AS a01, SUM(COALESCE("A02TYY", 0)) AS a02,
            SUM(COALESCE("A03TYY", 0)) AS a03, SUM(COALESCE("A04TYY", 0)) AS a04,
            SUM(COALESCE("A05TYY", 0)) AS a05, SUM(COALESCE("A06TYY", 0)) AS a06,
            SUM(COALESCE("A07TYY", 0)) AS a07, SUM(COALESCE("A08TYY", 0)) AS a08,
            SUM(COALESCE("A09TYY", 0)) AS a09, SUM(COALESCE("A10TYY", 0)) AS a10,
            SUM(COALESCE("A11TYY", 0)) AS a11, SUM(COALESCE("A12TYY", 0)) AS a12
        FROM iszdta."GSKTYY"
        WHERE TRIM("CMPTYY") = :cmp
          AND TRIM(COALESCE("AGPTYY", '')) = :grp
          AND (:subgrp = '' OR TRIM(COALESCE("ASGTYY", '')) = :subgrp)
          AND (:typ = '' OR TRIM(COALESCE("ATPTYY", '')) = :typ)
          AND (:run = '' OR TRIM(COALESCE("ARNTYY", '')) = :run)
          {year_filter}
    '''), tyy_params).mappings().first()

    gt2_rows = db.execute(text('''
        SELECT "DDTGT2" AS doc_date, "DNOGT2" AS doc_no, "DCDGT2" AS doc_code,
               "NARGT2" AS narration, "DCRGT2" AS dr_cr, "AMTGT2" AS amount, "USRGT2" AS user_id
        FROM iszdta."GSKGT2"
        WHERE TRIM("CMPGT2") = :cmp
          AND TRIM(COALESCE("AGPGT2", '')) = :grp
          AND (:subgrp = '' OR TRIM(COALESCE("ASGGT2", '')) = :subgrp)
          AND (:typ = '' OR TRIM(COALESCE("ATPGT2", '')) = :typ)
          AND (:run = '' OR TRIM(COALESCE("ARNGT2", '')) = :run)
        ORDER BY "DDTGT2" DESC, "DNOGT2" DESC
        LIMIT 20
    '''), {"cmp": cmp_clean, "grp": grp, "subgrp": subgrp, "typ": typ, "run": run}).mappings().fetchall()

    monthly = []
    if row_tyy:
        for m in range(1, 13):
            monthly.append({"period": m, "amount": round(float(row_tyy[f"a{str(m).zfill(2)}"] or 0), 2)})

    recent_vouchers = []
    for g in gt2_rows:
        raw_dt = str(int(g["doc_date"])).zfill(6) if g["doc_date"] else ""
        recent_vouchers.append({
            "doc_date": raw_dt,
            "doc_no": str(int(g["doc_no"])) if g["doc_no"] else "",
            "doc_code": str(g["doc_code"] or "").strip(),
            "narration": str(g["narration"] or "").strip(),
            "dr_cr": str(g["dr_cr"] or "D").strip().upper(),
            "amount": float(g["amount"] or 0),
            "user_id": str(g["user_id"] or "").strip(),
        })

    acc_name = (row_ac1["TNMAC1"] if row_ac1 else "") or (row_ac1["ENMAC1"] if row_ac1 else "") or account_code
    return {
        "account_code": account_code,
        "account_name": str(acc_name).strip(),
        "eng_name": str(row_ac1["ENMAC1"] if row_ac1 else "").strip(),
        "company_code": cmp_clean,
        "company_name": resolve_company_name(db, cmp_clean),
        "beginning_balance": float(row_tyy["bf"] or 0) if row_tyy else 0.0,
        "monthly_balances": monthly,
        "recent_vouchers": recent_vouchers,
    }


@router.get("/kpis")
def get_finance_kpis(
    company_code: str = Query("99"),
    period: int = Query(1, ge=1, le=12),
    db: Session = Depends(get_db),
):
    """Get live financial statement summary KPIs from GSKTYY & GSKAC1."""
    cmp_clean = company_code.strip()
    period_col = f'"A{str(period).zfill(2)}TYY"'

    rows = db.execute(text(f'''
        SELECT
            TRIM("AGPTYY") AS grp,
            COALESCE(SUM("BFATYY"), 0) AS bf,
            COALESCE(SUM({period_col}), 0) AS cur_movement
        FROM iszdta."GSKTYY"
        WHERE TRIM("CMPTYY") = :cmp
        GROUP BY TRIM("AGPTYY")
    '''), {"cmp": cmp_clean}).mappings().fetchall()

    groups: Dict[str, Dict[str, float]] = {}
    for r in rows:
        g = str(r["grp"] or "").strip()
        groups[g] = {"bf": float(r["bf"] or 0), "movement": float(r["cur_movement"] or 0)}

    assets_m = sum(groups.get(g, {}).get("movement", 0.0) for g in ["0", "1", "2", "3", "4"])
    liabilities_m = abs(sum(groups.get(g, {}).get("movement", 0.0) for g in ["5", "6"]))
    equity_m = abs(groups.get("7", {}).get("movement", 0.0))

    assets_bf = sum(groups.get(g, {}).get("bf", 0.0) for g in ["0", "1", "2", "3", "4"])
    liab_eq_bf = abs(sum(groups.get(g, {}).get("bf", 0.0) for g in ["5", "6", "7"]))
    prior_unclosed_re = assets_bf - liab_eq_bf

    total_equity = equity_m + prior_unclosed_re
    revenue_m = abs(groups.get("8", {}).get("movement", 0.0))
    expenses_m = groups.get("9", {}).get("movement", 0.0)

    net_profit = revenue_m - expenses_m
    total_liab_equity = liabilities_m + total_equity + net_profit

    return {
        "company_code": cmp_clean,
        "company_name": resolve_company_name(db, cmp_clean),
        "period": period,
        "total_assets": round(assets_m, 2),
        "total_liabilities": round(liabilities_m, 2),
        "total_equity": round(total_equity, 2),
        "prior_retained_earnings": round(prior_unclosed_re, 2),
        "total_revenue": round(revenue_m, 2),
        "total_expenses": round(expenses_m, 2),
        "net_profit": round(net_profit, 2),
        "total_liabilities_and_equity": round(total_liab_equity, 2),
        "is_balanced": abs(round(assets_m, 2) - round(total_liab_equity, 2)) < 1.0,
    }


@router.get("/balance-sheet")
def get_balance_sheet(
    company_code: str = Query("99"),
    period: int = Query(1, ge=1, le=12),
    db: Session = Depends(get_db),
):
    """Generate Balance Sheet Statement (Assets = Liabilities + Equity)."""
    cmp_clean = company_code.strip()
    cur_col = f'"A{str(period).zfill(2)}TYY"'
    prev_period = max(1, period - 1)
    prev_col = f'"A{str(prev_period).zfill(2)}TYY"' if period > 1 else '"BFATYY"'

    rows = db.execute(text(f'''
        SELECT
            TRIM(t."AGPTYY") AS acc_grp,
            TRIM(COALESCE(t."ASGTYY", '')) AS acc_subgrp,
            TRIM(COALESCE(t."ATPTYY", '')) AS acc_type_code,
            TRIM(COALESCE(t."ARNTYY", '')) AS acc_running,
            COALESCE(MAX(TRIM(t."PFXTYY")), '0000') AS prefix_code,
            MAX(TRIM(COALESCE(a."TNMAC1", ''))) AS account_name,
            MAX(TRIM(COALESCE(a."ENMAC1", ''))) AS eng_name,
            SUM(COALESCE(t.{cur_col}, 0)) AS cur_amt,
            SUM(COALESCE(t.{prev_col}, 0)) AS prev_amt
        FROM iszdta."GSKTYY" t
        LEFT JOIN iszdta."GSKAC1" a
            ON TRIM(t."AGPTYY") = TRIM(a."AGPAC1")
            AND TRIM(COALESCE(t."ASGTYY", '')) = TRIM(COALESCE(a."ASGAC1", ''))
            AND TRIM(COALESCE(t."ATPTYY", '')) = TRIM(COALESCE(a."ATPAC1", ''))
            AND TRIM(COALESCE(t."ARNTYY", '')) = TRIM(COALESCE(a."ARNAC1", ''))
            AND TRIM(a."CMPAC1") = TRIM(t."CMPTYY")
        WHERE TRIM(t."CMPTYY") = :cmp AND TRIM(t."AGPTYY") IN ('0', '1', '2', '3', '4', '5', '6', '7')
        GROUP BY TRIM(t."AGPTYY"), TRIM(COALESCE(t."ASGTYY", '')), TRIM(COALESCE(t."ATPTYY", '')), TRIM(COALESCE(t."ARNTYY", ''))
        HAVING SUM(COALESCE(t.{cur_col}, 0)) != 0 OR SUM(COALESCE(t.{prev_col}, 0)) != 0
        ORDER BY acc_grp ASC, acc_subgrp ASC, acc_type_code ASC, acc_running ASC
    '''), {"cmp": cmp_clean}).mappings().fetchall()

    current_assets, non_current_assets = [], []
    current_liabilities, non_current_liabilities = [], []
    equity_items = []

    for r in rows:
        grp = str(r["acc_grp"] or "").strip()
        cur_amt = float(r["cur_amt"] or 0)
        prev_amt = float(r["prev_amt"] or 0)
        code = make_account_code(r["acc_grp"], r["acc_subgrp"], r["acc_type_code"], r["acc_running"])
        name = (r["account_name"] or r["eng_name"] or code).strip()

        amt = cur_amt if grp in ["0", "1", "2", "3", "4"] else -cur_amt
        prev = prev_amt if grp in ["0", "1", "2", "3", "4"] else -prev_amt

        item = {
            "account_code": code,
            "account_name": name,
            "prefix_code": str(r["prefix_code"] or "0000").strip(),
            "current_amount": round(amt, 2),
            "previous_amount": round(prev, 2),
            "variance": round(amt - prev, 2),
            "percent_change": round(((amt - prev) / abs(prev) * 100), 2) if abs(prev) > 0 else 0.0,
        }
        if grp == "0":
            current_assets.append(item)
        elif grp in ["1", "2", "3", "4"]:
            non_current_assets.append(item)
        elif grp == "5":
            current_liabilities.append(item)
        elif grp == "6":
            non_current_liabilities.append(item)
        elif grp == "7":
            equity_items.append(item)

    bf_rows = db.execute(text('''
        SELECT TRIM("AGPTYY") AS grp, COALESCE(SUM("BFATYY"), 0) AS bf
        FROM iszdta."GSKTYY"
        WHERE TRIM("CMPTYY") = :cmp
        GROUP BY TRIM("AGPTYY")
    '''), {"cmp": cmp_clean}).mappings().fetchall()
    bf_dict = {str(r["grp"] or "").strip(): float(r["bf"] or 0) for r in bf_rows}
    assets_bf = sum(bf_dict.get(g, 0.0) for g in ["0", "1", "2", "3", "4"])
    liab_eq_bf = abs(sum(bf_dict.get(g, 0.0) for g in ["5", "6", "7"]))
    prior_unclosed_re = assets_bf - liab_eq_bf

    if abs(prior_unclosed_re) > 0.005:
        equity_items.insert(0, {
            "account_code": "RE-UNCLOSED",
            "account_name": "กำไร(ขาดทุน)สะสมยกมาจากปีก่อนหน้า",
            "prefix_code": "0000",
            "current_amount": round(prior_unclosed_re, 2),
            "previous_amount": round(prior_unclosed_re, 2),
            "variance": 0.0,
            "percent_change": 0.0,
        })

    p_rows = db.execute(text(f'''
        SELECT TRIM("AGPTYY") AS grp, SUM(COALESCE({cur_col}, 0)) AS cur, SUM(COALESCE({prev_col}, 0)) AS prev
        FROM iszdta."GSKTYY"
        WHERE TRIM("CMPTYY") = :cmp AND TRIM("AGPTYY") IN ('8', '9')
        GROUP BY TRIM("AGPTYY")
    '''), {"cmp": cmp_clean}).mappings().fetchall()
    p_dict = {str(r["grp"]).strip(): (float(r["cur"] or 0), float(r["prev"] or 0)) for r in p_rows}
    cur_profit = abs(p_dict.get("8", (0, 0))[0]) - p_dict.get("9", (0, 0))[0]
    prev_profit = abs(p_dict.get("8", (0, 0))[1]) - p_dict.get("9", (0, 0))[1]

    equity_items.append({
        "account_code": "PROFIT-NET",
        "account_name": f"กำไร(ขาดทุน)สุทธิสำหรับงวดที่ {period}",
        "prefix_code": "0000",
        "current_amount": round(cur_profit, 2),
        "previous_amount": round(prev_profit, 2),
        "variance": round(cur_profit - prev_profit, 2),
        "percent_change": round(((cur_profit - prev_profit) / abs(prev_profit) * 100), 2) if abs(prev_profit) > 0 else 0.0,
    })

    tot_ca = sum(i["current_amount"] for i in current_assets)
    tot_nca = sum(i["current_amount"] for i in non_current_assets)
    tot_assets = tot_ca + tot_nca
    tot_cl = sum(i["current_amount"] for i in current_liabilities)
    tot_ncl = sum(i["current_amount"] for i in non_current_liabilities)
    tot_liab = tot_cl + tot_ncl
    tot_eq = sum(i["current_amount"] for i in equity_items)
    tot_liab_eq = tot_liab + tot_eq

    return {
        "report_title": "งบแสดงฐานะการเงิน (Balance Sheet Statement)",
        "company_code": cmp_clean,
        "company_name": resolve_company_name(db, cmp_clean),
        "period": period,
        "sections": {
            "current_assets": {"title": "1. สินทรัพย์หมุนเวียน (Current Assets)", "items": current_assets, "subtotal": round(tot_ca, 2)},
            "non_current_assets": {"title": "2. สินทรัพย์ไม่หมุนเวียน (Non-Current Assets)", "items": non_current_assets, "subtotal": round(tot_nca, 2)},
            "total_assets": round(tot_assets, 2),
            "current_liabilities": {"title": "3. หนี้สินหมุนเวียน (Current Liabilities)", "items": current_liabilities, "subtotal": round(tot_cl, 2)},
            "non_current_liabilities": {"title": "4. หนี้สินไม่หมุนเวียน (Non-Current Liabilities)", "items": non_current_liabilities, "subtotal": round(tot_ncl, 2)},
            "total_liabilities": round(tot_liab, 2),
            "equity": {"title": "5. ส่วนของผู้ถือหุ้น (Shareholders' Equity)", "items": equity_items, "subtotal": round(tot_eq, 2)},
            "total_liabilities_and_equity": round(tot_liab_eq, 2),
        },
        "is_balanced": abs(round(tot_assets, 2) - round(tot_liab_eq, 2)) < 1.0,
    }


@router.get("/income-statement")
def get_income_statement(
    company_code: str = Query("99"),
    period: int = Query(1, ge=1, le=12),
    db: Session = Depends(get_db),
):
    """Generate Income Statement (Revenues - Expenses = Net Profit)."""
    cmp_clean = company_code.strip()
    cur_col = f'"A{str(period).zfill(2)}TYY"'
    prev_period = max(1, period - 1)
    prev_col = f'"A{str(prev_period).zfill(2)}TYY"' if period > 1 else '"BFATYY"'

    rows = db.execute(text(f'''
        SELECT
            TRIM(t."AGPTYY") AS acc_grp,
            TRIM(COALESCE(t."ASGTYY", '')) AS acc_subgrp,
            TRIM(COALESCE(t."ATPTYY", '')) AS acc_type_code,
            TRIM(COALESCE(t."ARNTYY", '')) AS acc_running,
            COALESCE(MAX(TRIM(t."PFXTYY")), '0000') AS prefix_code,
            MAX(TRIM(COALESCE(a."TNMAC1", ''))) AS account_name,
            MAX(TRIM(COALESCE(a."ENMAC1", ''))) AS eng_name,
            SUM(COALESCE(t.{cur_col}, 0)) AS cur_amt,
            SUM(COALESCE(t.{prev_col}, 0)) AS prev_amt
        FROM iszdta."GSKTYY" t
        LEFT JOIN iszdta."GSKAC1" a
            ON TRIM(t."AGPTYY") = TRIM(a."AGPAC1")
            AND TRIM(COALESCE(t."ASGTYY", '')) = TRIM(COALESCE(a."ASGAC1", ''))
            AND TRIM(COALESCE(t."ATPTYY", '')) = TRIM(COALESCE(a."ATPAC1", ''))
            AND TRIM(COALESCE(t."ARNTYY", '')) = TRIM(COALESCE(a."ARNAC1", ''))
            AND TRIM(a."CMPAC1") = TRIM(t."CMPTYY")
        WHERE TRIM(t."CMPTYY") = :cmp AND TRIM(t."AGPTYY") IN ('8', '9')
        GROUP BY TRIM(t."AGPTYY"), TRIM(COALESCE(t."ASGTYY", '')), TRIM(COALESCE(t."ATPTYY", '')), TRIM(COALESCE(t."ARNTYY", ''))
        HAVING SUM(COALESCE(t.{cur_col}, 0)) != 0 OR SUM(COALESCE(t.{prev_col}, 0)) != 0
        ORDER BY acc_grp ASC, acc_subgrp ASC, acc_type_code ASC, acc_running ASC
    '''), {"cmp": cmp_clean}).mappings().fetchall()

    revenues, cost_of_sales, operating_expenses = [], [], []
    for r in rows:
        grp = str(r["acc_grp"] or "").strip()
        subgrp = str(r["acc_subgrp"] or "").strip()
        cur_raw = float(r["cur_amt"] or 0)
        prev_raw = float(r["prev_amt"] or 0)
        cur_amt = -cur_raw if grp == "8" else cur_raw
        prev_amt = -prev_raw if grp == "8" else prev_raw

        code = make_account_code(r["acc_grp"], r["acc_subgrp"], r["acc_type_code"], r["acc_running"])
        name = (r["account_name"] or r["eng_name"] or code).strip()
        item = {
            "account_code": code,
            "account_name": name,
            "prefix_code": str(r["prefix_code"] or "0000").strip(),
            "current_amount": round(cur_amt, 2),
            "previous_amount": round(prev_amt, 2),
            "variance": round(cur_amt - prev_amt, 2),
            "percent_change": round(((cur_amt - prev_amt) / abs(prev_amt) * 100), 2) if abs(prev_amt) > 0 else 0.0,
        }
        if grp == "8":
            revenues.append(item)
        elif grp == "9" and subgrp in ["1", "2"]:
            cost_of_sales.append(item)
        else:
            operating_expenses.append(item)

    tot_rev = sum(i["current_amount"] for i in revenues)
    tot_cos = sum(i["current_amount"] for i in cost_of_sales)
    gross_profit = tot_rev - tot_cos
    tot_opex = sum(i["current_amount"] for i in operating_expenses)
    net_profit = gross_profit - tot_opex

    return {
        "report_title": "งบกำไรขาดทุน (Income / Profit & Loss Statement)",
        "company_code": cmp_clean,
        "company_name": resolve_company_name(db, cmp_clean),
        "period": period,
        "revenues": {"title": "รายได้จากการขายและบริการ (Revenues)", "items": revenues, "total": round(tot_rev, 2)},
        "cost_of_sales": {"title": "ต้นทุนขายและบริการ (Cost of Goods Sold)", "items": cost_of_sales, "total": round(tot_cos, 2)},
        "gross_profit": round(gross_profit, 2),
        "gross_margin_percent": round((gross_profit / tot_rev * 100), 2) if tot_rev > 0 else 0.0,
        "operating_expenses": {"title": "ค่าใช้จ่ายในการดำเนินงาน (Operating Expenses)", "items": operating_expenses, "total": round(tot_opex, 2)},
        "net_profit": round(net_profit, 2),
        "net_profit_margin_percent": round((net_profit / tot_rev * 100), 2) if tot_rev > 0 else 0.0,
    }
