"""
ICM260C Service Module — ขั้นตอนการโอนรับสินค้า ระหว่างสาขา (Inter-branch Transfer In)
Blueprint: AS/400 Library ISZLIB/INVSRC (ICM260, ICM260S, ICM260C, ICM113, ICM113P)
Database: PostgreSQL schema iszdta (BIKIT2, BIKIM2, BIKIM1, BIKOM3, BIKNB1, BIKSTY, BIKPM1, BIKCDE, BIKPT1, BIKSBN, GSKGT1, GSKGMM, GSKPM4, GSKAC1, PAYTAB)
"""
from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple
from fastapi import HTTPException
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session


def _s(val: Any) -> str:
    return str(val).strip() if val is not None else ""


def format_as400_date(val: Any) -> str:
    if not val or val == 0:
        return ""
    try:
        s = str(int(val)).zfill(6)
        if len(s) == 6:
            return f"{s[4:6]}/{s[2:4]}/{s[0:2]}"
        if len(s) == 8:
            return f"{s[6:8]}/{s[4:6]}/{s[2:4]}"
    except Exception:
        pass
    return str(val)


def parse_date_to_as400(date_str: Optional[str]) -> Optional[int]:
    if not date_str:
        return None
    clean = str(date_str).strip().replace("-", "/").replace(".", "/")
    parts = clean.split("/")
    try:
        if len(parts) == 3:
            dd, mm, yy_raw = int(parts[0]), int(parts[1]), int(parts[2])
            if yy_raw >= 2400:
                yy = (yy_raw - 543) % 100
            elif yy_raw >= 100:
                yy = yy_raw % 100
            else:
                yy = yy_raw
            if not (1 <= mm <= 12 and 1 <= dd <= 31):
                return None
            datetime(2000 + yy, mm, dd)
            return int(f"{yy:02d}{mm:02d}{dd:02d}")
        if len(clean) == 6 and clean.isdigit():
            yy, mm, dd = int(clean[0:2]), int(clean[2:4]), int(clean[4:6])
            datetime(2000 + yy, mm, dd)
            return int(clean)
    except Exception:
        return None
    return None


def ddmmyy_to_yymmdd(val: Any) -> int:
    """Convert AS/400 DDMMYY integer (like VA1CDE = 160626 -> 260616) to YYMMDD."""
    if not val or int(val) == 0:
        return 0
    s = str(int(val)).zfill(6)
    return int(f"{s[4:6]}{s[2:4]}{s[0:2]}")


def branch_to_whs(brn: str) -> str:
    b = _s(brn).zfill(2)
    if b.isdigit() and 0 <= int(b) <= 13:
        return f"W{int(b):02d}"
    return f"W{b[:2]}"


def whs_to_branch(whs: str) -> str:
    w = _s(whs).upper()
    if len(w) == 3 and w.startswith("W") and w[1:].isdigit():
        return w[1:]
    return w[:2]


def parse_period_mm_yy(period_str: Optional[str], doc_date_num: int) -> Tuple[int, int]:
    """Return (month 1..12, year 2-digit) validating against doc_date_num per RTN004/RTN002."""
    d_str = str(doc_date_num).zfill(6)
    doc_yy = int(d_str[0:2])
    doc_mm = int(d_str[2:4])
    if period_str and period_str.strip():
        clean = period_str.strip().replace("-", "/")
        parts = clean.split("/")
        if len(parts) != 2 or not parts[0].isdigit() or not parts[1].isdigit():
            raise HTTPException(status_code=400, detail="รูปแบบงวดบัญชีไม่ถูกต้อง (ต้องเป็น MM/YY)")
        mm, yy = int(parts[0]), int(parts[1][-2:])
        if not (1 <= mm <= 12) or yy > 41:
            raise HTTPException(status_code=400, detail="งวดบัญชีไม่ถูกต้อง (เดือนต้องอยู่ระหว่าง 01-12)")
        if mm != doc_mm or yy != doc_yy:
            raise HTTPException(
                status_code=400,
                detail=f"วันที่เอกสาร ({format_as400_date(doc_date_num)}) ไม่อยู่ในงวดบัญชี {mm:02d}/{yy:02d}",
            )
        return mm, yy
    return doc_mm, doc_yy


class ICM260SaveRequest(BaseModel):
    company_code: str = "99"
    branch_code: str = "00"
    doc_code: str = "221"
    period: Optional[str] = ""
    doc_date: str
    frame_no: str
    engine_no: str = ""
    color_code: str = ""
    from_whs: str = ""
    to_whs: str = ""
    ref_doc_no: Optional[str] = ""
    ref_doc_date: Optional[str] = ""
    freight_amount: Optional[float] = 0.0
    remarks_1: Optional[str] = ""
    remarks_2: Optional[str] = ""
    description: Optional[str] = ""
    user_id: Optional[str] = "WEBUSER"


def _get_thai_month_map(db: Session) -> Dict[str, str]:
    rows = db.execute(
        text(
            'SELECT TRIM("TABCNO") AS code, TRIM("TABTNM") AS name '
            'FROM iszdta."PAYTAB" WHERE TRIM("TABCID") = \'MTH\' AND "TABCNO" IS NOT NULL'
        )
    ).mappings().fetchall()
    return {r["code"]: r["name"] for r in rows if r["code"]}


def format_thai_long_date(doc_date_num: Any, month_map: Dict[str, str]) -> str:
    if not doc_date_num:
        return ""
    s = str(int(doc_date_num)).zfill(6)
    yy, mm, dd = s[0:2], s[2:4], s[4:6]
    m_name = month_map.get(mm, mm)
    return f"{int(dd)} {m_name} ค.ศ. 20{yy}"


def get_icm260_options(db: Session) -> Dict[str, Any]:
    companies = [
        dict(r)
        for r in db.execute(
            text(
                'SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name '
                'FROM iszdta."BIKCDE" '
                'WHERE "FMTCDE" = \'1\' AND TRIM("CIDCDE") = \'CM\' '
                'AND TRIM(COALESCE("CNOCDE", \'\')) != \'\' '
                'AND COALESCE(NULLIF(TRIM("STSCDE"), \'\'), \'A\') = \'A\' '
                'ORDER BY TRIM("CNOCDE")'
            )
        ).mappings().fetchall()
    ]
    branches_raw = db.execute(
        text(
            'SELECT TRIM("CNOCDE") AS full_code, TRIM("TNMCDE") AS name, COALESCE(TRIM("ABBCDE"), \'\') AS abb '
            'FROM iszdta."BIKCDE" '
            'WHERE "FMTCDE" = \'1\' AND TRIM("CIDCDE") = \'BN\' '
            'AND LENGTH(TRIM(COALESCE("CNOCDE", \'\'))) >= 4 '
            'AND COALESCE(NULLIF(TRIM("STSCDE"), \'\'), \'A\') = \'A\' '
            'ORDER BY TRIM("CNOCDE")'
        )
    ).mappings().fetchall()
    branches = []
    for r in branches_raw:
        fc = r["full_code"]
        cmp_c, brn_c = fc[:2], fc[2:4]
        branches.append(
            {
                "company_code": cmp_c,
                "code": brn_c,
                "name": r["name"],
                "target_whs": branch_to_whs(brn_c),
            }
        )
    warehouses = [
        dict(r)
        for r in db.execute(
            text(
                'SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name '
                'FROM iszdta."BIKCDE" '
                'WHERE "FMTCDE" = \'1\' AND TRIM("CIDCDE") = \'WH\' '
                'AND TRIM(COALESCE("CNOCDE", \'\')) != \'\' '
                'AND COALESCE(NULLIF(TRIM("STSCDE"), \'\'), \'A\') = \'A\' '
                'ORDER BY TRIM("CNOCDE")'
            )
        ).mappings().fetchall()
    ]
    colors = [
        dict(r)
        for r in db.execute(
            text(
                'SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name '
                'FROM iszdta."BIKCDE" '
                'WHERE "FMTCDE" = \'1\' AND TRIM("CIDCDE") = \'IC\' '
                'AND TRIM(COALESCE("CNOCDE", \'\')) != \'\' '
                'ORDER BY TRIM("CNOCDE")'
            )
        ).mappings().fetchall()
    ]
    doc_codes = [
        dict(r)
        for r in db.execute(
            text(
                'SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name '
                'FROM iszdta."BIKCDE" '
                'WHERE "FMTCDE" = \'1\' AND TRIM("CIDCDE") = \'DC\' '
                'AND TRIM("CNOCDE") IN (\'221\', \'220\', \'222\') '
                'ORDER BY CASE WHEN TRIM("CNOCDE")=\'221\' THEN 0 ELSE 1 END, TRIM("CNOCDE")'
            )
        ).mappings().fetchall()
    ]
    lock_row = db.execute(
        text(
            'SELECT "VA1CDE" FROM iszdta."BIKCDE" '
            'WHERE "FMTCDE" = \'1\' AND TRIM("CIDCDE") = \'DA\' AND TRIM("CNOCDE") = \'211\' LIMIT 1'
        )
    ).scalar()
    lock_ymd = ddmmyy_to_yymmdd(lock_row) if lock_row else 0
    return {
        "companies": companies,
        "branches": branches,
        "warehouses": warehouses,
        "colors": colors,
        "doc_codes": doc_codes,
        "lock_date_ymd": lock_ymd,
        "lock_date_formatted": format_as400_date(lock_ymd) if lock_ymd else "",
    }


def lookup_pending_gd2(
    db: Session,
    company_code: Optional[str] = None,
    to_whs: Optional[str] = None,
    q: Optional[str] = None,
    limit: int = 100,
    frame_no: Optional[str] = None,
    positive_only: bool = False,
) -> List[Dict[str, Any]]:
    """ค้นหารถ/สินค้าค้างรับโอนในคลังระหว่างทาง GD2 ที่โอนมาจาก ICM250 (FOMIT2='2', TWHIT2='GD2', FURIT2='N')."""
    qty_cond = (
        '(COALESCE(im."QT1IM1", 0) > 0 OR COALESCE(im."QT2IM1", 0) > 0)'
        if positive_only
        else '(COALESCE(im."QT1IM1", 0) != 0 OR COALESCE(im."QT2IM1", 0) != 0)'
    )
    conds = [
        'TRIM(im."WHSIM1") = \'GD2\'',
        qty_cond,
    ]
    params: Dict[str, Any] = {"limit": limit}
    if frame_no and frame_no.strip():
        conds.append('TRIM(im."SERIM1") = :frame_no')
        params["frame_no"] = frame_no.strip().upper()
    if company_code and company_code.strip() and company_code.strip() != "ALL":
        conds.append('TRIM(im."CMPIM1") = :cmp')
        params["cmp"] = company_code.strip()
    if to_whs and to_whs.strip() and to_whs.strip() != "ALL":
        conds.append('TRIM(t."ABBIT2") = :twh')
        params["twh"] = to_whs.strip()
    if q and q.strip():
        conds.append(
            '(TRIM(im."SERIM1") ILIKE :q OR TRIM(COALESCE(s."SNOSTY", \'\')) ILIKE :q '
            'OR TRIM(im."ITNIM1") ILIKE :q OR TRIM(COALESCE(p."TN1PM1", \'\')) ILIKE :q '
            'OR LPAD(CAST(t."DNOIT2" AS TEXT), 6, \'0\') ILIKE :q OR CAST(t."DNOIT2" AS TEXT) ILIKE :q)'
        )
        params["q"] = f"%{q.strip()}%"

    sql = text(f"""
        SELECT
            TRIM(im."CMPIM1") AS company_code,
            TRIM(im."SERIM1") AS frame_no,
            COALESCE(TRIM(s."SNOSTY"), '') AS engine_no,
            TRIM(im."ITNIM1") AS item_code,
            COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), NULLIF(TRIM(p."EN1PM1"), ''), TRIM(im."ITNIM1")) AS item_name,
            COALESCE(NULLIF(TRIM(p."UT1PM1"), ''), 'คัน') AS unit_name,
            COALESCE(NULLIF(TRIM(p."ITCPM1"), ''), TRIM(im."ITCIM1"), '') AS item_cat,
            TRIM(im."COLIM1") AS color_code,
            COALESCE(NULLIF(TRIM(c."TNMCDE"), ''), TRIM(im."COLIM1")) AS color_name,
            COALESCE(im."QT1IM1", 0) AS qty1,
            COALESCE(im."QT2IM1", 0) AS qty2,
            COALESCE(im."CT1IM1", 0) AS cost1,
            COALESCE(im."CT2IM1", 0) AS cost2,
            COALESCE(TRIM(im."RSSIM1"), '') AS reserve_status,
            t."DNOIT2" AS ref_doc_no,
            t."IDTIT2" AS ref_doc_date,
            TRIM(t."FWHIT2") AS from_whs,
            COALESCE(TRIM(wf."TNMCDE"), TRIM(t."FWHIT2")) AS from_whs_name,
            TRIM(t."ABBIT2") AS to_whs,
            COALESCE(TRIM(wt."TNMCDE"), TRIM(t."ABBIT2")) AS to_whs_name,
            COALESCE(t."TRAIT2", 0) AS freight_amount
        FROM iszdta."BIKIM1" im
        JOIN iszdta."BIKIT2" t
          ON TRIM(t."CMPIT2") = TRIM(im."CMPIM1")
         AND TRIM(t."SERIT2") = TRIM(im."SERIM1")
         AND TRIM(t."TWHIT2") = 'GD2'
         AND TRIM(t."FOMIT2") = '2'
         AND MOD(CAST(COALESCE(t."SEQIT2", 0) AS INTEGER), 10) = 0
         AND TRIM(COALESCE(t."MOVIT2", '')) = '01'
         AND TRIM(COALESCE(t."FURIT2", 'N')) = 'N'
         AND COALESCE(NULLIF(TRIM(t."STSIT2"), ''), 'A') = 'A'
        LEFT JOIN iszdta."BIKSTY" s ON TRIM(s."SERSTY") = TRIM(im."SERIM1")
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(p."ITNPM1") = TRIM(im."ITNIM1")
        LEFT JOIN iszdta."BIKCDE" c ON c."FMTCDE" = '1' AND TRIM(c."CIDCDE") = 'IC' AND TRIM(c."CNOCDE") = TRIM(im."COLIM1")
        LEFT JOIN iszdta."BIKCDE" wf ON wf."FMTCDE" = '1' AND TRIM(wf."CIDCDE") = 'WH' AND TRIM(wf."CNOCDE") = TRIM(t."FWHIT2")
        LEFT JOIN iszdta."BIKCDE" wt ON wt."FMTCDE" = '1' AND TRIM(wt."CIDCDE") = 'WH' AND TRIM(wt."CNOCDE") = TRIM(t."ABBIT2")
        WHERE {" AND ".join(conds)}
        ORDER BY t."IDTIT2" DESC, t."DNOIT2" DESC, im."ITNIM1" ASC
        LIMIT :limit
    """)
    rows = db.execute(sql, params).mappings().fetchall()
    grouped: Dict[Tuple[str, str], Dict[str, Any]] = {}
    for r in rows:
        key = (r["company_code"], r["frame_no"])
        c1 = float(r["cost1"] or 0)
        c2 = float(r["cost2"] or 0)
        q1 = float(r["qty1"] or 0)
        q2 = float(r["qty2"] or 0)
        if key not in grouped:
            grouped[key] = {
                "company_code": r["company_code"],
                "frame_no": r["frame_no"],
                "engine_no": r["engine_no"],
                "color_code": r["color_code"],
                "color_name": r["color_name"],
                "from_whs": r["from_whs"],
                "from_whs_name": r["from_whs_name"],
                "to_whs": r["to_whs"],
                "to_whs_name": r["to_whs_name"],
                "ref_doc_no": str(int(r["ref_doc_no"])).zfill(6) if r["ref_doc_no"] else "",
                "ref_doc_date": int(r["ref_doc_date"]) if r["ref_doc_date"] else 0,
                "ref_doc_date_formatted": format_as400_date(r["ref_doc_date"]),
                "freight_amount": float(r["freight_amount"] or 0),
                "reserve_status": r["reserve_status"],
                "total_qty": 0.0,
                "total_cost": 0.0,
                "items": [],
            }
        g = grouped[key]
        g["total_qty"] += q1 + q2
        g["total_cost"] = round(g["total_cost"] + c1 + c2, 2)
        g["items"].append(
            {
                "seq_no": (len(g["items"]) + 1) * 10,
                "item_code": r["item_code"],
                "item_name": r["item_name"],
                "unit_name": r["unit_name"],
                "item_cat": r["item_cat"],
                "color_code": r["color_code"],
                "color_name": r["color_name"],
                "frame_no": r["frame_no"],
                "engine_no": r["engine_no"],
                "from_whs": "GD2",
                "to_whs": r["to_whs"],
                "qty1": q1,
                "qty2": q2,
                "cost1": c1,
                "cost2": c2,
                "total_cost": round(c1 + c2, 2),
            }
        )
    return list(grouped.values())


def lookup_chassis_gd2_detail(
    db: Session,
    frame_no: str,
    company_code: str = "99",
    to_whs: Optional[str] = None,
) -> Dict[str, Any]:
    ser = _s(frame_no).upper()
    if not ser:
        raise HTTPException(status_code=400, detail="กรุณาระบุเลขคัสซี")

    pending = lookup_pending_gd2(
        db,
        company_code=company_code,
        to_whs=None,
        q=None,
        limit=50,
        frame_no=ser,
        positive_only=True,
    )
    match = next((x for x in pending if x["frame_no"].upper() == ser), None)
    if not match:
        raise HTTPException(
            status_code=404,
            detail=f"ไม่พบใบโอนออกค้างรับในคลังระหว่างทางสำหรับเลขคัสซี {ser}",
        )
    if to_whs and to_whs.strip() and match["to_whs"] != to_whs.strip():
        raise HTTPException(
            status_code=400,
            detail=f"ใบโอนออกระบุคลังปลายทาง {match['to_whs']} ไม่ตรงกับคลังปลายทางที่รับเข้า {to_whs.strip()}",
        )
    if match.get("reserve_status") == "9":
        raise HTTPException(status_code=400, detail=f"เลขคัสซี {ser} ถูกล็อกสถานะการจองไว้ ไม่สามารถโอนรับได้")
    return match


def get_next_icm260_doc_no(
    db: Session,
    company_code: str = "99",
    branch_code: str = "00",
    doc_code: str = "221",
    doc_date: Optional[str] = None,
) -> Dict[str, Any]:
    d_num = parse_date_to_as400(doc_date) if doc_date else int(datetime.now().strftime("%y%m%d"))
    if not d_num:
        d_num = int(datetime.now().strftime("%y%m%d"))
    d_str = str(d_num).zfill(6)
    yy, mm = int(d_str[0:2]), int(d_str[2:4])
    month_col = f"N{mm:02d}NB1"
    cur = db.execute(
        text(
            f'SELECT "{month_col}" FROM iszdta."BIKNB1" '
            'WHERE TRIM("CMPNB1") = :c AND TRIM("BRNNB1") = :b AND TRIM("DCDNB1") = :d AND "YARNB1" = :y LIMIT 1'
        ),
        {"c": _s(company_code), "b": _s(branch_code), "d": _s(doc_code), "y": yy},
    ).scalar()
    if cur is None:
        return {"next_doc_no": None, "next_doc_no_formatted": "(ยังไม่ได้ตั้งเลขเอกสาร)", "found": False}
    base_month = mm * 10000
    cur_val = int(cur or 0)
    nxt = (base_month + 1) if cur_val <= base_month else (cur_val + 1)
    return {"next_doc_no": nxt, "next_doc_no_formatted": str(nxt).zfill(6), "found": True}


def _check_doc_lock_status(
    db: Session,
    company_code: str,
    branch_code: str,
    doc_code: str,
    doc_no: int,
    rows: List[Dict[str, Any]],
) -> Tuple[bool, bool, str]:
    """Return (can_edit, can_cancel, lock_reason) matching AS/400 RTN006 L596-613."""
    if not rows:
        return False, False, "ไม่พบรายการเอกสาร"
    first = rows[0]
    sts = _s(first.get("status")) or "A"
    fom = _s(first.get("fomit2")) or "1"
    if sts != "A":
        return False, False, "เอกสารถูกยกเลิกไปแล้ว"
    if fom != "1":
        return False, False, "เอกสารไม่ใช่ประเภทโอนรับ"
    for r in rows:
        ser = _s(r.get("frame_no"))
        twh = _s(r.get("to_whs"))
        im = db.execute(
            text(
                'SELECT COALESCE("QT1IM1", 0) AS q1, COALESCE("QT2IM1", 0) AS q2, COALESCE(TRIM("RSSIM1"), \'\') AS rss '
                'FROM iszdta."BIKIM1" '
                'WHERE TRIM("CMPIM1") = :c AND TRIM("SERIM1") = :s AND TRIM("WHSIM1") = :w '
                'AND (COALESCE("QT1IM1", 0) > 0 OR COALESCE("QT2IM1", 0) > 0) LIMIT 1'
            ),
            {"c": _s(company_code), "s": ser, "w": twh},
        ).mappings().fetchone()
        if not im:
            return False, False, f"สินค้า/รถ {ser} ถูกโอนย้ายหรือตัดจำหน่ายออกจากคลัง {twh} แล้ว"
        if im["rss"] == "9":
            return False, False, f"สินค้า/รถ {ser} ถูกล็อกสถานะการจองในคลัง {twh}"
    return True, True, ""


def list_icm260_vouchers(
    db: Session,
    company_code: Optional[str] = None,
    branch_code: Optional[str] = None,
    gl_period: Optional[str] = None,
    doc_code: Optional[str] = "ALL",
    from_whs: Optional[str] = None,
    to_whs: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    status: Optional[str] = "ALL",
    action_mode: Optional[str] = "ALL",
    search: Optional[str] = None,
    limit: int = 500,
    offset: int = 0,
) -> Dict[str, Any]:
    conds = [
        'COALESCE(NULLIF(TRIM(t."FOMIT2"), \'\'), \'1\') = \'1\'',
        'TRIM(COALESCE(t."FWHIT2", \'\')) = \'GD2\'',
        't."SEQIT2" % 10 = 0',
    ]
    params: Dict[str, Any] = {}

    if doc_code and doc_code.strip() and doc_code.strip() != "ALL":
        conds.append('TRIM(t."DCDIT2") = :dcd')
        params["dcd"] = doc_code.strip()
    else:
        conds.append('TRIM(t."DCDIT2") = \'221\'')

    if company_code and company_code.strip() and company_code.strip() != "ALL":
        conds.append('TRIM(t."CMPIT2") = :cmp')
        params["cmp"] = company_code.strip()
    if branch_code and branch_code.strip() and branch_code.strip() != "ALL":
        conds.append('TRIM(t."BRNIT2") = :brn')
        params["brn"] = branch_code.strip()
    if from_whs and from_whs.strip() and from_whs.strip() != "ALL":
        conds.append('(TRIM(COALESCE(t."ABBIT2", \'\')) = :fwh OR TRIM(t."FWHIT2") = :fwh)')
        params["fwh"] = from_whs.strip()
    if to_whs and to_whs.strip() and to_whs.strip() != "ALL":
        conds.append('TRIM(t."TWHIT2") = :twh')
        params["twh"] = to_whs.strip()

    if gl_period and gl_period.strip() and "/" in gl_period:
        parts = gl_period.strip().split("/")
        if len(parts) == 2 and parts[0].isdigit() and parts[1].isdigit():
            mm, yy = int(parts[0]), int(parts[1][-2:])
            if 1 <= mm <= 12:
                conds.append('t."IDTIT2" >= :p_from AND t."IDTIT2" <= :p_to')
                params["p_from"] = int(f"{yy:02d}{mm:02d}01")
                params["p_to"] = int(f"{yy:02d}{mm:02d}31")

    if date_from and date_from.strip():
        d_from = parse_date_to_as400(date_from)
        if d_from:
            conds.append('t."IDTIT2" >= :d_from')
            params["d_from"] = d_from
    if date_to and date_to.strip():
        d_to = parse_date_to_as400(date_to)
        if d_to:
            conds.append('t."IDTIT2" <= :d_to')
            params["d_to"] = d_to

    if status and status.strip() in ("A", "I"):
        conds.append('COALESCE(NULLIF(TRIM(t."STSIT2"), \'\'), \'A\') = :sts')
        params["sts"] = status.strip()

    if search and search.strip():
        conds.append(
            '(TRIM(t."SERIT2") ILIKE :s OR TRIM(COALESCE(s."SNOSTY", \'\')) ILIKE :s '
            'OR TRIM(t."ITNIT2") ILIKE :s OR TRIM(COALESCE(p."TN1PM1", \'\')) ILIKE :s '
            'OR LPAD(CAST(t."DNOIT2" AS TEXT), 6, \'0\') ILIKE :s OR CAST(t."DNOIT2" AS TEXT) ILIKE :s '
            'OR TRIM(COALESCE(t."RDNIT2", \'\')) ILIKE :s OR TRIM(COALESCE(t."DESIT2", \'\')) ILIKE :s)'
        )
        params["s"] = f"%{search.strip()}%"

    sql = text(f"""
        SELECT
            COALESCE(NULLIF(TRIM(t."STSIT2"), ''), 'A') AS status,
            TRIM(t."CMPIT2") AS company_code,
            TRIM(t."BRNIT2") AS branch_code,
            TRIM(t."DCDIT2") AS doc_code,
            t."DNOIT2" AS doc_no,
            t."SEQIT2" AS seq_no,
            t."IDTIT2" AS doc_date,
            TRIM(t."SERIT2") AS frame_no,
            COALESCE(TRIM(s."SNOSTY"), '') AS engine_no,
            TRIM(t."ITNIT2") AS item_code,
            COALESCE(TRIM(p."TN1PM1"), '') AS item_name,
            TRIM(t."COLIT2") AS color_code,
            COALESCE(TRIM(c."TNMCDE"), '') AS color_name,
            TRIM(t."FWHIT2") AS transit_whs,
            COALESCE(NULLIF(TRIM(t."ABBIT2"), ''), TRIM(t."FWHIT2")) AS from_whs,
            COALESCE(TRIM(wa."TNMCDE"), TRIM(wf."TNMCDE"), TRIM(t."FWHIT2")) AS from_whs_name,
            TRIM(t."TWHIT2") AS to_whs,
            COALESCE(TRIM(wt."TNMCDE"), TRIM(t."TWHIT2")) AS to_whs_name,
            COALESCE(t."QT1IT2", 0) + COALESCE(t."QT2IT2", 0) AS qty,
            COALESCE(t."CT1IT2", 0) + COALESCE(t."CT2IT2", 0) AS line_cost,
            COALESCE(t."TRAIT2", 0) AS freight_amount,
            COALESCE(TRIM(t."DESIT2"), '') AS description,
            COALESCE(TRIM(t."RDNIT2"), '') AS ref_doc_no,
            t."RDTIT2" AS ref_doc_date,
            COALESCE(TRIM(t."PRTIT2"), 'N') AS prt_flag,
            COALESCE(NULLIF(TRIM(t."FOMIT2"), ''), '1') AS fomit2,
            EXISTS (
                SELECT 1 FROM iszdta."BIKIM1" im
                WHERE TRIM(im."CMPIM1") = TRIM(t."CMPIT2")
                  AND TRIM(im."SERIM1") = TRIM(t."SERIT2")
                  AND TRIM(im."WHSIM1") = TRIM(t."TWHIT2")
                  AND (COALESCE(im."QT1IM1", 0) > 0 OR COALESCE(im."QT2IM1", 0) > 0)
                  AND COALESCE(TRIM(im."RSSIM1"), '') != '9'
            ) AS has_dest_stock
        FROM iszdta."BIKIT2" t
        LEFT JOIN iszdta."BIKSTY" s ON TRIM(s."SERSTY") = TRIM(t."SERIT2")
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(p."ITNPM1") = TRIM(t."ITNIT2")
        LEFT JOIN iszdta."BIKCDE" c ON c."FMTCDE" = '1' AND TRIM(c."CIDCDE") = 'IC' AND TRIM(c."CNOCDE") = TRIM(t."COLIT2")
        LEFT JOIN iszdta."BIKCDE" wf ON wf."FMTCDE" = '1' AND TRIM(wf."CIDCDE") = 'WH' AND TRIM(wf."CNOCDE") = TRIM(t."FWHIT2")
        LEFT JOIN iszdta."BIKCDE" wa ON wa."FMTCDE" = '1' AND TRIM(wa."CIDCDE") = 'WH' AND TRIM(wa."CNOCDE") = TRIM(t."ABBIT2")
        LEFT JOIN iszdta."BIKCDE" wt ON wt."FMTCDE" = '1' AND TRIM(wt."CIDCDE") = 'WH' AND TRIM(wt."CNOCDE") = TRIM(t."TWHIT2")
        WHERE {" AND ".join(conds)}
        ORDER BY t."IDTIT2" DESC, t."DNOIT2" DESC, t."SEQIT2" ASC
    """)
    raw_rows = db.execute(sql, params).mappings().fetchall()

    docs_map: Dict[Tuple[str, str, str, int], Dict[str, Any]] = {}
    for r in raw_rows:
        dno = int(r["doc_no"] or 0)
        key = (r["company_code"], r["branch_code"], r["doc_code"], dno)
        if key not in docs_map:
            sts = r["status"]
            docs_map[key] = {
                "status": sts,
                "status_text": "ปกติ" if sts == "A" else "ยกเลิก",
                "company_code": r["company_code"],
                "branch_code": r["branch_code"],
                "doc_code": r["doc_code"],
                "doc_no": dno,
                "doc_no_formatted": str(dno).zfill(6),
                "doc_date": int(r["doc_date"] or 0),
                "doc_date_formatted": format_as400_date(r["doc_date"]),
                "frame_no": r["frame_no"],
                "engine_no": r["engine_no"],
                "item_code": r["item_code"],
                "item_name": r["item_name"],
                "color_code": r["color_code"],
                "color_name": r["color_name"],
                "transit_whs": r["transit_whs"],
                "from_whs": r["from_whs"],
                "from_whs_name": r["from_whs_name"],
                "to_whs": r["to_whs"],
                "to_whs_name": r["to_whs_name"],
                "ref_doc_no": r["ref_doc_no"],
                "ref_doc_date_formatted": format_as400_date(r["ref_doc_date"]),
                "description": r["description"],
                "is_printed": r["prt_flag"] == "Y",
                "line_count": 0,
                "qty": 0.0,
                "total_amount": 0.0,
                "freight_amount": float(r["freight_amount"] or 0),
                "_all_in_stock": True,
                "_fom": r["fomit2"],
            }
        doc = docs_map[key]
        doc["line_count"] += 1
        doc["qty"] += float(r["qty"] or 0)
        doc["total_amount"] = round(doc["total_amount"] + float(r["line_cost"] or 0), 2)
        if not r["has_dest_stock"]:
            doc["_all_in_stock"] = False

    docs: List[Dict[str, Any]] = []
    for doc in docs_map.values():
        editable = doc["status"] == "A" and doc["_fom"] == "1" and doc["_all_in_stock"]
        doc["is_editable"] = editable
        doc["is_cancellable"] = editable
        doc.pop("_all_in_stock", None)
        doc.pop("_fom", None)
        if action_mode == "EDITABLE" and not editable:
            continue
        if action_mode == "VIEW_ONLY" and editable:
            continue
        docs.append(doc)

    total_qty = sum(d["qty"] for d in docs)
    total_amount = round(sum(d["total_amount"] for d in docs), 2)
    total_freight = round(sum(d["freight_amount"] for d in docs), 2)
    paged = docs[offset : offset + limit]
    return {
        "total": len(docs),
        "total_qty": total_qty,
        "total_amount": total_amount,
        "total_freight": total_freight,
        "items": paged,
        "limit": limit,
        "offset": offset,
    }


def get_icm260_detail(
    db: Session,
    doc_code: str,
    doc_no: int,
    company_code: Optional[str] = None,
    branch_code: Optional[str] = None,
) -> Dict[str, Any]:
    clean_dcd = _s(doc_code)
    conds = [
        'TRIM(t."DCDIT2") = :dcd',
        't."DNOIT2" = :dno',
        'COALESCE(NULLIF(TRIM(t."FOMIT2"), \'\'), \'1\') = \'1\'',
        'TRIM(COALESCE(t."FWHIT2", \'\')) = \'GD2\'',
        't."SEQIT2" % 10 = 0',
    ]
    params: Dict[str, Any] = {"dcd": clean_dcd, "dno": doc_no}
    if company_code and company_code.strip():
        conds.append('TRIM(t."CMPIT2") = :cmp')
        params["cmp"] = company_code.strip()
    if branch_code and branch_code.strip():
        conds.append('TRIM(t."BRNIT2") = :brn')
        params["brn"] = branch_code.strip()

    sql = text(f"""
        SELECT
            COALESCE(NULLIF(TRIM(t."STSIT2"), ''), 'A') AS status,
            COALESCE(NULLIF(TRIM(t."FOMIT2"), ''), '1') AS fomit2,
            TRIM(t."CMPIT2") AS company_code,
            COALESCE(TRIM(cm."TNMCDE"), '') AS company_name,
            TRIM(t."BRNIT2") AS branch_code,
            COALESCE(TRIM(bn."TNMCDE"), '') AS branch_name,
            TRIM(t."DCDIT2") AS doc_code,
            COALESCE(TRIM(dc."TNMCDE"), 'โอนสินค้าระหว่างคลัง') AS doc_code_name,
            t."DNOIT2" AS doc_no,
            t."SEQIT2" AS seq_no,
            t."IDTIT2" AS doc_date,
            TRIM(t."SERIT2") AS frame_no,
            COALESCE(TRIM(s."SNOSTY"), '') AS engine_no,
            TRIM(t."ITNIT2") AS item_code,
            COALESCE(TRIM(p."TN1PM1"), '') AS item_name,
            COALESCE(TRIM(p."UT1PM1"), 'คัน') AS unit_name,
            TRIM(t."COLIT2") AS color_code,
            COALESCE(TRIM(c."TNMCDE"), '') AS color_name,
            TRIM(t."FWHIT2") AS transit_whs,
            COALESCE(NULLIF(TRIM(t."ABBIT2"), ''), TRIM(t."FWHIT2")) AS from_whs,
            COALESCE(TRIM(wa."TNMCDE"), TRIM(wf."TNMCDE"), TRIM(t."FWHIT2")) AS from_whs_name,
            TRIM(t."TWHIT2") AS to_whs,
            COALESCE(TRIM(wt."TNMCDE"), TRIM(t."TWHIT2")) AS to_whs_name,
            COALESCE(t."QT1IT2", 0) AS qty1,
            COALESCE(t."QT2IT2", 0) AS qty2,
            COALESCE(t."CT1IT2", 0) AS cost1,
            COALESCE(t."CT2IT2", 0) AS cost2,
            COALESCE(t."TRAIT2", 0) AS freight_amount,
            COALESCE(TRIM(t."DESIT2"), '') AS description,
            COALESCE(TRIM(t."NA1IT2"), '') AS remarks_1,
            COALESCE(TRIM(t."NA2IT2"), '') AS remarks_2,
            COALESCE(TRIM(t."RDNIT2"), '') AS ref_doc_no,
            t."RDTIT2" AS ref_doc_date,
            COALESCE(TRIM(t."PRTIT2"), 'N') AS prt_flag
        FROM iszdta."BIKIT2" t
        LEFT JOIN iszdta."BIKSTY" s ON TRIM(s."SERSTY") = TRIM(t."SERIT2")
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(p."ITNPM1") = TRIM(t."ITNIT2")
        LEFT JOIN iszdta."BIKCDE" cm ON cm."FMTCDE" = '1' AND TRIM(cm."CIDCDE") = 'CM' AND TRIM(cm."CNOCDE") = TRIM(t."CMPIT2")
        LEFT JOIN iszdta."BIKCDE" bn ON bn."FMTCDE" = '1' AND TRIM(bn."CIDCDE") = 'BN' AND TRIM(bn."CNOCDE") = (TRIM(t."CMPIT2") || TRIM(t."BRNIT2"))
        LEFT JOIN iszdta."BIKCDE" dc ON dc."FMTCDE" = '1' AND TRIM(dc."CIDCDE") = 'DC' AND TRIM(dc."CNOCDE") = TRIM(t."DCDIT2")
        LEFT JOIN iszdta."BIKCDE" c ON c."FMTCDE" = '1' AND TRIM(c."CIDCDE") = 'IC' AND TRIM(c."CNOCDE") = TRIM(t."COLIT2")
        LEFT JOIN iszdta."BIKCDE" wf ON wf."FMTCDE" = '1' AND TRIM(wf."CIDCDE") = 'WH' AND TRIM(wf."CNOCDE") = TRIM(t."FWHIT2")
        LEFT JOIN iszdta."BIKCDE" wa ON wa."FMTCDE" = '1' AND TRIM(wa."CIDCDE") = 'WH' AND TRIM(wa."CNOCDE") = TRIM(t."ABBIT2")
        LEFT JOIN iszdta."BIKCDE" wt ON wt."FMTCDE" = '1' AND TRIM(wt."CIDCDE") = 'WH' AND TRIM(wt."CNOCDE") = TRIM(t."TWHIT2")
        WHERE {" AND ".join(conds)}
        ORDER BY t."SEQIT2" ASC
    """)
    rows = [dict(r) for r in db.execute(sql, params).mappings().fetchall()]
    if not rows:
        raise HTTPException(status_code=404, detail="ไม่พบเอกสารโอนรับสินค้าระหว่างสาขาเลขที่นี้")

    first = rows[0]
    cmp_c = first["company_code"]
    brn_c = first["branch_code"]
    can_edit, can_cancel, lock_reason = _check_doc_lock_status(db, cmp_c, brn_c, clean_dcd, doc_no, rows)

    items = []
    total_qty = 0.0
    total_cost = 0.0
    for r in rows:
        q1 = float(r["qty1"] or 0)
        q2 = float(r["qty2"] or 0)
        c1 = float(r["cost1"] or 0)
        c2 = float(r["cost2"] or 0)
        tot = round(c1 + c2, 2)
        total_qty += q1 + q2
        total_cost = round(total_cost + tot, 2)
        items.append(
            {
                "seq_no": int(r["seq_no"] or 10),
                "item_code": r["item_code"],
                "item_name": r["item_name"],
                "unit_name": r["unit_name"] or "คัน",
                "color_code": r["color_code"],
                "color_name": r["color_name"],
                "frame_no": r["frame_no"],
                "engine_no": r["engine_no"],
                "from_whs": r["transit_whs"],
                "to_whs": r["to_whs"],
                "qty1": q1,
                "qty2": q2,
                "cost1": c1,
                "cost2": c2,
                "total_cost": tot,
            }
        )

    d_num = int(first["doc_date"] or 0)
    d_str = str(d_num).zfill(6) if d_num else ""
    gl_where_extra = ""
    gl_params: Dict[str, Any] = {"cmp": cmp_c, "brn": brn_c, "dno": doc_no}
    if len(d_str) == 6 and d_num > 0:
        gl_where_extra = ' AND g."YARGT1" = :yar AND g."PRDGT1" = :prd'
        gl_params["yar"] = int(d_str[0:2])
        gl_params["prd"] = int(d_str[2:4])

    gl_rows = db.execute(
        text(f"""
            SELECT
                g."SEQGT1" AS seq_no,
                TRIM(COALESCE(g."AGPGT1", '')) || '-' || TRIM(COALESCE(g."ASGGT1", '')) || '-' ||
                LPAD(TRIM(COALESCE(g."ATPGT1", '00')), 2, '0') || '-' ||
                LPAD(TRIM(COALESCE(g."ARNGT1", '00')), 2, '0') AS account_code,
                COALESCE(NULLIF(TRIM(a."TNMAC1"), ''), NULLIF(TRIM(a."ENMAC1"), ''), TRIM(COALESCE(g."NARGT1", '')), '-') AS account_name,
                COALESCE(TRIM(g."PFXGT1"), '') AS prefix_code,
                TRIM(COALESCE(g."DCRGT1", 'D')) AS dcr,
                COALESCE(g."AMTGT1", 0) AS amount,
                COALESCE(TRIM(g."NARGT1"), '') AS narration,
                COALESCE(NULLIF(TRIM(g."STSGT1"), ''), 'A') AS status
            FROM iszdta."GSKGT1" g
            LEFT JOIN LATERAL (
                SELECT ac1."TNMAC1", ac1."ENMAC1"
                FROM iszdta."GSKAC1" ac1
                WHERE TRIM(ac1."AGPAC1") = TRIM(COALESCE(g."AGPGT1", ''))
                  AND TRIM(ac1."ASGAC1") = TRIM(COALESCE(g."ASGGT1", ''))
                  AND LPAD(TRIM(COALESCE(ac1."ATPAC1", '00')), 2, '0') = LPAD(TRIM(COALESCE(g."ATPGT1", '00')), 2, '0')
                  AND LPAD(TRIM(COALESCE(ac1."ARNAC1", '00')), 2, '0') = LPAD(TRIM(COALESCE(g."ARNGT1", '00')), 2, '0')
                ORDER BY CASE WHEN TRIM(ac1."CMPAC1") = TRIM(g."CMPGT1") THEN 0 ELSE 1 END
                LIMIT 1
            ) a ON TRUE
            WHERE TRIM(g."CMPGT1") = :cmp AND TRIM(g."BRNGT1") = :brn{gl_where_extra}
              AND TRIM(g."DCDGT1") = '422' AND g."DNOGT1" = :dno
            ORDER BY g."SEQGT1" ASC
        """),
        gl_params,
    ).mappings().fetchall()
    gl_entries = []
    for g in gl_rows:
        raw_pfx = (g["prefix_code"] or "").strip()
        pfx_fmt = f"{raw_pfx[:2]}-{raw_pfx[2:]}" if len(raw_pfx) >= 4 and "-" not in raw_pfx else (raw_pfx or f"{brn_c}-01")
        amt = float(g["amount"] or 0)
        dcr_val = (g["dcr"] or "D").strip().upper()
        gl_entries.append({
            "seq_no": int(g["seq_no"] or 0),
            "account_code": g["account_code"],
            "account_name": g["account_name"] or "-",
            "prefix_code": pfx_fmt,
            "dcr": dcr_val,
            "amount": amt,
            "debit": amt if dcr_val == "D" else 0.0,
            "credit": amt if dcr_val == "C" else 0.0,
            "narration": g["narration"],
            "status": g["status"],
        })

    d_num = int(first["doc_date"] or 0)
    d_str = str(d_num).zfill(6) if d_num else ""
    period_str = f"{d_str[2:4]}/{d_str[0:2]}" if len(d_str) == 6 else ""
    month_map = _get_thai_month_map(db)
    sts = first["status"]
    return {
        "status": sts,
        "status_text": "ปกติ" if sts == "A" else "ยกเลิก",
        "company_code": cmp_c,
        "company_name": first["company_name"] or "บ.ระยองอีซูซุเซลส์ จก.",
        "branch_code": brn_c,
        "branch_name": first["branch_name"] or "สำนักงานใหญ่",
        "doc_code": first["doc_code"],
        "doc_code_name": first["doc_code_name"],
        "doc_no": int(first["doc_no"]),
        "doc_no_formatted": str(int(first["doc_no"])).zfill(6),
        "period": period_str,
        "doc_date": d_num,
        "doc_date_formatted": format_as400_date(d_num),
        "doc_date_thai": format_thai_long_date(d_num, month_map),
        "frame_no": first["frame_no"],
        "engine_no": first["engine_no"],
        "color_code": first["color_code"],
        "color_name": first["color_name"],
        "transit_whs": first["transit_whs"],
        "from_whs": first["from_whs"],
        "from_whs_name": first["from_whs_name"],
        "to_whs": first["to_whs"],
        "to_whs_name": first["to_whs_name"],
        "ref_doc_no": first["ref_doc_no"],
        "ref_doc_date": int(first["ref_doc_date"] or 0),
        "ref_doc_date_formatted": format_as400_date(first["ref_doc_date"]),
        "freight_amount": float(first["freight_amount"] or 0),
        "remarks_1": first["remarks_1"],
        "remarks_2": first["remarks_2"],
        "description": first["description"],
        "is_printed": first["prt_flag"] == "Y",
        "can_edit": can_edit,
        "can_cancel": can_cancel,
        "lock_reason": lock_reason,
        "total_qty": total_qty,
        "total_cost": total_cost,
        "items": items,
        "gl_entries": gl_entries,
        "signatures": [
            {"role": "ผู้ส่งของ"},
            {"role": "ผู้รับรถ"},
            {"role": "ผู้อนุมัติ"},
        ],
    }


def _validate_and_load_sources(
    db: Session,
    req: ICM260SaveRequest,
    check_nb1: bool = True,
) -> Dict[str, Any]:
    cmp_c = _s(req.company_code) or "99"
    brn_c = _s(req.branch_code) or "00"
    dcd_c = _s(req.doc_code) or "221"
    ser = _s(req.frame_no).upper()
    twh = _s(req.to_whs) or branch_to_whs(brn_c)
    twh1 = _s(req.from_whs)

    doc_date_num = parse_date_to_as400(req.doc_date)
    if not doc_date_num:
        raise HTTPException(status_code=400, detail="รูปแบบวันที่เอกสารไม่ถูกต้อง (ต้องเป็น วว/ดด/ปป)")
    mm, yy = parse_period_mm_yy(req.period, doc_date_num)

    # ตรวจสอบวันล็อกระบบ BIKCDE DA/211
    lock_row = db.execute(
        text(
            'SELECT "VA1CDE" FROM iszdta."BIKCDE" '
            'WHERE "FMTCDE" = \'1\' AND TRIM("CIDCDE") = \'DA\' AND TRIM("CNOCDE") = \'211\' LIMIT 1'
        )
    ).scalar()
    if lock_row:
        lock_ymd = ddmmyy_to_yymmdd(lock_row)
        if lock_ymd > 0 and doc_date_num < lock_ymd:
            raise HTTPException(
                status_code=400,
                detail=f"วันที่เอกสาร ({format_as400_date(doc_date_num)}) น้อยกว่าวันที่ปิดงวดระบบสินค้าคงคลัง ({format_as400_date(lock_ymd)})",
            )

    # ตรวจสอบบริษัท & สาขา & สิทธิ์สาขา
    if not db.execute(
        text('SELECT 1 FROM iszdta."BIKCDE" WHERE "FMTCDE"=\'1\' AND TRIM("CIDCDE")=\'CM\' AND TRIM("CNOCDE")=:c LIMIT 1'),
        {"c": cmp_c},
    ).scalar():
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสบริษัท {cmp_c} ในระบบ")

    if not db.execute(
        text('SELECT 1 FROM iszdta."BIKCDE" WHERE "FMTCDE"=\'1\' AND TRIM("CIDCDE")=\'BN\' AND TRIM("CNOCDE")=:b LIMIT 1'),
        {"b": f"{cmp_c}{brn_c}"},
    ).scalar():
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสสาขา {brn_c} ของบริษัท {cmp_c} ในระบบ")

    uid = _s(req.user_id)
    if uid:
        sbn = db.execute(
            text('SELECT TRIM("BRNSBN") FROM iszdta."BIKSBN" WHERE TRIM("USRSBN") = :u LIMIT 1'),
            {"u": uid},
        ).scalar()
        if sbn and sbn != brn_c:
            raise HTTPException(status_code=400, detail=f"ผู้ใช้งานไม่มีสิทธิ์บันทึกข้อมูลสาขา {brn_c}")

    if dcd_c not in ("221", "220", "222"):
        raise HTTPException(status_code=400, detail=f"รหัสเอกสาร {dcd_c} ไม่ถูกต้องสำหรับรายการโอนรับระหว่างสาขา")

    if check_nb1:
        nb1_exists = db.execute(
            text(
                'SELECT 1 FROM iszdta."BIKNB1" '
                'WHERE TRIM("CMPNB1")=:c AND TRIM("BRNNB1")=:b AND TRIM("DCDNB1")=:d AND "YARNB1"=:y LIMIT 1'
            ),
            {"c": cmp_c, "b": brn_c, "d": dcd_c, "y": yy},
        ).scalar()
        if not nb1_exists:
            raise HTTPException(
                status_code=400,
                detail=f"ไม่พบข้อมูลเลขที่เอกสารในตารางคุมเลขสำหรับบริษัท {cmp_c} สาขา {brn_c} เอกสาร {dcd_c} ปี {yy:02d}",
            )

    # ตรวจสอบเลขคัสซีและเลขเครื่องใน BIKSTY (READ-ONLY, optional เมื่อไม่มีในทะเบียน BIKSTY)
    if not ser:
        raise HTTPException(status_code=400, detail="กรุณาระบุเลขคัสซี")
    sty = db.execute(
        text('SELECT TRIM("SERSTY") AS ser, COALESCE(TRIM("SNOSTY"), \'\') AS sno FROM iszdta."BIKSTY" WHERE TRIM("SERSTY") = :s LIMIT 1'),
        {"s": ser},
    ).mappings().fetchone()
    eng = _s(req.engine_no).upper()
    if sty:
        db_sno = _s(sty["sno"]).upper()
        if eng and db_sno and eng != db_sno:
            raise HTTPException(status_code=400, detail=f"เลขเครื่อง {eng} ไม่ตรงกับทะเบียนรถ ({db_sno})")

    # ตรวจสอบคลังต้นทาง/ปลายทาง
    if not twh1:
        raise HTTPException(status_code=400, detail="กรุณาระบุคลังต้นทางที่โอนมา")
    if not db.execute(
        text('SELECT 1 FROM iszdta."BIKCDE" WHERE "FMTCDE"=\'1\' AND TRIM("CIDCDE")=\'WH\' AND TRIM("CNOCDE")=:w LIMIT 1'),
        {"w": twh1},
    ).scalar():
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสคลังต้นทาง {twh1} ในระบบ")
    if twh1 == twh:
        raise HTTPException(status_code=400, detail="คลังต้นทางต้องไม่ซ้ำกับคลังปลายทางที่รับเข้า")

    # ตรวจสอบใบโอนออกค้างรับจาก ICM250 (BIKIT2 FOMIT2='2', TWHIT2='GD2', SEQ=10, FURIT2='N')
    src_out = db.execute(
        text("""
            SELECT "DNOIT2" AS dno, "IDTIT2" AS idt, TRIM("FWHIT2") AS fwh, TRIM("ABBIT2") AS abb,
                   COALESCE("TRAIT2", 0) AS tra, TRIM("COLIT2") AS col
            FROM iszdta."BIKIT2"
            WHERE TRIM("CMPIT2") = :cmp AND TRIM("SERIT2") = :ser
              AND TRIM("TWHIT2") = 'GD2' AND TRIM("FOMIT2") = '2'
              AND MOD(CAST(COALESCE("SEQIT2", 0) AS INTEGER), 10) = 0
              AND TRIM(COALESCE("MOVIT2", '')) = '01'
              AND TRIM(COALESCE("FURIT2", 'N')) = 'N'
              AND COALESCE(NULLIF(TRIM("STSIT2"), ''), 'A') = 'A'
            ORDER BY "IDTIT2" DESC, "DNOIT2" DESC LIMIT 1
        """),
        {"cmp": cmp_c, "ser": ser},
    ).mappings().fetchone()
    if not src_out:
        raise HTTPException(status_code=400, detail=f"ไม่พบใบโอนออกค้างรับในคลังระหว่างทางสำหรับเลขคัสซี {ser}")
    if _s(src_out["abb"]) != twh:
        raise HTTPException(
            status_code=400,
            detail=f"คลังปลายทาง {twh} ไม่ตรงกับคลังปลายทางในใบโอนออก ({_s(src_out['abb'])})",
        )
    if _s(src_out["fwh"]) != twh1:
        raise HTTPException(
            status_code=400,
            detail=f"คลังต้นทาง {twh1} ไม่ตรงกับคลังต้นทางในใบโอนออก ({_s(src_out['fwh'])})",
        )

    # ตรวจสอบรหัสสี
    col_c = _s(req.color_code) or _s(src_out["col"])
    if not col_c or not db.execute(
        text('SELECT 1 FROM iszdta."BIKCDE" WHERE "FMTCDE"=\'1\' AND TRIM("CIDCDE")=\'IC\' AND TRIM("CNOCDE")=:c LIMIT 1'),
        {"c": col_c},
    ).scalar():
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสสีรถยนต์ {col_c} ในระบบ")

    # ตรวจสอบสต็อกในคลังระหว่างทาง GD2 (BIKIM1)
    gd2_rows = db.execute(
        text("""
            SELECT TRIM("ITNIM1") AS itn, TRIM("COLIM1") AS col, TRIM("SERIM1") AS ser,
                   COALESCE("QT1IM1", 0) AS qt1, COALESCE("QT2IM1", 0) AS qt2,
                   COALESCE("CT1IM1", 0) AS ct1, COALESCE("CT2IM1", 0) AS ct2,
                   COALESCE(TRIM("RSSIM1"), '') AS rss,
                   COALESCE(TRIM(p."ITCPM1"), TRIM("ITCIM1"), '') AS itc,
                   COALESCE(TRIM(p."BRDPM1"), TRIM("BRDIM1"), '') AS brd,
                   COALESCE(TRIM(p."SRSPM1"), TRIM("SRSIM1"), '') AS srs,
                   COALESCE(TRIM(it."ABBCDE"), '') AS it_abb
            FROM iszdta."BIKIM1" im
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(p."ITNPM1") = TRIM(im."ITNIM1")
            LEFT JOIN iszdta."BIKCDE" it ON it."FMTCDE" = '1' AND TRIM(it."CIDCDE") = 'IT' AND TRIM(it."CNOCDE") = TRIM(COALESCE(p."ITCPM1", im."ITCIM1"))
            WHERE TRIM(im."CMPIM1") = :cmp AND TRIM(im."SERIM1") = :ser AND TRIM(im."WHSIM1") = 'GD2'
            ORDER BY im."ITNIM1" ASC
        """),
        {"cmp": cmp_c, "ser": ser},
    ).mappings().fetchall()

    active_stock = [dict(r) for r in gd2_rows if (float(r["qt1"] or 0) != 0 or float(r["qt2"] or 0) != 0)]
    if not active_stock:
        raise HTTPException(status_code=400, detail=f"ไม่พบยอดสต็อกคงเหลือของเลขคัสซี {ser} ในคลังระหว่างทาง")
    if any(r["rss"] == "9" for r in active_stock):
        raise HTTPException(status_code=400, detail=f"เลขคัสซี {ser} ถูกล็อกสถานะการจอง ไม่สามารถโอนรับได้")

    return {
        "cmp": cmp_c,
        "brn": brn_c,
        "dcd": dcd_c,
        "mm": mm,
        "yy": yy,
        "doc_date_num": doc_date_num,
        "ser": ser,
        "col": col_c,
        "fwh": "GD2",
        "twh": twh,
        "twh1": twh1,
        "rdno": _s(req.ref_doc_no) or str(int(src_out["dno"])).zfill(6),
        "rdte": parse_date_to_as400(req.ref_doc_date) or int(src_out["idt"] or doc_date_num),
        "tramt": float(req.freight_amount if req.freight_amount is not None else (src_out["tra"] or 0)),
        "stock_rows": active_stock,
    }


def _upsert_bikim2_pair(db: Session, row: Dict[str, Any], seq_base: int, info: Dict[str, Any], des: str) -> None:
    for offset, mov, fwh, twh in (
        (0, "01", info["fwh"], info["twh"]),
        (1, "02", info["twh"], info["fwh"]),
    ):
        seq = seq_base + offset
        params = {
            "cmp": info["cmp"],
            "brn": info["brn"],
            "itn": row["itn"][:20],
            "col": row["col"][:4],
            "ser": row["ser"][:20],
            "idt": info["doc_date_num"],
            "mov": mov,
            "dcd": info["dcd"],
            "dno": info["dno"],
            "seq": seq,
            "des": des[:30],
            "fwh": fwh[:3],
            "twh": twh[:3],
            "qt1": row["qt1"],
            "qt2": row["qt2"],
            "ct1": row["ct1"],
            "ct2": row["ct2"],
            "abb": info["twh1"][:3],
        }
        upd = db.execute(
            text("""
                UPDATE iszdta."BIKIM2"
                SET "STSIM2"='A', "ITNIM2"=:itn, "COLIM2"=:col, "SERIM2"=:ser, "IDTIM2"=:idt,
                    "DESIM2"=:des, "FWHIM2"=:fwh, "TWHIM2"=:twh,
                    "QT1IM2"=:qt1, "QT2IM2"=:qt2, "CT1IM2"=:ct1, "CT2IM2"=:ct2,
                    "AT1IM2"=0, "AT2IM2"=0, "UC1IM2"=0, "UC2IM2"=0, "ABBIM2"=:abb
                WHERE TRIM("CMPIM2")=:cmp AND TRIM("BRNIM2")=:brn AND TRIM("DCDIM2")=:dcd
                  AND "DNOIM2"=:dno AND "SEQIM2"=:seq AND TRIM("MOVIM2")=:mov
            """),
            params,
        )
        if upd.rowcount == 0:
            db.execute(
                text("""
                    INSERT INTO iszdta."BIKIM2" (
                        "STSIM2","CMPIM2","BRNIM2","ITNIM2","COLIM2","SERIM2","IDTIM2","MOVIM2",
                        "DCDIM2","DNOIM2","SEQIM2","DEPIM2","DESIM2","FWHIM2","TWHIM2",
                        "QT1IM2","QT2IM2","CT1IM2","CT2IM2","AT1IM2","AT2IM2","UC1IM2","UC2IM2","ABBIM2"
                    ) VALUES (
                        'A',:cmp,:brn,:itn,:col,:ser,:idt,:mov,
                        :dcd,:dno,:seq,'',:des,:fwh,:twh,
                        :qt1,:qt2,:ct1,:ct2,0,0,0,0,:abb
                    )
                """),
                params,
            )


def _upsert_bikit2_pair(
    db: Session, row: Dict[str, Any], seq_base: int, info: Dict[str, Any], des: str, na1: str, na2: str, uid: str
) -> None:
    for offset, mov, fwh, twh in (
        (0, "01", info["fwh"], info["twh"]),
        (1, "02", info["twh"], info["fwh"]),
    ):
        seq = seq_base + offset
        params = {
            "cmp": info["cmp"],
            "brn": info["brn"],
            "itn": row["itn"][:20],
            "col": row["col"][:4],
            "ser": row["ser"][:20],
            "idt": info["doc_date_num"],
            "mov": mov,
            "dcd": info["dcd"],
            "dno": info["dno"],
            "seq": seq,
            "na1": na1[:30],
            "na2": na2[:30],
            "tra": info["tramt"],
            "des": des[:30],
            "fwh": fwh[:3],
            "twh": twh[:3],
            "qt1": row["qt1"],
            "qt2": row["qt2"],
            "ct1": row["ct1"],
            "ct2": row["ct2"],
            "abb": info["twh1"][:3],
            "rdn": info["rdno"][:15],
            "rdt": info["rdte"],
            "usr": uid[:10],
        }
        upd = db.execute(
            text("""
                UPDATE iszdta."BIKIT2"
                SET "STSIT2"='A', "ITNIT2"=:itn, "COLIT2"=:col, "SERIT2"=:ser, "IDTIT2"=:idt,
                    "MOVIT2"=:mov, "DEPIT2"='', "NA1IT2"=:na1, "NA2IT2"=:na2, "TRAIT2"=:tra,
                    "DESIT2"=:des, "FWHIT2"=:fwh, "TWHIT2"=:twh,
                    "QT1IT2"=:qt1, "QT2IT2"=:qt2, "CT1IT2"=:ct1, "CT2IT2"=:ct2,
                    "AT1IT2"=0, "AT2IT2"=0, "UC1IT2"=0, "UC2IT2"=0, "ABBIT2"=:abb,
                    "FURIT2"='Y', "RVDIT2"='', "RDNIT2"=:rdn, "RDTIT2"=:rdt,
                    "PRTIT2"='N', "USRIT2"=:usr, "WSTIT2"='WEB-APP', "FOMIT2"='1'
                WHERE TRIM("CMPIT2")=:cmp AND TRIM("BRNIT2")=:brn AND TRIM("DCDIT2")=:dcd
                  AND "DNOIT2"=:dno AND "SEQIT2"=:seq
            """),
            params,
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
                        0,0,0,0,:abb,'Y','',:rdn,
                        :rdt,0,'N',:usr,'WEB-APP','1'
                    )
                """),
                params,
            )


def _lookup_pm4_accounts(db: Session, cmp_c: str, typ: str, d1: str, d2: str) -> Tuple[str, str]:
    row = db.execute(
        text(
            'SELECT TRIM("AC1PM4") AS a1, TRIM("AC2PM4") AS a2 FROM iszdta."GSKPM4" '
            'WHERE TRIM("CMPPM4")=:c AND TRIM("TYPPM4")=:t ORDER BY "LVLPM4" ASC LIMIT 1'
        ),
        {"c": cmp_c, "t": typ},
    ).mappings().fetchone()
    if row:
        return (row["a1"] or d1).strip(), (row["a2"] or d2).strip()
    return d1, d2


def _write_gl_entries(
    db: Session, info: Dict[str, Any], wrkvat: float, wrkcst: float, wrkadd: float, uid: str
) -> None:
    if round(wrkvat, 2) == 0:
        return
    ac1_pur, ac2_pur = _lookup_pm4_accounts(db, info["cmp"], "PUR", "072100", "912100")
    ac1_sg2, ac2_sg2 = _lookup_pm4_accounts(db, info["cmp"], "SG2", "912102", "072102")
    twh_pfx = f"{whs_to_branch(info['twh'])}01".ljust(6)[:6]
    ho_pfx = "0001  "
    lines: List[Tuple[str, str, float, str]] = [
        ("D", ac1_pur, round(wrkvat, 2), twh_pfx),
        ("C", ac2_pur, round(wrkvat, 2), twh_pfx),
    ]
    if round(wrkcst, 2) != 0:
        lines.append(("D", "911100", round(wrkcst, 2), twh_pfx))
    if round(wrkadd, 2) != 0:
        lines.append(("D", "911110", round(wrkadd, 2), twh_pfx))
    lines.extend(
        [
            ("D", ac1_sg2, round(wrkvat, 2), ho_pfx),
            ("C", ac2_sg2, round(wrkvat, 2), ho_pfx),
            ("C", "911102", round(wrkvat, 2), ho_pfx),
        ]
    )
    now_time = int(datetime.now().strftime("%H%M%S"))
    dno_str = str(info["dno"])
    for idx, (dcr, acc, amt, pfx) in enumerate(lines, start=1):
        acc_p = acc.ljust(7)
        common = {
            "yar": info["yy"],
            "cmp": info["cmp"],
            "brn": info["brn"],
            "prd": info["mm"],
            "dcd": "422",
            "dno": info["dno"],
            "seq": idx,
            "ddt": info["doc_date_num"],
            "rno": dno_str,
            "rsq": idx,
            "rdt": info["doc_date_num"],
            "pfx": pfx,
            "agp": acc_p[0],
            "asg": acc_p[1],
            "atp": acc_p[2:4],
            "arn": acc_p[4:7],
            "dcr": dcr,
            "amt": amt,
            "usr": uid[:10],
            "udt": info["doc_date_num"],
            "tim": now_time,
        }
        u1 = db.execute(
            text("""
                UPDATE iszdta."GSKGT1"
                SET "STSGT1"='A', "DDTGT1"=:ddt, "AGPGT1"=:agp, "ASGGT1"=:asg, "ATPGT1"=:atp,
                    "ARNGT1"=:arn, "DCRGT1"=:dcr, "AMTGT1"=:amt, "PFXGT1"=:pfx,
                    "USRGT1"=:usr, "UDTGT1"=:udt, "TIMGT1"=:tim
                WHERE "YARGT1"=:yar AND TRIM("CMPGT1")=:cmp AND TRIM("BRNGT1")=:brn
                  AND "PRDGT1"=:prd AND TRIM("DCDGT1")=:dcd AND "DNOGT1"=:dno AND "SEQGT1"=:seq
            """),
            common,
        )
        if u1.rowcount == 0:
            db.execute(
                text("""
                    INSERT INTO iszdta."GSKGT1" (
                        "STSGT1","YARGT1","CMPGT1","BRNGT1","PRDGT1","DCDGT1","DNOGT1","SEQGT1",
                        "BATGT1","DDTGT1","NARGT1","RVCGT1","RCDGT1","RNOGT1","RSQGT1","RDTGT1",
                        "PFXGT1","AGPGT1","ASGGT1","ATPGT1","ARNGT1","VATGT1","LNKGT1","DCRGT1",
                        "AMTGT1","USRGT1","UDTGT1","TIMGT1"
                    ) VALUES (
                        'A',:yar,:cmp,:brn,:prd,:dcd,:dno,:seq,
                        0,:ddt,'','',:dcd,:rno,:rsq,:rdt,
                        :pfx,:agp,:asg,:atp,:arn,'N','N',:dcr,
                        :amt,:usr,:udt,:tim
                    )
                """),
                common,
            )
        u2 = db.execute(
            text("""
                UPDATE iszdta."GSKGMM"
                SET "STSGMM"='A', "DDTGMM"=:ddt, "AGPGMM"=:agp, "ASGGMM"=:asg, "ATPGMM"=:atp,
                    "ARNGMM"=:arn, "DCRGMM"=:dcr, "AMTGMM"=:amt, "PFXGMM"=:pfx,
                    "USRGMM"=:usr, "UDTGMM"=:udt, "TIMGMM"=:tim
                WHERE "YARGMM"=:yar AND TRIM("CMPGMM")=:cmp AND TRIM("BRNGMM")=:brn
                  AND "PRDGMM"=:prd AND TRIM("DCDGMM")=:dcd AND "DNOGMM"=:dno AND "SEQGMM"=:seq
            """),
            common,
        )
        if u2.rowcount == 0:
            db.execute(
                text("""
                    INSERT INTO iszdta."GSKGMM" (
                        "STSGMM","YARGMM","CMPGMM","BRNGMM","PRDGMM","DCDGMM","DNOGMM","SEQGMM",
                        "BATGMM","DDTGMM","NARGMM","RVCGMM","RCDGMM","RNOGMM","RSQGMM","RDTGMM",
                        "PFXGMM","AGPGMM","ASGGMM","ATPGMM","ARNGMM","VATGMM","LNKGMM","DCRGMM",
                        "AMTGMM","USRGMM","UDTGMM","TIMGMM"
                    ) VALUES (
                        'A',:yar,:cmp,:brn,:prd,:dcd,:dno,:seq,
                        0,:ddt,'','',:dcd,:rno,:rsq,:rdt,
                        :pfx,:agp,:asg,:atp,:arn,'N','N',:dcr,
                        :amt,:usr,:udt,:tim
                    )
                """),
                common,
            )


def _execute_transfer_save(db: Session, info: Dict[str, Any], req: ICM260SaveRequest) -> None:
    des = _s(req.description) or f"Rec. From {info['twh']},{info['twh1']}"
    na1 = _s(req.remarks_1)
    na2 = _s(req.remarks_2)
    uid = _s(req.user_id) or "WEBUSER"
    wrkvat, wrkcst, wrkadd = 0.0, 0.0, 0.0
    twh_brn = whs_to_branch(info["twh"])

    for idx, row in enumerate(info["stock_rows"], start=1):
        seq_base = idx * 10
        _upsert_bikim2_pair(db, row, seq_base, info, des)
        _upsert_bikit2_pair(db, row, seq_base, info, des, na1, na2, uid)

        # ลบสต็อกจากคลัง GD2 และบวกเข้าคลังปลายทาง TWH# (UPDIM1 L1049-1088)
        db.execute(
            text(
                'DELETE FROM iszdta."BIKIM1" '
                'WHERE TRIM("CMPIM1")=:c AND TRIM("ITNIM1")=:i AND TRIM("COLIM1")=:col '
                'AND TRIM("SERIM1")=:s AND TRIM("WHSIM1")=\'GD2\''
            ),
            {"c": info["cmp"], "i": row["itn"], "col": row["col"], "s": row["ser"]},
        )
        upd_dest = db.execute(
            text("""
                UPDATE iszdta."BIKIM1"
                SET "STSIM1"='A',
                    "QT1IM1"=COALESCE("QT1IM1", 0) + :q1,
                    "QT2IM1"=COALESCE("QT2IM1", 0) + :q2,
                    "CT1IM1"=COALESCE("CT1IM1", 0) + :c1,
                    "CT2IM1"=COALESCE("CT2IM1", 0) + :c2,
                    "AQ1IM1"=COALESCE("QT1IM1", 0) + :q1,
                    "AQ2IM1"=COALESCE("QT2IM1", 0) + :q2,
                    "AC1IM1"=COALESCE("CT1IM1", 0) + :c1,
                    "AC2IM1"=COALESCE("CT2IM1", 0) + :c2,
                    "ITCIM1"=:itc, "BRDIM1"=:brd, "SRSIM1"=:srs,
                    "CDTIM1"=:idt, "RSSIM1"='3'
                WHERE TRIM("CMPIM1")=:c AND TRIM("ITNIM1")=:i AND TRIM("COLIM1")=:col
                  AND TRIM("SERIM1")=:s AND TRIM("WHSIM1")=:twh
            """),
            {
                "c": info["cmp"], "i": row["itn"][:20], "col": row["col"][:4], "s": row["ser"][:20],
                "twh": info["twh"][:3], "q1": row["qt1"], "q2": row["qt2"],
                "c1": row["ct1"], "c2": row["ct2"], "itc": row["itc"][:1],
                "brd": row["brd"][:2], "srs": row["srs"][:2], "idt": info["doc_date_num"],
            },
        )
        if upd_dest.rowcount == 0:
            db.execute(
                text("""
                    INSERT INTO iszdta."BIKIM1" (
                        "STSIM1","ITNIM1","COLIM1","SERIM1","CMPIM1","WHSIM1",
                        "QT1IM1","QT2IM1","CT1IM1","CT2IM1","RQ1IM1","RQ2IM1","RC1IM1","RC2IM1",
                        "AQ1IM1","AQ2IM1","AC1IM1","AC2IM1","ITCIM1","BRDIM1","SRSIM1","CDTIM1","RSSIM1"
                    ) VALUES (
                        'A',:i,:col,:s,:c,:twh,
                        :q1,:q2,:c1,:c2,0,0,0,0,
                        :q1,:q2,:c1,:c2,:itc,:brd,:srs,:idt,'3'
                    )
                """),
                {
                    "c": info["cmp"], "i": row["itn"][:20], "col": row["col"][:4], "s": row["ser"][:20],
                    "twh": info["twh"][:3], "q1": row["qt1"], "q2": row["qt2"],
                    "c1": row["ct1"], "c2": row["ct2"], "itc": row["itc"][:1],
                    "brd": row["brd"][:2], "srs": row["srs"][:2], "idt": info["doc_date_num"],
                },
            )

        if row["it_abb"] == "COG":
            wamt = float(row["ct1"] or 0) + float(row["ct2"] or 0)
            wrkvat += wamt
            if row["itc"] in ("A", "1", "2", "3", "4", "5", "6"):
                wrkcst += wamt
            else:
                wrkadd += wamt

        if row["itc"] in ("1", "2", "3", "4", "5", "6"):
            has_om3 = db.execute(
                text(
                    'SELECT 1 FROM iszdta."BIKOM3" '
                    'WHERE TRIM("CMPOM3")=:c AND TRIM("BRNOM3")=:b AND TRIM("PRDOM3")=:i '
                    'AND TRIM(COALESCE("COLOM3",\'\'))=:col AND TRIM("SEROM3")=:s LIMIT 1'
                ),
                {"c": info["cmp"], "b": twh_brn, "i": row["itn"], "col": row["col"], "s": row["ser"]},
            ).scalar()
            if not has_om3:
                db.execute(
                    text(
                        'UPDATE iszdta."BIKOM3" SET "BRNOM3"=:b, "TWHOM3"=:twh '
                        'WHERE TRIM("CMPOM3")=:c AND TRIM("PRDOM3")=:i AND TRIM(COALESCE("COLOM3",\'\'))=:col '
                        'AND TRIM("SEROM3")=:s AND TRIM("TWHOM3")=\'GD2\''
                    ),
                    {"b": twh_brn[:2], "twh": info["twh"][:3], "c": info["cmp"], "i": row["itn"], "col": row["col"], "s": row["ser"]},
                )

    # ปิดสถานะค้างรับบนใบโอนออก ICM250 (FURIM2='Y', FURIT2='Y')
    db.execute(
        text(
            'UPDATE iszdta."BIKIM2" SET "FURIM2"=\'Y\' '
            'WHERE TRIM("CMPIM2")=:c AND TRIM("SERIM2")=:s AND TRIM("TWHIM2")=\'GD2\' '
            'AND MOD(CAST(COALESCE("SEQIM2", 0) AS INTEGER), 10)=0 AND TRIM(COALESCE("MOVIM2", \'\'))=\'01\' '
            'AND TRIM(COALESCE("FURIM2",\'N\'))=\'N\' AND COALESCE(NULLIF(TRIM("STSIM2"),\'\'),\'A\')=\'A\''
        ),
        {"c": info["cmp"], "s": info["ser"]},
    )
    db.execute(
        text(
            'UPDATE iszdta."BIKIT2" SET "FURIT2"=\'Y\' '
            'WHERE TRIM("CMPIT2")=:c AND TRIM("SERIT2")=:s AND TRIM("TWHIT2")=\'GD2\' '
            'AND TRIM("FOMIT2")=\'2\' AND MOD(CAST(COALESCE("SEQIT2", 0) AS INTEGER), 10)=0 '
            'AND TRIM(COALESCE("MOVIT2", \'\'))=\'01\' AND TRIM(COALESCE("FURIT2",\'N\'))=\'N\' '
            'AND COALESCE(NULLIF(TRIM("STSIT2"),\'\'),\'A\')=\'A\''
        ),
        {"c": info["cmp"], "s": info["ser"]},
    )
    _write_gl_entries(db, info, wrkvat, wrkcst, wrkadd, uid)


def _rollback_voucher_effects(db: Session, cmp_c: str, brn_c: str, dcd_c: str, dno: int) -> None:
    """Rollback ตรงตาม RETIT2, RETIM2, RETGT1, RETGMM (ICM260 L1372-1595)."""
    rows = db.execute(
        text("""
            SELECT t."SEQIT2", TRIM(t."ITNIT2") AS itn, TRIM(t."COLIT2") AS col, TRIM(t."SERIT2") AS ser,
                   TRIM(t."FWHIT2") AS fwh, TRIM(t."TWHIT2") AS twh, t."IDTIT2" AS idt,
                   COALESCE(t."QT1IT2", 0) AS qt1, COALESCE(t."QT2IT2", 0) AS qt2,
                   COALESCE(t."CT1IT2", 0) AS ct1, COALESCE(t."CT2IT2", 0) AS ct2,
                   COALESCE(TRIM(p."ITCPM1"), '') AS itc, COALESCE(TRIM(p."BRDPM1"), '') AS brd,
                   COALESCE(TRIM(p."SRSPM1"), '') AS srs
            FROM iszdta."BIKIT2" t
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(p."ITNPM1") = TRIM(t."ITNIT2")
            WHERE TRIM(t."CMPIT2")=:c AND TRIM(t."BRNIT2")=:b AND TRIM(t."DCDIT2")=:d AND t."DNOIT2"=:dno
              AND COALESCE(NULLIF(TRIM(t."FOMIT2"), ''), '1') = '1'
              AND TRIM(COALESCE(t."FWHIT2", '')) = 'GD2'
              AND MOD(CAST(COALESCE(t."SEQIT2", 0) AS INTEGER), 10) = 0
              AND COALESCE(NULLIF(TRIM(t."STSIT2"), ''), 'A') = 'A'
        """),
        {"c": cmp_c, "b": brn_c, "d": dcd_c, "dno": dno},
    ).mappings().fetchall()
    if not rows:
        return

    db.execute(
        text(
            'UPDATE iszdta."BIKIT2" SET "STSIT2"=\'I\' '
            'WHERE TRIM("CMPIT2")=:c AND TRIM("BRNIT2")=:b AND TRIM("DCDIT2")=:d AND "DNOIT2"=:dno '
            'AND COALESCE(NULLIF(TRIM("FOMIT2"), \'\'), \'1\') = \'1\' '
            'AND (TRIM(COALESCE("FWHIT2", \'\')) = \'GD2\' OR TRIM(COALESCE("TWHIT2", \'\')) = \'GD2\')'
        ),
        {"c": cmp_c, "b": brn_c, "d": dcd_c, "dno": dno},
    )
    db.execute(
        text(
            'UPDATE iszdta."BIKIM2" SET "STSIM2"=\'I\' '
            'WHERE TRIM("CMPIM2")=:c AND TRIM("BRNIM2")=:b AND TRIM("DCDIM2")=:d AND "DNOIM2"=:dno '
            'AND (TRIM(COALESCE("FWHIM2", \'\')) = \'GD2\' OR TRIM(COALESCE("TWHIM2", \'\')) = \'GD2\')'
        ),
        {"c": cmp_c, "b": brn_c, "d": dcd_c, "dno": dno},
    )

    first_idt = 0
    for r in rows:
        first_idt = int(r["idt"] or 0)
        q1, q2 = float(r["qt1"] or 0), float(r["qt2"] or 0)
        c1, c2 = float(r["ct1"] or 0), float(r["ct2"] or 0)
        fwh, twh = r["fwh"], r["twh"]
        # คืนสต็อกกลับ FWHIT2 ('GD2')
        upd_src = db.execute(
            text("""
                UPDATE iszdta."BIKIM1"
                SET "STSIM1"='A',
                    "QT1IM1"=COALESCE("QT1IM1", 0) + :q1, "QT2IM1"=COALESCE("QT2IM1", 0) + :q2,
                    "CT1IM1"=COALESCE("CT1IM1", 0) + :c1, "CT2IM1"=COALESCE("CT2IM1", 0) + :c2,
                    "AQ1IM1"=COALESCE("QT1IM1", 0) + :q1, "AQ2IM1"=COALESCE("QT2IM1", 0) + :q2,
                    "AC1IM1"=COALESCE("CT1IM1", 0) + :c1, "AC2IM1"=COALESCE("CT2IM1", 0) + :c2,
                    "ITCIM1"=:itc, "BRDIM1"=:brd, "SRSIM1"=:srs, "RSSIM1"='3'
                WHERE TRIM("CMPIM1")=:c AND TRIM("ITNIM1")=:i AND TRIM("COLIM1")=:col
                  AND TRIM("SERIM1")=:s AND TRIM("WHSIM1")=:fwh
            """),
            {"c": cmp_c, "i": r["itn"], "col": r["col"], "s": r["ser"], "fwh": fwh, "q1": q1, "q2": q2, "c1": c1, "c2": c2, "itc": r["itc"][:1], "brd": r["brd"][:2], "srs": r["srs"][:2]},
        )
        if upd_src.rowcount == 0:
            db.execute(
                text("""
                    INSERT INTO iszdta."BIKIM1" (
                        "STSIM1","ITNIM1","COLIM1","SERIM1","CMPIM1","WHSIM1",
                        "QT1IM1","QT2IM1","CT1IM1","CT2IM1","RQ1IM1","RQ2IM1","RC1IM1","RC2IM1",
                        "AQ1IM1","AQ2IM1","AC1IM1","AC2IM1","ITCIM1","BRDIM1","SRSIM1","CDTIM1","RSSIM1"
                    ) VALUES (
                        'A',:i,:col,:s,:c,:fwh,
                        :q1,:q2,:c1,:c2,0,0,0,0,
                        :q1,:q2,:c1,:c2,:itc,:brd,:srs,:idt,'3'
                    )
                """),
                {"c": cmp_c, "i": r["itn"][:20], "col": r["col"][:4], "s": r["ser"][:20], "fwh": fwh[:3], "q1": q1, "q2": q2, "c1": c1, "c2": c2, "itc": r["itc"][:1], "brd": r["brd"][:2], "srs": r["srs"][:2], "idt": first_idt},
            )
        # ลบออกจากคลังปลายทาง TWHIT2
        db.execute(
            text('DELETE FROM iszdta."BIKIM1" WHERE TRIM("CMPIM1")=:c AND TRIM("ITNIM1")=:i AND TRIM("COLIM1")=:col AND TRIM("SERIM1")=:s AND TRIM("WHSIM1")=:twh'),
            {"c": cmp_c, "i": r["itn"], "col": r["col"], "s": r["ser"], "twh": twh},
        )
        if r["itc"] in ("1", "2", "3", "4", "5", "6"):
            src_brn = "00" if fwh == "GD2" else whs_to_branch(fwh)
            db.execute(
                text('UPDATE iszdta."BIKOM3" SET "BRNOM3"=:sb, "TWHOM3"=:fwh WHERE TRIM("CMPOM3")=:c AND TRIM("PRDOM3")=:i AND TRIM(COALESCE("COLOM3",\'\'))=:col AND TRIM("SEROM3")=:s AND TRIM("TWHOM3")=:twh'),
                {"sb": src_brn[:2], "fwh": fwh[:3], "c": cmp_c, "i": r["itn"], "col": r["col"], "s": r["ser"], "twh": twh},
            )
        if fwh == "GD2":
            db.execute(
                text(
                    'UPDATE iszdta."BIKIM2" SET "FURIM2"=\'N\' '
                    'WHERE TRIM("CMPIM2")=:c AND TRIM("SERIM2")=:s AND TRIM("TWHIM2")=\'GD2\' '
                    'AND MOD(CAST(COALESCE("SEQIM2", 0) AS INTEGER), 10)=0 '
                    'AND TRIM(COALESCE("MOVIM2", \'\'))=\'01\' AND TRIM(COALESCE("FURIM2",\'N\'))=\'Y\''
                ),
                {"c": cmp_c, "s": r["ser"]},
            )
            db.execute(
                text(
                    'UPDATE iszdta."BIKIT2" SET "FURIT2"=\'N\' '
                    'WHERE TRIM("CMPIT2")=:c AND TRIM("SERIT2")=:s AND TRIM("TWHIT2")=\'GD2\' '
                    'AND TRIM("FOMIT2")=\'2\' AND MOD(CAST(COALESCE("SEQIT2", 0) AS INTEGER), 10)=0 '
                    'AND TRIM(COALESCE("MOVIT2", \'\'))=\'01\' AND TRIM(COALESCE("FURIT2",\'N\'))=\'Y\''
                ),
                {"c": cmp_c, "s": r["ser"]},
            )

    if first_idt:
        d_str = str(first_idt).zfill(6)
        yy, mm = int(d_str[0:2]), int(d_str[2:4])
        db.execute(
            text('UPDATE iszdta."GSKGT1" SET "STSGT1"=\'I\' WHERE "YARGT1"=:y AND TRIM("CMPGT1")=:c AND TRIM("BRNGT1")=:b AND "PRDGT1"=:m AND TRIM("DCDGT1")=\'422\' AND "DNOGT1"=:dno'),
            {"y": yy, "c": cmp_c, "b": brn_c, "m": mm, "dno": dno},
        )
        db.execute(
            text('UPDATE iszdta."GSKGMM" SET "STSGMM"=\'I\' WHERE "YARGMM"=:y AND TRIM("CMPGMM")=:c AND TRIM("BRNGMM")=:b AND "PRDGMM"=:m AND TRIM("DCDGMM")=\'422\' AND "DNOGMM"=:dno'),
            {"y": yy, "c": cmp_c, "b": brn_c, "m": mm, "dno": dno},
        )


def create_icm260_voucher(db: Session, req: ICM260SaveRequest) -> Dict[str, Any]:
    try:
        info = _validate_and_load_sources(db, req, check_nb1=True)
        month_col = f"N{info['mm']:02d}NB1"
        cur_nb = db.execute(
            text(
                f'SELECT "{month_col}" FROM iszdta."BIKNB1" '
                'WHERE TRIM("CMPNB1")=:c AND TRIM("BRNNB1")=:b AND TRIM("DCDNB1")=:d AND "YARNB1"=:y FOR UPDATE'
            ),
            {"c": info["cmp"], "b": info["brn"], "d": info["dcd"], "y": info["yy"]},
        ).scalar()
        if cur_nb is None:
            raise HTTPException(status_code=400, detail="ไม่พบข้อมูลเลขที่เอกสารในตารางคุมเลข")

        base_month = info["mm"] * 10000
        cur_val = int(cur_nb or 0)
        new_dno = (base_month + 1) if cur_val <= base_month else (cur_val + 1)
        db.execute(
            text(
                f'UPDATE iszdta."BIKNB1" SET "{month_col}"=:n '
                'WHERE TRIM("CMPNB1")=:c AND TRIM("BRNNB1")=:b AND TRIM("DCDNB1")=:d AND "YARNB1"=:y'
            ),
            {"n": new_dno, "c": info["cmp"], "b": info["brn"], "d": info["dcd"], "y": info["yy"]},
        )
        info["dno"] = new_dno
        _execute_transfer_save(db, info, req)
        db.commit()
        return {
            "success": True,
            "message": f"บันทึกใบโอนรับสินค้าระหว่างสาขา เลขที่ {str(new_dno).zfill(6)} สำเร็จแล้ว",
            "doc_code": info["dcd"],
            "doc_no": new_dno,
            "doc_no_formatted": str(new_dno).zfill(6),
            "company_code": info["cmp"],
            "branch_code": info["brn"],
        }
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"เกิดข้อผิดพลาดในการบันทึกเอกสาร: {str(e)}")


def update_icm260_voucher(
    db: Session, doc_code: str, doc_no: int, req: ICM260SaveRequest
) -> Dict[str, Any]:
    clean_dcd = _s(doc_code)
    cmp_c = _s(req.company_code) or "99"
    brn_c = _s(req.branch_code) or "00"
    try:
        existing = get_icm260_detail(db, clean_dcd, doc_no, cmp_c, brn_c)
        if not existing["can_edit"]:
            raise HTTPException(status_code=400, detail=existing["lock_reason"] or "ไม่สามารถแก้ไขเอกสารนี้ได้")

        _rollback_voucher_effects(db, cmp_c, brn_c, clean_dcd, doc_no)
        info = _validate_and_load_sources(db, req, check_nb1=False)
        info["dno"] = doc_no
        _execute_transfer_save(db, info, req)
        db.commit()
        return {
            "success": True,
            "message": f"บันทึกการแก้ไขใบโอนรับสินค้าระหว่างสาขา เลขที่ {str(doc_no).zfill(6)} สำเร็จแล้ว",
            "doc_code": clean_dcd,
            "doc_no": doc_no,
            "doc_no_formatted": str(doc_no).zfill(6),
            "company_code": cmp_c,
            "branch_code": brn_c,
        }
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"เกิดข้อผิดพลาดในการแก้ไขเอกสาร: {str(e)}")


def cancel_icm260_voucher(
    db: Session,
    doc_code: str,
    doc_no: int,
    company_code: Optional[str] = None,
    branch_code: Optional[str] = None,
) -> Dict[str, Any]:
    clean_dcd = _s(doc_code)
    try:
        detail = get_icm260_detail(db, clean_dcd, doc_no, company_code, branch_code)
        if not detail["can_cancel"]:
            raise HTTPException(status_code=400, detail=detail["lock_reason"] or "ไม่สามารถยกเลิกเอกสารนี้ได้")
        _rollback_voucher_effects(db, detail["company_code"], detail["branch_code"], clean_dcd, doc_no)
        db.commit()
        return {
            "success": True,
            "message": f"ยกเลิกใบโอนรับสินค้าระหว่างสาขา เลขที่ {str(doc_no).zfill(6)} เรียบร้อยแล้ว",
        }
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"เกิดข้อผิดพลาดในการยกเลิกเอกสาร: {str(e)}")


def reprint_icm260_voucher(
    db: Session,
    doc_code: str,
    doc_no: int,
    company_code: Optional[str] = None,
    branch_code: Optional[str] = None,
) -> Dict[str, Any]:
    clean_dcd = _s(doc_code)
    conds = [
        'TRIM("DCDIT2")=:d',
        '"DNOIT2"=:dno',
        'COALESCE(NULLIF(TRIM("FOMIT2"), \'\'), \'1\') = \'1\'',
        '(TRIM(COALESCE("FWHIT2", \'\')) = \'GD2\' OR TRIM(COALESCE("TWHIT2", \'\')) = \'GD2\')',
    ]
    params: Dict[str, Any] = {"d": clean_dcd, "dno": doc_no}
    if company_code and company_code.strip():
        conds.append('TRIM("CMPIT2")=:c')
        params["c"] = company_code.strip()
    if branch_code and branch_code.strip():
        conds.append('TRIM("BRNIT2")=:b')
        params["b"] = branch_code.strip()
    res = db.execute(
        text(f'UPDATE iszdta."BIKIT2" SET "PRTIT2"=\'Y\' WHERE {" AND ".join(conds)}'),
        params,
    )
    if res.rowcount == 0:
        raise HTTPException(status_code=404, detail="ไม่พบเอกสารสำหรับอัปเดตสถานะการพิมพ์")
    db.commit()
    return {"success": True, "is_printed": True}
