"""
GLM210 Daily Journal Voucher Service (บันทึกการลงบัญชีประจำวัน)
Strict PostgreSQL schema `iszdta`:
  - Core dual-write: GSKGT1 (Daily) + GSKGMM (Monthly Master)
  - Strict BIKNB1 monthly running number (FOR UPDATE — NEVER SELECT MAX+1)
  - Lock-date control: BIKCDE (FMTCDE='1', CIDCDE='DA', CNOCDE='409', VA1CDE DDMMYY)
  - Allocation split: GSKDTB
  - Template F10: GSKMDL
  - Sub-ledger links (LINK# 1..6): BIKPV1, BIKSV1, BIKAS1/2, BIKPV2 + BIKNB1 (W01/W03/W53)
"""
from datetime import date, datetime
from typing import Any, Dict, List, Optional, Tuple
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.gl.gl_common import (
    company_exists,
    ddmmyy_to_yymmdd,
    ebcdic_order_expr,
    get_account_row,
    list_companies,
    load_prefix_name_map,
    lookup_years,
    make_compact_account_code,
    make_full_account_code,
    normalize_prefix,
    normalize_status,
    normalize_year2,
    org_unit_exists,
    parse_account_parts,
    split_prefix,
    status_text,
    yymmdd_to_ddmmyy,
)

BRANCH_SUFFIX_PREFIXES = ("A", "C", "P", "R", "T")


def format_doc_no(doc_no: Any) -> str:
    if doc_no is None:
        return ""
    try:
        iv = int(doc_no)
    except (TypeError, ValueError):
        return str(doc_no).strip()
    return str(iv).zfill(6) if iv > 0 else ""


def parse_flexible_yymmdd(raw: Optional[Any], field_label: str = "วันที่") -> int:
    """Accept DD/MM/YY, DD/MM/YYYY, YYYY-MM-DD, or 6-digit YYMMDD numeric/string."""
    if raw is None:
        return 0
    if isinstance(raw, int):
        if raw <= 0:
            return 0
        s = str(raw).zfill(6)
        if len(s) == 6:
            yy, mm, dd = int(s[0:2]), int(s[2:4]), int(s[4:6])
            try:
                date(2000 + yy, mm, dd)
                return raw
            except ValueError:
                raise HTTPException(status_code=400, detail=f"{field_label}ไม่ถูกต้องตามปฏิทิน")
        raise HTTPException(status_code=400, detail=f"{field_label}ไม่ถูกต้อง")
    s = str(raw).strip()
    if not s:
        return 0
    if "/" in s:
        return ddmmyy_to_yymmdd(s, field_label)
    if "-" in s:
        parts = s.split("-")
        if len(parts) == 3 and len(parts[0]) == 4:
            try:
                yyyy, mm, dd = int(parts[0]), int(parts[1]), int(parts[2])
                if yyyy > 2400:
                    yyyy -= 543
                date(yyyy, mm, dd)
                return (yyyy % 100) * 10000 + mm * 100 + dd
            except ValueError:
                raise HTTPException(status_code=400, detail=f"{field_label}ไม่ถูกต้องตามปฏิทิน")
        return ddmmyy_to_yymmdd(s, field_label)
    if s.isdigit() and len(s) in (5, 6):
        z = s.zfill(6)
        yy, mm, dd = int(z[0:2]), int(z[2:4]), int(z[4:6])
        try:
            date(2000 + yy, mm, dd)
            return int(z)
        except ValueError:
            raise HTTPException(status_code=400, detail=f"{field_label}ไม่ถูกต้องตามปฏิทิน")
    raise HTTPException(
        status_code=400,
        detail=f"{field_label}ไม่ถูกต้อง กรุณาระบุรูปแบบ วัน/เดือน/ปี (เช่น 01/01/26)",
    )


def get_lock_date_info(db: Session) -> Tuple[str, int]:
    """Read lock date from BIKCDE (FMTCDE='1', CIDCDE='DA', CNOCDE='409', VA1CDE DDMMYY)."""
    val = db.execute(
        text(
            """
            SELECT "VA1CDE"
            FROM iszdta."BIKCDE"
            WHERE TRIM(COALESCE("FMTCDE", '')) = '1'
              AND TRIM(COALESCE("CIDCDE", '')) = 'DA'
              AND TRIM(COALESCE("CNOCDE", '')) = '409'
            LIMIT 1
            """
        )
    ).scalar()
    if val is None:
        return ("", 0)
    try:
        iv = int(val)
    except (TypeError, ValueError):
        return ("", 0)
    if iv <= 0:
        return ("", 0)
    s = str(iv).zfill(6)
    dd, mm, yy = int(s[0:2]), int(s[2:4]), int(s[4:6])
    try:
        date(2000 + yy, mm, dd)
    except ValueError:
        return ("", 0)
    return (f"{dd:02d}/{mm:02d}/{yy:02d}", yy * 10000 + mm * 100 + dd)


def list_branches_for_company(db: Session, company_code: str) -> List[Dict[str, Any]]:
    cmp = (company_code or "99").strip() or "99"
    order_sql = ebcdic_order_expr('"DIVORG"')
    rows = db.execute(
        text(
            f"""
            SELECT
                COALESCE(NULLIF(TRIM("STSORG"), ''), 'A') AS status,
                TRIM(COALESCE("DIVORG", '')) AS code,
                TRIM(COALESCE("TNMORG", '')) AS thai_name,
                TRIM(COALESCE("ENMORG", '')) AS eng_name
            FROM iszdta."GSKORG"
            WHERE TRIM(COALESCE("CMPORG", '')) = :cmp
              AND COALESCE(TRIM("DIVORG"), '') != ''
              AND COALESCE(TRIM("DEPORG"), '') = ''
              AND COALESCE(TRIM("SECORG"), '') = ''
            ORDER BY {order_sql}
            """
        ),
        {"cmp": cmp},
    ).mappings().fetchall()
    bn_rows = db.execute(
        text(
            """
            SELECT TRIM(COALESCE("CNOCDE", '')) AS cno,
                   TRIM(COALESCE("TNMCDE", '')) AS tnm
            FROM iszdta."BIKCDE"
            WHERE TRIM(COALESCE("FMTCDE", '')) = '1'
              AND TRIM(COALESCE("CIDCDE", '')) = 'BN'
              AND TRIM(COALESCE("CNOCDE", '')) LIKE :pfx
            """
        ),
        {"pfx": f"{cmp}%"},
    ).mappings().fetchall()
    bn_map = {r["cno"][len(cmp):]: r["tnm"] for r in bn_rows if len(r["cno"]) >= len(cmp) + 2}
    items = []
    for r in rows:
        st = normalize_status(r["status"])
        code = r["code"]
        tnm = bn_map.get(code) or r["thai_name"] or ""
        enm = r["eng_name"] or ""
        items.append(
            {
                "code": code,
                "thai_name": tnm,
                "eng_name": enm,
                "name": tnm or enm or code,
                "status": st,
                "status_text": status_text(st),
            }
        )
    return items


def list_doc_codes(db: Session) -> List[Dict[str, Any]]:
    order_sql = ebcdic_order_expr('"CNOCDE"')
    rows = db.execute(
        text(
            f"""
            SELECT
                COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') AS status,
                TRIM(COALESCE("CNOCDE", '')) AS code,
                TRIM(COALESCE("TNMCDE", '')) AS thai_name,
                TRIM(COALESCE("ENMCDE", '')) AS eng_name,
                TRIM(COALESCE("ABBCDE", '')) AS short_name
            FROM iszdta."BIKCDE"
            WHERE TRIM(COALESCE("FMTCDE", '')) = '1'
              AND TRIM(COALESCE("CIDCDE", '')) = 'DC'
              AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') != 'I'
            ORDER BY {order_sql}
            """
        )
    ).mappings().fetchall()
    items = []
    for r in rows:
        st = normalize_status(r["status"])
        tnm = r["thai_name"] or ""
        enm = r["eng_name"] or ""
        items.append(
            {
                "code": r["code"],
                "thai_name": tnm,
                "eng_name": enm,
                "name": tnm or enm or r["code"],
                "short_name": r["short_name"] or "",
                "status": st,
                "status_text": status_text(st),
            }
        )
    return items


def load_doc_name_map(db: Session) -> Dict[str, str]:
    rows = db.execute(
        text(
            """
            SELECT TRIM(COALESCE("CNOCDE", '')) AS code,
                   TRIM(COALESCE("TNMCDE", '')) AS tnm,
                   TRIM(COALESCE("ENMCDE", '')) AS enm
            FROM iszdta."BIKCDE"
            WHERE TRIM(COALESCE("FMTCDE", '')) = '1'
              AND TRIM(COALESCE("CIDCDE", '')) = 'DC'
            """
        )
    ).mappings().fetchall()
    return {r["code"]: (r["tnm"] or r["enm"] or r["code"]) for r in rows if r["code"]}


def get_glm210_meta(db: Session, company_code: str = "99") -> Dict[str, Any]:
    cmp = (company_code or "99").strip() or "99"
    lock_dmy, lock_yymmdd = get_lock_date_info(db)
    years_data = lookup_years(db, cmp)
    # Also include years present in GSKGT1 / GSKGMM
    extra_yrs = db.execute(
        text(
            """
            SELECT DISTINCT CAST(yr AS INTEGER) FROM (
                SELECT "YARGT1" AS yr FROM iszdta."GSKGT1" WHERE "YARGT1" IS NOT NULL AND "YARGT1" > 0
                UNION
                SELECT "YARGMM" AS yr FROM iszdta."GSKGMM" WHERE "YARGMM" IS NOT NULL AND "YARGMM" > 0
            ) sub
            """
        )
    ).fetchall()
    year_set = set(years_data.get("years", []))
    for r in extra_yrs:
        if r[0] is not None and int(r[0]) > 0:
            year_set.add(int(r[0]) % 100)
    return {
        "companies": list_companies(db)["items"],
        "branches": list_branches_for_company(db, cmp),
        "doc_codes": list_doc_codes(db),
        "lock_date_dmy": lock_dmy,
        "lock_date_yymmdd": lock_yymmdd,
        "years": sorted(year_set, reverse=True),
    }


def allocate_biknb1(
    db: Session,
    year2: int,
    company_code: str,
    branch_code: str,
    doc_code: str,
    period: int,
) -> int:
    """
    STRICT BIKNB1 monthly running number allocator (NEVER SELECT MAX+1).
    Locks row FOR UPDATE, increments N{period:02d}NB1 (base period*10000+1 if 0/missing),
    and updates inside the caller's active transaction.
    """
    if period < 1 or period > 12:
        raise HTTPException(status_code=400, detail="งวดบัญชีต้องอยู่ระหว่าง 1 ถึง 12")
    col = f'"N{period:02d}NB1"'
    params = {
        "yar": year2,
        "cmp": company_code.strip(),
        "brn": branch_code.strip(),
        "dcd": doc_code.strip().upper(),
    }
    row = db.execute(
        text(
            f"""
            SELECT {col}
            FROM iszdta."BIKNB1"
            WHERE "YARNB1" = :yar
              AND TRIM(COALESCE("CMPNB1", '')) = :cmp
              AND TRIM(COALESCE("BRNNB1", '')) = :brn
              AND TRIM(COALESCE("DCDNB1", '')) = :dcd
            FOR UPDATE
            """
        ),
        params,
    ).fetchone()

    base_first = period * 10000 + 1
    if row is not None:
        cur_val = int(row[0] or 0)
        next_no = (cur_val + 1) if cur_val > 0 else base_first
        db.execute(
            text(
                f"""
                UPDATE iszdta."BIKNB1"
                SET {col} = :next_no
                WHERE "YARNB1" = :yar
                  AND TRIM(COALESCE("CMPNB1", '')) = :cmp
                  AND TRIM(COALESCE("BRNNB1", '')) = :brn
                  AND TRIM(COALESCE("DCDNB1", '')) = :dcd
                """
            ),
            {**params, "next_no": next_no},
        )
        return next_no

    # Row missing -> insert fresh BIKNB1 row with standard monthly seeds (MM*10000)
    cols_list = [
        '"STSNB1"', '"CMPNB1"', '"BRNNB1"', '"DCDNB1"', '"YARNB1"',
    ] + [f'"N{m:02d}NB1"' for m in range(1, 13)]
    vals_map: Dict[str, Any] = {
        "sts": "A",
        "cmp": params["cmp"],
        "brn": params["brn"],
        "dcd": params["dcd"],
        "yar": year2,
    }
    val_placeholders = [":sts", ":cmp", ":brn", ":dcd", ":yar"]
    for m in range(1, 13):
        key = f"n{m:02d}"
        vals_map[key] = base_first if m == period else m * 10000
        val_placeholders.append(f":{key}")

    db.execute(
        text(
            f"""
            INSERT INTO iszdta."BIKNB1" ({", ".join(cols_list)})
            VALUES ({", ".join(val_placeholders)})
            """
        ),
        vals_map,
    )
    return base_first


def get_glm210_template(
    db: Session,
    company_code: str = "99",
    branch_code: str = "00",
    dept_code: Optional[str] = None,
    doc_code: Optional[str] = None,
) -> Dict[str, Any]:
    cmp = (company_code or "99").strip() or "99"
    brn = (branch_code or "00").strip() or "00"
    conds = [
        'COALESCE(NULLIF(TRIM("STSMDL"), \'\'), \'A\') != \'I\'',
        'TRIM(COALESCE("CMPMDL", \'\')) = :cmp',
        'TRIM(COALESCE("BRNMDL", \'\')) = :brn',
    ]
    params: Dict[str, Any] = {"cmp": cmp, "brn": brn}
    if dept_code and dept_code.strip():
        conds.append('TRIM(COALESCE("DEPMDL", \'\')) = :dep')
        params["dep"] = dept_code.strip()
    if doc_code and doc_code.strip():
        conds.append('TRIM(COALESCE("DCDMDL", \'\')) = :dcd')
        params["dcd"] = doc_code.strip().upper()

    rows = db.execute(
        text(
            f"""
            SELECT
                m."SEQMDL" AS seq_no,
                TRIM(COALESCE(m."PFXMDL", '')) AS prefix_code,
                TRIM(COALESCE(m."AGPMDL", '')) AS agp,
                TRIM(COALESCE(m."ASGMDL", '')) AS asg,
                TRIM(COALESCE(m."ATPMDL", '')) AS atp,
                TRIM(COALESCE(m."ARNMDL", '')) AS arn,
                TRIM(COALESCE(m."NARMDL", '')) AS narration,
                TRIM(COALESCE(a."TNMAC1", '')) AS thai_name,
                TRIM(COALESCE(a."ENMAC1", '')) AS eng_name
            FROM iszdta."GSKMDL" m
            LEFT JOIN iszdta."GSKAC1" a
                ON TRIM(COALESCE(m."CMPMDL", '')) = TRIM(COALESCE(a."CMPAC1", ''))
               AND TRIM(COALESCE(m."AGPMDL", '')) = TRIM(COALESCE(a."AGPAC1", ''))
               AND TRIM(COALESCE(m."ASGMDL", '')) = TRIM(COALESCE(a."ASGAC1", ''))
               AND TRIM(COALESCE(m."ATPMDL", '')) = TRIM(COALESCE(a."ATPAC1", ''))
               AND TRIM(COALESCE(m."ARNMDL", '')) = TRIM(COALESCE(a."ARNAC1", ''))
            WHERE {" AND ".join(conds)}
            ORDER BY m."SEQMDL" ASC
            """
        ),
        params,
    ).mappings().fetchall()
    pfx_map = load_prefix_name_map(db, cmp)
    items = []
    for idx, r in enumerate(rows, start=1):
        pfx = normalize_prefix(r["prefix_code"])
        compact = make_compact_account_code(r["agp"], r["asg"], r["atp"], r["arn"])
        full_acc = make_full_account_code(r["agp"], r["asg"], r["atp"], r["arn"])
        items.append(
            {
                "seq_no": int(r["seq_no"] or idx),
                "prefix_code": pfx,
                "prefix_name": pfx_map.get(pfx, ""),
                "account_code": compact,
                "full_account_code": full_acc,
                "account_name": r["thai_name"] or r["eng_name"] or full_acc,
                "narration": r["narration"] or "",
            }
        )
    return {"total": len(items), "items": items}


def list_glm210_vouchers(
    db: Session,
    company_code: Optional[str] = "99",
    branch_code: Optional[str] = None,
    doc_code: Optional[str] = None,
    year: Optional[int] = None,
    period: Optional[int] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    status: Optional[str] = None,
    action_mode: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = 500,
    offset: int = 0,
) -> Dict[str, Any]:
    """
    1 document = 1 row (GROUP BY YAR, CMP, BRN, DCD, DNO) across GSKGT1 UNION GSKGMM
    so BOTH daily editable vouchers and locked/posted vouchers are visible.
    """
    lock_dmy, lock_yymmdd = get_lock_date_info(db)
    doc_name_map = load_doc_name_map(db)

    base_conds_gt1 = ['COALESCE(TRIM("DCDGT1"), \'\') != \'\'']
    base_conds_gmm = ['COALESCE(TRIM("DCDGMM"), \'\') != \'\'']
    params: Dict[str, Any] = {}

    if company_code and company_code.strip() and company_code.strip().upper() != "ALL":
        cmp = company_code.strip()
        base_conds_gt1.append('TRIM(COALESCE("CMPGT1", \'\')) = :cmp')
        base_conds_gmm.append('TRIM(COALESCE("CMPGMM", \'\')) = :cmp')
        params["cmp"] = cmp

    if branch_code and branch_code.strip() and branch_code.strip().upper() != "ALL":
        brn = branch_code.strip()
        base_conds_gt1.append('TRIM(COALESCE("BRNGT1", \'\')) = :brn')
        base_conds_gmm.append('TRIM(COALESCE("BRNGMM", \'\')) = :brn')
        params["brn"] = brn

    if doc_code and doc_code.strip() and doc_code.strip().upper() != "ALL":
        dcd = doc_code.strip().upper()
        base_conds_gt1.append('TRIM(COALESCE("DCDGT1", \'\')) = :dcd')
        base_conds_gmm.append('TRIM(COALESCE("DCDGMM", \'\')) = :dcd')
        params["dcd"] = dcd

    if year is not None and str(year).strip() != "":
        yr2 = normalize_year2(year)
        base_conds_gt1.append('"YARGT1" = :yr')
        base_conds_gmm.append('"YARGMM" = :yr')
        params["yr"] = yr2

    if period is not None and period > 0:
        base_conds_gt1.append('"PRDGT1" = :prd')
        base_conds_gmm.append('"PRDGMM" = :prd')
        params["prd"] = int(period)

    if date_from and str(date_from).strip():
        df_int = parse_flexible_yymmdd(date_from, "วันที่เริ่มต้น")
        if df_int > 0:
            base_conds_gt1.append('"DDTGT1" >= :dfrom')
            base_conds_gmm.append('"DDTGMM" >= :dfrom')
            params["dfrom"] = df_int

    if date_to and str(date_to).strip():
        dt_int = parse_flexible_yymmdd(date_to, "วันที่สิ้นสุด")
        if dt_int > 0:
            base_conds_gt1.append('"DDTGT1" <= :dto')
            base_conds_gmm.append('"DDTGMM" <= :dto')
            params["dto"] = dt_int

    sql = text(
        f"""
        WITH gt1_docs AS (
            SELECT
                CAST(COALESCE("YARGT1", 0) AS INTEGER) AS year,
                TRIM(COALESCE("CMPGT1", '')) AS company_code,
                TRIM(COALESCE("BRNGT1", '')) AS branch_code,
                TRIM(COALESCE("DCDGT1", '')) AS doc_code,
                CAST(COALESCE("DNOGT1", 0) AS INTEGER) AS doc_no,
                MAX(CAST(COALESCE("PRDGT1", 0) AS INTEGER)) AS period,
                MAX(CAST(COALESCE("DDTGT1", 0) AS INTEGER)) AS doc_date,
                MAX(CAST(COALESCE("BNOGT1", 0) AS INTEGER)) AS batch_no,
                MAX(COALESCE("BATGT1", 0)) AS batch_amount,
                MAX(CASE WHEN COALESCE(NULLIF(TRIM("STSGT1"), ''), 'A') != 'I' THEN 1 ELSE 0 END) AS has_active,
                COALESCE(SUM(CASE WHEN COALESCE(NULLIF(TRIM("STSGT1"), ''), 'A') != 'I' AND TRIM(COALESCE("DCRGT1", '')) = 'D' THEN COALESCE("AMTGT1", 0) ELSE 0 END), 0) AS active_dr,
                COALESCE(SUM(CASE WHEN COALESCE(NULLIF(TRIM("STSGT1"), ''), 'A') != 'I' AND TRIM(COALESCE("DCRGT1", '')) = 'C' THEN COALESCE("AMTGT1", 0) ELSE 0 END), 0) AS active_cr,
                COALESCE(SUM(CASE WHEN TRIM(COALESCE("DCRGT1", '')) = 'D' THEN COALESCE("AMTGT1", 0) ELSE 0 END), 0) AS all_dr,
                COALESCE(SUM(CASE WHEN TRIM(COALESCE("DCRGT1", '')) = 'C' THEN COALESCE("AMTGT1", 0) ELSE 0 END), 0) AS all_cr,
                COUNT(*) AS line_count,
                COALESCE(MAX(CASE WHEN "SEQGT1" = 1 THEN TRIM(COALESCE("NARGT1", '')) END), MAX(TRIM(COALESCE("NARGT1", ''))), '') AS narration,
                COALESCE(MAX(NULLIF(TRIM(COALESCE("RVCGT1", '')), '')), '') AS ref_code,
                STRING_AGG(DISTINCT TRIM(COALESCE("NARGT1", '')), ' ') AS all_nar,
                STRING_AGG(DISTINCT TRIM(COALESCE("CHQGT1", '')), ' ') AS all_chq,
                TRUE AS in_daily_file
            FROM iszdta."GSKGT1"
            WHERE {" AND ".join(base_conds_gt1)}
            GROUP BY "YARGT1", TRIM(COALESCE("CMPGT1", '')), TRIM(COALESCE("BRNGT1", '')),
                     TRIM(COALESCE("DCDGT1", '')), "DNOGT1"
        ),
        gmm_docs AS (
            SELECT
                CAST(COALESCE("YARGMM", 0) AS INTEGER) AS year,
                TRIM(COALESCE("CMPGMM", '')) AS company_code,
                TRIM(COALESCE("BRNGMM", '')) AS branch_code,
                TRIM(COALESCE("DCDGMM", '')) AS doc_code,
                CAST(COALESCE("DNOGMM", 0) AS INTEGER) AS doc_no,
                MAX(CAST(COALESCE("PRDGMM", 0) AS INTEGER)) AS period,
                MAX(CAST(COALESCE("DDTGMM", 0) AS INTEGER)) AS doc_date,
                MAX(CAST(COALESCE("BNOGMM", 0) AS INTEGER)) AS batch_no,
                MAX(COALESCE("BATGMM", 0)) AS batch_amount,
                MAX(CASE WHEN COALESCE(NULLIF(TRIM("STSGMM"), ''), 'A') != 'I' THEN 1 ELSE 0 END) AS has_active,
                COALESCE(SUM(CASE WHEN COALESCE(NULLIF(TRIM("STSGMM"), ''), 'A') != 'I' AND TRIM(COALESCE("DCRGMM", '')) = 'D' THEN COALESCE("AMTGMM", 0) ELSE 0 END), 0) AS active_dr,
                COALESCE(SUM(CASE WHEN COALESCE(NULLIF(TRIM("STSGMM"), ''), 'A') != 'I' AND TRIM(COALESCE("DCRGMM", '')) = 'C' THEN COALESCE("AMTGMM", 0) ELSE 0 END), 0) AS active_cr,
                COALESCE(SUM(CASE WHEN TRIM(COALESCE("DCRGMM", '')) = 'D' THEN COALESCE("AMTGMM", 0) ELSE 0 END), 0) AS all_dr,
                COALESCE(SUM(CASE WHEN TRIM(COALESCE("DCRGMM", '')) = 'C' THEN COALESCE("AMTGMM", 0) ELSE 0 END), 0) AS all_cr,
                COUNT(*) AS line_count,
                COALESCE(MAX(CASE WHEN "SEQGMM" = 1 THEN TRIM(COALESCE("NARGMM", '')) END), MAX(TRIM(COALESCE("NARGMM", ''))), '') AS narration,
                COALESCE(MAX(NULLIF(TRIM(COALESCE("RVCGMM", '')), '')), '') AS ref_code,
                STRING_AGG(DISTINCT TRIM(COALESCE("NARGMM", '')), ' ') AS all_nar,
                STRING_AGG(DISTINCT TRIM(COALESCE("CHQGMM", '')), ' ') AS all_chq,
                FALSE AS in_daily_file
            FROM iszdta."GSKGMM"
            WHERE {" AND ".join(base_conds_gmm)}
            GROUP BY "YARGMM", TRIM(COALESCE("CMPGMM", '')), TRIM(COALESCE("BRNGMM", '')),
                     TRIM(COALESCE("DCDGMM", '')), "DNOGMM"
        )
        SELECT * FROM gt1_docs
        UNION ALL
        SELECT g.* FROM gmm_docs g
        WHERE NOT EXISTS (
            SELECT 1 FROM gt1_docs d
            WHERE d.year = g.year
              AND d.company_code = g.company_code
              AND d.branch_code = g.branch_code
              AND d.doc_code = g.doc_code
              AND d.doc_no = g.doc_no
        )
        ORDER BY doc_date DESC, doc_code ASC, doc_no DESC
        """
    )

    rows = db.execute(sql, params).mappings().fetchall()

    st_filter = (status or "").strip().upper()
    act_filter = (action_mode or "").strip().upper()
    s_term = (search or "").strip().lower()

    filtered: List[Dict[str, Any]] = []
    sum_dr = 0.0
    sum_cr = 0.0

    for r in rows:
        st = "A" if int(r["has_active"] or 0) > 0 else "I"
        if st_filter in ("A", "I") and st != st_filter:
            continue
        doc_date = int(r["doc_date"] or 0)
        in_daily = bool(r["in_daily_file"])
        is_locked = bool(lock_yymmdd > 0 and doc_date <= lock_yymmdd)
        is_editable = (st == "A" and in_daily and not is_locked)
        if act_filter == "EDITABLE" and not is_editable:
            continue
        if act_filter == "VIEW_ONLY" and is_editable:
            continue

        dcd = r["doc_code"] or ""
        dno = int(r["doc_no"] or 0)
        dno_fmt = format_doc_no(dno)
        dname = doc_name_map.get(dcd, dcd)
        nar = r["narration"] or ""
        ref_c = r["ref_code"] or ""

        if s_term:
            haystack = " ".join(
                [
                    dcd,
                    dname,
                    str(dno),
                    dno_fmt,
                    f"{dcd}-{dno_fmt}",
                    f"{dcd}{dno_fmt}",
                    nar,
                    ref_c,
                    str(r["batch_no"] or ""),
                    r["all_nar"] or "",
                    r["all_chq"] or "",
                ]
            ).lower()
            if s_term not in haystack:
                continue

        dr_val = float(r["active_dr"] if st == "A" else r["all_dr"])
        cr_val = float(r["active_cr"] if st == "A" else r["all_cr"])
        sum_dr += dr_val
        sum_cr += cr_val

        filtered.append(
            {
                "status": st,
                "status_text": status_text(st),
                "company_code": r["company_code"],
                "branch_code": r["branch_code"],
                "year": int(r["year"] or 0),
                "period": int(r["period"] or 0),
                "doc_code": dcd,
                "doc_name": dname,
                "doc_no": dno,
                "doc_no_formatted": dno_fmt,
                "doc_date": doc_date,
                "doc_date_formatted": yymmdd_to_ddmmyy(doc_date),
                "batch_no": int(r["batch_no"] or 0),
                "batch_amount": round(float(r["batch_amount"] or 0), 2),
                "narration": nar,
                "ref_code": ref_c,
                "total_debit": round(dr_val, 2),
                "total_credit": round(cr_val, 2),
                "line_count": int(r["line_count"] or 0),
                "in_daily_file": in_daily,
                "is_locked_by_date": is_locked,
                "is_editable": is_editable,
                "is_cancellable": is_editable,
            }
        )

    total = len(filtered)
    sliced = filtered[offset : offset + limit]
    return {
        "total": total,
        "total_debit": round(sum_dr, 2),
        "total_credit": round(sum_cr, 2),
        "items": sliced,
    }


def _fetch_voucher_lines(
    db: Session,
    table_name: str,
    sfx: str,
    company_code: str,
    branch_code: str,
    doc_code: str,
    doc_no: int,
    year2: Optional[int] = None,
) -> List[Dict[str, Any]]:
    conds = [
        f'TRIM(COALESCE(g."CMP{sfx}", \'\')) = :cmp',
        f'TRIM(COALESCE(g."BRN{sfx}", \'\')) = :brn',
        f'TRIM(COALESCE(g."DCD{sfx}", \'\')) = :dcd',
        f'g."DNO{sfx}" = :dno',
    ]
    params: Dict[str, Any] = {
        "cmp": company_code.strip(),
        "brn": branch_code.strip(),
        "dcd": doc_code.strip().upper(),
        "dno": int(doc_no),
    }
    if year2 is not None:
        conds.append(f'g."YAR{sfx}" = :yr')
        params["yr"] = year2

    rows = db.execute(
        text(
            f"""
            SELECT
                COALESCE(NULLIF(TRIM(g."STS{sfx}"), ''), 'A') AS status,
                CAST(COALESCE(g."YAR{sfx}", 0) AS INTEGER) AS year,
                TRIM(COALESCE(g."CMP{sfx}", '')) AS company_code,
                TRIM(COALESCE(g."BRN{sfx}", '')) AS branch_code,
                CAST(COALESCE(g."PRD{sfx}", 0) AS INTEGER) AS period,
                TRIM(COALESCE(g."DCD{sfx}", '')) AS doc_code,
                CAST(COALESCE(g."DNO{sfx}", 0) AS INTEGER) AS doc_no,
                CAST(COALESCE(g."SEQ{sfx}", 0) AS INTEGER) AS seq_no,
                CAST(COALESCE(g."BNO{sfx}", 0) AS INTEGER) AS batch_no,
                COALESCE(g."BAT{sfx}", 0) AS batch_amount,
                CAST(COALESCE(g."DDT{sfx}", 0) AS INTEGER) AS doc_date,
                TRIM(COALESCE(g."NAR{sfx}", '')) AS narration,
                TRIM(COALESCE(g."RVC{sfx}", '')) AS ref_code,
                TRIM(COALESCE(g."RCD{sfx}", '')) AS ref_doc_code,
                TRIM(COALESCE(g."RNO{sfx}", '')) AS ref_doc_no,
                CAST(COALESCE(g."RSQ{sfx}", 0) AS INTEGER) AS ref_seq_no,
                CAST(COALESCE(g."RDT{sfx}", 0) AS INTEGER) AS ref_date,
                TRIM(COALESCE(g."PFX{sfx}", '')) AS prefix_code,
                TRIM(COALESCE(g."AGP{sfx}", '')) AS agp,
                TRIM(COALESCE(g."ASG{sfx}", '')) AS asg,
                TRIM(COALESCE(g."ATP{sfx}", '')) AS atp,
                TRIM(COALESCE(g."ARN{sfx}", '')) AS arn,
                TRIM(COALESCE(g."DCR{sfx}", '')) AS debit_credit,
                COALESCE(g."AMT{sfx}", 0) AS amount,
                TRIM(COALESCE(g."CHQ{sfx}", '')) AS cheque_no,
                TRIM(COALESCE(g."LNK{sfx}", 'N')) AS link_type,
                TRIM(COALESCE(g."VAT{sfx}", 'N')) AS vat_flag,
                TRIM(COALESCE(g."USR{sfx}", '')) AS user_id,
                TRIM(COALESCE(a."TNMAC1", '')) AS thai_name,
                TRIM(COALESCE(a."ENMAC1", '')) AS eng_name
            FROM iszdta."{table_name}" g
            LEFT JOIN iszdta."GSKAC1" a
                ON TRIM(COALESCE(g."CMP{sfx}", '')) = TRIM(COALESCE(a."CMPAC1", ''))
               AND TRIM(COALESCE(g."AGP{sfx}", '')) = TRIM(COALESCE(a."AGPAC1", ''))
               AND TRIM(COALESCE(g."ASG{sfx}", '')) = TRIM(COALESCE(a."ASGAC1", ''))
               AND TRIM(COALESCE(g."ATP{sfx}", '')) = TRIM(COALESCE(a."ATPAC1", ''))
               AND TRIM(COALESCE(g."ARN{sfx}", '')) = TRIM(COALESCE(a."ARNAC1", ''))
            WHERE {" AND ".join(conds)}
            ORDER BY g."YAR{sfx}" DESC, g."SEQ{sfx}" ASC
            """
        ),
        params,
    ).mappings().fetchall()
    if not rows:
        return []
    # If year2 wasn't provided, restrict to the latest year returned
    if year2 is None:
        latest_yr = rows[0]["year"]
        return [dict(r) for r in rows if r["year"] == latest_yr]
    return [dict(r) for r in rows]


def _load_sub_ledger_map(
    db: Session,
    year: int,
    cmp: str,
    brn: str,
    dcd: str,
    doc_no: int,
) -> Dict[int, Dict[str, Any]]:
    """Load saved sub-ledger details from BIKPV1, BIKSV1, BIKAS2, and BIKPV2 keyed by GL line seq_no."""
    out: Dict[int, Dict[str, Any]] = {}
    params = {"yr": year, "cmp": cmp, "brn": brn, "dcd": dcd, "dno": doc_no}

    pv1_rows = db.execute(
        text(
            """
            SELECT "RSEPV1", TRIM(COALESCE("VNOPV1", '')) AS partner_code,
                   TRIM(COALESCE("TNMPV1", '')) AS partner_name,
                   TRIM(COALESCE("RNOPV1", '')) AS tax_invoice_no,
                   "RDVPV1" AS ref_date,
                   COALESCE("AC1PV1", 0) AS base_amount,
                   COALESCE("VPCPV1", 7) AS vat_rate,
                   COALESCE("VAMPV1", 0) AS vat_amount
            FROM iszdta."BIKPV1"
            WHERE "YARPV1" = :yr
              AND TRIM(COALESCE("CMPPV1", '')) = :cmp
              AND TRIM(COALESCE("BRNPV1", '')) = :brn
              AND TRIM(COALESCE("RDCPV1", '')) = :dcd
              AND "RDNPV1" = :dno
            """
        ),
        params,
    ).mappings().all()
    for r in pv1_rows:
        seq = int(r["RSEPV1"] or 0)
        if seq > 0:
            out[seq] = {
                "link_type": "1",
                "partner_code": r["partner_code"] or "",
                "partner_name": r["partner_name"] or "",
                "tax_invoice_no": r["tax_invoice_no"] or "",
                "tax_invoice_date": yymmdd_to_ddmmyy(r["ref_date"]),
                "base_amount": round(float(r["base_amount"] or 0), 2),
                "vat_rate": float(r["vat_rate"] or 7),
                "vat_amount": round(float(r["vat_amount"] or 0), 2),
            }

    sv1_rows = db.execute(
        text(
            """
            SELECT "RSESV1", TRIM(COALESCE("CNOSV1", '')) AS partner_code,
                   TRIM(COALESCE("TNMSV1", '')) AS partner_name,
                   TRIM(COALESCE("RNOSV1", '')) AS tax_invoice_no,
                   "RDVSV1" AS ref_date,
                   COALESCE("AC1SV1", 0) AS base_amount,
                   COALESCE("VPCSV1", 7) AS vat_rate,
                   COALESCE("VAMSV1", 0) AS vat_amount
            FROM iszdta."BIKSV1"
            WHERE "YARSV1" = :yr
              AND TRIM(COALESCE("CMPSV1", '')) = :cmp
              AND TRIM(COALESCE("BRNSV1", '')) = :brn
              AND TRIM(COALESCE("RDCSV1", '')) = :dcd
              AND "RDNSV1" = :dno
            """
        ),
        params,
    ).mappings().all()
    for r in sv1_rows:
        seq = int(r["RSESV1"] or 0)
        if seq > 0:
            out[seq] = {
                "link_type": "2",
                "partner_code": r["partner_code"] or "",
                "partner_name": r["partner_name"] or "",
                "tax_invoice_no": r["tax_invoice_no"] or "",
                "tax_invoice_date": yymmdd_to_ddmmyy(r["ref_date"]),
                "base_amount": round(float(r["base_amount"] or 0), 2),
                "vat_rate": float(r["vat_rate"] or 7),
                "vat_amount": round(float(r["vat_amount"] or 0), 2),
            }

    as2_rows = db.execute(
        text(
            """
            SELECT "RSEAS2", TRIM(COALESCE("VNOAS2", '')) AS partner_code,
                   TRIM(COALESCE("ASBAS2", '')) AS asset_group,
                   TRIM(COALESCE("ASTAS2", '')) AS asset_type,
                   COALESCE("SERAS2", 0) AS asset_serial,
                   TRIM(COALESCE("PD1AS2", '')) AS desc1,
                   TRIM(COALESCE("TNMAS2", '')) AS tnm,
                   COALESCE("CSTAS2", 0) AS cost_amount
            FROM iszdta."BIKAS2"
            WHERE TRIM(COALESCE("CMPAS2", '')) = :cmp
              AND TRIM(COALESCE("BRNAS2", '')) = :brn
              AND TRIM(COALESCE("RDCAS2", '')) = :dcd
              AND "RDNAS2" = :dno
            """
        ),
        {"cmp": cmp, "brn": brn, "dcd": dcd, "dno": doc_no},
    ).mappings().all()
    for r in as2_rows:
        seq = int(r["RSEAS2"] or 0)
        if seq > 0:
            out[seq] = {
                "link_type": "3",
                "partner_code": r["partner_code"] or "",
                "asset_group": r["asset_group"] or "",
                "asset_type": r["asset_type"] or "",
                "asset_serial": int(r["asset_serial"] or 0),
                "asset_name": r["desc1"] or r["tnm"] or "",
                "base_amount": round(float(r["cost_amount"] or 0), 2),
            }

    pv2_rows = db.execute(
        text(
            """
            SELECT "RSEPV2", TRIM(COALESCE("VNOPV2", '')) AS partner_code,
                   TRIM(COALESCE("TNMPV2", '')) AS partner_name,
                   TRIM(COALESCE("TAXPV2", '')) AS tax_id,
                   TRIM(COALESCE("DCDPV2", '')) AS wht_doc_code,
                   TRIM(COALESCE("ANMPV2", '')) AS wht_income_type,
                   COALESCE("VPCPV2", 3) AS wht_rate,
                   COALESCE("VAMPV2", 0) AS wht_amount,
                   COALESCE("AMTPV2", 0) AS base_amount
            FROM iszdta."BIKPV2"
            WHERE "YARPV2" = :yr
              AND TRIM(COALESCE("CMPPV2", '')) = :cmp
              AND TRIM(COALESCE("BRNPV2", '')) = :brn
              AND TRIM(COALESCE("RDCPV2", '')) = :dcd
              AND "RDNPV2" = :dno
            """
        ),
        params,
    ).mappings().all()
    for r in pv2_rows:
        seq = int(r["RSEPV2"] or 0)
        if seq > 0:
            wdcd = (r["wht_doc_code"] or "W53").strip().upper()
            if wdcd not in ("W01", "W03", "W53"):
                wdcd = "W53"
            out[seq] = {
                "link_type": "5",
                "partner_code": r["partner_code"] or "",
                "partner_name": r["partner_name"] or "",
                "tax_id": r["tax_id"] or "",
                "wht_doc_code": wdcd,
                "wht_income_type": r["wht_income_type"] or "",
                "wht_rate": float(r["wht_rate"] or 3),
                "wht_amount": round(float(r["wht_amount"] or 0), 2),
                "base_amount": round(float(r["base_amount"] or 0), 2),
            }

    return out


def get_glm210_voucher_detail(
    db: Session,
    company_code: str,
    branch_code: str,
    doc_code: str,
    doc_no: int,
    year: Optional[int] = None,
) -> Dict[str, Any]:
    yr2 = normalize_year2(year) if year is not None and str(year).strip() != "" else None
    cmp = company_code.strip()
    brn = branch_code.strip()
    dcd = doc_code.strip().upper()

    rows = _fetch_voucher_lines(db, "GSKGT1", "GT1", cmp, brn, dcd, doc_no, yr2)
    in_daily = True
    if not rows:
        rows = _fetch_voucher_lines(db, "GSKGMM", "GMM", cmp, brn, dcd, doc_no, yr2)
        in_daily = False
    if not rows:
        raise HTTPException(
            status_code=404,
            detail=f"ไม่พบข้อมูลใบสำคัญเลขที่ {dcd}-{format_doc_no(doc_no)}",
        )

    lock_dmy, lock_yymmdd = get_lock_date_info(db)
    pfx_map = load_prefix_name_map(db, cmp)
    doc_map = load_doc_name_map(db)
    cmp_list = {c["code"]: c["name"] for c in list_companies(db)["items"]}
    brn_list = {b["code"]: b["name"] for b in list_branches_for_company(db, cmp)}

    first = rows[0]
    has_active = any(normalize_status(r["status"]) == "A" for r in rows)
    v_status = "A" if has_active else "I"
    doc_date = int(first["doc_date"] or 0)
    is_locked = bool(lock_yymmdd > 0 and doc_date <= lock_yymmdd)
    is_editable = (v_status == "A" and in_daily and not is_locked)

    sub_ledger_map = _load_sub_ledger_map(
        db, int(first["year"] or 0), cmp, brn, dcd, doc_no
    )

    lines = []
    tot_dr = 0.0
    tot_cr = 0.0
    for r in rows:
        st = normalize_status(r["status"])
        pfx = normalize_prefix(r["prefix_code"])
        compact = make_compact_account_code(r["agp"], r["asg"], r["atp"], r["arn"])
        full_acc = make_full_account_code(r["agp"], r["asg"], r["atp"], r["arn"])
        amt = float(r["amount"] or 0)
        dr = amt if r["debit_credit"] == "D" else 0.0
        cr = amt if r["debit_credit"] == "C" else 0.0
        if v_status == "I" or st == "A":
            tot_dr += dr
            tot_cr += cr
        seq_no = int(r["seq_no"] or 0)
        ltype = (r["link_type"] or "N").strip() or "N"
        sl_item = sub_ledger_map.get(seq_no)
        sl_payload = dict(sl_item) if sl_item else None
        if sl_payload and ltype != "N":
            sl_payload["link_type"] = ltype
        lines.append(
            {
                "seq_no": seq_no,
                "prefix_code": pfx,
                "prefix_name": pfx_map.get(pfx, ""),
                "account_code": compact,
                "full_account_code": full_acc,
                "account_name": r["thai_name"] or r["eng_name"] or full_acc,
                "narration": r["narration"] or "",
                "cheque_no": r["cheque_no"] or "",
                "debit": round(dr, 2),
                "credit": round(cr, 2),
                "status": st,
                "status_text": status_text(st),
                "link_type": ltype,
                "ref_code": r["ref_code"] or "",
                "ref_doc_code": r["ref_doc_code"] or "",
                "ref_doc_no": r["ref_doc_no"] or "",
                "ref_date_formatted": yymmdd_to_ddmmyy(r["ref_date"]),
                "sub_ledger": sl_payload,
            }
        )

    return {
        "status": v_status,
        "status_text": status_text(v_status),
        "company_code": cmp,
        "company_name": cmp_list.get(cmp, cmp),
        "branch_code": brn,
        "branch_name": brn_list.get(brn, brn),
        "year": int(first["year"] or 0),
        "period": int(first["period"] or 0),
        "doc_code": dcd,
        "doc_name": doc_map.get(dcd, dcd),
        "doc_no": int(first["doc_no"] or 0),
        "doc_no_formatted": format_doc_no(first["doc_no"]),
        "doc_date": doc_date,
        "doc_date_formatted": yymmdd_to_ddmmyy(doc_date),
        "batch_no": int(first["batch_no"] or 0),
        "batch_amount": round(float(first["batch_amount"] or 0), 2),
        "narration": first["narration"] or "",
        "ref_code": first["ref_code"] or "",
        "total_debit": round(tot_dr, 2),
        "total_credit": round(tot_cr, 2),
        "line_count": len(lines),
        "in_daily_file": in_daily,
        "is_locked_by_date": is_locked,
        "lock_date_dmy": lock_dmy,
        "is_editable": is_editable,
        "is_cancellable": is_editable,
        "lines": lines,
    }


def _validate_period_and_date(
    db: Session,
    company_code: str,
    year2: int,
    period: int,
    doc_date_yymmdd: int,
) -> None:
    if period < 1 or period > 12:
        raise HTTPException(status_code=400, detail="งวดบัญชีต้องอยู่ระหว่างงวดที่ 1 ถึง 12")
    if doc_date_yymmdd <= 0:
        raise HTTPException(status_code=400, detail="กรุณาระบุวันที่เอกสารให้ถูกต้อง")

    doc_dmy = yymmdd_to_ddmmyy(doc_date_yymmdd)
    s_date = str(doc_date_yymmdd).zfill(6)
    yy_doc = int(s_date[0:2])
    mm_doc = int(s_date[2:4])

    # Check GSKDTE fiscal date window first
    col_d = f'"D{period:02d}DTE"'
    dte_rows = db.execute(
        text(
            f"""
            SELECT TRIM(COALESCE("SEDDTE", '')) AS sed, CAST(COALESCE({col_d}, 0) AS INTEGER) AS dt
            FROM iszdta."GSKDTE"
            WHERE "YARDTE" = :yr AND TRIM(COALESCE("CMPDTE", '')) = :cmp
            """
        ),
        {"yr": year2, "cmp": company_code},
    ).mappings().fetchall()

    start_dt = 0
    end_dt = 0
    for r in dte_rows:
        if r["sed"] == "S":
            start_dt = int(r["dt"] or 0)
        elif r["sed"] == "E":
            end_dt = int(r["dt"] or 0)

    in_fiscal_window = (start_dt > 0 and end_dt > 0 and start_dt <= doc_date_yymmdd <= end_dt)
    matches_mmyy = (mm_doc == period and yy_doc == year2)

    if not (in_fiscal_window or matches_mmyy):
        raise HTTPException(
            status_code=400,
            detail=f"วันที่เอกสาร ({doc_dmy}) ไม่ตรงกับงวดบัญชี {period:02d}/{year2:02d}",
        )

    lock_dmy, lock_yymmdd = get_lock_date_info(db)
    if lock_yymmdd > 0 and doc_date_yymmdd <= lock_yymmdd:
        raise HTTPException(
            status_code=400,
            detail=f"ไม่สามารถบันทึกเอกสารวันที่ {doc_dmy} ได้ เนื่องจากอยู่ในช่วงห้ามแก้ไขข้อมูล (ล็อกถึงวันที่ {lock_dmy})",
        )


def _validate_and_normalize_voucher(
    db: Session,
    data: Dict[str, Any],
) -> Dict[str, Any]:
    cmp = str(data.get("company_code") or "99").strip()
    brn = str(data.get("branch_code") or "00").strip()
    dcd = str(data.get("doc_code") or "").strip().upper()

    if not cmp or not company_exists(db, cmp):
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสบริษัท '{cmp}' ในระบบ")
    if not brn or not org_unit_exists(db, cmp, brn, "", ""):
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสสาขา '{brn}' ของบริษัท '{cmp}' ในระบบ")
    if not dcd:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสประเภทเอกสาร")

    dc_cnt = db.execute(
        text(
            """
            SELECT COUNT(*) FROM iszdta."BIKCDE"
            WHERE TRIM(COALESCE("FMTCDE", '')) = '1'
              AND TRIM(COALESCE("CIDCDE", '')) = 'DC'
              AND TRIM(COALESCE("CNOCDE", '')) = :dcd
              AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') != 'I'
            """
        ),
        {"dcd": dcd},
    ).scalar() or 0
    if dc_cnt == 0:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสประเภทเอกสาร '{dcd}' ในตารางรหัสระบบ")

    # Branch-suffix rule: A/C/P/R/T -> last 2 chars MUST equal branch_code
    if dcd[0] in BRANCH_SUFFIX_PREFIXES:
        if len(dcd) < 3 or dcd[-2:] != brn:
            raise HTTPException(
                status_code=400,
                detail=f"รหัสเอกสาร '{dcd}' ไม่ตรงกับรหัสสาขา '{brn}' (อักษร 2 หลักท้ายต้องตรงกับรหัสสาขา)",
            )

    doc_date_yymmdd = parse_flexible_yymmdd(data.get("doc_date"), "วันที่เอกสาร")
    if doc_date_yymmdd <= 0:
        raise HTTPException(status_code=400, detail="กรุณาระบุวันที่เอกสาร")

    s_dt = str(doc_date_yymmdd).zfill(6)
    yr_raw = data.get("year")
    year2 = normalize_year2(yr_raw) if yr_raw is not None and str(yr_raw).strip() != "" else int(s_dt[0:2])
    prd_raw = data.get("period")
    period = int(prd_raw) if prd_raw is not None and str(prd_raw).strip() != "" else int(s_dt[2:4])

    _validate_period_and_date(db, cmp, year2, period, doc_date_yymmdd)

    raw_lines = data.get("lines") or []
    if not raw_lines:
        raise HTTPException(status_code=400, detail="กรุณาระบุรายการบัญชีอย่างน้อย 1 รายการ")

    norm_lines: List[Dict[str, Any]] = []
    tot_dr = 0.0
    tot_cr = 0.0
    active_cnt = 0

    for idx, ln in enumerate(raw_lines, start=1):
        st = normalize_status(ln.get("status", "A"))
        lnk = str(ln.get("link_type") or "N").strip().upper() or "N"
        if lnk == "7":
            raise HTTPException(
                status_code=400,
                detail="ยังไม่รองรับการเชื่อมโยงรายการค่าใช้จ่ายจ่ายล่วงหน้าในขณะนี้ เนื่องจากยังไม่ได้ตั้งค่าแฟ้มข้อมูลรองรับในระบบ",
            )

        pfx = normalize_prefix(ln.get("prefix_code") or "")
        acc_raw = str(ln.get("account_code") or ln.get("full_account_code") or "").strip()
        agp, asg, atp, arn = parse_account_parts(acc_raw)

        dr = float(ln.get("debit") or 0)
        cr = float(ln.get("credit") or 0)
        if dr == 0 and cr == 0 and ln.get("amount"):
            dcr_in = str(ln.get("debit_credit") or "D").strip().upper()
            amt_in = float(ln.get("amount") or 0)
            if dcr_in == "D":
                dr = amt_in
            else:
                cr = amt_in

        if st == "A":
            active_cnt += 1
            if not pfx:
                raise HTTPException(status_code=400, detail=f"บรรทัดที่ {idx}: กรุณาระบุรหัสหน่วยงาน")
            div_c, dep_c, sec_c = split_prefix(pfx)
            if not org_unit_exists(db, cmp, div_c, dep_c, sec_c):
                raise HTTPException(
                    status_code=400,
                    detail=f"บรรทัดที่ {idx}: ไม่พบรหัสหน่วยงาน '{pfx}' ในผังองค์กรของบริษัท '{cmp}'",
                )
            if not arn:
                raise HTTPException(
                    status_code=400,
                    detail=f"บรรทัดที่ {idx}: รหัสบัญชี '{acc_raw}' ต้องเป็นบัญชีย่อยระดับลงรายการได้",
                )
            acc_row = get_account_row(db, cmp, agp, asg, atp, arn)
            if not acc_row or normalize_status(acc_row.get("status")) == "I":
                raise HTTPException(
                    status_code=400,
                    detail=f"บรรทัดที่ {idx}: ไม่พบรหัสบัญชี '{acc_raw}' ที่ใช้งานได้ในผังบัญชีของบริษัท '{cmp}'",
                )
            if dr < 0 or cr < 0:
                raise HTTPException(status_code=400, detail=f"บรรทัดที่ {idx}: จำนวนเงินต้องไม่ติดลบ")
            if (dr > 0 and cr > 0) or (dr == 0 and cr == 0):
                raise HTTPException(
                    status_code=400,
                    detail=f"บรรทัดที่ {idx}: กรุณาระบุจำนวนเงินด้านเดบิต หรือด้านเครดิต เพียงด้านใดด้านหนึ่งเท่านั้น",
                )
            tot_dr += dr
            tot_cr += cr

        dcr = "D" if dr > 0 else "C"
        amt = dr if dr > 0 else cr
        ref_dt = parse_flexible_yymmdd(ln.get("ref_date") or ln.get("ref_date_formatted"), "วันที่อ้างอิง") if (ln.get("ref_date") or ln.get("ref_date_formatted")) else 0

        norm_lines.append(
            {
                "seq_no": idx,
                "status": st,
                "prefix_code": pfx[:6],
                "agp": agp[:1],
                "asg": asg[:1],
                "atp": atp[:2],
                "arn": arn[:3],
                "debit_credit": dcr,
                "amount": round(amt, 2),
                "narration": str(ln.get("narration") or data.get("narration") or "").strip()[:60],
                "cheque_no": str(ln.get("cheque_no") or "").strip()[:12],
                "link_type": lnk[:1],
                "ref_code": str(ln.get("ref_code") or data.get("ref_code") or "").strip()[:7],
                "ref_doc_code": str(ln.get("ref_doc_code") or "").strip().upper()[:3],
                "ref_doc_no": str(ln.get("ref_doc_no") or "").strip()[:15],
                "ref_seq_no": int(ln.get("ref_seq_no") or 0),
                "ref_date": ref_dt,
                "sub_ledger": ln.get("sub_ledger"),
            }
        )

    if active_cnt == 0:
        raise HTTPException(status_code=400, detail="ต้องมีรายการบัญชีที่มีสถานะปกติอย่างน้อย 1 รายการ")
    if tot_dr <= 0 or abs(tot_dr - tot_cr) >= 0.005:
        diff = abs(tot_dr - tot_cr)
        raise HTTPException(
            status_code=400,
            detail=f"ยอดรวมเดบิต ({tot_dr:,.2f}) และเครดิต ({tot_cr:,.2f}) ไม่สมดุลกัน (ผลต่าง {diff:,.2f} บาท)",
        )

    return {
        "company_code": cmp,
        "branch_code": brn,
        "doc_code": dcd,
        "doc_no": int(data.get("doc_no") or 0),
        "year": year2,
        "period": period,
        "doc_date": doc_date_yymmdd,
        "batch_no": int(data.get("batch_no") or 0),
        "batch_amount": round(float(data.get("batch_amount") or 0), 2),
        "narration": str(data.get("narration") or "").strip()[:60],
        "ref_code": str(data.get("ref_code") or "").strip()[:7],
        "user_id": str(data.get("user_id") or "WEBUSER").strip()[:10],
        "lines": norm_lines,
        "sub_ledger": data.get("sub_ledger"),
    }


def _today_yymmdd_hhmmss() -> Tuple[int, int]:
    now = datetime.now()
    udt = (now.year % 100) * 10000 + now.month * 100 + now.day
    tim = now.hour * 10000 + now.minute * 100 + now.second
    return udt, tim


def _insert_gt1_and_gmm_lines(
    db: Session,
    v: Dict[str, Any],
    doc_no: int,
) -> None:
    udt, tim = _today_yymmdd_hhmmss()
    sql_gt1 = text(
        """
        INSERT INTO iszdta."GSKGT1" (
            "STSGT1", "YARGT1", "CMPGT1", "BRNGT1", "PRDGT1", "DCDGT1", "DNOGT1", "SEQGT1",
            "BATGT1", "DDTGT1", "NARGT1", "RVCGT1", "RCDGT1", "RNOGT1", "RSQGT1", "RDTGT1",
            "PFXGT1", "AGPGT1", "ASGGT1", "ATPGT1", "ARNGT1", "DCRGT1", "AMTGT1", "CHQGT1",
            "BNOGT1", "VATGT1", "LNKGT1", "USRGT1", "UDTGT1", "TIMGT1"
        ) VALUES (
            :sts, :yar, :cmp, :brn, :prd, :dcd, :dno, :seq,
            :bat, :ddt, :nar, :rvc, :rcd, :rno, :rsq, :rdt,
            :pfx, :agp, :asg, :atp, :arn, :dcr, :amt, :chq,
            :bno, :vat, :lnk, :usr, :udt, :tim
        )
        """
    )
    sql_gmm = text(
        """
        INSERT INTO iszdta."GSKGMM" (
            "STSGMM", "YARGMM", "CMPGMM", "BRNGMM", "PRDGMM", "DCDGMM", "DNOGMM", "SEQGMM",
            "BATGMM", "NARGMM", "RVCGMM", "RCDGMM", "RNOGMM", "RSQGMM", "RDTGMM",
            "AGPGMM", "ASGGMM", "ATPGMM", "ARNGMM", "DDTGMM", "PFXGMM", "DCRGMM", "AMTGMM",
            "CHQGMM", "BNOGMM", "VATGMM", "LNKGMM", "USRGMM", "UDTGMM", "TIMGMM"
        ) VALUES (
            :sts, :yar, :cmp, :brn, :prd, :dcd, :dno, :seq,
            :bat, :nar, :rvc, :rcd, :rno, :rsq, :rdt,
            :agp, :asg, :atp, :arn, :ddt, :pfx, :dcr, :amt,
            :chq, :bno, :vat, :lnk, :usr, :udt, :tim
        )
        """
    )

    gmm_seq_counter = 0
    for ln in v["lines"]:
        base_params = {
            "sts": ln["status"],
            "yar": v["year"],
            "cmp": v["company_code"],
            "brn": v["branch_code"],
            "prd": v["period"],
            "dcd": v["doc_code"],
            "dno": doc_no,
            "seq": ln["seq_no"],
            "bat": v["batch_amount"],
            "ddt": v["doc_date"],
            "nar": ln["narration"],
            "rvc": ln["ref_code"],
            "rcd": ln["ref_doc_code"],
            "rno": ln["ref_doc_no"],
            "rsq": ln["ref_seq_no"],
            "rdt": ln["ref_date"],
            "pfx": ln["prefix_code"],
            "agp": ln["agp"],
            "asg": ln["asg"],
            "atp": ln["atp"],
            "arn": ln["arn"],
            "dcr": ln["debit_credit"],
            "amt": ln["amount"],
            "chq": ln["cheque_no"],
            "bno": v["batch_no"],
            "vat": "Y" if ln["link_type"] in ("1", "2", "5", "6") else "N",
            "lnk": ln["link_type"],
            "usr": v["user_id"],
            "udt": udt,
            "tim": tim,
        }
        db.execute(sql_gt1, base_params)

        # Check GSKDTB allocation split rules for active lines
        dtb_rows = []
        if ln["status"] == "A":
            dtb_rows = db.execute(
                text(
                    """
                    SELECT TRIM(COALESCE("FORDTB", '')) AS from_pfx,
                           TRIM(COALESCE("TORDTB", '')) AS to_pfx,
                           COALESCE("PCDTB", 0) AS pct
                    FROM iszdta."GSKDTB"
                    WHERE COALESCE(NULLIF(TRIM("STSDTB"), ''), 'A') = 'A'
                      AND TRIM(COALESCE("AGPDTB", '')) = :agp
                      AND TRIM(COALESCE("ASGDTB", '')) = :asg
                      AND TRIM(COALESCE("ATPDTB", '')) = :atp
                      AND TRIM(COALESCE("ARNDTB", '')) = :arn
                    """
                ),
                {"agp": ln["agp"], "asg": ln["asg"], "atp": ln["atp"], "arn": ln["arn"]},
            ).mappings().fetchall()

        matching_dtb = [
            d for d in dtb_rows
            if (not d["from_pfx"] or d["from_pfx"][:6] == ln["prefix_code"]) and float(d["pct"] or 0) > 0
        ]
        if matching_dtb:
            rem_amt = float(ln["amount"])
            for i_d, d_rule in enumerate(matching_dtb):
                gmm_seq_counter += 1
                pct = float(d_rule["pct"] or 0)
                alloc_amt = round(rem_amt, 2) if i_d == len(matching_dtb) - 1 else round(float(ln["amount"]) * pct / 100.0, 2)
                rem_amt = round(rem_amt - alloc_amt, 2)
                alloc_params = {
                    **base_params,
                    "seq": gmm_seq_counter if gmm_seq_counter <= 99 else ln["seq_no"],
                    "pfx": (d_rule["to_pfx"] or ln["prefix_code"])[:6],
                    "amt": alloc_amt,
                }
                db.execute(sql_gmm, alloc_params)
        else:
            gmm_seq_counter += 1
            db.execute(sql_gmm, {**base_params, "seq": ln["seq_no"]})


def _delete_existing_sub_ledger_links(
    db: Session,
    year: int,
    cmp: str,
    brn: str,
    dcd: str,
    doc_no: int,
) -> Dict[Tuple[int, str], int]:
    """Delete prior sub-ledger rows for this voucher on PUT and preserve existing WHT certificate doc numbers."""
    params = {"yr": year, "cmp": cmp, "brn": brn, "dcd": dcd, "dno": doc_no}
    preserved_wht: Dict[Tuple[int, str], int] = {}
    existing_wht = db.execute(
        text(
            """
            SELECT "RSEPV2", TRIM(COALESCE("DCDPV2", '')) AS wdcd, COALESCE("DNOPV2", 0) AS wno
            FROM iszdta."BIKPV2"
            WHERE "YARPV2" = :yr
              AND TRIM(COALESCE("CMPPV2", '')) = :cmp
              AND TRIM(COALESCE("BRNPV2", '')) = :brn
              AND TRIM(COALESCE("RDCPV2", '')) = :dcd
              AND "RDNPV2" = :dno
            """
        ),
        params,
    ).mappings().all()
    for r in existing_wht:
        seq = int(r["RSEPV2"] or 0)
        wdcd = (r["wdcd"] or "").strip().upper()
        wno = int(r["wno"] or 0)
        if seq > 0 and wdcd and wno > 0:
            preserved_wht[(seq, wdcd)] = wno

    db.execute(
        text(
            """
            DELETE FROM iszdta."BIKPV1"
            WHERE "YARPV1" = :yr AND TRIM(COALESCE("CMPPV1", '')) = :cmp
              AND TRIM(COALESCE("BRNPV1", '')) = :brn AND TRIM(COALESCE("RDCPV1", '')) = :dcd
              AND "RDNPV1" = :dno
            """
        ),
        params,
    )
    db.execute(
        text(
            """
            DELETE FROM iszdta."BIKSV1"
            WHERE "YARSV1" = :yr AND TRIM(COALESCE("CMPSV1", '')) = :cmp
              AND TRIM(COALESCE("BRNSV1", '')) = :brn AND TRIM(COALESCE("RDCSV1", '')) = :dcd
              AND "RDNSV1" = :dno
            """
        ),
        params,
    )
    db.execute(
        text(
            """
            DELETE FROM iszdta."BIKAS2"
            WHERE TRIM(COALESCE("CMPAS2", '')) = :cmp
              AND TRIM(COALESCE("BRNAS2", '')) = :brn AND TRIM(COALESCE("RDCAS2", '')) = :dcd
              AND "RDNAS2" = :dno
            """
        ),
        {"cmp": cmp, "brn": brn, "dcd": dcd, "dno": doc_no},
    )
    db.execute(
        text(
            """
            DELETE FROM iszdta."BIKPV2"
            WHERE "YARPV2" = :yr AND TRIM(COALESCE("CMPPV2", '')) = :cmp
              AND TRIM(COALESCE("BRNPV2", '')) = :brn AND TRIM(COALESCE("RDCPV2", '')) = :dcd
              AND "RDNPV2" = :dno
            """
        ),
        params,
    )
    return preserved_wht


def _write_sub_ledger_links(
    db: Session,
    v: Dict[str, Any],
    doc_no: int,
    preserved_wht: Optional[Dict[Tuple[int, str], int]] = None,
) -> List[Dict[str, Any]]:
    """Write optional sub-ledger linkage records (LINK# 1..6; reject LINK# 7)."""
    udt, tim = _today_yymmdd_hhmmss()
    created_refs: List[Dict[str, Any]] = []
    entries: List[Tuple[Dict[str, Any], Dict[str, Any]]] = []

    for ln in v["lines"]:
        if ln.get("sub_ledger") and isinstance(ln["sub_ledger"], dict):
            entries.append((ln, ln["sub_ledger"]))

    top_sl = v.get("sub_ledger")
    if isinstance(top_sl, dict):
        first_ln = v["lines"][0]
        entries.append((first_ln, top_sl))
    elif isinstance(top_sl, list):
        for item in top_sl:
            if isinstance(item, dict):
                seq = int(item.get("seq_no") or 1)
                match_ln = next((x for x in v["lines"] if x["seq_no"] == seq), v["lines"][0])
                entries.append((match_ln, item))

    for ln, sl in entries:
        ltype = str(sl.get("link_type") or ln.get("link_type") or "N").strip().upper()
        if ltype == "N" or not ltype:
            continue
        if ltype == "7":
            raise HTTPException(
                status_code=400,
                detail="ยังไม่รองรับการเชื่อมโยงรายการค่าใช้จ่ายจ่ายล่วงหน้าในขณะนี้ เนื่องจากยังไม่ได้ตั้งค่าแฟ้มข้อมูลรองรับในระบบ",
            )

        dep = str(sl.get("dept_code") or (ln["prefix_code"][2:4] if len(ln["prefix_code"]) >= 4 else "00")).strip()[:2]
        inv_date = parse_flexible_yymmdd(sl.get("invoice_date") or sl.get("ref_date"), "วันที่ใบกำกับ") if (sl.get("invoice_date") or sl.get("ref_date")) else v["doc_date"]

        if ltype == "1":
            # Purchase VAT -> BIKPV1
            base_amt = round(float(sl.get("base_amount") or ln["amount"] or 0), 2)
            vat_pct = int(sl.get("vat_rate") or 7)
            vat_amt = round(float(sl.get("vat_amount") or 0), 2)
            db.execute(
                text(
                    """
                    INSERT INTO iszdta."BIKPV1" (
                        "STSPV1", "YARPV1", "CMPPV1", "BRNPV1", "DEPPV1",
                        "RCDPV1", "RNOPV1", "RSQPV1", "RDVPV1", "VNOPV1",
                        "AGPPV1", "ASGPV1", "ATPPV1", "ARNPV1", "TNMPV1",
                        "RDCPV1", "RDNPV1", "RSEPV1", "RDTPV1", "DDTPV1",
                        "AC1PV1", "AC2PV1", "AT1PV1", "AT2PV1",
                        "VATPV1", "VTEPV1", "VPCPV1", "VAMPV1", "VDNPV1", "VUPPV1", "VTMPV1", "VPRPV1"
                    ) VALUES (
                        'A', :yar, :cmp, :brn, :dep,
                        :rcd, :rno, :rsq, :rdv, :vno,
                        :agp, :asg, :atp, :arn, :tnm,
                        :dcd, :dno, :seq, :ddt, :ddt,
                        :base, 0, :base, 0,
                        'Y', 'E', :vpct, :vamt, 0, 'N', 0, :vpr
                    )
                    """
                ),
                {
                    "yar": v["year"], "cmp": v["company_code"], "brn": v["branch_code"], "dep": dep,
                    "rcd": str(sl.get("ref_doc_code") or v["doc_code"])[:3],
                    "rno": str(sl.get("invoice_no") or ln["ref_doc_no"] or format_doc_no(doc_no))[:15],
                    "rsq": ln["seq_no"], "rdv": inv_date,
                    "vno": str(sl.get("vendor_code") or ln["ref_code"] or "")[:5],
                    "agp": ln["agp"], "asg": ln["asg"], "atp": ln["atp"], "arn": ln["arn"],
                    "tnm": str(sl.get("partner_name") or ln["narration"])[:40],
                    "dcd": v["doc_code"], "dno": doc_no, "seq": ln["seq_no"], "ddt": v["doc_date"],
                    "base": base_amt, "vpct": vat_pct, "vamt": vat_amt,
                    "vpr": v["year"] * 100 + v["period"],
                },
            )
            created_refs.append({"link_type": "1", "doc_no": format_doc_no(doc_no)})

        elif ltype == "2":
            # Sales VAT -> BIKSV1
            base_amt = round(float(sl.get("base_amount") or ln["amount"] or 0), 2)
            vat_pct = int(sl.get("vat_rate") or 7)
            vat_amt = round(float(sl.get("vat_amount") or 0), 2)
            db.execute(
                text(
                    """
                    INSERT INTO iszdta."BIKSV1" (
                        "STSSV1", "YARSV1", "CMPSV1", "BRNSV1", "DEPSV1",
                        "RCDSV1", "RNOSV1", "RSQSV1", "RDVSV1", "CNOSV1",
                        "AGPSV1", "ASGSV1", "ATPSV1", "ARNSV1", "TNMSV1",
                        "RDCSV1", "RDNSV1", "RSESV1", "RDTSV1", "DDTSV1",
                        "AC1SV1", "AC2SV1", "AT1SV1", "AT2SV1",
                        "VATSV1", "VTESV1", "VPCSV1", "VAMSV1", "VDNSV1", "VUPSV1", "VTMSV1", "VPRSV1"
                    ) VALUES (
                        'A', :yar, :cmp, :brn, :dep,
                        :rcd, :rno, :rsq, :rdv, :cno,
                        :agp, :asg, :atp, :arn, :tnm,
                        :dcd, :dno, :seq, :ddt, :ddt,
                        :base, 0, :base, 0,
                        'Y', 'E', :vpct, :vamt, 0, 'N', 0, :vpr
                    )
                    """
                ),
                {
                    "yar": v["year"], "cmp": v["company_code"], "brn": v["branch_code"], "dep": dep,
                    "rcd": str(sl.get("ref_doc_code") or v["doc_code"])[:3],
                    "rno": str(sl.get("invoice_no") or ln["ref_doc_no"] or format_doc_no(doc_no))[:15],
                    "rsq": ln["seq_no"], "rdv": inv_date,
                    "cno": str(sl.get("customer_code") or ln["ref_code"] or "")[:7],
                    "agp": ln["agp"], "asg": ln["asg"], "atp": ln["atp"], "arn": ln["arn"],
                    "tnm": str(sl.get("partner_name") or ln["narration"])[:40],
                    "dcd": v["doc_code"], "dno": doc_no, "seq": ln["seq_no"], "ddt": v["doc_date"],
                    "base": base_amt, "vpct": vat_pct, "vamt": vat_amt,
                    "vpr": v["year"] * 100 + v["period"],
                },
            )
            created_refs.append({"link_type": "2", "doc_no": format_doc_no(doc_no)})

        elif ltype in ("3", "4"):
            # Fixed Asset -> BIKAS2 (+ BIKAS1 for new acquisition LINK# 3)
            asb = str(sl.get("asset_branch") or v["branch_code"])[:2]
            ast = str(sl.get("asset_type") or "")[:4]
            ser = int(sl.get("asset_serial") or 0)
            cost_amt = round(float(sl.get("cost_amount") or ln["amount"] or 0), 2)
            sal_amt = round(float(sl.get("salvage_amount") or 1), 2)
            life_yr = int(sl.get("useful_life") or 5)
            desc1 = str(sl.get("asset_name") or ln["narration"])[:50]
            desc2 = str(sl.get("asset_desc2") or "")[:50]
            db.execute(
                text(
                    """
                    INSERT INTO iszdta."BIKAS2" (
                        "STSAS2", "CMPAS2", "BRNAS2", "DEPAS2",
                        "RCDAS2", "RNOAS2", "RSQAS2", "RDVAS2", "VNOAS2",
                        "AGPAS2", "ASGAS2", "ATPAS2", "ARNAS2", "TNMAS2",
                        "RDCAS2", "RDNAS2", "RSEAS2", "RDTAS2",
                        "ASBAS2", "ASTAS2", "SERAS2", "STDAS2", "ENDAS2",
                        "YARAS2", "TYPAS2", "CSTAS2", "ADPAS2", "ADTAS2", "SALAS2",
                        "PD1AS2", "PD2AS2", "USRAS2", "UPDAS2", "TIMAS2", "VUPAS2"
                    ) VALUES (
                        'A', :cmp, :brn, :dep,
                        :rcd, :rno, :rsq, :rdv, :vno,
                        :agp, :asg, :atp, :arn, :tnm,
                        :dcd, :dno, :seq, :ddt,
                        :asb, :ast, :ser, :ddt, 0,
                        :life, :atyp, :cst, 0, 0, :sal,
                        :pd1, :pd2, :usr, :udt, :tim, 'N'
                    )
                    """
                ),
                {
                    "cmp": v["company_code"], "brn": v["branch_code"], "dep": dep,
                    "rcd": str(sl.get("ref_doc_code") or v["doc_code"])[:3],
                    "rno": str(sl.get("invoice_no") or ln["ref_doc_no"] or format_doc_no(doc_no))[:15],
                    "rsq": ln["seq_no"], "rdv": inv_date,
                    "vno": str(sl.get("vendor_code") or ln["ref_code"] or "")[:5],
                    "agp": ln["agp"], "asg": ln["asg"], "atp": ln["atp"], "arn": ln["arn"],
                    "tnm": desc1[:40], "dcd": v["doc_code"], "dno": doc_no, "seq": ln["seq_no"], "ddt": v["doc_date"],
                    "asb": asb, "ast": ast, "ser": ser, "life": life_yr,
                    "atyp": str(sl.get("dep_type") or "SL")[:3], "cst": cost_amt, "sal": sal_amt,
                    "pd1": desc1, "pd2": desc2, "usr": v["user_id"], "udt": udt, "tim": tim,
                },
            )
            if ltype == "3" and ast and ser > 0:
                exists_as1 = db.execute(
                    text(
                        """
                        SELECT COUNT(*) FROM iszdta."BIKAS1"
                        WHERE TRIM(COALESCE("CMPAS1", '')) = :cmp
                          AND TRIM(COALESCE("ASBAS1", '')) = :asb
                          AND TRIM(COALESCE("ASTAS1", '')) = :ast
                          AND "SERAS1" = :ser
                        """
                    ),
                    {"cmp": v["company_code"], "asb": asb, "ast": ast, "ser": ser},
                ).scalar() or 0
                if exists_as1 == 0:
                    db.execute(
                        text(
                            """
                            INSERT INTO iszdta."BIKAS1" (
                                "STSAS1", "CMPAS1", "BRNAS1", "DEPAS1", "ASBAS1", "ASTAS1", "SERAS1",
                                "YPSAS1", "STDAS1", "ENDAS1", "YARAS1", "TYPAS1",
                                "CSTAS1", "ADPAS1", "ADTAS1", "SALAS1", "PD1AS1", "PD2AS1",
                                "RCDAS1", "RNOAS1", "RSQAS1", "RDVAS1", "VNOAS1"
                            ) VALUES (
                                'A', :cmp, :brn, :dep, :asb, :ast, :ser,
                                0, :ddt, 0, :life, :atyp,
                                :cst, 0, 0, :sal, :pd1, :pd2,
                                :dcd, :rno, :seq, :rdv, :vno
                            )
                            """
                        ),
                        {
                            "cmp": v["company_code"], "brn": v["branch_code"], "dep": dep,
                            "asb": asb, "ast": ast, "ser": ser, "ddt": v["doc_date"], "life": life_yr,
                            "atyp": str(sl.get("dep_type") or "SL")[:3], "cst": cost_amt, "sal": sal_amt,
                            "pd1": desc1, "pd2": desc2, "dcd": v["doc_code"],
                            "rno": str(sl.get("invoice_no") or format_doc_no(doc_no))[:15],
                            "seq": ln["seq_no"], "rdv": inv_date,
                            "vno": str(sl.get("vendor_code") or ln["ref_code"] or "")[:5],
                        },
                    )
            created_refs.append({"link_type": ltype, "asset": f"{asb}-{ast}-{ser}"})

        elif ltype in ("5", "6"):
            # WHT Certificate -> BIKNB1 (W01/W03/W53) + BIKPV2
            form_raw = str(sl.get("wht_form") or sl.get("wht_doc_code") or "W53").strip().upper()
            if form_raw in ("C", "W01", "1", "PND1"):
                wht_dcd = "W01"
                wht_flag = "C"
            elif form_raw in ("A", "W03", "3", "PND3"):
                wht_dcd = "W03"
                wht_flag = "A"
            else:
                wht_dcd = "W53"
                wht_flag = "B"

            wht_no = (preserved_wht or {}).get((ln["seq_no"], wht_dcd)) or 0
            if wht_no <= 0:
                wht_no = allocate_biknb1(db, v["year"], v["company_code"], v["branch_code"], wht_dcd, v["period"])
            wht_partner = str(
                (sl.get("customer_code") if ltype == "6" else sl.get("vendor_code"))
                or sl.get("vendor_code")
                or sl.get("customer_code")
                or ln["ref_code"]
                or ""
            )[:5]
            base_amt = round(float(sl.get("base_amount") or 0), 2)
            wht_rate = round(float(sl.get("wht_rate") or 3.0), 1)
            wht_amt = round(float(sl.get("wht_amount") or ln["amount"] or 0), 2)
            db.execute(
                text(
                    """
                    INSERT INTO iszdta."BIKPV2" (
                        "STSPV2", "YARPV2", "CMPPV2", "BRNPV2", "IDTPV2", "DCDPV2", "DNOPV2", "SEQPV2",
                        "DEPPV2", "VNOPV2", "AGPPV2", "ASGPV2", "ATPPV2", "ARNPV2",
                        "ANMPV2", "TNMPV2", "TA1PV2", "TA2PV2", "TAXPV2", "TDTPV2",
                        "WTHPV2", "TPIPV2", "VPCPV2", "VAMPV2", "AMTPV2",
                        "RDCPV2", "RDNPV2", "RSEPV2", "RDTPV2"
                    ) VALUES (
                        'A', :yar, :cmp, :brn, :ddt, :wdcd, :wno, :seq,
                        :dep, :vno, :agp, :asg, :atp, :arn,
                        :anm, :tnm, :ta1, :ta2, :tax, :ddt,
                        :wflg, :tpi, :vpct, :wamt, :bamt,
                        :dcd, :dno, :seq, :ddt
                    )
                    """
                ),
                {
                    "yar": v["year"], "cmp": v["company_code"], "brn": v["branch_code"],
                    "ddt": v["doc_date"], "wdcd": wht_dcd, "wno": wht_no, "seq": ln["seq_no"],
                    "dep": dep, "vno": wht_partner,
                    "agp": ln["agp"], "asg": ln["asg"], "atp": ln["atp"], "arn": ln["arn"],
                    "anm": str(sl.get("income_desc") or ln["narration"])[:40],
                    "tnm": str(sl.get("partner_name") or "")[:50],
                    "ta1": str(sl.get("address1") or "")[:50],
                    "ta2": str(sl.get("address2") or "")[:50],
                    "tax": str(sl.get("tax_id") or "")[:15],
                    "wflg": wht_flag, "tpi": str(sl.get("income_type") or "01")[:2],
                    "vpct": wht_rate, "wamt": wht_amt, "bamt": base_amt,
                    "dcd": v["doc_code"], "dno": doc_no,
                },
            )
            created_refs.append({"link_type": ltype, "wht_doc_code": wht_dcd, "wht_doc_no": format_doc_no(wht_no)})

    return created_refs


def create_glm210_voucher(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    v = _validate_and_normalize_voucher(db, payload)
    try:
        doc_no = v["doc_no"]
        if doc_no <= 0:
            doc_no = allocate_biknb1(
                db, v["year"], v["company_code"], v["branch_code"], v["doc_code"], v["period"]
            )
        else:
            dup = db.execute(
                text(
                    """
                    SELECT (
                        SELECT COUNT(*) FROM iszdta."GSKGT1"
                        WHERE "YARGT1" = :yr AND TRIM(COALESCE("CMPGT1", '')) = :cmp
                          AND TRIM(COALESCE("BRNGT1", '')) = :brn AND TRIM(COALESCE("DCDGT1", '')) = :dcd
                          AND "DNOGT1" = :dno
                    ) + (
                        SELECT COUNT(*) FROM iszdta."GSKGMM"
                        WHERE "YARGMM" = :yr AND TRIM(COALESCE("CMPGMM", '')) = :cmp
                          AND TRIM(COALESCE("BRNGMM", '')) = :brn AND TRIM(COALESCE("DCDGMM", '')) = :dcd
                          AND "DNOGMM" = :dno
                    )
                    """
                ),
                {
                    "yr": v["year"], "cmp": v["company_code"],
                    "brn": v["branch_code"], "dcd": v["doc_code"], "dno": doc_no,
                },
            ).scalar() or 0
            if dup > 0:
                raise HTTPException(
                    status_code=409,
                    detail=f"เลขที่ใบสำคัญ {v['doc_code']}-{format_doc_no(doc_no)} มีอยู่แล้วในระบบ",
                )

        preserved_wht = _delete_existing_sub_ledger_links(
            db, v["year"], v["company_code"], v["branch_code"], v["doc_code"], doc_no
        )
        _insert_gt1_and_gmm_lines(db, v, doc_no)
        sub_refs = _write_sub_ledger_links(db, v, doc_no, preserved_wht=preserved_wht)
        db.commit()
    except HTTPException:
        db.rollback()
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"ไม่สามารถบันทึกใบสำคัญได้: {exc}")

    detail = get_glm210_voucher_detail(
        db, v["company_code"], v["branch_code"], v["doc_code"], doc_no, v["year"]
    )
    detail["message"] = f"บันทึกใบสำคัญเลขที่ {v['doc_code']}-{format_doc_no(doc_no)} เรียบร้อยแล้ว"
    if sub_refs:
        detail["sub_ledger_refs"] = sub_refs
    return detail


def update_glm210_voucher(
    db: Session,
    company_code: str,
    branch_code: str,
    doc_code: str,
    doc_no: int,
    payload: Dict[str, Any],
) -> Dict[str, Any]:
    merged = {
        **payload,
        "company_code": company_code.strip(),
        "branch_code": branch_code.strip(),
        "doc_code": doc_code.strip().upper(),
        "doc_no": int(doc_no),
    }
    v = _validate_and_normalize_voucher(db, merged)

    existing = _fetch_voucher_lines(
        db, "GSKGT1", "GT1", v["company_code"], v["branch_code"], v["doc_code"], doc_no, v["year"]
    )
    if not existing:
        raise HTTPException(
            status_code=400,
            detail=f"ไม่สามารถแก้ไขใบสำคัญ {v['doc_code']}-{format_doc_no(doc_no)} ได้ เนื่องจากไม่พบในรายการประจำวันหรือผ่านการปิดรับข้อมูลแล้ว",
        )
    has_active = any(normalize_status(r["status"]) == "A" for r in existing)
    if not has_active:
        raise HTTPException(status_code=400, detail="ไม่สามารถแก้ไขใบสำคัญที่ถูกยกเลิกไปแล้วได้")

    lock_dmy, lock_yymmdd = get_lock_date_info(db)
    old_date = int(existing[0]["doc_date"] or 0)
    if lock_yymmdd > 0 and old_date <= lock_yymmdd:
        raise HTTPException(
            status_code=400,
            detail=f"ไม่สามารถแก้ไขใบสำคัญนี้ได้ เนื่องจากวันที่เอกสารเดิมอยู่ในช่วงห้ามแก้ไขข้อมูล (ล็อกถึงวันที่ {lock_dmy})",
        )

    key_params = {
        "yr": v["year"], "cmp": v["company_code"],
        "brn": v["branch_code"], "dcd": v["doc_code"], "dno": doc_no,
    }
    try:
        db.execute(
            text(
                """
                DELETE FROM iszdta."GSKGT1"
                WHERE "YARGT1" = :yr AND TRIM(COALESCE("CMPGT1", '')) = :cmp
                  AND TRIM(COALESCE("BRNGT1", '')) = :brn AND TRIM(COALESCE("DCDGT1", '')) = :dcd
                  AND "DNOGT1" = :dno
                """
            ),
            key_params,
        )
        db.execute(
            text(
                """
                DELETE FROM iszdta."GSKGMM"
                WHERE "YARGMM" = :yr AND TRIM(COALESCE("CMPGMM", '')) = :cmp
                  AND TRIM(COALESCE("BRNGMM", '')) = :brn AND TRIM(COALESCE("DCDGMM", '')) = :dcd
                  AND "DNOGMM" = :dno
                """
            ),
            key_params,
        )
        preserved_wht = _delete_existing_sub_ledger_links(
            db, v["year"], v["company_code"], v["branch_code"], v["doc_code"], doc_no
        )
        _insert_gt1_and_gmm_lines(db, v, doc_no)
        sub_refs = _write_sub_ledger_links(db, v, doc_no, preserved_wht=preserved_wht)
        db.commit()
    except HTTPException:
        db.rollback()
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"ไม่สามารถแก้ไขใบสำคัญได้: {exc}")

    detail = get_glm210_voucher_detail(
        db, v["company_code"], v["branch_code"], v["doc_code"], doc_no, v["year"]
    )
    detail["message"] = f"แก้ไขใบสำคัญเลขที่ {v['doc_code']}-{format_doc_no(doc_no)} เรียบร้อยแล้ว"
    if sub_refs:
        detail["sub_ledger_refs"] = sub_refs
    return detail


def cancel_glm210_voucher(
    db: Session,
    company_code: str,
    branch_code: str,
    doc_code: str,
    doc_no: int,
    year: Optional[int] = None,
) -> Dict[str, Any]:
    detail = get_glm210_voucher_detail(db, company_code, branch_code, doc_code, doc_no, year)
    if detail["status"] == "I":
        raise HTTPException(status_code=400, detail="ใบสำคัญนี้ถูกยกเลิกไปแล้ว")
    if not detail["in_daily_file"]:
        raise HTTPException(
            status_code=400,
            detail="ไม่สามารถยกเลิกใบสำคัญนี้ได้ เนื่องจากผ่านการปิดรับรายการประจำวันแล้ว",
        )
    if detail["is_locked_by_date"]:
        raise HTTPException(
            status_code=400,
            detail=f"ไม่สามารถยกเลิกใบสำคัญวันที่ {detail['doc_date_formatted']} ได้ เนื่องจากอยู่ในช่วงห้ามแก้ไขข้อมูล (ล็อกถึงวันที่ {detail['lock_date_dmy']})",
        )

    udt, tim = _today_yymmdd_hhmmss()
    params = {
        "yr": detail["year"],
        "cmp": detail["company_code"],
        "brn": detail["branch_code"],
        "dcd": detail["doc_code"],
        "dno": detail["doc_no"],
        "udt": udt,
        "tim": tim,
    }
    try:
        db.execute(
            text(
                """
                UPDATE iszdta."GSKGT1"
                SET "STSGT1" = 'I', "USRGT1" = 'WEBUSER', "UDTGT1" = :udt, "TIMGT1" = :tim
                WHERE "YARGT1" = :yr AND TRIM(COALESCE("CMPGT1", '')) = :cmp
                  AND TRIM(COALESCE("BRNGT1", '')) = :brn AND TRIM(COALESCE("DCDGT1", '')) = :dcd
                  AND "DNOGT1" = :dno
                """
            ),
            params,
        )
        db.execute(
            text(
                """
                UPDATE iszdta."GSKGMM"
                SET "STSGMM" = 'I', "USRGMM" = 'WEBUSER', "UDTGMM" = :udt, "TIMGMM" = :tim
                WHERE "YARGMM" = :yr AND TRIM(COALESCE("CMPGMM", '')) = :cmp
                  AND TRIM(COALESCE("BRNGMM", '')) = :brn AND TRIM(COALESCE("DCDGMM", '')) = :dcd
                  AND "DNOGMM" = :dno
                """
            ),
            params,
        )
        db.execute(
            text(
                """
                UPDATE iszdta."BIKPV1"
                SET "STSPV1" = 'I'
                WHERE "YARPV1" = :yr AND TRIM(COALESCE("CMPPV1", '')) = :cmp
                  AND TRIM(COALESCE("BRNPV1", '')) = :brn AND TRIM(COALESCE("RDCPV1", '')) = :dcd
                  AND "RDNPV1" = :dno
                """
            ),
            params,
        )
        db.execute(
            text(
                """
                UPDATE iszdta."BIKSV1"
                SET "STSSV1" = 'I'
                WHERE "YARSV1" = :yr AND TRIM(COALESCE("CMPSV1", '')) = :cmp
                  AND TRIM(COALESCE("BRNSV1", '')) = :brn AND TRIM(COALESCE("RDCSV1", '')) = :dcd
                  AND "RDNSV1" = :dno
                """
            ),
            params,
        )
        db.execute(
            text(
                """
                UPDATE iszdta."BIKAS2"
                SET "STSAS2" = 'I', "USRAS2" = 'WEBUSER', "UPDAS2" = :udt, "TIMAS2" = :tim
                WHERE TRIM(COALESCE("CMPAS2", '')) = :cmp
                  AND TRIM(COALESCE("BRNAS2", '')) = :brn AND TRIM(COALESCE("RDCAS2", '')) = :dcd
                  AND "RDNAS2" = :dno
                """
            ),
            {k: params[k] for k in ("cmp", "brn", "dcd", "dno", "udt", "tim")},
        )
        db.execute(
            text(
                """
                UPDATE iszdta."BIKPV2"
                SET "STSPV2" = 'I'
                WHERE "YARPV2" = :yr AND TRIM(COALESCE("CMPPV2", '')) = :cmp
                  AND TRIM(COALESCE("BRNPV2", '')) = :brn AND TRIM(COALESCE("RDCPV2", '')) = :dcd
                  AND "RDNPV2" = :dno
                """
            ),
            params,
        )
        db.commit()
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"ไม่สามารถยกเลิกใบสำคัญได้: {exc}")

    return {
        "status": "success",
        "message": f"ยกเลิกใบสำคัญเลขที่ {detail['doc_code']}-{detail['doc_no_formatted']} เรียบร้อยแล้ว",
        "company_code": detail["company_code"],
        "branch_code": detail["branch_code"],
        "doc_code": detail["doc_code"],
        "doc_no": detail["doc_no"],
        "doc_no_formatted": detail["doc_no_formatted"],
    }


def list_daily_transactions_legacy(
    db: Session,
    company_code: Optional[str] = None,
    search: Optional[str] = None,
    batch_no: Optional[int] = None,
    doc_code: Optional[str] = None,
    limit: int = 100,
    offset: int = 0,
) -> Dict[str, Any]:
    conds = ['COALESCE(TRIM(g."DCDGT1"), \'\') != \'\'']
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if company_code and company_code.strip() and company_code.strip().upper() != "ALL":
        conds.append('TRIM(COALESCE(g."CMPGT1", \'\')) = :cmp')
        params["cmp"] = company_code.strip()
    if batch_no is not None:
        conds.append('g."BNOGT1" = :bno')
        params["bno"] = int(batch_no)
    if doc_code and doc_code.strip() and doc_code.strip().upper() != "ALL":
        conds.append('TRIM(COALESCE(g."DCDGT1", \'\')) = :dcd')
        params["dcd"] = doc_code.strip().upper()
    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        conds.append(
            """(
                LPAD(CAST(COALESCE(g."DNOGT1", 0) AS TEXT), 6, '0') ILIKE :s
                OR CAST(COALESCE(g."DNOGT1", 0) AS TEXT) ILIKE :s
                OR TRIM(COALESCE(g."NARGT1", '')) ILIKE :s
                OR TRIM(COALESCE(g."PFXGT1", '')) ILIKE :s
                OR TRIM(COALESCE(g."AGPGT1", '') || '-' || COALESCE(g."ASGGT1", '') || '-' ||
                        COALESCE(g."ATPGT1", '') || '-' || COALESCE(g."ARNGT1", '')) ILIKE :s
            )"""
        )

    where_sql = " AND ".join(conds)
    total = db.execute(
        text(f'SELECT COUNT(*) FROM iszdta."GSKGT1" g WHERE {where_sql}'), params
    ).scalar() or 0

    rows = db.execute(
        text(
            f"""
            SELECT
                COALESCE(NULLIF(TRIM(g."STSGT1"), ''), 'A') AS status,
                CAST(COALESCE(g."YARGT1", 0) AS INTEGER) AS year,
                TRIM(COALESCE(g."CMPGT1", '')) AS company_code,
                TRIM(COALESCE(g."BRNGT1", '')) AS branch_code,
                CAST(COALESCE(g."PRDGT1", 0) AS INTEGER) AS period,
                TRIM(COALESCE(g."DCDGT1", '')) AS doc_code,
                CAST(COALESCE(g."DNOGT1", 0) AS INTEGER) AS doc_no,
                CAST(COALESCE(g."SEQGT1", 0) AS INTEGER) AS seq_no,
                CAST(COALESCE(g."BNOGT1", 0) AS INTEGER) AS batch_no,
                COALESCE(g."BATGT1", 0) AS batch_amount,
                CAST(COALESCE(g."DDTGT1", 0) AS INTEGER) AS doc_date,
                TRIM(COALESCE(g."NARGT1", '')) AS narration,
                TRIM(COALESCE(g."PFXGT1", '')) AS prefix_code,
                TRIM(COALESCE(g."AGPGT1", '')) AS acc_grp,
                TRIM(COALESCE(g."ASGGT1", '')) AS acc_subgrp,
                TRIM(COALESCE(g."ATPGT1", '')) AS acc_type_code,
                TRIM(COALESCE(g."ARNGT1", '')) AS acc_running,
                TRIM(COALESCE(a."TNMAC1", '')) AS thai_name,
                TRIM(COALESCE(a."ENMAC1", '')) AS eng_name,
                TRIM(COALESCE(g."DCRGT1", '')) AS debit_credit,
                COALESCE(g."AMTGT1", 0) AS amount,
                TRIM(COALESCE(g."CHQGT1", '')) AS cheque_no,
                TRIM(COALESCE(g."USRGT1", '')) AS user_id
            FROM iszdta."GSKGT1" g
            LEFT JOIN iszdta."GSKAC1" a
                ON TRIM(COALESCE(g."CMPGT1", '')) = TRIM(COALESCE(a."CMPAC1", ''))
               AND TRIM(COALESCE(g."AGPGT1", '')) = TRIM(COALESCE(a."AGPAC1", ''))
               AND TRIM(COALESCE(g."ASGGT1", '')) = TRIM(COALESCE(a."ASGAC1", ''))
               AND TRIM(COALESCE(g."ATPGT1", '')) = TRIM(COALESCE(a."ATPAC1", ''))
               AND TRIM(COALESCE(g."ARNGT1", '')) = TRIM(COALESCE(a."ARNAC1", ''))
            WHERE {where_sql}
            ORDER BY g."DDTGT1" DESC, g."DNOGT1" DESC, g."SEQGT1" ASC
            LIMIT :limit OFFSET :offset
            """
        ),
        params,
    ).mappings().fetchall()

    items = []
    tot_dr = 0.0
    tot_cr = 0.0
    for r in rows:
        it = dict(r)
        st = normalize_status(it.get("status"))
        it["status"] = st
        it["status_text"] = status_text(st)
        it["account_code"] = make_full_account_code(
            it.get("acc_grp"), it.get("acc_subgrp"), it.get("acc_type_code"), it.get("acc_running")
        )
        it["account_name"] = it.get("thai_name") or it.get("eng_name") or it["account_code"]
        it["doc_no_formatted"] = format_doc_no(it.get("doc_no"))
        it["doc_date_formatted"] = yymmdd_to_ddmmyy(it.get("doc_date"))
        it["amount"] = float(it.get("amount") or 0)
        it["batch_amount"] = float(it.get("batch_amount") or 0)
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


def list_journal_vouchers_legacy(
    db: Session,
    search: Optional[str] = None,
    doc_code: Optional[str] = None,
    company_code: Optional[str] = None,
    limit: int = 100,
    offset: int = 0,
) -> Dict[str, Any]:
    conds = ['COALESCE(TRIM(g."DCDGMM"), \'\') != \'\'']
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if company_code and company_code.strip() and company_code.strip().upper() != "ALL":
        conds.append('TRIM(COALESCE(g."CMPGMM", \'\')) = :cmp')
        params["cmp"] = company_code.strip()
    if doc_code and doc_code.strip() and doc_code.strip().upper() != "ALL":
        conds.append('TRIM(COALESCE(g."DCDGMM", \'\')) = :dcd')
        params["dcd"] = doc_code.strip().upper()
    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        conds.append(
            """(
                LPAD(CAST(COALESCE(g."DNOGMM", 0) AS TEXT), 6, '0') ILIKE :s
                OR CAST(COALESCE(g."DNOGMM", 0) AS TEXT) ILIKE :s
                OR TRIM(COALESCE(g."NARGMM", '')) ILIKE :s
                OR TRIM(COALESCE(g."AGPGMM", '') || '-' || COALESCE(g."ASGGMM", '') || '-' ||
                        COALESCE(g."ATPGMM", '') || '-' || COALESCE(g."ARNGMM", '')) ILIKE :s
            )"""
        )

    where_sql = " AND ".join(conds)
    total = db.execute(
        text(f'SELECT COUNT(*) FROM iszdta."GSKGMM" g WHERE {where_sql}'), params
    ).scalar() or 0

    rows = db.execute(
        text(
            f"""
            SELECT
                COALESCE(NULLIF(TRIM(g."STSGMM"), ''), 'A') AS status,
                TRIM(COALESCE(g."CMPGMM", '')) AS company_code,
                TRIM(COALESCE(g."BRNGMM", '')) AS branch_code,
                TRIM(COALESCE(g."DCDGMM", '')) AS doc_code,
                CAST(COALESCE(g."DNOGMM", 0) AS INTEGER) AS doc_no,
                CAST(COALESCE(g."SEQGMM", 0) AS INTEGER) AS seq_no,
                CAST(COALESCE(g."DDTGMM", 0) AS INTEGER) AS doc_date,
                TRIM(COALESCE(g."AGPGMM", '')) AS acc_grp,
                TRIM(COALESCE(g."ASGGMM", '')) AS acc_subgrp,
                TRIM(COALESCE(g."ATPGMM", '')) AS acc_type_code,
                TRIM(COALESCE(g."ARNGMM", '')) AS acc_running,
                TRIM(COALESCE(a."ENMAC1", '')) AS eng_name,
                TRIM(COALESCE(a."TNMAC1", '')) AS thai_name,
                TRIM(COALESCE(g."NARGMM", '')) AS narration,
                TRIM(COALESCE(g."DCRGMM", '')) AS debit_credit,
                COALESCE(g."AMTGMM", 0) AS amount
            FROM iszdta."GSKGMM" g
            LEFT JOIN iszdta."GSKAC1" a
                ON TRIM(COALESCE(g."CMPGMM", '')) = TRIM(COALESCE(a."CMPAC1", ''))
               AND TRIM(COALESCE(g."AGPGMM", '')) = TRIM(COALESCE(a."AGPAC1", ''))
               AND TRIM(COALESCE(g."ASGGMM", '')) = TRIM(COALESCE(a."ASGAC1", ''))
               AND TRIM(COALESCE(g."ATPGMM", '')) = TRIM(COALESCE(a."ATPAC1", ''))
               AND TRIM(COALESCE(g."ARNGMM", '')) = TRIM(COALESCE(a."ARNAC1", ''))
            WHERE {where_sql}
            ORDER BY g."DDTGMM" DESC, g."DNOGMM" DESC, g."SEQGMM" ASC
            LIMIT :limit OFFSET :offset
            """
        ),
        params,
    ).mappings().fetchall()

    items = []
    tot_dr = 0.0
    tot_cr = 0.0
    for r in rows:
        it = dict(r)
        st = normalize_status(it.get("status"))
        it["status"] = st
        it["status_text"] = status_text(st)
        it["account_code"] = make_full_account_code(
            it.get("acc_grp"), it.get("acc_subgrp"), it.get("acc_type_code"), it.get("acc_running")
        )
        it["account_name"] = it.get("thai_name") or it.get("eng_name") or it["account_code"]
        it["doc_no_formatted"] = format_doc_no(it.get("doc_no"))
        it["doc_date_formatted"] = yymmdd_to_ddmmyy(it.get("doc_date"))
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


def get_universal_voucher_legacy(
    db: Session,
    doc_no: int,
    doc_code: Optional[str] = None,
    company_code: Optional[str] = None,
    branch_code: Optional[str] = None,
) -> Dict[str, Any]:
    def _query(table_name: str, sfx: str):
        conds = [f'g."DNO{sfx}" = :dno']
        params: Dict[str, Any] = {"dno": int(doc_no)}
        if doc_code and doc_code.strip() and doc_code.strip().upper() != "ALL":
            conds.append(f'TRIM(COALESCE(g."DCD{sfx}", \'\')) = :dcd')
            params["dcd"] = doc_code.strip().upper()
        if company_code and company_code.strip() and company_code.strip().upper() != "ALL":
            conds.append(f'TRIM(COALESCE(g."CMP{sfx}", \'\')) = :cmp')
            params["cmp"] = company_code.strip()
        if branch_code and branch_code.strip() and branch_code.strip().upper() != "ALL":
            conds.append(f'TRIM(COALESCE(g."BRN{sfx}", \'\')) = :brn')
            params["brn"] = branch_code.strip()
        return db.execute(
            text(
                f"""
                SELECT
                    COALESCE(NULLIF(TRIM(g."STS{sfx}"), ''), 'A') AS status,
                    CAST(COALESCE(g."YAR{sfx}", 0) AS INTEGER) AS year,
                    TRIM(COALESCE(g."CMP{sfx}", '')) AS company_code,
                    TRIM(COALESCE(g."BRN{sfx}", '')) AS branch_code,
                    CAST(COALESCE(g."PRD{sfx}", 0) AS INTEGER) AS period,
                    TRIM(COALESCE(g."DCD{sfx}", '')) AS doc_code,
                    CAST(COALESCE(g."DNO{sfx}", 0) AS INTEGER) AS doc_no,
                    CAST(COALESCE(g."SEQ{sfx}", 0) AS INTEGER) AS seq_no,
                    CAST(COALESCE(g."BNO{sfx}", 0) AS INTEGER) AS batch_no,
                    COALESCE(g."BAT{sfx}", 0) AS batch_amount,
                    CAST(COALESCE(g."DDT{sfx}", 0) AS INTEGER) AS doc_date,
                    TRIM(COALESCE(g."NAR{sfx}", '')) AS narration,
                    TRIM(COALESCE(g."PFX{sfx}", '')) AS prefix_code,
                    TRIM(COALESCE(g."AGP{sfx}", '')) AS acc_grp,
                    TRIM(COALESCE(g."ASG{sfx}", '')) AS acc_subgrp,
                    TRIM(COALESCE(g."ATP{sfx}", '')) AS acc_type_code,
                    TRIM(COALESCE(g."ARN{sfx}", '')) AS acc_running,
                    TRIM(COALESCE(a."TNMAC1", '')) AS thai_name,
                    TRIM(COALESCE(a."ENMAC1", '')) AS eng_name,
                    TRIM(COALESCE(g."DCR{sfx}", '')) AS debit_credit,
                    COALESCE(g."AMT{sfx}", 0) AS amount,
                    TRIM(COALESCE(g."CHQ{sfx}", '')) AS cheque_no,
                    TRIM(COALESCE(g."USR{sfx}", '')) AS user_id
                FROM iszdta."{table_name}" g
                LEFT JOIN iszdta."GSKAC1" a
                    ON TRIM(COALESCE(g."CMP{sfx}", '')) = TRIM(COALESCE(a."CMPAC1", ''))
                   AND TRIM(COALESCE(g."AGP{sfx}", '')) = TRIM(COALESCE(a."AGPAC1", ''))
                   AND TRIM(COALESCE(g."ASG{sfx}", '')) = TRIM(COALESCE(a."ASGAC1", ''))
                   AND TRIM(COALESCE(g."ATP{sfx}", '')) = TRIM(COALESCE(a."ATPAC1", ''))
                   AND TRIM(COALESCE(g."ARN{sfx}", '')) = TRIM(COALESCE(a."ARNAC1", ''))
                WHERE {" AND ".join(conds)}
                ORDER BY g."YAR{sfx}" DESC, g."CMP{sfx}" ASC, g."BRN{sfx}" ASC, g."SEQ{sfx}" ASC
                """
            ),
            params,
        ).mappings().fetchall()

    rows = _query("GSKGT1", "GT1")
    source = "DAILY"
    if not rows:
        rows = _query("GSKGMM", "GMM")
        source = "POSTED"
    if not rows:
        raise HTTPException(status_code=404, detail=f"ไม่พบข้อมูลใบสำคัญเลขที่ {format_doc_no(doc_no)}")

    first = dict(rows[0])
    # Restrict to single voucher (same year, cmp, brn, dcd)
    rows = [
        r for r in rows
        if r["year"] == first["year"]
        and r["company_code"] == first["company_code"]
        and r["branch_code"] == first["branch_code"]
        and r["doc_code"] == first["doc_code"]
    ]
    cmp_map = {c["code"]: c["name"] for c in list_companies(db)["items"]}
    brn_map = {b["code"]: b["name"] for b in list_branches_for_company(db, first["company_code"])}

    lines = []
    tot_dr = 0.0
    tot_cr = 0.0
    for r in rows:
        it = dict(r)
        st = normalize_status(it.get("status"))
        it["status"] = st
        it["status_text"] = status_text(st)
        it["account_code"] = make_full_account_code(
            it.get("acc_grp"), it.get("acc_subgrp"), it.get("acc_type_code"), it.get("acc_running")
        )
        it["account_name"] = it.get("thai_name") or it.get("eng_name") or it["account_code"]
        it["doc_date_formatted"] = yymmdd_to_ddmmyy(it.get("doc_date"))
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
    brn_code = first.get("branch_code") or "00"
    return {
        "source": source,
        "doc_no": int(doc_no),
        "doc_no_formatted": format_doc_no(doc_no),
        "doc_code": first.get("doc_code", ""),
        "doc_date": first.get("doc_date"),
        "doc_date_formatted": yymmdd_to_ddmmyy(first.get("doc_date")),
        "company_code": cmp_code,
        "company_name": cmp_map.get(cmp_code, cmp_code),
        "branch_code": brn_code,
        "branch_name": brn_map.get(brn_code, brn_code),
        "batch_no": first.get("batch_no") or 0,
        "batch_amount": float(first.get("batch_amount") or 0),
        "prefix_code": first.get("prefix_code") or "0000",
        "narration": first.get("narration", ""),
        "total_debit": round(tot_dr, 2),
        "total_credit": round(tot_cr, 2),
        "difference": diff,
        "is_balanced": diff == 0.0,
        "user_id": first.get("user_id", ""),
        "lines": lines,
    }
