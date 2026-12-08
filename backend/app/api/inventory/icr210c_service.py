"""
ICR210C Service Engine — รายงานสินค้าคงเหลือ (Listing Stock On Hand)
AS/400 Blueprint: ISZLIB/INVSRC (ICR210C, ICR210-ICR216, ICR210PT-ICR216PT)
"""
from typing import Any, Dict, List, Optional
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.api.inventory.inv_report_common import (
    calc_unit_costs,
    format_as400_date,
    load_inv_lookups,
    norm_pair_qty,
)
from app.utils.unit_conversion import effective_cvt


def get_icr210_options(db: Session) -> Dict[str, Any]:
    lk = load_inv_lookups(db)
    return {
        "companies": lk["companies"],
        "warehouses": lk["warehouses"],
        "select_types": [
            {"code": "1", "name": "1 — เรียงตามรหัสสินค้า"},
            {"code": "2", "name": "2 — เรียงตามคลังสินค้า"},
            {"code": "3", "name": "3 — เรียงตามเลขตัวถัง"},
            {"code": "4", "name": "4 — เรียงตามคลัง / ใบสั่งขาย"},
        ],
    }


def _fetch_sales_orders(db: Session, company_code: Optional[str]) -> Dict[str, Dict[str, Any]]:
    """Build SEROM5 -> SO/Customer/Salesman lookup for ICR216 (select_type=4)."""
    params: Dict[str, Any] = {}
    cmp_cond = ""
    if company_code and company_code.strip() and company_code.strip() != "ALL":
        cmp_cond = 'AND TRIM(o."CMPOM5") = :cmp'
        params["cmp"] = company_code.strip()
    rows = db.execute(text(f"""
        SELECT DISTINCT ON (TRIM(o."CMPOM5"), TRIM(o."SEROM5"))
            TRIM(COALESCE(o."CMPOM5", '')) AS cmp,
            TRIM(COALESCE(o."SEROM5", '')) AS ser,
            o."ORDOM5" AS so_no,
            o."ODTOM5" AS so_date,
            TRIM(COALESCE(o."CNOOM5", '')) AS cust_no,
            COALESCE(
                NULLIF(TRIM(cm."TNMCM1"), ''),
                NULLIF(TRIM(COALESCE(pe_m."TNMCDE", '') || ' ' || COALESCE(mas."FNMMAS", '') || ' ' || COALESCE(mas."LNMMAS", '')), ''),
                TRIM(o."CNOOM5"),
                ''
            ) AS cust_name,
            COALESCE(
                NULLIF(TRIM(COALESCE(pe_s."TNMCDE", '') || ' ' || COALESCE(pm."MASFNM", '') || ' ' || COALESCE(pm."MASLNM", '')), ''),
                ''
            ) AS sales_name
        FROM iszdta."BIKOM5" o
        LEFT JOIN iszdta."BIKCM1" cm
          ON TRIM(o."CNOOM5") = TRIM(cm."CNOCM1")
        LEFT JOIN iszdta."BIKMAS" mas
          ON LEFT(TRIM(o."CNOOM5"), 1) = '1'
         AND TRIM(o."CMPOM5") = TRIM(mas."CMPMAS")
         AND (CASE WHEN TRIM(o."BRNOM5") ~ '^[0-9]+$' THEN CAST(TRIM(o."BRNOM5") AS NUMERIC) ELSE -1 END) = mas."BRNMAS"
         AND (CASE WHEN SUBSTR(TRIM(o."CNOOM5"), 2, 6) ~ '^[0-9]+$' THEN CAST(SUBSTR(TRIM(o."CNOOM5"), 2, 6) AS NUMERIC) ELSE -1 END) = mas."EPNMAS"
        LEFT JOIN iszdta."BIKCDE" pe_m
          ON TRIM(mas."PREMAS") = TRIM(pe_m."CNOCDE") AND TRIM(pe_m."CIDCDE") = 'PE'
        LEFT JOIN iszdta."PAYMAS" pm
          ON TRIM(o."CMPOM5") = TRIM(pm."MASCMP")
         AND COALESCE(o."SMNOM5", -1) = pm."MASEPN"
        LEFT JOIN iszdta."BIKCDE" pe_s
          ON TRIM(pm."MASPRE") = TRIM(pe_s."CNOCDE") AND TRIM(pe_s."CIDCDE") = 'PE'
        WHERE (o."STSOM5" IS NULL OR TRIM(o."STSOM5") != 'I')
          AND TRIM(COALESCE(o."SEROM5", '')) != ''
          {cmp_cond}
        ORDER BY TRIM(o."CMPOM5"), TRIM(o."SEROM5"), o."ODTOM5" DESC, o."ORDOM5" DESC
    """), params).mappings().fetchall()
    return {f"{r['cmp']}|{r['ser']}": dict(r) for r in rows}


def list_icr210_stock_on_hand(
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
    """Listing Stock On Hand Report (ICR210-ICR216) over BIKIM1 / BIKIM3."""
    eff_lot = "Y" if (lot or "").strip().upper() == "Y" else "N"
    eff_sel = (select_type or "2").strip()
    if eff_sel not in ("1", "2", "3", "4"):
        eff_sel = "2"

    params: Dict[str, Any] = {}
    if eff_lot == "Y":
        t, sfx, lot_sel = "BIKIM3", "IM3", 'COALESCE(i."LOTIM3", 0) AS lot_no,'
        itc_sel = 'COALESCE(TRIM(p."ITCPM1"), \'\') AS item_class,'
        zero_guard = '(COALESCE(i."QT1IM3",0)!=0 OR COALESCE(i."QT2IM3",0)!=0 OR COALESCE(i."CT1IM3",0)!=0 OR COALESCE(i."CT2IM3",0)!=0)'
    else:
        t, sfx, lot_sel = "BIKIM1", "IM1", "0 AS lot_no,"
        itc_sel = 'COALESCE(NULLIF(TRIM(i."ITCIM1"), \'\'), TRIM(p."ITCPM1"), \'\') AS item_class,'
        zero_guard = '(COALESCE(i."QT1IM1",0)!=0 OR COALESCE(i."QT2IM1",0)!=0 OR COALESCE(i."CT1IM1",0)!=0 OR COALESCE(i."CT2IM1",0)!=0)'

    conditions = [f'(i."STS{sfx}" IS NULL OR TRIM(i."STS{sfx}") != \'I\')', zero_guard]
    if company_code and company_code.strip() and company_code.strip() != "ALL":
        conditions.append(f'TRIM(i."CMP{sfx}") = :cmp')
        params["cmp"] = company_code.strip()

    wh1 = (warehouse_from or "").strip()
    wh2 = (warehouse_to or "").strip()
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
    if eff_lot == "N" and eff_sel == "4":
        conditions.append("TRIM(COALESCE(i.\"ITCIM1\", '')) IN ('1','2','3','4','5','6','7','A','E','F')")
    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        conditions.append(f"""
            (TRIM(COALESCE(i."ITN{sfx}", '')) ILIKE :s
             OR TRIM(COALESCE(p."TN1PM1", '')) ILIKE :s
             OR TRIM(COALESCE(p."EN1PM1", '')) ILIKE :s
             OR TRIM(COALESCE(i."SER{sfx}", '')) ILIKE :s
             OR TRIM(COALESCE(st."SNOSTY", '')) ILIKE :s
             OR TRIM(COALESCE(i."WHS{sfx}", '')) ILIKE :s)
        """)

    if eff_sel == "1":
        order_by = f'TRIM(i."CMP{sfx}") ASC, TRIM(i."ITN{sfx}") ASC, TRIM(i."SER{sfx}") ASC, TRIM(i."WHS{sfx}") ASC'
    elif eff_sel == "3":
        order_by = f'TRIM(i."CMP{sfx}") ASC, TRIM(i."SER{sfx}") ASC, TRIM(i."ITN{sfx}") ASC, TRIM(i."WHS{sfx}") ASC'
    else:
        order_by = f'TRIM(i."CMP{sfx}") ASC, TRIM(i."WHS{sfx}") ASC, TRIM(i."ITN{sfx}") ASC, TRIM(i."SER{sfx}") ASC'

    where_clause = " AND ".join(conditions)
    sql = text(f"""
        SELECT
            COALESCE(TRIM(i."STS{sfx}"), 'A') AS status,
            TRIM(COALESCE(i."CMP{sfx}", '')) AS company_code,
            TRIM(COALESCE(i."ITN{sfx}", '')) AS item_code,
            COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), NULLIF(TRIM(p."EN1PM1"), ''), TRIM(i."ITN{sfx}"), '') AS item_name,
            COALESCE(NULLIF(TRIM(p."EN1PM1"), ''), NULLIF(TRIM(p."TN1PM1"), ''), TRIM(i."ITN{sfx}"), '') AS item_name_en,
            {itc_sel}
            TRIM(COALESCE(i."COL{sfx}", '')) AS color_code,
            COALESCE(NULLIF(TRIM(ic."TNMCDE"), ''), TRIM(i."COL{sfx}"), '') AS color_name,
            COALESCE(NULLIF(TRIM(ic."ENMCDE"), ''), NULLIF(TRIM(ic."TNMCDE"), ''), TRIM(i."COL{sfx}"), '') AS color_name_en,
            TRIM(COALESCE(i."SER{sfx}", '')) AS frame_no,
            COALESCE(TRIM(st."SNOSTY"), '') AS engine_no,
            COALESCE(TRIM(st."TATSTY"), '') AS style_name,
            TRIM(COALESCE(i."WHS{sfx}", '')) AS warehouse,
            COALESCE(NULLIF(TRIM(w."TNMCDE"), ''), TRIM(i."WHS{sfx}"), '') AS warehouse_name,
            {lot_sel}
            COALESCE(p."CVTPM1", 1) AS cvt_qty,
            COALESCE(NULLIF(TRIM(p."UT1PM1"), ''), 'คัน') AS unit,
            COALESCE(TRIM(p."UT2PM1"), '') AS unit2,
            COALESCE(NULLIF(TRIM(p."UE1PM1"), ''), 'UNIT') AS unit_en,
            COALESCE(TRIM(p."UE2PM1"), '') AS unit2_en,
            COALESCE(i."QT1{sfx}", 0) AS qt1,
            COALESCE(i."QT2{sfx}", 0) AS qt2,
            COALESCE(i."CT1{sfx}", 0) AS ct1,
            COALESCE(i."CT2{sfx}", 0) AS ct2,
            COALESCE(i."CDT{sfx}", 0) AS cdt
        FROM iszdta."{t}" i
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(i."ITN{sfx}") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKSTY" st ON COALESCE(TRIM(i."SER{sfx}"), '') != '' AND TRIM(i."SER{sfx}") = TRIM(st."SERSTY")
        LEFT JOIN iszdta."BIKCDE" ic ON TRIM(i."COL{sfx}") = TRIM(ic."CNOCDE") AND TRIM(ic."CIDCDE") = 'IC'
        LEFT JOIN iszdta."BIKCDE" w ON TRIM(i."WHS{sfx}") = TRIM(w."CNOCDE") AND TRIM(w."CIDCDE") = 'WH'
        WHERE {where_clause}
        ORDER BY {order_by}
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    so_map = _fetch_sales_orders(db, company_code) if (eff_lot == "N" and eff_sel == "4") else {}
    items: List[Dict[str, Any]] = []
    total_qty = 0.0
    total_qty2 = 0.0
    total_amount = 0.0
    class_totals: Dict[str, float] = {"1": 0.0, "2": 0.0, "3": 0.0, "4": 0.0}

    for r in rows:
        factor = effective_cvt(r["cvt_qty"])
        q1, q2 = norm_pair_qty(r["qt1"], r["qt2"], factor)
        amt = round(float(r["ct1"] or 0) + float(r["ct2"] or 0), 2)
        uc1, uc2 = calc_unit_costs(q1, q2, amt, factor)
        so = so_map.get(f"{r['company_code']}|{r['frame_no']}", {}) if so_map else {}
        ic_cls = (r["item_class"] or (r["item_code"][:1] if r["item_code"] else ""))[:1]
        if ic_cls in class_totals:
            class_totals[ic_cls] = round(class_totals[ic_cls] + amt, 2)

        total_qty += q1
        total_qty2 += q2
        total_amount += amt

        items.append({
            "status": r["status"],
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
            "warehouse": r["warehouse"],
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
            "rec_date": format_as400_date(r["cdt"]),
            "so_no": int(so["so_no"]) if so.get("so_no") else 0,
            "so_date": format_as400_date(so.get("so_date")),
            "cust_no": so.get("cust_no", ""),
            "cust_name": so.get("cust_name", ""),
            "sales_name": so.get("sales_name", ""),
        })

    total = len(items)
    paged = items[offset: offset + limit]
    return {
        "select_type": eff_sel,
        "lot": eff_lot,
        "month_year": month_year or "",
        "total": total,
        "total_qty": total_qty,
        "total_qty2": total_qty2,
        "total_amount": round(total_amount, 2),
        "class_totals": class_totals,
        "items": paged,
    }
