"""
PRM170 — Employee & Salesman Master Service (iszdta.PAYMAS, PAYECI, PAYEHM, PAYTAB, BIKCDE)
Mapped directly from IBM AS/400 PAYSRC/PRM170, PRM170S, PRM170C.
"""
from datetime import date, datetime
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.database import get_db

router = APIRouter(prefix="/api/v1/prm170", tags=["PRM170 — Employee & Salesman Master"])


# ─────────────────────────────────────────────────
# Date & Formatting Helpers (AS/400 YYYYMMDD BE & YYMMDD)
# ─────────────────────────────────────────────────
def _fmt_epn6(val: Any) -> str:
    try:
        n = int(float(val or 0))
    except (TypeError, ValueError):
        return ""
    if n <= 0:
        return ""
    s = str(n)
    return s.zfill(6) if len(s) < 6 else s[:7]


def _be_ymd_to_dmy(val: Any) -> str:
    """Convert 8-digit BE YYYYMMDD (e.g. 25270923) -> '23/09/2527'."""
    try:
        n = int(float(val or 0))
    except (TypeError, ValueError):
        return ""
    if n <= 0:
        return ""
    s = str(n).zfill(8)
    if len(s) != 8:
        return ""
    return f"{s[6:8]}/{s[4:6]}/{s[0:4]}"


def _dmy_to_be_ymd(val: Optional[str]) -> int:
    """Convert 'DD/MM/YYYY' (BE or CE) or 'YYYYMMDD' -> 8-digit BE YYYYMMDD."""
    if not val:
        return 0
    s = str(val).strip()
    if not s:
        return 0
    if "/" in s:
        parts = s.split("/")
        if len(parts) == 3:
            try:
                dd = int(parts[0])
                mm = int(parts[1])
                yy = int(parts[2])
                if yy < 100:
                    yy = 2500 + yy
                elif yy < 2400:
                    yy += 543
                return yy * 10000 + mm * 100 + dd
            except ValueError:
                return 0
    digits = "".join(ch for ch in s if ch.isdigit())
    if len(digits) == 8:
        v = int(digits)
        if v // 10000 < 2400:
            return (v // 10000 + 543) * 10000 + (v % 10000)
        return v
    return 0


def _yymmdd_to_dmy(val: Any) -> str:
    try:
        n = int(float(val or 0))
    except (TypeError, ValueError):
        return ""
    if n <= 0:
        return ""
    s = str(n).zfill(6)
    return f"{s[4:6]}/{s[2:4]}/{s[0:2]}"


def _dmy_to_yymmdd(val: Optional[str]) -> int:
    if not val:
        return 0
    s = str(val).strip()
    if "/" in s:
        parts = s.split("/")
        if len(parts) == 3:
            try:
                dd = int(parts[0])
                mm = int(parts[1])
                yy = int(parts[2]) % 100
                return yy * 10000 + mm * 100 + dd
            except ValueError:
                return 0
    digits = "".join(ch for ch in s if ch.isdigit())
    if len(digits) == 6:
        return int(digits)
    return 0


def _calc_age_ymd(be_ymd: int) -> Dict[str, int]:
    """Calculate years, months, days from 8-digit BE YYYYMMDD (CHKAGE)."""
    if not be_ymd or be_ymd < 24000101:
        return {"years": 0, "months": 0, "days": 0}
    try:
        y = (be_ymd // 10000) - 543
        m = (be_ymd // 100) % 100
        d = be_ymd % 100
        start = date(y, m, d)
        today = date.today()
        if start > today:
            return {"years": 0, "months": 0, "days": 0}
        years = today.year - start.year
        months = today.month - start.month
        days = today.day - start.day
        if days < 0:
            months -= 1
            prev_month_end = date(today.year, today.month, 1) - (date(2000, 1, 2) - date(2000, 1, 1))
            days += prev_month_end.day
        if months < 0:
            years -= 1
            months += 12
        return {"years": max(0, years), "months": max(0, months), "days": max(0, days)}
    except ValueError:
        return {"years": 0, "months": 0, "days": 0}


# ─────────────────────────────────────────────────
# Pydantic Schemas
# ─────────────────────────────────────────────────
class Prm170CodeItem(BaseModel):
    code: str
    name: str
    en_name: str = ""
    va1: float = 0.0
    va2: float = 0.0


class Prm170IdCardRow(BaseModel):
    card_code: str = Field(..., max_length=3)
    card_name: str = ""
    card_no: str = Field("", max_length=15)
    issue_date: str = ""
    expire_date: str = ""
    issue_place: str = Field("", max_length=40)
    status: str = Field("A", max_length=1)


class Prm170EmployeeSave(BaseModel):
    emp_no: Optional[int] = None
    status: str = Field("A", max_length=1)
    company_code: str = Field("99", max_length=2)
    div_code: str = Field("0", max_length=1)
    dept_code: str = Field("", max_length=3)
    sec_code: str = Field("", max_length=2)
    prefix_code: str = Field("1", max_length=1)
    first_name: str = Field(..., min_length=1, max_length=15)
    last_name: str = Field("", max_length=25)
    sex: str = Field("M", max_length=1)
    marital_status: str = Field("S", max_length=1)
    birth_date: str = ""
    nationality: str = Field("THA", max_length=3)
    race: str = Field("THA", max_length=3)
    religion: str = Field("001", max_length=3)
    address1: str = Field("", max_length=40)
    address2: str = Field("", max_length=40)
    zip_code: str = Field("", max_length=10)
    phone: str = Field("", max_length=20)
    time_card_no: int = 0
    # Tab 2: Employment & Banking (ACPACM)
    hire_type: str = Field("P", max_length=1)
    position_code: str = Field("", max_length=3)
    probation_months: int = 4
    hire_date: str = ""
    emp_type: str = Field("M", max_length=1)
    pay_type: int = 3
    office_or_factory: str = Field("O", max_length=1)
    emp_calc_class: str = Field("", max_length=1)
    pay_period_times: int = 1
    pay_method: str = Field("B", max_length=1)
    bank_code: str = Field("", max_length=3)
    bank_account: str = Field("", max_length=10)
    who_pays_tax: str = Field("E", max_length=1)
    work_status: str = Field("Y", max_length=1)
    resign_date: str = ""
    # Tab 3: Family & Tax Deduction (ACPFML)
    marriage_reg: str = Field("N", max_length=1)
    spouse_first_name: str = Field("", max_length=15)
    spouse_last_name: str = Field("", max_length=25)
    marriage_reg_no: str = Field("", max_length=10)
    marriage_reg_place: str = Field("", max_length=35)
    spouse_working: str = Field("N", max_length=1)
    separate_tax: str = Field("Y", max_length=1)
    children_studying: int = 0
    children_not_studying: int = 0
    # Tab 4: Education (ACPEDT)
    education_code: str = Field("", max_length=3)
    education_major: str = Field("", max_length=40)
    # Tab 6: Shift, Group, Salary Formula & Fee (ACPGRP, ACPSAL, ACPDUS)
    current_shift: str = Field("", max_length=3)
    new_shift: str = Field("", max_length=3)
    current_group: str = Field("", max_length=2)
    new_group: str = Field("", max_length=2)
    currency_note: str = Field("BHT", max_length=3)
    exchange_rate: float = 1.0
    formula_code: str = Field("", max_length=3)
    tax_start_date: str = ""
    fee_code: str = Field("", max_length=2)
    id_cards: Optional[List[Prm170IdCardRow]] = None


# ─────────────────────────────────────────────────
# Lookups & Next Running Employee No. (PAYTAB 'EPN')
# ─────────────────────────────────────────────────
def _load_paytab_map(db: Session) -> Dict[str, List[Dict[str, Any]]]:
    rows = db.execute(
        text("""
            SELECT TRIM("TABCID") AS cid, TRIM("TABCNO") AS cno,
                   TRIM(COALESCE("TABTNM", "TABENM", '')) AS tnm,
                   TRIM(COALESCE("TABENM", '')) AS enm,
                   COALESCE("TABVA1", 0) AS va1, COALESCE("TABVA2", 0) AS va2
            FROM iszdta."PAYTAB"
            WHERE TRIM(COALESCE("TABFMT", '')) = '1'
              AND "TABCNO" IS NOT NULL AND TRIM("TABCNO") != ''
              AND COALESCE(NULLIF(TRIM("TABSTS"), ''), 'A') != 'I'
            ORDER BY TRIM("TABCID"), TRIM("TABCNO"), "TABSEQ"
        """)
    ).mappings().all()
    grouped: Dict[str, List[Dict[str, Any]]] = {}
    seen: set = set()
    for r in rows:
        key = (r["cid"], r["cno"])
        if key in seen:
            continue
        seen.add(key)
        grouped.setdefault(r["cid"], []).append({
            "code": r["cno"],
            "name": r["tnm"] or r["cno"],
            "en_name": r["enm"],
            "va1": float(r["va1"] or 0),
            "va2": float(r["va2"] or 0),
        })
    return grouped


@router.get("/lookups")
def get_prm170_lookups(db: Session = Depends(get_db)):
    """Load all PRM170 dropdown lookups from PAYTAB + BIKCDE + distinct departments in PAYMAS."""
    tab = _load_paytab_map(db)
    companies = [
        {"code": r["code"], "name": r["name"]}
        for r in db.execute(
            text("""
                SELECT TRIM("CNOCDE") AS code, TRIM(COALESCE("TNMCDE", "ENMCDE", "CNOCDE")) AS name
                FROM iszdta."BIKCDE"
                WHERE TRIM("CIDCDE") = 'CM' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
                  AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') != 'I'
                ORDER BY TRIM("CNOCDE")
            """)
        ).mappings().all()
    ] or [{"code": "99", "name": "บ.ระยองอีซูซุเซลส์ จก."}]

    dp_rows = db.execute(
        text("""
            SELECT TRIM("CNOCDE") AS code, TRIM(COALESCE("TNMCDE", "ENMCDE", "CNOCDE")) AS name
            FROM iszdta."BIKCDE"
            WHERE TRIM("CIDCDE") = 'DP' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
              AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') != 'I'
            ORDER BY TRIM("CNOCDE")
        """)
    ).mappings().all()
    dp_map = {r["code"]: r["name"] for r in dp_rows}
    mas_dpts = [
        r[0]
        for r in db.execute(
            text('SELECT DISTINCT TRIM("MASDPT") FROM iszdta."PAYMAS" WHERE TRIM(COALESCE("MASDPT", \'\')) != \'\' ORDER BY 1')
        ).fetchall()
    ]
    departments = [{"code": c, "name": dp_map.get(c, dp_map.get(c[-2:], f"แผนก {c}"))} for c in mas_dpts]
    for r in dp_rows:
        if r["code"] not in {d["code"] for d in departments}:
            departments.append({"code": r["code"], "name": r["name"]})

    return {
        "companies": companies,
        "divisions": [
            {"code": "0", "name": "สำนักงานใหญ่ / พนักงานประจำ"},
            {"code": "1", "name": "สาขา / พนักงานรายวัน"},
        ],
        "departments": departments,
        "prefixes": tab.get("PRE") or [
            {"code": "1", "name": "นาย", "en_name": "MR.", "va1": 0, "va2": 0},
            {"code": "2", "name": "นาง", "en_name": "MRS.", "va1": 0, "va2": 0},
            {"code": "3", "name": "น.ส.", "en_name": "MISS", "va1": 0, "va2": 0},
        ],
        "nationalities": tab.get("NAT", []),
        "races": tab.get("NTV", []),
        "religions": tab.get("REL", []),
        "educations": tab.get("QUA", []),
        "positions": tab.get("PST", []),
        "banks": tab.get("BAK", []),
        "card_types": tab.get("CRD", []),
        "shifts": tab.get("SHF", []),
        "shift_groups": tab.get("SGP", []),
        "currencies": tab.get("NTE", []),
        "formulas": tab.get("FML", []),
        "fees": tab.get("DUS", []),
    }


def _compute_next_emp_no(db: Session, cmp: str = "99", div: str = "0") -> int:
    """AS/400 PRM170 GENEPN: read PAYTAB (TABFMT='1', TABCID='EPN', TABCNO=cmp+div) and advance if occupied."""
    cno_key = f"{(cmp or '99').strip()[:2]}{(div or '0').strip()[:1]}"
    val = db.execute(
        text("""
            SELECT COALESCE("TABVA1", 0) FROM iszdta."PAYTAB"
            WHERE TRIM(COALESCE("TABFMT", '')) = '1' AND TRIM("TABCID") = 'EPN'
              AND TRIM("TABCNO") = :cno AND COALESCE("TABSEQ", 0) = 0
            LIMIT 1
        """),
        {"cno": cno_key},
    ).scalar()
    candidate = int(float(val or 0)) + 1 if val is not None else 1
    existing_set = {
        int(float(r[0]))
        for r in db.execute(text('SELECT "MASEPN" FROM iszdta."PAYMAS" WHERE "MASEPN" IS NOT NULL')).fetchall()
    }
    while candidate in existing_set and candidate < 999999:
        candidate += 1
    return candidate


@router.get("/next-number")
def get_next_emp_no(
    company_code: str = Query("99"),
    div_code: str = Query("0"),
    db: Session = Depends(get_db),
):
    nxt = _compute_next_emp_no(db, company_code, div_code)
    return {"emp_no": nxt, "emp_code": _fmt_epn6(nxt)}


def _row_to_employee(r: Any, pre_map: Dict[str, str], pst_map: Dict[str, str], bak_map: Dict[str, str]) -> Dict[str, Any]:
    epn = int(float(r["MASEPN"] or 0))
    pre_code = (r["MASPRE"] or "").strip()
    pre_name = pre_map.get(pre_code, "")
    fnm = (r["MASFNM"] or "").strip()
    lnm = (r["MASLNM"] or "").strip()
    pst_code = (r["MASPST"] or "").strip()
    bak_code = (r["MASBKC"] or "").strip()
    brn_ymd = int(float(r["MASBRN"] or 0))
    hdt_ymd = int(float(r["MASHDT"] or 0))
    rsd_ymd = int(float(r["MASRSD"] or 0))
    std_ymd = int(float(r["MASSTD"] or 0))

    return {
        "emp_no": epn,
        "emp_code": _fmt_epn6(epn),
        "status": (r["MASSTS"] or "A").strip() or "A",
        "company_code": (r["MASCMP"] or "99").strip(),
        "div_code": (r["MASDIV"] or "0").strip(),
        "dept_code": (r["MASDPT"] or "").strip(),
        "sec_code": (r["MASSEC"] or "").strip(),
        "prefix_code": pre_code,
        "prefix_name": pre_name,
        "first_name": fnm,
        "last_name": lnm,
        "full_name": " ".join(p for p in (pre_name, fnm, lnm) if p).strip(),
        "sex": (r["MASSEX"] or "M").strip(),
        "marital_status": (r["MASSSM"] or "S").strip(),
        "birth_date": _be_ymd_to_dmy(brn_ymd),
        "age": _calc_age_ymd(brn_ymd),
        "nationality": (r["MASNTN"] or "").strip(),
        "race": (r["MASNTV"] or "").strip(),
        "religion": (r["MASREL"] or "").strip(),
        "address1": (r["MASAD1"] or "").strip(),
        "address2": (r["MASAD2"] or "").strip(),
        "zip_code": (r["MASZIP"] or "").strip(),
        "phone": (r["MASPHN"] or "").strip(),
        "time_card_no": int(float(r["MASCDN"] or 0)),
        "hire_type": (r["MASHTP"] or "").strip(),
        "position_code": pst_code,
        "position_name": pst_map.get(pst_code, ""),
        "probation_months": int(float(r["MASPBT"] or 0)),
        "hire_date": _be_ymd_to_dmy(hdt_ymd),
        "work_age": _calc_age_ymd(hdt_ymd),
        "emp_type": (r["MASETP"] or "").strip(),
        "pay_type": int(float(r["MASPTY"] or 0)),
        "office_or_factory": (r["MASOOF"] or "").strip(),
        "emp_calc_class": (r["MASECL"] or "").strip(),
        "pay_period_times": int(float(r["MASTIM"] or 1)),
        "pay_method": (r["MASPTP"] or "").strip(),
        "bank_code": bak_code,
        "bank_name": bak_map.get(bak_code, ""),
        "bank_account": (r["MASBKN"] or "").strip(),
        "who_pays_tax": (r["MASWPT"] or "").strip(),
        "work_status": (r["MASRSN"] or "Y").strip(),
        "resign_date": _be_ymd_to_dmy(rsd_ymd),
        "marriage_reg": (r["MASMTP"] or "N").strip(),
        "spouse_first_name": (r["MASCPN"] or "").strip(),
        "spouse_last_name": (r["MASCPS"] or "").strip(),
        "marriage_reg_no": (r["MASMRN"] or "").strip(),
        "marriage_reg_place": (r["MASWRN"] or "").strip(),
        "spouse_working": (r["MASCPW"] or "N").strip(),
        "separate_tax": (r["MASSPT"] or "Y").strip(),
        "children_studying": int(float(r["MASECH"] or 0)),
        "children_not_studying": int(float(r["MASENC"] or 0)),
        "education_code": (r["MASQLF"] or "").strip(),
        "education_major": (r["MASBCH"] or "").strip(),
        "current_shift": (r["MASCRS"] or "").strip(),
        "new_shift": (r["MASCHS"] or "").strip(),
        "current_group": (r["MASCRG"] or "").strip(),
        "new_group": (r["MASCHG"] or "").strip(),
        "currency_note": (r["MASNTE"] or "BHT").strip(),
        "exchange_rate": float(r["MASECR"] or 1.0),
        "formula_code": (r["MASFMC"] or "").strip(),
        "tax_start_date": _yymmdd_to_dmy(std_ymd),
        "fee_code": (r["MASFCM"] or "").strip(),
    }


def _load_id_cards(db: Session, cmp: str, div: str, epn: int, crd_map: Dict[str, str]) -> List[Dict[str, Any]]:
    rows = db.execute(
        text("""
            SELECT * FROM iszdta."PAYECI"
            WHERE TRIM(COALESCE("ECICMP", '99')) = :cmp
              AND TRIM(COALESCE("ECIDIV", '0')) = :div
              AND "ECIEPN" = :epn
            ORDER BY TRIM("ECICDC") ASC
        """),
        {"cmp": cmp, "div": div, "epn": epn},
    ).mappings().all()
    return [
        {
            "card_code": (r["ECICDC"] or "").strip(),
            "card_name": crd_map.get((r["ECICDC"] or "").strip(), (r["ECICDC"] or "").strip()),
            "card_no": (r["ECICDN"] or "").strip(),
            "issue_date": _yymmdd_to_dmy(r["ECIISD"]),
            "expire_date": _yymmdd_to_dmy(r["ECIEPD"]),
            "issue_place": (r["ECIISW"] or "").strip(),
            "status": (r["ECISTS"] or "A").strip() or "A",
        }
        for r in rows
    ]


def _sync_id_cards(
    db: Session, cmp: str, div: str, dpt: str, sec: str, epn: int, cards: List[Prm170IdCardRow]
) -> None:
    now = datetime.now()
    cur_ymd = int(now.strftime("%y%m%d"))
    cur_hms = int(now.strftime("%H%M%S"))
    db.execute(
        text('DELETE FROM iszdta."PAYECI" WHERE TRIM(COALESCE("ECICMP", \'99\')) = :cmp AND TRIM(COALESCE("ECIDIV", \'0\')) = :div AND "ECIEPN" = :epn'),
        {"cmp": cmp, "div": div, "epn": epn},
    )
    seen: set = set()
    for c in cards:
        cdc = (c.card_code or "").strip()[:3]
        if not cdc or cdc in seen:
            continue
        seen.add(cdc)
        db.execute(
            text("""
                INSERT INTO iszdta."PAYECI" (
                    "ECISTS", "ECIEPN", "ECICDC", "ECICDN", "ECIISD", "ECIEPD", "ECIISW",
                    "ECIUPD", "ECIUPT", "ECIUSR", "ECICMP", "ECIDIV", "ECIDPT", "ECISEC"
                ) VALUES (
                    :sts, :epn, :cdc, :cdn, :isd, :epd, :isw,
                    :upd, :upt, :usr, :cmp, :div, :dpt, :sec
                )
            """),
            {
                "sts": (c.status or "A")[:1], "epn": epn, "cdc": cdc,
                "cdn": (c.card_no or "").strip()[:15],
                "isd": _dmy_to_yymmdd(c.issue_date), "epd": _dmy_to_yymmdd(c.expire_date),
                "isw": (c.issue_place or "").strip()[:40],
                "upd": cur_ymd, "upt": cur_hms, "usr": "OPUSER",
                "cmp": cmp, "div": div, "dpt": dpt, "sec": sec,
            },
        )


def _build_mas_params(body: Prm170EmployeeSave, epn: int) -> Dict[str, Any]:
    now = datetime.now()
    sex = (body.sex or "M").strip().upper()[:1]
    ssm = (body.marital_status or "S").strip().upper()[:1]
    pre = (body.prefix_code or "").strip()[:1]
    if not pre:
        pre = "1" if sex == "M" else ("2" if ssm == "M" else "3")
    is_single = ssm == "S"
    return {
        "sts": (body.status or "A").strip().upper()[:1],
        "epn": epn,
        "pre": pre,
        "fnm": body.first_name.strip()[:15],
        "lnm": (body.last_name or "").strip()[:25],
        "cmp": (body.company_code or "99").strip()[:2],
        "div": (body.div_code or "0").strip()[:1],
        "dpt": (body.dept_code or "").strip()[:3],
        "sec": (body.sec_code or "").strip()[:2],
        "sex": sex,
        "brn": _dmy_to_be_ymd(body.birth_date),
        "ntn": (body.nationality or "THA").strip()[:3],
        "ntv": (body.race or "THA").strip()[:3],
        "rel": (body.religion or "001").strip()[:3],
        "ad1": (body.address1 or "").strip()[:40],
        "ad2": (body.address2 or "").strip()[:40],
        "zip": (body.zip_code or "").strip()[:10],
        "phn": (body.phone or "").strip()[:20],
        "cdn": int(body.time_card_no or epn),
        "ssm": ssm,
        "mtp": "N" if is_single else (body.marriage_reg or "N").strip().upper()[:1],
        "cpn": "" if is_single else (body.spouse_first_name or "").strip()[:15],
        "cps": "" if is_single else (body.spouse_last_name or "").strip()[:25],
        "mrn": "" if is_single else (body.marriage_reg_no or "").strip()[:10],
        "wrn": "" if is_single else (body.marriage_reg_place or "").strip()[:35],
        "cpw": "N" if is_single else (body.spouse_working or "N").strip().upper()[:1],
        "spt": "Y" if is_single else (body.separate_tax or "Y").strip().upper()[:1],
        "ech": 0 if is_single else max(0, int(body.children_studying or 0)),
        "enc": 0 if is_single else max(0, int(body.children_not_studying or 0)),
        "qlf": (body.education_code or "").strip()[:3],
        "bch": (body.education_major or "").strip()[:40],
        "htp": (body.hire_type or "P").strip().upper()[:1],
        "hdt": _dmy_to_be_ymd(body.hire_date),
        "pbt": max(0, int(body.probation_months or 0)),
        "pst": (body.position_code or "").strip()[:3],
        "etp": (body.emp_type or "M").strip().upper()[:1],
        "pty": max(0, int(body.pay_type or 0)),
        "oof": (body.office_or_factory or "O").strip().upper()[:1],
        "rsn": (body.work_status or "Y").strip().upper()[:1],
        "rsd": _dmy_to_be_ymd(body.resign_date),
        "ecl": (body.emp_calc_class or "").strip().upper()[:1],
        "tim": max(1, int(body.pay_period_times or 1)),
        "ptp": (body.pay_method or "B").strip().upper()[:1],
        "bkc": (body.bank_code or "").strip()[:3],
        "bkn": (body.bank_account or "").strip()[:10],
        "wpt": (body.who_pays_tax or "E").strip().upper()[:1],
        "crs": (body.current_shift or "").strip()[:3],
        "chs": (body.new_shift or "").strip()[:3],
        "crg": (body.current_group or "").strip()[:2],
        "chg": (body.new_group or "").strip()[:2],
        "nte": (body.currency_note or "BHT").strip()[:3],
        "ecr": float(body.exchange_rate or 1.0),
        "fmc": (body.formula_code or "").strip()[:3],
        "std": _dmy_to_yymmdd(body.tax_start_date),
        "fcm": (body.fee_code or "").strip()[:2],
        "upd": int(now.strftime("%y%m%d")),
        "upt": int(now.strftime("%H%M%S")),
        "usr": "OPUSER",
    }


@router.get("/employees")
def list_prm170_employees(
    search: Optional[str] = Query(None),
    company_code: Optional[str] = Query("ALL"),
    dept_code: Optional[str] = Query("ALL"),
    status_filter: Optional[str] = Query("ALL"),
    page: int = Query(1, ge=1),
    page_size: int = Query(18, ge=1, le=500),
    db: Session = Depends(get_db),
):
    tab = _load_paytab_map(db)
    pre_map = {x["code"]: x["name"] for x in tab.get("PRE", [])}
    pst_map = {x["code"]: x["name"] for x in tab.get("PST", [])}
    bak_map = {x["code"]: x["name"] for x in tab.get("BAK", [])}

    conds = ['"MASEPN" IS NOT NULL']
    params: Dict[str, Any] = {}
    if company_code and company_code.upper() != "ALL":
        conds.append('TRIM(COALESCE("MASCMP", \'99\')) = :cmp')
        params["cmp"] = company_code.strip()[:2]
    if dept_code and dept_code.upper() != "ALL":
        conds.append('TRIM(COALESCE("MASDPT", \'\')) = :dpt')
        params["dpt"] = dept_code.strip()[:3]
    if status_filter and status_filter.upper() != "ALL":
        sf = status_filter.strip().upper()[:1]
        if sf == "A":
            conds.append('COALESCE(NULLIF(TRIM("MASSTS"), \'\'), \'A\') != \'I\'')
        else:
            conds.append('TRIM(COALESCE("MASSTS", \'\')) = :sts')
            params["sts"] = sf
    if search and search.strip():
        q = f"%{search.strip()}%"
        conds.append("""(
            CAST(CAST("MASEPN" AS BIGINT) AS TEXT) ILIKE :q
            OR LPAD(CAST(CAST("MASEPN" AS BIGINT) AS TEXT), 6, '0') ILIKE :q
            OR TRIM(COALESCE("MASFNM", '')) ILIKE :q
            OR TRIM(COALESCE("MASLNM", '')) ILIKE :q
            OR TRIM(COALESCE("MASPHN", '')) ILIKE :q
            OR TRIM(COALESCE("MASDPT", '')) ILIKE :q
            OR TRIM(COALESCE("MASPST", '')) ILIKE :q
        )""")
        params["q"] = q

    where_sql = " AND ".join(conds)
    total = db.execute(text(f'SELECT COUNT(*) FROM iszdta."PAYMAS" WHERE {where_sql}'), params).scalar() or 0
    rows = db.execute(
        text(f"""
            SELECT * FROM iszdta."PAYMAS"
            WHERE {where_sql}
            ORDER BY "MASEPN" ASC
            LIMIT :lim OFFSET :off
        """),
        {**params, "lim": page_size, "off": (page - 1) * page_size},
    ).mappings().all()
    return {
        "items": [_row_to_employee(r, pre_map, pst_map, bak_map) for r in rows],
        "total": int(total),
        "page": page,
        "page_size": page_size,
    }


@router.get("/employees/{emp_no}")
def get_prm170_employee(emp_no: int, db: Session = Depends(get_db)):
    tab = _load_paytab_map(db)
    pre_map = {x["code"]: x["name"] for x in tab.get("PRE", [])}
    pst_map = {x["code"]: x["name"] for x in tab.get("PST", [])}
    bak_map = {x["code"]: x["name"] for x in tab.get("BAK", [])}
    crd_map = {x["code"]: x["name"] for x in tab.get("CRD", [])}
    row = db.execute(text('SELECT * FROM iszdta."PAYMAS" WHERE "MASEPN" = :epn LIMIT 1'), {"epn": emp_no}).mappings().first()
    if not row:
        raise HTTPException(status_code=404, detail=f"ไม่พบข้อมูลพนักงานรหัส {_fmt_epn6(emp_no)}")
    data = _row_to_employee(row, pre_map, pst_map, bak_map)
    data["id_cards"] = _load_id_cards(db, data["company_code"], data["div_code"], emp_no, crd_map)
    return data


def _upsert_payehm(db: Session, p: Dict[str, Any]) -> None:
    """Sync history table iszdta.PAYEHM (AS/400 PRM170 UPDEHM)."""
    exists = db.execute(
        text('SELECT 1 FROM iszdta."PAYEHM" WHERE TRIM(COALESCE("EHMCMP", \'99\')) = :cmp AND TRIM(COALESCE("EHMDIV", \'0\')) = :div AND "EHMEPN" = :epn AND TRIM(COALESCE("EHMDPT", \'\')) = :dpt AND TRIM(COALESCE("EHMSEC", \'\')) = :sec LIMIT 1'),
        {"cmp": p["cmp"], "div": p["div"], "epn": p["epn"], "dpt": p["dpt"], "sec": p["sec"]},
    ).fetchone()
    if exists:
        db.execute(
            text("""
                UPDATE iszdta."PAYEHM"
                SET "EHMSTS" = :sts, "EHMPRE" = :pre, "EHMFNM" = :fnm, "EHMLNM" = :lnm,
                    "EHMSEX" = :sex, "EHMBRN" = :brn, "EHMNTN" = :ntn, "EHMNTV" = :ntv, "EHMREL" = :rel,
                    "EHMAD1" = :ad1, "EHMAD2" = :ad2, "EHMZIP" = :zip, "EHMPHN" = :phn, "EHMSSM" = :ssm,
                    "EHMMTP" = :mtp, "EHMCPN" = :cpn, "EHMCPS" = :cps, "EHMMRN" = :mrn, "EHMWRN" = :wrn,
                    "EHMCPW" = :cpw, "EHMSPT" = :spt, "EHMECH" = :ech, "EHMENC" = :enc,
                    "EHMQLF" = :qlf, "EHMBCH" = :bch, "EHMHTP" = :htp, "EHMHDT" = :hdt, "EHMPBT" = :pbt,
                    "EHMPST" = :pst, "EHMETP" = :etp, "EHMPTY" = :pty, "EHMOOF" = :oof, "EHMRSN" = :rsn,
                    "EHMRSD" = :rsd, "EHMECL" = :ecl, "EHMTIM" = :tim, "EHMPTP" = :ptp, "EHMBKC" = :bkc,
                    "EHMBKN" = :bkn, "EHMWPT" = :wpt, "EHMCRS" = :crs, "EHMCHS" = :chs, "EHMCRG" = :crg,
                    "EHMCHG" = :chg, "EHMNTE" = :nte, "EHMECR" = :ecr, "EHMFMC" = :fmc, "EHMSTD" = :std,
                    "EHMFCM" = :fcm, "EHMUPD" = :upd, "EHMUPT" = :upt, "EHMUSR" = :usr
                WHERE TRIM(COALESCE("EHMCMP", '99')) = :cmp AND TRIM(COALESCE("EHMDIV", '0')) = :div
                  AND "EHMEPN" = :epn AND TRIM(COALESCE("EHMDPT", '')) = :dpt AND TRIM(COALESCE("EHMSEC", '')) = :sec
            """),
            p,
        )
    else:
        db.execute(
            text("""
                INSERT INTO iszdta."PAYEHM" (
                    "EHMSTS", "EHMEPN", "EHMPRE", "EHMFNM", "EHMLNM", "EHMCMP", "EHMDIV", "EHMDPT", "EHMSEC",
                    "EHMSEX", "EHMBRN", "EHMNTN", "EHMNTV", "EHMREL", "EHMAD1", "EHMAD2", "EHMZIP", "EHMPHN",
                    "EHMSSM", "EHMMTP", "EHMCPN", "EHMCPS", "EHMMRN", "EHMWRN", "EHMCPW", "EHMSPT", "EHMECH",
                    "EHMENC", "EHMQLF", "EHMBCH", "EHMHTP", "EHMHDT", "EHMPBT", "EHMPST", "EHMETP", "EHMPTY",
                    "EHMOOF", "EHMRSN", "EHMRSD", "EHMECL", "EHMTIM", "EHMPTP", "EHMBKC", "EHMBKN", "EHMWPT",
                    "EHMCRS", "EHMCHS", "EHMCRG", "EHMCHG", "EHMNTE", "EHMECR", "EHMFMC", "EHMSTD", "EHMFCM",
                    "EHMUPD", "EHMUPT", "EHMUSR"
                ) VALUES (
                    :sts, :epn, :pre, :fnm, :lnm, :cmp, :div, :dpt, :sec,
                    :sex, :brn, :ntn, :ntv, :rel, :ad1, :ad2, :zip, :phn,
                    :ssm, :mtp, :cpn, :cps, :mrn, :wrn, :cpw, :spt, :ech,
                    :enc, :qlf, :bch, :htp, :hdt, :pbt, :pst, :etp, :pty,
                    :oof, :rsn, :rsd, :ecl, :tim, :ptp, :bkc, :bkn, :wpt,
                    :crs, :chs, :crg, :chg, :nte, :ecr, :fmc, :std, :fcm,
                    :upd, :upt, :usr
                )
            """),
            p,
        )


@router.post("/employees", status_code=status.HTTP_201_CREATED)
def create_prm170_employee(body: Prm170EmployeeSave, db: Session = Depends(get_db)):
    cmp_val = (body.company_code or "99").strip()[:2]
    div_val = (body.div_code or "0").strip()[:1]
    auto_gen = not body.emp_no or int(body.emp_no) <= 0
    epn = _compute_next_emp_no(db, cmp_val, div_val) if auto_gen else int(body.emp_no or 0)
    if epn <= 0 or epn >= 999999:
        raise HTTPException(status_code=400, detail="รหัสพนักงานไม่ถูกต้อง (ต้องอยู่ระหว่าง 1 – 999998)")

    dup = db.execute(text('SELECT 1 FROM iszdta."PAYMAS" WHERE "MASEPN" = :epn LIMIT 1'), {"epn": epn}).fetchone()
    if dup:
        raise HTTPException(status_code=409, detail=f"มีรหัสพนักงาน {_fmt_epn6(epn)} อยู่แล้วในระบบ")

    p = _build_mas_params(body, epn)
    db.execute(
        text("""
            INSERT INTO iszdta."PAYMAS" (
                "MASSTS", "MASEPN", "MASPRE", "MASFNM", "MASLNM", "MASCMP", "MASDIV", "MASDPT", "MASSEC",
                "MASSEX", "MASBRN", "MASNTN", "MASNTV", "MASREL", "MASAD1", "MASAD2", "MASZIP", "MASPHN",
                "MASCDN", "MASSSM", "MASMTP", "MASCPN", "MASCPS", "MASMRN", "MASWRN", "MASCPW", "MASSPT",
                "MASECH", "MASENC", "MASQLF", "MASBCH", "MASHTP", "MASHDT", "MASPBT", "MASPST", "MASETP",
                "MASPTY", "MASOOF", "MASRSN", "MASRSD", "MASECL", "MASTIM", "MASPTP", "MASBKC", "MASBKN",
                "MASWPT", "MASCRS", "MASCHS", "MASCRG", "MASCHG", "MASNTE", "MASECR", "MASFMC", "MASSTD",
                "MASFCM", "MASUPD", "MASUPT", "MASUSR"
            ) VALUES (
                :sts, :epn, :pre, :fnm, :lnm, :cmp, :div, :dpt, :sec,
                :sex, :brn, :ntn, :ntv, :rel, :ad1, :ad2, :zip, :phn,
                :cdn, :ssm, :mtp, :cpn, :cps, :mrn, :wrn, :cpw, :spt,
                :ech, :enc, :qlf, :bch, :htp, :hdt, :pbt, :pst, :etp,
                :pty, :oof, :rsn, :rsd, :ecl, :tim, :ptp, :bkc, :bkn,
                :wpt, :crs, :chs, :crg, :chg, :nte, :ecr, :fmc, :std,
                :fcm, :upd, :upt, :usr
            )
        """),
        p,
    )
    _upsert_payehm(db, p)
    if body.id_cards is not None:
        _sync_id_cards(db, p["cmp"], p["div"], p["dpt"], p["sec"], epn, body.id_cards)

    if auto_gen:
        cno_key = f"{cmp_val}{div_val}"
        db.execute(
            text("""
                UPDATE iszdta."PAYTAB"
                SET "TABVA1" = GREATEST(COALESCE("TABVA1", 0), :epn), "TABUPD" = :upd, "TABUPT" = :upt, "TABUSR" = :usr
                WHERE TRIM(COALESCE("TABFMT", '')) = '1' AND TRIM("TABCID") = 'EPN'
                  AND TRIM("TABCNO") = :cno AND COALESCE("TABSEQ", 0) = 0
            """),
            {"epn": epn, "cno": cno_key, "upd": p["upd"], "upt": p["upt"], "usr": p["usr"]},
        )
    db.commit()
    return get_prm170_employee(epn, db)


@router.put("/employees/{emp_no}")
def update_prm170_employee(emp_no: int, body: Prm170EmployeeSave, db: Session = Depends(get_db)):
    exists = db.execute(text('SELECT 1 FROM iszdta."PAYMAS" WHERE "MASEPN" = :epn LIMIT 1'), {"epn": emp_no}).fetchone()
    if not exists:
        raise HTTPException(status_code=404, detail=f"ไม่พบข้อมูลพนักงานรหัส {_fmt_epn6(emp_no)}")

    p = _build_mas_params(body, emp_no)
    db.execute(
        text("""
            UPDATE iszdta."PAYMAS"
            SET "MASSTS" = :sts, "MASPRE" = :pre, "MASFNM" = :fnm, "MASLNM" = :lnm,
                "MASCMP" = :cmp, "MASDIV" = :div, "MASDPT" = :dpt, "MASSEC" = :sec,
                "MASSEX" = :sex, "MASBRN" = :brn, "MASNTN" = :ntn, "MASNTV" = :ntv, "MASREL" = :rel,
                "MASAD1" = :ad1, "MASAD2" = :ad2, "MASZIP" = :zip, "MASPHN" = :phn, "MASCDN" = :cdn,
                "MASSSM" = :ssm, "MASMTP" = :mtp, "MASCPN" = :cpn, "MASCPS" = :cps, "MASMRN" = :mrn,
                "MASWRN" = :wrn, "MASCPW" = :cpw, "MASSPT" = :spt, "MASECH" = :ech, "MASENC" = :enc,
                "MASQLF" = :qlf, "MASBCH" = :bch, "MASHTP" = :htp, "MASHDT" = :hdt, "MASPBT" = :pbt,
                "MASPST" = :pst, "MASETP" = :etp, "MASPTY" = :pty, "MASOOF" = :oof, "MASRSN" = :rsn,
                "MASRSD" = :rsd, "MASECL" = :ecl, "MASTIM" = :tim, "MASPTP" = :ptp, "MASBKC" = :bkc,
                "MASBKN" = :bkn, "MASWPT" = :wpt, "MASCRS" = :crs, "MASCHS" = :chs, "MASCRG" = :crg,
                "MASCHG" = :chg, "MASNTE" = :nte, "MASECR" = :ecr, "MASFMC" = :fmc, "MASSTD" = :std,
                "MASFCM" = :fcm, "MASUPD" = :upd, "MASUPT" = :upt, "MASUSR" = :usr
            WHERE "MASEPN" = :epn
        """),
        p,
    )
    _upsert_payehm(db, p)
    if body.id_cards is not None:
        _sync_id_cards(db, p["cmp"], p["div"], p["dpt"], p["sec"], emp_no, body.id_cards)
    db.commit()
    return get_prm170_employee(emp_no, db)


@router.delete("/employees/{emp_no}", status_code=status.HTTP_204_NO_CONTENT)
def delete_prm170_employee(emp_no: int, hard: bool = Query(False), db: Session = Depends(get_db)):
    exists = db.execute(text('SELECT 1 FROM iszdta."PAYMAS" WHERE "MASEPN" = :epn LIMIT 1'), {"epn": emp_no}).fetchone()
    if not exists:
        raise HTTPException(status_code=404, detail=f"ไม่พบข้อมูลพนักงานรหัส {_fmt_epn6(emp_no)}")
    if hard:
        db.execute(text('DELETE FROM iszdta."PAYECI" WHERE "ECIEPN" = :epn'), {"epn": emp_no})
        db.execute(text('DELETE FROM iszdta."PAYEHM" WHERE "EHMEPN" = :epn'), {"epn": emp_no})
        db.execute(text('DELETE FROM iszdta."PAYMAS" WHERE "MASEPN" = :epn'), {"epn": emp_no})
    else:
        now = datetime.now()
        db.execute(
            text('UPDATE iszdta."PAYMAS" SET "MASSTS" = \'I\', "MASRSN" = \'N\', "MASUPD" = :upd, "MASUPT" = :upt WHERE "MASEPN" = :epn'),
            {"epn": emp_no, "upd": int(now.strftime("%y%m%d")), "upt": int(now.strftime("%H%M%S"))},
        )
    db.commit()
