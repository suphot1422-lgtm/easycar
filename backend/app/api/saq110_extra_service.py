"""SAQ110 Extra Inquiries: F11 (สรุปยอดขายตามสินค้า 12 เดือน) & F13 (ต้นทุนสินค้า)."""
from typing import Any, Dict, List, Optional
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.api.saq110_service import THAI_MONTHS, _apply_common_filters


def fetch_saq110_f11_product_12m(
    db: Session,
    mm: int,
    yy: int,
    company_code: Optional[str] = None,
    branch_code: Optional[str] = None,
    customer_code: Optional[str] = None,
    product_code: Optional[str] = None,
    frame_no: Optional[str] = None,
) -> Dict[str, Any]:
    """F11: สรุปยอดขายตามสินค้า 12 เดือน (ปริมาณ/มูลค่าขาย-รับคืน-ยอดสุทธิ)"""
    conds = ["COALESCE(NULLIF(TRIM(m.\"STSSM1\"), ''), 'A') = 'A'", 'm."YARSM1" = :yy']
    p: Dict[str, Any] = {"yy": yy}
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
    row = db.execute(text(f'SELECT {", ".join(cols)} FROM iszdta."BIKSM1" m WHERE {" AND ".join(conds)}'), p).mappings().first() or {}

    items: List[Dict[str, Any]] = []
    tot_sq1 = tot_sq2 = tot_rq1 = tot_rq2 = 0
    tot_s = tot_r = 0.0
    for i in range(1, 13):
        sq1 = int(row.get(f"sq1_{i:02d}") or 0)
        sq2 = int(row.get(f"sq2_{i:02d}") or 0)
        s_amt = round(float(row.get(f"s_{i:02d}") or 0.0), 2)
        rq1 = int(row.get(f"rq1_{i:02d}") or 0)
        rq2 = int(row.get(f"rq2_{i:02d}") or 0)
        r_amt = round(float(row.get(f"t_{i:02d}") or 0.0), 2)
        net = round(s_amt - r_amt, 2)
        rpct = round((r_amt * 100.0 / s_amt), 2) if s_amt > 0 else 0.0
        tot_sq1 += sq1; tot_sq2 += sq2; tot_s += s_amt
        tot_rq1 += rq1; tot_rq2 += rq2; tot_r += r_amt
        items.append({
            "month_no": f"{i:02d}",
            "month_name": THAI_MONTHS[i],
            "sales_qty1": sq1,
            "sales_qty2": sq2,
            "sales_amount": s_amt,
            "ret_qty1": rq1,
            "ret_qty2": rq2,
            "ret_amount": r_amt,
            "net_sales": net,
            "ret_pct": rpct,
        })
    tot_net = round(tot_s - tot_r, 2)
    tot_rpct = round((tot_r * 100.0 / tot_s), 2) if tot_s > 0 else 0.0
    return {
        "tab": "F11",
        "year_ad": f"20{yy:02d}",
        "year_be": f"{2500 + yy + 43}",
        "total": 12,
        "tot_sales_qty1": tot_sq1,
        "tot_sales_qty2": tot_sq2,
        "tot_sales_amount": round(tot_s, 2),
        "tot_ret_qty1": tot_rq1,
        "tot_ret_qty2": tot_rq2,
        "tot_ret_amount": round(tot_r, 2),
        "tot_net_sales": tot_net,
        "tot_ret_pct": tot_rpct,
        "items": items,
    }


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
