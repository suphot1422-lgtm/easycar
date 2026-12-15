"""
System 14 (GL) Daily Reports Service (3 Reports):
  - GLR210: Daily G/L Transaction Audit Listing (Active/Cancel x Sort by DocCode/DocNo)
  - GLR220: Daily G/L Transaction Audit By Batch No. (with Unbalanced CALBAL filter)
  - GLR222: Daily Journal Summary Register (grouped by Doc Code or Account Code)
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
    status_text,
    yymmdd_to_ddmmyy,
)
from app.api.gl.gl_reports_common import (
    MAX_REPORT_ROWS,
    build_report_response,
    format_doc_no,
    format_prefix_display,
    get_company_info,
    load_doc_code_map,
    parse_optional_date,
    pick_lang_name,
)


def _fetch_daily_rows(
    db: Session,
    company_code: str,
    year2: int,
    branch_code: Optional[str] = None,
    prefix_code: Optional[str] = None,
    from_doc_code: Optional[str] = None,
    to_doc_code: Optional[str] = None,
    doc_code: Optional[str] = None,
    period: Optional[int] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    stat_mode: int = 1,
    order_sql: str = "",
    search: Optional[str] = None,
) -> List[Dict[str, Any]]:
    conds = ['TRIM(COALESCE(g."CMPGT1", \'\')) = :cmp', 'g."YARGT1" = :yr']
    params: Dict[str, Any] = {"cmp": company_code, "yr": year2, "cap": MAX_REPORT_ROWS}

    if stat_mode == 1:
        conds.append("COALESCE(NULLIF(TRIM(g.\"STSGT1\"), ''), 'A') != 'I'")
    elif stat_mode == 2:
        conds.append("TRIM(COALESCE(g.\"STSGT1\", '')) = 'I'")

    brn = (branch_code or "").strip()
    if brn and brn.upper() != "ALL":
        conds.append('TRIM(COALESCE(g."BRNGT1", \'\')) = :brn')
        params["brn"] = brn

    pfx = normalize_prefix(prefix_code)
    if pfx and pfx.upper() != "ALL":
        conds.append("REPLACE(TRIM(COALESCE(g.\"PFXGT1\", '')), '-', '') = :pfx")
        params["pfx"] = pfx

    if period is not None and int(period) > 0:
        conds.append('g."PRDGT1" = :prd')
        params["prd"] = int(period)

    dcd_exact = (doc_code or "").strip().upper()
    if dcd_exact and dcd_exact != "ALL":
        conds.append('UPPER(TRIM(COALESCE(g."DCDGT1", \'\'))) = :dcd')
        params["dcd"] = dcd_exact
    else:
        f_dcd = (from_doc_code or "").strip().upper()
        t_dcd = (to_doc_code or "").strip().upper()
        if f_dcd and f_dcd != "ALL":
            conds.append('UPPER(TRIM(COALESCE(g."DCDGT1", \'\'))) >= :f_dcd')
            params["f_dcd"] = f_dcd
        if t_dcd and t_dcd != "ALL":
            conds.append('UPPER(TRIM(COALESCE(g."DCDGT1", \'\'))) <= :t_dcd')
            params["t_dcd"] = t_dcd

    dt_from = parse_optional_date(date_from)
    dt_to = parse_optional_date(date_to)
    if dt_from:
        conds.append('g."DDTGT1" >= :dt_from')
        params["dt_from"] = dt_from
    if dt_to:
        conds.append('g."DDTGT1" <= :dt_to')
        params["dt_to"] = dt_to

    if search and search.strip():
        raw = search.strip()
        params["s"] = f"%{raw}%"
        params["sc"] = f"%{raw.replace('-', '')}%"
        conds.append(
            """(
                CAST(COALESCE(g."DNOGT1", 0) AS TEXT) ILIKE :s
                OR LPAD(CAST(COALESCE(g."DNOGT1", 0) AS TEXT), 6, '0') ILIKE :s
                OR TRIM(COALESCE(g."DCDGT1", '')) ILIKE :s
                OR TRIM(COALESCE(g."NARGT1", '')) ILIKE :s
                OR TRIM(COALESCE(g."CHQGT1", '')) ILIKE :s
                OR TRIM(COALESCE(a."TNMAC1", '')) ILIKE :s
                OR (COALESCE(TRIM(g."AGPGT1"), '') || COALESCE(TRIM(g."ASGGT1"), '') ||
                    COALESCE(TRIM(g."ATPGT1"), '') || COALESCE(TRIM(g."ARNGT1"), '')) ILIKE :sc
            )"""
        )

    sql = f"""
        SELECT
            COALESCE(NULLIF(TRIM(g."STSGT1"), ''), 'A') AS status,
            g."YARGT1" AS year,
            g."PRDGT1" AS period,
            TRIM(COALESCE(g."CMPGT1", '')) AS company_code,
            TRIM(COALESCE(g."BRNGT1", '')) AS branch_code,
            TRIM(COALESCE(g."DCDGT1", '')) AS doc_code,
            COALESCE(g."DNOGT1", 0) AS doc_no,
            COALESCE(g."SEQGT1", 0) AS seq_no,
            COALESCE(g."BNOGT1", 0) AS batch_no,
            COALESCE(g."DDTGT1", 0) AS doc_date,
            TRIM(COALESCE(g."NARGT1", '')) AS narration,
            TRIM(COALESCE(g."PFXGT1", '')) AS raw_pfx,
            TRIM(COALESCE(g."AGPGT1", '')) AS agp,
            TRIM(COALESCE(g."ASGGT1", '')) AS asg,
            TRIM(COALESCE(g."ATPGT1", '')) AS atp,
            TRIM(COALESCE(g."ARNGT1", '')) AS arn,
            UPPER(TRIM(COALESCE(g."DCRGT1", 'D'))) AS dcr,
            COALESCE(g."AMTGT1", 0) AS amount,
            TRIM(COALESCE(g."CHQGT1", '')) AS cheque_no,
            TRIM(COALESCE(g."RVCGT1", '')) AS ref_voucher,
            TRIM(COALESCE(a."TNMAC1", '')) AS thai_name,
            TRIM(COALESCE(a."ENMAC1", '')) AS eng_name
        FROM iszdta."GSKGT1" g
        LEFT JOIN iszdta."GSKAC1" a
            ON TRIM(g."CMPGT1") = TRIM(a."CMPAC1")
           AND TRIM(COALESCE(g."AGPGT1", '')) = TRIM(COALESCE(a."AGPAC1", ''))
           AND TRIM(COALESCE(g."ASGGT1", '')) = TRIM(COALESCE(a."ASGAC1", ''))
           AND TRIM(COALESCE(g."ATPGT1", '')) = TRIM(COALESCE(a."ATPAC1", ''))
           AND TRIM(COALESCE(g."ARNGT1", '')) = TRIM(COALESCE(a."ARNAC1", ''))
        WHERE {" AND ".join(conds)}
        ORDER BY {order_sql}
        LIMIT :cap
    """
    return [dict(r) for r in db.execute(text(sql), params).mappings().fetchall()]


def _format_daily_line(
    r: Dict[str, Any],
    dc_map: Dict[str, Dict[str, str]],
    lang: int,
    is_first: bool,
) -> Dict[str, Any]:
    st = normalize_status(r["status"])
    dno = int(r["doc_no"] or 0)
    dno_fmt = format_doc_no(dno)
    ddt_fmt = yymmdd_to_ddmmyy(r["doc_date"])
    full_acc = make_full_account_code(r["agp"], r["asg"], r["atp"], r["arn"])
    pfx_raw = (r["raw_pfx"] or "").replace("-", "").strip()
    amt = round(float(r["amount"] or 0.0), 2)
    dcr = r["dcr"] or "D"
    dr = amt if dcr == "D" else 0.0
    cr = amt if dcr == "C" else 0.0
    dc_info = dc_map.get(r["doc_code"], {})
    return {
        "row_type": "DATA",
        "is_first_in_doc": is_first,
        "status": st,
        "status_text": status_text(st),
        "company_code": r["company_code"],
        "branch_code": r["branch_code"],
        "period": int(r["period"] or 0),
        "batch_no": int(r["batch_no"] or 0),
        "doc_code": r["doc_code"],
        "doc_code_name": pick_lang_name(dc_info.get("thai_name"), dc_info.get("eng_name"), lang, r["doc_code"]),
        "doc_no": dno,
        "doc_no_formatted": dno_fmt,
        "display_doc_no": dno_fmt if is_first else "",
        "doc_date": int(r["doc_date"] or 0),
        "doc_date_formatted": ddt_fmt,
        "display_doc_date": ddt_fmt if is_first else "",
        "seq_no": int(r["seq_no"] or 0),
        "narration": r["narration"],
        "prefix_code": format_prefix_display(pfx_raw),
        "prefix_code_raw": pfx_raw,
        "account_code": full_acc,
        "compact_code": make_compact_account_code(r["agp"], r["asg"], r["atp"], r["arn"]),
        "account_name": pick_lang_name(r["thai_name"], r["eng_name"], lang, full_acc),
        "cheque_no": r["cheque_no"],
        "ref_voucher": r["ref_voucher"],
        "debit_credit": dcr,
        "amount": amt,
        "debit": dr,
        "credit": cr,
    }


def get_glr210(
    db: Session,
    company_code: str = "99",
    branch_code: Optional[str] = None,
    prefix_code: Optional[str] = None,
    from_doc_code: Optional[str] = None,
    to_doc_code: Optional[str] = None,
    year: int = 26,
    period: Optional[int] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    stat_mode: int = 1,
    sort_mode: int = 1,
    lang: int = 1,
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """รายงานตรวจสอบการบันทึกบัญชีประจำวัน (GSKGT1): ปกติ/ยกเลิก x เรียงตามรหัส/เลขที่เอกสาร"""
    cmp = (company_code or "99").strip()
    yr2 = normalize_year2(year)
    dcd_ord = ebcdic_order_expr('g."DCDGT1"')
    if sort_mode == 2:
        order_sql = f'g."DNOGT1" ASC, {dcd_ord}, g."DDTGT1" ASC, g."SEQGT1" ASC'
    else:
        order_sql = f'{dcd_ord}, g."DNOGT1" ASC, g."DDTGT1" ASC, g."SEQGT1" ASC'

    rows = _fetch_daily_rows(
        db=db,
        company_code=cmp,
        year2=yr2,
        branch_code=branch_code,
        prefix_code=prefix_code,
        from_doc_code=from_doc_code,
        to_doc_code=to_doc_code,
        period=period,
        date_from=date_from,
        date_to=date_to,
        stat_mode=stat_mode,
        order_sql=order_sql,
        search=search,
    )
    dc_map = load_doc_code_map(db)

    grouped: OrderedDict[Tuple[str, str, int], List[Dict[str, Any]]] = OrderedDict()
    for r in rows:
        key = (r["branch_code"], r["doc_code"], int(r["doc_no"] or 0))
        grouped.setdefault(key, []).append(r)

    items: List[Dict[str, Any]] = []
    grand_dr = 0.0
    grand_cr = 0.0
    data_count = 0

    for (brn_k, dcd_k, dno_k), grp_rows in grouped.items():
        doc_dr = 0.0
        doc_cr = 0.0
        for idx, r in enumerate(grp_rows):
            line = _format_daily_line(r, dc_map, lang, is_first=(idx == 0))
            doc_dr += line["debit"]
            doc_cr += line["credit"]
            grand_dr += line["debit"]
            grand_cr += line["credit"]
            data_count += 1
            items.append(line)
        diff = round(doc_dr - doc_cr, 2)
        items.append(
            {
                "row_type": "SUBTOTAL_DOC",
                "branch_code": brn_k,
                "doc_code": dcd_k,
                "doc_no": dno_k,
                "doc_no_formatted": format_doc_no(dno_k),
                "narration": f"รวมเอกสาร {dcd_k}-{format_doc_no(dno_k)} ({len(grp_rows)} รายการ)",
                "debit": round(doc_dr, 2),
                "credit": round(doc_cr, 2),
                "diff": diff,
                "is_balanced": abs(diff) < 0.005,
            }
        )

    cinfo = get_company_info(db, cmp)
    stat_lbl = "เอกสารยกเลิก" if stat_mode == 2 else "เอกสารปกติ"
    sort_lbl = "เรียงตามเลขที่เอกสาร" if sort_mode == 2 else "เรียงตามรหัสเอกสาร"
    prd_lbl = f"งวด {period}" if period else "ทุกงวด"
    return build_report_response(
        report_code="GLR210",
        title="รายงานตรวจสอบการบันทึกบัญชีประจำวัน",
        company_code=cmp,
        company_name=cinfo["display_name"],
        subtitle=f"ปีบัญชี 20{yr2:02d} • {prd_lbl} • {stat_lbl} • {sort_lbl}",
        items=items,
        summary={
            "stat_mode": stat_mode,
            "sort_mode": sort_mode,
            "data_rows": data_count,
            "voucher_count": len(grouped),
            "total_debit": round(grand_dr, 2),
            "total_credit": round(grand_cr, 2),
            "diff": round(grand_dr - grand_cr, 2),
            "is_balanced": abs(grand_dr - grand_cr) < 0.005,
        },
    )


def get_glr220(
    db: Session,
    company_code: str = "99",
    branch_code: Optional[str] = None,
    doc_code: Optional[str] = None,
    year: int = 26,
    period: Optional[int] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    select_mode: int = 2,
    lang: int = 1,
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """รายงานตรวจสอบการบันทึกบัญชีประจำวัน เรียงตามชุด (Batch) + ตรวจยอดไม่สมดุล (CALBAL)"""
    cmp = (company_code or "99").strip()
    yr2 = normalize_year2(year)
    dcd_ord = ebcdic_order_expr('g."DCDGT1"')
    order_sql = f'g."BNOGT1" ASC, {dcd_ord}, g."DNOGT1" ASC, g."DDTGT1" ASC, g."SEQGT1" ASC'
    rows = _fetch_daily_rows(
        db=db,
        company_code=cmp,
        year2=yr2,
        branch_code=branch_code,
        doc_code=doc_code,
        period=period,
        date_from=date_from,
        date_to=date_to,
        stat_mode=1,
        order_sql=order_sql,
        search=search,
    )
    dc_map = load_doc_code_map(db)

    batches: OrderedDict[int, OrderedDict[Tuple[str, str, int], List[Dict[str, Any]]]] = OrderedDict()
    for r in rows:
        bno = int(r["batch_no"] or 0)
        dkey = (r["branch_code"], r["doc_code"], int(r["doc_no"] or 0))
        batches.setdefault(bno, OrderedDict()).setdefault(dkey, []).append(r)

    items: List[Dict[str, Any]] = []
    grand_dr = 0.0
    grand_cr = 0.0
    data_count = 0
    voucher_count = 0
    unbalanced_count = 0
    balanced_count = 0
    emitted_batches = 0

    for bno, docs_map in batches.items():
        batch_dr = 0.0
        batch_cr = 0.0
        batch_vouchers = 0
        batch_lines: List[Dict[str, Any]] = []

        for (brn_k, dcd_k, dno_k), grp_rows in docs_map.items():
            doc_dr = sum(round(float(x["amount"] or 0.0), 2) for x in grp_rows if (x["dcr"] or "D") == "D")
            doc_cr = sum(round(float(x["amount"] or 0.0), 2) for x in grp_rows if (x["dcr"] or "D") == "C")
            doc_diff = round(doc_dr - doc_cr, 2)
            is_bal = abs(doc_diff) < 0.005
            if is_bal:
                balanced_count += 1
            else:
                unbalanced_count += 1
            if select_mode == 1 and is_bal:
                continue

            batch_vouchers += 1
            voucher_count += 1
            for idx, r in enumerate(grp_rows):
                line = _format_daily_line(r, dc_map, lang, is_first=(idx == 0))
                line["is_voucher_balanced"] = is_bal
                batch_lines.append(line)
                data_count += 1
            batch_dr += doc_dr
            batch_cr += doc_cr
            batch_lines.append(
                {
                    "row_type": "SUBTOTAL_DOC",
                    "batch_no": bno,
                    "branch_code": brn_k,
                    "doc_code": dcd_k,
                    "doc_no": dno_k,
                    "doc_no_formatted": format_doc_no(dno_k),
                    "narration": f"รวมเอกสาร {dcd_k}-{format_doc_no(dno_k)}" + ("" if is_bal else " (ยอดไม่สมดุล)"),
                    "debit": round(doc_dr, 2),
                    "credit": round(doc_cr, 2),
                    "diff": doc_diff,
                    "is_balanced": is_bal,
                }
            )

        if batch_vouchers > 0:
            emitted_batches += 1
            items.extend(batch_lines)
            bdiff = round(batch_dr - batch_cr, 2)
            items.append(
                {
                    "row_type": "SUBTOTAL_BATCH",
                    "batch_no": bno,
                    "narration": f"รวมชุดที่ {bno} ({batch_vouchers} ใบสำคัญ)",
                    "debit": round(batch_dr, 2),
                    "credit": round(batch_cr, 2),
                    "diff": bdiff,
                    "is_balanced": abs(bdiff) < 0.005,
                }
            )
            grand_dr += batch_dr
            grand_cr += batch_cr

    cinfo = get_company_info(db, cmp)
    mode_lbl = "เฉพาะใบสำคัญที่ยอดไม่สมดุล" if select_mode == 1 else "ใบสำคัญทั้งหมด"
    prd_lbl = f"งวด {period}" if period else "ทุกงวด"
    return build_report_response(
        report_code="GLR220",
        title="รายงานตรวจสอบการบันทึกบัญชีประจำวัน เรียงตามชุด",
        company_code=cmp,
        company_name=cinfo["display_name"],
        subtitle=f"ปีบัญชี 20{yr2:02d} • {prd_lbl} • {mode_lbl}",
        items=items,
        summary={
            "select_mode": select_mode,
            "data_rows": data_count,
            "batch_count": emitted_batches,
            "voucher_count": voucher_count,
            "balanced_voucher_count": balanced_count,
            "unbalanced_voucher_count": unbalanced_count,
            "total_debit": round(grand_dr, 2),
            "total_credit": round(grand_cr, 2),
            "diff": round(grand_dr - grand_cr, 2),
            "is_balanced": abs(grand_dr - grand_cr) < 0.005,
        },
    )


def get_glr222(
    db: Session,
    company_code: str = "99",
    branch_code: Optional[str] = None,
    year: int = 26,
    period: Optional[int] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    stat_mode: int = 1,
    group_by: str = "doc_code",
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """รายงานสรุปสมุดรายวันทั้งหมด (GSKGT1) จัดกลุ่มตามรหัสเอกสาร หรือตามรหัสบัญชี"""
    cmp = (company_code or "99").strip()
    yr2 = normalize_year2(year)
    grp_mode = "account_code" if (group_by or "").strip().lower() == "account_code" else "doc_code"

    conds = ['TRIM(COALESCE(g."CMPGT1", \'\')) = :cmp', 'g."YARGT1" = :yr']
    params: Dict[str, Any] = {"cmp": cmp, "yr": yr2, "cap": MAX_REPORT_ROWS}
    if stat_mode == 1:
        conds.append("COALESCE(NULLIF(TRIM(g.\"STSGT1\"), ''), 'A') != 'I'")
    elif stat_mode == 2:
        conds.append("TRIM(COALESCE(g.\"STSGT1\", '')) = 'I'")

    brn = (branch_code or "").strip()
    if brn and brn.upper() != "ALL":
        conds.append('TRIM(COALESCE(g."BRNGT1", \'\')) = :brn')
        params["brn"] = brn
    if period is not None and int(period) > 0:
        conds.append('g."PRDGT1" = :prd')
        params["prd"] = int(period)

    dt_from = parse_optional_date(date_from)
    dt_to = parse_optional_date(date_to)
    if dt_from:
        conds.append('g."DDTGT1" >= :dt_from')
        params["dt_from"] = dt_from
    if dt_to:
        conds.append('g."DDTGT1" <= :dt_to')
        params["dt_to"] = dt_to

    if search and search.strip():
        raw = search.strip()
        params["s"] = f"%{raw}%"
        params["sc"] = f"%{raw.replace('-', '')}%"
        conds.append(
            """(
                TRIM(COALESCE(g."DCDGT1", '')) ILIKE :s
                OR TRIM(COALESCE(a."TNMAC1", '')) ILIKE :s
                OR (COALESCE(TRIM(g."AGPGT1"), '') || COALESCE(TRIM(g."ASGGT1"), '') ||
                    COALESCE(TRIM(g."ATPGT1"), '') || COALESCE(TRIM(g."ARNGT1"), '')) ILIKE :sc
            )"""
        )

    where_sql = " AND ".join(conds)
    dc_map = load_doc_code_map(db)
    items: List[Dict[str, Any]] = []
    grand_dr = 0.0
    grand_cr = 0.0
    total_vouchers = 0
    total_lines = 0
    unbalanced_groups = 0

    if grp_mode == "account_code":
        order_sql = ", ".join(
            [
                ebcdic_order_expr('g."AGPGT1"'),
                ebcdic_order_expr('g."ASGGT1"'),
                ebcdic_order_expr('g."ATPGT1"'),
                ebcdic_order_expr('g."ARNGT1"'),
            ]
        )
        rows = db.execute(
            text(
                f"""
                SELECT
                    TRIM(COALESCE(g."AGPGT1", '')) AS agp,
                    TRIM(COALESCE(g."ASGGT1", '')) AS asg,
                    TRIM(COALESCE(g."ATPGT1", '')) AS atp,
                    TRIM(COALESCE(g."ARNGT1", '')) AS arn,
                    MAX(TRIM(COALESCE(a."TNMAC1", ''))) AS thai_name,
                    MAX(TRIM(COALESCE(a."ENMAC1", ''))) AS eng_name,
                    COUNT(DISTINCT COALESCE(TRIM(g."BRNGT1"), '') || '|' || COALESCE(TRIM(g."DCDGT1"), '') || '|' || CAST(COALESCE(g."DNOGT1", 0) AS TEXT)) AS voucher_count,
                    COUNT(*) AS line_count,
                    COALESCE(SUM(CASE WHEN UPPER(TRIM(COALESCE(g."DCRGT1", ''))) = 'D' THEN COALESCE(g."AMTGT1", 0) ELSE 0 END), 0) AS total_debit,
                    COALESCE(SUM(CASE WHEN UPPER(TRIM(COALESCE(g."DCRGT1", ''))) = 'C' THEN COALESCE(g."AMTGT1", 0) ELSE 0 END), 0) AS total_credit
                FROM iszdta."GSKGT1" g
                LEFT JOIN iszdta."GSKAC1" a
                    ON TRIM(g."CMPGT1") = TRIM(a."CMPAC1")
                   AND TRIM(COALESCE(g."AGPGT1", '')) = TRIM(COALESCE(a."AGPAC1", ''))
                   AND TRIM(COALESCE(g."ASGGT1", '')) = TRIM(COALESCE(a."ASGAC1", ''))
                   AND TRIM(COALESCE(g."ATPGT1", '')) = TRIM(COALESCE(a."ATPAC1", ''))
                   AND TRIM(COALESCE(g."ARNGT1", '')) = TRIM(COALESCE(a."ARNAC1", ''))
                WHERE {where_sql}
                GROUP BY TRIM(COALESCE(g."AGPGT1", '')), TRIM(COALESCE(g."ASGGT1", '')),
                         TRIM(COALESCE(g."ATPGT1", '')), TRIM(COALESCE(g."ARNGT1", ''))
                ORDER BY {order_sql}
                LIMIT :cap
                """
            ),
            params,
        ).mappings().fetchall()
        for r in rows:
            acc_code = make_full_account_code(r["agp"], r["asg"], r["atp"], r["arn"])
            dr = round(float(r["total_debit"] or 0.0), 2)
            cr = round(float(r["total_credit"] or 0.0), 2)
            diff = round(dr - cr, 2)
            vc = int(r["voucher_count"] or 0)
            lc = int(r["line_count"] or 0)
            is_bal = abs(diff) < 0.005
            grand_dr += dr
            grand_cr += cr
            total_vouchers += vc
            total_lines += lc
            if not is_bal:
                unbalanced_groups += 1
            items.append(
                {
                    "row_type": "DATA",
                    "group_code": acc_code,
                    "account_code": acc_code,
                    "group_name": r["thai_name"] or r["eng_name"] or acc_code,
                    "account_name": r["thai_name"] or r["eng_name"] or acc_code,
                    "voucher_count": vc,
                    "line_count": lc,
                    "total_debit": dr,
                    "total_credit": cr,
                    "diff": diff,
                    "is_balanced": is_bal,
                }
            )
    else:
        order_sql = ebcdic_order_expr('g."DCDGT1"')
        rows = db.execute(
            text(
                f"""
                SELECT
                    TRIM(COALESCE(g."DCDGT1", '')) AS doc_code,
                    COUNT(DISTINCT COALESCE(TRIM(g."BRNGT1"), '') || '|' || CAST(COALESCE(g."DNOGT1", 0) AS TEXT)) AS voucher_count,
                    COUNT(*) AS line_count,
                    COALESCE(SUM(CASE WHEN UPPER(TRIM(COALESCE(g."DCRGT1", ''))) = 'D' THEN COALESCE(g."AMTGT1", 0) ELSE 0 END), 0) AS total_debit,
                    COALESCE(SUM(CASE WHEN UPPER(TRIM(COALESCE(g."DCRGT1", ''))) = 'C' THEN COALESCE(g."AMTGT1", 0) ELSE 0 END), 0) AS total_credit
                FROM iszdta."GSKGT1" g
                LEFT JOIN iszdta."GSKAC1" a
                    ON TRIM(g."CMPGT1") = TRIM(a."CMPAC1")
                   AND TRIM(COALESCE(g."AGPGT1", '')) = TRIM(COALESCE(a."AGPAC1", ''))
                   AND TRIM(COALESCE(g."ASGGT1", '')) = TRIM(COALESCE(a."ASGAC1", ''))
                   AND TRIM(COALESCE(g."ATPGT1", '')) = TRIM(COALESCE(a."ATPAC1", ''))
                   AND TRIM(COALESCE(g."ARNGT1", '')) = TRIM(COALESCE(a."ARNAC1", ''))
                WHERE {where_sql}
                GROUP BY TRIM(COALESCE(g."DCDGT1", ''))
                ORDER BY {order_sql}
                LIMIT :cap
                """
            ),
            params,
        ).mappings().fetchall()
        for r in rows:
            dc = r["doc_code"]
            dc_info = dc_map.get(dc, {})
            dc_name = dc_info.get("thai_name") or dc_info.get("eng_name") or f"เอกสารรหัส {dc}"
            dr = round(float(r["total_debit"] or 0.0), 2)
            cr = round(float(r["total_credit"] or 0.0), 2)
            diff = round(dr - cr, 2)
            vc = int(r["voucher_count"] or 0)
            lc = int(r["line_count"] or 0)
            is_bal = abs(diff) < 0.005
            grand_dr += dr
            grand_cr += cr
            total_vouchers += vc
            total_lines += lc
            if not is_bal:
                unbalanced_groups += 1
            items.append(
                {
                    "row_type": "DATA",
                    "group_code": dc,
                    "doc_code": dc,
                    "group_name": dc_name,
                    "doc_code_name": dc_name,
                    "voucher_count": vc,
                    "line_count": lc,
                    "total_debit": dr,
                    "total_credit": cr,
                    "diff": diff,
                    "is_balanced": is_bal,
                }
            )

    cinfo = get_company_info(db, cmp)
    grp_lbl = "จัดกลุ่มตามรหัสบัญชี" if grp_mode == "account_code" else "จัดกลุ่มตามรหัสเอกสาร"
    prd_lbl = f"งวด {period}" if period else "ทุกงวด"
    return build_report_response(
        report_code="GLR222",
        title="รายงานสรุปสมุดรายวันทั้งหมด",
        company_code=cmp,
        company_name=cinfo["display_name"],
        subtitle=f"ปีบัญชี 20{yr2:02d} • {prd_lbl} • {grp_lbl}",
        items=items,
        summary={
            "group_by": grp_mode,
            "total_groups": len(items),
            "voucher_count": total_vouchers,
            "line_count": total_lines,
            "unbalanced_groups": unbalanced_groups,
            "total_debit": round(grand_dr, 2),
            "total_credit": round(grand_cr, 2),
            "diff": round(grand_dr - grand_cr, 2),
            "is_balanced": abs(grand_dr - grand_cr) < 0.005,
        },
    )
