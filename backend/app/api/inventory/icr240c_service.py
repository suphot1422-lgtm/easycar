"""
ICR240C Service Engine — รายงานเบิกวัตถุดิบ/ตัวถัง (MTD/YTD Warehouse Transfer & Raw Material Usage)
AS/400 Blueprint: ISZLIB/INVSRC (ICR240C, ICR240, ICR241, ICP110)
"""
from typing import Any, Dict, List, Optional, Tuple
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.api.inventory.inv_report_common import (
    load_inv_lookups,
    norm_pair_qty,
    parse_mmyy,
)
from app.utils.unit_conversion import effective_cvt, to_minor_qty


def get_icr240_options(db: Session) -> Dict[str, Any]:
    lk = load_inv_lookups(db)
    return {
        "companies": lk["companies"],
        "branches": lk["branches"],
        "warehouses": lk["warehouses"],
        "select_types": [
            {"code": "1", "name": "1 — โอนย้ายสินค้าระหว่างคลัง (รายเดือน / สะสม YTD)"},
            {"code": "2", "name": "2 — เบิกใช้วัตถุดิบตามเลขตัวถัง"},
        ],
    }


def _build_wh_transfer_report(
    db: Session,
    company_code: Optional[str],
    branch_code: Optional[str],
    month_year: Optional[str],
    from_wh_from: Optional[str],
    from_wh_to: Optional[str],
    to_wh_from: Optional[str],
    to_wh_to: Optional[str],
    search: Optional[str],
    limit: int,
    offset: int,
) -> Dict[str, Any]:
    """ICR241: MTD & YTD Warehouse Transfer (BIKTR1 with live fallback from BIKIM2 DCD='221', MOV='01')."""
    mm, yy = parse_mmyy(month_year)
    data_source = "BIKTR1"
    tr1_cnt = db.execute(text('SELECT COUNT(*) FROM iszdta."BIKTR1"')).scalar() or 0

    conditions = ['(m."STSIM2" IS NULL OR TRIM(m."STSIM2") != \'I\')', "TRIM(m.\"DCDIM2\") = '221'", "TRIM(m.\"MOVIM2\") = '01'"]
    params: Dict[str, Any] = {}
    if company_code and company_code.strip() and company_code.strip() != "ALL":
        conditions.append('TRIM(m."CMPIM2") = :cmp')
        params["cmp"] = company_code.strip()
    if branch_code and branch_code.strip() and branch_code.strip() != "ALL":
        conditions.append('TRIM(m."BRNIM2") = :brn')
        params["brn"] = branch_code.strip()

    fwh1, fwh2 = (from_wh_from or "").strip(), (from_wh_to or "").strip()
    twh1, twh2 = (to_wh_from or "").strip(), (to_wh_to or "").strip()
    if fwh1 and fwh1 != "ALL":
        conditions.append('TRIM(m."FWHIM2") >= :fwh1')
        params["fwh1"] = fwh1
    if fwh2 and fwh2 != "ALL":
        conditions.append('TRIM(m."FWHIM2") <= :fwh2')
        params["fwh2"] = fwh2
    if twh1 and twh1 != "ALL":
        conditions.append('TRIM(m."TWHIM2") >= :twh1')
        params["twh1"] = twh1
    if twh2 and twh2 != "ALL":
        conditions.append('TRIM(m."TWHIM2") <= :twh2')
        params["twh2"] = twh2
    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        conditions.append("""
            (TRIM(COALESCE(m."ITNIM2", '')) ILIKE :s
             OR TRIM(COALESCE(p."TN1PM1", '')) ILIKE :s
             OR TRIM(COALESCE(p."EN1PM1", '')) ILIKE :s
             OR TRIM(COALESCE(m."FWHIM2", '')) ILIKE :s
             OR TRIM(COALESCE(m."TWHIM2", '')) ILIKE :s)
        """)

    where_clause = " AND ".join(conditions)
    if tr1_cnt == 0:
        data_source = "LIVE_MOVEMENT"
        sql = text(f"""
            SELECT
                TRIM(COALESCE(m."CMPIM2", '')) AS company_code,
                TRIM(COALESCE(m."BRNIM2", '')) AS branch_code,
                TRIM(COALESCE(m."FWHIM2", '')) AS from_wh,
                COALESCE(NULLIF(TRIM(fw."TNMCDE"), ''), TRIM(m."FWHIM2"), '') AS from_wh_name,
                TRIM(COALESCE(m."TWHIM2", '')) AS to_wh,
                COALESCE(NULLIF(TRIM(tw."TNMCDE"), ''), TRIM(m."TWHIM2"), '') AS to_wh_name,
                TRIM(COALESCE(m."ITNIM2", '')) AS item_code,
                COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), NULLIF(TRIM(p."EN1PM1"), ''), TRIM(m."ITNIM2"), '') AS item_name,
                COALESCE(NULLIF(TRIM(p."EN1PM1"), ''), NULLIF(TRIM(p."TN1PM1"), ''), TRIM(m."ITNIM2"), '') AS item_name_en,
                COALESCE(p."CVTPM1", 1) AS cvt_qty,
                COALESCE(NULLIF(TRIM(p."UT1PM1"), ''), 'คัน') AS unit,
                COALESCE(TRIM(p."UT2PM1"), '') AS unit2,
                m."IDTIM2" AS idt,
                COALESCE(m."QT1IM2", 0) AS qt1,
                COALESCE(m."QT2IM2", 0) AS qt2,
                (COALESCE(m."CT1IM2", 0) + COALESCE(m."CT2IM2", 0)) AS amt
            FROM iszdta."BIKIM2" m
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(m."ITNIM2") = TRIM(p."ITNPM1")
            LEFT JOIN iszdta."BIKCDE" fw ON TRIM(m."FWHIM2") = TRIM(fw."CNOCDE") AND TRIM(fw."CIDCDE") = 'WH'
            LEFT JOIN iszdta."BIKCDE" tw ON TRIM(m."TWHIM2") = TRIM(tw."CNOCDE") AND TRIM(tw."CIDCDE") = 'WH'
            WHERE {where_clause}
            ORDER BY TRIM(m."CMPIM2"), TRIM(m."BRNIM2"), TRIM(m."FWHIM2"), TRIM(m."TWHIM2"), TRIM(m."ITNIM2")
        """)
    else:
        sql = text('SELECT * FROM iszdta."BIKTR1" WHERE 1=0')

    rows = db.execute(sql, params).mappings().fetchall()
    if mm is not None and yy is not None:
        cur_mm, cur_yy = mm, yy
    elif rows:
        latest_idt = max(int(r["idt"] or 0) for r in rows)
        cur_yy = (latest_idt // 10000) % 100
        cur_mm = (latest_idt // 100) % 100
    else:
        cur_mm, cur_yy = 1, 26

    las_mm = 12 if cur_mm == 1 else cur_mm - 1
    las_m_yy = cur_yy - 1 if cur_mm == 1 else cur_yy
    las_y_yy = cur_yy - 1

    groups: Dict[Tuple[str, str, str, str, str], Dict[str, Any]] = {}
    for r in rows:
        idt = int(r["idt"] or 0)
        ryy, rmm = (idt // 10000) % 100, (idt // 100) % 100
        gk = (r["company_code"], r["branch_code"], r["from_wh"], r["to_wh"], r["item_code"])
        if gk not in groups:
            groups[gk] = {
                "company_code": r["company_code"],
                "branch_code": r["branch_code"],
                "from_wh": r["from_wh"],
                "from_wh_name": r["from_wh_name"],
                "to_wh": r["to_wh"],
                "to_wh_name": r["to_wh_name"],
                "item_code": r["item_code"],
                "item_name": r["item_name"],
                "item_name_en": r["item_name_en"],
                "cvt_qty": effective_cvt(r["cvt_qty"]),
                "unit": r["unit"],
                "unit2": r["unit2"],
                "cm_m": 0, "cm_a": 0.0,
                "lm_m": 0, "lm_a": 0.0,
                "cy_a": 0.0,
                "ly_m": 0, "ly_a": 0.0,
                "ly_ytd_a": 0.0,
            }
        g = groups[gk]
        minor = to_minor_qty(r["qt1"], r["qt2"], g["cvt_qty"])
        amt = float(r["amt"] or 0)
        if not month_year or (ryy == cur_yy and rmm == cur_mm):
            g["cm_m"] += minor
            g["cm_a"] += amt
        if month_year and ryy == las_m_yy and rmm == las_mm:
            g["lm_m"] += minor
            g["lm_a"] += amt
        if ryy == cur_yy and rmm <= cur_mm:
            g["cy_a"] += amt
        if month_year and ryy == las_y_yy and rmm == cur_mm:
            g["ly_m"] += minor
            g["ly_a"] += amt
        if ryy == las_y_yy and rmm <= las_mm:
            g["ly_ytd_a"] += amt

    items: List[Dict[str, Any]] = []
    tot_qty = tot_amt = tot_lm = tot_cy = tot_ly = 0.0

    for gk in sorted(groups.keys()):
        g = groups[gk]
        f = g["cvt_qty"]
        cq1, cq2 = norm_pair_qty(0, g["cm_m"], f) if f > 1 else (g["cm_m"], 0)
        lq1, lq2 = norm_pair_qty(0, g["lm_m"], f) if f > 1 else (g["lm_m"], 0)
        yq1, yq2 = norm_pair_qty(0, g["ly_m"], f) if f > 1 else (g["ly_m"], 0)
        ca = round(g["cm_a"], 2)
        la = round(g["lm_a"], 2)
        cya = round(g["cy_a"], 2)
        lya = round(g["ly_a"], 2)
        lyya = round(g["ly_ytd_a"], 2)
        if cq1 == 0 and cq2 == 0 and ca == 0 and cya == 0:
            continue

        mom_pct = round(((ca - la) / ca) * 100, 2) if ca != 0 else 0.0
        yoy_pct = round(((ca - lya) / ca) * 100, 2) if ca != 0 else 0.0

        tot_qty += cq1
        tot_amt += ca
        tot_lm += la
        tot_cy += cya
        tot_ly += lya

        items.append({
            "company_code": g["company_code"],
            "branch_code": g["branch_code"],
            "from_wh": g["from_wh"],
            "from_wh_name": g["from_wh_name"],
            "to_wh": g["to_wh"],
            "to_wh_name": g["to_wh_name"],
            "item_code": g["item_code"],
            "item_name": g["item_name"],
            "item_name_en": g["item_name_en"],
            "cvt_qty": float(f),
            "unit": g["unit"],
            "unit2": g["unit2"],
            "cur_qty1": float(cq1),
            "cur_qty2": float(cq2),
            "cur_amt": ca,
            "last_m_qty1": float(lq1),
            "last_m_qty2": float(lq2),
            "last_m_amt": la,
            "mom_pct": mom_pct,
            "cur_ytd_amt": cya,
            "last_y_qty1": float(yq1),
            "last_y_qty2": float(yq2),
            "last_y_amt": lya,
            "yoy_pct": yoy_pct,
            "last_y_ytd_amt": lyya,
            "frame_no": "",
            "style_name": "",
            "color_name": "",
            "qty1": float(cq1),
            "qty2": float(cq2),
            "total_amount": ca,
        })

    return {
        "select_type": "1",
        "data_source": data_source,
        "month_year": month_year or f"{cur_mm:02d}/{cur_yy:02d}",
        "total": len(items),
        "total_qty": tot_qty,
        "total_amount": round(tot_amt, 2),
        "total_last_month_amt": round(tot_lm, 2),
        "total_cur_ytd_amt": round(tot_cy, 2),
        "total_last_year_amt": round(tot_ly, 2),
        "items": items[offset: offset + limit],
    }


def _build_frame_usage_report(
    db: Session,
    company_code: Optional[str],
    branch_code: Optional[str],
    month_year: Optional[str],
    frame_from: Optional[str],
    frame_to: Optional[str],
    search: Optional[str],
    limit: int,
    offset: int,
) -> Dict[str, Any]:
    """ICR240: Raw Material Usage by Frame/Serial (BIKIS1 fallback to BIKIM2 DCD='213', MOV='23')."""
    mm, yy = parse_mmyy(month_year)
    conditions = ['(m."STSIM2" IS NULL OR TRIM(m."STSIM2") != \'I\')', "TRIM(m.\"DCDIM2\") = '213'", "TRIM(m.\"MOVIM2\") = '23'"]
    params: Dict[str, Any] = {}
    if company_code and company_code.strip() and company_code.strip() != "ALL":
        conditions.append('TRIM(m."CMPIM2") = :cmp')
        params["cmp"] = company_code.strip()
    if branch_code and branch_code.strip() and branch_code.strip() != "ALL":
        conditions.append('TRIM(m."BRNIM2") = :brn')
        params["brn"] = branch_code.strip()
    if yy is not None:
        conditions.append('FLOOR(m."IDTIM2" / 10000) = :yy')
        params["yy"] = yy
    if frame_from and frame_from.strip():
        conditions.append('TRIM(m."SERIM2") >= :sf')
        params["sf"] = frame_from.strip()
    if frame_to and frame_to.strip():
        conditions.append('TRIM(m."SERIM2") <= :st')
        params["st"] = frame_to.strip()
    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        conditions.append("""
            (TRIM(COALESCE(m."SERIM2", '')) ILIKE :s
             OR TRIM(COALESCE(m."ITNIM2", '')) ILIKE :s
             OR TRIM(COALESCE(p."TN1PM1", '')) ILIKE :s)
        """)

    where_clause = " AND ".join(conditions)
    rows = db.execute(text(f"""
        SELECT
            TRIM(COALESCE(m."CMPIM2", '')) AS company_code,
            TRIM(COALESCE(m."BRNIM2", '')) AS branch_code,
            TRIM(COALESCE(m."SERIM2", '')) AS frame_no,
            COALESCE(TRIM(st."TATSTY"), '') AS style_name,
            TRIM(COALESCE(m."ITNIM2", '')) AS item_code,
            COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), NULLIF(TRIM(p."EN1PM1"), ''), TRIM(m."ITNIM2"), '') AS item_name,
            COALESCE(NULLIF(TRIM(p."EN1PM1"), ''), NULLIF(TRIM(p."TN1PM1"), ''), TRIM(m."ITNIM2"), '') AS item_name_en,
            TRIM(COALESCE(m."COLIM2", '')) AS color_code,
            COALESCE(NULLIF(TRIM(ic."TNMCDE"), ''), TRIM(m."COLIM2"), '') AS color_name,
            COALESCE(p."CVTPM1", 1) AS cvt_qty,
            COALESCE(NULLIF(TRIM(p."UT1PM1"), ''), 'ชิ้น') AS unit,
            COALESCE(TRIM(p."UT2PM1"), '') AS unit2,
            SUM(COALESCE(m."QT1IM2", 0)) AS qt1,
            SUM(COALESCE(m."QT2IM2", 0)) AS qt2,
            SUM(COALESCE(m."CT1IM2", 0) + COALESCE(m."CT2IM2", 0)) AS amt
        FROM iszdta."BIKIM2" m
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(m."ITNIM2") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKSTY" st ON COALESCE(TRIM(m."SERIM2"), '') != '' AND TRIM(m."SERIM2") = TRIM(st."SERSTY")
        LEFT JOIN iszdta."BIKCDE" ic ON TRIM(m."COLIM2") = TRIM(ic."CNOCDE") AND TRIM(ic."CIDCDE") = 'IC'
        WHERE {where_clause}
        GROUP BY 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12
        ORDER BY 1, 2, 3, 5
    """), params).mappings().fetchall()

    items: List[Dict[str, Any]] = []
    tot_qty = tot_amt = 0.0
    for r in rows:
        factor = effective_cvt(r["cvt_qty"])
        q1, q2 = norm_pair_qty(r["qt1"], r["qt2"], factor)
        amt = round(float(r["amt"] or 0), 2)
        tot_qty += q1
        tot_amt += amt
        items.append({
            "company_code": r["company_code"],
            "branch_code": r["branch_code"],
            "frame_no": r["frame_no"],
            "style_name": r["style_name"],
            "item_code": r["item_code"],
            "item_name": r["item_name"],
            "item_name_en": r["item_name_en"],
            "color_code": r["color_code"],
            "color_name": r["color_name"],
            "cvt_qty": float(factor),
            "unit": r["unit"],
            "unit2": r["unit2"],
            "qty1": float(q1),
            "qty2": float(q2),
            "total_amount": amt,
            "from_wh": "",
            "from_wh_name": "",
            "to_wh": "",
            "to_wh_name": "",
            "cur_qty1": float(q1),
            "cur_qty2": float(q2),
            "cur_amt": amt,
            "last_m_qty1": 0.0,
            "last_m_qty2": 0.0,
            "last_m_amt": 0.0,
            "mom_pct": 0.0,
            "cur_ytd_amt": amt,
            "last_y_qty1": 0.0,
            "last_y_qty2": 0.0,
            "last_y_amt": 0.0,
            "yoy_pct": 0.0,
            "last_y_ytd_amt": 0.0,
        })

    return {
        "select_type": "2",
        "data_source": "LIVE_MOVEMENT",
        "month_year": month_year or "",
        "total": len(items),
        "total_qty": tot_qty,
        "total_amount": round(tot_amt, 2),
        "total_last_month_amt": 0.0,
        "total_cur_ytd_amt": round(tot_amt, 2),
        "total_last_year_amt": 0.0,
        "items": items[offset: offset + limit],
    }


def list_icr240_material_by_job(
    db: Session,
    company_code: Optional[str] = "99",
    branch_code: Optional[str] = None,
    month_year: Optional[str] = None,
    select_type: str = "1",
    from_wh_from: Optional[str] = None,
    from_wh_to: Optional[str] = None,
    to_wh_from: Optional[str] = None,
    to_wh_to: Optional[str] = None,
    frame_from: Optional[str] = None,
    frame_to: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = 1000,
    offset: int = 0,
) -> Dict[str, Any]:
    if (select_type or "1").strip() == "2":
        return _build_frame_usage_report(
            db, company_code, branch_code, month_year, frame_from, frame_to, search, limit, offset
        )
    return _build_wh_transfer_report(
        db, company_code, branch_code, month_year, from_wh_from, from_wh_to, to_wh_from, to_wh_to, search, limit, offset
    )
