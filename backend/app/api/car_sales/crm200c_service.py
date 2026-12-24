"""
CRM200C Service: บันทึก/แก้ไข ตัดคูปองน้ำมันจากใบขอซื้อรถยนต์
อ้างอิง Business Logic 100% จาก AS/400 CRM200 / CRM200C / CRM200S
ตารางหลัก: iszdta.BIKOM5, iszdta.BIKCPN, iszdta.BIKCDE, iszdta.BIKMAS, iszdta.BIKCM1
"""
from datetime import datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session


class CouponCutRequest(BaseModel):
    order_no: int
    order_year: Optional[int] = 26
    doc_code: Optional[str] = "102"
    seq_no: Optional[int] = None
    company_code: Optional[str] = "99"
    branch_code: Optional[str] = "00"
    department_code: Optional[str] = ""
    coupon_code: Optional[str] = ""
    coupon_no: str
    cut_date: str  # DD/MM/YY, DD/MM/YYYY, YYYY-MM-DD
    mode: Optional[str] = "cut"  # "cut" (UPDCPN) | "edit" (UP@CPN)


class CouponCancelRequest(BaseModel):
    order_no: int
    order_year: Optional[int] = None
    company_code: Optional[str] = "99"
    branch_code: Optional[str] = "00"
    doc_code: Optional[str] = "102"
    seq_no: Optional[int] = None
    coupon_code: Optional[str] = None


def format_as400_date(num_date: Optional[Any]) -> str:
    """แปลงวันที่ AS/400 YYMMDD (6 หลัก) หรือ YYYYMMDD (8 หลัก) เป็น DD/MM/YY"""
    if not num_date:
        return ""
    try:
        val = int(num_date)
    except (ValueError, TypeError):
        return ""
    if val <= 0:
        return ""
    s = str(val).zfill(6)
    if len(s) == 6:
        yy, mm, dd = s[0:2], s[2:4], s[4:6]
        return f"{dd}/{mm}/{yy}"
    if len(s) == 8:
        yy, mm, dd = s[2:4], s[4:6], s[6:8]
        return f"{dd}/{mm}/{yy}"
    return s


def parse_date_to_as400_yymmdd(d_str: Optional[Any]) -> int:
    """แปลงวันที่ DD/MM/YY, DD/MM/YYYY, YYYY-MM-DD เป็นตัวเลข YYMMDD (เช่น 261203)"""
    if not d_str or not str(d_str).strip():
        raise ValueError("กรุณาระบุวันที่ให้ถูกต้อง")
    s = str(d_str).strip()
    if s.isdigit():
        if len(s) == 6:
            return int(s)
        if len(s) == 8:
            return int(s[2:])
    if "-" in s:
        parts = s.split("-")
        if len(parts) == 3 and len(parts[0]) == 4:
            yr = int(parts[0])
            if yr > 2400:
                yr -= 543
            mm, dd = int(parts[1]), int(parts[2][:2])
            if 1 <= mm <= 12 and 1 <= dd <= 31:
                return int(f"{str(yr)[-2:]}{mm:02d}{dd:02d}")
    if "/" in s:
        parts = s.split("/")
        if len(parts) == 3:
            dd, mm = int(parts[0]), int(parts[1])
            yy_raw = parts[2].strip()
            if len(yy_raw) == 4:
                yr = int(yy_raw)
                if yr > 2400:
                    yr -= 543
                yy = str(yr)[-2:]
            elif len(yy_raw) == 2 and yy_raw.isdigit():
                yy = yy_raw
            else:
                raise ValueError(f"รูปแบบวันที่ไม่ถูกต้อง: {s}")
            if 1 <= mm <= 12 and 1 <= dd <= 31:
                return int(f"{yy}{mm:02d}{dd:02d}")
    raise ValueError(f"รูปแบบวันที่ไม่ถูกต้อง: {s}")


def get_coupon_title(code: str, db: Optional[Session] = None) -> str:
    """แปลงรหัสคูปอง (FPDOM5/FPDCPN) เป็นชื่อภาษาไทย โดยอ่านจาก BIKPM1.TN1PM1 ก่อน"""
    c = (code or "").strip().upper()
    if db is not None and c:
        row = db.execute(text("""
            SELECT TRIM(COALESCE("TN1PM1", '')) FROM iszdta."BIKPM1"
            WHERE TRIM("ITNPM1") = :code LIMIT 1
        """), {"code": c}).fetchone()
        if row and row[0]:
            return row[0]
    mapping = {
        "CP101175": "คูปองน้ำมัน (200.-)",
        "CP101176": "คูปองน้ำมัน (400.-)",
        "CP105001": "คูปองน้ำมันส่งมอบ (1,100.-)",
        "CP109223": "คูปองแคมเปญพิเศษ (5,000.-)",
        "CP109233": "คูปองแคมเปญส่วนลด",
        "CP120002": "คูปองของแถมศูนย์บริการ",
        "CP120038NA": "คูปองของแถมศูนย์บริการพิเศษ",
    }
    if c in mapping:
        return mapping[c]
    if "วิริยะ" in c:
        return f"คูปองประกันภัยวิริยะ ({c})"
    if "ธนชาต" in c:
        return f"คูปองประกันภัยธนชาต ({c})"
    if c.startswith("CP-INS"):
        return f"คูปองประกันภัย ({c})"
    if c.startswith("CP"):
        return f"คูปองของแถม ({c})"
    return c or "ของแถมศูนย์บริการ"


def get_crm200_options(db: Session) -> Dict[str, Any]:
    """ดึงข้อมูลตัวเลือก บริษัท (CM), สาขา (BN), แผนก (DP) จาก iszdta.BIKCDE"""
    comp_rows = db.execute(text("""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name
        FROM iszdta."BIKCDE"
        WHERE "FMTCDE" = '1' AND "CIDCDE" = 'CM'
          AND COALESCE(TRIM("STSCDE"), 'A') != 'I'
        ORDER BY TRIM("CNOCDE")
    """)).mappings().fetchall()

    brn_rows = db.execute(text("""
        SELECT TRIM("CNOCDE") AS full_code, TRIM("TNMCDE") AS name
        FROM iszdta."BIKCDE"
        WHERE "FMTCDE" = '1' AND "CIDCDE" = 'BN'
          AND COALESCE(TRIM("STSCDE"), 'A') != 'I'
        ORDER BY TRIM("CNOCDE")
    """)).mappings().fetchall()

    dep_rows = db.execute(text("""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name
        FROM iszdta."BIKCDE"
        WHERE "FMTCDE" = '1' AND "CIDCDE" = 'DP'
          AND COALESCE(TRIM("STSCDE"), 'A') != 'I'
        ORDER BY TRIM("CNOCDE")
    """)).mappings().fetchall()

    branches = []
    for b in brn_rows:
        fc = b["full_code"] or ""
        if len(fc) >= 4:
            branches.append({
                "company_code": fc[:2],
                "code": fc[2:4],
                "full_code": fc,
                "name": b["name"] or fc[2:4],
            })

    return {
        "companies": [{"code": r["code"], "name": r["name"]} for r in comp_rows],
        "branches": branches,
        "departments": [{"code": r["code"], "name": r["name"]} for r in dep_rows],
    }


BASE_COUPON_CTE = """
WITH om5_coupons AS (
    SELECT
        TRIM(m."CMPOM5") AS company_code,
        TRIM(m."BRNOM5") AS branch_code,
        TRIM(COALESCE(m."DEPOM5", '')) AS dept_code,
        m."YAROM5" AS order_year,
        TRIM(COALESCE(m."DCDOM5", '102')) AS doc_code,
        m."ORDOM5" AS order_no,
        m."SEQOM5" AS seq_no,
        m."ODTOM5" AS order_date_num,
        TRIM(COALESCE(m."CNOOM5", '')) AS customer_code,
        TRIM(COALESCE(m."SEROM5", '')) AS chassis_no,
        TRIM(COALESCE(m."STYOM5", '')) AS engine_no,
        TRIM(COALESCE(m."PRDOM5", '')) AS model_code,
        TRIM(COALESCE(m."FPDOM5", '')) AS coupon_code,
        COALESCE(m."FQ1OM5", 1) AS qty,
        COALESCE(m."FU1OM5", 0) AS unit_price,
        (COALESCE(m."FQ1OM5", 1) * COALESCE(m."FU1OM5", 0)) AS amount,
        TRIM(COALESCE(c."DNOCPN", '')) AS coupon_no,
        c."DATCPN" AS cut_date_num,
        COALESCE(TRIM(m."STSOM5"), 'A') AS doc_sts,
        COALESCE(
            NULLIF(TRIM(cm."TNMCM1"), ''),
            (
                SELECT TRIM(REGEXP_REPLACE(r."NARRT4", '^.*?(นาย|นางสาว|น\\.ส\\.|นาง|บริษัท|หจก\\.|บจก\\.)', '\\1'))
                FROM iszdta."BIKRT4" r
                WHERE TRIM(r."CNORT4") = TRIM(m."CNOOM5") AND r."NARRT4" IS NOT NULL AND TRIM(r."NARRT4") != ''
                LIMIT 1
            ),
            NULLIF(TRIM(CONCAT(
                CASE WHEN mas."PREMAS" = '1' THEN 'นาย'
                     WHEN mas."PREMAS" = '2' THEN 'นาง'
                     WHEN mas."PREMAS" = '3' THEN 'น.ส.'
                     ELSE '' END,
                TRIM(COALESCE(mas."FNMMAS", '')), ' ',
                TRIM(COALESCE(mas."LNMMAS", ''))
            )), ''),
            TRIM(m."CNOOM5")
        ) AS customer_name,
        TRIM(COALESCE(pm."TN1PM1", pm."EN1PM1", m."PRDOM5", '')) AS model_name,
        CASE
            WHEN TRIM(COALESCE(m."FRDOM5", '')) = 'Y' OR (c."DNOCPN" IS NOT NULL AND TRIM(c."DNOCPN") != '') THEN true
            ELSE false
        END AS is_cut,
        inv."APNOM5" AS invoice_no,
        inv."APDOM5" AS invoice_date_num,
        TRIM(COALESCE(comp."TNMCDE", m."CMPOM5")) AS company_name,
        TRIM(COALESCE(brn."TNMCDE", m."BRNOM5")) AS branch_name,
        TRIM(COALESCE(dep."TNMCDE", m."DEPOM5", '')) AS dept_name
    FROM iszdta."BIKOM5" m
    LEFT JOIN iszdta."BIKCPN" c
      ON m."YAROM5" = c."YARCPN"
     AND TRIM(m."CMPOM5") = TRIM(c."CMPCPN")
     AND TRIM(m."BRNOM5") = TRIM(c."BRNCPN")
     AND TRIM(m."DCDOM5") = TRIM(c."DCDCPN")
     AND m."ORDOM5" = c."ORDCPN"
     AND (TRIM(COALESCE(c."FPDCPN", '')) = '' OR TRIM(c."FPDCPN") = TRIM(m."FPDOM5"))
    LEFT JOIN iszdta."BIKCM1" cm ON TRIM(cm."CNOCM1") = TRIM(m."CNOOM5")
    LEFT JOIN iszdta."BIKMAS" mas
      ON mas."EPNMAS" = CAST(NULLIF(REGEXP_REPLACE(SUBSTRING(TRIM(m."CNOOM5"), 2), '[^0-9]', '', 'g'), '') AS NUMERIC)
     AND TRIM(m."CNOOM5") LIKE '1%'
    LEFT JOIN iszdta."BIKPM1" pm ON TRIM(pm."ITNPM1") = TRIM(m."PRDOM5")
    LEFT JOIN iszdta."BIKCDE" comp ON comp."FMTCDE" = '1' AND comp."CIDCDE" = 'CM' AND TRIM(comp."CNOCDE") = TRIM(m."CMPOM5")
    LEFT JOIN iszdta."BIKCDE" brn ON brn."FMTCDE" = '1' AND brn."CIDCDE" = 'BN' AND TRIM(brn."CNOCDE") = TRIM(m."CMPOM5") || TRIM(m."BRNOM5")
    LEFT JOIN iszdta."BIKCDE" dep ON dep."FMTCDE" = '1' AND dep."CIDCDE" = 'DP' AND TRIM(dep."CNOCDE") = TRIM(m."DEPOM5")
    LEFT JOIN LATERAL (
        SELECT inv_sub."APNOM5", inv_sub."APDOM5"
        FROM iszdta."BIKOM5" inv_sub
        WHERE inv_sub."CMPOM5" = m."CMPOM5"
          AND inv_sub."BRNOM5" = m."BRNOM5"
          AND inv_sub."ORDOM5" = m."ORDOM5"
          AND inv_sub."APNOM5" IS NOT NULL
          AND inv_sub."APNOM5" > 0
        LIMIT 1
    ) inv ON true
    WHERE m."FPDOM5" LIKE 'CP%'
),
cpn_only AS (
    SELECT
        TRIM(c."CMPCPN") AS company_code,
        TRIM(c."BRNCPN") AS branch_code,
        TRIM(COALESCE(c."DEPCPN", '')) AS dept_code,
        c."YARCPN" AS order_year,
        TRIM(COALESCE(c."DCDCPN", '102')) AS doc_code,
        c."ORDCPN" AS order_no,
        0 AS seq_no,
        c."ODTCPN" AS order_date_num,
        TRIM(COALESCE(c."CNOCPN", '')) AS customer_code,
        TRIM(COALESCE(c."SERCPN", '')) AS chassis_no,
        TRIM(COALESCE(c."STYCPN", '')) AS engine_no,
        TRIM(COALESCE(m."PRDOM5", '')) AS model_code,
        TRIM(COALESCE(c."FPDCPN", '')) AS coupon_code,
        COALESCE(c."FQ1CPN", 1) AS qty,
        COALESCE(c."FU1CPN", 0) AS unit_price,
        (COALESCE(c."FQ1CPN", 1) * COALESCE(c."FU1CPN", 0)) AS amount,
        TRIM(COALESCE(c."DNOCPN", '')) AS coupon_no,
        c."DATCPN" AS cut_date_num,
        COALESCE(TRIM(c."STSCPN"), 'A') AS doc_sts,
        COALESCE(
            NULLIF(TRIM(cm."TNMCM1"), ''),
            (
                SELECT TRIM(REGEXP_REPLACE(r."NARRT4", '^.*?(นาย|นางสาว|น\\.ส\\.|นาง|บริษัท|หจก\\.|บจก\\.)', '\\1'))
                FROM iszdta."BIKRT4" r
                WHERE TRIM(r."CNORT4") = TRIM(c."CNOCPN") AND r."NARRT4" IS NOT NULL AND TRIM(r."NARRT4") != ''
                LIMIT 1
            ),
            NULLIF(TRIM(CONCAT(
                CASE WHEN mas."PREMAS" = '1' THEN 'นาย'
                     WHEN mas."PREMAS" = '2' THEN 'นาง'
                     WHEN mas."PREMAS" = '3' THEN 'น.ส.'
                     ELSE '' END,
                TRIM(COALESCE(mas."FNMMAS", '')), ' ',
                TRIM(COALESCE(mas."LNMMAS", ''))
            )), ''),
            TRIM(c."CNOCPN")
        ) AS customer_name,
        TRIM(COALESCE(pm."TN1PM1", pm."EN1PM1", m."PRDOM5", '')) AS model_name,
        true AS is_cut,
        inv."APNOM5" AS invoice_no,
        inv."APDOM5" AS invoice_date_num,
        TRIM(COALESCE(comp."TNMCDE", c."CMPCPN")) AS company_name,
        TRIM(COALESCE(brn."TNMCDE", c."BRNCPN")) AS branch_name,
        TRIM(COALESCE(dep."TNMCDE", c."DEPCPN", '')) AS dept_name
    FROM iszdta."BIKCPN" c
    LEFT JOIN iszdta."BIKCM1" cm ON TRIM(cm."CNOCM1") = TRIM(c."CNOCPN")
    LEFT JOIN iszdta."BIKMAS" mas
      ON mas."EPNMAS" = CAST(NULLIF(REGEXP_REPLACE(SUBSTRING(TRIM(c."CNOCPN"), 2), '[^0-9]', '', 'g'), '') AS NUMERIC)
     AND TRIM(c."CNOCPN") LIKE '1%'
    LEFT JOIN LATERAL (
        SELECT m_sub."PRDOM5"
        FROM iszdta."BIKOM5" m_sub
        WHERE m_sub."ORDOM5" = c."ORDCPN" AND m_sub."PRDOM5" IS NOT NULL AND TRIM(m_sub."PRDOM5") != ''
        LIMIT 1
    ) m ON true
    LEFT JOIN iszdta."BIKPM1" pm ON TRIM(pm."ITNPM1") = TRIM(m."PRDOM5")
    LEFT JOIN iszdta."BIKCDE" comp ON comp."FMTCDE" = '1' AND comp."CIDCDE" = 'CM' AND TRIM(comp."CNOCDE") = TRIM(c."CMPCPN")
    LEFT JOIN iszdta."BIKCDE" brn ON brn."FMTCDE" = '1' AND brn."CIDCDE" = 'BN' AND TRIM(brn."CNOCDE") = TRIM(c."CMPCPN") || TRIM(c."BRNCPN")
    LEFT JOIN iszdta."BIKCDE" dep ON dep."FMTCDE" = '1' AND dep."CIDCDE" = 'DP' AND TRIM(dep."CNOCDE") = TRIM(c."DEPCPN")
    LEFT JOIN LATERAL (
        SELECT inv_sub."APNOM5", inv_sub."APDOM5"
        FROM iszdta."BIKOM5" inv_sub
        WHERE inv_sub."CMPOM5" = c."CMPCPN"
          AND inv_sub."BRNOM5" = c."BRNCPN"
          AND inv_sub."ORDOM5" = c."ORDCPN"
          AND inv_sub."APNOM5" IS NOT NULL
          AND inv_sub."APNOM5" > 0
        LIMIT 1
    ) inv ON true
    WHERE NOT EXISTS (
        SELECT 1 FROM iszdta."BIKOM5" om
        WHERE om."YAROM5" = c."YARCPN"
          AND TRIM(om."CMPOM5") = TRIM(c."CMPCPN")
          AND TRIM(om."BRNOM5") = TRIM(c."BRNCPN")
          AND TRIM(om."DCDOM5") = TRIM(c."DCDCPN")
          AND om."ORDOM5" = c."ORDCPN"
          AND om."FPDOM5" LIKE 'CP%'
    )
),
all_coupons AS (
    SELECT * FROM om5_coupons
    UNION ALL
    SELECT * FROM cpn_only
)
"""


def _get_coupon_titles_map(db: Session) -> Dict[str, str]:
    rows = db.execute(text("""
        SELECT TRIM("ITNPM1") AS code, TRIM(COALESCE("TN1PM1", '')) AS title
        FROM iszdta."BIKPM1"
        WHERE "ITNPM1" LIKE 'CP%' AND COALESCE(TRIM("TN1PM1"), '') != ''
    """)).mappings().all()
    return {r["code"].upper(): r["title"] for r in rows}


def _serialize_coupon_row(r: Any, db: Optional[Session] = None, titles_map: Optional[Dict[str, str]] = None) -> Dict[str, Any]:
    c_code = (r["coupon_code"] or "").strip().upper()
    if titles_map is not None and c_code in titles_map:
        c_name = titles_map[c_code]
    else:
        c_name = get_coupon_title(r["coupon_code"], db)
    return {
        "order_no": int(r["order_no"]),
        "order_date": format_as400_date(r["order_date_num"]),
        "order_date_raw": int(r["order_date_num"]) if r["order_date_num"] else None,
        "order_year": int(r["order_year"]) if r["order_year"] else 26,
        "company_code": r["company_code"] or "99",
        "company_name": r["company_name"] or r["company_code"] or "99",
        "branch_code": r["branch_code"] or "00",
        "branch_name": r["branch_name"] or r["branch_code"] or "00",
        "department_code": r["dept_code"] or "",
        "department_name": r["dept_name"] or r["dept_code"] or "",
        "customer_code": r["customer_code"] or "",
        "customer_name": r["customer_name"] or "",
        "model_code": r["model_code"] or "",
        "model_name": r["model_name"] or "",
        "chassis_no": r["chassis_no"] or "",
        "engine_no": r["engine_no"] or "",
        "coupon_code": r["coupon_code"] or "",
        "coupon_name": c_name,
        "qty": float(r["qty"] or 1),
        "unit_price": float(r["unit_price"] or 0),
        "amount": float(r["amount"] or 0),
        "is_cut": bool(r["is_cut"]),
        "doc_status": "I" if (r["doc_sts"] or "A").strip() == "I" else "A",
        "coupon_no": r["coupon_no"] or "",
        "cut_date": format_as400_date(r["cut_date_num"]) if r["cut_date_num"] else "",
        "cut_date_raw": int(r["cut_date_num"]) if r["cut_date_num"] else None,
        "seq_no": int(r["seq_no"] or 0),
        "doc_code": r["doc_code"] or "102",
        "invoice_no": str(int(r["invoice_no"])) if r["invoice_no"] else "",
        "invoice_date": format_as400_date(r["invoice_date_num"]) if r["invoice_date_num"] else "",
    }


def _build_filter_where(
    company_code: Optional[str],
    branch_code: Optional[str],
    department_code: Optional[str],
    doc_status: Optional[str],
    action_mode: Optional[str],
    search: Optional[str],
    from_date: Optional[str],
    to_date: Optional[str],
) -> tuple[str, Dict[str, Any]]:
    where_clauses = ["1=1"]
    params: Dict[str, Any] = {}

    if company_code and company_code.strip() and company_code.strip() != "ALL":
        where_clauses.append("company_code = :cmp")
        params["cmp"] = company_code.strip()
    if branch_code and branch_code.strip() and branch_code.strip() != "ALL":
        where_clauses.append("branch_code = :brn")
        params["brn"] = branch_code.strip()
    if department_code and department_code.strip() and department_code.strip() != "ALL":
        where_clauses.append("dept_code = :dep")
        params["dep"] = department_code.strip()

    if doc_status and doc_status.upper() == "ACTIVE":
        where_clauses.append("doc_sts != 'I'")
    elif doc_status and doc_status.upper() == "CANCELLED":
        where_clauses.append("doc_sts = 'I'")

    if action_mode and action_mode.upper() == "PENDING":
        where_clauses.append("is_cut = false")
    elif action_mode and action_mode.upper() == "CUT":
        where_clauses.append("is_cut = true")

    if search and search.strip():
        s = f"%{search.strip()}%"
        where_clauses.append("""(
            CAST(order_no AS text) ILIKE :s
            OR customer_code ILIKE :s
            OR customer_name ILIKE :s
            OR chassis_no ILIKE :s
            OR engine_no ILIKE :s
            OR coupon_code ILIKE :s
            OR coupon_no ILIKE :s
            OR model_code ILIKE :s
            OR model_name ILIKE :s
        )""")
        params["s"] = s

    if from_date and from_date.strip():
        params["from_d"] = parse_date_to_as400_yymmdd(from_date)
        where_clauses.append("COALESCE(NULLIF(cut_date_num, 0), order_date_num) >= :from_d")
    if to_date and to_date.strip():
        params["to_d"] = parse_date_to_as400_yymmdd(to_date)
        where_clauses.append("COALESCE(NULLIF(cut_date_num, 0), order_date_num) <= :to_d")

    return " AND ".join(where_clauses), params


def list_coupons_service(
    db: Session,
    company_code: Optional[str] = "99",
    branch_code: Optional[str] = "ALL",
    department_code: Optional[str] = "ALL",
    doc_status: Optional[str] = "ALL",
    action_mode: Optional[str] = "ALL",
    search: Optional[str] = None,
    from_date: Optional[str] = None,
    to_date: Optional[str] = None,
    page: int = 1,
    limit: int = 10,
) -> Dict[str, Any]:
    where_str, params = _build_filter_where(
        company_code, branch_code, department_code,
        doc_status, action_mode, search, from_date, to_date,
    )

    stats_row = db.execute(text(f"""
        {BASE_COUPON_CTE}
        SELECT
            COUNT(*) AS total_count,
            COALESCE(SUM(CASE WHEN is_cut THEN 1 ELSE 0 END), 0) AS cut_count,
            COALESCE(SUM(CASE WHEN NOT is_cut THEN 1 ELSE 0 END), 0) AS pending_count,
            COALESCE(SUM(amount), 0) AS total_amount
        FROM all_coupons
        WHERE {where_str}
    """), params).mappings().fetchone()

    offset = (page - 1) * limit
    page_params = dict(params)
    page_params["limit"] = limit
    page_params["offset"] = offset

    rows = db.execute(text(f"""
        {BASE_COUPON_CTE}
        SELECT *
        FROM all_coupons
        WHERE {where_str}
        ORDER BY COALESCE(NULLIF(cut_date_num, 0), order_date_num) DESC, order_no DESC, seq_no ASC
        LIMIT :limit OFFSET :offset
    """), page_params).mappings().fetchall()

    tmap = _get_coupon_titles_map(db)
    return {
        "items": [_serialize_coupon_row(r, db=db, titles_map=tmap) for r in rows],
        "total_count": int(stats_row["total_count"]) if stats_row else 0,
        "cut_count": int(stats_row["cut_count"]) if stats_row else 0,
        "pending_count": int(stats_row["pending_count"]) if stats_row else 0,
        "total_amount": float(stats_row["total_amount"] or 0) if stats_row else 0.0,
        "page": page,
        "limit": limit,
    }


def list_pending_orders_service(
    db: Session,
    company_code: Optional[str] = "99",
    branch_code: Optional[str] = "ALL",
    search: Optional[str] = None,
    limit: int = 50,
) -> Dict[str, Any]:
    """ค้นหาใบขอซื้อรถยนต์ที่มีรายการคูปองรอตัด (BIKOM5 FRDOM5 != 'Y') สำหรับ Screen 2 / Modal"""
    where_str, params = _build_filter_where(
        company_code, branch_code, "ALL", "ACTIVE", "PENDING", search, None, None
    )
    params["limit"] = limit
    rows = db.execute(text(f"""
        {BASE_COUPON_CTE}
        SELECT *
        FROM all_coupons
        WHERE {where_str}
        ORDER BY order_date_num DESC, order_no DESC, seq_no ASC
        LIMIT :limit
    """), params).mappings().fetchall()
    tmap = _get_coupon_titles_map(db)
    return {"items": [_serialize_coupon_row(r, db=db, titles_map=tmap) for r in rows]}


def get_pending_cut_service(
    db: Session,
    company_code: Optional[str] = "99",
    branch_code: Optional[str] = "",
    department_code: Optional[str] = "",
    search: Optional[str] = None,
    include_all_cp: bool = False,
) -> Dict[str, Any]:
    """AS/400 CRM200 RTN003 (CTL03/SFL03): ตัดคูปองน้ำมันที่รอตัดจาก BIKOM5"""
    cmp_code = (company_code or "99").strip()
    brn_code = (branch_code or "").strip()
    dep_code = (department_code or "").strip()
    cond = [
        'TRIM(m."CMPOM5") = :cmp',
        'COALESCE(m."YAROM5", 0) >= 24',
        'TRIM(m."DCDOM5") = \'102\'',
        'COALESCE(m."SEQOM5", 0) > 0',
        'COALESCE(TRIM(m."STSOM5"), \'A\') = \'A\'',
        'COALESCE(TRIM(m."FRDOM5"), \'\') != \'Y\'',
    ]
    params: Dict[str, Any] = {"cmp": cmp_code}
    if include_all_cp:
        cond.append('TRIM(COALESCE(m."FPDOM5", \'\')) LIKE \'CP%\'')
    else:
        cond.append('TRIM(COALESCE(m."FPDOM5", \'\')) IN (\'CP101175\', \'CP101176\')')
    if brn_code and brn_code.upper() != "ALL":
        cond.append('TRIM(m."BRNOM5") = :brn')
        params["brn"] = brn_code
    if dep_code and dep_code.upper() != "ALL":
        cond.append('TRIM(COALESCE(m."DEPOM5", \'\')) = :dep')
        params["dep"] = dep_code

    rows = db.execute(text(f"""
        SELECT
            m."YAROM5" AS order_year,
            TRIM(m."CMPOM5") AS company_code,
            TRIM(m."BRNOM5") AS branch_code,
            TRIM(COALESCE(m."DEPOM5", '')) AS department_code,
            TRIM(m."DCDOM5") AS doc_code,
            m."ORDOM5" AS order_no,
            m."SEQOM5" AS seq_no,
            m."ODTOM5" AS order_date_num,
            TRIM(COALESCE(m."CNOOM5", '')) AS customer_code,
            COALESCE(
                NULLIF(TRIM(cm."TNMCM1"), ''),
                NULLIF(TRIM(CONCAT(
                    CASE WHEN mas."PREMAS" = '1' THEN 'นาย'
                         WHEN mas."PREMAS" = '2' THEN 'นาง'
                         WHEN mas."PREMAS" = '3' THEN 'น.ส.'
                         ELSE '' END,
                    TRIM(COALESCE(mas."FNMMAS", '')), ' ',
                    TRIM(COALESCE(mas."LNMMAS", ''))
                )), ''),
                TRIM(COALESCE(m."CNOOM5", ''))
            ) AS customer_name,
            TRIM(COALESCE(m."STYOM5", '')) AS engine_no,
            TRIM(COALESCE(m."FPDOM5", '')) AS coupon_code,
            (COALESCE(m."FQ1OM5", 0) * COALESCE(m."FU1OM5", 0)) AS amount,
            TRIM(COALESCE(c."DNOCPN", '')) AS coupon_no,
            c."DATCPN" AS pay_date_num
        FROM iszdta."BIKOM5" m
        LEFT JOIN iszdta."BIKCPN" c
          ON c."YARCPN" = m."YAROM5"
         AND TRIM(c."CMPCPN") = TRIM(m."CMPOM5")
         AND TRIM(c."BRNCPN") = TRIM(m."BRNOM5")
         AND TRIM(c."DCDCPN") = TRIM(m."DCDOM5")
         AND c."ORDCPN" = m."ORDOM5"
         AND COALESCE(TRIM(c."STSCPN"), 'A') = 'A'
        LEFT JOIN iszdta."BIKCM1" cm
          ON TRIM(cm."CNOCM1") = TRIM(m."CNOOM5") AND TRIM(m."CNOOM5") LIKE '2%'
        LEFT JOIN LATERAL (
            SELECT mas_sub."PREMAS", mas_sub."FNMMAS", mas_sub."LNMMAS"
            FROM iszdta."BIKMAS" mas_sub
            WHERE TRIM(m."CNOOM5") LIKE '1%'
              AND mas_sub."EPNMAS" = CAST(NULLIF(REGEXP_REPLACE(SUBSTRING(TRIM(m."CNOOM5"), 2), '[^0-9]', '', 'g'), '') AS NUMERIC)
            LIMIT 1
        ) mas ON true
        WHERE {' AND '.join(cond)}
        ORDER BY m."YAROM5" DESC, m."ODTOM5" DESC, m."ORDOM5" DESC, m."SEQOM5" ASC
        LIMIT 250
    """), params).mappings().all()

    tmap = _get_coupon_titles_map(db)
    s_q = (search or "").strip().lower()
    items = []
    for r in rows:
        item = {
            "order_year": int(r["order_year"] or 0),
            "company_code": r["company_code"],
            "branch_code": r["branch_code"],
            "department_code": r["department_code"],
            "doc_code": r["doc_code"],
            "order_no": int(r["order_no"] or 0),
            "seq_no": int(r["seq_no"] or 0),
            "order_date": format_as400_date(r["order_date_num"]),
            "customer_code": r["customer_code"],
            "customer_name": r["customer_name"],
            "engine_no": r["engine_no"],
            "coupon_code": r["coupon_code"],
            "coupon_name": tmap.get(r["coupon_code"].upper(), get_coupon_title(r["coupon_code"])),
            "amount": float(r["amount"] or 0),
            "coupon_no": r["coupon_no"],
            "pay_date": format_as400_date(r["pay_date_num"]),
        }
        if s_q:
            hay = f"{item['order_no']} {item['customer_code']} {item['customer_name']} {item['engine_no']} {item['coupon_no']} {item['coupon_code']}".lower()
            if s_q not in hay:
                continue
        items.append(item)
    return {
        "items": items,
        "total_count": len(items),
        "total_amount": round(sum(x["amount"] for x in items), 2),
    }


def get_monthly_coupons_service(
    db: Session,
    company_code: Optional[str] = "99",
    branch_code: Optional[str] = "",
    department_code: Optional[str] = "",
    month_mmyy: Optional[str] = "",
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """AS/400 CRM200 RTN004 (F5 แก้ไข คูปองเดือน MMYY / CTL04 / SFL04): อ่านจาก BIKCPN"""
    cmp_code = (company_code or "99").strip()
    brn_code = (branch_code or "").strip()
    dep_code = (department_code or "").strip()

    month_rows = db.execute(text("""
        SELECT DISTINCT LPAD(CAST((FLOOR("DATCPN" / 100)::INT % 100) AS TEXT), 2, '0')
                      || LPAD(CAST(FLOOR("DATCPN" / 10000)::INT AS TEXT), 2, '0') AS mmyy,
               FLOOR("DATCPN" / 100)::INT AS yymm
        FROM iszdta."BIKCPN"
        WHERE TRIM("CMPCPN") = :cmp
          AND COALESCE(TRIM("STSCPN"), 'A') = 'A'
          AND COALESCE("DATCPN", 0) > 10000
        ORDER BY yymm DESC
    """), {"cmp": cmp_code}).mappings().all()
    available_months = [r["mmyy"] for r in month_rows if r["mmyy"] and len(r["mmyy"]) == 4]

    raw_mmyy = (month_mmyy or "").replace("/", "").strip()
    if len(raw_mmyy) != 4 or not raw_mmyy.isdigit():
        raw_mmyy = available_months[0] if available_months else datetime.now().strftime("%m%y")

    mm = int(raw_mmyy[:2])
    yy = int(raw_mmyy[2:4])
    if mm < 1 or mm > 12:
        raise ValueError(f"เดือนไม่ถูกต้อง: {raw_mmyy} (ต้องเป็นรูปแบบ MMYY เช่น 0126)")
    fymd = yy * 10000 + mm * 100 + 0
    tymd = yy * 10000 + mm * 100 + 99

    cond = [
        'TRIM(c."CMPCPN") = :cmp',
        'COALESCE(TRIM(c."STSCPN"), \'A\') = \'A\'',
        'c."DATCPN" BETWEEN :fymd AND :tymd',
    ]
    params: Dict[str, Any] = {"cmp": cmp_code, "fymd": fymd, "tymd": tymd}
    if brn_code and brn_code.upper() != "ALL":
        cond.append('TRIM(c."BRNCPN") = :brn')
        params["brn"] = brn_code
    if dep_code and dep_code.upper() != "ALL":
        cond.append('TRIM(COALESCE(c."DEPCPN", \'\')) = :dep')
        params["dep"] = dep_code

    rows = db.execute(text(f"""
        SELECT
            c."YARCPN" AS order_year,
            TRIM(c."CMPCPN") AS company_code,
            TRIM(c."BRNCPN") AS branch_code,
            TRIM(COALESCE(c."DEPCPN", '')) AS department_code,
            TRIM(c."DCDCPN") AS doc_code,
            c."ORDCPN" AS order_no,
            TRIM(COALESCE(c."DNOCPN", '')) AS coupon_no,
            c."DATCPN" AS pay_date_num,
            TRIM(COALESCE(c."CNOCPN", '')) AS customer_code,
            COALESCE(
                NULLIF(TRIM(cm."TNMCM1"), ''),
                NULLIF(TRIM(CONCAT(
                    CASE WHEN mas."PREMAS" = '1' THEN 'นาย'
                         WHEN mas."PREMAS" = '2' THEN 'นาง'
                         WHEN mas."PREMAS" = '3' THEN 'น.ส.'
                         ELSE '' END,
                    TRIM(COALESCE(mas."FNMMAS", '')), ' ',
                    TRIM(COALESCE(mas."LNMMAS", ''))
                )), ''),
                TRIM(COALESCE(c."CNOCPN", ''))
            ) AS customer_name,
            TRIM(COALESCE(c."STYCPN", '')) AS engine_no,
            TRIM(COALESCE(c."FPDCPN", '')) AS coupon_code,
            (COALESCE(c."FQ1CPN", 0) * COALESCE(c."FU1CPN", 0)) AS amount
        FROM iszdta."BIKCPN" c
        LEFT JOIN iszdta."BIKCM1" cm
          ON TRIM(cm."CNOCM1") = TRIM(c."CNOCPN") AND TRIM(c."CNOCPN") LIKE '2%'
        LEFT JOIN LATERAL (
            SELECT mas_sub."PREMAS", mas_sub."FNMMAS", mas_sub."LNMMAS"
            FROM iszdta."BIKMAS" mas_sub
            WHERE TRIM(c."CNOCPN") LIKE '1%'
              AND mas_sub."EPNMAS" = CAST(NULLIF(REGEXP_REPLACE(SUBSTRING(TRIM(c."CNOCPN"), 2), '[^0-9]', '', 'g'), '') AS NUMERIC)
            LIMIT 1
        ) mas ON true
        WHERE {' AND '.join(cond)}
        ORDER BY c."DATCPN" ASC, c."DNOCPN" ASC, c."ORDCPN" ASC
    """), params).mappings().all()

    s_q = (search or "").strip().lower()
    items = []
    for r in rows:
        item = {
            "order_year": int(r["order_year"] or 0),
            "company_code": r["company_code"],
            "branch_code": r["branch_code"],
            "department_code": r["department_code"],
            "doc_code": r["doc_code"],
            "order_no": int(r["order_no"] or 0),
            "coupon_no": r["coupon_no"],
            "pay_date": format_as400_date(r["pay_date_num"]),
            "customer_code": r["customer_code"],
            "customer_name": r["customer_name"],
            "engine_no": r["engine_no"],
            "coupon_code": r["coupon_code"],
            "amount": float(r["amount"] or 0),
            "edited_coupon_no": "",
            "edited_pay_date": "",
        }
        if s_q:
            hay = f"{item['coupon_no']} {item['customer_name']} {item['engine_no']} {item['order_no']}".lower()
            if s_q not in hay:
                continue
        items.append(item)
    return {
        "month_mmyy": raw_mmyy,
        "month_label": f"{raw_mmyy[:2]}/{raw_mmyy[2:4]}",
        "available_months": available_months,
        "items": items,
        "total_count": len(items),
        "total_amount": round(sum(x["amount"] for x in items), 2),
    }


def get_order_coupon_detail_service(
    db: Session,
    order_no: int,
    company_code: Optional[str] = "99",
    branch_code: Optional[str] = "ALL",
) -> Dict[str, Any]:
    """ดึงข้อมูลใบขอซื้อและรายการคูปองทั้งหมดของใบขอซื้อนั้น"""
    where_clauses = ["order_no = :ord"]
    params: Dict[str, Any] = {"ord": order_no}
    if company_code and company_code.strip() and company_code.strip() != "ALL":
        where_clauses.append("company_code = :cmp")
        params["cmp"] = company_code.strip()
    if branch_code and branch_code.strip() and branch_code.strip() != "ALL":
        where_clauses.append("branch_code = :brn")
        params["brn"] = branch_code.strip()

    rows = db.execute(text(f"""
        {BASE_COUPON_CTE}
        SELECT *
        FROM all_coupons
        WHERE {' AND '.join(where_clauses)}
        ORDER BY seq_no ASC
    """), params).mappings().fetchall()

    if not rows:
        return {"found": False, "items": []}

    tmap = _get_coupon_titles_map(db)
    items = [_serialize_coupon_row(r, db=db, titles_map=tmap) for r in rows]
    first = dict(items[0])
    first["found"] = True
    first["coupons"] = items
    first["total_coupon_amount"] = sum(c["amount"] for c in items)
    return first


def cut_coupon_service(db: Session, req: CouponCutRequest) -> Dict[str, Any]:
    """
    บันทึก/แก้ไข การตัดคูปองน้ำมันจากใบขอซื้อรถยนต์ (CRM200 UPDOM5 / UPDCPN / UP@CPN)
    """
    mode = (req.mode or "cut").strip().lower()
    coupon_no = (req.coupon_no or "").strip()
    if mode != "edit" and not coupon_no:
        raise ValueError("กรุณาระบุเลขที่คูปอง")
    if len(coupon_no) > 13:
        raise ValueError("เลขที่คูปองต้องไม่เกิน 13 ตัวอักษร")
    if (mode != "edit" or coupon_no) and not (req.cut_date or "").strip():
        raise ValueError("กรุณาระบุวันที่ตัดคูปอง")

    cut_date_num = parse_date_to_as400_yymmdd(req.cut_date) if (req.cut_date or "").strip() else 0
    cmp_code = (req.company_code or "99").strip()
    brn_code = (req.branch_code or "00").strip()
    dcd_code = (req.doc_code or "102").strip()
    coupon_code_trim = (req.coupon_code or "").strip()

    # โหมดแก้ไขรายเดือน (UP@CPN: CRM200.src L719-741) — อัปเดต BIKCPN ได้แม้ไม่มีแถว BIKOM5
    if mode == "edit":
        yar_val = int(req.order_year or 0)
        if not yar_val:
            raise ValueError("กรุณาระบุปีของใบขอซื้อ")
        if not coupon_no:
            db.execute(text("""
                DELETE FROM iszdta."BIKCPN"
                WHERE "YARCPN" = :yar AND TRIM("CMPCPN") = :cmp
                  AND TRIM("BRNCPN") = :brn AND TRIM("DCDCPN") = :dcd AND "ORDCPN" = :ord
            """), {"yar": yar_val, "cmp": cmp_code, "brn": brn_code, "dcd": dcd_code, "ord": req.order_no})
            db.commit()
            return {
                "success": True,
                "deleted": True,
                "message": f"ลบรายการคูปองของใบขอซื้อเลขที่ {req.order_no} เรียบร้อยแล้ว",
                "coupon_no": "",
                "pay_date": "",
                "order_no": req.order_no,
            }
        dup_cpn = db.execute(text("""
            SELECT "ORDCPN" FROM iszdta."BIKCPN"
            WHERE TRIM("DNOCPN") = :coupon_no
              AND ("STSCPN" IS NULL OR TRIM("STSCPN") IN ('', 'A'))
              AND NOT (
                  "YARCPN" = :yar AND TRIM("CMPCPN") = :cmp
                  AND TRIM("BRNCPN") = :brn AND TRIM("DCDCPN") = :dcd AND "ORDCPN" = :ord
              )
            LIMIT 1
        """), {
            "coupon_no": coupon_no[:13], "yar": yar_val, "cmp": cmp_code,
            "brn": brn_code, "dcd": dcd_code, "ord": req.order_no,
        }).fetchone()
        if dup_cpn:
            raise ValueError(f"เลขที่คูปอง {coupon_no} ถูกใช้งานแล้วในใบขอซื้อเลขที่ {int(dup_cpn[0])}")
        db.execute(text("""
            UPDATE iszdta."BIKCPN"
            SET "DNOCPN" = :coupon_no, "DATCPN" = :cut_date, "STSCPN" = 'A'
            WHERE "YARCPN" = :yar AND TRIM("CMPCPN") = :cmp
              AND TRIM("BRNCPN") = :brn AND TRIM("DCDCPN") = :dcd AND "ORDCPN" = :ord
        """), {
            "coupon_no": coupon_no[:13], "cut_date": cut_date_num,
            "yar": yar_val, "cmp": cmp_code, "brn": brn_code,
            "dcd": dcd_code, "ord": req.order_no,
        })
        db.commit()
        return {
            "success": True,
            "message": f"แก้ไขคูปองเลขที่ {coupon_no} สำหรับใบขอซื้อเลขที่ {req.order_no} เรียบร้อยแล้ว",
            "coupon_no": coupon_no[:13],
            "pay_date": format_as400_date(cut_date_num),
            "order_no": req.order_no,
        }

    # 1. ค้นหาข้อมูลจาก BIKOM5 (KOM5)
    where_om5 = [
        'TRIM("CMPOM5") = :cmp',
        'TRIM("BRNOM5") = :brn',
        'TRIM("DCDOM5") = :dcd',
        '"ORDOM5" = :ord',
    ]
    params_om5: Dict[str, Any] = {
        "cmp": cmp_code,
        "brn": brn_code,
        "dcd": dcd_code,
        "ord": req.order_no,
    }
    if req.order_year:
        where_om5.append('"YAROM5" = :yar')
        params_om5["yar"] = req.order_year
    if req.seq_no and req.seq_no > 0:
        where_om5.append('"SEQOM5" = :seq')
        params_om5["seq"] = req.seq_no
    elif coupon_code_trim:
        where_om5.append('TRIM("FPDOM5") = :fpd')
        params_om5["fpd"] = coupon_code_trim
    else:
        where_om5.append('"FPDOM5" LIKE \'CP%\'')

    first_om5 = db.execute(text(f"""
        SELECT * FROM iszdta."BIKOM5"
        WHERE {' AND '.join(where_om5)}
          AND ("STSOM5" IS NULL OR TRIM("STSOM5") IN ('', 'A'))
        ORDER BY "SEQOM5" ASC
        LIMIT 1
    """), params_om5).mappings().fetchone()

    if not first_om5:
        raise ValueError(f"ไม่พบรายการคูปองที่ใช้งานได้ในใบขอซื้อเลขที่ {req.order_no}")

    actual_yar = int(first_om5["YAROM5"])
    actual_coupon_code = coupon_code_trim or (first_om5["FPDOM5"].strip() if first_om5["FPDOM5"] else "")

    # ตรวจสอบเลขที่คูปองซ้ำกับใบขอซื้ออื่นที่ยังใช้งานอยู่
    dup_cpn = db.execute(text("""
        SELECT "ORDCPN" FROM iszdta."BIKCPN"
        WHERE TRIM("DNOCPN") = :coupon_no
          AND ("STSCPN" IS NULL OR TRIM("STSCPN") IN ('', 'A'))
          AND NOT (
              "YARCPN" = :yar AND TRIM("CMPCPN") = :cmp
              AND TRIM("BRNCPN") = :brn AND TRIM("DCDCPN") = :dcd AND "ORDCPN" = :ord
          )
        LIMIT 1
    """), {
        "coupon_no": coupon_no[:13], "yar": actual_yar, "cmp": cmp_code,
        "brn": brn_code, "dcd": dcd_code, "ord": req.order_no,
    }).fetchone()
    if dup_cpn:
        raise ValueError(f"เลขที่คูปอง {coupon_no} ถูกใช้งานแล้วในใบขอซื้อเลขที่ {int(dup_cpn[0])}")

    # 2. ตรวจสอบว่ามีใน BIKCPN แล้วหรือไม่ (KCPN: YARCPN, CMPCPN, BRNCPN, DCDCPN, ORDCPN [+ FPDCPN])
    check_cpn_sql = """
        SELECT "FU1CPN" FROM iszdta."BIKCPN"
        WHERE "YARCPN" = :yar
          AND TRIM("CMPCPN") = :cmp
          AND TRIM("BRNCPN") = :brn
          AND TRIM("DCDCPN") = :dcd
          AND "ORDCPN" = :ord
    """
    check_params: Dict[str, Any] = {
        "yar": actual_yar,
        "cmp": cmp_code,
        "brn": brn_code,
        "dcd": dcd_code,
        "ord": req.order_no,
    }
    if actual_coupon_code:
        check_cpn_sql += ' AND TRIM(COALESCE("FPDCPN", \'\')) IN (\'\', :fpd)'
        check_params["fpd"] = actual_coupon_code

    existing_cpn = db.execute(text(check_cpn_sql), check_params).mappings().fetchone()

    if existing_cpn:
        upd_cpn_sql = """
            UPDATE iszdta."BIKCPN" SET
                "DNOCPN" = :coupon_no,
                "DATCPN" = :cut_date,
                "STSCPN" = 'A'
        """
        upd_params: Dict[str, Any] = {
            "coupon_no": coupon_no[:13],
            "cut_date": cut_date_num,
            "yar": actual_yar,
            "cmp": cmp_code,
            "brn": brn_code,
            "dcd": dcd_code,
            "ord": req.order_no,
        }
        # กรณีตัดคูปองเพิ่มตาม UPDCPN: ADD FU1OM5 FU1CPN (เฉพาะเมื่อ FRDOM5 ยังไม่เป็น 'Y' และโหมด cut)
        if mode == "cut" and first_om5 and (first_om5["FRDOM5"] or "").strip() != "Y":
            upd_cpn_sql += ', "FU1CPN" = COALESCE("FU1CPN", 0) + :add_fu1'
            upd_params["add_fu1"] = float(first_om5["FU1OM5"] or 0)

        upd_cpn_sql += """
            WHERE "YARCPN" = :yar
              AND TRIM("CMPCPN") = :cmp
              AND TRIM("BRNCPN") = :brn
              AND TRIM("DCDCPN") = :dcd
              AND "ORDCPN" = :ord
        """
        if actual_coupon_code:
            upd_cpn_sql += ' AND TRIM(COALESCE("FPDCPN", \'\')) IN (\'\', :fpd)'
            upd_params["fpd"] = actual_coupon_code

        db.execute(text(upd_cpn_sql), upd_params)
    else:
        db.execute(text("""
            INSERT INTO iszdta."BIKCPN" (
                "STSCPN", "YARCPN", "CMPCPN", "BRNCPN", "DCDCPN", "ORDCPN",
                "ODTCPN", "DEPCPN", "CNOCPN", "SERCPN", "STYCPN", "FPDCPN",
                "FQ1CPN", "FU1CPN", "DNOCPN", "DATCPN"
            ) VALUES (
                'A', :yar, :cmp, :brn, :dcd, :ord,
                :odt, :dep, :cno, :ser, :sty, :fpd,
                :fq1, :fu1, :coupon_no, :cut_date
            )
        """), {
            "yar": actual_yar,
            "cmp": cmp_code,
            "brn": brn_code,
            "dcd": dcd_code,
            "ord": req.order_no,
            "odt": int(first_om5["ODTOM5"] or 0) if first_om5 else 0,
            "dep": (first_om5["DEPOM5"] or "").strip() if first_om5 else (req.department_code or ""),
            "cno": (first_om5["CNOOM5"] or "").strip() if first_om5 else "",
            "ser": (first_om5["SEROM5"] or "").strip() if first_om5 else "",
            "sty": (first_om5["STYOM5"] or "").strip() if first_om5 else "",
            "fpd": actual_coupon_code,
            "fq1": float(first_om5["FQ1OM5"] or 1) if first_om5 else 1,
            "fu1": float(first_om5["FU1OM5"] or 0) if first_om5 else 0,
            "coupon_no": coupon_no[:13],
            "cut_date": cut_date_num,
        })

    # 3. อัปเดต BIKOM5 FRDOM5 = 'Y' (UPDOM5)
    if first_om5:
        db.execute(text(f"""
            UPDATE iszdta."BIKOM5" SET "FRDOM5" = 'Y'
            WHERE {' AND '.join(where_om5)}
        """), params_om5)

    db.commit()
    return {
        "success": True,
        "message": f"บันทึกตัดคูปองเลขที่ {coupon_no} สำหรับใบขอซื้อเลขที่ {req.order_no} เรียบร้อยแล้ว",
        "coupon_no": coupon_no,
        "pay_date": format_as400_date(cut_date_num),
        "order_no": req.order_no,
    }


def cancel_coupon_service(db: Session, req: CouponCancelRequest) -> Dict[str, Any]:
    """
    ยกเลิกการตัดคูปองน้ำมัน (Soft-void STSCPN='I' และคืน FRDOM5 = 'N')
    ต้องระบุรหัสคูปอง (coupon_code) หรือลำดับรายการ (seq_no) เพื่อป้องกันการยกเลิกทั้งใบโดยไม่ตั้งใจ
    """
    cmp_code = (req.company_code or "99").strip()
    brn_code = (req.branch_code or "00").strip()
    dcd_code = (req.doc_code or "102").strip()
    coupon_code_trim = (req.coupon_code or "").strip()
    has_seq = bool(req.seq_no and req.seq_no > 0)

    if not coupon_code_trim and not has_seq:
        raise ValueError("กรุณาระบุรหัสคูปองหรือลำดับรายการที่ต้องการยกเลิก")

    if has_seq and not coupon_code_trim:
        om5_row = db.execute(text("""
            SELECT "YAROM5", TRIM(COALESCE("FPDOM5", '')) AS fpd
            FROM iszdta."BIKOM5"
            WHERE TRIM("CMPOM5") = :cmp AND TRIM("BRNOM5") = :brn
              AND TRIM("DCDOM5") = :dcd AND "ORDOM5" = :ord AND "SEQOM5" = :seq
            LIMIT 1
        """), {"cmp": cmp_code, "brn": brn_code, "dcd": dcd_code, "ord": req.order_no, "seq": req.seq_no}).mappings().fetchone()
        if om5_row and om5_row["fpd"]:
            coupon_code_trim = om5_row["fpd"]
        if not coupon_code_trim:
            raise ValueError(f"ไม่พบรหัสคูปองสำหรับลำดับรายการที่ {req.seq_no} ของใบขอซื้อเลขที่ {req.order_no}")

    del_sql = """
        UPDATE iszdta."BIKCPN" SET "STSCPN" = 'I'
        WHERE TRIM("CMPCPN") = :cmp
          AND TRIM("BRNCPN") = :brn
          AND TRIM("DCDCPN") = :dcd
          AND "ORDCPN" = :ord
          AND TRIM(COALESCE("FPDCPN", '')) IN ('', :fpd)
          AND ("STSCPN" IS NULL OR TRIM("STSCPN") IN ('', 'A'))
    """
    del_params: Dict[str, Any] = {
        "cmp": cmp_code,
        "brn": brn_code,
        "dcd": dcd_code,
        "ord": req.order_no,
        "fpd": coupon_code_trim,
    }
    if req.order_year:
        del_sql += ' AND "YARCPN" = :yar'
        del_params["yar"] = req.order_year

    db.execute(text(del_sql), del_params)

    upd_sql = """
        UPDATE iszdta."BIKOM5" SET "FRDOM5" = 'N'
        WHERE TRIM("CMPOM5") = :cmp
          AND TRIM("BRNOM5") = :brn
          AND TRIM("DCDOM5") = :dcd
          AND "ORDOM5" = :ord
    """
    upd_params: Dict[str, Any] = {
        "cmp": cmp_code,
        "brn": brn_code,
        "dcd": dcd_code,
        "ord": req.order_no,
    }
    if req.order_year:
        upd_sql += ' AND "YAROM5" = :yar'
        upd_params["yar"] = req.order_year
    if req.seq_no and req.seq_no > 0:
        upd_sql += ' AND "SEQOM5" = :seq'
        upd_params["seq"] = req.seq_no
    elif coupon_code_trim:
        upd_sql += ' AND TRIM("FPDOM5") = :fpd'
        upd_params["fpd"] = coupon_code_trim
    else:
        upd_sql += ' AND "FPDOM5" LIKE \'CP%\''

    db.execute(text(upd_sql), upd_params)
    db.commit()
    return {
        "success": True,
        "message": f"ยกเลิกการตัดคูปองของใบขอซื้อเลขที่ {req.order_no} เรียบร้อยแล้ว",
        "order_no": req.order_no,
    }
