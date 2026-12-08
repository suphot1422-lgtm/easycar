"""
ICR260C Service Engine — รายงานสินค้าคงเหลือปลายงวด (Month-End Stock Analysis)
AS/400 Blueprint: ISZLIB/INVSRC (ICR260C, ICR260-ICR262, ICR213-ICR215, MONSRC/ICP210)
"""
from typing import Any, Dict, List, Optional
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.api.inventory.inv_report_common import (
    calc_unit_costs,
    format_as400_date,
    load_inv_lookups,
    norm_pair_qty,
    parse_mmyy,
)
from app.utils.unit_conversion import effective_cvt


def get_icr260_options(db: Session) -> Dict[str, Any]:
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


def list_icr260_ending_inventory(
    db: Session,
    company_code: Optional[str] = "99",
    month_year: Optional[str] = None,
    select_type: str = "2",
    lot: str = "N",
    item_code: Optional[str] = None,
    warehouse: Optional[str] = None,
    warehouse_from: Optional[str] = None,
    warehouse_to: Optional[str] = None,
    frame_no: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = 1000,
    offset: int = 0,
) -> Dict[str, Any]:
    """Month-End Stock Analysis (ICR260-262 & ICR213-215) over BIKIM6 (fallback BIKIM1) / BIKIM3."""
    eff_lot = "Y" if (lot or "").strip().upper() == "Y" else "N"
    eff_sel = (select_type or "2").strip()
    if eff_sel not in ("1", "2", "3"):
        eff_sel = "2"

    mm, yy = parse_mmyy(month_year)
    mon_int = (mm * 100 + yy) if (mm is not None and yy is not None) else None

    data_source = "BIKIM3" if eff_lot == "Y" else "BIKIM6"
    if eff_lot == "N":
        im6_cnt = 0
        if mon_int is not None:
            im6_cnt = db.execute(text('SELECT COUNT(*) FROM iszdta."BIKIM6" WHERE "MONIM6" = :m'), {"m": mon_int}).scalar() or 0
        else:
            im6_cnt = db.execute(text('SELECT COUNT(*) FROM iszdta."BIKIM6"')).scalar() or 0
        if im6_cnt == 0:
            data_source = "LIVE_ONHAND"

    if eff_lot == "Y":
        tbl, sfx = "BIKIM3", "IM3"
        q1_col, q2_col, c1_col, c2_col = "QT1IM3", "QT2IM3", "CT1IM3", "CT2IM3"
        lot_expr = 'COALESCE(i."LOTIM3", 0) AS lot_no,'
    elif data_source == "BIKIM6":
        tbl, sfx = "BIKIM6", "IM6"
        q1_col, q2_col, c1_col, c2_col = "QT3IM6", "QT4IM6", "CT3IM6", "CT4IM6"
        lot_expr = "0 AS lot_no,"
    else:
        tbl, sfx = "BIKIM1", "IM1"
        q1_col, q2_col, c1_col, c2_col = "QT1IM1", "QT2IM1", "CT1IM1", "CT2IM1"
        lot_expr = "0 AS lot_no,"

    params: Dict[str, Any] = {}
    conditions = [
        f'(i."STS{sfx}" IS NULL OR TRIM(i."STS{sfx}") != \'I\')',
        f'(COALESCE(i."{q1_col}",0)!=0 OR COALESCE(i."{q2_col}",0)!=0 OR COALESCE(i."{c1_col}",0)!=0 OR COALESCE(i."{c2_col}",0)!=0)',
    ]
    if data_source == "BIKIM6" and mon_int is not None:
        conditions.append('i."MONIM6" = :mon')
        params["mon"] = mon_int

    if company_code and company_code.strip() and company_code.strip() != "ALL":
        conditions.append(f'TRIM(i."CMP{sfx}") = :cmp')
        params["cmp"] = company_code.strip()

    wh1, wh2 = (warehouse_from or "").strip(), (warehouse_to or "").strip()
    if wh1 and wh1 != "ALL":
        conditions.append(f'TRIM(i."WHS{sfx}") >= :wh1')
        params["wh1"] = wh1
    if wh2 and wh2 != "ALL":
        conditions.append(f'TRIM(i."WHS{sfx}") <= :wh2')
        params["wh2"] = wh2
    if not wh1 and not wh2 and warehouse and warehouse.strip() and warehouse.strip() != "ALL":
        conditions.append(f'TRIM(i."WHS{sfx}") = :whs')
        params["whs"] = warehouse.strip()

    if item_code and item_code.strip():
        conditions.append(f'TRIM(i."ITN{sfx}") ILIKE :itn')
        params["itn"] = f"%{item_code.strip()}%"
    if frame_no and frame_no.strip():
        conditions.append(f'TRIM(i."SER{sfx}") ILIKE :ser')
        params["ser"] = f"%{frame_no.strip()}%"
    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        conditions.append(f"""
            (TRIM(COALESCE(i."ITN{sfx}", '')) ILIKE :s
             OR TRIM(COALESCE(p."TN1PM1", '')) ILIKE :s
             OR TRIM(COALESCE(p."EN1PM1", '')) ILIKE :s
             OR TRIM(COALESCE(i."SER{sfx}", '')) ILIKE :s
             OR TRIM(COALESCE(i."WHS{sfx}", '')) ILIKE :s)
        """)

    if eff_sel == "1":
        order_by = f'TRIM(i."CMP{sfx}") ASC, TRIM(i."ITN{sfx}") ASC, TRIM(i."SER{sfx}") ASC, TRIM(i."WHS{sfx}") ASC'
    elif eff_sel == "3":
        order_by = f'TRIM(i."CMP{sfx}") ASC, TRIM(i."SER{sfx}") ASC, TRIM(i."ITN{sfx}") ASC, TRIM(i."WHS{sfx}") ASC'
    else:
        order_by = f'TRIM(i."CMP{sfx}") ASC, TRIM(i."WHS{sfx}") ASC, TRIM(i."ITN{sfx}") ASC, TRIM(i."SER{sfx}") ASC'

    where_clause = " AND ".join(conditions)
    rows = db.execute(text(f"""
        SELECT
            TRIM(COALESCE(i."CMP{sfx}", '')) AS company_code,
            TRIM(COALESCE(i."ITN{sfx}", '')) AS item_code,
            COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), NULLIF(TRIM(p."EN1PM1"), ''), TRIM(i."ITN{sfx}"), '') AS item_name,
            COALESCE(NULLIF(TRIM(p."EN1PM1"), ''), NULLIF(TRIM(p."TN1PM1"), ''), TRIM(i."ITN{sfx}"), '') AS item_name_en,
            COALESCE(TRIM(p."ITCPM1"), '') AS item_class,
            TRIM(COALESCE(i."COL{sfx}", '')) AS color_code,
            COALESCE(NULLIF(TRIM(ic."TNMCDE"), ''), TRIM(i."COL{sfx}"), '') AS color_name,
            COALESCE(NULLIF(TRIM(ic."ENMCDE"), ''), NULLIF(TRIM(ic."TNMCDE"), ''), TRIM(i."COL{sfx}"), '') AS color_name_en,
            TRIM(COALESCE(i."SER{sfx}", '')) AS frame_no,
            COALESCE(TRIM(st."SNOSTY"), '') AS engine_no,
            COALESCE(TRIM(st."TATSTY"), '') AS style_name,
            TRIM(COALESCE(i."WHS{sfx}", '')) AS warehouse,
            COALESCE(NULLIF(TRIM(w."TNMCDE"), ''), TRIM(i."WHS{sfx}"), '') AS warehouse_name,
            {lot_expr}
            COALESCE(p."CVTPM1", 1) AS cvt_qty,
            COALESCE(NULLIF(TRIM(p."UT1PM1"), ''), 'คัน') AS unit,
            COALESCE(TRIM(p."UT2PM1"), '') AS unit2,
            COALESCE(NULLIF(TRIM(p."UE1PM1"), ''), 'UNIT') AS unit_en,
            COALESCE(TRIM(p."UE2PM1"), '') AS unit2_en,
            COALESCE(i."{q1_col}", 0) AS qt1,
            COALESCE(i."{q2_col}", 0) AS qt2,
            COALESCE(i."{c1_col}", 0) AS ct1,
            COALESCE(i."{c2_col}", 0) AS ct2,
            COALESCE(i."CDT{sfx}", 0) AS cdt
        FROM iszdta."{tbl}" i
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(i."ITN{sfx}") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKSTY" st ON COALESCE(TRIM(i."SER{sfx}"), '') != '' AND TRIM(i."SER{sfx}") = TRIM(st."SERSTY")
        LEFT JOIN iszdta."BIKCDE" ic ON TRIM(i."COL{sfx}") = TRIM(ic."CNOCDE") AND TRIM(ic."CIDCDE") = 'IC'
        LEFT JOIN iszdta."BIKCDE" w ON TRIM(i."WHS{sfx}") = TRIM(w."CNOCDE") AND TRIM(w."CIDCDE") = 'WH'
        WHERE {where_clause}
        ORDER BY {order_by}
    """), params).mappings().fetchall()

    items: List[Dict[str, Any]] = []
    tot_q1 = tot_q2 = tot_amt = 0.0
    class_totals: Dict[str, float] = {"1": 0.0, "2": 0.0, "3": 0.0, "4": 0.0}
    wh_summary: Dict[str, Dict[str, Any]] = {}

    for r in rows:
        factor = effective_cvt(r["cvt_qty"])
        q1, q2 = norm_pair_qty(r["qt1"], r["qt2"], factor)
        amt = round(float(r["ct1"] or 0) + float(r["ct2"] or 0), 2)
        uc1, uc2 = calc_unit_costs(q1, q2, amt, factor)
        ic_cls = (r["item_class"] or (r["item_code"][:1] if r["item_code"] else ""))[:1]
        if ic_cls in class_totals:
            class_totals[ic_cls] = round(class_totals[ic_cls] + amt, 2)

        wh = r["warehouse"]
        if wh not in wh_summary:
            wh_summary[wh] = {"warehouse": wh, "warehouse_name": r["warehouse_name"], "qty": 0.0, "amount": 0.0}
        wh_summary[wh]["qty"] += q1
        wh_summary[wh]["amount"] = round(wh_summary[wh]["amount"] + amt, 2)

        tot_q1 += q1
        tot_q2 += q2
        tot_amt += amt

        items.append({
            "company_code": r["company_code"],
            "item_code": r["item_code"],
            "item_name": r["item_name"],
            "item_name_en": r["item_name_en"],
            "item_class": ic_cls,
            "color_code": r["color_code"],
            "color_name": r["color_name"],
            "color_name_en": r["color_name_en"],
            "frame_no": r["frame_no"],
            "engine_no": r["engine_no"],
            "style_name": r["style_name"],
            "warehouse": wh,
            "warehouse_name": r["warehouse_name"],
            "lot_no": int(r["lot_no"] or 0),
            "cvt_qty": float(factor),
            "unit": r["unit"],
            "unit2": r["unit2"],
            "unit_en": r["unit_en"],
            "unit2_en": r["unit2_en"],
            "qty": float(q1),
            "qty2": float(q2),
            "unit_cost": uc1,
            "unit_cost2": uc2,
            "total_amount": amt,
            "completed_date": format_as400_date(r["cdt"]),
        })

    return {
        "select_type": eff_sel,
        "lot": eff_lot,
        "data_source": data_source,
        "month_year": month_year or "",
        "total": len(items),
        "total_qty": tot_q1,
        "total_qty2": tot_q2,
        "total_amount": round(tot_amt, 2),
        "class_totals": class_totals,
        "warehouse_summary": list(wh_summary.values()),
        "items": items[offset: offset + limit],
    }
