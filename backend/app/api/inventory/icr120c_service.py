"""
ICR120C Service Engine — รายงานเปรียบเทียบแฟ้มต่างๆในระบบสินค้า (Day End Cross Check Stock)
AS/400 Blueprint: ISZLIB/DAYSRC (ICR120C, ICR120, ICR121, ICR122, ICR123, ICR120S, ICR120PT-123PT)
Cross-check pairs:
  1: BIKIM2 (Movement) vs BIKIM1 (On-Hand Master)   [ICR120]
  2: BIKIM4 (Lot Movement) vs BIKIM3 (Lot Master)   [ICR121]
  3: BIKIM3 (Lot Master) vs BIKIM1 (On-Hand Master) [ICR122]
  4: BIKIM4 (Lot Movement) vs BIKIM2 (Movement)     [ICR123]
"""
from typing import Any, Dict, List, Optional, Tuple
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.utils.unit_conversion import effective_cvt, from_minor_qty, to_minor_qty

CHECK_META: Dict[str, Dict[str, str]] = {
    "1": {
        "name": "คงเหลือหลัก เทียบ เคลื่อนไหวหลัก",
        "left_label": "เคลื่อนไหวหลัก",
        "right_label": "คงเหลือหลัก",
    },
    "2": {
        "name": "คงเหลือล็อต เทียบ เคลื่อนไหวล็อต",
        "left_label": "เคลื่อนไหวล็อต",
        "right_label": "คงเหลือล็อต",
    },
    "3": {
        "name": "คงเหลือหลัก เทียบ คงเหลือล็อต",
        "left_label": "คงเหลือล็อต",
        "right_label": "คงเหลือหลัก",
    },
    "4": {
        "name": "เคลื่อนไหวหลัก เทียบ เคลื่อนไหวล็อต",
        "left_label": "เคลื่อนไหวล็อต",
        "right_label": "เคลื่อนไหวหลัก",
    },
}


def _ebcdic_sort_key(code: str) -> tuple:
    c = (code or "").strip()
    return (1 if c[:1].isdigit() else 0, c)


def _norm_pair_qty(q1: Any, q2: Any, factor: int) -> Tuple[int, int]:
    iq1 = int(round(float(q1 or 0)))
    iq2 = int(round(float(q2 or 0)))
    if factor <= 1:
        return iq1, iq2
    return from_minor_qty(to_minor_qty(iq1, iq2, factor), factor, allow_negative=True)


def get_icr120_options(db: Session) -> Dict[str, Any]:
    """Load companies (CM), warehouses (WH), and 4+ALL cross-check types."""
    rows = db.execute(text("""
        SELECT TRIM("CIDCDE") AS cid,
               TRIM("CNOCDE") AS cno,
               COALESCE(TRIM("TNMCDE"), '') AS tnm,
               COALESCE(TRIM("ENMCDE"), '') AS enm
        FROM iszdta."BIKCDE"
        WHERE ("STSCDE" IS NULL OR TRIM("STSCDE") != 'I')
          AND "CNOCDE" IS NOT NULL
          AND TRIM("CNOCDE") != ''
          AND TRIM("CIDCDE") IN ('CM', 'WH')
    """)).mappings().fetchall()

    companies: List[Dict[str, str]] = []
    warehouses: List[Dict[str, str]] = []
    for r in rows:
        cid = r["cid"] or ""
        cno = r["cno"] or ""
        tnm = r["tnm"] or cno
        enm = r["enm"] or tnm
        if cid == "CM":
            companies.append({"code": cno, "name": tnm, "name_en": enm})
        elif cid == "WH":
            warehouses.append({"code": cno, "name": tnm, "name_en": enm})

    companies.sort(key=lambda x: _ebcdic_sort_key(x["code"]))
    warehouses.sort(key=lambda x: _ebcdic_sort_key(x["code"]))

    check_types = [
        {"code": "1", "name": CHECK_META["1"]["name"]},
        {"code": "2", "name": CHECK_META["2"]["name"]},
        {"code": "3", "name": CHECK_META["3"]["name"]},
        {"code": "4", "name": CHECK_META["4"]["name"]},
        {"code": "ALL", "name": "เปรียบเทียบทั้งหมด (ทั้ง 4 คู่แฟ้ม)"},
    ]
    return {"companies": companies, "warehouses": warehouses, "check_types": check_types}


def _mov_agg_cte(alias: str, table: str, suffix: str, whs_col: str) -> str:
    """Build exact AS/400 movement aggregation CTE for BIKIM2 (IM2) or BIKIM4 (IM4)."""
    mov = f'TRIM(COALESCE("MOV{suffix}", \'\'))'
    sts = f'("STS{suffix}" IS NULL OR TRIM("STS{suffix}") != \'I\')'
    q1 = f'COALESCE("QT1{suffix}", 0)'
    q2 = f'COALESCE("QT2{suffix}", 0)'
    ct = f'(COALESCE("CT1{suffix}", 0) + COALESCE("CT2{suffix}", 0))'
    is_out = f'(LEFT({mov}, 1) = \'2\' OR {mov} IN (\'01\', \'03\'))'
    is_in = f'(LEFT({mov}, 1) = \'1\' OR {mov} IN (\'00\', \'02\', \'04\'))'
    return f"""
        {alias} AS (
            SELECT
                COALESCE(TRIM("CMP{suffix}"), '') AS cmp,
                COALESCE(TRIM("ITN{suffix}"), '') AS itn,
                COALESCE(TRIM("COL{suffix}"), '') AS col,
                COALESCE(TRIM("SER{suffix}"), '') AS ser,
                COALESCE(TRIM("{whs_col}"), '') AS whs,
                SUM(CASE WHEN {is_out} THEN -{q1} WHEN {is_in} THEN {q1} ELSE 0 END) AS q1,
                SUM(CASE WHEN {is_out} THEN -{q2} WHEN {is_in} THEN {q2} ELSE 0 END) AS q2,
                SUM(CASE
                    WHEN {is_out} OR {mov} = '32' THEN -{ct}
                    WHEN {is_in} OR {mov} = '31' THEN {ct}
                    ELSE 0
                END) AS cost
            FROM iszdta."{table}"
            WHERE {sts}
            GROUP BY 1, 2, 3, 4, 5
        )
    """


def _master_agg_cte(alias: str, table: str, suffix: str) -> str:
    """Build exact 5-key aggregation CTE for BIKIM1 (IM1) or BIKIM3 (IM3)."""
    sts = f'("STS{suffix}" IS NULL OR TRIM("STS{suffix}") != \'I\')'
    return f"""
        {alias} AS (
            SELECT
                COALESCE(TRIM("CMP{suffix}"), '') AS cmp,
                COALESCE(TRIM("ITN{suffix}"), '') AS itn,
                COALESCE(TRIM("COL{suffix}"), '') AS col,
                COALESCE(TRIM("SER{suffix}"), '') AS ser,
                COALESCE(TRIM("WHS{suffix}"), '') AS whs,
                SUM(COALESCE("QT1{suffix}", 0)) AS q1,
                SUM(COALESCE("QT2{suffix}", 0)) AS q2,
                SUM(COALESCE("CT1{suffix}", 0) + COALESCE("CT2{suffix}", 0)) AS cost
            FROM iszdta."{table}"
            WHERE {sts}
            GROUP BY 1, 2, 3, 4, 5
        )
    """


def _run_single_check(
    db: Session,
    check_code: str,
    company_code: Optional[str],
    warehouse: Optional[str],
    search: Optional[str],
) -> List[Dict[str, Any]]:
    """Run one AS/400 cross-check pair (1=IM2->IM1, 2=IM4->IM3, 3=IM3->IM1, 4=IM4->IM2)."""
    if check_code == "1":
        cte_a = _mov_agg_cte("left_tbl", "BIKIM2", "IM2", "FWHIM2")
        cte_b = _master_agg_cte("right_tbl", "BIKIM1", "IM1")
    elif check_code == "2":
        cte_a = _mov_agg_cte("left_tbl", "BIKIM4", "IM4", "FWHIM4")
        cte_b = _master_agg_cte("right_tbl", "BIKIM3", "IM3")
    elif check_code == "3":
        cte_a = _master_agg_cte("left_tbl", "BIKIM3", "IM3")
        cte_b = _master_agg_cte("right_tbl", "BIKIM1", "IM1")
    else:
        cte_a = _mov_agg_cte("left_tbl", "BIKIM4", "IM4", "FWHIM4")
        cte_b = _mov_agg_cte("right_tbl", "BIKIM2", "IM2", "FWHIM2")

    conditions = ["1=1"]
    params: Dict[str, Any] = {}
    if company_code and company_code.strip() and company_code.strip() != "ALL":
        conditions.append("a.cmp = :cmp")
        params["cmp"] = company_code.strip()
    if warehouse and warehouse.strip() and warehouse.strip() != "ALL":
        conditions.append("a.whs = :whs")
        params["whs"] = warehouse.strip()
    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        conditions.append("""
            (a.itn ILIKE :s
             OR COALESCE(TRIM(p."TN1PM1"), '') ILIKE :s
             OR COALESCE(TRIM(p."EN1PM1"), '') ILIKE :s
             OR a.ser ILIKE :s
             OR a.whs ILIKE :s
             OR COALESCE(TRIM(ic."TNMCDE"), '') ILIKE :s)
        """)

    where_clause = " AND ".join(conditions)
    sql = text(f"""
        WITH {cte_a}, {cte_b}
        SELECT
            a.cmp AS company_code,
            a.itn AS item_code,
            COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), NULLIF(TRIM(p."EN1PM1"), ''), a.itn) AS item_name,
            COALESCE(NULLIF(TRIM(p."EN1PM1"), ''), NULLIF(TRIM(p."TN1PM1"), ''), a.itn) AS item_name_en,
            a.col AS color_code,
            COALESCE(NULLIF(TRIM(ic."TNMCDE"), ''), a.col, '') AS color_name,
            COALESCE(NULLIF(TRIM(ic."ENMCDE"), ''), NULLIF(TRIM(ic."TNMCDE"), ''), a.col, '') AS color_name_en,
            a.ser AS frame_no,
            a.whs AS warehouse,
            COALESCE(NULLIF(TRIM(w."TNMCDE"), ''), a.whs, '') AS warehouse_name,
            COALESCE(p."CVTPM1", 1) AS cvt_qty,
            COALESCE(NULLIF(TRIM(p."UT1PM1"), ''), 'คัน') AS unit1,
            COALESCE(TRIM(p."UT2PM1"), '') AS unit2,
            COALESCE(NULLIF(TRIM(p."UE1PM1"), ''), 'UNIT') AS unit1_en,
            COALESCE(TRIM(p."UE2PM1"), '') AS unit2_en,
            COALESCE(a.q1, 0) AS left_q1,
            COALESCE(a.q2, 0) AS left_q2,
            COALESCE(a.cost, 0) AS left_cost,
            COALESCE(b.q1, 0) AS right_q1,
            COALESCE(b.q2, 0) AS right_q2,
            COALESCE(b.cost, 0) AS right_cost
        FROM left_tbl a
        LEFT JOIN right_tbl b
          ON a.cmp = b.cmp AND a.itn = b.itn AND a.col = b.col AND a.ser = b.ser AND a.whs = b.whs
        LEFT JOIN iszdta."BIKPM1" p ON a.itn = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKCDE" ic ON a.col = TRIM(ic."CNOCDE") AND TRIM(ic."CIDCDE") = 'IC'
        LEFT JOIN iszdta."BIKCDE" w ON a.whs = TRIM(w."CNOCDE") AND TRIM(w."CIDCDE") = 'WH'
        WHERE {where_clause}
    """)

    meta = CHECK_META[check_code]
    results: List[Dict[str, Any]] = []
    for r in db.execute(sql, params).mappings().fetchall():
        factor = effective_cvt(r["cvt_qty"])
        lq1, lq2 = _norm_pair_qty(r["left_q1"], r["left_q2"], factor)
        rq1, rq2 = _norm_pair_qty(r["right_q1"], r["right_q2"], factor)
        lcost = round(float(r["left_cost"] or 0), 2)
        rcost = round(float(r["right_cost"] or 0), 2)

        is_var = (lq1 != rq1) or (lq2 != rq2) or (abs(lcost - rcost) >= 0.01)
        diff_q1 = rq1 - lq1
        diff_q2 = rq2 - lq2
        diff_cost = round(rcost - lcost, 2)

        results.append({
            "check_type": check_code,
            "check_label": meta["name"],
            "left_label": meta["left_label"],
            "right_label": meta["right_label"],
            "company_code": r["company_code"],
            "item_code": r["item_code"],
            "item_name": r["item_name"],
            "item_name_en": r["item_name_en"],
            "color_code": r["color_code"],
            "color_name": r["color_name"],
            "color_name_en": r["color_name_en"],
            "frame_no": r["frame_no"],
            "warehouse": r["warehouse"],
            "warehouse_name": r["warehouse_name"],
            "cvt_qty": float(factor),
            "unit1": r["unit1"],
            "unit2": r["unit2"],
            "unit1_en": r["unit1_en"],
            "unit2_en": r["unit2_en"],
            "left_qty1": float(lq1),
            "left_qty2": float(lq2),
            "left_cost": lcost,
            "right_qty1": float(rq1),
            "right_qty2": float(rq2),
            "right_cost": rcost,
            "diff_qty1": float(diff_q1),
            "diff_qty2": float(diff_q2),
            "diff_cost": diff_cost,
            "audit_status": "VARIANCE" if is_var else "BALANCED",
            "flag": "***" if is_var else "",
            "master_qty": float(rq1),
            "master_cost": rcost,
            "movement_qty": float(lq1),
            "movement_cost": lcost,
            "diff_qty": float(diff_q1),
        })
    return results


def list_icr120_cross_file_comparison(
    db: Session,
    company_code: Optional[str] = "99",
    branch_code: Optional[str] = None,
    check_type: Optional[str] = "1",
    warehouse: Optional[str] = None,
    status_filter: Optional[str] = "ALL",
    search: Optional[str] = None,
    limit: int = 500,
    offset: int = 0,
) -> Dict[str, Any]:
    """Run one or all 4 AS/400 cross-file balance checks (ICR120-ICR123)."""
    ct = (check_type or "").strip().upper()
    if ct in ("", "ALL"):
        codes = ["1", "2", "3", "4"]
        eff_type = "ALL"
    elif ct in ("1", "2", "3", "4"):
        codes = [ct]
        eff_type = ct
    else:
        codes = ["1"]
        eff_type = "1"

    all_rows: List[Dict[str, Any]] = []
    for c in codes:
        all_rows.extend(_run_single_check(db, c, company_code, warehouse, search))

    st_filter = (status_filter or "ALL").strip().upper()
    if st_filter == "VARIANCE":
        filtered = [x for x in all_rows if x["audit_status"] == "VARIANCE"]
    elif st_filter == "BALANCED":
        filtered = [x for x in all_rows if x["audit_status"] == "BALANCED"]
    else:
        filtered = all_rows

    filtered.sort(key=lambda x: (
        0 if x["audit_status"] == "VARIANCE" else 1,
        x["check_type"],
        x["item_code"],
        x["frame_no"],
        x["warehouse"],
    ))

    total = len(filtered)
    variance_count = sum(1 for x in filtered if x["audit_status"] == "VARIANCE")
    balanced_count = total - variance_count
    total_master_qty = sum(x["master_qty"] for x in filtered)
    total_movement_qty = sum(x["movement_qty"] for x in filtered)
    total_diff_qty = sum(x["diff_qty"] for x in filtered)
    total_master_cost = round(sum(x["master_cost"] for x in filtered), 2)
    total_movement_cost = round(sum(x["movement_cost"] for x in filtered), 2)
    total_diff_cost = round(sum(x["diff_cost"] for x in filtered), 2)

    paged = filtered[offset: offset + limit]
    return {
        "check_type": eff_type,
        "total": total,
        "variance_count": variance_count,
        "balanced_count": balanced_count,
        "total_master_qty": total_master_qty,
        "total_movement_qty": total_movement_qty,
        "total_diff_qty": total_diff_qty,
        "total_master_cost": total_master_cost,
        "total_movement_cost": total_movement_cost,
        "total_diff_cost": total_diff_cost,
        "items": paged,
    }
