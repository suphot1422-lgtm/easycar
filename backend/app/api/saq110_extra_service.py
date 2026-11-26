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
    """F13: วิเคราะห์ต้นทุนสินค้าเทียบยอดขายและกำไรขั้นต้นรายสินค้าในงวดที่เลือก"""
    q1_col, q2_col, s_col = f"Q{mm:02d}SM1", f"Q{mm + 12:02d}SM1", f"S{mm:02d}SM1"
    c_col = f"C{mm:02d}MP1"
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

    sm1_rows = db.execute(text(f"""
        SELECT
            TRIM(COALESCE(m."SERSM1", '')) AS serial_no,
            TRIM(COALESCE(m."ITNSM1", '')) AS product_code,
            TRIM(COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), p."EN1PM1", m."ITNSM1", '')) AS product_name,
            TRIM(COALESCE(p."UT1PM1", '')) AS unit1,
            COALESCE(p."UC1PM1", 0) AS pm1_uc1,
            COALESCE(p."UC2PM1", 0) AS pm1_uc2,
            COALESCE(SUM(m."{q1_col}"), 0) AS qty1,
            COALESCE(SUM(m."{q2_col}"), 0) AS qty2,
            COALESCE(SUM(m."{s_col}"), 0) AS sales_amount
        FROM iszdta."BIKSM1" m
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(m."ITNSM1") = TRIM(p."ITNPM1")
        WHERE {" AND ".join(conds)}
        GROUP BY TRIM(COALESCE(m."SERSM1", '')), TRIM(COALESCE(m."ITNSM1", '')),
                 TRIM(COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), p."EN1PM1", m."ITNSM1", '')),
                 TRIM(COALESCE(p."UT1PM1", '')), COALESCE(p."UC1PM1", 0), COALESCE(p."UC2PM1", 0)
        HAVING COALESCE(SUM(m."{q1_col}"), 0) != 0 OR COALESCE(SUM(m."{q2_col}"), 0) != 0 OR COALESCE(SUM(m."{s_col}"), 0) != 0
    """), p).mappings().fetchall()

    mp1_conds = ['mp."YARMP1" = :yy']
    mp1_p: Dict[str, Any] = {"yy": yy}
    _apply_common_filters(mp1_conds, mp1_p, 'mp."CMPMP1"', 'mp."BRNMP1"', company_code, branch_code)
    annual_cost_expr = " + ".join(f'COALESCE(mp."C{i:02d}MP1", 0)' for i in range(1, 13))
    mp1_rows = db.execute(text(f"""
        SELECT TRIM(COALESCE(mp."SERMP1", '')) AS serial_no, TRIM(COALESCE(mp."ITNMP1", '')) AS product_code,
               COALESCE(SUM(mp."{c_col}"), 0) AS m_cost, COALESCE(SUM({annual_cost_expr}), 0) AS y_cost
        FROM iszdta."BIKMP1" mp
        WHERE {" AND ".join(mp1_conds)}
        GROUP BY TRIM(COALESCE(mp."SERMP1", '')), TRIM(COALESCE(mp."ITNMP1", ''))
    """), mp1_p).mappings().fetchall()
    mp1_map = {(r["serial_no"], r["product_code"]): (float(r["m_cost"] or 0), float(r["y_cost"] or 0)) for r in mp1_rows}

    sm3_conds = ['"YARSM3" = :yy', "COALESCE(NULLIF(TRIM(\"STSSM3\"), ''), 'A') = 'A'"]
    sm3_p: Dict[str, Any] = {"yy": yy}
    _apply_common_filters(sm3_conds, sm3_p, '"CMPSM3"', '"BRNSM3"', company_code, branch_code)
    sm3_rows = db.execute(text(f"""
        SELECT TRIM(COALESCE("SERSM3", '')) AS serial_no, TRIM(COALESCE("PRDSM3", '')) AS product_code,
               COALESCE(SUM(COALESCE("UC1SM3", 0) * COALESCE("SQ1SM3", 0) + COALESCE("UC2SM3", 0) * COALESCE("SQ2SM3", 0)), 0) AS uc_cost
        FROM iszdta."BIKSM3"
        WHERE {" AND ".join(sm3_conds)}
        GROUP BY TRIM(COALESCE("SERSM3", '')), TRIM(COALESCE("PRDSM3", ''))
    """), sm3_p).mappings().fetchall()
    sm3_map = {(r["serial_no"], r["product_code"]): float(r["uc_cost"] or 0) for r in sm3_rows}

    im1_conds = ['TRIM(COALESCE("ITNIM1", \'\')) != \'\'']
    im1_p: Dict[str, Any] = {}
    if company_code and company_code.strip() and company_code.strip().upper() != "ALL":
        im1_conds.append('TRIM("CMPIM1") = :cmp')
        im1_p["cmp"] = company_code.strip()
    im1_rows = db.execute(text(f"""
        SELECT TRIM("ITNIM1") AS product_code,
               COALESCE(SUM("CT1IM1") / NULLIF(SUM("QT1IM1"), 0), 0) AS avg_uc1
        FROM iszdta."BIKIM1"
        WHERE {" AND ".join(im1_conds)}
        GROUP BY TRIM("ITNIM1")
    """), im1_p).mappings().fetchall()
    im1_map = {r["product_code"]: float(r["avg_uc1"] or 0) for r in im1_rows}

    q_s = (search or "").strip().lower()
    grouped: Dict[str, Dict[str, Any]] = {}
    for r in sm1_rows:
        ser, prd = r["serial_no"], r["product_code"]
        pname = r["product_name"] or prd
        if q_s and q_s not in prd.lower() and q_s not in pname.lower():
            continue
        q1, q2 = int(r["qty1"] or 0), int(r["qty2"] or 0)
        sal = round(float(r["sales_amount"] or 0.0), 2)
        m_c, y_c = mp1_map.get((ser, prd), (0.0, 0.0))
        sm3_c = sm3_map.get((ser, prd), 0.0)
        im1_uc = im1_map.get(prd, 0.0)
        pm1_uc1, pm1_uc2 = float(r["pm1_uc1"] or 0.0), float(r["pm1_uc2"] or 0.0)
        if m_c != 0:
            cos = round(m_c, 2)
        elif y_c != 0:
            cos = round(y_c, 2)
        elif sm3_c != 0:
            cos = round(sm3_c, 2)
        elif im1_uc > 0 and q1 != 0:
            cos = round(im1_uc * q1, 2)
        else:
            cos = round(pm1_uc1 * q1 + pm1_uc2 * q2, 2)
        if prd not in grouped:
            grouped[prd] = {
                "product_code": prd, "product_name": pname, "unit1": r["unit1"] or "",
                "qty1": 0, "qty2": 0, "sales_amount": 0.0, "cost_amount": 0.0, "fallback_uc1": im1_uc or pm1_uc1,
            }
        g = grouped[prd]
        g["qty1"] += q1; g["qty2"] += q2
        g["sales_amount"] = round(g["sales_amount"] + sal, 2)
        g["cost_amount"] = round(g["cost_amount"] + cos, 2)

    items: List[Dict[str, Any]] = []
    t_q1 = t_q2 = 0
    t_sal = t_cos = 0.0
    for g in grouped.values():
        q1, q2, sal, cos = g["qty1"], g["qty2"], g["sales_amount"], g["cost_amount"]
        unit_cost = round(cos / q1, 2) if q1 > 0 else round(g["fallback_uc1"], 2)
        avg_up = round(sal / q1, 2) if q1 > 0 else 0.0
        prl = round(sal - cos, 2)
        cpct = round((cos * 100.0 / sal), 2) if sal > 0 else 0.0
        mrg = round((prl * 100.0 / sal), 2) if sal > 0 else 0.0
        t_q1 += q1; t_q2 += q2; t_sal += sal; t_cos += cos
        items.append({
            "product_code": g["product_code"], "product_name": g["product_name"], "unit1": g["unit1"],
            "qty1": q1, "qty2": q2, "unit_cost": unit_cost, "avg_unit_price": avg_up,
            "sales_amount": sal, "cost_amount": cos, "profit_loss": prl, "cost_pct": cpct, "margin_pct": mrg,
        })
    items.sort(key=lambda x: (-x["cost_amount"], -x["sales_amount"], x["product_code"]))
    total_count = len(items)
    sliced = items[offset: offset + limit]
    t_prl = round(t_sal - t_cos, 2)
    t_cpct = round((t_cos * 100.0 / t_sal), 2) if t_sal > 0 else 0.0
    t_mrg = round((t_prl * 100.0 / t_sal), 2) if t_sal > 0 else 0.0
    return {
        "tab": "F13", "month_year": f"{mm:02d}/{yy:02d}", "total": total_count,
        "tot_qty1": t_q1, "tot_qty2": t_q2, "tot_sales_amount": round(t_sal, 2),
        "tot_cost_amount": round(t_cos, 2), "tot_profit_loss": t_prl,
        "tot_cost_pct": t_cpct, "tot_margin_pct": t_mrg, "items": sliced,
    }
