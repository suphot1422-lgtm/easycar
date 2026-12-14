"""
Shared helpers for Service Center (System 18 — AS/400 SERVSRC).
Date rules observed in iszdta:
- Core ERP tables (BIKNB1, BIKRTY, GSKGT1, BIKAM1, BIKYM1): 2-digit CE year (26 = 2026) and YYMMDD (260110)
- Mirai staging tables (LCPSDHMX, ASEAREPX, LBPINACX, ASDGREPX): 2-digit CE year and YYYYMMDD (20260110)
- User inputs accept DD/MM/YY, DD/MM/YYYY, or YYYY-MM-DD in either CE or BE (>= 2500 or 2-digit >= 43).
"""
import calendar
from datetime import date, datetime
from typing import Any, Dict, List, Optional, Tuple
from sqlalchemy import text
from sqlalchemy.orm import Session


def s(val: Any) -> str:
    return str(val).strip() if val is not None else ""


def f(val: Any) -> float:
    try:
        return float(val) if val is not None else 0.0
    except (TypeError, ValueError):
        return 0.0


def i(val: Any) -> int:
    try:
        return int(val) if val is not None else 0
    except (TypeError, ValueError):
        return 0


def fmt_doc(val: Any) -> str:
    n = i(val)
    return f"{n:06d}" if n > 0 else ""


def _to_ce_year(yr: int) -> int:
    if yr >= 2400:
        return yr - 543
    if yr >= 1900:
        return yr
    if yr >= 43:  # Thai BE 2-digit (e.g. 69 -> 2026)
        return 2000 + (yr - 43)
    return 2000 + yr


def parse_dmy_components(raw: Optional[str]) -> Optional[Tuple[int, int, int]]:
    """Parse DD/MM/YY, DD/MM/YYYY, DDMMYY, DDMMYYYY, or YYYY-MM-DD -> (ce_year_4, month, day)."""
    if not raw:
        return None
    t = raw.strip()
    if not t:
        return None
    if "-" in t and len(t) == 10:
        parts = t.split("-")
        if len(parts) == 3 and all(p.isdigit() for p in parts):
            return (_to_ce_year(int(parts[0])), int(parts[1]), int(parts[2]))
    if "/" in t:
        parts = t.split("/")
        if len(parts) == 3 and all(p.isdigit() for p in parts):
            d, m, y = int(parts[0]), int(parts[1]), int(parts[2])
            return (_to_ce_year(y), m, d)
    digits = "".join(ch for ch in t if ch.isdigit())
    if len(digits) == 6:
        d, m, y = int(digits[0:2]), int(digits[2:4]), int(digits[4:6])
        return (_to_ce_year(y), m, d)
    if len(digits) == 8:
        d, m, y = int(digits[0:2]), int(digits[2:4]), int(digits[4:8])
        return (_to_ce_year(y), m, d)
    return None


def parse_date_to_ymd6(raw: Optional[str]) -> Optional[int]:
    comps = parse_dmy_components(raw)
    if not comps:
        return None
    yr4, mo, dy = comps
    return (yr4 % 100) * 10000 + mo * 100 + dy


def parse_date_to_ymd8(raw: Optional[str]) -> Optional[int]:
    comps = parse_dmy_components(raw)
    if not comps:
        return None
    yr4, mo, dy = comps
    return yr4 * 10000 + mo * 100 + dy


def parse_mmyyyy(raw: Optional[str]) -> Optional[Tuple[int, int]]:
    """Parse 'MM/YYYY', 'MM/YY', 'MMYYYY' -> (ce_year_4, month)."""
    if not raw:
        return None
    t = raw.strip()
    if not t:
        return None
    if "/" in t:
        parts = t.split("/")
        if len(parts) == 2 and all(p.isdigit() for p in parts):
            return (_to_ce_year(int(parts[1])), int(parts[0]))
    digits = "".join(ch for ch in t if ch.isdigit())
    if len(digits) == 6:
        return (_to_ce_year(int(digits[2:6])), int(digits[0:2]))
    if len(digits) == 4:
        return (_to_ce_year(int(digits[2:4])), int(digits[0:2]))
    return None


def fmt_ymd6(val: Any) -> str:
    n = i(val)
    if n <= 0:
        return ""
    s6 = f"{n:06d}"
    return f"{s6[4:6]}/{s6[2:4]}/{s6[0:2]}"


def fmt_ymd8(val: Any) -> str:
    n = i(val)
    if n <= 0:
        return ""
    s8 = f"{n:08d}"
    return f"{s8[6:8]}/{s8[4:6]}/{s8[2:4]}"


def today_ymd6() -> int:
    now = datetime.now()
    return (now.year % 100) * 10000 + now.month * 100 + now.day


def now_hhmmss() -> int:
    now = datetime.now()
    return int(now.strftime("%H%M%S"))


def month_end_day(ce_year4: int, month: int) -> int:
    return calendar.monthrange(ce_year4, month)[1]


def get_service_options(db: Session) -> Dict[str, Any]:
    """Load BIKCDE lookups (CM, BN, BK, DP) for Service Center UI."""
    cm_rows = db.execute(
        text("""
            SELECT TRIM("CNOCDE"), TRIM(COALESCE("TNMCDE",''))
            FROM iszdta."BIKCDE"
            WHERE TRIM("FMTCDE")='1' AND TRIM("CIDCDE")='CM'
            ORDER BY TRIM("CNOCDE")
        """)
    ).fetchall()

    bn_rows = db.execute(
        text("""
            SELECT TRIM("CNOCDE"), TRIM(COALESCE("TNMCDE",'')), TRIM(COALESCE("ENMCDE",''))
            FROM iszdta."BIKCDE"
            WHERE TRIM("FMTCDE")='1' AND TRIM("CIDCDE")='BN'
            ORDER BY TRIM("CNOCDE")
        """)
    ).fetchall()
    branches = []
    for fc, tnm, enm in bn_rows:
        fc_s = s(fc)
        if len(fc_s) >= 4:
            branches.append({"company_code": fc_s[:2], "code": fc_s[2:4], "name": s(tnm), "abbr": s(enm)})
        elif fc_s:
            branches.append({"company_code": "", "code": fc_s, "name": s(tnm), "abbr": s(enm)})

    bk_rows = db.execute(
        text("""
            SELECT TRIM("CNOCDE"), TRIM(COALESCE("TNMCDE",'')), COALESCE("VA1CDE", 0)
            FROM iszdta."BIKCDE"
            WHERE TRIM("FMTCDE")='1' AND TRIM("CIDCDE")='BK'
            ORDER BY TRIM("CNOCDE")
        """)
    ).fetchall()

    dp_rows = db.execute(
        text("""
            SELECT TRIM("CNOCDE"), TRIM(COALESCE("TNMCDE",''))
            FROM iszdta."BIKCDE"
            WHERE TRIM("FMTCDE")='1' AND TRIM("CIDCDE")='DP'
            ORDER BY TRIM("CNOCDE")
        """)
    ).fetchall()

    return {
        "companies": [{"code": s(r[0]), "name": s(r[1])} for r in cm_rows],
        "branches": branches,
        "banks": [{"code": s(r[0]), "name": s(r[1]), "gl_account": f"{i(r[2]):06d}" if i(r[2]) else ""} for r in bk_rows],
        "departments": [{"code": s(r[0]), "name": s(r[1])} for r in dp_rows],
    }


def _month_col(month: int) -> str:
    m = max(1, min(12, month))
    return f"N{m:02d}NB1"


def peek_next_biknb1(db: Session, yar2: int, cmp_code: str, brn_code: str, dcd: str, month: int) -> int:
    col = _month_col(month)
    row = db.execute(
        text(f"""
            SELECT COALESCE("{col}", 0)
            FROM iszdta."BIKNB1"
            WHERE COALESCE("YARNB1", 0) = :yar
              AND TRIM(COALESCE("CMPNB1",'')) = :cmp
              AND TRIM(COALESCE("BRNNB1",'')) = :brn
              AND TRIM(COALESCE("DCDNB1",'')) = :dcd
            LIMIT 1
        """),
        {"yar": yar2, "cmp": cmp_code.strip(), "brn": brn_code.strip(), "dcd": dcd.strip()},
    ).fetchone()
    if not row:
        return month * 10000 + 1
    cur = i(row[0])
    return (cur + 1) if cur > 0 else (month * 10000 + 1)


def allocate_biknb1(db: Session, yar2: int, cmp_code: str, brn_code: str, dcd: str, month: int) -> int:
    """Increment and return next monthly running document number in iszdta.BIKNB1."""
    col = _month_col(month)
    row = db.execute(
        text(f"""
            SELECT COALESCE("{col}", 0)
            FROM iszdta."BIKNB1"
            WHERE COALESCE("YARNB1", 0) = :yar
              AND TRIM(COALESCE("CMPNB1",'')) = :cmp
              AND TRIM(COALESCE("BRNNB1",'')) = :brn
              AND TRIM(COALESCE("DCDNB1",'')) = :dcd
            FOR UPDATE
        """),
        {"yar": yar2, "cmp": cmp_code.strip(), "brn": brn_code.strip(), "dcd": dcd.strip()},
    ).fetchone()
    if row:
        cur = i(row[0])
        nxt = (cur + 1) if cur > 0 else (month * 10000 + 1)
        db.execute(
            text(f"""
                UPDATE iszdta."BIKNB1"
                SET "{col}" = :nxt
                WHERE COALESCE("YARNB1", 0) = :yar
                  AND TRIM(COALESCE("CMPNB1",'')) = :cmp
                  AND TRIM(COALESCE("BRNNB1",'')) = :brn
                  AND TRIM(COALESCE("DCDNB1",'')) = :dcd
            """),
            {"nxt": nxt, "yar": yar2, "cmp": cmp_code.strip(), "brn": brn_code.strip(), "dcd": dcd.strip()},
        )
        return nxt

    nxt = month * 10000 + 1
    cols_init = {f"N{m:02d}NB1": (nxt if m == month else m * 10000) for m in range(1, 13)}
    db.execute(
        text("""
            INSERT INTO iszdta."BIKNB1" (
                "STSNB1","CMPNB1","BRNNB1","DCDNB1","YARNB1",
                "N01NB1","N02NB1","N03NB1","N04NB1","N05NB1","N06NB1",
                "N07NB1","N08NB1","N09NB1","N10NB1","N11NB1","N12NB1"
            ) VALUES (
                'A', :cmp, :brn, :dcd, :yar,
                :N01NB1,:N02NB1,:N03NB1,:N04NB1,:N05NB1,:N06NB1,
                :N07NB1,:N08NB1,:N09NB1,:N10NB1,:N11NB1,:N12NB1
            )
        """),
        {"cmp": cmp_code.strip(), "brn": brn_code.strip(), "dcd": dcd.strip(), "yar": yar2, **cols_init},
    )
    return nxt


def check_gl_411_lock(db: Session, cmp_code: str, brn_code: str, ce_year4: int, month: int, vat_flag: str) -> bool:
    """AS/400 MRM210/MRM220 GL posting lock check against GSKGT1 (DCD='411') + BIKCDE ('XX','411')."""
    yar2 = ce_year4 % 100
    eom = month_end_day(ce_year4, month)
    ddt = yar2 * 10000 + month * 100 + eom
    posted = db.execute(
        text("""
            SELECT 1 FROM iszdta."GSKGT1"
            WHERE COALESCE("YARGT1",0) = :yar
              AND TRIM(COALESCE("CMPGT1",'')) = :cmp
              AND TRIM(COALESCE("BRNGT1",'')) = :brn
              AND COALESCE("PRDGT1",0) = :prd
              AND TRIM(COALESCE("DCDGT1",'')) = '411'
              AND COALESCE("DDTGT1",0) = :ddt
              AND TRIM(COALESCE("VATGT1",'')) = :vat
            LIMIT 1
        """),
        {"yar": yar2, "cmp": cmp_code.strip(), "brn": brn_code.strip(), "prd": month, "ddt": ddt, "vat": vat_flag},
    ).fetchone()
    if not posted:
        return False

    cfg = db.execute(
        text("""
            SELECT COALESCE("VA1CDE",0), COALESCE("VA2CDE",0)
            FROM iszdta."BIKCDE"
            WHERE TRIM("FMTCDE")='1' AND TRIM("CIDCDE")='XX' AND TRIM("CNOCDE")='411'
            LIMIT 1
        """)
    ).fetchone()
    if not cfg or i(cfg[0]) <= 0:
        return True
    va1 = f"{i(cfg[0]):06d}"
    d0, m0, y0 = int(va1[0:2]), int(va1[2:4]), 2000 + int(va1[4:6])
    grace = round(f(cfg[1]) * 10000) % 100
    try:
        cur = date(y0, m0, d0)
    except ValueError:
        return True
    added = 0
    while added < grace:
        cur = date.fromordinal(cur.toordinal() + 1)
        if cur.weekday() != 6:  # skip Sunday
            added += 1
    return date.today() > cur


def thai_baht_text(amount: float) -> str:
    """Convert numeric Baht amount to Thai Baht text (equivalent to AM0N1)."""
    digits = ["ศูนย์", "หนึ่ง", "สอง", "สาม", "สี่", "ห้า", "หก", "เจ็ด", "แปด", "เก้า"]
    units = ["", "สิบ", "ร้อย", "พัน", "หมื่น", "แสน", "ล้าน"]

    def _int_to_thai(n: int) -> str:
        if n == 0:
            return "ศูนย์"
        if n >= 1_000_000:
            return _int_to_thai(n // 1_000_000) + "ล้าน" + (_int_to_thai(n % 1_000_000) if n % 1_000_000 else "")
        out = []
        s_num = str(n)
        length = len(s_num)
        for idx, ch in enumerate(s_num):
            d = int(ch)
            pos = length - idx - 1
            if d == 0:
                continue
            if pos == 1 and d == 1:
                out.append("สิบ")
            elif pos == 1 and d == 2:
                out.append("ยี่สิบ")
            elif pos == 0 and d == 1 and length > 1:
                out.append("เอ็ด")
            else:
                out.append(digits[d] + units[pos])
        return "".join(out)

    val = round(abs(amount), 2)
    baht = int(val)
    satang = round((val - baht) * 100)
    if satang == 100:
        baht += 1
        satang = 0
    prefix = "ลบ" if amount < 0 else ""
    if satang == 0:
        return f"{prefix}{_int_to_thai(baht)}บาทถ้วน"
    return f"{prefix}{_int_to_thai(baht)}บาท{_int_to_thai(satang)}สตางค์"
