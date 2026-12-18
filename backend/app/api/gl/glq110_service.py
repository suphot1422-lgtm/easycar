"""
GLQ110 Monthly General Ledger Inquiry, Trial Balance & Account Detail Service.
All queries target PostgreSQL schema `iszdta` with exact B/S vs P&L math,
strict `YARTYY` year filtering, normalized status (`A`/`I` -> ปกติ/ยกเลิก),
and pure Thai response labels.
"""
from typing import Any, Dict, List, Optional, Tuple
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.gl.gl_common import (
    ACT_CODE_LABELS,
    STT_CODE_LABELS,
    ebcdic_order_expr,
    list_companies,
    load_prefix_name_map,
    make_compact_account_code,
    make_full_account_code,
    normalize_prefix,
    normalize_status,
    normalize_year2,
    parse_account_parts,
    status_text,
    yymmdd_to_ddmmyy,
)
from app.api.gl.gl_reports_common import (
    calc_12month_movements,
    calc_period_bf,
    calc_tb_period_and_ytd,
    format_doc_no,
    parse_optional_date,
)


def format_prefix_code(raw_pfx: Optional[str]) -> str:
    """Format 4/6-char prefix ('0000' -> '00-00', '000102' -> '00-01-02')."""
    if not raw_pfx:
        return "00-00"
    clean = str(raw_pfx).replace("-", "").strip()
    if not clean:
        return "00-00"
    div = clean[0:2].ljust(2, "0")
    dep = clean[2:4].ljust(2, "0") if len(clean) >= 4 else "00"
    sec = clean[4:6].strip() if len(clean) > 4 else ""
    return f"{div}-{dep}-{sec}" if sec else f"{div}-{dep}"


def resolve_company_name(db: Session, company_code: str) -> str:
    cmp_c = (company_code or "").strip().upper()
    if not cmp_c:
        return ""
    row = db.execute(
        text(
            """
            SELECT TRIM(COALESCE("TNMORG", '')) AS tnm,
                   TRIM(COALESCE("ENMORG", '')) AS enm
            FROM iszdta."GSKORG"
            WHERE TRIM(COALESCE("CMPORG", '')) = :cmp
              AND COALESCE(TRIM("DIVORG"), '') = ''
              AND COALESCE(TRIM("DEPORG"), '') = ''
              AND COALESCE(TRIM("SECORG"), '') = ''
            LIMIT 1
            """
        ),
        {"cmp": cmp_c},
    ).mappings().fetchone()
    if row:
        return row["tnm"] or row["enm"] or cmp_c
    return f"บริษัท {cmp_c}"


def _resolve_latest_year_and_period(
    db: Session,
    company_code: str,
) -> Tuple[List[int], int, int]:
    """Derive available 2-digit years plus default_year and default_period from active data."""
    cmp_c = (company_code or "99").strip().upper()
    yr_rows = db.execute(
        text(
            """
            SELECT DISTINCT CAST(yr AS INTEGER) AS yr FROM (
                SELECT "YARGMM" AS yr FROM iszdta."GSKGMM"
                WHERE TRIM(COALESCE("CMPGMM", '')) = :cmp AND "YARGMM" IS NOT NULL AND "YARGMM" > 0
                UNION
                SELECT "YARTYY" AS yr FROM iszdta."GSKTYY"
                WHERE TRIM(COALESCE("CMPTYY", '')) = :cmp AND "YARTYY" IS NOT NULL AND "YARTYY" > 0
                UNION
                SELECT "YARDTE" AS yr FROM iszdta."GSKDTE"
                WHERE TRIM(COALESCE("CMPDTE", '')) = :cmp AND "YARDTE" IS NOT NULL AND "YARDTE" > 0
            ) sub
            ORDER BY yr DESC
            """
        ),
        {"cmp": cmp_c},
    ).fetchall()

    if not yr_rows:
        yr_rows = db.execute(
            text(
                """
                SELECT DISTINCT CAST(yr AS INTEGER) AS yr FROM (
                    SELECT "YARGMM" AS yr FROM iszdta."GSKGMM" WHERE "YARGMM" IS NOT NULL AND "YARGMM" > 0
                    UNION
                    SELECT "YARTYY" AS yr FROM iszdta."GSKTYY" WHERE "YARTYY" IS NOT NULL AND "YARTYY" > 0
                    UNION
                    SELECT "YARDTE" AS yr FROM iszdta."GSKDTE" WHERE "YARDTE" IS NOT NULL AND "YARDTE" > 0
                ) sub
                ORDER BY yr DESC
                """
            )
        ).fetchall()

    years = sorted({int(r[0]) % 100 for r in yr_rows if r[0] is not None and int(r[0]) > 0}, reverse=True)

    # Latest active year/period in GSKGMM for this company
    gmm_latest = db.execute(
        text(
            """
            SELECT CAST("YARGMM" AS INTEGER) AS yr, CAST("PRDGMM" AS INTEGER) AS prd
            FROM iszdta."GSKGMM"
            WHERE TRIM(COALESCE("CMPGMM", '')) = :cmp
              AND COALESCE(NULLIF(TRIM("STSGMM"), ''), 'A') != 'I'
              AND "YARGMM" IS NOT NULL AND "YARGMM" > 0
              AND "PRDGMM" IS NOT NULL AND "PRDGMM" BETWEEN 1 AND 12
            ORDER BY "YARGMM" DESC, "PRDGMM" DESC
            LIMIT 1
            """
        ),
        {"cmp": cmp_c},
    ).mappings().fetchone()

    if gmm_latest:
        def_yr = int(gmm_latest["yr"]) % 100
        def_prd = max(1, min(12, int(gmm_latest["prd"])))
        if def_yr not in years:
            years = sorted(set(years) | {def_yr}, reverse=True)
        return years, def_yr, def_prd

    # Fallback: latest non-zero period in GSKTYY for latest year
    def_yr = years[0] if years else 26
    def_prd = 1
    p_cols = ", ".join(
        f'SUM(CASE WHEN COALESCE("A{m:02d}TYY", 0) != 0 THEN 1 ELSE 0 END) AS p{m:02d}'
        for m in range(1, 13)
    )
    tyy_row = db.execute(
        text(
            f"""
            SELECT {p_cols}
            FROM iszdta."GSKTYY"
            WHERE TRIM(COALESCE("CMPTYY", '')) = :cmp
              AND "YARTYY" = :yr
              AND COALESCE(NULLIF(TRIM("STSTYY"), ''), 'A') != 'I'
            """
        ),
        {"cmp": cmp_c, "yr": def_yr},
    ).mappings().fetchone()
    if tyy_row:
        for m in range(12, 0, -1):
            if int(tyy_row.get(f"p{m:02d}") or 0) > 0:
                def_prd = m
                break

    if not years:
        years = [def_yr]
    return years, def_yr, def_prd


def get_glq110_metadata(db: Session, company_code: str = "99") -> Dict[str, Any]:
    """Return dynamic companies, branches, prefixes, doc_codes, years, default_year, default_period."""
    cmp_c = (company_code or "99").strip().upper()

    # 1. Dynamic companies (GSKORG L1)
    companies = list_companies(db)["items"]

    # 2. Branches (GSKORG L2)
    div_order = ebcdic_order_expr('"DIVORG"')
    branches_rows = db.execute(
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
            ORDER BY {div_order}
            """
        ),
        {"cmp": cmp_c},
    ).mappings().fetchall()
    branches = []
    for r in branches_rows:
        st = normalize_status(r["status"])
        tnm, enm = r["thai_name"] or "", r["eng_name"] or ""
        branches.append(
            {
                "code": r["code"],
                "thai_name": tnm,
                "eng_name": enm,
                "name": tnm or enm or r["code"],
                "status": st,
                "status_text": status_text(st),
            }
        )

    # 3. Prefixes (GSKORG L3/L4)
    pfx_order = ", ".join(
        [
            ebcdic_order_expr('"DIVORG"'),
            ebcdic_order_expr('"DEPORG"'),
            ebcdic_order_expr('"SECORG"'),
        ]
    )
    prefix_rows = db.execute(
        text(
            f"""
            SELECT
                COALESCE(NULLIF(TRIM("STSORG"), ''), 'A') AS status,
                TRIM(COALESCE("DIVORG", '00')) AS div_code,
                TRIM(COALESCE("DEPORG", '00')) AS dep_code,
                TRIM(COALESCE("SECORG", '')) AS sec_code,
                TRIM(COALESCE("TNMORG", '')) AS thai_name,
                TRIM(COALESCE("ENMORG", '')) AS eng_name
            FROM iszdta."GSKORG"
            WHERE TRIM(COALESCE("CMPORG", '')) = :cmp
              AND COALESCE(TRIM("DIVORG"), '') != ''
              AND COALESCE(TRIM("DEPORG"), '') != ''
            ORDER BY {pfx_order}
            """
        ),
        {"cmp": cmp_c},
    ).mappings().fetchall()
    prefixes: List[Dict[str, Any]] = []
    seen_pfx = set()
    for r in prefix_rows:
        raw_code = f"{r['div_code']}{r['dep_code']}{r['sec_code']}".strip()
        if not raw_code or raw_code in seen_pfx:
            continue
        seen_pfx.add(raw_code)
        st = normalize_status(r["status"])
        tnm, enm = r["thai_name"] or "", r["eng_name"] or ""
        prefixes.append(
            {
                "raw_code": raw_code,
                "formatted_code": format_prefix_code(raw_code),
                "thai_name": tnm,
                "eng_name": enm,
                "name": tnm or enm or raw_code,
                "status": st,
                "status_text": status_text(st),
            }
        )

    # 4. Document codes from BIKCDE ('DC') merged with active GSKGMM counts
    doc_counts_rows = db.execute(
        text(
            """
            SELECT
                TRIM("DCDGMM") AS doc_code,
                COUNT(*) AS tx_count,
                COUNT(DISTINCT "DNOGMM") AS voucher_count
            FROM iszdta."GSKGMM"
            WHERE TRIM(COALESCE("CMPGMM", '')) = :cmp
              AND COALESCE(TRIM("DCDGMM"), '') != ''
              AND COALESCE(NULLIF(TRIM("STSGMM"), ''), 'A') != 'I'
            GROUP BY TRIM("DCDGMM")
            """
        ),
        {"cmp": cmp_c},
    ).mappings().fetchall()
    doc_count_map = {
        r["doc_code"]: {
            "tx_count": int(r["tx_count"] or 0),
            "voucher_count": int(r["voucher_count"] or 0),
        }
        for r in doc_counts_rows
    }

    dc_order = ebcdic_order_expr('"CNOCDE"')
    dc_rows = db.execute(
        text(
            f"""
            SELECT
                COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') AS status,
                TRIM("CNOCDE") AS doc_code,
                TRIM(COALESCE("TNMCDE", '')) AS thai_name,
                TRIM(COALESCE("ENMCDE", '')) AS eng_name
            FROM iszdta."BIKCDE"
            WHERE TRIM(COALESCE("FMTCDE", '')) = '1'
              AND TRIM(COALESCE("CIDCDE", '')) = 'DC'
              AND COALESCE(TRIM("CNOCDE"), '') != ''
            ORDER BY {dc_order}
            """
        )
    ).mappings().fetchall()
    doc_codes: List[Dict[str, Any]] = []
    seen_dc = set()
    for r in dc_rows:
        dc = r["doc_code"]
        if dc in seen_dc:
            continue
        seen_dc.add(dc)
        st = normalize_status(r["status"])
        stats = doc_count_map.get(dc, {"tx_count": 0, "voucher_count": 0})
        doc_codes.append(
            {
                "doc_code": dc,
                "thai_name": r["thai_name"],
                "eng_name": r["eng_name"],
                "tx_count": stats["tx_count"],
                "voucher_count": stats["voucher_count"],
                "status": st,
                "status_text": status_text(st),
            }
        )
    for dc, stats in doc_count_map.items():
        if dc not in seen_dc:
            doc_codes.append(
                {
                    "doc_code": dc,
                    "thai_name": f"เอกสารรหัส {dc}",
                    "eng_name": dc,
                    "tx_count": stats["tx_count"],
                    "voucher_count": stats["voucher_count"],
                    "status": "A",
                    "status_text": status_text("A"),
                }
            )
    doc_codes.sort(key=lambda x: (0 if x["tx_count"] > 0 else 1, x["doc_code"]))

    years, default_year, default_period = _resolve_latest_year_and_period(db, cmp_c)

    return {
        "company_code": cmp_c,
        "company_name": resolve_company_name(db, cmp_c),
        "companies": companies,
        "branches": branches,
        "prefixes": prefixes,
        "doc_codes": doc_codes,
        "years": years,
        "default_year": default_year,
        "default_period": default_period,
    }


def _append_account_filter(
    conditions: List[str],
    params: Dict[str, Any],
    alias: str,
    suffix: str,
    raw_account: Optional[str],
) -> None:
    """Filter strictly by entered account hierarchy parts (AGP, ASG, ATP, ARN)."""
    if not raw_account or not raw_account.strip():
        return
    grp, subgrp, typ, run = parse_account_parts(raw_account.strip())
    if grp:
        conditions.append(f'TRIM(COALESCE({alias}"AGP{suffix}", \'\')) = :acc_grp')
        params["acc_grp"] = grp
    if subgrp:
        conditions.append(f'TRIM(COALESCE({alias}"ASG{suffix}", \'\')) = :acc_subgrp')
        params["acc_subgrp"] = subgrp
    if typ:
        if len(typ) >= 2:
            conditions.append(f'TRIM(COALESCE({alias}"ATP{suffix}", \'\')) = :acc_typ')
            params["acc_typ"] = typ
        else:
            conditions.append(f'TRIM(COALESCE({alias}"ATP{suffix}", \'\')) LIKE :acc_typ')
            params["acc_typ"] = f"{typ}%"
    if run:
        if len(run) >= 2:
            conditions.append(f'TRIM(COALESCE({alias}"ARN{suffix}", \'\')) = :acc_run')
            params["acc_run"] = run
        else:
            conditions.append(f'TRIM(COALESCE({alias}"ARN{suffix}", \'\')) LIKE :acc_run')
            params["acc_run"] = f"{run}%"


def get_trial_balance(
    db: Session,
    period: int = 1,
    year: int = 26,
    mode: str = "F4",
    search: Optional[str] = None,
    company_code: Optional[str] = "99",
    prefix_code: Optional[str] = None,
    start_account: Optional[str] = None,
    limit: int = 300,
    offset: int = 0,
) -> Dict[str, Any]:
    """
    GLQ110 F4 (Trial Balance By Prefix) & F5 (Trial Balance By Company) on GSKTYY.
    Fixes:
      - Strictly filters YARTYY = :yr
      - Exact STTAC1='B' vs 'P' calculation via calc_tb_period_and_ytd
      - Normalized status ('A' -> ปกติ, 'I' -> ยกเลิก)
      - Full-dataset grand totals regardless of limit/offset
    """
    yr2 = normalize_year2(year)
    eff_period = max(1, min(12, int(period))) if int(period) > 0 else 0
    cmp_c = (company_code or "").strip().upper()
    mode_u = (mode or "F4").strip().upper()

    conditions = [
        't."YARTYY" = :yr',
        't."AGPTYY" IS NOT NULL',
        "TRIM(COALESCE(t.\"AGPTYY\", '')) != ''",
        "COALESCE(NULLIF(TRIM(t.\"STSTYY\"), ''), 'A') != 'I'",
    ]
    params: Dict[str, Any] = {"yr": yr2}

    if cmp_c and cmp_c != "ALL":
        conditions.append('TRIM(COALESCE(t."CMPTYY", \'\')) = :cmp')
        params["cmp"] = cmp_c

    norm_pfx = normalize_prefix(prefix_code)
    if norm_pfx and norm_pfx.upper() != "ALL":
        conditions.append("REPLACE(TRIM(COALESCE(t.\"PFXTYY\", '')), '-', '') = :pfx")
        params["pfx"] = norm_pfx

    _append_account_filter(conditions, params, "t.", "TYY", start_account)

    if search and search.strip():
        raw_s = search.strip()
        params["s"] = f"%{raw_s}%"
        params["s_compact"] = f"%{raw_s.replace('-', '')}%"
        conditions.append(
            """(
                TRIM(COALESCE(t."AGPTYY",'') || '-' || COALESCE(t."ASGTYY",'') || '-' ||
                     COALESCE(t."ATPTYY",'') || '-' || COALESCE(t."ARNTYY",'')) ILIKE :s
                OR (TRIM(COALESCE(t."AGPTYY",'')) || TRIM(COALESCE(t."ASGTYY",'')) ||
                    TRIM(COALESCE(t."ATPTYY",'')) || TRIM(COALESCE(t."ARNTYY",''))) ILIKE :s_compact
                OR TRIM(COALESCE(a."TNMAC1", '')) ILIKE :s
                OR TRIM(COALESCE(a."ENMAC1", '')) ILIKE :s
                OR TRIM(COALESCE(t."PFXTYY", '')) ILIKE :s_compact
            )"""
        )

    where_clause = " AND ".join(conditions)
    order_clause = (
        't."CMPTYY" ASC, t."AGPTYY" ASC, t."ASGTYY" ASC, '
        't."ATPTYY" ASC, t."ARNTYY" ASC, t."PFXTYY" ASC'
    )

    a_cols = ", ".join(f'COALESCE(t."A{m:02d}TYY", 0) AS "A{m:02d}TYY"' for m in range(1, 13))
    rows = db.execute(
        text(
            f"""
            SELECT
                COALESCE(NULLIF(TRIM(t."STSTYY"), ''), 'A') AS status,
                t."YARTYY" AS year,
                TRIM(COALESCE(t."CMPTYY", '')) AS company_code,
                TRIM(COALESCE(t."PFXTYY", '')) AS raw_prefix_code,
                TRIM(COALESCE(t."AGPTYY", '')) AS acc_grp,
                TRIM(COALESCE(t."ASGTYY", '')) AS acc_subgrp,
                TRIM(COALESCE(t."ATPTYY", '')) AS acc_type_code,
                TRIM(COALESCE(t."ARNTYY", '')) AS acc_running,
                TRIM(COALESCE(a."TNMAC1", '')) AS thai_name,
                TRIM(COALESCE(a."ENMAC1", '')) AS eng_name,
                COALESCE(NULLIF(TRIM(a."ACTAC1"), ''), NULLIF(TRIM(t."ACTTYY"), ''), 'R') AS ac_code,
                COALESCE(NULLIF(TRIM(a."STTAC1"), ''), NULLIF(TRIM(t."STTTYY"), ''), 'B') AS sc_code,
                COALESCE(t."BFATYY", 0) AS "BFATYY",
                {a_cols}
            FROM iszdta."GSKTYY" t
            LEFT JOIN iszdta."GSKAC1" a
                ON TRIM(COALESCE(t."CMPTYY", '')) = TRIM(COALESCE(a."CMPAC1", ''))
               AND TRIM(COALESCE(t."AGPTYY", '')) = TRIM(COALESCE(a."AGPAC1", ''))
               AND TRIM(COALESCE(t."ASGTYY", '')) = TRIM(COALESCE(a."ASGAC1", ''))
               AND TRIM(COALESCE(t."ATPTYY", '')) = TRIM(COALESCE(a."ATPAC1", ''))
               AND TRIM(COALESCE(t."ARNTYY", '')) = TRIM(COALESCE(a."ARNAC1", ''))
            WHERE {where_clause}
            ORDER BY {order_clause}
            """
        ),
        params,
    ).mappings().fetchall()

    prefix_name_map = load_prefix_name_map(db, cmp_c or "99")
    total_cur_dr = 0.0
    total_cur_cr = 0.0
    total_ytd_dr = 0.0
    total_ytd_cr = 0.0

    def _finalize_tb_entry(
        base: Dict[str, Any], cur_amt: float, ytd_amt: float, bfat: float
    ) -> Dict[str, Any]:
        c_val = round(cur_amt, 2)
        y_val = round(ytd_amt, 2)
        return {
            **base,
            "brought_forward": round(bfat, 2),
            "current_month_amount": c_val,
            "ytd_amount": y_val,
            "period_movement": c_val,
            "balance_amount": y_val,
            "current_debit": c_val if c_val > 0 else 0.0,
            "current_credit": round(abs(c_val), 2) if c_val < 0 else 0.0,
            "ytd_debit": y_val if y_val > 0 else 0.0,
            "ytd_credit": round(abs(y_val), 2) if y_val < 0 else 0.0,
        }

    if mode_u == "F5":
        agg_buckets: Dict[Tuple[str, str, str, str, str], Dict[str, Any]] = {}
        for r in rows:
            sc_code = (r["sc_code"] or "B").strip().upper() or "B"
            ac_code = (r["ac_code"] or "R").strip().upper() or "R"
            cur_amt, ytd_amt = calc_tb_period_and_ytd(r, eff_period, sc_code)
            key = (
                r["company_code"],
                r["acc_grp"],
                r["acc_subgrp"],
                r["acc_type_code"],
                r["acc_running"],
            )
            bucket = agg_buckets.get(key)
            if bucket is None:
                st = normalize_status(r["status"])
                acc_code = make_full_account_code(
                    r["acc_grp"], r["acc_subgrp"], r["acc_type_code"], r["acc_running"]
                )
                acc_name = r["thai_name"] or r["eng_name"] or acc_code
                bucket = {
                    "base": {
                        "status": st,
                        "status_text": status_text(st),
                        "year": int(r["year"] or yr2),
                        "company_code": r["company_code"],
                        "raw_prefix_code": "",
                        "prefix_code": "",
                        "prefix_code_raw": "",
                        "prefix_name": "",
                        "acc_grp": r["acc_grp"],
                        "acc_subgrp": r["acc_subgrp"],
                        "acc_type_code": r["acc_type_code"],
                        "acc_running": r["acc_running"],
                        "account_code": acc_code,
                        "compact_account_code": make_compact_account_code(
                            r["acc_grp"], r["acc_subgrp"], r["acc_type_code"], r["acc_running"]
                        ),
                        "thai_name": r["thai_name"],
                        "eng_name": r["eng_name"],
                        "account_name": acc_name,
                        "ac_code": ac_code,
                        "act_code": ac_code,
                        "act_label": ACT_CODE_LABELS.get(ac_code, ac_code),
                        "sc_code": sc_code,
                        "stt_code": sc_code,
                        "stt_label": STT_CODE_LABELS.get(sc_code, sc_code),
                        "account_type": ac_code,
                    },
                    "cur": 0.0,
                    "ytd": 0.0,
                    "bfat": 0.0,
                }
                agg_buckets[key] = bucket
            bucket["cur"] += cur_amt
            bucket["ytd"] += ytd_amt
            bucket["bfat"] += float(r["BFATYY"] or 0.0)

        all_f5 = list(agg_buckets.values())
        total = len(all_f5)
        for b in all_f5:
            c_val = round(b["cur"], 2)
            y_val = round(b["ytd"], 2)
            if c_val >= 0:
                total_cur_dr += c_val
            else:
                total_cur_cr += abs(c_val)
            if y_val >= 0:
                total_ytd_dr += y_val
            else:
                total_ytd_cr += abs(y_val)

        paged_items = [
            _finalize_tb_entry(b["base"], b["cur"], b["ytd"], b["bfat"])
            for b in all_f5[offset : offset + limit]
        ]
    else:
        total = len(rows)
        paged_items = []
        slice_end = offset + limit
        for idx, r in enumerate(rows):
            sc_code = (r["sc_code"] or "B").strip().upper() or "B"
            ac_code = (r["ac_code"] or "R").strip().upper() or "R"
            cur_amt, ytd_amt = calc_tb_period_and_ytd(r, eff_period, sc_code)

            if cur_amt >= 0:
                total_cur_dr += cur_amt
            else:
                total_cur_cr += abs(cur_amt)
            if ytd_amt >= 0:
                total_ytd_dr += ytd_amt
            else:
                total_ytd_cr += abs(ytd_amt)

            if offset <= idx < slice_end:
                st = normalize_status(r["status"])
                raw_pfx = r["raw_prefix_code"] or "0000"
                pfx_raw_clean = normalize_prefix(raw_pfx)
                acc_code = make_full_account_code(
                    r["acc_grp"], r["acc_subgrp"], r["acc_type_code"], r["acc_running"]
                )
                acc_name = r["thai_name"] or r["eng_name"] or acc_code
                paged_items.append(
                    _finalize_tb_entry(
                        {
                            "status": st,
                            "status_text": status_text(st),
                            "year": int(r["year"] or yr2),
                            "company_code": r["company_code"],
                            "raw_prefix_code": raw_pfx,
                            "prefix_code": format_prefix_code(raw_pfx),
                            "prefix_code_raw": pfx_raw_clean,
                            "prefix_name": prefix_name_map.get(pfx_raw_clean, ""),
                            "acc_grp": r["acc_grp"],
                            "acc_subgrp": r["acc_subgrp"],
                            "acc_type_code": r["acc_type_code"],
                            "acc_running": r["acc_running"],
                            "account_code": acc_code,
                            "compact_account_code": make_compact_account_code(
                                r["acc_grp"], r["acc_subgrp"], r["acc_type_code"], r["acc_running"]
                            ),
                            "thai_name": r["thai_name"],
                            "eng_name": r["eng_name"],
                            "account_name": acc_name,
                            "ac_code": ac_code,
                            "act_code": ac_code,
                            "act_label": ACT_CODE_LABELS.get(ac_code, ac_code),
                            "sc_code": sc_code,
                            "stt_code": sc_code,
                            "stt_label": STT_CODE_LABELS.get(sc_code, sc_code),
                            "account_type": ac_code,
                        },
                        cur_amt,
                        ytd_amt,
                        float(r["BFATYY"] or 0.0),
                    )
                )

    active_prefix_name = prefix_name_map.get(
        norm_pfx, "ส่วนกลาง" if norm_pfx == "0000" else ""
    )

    return {
        "mode": mode_u,
        "period": eff_period,
        "year": yr2,
        "company_code": cmp_c or "99",
        "company_name": resolve_company_name(db, cmp_c or "99"),
        "prefix_code": format_prefix_code(norm_pfx) if norm_pfx else "",
        "prefix_name": active_prefix_name,
        "total": total,
        "total_current_debit": round(total_cur_dr, 2),
        "total_current_credit": round(total_cur_cr, 2),
        "total_ytd_debit": round(total_ytd_dr, 2),
        "total_ytd_credit": round(total_ytd_cr, 2),
        "total_debit_balance": round(total_ytd_dr, 2),
        "total_credit_balance": round(total_ytd_cr, 2),
        "items": paged_items,
        "limit": limit,
        "offset": offset,
    }


def get_glq110_f2_by_doc(
    db: Session,
    company_code: str = "99",
    branch_code: Optional[str] = "00",
    year: int = 26,
    period: int = 1,
    doc_code: Optional[str] = None,
    doc_no: Optional[str] = None,
    doc_date: Optional[str] = None,
    prefix_code: Optional[str] = None,
    account_code: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = 500,
    offset: int = 0,
) -> Dict[str, Any]:
    """GLQ110 F2 - G/L By Document Code on GSKGMM with voucher grouping & full grand totals."""
    cmp_c = (company_code or "99").strip().upper()
    yr2 = normalize_year2(year)
    dcd = (doc_code or "").strip().upper()

    doc_name = "ทุกประเภทเอกสาร"
    if dcd and dcd != "ALL":
        dc_row = db.execute(
            text(
                """
                SELECT TRIM(COALESCE("TNMCDE", '')) AS thai_name
                FROM iszdta."BIKCDE"
                WHERE TRIM(COALESCE("CIDCDE", '')) = 'DC'
                  AND TRIM(COALESCE("CNOCDE", '')) = :dcd
                LIMIT 1
                """
            ),
            {"dcd": dcd},
        ).mappings().fetchone()
        doc_name = (
            dc_row["thai_name"]
            if dc_row and dc_row["thai_name"]
            else f"เอกสารรหัส {dcd}"
        )

    conditions = [
        'TRIM(COALESCE(g."CMPGMM", \'\')) = :cmp',
        'g."YARGMM" = :yr',
        'g."PRDGMM" = :prd',
        "COALESCE(NULLIF(TRIM(g.\"STSGMM\"), ''), 'A') != 'I'",
    ]
    params: Dict[str, Any] = {
        "cmp": cmp_c,
        "yr": yr2,
        "prd": int(period),
        "limit": limit,
        "offset": offset,
    }

    if branch_code and branch_code.strip() and branch_code.strip().upper() != "ALL":
        conditions.append('TRIM(COALESCE(g."BRNGMM", \'\')) = :brn')
        params["brn"] = branch_code.strip().upper()

    if dcd and dcd != "ALL":
        conditions.append('TRIM(COALESCE(g."DCDGMM", \'\')) = :dcd')
        params["dcd"] = dcd
    else:
        conditions.append("TRIM(COALESCE(g.\"DCDGMM\", '')) != ''")

    if doc_no and str(doc_no).strip():
        clean_dno = str(doc_no).strip()
        if clean_dno.isdigit():
            conditions.append('g."DNOGMM" >= :dno')
            params["dno"] = int(clean_dno)
        else:
            conditions.append('CAST(g."DNOGMM" AS TEXT) ILIKE :dno_str')
            params["dno_str"] = f"%{clean_dno}%"

    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        conditions.append(
            """(
                CAST(g."DNOGMM" AS TEXT) ILIKE :s
                OR TRIM(COALESCE(g."NARGMM", '')) ILIKE :s
                OR TRIM(COALESCE(a."TNMAC1", '')) ILIKE :s
                OR TRIM(COALESCE(g."DCDGMM", '')) ILIKE :s
                OR TRIM(COALESCE(g."AGPGMM",'') || '-' || COALESCE(g."ASGGMM",'') || '-' ||
                        COALESCE(g."ATPGMM",'') || '-' || COALESCE(g."ARNGMM",'')) ILIKE :s
            )"""
        )

    parsed_ddt = parse_optional_date(doc_date)
    if parsed_ddt:
        conditions.append('g."DDTGMM" = :ddt')
        params["ddt"] = parsed_ddt

    clean_pfx = normalize_prefix(prefix_code)
    if clean_pfx and clean_pfx.upper() not in ("0000", "ALL"):
        conditions.append("REPLACE(TRIM(COALESCE(g.\"PFXGMM\", '')), '-', '') = :pfx")
        params["pfx"] = clean_pfx

    _append_account_filter(conditions, params, "g.", "GMM", account_code)

    where_clause = " AND ".join(conditions)
    join_sql = """
        FROM iszdta."GSKGMM" g
        LEFT JOIN iszdta."GSKAC1" a
            ON TRIM(COALESCE(g."CMPGMM", '')) = TRIM(COALESCE(a."CMPAC1", ''))
           AND TRIM(COALESCE(g."AGPGMM", '')) = TRIM(COALESCE(a."AGPAC1", ''))
           AND TRIM(COALESCE(g."ASGGMM", '')) = TRIM(COALESCE(a."ASGAC1", ''))
           AND TRIM(COALESCE(g."ATPGMM", '')) = TRIM(COALESCE(a."ATPAC1", ''))
           AND TRIM(COALESCE(g."ARNGMM", '')) = TRIM(COALESCE(a."ARNAC1", ''))
    """

    summary_row = db.execute(
        text(
            f"""
            SELECT
                COUNT(*) AS total,
                COUNT(DISTINCT COALESCE(TRIM(g."DCDGMM"), '') || '-' || CAST(COALESCE(g."DNOGMM", 0) AS TEXT)) AS distinct_vouchers,
                COALESCE(SUM(CASE WHEN UPPER(TRIM(COALESCE(g."DCRGMM", ''))) = 'D' THEN COALESCE(g."AMTGMM", 0) ELSE 0 END), 0) AS total_debit,
                COALESCE(SUM(CASE WHEN UPPER(TRIM(COALESCE(g."DCRGMM", ''))) = 'C' THEN COALESCE(g."AMTGMM", 0) ELSE 0 END), 0) AS total_credit
            {join_sql}
            WHERE {where_clause}
            """
        ),
        params,
    ).mappings().first() or {}

    total = int(summary_row.get("total") or 0)
    grand_distinct_vouchers = int(summary_row.get("distinct_vouchers") or 0)
    grand_total_debit = float(summary_row.get("total_debit") or 0.0)
    grand_total_credit = float(summary_row.get("total_credit") or 0.0)

    rows = db.execute(
        text(
            f"""
            SELECT
                COALESCE(NULLIF(TRIM(g."STSGMM"), ''), 'A') AS status,
                g."YARGMM" AS year,
                g."PRDGMM" AS period,
                TRIM(COALESCE(g."CMPGMM", '')) AS company_code,
                TRIM(COALESCE(g."BRNGMM", '')) AS branch_code,
                TRIM(COALESCE(g."DCDGMM", '')) AS doc_code,
                g."DNOGMM" AS doc_no,
                g."SEQGMM" AS seq_no,
                g."DDTGMM" AS doc_date,
                TRIM(COALESCE(g."PFXGMM", '')) AS raw_prefix_code,
                TRIM(COALESCE(g."AGPGMM", '')) AS acc_grp,
                TRIM(COALESCE(g."ASGGMM", '')) AS acc_subgrp,
                TRIM(COALESCE(g."ATPGMM", '')) AS acc_type_code,
                TRIM(COALESCE(g."ARNGMM", '')) AS acc_running,
                TRIM(COALESCE(a."TNMAC1", '')) AS thai_name,
                TRIM(COALESCE(a."ENMAC1", '')) AS eng_name,
                TRIM(COALESCE(g."NARGMM", '')) AS narration,
                UPPER(TRIM(COALESCE(g."DCRGMM", ''))) AS debit_credit,
                COALESCE(g."AMTGMM", 0) AS amount,
                TRIM(COALESCE(g."CHQGMM", '')) AS cheque_no
            {join_sql}
            WHERE {where_clause}
            ORDER BY g."DCDGMM" ASC, g."DNOGMM" ASC, g."DDTGMM" ASC, g."SEQGMM" ASC
            LIMIT :limit OFFSET :offset
            """
        ),
        params,
    ).mappings().fetchall()

    items: List[Dict[str, Any]] = []
    prev_doc_key = None
    for r in rows:
        it = dict(r)
        st = normalize_status(it.get("status"))
        dno = int(it["doc_no"] or 0)
        dcd_val = it.get("doc_code") or dcd
        doc_key = f"{dcd_val}-{dno}"
        is_first = doc_key != prev_doc_key
        prev_doc_key = doc_key

        acc_code = make_full_account_code(
            it.get("acc_grp"),
            it.get("acc_subgrp"),
            it.get("acc_type_code"),
            it.get("acc_running"),
        )
        acc_name = it.get("thai_name") or it.get("eng_name") or acc_code
        ddt_fmt = yymmdd_to_ddmmyy(it.get("doc_date"))
        amt = float(it.get("amount") or 0.0)
        dcr = (it.get("debit_credit") or "D").upper()

        it["status"] = st
        it["status_text"] = status_text(st)
        it["prefix_code"] = format_prefix_code(it.get("raw_prefix_code"))
        it["prefix_code_raw"] = normalize_prefix(it.get("raw_prefix_code"))
        it["account_code"] = acc_code
        it["account_name"] = acc_name
        it["description"] = acc_name
        it["doc_date_formatted"] = ddt_fmt
        it["is_first_in_voucher"] = is_first
        it["display_doc_no"] = format_doc_no(dno) if is_first and dno > 0 else ""
        it["display_doc_date"] = ddt_fmt if is_first else ""
        it["amount"] = round(amt, 2)
        it["debit"] = round(amt, 2) if dcr == "D" else 0.0
        it["credit"] = round(amt, 2) if dcr == "C" else 0.0
        items.append(it)

    return {
        "doc_code": dcd,
        "doc_code_name": doc_name,
        "company_code": cmp_c,
        "company_name": resolve_company_name(db, cmp_c),
        "branch_code": (branch_code or "").strip(),
        "year": yr2,
        "period": int(period),
        "period_fallback_used": False,
        "total": total,
        "distinct_vouchers": grand_distinct_vouchers,
        "total_debit": round(grand_total_debit, 2),
        "total_credit": round(grand_total_credit, 2),
        "items": items,
        "limit": limit,
        "offset": offset,
    }


def get_glq110_f3_by_account(
    db: Session,
    company_code: str = "99",
    branch_code: Optional[str] = "00",
    year: int = 26,
    period: int = 1,
    account_code: Optional[str] = "0-7-21-01",
    prefix_code: Optional[str] = None,
    doc_code: Optional[str] = None,
    doc_no: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = 500,
    offset: int = 0,
) -> Dict[str, Any]:
    """
    GLQ110 F3 - G/L By Account Code on GSKGMM + GSKTYY fallback.
    Fixes:
      - Filters PRDGMM = :prd and YARGMM = :yr on blank-DCDGMM B/F row
      - Filters YARTYY = :yr and computes prior balance via calc_period_bf on GSKTYY fallback
      - Computes ยอดคงเหลือ across FULL period transactions (not just paginated slice)
      - Pure Thai narrations ('ยอดยกมา' / 'ยอดคงเหลือ') and normalized status_text
    """
    cmp_c = (company_code or "99").strip().upper()
    yr2 = normalize_year2(year)
    prd = max(1, min(12, int(period)))

    raw_acc = (account_code or "0-7-21-01").strip()
    grp, subgrp, typ, run = parse_account_parts(raw_acc)
    if not grp:
        grp, subgrp, typ, run = ("0", "7", "21", "01")

    formatted_acc = make_full_account_code(grp, subgrp, typ, run)
    compact_acc = make_compact_account_code(grp, subgrp, typ, run)

    # 1. Lookup Account Master (GSKAC1)
    acc_row = db.execute(
        text(
            """
            SELECT TRIM(COALESCE("TNMAC1", '')) AS thai_name,
                   TRIM(COALESCE("ENMAC1", '')) AS eng_name,
                   COALESCE(NULLIF(TRIM("ACTAC1"), ''), 'R') AS ac_code,
                   COALESCE(NULLIF(TRIM("STTAC1"), ''), 'B') AS st_code
            FROM iszdta."GSKAC1"
            WHERE TRIM(COALESCE("CMPAC1", '')) = :cmp
              AND TRIM(COALESCE("AGPAC1", '')) = :grp
              AND TRIM(COALESCE("ASGAC1", '')) = :subgrp
              AND TRIM(COALESCE("ATPAC1", '')) = :typ
              AND TRIM(COALESCE("ARNAC1", '')) = :run
            LIMIT 1
            """
        ),
        {"cmp": cmp_c, "grp": grp, "subgrp": subgrp, "typ": typ, "run": run},
    ).mappings().fetchone()

    acc_thai_name = acc_row["thai_name"] if acc_row else ""
    acc_eng_name = acc_row["eng_name"] if acc_row else ""
    stt_code = (acc_row["st_code"] if acc_row else "B") or "B"

    norm_pfx = normalize_prefix(prefix_code)
    if norm_pfx.upper() == "ALL":
        norm_pfx = ""

    # 2. Calculate ยอดยกมา (Balance Forward)
    bf_params: Dict[str, Any] = {
        "cmp": cmp_c,
        "yr": yr2,
        "prd": prd,
        "grp": grp,
        "subgrp": subgrp,
        "typ": typ,
        "run": run,
    }
    pfx_cond_gmm = ""
    if norm_pfx:
        pfx_cond_gmm = " AND REPLACE(TRIM(COALESCE(g.\"PFXGMM\", '')), '-', '') = :pfx"
        bf_params["pfx"] = norm_pfx

    bf_gmm_row = db.execute(
        text(
            f"""
            SELECT
                COUNT(*) AS cnt,
                COALESCE(SUM(CASE WHEN UPPER(TRIM(COALESCE(g."DCRGMM", ''))) = 'D'
                                  THEN COALESCE(g."AMTGMM", 0)
                                  ELSE -COALESCE(g."AMTGMM", 0) END), 0) AS bf_amt,
                MIN(g."DDTGMM") AS bf_date
            FROM iszdta."GSKGMM" g
            WHERE TRIM(COALESCE(g."CMPGMM", '')) = :cmp
              AND g."YARGMM" = :yr
              AND g."PRDGMM" = :prd
              AND TRIM(COALESCE(g."AGPGMM", '')) = :grp
              AND TRIM(COALESCE(g."ASGGMM", '')) = :subgrp
              AND TRIM(COALESCE(g."ATPGMM", '')) = :typ
              AND TRIM(COALESCE(g."ARNGMM", '')) = :run
              AND TRIM(COALESCE(g."DCDGMM", '')) = ''
              AND COALESCE(NULLIF(TRIM(g."STSGMM"), ''), 'A') != 'I'
              {pfx_cond_gmm}
            """
        ),
        bf_params,
    ).mappings().fetchone()

    if bf_gmm_row and int(bf_gmm_row["cnt"] or 0) > 0:
        balance_forward = round(float(bf_gmm_row["bf_amt"] or 0.0), 2)
        bf_date_raw = bf_gmm_row["bf_date"]
    else:
        pfx_cond_tyy = ""
        if norm_pfx:
            pfx_cond_tyy = " AND REPLACE(TRIM(COALESCE(t.\"PFXTYY\", '')), '-', '') = :pfx"
        sum_a_cols = ", ".join(
            f'COALESCE(SUM(COALESCE(t."A{m:02d}TYY", 0)), 0) AS "A{m:02d}TYY"'
            for m in range(1, 13)
        )
        tyy_bf_row = db.execute(
            text(
                f"""
                SELECT
                    COALESCE(SUM(COALESCE(t."BFATYY", 0)), 0) AS "BFATYY",
                    MAX(NULLIF(TRIM(t."STTTYY"), '')) AS stt_tyy,
                    {sum_a_cols}
                FROM iszdta."GSKTYY" t
                WHERE TRIM(COALESCE(t."CMPTYY", '')) = :cmp
                  AND t."YARTYY" = :yr
                  AND TRIM(COALESCE(t."AGPTYY", '')) = :grp
                  AND TRIM(COALESCE(t."ASGTYY", '')) = :subgrp
                  AND TRIM(COALESCE(t."ATPTYY", '')) = :typ
                  AND TRIM(COALESCE(t."ARNTYY", '')) = :run
                  AND COALESCE(NULLIF(TRIM(t."STSTYY"), ''), 'A') != 'I'
                  {pfx_cond_tyy}
                """
            ),
            bf_params,
        ).mappings().fetchone()
        if tyy_bf_row:
            eff_stt = (acc_row["st_code"] if acc_row else None) or tyy_bf_row["stt_tyy"] or "B"
            balance_forward = calc_period_bf(dict(tyy_bf_row), prd, eff_stt)
        else:
            balance_forward = 0.0
        bf_date_raw = None

    # 3. Query period transactions from GSKGMM (DCDGMM != '')
    tx_conds = [
        'TRIM(COALESCE(g."CMPGMM", \'\')) = :cmp',
        'g."YARGMM" = :yr',
        'g."PRDGMM" = :prd',
        "TRIM(COALESCE(g.\"AGPGMM\", '')) = :grp",
        "TRIM(COALESCE(g.\"ASGGMM\", '')) = :subgrp",
        "TRIM(COALESCE(g.\"ATPGMM\", '')) = :typ",
        "TRIM(COALESCE(g.\"ARNGMM\", '')) = :run",
        "TRIM(COALESCE(g.\"DCDGMM\", '')) != ''",
        "COALESCE(NULLIF(TRIM(g.\"STSGMM\"), ''), 'A') != 'I'",
    ]
    tx_params: Dict[str, Any] = {**bf_params, "limit": limit, "offset": offset}

    if norm_pfx:
        tx_conds.append("REPLACE(TRIM(COALESCE(g.\"PFXGMM\", '')), '-', '') = :pfx")

    if doc_code and doc_code.strip() and doc_code.strip().upper() != "ALL":
        tx_conds.append('TRIM(COALESCE(g."DCDGMM", \'\')) = :dcd')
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
        tx_params["s"] = f"%{search.strip()}%"
        tx_conds.append(
            '(CAST(g."DNOGMM" AS TEXT) ILIKE :s '
            'OR TRIM(COALESCE(g."NARGMM", \'\')) ILIKE :s '
            'OR TRIM(COALESCE(g."DCDGMM", \'\')) ILIKE :s)'
        )

    where_tx = " AND ".join(tx_conds)

    # Full-period aggregate (guarantees exact ยอดคงเหลือ even when paginated)
    agg_tx = db.execute(
        text(
            f"""
            SELECT
                COUNT(*) AS cnt,
                COALESCE(SUM(CASE WHEN UPPER(TRIM(COALESCE(g."DCRGMM", ''))) = 'D' THEN COALESCE(g."AMTGMM", 0) ELSE 0 END), 0) AS tot_dr,
                COALESCE(SUM(CASE WHEN UPPER(TRIM(COALESCE(g."DCRGMM", ''))) = 'C' THEN COALESCE(g."AMTGMM", 0) ELSE 0 END), 0) AS tot_cr
            FROM iszdta."GSKGMM" g
            WHERE {where_tx}
            """
        ),
        tx_params,
    ).mappings().fetchone()

    total_tx = int((agg_tx["cnt"] if agg_tx else 0) or 0)
    full_dr = round(float((agg_tx["tot_dr"] if agg_tx else 0.0) or 0.0), 2)
    full_cr = round(float((agg_tx["tot_cr"] if agg_tx else 0.0) or 0.0), 2)
    full_balance_left = round(balance_forward + full_dr - full_cr, 2)

    prior_slice_net = 0.0
    if offset > 0 and total_tx > 0:
        prior_row = db.execute(
            text(
                f"""
                SELECT COALESCE(SUM(
                    CASE WHEN UPPER(TRIM(COALESCE(sub."DCRGMM", ''))) = 'D'
                         THEN COALESCE(sub."AMTGMM", 0)
                         ELSE -COALESCE(sub."AMTGMM", 0) END
                ), 0) AS prior_net
                FROM (
                    SELECT g."DCRGMM", g."AMTGMM"
                    FROM iszdta."GSKGMM" g
                    WHERE {where_tx}
                    ORDER BY g."DDTGMM" ASC, g."DCDGMM" ASC, g."DNOGMM" ASC, g."SEQGMM" ASC
                    LIMIT :offset
                ) sub
                """
            ),
            tx_params,
        ).mappings().fetchone()
        prior_slice_net = float((prior_row["prior_net"] if prior_row else 0.0) or 0.0)

    tx_rows = db.execute(
        text(
            f"""
            SELECT
                COALESCE(NULLIF(TRIM(g."STSGMM"), ''), 'A') AS status,
                g."YARGMM" AS year,
                g."PRDGMM" AS period,
                TRIM(COALESCE(g."CMPGMM", '')) AS company_code,
                TRIM(COALESCE(g."BRNGMM", '')) AS branch_code,
                TRIM(COALESCE(g."DCDGMM", '')) AS doc_code,
                g."DNOGMM" AS doc_no,
                g."SEQGMM" AS seq_no,
                g."DDTGMM" AS doc_date,
                TRIM(COALESCE(g."PFXGMM", '')) AS raw_prefix_code,
                TRIM(COALESCE(g."NARGMM", '')) AS narration,
                UPPER(TRIM(COALESCE(g."DCRGMM", ''))) AS debit_credit,
                COALESCE(g."AMTGMM", 0) AS amount,
                TRIM(COALESCE(g."CHQGMM", '')) AS cheque_no
            FROM iszdta."GSKGMM" g
            WHERE {where_tx}
            ORDER BY g."DDTGMM" ASC, g."DCDGMM" ASC, g."DNOGMM" ASC, g."SEQGMM" ASC
            LIMIT :limit OFFSET :offset
            """
        ),
        tx_params,
    ).mappings().fetchall()

    first_tx_date = (
        yymmdd_to_ddmmyy(tx_rows[0]["doc_date"])
        if tx_rows
        else (yymmdd_to_ddmmyy(bf_date_raw) or f"01/{prd:02d}/{yr2:02d}")
    )

    items: List[Dict[str, Any]] = []
    running_bal = round(balance_forward + prior_slice_net, 2)

    # Row 1: ยอดยกมา
    bf_dr = balance_forward if balance_forward >= 0 else 0.0
    bf_cr = abs(balance_forward) if balance_forward < 0 else 0.0
    items.append(
        {
            "row_type": "BALANCE_FORWARD",
            "status": "A",
            "status_text": status_text("A"),
            "doc_date": bf_date_raw or 0,
            "doc_date_formatted": first_tx_date,
            "display_date": first_tx_date,
            "doc_code": "",
            "doc_no": 0,
            "display_doc_no": "",
            "prefix_code": format_prefix_code(norm_pfx) if norm_pfx else "",
            "narration": "ยอดยกมา",
            "debit_credit": "D" if balance_forward >= 0 else "C",
            "debit": round(bf_dr, 2),
            "credit": round(bf_cr, 2),
            "amount": round(abs(balance_forward), 2),
            "running_balance": round(balance_forward, 2),
        }
    )

    prev_date_str = None
    for idx, r in enumerate(tx_rows):
        it = dict(r)
        st = normalize_status(it.get("status"))
        d_str = yymmdd_to_ddmmyy(it.get("doc_date"))
        show_date = d_str if (idx == 0 or d_str != prev_date_str) else ""
        prev_date_str = d_str

        amt = float(it.get("amount") or 0.0)
        dcr = (it.get("debit_credit") or "D").upper()
        dr = amt if dcr == "D" else 0.0
        cr = amt if dcr == "C" else 0.0
        running_bal = round(running_bal + dr - cr, 2)

        dno_val = int(it.get("doc_no") or 0)
        items.append(
            {
                "row_type": "TRANSACTION",
                "status": st,
                "status_text": status_text(st),
                "company_code": it.get("company_code") or cmp_c,
                "branch_code": it.get("branch_code") or "",
                "year": int(it.get("year") or yr2),
                "period": int(it.get("period") or prd),
                "seq_no": int(it.get("seq_no") or 0),
                "doc_date": it.get("doc_date"),
                "doc_date_formatted": d_str,
                "display_date": show_date,
                "doc_code": it.get("doc_code") or "",
                "doc_no": dno_val,
                "display_doc_no": format_doc_no(dno_val) if dno_val > 0 else "",
                "prefix_code": format_prefix_code(it.get("raw_prefix_code")),
                "prefix_code_raw": normalize_prefix(it.get("raw_prefix_code")),
                "narration": it.get("narration") or "",
                "cheque_no": it.get("cheque_no") or "",
                "debit_credit": dcr,
                "debit": round(dr, 2),
                "credit": round(cr, 2),
                "amount": round(amt, 2),
                "running_balance": running_bal,
            }
        )

    # Final Row: ยอดคงเหลือ (full period balance!)
    bl_dr = full_balance_left if full_balance_left >= 0 else 0.0
    bl_cr = abs(full_balance_left) if full_balance_left < 0 else 0.0
    items.append(
        {
            "row_type": "BALANCE_LEFT",
            "status": "A",
            "status_text": status_text("A"),
            "doc_date": 0,
            "doc_date_formatted": "",
            "display_date": "",
            "doc_code": "",
            "doc_no": 0,
            "display_doc_no": "",
            "prefix_code": "",
            "narration": "ยอดคงเหลือ",
            "debit_credit": "D" if full_balance_left >= 0 else "C",
            "debit": round(bl_dr, 2),
            "credit": round(bl_cr, 2),
            "amount": round(abs(full_balance_left), 2),
            "running_balance": full_balance_left,
        }
    )

    return {
        "account_code": formatted_acc,
        "compact_account_code": compact_acc,
        "account_thai_name": acc_thai_name,
        "account_eng_name": acc_eng_name,
        "stt_code": stt_code,
        "stt_label": STT_CODE_LABELS.get(stt_code, stt_code),
        "company_code": cmp_c,
        "company_name": resolve_company_name(db, cmp_c),
        "branch_code": (branch_code or "").strip(),
        "year": yr2,
        "period": prd,
        "prefix_code": format_prefix_code(norm_pfx) if norm_pfx else "",
        "period_fallback_used": False,
        "balance_forward": balance_forward,
        "total_debit": full_dr,
        "total_credit": full_cr,
        "balance_left": full_balance_left,
        "transaction_count": total_tx,
        "total": len(items),
        "items": items,
    }


def get_account_detail(
    db: Session,
    account_code: str,
    company_code: str = "99",
    year: Optional[int] = None,
) -> Dict[str, Any]:
    """
    Account Card with 12-month breakdown from GSKTYY (filtered by YARTYY = :yr,
    exact B/S vs P&L math) and recent movements. Pure Thai labels only.
    """
    cmp_c = (company_code or "99").strip().upper()
    clean_code = (account_code or "").strip()
    grp, subgrp, typ, run = parse_account_parts(clean_code)
    formatted_code = make_full_account_code(grp, subgrp, typ, run) or clean_code

    acc_row = db.execute(
        text(
            """
            SELECT
                COALESCE(NULLIF(TRIM("STSAC1"), ''), 'A') AS status,
                TRIM(COALESCE("CMPAC1", '')) AS company_code,
                TRIM(COALESCE("TNMAC1", '')) AS thai_name,
                TRIM(COALESCE("ENMAC1", '')) AS eng_name,
                COALESCE(NULLIF(TRIM("ACTAC1"), ''), 'R') AS act_code,
                COALESCE(NULLIF(TRIM("STTAC1"), ''), 'B') AS stt_code
            FROM iszdta."GSKAC1"
            WHERE TRIM(COALESCE("AGPAC1", '')) = :grp
              AND TRIM(COALESCE("ASGAC1", '')) = :subgrp
              AND TRIM(COALESCE("ATPAC1", '')) = :typ
              AND TRIM(COALESCE("ARNAC1", '')) = :run
              AND TRIM(COALESCE("CMPAC1", '')) = :cmp
            LIMIT 1
            """
        ),
        {"grp": grp, "subgrp": subgrp, "typ": typ, "run": run, "cmp": cmp_c},
    ).mappings().fetchone()

    if not acc_row:
        acc_row = db.execute(
            text(
                """
                SELECT
                    COALESCE(NULLIF(TRIM("STSAC1"), ''), 'A') AS status,
                    TRIM(COALESCE("CMPAC1", '')) AS company_code,
                    TRIM(COALESCE("TNMAC1", '')) AS thai_name,
                    TRIM(COALESCE("ENMAC1", '')) AS eng_name,
                    COALESCE(NULLIF(TRIM("ACTAC1"), ''), 'R') AS act_code,
                    COALESCE(NULLIF(TRIM("STTAC1"), ''), 'B') AS stt_code
                FROM iszdta."GSKAC1"
                WHERE TRIM(COALESCE("AGPAC1", '')) = :grp
                  AND TRIM(COALESCE("ASGAC1", '')) = :subgrp
                  AND TRIM(COALESCE("ATPAC1", '')) = :typ
                  AND TRIM(COALESCE("ARNAC1", '')) = :run
                LIMIT 1
                """
            ),
            {"grp": grp, "subgrp": subgrp, "typ": typ, "run": run},
        ).mappings().fetchone()

    if not acc_row:
        raise HTTPException(
            status_code=404,
            detail=f"ไม่พบข้อมูลผังบัญชีรหัส {formatted_code}",
        )

    if year is not None:
        yr2 = normalize_year2(year)
    else:
        _, yr2, _ = _resolve_latest_year_and_period(db, cmp_c)

    stt_code = (acc_row["stt_code"] or "B").strip().upper() or "B"
    act_code = (acc_row["act_code"] or "R").strip().upper() or "R"
    st = normalize_status(acc_row["status"])

    # Aggregate 12-month balances across prefixes for this account, company, and year
    sum_a_cols = ", ".join(
        f'COALESCE(SUM(COALESCE("A{m:02d}TYY", 0)), 0) AS "A{m:02d}TYY"'
        for m in range(1, 13)
    )
    tb_row = db.execute(
        text(
            f"""
            SELECT
                COALESCE(SUM(COALESCE("BFATYY", 0)), 0) AS "BFATYY",
                {sum_a_cols}
            FROM iszdta."GSKTYY"
            WHERE TRIM(COALESCE("CMPTYY", '')) = :cmp
              AND "YARTYY" = :yr
              AND TRIM(COALESCE("AGPTYY", '')) = :grp
              AND TRIM(COALESCE("ASGTYY", '')) = :subgrp
              AND TRIM(COALESCE("ATPTYY", '')) = :typ
              AND TRIM(COALESCE("ARNTYY", '')) = :run
              AND COALESCE(NULLIF(TRIM("STSTYY"), ''), 'A') != 'I'
            """
        ),
        {"cmp": cmp_c, "yr": yr2, "grp": grp, "subgrp": subgrp, "typ": typ, "run": run},
    ).mappings().fetchone()

    tb_dict = dict(tb_row) if tb_row else {}
    bfa, monthly_vals, ending_bal = calc_12month_movements(tb_dict, 12, stt_code)

    monthly_turnover = [
        {"period": m, "amount": monthly_vals[m - 1]}
        for m in range(1, 13)
    ]
    ytd_debit = round(sum(v for v in monthly_vals if v > 0), 2)
    ytd_credit = round(sum(abs(v) for v in monthly_vals if v < 0), 2)

    # Recent movements from daily journal (GSKGT1), fallback to monthly ledger (GSKGMM)
    recent_tx = db.execute(
        text(
            """
            SELECT
                'รายวัน' AS source,
                TRIM(COALESCE(g."DCDGT1", '')) AS doc_code,
                g."DNOGT1" AS doc_no,
                g."DDTGT1" AS doc_date,
                TRIM(COALESCE(g."NARGT1", '')) AS narration,
                UPPER(TRIM(COALESCE(g."DCRGT1", ''))) AS debit_credit,
                COALESCE(g."AMTGT1", 0) AS amount
            FROM iszdta."GSKGT1" g
            WHERE TRIM(COALESCE(g."CMPGT1", '')) = :cmp
              AND TRIM(COALESCE(g."AGPGT1", '')) = :grp
              AND TRIM(COALESCE(g."ASGGT1", '')) = :subgrp
              AND TRIM(COALESCE(g."ATPGT1", '')) = :typ
              AND TRIM(COALESCE(g."ARNGT1", '')) = :run
              AND COALESCE(NULLIF(TRIM(g."STSGT1"), ''), 'A') != 'I'
            ORDER BY g."DDTGT1" DESC, g."DNOGT1" DESC
            LIMIT 20
            """
        ),
        {"cmp": cmp_c, "grp": grp, "subgrp": subgrp, "typ": typ, "run": run},
    ).mappings().fetchall()

    if not recent_tx:
        recent_tx = db.execute(
            text(
                """
                SELECT
                    'แยกประเภท' AS source,
                    TRIM(COALESCE(g."DCDGMM", '')) AS doc_code,
                    g."DNOGMM" AS doc_no,
                    g."DDTGMM" AS doc_date,
                    TRIM(COALESCE(g."NARGMM", '')) AS narration,
                    UPPER(TRIM(COALESCE(g."DCRGMM", ''))) AS debit_credit,
                    COALESCE(g."AMTGMM", 0) AS amount
                FROM iszdta."GSKGMM" g
                WHERE TRIM(COALESCE(g."CMPGMM", '')) = :cmp
                  AND g."YARGMM" = :yr
                  AND TRIM(COALESCE(g."AGPGMM", '')) = :grp
                  AND TRIM(COALESCE(g."ASGGMM", '')) = :subgrp
                  AND TRIM(COALESCE(g."ATPGMM", '')) = :typ
                  AND TRIM(COALESCE(g."ARNGMM", '')) = :run
                  AND TRIM(COALESCE(g."DCDGMM", '')) != ''
                  AND COALESCE(NULLIF(TRIM(g."STSGMM"), ''), 'A') != 'I'
                ORDER BY g."DDTGMM" DESC, g."DNOGMM" DESC
                LIMIT 20
                """
            ),
            {"cmp": cmp_c, "yr": yr2, "grp": grp, "subgrp": subgrp, "typ": typ, "run": run},
        ).mappings().fetchall()

    recent_items = []
    for tx in recent_tx:
        it = dict(tx)
        it["doc_no_formatted"] = format_doc_no(it.get("doc_no"))
        it["doc_date_formatted"] = yymmdd_to_ddmmyy(it.get("doc_date"))
        it["amount"] = round(float(it.get("amount") or 0.0), 2)
        recent_items.append(it)

    return {
        "account_code": formatted_code,
        "compact_account_code": make_compact_account_code(grp, subgrp, typ, run),
        "company_code": cmp_c,
        "company_name": resolve_company_name(db, cmp_c),
        "year": yr2,
        "status": st,
        "status_text": status_text(st),
        "thai_name": acc_row["thai_name"],
        "eng_name": acc_row["eng_name"],
        "account_type": act_code,
        "act_code": act_code,
        "act_label": ACT_CODE_LABELS.get(act_code, act_code),
        "status_type": stt_code,
        "stt_code": stt_code,
        "stt_label": STT_CODE_LABELS.get(stt_code, stt_code),
        "beginning_balance": bfa,
        "ytd_debit": ytd_debit,
        "ytd_credit": ytd_credit,
        "ending_balance": ending_bal,
        "monthly_turnover": monthly_turnover,
        "recent_transactions": recent_items,
    }
