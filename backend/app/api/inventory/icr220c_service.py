"""
ICR220C Service Engine — รายงานสรุปการเคลื่อนไหวสินค้าประจำเดือน (Monthly Stock Movement Summary)
AS/400 Blueprint: ISZLIB/INVSRC (ICR220C, ICR220-ICR225, ICR220PT-ICR225PT)
"""
from typing import Any, Dict, List, Optional, Tuple
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.api.inventory.inv_report_common import (
    load_inv_lookups,
    mmyy_date_bounds,
    norm_pair_qty,
    parse_mmyy,
)
from app.utils.unit_conversion import effective_cvt, to_minor_qty


def get_icr220_options(db: Session) -> Dict[str, Any]:
    lk = load_inv_lookups(db)
    return {
        "companies": lk["companies"],
        "warehouses": lk["warehouses"],
        "select_types": [
            {"code": "1", "name": "1 — เรียงตามรหัสสินค้า"},
            {"code": "2", "name": "2 — เรียงตามคลังสินค้า"},
            {"code": "3", "name": "3 — เรียงตามเลขตัวถัง"},
        ],
    }


def _classify_mov(mov: str) -> str:
    m = (mov or "").strip()
    if m == "00":
        return "BF"
    if m.startswith("1") or m in ("02", "04", "31"):
        return "IN"
    return "OUT"


def list_icr220_monthly_movement(
    db: Session,
    company_code: Optional[str] = "99",
    period: Optional[str] = None,
    select_type: str = "2",
    lot: str = "N",
    item_code: Optional[str] = None,
    warehouse: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = 1000,
    offset: int = 0,
) -> Dict[str, Any]:
    """Monthly Stock Movement Summary (ICR220-ICR225) strictly from BIKIM2 / BIKIM4."""
    eff_lot = "Y" if (lot or "").strip().upper() == "Y" else "N"
    eff_sel = (select_type or "2").strip()
    if eff_sel not in ("1", "2", "3"):
        eff_sel = "2"

    t, sfx = ("BIKIM4", "IM4") if eff_lot == "Y" else ("BIKIM2", "IM2")
    conditions = [f'(m."STS{sfx}" IS NULL OR TRIM(m."STS{sfx}") != \'I\')']
    params: Dict[str, Any] = {}

    if company_code and company_code.strip() and company_code.strip() != "ALL":
        conditions.append(f'TRIM(m."CMP{sfx}") = :cmp')
        params["cmp"] = company_code.strip()

    mm, yy = parse_mmyy(period)
    if mm is not None and yy is not None:
        sdt, edt = mmyy_date_bounds(mm, yy)
        conditions.append(f'm."IDT{sfx}" BETWEEN :sdt AND :edt')
        params["sdt"] = sdt
        params["edt"] = edt

    if item_code and item_code.strip():
        conditions.append(f'TRIM(m."ITN{sfx}") ILIKE :itn')
        params["itn"] = f"%{item_code.strip()}%"
    if warehouse and warehouse.strip() and warehouse.strip() != "ALL":
        conditions.append(f'TRIM(m."FWH{sfx}") = :whs')
        params["whs"] = warehouse.strip()
    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        conditions.append(f"""
            (TRIM(COALESCE(m."ITN{sfx}", '')) ILIKE :s
             OR TRIM(COALESCE(p."TN1PM1", '')) ILIKE :s
             OR TRIM(COALESCE(p."EN1PM1", '')) ILIKE :s
             OR TRIM(COALESCE(m."SER{sfx}", '')) ILIKE :s
             OR TRIM(COALESCE(m."FWH{sfx}", '')) ILIKE :s)
        """)

    where_clause = " AND ".join(conditions)
    sql = text(f"""
        SELECT
            TRIM(COALESCE(m."CMP{sfx}", '')) AS company_code,
            TRIM(COALESCE(m."ITN{sfx}", '')) AS item_code,
            COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), NULLIF(TRIM(p."EN1PM1"), ''), TRIM(m."ITN{sfx}"), '') AS item_name,
            COALESCE(NULLIF(TRIM(p."EN1PM1"), ''), NULLIF(TRIM(p."TN1PM1"), ''), TRIM(m."ITN{sfx}"), '') AS item_name_en,
            TRIM(COALESCE(m."COL{sfx}", '')) AS color_code,
            COALESCE(NULLIF(TRIM(ic."TNMCDE"), ''), TRIM(m."COL{sfx}"), '') AS color_name,
            COALESCE(NULLIF(TRIM(ic."ENMCDE"), ''), NULLIF(TRIM(ic."TNMCDE"), ''), TRIM(m."COL{sfx}"), '') AS color_name_en,
            TRIM(COALESCE(m."SER{sfx}", '')) AS frame_no,
            COALESCE(TRIM(st."SNOSTY"), '') AS engine_no,
            COALESCE(TRIM(st."TATSTY"), '') AS style_name,
            TRIM(COALESCE(m."FWH{sfx}", '')) AS warehouse,
            COALESCE(NULLIF(TRIM(w."TNMCDE"), ''), TRIM(m."FWH{sfx}"), '') AS warehouse_name,
            TRIM(COALESCE(m."MOV{sfx}", '')) AS mov_type,
            COALESCE(NULLIF(TRIM(mv."TNMCDE"), ''), TRIM(m."MOV{sfx}"), '') AS mov_name,
            COALESCE(NULLIF(TRIM(mv."ENMCDE"), ''), NULLIF(TRIM(mv."TNMCDE"), ''), TRIM(m."MOV{sfx}"), '') AS mov_name_en,
            COALESCE(p."CVTPM1", 1) AS cvt_qty,
            COALESCE(NULLIF(TRIM(p."UT1PM1"), ''), 'คัน') AS unit,
            COALESCE(TRIM(p."UT2PM1"), '') AS unit2,
            COALESCE(NULLIF(TRIM(p."UE1PM1"), ''), 'UNIT') AS unit_en,
            COALESCE(TRIM(p."UE2PM1"), '') AS unit2_en,
            COALESCE(m."QT1{sfx}", 0) AS qt1,
            COALESCE(m."QT2{sfx}", 0) AS qt2,
            COALESCE(m."CT1{sfx}", 0) AS ct1,
            COALESCE(m."CT2{sfx}", 0) AS ct2
        FROM iszdta."{t}" m
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(m."ITN{sfx}") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKSTY" st ON COALESCE(TRIM(m."SER{sfx}"), '') != '' AND TRIM(m."SER{sfx}") = TRIM(st."SERSTY")
        LEFT JOIN iszdta."BIKCDE" ic ON TRIM(m."COL{sfx}") = TRIM(ic."CNOCDE") AND TRIM(ic."CIDCDE") = 'IC'
        LEFT JOIN iszdta."BIKCDE" w ON TRIM(m."FWH{sfx}") = TRIM(w."CNOCDE") AND TRIM(w."CIDCDE") = 'WH'
        LEFT JOIN iszdta."BIKCDE" mv ON TRIM(m."MOV{sfx}") = TRIM(mv."CNOCDE") AND TRIM(mv."CIDCDE") = 'MV'
        WHERE {where_clause}
        ORDER BY TRIM(m."CMP{sfx}") ASC, TRIM(m."FWH{sfx}") ASC, TRIM(m."ITN{sfx}") ASC, TRIM(m."MOV{sfx}") ASC, TRIM(m."SER{sfx}") ASC
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    groups: Dict[Tuple[str, ...], Dict[str, Any]] = {}

    for r in rows:
        if eff_sel == "1":
            gk = (r["company_code"], r["item_code"], r["color_code"])
        elif eff_sel == "3":
            gk = (r["company_code"], r["frame_no"], r["item_code"], r["color_code"])
        else:
            gk = (r["company_code"], r["warehouse"], r["item_code"], r["color_code"])

        if gk not in groups:
            groups[gk] = {
                "company_code": r["company_code"],
                "item_code": r["item_code"],
                "item_name": r["item_name"],
                "item_name_en": r["item_name_en"],
                "color_code": r["color_code"],
                "color_name": r["color_name"],
                "color_name_en": r["color_name_en"],
                "frame_no": r["frame_no"] if eff_sel == "3" else "",
                "style_name": r["style_name"] if eff_sel == "3" else "",
                "warehouse": r["warehouse"] if eff_sel == "2" else "",
                "warehouse_name": r["warehouse_name"] if eff_sel == "2" else "",
                "cvt_qty": effective_cvt(r["cvt_qty"]),
                "unit": r["unit"],
                "unit2": r["unit2"],
                "unit_en": r["unit_en"],
                "unit2_en": r["unit2_en"],
                "_bf_m": 0, "_bf_c": 0.0,
                "_in_m": 0, "_in_c": 0.0,
                "_out_m": 0, "_out_c": 0.0,
                "_mov_agg": {},
            }

        g = groups[gk]
        factor = g["cvt_qty"]
        mov = r["mov_type"]
        cls = _classify_mov(mov)
        q1_raw = 0 if mov in ("31", "32") else int(round(float(r["qt1"] or 0)))
        q2_raw = 0 if mov in ("31", "32") else int(round(float(r["qt2"] or 0)))
        minor = to_minor_qty(q1_raw, q2_raw, factor)
        cost = float(r["ct1"] or 0) + float(r["ct2"] or 0)

        if cls == "BF":
            g["_bf_m"] += minor
            g["_bf_c"] += cost
        elif cls == "IN":
            g["_in_m"] += minor
            g["_in_c"] += cost
        else:
            g["_out_m"] += minor
            g["_out_c"] += cost

        if cls != "BF":
            mk = (mov, r["frame_no"], r["warehouse"])
            if mk not in g["_mov_agg"]:
                g["_mov_agg"][mk] = {
                    "mov_type": mov,
                    "mov_name": r["mov_name"],
                    "mov_name_en": r["mov_name_en"],
                    "frame_no": r["frame_no"],
                    "engine_no": r["engine_no"],
                    "warehouse": r["warehouse"],
                    "sign": cls,
                    "_m": 0, "_c": 0.0,
                }
            g["_mov_agg"][mk]["_m"] += minor
            g["_mov_agg"][mk]["_c"] += cost

    items: List[Dict[str, Any]] = []
    gt_open_q = gt_in_q = gt_out_q = gt_bal_q = 0.0
    gt_open_c = gt_in_c = gt_out_c = gt_bal_c = 0.0

    for gk in sorted(groups.keys()):
        g = groups[gk]
        f = g["cvt_qty"]
        oq1, oq2 = norm_pair_qty(0, g["_bf_m"], f) if f > 1 else (g["_bf_m"], 0)
        iq1, iq2 = norm_pair_qty(0, g["_in_m"], f) if f > 1 else (g["_in_m"], 0)
        xq1, xq2 = norm_pair_qty(0, g["_out_m"], f) if f > 1 else (g["_out_m"], 0)
        net_m = g["_bf_m"] + g["_in_m"] - g["_out_m"]
        bq1, bq2 = norm_pair_qty(0, net_m, f) if f > 1 else (net_m, 0)

        oc = round(g["_bf_c"], 2)
        ic = round(g["_in_c"], 2)
        xc = round(g["_out_c"], 2)
        bc = round(oc + ic - xc, 2)

        movs = []
        for mk in sorted(g["_mov_agg"].keys()):
            mv = g["_mov_agg"][mk]
            mq1, mq2 = norm_pair_qty(0, mv["_m"], f) if f > 1 else (mv["_m"], 0)
            movs.append({
                "mov_type": mv["mov_type"],
                "mov_name": mv["mov_name"],
                "mov_name_en": mv["mov_name_en"],
                "frame_no": mv["frame_no"],
                "engine_no": mv["engine_no"],
                "warehouse": mv["warehouse"],
                "sign": mv["sign"],
                "qty1": float(mq1),
                "qty2": float(mq2),
                "cost": round(mv["_c"], 2),
            })

        gt_open_q += oq1
        gt_in_q += iq1
        gt_out_q += xq1
        gt_bal_q += bq1
        gt_open_c += oc
        gt_in_c += ic
        gt_out_c += xc
        gt_bal_c += bc

        items.append({
            "company_code": g["company_code"],
            "item_code": g["item_code"],
            "item_name": g["item_name"],
            "item_name_en": g["item_name_en"],
            "color_code": g["color_code"],
            "color_name": g["color_name"],
            "color_name_en": g["color_name_en"],
            "frame_no": g["frame_no"],
            "style_name": g["style_name"],
            "warehouse": g["warehouse"],
            "warehouse_name": g["warehouse_name"],
            "cvt_qty": float(f),
            "unit": g["unit"],
            "unit2": g["unit2"],
            "unit_en": g["unit_en"],
            "unit2_en": g["unit2_en"],
            "opening_qty": float(oq1),
            "opening_qty2": float(oq2),
            "opening_cost": oc,
            "in_qty": float(iq1),
            "in_qty2": float(iq2),
            "in_cost": ic,
            "out_qty": float(xq1),
            "out_qty2": float(xq2),
            "out_cost": xc,
            "balance_qty": float(bq1),
            "balance_qty2": float(bq2),
            "balance_cost": bc,
            "movements": movs,
        })

    total = len(items)
    return {
        "select_type": eff_sel,
        "lot": eff_lot,
        "period": period or "",
        "total": total,
        "grand_total_opening": gt_open_q,
        "grand_total_in": gt_in_q,
        "grand_total_out": gt_out_q,
        "grand_total_balance": gt_bal_q,
        "grand_total_opening_cost": round(gt_open_c, 2),
        "grand_total_in_cost": round(gt_in_c, 2),
        "grand_total_out_cost": round(gt_out_c, 2),
        "grand_total_cost": round(gt_bal_c, 2),
        "items": items[offset: offset + limit],
    }
