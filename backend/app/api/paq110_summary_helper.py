from typing import Any, Dict, List, Optional
from sqlalchemy import text
from sqlalchemy.orm import Session


def fetch_paq110_f8_f9(
    db: Session,
    tab_upper: str,
    mm: int,
    yy: int,
    company_code: Optional[str],
    branch_code: Optional[str],
    vendor_code: Optional[str],
    product_code: Optional[str],
    thai_months: Dict[int, str],
) -> Dict[str, Any]:
    """Query BIKMP1 12-month receive, return, and net totals for F8/F9."""
    last_yy = (yy - 1) % 100
    conds = ['m."YARMP1" IN (:cur_yy, :last_yy)']
    params: Dict[str, Any] = {"cur_yy": yy, "last_yy": last_yy}

    if company_code and company_code.strip() and company_code.strip().upper() != "ALL":
        conds.append('TRIM(m."CMPMP1") = :cmp')
        params["cmp"] = company_code.strip()
    if branch_code and branch_code.strip() and branch_code.strip().upper() != "ALL":
        conds.append('TRIM(m."BRNMP1") = :brn')
        params["brn"] = branch_code.strip()

    if tab_upper == "F8":
        if vendor_code and vendor_code.strip():
            conds.append('TRIM(m."VNOMP1") ILIKE :vno')
            params["vno"] = f"%{vendor_code.strip()}%"
    else:
        if product_code and product_code.strip():
            conds.append('TRIM(m."ITNMP1") ILIKE :prd')
            params["prd"] = f"%{product_code.strip()}%"

    where_clause = " AND ".join(conds)

    col_selects: List[str] = []
    for i in range(1, 13):
        col_selects.append(f'SUM(COALESCE(m."Q{i:02d}MP1", 0)) AS rq1_{i:02d}')
        col_selects.append(f'SUM(COALESCE(m."Q{i+12:02d}MP1", 0)) AS rq2_{i:02d}')
        col_selects.append(f'SUM(COALESCE(m."C{i:02d}MP1", 0)) AS rc_{i:02d}')
        col_selects.append(f'SUM(COALESCE(m."R{i:02d}MP1", 0)) AS rt1_{i:02d}')
        col_selects.append(f'SUM(COALESCE(m."R{i+12:02d}MP1", 0)) AS rt2_{i:02d}')
        col_selects.append(f'SUM(COALESCE(m."T{i:02d}MP1", 0)) AS tc_{i:02d}')

    cols_sql = ",\n                ".join(col_selects)
    sql = text(f"""
        SELECT
            m."YARMP1" AS yar,
            {cols_sql}
        FROM iszdta."BIKMP1" m
        WHERE {where_clause}
        GROUP BY m."YARMP1"
    """)
    rows = db.execute(sql, params).mappings().fetchall()
    by_yar = {int(r["yar"]): dict(r) for r in rows}

    cur_row = by_yar.get(yy, {})
    las_row = by_yar.get(last_yy, {})

    def _extract_month(src: Dict[str, Any], m_idx: int) -> tuple[int, int, float, int, int, float, float]:
        rq1 = int(src.get(f"rq1_{m_idx:02d}") or 0)
        rq2 = int(src.get(f"rq2_{m_idx:02d}") or 0)
        rc = float(src.get(f"rc_{m_idx:02d}") or 0.0)
        rt1 = int(src.get(f"rt1_{m_idx:02d}") or 0)
        rt2 = int(src.get(f"rt2_{m_idx:02d}") or 0)
        tc = float(src.get(f"tc_{m_idx:02d}") or 0.0)
        net = round(rc - tc, 2)
        return rq1, rq2, round(rc, 2), rt1, rt2, round(tc, 2), net

    items: List[Dict[str, Any]] = []
    totals: Dict[str, Any] = {
        "tot_cur_recv_qty1": 0, "tot_cur_recv_qty2": 0, "tot_cur_recv_cost": 0.0,
        "tot_cur_ret_qty1": 0, "tot_cur_ret_qty2": 0, "tot_cur_ret_cost": 0.0,
        "tot_cur_net_cost": 0.0,
        "tot_last_recv_qty1": 0, "tot_last_recv_qty2": 0, "tot_last_recv_cost": 0.0,
        "tot_last_ret_qty1": 0, "tot_last_ret_qty2": 0, "tot_last_ret_cost": 0.0,
        "tot_last_net_cost": 0.0,
    }

    for m_idx in range(1, 13):
        c_rq1, c_rq2, c_rc, c_rt1, c_rt2, c_tc, c_net = _extract_month(cur_row, m_idx)
        l_rq1, l_rq2, l_rc, l_rt1, l_rt2, l_tc, l_net = _extract_month(las_row, m_idx)

        totals["tot_cur_recv_qty1"] += c_rq1
        totals["tot_cur_recv_qty2"] += c_rq2
        totals["tot_cur_recv_cost"] += c_rc
        totals["tot_cur_ret_qty1"] += c_rt1
        totals["tot_cur_ret_qty2"] += c_rt2
        totals["tot_cur_ret_cost"] += c_tc
        totals["tot_cur_net_cost"] += c_net

        totals["tot_last_recv_qty1"] += l_rq1
        totals["tot_last_recv_qty2"] += l_rq2
        totals["tot_last_recv_cost"] += l_rc
        totals["tot_last_ret_qty1"] += l_rt1
        totals["tot_last_ret_qty2"] += l_rt2
        totals["tot_last_ret_cost"] += l_tc
        totals["tot_last_net_cost"] += l_net

        items.append({
            "month_no": f"{m_idx:02d}",
            "month_name": thai_months[m_idx],
            "cur_recv_qty1": c_rq1,
            "cur_recv_qty2": c_rq2,
            "cur_recv_cost": c_rc,
            "cur_ret_qty1": c_rt1,
            "cur_ret_qty2": c_rt2,
            "cur_ret_cost": c_tc,
            "cur_net_cost": c_net,
            "last_recv_qty1": l_rq1,
            "last_recv_qty2": l_rq2,
            "last_recv_cost": l_rc,
            "last_ret_qty1": l_rt1,
            "last_ret_qty2": l_rt2,
            "last_ret_cost": l_tc,
            "last_net_cost": l_net,
            "cur_qty1": c_rq1 - c_rt1,
            "cur_qty2": c_rq2 - c_rt2,
            "cur_cost": c_net,
            "last_qty1": l_rq1 - l_rt1,
            "last_qty2": l_rq2 - l_rt2,
            "last_cost": l_net,
        })

    for k in (
        "tot_cur_recv_cost", "tot_cur_ret_cost", "tot_cur_net_cost",
        "tot_last_recv_cost", "tot_last_ret_cost", "tot_last_net_cost",
    ):
        totals[k] = round(totals[k], 2)

    return {
        "tab": tab_upper,
        "current_year": f"20{yy:02d}",
        "last_year": f"20{last_yy:02d}",
        "total": 12,
        **totals,
        "tot_cur_qty1": totals["tot_cur_recv_qty1"] - totals["tot_cur_ret_qty1"],
        "tot_cur_qty2": totals["tot_cur_recv_qty2"] - totals["tot_cur_ret_qty2"],
        "tot_cur_cost": totals["tot_cur_net_cost"],
        "tot_last_qty1": totals["tot_last_recv_qty1"] - totals["tot_last_ret_qty1"],
        "tot_last_qty2": totals["tot_last_recv_qty2"] - totals["tot_last_ret_qty2"],
        "tot_last_cost": totals["tot_last_net_cost"],
        "items": items,
    }


def fetch_paq110_f5_f6_f7(
    db: Session,
    tab_upper: str,
    mm: int,
    yy: int,
    company_code: Optional[str],
    branch_code: Optional[str],
    vendor_code: Optional[str],
    product_code: Optional[str],
    frame_no: Optional[str],
    search: Optional[str],
    limit: int,
    offset: int,
) -> Dict[str, Any]:
    """Query BIKMP1 monthly receive, return, and net totals for F5/F6/F7 (hide zero-activity rows)."""
    conds = ['m."YARMP1" = :yy']
    params: Dict[str, Any] = {"yy": yy, "limit": limit, "offset": offset}

    if company_code and company_code.strip() and company_code.strip().upper() != "ALL":
        conds.append('TRIM(m."CMPMP1") = :cmp')
        params["cmp"] = company_code.strip()
    if branch_code and branch_code.strip() and branch_code.strip().upper() != "ALL":
        conds.append('TRIM(m."BRNMP1") = :brn')
        params["brn"] = branch_code.strip()
    if vendor_code and vendor_code.strip():
        conds.append('TRIM(m."VNOMP1") ILIKE :vno')
        params["vno"] = f"%{vendor_code.strip()}%"
    if product_code and product_code.strip():
        conds.append('TRIM(m."ITNMP1") ILIKE :prd')
        params["prd"] = f"%{product_code.strip()}%"

    if tab_upper == "F7":
        conds.append('m."SERMP1" IS NOT NULL')
        conds.append('TRIM(m."SERMP1") != \'\'')
        if frame_no and frame_no.strip():
            conds.append('TRIM(m."SERMP1") ILIKE :ser')
            params["ser"] = f"%{frame_no.strip()}%"

    if search and search.strip():
        s_cond = (
            '(TRIM(m."VNOMP1") ILIKE :s OR TRIM(COALESCE(v."TNMVM1", \'\')) ILIKE :s '
            'OR TRIM(m."ITNMP1") ILIKE :s OR TRIM(COALESCE(p."TN1PM1", \'\')) ILIKE :s'
        )
        if tab_upper == "F7":
            s_cond += ' OR TRIM(m."SERMP1") ILIKE :s'
        s_cond += ')'
        conds.append(s_cond)
        params["s"] = f"%{search.strip()}%"

    where_clause = " AND ".join(conds)

    rec_q1 = f'COALESCE(m."Q{mm:02d}MP1", 0)'
    rec_q2 = f'COALESCE(m."Q{mm + 12:02d}MP1", 0)'
    rec_c = f'COALESCE(m."C{mm:02d}MP1", 0)'
    ret_q1 = f'COALESCE(m."R{mm:02d}MP1", 0)'
    ret_q2 = f'COALESCE(m."R{mm + 12:02d}MP1", 0)'
    ret_c = f'COALESCE(m."T{mm:02d}MP1", 0)'

    having_clause = (
        f"SUM({rec_q1}) != 0 OR SUM({rec_q2}) != 0 OR SUM({rec_c}) != 0 "
        f"OR SUM({ret_q1}) != 0 OR SUM({ret_q2}) != 0 OR SUM({ret_c}) != 0"
    )

    if tab_upper == "F7":
        select_prefix = """
                TRIM(m."SERMP1") AS frame_no,
                COALESCE(NULLIF(TRIM(s."SNOSTY"), ''), '-') AS engine_no,
                TRIM(m."ITNMP1") AS item_code,
                COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), TRIM(m."ITNMP1")) AS item_name,
                TRIM(m."VNOMP1") AS vendor_code,
                COALESCE(NULLIF(TRIM(v."TNMVM1"), ''), TRIM(m."VNOMP1")) AS vendor_name,"""
        join_extra = 'LEFT JOIN iszdta."BIKSTY" s ON TRIM(m."SERMP1") = TRIM(s."SERSTY")'
        group_by = 'TRIM(m."SERMP1"), TRIM(s."SNOSTY"), TRIM(m."ITNMP1"), TRIM(p."TN1PM1"), TRIM(m."VNOMP1"), TRIM(v."TNMVM1")'
        order_by = 'TRIM(m."SERMP1") ASC, TRIM(m."ITNMP1") ASC'
    elif tab_upper == "F6":
        select_prefix = """
                TRIM(m."ITNMP1") AS item_code,
                COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), TRIM(m."ITNMP1")) AS item_name,
                TRIM(m."VNOMP1") AS vendor_code,
                COALESCE(NULLIF(TRIM(v."TNMVM1"), ''), TRIM(m."VNOMP1")) AS vendor_name,"""
        join_extra = ""
        group_by = 'TRIM(m."ITNMP1"), TRIM(p."TN1PM1"), TRIM(m."VNOMP1"), TRIM(v."TNMVM1")'
        order_by = 'TRIM(m."ITNMP1") ASC, TRIM(m."VNOMP1") ASC'
    else:
        select_prefix = """
                TRIM(m."VNOMP1") AS vendor_code,
                COALESCE(NULLIF(TRIM(v."TNMVM1"), ''), TRIM(m."VNOMP1")) AS vendor_name,
                TRIM(m."ITNMP1") AS item_code,
                COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), TRIM(m."ITNMP1")) AS item_name,"""
        join_extra = ""
        group_by = 'TRIM(m."VNOMP1"), TRIM(v."TNMVM1"), TRIM(m."ITNMP1"), TRIM(p."TN1PM1")'
        order_by = 'TRIM(m."VNOMP1") ASC, TRIM(m."ITNMP1") ASC'

    sql = text(f"""
        SELECT
            {select_prefix}
            SUM({rec_q1}) AS rec_qty1,
            SUM({rec_q2}) AS rec_qty2,
            SUM({rec_c}) AS rec_cost,
            SUM({ret_q1}) AS ret_qty1,
            SUM({ret_q2}) AS ret_qty2,
            SUM({ret_c}) AS ret_cost
        FROM iszdta."BIKMP1" m
        {join_extra}
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(m."VNOMP1") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(m."ITNMP1") = TRIM(p."ITNPM1")
        WHERE {where_clause}
        GROUP BY {group_by}
        HAVING {having_clause}
        ORDER BY {order_by}
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(sql, params).mappings().fetchall()
    items: List[Dict[str, Any]] = []
    tot_rq1 = tot_rq2 = tot_rt1 = tot_rt2 = 0
    tot_rc = tot_tc = 0.0
    for r in rows:
        d = dict(r)
        rq1 = int(d.get("rec_qty1") or 0)
        rq2 = int(d.get("rec_qty2") or 0)
        rc = round(float(d.get("rec_cost") or 0.0), 2)
        rt1 = int(d.get("ret_qty1") or 0)
        rt2 = int(d.get("ret_qty2") or 0)
        tc = round(float(d.get("ret_cost") or 0.0), 2)
        net = round(rc - tc, 2)
        d.update({
            "rec_qty1": rq1, "rec_qty2": rq2, "rec_cost": rc,
            "ret_qty1": rt1, "ret_qty2": rt2, "ret_cost": tc, "net_cost": net,
            "mtd_qty1": rq1 - rt1, "mtd_qty2": rq2 - rt2, "mtd_amount": net,
        })
        tot_rq1 += rq1; tot_rq2 += rq2; tot_rc += rc
        tot_rt1 += rt1; tot_rt2 += rt2; tot_tc += tc
        items.append(d)

    tot_net = round(tot_rc - tot_tc, 2)
    return {
        "tab": tab_upper,
        "month_year": f"{mm:02d}/{yy:02d}",
        "total": len(items),
        "total_rec_qty1": tot_rq1,
        "total_rec_qty2": tot_rq2,
        "total_rec_cost": round(tot_rc, 2),
        "total_ret_qty1": tot_rt1,
        "total_ret_qty2": tot_rt2,
        "total_ret_cost": round(tot_tc, 2),
        "total_net_cost": tot_net,
        "total_mtd_qty1": tot_rq1 - tot_rt1,
        "total_mtd_qty2": tot_rq2 - tot_rt2,
        "total_mtd_amount": tot_net,
        "items": items,
    }
