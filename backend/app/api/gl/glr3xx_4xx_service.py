"""
System 14 (GL) Monthly & Yearly Reports Service (9 Reports + Legacy Historical Ledger):
  - GLR310: Monthly General Ledger (GSKGMM + GSKTYY BF, Option 1 Acc+Pfx / Option 2 Acc)
  - GLR312: Monthly General Ledger By Customer/Vendor (GSKGMM + BIKCM1 + BIKVM1)
  - GLR320: Monthly Journal Register By Document Code (GSKGMM/GSKGT1)
  - GLR330: Trial Balance By Prefix & Account (GSKTYY + GSKBYY, exact B/P math)
  - GLR340: Trial Balance By Company/Departments (GSKTYY/GSKTMM + GSKBYY, DEP0..9)
  - GLR350: Trial Balance By Prefix Group GRPTYY (GSKTYY + GSKBYY)
  - GLR370: 12-Month Horizontal Trial Balance (GSKTYY, Option 1/2/3)
  - GLR372: 12-Month Actual vs Budget Comparison (GSKTYY + GSKBYY)
  - GLR410: Yearly General Ledger across from_period..to_period (GSKGMM or GSKGT2)
  - Legacy /historical-ledger parity (GSKGT2)
"""
from collections import OrderedDict
from typing import Any, Dict, List, Optional, Tuple
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.gl.gl_common import (
    ebcdic_order_expr,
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
    MAX_REPORT_ROWS,
    build_report_response,
    calc_12month_movements,
    calc_budget_period_and_ytd,
    calc_period_bf,
    calc_tb_period_and_ytd,
    calc_variance_pct,
    format_doc_no,
    format_prefix_display,
    get_company_info,
    load_budget_map,
    load_doc_code_map,
    load_org_prefix_map,
    parse_optional_date,
    pick_lang_name,
    split_dr_cr,
)


def _load_tyy_bf_map(
    db: Session,
    company_code: str,
    year2: int,
    from_period: int,
    branch_code: Optional[str] = None,
    prefix_code: Optional[str] = None,
    account_code: Optional[str] = None,
) -> Tuple[Dict[Tuple[str, str], float], Dict[str, float]]:
    """Compute opening balances from GSKTYY before `from_period`, keyed by (compact_acc, pfx) and compact_acc."""
    conds = [
        'TRIM(COALESCE(t."CMPTYY", \'\')) = :cmp',
        't."YARTYY" = :yr',
        "TRIM(COALESCE(t.\"AGPTYY\", '')) != ''",
    ]
    params: Dict[str, Any] = {"cmp": company_code, "yr": year2}

    brn = (branch_code or "").strip()
    if brn and brn.upper() != "ALL":
        conds.append("LEFT(REPLACE(TRIM(COALESCE(t.\"PFXTYY\", '')), '-', ''), 2) = :brn")
        params["brn"] = brn

    pfx = normalize_prefix(prefix_code)
    if pfx and pfx.upper() != "ALL":
        conds.append("REPLACE(TRIM(COALESCE(t.\"PFXTYY\", '')), '-', '') = :pfx")
        params["pfx"] = pfx

    if account_code and account_code.strip():
        agp, asg, atp, arn = parse_account_parts(account_code.strip())
        if agp:
            conds.append('TRIM(COALESCE(t."AGPTYY", \'\')) = :agp')
            params["agp"] = agp
        if asg:
            conds.append('TRIM(COALESCE(t."ASGTYY", \'\')) = :asg')
            params["asg"] = asg
        if atp:
            conds.append('TRIM(COALESCE(t."ATPTYY", \'\')) = :atp')
            params["atp"] = atp
        if arn:
            conds.append('TRIM(COALESCE(t."ARNTYY", \'\')) = :arn')
            params["arn"] = arn

    rows = db.execute(
        text(
            f"""
            SELECT
                TRIM(COALESCE(t."AGPTYY", '')) AS agp,
                TRIM(COALESCE(t."ASGTYY", '')) AS asg,
                TRIM(COALESCE(t."ATPTYY", '')) AS atp,
                TRIM(COALESCE(t."ARNTYY", '')) AS arn,
                REPLACE(TRIM(COALESCE(t."PFXTYY", '')), '-', '') AS pfx,
                TRIM(COALESCE(a."STTAC1", t."STTTYY", 'B')) AS stt_code,
                COALESCE(t."BFATYY", 0) AS "BFATYY",
                COALESCE(t."A01TYY", 0) AS "A01TYY", COALESCE(t."A02TYY", 0) AS "A02TYY",
                COALESCE(t."A03TYY", 0) AS "A03TYY", COALESCE(t."A04TYY", 0) AS "A04TYY",
                COALESCE(t."A05TYY", 0) AS "A05TYY", COALESCE(t."A06TYY", 0) AS "A06TYY",
                COALESCE(t."A07TYY", 0) AS "A07TYY", COALESCE(t."A08TYY", 0) AS "A08TYY",
                COALESCE(t."A09TYY", 0) AS "A09TYY", COALESCE(t."A10TYY", 0) AS "A10TYY",
                COALESCE(t."A11TYY", 0) AS "A11TYY", COALESCE(t."A12TYY", 0) AS "A12TYY"
            FROM iszdta."GSKTYY" t
            LEFT JOIN iszdta."GSKAC1" a
                ON TRIM(t."CMPTYY") = TRIM(a."CMPAC1")
               AND TRIM(COALESCE(t."AGPTYY", '')) = TRIM(COALESCE(a."AGPAC1", ''))
               AND TRIM(COALESCE(t."ASGTYY", '')) = TRIM(COALESCE(a."ASGAC1", ''))
               AND TRIM(COALESCE(t."ATPTYY", '')) = TRIM(COALESCE(a."ATPAC1", ''))
               AND TRIM(COALESCE(t."ARNTYY", '')) = TRIM(COALESCE(a."ARNAC1", ''))
            WHERE {" AND ".join(conds)}
            """
        ),
        params,
    ).mappings().fetchall()

    by_acc_pfx: Dict[Tuple[str, str], float] = {}
    by_acc: Dict[str, float] = {}
    for r in rows:
        rd = dict(r)
        compact = make_compact_account_code(rd["agp"], rd["asg"], rd["atp"], rd["arn"])
        bf = calc_period_bf(rd, from_period, rd["stt_code"])
        key = (compact, rd["pfx"])
        by_acc_pfx[key] = round(by_acc_pfx.get(key, 0.0) + bf, 2)
        by_acc[compact] = round(by_acc.get(compact, 0.0) + bf, 2)
    return by_acc_pfx, by_acc


def _run_gl_ledger(
    db: Session,
    report_code: str,
    title: str,
    company_code: str,
    year2: int,
    from_period: int,
    to_period: int,
    branch_code: Optional[str] = None,
    prefix_code: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    account_code: Optional[str] = None,
    option: int = 1,
    source: str = "GSKGMM",
    lang: int = 1,
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """Shared Monthly/Yearly General Ledger runner (GLR310 & GLR410)."""
    use_gt2 = (source or "GSKGMM").strip().upper() == "GSKGT2"
    tbl = "GSKGT2" if use_gt2 else "GSKGMM"
    sfx = "GT2" if use_gt2 else "GMM"

    conds = [
        f'TRIM(COALESCE(g."CMP{sfx}", \'\')) = :cmp',
        f'g."YAR{sfx}" = :yr',
        f'g."PRD{sfx}" >= :p_from',
        f'g."PRD{sfx}" <= :p_to',
        f"COALESCE(NULLIF(TRIM(g.\"STS{sfx}\"), ''), 'A') != 'I'",
        f"TRIM(COALESCE(g.\"DCD{sfx}\", '')) != ''",
    ]
    params: Dict[str, Any] = {
        "cmp": company_code,
        "yr": year2,
        "p_from": from_period,
        "p_to": to_period,
        "cap": MAX_REPORT_ROWS,
    }
    brn = (branch_code or "").strip()
    if brn and brn.upper() != "ALL":
        conds.append(f'TRIM(COALESCE(g."BRN{sfx}", \'\')) = :brn')
        params["brn"] = brn
    pfx = normalize_prefix(prefix_code)
    if pfx and pfx.upper() != "ALL":
        conds.append(f"REPLACE(TRIM(COALESCE(g.\"PFX{sfx}\", '')), '-', '') = :pfx")
        params["pfx"] = pfx
    if account_code and account_code.strip():
        agp, asg, atp, arn = parse_account_parts(account_code.strip())
        if agp:
            conds.append(f'TRIM(COALESCE(g."AGP{sfx}", \'\')) = :agp')
            params["agp"] = agp
        if asg:
            conds.append(f'TRIM(COALESCE(g."ASG{sfx}", \'\')) = :asg')
            params["asg"] = asg
        if atp:
            conds.append(f'TRIM(COALESCE(g."ATP{sfx}", \'\')) = :atp')
            params["atp"] = atp
        if arn:
            conds.append(f'TRIM(COALESCE(g."ARN{sfx}", \'\')) = :arn')
            params["arn"] = arn

    dt_from = parse_optional_date(date_from)
    dt_to = parse_optional_date(date_to)
    if dt_from:
        conds.append(f'g."DDT{sfx}" >= :dt_from')
        params["dt_from"] = dt_from
    if dt_to:
        conds.append(f'g."DDT{sfx}" <= :dt_to')
        params["dt_to"] = dt_to
    if search and search.strip():
        raw = search.strip()
        params["s"] = f"%{raw}%"
        params["sc"] = f"%{raw.replace('-', '')}%"
        conds.append(
            f"""(
                CAST(COALESCE(g."DNO{sfx}", 0) AS TEXT) ILIKE :s
                OR TRIM(COALESCE(g."DCD{sfx}", '')) ILIKE :s
                OR TRIM(COALESCE(g."NAR{sfx}", '')) ILIKE :s
                OR TRIM(COALESCE(g."CHQ{sfx}", '')) ILIKE :s
                OR TRIM(COALESCE(a."TNMAC1", '')) ILIKE :s
                OR (COALESCE(TRIM(g."AGP{sfx}"), '') || COALESCE(TRIM(g."ASG{sfx}"), '') ||
                    COALESCE(TRIM(g."ATP{sfx}"), '') || COALESCE(TRIM(g."ARN{sfx}"), '')) ILIKE :sc
            )"""
        )

    acc_order = ", ".join(
        [
            ebcdic_order_expr(f'g."AGP{sfx}"'),
            ebcdic_order_expr(f'g."ASG{sfx}"'),
            ebcdic_order_expr(f'g."ATP{sfx}"'),
            ebcdic_order_expr(f'g."ARN{sfx}"'),
        ]
    )
    dcd_ord = ebcdic_order_expr(f'g."DCD{sfx}"')
    pfx_ord = ebcdic_order_expr(f'g."PFX{sfx}"')
    if option == 2:
        order_sql = f'{acc_order}, g."DDT{sfx}" ASC, {dcd_ord}, g."DNO{sfx}" ASC, g."SEQ{sfx}" ASC'
    else:
        order_sql = f'{acc_order}, {pfx_ord}, g."DDT{sfx}" ASC, {dcd_ord}, g."DNO{sfx}" ASC, g."SEQ{sfx}" ASC'

    rows = db.execute(
        text(
            f"""
            SELECT
                g."PRD{sfx}" AS period,
                TRIM(COALESCE(g."BRN{sfx}", '')) AS branch_code,
                TRIM(COALESCE(g."DCD{sfx}", '')) AS doc_code,
                COALESCE(g."DNO{sfx}", 0) AS doc_no,
                COALESCE(g."SEQ{sfx}", 0) AS seq_no,
                COALESCE(g."DDT{sfx}", 0) AS doc_date,
                TRIM(COALESCE(g."NAR{sfx}", '')) AS narration,
                REPLACE(TRIM(COALESCE(g."PFX{sfx}", '')), '-', '') AS raw_pfx,
                TRIM(COALESCE(g."AGP{sfx}", '')) AS agp,
                TRIM(COALESCE(g."ASG{sfx}", '')) AS asg,
                TRIM(COALESCE(g."ATP{sfx}", '')) AS atp,
                TRIM(COALESCE(g."ARN{sfx}", '')) AS arn,
                UPPER(TRIM(COALESCE(g."DCR{sfx}", 'D'))) AS dcr,
                COALESCE(g."AMT{sfx}", 0) AS amount,
                TRIM(COALESCE(g."CHQ{sfx}", '')) AS cheque_no,
                TRIM(COALESCE(g."RVC{sfx}", '')) AS ref_voucher,
                TRIM(COALESCE(a."TNMAC1", '')) AS thai_name,
                TRIM(COALESCE(a."ENMAC1", '')) AS eng_name
            FROM iszdta."{tbl}" g
            LEFT JOIN iszdta."GSKAC1" a
                ON TRIM(g."CMP{sfx}") = TRIM(a."CMPAC1")
               AND TRIM(COALESCE(g."AGP{sfx}", '')) = TRIM(COALESCE(a."AGPAC1", ''))
               AND TRIM(COALESCE(g."ASG{sfx}", '')) = TRIM(COALESCE(a."ASGAC1", ''))
               AND TRIM(COALESCE(g."ATP{sfx}", '')) = TRIM(COALESCE(a."ATPAC1", ''))
               AND TRIM(COALESCE(g."ARN{sfx}", '')) = TRIM(COALESCE(a."ARNAC1", ''))
            WHERE {" AND ".join(conds)}
            ORDER BY {order_sql}
            LIMIT :cap
            """
        ),
        params,
    ).mappings().fetchall()

    bf_acc_pfx, bf_acc = _load_tyy_bf_map(db, company_code, year2, from_period, branch_code, prefix_code, account_code)
    pfx_map = load_org_prefix_map(db, company_code)

    acc_groups: OrderedDict[str, Dict[str, Any]] = OrderedDict()
    for r in rows:
        rd = dict(r)
        compact = make_compact_account_code(rd["agp"], rd["asg"], rd["atp"], rd["arn"])
        full = make_full_account_code(rd["agp"], rd["asg"], rd["atp"], rd["arn"])
        if compact not in acc_groups:
            acc_groups[compact] = {
                "account_code": full,
                "account_name": pick_lang_name(rd["thai_name"], rd["eng_name"], lang, full),
                "by_pfx": OrderedDict(),
                "all_rows": [],
            }
        acc_groups[compact]["by_pfx"].setdefault(rd["raw_pfx"], []).append(rd)
        acc_groups[compact]["all_rows"].append(rd)

    items: List[Dict[str, Any]] = []
    grand_dr = 0.0
    grand_cr = 0.0
    grand_bf = 0.0
    grand_end = 0.0
    data_count = 0

    for compact, ginfo in acc_groups.items():
        acc_code = ginfo["account_code"]
        acc_name = ginfo["account_name"]
        acc_dr = 0.0
        acc_cr = 0.0
        acc_bf = 0.0
        acc_end = 0.0

        if option == 2:
            bf = bf_acc.get(compact, 0.0)
            running = bf
            acc_bf = bf
            items.append(
                {
                    "row_type": "BALANCE_FORWARD",
                    "account_code": acc_code,
                    "account_name": acc_name,
                    "prefix_code": "",
                    "prefix_name": "",
                    "doc_date_formatted": "",
                    "doc_code": "",
                    "doc_no_formatted": "",
                    "narration": "ยอดยกมาต้นงวด",
                    "bf_amount": bf,
                    "debit": 0.0,
                    "credit": 0.0,
                    "running_balance": round(running, 2),
                }
            )
            for rd in ginfo["all_rows"]:
                amt = round(float(rd["amount"] or 0.0), 2)
                dr = amt if rd["dcr"] == "D" else 0.0
                cr = amt if rd["dcr"] == "C" else 0.0
                running = round(running + dr - cr, 2)
                acc_dr += dr
                acc_cr += cr
                data_count += 1
                pinfo = pfx_map.get(rd["raw_pfx"], {})
                items.append(
                    {
                        "row_type": "DATA",
                        "period": int(rd["period"] or 0),
                        "branch_code": rd["branch_code"],
                        "account_code": acc_code,
                        "account_name": acc_name,
                        "prefix_code": format_prefix_display(rd["raw_pfx"]),
                        "prefix_code_raw": rd["raw_pfx"],
                        "prefix_name": pick_lang_name(pinfo.get("thai_name"), pinfo.get("eng_name"), lang, ""),
                        "doc_date": int(rd["doc_date"] or 0),
                        "doc_date_formatted": yymmdd_to_ddmmyy(rd["doc_date"]),
                        "doc_code": rd["doc_code"],
                        "doc_no": int(rd["doc_no"] or 0),
                        "doc_no_formatted": format_doc_no(rd["doc_no"]),
                        "seq_no": int(rd["seq_no"] or 0),
                        "narration": rd["narration"],
                        "cheque_no": rd["cheque_no"],
                        "ref_voucher": rd["ref_voucher"],
                        "bf_amount": bf,
                        "debit": dr,
                        "credit": cr,
                        "running_balance": running,
                    }
                )
            acc_end = running
        else:
            for pfx_raw, p_rows in ginfo["by_pfx"].items():
                bf = bf_acc_pfx.get((compact, pfx_raw), 0.0)
                running = bf
                p_dr = 0.0
                p_cr = 0.0
                pinfo = pfx_map.get(pfx_raw, {})
                pfx_disp = format_prefix_display(pfx_raw)
                pfx_nm = pick_lang_name(pinfo.get("thai_name"), pinfo.get("eng_name"), lang, "")
                items.append(
                    {
                        "row_type": "BALANCE_FORWARD",
                        "account_code": acc_code,
                        "account_name": acc_name,
                        "prefix_code": pfx_disp,
                        "prefix_code_raw": pfx_raw,
                        "prefix_name": pfx_nm,
                        "doc_date_formatted": "",
                        "doc_code": "",
                        "doc_no_formatted": "",
                        "narration": f"ยอดยกมาต้นงวด ({pfx_disp or 'ทั้งหมด'})",
                        "bf_amount": bf,
                        "debit": 0.0,
                        "credit": 0.0,
                        "running_balance": round(running, 2),
                    }
                )
                for rd in p_rows:
                    amt = round(float(rd["amount"] or 0.0), 2)
                    dr = amt if rd["dcr"] == "D" else 0.0
                    cr = amt if rd["dcr"] == "C" else 0.0
                    running = round(running + dr - cr, 2)
                    p_dr += dr
                    p_cr += cr
                    data_count += 1
                    items.append(
                        {
                            "row_type": "DATA",
                            "period": int(rd["period"] or 0),
                            "branch_code": rd["branch_code"],
                            "account_code": acc_code,
                            "account_name": acc_name,
                            "prefix_code": pfx_disp,
                            "prefix_code_raw": pfx_raw,
                            "prefix_name": pfx_nm,
                            "doc_date": int(rd["doc_date"] or 0),
                            "doc_date_formatted": yymmdd_to_ddmmyy(rd["doc_date"]),
                            "doc_code": rd["doc_code"],
                            "doc_no": int(rd["doc_no"] or 0),
                            "doc_no_formatted": format_doc_no(rd["doc_no"]),
                            "seq_no": int(rd["seq_no"] or 0),
                            "narration": rd["narration"],
                            "cheque_no": rd["cheque_no"],
                            "ref_voucher": rd["ref_voucher"],
                            "bf_amount": bf,
                            "debit": dr,
                            "credit": cr,
                            "running_balance": running,
                        }
                    )
                items.append(
                    {
                        "row_type": "SUBTOTAL_PREFIX",
                        "account_code": acc_code,
                        "account_name": acc_name,
                        "prefix_code": pfx_disp,
                        "prefix_code_raw": pfx_raw,
                        "prefix_name": pfx_nm,
                        "narration": f"รวมรหัสแผนก {pfx_disp} (ยอดยกไป)",
                        "bf_amount": bf,
                        "debit": round(p_dr, 2),
                        "credit": round(p_cr, 2),
                        "running_balance": round(running, 2),
                    }
                )
                acc_bf += bf
                acc_dr += p_dr
                acc_cr += p_cr
                acc_end += running

        items.append(
            {
                "row_type": "SUBTOTAL_ACCOUNT",
                "account_code": acc_code,
                "account_name": acc_name,
                "prefix_code": "",
                "narration": f"รวมรหัสบัญชี {acc_code} {acc_name}",
                "bf_amount": round(acc_bf, 2),
                "debit": round(acc_dr, 2),
                "credit": round(acc_cr, 2),
                "running_balance": round(acc_end, 2),
            }
        )
        grand_bf += acc_bf
        grand_dr += acc_dr
        grand_cr += acc_cr
        grand_end += acc_end

    cinfo = get_company_info(db, company_code)
    opt_lbl = "สรุปตามรหัสบัญชี" if option == 2 else "แยกตามรหัสบัญชีและรหัสแผนก"
    prd_lbl = f"งวด {from_period}" if from_period == to_period else f"งวด {from_period} ถึง {to_period}"
    return build_report_response(
        report_code=report_code,
        title=title,
        company_code=company_code,
        company_name=cinfo["display_name"],
        subtitle=f"ปีบัญชี 20{year2:02d} • {prd_lbl} • {opt_lbl}",
        items=items,
        summary={
            "option": option,
            "data_rows": data_count,
            "account_count": len(acc_groups),
            "total_bf": round(grand_bf, 2),
            "total_debit": round(grand_dr, 2),
            "total_credit": round(grand_cr, 2),
            "total_ending": round(grand_end, 2),
            "diff": round(grand_dr - grand_cr, 2),
            "is_balanced": abs(grand_dr - grand_cr) < 0.005,
        },
    )


def get_glr310(
    db: Session,
    company_code: str = "99",
    branch_code: Optional[str] = None,
    prefix_code: Optional[str] = None,
    year: int = 26,
    period: int = 1,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    account_code: Optional[str] = None,
    option: int = 1,
    lang: int = 1,
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """รายงานบัญชีแยกประเภทประจำเดือน (GSKGMM + GSKTYY ยอดยกมา)"""
    cmp = (company_code or "99").strip()
    yr2 = normalize_year2(year)
    p = max(1, min(12, int(period)))
    return _run_gl_ledger(
        db=db,
        report_code="GLR310",
        title="รายงานบัญชีแยกประเภทประจำเดือน",
        company_code=cmp,
        year2=yr2,
        from_period=p,
        to_period=p,
        branch_code=branch_code,
        prefix_code=prefix_code,
        date_from=date_from,
        date_to=date_to,
        account_code=account_code,
        option=option,
        source="GSKGMM",
        lang=lang,
        search=search,
    )


def get_glr410(
    db: Session,
    company_code: str = "99",
    branch_code: Optional[str] = None,
    prefix_code: Optional[str] = None,
    year: int = 26,
    from_period: int = 1,
    to_period: int = 12,
    account_code: Optional[str] = None,
    option: int = 1,
    source: str = "GSKGMM",
    lang: int = 1,
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """รายงานบัญชีแยกประเภทประจำปี (ช่วงงวด from_period..to_period)"""
    cmp = (company_code or "99").strip()
    yr2 = normalize_year2(year)
    p1 = max(1, min(12, int(from_period)))
    p2 = max(p1, min(12, int(to_period)))
    return _run_gl_ledger(
        db=db,
        report_code="GLR410",
        title="รายงานบัญชีแยกประเภทประจำปี",
        company_code=cmp,
        year2=yr2,
        from_period=p1,
        to_period=p2,
        branch_code=branch_code,
        prefix_code=prefix_code,
        account_code=account_code,
        option=option,
        source=source,
        lang=lang,
        search=search,
    )


def get_glr312(
    db: Session,
    company_code: str = "99",
    branch_code: Optional[str] = None,
    prefix_code: Optional[str] = None,
    year: int = 26,
    period: int = 1,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    account_code: Optional[str] = None,
    partner_code: Optional[str] = None,
    option: int = 1,
    lang: int = 1,
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """รายงานบัญชีแยกประเภทตามลูกหนี้/เจ้าหนี้ (GSKGMM + BIKCM1 + BIKVM1)"""
    cmp = (company_code or "99").strip()
    yr2 = normalize_year2(year)
    p = max(1, min(12, int(period)))

    conds = [
        'TRIM(COALESCE(g."CMPGMM", \'\')) = :cmp',
        'g."YARGMM" = :yr',
        'g."PRDGMM" = :prd',
        "COALESCE(NULLIF(TRIM(g.\"STSGMM\"), ''), 'A') != 'I'",
        "TRIM(COALESCE(g.\"DCDGMM\", '')) != ''",
    ]
    params: Dict[str, Any] = {"cmp": cmp, "yr": yr2, "prd": p, "cap": MAX_REPORT_ROWS}

    brn = (branch_code or "").strip()
    if brn and brn.upper() != "ALL":
        conds.append('TRIM(COALESCE(g."BRNGMM", \'\')) = :brn')
        params["brn"] = brn
    pfx = normalize_prefix(prefix_code)
    if pfx and pfx.upper() != "ALL":
        conds.append("REPLACE(TRIM(COALESCE(g.\"PFXGMM\", '')), '-', '') = :pfx")
        params["pfx"] = pfx
    if account_code and account_code.strip():
        agp, asg, atp, arn = parse_account_parts(account_code.strip())
        if agp:
            conds.append('TRIM(COALESCE(g."AGPGMM", \'\')) = :agp')
            params["agp"] = agp
        if asg:
            conds.append('TRIM(COALESCE(g."ASGGMM", \'\')) = :asg')
            params["asg"] = asg
        if atp:
            conds.append('TRIM(COALESCE(g."ATPGMM", \'\')) = :atp')
            params["atp"] = atp
        if arn:
            conds.append('TRIM(COALESCE(g."ARNGMM", \'\')) = :arn')
            params["arn"] = arn
    if partner_code and partner_code.strip():
        conds.append('TRIM(COALESCE(g."RVCGMM", \'\')) = :partner')
        params["partner"] = partner_code.strip()

    dt_from = parse_optional_date(date_from)
    dt_to = parse_optional_date(date_to)
    if dt_from:
        conds.append('g."DDTGMM" >= :dt_from')
        params["dt_from"] = dt_from
    if dt_to:
        conds.append('g."DDTGMM" <= :dt_to')
        params["dt_to"] = dt_to
    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        conds.append(
            """(
                TRIM(COALESCE(g."RVCGMM", '')) ILIKE :s
                OR TRIM(COALESCE(c."TNMCM1", '')) ILIKE :s
                OR TRIM(COALESCE(v."TNMVM1", '')) ILIKE :s
                OR TRIM(COALESCE(g."NARGMM", '')) ILIKE :s
                OR TRIM(COALESCE(a."TNMAC1", '')) ILIKE :s
            )"""
        )

    acc_ord = ", ".join(
        [ebcdic_order_expr('g."AGPGMM"'), ebcdic_order_expr('g."ASGGMM"'), ebcdic_order_expr('g."ATPGMM"'), ebcdic_order_expr('g."ARNGMM"')]
    )
    rvc_ord = ebcdic_order_expr('g."RVCGMM"')
    pfx_ord = ebcdic_order_expr('g."PFXGMM"')
    if option == 2:
        order_sql = f'{rvc_ord}, {acc_ord}, {pfx_ord}, g."DDTGMM" ASC, g."DNOGMM" ASC, g."SEQGMM" ASC'
    else:
        order_sql = f'{acc_ord}, {rvc_ord}, {pfx_ord}, g."DDTGMM" ASC, g."DNOGMM" ASC, g."SEQGMM" ASC'

    rows = db.execute(
        text(
            f"""
            SELECT
                TRIM(COALESCE(g."BRNGMM", '')) AS branch_code,
                TRIM(COALESCE(g."DCDGMM", '')) AS doc_code,
                COALESCE(g."DNOGMM", 0) AS doc_no,
                COALESCE(g."SEQGMM", 0) AS seq_no,
                COALESCE(g."DDTGMM", 0) AS doc_date,
                TRIM(COALESCE(g."NARGMM", '')) AS narration,
                REPLACE(TRIM(COALESCE(g."PFXGMM", '')), '-', '') AS raw_pfx,
                TRIM(COALESCE(g."AGPGMM", '')) AS agp,
                TRIM(COALESCE(g."ASGGMM", '')) AS asg,
                TRIM(COALESCE(g."ATPGMM", '')) AS atp,
                TRIM(COALESCE(g."ARNGMM", '')) AS arn,
                UPPER(TRIM(COALESCE(g."DCRGMM", 'D'))) AS dcr,
                COALESCE(g."AMTGMM", 0) AS amount,
                TRIM(COALESCE(g."CHQGMM", '')) AS cheque_no,
                TRIM(COALESCE(g."RVCGMM", '')) AS partner_code,
                TRIM(COALESCE(a."TNMAC1", '')) AS acc_tnm,
                TRIM(COALESCE(a."ENMAC1", '')) AS acc_enm,
                TRIM(COALESCE(c."TNMCM1", '')) AS cust_tnm,
                TRIM(COALESCE(c."ENMCM1", '')) AS cust_enm,
                TRIM(COALESCE(v."TNMVM1", '')) AS vend_tnm,
                TRIM(COALESCE(v."ENMVM1", '')) AS vend_enm
            FROM iszdta."GSKGMM" g
            LEFT JOIN iszdta."GSKAC1" a
                ON TRIM(g."CMPGMM") = TRIM(a."CMPAC1")
               AND TRIM(COALESCE(g."AGPGMM", '')) = TRIM(COALESCE(a."AGPAC1", ''))
               AND TRIM(COALESCE(g."ASGGMM", '')) = TRIM(COALESCE(a."ASGAC1", ''))
               AND TRIM(COALESCE(g."ATPGMM", '')) = TRIM(COALESCE(a."ATPAC1", ''))
               AND TRIM(COALESCE(g."ARNGMM", '')) = TRIM(COALESCE(a."ARNAC1", ''))
            LEFT JOIN iszdta."BIKCM1" c ON TRIM(COALESCE(g."RVCGMM", '')) = TRIM(COALESCE(c."CNOCM1", '')) AND TRIM(COALESCE(g."RVCGMM", '')) != ''
            LEFT JOIN iszdta."BIKVM1" v ON TRIM(COALESCE(g."RVCGMM", '')) = TRIM(COALESCE(v."VNOVM1", '')) AND TRIM(COALESCE(g."RVCGMM", '')) != ''
            WHERE {" AND ".join(conds)}
            ORDER BY {order_sql}
            LIMIT :cap
            """
        ),
        params,
    ).mappings().fetchall()

    return _build_glr312_response(db, cmp, yr2, p, option, lang, [dict(r) for r in rows])


def _build_glr312_response(
    db: Session,
    cmp: str,
    yr2: int,
    period: int,
    option: int,
    lang: int,
    rows: List[Dict[str, Any]],
) -> Dict[str, Any]:
    pfx_map = load_org_prefix_map(db, cmp)
    tree: OrderedDict[Tuple[str, str], OrderedDict[Tuple[str, str], List[Dict[str, Any]]]] = OrderedDict()
    partners_seen = set()
    accounts_seen = set()

    for r in rows:
        acc_code = make_full_account_code(r["agp"], r["asg"], r["atp"], r["arn"])
        acc_name = pick_lang_name(r["acc_tnm"], r["acc_enm"], lang, acc_code)
        pcode = r["partner_code"] or "-"
        if r["cust_tnm"] or r["cust_enm"]:
            ptype = "ลูกค้า"
            pname = pick_lang_name(r["cust_tnm"], r["cust_enm"], lang, pcode)
        elif r["vend_tnm"] or r["vend_enm"]:
            ptype = "เจ้าหนี้/ผู้ขาย"
            pname = pick_lang_name(r["vend_tnm"], r["vend_enm"], lang, pcode)
        else:
            ptype = "ทั่วไป"
            pname = pcode
        r["_acc_code"] = acc_code
        r["_acc_name"] = acc_name
        r["_pcode"] = pcode
        r["_ptype"] = ptype
        r["_pname"] = pname
        accounts_seen.add(acc_code)
        partners_seen.add(pcode)

        if option == 2:
            l1, l2 = (pcode, pname), (acc_code, acc_name)
        else:
            l1, l2 = (acc_code, acc_name), (pcode, pname)
        tree.setdefault(l1, OrderedDict()).setdefault(l2, []).append(r)

    items: List[Dict[str, Any]] = []
    grand_dr = 0.0
    grand_cr = 0.0
    data_count = 0

    for (l1_code, l1_name), sub_map in tree.items():
        l1_dr, l1_cr = 0.0, 0.0
        for (l2_code, l2_name), grp_rows in sub_map.items():
            l2_dr, l2_cr = 0.0, 0.0
            for r in grp_rows:
                amt = round(float(r["amount"] or 0.0), 2)
                dr = amt if r["dcr"] == "D" else 0.0
                cr = amt if r["dcr"] == "C" else 0.0
                l2_dr += dr
                l2_cr += cr
                data_count += 1
                pinfo = pfx_map.get(r["raw_pfx"], {})
                items.append(
                    {
                        "row_type": "DATA",
                        "branch_code": r["branch_code"],
                        "account_code": r["_acc_code"],
                        "account_name": r["_acc_name"],
                        "partner_code": r["_pcode"],
                        "partner_type": r["_ptype"],
                        "partner_name": r["_pname"],
                        "prefix_code": format_prefix_display(r["raw_pfx"]),
                        "prefix_code_raw": r["raw_pfx"],
                        "prefix_name": pick_lang_name(pinfo.get("thai_name"), pinfo.get("eng_name"), lang, ""),
                        "doc_date": int(r["doc_date"] or 0),
                        "doc_date_formatted": yymmdd_to_ddmmyy(r["doc_date"]),
                        "doc_code": r["doc_code"],
                        "doc_no": int(r["doc_no"] or 0),
                        "doc_no_formatted": format_doc_no(r["doc_no"]),
                        "narration": r["narration"],
                        "cheque_no": r["cheque_no"],
                        "debit": dr,
                        "credit": cr,
                        "net_amount": round(dr - cr, 2),
                    }
                )
            sub_type = "SUBTOTAL_ACCOUNT" if option == 2 else "SUBTOTAL_PARTNER"
            sub_lbl = f"รวมรหัสบัญชี {l2_code} {l2_name}" if option == 2 else f"รวมคู่ค้า {l2_code} {l2_name}"
            items.append(
                {
                    "row_type": sub_type,
                    "account_code": l2_code if option == 2 else l1_code,
                    "partner_code": l1_code if option == 2 else l2_code,
                    "narration": sub_lbl,
                    "debit": round(l2_dr, 2),
                    "credit": round(l2_cr, 2),
                    "net_amount": round(l2_dr - l2_cr, 2),
                }
            )
            l1_dr += l2_dr
            l1_cr += l2_cr
        l1_type = "SUBTOTAL_PARTNER" if option == 2 else "SUBTOTAL_ACCOUNT"
        l1_lbl = f"รวมทั้งหมดคู่ค้า {l1_code} {l1_name}" if option == 2 else f"รวมทั้งหมดบัญชี {l1_code} {l1_name}"
        items.append(
            {
                "row_type": l1_type,
                "account_code": l1_code if option == 1 else "",
                "partner_code": l1_code if option == 2 else "",
                "narration": l1_lbl,
                "debit": round(l1_dr, 2),
                "credit": round(l1_cr, 2),
                "net_amount": round(l1_dr - l1_cr, 2),
            }
        )
        grand_dr += l1_dr
        grand_cr += l1_cr

    cinfo = get_company_info(db, cmp)
    opt_lbl = "จัดกลุ่มตามลูกหนี้/เจ้าหนี้ -> รหัสบัญชี" if option == 2 else "จัดกลุ่มตามรหัสบัญชี -> ลูกหนี้/เจ้าหนี้"
    return build_report_response(
        report_code="GLR312",
        title="รายงานบัญชีแยกประเภทตามลูกหนี้/เจ้าหนี้",
        company_code=cmp,
        company_name=cinfo["display_name"],
        subtitle=f"ปีบัญชี 20{yr2:02d} • งวด {period} • {opt_lbl}",
        items=items,
        summary={
            "option": option,
            "data_rows": data_count,
            "account_count": len(accounts_seen),
            "partner_count": len(partners_seen),
            "total_debit": round(grand_dr, 2),
            "total_credit": round(grand_cr, 2),
            "net_amount": round(grand_dr - grand_cr, 2),
        },
    )


def get_glr320(
    db: Session,
    company_code: str = "99",
    branch_code: Optional[str] = None,
    prefix_code: Optional[str] = None,
    year: int = 26,
    period: int = 1,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    doc_code: Optional[str] = None,
    lang: int = 1,
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """รายงานสมุดรายวันประจำเดือน เรียงตามรหัสเอกสาร -> เลขที่เอกสาร (GSKGMM)"""
    cmp = (company_code or "99").strip()
    yr2 = normalize_year2(year)
    p = max(1, min(12, int(period)))

    conds = [
        'TRIM(COALESCE(g."CMPGMM", \'\')) = :cmp',
        'g."YARGMM" = :yr',
        'g."PRDGMM" = :prd',
        "COALESCE(NULLIF(TRIM(g.\"STSGMM\"), ''), 'A') != 'I'",
        "TRIM(COALESCE(g.\"DCDGMM\", '')) != ''",
    ]
    params: Dict[str, Any] = {"cmp": cmp, "yr": yr2, "prd": p, "cap": MAX_REPORT_ROWS}

    brn = (branch_code or "").strip()
    if brn and brn.upper() != "ALL":
        conds.append('TRIM(COALESCE(g."BRNGMM", \'\')) = :brn')
        params["brn"] = brn
    pfx = normalize_prefix(prefix_code)
    if pfx and pfx.upper() != "ALL":
        conds.append("REPLACE(TRIM(COALESCE(g.\"PFXGMM\", '')), '-', '') = :pfx")
        params["pfx"] = pfx
    dcd = (doc_code or "").strip().upper()
    if dcd and dcd != "ALL":
        conds.append('UPPER(TRIM(COALESCE(g."DCDGMM", \'\'))) = :dcd')
        params["dcd"] = dcd
    dt_from = parse_optional_date(date_from)
    dt_to = parse_optional_date(date_to)
    if dt_from:
        conds.append('g."DDTGMM" >= :dt_from')
        params["dt_from"] = dt_from
    if dt_to:
        conds.append('g."DDTGMM" <= :dt_to')
        params["dt_to"] = dt_to
    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        conds.append(
            """(
                CAST(COALESCE(g."DNOGMM", 0) AS TEXT) ILIKE :s
                OR TRIM(COALESCE(g."DCDGMM", '')) ILIKE :s
                OR TRIM(COALESCE(g."NARGMM", '')) ILIKE :s
                OR TRIM(COALESCE(a."TNMAC1", '')) ILIKE :s
            )"""
        )

    dcd_ord = ebcdic_order_expr('g."DCDGMM"')
    order_sql = f'{dcd_ord}, g."DNOGMM" ASC, g."DDTGMM" ASC, g."SEQGMM" ASC'
    rows = db.execute(
        text(
            f"""
            SELECT
                TRIM(COALESCE(g."BRNGMM", '')) AS branch_code,
                TRIM(COALESCE(g."DCDGMM", '')) AS doc_code,
                COALESCE(g."DNOGMM", 0) AS doc_no,
                COALESCE(g."SEQGMM", 0) AS seq_no,
                COALESCE(g."DDTGMM", 0) AS doc_date,
                TRIM(COALESCE(g."NARGMM", '')) AS narration,
                REPLACE(TRIM(COALESCE(g."PFXGMM", '')), '-', '') AS raw_pfx,
                TRIM(COALESCE(g."AGPGMM", '')) AS agp,
                TRIM(COALESCE(g."ASGGMM", '')) AS asg,
                TRIM(COALESCE(g."ATPGMM", '')) AS atp,
                TRIM(COALESCE(g."ARNGMM", '')) AS arn,
                UPPER(TRIM(COALESCE(g."DCRGMM", 'D'))) AS dcr,
                COALESCE(g."AMTGMM", 0) AS amount,
                TRIM(COALESCE(g."CHQGMM", '')) AS cheque_no,
                TRIM(COALESCE(a."TNMAC1", '')) AS thai_name,
                TRIM(COALESCE(a."ENMAC1", '')) AS eng_name
            FROM iszdta."GSKGMM" g
            LEFT JOIN iszdta."GSKAC1" a
                ON TRIM(g."CMPGMM") = TRIM(a."CMPAC1")
               AND TRIM(COALESCE(g."AGPGMM", '')) = TRIM(COALESCE(a."AGPAC1", ''))
               AND TRIM(COALESCE(g."ASGGMM", '')) = TRIM(COALESCE(a."ASGAC1", ''))
               AND TRIM(COALESCE(g."ATPGMM", '')) = TRIM(COALESCE(a."ATPAC1", ''))
               AND TRIM(COALESCE(g."ARNGMM", '')) = TRIM(COALESCE(a."ARNAC1", ''))
            WHERE {" AND ".join(conds)}
            ORDER BY {order_sql}
            LIMIT :cap
            """
        ),
        params,
    ).mappings().fetchall()

    dc_map = load_doc_code_map(db)
    by_dc: OrderedDict[str, OrderedDict[Tuple[str, int], List[Dict[str, Any]]]] = OrderedDict()
    for r in rows:
        rd = dict(r)
        by_dc.setdefault(rd["doc_code"], OrderedDict()).setdefault((rd["branch_code"], int(rd["doc_no"] or 0)), []).append(rd)

    items: List[Dict[str, Any]] = []
    grand_dr, grand_cr, data_count, voucher_count = 0.0, 0.0, 0, 0
    for dc_k, docs in by_dc.items():
        dc_info = dc_map.get(dc_k, {})
        dc_name = pick_lang_name(dc_info.get("thai_name"), dc_info.get("eng_name"), lang, dc_k)
        dc_dr, dc_cr = 0.0, 0.0
        for (brn_k, dno_k), grp_rows in docs.items():
            voucher_count += 1
            d_dr, d_cr = 0.0, 0.0
            for idx, rd in enumerate(grp_rows):
                amt = round(float(rd["amount"] or 0.0), 2)
                dr = amt if rd["dcr"] == "D" else 0.0
                cr = amt if rd["dcr"] == "C" else 0.0
                d_dr += dr
                d_cr += cr
                data_count += 1
                full_acc = make_full_account_code(rd["agp"], rd["asg"], rd["atp"], rd["arn"])
                dno_fmt = format_doc_no(dno_k)
                ddt_fmt = yymmdd_to_ddmmyy(rd["doc_date"])
                items.append(
                    {
                        "row_type": "DATA",
                        "branch_code": brn_k,
                        "doc_code": dc_k,
                        "doc_code_name": dc_name,
                        "doc_no": dno_k,
                        "doc_no_formatted": dno_fmt,
                        "display_doc_no": dno_fmt if idx == 0 else "",
                        "doc_date": int(rd["doc_date"] or 0),
                        "doc_date_formatted": ddt_fmt,
                        "display_doc_date": ddt_fmt if idx == 0 else "",
                        "seq_no": int(rd["seq_no"] or 0),
                        "narration": rd["narration"],
                        "prefix_code": format_prefix_display(rd["raw_pfx"]),
                        "prefix_code_raw": rd["raw_pfx"],
                        "account_code": full_acc,
                        "account_name": pick_lang_name(rd["thai_name"], rd["eng_name"], lang, full_acc),
                        "cheque_no": rd["cheque_no"],
                        "debit": dr,
                        "credit": cr,
                    }
                )
            items.append(
                {
                    "row_type": "SUBTOTAL_DOC",
                    "branch_code": brn_k,
                    "doc_code": dc_k,
                    "doc_no": dno_k,
                    "doc_no_formatted": format_doc_no(dno_k),
                    "narration": f"รวมใบสำคัญ {dc_k}-{format_doc_no(dno_k)}",
                    "debit": round(d_dr, 2),
                    "credit": round(d_cr, 2),
                    "diff": round(d_dr - d_cr, 2),
                    "is_balanced": abs(d_dr - d_cr) < 0.005,
                }
            )
            dc_dr += d_dr
            dc_cr += d_cr
        items.append(
            {
                "row_type": "SUBTOTAL_DOC_CODE",
                "doc_code": dc_k,
                "doc_code_name": dc_name,
                "narration": f"รวมรหัสเอกสาร {dc_k} {dc_name} ({len(docs)} ใบสำคัญ)",
                "debit": round(dc_dr, 2),
                "credit": round(dc_cr, 2),
                "diff": round(dc_dr - dc_cr, 2),
                "is_balanced": abs(dc_dr - dc_cr) < 0.005,
            }
        )
        grand_dr += dc_dr
        grand_cr += dc_cr

    cinfo = get_company_info(db, cmp)
    return build_report_response(
        report_code="GLR320",
        title="รายงานสมุดรายวันประจำเดือน (เรียงตามรหัสเอกสาร)",
        company_code=cmp,
        company_name=cinfo["display_name"],
        subtitle=f"ปีบัญชี 20{yr2:02d} • งวด {p}",
        items=items,
        summary={
            "data_rows": data_count,
            "doc_code_count": len(by_dc),
            "voucher_count": voucher_count,
            "total_debit": round(grand_dr, 2),
            "total_credit": round(grand_cr, 2),
            "diff": round(grand_dr - grand_cr, 2),
            "is_balanced": abs(grand_dr - grand_cr) < 0.005,
        },
    )


def _fetch_tb_rows(
    db: Session,
    company_code: str,
    year2: int,
    table_name: str = "GSKTYY",
    branch_code: Optional[str] = None,
    prefix_code: Optional[str] = None,
    depts: Optional[List[str]] = None,
    from_dept: Optional[str] = None,
    to_dept: Optional[str] = None,
    from_account: Optional[str] = None,
    to_account: Optional[str] = None,
    order_mode: str = "acc_pfx",
    search: Optional[str] = None,
) -> List[Dict[str, Any]]:
    sfx = "TMM" if table_name == "GSKTMM" else "TYY"
    grp_col = 'TRIM(COALESCE(t."GRPTYY", \'\')) AS grp_code,' if sfx == "TYY" else "'' AS grp_code,"
    conds = [
        f'TRIM(COALESCE(t."CMP{sfx}", \'\')) = :cmp',
        f't."YAR{sfx}" = :yr',
        f"TRIM(COALESCE(t.\"AGP{sfx}\", '')) != ''",
    ]
    params: Dict[str, Any] = {"cmp": company_code, "yr": year2, "cap": MAX_REPORT_ROWS}

    brn = (branch_code or "").strip()
    if brn and brn.upper() != "ALL":
        conds.append(f"LEFT(REPLACE(TRIM(COALESCE(t.\"PFX{sfx}\", '')), '-', ''), 2) = :brn")
        params["brn"] = brn

    pfx = normalize_prefix(prefix_code)
    if pfx and pfx.upper() != "ALL":
        conds.append(f"REPLACE(TRIM(COALESCE(t.\"PFX{sfx}\", '')), '-', '') = :pfx")
        params["pfx"] = pfx

    if depts:
        clean_depts = [d.strip() for d in depts if d and d.strip() and d.strip().upper() != "ALL"]
        if clean_depts:
            placeholders = []
            for idx, dval in enumerate(clean_depts[:10]):
                pk = f"dep_{idx}"
                placeholders.append(f":{pk}")
                params[pk] = dval
            conds.append(f"SUBSTRING(REPLACE(TRIM(COALESCE(t.\"PFX{sfx}\", '')), '-', ''), 3, 2) IN ({', '.join(placeholders)})")

    if from_dept and from_dept.strip() and from_dept.strip().upper() != "ALL":
        conds.append(f"SUBSTRING(REPLACE(TRIM(COALESCE(t.\"PFX{sfx}\", '')), '-', ''), 3, 2) >= :f_dep")
        params["f_dep"] = from_dept.strip()
    if to_dept and to_dept.strip() and to_dept.strip().upper() != "ALL":
        conds.append(f"SUBSTRING(REPLACE(TRIM(COALESCE(t.\"PFX{sfx}\", '')), '-', ''), 3, 2) <= :t_dep")
        params["t_dep"] = to_dept.strip()

    compact_expr = (
        f"(COALESCE(TRIM(t.\"AGP{sfx}\"), '') || COALESCE(TRIM(t.\"ASG{sfx}\"), '') || "
        f"COALESCE(TRIM(t.\"ATP{sfx}\"), '') || COALESCE(TRIM(t.\"ARN{sfx}\"), ''))"
    )
    if from_account and from_account.strip():
        conds.append(f"{compact_expr} >= :f_acc")
        params["f_acc"] = from_account.replace("-", "").strip()
    if to_account and to_account.strip():
        conds.append(f"{compact_expr} <= :t_acc")
        params["t_acc"] = to_account.replace("-", "").strip()

    if search and search.strip():
        raw = search.strip()
        params["s"] = f"%{raw}%"
        params["sc"] = f"%{raw.replace('-', '')}%"
        conds.append(
            f"""(
                {compact_expr} ILIKE :sc
                OR TRIM(COALESCE(t."PFX{sfx}", '')) ILIKE :sc
                OR TRIM(COALESCE(a."TNMAC1", '')) ILIKE :s
                OR TRIM(COALESCE(a."ENMAC1", '')) ILIKE :s
            )"""
        )

    acc_ord = ", ".join(
        [
            ebcdic_order_expr(f't."AGP{sfx}"'),
            ebcdic_order_expr(f't."ASG{sfx}"'),
            ebcdic_order_expr(f't."ATP{sfx}"'),
            ebcdic_order_expr(f't."ARN{sfx}"'),
        ]
    )
    pfx_ord = ebcdic_order_expr(f't."PFX{sfx}"')
    grp_ord = ebcdic_order_expr('t."GRPTYY"')
    if order_mode == "pfx_acc":
        order_sql = f"{pfx_ord}, {acc_ord}"
    elif order_mode == "grp_acc_pfx" and sfx == "TYY":
        order_sql = f"{grp_ord}, {acc_ord}, {pfx_ord}"
    else:
        order_sql = f"{acc_ord}, {pfx_ord}"

    sql = f"""
        SELECT
            TRIM(COALESCE(t."AGP{sfx}", '')) AS agp,
            TRIM(COALESCE(t."ASG{sfx}", '')) AS asg,
            TRIM(COALESCE(t."ATP{sfx}", '')) AS atp,
            TRIM(COALESCE(t."ARN{sfx}", '')) AS arn,
            REPLACE(TRIM(COALESCE(t."PFX{sfx}", '')), '-', '') AS raw_pfx,
            {grp_col}
            TRIM(COALESCE(a."TNMAC1", '')) AS thai_name,
            TRIM(COALESCE(a."ENMAC1", '')) AS eng_name,
            TRIM(COALESCE(a."ACTAC1", t."ACT{sfx}", 'R')) AS act_code,
            TRIM(COALESCE(a."STTAC1", t."STT{sfx}", 'B')) AS stt_code,
            COALESCE(t."BFA{sfx}", 0) AS "BFATYY",
            COALESCE(t."A01{sfx}", 0) AS "A01TYY", COALESCE(t."A02{sfx}", 0) AS "A02TYY",
            COALESCE(t."A03{sfx}", 0) AS "A03TYY", COALESCE(t."A04{sfx}", 0) AS "A04TYY",
            COALESCE(t."A05{sfx}", 0) AS "A05TYY", COALESCE(t."A06{sfx}", 0) AS "A06TYY",
            COALESCE(t."A07{sfx}", 0) AS "A07TYY", COALESCE(t."A08{sfx}", 0) AS "A08TYY",
            COALESCE(t."A09{sfx}", 0) AS "A09TYY", COALESCE(t."A10{sfx}", 0) AS "A10TYY",
            COALESCE(t."A11{sfx}", 0) AS "A11TYY", COALESCE(t."A12{sfx}", 0) AS "A12TYY"
        FROM iszdta."{table_name}" t
        LEFT JOIN iszdta."GSKAC1" a
            ON TRIM(t."CMP{sfx}") = TRIM(a."CMPAC1")
           AND TRIM(COALESCE(t."AGP{sfx}", '')) = TRIM(COALESCE(a."AGPAC1", ''))
           AND TRIM(COALESCE(t."ASG{sfx}", '')) = TRIM(COALESCE(a."ASGAC1", ''))
           AND TRIM(COALESCE(t."ATP{sfx}", '')) = TRIM(COALESCE(a."ATPAC1", ''))
           AND TRIM(COALESCE(t."ARN{sfx}", '')) = TRIM(COALESCE(a."ARNAC1", ''))
        WHERE {" AND ".join(conds)}
        ORDER BY {order_sql}
        LIMIT :cap
    """
    return [dict(r) for r in db.execute(text(sql), params).mappings().fetchall()]


def _tb_metrics(row: Dict[str, Any], period: int, budget_row: Optional[Dict[str, Any]]) -> Dict[str, float]:
    stt = (row.get("stt_code") or "B").upper()
    cur_val, ytd_val = calc_tb_period_and_ytd(row, period, stt)
    cur_dr, cur_cr = split_dr_cr(cur_val)
    ytd_dr, ytd_cr = split_dr_cr(ytd_val)
    cur_bg, ytd_bg = calc_budget_period_and_ytd(budget_row, period) if budget_row else (0.0, 0.0)
    cur_act_abs = cur_dr if cur_dr > 0 else cur_cr
    ytd_act_abs = ytd_dr if ytd_dr > 0 else ytd_cr
    return {
        "cur_amount": cur_val,
        "cur_debit": cur_dr,
        "cur_credit": cur_cr,
        "cur_budget": cur_bg,
        "cur_var_pct": calc_variance_pct(cur_bg, cur_act_abs),
        "ytd_amount": ytd_val,
        "ytd_debit": ytd_dr,
        "ytd_credit": ytd_cr,
        "ytd_budget": ytd_bg,
        "ytd_var_pct": calc_variance_pct(ytd_bg, ytd_act_abs),
    }


def _sum_budget_rows(rows: List[Dict[str, Any]]) -> Dict[str, float]:
    out = {f"A{m:02d}BYY": 0.0 for m in range(1, 13)}
    for r in rows:
        for m in range(1, 13):
            k = f"A{m:02d}BYY"
            out[k] += float(r.get(k) or 0.0)
    return out


def get_glr330(
    db: Session,
    company_code: str = "99",
    branch_code: Optional[str] = None,
    prefix_code: Optional[str] = None,
    year: int = 26,
    period: int = 1,
    lang: int = 1,
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """งบทดลองแยกตามรหัสแผนกและรหัสบัญชี (GSKTYY + GSKBYY, สูตร B/P แท้)"""
    cmp = (company_code or "99").strip()
    yr2 = normalize_year2(year)
    p = max(1, min(12, int(period)))

    rows = _fetch_tb_rows(
        db=db,
        company_code=cmp,
        year2=yr2,
        table_name="GSKTYY",
        branch_code=branch_code,
        prefix_code=prefix_code,
        order_mode="pfx_acc",
        search=search,
    )
    bmap = load_budget_map(db, cmp, yr2)
    pfx_map = load_org_prefix_map(db, cmp)

    by_pfx: OrderedDict[str, List[Dict[str, Any]]] = OrderedDict()
    for r in rows:
        by_pfx.setdefault(r["raw_pfx"], []).append(r)

    items: List[Dict[str, Any]] = []
    g_cur_dr = g_cur_cr = g_cur_bg = g_ytd_dr = g_ytd_cr = g_ytd_bg = 0.0
    data_count = 0

    for pfx_raw, grp_rows in by_pfx.items():
        pinfo = pfx_map.get(pfx_raw, {})
        pfx_disp = format_prefix_display(pfx_raw)
        pfx_name = pick_lang_name(pinfo.get("thai_name"), pinfo.get("eng_name"), lang, pfx_disp)
        p_cur_dr = p_cur_cr = p_cur_bg = p_ytd_dr = p_ytd_cr = p_ytd_bg = 0.0

        for r in grp_rows:
            compact = make_compact_account_code(r["agp"], r["asg"], r["atp"], r["arn"])
            full = make_full_account_code(r["agp"], r["asg"], r["atp"], r["arn"])
            m = _tb_metrics(r, p, bmap.get((compact, pfx_raw)))
            p_cur_dr += m["cur_debit"]
            p_cur_cr += m["cur_credit"]
            p_cur_bg += m["cur_budget"]
            p_ytd_dr += m["ytd_debit"]
            p_ytd_cr += m["ytd_credit"]
            p_ytd_bg += m["ytd_budget"]
            data_count += 1
            items.append(
                {
                    "row_type": "DATA",
                    "prefix_code": pfx_disp,
                    "prefix_code_raw": pfx_raw,
                    "prefix_name": pfx_name,
                    "account_code": full,
                    "compact_code": compact,
                    "account_name": pick_lang_name(r["thai_name"], r["eng_name"], lang, full),
                    "act_code": r["act_code"],
                    "stt_code": r["stt_code"],
                    **m,
                }
            )

        items.append(
            {
                "row_type": "SUBTOTAL_PREFIX",
                "prefix_code": pfx_disp,
                "prefix_code_raw": pfx_raw,
                "prefix_name": pfx_name,
                "account_code": "",
                "account_name": f"รวมรหัสแผนก {pfx_disp} {pfx_name}",
                "cur_debit": round(p_cur_dr, 2),
                "cur_credit": round(p_cur_cr, 2),
                "cur_budget": round(p_cur_bg, 2),
                "cur_var_pct": calc_variance_pct(p_cur_bg, p_cur_dr - p_cur_cr),
                "ytd_debit": round(p_ytd_dr, 2),
                "ytd_credit": round(p_ytd_cr, 2),
                "ytd_budget": round(p_ytd_bg, 2),
                "ytd_var_pct": calc_variance_pct(p_ytd_bg, p_ytd_dr - p_ytd_cr),
            }
        )
        g_cur_dr += p_cur_dr
        g_cur_cr += p_cur_cr
        g_cur_bg += p_cur_bg
        g_ytd_dr += p_ytd_dr
        g_ytd_cr += p_ytd_cr
        g_ytd_bg += p_ytd_bg

    cinfo = get_company_info(db, cmp)
    return build_report_response(
        report_code="GLR330",
        title="รายงานงบทดลองแยกตามรหัสแผนก",
        company_code=cmp,
        company_name=cinfo["display_name"],
        subtitle=f"ปีบัญชี 20{yr2:02d} • งวดที่ {p}",
        items=items,
        summary={
            "data_rows": data_count,
            "prefix_count": len(by_pfx),
            "total_cur_debit": round(g_cur_dr, 2),
            "total_cur_credit": round(g_cur_cr, 2),
            "total_cur_budget": round(g_cur_bg, 2),
            "total_ytd_debit": round(g_ytd_dr, 2),
            "total_ytd_credit": round(g_ytd_cr, 2),
            "total_ytd_budget": round(g_ytd_bg, 2),
            "total_debit": round(g_ytd_dr, 2),
            "total_credit": round(g_ytd_cr, 2),
            "diff": round(g_ytd_dr - g_ytd_cr, 2),
            "is_balanced": abs(g_ytd_dr - g_ytd_cr) < 0.005,
        },
    )


def _consolidate_tb_group(
    grp_rows: List[Dict[str, Any]],
    bmap: Dict[Tuple[str, str], Dict[str, Any]],
    period: int,
) -> Dict[str, float]:
    agg: Dict[str, Any] = {
        "stt_code": grp_rows[0]["stt_code"],
        "BFATYY": sum(float(r["BFATYY"] or 0.0) for r in grp_rows),
    }
    for m in range(1, 13):
        k = f"A{m:02d}TYY"
        agg[k] = sum(float(r[k] or 0.0) for r in grp_rows)
    b_rows = []
    for r in grp_rows:
        compact = make_compact_account_code(r["agp"], r["asg"], r["atp"], r["arn"])
        br = bmap.get((compact, r["raw_pfx"]))
        if br:
            b_rows.append(br)
    b_agg = _sum_budget_rows(b_rows) if b_rows else None
    return _tb_metrics(agg, period, b_agg)


def get_glr340(
    db: Session,
    company_code: str = "99",
    branch_code: Optional[str] = None,
    depts: Optional[str] = None,
    year: int = 26,
    period: int = 1,
    option: int = 1,
    select_mode: int = 1,
    lang: int = 1,
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """งบทดลองระดับบริษัท/แผนก (GSKTYY [1] หรือ GSKTMM [2] + GSKBYY, รองรับเลือกหลายแผนก)"""
    cmp = (company_code or "99").strip()
    yr2 = normalize_year2(year)
    p = max(1, min(12, int(period)))
    tbl = "GSKTMM" if select_mode == 2 else "GSKTYY"
    dept_list = [d.strip() for d in (depts or "").split(",") if d.strip()] if depts else None

    rows = _fetch_tb_rows(
        db=db,
        company_code=cmp,
        year2=yr2,
        table_name=tbl,
        branch_code=branch_code,
        depts=dept_list,
        order_mode="acc_pfx",
        search=search,
    )
    bmap = load_budget_map(db, cmp, yr2)
    pfx_map = load_org_prefix_map(db, cmp)

    by_acc: OrderedDict[str, List[Dict[str, Any]]] = OrderedDict()
    for r in rows:
        compact = make_compact_account_code(r["agp"], r["asg"], r["atp"], r["arn"])
        by_acc.setdefault(compact, []).append(r)

    items: List[Dict[str, Any]] = []
    g_cur_dr = g_cur_cr = g_cur_bg = g_ytd_dr = g_ytd_cr = g_ytd_bg = 0.0
    data_count = 0

    for compact, grp_rows in by_acc.items():
        first = grp_rows[0]
        full = make_full_account_code(first["agp"], first["asg"], first["atp"], first["arn"])
        acc_name = pick_lang_name(first["thai_name"], first["eng_name"], lang, full)
        if option == 2:
            m = _consolidate_tb_group(grp_rows, bmap, p)
            data_count += 1
            items.append(
                {
                    "row_type": "DATA",
                    "account_code": full,
                    "compact_code": compact,
                    "account_name": acc_name,
                    "prefix_code": "",
                    "prefix_name": "",
                    "act_code": first["act_code"],
                    "stt_code": first["stt_code"],
                    **m,
                }
            )
            g_cur_dr += m["cur_debit"]
            g_cur_cr += m["cur_credit"]
            g_cur_bg += m["cur_budget"]
            g_ytd_dr += m["ytd_debit"]
            g_ytd_cr += m["ytd_credit"]
            g_ytd_bg += m["ytd_budget"]
        else:
            a_cur_dr = a_cur_cr = a_cur_bg = a_ytd_dr = a_ytd_cr = a_ytd_bg = 0.0
            for r in grp_rows:
                pfx_raw = r["raw_pfx"]
                pinfo = pfx_map.get(pfx_raw, {})
                m = _tb_metrics(r, p, bmap.get((compact, pfx_raw)))
                a_cur_dr += m["cur_debit"]
                a_cur_cr += m["cur_credit"]
                a_cur_bg += m["cur_budget"]
                a_ytd_dr += m["ytd_debit"]
                a_ytd_cr += m["ytd_credit"]
                a_ytd_bg += m["ytd_budget"]
                data_count += 1
                items.append(
                    {
                        "row_type": "DATA",
                        "account_code": full,
                        "compact_code": compact,
                        "account_name": acc_name,
                        "prefix_code": format_prefix_display(pfx_raw),
                        "prefix_code_raw": pfx_raw,
                        "prefix_name": pick_lang_name(pinfo.get("thai_name"), pinfo.get("eng_name"), lang, ""),
                        "act_code": r["act_code"],
                        "stt_code": r["stt_code"],
                        **m,
                    }
                )
            if len(grp_rows) > 1:
                items.append(
                    {
                        "row_type": "SUBTOTAL_ACCOUNT",
                        "account_code": full,
                        "account_name": f"รวมบัญชี {full} {acc_name}",
                        "prefix_code": "",
                        "cur_debit": round(a_cur_dr, 2),
                        "cur_credit": round(a_cur_cr, 2),
                        "cur_budget": round(a_cur_bg, 2),
                        "cur_var_pct": calc_variance_pct(a_cur_bg, a_cur_dr - a_cur_cr),
                        "ytd_debit": round(a_ytd_dr, 2),
                        "ytd_credit": round(a_ytd_cr, 2),
                        "ytd_budget": round(a_ytd_bg, 2),
                        "ytd_var_pct": calc_variance_pct(a_ytd_bg, a_ytd_dr - a_ytd_cr),
                    }
                )
            g_cur_dr += a_cur_dr
            g_cur_cr += a_cur_cr
            g_cur_bg += a_cur_bg
            g_ytd_dr += a_ytd_dr
            g_ytd_cr += a_ytd_cr
            g_ytd_bg += a_ytd_bg

    cinfo = get_company_info(db, cmp)
    opt_lbl = "แบบสรุปตามรหัสบัญชี" if option == 2 else "แบบละเอียดตามรหัสแผนก"
    sel_lbl = "ไม่รวมรายการปิดบัญชีสิ้นปี" if select_mode == 2 else "งบทดลองปกติ"
    return build_report_response(
        report_code="GLR340",
        title="รายงานงบทดลองระดับบริษัท/แผนก",
        company_code=cmp,
        company_name=cinfo["display_name"],
        subtitle=f"ปีบัญชี 20{yr2:02d} • งวดที่ {p} • {opt_lbl} • {sel_lbl}",
        items=items,
        summary={
            "option": option,
            "select_mode": select_mode,
            "data_rows": data_count,
            "account_count": len(by_acc),
            "total_cur_debit": round(g_cur_dr, 2),
            "total_cur_credit": round(g_cur_cr, 2),
            "total_cur_budget": round(g_cur_bg, 2),
            "total_ytd_debit": round(g_ytd_dr, 2),
            "total_ytd_credit": round(g_ytd_cr, 2),
            "total_ytd_budget": round(g_ytd_bg, 2),
            "total_debit": round(g_ytd_dr, 2),
            "total_credit": round(g_ytd_cr, 2),
            "diff": round(g_ytd_dr - g_ytd_cr, 2),
            "is_balanced": abs(g_ytd_dr - g_ytd_cr) < 0.005,
        },
    )


def get_glr350(
    db: Session,
    company_code: str = "99",
    year: int = 26,
    period: int = 1,
    option: int = 1,
    lang: int = 1,
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """งบทดลองแยกตามกลุ่มรหัสแผนก GRPTYY (GSKTYY + GSKBYY)"""
    cmp = (company_code or "99").strip()
    yr2 = normalize_year2(year)
    p = max(1, min(12, int(period)))

    rows = _fetch_tb_rows(
        db=db,
        company_code=cmp,
        year2=yr2,
        table_name="GSKTYY",
        order_mode="grp_acc_pfx",
        search=search,
    )
    bmap = load_budget_map(db, cmp, yr2)
    pfx_map = load_org_prefix_map(db, cmp)

    by_grp: OrderedDict[str, OrderedDict[str, List[Dict[str, Any]]]] = OrderedDict()
    for r in rows:
        gk = r["grp_code"] or ""
        compact = make_compact_account_code(r["agp"], r["asg"], r["atp"], r["arn"])
        by_grp.setdefault(gk, OrderedDict()).setdefault(compact, []).append(r)

    items: List[Dict[str, Any]] = []
    g_cur_dr = g_cur_cr = g_cur_bg = g_ytd_dr = g_ytd_cr = g_ytd_bg = 0.0
    data_count = 0

    for gk, acc_map in by_grp.items():
        grp_label = f"กลุ่ม {gk}" if gk else "กลุ่มทั่วไป (ไม่ระบุกลุ่ม)"
        gp_cur_dr = gp_cur_cr = gp_cur_bg = gp_ytd_dr = gp_ytd_cr = gp_ytd_bg = 0.0
        for compact, grp_rows in acc_map.items():
            first = grp_rows[0]
            full = make_full_account_code(first["agp"], first["asg"], first["atp"], first["arn"])
            acc_name = pick_lang_name(first["thai_name"], first["eng_name"], lang, full)
            if option == 2:
                m = _consolidate_tb_group(grp_rows, bmap, p)
                data_count += 1
                items.append(
                    {
                        "row_type": "DATA",
                        "group_code": gk,
                        "group_label": grp_label,
                        "account_code": full,
                        "compact_code": compact,
                        "account_name": acc_name,
                        "prefix_code": "",
                        "prefix_name": "",
                        "act_code": first["act_code"],
                        "stt_code": first["stt_code"],
                        **m,
                    }
                )
                gp_cur_dr += m["cur_debit"]
                gp_cur_cr += m["cur_credit"]
                gp_cur_bg += m["cur_budget"]
                gp_ytd_dr += m["ytd_debit"]
                gp_ytd_cr += m["ytd_credit"]
                gp_ytd_bg += m["ytd_budget"]
            else:
                a_cur_dr = a_cur_cr = a_cur_bg = a_ytd_dr = a_ytd_cr = a_ytd_bg = 0.0
                for r in grp_rows:
                    pfx_raw = r["raw_pfx"]
                    pinfo = pfx_map.get(pfx_raw, {})
                    m = _tb_metrics(r, p, bmap.get((compact, pfx_raw)))
                    a_cur_dr += m["cur_debit"]
                    a_cur_cr += m["cur_credit"]
                    a_cur_bg += m["cur_budget"]
                    a_ytd_dr += m["ytd_debit"]
                    a_ytd_cr += m["ytd_credit"]
                    a_ytd_bg += m["ytd_budget"]
                    data_count += 1
                    items.append(
                        {
                            "row_type": "DATA",
                            "group_code": gk,
                            "group_label": grp_label,
                            "account_code": full,
                            "compact_code": compact,
                            "account_name": acc_name,
                            "prefix_code": format_prefix_display(pfx_raw),
                            "prefix_code_raw": pfx_raw,
                            "prefix_name": pick_lang_name(pinfo.get("thai_name"), pinfo.get("eng_name"), lang, ""),
                            "act_code": r["act_code"],
                            "stt_code": r["stt_code"],
                            **m,
                        }
                    )
                if len(grp_rows) > 1:
                    items.append(
                        {
                            "row_type": "SUBTOTAL_ACCOUNT",
                            "group_code": gk,
                            "group_label": grp_label,
                            "account_code": full,
                            "account_name": f"รวมบัญชี {full} {acc_name}",
                            "cur_debit": round(a_cur_dr, 2),
                            "cur_credit": round(a_cur_cr, 2),
                            "cur_budget": round(a_cur_bg, 2),
                            "cur_var_pct": calc_variance_pct(a_cur_bg, a_cur_dr - a_cur_cr),
                            "ytd_debit": round(a_ytd_dr, 2),
                            "ytd_credit": round(a_ytd_cr, 2),
                            "ytd_budget": round(a_ytd_bg, 2),
                            "ytd_var_pct": calc_variance_pct(a_ytd_bg, a_ytd_dr - a_ytd_cr),
                        }
                    )
                gp_cur_dr += a_cur_dr
                gp_cur_cr += a_cur_cr
                gp_cur_bg += a_cur_bg
                gp_ytd_dr += a_ytd_dr
                gp_ytd_cr += a_ytd_cr
                gp_ytd_bg += a_ytd_bg

        items.append(
            {
                "row_type": "SUBTOTAL_GROUP",
                "group_code": gk,
                "group_label": grp_label,
                "account_code": "",
                "account_name": f"รวม{grp_label}",
                "cur_debit": round(gp_cur_dr, 2),
                "cur_credit": round(gp_cur_cr, 2),
                "cur_budget": round(gp_cur_bg, 2),
                "cur_var_pct": calc_variance_pct(gp_cur_bg, gp_cur_dr - gp_cur_cr),
                "ytd_debit": round(gp_ytd_dr, 2),
                "ytd_credit": round(gp_ytd_cr, 2),
                "ytd_budget": round(gp_ytd_bg, 2),
                "ytd_var_pct": calc_variance_pct(gp_ytd_bg, gp_ytd_dr - gp_ytd_cr),
            }
        )
        g_cur_dr += gp_cur_dr
        g_cur_cr += gp_cur_cr
        g_cur_bg += gp_cur_bg
        g_ytd_dr += gp_ytd_dr
        g_ytd_cr += gp_ytd_cr
        g_ytd_bg += gp_ytd_bg

    cinfo = get_company_info(db, cmp)
    opt_lbl = "แบบสรุปตามรหัสบัญชี" if option == 2 else "แบบละเอียดตามรหัสแผนก"
    return build_report_response(
        report_code="GLR350",
        title="รายงานงบทดลองแยกตามกลุ่มรหัสแผนก",
        company_code=cmp,
        company_name=cinfo["display_name"],
        subtitle=f"ปีบัญชี 20{yr2:02d} • งวดที่ {p} • {opt_lbl}",
        items=items,
        summary={
            "option": option,
            "data_rows": data_count,
            "group_count": len(by_grp),
            "total_cur_debit": round(g_cur_dr, 2),
            "total_cur_credit": round(g_cur_cr, 2),
            "total_cur_budget": round(g_cur_bg, 2),
            "total_ytd_debit": round(g_ytd_dr, 2),
            "total_ytd_credit": round(g_ytd_cr, 2),
            "total_ytd_budget": round(g_ytd_bg, 2),
            "total_debit": round(g_ytd_dr, 2),
            "total_credit": round(g_ytd_cr, 2),
            "diff": round(g_ytd_dr - g_ytd_cr, 2),
            "is_balanced": abs(g_ytd_dr - g_ytd_cr) < 0.005,
        },
    )


def get_glr370(
    db: Session,
    company_code: str = "99",
    branch_code: Optional[str] = None,
    depts: Optional[str] = None,
    year: int = 26,
    period: int = 12,
    from_account: Optional[str] = None,
    to_account: Optional[str] = None,
    option: int = 1,
    lang: int = 1,
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """รายงานงบทดลองรายเดือน 12 งวด (GSKTYY): option=1/3 ละเอียด, option=2 สรุปตามบัญชี"""
    cmp = (company_code or "99").strip()
    yr2 = normalize_year2(year)
    p = max(1, min(12, int(period)))
    dept_list = [d.strip() for d in (depts or "").split(",") if d.strip()] if depts else None

    rows = _fetch_tb_rows(
        db=db,
        company_code=cmp,
        year2=yr2,
        table_name="GSKTYY",
        branch_code=branch_code,
        depts=dept_list,
        from_account=from_account,
        to_account=to_account,
        order_mode="acc_pfx",
        search=search,
    )
    pfx_map = load_org_prefix_map(db, cmp)

    by_acc: OrderedDict[str, List[Dict[str, Any]]] = OrderedDict()
    for r in rows:
        compact = make_compact_account_code(r["agp"], r["asg"], r["atp"], r["arn"])
        by_acc.setdefault(compact, []).append(r)

    items: List[Dict[str, Any]] = []
    tot_bf = 0.0
    tot_months = [0.0] * 12
    tot_all = 0.0
    data_count = 0

    for compact, grp_rows in by_acc.items():
        first = grp_rows[0]
        full = make_full_account_code(first["agp"], first["asg"], first["atp"], first["arn"])
        acc_name = pick_lang_name(first["thai_name"], first["eng_name"], lang, full)

        if option == 2:
            agg: Dict[str, Any] = {
                "stt_code": first["stt_code"],
                "BFATYY": sum(float(r["BFATYY"] or 0.0) for r in grp_rows),
            }
            for m in range(1, 13):
                k = f"A{m:02d}TYY"
                agg[k] = sum(float(r[k] or 0.0) for r in grp_rows)
            bf, vals, row_tot = calc_12month_movements(agg, p, first["stt_code"])
            item: Dict[str, Any] = {
                "row_type": "DATA",
                "account_code": full,
                "compact_code": compact,
                "account_name": acc_name,
                "prefix_code": "",
                "prefix_name": "",
                "stt_code": first["stt_code"],
                "bf_amount": bf,
                "total_amount": row_tot,
            }
            for i in range(12):
                item[f"p{i + 1:02d}"] = vals[i]
                tot_months[i] += vals[i]
            tot_bf += bf
            tot_all += row_tot
            data_count += 1
            items.append(item)
        else:
            acc_bf = 0.0
            acc_months = [0.0] * 12
            acc_tot = 0.0
            for r in grp_rows:
                bf, vals, row_tot = calc_12month_movements(r, p, r["stt_code"])
                pfx_raw = r["raw_pfx"]
                pinfo = pfx_map.get(pfx_raw, {})
                item = {
                    "row_type": "DATA",
                    "account_code": full,
                    "compact_code": compact,
                    "account_name": acc_name,
                    "prefix_code": format_prefix_display(pfx_raw),
                    "prefix_code_raw": pfx_raw,
                    "prefix_name": pick_lang_name(pinfo.get("thai_name"), pinfo.get("eng_name"), lang, ""),
                    "stt_code": r["stt_code"],
                    "bf_amount": bf,
                    "total_amount": row_tot,
                }
                for i in range(12):
                    item[f"p{i + 1:02d}"] = vals[i]
                    acc_months[i] += vals[i]
                acc_bf += bf
                acc_tot += row_tot
                data_count += 1
                items.append(item)
            if len(grp_rows) > 1:
                sub: Dict[str, Any] = {
                    "row_type": "SUBTOTAL_ACCOUNT",
                    "account_code": full,
                    "account_name": f"รวมบัญชี {full} {acc_name}",
                    "prefix_code": "",
                    "bf_amount": round(acc_bf, 2),
                    "total_amount": round(acc_tot, 2),
                }
                for i in range(12):
                    sub[f"p{i + 1:02d}"] = round(acc_months[i], 2)
                items.append(sub)
            tot_bf += acc_bf
            for i in range(12):
                tot_months[i] += acc_months[i]
            tot_all += acc_tot

    cinfo = get_company_info(db, cmp)
    opt_lbl = "แบบสรุปตามรหัสบัญชี" if option == 2 else "แบบละเอียดตามรหัสแผนก"
    summary: Dict[str, Any] = {
        "option": option,
        "data_rows": data_count,
        "account_count": len(by_acc),
        "total_bf": round(tot_bf, 2),
        "total_amount": round(tot_all, 2),
        "total_debit": round(tot_all, 2) if tot_all > 0 else 0.0,
        "total_credit": round(abs(tot_all), 2) if tot_all < 0 else 0.0,
    }
    for i in range(12):
        summary[f"p{i + 1:02d}"] = round(tot_months[i], 2)
    return build_report_response(
        report_code="GLR370",
        title="รายงานงบทดลองรายเดือน (12 งวด)",
        company_code=cmp,
        company_name=cinfo["display_name"],
        subtitle=f"ปีบัญชี 20{yr2:02d} • ถึงงวดที่ {p} • {opt_lbl}",
        items=items,
        summary=summary,
    )


def get_glr372(
    db: Session,
    company_code: str = "99",
    branch_code: Optional[str] = None,
    from_dept: Optional[str] = None,
    to_dept: Optional[str] = None,
    year: int = 26,
    period: int = 12,
    from_account: Optional[str] = None,
    to_account: Optional[str] = None,
    lang: int = 1,
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """รายงานเปรียบเทียบงบทดลองจริงกับงบประมาณ 12 งวด (GSKTYY + GSKBYY)"""
    cmp = (company_code or "99").strip()
    yr2 = normalize_year2(year)
    p = max(1, min(12, int(period)))

    rows = _fetch_tb_rows(
        db=db,
        company_code=cmp,
        year2=yr2,
        table_name="GSKTYY",
        branch_code=branch_code,
        from_dept=from_dept,
        to_dept=to_dept,
        from_account=from_account,
        to_account=to_account,
        order_mode="acc_pfx",
        search=search,
    )
    bmap = load_budget_map(db, cmp, yr2)
    pfx_map = load_org_prefix_map(db, cmp)

    items: List[Dict[str, Any]] = []
    tot_act = [0.0] * 12
    tot_bgt = [0.0] * 12
    grand_act = 0.0
    grand_bgt = 0.0

    for r in rows:
        compact = make_compact_account_code(r["agp"], r["asg"], r["atp"], r["arn"])
        full = make_full_account_code(r["agp"], r["asg"], r["atp"], r["arn"])
        pfx_raw = r["raw_pfx"]
        pinfo = pfx_map.get(pfx_raw, {})

        bf, act_vals, act_tot = calc_12month_movements(r, p, r["stt_code"])
        brow = bmap.get((compact, pfx_raw))
        bgt_vals = [
            round(float(brow.get(f"A{m:02d}BYY") or 0.0), 2) if (brow and m <= p) else 0.0
            for m in range(1, 13)
        ]
        bgt_tot = round(sum(bgt_vals), 2)
        var_vals = [round(bgt_vals[i] - act_vals[i], 2) for i in range(12)]
        var_tot = round(bgt_tot - act_tot, 2)

        for i in range(12):
            tot_act[i] += act_vals[i]
            tot_bgt[i] += bgt_vals[i]
        grand_act += act_tot
        grand_bgt += bgt_tot

        item: Dict[str, Any] = {
            "row_type": "DATA",
            "account_code": full,
            "compact_code": compact,
            "account_name": pick_lang_name(r["thai_name"], r["eng_name"], lang, full),
            "prefix_code": format_prefix_display(pfx_raw),
            "prefix_code_raw": pfx_raw,
            "prefix_name": pick_lang_name(pinfo.get("thai_name"), pinfo.get("eng_name"), lang, ""),
            "stt_code": r["stt_code"],
            "bf_amount": bf,
            "actual_total": act_tot,
            "budget_total": bgt_tot,
            "var_total": var_tot,
            "var_pct": calc_variance_pct(bgt_tot, act_tot),
            "total_amount": act_tot,
        }
        for i in range(12):
            mm = f"{i + 1:02d}"
            item[f"p{mm}"] = act_vals[i]
            item[f"actual_p{mm}"] = act_vals[i]
            item[f"budget_p{mm}"] = bgt_vals[i]
            item[f"var_p{mm}"] = var_vals[i]
        items.append(item)

    cinfo = get_company_info(db, cmp)
    summary: Dict[str, Any] = {
        "actual_total": round(grand_act, 2),
        "budget_total": round(grand_bgt, 2),
        "var_total": round(grand_bgt - grand_act, 2),
        "var_pct": calc_variance_pct(grand_bgt, grand_act),
        "total_debit": round(grand_act, 2) if grand_act > 0 else 0.0,
        "total_credit": round(abs(grand_act), 2) if grand_act < 0 else 0.0,
    }
    for i in range(12):
        mm = f"{i + 1:02d}"
        summary[f"actual_p{mm}"] = round(tot_act[i], 2)
        summary[f"budget_p{mm}"] = round(tot_bgt[i], 2)
        summary[f"var_p{mm}"] = round(tot_bgt[i] - tot_act[i], 2)

    return build_report_response(
        report_code="GLR372",
        title="รายงานเปรียบเทียบงบทดลองจริงกับงบประมาณ (12 งวด)",
        company_code=cmp,
        company_name=cinfo["display_name"],
        subtitle=f"ปีบัญชี 20{yr2:02d} • ถึงงวดที่ {p}",
        items=items,
        summary=summary,
    )


def get_historical_ledger_legacy(
    db: Session,
    search: Optional[str] = None,
    doc_code: Optional[str] = None,
    limit: int = 100,
    offset: int = 0,
) -> Dict[str, Any]:
    """Legacy parity endpoint for GET /api/v1/gl/historical-ledger (GSKGT2)."""
    conds = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}
    if doc_code and doc_code.strip():
        conds.append('TRIM(g."DCDGT2") = :dcd')
        params["dcd"] = doc_code.strip().upper()
    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        conds.append(
            """(
                CAST(g."DNOGT2" AS TEXT) ILIKE :s
                OR g."NARGT2" ILIKE :s
                OR TRIM(g."PFXGT2") ILIKE :s
                OR TRIM(COALESCE(g."AGPGT2",'') || '-' || COALESCE(g."ASGGT2",'') || '-' || COALESCE(g."ATPGT2",'') || '-' || COALESCE(g."ARNGT2",'')) ILIKE :s
            )"""
        )

    where_sql = " AND ".join(conds)
    total = db.execute(text(f'SELECT COUNT(*) FROM iszdta."GSKGT2" g WHERE {where_sql}'), params).scalar() or 0
    rows = db.execute(
        text(
            f"""
            SELECT
                COALESCE(NULLIF(TRIM(g."STSGT2"), ''), 'A') AS status,
                g."YARGT2" AS year,
                TRIM(g."CMPGT2") AS company_code,
                TRIM(g."BRNGT2") AS branch_code,
                g."PRDGT2" AS period,
                TRIM(g."DCDGT2") AS doc_code,
                g."DNOGT2" AS doc_no,
                g."SEQGT2" AS seq_no,
                g."DDTGT2" AS doc_date,
                TRIM(COALESCE(g."NARGT2", '')) AS narration,
                TRIM(COALESCE(g."PFXGT2", '')) AS prefix_code,
                TRIM(COALESCE(g."AGPGT2", '')) AS acc_grp,
                TRIM(COALESCE(g."ASGGT2", '')) AS acc_subgrp,
                TRIM(COALESCE(g."ATPGT2", '')) AS acc_type_code,
                TRIM(COALESCE(g."ARNGT2", '')) AS acc_running,
                TRIM(COALESCE(a."TNMAC1", '')) AS thai_name,
                TRIM(COALESCE(a."ENMAC1", '')) AS eng_name,
                TRIM(COALESCE(g."DCRGT2", 'D')) AS debit_credit,
                COALESCE(g."AMTGT2", 0) AS amount,
                TRIM(COALESCE(g."RVCGT2", '')) AS ref_voucher,
                TRIM(COALESCE(g."USRGT2", '')) AS user_id
            FROM iszdta."GSKGT2" g
            LEFT JOIN iszdta."GSKAC1" a
                ON TRIM(g."CMPGT2") = TRIM(a."CMPAC1")
               AND TRIM(COALESCE(g."AGPGT2", '')) = TRIM(COALESCE(a."AGPAC1", ''))
               AND TRIM(COALESCE(g."ASGGT2", '')) = TRIM(COALESCE(a."ASGAC1", ''))
               AND TRIM(COALESCE(g."ATPGT2", '')) = TRIM(COALESCE(a."ATPAC1", ''))
               AND TRIM(COALESCE(g."ARNGT2", '')) = TRIM(COALESCE(a."ARNAC1", ''))
            WHERE {where_sql}
            ORDER BY g."DDTGT2" DESC, g."DNOGT2" DESC, g."SEQGT2" ASC
            LIMIT :limit OFFSET :offset
            """
        ),
        params,
    ).mappings().fetchall()

    items: List[Dict[str, Any]] = []
    tot_dr = 0.0
    tot_cr = 0.0
    for r in rows:
        it = dict(r)
        st = normalize_status(it.get("status"))
        it["status"] = st
        it["status_text"] = status_text(st)
        it["account_code"] = make_full_account_code(it.get("acc_grp"), it.get("acc_subgrp"), it.get("acc_type_code"), it.get("acc_running"))
        it["account_name"] = it.get("thai_name") or it.get("eng_name") or it["account_code"]
        it["doc_date_formatted"] = yymmdd_to_ddmmyy(it.get("doc_date"))
        it["amount"] = round(float(it.get("amount") or 0.0), 2)
        if it.get("debit_credit") == "D":
            tot_dr += it["amount"]
        else:
            tot_cr += it["amount"]
        items.append(it)

    return {
        "total": int(total),
        "total_debit": round(tot_dr, 2),
        "total_credit": round(tot_cr, 2),
        "items": items,
        "limit": limit,
        "offset": offset,
    }
