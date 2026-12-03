"""
ICM270C Service — ขั้นตอนรับรถจากขนส่ง ลงโกดังบริษัท
AS/400 Blueprint: ICM270.src, ICM270S.src, ICM113.src, ICM113P.src, ICM115.src, ICM115P.src
PostgreSQL Schema: iszdta (BIKIM1, BIKIM2, BIKIT2, BIKOM3, BIKOT3, BIKNB1, BIKPM1, BIKSTY, BIKPT1, BIKCDE, BIKSBN, BIKVM1, GSKGT1, GSKGMM, GSKPM3, GSKPM4, PAYTAB)
"""
from datetime import datetime
from decimal import Decimal
from typing import Any, Dict, List, Optional, Tuple
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session


def s_trim(val: Any) -> str:
    return str(val).strip() if val is not None else ""


def to_float(val: Any, default: float = 0.0) -> float:
    if val is None or val == "":
        return default
    try:
        return float(val)
    except Exception:
        return default


def format_doc_no(val: Any) -> str:
    if val is None or val == "":
        return ""
    s = str(int(val)) if isinstance(val, (int, float, Decimal)) else str(val).strip()
    if s.isdigit() and len(s) < 6:
        return s.zfill(6)
    return s


def format_as400_yymmdd(val: Any) -> str:
    if not val or int(val) == 0:
        return ""
    s = str(int(val)).zfill(6)
    if len(s) == 6:
        return f"{s[4:6]}/{s[2:4]}/{s[0:2]}"
    if len(s) == 8:
        return f"{s[6:8]}/{s[4:6]}/{s[2:4]}"
    return str(val)


def format_as400_ddmmyy(val: Any) -> str:
    if not val or int(val) == 0:
        return ""
    s = str(int(val)).zfill(6)
    if len(s) == 6:
        return f"{s[0:2]}/{s[2:4]}/{s[4:6]}"
    return str(val)


def parse_dmy_parts(date_str: Optional[str]) -> Optional[Tuple[int, int, int]]:
    """Parse DD/MM/YY or DD/MM/YYYY or DDMMYY into (dd, mm, yy_2digit)."""
    if not date_str:
        return None
    clean = str(date_str).strip().replace("-", "/").replace(".", "/")
    if not clean:
        return None
    parts = clean.split("/")
    try:
        if len(parts) == 3:
            if len(parts[0]) == 4:
                yy = int(parts[0]) % 100
                mm = int(parts[1])
                dd = int(parts[2])
            else:
                dd = int(parts[0])
                mm = int(parts[1])
                yy = int(parts[2]) % 100
            return (dd, mm, yy)
        if len(clean) == 6 and clean.isdigit():
            return (int(clean[0:2]), int(clean[2:4]), int(clean[4:6]))
    except Exception:
        return None
    return None


def validate_chkdte(dd: int, mm: int, yy: int) -> bool:
    """AS/400 CHKDTE validation (ICM270.src L2286-2301)."""
    if dd <= 0 or mm <= 0 or mm > 12 or yy <= 0 or yy > 40:
        return False
    ndm = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
    if (yy + 1) % 4 == 0 or (2000 + yy) % 4 == 0:
        ndm[1] = 29
    return dd <= ndm[mm - 1]


def to_yymmdd_int(dd: int, mm: int, yy: int) -> int:
    return int(f"{yy:02d}{mm:02d}{dd:02d}")


def parse_gl_period(period_str: Optional[str], fallback_mm: int, fallback_yy: int) -> Tuple[int, int]:
    """Parse MM/YY into (month, year2) per RTN000 (ICM270.src L484-495)."""
    if not period_str or not str(period_str).strip():
        return fallback_mm, fallback_yy
    clean = str(period_str).strip().replace("-", "/")
    parts = clean.split("/")
    try:
        if len(parts) == 2:
            mm = int(parts[0])
            yy = int(parts[1]) % 100
        elif len(clean) == 4 and clean.isdigit():
            mm = int(clean[0:2])
            yy = int(clean[2:4])
        else:
            raise ValueError()
    except Exception:
        raise HTTPException(status_code=400, detail="รูปแบบงวดบัญชีไม่ถูกต้อง กรุณาระบุเป็น เดือน/ปี (เช่น 11/26)")
    if yy > 41 or mm < 1 or mm > 12:
        raise HTTPException(status_code=400, detail="งวดเดือน/ปีบัญชีไม่ถูกต้อง (เดือนต้องอยู่ระหว่าง 01-12 และปีไม่เกิน 41)")
    return mm, yy


def default_whs_for_branch(branch_code: str) -> str:
    b = s_trim(branch_code)
    if b in ("00", "01", "02"):
        return f"W{b}"
    return f"W{b.zfill(2)[-2:]}"


def get_thai_month_name(db: Session, month: int) -> str:
    row = db.execute(
        text('SELECT TRIM("TABTNM") AS tnm FROM iszdta."PAYTAB" WHERE TRIM("TABCID") = \'MTH\' AND TRIM("TABCNO") = :m LIMIT 1'),
        {"m": f"{month:02d}"},
    ).mappings().fetchone()
    if row and row["tnm"]:
        return s_trim(row["tnm"])
    fallback = [
        "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
        "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม",
    ]
    return fallback[month - 1] if 1 <= month <= 12 else ""


def get_icm270c_options(db: Session) -> Dict[str, Any]:
    companies = db.execute(text("""
        SELECT TRIM("CNOCDE") AS code, COALESCE(NULLIF(TRIM("TNMCDE"), ''), TRIM("ENMCDE"), TRIM("CNOCDE")) AS name
        FROM iszdta."BIKCDE"
        WHERE TRIM("CIDCDE") = 'CM' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
          AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') = 'A'
        ORDER BY (CASE WHEN TRIM("CNOCDE") ~ '^[0-9]' THEN 2 ELSE 1 END),
                 (CASE WHEN TRIM("CNOCDE") ~ '^[0-9]+$' THEN LPAD(TRIM("CNOCDE"), 10, '0') ELSE TRIM("CNOCDE") END) ASC
    """)).mappings().fetchall()

    raw_branches = db.execute(text("""
        SELECT TRIM("CNOCDE") AS full_code,
               COALESCE(NULLIF(TRIM("TNMCDE"), ''), TRIM("ENMCDE"), TRIM("CNOCDE")) AS name
        FROM iszdta."BIKCDE"
        WHERE TRIM("CIDCDE") = 'BN' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
          AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') = 'A'
        ORDER BY (CASE WHEN TRIM("CNOCDE") ~ '^[0-9]' THEN 2 ELSE 1 END),
                 (CASE WHEN TRIM("CNOCDE") ~ '^[0-9]+$' THEN LPAD(TRIM("CNOCDE"), 10, '0') ELSE TRIM("CNOCDE") END) ASC
    """)).mappings().fetchall()
    branches = []
    for b in raw_branches:
        fc = s_trim(b["full_code"])
        if len(fc) >= 4:
            branches.append({
                "company_code": fc[:2],
                "code": fc[2:4],
                "name": s_trim(b["name"]),
                "default_warehouse": default_whs_for_branch(fc[2:4]),
            })

    warehouses = db.execute(text("""
        SELECT TRIM("CNOCDE") AS code, COALESCE(NULLIF(TRIM("TNMCDE"), ''), TRIM("ENMCDE"), TRIM("CNOCDE")) AS name
        FROM iszdta."BIKCDE"
        WHERE TRIM("CIDCDE") = 'WH' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
          AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') = 'A'
        ORDER BY (CASE WHEN TRIM("CNOCDE") ~ '^[0-9]' THEN 2 ELSE 1 END),
                 (CASE WHEN TRIM("CNOCDE") ~ '^[0-9]+$' THEN LPAD(TRIM("CNOCDE"), 10, '0') ELSE TRIM("CNOCDE") END) ASC
    """)).mappings().fetchall()

    lock_row = db.execute(text("""
        SELECT "VA1CDE" FROM iszdta."BIKCDE"
        WHERE TRIM("CIDCDE") = 'DA' AND TRIM("CNOCDE") = '211' LIMIT 1
    """)).mappings().fetchone()
    lock_raw = int(lock_row["VA1CDE"]) if lock_row and lock_row["VA1CDE"] else 0

    dc_row = db.execute(text("""
        SELECT COALESCE(NULLIF(TRIM("TNMCDE"), ''), 'โอนสินค้าระหว่างคลัง') AS name
        FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = 'DC' AND TRIM("CNOCDE") = '221' LIMIT 1
    """)).mappings().fetchone()

    return {
        "companies": [dict(r) for r in companies],
        "branches": branches,
        "warehouses": [dict(r) for r in warehouses],
        "doc_code": "221",
        "doc_name": s_trim(dc_row["name"]) if dc_row else "โอนสินค้าระหว่างคลัง",
        "lock_date_raw": lock_raw,
        "lock_date_formatted": format_as400_ddmmyy(lock_raw),
        "defaults": {
            "company_code": "99",
            "branch_code": "00",
            "from_warehouse": "GD1",
            "to_warehouse": "W00",
            "equipment_1": "สมุดรับประกันและเครื่องมือ",
            "equipment_2": "ครบชุด",
            "description": "รับรถจากขนส่งลงคลัง W00",
        },
    }


def list_gd1_pending_vehicles(
    db: Session,
    company_code: str = "99",
    branch_code: str = "00",
    search: Optional[str] = None,
) -> Dict[str, Any]:
    cmp_clean = s_trim(company_code) or "99"
    brn_clean = s_trim(branch_code) or "00"
    target_whs = default_whs_for_branch(brn_clean)

    conds = [
        'TRIM(im1."CMPIM1") = :cmp',
        'TRIM(im1."WHSIM1") = \'GD1\'',
        '(COALESCE(im1."QT1IM1", 0) > 0 OR COALESCE(im1."QT2IM1", 0) > 0)',
        'COALESCE(NULLIF(TRIM(im1."STSIM1"), \'\'), \'A\') = \'A\'',
    ]
    params: Dict[str, Any] = {"cmp": cmp_clean}
    if search and s_trim(search):
        params["q"] = f"%{s_trim(search)}%"
        conds.append("""(
            TRIM(im1."SERIM1") ILIKE :q OR TRIM(im1."ITNIM1") ILIKE :q
            OR TRIM(COALESCE(pm1."TN1PM1", '')) ILIKE :q
            OR TRIM(COALESCE(sty."SNOSTY", '')) ILIKE :q
            OR TRIM(COALESCE(im1."COLIM1", '')) ILIKE :q
            OR CAST(COALESCE(pt1."DNOPT1", 0) AS TEXT) ILIKE :q
        )""")

    sql = text(f"""
        SELECT
            TRIM(im1."CMPIM1") AS company_code,
            TRIM(im1."WHSIM1") AS from_warehouse,
            TRIM(im1."ITNIM1") AS item_code,
            COALESCE(NULLIF(TRIM(pm1."TN1PM1"), ''), TRIM(im1."ITNIM1")) AS item_name,
            COALESCE(NULLIF(TRIM(pm1."UT1PM1"), ''), 'คัน') AS unit_name,
            TRIM(COALESCE(pm1."ITCPM1", im1."ITCIM1", '')) AS item_category,
            TRIM(im1."COLIM1") AS color_code,
            COALESCE(NULLIF(TRIM(col."TNMCDE"), ''), TRIM(im1."COLIM1")) AS color_name,
            TRIM(im1."SERIM1") AS chassis_no,
            TRIM(COALESCE(sty."SNOSTY", '')) AS engine_no,
            COALESCE(im1."QT1IM1", 0) AS qty1,
            COALESCE(im1."QT2IM1", 0) AS qty2,
            COALESCE(im1."CT1IM1", 0) AS cost1,
            COALESCE(im1."CT2IM1", 0) AS cost2,
            COALESCE(pt1."DNOPT1", 0) AS ref_po_no,
            COALESCE(pt1."DODPT1", 0) AS ref_po_date,
            TRIM(COALESCE(pt1."VNOPT1", '')) AS vendor_code
        FROM iszdta."BIKIM1" im1
        LEFT JOIN iszdta."BIKPM1" pm1 ON TRIM(pm1."ITNPM1") = TRIM(im1."ITNIM1")
        LEFT JOIN iszdta."BIKSTY" sty ON TRIM(sty."SERSTY") = TRIM(im1."SERIM1")
        LEFT JOIN iszdta."BIKCDE" col ON TRIM(col."CIDCDE") = 'IC' AND TRIM(col."CNOCDE") = TRIM(im1."COLIM1")
        LEFT JOIN LATERAL (
            SELECT "DNOPT1", "DODPT1", "VNOPT1"
            FROM iszdta."BIKPT1"
            WHERE TRIM("SERPT1") = TRIM(im1."SERIM1") AND TRIM("PRDPT1") = TRIM(im1."ITNIM1")
              AND COALESCE(NULLIF(TRIM("STSPT1"), ''), 'A') = 'A'
            ORDER BY "DODPT1" DESC, "DNOPT1" DESC
            LIMIT 1
        ) pt1 ON TRUE
        WHERE {' AND '.join(conds)}
        ORDER BY (CASE WHEN TRIM(im1."ITNIM1") ~ '^[0-9]' THEN 2 ELSE 1 END),
                 TRIM(im1."ITNIM1") ASC, TRIM(im1."SERIM1") ASC
    """)
    rows = db.execute(sql, params).mappings().fetchall()
    items: List[Dict[str, Any]] = []
    for r in rows:
        itc = s_trim(r["item_category"])
        cost_total = round(to_float(r["cost1"]) + to_float(r["cost2"]), 2)
        items.append({
            "company_code": s_trim(r["company_code"]),
            "from_warehouse": "GD1",
            "to_warehouse": target_whs,
            "item_code": s_trim(r["item_code"]),
            "item_name": s_trim(r["item_name"]),
            "unit_name": s_trim(r["unit_name"]) or "คัน",
            "item_category": itc,
            "color_code": s_trim(r["color_code"]),
            "color_name": s_trim(r["color_name"]),
            "chassis_no": s_trim(r["chassis_no"]),
            "engine_no": s_trim(r["engine_no"]),
            "qty": to_float(r["qty1"]),
            "qty2": to_float(r["qty2"]),
            "unit_cost": cost_total,
            "ref_po_no": int(r["ref_po_no"]) if r["ref_po_no"] else 0,
            "ref_po_no_formatted": format_doc_no(r["ref_po_no"]) if r["ref_po_no"] else "",
            "ref_po_date": int(r["ref_po_date"]) if r["ref_po_date"] else 0,
            "ref_po_date_formatted": format_as400_yymmdd(r["ref_po_date"]),
            "vendor_code": s_trim(r["vendor_code"]) or "30001",
            "will_create_rustproof_po": itc not in ("2", "3", "6"),
        })
    return {"items": items, "total": len(items), "to_warehouse": target_whs}


def _peek_next_biknb1(
    db: Session, cmp_code: str, brn_code: str, dcd: str, year2: int, month: int
) -> int:
    col = f"N{month:02d}NB1"
    row = db.execute(
        text(f'SELECT "{col}" AS cur FROM iszdta."BIKNB1" WHERE "YARNB1" = :y AND TRIM("CMPNB1") = :c AND TRIM("BRNNB1") = :b AND TRIM("DCDNB1") = :d LIMIT 1'),
        {"y": year2, "c": cmp_code, "b": brn_code, "d": dcd},
    ).mappings().fetchone()
    base = month * 10000
    if not row or row["cur"] is None:
        return base + 1
    cur = int(row["cur"])
    return (base + 1) if cur <= base else (cur + 1)


def _next_biknb1_for_update(
    db: Session, cmp_code: str, brn_code: str, dcd: str, year2: int, month: int
) -> int:
    """Strict AS/400 BIKNB1 monthly numbering with row lock (NEVER SELECT MAX + 1)."""
    col = f"N{month:02d}NB1"
    row = db.execute(
        text(f'SELECT "{col}" AS cur FROM iszdta."BIKNB1" WHERE "YARNB1" = :y AND TRIM("CMPNB1") = :c AND TRIM("BRNNB1") = :b AND TRIM("DCDNB1") = :d FOR UPDATE'),
        {"y": year2, "c": cmp_code, "b": brn_code, "d": dcd},
    ).mappings().fetchone()
    base = month * 10000
    if not row:
        db.execute(
            text("""
                INSERT INTO iszdta."BIKNB1" (
                    "STSNB1", "CMPNB1", "BRNNB1", "DCDNB1", "YARNB1",
                    "N01NB1", "N02NB1", "N03NB1", "N04NB1", "N05NB1", "N06NB1",
                    "N07NB1", "N08NB1", "N09NB1", "N10NB1", "N11NB1", "N12NB1"
                ) VALUES (
                    'A', :c, :b, :d, :y,
                    10000, 20000, 30000, 40000, 50000, 60000,
                    70000, 80000, 90000, 100000, 110000, 120000
                )
            """),
            {"y": year2, "c": cmp_code, "b": brn_code, "d": dcd},
        )
        new_no = base + 1
    else:
        cur = int(row["cur"] or 0)
        new_no = (base + 1) if cur <= base else (cur + 1)

    db.execute(
        text(f'UPDATE iszdta."BIKNB1" SET "{col}" = :val WHERE "YARNB1" = :y AND TRIM("CMPNB1") = :c AND TRIM("BRNNB1") = :b AND TRIM("DCDNB1") = :d'),
        {"val": new_no, "y": year2, "c": cmp_code, "b": brn_code, "d": dcd},
    )
    return new_no


def preview_next_doc_no(
    db: Session,
    company_code: str = "99",
    branch_code: str = "00",
    gl_period: Optional[str] = None,
    doc_date: Optional[str] = None,
) -> Dict[str, Any]:
    now = datetime.now()
    fallback_mm, fallback_yy = now.month, now.year % 100
    if doc_date:
        parts = parse_dmy_parts(doc_date)
        if parts:
            fallback_mm, fallback_yy = parts[1], parts[2]
    mm, yy = parse_gl_period(gl_period, fallback_mm, fallback_yy)
    nxt = _peek_next_biknb1(db, s_trim(company_code) or "99", s_trim(branch_code) or "00", "221", yy, mm)
    return {
        "doc_code": "221",
        "next_doc_no": nxt,
        "next_doc_no_formatted": format_doc_no(nxt),
        "gl_period": f"{mm:02d}/{yy:02d}",
        "month": mm,
        "year2": yy,
    }


def _evaluate_3layer_guard(
    db: Session,
    cmp_code: str,
    brn_code: str,
    doc_code: str,
    doc_no: int,
    lines: List[Dict[str, Any]],
) -> Tuple[bool, bool, str]:
    """
    3-Layer Edit/Cancel Guard for ICM270C:
    1) Status in BIKIT2 is 'A'
    2) Destination BIKIM1 stock at TWHIT2 still holds QT1 >= QT1IT2 and QT2 >= QT2IT2
    3) No subsequent active BIKIT2 movement on SERIT2 after this document (IDTIT2 > doc_date or same date with DNOIT2 > doc_no)
    """
    if not lines:
        return False, False, "ไม่พบรายการรถยนต์ในเอกสาร"
    for ln in lines:
        sts = s_trim(ln.get("status")) or "A"
        if sts != "A":
            return False, False, "เอกสารถูกยกเลิกไปแล้ว"

    for ln in lines:
        ser = s_trim(ln.get("chassis_no"))
        itn = s_trim(ln.get("item_code"))
        col = s_trim(ln.get("color_code"))
        twh = s_trim(ln.get("to_warehouse"))
        qt1 = to_float(ln.get("qty"))
        qt2 = to_float(ln.get("qty2"))
        doc_dt = int(ln.get("doc_date") or 0)

        im1 = db.execute(
            text("""
                SELECT COALESCE("QT1IM1", 0) AS qt1, COALESCE("QT2IM1", 0) AS qt2
                FROM iszdta."BIKIM1"
                WHERE TRIM("CMPIM1") = :cmp AND TRIM("WHSIM1") = :whs
                  AND TRIM("ITNIM1") = :itn AND TRIM("COLIM1") = :col AND TRIM("SERIM1") = :ser
                  AND COALESCE(NULLIF(TRIM("STSIM1"), ''), 'A') = 'A'
                LIMIT 1
            """),
            {"cmp": cmp_code, "whs": twh, "itn": itn, "col": col, "ser": ser},
        ).mappings().fetchone()
        if not im1 or to_float(im1["qt1"]) < qt1 or to_float(im1["qt2"]) < qt2:
            return False, False, f"รถหมายเลขคัสซี {ser} ถูกโอนย้ายหรือตัดสต็อกออกจากคลัง {twh} แล้ว"

        later = db.execute(
            text("""
                SELECT TRIM("DCDIT2") AS dcd, "DNOIT2" AS dno
                FROM iszdta."BIKIT2"
                WHERE TRIM("CMPIT2") = :cmp AND TRIM("SERIT2") = :ser
                  AND COALESCE(NULLIF(TRIM("STSIT2"), ''), 'A') = 'A'
                  AND NOT (TRIM("BRNIT2") = :brn AND TRIM("DCDIT2") = :dcd AND "DNOIT2" = :dno)
                  AND ("IDTIT2" > :dt OR ("IDTIT2" = :dt AND "DNOIT2" > :dno))
                LIMIT 1
            """),
            {"cmp": cmp_code, "ser": ser, "brn": brn_code, "dcd": doc_code, "dno": doc_no, "dt": doc_dt},
        ).mappings().fetchone()
        if later:
            return False, False, f"มีเอกสารเคลื่อนไหวลำดับถัดไปสำหรับรถคัสซี {ser} แล้ว"

        po502 = db.execute(
            text("""
                SELECT "ORDOM3", COALESCE("QO1OM3", 0) AS qo1, COALESCE("QR1OM3", 0) AS qr1
                FROM iszdta."BIKOM3"
                WHERE TRIM("CMPOM3") = :cmp AND TRIM("BRNOM3") = :brn
                  AND TRIM("DCDOM3") = '502' AND TRIM("SEROM3") = :ser AND "ODTOM3" = :dt
                  AND COALESCE(NULLIF(TRIM("STSOM3"), ''), 'A') = 'A'
                LIMIT 1
            """),
            {"cmp": cmp_code, "brn": brn_code, "ser": ser, "dt": doc_dt},
        ).mappings().fetchone()
        if po502 and to_float(po502["qo1"]) != to_float(po502["qr1"]):
            return True, False, f"ใบสั่งซื้อพ่นกันสนิม #{format_doc_no(po502['ORDOM3'])} ถูกรับบริการแล้ว"

    return True, True, ""


def list_icm270c_documents(
    db: Session,
    company_code: Optional[str] = "99",
    branch_code: Optional[str] = "ALL",
    to_warehouse: Optional[str] = "ALL",
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    status: Optional[str] = "ALL",
    action_filter: Optional[str] = "ALL",
    search: Optional[str] = None,
    limit: int = 500,
    offset: int = 0,
) -> Dict[str, Any]:
    conds = [
        'TRIM(it2."DCDIT2") = \'221\'',
        'TRIM(it2."MOVIT2") = \'01\'',
        'MOD(COALESCE(it2."SEQIT2", 0)::int, 10) = 0',
        'TRIM(COALESCE(it2."FWHIT2", \'\')) = \'GD1\'',
        'TRIM(COALESCE(it2."TWHIT2", \'\')) != \'W99\'',
        'COALESCE(NULLIF(TRIM(it2."FOMIT2"), \'\'), \'1\') = \'1\'',
    ]
    params: Dict[str, Any] = {}

    if company_code and s_trim(company_code) not in ("", "ALL"):
        conds.append('TRIM(it2."CMPIT2") = :cmp')
        params["cmp"] = s_trim(company_code)
    if branch_code and s_trim(branch_code) not in ("", "ALL"):
        conds.append('TRIM(it2."BRNIT2") = :brn')
        params["brn"] = s_trim(branch_code)
    if to_warehouse and s_trim(to_warehouse) not in ("", "ALL"):
        conds.append('TRIM(it2."TWHIT2") = :twh')
        params["twh"] = s_trim(to_warehouse)

    df = parse_dmy_parts(date_from)
    if df:
        conds.append('it2."IDTIT2" >= :df')
        params["df"] = to_yymmdd_int(*df)
    dt = parse_dmy_parts(date_to)
    if dt:
        conds.append('it2."IDTIT2" <= :dt')
        params["dt"] = to_yymmdd_int(*dt)

    st_filter = s_trim(status).upper()
    if st_filter in ("A", "I"):
        conds.append('COALESCE(NULLIF(TRIM(it2."STSIT2"), \'\'), \'A\') = :sts')
        params["sts"] = st_filter

    if search and s_trim(search):
        q_raw = s_trim(search)
        params["q"] = f"%{q_raw}%"
        params["q_num"] = q_raw.lstrip("0") or q_raw
        conds.append("""(
            CAST(it2."DNOIT2" AS TEXT) ILIKE :q
            OR LPAD(CAST(it2."DNOIT2" AS TEXT), 6, '0') ILIKE :q
            OR TRIM(it2."SERIT2") ILIKE :q
            OR TRIM(it2."ITNIT2") ILIKE :q
            OR TRIM(COALESCE(pm1."TN1PM1", '')) ILIKE :q
            OR TRIM(COALESCE(sty."SNOSTY", '')) ILIKE :q
            OR TRIM(COALESCE(it2."RDNIT2", '')) ILIKE :q
            OR TRIM(COALESCE(it2."DESIT2", '')) ILIKE :q
        )""")

    sql = text(f"""
        SELECT
            COALESCE(NULLIF(TRIM(it2."STSIT2"), ''), 'A') AS status,
            TRIM(it2."CMPIT2") AS company_code,
            TRIM(it2."BRNIT2") AS branch_code,
            TRIM(it2."DCDIT2") AS doc_code,
            it2."DNOIT2" AS doc_no,
            it2."SEQIT2" AS seq_no,
            it2."IDTIT2" AS doc_date,
            TRIM(it2."FWHIT2") AS from_warehouse,
            COALESCE(NULLIF(TRIM(wf."TNMCDE"), ''), TRIM(it2."FWHIT2")) AS from_warehouse_name,
            TRIM(it2."TWHIT2") AS to_warehouse,
            COALESCE(NULLIF(TRIM(wt."TNMCDE"), ''), TRIM(it2."TWHIT2")) AS to_warehouse_name,
            TRIM(it2."ITNIT2") AS item_code,
            COALESCE(NULLIF(TRIM(pm1."TN1PM1"), ''), TRIM(it2."ITNIT2")) AS item_name,
            COALESCE(NULLIF(TRIM(pm1."UT1PM1"), ''), 'คัน') AS unit_name,
            TRIM(COALESCE(pm1."ITCPM1", '')) AS item_category,
            TRIM(it2."COLIT2") AS color_code,
            COALESCE(NULLIF(TRIM(col."TNMCDE"), ''), TRIM(it2."COLIT2")) AS color_name,
            TRIM(it2."SERIT2") AS chassis_no,
            TRIM(COALESCE(sty."SNOSTY", '')) AS engine_no,
            COALESCE(it2."QT1IT2", 0) AS qty,
            COALESCE(it2."QT2IT2", 0) AS qty2,
            COALESCE(it2."CT1IT2", 0) AS cost1,
            COALESCE(it2."CT2IT2", 0) AS cost2,
            TRIM(COALESCE(it2."RDNIT2", '')) AS ref_doc_no,
            COALESCE(it2."RDTIT2", 0) AS ref_doc_date,
            TRIM(COALESCE(it2."NA1IT2", '')) AS equipment_1,
            TRIM(COALESCE(it2."NA2IT2", '')) AS equipment_2,
            TRIM(COALESCE(it2."DESIT2", '')) AS description,
            TRIM(COALESCE(it2."PRTIT2", 'N')) AS printed_flag
        FROM iszdta."BIKIT2" it2
        LEFT JOIN iszdta."BIKPM1" pm1 ON TRIM(pm1."ITNPM1") = TRIM(it2."ITNIT2")
        LEFT JOIN iszdta."BIKSTY" sty ON TRIM(sty."SERSTY") = TRIM(it2."SERIT2")
        LEFT JOIN iszdta."BIKCDE" wf ON TRIM(wf."CIDCDE") = 'WH' AND TRIM(wf."CNOCDE") = TRIM(it2."FWHIT2")
        LEFT JOIN iszdta."BIKCDE" wt ON TRIM(wt."CIDCDE") = 'WH' AND TRIM(wt."CNOCDE") = TRIM(it2."TWHIT2")
        LEFT JOIN iszdta."BIKCDE" col ON TRIM(col."CIDCDE") = 'IC' AND TRIM(col."CNOCDE") = TRIM(it2."COLIT2")
        WHERE {' AND '.join(conds)}
        ORDER BY it2."IDTIT2" DESC, it2."DNOIT2" DESC, it2."SEQIT2" ASC
    """)
    rows = db.execute(sql, params).mappings().fetchall()

    # Group by composite 4-level key (CMP, BRN, DCD, DNO)
    grouped: Dict[Tuple[str, str, str, int], Dict[str, Any]] = {}
    for r in rows:
        cmp_c = s_trim(r["company_code"])
        brn_c = s_trim(r["branch_code"])
        dcd_c = s_trim(r["doc_code"])
        dno_i = int(r["doc_no"])
        key = (cmp_c, brn_c, dcd_c, dno_i)
        cost_val = round(to_float(r["cost1"]) + to_float(r["cost2"]), 2)
        ln_obj = {
            "status": s_trim(r["status"]) or "A",
            "seq_no": int(r["seq_no"] or 10),
            "doc_date": int(r["doc_date"] or 0),
            "item_code": s_trim(r["item_code"]),
            "item_name": s_trim(r["item_name"]),
            "color_code": s_trim(r["color_code"]),
            "color_name": s_trim(r["color_name"]),
            "chassis_no": s_trim(r["chassis_no"]),
            "engine_no": s_trim(r["engine_no"]),
            "to_warehouse": s_trim(r["to_warehouse"]),
            "qty": to_float(r["qty"]),
            "qty2": to_float(r["qty2"]),
            "unit_cost": cost_val,
            "item_category": s_trim(r["item_category"]),
        }
        if key not in grouped:
            grouped[key] = {
                "status": s_trim(r["status"]) or "A",
                "company_code": cmp_c,
                "branch_code": brn_c,
                "doc_code": dcd_c,
                "doc_no": dno_i,
                "doc_no_formatted": format_doc_no(dno_i),
                "doc_date": int(r["doc_date"] or 0),
                "doc_date_formatted": format_as400_yymmdd(r["doc_date"]),
                "from_warehouse": s_trim(r["from_warehouse"]),
                "from_warehouse_name": s_trim(r["from_warehouse_name"]),
                "to_warehouse": s_trim(r["to_warehouse"]),
                "to_warehouse_name": s_trim(r["to_warehouse_name"]),
                "chassis_no": s_trim(r["chassis_no"]),
                "engine_no": s_trim(r["engine_no"]),
                "item_code": s_trim(r["item_code"]),
                "item_name": s_trim(r["item_name"]),
                "color_code": s_trim(r["color_code"]),
                "color_name": s_trim(r["color_name"]),
                "ref_doc_no": s_trim(r["ref_doc_no"]),
                "ref_doc_date": int(r["ref_doc_date"] or 0),
                "ref_doc_date_formatted": format_as400_yymmdd(r["ref_doc_date"]),
                "equipment_1": s_trim(r["equipment_1"]),
                "equipment_2": s_trim(r["equipment_2"]),
                "description": s_trim(r["description"]),
                "printed": s_trim(r["printed_flag"]) == "Y",
                "total_qty": to_float(r["qty"]),
                "total_amount": cost_val,
                "line_count": 1,
                "supports_rustproof": s_trim(r["item_category"]) not in ("2", "3", "6"),
                "_lines": [ln_obj],
            }
        else:
            g = grouped[key]
            g["total_qty"] += to_float(r["qty"])
            g["total_amount"] = round(g["total_amount"] + cost_val, 2)
            g["line_count"] += 1
            if s_trim(r["item_category"]) not in ("2", "3", "6"):
                g["supports_rustproof"] = True
            g["_lines"].append(ln_obj)

    all_items: List[Dict[str, Any]] = []
    act_f = s_trim(action_filter).upper()
    for key, g in grouped.items():
        cmp_c, brn_c, dcd_c, dno_i = key
        lines = g.pop("_lines")
        can_edit, can_cancel, guard_reason = _evaluate_3layer_guard(db, cmp_c, brn_c, dcd_c, dno_i, lines)
        g["can_edit"] = can_edit
        g["can_cancel"] = can_cancel
        g["guard_reason"] = guard_reason
        if act_f == "CAN_EDIT" and not (can_edit and can_cancel):
            continue
        if act_f == "VIEW_ONLY" and (can_edit and can_cancel):
            continue
        all_items.append(g)

    total = len(all_items)
    total_qty = sum(x["total_qty"] for x in all_items)
    total_amount = round(sum(x["total_amount"] for x in all_items), 2)
    sliced = all_items[offset: offset + limit] if limit > 0 else all_items
    return {
        "items": sliced,
        "total": total,
        "total_qty": total_qty,
        "total_amount": total_amount,
    }


def get_icm270c_detail(
    db: Session,
    doc_code: str,
    doc_no: int,
    company_code: Optional[str] = "99",
    branch_code: Optional[str] = "00",
) -> Dict[str, Any]:
    clean_dcd = s_trim(doc_code) or "221"
    cmp_c = s_trim(company_code)
    brn_c = s_trim(branch_code)

    conds = [
        'TRIM(it2."DCDIT2") = :dcd',
        'it2."DNOIT2" = :dno',
        'TRIM(it2."MOVIT2") = \'01\'',
        'TRIM(COALESCE(it2."FWHIT2", \'\')) = \'GD1\'',
        'TRIM(COALESCE(it2."TWHIT2", \'\')) != \'W99\'',
        'COALESCE(NULLIF(TRIM(it2."FOMIT2"), \'\'), \'1\') = \'1\'',
    ]
    params: Dict[str, Any] = {"dcd": clean_dcd, "dno": doc_no}
    if cmp_c and cmp_c != "ALL":
        conds.append('TRIM(it2."CMPIT2") = :cmp')
        params["cmp"] = cmp_c
    if brn_c and brn_c != "ALL":
        conds.append('TRIM(it2."BRNIT2") = :brn')
        params["brn"] = brn_c

    sql = text(f"""
        SELECT
            COALESCE(NULLIF(TRIM(it2."STSIT2"), ''), 'A') AS status,
            TRIM(it2."CMPIT2") AS company_code,
            COALESCE(NULLIF(TRIM(cm."TNMCDE"), ''), TRIM(it2."CMPIT2")) AS company_name,
            TRIM(it2."BRNIT2") AS branch_code,
            COALESCE(NULLIF(TRIM(bn."TNMCDE"), ''), TRIM(it2."BRNIT2")) AS branch_name,
            TRIM(it2."DCDIT2") AS doc_code,
            it2."DNOIT2" AS doc_no,
            it2."SEQIT2" AS seq_no,
            it2."IDTIT2" AS doc_date,
            TRIM(it2."FWHIT2") AS from_warehouse,
            COALESCE(NULLIF(TRIM(wf."TNMCDE"), ''), TRIM(it2."FWHIT2")) AS from_warehouse_name,
            TRIM(it2."TWHIT2") AS to_warehouse,
            COALESCE(NULLIF(TRIM(wt."TNMCDE"), ''), TRIM(it2."TWHIT2")) AS to_warehouse_name,
            TRIM(it2."ITNIT2") AS item_code,
            COALESCE(NULLIF(TRIM(pm1."TN1PM1"), ''), TRIM(it2."ITNIT2")) AS item_name,
            COALESCE(NULLIF(TRIM(pm1."UT1PM1"), ''), 'คัน') AS unit_name,
            TRIM(COALESCE(pm1."ITCPM1", '')) AS item_category,
            TRIM(it2."COLIT2") AS color_code,
            COALESCE(NULLIF(TRIM(col."TNMCDE"), ''), TRIM(it2."COLIT2")) AS color_name,
            TRIM(it2."SERIT2") AS chassis_no,
            TRIM(COALESCE(sty."SNOSTY", '')) AS engine_no,
            COALESCE(it2."QT1IT2", 0) AS qty,
            COALESCE(it2."QT2IT2", 0) AS qty2,
            COALESCE(it2."CT1IT2", 0) AS cost1,
            COALESCE(it2."CT2IT2", 0) AS cost2,
            COALESCE(it2."TRAIT2", 0) AS transport_amount,
            TRIM(COALESCE(it2."RDNIT2", '')) AS ref_doc_no,
            COALESCE(it2."RDTIT2", 0) AS ref_doc_date,
            TRIM(COALESCE(it2."NA1IT2", '')) AS equipment_1,
            TRIM(COALESCE(it2."NA2IT2", '')) AS equipment_2,
            TRIM(COALESCE(it2."DESIT2", '')) AS description,
            TRIM(COALESCE(it2."PRTIT2", 'N')) AS printed_flag,
            TRIM(COALESCE(it2."USRIT2", '')) AS created_by
        FROM iszdta."BIKIT2" it2
        LEFT JOIN iszdta."BIKPM1" pm1 ON TRIM(pm1."ITNPM1") = TRIM(it2."ITNIT2")
        LEFT JOIN iszdta."BIKSTY" sty ON TRIM(sty."SERSTY") = TRIM(it2."SERIT2")
        LEFT JOIN iszdta."BIKCDE" cm ON TRIM(cm."CIDCDE") = 'CM' AND TRIM(cm."CNOCDE") = TRIM(it2."CMPIT2")
        LEFT JOIN iszdta."BIKCDE" bn ON TRIM(bn."CIDCDE") = 'BN' AND TRIM(bn."CNOCDE") = (TRIM(it2."CMPIT2") || TRIM(it2."BRNIT2"))
        LEFT JOIN iszdta."BIKCDE" wf ON TRIM(wf."CIDCDE") = 'WH' AND TRIM(wf."CNOCDE") = TRIM(it2."FWHIT2")
        LEFT JOIN iszdta."BIKCDE" wt ON TRIM(wt."CIDCDE") = 'WH' AND TRIM(wt."CNOCDE") = TRIM(it2."TWHIT2")
        LEFT JOIN iszdta."BIKCDE" col ON TRIM(col."CIDCDE") = 'IC' AND TRIM(col."CNOCDE") = TRIM(it2."COLIT2")
        WHERE {' AND '.join(conds)}
        ORDER BY it2."SEQIT2" ASC
    """)
    rows = db.execute(sql, params).mappings().fetchall()
    if not rows:
        raise HTTPException(status_code=404, detail=f"ไม่พบเอกสารรับรถจากขนส่งเลขที่ {format_doc_no(doc_no)}")

    first = dict(rows[0])
    cmp_val = s_trim(first["company_code"])
    brn_val = s_trim(first["branch_code"])
    dt_num = int(first["doc_date"] or 0)
    dt_str = str(dt_num).zfill(6) if dt_num else ""
    yy2 = int(dt_str[0:2]) if len(dt_str) == 6 else (datetime.now().year % 100)
    mm2 = int(dt_str[2:4]) if len(dt_str) == 6 else datetime.now().month
    dd2 = int(dt_str[4:6]) if len(dt_str) == 6 else datetime.now().day
    thai_month = get_thai_month_name(db, mm2)

    items: List[Dict[str, Any]] = []
    rustproof_pos: List[Dict[str, Any]] = []
    total_qty = 0.0
    total_cost = 0.0

    for r in rows:
        cost_val = round(to_float(r["cost1"]) + to_float(r["cost2"]), 2)
        q_val = to_float(r["qty"])
        total_qty += q_val
        total_cost = round(total_cost + cost_val, 2)
        ser = s_trim(r["chassis_no"])
        itc = s_trim(r["item_category"])

        po_row = db.execute(
            text("""
                SELECT "ORDOM3", TRIM("PRDOM3") AS prd, TRIM("VNOOM3") AS vno,
                       COALESCE("UC1OM3", 0) AS uc1, COALESCE(NULLIF(TRIM("STSOM3"), ''), 'A') AS sts
                FROM iszdta."BIKOM3"
                WHERE TRIM("CMPOM3") = :cmp AND TRIM("BRNOM3") = :brn
                  AND TRIM("DCDOM3") = '502' AND TRIM("SEROM3") = :ser AND "ODTOM3" = :dt
                ORDER BY "ORDOM3" DESC LIMIT 1
            """),
            {"cmp": cmp_val, "brn": brn_val, "ser": ser, "dt": dt_num},
        ).mappings().fetchone()
        if po_row:
            rustproof_pos.append({
                "po_doc_code": "502",
                "po_no": int(po_row["ORDOM3"]),
                "po_no_formatted": format_doc_no(po_row["ORDOM3"]),
                "item_code": s_trim(po_row["prd"]),
                "vendor_code": s_trim(po_row["vno"]),
                "unit_cost": to_float(po_row["uc1"]),
                "status": s_trim(po_row["sts"]),
                "chassis_no": ser,
            })

        items.append({
            "status": s_trim(r["status"]) or "A",
            "seq_no": int(r["seq_no"] or 10),
            "doc_date": dt_num,
            "item_code": s_trim(r["item_code"]),
            "item_name": s_trim(r["item_name"]),
            "unit_name": s_trim(r["unit_name"]) or "คัน",
            "item_category": itc,
            "color_code": s_trim(r["color_code"]),
            "color_name": s_trim(r["color_name"]),
            "chassis_no": ser,
            "engine_no": s_trim(r["engine_no"]),
            "to_warehouse": s_trim(r["to_warehouse"]),
            "qty": q_val,
            "qty2": to_float(r["qty2"]),
            "unit_cost": cost_val,
            "will_create_rustproof_po": itc not in ("2", "3", "6"),
        })

    can_edit, can_cancel, guard_reason = _evaluate_3layer_guard(db, cmp_val, brn_val, clean_dcd, doc_no, items)

    gl_rows_raw = db.execute(
        text("""
            SELECT COALESCE(NULLIF(TRIM(gt."STSGT1"), ''), 'A') AS status,
                   gt."SEQGT1" AS seq_no,
                   TRIM(gt."AGPGT1") || '-' || TRIM(gt."ASGGT1") || '-' || LPAD(TRIM(COALESCE(gt."ATPGT1", '00')), 2, '0') || '-' || LPAD(TRIM(COALESCE(gt."ARNGT1", '00')), 2, '0') AS account_code,
                   COALESCE(NULLIF(TRIM(ac."TNMAC1"), ''), TRIM(COALESCE(gt."NARGT1", ''))) AS account_name,
                   TRIM(gt."DCRGT1") AS dcr,
                   COALESCE(gt."AMTGT1", 0) AS amount,
                   CASE WHEN TRIM(gt."DCRGT1") = 'D' THEN COALESCE(gt."AMTGT1", 0.0) ELSE 0.0 END AS debit,
                   CASE WHEN TRIM(gt."DCRGT1") = 'C' THEN COALESCE(gt."AMTGT1", 0.0) ELSE 0.0 END AS credit,
                   TRIM(COALESCE(gt."NARGT1", '')) AS narration,
                   TRIM(COALESCE(gt."PFXGT1", '')) AS prefix_code
            FROM iszdta."GSKGT1" gt
            LEFT JOIN LATERAL (
                SELECT ac1."TNMAC1"
                FROM iszdta."GSKAC1" ac1
                WHERE TRIM(ac1."AGPAC1") = TRIM(gt."AGPGT1")
                  AND TRIM(ac1."ASGAC1") = TRIM(gt."ASGGT1")
                  AND LPAD(TRIM(COALESCE(ac1."ATPAC1", '00')), 2, '0') = LPAD(TRIM(COALESCE(gt."ATPGT1", '00')), 2, '0')
                  AND LPAD(TRIM(COALESCE(ac1."ARNAC1", '00')), 2, '0') = LPAD(TRIM(COALESCE(gt."ARNGT1", '00')), 2, '0')
                ORDER BY CASE WHEN TRIM(ac1."CMPAC1") = TRIM(gt."CMPGT1") THEN 0 ELSE 1 END
                LIMIT 1
            ) ac ON TRUE
            WHERE TRIM(gt."CMPGT1") = :cmp AND TRIM(gt."BRNGT1") = :brn
              AND gt."YARGT1" = :yar AND gt."PRDGT1" = :prd AND TRIM(gt."DCDGT1") = '422' AND gt."DNOGT1" = :dno
            ORDER BY gt."SEQGT1" ASC
        """),
        {"cmp": cmp_val, "brn": brn_val, "yar": yy2, "prd": mm2, "dno": doc_no},
    ).mappings().fetchall()

    gl_entries: List[Dict[str, Any]] = []
    for g in gl_rows_raw:
        item = dict(g)
        raw_pfx = s_trim(item.get("prefix_code"))
        if len(raw_pfx) >= 4 and "-" not in raw_pfx:
            item["prefix_code"] = f"{raw_pfx[:2]}-{raw_pfx[2:]}"
        elif not raw_pfx:
            item["prefix_code"] = f"{brn_val}-01"
        item["amount"] = to_float(item.get("amount"))
        item["debit"] = to_float(item.get("debit"))
        item["credit"] = to_float(item.get("credit"))
        gl_entries.append(item)

    return {
        "status": s_trim(first["status"]) or "A",
        "company_code": cmp_val,
        "company_name": s_trim(first["company_name"]),
        "branch_code": brn_val,
        "branch_name": s_trim(first["branch_name"]),
        "doc_code": clean_dcd,
        "doc_no": int(first["doc_no"]),
        "doc_no_formatted": format_doc_no(first["doc_no"]),
        "gl_period": f"{mm2:02d}/{yy2:02d}",
        "doc_date": dt_num,
        "doc_date_formatted": format_as400_yymmdd(dt_num),
        "doc_day": dd2,
        "doc_thai_month_year": f"{thai_month} ค.ศ. 20{yy2:02d}" if thai_month else "",
        "from_warehouse": s_trim(first["from_warehouse"]),
        "from_warehouse_name": s_trim(first["from_warehouse_name"]),
        "to_warehouse": s_trim(first["to_warehouse"]),
        "to_warehouse_name": s_trim(first["to_warehouse_name"]),
        "transport_amount": to_float(first["transport_amount"]),
        "ref_doc_no": s_trim(first["ref_doc_no"]),
        "ref_doc_date": int(first["ref_doc_date"] or 0),
        "ref_doc_date_formatted": format_as400_yymmdd(first["ref_doc_date"]),
        "equipment_1": s_trim(first["equipment_1"]),
        "equipment_2": s_trim(first["equipment_2"]),
        "description": s_trim(first["description"]),
        "printed": s_trim(first["printed_flag"]) == "Y",
        "created_by": s_trim(first["created_by"]),
        "total_qty": total_qty,
        "total_amount": total_cost,
        "can_edit": can_edit,
        "can_cancel": can_cancel,
        "guard_reason": guard_reason,
        "supports_rustproof": any(it["will_create_rustproof_po"] for it in items) or len(rustproof_pos) > 0,
        "rustproof_pos": rustproof_pos,
        "items": items,
        "gl_entries": gl_entries,
    }


def _lookup_pm4_accounts(db: Session, cmp_code: str, typ: str, item_code: str) -> Tuple[str, str]:
    rows = db.execute(
        text("""
            SELECT TRIM("FTNPM4") AS ftn, TRIM("TTNPM4") AS ttn,
                   TRIM("AC1PM4") AS ac1, TRIM("AC2PM4") AS ac2
            FROM iszdta."GSKPM4"
            WHERE TRIM("CMPPM4") = :cmp AND TRIM("TYPPM4") = :typ
            ORDER BY "LVLPM4" ASC
        """),
        {"cmp": cmp_code, "typ": typ},
    ).mappings().fetchall()
    prd = s_trim(item_code)
    for r in rows:
        ftn, ttn = s_trim(r["ftn"]), s_trim(r["ttn"])
        if ftn <= prd <= ttn:
            return s_trim(r["ac1"]), s_trim(r["ac2"])
    if rows:
        return s_trim(rows[0]["ac1"]), s_trim(rows[0]["ac2"])
    return ("072100", "912100") if typ == "PUR" else ("912101", "072101")


def _lookup_pm3_account(db: Session, cmp_code: str, vno: str, item_code: str) -> str:
    rows = db.execute(
        text("""
            SELECT TRIM("FVNPM3") AS fvn, TRIM("TVNPM3") AS tvn,
                   TRIM("FTNPM3") AS ftn, TRIM("TTNPM3") AS ttn,
                   TRIM("ACCPM3") AS acc
            FROM iszdta."GSKPM3"
            WHERE TRIM("CMPPM3") = :cmp
            ORDER BY "LVLPM3" ASC
        """),
        {"cmp": cmp_code},
    ).mappings().fetchall()
    v_clean = s_trim(vno)
    p_clean = s_trim(item_code)
    for r in rows:
        if s_trim(r["fvn"]) <= v_clean <= s_trim(r["tvn"]) and s_trim(r["ftn"]) <= p_clean <= s_trim(r["ttn"]):
            acc = s_trim(r["acc"])
            if acc:
                return acc
    return "911101"


def _write_gl_422_line(
    db: Session,
    cmp_code: str,
    brn_code: str,
    year2: int,
    month: int,
    doc_no: int,
    doc_date_yymmdd: int,
    pfx: str,
    dcr: str,
    acc_code: str,
    amount: float,
    narration: str,
    user_id: str,
    udt: int,
    tim: int,
) -> None:
    row_seq = db.execute(
        text("""
            SELECT COALESCE(MAX("SEQGT1"), 0) + 1 AS nxt
            FROM iszdta."GSKGT1"
            WHERE "YARGT1" = :yar AND TRIM("CMPGT1") = :cmp AND TRIM("BRNGT1") = :brn
              AND "PRDGT1" = :prd AND TRIM("DCDGT1") = '422' AND "DNOGT1" = :dno
              AND COALESCE(NULLIF(TRIM("STSGT1"), ''), 'A') = 'A'
        """),
        {"yar": year2, "cmp": cmp_code, "brn": brn_code, "prd": month, "dno": doc_no},
    ).mappings().fetchone()
    seq = int(row_seq["nxt"]) if row_seq and row_seq["nxt"] else 1
    acc = s_trim(acc_code).ljust(7)
    agp, asg, atp, arn = acc[0:1], acc[1:2], acc[2:4], acc[4:7].strip()
    nar = narration[:60]
    params = {
        "cmp": cmp_code, "brn": brn_code, "yar": year2, "prd": month,
        "dcd": "422", "dno": doc_no, "seq": seq, "ddt": doc_date_yymmdd,
        "nar": nar, "rno": str(doc_no), "pfx": pfx, "agp": agp, "asg": asg,
        "atp": atp, "arn": arn, "dcr": dcr, "amt": round(amount, 2),
        "usr": user_id[:10], "udt": udt, "tim": tim,
    }
    db.execute(text("""
        INSERT INTO iszdta."GSKGT1" (
            "STSGT1", "YARGT1", "CMPGT1", "BRNGT1", "PRDGT1", "DCDGT1", "DNOGT1", "SEQGT1",
            "BATGT1", "DDTGT1", "NARGT1", "RVCGT1", "RCDGT1", "RNOGT1", "RSQGT1", "RDTGT1",
            "PFXGT1", "AGPGT1", "ASGGT1", "ATPGT1", "ARNGT1", "DCRGT1", "AMTGT1",
            "VATGT1", "LNKGT1", "USRGT1", "UDTGT1", "TIMGT1"
        ) VALUES (
            'A', :yar, :cmp, :brn, :prd, :dcd, :dno, :seq,
            0, :ddt, :nar, '', :dcd, :rno, :seq, :ddt,
            :pfx, :agp, :asg, :atp, :arn, :dcr, :amt,
            'N', 'N', :usr, :udt, :tim
        )
    """), params)
    db.execute(text("""
        INSERT INTO iszdta."GSKGMM" (
            "STSGMM", "YARGMM", "CMPGMM", "BRNGMM", "PRDGMM", "DCDGMM", "DNOGMM", "SEQGMM",
            "BATGMM", "DDTGMM", "NARGMM", "RVCGMM", "RCDGMM", "RNOGMM", "RSQGMM", "RDTGMM",
            "PFXGMM", "AGPGMM", "ASGGMM", "ATPGMM", "ARNGMM", "DCRGMM", "AMTGMM",
            "VATGMM", "LNKGMM", "USRGMM", "UDTGMM", "TIMGMM"
        ) VALUES (
            'A', :yar, :cmp, :brn, :prd, :dcd, :dno, :seq,
            0, :ddt, :nar, '', :dcd, :rno, :seq, :ddt,
            :pfx, :agp, :asg, :atp, :arn, :dcr, :amt,
            'N', 'N', :usr, :udt, :tim
        )
    """), params)


def _create_rustproof_po_502(
    db: Session,
    cmp_code: str,
    brn_code: str,
    year2: int,
    month: int,
    doc_date_yymmdd: int,
    chassis_no: str,
    user_id: str,
) -> int:
    """Create PO 502 in BIKOM3/BIKOT3 per ICM115.src RTNOM3 (L358-533)."""
    po_no = _next_biknb1_for_update(db, cmp_code, brn_code, "502", year2, month)
    vno = "74194"
    vm1 = db.execute(
        text('SELECT "REGVM1", "AREVM1", "SUBVM1", "AMPVM1", "VTPVM1", "CPSVM1" FROM iszdta."BIKVM1" WHERE TRIM("VNOVM1") = :v LIMIT 1'),
        {"v": vno},
    ).mappings().fetchone()
    po_prd = "CP105001" if brn_code == "00" else "CP105004"
    pm1 = db.execute(
        text('SELECT COALESCE("UC1PM1", 0) AS uc1, COALESCE("UC2PM1", 0) AS uc2 FROM iszdta."BIKPM1" WHERE TRIM("ITNPM1") = :p LIMIT 1'),
        {"p": po_prd},
    ).mappings().fetchone()
    uc1 = to_float(pm1["uc1"]) if pm1 and to_float(pm1["uc1"]) > 0 else 800.0
    uc2 = to_float(pm1["uc2"]) if pm1 else 0.0

    params = {
        "yar": year2, "cmp": cmp_code, "brn": brn_code, "dcd": "502", "ord": po_no,
        "odt": doc_date_yymmdd, "dep": "01", "vno": vno,
        "reg": s_trim(vm1["REGVM1"]) if vm1 else "",
        "are": s_trim(vm1["AREVM1"]) if vm1 else "",
        "sub": s_trim(vm1["SUBVM1"]) if vm1 else "",
        "amp": s_trim(vm1["AMPVM1"]) if vm1 else "00",
        "vtp": s_trim(vm1["VTPVM1"]) if vm1 else "16",
        "cps": s_trim(vm1["CPSVM1"]) if vm1 else "",
        "prd": po_prd, "uc1": uc1, "uc2": uc2, "ser": chassis_no[:20], "usr": user_id[:10],
    }
    db.execute(text("""
        INSERT INTO iszdta."BIKOM3" (
            "STSOM3", "YAROM3", "CMPOM3", "BRNOM3", "DCDOM3", "ORDOM3", "SEQOM3", "ODTOM3",
            "DEPOM3", "VNOOM3", "REGOM3", "AREOM3", "SUBOM3", "AMPOM3", "VTPOM3", "CPSOM3",
            "PPOOM3", "CRTOM3", "PRDOM3", "COLOM3", "STOOM3", "SBNOM3", "SDTOM3", "PRCOM3",
            "QO1OM3", "QO2OM3", "QR1OM3", "QR2OM3", "UC1OM3", "UC2OM3", "TWHOM3",
            "NTEOM3", "LCOM3", "CYTOM3", "CYROM3", "DS1OM3", "DS2OM3", "DS3OM3",
            "APROM3", "APPOM3", "PRTOM3", "ORTOM3", "SEROM3", "USROM3", "RECOM3"
        ) VALUES (
            'A', :yar, :cmp, :brn, :dcd, :ord, 1, :odt,
            :dep, :vno, :reg, :are, :sub, :amp, :vtp, :cps,
            '', 30, :prd, '', :cmp, :brn, 0, 'U',
            1, 0, 1, 0, :uc1, :uc2, 'W00',
            '', '', 'BHT', 1, '', '', '',
            '', '', 'Y', 'P', :ser, :usr, 'Y'
        )
    """), params)
    db.execute(text("""
        INSERT INTO iszdta."BIKOT3" (
            "STSOT3", "YAROT3", "CMPOT3", "BRNOT3", "DCDOT3", "ORDOT3", "SEQOT3", "ODTOT3",
            "DEPOT3", "VNOOT3", "REGOT3", "AREOT3", "SUBOT3", "AMPOT3", "VTPOT3", "CPSOT3",
            "PPOOT3", "CRTOT3", "PRDOT3", "COLOT3", "STOOT3", "SBNOT3", "SDTOT3", "PRCOT3",
            "QO1OT3", "QO2OT3", "QR1OT3", "QR2OT3", "UC1OT3", "UC2OT3", "TWHOT3",
            "NTEOT3", "LCOT3", "CYTOT3", "CYROT3", "DS1OT3", "DS2OT3", "DS3OT3",
            "APROT3", "APPOT3", "PRTOT3", "ORTOT3", "SEROT3", "USROT3", "RECOT3"
        ) VALUES (
            'A', :yar, :cmp, :brn, :dcd, :ord, 1, :odt,
            :dep, :vno, :reg, :are, :sub, :amp, :vtp, :cps,
            '', 30, :prd, '', :cmp, :brn, 0, 'U',
            1, 0, 1, 0, :uc1, :uc2, 'W00',
            '', '', 'BHT', 1, '', '', '',
            '', '', 'Y', 'P', :ser, :usr, 'Y'
        )
    """), params)
    return po_no


def create_icm270c_document(db: Session, payload: Dict[str, Any], user_id: str = "SYSTEM") -> Dict[str, Any]:
    cmp_code = s_trim(payload.get("company_code")) or "99"
    brn_code = s_trim(payload.get("branch_code")) or "00"
    raw_twh = s_trim(payload.get("to_warehouse"))
    twh_code = (raw_twh or default_whs_for_branch(brn_code)).upper()
    fwh_code = "GD1"

    if not twh_code or len(twh_code) > 3:
        raise HTTPException(status_code=400, detail="รหัสคลังปลายทางไม่ถูกต้อง (ต้องระบุ 1–3 ตัวอักษร)")
    if twh_code in ("GD1", "GD2", "GD3", "W99"):
        raise HTTPException(status_code=400, detail=f"ไม่สามารถใช้คลัง {twh_code} เป็นคลังรับเข้าจากขนส่งได้")

    doc_date_str = s_trim(payload.get("doc_date"))
    d_parts = parse_dmy_parts(doc_date_str)
    if not d_parts or not validate_chkdte(*d_parts):
        raise HTTPException(status_code=400, detail="วันที่รับเข้าไม่ถูกต้อง กรุณาระบุในรูปแบบ วว/ดด/ปป")
    dd, mm, yy = d_parts
    doc_yymmdd = to_yymmdd_int(dd, mm, yy)

    perd_mm, perd_yy = parse_gl_period(payload.get("gl_period"), mm, yy)
    if mm != perd_mm or yy != perd_yy:
        raise HTTPException(
            status_code=400,
            detail=f"วันที่เอกสาร ({dd:02d}/{mm:02d}/{yy:02d}) ไม่ตรงกับงวดบัญชี ({perd_mm:02d}/{perd_yy:02d})",
        )

    # Validate CM, BN, BIKSBN, DA/211
    cm_ok = db.execute(
        text('SELECT 1 FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = \'CM\' AND TRIM("CNOCDE") = :c AND COALESCE(NULLIF(TRIM("STSCDE"),\'\'),\'A\')=\'A\' LIMIT 1'),
        {"c": cmp_code},
    ).scalar()
    if not cm_ok:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสบริษัท {cmp_code} ในระบบ")

    bn_ok = db.execute(
        text('SELECT 1 FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = \'BN\' AND TRIM("CNOCDE") = :b AND COALESCE(NULLIF(TRIM("STSCDE"),\'\'),\'A\')=\'A\' LIMIT 1'),
        {"b": f"{cmp_code}{brn_code}"},
    ).scalar()
    if not bn_ok:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสสาขา {brn_code} สำหรับบริษัท {cmp_code}")

    twh_ok = db.execute(
        text('SELECT 1 FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = \'WH\' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") = :w AND COALESCE(NULLIF(TRIM("STSCDE"),\'\'),\'A\')=\'A\' LIMIT 1'),
        {"w": twh_code},
    ).scalar()
    if not twh_ok:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสคลังปลายทาง {twh_code} ที่ใช้งานอยู่ในระบบ")

    sbn_rows = db.execute(
        text('SELECT TRIM("USRSBN") AS usr, TRIM("BRNSBN") AS brn FROM iszdta."BIKSBN" WHERE TRIM(COALESCE("USRSBN", \'\')) = :u'),
        {"u": s_trim(user_id)},
    ).mappings().fetchall()
    for sr in sbn_rows:
        if s_trim(sr["brn"]) and s_trim(sr["brn"]) != brn_code:
            raise HTTPException(status_code=403, detail=f"ผู้ใช้งานไม่มีสิทธิ์บันทึกเอกสารในสาขา {brn_code}")

    lock_row = db.execute(
        text('SELECT "VA1CDE" FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = \'DA\' AND TRIM("CNOCDE") = \'211\' LIMIT 1')
    ).mappings().fetchone()
    if lock_row and lock_row["VA1CDE"] and int(lock_row["VA1CDE"]) > 0:
        lp = parse_dmy_parts(format_as400_ddmmyy(lock_row["VA1CDE"]))
        if lp and doc_yymmdd < to_yymmdd_int(*lp):
            raise HTTPException(
                status_code=400,
                detail=f"วันที่เอกสารต้องไม่น้อยกว่าวันที่ปิดงวดระบบสินค้าคงคลัง ({format_as400_ddmmyy(lock_row['VA1CDE'])})",
            )

    ref_doc_no = s_trim(payload.get("ref_doc_no"))[:15]
    ref_date_yymmdd = 0
    if s_trim(payload.get("ref_doc_date")):
        rp = parse_dmy_parts(payload.get("ref_doc_date"))
        if not rp or not validate_chkdte(*rp):
            raise HTTPException(status_code=400, detail="วันที่เอกสารอ้างอิงไม่ถูกต้อง")
        ref_date_yymmdd = to_yymmdd_int(*rp)

    eq1 = s_trim(payload.get("equipment_1"))[:30]
    eq2 = s_trim(payload.get("equipment_2"))[:30]
    if not eq1 and not eq2:
        eq1 = "สมุดรับประกันและเครื่องมือ"
        eq2 = "ครบชุด"
    des = s_trim(payload.get("description"))[:30]
    if not des:
        raise HTTPException(status_code=400, detail="กรุณาระบุคำอธิบายรายการ")

    raw_items = payload.get("items") or []
    if not raw_items:
        raise HTTPException(status_code=400, detail="กรุณาเลือกรายการรถยนต์ค้างรับจากคลังขนส่งอย่างน้อย 1 คัน")

    try:
        # Lock & verify all GD1 stock rows first
        verified_lines: List[Dict[str, Any]] = []
        for idx, item in enumerate(raw_items, start=1):
            ser = s_trim(item.get("chassis_no"))
            itn = s_trim(item.get("item_code"))
            col = s_trim(item.get("color_code"))
            if not ser or not itn:
                raise HTTPException(status_code=400, detail=f"ข้อมูลรถลำดับที่ {idx} ไม่ครบถ้วน (รหัสสินค้า/เลขคัสซี)")

            im1 = db.execute(
                text("""
                    SELECT "QT1IM1", "QT2IM1", "CT1IM1", "CT2IM1"
                    FROM iszdta."BIKIM1"
                    WHERE TRIM("CMPIM1") = :cmp AND TRIM("WHSIM1") = 'GD1'
                      AND TRIM("ITNIM1") = :itn AND TRIM("COLIM1") = :col AND TRIM("SERIM1") = :ser
                      AND COALESCE(NULLIF(TRIM("STSIM1"), ''), 'A') = 'A'
                    FOR UPDATE
                """),
                {"cmp": cmp_code, "itn": itn, "col": col, "ser": ser},
            ).mappings().fetchone()
            if not im1 or (to_float(im1["QT1IM1"]) <= 0 and to_float(im1["QT2IM1"]) <= 0):
                raise HTTPException(
                    status_code=400,
                    detail=f"รถยนต์คัสซี {ser} ถูกโอนรับเข้าคลังไปแล้ว หรือไม่มีสต็อกคงเหลือในคลังขนส่ง",
                )
            verified_lines.append({
                "wseq": idx, "itn": itn, "col": col, "ser": ser,
                "qt1": to_float(im1["QT1IM1"]), "qt2": to_float(im1["QT2IM1"]),
                "ct1": to_float(im1["CT1IM1"]), "ct2": to_float(im1["CT2IM1"]),
            })

        new_dno = _next_biknb1_for_update(db, cmp_code, brn_code, "221", perd_yy, perd_mm)
        now = datetime.now()
        udt = int(now.strftime("%y%m%d"))
        tim = int(now.strftime("%H%M%S"))
        total_amt = 0.0
        last_vno = "30001"
        last_itn = ""
        last_eng = ""
        created_pos: List[int] = []

        for ln in verified_lines:
            wseq = ln["wseq"]
            itn, col, ser = ln["itn"], ln["col"], ln["ser"]
            qt1, qt2, ct1, ct2 = ln["qt1"], ln["qt2"], ln["ct1"], ln["ct2"]
            total_amt = round(total_amt + ct1 + ct2, 2)
            last_itn = itn

            pm1 = db.execute(
                text('SELECT TRIM("ITCPM1") AS itc, TRIM("BRDPM1") AS brd, TRIM("SRSPM1") AS srs FROM iszdta."BIKPM1" WHERE TRIM("ITNPM1") = :p LIMIT 1'),
                {"p": itn},
            ).mappings().fetchone()
            itc = s_trim(pm1["itc"]) if pm1 else ""
            brd = s_trim(pm1["brd"]) if pm1 else ""
            srs = s_trim(pm1["srs"]) if pm1 else ""

            sty = db.execute(
                text('SELECT TRIM("SNOSTY") AS eng FROM iszdta."BIKSTY" WHERE TRIM("SERSTY") = :s LIMIT 1'),
                {"s": ser},
            ).mappings().fetchone()
            if sty and s_trim(sty["eng"]):
                last_eng = s_trim(sty["eng"])

            pt1 = db.execute(
                text('SELECT TRIM("VNOPT1") AS vno FROM iszdta."BIKPT1" WHERE TRIM("SERPT1") = :s AND TRIM("PRDPT1") = :p ORDER BY "DODPT1" DESC LIMIT 1'),
                {"s": ser, "p": itn},
            ).mappings().fetchone()
            if pt1 and s_trim(pt1["vno"]):
                last_vno = s_trim(pt1["vno"])

            seq_out, seq_in = wseq * 10, wseq * 10 + 1
            for mov, seq_val, fwh_v, twh_v in (("01", seq_out, fwh_code, twh_code), ("02", seq_in, twh_code, fwh_code)):
                db.execute(text("""
                    INSERT INTO iszdta."BIKIM2" (
                        "STSIM2", "CMPIM2", "BRNIM2", "ITNIM2", "COLIM2", "SERIM2",
                        "IDTIM2", "MOVIM2", "DCDIM2", "DNOIM2", "SEQIM2", "DEPIM2",
                        "DESIM2", "FWHIM2", "TWHIM2", "QT1IM2", "QT2IM2", "CT1IM2", "CT2IM2",
                        "AT1IM2", "AT2IM2", "UC1IM2", "UC2IM2"
                    ) VALUES (
                        'A', :cmp, :brn, :itn, :col, :ser,
                        :idt, :mov, '221', :dno, :seq, '',
                        :des, :fwh, :twh, :qt1, :qt2, :ct1, :ct2,
                        0, 0, 0, 0
                    )
                """), {
                    "cmp": cmp_code, "brn": brn_code, "itn": itn, "col": col, "ser": ser,
                    "idt": doc_yymmdd, "mov": mov, "dno": new_dno, "seq": seq_val,
                    "des": des, "fwh": fwh_v, "twh": twh_v,
                    "qt1": qt1, "qt2": qt2, "ct1": ct1, "ct2": ct2,
                })
                db.execute(text("""
                    INSERT INTO iszdta."BIKIT2" (
                        "STSIT2", "CMPIT2", "BRNIT2", "ITNIT2", "COLIT2", "SERIT2",
                        "IDTIT2", "MOVIT2", "DCDIT2", "DNOIT2", "SEQIT2", "DEPIT2",
                        "NA1IT2", "NA2IT2", "TRAIT2", "DESIT2", "FWHIT2", "TWHIT2",
                        "QT1IT2", "QT2IT2", "CT1IT2", "CT2IT2", "AT1IT2", "AT2IT2", "UC1IT2", "UC2IT2",
                        "PRTIT2", "RVDIT2", "RDNIT2", "RDTIT2", "USRIT2", "WSTIT2", "FURIT2", "FOMIT2"
                    ) VALUES (
                        'A', :cmp, :brn, :itn, :col, :ser,
                        :idt, :mov, '221', :dno, :seq, '',
                        :na1, :na2, 0, :des, :fwh, :twh,
                        :qt1, :qt2, :ct1, :ct2, 0, 0, 0, 0,
                        'N', '', :rdn, :rdt, :usr, 'WEB', '', '1'
                    )
                """), {
                    "cmp": cmp_code, "brn": brn_code, "itn": itn, "col": col, "ser": ser,
                    "idt": doc_yymmdd, "mov": mov, "dno": new_dno, "seq": seq_val,
                    "na1": eq1, "na2": eq2, "des": des, "fwh": fwh_v, "twh": twh_v,
                    "qt1": qt1, "qt2": qt2, "ct1": ct1, "ct2": ct2,
                    "rdn": ref_doc_no, "rdt": ref_date_yymmdd, "usr": user_id[:10],
                })
            # Delete GD1 stock row (ICM270.src L934 DELETE RIM159)
            db.execute(text("""
                DELETE FROM iszdta."BIKIM1"
                WHERE TRIM("CMPIM1") = :cmp AND TRIM("WHSIM1") = 'GD1'
                  AND TRIM("ITNIM1") = :itn AND TRIM("COLIM1") = :col AND TRIM("SERIM1") = :ser
            """), {"cmp": cmp_code, "itn": itn, "col": col, "ser": ser})

            # Upsert destination warehouse stock row (ICM270.src L936-971)
            dest = db.execute(text("""
                SELECT COALESCE("QT1IM1", 0) AS qt1, COALESCE("QT2IM1", 0) AS qt2,
                       COALESCE("CT1IM1", 0) AS ct1, COALESCE("CT2IM1", 0) AS ct2
                FROM iszdta."BIKIM1"
                WHERE TRIM("CMPIM1") = :cmp AND TRIM("WHSIM1") = :whs
                  AND TRIM("ITNIM1") = :itn AND TRIM("COLIM1") = :col AND TRIM("SERIM1") = :ser
                FOR UPDATE
            """), {"cmp": cmp_code, "whs": twh_code, "itn": itn, "col": col, "ser": ser}).mappings().fetchone()
            if dest:
                nq1 = to_float(dest["qt1"]) + qt1
                nq2 = to_float(dest["qt2"]) + qt2
                nc1 = round(to_float(dest["ct1"]) + ct1, 2)
                nc2 = round(to_float(dest["ct2"]) + ct2, 2)
                db.execute(text("""
                    UPDATE iszdta."BIKIM1"
                    SET "STSIM1" = 'A', "QT1IM1" = :q1, "QT2IM1" = :q2, "CT1IM1" = :c1, "CT2IM1" = :c2,
                        "AQ1IM1" = :q1, "AQ2IM1" = :q2, "AC1IM1" = :c1, "AC2IM1" = :c2,
                        "ITCIM1" = :itc, "BRDIM1" = :brd, "SRSIM1" = :srs,
                        "CDTIM1" = :cdt, "RSSIM1" = '3'
                    WHERE TRIM("CMPIM1") = :cmp AND TRIM("WHSIM1") = :whs
                      AND TRIM("ITNIM1") = :itn AND TRIM("COLIM1") = :col AND TRIM("SERIM1") = :ser
                """), {
                    "q1": nq1, "q2": nq2, "c1": nc1, "c2": nc2,
                    "itc": itc, "brd": brd, "srs": srs, "cdt": doc_yymmdd,
                    "cmp": cmp_code, "whs": twh_code, "itn": itn, "col": col, "ser": ser,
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
                        :q1, :q2, :c1, :c2,
                        0, 0, 0, 0,
                        :q1, :q2, :c1, :c2,
                        :itc, :brd, :srs, :cdt, '3'
                    )
                """), {
                    "itn": itn, "col": col, "ser": ser, "cmp": cmp_code, "whs": twh_code,
                    "q1": qt1, "q2": qt2, "c1": ct1, "c2": ct2,
                    "itc": itc, "brd": brd, "srs": srs, "cdt": doc_yymmdd,
                })

            # Update BIKOM3 if ITCIM1 in 1..6 (ICM270.src L1009-1026)
            if itc in ("1", "2", "3", "4", "5", "6"):
                db.execute(text("""
                    UPDATE iszdta."BIKOM3"
                    SET "BRNOM3" = :brn_twh, "TWHOM3" = :twh
                    WHERE TRIM("CMPOM3") = :cmp AND TRIM("PRDOM3") = :itn
                      AND TRIM("COLOM3") = :col AND TRIM("SEROM3") = :ser AND TRIM("TWHOM3") = 'GD1'
                """), {"brn_twh": twh_code[-2:], "twh": twh_code, "cmp": cmp_code, "itn": itn, "col": col, "ser": ser})

            # Auto-create PO 502 (ICM115.src L314-318) when ITCPM1 NOT IN ('2','3','6')
            if itc not in ("2", "3", "6"):
                po_no = _create_rustproof_po_502(db, cmp_code, brn_code, perd_yy, perd_mm, doc_yymmdd, ser, user_id)
                created_pos.append(po_no)

        # Post GL 422 (6 lines: FSTCG3, FSTCG4, UPDGT2, FSTCG1, FSTCG2, UPDGT1)
        if total_amt > 0:
            pur_dr, pur_cr = _lookup_pm4_accounts(db, cmp_code, "PUR", last_itn)
            sg1_dr, sg1_cr = _lookup_pm4_accounts(db, cmp_code, "SG1", last_itn)
            vno_acc = _lookup_pm3_account(db, cmp_code, last_vno, last_itn)
            nar_gl = f"รับรถจากขนส่ง,{last_eng}" if last_eng else "รับรถจากขนส่ง"
            twh_pfx = f"{twh_code[-2:].zfill(2)}01"
            gl_lines = [
                (twh_pfx, "D", pur_dr),
                (twh_pfx, "C", pur_cr),
                (twh_pfx, "D", "911100"),
                ("0001", "D", sg1_dr),
                ("0001", "C", sg1_cr),
                ("0001", "C", vno_acc),
            ]
            for pfx_v, dcr_v, acc_v in gl_lines:
                _write_gl_422_line(
                    db, cmp_code, brn_code, perd_yy, perd_mm, new_dno,
                    doc_yymmdd, pfx_v, dcr_v, acc_v, total_amt, nar_gl, user_id, udt, tim,
                )

        db.commit()
        return {
            "success": True,
            "doc_code": "221",
            "doc_no": new_dno,
            "doc_no_formatted": format_doc_no(new_dno),
            "company_code": cmp_code,
            "branch_code": brn_code,
            "rustproof_po_nos": created_pos,
            "message": f"บันทึกเอกสารรับรถจากขนส่งเลขที่ {format_doc_no(new_dno)} เรียบร้อยแล้ว",
        }
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"เกิดข้อผิดพลาดในการบันทึกข้อมูล: {str(e)}")


def update_icm270c_document(
    db: Session,
    doc_code: str,
    doc_no: int,
    payload: Dict[str, Any],
    company_code: str = "99",
    branch_code: str = "00",
) -> Dict[str, Any]:
    detail = get_icm270c_detail(db, doc_code, doc_no, company_code, branch_code)
    if not detail["can_edit"]:
        raise HTTPException(status_code=400, detail=detail["guard_reason"] or "เอกสารนี้ไม่สามารถแก้ไขได้")

    ref_doc_no = s_trim(payload.get("ref_doc_no"))[:15]
    ref_date_yymmdd = 0
    if s_trim(payload.get("ref_doc_date")):
        rp = parse_dmy_parts(payload.get("ref_doc_date"))
        if not rp or not validate_chkdte(*rp):
            raise HTTPException(status_code=400, detail="วันที่เอกสารอ้างอิงไม่ถูกต้อง")
        ref_date_yymmdd = to_yymmdd_int(*rp)

    eq1 = s_trim(payload.get("equipment_1"))[:30]
    eq2 = s_trim(payload.get("equipment_2"))[:30]
    if not eq1 and not eq2:
        eq1 = "สมุดรับประกันและเครื่องมือ"
        eq2 = "ครบชุด"
    des = s_trim(payload.get("description"))[:30]
    if not des:
        raise HTTPException(status_code=400, detail="กรุณาระบุคำอธิบายรายการ")

    cmp_c = detail["company_code"]
    brn_c = detail["branch_code"]
    dcd_c = detail["doc_code"]

    try:
        db.execute(text("""
            UPDATE iszdta."BIKIT2"
            SET "RDNIT2" = :rdn, "RDTIT2" = :rdt, "NA1IT2" = :na1, "NA2IT2" = :na2, "DESIT2" = :des
            WHERE TRIM("CMPIT2") = :cmp AND TRIM("BRNIT2") = :brn
              AND TRIM("DCDIT2") = :dcd AND "DNOIT2" = :dno
              AND COALESCE(NULLIF(TRIM("FOMIT2"), ''), '1') = '1'
              AND (
                (TRIM(COALESCE("FWHIT2", '')) = 'GD1' AND TRIM(COALESCE("TWHIT2", '')) != 'W99')
                OR (TRIM(COALESCE("MOVIT2", '')) = '02' AND TRIM(COALESCE("TWHIT2", '')) = 'GD1' AND TRIM(COALESCE("FWHIT2", '')) != 'W99')
              )
        """), {"rdn": ref_doc_no, "rdt": ref_date_yymmdd, "na1": eq1, "na2": eq2, "des": des, "cmp": cmp_c, "brn": brn_c, "dcd": dcd_c, "dno": doc_no})
        db.execute(text("""
            UPDATE iszdta."BIKIM2"
            SET "DESIM2" = :des
            WHERE TRIM("CMPIM2") = :cmp AND TRIM("BRNIM2") = :brn
              AND TRIM("DCDIM2") = :dcd AND "DNOIM2" = :dno
              AND (
                (TRIM(COALESCE("FWHIM2", '')) = 'GD1' AND TRIM(COALESCE("TWHIM2", '')) != 'W99')
                OR (TRIM(COALESCE("MOVIM2", '')) = '02' AND TRIM(COALESCE("TWHIM2", '')) = 'GD1' AND TRIM(COALESCE("FWHIM2", '')) != 'W99')
              )
        """), {"des": des, "cmp": cmp_c, "brn": brn_c, "dcd": dcd_c, "dno": doc_no})
        db.commit()
        return {
            "success": True,
            "doc_code": dcd_c,
            "doc_no": doc_no,
            "doc_no_formatted": format_doc_no(doc_no),
            "message": f"บันทึกการแก้ไขเอกสารเลขที่ {format_doc_no(doc_no)} เรียบร้อยแล้ว",
        }
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"เกิดข้อผิดพลาดในการแก้ไขข้อมูล: {str(e)}")


def cancel_icm270c_document(
    db: Session,
    doc_code: str,
    doc_no: int,
    company_code: str = "99",
    branch_code: str = "00",
) -> Dict[str, Any]:
    detail = get_icm270c_detail(db, doc_code, doc_no, company_code, branch_code)
    if not detail["can_cancel"]:
        raise HTTPException(status_code=400, detail=detail["guard_reason"] or "เอกสารนี้ไม่สามารถยกเลิกได้")

    cmp_c = detail["company_code"]
    brn_c = detail["branch_code"]
    dcd_c = detail["doc_code"]
    dt_num = int(detail["doc_date"] or 0)
    dt_str = str(dt_num).zfill(6) if dt_num else ""
    yy2 = int(dt_str[0:2]) if len(dt_str) == 6 else (datetime.now().year % 100)
    mm2 = int(dt_str[2:4]) if len(dt_str) == 6 else datetime.now().month

    try:
        # 1. Soft cancel BIKIT2 & BIKIM2
        db.execute(text("""
            UPDATE iszdta."BIKIT2" SET "STSIT2" = 'I'
            WHERE TRIM("CMPIT2") = :cmp AND TRIM("BRNIT2") = :brn AND TRIM("DCDIT2") = :dcd AND "DNOIT2" = :dno
              AND COALESCE(NULLIF(TRIM("FOMIT2"), ''), '1') = '1'
              AND (
                (TRIM(COALESCE("FWHIT2", '')) = 'GD1' AND TRIM(COALESCE("TWHIT2", '')) != 'W99')
                OR (TRIM(COALESCE("MOVIT2", '')) = '02' AND TRIM(COALESCE("TWHIT2", '')) = 'GD1' AND TRIM(COALESCE("FWHIT2", '')) != 'W99')
              )
        """), {"cmp": cmp_c, "brn": brn_c, "dcd": dcd_c, "dno": doc_no})
        db.execute(text("""
            UPDATE iszdta."BIKIM2" SET "STSIM2" = 'I'
            WHERE TRIM("CMPIM2") = :cmp AND TRIM("BRNIM2") = :brn AND TRIM("DCDIM2") = :dcd AND "DNOIM2" = :dno
              AND (
                (TRIM(COALESCE("FWHIM2", '')) = 'GD1' AND TRIM(COALESCE("TWHIM2", '')) != 'W99')
                OR (TRIM(COALESCE("MOVIM2", '')) = '02' AND TRIM(COALESCE("TWHIM2", '')) = 'GD1' AND TRIM(COALESCE("FWHIM2", '')) != 'W99')
              )
        """), {"cmp": cmp_c, "brn": brn_c, "dcd": dcd_c, "dno": doc_no})

        # 2. Reverse BIKIM1 (Destination -> GD1) & revert BIKOM3 & soft-cancel unreceived 502 PO
        raw_lines = db.execute(text("""
            SELECT TRIM("ITNIT2") AS itn, TRIM("COLIT2") AS col, TRIM("SERIT2") AS ser,
                   TRIM("FWHIT2") AS fwh, TRIM("TWHIT2") AS twh,
                   COALESCE("QT1IT2", 0) AS qt1, COALESCE("QT2IT2", 0) AS qt2,
                   COALESCE("CT1IT2", 0) AS ct1, COALESCE("CT2IT2", 0) AS ct2
            FROM iszdta."BIKIT2"
            WHERE TRIM("CMPIT2") = :cmp AND TRIM("BRNIT2") = :brn AND TRIM("DCDIT2") = :dcd
              AND "DNOIT2" = :dno AND TRIM("MOVIT2") = '01'
              AND TRIM(COALESCE("FWHIT2", '')) = 'GD1' AND TRIM(COALESCE("TWHIT2", '')) != 'W99'
              AND COALESCE(NULLIF(TRIM("FOMIT2"), ''), '1') = '1'
        """), {"cmp": cmp_c, "brn": brn_c, "dcd": dcd_c, "dno": doc_no}).mappings().fetchall()

        for ln in raw_lines:
            itn, col, ser = s_trim(ln["itn"]), s_trim(ln["col"]), s_trim(ln["ser"])
            fwh, twh = s_trim(ln["fwh"]) or "GD1", s_trim(ln["twh"])
            qt1, qt2 = to_float(ln["qt1"]), to_float(ln["qt2"])
            ct1, ct2 = to_float(ln["ct1"]), to_float(ln["ct2"])

            dest = db.execute(text("""
                SELECT COALESCE("QT1IM1", 0) AS qt1, COALESCE("QT2IM1", 0) AS qt2,
                       COALESCE("CT1IM1", 0) AS ct1, COALESCE("CT2IM1", 0) AS ct2
                FROM iszdta."BIKIM1"
                WHERE TRIM("CMPIM1") = :cmp AND TRIM("WHSIM1") = :whs
                  AND TRIM("ITNIM1") = :itn AND TRIM("COLIM1") = :col AND TRIM("SERIM1") = :ser
                FOR UPDATE
            """), {"cmp": cmp_c, "whs": twh, "itn": itn, "col": col, "ser": ser}).mappings().fetchone()
            if not dest or to_float(dest["qt1"]) < qt1 or to_float(dest["qt2"]) < qt2:
                raise HTTPException(status_code=400, detail=f"สต็อกรถ {ser} ในคลัง {twh} ไม่เพียงพอสำหรับคืนกลับ")

            rem_q1 = to_float(dest["qt1"]) - qt1
            rem_q2 = to_float(dest["qt2"]) - qt2
            rem_c1 = max(0.0, round(to_float(dest["ct1"]) - ct1, 2))
            rem_c2 = max(0.0, round(to_float(dest["ct2"]) - ct2, 2))
            if rem_q1 <= 0 and rem_q2 <= 0:
                db.execute(text("""
                    DELETE FROM iszdta."BIKIM1"
                    WHERE TRIM("CMPIM1") = :cmp AND TRIM("WHSIM1") = :whs
                      AND TRIM("ITNIM1") = :itn AND TRIM("COLIM1") = :col AND TRIM("SERIM1") = :ser
                """), {"cmp": cmp_c, "whs": twh, "itn": itn, "col": col, "ser": ser})
            else:
                db.execute(text("""
                    UPDATE iszdta."BIKIM1"
                    SET "QT1IM1" = :q1, "QT2IM1" = :q2, "CT1IM1" = :c1, "CT2IM1" = :c2,
                        "AQ1IM1" = :q1, "AQ2IM1" = :q2, "AC1IM1" = :c1, "AC2IM1" = :c2
                    WHERE TRIM("CMPIM1") = :cmp AND TRIM("WHSIM1") = :whs
                      AND TRIM("ITNIM1") = :itn AND TRIM("COLIM1") = :col AND TRIM("SERIM1") = :ser
                """), {"q1": rem_q1, "q2": rem_q2, "c1": rem_c1, "c2": rem_c2, "cmp": cmp_c, "whs": twh, "itn": itn, "col": col, "ser": ser})

            # Restore GD1 row
            src = db.execute(text("""
                SELECT COALESCE("QT1IM1", 0) AS qt1, COALESCE("QT2IM1", 0) AS qt2,
                       COALESCE("CT1IM1", 0) AS ct1, COALESCE("CT2IM1", 0) AS ct2
                FROM iszdta."BIKIM1"
                WHERE TRIM("CMPIM1") = :cmp AND TRIM("WHSIM1") = :whs
                  AND TRIM("ITNIM1") = :itn AND TRIM("COLIM1") = :col AND TRIM("SERIM1") = :ser
                FOR UPDATE
            """), {"cmp": cmp_c, "whs": fwh, "itn": itn, "col": col, "ser": ser}).mappings().fetchone()
            pm1 = db.execute(
                text('SELECT TRIM("ITCPM1") AS itc, TRIM("BRDPM1") AS brd, TRIM("SRSPM1") AS srs FROM iszdta."BIKPM1" WHERE TRIM("ITNPM1") = :p LIMIT 1'),
                {"p": itn},
            ).mappings().fetchone()
            itc = s_trim(pm1["itc"]) if pm1 else ""
            brd = s_trim(pm1["brd"]) if pm1 else ""
            srs = s_trim(pm1["srs"]) if pm1 else ""
            if src:
                nq1, nq2 = to_float(src["qt1"]) + qt1, to_float(src["qt2"]) + qt2
                nc1, nc2 = round(to_float(src["ct1"]) + ct1, 2), round(to_float(src["ct2"]) + ct2, 2)
                db.execute(text("""
                    UPDATE iszdta."BIKIM1"
                    SET "STSIM1" = 'A', "QT1IM1" = :q1, "QT2IM1" = :q2, "CT1IM1" = :c1, "CT2IM1" = :c2,
                        "AQ1IM1" = :q1, "AQ2IM1" = :q2, "AC1IM1" = :c1, "AC2IM1" = :c2
                    WHERE TRIM("CMPIM1") = :cmp AND TRIM("WHSIM1") = :whs
                      AND TRIM("ITNIM1") = :itn AND TRIM("COLIM1") = :col AND TRIM("SERIM1") = :ser
                """), {"q1": nq1, "q2": nq2, "c1": nc1, "c2": nc2, "cmp": cmp_c, "whs": fwh, "itn": itn, "col": col, "ser": ser})
            else:
                db.execute(text("""
                    INSERT INTO iszdta."BIKIM1" (
                        "STSIM1", "ITNIM1", "COLIM1", "SERIM1", "CMPIM1", "WHSIM1",
                        "QT1IM1", "QT2IM1", "CT1IM1", "CT2IM1", "RQ1IM1", "RQ2IM1", "RC1IM1", "RC2IM1",
                        "AQ1IM1", "AQ2IM1", "AC1IM1", "AC2IM1", "ITCIM1", "BRDIM1", "SRSIM1", "CDTIM1", "RSSIM1"
                    ) VALUES (
                        'A', :itn, :col, :ser, :cmp, :whs,
                        :q1, :q2, :c1, :c2, 0, 0, 0, 0,
                        :q1, :q2, :c1, :c2, :itc, :brd, :srs, :cdt, '1'
                    )
                """), {
                    "itn": itn, "col": col, "ser": ser, "cmp": cmp_c, "whs": fwh,
                    "q1": qt1, "q2": qt2, "c1": ct1, "c2": ct2, "itc": itc, "brd": brd, "srs": srs, "cdt": dt_num,
                })

            # Revert BIKOM3 if it was moved to twh & soft-cancel auto-created 502 PO
            db.execute(text("""
                UPDATE iszdta."BIKOM3" SET "BRNOM3" = '00', "TWHOM3" = 'GD1'
                WHERE TRIM("CMPOM3") = :cmp AND TRIM("PRDOM3") = :itn AND TRIM("COLOM3") = :col
                  AND TRIM("SEROM3") = :ser AND TRIM("TWHOM3") = :twh
            """), {"cmp": cmp_c, "itn": itn, "col": col, "ser": ser, "twh": twh})
            db.execute(text("""
                UPDATE iszdta."BIKOM3" SET "STSOM3" = 'I'
                WHERE TRIM("CMPOM3") = :cmp AND TRIM("BRNOM3") = :brn AND TRIM("DCDOM3") = '502'
                  AND TRIM("SEROM3") = :ser AND "ODTOM3" = :dt
                  AND COALESCE("QO1OM3", 0) = COALESCE("QR1OM3", 0)
            """), {"cmp": cmp_c, "brn": brn_c, "ser": ser, "dt": dt_num})
            db.execute(text("""
                UPDATE iszdta."BIKOT3" SET "STSOT3" = 'I'
                WHERE TRIM("CMPOT3") = :cmp AND TRIM("BRNOT3") = :brn AND TRIM("DCDOT3") = '502'
                  AND TRIM("SEROT3") = :ser AND "ODTOT3" = :dt
                  AND COALESCE("QO1OT3", 0) = COALESCE("QR1OT3", 0)
            """), {"cmp": cmp_c, "brn": brn_c, "ser": ser, "dt": dt_num})

        # 3. Soft cancel GL 422
        db.execute(text("""
            UPDATE iszdta."GSKGT1" SET "STSGT1" = 'I'
            WHERE TRIM("CMPGT1") = :cmp AND TRIM("BRNGT1") = :brn AND "YARGT1" = :yar
              AND "PRDGT1" = :prd AND TRIM("DCDGT1") = '422' AND "DNOGT1" = :dno
        """), {"cmp": cmp_c, "brn": brn_c, "yar": yy2, "prd": mm2, "dno": doc_no})
        db.execute(text("""
            UPDATE iszdta."GSKGMM" SET "STSGMM" = 'I'
            WHERE TRIM("CMPGMM") = :cmp AND TRIM("BRNGMM") = :brn AND "YARGMM" = :yar
              AND "PRDGMM" = :prd AND TRIM("DCDGMM") = '422' AND "DNOGMM" = :dno
        """), {"cmp": cmp_c, "brn": brn_c, "yar": yy2, "prd": mm2, "dno": doc_no})

        db.commit()
        return {
            "success": True,
            "doc_code": dcd_c,
            "doc_no": doc_no,
            "doc_no_formatted": format_doc_no(doc_no),
            "message": f"ยกเลิกเอกสารเลขที่ {format_doc_no(doc_no)} และคืนสต็อกกลับคลังขนส่งเรียบร้อยแล้ว",
        }
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"เกิดข้อผิดพลาดในการยกเลิกเอกสาร: {str(e)}")


def reprint_icm270c_document(
    db: Session, doc_code: str, doc_no: int, company_code: str = "99", branch_code: str = "00"
) -> Dict[str, Any]:
    detail = get_icm270c_detail(db, doc_code, doc_no, company_code, branch_code)
    db.execute(text("""
        UPDATE iszdta."BIKIT2" SET "PRTIT2" = 'Y'
        WHERE TRIM("CMPIT2") = :cmp AND TRIM("BRNIT2") = :brn AND TRIM("DCDIT2") = :dcd AND "DNOIT2" = :dno
          AND COALESCE(NULLIF(TRIM("FOMIT2"), ''), '1') = '1'
          AND (
            (TRIM(COALESCE("FWHIT2", '')) = 'GD1' AND TRIM(COALESCE("TWHIT2", '')) != 'W99')
            OR (TRIM(COALESCE("MOVIT2", '')) = '02' AND TRIM(COALESCE("TWHIT2", '')) = 'GD1' AND TRIM(COALESCE("FWHIT2", '')) != 'W99')
          )
    """), {"cmp": detail["company_code"], "brn": detail["branch_code"], "dcd": detail["doc_code"], "dno": doc_no})
    db.commit()
    return {"success": True, "printed": True}
