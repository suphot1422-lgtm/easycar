"""
Shared helpers & lookup caches for Car Sales Reports (CRR200C–CRR330C).
"""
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


def parse_dmy_to_ymd(raw: Optional[str]) -> Optional[int]:
    """
    Convert user date input ('DD/MM/YY', 'DD/MM/YYYY', 'DDMMYY', or 'YYYY-MM-DD')
    into AS/400 numeric YYMMDD (Buddhist Era 2-digit year, e.g. 690512).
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
            if yr < 2400:
                yr += 543
            return (yr % 100) * 10000 + mo * 100 + dy
    if "/" in t:
        parts = t.split("/")
        if len(parts) == 3 and all(p.isdigit() for p in parts):
            dy, mo, yr = int(parts[0]), int(parts[1]), int(parts[2])
            if yr >= 1900 and yr < 2400:
                yr += 543
            return (yr % 100) * 10000 + mo * 100 + dy
    digits = "".join(ch for ch in t if ch.isdigit())
    if len(digits) == 6:
        dy, mo, yr = int(digits[0:2]), int(digits[2:4]), int(digits[4:6])
        return yr * 10000 + mo * 100 + dy
    if len(digits) == 8:
        dy, mo, yr = int(digits[0:2]), int(digits[2:4]), int(digits[4:8])
        if yr < 2400:
            yr += 543
        return (yr % 100) * 10000 + mo * 100 + dy
    return None


def fmt_ymd(val: Any) -> str:
    """Format AS/400 numeric YYMMDD (6 digits) to DD/MM/YY."""
    n = i(val)
    if n <= 0:
        return ""
    s6 = f"{n:06d}"
    return f"{s6[4:6]}/{s6[2:4]}/{s6[0:2]}"


def get_car_report_options(db: Session) -> Dict[str, Any]:
    """Load standard BIKCDE dropdown options for Car Sales Reports."""
    def _q(cid: str) -> List[Tuple[str, str, str]]:
        rows = db.execute(
            text("""
                SELECT TRIM("CNOCDE"), TRIM(COALESCE("TNMCDE", '')), TRIM(COALESCE("ABBCDE", ''))
                FROM iszdta."BIKCDE"
                WHERE TRIM("FMTCDE") = '1' AND TRIM("CIDCDE") = :cid
                ORDER BY TRIM("CNOCDE")
            """),
            {"cid": cid},
        ).fetchall()
        return [(s(r[0]), s(r[1]), s(r[2])) for r in rows]

    companies = [{"code": c, "name": n} for c, n, _ in _q("CM")]
    branches = []
    for fc, n, _ in _q("BN"):
        if len(fc) >= 4:
            branches.append({"company_code": fc[:2], "code": fc[2:4], "name": n})
        elif fc:
            branches.append({"company_code": "", "code": fc, "name": n})
    departments = [{"code": c, "name": n} for c, n, _ in _q("DP")]
    receive_types = [{"code": c, "name": n, "abbr": a} for c, n, a in _q("TR")]
    return {
        "companies": companies,
        "branches": branches,
        "departments": departments,
        "receive_types": receive_types,
    }


class CarLookupCache:
    """In-memory lookup cache loaded once per report request to avoid N+1 queries."""

    def __init__(self, db: Session):
        self.cde: Dict[Tuple[str, str], Tuple[str, str, str]] = {}
        for r in db.execute(
            text("""
                SELECT TRIM("CIDCDE"), TRIM("CNOCDE"),
                       TRIM(COALESCE("TNMCDE", '')),
                       TRIM(COALESCE("ENMCDE", '')),
                       TRIM(COALESCE("ABBCDE", ''))
                FROM iszdta."BIKCDE"
                WHERE TRIM("FMTCDE") = '1'
                  AND TRIM("CIDCDE") IN ('CM','BN','DP','DC','IC','PE','TR','RP')
            """)
        ).fetchall():
            self.cde[(s(r[0]), s(r[1]))] = (s(r[2]), s(r[3]), s(r[4]))

        self.mas: Dict[Tuple[str, str, int], Tuple[str, str, str, str]] = {}
        for r in db.execute(
            text("""
                SELECT TRIM(COALESCE("CMPMAS",'')), TRIM(COALESCE("DIVMAS",'')),
                       COALESCE("EPNMAS", 0), TRIM(COALESCE("PREMAS",'')),
                       TRIM(COALESCE("FNMMAS",'')), TRIM(COALESCE("LNMMAS",'')),
                       TRIM(COALESCE("PHNMAS",''))
                FROM iszdta."BIKMAS"
            """)
        ).fetchall():
            self.mas[(s(r[0]), s(r[1]), i(r[2]))] = (s(r[3]), s(r[4]), s(r[5]), s(r[6]))

        self.cm1: Dict[str, str] = {}
        for r in db.execute(
            text('SELECT TRIM("CNOCM1"), TRIM(COALESCE("TNMCM1", COALESCE("ENMCM1", \'\'))) FROM iszdta."BIKCM1"')
        ).fetchall():
            self.cm1[s(r[0])] = s(r[1])

        self.eci: Dict[Tuple[str, str, int], str] = {}
        for r in db.execute(
            text("""
                SELECT TRIM(COALESCE("CMPECI",'')), TRIM(COALESCE("DIVECI",'')),
                       COALESCE("EPNECI", 0), TRIM(COALESCE("CDNECI",''))
                FROM iszdta."BIKECI"
                WHERE TRIM(COALESCE("CDCECI",'')) = '001'
            """)
        ).fetchall():
            self.eci[(s(r[0]), s(r[1]), i(r[2]))] = s(r[3])

        self.pm1: Dict[str, str] = {}
        for r in db.execute(
            text('SELECT TRIM("ITNPM1"), TRIM(COALESCE("TN1PM1", COALESCE("EN1PM1", \'\'))) FROM iszdta."BIKPM1"')
        ).fetchall():
            self.pm1[s(r[0])] = s(r[1])

        self.paymas: Dict[int, str] = {}
        for r in db.execute(
            text("""
                SELECT COALESCE("MASEPN", 0), TRIM(COALESCE("MASPRE",'')),
                       TRIM(COALESCE("MASFNM",'')), TRIM(COALESCE("MASLNM",''))
                FROM iszdta."PAYMAS"
            """)
        ).fetchall():
            pre = self.cde_name("PE", s(r[1]))
            self.paymas[i(r[0])] = " ".join(p for p in [pre, s(r[2]), s(r[3])] if p)

    def cde_name(self, cid: str, code: str) -> str:
        return self.cde.get((cid, code.strip()), ("", "", ""))[0]

    def cde_abbr(self, cid: str, code: str) -> str:
        return self.cde.get((cid, code.strip()), ("", "", ""))[2]

    def company_name(self, cmp_code: str) -> str:
        return self.cde_name("CM", cmp_code)

    def branch_name(self, cmp_code: str, brn_code: str) -> str:
        return self.cde_name("BN", f"{cmp_code}{brn_code}")

    def product_name(self, prd: str) -> str:
        return self.pm1.get(prd.strip(), "")

    def salesman_name(self, smn: Any) -> str:
        n = i(smn)
        return self.paymas.get(n, "") if n > 0 else ""

    def customer_info(self, cmp_code: str, brn_code: str, cno: str) -> Tuple[str, str, str]:
        """Return (name, phone, id_card) per AS/400 CNO rule (1=BIKMAS, 2=BIKCM1)."""
        c = cno.strip()
        if not c:
            return ("", "", "")
        if c.startswith("1"):
            epn = i(c[1:7])
            rec = self.mas.get((cmp_code, brn_code, epn)) or self.mas.get(("99", brn_code, epn))
            if rec:
                pre = self.cde_name("PE", rec[0])
                name = " ".join(p for p in [pre, rec[1], rec[2]] if p)
                id_no = self.eci.get((cmp_code, brn_code, epn)) or self.eci.get(("99", brn_code, epn), "")
                return (name, rec[3], id_no)
        return (self.cm1.get(c, ""), "", "")


def sql_doc6(col_expr: str) -> str:
    """Return SQL expression formatting numeric doc column as 6-digit padded text."""
    return f"LPAD(CAST(COALESCE({col_expr}, 0) AS TEXT), 6, '0')"


def sql_cust_search(cmp_expr: str, brn_expr: str, cno_expr: str, p: str = "q_like") -> List[str]:
    """SQL predicates matching customer code or Thai/Eng name (BIKMAS if CNO='1*', else BIKCM1)."""
    cno_t = f"TRIM(COALESCE({cno_expr}, ''))"
    cmp_t = f"TRIM(COALESCE({cmp_expr}, ''))"
    brn_t = f"TRIM(COALESCE({brn_expr}, ''))"
    return [
        f"LOWER({cno_t}) LIKE :{p}",
        f"""({cno_t} LIKE '1%' AND EXISTS (
            SELECT 1 FROM iszdta."BIKMAS" ms
            WHERE TRIM(COALESCE(ms."CMPMAS",'')) IN ({cmp_t}, '99')
              AND TRIM(COALESCE(ms."DIVMAS",'')) = {brn_t}
              AND COALESCE(ms."EPNMAS", 0) = CASE WHEN SUBSTRING({cno_t}, 2, 6) ~ '^[0-9]+$' THEN CAST(SUBSTRING({cno_t}, 2, 6) AS INTEGER) ELSE -1 END
              AND LOWER(TRIM(COALESCE(ms."FNMMAS",'')) || ' ' || TRIM(COALESCE(ms."LNMMAS",''))) LIKE :{p}
        ))""",
        f"""({cno_t} NOT LIKE '1%' AND EXISTS (
            SELECT 1 FROM iszdta."BIKCM1" cm
            WHERE TRIM(COALESCE(cm."CNOCM1",'')) = {cno_t}
              AND LOWER(TRIM(COALESCE(cm."TNMCM1",'')) || ' ' || TRIM(COALESCE(cm."ENMCM1",''))) LIKE :{p}
        ))""",
    ]


def sql_salesman_search(smn_expr: str, p: str = "q_like") -> List[str]:
    """SQL predicates matching salesman code or name in PAYMAS."""
    return [
        f"LOWER(CAST(COALESCE({smn_expr}, 0) AS TEXT)) LIKE :{p}",
        f"""EXISTS (
            SELECT 1 FROM iszdta."PAYMAS" pm
            WHERE COALESCE(pm."MASEPN", 0) = COALESCE({smn_expr}, 0)
              AND LOWER(TRIM(COALESCE(pm."MASFNM",'')) || ' ' || TRIM(COALESCE(pm."MASLNM",''))) LIKE :{p}
        )""",
    ]


def sql_tr_name_search(typ_expr: str, p: str = "q_like") -> str:
    """SQL predicate matching BIKCDE TR receive type name."""
    return (
        f"EXISTS (SELECT 1 FROM iszdta.\"BIKCDE\" tr "
        f"WHERE TRIM(tr.\"FMTCDE\")='1' AND TRIM(tr.\"CIDCDE\")='TR' "
        f"AND TRIM(tr.\"CNOCDE\")=TRIM(COALESCE({typ_expr},'')) "
        f"AND LOWER(TRIM(COALESCE(tr.\"TNMCDE\",''))) LIKE :{p})"
    )


def apply_sql_search(where: List[str], params: Dict[str, Any], search: Optional[str], preds: List[str], p: str = "q_like") -> None:
    """Append OR-combined search predicates into SQL WHERE before LIMIT."""
    q_low = s(search).lower()
    if q_low and preds:
        params[p] = f"%{q_low}%"
        where.append("(" + " OR ".join(preds) + ")")
