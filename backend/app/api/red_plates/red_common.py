"""
Shared helpers, BIKNB1 monthly numbering, dual GL posting, lock-date checks,
and master/code lookup caches for Red Plates Management (System 11).
"""
from datetime import datetime
from typing import Any, Callable, Dict, List, Optional, Tuple
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.api.gl.gl_common import build_account_search_condition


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


def ddmmyy_to_yymmdd(raw: Optional[Any]) -> Optional[int]:
    """
    Convert user/numeric DDMMYY ('DD/MM/YY', 'DD/MM/YYYY', 'YYYY-MM-DD', 'DDMMYY', or int 31126)
    into numeric Gregorian 6-digit YYMMDD integer (e.g. 260616).
    """
    if raw is None or raw == "" or raw == 0:
        return None
    if isinstance(raw, (int, float)):
        n = int(raw)
        if n <= 0:
            return None
        s6 = str(n).zfill(6)
        if len(s6) == 8:
            yr = int(s6[4:8])
            if yr >= 2400:
                yr -= 543
            return (yr % 100) * 10000 + int(s6[2:4]) * 100 + int(s6[0:2])
        dy, mo, yr = int(s6[0:2]), int(s6[2:4]), int(s6[4:6])
        return yr * 10000 + mo * 100 + dy

    t = str(raw).strip()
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
    if len(digits) in (5, 6):
        s6 = digits.zfill(6)
        dy, mo, yr = int(s6[0:2]), int(s6[2:4]), int(s6[4:6])
        return yr * 10000 + mo * 100 + dy
    if len(digits) == 8:
        dy, mo, yr = int(digits[0:2]), int(digits[2:4]), int(digits[4:8])
        if yr >= 2400:
            yr -= 543
        return (yr % 100) * 10000 + mo * 100 + dy
    return None


def yymmdd_to_ddmmyy(val: Any) -> str:
    """Format numeric YYMMDD (5-6 digits, zero-padded to 6) to 'DD/MM/YY'."""
    n = i(val)
    if n <= 0:
        return ""
    s6 = str(n).zfill(6)
    if len(s6) == 8:
        return f"{s6[6:8]}/{s6[4:6]}/{s6[2:4]}"
    return f"{s6[4:6]}/{s6[2:4]}/{s6[0:2]}"


def ddmmyy_num_to_str(val: Any) -> str:
    """Format numeric DDMMYY (5-6 digits, zero-padded to 6) to 'DD/MM/YY'."""
    n = i(val)
    if n <= 0:
        return ""
    s6 = str(n).zfill(6)
    return f"{s6[0:2]}/{s6[2:4]}/{s6[4:6]}"


def gregorian_ymd_today() -> int:
    """Return today's Gregorian 2-digit YYMMDD integer."""
    now = datetime.now()
    return (now.year % 100) * 10000 + now.month * 100 + now.day


def validate_yymmdd(ymd: Optional[int]) -> bool:
    if not ymd or ymd <= 0:
        return False
    s6 = str(ymd).zfill(6)
    yy, mm, dd = int(s6[0:2]), int(s6[2:4]), int(s6[4:6])
    try:
        datetime(2000 + yy, mm, dd)
        return True
    except ValueError:
        return False


def get_lock_date_ymd(db: Session, dcd: str = "423") -> Tuple[Optional[int], str]:
    """Read lock date from BIKCDE ('1', 'DA', dcd) VA1CDE (DDMMYY) -> (YYMMDD, 'DD/MM/YY')."""
    val = db.execute(
        text("""
            SELECT "VA1CDE" FROM iszdta."BIKCDE"
            WHERE TRIM(COALESCE("FMTCDE", '')) = '1'
              AND TRIM(COALESCE("CIDCDE", '')) = 'DA'
              AND TRIM(COALESCE("CNOCDE", '')) = :cno
            LIMIT 1
        """),
        {"cno": dcd.strip()},
    ).scalar()
    n = i(val)
    if n <= 0:
        return None, ""
    s6 = str(n).zfill(6)
    dd, mm, yy = s6[0:2], s6[2:4], s6[4:6]
    return int(f"{yy}{mm}{dd}"), f"{dd}/{mm}/{yy}"


def check_lock_date(
    db: Session,
    doc_ymd: int,
    dcd: str = "423",
    inclusive: bool = False,
) -> None:
    """Validate document date against BIKCDE('1','DA','421'/'423') closing lock date."""
    lock_ymd, lock_str = get_lock_date_ymd(db, dcd=dcd)
    if lock_ymd is None:
        return
    blocked = (doc_ymd <= lock_ymd) if inclusive else (doc_ymd < lock_ymd)
    if blocked:
        raise HTTPException(
            status_code=400,
            detail=f"วันที่เอกสารอยู่ในงวดที่ปิดการบันทึกแล้ว (วันที่ปิดงวด {lock_str})",
        )


def _fetch_biknb1_counter(
    db: Session,
    yy: int,
    cmp_code: str,
    brn_code: str,
    dcd: str,
    month: int,
    for_update: bool,
) -> int:
    if dcd.strip() not in ("421", "423", "424", "991", "120", "171", "172", "173", "175"):
        raise HTTPException(status_code=400, detail="ประเภทเลขที่เอกสารไม่ถูกต้อง")
    if month < 1 or month > 12:
        raise HTTPException(status_code=400, detail="เดือนของวันที่เอกสารไม่ถูกต้อง")
    col_name = f"N{month:02d}NB1"
    lock_sql = " FOR UPDATE" if for_update else ""
    row = db.execute(
        text(f"""
            SELECT "{col_name}" FROM iszdta."BIKNB1"
            WHERE "YARNB1" = :yy
              AND TRIM("CMPNB1") = :cmp
              AND TRIM("BRNNB1") = :brn
              AND TRIM("DCDNB1") = :dcd
            {lock_sql}
        """),
        {"yy": yy, "cmp": cmp_code.strip(), "brn": brn_code.strip(), "dcd": dcd.strip()},
    ).fetchone()
    if not row:
        raise HTTPException(
            status_code=400,
            detail=f"ไม่พบข้อมูลตั้งค่าเลขที่เอกสาร ปี {yy:02d} บริษัท {cmp_code} สาขา {brn_code}",
        )
    cur_val = i(row[0])
    base = month * 10000
    return (cur_val + 1) if cur_val >= base else (base + 1)


def peek_biknb1_doc_no(
    db: Session,
    yy: int,
    cmp_code: str,
    brn_code: str,
    dcd: str,
    month: int,
) -> int:
    """Preview next monthly document number from BIKNB1 without incrementing."""
    return _fetch_biknb1_counter(db, yy, cmp_code, brn_code, dcd, month, for_update=False)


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
    Allocate next monthly document number N01NB1..N12NB1 in iszdta."BIKNB1"
    using SELECT ... FOR UPDATE (never SELECT MAX + 1).
    """
    next_val = _fetch_biknb1_counter(db, yy, cmp_code, brn_code, dcd, month, for_update=True)
    if commit_increment:
        col_name = f"N{month:02d}NB1"
        db.execute(
            text(f"""
                UPDATE iszdta."BIKNB1"
                SET "{col_name}" = :nxt
                WHERE "YARNB1" = :yy
                  AND TRIM("CMPNB1") = :cmp
                  AND TRIM("BRNNB1") = :brn
                  AND TRIM("DCDNB1") = :dcd
            """),
            {"nxt": next_val, "yy": yy, "cmp": cmp_code.strip(), "brn": brn_code.strip(), "dcd": dcd.strip()},
        )
    return next_val


def split_gl_account(acct_code: str) -> Tuple[str, str, str, str]:
    """Split 6-7 char GL account code into (AGP, ASG, ATP, ARN)."""
    padded = (acct_code or "").strip().ljust(7)
    return padded[0:1], padded[1:2], padded[2:4], padded[4:7]


def insert_dual_gl(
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
    udt = int(now.strftime("%y%m%d"))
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


def void_dual_gl(
    db: Session,
    *,
    yar: int,
    cmp_code: str,
    brn_code: str,
    prd: int,
    dcd: str,
    dno: int,
) -> None:
    """Soft-void GL rows (STS='I') in BOTH GSKGT1 and GSKGMM."""
    params = {"yar": yar, "cmp": cmp_code.strip(), "brn": brn_code.strip(), "prd": prd, "dcd": dcd.strip(), "dno": dno}
    db.execute(text("""
        UPDATE iszdta."GSKGT1" SET "STSGT1" = 'I'
        WHERE "YARGT1" = :yar AND TRIM("CMPGT1") = :cmp AND TRIM("BRNGT1") = :brn
          AND "PRDGT1" = :prd AND TRIM("DCDGT1") = :dcd AND "DNOGT1" = :dno
    """), params)
    db.execute(text("""
        UPDATE iszdta."GSKGMM" SET "STSGMM" = 'I'
        WHERE "YARGMM" = :yar AND TRIM("CMPGMM") = :cmp AND TRIM("BRNGMM") = :brn
          AND "PRDGMM" = :prd AND TRIM("DCDGMM") = :dcd AND "DNOGMM" = :dno
    """), params)


def delete_dual_gl(
    db: Session,
    *,
    yar: int,
    cmp_code: str,
    brn_code: str,
    prd: int,
    dcd: str,
    dno: int,
) -> None:
    """Delete GL rows from BOTH GSKGT1 and GSKGMM (used during F5 edit rollback)."""
    params = {"yar": yar, "cmp": cmp_code.strip(), "brn": brn_code.strip(), "prd": prd, "dcd": dcd.strip(), "dno": dno}
    db.execute(text("""
        DELETE FROM iszdta."GSKGT1"
        WHERE "YARGT1" = :yar AND TRIM("CMPGT1") = :cmp AND TRIM("BRNGT1") = :brn
          AND "PRDGT1" = :prd AND TRIM("DCDGT1") = :dcd AND "DNOGT1" = :dno
    """), params)
    db.execute(text("""
        DELETE FROM iszdta."GSKGMM"
        WHERE "YARGMM" = :yar AND TRIM("CMPGMM") = :cmp AND TRIM("BRNGMM") = :brn
          AND "PRDGMM" = :prd AND TRIM("DCDGMM") = :dcd AND "DNOGMM" = :dno
    """), params)


def load_bikcde_map(
    db: Session, cid: str, include_inactive: bool = False
) -> Dict[str, Dict[str, Any]]:
    """Load BIKCDE rows for FMTCDE='1' and CIDCDE=cid (CM, BN, DP, AC, BK, PE, VA)."""
    active_sql = "" if include_inactive else " AND COALESCE(TRIM(\"STSCDE\"), '') != 'I'"
    rows = db.execute(
        text(f"""
            SELECT TRIM("CNOCDE"), TRIM(COALESCE("STSCDE", '')),
                   TRIM(COALESCE("TNMCDE", '')), TRIM(COALESCE("ENMCDE", '')),
                   TRIM(COALESCE("ABBCDE", '')), "VA1CDE", "VA2CDE"
            FROM iszdta."BIKCDE"
            WHERE TRIM(COALESCE("FMTCDE", '')) = '1'
              AND TRIM(COALESCE("CIDCDE", '')) = :cid
              AND "CNOCDE" IS NOT NULL
              {active_sql}
        """),
        {"cid": cid.strip()},
    ).fetchall()
    return {
        s(r[0]): {
            "sts": s(r[1]),
            "tnm": s(r[2]),
            "enm": s(r[3]),
            "abb": s(r[4]),
            "va1": f(r[5]),
            "va2": f(r[6]),
        }
        for r in rows
        if s(r[0])
    }


def get_red_plate_options(db: Session) -> Dict[str, Any]:
    """Load companies, branches, provinces, departments, and banks from BIKCDE."""
    cm_map = load_bikcde_map(db, "CM")
    bn_map = load_bikcde_map(db, "BN")
    ac_map = load_bikcde_map(db, "AC")
    dp_map = load_bikcde_map(db, "DP")
    bk_map = load_bikcde_map(db, "BK")

    companies = [{"code": k, "name": v["tnm"], "eng_name": v["enm"]} for k, v in sorted(cm_map.items())]
    branches: List[Dict[str, str]] = []
    for fc, v in sorted(bn_map.items()):
        if len(fc) >= 4:
            branches.append({
                "company_code": fc[:2],
                "code": fc[2:4],
                "name": v["tnm"],
                "eng_name": v["enm"],
            })
        else:
            branches.append({"company_code": "", "code": fc, "name": v["tnm"], "eng_name": v["enm"]})
    provinces = [{"code": k, "name": v["tnm"], "eng_name": v["enm"]} for k, v in sorted(ac_map.items())]
    departments = [{"code": k, "name": v["tnm"], "eng_name": v["enm"]} for k, v in sorted(dp_map.items())]
    banks = [{"code": k, "name": v["tnm"], "eng_name": v["enm"], "abb": v["abb"]} for k, v in sorted(bk_map.items())]
    return {
        "companies": companies,
        "branches": branches,
        "provinces": provinces,
        "departments": departments,
        "banks": banks,
    }


def lookup_gskac1(db: Session, cmp_code: str, acct_code: str) -> Optional[Dict[str, str]]:
    """Lookup single GL account in iszdta.GSKAC1 by (CMPAC1, AGP+ASG+ATP+ARN)."""
    agp, asg, atp, arn = split_gl_account(acct_code)
    row = db.execute(
        text("""
            SELECT TRIM(COALESCE("CMPAC1", '')),
                   TRIM(COALESCE("AGPAC1", '')) || TRIM(COALESCE("ASGAC1", '')) ||
                   TRIM(COALESCE("ATPAC1", '')) || TRIM(COALESCE("ARNAC1", '')),
                   TRIM(COALESCE("TNMAC1", '')),
                   TRIM(COALESCE("ENMAC1", '')),
                   TRIM(COALESCE("ACTAC1", ''))
            FROM iszdta."GSKAC1"
            WHERE TRIM(COALESCE("STSAC1", '')) != 'I'
              AND TRIM(COALESCE("CMPAC1", '')) = :cmp
              AND TRIM(COALESCE("AGPAC1", '')) = :agp
              AND TRIM(COALESCE("ASGAC1", '')) = :asg
              AND TRIM(COALESCE("ATPAC1", '')) = :atp
              AND TRIM(COALESCE("ARNAC1", '')) = :arn
            LIMIT 1
        """),
        {"cmp": cmp_code.strip(), "agp": agp.strip(), "asg": asg.strip(), "atp": atp.strip(), "arn": arn.strip()},
    ).fetchone()
    if not row:
        return None
    return {
        "company_code": s(row[0]),
        "acct_code": s(row[1]),
        "thai_name": s(row[2]),
        "eng_name": s(row[3]),
        "acct_type": s(row[4]),
    }


def search_gskac1(
    db: Session,
    cmp_code: Optional[str] = "99",
    q: Optional[str] = None,
    limit: int = 50,
) -> List[Dict[str, str]]:
    """Search GL accounts in iszdta.GSKAC1."""
    conds = ['TRIM(COALESCE("STSAC1", \'\')) != \'I\'']
    params: Dict[str, Any] = {"limit": limit}
    if cmp_code and cmp_code not in ("ALL", ""):
        conds.append('TRIM(COALESCE("CMPAC1", \'\')) = :cmp')
        params["cmp"] = cmp_code.strip()
    acc_cond = build_account_search_condition(q, params)
    if acc_cond:
        conds.append(acc_cond)
    rows = db.execute(
        text(f"""
            SELECT TRIM(COALESCE("AGPAC1", '')) || TRIM(COALESCE("ASGAC1", '')) ||
                   TRIM(COALESCE("ATPAC1", '')) || TRIM(COALESCE("ARNAC1", '')) AS acct_code,
                   TRIM(COALESCE("TNMAC1", '')) AS thai_name,
                   TRIM(COALESCE("ENMAC1", '')) AS eng_name,
                   TRIM(COALESCE("ACTAC1", '')) AS acct_type
            FROM iszdta."GSKAC1"
            WHERE {" AND ".join(conds)}
            ORDER BY 1 ASC
            LIMIT :limit
        """),
        params,
    ).mappings().fetchall()
    return [
        {
            "acct_code": s(r["acct_code"]),
            "thai_name": s(r["thai_name"]),
            "eng_name": s(r["eng_name"]),
            "acct_type": s(r["acct_type"]),
        }
        for r in rows
        if s(r["acct_code"])
    ]


def load_product_map(db: Session) -> Dict[str, str]:
    """Load BIKPM1 product code -> Thai name."""
    rows = db.execute(
        text('SELECT TRIM("ITNPM1"), TRIM(COALESCE("TN1PM1", \'\')) FROM iszdta."BIKPM1"')
    ).fetchall()
    return {s(r[0]): s(r[1]) for r in rows if s(r[0])}


def load_customer_cache(db: Session) -> Callable[[str, str], Dict[str, str]]:
    """
    Build fast customer resolver checking:
    - CNO[0]=='1': BIKMAS + BIKCDE('PE') + BIKECI('001' ID Card)
    - CNO[0]=='2' or fallback: BIKCM1 + BIKAM3('0000'/any tax ID) + BIKCMX
    - Fallback: BIKSTY snapshot
    """
    pe_map = load_bikcde_map(db, "PE")

    eci_map: Dict[Tuple[str, int], str] = {}
    for r in db.execute(text("""
        SELECT TRIM(COALESCE("ETYECI", '')), "EPNECI", TRIM(COALESCE("CDNECI", ''))
        FROM iszdta."BIKECI"
        WHERE TRIM(COALESCE("CDCECI", '')) = '001'
          AND "EPNECI" IS NOT NULL
    """)).fetchall():
        if s(r[2]) and (s(r[0]), i(r[1])) not in eci_map:
            eci_map[(s(r[0]), i(r[1]))] = s(r[2])

    mas_by_div: Dict[Tuple[str, str, int], Dict[str, str]] = {}
    mas_by_epn: Dict[Tuple[str, int], Dict[str, str]] = {}
    for r in db.execute(text("""
        SELECT TRIM(COALESCE("DIVMAS", '')), TRIM(COALESCE("ETYMAS", '')), "EPNMAS",
               TRIM(COALESCE("PREMAS", '')), TRIM(COALESCE("FNMMAS", '')), TRIM(COALESCE("LNMMAS", '')),
               TRIM(COALESCE("PHNMAS", '')), TRIM(COALESCE("AD1MAS", '')), TRIM(COALESCE("AD2MAS", '')),
               TRIM(COALESCE("DA1MAS", '')), TRIM(COALESCE("DA2MAS", '')), TRIM(COALESCE("DZPMAS", '')),
               TRIM(COALESCE("DTLMAS", ''))
        FROM iszdta."BIKMAS"
        WHERE "EPNMAS" IS NOT NULL
    """)).fetchall():
        epn = i(r[2])
        ety = s(r[1])
        div = s(r[0])
        pre = " ".join(pe_map.get(s(r[3]), {}).get("tnm", "").split())
        fnm = " ".join(s(r[4]).split())
        lnm = " ".join(s(r[5]).split())
        full_name = " ".join(p for p in (pre, fnm, lnm) if p)
        short_name = " ".join(p for p in (fnm, lnm) if p)
        da_street = " ".join(p for p in (s(r[9]), s(r[10])) if p)
        ad_street = " ".join(p for p in (s(r[7]), s(r[8])) if p)
        base_addr = da_street or ad_street
        dzp = s(r[11])
        addr = " ".join(p for p in (base_addr, dzp if dzp and dzp not in base_addr else "") if p)
        info = {
            "name": full_name or short_name,
            "short_name": short_name,
            "phone": s(r[12]) or s(r[6]),
            "address": " ".join(addr.split()),
            "id_card": eci_map.get((ety, epn), ""),
        }
        mas_by_div[(div, ety, epn)] = info
        if (ety, epn) not in mas_by_epn:
            mas_by_epn[(ety, epn)] = info

    am3_tax: Dict[str, str] = {}
    for r in db.execute(text("""
        SELECT TRIM("CNOAM3"), TRIM(COALESCE("ACCAM3", '')),
               TRIM(COALESCE("DTLAM3", '')), COALESCE("CRLAM3", 0)
        FROM iszdta."BIKAM3"
        WHERE "CNOAM3" IS NOT NULL
        ORDER BY (CASE WHEN TRIM(COALESCE("ACCAM3", '')) = '0000' THEN 0 ELSE 1 END) ASC
    """)).fetchall():
        cno = s(r[0])
        if cno and cno not in am3_tax:
            dtl = s(r[2])
            crl = i(r[3])
            if dtl or crl > 0:
                am3_tax[cno] = f"{dtl}{crl:09d}" if crl > 0 else dtl

    cmx_map: Dict[str, Dict[str, str]] = {}
    for r in db.execute(text("""
        SELECT TRIM("CNOCMX"), TRIM(COALESCE("TAXCMX", '')), TRIM(COALESCE("TELCMX", '')),
               TRIM(COALESCE("TA1CMX", '')), TRIM(COALESCE("TA2CMX", ''))
        FROM iszdta."BIKCMX"
        WHERE "CNOCMX" IS NOT NULL
    """)).fetchall():
        cno = s(r[0])
        if cno and cno not in cmx_map:
            cmx_map[cno] = {
                "tax_id": s(r[1]),
                "phone": s(r[2]),
                "address": f"{s(r[3])} {s(r[4])}".strip(),
            }

    cm1_map: Dict[str, Dict[str, str]] = {}
    for r in db.execute(text("""
        SELECT TRIM("CNOCM1"), TRIM(COALESCE("TNMCM1", '')),
               TRIM(COALESCE("TA1CM1", '')), TRIM(COALESCE("TA2CM1", ''))
        FROM iszdta."BIKCM1"
        WHERE "CNOCM1" IS NOT NULL
    """)).fetchall():
        cno = s(r[0])
        if cno:
            cmx = cmx_map.get(cno, {})
            tax_id = am3_tax.get(cno) or cmx.get("tax_id", "")
            addr = f"{s(r[2])} {s(r[3])}".strip() or cmx.get("address", "")
            cm1_map[cno] = {
                "name": s(r[1]),
                "short_name": s(r[1]),
                "phone": cmx.get("phone", ""),
                "address": addr,
                "id_card": tax_id,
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
            return {"name": "", "short_name": "", "phone": "", "address": "", "id_card": ""}
        if code[0] == "1" and len(code) > 1 and code[1:].isdigit():
            epn = int(code[1:])
            hit = mas_by_div.get((s(brn), "1", epn)) or mas_by_epn.get(("1", epn))
            if hit and hit.get("name"):
                return hit
        if code in cm1_map and cm1_map[code].get("name"):
            return cm1_map[code]
        if code in sty_map:
            return {"name": sty_map[code], "short_name": sty_map[code], "phone": "", "address": "", "id_card": ""}
        return {"name": "", "short_name": "", "phone": "", "address": "", "id_card": ""}

    return resolve


def resolve_customer(db: Session, cno: str, brn: str = "") -> Dict[str, str]:
    """Resolve a single customer code via BIKMAS/BIKCDE('PE')/BIKECI or BIKCM1/BIKAM3/BIKCMX."""
    code = s(cno)
    if not code:
        return {"name": "", "short_name": "", "phone": "", "address": "", "id_card": ""}
    if code[0] == "1" and len(code) > 1 and code[1:].isdigit():
        epn = int(code[1:])
        row = db.execute(text("""
            SELECT TRIM(COALESCE("PREMAS", '')), TRIM(COALESCE("FNMMAS", '')), TRIM(COALESCE("LNMMAS", '')),
                   TRIM(COALESCE("PHNMAS", '')), TRIM(COALESCE("AD1MAS", '')), TRIM(COALESCE("AD2MAS", '')),
                   TRIM(COALESCE("DA1MAS", '')), TRIM(COALESCE("DA2MAS", '')), TRIM(COALESCE("DZPMAS", '')),
                   TRIM(COALESCE("DTLMAS", ''))
            FROM iszdta."BIKMAS"
            WHERE "EPNMAS" = :epn AND TRIM(COALESCE("ETYMAS", '')) = '1'
            ORDER BY (CASE WHEN TRIM(COALESCE("DIVMAS", '')) = :brn THEN 0 ELSE 1 END) ASC
            LIMIT 1
        """), {"epn": epn, "brn": s(brn)}).fetchone()
        if row:
            pre_tnm = db.execute(text("""
                SELECT TRIM(COALESCE("TNMCDE", '')) FROM iszdta."BIKCDE"
                WHERE TRIM("FMTCDE")='1' AND TRIM("CIDCDE")='PE' AND TRIM("CNOCDE")=:pre LIMIT 1
            """), {"pre": s(row[0])}).scalar() or ""
            id_card = db.execute(text("""
                SELECT TRIM(COALESCE("CDNECI", '')) FROM iszdta."BIKECI"
                WHERE "EPNECI" = :epn AND TRIM(COALESCE("ETYECI", '')) = '1'
                  AND TRIM(COALESCE("CDCECI", '')) = '001' LIMIT 1
            """), {"epn": epn}).scalar() or ""
            pre_clean = " ".join(s(pre_tnm).split())
            fnm_clean = " ".join(s(row[1]).split())
            lnm_clean = " ".join(s(row[2]).split())
            short_nm = " ".join(p for p in (fnm_clean, lnm_clean) if p)
            full_nm = " ".join(p for p in (pre_clean, fnm_clean, lnm_clean) if p)
            da_street = " ".join(p for p in (s(row[6]), s(row[7])) if p)
            ad_street = " ".join(p for p in (s(row[4]), s(row[5])) if p)
            base_addr = da_street or ad_street
            dzp = s(row[8])
            addr = " ".join(p for p in (base_addr, dzp if dzp and dzp not in base_addr else "") if p)
            return {
                "name": full_nm or short_nm,
                "short_name": short_nm,
                "phone": s(row[9]) or s(row[3]),
                "address": " ".join(addr.split()),
                "id_card": s(id_card),
            }
    row = db.execute(text("""
        SELECT TRIM(COALESCE("TNMCM1", '')), TRIM(COALESCE("TA1CM1", '')), TRIM(COALESCE("TA2CM1", ''))
        FROM iszdta."BIKCM1" WHERE TRIM("CNOCM1") = :cno LIMIT 1
    """), {"cno": code}).fetchone()
    if row and s(row[0]):
        tax_row = db.execute(text("""
            SELECT TRIM(COALESCE("DTLAM3", '')), COALESCE("CRLAM3", 0)
            FROM iszdta."BIKAM3" WHERE TRIM("CNOAM3") = :cno
            ORDER BY (CASE WHEN TRIM(COALESCE("ACCAM3", ''))='0000' THEN 0 ELSE 1 END) ASC LIMIT 1
        """), {"cno": code}).fetchone()
        cmx = db.execute(text("""
            SELECT TRIM(COALESCE("TAXCMX", '')), TRIM(COALESCE("TELCMX", '')),
                   TRIM(COALESCE("TA1CMX", '')), TRIM(COALESCE("TA2CMX", ''))
            FROM iszdta."BIKCMX" WHERE TRIM("CNOCMX") = :cno LIMIT 1
        """), {"cno": code}).fetchone()
        tax_id = ""
        if tax_row and (s(tax_row[0]) or i(tax_row[1]) > 0):
            tax_id = f"{s(tax_row[0])}{i(tax_row[1]):09d}" if i(tax_row[1]) > 0 else s(tax_row[0])
        elif cmx and s(cmx[0]):
            tax_id = s(cmx[0])
        addr = f"{s(row[1])} {s(row[2])}".strip()
        if not addr and cmx:
            addr = f"{s(cmx[2])} {s(cmx[3])}".strip()
        return {
            "name": s(row[0]),
            "short_name": s(row[0]),
            "phone": s(cmx[1]) if cmx else "",
            "address": addr,
            "id_card": tax_id,
        }
    return {"name": "", "short_name": "", "phone": "", "address": "", "id_card": ""}


def load_salesman_map(db: Session) -> Dict[str, str]:
    """Load PAYMAS salesman full name keyed by '<MASCMP>:<MASEPN>' and fallback ':<MASEPN>'."""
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


def resolve_salesman(db: Session, cmp_code: str, smn_code: int) -> str:
    """Resolve a single salesman name from PAYMAS."""
    if not smn_code or smn_code <= 0:
        return ""
    row = db.execute(text("""
        SELECT TRIM(COALESCE("MASPRE", '')), TRIM(COALESCE("MASFNM", '')), TRIM(COALESCE("MASLNM", ''))
        FROM iszdta."PAYMAS"
        WHERE "MASEPN" = :epn
        ORDER BY (CASE WHEN TRIM(COALESCE("MASCMP", '')) = :cmp THEN 0 ELSE 1 END) ASC
        LIMIT 1
    """), {"epn": smn_code, "cmp": s(cmp_code)}).fetchone()
    if not row:
        return ""
    pre = db.execute(text("""
        SELECT TRIM(COALESCE("TNMCDE", '')) FROM iszdta."BIKCDE"
        WHERE TRIM("FMTCDE")='1' AND TRIM("CIDCDE")='PE' AND TRIM("CNOCDE")=:pre LIMIT 1
    """), {"pre": s(row[0])}).scalar() or ""
    return " ".join(p for p in (s(pre), s(row[1]), s(row[2])) if p).strip()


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


def thai_baht_text(amount: float) -> str:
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
