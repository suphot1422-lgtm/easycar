"""
Shared helpers, constants, validation utilities, and lookup queries for System 14 (GL).
All queries strictly target PostgreSQL schema `iszdta` (read/write) with EBCDIC sorting.
"""
import re
from datetime import date, datetime
from typing import Any, Dict, List, Optional, Tuple
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

STATUS_LABELS: Dict[str, str] = {"A": "ปกติ", "I": "ยกเลิก"}

ORG_LEVEL_LABELS: Dict[int, str] = {
    1: "บริษัท",
    2: "สาขา",
    3: "ฝ่าย/แผนก",
    4: "หน่วยงานย่อย",
}

ACC_LEVEL_LABELS: Dict[int, str] = {
    1: "หมวดบัญชี",
    2: "หมวดย่อย",
    3: "ประเภทบัญชี",
    4: "รหัสบัญชีย่อย",
}

ACT_CODE_LABELS: Dict[str, str] = {
    "R": "บัญชีจริง",
    "S": "บัญชีจำลอง",
    "C": "บัญชีคงที่",
    "U": "บัญชีพัก",
}

STT_CODE_LABELS: Dict[str, str] = {
    "B": "งบดุล",
    "P": "งบกำไรขาดทุน",
}

LEGACY_ACCOUNT_TYPE_GROUPS: Dict[str, Tuple[str, ...]] = {
    "A": ("0", "1", "2", "3", "4"),
    "L": ("5", "6"),
    "Q": ("7",),
    "R": ("8",),
    "E": ("9",),
}


def normalize_status(raw: Optional[str]) -> str:
    val = (raw or "").strip().upper()
    return "I" if val == "I" else "A"


def status_text(code: Optional[str]) -> str:
    return STATUS_LABELS[normalize_status(code)]


def validate_status(raw: Optional[str]) -> str:
    val = (raw if raw is not None else "A").strip().upper()
    if val == "":
        return "A"
    if val not in ("A", "I"):
        raise HTTPException(
            status_code=400,
            detail="สถานะไม่ถูกต้อง กรุณาระบุสถานะ ปกติ (A) หรือ ยกเลิก (I)",
        )
    return val


def ebcdic_order_expr(col_sql: str) -> str:
    """
    SQL ORDER BY fragment implementing EBCDIC sort:
    - Blank/NULL values sort first (parent hierarchy rows before children)
    - Letters (A-Z / non-digits) sort before digits (0-9)
    - Pure numeric strings sort naturally via LPAD (e.g. '3' before '10')
    """
    trimmed = f"TRIM(COALESCE({col_sql}, ''))"
    return (
        f"(CASE WHEN {trimmed} = '' THEN 0 "
        f"WHEN {trimmed} ~ '^[0-9]' THEN 2 ELSE 1 END) ASC, "
        f"(CASE WHEN {trimmed} ~ '^[0-9]+$' THEN LPAD({trimmed}, 10, '0') "
        f"ELSE {trimmed} END) ASC"
    )


def get_account_category(acc_grp: Optional[str], stt_code: Optional[str] = "B") -> Dict[str, str]:
    grp = (acc_grp or "").strip()
    if grp in ("0", "1", "2", "3", "4"):
        return {"code": "A", "label": "สินทรัพย์", "name": "สินทรัพย์", "color": "emerald"}
    if grp in ("5", "6"):
        return {"code": "L", "label": "หนี้สิน", "name": "หนี้สิน", "color": "amber"}
    if grp == "7":
        return {"code": "Q", "label": "ส่วนของเจ้าของ", "name": "ส่วนของเจ้าของ", "color": "purple"}
    if grp == "8":
        return {"code": "R", "label": "รายได้", "name": "รายได้", "color": "blue"}
    if grp == "9":
        return {"code": "E", "label": "ค่าใช้จ่าย", "name": "ค่าใช้จ่าย", "color": "rose"}
    if (stt_code or "").strip().upper() == "P":
        return {"code": "E", "label": "งบกำไรขาดทุน", "name": "งบกำไรขาดทุน", "color": "blue"}
    return {"code": "A", "label": "งบดุล", "name": "งบดุล", "color": "emerald"}


def make_full_account_code(
    agp: Optional[str],
    asg: Optional[str],
    atp: Optional[str],
    arn: Optional[str],
) -> str:
    parts = [p.strip() for p in (agp or "", asg or "", atp or "", arn or "") if p.strip()]
    return "-".join(parts) if parts else ""


def make_compact_account_code(
    agp: Optional[str],
    asg: Optional[str],
    atp: Optional[str],
    arn: Optional[str],
) -> str:
    return f"{(agp or '').strip()}{(asg or '').strip()}{(atp or '').strip()}{(arn or '').strip()}"


def parse_account_parts(raw: Optional[str]) -> Tuple[str, str, str, str]:
    """Parse '0-1-00-00' or compact '010000'/'0100001' into (agp, asg, atp, arn)."""
    if not raw or not str(raw).strip():
        return ("", "", "", "")
    s = str(raw).strip()
    if "-" in s:
        parts = [p.strip() for p in s.split("-")]
        return (
            parts[0] if len(parts) > 0 else "",
            parts[1] if len(parts) > 1 else "",
            parts[2] if len(parts) > 2 else "",
            parts[3] if len(parts) > 3 else "",
        )
    agp = s[0:1] if len(s) >= 1 else ""
    asg = s[1:2] if len(s) >= 2 else ""
    atp = s[2:4] if len(s) >= 3 else ""
    arn = s[4:7] if len(s) >= 5 else ""
    return (agp, asg, atp, arn)


def normalize_prefix(raw: Optional[str]) -> str:
    if not raw:
        return ""
    return str(raw).replace("-", "").strip()


def split_prefix(raw: Optional[str]) -> Tuple[str, str, str]:
    clean = normalize_prefix(raw)
    if not clean:
        return ("", "", "")
    return (clean[0:2], clean[2:4] if len(clean) >= 3 else "", clean[4:6] if len(clean) >= 5 else "")


def normalize_year2(year: Any) -> int:
    try:
        yr = int(str(year).strip())
    except (TypeError, ValueError):
        raise HTTPException(status_code=400, detail="ปีบัญชีไม่ถูกต้อง กรุณาระบุปีเป็นตัวเลข")
    if yr > 2400:
        yr = (yr - 543) % 100
    elif yr >= 100:
        yr = yr % 100
    if yr <= 0 or yr > 99:
        raise HTTPException(status_code=400, detail="ปีบัญชีต้องมากกว่า 0 (รูปแบบเลข 2 หลัก เช่น 26)")
    return yr


def yymmdd_to_ddmmyy(val: Any) -> str:
    if val is None:
        return ""
    try:
        iv = int(val)
    except (TypeError, ValueError):
        return ""
    if iv <= 0:
        return ""
    s = str(iv).zfill(6)
    if len(s) != 6:
        return ""
    yy, mm, dd = s[0:2], s[2:4], s[4:6]
    return f"{dd}/{mm}/{yy}"


def ddmmyy_to_yymmdd(date_str: Optional[str], field_label: str = "วันที่") -> int:
    if not date_str or not str(date_str).strip():
        return 0
    raw = str(date_str).strip().replace("-", "/")
    parts = raw.split("/")
    if len(parts) != 3:
        raise HTTPException(
            status_code=400,
            detail=f"{field_label}ไม่ถูกต้อง กรุณาระบุในรูปแบบ วัน/เดือน/ปี (เช่น 01/01/26)",
        )
    try:
        dd = int(parts[0])
        mm = int(parts[1])
        yy_raw = int(parts[2])
    except ValueError:
        raise HTTPException(
            status_code=400,
            detail=f"{field_label}ไม่ถูกต้อง กรุณาระบุตัวเลขในรูปแบบ วัน/เดือน/ปี (เช่น 01/01/26)",
        )
    if yy_raw > 2400:
        yy_full = yy_raw - 543
    elif yy_raw >= 100:
        yy_full = yy_raw
    else:
        yy_full = 2000 + yy_raw
    try:
        date(yy_full, mm, dd)
    except ValueError:
        raise HTTPException(
            status_code=400,
            detail=f"{field_label} ({raw}) ไม่ใช่วันที่ที่ถูกต้องตามปฏิทิน",
        )
    yy2 = yy_full % 100
    return yy2 * 10000 + mm * 100 + dd


def company_exists(db: Session, company_code: str) -> bool:
    cnt = db.execute(
        text(
            """
            SELECT COUNT(*) FROM iszdta."GSKORG"
            WHERE TRIM(COALESCE("CMPORG", '')) = :cmp
              AND COALESCE(TRIM("DIVORG"), '') = ''
              AND COALESCE(TRIM("DEPORG"), '') = ''
              AND COALESCE(TRIM("SECORG"), '') = ''
            """
        ),
        {"cmp": company_code.strip()},
    ).scalar() or 0
    return cnt > 0


def org_unit_exists(
    db: Session,
    company_code: str,
    div_code: str = "",
    dep_code: str = "",
    sec_code: str = "",
) -> bool:
    cnt = db.execute(
        text(
            """
            SELECT COUNT(*) FROM iszdta."GSKORG"
            WHERE TRIM(COALESCE("CMPORG", '')) = :cmp
              AND COALESCE(TRIM("DIVORG"), '') = :div
              AND COALESCE(TRIM("DEPORG"), '') = :dep
              AND COALESCE(TRIM("SECORG"), '') = :sec
            """
        ),
        {
            "cmp": company_code.strip(),
            "div": div_code.strip(),
            "dep": dep_code.strip(),
            "sec": sec_code.strip(),
        },
    ).scalar() or 0
    return cnt > 0


def get_account_row(
    db: Session,
    company_code: str,
    agp: str,
    asg: str,
    atp: str,
    arn: str,
) -> Optional[Dict[str, Any]]:
    row = db.execute(
        text(
            """
            SELECT
                COALESCE(NULLIF(TRIM("STSAC1"), ''), 'A') AS status,
                TRIM(COALESCE("CMPAC1", '')) AS company_code,
                TRIM(COALESCE("AGPAC1", '')) AS acc_grp,
                TRIM(COALESCE("ASGAC1", '')) AS acc_subgrp,
                TRIM(COALESCE("ATPAC1", '')) AS acc_type_code,
                TRIM(COALESCE("ARNAC1", '')) AS acc_running,
                TRIM(COALESCE("TNMAC1", '')) AS thai_name,
                TRIM(COALESCE("ENMAC1", '')) AS eng_name,
                TRIM(COALESCE("ACTAC1", 'R')) AS act_code,
                TRIM(COALESCE("STTAC1", 'B')) AS stt_code
            FROM iszdta."GSKAC1"
            WHERE TRIM(COALESCE("CMPAC1", '')) = :cmp
              AND COALESCE(TRIM("AGPAC1"), '') = :agp
              AND COALESCE(TRIM("ASGAC1"), '') = :asg
              AND COALESCE(TRIM("ATPAC1"), '') = :atp
              AND COALESCE(TRIM("ARNAC1"), '') = :arn
            LIMIT 1
            """
        ),
        {
            "cmp": company_code.strip(),
            "agp": agp.strip(),
            "asg": asg.strip(),
            "atp": atp.strip(),
            "arn": arn.strip(),
        },
    ).mappings().fetchone()
    return dict(row) if row else None


def load_prefix_name_map(db: Session, company_code: str) -> Dict[str, str]:
    rows = db.execute(
        text(
            """
            SELECT
                COALESCE(TRIM("DIVORG"), '') AS div_code,
                COALESCE(TRIM("DEPORG"), '') AS dep_code,
                COALESCE(TRIM("SECORG"), '') AS sec_code,
                TRIM(COALESCE("TNMORG", '')) AS thai_name,
                TRIM(COALESCE("ENMORG", '')) AS eng_name
            FROM iszdta."GSKORG"
            WHERE TRIM(COALESCE("CMPORG", '')) = :cmp
              AND COALESCE(TRIM("DIVORG"), '') != ''
            """
        ),
        {"cmp": company_code.strip()},
    ).mappings().fetchall()
    result: Dict[str, str] = {}
    for r in rows:
        key = f"{r['div_code']}{r['dep_code']}{r['sec_code']}"
        result[key] = r["thai_name"] or r["eng_name"] or key
    return result


def list_companies(db: Session) -> Dict[str, Any]:
    order_sql = ebcdic_order_expr('"CMPORG"')
    rows = db.execute(
        text(
            f"""
            SELECT
                COALESCE(NULLIF(TRIM("STSORG"), ''), 'A') AS status,
                TRIM(COALESCE("CMPORG", '')) AS code,
                TRIM(COALESCE("TNMORG", '')) AS thai_name,
                TRIM(COALESCE("ENMORG", '')) AS eng_name
            FROM iszdta."GSKORG"
            WHERE COALESCE(TRIM("CMPORG"), '') != ''
              AND COALESCE(TRIM("DIVORG"), '') = ''
              AND COALESCE(TRIM("DEPORG"), '') = ''
              AND COALESCE(TRIM("SECORG"), '') = ''
            ORDER BY {order_sql}
            """
        )
    ).mappings().fetchall()
    items = []
    for r in rows:
        st = normalize_status(r["status"])
        tnm = r["thai_name"] or ""
        enm = r["eng_name"] or ""
        items.append(
            {
                "code": r["code"],
                "thai_name": tnm,
                "eng_name": enm,
                "name": tnm or enm or r["code"],
                "status": st,
                "status_text": status_text(st),
            }
        )
    return {"items": items}


def lookup_prefixes(
    db: Session,
    company_code: str = "99",
    search: Optional[str] = None,
) -> Dict[str, Any]:
    conds = [
        'TRIM(COALESCE("CMPORG", \'\')) = :cmp',
        'COALESCE(TRIM("DIVORG"), \'\') != \'\'',
        'COALESCE(TRIM("DEPORG"), \'\') != \'\'',
    ]
    params: Dict[str, Any] = {"cmp": company_code.strip() or "99"}
    if search and search.strip():
        raw = search.strip()
        params["s"] = f"%{raw}%"
        params["s_clean"] = f"%{raw.replace('-', '')}%"
        conds.append(
            """(
                (COALESCE(TRIM("DIVORG"), '') || COALESCE(TRIM("DEPORG"), '') || COALESCE(TRIM("SECORG"), '')) ILIKE :s_clean
                OR (COALESCE(TRIM("DIVORG"), '') || '-' || COALESCE(TRIM("DEPORG"), '') ||
                    CASE WHEN COALESCE(TRIM("SECORG"), '') != '' THEN '-' || TRIM("SECORG") ELSE '' END) ILIKE :s
                OR TRIM(COALESCE("TNMORG", '')) ILIKE :s
                OR TRIM(COALESCE("ENMORG", '')) ILIKE :s
            )"""
        )
    order_sql = ", ".join(
        [
            ebcdic_order_expr('"DIVORG"'),
            ebcdic_order_expr('"DEPORG"'),
            ebcdic_order_expr('"SECORG"'),
        ]
    )
    rows = db.execute(
        text(
            f"""
            SELECT
                COALESCE(NULLIF(TRIM("STSORG"), ''), 'A') AS status,
                COALESCE(TRIM("DIVORG"), '') AS div_code,
                COALESCE(TRIM("DEPORG"), '') AS dep_code,
                COALESCE(TRIM("SECORG"), '') AS sec_code,
                TRIM(COALESCE("TNMORG", '')) AS thai_name,
                TRIM(COALESCE("ENMORG", '')) AS eng_name
            FROM iszdta."GSKORG"
            WHERE {" AND ".join(conds)}
            ORDER BY {order_sql}
            """
        ),
        params,
    ).mappings().fetchall()
    items = []
    for r in rows:
        st = normalize_status(r["status"])
        pfx = f"{r['div_code']}{r['dep_code']}{r['sec_code']}"
        tnm = r["thai_name"] or ""
        enm = r["eng_name"] or ""
        items.append(
            {
                "prefix_code": pfx,
                "div_code": r["div_code"],
                "dep_code": r["dep_code"],
                "sec_code": r["sec_code"],
                "thai_name": tnm,
                "eng_name": enm,
                "display_name": tnm or enm or pfx,
                "status": st,
                "status_text": status_text(st),
            }
        )
    return {"items": items}


def build_account_search_condition(
    search: Optional[str],
    params: Dict[str, Any],
    table_alias: str = "",
    param_prefix: str = "acc_s",
) -> Optional[str]:
    """Standard GL account search: numeric/hyphen queries prefix-match code only; text matches Thai/English name."""
    raw = (search or "").strip()
    if not raw:
        return None
    p = f"{table_alias}." if table_alias else ""
    compact_expr = (
        f'(COALESCE(TRIM({p}"AGPAC1"), \'\') || COALESCE(TRIM({p}"ASGAC1"), \'\') || '
        f'COALESCE(TRIM({p}"ATPAC1"), \'\') || COALESCE(TRIM({p}"ARNAC1"), \'\'))'
    )
    full_expr = (
        f'(COALESCE(TRIM({p}"AGPAC1"), \'\') || \'-\' || COALESCE(TRIM({p}"ASGAC1"), \'\') || \'-\' || '
        f'COALESCE(TRIM({p}"ATPAC1"), \'\') || \'-\' || COALESCE(TRIM({p}"ARNAC1"), \'\'))'
    )
    clean_num = raw.replace("-", "")
    if clean_num and re.fullmatch(r"[0-9-]+", raw):
        params[f"{param_prefix}_compact"] = f"{clean_num}%"
        params[f"{param_prefix}_full"] = f"{raw}%"
        return f"({compact_expr} ILIKE :{param_prefix}_compact OR {full_expr} ILIKE :{param_prefix}_full)"
    params[f"{param_prefix}_txt"] = f"%{raw}%"
    return f'(TRIM(COALESCE({p}"TNMAC1", \'\')) ILIKE :{param_prefix}_txt OR TRIM(COALESCE({p}"ENMAC1", \'\')) ILIKE :{param_prefix}_txt)'


def lookup_accounts(
    db: Session,
    company_code: str = "99",
    detail_only: bool = True,
    search: Optional[str] = None,
) -> Dict[str, Any]:
    conds = ['TRIM(COALESCE("CMPAC1", \'\')) = :cmp']
    params: Dict[str, Any] = {"cmp": company_code.strip() or "99"}
    if detail_only:
        conds.append("COALESCE(TRIM(\"ARNAC1\"), '') != ''")
    acc_cond = build_account_search_condition(search, params)
    if acc_cond:
        conds.append(acc_cond)
    order_sql = ", ".join(
        [
            ebcdic_order_expr('"AGPAC1"'),
            ebcdic_order_expr('"ASGAC1"'),
            ebcdic_order_expr('"ATPAC1"'),
            ebcdic_order_expr('"ARNAC1"'),
        ]
    )
    rows = db.execute(
        text(
            f"""
            SELECT
                COALESCE(NULLIF(TRIM("STSAC1"), ''), 'A') AS status,
                COALESCE(TRIM("AGPAC1"), '') AS acc_grp,
                COALESCE(TRIM("ASGAC1"), '') AS acc_subgrp,
                COALESCE(TRIM("ATPAC1"), '') AS acc_type_code,
                COALESCE(TRIM("ARNAC1"), '') AS acc_running,
                TRIM(COALESCE("TNMAC1", '')) AS thai_name,
                TRIM(COALESCE("ENMAC1", '')) AS eng_name,
                TRIM(COALESCE("ACTAC1", 'R')) AS act_code,
                TRIM(COALESCE("STTAC1", 'B')) AS stt_code
            FROM iszdta."GSKAC1"
            WHERE {" AND ".join(conds)}
            ORDER BY {order_sql}
            """
        ),
        params,
    ).mappings().fetchall()
    items = []
    for r in rows:
        st = normalize_status(r["status"])
        compact = make_compact_account_code(r["acc_grp"], r["acc_subgrp"], r["acc_type_code"], r["acc_running"])
        full_code = make_full_account_code(r["acc_grp"], r["acc_subgrp"], r["acc_type_code"], r["acc_running"])
        tnm = r["thai_name"] or ""
        enm = r["eng_name"] or ""
        items.append(
            {
                "account_code": compact,
                "full_account_code": full_code,
                "acc_grp": r["acc_grp"],
                "acc_subgrp": r["acc_subgrp"],
                "acc_type_code": r["acc_type_code"],
                "acc_running": r["acc_running"],
                "thai_name": tnm,
                "eng_name": enm,
                "display_name": tnm or enm or full_code,
                "act_code": r["act_code"] or "R",
                "stt_code": r["stt_code"] or "B",
                "status": st,
                "status_text": status_text(st),
            }
        )
    return {"items": items}


def lookup_years(db: Session, company_code: Optional[str] = "99") -> Dict[str, Any]:
    cmp = (company_code or "").strip()
    params: Dict[str, Any] = {}
    if cmp:
        params["cmp"] = cmp
        where_tyy = 'WHERE TRIM(COALESCE("CMPTYY", \'\')) = :cmp AND "YARTYY" IS NOT NULL AND "YARTYY" > 0'
        where_dte = 'WHERE TRIM(COALESCE("CMPDTE", \'\')) = :cmp AND "YARDTE" IS NOT NULL AND "YARDTE" > 0'
        where_byy = 'WHERE TRIM(COALESCE("CMPBYY", \'\')) = :cmp AND "YARBYY" IS NOT NULL AND "YARBYY" > 0'
    else:
        where_tyy = 'WHERE "YARTYY" IS NOT NULL AND "YARTYY" > 0'
        where_dte = 'WHERE "YARDTE" IS NOT NULL AND "YARDTE" > 0'
        where_byy = 'WHERE "YARBYY" IS NOT NULL AND "YARBYY" > 0'

    rows = db.execute(
        text(
            f"""
            SELECT yr FROM (
                SELECT DISTINCT CAST("YARTYY" AS INTEGER) AS yr FROM iszdta."GSKTYY" {where_tyy}
                UNION
                SELECT DISTINCT CAST("YARDTE" AS INTEGER) AS yr FROM iszdta."GSKDTE" {where_dte}
                UNION
                SELECT DISTINCT CAST("YARBYY" AS INTEGER) AS yr FROM iszdta."GSKBYY" {where_byy}
            ) sub
            ORDER BY yr DESC
            """
        ),
        params,
    ).fetchall()

    year_set = {int(r[0]) % 100 for r in rows if r[0] is not None and int(r[0]) > 0}
    year_set.add(datetime.now().year % 100)
    years = sorted(year_set, reverse=True)
    return {"years": years}
