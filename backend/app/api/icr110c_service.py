"""
ICR110C Service Engine — พิมพ์แบบฟอร์ม รับ เบิก โอนสินค้า
AS/400 Blueprint: ISZLIB/INVSRC (ICR110C, ICR110, ICR111, ICR114, ICR116, ICM111P, ICM112P, ICM113P, ICM115P)
Database: PostgreSQL schema iszdta ONLY (BIKIT2, BIKIT1, BIKPM1, BIKSTY, BIKCDE, PAYTAB READ-ONLY;
          PRTIT2 on BIKIT2 updated on reprint)
"""
import datetime
from typing import Any, Dict, List, Optional, Tuple
from fastapi import HTTPException
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session


class Icr110BatchVoucherItemReq(BaseModel):
    doc_code: str
    doc_no: int
    company_code: Optional[str] = "99"
    branch_code: Optional[str] = "00"
    form_type: Optional[str] = None


class Icr110BatchVouchersRequest(BaseModel):
    vouchers: List[Icr110BatchVoucherItemReq]


DOC_TYPE_OPTIONS: List[Dict[str, str]] = [
    {"code": "211", "name": "เอกสารรับสินค้า", "print_form": "ICM111P"},
    {"code": "212", "name": "เอกสารจ่ายสินค้า", "print_form": "ICM111P"},
    {"code": "213", "name": "เอกสารการผลิต", "print_form": "ICM111P"},
    {"code": "214", "name": "เอกสารปรับปรุงต้นทุน", "print_form": "ICM111P"},
    {"code": "220", "name": "ใบรับโอนรถยนต์ / พ่นกันสนิม", "print_form": "ICM113P"},
    {"code": "221", "name": "ใบโอนย้ายสินค้า", "print_form": "ICM112P"},
    {"code": "222", "name": "โอนสินค้าระหว่างสไตร์", "print_form": "ICM112P"},
    {"code": "611", "name": "เอกสารการรับสินค้า (รถยนต์)", "print_form": "ICM113P"},
    {"code": "614", "name": "เอกสารใบรับสินค้าอื่นๆ", "print_form": "ICM111P"},
    {"code": "115", "name": "ใบโอนย้ายคลังสินค้า", "print_form": "ICM112P"},
]

DOC_TITLES_TH: Dict[str, str] = {
    "211": "เอกสารรับสินค้า",
    "212": "เอกสารจ่ายสินค้า",
    "213": "เอกสารการผลิต",
    "214": "เอกสารปรับปรุงต้นทุน",
    "220": "ใบรับโอนรถยนต์",
    "221": "ใบโอนย้ายสินค้า",
    "222": "โอนสินค้าระหว่างสไตร์",
    "611": "เอกสารการรับสินค้า (รถยนต์)",
    "614": "เอกสารใบรับสินค้าอื่นๆ",
    "115": "ใบโอนย้ายคลังสินค้า",
    "112": "ใบส่งสินค้า",
}


def _s_trim(v: Any) -> str:
    return str(v).strip() if v is not None else ""


def _fmt_ymd_to_dmy(val: Any) -> str:
    if not val or int(val) == 0:
        return ""
    s = str(int(val)).zfill(6)
    if len(s) == 6:
        return f"{s[4:6]}/{s[2:4]}/{s[0:2]}"
    if len(s) == 8:
        return f"{s[6:8]}/{s[4:6]}/{s[2:4]}"
    return str(val)


def _parse_date_flex(val: Optional[Any]) -> Optional[int]:
    if val is None or str(val).strip() == "":
        return None
    s = str(val).strip().replace("-", "/").replace(".", "/")
    if "/" in s:
        pts = s.split("/")
        if len(pts) == 3:
            try:
                dd, mm, yy_raw = int(pts[0]), int(pts[1]), int(pts[2])
            except ValueError:
                raise HTTPException(status_code=400, detail="รูปแบบวันที่ไม่ถูกต้อง (ต้องเป็น วว/ดด/ปป)")
            yyyy = yy_raw if yy_raw >= 1900 else (2000 + yy_raw if yy_raw < 50 else 1900 + yy_raw)
            if yyyy >= 2400:
                yyyy -= 543
            try:
                dt = datetime.date(yyyy, mm, dd)
            except ValueError:
                raise HTTPException(status_code=400, detail="วันที่ที่ระบุไม่มีอยู่จริงในปฏิทิน")
            return int(f"{dt.year % 100:02d}{dt.month:02d}{dt.day:02d}")
    if s.isdigit() and len(s) == 6:
        return int(s)
    raise HTTPException(status_code=400, detail="รูปแบบวันที่ไม่ถูกต้อง (ต้องเป็น วว/ดด/ปป)")


def _ebcdic_order_sql(col_expr: str) -> str:
    return (
        f"(CASE WHEN TRIM({col_expr}) ~ '^[0-9]' THEN 2 ELSE 1 END), "
        f"(CASE WHEN TRIM({col_expr}) ~ '^[0-9]+$' THEN LPAD(TRIM({col_expr}), 10, '0') "
        f"ELSE TRIM({col_expr}) END)"
    )


def _resolve_print_form(dcd: str, fom: str, mov: str, fwh: str, twh: str) -> str:
    d = _s_trim(dcd)
    if d in ("211", "212", "213", "214", "614", "112"):
        return "ICM111P"
    if d == "220" or d == "611":
        return "ICM113P"
    if d == "222" or d == "115":
        return "ICM112P"
    if d == "221":
        # Per ICR110C.src: 221 FOMIT2='1' & MOV='01' with vehicle transfer uses ICM113P / ICM112P
        if _s_trim(fom) in ("1", "") and _s_trim(mov) == "01" and _s_trim(fwh) in ("GD1", "GD2", "GD3"):
            return "ICM113P"
        return "ICM112P"
    return "ICM111P"


def _thai_month_year(db: Session, ymd_num: int) -> Tuple[str, str]:
    s = str(int(ymd_num or 0)).zfill(6)
    if not ymd_num or len(s) < 6:
        return "-", "-"
    yy, mm, dd = s[0:2], s[2:4], s[4:6]
    m_row = db.execute(
        text('SELECT TRIM("TABTNM") AS tnm FROM iszdta."PAYTAB" WHERE TRIM("TABCID") = \'MTH\' AND TRIM("TABCNO") = :m LIMIT 1'),
        {"m": mm},
    ).mappings().fetchone()
    months = [
        "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
        "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม",
    ]
    m_idx = int(mm) if mm.isdigit() else 0
    m_name = _s_trim(m_row["tnm"]) if (m_row and m_row["tnm"]) else (months[m_idx - 1] if 1 <= m_idx <= 12 else mm)
    be_year = 2000 + int(yy) + 543
    return dd, f"{m_name} พ.ศ. {be_year}"


def get_options(db: Session) -> Dict[str, Any]:
    companies = db.execute(text(f"""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name
        FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'CM' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
          AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') = 'A'
        ORDER BY {_ebcdic_order_sql('"CNOCDE"')} ASC
    """)).mappings().fetchall()

    branches_raw = db.execute(text(f"""
        SELECT TRIM("CNOCDE") AS full_code, TRIM("TNMCDE") AS name
        FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'BN' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
          AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') = 'A'
        ORDER BY {_ebcdic_order_sql('"CNOCDE"')} ASC
    """)).mappings().fetchall()
    branches = []
    for b in branches_raw:
        fc = str(b["full_code"] or "").strip()
        if len(fc) == 4:
            branches.append({"code": fc[2:4], "company_code": fc[0:2], "name": b["name"] or fc})
        elif fc:
            branches.append({"code": fc[-2:], "company_code": "", "name": b["name"] or fc})

    warehouses = db.execute(text(f"""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name
        FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'WH' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
          AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') = 'A'
        ORDER BY {_ebcdic_order_sql('"CNOCDE"')} ASC
    """)).mappings().fetchall()

    return {
        "companies": [dict(r) for r in companies],
        "branches": branches,
        "warehouses": [dict(r) for r in warehouses],
        "doc_types": DOC_TYPE_OPTIONS,
    }


def list_vouchers(
    db: Session,
    company_code: Optional[str] = "99",
    branch_code: Optional[str] = None,
    year: Optional[str] = None,
    doc_code: Optional[str] = None,
    doc_no_from: Optional[int] = None,
    doc_no_to: Optional[int] = None,
    doc_no: Optional[int] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    status_filter: Optional[str] = "ALL",
    form_filter: Optional[str] = "ALL",
    search: Optional[str] = None,
    limit: int = 500,
    offset: int = 0,
) -> Dict[str, Any]:
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if company_code and company_code.strip() and company_code.strip() != "ALL":
        conditions.append("c.company_code = :cmp")
        params["cmp"] = company_code.strip()[:2]

    if branch_code and branch_code.strip() and branch_code.strip() != "ALL":
        conditions.append("c.branch_code = :brn")
        params["brn"] = branch_code.strip()[:2]

    if doc_code and doc_code.strip() and doc_code.strip() != "ALL":
        dcd_clean = doc_code.strip()[:3]
        if dcd_clean == "220":
            conditions.append(
                "(c.doc_code = '220' OR (c.doc_code = '221' AND c.form_mode = '1' AND c.movement_code = '01'))"
            )
        else:
            conditions.append("c.doc_code = :dcd")
            params["dcd"] = dcd_clean

    if doc_no_from is not None:
        conditions.append("c.doc_no >= :dno_from")
        params["dno_from"] = doc_no_from

    if doc_no_to is not None:
        conditions.append("c.doc_no <= :dno_to")
        params["dno_to"] = doc_no_to

    if doc_no is not None:
        conditions.append("c.doc_no = :dno")
        params["dno"] = doc_no

    if year and year.strip():
        conditions.append("LPAD(CAST(c.doc_date AS TEXT), 6, '0') LIKE :yr_pat")
        params["yr_pat"] = f"{year.strip()[-2:]}%"

    dt_from_num = _parse_date_flex(date_from)
    if dt_from_num is not None:
        conditions.append("c.doc_date >= :dt_from")
        params["dt_from"] = dt_from_num

    dt_to_num = _parse_date_flex(date_to)
    if dt_to_num is not None:
        conditions.append("c.doc_date <= :dt_to")
        params["dt_to"] = dt_to_num

    if status_filter and status_filter.strip() in ("A", "I"):
        conditions.append("c.status = :sts_f")
        params["sts_f"] = status_filter.strip()

    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        conditions.append("""(
            CAST(c.doc_no AS TEXT) ILIKE :s
            OR LPAD(CAST(c.doc_no AS TEXT), 6, '0') ILIKE :s
            OR c.ref_doc ILIKE :s
            OR c.description ILIKE :s
            OR c.items_summary ILIKE :s
            OR c.serials_summary ILIKE :s
        )""")

    where_clause = " AND ".join(conditions)
    sts_expr = 'COALESCE(NULLIF(TRIM(t."STSIT2"), \'\'), \'A\')'
    amt_expr = 'COALESCE(NULLIF(COALESCE(t."CT1IT2", 0) + COALESCE(t."CT2IT2", 0), 0), COALESCE(t."AT1IT2", 0), 0)'

    sql = text(f"""
        WITH v_it2 AS (
            SELECT
                CASE WHEN BOOL_OR({sts_expr} = 'A') THEN 'A' ELSE 'I' END AS status,
                TRIM(t."CMPIT2") AS company_code,
                TRIM(t."BRNIT2") AS branch_code,
                TRIM(t."DCDIT2") AS doc_code,
                CAST(t."DNOIT2" AS BIGINT) AS doc_no,
                1 AS seq_no,
                COALESCE(MAX(CASE WHEN {sts_expr} = 'A' THEN t."IDTIT2" END), MAX(t."IDTIT2")) AS doc_date,
                COALESCE(MAX(NULLIF(TRIM(t."RDNIT2"), '')), '') AS ref_doc,
                COALESCE(MAX(NULLIF(TRIM(t."DESIT2"), '')), '') AS description,
                CASE WHEN BOOL_OR({sts_expr} = 'A')
                    THEN SUM(CASE WHEN {sts_expr} = 'A' THEN {amt_expr} ELSE 0 END)
                    ELSE SUM({amt_expr})
                END AS total_amount,
                0.0 AS vat_amount,
                COALESCE(MAX(NULLIF(TRIM(t."FWHIT2"), '')), '') AS from_wh,
                COALESCE(MAX(NULLIF(TRIM(t."TWHIT2"), '')), '') AS to_wh,
                COALESCE(MAX(NULLIF(TRIM(t."ABBIT2"), '')), '') AS abb_wh,
                COALESCE(MAX(COALESCE(NULLIF(TRIM(t."FOMIT2"), ''), '1')), '1') AS form_mode,
                COALESCE(MAX(NULLIF(TRIM(t."MOVIT2"), '')), '01') AS movement_code,
                MAX(CASE WHEN TRIM(COALESCE(t."PRTIT2", '')) = 'Y' THEN 1 ELSE 0 END) AS printed_int,
                CASE WHEN BOOL_OR({sts_expr} = 'A')
                    THEN COUNT(*) FILTER (WHERE {sts_expr} = 'A')
                    ELSE COUNT(*)
                END AS line_count,
                CASE WHEN BOOL_OR({sts_expr} = 'A')
                    THEN SUM(CASE WHEN {sts_expr} = 'A' THEN COALESCE(t."QT1IT2", 0) ELSE 0 END)
                    ELSE SUM(COALESCE(t."QT1IT2", 0))
                END AS total_qty,
                COALESCE(STRING_AGG(DISTINCT TRIM(t."ITNIT2"), ', ') FILTER (WHERE TRIM(t."ITNIT2") != ''), '') AS items_summary,
                COALESCE(STRING_AGG(DISTINCT TRIM(t."SERIT2"), ', ') FILTER (WHERE TRIM(t."SERIT2") != ''), '') AS serials_summary,
                MAX(CASE WHEN TRIM(COALESCE(pm."ITCPM1", '')) NOT IN ('2', '3', '6') THEN 1 ELSE 0 END) AS rustproof_int
            FROM iszdta."BIKIT2" t
            LEFT JOIN iszdta."BIKPM1" pm ON TRIM(t."ITNIT2") = TRIM(pm."ITNPM1")
            WHERE MOD(CAST(COALESCE(t."SEQIT2", 0) AS INTEGER), 10) = 0
            GROUP BY TRIM(t."CMPIT2"), TRIM(t."BRNIT2"), TRIM(t."DCDIT2"), CAST(t."DNOIT2" AS BIGINT)
        ),
        v_it1 AS (
            SELECT
                COALESCE(MAX(NULLIF(TRIM(h."STSIT1"), '')), 'A') AS status,
                TRIM(h."CMPIT1") AS company_code,
                TRIM(h."BRNIT1") AS branch_code,
                TRIM(h."DCDIT1") AS doc_code,
                CAST(h."DNOIT1" AS BIGINT) AS doc_no,
                1 AS seq_no,
                MIN(h."IDTIT1") AS doc_date,
                COALESCE(MIN(NULLIF(TRIM(h."RDNIT1"), '')), '') AS ref_doc,
                COALESCE(MIN(NULLIF(TRIM(h."DESIT1"), '')), '') AS description,
                SUM(COALESCE(h."AT1IT1", 0)) AS total_amount,
                SUM(COALESCE(h."VAMIT1", 0)) AS vat_amount,
                COALESCE(MIN(NULLIF(TRIM(h."FWHIT1"), '')), 'W00') AS from_wh,
                COALESCE(MIN(NULLIF(TRIM(h."TWHIT1"), '')), '') AS to_wh,
                '' AS abb_wh,
                '1' AS form_mode,
                COALESCE(MIN(NULLIF(TRIM(h."MOVIT1"), '')), '01') AS movement_code,
                0 AS printed_int,
                COUNT(*) AS line_count,
                SUM(COALESCE(h."QT1IT1", 0)) AS total_qty,
                COALESCE(STRING_AGG(DISTINCT TRIM(h."ITNIT1"), ', ') FILTER (WHERE TRIM(h."ITNIT1") != ''), '') AS items_summary,
                COALESCE(STRING_AGG(DISTINCT TRIM(h."SERIT1"), ', ') FILTER (WHERE TRIM(h."SERIT1") != ''), '') AS serials_summary,
                0 AS rustproof_int
            FROM iszdta."BIKIT1" h
            WHERE NOT EXISTS (
                SELECT 1 FROM v_it2
                WHERE v_it2.company_code = TRIM(h."CMPIT1")
                  AND v_it2.branch_code = TRIM(h."BRNIT1")
                  AND v_it2.doc_code = TRIM(h."DCDIT1")
                  AND v_it2.doc_no = CAST(h."DNOIT1" AS BIGINT)
            )
            GROUP BY TRIM(h."CMPIT1"), TRIM(h."BRNIT1"), TRIM(h."DCDIT1"), CAST(h."DNOIT1" AS BIGINT)
        ),
        combined AS (
            SELECT * FROM v_it2
            UNION ALL
            SELECT * FROM v_it1
        )
        SELECT
            c.*,
            COALESCE(NULLIF(TRIM(fw."TNMCDE"), ''), CASE WHEN c.from_wh = 'GD3' THEN 'คลังระหว่างโอนอู่ต่อเติม' WHEN c.from_wh = 'GD2' THEN 'คลังระหว่างโอนสาขา' ELSE c.from_wh END) AS from_wh_name,
            COALESCE(NULLIF(TRIM(tw."TNMCDE"), ''), CASE WHEN c.to_wh = 'GD3' THEN 'คลังระหว่างโอนอู่ต่อเติม' WHEN c.to_wh = 'GD2' THEN 'คลังระหว่างโอนสาขา' ELSE c.to_wh END) AS to_wh_name,
            COALESCE(TRIM(aw."TNMCDE"), c.abb_wh) AS abb_wh_name,
            COALESCE(TRIM(mv."TNMCDE"), c.movement_code) AS movement_name,
            COALESCE(TRIM(dc."TNMCDE"), '') AS dc_name
        FROM combined c
        LEFT JOIN iszdta."BIKCDE" fw ON c.from_wh = TRIM(fw."CNOCDE") AND fw."CIDCDE" = 'WH'
        LEFT JOIN iszdta."BIKCDE" tw ON c.to_wh = TRIM(tw."CNOCDE") AND tw."CIDCDE" = 'WH'
        LEFT JOIN iszdta."BIKCDE" aw ON c.abb_wh = TRIM(aw."CNOCDE") AND aw."CIDCDE" = 'WH'
        LEFT JOIN iszdta."BIKCDE" mv ON c.movement_code = TRIM(mv."CNOCDE") AND mv."CIDCDE" = 'MV'
        LEFT JOIN iszdta."BIKCDE" dc ON c.doc_code = TRIM(dc."CNOCDE") AND dc."CIDCDE" = 'DC'
        WHERE {where_clause}
        ORDER BY c.doc_date DESC, c.doc_no DESC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    total_amount = 0.0
    total_qty = 0.0
    ff = _s_trim(form_filter).upper()

    for r in rows:
        item = dict(r)
        dcd = _s_trim(item["doc_code"])
        fom = _s_trim(item.pop("form_mode", "1"))
        mov = _s_trim(item["movement_code"])
        fwh = _s_trim(item["from_wh"])
        twh = _s_trim(item["to_wh"])
        abb = _s_trim(item.pop("abb_wh", ""))
        abb_name = _s_trim(item.pop("abb_wh_name", ""))
        dc_name = _s_trim(item.pop("dc_name", ""))
        p_form = _resolve_print_form(dcd, fom, mov, fwh, twh)
        supports_rp = bool(item.pop("rustproof_int", 0)) and dcd in ("220", "221")
        if ff and ff != "ALL":
            if ff == "ICM115P" and not supports_rp:
                continue
            elif ff != "ICM115P" and p_form != ff:
                continue

        d_val = int(item["doc_date"] or 0)
        item["doc_date_formatted"] = _fmt_ymd_to_dmy(d_val)
        item["doc_no"] = int(item["doc_no"] or 0)
        item["doc_no_formatted"] = str(item["doc_no"]).zfill(6)
        item["total_amount"] = round(float(item["total_amount"] or 0), 2)
        item["vat_amount"] = round(float(item["vat_amount"] or 0), 2)
        item["line_count"] = int(item["line_count"] or 1)
        item["total_qty"] = float(item["total_qty"] or 0)
        item["doc_code_name"] = DOC_TITLES_TH.get(dcd, dc_name or f"เอกสาร {dcd}")
        item["print_form"] = p_form
        item["supports_rustproof"] = supports_rp
        item["is_printed"] = bool(item.pop("printed_int", 0))
        if fwh in ("GD2", "GD3") and abb:
            item["from_wh_display"] = f"{abb} {abb_name}".strip()
        else:
            item["from_wh_display"] = f"{fwh} {item['from_wh_name']}".strip()
        if twh in ("GD2", "GD3") and abb:
            item["to_wh_display"] = f"{abb} {abb_name}".strip()
        else:
            item["to_wh_display"] = f"{twh} {item['to_wh_name']}".strip()

        if item["status"] == "A":
            total_amount += item["total_amount"]
            total_qty += item["total_qty"]
        items.append(item)

    return {
        "total": len(items),
        "total_qty": total_qty,
        "total_amount": round(total_amount, 2),
        "items": items,
    }


def get_voucher_detail(
    db: Session,
    doc_code: str,
    doc_no: int,
    company_code: Optional[str] = "99",
    branch_code: Optional[str] = "00",
    form_type: Optional[str] = None,
) -> Dict[str, Any]:
    clean_dcd = _s_trim(doc_code)
    cmp_c = _s_trim(company_code)
    brn_c = _s_trim(branch_code)

    conds = ['t."DNOIT2" = :dno', 'MOD(CAST(COALESCE(t."SEQIT2", 0) AS INTEGER), 10) = 0']
    params: Dict[str, Any] = {"dno": doc_no}
    if clean_dcd == "220":
        conds.append(
            '(TRIM(t."DCDIT2") = \'220\' OR (TRIM(t."DCDIT2") = \'221\' AND COALESCE(NULLIF(TRIM(t."FOMIT2"), \'\'), \'1\') = \'1\' AND TRIM(COALESCE(t."MOVIT2", \'\')) = \'01\'))'
        )
    else:
        conds.append('TRIM(t."DCDIT2") = :dcd')
        params["dcd"] = clean_dcd

    if cmp_c and cmp_c != "ALL":
        conds.append('TRIM(t."CMPIT2") = :cmp')
        params["cmp"] = cmp_c[:2]
    if brn_c and brn_c != "ALL":
        conds.append('TRIM(t."BRNIT2") = :brn')
        params["brn"] = brn_c[:2]

    where_clause = " AND ".join(conds)
    rows = db.execute(text(f"""
        SELECT
            COALESCE(NULLIF(TRIM(t."STSIT2"), ''), 'A') AS status,
            TRIM(t."CMPIT2") AS company_code,
            TRIM(t."BRNIT2") AS branch_code,
            TRIM(t."DCDIT2") AS doc_code,
            CAST(t."DNOIT2" AS BIGINT) AS doc_no,
            CAST(t."SEQIT2" AS INTEGER) AS seq_no,
            t."IDTIT2" AS doc_date,
            TRIM(COALESCE(t."MOVIT2", '01')) AS movement_code,
            COALESCE(TRIM(m."TNMCDE"), TRIM(t."MOVIT2")) AS movement_name,
            TRIM(COALESCE(t."FWHIT2", '')) AS from_whs,
            COALESCE(NULLIF(TRIM(fw."TNMCDE"), ''), CASE WHEN TRIM(t."FWHIT2") = 'GD3' THEN 'คลังระหว่างโอนอู่ต่อเติม' WHEN TRIM(t."FWHIT2") = 'GD2' THEN 'คลังระหว่างโอนสาขา' ELSE TRIM(t."FWHIT2") END) AS from_whs_name,
            TRIM(COALESCE(t."TWHIT2", '')) AS to_whs,
            COALESCE(NULLIF(TRIM(tw."TNMCDE"), ''), CASE WHEN TRIM(t."TWHIT2") = 'GD3' THEN 'คลังระหว่างโอนอู่ต่อเติม' WHEN TRIM(t."TWHIT2") = 'GD2' THEN 'คลังระหว่างโอนสาขา' ELSE TRIM(t."TWHIT2") END) AS to_whs_name,
            TRIM(COALESCE(t."ABBIT2", '')) AS abb_wh,
            COALESCE(TRIM(aw."TNMCDE"), TRIM(COALESCE(t."ABBIT2", ''))) AS abb_wh_name,
            COALESCE(NULLIF(TRIM(t."FOMIT2"), ''), '1') AS form_mode,
            TRIM(COALESCE(t."PRTIT2", 'N')) AS print_flag,
            TRIM(COALESCE(t."ITNIT2", '')) AS item_code,
            COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), TRIM(p."EN1PM1"), TRIM(s."TATSTY"), TRIM(t."ITNIT2")) AS item_name,
            TRIM(COALESCE(p."ITCPM1", '')) AS item_category,
            TRIM(COALESCE(t."COLIT2", '')) AS color_code,
            COALESCE(TRIM(c."TNMCDE"), TRIM(t."COLIT2")) AS color_name,
            TRIM(COALESCE(t."SERIT2", '')) AS serial_no,
            COALESCE(TRIM(s."SNOSTY"), '') AS engine_no,
            COALESCE(t."QT1IT2", 0) AS qty,
            COALESCE(t."QT2IT2", 0) AS qty2,
            COALESCE(NULLIF(TRIM(p."UT1PM1"), ''), 'คัน') AS unit,
            COALESCE(TRIM(p."UT2PM1"), '') AS unit2,
            COALESCE(NULLIF(t."UC1IT2", 0), t."CT1IT2", 0) AS unit_cost,
            COALESCE(NULLIF(COALESCE(t."CT1IT2", 0) + COALESCE(t."CT2IT2", 0), 0), COALESCE(t."AT1IT2", 0), 0) AS total_amount,
            COALESCE(t."TRAIT2", 0) AS transfer_amount,
            TRIM(COALESCE(t."RDNIT2", '')) AS ref_doc_no,
            COALESCE(t."RDTIT2", 0) AS ref_doc_date,
            TRIM(COALESCE(t."DESIT2", '')) AS description,
            TRIM(COALESCE(t."NA1IT2", '')) AS remarks_1,
            TRIM(COALESCE(t."NA2IT2", '')) AS remarks_2,
            TRIM(COALESCE(t."USRIT2", '')) AS user_id
        FROM iszdta."BIKIT2" t
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(t."ITNIT2") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKSTY" s ON TRIM(t."SERIT2") = TRIM(s."SERSTY")
        LEFT JOIN iszdta."BIKCDE" m ON TRIM(t."MOVIT2") = TRIM(m."CNOCDE") AND m."CIDCDE" = 'MV'
        LEFT JOIN iszdta."BIKCDE" c ON TRIM(t."COLIT2") = TRIM(c."CNOCDE") AND c."CIDCDE" = 'IC'
        LEFT JOIN iszdta."BIKCDE" fw ON TRIM(t."FWHIT2") = TRIM(fw."CNOCDE") AND fw."CIDCDE" = 'WH'
        LEFT JOIN iszdta."BIKCDE" tw ON TRIM(t."TWHIT2") = TRIM(tw."CNOCDE") AND tw."CIDCDE" = 'WH'
        LEFT JOIN iszdta."BIKCDE" aw ON TRIM(COALESCE(t."ABBIT2", '')) = TRIM(aw."CNOCDE") AND aw."CIDCDE" = 'WH'
        WHERE {where_clause}
        ORDER BY t."SEQIT2" ASC
    """), params).mappings().fetchall()

    if not rows:
        c1 = ['TRIM(h."DCDIT1") = :dcd', 'h."DNOIT1" = :dno']
        p1: Dict[str, Any] = {"dcd": clean_dcd, "dno": doc_no}
        if cmp_c and cmp_c != "ALL":
            c1.append('TRIM(h."CMPIT1") = :cmp')
            p1["cmp"] = cmp_c[:2]
        if brn_c and brn_c != "ALL":
            c1.append('TRIM(h."BRNIT1") = :brn')
            p1["brn"] = brn_c[:2]
        rows = db.execute(text(f"""
            SELECT
                COALESCE(NULLIF(TRIM(h."STSIT1"), ''), 'A') AS status,
                TRIM(h."CMPIT1") AS company_code,
                TRIM(h."BRNIT1") AS branch_code,
                TRIM(h."DCDIT1") AS doc_code,
                CAST(h."DNOIT1" AS BIGINT) AS doc_no,
                CAST(h."SEQIT1" AS INTEGER) AS seq_no,
                h."IDTIT1" AS doc_date,
                TRIM(COALESCE(h."MOVIT1", '01')) AS movement_code,
                COALESCE(TRIM(m."TNMCDE"), TRIM(h."MOVIT1"), '01') AS movement_name,
                TRIM(COALESCE(h."FWHIT1", '')) AS from_whs,
                COALESCE(TRIM(fw."TNMCDE"), TRIM(h."FWHIT1"), 'ระยอง') AS from_whs_name,
                TRIM(COALESCE(h."TWHIT1", '')) AS to_whs,
                COALESCE(TRIM(tw."TNMCDE"), TRIM(h."TWHIT1"), '') AS to_whs_name,
                '' AS abb_wh,
                '' AS abb_wh_name,
                '1' AS form_mode,
                'N' AS print_flag,
                TRIM(COALESCE(h."ITNIT1", '')) AS item_code,
                COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), TRIM(p."EN1PM1"), TRIM(h."ITNIT1")) AS item_name,
                TRIM(COALESCE(p."ITCPM1", '')) AS item_category,
                TRIM(COALESCE(h."COLIT1", '')) AS color_code,
                COALESCE(TRIM(c."TNMCDE"), TRIM(h."COLIT1")) AS color_name,
                TRIM(COALESCE(h."SERIT1", '')) AS serial_no,
                COALESCE(TRIM(s."SNOSTY"), '') AS engine_no,
                COALESCE(h."QT1IT1", 0) AS qty,
                COALESCE(h."QT2IT1", 0) AS qty2,
                COALESCE(NULLIF(TRIM(p."UT1PM1"), ''), 'คัน') AS unit,
                COALESCE(TRIM(p."UT2PM1"), '') AS unit2,
                COALESCE(h."UC1IT1", 0) AS unit_cost,
                COALESCE(h."AT1IT1", 0) AS total_amount,
                0.0 AS transfer_amount,
                TRIM(COALESCE(h."RDNIT1", '')) AS ref_doc_no,
                0 AS ref_doc_date,
                COALESCE(TRIM(h."DESIT1"), TRIM(h."RDNIT1"), '') AS description,
                '' AS remarks_1,
                '' AS remarks_2,
                'SYS' AS user_id
            FROM iszdta."BIKIT1" h
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(h."ITNIT1") = TRIM(p."ITNPM1")
            LEFT JOIN iszdta."BIKSTY" s ON TRIM(h."SERIT1") = TRIM(s."SERSTY")
            LEFT JOIN iszdta."BIKCDE" m ON TRIM(h."MOVIT1") = TRIM(m."CNOCDE") AND m."CIDCDE" = 'MV'
            LEFT JOIN iszdta."BIKCDE" c ON TRIM(h."COLIT1") = TRIM(c."CNOCDE") AND c."CIDCDE" = 'IC'
            LEFT JOIN iszdta."BIKCDE" fw ON TRIM(h."FWHIT1") = TRIM(fw."CNOCDE") AND fw."CIDCDE" = 'WH'
            LEFT JOIN iszdta."BIKCDE" tw ON TRIM(h."TWHIT1") = TRIM(tw."CNOCDE") AND tw."CIDCDE" = 'WH'
            WHERE {' AND '.join(c1)}
            ORDER BY h."SEQIT1" ASC
        """), p1).mappings().fetchall()

    if not rows:
        raise HTTPException(status_code=404, detail=f"ไม่พบเอกสาร {clean_dcd}/{doc_no}")

    first = dict(rows[0])
    lines = []
    tot_qty = 0.0
    tot_amt = 0.0
    supports_rp = False

    for r in rows:
        line = dict(r)
        itc = _s_trim(line.pop("item_category", ""))
        if itc not in ("2", "3", "6"):
            supports_rp = True
        line["doc_no"] = int(line["doc_no"] or 0)
        line["seq_no"] = int(line["seq_no"] or 0)
        line["qty"] = float(line["qty"] or 0)
        line["qty2"] = float(line["qty2"] or 0)
        line["unit_cost"] = float(line["unit_cost"] or 0)
        line["total_amount"] = float(line["total_amount"] or 0)
        line["transfer_amount"] = float(line["transfer_amount"] or 0)
        line["doc_date_formatted"] = _fmt_ymd_to_dmy(line["doc_date"])
        line["ref_doc_date_formatted"] = _fmt_ymd_to_dmy(line.get("ref_doc_date"))
        tot_qty += line["qty"]
        tot_amt += line["total_amount"]
        lines.append(line)

    cmp_code = first["company_code"]
    brn_code = first["branch_code"]
    cmp_name = db.execute(
        text('SELECT TRIM("TNMCDE") FROM iszdta."BIKCDE" WHERE "CIDCDE" = \'CM\' AND TRIM("CNOCDE") = :c LIMIT 1'),
        {"c": cmp_code},
    ).scalar() or ("บ.ระยองอีซูซุเซลส์ จก." if cmp_code == "99" else cmp_code)
    brn_name = db.execute(
        text('SELECT TRIM("TNMCDE") FROM iszdta."BIKCDE" WHERE "CIDCDE" = \'BN\' AND TRIM("CNOCDE") = :cb LIMIT 1'),
        {"cb": f"{cmp_code}{brn_code}"},
    ).scalar() or ("สำนักงานใหญ่" if brn_code == "00" else f"สาขา {brn_code}")

    doc_dt_num = int(first["doc_date"] or 0)
    d_str = str(doc_dt_num).zfill(6)
    period = f"{d_str[2:4]}/{d_str[0:2]}" if doc_dt_num else ""
    doc_day, doc_thai_month_year = _thai_month_year(db, doc_dt_num)

    fwh, twh = _s_trim(first["from_whs"]), _s_trim(first["to_whs"])
    abb, abb_name = _s_trim(first.get("abb_wh")), _s_trim(first.get("abb_wh_name"))
    from_disp = f"{abb} {abb_name}".strip() if (fwh in ("GD2", "GD3") and abb) else f"{fwh} {first['from_whs_name']}".strip()
    to_disp = f"{abb} {abb_name}".strip() if (twh in ("GD2", "GD3") and abb) else f"{twh} {first['to_whs_name']}".strip()

    auto_form = _resolve_print_form(first["doc_code"], first.get("form_mode", "1"), first["movement_code"], fwh, twh)
    if clean_dcd == "220" and not form_type:
        auto_form = "ICM113P"
    chosen_form = _s_trim(form_type).upper() or auto_form

    header = {
        "status": first["status"],
        "company_code": cmp_code,
        "company_name": cmp_name,
        "branch_code": brn_code,
        "branch_name": brn_name,
        "doc_code": first["doc_code"],
        "doc_code_name": DOC_TITLES_TH.get(first["doc_code"], f"เอกสาร {first['doc_code']}"),
        "doc_no": int(first["doc_no"]),
        "doc_no_formatted": str(int(first["doc_no"])).zfill(6),
        "doc_date": doc_dt_num,
        "doc_date_formatted": _fmt_ymd_to_dmy(doc_dt_num),
        "doc_day": doc_day,
        "doc_thai_month_year": doc_thai_month_year,
        "period": period,
        "movement_code": first["movement_code"],
        "movement_name": first["movement_name"],
        "from_whs": fwh,
        "from_whs_name": first["from_whs_name"],
        "from_whs_display": from_disp,
        "to_whs": twh,
        "to_whs_name": first["to_whs_name"],
        "to_whs_display": to_disp,
        "transfer_amount": round(float(first.get("transfer_amount") or 0), 2),
        "ref_doc_no": _s_trim(first.get("ref_doc_no")),
        "ref_doc_date_formatted": _fmt_ymd_to_dmy(first.get("ref_doc_date")),
        "description": first["description"],
        "remarks_1": first["remarks_1"],
        "remarks_2": first["remarks_2"],
        "user_id": first["user_id"],
        "is_printed": _s_trim(first.get("print_flag")) == "Y",
        "print_form": chosen_form,
        "supports_rustproof": supports_rp,
        "total_items": len(lines),
        "total_qty": round(tot_qty, 2),
        "total_amount": round(tot_amt, 2),
    }
    return {"header": header, "items": lines}


def get_batch_vouchers(db: Session, payload: Icr110BatchVouchersRequest) -> Dict[str, Any]:
    vouchers = []
    for v in payload.vouchers:
        try:
            detail = get_voucher_detail(
                db,
                doc_code=v.doc_code,
                doc_no=v.doc_no,
                company_code=v.company_code or "99",
                branch_code=v.branch_code or "00",
                form_type=v.form_type,
            )
            vouchers.append(detail)
        except Exception:
            continue
    return {"count": len(vouchers), "vouchers": vouchers}


def mark_printed(
    db: Session,
    doc_code: str,
    doc_no: int,
    company_code: Optional[str] = "99",
    branch_code: Optional[str] = "00",
) -> Dict[str, Any]:
    clean_dcd = _s_trim(doc_code)
    cmp_c = _s_trim(company_code) or "99"
    brn_c = _s_trim(branch_code) or "00"
    dcd_cond = 'TRIM("DCDIT2") IN (\'220\', \'221\')' if clean_dcd == "220" else 'TRIM("DCDIT2") = :dcd'
    params: Dict[str, Any] = {"cmp": cmp_c[:2], "brn": brn_c[:2], "dno": doc_no}
    if clean_dcd != "220":
        params["dcd"] = clean_dcd[:3]
    db.execute(text(f"""
        UPDATE iszdta."BIKIT2"
        SET "PRTIT2" = 'Y'
        WHERE TRIM("CMPIT2") = :cmp AND TRIM("BRNIT2") = :brn
          AND {dcd_cond} AND "DNOIT2" = :dno
    """), params)
    db.commit()
    return {"success": True, "is_printed": True}
