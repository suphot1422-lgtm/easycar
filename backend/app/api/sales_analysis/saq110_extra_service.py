"""SAQ110 Extra Inquiries: F11 (สรุปยอดขายตามสินค้า 12 เดือน) & F13 (ต้นทุนสินค้า)."""
from typing import Any, Dict, List, Optional
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.api.sales_analysis.saq110_service import THAI_MONTHS, _apply_common_filters


def _query_sm1_year_totals(
    db: Session,
    target_yy: int,
    company_code: Optional[str] = None,
    branch_code: Optional[str] = None,
    customer_code: Optional[str] = None,
    product_code: Optional[str] = None,
    frame_no: Optional[str] = None,
) -> Dict[str, Any]:
    """Query monthly quantities and amounts from BIKSM1 for a given 2-digit year."""
    conds = ["COALESCE(NULLIF(TRIM(m.\"STSSM1\"), ''), 'A') = 'A'", 'm."YARSM1" = :yy']
    p: Dict[str, Any] = {"yy": target_yy}
    _apply_common_filters(conds, p, 'm."CMPSM1"', 'm."BRNSM1"', company_code, branch_code)
    if customer_code and customer_code.strip():
        conds.append('TRIM(m."CNOSM1") ILIKE :cno')
        p["cno"] = f"%{customer_code.strip()}%"
    if product_code and product_code.strip():
        conds.append('TRIM(m."ITNSM1") ILIKE :prd')
        p["prd"] = f"%{product_code.strip()}%"
    if frame_no and frame_no.strip():
        conds.append('TRIM(m."SERSM1") ILIKE :ser')
        p["ser"] = f"%{frame_no.strip()}%"

    cols = []
    for i in range(1, 13):
        cols.append(
            f'COALESCE(SUM(m."Q{i:02d}SM1"), 0) AS sq1_{i:02d}, '
            f'COALESCE(SUM(m."Q{i + 12:02d}SM1"), 0) AS sq2_{i:02d}, '
            f'COALESCE(SUM(m."S{i:02d}SM1"), 0) AS s_{i:02d}, '
            f'COALESCE(SUM(m."R{i:02d}SM1"), 0) AS rq1_{i:02d}, '
            f'COALESCE(SUM(m."R{i + 12:02d}SM1"), 0) AS rq2_{i:02d}, '
            f'COALESCE(SUM(m."T{i:02d}SM1"), 0) AS t_{i:02d}'
        )
    row = db.execute(
        text(f'SELECT {", ".join(cols)} FROM iszdta."BIKSM1" m WHERE {" AND ".join(conds)}'),
        p,
    ).mappings().first()
    return dict(row) if row else {}


def fetch_saq110_12m_yoy_summary(
    db: Session,
    tab_code: str,
    mm: int,
    yy: int,
    company_code: Optional[str] = None,
    branch_code: Optional[str] = None,
    customer_code: Optional[str] = None,
    product_code: Optional[str] = None,
    frame_no: Optional[str] = None,
) -> Dict[str, Any]:
    """F7/F11: สรุปยอดขาย 12 เดือน เปรียบเทียบปีปัจจุบัน vs ปีก่อนหน้า"""
    prev_yy = (yy - 1) % 100
    eff_cust = customer_code if tab_code == "F7" else None
    eff_prod = product_code if tab_code == "F11" else None
    cur_row = _query_sm1_year_totals(db, yy, company_code, branch_code, eff_cust, eff_prod, None)
    last_row = _query_sm1_year_totals(db, prev_yy, company_code, branch_code, eff_cust, eff_prod, None)

    items: List[Dict[str, Any]] = []
    tot_cur_sq1 = tot_cur_sq2 = tot_cur_rq1 = tot_cur_rq2 = 0
    tot_cur_s = tot_cur_r = 0.0
    tot_last_sq1 = tot_last_sq2 = tot_last_rq1 = tot_last_rq2 = 0
    tot_last_s = tot_last_r = 0.0

    for i in range(1, 13):
        c_sq1 = int(cur_row.get(f"sq1_{i:02d}") or 0)
        c_sq2 = int(cur_row.get(f"sq2_{i:02d}") or 0)
        c_s = round(float(cur_row.get(f"s_{i:02d}") or 0.0), 2)
        c_rq1 = int(cur_row.get(f"rq1_{i:02d}") or 0)
        c_rq2 = int(cur_row.get(f"rq2_{i:02d}") or 0)
        c_r = round(float(cur_row.get(f"t_{i:02d}") or 0.0), 2)
        c_net = round(c_s - c_r, 2)

        l_sq1 = int(last_row.get(f"sq1_{i:02d}") or 0)
        l_sq2 = int(last_row.get(f"sq2_{i:02d}") or 0)
        l_s = round(float(last_row.get(f"s_{i:02d}") or 0.0), 2)
        l_rq1 = int(last_row.get(f"rq1_{i:02d}") or 0)
        l_rq2 = int(last_row.get(f"rq2_{i:02d}") or 0)
        l_r = round(float(last_row.get(f"t_{i:02d}") or 0.0), 2)
        l_net = round(l_s - l_r, 2)
        rpct = round((c_r * 100.0 / c_s), 2) if c_s > 0 else 0.0

        tot_cur_sq1 += c_sq1; tot_cur_sq2 += c_sq2; tot_cur_s += c_s
        tot_cur_rq1 += c_rq1; tot_cur_rq2 += c_rq2; tot_cur_r += c_r
        tot_last_sq1 += l_sq1; tot_last_sq2 += l_sq2; tot_last_s += l_s
        tot_last_rq1 += l_rq1; tot_last_rq2 += l_rq2; tot_last_r += l_r

        items.append({
            "month_no": f"{i:02d}",
            "month_name": THAI_MONTHS[i],
            "cur_sales_qty1": c_sq1, "cur_sales_qty2": c_sq2, "cur_sales_amount": c_s,
            "cur_ret_qty1": c_rq1, "cur_ret_qty2": c_rq2, "cur_ret_amount": c_r, "cur_net_amount": c_net,
            "last_sales_qty1": l_sq1, "last_sales_qty2": l_sq2, "last_sales_amount": l_s,
            "last_ret_qty1": l_rq1, "last_ret_qty2": l_rq2, "last_ret_amount": l_r, "last_net_amount": l_net,
            "sales_qty1": c_sq1, "sales_qty2": c_sq2, "sales_amount": c_s,
            "ret_qty1": c_rq1, "ret_qty2": c_rq2, "ret_amount": c_r,
            "net_sales": c_net, "ret_pct": rpct,
        })
    tot_cur_net = round(tot_cur_s - tot_cur_r, 2)
    tot_last_net = round(tot_last_s - tot_last_r, 2)
    tot_rpct = round((tot_cur_r * 100.0 / tot_cur_s), 2) if tot_cur_s > 0 else 0.0
    return {
        "tab": tab_code,
        "current_year": f"20{yy:02d}",
        "last_year": f"20{prev_yy:02d}",
        "year_ad": f"20{yy:02d}",
        "year_be": f"{2500 + yy + 43}",
        "total": 12,
        "tot_cur_sales_qty1": tot_cur_sq1, "tot_cur_sales_qty2": tot_cur_sq2,
        "tot_cur_sales_amount": round(tot_cur_s, 2),
        "tot_cur_ret_qty1": tot_cur_rq1, "tot_cur_ret_qty2": tot_cur_rq2,
        "tot_cur_ret_amount": round(tot_cur_r, 2), "tot_cur_net_amount": tot_cur_net,
        "tot_last_sales_qty1": tot_last_sq1, "tot_last_sales_qty2": tot_last_sq2,
        "tot_last_sales_amount": round(tot_last_s, 2),
        "tot_last_ret_qty1": tot_last_rq1, "tot_last_ret_qty2": tot_last_rq2,
        "tot_last_ret_amount": round(tot_last_r, 2), "tot_last_net_amount": tot_last_net,
        "tot_sales_qty1": tot_cur_sq1, "tot_sales_qty2": tot_cur_sq2,
        "tot_sales_amount": round(tot_cur_s, 2),
        "tot_ret_qty1": tot_cur_rq1, "tot_ret_qty2": tot_cur_rq2,
        "tot_ret_amount": round(tot_cur_r, 2), "tot_net_sales": tot_cur_net,
        "tot_ret_pct": tot_rpct,
        "items": items,
    }


def fetch_saq110_f11_product_12m(
    db: Session, mm: int, yy: int, company_code: Optional[str] = None,
    branch_code: Optional[str] = None, customer_code: Optional[str] = None,
    product_code: Optional[str] = None, frame_no: Optional[str] = None,
) -> Dict[str, Any]:
    """F11 wrapper calling shared 12-month YoY summary."""
    return fetch_saq110_12m_yoy_summary(
        db, "F11", mm, yy, company_code, branch_code, customer_code, product_code, frame_no
    )


def fetch_saq110_f13_product_cost(
    db: Session,
    mm: int,
    yy: int,
    company_code: Optional[str] = None,
    branch_code: Optional[str] = None,
    customer_code: Optional[str] = None,
    product_code: Optional[str] = None,
    frame_no: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = 500,
    offset: int = 0,
) -> Dict[str, Any]:
    """F13: ต้นทุนสินค้าจาก BIKMP2 (โครงสร้างเดียวกับ PAQ110C F14 สรุปยอดคัสซี)."""
    yy_f14 = f"{yy:02d}"
    conds = ['LEFT(LPAD(CAST(m."PDTMP2" AS TEXT), 6, \'0\'), 2) = :yy_f14']
    p: Dict[str, Any] = {"yy_f14": yy_f14, "limit": limit, "offset": offset}
    _apply_common_filters(conds, p, 'm."CMPMP2"', 'm."BRNMP2"', company_code, branch_code)

    if frame_no and frame_no.strip():
        conds.append('TRIM(m."SERMP2") ILIKE :ser')
        p["ser"] = f"%{frame_no.strip()}%"
    elif customer_code and customer_code.strip():
        conds.append("""TRIM(m."SERMP2") IN (
            SELECT DISTINCT TRIM("SERSM1") FROM iszdta."BIKSM1" WHERE TRIM("CNOSM1") ILIKE :cno AND TRIM(COALESCE("SERSM1", '')) != ''
            UNION
            SELECT DISTINCT TRIM("SERSM3") FROM iszdta."BIKSM3" WHERE TRIM("CNOSM3") ILIKE :cno AND TRIM(COALESCE("SERSM3", '')) != ''
            UNION
            SELECT DISTINCT TRIM("SERSTY") FROM iszdta."BIKSTY" WHERE TRIM("CNOSTY") ILIKE :cno AND TRIM(COALESCE("SERSTY", '')) != ''
        )""")
        p["cno"] = f"%{customer_code.strip()}%"

    if product_code and product_code.strip():
        conds.append('TRIM(m."ITNMP2") ILIKE :prd')
        p["prd"] = f"%{product_code.strip()}%"
    if search and search.strip():
        conds.append(
            '(TRIM(m."SERMP2") ILIKE :s OR TRIM(m."ITNMP2") ILIKE :s '
            'OR TRIM(m."VNOMP2") ILIKE :s OR TRIM(COALESCE(p."TN1PM1", \'\')) ILIKE :s)'
        )
        p["s"] = f"%{search.strip()}%"

    sql = text(f"""
        SELECT
            COALESCE(NULLIF(TRIM(m."SERMP2"), ''), '-') AS frame_no,
            COALESCE(NULLIF(TRIM(s."SNOSTY"), ''), '-') AS engine_no,
            TRIM(m."ITNMP2") AS item_code,
            COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), TRIM(m."ITNMP2")) AS item_name,
            COALESCE(NULLIF(TRIM(p."ITCPM1"), ''), '-') AS item_class,
            '-' AS color_code,
            '-' AS color_name,
            TRIM(m."VNOMP2") AS vendor_code,
            COALESCE(NULLIF(TRIM(v."TNMVM1"), ''), TRIM(m."VNOMP2")) AS vendor_name,
            LPAD(CAST(m."PDTMP2" AS TEXT), 6, '0') AS pdt_raw,
            (COALESCE(m."QT1MP2", 0) - COALESCE(m."RT1MP2", 0)) AS qty1,
            (COALESCE(m."QT2MP2", 0) - COALESCE(m."RT2MP2", 0)) AS qty2,
            (COALESCE(m."CSTMP2", 0) - COALESCE(m."RCTMP2", 0)) AS cost_amount
        FROM iszdta."BIKMP2" m
        LEFT JOIN iszdta."BIKSTY" s ON TRIM(m."SERMP2") = TRIM(s."SERSTY")
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(m."VNOMP2") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(m."ITNMP2") = TRIM(p."ITNPM1")
        WHERE {" AND ".join(conds)}
        ORDER BY TRIM(m."SERMP2") ASC, m."PDTMP2" DESC, TRIM(m."ITNMP2") ASC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(sql, p).mappings().fetchall()
    items: List[Dict[str, Any]] = []
    total_qty1 = 0
    total_qty2 = 0
    total_cost_amount = 0.0
    for r in rows:
        d = dict(r)
        pdt = str(d.get("pdt_raw") or "")
        d["month_year"] = f"{pdt[2:4]}/{pdt[:2]}" if len(pdt) == 6 else "-"
        q1 = int(d.get("qty1") or 0)
        q2 = int(d.get("qty2") or 0)
        cost = round(float(d.get("cost_amount") or 0.0), 2)
        d["qty1"] = q1
        d["qty2"] = q2
        d["cost_amount"] = cost
        total_qty1 += q1
        total_qty2 += q2
        total_cost_amount += cost
        items.append(d)

    tot_cost = round(total_cost_amount, 2)
    return {
        "tab": "F13",
        "current_year": f"20{yy_f14}",
        "total": len(items),
        "total_qty1": total_qty1,
        "total_qty2": total_qty2,
        "total_cost_amount": tot_cost,
        "tot_qty1": total_qty1,
        "tot_qty2": total_qty2,
        "tot_cost_amount": tot_cost,
        "items": items,
    }
