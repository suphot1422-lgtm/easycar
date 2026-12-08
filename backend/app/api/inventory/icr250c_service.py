"""
ICR250C Service Engine — รายงานวิเคราะห์อายุสินค้าคงคลัง (Stock Age Analysis)
AS/400 Blueprint: ISZLIB/INVSRC (ICR250C, ICR250, ICR251, ICR252, ICR250PT-ICR252PT)
"""
from datetime import date
from typing import Any, Dict, List, Optional, Tuple
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.api.inventory.inv_report_common import (
    as400_yymmdd_to_date,
    format_as400_date,
    load_inv_lookups,
    norm_pair_qty,
    parse_date_to_as400,
)
from app.utils.unit_conversion import effective_cvt


def get_icr250_options(db: Session) -> Dict[str, Any]:
    lk = load_inv_lookups(db)
    return {"companies": lk["companies"], "warehouses": lk["warehouses"]}


def _aging_n_bikim1(
    db: Session,
    company_code: Optional[str],
    as_of_dt: date,
    as_of_yymmdd: int,
    period_days: int,
    warehouse: Optional[str],
    bucket_filter: str,
    search: Optional[str],
    limit: int,
    offset: int,
) -> Dict[str, Any]:
    """ICR252 (LOT='N'): 2-bucket aging with quantities + cost (CT1+CT2) from BIKIM1."""
    conditions = [
        '(i."STSIM1" IS NULL OR TRIM(i."STSIM1") != \'I\')',
        '(COALESCE(i."QT1IM1",0)!=0 OR COALESCE(i."QT2IM1",0)!=0 OR COALESCE(i."CT1IM1",0)!=0 OR COALESCE(i."CT2IM1",0)!=0)',
        '(i."CDTIM1" IS NULL OR i."CDTIM1" = 0 OR i."CDTIM1" <= :as_of_int)',
    ]
    params: Dict[str, Any] = {"as_of_int": as_of_yymmdd}
    if company_code and company_code.strip() and company_code.strip() != "ALL":
        conditions.append('TRIM(i."CMPIM1") = :cmp')
        params["cmp"] = company_code.strip()
    if warehouse and warehouse.strip() and warehouse.strip() != "ALL":
        conditions.append('TRIM(i."WHSIM1") = :whs')
        params["whs"] = warehouse.strip()
    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        conditions.append("""
            (TRIM(COALESCE(i."ITNIM1", '')) ILIKE :s
             OR TRIM(COALESCE(p."TN1PM1", '')) ILIKE :s
             OR TRIM(COALESCE(p."EN1PM1", '')) ILIKE :s
             OR TRIM(COALESCE(i."SERIM1", '')) ILIKE :s
             OR TRIM(COALESCE(st."SNOSTY", '')) ILIKE :s
             OR TRIM(COALESCE(i."WHSIM1", '')) ILIKE :s)
        """)

    where_clause = " AND ".join(conditions)
    rows = db.execute(text(f"""
        SELECT
            TRIM(COALESCE(i."CMPIM1", '')) AS company_code,
            TRIM(COALESCE(i."ITNIM1", '')) AS item_code,
            COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), NULLIF(TRIM(p."EN1PM1"), ''), TRIM(i."ITNIM1"), '') AS item_name,
            COALESCE(NULLIF(TRIM(p."EN1PM1"), ''), NULLIF(TRIM(p."TN1PM1"), ''), TRIM(i."ITNIM1"), '') AS item_name_en,
            TRIM(COALESCE(i."COLIM1", '')) AS color_code,
            COALESCE(NULLIF(TRIM(ic."TNMCDE"), ''), TRIM(i."COLIM1"), '') AS color_name,
            COALESCE(NULLIF(TRIM(ic."ENMCDE"), ''), NULLIF(TRIM(ic."TNMCDE"), ''), TRIM(i."COLIM1"), '') AS color_name_en,
            TRIM(COALESCE(i."SERIM1", '')) AS frame_no,
            COALESCE(TRIM(st."SNOSTY"), '') AS engine_no,
            TRIM(COALESCE(i."WHSIM1", '')) AS warehouse,
            COALESCE(NULLIF(TRIM(w."TNMCDE"), ''), TRIM(i."WHSIM1"), '') AS warehouse_name,
            COALESCE(p."CVTPM1", 1) AS cvt_qty,
            COALESCE(NULLIF(TRIM(p."UT1PM1"), ''), 'คัน') AS unit,
            COALESCE(TRIM(p."UT2PM1"), '') AS unit2,
            COALESCE(i."QT1IM1", 0) AS qt1,
            COALESCE(i."QT2IM1", 0) AS qt2,
            (COALESCE(i."CT1IM1", 0) + COALESCE(i."CT2IM1", 0)) AS cost,
            COALESCE(i."CDTIM1", 0) AS cdt
        FROM iszdta."BIKIM1" i
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(i."ITNIM1") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKSTY" st ON COALESCE(TRIM(i."SERIM1"), '') != '' AND TRIM(i."SERIM1") = TRIM(st."SERSTY")
        LEFT JOIN iszdta."BIKCDE" ic ON TRIM(i."COLIM1") = TRIM(ic."CNOCDE") AND TRIM(ic."CIDCDE") = 'IC'
        LEFT JOIN iszdta."BIKCDE" w ON TRIM(i."WHSIM1") = TRIM(w."CNOCDE") AND TRIM(w."CIDCDE") = 'WH'
        WHERE {where_clause}
        ORDER BY TRIM(i."CMPIM1") ASC, TRIM(i."ITNIM1") ASC, TRIM(i."SERIM1") ASC, TRIM(i."WHSIM1") ASC
    """), params).mappings().fetchall()

    items: List[Dict[str, Any]] = []
    b1_q = b2_q = 0.0
    b1_c = b2_c = 0.0
    tot_q = tot_c = 0.0

    for r in rows:
        factor = effective_cvt(r["cvt_qty"])
        q1, q2 = norm_pair_qty(r["qt1"], r["qt2"], factor)
        cost = round(float(r["cost"] or 0), 2)
        rec_dt = as400_yymmdd_to_date(r["cdt"])
        age_days = max(0, (as_of_dt - rec_dt).days) if rec_dt else 0
        bucket = "B1" if age_days <= period_days else "B2"
        if bucket_filter in ("B1", "B2") and bucket != bucket_filter:
            continue

        b1q1 = float(q1) if bucket == "B1" else 0.0
        b1q2 = float(q2) if bucket == "B1" else 0.0
        b1cost = cost if bucket == "B1" else 0.0
        b2q1 = float(q1) if bucket == "B2" else 0.0
        b2q2 = float(q2) if bucket == "B2" else 0.0
        b2cost = cost if bucket == "B2" else 0.0

        b1_q += b1q1
        b1_c += b1cost
        b2_q += b2q1
        b2_c += b2cost
        tot_q += q1
        tot_c += cost

        items.append({
            "company_code": r["company_code"],
            "item_code": r["item_code"],
            "item_name": r["item_name"],
            "item_name_en": r["item_name_en"],
            "color_code": r["color_code"],
            "color_name": r["color_name"],
            "color_name_en": r["color_name_en"],
            "frame_no": r["frame_no"],
            "engine_no": r["engine_no"],
            "style_name": "",
            "warehouse": r["warehouse"],
            "warehouse_name": r["warehouse_name"],
            "lot_no": 0,
            "cvt_qty": float(factor),
            "unit": r["unit"],
            "unit2": r["unit2"],
            "rec_date": format_as400_date(r["cdt"]),
            "age_days": age_days,
            "bucket": bucket,
            "b1_qty1": b1q1, "b1_qty2": b1q2, "b1_cost": b1cost,
            "b2_qty1": b2q1, "b2_qty2": b2q2, "b2_cost": b2cost,
            "b3_qty1": 0.0, "b3_qty2": 0.0, "b3_cost": 0.0,
            "b4_qty1": 0.0, "b4_qty2": 0.0, "b4_cost": 0.0,
            "total_qty1": float(q1),
            "total_qty2": float(q2),
            "total_cost": cost,
        })

    return {
        "lot": "N",
        "stock_mode": "1",
        "as_of_date": format_as400_date(as_of_yymmdd),
        "period_days": period_days,
        "total": len(items),
        "total_qty": tot_q,
        "total_cost": round(tot_c, 2),
        "buckets_summary": {
            "b1_qty": b1_q, "b1_cost": round(b1_c, 2),
            "b2_qty": b2_q, "b2_cost": round(b2_c, 2),
            "b3_qty": 0.0, "b3_cost": 0.0,
            "b4_qty": 0.0, "b4_cost": 0.0,
        },
        "items": items[offset: offset + limit],
    }


def _aging_y_bikim3(
    db: Session,
    company_code: Optional[str],
    as_of_dt: date,
    as_of_yymmdd: int,
    period_days: int,
    stock_mode: str,
    warehouse: Optional[str],
    bucket_filter: str,
    search: Optional[str],
    limit: int,
    offset: int,
) -> Dict[str, Any]:
    """ICR250/ICR251 (LOT='Y'): 4-bucket aging from BIKIM3."""
    conditions = [
        '(i."STSIM3" IS NULL OR TRIM(i."STSIM3") != \'I\')',
        'COALESCE(i."CDTIM3", 0) > 0',
        'i."CDTIM3" <= :as_of_int',
    ]
    params: Dict[str, Any] = {"as_of_int": as_of_yymmdd}
    if company_code and company_code.strip() and company_code.strip() != "ALL":
        conditions.append('TRIM(i."CMPIM3") = :cmp')
        params["cmp"] = company_code.strip()
    if warehouse and warehouse.strip() and warehouse.strip() != "ALL":
        conditions.append('TRIM(i."WHSIM3") = :whs')
        params["whs"] = warehouse.strip()
    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        conditions.append("""
            (TRIM(COALESCE(i."ITNIM3", '')) ILIKE :s
             OR TRIM(COALESCE(p."TN1PM1", '')) ILIKE :s
             OR TRIM(COALESCE(i."SERIM3", '')) ILIKE :s
             OR TRIM(COALESCE(i."WHSIM3", '')) ILIKE :s)
        """)

    where_clause = " AND ".join(conditions)
    rows = db.execute(text(f"""
        SELECT
            TRIM(COALESCE(i."CMPIM3", '')) AS company_code,
            TRIM(COALESCE(i."ITNIM3", '')) AS item_code,
            COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), NULLIF(TRIM(p."EN1PM1"), ''), TRIM(i."ITNIM3"), '') AS item_name,
            COALESCE(NULLIF(TRIM(p."EN1PM1"), ''), NULLIF(TRIM(p."TN1PM1"), ''), TRIM(i."ITNIM3"), '') AS item_name_en,
            TRIM(COALESCE(i."COLIM3", '')) AS color_code,
            COALESCE(NULLIF(TRIM(ic."TNMCDE"), ''), TRIM(i."COLIM3"), '') AS color_name,
            COALESCE(NULLIF(TRIM(ic."ENMCDE"), ''), NULLIF(TRIM(ic."TNMCDE"), ''), TRIM(i."COLIM3"), '') AS color_name_en,
            TRIM(COALESCE(i."SERIM3", '')) AS frame_no,
            COALESCE(TRIM(st."SNOSTY"), '') AS engine_no,
            COALESCE(TRIM(st."TATSTY"), '') AS style_name,
            TRIM(COALESCE(i."WHSIM3", '')) AS warehouse,
            COALESCE(NULLIF(TRIM(w."TNMCDE"), ''), TRIM(i."WHSIM3"), '') AS warehouse_name,
            COALESCE(i."LOTIM3", 0) AS lot_no,
            COALESCE(p."CVTPM1", 1) AS cvt_qty,
            COALESCE(NULLIF(TRIM(p."UT1PM1"), ''), 'คัน') AS unit,
            COALESCE(TRIM(p."UT2PM1"), '') AS unit2,
            COALESCE(i."QT1IM3", 0) AS qt1,
            COALESCE(i."QT2IM3", 0) AS qt2,
            (COALESCE(i."CT1IM3", 0) + COALESCE(i."CT2IM3", 0)) AS cost,
            COALESCE(i."CDTIM3", 0) AS cdt
        FROM iszdta."BIKIM3" i
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(i."ITNIM3") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKSTY" st ON COALESCE(TRIM(i."SERIM3"), '') != '' AND TRIM(i."SERIM3") = TRIM(st."SERSTY")
        LEFT JOIN iszdta."BIKCDE" ic ON TRIM(i."COLIM3") = TRIM(ic."CNOCDE") AND TRIM(ic."CIDCDE") = 'IC'
        LEFT JOIN iszdta."BIKCDE" w ON TRIM(i."WHSIM3") = TRIM(w."CNOCDE") AND TRIM(w."CIDCDE") = 'WH'
        WHERE {where_clause}
        ORDER BY TRIM(i."SERIM3"), TRIM(i."ITNIM3"), TRIM(i."WHSIM3"), i."LOTIM3"
    """), params).mappings().fetchall()

    grouped: Dict[Tuple[Any, ...], Dict[str, Any]] = {}
    for r in rows:
        factor = effective_cvt(r["cvt_qty"])
        q1, q2 = norm_pair_qty(r["qt1"], r["qt2"], factor)
        cost = round(float(r["cost"] or 0), 2)
        rec_dt = as400_yymmdd_to_date(r["cdt"])
        age_days = max(1, (as_of_dt - rec_dt).days + 1) if rec_dt else 1
        if age_days <= period_days:
            bkt = "B1"
        elif age_days <= period_days * 2:
            bkt = "B2"
        elif age_days <= period_days * 3:
            bkt = "B3"
        else:
            bkt = "B4"
        if bucket_filter in ("B1", "B2", "B3", "B4") and bkt != bucket_filter:
            continue

        if stock_mode == "1":
            gk: Tuple[Any, ...] = (r["company_code"], r["frame_no"], r["item_code"], r["color_code"])
        else:
            gk = (r["company_code"], r["frame_no"], r["item_code"], r["color_code"], r["warehouse"], int(r["lot_no"] or 0))

        if gk not in grouped:
            grouped[gk] = {
                "company_code": r["company_code"],
                "item_code": r["item_code"],
                "item_name": r["item_name"],
                "item_name_en": r["item_name_en"],
                "color_code": r["color_code"],
                "color_name": r["color_name"],
                "color_name_en": r["color_name_en"],
                "frame_no": r["frame_no"],
                "engine_no": r["engine_no"],
                "style_name": r["style_name"],
                "warehouse": "" if stock_mode == "1" else r["warehouse"],
                "warehouse_name": "" if stock_mode == "1" else r["warehouse_name"],
                "lot_no": 0 if stock_mode == "1" else int(r["lot_no"] or 0),
                "cvt_qty": float(factor),
                "unit": r["unit"],
                "unit2": r["unit2"],
                "rec_date": "" if stock_mode == "1" else format_as400_date(r["cdt"]),
                "age_days": age_days,
                "bucket": bkt,
                "b1_qty1": 0.0, "b1_qty2": 0.0, "b1_cost": 0.0,
                "b2_qty1": 0.0, "b2_qty2": 0.0, "b2_cost": 0.0,
                "b3_qty1": 0.0, "b3_qty2": 0.0, "b3_cost": 0.0,
                "b4_qty1": 0.0, "b4_qty2": 0.0, "b4_cost": 0.0,
                "total_qty1": 0.0, "total_qty2": 0.0, "total_cost": 0.0,
            }
        g = grouped[gk]
        k = bkt.lower()
        g[f"{k}_qty1"] += float(q1)
        g[f"{k}_qty2"] += float(q2)
        g[f"{k}_cost"] = round(g[f"{k}_cost"] + cost, 2)
        g["total_qty1"] += float(q1)
        g["total_qty2"] += float(q2)
        g["total_cost"] = round(g["total_cost"] + cost, 2)

    items = list(grouped.values())
    bsum = {
        "b1_qty": sum(x["b1_qty1"] for x in items), "b1_cost": round(sum(x["b1_cost"] for x in items), 2),
        "b2_qty": sum(x["b2_qty1"] for x in items), "b2_cost": round(sum(x["b2_cost"] for x in items), 2),
        "b3_qty": sum(x["b3_qty1"] for x in items), "b3_cost": round(sum(x["b3_cost"] for x in items), 2),
        "b4_qty": sum(x["b4_qty1"] for x in items), "b4_cost": round(sum(x["b4_cost"] for x in items), 2),
    }
    return {
        "lot": "Y",
        "stock_mode": stock_mode,
        "as_of_date": format_as400_date(as_of_yymmdd),
        "period_days": period_days,
        "total": len(items),
        "total_qty": sum(x["total_qty1"] for x in items),
        "total_cost": round(sum(x["total_cost"] for x in items), 2),
        "buckets_summary": bsum,
        "items": items[offset: offset + limit],
    }


def list_icr250_inventory_aging(
    db: Session,
    company_code: Optional[str] = "99",
    as_of_date: Optional[str] = None,
    period_days: int = 30,
    lot: str = "N",
    stock_mode: str = "1",
    warehouse: Optional[str] = None,
    bucket_filter: Optional[str] = "ALL",
    search: Optional[str] = None,
    limit: int = 1000,
    offset: int = 0,
) -> Dict[str, Any]:
    today = date.today()
    as_of_int = parse_date_to_as400(as_of_date) or int(today.strftime("%y%m%d"))
    as_of_dt = as400_yymmdd_to_date(as_of_int) or today
    eff_lot = "Y" if (lot or "").strip().upper() == "Y" else "N"
    eff_mode = "2" if (stock_mode or "1").strip() == "2" else "1"
    eff_bkt = (bucket_filter or "ALL").strip().upper()

    if eff_lot == "Y":
        return _aging_y_bikim3(
            db, company_code, as_of_dt, as_of_int, period_days, eff_mode, warehouse, eff_bkt, search, limit, offset
        )
    return _aging_n_bikim1(
        db, company_code, as_of_dt, as_of_int, period_days, warehouse, eff_bkt, search, limit, offset
    )
