"""Read-only helpers and lookups for ARM210C following AS/400 BIKCDE, GSKAC1, GSKORG, BIKAM1, BIKRTX, BIKNB1."""
from datetime import datetime
from decimal import Decimal, ROUND_HALF_UP
from typing import Any, Dict, List, Optional, Tuple
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.api.shared.customer_master import fetch_master_customers


def round2(val: Any) -> Decimal:
    return Decimal(str(val or 0)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def pad6(val: Any) -> str:
    s = str(val or "").strip()
    if not s or s == "0":
        return "000000"
    if s.isdigit():
        return s.zfill(6)
    return s


def yymmdd_to_dmy(val: Any) -> str:
    if val is None:
        return ""
    try:
        n = int(float(val))
    except (ValueError, TypeError):
        return ""
    if n <= 0:
        return ""
    s = str(n).zfill(6)
    return f"{s[4:6]}/{s[2:4]}/{s[0:2]}"


def ddmmyy_to_dmy(val: Any) -> str:
    if val is None:
        return ""
    try:
        n = int(float(val))
    except (ValueError, TypeError):
        return ""
    if n <= 0:
        return ""
    s = str(n).zfill(6)
    return f"{s[0:2]}/{s[2:4]}/{s[4:6]}"


def ddmmyy_to_yymmdd(val: Any) -> int:
    if val is None:
        return 0
    try:
        n = int(float(val))
    except (ValueError, TypeError):
        return 0
    if n <= 0:
        return 0
    s = str(n).zfill(6)
    return int(f"{s[4:6]}{s[2:4]}{s[0:2]}")


def dmy_to_yymmdd(date_str: Optional[str]) -> int:
    if not date_str:
        return 0
    s = date_str.strip()
    if "/" in s:
        parts = s.split("/")
        if len(parts) == 3:
            dd = parts[0].strip().zfill(2)[-2:]
            mm = parts[1].strip().zfill(2)[-2:]
            yy = parts[2].strip()[-2:].zfill(2)
            return int(f"{yy}{mm}{dd}")
    if "-" in s and len(s) >= 10:
        parts = s.split("-")
        if len(parts) == 3:
            yy = parts[0].strip()[-2:].zfill(2)
            mm = parts[1].strip().zfill(2)[-2:]
            dd = parts[2].strip()[:2].zfill(2)
            return int(f"{yy}{mm}{dd}")
    digits = "".join(ch for ch in s if ch.isdigit())
    if len(digits) == 6:
        return int(digits)
    return 0


def dmy_to_ddmmyy(date_str: Optional[str]) -> int:
    ymd = dmy_to_yymmdd(date_str)
    if ymd <= 0:
        return 0
    s = str(ymd).zfill(6)
    return int(f"{s[4:6]}{s[2:4]}{s[0:2]}")


def validate_dmy_date(date_str: Optional[str]) -> Tuple[bool, int, int, int]:
    """Return (is_valid, yymmdd, mm, yy)."""
    ymd = dmy_to_yymmdd(date_str)
    if ymd <= 0:
        return False, 0, 0, 0
    s = str(ymd).zfill(6)
    yy, mm, dd = int(s[0:2]), int(s[2:4]), int(s[4:6])
    try:
        datetime(2000 + yy, mm, dd)
        return True, ymd, mm, yy
    except ValueError:
        return False, 0, 0, 0


def format_acc_from_va1(va1: Any) -> str:
    if va1 is None:
        return ""
    try:
        n = int(Decimal(str(va1)))
    except Exception:
        return ""
    if n <= 0:
        return ""
    return str(n).zfill(6)


def format_acc_from_va2(va2: Any) -> str:
    if va2 is None:
        return ""
    try:
        n = int((Decimal(str(va2)) * Decimal("10000")).quantize(Decimal("1"), rounding=ROUND_HALF_UP))
    except Exception:
        return ""
    if n <= 0:
        return ""
    return str(n).zfill(6)


def split_account_7(code: Optional[str]) -> Tuple[str, str, str, str]:
    clean = "".join(ch for ch in (code or "").strip() if ch.isalnum())
    if not clean:
        return "", "", "", ""
    if len(clean) < 6:
        clean = clean.zfill(6)
    return clean[0:1], clean[1:2], clean[2:4], clean[4:7].ljust(3)[:3]


def format_account_dashed(code: Optional[str]) -> str:
    agp, asg, atp, arn = split_account_7(code)
    if not agp:
        return ""
    return f"{agp}-{asg}-{atp}-{arn.strip()}"


def get_cutoff_date_401(db: Session) -> Dict[str, Any]:
    row = db.execute(
        text("""
            SELECT "VA1CDE", TRIM(COALESCE("TNMCDE", '')) AS name
            FROM iszdta."BIKCDE"
            WHERE TRIM("CIDCDE") = 'DA' AND TRIM("CNOCDE") = '401'
            LIMIT 1
        """)
    ).mappings().first()
    if not row or not row["VA1CDE"]:
        return {"cutoff_ddmmyy": 0, "cutoff_yymmdd": 0, "cutoff_formatted": ""}
    ddmmyy = int(Decimal(str(row["VA1CDE"])))
    return {
        "cutoff_ddmmyy": ddmmyy,
        "cutoff_yymmdd": ddmmyy_to_yymmdd(ddmmyy),
        "cutoff_formatted": ddmmyy_to_dmy(ddmmyy),
    }


def get_default_bank_for_branch(db: Session, branch_code: str) -> str:
    brn = (branch_code or "00").strip()[:2]
    branch_bank_map = {
        "99": "SBH", "00": "SB0", "01": "SB1", "02": "SB2", "03": "SB3",
        "04": "SB4", "05": "SB5", "06": "SB6", "07": "SB7", "08": "SB8", "09": "SK9",
    }
    candidate = branch_bank_map.get(brn, "")
    if candidate:
        exists = db.execute(
            text('SELECT TRIM("CNOCDE") FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE")=\'BK\' AND TRIM("CNOCDE")=:c LIMIT 1'),
            {"c": candidate},
        ).scalar()
        if exists:
            return exists
    fallback = db.execute(
        text("""
            SELECT TRIM("CNOCDE") FROM iszdta."BIKCDE"
            WHERE TRIM("CIDCDE")='BK' AND COALESCE(NULLIF(TRIM("STSCDE"),''),'A')!='I'
              AND TRIM("CNOCDE") IS NOT NULL
            ORDER BY CASE WHEN TRIM("CNOCDE") IN ('002','5','8') THEN 0 ELSE 1 END, TRIM("CNOCDE") ASC
            LIMIT 1
        """)
    ).scalar()
    return fallback or ""


def get_arm210_lookups(db: Session, company_code: str = "99") -> Dict[str, Any]:
    cmp_val = (company_code or "99").strip()[:2]

    companies = [
        {"code": r["code"], "name": r["name"]}
        for r in db.execute(
            text("""
                SELECT TRIM("CNOCDE") AS code, TRIM(COALESCE("TNMCDE", "ENMCDE", "CNOCDE")) AS name
                FROM iszdta."BIKCDE"
                WHERE TRIM("CIDCDE") = 'CM' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
                  AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') != 'I'
                ORDER BY TRIM("CNOCDE") ASC
            """)
        ).mappings().all()
    ]

    branches = []
    for r in db.execute(
        text("""
            SELECT TRIM("CNOCDE") AS raw_code, TRIM(COALESCE("TNMCDE", "ENMCDE", '')) AS name
            FROM iszdta."BIKCDE"
            WHERE TRIM("CIDCDE") = 'BN' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") LIKE :pfx
              AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') != 'I'
            ORDER BY TRIM("CNOCDE") ASC
        """),
        {"pfx": f"{cmp_val}%"},
    ).mappings().all():
        rc = (r["raw_code"] or "").strip()
        brn_code = rc[2:4] if len(rc) >= 4 else rc
        branches.append({"code": brn_code, "name": r["name"] or brn_code})

    departments = [
        {"code": r["code"], "name": r["name"]}
        for r in db.execute(
            text("""
                SELECT TRIM("CNOCDE") AS code, TRIM(COALESCE("TNMCDE", "ENMCDE", "CNOCDE")) AS name
                FROM iszdta."BIKCDE"
                WHERE TRIM("CIDCDE") = 'DP' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
                  AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') != 'I'
                ORDER BY TRIM("CNOCDE") ASC
            """)
        ).mappings().all()
    ]

    banks = [
        {
            "code": r["code"],
            "name": r["name"],
            "account_code": format_acc_from_va1(r["va1"]),
        }
        for r in db.execute(
            text("""
                SELECT TRIM("CNOCDE") AS code,
                       TRIM(COALESCE("TNMCDE", "ENMCDE", "CNOCDE")) AS name,
                       "VA1CDE" AS va1
                FROM iszdta."BIKCDE"
                WHERE TRIM("CIDCDE") = 'BK' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
                  AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') != 'I'
                ORDER BY TRIM("CNOCDE") ASC
            """)
        ).mappings().all()
    ]

    accounts = []
    for r in db.execute(
        text("""
            SELECT
                TRIM("AGPAC1") || TRIM("ASGAC1") || TRIM("ATPAC1") || TRIM("ARNAC1") AS code,
                TRIM("AGPAC1") || '-' || TRIM("ASGAC1") || '-' || TRIM("ATPAC1") || '-' || TRIM("ARNAC1") AS formatted_code,
                TRIM(COALESCE("TNMAC1", "ENMAC1", '')) AS name
            FROM iszdta."GSKAC1"
            WHERE TRIM("CMPAC1") = :cmp
              AND COALESCE(NULLIF(TRIM("STSAC1"), ''), 'A') != 'I'
              AND TRIM(COALESCE("AGPAC1", '')) != ''
              AND TRIM(COALESCE("ASGAC1", '')) != ''
              AND TRIM(COALESCE("ATPAC1", '')) != ''
              AND TRIM(COALESCE("ARNAC1", '')) != ''
            ORDER BY "AGPAC1", "ASGAC1", "ATPAC1", "ARNAC1"
        """),
        {"cmp": cmp_val},
    ).mappings().all():
        accounts.append({
            "code": r["code"],
            "formatted_code": r["formatted_code"],
            "name": r["name"],
        })

    wht_types = [
        {"code": r["code"], "name": r["name"], "rate": float(r["va2"] or 0)}
        for r in db.execute(
            text("""
                SELECT TRIM("CNOCDE") AS code,
                       TRIM(COALESCE("TNMCDE", "ENMCDE", "CNOCDE")) AS name,
                       COALESCE("VA2CDE", 0) AS va2
                FROM iszdta."BIKCDE"
                WHERE TRIM("CIDCDE") = 'PT' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
                  AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') != 'I'
                ORDER BY TRIM("CNOCDE") ASC
            """)
        ).mappings().all()
    ]

    vat_types = [
        {"code": r["code"], "name": r["name"], "rate": float(r["va2"] or 0)}
        for r in db.execute(
            text("""
                SELECT TRIM("CNOCDE") AS code,
                       TRIM(COALESCE("TNMCDE", "ENMCDE", "CNOCDE")) AS name,
                       COALESCE("VA2CDE", 0) AS va2
                FROM iszdta."BIKCDE"
                WHERE TRIM("CIDCDE") = 'VA' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
                  AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') != 'I'
                ORDER BY TRIM("CNOCDE") ASC
            """)
        ).mappings().all()
    ]

    organizations = [
        {
            "div": r["div"],
            "dept": r["dept"],
            "sec": r["sec"],
            "prefix": f"{r['div']}{r['dept']}{r['sec']}".strip(),
            "name": r["name"],
        }
        for r in db.execute(
            text("""
                SELECT TRIM(COALESCE("DIVORG", '')) AS div,
                       TRIM(COALESCE("DEPORG", '')) AS dept,
                       TRIM(COALESCE("SECORG", '')) AS sec,
                       TRIM(COALESCE("TNMORG", "ENMORG", '')) AS name
                FROM iszdta."GSKORG"
                WHERE TRIM("CMPORG") = :cmp
                  AND COALESCE(NULLIF(TRIM("STSORG"), ''), 'A') != 'I'
                ORDER BY "DIVORG", "DEPORG", "SECORG"
            """),
            {"cmp": cmp_val},
        ).mappings().all()
    ]

    default_banks = {b: get_default_bank_for_branch(db, b) for b in [br["code"] for br in branches] + ["00", "01", "02"]}

    return {
        "companies": companies,
        "branches": branches,
        "departments": departments,
        "banks": banks,
        "accounts": accounts,
        "wht_types": wht_types,
        "vat_types": vat_types,
        "organizations": organizations,
        "cutoff": get_cutoff_date_401(db),
        "default_banks": default_banks,
    }


def lookup_arm210_customers(
    db: Session,
    search: Optional[str] = None,
    customer_group: Optional[str] = "ALL",
    company_code: Optional[str] = "99",
    limit: int = 200,
    offset: int = 0,
) -> Dict[str, Any]:
    items, total = fetch_master_customers(
        db=db,
        search=search,
        customer_group=customer_group,
        company_code=company_code,
        limit=limit,
        offset=offset,
        include_credit=True,
    )
    return {"items": items, "total": total}


def fetch_unpaid_invoices(
    db: Session,
    company_code: str = "99",
    branch_code: str = "00",
    customer_code: str = "",
    dept_code: Optional[str] = None,
    display_from_year: int = 25,
    refer_sales_inv: str = "ALL",
) -> List[Dict[str, Any]]:
    cno = (customer_code or "").replace("-", "").strip()[:7]
    if not cno:
        return []
    cmp_val = (company_code or "99").strip()[:2]
    brn_val = (branch_code or "00").strip()[:2]
    min_ymd = int(display_from_year or 0) * 10000

    conds = [
        'TRIM("CMPAM1") = :cmp',
        'TRIM("CNOAM1") = :cno',
        'COALESCE(NULLIF(TRIM("STSAM1"), \'\'), \'A\') = \'A\'',
        'TRIM(COALESCE("DCDAM1", \'\')) != \'175\'',
        'COALESCE("SEQAM1", 0) = 0',
        'COALESCE("BALAM1", 0) != 0',
        'NOT (TRIM(COALESCE("DCDAM1", \'\')) IN (\'125\', \'126\') AND TRIM(COALESCE("PAYAM1", \'\')) != \'P\')',
        'NOT (TRIM(COALESCE("DCDAM1", \'\')) = \'115\' AND SUBSTRING(TRIM("DNOAM1") FROM 7 FOR 1) = \'/\' AND COALESCE("AMTAM1", 0) != COALESCE("BALAM1", 0))',
    ]
    params: Dict[str, Any] = {"cmp": cmp_val, "cno": cno, "min_ymd": min_ymd}

    if brn_val and brn_val != "ALL":
        conds.append('TRIM("BRNAM1") = :brn')
        params["brn"] = brn_val

    if dept_code and dept_code.strip() not in ("", "ALL"):
        conds.append('TRIM("DEPAM1") = :dep')
        params["dep"] = dept_code.strip()[:2]

    if min_ymd > 0:
        conds.append('COALESCE("IDTAM1", 0) >= :min_ymd')

    ref_mode = (refer_sales_inv or "ALL").strip().upper()
    if ref_mode == "Y":
        conds.append('(SUBSTRING(TRIM("DCDAM1") FROM 1 FOR 2) IN (\'11\', \'15\') OR TRIM("DCDAM1") IN (\'125\', \'127\'))')
    elif ref_mode == "N":
        conds.append('SUBSTRING(TRIM("DCDAM1") FROM 1 FOR 2) != \'11\'')

    sql = text(f"""
        SELECT
            TRIM("CMPAM1") AS company_code,
            TRIM("BRNAM1") AS branch_code,
            TRIM(COALESCE("DEPAM1", '01')) AS dept_code,
            CAST(COALESCE("YARAM1", 0) AS INTEGER) AS fiscal_year,
            TRIM(COALESCE("DCDAM1", '')) AS doc_code,
            TRIM(COALESCE("DNOAM1", '')) AS invoice_no,
            CAST(COALESCE("SEQAM1", 0) AS INTEGER) AS seq_no,
            COALESCE("IDTAM1", 0) AS idt_num,
            COALESCE("DDTAM1", 0) AS ddt_num,
            TRIM(COALESCE(NULLIF(TRIM("CYTAM1"), ''), 'BHT')) AS currency_code,
            COALESCE(NULLIF("CYRAM1", 0), 1) AS exchange_rate,
            COALESCE("AMTAM1", 0) AS invoice_amount,
            COALESCE("BALAM1", 0) AS balance_amount,
            TRIM(COALESCE("ITPAM1", '')) AS itp_flag,
            TRIM(COALESCE("SERAM1", '')) AS serial_no,
            TRIM(COALESCE("PAYAM1", '')) AS pay_flag
        FROM iszdta."BIKAM1"
        WHERE {' AND '.join(conds)}
        ORDER BY "IDTAM1" DESC, "DNOAM1" ASC
    """)

    st3_vat_map: Dict[Tuple[str, str], Tuple[bool, float]] = {}
    for sr in db.execute(
        text("""
            SELECT TRIM(COALESCE("DCDST3", '')) AS dcd,
                   LPAD(CAST(CAST(COALESCE("DNOST3", 0) AS BIGINT) AS TEXT), 6, '0') AS ord6,
                   MAX(TRIM(COALESCE("VATST3", 'Y'))) AS vat_flg,
                   MAX(COALESCE("VPCST3", 0)) AS vpc,
                   MAX(COALESCE("VAMST3", 0)) AS vam
            FROM iszdta."BIKST3"
            WHERE TRIM("CMPST3") = :cmp AND TRIM("CNOST3") = :cno
            GROUP BY TRIM(COALESCE("DCDST3", '')), LPAD(CAST(CAST(COALESCE("DNOST3", 0) AS BIGINT) AS TEXT), 6, '0')
        """),
        {"cmp": cmp_val, "cno": cno},
    ).mappings().all():
        vflg = (sr["vat_flg"] or "Y").strip().upper()
        vpc = float(sr["vpc"] or 0.0)
        vam = float(sr["vam"] or 0.0)
        has_v = (vflg != "N") and (vam > 0 or vpc > 0 or vflg in ("Y", "I"))
        st3_vat_map[(sr["dcd"], sr["ord6"])] = (has_v, vpc if vpc > 0 else (7.0 if has_v else 0.0))

    items: List[Dict[str, Any]] = []
    for r in db.execute(sql, params).mappings().all():
        dno = r["invoice_no"] or ""
        suffix = dno[6:8] if len(dno) >= 8 else ""
        base_dno = dno.split("/")[0].strip()
        ord6 = base_dno.zfill(6) if base_dno.isdigit() else base_dno
        has_v, v_rate = st3_vat_map.get((r["doc_code"], ord6), (True, 7.0))
        items.append({
            "company_code": r["company_code"],
            "branch_code": r["branch_code"],
            "dept_code": r["dept_code"],
            "fiscal_year": int(r["fiscal_year"] or 0),
            "doc_code": r["doc_code"],
            "invoice_no": dno,
            "seq_no": int(r["seq_no"] or 0),
            "invoice_date": yymmdd_to_dmy(r["idt_num"]),
            "due_date": yymmdd_to_dmy(r["ddt_num"]),
            "currency_code": r["currency_code"],
            "exchange_rate": float(r["exchange_rate"] or 1),
            "invoice_amount": float(r["invoice_amount"] or 0),
            "balance_amount": float(r["balance_amount"] or 0),
            "itp_flag": r["itp_flag"],
            "serial_no": r["serial_no"],
            "is_overpay_allowed": suffix in ("/1", "/5"),
            "suffix": suffix,
            "has_vat": has_v,
            "vat_rate": v_rate,
        })
    return items


def fetch_customer_billing_notes(
    db: Session,
    company_code: str = "99",
    branch_code: str = "00",
    customer_code: str = "",
) -> List[Dict[str, Any]]:
    cno = (customer_code or "").replace("-", "").strip()[:7]
    if not cno:
        return []
    cmp_val = (company_code or "99").strip()[:2]
    brn_val = (branch_code or "00").strip()[:2]
    rows = db.execute(
        text("""
            SELECT
                CAST(COALESCE("YARRTX", 0) AS INTEGER) AS fiscal_year,
                TRIM(COALESCE("DCDRTX", '161')) AS doc_code,
                CAST(COALESCE("DNORTX", 0) AS INTEGER) AS billing_no,
                MAX(COALESCE("IDTRTX", 0)) AS idt_num,
                MAX(COALESCE("DDTRTX", 0)) AS ddt_num,
                COALESCE(SUM(COALESCE("AMTRTX", 0)), 0) AS total_amount,
                ARRAY_AGG(DISTINCT TRIM("RDNRTX")) FILTER (WHERE "RDNRTX" IS NOT NULL AND TRIM("RDNRTX") != '') AS invoice_nos
            FROM iszdta."BIKRTX"
            WHERE TRIM("CMPRTX") = :cmp
              AND (:brn = 'ALL' OR TRIM("BRNRTX") = :brn)
              AND TRIM("CNORTX") = :cno
              AND COALESCE(NULLIF(TRIM("STSRTX"), ''), 'A') = 'A'
            GROUP BY "YARRTX", "DCDRTX", "DNORTX"
            ORDER BY MAX("IDTRTX") DESC, "DNORTX" DESC
            LIMIT 100
        """),
        {"cmp": cmp_val, "brn": brn_val, "cno": cno},
    ).mappings().all()

    out: List[Dict[str, Any]] = []
    for r in rows:
        bno = int(r["billing_no"] or 0)
        invs = [x for x in (r["invoice_nos"] or []) if x]
        out.append({
            "fiscal_year": int(r["fiscal_year"] or 0),
            "doc_code": r["doc_code"],
            "billing_no": pad6(bno),
            "billing_date": yymmdd_to_dmy(r["idt_num"]),
            "due_date": yymmdd_to_dmy(r["ddt_num"]),
            "total_amount": float(r["total_amount"] or 0),
            "invoice_nos": invs,
            "items_count": len(invs),
        })
    return out


def preview_next_receipt_no(
    db: Session,
    company_code: str = "99",
    branch_code: str = "00",
    period_year: int = 26,
    period_month: int = 1,
) -> str:
    cmp_val = (company_code or "99").strip()[:2]
    brn_val = (branch_code or "00").strip()[:2]
    mm = max(1, min(12, int(period_month or 1)))
    yy = int(period_year or 26)
    col_name = f"N{mm:02d}NB1"
    cur_val = db.execute(
        text(f"""
            SELECT COALESCE("{col_name}", 0) FROM iszdta."BIKNB1"
            WHERE TRIM("CMPNB1") = :cmp AND TRIM("BRNNB1") = :brn
              AND TRIM("DCDNB1") = '401' AND "YARNB1" = :yar
            LIMIT 1
        """),
        {"cmp": cmp_val, "brn": brn_val, "yar": yy},
    ).scalar()
    if cur_val is None or int(cur_val) <= 0:
        return pad6(mm * 10000 + 1)
    return pad6(int(cur_val) + 1)
