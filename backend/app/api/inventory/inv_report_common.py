"""Shared helpers for Inventory Reports (ICR210C-ICR270C) per AS/400 INVSRC."""
from datetime import date
from typing import Any, Dict, List, Optional, Tuple
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.utils.unit_conversion import effective_cvt, from_minor_qty, to_minor_qty


def format_as400_date(val: Optional[Any]) -> str:
    """Format AS/400 numeric date (YYMMDD or YYYYMMDD) to DD/MM/YY."""
    if not val or val == 0:
        return ""
    try:
        iv = int(float(val))
        if iv <= 0:
            return ""
        s = str(iv).zfill(6)
        if len(s) == 6:
            return f"{s[4:6]}/{s[2:4]}/{s[0:2]}"
        if len(s) == 8:
            return f"{s[6:8]}/{s[4:6]}/{s[2:4]}"
    except Exception:
        pass
    return ""


def parse_date_to_as400(val: Optional[Any]) -> Optional[int]:
    """Parse DD/MM/YY, YYYY-MM-DD, or YYMMDD int/str to AS/400 numeric YYMMDD."""
    if val is None:
        return None
    if isinstance(val, int):
        return val if val > 0 else None
    clean = str(val).strip()
    if not clean:
        return None
    sep = clean.replace("-", "/").replace(".", "/")
    parts = sep.split("/")
    if len(parts) == 3:
        if len(parts[0]) == 4 and parts[0].isdigit():
            yy = parts[0][-2:].zfill(2)
            mm = parts[1].zfill(2)
            dd = parts[2].zfill(2)
        else:
            dd = parts[0].zfill(2)
            mm = parts[1].zfill(2)
            yy = parts[2][-2:].zfill(2)
        if dd.isdigit() and mm.isdigit() and yy.isdigit():
            return int(f"{yy}{mm}{dd}")
    if clean.isdigit():
        if len(clean) == 6:
            return int(clean)
        if len(clean) == 8:
            return int(clean[2:])
    return None


def as400_yymmdd_to_date(val: Optional[Any]) -> Optional[date]:
    """Convert AS/400 YYMMDD int to Python date (returns None if invalid or 0)."""
    if not val:
        return None
    try:
        iv = int(float(val))
        if iv <= 0:
            return None
        s = str(iv).zfill(6)
        if len(s) == 8:
            yyyy, mm, dd = int(s[0:4]), int(s[4:6]), int(s[6:8])
        elif len(s) == 6:
            yy, mm, dd = int(s[0:2]), int(s[2:4]), int(s[4:6])
            yyyy = (1900 + yy) if yy >= 50 else (2000 + yy)
        else:
            return None
        return date(yyyy, mm, dd)
    except Exception:
        return None


def parse_mmyy(mmyy_str: Optional[str]) -> Tuple[Optional[int], Optional[int]]:
    """Parse '01/26', '0126', or '2026-01' into (mm, yy)."""
    if not mmyy_str:
        return None, None
    s = str(mmyy_str).strip()
    if not s:
        return None, None
    if "-" in s and len(s.split("-")[0]) == 4:
        p = s.split("-")
        if len(p) >= 2 and p[0].isdigit() and p[1].isdigit():
            mm, yy = int(p[1]), int(p[0][-2:])
            return (mm, yy) if 1 <= mm <= 12 else (None, None)
    if "/" in s:
        p = s.split("/")
        if len(p) == 2 and p[0].isdigit() and p[1].isdigit():
            mm, yy = int(p[0]), int(p[1][-2:])
            return (mm, yy) if 1 <= mm <= 12 else (None, None)
    digits = "".join(ch for ch in s if ch.isdigit())
    if len(digits) == 4:
        mm, yy = int(digits[:2]), int(digits[2:])
        return (mm, yy) if 1 <= mm <= 12 else (None, None)
    return None, None


def mmyy_date_bounds(mm: int, yy: int) -> Tuple[int, int]:
    base = yy * 10000 + mm * 100
    return base + 1, base + 31


def ebcdic_sort_key(code: str) -> tuple:
    c = (code or "").strip()
    return (1 if c[:1].isdigit() else 0, c)


def norm_pair_qty(q1: Any, q2: Any, cvt: Any) -> Tuple[int, int]:
    factor = effective_cvt(cvt)
    iq1 = int(round(float(q1 or 0)))
    iq2 = int(round(float(q2 or 0)))
    if factor <= 1:
        return iq1, iq2
    return from_minor_qty(to_minor_qty(iq1, iq2, factor), factor, allow_negative=True)


def calc_unit_costs(q1: int, q2: int, total_cost: float, cvt: Any) -> Tuple[float, float]:
    factor = effective_cvt(cvt)
    wqty = to_minor_qty(q1, q2, factor)
    if wqty == 0:
        return 0.0, 0.0
    wuct = float(total_cost or 0.0) / wqty
    uc2 = round(wuct, 3)
    uc1 = round(wuct * factor, 2)
    return uc1, uc2


def load_inv_lookups(db: Session) -> Dict[str, Any]:
    """Load CM, BN, WH, IC, MV, DC, PE from iszdta.BIKCDE."""
    rows = db.execute(text("""
        SELECT TRIM("CIDCDE") AS cid,
               TRIM("CNOCDE") AS cno,
               COALESCE(TRIM("TNMCDE"), '') AS tnm,
               COALESCE(TRIM("ENMCDE"), '') AS enm
        FROM iszdta."BIKCDE"
        WHERE ("STSCDE" IS NULL OR TRIM("STSCDE") != 'I')
          AND "CNOCDE" IS NOT NULL
          AND TRIM("CNOCDE") != ''
          AND TRIM("CIDCDE") IN ('CM', 'BN', 'WH', 'IC', 'MV', 'DC', 'PE')
    """)).mappings().fetchall()

    companies: List[Dict[str, str]] = []
    branches: List[Dict[str, str]] = []
    warehouses: List[Dict[str, str]] = []
    maps: Dict[str, Dict[str, Dict[str, str]]] = {"IC": {}, "MV": {}, "DC": {}, "PE": {}, "WH": {}, "CM": {}}

    for r in rows:
        cid, cno, tnm, enm = r["cid"] or "", r["cno"] or "", r["tnm"] or "", r["enm"] or ""
        enm_eff = enm or tnm or cno
        tnm_eff = tnm or cno
        if cid == "CM":
            companies.append({"code": cno, "name": tnm_eff, "name_en": enm_eff})
            maps["CM"][cno] = {"th": tnm_eff, "en": enm_eff}
        elif cid == "BN":
            if len(cno) == 4:
                branches.append({"company_code": cno[:2], "code": cno[2:4], "name": tnm_eff, "name_en": enm_eff})
            else:
                branches.append({"company_code": "", "code": cno, "name": tnm_eff, "name_en": enm_eff})
        elif cid == "WH":
            warehouses.append({"code": cno, "name": tnm_eff, "name_en": enm_eff})
            maps["WH"][cno] = {"th": tnm_eff, "en": enm_eff}
        elif cid in maps:
            maps[cid][cno] = {"th": tnm_eff, "en": enm_eff}

    companies.sort(key=lambda x: ebcdic_sort_key(x["code"]))
    branches.sort(key=lambda x: (x["company_code"], ebcdic_sort_key(x["code"])))
    warehouses.sort(key=lambda x: ebcdic_sort_key(x["code"]))
    return {"companies": companies, "branches": branches, "warehouses": warehouses, "maps": maps}
