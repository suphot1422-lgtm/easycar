"""
SAQ110C: สอบถามข้อมูลระบบวิเคราะห์ขาย (Inquiry Sales Analysis Information)
AS/400 Source: ISZLIB/SALSRC/SAQ110 + SAQ110S
PostgreSQL Tables (iszdta): BIKSM1, BIKSM3, BIKSW1, BIKSW3, BIKMP1, BIKSTY, BIKCM1, BIKMAS, BIKPM1, BIKCDE, BIKSV1
"""
from typing import Any, Dict, List, Optional, Tuple
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.api.shared.customer_master import fetch_master_customers

THAI_MONTHS: Dict[int, str] = {
    1: "มกราคม", 2: "กุมภาพันธ์", 3: "มีนาคม", 4: "เมษายน",
    5: "พฤษภาคม", 6: "มิถุนายน", 7: "กรกฎาคม", 8: "สิงหาคม",
    9: "กันยายน", 10: "ตุลาคม", 11: "พฤศจิกายน", 12: "ธันวาคม",
}

DOC_TYPES: List[Dict[str, str]] = [
    {"code": "112", "name": "ขายสินค้าทั่วไป"},
    {"code": "115", "name": "ขายรถยนต์"},
    {"code": "131", "name": "เพิ่มหนี้ลูกหนี้"},
    {"code": "151", "name": "ลดหนี้/รับคืนสินค้า"},
    {"code": "171", "name": "รายได้อื่น/บริการ"},
    {"code": "902", "name": "ปรับปรุงลดหนี้"},
]

_DOC_TYPE_LABEL_MAP: Dict[str, str] = {
    "112": "ขายทั่วไป",
    "115": "ขายรถยนต์",
    "131": "เพิ่มหนี้",
    "151": "ลดหนี้/รับคืน",
    "171": "รายได้อื่น",
    "902": "ปรับปรุงลดหนี้",
}


def _get_sales_doc_type_label(doc_code: Optional[str]) -> str:
    code = (doc_code or "").strip()
    if code in _DOC_TYPE_LABEL_MAP:
        return _DOC_TYPE_LABEL_MAP[code]
    return code or "ขายสินค้า"


def format_as400_date(num_date: Optional[Any]) -> str:
    """Format YYMMDD integer/numeric to DD/MM/YY string."""
    if not num_date:
        return ""
    try:
        val = int(num_date)
    except Exception:
        return ""
    if val <= 0:
        return ""
    s = str(val).zfill(6)
    if len(s) == 6:
        return f"{s[4:6]}/{s[2:4]}/{s[0:2]}"
    if len(s) == 8:
        return f"{s[6:8]}/{s[4:6]}/{s[2:4]}"
    return str(val)


def parse_as400_date_yymmdd(date_str: Optional[str]) -> Optional[int]:
    """Parse DD/MM/YY, DD/MM/YYYY, or YYYY-MM-DD into AS/400 YYMMDD integer."""
    if not date_str or not date_str.strip():
        return None
    d = date_str.strip()
    try:
        if "/" in d:
            parts = d.split("/")
            if len(parts) == 3:
                dd = int(parts[0])
                mm = int(parts[1])
                yy = int(parts[2]) % 100
                return yy * 10000 + mm * 100 + dd
        elif "-" in d:
            parts = d.split("-")
            if len(parts) == 3:
                yy = int(parts[0]) % 100
                mm = int(parts[1])
                dd = int(parts[2])
                return yy * 10000 + mm * 100 + dd
        elif len(d) == 6 and d.isdigit():
            return int(d)
    except Exception:
        return None
    return None


def parse_month_year(month_year: Optional[str]) -> Tuple[int, int]:
    """Parse MM/YY (or MM/YYYY) into (mm, yy), defaulting to 01/26 if invalid."""
    raw = (month_year or "").strip()
    if "/" in raw:
        parts = raw.split("/")
        try:
            mm = max(1, min(12, int(parts[0])))
            yy = int(parts[1]) % 100
            return mm, yy
        except Exception:
            pass
    return 1, 26


def _load_customer_map(db: Session) -> Dict[str, Dict[str, str]]:
    """Build combined customer lookup map from BIKCM1, BIKMAS, and BIKSV1 fallback."""
    cmap: Dict[str, Dict[str, str]] = {}

    cm1_rows = db.execute(text("""
        SELECT
            TRIM("CNOCM1") AS code,
            TRIM(COALESCE(NULLIF(TRIM("TNMCM1"), ''), "ENMCM1", '')) AS name,
            TRIM(COALESCE("ENMCM1", '')) AS eng_name,
            TRIM(COALESCE("DTLCM1", '')) AS dtl,
            TRIM(COALESCE("CPSCM1", '')) AS cps
        FROM iszdta."BIKCM1"
        WHERE "CNOCM1" IS NOT NULL AND TRIM("CNOCM1") != ''
    """)).mappings().fetchall()
    for r in cm1_rows:
        c = (r["code"] or "").strip()
        if c:
            cmap[c] = {
                "name": r["name"] or c,
                "eng_name": r["eng_name"] or "",
                "dtl": r["dtl"] or "",
                "cps": r["cps"] or "",
            }

    mas_rows = db.execute(text("""
        SELECT
            TRIM(COALESCE(NULLIF(TRIM(m."ETYMAS"), ''), '1')) || LPAD(CAST(CAST(m."EPNMAS" AS BIGINT) AS TEXT), 6, '0') AS code,
            TRIM(COALESCE(pe."TNMCDE", '')) AS prefix_th,
            TRIM(COALESCE(m."FNMMAS", '')) AS fnm,
            TRIM(COALESCE(m."LNMMAS", '')) AS lnm
        FROM iszdta."BIKMAS" m
        LEFT JOIN LATERAL (
            SELECT p."TNMCDE" FROM iszdta."BIKCDE" p
            WHERE TRIM(p."CIDCDE") = 'PE' AND TRIM(p."CNOCDE") = TRIM(m."PREMAS")
            LIMIT 1
        ) pe ON TRUE
        WHERE m."EPNMAS" IS NOT NULL
    """)).mappings().fetchall()
    for r in mas_rows:
        c = (r["code"] or "").strip()
        if c and c not in cmap:
            full_name = " ".join(p for p in (r["prefix_th"], r["fnm"], r["lnm"]) if p).strip() or c
            cmap[c] = {"name": full_name, "eng_name": "", "dtl": "", "cps": ""}

    sv1_rows = db.execute(text("""
        SELECT TRIM("CNOSV1") AS code, MAX(TRIM(COALESCE("TNMSV1", ''))) AS name
        FROM iszdta."BIKSV1"
        WHERE "CNOSV1" IS NOT NULL AND TRIM("CNOSV1") != ''
          AND "TNMSV1" IS NOT NULL AND TRIM("TNMSV1") != ''
        GROUP BY TRIM("CNOSV1")
    """)).mappings().fetchall()
    for r in sv1_rows:
        c = (r["code"] or "").strip()
        if c and c not in cmap and r["name"]:
            cmap[c] = {"name": r["name"], "eng_name": "", "dtl": "", "cps": ""}

    return cmap


def get_saq110_lookups(db: Session) -> Dict[str, Any]:
    """Return Company, Branch, Department, and Document Type lookups from BIKCDE."""
    cmp_rows = db.execute(text("""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name
        FROM iszdta."BIKCDE"
        WHERE TRIM("CIDCDE") = 'CM' AND TRIM("CNOCDE") != '' AND COALESCE(TRIM("STSCDE"), 'A') = 'A'
        ORDER BY TRIM("CNOCDE")
    """)).mappings().fetchall()

    brn_rows = db.execute(text("""
        SELECT TRIM("CNOCDE") AS full_code, TRIM("TNMCDE") AS name
        FROM iszdta."BIKCDE"
        WHERE TRIM("CIDCDE") = 'BN' AND TRIM("CNOCDE") != '' AND COALESCE(TRIM("STSCDE"), 'A') = 'A'
        ORDER BY TRIM("CNOCDE")
    """)).mappings().fetchall()
    branches: List[Dict[str, str]] = []
    seen_brn = set()
    for r in brn_rows:
        fc = r["full_code"]
        comp = fc[:2] if len(fc) >= 4 else ""
        bcode = fc[2:4] if len(fc) >= 4 else fc
        if (comp, bcode) not in seen_brn:
            seen_brn.add((comp, bcode))
            branches.append({"code": bcode, "name": r["name"], "company_code": comp})

    dep_rows = db.execute(text("""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name
        FROM iszdta."BIKCDE"
        WHERE TRIM("CIDCDE") = 'DP' AND TRIM("CNOCDE") != '' AND COALESCE(TRIM("STSCDE"), 'A') = 'A'
        ORDER BY TRIM("CNOCDE")
    """)).mappings().fetchall()

    return {
        "companies": [dict(r) for r in cmp_rows],
        "branches": branches,
        "departments": [dict(r) for r in dep_rows],
        "doc_types": DOC_TYPES,
    }


def _apply_common_filters(
    conds: List[str],
    params: Dict[str, Any],
    cmp_col: str,
    brn_col: str,
    company_code: Optional[str],
    branch_code: Optional[str],
) -> None:
    if company_code and company_code.strip() and company_code.strip().upper() != "ALL":
        conds.append(f'TRIM({cmp_col}) = :cmp')
        params["cmp"] = company_code.strip()
    if branch_code and branch_code.strip() and branch_code.strip().upper() != "ALL":
        conds.append(f'TRIM({brn_col}) = :brn')
        params["brn"] = branch_code.strip()


def fetch_saq110_inquiry(
    db: Session,
    tab: str = "F3",
    company_code: Optional[str] = None,
    branch_code: Optional[str] = None,
    dept_code: Optional[str] = None,
    doc_code: Optional[str] = None,
    from_date: Optional[str] = None,
    to_date: Optional[str] = None,
    month_year: Optional[str] = "01/26",
    customer_code: Optional[str] = None,
    customer_group: Optional[str] = "ALL",
    product_code: Optional[str] = None,
    frame_no: Optional[str] = None,
    doc_no: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = 500,
    offset: int = 0,
) -> Dict[str, Any]:
    tab_upper = (tab or "F3").strip().upper()
    mm, yy = parse_month_year(month_year)

    # ── F1: CUSSFL — ค้นหาลูกค้า (1=BIKMAS, 2=BIKCM1) ──
    if tab_upper == "F1":
        q_str = (search or customer_code or "").strip()
        rows, total = fetch_master_customers(
            db, search=q_str, customer_group=customer_group or "ALL", limit=limit, offset=offset, include_credit=True
        )
        cm1_extra = db.execute(text("""
            SELECT TRIM("CNOCM1") AS code, TRIM(COALESCE("ENMCM1", '')) AS eng_name,
                   TRIM(COALESCE("DTLCM1", '')) AS dtl, TRIM(COALESCE("CPSCM1", '')) AS cps
            FROM iszdta."BIKCM1"
            WHERE "CNOCM1" IS NOT NULL AND TRIM("CNOCM1") != ''
        """)).mappings().fetchall()
        extra_map = {r["code"]: dict(r) for r in cm1_extra}

        sm1_totals = db.execute(text("""
            SELECT TRIM("CNOSM1") AS code,
                   COALESCE(SUM(COALESCE("S01SM1",0)+COALESCE("S02SM1",0)+COALESCE("S03SM1",0)+COALESCE("S04SM1",0)+
                                COALESCE("S05SM1",0)+COALESCE("S06SM1",0)+COALESCE("S07SM1",0)+COALESCE("S08SM1",0)+
                                COALESCE("S09SM1",0)+COALESCE("S10SM1",0)+COALESCE("S11SM1",0)+COALESCE("S12SM1",0)), 0) AS total_sales
            FROM iszdta."BIKSM1"
            GROUP BY TRIM("CNOSM1")
        """)).mappings().fetchall()
        sales_map = {r["code"]: float(r["total_sales"] or 0) for r in sm1_totals}

        items = []
        for r in rows:
            code = r["customer_code"]
            ext = extra_map.get(code, {})
            items.append({
                "customer_code": code,
                "customer_code_formatted": r.get("customer_code_formatted", code),
                "customer_name": r.get("customer_name", code),
                "eng_name": ext.get("eng_name") or r.get("eng_name") or "",
                "customer_group": r.get("customer_group", ""),
                "customer_group_label": r.get("customer_group_label", ""),
                "dtl": ext.get("dtl") or "",
                "cps": ext.get("cps") or r.get("customer_group", ""),
                "credit_days": r.get("credit_days", 30),
                "source": r.get("source", ""),
                "total_sales": round(sales_map.get(code, 0.0), 2),
            })
        return {"tab": "F1", "total": total, "items": items}

    # ── F2: PRDSFL — ค้นหาสินค้า ──
    if tab_upper == "F2":
        conds = ["COALESCE(NULLIF(TRIM(p.\"STSPM1\"), ''), 'A') != 'I'"]
        p_f2: Dict[str, Any] = {"limit": limit, "offset": offset}
        q_str = (search or product_code or "").strip()
        if q_str:
            conds.append("""(
                TRIM(p."ITNPM1") ILIKE :q OR TRIM(COALESCE(p."TN1PM1", '')) ILIKE :q
                OR TRIM(COALESCE(p."EN1PM1", '')) ILIKE :q OR TRIM(COALESCE(p."ITCPM1", '')) ILIKE :q
            )""")
            p_f2["q"] = f"%{q_str}%"
        sql = text(f"""
            SELECT
                TRIM(p."ITNPM1") AS product_code,
                TRIM(COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), p."EN1PM1", p."ITNPM1")) AS product_name,
                TRIM(COALESCE(p."EN1PM1", '')) AS eng_name,
                TRIM(COALESCE(p."ITCPM1", '')) AS item_class,
                COALESCE(p."CVTPM1", 1) AS conv_qty,
                TRIM(COALESCE(p."UT1PM1", '')) AS unit1,
                TRIM(COALESCE(p."UT2PM1", '')) AS unit2,
                TRIM(COALESCE(p."CHSPM1", '')) AS chs_code
            FROM iszdta."BIKPM1" p
            WHERE {" AND ".join(conds)}
            ORDER BY TRIM(p."ITNPM1") ASC
            LIMIT :limit OFFSET :offset
        """)
        rows = [dict(r) for r in db.execute(sql, p_f2).mappings().fetchall()]
        return {"tab": "F2", "total": len(rows), "items": rows}

    # ── SERIAL_LOOKUP: ค้นหาเลขที่งาน / เลขคัสซี ──
    if tab_upper == "SERIAL_LOOKUP":
        cmap = _load_customer_map(db)
        q_str = (search or frame_no or "").strip().lower()
        sty_rows = db.execute(text("""
            SELECT TRIM("SERSTY") AS serial_no, TRIM(COALESCE("TATSTY", "EATSTY", '')) AS desc_th,
                   TRIM(COALESCE("CNOSTY", '')) AS customer_code, TRIM(COALESCE("STSSTY", 'A')) AS status
            FROM iszdta."BIKSTY"
            WHERE "SERSTY" IS NOT NULL AND TRIM("SERSTY") != ''
        """)).mappings().fetchall()
        sm3_rows = db.execute(text("""
            SELECT DISTINCT ON (TRIM(m."SERSM3"))
                TRIM(m."SERSM3") AS serial_no,
                TRIM(m."PRDSM3") AS product_code,
                TRIM(COALESCE(p."TN1PM1", m."PRDSM3", '')) AS product_name,
                TRIM(COALESCE(m."CNOSM3", '')) AS customer_code,
                COALESCE(NULLIF(m."SDTSM3", 0), m."IDTSM3", 0) AS sale_date
            FROM iszdta."BIKSM3" m
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(m."PRDSM3") = TRIM(p."ITNPM1")
            WHERE m."SERSM3" IS NOT NULL AND TRIM(m."SERSM3") != ''
            ORDER BY TRIM(m."SERSM3"), COALESCE(NULLIF(m."SDTSM3", 0), m."IDTSM3", 0) DESC
        """)).mappings().fetchall()
        merged: Dict[str, Dict[str, Any]] = {}
        for r in sm3_rows:
            ser = r["serial_no"]
            cno = r["customer_code"]
            merged[ser] = {
                "serial_no": ser,
                "product_code": r["product_code"] or "",
                "product_name": r["product_name"] or "",
                "customer_code": cno,
                "customer_name": cmap.get(cno, {}).get("name", cno) if cno else "",
                "sale_date_formatted": format_as400_date(r["sale_date"]),
            }
        for r in sty_rows:
            ser = r["serial_no"]
            cno = r["customer_code"]
            if ser not in merged:
                merged[ser] = {
                    "serial_no": ser, "product_code": "", "product_name": r["desc_th"] or "",
                    "customer_code": cno, "customer_name": cmap.get(cno, {}).get("name", cno) if cno else "",
                    "sale_date_formatted": "",
                }
            elif not merged[ser]["product_name"] and r["desc_th"]:
                merged[ser]["product_name"] = r["desc_th"]
        items = list(merged.values())
        if q_str:
            items = [
                it for it in items
                if q_str in it["serial_no"].lower()
                or q_str in it["product_code"].lower()
                or q_str in it["product_name"].lower()
                or q_str in it["customer_name"].lower()
            ]
        items.sort(key=lambda x: x["serial_no"])
        return {"tab": "SERIAL_LOOKUP", "total": len(items), "items": items[:limit]}

    # ── F3 (DTESFL) & F4 (SDTSFL): รายละเอียดขายตามวันที่ / เลขงาน-วันที่ ──
    if tab_upper in ("F3", "F4"):
        cmap = _load_customer_map(db)
        conds = ["COALESCE(NULLIF(TRIM(m.\"STSSM3\"), ''), 'A') = 'A'"]
        p: Dict[str, Any] = {"limit": limit, "offset": offset}
        _apply_common_filters(conds, p, 'm."CMPSM3"', 'm."BRNSM3"', company_code, branch_code)

        if dept_code and dept_code.strip() and dept_code.strip().upper() != "ALL":
            conds.append('TRIM(m."DEPSM3") = :dep')
            p["dep"] = dept_code.strip()
        if doc_code and doc_code.strip() and doc_code.strip().upper() != "ALL":
            conds.append('TRIM(m."DCDSM3") = :dcd')
            p["dcd"] = doc_code.strip()
        d_from = parse_as400_date_yymmdd(from_date)
        d_to = parse_as400_date_yymmdd(to_date)
        eff_date_expr = 'COALESCE(NULLIF(m."SDTSM3", 0), m."IDTSM3", 0)'
        if d_from:
            conds.append(f"{eff_date_expr} >= :d_from")
            p["d_from"] = d_from
        if d_to:
            conds.append(f"{eff_date_expr} <= :d_to")
            p["d_to"] = d_to
        if customer_code and customer_code.strip():
            conds.append('TRIM(m."CNOSM3") ILIKE :cno')
            p["cno"] = f"%{customer_code.strip()}%"
        if product_code and product_code.strip():
            conds.append('TRIM(m."PRDSM3") ILIKE :prd')
            p["prd"] = f"%{product_code.strip()}%"
        if frame_no and frame_no.strip():
            conds.append('TRIM(m."SERSM3") ILIKE :ser')
            p["ser"] = f"%{frame_no.strip()}%"
        if doc_no and doc_no.strip():
            conds.append('(CAST(m."DNOSM3" AS TEXT) ILIKE :dno OR CAST(COALESCE(m."RNOSM3", 0) AS TEXT) ILIKE :dno)')
            p["dno"] = f"%{doc_no.strip()}%"
        if search and search.strip():
            conds.append("""(
                TRIM(COALESCE(m."SERSM3", '')) ILIKE :s OR TRIM(COALESCE(m."PRDSM3", '')) ILIKE :s
                OR TRIM(COALESCE(p."TN1PM1", '')) ILIKE :s OR TRIM(COALESCE(m."CNOSM3", '')) ILIKE :s
                OR CAST(m."DNOSM3" AS TEXT) ILIKE :s OR CAST(COALESCE(m."RNOSM3", 0) AS TEXT) ILIKE :s
            )""")
            p["s"] = f"%{search.strip()}%"

        order_by = (
            f'TRIM(COALESCE(m."CNOSM3", \'\')) ASC, TRIM(COALESCE(m."PRDSM3", \'\')) ASC, {eff_date_expr} ASC, m."DNOSM3" ASC, TRIM(COALESCE(m."DCDSM3", \'\')) ASC, m."SEQSM3" ASC'
            if tab_upper == "F3"
            else f'TRIM(COALESCE(m."SERSM3", \'\')) ASC, {eff_date_expr} ASC, TRIM(COALESCE(m."PRDSM3", \'\')) ASC, m."DNOSM3" ASC, m."SEQSM3" ASC'
        )
        sql = text(f"""
            SELECT
                {eff_date_expr} AS eff_date,
                TRIM(COALESCE(m."CMPSM3", '99')) AS company_code,
                TRIM(COALESCE(m."BRNSM3", '00')) AS branch_code,
                TRIM(COALESCE(m."DEPSM3", '')) AS dept_code,
                TRIM(COALESCE(m."DCDSM3", '')) AS doc_code,
                CAST(COALESCE(m."DNOSM3", 0) AS TEXT) AS doc_no,
                COALESCE(CAST(NULLIF(m."RNOSM3", 0) AS TEXT), '') AS ref_no,
                TRIM(COALESCE(m."SERSM3", '')) AS serial_no,
                TRIM(COALESCE(m."PRDSM3", '')) AS product_code,
                TRIM(COALESCE(m."COLSM3", '')) AS color_code,
                TRIM(COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), p."EN1PM1", m."PRDSM3", '')) AS product_name,
                TRIM(COALESCE(m."CNOSM3", '')) AS customer_code,
                COALESCE(m."SQ1SM3", 0) AS qty1,
                COALESCE(m."SQ2SM3", 0) AS qty2,
                COALESCE(m."UP1SM3", 0) AS unit_price1,
                COALESCE(m."UP2SM3", 0) AS unit_price2,
                COALESCE(m."UC1SM3", 0) AS unit_cost1,
                COALESCE(NULLIF(m."CYRSM3", 0), 1) AS exch_rate,
                COALESCE(m."VAMSM3", 0) AS vat_amount,
                TRIM(COALESCE(m."SHPSM3", '')) AS salesman_code
            FROM iszdta."BIKSM3" m
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(m."PRDSM3") = TRIM(p."ITNPM1")
            WHERE {" AND ".join(conds)}
            ORDER BY {order_by}
            LIMIT :limit OFFSET :offset
        """)
        rows = db.execute(sql, p).mappings().fetchall()
        items: List[Dict[str, Any]] = []
        tot_q1 = tot_q2 = 0
        tot_sales_q1 = tot_sales_q2 = tot_ret_q1 = tot_ret_q2 = 0
        tot_sales = tot_sales_amt = tot_ret_amt = 0.0
        for r in rows:
            q1 = int(r["qty1"] or 0)
            q2 = int(r["qty2"] or 0)
            up1 = float(r["unit_price1"] or 0.0)
            up2 = float(r["unit_price2"] or 0.0)
            rate = float(r["exch_rate"] or 1.0)
            raw_amt = round((q1 * up1 + q2 * up2) * rate, 2)
            dcd = (r["doc_code"] or "").strip()
            is_ret = dcd in ("151", "152", "153", "154", "902") or raw_amt < 0 or q1 < 0
            abs_q1, abs_q2, abs_amt = abs(q1), abs(q2), abs(raw_amt)
            s_q1, s_q2, s_amt = (0, 0, 0.0) if is_ret else (abs_q1, abs_q2, abs_amt)
            r_q1, r_q2, r_amt = (abs_q1, abs_q2, abs_amt) if is_ret else (0, 0, 0.0)
            net_amt = round(-abs_amt if is_ret else abs_amt, 2)
            tot_q1 += (-abs_q1 if is_ret else abs_q1)
            tot_q2 += (-abs_q2 if is_ret else abs_q2)
            tot_sales += net_amt
            tot_sales_q1 += s_q1
            tot_sales_q2 += s_q2
            tot_sales_amt += s_amt
            tot_ret_q1 += r_q1
            tot_ret_q2 += r_q2
            tot_ret_amt += r_amt
            cno = r["customer_code"]
            dno_str = str(r["doc_no"] or "").strip()
            items.append({
                "sale_date": int(r["eff_date"] or 0),
                "sale_date_formatted": format_as400_date(r["eff_date"]),
                "company_code": r["company_code"],
                "branch_code": r["branch_code"],
                "dept_code": r["dept_code"],
                "doc_code": dcd,
                "doc_type_label": _get_sales_doc_type_label(dcd),
                "doc_no": dno_str,
                "doc_no_formatted": dno_str.zfill(6) if dno_str.isdigit() else dno_str,
                "ref_no": r["ref_no"],
                "serial_no": r["serial_no"] or "-",
                "product_code": r["product_code"],
                "color_code": r["color_code"] or "-",
                "product_name": r["product_name"] or r["product_code"],
                "customer_code": cno,
                "customer_name": cmap.get(cno, {}).get("name", cno) if cno else "-",
                "qty1": -abs_q1 if is_ret else abs_q1,
                "qty2": -abs_q2 if is_ret else abs_q2,
                "is_return": is_ret,
                "sales_qty1": s_q1,
                "sales_qty2": s_q2,
                "sales_amt": s_amt,
                "ret_qty1": r_q1,
                "ret_qty2": r_q2,
                "ret_amt": r_amt,
                "net_amount": net_amt,
                "unit_price1": round(up1, 2),
                "unit_price2": round(up2, 2),
                "unit_cost1": round(float(r["unit_cost1"] or 0.0), 2),
                "sales_amount": net_amt,
                "vat_amount": round(float(r["vat_amount"] or 0.0), 2),
                "salesman_code": r["salesman_code"],
            })
        return {
            "tab": tab_upper,
            "total": len(items),
            "total_qty1": tot_q1,
            "total_qty2": tot_q2,
            "total_sales": round(tot_sales, 2),
            "total_sales_qty1": tot_sales_q1,
            "total_sales_qty2": tot_sales_q2,
            "total_sales_amount": round(tot_sales_amt, 2),
            "total_ret_qty1": tot_ret_q1,
            "total_ret_qty2": tot_ret_q2,
            "total_ret_amount": round(tot_ret_amt, 2),
            "total_net_amount": round(tot_sales_amt - tot_ret_amt, 2),
            "items": items,
        }

    # ── F5 (SERSFL), F14 (By Product), & F6 (SE1SFL): ยอดขายและรับคืนตามลูกค้า / ตามรหัสสินค้า / รายเดือนตามเลขงาน ──
    if tab_upper in ("F5", "F14", "F6"):
        cmap = _load_customer_map(db)
        q1_col = f'Q{mm:02d}SM1'
        q2_col = f'Q{mm + 12:02d}SM1'
        s_col = f'S{mm:02d}SM1'
        r1_col = f'R{mm:02d}SM1'
        r2_col = f'R{mm + 12:02d}SM1'
        t_col = f'T{mm:02d}SM1'
        conds = [
            "COALESCE(NULLIF(TRIM(m.\"STSSM1\"), ''), 'A') = 'A'",
            'm."YARSM1" = :yy',
        ]
        p = {"yy": yy, "limit": limit, "offset": offset}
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

        group_cols = (
            'TRIM(COALESCE(m."CNOSM1", \'\')), TRIM(COALESCE(m."ITNSM1", \'\')), TRIM(COALESCE(NULLIF(TRIM(p."TN1PM1"), \'\'), p."EN1PM1", m."ITNSM1", \'\'))'
            if tab_upper in ("F5", "F14")
            else 'TRIM(COALESCE(m."SERSM1", \'\')), TRIM(COALESCE(m."ITNSM1", \'\')), TRIM(COALESCE(NULLIF(TRIM(p."TN1PM1"), \'\'), p."EN1PM1", m."ITNSM1", \'\'))'
        )
        cust_sel = 'TRIM(COALESCE(m."CNOSM1", \'\')) AS customer_code,' if tab_upper in ("F5", "F14") else "'' AS customer_code,"
        serial_sel = "'' AS serial_no," if tab_upper in ("F5", "F14") else 'TRIM(COALESCE(m."SERSM1", \'\')) AS serial_no,'
        order_col = (
            "customer_code ASC, product_code ASC"
            if tab_upper == "F5"
            else "product_code ASC, customer_code ASC"
            if tab_upper == "F14"
            else "serial_no ASC, product_code ASC"
        )

        sql = text(f"""
            SELECT
                {cust_sel}
                {serial_sel}
                TRIM(COALESCE(m."ITNSM1", '')) AS product_code,
                TRIM(COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), p."EN1PM1", m."ITNSM1", '')) AS product_name,
                COALESCE(SUM(m."{q1_col}"), 0) AS sales_qty1,
                COALESCE(SUM(m."{q2_col}"), 0) AS sales_qty2,
                COALESCE(SUM(m."{s_col}"), 0) AS sales_amount,
                COALESCE(SUM(m."{r1_col}"), 0) AS ret_qty1,
                COALESCE(SUM(m."{r2_col}"), 0) AS ret_qty2,
                COALESCE(SUM(m."{t_col}"), 0) AS ret_amount
            FROM iszdta."BIKSM1" m
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(m."ITNSM1") = TRIM(p."ITNPM1")
            WHERE {" AND ".join(conds)}
            GROUP BY {group_cols}
            HAVING COALESCE(SUM(m."{q1_col}"), 0) != 0 OR COALESCE(SUM(m."{q2_col}"), 0) != 0
                OR COALESCE(SUM(m."{s_col}"), 0) != 0 OR COALESCE(SUM(m."{r1_col}"), 0) != 0
                OR COALESCE(SUM(m."{r2_col}"), 0) != 0 OR COALESCE(SUM(m."{t_col}"), 0) != 0
            ORDER BY {order_col}
            LIMIT :limit OFFSET :offset
        """)
        rows = db.execute(sql, p).mappings().fetchall()
        items = []
        t_sq1 = t_sq2 = t_rq1 = t_rq2 = 0
        t_samt = t_ramt = 0.0
        for r in rows:
            sq1 = int(r["sales_qty1"] or 0)
            sq2 = int(r["sales_qty2"] or 0)
            samt = round(float(r["sales_amount"] or 0.0), 2)
            rq1 = int(r["ret_qty1"] or 0)
            rq2 = int(r["ret_qty2"] or 0)
            ramt = round(float(r["ret_amount"] or 0.0), 2)
            net = round(samt - ramt, 2)
            ret_pct = round((ramt * 100.0 / samt), 2) if samt > 0 else 0.0
            t_sq1 += sq1
            t_sq2 += sq2
            t_samt += samt
            t_rq1 += rq1
            t_rq2 += rq2
            t_ramt += ramt
            cno = r["customer_code"]
            items.append({
                "customer_code": cno,
                "customer_name": cmap.get(cno, {}).get("name", cno) if cno else "",
                "serial_no": r["serial_no"] or "-",
                "product_code": r["product_code"],
                "product_name": r["product_name"] or r["product_code"],
                "sales_qty1": sq1,
                "sales_qty2": sq2,
                "sales_amount": samt,
                "ret_qty1": rq1,
                "ret_qty2": rq2,
                "ret_amount": ramt,
                "net_amount": net,
                "ret_pct": ret_pct,
            })
        t_net = round(t_samt - t_ramt, 2)
        t_ret_pct = round((t_ramt * 100.0 / t_samt), 2) if t_samt > 0 else 0.0
        return {
            "tab": tab_upper,
            "month_year": f"{mm:02d}/{yy:02d}",
            "total": len(items),
            "tot_sales_qty1": t_sq1,
            "tot_sales_qty2": t_sq2,
            "tot_sales_amount": round(t_samt, 2),
            "tot_ret_qty1": t_rq1,
            "tot_ret_qty2": t_rq2,
            "tot_ret_amount": round(t_ramt, 2),
            "tot_net_amount": t_net,
            "tot_ret_pct": t_ret_pct,
            "items": items,
        }

    # ── F7 / F11: สรุปยอดขาย 12 เดือน เปรียบเทียบปีปัจจุบัน vs ปีก่อนหน้า (โครงสร้างเดียวกับ PAQ110C F8/F9) ──
    if tab_upper in ("F7", "F11"):
        from app.api.sales_analysis.saq110_extra_service import fetch_saq110_12m_yoy_summary
        return fetch_saq110_12m_yoy_summary(
            db, tab_upper, mm, yy, company_code, branch_code, customer_code, product_code, frame_no
        )

    # ── F8 (PRLSFL): กำไร/ขาดทุนตามเลขที่งาน ──
    if tab_upper == "F8":
        q1_col, q2_col, s_col = f'Q{mm:02d}SM1', f'Q{mm + 12:02d}SM1', f'S{mm:02d}SM1'
        c_col = f'C{mm:02d}MP1'
        conds = ["COALESCE(NULLIF(TRIM(m.\"STSSM1\"), ''), 'A') = 'A'", 'm."YARSM1" = :yy']
        p = {"yy": yy, "limit": limit, "offset": offset}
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
                COALESCE(SUM(m."{q1_col}"), 0) AS qty1,
                COALESCE(SUM(m."{q2_col}"), 0) AS qty2,
                COALESCE(SUM(m."{s_col}"), 0) AS sales_amount
            FROM iszdta."BIKSM1" m
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(m."ITNSM1") = TRIM(p."ITNPM1")
            WHERE {" AND ".join(conds)}
            GROUP BY TRIM(COALESCE(m."SERSM1", '')), TRIM(COALESCE(m."ITNSM1", '')), TRIM(COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), p."EN1PM1", m."ITNSM1", ''))
            HAVING COALESCE(SUM(m."{q1_col}"), 0) != 0 OR COALESCE(SUM(m."{q2_col}"), 0) != 0 OR COALESCE(SUM(m."{s_col}"), 0) != 0
            ORDER BY serial_no ASC, product_code ASC
            LIMIT :limit OFFSET :offset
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

        sm3_rows = db.execute(text("""
            SELECT TRIM(COALESCE("SERSM3", '')) AS serial_no, TRIM(COALESCE("PRDSM3", '')) AS product_code,
                   COALESCE(SUM(COALESCE("UC1SM3", 0) * COALESCE("SQ1SM3", 0)), 0) AS uc_cost
            FROM iszdta."BIKSM3"
            WHERE "YARSM3" = :yy AND COALESCE(NULLIF(TRIM("STSSM3"), ''), 'A') = 'A'
            GROUP BY TRIM(COALESCE("SERSM3", '')), TRIM(COALESCE("PRDSM3", ''))
        """), {"yy": yy}).mappings().fetchall()
        sm3_cost_map = {(r["serial_no"], r["product_code"]): float(r["uc_cost"] or 0) for r in sm3_rows}

        items = []
        t_q1 = t_q2 = 0
        t_sal = t_cos = 0.0
        for r in sm1_rows:
            ser, prd = r["serial_no"], r["product_code"]
            q1, q2 = int(r["qty1"] or 0), int(r["qty2"] or 0)
            sal = round(float(r["sales_amount"] or 0.0), 2)
            m_c, y_c = mp1_map.get((ser, prd), (0.0, 0.0))
            cos = round(m_c if m_c != 0 else (y_c if y_c != 0 else sm3_cost_map.get((ser, prd), 0.0)), 2)
            prl = round(sal - cos, 2)
            mrg = round((prl * 100.0 / sal), 2) if sal > 0 else 0.0
            t_q1 += q1; t_q2 += q2; t_sal += sal; t_cos += cos
            items.append({
                "serial_no": ser or "-", "product_code": prd, "product_name": r["product_name"] or prd,
                "qty1": q1, "qty2": q2, "sales_amount": sal, "cost_amount": cos, "profit_loss": prl, "margin_pct": mrg,
            })
        t_prl = round(t_sal - t_cos, 2)
        t_mrg = round((t_prl * 100.0 / t_sal), 2) if t_sal > 0 else 0.0
        return {
            "tab": "F8", "month_year": f"{mm:02d}/{yy:02d}", "total": len(items),
            "tot_qty1": t_q1, "tot_qty2": t_q2, "tot_sales_amount": round(t_sal, 2),
            "tot_cost_amount": round(t_cos, 2), "tot_profit_loss": t_prl, "tot_margin_pct": t_mrg, "items": items,
        }

    # ── F13: ต้นทุนสินค้า ──
    if tab_upper == "F13":
        from app.api.sales_analysis.saq110_extra_service import fetch_saq110_f13_product_cost
        return fetch_saq110_f13_product_cost(db, mm, yy, company_code, branch_code, customer_code, product_code, frame_no, search, limit, offset)

    # ── F9 (TRCSFL): จัดอันดับลูกค้า เปรียบเทียบ 2 ปี ──
    if tab_upper == "F9":
        cmap = _load_customer_map(db)
        conds = ["COALESCE(NULLIF(TRIM(w.\"STSSW1\"), ''), 'A') = 'A'", 'w."YARSW1" = :yy', 'w."CYMSW1" = :mm']
        p = {"yy": yy, "mm": mm, "limit": limit, "offset": offset}
        _apply_common_filters(conds, p, 'w."CMPSW1"', 'w."BRNSW1"', company_code, branch_code)
        if customer_code and customer_code.strip():
            conds.append('TRIM(w."CNOSW1") ILIKE :cno')
            p["cno"] = f"%{customer_code.strip()}%"
        rows = db.execute(text(f"""
            SELECT TRIM(w."CNOSW1") AS customer_code,
                   COALESCE(MIN(NULLIF(w."RK1SW1", 0)), 0) AS cur_rank,
                   COALESCE(SUM(w."SALSW1"), 0) AS cur_month_amt,
                   COALESCE(SUM(w."TSLSW1"), 0) AS cur_ytd_amt,
                   COALESCE(MIN(NULLIF(w."RK2SW1", 0)), 0) AS last_rank,
                   COALESCE(SUM(w."LSLSW1"), 0) AS last_month_amt,
                   COALESCE(SUM(w."LTSSW1"), 0) AS last_ytd_amt
            FROM iszdta."BIKSW1" w
            WHERE {" AND ".join(conds)}
            GROUP BY TRIM(w."CNOSW1")
            ORDER BY CASE WHEN COALESCE(MIN(NULLIF(w."RK1SW1", 0)), 0) > 0 THEN COALESCE(MIN(NULLIF(w."RK1SW1", 0)), 0) ELSE 999999 END ASC,
                     cur_month_amt DESC, cur_ytd_amt DESC
            LIMIT :limit OFFSET :offset
        """), p).mappings().fetchall()
        items = []
        tot_cm = tot_cy = tot_lm = tot_ly = 0.0
        for idx, r in enumerate(rows, 1):
            cno = r["customer_code"]
            cname = cmap.get(cno, {}).get("name", cno)
            if search and search.strip():
                q_s = search.strip().lower()
                if q_s not in cno.lower() and q_s not in cname.lower():
                    continue
            cm, cy = round(float(r["cur_month_amt"] or 0), 2), round(float(r["cur_ytd_amt"] or 0), 2)
            lm, ly = round(float(r["last_month_amt"] or 0), 2), round(float(r["last_ytd_amt"] or 0), 2)
            tot_cm += cm; tot_cy += cy; tot_lm += lm; tot_ly += ly
            items.append({
                "customer_code": cno, "customer_name": cname,
                "cur_rank": int(r["cur_rank"]) if int(r["cur_rank"] or 0) > 0 else idx,
                "cur_month_amt": cm, "cur_ytd_amt": cy,
                "last_rank": int(r["last_rank"] or 0), "last_month_amt": lm, "last_ytd_amt": ly,
            })
        return {
            "tab": "F9", "month_year": f"{mm:02d}/{yy:02d}",
            "current_year": f"20{yy:02d}", "last_year": f"20{(yy - 1) % 100:02d}",
            "total": len(items), "tot_cur_month_amt": round(tot_cm, 2), "tot_cur_ytd_amt": round(tot_cy, 2),
            "tot_last_month_amt": round(tot_lm, 2), "tot_last_ytd_amt": round(tot_ly, 2), "items": items,
        }

    # ── F10 (TRSSFL): จัดอันดับเลขที่งาน / รุ่น ──
    conds = ["COALESCE(NULLIF(TRIM(w.\"STSSW3\"), ''), 'A') = 'A'", 'w."YARSW3" = :yy', 'w."CYMSW3" = :mm']
    p = {"yy": yy, "mm": mm, "limit": limit, "offset": offset}
    _apply_common_filters(conds, p, 'w."CMPSW3"', 'w."BRNSW3"', company_code, branch_code)
    if frame_no and frame_no.strip():
        conds.append('TRIM(w."SERSW3") ILIKE :ser')
        p["ser"] = f"%{frame_no.strip()}%"
    rows = db.execute(text(f"""
        SELECT TRIM(w."SERSW3") AS serial_no,
               COALESCE(MIN(NULLIF(w."RK1SW3", 0)), 0) AS cur_rank,
               COALESCE(SUM(w."SALSW3"), 0) AS cur_month_amt,
               COALESCE(SUM(w."TSLSW3"), 0) AS cur_ytd_amt,
               COALESCE(MAX(NULLIF(TRIM(s."TATSTY"), '')), MAX(NULLIF(TRIM(s."EATSTY"), '')), '') AS sty_name
        FROM iszdta."BIKSW3" w
        LEFT JOIN iszdta."BIKSTY" s ON TRIM(w."SERSW3") = TRIM(s."SERSTY")
        WHERE {" AND ".join(conds)}
        GROUP BY TRIM(w."SERSW3")
        ORDER BY CASE WHEN COALESCE(MIN(NULLIF(w."RK1SW3", 0)), 0) > 0 THEN COALESCE(MIN(NULLIF(w."RK1SW3", 0)), 0) ELSE 999999 END ASC,
                 cur_month_amt DESC, cur_ytd_amt DESC
        LIMIT :limit OFFSET :offset
    """), p).mappings().fetchall()
    prd_rows = db.execute(text("""
        SELECT DISTINCT ON (TRIM(m."SERSM3")) TRIM(m."SERSM3") AS serial_no, TRIM(m."PRDSM3") AS product_code,
               TRIM(COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), p."EN1PM1", m."PRDSM3", '')) AS product_name
        FROM iszdta."BIKSM3" m
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(m."PRDSM3") = TRIM(p."ITNPM1")
        WHERE m."SERSM3" IS NOT NULL AND TRIM(m."SERSM3") != ''
        ORDER BY TRIM(m."SERSM3"), COALESCE(NULLIF(m."SDTSM3", 0), m."IDTSM3", 0) DESC
    """)).mappings().fetchall()
    ser_prd = {r["serial_no"]: (r["product_code"], r["product_name"]) for r in prd_rows}
    items = []
    tot_cm = tot_cy = 0.0
    for idx, r in enumerate(rows, 1):
        ser = r["serial_no"]
        prd_c, prd_n = ser_prd.get(ser, ("", ""))
        art = r["sty_name"] or prd_n or ser
        if search and search.strip():
            q_s = search.strip().lower()
            if q_s not in ser.lower() and q_s not in art.lower() and q_s not in prd_c.lower():
                continue
        cm, cy = round(float(r["cur_month_amt"] or 0), 2), round(float(r["cur_ytd_amt"] or 0), 2)
        tot_cm += cm; tot_cy += cy
        items.append({
            "rank": int(r["cur_rank"]) if int(r["cur_rank"] or 0) > 0 else idx,
            "serial_no": ser, "product_code": prd_c, "article_name": art,
            "cur_month_amt": cm, "cur_ytd_amt": cy,
        })
    return {
        "tab": "F10", "month_year": f"{mm:02d}/{yy:02d}", "total": len(items),
        "tot_cur_month_amt": round(tot_cm, 2), "tot_cur_ytd_amt": round(tot_cy, 2), "items": items,
    }
