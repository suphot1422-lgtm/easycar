"""
Shared constants, database lookups, and formatting helpers for Fixed Assets (System 16).
"""
from datetime import datetime
from typing import Any, Dict, Optional
from sqlalchemy import text
from sqlalchemy.orm import Session

# Document type codes from iszdta."BIKCDE" (CIDCDE = 'DC') and AS/400 GLSRC
RCD_PURCHASE_BF = "603"  # เอกสารซื้อทรัพย์สิน / ยอดยกมา (GLM190)
RCD_SALE = "604"         # เอกสารขายทรัพย์สิน (GLM330, GLR560)
RCD_WRITE_OFF = "605"    # เอกสาร ท/ส.เสียหาย (GLM320)
RCD_TRANSFER = "607"     # เอกสารโอนทรัพย์สิน (GLM310)
RCD_DONATION = "609"     # เอกสารบริจาคทรัพย์สิน (GLM340)


def load_company_names(db: Session) -> Dict[str, str]:
    sql = text("""
        SELECT TRIM("CMPORG") AS code, TRIM("TNMORG") AS name
        FROM iszdta."GSKORG"
        WHERE ("DIVORG" IS NULL OR TRIM("DIVORG") = '')
          AND "CMPORG" IS NOT NULL
          AND TRIM("CMPORG") != ''
        ORDER BY code
    """)
    rows = db.execute(sql).mappings().fetchall()
    return {str(r["code"]): str(r["name"] or "") for r in rows}


def load_branch_names(db: Session, company_code: str) -> Dict[str, str]:
    sql = text("""
        SELECT TRIM("DIVORG") AS code, TRIM("TNMORG") AS name
        FROM iszdta."GSKORG"
        WHERE "CMPORG" = :cmp
          AND "DIVORG" IS NOT NULL
          AND TRIM("DIVORG") != ''
          AND ("DEPORG" IS NULL OR TRIM("DEPORG") = '')
        ORDER BY code
    """)
    rows = db.execute(sql, {"cmp": company_code}).mappings().fetchall()
    return {str(r["code"]): str(r["name"] or "") for r in rows}


def load_department_names(db: Session, company_code: str) -> Dict[str, str]:
    sql = text("""
        SELECT DISTINCT TRIM("DEPORG") AS code, TRIM("TNMORG") AS name
        FROM iszdta."GSKORG"
        WHERE "CMPORG" = :cmp
          AND "DEPORG" IS NOT NULL
          AND TRIM("DEPORG") != ''
          AND ("SECORG" IS NULL OR TRIM("SECORG") = '')
        ORDER BY code
    """)
    rows = db.execute(sql, {"cmp": company_code}).mappings().fetchall()
    return {str(r["code"]): str(r["name"] or "") for r in rows}


def load_asset_group_names(db: Session) -> Dict[str, str]:
    sql = text("""
        SELECT TRIM("CIDCDE") AS code, TRIM("TNMCDE") AS name
        FROM iszdta."BIKCDE"
        WHERE TRIM("CIDCDE") IN ('21', '22', '23', '24', '25', '26', '27', '28', '32')
          AND ("CNOCDE" IS NULL OR TRIM("CNOCDE") = '')
        ORDER BY code
    """)
    rows = db.execute(sql).mappings().fetchall()
    return {str(r["code"]): str(r["name"] or "") for r in rows}


def load_doc_type_names(db: Session) -> Dict[str, str]:
    sql = text("""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name
        FROM iszdta."BIKCDE"
        WHERE TRIM("CIDCDE") = 'DC'
          AND TRIM("CNOCDE") IN ('603', '604', '605', '607', '609')
        ORDER BY code
    """)
    rows = db.execute(sql).mappings().fetchall()
    names = {str(r["code"]): str(r["name"] or "") for r in rows}
    if RCD_DONATION not in names or not names[RCD_DONATION]:
        names[RCD_DONATION] = "เอกสารบริจาคทรัพย์สิน"
    return names


def make_asset_code(grp: Optional[str], typ: Optional[str], ser: Any) -> str:
    g = (grp or "").strip()
    t = (typ or "").strip()
    s = str(ser or 0).strip().zfill(4)
    return f"{g}-{t}-{s}" if (g or t) else "-"


def parse_asset_code(code: str) -> tuple[str, str, int]:
    parts = code.split("-")
    if len(parts) >= 3:
        return parts[0].strip(), parts[1].strip(), int(parts[2].strip() or 0)
    return "", "", 0


def format_as400_date(val: Any) -> str:
    """Format YYMMDD numeric to DD/MM/YY string"""
    if not val:
        return "-"
    s = str(int(val)).strip().zfill(6)
    if s == "000000" or len(s) != 6:
        return "-"
    yy, mm, dd = s[:2], s[2:4], s[4:]
    return f"{dd}/{mm}/{yy}"


def parse_date_to_as400(date_str: str) -> int:
    """Parse DD/MM/YY or DDMMYY or YYYY-MM-DD into AS/400 YYMMDD numeric"""
    clean = (date_str or "").strip()
    if not clean:
        now = datetime.now()
        yy = str(now.year)[2:]
        return int(f"{yy}{now.month:02d}{now.day:02d}")

    parts = clean.replace("-", "/").split("/")
    if len(parts) == 3:
        if len(parts[0]) == 4:
            yy = parts[0][2:]
            mm = parts[1].zfill(2)
            dd = parts[2].zfill(2)
            return int(f"{yy}{mm}{dd}")
        else:
            dd = parts[0].zfill(2)
            mm = parts[1].zfill(2)
            yy = parts[2].zfill(2)[-2:]
            return int(f"{yy}{mm}{dd}")
    elif len(clean) == 6:
        return int(clean)
    return 260101
