"""
ICM110C Service Layer — ขั้นตอนการรับ/เบิก/โอน สินค้าเข้าคลัง
100% Faithful to AS/400 INVSRC: ICM110.src (78/78 SRs), ICM110S.src, ICM111P, ICM112P
Tables (iszdta): BIKIT2, BIKIM1, BIKIM2, BIKIM3, BIKIM4, BIKNB1, BIKPM1, BIKSTY, BIKCDE, BIKSBN
"""
import datetime
from decimal import Decimal, ROUND_HALF_UP
from typing import Any, Dict, List, Optional, Tuple
from fastapi import HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.orm import Session

# AS/400 ICM110.src lines 269-289: DCD(1..21) -> (doc_code, mov_code) -> SOH ('+' or '-')
DCD_MOV_SOH: Dict[str, Dict[str, str]] = {
    "211": {"11": "+", "12": "+", "14": "+", "15": "+", "19": "+"},
    "212": {"21": "-", "22": "-", "24": "-", "25": "-", "26": "-", "27": "-", "28": "-", "29": "-"},
    "213": {"13": "+", "23": "-"},
    "214": {"31": "+", "32": "-"},
    "221": {"01": "-"},  # Paired automatically with 02 (+) on SEQ = n*10 + 1
    "222": {"03": "-"},  # Paired automatically with 04 (+) on SEQ = n*10 + 1
}

PAIRED_MOV: Dict[str, str] = {"221": "02", "222": "04"}

DOC_TITLES: Dict[str, str] = {
    "211": "เอกสารรับสินค้า",
    "212": "เอกสารจ่ายสินค้า",
    "213": "เอกสารการผลิต",
    "214": "เอกสารปรับปรุงต้นทุน",
    "221": "โอนสินค้าระหว่างคลัง",
    "222": "โอนสินค้าระหว่างสไตร์",
}


class ICM110LineInput(BaseModel):
    seq_no: Optional[int] = None
    status: Optional[str] = "A"
    movement_code: str = ""
    from_whs: Optional[str] = ""
    to_whs: Optional[str] = ""
    item_code: str = ""
    color_code: Optional[str] = ""
    serial_no: Optional[str] = ""
    serial_no_to: Optional[str] = ""
    qty: float = 0.0
    qty2: float = 0.0
    unit_cost: Optional[float] = 0.0
    unit_cost2: Optional[float] = 0.0
    total_amount: Optional[float] = 0.0


class ICM110VoucherPayload(BaseModel):
    company_code: Optional[str] = "99"
    branch_code: Optional[str] = "00"
    doc_code: Optional[str] = "211"
    doc_date: Optional[str] = ""
    period: Optional[str] = ""
    department_code: Optional[str] = ""
    description: Optional[str] = ""
    remarks_1: Optional[str] = ""
    remarks_2: Optional[str] = ""
    ref_doc_no: Optional[str] = ""
    ref_doc_date: Optional[str] = ""
    transport_cost: Optional[float] = 0.0
    user_id: Optional[str] = "USER"
    items: List[ICM110LineInput] = Field(default_factory=list)


class ICM110CancelRequest(BaseModel):
    company_code: Optional[str] = None
    branch_code: Optional[str] = None
    reason: Optional[str] = ""


class ICM110BatchPrintItem(BaseModel):
    company_code: str = "99"
    branch_code: str = "00"
    doc_code: str
    doc_no: int


class ICM110BatchPrintRequest(BaseModel):
    vouchers: List[ICM110BatchPrintItem] = Field(default_factory=list)


def _round2(val: Any) -> float:
    return float(Decimal(str(val or 0.0)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))


def _round3(val: Any) -> float:
    return float(Decimal(str(val or 0.0)).quantize(Decimal("0.001"), rounding=ROUND_HALF_UP))


def _fmt_ymd_to_dmy(num_date: Optional[Any]) -> str:
    if not num_date or int(num_date) == 0:
        return ""
    s = str(int(num_date)).zfill(6)
    if len(s) == 6:
        return f"{s[4:6]}/{s[2:4]}/{s[0:2]}"
    if len(s) == 8:
        return f"{s[6:8]}/{s[4:6]}/{s[2:4]}"
    return str(num_date)


def _parse_dmy_to_ymd_opt(d_str: Optional[Any]) -> Optional[int]:
    if d_str is None or str(d_str).strip() == "":
        return None
    if isinstance(d_str, (int, float, Decimal)) and int(d_str) > 0:
        s6 = str(int(d_str)).zfill(6)[-6:]
        return int(s6)
    s = str(d_str).strip().replace("-", "/").replace(".", "/")
    if s.isdigit() and len(s) == 6:
        dd, mm, yyyy = int(s[0:2]), int(s[2:4]), 2000 + int(s[4:6])
    else:
        parts = s.split("/")
        if len(parts) != 3 or not all(p.isdigit() for p in parts):
            return None
        if len(parts[0]) == 4:
            yyyy, mm, dd = int(parts[0]), int(parts[1]), int(parts[2])
        else:
            dd, mm = int(parts[0]), int(parts[1])
            yr = int(parts[2])
            yyyy = (2000 + yr) if len(parts[2]) == 2 else ((yr - 543) if yr >= 2400 else yr)
    try:
        dt = datetime.date(yyyy, mm, dd)
    except ValueError:
        return None
    return int(f"{str(dt.year)[-2:]}{dt.month:02d}{dt.day:02d}")


def _parse_dmy_required(d_str: Optional[Any], label: str) -> Tuple[int, datetime.date]:
    ymd = _parse_dmy_to_ymd_opt(d_str)
    if ymd is None:
        raise HTTPException(status_code=400, detail=f"กรุณาระบุ{label}ให้ถูกต้อง (วว/ดด/ปป)")
    s6 = str(ymd).zfill(6)
    try:
        dt = datetime.date(2000 + int(s6[0:2]), int(s6[2:4]), int(s6[4:6]))
    except ValueError:
        raise HTTPException(status_code=400, detail=f"{label}ไม่มีอยู่จริงในปฏิทิน กรุณาตรวจสอบอีกครั้ง")
    return ymd, dt


def _get_lock_ymd(db: Session) -> Tuple[int, str]:
    va1 = db.execute(
        text("""
            SELECT "VA1CDE" FROM iszdta."BIKCDE"
            WHERE TRIM(COALESCE("FMTCDE", '1')) = '1'
              AND TRIM("CIDCDE") = 'DA'
              AND TRIM("CNOCDE") = '211'
            LIMIT 1
        """)
    ).scalar()
    if va1 and int(va1) > 0:
        dmy_s = str(int(va1)).zfill(6)
        lock_ymd = int(f"{dmy_s[4:6]}{dmy_s[2:4]}{dmy_s[0:2]}")
        lock_disp = f"{dmy_s[0:2]}/{dmy_s[2:4]}/{dmy_s[4:6]}"
        return lock_ymd, lock_disp
    return 0, ""


def _validate_period_and_lock(db: Session, period: Optional[str], idt_ymd: int) -> Tuple[int, int]:
    """AS/400 RTN004 + RTN002 (MSG# 0064, 0099, 0304): Validate MM/YY and BIKCDE 'DA'/'211'."""
    s6 = str(idt_ymd).zfill(6)
    idt_yy, idt_mm = int(s6[0:2]), int(s6[2:4])
    if period and str(period).strip():
        raw = str(period).strip().replace("-", "/")
        if "/" in raw:
            pts = raw.split("/")
            if len(pts) != 2 or not pts[0].isdigit() or not pts[1].isdigit():
                raise HTTPException(status_code=400, detail="งวดบัญชีไม่ถูกต้อง กรุณาระบุเป็น ดด/ปป")
            mm, yy = int(pts[0]), int(pts[1][-2:])
        elif raw.isdigit() and len(raw) == 4:
            mm, yy = int(raw[0:2]), int(raw[2:4])
        else:
            raise HTTPException(status_code=400, detail="งวดบัญชีไม่ถูกต้อง กรุณาระบุเป็น ดด/ปป")
        if mm < 1 or mm > 12 or yy > 41:
            raise HTTPException(status_code=400, detail="งวดบัญชีต้องมีเดือน 01–12 และปีไม่เกิน 41")
        if mm != idt_mm or yy != idt_yy:
            raise HTTPException(
                status_code=400,
                detail=f"วันที่เอกสารต้องอยู่ในงวดบัญชี {mm:02d}/{yy:02d} ที่ระบุไว้",
            )
    lock_ymd, lock_disp = _get_lock_ymd(db)
    if lock_ymd > 0 and idt_ymd < lock_ymd:
        raise HTTPException(
            status_code=400,
            detail=f"วันที่เอกสารอยู่ในงวดที่ปิดการบันทึกข้อมูลแล้ว (ต้องตั้งแต่วันที่ {lock_disp} เป็นต้นไป)",
        )
    return idt_mm, idt_yy


def _check_company_branch_sbn(
    db: Session, company_code: str, branch_code: str, doc_code: str, yy: int, user_id: Optional[str] = None
) -> None:
    """AS/400 RTN001 (MSG# 0017, 0283, 0270, 0046, 0218): Validate CM, BN, BIKSBN, DCD, BIKNB1."""
    cmp = (company_code or "").strip()[:2]
    brn = (branch_code or "").strip()[:2]
    dcd = (doc_code or "").strip()[:3]

    if not cmp or not db.execute(
        text('SELECT 1 FROM iszdta."BIKCDE" WHERE TRIM(COALESCE("FMTCDE",\'1\'))=\'1\' AND TRIM("CIDCDE")=\'CM\' AND TRIM("CNOCDE")=:c AND COALESCE(TRIM("STSCDE"),\'A\')!=\'I\' LIMIT 1'),
        {"c": cmp},
    ).scalar():
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสบริษัท {cmp} ในระบบ")

    if not brn or not db.execute(
        text('SELECT 1 FROM iszdta."BIKCDE" WHERE TRIM(COALESCE("FMTCDE",\'1\'))=\'1\' AND TRIM("CIDCDE")=\'BN\' AND TRIM("CNOCDE")=:bn AND COALESCE(TRIM("STSCDE"),\'A\')!=\'I\' LIMIT 1'),
        {"bn": f"{cmp}{brn}"},
    ).scalar():
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสสาขา {brn} ของบริษัท {cmp} ในระบบ")

    if user_id and user_id.strip():
        active_sbn = db.execute(
            text('SELECT TRIM(COALESCE("USRSBN",\'\')) AS usr, TRIM(COALESCE("BRNSBN",\'\')) AS brn FROM iszdta."BIKSBN" WHERE TRIM(COALESCE("USRSBN",\'\')) != \'\'')
        ).mappings().fetchall()
        if active_sbn:
            matched = [r["brn"] for r in active_sbn if r["usr"].upper() == user_id.strip().upper()]
            if not matched:
                raise HTTPException(status_code=400, detail=f"ผู้ใช้งาน {user_id.strip()} ไม่มีสิทธิ์เข้าถึงสาขา {brn}")
            if any(b for b in matched) and brn not in matched:
                raise HTTPException(status_code=400, detail=f"ผู้ใช้งาน {user_id.strip()} ไม่มีสิทธิ์ใช้งานสาขา {brn}")

    if dcd not in DCD_MOV_SOH:
        raise HTTPException(status_code=400, detail=f"ประเภทเอกสาร {dcd} ไม่ถูกต้อง")

    has_nb = db.execute(
        text('SELECT 1 FROM iszdta."BIKNB1" WHERE TRIM("CMPNB1")=:c AND TRIM("BRNNB1")=:b AND TRIM("DCDNB1")=:d AND "YARNB1"=:y LIMIT 1'),
        {"c": cmp, "b": brn, "d": dcd, "y": yy},
    ).scalar()
    if not has_nb:
        raise HTTPException(
            status_code=400,
            detail=f"ไม่พบข้อมูลคุมเลขที่เอกสารสำหรับบริษัท {cmp} สาขา {brn} ประเภท {dcd} ปี {yy:02d}",
        )


def _ebcdic_order_sql(col_expr: str) -> str:
    return f"""
        (CASE WHEN {col_expr} ~ '^[0-9]' THEN 2 ELSE 1 END),
        (CASE WHEN {col_expr} ~ '^[0-9]+$' THEN LPAD({col_expr}, 10, '0') ELSE {col_expr} END) ASC
    """


def get_icm110_warehouses(db: Session) -> List[Dict[str, Any]]:
    sql = text(f"""
        SELECT * FROM (
            SELECT DISTINCT TRIM("CNOCDE") AS code,
                   COALESCE(NULLIF(TRIM("TNMCDE"), ''), NULLIF(TRIM("ENMCDE"), ''), TRIM("CNOCDE")) AS name,
                   COALESCE(TRIM("ABBCDE"), '') AS abbr
            FROM iszdta."BIKCDE"
            WHERE TRIM("CIDCDE") = 'WH' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
              AND COALESCE(TRIM("STSCDE"), 'A') != 'I'
        ) sub ORDER BY {_ebcdic_order_sql('sub.code')}
    """)
    return [dict(r) for r in db.execute(sql).mappings().fetchall()]


def get_icm110_branches(db: Session, company: Optional[str] = None) -> List[Dict[str, Any]]:
    sql = text(f"""
        SELECT * FROM (
            SELECT DISTINCT TRIM("CNOCDE") AS full_code,
                   LEFT(TRIM("CNOCDE"), 2) AS company_code,
                   RIGHT(TRIM("CNOCDE"), 2) AS code,
                   COALESCE(NULLIF(TRIM("TNMCDE"), ''), NULLIF(TRIM("ENMCDE"), ''), TRIM("CNOCDE")) AS name
            FROM iszdta."BIKCDE"
            WHERE TRIM("CIDCDE") = 'BN' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
              AND COALESCE(TRIM("STSCDE"), 'A') != 'I'
        ) sub ORDER BY {_ebcdic_order_sql('sub.full_code')}
    """)
    rows = [dict(r) for r in db.execute(sql).mappings().fetchall()]
    if company and company.strip() and company.strip() != "ALL":
        c = company.strip()[:2]
        return [r for r in rows if r["company_code"] == c]
    return rows


def get_icm110_colors(db: Session, search: Optional[str] = None) -> List[Dict[str, Any]]:
    cond = ""
    params: Dict[str, Any] = {}
    if search and search.strip():
        cond = 'AND (TRIM("CNOCDE") ILIKE :s OR TRIM("TNMCDE") ILIKE :s OR TRIM("ENMCDE") ILIKE :s)'
        params["s"] = f"%{search.strip()}%"
    sql = text(f"""
        SELECT * FROM (
            SELECT DISTINCT TRIM("CNOCDE") AS code,
                   COALESCE(NULLIF(TRIM("TNMCDE"), ''), NULLIF(TRIM("ENMCDE"), ''), TRIM("CNOCDE")) AS name
            FROM iszdta."BIKCDE"
            WHERE TRIM("CIDCDE") = 'IC' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
              AND COALESCE(TRIM("STSCDE"), 'A') != 'I'
              {cond}
        ) sub ORDER BY {_ebcdic_order_sql('sub.code')}
    """)
    return [dict(r) for r in db.execute(sql, params).mappings().fetchall()]


def get_icm110_movements(db: Session, doc_code: Optional[str] = None) -> List[Dict[str, Any]]:
    sql = text(f"""
        SELECT * FROM (
            SELECT DISTINCT TRIM("CNOCDE") AS code,
                   COALESCE(NULLIF(TRIM("TNMCDE"), ''), NULLIF(TRIM("ENMCDE"), ''), TRIM("CNOCDE")) AS name
            FROM iszdta."BIKCDE"
            WHERE TRIM("CIDCDE") = 'MV' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
              AND COALESCE(TRIM("STSCDE"), 'A') != 'I'
        ) sub ORDER BY {_ebcdic_order_sql('sub.code')}
    """)
    rows = [dict(r) for r in db.execute(sql).mappings().fetchall()]
    if not doc_code or doc_code.strip() == "ALL":
        return rows
    dcd = doc_code.strip()
    valid = set(DCD_MOV_SOH.get(dcd, {}).keys())
    if not valid:
        return rows
    filtered = [r for r in rows if r["code"] in valid]
    for r in filtered:
        r["soh"] = DCD_MOV_SOH[dcd].get(r["code"], "+")
    return filtered


def preview_next_icm110_doc_no(
    db: Session,
    company_code: str = "99",
    branch_code: str = "00",
    doc_code: str = "211",
    doc_date: Optional[str] = None,
) -> Dict[str, Any]:
    """Read-only preview of next 6-digit BIKNB1 running number with monthly floor."""
    cmp = (company_code or "99").strip()[:2]
    brn = (branch_code or "00").strip()[:2]
    dcd = (doc_code or "211").strip()[:3]
    if doc_date and doc_date.strip():
        _, dt = _parse_dmy_required(doc_date, "วันที่เอกสาร")
    else:
        dt = datetime.date.today()
    yy = dt.year % 100
    mm = dt.month
    month_col = f"N{mm:02d}NB1"
    nb_val = db.execute(
        text(f"""
            SELECT "{month_col}" FROM iszdta."BIKNB1"
            WHERE TRIM("CMPNB1")=:c AND TRIM("BRNNB1")=:b AND TRIM("DCDNB1")=:d AND "YARNB1"=:y
            LIMIT 1
        """),
        {"c": cmp, "b": brn, "d": dcd, "y": yy},
    ).scalar()
    if nb_val is None:
        return {
            "found": False,
            "doc_code": dcd,
            "next_doc_no": "",
            "next_doc_no_numeric": None,
            "next_doc_no_formatted": "",
            "period": f"{mm:02d}/{yy:02d}",
            "year": yy,
            "month": mm,
        }
    base_no = mm * 10000
    cur_val = int(nb_val or 0)
    nxt = (cur_val + 1) if cur_val >= base_no else (base_no + 1)
    nxt_fmt = str(nxt).zfill(6)
    return {
        "found": True,
        "doc_code": dcd,
        "next_doc_no": nxt_fmt,
        "next_doc_no_numeric": nxt,
        "next_doc_no_formatted": nxt_fmt,
        "period": f"{mm:02d}/{yy:02d}",
        "year": yy,
        "month": mm,
    }


def get_icm110_options(db: Session) -> Dict[str, Any]:
    cmp_rows = db.execute(text(f"""
        SELECT * FROM (
            SELECT DISTINCT TRIM("CNOCDE") AS code,
                   COALESCE(NULLIF(TRIM("TNMCDE"), ''), NULLIF(TRIM("ENMCDE"), ''), TRIM("CNOCDE")) AS name
            FROM iszdta."BIKCDE"
            WHERE TRIM("CIDCDE") = 'CM' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
              AND COALESCE(TRIM("STSCDE"), 'A') != 'I'
        ) sub ORDER BY {_ebcdic_order_sql('sub.code')}
    """)).mappings().fetchall()
    dp_rows = db.execute(text(f"""
        SELECT * FROM (
            SELECT DISTINCT TRIM("CNOCDE") AS code,
                   COALESCE(NULLIF(TRIM("TNMCDE"), ''), NULLIF(TRIM("ENMCDE"), ''), TRIM("CNOCDE")) AS name
            FROM iszdta."BIKCDE"
            WHERE TRIM("CIDCDE") = 'DP' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
              AND COALESCE(TRIM("STSCDE"), 'A') != 'I'
        ) sub ORDER BY {_ebcdic_order_sql('sub.code')}
    """)).mappings().fetchall()
    _, lock_disp = _get_lock_ymd(db)
    return {
        "companies": [dict(r) for r in cmp_rows],
        "branches": get_icm110_branches(db),
        "departments": [dict(r) for r in dp_rows],
        "warehouses": get_icm110_warehouses(db),
        "colors": get_icm110_colors(db),
        "movements": get_icm110_movements(db),
        "doc_types": [
            {"code": k, "name": v, "movements": list(DCD_MOV_SOH[k].keys())}
            for k, v in DOC_TITLES.items()
        ],
        "lock_date_formatted": lock_disp,
    }


def get_icm110_products(
    db: Session,
    search: Optional[str] = None,
    whs: Optional[str] = None,
    company_code: Optional[str] = "99",
    limit: int = 120,
) -> List[Dict[str, Any]]:
    conds = ['p."ITNPM1" IS NOT NULL', 'TRIM(p."ITNPM1") != \'\'', 'COALESCE(TRIM(p."STSPM1"), \'A\') != \'I\'']
    params: Dict[str, Any] = {"limit": limit}
    if search and search.strip():
        conds.append('(TRIM(p."ITNPM1") ILIKE :s OR TRIM(p."TN1PM1") ILIKE :s OR TRIM(p."EN1PM1") ILIKE :s)')
        params["s"] = f"%{search.strip()}%"
    im1_cond = ['TRIM(p."ITNPM1") = TRIM(i."ITNIM1")']
    if company_code and company_code.strip():
        im1_cond.append('TRIM(i."CMPIM1") = :cmp')
        params["cmp"] = company_code.strip()[:2]
    if whs and whs.strip() and whs.strip() != "ALL":
        im1_cond.append('TRIM(i."WHSIM1") = :whs')
        params["whs"] = whs.strip()[:3]

    sql = text(f"""
        SELECT
            TRIM(p."ITNPM1") AS item_code,
            COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), NULLIF(TRIM(p."EN1PM1"), ''), TRIM(p."ITNPM1")) AS item_name,
            COALESCE(NULLIF(TRIM(p."UT1PM1"), ''), 'ชิ้น') AS unit,
            COALESCE(TRIM(p."UT2PM1"), '') AS unit2,
            GREATEST(1, COALESCE(p."CVTPM1", 1)) AS conv_factor,
            COALESCE(TRIM(p."STKPM1"), 'Y') AS stock_control,
            COALESCE(TRIM(p."LOTPM1"), 'N') AS lot_control,
            COALESCE(p."UC1PM1", 0) AS standard_cost,
            COALESCE(p."UC2PM1", 0) AS standard_cost2,
            COALESCE(p."UP1PM1", 0) AS retail_price,
            COALESCE(SUM(i."QT1IM1"), 0) AS on_hand_qty,
            COALESCE(SUM(i."QT2IM1"), 0) AS on_hand_qty2,
            COALESCE(SUM(i."CT1IM1"), 0) + COALESCE(SUM(i."CT2IM1"), 0) AS total_cost
        FROM iszdta."BIKPM1" p
        LEFT JOIN iszdta."BIKIM1" i ON {' AND '.join(im1_cond)}
        WHERE {' AND '.join(conds)}
        GROUP BY p."ITNPM1", p."TN1PM1", p."EN1PM1", p."UT1PM1", p."UT2PM1",
                 p."CVTPM1", p."STKPM1", p."LOTPM1", p."UC1PM1", p."UC2PM1", p."UP1PM1"
        ORDER BY {_ebcdic_order_sql('TRIM(p."ITNPM1")')}
        LIMIT :limit
    """)
    return [{
        "item_code": r["item_code"],
        "item_name": r["item_name"],
        "unit": r["unit"],
        "unit2": r["unit2"],
        "conv_factor": int(r["conv_factor"] or 1),
        "stock_control": r["stock_control"],
        "lot_control": r["lot_control"],
        "standard_cost": float(r["standard_cost"] or 0),
        "standard_cost2": float(r["standard_cost2"] or 0),
        "retail_price": float(r["retail_price"] or 0),
        "on_hand_qty": float(r["on_hand_qty"] or 0),
        "on_hand_qty2": float(r["on_hand_qty2"] or 0),
        "total_cost": float(r["total_cost"] or 0),
    } for r in db.execute(sql, params).mappings().fetchall()]


def get_icm110_serials(
    db: Session,
    search: Optional[str] = None,
    whs: Optional[str] = None,
    company_code: Optional[str] = "99",
    in_stock_only: bool = False,
    limit: int = 120,
) -> List[Dict[str, Any]]:
    conds = ['s."SERSTY" IS NOT NULL', 'TRIM(s."SERSTY") != \'\'']
    params: Dict[str, Any] = {"limit": limit, "cmp": (company_code or "99").strip()[:2]}
    if search and search.strip():
        conds.append('(TRIM(s."SERSTY") ILIKE :s OR TRIM(s."SNOSTY") ILIKE :s OR TRIM(s."TATSTY") ILIKE :s OR TRIM(COALESCE(i."ITNIM1", \'\')) ILIKE :s)')
        params["s"] = f"%{search.strip()}%"
    whs_cond = ""
    if whs and whs.strip() and whs.strip() != "ALL":
        whs_cond = 'AND TRIM(i."WHSIM1") = :whs'
        params["whs"] = whs.strip()[:3]
    if in_stock_only:
        conds.append('COALESCE(i."QT1IM1", 0) > 0')

    sql = text(f"""
        SELECT
            TRIM(s."SERSTY") AS serial_no,
            TRIM(s."SERSTY") AS frame_no,
            COALESCE(TRIM(s."SNOSTY"), '') AS engine_no,
            COALESCE(NULLIF(TRIM(s."TATSTY"), ''), COALESCE(TRIM(s."EATSTY"), '')) AS model_name,
            COALESCE(TRIM(i."ITNIM1"), '') AS item_code,
            COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), NULLIF(TRIM(p."EN1PM1"), ''), COALESCE(TRIM(s."TATSTY"), '')) AS item_name,
            COALESCE(TRIM(i."COLIM1"), '') AS color_code,
            COALESCE(TRIM(c."TNMCDE"), COALESCE(TRIM(i."COLIM1"), '')) AS color_name,
            COALESCE(TRIM(i."WHSIM1"), '') AS current_whs,
            COALESCE(TRIM(w."TNMCDE"), COALESCE(TRIM(i."WHSIM1"), '')) AS whs_name,
            COALESCE(i."QT1IM1", 0) AS on_hand_qty,
            COALESCE(i."QT2IM1", 0) AS on_hand_qty2,
            COALESCE(i."CT1IM1", 0) + COALESCE(i."CT2IM1", 0) AS total_cost,
            CASE
                WHEN (COALESCE(i."QT1IM1", 0) * GREATEST(1, COALESCE(p."CVTPM1", 1)) + COALESCE(i."QT2IM1", 0)) > 0
                THEN ROUND(
                    (COALESCE(i."CT1IM1", 0) + COALESCE(i."CT2IM1", 0))
                    / NULLIF(((COALESCE(i."QT1IM1", 0) * GREATEST(1, COALESCE(p."CVTPM1", 1)) + COALESCE(i."QT2IM1", 0))::numeric / GREATEST(1, COALESCE(p."CVTPM1", 1))), 0),
                    2
                )
                ELSE COALESCE(p."UC1PM1", 0)
            END AS unit_cost
        FROM iszdta."BIKSTY" s
        LEFT JOIN iszdta."BIKIM1" i
          ON TRIM(s."SERSTY") = TRIM(i."SERIM1") AND TRIM(i."CMPIM1") = :cmp {whs_cond}
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(i."ITNIM1") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKCDE" c ON TRIM(i."COLIM1") = TRIM(c."CNOCDE") AND TRIM(c."CIDCDE") = 'IC'
        LEFT JOIN iszdta."BIKCDE" w ON TRIM(i."WHSIM1") = TRIM(w."CNOCDE") AND TRIM(w."CIDCDE") = 'WH'
        WHERE {' AND '.join(conds)}
        ORDER BY COALESCE(i."QT1IM1", 0) DESC, TRIM(s."SERSTY") ASC
        LIMIT :limit
    """)
    return [{
        "serial_no": r["serial_no"],
        "frame_no": r["frame_no"],
        "engine_no": r["engine_no"],
        "model_name": r["model_name"],
        "item_code": r["item_code"],
        "item_name": r["item_name"],
        "color_code": r["color_code"],
        "color_name": r["color_name"],
        "current_whs": r["current_whs"],
        "whs_name": r["whs_name"],
        "on_hand_qty": float(r["on_hand_qty"] or 0),
        "on_hand_qty2": float(r["on_hand_qty2"] or 0),
        "total_cost": float(r["total_cost"] or 0),
        "unit_cost": float(r["unit_cost"] or 0),
    } for r in db.execute(sql, params).mappings().fetchall()]


def get_icm110_stock_balance(
    db: Session,
    company_code: str,
    item_code: str,
    color_code: str = "",
    serial_no: str = "",
    whs: str = "",
) -> Dict[str, Any]:
    pm = db.execute(
        text("""
            SELECT TRIM("ITNPM1") AS item_code,
                   COALESCE(NULLIF(TRIM("TN1PM1"), ''), NULLIF(TRIM("EN1PM1"), ''), TRIM("ITNPM1")) AS item_name,
                   COALESCE(NULLIF(TRIM("UT1PM1"), ''), 'ชิ้น') AS unit,
                   COALESCE(TRIM("UT2PM1"), '') AS unit2,
                   GREATEST(1, COALESCE("CVTPM1", 1)) AS cvt,
                   COALESCE("UC1PM1", 0) AS std_uc1,
                   COALESCE(TRIM("LOTPM1"), 'N') AS lot_control,
                   COALESCE(TRIM("STKPM1"), 'Y') AS stock_control
            FROM iszdta."BIKPM1"
            WHERE TRIM("ITNPM1") = :itn LIMIT 1
        """),
        {"itn": item_code.strip()},
    ).mappings().first()
    im1 = db.execute(
        text("""
            SELECT COALESCE("QT1IM1", 0) AS qt1, COALESCE("QT2IM1", 0) AS qt2,
                   COALESCE("CT1IM1", 0) AS ct1, COALESCE("CT2IM1", 0) AS ct2
            FROM iszdta."BIKIM1"
            WHERE TRIM("CMPIM1") = :cmp AND TRIM("ITNIM1") = :itn
              AND TRIM(COALESCE("COLIM1", '')) = :col
              AND TRIM(COALESCE("SERIM1", '')) = :ser
              AND TRIM("WHSIM1") = :whs
            LIMIT 1
        """),
        {
            "cmp": company_code.strip()[:2],
            "itn": item_code.strip(),
            "col": color_code.strip(),
            "ser": serial_no.strip(),
            "whs": whs.strip(),
        },
    ).mappings().first()
    cvt = int(pm["cvt"]) if pm else 1
    qt1 = int(im1["qt1"]) if im1 else 0
    qt2 = int(im1["qt2"]) if im1 else 0
    tot_cos = _round2((float(im1["ct1"]) + float(im1["ct2"])) if im1 else 0.0)
    tot_qty = qt1 * cvt + qt2
    avg_uc1 = _round2((tot_cos * cvt) / tot_qty) if tot_qty > 0 else float(pm["std_uc1"] if pm else 0.0)
    return {
        "found_product": bool(pm),
        "item_code": pm["item_code"] if pm else item_code.strip(),
        "item_name": pm["item_name"] if pm else "",
        "unit": pm["unit"] if pm else "ชิ้น",
        "unit2": pm["unit2"] if pm else "",
        "conv_factor": cvt,
        "lot_control": pm["lot_control"] if pm else "N",
        "stock_control": pm["stock_control"] if pm else "Y",
        "on_hand_qty": qt1,
        "on_hand_qty2": qt2,
        "on_hand_total_cost": tot_cos,
        "avg_unit_cost": avg_uc1,
    }


def list_icm110_vouchers(
    db: Session,
    company_code: Optional[str] = "99",
    branch_code: Optional[str] = None,
    doc_code: Optional[str] = "ALL",
    warehouse: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    period: Optional[str] = None,
    status: Optional[str] = "ALL",
    manage_mode: Optional[str] = "ALL",
    search: Optional[str] = None,
    limit: int = 500,
    offset: int = 0,
) -> Dict[str, Any]:
    lock_ymd, lock_disp = _get_lock_ymd(db)
    conds = [
        'TRIM(t."DCDIT2") IN (\'211\', \'212\', \'213\', \'214\', \'221\', \'222\')',
        'MOD(CAST(COALESCE(t."SEQIT2", 0) AS INTEGER), 10) = 0',
        'COALESCE(NULLIF(TRIM(t."FOMIT2"), \'\'), \'1\') = \'1\'',
        'TRIM(COALESCE(t."FWHIT2", \'\')) NOT IN (\'GD1\', \'GD2\', \'GD3\')',
        'TRIM(COALESCE(t."TWHIT2", \'\')) NOT IN (\'GD1\', \'GD2\', \'GD3\')',
    ]
    params: Dict[str, Any] = {"limit": limit, "offset": offset, "lock_ymd": lock_ymd}

    if company_code and company_code.strip() and company_code.strip() != "ALL":
        conds.append('TRIM(t."CMPIT2") = :cmp')
        params["cmp"] = company_code.strip()[:2]
    if branch_code and branch_code.strip() and branch_code.strip() != "ALL":
        conds.append('TRIM(t."BRNIT2") = :brn')
        params["brn"] = branch_code.strip()[:2]
    if doc_code and doc_code.strip() and doc_code.strip() != "ALL":
        conds.append('TRIM(t."DCDIT2") = :dcd')
        params["dcd"] = doc_code.strip()[:3]
    if warehouse and warehouse.strip() and warehouse.strip() != "ALL":
        conds.append('(TRIM(t."FWHIT2") = :whs OR TRIM(t."TWHIT2") = :whs)')
        params["whs"] = warehouse.strip()[:3]

    df_num = _parse_dmy_to_ymd_opt(date_from)
    if df_num:
        conds.append('t."IDTIT2" >= :df')
        params["df"] = df_num
    dt_num = _parse_dmy_to_ymd_opt(date_to)
    if dt_num:
        conds.append('t."IDTIT2" <= :dt')
        params["dt"] = dt_num

    if period and period.strip():
        p_clean = period.strip().replace("/", "").replace("-", "")
        if len(p_clean) == 4 and p_clean.isdigit():
            conds.append('LPAD(CAST(t."IDTIT2" AS TEXT), 6, \'0\') LIKE :p_yymm')
            params["p_yymm"] = f"{p_clean[2:]}{p_clean[:2]}%"

    if search and search.strip():
        conds.append("""(
            LPAD(CAST(t."DNOIT2" AS TEXT), 6, '0') ILIKE :s
            OR CAST(t."DNOIT2" AS TEXT) ILIKE :s
            OR TRIM(COALESCE(t."ITNIT2", '')) ILIKE :s
            OR TRIM(COALESCE(t."SERIT2", '')) ILIKE :s
            OR TRIM(COALESCE(t."DESIT2", '')) ILIKE :s
            OR TRIM(COALESCE(t."NA1IT2", '')) ILIKE :s
            OR TRIM(COALESCE(t."NA2IT2", '')) ILIKE :s
        )""")
        params["s"] = f"%{search.strip()}%"

    having_parts = []
    if status and status.strip().upper() in ("A", "I"):
        st = status.strip().upper()
        if st == "A":
            having_parts.append("BOOL_OR(COALESCE(NULLIF(TRIM(t.\"STSIT2\"), ''), 'A') = 'A')")
        else:
            having_parts.append("NOT BOOL_OR(COALESCE(NULLIF(TRIM(t.\"STSIT2\"), ''), 'A') = 'A')")
    if manage_mode and manage_mode.strip().upper() == "EDITABLE":
        having_parts.append("BOOL_OR(COALESCE(NULLIF(TRIM(t.\"STSIT2\"), ''), 'A') = 'A') AND (:lock_ymd = 0 OR MAX(t.\"IDTIT2\") >= :lock_ymd)")
    elif manage_mode and manage_mode.strip().upper() == "LOCKED":
        having_parts.append("(NOT BOOL_OR(COALESCE(NULLIF(TRIM(t.\"STSIT2\"), ''), 'A') = 'A') OR (:lock_ymd > 0 AND MAX(t.\"IDTIT2\") < :lock_ymd))")

    having_sql = f"HAVING {' AND '.join(having_parts)}" if having_parts else ""
    where_sql = " AND ".join(conds)

    base_cte = f"""
        WITH grouped AS (
            SELECT
                CASE WHEN BOOL_OR(COALESCE(NULLIF(TRIM(t."STSIT2"), ''), 'A') = 'A') THEN 'A' ELSE 'I' END AS status,
                TRIM(t."CMPIT2") AS company_code,
                TRIM(t."BRNIT2") AS branch_code,
                TRIM(t."DCDIT2") AS doc_code,
                t."DNOIT2" AS doc_no,
                MAX(t."IDTIT2") AS doc_date,
                MAX(TRIM(COALESCE(t."MOVIT2", ''))) AS movement_code,
                MAX(TRIM(COALESCE(m."TNMCDE", ''))) AS movement_name,
                MAX(TRIM(COALESCE(t."FWHIT2", ''))) AS from_whs,
                MAX(TRIM(COALESCE(fw."TNMCDE", ''))) AS from_whs_name,
                MAX(TRIM(COALESCE(t."TWHIT2", ''))) AS to_whs,
                MAX(TRIM(COALESCE(tw."TNMCDE", ''))) AS to_whs_name,
                COUNT(t."SEQIT2") AS item_count,
                SUM(CASE WHEN COALESCE(NULLIF(TRIM(t."STSIT2"), ''), 'A') = 'A' THEN COALESCE(t."QT1IT2", 0) ELSE 0 END) AS total_qty,
                SUM(CASE WHEN COALESCE(NULLIF(TRIM(t."STSIT2"), ''), 'A') = 'A' THEN COALESCE(t."CT1IT2", 0) + COALESCE(t."CT2IT2", 0) ELSE 0 END) AS total_amount,
                MAX(TRIM(COALESCE(t."DESIT2", ''))) AS description,
                MAX(TRIM(COALESCE(t."NA1IT2", ''))) AS remarks_1,
                MAX(TRIM(COALESCE(t."NA2IT2", ''))) AS remarks_2,
                MAX(TRIM(COALESCE(t."USRIT2", ''))) AS user_id,
                BOOL_OR(TRIM(COALESCE(t."PRTIT2", 'N')) = 'Y') AS is_printed
            FROM iszdta."BIKIT2" t
            LEFT JOIN iszdta."BIKCDE" m ON TRIM(t."MOVIT2") = TRIM(m."CNOCDE") AND TRIM(m."CIDCDE") = 'MV'
            LEFT JOIN iszdta."BIKCDE" fw ON TRIM(t."FWHIT2") = TRIM(fw."CNOCDE") AND TRIM(fw."CIDCDE") = 'WH'
            LEFT JOIN iszdta."BIKCDE" tw ON TRIM(t."TWHIT2") = TRIM(tw."CNOCDE") AND TRIM(tw."CIDCDE") = 'WH'
            WHERE {where_sql}
            GROUP BY TRIM(t."CMPIT2"), TRIM(t."BRNIT2"), TRIM(t."DCDIT2"), t."DNOIT2"
            {having_sql}
        )
    """
    agg = db.execute(text(f"{base_cte} SELECT COUNT(*), COALESCE(SUM(total_amount), 0) FROM grouped"), params).fetchone()
    total = int(agg[0] or 0) if agg else 0
    total_sum = _round2(agg[1] if agg else 0)

    rows = db.execute(
        text(f"{base_cte} SELECT * FROM grouped ORDER BY doc_date DESC, doc_no DESC LIMIT :limit OFFSET :offset"),
        params,
    ).mappings().fetchall()

    items = []
    for r in rows:
        it = dict(r)
        dcd = it["doc_code"]
        dno = int(it["doc_no"] or 0)
        ddate = int(it["doc_date"] or 0)
        st = it["status"] or "A"
        is_locked = lock_ymd > 0 and ddate < lock_ymd
        can_edit = (st == "A") and (not is_locked)
        it["doc_no"] = dno
        it["doc_no_formatted"] = str(dno).zfill(6)
        it["doc_code_name"] = DOC_TITLES.get(dcd, f"เอกสาร {dcd}")
        it["doc_date"] = ddate
        it["doc_date_formatted"] = _fmt_ymd_to_dmy(ddate)
        d6 = str(ddate).zfill(6)
        it["period"] = f"{d6[2:4]}/{d6[0:2]}"
        it["item_count"] = int(it["item_count"] or 0)
        it["total_qty"] = float(it["total_qty"] or 0)
        it["total_amount"] = _round2(it["total_amount"] or 0)
        it["is_locked_period"] = is_locked
        it["can_edit"] = can_edit
        it["can_cancel"] = can_edit
        items.append(it)

    return {
        "total": total,
        "total_amount_sum": total_sum,
        "lock_date_formatted": lock_disp,
        "items": items,
        "limit": limit,
        "offset": offset,
    }


def get_icm110_voucher_detail(
    db: Session,
    doc_code: str,
    doc_no: int,
    company_code: Optional[str] = "99",
    branch_code: Optional[str] = "00",
) -> Dict[str, Any]:
    clean_dcd = (doc_code or "").strip()[:3]
    clean_cmp = (company_code or "99").strip()[:2]
    clean_brn = (branch_code or "00").strip()[:2]
    lock_ymd, _ = _get_lock_ymd(db)

    conds = [
        'TRIM(t."DCDIT2") = :dcd',
        't."DNOIT2" = :dno',
        'MOD(CAST(COALESCE(t."SEQIT2", 0) AS INTEGER), 10) = 0',
        'COALESCE(NULLIF(TRIM(t."FOMIT2"), \'\'), \'1\') = \'1\'',
        'TRIM(COALESCE(t."FWHIT2", \'\')) NOT IN (\'GD1\', \'GD2\', \'GD3\')',
        'TRIM(COALESCE(t."TWHIT2", \'\')) NOT IN (\'GD1\', \'GD2\', \'GD3\')',
    ]
    params: Dict[str, Any] = {"dcd": clean_dcd, "dno": int(doc_no)}
    if clean_cmp and clean_cmp != "ALL":
        conds.append('TRIM(t."CMPIT2") = :cmp')
        params["cmp"] = clean_cmp
    if clean_brn and clean_brn != "ALL":
        conds.append('TRIM(t."BRNIT2") = :brn')
        params["brn"] = clean_brn

    sql = text(f"""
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
            TRIM(COALESCE(t."DEPIT2", '')) AS department_code,
            TRIM(COALESCE(t."MOVIT2", '')) AS movement_code,
            COALESCE(NULLIF(TRIM(m."TNMCDE"), ''), TRIM(COALESCE(t."MOVIT2", ''))) AS movement_name,
            TRIM(COALESCE(t."FWHIT2", '')) AS from_whs,
            COALESCE(NULLIF(TRIM(fw."TNMCDE"), ''), TRIM(COALESCE(t."FWHIT2", ''))) AS from_whs_name,
            TRIM(COALESCE(t."TWHIT2", '')) AS to_whs,
            COALESCE(NULLIF(TRIM(tw."TNMCDE"), ''), TRIM(COALESCE(t."TWHIT2", ''))) AS to_whs_name,
            TRIM(COALESCE(t."ITNIT2", '')) AS item_code,
            COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), NULLIF(TRIM(p."EN1PM1"), ''), TRIM(COALESCE(t."ITNIT2", ''))) AS item_name,
            TRIM(COALESCE(t."COLIT2", '')) AS color_code,
            COALESCE(NULLIF(TRIM(c."TNMCDE"), ''), TRIM(COALESCE(t."COLIT2", ''))) AS color_name,
            TRIM(COALESCE(t."SERIT2", '')) AS serial_no,
            COALESCE(TRIM(s."SNOSTY"), '') AS engine_no,
            COALESCE(TRIM(s."TATSTY"), '') AS model_name,
            CASE WHEN TRIM(t."DCDIT2") = '222' THEN COALESCE(TRIM(pair."SERIT2"), '') ELSE '' END AS serial_no_to,
            CASE WHEN TRIM(t."DCDIT2") = '222' THEN COALESCE(TRIM(s2."SNOSTY"), '') ELSE '' END AS engine_no_to,
            COALESCE(t."QT1IT2", 0) AS qty,
            COALESCE(t."QT2IT2", 0) AS qty2,
            COALESCE(NULLIF(TRIM(p."UT1PM1"), ''), 'ชิ้น') AS unit,
            COALESCE(TRIM(p."UT2PM1"), '') AS unit2,
            GREATEST(1, COALESCE(p."CVTPM1", 1)) AS conv_factor,
            COALESCE(t."UC1IT2", 0) AS unit_cost,
            COALESCE(t."UC2IT2", 0) AS unit_cost2,
            COALESCE(t."CT1IT2", 0) AS ct1_amount,
            COALESCE(t."CT2IT2", 0) AS ct2_amount,
            COALESCE(t."CT1IT2", 0) + COALESCE(t."CT2IT2", 0) AS total_amount,
            COALESCE(t."TRAIT2", 0) AS transport_cost,
            TRIM(COALESCE(t."RDNIT2", '')) AS ref_doc_no,
            COALESCE(t."RDTIT2", 0) AS ref_doc_date,
            TRIM(COALESCE(t."DESIT2", '')) AS description,
            TRIM(COALESCE(t."NA1IT2", '')) AS remarks_1,
            TRIM(COALESCE(t."NA2IT2", '')) AS remarks_2,
            TRIM(COALESCE(t."PRTIT2", 'N')) AS prt_flag,
            TRIM(COALESCE(t."USRIT2", '')) AS user_id
        FROM iszdta."BIKIT2" t
        LEFT JOIN iszdta."BIKIT2" pair
          ON TRIM(pair."CMPIT2") = TRIM(t."CMPIT2")
         AND TRIM(pair."BRNIT2") = TRIM(t."BRNIT2")
         AND TRIM(pair."DCDIT2") = TRIM(t."DCDIT2")
         AND pair."DNOIT2" = t."DNOIT2"
         AND pair."SEQIT2" = t."SEQIT2" + 1
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(t."ITNIT2") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKSTY" s ON TRIM(t."SERIT2") = TRIM(s."SERSTY")
        LEFT JOIN iszdta."BIKSTY" s2 ON TRIM(pair."SERIT2") = TRIM(s2."SERSTY")
        LEFT JOIN iszdta."BIKCDE" cm ON TRIM(t."CMPIT2") = TRIM(cm."CNOCDE") AND TRIM(cm."CIDCDE") = 'CM'
        LEFT JOIN iszdta."BIKCDE" bn ON (TRIM(t."CMPIT2") || TRIM(t."BRNIT2")) = TRIM(bn."CNOCDE") AND TRIM(bn."CIDCDE") = 'BN'
        LEFT JOIN iszdta."BIKCDE" m ON TRIM(t."MOVIT2") = TRIM(m."CNOCDE") AND TRIM(m."CIDCDE") = 'MV'
        LEFT JOIN iszdta."BIKCDE" c ON TRIM(t."COLIT2") = TRIM(c."CNOCDE") AND TRIM(c."CIDCDE") = 'IC'
        LEFT JOIN iszdta."BIKCDE" fw ON TRIM(t."FWHIT2") = TRIM(fw."CNOCDE") AND TRIM(fw."CIDCDE") = 'WH'
        LEFT JOIN iszdta."BIKCDE" tw ON TRIM(t."TWHIT2") = TRIM(tw."CNOCDE") AND TRIM(tw."CIDCDE") = 'WH'
        WHERE {' AND '.join(conds)}
        ORDER BY t."SEQIT2" ASC
    """)
    rows = db.execute(sql, params).mappings().fetchall()
    if not rows:
        raise HTTPException(status_code=404, detail=f"ไม่พบเอกสาร {clean_dcd}/{str(doc_no).zfill(6)}")

    first = dict(rows[0])
    lines = []
    tot_qty = 0.0
    tot_amt = 0.0
    any_active = False
    for r in rows:
        ln = dict(r)
        ln["doc_no"] = int(ln["doc_no"] or 0)
        ln["seq_no"] = int(ln["seq_no"] or 0)
        ln["qty"] = float(ln["qty"] or 0)
        ln["qty2"] = float(ln["qty2"] or 0)
        ln["conv_factor"] = int(ln["conv_factor"] or 1)
        ln["unit_cost"] = float(ln["unit_cost"] or 0)
        ln["unit_cost2"] = float(ln["unit_cost2"] or 0)
        ln["ct1_amount"] = _round2(ln["ct1_amount"] or 0)
        ln["ct2_amount"] = _round2(ln["ct2_amount"] or 0)
        ln["total_amount"] = _round2(ln["total_amount"] or 0)
        ln["doc_date_formatted"] = _fmt_ymd_to_dmy(ln["doc_date"])
        if ln["status"] == "A":
            any_active = True
            tot_qty += ln["qty"]
            tot_amt += ln["total_amount"]
        lines.append(ln)

    ddate = int(first["doc_date"] or 0)
    d6 = str(ddate).zfill(6)
    doc_status = "A" if any_active else "I"
    is_locked = lock_ymd > 0 and ddate < lock_ymd
    can_edit = (doc_status == "A") and (not is_locked)
    header = {
        "status": doc_status,
        "company_code": first["company_code"],
        "company_name": first["company_name"],
        "branch_code": first["branch_code"],
        "branch_name": first["branch_name"],
        "department_code": first["department_code"],
        "doc_code": first["doc_code"],
        "doc_code_name": DOC_TITLES.get(clean_dcd, f"เอกสาร {clean_dcd}"),
        "doc_no": int(first["doc_no"]),
        "doc_no_formatted": str(int(first["doc_no"])).zfill(6),
        "doc_date": ddate,
        "doc_date_formatted": _fmt_ymd_to_dmy(ddate),
        "period": f"{d6[2:4]}/{d6[0:2]}",
        "movement_code": first["movement_code"],
        "movement_name": first["movement_name"],
        "from_whs": first["from_whs"],
        "from_whs_name": first["from_whs_name"],
        "to_whs": first["to_whs"],
        "to_whs_name": first["to_whs_name"],
        "description": first["description"],
        "remarks_1": first["remarks_1"],
        "remarks_2": first["remarks_2"],
        "transport_cost": float(first["transport_cost"] or 0),
        "ref_doc_no": first["ref_doc_no"],
        "ref_doc_date": int(first["ref_doc_date"] or 0),
        "ref_doc_date_formatted": _fmt_ymd_to_dmy(first["ref_doc_date"]),
        "is_printed": any(l["prt_flag"] == "Y" for l in lines),
        "user_id": first["user_id"],
        "total_items": len(lines),
        "total_qty": round(tot_qty, 2),
        "total_amount": _round2(tot_amt),
        "is_locked_period": is_locked,
        "can_edit": can_edit,
        "can_cancel": can_edit,
    }
    return {"header": header, "items": lines}


def reprint_icm110_voucher(
    db: Session, doc_code: str, doc_no: int, company_code: str = "99", branch_code: str = "00"
) -> Dict[str, Any]:
    res = db.execute(
        text("""
            UPDATE iszdta."BIKIT2"
            SET "PRTIT2" = 'Y'
            WHERE TRIM("CMPIT2") = :cmp AND TRIM("BRNIT2") = :brn
              AND TRIM("DCDIT2") = :dcd AND "DNOIT2" = :dno
        """),
        {"cmp": company_code.strip()[:2], "brn": branch_code.strip()[:2], "dcd": doc_code.strip()[:3], "dno": int(doc_no)},
    )
    if res.rowcount == 0:
        raise HTTPException(status_code=404, detail=f"ไม่พบเอกสาร {doc_code}/{str(doc_no).zfill(6)}")
    db.commit()
    return {"success": True, "message": f"บันทึกสถานะพิมพ์เอกสารเลขที่ {str(doc_no).zfill(6)} เรียบร้อยแล้ว"}


def batch_print_icm110_vouchers(db: Session, payload: ICM110BatchPrintRequest) -> Dict[str, Any]:
    vouchers = []
    for v in payload.vouchers:
        try:
            vouchers.append(get_icm110_voucher_detail(db, v.doc_code, v.doc_no, v.company_code, v.branch_code))
        except HTTPException:
            continue
    return {"count": len(vouchers), "vouchers": vouchers}


def _validate_whs_exists(db: Session, whs: str, label: str) -> None:
    ok = db.execute(
        text('SELECT 1 FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE")=\'WH\' AND TRIM("CNOCDE")=:w AND COALESCE(TRIM("STSCDE"),\'A\')!=\'I\' LIMIT 1'),
        {"w": whs},
    ).scalar()
    if not ok:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัส{label} {whs} ในระบบ")


def _validate_and_prepare_line(
    db: Session, cmp: str, dcd: str, ln: ICM110LineInput, idx: int
) -> Dict[str, Any]:
    row_no = idx + 1
    mov = (ln.movement_code or "").strip()[:2]
    soh_map = DCD_MOV_SOH.get(dcd, {})
    if mov not in soh_map:
        raise HTTPException(status_code=400, detail=f"รายการที่ {row_no}: รหัสการเคลื่อนไหว {mov or '-'} ไม่สอดคล้องกับประเภทเอกสาร {dcd}")
    soh = soh_map[mov]

    fwh = (ln.from_whs or "").strip()[:3]
    twh = (ln.to_whs or "").strip()[:3]
    if dcd == "211":
        fwh = ""
        if not twh:
            raise HTTPException(status_code=400, detail=f"รายการที่ {row_no}: กรุณาระบุคลังรับเข้า")
        _validate_whs_exists(db, twh, "คลังรับเข้า")
    elif dcd == "212":
        twh = ""
        if not fwh:
            raise HTTPException(status_code=400, detail=f"รายการที่ {row_no}: กรุณาระบุคลังจ่ายออก")
        _validate_whs_exists(db, fwh, "คลังจ่ายออก")
    elif dcd in ("213", "214"):
        if soh == "+":
            fwh = ""
            if not twh:
                raise HTTPException(status_code=400, detail=f"รายการที่ {row_no}: กรุณาระบุคลังรับเข้า")
            _validate_whs_exists(db, twh, "คลังรับเข้า")
        else:
            twh = ""
            if not fwh:
                raise HTTPException(status_code=400, detail=f"รายการที่ {row_no}: กรุณาระบุคลังจ่ายออก")
            _validate_whs_exists(db, fwh, "คลังจ่ายออก")
    elif dcd == "221":
        if not fwh or not twh:
            raise HTTPException(status_code=400, detail=f"รายการที่ {row_no}: กรุณาระบุทั้งคลังต้นทางและคลังปลายทาง")
        _validate_whs_exists(db, fwh, "คลังต้นทาง")
        _validate_whs_exists(db, twh, "คลังปลายทาง")
        if fwh == twh:
            raise HTTPException(status_code=400, detail=f"รายการที่ {row_no}: คลังต้นทางและคลังปลายทางต้องไม่ซ้ำกัน")
    elif dcd == "222":
        if not fwh or not twh:
            raise HTTPException(status_code=400, detail=f"รายการที่ {row_no}: กรุณาระบุทั้งคลังต้นทางและคลังปลายทาง")
        _validate_whs_exists(db, fwh, "คลังต้นทาง")
        _validate_whs_exists(db, twh, "คลังปลายทาง")

    itn = (ln.item_code or "").strip()[:20]
    if not itn:
        raise HTTPException(status_code=400, detail=f"รายการที่ {row_no}: กรุณาระบุรหัสสินค้า")
    pm = db.execute(
        text("""
            SELECT TRIM("ITNPM1") AS itn, GREATEST(1, COALESCE("CVTPM1", 1)) AS cvt,
                   COALESCE(TRIM("LOTPM1"), 'N') AS lot_pm1, COALESCE(TRIM("STKPM1"), 'Y') AS stk_pm1,
                   COALESCE("UC1PM1", 0) AS std_uc1, COALESCE("UC2PM1", 0) AS std_uc2,
                   COALESCE(TRIM("ITCPM1"), '') AS itc, COALESCE(TRIM("BRDPM1"), '') AS brd,
                   COALESCE(TRIM("SRSPM1"), '') AS srs
            FROM iszdta."BIKPM1" WHERE TRIM("ITNPM1") = :itn LIMIT 1
        """),
        {"itn": itn},
    ).mappings().first()
    if not pm:
        raise HTTPException(status_code=400, detail=f"รายการที่ {row_no}: ไม่พบรหัสสินค้า {itn} ในทะเบียนสินค้า")

    col = (ln.color_code or "").strip()[:4]
    if col and not db.execute(
        text('SELECT 1 FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE")=\'IC\' AND TRIM("CNOCDE")=:c LIMIT 1'),
        {"c": col},
    ).scalar():
        raise HTTPException(status_code=400, detail=f"รายการที่ {row_no}: ไม่พบรหัสสี {col} ในระบบ")

    ser1 = (ln.serial_no or "").strip()[:20]
    ser2 = (ln.serial_no_to or "").strip()[:20] if dcd == "222" else ""
    if ser1 and not db.execute(
        text('SELECT 1 FROM iszdta."BIKSTY" WHERE TRIM("SERSTY")=:s LIMIT 1'), {"s": ser1}
    ).scalar():
        raise HTTPException(status_code=400, detail=f"รายการที่ {row_no}: ไม่พบเลขคัสซี {ser1} ในทะเบียนตัวถัง")
    if dcd == "222":
        if not ser1 or not ser2:
            raise HTTPException(status_code=400, detail=f"รายการที่ {row_no}: กรุณาระบุเลขคัสซีต้นทางและปลายทางให้ครบถ้วน")
        if ser1 == ser2:
            raise HTTPException(status_code=400, detail=f"รายการที่ {row_no}: เลขคัสซีต้นทางและปลายทางต้องไม่ซ้ำกัน")
        if not db.execute(
            text('SELECT 1 FROM iszdta."BIKSTY" WHERE TRIM("SERSTY")=:s LIMIT 1'), {"s": ser2}
        ).scalar():
            raise HTTPException(status_code=400, detail=f"รายการที่ {row_no}: ไม่พบเลขคัสซีปลายทาง {ser2} ในทะเบียนตัวถัง")

    cvt = int(pm["cvt"] or 1)
    q1_in = int(round(float(ln.qty or 0)))
    q2_in = int(round(float(ln.qty2 or 0)))
    tot_qty = q1_in * cvt + q2_in
    if tot_qty <= 0:
        raise HTTPException(status_code=400, detail=f"รายการที่ {row_no}: กรุณาระบุจำนวนสินค้ามากกว่า 0")
    qt1 = tot_qty // cvt
    qt2 = tot_qty % cvt

    it2_fwh = fwh if fwh else twh
    it2_twh = twh if twh else fwh
    active_wh = fwh if soh == "-" else twh

    return {
        "row_no": row_no,
        "mov": mov,
        "soh": soh,
        "fwh": fwh,
        "twh": twh,
        "it2_fwh": it2_fwh,
        "it2_twh": it2_twh,
        "active_wh": active_wh,
        "itn": itn,
        "col": col,
        "ser1": ser1,
        "ser2": ser2,
        "qt1": qt1,
        "qt2": qt2,
        "tot_qty": tot_qty,
        "cvt": cvt,
        "lot_pm1": pm["lot_pm1"],
        "stk_pm1": pm["stk_pm1"],
        "itc": pm["itc"],
        "brd": pm["brd"],
        "srs": pm["srs"],
        "uc1_in": float(ln.unit_cost or 0),
        "cost_in": float(ln.total_amount or 0),
        "std_uc1": float(pm["std_uc1"] or 0),
    }


def _safe_uc2(raw_uc2: float, cvt: int) -> float:
    """UC2IT2/UC2IM2/UC2IM4 are NUMERIC(9,3) (< 1,000,000); single-unit items (cvt <= 1) have no secondary unit."""
    if cvt <= 1:
        return 0.0
    val = _round3(raw_uc2)
    return 0.0 if abs(val) >= 1_000_000 else val


def _compute_cost_after_stock_ready(
    db: Session, cmp: str, dcd: str, prep: Dict[str, Any]
) -> Tuple[float, float, float, float, float]:
    """AS/400 COSIM1 & RTN003 L1795-1814: Compute exact UC1, UC2, CT1, CT2, COST."""
    cvt = prep["cvt"]
    qt1 = prep["qt1"]
    qt2 = prep["qt2"]
    tot_qty = prep["tot_qty"]
    soh = prep["soh"]
    uc1_in = prep["uc1_in"]
    cost_in = prep["cost_in"]

    if soh == "-":
        if dcd == "214" and (uc1_in > 0 or cost_in > 0):
            if cost_in > 0 and uc1_in == 0:
                ct2 = _round2((qt2 * cost_in) / tot_qty) if qt2 > 0 else 0.0
                ct1 = _round2(cost_in - ct2)
                raw_uc2 = _round3(ct2 / qt2) if qt2 > 0 else _round3(cost_in / tot_qty)
                uc1 = _round2(ct1 / qt1) if qt1 > 0 else _round2(raw_uc2 * cvt)
                return uc1, _safe_uc2(raw_uc2, cvt), ct1, ct2, _round2(cost_in)
            ct1 = _round2(qt1 * uc1_in)
            raw_uc2 = _round3(uc1_in / cvt)
            ct2 = _round2(qt2 * raw_uc2)
            return _round2(uc1_in), _safe_uc2(raw_uc2, cvt), ct1, ct2, _round2(ct1 + ct2)

        im1 = db.execute(
            text("""
                SELECT COALESCE("QT1IM1",0) AS qt1, COALESCE("QT2IM1",0) AS qt2,
                       COALESCE("CT1IM1",0) AS ct1, COALESCE("CT2IM1",0) AS ct2
                FROM iszdta."BIKIM1"
                WHERE TRIM("CMPIM1")=:cmp AND TRIM("ITNIM1")=:itn
                  AND TRIM(COALESCE("COLIM1",''))=:col
                  AND TRIM(COALESCE("SERIM1",''))=:ser AND TRIM("WHSIM1")=:whs
                FOR UPDATE
            """),
            {"cmp": cmp, "itn": prep["itn"], "col": prep["col"], "ser": prep["ser1"], "whs": prep["active_wh"]},
        ).mappings().first()
        if not im1:
            raise HTTPException(
                status_code=400,
                detail=f"รายการที่ {prep['row_no']}: ไม่พบสต็อกสินค้า {prep['itn']} ในคลัง {prep['active_wh']}",
            )
        oh_qt1 = int(im1["qt1"] or 0)
        oh_qt2 = int(im1["qt2"] or 0)
        oh_tot = oh_qt1 * cvt + oh_qt2
        if oh_tot < tot_qty:
            raise HTTPException(
                status_code=400,
                detail=f"รายการที่ {prep['row_no']}: สต็อกคงเหลือสินค้า {prep['itn']} ในคลัง {prep['active_wh']} ไม่เพียงพอ (คงเหลือ {oh_qt1}/{oh_qt2})",
            )
        oh_cos = _round2(float(im1["ct1"] or 0) + float(im1["ct2"] or 0))
        if qt1 == oh_qt1 and qt2 == oh_qt2:
            cost = oh_cos
            raw_uc2 = _round3(cost / oh_tot) if oh_tot > 0 else 0.0
            ct2 = _round2(qt2 * raw_uc2)
            ct1 = _round2(cost - ct2)
            uc1 = _round2(raw_uc2 * cvt)
            return uc1, _safe_uc2(raw_uc2, cvt), ct1, ct2, cost
        uc1 = _round2((oh_cos * cvt) / oh_tot) if oh_tot > 0 else 0.0
        raw_uc2 = _round3(uc1 / cvt)
        ct1 = _round2(qt1 * uc1)
        ct2 = _round2(qt2 * raw_uc2)
        return uc1, _safe_uc2(raw_uc2, cvt), ct1, ct2, _round2(ct1 + ct2)

    # ASOH == '+'
    if cost_in == 0 and uc1_in == 0:
        raise HTTPException(
            status_code=400,
            detail=f"รายการที่ {prep['row_no']}: กรุณาระบุต้นทุนต่อหน่วยหรือมูลค่ารวม (ต้องมากกว่า 0)",
        )
    if cost_in > 0 and uc1_in == 0:
        ct2 = _round2((qt2 * cost_in) / tot_qty) if qt2 > 0 else 0.0
        ct1 = _round2(cost_in - ct2)
        raw_uc2 = _round3(ct2 / qt2) if qt2 > 0 else _round3(cost_in / tot_qty)
        uc1 = _round2(ct1 / qt1) if qt1 > 0 else _round2(raw_uc2 * cvt)
        return uc1, _safe_uc2(raw_uc2, cvt), ct1, ct2, _round2(cost_in)
    if uc1_in > 0 and cost_in == 0:
        raw_uc2 = _round3(uc1_in / cvt)
        ct1 = _round2(qt1 * uc1_in)
        ct2 = _round2((uc1_in * qt2) / cvt)
        return _round2(uc1_in), _safe_uc2(raw_uc2, cvt), ct1, ct2, _round2(ct1 + ct2)
    ct1 = _round2(qt1 * uc1_in)
    ct2 = _round2(cost_in - ct1) if (qt2 > 0 and cost_in >= ct1) else 0.0
    raw_uc2 = _round3(uc1_in / cvt)
    return _round2(uc1_in), _safe_uc2(raw_uc2, cvt), ct1, ct2, _round2(ct1 + ct2)


def _apply_im1_delta(
    db: Session,
    cmp: str,
    itn: str,
    col: str,
    ser: str,
    whs: str,
    delta_sign: str,
    qt1: int,
    qt2: int,
    ct1: float,
    ct2: float,
    uc1: float,
    cvt: int,
    idt_ymd: int,
    itc: str = "",
    brd: str = "",
    srs: str = "",
    is_reversal: bool = False,
) -> None:
    row = db.execute(
        text("""
            SELECT COALESCE("QT1IM1",0) AS qt1, COALESCE("QT2IM1",0) AS qt2,
                   COALESCE("CT1IM1",0) AS ct1, COALESCE("CT2IM1",0) AS ct2
            FROM iszdta."BIKIM1"
            WHERE TRIM("CMPIM1")=:cmp AND TRIM("ITNIM1")=:itn
              AND TRIM(COALESCE("COLIM1",''))=:col
              AND TRIM(COALESCE("SERIM1",''))=:ser AND TRIM("WHSIM1")=:whs
            FOR UPDATE
        """),
        {"cmp": cmp, "itn": itn, "col": col, "ser": ser, "whs": whs},
    ).mappings().first()

    delta_tot = qt1 * cvt + qt2
    delta_cos = _round2(ct1 + ct2)

    if delta_sign == "-":
        if not row:
            msg = f"สต็อกคงเหลือของสินค้า {itn} ในคลัง {whs} ไม่เพียงพอให้ตัดคืน" if is_reversal else f"ไม่พบยอดคงเหลือของสินค้า {itn} ในคลัง {whs}"
            raise HTTPException(status_code=400, detail=msg)
        cur_tot = int(row["qt1"] or 0) * cvt + int(row["qt2"] or 0)
        if cur_tot - delta_tot < 0:
            msg = (
                f"ไม่สามารถแก้ไขหรือยกเลิกได้ เนื่องจากสต็อกสินค้า {itn} ในคลัง {whs} ถูกใช้ไปแล้ว (คงเหลือ {int(row['qt1'] or 0)}/{int(row['qt2'] or 0)})"
                if is_reversal
                else f"สต็อกคงเหลือสินค้า {itn} ในคลัง {whs} ไม่เพียงพอ (คงเหลือ {int(row['qt1'] or 0)}/{int(row['qt2'] or 0)})"
            )
            raise HTTPException(status_code=400, detail=msg)
        new_tot = cur_tot - delta_tot
        cur_cos = _round2(float(row["ct1"] or 0) + float(row["ct2"] or 0))
        if new_tot == 0:
            nq1, nq2, nc1, nc2 = 0, 0, 0.0, 0.0
        else:
            nq1, nq2 = new_tot // cvt, new_tot % cvt
            new_cos = max(0.0, _round2(cur_cos - delta_cos))
            eff_uc1 = uc1 if uc1 > 0 else _round2((new_cos * cvt) / new_tot)
            nc1 = min(new_cos, _round2(nq1 * eff_uc1))
            nc2 = _round2(new_cos - nc1)
        db.execute(
            text("""
                UPDATE iszdta."BIKIM1"
                SET "QT1IM1"=:q1, "QT2IM1"=:q2, "CT1IM1"=:c1, "CT2IM1"=:c2,
                    "AQ1IM1"=:q1, "AQ2IM1"=:q2, "AC1IM1"=:c1, "AC2IM1"=:c2,
                    "RQ1IM1"=0, "RQ2IM1"=0, "RC1IM1"=0, "RC2IM1"=0, "CDTIM1"=:idt
                WHERE TRIM("CMPIM1")=:cmp AND TRIM("ITNIM1")=:itn
                  AND TRIM(COALESCE("COLIM1",''))=:col
                  AND TRIM(COALESCE("SERIM1",''))=:ser AND TRIM("WHSIM1")=:whs
            """),
            {"q1": nq1, "q2": nq2, "c1": nc1, "c2": nc2, "idt": idt_ymd,
             "cmp": cmp, "itn": itn, "col": col, "ser": ser, "whs": whs},
        )
        return

    # delta_sign == '+'
    if not row:
        db.execute(
            text("""
                INSERT INTO iszdta."BIKIM1" (
                    "STSIM1", "ITNIM1", "COLIM1", "SERIM1", "CMPIM1", "WHSIM1",
                    "QT1IM1", "QT2IM1", "CT1IM1", "CT2IM1",
                    "RQ1IM1", "RQ2IM1", "RC1IM1", "RC2IM1",
                    "AQ1IM1", "AQ2IM1", "AC1IM1", "AC2IM1",
                    "ITCIM1", "BRDIM1", "SRSIM1", "CDTIM1", "RSSIM1"
                ) VALUES (
                    'A', :itn, :col, :ser, :cmp, :whs,
                    :q1, :q2, :c1, :c2, 0, 0, 0, 0, :q1, :q2, :c1, :c2,
                    :itc, :brd, :srs, :idt, '0'
                )
            """),
            {"itn": itn, "col": col, "ser": ser, "cmp": cmp, "whs": whs,
             "q1": qt1, "q2": qt2, "c1": _round2(ct1), "c2": _round2(ct2),
             "itc": itc, "brd": brd, "srs": srs, "idt": idt_ymd},
        )
        return

    cur_tot = int(row["qt1"] or 0) * cvt + int(row["qt2"] or 0)
    new_tot = cur_tot + delta_tot
    nq1, nq2 = new_tot // cvt, new_tot % cvt
    new_cos = _round2(float(row["ct1"] or 0) + float(row["ct2"] or 0) + delta_cos)
    eff_uc1 = _round2((new_cos * cvt) / new_tot) if new_tot > 0 else uc1
    nc1 = _round2(nq1 * eff_uc1)
    nc2 = _round2(new_cos - nc1)
    db.execute(
        text("""
            UPDATE iszdta."BIKIM1"
            SET "STSIM1"='A', "QT1IM1"=:q1, "QT2IM1"=:q2, "CT1IM1"=:c1, "CT2IM1"=:c2,
                "AQ1IM1"=:q1, "AQ2IM1"=:q2, "AC1IM1"=:c1, "AC2IM1"=:c2,
                "RQ1IM1"=0, "RQ2IM1"=0, "RC1IM1"=0, "RC2IM1"=0, "CDTIM1"=:idt
            WHERE TRIM("CMPIM1")=:cmp AND TRIM("ITNIM1")=:itn
              AND TRIM(COALESCE("COLIM1",''))=:col
              AND TRIM(COALESCE("SERIM1",''))=:ser AND TRIM("WHSIM1")=:whs
        """),
        {"q1": nq1, "q2": nq2, "c1": nc1, "c2": nc2, "idt": idt_ymd,
         "cmp": cmp, "itn": itn, "col": col, "ser": ser, "whs": whs},
    )


def _sync_lot_tables_create(
    db: Session, cmp: str, brn: str, dcd: str, dno: int, seq: int, idt_ymd: int,
    dep: str, des: str, prep: Dict[str, Any], uc1: float, uc2: float, ct1: float, ct2: float
) -> None:
    """AS/400 WRTIM3 / UPDIM3 / UPDIM4 when LOTPM1 == 'Y'."""
    if prep["lot_pm1"] != "Y":
        return
    cvt = prep["cvt"]
    if prep["soh"] == "+":
        max_lot = db.execute(
            text("""
                SELECT COALESCE(MAX("LOTIM3"), 0) FROM iszdta."BIKIM3"
                WHERE TRIM("CMPIM3")=:cmp AND TRIM("ITNIM3")=:itn
                  AND TRIM(COALESCE("COLIM3",''))=:col AND TRIM(COALESCE("SERIM3",''))=:ser
                  AND TRIM("WHSIM3")=:whs
            """),
            {"cmp": cmp, "itn": prep["itn"], "col": prep["col"], "ser": prep["ser1"], "whs": prep["active_wh"]},
        ).scalar() or 0
        db.execute(
            text("""
                INSERT INTO iszdta."BIKIM3" (
                    "STSIM3","ITNIM3","COLIM3","SERIM3","CMPIM3","WHSIM3","LOTIM3",
                    "QT1IM3","QT2IM3","CT1IM3","CT2IM3","CDTIM3"
                ) VALUES ('A',:itn,:col,:ser,:cmp,:whs,:lot,:q1,:q2,:c1,:c2,:idt)
            """),
            {"itn": prep["itn"], "col": prep["col"], "ser": prep["ser1"], "cmp": cmp, "whs": prep["active_wh"],
             "lot": int(max_lot) + 1, "q1": prep["qt1"], "q2": prep["qt2"], "c1": ct1, "c2": ct2, "idt": idt_ymd},
        )
    else:
        rem = prep["tot_qty"]
        lots = db.execute(
            text("""
                SELECT "LOTIM3", COALESCE("QT1IM3",0) AS q1, COALESCE("QT2IM3",0) AS q2,
                       COALESCE("CT1IM3",0) AS c1, COALESCE("CT2IM3",0) AS c2
                FROM iszdta."BIKIM3"
                WHERE TRIM("CMPIM3")=:cmp AND TRIM("ITNIM3")=:itn
                  AND TRIM(COALESCE("COLIM3",''))=:col AND TRIM(COALESCE("SERIM3",''))=:ser
                  AND TRIM("WHSIM3")=:whs AND COALESCE(TRIM("STSIM3"),'A')='A'
                ORDER BY "LOTIM3" ASC FOR UPDATE
            """),
            {"cmp": cmp, "itn": prep["itn"], "col": prep["col"], "ser": prep["ser1"], "whs": prep["active_wh"]},
        ).mappings().fetchall()
        for lt in lots:
            if rem <= 0:
                break
            lt_tot = int(lt["q1"]) * cvt + int(lt["q2"])
            if lt_tot <= 0:
                continue
            take = min(rem, lt_tot)
            left = lt_tot - take
            rem -= take
            lq1, lq2 = left // cvt, left % cvt
            lt_cos = _round2(float(lt["c1"]) + float(lt["c2"]))
            new_cos = 0.0 if left == 0 else _round2(lt_cos * (left / lt_tot))
            lc1 = min(new_cos, _round2(lq1 * uc1))
            lc2 = _round2(new_cos - lc1)
            db.execute(
                text("""
                    UPDATE iszdta."BIKIM3"
                    SET "STSIM3"=:st, "QT1IM3"=:q1, "QT2IM3"=:q2, "CT1IM3"=:c1, "CT2IM3"=:c2, "CDTIM3"=:idt
                    WHERE TRIM("CMPIM3")=:cmp AND TRIM("ITNIM3")=:itn
                      AND TRIM(COALESCE("COLIM3",''))=:col AND TRIM(COALESCE("SERIM3",''))=:ser
                      AND TRIM("WHSIM3")=:whs AND "LOTIM3"=:lot
                """),
                {"st": "I" if left == 0 else "A", "q1": lq1, "q2": lq2, "c1": lc1, "c2": lc2,
                 "idt": idt_ymd, "cmp": cmp, "itn": prep["itn"], "col": prep["col"],
                 "ser": prep["ser1"], "whs": prep["active_wh"], "lot": lt["LOTIM3"]},
            )

    db.execute(
        text("""
            INSERT INTO iszdta."BIKIM4" (
                "STSIM4","CMPIM4","BRNIM4","ITNIM4","COLIM4","SERIM4","IDTIM4","MOVIM4",
                "DCDIM4","DNOIM4","SEQIM4","DEPIM4","DESIM4","FWHIM4","TWHIM4",
                "QT1IM4","QT2IM4","CT1IM4","CT2IM4","UC1IM4","UC2IM4"
            ) VALUES (
                'A',:cmp,:brn,:itn,:col,:ser,:idt,:mov,:dcd,:dno,:seq,:dep,:des,
                :fwh,:twh,:q1,:q2,:c1,:c2,:u1,:u2
            )
        """),
        {"cmp": cmp, "brn": brn, "itn": prep["itn"], "col": prep["col"], "ser": prep["ser1"],
         "idt": idt_ymd, "mov": prep["mov"], "dcd": dcd, "dno": dno, "seq": seq, "dep": dep,
         "des": des, "fwh": prep["it2_fwh"], "twh": prep["it2_twh"],
         "q1": prep["qt1"], "q2": prep["qt2"], "c1": ct1, "c2": ct2, "u1": uc1, "u2": uc2},
    )


def _write_line_all_tables(
    db: Session,
    cmp: str,
    brn: str,
    dcd: str,
    dno: int,
    seq: int,
    idt_ymd: int,
    dep: str,
    des: str,
    na1: str,
    na2: str,
    tra: float,
    rdn: str,
    rdt_ymd: int,
    user_id: str,
    prep: Dict[str, Any],
) -> Dict[str, Any]:
    uc1, uc2, ct1, ct2, cost = _compute_cost_after_stock_ready(db, cmp, dcd, prep)

    # 1. Primary BIKIT2 + BIKIM2
    db.execute(
        text("""
            INSERT INTO iszdta."BIKIT2" (
                "STSIT2","CMPIT2","BRNIT2","ITNIT2","COLIT2","SERIT2",
                "IDTIT2","MOVIT2","DCDIT2","DNOIT2","SEQIT2","DEPIT2",
                "NA1IT2","NA2IT2","TRAIT2","DESIT2","FWHIT2","TWHIT2",
                "QT1IT2","QT2IT2","CT1IT2","CT2IT2","UC1IT2","UC2IT2",
                "RDNIT2","RDTIT2","PRTIT2","USRIT2","WSTIT2"
            ) VALUES (
                'A',:cmp,:brn,:itn,:col,:ser,
                :idt,:mov,:dcd,:dno,:seq,:dep,
                :na1,:na2,:tra,:des,:fwh,:twh,
                :q1,:q2,:c1,:c2,:u1,:u2,
                :rdn,:rdt,'N',:usr,'WEB'
            )
        """),
        {"cmp": cmp, "brn": brn, "itn": prep["itn"], "col": prep["col"], "ser": prep["ser1"],
         "idt": idt_ymd, "mov": prep["mov"], "dcd": dcd, "dno": dno, "seq": seq, "dep": dep,
         "na1": na1, "na2": na2, "tra": tra, "des": des, "fwh": prep["it2_fwh"], "twh": prep["it2_twh"],
         "q1": prep["qt1"], "q2": prep["qt2"], "c1": ct1, "c2": ct2, "u1": uc1, "u2": uc2,
         "rdn": rdn, "rdt": rdt_ymd, "usr": user_id},
    )
    db.execute(
        text("""
            INSERT INTO iszdta."BIKIM2" (
                "STSIM2","CMPIM2","BRNIM2","ITNIM2","COLIM2","SERIM2",
                "IDTIM2","MOVIM2","DCDIM2","DNOIM2","SEQIM2","DEPIM2",
                "DESIM2","FWHIM2","TWHIM2","QT1IM2","QT2IM2",
                "CT1IM2","CT2IM2","UC1IM2","UC2IM2"
            ) VALUES (
                'A',:cmp,:brn,:itn,:col,:ser,
                :idt,:mov,:dcd,:dno,:seq,:dep,
                :des,:fwh,:twh,:q1,:q2,:c1,:c2,:u1,:u2
            )
        """),
        {"cmp": cmp, "brn": brn, "itn": prep["itn"], "col": prep["col"], "ser": prep["ser1"],
         "idt": idt_ymd, "mov": prep["mov"], "dcd": dcd, "dno": dno, "seq": seq, "dep": dep,
         "des": des, "fwh": prep["it2_fwh"], "twh": prep["it2_twh"],
         "q1": prep["qt1"], "q2": prep["qt2"], "c1": ct1, "c2": ct2, "u1": uc1, "u2": uc2},
    )

    # 2. Primary BIKIM1 + Lot
    _apply_im1_delta(
        db, cmp, prep["itn"], prep["col"], prep["ser1"], prep["active_wh"],
        prep["soh"], prep["qt1"], prep["qt2"], ct1, ct2, uc1, prep["cvt"], idt_ymd,
        prep["itc"], prep["brd"], prep["srs"],
    )
    _sync_lot_tables_create(db, cmp, brn, dcd, dno, seq, idt_ymd, dep, des, prep, uc1, uc2, ct1, ct2)

    # 3. Paired Transfer-In Row (SEQ = seq + 1) for 221 & 222
    if dcd in ("221", "222"):
        p_mov = PAIRED_MOV[dcd]
        p_ser = prep["ser2"] if dcd == "222" else prep["ser1"]
        p_seq = seq + 1
        db.execute(
            text("""
                INSERT INTO iszdta."BIKIT2" (
                    "STSIT2","CMPIT2","BRNIT2","ITNIT2","COLIT2","SERIT2",
                    "IDTIT2","MOVIT2","DCDIT2","DNOIT2","SEQIT2","DEPIT2",
                    "NA1IT2","NA2IT2","TRAIT2","DESIT2","FWHIT2","TWHIT2",
                    "QT1IT2","QT2IT2","CT1IT2","CT2IT2","UC1IT2","UC2IT2",
                    "RDNIT2","RDTIT2","PRTIT2","USRIT2","WSTIT2"
                ) VALUES (
                    'A',:cmp,:brn,:itn,:col,:ser,
                    :idt,:mov,:dcd,:dno,:seq,:dep,
                    :na1,:na2,:tra,:des,:fwh,:twh,
                    :q1,:q2,:c1,:c2,:u1,:u2,
                    :rdn,:rdt,'N',:usr,'WEB'
                )
            """),
            {"cmp": cmp, "brn": brn, "itn": prep["itn"], "col": prep["col"], "ser": p_ser,
             "idt": idt_ymd, "mov": p_mov, "dcd": dcd, "dno": dno, "seq": p_seq, "dep": dep,
             "na1": na1, "na2": na2, "tra": tra, "des": des, "fwh": prep["twh"], "twh": prep["fwh"],
             "q1": prep["qt1"], "q2": prep["qt2"], "c1": ct1, "c2": ct2, "u1": uc1, "u2": uc2,
             "rdn": rdn, "rdt": rdt_ymd, "usr": user_id},
        )
        db.execute(
            text("""
                INSERT INTO iszdta."BIKIM2" (
                    "STSIM2","CMPIM2","BRNIM2","ITNIM2","COLIM2","SERIM2",
                    "IDTIM2","MOVIM2","DCDIM2","DNOIM2","SEQIM2","DEPIM2",
                    "DESIM2","FWHIM2","TWHIM2","QT1IM2","QT2IM2",
                    "CT1IM2","CT2IM2","UC1IM2","UC2IM2"
                ) VALUES (
                    'A',:cmp,:brn,:itn,:col,:ser,
                    :idt,:mov,:dcd,:dno,:seq,:dep,
                    :des,:fwh,:twh,:q1,:q2,:c1,:c2,:u1,:u2
                )
            """),
            {"cmp": cmp, "brn": brn, "itn": prep["itn"], "col": prep["col"], "ser": p_ser,
             "idt": idt_ymd, "mov": p_mov, "dcd": dcd, "dno": dno, "seq": p_seq, "dep": dep,
             "des": des, "fwh": prep["twh"], "twh": prep["fwh"],
             "q1": prep["qt1"], "q2": prep["qt2"], "c1": ct1, "c2": ct2, "u1": uc1, "u2": uc2},
        )
        _apply_im1_delta(
            db, cmp, prep["itn"], prep["col"], p_ser, prep["twh"],
            "+", prep["qt1"], prep["qt2"], ct1, ct2, uc1, prep["cvt"], idt_ymd,
            prep["itc"], prep["brd"], prep["srs"],
        )

    return {"seq_no": seq, "item_code": prep["itn"], "qty": prep["qt1"], "unit_cost": uc1, "total_amount": cost}


def _reverse_existing_line(
    db: Session, cmp: str, brn: str, dcd: str, dno: int, old_row: Dict[str, Any],
    pair_row: Optional[Dict[str, Any]], idt_ymd: int, mark_inactive: bool = True
) -> None:
    """AS/400 RETIM1 / RETIT2 / RETIM2 / RETIM3 / RETIM4."""
    mov = (old_row["mov"] or "").strip()
    soh = DCD_MOV_SOH.get(dcd, {}).get(mov, "-")
    itn = (old_row["itn"] or "").strip()
    col = (old_row["col"] or "").strip()
    ser1 = (old_row["ser"] or "").strip()
    fwh = (old_row["fwh"] or "").strip()
    twh = (old_row["twh"] or "").strip()
    qt1 = int(old_row["qt1"] or 0)
    qt2 = int(old_row["qt2"] or 0)
    ct1 = float(old_row["ct1"] or 0)
    ct2 = float(old_row["ct2"] or 0)
    uc1 = float(old_row["uc1"] or 0)
    cvt = int(old_row["cvt"] or 1)
    seq = int(old_row["seq"] or 0)

    if dcd in ("221", "222"):
        ser2 = (pair_row["ser"] or "").strip() if (pair_row and dcd == "222") else ser1
        # Reverse destination (+) by deducting from TWH, and restore source (-) by adding back to FWH
        _apply_im1_delta(db, cmp, itn, col, ser2, twh, "-", qt1, qt2, ct1, ct2, uc1, cvt, idt_ymd, is_reversal=True)
        _apply_im1_delta(db, cmp, itn, col, ser1, fwh, "+", qt1, qt2, ct1, ct2, uc1, cvt, idt_ymd, is_reversal=True)
    else:
        active_wh = fwh if soh == "-" else twh
        rev_sign = "-" if soh == "+" else "+"
        _apply_im1_delta(db, cmp, itn, col, ser1, active_wh, rev_sign, qt1, qt2, ct1, ct2, uc1, cvt, idt_ymd, is_reversal=True)

    # Reverse Lot (BIKIM3 / BIKIM4) if LOTPM1 == 'Y'
    if (old_row.get("lot_pm1") or "N") == "Y":
        active_wh = fwh if soh == "-" else twh
        if soh == "+":
            db.execute(
                text("""
                    UPDATE iszdta."BIKIM3" SET "STSIM3" = 'I', "CDTIM3" = :idt
                    WHERE TRIM("CMPIM3")=:cmp AND TRIM("ITNIM3")=:itn
                      AND TRIM(COALESCE("COLIM3",''))=:col AND TRIM(COALESCE("SERIM3",''))=:ser
                      AND TRIM("WHSIM3")=:whs AND "QT1IM3"=:q1 AND "QT2IM3"=:q2 AND COALESCE(TRIM("STSIM3"),'A')='A'
                      AND "LOTIM3" = (
                          SELECT MAX("LOTIM3") FROM iszdta."BIKIM3"
                          WHERE TRIM("CMPIM3")=:cmp AND TRIM("ITNIM3")=:itn
                            AND TRIM(COALESCE("COLIM3",''))=:col AND TRIM(COALESCE("SERIM3",''))=:ser
                            AND TRIM("WHSIM3")=:whs AND "QT1IM3"=:q1 AND "QT2IM3"=:q2 AND COALESCE(TRIM("STSIM3"),'A')='A'
                      )
                """),
                {"idt": idt_ymd, "cmp": cmp, "itn": itn, "col": col, "ser": ser1, "whs": active_wh, "q1": qt1, "q2": qt2},
            )
        else:
            db.execute(
                text("""
                    UPDATE iszdta."BIKIM3"
                    SET "STSIM3"='A', "QT1IM3"=COALESCE("QT1IM3",0)+:q1, "QT2IM3"=COALESCE("QT2IM3",0)+:q2,
                        "CT1IM3"=COALESCE("CT1IM3",0)+:c1, "CT2IM3"=COALESCE("CT2IM3",0)+:c2, "CDTIM3"=:idt
                    WHERE TRIM("CMPIM3")=:cmp AND TRIM("ITNIM3")=:itn
                      AND TRIM(COALESCE("COLIM3",''))=:col AND TRIM(COALESCE("SERIM3",''))=:ser
                      AND TRIM("WHSIM3")=:whs AND "LOTIM3" = (
                          SELECT MAX("LOTIM3") FROM iszdta."BIKIM3"
                          WHERE TRIM("CMPIM3")=:cmp AND TRIM("ITNIM3")=:itn AND TRIM("WHSIM3")=:whs
                      )
                """),
                {"q1": qt1, "q2": qt2, "c1": ct1, "c2": ct2, "idt": idt_ymd, "cmp": cmp, "itn": itn, "col": col, "ser": ser1, "whs": active_wh},
            )

    if mark_inactive:
        seqs = [seq, seq + 1] if dcd in ("221", "222") else [seq]
        for sq in seqs:
            db.execute(
                text("""
                    UPDATE iszdta."BIKIT2" SET "STSIT2" = 'I'
                    WHERE TRIM("CMPIT2")=:cmp AND TRIM("BRNIT2")=:brn AND TRIM("DCDIT2")=:dcd AND "DNOIT2"=:dno AND "SEQIT2"=:seq
                """),
                {"cmp": cmp, "brn": brn, "dcd": dcd, "dno": dno, "seq": sq},
            )
            db.execute(
                text("""
                    UPDATE iszdta."BIKIM2" SET "STSIM2" = 'I'
                    WHERE TRIM("CMPIM2")=:cmp AND TRIM("BRNIM2")=:brn AND TRIM("DCDIM2")=:dcd AND "DNOIM2"=:dno AND "SEQIM2"=:seq
                """),
                {"cmp": cmp, "brn": brn, "dcd": dcd, "dno": dno, "seq": sq},
            )
            db.execute(
                text("""
                    UPDATE iszdta."BIKIM4" SET "STSIM4" = 'I'
                    WHERE TRIM("CMPIM4")=:cmp AND TRIM("BRNIM4")=:brn AND TRIM("DCDIM4")=:dcd AND "DNOIM4"=:dno AND "SEQIM4"=:seq
                """),
                {"cmp": cmp, "brn": brn, "dcd": dcd, "dno": dno, "seq": sq},
            )


def create_icm110_voucher(db: Session, req: ICM110VoucherPayload) -> Dict[str, Any]:
    cmp = (req.company_code or "99").strip()[:2]
    brn = (req.branch_code or "00").strip()[:2]
    dcd = (req.doc_code or "211").strip()[:3]
    dep = (req.department_code or "").strip()[:2]
    des = (req.description or "").strip()[:30]
    na1 = (req.remarks_1 or "").strip()[:30]
    na2 = (req.remarks_2 or "").strip()[:30]
    tra = _round2(req.transport_cost or 0.0)
    rdn = (req.ref_doc_no or "").strip()[:15]
    rdt_ymd = _parse_dmy_to_ymd_opt(req.ref_doc_date) or 0
    usr = (req.user_id or "USER").strip()[:10] or "USER"

    idt_ymd, _ = _parse_dmy_required(req.doc_date, "วันที่เอกสาร")
    mm, yy = _validate_period_and_lock(db, req.period, idt_ymd)
    _check_company_branch_sbn(db, cmp, brn, dcd, yy, usr if usr != "USER" else None)

    active_inputs = [it for it in (req.items or []) if (it.item_code or "").strip()]
    if not active_inputs:
        raise HTTPException(status_code=400, detail="กรุณาระบุรายการสินค้าอย่างน้อย 1 รายการ")

    preps = [_validate_and_prepare_line(db, cmp, dcd, it, idx) for idx, it in enumerate(active_inputs)]
    month_col = f"N{mm:02d}NB1"
    base_no = mm * 10000

    try:
        nb_val = db.execute(
            text(f"""
                SELECT "{month_col}" FROM iszdta."BIKNB1"
                WHERE TRIM("CMPNB1")=:c AND TRIM("BRNNB1")=:b AND TRIM("DCDNB1")=:d AND "YARNB1"=:y
                FOR UPDATE
            """),
            {"c": cmp, "b": brn, "d": dcd, "y": yy},
        ).scalar()
        if nb_val is None:
            raise HTTPException(
                status_code=400,
                detail=f"ไม่พบข้อมูลคุมเลขที่เอกสารสำหรับบริษัท {cmp} สาขา {brn} ประเภท {dcd} ปี {yy:02d}",
            )
        cur_val = int(nb_val or 0)
        new_doc_no = (cur_val + 1) if cur_val > base_no else (base_no + 1)

        db.execute(
            text(f"""
                UPDATE iszdta."BIKNB1" SET "{month_col}" = :new_no
                WHERE TRIM("CMPNB1")=:c AND TRIM("BRNNB1")=:b AND TRIM("DCDNB1")=:d AND "YARNB1"=:y
            """),
            {"new_no": new_doc_no, "c": cmp, "b": brn, "d": dcd, "y": yy},
        )

        inserted = []
        for idx, prep in enumerate(preps):
            seq = (idx + 1) * 10
            inserted.append(
                _write_line_all_tables(
                    db, cmp, brn, dcd, new_doc_no, seq, idt_ymd,
                    dep, des, na1, na2, tra, rdn, rdt_ymd, usr, prep
                )
            )
        db.commit()
        return {
            "success": True,
            "message": f"บันทึกเอกสาร {DOC_TITLES.get(dcd, dcd)} เลขที่ {str(new_doc_no).zfill(6)} เรียบร้อยแล้ว",
            "company_code": cmp,
            "branch_code": brn,
            "doc_code": dcd,
            "doc_no": new_doc_no,
            "doc_no_formatted": str(new_doc_no).zfill(6),
            "doc_date": idt_ymd,
            "doc_date_formatted": _fmt_ymd_to_dmy(idt_ymd),
            "inserted_count": len(inserted),
        }
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"เกิดข้อผิดพลาดในการบันทึกเอกสาร: {str(e)}")


def _fetch_existing_doc_rows(db: Session, cmp: str, brn: str, dcd: str, dno: int) -> List[Dict[str, Any]]:
    rows = db.execute(
        text("""
            SELECT COALESCE(NULLIF(TRIM(t."STSIT2"),''),'A') AS sts,
                   t."SEQIT2" AS seq, t."IDTIT2" AS idt,
                   TRIM(COALESCE(t."MOVIT2",'')) AS mov,
                   TRIM(COALESCE(t."FWHIT2",'')) AS fwh,
                   TRIM(COALESCE(t."TWHIT2",'')) AS twh,
                   TRIM(COALESCE(t."ITNIT2",'')) AS itn,
                   TRIM(COALESCE(t."COLIT2",'')) AS col,
                   TRIM(COALESCE(t."SERIT2",'')) AS ser,
                   COALESCE(t."QT1IT2",0) AS qt1, COALESCE(t."QT2IT2",0) AS qt2,
                   COALESCE(t."CT1IT2",0) AS ct1, COALESCE(t."CT2IT2",0) AS ct2,
                   COALESCE(t."UC1IT2",0) AS uc1,
                   GREATEST(1, COALESCE(p."CVTPM1",1)) AS cvt,
                   COALESCE(TRIM(p."LOTPM1"),'N') AS lot_pm1
            FROM iszdta."BIKIT2" t
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(t."ITNIT2") = TRIM(p."ITNPM1")
            WHERE TRIM(t."CMPIT2")=:cmp AND TRIM(t."BRNIT2")=:brn
              AND TRIM(t."DCDIT2")=:dcd AND t."DNOIT2"=:dno
            ORDER BY t."SEQIT2" ASC
            FOR UPDATE OF t
        """),
        {"cmp": cmp, "brn": brn, "dcd": dcd, "dno": dno},
    ).mappings().fetchall()
    return [dict(r) for r in rows]


def update_icm110_voucher(
    db: Session, doc_code: str, doc_no: int, req: ICM110VoucherPayload
) -> Dict[str, Any]:
    cmp = (req.company_code or "99").strip()[:2]
    brn = (req.branch_code or "00").strip()[:2]
    dcd = (doc_code or req.doc_code or "").strip()[:3]
    dno = int(doc_no)
    dep = (req.department_code or "").strip()[:2]
    des = (req.description or "").strip()[:30]
    na1 = (req.remarks_1 or "").strip()[:30]
    na2 = (req.remarks_2 or "").strip()[:30]
    tra = _round2(req.transport_cost or 0.0)
    rdn = (req.ref_doc_no or "").strip()[:15]
    rdt_ymd = _parse_dmy_to_ymd_opt(req.ref_doc_date) or 0
    usr = (req.user_id or "USER").strip()[:10] or "USER"

    try:
        existing = _fetch_existing_doc_rows(db, cmp, brn, dcd, dno)
        if not existing:
            raise HTTPException(status_code=404, detail=f"ไม่พบเอกสาร {dcd}/{str(dno).zfill(6)}")

        lock_ymd, lock_disp = _get_lock_ymd(db)
        orig_idt = int(existing[0]["idt"] or 0)
        if lock_ymd > 0 and orig_idt < lock_ymd:
            raise HTTPException(status_code=400, detail=f"เอกสารอยู่ในงวดที่ปิดการบันทึกแล้ว (ก่อนวันที่ {lock_disp}) ไม่สามารถแก้ไขได้")

        idt_ymd, _ = _parse_dmy_required(req.doc_date, "วันที่เอกสาร")
        _validate_period_and_lock(db, req.period, idt_ymd)

        by_seq = {int(r["seq"]): r for r in existing}
        main_rows = [r for r in existing if int(r["seq"]) % 10 == 0]
        if not any(r["sts"] == "A" for r in main_rows):
            raise HTTPException(status_code=400, detail="เอกสารนี้ถูกยกเลิกไปแล้ว ไม่สามารถแก้ไขได้")

        max_base_seq = max((int(r["seq"]) // 10) * 10 for r in main_rows)
        active_inputs = [it for it in (req.items or []) if (it.item_code or "").strip()]
        if not active_inputs:
            raise HTTPException(status_code=400, detail="กรุณาระบุรายการสินค้าอย่างน้อย 1 รายการ")

        submitted_seqs = {int(it.seq_no) for it in active_inputs if it.seq_no}
        for old in main_rows:
            old_seq = int(old["seq"])
            if old["sts"] == "A" and old_seq not in submitted_seqs:
                pair_old = by_seq.get(old_seq + 1)
                _reverse_existing_line(db, cmp, brn, dcd, dno, old, pair_old, idt_ymd, mark_inactive=True)

        for idx, it in enumerate(active_inputs):
            seq_in = int(it.seq_no) if it.seq_no else 0
            old = by_seq.get(seq_in)
            pair_old = by_seq.get(seq_in + 1) if seq_in else None
            new_sts = (it.status or "A").strip().upper()

            if old:
                if old["sts"] == "I":
                    continue
                if new_sts == "I":
                    _reverse_existing_line(db, cmp, brn, dcd, dno, old, pair_old, idt_ymd, mark_inactive=True)
                    continue
                prep = _validate_and_prepare_line(db, cmp, dcd, it, idx)
                old_ser2 = (pair_old["ser"] or "") if (pair_old and dcd == "222") else ""
                changed = (
                    old["mov"] != prep["mov"] or old["fwh"] != prep["it2_fwh"] or old["twh"] != prep["it2_twh"]
                    or old["itn"] != prep["itn"] or old["col"] != prep["col"] or old["ser"] != prep["ser1"]
                    or old_ser2 != prep["ser2"]
                    or int(old["qt1"]) != prep["qt1"] or int(old["qt2"]) != prep["qt2"]
                    or (prep["soh"] == "+" and (abs(float(old["uc1"]) - prep["uc1_in"]) > 0.01 or (prep["cost_in"] > 0 and abs(_round2(float(old["ct1"]) + float(old["ct2"])) - _round2(prep["cost_in"])) > 0.01)))
                )
                if changed:
                    _reverse_existing_line(db, cmp, brn, dcd, dno, old, pair_old, idt_ymd, mark_inactive=False)
                    del_seqs = [seq_in, seq_in + 1] if dcd in ("221", "222") else [seq_in]
                    for ds in del_seqs:
                        db.execute(text('DELETE FROM iszdta."BIKIT2" WHERE TRIM("CMPIT2")=:c AND TRIM("BRNIT2")=:b AND TRIM("DCDIT2")=:d AND "DNOIT2"=:n AND "SEQIT2"=:s'), {"c": cmp, "b": brn, "d": dcd, "n": dno, "s": ds})
                        db.execute(text('DELETE FROM iszdta."BIKIM2" WHERE TRIM("CMPIM2")=:c AND TRIM("BRNIM2")=:b AND TRIM("DCDIM2")=:d AND "DNOIM2"=:n AND "SEQIM2"=:s'), {"c": cmp, "b": brn, "d": dcd, "n": dno, "s": ds})
                        db.execute(text('DELETE FROM iszdta."BIKIM4" WHERE TRIM("CMPIM4")=:c AND TRIM("BRNIM4")=:b AND TRIM("DCDIM4")=:d AND "DNOIM4"=:n AND "SEQIM4"=:s'), {"c": cmp, "b": brn, "d": dcd, "n": dno, "s": ds})
                    _write_line_all_tables(db, cmp, brn, dcd, dno, seq_in, idt_ymd, dep, des, na1, na2, tra, rdn, rdt_ymd, usr, prep)
            else:
                if new_sts == "I":
                    continue
                prep = _validate_and_prepare_line(db, cmp, dcd, it, idx)
                max_base_seq += 10
                _write_line_all_tables(db, cmp, brn, dcd, dno, max_base_seq, idt_ymd, dep, des, na1, na2, tra, rdn, rdt_ymd, usr, prep)

        # AS/400 REPIDT: Sync header fields across all rows of document
        db.execute(
            text("""
                UPDATE iszdta."BIKIT2"
                SET "IDTIT2"=:idt, "DESIT2"=:des, "NA1IT2"=:na1, "NA2IT2"=:na2,
                    "TRAIT2"=:tra, "RDNIT2"=:rdn, "RDTIT2"=:rdt, "DEPIT2"=:dep
                WHERE TRIM("CMPIT2")=:c AND TRIM("BRNIT2")=:b AND TRIM("DCDIT2")=:d AND "DNOIT2"=:n
            """),
            {"idt": idt_ymd, "des": des, "na1": na1, "na2": na2, "tra": tra, "rdn": rdn, "rdt": rdt_ymd, "dep": dep,
             "c": cmp, "b": brn, "d": dcd, "n": dno},
        )
        db.execute(
            text('UPDATE iszdta."BIKIM2" SET "IDTIM2"=:idt, "DESIM2"=:des, "DEPIM2"=:dep WHERE TRIM("CMPIM2")=:c AND TRIM("BRNIM2")=:b AND TRIM("DCDIM2")=:d AND "DNOIM2"=:n'),
            {"idt": idt_ymd, "des": des, "dep": dep, "c": cmp, "b": brn, "d": dcd, "n": dno},
        )
        db.execute(
            text('UPDATE iszdta."BIKIM4" SET "IDTIM4"=:idt, "DESIM4"=:des, "DEPIM4"=:dep WHERE TRIM("CMPIM4")=:c AND TRIM("BRNIM4")=:b AND TRIM("DCDIM4")=:d AND "DNOIM4"=:n'),
            {"idt": idt_ymd, "des": des, "dep": dep, "c": cmp, "b": brn, "d": dcd, "n": dno},
        )
        db.commit()
        return {
            "success": True,
            "message": f"บันทึกการแก้ไขเอกสาร {DOC_TITLES.get(dcd, dcd)} เลขที่ {str(dno).zfill(6)} เรียบร้อยแล้ว",
            "company_code": cmp,
            "branch_code": brn,
            "doc_code": dcd,
            "doc_no": dno,
            "doc_no_formatted": str(dno).zfill(6),
        }
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"เกิดข้อผิดพลาดในการแก้ไขเอกสาร: {str(e)}")


def cancel_icm110_voucher(
    db: Session, doc_code: str, doc_no: int, company_code: str = "99", branch_code: str = "00"
) -> Dict[str, Any]:
    cmp = (company_code or "99").strip()[:2]
    brn = (branch_code or "00").strip()[:2]
    dcd = (doc_code or "").strip()[:3]
    dno = int(doc_no)
    try:
        existing = _fetch_existing_doc_rows(db, cmp, brn, dcd, dno)
        if not existing:
            raise HTTPException(status_code=404, detail=f"ไม่พบเอกสาร {dcd}/{str(dno).zfill(6)} ที่ต้องการยกเลิก")

        lock_ymd, lock_disp = _get_lock_ymd(db)
        orig_idt = int(existing[0]["idt"] or 0)
        if lock_ymd > 0 and orig_idt < lock_ymd:
            raise HTTPException(status_code=400, detail=f"เอกสารอยู่ในงวดที่ปิดการบันทึกแล้ว (ก่อนวันที่ {lock_disp}) ไม่สามารถยกเลิกได้")

        by_seq = {int(r["seq"]): r for r in existing}
        active_main = [r for r in existing if int(r["seq"]) % 10 == 0 and r["sts"] == "A"]
        if not active_main:
            raise HTTPException(status_code=400, detail="เอกสารนี้ถูกยกเลิกไปแล้ว")

        for old in active_main:
            seq_in = int(old["seq"])
            pair_old = by_seq.get(seq_in + 1)
            _reverse_existing_line(db, cmp, brn, dcd, dno, old, pair_old, orig_idt, mark_inactive=True)

        db.commit()
        return {"success": True, "message": f"ยกเลิกเอกสารเลขที่ {str(dno).zfill(6)} และคืนยอดสต็อกเรียบร้อยแล้ว"}
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"เกิดข้อผิดพลาดในการยกเลิกเอกสาร: {str(e)}")
