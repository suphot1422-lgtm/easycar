"""
ICR230C Service Engine — รายงานความเคลื่อนไหวสินค้าประจำเดือน (Stock Card / Movement In Detail)
AS/400 Blueprint: ISZLIB/INVSRC (ICR230C, ICR230-ICR235, ICR230PT-ICR235PT)
"""
from typing import Any, Dict, List, Optional, Tuple
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.api.inventory.inv_report_common import (
    format_as400_date,
    load_inv_lookups,
    mmyy_date_bounds,
    norm_pair_qty,
    parse_date_to_as400,
    parse_mmyy,
)
from app.utils.unit_conversion import effective_cvt, to_minor_qty

MOV_SUMMARY_CODES = [
    ("00", "IN", "ยอดยกมาต้นงวด"),
    ("11", "IN", "ซื้อสินค้าบริษัทอื่น"),
    ("14", "IN", "รับสินค้าคืน"),
    ("02", "IN", "โอนรับสินค้าเข้าคลัง"),
    ("19", "IN", "รับอื่น"),
    ("01", "OUT", "โอนออกย้ายสินค้าจากคลัง"),
    ("21", "OUT", "ขายสินค้า"),
    ("24", "OUT", "ส่งคืนผู้ขาย"),
    ("25", "OUT", "เบิกใช้ภายใน"),
    ("28", "OUT", "เบิกปรับปรุง"),
    ("29", "OUT", "เบิกอื่น"),
]


def get_icr230_options(db: Session) -> Dict[str, Any]:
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


def _build_mov_summary(
    rows: List[Dict[str, Any]],
    mv_map: Dict[str, Dict[str, str]],
    vehicle_only: bool,
) -> Dict[str, Any]:
    by_code: Dict[str, Dict[str, Any]] = {}
    for code, sign, fallback_th in MOV_SUMMARY_CODES:
        mv_info = mv_map.get(code, {})
        by_code[code] = {
            "mov_type": code,
            "sign": sign,
            "mov_name": mv_info.get("th") or fallback_th,
            "mov_name_en": mv_info.get("en") or fallback_th,
            "qty1": 0.0,
            "qty2": 0.0,
            "cost": 0.0,
        }
    net_q1 = net_q2 = 0.0
    net_cost = 0.0
    for r in rows:
        is_veh = (r.get("item_class") or "")[:1] in ("1", "2", "3", "4", "5", "6")
        if vehicle_only != is_veh:
            continue
        code = r.get("mov_type") or ""
        q1 = float(r.get("qty_raw1") or 0)
        q2 = float(r.get("qty_raw2") or 0)
        c = float(r.get("cost_raw") or 0)
        if code in by_code:
            by_code[code]["qty1"] += q1
            by_code[code]["qty2"] += q2
            by_code[code]["cost"] = round(by_code[code]["cost"] + c, 2)
        if code in ("00", "02", "04", "31") or code.startswith("1"):
            net_q1 += q1
            net_q2 += q2
            net_cost += c
        else:
            net_q1 -= q1
            net_q2 -= q2
            net_cost -= c
    return {
        "rows": list(by_code.values()),
        "carried_qty1": net_q1,
        "carried_qty2": net_q2,
        "carried_cost": round(net_cost, 2),
    }


def list_icr230_stock_card(
    db: Session,
    company_code: Optional[str] = "99",
    warehouse: Optional[str] = None,
    month_year: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    select_type: str = "2",
    lot: str = "N",
    item_code: Optional[str] = None,
    frame_no: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = 1000,
    offset: int = 0,
) -> Dict[str, Any]:
    """Stock Card / Movement In Detail (ICR230-ICR235) over BIKIM2 / BIKIM4."""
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

    if warehouse and warehouse.strip() and warehouse.strip() != "ALL":
        conditions.append(f'TRIM(m."FWH{sfx}") = :whs')
        params["whs"] = warehouse.strip()

    mm, yy = parse_mmyy(month_year)
    if mm is not None and yy is not None:
        sdt, edt = mmyy_date_bounds(mm, yy)
        conditions.append(f'm."IDT{sfx}" BETWEEN :m_sdt AND :m_edt')
        params["m_sdt"] = sdt
        params["m_edt"] = edt

    dt1 = parse_date_to_as400(date_from)
    dt2 = parse_date_to_as400(date_to)
    if dt1:
        conditions.append(f'm."IDT{sfx}" >= :dt1')
        params["dt1"] = dt1
    if dt2:
        conditions.append(f'm."IDT{sfx}" <= :dt2')
        params["dt2"] = dt2

    if item_code and item_code.strip():
        conditions.append(f'TRIM(m."ITN{sfx}") ILIKE :itn')
        params["itn"] = f"%{item_code.strip()}%"
    if frame_no and frame_no.strip():
        conditions.append(f'TRIM(m."SER{sfx}") ILIKE :ser')
        params["ser"] = f"%{frame_no.strip()}%"
    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        conditions.append(f"""
            (TRIM(COALESCE(m."ITN{sfx}", '')) ILIKE :s
             OR TRIM(COALESCE(p."TN1PM1", '')) ILIKE :s
             OR TRIM(COALESCE(p."EN1PM1", '')) ILIKE :s
             OR TRIM(COALESCE(m."SER{sfx}", '')) ILIKE :s
             OR TRIM(COALESCE(st."SNOSTY", '')) ILIKE :s
             OR CAST(COALESCE(m."DNO{sfx}", 0) AS TEXT) ILIKE :s
             OR TRIM(COALESCE(m."DES{sfx}", '')) ILIKE :s)
        """)

    if eff_sel == "1":
        order_by = f'TRIM(m."CMP{sfx}") ASC, TRIM(m."ITN{sfx}") ASC, TRIM(m."COL{sfx}") ASC, m."IDT{sfx}" ASC, TRIM(m."DCD{sfx}") ASC, m."DNO{sfx}" ASC, m."SEQ{sfx}" ASC'
    elif eff_sel == "3":
        order_by = f'TRIM(m."CMP{sfx}") ASC, TRIM(m."SER{sfx}") ASC, TRIM(m."ITN{sfx}") ASC, TRIM(m."COL{sfx}") ASC, m."IDT{sfx}" ASC, TRIM(m."DCD{sfx}") ASC, m."DNO{sfx}" ASC, m."SEQ{sfx}" ASC'
    else:
        order_by = f'TRIM(m."CMP{sfx}") ASC, TRIM(m."FWH{sfx}") ASC, TRIM(m."ITN{sfx}") ASC, TRIM(m."COL{sfx}") ASC, m."IDT{sfx}" ASC, TRIM(m."DCD{sfx}") ASC, m."DNO{sfx}" ASC, m."SEQ{sfx}" ASC'

    where_clause = " AND ".join(conditions)
    sql = text(f"""
        SELECT
            TRIM(COALESCE(m."CMP{sfx}", '')) AS company_code,
            TRIM(COALESCE(m."BRN{sfx}", '')) AS branch_code,
            m."IDT{sfx}" AS doc_date,
            TRIM(COALESCE(m."DCD{sfx}", '')) AS doc_code,
            COALESCE(m."DNO{sfx}", 0) AS doc_no,
            COALESCE(m."SEQ{sfx}", 0) AS seq_no,
            TRIM(COALESCE(m."MOV{sfx}", '')) AS mov_type,
            COALESCE(NULLIF(TRIM(mv."TNMCDE"), ''), TRIM(m."MOV{sfx}"), '') AS mov_name,
            COALESCE(NULLIF(TRIM(mv."ENMCDE"), ''), NULLIF(TRIM(mv."TNMCDE"), ''), TRIM(m."MOV{sfx}"), '') AS mov_name_en,
            TRIM(COALESCE(m."ITN{sfx}", '')) AS item_code,
            COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), NULLIF(TRIM(p."EN1PM1"), ''), TRIM(m."ITN{sfx}"), '') AS item_name,
            COALESCE(NULLIF(TRIM(p."EN1PM1"), ''), NULLIF(TRIM(p."TN1PM1"), ''), TRIM(m."ITN{sfx}"), '') AS item_name_en,
            COALESCE(TRIM(p."ITCPM1"), '') AS item_class,
            TRIM(COALESCE(m."COL{sfx}", '')) AS color_code,
            COALESCE(NULLIF(TRIM(ic."TNMCDE"), ''), TRIM(m."COL{sfx}"), '') AS color_name,
            COALESCE(NULLIF(TRIM(ic."ENMCDE"), ''), NULLIF(TRIM(ic."TNMCDE"), ''), TRIM(m."COL{sfx}"), '') AS color_name_en,
            TRIM(COALESCE(m."SER{sfx}", '')) AS frame_no,
            COALESCE(TRIM(st."SNOSTY"), '') AS engine_no,
            COALESCE(TRIM(st."TATSTY"), '') AS style_name,
            TRIM(COALESCE(m."FWH{sfx}", '')) AS from_wh,
            COALESCE(NULLIF(TRIM(fw."TNMCDE"), ''), TRIM(m."FWH{sfx}"), '') AS from_wh_name,
            TRIM(COALESCE(m."TWH{sfx}", '')) AS to_wh,
            COALESCE(NULLIF(TRIM(tw."TNMCDE"), ''), TRIM(m."TWH{sfx}"), '') AS to_wh_name,
            COALESCE(p."CVTPM1", 1) AS cvt_qty,
            COALESCE(NULLIF(TRIM(p."UT1PM1"), ''), 'คัน') AS unit,
            COALESCE(TRIM(p."UT2PM1"), '') AS unit2,
            COALESCE(NULLIF(TRIM(p."UE1PM1"), ''), 'UNIT') AS unit_en,
            COALESCE(TRIM(p."UE2PM1"), '') AS unit2_en,
            COALESCE(m."QT1{sfx}", 0) AS qt1,
            COALESCE(m."QT2{sfx}", 0) AS qt2,
            COALESCE(m."CT1{sfx}", 0) AS ct1,
            COALESCE(m."CT2{sfx}", 0) AS ct2,
            TRIM(COALESCE(m."DES{sfx}", '')) AS description
        FROM iszdta."{t}" m
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(m."ITN{sfx}") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKSTY" st ON COALESCE(TRIM(m."SER{sfx}"), '') != '' AND TRIM(m."SER{sfx}") = TRIM(st."SERSTY")
        LEFT JOIN iszdta."BIKCDE" ic ON TRIM(m."COL{sfx}") = TRIM(ic."CNOCDE") AND TRIM(ic."CIDCDE") = 'IC'
        LEFT JOIN iszdta."BIKCDE" fw ON TRIM(m."FWH{sfx}") = TRIM(fw."CNOCDE") AND TRIM(fw."CIDCDE") = 'WH'
        LEFT JOIN iszdta."BIKCDE" tw ON TRIM(m."TWH{sfx}") = TRIM(tw."CNOCDE") AND TRIM(tw."CIDCDE") = 'WH'
        LEFT JOIN iszdta."BIKCDE" mv ON TRIM(m."MOV{sfx}") = TRIM(mv."CNOCDE") AND TRIM(mv."CIDCDE") = 'MV'
        WHERE {where_clause}
        ORDER BY {order_by}
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    mv_map = load_inv_lookups(db)["maps"]["MV"]

    running_minor: Dict[Tuple[str, ...], int] = {}
    running_cost: Dict[Tuple[str, ...], float] = {}
    group_factors: Dict[Tuple[str, ...], int] = {}
    items: List[Dict[str, Any]] = []
    tot_tr1 = tot_in1 = tot_out1 = 0.0
    tot_in_c = tot_out_c = 0.0
    class_totals: Dict[str, float] = {"1": 0.0, "2": 0.0, "3": 0.0, "4": 0.0}

    for r in rows:
        factor = effective_cvt(r["cvt_qty"])
        if eff_sel == "1":
            gk = (r["company_code"], r["item_code"], r["color_code"])
        elif eff_sel == "3":
            gk = (r["company_code"], r["frame_no"], r["item_code"], r["color_code"])
        else:
            gk = (r["company_code"], r["from_wh"], r["item_code"], r["color_code"])

        cur_m = running_minor.get(gk, 0)
        cur_c = running_cost.get(gk, 0.0)

        mov = r["mov_type"]
        q1_raw = 0 if mov in ("31", "32") else int(round(float(r["qt1"] or 0)))
        q2_raw = 0 if mov in ("31", "32") else int(round(float(r["qt2"] or 0)))
        line_minor = to_minor_qty(q1_raw, q2_raw, factor)
        line_cost = round(float(r["ct1"] or 0) + float(r["ct2"] or 0), 2)

        tr_q1 = tr_q2 = in_q1 = in_q2 = out_q1 = out_q2 = 0
        in_c = out_c = 0.0
        fwh_disp = r["from_wh"]
        twh_disp = r["to_wh"]

        if eff_sel == "2":
            if mov == "31":
                in_c = line_cost
                cur_c += line_cost
                twh_disp = ""
            elif mov == "32":
                out_c = line_cost
                cur_c -= line_cost
                twh_disp = ""
            elif mov.startswith("1") or mov in ("00", "02", "04"):
                in_q1, in_q2 = norm_pair_qty(q1_raw, q2_raw, factor)
                in_c = line_cost
                cur_m += line_minor
                cur_c += line_cost
                if mov.startswith("1"):
                    twh_disp = ""
            else:
                out_q1, out_q2 = norm_pair_qty(q1_raw, q2_raw, factor)
                out_c = line_cost
                cur_m -= line_minor
                cur_c -= line_cost
                if mov.startswith("2"):
                    twh_disp = ""
        else:
            if mov == "00":
                in_q1, in_q2 = norm_pair_qty(q1_raw, q2_raw, factor)
                in_c = line_cost
                cur_m += line_minor
                cur_c += line_cost
            elif mov in ("01", "03"):
                uq1, uq2 = norm_pair_qty(q1_raw, q2_raw, factor)
                tr_q1, tr_q2 = -uq1, -uq2
                cur_m -= line_minor
                cur_c -= line_cost
            elif mov in ("02", "04"):
                tr_q1, tr_q2 = norm_pair_qty(q1_raw, q2_raw, factor)
                cur_m += line_minor
                cur_c += line_cost
            elif mov == "31":
                in_c = line_cost
                cur_c += line_cost
                fwh_disp = ""
            elif mov == "32":
                out_c = line_cost
                cur_c -= line_cost
                twh_disp = ""
            elif mov.startswith("1"):
                in_q1, in_q2 = norm_pair_qty(q1_raw, q2_raw, factor)
                in_c = line_cost
                cur_m += line_minor
                cur_c += line_cost
                fwh_disp = ""
            else:
                out_q1, out_q2 = norm_pair_qty(q1_raw, q2_raw, factor)
                out_c = line_cost
                cur_m -= line_minor
                cur_c -= line_cost
                twh_disp = ""

        running_minor[gk] = cur_m
        running_cost[gk] = round(cur_c, 2)
        group_factors[gk] = factor
        bal_q1, bal_q2 = norm_pair_qty(0, cur_m, factor) if factor > 1 else (cur_m, 0)

        tot_tr1 += tr_q1
        tot_in1 += in_q1
        tot_out1 += out_q1
        tot_in_c += in_c
        tot_out_c += out_c
        ic_cls = (r["item_class"] or (r["item_code"][:1] if r["item_code"] else ""))[:1]
        if ic_cls in class_totals:
            signed_c = line_cost if (mov.startswith("1") or mov in ("00", "02", "04", "31")) else -line_cost
            class_totals[ic_cls] = round(class_totals[ic_cls] + signed_c, 2)

        items.append({
            "company_code": r["company_code"],
            "branch_code": r["branch_code"],
            "doc_date": int(r["doc_date"] or 0),
            "doc_date_formatted": format_as400_date(r["doc_date"]),
            "doc_code": r["doc_code"],
            "doc_no": int(r["doc_no"] or 0),
            "seq_no": int(r["seq_no"] or 0),
            "mov_type": mov,
            "mov_name": r["mov_name"],
            "mov_name_en": r["mov_name_en"],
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
            "from_wh": fwh_disp,
            "from_wh_name": r["from_wh_name"],
            "to_wh": twh_disp,
            "to_wh_name": r["to_wh_name"],
            "cvt_qty": float(factor),
            "unit": r["unit"],
            "unit2": r["unit2"],
            "unit_en": r["unit_en"],
            "unit2_en": r["unit2_en"],
            "transfer_qty1": float(tr_q1),
            "transfer_qty2": float(tr_q2),
            "in_qty": float(in_q1),
            "in_qty2": float(in_q2),
            "in_cost": round(in_c, 2),
            "out_qty": float(out_q1),
            "out_qty2": float(out_q2),
            "out_cost": round(out_c, 2),
            "balance_qty": float(bal_q1),
            "balance_qty2": float(bal_q2),
            "balance_cost": round(cur_c, 2),
            "qty_raw1": float(q1_raw),
            "qty_raw2": float(q2_raw),
            "cost_raw": line_cost,
            "description": r["description"],
        })

    veh_summary = _build_mov_summary(items, mv_map, True)
    oth_summary = _build_mov_summary(items, mv_map, False)
    net_bal_q = sum(
        (norm_pair_qty(0, m, group_factors[gk])[0] if group_factors[gk] > 1 else m)
        for gk, m in running_minor.items()
    )
    net_bal_c = round(sum(running_cost.values()), 2)

    return {
        "select_type": eff_sel,
        "lot": eff_lot,
        "month_year": month_year or "",
        "total": len(items),
        "total_transfer_qty": tot_tr1,
        "total_in_qty": tot_in1,
        "total_out_qty": tot_out1,
        "total_in_cost": round(tot_in_c, 2),
        "total_out_cost": round(tot_out_c, 2),
        "total_balance_qty": float(net_bal_q),
        "total_balance_cost": net_bal_c,
        "class_totals": class_totals,
        "vehicle_mov_summary": veh_summary,
        "other_mov_summary": oth_summary,
        "items": items[offset: offset + limit],
    }
