"""
Shared helpers and lookup caches for Registration System (System 10).
"""
from datetime import datetime
from typing import Any, Callable, Dict, List, Optional, Tuple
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


def parse_dmy_to_ymd_greg(raw: Optional[str]) -> Optional[int]:
    """
    Parse user date ('DD/MM/YY', 'DD/MM/YYYY', 'YYYY-MM-DD', 'DDMMYY', 'YYYYMMDD')
    into Gregorian 2-digit YYMMDD integer (e.g. 260203 for 03/02/2026).
    """
    if not raw:
        return None
    t = raw.strip()
    if not t:
        return None
    if "-" in t and len(t) == 10:
        parts = t.split("-")
        if len(parts) == 3 and all(p.isdigit() for p in parts):
            yr, mo, dy = int(parts[0]), int(parts[1]), int(parts[2])
            if yr >= 2400:
                yr -= 543
            return (yr % 100) * 10000 + mo * 100 + dy
    if "/" in t:
        parts = t.split("/")
        if len(parts) == 3 and all(p.isdigit() for p in parts):
            dy, mo, yr = int(parts[0]), int(parts[1]), int(parts[2])
            if yr >= 2400:
                yr -= 543
            return (yr % 100) * 10000 + mo * 100 + dy
    digits = "".join(ch for ch in t if ch.isdigit())
    if len(digits) == 6:
        dy, mo, yr = int(digits[0:2]), int(digits[2:4]), int(digits[4:6])
        return yr * 10000 + mo * 100 + dy
    if len(digits) == 8:
        dy, mo, yr = int(digits[0:2]), int(digits[2:4]), int(digits[4:8])
        if yr >= 2400:
            yr -= 543
        return (yr % 100) * 10000 + mo * 100 + dy
    return None


def fmt_ymd(val: Any) -> str:
    """Format numeric YYMMDD (6 digits) to DD/MM/YY."""
    n = i(val)
    if n <= 0:
        return ""
    s6 = f"{n:06d}"
    return f"{s6[4:6]}/{s6[2:4]}/{s6[0:2]}"


def fmt_dmy6(val: Any) -> str:
    """Format numeric DDMMYY (e.g. BIKAM7.RVDAM7 = 270126 or 50226) to DD/MM/YY."""
    n = i(val)
    if n <= 0:
        return ""
    s6 = f"{n:06d}"
    return f"{s6[0:2]}/{s6[2:4]}/{s6[4:6]}"


def buddhist_ymd_now() -> Tuple[int, int]:
    """Return (YYMMDD_BE, HHMMSS) for PAYCDE.CDEUPD / CDEUPT."""
    now = datetime.now()
    be_yy = (now.year + 543) % 100
    return be_yy * 10000 + now.month * 100 + now.day, int(now.strftime("%H%M%S"))


def gregorian_ymd_today() -> int:
    """Return today's Gregorian 2-digit YYMMDD integer."""
    now = datetime.now()
    return (now.year % 100) * 10000 + now.month * 100 + now.day


def load_bikcde_map(db: Session, cid: str) -> Dict[str, Dict[str, str]]:
    """Load BIKCDE rows for FMTCDE='1' and CIDCDE=cid."""
    rows = db.execute(
        text("""
            SELECT TRIM("CNOCDE"), TRIM(COALESCE("TNMCDE", '')),
                   TRIM(COALESCE("ENMCDE", '')), TRIM(COALESCE("ABBCDE", ''))
            FROM iszdta."BIKCDE"
            WHERE TRIM(COALESCE("FMTCDE", '')) = '1'
              AND TRIM(COALESCE("CIDCDE", '')) = :cid
              AND "CNOCDE" IS NOT NULL
        """),
        {"cid": cid.strip()},
    ).fetchall()
    return {
        s(r[0]): {"tnm": s(r[1]), "enm": s(r[2]), "abb": s(r[3])}
        for r in rows
        if s(r[0])
    }


def load_product_map(db: Session) -> Dict[str, str]:
    """Load BIKPM1 product code -> Thai name."""
    rows = db.execute(
        text('SELECT TRIM("ITNPM1"), TRIM(COALESCE("TN1PM1", \'\')) FROM iszdta."BIKPM1"')
    ).fetchall()
    return {s(r[0]): s(r[1]) for r in rows if s(r[0])}


def load_customer_cache(db: Session) -> Callable[[str, str], Dict[str, str]]:
    """
    Build fast customer resolver checking BIKMAS (individual '1...'),
    BIKCM1 (corporate '2...' or fallback), and BIKSTY snapshot fallback.
    """
    mas_by_div: Dict[Tuple[str, str, int], Dict[str, str]] = {}
    mas_by_epn: Dict[Tuple[str, int], Dict[str, str]] = {}
    for r in db.execute(text("""
        SELECT TRIM(COALESCE("DIVMAS", '')), TRIM(COALESCE("ETYMAS", '')), "EPNMAS",
               TRIM(COALESCE("FNMMAS", '')), TRIM(COALESCE("LNMMAS", '')),
               TRIM(COALESCE("PHNMAS", '')), TRIM(COALESCE("AD1MAS", '')), TRIM(COALESCE("AD2MAS", ''))
        FROM iszdta."BIKMAS"
        WHERE "EPNMAS" IS NOT NULL
    """)).fetchall():
        epn = i(r[2])
        ety = s(r[1])
        div = s(r[0])
        info = {
            "name": f"{s(r[3])} {s(r[4])}".strip(),
            "phone": s(r[5]),
            "address": f"{s(r[6])} {s(r[7])}".strip(),
        }
        mas_by_div[(div, ety, epn)] = info
        if (ety, epn) not in mas_by_epn:
            mas_by_epn[(ety, epn)] = info

    cm1_map: Dict[str, Dict[str, str]] = {}
    for r in db.execute(text("""
        SELECT TRIM("CNOCM1"), TRIM(COALESCE("TNMCM1", '')),
               TRIM(COALESCE("TA1CM1", '')), TRIM(COALESCE("TA2CM1", ''))
        FROM iszdta."BIKCM1"
        WHERE "CNOCM1" IS NOT NULL
    """)).fetchall():
        cno = s(r[0])
        if cno:
            cm1_map[cno] = {
                "name": s(r[1]),
                "phone": "",
                "address": f"{s(r[2])} {s(r[3])}".strip(),
            }

    sty_map: Dict[str, str] = {}
    for r in db.execute(text("""
        SELECT TRIM("CNOSTY"), TRIM(COALESCE("TCUSTY", COALESCE("ECUSTY", '')))
        FROM iszdta."BIKSTY"
        WHERE "CNOSTY" IS NOT NULL AND TRIM("CNOSTY") != ''
    """)).fetchall():
        cno = s(r[0])
        if cno and s(r[1]) and cno not in sty_map:
            sty_map[cno] = s(r[1])

    def resolve(cno: str, brn: str = "") -> Dict[str, str]:
        code = s(cno)
        if not code:
            return {"name": "", "phone": "", "address": ""}
        if code[0] == "1" and len(code) > 1 and code[1:].isdigit():
            epn = int(code[1:])
            hit = mas_by_div.get((s(brn), "1", epn)) or mas_by_epn.get(("1", epn))
            if hit and hit.get("name"):
                return hit
        if code in cm1_map and cm1_map[code].get("name"):
            return cm1_map[code]
        if code in sty_map:
            return {"name": sty_map[code], "phone": "", "address": ""}
        return {"name": "", "phone": "", "address": ""}

    return resolve


def load_salesman_map(db: Session) -> Dict[str, str]:
    """Load PAYMAS salesman full name keyed by (MASCMP, MASEPN) and fallback MASEPN."""
    pe_map = load_bikcde_map(db, "PE")
    res: Dict[str, str] = {}
    for r in db.execute(text("""
        SELECT TRIM(COALESCE("MASCMP", '')), "MASEPN",
               TRIM(COALESCE("MASPRE", '')), TRIM(COALESCE("MASFNM", '')), TRIM(COALESCE("MASLNM", ''))
        FROM iszdta."PAYMAS"
        WHERE "MASEPN" IS NOT NULL
    """)).fetchall():
        epn = i(r[1])
        pre = pe_map.get(s(r[2]), {}).get("tnm", "")
        full = " ".join(p for p in (pre, s(r[3]), s(r[4])) if p).strip()
        if full:
            res[f"{s(r[0])}:{epn}"] = full
            if f":{epn}" not in res:
                res[f":{epn}"] = full
    return res


def get_registration_options(db: Session) -> Dict[str, Any]:
    """Load companies, branches, and provinces from BIKCDE."""
    cm_map = load_bikcde_map(db, "CM")
    bn_map = load_bikcde_map(db, "BN")
    ac_map = load_bikcde_map(db, "AC")

    companies = [{"code": k, "name": v["tnm"]} for k, v in sorted(cm_map.items())]
    branches: List[Dict[str, str]] = []
    for fc, v in sorted(bn_map.items()):
        if len(fc) >= 4:
            branches.append({"company_code": fc[:2], "code": fc[2:4], "name": v["tnm"]})
        else:
            branches.append({"company_code": "", "code": fc, "name": v["tnm"]})
    provinces = [{"code": k, "name": v["tnm"]} for k, v in sorted(ac_map.items())]
    return {
        "companies": companies,
        "branches": branches,
        "provinces": provinces,
    }
