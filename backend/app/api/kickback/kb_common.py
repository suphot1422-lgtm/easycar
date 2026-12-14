"""
Common utilities, constants, monthly BIKNB1 numbering, lock-date checks,
per-company visibility settings, and master lookups for Kickback (System 20).
"""
from datetime import date, datetime, timedelta
from typing import Any, Dict, List, Optional, Tuple
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session


KB_TYPES: List[Dict[str, str]] = [
    {"code": "1", "dcd_kb3": "RKB", "dcd_ar": "116", "label": "ส่วนลดมาตรฐาน (RKB)", "ar_acc": "051620 ", "rev_acc": "860320 ", "doc_prefix": "RKB"},
    {"code": "2", "dcd_kb3": "CKB", "dcd_ar": "117", "label": "ส่วนลดพิเศษ (CKB)", "ar_acc": "051630 ", "rev_acc": "860330 ", "doc_prefix": "CKB"},
    {"code": "3", "dcd_kb3": "CVP", "dcd_ar": "118", "label": "เงินจ่ายคืน CVIP", "ar_acc": "051640 ", "rev_acc": "860340 ", "doc_prefix": "CVIP"},
    {"code": "4", "dcd_kb3": "CAM", "dcd_ar": "119", "label": "แคมเปญ (Campaign)", "ar_acc": "051630 ", "rev_acc": "860330 ", "doc_prefix": "CAMPGN"},
    {"code": "5", "dcd_kb3": "", "dcd_ar": "112", "label": "เงินจ่ายคืนอื่นๆ (ใบแจ้งหนี้)", "ar_acc": "", "rev_acc": "", "doc_prefix": "OTHER"},
    {"code": "6", "dcd_kb3": "BKB", "dcd_ar": "122", "label": "ส่วนลด BKB", "ar_acc": "051630 ", "rev_acc": "860330 ", "doc_prefix": "BKB"},
    {"code": "7", "dcd_kb3": "COM", "dcd_ar": "123", "label": "ค่าคอมมิชชัน (SC-COM)", "ar_acc": "051610 ", "rev_acc": "860310 ", "doc_prefix": "SC-COM"},
]

KB_BY_CODE = {t["code"]: t for t in KB_TYPES}
KB_BY_DCD_KB3 = {t["dcd_kb3"]: t for t in KB_TYPES if t["dcd_kb3"]}
KB_BY_DCD_AR = {t["dcd_ar"]: t for t in KB_TYPES}

THAI_MONTHS = [
    "", "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
    "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม",
]
ENG_MONTHS_SHORT = [
    "", "JAN", "FEB", "MAR", "APR", "MAY", "JUN",
    "JUL", "AUG", "SEP", "OCT", "NOV", "DEC",
]


def today_yymmdd() -> int:
    now = date.today()
    return (now.year % 100) * 10000 + now.month * 100 + now.day


def yymmdd_to_dmy(val: Any) -> str:
    if val is None:
        return ""
    try:
        n = int(val)
    except (TypeError, ValueError):
        return ""
    if n <= 0:
        return ""
    s = str(n).zfill(6)
    return f"{s[4:6]}/{s[2:4]}/{s[0:2]}"


def yymmdd_to_iso(val: Any) -> str:
    if val is None:
        return ""
    try:
        n = int(val)
    except (TypeError, ValueError):
        return ""
    if n <= 0:
        return ""
    s = str(n).zfill(6)
    yy = int(s[0:2])
    yyyy = 1900 + yy if yy >= 70 else 2000 + yy
    return f"{yyyy}-{s[2:4]}-{s[4:6]}"


def parse_date_to_yymmdd(raw: Any) -> int:
    if raw is None or raw == "":
        return 0
    if isinstance(raw, (int, float)):
        n = int(raw)
        if n == 0:
            return 0
        s = str(n).zfill(6)
        if len(s) == 8:
            return int(s[2:8])
        return n
    s = str(raw).strip()
    if not s:
        return 0
    if "-" in s and len(s) >= 10:
        # YYYY-MM-DD
        parts = s[:10].split("-")
        yyyy, mm, dd = int(parts[0]), int(parts[1]), int(parts[2])
        if yyyy > 2400:
            yyyy -= 543
        return (yyyy % 100) * 10000 + mm * 100 + dd
    if "/" in s:
        parts = s.split("/")
        if len(parts) == 3:
            dd, mm, yy = int(parts[0]), int(parts[1]), int(parts[2])
            if yy > 2400:
                yy -= 543
            return (yy % 100) * 10000 + mm * 100 + dd
    digits = "".join(ch for ch in s if ch.isdigit())
    if len(digits) == 6:
        return int(digits)
    if len(digits) == 8:
        return int(digits[2:8])
    return 0


def calc_due_date_yymmdd(base_yymmdd: int, credit_days: int) -> int:
    if not base_yymmdd:
        return 0
    s = str(int(base_yymmdd)).zfill(6)
    yy = int(s[0:2])
    yyyy = 1900 + yy if yy >= 70 else 2000 + yy
    try:
        dt = date(yyyy, int(s[2:4]), int(s[4:6])) + timedelta(days=int(credit_days or 0))
        return (dt.year % 100) * 10000 + dt.month * 100 + dt.day
    except ValueError:
        return base_yymmdd


def split_gl_acc(acc: str) -> Tuple[str, str, str, str]:
    s = (acc or "").strip().ljust(7)
    return s[0:1], s[1:2], s[2:4], s[4:7].strip()


def format_gl_acc(agp: Any, asg: Any, atp: Any, arn: Any) -> str:
    return f"{(agp or '').strip()}{(asg or '').strip()}{(atp or '').strip()}{(arn or '').strip()}"


def amount_to_thai_baht(amount: float) -> str:
    """Convert numeric amount to Thai Baht text (mirrors AS/400 AM0N1)."""
    digits = ["ศูนย์", "หนึ่ง", "สอง", "สาม", "สี่", "ห้า", "หก", "เจ็ด", "แปด", "เก้า"]
    units = ["", "สิบ", "ร้อย", "พัน", "หมื่น", "แสน", "ล้าน"]

    def _read_int(num_str: str) -> str:
        n_val = int(num_str)
        if n_val == 0:
            return ""
        if len(num_str) > 6:
            head = _read_int(num_str[:-6])
            tail = _read_int(num_str[-6:])
            return (head + "ล้าน" if head else "") + tail
        out = ""
        length = len(num_str)
        for i, ch in enumerate(num_str):
            d = int(ch)
            pos = length - i - 1
            if d == 0:
                continue
            if pos == 0 and d == 1 and length > 1:
                out += "เอ็ด"
            elif pos == 1 and d == 2:
                out += "ยี่สิบ"
            elif pos == 1 and d == 1:
                out += "สิบ"
            else:
                out += digits[d] + units[pos]
        return out

    neg = amount < 0
    val = abs(round(float(amount or 0), 2))
    whole_str, dec_str = f"{val:.2f}".split(".")
    whole = int(whole_str)
    dec = int(dec_str)
    if whole == 0 and dec == 0:
        return "ศูนย์บาทถ้วน"
    res = "ลบ" if neg else ""
    if whole > 0:
        res += _read_int(str(whole)) + "บาท"
    if dec == 0:
        res += "ถ้วน"
    else:
        res += _read_int(str(dec)) + "สตางค์"
    return res


def _nb1_col(month_mm: int) -> str:
    if month_mm < 1 or month_mm > 12:
        raise HTTPException(status_code=400, detail=f"งวดเดือนไม่ถูกต้อง ({month_mm})")
    return f"N{str(month_mm).zfill(2)}NB1"


def preview_biknb1(db: Session, year_yy: int, cmp_code: str, brn_code: str, dcd_code: str, month_mm: int) -> int:
    """Preview next monthly document number from iszdta.BIKNB1 without incrementing."""
    col = _nb1_col(month_mm)
    row = db.execute(
        text(f'''
            SELECT "{col}" AS cur_no
            FROM iszdta."BIKNB1"
            WHERE "YARNB1" = :yar AND TRIM("CMPNB1") = :cmp
              AND TRIM("BRNNB1") = :brn AND TRIM("DCDNB1") = :dcd
            LIMIT 1
        '''),
        {"yar": int(year_yy), "cmp": cmp_code.strip(), "brn": brn_code.strip(), "dcd": dcd_code.strip()},
    ).mappings().first()
    if not row or row["cur_no"] is None:
        return month_mm * 10000 + 1
    cur = int(row["cur_no"])
    if cur == 0:
        return month_mm * 10000 + 1
    return cur + 1


def allocate_biknb1(db: Session, year_yy: int, cmp_code: str, brn_code: str, dcd_code: str, month_mm: int) -> int:
    """Atomically allocate and increment monthly document number in iszdta.BIKNB1."""
    col = _nb1_col(month_mm)
    row = db.execute(
        text(f'''
            SELECT "{col}" AS cur_no
            FROM iszdta."BIKNB1"
            WHERE "YARNB1" = :yar AND TRIM("CMPNB1") = :cmp
              AND TRIM("BRNNB1") = :brn AND TRIM("DCDNB1") = :dcd
            FOR UPDATE
        '''),
        {"yar": int(year_yy), "cmp": cmp_code.strip(), "brn": brn_code.strip(), "dcd": dcd_code.strip()},
    ).mappings().first()

    if not row:
        new_no = month_mm * 10000 + 1
        db.execute(
            text('''
                INSERT INTO iszdta."BIKNB1" (
                    "STSNB1", "CMPNB1", "BRNNB1", "DCDNB1", "YARNB1",
                    "N01NB1", "N02NB1", "N03NB1", "N04NB1", "N05NB1", "N06NB1",
                    "N07NB1", "N08NB1", "N09NB1", "N10NB1", "N11NB1", "N12NB1"
                ) VALUES (
                    'A', :cmp, :brn, :dcd, :yar,
                    :n1, :n2, :n3, :n4, :n5, :n6, :n7, :n8, :n9, :n10, :n11, :n12
                )
            '''),
            {
                "cmp": cmp_code.strip(),
                "brn": brn_code.strip(),
                "dcd": dcd_code.strip(),
                "yar": int(year_yy),
                **{f"n{m}": (new_no if m == month_mm else m * 10000) for m in range(1, 13)},
            },
        )
        return new_no

    cur = int(row["cur_no"] or 0)
    new_no = (month_mm * 10000 + 1) if cur == 0 else (cur + 1)
    db.execute(
        text(f'''
            UPDATE iszdta."BIKNB1"
            SET "{col}" = :new_no
            WHERE "YARNB1" = :yar AND TRIM("CMPNB1") = :cmp
              AND TRIM("BRNNB1") = :brn AND TRIM("DCDNB1") = :dcd
        '''),
        {"new_no": new_no, "yar": int(year_yy), "cmp": cmp_code.strip(), "brn": brn_code.strip(), "dcd": dcd_code.strip()},
    )
    return new_no


def next_gl_voucher_no(db: Session, year_yy: int, cmp_code: str, brn_code: str, prd_mm: int, dcd_code: str) -> int:
    """AS/400 SCHRNO: scan GSKGT1 by (YAR, CMP, BRN, PRD, DCD), default MM*10000 + 1."""
    row = db.execute(
        text('''
            SELECT COALESCE(MAX("DNOGT1"), 0) AS max_no
            FROM iszdta."GSKGT1"
            WHERE "YARGT1" = :yar AND TRIM("CMPGT1") = :cmp
              AND TRIM("BRNGT1") = :brn AND "PRDGT1" = :prd
              AND TRIM("DCDGT1") = :dcd
        '''),
        {"yar": int(year_yy), "cmp": cmp_code.strip(), "brn": brn_code.strip(), "prd": int(prd_mm), "dcd": dcd_code.strip()},
    ).mappings().first()
    cur = int(row["max_no"] or 0) if row else 0
    if cur <= 0:
        return int(prd_mm) * 10000 + 1
    return cur + 1


def check_kickback_lock_date(db: Session, doc_yymmdd: int, allow_future: bool = False) -> None:
    """Validate against BIKCDE (DA/500) lock date and current date."""
    if not doc_yymmdd:
        raise HTTPException(status_code=400, detail="กรุณาระบุวันที่เอกสารให้ถูกต้อง")
    if not allow_future and doc_yymmdd > today_yymmdd():
        raise HTTPException(status_code=400, detail="ไม่สามารถบันทึกวันที่เอกสารล่วงหน้าเกินวันที่ปัจจุบันได้")
    row = db.execute(
        text('''
            SELECT "VA1CDE" FROM iszdta."BIKCDE"
            WHERE TRIM("FMTCDE") = '1' AND TRIM("CIDCDE") = 'DA' AND TRIM("CNOCDE") = '500'
            LIMIT 1
        ''')
    ).mappings().first()
    if row and row["VA1CDE"]:
        # Stored in DDMMYY numeric (e.g. 160626 -> 16/06/26)
        raw = str(int(row["VA1CDE"])).zfill(6)
        lock_yymmdd = int(raw[4:6] + raw[2:4] + raw[0:2])
        if doc_yymmdd <= lock_yymmdd:
            raise HTTPException(
                status_code=400,
                detail=f"วันที่เอกสาร ({yymmdd_to_dmy(doc_yymmdd)}) ต้องมากกว่าวันที่ปิดงวดระบบเงินจ่ายคืน ({yymmdd_to_dmy(lock_yymmdd)})",
            )


def get_kickback_visibility(db: Session, company_code: str = "99") -> Dict[str, Any]:
    """Read Kickback module visibility flag from iszdta.BIKCDE (CIDCDE='SY', CNOCDE='KB')."""
    row = db.execute(
        text('''
            SELECT TRIM("STSCDE") AS sts
            FROM iszdta."BIKCDE"
            WHERE TRIM("FMTCDE") = '1' AND TRIM("CIDCDE") = 'SY' AND TRIM("CNOCDE") = 'KB'
            LIMIT 1
        ''')
    ).mappings().first()
    visible = True if not row else (row["sts"] != "I")
    return {"visible": visible, "company_code": company_code}


def set_kickback_visibility(db: Session, visible: bool, company_code: str = "99") -> Dict[str, Any]:
    """Persist Kickback module visibility flag in iszdta.BIKCDE (CIDCDE='SY', CNOCDE='KB')."""
    sts = "A" if visible else "I"
    updated = db.execute(
        text('''
            UPDATE iszdta."BIKCDE"
            SET "STSCDE" = :sts, "TNMCDE" = 'แสดงระบบเงินจ่ายคืน', "ENMCDE" = 'Kickback Visibility'
            WHERE TRIM("FMTCDE") = '1' AND TRIM("CIDCDE") = 'SY' AND TRIM("CNOCDE") = 'KB'
        '''),
        {"sts": sts},
    ).rowcount
    if not updated:
        db.execute(
            text('''
                INSERT INTO iszdta."BIKCDE" (
                    "STSCDE", "FMTCDE", "CIDCDE", "CNOCDE", "ENMCDE", "TNMCDE", "VA1CDE", "VA2CDE", "ABBCDE"
                ) VALUES (
                    :sts, '1', 'SY', 'KB', 'Kickback Visibility', 'แสดงระบบเงินจ่ายคืน', 0, 0, 'KB'
                )
            '''),
            {"sts": sts},
        )
    db.commit()
    return {"visible": visible, "company_code": company_code}


def _cde_list(db: Session, cid: str) -> List[Dict[str, Any]]:
    rows = db.execute(
        text('''
            SELECT TRIM("CNOCDE") AS code,
                   COALESCE(TRIM("TNMCDE"), '') AS name_th,
                   COALESCE(TRIM("ENMCDE"), '') AS name_en,
                   COALESCE("VA1CDE", 0) AS va1,
                   COALESCE("VA2CDE", 0) AS va2,
                   COALESCE(TRIM("ABBCDE"), '') AS abbr
            FROM iszdta."BIKCDE"
            WHERE TRIM("FMTCDE") = '1' AND TRIM("CIDCDE") = :cid
              AND TRIM(COALESCE("CNOCDE", '')) <> ''
              AND COALESCE(TRIM("STSCDE"), 'A') <> 'I'
            ORDER BY TRIM("CNOCDE")
        '''),
        {"cid": cid},
    ).mappings().fetchall()
    return [
        {
            "code": r["code"],
            "name_th": r["name_th"] or r["name_en"] or r["code"],
            "name_en": r["name_en"] or r["name_th"] or r["code"],
            "va1": float(r["va1"]),
            "va2": float(r["va2"]),
            "abbr": r["abbr"],
        }
        for r in rows
    ]


def get_kickback_options(db: Session) -> Dict[str, Any]:
    companies = _cde_list(db, "CM")
    branches = _cde_list(db, "BN")
    departments = _cde_list(db, "DP")
    banks = _cde_list(db, "BK")
    bank_heads = {r["code"]: int(r["va1"]) for r in _cde_list(db, "HD")}
    for b in banks:
        va1 = int(b["va1"])
        va2_int = int(round(b["va2"] * 10000))
        acc_num = va1 if va1 > 0 else va2_int
        b["gl_account"] = str(acc_num).zfill(6) if acc_num > 0 else "025000"
        hd_val = bank_heads.get(b["code"], 0)
        b["gl_prefix"] = ("99" + str(hd_val).zfill(2) + "  ") if hd_val > 0 else "9901  "
    warehouses = _cde_list(db, "WH")
    salesmen = _cde_list(db, "DT")
    routes = _cde_list(db, "AC")
    colors = _cde_list(db, "IC")
    vat_rates = _cde_list(db, "VA")
    wht_pct = next((v["va2"] for v in vat_rates if v["code"] == "9"), 3.0)
    vat_pct = next((v["va2"] for v in vat_rates if v["code"] == "1"), 7.0)
    lock_row = db.execute(
        text('''
            SELECT "VA1CDE" FROM iszdta."BIKCDE"
            WHERE TRIM("FMTCDE") = '1' AND TRIM("CIDCDE") = 'DA' AND TRIM("CNOCDE") = '500'
            LIMIT 1
        ''')
    ).mappings().first()
    lock_date = ""
    if lock_row and lock_row["VA1CDE"]:
        raw = str(int(lock_row["VA1CDE"])).zfill(6)
        lock_date = f"{raw[0:2]}/{raw[2:4]}/{raw[4:6]}"
    return {
        "companies": companies,
        "branches": branches,
        "departments": departments,
        "banks": banks,
        "warehouses": warehouses,
        "salesmen": salesmen,
        "routes": routes,
        "colors": colors,
        "vat_pct": vat_pct,
        "wht_pct": wht_pct,
        "lock_date": lock_date,
        "kb_types": KB_TYPES,
        "visibility": get_kickback_visibility(db),
    }


def lookup_customers(db: Session, search: Optional[str] = None, limit: int = 40) -> List[Dict[str, Any]]:
    cond = 'COALESCE(TRIM("STSCM1"), \'A\') <> \'I\''
    params: Dict[str, Any] = {"limit": limit}
    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        cond += ' AND (TRIM("CNOCM1") ILIKE :s OR TRIM("TNMCM1") ILIKE :s OR TRIM("ENMCM1") ILIKE :s)'
    rows = db.execute(
        text(f'''
            SELECT TRIM("CNOCM1") AS code,
                   COALESCE(TRIM("TNMCM1"), '') AS name_th,
                   COALESCE(TRIM("ENMCM1"), '') AS name_en,
                   COALESCE(TRIM("TA1CM1"), '') AS addr1,
                   COALESCE(TRIM("TA2CM1"), '') AS addr2,
                   COALESCE(TRIM("SPRCM1"), 'L') AS ship_per
            FROM iszdta."BIKCM1"
            WHERE {cond}
            ORDER BY CASE WHEN TRIM("CNOCM1") IN ('2300010','2300020','2400020') THEN 0 ELSE 1 END, TRIM("CNOCM1")
            LIMIT :limit
        '''),
        params,
    ).mappings().fetchall()
    return [dict(r) for r in rows]


def lookup_products(db: Session, search: Optional[str] = None, limit: int = 40) -> List[Dict[str, Any]]:
    cond = 'COALESCE(TRIM("STSPM1"), \'A\') <> \'I\''
    params: Dict[str, Any] = {"limit": limit}
    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        cond += ' AND (TRIM("ITNPM1") ILIKE :s OR TRIM("TN1PM1") ILIKE :s OR TRIM("EN1PM1") ILIKE :s)'
    rows = db.execute(
        text(f'''
            SELECT TRIM("ITNPM1") AS code,
                   COALESCE(TRIM("TN1PM1"), '') AS name_th,
                   COALESCE(TRIM("EN1PM1"), '') AS name_en,
                   COALESCE(TRIM("UT1PM1"), 'คัน') AS unit_th,
                   COALESCE(TRIM("UE1PM1"), 'PCS') AS unit_en,
                   COALESCE("UP1PM1", 0) AS unit_price,
                   COALESCE("CVTPM1", 1) AS conv_factor,
                   COALESCE(TRIM("STKPM1"), 'N') AS track_stock,
                   COALESCE(TRIM("LOTPM1"), 'N') AS lot_flag
            FROM iszdta."BIKPM1"
            WHERE {cond}
            ORDER BY TRIM("ITNPM1")
            LIMIT :limit
        '''),
        params,
    ).mappings().fetchall()
    return [
        {
            **dict(r),
            "unit_price": float(r["unit_price"] or 0),
            "conv_factor": float(r["conv_factor"] or 1) or 1.0,
        }
        for r in rows
    ]


def lookup_gl_accounts(db: Session, company_code: str = "99", search: Optional[str] = None, limit: int = 50) -> List[Dict[str, Any]]:
    cond = 'TRIM("CMPAC1") = :cmp AND COALESCE(TRIM("STSAC1"), \'A\') <> \'I\''
    params: Dict[str, Any] = {"cmp": company_code.strip(), "limit": limit}
    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        cond += ' AND ((TRIM("AGPAC1")||TRIM("ASGAC1")||TRIM("ATPAC1")||TRIM("ARNAC1")) ILIKE :s OR TRIM("TNMAC1") ILIKE :s OR TRIM("ENMAC1") ILIKE :s)'
    rows = db.execute(
        text(f'''
            SELECT (TRIM("AGPAC1")||TRIM("ASGAC1")||TRIM("ATPAC1")||TRIM("ARNAC1")) AS code,
                   COALESCE(TRIM("TNMAC1"), '') AS name_th,
                   COALESCE(TRIM("ENMAC1"), '') AS name_en
            FROM iszdta."GSKAC1"
            WHERE {cond}
            ORDER BY 1
            LIMIT :limit
        '''),
        params,
    ).mappings().fetchall()
    return [dict(r) for r in rows]
