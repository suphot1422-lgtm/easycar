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
            try:
                datetime(yr, mo, dy)
            except ValueError:
                return None
            return (yr % 100) * 10000 + mo * 100 + dy
    if "/" in t:
        parts = t.split("/")
        if len(parts) == 3 and all(p.isdigit() for p in parts):
            dy, mo, yr = int(parts[0]), int(parts[1]), int(parts[2])
            if yr >= 2400:
                yr -= 543
            yr_full = yr if yr >= 100 else (2000 + yr if yr < 80 else 1900 + yr)
            try:
                datetime(yr_full, mo, dy)
            except ValueError:
                return None
            return (yr % 100) * 10000 + mo * 100 + dy
    digits = "".join(ch for ch in t if ch.isdigit())
    if len(digits) == 6:
        dy, mo, yr = int(digits[0:2]), int(digits[2:4]), int(digits[4:6])
        yr_full = 2000 + yr if yr < 80 else 1900 + yr
        try:
            datetime(yr_full, mo, dy)
        except ValueError:
            return None
        return yr * 10000 + mo * 100 + dy
    if len(digits) == 8:
        dy, mo, yr = int(digits[0:2]), int(digits[2:4]), int(digits[4:8])
        if yr >= 2400:
            yr -= 543
        try:
            datetime(yr, mo, dy)
        except ValueError:
            return None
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


def load_customer_cache(db: Session) -> Callable[..., Dict[str, str]]:
    """
    Build fast customer resolver checking BIKMAS (individual '1...'),
    BIKCM1 (corporate '2...' or fallback), and BIKSTY snapshot fallback.
    Matches (CMPMAS, DIVMAS, ETYMAS, EPNMAS) -> (DIVMAS, ETYMAS, EPNMAS) -> (ETYMAS, EPNMAS),
    and includes name_with_prefix using PREMAS + BIKCDE 'PE'.
    """
    pe_map = load_bikcde_map(db, "PE")
    mas_by_cmp: Dict[Tuple[str, str, str, int], Dict[str, str]] = {}
    mas_by_div: Dict[Tuple[str, str, int], Dict[str, str]] = {}
    mas_by_epn: Dict[Tuple[str, int], Dict[str, str]] = {}
    for r in db.execute(text("""
        SELECT TRIM(COALESCE("CMPMAS", '')), TRIM(COALESCE("DIVMAS", '')),
               TRIM(COALESCE("ETYMAS", '')), "EPNMAS",
               TRIM(COALESCE("PREMAS", '')), TRIM(COALESCE("FNMMAS", '')), TRIM(COALESCE("LNMMAS", '')),
               TRIM(COALESCE("PHNMAS", '')), TRIM(COALESCE("AD1MAS", '')), TRIM(COALESCE("AD2MAS", ''))
        FROM iszdta."BIKMAS"
        WHERE "EPNMAS" IS NOT NULL
    """)).fetchall():
        cmp_m, div, ety, epn = s(r[0]), s(r[1]), s(r[2]), i(r[3])
        pre_txt = pe_map.get(s(r[4]), {}).get("tnm", "")
        base_name = f"{s(r[5])} {s(r[6])}".strip()
        full_name = f"{pre_txt}{base_name}".strip() if pre_txt else base_name
        info = {
            "name": base_name,
            "name_with_prefix": full_name,
            "phone": s(r[7]),
            "address": f"{s(r[8])} {s(r[9])}".strip(),
        }
        mas_by_cmp[(cmp_m, div, ety, epn)] = info
        if (div, ety, epn) not in mas_by_div:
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
            nm = s(r[1])
            cm1_map[cno] = {
                "name": nm,
                "name_with_prefix": nm,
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

    def resolve(cno: str, brn: str = "", cmp: str = "") -> Dict[str, str]:
        code = s(cno)
        if not code:
            return {"name": "", "name_with_prefix": "", "phone": "", "address": ""}
        if code[0] == "1" and len(code) > 1 and code[1:].isdigit():
            epn = int(code[1:])
            hit = (
                (mas_by_cmp.get((s(cmp), s(brn), "1", epn)) if s(cmp) else None)
                or mas_by_div.get((s(brn), "1", epn))
                or mas_by_epn.get(("1", epn))
            )
            if hit and hit.get("name"):
                return hit
        if code in cm1_map and cm1_map[code].get("name"):
            return cm1_map[code]
        if code in sty_map:
            return {"name": sty_map[code], "name_with_prefix": sty_map[code], "phone": "", "address": ""}
        return {"name": "", "name_with_prefix": "", "phone": "", "address": ""}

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
    """Load companies, branches, provinces, departments, and banks from BIKCDE."""
    cm_map = load_bikcde_map(db, "CM")
    bn_map = load_bikcde_map(db, "BN")
    ac_map = load_bikcde_map(db, "AC")
    dp_map = load_bikcde_map(db, "DP")
    bk_map = load_bikcde_map(db, "BK")

    companies = [{"code": k, "name": v["tnm"]} for k, v in sorted(cm_map.items())]
    branches: List[Dict[str, str]] = []
    for fc, v in sorted(bn_map.items()):
        if len(fc) >= 4:
            branches.append({"company_code": fc[:2], "code": fc[2:4], "name": v["tnm"]})
        else:
            branches.append({"company_code": "", "code": fc, "name": v["tnm"]})
    provinces = [{"code": k, "name": v["tnm"]} for k, v in sorted(ac_map.items()) if v["tnm"]]
    departments = [{"code": k, "name": v["tnm"]} for k, v in sorted(dp_map.items()) if v["tnm"]]
    banks = [{"code": k, "name": v["tnm"]} for k, v in sorted(bk_map.items()) if v["tnm"]]
    return {
        "companies": companies,
        "branches": branches,
        "provinces": provinces,
        "departments": departments,
        "banks": banks,
    }


def parse_dmy_to_dmy6_int(raw: Optional[str]) -> int:
    """Parse DD/MM/YY (or YYYY-MM-DD) into integer DDMMYY for BIKAM7.RVDAM7."""
    ymd = parse_dmy_to_ymd_greg(raw)
    if not ymd or ymd <= 0:
        return 0
    s6 = f"{ymd:06d}"
    return int(f"{s6[4:6]}{s6[2:4]}{s6[0:2]}")


def split_gl_account(acct_code: str) -> Tuple[str, str, str, str]:
    """Split 6-7 char GL account code into (AGP, ASG, ATP, ARN)."""
    padded = acct_code.strip().ljust(7)
    return padded[0:1], padded[1:2], padded[2:4], padded[4:7]


def get_lock_date_ymd(db: Session, cno_da: str = "423") -> Tuple[Optional[int], str]:
    """Read lock date from BIKCDE ('1','DA', cno_da) VA1CDE (stored DDMMYY) -> (YYMMDD, 'DD/MM/YY')."""
    val = db.execute(
        text("""
            SELECT "VA1CDE" FROM iszdta."BIKCDE"
            WHERE TRIM(COALESCE("FMTCDE", '')) = '1'
              AND TRIM(COALESCE("CIDCDE", '')) = 'DA'
              AND TRIM(COALESCE("CNOCDE", '')) = :cno
            LIMIT 1
        """),
        {"cno": cno_da.strip()},
    ).scalar()
    n = i(val)
    if n <= 0:
        return None, ""
    s6 = f"{n:06d}"
    dd, mm, yy = s6[0:2], s6[2:4], s6[4:6]
    return int(f"{yy}{mm}{dd}"), f"{dd}/{mm}/{yy}"


def next_biknb1_doc_no(
    db: Session,
    yy: int,
    cmp_code: str,
    brn_code: str,
    dcd: str,
    month: int,
    commit_increment: bool = True,
) -> int:
    """
    Read (and optionally increment) monthly running number N01NB1..N12NB1 in iszdta."BIKNB1".
    """
    from fastapi import HTTPException

    if month < 1 or month > 12:
        raise HTTPException(status_code=400, detail="เดือนของวันที่เอกสารไม่ถูกต้อง")
    col_name = f"N{month:02d}NB1"
    row = db.execute(
        text(f"""
            SELECT "{col_name}" FROM iszdta."BIKNB1"
            WHERE "YARNB1" = :yy AND TRIM("CMPNB1") = :cmp
              AND TRIM("BRNNB1") = :brn AND TRIM("DCDNB1") = :dcd
            FOR UPDATE
        """),
        {"yy": yy, "cmp": cmp_code.strip(), "brn": brn_code.strip(), "dcd": dcd.strip()},
    ).fetchone()
    if not row:
        raise HTTPException(
            status_code=400,
            detail=f"ไม่พบข้อมูลคุมเลขที่เอกสารปี {yy} บริษัท {cmp_code} สาขา {brn_code} ประเภท {dcd}",
        )
    cur_val = i(row[0])
    next_val = cur_val + 1 if cur_val > 0 else month * 10000 + 1
    if commit_increment:
        db.execute(
            text(f"""
                UPDATE iszdta."BIKNB1"
                SET "{col_name}" = :nxt
                WHERE "YARNB1" = :yy AND TRIM("CMPNB1") = :cmp
                  AND TRIM("BRNNB1") = :brn AND TRIM("DCDNB1") = :dcd
            """),
            {"nxt": next_val, "yy": yy, "cmp": cmp_code.strip(), "brn": brn_code.strip(), "dcd": dcd.strip()},
        )
    return next_val


def insert_gl_line(
    db: Session,
    *,
    yar: int,
    cmp_code: str,
    brn_code: str,
    prd: int,
    dcd: str,
    dno: int,
    seq: int,
    ddt: int,
    pfx: str,
    acct_code: str,
    dcr: str,
    amt: float,
    nar: str,
    rvc: str = "",
    rcd: str = "",
    rno: str = "",
    rsq: int = 0,
    rdt: int = 0,
    chq: str = "",
    vat: str = "N",
    lnk: str = "N",
    usr: str = "ADMIN",
) -> None:
    """Insert identical GL line into BOTH iszdta.GSKGT1 and iszdta.GSKGMM."""
    agp, asg, atp, arn = split_gl_account(acct_code)
    now = datetime.now()
    udt = int(now.strftime("%d%m%y"))
    tim = int(now.strftime("%H%M%S"))
    payload = {
        "sts": "A", "yar": yar, "cmp": cmp_code[:2], "brn": brn_code[:2],
        "prd": prd, "dcd": dcd[:3], "dno": dno, "seq": seq, "bat": 0,
        "ddt": ddt, "nar": nar[:60], "rvc": rvc[:7], "rcd": rcd[:3],
        "rno": rno[:15], "rsq": rsq, "rdt": rdt, "pfx": pfx[:6],
        "agp": agp, "asg": asg, "atp": atp, "arn": arn,
        "dcr": dcr[:1], "amt": amt, "chq": chq[:12], "bno": 0,
        "vat": vat[:1], "lnk": lnk[:1], "usr": usr[:10], "udt": udt, "tim": tim,
    }
    db.execute(text("""
        INSERT INTO iszdta."GSKGT1" (
            "STSGT1","YARGT1","CMPGT1","BRNGT1","PRDGT1","DCDGT1","DNOGT1","SEQGT1",
            "BATGT1","DDTGT1","NARGT1","RVCGT1","RCDGT1","RNOGT1","RSQGT1","RDTGT1",
            "PFXGT1","AGPGT1","ASGGT1","ATPGT1","ARNGT1","DCRGT1","AMTGT1","CHQGT1",
            "BNOGT1","VATGT1","LNKGT1","USRGT1","UDTGT1","TIMGT1"
        ) VALUES (
            :sts,:yar,:cmp,:brn,:prd,:dcd,:dno,:seq,
            :bat,:ddt,:nar,:rvc,:rcd,:rno,:rsq,:rdt,
            :pfx,:agp,:asg,:atp,:arn,:dcr,:amt,:chq,
            :bno,:vat,:lnk,:usr,:udt,:tim
        )
    """), payload)
    db.execute(text("""
        INSERT INTO iszdta."GSKGMM" (
            "STSGMM","YARGMM","CMPGMM","BRNGMM","PRDGMM","DCDGMM","DNOGMM","SEQGMM",
            "BATGMM","DDTGMM","NARGMM","RVCGMM","RCDGMM","RNOGMM","RSQGMM","RDTGMM",
            "PFXGMM","AGPGMM","ASGGMM","ATPGMM","ARNGMM","DCRGMM","AMTGMM","CHQGMM",
            "BNOGMM","VATGMM","LNKGMM","USRGMM","UDTGMM","TIMGMM"
        ) VALUES (
            :sts,:yar,:cmp,:brn,:prd,:dcd,:dno,:seq,
            :bat,:ddt,:nar,:rvc,:rcd,:rno,:rsq,:rdt,
            :pfx,:agp,:asg,:atp,:arn,:dcr,:amt,:chq,
            :bno,:vat,:lnk,:usr,:udt,:tim
        )
    """), payload)


def load_gl_account_names(db: Session, cmp_code: str, codes: List[str]) -> Dict[str, str]:
    """Load Thai GL account names (TNMAC1, fallback ENMAC1) from iszdta.GSKAC1 for given codes."""
    clean_codes = sorted({c.strip().replace("-", "") for c in (codes or []) if c and c.strip()})
    if not clean_codes:
        return {}
    cmp_clean = s(cmp_code)
    rows = db.execute(
        text("""
            SELECT TRIM(COALESCE("CMPAC1", '')) AS cmp,
                   TRIM(COALESCE("AGPAC1", '')) || TRIM(COALESCE("ASGAC1", '')) ||
                   TRIM(COALESCE("ATPAC1", '')) || TRIM(COALESCE("ARNAC1", '')) AS code,
                   TRIM(COALESCE("TNMAC1", '')) AS tnm,
                   TRIM(COALESCE("ENMAC1", '')) AS enm,
                   TRIM(COALESCE("STSAC1", 'A')) AS sts
            FROM iszdta."GSKAC1"
            WHERE (TRIM(COALESCE("AGPAC1", '')) || TRIM(COALESCE("ASGAC1", '')) ||
                   TRIM(COALESCE("ATPAC1", '')) || TRIM(COALESCE("ARNAC1", ''))) = ANY(:codes)
            ORDER BY
                CASE WHEN TRIM(COALESCE("CMPAC1", '')) = :cmp THEN 0 ELSE 1 END,
                CASE WHEN TRIM(COALESCE("STSAC1", 'A')) != 'I' THEN 0 ELSE 1 END,
                TRIM(COALESCE("CMPAC1", '')) ASC
        """),
        {"codes": clean_codes, "cmp": cmp_clean},
    ).fetchall()
    result: Dict[str, str] = {}
    for r in rows:
        code = s(r[1])
        name = s(r[2]) or s(r[3])
        if code and name and code not in result:
            result[code] = name
    return result


def format_gl_acct_6(val: Any) -> str:
    """Format numeric VA1CDE (e.g. 28999 -> '028999') or string code to 6-char GL code."""
    if val is None:
        return ""
    raw = str(val).strip()
    if not raw:
        return ""
    try:
        n = int(float(raw))
        if n <= 0:
            return ""
        return f"{n:06d}"
    except (TypeError, ValueError):
        return raw[:6].zfill(6)


def load_bikcde_full_map(db: Session, cid: str) -> Dict[str, Dict[str, Any]]:
    """Load active/all BIKCDE rows including ABBCDE, VA1CDE, VA2CDE for FMTCDE='1'."""
    rows = db.execute(
        text("""
            SELECT TRIM("CNOCDE"), TRIM(COALESCE("STSCDE", '')),
                   TRIM(COALESCE("TNMCDE", '')), TRIM(COALESCE("ABBCDE", '')),
                   "VA1CDE", "VA2CDE"
            FROM iszdta."BIKCDE"
            WHERE TRIM(COALESCE("FMTCDE", '')) = '1'
              AND TRIM(COALESCE("CIDCDE", '')) = :cid
              AND "CNOCDE" IS NOT NULL
        """),
        {"cid": cid.strip()},
    ).fetchall()
    return {
        s(r[0]): {"sts": s(r[1]), "tnm": s(r[2]), "abb": s(r[3]), "va1": f(r[4]), "va2": f(r[5])}
        for r in rows
        if s(r[0])
    }



_THAI_DIGITS = ["", "หนึ่ง", "สอง", "สาม", "สี่", "ห้า", "หก", "เจ็ด", "แปด", "เก้า"]
_THAI_UNITS = ["", "สิบ", "ร้อย", "พัน", "หมื่น", "แสน", "ล้าน"]


def _int_to_thai_words(num: int) -> str:
    if num == 0:
        return "ศูนย์"
    if num >= 1_000_000:
        head = _int_to_thai_words(num // 1_000_000) + "ล้าน"
        tail = _int_to_thai_words(num % 1_000_000) if num % 1_000_000 else ""
        return head + tail
    parts: List[str] = []
    s_num = str(num)
    length = len(s_num)
    for idx, ch in enumerate(s_num):
        d = int(ch)
        pos = length - idx - 1
        if d == 0:
            continue
        if pos == 1 and d == 1:
            parts.append("สิบ")
        elif pos == 1 and d == 2:
            parts.append("ยี่สิบ")
        elif pos == 0 and d == 1 and length > 1:
            parts.append("เอ็ด")
        else:
            parts.append(_THAI_DIGITS[d] + _THAI_UNITS[pos])
    return "".join(parts)


def number_to_thai_baht(amount: float) -> str:
    """Convert numeric amount to Thai Baht text (equivalent to AS/400 AM0N1)."""
    val = round(abs(float(amount or 0.0)), 2)
    baht = int(val)
    satang = int(round((val - baht) * 100))
    prefix = "ลบ" if float(amount or 0.0) < 0 else ""
    if baht == 0 and satang == 0:
        return "ศูนย์บาทถ้วน"
    res = (_int_to_thai_words(baht) + "บาท") if baht > 0 else ""
    res += (_int_to_thai_words(satang) + "สตางค์") if satang > 0 else "ถ้วน"
    return prefix + res
