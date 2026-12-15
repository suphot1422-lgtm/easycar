"""
Shared utilities, accounting math, and metadata lookups for System 14 (GL) Reports.
All queries strictly target PostgreSQL schema `iszdta` with EBCDIC sorting.
"""
from typing import Any, Dict, List, Optional, Tuple
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.gl.gl_common import (
    ACC_LEVEL_LABELS,
    ACT_CODE_LABELS,
    ORG_LEVEL_LABELS,
    STT_CODE_LABELS,
    ebcdic_order_expr,
    list_companies,
    lookup_years,
    make_compact_account_code,
    make_full_account_code,
    normalize_prefix,
    normalize_status,
    normalize_year2,
    parse_account_parts,
    status_text,
    yymmdd_to_ddmmyy,
)

MAX_REPORT_ROWS = 20000


def format_prefix_display(raw_pfx: Optional[str]) -> str:
    """Format 4/6-char prefix ('0000' -> '00-00', '000102' -> '00-01-02')."""
    if not raw_pfx:
        return ""
    clean = str(raw_pfx).replace("-", "").strip()
    if not clean:
        return ""
    if len(clean) <= 2:
        return clean
    div = clean[0:2]
    dep = clean[2:4]
    sec = clean[4:6].strip() if len(clean) > 4 else ""
    return f"{div}-{dep}-{sec}" if sec else f"{div}-{dep}"


def format_doc_no(doc_no: Any) -> str:
    """Format numeric document number as 6-digit zero-padded string."""
    if doc_no is None:
        return ""
    try:
        iv = int(doc_no)
        return f"{iv:06d}" if iv > 0 else ""
    except (TypeError, ValueError):
        return str(doc_no).strip()


def format_compact_to_dashed_account(raw_code: Optional[str]) -> str:
    """Convert compact account string ('050100') to dashed ('0-5-01-00')."""
    if not raw_code or not str(raw_code).strip():
        return ""
    agp, asg, atp, arn = parse_account_parts(str(raw_code).strip())
    return make_full_account_code(agp, asg, atp, arn)


def parse_optional_date(date_str: Optional[str]) -> Optional[int]:
    """Parse DD/MM/YY, DD/MM/YYYY, YYYY-MM-DD, or YYMMDD into numeric YYMMDD."""
    if not date_str or not str(date_str).strip():
        return None
    s = str(date_str).strip().replace("-", "/")
    parts = s.split("/")
    if len(parts) == 3:
        try:
            if len(parts[0]) == 4:
                y_raw = int(parts[0])
                yy = (y_raw - 543) % 100 if y_raw > 2400 else y_raw % 100
                mm, dd = int(parts[1]), int(parts[2])
            else:
                dd, mm = int(parts[0]), int(parts[1])
                y_raw = int(parts[2])
                yy = (y_raw - 543) % 100 if y_raw > 2400 else y_raw % 100
            return yy * 10000 + mm * 100 + dd
        except ValueError:
            return None
    digits = "".join(ch for ch in s if ch.isdigit())
    if len(digits) == 6:
        return int(digits)
    if len(digits) == 8:
        return int(digits[2:])
    return None


def pick_lang_name(
    thai_name: Optional[str],
    eng_name: Optional[str],
    lang: int = 1,
    fallback: str = "",
) -> str:
    tnm = (thai_name or "").strip()
    enm = (eng_name or "").strip()
    if lang == 2:
        return enm or tnm or fallback
    if lang == 3:
        if tnm and enm and tnm != enm:
            return f"{tnm} / {enm}"
        return tnm or enm or fallback
    return tnm or enm or fallback


def _extract_bf_and_months(row: Dict[str, Any]) -> Tuple[float, List[float]]:
    bf = 0.0
    for k in ("BFATYY", "BFATMM", "bf_amount", "bfa", "brought_forward"):
        if k in row and row[k] is not None:
            bf = float(row[k])
            break
    months: List[float] = [0.0] * 13
    for m in range(1, 13):
        mm = f"{m:02d}"
        for k in (f"A{mm}TYY", f"A{mm}TMM", f"A{mm}BYY", f"p{mm}", f"a{mm}"):
            if k in row and row[k] is not None:
                months[m] = float(row[k])
                break
    return bf, months


def calc_tb_period_and_ytd(
    row: Dict[str, Any],
    period: int,
    stt_code: Optional[str] = None,
) -> Tuple[float, float]:
    """
    Exact Trial Balance Current-Month & YTD calculator:
      - Balance Sheet (STTAC1 == 'B'): A01..A12 store cumulative ending balances.
          cur = A[p] - (BF if p == 1 else A[p - 1])
          ytd = A[p]
      - Profit & Loss (STTAC1 != 'B', i.e. 'P'): A01..A12 store monthly movements.
          cur = A[p]
          ytd = SUM(A[1..p])
    """
    bf, a = _extract_bf_and_months(row)
    stt = (
        stt_code
        or row.get("STTAC1")
        or row.get("STTTYY")
        or row.get("STTTMM")
        or row.get("stt_code")
        or "B"
    )
    stt = str(stt).strip().upper() or "B"

    if period <= 0:
        return (0.0, round(bf, 2))

    p = max(1, min(12, int(period)))
    if stt == "B":
        prev_val = bf if p == 1 else a[p - 1]
        cur = a[p] - prev_val
        ytd = a[p]
    else:
        cur = a[p]
        ytd = sum(a[1 : p + 1])
    return (round(cur, 2), round(ytd, 2))


def calc_period_bf(
    row: Dict[str, Any],
    from_period: int,
    stt_code: Optional[str] = None,
) -> float:
    """Opening balance prior to `from_period` (1..12)."""
    bf, a = _extract_bf_and_months(row)
    stt = (
        stt_code
        or row.get("STTAC1")
        or row.get("STTTYY")
        or row.get("stt_code")
        or "B"
    )
    stt = str(stt).strip().upper() or "B"
    p = max(1, min(12, int(from_period)))
    if stt == "B":
        return round(bf if p == 1 else a[p - 1], 2)
    return round(0.0 if p == 1 else sum(a[1:p]), 2)


def calc_12month_movements(
    row: Dict[str, Any],
    period: int = 12,
    stt_code: Optional[str] = None,
) -> Tuple[float, List[float], float]:
    """
    Return (bf_amount, [p01..p12], total_amount) matching GLR370/GLR372 rules:
      - B/S ('B'): p[m] = A[m] - prev (for m <= period else 0), total = A[period]
      - P&L ('P'): p[m] = A[m] (for m <= period else 0), total = SUM(A[1..period])
    """
    bf, a = _extract_bf_and_months(row)
    stt = (
        stt_code
        or row.get("STTAC1")
        or row.get("STTTYY")
        or row.get("stt_code")
        or "B"
    )
    stt = str(stt).strip().upper() or "B"
    p_max = max(1, min(12, int(period)))
    vals: List[float] = []
    if stt == "B":
        for m in range(1, 13):
            if m <= p_max:
                prev_val = bf if m == 1 else a[m - 1]
                vals.append(round(a[m] - prev_val, 2))
            else:
                vals.append(0.0)
        total = round(a[p_max], 2)
    else:
        for m in range(1, 13):
            vals.append(round(a[m], 2) if m <= p_max else 0.0)
        total = round(sum(a[1 : p_max + 1]), 2)
    return (round(bf, 2), vals, total)


def calc_budget_period_and_ytd(row: Dict[str, Any], period: int) -> Tuple[float, float]:
    """Calculate current period and YTD budget from GSKBYY row."""
    _, a = _extract_bf_and_months(row)
    p = max(1, min(12, int(period)))
    cur_b = round(a[p], 2)
    ytd_b = round(sum(a[1 : p + 1]), 2)
    return (cur_b, ytd_b)


def split_dr_cr(val: float) -> Tuple[float, float]:
    """Split signed amount into (debit, credit)."""
    v = round(float(val or 0.0), 2)
    if v > 0:
        return (v, 0.0)
    if v < 0:
        return (0.0, round(abs(v), 2))
    return (0.0, 0.0)


def calc_variance_pct(budget: float, actual: float) -> float:
    """Variance % = ((budget - actual) * 100.0 / budget) when budget != 0 else 0.0."""
    b = float(budget or 0.0)
    if abs(b) < 1e-9:
        return 0.0
    return round(((b - float(actual or 0.0)) * 100.0) / b, 2)


def get_company_info(db: Session, company_code: Optional[str]) -> Dict[str, str]:
    cmp = (company_code or "").strip()
    if not cmp:
        return {"code": "", "thai_name": "ทุกบริษัท", "eng_name": "All Companies", "display_name": "ทุกบริษัท"}
    row = db.execute(
        text(
            """
            SELECT TRIM(COALESCE("CMPORG", '')) AS code,
                   TRIM(COALESCE("TNMORG", '')) AS thai_name,
                   TRIM(COALESCE("ENMORG", '')) AS eng_name
            FROM iszdta."GSKORG"
            WHERE TRIM(COALESCE("CMPORG", '')) = :cmp
              AND COALESCE(TRIM("DIVORG"), '') = ''
              AND COALESCE(TRIM("DEPORG"), '') = ''
              AND COALESCE(TRIM("SECORG"), '') = ''
            LIMIT 1
            """
        ),
        {"cmp": cmp},
    ).mappings().fetchone()
    if row:
        tnm = row["thai_name"] or ""
        enm = row["eng_name"] or ""
        return {
            "code": cmp,
            "thai_name": tnm,
            "eng_name": enm,
            "display_name": tnm or enm or f"บริษัท {cmp}",
        }
    return {"code": cmp, "thai_name": f"บริษัท {cmp}", "eng_name": f"Company {cmp}", "display_name": f"บริษัท {cmp}"}


def load_account_map(db: Session, company_code: str) -> Dict[str, Dict[str, str]]:
    """Map compact account code (e.g. '050100') to account metadata from GSKAC1."""
    rows = db.execute(
        text(
            """
            SELECT
                COALESCE(NULLIF(TRIM("STSAC1"), ''), 'A') AS status,
                TRIM(COALESCE("AGPAC1", '')) AS agp,
                TRIM(COALESCE("ASGAC1", '')) AS asg,
                TRIM(COALESCE("ATPAC1", '')) AS atp,
                TRIM(COALESCE("ARNAC1", '')) AS arn,
                TRIM(COALESCE("TNMAC1", '')) AS thai_name,
                TRIM(COALESCE("ENMAC1", '')) AS eng_name,
                TRIM(COALESCE("ACTAC1", 'R')) AS act_code,
                TRIM(COALESCE("STTAC1", 'B')) AS stt_code
            FROM iszdta."GSKAC1"
            WHERE TRIM(COALESCE("CMPAC1", '')) = :cmp
            """
        ),
        {"cmp": (company_code or "99").strip()},
    ).mappings().fetchall()
    result: Dict[str, Dict[str, str]] = {}
    for r in rows:
        compact = make_compact_account_code(r["agp"], r["asg"], r["atp"], r["arn"])
        full = make_full_account_code(r["agp"], r["asg"], r["atp"], r["arn"])
        entry = {
            "account_code": full,
            "compact_code": compact,
            "thai_name": r["thai_name"] or "",
            "eng_name": r["eng_name"] or "",
            "act_code": r["act_code"] or "R",
            "stt_code": r["stt_code"] or "B",
            "status": normalize_status(r["status"]),
        }
        result[compact] = entry
        if full:
            result[full] = entry
    return result


def load_doc_code_map(db: Session) -> Dict[str, Dict[str, str]]:
    """Map BIKCDE ('DC') document codes to Thai/English names."""
    rows = db.execute(
        text(
            """
            SELECT
                TRIM(COALESCE("CNOCDE", '')) AS code,
                TRIM(COALESCE("TNMCDE", '')) AS thai_name,
                TRIM(COALESCE("ENMCDE", '')) AS eng_name,
                TRIM(COALESCE("ABBCDE", '')) AS abbr
            FROM iszdta."BIKCDE"
            WHERE TRIM(COALESCE("CIDCDE", '')) = 'DC'
              AND TRIM(COALESCE("CNOCDE", '')) != ''
            """
        )
    ).mappings().fetchall()
    return {
        r["code"]: {
            "thai_name": r["thai_name"] or "",
            "eng_name": r["eng_name"] or "",
            "abbr": r["abbr"] or "",
        }
        for r in rows
    }


def load_org_prefix_map(db: Session, company_code: str) -> Dict[str, Dict[str, str]]:
    """Map org codes (branch '00', prefix '0001' / '000102') to Thai/English names."""
    rows = db.execute(
        text(
            """
            SELECT
                COALESCE(TRIM("DIVORG"), '') AS div_code,
                COALESCE(TRIM("DEPORG"), '') AS dep_code,
                COALESCE(TRIM("SECORG"), '') AS sec_code,
                TRIM(COALESCE("TNMORG", '')) AS thai_name,
                TRIM(COALESCE("ENMORG", '')) AS eng_name
            FROM iszdta."GSKORG"
            WHERE TRIM(COALESCE("CMPORG", '')) = :cmp
            """
        ),
        {"cmp": (company_code or "99").strip()},
    ).mappings().fetchall()
    result: Dict[str, Dict[str, str]] = {}
    for r in rows:
        key = f"{r['div_code']}{r['dep_code']}{r['sec_code']}"
        if key:
            result[key] = {"thai_name": r["thai_name"] or "", "eng_name": r["eng_name"] or ""}
    return result


def load_budget_map(db: Session, company_code: str, year2: int) -> Dict[Tuple[str, str], Dict[str, Any]]:
    """Load GSKBYY rows keyed by (compact_account, normalized_prefix)."""
    rows = db.execute(
        text(
            """
            SELECT
                TRIM(COALESCE("AGPBYY", '')) AS agp,
                TRIM(COALESCE("ASGBYY", '')) AS asg,
                TRIM(COALESCE("ATPBYY", '')) AS atp,
                TRIM(COALESCE("ARNBYY", '')) AS arn,
                REPLACE(TRIM(COALESCE("PFXBYY", '')), '-', '') AS pfx,
                COALESCE("A01BYY", 0) AS "A01BYY", COALESCE("A02BYY", 0) AS "A02BYY",
                COALESCE("A03BYY", 0) AS "A03BYY", COALESCE("A04BYY", 0) AS "A04BYY",
                COALESCE("A05BYY", 0) AS "A05BYY", COALESCE("A06BYY", 0) AS "A06BYY",
                COALESCE("A07BYY", 0) AS "A07BYY", COALESCE("A08BYY", 0) AS "A08BYY",
                COALESCE("A09BYY", 0) AS "A09BYY", COALESCE("A10BYY", 0) AS "A10BYY",
                COALESCE("A11BYY", 0) AS "A11BYY", COALESCE("A12BYY", 0) AS "A12BYY"
            FROM iszdta."GSKBYY"
            WHERE TRIM(COALESCE("CMPBYY", '')) = :cmp
              AND "YARBYY" = :yr
              AND COALESCE(NULLIF(TRIM("STSBYY"), ''), 'A') != 'I'
            """
        ),
        {"cmp": company_code.strip(), "yr": year2},
    ).mappings().fetchall()
    bmap: Dict[Tuple[str, str], Dict[str, Any]] = {}
    for r in rows:
        compact = make_compact_account_code(r["agp"], r["asg"], r["atp"], r["arn"])
        bmap[(compact, r["pfx"])] = dict(r)
    return bmap


def get_reports_meta(db: Session, company_code: str = "99") -> Dict[str, Any]:
    """Return dynamic metadata for all GL report filter bars."""
    cmp = (company_code or "99").strip()
    companies = list_companies(db)["items"]

    brn_order = ebcdic_order_expr('"DIVORG"')
    brn_rows = db.execute(
        text(
            f"""
            SELECT TRIM(COALESCE("DIVORG", '')) AS code,
                   TRIM(COALESCE("TNMORG", '')) AS thai_name,
                   TRIM(COALESCE("ENMORG", '')) AS eng_name
            FROM iszdta."GSKORG"
            WHERE TRIM(COALESCE("CMPORG", '')) = :cmp
              AND COALESCE(TRIM("DIVORG"), '') != ''
              AND COALESCE(TRIM("DEPORG"), '') = ''
              AND COALESCE(TRIM("SECORG"), '') = ''
            ORDER BY {brn_order}
            """
        ),
        {"cmp": cmp},
    ).mappings().fetchall()
    branches = [
        {"code": r["code"], "thai_name": r["thai_name"], "eng_name": r["eng_name"], "name": r["thai_name"] or r["eng_name"] or r["code"]}
        for r in brn_rows
    ]

    pfx_order = ", ".join(
        [
            ebcdic_order_expr('"DIVORG"'),
            ebcdic_order_expr('"DEPORG"'),
            ebcdic_order_expr('"SECORG"'),
        ]
    )
    pfx_rows = db.execute(
        text(
            f"""
            SELECT COALESCE(TRIM("DIVORG"), '') AS div_code,
                   COALESCE(TRIM("DEPORG"), '') AS dep_code,
                   COALESCE(TRIM("SECORG"), '') AS sec_code,
                   TRIM(COALESCE("TNMORG", '')) AS thai_name,
                   TRIM(COALESCE("ENMORG", '')) AS eng_name
            FROM iszdta."GSKORG"
            WHERE TRIM(COALESCE("CMPORG", '')) = :cmp
              AND COALESCE(TRIM("DIVORG"), '') != ''
              AND COALESCE(TRIM("DEPORG"), '') != ''
            ORDER BY {pfx_order}
            """
        ),
        {"cmp": cmp},
    ).mappings().fetchall()
    prefixes: List[Dict[str, str]] = []
    dept_map: Dict[str, str] = {}
    seen_pfx = set()
    for r in pfx_rows:
        raw = f"{r['div_code']}{r['dep_code']}{r['sec_code']}"
        if raw not in seen_pfx:
            seen_pfx.add(raw)
            prefixes.append(
                {
                    "code": raw,
                    "formatted_code": format_prefix_display(raw),
                    "div_code": r["div_code"],
                    "dep_code": r["dep_code"],
                    "sec_code": r["sec_code"],
                    "thai_name": r["thai_name"],
                    "eng_name": r["eng_name"],
                    "name": r["thai_name"] or r["eng_name"] or raw,
                }
            )
        dep = r["dep_code"]
        if dep and dep not in dept_map:
            dept_map[dep] = r["thai_name"] or r["eng_name"] or f"แผนก {dep}"

    departments = sorted(
        [{"code": k, "name": v} for k, v in dept_map.items()],
        key=lambda x: (1 if x["code"] and x["code"][0].isdigit() else 0, x["code"].zfill(10) if x["code"].isdigit() else x["code"]),
    )

    dc_order = ebcdic_order_expr('"CNOCDE"')
    dc_rows = db.execute(
        text(
            f"""
            SELECT TRIM(COALESCE("CNOCDE", '')) AS code,
                   TRIM(COALESCE("TNMCDE", '')) AS thai_name,
                   TRIM(COALESCE("ENMCDE", '')) AS eng_name,
                   TRIM(COALESCE("ABBCDE", '')) AS abbr
            FROM iszdta."BIKCDE"
            WHERE TRIM(COALESCE("CIDCDE", '')) = 'DC'
              AND TRIM(COALESCE("CNOCDE", '')) != ''
            ORDER BY {dc_order}
            """
        )
    ).mappings().fetchall()
    doc_codes = [
        {"code": r["code"], "thai_name": r["thai_name"], "eng_name": r["eng_name"], "abbr": r["abbr"], "name": r["thai_name"] or r["eng_name"] or r["code"]}
        for r in dc_rows
    ]

    years = lookup_years(db, cmp)["years"]

    dte_rows = db.execute(
        text(
            """
            SELECT "YARDTE" AS yr, TRIM(COALESCE("SEDDTE", '')) AS sed,
                   "D01DTE","D02DTE","D03DTE","D04DTE","D05DTE","D06DTE",
                   "D07DTE","D08DTE","D09DTE","D10DTE","D11DTE","D12DTE"
            FROM iszdta."GSKDTE"
            WHERE TRIM(COALESCE("CMPDTE", '')) = :cmp
            ORDER BY "YARDTE" DESC, "SEDDTE" ASC
            """
        ),
        {"cmp": cmp},
    ).mappings().fetchall()
    by_year: Dict[int, Dict[str, Any]] = {}
    for r in dte_rows:
        yr = int(r["yr"] or 0)
        sed = (r["sed"] or "").upper()
        if yr not in by_year:
            by_year[yr] = {"year": yr, "periods": {m: {"period": m, "start_date": "", "end_date": "", "start_date_raw": 0, "end_date_raw": 0} for m in range(1, 13)}}
        for m in range(1, 13):
            raw_d = int(r.get(f"D{m:02d}DTE") or 0)
            if sed == "S":
                by_year[yr]["periods"][m]["start_date_raw"] = raw_d
                by_year[yr]["periods"][m]["start_date"] = yymmdd_to_ddmmyy(raw_d)
            elif sed == "E":
                by_year[yr]["periods"][m]["end_date_raw"] = raw_d
                by_year[yr]["periods"][m]["end_date"] = yymmdd_to_ddmmyy(raw_d)
    fiscal_dates = [
        {"year": yr, "periods": [data["periods"][m] for m in range(1, 13)]}
        for yr, data in sorted(by_year.items(), reverse=True)
    ]

    return {
        "company_code": cmp,
        "companies": companies,
        "branches": branches,
        "prefixes": prefixes,
        "departments": departments,
        "doc_codes": doc_codes,
        "years": years,
        "fiscal_dates": fiscal_dates,
    }


def build_report_response(
    report_code: str,
    title: str,
    company_code: str,
    company_name: str,
    subtitle: str,
    items: List[Dict[str, Any]],
    summary: Optional[Dict[str, Any]] = None,
    extra: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Unified report response envelope for all 23 GL reports."""
    sum_obj: Dict[str, Any] = {"total_debit": 0.0, "total_credit": 0.0}
    if summary:
        sum_obj.update(summary)
    resp: Dict[str, Any] = {
        "report_code": report_code,
        "title": title,
        "company_code": company_code,
        "company_name": company_name,
        "subtitle": subtitle,
        "total": len(items),
        "summary": sum_obj,
        "items": items,
    }
    if extra:
        resp.update(extra)
    return resp
