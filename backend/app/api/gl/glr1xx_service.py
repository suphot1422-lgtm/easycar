"""
System 14 (GL) Setup Reports Service (11 Reports):
  - GLR110: Coding Table Listing (BIKCDE)
  - GLR120: Organization Chart Listing (GSKORG)
  - GLR130: Chart of Accounts Listing (GSKAC1)
  - GLR140: Budget Master Listing (GSKBYY)
  - GLR150: Opening Trial Balance Listing (GSKTYY)
  - GLR160: Customer-Account Link Listing (GSKCM2)
  - GLR170: Vendor-Account Link Listing (GSKVM2)
  - GLR180: Purchase Product-Account Link Listing (GSKPM3)
  - GLR181: Sales Product-Account Link Listing (GSKPM5)
  - GLR200: Inventory-Account Link Listing (GSKPM4)
  - GLR220M: Movement-to-Voucher Form Link Listing (GSKMDL)
"""
from typing import Any, Dict, List, Optional
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.gl.gl_common import (
    ACC_LEVEL_LABELS,
    ACT_CODE_LABELS,
    ORG_LEVEL_LABELS,
    STT_CODE_LABELS,
    ebcdic_order_expr,
    make_compact_account_code,
    make_full_account_code,
    normalize_status,
    normalize_year2,
    status_text,
)
from app.api.gl.gl_reports_common import (
    MAX_REPORT_ROWS,
    build_report_response,
    format_compact_to_dashed_account,
    format_prefix_display,
    get_company_info,
    load_account_map,
    load_doc_code_map,
    load_org_prefix_map,
    pick_lang_name,
    split_dr_cr,
)


def get_glr110(
    db: Session,
    code_id: Optional[str] = None,
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """รายงานข้อมูลตารางรหัส (BIKCDE) จัดกลุ่มตามรหัสหมวด (L1)"""
    conds = ["TRIM(COALESCE(\"CIDCDE\", '')) != ''"]
    params: Dict[str, Any] = {"cap": MAX_REPORT_ROWS}
    cid_filter = (code_id or "").strip().upper()
    if cid_filter and cid_filter != "ALL":
        conds.append('UPPER(TRIM(COALESCE("CIDCDE", \'\'))) = :cid')
        params["cid"] = cid_filter
    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        conds.append(
            """(
                TRIM(COALESCE("CIDCDE", '')) ILIKE :s
                OR TRIM(COALESCE("CNOCDE", '')) ILIKE :s
                OR TRIM(COALESCE("TNMCDE", '')) ILIKE :s
                OR TRIM(COALESCE("ENMCDE", '')) ILIKE :s
                OR TRIM(COALESCE("ABBCDE", '')) ILIKE :s
            )"""
        )

    order_sql = ", ".join([ebcdic_order_expr('"CIDCDE"'), ebcdic_order_expr('"CNOCDE"')])
    rows = db.execute(
        text(
            f"""
            SELECT
                COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') AS status,
                TRIM(COALESCE("FMTCDE", '')) AS fmt_code,
                TRIM(COALESCE("CIDCDE", '')) AS code_id,
                TRIM(COALESCE("CNOCDE", '')) AS code_no,
                TRIM(COALESCE("TNMCDE", '')) AS thai_name,
                TRIM(COALESCE("ENMCDE", '')) AS eng_name,
                COALESCE("VA1CDE", 0) AS val1,
                COALESCE("VA2CDE", 0) AS val2,
                TRIM(COALESCE("ABBCDE", '')) AS abbr
            FROM iszdta."BIKCDE"
            WHERE {" AND ".join(conds)}
            ORDER BY {order_sql}
            LIMIT :cap
            """
        ),
        params,
    ).mappings().fetchall()

    items: List[Dict[str, Any]] = []
    groups = set()
    active_cnt = 0
    inactive_cnt = 0
    prev_cid = None
    for r in rows:
        st = normalize_status(r["status"])
        if st == "I":
            inactive_cnt += 1
        else:
            active_cnt += 1
        cid = r["code_id"]
        groups.add(cid)
        is_first = cid != prev_cid
        prev_cid = cid
        items.append(
            {
                "row_type": "DATA",
                "group_key": cid,
                "is_first_in_group": is_first,
                "code_id": cid,
                "display_code_id": cid if is_first else "",
                "code_no": r["code_no"],
                "thai_name": r["thai_name"],
                "eng_name": r["eng_name"],
                "val1": float(r["val1"] or 0.0),
                "val2": float(r["val2"] or 0.0),
                "abbr": r["abbr"],
                "fmt_code": r["fmt_code"],
                "status": st,
                "status_text": status_text(st),
            }
        )

    sub = f"หมวดรหัส: {cid_filter}" if cid_filter and cid_filter != "ALL" else "ทุกหมวดรหัส"
    return build_report_response(
        report_code="GLR110",
        title="รายงานตารางรหัสระบบบัญชีแยกประเภท",
        company_code="",
        company_name="ข้อมูลส่วนกลางทุกบริษัท",
        subtitle=sub,
        items=items,
        summary={
            "total_groups": len(groups),
            "total_active": active_cnt,
            "total_inactive": inactive_cnt,
            "total_debit": 0.0,
            "total_credit": 0.0,
        },
    )


def get_glr120(
    db: Session,
    company_code: Optional[str] = None,
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """รายงานผังโครงสร้างองค์กร 4 ระดับ (GSKORG)"""
    conds = ["TRIM(COALESCE(\"CMPORG\", '')) != ''"]
    params: Dict[str, Any] = {"cap": MAX_REPORT_ROWS}
    cmp = (company_code or "").strip()
    if cmp and cmp.upper() != "ALL":
        conds.append('TRIM(COALESCE("CMPORG", \'\')) = :cmp')
        params["cmp"] = cmp
    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        conds.append(
            """(
                TRIM(COALESCE("CMPORG", '')) ILIKE :s
                OR TRIM(COALESCE("DIVORG", '')) ILIKE :s
                OR TRIM(COALESCE("DEPORG", '')) ILIKE :s
                OR TRIM(COALESCE("SECORG", '')) ILIKE :s
                OR TRIM(COALESCE("TNMORG", '')) ILIKE :s
                OR TRIM(COALESCE("ENMORG", '')) ILIKE :s
            )"""
        )

    order_sql = ", ".join(
        [
            ebcdic_order_expr('"CMPORG"'),
            ebcdic_order_expr('"DIVORG"'),
            ebcdic_order_expr('"DEPORG"'),
            ebcdic_order_expr('"SECORG"'),
        ]
    )
    rows = db.execute(
        text(
            f"""
            SELECT
                COALESCE(NULLIF(TRIM("STSORG"), ''), 'A') AS status,
                TRIM(COALESCE("CMPORG", '')) AS company_code,
                TRIM(COALESCE("DIVORG", '')) AS div_code,
                TRIM(COALESCE("DEPORG", '')) AS dep_code,
                TRIM(COALESCE("SECORG", '')) AS sec_code,
                TRIM(COALESCE("TNMORG", '')) AS thai_name,
                TRIM(COALESCE("ENMORG", '')) AS eng_name
            FROM iszdta."GSKORG"
            WHERE {" AND ".join(conds)}
            ORDER BY {order_sql}
            LIMIT :cap
            """
        ),
        params,
    ).mappings().fetchall()

    items: List[Dict[str, Any]] = []
    lvl_counts = {1: 0, 2: 0, 3: 0, 4: 0}
    for r in rows:
        st = normalize_status(r["status"])
        div_c, dep_c, sec_c = r["div_code"], r["dep_code"], r["sec_code"]
        if sec_c:
            lvl = 4
        elif dep_c:
            lvl = 3
        elif div_c:
            lvl = 2
        else:
            lvl = 1
        lvl_counts[lvl] += 1
        parts = [p for p in (r["company_code"], div_c, dep_c, sec_c) if p]
        pfx_raw = f"{div_c}{dep_c}{sec_c}"
        items.append(
            {
                "row_type": "DATA",
                "level": lvl,
                "indent": lvl - 1,
                "level_label": ORG_LEVEL_LABELS[lvl],
                "company_code": r["company_code"],
                "div_code": div_c,
                "dep_code": dep_c,
                "sec_code": sec_c,
                "org_code": "-".join(parts),
                "prefix_code": format_prefix_display(pfx_raw),
                "thai_name": r["thai_name"],
                "eng_name": r["eng_name"],
                "status": st,
                "status_text": status_text(st),
            }
        )

    cinfo = get_company_info(db, cmp if cmp and cmp.upper() != "ALL" else "")
    return build_report_response(
        report_code="GLR120",
        title="รายงานโครงสร้างองค์กร (บริษัท / สาขา / แผนก / หน่วยงาน)",
        company_code=cinfo["code"],
        company_name=cinfo["display_name"],
        subtitle=f"บริษัท: {cinfo['display_name']}",
        items=items,
        summary={
            "total_companies": lvl_counts[1],
            "total_branches": lvl_counts[2],
            "total_departments": lvl_counts[3],
            "total_sections": lvl_counts[4],
            "total_debit": 0.0,
            "total_credit": 0.0,
        },
    )


def get_glr130(
    db: Session,
    company_code: str = "99",
    lang: int = 1,
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """รายงานผังบัญชี 4 ระดับ (GSKAC1) ไม่มีจำกัด 500 แถว"""
    cmp = (company_code or "99").strip()
    conds = ['TRIM(COALESCE("CMPAC1", \'\')) = :cmp']
    params: Dict[str, Any] = {"cmp": cmp, "cap": MAX_REPORT_ROWS}
    if search and search.strip():
        raw = search.strip()
        params["s"] = f"%{raw}%"
        params["s_compact"] = f"%{raw.replace('-', '')}%"
        conds.append(
            """(
                (COALESCE(TRIM("AGPAC1"), '') || COALESCE(TRIM("ASGAC1"), '') ||
                 COALESCE(TRIM("ATPAC1"), '') || COALESCE(TRIM("ARNAC1"), '')) ILIKE :s_compact
                OR (COALESCE(TRIM("AGPAC1"), '') || '-' || COALESCE(TRIM("ASGAC1"), '') || '-' ||
                    COALESCE(TRIM("ATPAC1"), '') || '-' || COALESCE(TRIM("ARNAC1"), '')) ILIKE :s
                OR TRIM(COALESCE("TNMAC1", '')) ILIKE :s
                OR TRIM(COALESCE("ENMAC1", '')) ILIKE :s
            )"""
        )

    order_sql = ", ".join(
        [
            ebcdic_order_expr('"AGPAC1"'),
            ebcdic_order_expr('"ASGAC1"'),
            ebcdic_order_expr('"ATPAC1"'),
            ebcdic_order_expr('"ARNAC1"'),
        ]
    )
    rows = db.execute(
        text(
            f"""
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
            WHERE {" AND ".join(conds)}
            ORDER BY {order_sql}
            LIMIT :cap
            """
        ),
        params,
    ).mappings().fetchall()

    items: List[Dict[str, Any]] = []
    lvl_counts = {1: 0, 2: 0, 3: 0, 4: 0}
    bs_cnt = 0
    pl_cnt = 0
    for r in rows:
        st = normalize_status(r["status"])
        agp, asg, atp, arn = r["agp"], r["asg"], r["atp"], r["arn"]
        if arn:
            lvl = 4
        elif atp:
            lvl = 3
        elif asg:
            lvl = 2
        else:
            lvl = 1
        lvl_counts[lvl] += 1
        stt = (r["stt_code"] or "B").upper()
        if stt == "P":
            pl_cnt += 1
        else:
            bs_cnt += 1
        act = (r["act_code"] or "R").upper()
        full_code = make_full_account_code(agp, asg, atp, arn)
        compact = make_compact_account_code(agp, asg, atp, arn)
        items.append(
            {
                "row_type": "DATA",
                "level": lvl,
                "indent": lvl - 1,
                "level_label": ACC_LEVEL_LABELS[lvl],
                "account_code": full_code,
                "compact_code": compact,
                "acc_grp": agp,
                "acc_subgrp": asg,
                "acc_type_code": atp,
                "acc_running": arn,
                "thai_name": r["thai_name"],
                "eng_name": r["eng_name"],
                "account_name": pick_lang_name(r["thai_name"], r["eng_name"], lang, full_code),
                "act_code": act,
                "act_label": ACT_CODE_LABELS.get(act, "บัญชีจริง"),
                "stt_code": stt,
                "stt_label": STT_CODE_LABELS.get(stt, "งบดุล"),
                "status": st,
                "status_text": status_text(st),
            }
        )

    cinfo = get_company_info(db, cmp)
    return build_report_response(
        report_code="GLR130",
        title="รายงานผังบัญชี",
        company_code=cmp,
        company_name=cinfo["display_name"],
        subtitle=f"บริษัท {cmp} — {cinfo['display_name']}",
        items=items,
        summary={
            "total_level1": lvl_counts[1],
            "total_level2": lvl_counts[2],
            "total_level3": lvl_counts[3],
            "total_level4": lvl_counts[4],
            "total_bs": bs_cnt,
            "total_pl": pl_cnt,
            "total_debit": 0.0,
            "total_credit": 0.0,
        },
    )


def get_glr140(
    db: Session,
    company_code: str = "99",
    year: int = 26,
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """รายงานงบประมาณประจำปี 12 งวด (GSKBYY จริง)"""
    cmp = (company_code or "99").strip()
    yr2 = normalize_year2(year)
    conds = ['TRIM(COALESCE(b."CMPBYY", \'\')) = :cmp', 'b."YARBYY" = :yr']
    params: Dict[str, Any] = {"cmp": cmp, "yr": yr2, "cap": MAX_REPORT_ROWS}
    if search and search.strip():
        raw = search.strip()
        params["s"] = f"%{raw}%"
        params["s_compact"] = f"%{raw.replace('-', '')}%"
        conds.append(
            """(
                (COALESCE(TRIM(b."AGPBYY"), '') || COALESCE(TRIM(b."ASGBYY"), '') ||
                 COALESCE(TRIM(b."ATPBYY"), '') || COALESCE(TRIM(b."ARNBYY"), '')) ILIKE :s_compact
                OR TRIM(COALESCE(b."PFXBYY", '')) ILIKE :s_compact
                OR TRIM(COALESCE(a."TNMAC1", '')) ILIKE :s
                OR TRIM(COALESCE(a."ENMAC1", '')) ILIKE :s
            )"""
        )

    order_sql = ", ".join(
        [
            ebcdic_order_expr('b."AGPBYY"'),
            ebcdic_order_expr('b."ASGBYY"'),
            ebcdic_order_expr('b."ATPBYY"'),
            ebcdic_order_expr('b."ARNBYY"'),
            ebcdic_order_expr('b."PFXBYY"'),
        ]
    )
    rows = db.execute(
        text(
            f"""
            SELECT
                COALESCE(NULLIF(TRIM(b."STSBYY"), ''), 'A') AS status,
                TRIM(COALESCE(b."AGPBYY", '')) AS agp,
                TRIM(COALESCE(b."ASGBYY", '')) AS asg,
                TRIM(COALESCE(b."ATPBYY", '')) AS atp,
                TRIM(COALESCE(b."ARNBYY", '')) AS arn,
                TRIM(COALESCE(b."PFXBYY", '')) AS raw_pfx,
                TRIM(COALESCE(a."TNMAC1", '')) AS thai_name,
                TRIM(COALESCE(a."ENMAC1", '')) AS eng_name,
                COALESCE(b."A01BYY", 0) AS p01, COALESCE(b."A02BYY", 0) AS p02,
                COALESCE(b."A03BYY", 0) AS p03, COALESCE(b."A04BYY", 0) AS p04,
                COALESCE(b."A05BYY", 0) AS p05, COALESCE(b."A06BYY", 0) AS p06,
                COALESCE(b."A07BYY", 0) AS p07, COALESCE(b."A08BYY", 0) AS p08,
                COALESCE(b."A09BYY", 0) AS p09, COALESCE(b."A10BYY", 0) AS p10,
                COALESCE(b."A11BYY", 0) AS p11, COALESCE(b."A12BYY", 0) AS p12
            FROM iszdta."GSKBYY" b
            LEFT JOIN iszdta."GSKAC1" a
                ON TRIM(b."CMPBYY") = TRIM(a."CMPAC1")
               AND TRIM(COALESCE(b."AGPBYY", '')) = TRIM(COALESCE(a."AGPAC1", ''))
               AND TRIM(COALESCE(b."ASGBYY", '')) = TRIM(COALESCE(a."ASGAC1", ''))
               AND TRIM(COALESCE(b."ATPBYY", '')) = TRIM(COALESCE(a."ATPAC1", ''))
               AND TRIM(COALESCE(b."ARNBYY", '')) = TRIM(COALESCE(a."ARNAC1", ''))
            WHERE {" AND ".join(conds)}
            ORDER BY {order_sql}
            LIMIT :cap
            """
        ),
        params,
    ).mappings().fetchall()

    pfx_map = load_org_prefix_map(db, cmp)
    items: List[Dict[str, Any]] = []
    period_totals = [0.0] * 12
    grand_total = 0.0
    for r in rows:
        st = normalize_status(r["status"])
        full_code = make_full_account_code(r["agp"], r["asg"], r["atp"], r["arn"])
        pfx_raw = (r["raw_pfx"] or "").replace("-", "").strip()
        pfx_info = pfx_map.get(pfx_raw, {})
        vals = [round(float(r[f"p{m:02d}"] or 0.0), 2) for m in range(1, 13)]
        row_tot = round(sum(vals), 2)
        for i in range(12):
            period_totals[i] += vals[i]
        grand_total += row_tot
        item: Dict[str, Any] = {
            "row_type": "DATA",
            "account_code": full_code,
            "compact_code": make_compact_account_code(r["agp"], r["asg"], r["atp"], r["arn"]),
            "account_name": r["thai_name"] or r["eng_name"] or full_code,
            "thai_name": r["thai_name"],
            "eng_name": r["eng_name"],
            "prefix_code": format_prefix_display(pfx_raw),
            "prefix_code_raw": pfx_raw,
            "prefix_name": pfx_info.get("thai_name") or pfx_info.get("eng_name") or "",
            "total_budget": row_tot,
            "status": st,
            "status_text": status_text(st),
        }
        for i in range(12):
            item[f"p{i + 1:02d}"] = vals[i]
        items.append(item)

    cinfo = get_company_info(db, cmp)
    summary: Dict[str, Any] = {
        "grand_total": round(grand_total, 2),
        "total_budget": round(grand_total, 2),
        "total_debit": round(grand_total, 2) if grand_total > 0 else 0.0,
        "total_credit": round(abs(grand_total), 2) if grand_total < 0 else 0.0,
    }
    for i in range(12):
        summary[f"p{i + 1:02d}"] = round(period_totals[i], 2)
    return build_report_response(
        report_code="GLR140",
        title="รายงานงบประมาณประจำปี (12 งวด)",
        company_code=cmp,
        company_name=cinfo["display_name"],
        subtitle=f"ปีบัญชี 20{yr2:02d}",
        items=items,
        summary=summary,
    )


def get_glr150(
    db: Session,
    company_code: str = "99",
    year: int = 26,
    option: int = 1,
    lang: int = 1,
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """รายงานยอดยกมางบทดลอง (GSKTYY): option=1 ละเอียดตามรหัสแผนก, option=2 สรุปตามรหัสบัญชี"""
    cmp = (company_code or "99").strip()
    yr2 = normalize_year2(year)
    conds = [
        'TRIM(COALESCE(t."CMPTYY", \'\')) = :cmp',
        't."YARTYY" = :yr',
        "TRIM(COALESCE(t.\"AGPTYY\", '')) != ''",
    ]
    params: Dict[str, Any] = {"cmp": cmp, "yr": yr2, "cap": MAX_REPORT_ROWS}
    if search and search.strip():
        raw = search.strip()
        params["s"] = f"%{raw}%"
        params["s_compact"] = f"%{raw.replace('-', '')}%"
        conds.append(
            """(
                (COALESCE(TRIM(t."AGPTYY"), '') || COALESCE(TRIM(t."ASGTYY"), '') ||
                 COALESCE(TRIM(t."ATPTYY"), '') || COALESCE(TRIM(t."ARNTYY"), '')) ILIKE :s_compact
                OR TRIM(COALESCE(t."PFXTYY", '')) ILIKE :s_compact
                OR TRIM(COALESCE(a."TNMAC1", '')) ILIKE :s
                OR TRIM(COALESCE(a."ENMAC1", '')) ILIKE :s
            )"""
        )

    where_sql = " AND ".join(conds)
    if option == 2:
        order_sql = ", ".join(
            [
                ebcdic_order_expr('t."AGPTYY"'),
                ebcdic_order_expr('t."ASGTYY"'),
                ebcdic_order_expr('t."ATPTYY"'),
                ebcdic_order_expr('t."ARNTYY"'),
            ]
        )
        sql = f"""
            SELECT
                TRIM(COALESCE(t."AGPTYY", '')) AS agp,
                TRIM(COALESCE(t."ASGTYY", '')) AS asg,
                TRIM(COALESCE(t."ATPTYY", '')) AS atp,
                TRIM(COALESCE(t."ARNTYY", '')) AS arn,
                '' AS raw_pfx,
                MAX(TRIM(COALESCE(a."TNMAC1", ''))) AS thai_name,
                MAX(TRIM(COALESCE(a."ENMAC1", ''))) AS eng_name,
                MAX(TRIM(COALESCE(a."STTAC1", t."STTTYY", 'B'))) AS stt_code,
                COALESCE(SUM(COALESCE(t."BFATYY", 0)), 0) AS bf_amount
            FROM iszdta."GSKTYY" t
            LEFT JOIN iszdta."GSKAC1" a
                ON TRIM(t."CMPTYY") = TRIM(a."CMPAC1")
               AND TRIM(COALESCE(t."AGPTYY", '')) = TRIM(COALESCE(a."AGPAC1", ''))
               AND TRIM(COALESCE(t."ASGTYY", '')) = TRIM(COALESCE(a."ASGAC1", ''))
               AND TRIM(COALESCE(t."ATPTYY", '')) = TRIM(COALESCE(a."ATPAC1", ''))
               AND TRIM(COALESCE(t."ARNTYY", '')) = TRIM(COALESCE(a."ARNAC1", ''))
            WHERE {where_sql}
            GROUP BY TRIM(COALESCE(t."AGPTYY", '')), TRIM(COALESCE(t."ASGTYY", '')),
                     TRIM(COALESCE(t."ATPTYY", '')), TRIM(COALESCE(t."ARNTYY", ''))
            ORDER BY {order_sql}
            LIMIT :cap
        """
    else:
        order_sql = ", ".join(
            [
                ebcdic_order_expr('t."AGPTYY"'),
                ebcdic_order_expr('t."ASGTYY"'),
                ebcdic_order_expr('t."ATPTYY"'),
                ebcdic_order_expr('t."ARNTYY"'),
                ebcdic_order_expr('t."PFXTYY"'),
            ]
        )
        sql = f"""
            SELECT
                TRIM(COALESCE(t."AGPTYY", '')) AS agp,
                TRIM(COALESCE(t."ASGTYY", '')) AS asg,
                TRIM(COALESCE(t."ATPTYY", '')) AS atp,
                TRIM(COALESCE(t."ARNTYY", '')) AS arn,
                TRIM(COALESCE(t."PFXTYY", '')) AS raw_pfx,
                TRIM(COALESCE(a."TNMAC1", '')) AS thai_name,
                TRIM(COALESCE(a."ENMAC1", '')) AS eng_name,
                TRIM(COALESCE(a."STTAC1", t."STTTYY", 'B')) AS stt_code,
                COALESCE(t."BFATYY", 0) AS bf_amount
            FROM iszdta."GSKTYY" t
            LEFT JOIN iszdta."GSKAC1" a
                ON TRIM(t."CMPTYY") = TRIM(a."CMPAC1")
               AND TRIM(COALESCE(t."AGPTYY", '')) = TRIM(COALESCE(a."AGPAC1", ''))
               AND TRIM(COALESCE(t."ASGTYY", '')) = TRIM(COALESCE(a."ASGAC1", ''))
               AND TRIM(COALESCE(t."ATPTYY", '')) = TRIM(COALESCE(a."ATPAC1", ''))
               AND TRIM(COALESCE(t."ARNTYY", '')) = TRIM(COALESCE(a."ARNAC1", ''))
            WHERE {where_sql}
            ORDER BY {order_sql}
            LIMIT :cap
        """

    rows = db.execute(text(sql), params).mappings().fetchall()
    pfx_map = load_org_prefix_map(db, cmp)
    items: List[Dict[str, Any]] = []
    tot_dr = 0.0
    tot_cr = 0.0
    for r in rows:
        bfa = round(float(r["bf_amount"] or 0.0), 2)
        dr, cr = split_dr_cr(bfa)
        tot_dr += dr
        tot_cr += cr
        full_code = make_full_account_code(r["agp"], r["asg"], r["atp"], r["arn"])
        pfx_raw = (r["raw_pfx"] or "").replace("-", "").strip()
        pfx_info = pfx_map.get(pfx_raw, {})
        items.append(
            {
                "row_type": "DATA",
                "account_code": full_code,
                "compact_code": make_compact_account_code(r["agp"], r["asg"], r["atp"], r["arn"]),
                "account_name": pick_lang_name(r["thai_name"], r["eng_name"], lang, full_code),
                "thai_name": r["thai_name"],
                "eng_name": r["eng_name"],
                "prefix_code": format_prefix_display(pfx_raw) if option != 2 else "",
                "prefix_code_raw": pfx_raw if option != 2 else "",
                "prefix_name": pick_lang_name(pfx_info.get("thai_name"), pfx_info.get("eng_name"), lang, "") if option != 2 else "",
                "stt_code": (r["stt_code"] or "B").upper(),
                "bf_amount": bfa,
                "debit_bf": dr,
                "credit_bf": cr,
            }
        )

    cinfo = get_company_info(db, cmp)
    mode_lbl = "แบบสรุปตามรหัสบัญชี" if option == 2 else "แบบละเอียดตามรหัสแผนก"
    return build_report_response(
        report_code="GLR150",
        title="รายงานยอดยกมางบทดลองต้นปี",
        company_code=cmp,
        company_name=cinfo["display_name"],
        subtitle=f"ปีบัญชี 20{yr2:02d} • {mode_lbl}",
        items=items,
        summary={
            "option": option,
            "total_debit": round(tot_dr, 2),
            "total_credit": round(tot_cr, 2),
            "diff": round(tot_dr - tot_cr, 2),
            "is_balanced": abs(tot_dr - tot_cr) < 0.005,
        },
    )


def _resolve_acc_name(acc_map: Dict[str, Dict[str, str]], raw_code: Optional[str], lang: int) -> str:
    clean = (raw_code or "").replace("-", "").strip()
    if not clean:
        return ""
    entry = acc_map.get(clean)
    if not entry:
        return ""
    return pick_lang_name(entry["thai_name"], entry["eng_name"], lang, "")


def get_glr160(
    db: Session,
    company_code: str = "99",
    lang: int = 1,
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """รายงานเชื่อมโยงรหัสลูกค้ากับรหัสบัญชี (GSKCM2 + GSKAC1)"""
    cmp = (company_code or "99").strip()
    conds = ['TRIM(COALESCE("CMPCM2", \'\')) = :cmp']
    params: Dict[str, Any] = {"cmp": cmp, "cap": MAX_REPORT_ROWS}
    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        params["sc"] = f"%{search.strip().replace('-', '')}%"
        conds.append(
            """(
                TRIM(COALESCE("FCNCM2", '')) ILIKE :s
                OR TRIM(COALESCE("TCNCM2", '')) ILIKE :s
                OR TRIM(COALESCE("ACCCM2", '')) ILIKE :sc
                OR TRIM(COALESCE("AADCM2", '')) ILIKE :sc
            )"""
        )

    order_sql = ", ".join(['"LVLCM2" ASC', ebcdic_order_expr('"FCNCM2"'), ebcdic_order_expr('"TCNCM2"')])
    rows = db.execute(
        text(
            f"""
            SELECT
                COALESCE(NULLIF(TRIM("STSCM2"), ''), 'A') AS status,
                COALESCE("LVLCM2", 0) AS level_no,
                TRIM(COALESCE("FCNCM2", '')) AS from_cust,
                TRIM(COALESCE("TCNCM2", '')) AS to_cust,
                TRIM(COALESCE("ACCCM2", '')) AS acc_from,
                TRIM(COALESCE("AADCM2", '')) AS acc_to,
                TRIM(COALESCE("DCRCM2", '')) AS dcr_code
            FROM iszdta."GSKCM2"
            WHERE {" AND ".join(conds)}
            ORDER BY {order_sql}
            LIMIT :cap
            """
        ),
        params,
    ).mappings().fetchall()

    acc_map = load_account_map(db, cmp)
    items: List[Dict[str, Any]] = []
    for r in rows:
        st = normalize_status(r["status"])
        af = r["acc_from"]
        at = r["acc_to"]
        items.append(
            {
                "row_type": "DATA",
                "level_no": int(r["level_no"] or 0),
                "from_cust": r["from_cust"],
                "to_cust": r["to_cust"],
                "account_from": format_compact_to_dashed_account(af),
                "account_from_raw": af,
                "account_from_name": _resolve_acc_name(acc_map, af, lang),
                "account_to": format_compact_to_dashed_account(at),
                "account_to_raw": at,
                "account_to_name": _resolve_acc_name(acc_map, at, lang),
                "dcr_code": r["dcr_code"],
                "status": st,
                "status_text": status_text(st),
            }
        )

    cinfo = get_company_info(db, cmp)
    return build_report_response(
        report_code="GLR160",
        title="รายงานข้อมูลเชื่อมระหว่างรหัสลูกค้ากับระบบบัญชี",
        company_code=cmp,
        company_name=cinfo["display_name"],
        subtitle=f"บริษัท {cmp} — {cinfo['display_name']}",
        items=items,
        summary={"total_debit": 0.0, "total_credit": 0.0},
    )


def get_glr170(
    db: Session,
    company_code: str = "99",
    lang: int = 1,
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """รายงานเชื่อมโยงรหัสเจ้าหนี้กับรหัสบัญชี (GSKVM2 + GSKAC1)"""
    cmp = (company_code or "99").strip()
    conds = ['TRIM(COALESCE("CMPVM2", \'\')) = :cmp']
    params: Dict[str, Any] = {"cmp": cmp, "cap": MAX_REPORT_ROWS}
    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        params["sc"] = f"%{search.strip().replace('-', '')}%"
        conds.append(
            """(
                TRIM(COALESCE("FVDVM2", '')) ILIKE :s
                OR TRIM(COALESCE("TVDVM2", '')) ILIKE :s
                OR TRIM(COALESCE("ACCVM2", '')) ILIKE :sc
                OR TRIM(COALESCE("AADVM2", '')) ILIKE :sc
            )"""
        )

    order_sql = ", ".join(['"LVLVM2" ASC', ebcdic_order_expr('"FVDVM2"'), ebcdic_order_expr('"TVDVM2"')])
    rows = db.execute(
        text(
            f"""
            SELECT
                COALESCE(NULLIF(TRIM("STSVM2"), ''), 'A') AS status,
                COALESCE("LVLVM2", 0) AS level_no,
                TRIM(COALESCE("FVDVM2", '')) AS from_vendor,
                TRIM(COALESCE("TVDVM2", '')) AS to_vendor,
                TRIM(COALESCE("ACCVM2", '')) AS acc_from,
                TRIM(COALESCE("AADVM2", '')) AS acc_to,
                TRIM(COALESCE("DCRVM2", '')) AS dcr_code
            FROM iszdta."GSKVM2"
            WHERE {" AND ".join(conds)}
            ORDER BY {order_sql}
            LIMIT :cap
            """
        ),
        params,
    ).mappings().fetchall()

    acc_map = load_account_map(db, cmp)
    items: List[Dict[str, Any]] = []
    for r in rows:
        st = normalize_status(r["status"])
        af = r["acc_from"]
        at = r["acc_to"]
        items.append(
            {
                "row_type": "DATA",
                "level_no": int(r["level_no"] or 0),
                "from_vendor": r["from_vendor"],
                "to_vendor": r["to_vendor"],
                "account_from": format_compact_to_dashed_account(af),
                "account_from_raw": af,
                "account_from_name": _resolve_acc_name(acc_map, af, lang),
                "account_to": format_compact_to_dashed_account(at),
                "account_to_raw": at,
                "account_to_name": _resolve_acc_name(acc_map, at, lang),
                "dcr_code": r["dcr_code"],
                "status": st,
                "status_text": status_text(st),
            }
        )

    cinfo = get_company_info(db, cmp)
    return build_report_response(
        report_code="GLR170",
        title="รายงานข้อมูลเชื่อมระหว่างรหัสเจ้าหนี้กับระบบบัญชี",
        company_code=cmp,
        company_name=cinfo["display_name"],
        subtitle=f"บริษัท {cmp} — {cinfo['display_name']}",
        items=items,
        summary={"total_debit": 0.0, "total_credit": 0.0},
    )


def _query_product_link(
    db: Session,
    table_name: str,
    suffix: str,
    report_code: str,
    title: str,
    party_key: str,
    company_code: str,
    lang: int,
    search: Optional[str],
) -> Dict[str, Any]:
    cmp = (company_code or "99").strip()
    conds = [f'TRIM(COALESCE("CMP{suffix}", \'\')) = :cmp']
    params: Dict[str, Any] = {"cmp": cmp, "cap": MAX_REPORT_ROWS}
    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        params["sc"] = f"%{search.strip().replace('-', '')}%"
        conds.append(
            f"""(
                TRIM(COALESCE("FVN{suffix}", '')) ILIKE :s
                OR TRIM(COALESCE("TVN{suffix}", '')) ILIKE :s
                OR TRIM(COALESCE("FTN{suffix}", '')) ILIKE :s
                OR TRIM(COALESCE("TTN{suffix}", '')) ILIKE :s
                OR TRIM(COALESCE("ACC{suffix}", '')) ILIKE :sc
                OR TRIM(COALESCE("ACN{suffix}", '')) ILIKE :sc
            )"""
        )

    order_sql = ", ".join(
        [
            f'"LVL{suffix}" ASC',
            ebcdic_order_expr(f'"FVN{suffix}"'),
            ebcdic_order_expr(f'"FTN{suffix}"'),
        ]
    )
    rows = db.execute(
        text(
            f"""
            SELECT
                COALESCE(NULLIF(TRIM("STS{suffix}"), ''), 'A') AS status,
                COALESCE("LVL{suffix}", 0) AS level_no,
                TRIM(COALESCE("FVN{suffix}", '')) AS from_party,
                TRIM(COALESCE("TVN{suffix}", '')) AS to_party,
                TRIM(COALESCE("FTN{suffix}", '')) AS from_product,
                TRIM(COALESCE("TTN{suffix}", '')) AS to_product,
                TRIM(COALESCE("ACC{suffix}", '')) AS acc_from,
                TRIM(COALESCE("ACN{suffix}", '')) AS acc_to
            FROM iszdta."{table_name}"
            WHERE {" AND ".join(conds)}
            ORDER BY {order_sql}
            LIMIT :cap
            """
        ),
        params,
    ).mappings().fetchall()

    acc_map = load_account_map(db, cmp)
    items: List[Dict[str, Any]] = []
    for r in rows:
        st = normalize_status(r["status"])
        af = r["acc_from"]
        at = r["acc_to"]
        items.append(
            {
                "row_type": "DATA",
                "level_no": int(r["level_no"] or 0),
                f"from_{party_key}": r["from_party"],
                f"to_{party_key}": r["to_party"],
                "from_product": r["from_product"],
                "to_product": r["to_product"],
                "account_from": format_compact_to_dashed_account(af),
                "account_from_raw": af,
                "account_from_name": _resolve_acc_name(acc_map, af, lang),
                "account_to": format_compact_to_dashed_account(at),
                "account_to_raw": at,
                "account_to_name": _resolve_acc_name(acc_map, at, lang),
                "status": st,
                "status_text": status_text(st),
            }
        )

    cinfo = get_company_info(db, cmp)
    return build_report_response(
        report_code=report_code,
        title=title,
        company_code=cmp,
        company_name=cinfo["display_name"],
        subtitle=f"บริษัท {cmp} — {cinfo['display_name']}",
        items=items,
        summary={"total_debit": 0.0, "total_credit": 0.0},
    )


def get_glr161(
    db: Session,
    company_code: str = "99",
    lang: int = 1,
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """รายงานเชื่อมรหัสลูกหนี้/เงินจ่ายคืน (GSKCM3 + GSKAC1)"""
    return _query_product_link(
        db=db,
        table_name="GSKCM3",
        suffix="CM3",
        report_code="GLR161",
        title="รายงานเชื่อมรหัสลูกหนี้/เงินจ่ายคืน",
        party_key="customer",
        company_code=company_code,
        lang=lang,
        search=search,
    )


def get_glr180(
    db: Session,
    company_code: str = "99",
    lang: int = 1,
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """รายงานข้อมูลเชื่อมระหว่างรหัสสินค้า(ซื้อ)กับระบบบัญชี (GSKPM3 + GSKAC1)"""
    return _query_product_link(
        db=db,
        table_name="GSKPM3",
        suffix="PM3",
        report_code="GLR180",
        title="รายงานข้อมูลเชื่อมระหว่างรหัสสินค้า(ซื้อ)กับระบบบัญชี",
        party_key="vendor",
        company_code=company_code,
        lang=lang,
        search=search,
    )


def get_glr181(
    db: Session,
    company_code: str = "99",
    lang: int = 1,
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """รายงานข้อมูลเชื่อมระหว่างรหัสสินค้า(ขาย)กับระบบบัญชี (GSKPM5 + GSKAC1)"""
    return _query_product_link(
        db=db,
        table_name="GSKPM5",
        suffix="PM5",
        report_code="GLR181",
        title="รายงานข้อมูลเชื่อมระหว่างรหัสสินค้า(ขาย)กับระบบบัญชี",
        party_key="customer",
        company_code=company_code,
        lang=lang,
        search=search,
    )


def get_glr200(
    db: Session,
    company_code: str = "99",
    lang: int = 1,
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """รายงานข้อมูลสินค้าคงเหลือกับระบบบัญชี (GSKPM4 + GSKAC1)"""
    cmp = (company_code or "99").strip()
    conds = ['TRIM(COALESCE("CMPPM4", \'\')) = :cmp']
    params: Dict[str, Any] = {"cmp": cmp, "cap": MAX_REPORT_ROWS}
    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        params["sc"] = f"%{search.strip().replace('-', '')}%"
        conds.append(
            """(
                TRIM(COALESCE("TYPPM4", '')) ILIKE :s
                OR TRIM(COALESCE("FTNPM4", '')) ILIKE :s
                OR TRIM(COALESCE("TTNPM4", '')) ILIKE :s
                OR TRIM(COALESCE("AC1PM4", '')) ILIKE :sc
                OR TRIM(COALESCE("AC2PM4", '')) ILIKE :sc
            )"""
        )

    order_sql = ", ".join(['"LVLPM4" ASC', ebcdic_order_expr('"TYPPM4"'), ebcdic_order_expr('"FTNPM4"')])
    rows = db.execute(
        text(
            f"""
            SELECT
                COALESCE(NULLIF(TRIM("STSPM4"), ''), 'A') AS status,
                COALESCE("LVLPM4", 0) AS level_no,
                TRIM(COALESCE("TYPPM4", '')) AS item_type,
                TRIM(COALESCE("FTNPM4", '')) AS from_product,
                TRIM(COALESCE("TTNPM4", '')) AS to_product,
                TRIM(COALESCE("AC1PM4", '')) AS stock_acc,
                TRIM(COALESCE("AC2PM4", '')) AS cost_acc
            FROM iszdta."GSKPM4"
            WHERE {" AND ".join(conds)}
            ORDER BY {order_sql}
            LIMIT :cap
            """
        ),
        params,
    ).mappings().fetchall()

    acc_map = load_account_map(db, cmp)
    items: List[Dict[str, Any]] = []
    for r in rows:
        st = normalize_status(r["status"])
        a1 = r["stock_acc"]
        a2 = r["cost_acc"]
        items.append(
            {
                "row_type": "DATA",
                "level_no": int(r["level_no"] or 0),
                "item_type": r["item_type"],
                "from_product": r["from_product"],
                "to_product": r["to_product"],
                "stock_account": format_compact_to_dashed_account(a1),
                "stock_account_raw": a1,
                "stock_account_name": _resolve_acc_name(acc_map, a1, lang),
                "cost_account": format_compact_to_dashed_account(a2),
                "cost_account_raw": a2,
                "cost_account_name": _resolve_acc_name(acc_map, a2, lang),
                "status": st,
                "status_text": status_text(st),
            }
        )

    cinfo = get_company_info(db, cmp)
    return build_report_response(
        report_code="GLR200",
        title="รายงานข้อมูลสินค้าคงเหลือกับระบบบัญชี",
        company_code=cmp,
        company_name=cinfo["display_name"],
        subtitle=f"บริษัท {cmp} — {cinfo['display_name']}",
        items=items,
        summary={"total_debit": 0.0, "total_credit": 0.0},
    )


def get_glr220m(
    db: Session,
    company_code: str = "99",
    branch_code: Optional[str] = None,
    dept_code: Optional[str] = None,
    doc_code: Optional[str] = None,
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """รายงานเชื่อมระหว่างชนิดความเคลื่อนไหวสินค้ากับแบบฟอร์มที่ลงบัญชี (GSKMDL)"""
    cmp = (company_code or "99").strip()
    conds = ['TRIM(COALESCE(m."CMPMDL", \'\')) = :cmp']
    params: Dict[str, Any] = {"cmp": cmp, "cap": MAX_REPORT_ROWS}

    brn = (branch_code or "").strip()
    if brn and brn.upper() != "ALL":
        conds.append('TRIM(COALESCE(m."BRNMDL", \'\')) = :brn')
        params["brn"] = brn
    dep = (dept_code or "").strip()
    if dep and dep.upper() != "ALL":
        conds.append('TRIM(COALESCE(m."DEPMDL", \'\')) = :dep')
        params["dep"] = dep
    dcd = (doc_code or "").strip().upper()
    if dcd and dcd != "ALL":
        conds.append('UPPER(TRIM(COALESCE(m."DCDMDL", \'\'))) = :dcd')
        params["dcd"] = dcd
    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        conds.append(
            """(
                TRIM(COALESCE(m."DCDMDL", '')) ILIKE :s
                OR TRIM(COALESCE(m."PFXMDL", '')) ILIKE :s
                OR TRIM(COALESCE(m."NARMDL", '')) ILIKE :s
                OR TRIM(COALESCE(a."TNMAC1", '')) ILIKE :s
            )"""
        )

    order_sql = ", ".join(
        [
            ebcdic_order_expr('m."BRNMDL"'),
            ebcdic_order_expr('m."DEPMDL"'),
            ebcdic_order_expr('m."DCDMDL"'),
            'm."SEQMDL" ASC',
        ]
    )
    rows = db.execute(
        text(
            f"""
            SELECT
                COALESCE(NULLIF(TRIM(m."STSMDL"), ''), 'A') AS status,
                TRIM(COALESCE(m."CMPMDL", '')) AS company_code,
                TRIM(COALESCE(m."BRNMDL", '')) AS branch_code,
                TRIM(COALESCE(m."DEPMDL", '')) AS dept_code,
                TRIM(COALESCE(m."DCDMDL", '')) AS doc_code,
                COALESCE(m."SEQMDL", 0) AS seq_no,
                TRIM(COALESCE(m."PFXMDL", '')) AS raw_pfx,
                TRIM(COALESCE(m."AGPMDL", '')) AS agp,
                TRIM(COALESCE(m."ASGMDL", '')) AS asg,
                TRIM(COALESCE(m."ATPMDL", '')) AS atp,
                TRIM(COALESCE(m."ARNMDL", '')) AS arn,
                TRIM(COALESCE(m."NARMDL", '')) AS narration,
                TRIM(COALESCE(a."TNMAC1", '')) AS thai_name,
                TRIM(COALESCE(a."ENMAC1", '')) AS eng_name
            FROM iszdta."GSKMDL" m
            LEFT JOIN iszdta."GSKAC1" a
                ON TRIM(m."CMPMDL") = TRIM(a."CMPAC1")
               AND TRIM(COALESCE(m."AGPMDL", '')) = TRIM(COALESCE(a."AGPAC1", ''))
               AND TRIM(COALESCE(m."ASGMDL", '')) = TRIM(COALESCE(a."ASGAC1", ''))
               AND TRIM(COALESCE(m."ATPMDL", '')) = TRIM(COALESCE(a."ATPAC1", ''))
               AND TRIM(COALESCE(m."ARNMDL", '')) = TRIM(COALESCE(a."ARNAC1", ''))
            WHERE {" AND ".join(conds)}
            ORDER BY {order_sql}
            LIMIT :cap
            """
        ),
        params,
    ).mappings().fetchall()

    dc_map = load_doc_code_map(db)
    org_map = load_org_prefix_map(db, cmp)
    items: List[Dict[str, Any]] = []
    for r in rows:
        st = normalize_status(r["status"])
        full_code = make_full_account_code(r["agp"], r["asg"], r["atp"], r["arn"])
        pfx_raw = (r["raw_pfx"] or "").replace("-", "").strip()
        brn_c, dep_c, dc_c = r["branch_code"], r["dept_code"], r["doc_code"]
        brn_info = org_map.get(brn_c, {})
        dep_info = org_map.get(f"{brn_c}{dep_c}", {})
        pfx_info = org_map.get(pfx_raw, {})
        dc_info = dc_map.get(dc_c, {})
        items.append(
            {
                "row_type": "DATA",
                "company_code": r["company_code"],
                "branch_code": brn_c,
                "branch_name": brn_info.get("thai_name") or brn_info.get("eng_name") or brn_c,
                "dept_code": dep_c,
                "dept_name": dep_info.get("thai_name") or dep_info.get("eng_name") or dep_c,
                "doc_code": dc_c,
                "doc_code_name": dc_info.get("thai_name") or dc_info.get("eng_name") or dc_c,
                "seq_no": int(r["seq_no"] or 0),
                "prefix_code": format_prefix_display(pfx_raw),
                "prefix_code_raw": pfx_raw,
                "prefix_name": pfx_info.get("thai_name") or pfx_info.get("eng_name") or "",
                "account_code": full_code,
                "account_name": r["thai_name"] or r["eng_name"] or full_code,
                "narration": r["narration"],
                "status": st,
                "status_text": status_text(st),
            }
        )

    cinfo = get_company_info(db, cmp)
    return build_report_response(
        report_code="GLR220M",
        title="รายงานเชื่อมระหว่างชนิดความเคลื่อนไหวสินค้ากับแบบฟอร์มที่ลงบัญชี",
        company_code=cmp,
        company_name=cinfo["display_name"],
        subtitle=f"บริษัท {cmp} — {cinfo['display_name']}",
        items=items,
        summary={"total_debit": 0.0, "total_credit": 0.0},
    )
