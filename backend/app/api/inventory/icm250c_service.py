"""
ICM250C Service — ขั้นตอนการโอนออกสินค้า ระหว่างสาขา (Inter-branch Inventory Transfer Out)
Blueprint: AS/400 ISZLIB/INVSRC (ICM250.src, ICM250S.src, ICM112.src, ICM112P.src)
Database: PostgreSQL schema iszdta (BIKIT2, BIKIM2, BIKIM1, BIKOM3, BIKNB1, BIKCDE, BIKSTY, BIKPM1, BIKSHP, BIKSBN, BIKPT1, GSKGT1, GSKGMM, GSKPM3, GSKPM4)
"""
from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import Any, Dict, List, Optional, Tuple

from fastapi import HTTPException
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session


THAI_MONTHS_FULL = [
    "",
    "มกราคม",
    "กุมภาพันธ์",
    "มีนาคม",
    "เมษายน",
    "พฤษภาคม",
    "มิถุนายน",
    "กรกฎาคม",
    "สิงหาคม",
    "กันยายน",
    "ตุลาคม",
    "พฤศจิกายน",
    "ธันวาคม",
]

BRANCH_TO_WHS = {f"{i:02d}": f"W{i:02d}" for i in range(14)}


class ICM250ItemLine(BaseModel):
    frame_no: str
    engine_no: Optional[str] = ""
    item_code: Optional[str] = ""
    item_name: Optional[str] = ""
    color_code: Optional[str] = ""
    color_name: Optional[str] = ""
    from_whs: Optional[str] = ""
    to_whs: Optional[str] = "GD2"
    dest_branch: Optional[str] = ""
    qty: Optional[float] = 1.0
    qty2: Optional[float] = 0.0
    unit_cost: Optional[float] = 0.0
    freight_amount: Optional[float] = 0.0
    description: Optional[str] = ""
    remarks_1: Optional[str] = ""
    remarks_2: Optional[str] = ""


class ICM250CreateUpdateRequest(BaseModel):
    company_code: str = "99"
    branch_code: str = "00"
    doc_code: str = "221"
    period: Optional[str] = ""
    doc_date: str
    dest_branch: Optional[str] = ""
    from_whs: Optional[str] = ""
    to_whs: Optional[str] = "GD2"
    freight_amount: Optional[float] = 0.0
    remarks_1: Optional[str] = ""
    remarks_2: Optional[str] = ""
    description: Optional[str] = ""
    user_id: Optional[str] = "WEBUSER"
    workstation_id: Optional[str] = "OPSOFTWEB"
    items: List[ICM250ItemLine] = []
    # Flat single-item fallback support
    frame_no: Optional[str] = None
    engine_no: Optional[str] = None
    item_code: Optional[str] = None
    item_name: Optional[str] = None
    color_code: Optional[str] = None
    qty: Optional[float] = 1.0
    unit_cost: Optional[float] = 0.0


class ICM250CancelRequest(BaseModel):
    company_code: Optional[str] = "99"
    branch_code: Optional[str] = "00"
    reason: Optional[str] = ""


def _s(val: Any) -> str:
    return str(val).strip() if val is not None else ""


def _f(val: Any) -> float:
    if val is None:
        return 0.0
    if isinstance(val, Decimal):
        return float(val)
    try:
        return float(val)
    except Exception:
        return 0.0


def branch_to_from_whs(branch_code: str) -> str:
    b = _s(branch_code).zfill(2)[:2]
    if b in BRANCH_TO_WHS:
        return BRANCH_TO_WHS[b]
    return f"W{b}"


def format_doc_no_6(val: Any) -> str:
    if val is None or val == "":
        return ""
    try:
        n = int(float(val))
        return str(n).zfill(6)
    except Exception:
        return _s(val).zfill(6)


def format_yymmdd_to_dmy(val: Any) -> str:
    if not val or val == 0:
        return ""
    try:
        s = str(int(float(val))).zfill(6)
        if len(s) == 6:
            return f"{s[4:6]}/{s[2:4]}/{s[0:2]}"
        if len(s) == 8:
            return f"{s[6:8]}/{s[4:6]}/{s[2:4]}"
    except Exception:
        pass
    return _s(val)


def format_yymmdd_thai_long(val: Any) -> Tuple[int, str]:
    """Format YYMMDD -> (day_int, '<ThaiMonth> ค.ศ. 20YY') matching ICM112.src."""
    dmy = format_yymmdd_to_dmy(val)
    parts = dmy.split("/")
    if len(parts) != 3:
        return (0, "")
    dd = int(parts[0])
    mm = int(parts[1])
    yy = int(parts[2])
    m_name = THAI_MONTHS_FULL[mm] if 1 <= mm <= 12 else ""
    return (dd, f"{m_name} ค.ศ. 20{str(yy).zfill(2)}")


def parse_date_to_yymmdd(date_str: Optional[str]) -> Optional[int]:
    """Parse DD/MM/YY, DD/MM/YYYY, or YYMMDD -> strict valid integer YYMMDD."""
    if not date_str:
        return None
    clean = _s(date_str).replace("-", "/").replace(".", "/")
    if not clean:
        return None
    parts = clean.split("/")
    try:
        if len(parts) == 3:
            dd = int(parts[0])
            mm = int(parts[1])
            yy_raw = int(parts[2])
            if yy_raw >= 2400:
                yy_raw -= 543
            yyyy = 2000 + yy_raw if yy_raw < 100 else yy_raw
            datetime(yyyy, mm, dd)
            return int(f"{str(yyyy)[-2:]}{mm:02d}{dd:02d}")
        if len(clean) == 6 and clean.isdigit():
            yy = int(clean[0:2])
            mm = int(clean[2:4])
            dd = int(clean[4:6])
            datetime(2000 + yy, mm, dd)
            return int(clean)
    except ValueError:
        return None
    return None


def parse_ddmmyy_lock_to_yymmdd(va1: Any) -> Optional[int]:
    """BIKCDE DA/211 VA1CDE stores DDMMYY (e.g. 160626 -> 260616 YYMMDD)."""
    if not va1:
        return None
    s = str(int(float(va1))).zfill(6)
    if len(s) != 6:
        return None
    dd, mm, yy = s[0:2], s[2:4], s[4:6]
    return int(f"{yy}{mm}{dd}")


def parse_period_mm_yy(period_str: Optional[str], yymmdd: int) -> Tuple[int, int]:
    """Return (month, yy). Derive from yymmdd if period_str blank."""
    s_yymmdd = str(yymmdd).zfill(6)
    d_yy = int(s_yymmdd[0:2])
    d_mm = int(s_yymmdd[2:4])
    if not period_str or not _s(period_str):
        return (d_mm, d_yy)
    clean = _s(period_str).replace("-", "/")
    if "/" in clean:
        p = clean.split("/")
        if len(p) == 2 and p[0].isdigit() and p[1].isdigit():
            return (int(p[0]), int(p[1][-2:]))
    elif len(clean) == 4 and clean.isdigit():
        return (int(clean[0:2]), int(clean[2:4]))
    raise HTTPException(status_code=400, detail="รูปแบบงวดบัญชีไม่ถูกต้อง (ต้องเป็น ดด/ปป เช่น 11/26)")


def split_acc_code(acc: str) -> Tuple[str, str, str, str]:
    clean = _s(acc).ljust(7)
    return (clean[0:1], clean[1:2], clean[2:4], clean[4:7])


def get_icm250_options(db: Session, company_code: str = "99") -> Dict[str, Any]:
    """Load CM, BN, WH, IC, DC-221, and DA-211 lock date from iszdta.BIKCDE."""
    cm_rows = db.execute(
        text("""
            SELECT TRIM("CNOCDE") AS code,
                   COALESCE(NULLIF(TRIM("TNMCDE"), ''), NULLIF(TRIM("ENMCDE"), ''), TRIM("CNOCDE")) AS name
            FROM iszdta."BIKCDE"
            WHERE TRIM("CIDCDE") = 'CM' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
              AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') = 'A'
            ORDER BY (CASE WHEN TRIM("CNOCDE") ~ '^[0-9]' THEN 2 ELSE 1 END), TRIM("CNOCDE") ASC
        """)
    ).mappings().all()

    bn_rows = db.execute(
        text("""
            SELECT TRIM("CNOCDE") AS full_code,
                   LEFT(TRIM("CNOCDE"), 2) AS company_code,
                   RIGHT(TRIM("CNOCDE"), 2) AS code,
                   COALESCE(NULLIF(TRIM("TNMCDE"), ''), NULLIF(TRIM("ENMCDE"), ''), TRIM("CNOCDE")) AS name
            FROM iszdta."BIKCDE"
            WHERE TRIM("CIDCDE") = 'BN' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
              AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') = 'A'
            ORDER BY (CASE WHEN TRIM("CNOCDE") ~ '^[0-9]' THEN 2 ELSE 1 END), TRIM("CNOCDE") ASC
        """)
    ).mappings().all()

    wh_rows = db.execute(
        text("""
            SELECT TRIM("CNOCDE") AS code,
                   COALESCE(NULLIF(TRIM("TNMCDE"), ''), NULLIF(TRIM("ENMCDE"), ''), TRIM("CNOCDE")) AS name
            FROM iszdta."BIKCDE"
            WHERE TRIM("CIDCDE") = 'WH' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
              AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') = 'A'
            ORDER BY (CASE WHEN TRIM("CNOCDE") ~ '^[0-9]' THEN 2 ELSE 1 END), TRIM("CNOCDE") ASC
        """)
    ).mappings().all()

    ic_rows = db.execute(
        text("""
            SELECT TRIM("CNOCDE") AS code,
                   COALESCE(NULLIF(TRIM("TNMCDE"), ''), NULLIF(TRIM("ENMCDE"), ''), TRIM("CNOCDE")) AS name
            FROM iszdta."BIKCDE"
            WHERE TRIM("CIDCDE") = 'IC' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
              AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') = 'A'
            ORDER BY (CASE WHEN TRIM("CNOCDE") ~ '^[0-9]' THEN 2 ELSE 1 END), TRIM("CNOCDE") ASC
        """)
    ).mappings().all()

    da_row = db.execute(
        text("""
            SELECT "VA1CDE"
            FROM iszdta."BIKCDE"
            WHERE TRIM("CIDCDE") = 'DA' AND TRIM("CNOCDE") = '211'
            LIMIT 1
        """)
    ).mappings().first()
    lock_yymmdd = parse_ddmmyy_lock_to_yymmdd(da_row["VA1CDE"]) if da_row else None

    dc_row = db.execute(
        text("""
            SELECT COALESCE(NULLIF(TRIM("TNMCDE"), ''), 'โอนสินค้าระหว่างคลัง') AS name
            FROM iszdta."BIKCDE"
            WHERE TRIM("CIDCDE") = 'DC' AND TRIM("CNOCDE") = '221'
            LIMIT 1
        """)
    ).mappings().first()

    branches = [
        {
            "code": r["code"],
            "company_code": r["company_code"],
            "full_code": r["full_code"],
            "name": r["name"],
            "from_whs": branch_to_from_whs(r["code"]),
        }
        for r in bn_rows
        if not company_code or company_code == "ALL" or r["company_code"] == company_code
    ]

    return {
        "companies": [{"code": r["code"], "name": r["name"]} for r in cm_rows],
        "branches": branches,
        "all_branches": [
            {
                "code": r["code"],
                "company_code": r["company_code"],
                "full_code": r["full_code"],
                "name": r["name"],
                "from_whs": branch_to_from_whs(r["code"]),
            }
            for r in bn_rows
        ],
        "warehouses": [{"code": r["code"], "name": r["name"]} for r in wh_rows],
        "colors": [{"code": r["code"], "name": r["name"]} for r in ic_rows],
        "doc_code": "221",
        "doc_code_name": dc_row["name"] if dc_row else "โอนสินค้าระหว่างคลัง",
        "transit_whs": "GD2",
        "transit_whs_name": "คลังพักสินค้าระหว่างโอนสาขา",
        "lock_date_yymmdd": lock_yymmdd,
        "lock_date_formatted": format_yymmdd_to_dmy(lock_yymmdd) if lock_yymmdd else "",
    }


def preview_next_doc_no(
    db: Session,
    company_code: str = "99",
    branch_code: str = "00",
    doc_code: str = "221",
    doc_date: Optional[str] = None,
) -> Dict[str, Any]:
    """Read-only preview of next 6-digit BIKNB1 running number."""
    yymmdd = parse_date_to_yymmdd(doc_date) if doc_date else None
    if not yymmdd:
        now = datetime.now()
        yymmdd = int(f"{str(now.year)[-2:]}{now.month:02d}{now.day:02d}")
    s_dt = str(yymmdd).zfill(6)
    yy = int(s_dt[0:2])
    mm = int(s_dt[2:4])
    month_col = f"N{mm:02d}NB1"
    nb_val = db.execute(
        text(f"""
            SELECT "{month_col}"
            FROM iszdta."BIKNB1"
            WHERE TRIM("CMPNB1") = :cmp AND TRIM("BRNNB1") = :brn
              AND TRIM("DCDNB1") = :dcd AND "YARNB1" = :yar
            LIMIT 1
        """),
        {"cmp": _s(company_code), "brn": _s(branch_code), "dcd": _s(doc_code) or "221", "yar": yy},
    ).scalar()
    if nb_val is None:
        return {"found": False, "next_doc_no": "", "year": yy, "month": mm}
    base_no = mm * 10000
    cur_val = int(nb_val or 0)
    nxt = (cur_val + 1) if cur_val >= base_no else (base_no + 1)
    return {
        "found": True,
        "next_doc_no": format_doc_no_6(nxt),
        "next_doc_no_numeric": nxt,
        "year": yy,
        "month": mm,
    }


def get_icm250_stock_vehicles(
    db: Session,
    company_code: str = "99",
    branch_code: str = "00",
    dest_branch: str = "",
    from_whs: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = 120,
) -> List[Dict[str, Any]]:
    """Query real on-hand stock from BIKIM1 at FWH# joined with BIKSTY, BIKPM1, BIKCDE 'IC', BIKSHP, BIKOM3."""
    fwh = _s(from_whs) or branch_to_from_whs(branch_code)
    cmp = _s(company_code) or "99"
    twh1 = _s(dest_branch)
    params: Dict[str, Any] = {"cmp": cmp, "brn": _s(branch_code) or "00", "fwh": fwh, "twh1": twh1, "limit": limit}
    search_cond = ""
    if search and _s(search):
        tokens = [tok for tok in _s(search).split() if tok]
        token_clauses = []
        for idx, tok in enumerate(tokens[:5]):
            key = f"s_{idx}"
            params[key] = f"%{tok}%"
            token_clauses.append(f"""(
                TRIM(i."SERIM1") ILIKE :{key}
                OR COALESCE(TRIM(s."SNOSTY"), '') ILIKE :{key}
                OR TRIM(i."ITNIM1") ILIKE :{key}
                OR COALESCE(TRIM(p."TN1PM1"), '') ILIKE :{key}
                OR COALESCE(TRIM(p."EN1PM1"), '') ILIKE :{key}
                OR TRIM(i."COLIM1") ILIKE :{key}
                OR COALESCE(TRIM(c."TNMCDE"), '') ILIKE :{key}
            )""")
        if token_clauses:
            search_cond = " AND " + " AND ".join(token_clauses)

    sql = text(f"""
        SELECT
            TRIM(i."CMPIM1") AS company_code,
            TRIM(i."WHSIM1") AS from_whs,
            TRIM(i."SERIM1") AS frame_no,
            COALESCE(TRIM(s."SNOSTY"), '') AS engine_no,
            (s."SERSTY" IS NOT NULL) AS in_biksty,
            TRIM(i."ITNIM1") AS item_code,
            COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), NULLIF(TRIM(p."EN1PM1"), ''), TRIM(i."ITNIM1")) AS item_name,
            COALESCE(TRIM(p."UT1PM1"), 'คัน') AS unit_name,
            COALESCE(NULLIF(TRIM(p."ITCPM1"), ''), TRIM(i."ITCIM1"), '') AS itc_code,
            TRIM(i."COLIM1") AS color_code,
            COALESCE(NULLIF(TRIM(c."TNMCDE"), ''), TRIM(i."COLIM1")) AS color_name,
            COALESCE(i."QT1IM1", 0) AS qty1,
            COALESCE(i."QT2IM1", 0) AS qty2,
            COALESCE(i."CT1IM1", 0) AS cost1,
            COALESCE(i."CT2IM1", 0) AS cost2,
            (COALESCE(i."CT1IM1", 0) + COALESCE(i."CT2IM1", 0)) AS unit_cost,
            COALESCE(shp."AMTSHP", 0) AS freight_amount,
            COALESCE(pt1."DNOPT1", 0) AS ref_po_no,
            COALESCE(pt1."DODPT1", 0) AS ref_po_date,
            EXISTS (
                SELECT 1 FROM iszdta."BIKIM1" i2
                JOIN iszdta."BIKOM3" m3
                  ON TRIM(m3."CMPOM3") = TRIM(i2."CMPIM1")
                 AND TRIM(m3."BRNOM3") = :brn
                 AND TRIM(m3."PRDOM3") = TRIM(i2."ITNIM1")
                 AND COALESCE(TRIM(m3."COLOM3"), '') = TRIM(i2."COLIM1")
                 AND TRIM(m3."SEROM3") = TRIM(i2."SERIM1")
                WHERE TRIM(i2."CMPIM1") = TRIM(i."CMPIM1")
                  AND TRIM(i2."SERIM1") = TRIM(i."SERIM1")
                  AND TRIM(i2."WHSIM1") = TRIM(i."WHSIM1")
                  AND (COALESCE(i2."QT1IM1", 0) != 0 OR COALESCE(i2."QT2IM1", 0) != 0)
                  AND TRIM(m3."APROM3") = 'Y'
                  AND TRIM(COALESCE(m3."DCDOM3", '')) = '501'
                  AND COALESCE(NULLIF(TRIM(m3."STSOM3"), ''), 'A') = 'A'
                  AND COALESCE(NULLIF(TRIM(i2."ITCIM1"), ''), TRIM(p."ITCPM1"), '') IN ('1','2','3','4','5','6')
            ) AS is_approved_order,
            EXISTS (
                SELECT 1 FROM iszdta."BIKIM1" gd
                WHERE TRIM(gd."CMPIM1") = TRIM(i."CMPIM1")
                  AND TRIM(gd."SERIM1") = TRIM(i."SERIM1")
                  AND TRIM(gd."WHSIM1") = 'GD2'
                  AND (COALESCE(gd."QT1IM1", 0) > 0 OR COALESCE(gd."QT2IM1", 0) > 0)
            ) AS in_transit_gd2
        FROM iszdta."BIKIM1" i
        LEFT JOIN iszdta."BIKSTY" s ON TRIM(i."SERIM1") = TRIM(s."SERSTY")
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(i."ITNIM1") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKCDE" c ON TRIM(c."CIDCDE") = 'IC' AND TRIM(c."CNOCDE") = TRIM(i."COLIM1")
        LEFT JOIN LATERAL (
            SELECT sp."AMTSHP"
            FROM iszdta."BIKSHP" sp
            WHERE TRIM(sp."STTSHP") = 'N'
              AND TRIM(sp."FMTSHP") = '1'
              AND TRIM(sp."CIDSHP") = COALESCE(NULLIF(TRIM(p."ITCPM1"), ''), TRIM(i."ITCIM1"), '')
              AND TRIM(sp."FBNSHP") = TRIM(i."WHSIM1")
              AND TRIM(sp."TBNSHP") = :twh1
            LIMIT 1
        ) shp ON TRUE
        LEFT JOIN LATERAL (
            SELECT pt."DNOPT1", pt."DODPT1"
            FROM iszdta."BIKPT1" pt
            WHERE TRIM(pt."SERPT1") = TRIM(i."SERIM1")
              AND TRIM(pt."PRDPT1") = TRIM(i."ITNIM1")
              AND COALESCE(NULLIF(TRIM(pt."STSPT1"), ''), 'A') = 'A'
            ORDER BY pt."DODPT1" DESC, pt."DNOPT1" DESC
            LIMIT 1
        ) pt1 ON TRUE
        WHERE TRIM(i."CMPIM1") = :cmp
          AND TRIM(i."WHSIM1") = :fwh
          AND TRIM(COALESCE(i."SERIM1", '')) != ''
          AND (COALESCE(i."QT1IM1", 0) != 0 OR COALESCE(i."QT2IM1", 0) != 0)
          {search_cond}
        ORDER BY (CASE WHEN TRIM(i."SERIM1") ~ '^[0-9]' THEN 2 ELSE 1 END), TRIM(i."SERIM1") ASC, TRIM(i."ITNIM1") ASC
        LIMIT :limit
    """)
    rows = db.execute(sql, params).mappings().all()
    return [
        {
            "company_code": r["company_code"],
            "from_whs": r["from_whs"],
            "frame_no": r["frame_no"],
            "engine_no": r["engine_no"],
            "in_biksty": bool(r["in_biksty"]),
            "item_code": r["item_code"],
            "item_name": r["item_name"],
            "unit_name": r["unit_name"],
            "itc_code": r["itc_code"],
            "color_code": r["color_code"],
            "color_name": r["color_name"],
            "qty1": _f(r["qty1"]),
            "qty2": _f(r["qty2"]),
            "cost1": _f(r["cost1"]),
            "cost2": _f(r["cost2"]),
            "unit_cost": _f(r["unit_cost"]),
            "freight_amount": _f(r["freight_amount"]),
            "ref_po_no": int(_f(r["ref_po_no"])) if r["ref_po_no"] else 0,
            "ref_po_no_formatted": format_doc_no_6(int(_f(r["ref_po_no"]))) if r["ref_po_no"] else "",
            "ref_po_date": int(_f(r["ref_po_date"])) if r["ref_po_date"] else 0,
            "ref_po_date_formatted": format_yymmdd_to_dmy(r["ref_po_date"]) if r["ref_po_date"] else "",
            "is_approved_order": bool(r["is_approved_order"]),
            "in_transit_gd2": bool(r["in_transit_gd2"]),
        }
        for r in rows
    ]


def _validate_icm250_payload(
    db: Session,
    req: ICM250CreateUpdateRequest,
    is_edit: bool = False,
) -> Dict[str, Any]:
    """Validate all AS/400 ICM250.src rules (RTN004, RTN001, RTN002, RTN003)."""
    cmp = _s(req.company_code) or "99"
    brn = _s(req.branch_code) or "00"
    dcd = _s(req.doc_code) or "221"
    user_id = _s(req.user_id) or "WEBUSER"

    if dcd != "221":
        raise HTTPException(status_code=400, detail="รหัสเอกสารไม่ถูกต้อง (ต้องเป็น 221 — โอนสินค้าระหว่างคลัง)")

    yymmdd = parse_date_to_yymmdd(req.doc_date)
    if not yymmdd:
        raise HTTPException(status_code=400, detail="วันที่เอกสารไม่ถูกต้องตามปฏิทิน (รูปแบบ วว/ดด/ปป)")

    perd_m, perd_y = parse_period_mm_yy(req.period, yymmdd)
    if perd_y > 41 or perd_m < 1 or perd_m > 12:
        raise HTTPException(status_code=400, detail="งวดบัญชีไม่ถูกต้อง (เดือนต้องเป็น 01-12 และปีไม่เกิน 41)")

    s_dt = str(yymmdd).zfill(6)
    dt_y, dt_m = int(s_dt[0:2]), int(s_dt[2:4])
    if dt_m != perd_m or dt_y != perd_y:
        raise HTTPException(status_code=400, detail="วันที่เอกสารไม่อยู่ในงวดบัญชีที่เลือก")

    cm_row = db.execute(
        text('SELECT COALESCE(NULLIF(TRIM("TNMCDE"), \'\'), TRIM("CNOCDE")) FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE")=\'CM\' AND TRIM("CNOCDE")=:c LIMIT 1'),
        {"c": cmp},
    ).scalar()
    if not cm_row:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสบริษัท {cmp} ในระบบ")

    bn_row = db.execute(
        text('SELECT COALESCE(NULLIF(TRIM("TNMCDE"), \'\'), TRIM("CNOCDE")) FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE")=\'BN\' AND TRIM("CNOCDE")=:b LIMIT 1'),
        {"b": f"{cmp}{brn}"},
    ).scalar()
    if not bn_row:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสสาขา {brn} ของบริษัท {cmp} ในระบบ")

    sbn_rows = db.execute(
        text('SELECT TRIM("USRSBN") AS usr, TRIM("BRNSBN") AS brn FROM iszdta."BIKSBN" WHERE "USRSBN" IS NOT NULL AND TRIM("USRSBN") != \'\''),
    ).mappings().all()
    has_branch_restriction = False
    if sbn_rows:
        user_sbn = [r for r in sbn_rows if r["usr"] == user_id]
        if user_sbn and user_sbn[0]["brn"]:
            has_branch_restriction = True
            if user_sbn[0]["brn"] != brn:
                raise HTTPException(status_code=400, detail=f"ไม่มีสิทธิ์เข้าถึงสาขา {brn}")

    nb_exists = db.execute(
        text('SELECT 1 FROM iszdta."BIKNB1" WHERE TRIM("CMPNB1")=:c AND TRIM("BRNNB1")=:b AND TRIM("DCDNB1")=:d AND "YARNB1"=:y LIMIT 1'),
        {"c": cmp, "b": brn, "d": dcd, "y": perd_y},
    ).scalar()
    if not nb_exists and not is_edit:
        raise HTTPException(status_code=400, detail=f"ไม่พบข้อมูลเล่มเลขที่เอกสารสำหรับบริษัท {cmp} สาขา {brn} ปี {perd_y:02d}")

    da_va1 = db.execute(
        text('SELECT "VA1CDE" FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE")=\'DA\' AND TRIM("CNOCDE")=\'211\' LIMIT 1')
    ).scalar()
    lock_yymmdd = parse_ddmmyy_lock_to_yymmdd(da_va1)
    if lock_yymmdd and yymmdd < lock_yymmdd:
        raise HTTPException(
            status_code=400,
            detail=f"วันที่เอกสาร ({format_yymmdd_to_dmy(yymmdd)}) น้อยกว่าวันที่อนุญาตบันทึกของระบบสินค้าคงคลัง ({format_yymmdd_to_dmy(lock_yymmdd)})",
        )

    raw_fwh = _s(req.from_whs)
    if raw_fwh:
        if len(raw_fwh) > 3:
            raise HTTPException(status_code=400, detail="รหัสคลังต้นทางไม่ถูกต้อง (ต้องระบุไม่เกิน 3 ตัวอักษร)")
        fwh = raw_fwh.upper()
        fwh_name = db.execute(
            text('SELECT COALESCE(NULLIF(TRIM("TNMCDE"), \'\'), TRIM("CNOCDE")) FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE")=\'WH\' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE")=:w AND COALESCE(NULLIF(TRIM("STSCDE"), \'\'), \'A\') = \'A\' LIMIT 1'),
            {"w": fwh},
        ).scalar()
        if not fwh_name:
            raise HTTPException(status_code=400, detail=f"ไม่พบรหัสคลังต้นทาง {fwh} ที่ใช้งานอยู่ในระบบ")
    else:
        fwh = branch_to_from_whs(brn)
        fwh_name = db.execute(
            text('SELECT COALESCE(NULLIF(TRIM("TNMCDE"), \'\'), TRIM("CNOCDE")) FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE")=\'WH\' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE")=:w LIMIT 1'),
            {"w": fwh},
        ).scalar() or fwh

    lines = list(req.items or [])
    if not lines and req.frame_no:
        lines = [
            ICM250ItemLine(
                frame_no=req.frame_no,
                engine_no=req.engine_no or "",
                item_code=req.item_code or "",
                item_name=req.item_name or "",
                color_code=req.color_code or "",
                dest_branch=req.dest_branch or "",
                qty=req.qty or 1.0,
                unit_cost=req.unit_cost or 0.0,
                freight_amount=req.freight_amount or 0.0,
                remarks_1=req.remarks_1 or "",
                remarks_2=req.remarks_2 or "",
            )
        ]
    if not lines:
        raise HTTPException(status_code=400, detail="กรุณาระบุรายการสินค้า/รถยนต์ที่จะโอนออกอย่างน้อย 1 รายการ")

    twh1 = _s(req.dest_branch) or _s(lines[0].dest_branch)
    if not twh1:
        raise HTTPException(status_code=400, detail="กรุณาระบุคลัง/สาขาปลายทาง")

    twh1_name = db.execute(
        text('SELECT COALESCE(NULLIF(TRIM("TNMCDE"), \'\'), TRIM("CNOCDE")) FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE")=\'WH\' AND TRIM("CNOCDE")=:w LIMIT 1'),
        {"w": twh1},
    ).scalar()
    if not twh1_name:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสคลัง/สาขาปลายทาง {twh1} ในระบบ")

    if twh1 == fwh:
        raise HTTPException(status_code=400, detail=f"คลัง/สาขาปลายทาง ({twh1}) ต้องไม่ซ้ำกับคลังต้นทาง ({fwh})")

    des_auto = f"Trans. {fwh} To {twh1}"[:30]
    seen_frames = set()
    validated_lines: List[Dict[str, Any]] = []

    for idx, ln in enumerate(lines, start=1):
        ser = _s(ln.frame_no).upper()
        eng = _s(ln.engine_no).upper()
        col = _s(ln.color_code).upper()
        if not ser:
            raise HTTPException(status_code=400, detail=f"รายการที่ {idx}: กรุณาระบุเลขคัสซี / ตัวถัง")
        if ser in seen_frames:
            raise HTTPException(status_code=400, detail=f"เลขคัสซี {ser} ซ้ำกันในเอกสารเดียวกัน")
        seen_frames.add(ser)

        sty_row = db.execute(
            text('SELECT TRIM("SERSTY") AS ser, COALESCE(TRIM("SNOSTY"), \'\') AS sno FROM iszdta."BIKSTY" WHERE TRIM("SERSTY") = :s LIMIT 1'),
            {"s": ser},
        ).mappings().first()
        if sty_row:
            db_sno = _s(sty_row["sno"]).upper()
            if eng and db_sno and eng != db_sno:
                raise HTTPException(status_code=400, detail=f"เลขเครื่องยนต์ของคัสซี {ser} ไม่ตรงกับข้อมูลทะเบียนรถ (ต้องเป็น {db_sno})")
            if not db_sno:
                db_sno = eng
        else:
            db_sno = eng

        if not col:
            raise HTTPException(status_code=400, detail=f"รายการที่ {idx}: กรุณาระบุรหัสสี")
        col_name = db.execute(
            text('SELECT COALESCE(NULLIF(TRIM("TNMCDE"), \'\'), TRIM("CNOCDE")) FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE")=\'IC\' AND TRIM("CNOCDE")=:c LIMIT 1'),
            {"c": col},
        ).scalar()
        if not col_name:
            raise HTTPException(status_code=400, detail=f"ไม่พบรหัสสี {col} ในระบบ")

        if has_branch_restriction:
            dup_im2 = db.execute(
                text("""
                    SELECT 1 FROM iszdta."BIKIM2"
                    WHERE TRIM("CMPIM2")=:c AND TRIM("SERIM2")=:s AND TRIM("TWHIM2")='GD2'
                      AND MOD(CAST(COALESCE("SEQIM2", 0) AS INTEGER), 10) = 0
                      AND TRIM(COALESCE("MOVIM2", '')) = '01' AND TRIM("FURIM2")='Y'
                      AND COALESCE(NULLIF(TRIM("STSIM2"), ''), 'A')='A'
                    LIMIT 1
                """),
                {"c": cmp, "s": ser},
            ).scalar()
            if dup_im2:
                raise HTTPException(status_code=400, detail=f"เลขคัสซี {ser} มีรายการโอนค้างอยู่ระหว่างทางแล้ว")

        stock_rows = db.execute(
            text("""
                SELECT TRIM("ITNIM1") AS itn, TRIM("COLIM1") AS col, TRIM("SERIM1") AS ser,
                       COALESCE("QT1IM1", 0) AS qt1, COALESCE("QT2IM1", 0) AS qt2,
                       COALESCE("CT1IM1", 0) AS ct1, COALESCE("CT2IM1", 0) AS ct2,
                       COALESCE(TRIM("ITCIM1"), '') AS itc, COALESCE(TRIM("BRDIM1"), '') AS brd,
                       COALESCE(TRIM("SRSIM1"), '') AS srs
                FROM iszdta."BIKIM1"
                WHERE TRIM("CMPIM1")=:c AND TRIM("SERIM1")=:s AND TRIM("WHSIM1")=:w
                  AND (COALESCE("QT1IM1", 0) != 0 OR COALESCE("QT2IM1", 0) != 0)
                ORDER BY TRIM("ITNIM1") ASC, TRIM("COLIM1") ASC
            """),
            {"c": cmp, "s": ser, "w": fwh},
        ).mappings().all()
        if not stock_rows:
            raise HTTPException(status_code=400, detail=f"ไม่พบสต็อกคงเหลือของเลขคัสซี {ser} ที่คลังต้นทาง {fwh}")

        for sr in stock_rows:
            itc = _s(sr["itc"])
            if not itc:
                itc = _s(db.execute(text('SELECT TRIM("ITCPM1") FROM iszdta."BIKPM1" WHERE TRIM("ITNPM1")=:i LIMIT 1'), {"i": sr["itn"]}).scalar())
            if itc in ("1", "2", "3", "4", "5", "6"):
                apr = db.execute(
                    text("""
                        SELECT TRIM("APROM3") FROM iszdta."BIKOM3"
                        WHERE TRIM("CMPOM3")=:c AND TRIM("BRNOM3")=:b
                          AND TRIM("PRDOM3")=:p AND COALESCE(TRIM("COLOM3"), '')=:col AND TRIM("SEROM3")=:s
                          AND TRIM(COALESCE("DCDOM3", '')) = '501'
                          AND COALESCE(NULLIF(TRIM("STSOM3"), ''), 'A') = 'A'
                        ORDER BY (CASE WHEN TRIM(COALESCE("APROM3", '')) = 'Y' THEN 0 ELSE 1 END)
                        LIMIT 1
                    """),
                    {"c": cmp, "b": brn, "p": sr["itn"], "col": sr["col"], "s": ser},
                ).scalar()
                if apr == "Y":
                    raise HTTPException(status_code=400, detail=f"เลขคัสซี {ser} ({sr['itn']}) ได้รับอนุมัติขาย/จองแล้ว ไม่สามารถโอนออกได้")

        # Auto-fill freight from BIKSHP if request freight_amount is 0
        line_tra = _f(ln.freight_amount) if _f(ln.freight_amount) > 0 else _f(req.freight_amount)
        if line_tra == 0:
            first_itc = _s(stock_rows[0]["itc"])
            shp_amt = db.execute(
                text("""
                    SELECT "AMTSHP" FROM iszdta."BIKSHP"
                    WHERE TRIM("STTSHP")='N' AND TRIM("FMTSHP")='1'
                      AND TRIM("CIDSHP")=:cid AND TRIM("FBNSHP")=:f AND TRIM("TBNSHP")=:t
                    LIMIT 1
                """),
                {"cid": first_itc, "f": fwh, "t": twh1},
            ).scalar()
            if shp_amt is not None:
                line_tra = _f(shp_amt)

        validated_lines.append(
            {
                "frame_no": ser,
                "engine_no": db_sno,
                "color_code": col,
                "freight_amount": line_tra,
                "remarks_1": (_s(ln.remarks_1) or _s(req.remarks_1))[:30],
                "remarks_2": (_s(ln.remarks_2) or _s(req.remarks_2))[:30],
                "description": (_s(ln.description) or _s(req.description) or des_auto)[:30],
                "stock_rows": [dict(sr) for sr in stock_rows],
            }
        )

    return {
        "company_code": cmp,
        "company_name": cm_row,
        "branch_code": brn,
        "branch_name": bn_row,
        "doc_code": dcd,
        "yymmdd": yymmdd,
        "perd_m": perd_m,
        "perd_y": perd_y,
        "from_whs": fwh,
        "from_whs_name": fwh_name,
        "to_whs": "GD2",
        "dest_branch": twh1,
        "dest_branch_name": twh1_name,
        "description": (_s(req.description) or des_auto)[:30],
        "user_id": user_id[:10],
        "workstation_id": (_s(req.workstation_id) or "OPSOFTWEB")[:10],
        "lines": validated_lines,
    }


def _check_edit_cancel_lock(
    db: Session, company_code: str, branch_code: str, doc_code: str, doc_no: int
) -> Tuple[List[Dict[str, Any]], bool, bool, str]:
    """Check RTN006 rules: STSIT2=='A', FOMIT2=='2', and BIKIM105 stock > 0 at TWHIT2 ('GD2')."""
    rows = db.execute(
        text("""
            SELECT COALESCE(NULLIF(TRIM("STSIT2"), ''), 'A') AS sts,
                   TRIM("FOMIT2") AS fom,
                   TRIM("SERIT2") AS ser,
                   TRIM("TWHIT2") AS twh,
                   TRIM("FWHIT2") AS fwh,
                   "SEQIT2" AS seq
            FROM iszdta."BIKIT2"
            WHERE TRIM("CMPIT2")=:c AND TRIM("BRNIT2")=:b AND TRIM("DCDIT2")=:d AND "DNOIT2"=:n
              AND TRIM("FOMIT2")='2'
            ORDER BY "SEQIT2" ASC
        """),
        {"c": company_code, "b": branch_code, "d": doc_code, "n": doc_no},
    ).mappings().all()
    if not rows:
        raise HTTPException(status_code=404, detail="ไม่พบใบโอนออกสินค้าระหว่างสาขาเลขที่นี้")

    active_rows = [dict(r) for r in rows if r["sts"] == "A"]
    if not active_rows:
        return ([dict(r) for r in rows], False, False, "เอกสารถูกยกเลิกแล้ว")

    seq0_rows = [r for r in active_rows if int(_f(r["seq"])) % 10 == 0]
    for r in seq0_rows:
        gd2_ok = db.execute(
            text("""
                SELECT 1 FROM iszdta."BIKIM1"
                WHERE TRIM("CMPIM1")=:c AND TRIM("SERIM1")=:s AND TRIM("WHSIM1")=:w
                  AND (COALESCE("QT1IM1", 0) > 0 OR COALESCE("QT2IM1", 0) > 0)
                LIMIT 1
            """),
            {"c": company_code, "s": r["ser"], "w": r["twh"] or "GD2"},
        ).scalar()
        if not gd2_ok:
            return (
                [dict(r) for r in rows],
                False,
                False,
                "สินค้าถูกโอนรับเข้าคลังปลายทางแล้ว ไม่สามารถแก้ไขหรือยกเลิกได้",
            )
    return ([dict(r) for r in rows], True, True, "")


def _revert_icm250_effects(
    db: Session, company_code: str, branch_code: str, doc_code: str, doc_no: int
) -> None:
    """Execute RPG RETIT2, RETIM2, RETGT1, RETGMM: restore BIKIM1/BIKOM3 and set STS='I'."""
    it2_rows = db.execute(
        text("""
            SELECT COALESCE(NULLIF(TRIM("STSIT2"), ''), 'A') AS sts,
                   TRIM("ITNIT2") AS itn, TRIM("COLIT2") AS col, TRIM("SERIT2") AS ser,
                   TRIM("FWHIT2") AS fwh, TRIM("TWHIT2") AS twh,
                   "IDTIT2" AS idt, "SEQIT2" AS seq,
                   COALESCE("QT1IT2", 0) AS qt1, COALESCE("QT2IT2", 0) AS qt2,
                   COALESCE("CT1IT2", 0) AS ct1, COALESCE("CT2IT2", 0) AS ct2
            FROM iszdta."BIKIT2"
            WHERE TRIM("CMPIT2")=:c AND TRIM("BRNIT2")=:b AND TRIM("DCDIT2")=:d AND "DNOIT2"=:n
              AND TRIM("FOMIT2")='2'
            ORDER BY "SEQIT2" ASC
        """),
        {"c": company_code, "b": branch_code, "d": doc_code, "n": doc_no},
    ).mappings().all()

    doc_yymmdd = int(_f(it2_rows[0]["idt"])) if it2_rows and it2_rows[0]["idt"] else 0
    for r in it2_rows:
        if r["sts"] != "A":
            continue
        if int(_f(r["seq"])) % 10 == 0:
            pm = db.execute(
                text('SELECT TRIM("ITCPM1") AS itc, TRIM("BRDPM1") AS brd, TRIM("SRSPM1") AS srs FROM iszdta."BIKPM1" WHERE TRIM("ITNPM1")=:i LIMIT 1'),
                {"i": r["itn"]},
            ).mappings().first()
            itc = _s(pm["itc"]) if pm else ""
            brd = _s(pm["brd"]) if pm else ""
            srs = _s(pm["srs"]) if pm else ""

            existing_fwh = db.execute(
                text("""
                    SELECT COALESCE("QT1IM1", 0) AS qt1, COALESCE("QT2IM1", 0) AS qt2,
                           COALESCE("CT1IM1", 0) AS ct1, COALESCE("CT2IM1", 0) AS ct2
                    FROM iszdta."BIKIM1"
                    WHERE TRIM("CMPIM1")=:c AND TRIM("ITNIM1")=:i AND TRIM("COLIM1")=:col
                      AND TRIM("SERIM1")=:s AND TRIM("WHSIM1")=:w
                    LIMIT 1
                """),
                {"c": company_code, "i": r["itn"], "col": r["col"], "s": r["ser"], "w": r["fwh"]},
            ).mappings().first()

            if existing_fwh:
                nqt1 = _f(existing_fwh["qt1"]) + _f(r["qt1"])
                nqt2 = _f(existing_fwh["qt2"]) + _f(r["qt2"])
                nct1 = _f(existing_fwh["ct1"]) + _f(r["ct1"])
                nct2 = _f(existing_fwh["ct2"]) + _f(r["ct2"])
                db.execute(
                    text("""
                        UPDATE iszdta."BIKIM1"
                        SET "STSIM1"='A', "QT1IM1"=:q1, "QT2IM1"=:q2, "CT1IM1"=:c1, "CT2IM1"=:c2,
                            "AQ1IM1"=:q1, "AQ2IM1"=:q2, "AC1IM1"=:c1, "AC2IM1"=:c2,
                            "ITCIM1"=:itc, "BRDIM1"=:brd, "SRSIM1"=:srs, "RSSIM1"='3'
                        WHERE TRIM("CMPIM1")=:c AND TRIM("ITNIM1")=:i AND TRIM("COLIM1")=:col
                          AND TRIM("SERIM1")=:s AND TRIM("WHSIM1")=:w
                    """),
                    {
                        "q1": nqt1, "q2": nqt2, "c1": nct1, "c2": nct2,
                        "itc": itc, "brd": brd, "srs": srs,
                        "c": company_code, "i": r["itn"], "col": r["col"], "s": r["ser"], "w": r["fwh"],
                    },
                )
            else:
                q1, q2, c1, c2 = _f(r["qt1"]), _f(r["qt2"]), _f(r["ct1"]), _f(r["ct2"])
                db.execute(
                    text("""
                        INSERT INTO iszdta."BIKIM1" (
                            "STSIM1","ITNIM1","COLIM1","SERIM1","CMPIM1","WHSIM1",
                            "QT1IM1","QT2IM1","CT1IM1","CT2IM1","RQ1IM1","RQ2IM1","RC1IM1","RC2IM1",
                            "AQ1IM1","AQ2IM1","AC1IM1","AC2IM1","ITCIM1","BRDIM1","SRSIM1","CDTIM1","RSSIM1"
                        ) VALUES (
                            'A', :i, :col, :s, :c, :w,
                            :q1, :q2, :c1, :c2, 0, 0, 0, 0,
                            :q1, :q2, :c1, :c2, :itc, :brd, :srs, :cdt, '3'
                        )
                    """),
                    {
                        "i": r["itn"], "col": r["col"], "s": r["ser"], "c": company_code, "w": r["fwh"],
                        "q1": q1, "q2": q2, "c1": c1, "c2": c2,
                        "itc": itc, "brd": brd, "srs": srs, "cdt": int(_f(r["idt"]) or 0),
                    },
                )

            # DELETE transit GD2 row from BIKIM1
            db.execute(
                text("""
                    DELETE FROM iszdta."BIKIM1"
                    WHERE TRIM("CMPIM1")=:c AND TRIM("ITNIM1")=:i AND TRIM("COLIM1")=:col
                      AND TRIM("SERIM1")=:s AND TRIM("WHSIM1")=:w
                """),
                {"c": company_code, "i": r["itn"], "col": r["col"], "s": r["ser"], "w": r["twh"] or "GD2"},
            )

            # Restore BIKOM3 if vehicle ITC 1..6
            if itc in ("1", "2", "3", "4", "5", "6"):
                fwh_brn = _s(r["fwh"])[-2:] if _s(r["fwh"]).startswith("W") else branch_code
                db.execute(
                    text("""
                        UPDATE iszdta."BIKOM3"
                        SET "BRNOM3"=:fb, "TWHOM3"=:fw
                        WHERE TRIM("CMPOM3")=:c AND TRIM("PRDOM3")=:p
                          AND COALESCE(TRIM("COLOM3"), '')=:col AND TRIM("SEROM3")=:s
                          AND TRIM("TWHOM3")=:tw
                    """),
                    {
                        "fb": fwh_brn, "fw": r["fwh"],
                        "c": company_code, "p": r["itn"], "col": r["col"], "s": r["ser"],
                        "tw": r["twh"] or "GD2",
                    },
                )

    # Mark BIKIT2, BIKIM2, GSKGT1, GSKGMM = 'I'
    db.execute(
        text('UPDATE iszdta."BIKIT2" SET "STSIT2"=\'I\' WHERE TRIM("CMPIT2")=:c AND TRIM("BRNIT2")=:b AND TRIM("DCDIT2")=:d AND "DNOIT2"=:n AND TRIM("FOMIT2")=\'2\''),
        {"c": company_code, "b": branch_code, "d": doc_code, "n": doc_no},
    )
    db.execute(
        text('UPDATE iszdta."BIKIM2" SET "STSIM2"=\'I\' WHERE TRIM("CMPIM2")=:c AND TRIM("BRNIM2")=:b AND TRIM("DCDIM2")=:d AND "DNOIM2"=:n'),
        {"c": company_code, "b": branch_code, "d": doc_code, "n": doc_no},
    )
    if doc_yymmdd:
        s_dt = str(doc_yymmdd).zfill(6)
        yar, prd = int(s_dt[0:2]), int(s_dt[2:4])
        db.execute(
            text('UPDATE iszdta."GSKGT1" SET "STSGT1"=\'I\' WHERE "YARGT1"=:y AND TRIM("CMPGT1")=:c AND TRIM("BRNGT1")=:b AND "PRDGT1"=:p AND TRIM("DCDGT1")=\'422\' AND "DNOGT1"=:n'),
            {"y": yar, "c": company_code, "b": branch_code, "p": prd, "n": doc_no},
        )
        db.execute(
            text('UPDATE iszdta."GSKGMM" SET "STSGMM"=\'I\' WHERE "YARGMM"=:y AND TRIM("CMPGMM")=:c AND TRIM("BRNGMM")=:b AND "PRDGMM"=:p AND TRIM("DCDGMM")=\'422\' AND "DNOGMM"=:n'),
            {"y": yar, "c": company_code, "b": branch_code, "p": prd, "n": doc_no},
        )


def _upsert_bikim2_row(db: Session, row_data: Dict[str, Any]) -> None:
    upd = db.execute(
        text("""
            UPDATE iszdta."BIKIM2"
            SET "STSIM2"='A', "ITNIM2"=:itn, "COLIM2"=:col, "SERIM2"=:ser, "IDTIM2"=:idt,
                "DEPIM2"='', "DESIM2"=:des, "FWHIM2"=:fwh, "TWHIM2"=:twh,
                "QT1IM2"=:qt1, "QT2IM2"=:qt2, "CT1IM2"=:ct1, "CT2IM2"=:ct2,
                "AT1IM2"=0, "AT2IM2"=0, "UC1IM2"=0, "UC2IM2"=0, "ABBIM2"=:abb, "FURIM2"='N'
            WHERE TRIM("CMPIM2")=:cmp AND TRIM("BRNIM2")=:brn AND TRIM("DCDIM2")=:dcd
              AND "DNOIM2"=:dno AND "SEQIM2"=:seq AND TRIM("MOVIM2")=:mov
        """),
        row_data,
    )
    if upd.rowcount == 0:
        db.execute(
            text("""
                INSERT INTO iszdta."BIKIM2" (
                    "STSIM2","CMPIM2","BRNIM2","ITNIM2","COLIM2","SERIM2","IDTIM2","MOVIM2",
                    "DCDIM2","DNOIM2","SEQIM2","DEPIM2","DESIM2","FWHIM2","TWHIM2",
                    "QT1IM2","QT2IM2","CT1IM2","CT2IM2","AT1IM2","AT2IM2","UC1IM2","UC2IM2",
                    "UP1IM2","UP2IM2","ABBIM2","FURIM2"
                ) VALUES (
                    'A',:cmp,:brn,:itn,:col,:ser,:idt,:mov,
                    :dcd,:dno,:seq,'',:des,:fwh,:twh,
                    :qt1,:qt2,:ct1,:ct2,0,0,0,0,
                    0,0,:abb,'N'
                )
            """),
            row_data,
        )


def _upsert_bikit2_row(db: Session, row_data: Dict[str, Any]) -> None:
    upd = db.execute(
        text("""
            UPDATE iszdta."BIKIT2"
            SET "STSIT2"='A', "ITNIT2"=:itn, "COLIT2"=:col, "SERIT2"=:ser, "IDTIT2"=:idt,
                "MOVIT2"=:mov, "DEPIT2"='', "NA1IT2"=:na1, "NA2IT2"=:na2, "TRAIT2"=:tra,
                "DESIT2"=:des, "FWHIT2"=:fwh, "TWHIT2"=:twh,
                "QT1IT2"=:qt1, "QT2IT2"=:qt2, "CT1IT2"=:ct1, "CT2IT2"=:ct2,
                "AT1IT2"=0, "AT2IT2"=0, "UC1IT2"=0, "UC2IT2"=0, "UP1IT2"=0, "UP2IT2"=0,
                "ABBIT2"=:abb, "FURIT2"='N', "PRTIT2"='N', "USRIT2"=:usr, "WSTIT2"=:wst, "FOMIT2"='2'
            WHERE TRIM("CMPIT2")=:cmp AND TRIM("BRNIT2")=:brn AND TRIM("DCDIT2")=:dcd
              AND "DNOIT2"=:dno AND "SEQIT2"=:seq
        """),
        row_data,
    )
    if upd.rowcount == 0:
        db.execute(
            text("""
                INSERT INTO iszdta."BIKIT2" (
                    "STSIT2","CMPIT2","BRNIT2","ITNIT2","COLIT2","SERIT2","IDTIT2","MOVIT2",
                    "DCDIT2","DNOIT2","SEQIT2","DEPIT2","NA1IT2","NA2IT2","TRAIT2","DESIT2",
                    "FWHIT2","TWHIT2","QT1IT2","QT2IT2","CT1IT2","CT2IT2","AT1IT2","AT2IT2",
                    "UC1IT2","UC2IT2","UP1IT2","UP2IT2","ABBIT2","FURIT2","RVDIT2","RDNIT2",
                    "RDTIT2","RLTIT2","PRTIT2","USRIT2","WSTIT2","FOMIT2"
                ) VALUES (
                    'A',:cmp,:brn,:itn,:col,:ser,:idt,:mov,
                    :dcd,:dno,:seq,'',:na1,:na2,:tra,:des,
                    :fwh,:twh,:qt1,:qt2,:ct1,:ct2,0,0,
                    0,0,0,0,:abb,'N','','',
                    0,0,'N',:usr,:wst,'2'
                )
            """),
            row_data,
        )


def _upsert_gl_pair(
    db: Session,
    yar: int,
    cmp: str,
    brn: str,
    prd: int,
    dno: int,
    seq: int,
    ddt: int,
    nar: str,
    pfx: str,
    acc: str,
    dcr: str,
    amt: float,
    usr: str,
    udt: int,
    tim: int,
) -> None:
    agp, asg, atp, arn = split_acc_code(acc)
    params = {
        "yar": yar, "cmp": cmp, "brn": brn, "prd": prd, "dcd": "422", "dno": dno, "seq": seq,
        "ddt": ddt, "nar": nar[:60], "rno": str(dno)[:15], "pfx": pfx[:6],
        "agp": agp, "asg": asg, "atp": atp, "arn": arn,
        "dcr": dcr, "amt": round(amt, 2), "usr": usr[:10], "udt": udt, "tim": tim,
    }
    upd1 = db.execute(
        text("""
            UPDATE iszdta."GSKGT1"
            SET "STSGT1"='A', "DDTGT1"=:ddt, "NARGT1"=:nar, "RCDGT1"='422', "RNOGT1"=:rno,
                "RSQGT1"=:seq, "RDTGT1"=:ddt, "PFXGT1"=:pfx, "AGPGT1"=:agp, "ASGGT1"=:asg,
                "ATPGT1"=:atp, "ARNGT1"=:arn, "VATGT1"='N', "LNKGT1"='N', "DCRGT1"=:dcr,
                "AMTGT1"=:amt, "USRGT1"=:usr, "UDTGT1"=:udt, "TIMGT1"=:tim
            WHERE "YARGT1"=:yar AND TRIM("CMPGT1")=:cmp AND TRIM("BRNGT1")=:brn
              AND "PRDGT1"=:prd AND TRIM("DCDGT1")=:dcd AND "DNOGT1"=:dno AND "SEQGT1"=:seq
        """),
        params,
    )
    if upd1.rowcount == 0:
        db.execute(
            text("""
                INSERT INTO iszdta."GSKGT1" (
                    "STSGT1","YARGT1","CMPGT1","BRNGT1","PRDGT1","DCDGT1","DNOGT1","SEQGT1",
                    "BATGT1","DDTGT1","NARGT1","RVCGT1","RCDGT1","RNOGT1","RSQGT1","RDTGT1",
                    "PFXGT1","AGPGT1","ASGGT1","ATPGT1","ARNGT1","DCRGT1","AMTGT1","CHQGT1",
                    "BNOGT1","VATGT1","LNKGT1","USRGT1","UDTGT1","TIMGT1"
                ) VALUES (
                    'A',:yar,:cmp,:brn,:prd,:dcd,:dno,:seq,
                    0,:ddt,:nar,'',:dcd,:rno,:seq,:ddt,
                    :pfx,:agp,:asg,:atp,:arn,:dcr,:amt,'',
                    0,'N','N',:usr,:udt,:tim
                )
            """),
            params,
        )

    updm = db.execute(
        text("""
            UPDATE iszdta."GSKGMM"
            SET "STSGMM"='A', "DDTGMM"=:ddt, "NARGMM"=:nar, "RCDGMM"='422', "RNOGMM"=:rno,
                "RSQGMM"=:seq, "RDTGMM"=:ddt, "PFXGMM"=:pfx, "AGPGMM"=:agp, "ASGGMM"=:asg,
                "ATPGMM"=:atp, "ARNGMM"=:arn, "VATGMM"='N', "LNKGMM"='N', "DCRGMM"=:dcr,
                "AMTGMM"=:amt, "USRGMM"=:usr, "UDTGMM"=:udt, "TIMGMM"=:tim
            WHERE "YARGMM"=:yar AND TRIM("CMPGMM")=:cmp AND TRIM("BRNGMM")=:brn
              AND "PRDGMM"=:prd AND TRIM("DCDGMM")=:dcd AND "DNOGMM"=:dno AND "SEQGMM"=:seq
        """),
        params,
    )
    if updm.rowcount == 0:
        db.execute(
            text("""
                INSERT INTO iszdta."GSKGMM" (
                    "STSGMM","YARGMM","CMPGMM","BRNGMM","PRDGMM","DCDGMM","DNOGMM","SEQGMM",
                    "BATGMM","DDTGMM","NARGMM","RVCGMM","RCDGMM","RNOGMM","RSQGMM","RDTGMM",
                    "PFXGMM","AGPGMM","ASGGMM","ATPGMM","ARNGMM","DCRGMM","AMTGMM","CHQGMM",
                    "BNOGMM","VATGMM","LNKGMM","USRGMM","UDTGMM","TIMGMM"
                ) VALUES (
                    'A',:yar,:cmp,:brn,:prd,:dcd,:dno,:seq,
                    0,:ddt,:nar,'',:dcd,:rno,:seq,:ddt,
                    :pfx,:agp,:asg,:atp,:arn,:dcr,:amt,'',
                    0,'N','N',:usr,:udt,:tim
                )
            """),
            params,
        )


def _apply_icm250_effects(
    db: Session, validated: Dict[str, Any], doc_no: int
) -> List[Dict[str, Any]]:
    """Execute RPG UPDIM1, UPDIM2, UPDIT2, BIKOM3, and FSTCG1-4/UPDGT1-2."""
    cmp = validated["company_code"]
    brn = validated["branch_code"]
    dcd = validated["doc_code"]
    idt = validated["yymmdd"]
    perd_m = validated["perd_m"]
    perd_y = validated["perd_y"]
    fwh = validated["from_whs"]
    twh = validated["to_whs"]
    twh1 = validated["dest_branch"]
    usr = validated["user_id"]
    wst = validated["workstation_id"]

    wseq = 0
    wrk_vat = 0.0
    wrk_cst = 0.0
    wrk_add = 0.0
    om1_prd = ""
    last_sno = ""
    applied_items: List[Dict[str, Any]] = []

    for line in validated["lines"]:
        ser = line["frame_no"]
        last_sno = line["engine_no"]
        col = line["color_code"]
        tra = line["freight_amount"]
        na1 = line["remarks_1"]
        na2 = line["remarks_2"]
        des = line["description"]

        for sr in line["stock_rows"]:
            wseq += 1
            seq_01 = wseq * 10
            seq_02 = seq_01 + 1
            itn = sr["itn"]
            s_col = sr["col"] or col
            q1 = _f(sr["qt1"])
            q2 = _f(sr["qt2"])
            c1 = _f(sr["ct1"])
            c2 = _f(sr["ct2"])

            pm = db.execute(
                text('SELECT TRIM("ITCPM1") AS itc, TRIM("BRDPM1") AS brd, TRIM("SRSPM1") AS srs, COALESCE(NULLIF(TRIM("TN1PM1"), \'\'), TRIM("ITNPM1")) AS tnm FROM iszdta."BIKPM1" WHERE TRIM("ITNPM1")=:i LIMIT 1'),
                {"i": itn},
            ).mappings().first()
            itc = _s(pm["itc"]) if pm else _s(sr["itc"])
            brd = _s(pm["brd"]) if pm else _s(sr["brd"])
            srs = _s(pm["srs"]) if pm else _s(sr["srs"])
            itn_name = _s(pm["tnm"]) if pm else itn

            base_im2 = {
                "cmp": cmp, "brn": brn, "itn": itn, "col": s_col, "ser": ser,
                "idt": idt, "dcd": dcd, "dno": doc_no, "des": des,
                "qt1": q1, "qt2": q2, "ct1": c1, "ct2": c2, "abb": twh1,
            }
            _upsert_bikim2_row(db, {**base_im2, "mov": "01", "seq": seq_01, "fwh": fwh, "twh": twh})
            _upsert_bikim2_row(db, {**base_im2, "mov": "02", "seq": seq_02, "fwh": twh, "twh": fwh})

            base_it2 = {
                **base_im2, "na1": na1, "na2": na2, "tra": tra, "usr": usr, "wst": wst,
            }
            _upsert_bikit2_row(db, {**base_it2, "mov": "01", "seq": seq_01, "fwh": fwh, "twh": twh})
            _upsert_bikit2_row(db, {**base_it2, "mov": "02", "seq": seq_02, "fwh": twh, "twh": fwh})

            # DELETE source BIKIM1 row at FWH#
            db.execute(
                text('DELETE FROM iszdta."BIKIM1" WHERE TRIM("CMPIM1")=:c AND TRIM("ITNIM1")=:i AND TRIM("COLIM1")=:col AND TRIM("SERIM1")=:s AND TRIM("WHSIM1")=:w'),
                {"c": cmp, "i": itn, "col": s_col, "s": ser, "w": fwh},
            )

            # UPSERT transit BIKIM1 row at GD2
            gd2_row = db.execute(
                text('SELECT COALESCE("QT1IM1", 0) AS qt1, COALESCE("QT2IM1", 0) AS qt2, COALESCE("CT1IM1", 0) AS ct1, COALESCE("CT2IM1", 0) AS ct2 FROM iszdta."BIKIM1" WHERE TRIM("CMPIM1")=:c AND TRIM("ITNIM1")=:i AND TRIM("COLIM1")=:col AND TRIM("SERIM1")=:s AND TRIM("WHSIM1")=:w LIMIT 1'),
                {"c": cmp, "i": itn, "col": s_col, "s": ser, "w": twh},
            ).mappings().first()
            if gd2_row:
                nq1, nq2 = _f(gd2_row["qt1"]) + q1, _f(gd2_row["qt2"]) + q2
                nc1, nc2 = _f(gd2_row["ct1"]) + c1, _f(gd2_row["ct2"]) + c2
                db.execute(
                    text("""
                        UPDATE iszdta."BIKIM1"
                        SET "STSIM1"='A', "QT1IM1"=:q1, "QT2IM1"=:q2, "CT1IM1"=:c1, "CT2IM1"=:c2,
                            "AQ1IM1"=:q1, "AQ2IM1"=:q2, "AC1IM1"=:c1, "AC2IM1"=:c2,
                            "ITCIM1"=:itc, "BRDIM1"=:brd, "SRSIM1"=:srs, "CDTIM1"=:cdt, "RSSIM1"='3'
                        WHERE TRIM("CMPIM1")=:c AND TRIM("ITNIM1")=:i AND TRIM("COLIM1")=:col
                          AND TRIM("SERIM1")=:s AND TRIM("WHSIM1")=:w
                    """),
                    {"q1": nq1, "q2": nq2, "c1": nc1, "c2": nc2, "itc": itc, "brd": brd, "srs": srs, "cdt": idt, "c": cmp, "i": itn, "col": s_col, "s": ser, "w": twh},
                )
            else:
                db.execute(
                    text("""
                        INSERT INTO iszdta."BIKIM1" (
                            "STSIM1","ITNIM1","COLIM1","SERIM1","CMPIM1","WHSIM1",
                            "QT1IM1","QT2IM1","CT1IM1","CT2IM1","RQ1IM1","RQ2IM1","RC1IM1","RC2IM1",
                            "AQ1IM1","AQ2IM1","AC1IM1","AC2IM1","ITCIM1","BRDIM1","SRSIM1","CDTIM1","RSSIM1"
                        ) VALUES (
                            'A',:i,:col,:s,:c,:w,:q1,:q2,:c1,:c2,0,0,0,0,:q1,:q2,:c1,:c2,:itc,:brd,:srs,:cdt,'3'
                        )
                    """),
                    {"i": itn, "col": s_col, "s": ser, "c": cmp, "w": twh, "q1": q1, "q2": q2, "c1": c1, "c2": c2, "itc": itc, "brd": brd, "srs": srs, "cdt": idt},
                )

            # Accumulate GL COG values if BIKCDE 'IT' has ABBCDE='COG'
            it_abb = _s(db.execute(text('SELECT TRIM("ABBCDE") FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE")=\'IT\' AND TRIM("CNOCDE")=:c LIMIT 1'), {"c": itc}).scalar())
            if it_abb == "COG":
                om1_prd = itn
                wamt = c1 + c2
                wrk_vat += wamt
                if itc in ("A", "1", "2", "3", "4", "5", "6"):
                    wrk_cst += wamt
                else:
                    wrk_add += wamt

            # Update BIKOM3 if ITC 1..6
            if itc in ("1", "2", "3", "4", "5", "6"):
                db.execute(
                    text('UPDATE iszdta."BIKOM3" SET "BRNOM3"=:nb, "TWHOM3"=:nw WHERE TRIM("CMPOM3")=:c AND TRIM("PRDOM3")=:p AND COALESCE(TRIM("COLOM3"), \'\')=:col AND TRIM("SEROM3")=:s AND TRIM("TWHOM3")=:fw'),
                    {"nb": brn, "nw": twh, "c": cmp, "p": itn, "col": s_col, "s": ser, "fw": fwh},
                )

            applied_items.append(
                {
                    "seq_no": seq_01,
                    "frame_no": ser,
                    "engine_no": line["engine_no"],
                    "item_code": itn,
                    "item_name": itn_name,
                    "color_code": s_col,
                    "from_whs": fwh,
                    "to_whs": twh,
                    "dest_branch": twh1,
                    "qty": q1,
                    "qty2": q2,
                    "unit_cost": round(c1 + c2, 2),
                    "freight_amount": tra,
                }
            )

    # Post GL 422 if wrk_vat != 0 (FSTCG3, FSTCG4, UPDGT2, FSTCG1, FSTCG2, UPDGT1)
    if abs(wrk_vat) > 0.001:
        now = datetime.now()
        udt = int(now.strftime("%y%m%d"))
        tim = int(now.strftime("%H%M%S"))
        nar = f"{validated['from_whs_name'][:7].ljust(7)} ส่งออก  {validated['dest_branch_name'][:7].ljust(7)},{last_sno[:10]}"
        fwh_pfx = f"{(fwh[-2:] if fwh.startswith('W') else brn)}01"

        pm4_pg2 = db.execute(
            text('SELECT TRIM("AC1PM4") AS a1, TRIM("AC2PM4") AS a2 FROM iszdta."GSKPM4" WHERE TRIM("CMPPM4")=:c AND TRIM("TYPPM4")=\'PG2\' AND :p >= TRIM("FTNPM4") AND :p <= TRIM("TTNPM4") ORDER BY "LVLPM4" ASC LIMIT 1'),
            {"c": cmp, "p": om1_prd or "A-00001"},
        ).mappings().first()
        pm4_sal = db.execute(
            text('SELECT TRIM("AC1PM4") AS a1, TRIM("AC2PM4") AS a2 FROM iszdta."GSKPM4" WHERE TRIM("CMPPM4")=:c AND TRIM("TYPPM4")=\'SAL\' AND :p >= TRIM("FTNPM4") AND :p <= TRIM("TTNPM4") ORDER BY "LVLPM4" ASC LIMIT 1'),
            {"c": cmp, "p": om1_prd or "A-00001"},
        ).mappings().first()

        pg2_a1 = _s(pm4_pg2["a1"]) if pm4_pg2 else "072102"
        pg2_a2 = _s(pm4_pg2["a2"]) if pm4_pg2 else "912102"
        sal_a1 = _s(pm4_sal["a1"]) if pm4_sal else "912100"
        sal_a2 = _s(pm4_sal["a2"]) if pm4_sal else "072100"

        gl_seq = 1
        _upsert_gl_pair(db, perd_y, cmp, brn, perd_m, doc_no, gl_seq, idt, nar, "0001", pg2_a1, "D", wrk_vat, usr, udt, tim)
        gl_seq += 1
        _upsert_gl_pair(db, perd_y, cmp, brn, perd_m, doc_no, gl_seq, idt, nar, "0001", pg2_a2, "C", wrk_vat, usr, udt, tim)
        gl_seq += 1
        _upsert_gl_pair(db, perd_y, cmp, brn, perd_m, doc_no, gl_seq, idt, nar, "0001", "911102", "D", wrk_vat, usr, udt, tim)
        gl_seq += 1
        _upsert_gl_pair(db, perd_y, cmp, brn, perd_m, doc_no, gl_seq, idt, nar, fwh_pfx, sal_a1, "D", wrk_vat, usr, udt, tim)
        gl_seq += 1
        _upsert_gl_pair(db, perd_y, cmp, brn, perd_m, doc_no, gl_seq, idt, nar, fwh_pfx, sal_a2, "C", wrk_vat, usr, udt, tim)
        gl_seq += 1
        if abs(wrk_cst) > 0.001:
            _upsert_gl_pair(db, perd_y, cmp, brn, perd_m, doc_no, gl_seq, idt, nar, "0001", "911100", "C", wrk_cst, usr, udt, tim)
            gl_seq += 1
        if abs(wrk_add) > 0.001:
            _upsert_gl_pair(db, perd_y, cmp, brn, perd_m, doc_no, gl_seq, idt, nar, "0001", "911110", "C", wrk_add, usr, udt, tim)

    return applied_items


def list_icm250_documents(
    db: Session,
    company_code: Optional[str] = "ALL",
    branch_code: Optional[str] = "ALL",
    doc_code: Optional[str] = "221",
    from_whs: Optional[str] = "ALL",
    dest_branch: Optional[str] = "ALL",
    to_whs: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    status: Optional[str] = "ALL",
    action_mode: Optional[str] = "ALL",
    search: Optional[str] = None,
    limit: int = 500,
    offset: int = 0,
) -> Dict[str, Any]:
    """List ICM250C documents grouped 1 row per document (FOMIT2='2', TWHIT2='GD2', SEQIT2 % 10 = 0)."""
    conditions = [
        'TRIM(t."FOMIT2") = \'2\'',
        'TRIM(t."TWHIT2") = \'GD2\'',
        'MOD(CAST(COALESCE(t."SEQIT2", 0) AS INTEGER), 10) = 0',
    ]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if company_code and _s(company_code) != "ALL":
        conditions.append('TRIM(t."CMPIT2") = :cmp')
        params["cmp"] = _s(company_code)
    if branch_code and _s(branch_code) != "ALL":
        conditions.append('TRIM(t."BRNIT2") = :brn')
        params["brn"] = _s(branch_code)
    if doc_code and _s(doc_code) != "ALL":
        conditions.append('TRIM(t."DCDIT2") = :dcd')
        params["dcd"] = _s(doc_code)
    if from_whs and _s(from_whs) != "ALL":
        conditions.append('TRIM(t."FWHIT2") = :fwh')
        params["fwh"] = _s(from_whs)
    dest_val = _s(dest_branch) if (dest_branch and _s(dest_branch) != "ALL") else (_s(to_whs) if (to_whs and _s(to_whs) != "ALL") else "")
    if dest_val:
        conditions.append('TRIM(t."ABBIT2") = :dest')
        params["dest"] = dest_val

    if date_from and _s(date_from):
        df = parse_date_to_yymmdd(date_from)
        if df:
            conditions.append('t."IDTIT2" >= :df')
            params["df"] = df
    if date_to and _s(date_to):
        dt = parse_date_to_yymmdd(date_to)
        if dt:
            conditions.append('t."IDTIT2" <= :dt')
            params["dt"] = dt

    st_filter = _s(status).upper()
    if st_filter in ("A", "I"):
        conditions.append('COALESCE(NULLIF(TRIM(t."STSIT2"), \'\'), \'A\') = :sts')
        params["sts"] = st_filter

    if search and _s(search):
        params["s"] = f"%{_s(search)}%"
        conditions.append("""
            (
                LPAD(CAST(t."DNOIT2" AS TEXT), 6, '0') ILIKE :s
                OR CAST(t."DNOIT2" AS TEXT) ILIKE :s
                OR TRIM(t."SERIT2") ILIKE :s
                OR COALESCE(TRIM(s."SNOSTY"), '') ILIKE :s
                OR TRIM(t."ITNIT2") ILIKE :s
                OR COALESCE(TRIM(p."TN1PM1"), '') ILIKE :s
                OR COALESCE(TRIM(t."NA1IT2"), '') ILIKE :s
                OR COALESCE(TRIM(t."NA2IT2"), '') ILIKE :s
                OR COALESCE(TRIM(t."DESIT2"), '') ILIKE :s
            )
        """)

    where_sql = " AND ".join(conditions)
    sql = text(f"""
        SELECT
            COALESCE(NULLIF(TRIM(MIN(t."STSIT2")), ''), 'A') AS status,
            TRIM(t."CMPIT2") AS company_code,
            COALESCE(NULLIF(TRIM(MAX(cm."TNMCDE")), ''), TRIM(t."CMPIT2")) AS company_name,
            TRIM(t."BRNIT2") AS branch_code,
            COALESCE(NULLIF(TRIM(MAX(bn."TNMCDE")), ''), TRIM(t."BRNIT2")) AS branch_name,
            TRIM(t."DCDIT2") AS doc_code,
            t."DNOIT2" AS doc_no,
            MAX(t."IDTIT2") AS doc_date,
            TRIM(MAX(t."FWHIT2")) AS from_whs,
            COALESCE(NULLIF(TRIM(MAX(wf."TNMCDE")), ''), TRIM(MAX(t."FWHIT2"))) AS from_whs_name,
            TRIM(MAX(t."TWHIT2")) AS to_whs,
            COALESCE(NULLIF(TRIM(MAX(t."ABBIT2")), ''), '') AS dest_branch,
            COALESCE(NULLIF(TRIM(MAX(wdest."TNMCDE")), ''), NULLIF(TRIM(MAX(t."ABBIT2")), ''), '') AS dest_branch_name,
            MIN(TRIM(t."SERIT2")) AS primary_frame_no,
            MIN(COALESCE(TRIM(s."SNOSTY"), '')) AS primary_engine_no,
            MIN(TRIM(t."ITNIT2")) AS primary_item_code,
            MIN(COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), TRIM(t."ITNIT2"))) AS primary_item_name,
            MIN(TRIM(t."COLIT2")) AS primary_color_code,
            MIN(COALESCE(NULLIF(TRIM(c."TNMCDE"), ''), TRIM(t."COLIT2"))) AS primary_color_name,
            COUNT(*) AS item_count,
            SUM(COALESCE(t."QT1IT2", 0)) AS total_qty,
            SUM(COALESCE(t."CT1IT2", 0) + COALESCE(t."CT2IT2", 0)) AS total_cost,
            MAX(COALESCE(t."TRAIT2", 0)) AS total_freight,
            COALESCE(TRIM(MAX(t."DESIT2")), '') AS description,
            COALESCE(TRIM(MAX(t."NA1IT2")), '') AS remarks_1,
            COALESCE(TRIM(MAX(t."NA2IT2")), '') AS remarks_2,
            COALESCE(TRIM(MAX(t."PRTIT2")), 'N') AS printed_flag,
            BOOL_AND(
                EXISTS (
                    SELECT 1 FROM iszdta."BIKIM1" im1
                    WHERE TRIM(im1."CMPIM1") = TRIM(t."CMPIT2")
                      AND TRIM(im1."SERIM1") = TRIM(t."SERIT2")
                      AND TRIM(im1."WHSIM1") = TRIM(t."TWHIT2")
                      AND (COALESCE(im1."QT1IM1", 0) > 0 OR COALESCE(im1."QT2IM1", 0) > 0)
                )
            ) AS all_in_gd2
        FROM iszdta."BIKIT2" t
        LEFT JOIN iszdta."BIKSTY" s ON TRIM(t."SERIT2") = TRIM(s."SERSTY")
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(t."ITNIT2") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKCDE" cm ON TRIM(cm."CIDCDE") = 'CM' AND TRIM(cm."CNOCDE") = TRIM(t."CMPIT2")
        LEFT JOIN iszdta."BIKCDE" bn ON TRIM(bn."CIDCDE") = 'BN' AND TRIM(bn."CNOCDE") = TRIM(t."CMPIT2") || TRIM(t."BRNIT2")
        LEFT JOIN iszdta."BIKCDE" c ON TRIM(c."CIDCDE") = 'IC' AND TRIM(c."CNOCDE") = TRIM(t."COLIT2")
        LEFT JOIN iszdta."BIKCDE" wf ON TRIM(wf."CIDCDE") = 'WH' AND TRIM(wf."CNOCDE") = TRIM(t."FWHIT2")
        LEFT JOIN iszdta."BIKCDE" wdest ON TRIM(wdest."CIDCDE") = 'WH' AND TRIM(wdest."CNOCDE") = TRIM(t."ABBIT2")
        WHERE {where_sql}
        GROUP BY TRIM(t."CMPIT2"), TRIM(t."BRNIT2"), TRIM(t."DCDIT2"), t."DNOIT2"
        ORDER BY MAX(t."IDTIT2") DESC, t."DNOIT2" DESC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().all()
    act_filter = _s(action_mode).upper()
    items: List[Dict[str, Any]] = []
    sum_qty = 0.0
    sum_cost = 0.0
    sum_freight = 0.0

    for r in rows:
        sts = _s(r["status"]) or "A"
        in_gd2 = bool(r["all_in_gd2"])
        is_editable = sts == "A" and in_gd2
        is_cancellable = sts == "A" and in_gd2
        if act_filter == "EDITABLE" and not is_editable:
            continue
        if act_filter == "LOCKED" and is_editable:
            continue

        lock_reason = ""
        if sts != "A":
            lock_reason = "เอกสารถูกยกเลิกแล้ว"
        elif not in_gd2:
            lock_reason = "สินค้าถูกโอนรับเข้าคลังปลายทางแล้ว ไม่สามารถแก้ไขหรือยกเลิกได้"

        dno_int = int(_f(r["doc_no"]))
        t_qty = _f(r["total_qty"])
        t_cost = round(_f(r["total_cost"]), 2)
        t_freight = round(_f(r["total_freight"]), 2)
        sum_qty += t_qty
        sum_cost += t_cost
        sum_freight += t_freight

        items.append(
            {
                "status": sts,
                "company_code": r["company_code"],
                "company_name": r["company_name"],
                "branch_code": r["branch_code"],
                "branch_name": r["branch_name"],
                "doc_code": r["doc_code"],
                "doc_no": dno_int,
                "doc_no_formatted": format_doc_no_6(dno_int),
                "doc_date": int(_f(r["doc_date"])),
                "doc_date_formatted": format_yymmdd_to_dmy(r["doc_date"]),
                "from_whs": r["from_whs"],
                "from_whs_name": r["from_whs_name"],
                "to_whs": r["to_whs"] or "GD2",
                "to_whs_name": "คลังพักสินค้าระหว่างโอนสาขา",
                "dest_branch": r["dest_branch"],
                "dest_branch_name": r["dest_branch_name"],
                "frame_no": r["primary_frame_no"] or "",
                "engine_no": r["primary_engine_no"] or "",
                "item_code": r["primary_item_code"] or "",
                "item_name": r["primary_item_name"] or "",
                "color_code": r["primary_color_code"] or "",
                "color_name": r["primary_color_name"] or "",
                "item_count": int(_f(r["item_count"])),
                "total_qty": t_qty,
                "total_cost": t_cost,
                "total_freight": t_freight,
                "description": r["description"],
                "remarks_1": r["remarks_1"],
                "remarks_2": r["remarks_2"],
                "is_printed": _s(r["printed_flag"]) == "Y",
                "is_received_at_dest": sts == "A" and not in_gd2,
                "is_editable": is_editable,
                "is_cancellable": is_cancellable,
                "lock_reason": lock_reason,
            }
        )

    return {
        "total": len(items),
        "total_qty": sum_qty,
        "total_amount": round(sum_cost, 2),
        "total_freight": round(sum_freight, 2),
        "items": items,
        "limit": limit,
        "offset": offset,
    }


def get_icm250_document_detail(
    db: Session,
    doc_code: str,
    doc_no: int,
    company_code: str = "99",
    branch_code: str = "00",
) -> Dict[str, Any]:
    """Get full ICM250C document detail by 4-part Composite Key (CMP, BRN, DCD, DNO)."""
    cmp = _s(company_code) or "99"
    brn = _s(branch_code) or "00"
    dcd = _s(doc_code) or "221"

    rows = db.execute(
        text("""
            SELECT
                COALESCE(NULLIF(TRIM(t."STSIT2"), ''), 'A') AS status,
                TRIM(t."CMPIT2") AS company_code,
                COALESCE(NULLIF(TRIM(cm."TNMCDE"), ''), TRIM(t."CMPIT2")) AS company_name,
                TRIM(t."BRNIT2") AS branch_code,
                COALESCE(NULLIF(TRIM(bn."TNMCDE"), ''), TRIM(t."BRNIT2")) AS branch_name,
                TRIM(t."DCDIT2") AS doc_code,
                t."DNOIT2" AS doc_no,
                t."SEQIT2" AS seq_no,
                t."IDTIT2" AS doc_date,
                TRIM(t."SERIT2") AS frame_no,
                COALESCE(TRIM(s."SNOSTY"), '') AS engine_no,
                TRIM(t."ITNIT2") AS item_code,
                COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), TRIM(t."ITNIT2")) AS item_name,
                COALESCE(NULLIF(TRIM(p."UT1PM1"), ''), 'คัน') AS unit_name,
                TRIM(t."COLIT2") AS color_code,
                COALESCE(NULLIF(TRIM(c."TNMCDE"), ''), TRIM(t."COLIT2")) AS color_name,
                TRIM(t."FWHIT2") AS from_whs,
                COALESCE(NULLIF(TRIM(wf."TNMCDE"), ''), TRIM(t."FWHIT2")) AS from_whs_name,
                TRIM(t."TWHIT2") AS to_whs,
                COALESCE(NULLIF(TRIM(t."ABBIT2"), ''), '') AS dest_branch,
                COALESCE(NULLIF(TRIM(wdest."TNMCDE"), ''), NULLIF(TRIM(t."ABBIT2"), ''), '') AS dest_branch_name,
                COALESCE(t."QT1IT2", 0) AS qty,
                COALESCE(t."QT2IT2", 0) AS qty2,
                COALESCE(t."CT1IT2", 0) AS cost1,
                COALESCE(t."CT2IT2", 0) AS cost2,
                COALESCE(t."TRAIT2", 0) AS freight_amount,
                COALESCE(TRIM(t."DESIT2"), '') AS description,
                COALESCE(TRIM(t."NA1IT2"), '') AS remarks_1,
                COALESCE(TRIM(t."NA2IT2"), '') AS remarks_2,
                COALESCE(TRIM(t."RDNIT2"), '') AS ref_doc_no,
                COALESCE(t."RDTIT2", 0) AS ref_doc_date,
                COALESCE(TRIM(t."PRTIT2"), 'N') AS printed_flag,
                COALESCE(TRIM(t."USRIT2"), '') AS user_id,
                COALESCE(pt1."DNOPT1", 0) AS ref_po_no,
                COALESCE(pt1."DODPT1", 0) AS ref_po_date
            FROM iszdta."BIKIT2" t
            LEFT JOIN iszdta."BIKSTY" s ON TRIM(t."SERIT2") = TRIM(s."SERSTY")
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(t."ITNIT2") = TRIM(p."ITNPM1")
            LEFT JOIN iszdta."BIKCDE" cm ON TRIM(cm."CIDCDE") = 'CM' AND TRIM(cm."CNOCDE") = TRIM(t."CMPIT2")
            LEFT JOIN iszdta."BIKCDE" bn ON TRIM(bn."CIDCDE") = 'BN' AND TRIM(bn."CNOCDE") = TRIM(t."CMPIT2") || TRIM(t."BRNIT2")
            LEFT JOIN iszdta."BIKCDE" c ON TRIM(c."CIDCDE") = 'IC' AND TRIM(c."CNOCDE") = TRIM(t."COLIT2")
            LEFT JOIN iszdta."BIKCDE" wf ON TRIM(wf."CIDCDE") = 'WH' AND TRIM(wf."CNOCDE") = TRIM(t."FWHIT2")
            LEFT JOIN iszdta."BIKCDE" wdest ON TRIM(wdest."CIDCDE") = 'WH' AND TRIM(wdest."CNOCDE") = TRIM(t."ABBIT2")
            LEFT JOIN LATERAL (
                SELECT pt."DNOPT1", pt."DODPT1"
                FROM iszdta."BIKPT1" pt
                WHERE TRIM(pt."SERPT1") = TRIM(t."SERIT2")
                  AND TRIM(pt."PRDPT1") = TRIM(t."ITNIT2")
                  AND COALESCE(NULLIF(TRIM(pt."STSPT1"), ''), 'A') = 'A'
                ORDER BY pt."DODPT1" DESC, pt."DNOPT1" DESC
                LIMIT 1
            ) pt1 ON TRUE
            WHERE TRIM(t."CMPIT2") = :cmp AND TRIM(t."BRNIT2") = :brn
              AND TRIM(t."DCDIT2") = :dcd AND t."DNOIT2" = :dno
              AND TRIM(t."FOMIT2") = '2'
              AND MOD(CAST(COALESCE(t."SEQIT2", 0) AS INTEGER), 10) = 0
            ORDER BY t."SEQIT2" ASC
        """),
        {"cmp": cmp, "brn": brn, "dcd": dcd, "dno": doc_no},
    ).mappings().all()

    if not rows:
        raise HTTPException(status_code=404, detail="ไม่พบใบโอนออกสินค้าระหว่างสาขาเลขที่นี้")

    _, is_editable, is_cancellable, lock_reason = _check_edit_cancel_lock(db, cmp, brn, dcd, doc_no)
    first = dict(rows[0])
    doc_dt = int(_f(first["doc_date"]))
    s_dt = str(doc_dt).zfill(6) if doc_dt else "260101"
    period_str = f"{s_dt[2:4]}/{s_dt[0:2]}"
    day_num, thai_month_year = format_yymmdd_thai_long(doc_dt)

    items = []
    tot_qty = 0.0
    tot_cost = 0.0
    tot_freight = 0.0
    for r in rows:
        c1, c2 = _f(r["cost1"]), _f(r["cost2"])
        q1, q2 = _f(r["qty"]), _f(r["qty2"])
        ucost = round(c1 + c2, 2)
        tra = round(_f(r["freight_amount"]), 2)
        tot_qty += q1
        tot_cost += ucost
        if tot_freight == 0.0 and tra > 0:
            tot_freight = tra
        items.append(
            {
                "seq_no": int(_f(r["seq_no"])),
                "frame_no": r["frame_no"],
                "engine_no": r["engine_no"],
                "item_code": r["item_code"],
                "item_name": r["item_name"],
                "unit_name": r["unit_name"],
                "color_code": r["color_code"],
                "color_name": r["color_name"],
                "from_whs": r["from_whs"],
                "to_whs": r["to_whs"] or "GD2",
                "dest_branch": r["dest_branch"],
                "qty": q1,
                "qty2": q2,
                "cost1": c1,
                "cost2": c2,
                "unit_cost": ucost,
                "freight_amount": tra,
                "description": r["description"],
                "remarks_1": r["remarks_1"],
                "remarks_2": r["remarks_2"],
                "ref_po_no": int(_f(r["ref_po_no"])) if r["ref_po_no"] else 0,
                "ref_po_no_formatted": format_doc_no_6(int(_f(r["ref_po_no"]))) if r["ref_po_no"] else "",
                "ref_po_date": int(_f(r["ref_po_date"])) if r["ref_po_date"] else 0,
                "ref_po_date_formatted": format_yymmdd_to_dmy(r["ref_po_date"]) if r["ref_po_date"] else "",
            }
        )

    yar_gt1 = int(s_dt[0:2])
    prd_gt1 = int(s_dt[2:4])
    gl_rows_raw = db.execute(
        text("""
            SELECT gt."SEQGT1" AS seq_no,
                   TRIM(COALESCE(gt."PFXGT1", '')) AS prefix_code,
                   TRIM(COALESCE(gt."AGPGT1", '')) || '-' || TRIM(COALESCE(gt."ASGGT1", '')) || '-' ||
                   LPAD(TRIM(COALESCE(gt."ATPGT1", '00')), 2, '0') || '-' ||
                   LPAD(TRIM(COALESCE(gt."ARNGT1", '00')), 2, '0') AS account_code,
                   COALESCE(NULLIF(TRIM(ac."TNMAC1"), ''), TRIM(COALESCE(gt."NARGT1", '')), '-') AS account_name,
                   TRIM(COALESCE(gt."DCRGT1", 'D')) AS dcr,
                   COALESCE(gt."AMTGT1", 0) AS amount,
                   COALESCE(TRIM(gt."NARGT1"), '') AS narration,
                   COALESCE(NULLIF(TRIM(gt."STSGT1"), ''), 'A') AS status
            FROM iszdta."GSKGT1" gt
            LEFT JOIN LATERAL (
                SELECT ac1."TNMAC1"
                FROM iszdta."GSKAC1" ac1
                WHERE TRIM(ac1."AGPAC1") = TRIM(COALESCE(gt."AGPGT1", ''))
                  AND TRIM(ac1."ASGAC1") = TRIM(COALESCE(gt."ASGGT1", ''))
                  AND LPAD(TRIM(COALESCE(ac1."ATPAC1", '00')), 2, '0') = LPAD(TRIM(COALESCE(gt."ATPGT1", '00')), 2, '0')
                  AND LPAD(TRIM(COALESCE(ac1."ARNAC1", '00')), 2, '0') = LPAD(TRIM(COALESCE(gt."ARNGT1", '00')), 2, '0')
                ORDER BY CASE WHEN TRIM(ac1."CMPAC1") = TRIM(gt."CMPGT1") THEN 0 ELSE 1 END
                LIMIT 1
            ) ac ON TRUE
            WHERE TRIM(gt."CMPGT1")=:c AND TRIM(gt."BRNGT1")=:b
              AND gt."YARGT1"=:y AND gt."PRDGT1"=:m AND TRIM(gt."DCDGT1")='422' AND gt."DNOGT1"=:n
            ORDER BY gt."SEQGT1" ASC
        """),
        {"c": cmp, "b": brn, "y": yar_gt1, "m": prd_gt1, "n": doc_no},
    ).mappings().all()

    gl_entries: List[Dict[str, Any]] = []
    for g in gl_rows_raw:
        raw_pfx = _s(g["prefix_code"])
        pfx_fmt = f"{raw_pfx[:2]}-{raw_pfx[2:]}" if len(raw_pfx) >= 4 and "-" not in raw_pfx else (raw_pfx or f"{brn}-01")
        amt = _f(g["amount"])
        dcr_val = _s(g["dcr"]).upper() or "D"
        gl_entries.append({
            "seq_no": int(g["seq_no"] or 0),
            "prefix": pfx_fmt,
            "prefix_code": pfx_fmt,
            "account_code": g["account_code"],
            "account_name": g["account_name"] or "-",
            "dcr": dcr_val,
            "amount": amt,
            "debit": amt if dcr_val == "D" else 0.0,
            "credit": amt if dcr_val == "C" else 0.0,
            "narration": g["narration"],
            "status": g["status"],
        })

    return {
        "status": first["status"],
        "company_code": first["company_code"],
        "company_name": first["company_name"],
        "branch_code": first["branch_code"],
        "branch_name": first["branch_name"],
        "doc_code": first["doc_code"],
        "doc_code_name": "โอนสินค้าระหว่างคลัง",
        "doc_no": int(_f(first["doc_no"])),
        "doc_no_formatted": format_doc_no_6(first["doc_no"]),
        "period": period_str,
        "doc_date": doc_dt,
        "doc_date_formatted": format_yymmdd_to_dmy(doc_dt),
        "print_day": day_num,
        "print_month_year_thai": thai_month_year,
        "from_whs": first["from_whs"],
        "from_whs_name": first["from_whs_name"],
        "to_whs": first["to_whs"] or "GD2",
        "to_whs_name": "คลังพักสินค้าระหว่างโอนสาขา",
        "dest_branch": first["dest_branch"],
        "dest_branch_name": first["dest_branch_name"],
        "ref_doc_no": first["ref_doc_no"],
        "ref_doc_date_formatted": format_yymmdd_to_dmy(first["ref_doc_date"]),
        "description": first["description"],
        "remarks_1": first["remarks_1"],
        "remarks_2": first["remarks_2"],
        "is_printed": _s(first["printed_flag"]) == "Y",
        "is_editable": is_editable,
        "is_cancellable": is_cancellable,
        "lock_reason": lock_reason,
        "total_qty": tot_qty,
        "total_goods_cost": round(tot_cost, 2),
        "total_freight_amount": round(tot_freight, 2),
        "grand_total_amount": round(tot_cost + tot_freight, 2),
        "items": items,
        "gl_entries": gl_entries,
        "signatures": [
            {"role": "ลงชื่อผู้จัดทำ", "label": first["user_id"] or ""},
            {"role": "ลงชื่อผู้ส่งของ", "label": ""},
            {"role": "ลงชื่อผู้รับสินค้า", "label": ""},
        ],
    }


def create_icm250_document(db: Session, req: ICM250CreateUpdateRequest) -> Dict[str, Any]:
    """Create new ICM250C document using BIKNB1 monthly running number (NEVER SELECT MAX + 1)."""
    try:
        validated = _validate_icm250_payload(db, req, is_edit=False)
        cmp = validated["company_code"]
        brn = validated["branch_code"]
        dcd = validated["doc_code"]
        perd_y = validated["perd_y"]
        perd_m = validated["perd_m"]
        month_col = f"N{perd_m:02d}NB1"

        nb_val = db.execute(
            text(f"""
                SELECT "{month_col}"
                FROM iszdta."BIKNB1"
                WHERE TRIM("CMPNB1")=:c AND TRIM("BRNNB1")=:b AND TRIM("DCDNB1")=:d AND "YARNB1"=:y
                FOR UPDATE
            """),
            {"c": cmp, "b": brn, "d": dcd, "y": perd_y},
        ).scalar()

        if nb_val is None:
            raise HTTPException(status_code=400, detail=f"ไม่พบข้อมูลเล่มเลขที่เอกสารสำหรับปี {perd_y:02d} เดือน {perd_m:02d}")

        base_month = perd_m * 10000
        cur_nb = int(_f(nb_val))
        if cur_nb < base_month:
            cur_nb = base_month
        new_doc_no = cur_nb + 1

        db.execute(
            text(f"""
                UPDATE iszdta."BIKNB1"
                SET "{month_col}" = :new_no
                WHERE TRIM("CMPNB1")=:c AND TRIM("BRNNB1")=:b AND TRIM("DCDNB1")=:d AND "YARNB1"=:y
            """),
            {"new_no": new_doc_no, "c": cmp, "b": brn, "d": dcd, "y": perd_y},
        )

        applied = _apply_icm250_effects(db, validated, new_doc_no)
        db.commit()

        return {
            "success": True,
            "message": f"บันทึกใบโอนออกสินค้าระหว่างสาขา เลขที่ {format_doc_no_6(new_doc_no)} เรียบร้อยแล้ว",
            "company_code": cmp,
            "branch_code": brn,
            "doc_code": dcd,
            "doc_no": new_doc_no,
            "doc_no_formatted": format_doc_no_6(new_doc_no),
            "doc_date": validated["yymmdd"],
            "items": applied,
        }
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"เกิดข้อผิดพลาดในการบันทึกเอกสาร: {str(e)}")


def update_icm250_document(
    db: Session,
    doc_code: str,
    doc_no: int,
    req: ICM250CreateUpdateRequest,
) -> Dict[str, Any]:
    """Edit existing ICM250C document (*IN99='1'): verify GD2 lock -> RET* -> validate -> UPD* keeping DNO."""
    cmp = _s(req.company_code) or "99"
    brn = _s(req.branch_code) or "00"
    dcd = _s(doc_code) or "221"

    try:
        _, is_editable, _, lock_reason = _check_edit_cancel_lock(db, cmp, brn, dcd, doc_no)
        if not is_editable:
            raise HTTPException(status_code=400, detail=lock_reason or "ไม่สามารถแก้ไขเอกสารนี้ได้")

        # Revert previous stock/OM3/GL/IT2/IM2 effects before validating & re-applying
        _revert_icm250_effects(db, cmp, brn, dcd, doc_no)

        req_copy = req.model_copy(update={"company_code": cmp, "branch_code": brn, "doc_code": dcd})
        validated = _validate_icm250_payload(db, req_copy, is_edit=True)
        applied = _apply_icm250_effects(db, validated, doc_no)
        db.commit()

        return {
            "success": True,
            "message": f"แก้ไขใบโอนออกสินค้าระหว่างสาขา เลขที่ {format_doc_no_6(doc_no)} เรียบร้อยแล้ว",
            "company_code": cmp,
            "branch_code": brn,
            "doc_code": dcd,
            "doc_no": doc_no,
            "doc_no_formatted": format_doc_no_6(doc_no),
            "doc_date": validated["yymmdd"],
            "items": applied,
        }
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"เกิดข้อผิดพลาดในการแก้ไขเอกสาร: {str(e)}")


def cancel_icm250_document(
    db: Session,
    doc_code: str,
    doc_no: int,
    company_code: str = "99",
    branch_code: str = "00",
) -> Dict[str, Any]:
    """Soft cancel ICM250C document (RETIT2, RETIM2, RETGT1, RETGMM) after GD2 stock check."""
    cmp = _s(company_code) or "99"
    brn = _s(branch_code) or "00"
    dcd = _s(doc_code) or "221"

    try:
        _, _, is_cancellable, lock_reason = _check_edit_cancel_lock(db, cmp, brn, dcd, doc_no)
        if not is_cancellable:
            raise HTTPException(status_code=400, detail=lock_reason or "ไม่สามารถยกเลิกเอกสารนี้ได้")

        _revert_icm250_effects(db, cmp, brn, dcd, doc_no)
        db.commit()
        return {
            "success": True,
            "message": f"ยกเลิกใบโอนออกสินค้าระหว่างสาขา เลขที่ {format_doc_no_6(doc_no)} เรียบร้อยแล้ว",
            "doc_no": doc_no,
            "doc_no_formatted": format_doc_no_6(doc_no),
        }
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"เกิดข้อผิดพลาดในการยกเลิกเอกสาร: {str(e)}")


def reprint_icm250_document(
    db: Session,
    doc_code: str,
    doc_no: int,
    company_code: str = "99",
    branch_code: str = "00",
) -> Dict[str, Any]:
    """Mark PRTIT2='Y' when printing/reprinting ICM112P."""
    cmp = _s(company_code) or "99"
    brn = _s(branch_code) or "00"
    dcd = _s(doc_code) or "221"
    try:
        res = db.execute(
            text('UPDATE iszdta."BIKIT2" SET "PRTIT2"=\'Y\' WHERE TRIM("CMPIT2")=:c AND TRIM("BRNIT2")=:b AND TRIM("DCDIT2")=:d AND "DNOIT2"=:n AND TRIM("FOMIT2")=\'2\''),
            {"c": cmp, "b": brn, "d": dcd, "n": doc_no},
        )
        if res.rowcount == 0:
            raise HTTPException(status_code=404, detail="ไม่พบเอกสารที่ต้องการอัปเดตสถานะการพิมพ์")
        db.commit()
        return {"success": True, "is_printed": True}
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"เกิดข้อผิดพลาดในการบันทึกสถานะการพิมพ์: {str(e)}")
