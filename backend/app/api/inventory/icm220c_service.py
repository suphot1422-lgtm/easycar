"""
ICM220C Service Engine — บันทึก/แก้ไข โอนรถออกจากอู่ต่อเติม (Transfer Out from Workshop)
Blueprint: IBM AS/400 ISZLIB/INVSRC (ICM220C, ICM220S + paired ICM230/ICM250/ICM210, ICM113/ICM113P)
Database: PostgreSQL schema iszdta ONLY (BIKIT2, BIKIM1, BIKIM2, BIKNB1, BIKOM3, GSKGT1, GSKGMM;
          BIKSTY, BIKPM1, BIKCDE, BIKSBN, GSKAC1 READ-ONLY)
"""
import datetime
from decimal import Decimal, ROUND_HALF_UP
from typing import Any, Dict, List, Optional, Tuple
from fastapi import HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.orm import Session


class Icm220ItemLine(BaseModel):
    frame_no: str
    engine_no: Optional[str] = ""
    item_code: Optional[str] = ""
    item_name: Optional[str] = ""
    color_code: Optional[str] = ""
    from_whs: Optional[str] = ""
    to_whs: Optional[str] = ""
    qty: float = 1.0
    qty2: float = 0.0
    unit_cost: float = 0.0
    unit_cost2: float = 0.0
    transfer_amount: float = 0.0
    ref_doc: Optional[str] = ""
    ref_date: Optional[str] = ""
    remarks_1: Optional[str] = ""
    remarks_2: Optional[str] = ""
    description: Optional[str] = ""


class Icm220SaveRequest(BaseModel):
    company_code: str = "99"
    branch_code: str = "00"
    doc_code: str = "221"
    period: Optional[str] = ""
    doc_date: str
    from_whs: str = "W00"
    to_whs: str = "GD3"
    dest_whs: Optional[str] = ""
    transfer_amount: float = 0.0
    ref_doc: Optional[str] = ""
    ref_date: Optional[str] = ""
    remarks_1: Optional[str] = ""
    remarks_2: Optional[str] = ""
    description: Optional[str] = ""
    user_id: Optional[str] = "WEBUSER"
    items: List[Icm220ItemLine] = Field(default_factory=list)
    # Flat single-item fallback support
    frame_no: Optional[str] = None
    engine_no: Optional[str] = None
    item_code: Optional[str] = None
    color_code: Optional[str] = None
    qty: Optional[float] = 1.0
    unit_cost: Optional[float] = 0.0


def _r2(val: Any) -> float:
    return float(Decimal(str(val or 0.0)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))


def _fmt_ymd_to_dmy(val: Optional[Any]) -> str:
    if not val or int(val) == 0:
        return ""
    s = str(int(val)).zfill(6)
    if len(s) == 6:
        return f"{s[4:6]}/{s[2:4]}/{s[0:2]}"
    if len(s) == 8:
        return f"{s[6:8]}/{s[4:6]}/{s[2:4]}"
    return str(val)


def _fmt_dmy_num_to_dmy(val: Optional[Any]) -> str:
    """Format DDMMYY integer (like BIKCDE VA1CDE = 160626) to DD/MM/YY"""
    if not val or int(val) == 0:
        return ""
    s = str(int(val)).zfill(6)
    if len(s) == 6:
        return f"{s[0:2]}/{s[2:4]}/{s[4:6]}"
    return str(val)


def _parse_dmy_to_ymd_and_date(d_str: Optional[Any], label: str) -> Tuple[int, datetime.date]:
    if d_str is None or str(d_str).strip() == "":
        raise HTTPException(status_code=400, detail=f"กรุณาระบุ{label}ให้ถูกต้อง (วว/ดด/ปป)")
    clean = str(d_str).strip().replace("-", "/").replace(".", "/")
    parts = clean.split("/")
    if len(parts) == 3:
        try:
            dd = int(parts[0])
            mm = int(parts[1])
            yy_raw = int(parts[2])
        except ValueError:
            raise HTTPException(status_code=400, detail=f"รูปแบบ{label}ไม่ถูกต้อง (ต้องเป็น วว/ดด/ปป)")
        year = yy_raw if yy_raw >= 1900 else (2000 + yy_raw if yy_raw < 50 else 1900 + yy_raw)
        if year >= 2400:
            year -= 543
        try:
            dt = datetime.date(year, mm, dd)
        except ValueError:
            raise HTTPException(status_code=400, detail=f"{label}ไม่มีอยู่จริงในปฏิทิน")
        yy2 = dt.year % 100
        return int(f"{yy2:02d}{dt.month:02d}{dt.day:02d}"), dt
    if len(clean) == 6 and clean.isdigit():
        # Support YYMMDD or DDMMYY? Expect DDMMYY from 6-digit user input
        dd = int(clean[0:2])
        mm = int(clean[2:4])
        yy = int(clean[4:6])
        year = 2000 + yy if yy < 50 else 1900 + yy
        try:
            dt = datetime.date(year, mm, dd)
            return int(f"{yy:02d}{dt.month:02d}{dt.day:02d}"), dt
        except ValueError:
            pass
    raise HTTPException(status_code=400, detail=f"รูปแบบ{label}ไม่ถูกต้อง (ต้องเป็น วว/ดด/ปป)")


def _parse_optional_dmy_to_ymd(d_str: Optional[str]) -> int:
    if not d_str or not str(d_str).strip():
        return 0
    ymd, _ = _parse_dmy_to_ymd_and_date(d_str, "วันที่เอกสารอ้างอิง")
    return ymd


def _parse_va1cde_dmy_date(val: Any) -> Optional[datetime.date]:
    if not val or int(val) == 0:
        return None
    s = str(int(val)).zfill(6)
    dd, mm, yy = int(s[0:2]), int(s[2:4]), int(s[4:6])
    year = 2000 + yy if yy < 50 else 1900 + yy
    try:
        return datetime.date(year, mm, dd)
    except ValueError:
        return None


def _parse_ymd_to_date(val: Any) -> Optional[datetime.date]:
    if not val or int(val) == 0:
        return None
    s = str(int(val)).zfill(6)
    yy, mm, dd = int(s[0:2]), int(s[2:4]), int(s[4:6])
    year = 2000 + yy if yy < 50 else 1900 + yy
    try:
        return datetime.date(year, mm, dd)
    except ValueError:
        return None


def _get_lock_date(db: Session) -> Tuple[Optional[datetime.date], str]:
    da_val = db.execute(text("""
        SELECT "VA1CDE" FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'DA' AND TRIM("CNOCDE") = '211' LIMIT 1
    """)).scalar()
    return _parse_va1cde_dmy_date(da_val), _fmt_dmy_num_to_dmy(da_val)


ICM220_ISOLATION_CONDS = (
    'MOD(CAST(COALESCE(t."SEQIT2", 0) AS INTEGER), 10) = 0',
    'TRIM(COALESCE(t."DCDIT2", \'\')) IN (\'221\', \'222\')',
    'COALESCE(NULLIF(TRIM(t."FOMIT2"), \'\'), \'1\') = \'1\'',
    'TRIM(COALESCE(t."MOVIT2", \'\')) = \'01\'',
    'TRIM(COALESCE(t."FWHIT2", \'\')) NOT IN (\'GD1\', \'GD2\', \'GD3\')',
    'TRIM(COALESCE(t."TWHIT2", \'\')) NOT IN (\'GD1\', \'GD2\')',
    '(TRIM(COALESCE(t."TWHIT2", \'\')) = \'GD3\' OR (TRIM(COALESCE(t."ABBIT2", \'\')) != \'\' AND TRIM(COALESCE(t."TWHIT2", \'\')) IN (SELECT TRIM("CNOCDE") FROM iszdta."BIKCDE" WHERE "CIDCDE" = \'WH\' AND COALESCE(NULLIF(TRIM("STSCDE"), \'\'), \'A\') = \'A\')))',
)


def _ebcdic_order_sql(col_expr: str) -> str:
    return (
        f"(CASE WHEN TRIM({col_expr}) ~ '^[0-9]' THEN 2 ELSE 1 END), "
        f"(CASE WHEN TRIM({col_expr}) ~ '^[0-9]+$' THEN LPAD(TRIM({col_expr}), 10, '0') "
        f"ELSE TRIM({col_expr}) END)"
    )


def _split_acc(acc_7: str) -> Tuple[str, str, str, str]:
    s = (acc_7 or "").strip().ljust(7)
    return s[0:1], s[1:2], s[2:4], s[4:7]


def _whs_to_brn2(whs: str, fallback_brn: str = "00") -> str:
    w = (whs or "").strip()
    if len(w) >= 2 and w[-2:].isdigit():
        return w[-2:]
    return (fallback_brn or "00").strip()[:2].zfill(2)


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

    whs_rows = db.execute(text(f"""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name
        FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'WH' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
          AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') = 'A'
        ORDER BY {_ebcdic_order_sql('"CNOCDE"')} ASC
    """)).mappings().fetchall()
    warehouses = [dict(r) for r in whs_rows]

    workshop_warehouses = [{"code": "GD3", "name": "คลังระหว่างโอนอู่ต่อเติม"}]
    seen_whs = {"GD3", "GD1", "GD2"}
    for w in warehouses:
        if w["code"] not in seen_whs:
            workshop_warehouses.append(w)
            seen_whs.add(w["code"])

    colors = db.execute(text(f"""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name
        FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'IC' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
          AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') = 'A'
        ORDER BY {_ebcdic_order_sql('"CNOCDE"')} ASC
    """)).mappings().fetchall()

    doc_codes_raw = db.execute(text("""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name
        FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'DC' AND TRIM("CNOCDE") IN ('221', '222')
          AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') = 'A'
        ORDER BY TRIM("CNOCDE") ASC
    """)).mappings().fetchall()
    doc_codes = [
        {"code": r["code"], "name": "โอนสินค้าระหว่างคัสซี" if r["code"] == "222" else r["name"]}
        for r in doc_codes_raw
    ] or [
        {"code": "221", "name": "โอนสินค้าระหว่างคลัง"},
        {"code": "222", "name": "โอนสินค้าระหว่างคัสซี"},
    ]

    da_row = db.execute(text("""
        SELECT "VA1CDE" FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'DA' AND TRIM("CNOCDE") = '211'
        LIMIT 1
    """)).scalar()

    return {
        "companies": [dict(r) for r in companies],
        "branches": branches,
        "warehouses": warehouses,
        "workshop_warehouses": workshop_warehouses,
        "colors": [dict(r) for r in colors],
        "doc_codes": doc_codes,
        "lock_date": _fmt_dmy_num_to_dmy(da_row),
    }


def preview_next_doc_no(
    db: Session, company_code: str, branch_code: str, doc_code: str, doc_date: Optional[str]
) -> Dict[str, Any]:
    cmp = (company_code or "99").strip()[:2]
    brn = (branch_code or "00").strip()[:2]
    dcd = (doc_code or "221").strip()[:3]
    if doc_date and doc_date.strip():
        _, dt = _parse_dmy_to_ymd_and_date(doc_date, "วันที่เอกสาร")
    else:
        dt = datetime.date.today()
    yy = dt.year % 100
    mm = dt.month
    month_col = f"N{mm:02d}NB1"
    val = db.execute(text(f"""
        SELECT "{month_col}"
        FROM iszdta."BIKNB1"
        WHERE TRIM("CMPNB1") = :c AND TRIM("BRNNB1") = :b
          AND TRIM("DCDNB1") = :d AND "YARNB1" = :y
          AND COALESCE(NULLIF(TRIM("STSNB1"), ''), 'A') = 'A'
        LIMIT 1
    """), {"c": cmp, "b": brn, "d": dcd, "y": yy}).scalar()
    if val is None:
        return {"next_doc_no": "", "available": False, "period": f"{mm:02d}/{yy:02d}"}
    base_no = mm * 10000
    cur_int = int(val or 0)
    next_num = (cur_int + 1) if cur_int >= base_no else (base_no + 1)
    return {"next_doc_no": str(next_num).zfill(6), "available": True, "period": f"{mm:02d}/{yy:02d}"}


def lookup_chassis_stock(
    db: Session,
    company_code: str = "99",
    from_whs: Optional[str] = None,
    q: Optional[str] = None,
    limit: int = 150,
) -> Dict[str, Any]:
    cmp = (company_code or "99").strip()[:2]
    conds = [
        'TRIM(im1."CMPIM1") = :cmp',
        'COALESCE(NULLIF(TRIM(im1."STSIM1"), \'\'), \'A\') = \'A\'',
        '(COALESCE(im1."QT1IM1", 0) > 0 OR COALESCE(im1."QT2IM1", 0) > 0)',
        'COALESCE(TRIM(im1."RSSIM1"), \'\') != \'9\'',
        'TRIM(COALESCE(im1."SERIM1", \'\')) != \'\'',
    ]
    params: Dict[str, Any] = {"cmp": cmp, "limit": limit}
    if from_whs and from_whs.strip() and from_whs.strip() != "ALL":
        conds.append('TRIM(im1."WHSIM1") = :fwh')
        params["fwh"] = from_whs.strip()[:3]
    if q and q.strip():
        params["q"] = f"%{q.strip()}%"
        conds.append("""(
            TRIM(im1."SERIM1") ILIKE :q
            OR TRIM(COALESCE(sty."SNOSTY", '')) ILIKE :q
            OR TRIM(im1."ITNIM1") ILIKE :q
            OR TRIM(COALESCE(pm."TN1PM1", '')) ILIKE :q
            OR TRIM(COALESCE(sty."TATSTY", '')) ILIKE :q
        )""")
    where_sql = " AND ".join(conds)
    rows = db.execute(text(f"""
        SELECT
            TRIM(im1."CMPIM1") AS company_code,
            TRIM(im1."WHSIM1") AS warehouse,
            TRIM(im1."SERIM1") AS frame_no,
            TRIM(COALESCE(sty."SNOSTY", '')) AS engine_no,
            TRIM(im1."ITNIM1") AS item_code,
            TRIM(COALESCE(pm."TN1PM1", sty."TATSTY", '')) AS item_name,
            TRIM(COALESCE(pm."UT1PM1", 'คัน')) AS unit_name,
            TRIM(COALESCE(im1."COLIM1", '')) AS color_code,
            TRIM(COALESCE(ic."TNMCDE", '')) AS color_name,
            TRIM(COALESCE(im1."ITCIM1", pm."ITCPM1", '')) AS item_type,
            COALESCE(im1."QT1IM1", 0) AS qty,
            COALESCE(im1."QT2IM1", 0) AS qty2,
            COALESCE(im1."CT1IM1", 0) AS unit_cost,
            COALESCE(im1."CT2IM1", 0) AS unit_cost2,
            TRIM(COALESCE(im1."RSSIM1", '')) AS reserve_status,
            COALESCE(pt1."DNOPT1", 0) AS receipt_doc_no,
            COALESCE(pt1."DODPT1", 0) AS receipt_date
        FROM iszdta."BIKIM1" im1
        LEFT JOIN iszdta."BIKSTY" sty ON TRIM(im1."SERIM1") = TRIM(sty."SERSTY")
        LEFT JOIN iszdta."BIKPM1" pm ON TRIM(im1."ITNIM1") = TRIM(pm."ITNPM1")
        LEFT JOIN iszdta."BIKCDE" ic ON ic."CIDCDE" = 'IC' AND TRIM(ic."CNOCDE") = TRIM(COALESCE(im1."COLIM1", ''))
        LEFT JOIN LATERAL (
            SELECT "DNOPT1", "DODPT1"
            FROM iszdta."BIKPT1"
            WHERE TRIM("CMPPT1") = TRIM(im1."CMPIM1")
              AND TRIM("SERPT1") = TRIM(im1."SERIM1")
              AND COALESCE(NULLIF(TRIM("STSPT1"), ''), 'A') = 'A'
            ORDER BY "DODPT1" DESC, "DNOPT1" DESC
            LIMIT 1
        ) pt1 ON TRUE
        WHERE {where_sql}
        ORDER BY {_ebcdic_order_sql('im1."SERIM1"')}, im1."ITNIM1" ASC
        LIMIT :limit
    """), params).mappings().fetchall()
    items = []
    for r in rows:
        d = dict(r)
        d["qty"] = float(d["qty"])
        d["qty2"] = float(d["qty2"])
        d["unit_cost"] = float(d["unit_cost"])
        d["unit_cost2"] = float(d["unit_cost2"])
        rcpt_no = int(d.get("receipt_doc_no") or 0)
        d["receipt_doc_no_formatted"] = str(rcpt_no).zfill(6) if rcpt_no > 0 else ""
        rcpt_dt = int(d.get("receipt_date") or 0)
        d["receipt_date_formatted"] = _fmt_ymd_to_dmy(rcpt_dt) if rcpt_dt > 0 else ""
        items.append(d)
    return {"total": len(items), "items": items}


def _compute_doc_lock_state(
    db: Session, cmp: str, brn: str, dcd: str, dno: int
) -> Tuple[str, bool, bool, str]:
    if dcd not in ("221", "222"):
        return "I", False, False, "ไม่พบข้อมูลเอกสารในระบบ"

    rows = db.execute(text(f"""
        SELECT
            COALESCE(NULLIF(TRIM(t."STSIT2"), ''), 'A') AS sts,
            t."SEQIT2" AS seq,
            t."IDTIT2" AS idt,
            TRIM(COALESCE(t."SERIT2", '')) AS ser,
            TRIM(COALESCE(t."ITNIT2", '')) AS itn,
            TRIM(COALESCE(t."FWHIT2", '')) AS fwh,
            TRIM(COALESCE(t."TWHIT2", '')) AS twh,
            TRIM(COALESCE(t."FURIT2", '')) AS fur
        FROM iszdta."BIKIT2" t
        WHERE TRIM(t."CMPIT2") = :cmp AND TRIM(t."BRNIT2") = :brn
          AND TRIM(t."DCDIT2") = :dcd AND t."DNOIT2" = :dno
          AND {" AND ".join(ICM220_ISOLATION_CONDS)}
        ORDER BY t."SEQIT2" ASC
    """), {"cmp": cmp, "brn": brn, "dcd": dcd, "dno": dno}).mappings().fetchall()

    if not rows:
        return "I", False, False, "ไม่พบข้อมูลเอกสารในระบบ"

    statuses = {r["sts"] for r in rows}
    if "A" not in statuses:
        return "I", False, False, "เอกสารถูกยกเลิกแล้ว"

    active_rows = [r for r in rows if r["sts"] == "A"]
    lock_dt, lock_disp = _get_lock_date(db)
    orig_dt = _parse_ymd_to_date(active_rows[0]["idt"])
    if lock_dt and orig_dt and orig_dt < lock_dt:
        return (
            "A",
            False,
            False,
            f"เอกสารอยู่ในงวดที่ปิดรับข้อมูลแล้ว (ล็อกก่อนวันที่ {lock_disp})",
        )

    if any(r["fur"] == "Y" for r in rows if r["sts"] == "A"):
        return "A", False, False, "รับรถกลับจากอู่ต่อเติมแล้ว (ไม่สามารถแก้ไขหรือยกเลิกได้)"

    primary_rows = [r for r in rows if int(r["seq"] or 0) % 10 == 0 and r["sts"] == "A"]
    for pr in primary_rows:
        if not pr["ser"] or not pr["twh"]:
            continue
        cnt = db.execute(text("""
            SELECT COUNT(*) FROM iszdta."BIKIM1"
            WHERE TRIM("CMPIM1") = :cmp
              AND TRIM("SERIM1") = :ser
              AND TRIM("ITNIM1") = :itn
              AND TRIM("WHSIM1") = :twh
              AND COALESCE(NULLIF(TRIM("STSIM1"), ''), 'A') = 'A'
              AND (COALESCE("QT1IM1", 0) > 0 OR COALESCE("QT2IM1", 0) > 0)
        """), {"cmp": cmp, "ser": pr["ser"], "itn": pr["itn"], "twh": pr["twh"]}).scalar() or 0
        if cnt == 0:
            return (
                "A",
                False,
                False,
                "รถถูกโอนต่อหรือตัดจ่ายออกจากคลังปลายทางแล้ว (ไม่สามารถแก้ไขหรือยกเลิกได้)",
            )

    return "A", True, True, ""


def list_documents(
    db: Session,
    company_code: Optional[str] = None,
    branch_code: Optional[str] = None,
    doc_code: Optional[str] = "ALL",
    from_whs: Optional[str] = None,
    to_whs: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    status_filter: Optional[str] = "ALL",
    action_filter: Optional[str] = "ALL",
    q: Optional[str] = None,
    limit: int = 500,
    offset: int = 0,
) -> Dict[str, Any]:
    conds = list(ICM220_ISOLATION_CONDS)
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if company_code and company_code.strip() and company_code.strip() != "ALL":
        conds.append('TRIM(t."CMPIT2") = :cmp')
        params["cmp"] = company_code.strip()[:2]

    if branch_code and branch_code.strip() and branch_code.strip() != "ALL":
        conds.append('TRIM(t."BRNIT2") = :brn')
        params["brn"] = branch_code.strip()[:2]

    if doc_code and doc_code.strip() and doc_code.strip() != "ALL":
        conds.append('TRIM(t."DCDIT2") = :dcd')
        params["dcd"] = doc_code.strip()[:3]

    if from_whs and from_whs.strip() and from_whs.strip() != "ALL":
        conds.append('TRIM(t."FWHIT2") = :fwh')
        params["fwh"] = from_whs.strip()[:3]

    if to_whs and to_whs.strip() and to_whs.strip() != "ALL":
        conds.append('TRIM(t."TWHIT2") = :twh')
        params["twh"] = to_whs.strip()[:3]

    if date_from and date_from.strip():
        d_from, _ = _parse_dmy_to_ymd_and_date(date_from, "วันที่เริ่มต้น")
        conds.append('t."IDTIT2" >= :d_from')
        params["d_from"] = d_from

    if date_to and date_to.strip():
        d_to, _ = _parse_dmy_to_ymd_and_date(date_to, "วันที่สิ้นสุด")
        conds.append('t."IDTIT2" <= :d_to')
        params["d_to"] = d_to

    sts_expr = 'COALESCE(NULLIF(TRIM(t."STSIT2"), \'\'), \'A\')'
    having_sql = ""
    if status_filter and status_filter.strip() == "A":
        conds.append(f"{sts_expr} = 'A'")
    elif status_filter and status_filter.strip() == "I":
        having_sql = f"HAVING NOT BOOL_OR({sts_expr} = 'A')"

    if q and q.strip():
        params["q"] = f"%{q.strip()}%"
        conds.append("""(
            TRIM(t."SERIT2") ILIKE :q
            OR TRIM(COALESCE(sty."SNOSTY", '')) ILIKE :q
            OR TRIM(t."ITNIT2") ILIKE :q
            OR LPAD(CAST(CAST(t."DNOIT2" AS BIGINT) AS TEXT), 6, '0') ILIKE :q
            OR CAST(CAST(t."DNOIT2" AS BIGINT) AS TEXT) ILIKE :q
            OR TRIM(COALESCE(p."TN1PM1", '')) ILIKE :q
            OR TRIM(COALESCE(t."RDNIT2", '')) ILIKE :q
            OR TRIM(COALESCE(t."NA1IT2", '')) ILIKE :q
            OR TRIM(COALESCE(t."DESIT2", '')) ILIKE :q
        )""")

    where_sql = " AND ".join(conds)
    rows = db.execute(text(f"""
        SELECT
            CASE WHEN BOOL_OR({sts_expr} = 'A') THEN 'A' ELSE 'I' END AS status,
            TRIM(t."CMPIT2") AS company_code,
            TRIM(t."BRNIT2") AS branch_code,
            TRIM(t."DCDIT2") AS doc_code,
            CAST(t."DNOIT2" AS BIGINT) AS doc_no,
            COALESCE(MAX(CASE WHEN {sts_expr} = 'A' THEN t."IDTIT2" END), MAX(t."IDTIT2")) AS doc_date,
            COALESCE(MIN(CASE WHEN {sts_expr} = 'A' THEN TRIM(t."SERIT2") END), MIN(TRIM(t."SERIT2"))) AS frame_no,
            COALESCE(MIN(CASE WHEN {sts_expr} = 'A' THEN TRIM(COALESCE(sty."SNOSTY", '')) END), MIN(TRIM(COALESCE(sty."SNOSTY", '')))) AS engine_no,
            COALESCE(MIN(CASE WHEN {sts_expr} = 'A' THEN TRIM(t."ITNIT2") END), MIN(TRIM(t."ITNIT2"))) AS item_code,
            COALESCE(MIN(CASE WHEN {sts_expr} = 'A' THEN TRIM(COALESCE(p."TN1PM1", sty."TATSTY", '')) END), MIN(TRIM(COALESCE(p."TN1PM1", sty."TATSTY", '')))) AS item_name,
            COALESCE(MIN(CASE WHEN {sts_expr} = 'A' THEN TRIM(COALESCE(t."COLIT2", '')) END), MIN(TRIM(COALESCE(t."COLIT2", '')))) AS color_code,
            COALESCE(MIN(CASE WHEN {sts_expr} = 'A' THEN TRIM(COALESCE(ic."TNMCDE", '')) END), MIN(TRIM(COALESCE(ic."TNMCDE", '')))) AS color_name,
            COALESCE(MAX(CASE WHEN {sts_expr} = 'A' THEN TRIM(t."FWHIT2") END), MAX(TRIM(t."FWHIT2"))) AS from_whs,
            COALESCE(MAX(CASE WHEN {sts_expr} = 'A' THEN TRIM(COALESCE(wf."TNMCDE", t."FWHIT2")) END), MAX(TRIM(COALESCE(wf."TNMCDE", t."FWHIT2")))) AS from_whs_name,
            COALESCE(MAX(CASE WHEN {sts_expr} = 'A' THEN TRIM(t."TWHIT2") END), MAX(TRIM(t."TWHIT2"))) AS to_whs,
            COALESCE(MAX(CASE WHEN {sts_expr} = 'A' THEN COALESCE(NULLIF(TRIM(wt."TNMCDE"), ''), CASE WHEN TRIM(t."TWHIT2") = 'GD3' THEN 'คลังระหว่างโอนอู่ต่อเติม' ELSE TRIM(t."TWHIT2") END) END),
                MAX(COALESCE(NULLIF(TRIM(wt."TNMCDE"), ''), CASE WHEN TRIM(t."TWHIT2") = 'GD3' THEN 'คลังระหว่างโอนอู่ต่อเติม' ELSE TRIM(t."TWHIT2") END))
            ) AS to_whs_name,
            COALESCE(MAX(CASE WHEN {sts_expr} = 'A' THEN TRIM(COALESCE(t."ABBIT2", '')) END), MAX(TRIM(COALESCE(t."ABBIT2", '')))) AS dest_whs,
            COALESCE(MAX(CASE WHEN {sts_expr} = 'A' THEN TRIM(COALESCE(wd."TNMCDE", t."ABBIT2", '')) END), MAX(TRIM(COALESCE(wd."TNMCDE", t."ABBIT2", '')))) AS dest_whs_name,
            CASE WHEN BOOL_OR({sts_expr} = 'A')
                THEN MAX(CASE WHEN {sts_expr} = 'A' THEN TRIM(COALESCE(t."FURIT2", 'N')) ELSE '' END)
                ELSE MAX(TRIM(COALESCE(t."FURIT2", 'N')))
            END AS received_flag,
            COALESCE(MAX(CASE WHEN {sts_expr} = 'A' THEN TRIM(COALESCE(t."FOMIT2", '1')) END), MAX(TRIM(COALESCE(t."FOMIT2", '1')))) AS form_mode,
            COALESCE(MAX(CASE WHEN {sts_expr} = 'A' THEN TRIM(COALESCE(t."PRTIT2", 'N')) END), MAX(TRIM(COALESCE(t."PRTIT2", 'N')))) AS print_flag,
            CASE WHEN BOOL_OR({sts_expr} = 'A') THEN COUNT(*) FILTER (WHERE {sts_expr} = 'A') ELSE COUNT(*) END AS line_count,
            CASE WHEN BOOL_OR({sts_expr} = 'A') THEN SUM(CASE WHEN {sts_expr} = 'A' THEN COALESCE(t."QT1IT2", 0) ELSE 0 END) ELSE SUM(COALESCE(t."QT1IT2", 0)) END AS qty,
            CASE WHEN BOOL_OR({sts_expr} = 'A') THEN SUM(CASE WHEN {sts_expr} = 'A' THEN COALESCE(t."CT1IT2", 0) + COALESCE(t."CT2IT2", 0) ELSE 0 END) ELSE SUM(COALESCE(t."CT1IT2", 0) + COALESCE(t."CT2IT2", 0)) END AS total_amount,
            COALESCE(MAX(CASE WHEN {sts_expr} = 'A' THEN COALESCE(t."TRAIT2", 0) END), MAX(COALESCE(t."TRAIT2", 0))) AS transfer_amount,
            COALESCE(MAX(CASE WHEN {sts_expr} = 'A' THEN TRIM(COALESCE(t."RDNIT2", '')) END), MAX(TRIM(COALESCE(t."RDNIT2", '')))) AS ref_doc,
            COALESCE(MAX(CASE WHEN {sts_expr} = 'A' THEN COALESCE(t."RDTIT2", 0) END), MAX(COALESCE(t."RDTIT2", 0))) AS ref_date,
            COALESCE(MAX(CASE WHEN {sts_expr} = 'A' THEN TRIM(COALESCE(t."NA1IT2", '')) END), MAX(TRIM(COALESCE(t."NA1IT2", '')))) AS remarks_1,
            COALESCE(MAX(CASE WHEN {sts_expr} = 'A' THEN TRIM(COALESCE(t."NA2IT2", '')) END), MAX(TRIM(COALESCE(t."NA2IT2", '')))) AS remarks_2,
            COALESCE(MAX(CASE WHEN {sts_expr} = 'A' THEN TRIM(COALESCE(t."DESIT2", '')) END), MAX(TRIM(COALESCE(t."DESIT2", '')))) AS description,
            BOOL_AND(
                CASE WHEN {sts_expr} = 'A' THEN
                    EXISTS (
                        SELECT 1 FROM iszdta."BIKIM1" im1
                        WHERE TRIM(im1."CMPIM1") = TRIM(t."CMPIT2")
                          AND TRIM(im1."SERIM1") = TRIM(t."SERIT2")
                          AND TRIM(im1."ITNIM1") = TRIM(t."ITNIT2")
                          AND TRIM(im1."WHSIM1") = TRIM(t."TWHIT2")
                          AND COALESCE(NULLIF(TRIM(im1."STSIM1"), ''), 'A') = 'A'
                          AND (COALESCE(im1."QT1IM1", 0) > 0 OR COALESCE(im1."QT2IM1", 0) > 0)
                    )
                ELSE TRUE END
            ) AS all_in_dest_stock
        FROM iszdta."BIKIT2" t
        LEFT JOIN iszdta."BIKSTY" sty ON TRIM(t."SERIT2") = TRIM(sty."SERSTY")
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(t."ITNIT2") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKCDE" ic ON ic."CIDCDE" = 'IC' AND TRIM(ic."CNOCDE") = TRIM(COALESCE(t."COLIT2", ''))
        LEFT JOIN iszdta."BIKCDE" wf ON wf."CIDCDE" = 'WH' AND TRIM(wf."CNOCDE") = TRIM(t."FWHIT2")
        LEFT JOIN iszdta."BIKCDE" wt ON wt."CIDCDE" = 'WH' AND TRIM(wt."CNOCDE") = TRIM(t."TWHIT2")
        LEFT JOIN iszdta."BIKCDE" wd ON wd."CIDCDE" = 'WH' AND TRIM(wd."CNOCDE") = TRIM(COALESCE(t."ABBIT2", ''))
        WHERE {where_sql}
        GROUP BY TRIM(t."CMPIT2"), TRIM(t."BRNIT2"), TRIM(t."DCDIT2"), CAST(t."DNOIT2" AS BIGINT)
        {having_sql}
        ORDER BY MAX(t."IDTIT2") DESC, CAST(t."DNOIT2" AS BIGINT) DESC
        LIMIT :limit OFFSET :offset
    """), params).mappings().fetchall()

    lock_dt, lock_disp = _get_lock_date(db)
    items: List[Dict[str, Any]] = []
    total_qty = 0.0
    total_amount = 0.0
    total_transfer = 0.0

    for r in rows:
        item = dict(r)
        sts = item["status"] or "A"
        fur = (item.get("received_flag") or "N").strip()
        in_dest = bool(item.pop("all_in_dest_stock", False))
        orig_dt = _parse_ymd_to_date(item.get("doc_date"))
        is_closed_period = bool(lock_dt and orig_dt and orig_dt < lock_dt)
        is_editable = sts == "A" and not is_closed_period and fur != "Y" and in_dest
        is_cancellable = is_editable
        lock_reason = ""
        if sts != "A":
            lock_reason = "เอกสารถูกยกเลิกแล้ว"
        elif is_closed_period:
            lock_reason = f"เอกสารอยู่ในงวดที่ปิดรับข้อมูลแล้ว (ล็อกก่อนวันที่ {lock_disp})"
        elif fur == "Y":
            lock_reason = "รับรถกลับจากอู่ต่อเติมแล้ว"
        elif not in_dest:
            lock_reason = "รถถูกโอนต่อหรือตัดจ่ายออกจากคลังปลายทางแล้ว"

        if action_filter == "EDITABLE" and not is_editable:
            continue
        if action_filter == "LOCKED" and is_editable:
            continue

        item["doc_no"] = int(item["doc_no"] or 0)
        item["doc_no_formatted"] = str(item["doc_no"]).zfill(6)
        item["doc_date"] = int(item["doc_date"] or 0)
        item["doc_date_formatted"] = _fmt_ymd_to_dmy(item["doc_date"])
        item["ref_date_formatted"] = _fmt_ymd_to_dmy(item["ref_date"])
        item["qty"] = float(item["qty"] or 0)
        item["unit_cost"] = _r2(item["total_amount"])
        item["total_amount"] = _r2(item["total_amount"])
        item["transfer_amount"] = _r2(item["transfer_amount"])
        item["line_count"] = int(item["line_count"] or 1)
        item["is_editable"] = is_editable
        item["is_cancellable"] = is_cancellable
        item["lock_reason"] = lock_reason
        item["is_printed"] = (item.get("print_flag") or "N").strip() == "Y"

        if sts == "A":
            total_qty += item["qty"]
            total_amount += item["total_amount"]
            total_transfer += item["transfer_amount"]
        items.append(item)

    return {
        "total": len(items),
        "total_qty": total_qty,
        "total_amount": _r2(total_amount),
        "total_transfer_amount": _r2(total_transfer),
        "items": items,
    }


def get_document_detail(
    db: Session, doc_code: str, doc_no: int, company: str = "99", branch: str = "00"
) -> Dict[str, Any]:
    cmp = (company or "99").strip()[:2]
    brn = (branch or "00").strip()[:2]
    dcd = (doc_code or "221").strip()[:3]

    rows = db.execute(text(f"""
        SELECT
            COALESCE(NULLIF(TRIM(t."STSIT2"), ''), 'A') AS status,
            TRIM(t."CMPIT2") AS company_code,
            TRIM(t."BRNIT2") AS branch_code,
            TRIM(t."DCDIT2") AS doc_code,
            CAST(t."DNOIT2" AS BIGINT) AS doc_no,
            CAST(t."SEQIT2" AS INTEGER) AS seq_no,
            t."IDTIT2" AS doc_date,
            TRIM(t."MOVIT2") AS move_code,
            TRIM(t."SERIT2") AS frame_no,
            TRIM(COALESCE(sty."SNOSTY", '')) AS engine_no,
            TRIM(t."ITNIT2") AS item_code,
            TRIM(COALESCE(p."TN1PM1", sty."TATSTY", '')) AS item_name,
            TRIM(COALESCE(p."UT1PM1", 'คัน')) AS unit_name,
            TRIM(COALESCE(p."ITCPM1", '')) AS item_type,
            TRIM(COALESCE(t."COLIT2", '')) AS color_code,
            TRIM(COALESCE(ic."TNMCDE", '')) AS color_name,
            TRIM(t."FWHIT2") AS from_whs,
            TRIM(COALESCE(wf."TNMCDE", t."FWHIT2")) AS from_whs_name,
            TRIM(t."TWHIT2") AS to_whs,
            COALESCE(NULLIF(TRIM(wt."TNMCDE"), ''),
                CASE WHEN TRIM(t."TWHIT2") = 'GD3' THEN 'คลังระหว่างโอนอู่ต่อเติม' ELSE TRIM(t."TWHIT2") END
            ) AS to_whs_name,
            TRIM(COALESCE(t."ABBIT2", '')) AS dest_whs,
            TRIM(COALESCE(wd."TNMCDE", t."ABBIT2", '')) AS dest_whs_name,
            TRIM(COALESCE(t."FURIT2", 'N')) AS received_flag,
            TRIM(COALESCE(t."FOMIT2", '1')) AS form_mode,
            TRIM(COALESCE(t."PRTIT2", 'N')) AS print_flag,
            COALESCE(t."QT1IT2", 0) AS qty,
            COALESCE(t."QT2IT2", 0) AS qty2,
            COALESCE(t."CT1IT2", 0) AS unit_cost,
            COALESCE(t."CT2IT2", 0) AS unit_cost2,
            (COALESCE(t."CT1IT2", 0) + COALESCE(t."CT2IT2", 0)) AS total_amount,
            COALESCE(t."TRAIT2", 0) AS transfer_amount,
            TRIM(COALESCE(t."RDNIT2", '')) AS ref_doc,
            COALESCE(t."RDTIT2", 0) AS ref_date,
            TRIM(COALESCE(t."NA1IT2", '')) AS remarks_1,
            TRIM(COALESCE(t."NA2IT2", '')) AS remarks_2,
            TRIM(COALESCE(t."DESIT2", '')) AS description
        FROM iszdta."BIKIT2" t
        LEFT JOIN iszdta."BIKSTY" sty ON TRIM(t."SERIT2") = TRIM(sty."SERSTY")
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(t."ITNIT2") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKCDE" ic ON ic."CIDCDE" = 'IC' AND TRIM(ic."CNOCDE") = TRIM(COALESCE(t."COLIT2", ''))
        LEFT JOIN iszdta."BIKCDE" wf ON wf."CIDCDE" = 'WH' AND TRIM(wf."CNOCDE") = TRIM(t."FWHIT2")
        LEFT JOIN iszdta."BIKCDE" wt ON wt."CIDCDE" = 'WH' AND TRIM(wt."CNOCDE") = TRIM(t."TWHIT2")
        LEFT JOIN iszdta."BIKCDE" wd ON wd."CIDCDE" = 'WH' AND TRIM(wd."CNOCDE") = TRIM(COALESCE(t."ABBIT2", ''))
        WHERE TRIM(t."CMPIT2") = :cmp AND TRIM(t."BRNIT2") = :brn
          AND TRIM(t."DCDIT2") = :dcd AND t."DNOIT2" = :dno
          AND {" AND ".join(ICM220_ISOLATION_CONDS)}
        ORDER BY t."SEQIT2" ASC
    """), {"cmp": cmp, "brn": brn, "dcd": dcd, "dno": doc_no}).mappings().fetchall()

    if not rows:
        raise HTTPException(status_code=404, detail="ไม่พบข้อมูลเอกสารใบโอนรถออกจากอู่ต่อเติม")

    sts, can_edit, can_cancel, lock_reason = _compute_doc_lock_state(db, cmp, brn, dcd, doc_no)

    if sts == "A":
        active_rows = [r for r in rows if r["status"] == "A"]
        if active_rows:
            rows = active_rows

    items: List[Dict[str, Any]] = []
    total_qty = 0.0
    total_amount = 0.0
    total_transfer = 0.0
    first = dict(rows[0])

    for r in rows:
        d = dict(r)
        d["doc_date_formatted"] = _fmt_ymd_to_dmy(d["doc_date"])
        d["ref_date_formatted"] = _fmt_ymd_to_dmy(d["ref_date"])
        d["qty"] = float(d["qty"] or 0)
        d["qty2"] = float(d["qty2"] or 0)
        d["unit_cost"] = _r2(d["unit_cost"])
        d["unit_cost2"] = _r2(d["unit_cost2"])
        d["total_amount"] = _r2(d["total_amount"])
        d["transfer_amount"] = _r2(d["transfer_amount"])
        total_qty += d["qty"]
        total_amount += d["total_amount"]
        total_transfer = max(total_transfer, d["transfer_amount"])
        items.append(d)

    doc_dt_num = int(first["doc_date"] or 0)
    doc_dt_str = str(doc_dt_num).zfill(6)
    yy = int(doc_dt_str[0:2]) if doc_dt_num else 0
    mm = int(doc_dt_str[2:4]) if doc_dt_num else 0

    gl_rows = db.execute(text("""
        SELECT
            CAST(g."SEQGT1" AS INTEGER) AS seq_no,
            COALESCE(NULLIF(TRIM(g."STSGT1"), ''), 'A') AS status,
            TRIM(COALESCE(g."PFXGT1", '')) AS prefix_code,
            TRIM(COALESCE(g."AGPGT1", '')) || '-' || TRIM(COALESCE(g."ASGGT1", '')) || '-' ||
            LPAD(TRIM(COALESCE(g."ATPGT1", '00')), 2, '0') || '-' ||
            LPAD(TRIM(COALESCE(g."ARNGT1", '00')), 2, '0') AS account_code,
            COALESCE(NULLIF(TRIM(ac."TNMAC1"), ''), TRIM(COALESCE(g."NARGT1", '')), '-') AS account_name,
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
          AND TRIM(g."DCDGT1") = '422' AND g."DNOGT1" = :dno
          AND g."YARGT1" = :yar AND g."PRDGT1" = :prd
        ORDER BY g."SEQGT1" ASC
    """), {"cmp": cmp, "brn": brn, "dno": doc_no, "yar": yy, "prd": mm}).mappings().fetchall()

    gl_entries = []
    seen_gl = set()
    for gr in gl_rows:
        key = (gr["seq_no"], gr["account_code"], gr["dcr"])
        if key in seen_gl:
            continue
        seen_gl.add(key)
        raw_pfx = (gr["prefix_code"] or "").strip()
        pfx_fmt = f"{raw_pfx[:2]}-{raw_pfx[2:]}" if len(raw_pfx) >= 4 and "-" not in raw_pfx else (raw_pfx or f"{brn}-01")
        amt = _r2(gr["amount"])
        dcr_val = (gr["dcr"] or "D").strip().upper()
        gl_entries.append({
            "seq_no": int(gr["seq_no"] or 0),
            "status": gr["status"],
            "prefix_code": pfx_fmt,
            "account_code": gr["account_code"],
            "account_name": gr["account_name"] or "-",
            "dcr": dcr_val,
            "amount": amt,
            "debit": amt if dcr_val == "D" else 0.0,
            "credit": amt if dcr_val == "C" else 0.0,
            "narration": gr["narration"],
        })

    doc_dmy = _fmt_ymd_to_dmy(doc_dt_num)
    header = {
        "status": sts,
        "company_code": first["company_code"],
        "branch_code": first["branch_code"],
        "doc_code": first["doc_code"],
        "doc_no": int(first["doc_no"]),
        "doc_no_formatted": str(int(first["doc_no"])).zfill(6),
        "doc_date": doc_dt_num,
        "doc_date_formatted": doc_dmy,
        "period": f"{mm:02d}/{yy:02d}" if mm and yy else "",
        "from_whs": first["from_whs"],
        "from_whs_name": first["from_whs_name"],
        "to_whs": first["to_whs"],
        "to_whs_name": first["to_whs_name"],
        "dest_whs": first["dest_whs"],
        "dest_whs_name": first["dest_whs_name"],
        "transfer_amount": _r2(first["transfer_amount"]),
        "ref_doc": first["ref_doc"],
        "ref_date_formatted": _fmt_ymd_to_dmy(first["ref_date"]),
        "remarks_1": first["remarks_1"],
        "remarks_2": first["remarks_2"],
        "description": first["description"],
        "is_printed": (first.get("print_flag") or "N").strip() == "Y",
        "can_edit": can_edit,
        "can_cancel": can_cancel,
        "lock_reason": lock_reason,
    }

    return {
        **header,
        "header": header,
        "total_qty": total_qty,
        "total_amount": _r2(total_amount),
        "total_transfer_amount": _r2(total_transfer),
        "items": items,
        "gl_entries": gl_entries,
    }


def mark_printed(
    db: Session, doc_code: str, doc_no: int, company: str = "99", branch: str = "00"
) -> Dict[str, Any]:
    cmp = (company or "99").strip()[:2]
    brn = (branch or "00").strip()[:2]
    dcd = (doc_code or "221").strip()[:3]
    exists = db.execute(text(f"""
        SELECT 1 FROM iszdta."BIKIT2" t
        WHERE TRIM(t."CMPIT2") = :cmp AND TRIM(t."BRNIT2") = :brn
          AND TRIM(t."DCDIT2") = :dcd AND t."DNOIT2" = :dno
          AND {" AND ".join(ICM220_ISOLATION_CONDS)}
        LIMIT 1
    """), {"cmp": cmp, "brn": brn, "dcd": dcd, "dno": doc_no}).scalar()
    if not exists:
        raise HTTPException(status_code=404, detail="ไม่พบเอกสารที่ต้องการปรับสถานะการพิมพ์")
    db.execute(text("""
        UPDATE iszdta."BIKIT2"
        SET "PRTIT2" = 'Y'
        WHERE TRIM("CMPIT2") = :cmp AND TRIM("BRNIT2") = :brn
          AND TRIM("DCDIT2") = :dcd AND "DNOIT2" = :dno
          AND COALESCE(NULLIF(TRIM("FOMIT2"), ''), '1') = '1'
    """), {"cmp": cmp, "brn": brn, "dcd": dcd, "dno": doc_no})
    db.commit()
    return {"success": True, "is_printed": True}


def _validate_header_and_period(db: Session, req: Icm220SaveRequest) -> Dict[str, Any]:
    cmp = (req.company_code or "99").strip()[:2]
    brn = (req.branch_code or "00").strip()[:2]
    dcd = (req.doc_code or "221").strip()[:3]
    fwh = (req.from_whs or "").strip()[:3]
    twh = (req.to_whs or "GD3").strip()[:3]
    dest_whs = (req.dest_whs or "").strip()[:3]
    uid = (req.user_id or "WEBUSER").strip()[:10]

    if dcd not in ("221", "222"):
        raise HTTPException(status_code=400, detail="ประเภทเอกสารไม่ถูกต้อง (ต้องเป็น 221 หรือ 222)")

    doc_ymd, doc_dt = _parse_dmy_to_ymd_and_date(req.doc_date, "วันที่เอกสาร")
    yy2 = doc_dt.year % 100
    mm = doc_dt.month

    if req.period and req.period.strip():
        p_parts = req.period.strip().split("/")
        if len(p_parts) != 2 or not p_parts[0].isdigit() or not p_parts[1].isdigit():
            raise HTTPException(status_code=400, detail="รูปแบบงวดบัญชีไม่ถูกต้อง (ต้องเป็น ดด/ปป)")
        p_mm, p_yy = int(p_parts[0]), int(p_parts[1]) % 100
        if p_mm < 1 or p_mm > 12:
            raise HTTPException(status_code=400, detail="กรุณาระบุเดือนงวดบัญชีระหว่าง 01–12")
        if p_mm != mm or p_yy != yy2:
            raise HTTPException(
                status_code=400,
                detail=f"วันที่เอกสาร ({_fmt_ymd_to_dmy(doc_ymd)}) ไม่อยู่ในงวดบัญชีที่เลือก ({req.period.strip()})",
            )

    cmp_ok = db.execute(text("""
        SELECT COUNT(*) FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'CM' AND TRIM("CNOCDE") = :c
          AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') = 'A'
    """), {"c": cmp}).scalar() or 0
    if not cmp_ok:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสบริษัท {cmp} ในระบบ")

    brn_ok = db.execute(text("""
        SELECT COUNT(*) FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'BN' AND TRIM("CNOCDE") = :cb
          AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') = 'A'
    """), {"cb": f"{cmp}{brn}"}).scalar() or 0
    if not brn_ok:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสสาขา {brn} ของบริษัท {cmp} ในระบบ")

    sbn_brn = db.execute(text("""
        SELECT TRIM(COALESCE("BRNSBN", '')) FROM iszdta."BIKSBN"
        WHERE TRIM("USRSBN") = :u LIMIT 1
    """), {"u": uid}).scalar()
    if sbn_brn and sbn_brn != brn:
        raise HTTPException(status_code=400, detail=f"ผู้ใช้งานไม่มีสิทธิ์ทำรายการในสาขา {brn}")

    da_val = db.execute(text("""
        SELECT "VA1CDE" FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'DA' AND TRIM("CNOCDE") = '211' LIMIT 1
    """)).scalar()
    lock_dt = _parse_va1cde_dmy_date(da_val)
    if lock_dt and doc_dt < lock_dt:
        raise HTTPException(
            status_code=400,
            detail=f"วันที่เอกสาร ({_fmt_ymd_to_dmy(doc_ymd)}) อยู่ในงวดที่ปิดรับข้อมูลแล้ว (ล็อกก่อนวันที่ {_fmt_dmy_num_to_dmy(da_val)})",
        )

    if not fwh:
        raise HTTPException(status_code=400, detail="กรุณาระบุคลังต้นทาง")
    fwh_ok = db.execute(text("""
        SELECT COUNT(*) FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'WH' AND TRIM("CNOCDE") = :w
          AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') = 'A'
    """), {"w": fwh}).scalar() or 0
    if not fwh_ok:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสคลังต้นทาง {fwh} ในระบบ")

    if not twh:
        twh = "GD3"
    if twh in ("GD1", "GD2"):
        raise HTTPException(status_code=400, detail=f"คลัง {twh} ไม่ใช่คลังอู่ต่อเติม")
    if twh != "GD3":
        twh_ok = db.execute(text("""
            SELECT COUNT(*) FROM iszdta."BIKCDE"
            WHERE "CIDCDE" = 'WH' AND TRIM("CNOCDE") = :w
              AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') = 'A'
        """), {"w": twh}).scalar() or 0
        if not twh_ok:
            raise HTTPException(status_code=400, detail=f"ไม่พบรหัสคลังระหว่างโอนอู่ต่อเติม {twh} ในระบบ")

    if twh == fwh:
        raise HTTPException(status_code=400, detail="คลังระหว่างโอนอู่ต่อเติมต้องไม่ซ้ำกับคลังต้นทาง")

    if not dest_whs:
        raise HTTPException(status_code=400, detail="กรุณาระบุคลังสาขาปลายทาง")
    dest_ok = db.execute(text("""
        SELECT COUNT(*) FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'WH' AND TRIM("CNOCDE") = :w
          AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') = 'A'
    """), {"w": dest_whs}).scalar() or 0
    if not dest_ok:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสคลังสาขาปลายทาง {dest_whs} ในระบบ")
    if dest_whs == fwh:
        raise HTTPException(status_code=400, detail="คลังสาขาปลายทางต้องไม่ซ้ำกับคลังต้นทาง")

    ref_ymd = _parse_optional_dmy_to_ymd(req.ref_date)

    return {
        "cmp": cmp,
        "brn": brn,
        "dcd": dcd,
        "fwh": fwh,
        "twh": twh,
        "dest_whs": dest_whs,
        "uid": uid,
        "doc_ymd": doc_ymd,
        "doc_dt": doc_dt,
        "yy": yy2,
        "mm": mm,
        "ref_ymd": ref_ymd,
    }


def _normalize_input_lines(req: Icm220SaveRequest) -> List[Icm220ItemLine]:
    if req.items:
        return [ln for ln in req.items if (ln.frame_no or "").strip()]
    if req.frame_no and req.frame_no.strip():
        return [
            Icm220ItemLine(
                frame_no=req.frame_no.strip(),
                engine_no=req.engine_no or "",
                item_code=req.item_code or "",
                color_code=req.color_code or "",
                from_whs=req.from_whs,
                to_whs=req.to_whs,
                qty=req.qty or 1.0,
                unit_cost=req.unit_cost or 0.0,
                transfer_amount=req.transfer_amount,
                ref_doc=req.ref_doc or "",
                ref_date=req.ref_date or "",
                remarks_1=req.remarks_1 or "",
                remarks_2=req.remarks_2 or "",
                description=req.description or "",
            )
        ]
    return []


def _validate_and_resolve_lines(
    db: Session, hdr: Dict[str, Any], raw_lines: List[Icm220ItemLine]
) -> List[Dict[str, Any]]:
    if not raw_lines:
        raise HTTPException(status_code=400, detail="กรุณาระบุรายการรถที่จะโอนอย่างน้อย 1 รายการ")

    cmp = hdr["cmp"]
    fwh = hdr["fwh"]
    twh = hdr["twh"]
    resolved: List[Dict[str, Any]] = []
    seen_keys = set()

    for idx, ln in enumerate(raw_lines, start=1):
        ser = (ln.frame_no or "").strip().upper()[:20]
        if not ser:
            raise HTTPException(status_code=400, detail=f"แถวที่ {idx}: กรุณาระบุเลขตัวถัง / คัสซี")

        sty = db.execute(text("""
            SELECT TRIM("SERSTY") AS ser, TRIM(COALESCE("SNOSTY", '')) AS sno,
                   TRIM(COALESCE("TATSTY", '')) AS tat
            FROM iszdta."BIKSTY"
            WHERE TRIM("SERSTY") = :ser
            LIMIT 1
        """), {"ser": ser}).mappings().first()

        input_eng = (ln.engine_no or "").strip().upper()
        if sty:
            db_sno = (sty["sno"] or "").strip().upper()
            if input_eng and db_sno and input_eng != db_sno:
                raise HTTPException(
                    status_code=400,
                    detail=f"แถวที่ {idx}: เลขเครื่องยนต์ของรถ {ser} ไม่ตรงกับทะเบียนรถ ({sty['sno']})",
                )
            resolved_engine_no = sty["sno"]
        else:
            resolved_engine_no = input_eng

        col_input = (ln.color_code or "").strip().upper()[:4]
        if col_input:
            col_ok = db.execute(text("""
                SELECT COUNT(*) FROM iszdta."BIKCDE"
                WHERE "CIDCDE" = 'IC' AND TRIM("CNOCDE") = :c
                  AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') = 'A'
            """), {"c": col_input}).scalar() or 0
            if not col_ok:
                raise HTTPException(status_code=400, detail=f"แถวที่ {idx}: ไม่พบรหัสสี {col_input} ในระบบ")

        itn_input = (ln.item_code or "").strip()[:20]
        stock_cond = [
            'TRIM("CMPIM1") = :cmp',
            'TRIM("SERIM1") = :ser',
            'TRIM("WHSIM1") = :fwh',
            'COALESCE(NULLIF(TRIM("STSIM1"), \'\'), \'A\') = \'A\'',
            '(COALESCE("QT1IM1", 0) > 0 OR COALESCE("QT2IM1", 0) > 0)',
        ]
        stock_params: Dict[str, Any] = {"cmp": cmp, "ser": ser, "fwh": fwh}
        if itn_input:
            stock_cond.append('TRIM("ITNIM1") = :itn')
            stock_params["itn"] = itn_input
        if col_input:
            stock_cond.append('TRIM(COALESCE("COLIM1", \'\')) = :col')
            stock_params["col"] = col_input

        im1_rows = db.execute(text(f"""
            SELECT
                TRIM("ITNIM1") AS itn,
                TRIM(COALESCE("COLIM1", '')) AS col,
                TRIM("SERIM1") AS ser,
                COALESCE("QT1IM1", 0) AS qt1,
                COALESCE("QT2IM1", 0) AS qt2,
                COALESCE("CT1IM1", 0) AS ct1,
                COALESCE("CT2IM1", 0) AS ct2,
                TRIM(COALESCE("ITCIM1", '')) AS itc,
                TRIM(COALESCE("BRDIM1", '')) AS brd,
                TRIM(COALESCE("SRSIM1", '')) AS srs,
                TRIM(COALESCE("RSSIM1", '')) AS rss
            FROM iszdta."BIKIM1"
            WHERE {" AND ".join(stock_cond)}
            ORDER BY "ITNIM1" ASC
        """), stock_params).mappings().fetchall()

        if not im1_rows:
            raise HTTPException(
                status_code=400,
                detail=f"แถวที่ {idx}: ไม่พบสต็อกคงเหลือของเลขตัวถัง {ser} ในคลัง {fwh}",
            )

        for im1 in im1_rows:
            if (im1["rss"] or "") == "9":
                raise HTTPException(
                    status_code=400,
                    detail=f"แถวที่ {idx}: รถเลขตัวถัง {ser} ถูกล็อกสถานะจำหน่ายแล้ว ไม่สามารถโอนได้",
                )
            key = (ser, im1["itn"], im1["col"])
            if key in seen_keys:
                raise HTTPException(
                    status_code=400,
                    detail=f"พบรายการเลขตัวถัง {ser} ({im1['itn']}) ซ้ำกันในเอกสารเดียวกัน",
                )
            seen_keys.add(key)

            pm = db.execute(text("""
                SELECT TRIM(COALESCE("ITCPM1", '')) AS itc,
                       TRIM(COALESCE("BRDPM1", '')) AS brd,
                       TRIM(COALESCE("SRSPM1", '')) AS srs,
                       TRIM(COALESCE("TN1PM1", '')) AS name
                FROM iszdta."BIKPM1"
                WHERE TRIM("ITNPM1") = :itn LIMIT 1
            """), {"itn": im1["itn"]}).mappings().first()
            itc = (pm["itc"] if pm and pm["itc"] else im1["itc"]) or ""
            brd = (pm["brd"] if pm and pm["brd"] else im1["brd"]) or ""
            srs = (pm["srs"] if pm and pm["srs"] else im1["srs"]) or ""

            resolved.append({
                "ser": ser,
                "engine_no": resolved_engine_no,
                "itn": im1["itn"],
                "item_name": (pm["name"] if pm else (sty["tat"] if sty else "")) or "",
                "col": im1["col"] or col_input,
                "qt1": float(im1["qt1"] or 0),
                "qt2": float(im1["qt2"] or 0),
                "ct1": _r2(im1["ct1"]),
                "ct2": _r2(im1["ct2"]),
                "itc": itc,
                "brd": brd,
                "srs": srs,
                "fwh": fwh,
                "twh": twh,
                "transfer_amount": _r2(ln.transfer_amount),
                "ref_doc": (ln.ref_doc or "").strip()[:15],
                "ref_ymd": _parse_optional_dmy_to_ymd(ln.ref_date),
                "remarks_1": (ln.remarks_1 or "").strip()[:30],
                "remarks_2": (ln.remarks_2 or "").strip()[:30],
                "description": (ln.description or "").strip()[:30],
            })

    return resolved


def _upsert_bikim1_add(
    db: Session,
    cmp: str,
    itn: str,
    col: str,
    ser: str,
    whs: str,
    qt1: float,
    qt2: float,
    ct1: float,
    ct2: float,
    itc: str,
    brd: str,
    srs: str,
    cdt_ymd: int,
) -> None:
    existing = db.execute(text("""
        SELECT COALESCE("QT1IM1", 0) AS qt1, COALESCE("QT2IM1", 0) AS qt2,
               COALESCE("CT1IM1", 0) AS ct1, COALESCE("CT2IM1", 0) AS ct2
        FROM iszdta."BIKIM1"
        WHERE TRIM("CMPIM1") = :cmp AND TRIM("ITNIM1") = :itn
          AND TRIM(COALESCE("COLIM1", '')) = :col AND TRIM("SERIM1") = :ser
          AND TRIM("WHSIM1") = :whs
        LIMIT 1
    """), {"cmp": cmp, "itn": itn, "col": col, "ser": ser, "whs": whs}).mappings().first()

    if existing:
        nqt1 = float(existing["qt1"]) + qt1
        nqt2 = float(existing["qt2"]) + qt2
        nct1 = _r2(float(existing["ct1"]) + ct1)
        nct2 = _r2(float(existing["ct2"]) + ct2)
        db.execute(text("""
            UPDATE iszdta."BIKIM1"
            SET "STSIM1" = 'A',
                "QT1IM1" = :qt1, "QT2IM1" = :qt2, "CT1IM1" = :ct1, "CT2IM1" = :ct2,
                "AQ1IM1" = :qt1, "AQ2IM1" = :qt2, "AC1IM1" = :ct1, "AC2IM1" = :ct2,
                "ITCIM1" = :itc, "BRDIM1" = :brd, "SRSIM1" = :srs,
                "CDTIM1" = :cdt, "RSSIM1" = '3'
            WHERE TRIM("CMPIM1") = :cmp AND TRIM("ITNIM1") = :itn
              AND TRIM(COALESCE("COLIM1", '')) = :col AND TRIM("SERIM1") = :ser
              AND TRIM("WHSIM1") = :whs
        """), {
            "qt1": nqt1, "qt2": nqt2, "ct1": nct1, "ct2": nct2,
            "itc": itc[:1], "brd": brd[:2], "srs": srs[:2], "cdt": cdt_ymd,
            "cmp": cmp, "itn": itn, "col": col, "ser": ser, "whs": whs,
        })
    else:
        db.execute(text("""
            INSERT INTO iszdta."BIKIM1" (
                "STSIM1", "ITNIM1", "COLIM1", "SERIM1", "CMPIM1", "WHSIM1",
                "QT1IM1", "QT2IM1", "CT1IM1", "CT2IM1",
                "RQ1IM1", "RQ2IM1", "RC1IM1", "RC2IM1",
                "AQ1IM1", "AQ2IM1", "AC1IM1", "AC2IM1",
                "ITCIM1", "BRDIM1", "SRSIM1", "CDTIM1", "RSSIM1"
            ) VALUES (
                'A', :itn, :col, :ser, :cmp, :whs,
                :qt1, :qt2, :ct1, :ct2,
                0, 0, 0, 0,
                :qt1, :qt2, :ct1, :ct2,
                :itc, :brd, :srs, :cdt, '3'
            )
        """), {
            "itn": itn[:20], "col": col[:4], "ser": ser[:20], "cmp": cmp[:2], "whs": whs[:3],
            "qt1": qt1, "qt2": qt2, "ct1": _r2(ct1), "ct2": _r2(ct2),
            "itc": itc[:1], "brd": brd[:2], "srs": srs[:2], "cdt": cdt_ymd,
        })


def _subtract_or_delete_bikim1(
    db: Session, cmp: str, itn: str, col: str, ser: str, whs: str,
    qt1: float, qt2: float, ct1: float, ct2: float,
) -> None:
    row = db.execute(text("""
        SELECT COALESCE("QT1IM1", 0) AS qt1, COALESCE("QT2IM1", 0) AS qt2,
               COALESCE("CT1IM1", 0) AS ct1, COALESCE("CT2IM1", 0) AS ct2
        FROM iszdta."BIKIM1"
        WHERE TRIM("CMPIM1") = :cmp AND TRIM("ITNIM1") = :itn
          AND TRIM(COALESCE("COLIM1", '')) = :col AND TRIM("SERIM1") = :ser
          AND TRIM("WHSIM1") = :whs
        LIMIT 1
    """), {"cmp": cmp, "itn": itn, "col": col, "ser": ser, "whs": whs}).mappings().first()
    if not row:
        return
    rem_qt1 = float(row["qt1"]) - qt1
    rem_qt2 = float(row["qt2"]) - qt2
    if rem_qt1 <= 0 and rem_qt2 <= 0:
        db.execute(text("""
            DELETE FROM iszdta."BIKIM1"
            WHERE TRIM("CMPIM1") = :cmp AND TRIM("ITNIM1") = :itn
              AND TRIM(COALESCE("COLIM1", '')) = :col AND TRIM("SERIM1") = :ser
              AND TRIM("WHSIM1") = :whs
        """), {"cmp": cmp, "itn": itn, "col": col, "ser": ser, "whs": whs})
    else:
        rem_ct1 = max(0.0, _r2(float(row["ct1"]) - ct1))
        rem_ct2 = max(0.0, _r2(float(row["ct2"]) - ct2))
        db.execute(text("""
            UPDATE iszdta."BIKIM1"
            SET "QT1IM1" = :qt1, "QT2IM1" = :qt2, "CT1IM1" = :ct1, "CT2IM1" = :ct2,
                "AQ1IM1" = :qt1, "AQ2IM1" = :qt2, "AC1IM1" = :ct1, "AC2IM1" = :ct2
            WHERE TRIM("CMPIM1") = :cmp AND TRIM("ITNIM1") = :itn
              AND TRIM(COALESCE("COLIM1", '')) = :col AND TRIM("SERIM1") = :ser
              AND TRIM("WHSIM1") = :whs
        """), {
            "qt1": max(0.0, rem_qt1), "qt2": max(0.0, rem_qt2),
            "ct1": rem_ct1, "ct2": rem_ct2,
            "cmp": cmp, "itn": itn, "col": col, "ser": ser, "whs": whs,
        })


def _reverse_document_effects(db: Session, cmp: str, brn: str, dcd: str, dno: int) -> None:
    """Equivalent to AS/400 RETIT2 + RETIM2 + RETGT1 + RETGMM"""
    active_primary = db.execute(text("""
        SELECT
            TRIM(t."ITNIT2") AS itn, TRIM(COALESCE(t."COLIT2", '')) AS col,
            TRIM(t."SERIT2") AS ser, TRIM(t."FWHIT2") AS fwh, TRIM(t."TWHIT2") AS twh,
            COALESCE(t."QT1IT2", 0) AS qt1, COALESCE(t."QT2IT2", 0) AS qt2,
            COALESCE(t."CT1IT2", 0) AS ct1, COALESCE(t."CT2IT2", 0) AS ct2,
            t."IDTIT2" AS idt,
            TRIM(COALESCE(pm."ITCPM1", '')) AS itc,
            TRIM(COALESCE(pm."BRDPM1", '')) AS brd,
            TRIM(COALESCE(pm."SRSPM1", '')) AS srs
        FROM iszdta."BIKIT2" t
        LEFT JOIN iszdta."BIKPM1" pm ON TRIM(t."ITNIT2") = TRIM(pm."ITNPM1")
        WHERE TRIM(t."CMPIT2") = :cmp AND TRIM(t."BRNIT2") = :brn
          AND TRIM(t."DCDIT2") = :dcd AND t."DNOIT2" = :dno
          AND COALESCE(NULLIF(TRIM(t."STSIT2"), ''), 'A') = 'A'
          AND COALESCE(NULLIF(TRIM(t."FOMIT2"), ''), '1') = '1'
          AND MOD(CAST(t."SEQIT2" AS INTEGER), 10) = 0
        ORDER BY t."SEQIT2" ASC
    """), {"cmp": cmp, "brn": brn, "dcd": dcd, "dno": dno}).mappings().fetchall()

    db.execute(text("""
        UPDATE iszdta."BIKIT2"
        SET "STSIT2" = 'I'
        WHERE TRIM("CMPIT2") = :cmp AND TRIM("BRNIT2") = :brn
          AND TRIM("DCDIT2") = :dcd AND "DNOIT2" = :dno
          AND COALESCE(NULLIF(TRIM("FOMIT2"), ''), '1') = '1'
    """), {"cmp": cmp, "brn": brn, "dcd": dcd, "dno": dno})

    yar_prd_pairs = set()
    for row in active_primary:
        idt_val = int(row["idt"] or 0)
        if idt_val > 0:
            s_idt = str(idt_val).zfill(6)
            yar_prd_pairs.add((int(s_idt[0:2]), int(s_idt[2:4])))

        _upsert_bikim1_add(
            db, cmp, row["itn"], row["col"], row["ser"], row["fwh"],
            float(row["qt1"]), float(row["qt2"]), float(row["ct1"]), float(row["ct2"]),
            row["itc"], row["brd"], row["srs"], idt_val,
        )
        _subtract_or_delete_bikim1(
            db, cmp, row["itn"], row["col"], row["ser"], row["twh"],
            float(row["qt1"]), float(row["qt2"]), float(row["ct1"]), float(row["ct2"]),
        )
        if row["itc"] in ("1", "2", "3", "4", "5", "6"):
            fbrn = _whs_to_brn2(row["fwh"], brn)
            db.execute(text("""
                UPDATE iszdta."BIKOM3"
                SET "BRNOM3" = :fbrn, "TWHOM3" = :fwh
                WHERE TRIM("CMPOM3") = :cmp AND TRIM("PRDOM3") = :itn
                  AND TRIM(COALESCE("COLOM3", '')) = :col AND TRIM("SEROM3") = :ser
                  AND TRIM(COALESCE("TWHOM3", '')) = :twh
            """), {
                "fbrn": fbrn, "fwh": row["fwh"][:3],
                "cmp": cmp, "itn": row["itn"], "col": row["col"],
                "ser": row["ser"], "twh": row["twh"][:3],
            })

    db.execute(text("""
        UPDATE iszdta."BIKIM2"
        SET "STSIM2" = 'I'
        WHERE TRIM("CMPIM2") = :cmp AND TRIM("BRNIM2") = :brn
          AND TRIM("DCDIM2") = :dcd AND "DNOIM2" = :dno
    """), {"cmp": cmp, "brn": brn, "dcd": dcd, "dno": dno})

    for yy, mm in yar_prd_pairs:
        db.execute(text("""
            UPDATE iszdta."GSKGT1"
            SET "STSGT1" = 'I'
            WHERE TRIM("CMPGT1") = :cmp AND TRIM("BRNGT1") = :brn
              AND "YARGT1" = :yar AND "PRDGT1" = :prd
              AND TRIM("DCDGT1") = '422' AND "DNOGT1" = :dno
        """), {"cmp": cmp, "brn": brn, "yar": yy, "prd": mm, "dno": dno})
        db.execute(text("""
            UPDATE iszdta."GSKGMM"
            SET "STSGMM" = 'I'
            WHERE TRIM("CMPGMM") = :cmp AND TRIM("BRNGMM") = :brn
              AND "YARGMM" = :yar AND "PRDGMM" = :prd
              AND TRIM("DCDGMM") = '422' AND "DNOGMM" = :dno
        """), {"cmp": cmp, "brn": brn, "yar": yy, "prd": mm, "dno": dno})


def _upsert_bikim2_row(db: Session, p: Dict[str, Any]) -> None:
    cnt = db.execute(text("""
        SELECT COUNT(*) FROM iszdta."BIKIM2"
        WHERE TRIM("CMPIM2") = :cmp AND TRIM("BRNIM2") = :brn
          AND TRIM("DCDIM2") = :dcd AND "DNOIM2" = :dno
          AND "SEQIM2" = :seq AND TRIM("MOVIM2") = :mov
    """), {
        "cmp": p["cmp"], "brn": p["brn"], "dcd": p["dcd"],
        "dno": p["dno"], "seq": p["seq"], "mov": p["mov"],
    }).scalar() or 0
    if cnt > 0:
        db.execute(text("""
            UPDATE iszdta."BIKIM2"
            SET "STSIM2" = 'A', "ITNIM2" = :itn, "COLIM2" = :col, "SERIM2" = :ser,
                "IDTIM2" = :idt, "DESIM2" = :des, "FWHIM2" = :fwh, "TWHIM2" = :twh,
                "QT1IM2" = :qt1, "QT2IM2" = :qt2, "CT1IM2" = :ct1, "CT2IM2" = :ct2,
                "ABBIM2" = :abb, "FURIM2" = 'N'
            WHERE TRIM("CMPIM2") = :cmp AND TRIM("BRNIM2") = :brn
              AND TRIM("DCDIM2") = :dcd AND "DNOIM2" = :dno
              AND "SEQIM2" = :seq AND TRIM("MOVIM2") = :mov
        """), p)
    else:
        db.execute(text("""
            INSERT INTO iszdta."BIKIM2" (
                "STSIM2", "CMPIM2", "BRNIM2", "ITNIM2", "COLIM2", "SERIM2",
                "IDTIM2", "MOVIM2", "DCDIM2", "DNOIM2", "SEQIM2", "DEPIM2",
                "DESIM2", "FWHIM2", "TWHIM2", "QT1IM2", "QT2IM2", "CT1IM2", "CT2IM2",
                "AT1IM2", "AT2IM2", "UC1IM2", "UC2IM2", "UP1IM2", "UP2IM2",
                "ABBIM2", "FURIM2"
            ) VALUES (
                'A', :cmp, :brn, :itn, :col, :ser,
                :idt, :mov, :dcd, :dno, :seq, '',
                :des, :fwh, :twh, :qt1, :qt2, :ct1, :ct2,
                0, 0, 0, 0, 0, 0,
                :abb, 'N'
            )
        """), p)


def _upsert_bikit2_row(db: Session, p: Dict[str, Any]) -> None:
    cnt = db.execute(text("""
        SELECT COUNT(*) FROM iszdta."BIKIT2"
        WHERE TRIM("CMPIT2") = :cmp AND TRIM("BRNIT2") = :brn
          AND TRIM("DCDIT2") = :dcd AND "DNOIT2" = :dno
          AND "SEQIT2" = :seq
    """), {
        "cmp": p["cmp"], "brn": p["brn"], "dcd": p["dcd"],
        "dno": p["dno"], "seq": p["seq"],
    }).scalar() or 0
    if cnt > 0:
        db.execute(text("""
            UPDATE iszdta."BIKIT2"
            SET "STSIT2" = 'A', "ITNIT2" = :itn, "COLIT2" = :col, "SERIT2" = :ser,
                "IDTIT2" = :idt, "MOVIT2" = :mov, "NA1IT2" = :na1, "NA2IT2" = :na2,
                "TRAIT2" = :tra, "DESIT2" = :des, "FWHIT2" = :fwh, "TWHIT2" = :twh,
                "QT1IT2" = :qt1, "QT2IT2" = :qt2, "CT1IT2" = :ct1, "CT2IT2" = :ct2,
                "ABBIT2" = :abb, "FURIT2" = 'N', "RDNIT2" = :rdn, "RDTIT2" = :rdt,
                "PRTIT2" = 'N', "USRIT2" = :usr, "WSTIT2" = 'WEB-APP', "FOMIT2" = '1'
            WHERE TRIM("CMPIT2") = :cmp AND TRIM("BRNIT2") = :brn
              AND TRIM("DCDIT2") = :dcd AND "DNOIT2" = :dno
              AND "SEQIT2" = :seq
        """), p)
    else:
        db.execute(text("""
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
                :idt, :mov, :dcd, :dno, :seq, '00',
                :na1, :na2, :tra, :des, :fwh, :twh,
                :qt1, :qt2, :ct1, :ct2, 0, 0,
                0, 0, 0, 0, :abb, 'N',
                '', :rdn, :rdt, 0, 'N', :usr,
                'WEB-APP', '1'
            )
        """), p)


def _upsert_gl_row(db: Session, p: Dict[str, Any]) -> None:
    agp, asg, atp, arn = _split_acc(p["acc"])
    params = {**p, "agp": agp, "asg": asg, "atp": atp, "arn": arn}
    cnt1 = db.execute(text("""
        SELECT COUNT(*) FROM iszdta."GSKGT1"
        WHERE "YARGT1" = :yar AND TRIM("CMPGT1") = :cmp AND TRIM("BRNGT1") = :brn
          AND "PRDGT1" = :prd AND TRIM("DCDGT1") = '422' AND "DNOGT1" = :dno AND "SEQGT1" = :seq
    """), params).scalar() or 0
    if cnt1 > 0:
        db.execute(text("""
            UPDATE iszdta."GSKGT1"
            SET "STSGT1" = 'A', "DDTGT1" = :ddt, "NARGT1" = :nar, "PFXGT1" = :pfx,
                "AGPGT1" = :agp, "ASGGT1" = :asg, "ATPGT1" = :atp, "ARNGT1" = :arn,
                "DCRGT1" = :dcr, "AMTGT1" = :amt, "USRGT1" = :usr, "UDTGT1" = :udt, "TIMGT1" = :tim
            WHERE "YARGT1" = :yar AND TRIM("CMPGT1") = :cmp AND TRIM("BRNGT1") = :brn
              AND "PRDGT1" = :prd AND TRIM("DCDGT1") = '422' AND "DNOGT1" = :dno AND "SEQGT1" = :seq
        """), params)
    else:
        db.execute(text("""
            INSERT INTO iszdta."GSKGT1" (
                "STSGT1", "YARGT1", "CMPGT1", "BRNGT1", "PRDGT1", "DCDGT1", "DNOGT1", "SEQGT1",
                "BATGT1", "DDTGT1", "NARGT1", "RVCGT1", "RCDGT1", "RNOGT1", "RSQGT1", "RDTGT1",
                "PFXGT1", "AGPGT1", "ASGGT1", "ATPGT1", "ARNGT1", "DCRGT1", "AMTGT1",
                "VATGT1", "LNKGT1", "USRGT1", "UDTGT1", "TIMGT1"
            ) VALUES (
                'A', :yar, :cmp, :brn, :prd, '422', :dno, :seq,
                0, :ddt, :nar, '', '422', :rno, :seq, :ddt,
                :pfx, :agp, :asg, :atp, :arn, :dcr, :amt,
                'N', 'N', :usr, :udt, :tim
            )
        """), params)

    cnt2 = db.execute(text("""
        SELECT COUNT(*) FROM iszdta."GSKGMM"
        WHERE "YARGMM" = :yar AND TRIM("CMPGMM") = :cmp AND TRIM("BRNGMM") = :brn
          AND "PRDGMM" = :prd AND TRIM("DCDGMM") = '422' AND "DNOGMM" = :dno AND "SEQGMM" = :seq
    """), params).scalar() or 0
    if cnt2 > 0:
        db.execute(text("""
            UPDATE iszdta."GSKGMM"
            SET "STSGMM" = 'A', "DDTGMM" = :ddt, "NARGMM" = :nar, "PFXGMM" = :pfx,
                "AGPGMM" = :agp, "ASGGMM" = :asg, "ATPGMM" = :atp, "ARNGMM" = :arn,
                "DCRGMM" = :dcr, "AMTGMM" = :amt, "USRGMM" = :usr, "UDTGMM" = :udt, "TIMGMM" = :tim
            WHERE "YARGMM" = :yar AND TRIM("CMPGMM") = :cmp AND TRIM("BRNGMM") = :brn
              AND "PRDGMM" = :prd AND TRIM("DCDGMM") = '422' AND "DNOGMM" = :dno AND "SEQGMM" = :seq
        """), params)
    else:
        db.execute(text("""
            INSERT INTO iszdta."GSKGMM" (
                "STSGMM", "YARGMM", "CMPGMM", "BRNGMM", "PRDGMM", "DCDGMM", "DNOGMM", "SEQGMM",
                "BATGMM", "NARGMM", "RVCGMM", "RCDGMM", "RNOGMM", "RSQGMM", "RDTGMM",
                "DDTGMM", "PFXGMM", "AGPGMM", "ASGGMM", "ATPGMM", "ARNGMM", "DCRGMM", "AMTGMM",
                "VATGMM", "LNKGMM", "USRGMM", "UDTGMM", "TIMGMM"
            ) VALUES (
                'A', :yar, :cmp, :brn, :prd, '422', :dno, :seq,
                0, :nar, '', '422', :rno, :seq, :ddt,
                :ddt, :pfx, :agp, :asg, :atp, :arn, :dcr, :amt,
                'N', 'N', :usr, :udt, :tim
            )
        """), params)


def _apply_transfer_out_effects(
    db: Session,
    req: Icm220SaveRequest,
    hdr: Dict[str, Any],
    dno: int,
    lines: List[Dict[str, Any]],
) -> None:
    cmp = hdr["cmp"]
    brn = hdr["brn"]
    dcd = hdr["dcd"]
    fwh = hdr["fwh"]
    twh = hdr["twh"]
    dest_whs = hdr["dest_whs"]
    doc_ymd = hdr["doc_ymd"]
    uid = hdr["uid"]

    wrk_vat = 0.0
    wrk_cst = 0.0
    wrk_add = 0.0

    for idx, ln in enumerate(lines, start=1):
        seq_main = idx * 10
        seq_pair = seq_main + 1
        des = (ln["description"] or req.description or f"โอนรถ {fwh}->{twh} ({dest_whs})").strip()[:30]
        na1 = (ln["remarks_1"] or req.remarks_1 or "").strip()[:30]
        na2 = (ln["remarks_2"] or req.remarks_2 or "").strip()[:30]
        rdn = (ln["ref_doc"] or req.ref_doc or "").strip()[:15]
        rdt = ln["ref_ymd"] or hdr["ref_ymd"] or doc_ymd
        tra = ln["transfer_amount"] if ln["transfer_amount"] > 0 else _r2(req.transfer_amount)

        common_im2 = {
            "cmp": cmp, "brn": brn, "itn": ln["itn"][:20], "col": ln["col"][:4],
            "ser": ln["ser"][:20], "idt": doc_ymd, "dcd": dcd, "dno": dno,
            "des": des, "qt1": ln["qt1"], "qt2": ln["qt2"], "ct1": ln["ct1"], "ct2": ln["ct2"],
            "abb": dest_whs,
        }
        _upsert_bikim2_row(db, {**common_im2, "mov": "01", "seq": seq_main, "fwh": fwh, "twh": twh})
        _upsert_bikim2_row(db, {**common_im2, "mov": "02", "seq": seq_pair, "fwh": twh, "twh": fwh})

        common_it2 = {
            **common_im2, "na1": na1, "na2": na2, "tra": tra,
            "rdn": rdn, "rdt": rdt, "usr": uid,
        }
        _upsert_bikit2_row(db, {**common_it2, "mov": "01", "seq": seq_main, "fwh": fwh, "twh": twh})
        _upsert_bikit2_row(db, {**common_it2, "mov": "02", "seq": seq_pair, "fwh": twh, "twh": fwh})

        _subtract_or_delete_bikim1(
            db, cmp, ln["itn"], ln["col"], ln["ser"], fwh,
            ln["qt1"], ln["qt2"], ln["ct1"], ln["ct2"],
        )
        _upsert_bikim1_add(
            db, cmp, ln["itn"], ln["col"], ln["ser"], twh,
            ln["qt1"], ln["qt2"], ln["ct1"], ln["ct2"],
            ln["itc"], ln["brd"], ln["srs"], doc_ymd,
        )

        if ln["itc"] in ("1", "2", "3", "4", "5", "6"):
            tbrn = brn if twh == "GD3" else _whs_to_brn2(twh, brn)
            db.execute(text("""
                UPDATE iszdta."BIKOM3"
                SET "BRNOM3" = :tbrn, "TWHOM3" = :twh
                WHERE TRIM("CMPOM3") = :cmp AND TRIM("PRDOM3") = :itn
                  AND TRIM(COALESCE("COLOM3", '')) = :col AND TRIM("SEROM3") = :ser
                  AND TRIM(COALESCE("TWHOM3", '')) = :fwh
            """), {
                "tbrn": tbrn, "twh": twh,
                "cmp": cmp, "itn": ln["itn"], "col": ln["col"], "ser": ln["ser"], "fwh": fwh,
            })

        it_abb = db.execute(text("""
            SELECT TRIM(COALESCE("ABBCDE", '')) FROM iszdta."BIKCDE"
            WHERE "CIDCDE" = 'IT' AND TRIM("CNOCDE") = :itc LIMIT 1
        """), {"itc": ln["itc"]}).scalar()
        if it_abb == "COG":
            wamt = _r2(ln["ct1"] + ln["ct2"])
            wrk_vat = _r2(wrk_vat + wamt)
            if ln["itc"] in ("A", "1", "2", "3", "4", "5", "6"):
                wrk_cst = _r2(wrk_cst + wamt)
            else:
                wrk_add = _r2(wrk_add + wamt)

    if wrk_vat > 0:
        now_dt = datetime.datetime.now()
        udt = int(now_dt.strftime("%y%m%d"))
        tim = int(now_dt.strftime("%H%M%S"))
        pfx = f"{_whs_to_brn2(fwh, brn)}01"
        nar = f"โอนรถออกจากอู่ต่อเติม {fwh}->{twh} ({dest_whs})"[:60]
        rno = str(dno).ljust(15)[:15]
        base_gl = {
            "yar": hdr["yy"], "cmp": cmp, "brn": brn, "prd": hdr["mm"], "dno": dno,
            "ddt": doc_ymd, "nar": nar, "rno": rno, "pfx": pfx,
            "usr": uid, "udt": udt, "tim": tim,
        }
        seq_gl = 1
        debit_acc = "911104 " if twh == "GD3" else "911102 "
        _upsert_gl_row(db, {**base_gl, "seq": seq_gl, "dcr": "D", "acc": debit_acc, "amt": wrk_vat})
        seq_gl += 1
        if wrk_cst > 0:
            _upsert_gl_row(db, {**base_gl, "seq": seq_gl, "dcr": "C", "acc": "911100 ", "amt": wrk_cst})
            seq_gl += 1
        if wrk_add > 0:
            _upsert_gl_row(db, {**base_gl, "seq": seq_gl, "dcr": "C", "acc": "911110 ", "amt": wrk_add})


def create_document(db: Session, req: Icm220SaveRequest) -> Dict[str, Any]:
    hdr = _validate_header_and_period(db, req)
    raw_lines = _normalize_input_lines(req)
    lines = _validate_and_resolve_lines(db, hdr, raw_lines)

    cmp, brn, dcd, yy, mm = hdr["cmp"], hdr["brn"], hdr["dcd"], hdr["yy"], hdr["mm"]
    month_col = f"N{mm:02d}NB1"

    try:
        nb_val = db.execute(text(f"""
            SELECT "{month_col}"
            FROM iszdta."BIKNB1"
            WHERE TRIM("CMPNB1") = :c AND TRIM("BRNNB1") = :b
              AND TRIM("DCDNB1") = :d AND "YARNB1" = :y
              AND COALESCE(NULLIF(TRIM("STSNB1"), ''), 'A') = 'A'
            FOR UPDATE
        """), {"c": cmp, "b": brn, "d": dcd, "y": yy}).scalar()

        if nb_val is None:
            raise HTTPException(
                status_code=400,
                detail=f"ไม่พบข้อมูลการคุมเลขที่เอกสารสำหรับบริษัท {cmp} สาขา {brn} ประเภท {dcd} ปี {yy:02d}",
            )

        base_no = mm * 10000
        cur_int = int(nb_val or 0)
        new_dno = (cur_int + 1) if cur_int >= base_no else (base_no + 1)
        db.execute(text(f"""
            UPDATE iszdta."BIKNB1"
            SET "{month_col}" = :new_no
            WHERE TRIM("CMPNB1") = :c AND TRIM("BRNNB1") = :b
              AND TRIM("DCDNB1") = :d AND "YARNB1" = :y
        """), {"new_no": new_dno, "c": cmp, "b": brn, "d": dcd, "y": yy})

        _apply_transfer_out_effects(db, req, hdr, new_dno, lines)
        db.commit()
    except HTTPException:
        db.rollback()
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"เกิดข้อผิดพลาดในการบันทึกเอกสาร: {exc}")

    detail = get_document_detail(db, dcd, new_dno, cmp, brn)
    return {
        "success": True,
        "message": f"บันทึกใบโอนรถออกจากอู่ต่อเติมเลขที่ {str(new_dno).zfill(6)} เรียบร้อยแล้ว",
        **detail,
    }


def update_document(
    db: Session, doc_code: str, doc_no: int, req: Icm220SaveRequest
) -> Dict[str, Any]:
    req.doc_code = (doc_code or req.doc_code or "221").strip()[:3]
    cmp = (req.company_code or "99").strip()[:2]
    brn = (req.branch_code or "00").strip()[:2]
    dcd = req.doc_code

    sts, can_edit, _, lock_reason = _compute_doc_lock_state(db, cmp, brn, dcd, doc_no)
    if lock_reason == "ไม่พบข้อมูลเอกสารในระบบ":
        raise HTTPException(status_code=404, detail=lock_reason)
    if sts != "A" or not can_edit:
        raise HTTPException(status_code=400, detail=lock_reason or "เอกสารนี้ไม่สามารถแก้ไขได้")

    hdr = _validate_header_and_period(db, req)
    raw_lines = _normalize_input_lines(req)
    if not raw_lines:
        raise HTTPException(status_code=400, detail="กรุณาระบุรายการรถที่จะโอนอย่างน้อย 1 รายการ")

    try:
        _reverse_document_effects(db, cmp, brn, dcd, doc_no)
        lines = _validate_and_resolve_lines(db, hdr, raw_lines)
        _apply_transfer_out_effects(db, req, hdr, doc_no, lines)
        db.execute(text("""
            DELETE FROM iszdta."BIKIT2"
            WHERE TRIM("CMPIT2") = :cmp AND TRIM("BRNIT2") = :brn
              AND TRIM("DCDIT2") = :dcd AND "DNOIT2" = :dno
              AND "STSIT2" = 'I'
        """), {"cmp": cmp, "brn": brn, "dcd": dcd, "dno": doc_no})
        db.execute(text("""
            DELETE FROM iszdta."BIKIM2"
            WHERE TRIM("CMPIM2") = :cmp AND TRIM("BRNIM2") = :brn
              AND TRIM("DCDIM2") = :dcd AND "DNOIM2" = :dno
              AND "STSIM2" = 'I'
        """), {"cmp": cmp, "brn": brn, "dcd": dcd, "dno": doc_no})
        db.commit()
    except HTTPException:
        db.rollback()
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"เกิดข้อผิดพลาดในการแก้ไขเอกสาร: {exc}")

    detail = get_document_detail(db, dcd, doc_no, cmp, brn)
    return {
        "success": True,
        "message": f"บันทึกการแก้ไขใบโอนรถออกจากอู่ต่อเติมเลขที่ {str(doc_no).zfill(6)} เรียบร้อยแล้ว",
        **detail,
    }


def cancel_document(
    db: Session, doc_code: str, doc_no: int, company: str = "99", branch: str = "00"
) -> Dict[str, Any]:
    cmp = (company or "99").strip()[:2]
    brn = (branch or "00").strip()[:2]
    dcd = (doc_code or "221").strip()[:3]

    sts, _, can_cancel, lock_reason = _compute_doc_lock_state(db, cmp, brn, dcd, doc_no)
    if lock_reason == "ไม่พบข้อมูลเอกสารในระบบ":
        raise HTTPException(status_code=404, detail=lock_reason)
    if sts != "A" or not can_cancel:
        raise HTTPException(status_code=400, detail=lock_reason or "เอกสารนี้ไม่สามารถยกเลิกได้")

    try:
        _reverse_document_effects(db, cmp, brn, dcd, doc_no)
        db.commit()
    except HTTPException:
        db.rollback()
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"เกิดข้อผิดพลาดในการยกเลิกเอกสาร: {exc}")

    return {
        "success": True,
        "message": f"ยกเลิกใบโอนรถออกจากอู่ต่อเติมเลขที่ {str(doc_no).zfill(6)} และคืนสต็อกเรียบร้อยแล้ว",
        "doc_code": dcd,
        "doc_no": doc_no,
        "status": "I",
    }
