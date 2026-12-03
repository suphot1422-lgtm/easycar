"""
ICM230C Business Service — บันทึก/แก้ไข รับรถจากอู่ต่อเติม (Receive Return from Workshop)
100% AS/400 Blueprint: ISZLIB/INVSRC(ICM230C, ICM230, ICM230S, ICM113, ICM113P)
Database: PostgreSQL schema iszdta
"""
from datetime import datetime, date
from typing import Any, Dict, List, Optional, Tuple
from fastapi import HTTPException
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session


# ── Pydantic Request Models ──────────────────────────────────────────────────
class ICM230ItemLine(BaseModel):
    seq_no: Optional[int] = None
    frame_no: str
    engine_no: Optional[str] = ""
    item_code: Optional[str] = ""
    item_name: Optional[str] = ""
    color_code: Optional[str] = ""
    color_name: Optional[str] = ""
    from_whs: Optional[str] = "GD3"
    to_whs: Optional[str] = "W00"
    qty: float = 1.0
    qty2: float = 0.0
    unit_cost: float = 0.0
    cost2: float = 0.0
    transfer_amount: Optional[float] = 0.0
    ref_doc: Optional[str] = ""
    ref_date: Optional[str] = ""
    remarks_1: Optional[str] = ""
    remarks_2: Optional[str] = ""
    description: Optional[str] = ""


class ICM230SaveRequest(BaseModel):
    company_code: str = "99"
    branch_code: str = "00"
    doc_code: str = "221"
    period: Optional[str] = ""
    doc_date: str
    frame_no: Optional[str] = ""
    engine_no: Optional[str] = ""
    color_code: Optional[str] = ""
    from_whs: Optional[str] = "GD3"
    to_whs: Optional[str] = "W00"
    ref_doc: Optional[str] = ""
    ref_date: Optional[str] = ""
    transfer_amount: Optional[float] = 0.0
    remarks_1: Optional[str] = ""
    remarks_2: Optional[str] = ""
    description: Optional[str] = ""
    user_id: Optional[str] = "ADMIN"
    items: List[ICM230ItemLine] = []


# ── Date / Format Helpers ────────────────────────────────────────────────────
def format_as400_date(val: Optional[Any]) -> str:
    if not val or int(val) == 0:
        return ""
    s = str(int(val)).zfill(6)
    if len(s) == 6:
        return f"{s[4:6]}/{s[2:4]}/{s[0:2]}"
    if len(s) == 8:
        return f"{s[6:8]}/{s[4:6]}/{s[2:4]}"
    return str(val)


def format_doc_no_6(val: Optional[Any]) -> str:
    if val is None or val == "":
        return ""
    s = str(int(val)) if isinstance(val, (int, float)) or str(val).strip().isdigit() else str(val).strip()
    return s.zfill(6) if s.isdigit() and len(s) <= 6 else s


def parse_date_to_as400(date_str: Optional[str]) -> Optional[int]:
    if not date_str:
        return None
    clean = str(date_str).strip().replace("-", "/").replace(".", "/")
    if not clean:
        return None
    parts = clean.split("/")
    if len(parts) == 3:
        if len(parts[0]) == 4:
            yyyy, mm, dd = int(parts[0]), int(parts[1]), int(parts[2])
            yy = yyyy % 100
        else:
            dd, mm, y_raw = int(parts[0]), int(parts[1]), int(parts[2])
            yy = (y_raw - 543) % 100 if y_raw >= 2400 else y_raw % 100
            yyyy = 2000 + yy if yy < 50 else 1900 + yy
        try:
            date(yyyy, mm, dd)
        except ValueError:
            return None
        return int(f"{yy:02d}{mm:02d}{dd:02d}")
    if len(clean) == 6 and clean.isdigit():
        dd, mm, yy = int(clean[0:2]), int(clean[2:4]), int(clean[4:6])
        yyyy = 2000 + yy if yy < 50 else 1900 + yy
        try:
            date(yyyy, mm, dd)
            return int(f"{yy:02d}{mm:02d}{dd:02d}")
        except ValueError:
            return None
    return None


def parse_period_mmyy(period_str: Optional[str], fallback_date_num: Optional[int] = None) -> Tuple[int, int]:
    if period_str and period_str.strip():
        clean = period_str.strip().replace("-", "/")
        if "/" in clean:
            p = clean.split("/")
            if len(p) == 2 and p[0].isdigit() and p[1].isdigit():
                mm, yy = int(p[0]), int(p[1]) % 100
                return mm, yy
        elif clean.isdigit() and len(clean) == 4:
            return int(clean[0:2]), int(clean[2:4])
    if fallback_date_num:
        s = str(fallback_date_num).zfill(6)
        return int(s[2:4]), int(s[0:2])
    now = datetime.now()
    return now.month, now.year % 100


def _parse_da_ddmmyy(val: Optional[Any]) -> Tuple[int, str]:
    if not val or int(val) == 0:
        return 0, ""
    s = str(int(val)).zfill(6)
    dd, mm, yy = s[0:2], s[2:4], s[4:6]
    return int(f"{yy}{mm}{dd}"), f"{dd}/{mm}/{yy}"


def _split_acc(acc_str: str) -> Tuple[str, str, str, str]:
    s = (acc_str or "").ljust(7)
    return s[0:1], s[1:2], s[2:4], s[4:7]


def _default_twh_for_branch(brn: str) -> str:
    b = (brn or "00").strip().zfill(2)
    return f"W{b}" if b.isdigit() and 0 <= int(b) <= 13 else "W00"


def _resolve_whs_branch(db: Session, cmp_val: str, whs_code: str, fallback_brn: str) -> str:
    w = (whs_code or "").strip()
    fb = (fallback_brn or "00").strip()[:2].zfill(2)
    if not w or w == "GD3" or len(w) < 2 or not w[-2:].isdigit():
        return fb
    cand = w[-2:]
    ok = db.execute(
        text("""
            SELECT 1 FROM iszdta."BIKCDE"
            WHERE TRIM("CIDCDE") = 'BN' AND TRIM("CNOCDE") = :cb
              AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') = 'A'
            LIMIT 1
        """),
        {"cb": f"{cmp_val}{cand}"},
    ).scalar()
    return cand if ok else fb


# ── Options & Next Doc No & Workshop Vehicle Lookup ──────────────────────────
def get_options(db: Session) -> Dict[str, Any]:
    cm_rows = db.execute(text("""
        SELECT TRIM("CNOCDE") AS code, COALESCE(TRIM("TNMCDE"), TRIM("ENMCDE"), TRIM("CNOCDE")) AS name
        FROM iszdta."BIKCDE"
        WHERE TRIM("CIDCDE") = 'CM' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
          AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') = 'A'
        ORDER BY (CASE WHEN TRIM("CNOCDE") ~ '^[0-9]' THEN 2 ELSE 1 END), TRIM("CNOCDE") ASC
    """)).mappings().fetchall()

    bn_rows = db.execute(text("""
        SELECT TRIM("CNOCDE") AS full_code,
               LEFT(TRIM("CNOCDE"), 2) AS company_code,
               RIGHT(TRIM("CNOCDE"), 2) AS code,
               COALESCE(TRIM("TNMCDE"), TRIM("ENMCDE"), TRIM("CNOCDE")) AS name
        FROM iszdta."BIKCDE"
        WHERE TRIM("CIDCDE") = 'BN' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
          AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') = 'A'
        ORDER BY (CASE WHEN TRIM("CNOCDE") ~ '^[0-9]' THEN 2 ELSE 1 END), TRIM("CNOCDE") ASC
    """)).mappings().fetchall()

    wh_rows = db.execute(text("""
        SELECT TRIM("CNOCDE") AS code, COALESCE(TRIM("TNMCDE"), TRIM("ENMCDE"), TRIM("CNOCDE")) AS name
        FROM iszdta."BIKCDE"
        WHERE TRIM("CIDCDE") = 'WH' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
          AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') = 'A'
        ORDER BY (CASE WHEN TRIM("CNOCDE") ~ '^[0-9]' THEN 2 ELSE 1 END), TRIM("CNOCDE") ASC
    """)).mappings().fetchall()
    warehouses = [{"code": r["code"], "name": r["name"]} for r in wh_rows]
    if not any(w["code"] == "GD3" for w in warehouses):
        warehouses.insert(0, {"code": "GD3", "name": "อู่ต่อเติม (คลังหลัก)"})

    ic_rows = db.execute(text("""
        SELECT TRIM("CNOCDE") AS code, COALESCE(TRIM("TNMCDE"), TRIM("ENMCDE"), TRIM("CNOCDE")) AS name
        FROM iszdta."BIKCDE"
        WHERE TRIM("CIDCDE") = 'IC' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
          AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') = 'A'
        ORDER BY (CASE WHEN TRIM("CNOCDE") ~ '^[0-9]' THEN 2 ELSE 1 END), TRIM("CNOCDE") ASC
    """)).mappings().fetchall()

    lock_val = db.execute(text("""
        SELECT "VA1CDE" FROM iszdta."BIKCDE"
        WHERE TRIM("CIDCDE") = 'DA' AND TRIM("CNOCDE") = '211' LIMIT 1
    """)).scalar()
    lock_date_num, lock_date_fmt = _parse_da_ddmmyy(lock_val)

    now = datetime.now()
    return {
        "companies": [{"code": r["code"], "name": r["name"]} for r in cm_rows],
        "branches": [
            {"code": r["code"], "company_code": r["company_code"], "name": r["name"], "full_code": r["full_code"]}
            for r in bn_rows
        ],
        "warehouses": warehouses,
        "colors": [{"code": r["code"], "name": r["name"]} for r in ic_rows],
        "doc_codes": [{"code": "221", "name": "โอนสินค้าระหว่างคลัง (รับจากอู่)"}],
        "lock_date_num": lock_date_num,
        "lock_date_formatted": lock_date_fmt,
        "default_period": f"{now.month:02d}/{now.year % 100:02d}",
    }


def get_next_doc_no(
    db: Session,
    company_code: str = "99",
    branch_code: str = "00",
    doc_code: str = "221",
    doc_date: Optional[str] = None,
) -> Dict[str, Any]:
    cmp_val = (company_code or "99").strip()
    brn_val = (branch_code or "00").strip()
    dcd_val = (doc_code or "221").strip()
    dt_num = parse_date_to_as400(doc_date)
    mm, yy = parse_period_mmyy(None, dt_num)
    month_col = f"N{mm:02d}NB1"
    base_no = mm * 10000

    cur_val = db.execute(
        text(f"""
            SELECT "{month_col}" FROM iszdta."BIKNB1"
            WHERE TRIM("CMPNB1") = :c AND TRIM("BRNNB1") = :b AND TRIM("DCDNB1") = :d AND "YARNB1" = :y
            LIMIT 1
        """),
        {"c": cmp_val, "b": brn_val, "d": dcd_val, "y": yy},
    ).scalar()

    if cur_val is None:
        return {"exists": False, "next_doc_no": "", "next_doc_no_num": 0, "period": f"{mm:02d}/{yy:02d}"}

    cur_int = int(cur_val or 0)
    next_no = cur_int + 1 if cur_int >= base_no else base_no + 1
    return {
        "exists": True,
        "next_doc_no": format_doc_no_6(next_no),
        "next_doc_no_num": next_no,
        "period": f"{mm:02d}/{yy:02d}",
    }


def lookup_workshop_vehicles(
    db: Session,
    company_code: str = "99",
    from_whs: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = 120,
) -> List[Dict[str, Any]]:
    cmp_val = (company_code or "99").strip()
    fwh_val = (from_whs or "").strip()
    conditions = [
        'TRIM(i."CMPIM1") = :cmp',
        'COALESCE(NULLIF(TRIM(i."STSIM1"), \'\'), \'A\') = \'A\'',
        '(COALESCE(i."QT1IM1", 0) > 0 OR COALESCE(i."QT2IM1", 0) > 0)',
        'TRIM(i."SERIM1") != \'\'',
    ]
    params: Dict[str, Any] = {"cmp": cmp_val, "limit": limit}
    if fwh_val and fwh_val != "ALL":
        conditions.append('TRIM(i."WHSIM1") = :fwh')
        params["fwh"] = fwh_val
    else:
        conditions.append('(TRIM(i."WHSIM1") = \'GD3\' OR disp."DNOIT2" IS NOT NULL)')

    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        conditions.append("""
            (TRIM(i."SERIM1") ILIKE :s
             OR TRIM(COALESCE(s."SNOSTY", '')) ILIKE :s
             OR TRIM(i."ITNIM1") ILIKE :s
             OR TRIM(COALESCE(p."TN1PM1", s."TATSTY", '')) ILIKE :s
             OR LPAD(COALESCE(disp."DNOIT2"::text, ''), 6, '0') ILIKE :s)
        """)

    where_sql = " AND ".join(conditions)
    sql = text(f"""
        SELECT
            TRIM(i."SERIM1") AS frame_no,
            COALESCE(MAX(TRIM(s."SNOSTY")), '') AS engine_no,
            TRIM(i."WHSIM1") AS current_whs,
            COALESCE(
                MAX(NULLIF(TRIM(wh."TNMCDE"), '')),
                CASE WHEN TRIM(i."WHSIM1") = 'GD3' THEN 'อู่ต่อเติม (คลังหลัก)' ELSE TRIM(i."WHSIM1") END
            ) AS current_whs_name,
            COALESCE(
                MAX(CASE WHEN TRIM(COALESCE(i."ITCIM1", p."ITCPM1", '')) IN ('1','2','3','4','5','6') THEN TRIM(i."ITNIM1") END),
                MAX(TRIM(i."ITNIM1"))
            ) AS item_code,
            COALESCE(
                MAX(CASE WHEN TRIM(COALESCE(i."ITCIM1", p."ITCPM1", '')) IN ('1','2','3','4','5','6') THEN TRIM(p."TN1PM1") END),
                MAX(TRIM(p."TN1PM1")),
                MAX(TRIM(s."TATSTY")),
                ''
            ) AS item_name,
            COALESCE(
                MAX(CASE WHEN TRIM(COALESCE(i."ITCIM1", p."ITCPM1", '')) IN ('1','2','3','4','5','6') THEN TRIM(i."COLIM1") END),
                MAX(TRIM(i."COLIM1"))
            ) AS color_code,
            COALESCE(MAX(TRIM(ic."TNMCDE")), '') AS color_name,
            SUM(COALESCE(i."QT1IM1", 0)) AS qty,
            SUM(COALESCE(i."CT1IM1", 0) + COALESCE(i."CT2IM1", 0)) AS unit_cost,
            COUNT(*) AS stock_line_count,
            MAX(CASE WHEN TRIM(COALESCE(i."RSSIM1", '')) = '9' THEN 1 ELSE 0 END) AS is_locked_stock,
            COALESCE(MAX(disp."DNOIT2"), 0) AS ref_doc_num,
            COALESCE(MAX(disp."IDTIT2"), 0) AS ref_date_num,
            COALESCE(MAX(TRIM(disp."ABBIT2")), '') AS expected_to_whs
        FROM iszdta."BIKIM1" i
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(i."ITNIM1") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKSTY" s ON TRIM(i."SERIM1") = TRIM(s."SERSTY")
        LEFT JOIN iszdta."BIKCDE" ic ON TRIM(ic."CIDCDE") = 'IC' AND TRIM(ic."CNOCDE") = TRIM(COALESCE(i."COLIM1", ''))
        LEFT JOIN iszdta."BIKCDE" wh ON TRIM(wh."CIDCDE") = 'WH' AND TRIM(wh."CNOCDE") = TRIM(i."WHSIM1")
        LEFT JOIN LATERAL (
            SELECT d."DNOIT2", d."IDTIT2", d."ABBIT2"
            FROM iszdta."BIKIT2" d
            WHERE TRIM(d."CMPIT2") = TRIM(i."CMPIM1")
              AND TRIM(d."SERIT2") = TRIM(i."SERIM1")
              AND TRIM(d."TWHIT2") = TRIM(i."WHSIM1")
              AND TRIM(d."MOVIT2") = '01'
              AND TRIM(COALESCE(d."FWHIT2", '')) NOT IN ('GD1', 'GD2', 'GD3')
              AND (TRIM(d."TWHIT2") = 'GD3' OR TRIM(COALESCE(d."ABBIT2", '')) != '')
              AND MOD(CAST(COALESCE(d."SEQIT2", 0) AS INTEGER), 10) = 0
              AND COALESCE(NULLIF(TRIM(d."STSIT2"), ''), 'A') = 'A'
              AND COALESCE(TRIM(d."FURIT2"), '') != 'Y'
            ORDER BY d."IDTIT2" DESC, d."DNOIT2" DESC
            LIMIT 1
        ) disp ON TRUE
        WHERE {where_sql}
        GROUP BY TRIM(i."SERIM1"), TRIM(i."WHSIM1")
        ORDER BY (CASE WHEN TRIM(i."SERIM1") ~ '^[0-9]' THEN 2 ELSE 1 END), TRIM(i."SERIM1") ASC
        LIMIT :limit
    """)
    rows = db.execute(sql, params).mappings().fetchall()
    return [
        {
            "frame_no": r["frame_no"],
            "engine_no": r["engine_no"],
            "current_whs": r["current_whs"],
            "current_whs_name": r["current_whs_name"],
            "item_code": r["item_code"] or "",
            "item_name": r["item_name"] or "",
            "color_code": r["color_code"] or "",
            "color_name": r["color_name"] or "",
            "qty": float(r["qty"] or 0),
            "unit_cost": float(r["unit_cost"] or 0),
            "stock_line_count": int(r["stock_line_count"] or 0),
            "is_locked_stock": bool(r["is_locked_stock"]),
            "ref_doc": format_doc_no_6(r["ref_doc_num"]) if r["ref_doc_num"] else "",
            "ref_date": format_as400_date(r["ref_date_num"]) if r["ref_date_num"] else "",
            "expected_to_whs": r["expected_to_whs"] or "",
        }
        for r in rows
    ]


def list_documents(
    db: Session,
    company: Optional[str] = "99",
    branch: Optional[str] = "ALL",
    doc_code: Optional[str] = "221",
    from_whs: Optional[str] = "ALL",
    to_whs: Optional[str] = "ALL",
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    status: Optional[str] = "ALL",
    action_mode: Optional[str] = "ALL",
    search: Optional[str] = None,
    limit: int = 500,
    offset: int = 0,
) -> Dict[str, Any]:
    conditions = [
        'TRIM(COALESCE(t."FOMIT2", \'\')) = \'1\'',
        'TRIM(COALESCE(t."MOVIT2", \'\')) = \'01\'',
        'TRIM(COALESCE(t."FWHIT2", \'\')) NOT IN (\'GD1\', \'GD2\', \'\')',
        'TRIM(COALESCE(t."TWHIT2", \'\')) NOT IN (\'GD1\', \'GD2\', \'GD3\', \'\')',
        'TRIM(COALESCE(t."FURIT2", \'\')) NOT IN (\'N\', \'Y\')',
        'TRIM(COALESCE(t."ABBIT2", \'\')) = \'\'',
        'MOD(CAST(COALESCE(t."SEQIT2", 0) AS INTEGER), 10) = 0',
        """(
            TRIM(COALESCE(t."FWHIT2", '')) = 'GD3'
            OR (
                TRIM(COALESCE(t."FWHIT2", '')) IN (
                    SELECT TRIM("CNOCDE") FROM iszdta."BIKCDE"
                    WHERE TRIM("CIDCDE") = 'WH'
                      AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') = 'A'
                )
                AND (
                    TRIM(COALESCE(t."FWHIT2", '')) NOT IN ('W00', 'W01', 'W02')
                    OR EXISTS (
                        SELECT 1 FROM iszdta."BIKIT2" d
                        WHERE TRIM(d."CMPIT2") = TRIM(t."CMPIT2")
                          AND TRIM(d."SERIT2") = TRIM(t."SERIT2")
                          AND TRIM(d."TWHIT2") = TRIM(t."FWHIT2")
                          AND TRIM(COALESCE(d."MOVIT2", '')) = '01'
                          AND TRIM(COALESCE(d."FURIT2", '')) = 'Y'
                    )
                )
            )
        )""",
    ]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    dcd_val = (doc_code or "221").strip()
    if dcd_val and dcd_val != "ALL":
        conditions.append('TRIM(t."DCDIT2") = :dcd')
        params["dcd"] = dcd_val
    else:
        conditions.append('TRIM(t."DCDIT2") IN (\'221\', \'220\')')

    if company and company.strip() and company.strip() != "ALL":
        conditions.append('TRIM(t."CMPIT2") = :cmp')
        params["cmp"] = company.strip()

    if branch and branch.strip() and branch.strip() != "ALL":
        conditions.append('TRIM(t."BRNIT2") = :brn')
        params["brn"] = branch.strip()

    if from_whs and from_whs.strip() and from_whs.strip() != "ALL":
        conditions.append('TRIM(t."FWHIT2") = :fwh')
        params["fwh"] = from_whs.strip()

    if to_whs and to_whs.strip() and to_whs.strip() != "ALL":
        conditions.append('TRIM(t."TWHIT2") = :twh')
        params["twh"] = to_whs.strip()

    if date_from and date_from.strip():
        d_from = parse_date_to_as400(date_from)
        if d_from:
            conditions.append('t."IDTIT2" >= :d_from')
            params["d_from"] = d_from

    if date_to and date_to.strip():
        d_to = parse_date_to_as400(date_to)
        if d_to:
            conditions.append('t."IDTIT2" <= :d_to')
            params["d_to"] = d_to

    st_val = (status or "ALL").strip().upper()
    if st_val in ("A", "I"):
        conditions.append('COALESCE(NULLIF(TRIM(t."STSIT2"), \'\'), \'A\') = :sts')
        params["sts"] = st_val

    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        conditions.append("""
            (LPAD(t."DNOIT2"::text, 6, '0') ILIKE :s
             OR CAST(t."DNOIT2" AS TEXT) ILIKE :s
             OR TRIM(t."SERIT2") ILIKE :s
             OR TRIM(COALESCE(s."SNOSTY", '')) ILIKE :s
             OR TRIM(t."ITNIT2") ILIKE :s
             OR TRIM(COALESCE(p."TN1PM1", '')) ILIKE :s
             OR TRIM(COALESCE(t."RDNIT2", '')) ILIKE :s
             OR TRIM(COALESCE(t."DESIT2", '')) ILIKE :s)
        """)

    where_sql = " AND ".join(conditions)
    sql = text(f"""
        SELECT
            TRIM(t."CMPIT2") AS company_code,
            TRIM(t."BRNIT2") AS branch_code,
            TRIM(t."DCDIT2") AS doc_code,
            t."DNOIT2" AS doc_no,
            COALESCE(MAX(NULLIF(TRIM(t."STSIT2"), '')), 'A') AS status,
            MAX(t."IDTIT2") AS doc_date,
            MAX(TRIM(t."FWHIT2")) AS from_whs,
            COALESCE(
                MAX(NULLIF(TRIM(wf."TNMCDE"), '')),
                CASE WHEN MAX(TRIM(t."FWHIT2")) = 'GD3' THEN 'อู่ต่อเติม (คลังหลัก)' ELSE MAX(TRIM(t."FWHIT2")) END
            ) AS from_whs_name,
            MAX(TRIM(t."TWHIT2")) AS to_whs,
            COALESCE(MAX(TRIM(wt."TNMCDE")), MAX(TRIM(t."TWHIT2"))) AS to_whs_name,
            MAX(TRIM(t."SERIT2")) AS frame_no,
            COALESCE(MAX(TRIM(s."SNOSTY")), '') AS engine_no,
            COALESCE(
                MAX(CASE WHEN TRIM(COALESCE(p."ITCPM1", '')) IN ('1','2','3','4','5','6') THEN TRIM(t."ITNIT2") END),
                MAX(TRIM(t."ITNIT2"))
            ) AS item_code,
            COALESCE(
                MAX(CASE WHEN TRIM(COALESCE(p."ITCPM1", '')) IN ('1','2','3','4','5','6') THEN TRIM(p."TN1PM1") END),
                MAX(TRIM(p."TN1PM1")),
                MAX(TRIM(t."ITNIT2"))
            ) AS item_name,
            MAX(TRIM(t."COLIT2")) AS color_code,
            COALESCE(MAX(TRIM(ic."TNMCDE")), '') AS color_name,
            SUM(COALESCE(t."QT1IT2", 0)) AS total_qty,
            SUM(COALESCE(t."CT1IT2", 0) + COALESCE(t."CT2IT2", 0)) AS total_amount,
            MAX(COALESCE(t."TRAIT2", 0)) AS transfer_amount,
            MAX(TRIM(COALESCE(t."RDNIT2", ''))) AS ref_doc,
            MAX(COALESCE(t."RDTIT2", 0)) AS ref_date,
            MAX(TRIM(COALESCE(t."NA1IT2", ''))) AS remarks_1,
            MAX(TRIM(COALESCE(t."NA2IT2", ''))) AS remarks_2,
            MAX(TRIM(COALESCE(t."DESIT2", ''))) AS description,
            COUNT(*) AS line_count,
            BOOL_OR(
                EXISTS (
                    SELECT 1 FROM iszdta."BIKIM1" im
                    WHERE TRIM(im."CMPIM1") = TRIM(t."CMPIT2")
                      AND TRIM(im."SERIM1") = TRIM(t."SERIT2")
                      AND TRIM(im."WHSIM1") = TRIM(t."TWHIT2")
                      AND COALESCE(NULLIF(TRIM(im."STSIM1"), ''), 'A') = 'A'
                      AND (COALESCE(im."QT1IM1", 0) > 0 OR COALESCE(im."QT2IM1", 0) > 0)
                )
            ) AS stock_still_in_dest
        FROM iszdta."BIKIT2" t
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(t."ITNIT2") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKSTY" s ON TRIM(t."SERIT2") = TRIM(s."SERSTY")
        LEFT JOIN iszdta."BIKCDE" ic ON TRIM(ic."CIDCDE") = 'IC' AND TRIM(ic."CNOCDE") = TRIM(COALESCE(t."COLIT2", ''))
        LEFT JOIN iszdta."BIKCDE" wf ON TRIM(wf."CIDCDE") = 'WH' AND TRIM(wf."CNOCDE") = TRIM(t."FWHIT2")
        LEFT JOIN iszdta."BIKCDE" wt ON TRIM(wt."CIDCDE") = 'WH' AND TRIM(wt."CNOCDE") = TRIM(t."TWHIT2")
        WHERE {where_sql}
        GROUP BY TRIM(t."CMPIT2"), TRIM(t."BRNIT2"), TRIM(t."DCDIT2"), t."DNOIT2"
        ORDER BY MAX(t."IDTIT2") DESC, t."DNOIT2" DESC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(sql, params).mappings().fetchall()
    lock_val = db.execute(
        text('SELECT "VA1CDE" FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = \'DA\' AND TRIM("CNOCDE") = \'211\' LIMIT 1')
    ).scalar()
    lock_num, lock_fmt = _parse_da_ddmmyy(lock_val) if lock_val else (0, "")

    act_val = (action_mode or "ALL").strip().upper()
    records = []
    sum_qty = 0.0
    sum_amt = 0.0
    sum_tra = 0.0

    for r in rows:
        st = r["status"] or "A"
        doc_dt_int = int(r["doc_date"] or 0)
        period_locked = bool(lock_num and doc_dt_int and doc_dt_int < lock_num)
        editable = (st == "A") and (not period_locked) and bool(r["stock_still_in_dest"])
        if act_val == "EDITABLE" and not editable:
            continue
        if act_val == "LOCKED" and editable:
            continue
        dno_int = int(r["doc_no"] or 0)
        qty_f = float(r["total_qty"] or 0)
        amt_f = round(float(r["total_amount"] or 0), 2)
        tra_f = round(float(r["transfer_amount"] or 0), 2)
        sum_qty += qty_f
        sum_amt += amt_f
        sum_tra += tra_f
        records.append({
            "company_code": r["company_code"],
            "branch_code": r["branch_code"],
            "doc_code": r["doc_code"],
            "doc_no": dno_int,
            "doc_no_display": format_doc_no_6(dno_int),
            "status": st,
            "doc_date": int(r["doc_date"] or 0),
            "doc_date_formatted": format_as400_date(r["doc_date"]),
            "from_whs": r["from_whs"] or "",
            "from_whs_name": r["from_whs_name"] or r["from_whs"] or "",
            "to_whs": r["to_whs"] or "",
            "to_whs_name": r["to_whs_name"] or r["to_whs"] or "",
            "frame_no": r["frame_no"] or "",
            "engine_no": r["engine_no"] or "",
            "item_code": r["item_code"] or "",
            "item_name": r["item_name"] or "",
            "color_code": r["color_code"] or "",
            "color_name": r["color_name"] or "",
            "qty": qty_f,
            "total_amount": amt_f,
            "transfer_amount": tra_f,
            "ref_doc": r["ref_doc"] or "",
            "ref_date_formatted": format_as400_date(r["ref_date"]),
            "remarks_1": r["remarks_1"] or "",
            "remarks_2": r["remarks_2"] or "",
            "description": r["description"] or "",
            "line_count": int(r["line_count"] or 0),
            "is_editable": editable,
            "is_cancellable": editable,
            "action_mode": "EDITABLE" if editable else "LOCKED",
            "lock_reason": (
                ""
                if editable
                else (
                    "เอกสารนี้ถูกยกเลิกแล้ว"
                    if st == "I"
                    else (
                        f"เอกสารวันที่ {format_as400_date(doc_dt_int)} อยู่ในงวดที่ปิดล็อกระบบแล้ว (ก่อน {lock_fmt}) ไม่สามารถแก้ไขหรือยกเลิกได้"
                        if period_locked
                        else "รถยนต์ถูกขายหรือโอนออกจากคลังปลายทางแล้ว ไม่สามารถแก้ไขหรือยกเลิกได้"
                    )
                )
            ),
        })

    return {
        "total": len(records),
        "total_qty": sum_qty,
        "total_amount": round(sum_amt, 2),
        "total_transfer_amount": round(sum_tra, 2),
        "items": records,
    }


def _check_edit_cancel_lock(db: Session, cmp_val: str, brn_val: str, dcd_val: str, doc_no: int) -> Tuple[List[Dict[str, Any]], bool, str]:
    rows = db.execute(
        text("""
            SELECT
                COALESCE(NULLIF(TRIM("STSIT2"), ''), 'A') AS status,
                TRIM("CMPIT2") AS cmp, TRIM("BRNIT2") AS brn, TRIM("DCDIT2") AS dcd,
                "DNOIT2" AS dno, "SEQIT2" AS seq, "IDTIT2" AS idt,
                TRIM(COALESCE("ITNIT2", '')) AS itn, TRIM(COALESCE("COLIT2", '')) AS col, TRIM(COALESCE("SERIT2", '')) AS ser,
                TRIM(COALESCE("FWHIT2", '')) AS fwh, TRIM(COALESCE("TWHIT2", '')) AS twh,
                COALESCE("QT1IT2", 0) AS qt1, COALESCE("QT2IT2", 0) AS qt2,
                COALESCE("CT1IT2", 0) AS ct1, COALESCE("CT2IT2", 0) AS ct2,
                TRIM(COALESCE("MOVIT2", '')) AS mov, TRIM(COALESCE("FURIT2", '')) AS fur,
                TRIM(COALESCE("FOMIT2", '')) AS fom, TRIM(COALESCE("ABBIT2", '')) AS abb
            FROM iszdta."BIKIT2"
            WHERE TRIM("CMPIT2") = :cmp AND TRIM("BRNIT2") = :brn
              AND TRIM("DCDIT2") = :dcd AND "DNOIT2" = :dno
            ORDER BY "SEQIT2" ASC
        """),
        {"cmp": cmp_val, "brn": brn_val, "dcd": dcd_val, "dno": doc_no},
    ).mappings().fetchall()

    if not rows:
        raise HTTPException(status_code=404, detail=f"ไม่พบเอกสารเลขที่ {format_doc_no_6(doc_no)}")

    dict_rows = [dict(r) for r in rows]
    seq0_rows = [r for r in dict_rows if r["seq"] % 10 == 0]
    first = seq0_rows[0] if seq0_rows else dict_rows[0]

    if first["status"] != "A":
        return dict_rows, False, "เอกสารนี้ถูกยกเลิกแล้ว ไม่สามารถแก้ไขหรือยกเลิกซ้ำได้"
    if (
        first["fom"] != "1"
        or first["mov"] != "01"
        or first["dcd"] not in ("221", "220")
        or first["fwh"] in ("GD1", "GD2", "")
        or first["twh"] in ("GD1", "GD2", "GD3", "")
        or first["fur"] in ("N", "Y")
        or first["abb"] != ""
    ):
        return dict_rows, False, "เอกสารนี้ไม่ใช่ประเภทรับรถจากอู่ต่อเติม ไม่สามารถแก้ไขหรือยกเลิกได้"

    lock_val = db.execute(
        text('SELECT "VA1CDE" FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = \'DA\' AND TRIM("CNOCDE") = \'211\' LIMIT 1')
    ).scalar()
    if lock_val:
        lock_num, lock_fmt = _parse_da_ddmmyy(lock_val)
        existing_idt = int(first["idt"] or 0)
        if lock_num and existing_idt and existing_idt < lock_num:
            return dict_rows, False, f"เอกสารวันที่ {format_as400_date(existing_idt)} อยู่ในงวดที่ปิดล็อกระบบแล้ว (ก่อน {lock_fmt}) ไม่สามารถแก้ไขหรือยกเลิกได้"

    for r in seq0_rows:
        exists_dest = db.execute(
            text("""
                SELECT 1 FROM iszdta."BIKIM1"
                WHERE TRIM("CMPIM1") = :cmp AND TRIM("SERIM1") = :ser AND TRIM("WHSIM1") = :twh
                  AND COALESCE(NULLIF(TRIM("STSIM1"), ''), 'A') = 'A'
                  AND (COALESCE("QT1IM1", 0) > 0 OR COALESCE("QT2IM1", 0) > 0)
                LIMIT 1
            """),
            {"cmp": cmp_val, "ser": r["ser"], "twh": r["twh"]},
        ).scalar()
        if not exists_dest:
            return dict_rows, False, f"รถยนต์เลขคัสซี {r['ser']} ถูกขายหรือโอนออกจากคลัง {r['twh']} แล้ว ไม่สามารถแก้ไขหรือยกเลิกได้"

    return dict_rows, True, ""


def get_document_detail(
    db: Session,
    doc_code: str,
    doc_no: int,
    company: str = "99",
    branch: str = "00",
) -> Dict[str, Any]:
    cmp_val = (company or "99").strip()
    brn_val = (branch or "00").strip()
    dcd_val = (doc_code or "221").strip()

    rows = db.execute(
        text("""
            SELECT
                COALESCE(NULLIF(TRIM(t."STSIT2"), ''), 'A') AS status,
                TRIM(t."CMPIT2") AS company_code,
                COALESCE(TRIM(cm."TNMCDE"), TRIM(t."CMPIT2")) AS company_name,
                TRIM(t."BRNIT2") AS branch_code,
                COALESCE(TRIM(bn."TNMCDE"), TRIM(t."BRNIT2")) AS branch_name,
                TRIM(t."DCDIT2") AS doc_code,
                COALESCE(TRIM(dc."TNMCDE"), TRIM(t."DCDIT2")) AS doc_name,
                t."DNOIT2" AS doc_no,
                t."SEQIT2" AS seq_no,
                t."IDTIT2" AS doc_date,
                TRIM(t."SERIT2") AS frame_no,
                COALESCE(TRIM(s."SNOSTY"), '') AS engine_no,
                TRIM(t."ITNIT2") AS item_code,
                COALESCE(TRIM(p."TN1PM1"), TRIM(s."TATSTY"), TRIM(t."ITNIT2")) AS item_name,
                COALESCE(TRIM(p."UT1PM1"), 'คัน') AS unit_name,
                COALESCE(TRIM(p."ITCPM1"), '') AS item_class,
                TRIM(t."COLIT2") AS color_code,
                COALESCE(TRIM(ic."TNMCDE"), '') AS color_name,
                TRIM(t."FWHIT2") AS from_whs,
                COALESCE(
                    NULLIF(TRIM(wf."TNMCDE"), ''),
                    CASE WHEN TRIM(t."FWHIT2") = 'GD3' THEN 'อู่ต่อเติม (คลังหลัก)' ELSE TRIM(t."FWHIT2") END
                ) AS from_whs_name,
                TRIM(t."TWHIT2") AS to_whs,
                COALESCE(TRIM(wt."TNMCDE"), TRIM(t."TWHIT2")) AS to_whs_name,
                TRIM(COALESCE(t."ABBIT2", '')) AS abb_whs,
                COALESCE(TRIM(wa."TNMCDE"), '') AS abb_whs_name,
                COALESCE(t."QT1IT2", 0) AS qty,
                COALESCE(t."QT2IT2", 0) AS qty2,
                COALESCE(t."CT1IT2", 0) AS cost1,
                COALESCE(t."CT2IT2", 0) AS cost2,
                (COALESCE(t."CT1IT2", 0) + COALESCE(t."CT2IT2", 0)) AS unit_cost,
                COALESCE(t."TRAIT2", 0) AS transfer_amount,
                TRIM(COALESCE(t."RDNIT2", '')) AS ref_doc,
                COALESCE(t."RDTIT2", 0) AS ref_date,
                TRIM(COALESCE(t."NA1IT2", '')) AS remarks_1,
                TRIM(COALESCE(t."NA2IT2", '')) AS remarks_2,
                TRIM(COALESCE(t."DESIT2", '')) AS description,
                TRIM(COALESCE(t."PRTIT2", 'N')) AS printed_flag,
                TRIM(COALESCE(t."USRIT2", '')) AS user_id
            FROM iszdta."BIKIT2" t
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(t."ITNIT2") = TRIM(p."ITNPM1")
            LEFT JOIN iszdta."BIKSTY" s ON TRIM(t."SERIT2") = TRIM(s."SERSTY")
            LEFT JOIN iszdta."BIKCDE" cm ON TRIM(cm."CIDCDE") = 'CM' AND TRIM(cm."CNOCDE") = TRIM(t."CMPIT2")
            LEFT JOIN iszdta."BIKCDE" bn ON TRIM(bn."CIDCDE") = 'BN' AND TRIM(bn."CNOCDE") = (TRIM(t."CMPIT2") || TRIM(t."BRNIT2"))
            LEFT JOIN iszdta."BIKCDE" dc ON TRIM(dc."CIDCDE") = 'DC' AND TRIM(dc."CNOCDE") = TRIM(t."DCDIT2")
            LEFT JOIN iszdta."BIKCDE" ic ON TRIM(ic."CIDCDE") = 'IC' AND TRIM(ic."CNOCDE") = TRIM(COALESCE(t."COLIT2", ''))
            LEFT JOIN iszdta."BIKCDE" wf ON TRIM(wf."CIDCDE") = 'WH' AND TRIM(wf."CNOCDE") = TRIM(t."FWHIT2")
            LEFT JOIN iszdta."BIKCDE" wt ON TRIM(wt."CIDCDE") = 'WH' AND TRIM(wt."CNOCDE") = TRIM(t."TWHIT2")
            LEFT JOIN iszdta."BIKCDE" wa ON TRIM(wa."CIDCDE") = 'WH' AND TRIM(wa."CNOCDE") = TRIM(t."ABBIT2")
            WHERE TRIM(t."CMPIT2") = :cmp AND TRIM(t."BRNIT2") = :brn
              AND TRIM(t."DCDIT2") = :dcd AND t."DNOIT2" = :dno
              AND TRIM(COALESCE(t."FOMIT2", '')) = '1'
              AND TRIM(COALESCE(t."MOVIT2", '')) = '01'
              AND TRIM(COALESCE(t."FWHIT2", '')) NOT IN ('GD1', 'GD2', '')
              AND TRIM(COALESCE(t."TWHIT2", '')) NOT IN ('GD1', 'GD2', 'GD3', '')
              AND TRIM(COALESCE(t."FURIT2", '')) NOT IN ('N', 'Y')
              AND TRIM(COALESCE(t."ABBIT2", '')) = ''
              AND MOD(CAST(COALESCE(t."SEQIT2", 0) AS INTEGER), 10) = 0
              AND (
                  TRIM(COALESCE(t."FWHIT2", '')) = 'GD3'
                  OR (
                      TRIM(COALESCE(t."FWHIT2", '')) IN (
                          SELECT TRIM("CNOCDE") FROM iszdta."BIKCDE"
                          WHERE TRIM("CIDCDE") = 'WH'
                            AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') = 'A'
                      )
                      AND (
                          TRIM(COALESCE(t."FWHIT2", '')) NOT IN ('W00', 'W01', 'W02')
                          OR EXISTS (
                              SELECT 1 FROM iszdta."BIKIT2" d
                              WHERE TRIM(d."CMPIT2") = TRIM(t."CMPIT2")
                                AND TRIM(d."SERIT2") = TRIM(t."SERIT2")
                                AND TRIM(d."TWHIT2") = TRIM(t."FWHIT2")
                                AND TRIM(COALESCE(d."MOVIT2", '')) = '01'
                                AND TRIM(COALESCE(d."FURIT2", '')) = 'Y'
                          )
                      )
                  )
              )
            ORDER BY t."SEQIT2" ASC
        """),
        {"cmp": cmp_val, "brn": brn_val, "dcd": dcd_val, "dno": doc_no},
    ).mappings().fetchall()

    if not rows:
        raise HTTPException(status_code=404, detail=f"ไม่พบเอกสารเลขที่ {format_doc_no_6(doc_no)}")

    _, is_editable, lock_reason = _check_edit_cancel_lock(db, cmp_val, brn_val, dcd_val, doc_no)
    first = dict(rows[0])
    mm, yy = parse_period_mmyy(None, int(first["doc_date"] or 0))

    items = []
    tot_qty = 0.0
    tot_amt = 0.0
    for r in rows:
        d = dict(r)
        q1 = float(d["qty"] or 0)
        uc = float(d["unit_cost"] or 0)
        tot_qty += q1
        tot_amt += uc
        items.append({
            "seq_no": int(d["seq_no"] or 0),
            "status": d["status"],
            "frame_no": d["frame_no"],
            "engine_no": d["engine_no"],
            "item_code": d["item_code"],
            "item_name": d["item_name"],
            "unit_name": d["unit_name"],
            "item_class": d["item_class"],
            "color_code": d["color_code"],
            "color_name": d["color_name"],
            "from_whs": d["from_whs"],
            "to_whs": d["to_whs"],
            "qty": q1,
            "qty2": float(d["qty2"] or 0),
            "cost1": float(d["cost1"] or 0),
            "cost2": float(d["cost2"] or 0),
            "unit_cost": round(uc, 2),
            "total_amount": round(uc, 2),
        })

    gl_rows = db.execute(
        text("""
            SELECT g."SEQGT1" AS seq_no,
                   COALESCE(NULLIF(TRIM(g."STSGT1"), ''), 'A') AS status,
                   TRIM(COALESCE(g."AGPGT1", '')) || '-' || TRIM(COALESCE(g."ASGGT1", '')) || '-' ||
                   LPAD(TRIM(COALESCE(g."ATPGT1", '00')), 2, '0') || '-' ||
                   LPAD(TRIM(COALESCE(g."ARNGT1", '00')), 2, '0') AS account_code,
                   COALESCE(NULLIF(TRIM(ac."TNMAC1"), ''), TRIM(COALESCE(g."NARGT1", '')), '-') AS account_name,
                   TRIM(COALESCE(g."PFXGT1", '')) AS prefix_code,
                   TRIM(COALESCE(g."DCRGT1", 'D')) AS dcr,
                   COALESCE(g."AMTGT1", 0) AS amount,
                   TRIM(COALESCE(g."NARGT1", '')) AS narration
            FROM iszdta."GSKGT1" g
            LEFT JOIN LATERAL (
                SELECT ac1."TNMAC1"
                FROM iszdta."GSKAC1" ac1
                WHERE TRIM(ac1."AGPAC1") = TRIM(COALESCE(g."AGPGT1", ''))
                  AND TRIM(ac1."ASGAC1") = TRIM(COALESCE(g."ASGGT1", ''))
                  AND LPAD(TRIM(COALESCE(ac1."ATPAC1", '00')), 2, '0') = LPAD(TRIM(COALESCE(g."ATPGT1", '00')), 2, '0')
                  AND LPAD(TRIM(COALESCE(ac1."ARNAC1", '00')), 2, '0') = LPAD(TRIM(COALESCE(g."ARNGT1", '00')), 2, '0')
                ORDER BY CASE WHEN TRIM(ac1."CMPAC1") = TRIM(g."CMPGT1") THEN 0 ELSE 1 END
                LIMIT 1
            ) ac ON TRUE
            WHERE TRIM(g."CMPGT1") = :cmp AND TRIM(g."BRNGT1") = :brn
              AND g."YARGT1" = :yy AND g."PRDGT1" = :mm
              AND TRIM(g."DCDGT1") = '422' AND g."DNOGT1" = :dno
              AND COALESCE(NULLIF(TRIM(g."STSGT1"), ''), 'A') = :sts
            ORDER BY g."SEQGT1" ASC
        """),
        {"cmp": cmp_val, "brn": brn_val, "yy": yy, "mm": mm, "dno": doc_no, "sts": first["status"]},
    ).mappings().fetchall()

    print_from_whs_name = first["abb_whs_name"] if (first["from_whs"] == "GD2" and first["abb_whs_name"]) else first["from_whs_name"]
    return {
        "company_code": first["company_code"],
        "company_name": first["company_name"],
        "branch_code": first["branch_code"],
        "branch_name": first["branch_name"],
        "doc_code": first["doc_code"],
        "doc_name": first["doc_name"],
        "doc_no": int(first["doc_no"]),
        "doc_no_display": format_doc_no_6(first["doc_no"]),
        "status": first["status"],
        "period": f"{mm:02d}/{yy:02d}",
        "doc_date": int(first["doc_date"] or 0),
        "doc_date_formatted": format_as400_date(first["doc_date"]),
        "frame_no": first["frame_no"],
        "engine_no": first["engine_no"],
        "color_code": first["color_code"],
        "color_name": first["color_name"],
        "from_whs": first["from_whs"],
        "from_whs_name": first["from_whs_name"],
        "print_from_whs_name": print_from_whs_name,
        "to_whs": first["to_whs"],
        "to_whs_name": first["to_whs_name"],
        "transfer_amount": round(float(first["transfer_amount"] or 0), 2),
        "ref_doc": first["ref_doc"],
        "ref_date_formatted": format_as400_date(first["ref_date"]),
        "remarks_1": first["remarks_1"],
        "remarks_2": first["remarks_2"],
        "description": first["description"],
        "printed": first["printed_flag"] == "Y",
        "is_printed": first["printed_flag"] == "Y",
        "user_id": first["user_id"],
        "is_editable": is_editable,
        "is_cancellable": is_editable,
        "lock_reason": lock_reason,
        "total_qty": tot_qty,
        "total_amount": round(tot_amt, 2),
        "items": items,
        "gl_entries": [
            {
                "seq_no": int(g["seq_no"] or 0),
                "status": g["status"],
                "account_code": (g["account_code"] or "").strip(),
                "account_name": g["account_name"] or "-",
                "prefix_code": (
                    f"{(g['prefix_code'] or '').strip()[:2]}-{(g['prefix_code'] or '').strip()[2:]}"
                    if len((g["prefix_code"] or "").strip()) >= 4 and "-" not in (g["prefix_code"] or "").strip()
                    else ((g["prefix_code"] or "").strip() or f"{brn_val}-01")
                ),
                "dcr": (g["dcr"] or "D").strip().upper(),
                "amount": round(float(g["amount"] or 0), 2),
                "debit": round(float(g["amount"] or 0), 2) if (g["dcr"] or "").strip().upper() == "D" else 0.0,
                "credit": round(float(g["amount"] or 0), 2) if (g["dcr"] or "").strip().upper() == "C" else 0.0,
                "narration": g["narration"] or "",
            }
            for g in gl_rows
        ],
    }


def _validate_save_request(db: Session, req: ICM230SaveRequest) -> Dict[str, Any]:
    cmp_val = (req.company_code or "").strip()
    brn_val = (req.branch_code or "").strip()
    dcd_val = (req.doc_code or "221").strip()

    first_line = req.items[0] if req.items else None
    frame_no = (req.frame_no or (first_line.frame_no if first_line else "") or "").strip()
    engine_no = (req.engine_no or (first_line.engine_no if first_line else "") or "").strip()
    color_code = (req.color_code or (first_line.color_code if first_line else "") or "").strip()
    from_whs = (req.from_whs or (first_line.from_whs if first_line else "") or "GD3").strip()
    to_whs = (req.to_whs or (first_line.to_whs if first_line else "") or _default_twh_for_branch(brn_val)).strip()
    ref_doc = (req.ref_doc or (first_line.ref_doc if first_line else "") or "").strip()
    ref_date_str = (req.ref_date or (first_line.ref_date if first_line else "") or "").strip()
    remarks_1 = (req.remarks_1 or (first_line.remarks_1 if first_line else "") or "").strip()
    remarks_2 = (req.remarks_2 or (first_line.remarks_2 if first_line else "") or "").strip()
    transfer_amount = float(req.transfer_amount if req.transfer_amount is not None else (first_line.transfer_amount if first_line else 0.0) or 0.0)

    doc_date_num = parse_date_to_as400(req.doc_date)
    if not doc_date_num:
        raise HTTPException(status_code=400, detail="รูปแบบวันที่เอกสารไม่ถูกต้อง (ต้องเป็น วว/ดด/ปป)")

    mm, yy = parse_period_mmyy(req.period, doc_date_num)
    if mm < 1 or mm > 12 or yy > 41:
        raise HTTPException(status_code=400, detail="งวดเดือน/ปีบัญชีไม่ถูกต้อง (เดือน 01-12 และปีไม่เกิน 41)")

    dt_str = str(doc_date_num).zfill(6)
    dt_yy, dt_mm = int(dt_str[0:2]), int(dt_str[2:4])
    if dt_mm != mm or dt_yy != yy:
        raise HTTPException(status_code=400, detail=f"วันที่เอกสาร ({req.doc_date}) ไม่อยู่ในงวดบัญชี {mm:02d}/{yy:02d}")

    lock_val = db.execute(
        text('SELECT "VA1CDE" FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = \'DA\' AND TRIM("CNOCDE") = \'211\' LIMIT 1')
    ).scalar()
    if lock_val:
        lock_num, lock_fmt = _parse_da_ddmmyy(lock_val)
        if lock_num and doc_date_num < lock_num:
            raise HTTPException(
                status_code=400,
                detail=f"วันที่เอกสารต้องไม่น้อยกว่าวันที่ล็อกระบบ ({lock_fmt})",
            )

    cm_ok = db.execute(
        text('SELECT 1 FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = \'CM\' AND TRIM("CNOCDE") = :c LIMIT 1'),
        {"c": cmp_val},
    ).scalar()
    if not cm_ok:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสบริษัท {cmp_val} ในระบบ")

    bn_ok = db.execute(
        text('SELECT 1 FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = \'BN\' AND TRIM("CNOCDE") = :b LIMIT 1'),
        {"b": f"{cmp_val}{brn_val}"},
    ).scalar()
    if not bn_ok:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสสาขา {brn_val} ของบริษัท {cmp_val} ในระบบ")

    usr_val = (req.user_id or "").strip()
    if usr_val:
        sbn_row = db.execute(
            text('SELECT TRIM(COALESCE("BRNSBN", \'\')) FROM iszdta."BIKSBN" WHERE TRIM("USRSBN") = :u LIMIT 1'),
            {"u": usr_val},
        ).scalar()
        if sbn_row is not None and sbn_row != "" and sbn_row != brn_val:
            raise HTTPException(status_code=400, detail=f"ผู้ใช้งาน {usr_val} ไม่มีสิทธิ์ทำรายการในสาขา {brn_val}")

    if dcd_val[:2] not in ("21", "22"):
        raise HTTPException(status_code=400, detail=f"รหัสเอกสาร {dcd_val} ไม่ถูกต้อง")

    nb_ok = db.execute(
        text("""
            SELECT 1 FROM iszdta."BIKNB1"
            WHERE TRIM("CMPNB1") = :c AND TRIM("BRNNB1") = :b AND TRIM("DCDNB1") = :d AND "YARNB1" = :y
            LIMIT 1
        """),
        {"c": cmp_val, "b": brn_val, "d": dcd_val, "y": yy},
    ).scalar()
    if not nb_ok:
        raise HTTPException(status_code=400, detail=f"ไม่พบข้อมูลเล่มเอกสาร {dcd_val} สำหรับปี {yy:02d} สาขา {brn_val}")

    if not frame_no:
        raise HTTPException(status_code=400, detail="กรุณาระบุเลขคัสซี / ตัวถังรถยนต์")

    eng_in = engine_no
    sty_row = db.execute(
        text('SELECT TRIM("SERSTY") AS ser, TRIM(COALESCE("SNOSTY", \'\')) AS eng FROM iszdta."BIKSTY" WHERE TRIM("SERSTY") = :ser LIMIT 1'),
        {"ser": frame_no},
    ).mappings().fetchone()
    if sty_row:
        db_eng = (sty_row["eng"] or "").strip()
        if eng_in and db_eng and eng_in.upper() != db_eng.upper():
            raise HTTPException(status_code=400, detail=f"เลขเครื่องยนต์ ({eng_in}) ไม่ตรงกับทะเบียนของคัสซี {frame_no}")
        engine_no = sty_row["eng"] or eng_in
    else:
        engine_no = eng_in

    if not color_code:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสสีรถยนต์")
    ic_ok = db.execute(
        text('SELECT 1 FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = \'IC\' AND TRIM("CNOCDE") = :c LIMIT 1'),
        {"c": color_code},
    ).scalar()
    if not ic_ok:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสสี {color_code} ในระบบ")

    if from_whs != "GD3":
        fwh_ok = db.execute(
            text('SELECT 1 FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = \'WH\' AND TRIM("CNOCDE") = :w LIMIT 1'),
            {"w": from_whs},
        ).scalar()
        if not fwh_ok:
            raise HTTPException(status_code=400, detail=f"ไม่พบรหัสคลังต้นทาง {from_whs} ในระบบ")

    twh_ok = db.execute(
        text('SELECT 1 FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = \'WH\' AND TRIM("CNOCDE") = :w LIMIT 1'),
        {"w": to_whs},
    ).scalar()
    if not twh_ok:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสคลังปลายทาง {to_whs} ในระบบ")

    if from_whs == to_whs:
        raise HTTPException(status_code=400, detail="คลังต้นทางและคลังปลายทางต้องไม่ซ้ำกัน")

    im1_rows = db.execute(
        text("""
            SELECT TRIM(COALESCE("RSSIM1", '')) AS rss
            FROM iszdta."BIKIM1"
            WHERE TRIM("CMPIM1") = :cmp AND TRIM("SERIM1") = :ser AND TRIM("WHSIM1") = :fwh
              AND COALESCE(NULLIF(TRIM("STSIM1"), ''), 'A') = 'A'
              AND (COALESCE("QT1IM1", 0) > 0 OR COALESCE("QT2IM1", 0) > 0)
        """),
        {"cmp": cmp_val, "ser": frame_no, "fwh": from_whs},
    ).mappings().fetchall()
    if not im1_rows:
        raise HTTPException(
            status_code=400,
            detail=f"ไม่พบสต็อกรถยนต์เลขคัสซี {frame_no} ในคลัง {from_whs}",
        )
    if any(r["rss"] == "9" for r in im1_rows):
        raise HTTPException(
            status_code=400,
            detail=f"รถยนต์เลขคัสซี {frame_no} ถูกล็อก/จองขายแล้ว ไม่สามารถรับโอนได้",
        )

    # ตรวจรายการส่งอู่ค้างรับ (BIKIT271)
    disp = db.execute(
        text("""
            SELECT "DNOIT2", "IDTIT2", TRIM(COALESCE("ABBIT2", '')) AS abb
            FROM iszdta."BIKIT2"
            WHERE TRIM("CMPIT2") = :cmp AND TRIM("SERIT2") = :ser
              AND TRIM("TWHIT2") = :fwh AND TRIM("MOVIT2") = '01'
              AND TRIM(COALESCE("FWHIT2", '')) NOT IN ('GD1', 'GD2', 'GD3')
              AND (TRIM("TWHIT2") = 'GD3' OR TRIM(COALESCE("ABBIT2", '')) != '')
              AND MOD(CAST(COALESCE("SEQIT2", 0) AS INTEGER), 10) = 0
              AND COALESCE(NULLIF(TRIM("STSIT2"), ''), 'A') = 'A'
              AND COALESCE(TRIM("FURIT2"), '') != 'Y'
            ORDER BY "IDTIT2" DESC, "DNOIT2" DESC
            LIMIT 1
        """),
        {"cmp": cmp_val, "ser": frame_no, "fwh": from_whs},
    ).mappings().fetchone()
    if disp:
        if not ref_doc:
            ref_doc = format_doc_no_6(disp["DNOIT2"])
        if not ref_date_str and disp["IDTIT2"]:
            ref_date_str = format_as400_date(disp["IDTIT2"])
        if disp["abb"] and disp["abb"] != to_whs:
            raise HTTPException(
                status_code=400,
                detail=f"คลังปลายทาง ({to_whs}) ไม่ตรงกับคลังเจ้าของรถที่ส่งเข้าอู่ ({disp['abb']})",
            )

    ref_date_num = (parse_date_to_as400(ref_date_str) or 0) if ref_doc else 0
    description = (req.description or "").strip() or f"{to_whs} Rec. From {from_whs}"

    return {
        "cmp": cmp_val,
        "brn": brn_val,
        "dcd": dcd_val,
        "mm": mm,
        "yy": yy,
        "doc_date_num": doc_date_num,
        "frame_no": frame_no,
        "engine_no": engine_no,
        "color_code": color_code,
        "from_whs": from_whs,
        "to_whs": to_whs,
        "ref_doc": ref_doc[:15],
        "ref_date_num": ref_date_num,
        "remarks_1": remarks_1[:30],
        "remarks_2": remarks_2[:30],
        "description": description[:30],
        "transfer_amount": transfer_amount,
        "user_id": (usr_val or "ADMIN")[:10],
    }


def _revert_document_effects(
    db: Session,
    cmp_val: str,
    brn_val: str,
    dcd_val: str,
    doc_no: int,
    old_rows: List[Dict[str, Any]],
) -> None:
    db.execute(
        text("""
            UPDATE iszdta."BIKIT2" SET "STSIT2" = 'I'
            WHERE TRIM("CMPIT2") = :cmp AND TRIM("BRNIT2") = :brn
              AND TRIM("DCDIT2") = :dcd AND "DNOIT2" = :dno
        """),
        {"cmp": cmp_val, "brn": brn_val, "dcd": dcd_val, "dno": doc_no},
    )
    db.execute(
        text("""
            UPDATE iszdta."BIKIM2" SET "STSIM2" = 'I'
            WHERE TRIM("CMPIM2") = :cmp AND TRIM("BRNIM2") = :brn
              AND TRIM("DCDIM2") = :dcd AND "DNOIM2" = :dno
        """),
        {"cmp": cmp_val, "brn": brn_val, "dcd": dcd_val, "dno": doc_no},
    )
    first_idt = int(old_rows[0]["idt"] or 0) if old_rows else 0
    mm, yy = parse_period_mmyy(None, first_idt)
    db.execute(
        text("""
            UPDATE iszdta."GSKGT1" SET "STSGT1" = 'I'
            WHERE TRIM("CMPGT1") = :cmp AND TRIM("BRNGT1") = :brn
              AND "YARGT1" = :yy AND "PRDGT1" = :mm
              AND TRIM("DCDGT1") = '422' AND "DNOGT1" = :dno
        """),
        {"cmp": cmp_val, "brn": brn_val, "yy": yy, "mm": mm, "dno": doc_no},
    )
    db.execute(
        text("""
            UPDATE iszdta."GSKGMM" SET "STSGMM" = 'I'
            WHERE TRIM("CMPGMM") = :cmp AND TRIM("BRNGMM") = :brn
              AND "YARGMM" = :yy AND "PRDGMM" = :mm
              AND TRIM("DCDGMM") = '422' AND "DNOGMM" = :dno
        """),
        {"cmp": cmp_val, "brn": brn_val, "yy": yy, "mm": mm, "dno": doc_no},
    )

    for r in [x for x in old_rows if x["seq"] % 10 == 0]:
        pm1 = db.execute(
            text('SELECT TRIM(COALESCE("ITCPM1",\'\')) AS itc, TRIM(COALESCE("BRDPM1",\'\')) AS brd, TRIM(COALESCE("SRSPM1",\'\')) AS srs FROM iszdta."BIKPM1" WHERE TRIM("ITNPM1") = :itn LIMIT 1'),
            {"itn": r["itn"]},
        ).mappings().fetchone()
        itc = pm1["itc"] if pm1 else ""
        brd = pm1["brd"] if pm1 else ""
        srs = pm1["srs"] if pm1 else ""

        src_im1 = db.execute(
            text("""
                SELECT COALESCE("QT1IM1", 0) AS qt1, COALESCE("QT2IM1", 0) AS qt2,
                       COALESCE("CT1IM1", 0) AS ct1, COALESCE("CT2IM1", 0) AS ct2
                FROM iszdta."BIKIM1"
                WHERE TRIM("CMPIM1") = :cmp AND TRIM("ITNIM1") = :itn
                  AND TRIM(COALESCE("COLIM1", '')) = :col AND TRIM("SERIM1") = :ser AND TRIM("WHSIM1") = :fwh
                LIMIT 1
            """),
            {"cmp": cmp_val, "itn": r["itn"], "col": r["col"], "ser": r["ser"], "fwh": r["fwh"]},
        ).mappings().fetchone()

        if src_im1:
            nq1 = float(src_im1["qt1"]) + float(r["qt1"])
            nq2 = float(src_im1["qt2"]) + float(r["qt2"])
            nc1 = float(src_im1["ct1"]) + float(r["ct1"])
            nc2 = float(src_im1["ct2"]) + float(r["ct2"])
            db.execute(
                text("""
                    UPDATE iszdta."BIKIM1"
                    SET "STSIM1" = 'A', "QT1IM1" = :q1, "QT2IM1" = :q2, "CT1IM1" = :c1, "CT2IM1" = :c2,
                        "AQ1IM1" = :q1, "AQ2IM1" = :q2, "AC1IM1" = :c1, "AC2IM1" = :c2,
                        "ITCIM1" = :itc, "BRDIM1" = :brd, "SRSIM1" = :srs, "RSSIM1" = '3'
                    WHERE TRIM("CMPIM1") = :cmp AND TRIM("ITNIM1") = :itn
                      AND TRIM(COALESCE("COLIM1", '')) = :col AND TRIM("SERIM1") = :ser AND TRIM("WHSIM1") = :fwh
                """),
                {
                    "q1": nq1, "q2": nq2, "c1": nc1, "c2": nc2,
                    "itc": itc, "brd": brd, "srs": srs,
                    "cmp": cmp_val, "itn": r["itn"], "col": r["col"], "ser": r["ser"], "fwh": r["fwh"],
                },
            )
        else:
            db.execute(
                text("""
                    INSERT INTO iszdta."BIKIM1" (
                        "STSIM1", "ITNIM1", "COLIM1", "SERIM1", "CMPIM1", "WHSIM1",
                        "QT1IM1", "QT2IM1", "CT1IM1", "CT2IM1",
                        "RQ1IM1", "RQ2IM1", "RC1IM1", "RC2IM1",
                        "AQ1IM1", "AQ2IM1", "AC1IM1", "AC2IM1",
                        "ITCIM1", "BRDIM1", "SRSIM1", "CDTIM1", "RSSIM1"
                    ) VALUES (
                        'A', :itn, :col, :ser, :cmp, :fwh,
                        :q1, :q2, :c1, :c2, 0, 0, 0, 0,
                        :q1, :q2, :c1, :c2, :itc, :brd, :srs, :cdt, '3'
                    )
                """),
                {
                    "itn": r["itn"], "col": r["col"], "ser": r["ser"], "cmp": cmp_val, "fwh": r["fwh"],
                    "q1": float(r["qt1"]), "q2": float(r["qt2"]), "c1": float(r["ct1"]), "c2": float(r["ct2"]),
                    "itc": itc, "brd": brd, "srs": srs, "cdt": int(r["idt"] or 0),
                },
            )

        dst_im1 = db.execute(
            text("""
                SELECT COALESCE("QT1IM1", 0) AS qt1, COALESCE("QT2IM1", 0) AS qt2
                FROM iszdta."BIKIM1"
                WHERE TRIM("CMPIM1") = :cmp AND TRIM("ITNIM1") = :itn
                  AND TRIM(COALESCE("COLIM1", '')) = :col AND TRIM("SERIM1") = :ser AND TRIM("WHSIM1") = :twh
                LIMIT 1
            """),
            {"cmp": cmp_val, "itn": r["itn"], "col": r["col"], "ser": r["ser"], "twh": r["twh"]},
        ).mappings().fetchone()
        if dst_im1:
            if float(dst_im1["qt1"]) <= float(r["qt1"]) and float(dst_im1["qt2"]) <= float(r["qt2"]):
                db.execute(
                    text("""
                        DELETE FROM iszdta."BIKIM1"
                        WHERE TRIM("CMPIM1") = :cmp AND TRIM("ITNIM1") = :itn
                          AND TRIM(COALESCE("COLIM1", '')) = :col AND TRIM("SERIM1") = :ser AND TRIM("WHSIM1") = :twh
                    """),
                    {"cmp": cmp_val, "itn": r["itn"], "col": r["col"], "ser": r["ser"], "twh": r["twh"]},
                )
            else:
                db.execute(
                    text("""
                        UPDATE iszdta."BIKIM1"
                        SET "QT1IM1" = GREATEST(0, COALESCE("QT1IM1",0) - :q1),
                            "QT2IM1" = GREATEST(0, COALESCE("QT2IM1",0) - :q2),
                            "CT1IM1" = GREATEST(0, COALESCE("CT1IM1",0) - :c1),
                            "CT2IM1" = GREATEST(0, COALESCE("CT2IM1",0) - :c2)
                        WHERE TRIM("CMPIM1") = :cmp AND TRIM("ITNIM1") = :itn
                          AND TRIM(COALESCE("COLIM1", '')) = :col AND TRIM("SERIM1") = :ser AND TRIM("WHSIM1") = :twh
                    """),
                    {"q1": float(r["qt1"]), "q2": float(r["qt2"]), "c1": float(r["ct1"]), "c2": float(r["ct2"]),
                     "cmp": cmp_val, "itn": r["itn"], "col": r["col"], "ser": r["ser"], "twh": r["twh"]},
                )

        if itc in ("1", "2", "3", "4", "5", "6"):
            rev_brn = _resolve_whs_branch(db, cmp_val, r["fwh"], brn_val)
            db.execute(
                text("""
                    UPDATE iszdta."BIKOM3"
                    SET "BRNOM3" = :rbrn, "TWHOM3" = :fwh
                    WHERE TRIM("CMPOM3") = :cmp AND TRIM("PRDOM3") = :itn
                      AND TRIM(COALESCE("COLOM3", '')) = :col AND TRIM("SEROM3") = :ser AND TRIM(COALESCE("TWHOM3", '')) = :twh
                """),
                {"rbrn": rev_brn, "fwh": r["fwh"], "cmp": cmp_val, "itn": r["itn"], "col": r["col"], "ser": r["ser"], "twh": r["twh"]},
            )

        db.execute(
            text("""
                UPDATE iszdta."BIKIM2" SET "FURIM2" = 'N'
                WHERE TRIM("CMPIM2") = :cmp AND TRIM("SERIM2") = :ser
                  AND TRIM("TWHIM2") = :fwh AND TRIM("MOVIM2") = '01'
                  AND MOD(CAST(COALESCE("SEQIM2", 0) AS INTEGER), 10) = 0
                  AND TRIM(COALESCE("FURIM2", '')) = 'Y'
            """),
            {"cmp": cmp_val, "ser": r["ser"], "fwh": r["fwh"]},
        )
        db.execute(
            text("""
                UPDATE iszdta."BIKIT2" SET "FURIT2" = 'N'
                WHERE TRIM("CMPIT2") = :cmp AND TRIM("SERIT2") = :ser
                  AND TRIM("TWHIT2") = :fwh AND TRIM("MOVIT2") = '01'
                  AND MOD(CAST(COALESCE("SEQIT2", 0) AS INTEGER), 10) = 0
                  AND TRIM(COALESCE("FURIT2", '')) = 'Y'
            """),
            {"cmp": cmp_val, "ser": r["ser"], "fwh": r["fwh"]},
        )


def _upsert_gl_row(
    db: Session,
    cmp_val: str,
    brn_val: str,
    yy: int,
    mm: int,
    doc_no: int,
    seq_no: int,
    doc_date_num: int,
    nar: str,
    pfx: str,
    dcr: str,
    acc: str,
    amt: float,
    user_id: str,
) -> None:
    agp, asg, atp, arn = _split_acc(acc)
    now_hhmmss = int(datetime.now().strftime("%H%M%S"))
    params = {
        "cmp": cmp_val, "brn": brn_val, "yy": yy, "mm": mm, "dcd": "422", "dno": doc_no, "seq": seq_no,
        "ddt": doc_date_num, "nar": nar[:60], "rno": str(doc_no)[:15], "pfx": pfx[:6],
        "agp": agp, "asg": asg, "atp": atp, "arn": arn, "dcr": dcr[:1],
        "amt": round(amt, 2), "usr": user_id[:10], "udt": doc_date_num, "tim": now_hhmmss,
    }
    for tbl, sfx in (('iszdta."GSKGT1"', "GT1"), ('iszdta."GSKGMM"', "GMM")):
        exists = db.execute(
            text(f"""
                SELECT 1 FROM {tbl}
                WHERE TRIM("CMP{sfx}") = :cmp AND TRIM("BRN{sfx}") = :brn
                  AND "YAR{sfx}" = :yy AND "PRD{sfx}" = :mm
                  AND TRIM("DCD{sfx}") = '422' AND "DNO{sfx}" = :dno AND "SEQ{sfx}" = :seq
                LIMIT 1
            """),
            params,
        ).scalar()
        if exists:
            db.execute(
                text(f"""
                    UPDATE {tbl}
                    SET "STS{sfx}" = 'A', "BAT{sfx}" = 0, "DDT{sfx}" = :ddt, "NAR{sfx}" = :nar,
                        "RVC{sfx}" = '', "RCD{sfx}" = '422', "RNO{sfx}" = :rno, "RSQ{sfx}" = :seq, "RDT{sfx}" = :ddt,
                        "PFX{sfx}" = :pfx, "AGP{sfx}" = :agp, "ASG{sfx}" = :asg, "ATP{sfx}" = :atp, "ARN{sfx}" = :arn,
                        "DCR{sfx}" = :dcr, "AMT{sfx}" = :amt, "VAT{sfx}" = 'N', "LNK{sfx}" = 'N',
                        "USR{sfx}" = :usr, "UDT{sfx}" = :udt, "TIM{sfx}" = :tim
                    WHERE TRIM("CMP{sfx}") = :cmp AND TRIM("BRN{sfx}") = :brn
                      AND "YAR{sfx}" = :yy AND "PRD{sfx}" = :mm
                      AND TRIM("DCD{sfx}") = '422' AND "DNO{sfx}" = :dno AND "SEQ{sfx}" = :seq
                """),
                params,
            )
        else:
            db.execute(
                text(f"""
                    INSERT INTO {tbl} (
                        "STS{sfx}", "YAR{sfx}", "CMP{sfx}", "BRN{sfx}", "PRD{sfx}", "DCD{sfx}", "DNO{sfx}", "SEQ{sfx}",
                        "BAT{sfx}", "DDT{sfx}", "NAR{sfx}", "RVC{sfx}", "RCD{sfx}", "RNO{sfx}", "RSQ{sfx}", "RDT{sfx}",
                        "PFX{sfx}", "AGP{sfx}", "ASG{sfx}", "ATP{sfx}", "ARN{sfx}", "DCR{sfx}", "AMT{sfx}",
                        "CHQ{sfx}", "BNO{sfx}", "VAT{sfx}", "LNK{sfx}", "USR{sfx}", "UDT{sfx}", "TIM{sfx}"
                    ) VALUES (
                        'A', :yy, :cmp, :brn, :mm, '422', :dno, :seq,
                        0, :ddt, :nar, '', '422', :rno, :seq, :ddt,
                        :pfx, :agp, :asg, :atp, :arn, :dcr, :amt,
                        '', 0, 'N', 'N', :usr, :udt, :tim
                    )
                """),
                params,
            )


def _post_gl_422(
    db: Session,
    v: Dict[str, Any],
    doc_no: int,
    wrkvat: float,
    wrkcst: float,
    wrkadd: float,
    om1_prd: str,
) -> None:
    if wrkvat == 0:
        return
    pm4_rows = db.execute(
        text("""
            SELECT TRIM("TYPPM4") AS typ, TRIM("FTNPM4") AS ftn, TRIM("TTNPM4") AS ttn,
                   "AC1PM4" AS ac1, "AC2PM4" AS ac2
            FROM iszdta."GSKPM4"
            WHERE TRIM("CMPPM4") = :cmp AND TRIM("TYPPM4") IN ('PUR', 'SG3')
            ORDER BY "LVLPM4" ASC
        """),
        {"cmp": v["cmp"]},
    ).mappings().fetchall()

    def _find_acc(typ: str, col: str, fallback: str) -> str:
        for r in pm4_rows:
            if r["typ"] == typ and (not om1_prd or (r["ftn"] <= om1_prd <= r["ttn"])):
                return str(r[col] or fallback)
        for r in pm4_rows:
            if r["typ"] == typ:
                return str(r[col] or fallback)
        return fallback

    nar = f"โอนสินค้าระหว่างคลัง {v['from_whs']}->{v['to_whs']}"
    pfx_twh = f"{v['to_whs'][-2:]}01"
    pfx_gd = "0001"
    entries = [
        (pfx_twh, "D", _find_acc("PUR", "ac1", "072100 "), wrkvat),
        (pfx_twh, "C", _find_acc("PUR", "ac2", "912100 "), wrkvat),
    ]
    if wrkcst != 0:
        entries.append((pfx_gd, "D", "911100 ", wrkcst))
    if wrkadd != 0:
        entries.append((pfx_gd, "D", "911110 ", wrkadd))
    entries.extend([
        (pfx_gd, "D", _find_acc("SG3", "ac1", "912104 "), wrkvat),
        (pfx_gd, "C", _find_acc("SG3", "ac2", "072104 "), wrkvat),
        (pfx_gd, "C", "911104 ", wrkvat),
    ])
    for seq_idx, (pfx, dcr, acc, amt) in enumerate(entries, start=1):
        _upsert_gl_row(
            db, v["cmp"], v["brn"], v["yy"], v["mm"], doc_no,
            seq_idx, v["doc_date_num"], nar, pfx, dcr, acc, amt, v["user_id"],
        )


def _upsert_bikim2_row(db: Session, p: Dict[str, Any]) -> None:
    exists = db.execute(
        text("""
            SELECT 1 FROM iszdta."BIKIM2"
            WHERE TRIM("CMPIM2") = :cmp AND TRIM("BRNIM2") = :brn
              AND TRIM("DCDIM2") = :dcd AND "DNOIM2" = :dno
              AND "SEQIM2" = :seq AND TRIM("MOVIM2") = :mov
            LIMIT 1
        """),
        p,
    ).scalar()
    if exists:
        db.execute(
            text("""
                UPDATE iszdta."BIKIM2"
                SET "STSIM2" = 'A', "ITNIM2" = :itn, "COLIM2" = :col, "SERIM2" = :ser,
                    "IDTIM2" = :idt, "DEPIM2" = '', "DESIM2" = :des, "FWHIM2" = :fwh, "TWHIM2" = :twh,
                    "QT1IM2" = :qt1, "QT2IM2" = :qt2, "CT1IM2" = :ct1, "CT2IM2" = :ct2,
                    "AT1IM2" = 0, "AT2IM2" = 0, "UC1IM2" = 0, "UC2IM2" = 0
                WHERE TRIM("CMPIM2") = :cmp AND TRIM("BRNIM2") = :brn
                  AND TRIM("DCDIM2") = :dcd AND "DNOIM2" = :dno
                  AND "SEQIM2" = :seq AND TRIM("MOVIM2") = :mov
            """),
            p,
        )
    else:
        db.execute(
            text("""
                INSERT INTO iszdta."BIKIM2" (
                    "STSIM2", "CMPIM2", "BRNIM2", "ITNIM2", "COLIM2", "SERIM2",
                    "IDTIM2", "MOVIM2", "DCDIM2", "DNOIM2", "SEQIM2", "DEPIM2",
                    "DESIM2", "FWHIM2", "TWHIM2", "QT1IM2", "QT2IM2", "CT1IM2", "CT2IM2",
                    "AT1IM2", "AT2IM2", "UC1IM2", "UC2IM2"
                ) VALUES (
                    'A', :cmp, :brn, :itn, :col, :ser,
                    :idt, :mov, :dcd, :dno, :seq, '',
                    :des, :fwh, :twh, :qt1, :qt2, :ct1, :ct2,
                    0, 0, 0, 0
                )
            """),
            p,
        )


def _upsert_bikit2_row(db: Session, p: Dict[str, Any]) -> None:
    exists = db.execute(
        text("""
            SELECT 1 FROM iszdta."BIKIT2"
            WHERE TRIM("CMPIT2") = :cmp AND TRIM("BRNIT2") = :brn
              AND TRIM("DCDIT2") = :dcd AND "DNOIT2" = :dno AND "SEQIT2" = :seq
            LIMIT 1
        """),
        p,
    ).scalar()
    if exists:
        db.execute(
            text("""
                UPDATE iszdta."BIKIT2"
                SET "STSIT2" = 'A', "ITNIT2" = :itn, "COLIT2" = :col, "SERIT2" = :ser,
                    "IDTIT2" = :idt, "MOVIT2" = :mov, "DEPIT2" = '', "NA1IT2" = :na1, "NA2IT2" = :na2,
                    "TRAIT2" = :tra, "DESIT2" = :des, "FWHIT2" = :fwh, "TWHIT2" = :twh,
                    "QT1IT2" = :qt1, "QT2IT2" = :qt2, "CT1IT2" = :ct1, "CT2IT2" = :ct2,
                    "AT1IT2" = 0, "AT2IT2" = 0, "UC1IT2" = 0, "UC2IT2" = 0, "UP1IT2" = 0, "UP2IT2" = 0,
                    "PRTIT2" = 'N', "RVDIT2" = '', "RDNIT2" = :rdn, "RDTIT2" = :rdt,
                    "USRIT2" = :usr, "WSTIT2" = 'WEB-APP', "FURIT2" = '', "FOMIT2" = '1'
                WHERE TRIM("CMPIT2") = :cmp AND TRIM("BRNIT2") = :brn
                  AND TRIM("DCDIT2") = :dcd AND "DNOIT2" = :dno AND "SEQIT2" = :seq
            """),
            p,
        )
    else:
        db.execute(
            text("""
                INSERT INTO iszdta."BIKIT2" (
                    "STSIT2", "CMPIT2", "BRNIT2", "ITNIT2", "COLIT2", "SERIT2",
                    "IDTIT2", "MOVIT2", "DCDIT2", "DNOIT2", "SEQIT2", "DEPIT2",
                    "NA1IT2", "NA2IT2", "TRAIT2", "DESIT2", "FWHIT2", "TWHIT2",
                    "QT1IT2", "QT2IT2", "CT1IT2", "CT2IT2", "AT1IT2", "AT2IT2",
                    "UC1IT2", "UC2IT2", "UP1IT2", "UP2IT2", "ABBIT2", "FURIT2",
                    "RVDIT2", "RDNIT2", "RDTIT2", "RLTIT2", "PRTIT2", "USRIT2",
                    "WSTIT2", "FOMIT2"
                ) VALUES (
                    'A', :cmp, :brn, :itn, :col, :ser,
                    :idt, :mov, :dcd, :dno, :seq, '',
                    :na1, :na2, :tra, :des, :fwh, :twh,
                    :qt1, :qt2, :ct1, :ct2, 0, 0,
                    0, 0, 0, 0, '', '',
                    '', :rdn, :rdt, 0, 'N', :usr,
                    'WEB-APP', '1'
                )
            """),
            p,
        )


def _apply_receipt_transfer(db: Session, v: Dict[str, Any], doc_no: int) -> None:
    src_rows = db.execute(
        text("""
            SELECT TRIM("ITNIM1") AS itn, TRIM(COALESCE("COLIM1", '')) AS col, TRIM("SERIM1") AS ser,
                   COALESCE("QT1IM1", 0) AS qt1, COALESCE("QT2IM1", 0) AS qt2,
                   COALESCE("CT1IM1", 0) AS ct1, COALESCE("CT2IM1", 0) AS ct2,
                   TRIM(COALESCE("RSSIM1", '')) AS rss
            FROM iszdta."BIKIM1"
            WHERE TRIM("CMPIM1") = :cmp AND TRIM("SERIM1") = :ser AND TRIM("WHSIM1") = :fwh
              AND COALESCE(NULLIF(TRIM("STSIM1"), ''), 'A') = 'A'
              AND (COALESCE("QT1IM1", 0) > 0 OR COALESCE("QT2IM1", 0) > 0)
            ORDER BY "ITNIM1" ASC, "COLIM1" ASC
        """),
        {"cmp": v["cmp"], "ser": v["frame_no"], "fwh": v["from_whs"]},
    ).mappings().fetchall()

    if not src_rows:
        raise HTTPException(
            status_code=400,
            detail=f"ไม่พบสต็อกรถยนต์เลขคัสซี {v['frame_no']} ในคลัง {v['from_whs']}",
        )
    for r in src_rows:
        if r["rss"] == "9":
            raise HTTPException(
                status_code=400,
                detail=f"รถยนต์เลขคัสซี {v['frame_no']} ถูกล็อก/จองขายแล้ว ไม่สามารถรับโอนได้",
            )

    wrkvat = 0.0
    wrkcst = 0.0
    wrkadd = 0.0
    om1_prd = ""

    for wseq, r in enumerate(src_rows, start=1):
        itn = r["itn"]
        col = r["col"] or v["color_code"]
        ser = r["ser"]
        q1, q2 = float(r["qt1"]), float(r["qt2"])
        c1, c2 = float(r["ct1"]), float(r["ct2"])
        seq_01 = wseq * 10
        seq_02 = seq_01 + 1

        _upsert_bikim2_row(db, {
            "cmp": v["cmp"], "brn": v["brn"], "dcd": v["dcd"], "dno": doc_no, "seq": seq_01, "mov": "01",
            "itn": itn, "col": col, "ser": ser, "idt": v["doc_date_num"], "des": v["description"],
            "fwh": v["from_whs"], "twh": v["to_whs"], "qt1": q1, "qt2": q2, "ct1": c1, "ct2": c2,
        })
        _upsert_bikim2_row(db, {
            "cmp": v["cmp"], "brn": v["brn"], "dcd": v["dcd"], "dno": doc_no, "seq": seq_02, "mov": "02",
            "itn": itn, "col": col, "ser": ser, "idt": v["doc_date_num"], "des": v["description"],
            "fwh": v["to_whs"], "twh": v["from_whs"], "qt1": q1, "qt2": q2, "ct1": c1, "ct2": c2,
        })

        _upsert_bikit2_row(db, {
            "cmp": v["cmp"], "brn": v["brn"], "dcd": v["dcd"], "dno": doc_no, "seq": seq_01, "mov": "01",
            "itn": itn, "col": col, "ser": ser, "idt": v["doc_date_num"], "na1": v["remarks_1"], "na2": v["remarks_2"],
            "tra": v["transfer_amount"], "des": v["description"], "fwh": v["from_whs"], "twh": v["to_whs"],
            "qt1": q1, "qt2": q2, "ct1": c1, "ct2": c2, "rdn": v["ref_doc"], "rdt": v["ref_date_num"], "usr": v["user_id"],
        })
        _upsert_bikit2_row(db, {
            "cmp": v["cmp"], "brn": v["brn"], "dcd": v["dcd"], "dno": doc_no, "seq": seq_02, "mov": "02",
            "itn": itn, "col": col, "ser": ser, "idt": v["doc_date_num"], "na1": v["remarks_1"], "na2": v["remarks_2"],
            "tra": v["transfer_amount"], "des": v["description"], "fwh": v["to_whs"], "twh": v["from_whs"],
            "qt1": q1, "qt2": q2, "ct1": c1, "ct2": c2, "rdn": v["ref_doc"], "rdt": v["ref_date_num"], "usr": v["user_id"],
        })

        # Delete from source warehouse
        db.execute(
            text("""
                DELETE FROM iszdta."BIKIM1"
                WHERE TRIM("CMPIM1") = :cmp AND TRIM("ITNIM1") = :itn
                  AND TRIM(COALESCE("COLIM1", '')) = :col AND TRIM("SERIM1") = :ser AND TRIM("WHSIM1") = :fwh
            """),
            {"cmp": v["cmp"], "itn": itn, "col": r["col"], "ser": ser, "fwh": v["from_whs"]},
        )

        pm1 = db.execute(
            text('SELECT TRIM(COALESCE("ITCPM1",\'\')) AS itc, TRIM(COALESCE("BRDPM1",\'\')) AS brd, TRIM(COALESCE("SRSPM1",\'\')) AS srs FROM iszdta."BIKPM1" WHERE TRIM("ITNPM1") = :itn LIMIT 1'),
            {"itn": itn},
        ).mappings().fetchone()
        itc = pm1["itc"] if pm1 else ""
        brd = pm1["brd"] if pm1 else ""
        srs = pm1["srs"] if pm1 else ""

        dst = db.execute(
            text("""
                SELECT COALESCE("QT1IM1",0) AS qt1, COALESCE("QT2IM1",0) AS qt2,
                       COALESCE("CT1IM1",0) AS ct1, COALESCE("CT2IM1",0) AS ct2
                FROM iszdta."BIKIM1"
                WHERE TRIM("CMPIM1") = :cmp AND TRIM("ITNIM1") = :itn
                  AND TRIM(COALESCE("COLIM1", '')) = :col AND TRIM("SERIM1") = :ser AND TRIM("WHSIM1") = :twh
                LIMIT 1
            """),
            {"cmp": v["cmp"], "itn": itn, "col": col, "ser": ser, "twh": v["to_whs"]},
        ).mappings().fetchone()

        if dst:
            nq1, nq2 = float(dst["qt1"]) + q1, float(dst["qt2"]) + q2
            nc1, nc2 = float(dst["ct1"]) + c1, float(dst["ct2"]) + c2
            db.execute(
                text("""
                    UPDATE iszdta."BIKIM1"
                    SET "STSIM1" = 'A', "QT1IM1" = :q1, "QT2IM1" = :q2, "CT1IM1" = :c1, "CT2IM1" = :c2,
                        "AQ1IM1" = :q1, "AQ2IM1" = :q2, "AC1IM1" = :c1, "AC2IM1" = :c2,
                        "ITCIM1" = :itc, "BRDIM1" = :brd, "SRSIM1" = :srs, "CDTIM1" = :cdt, "RSSIM1" = '3'
                    WHERE TRIM("CMPIM1") = :cmp AND TRIM("ITNIM1") = :itn
                      AND TRIM(COALESCE("COLIM1", '')) = :col AND TRIM("SERIM1") = :ser AND TRIM("WHSIM1") = :twh
                """),
                {"q1": nq1, "q2": nq2, "c1": nc1, "c2": nc2, "itc": itc, "brd": brd, "srs": srs,
                 "cdt": v["doc_date_num"], "cmp": v["cmp"], "itn": itn, "col": col, "ser": ser, "twh": v["to_whs"]},
            )
        else:
            db.execute(
                text("""
                    INSERT INTO iszdta."BIKIM1" (
                        "STSIM1", "ITNIM1", "COLIM1", "SERIM1", "CMPIM1", "WHSIM1",
                        "QT1IM1", "QT2IM1", "CT1IM1", "CT2IM1", "RQ1IM1", "RQ2IM1", "RC1IM1", "RC2IM1",
                        "AQ1IM1", "AQ2IM1", "AC1IM1", "AC2IM1", "ITCIM1", "BRDIM1", "SRSIM1", "CDTIM1", "RSSIM1"
                    ) VALUES (
                        'A', :itn, :col, :ser, :cmp, :twh,
                        :q1, :q2, :c1, :c2, 0, 0, 0, 0,
                        :q1, :q2, :c1, :c2, :itc, :brd, :srs, :cdt, '3'
                    )
                """),
                {"itn": itn, "col": col, "ser": ser, "cmp": v["cmp"], "twh": v["to_whs"],
                 "q1": q1, "q2": q2, "c1": c1, "c2": c2, "itc": itc, "brd": brd, "srs": srs, "cdt": v["doc_date_num"]},
            )

        if itc:
            abb_it = db.execute(
                text('SELECT TRIM(COALESCE("ABBCDE",\'\')) FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = \'IT\' AND TRIM("CNOCDE") = :itc LIMIT 1'),
                {"itc": itc},
            ).scalar()
            if abb_it == "COG":
                om1_prd = itn
                wamt = c1 + c2
                wrkvat = round(wrkvat + wamt, 2)
                if itc in ("A", "1", "2", "3", "4", "5", "6"):
                    wrkcst = round(wrkcst + wamt, 2)
                else:
                    wrkadd = round(wrkadd + wamt, 2)

        if itc in ("1", "2", "3", "4", "5", "6"):
            tbrn = _resolve_whs_branch(db, v["cmp"], v["to_whs"], v["brn"])
            db.execute(
                text("""
                    UPDATE iszdta."BIKOM3"
                    SET "BRNOM3" = :tbrn, "TWHOM3" = :twh
                    WHERE TRIM("CMPOM3") = :cmp AND TRIM("PRDOM3") = :itn
                      AND TRIM(COALESCE("COLOM3", '')) = :col AND TRIM("SEROM3") = :ser AND TRIM(COALESCE("TWHOM3", '')) = :fwh
                """),
                {"tbrn": tbrn, "twh": v["to_whs"], "cmp": v["cmp"], "itn": itn, "col": r["col"], "ser": ser, "fwh": v["from_whs"]},
            )

        db.execute(
            text("""
                UPDATE iszdta."BIKIM2" SET "FURIM2" = 'Y'
                WHERE TRIM("CMPIM2") = :cmp AND TRIM("SERIM2") = :ser
                  AND TRIM("TWHIM2") = :fwh AND TRIM("MOVIM2") = '01'
                  AND MOD(CAST(COALESCE("SEQIM2", 0) AS INTEGER), 10) = 0
                  AND COALESCE(TRIM("FURIM2"), '') != 'Y'
            """),
            {"cmp": v["cmp"], "ser": ser, "fwh": v["from_whs"]},
        )
        db.execute(
            text("""
                UPDATE iszdta."BIKIT2" SET "FURIT2" = 'Y'
                WHERE TRIM("CMPIT2") = :cmp AND TRIM("SERIT2") = :ser
                  AND TRIM("TWHIT2") = :fwh AND TRIM("MOVIT2") = '01'
                  AND MOD(CAST(COALESCE("SEQIT2", 0) AS INTEGER), 10) = 0
                  AND COALESCE(TRIM("FURIT2"), '') != 'Y'
            """),
            {"cmp": v["cmp"], "ser": ser, "fwh": v["from_whs"]},
        )

    _post_gl_422(db, v, doc_no, wrkvat, wrkcst, wrkadd, om1_prd)


def create_document(db: Session, req: ICM230SaveRequest) -> Dict[str, Any]:
    v = _validate_save_request(db, req)
    month_col = f"N{v['mm']:02d}NB1"
    base_no = v["mm"] * 10000
    try:
        cur_val = db.execute(
            text(f"""
                SELECT "{month_col}" FROM iszdta."BIKNB1"
                WHERE TRIM("CMPNB1") = :c AND TRIM("BRNNB1") = :b AND TRIM("DCDNB1") = :d AND "YARNB1" = :y
                FOR UPDATE
            """),
            {"c": v["cmp"], "b": v["brn"], "d": v["dcd"], "y": v["yy"]},
        ).scalar()
        if cur_val is None:
            raise HTTPException(status_code=400, detail=f"ไม่พบเล่มเลขที่เอกสาร {v['dcd']} สำหรับปี {v['yy']:02d}")
        cur_int = int(cur_val or 0)
        new_doc_no = cur_int + 1 if cur_int >= base_no else base_no + 1
        db.execute(
            text(f"""
                UPDATE iszdta."BIKNB1" SET "{month_col}" = :new_no
                WHERE TRIM("CMPNB1") = :c AND TRIM("BRNNB1") = :b AND TRIM("DCDNB1") = :d AND "YARNB1" = :y
            """),
            {"new_no": new_doc_no, "c": v["cmp"], "b": v["brn"], "d": v["dcd"], "y": v["yy"]},
        )
        _apply_receipt_transfer(db, v, new_doc_no)
        db.commit()
    except HTTPException:
        db.rollback()
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"เกิดข้อผิดพลาดในการบันทึกเอกสาร: {exc}")

    detail = get_document_detail(db, v["dcd"], new_doc_no, v["cmp"], v["brn"])
    return {"success": True, "message": f"บันทึกรับรถจากอู่ต่อเติมเลขที่ {format_doc_no_6(new_doc_no)} สำเร็จ", **detail}


def update_document(db: Session, doc_code: str, doc_no: int, req: ICM230SaveRequest) -> Dict[str, Any]:
    cmp_val = (req.company_code or "99").strip()
    brn_val = (req.branch_code or "00").strip()
    dcd_val = (doc_code or req.doc_code or "221").strip()
    old_rows, can_edit, reason = _check_edit_cancel_lock(db, cmp_val, brn_val, dcd_val, doc_no)
    if not can_edit:
        raise HTTPException(status_code=400, detail=reason)

    try:
        _revert_document_effects(db, cmp_val, brn_val, dcd_val, doc_no, old_rows)
        v = _validate_save_request(db, req)
        _apply_receipt_transfer(db, v, doc_no)
        db.commit()
    except HTTPException:
        db.rollback()
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"เกิดข้อผิดพลาดในการแก้ไขเอกสาร: {exc}")

    detail = get_document_detail(db, dcd_val, doc_no, cmp_val, brn_val)
    return {"success": True, "message": f"บันทึกแก้ไขเอกสารเลขที่ {format_doc_no_6(doc_no)} สำเร็จ", **detail}


def cancel_document(db: Session, doc_code: str, doc_no: int, company: str = "99", branch: str = "00") -> Dict[str, Any]:
    cmp_val = (company or "99").strip()
    brn_val = (branch or "00").strip()
    dcd_val = (doc_code or "221").strip()
    old_rows, can_cancel, reason = _check_edit_cancel_lock(db, cmp_val, brn_val, dcd_val, doc_no)
    if not can_cancel:
        raise HTTPException(status_code=400, detail=reason)

    try:
        _revert_document_effects(db, cmp_val, brn_val, dcd_val, doc_no, old_rows)
        db.commit()
    except HTTPException:
        db.rollback()
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"เกิดข้อผิดพลาดในการยกเลิกเอกสาร: {exc}")

    return {
        "success": True,
        "message": f"ยกเลิกเอกสารรับรถจากอู่ต่อเติมเลขที่ {format_doc_no_6(doc_no)} และคืนสต็อกเรียบร้อยแล้ว",
        "doc_code": dcd_val,
        "doc_no": doc_no,
        "doc_no_display": format_doc_no_6(doc_no),
    }


def reprint_document(db: Session, doc_code: str, doc_no: int, company: str = "99", branch: str = "00") -> Dict[str, Any]:
    cmp_val = (company or "99").strip()
    brn_val = (branch or "00").strip()
    dcd_val = (doc_code or "221").strip()
    res = db.execute(
        text("""
            UPDATE iszdta."BIKIT2"
            SET "PRTIT2" = 'Y'
            WHERE TRIM("CMPIT2") = :cmp AND TRIM("BRNIT2") = :brn
              AND TRIM("DCDIT2") = :dcd AND "DNOIT2" = :dno
              AND TRIM(COALESCE("FOMIT2", '')) = '1'
              AND TRIM(COALESCE("MOVIT2", '')) = '01'
              AND TRIM(COALESCE("FWHIT2", '')) NOT IN ('GD1', 'GD2', '')
              AND TRIM(COALESCE("TWHIT2", '')) NOT IN ('GD1', 'GD2', 'GD3', '')
              AND TRIM(COALESCE("FURIT2", '')) NOT IN ('N', 'Y')
              AND TRIM(COALESCE("ABBIT2", '')) = ''
        """),
        {"cmp": cmp_val, "brn": brn_val, "dcd": dcd_val, "dno": doc_no},
    )
    if res.rowcount == 0:
        db.rollback()
        raise HTTPException(status_code=404, detail=f"ไม่พบเอกสารเลขที่ {format_doc_no_6(doc_no)}")
    db.commit()
    return get_document_detail(db, dcd_val, doc_no, cmp_val, brn_val)
