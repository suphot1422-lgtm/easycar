"""
ICR270C Service Engine — รายงานยอดรับและเบิกประจำปี (GD1 / W00 / W01 / Sales Date Summary)
AS/400 Blueprint: ISZLIB/INVSRC (ICR270C, ICP270, ICR270, ICR270PT)
Source: live aggregation over BIKIM2 (DCDIM2 IN ('611','221','115')) matching ICP270.src
"""
from typing import Any, Dict, List, Optional
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.api.inventory.inv_report_common import (
    format_as400_date,
    load_inv_lookups,
    parse_date_to_as400,
)


def get_icr270_options(db: Session) -> Dict[str, Any]:
    lk = load_inv_lookups(db)
    return {"companies": lk["companies"]}


def list_icr270_received_summary(
    db: Session,
    company_code: Optional[str] = "99",
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    product_from: Optional[str] = None,
    product_to: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = 1000,
    offset: int = 0,
) -> Dict[str, Any]:
    """Listing Summary Received Date For Each W/H By Product (GD1, W00, W01, Sales)."""
    params: Dict[str, Any] = {}
    base_conds = [
        '(m."STSIM2" IS NULL OR TRIM(m."STSIM2") != \'I\')',
        "TRIM(m.\"DCDIM2\") IN ('611', '221', '115')",
    ]
    if company_code and company_code.strip() and company_code.strip() != "ALL":
        base_conds.append('TRIM(m."CMPIM2") = :cmp')
        params["cmp"] = company_code.strip()
    if product_from and product_from.strip():
        base_conds.append('TRIM(m."ITNIM2") >= :fp')
        params["fp"] = product_from.strip()
    if product_to and product_to.strip():
        base_conds.append('TRIM(m."ITNIM2") <= :tp')
        params["tp"] = product_to.strip()

    having_conds = ["MAX(CASE WHEN TRIM(m.\"DCDIM2\") = '611' THEN COALESCE(m.\"IDTIM2\", 0) ELSE 0 END) > 0"]
    dt1 = parse_date_to_as400(date_from)
    dt2 = parse_date_to_as400(date_to)
    if dt1:
        having_conds.append("MAX(CASE WHEN TRIM(m.\"DCDIM2\") = '611' THEN COALESCE(m.\"IDTIM2\", 0) ELSE 0 END) >= :dt1")
        params["dt1"] = dt1
    if dt2:
        having_conds.append("MAX(CASE WHEN TRIM(m.\"DCDIM2\") = '611' THEN COALESCE(m.\"IDTIM2\", 0) ELSE 0 END) <= :dt2")
        params["dt2"] = dt2

    outer_conds = ["1=1"]
    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        outer_conds.append("""
            (agg.item_code ILIKE :s
             OR COALESCE(TRIM(p."TN1PM1"), '') ILIKE :s
             OR COALESCE(TRIM(p."EN1PM1"), '') ILIKE :s
             OR agg.frame_no ILIKE :s
             OR COALESCE(TRIM(st."SNOSTY"), '') ILIKE :s
             OR COALESCE(TRIM(ic."TNMCDE"), '') ILIKE :s)
        """)

    base_where = " AND ".join(base_conds)
    having_sql = " AND ".join(having_conds)
    outer_where = " AND ".join(outer_conds)

    sql = text(f"""
        WITH agg AS (
            SELECT
                TRIM(COALESCE(m."CMPIM2", '')) AS company_code,
                TRIM(COALESCE(m."ITNIM2", '')) AS item_code,
                TRIM(COALESCE(m."SERIM2", '')) AS frame_no,
                MAX(TRIM(COALESCE(m."COLIM2", ''))) AS color_code,
                MAX(CASE WHEN TRIM(m."DCDIM2") = '611' THEN COALESCE(m."DNOIM2", 0) ELSE 0 END) AS doc_no,
                MAX(CASE WHEN TRIM(m."DCDIM2") = '611' THEN (COALESCE(m."CT1IM2", 0) + COALESCE(m."CT2IM2", 0)) ELSE 0 END) AS amt_611,
                MAX(COALESCE(m."CT1IM2", 0) + COALESCE(m."CT2IM2", 0)) AS amt_any,
                MAX(CASE WHEN TRIM(m."DCDIM2") = '611' THEN COALESCE(m."IDTIM2", 0) ELSE 0 END) AS gd1_date,
                MAX(CASE WHEN TRIM(m."DCDIM2") = '221' AND TRIM(m."FWHIM2") = 'W00' THEN COALESCE(m."IDTIM2", 0) ELSE 0 END) AS w00_date,
                MAX(CASE WHEN TRIM(m."DCDIM2") = '221' AND TRIM(m."FWHIM2") = 'W01' THEN COALESCE(m."IDTIM2", 0) ELSE 0 END) AS w01_date,
                MAX(CASE WHEN TRIM(m."DCDIM2") = '115' THEN COALESCE(m."IDTIM2", 0) ELSE 0 END) AS sales_date
            FROM iszdta."BIKIM2" m
            WHERE {base_where}
            GROUP BY 1, 2, 3
            HAVING {having_sql}
        )
        SELECT
            agg.company_code,
            agg.item_code,
            COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), NULLIF(TRIM(p."EN1PM1"), ''), agg.item_code) AS item_name,
            COALESCE(NULLIF(TRIM(p."EN1PM1"), ''), NULLIF(TRIM(p."TN1PM1"), ''), agg.item_code) AS item_name_en,
            agg.color_code,
            COALESCE(NULLIF(TRIM(ic."TNMCDE"), ''), agg.color_code, '') AS color_name,
            COALESCE(NULLIF(TRIM(ic."ENMCDE"), ''), NULLIF(TRIM(ic."TNMCDE"), ''), agg.color_code, '') AS color_name_en,
            agg.frame_no,
            COALESCE(TRIM(st."SNOSTY"), '') AS engine_no,
            agg.doc_no,
            CASE WHEN agg.amt_611 != 0 THEN agg.amt_611 ELSE agg.amt_any END AS amount,
            agg.gd1_date,
            agg.w00_date,
            agg.w01_date,
            agg.sales_date
        FROM agg
        LEFT JOIN iszdta."BIKPM1" p ON agg.item_code = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKSTY" st ON agg.frame_no != '' AND agg.frame_no = TRIM(st."SERSTY")
        LEFT JOIN iszdta."BIKCDE" ic ON agg.color_code = TRIM(ic."CNOCDE") AND TRIM(ic."CIDCDE") = 'IC'
        WHERE {outer_where}
        ORDER BY agg.company_code ASC, agg.item_code ASC, agg.frame_no ASC
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items: List[Dict[str, Any]] = []
    prod_map: Dict[str, Dict[str, Any]] = {}
    tot_amt = 0.0
    sold_cnt = w00_cnt = w01_cnt = gd1_only_cnt = 0

    for r in rows:
        amt = round(float(r["amount"] or 0), 2)
        gd1 = int(r["gd1_date"] or 0)
        w00 = int(r["w00_date"] or 0)
        w01 = int(r["w01_date"] or 0)
        sal = int(r["sales_date"] or 0)
        tot_amt += amt
        if sal > 0:
            sold_cnt += 1
        elif w00 > 0:
            w00_cnt += 1
        elif w01 > 0:
            w01_cnt += 1
        else:
            gd1_only_cnt += 1

        ic = r["item_code"]
        if ic not in prod_map:
            prod_map[ic] = {"item_code": ic, "item_name": r["item_name"], "count": 0, "amount": 0.0}
        prod_map[ic]["count"] += 1
        prod_map[ic]["amount"] = round(prod_map[ic]["amount"] + amt, 2)

        items.append({
            "company_code": r["company_code"],
            "item_code": ic,
            "item_name": r["item_name"],
            "item_name_en": r["item_name_en"],
            "color_code": r["color_code"],
            "color_name": r["color_name"],
            "color_name_en": r["color_name_en"],
            "frame_no": r["frame_no"],
            "engine_no": r["engine_no"],
            "doc_no": int(r["doc_no"] or 0),
            "amount": amt,
            "gd1_date": gd1,
            "gd1_date_formatted": format_as400_date(gd1),
            "w00_date": w00,
            "w00_date_formatted": format_as400_date(w00),
            "w01_date": w01,
            "w01_date_formatted": format_as400_date(w01),
            "sales_date": sal,
            "sales_date_formatted": format_as400_date(sal),
        })

    return {
        "total": len(items),
        "total_vehicles": len(items),
        "total_amount": round(tot_amt, 2),
        "sold_count": sold_cnt,
        "in_w00_count": w00_cnt,
        "in_w01_count": w01_cnt,
        "in_gd1_only_count": gd1_only_cnt,
        "product_totals": list(prod_map.values()),
        "items": items[offset: offset + limit],
    }
