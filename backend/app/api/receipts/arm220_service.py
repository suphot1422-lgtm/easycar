"""
Service & FastAPI Router for Customer Cheque Deposit & Clearing (ARM220C / ARM220).
AS/400 Blueprint: CUSSRC/ARM220C, CUSSRC/ARM220S, CUSSRC/ARM220 (25/25 Subroutines).
Database: PostgreSQL schema iszdta (BIKAM1, BIKAM2, BIKAM3, BIKRT2, BIKNB1, GSKGT1, GSKGMM, BIKCM1, BIKMAS, BIKCDE, BIKSBN).
"""
from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.database import get_db
from app.api.shared.customer_master import fetch_master_customers, resolve_master_customer
from app.api.disbursement.app210_helpers import (
    allocate_biknb1_990,
    extract_year_month,
    format_yymmdd_to_dmy,
    lookup_account_name,
    split_account_code,
    va_numeric_to_account_code,
)

router = APIRouter()

CHEQUE_STATUS_LABELS: Dict[str, str] = {
    "O": "เช็คในมือ",
    "E": "รอนำฝาก",
    "P": "นำฝากแล้ว",
    "H": "ระงับเช็ค",
}

PAYIN_LABELS: Dict[str, str] = {
    "L": "ในเขต",
    "U": "ต่างจังหวัด",
}

NOTE_TYPE_LABELS: Dict[str, str] = {
    "2": "ดราฟต์",
    "3": "เช็ค/ดราฟต์",
    "4": "อื่นๆ",
}


class Arm220ChequeKey(BaseModel):
    year_2d: int
    company_code: str
    branch_code: str
    doc_code: str
    doc_no: str
    seq_no: int


class Arm220PreviewGlRequest(BaseModel):
    items: List[Arm220ChequeKey]
    clear_date: str
    deposit_bank_code: Optional[str] = None
    payin_type: Optional[str] = None
    narrative: Optional[str] = None


class Arm220DepositRequest(BaseModel):
    items: List[Arm220ChequeKey]
    clear_date: str
    deposit_bank_code: Optional[str] = None
    payin_type: Optional[str] = None
    narrative: Optional[str] = None


class Arm220EditChequeRequest(BaseModel):
    key: Arm220ChequeKey
    cheque_status: str
    cheque_date: str
    payin_type: str
    bank_code: str
    cheque_no: str


class Arm220ReverseRequest(BaseModel):
    key: Arm220ChequeKey
    reason: Optional[str] = None


def _raise_err(msg: str, field: Optional[str] = None, status_code: int = 400) -> None:
    raise HTTPException(
        status_code=status_code,
        detail={"message": msg, "field": field} if field else msg,
    )


def parse_strict_dmy_to_yymmdd(date_str: Optional[str]) -> Optional[int]:
    """Strict calendar validation (AS/400 CHKDAY): DD/MM/YY, DD/MM/YYYY, or DDMMYY -> YYMMDD."""
    if not date_str or not str(date_str).strip():
        return None
    cleaned = str(date_str).strip().replace("-", "/").replace(".", "/")
    dd = mm = yy = 0
    if "/" in cleaned:
        parts = cleaned.split("/")
        if len(parts) != 3:
            return None
        try:
            dd = int(parts[0])
            mm = int(parts[1])
            yy_raw = int(parts[2])
            full_yr = (2000 + yy_raw) if yy_raw < 100 else (yy_raw - 543 if yy_raw > 2400 else yy_raw)
            yy = full_yr % 100
        except ValueError:
            return None
    elif len(cleaned) == 6 and cleaned.isdigit():
        dd = int(cleaned[0:2])
        mm = int(cleaned[2:4])
        yy = int(cleaned[4:6])
        full_yr = 2000 + yy
    else:
        return None

    try:
        datetime(full_yr, mm, dd)
    except ValueError:
        return None
    return yy * 10000 + mm * 100 + dd


def _validate_company_branch_bank(
    db: Session,
    company_code: Optional[str] = None,
    branch_code: Optional[str] = None,
    bank_code: Optional[str] = None,
) -> Dict[str, str]:
    """Validate against BIKCDE (0017=Company, 0283=Branch, 0086=Bank)."""
    out: Dict[str, str] = {}
    if company_code is not None:
        cmp_c = company_code.strip()[:2]
        r_cmp = db.execute(
            text("""
                SELECT TRIM("TNMCDE") AS tnm
                FROM iszdta."BIKCDE"
                WHERE "FMTCDE" = '1' AND TRIM("CIDCDE") = 'CM' AND TRIM("CNOCDE") = :c
                  AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') != 'I'
                LIMIT 1
            """),
            {"c": cmp_c},
        ).mappings().fetchone()
        if not r_cmp:
            _raise_err("ไม่พบรหัสบริษัทที่ระบุในระบบ", "company_code")
        out["company_name"] = str(r_cmp["tnm"] or cmp_c)

    if branch_code is not None and company_code is not None:
        cmp_c = company_code.strip()[:2]
        brn_c = branch_code.strip()[:2]
        r_brn = db.execute(
            text("""
                SELECT TRIM("TNMCDE") AS tnm
                FROM iszdta."BIKCDE"
                WHERE "FMTCDE" = '1' AND TRIM("CIDCDE") = 'BN' AND TRIM("CNOCDE") = :cb
                  AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') != 'I'
                LIMIT 1
            """),
            {"cb": f"{cmp_c}{brn_c}"},
        ).mappings().fetchone()
        if not r_brn:
            _raise_err("ไม่พบรหัสสาขาที่ระบุในบริษัทนี้", "branch_code")
        out["branch_name"] = str(r_brn["tnm"] or brn_c)

    if bank_code is not None:
        bk_c = bank_code.strip()[:3]
        if not bk_c:
            _raise_err("กรุณาระบุรหัสธนาคาร", "bank_code")
        r_bk = db.execute(
            text("""
                SELECT TRIM(COALESCE(NULLIF(TRIM("TNMCDE"), ''), "ENMCDE", '')) AS tnm
                FROM iszdta."BIKCDE"
                WHERE "FMTCDE" = '1' AND TRIM("CIDCDE") = 'BK' AND TRIM("CNOCDE") = :bk
                  AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') != 'I'
                LIMIT 1
            """),
            {"bk": bk_c},
        ).mappings().fetchone()
        if not r_bk:
            _raise_err("ไม่พบรหัสธนาคารที่ระบุในระบบ", "bank_code")
        out["bank_name"] = str(r_bk["tnm"] or bk_c)
    return out


def _resolve_arm220_gl_accounts(
    db: Session,
    company_code: str,
    branch_code: str,
    dept_code: str,
    idt_yymmdd: int,
    doc_no_str: str,
    cheque_bank_code: str,
    cheque_status: str,
    deposit_bank_code: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Exact GENGT1 (ARM220.src L861-957) with safe fallback for banks without ABBCDE='PND':
      - Credit (Cr.): Pending Cheque Account (from orig 401 GL or 0-2-50-00 / 0-2-80-00)
      - Debit  (Dr.): Deposit Bank Account (from BIKCDE PND VA2CDE or BIKCDE BK VA2CDE/VA1CDE)
    """
    cmp_c = (company_code or "99").strip()[:2]
    brn_c = (branch_code or "00").strip()[:2]
    dep_c = (dept_code or "00").strip()[:2].zfill(2)
    eff_bank = (deposit_bank_code or cheque_bank_code or "").strip()[:3]
    dno_clean = (doc_no_str or "").strip()
    dno_int = int(dno_clean) if dno_clean.isdigit() else 0
    yar_idt = (int(idt_yymmdd) // 10000) % 100 if idt_yymmdd and int(idt_yymmdd) > 0 else 0

    credit_acc = ""
    debit_acc = ""
    orig_pfx = f"{brn_c}{dep_c}"
    orig_gl_found = False

    if dno_int > 0:
        gt_row = db.execute(
            text("""
                SELECT TRIM("AGPGT1") AS agp, TRIM("ASGGT1") AS asg,
                       TRIM(COALESCE("ATPGT1", '')) AS atp, TRIM(COALESCE("ARNGT1", '')) AS arn,
                       TRIM(COALESCE("PFXGT1", '')) AS pfx
                FROM iszdta."GSKGT1"
                WHERE (:yar = 0 OR CAST(COALESCE("YARGT1", 0) AS INTEGER) = :yar)
                  AND TRIM("CMPGT1") = :cmp AND TRIM("BRNGT1") = :brn
                  AND TRIM("DCDGT1") = '401' AND "DNOGT1" = :dno
                  AND COALESCE(NULLIF(TRIM("STSGT1"), ''), 'A') != 'I'
                  AND TRIM(COALESCE("DCRGT1", '')) != 'C'
                ORDER BY "SEQGT1" ASC
                LIMIT 1
            """),
            {"yar": yar_idt, "cmp": cmp_c, "brn": brn_c, "dno": dno_int},
        ).mappings().fetchone()
        if gt_row and gt_row["agp"]:
            orig_gl_found = True
            credit_acc = f"{gt_row['agp']}-{gt_row['asg']}-{gt_row['atp'].zfill(2)}-{gt_row['arn'].zfill(2)}"
            if gt_row["pfx"]:
                orig_pfx = gt_row["pfx"]
            wbak = eff_bank
            if not deposit_bank_code:
                rt2_row = db.execute(
                    text("""
                        SELECT TRIM(COALESCE("BAKRT2", '')) AS bak
                        FROM iszdta."BIKRT2"
                        WHERE (:yar = 0 OR CAST(COALESCE("YARRT2", 0) AS INTEGER) = :yar)
                          AND TRIM("CMPRT2") = :cmp AND TRIM("BRNRT2") = :brn
                          AND TRIM("DCDRT2") = '171' AND TRIM("RGCRT2") = '401'
                          AND "RGDRT2" = :dno
                          AND COALESCE(NULLIF(TRIM("STSRT2"), ''), 'A') != 'I'
                        ORDER BY "SEQRT2" ASC
                        LIMIT 1
                    """),
                    {"yar": yar_idt, "cmp": cmp_c, "brn": brn_c, "dno": dno_int},
                ).mappings().fetchone()
                if rt2_row and rt2_row["bak"]:
                    wbak = rt2_row["bak"]
            va1_num = int("".join(ch for ch in credit_acc if ch.isdigit()) or "0")
            if wbak and va1_num > 0:
                pnd_row = db.execute(
                    text("""
                        SELECT "VA2CDE" AS va2
                        FROM iszdta."BIKCDE"
                        WHERE "FMTCDE" = '1' AND TRIM("ABBCDE") = 'PND'
                          AND "VA1CDE" = :va1 AND TRIM("CNOCDE") = :bk
                        LIMIT 1
                    """),
                    {"va1": va1_num, "bk": wbak},
                ).mappings().fetchone()
                if pnd_row and pnd_row["va2"]:
                    debit_acc = va_numeric_to_account_code(pnd_row["va2"], is_va2=True)

    if not debit_acc and eff_bank:
        bk_row = db.execute(
            text("""
                SELECT "VA1CDE" AS va1, "VA2CDE" AS va2
                FROM iszdta."BIKCDE"
                WHERE "FMTCDE" = '1' AND TRIM("CIDCDE") = 'BK' AND TRIM("CNOCDE") = :bk
                LIMIT 1
            """),
            {"bk": eff_bank},
        ).mappings().fetchone()
        if bk_row:
            va2_acc = va_numeric_to_account_code(bk_row["va2"], is_va2=True)
            va1_acc = va_numeric_to_account_code(bk_row["va1"], is_va2=False)
            debit_acc = va2_acc or va1_acc

    if not debit_acc:
        debit_acc = "0-2-11-10"

    if not credit_acc or credit_acc == debit_acc:
        credit_acc = "0-2-50-00" if (cheque_status or "").strip() == "O" else "0-2-80-00"
        if credit_acc == debit_acc:
            credit_acc = "0-2-50-00"

    return {
        "prefix_code": orig_pfx[:6] or f"{brn_c}{dep_c}",
        "debit_account_code": debit_acc,
        "debit_account_name": lookup_account_name(db, cmp_c, debit_acc),
        "credit_account_code": credit_acc,
        "credit_account_name": lookup_account_name(db, cmp_c, credit_acc),
        "orig_gl_found": orig_gl_found,
        "effective_bank": eff_bank,
    }


def _fetch_bikam1_by_key(db: Session, key: Arm220ChequeKey) -> Optional[Any]:
    return db.execute(
        text("""
            SELECT *
            FROM iszdta."BIKAM1"
            WHERE CAST("YARAM1" AS INTEGER) = :yar
              AND TRIM("CMPAM1") = :cmp
              AND TRIM("BRNAM1") = :brn
              AND TRIM("DCDAM1") = :dcd
              AND TRIM("DNOAM1") = :dno
              AND CAST("SEQAM1" AS INTEGER) = :seq
            LIMIT 1
        """),
        {
            "yar": int(key.year_2d),
            "cmp": key.company_code.strip()[:2],
            "brn": key.branch_code.strip()[:2],
            "dcd": key.doc_code.strip()[:3],
            "dno": key.doc_no.strip(),
            "seq": int(key.seq_no),
        },
    ).mappings().fetchone()


@router.get("/lookups")
def get_arm220_lookups(db: Session = Depends(get_db)) -> Dict[str, Any]:
    """ดึงข้อมูลตั้งต้นบริษัท สาขา ธนาคาร และสถานะเช็คจาก BIKCDE"""
    cmp_rows = db.execute(
        text("""
            SELECT TRIM("CNOCDE") AS code,
                   TRIM(COALESCE(NULLIF(TRIM("TNMCDE"), ''), "ENMCDE", '')) AS name
            FROM iszdta."BIKCDE"
            WHERE "FMTCDE" = '1' AND TRIM("CIDCDE") = 'CM'
              AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') != 'I'
            ORDER BY TRIM("CNOCDE") ASC
        """)
    ).mappings().fetchall()

    brn_rows = db.execute(
        text("""
            SELECT TRIM("CNOCDE") AS cno,
                   TRIM(COALESCE(NULLIF(TRIM("TNMCDE"), ''), "ENMCDE", '')) AS name
            FROM iszdta."BIKCDE"
            WHERE "FMTCDE" = '1' AND TRIM("CIDCDE") = 'BN'
              AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') != 'I'
            ORDER BY TRIM("CNOCDE") ASC
        """)
    ).mappings().fetchall()
    branches = []
    for r in brn_rows:
        cno = (r["cno"] or "").strip()
        if len(cno) >= 4:
            branches.append({
                "company_code": cno[:2],
                "code": cno[2:4],
                "name": r["name"] or cno[2:4],
            })

    bk_rows = db.execute(
        text("""
            SELECT TRIM("CNOCDE") AS code,
                   TRIM(COALESCE(NULLIF(TRIM("TNMCDE"), ''), "ENMCDE", '')) AS name,
                   TRIM(COALESCE("ABBCDE", '')) AS abb,
                   "VA1CDE" AS va1, "VA2CDE" AS va2
            FROM iszdta."BIKCDE"
            WHERE "FMTCDE" = '1' AND TRIM("CIDCDE") = 'BK'
              AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') != 'I'
            ORDER BY TRIM("CNOCDE") ASC
        """)
    ).mappings().fetchall()
    banks = []
    for r in bk_rows:
        acc = va_numeric_to_account_code(r["va2"], is_va2=True) or va_numeric_to_account_code(r["va1"], is_va2=False)
        banks.append({
            "code": r["code"],
            "name": r["name"] or r["code"],
            "account_code": acc,
            "is_pnd": r["abb"] == "PND",
        })

    return {
        "companies": [dict(r) for r in cmp_rows],
        "branches": branches,
        "banks": banks,
        "payin_types": [
            {"code": "L", "label": "ในเขต"},
            {"code": "U", "label": "ต่างจังหวัด"},
        ],
        "cheque_statuses": [
            {"code": "O", "label": "เช็คในมือ"},
            {"code": "E", "label": "รอนำฝาก"},
            {"code": "P", "label": "นำฝากแล้ว"},
            {"code": "H", "label": "ระงับเช็ค"},
        ],
    }


@router.get("/customers")
def search_arm220_customers(
    search: Optional[str] = Query(None),
    company_code: Optional[str] = Query("99"),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """ค้นหาลูกค้าผ่าน Single Source of Truth (BIKMAS + BIKCM1)"""
    items, total = fetch_master_customers(
        db,
        search=search,
        company_code=company_code,
        limit=limit,
        offset=offset,
        include_credit=False,
    )
    return {"items": items, "total": total}


_CUST_JOIN_SQL = """
LEFT JOIN iszdta."BIKCM1" cm ON TRIM(m."CNOAM1") = TRIM(cm."CNOCM1")
LEFT JOIN iszdta."BIKMAS" mas
  ON TRIM(COALESCE(NULLIF(TRIM(mas."ETYMAS"), ''), '1'))
     || LPAD(CAST(CAST(mas."EPNMAS" AS BIGINT) AS TEXT), 6, '0') = TRIM(m."CNOAM1")
LEFT JOIN LATERAL (
    SELECT TRIM(p."TNMCDE") AS prefix_th
    FROM iszdta."BIKCDE" p
    WHERE TRIM(p."CIDCDE") = 'PE' AND TRIM(p."CNOCDE") = TRIM(mas."PREMAS")
    LIMIT 1
) pe ON mas."EPNMAS" IS NOT NULL
"""

_CUST_NAME_EXPR = """
COALESCE(
    NULLIF(TRIM(cm."TNMCM1"), ''),
    NULLIF(TRIM(cm."ENMCM1"), ''),
    NULLIF(TRIM(CONCAT_WS(' ', NULLIF(pe.prefix_th, ''), NULLIF(TRIM(mas."FNMMAS"), ''), NULLIF(TRIM(mas."LNMMAS"), ''))), ''),
    TRIM(m."CNOAM1")
)
"""


@router.get("/cheques")
def list_arm220_cheques(
    tab: str = Query("pending"),
    company_code: Optional[str] = Query("ALL"),
    branch_code: Optional[str] = Query("ALL"),
    bank_code: Optional[str] = Query("ALL"),
    status: Optional[str] = Query("ALL"),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    customer_code: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(1000, ge=1, le=2000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """ดึงรายการเช็ครับครบกำหนด / ประวัติเช็คที่นำฝากแล้ว (BIKAM1 + BIKRT2 + GSKGT1)"""
    base_conds = ['TRIM(COALESCE(m."NTEAM1", \'\')) <> \'\'']
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if company_code and company_code.strip().upper() != "ALL":
        base_conds.append('TRIM(m."CMPAM1") = :cmp')
        params["cmp"] = company_code.strip()[:2]
    if branch_code and branch_code.strip().upper() != "ALL":
        base_conds.append('TRIM(m."BRNAM1") = :brn')
        params["brn"] = branch_code.strip()[:2]
    if bank_code and bank_code.strip().upper() != "ALL":
        base_conds.append('TRIM(m."BNKAM1") = :bnk')
        params["bnk"] = bank_code.strip()[:3]
    if customer_code and customer_code.strip():
        cno_clean = customer_code.strip().replace("-", "")[:7]
        base_conds.append('TRIM(m."CNOAM1") = :cno')
        params["cno"] = cno_clean
    if from_date and from_date.strip():
        fd = parse_strict_dmy_to_yymmdd(from_date)
        if fd:
            base_conds.append('CAST(COALESCE(m."CDTAM1", 0) AS INTEGER) >= :fdt')
            params["fdt"] = fd
    if to_date and to_date.strip():
        td = parse_strict_dmy_to_yymmdd(to_date)
        if td:
            base_conds.append('CAST(COALESCE(m."CDTAM1", 0) AS INTEGER) <= :tdt')
            params["tdt"] = td
    if search and search.strip():
        params["sq"] = f"%{search.strip()}%"
        base_conds.append(
            f'(m."NTEAM1" ILIKE :sq OR m."DNOAM1" ILIKE :sq OR m."CNOAM1" ILIKE :sq OR m."BNKAM1" ILIKE :sq OR ({_CUST_NAME_EXPR}) ILIKE :sq)'
        )

    base_where = " AND ".join(base_conds)
    counts_row = db.execute(
        text(f"""
            SELECT
                COUNT(*) FILTER (WHERE COALESCE(NULLIF(TRIM(m."STSAM1"), ''), 'A') = 'A' AND TRIM(COALESCE(m."CQSAM1", 'O')) IN ('O', 'E', 'H', '')) AS pending_count,
                COALESCE(SUM(m."AMTAM1") FILTER (WHERE COALESCE(NULLIF(TRIM(m."STSAM1"), ''), 'A') = 'A' AND TRIM(COALESCE(m."CQSAM1", 'O')) IN ('O', 'E', 'H', '')), 0) AS pending_amount,
                COUNT(*) FILTER (WHERE COALESCE(NULLIF(TRIM(m."STSAM1"), ''), 'A') = 'A' AND TRIM(COALESCE(m."CQSAM1", '')) = 'P') AS deposited_count,
                COALESCE(SUM(m."AMTAM1") FILTER (WHERE COALESCE(NULLIF(TRIM(m."STSAM1"), ''), 'A') = 'A' AND TRIM(COALESCE(m."CQSAM1", '')) = 'P'), 0) AS deposited_amount,
                COUNT(*) FILTER (WHERE TRIM(COALESCE(m."STSAM1", '')) = 'I') AS cancelled_count
            FROM iszdta."BIKAM1" m
            {_CUST_JOIN_SQL}
            WHERE {base_where}
        """),
        params,
    ).mappings().fetchone()

    tab_conds = list(base_conds)
    st_up = (status or "ALL").strip().upper()
    if st_up != "ALL":
        if st_up == "I":
            tab_conds.append('TRIM(COALESCE(m."STSAM1", \'\')) = \'I\'')
        else:
            tab_conds.append('COALESCE(NULLIF(TRIM(m."STSAM1"), \'\'), \'A\') = \'A\'')
            tab_conds.append('TRIM(COALESCE(m."CQSAM1", \'O\')) = :cqs')
            params["cqs"] = st_up
    elif tab == "pending":
        tab_conds.append('COALESCE(NULLIF(TRIM(m."STSAM1"), \'\'), \'A\') = \'A\'')
        tab_conds.append('TRIM(COALESCE(m."CQSAM1", \'O\')) IN (\'O\', \'E\', \'H\', \'\')')
    elif tab == "deposited":
        tab_conds.append('COALESCE(NULLIF(TRIM(m."STSAM1"), \'\'), \'A\') = \'A\'')
        tab_conds.append('TRIM(COALESCE(m."CQSAM1", \'\')) = \'P\'')

    tab_where = " AND ".join(tab_conds)
    tot_row = db.execute(
        text(f"""
            SELECT COUNT(*) AS cnt, COALESCE(SUM(m."AMTAM1"), 0) AS amt
            FROM iszdta."BIKAM1" m
            {_CUST_JOIN_SQL}
            WHERE {tab_where}
        """),
        params,
    ).mappings().fetchone()

    rows = db.execute(
        text(f"""
            SELECT
                CAST(COALESCE(m."YARAM1", 0) AS INTEGER) AS year_2d,
                TRIM(COALESCE(m."CMPAM1", '')) AS company_code,
                TRIM(COALESCE(cmp."TNMCDE", m."CMPAM1", '')) AS company_name,
                TRIM(COALESCE(m."BRNAM1", '')) AS branch_code,
                TRIM(COALESCE(brn."TNMCDE", m."BRNAM1", '')) AS branch_name,
                TRIM(COALESCE(m."DEPAM1", '00')) AS dept_code,
                TRIM(COALESCE(m."DCDAM1", '')) AS doc_code,
                TRIM(COALESCE(m."DNOAM1", '')) AS doc_no,
                CAST(COALESCE(m."SEQAM1", 1) AS INTEGER) AS seq_no,
                TRIM(COALESCE(m."CNOAM1", '')) AS customer_code,
                {_CUST_NAME_EXPR} AS customer_name,
                TRIM(COALESCE(m."NTEAM1", '')) AS cheque_no,
                CAST(COALESCE(m."CDTAM1", 0) AS INTEGER) AS cdt_num,
                CAST(COALESCE(m."SDTAM1", 0) AS INTEGER) AS sdt_num,
                CAST(COALESCE(m."IDTAM1", 0) AS INTEGER) AS idt_num,
                CAST(COALESCE(m."DDTAM1", 0) AS INTEGER) AS ddt_num,
                TRIM(COALESCE(m."BNKAM1", '')) AS bank_code,
                TRIM(COALESCE(NULLIF(TRIM(bk."TNMCDE"), ''), bk."ENMCDE", m."BNKAM1", '')) AS bank_name,
                TRIM(COALESCE(m."PAYAM1", 'L')) AS payin_type,
                TRIM(COALESCE(m."NTYAM1", '3')) AS note_type,
                TRIM(COALESCE(m."CQSAM1", 'O')) AS cheque_status,
                COALESCE(NULLIF(TRIM(m."STSAM1"), ''), 'A') AS doc_status,
                CAST(COALESCE(m."AMTAM1", 0) AS DOUBLE PRECISION) AS amount,
                CAST(COALESCE(rt2."IDTRT2", 0) AS INTEGER) AS rt2_clear_date,
                TRIM(COALESCE(rt2."BAKRT2", '')) AS deposit_bank_code,
                CAST(COALESCE(gt."DNOGT1", 0) AS INTEGER) AS gl_voucher_no,
                CAST(COALESCE(gt."YARGT1", 0) AS INTEGER) AS gl_year,
                CAST(COALESCE(gt."PRDGT1", 0) AS INTEGER) AS gl_period
            FROM iszdta."BIKAM1" m
            {_CUST_JOIN_SQL}
            LEFT JOIN iszdta."BIKCDE" cmp ON cmp."FMTCDE" = '1' AND TRIM(cmp."CIDCDE") = 'CM' AND TRIM(cmp."CNOCDE") = TRIM(m."CMPAM1")
            LEFT JOIN iszdta."BIKCDE" brn ON brn."FMTCDE" = '1' AND TRIM(brn."CIDCDE") = 'BN' AND TRIM(brn."CNOCDE") = TRIM(m."CMPAM1") || TRIM(m."BRNAM1")
            LEFT JOIN iszdta."BIKCDE" bk ON bk."FMTCDE" = '1' AND TRIM(bk."CIDCDE") = 'BK' AND TRIM(bk."CNOCDE") = TRIM(m."BNKAM1")
            LEFT JOIN LATERAL (
                SELECT r."IDTRT2", r."BAKRT2"
                FROM iszdta."BIKRT2" r
                WHERE TRIM(r."CMPRT2") = TRIM(m."CMPAM1") AND TRIM(r."BRNRT2") = TRIM(m."BRNAM1")
                  AND TRIM(r."DCDRT2") = TRIM(m."DCDAM1")
                  AND (CAST(CAST(r."DNORT2" AS BIGINT) AS TEXT) = NULLIF(LTRIM(TRIM(m."DNOAM1"), '0'), '')
                       OR TRIM(COALESCE(r."NOTRT2", '')) = TRIM(m."NTEAM1"))
                  AND TRIM(COALESCE(r."PTPRT2", '')) = 'U'
                  AND COALESCE(NULLIF(TRIM(r."STSRT2"), ''), 'A') != 'I'
                ORDER BY r."YARRT2" DESC, r."IDTRT2" DESC
                LIMIT 1
            ) rt2 ON TRUE
            LEFT JOIN LATERAL (
                SELECT g."DNOGT1", g."YARGT1", g."PRDGT1"
                FROM iszdta."GSKGT1" g
                WHERE TRIM(g."CMPGT1") = TRIM(m."CMPAM1") AND TRIM(g."BRNGT1") = TRIM(m."BRNAM1")
                  AND TRIM(g."DCDGT1") = '990'
                  AND COALESCE(NULLIF(TRIM(g."STSGT1"), ''), 'A') != 'I'
                  AND (TRIM(COALESCE(g."CHQGT1", '')) = TRIM(m."NTEAM1") OR TRIM(COALESCE(g."RNOGT1", '')) = TRIM(m."DNOAM1"))
                ORDER BY g."YARGT1" DESC, g."DNOGT1" DESC
                LIMIT 1
            ) gt ON TRUE
            WHERE {tab_where}
            ORDER BY m."CDTAM1" DESC, m."YARAM1" DESC, m."DNOAM1" DESC, m."SEQAM1" ASC
            LIMIT :limit OFFSET :offset
        """),
        params,
    ).mappings().fetchall()

    items: List[Dict[str, Any]] = []
    for r in rows:
        cqs = r["cheque_status"] or "O"
        dst = r["doc_status"] or "A"
        payin = r["payin_type"] if r["payin_type"] in ("L", "U") else "L"
        nty = r["note_type"] or "3"
        orig_cdt = r["sdt_num"] if (cqs == "P" and r["sdt_num"] > 0) else r["cdt_num"]
        clr_num = r["rt2_clear_date"] if r["rt2_clear_date"] > 0 else (r["cdt_num"] if cqs == "P" else 0)
        items.append({
            "year_2d": int(r["year_2d"]),
            "company_code": r["company_code"],
            "company_name": r["company_name"],
            "branch_code": r["branch_code"],
            "branch_name": r["branch_name"],
            "dept_code": r["dept_code"],
            "doc_code": r["doc_code"],
            "doc_no": r["doc_no"],
            "seq_no": int(r["seq_no"]),
            "customer_code": r["customer_code"],
            "customer_name": r["customer_name"],
            "cheque_no": r["cheque_no"],
            "cheque_date_num": int(orig_cdt),
            "cheque_date": format_yymmdd_to_dmy(orig_cdt),
            "clear_date_num": int(clr_num),
            "clear_date": format_yymmdd_to_dmy(clr_num),
            "receipt_date_num": int(r["idt_num"]),
            "receipt_date": format_yymmdd_to_dmy(r["idt_num"]),
            "due_date": format_yymmdd_to_dmy(r["ddt_num"]),
            "bank_code": r["bank_code"],
            "bank_name": r["bank_name"],
            "deposit_bank_code": r["deposit_bank_code"] or r["bank_code"],
            "payin_type": payin,
            "payin_label": PAYIN_LABELS.get(payin, "ในเขต"),
            "note_type": nty,
            "note_type_label": NOTE_TYPE_LABELS.get(nty, "เช็ค/ดราฟต์"),
            "cheque_status": cqs,
            "cheque_status_label": "ยกเลิก" if dst == "I" else CHEQUE_STATUS_LABELS.get(cqs, "รอนำฝาก"),
            "doc_status": dst,
            "amount": float(r["amount"] or 0),
            "gl_voucher_no": int(r["gl_voucher_no"] or 0),
            "gl_year": int(r["gl_year"] or 0),
            "gl_period": int(r["gl_period"] or 0),
        })

    return {
        "items": items,
        "total": int(tot_row["cnt"] if tot_row else 0),
        "total_amount": float(tot_row["amt"] if tot_row else 0),
        "counts": {
            "pending_count": int(counts_row["pending_count"] or 0) if counts_row else 0,
            "pending_amount": float(counts_row["pending_amount"] or 0) if counts_row else 0.0,
            "deposited_count": int(counts_row["deposited_count"] or 0) if counts_row else 0,
            "deposited_amount": float(counts_row["deposited_amount"] or 0) if counts_row else 0.0,
            "cancelled_count": int(counts_row["cancelled_count"] or 0) if counts_row else 0,
        },
    }


@router.get("/gl-entries")
def list_arm220_gl_entries(
    company_code: Optional[str] = Query("ALL"),
    branch_code: Optional[str] = Query("ALL"),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    voucher_no: Optional[int] = Query(None),
    cheque_no: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=2000),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """ดึงรายการลงบัญชีแยกประเภทจากการนำฝากเช็ค (ใบสำคัญ 990)"""
    conds = [
        'TRIM(g."DCDGT1") = \'990\'',
        'COALESCE(NULLIF(TRIM(g."STSGT1"), \'\'), \'A\') != \'I\'',
    ]
    params: Dict[str, Any] = {"limit": limit}
    if company_code and company_code.strip().upper() != "ALL":
        conds.append('TRIM(g."CMPGT1") = :cmp')
        params["cmp"] = company_code.strip()[:2]
    if branch_code and branch_code.strip().upper() != "ALL":
        conds.append('TRIM(g."BRNGT1") = :brn')
        params["brn"] = branch_code.strip()[:2]
    if voucher_no and voucher_no > 0:
        conds.append('CAST(g."DNOGT1" AS INTEGER) = :vno')
        params["vno"] = int(voucher_no)
    if cheque_no and cheque_no.strip():
        conds.append('TRIM(COALESCE(g."CHQGT1", \'\')) = :chq')
        params["chq"] = cheque_no.strip()
    if from_date and from_date.strip():
        fd = parse_strict_dmy_to_yymmdd(from_date)
        if fd:
            conds.append('CAST(COALESCE(g."DDTGT1", 0) AS INTEGER) >= :fdt')
            params["fdt"] = fd
    if to_date and to_date.strip():
        td = parse_strict_dmy_to_yymmdd(to_date)
        if td:
            conds.append('CAST(COALESCE(g."DDTGT1", 0) AS INTEGER) <= :tdt')
            params["tdt"] = td
    if search and search.strip():
        params["sq"] = f"%{search.strip()}%"
        conds.append(
            '(CAST(g."DNOGT1" AS TEXT) ILIKE :sq OR g."CHQGT1" ILIKE :sq OR g."RNOGT1" ILIKE :sq OR g."NARGT1" ILIKE :sq OR g."RVCGT1" ILIKE :sq)'
        )

    rows = db.execute(
        text(f"""
            SELECT
                CAST(COALESCE(g."YARGT1", 0) AS INTEGER) AS year_2d,
                TRIM(COALESCE(g."CMPGT1", '')) AS company_code,
                TRIM(COALESCE(g."BRNGT1", '')) AS branch_code,
                CAST(COALESCE(g."PRDGT1", 0) AS INTEGER) AS period_no,
                TRIM(COALESCE(g."DCDGT1", '')) AS doc_code,
                CAST(COALESCE(g."DNOGT1", 0) AS INTEGER) AS voucher_no,
                CAST(COALESCE(g."SEQGT1", 0) AS INTEGER) AS seq_no,
                CAST(COALESCE(g."DDTGT1", 0) AS INTEGER) AS post_date_num,
                TRIM(COALESCE(g."PFXGT1", '')) AS prefix_code,
                TRIM(COALESCE(g."AGPGT1", '0')) || '-' || TRIM(COALESCE(g."ASGGT1", '0'))
                  || '-' || LPAD(TRIM(COALESCE(g."ATPGT1", '0')), 2, '0')
                  || '-' || LPAD(TRIM(COALESCE(g."ARNGT1", '0')), 2, '0') AS account_code,
                TRIM(COALESCE(ac."TNMAC1", '')) AS account_name,
                TRIM(COALESCE(g."DCRGT1", 'D')) AS debit_credit,
                CAST(COALESCE(g."AMTGT1", 0) AS DOUBLE PRECISION) AS amount,
                TRIM(COALESCE(g."CHQGT1", '')) AS cheque_no,
                TRIM(COALESCE(g."RVCGT1", '')) AS customer_code,
                TRIM(COALESCE(g."RCDGT1", '')) AS ref_doc_code,
                TRIM(COALESCE(g."RNOGT1", '')) AS ref_doc_no,
                TRIM(COALESCE(g."NARGT1", '')) AS narrative
            FROM iszdta."GSKGT1" g
            LEFT JOIN LATERAL (
                SELECT a."TNMAC1"
                FROM iszdta."GSKAC1" a
                WHERE TRIM(COALESCE(a."AGPAC1", '')) = TRIM(COALESCE(g."AGPGT1", ''))
                  AND TRIM(COALESCE(a."ASGAC1", '')) = TRIM(COALESCE(g."ASGGT1", ''))
                  AND LPAD(TRIM(COALESCE(a."ATPAC1", '')), 2, '0') = LPAD(TRIM(COALESCE(g."ATPGT1", '')), 2, '0')
                  AND LPAD(TRIM(COALESCE(a."ARNAC1", '')), 2, '0') = LPAD(TRIM(COALESCE(g."ARNGT1", '')), 2, '0')
                ORDER BY CASE WHEN TRIM(a."CMPAC1") = TRIM(g."CMPGT1") THEN 0 ELSE 1 END
                LIMIT 1
            ) ac ON TRUE
            WHERE {" AND ".join(conds)}
            ORDER BY g."YARGT1" DESC, g."DDTGT1" DESC, g."DNOGT1" DESC, g."SEQGT1" ASC
            LIMIT :limit
        """),
        params,
    ).mappings().fetchall()

    items: List[Dict[str, Any]] = []
    debit_total = 0.0
    credit_total = 0.0
    for r in rows:
        amt = float(r["amount"] or 0)
        dcr = (r["debit_credit"] or "D").upper()
        dr = amt if dcr == "D" else 0.0
        cr = amt if dcr == "C" else 0.0
        debit_total += dr
        credit_total += cr
        items.append({
            "year_2d": int(r["year_2d"]),
            "company_code": r["company_code"],
            "branch_code": r["branch_code"],
            "period_no": int(r["period_no"]),
            "doc_code": r["doc_code"],
            "voucher_no": int(r["voucher_no"]),
            "seq_no": int(r["seq_no"]),
            "post_date": format_yymmdd_to_dmy(r["post_date_num"]),
            "prefix_code": r["prefix_code"],
            "account_code": r["account_code"],
            "account_name": r["account_name"] or lookup_account_name(db, r["company_code"], r["account_code"]),
            "debit_credit": dcr,
            "debit_amount": dr,
            "credit_amount": cr,
            "cheque_no": r["cheque_no"],
            "customer_code": r["customer_code"],
            "ref_doc_code": r["ref_doc_code"],
            "ref_doc_no": r["ref_doc_no"],
            "narrative": r["narrative"],
        })

    return {
        "items": items,
        "total": len(items),
        "debit_total": round(debit_total, 2),
        "credit_total": round(credit_total, 2),
        "is_balanced": round(debit_total, 2) == round(credit_total, 2),
    }


@router.post("/preview-gl")
def preview_arm220_gl(
    req: Arm220PreviewGlRequest,
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """พรีวิวคู่บัญชีแยกประเภท (990) ก่อนกดยืนยันนำฝาก"""
    clear_yymmdd = parse_strict_dmy_to_yymmdd(req.clear_date)
    if not clear_yymmdd:
        _raise_err("กรุณาระบุวันที่นำฝากเช็คให้ถูกต้อง (วว/ดด/ปป)", "clear_date")
    if not req.items:
        _raise_err("กรุณาเลือกเช็ครับที่ต้องการนำฝากอย่างน้อย 1 ฉบับ", "items")

    dep_bank = (req.deposit_bank_code or "").strip()[:3] or None
    if dep_bank:
        _validate_company_branch_bank(db, bank_code=dep_bank)

    gl_lines: List[Dict[str, Any]] = []
    debit_total = 0.0
    credit_total = 0.0
    next_vou_map: Dict[Tuple[str, str], int] = {}

    for item in req.items:
        row = _fetch_bikam1_by_key(db, item)
        if not row:
            _raise_err("ไม่พบรายการเช็ครับที่ระบุตามเงื่อนไขที่เลือก", "items")
        cmp_c = (row["CMPAM1"] or "").strip()
        brn_c = (row["BRNAM1"] or "").strip()
        dep_c = (row["DEPAM1"] or "00").strip()
        amt = float(row["AMTAM1"] or 0)
        chq_no = (row["NTEAM1"] or "").strip()
        cno = (row["CNOAM1"] or "").strip()
        dno = (row["DNOAM1"] or "").strip()
        idt = int(row["IDTAM1"] or 0)
        bnk = (row["BNKAM1"] or "").strip()
        cqs = (row["CQSAM1"] or "O").strip()

        if (cmp_c, brn_c) not in next_vou_map:
            next_vou_map[(cmp_c, brn_c)] = allocate_biknb1_990(db, cmp_c, brn_c, clear_yymmdd, commit_increment=False)

        acc_info = _resolve_arm220_gl_accounts(db, cmp_c, brn_c, dep_c, idt, dno, bnk, cqs, dep_bank)
        nar = (req.narrative or f"นำฝากเช็คเลขที่ {chq_no} ({acc_info['effective_bank']})").strip()[:60]
        vno = next_vou_map[(cmp_c, brn_c)]

        gl_lines.append({
            "voucher_no": vno,
            "seq_no": len(gl_lines) + 1,
            "prefix_code": acc_info["prefix_code"],
            "account_code": acc_info["debit_account_code"],
            "account_name": acc_info["debit_account_name"],
            "debit_credit": "D",
            "debit_amount": amt,
            "credit_amount": 0.0,
            "cheque_no": chq_no,
            "customer_code": cno,
            "narrative": nar,
        })
        gl_lines.append({
            "voucher_no": vno,
            "seq_no": len(gl_lines) + 1,
            "prefix_code": acc_info["prefix_code"],
            "account_code": acc_info["credit_account_code"],
            "account_name": acc_info["credit_account_name"],
            "debit_credit": "C",
            "debit_amount": 0.0,
            "credit_amount": amt,
            "cheque_no": chq_no,
            "customer_code": cno,
            "narrative": nar,
        })
        debit_total += amt
        credit_total += amt

    return {
        "clear_date": format_yymmdd_to_dmy(clear_yymmdd),
        "voucher_nos": [
            {"company_code": k[0], "branch_code": k[1], "voucher_no": v}
            for k, v in next_vou_map.items()
        ],
        "gl_lines": gl_lines,
        "debit_total": round(debit_total, 2),
        "credit_total": round(credit_total, 2),
        "is_balanced": round(debit_total, 2) == round(credit_total, 2),
    }


def _upsert_gl_entry(
    db: Session,
    table_name: str,
    sfx: str,
    params: Dict[str, Any],
) -> None:
    """UPSERT a single GL row into GSKGT1 or GSKGMM by composite key (YAR, CMP, BRN, PRD, DCD, DNO, SEQ)."""
    exists = db.execute(
        text(f"""
            SELECT 1 FROM iszdta."{table_name}"
            WHERE CAST("YAR{sfx}" AS INTEGER) = :yar
              AND TRIM("CMP{sfx}") = :cmp
              AND TRIM("BRN{sfx}") = :brn
              AND CAST("PRD{sfx}" AS INTEGER) = :prd
              AND TRIM("DCD{sfx}") = :dcd
              AND CAST("DNO{sfx}" AS INTEGER) = :dno
              AND CAST("SEQ{sfx}" AS INTEGER) = :seq
            LIMIT 1
        """),
        params,
    ).fetchone()

    if exists:
        db.execute(
            text(f"""
                UPDATE iszdta."{table_name}"
                SET "STS{sfx}" = 'A',
                    "DDT{sfx}" = :ddt,
                    "NAR{sfx}" = :nar,
                    "RVC{sfx}" = :rvc,
                    "RCD{sfx}" = :rcd,
                    "RNO{sfx}" = :rno,
                    "RSQ{sfx}" = :rsq,
                    "RDT{sfx}" = :rdt,
                    "PFX{sfx}" = :pfx,
                    "AGP{sfx}" = :agp,
                    "ASG{sfx}" = :asg,
                    "ATP{sfx}" = :atp,
                    "ARN{sfx}" = :arn,
                    "DCR{sfx}" = :dcr,
                    "AMT{sfx}" = :amt,
                    "CHQ{sfx}" = :chq,
                    "VAT{sfx}" = '',
                    "LNK{sfx}" = 'Y'
                WHERE CAST("YAR{sfx}" AS INTEGER) = :yar
                  AND TRIM("CMP{sfx}") = :cmp
                  AND TRIM("BRN{sfx}") = :brn
                  AND CAST("PRD{sfx}" AS INTEGER) = :prd
                  AND TRIM("DCD{sfx}") = :dcd
                  AND CAST("DNO{sfx}" AS INTEGER) = :dno
                  AND CAST("SEQ{sfx}" AS INTEGER) = :seq
            """),
            params,
        )
    else:
        db.execute(
            text(f"""
                INSERT INTO iszdta."{table_name}" (
                    "STS{sfx}", "YAR{sfx}", "CMP{sfx}", "BRN{sfx}", "PRD{sfx}",
                    "DCD{sfx}", "DNO{sfx}", "SEQ{sfx}", "BAT{sfx}", "DDT{sfx}",
                    "NAR{sfx}", "RVC{sfx}", "RCD{sfx}", "RNO{sfx}", "RSQ{sfx}",
                    "RDT{sfx}", "PFX{sfx}", "AGP{sfx}", "ASG{sfx}", "ATP{sfx}",
                    "ARN{sfx}", "DCR{sfx}", "AMT{sfx}", "CHQ{sfx}", "BNOGT1",
                    "VAT{sfx}", "LNK{sfx}"
                ) VALUES (
                    'A', :yar, :cmp, :brn, :prd,
                    :dcd, :dno, :seq, 0, :ddt,
                    :nar, :rvc, :rcd, :rno, :rsq,
                    :rdt, :pfx, :agp, :asg, :atp,
                    :arn, :dcr, :amt, :chq, 0,
                    '', 'Y'
                )
            """.replace('"BNOGT1"', f'"BNO{sfx}"')),
            params,
        )


@router.post("/deposit")
def deposit_arm220_cheques(
    req: Arm220DepositRequest,
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """
    นำฝากเช็คเข้าบัญชีเมื่อครบกำหนด (EDIT02 + EDIT03 + GENGT1 + GENVOU):
      1) อัปเดต BIKAM1 (PRTAM1='N', PRCAM1='P', CQSAM1='P', SDTAM1=orig, CDTAM1=clear_date)
      2) อัปเดต BIKAM3 (UNCAM3 -= amt, MRCAM3 += amt)
      3) UPSERT BIKRT2 (PTPRT2='U', IDTRT2=clear_date, DDTRT2=DDTAM1)
      4) ออกเลขใบสำคัญ 990 จาก BIKNB1 (N01NB1..N12NB1) และลงคู่บัญชีสมดุลใน GSKGT1 + GSKGMM
    """
    clear_yymmdd = parse_strict_dmy_to_yymmdd(req.clear_date)
    if not clear_yymmdd:
        _raise_err("กรุณาระบุวันที่นำฝากเช็คให้ถูกต้อง (วว/ดด/ปป)", "clear_date")
    if not req.items:
        _raise_err("กรุณาเลือกเช็ครับที่ต้องการนำฝากอย่างน้อย 1 ฉบับ", "items")

    if req.payin_type and req.payin_type.strip().upper() not in ("L", "U"):
        _raise_err("ประเภทการนำฝากต้องเป็น ในเขต หรือ ต่างจังหวัด เท่านั้น", "payin_type")

    dep_bank = (req.deposit_bank_code or "").strip()[:3] or None
    if dep_bank:
        _validate_company_branch_bank(db, bank_code=dep_bank)

    y1, m1 = extract_year_month(clear_yymmdd)

    try:
        locked_rows: List[Tuple[Arm220ChequeKey, Any]] = []
        for item in req.items:
            row = _fetch_bikam1_by_key(db, item)
            if not row:
                _raise_err("ไม่พบรายการเช็ครับที่ระบุตามเงื่อนไขที่เลือก", "items")
            if (row["STSAM1"] or "A").strip() == "I":
                _raise_err(f"เช็คเลขที่ {(row['NTEAM1'] or '').strip()} ถูกยกเลิกแล้ว ไม่สามารถนำฝากได้", "items")
            if (row["CQSAM1"] or "").strip() == "P":
                _raise_err(f"เช็คเลขที่ {(row['NTEAM1'] or '').strip()} นำฝากเข้าบัญชีแล้ว", "items")

            cmp_c = (row["CMPAM1"] or "").strip()
            brn_c = (row["BRNAM1"] or "").strip()
            eff_payin = (req.payin_type or row["PAYAM1"] or "L").strip().upper()
            if eff_payin not in ("L", "U"):
                _raise_err("ประเภทการนำฝากต้องเป็น ในเขต หรือ ต่างจังหวัด เท่านั้น", "payin_type")
            eff_bk = dep_bank or (row["BNKAM1"] or "").strip()
            _validate_company_branch_bank(db, company_code=cmp_c, branch_code=brn_c, bank_code=eff_bk)
            locked_rows.append((item, row))

        vou_map: Dict[Tuple[str, str], int] = {}
        seq_map: Dict[Tuple[str, str], int] = {}
        gl_lines_out: List[Dict[str, Any]] = []
        deposited_cheques: List[Dict[str, Any]] = []
        total_dr = 0.0
        total_cr = 0.0

        for item, row in locked_rows:
            cmp_c = (row["CMPAM1"] or "").strip()[:2]
            brn_c = (row["BRNAM1"] or "").strip()[:2]
            dep_c = (row["DEPAM1"] or "00").strip()[:2]
            dcd = (row["DCDAM1"] or "").strip()[:3]
            dno_str = (row["DNOAM1"] or "").strip()
            dno_int = int(dno_str) % 1000000 if dno_str.isdigit() else 0
            cno = (row["CNOAM1"] or "").strip()[:7]
            amt = float(row["AMTAM1"] or 0)
            chq_no = (row["NTEAM1"] or "").strip()[:8]
            nty = (row["NTYAM1"] or "3").strip()[:1]
            idt = int(row["IDTAM1"] or 0)
            ddt = int(row["DDTAM1"] or 0)
            orig_cdt = int(row["CDTAM1"] or 0)
            eff_payin = (req.payin_type or row["PAYAM1"] or "L").strip().upper()[:1]
            orig_bank = (row["BNKAM1"] or "").strip()[:3]
            eff_bank = (dep_bank or orig_bank)[:3]
            cqs_old = (row["CQSAM1"] or "O").strip()

            # 1. EDIT03 -> UPDATE BIKAM1
            db.execute(
                text("""
                    UPDATE iszdta."BIKAM1"
                    SET "PRTAM1" = 'N',
                        "PRCAM1" = 'P',
                        "CQSAM1" = 'P',
                        "SDTAM1" = CASE WHEN COALESCE("SDTAM1", 0) = 0 THEN "CDTAM1" ELSE "SDTAM1" END,
                        "CDTAM1" = :clr_dt,
                        "PAYAM1" = :payin
                    WHERE CAST("YARAM1" AS INTEGER) = :yar
                      AND TRIM("CMPAM1") = :cmp AND TRIM("BRNAM1") = :brn
                      AND TRIM("DCDAM1") = :dcd AND TRIM("DNOAM1") = :dno
                      AND CAST("SEQAM1" AS INTEGER) = :seq
                """),
                {
                    "clr_dt": clear_yymmdd,
                    "payin": eff_payin,
                    "yar": int(item.year_2d),
                    "cmp": cmp_c,
                    "brn": brn_c,
                    "dcd": dcd,
                    "dno": dno_str,
                    "seq": int(item.seq_no),
                },
            )

            # 2. EDIT03 -> UPDATE BIKAM3
            db.execute(
                text("""
                    UPDATE iszdta."BIKAM3"
                    SET "UNCAM3" = COALESCE("UNCAM3", 0) - :amt,
                        "MRCAM3" = COALESCE("MRCAM3", 0) + :amt
                    WHERE TRIM("CNOAM3") = :cno
                      AND TRIM("ACCAM3") = :acc
                """),
                {"amt": amt, "cno": cno, "acc": f"{cmp_c}{dep_c}"},
            )
            # 3. EDIT03 -> UPSERT BIKRT2
            cust = resolve_master_customer(db, cno) or {}
            rt2_params = {
                "yar": y1,
                "cmp": cmp_c,
                "brn": brn_c,
                "dcd": dcd,
                "dno": dno_int,
                "seq": 1,
                "cno": cno,
                "dep": dep_c,
                "amt": amt,
                "pin": eff_payin,
                "bak": eff_bank,
                "not_no": chq_no,
                "nty": nty,
                "idt": clear_yymmdd,
                "ddt": ddt,
                "reg": (cust.get("reg") or "")[:1],
                "are": (cust.get("are") or "")[:1],
                "sub": (cust.get("sub") or "")[:1],
                "amp": (cust.get("amp") or "")[:2],
                "ctp": (cust.get("ctp") or "")[:2],
                "cps": (cust.get("cps") or "")[:3],
            }
            rt2_exists = db.execute(
                text("""
                    SELECT 1 FROM iszdta."BIKRT2"
                    WHERE CAST("YARRT2" AS INTEGER) = :yar AND TRIM("CMPRT2") = :cmp
                      AND TRIM("BRNRT2") = :brn AND TRIM("DCDRT2") = :dcd
                      AND CAST("DNORT2" AS INTEGER) = :dno AND CAST("SEQRT2" AS INTEGER) = :seq
                    LIMIT 1
                """),
                rt2_params,
            ).fetchone()
            if rt2_exists:
                db.execute(
                    text("""
                        UPDATE iszdta."BIKRT2"
                        SET "STSRT2" = 'A', "CNORT2" = :cno, "DEPRT2" = :dep, "PTPRT2" = 'U',
                            "CYTRT2" = 'BHT', "CYRRT2" = 1, "ATPRT2" = 'C', "CATRT2" = :amt,
                            "AMTRT2" = :amt, "PINRT2" = :pin, "BAKRT2" = :bak, "NOTRT2" = :not_no,
                            "NTYRT2" = :nty, "IDTRT2" = :idt, "DDTRT2" = :ddt,
                            "REGRT2" = :reg, "ARERT2" = :are, "SUBRT2" = :sub,
                            "AMPRT2" = :amp, "CTPRT2" = :ctp, "CPSRT2" = :cps
                        WHERE CAST("YARRT2" AS INTEGER) = :yar AND TRIM("CMPRT2") = :cmp
                          AND TRIM("BRNRT2") = :brn AND TRIM("DCDRT2") = :dcd
                          AND CAST("DNORT2" AS INTEGER) = :dno AND CAST("SEQRT2" AS INTEGER) = :seq
                    """),
                    rt2_params,
                )
            else:
                db.execute(
                    text("""
                        INSERT INTO iszdta."BIKRT2" (
                            "STSRT2", "YARRT2", "CMPRT2", "BRNRT2", "CNORT2",
                            "DEPRT2", "PTPRT2", "DCDRT2", "DNORT2", "SEQRT2",
                            "CYTRT2", "CYRRT2", "ATPRT2", "CATRT2",
                            "AMTRT2", "PINRT2", "BAKRT2", "NOTRT2", "NTYRT2",
                            "IDTRT2", "DDTRT2", "REGRT2", "ARERT2", "SUBRT2",
                            "AMPRT2", "CTPRT2", "CPSRT2"
                        ) VALUES (
                            'A', :yar, :cmp, :brn, :cno,
                            :dep, 'U', :dcd, :dno, :seq,
                            'BHT', 1, 'C', :amt,
                            :amt, :pin, :bak, :not_no, :nty,
                            :idt, :ddt, :reg, :are, :sub,
                            :amp, :ctp, :cps
                        )
                    """),
                    rt2_params,
                )

            # 4. GENVOU (BIKNB1 '990') + GENGT1 (GSKGT1 & GSKGMM)
            cb_key = (cmp_c, brn_c)
            if cb_key not in vou_map:
                vou_no = allocate_biknb1_990(db, cmp_c, brn_c, clear_yymmdd, commit_increment=True)
                vou_map[cb_key] = vou_no
                max_seq = db.execute(
                    text("""
                        SELECT COALESCE(MAX("SEQGT1"), 0) FROM iszdta."GSKGT1"
                        WHERE CAST("YARGT1" AS INTEGER) = :yar AND TRIM("CMPGT1") = :cmp
                          AND TRIM("BRNGT1") = :brn AND CAST("PRDGT1" AS INTEGER) = :prd
                          AND TRIM("DCDGT1") = '990' AND CAST("DNOGT1" AS INTEGER) = :dno
                    """),
                    {"yar": y1, "cmp": cmp_c, "brn": brn_c, "prd": m1, "dno": vou_no},
                ).scalar() or 0
                seq_map[cb_key] = int(max_seq)

            vou_no = vou_map[cb_key]
            acc_info = _resolve_arm220_gl_accounts(
                db, cmp_c, brn_c, dep_c, idt, dno_str, orig_bank, cqs_old, dep_bank
            )
            nar = (req.narrative or f"นำฝากเช็คเลขที่ {chq_no} ({eff_bank})").strip()[:60]

            for dcr, acc_code, acc_name in (
                ("C", acc_info["credit_account_code"], acc_info["credit_account_name"]),
                ("D", acc_info["debit_account_code"], acc_info["debit_account_name"]),
            ):
                seq_map[cb_key] += 1
                seq_no = seq_map[cb_key]
                agp, asg, atp, arn = split_account_code(acc_code)
                gl_params = {
                    "yar": y1,
                    "cmp": cmp_c,
                    "brn": brn_c,
                    "prd": m1,
                    "dcd": "990",
                    "dno": vou_no,
                    "seq": seq_no,
                    "ddt": clear_yymmdd,
                    "nar": nar,
                    "rvc": cno,
                    "rcd": dcd,
                    "rno": dno_str[:15],
                    "rsq": int(item.seq_no),
                    "rdt": idt,
                    "pfx": acc_info["prefix_code"][:6],
                    "agp": agp,
                    "asg": asg,
                    "atp": atp,
                    "arn": arn,
                    "dcr": dcr,
                    "amt": amt,
                    "chq": chq_no[:12],
                }
                _upsert_gl_entry(db, "GSKGT1", "GT1", gl_params)
                _upsert_gl_entry(db, "GSKGMM", "GMM", gl_params)
                gl_lines_out.append({
                    "voucher_no": vou_no,
                    "seq_no": seq_no,
                    "prefix_code": acc_info["prefix_code"],
                    "account_code": acc_code,
                    "account_name": acc_name,
                    "debit_credit": dcr,
                    "debit_amount": amt if dcr == "D" else 0.0,
                    "credit_amount": amt if dcr == "C" else 0.0,
                    "cheque_no": chq_no,
                    "customer_code": cno,
                    "narrative": nar,
                })
                if dcr == "D":
                    total_dr += amt
                else:
                    total_cr += amt

            deposited_cheques.append({
                "cheque_no": chq_no,
                "doc_no": dno_str,
                "customer_code": cno,
                "customer_name": cust.get("tnm") or cno,
                "orig_cheque_date": format_yymmdd_to_dmy(orig_cdt),
                "clear_date": format_yymmdd_to_dmy(clear_yymmdd),
                "bank_code": eff_bank,
                "payin_type": eff_payin,
                "amount": amt,
                "gl_voucher_no": vou_no,
            })

        if round(total_dr, 2) != round(total_cr, 2):
            _raise_err("ยอดเดบิตและเครดิตไม่สมดุล ไม่สามารถบันทึกบัญชีได้")

        db.commit()
    except HTTPException:
        db.rollback()
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"ไม่สามารถบันทึกนำฝากเช็คได้: {exc}")

    return {
        "success": True,
        "message": f"นำฝากเช็คเข้าบัญชีจำนวน {len(deposited_cheques)} ฉบับเรียบร้อยแล้ว",
        "clear_date": format_yymmdd_to_dmy(clear_yymmdd),
        "voucher_nos": [{"company_code": k[0], "branch_code": k[1], "voucher_no": v} for k, v in vou_map.items()],
        "cheques": deposited_cheques,
        "gl_lines": gl_lines_out,
        "total_amount": round(total_dr, 2),
    }


@router.put("/cheque")
def edit_arm220_cheque(
    req: Arm220EditChequeRequest,
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """
    แก้ไขข้อมูลเช็ค (SCRN04 -> SCRN05 / EDIT04 + EDIT05):
      - ตรวจสถานะเช็ค (0088: E/O/P/H), วันที่เช็ค (0084), ประเภทนำฝาก (0085: L/U), ธนาคาร (0086)
      - อัปเดต BIKAM1 และ BIKAM2 ทุกแถวที่ STSAM2='A' ของเอกสารเดียวกัน
    """
    cqs = (req.cheque_status or "").strip().upper()
    if cqs not in ("E", "O", "P", "H"):
        _raise_err("สถานะเช็คไม่ถูกต้อง (ต้องเป็น รอนำฝาก, เช็คในมือ, นำฝากแล้ว หรือ ระงับเช็ค)", "cheque_status")

    cdt_num = parse_strict_dmy_to_yymmdd(req.cheque_date)
    if not cdt_num:
        _raise_err("กรุณาระบุวันที่หน้าเช็คให้ถูกต้อง (วว/ดด/ปป)", "cheque_date")

    payin = (req.payin_type or "").strip().upper()
    if payin not in ("L", "U"):
        _raise_err("ประเภทการนำฝากต้องเป็น ในเขต หรือ ต่างจังหวัด เท่านั้น", "payin_type")

    bk_c = (req.bank_code or "").strip()[:3]
    _validate_company_branch_bank(db, bank_code=bk_c)

    chq_no = (req.cheque_no or "").strip()[:8]
    if not chq_no:
        _raise_err("กรุณาระบุเลขที่เช็ค", "cheque_no")

    row = _fetch_bikam1_by_key(db, req.key)
    if not row:
        _raise_err("ไม่พบรายการเช็ครับที่ระบุตามเงื่อนไขที่เลือก", "cheque_no")

    try:
        db.execute(
            text("""
                UPDATE iszdta."BIKAM1"
                SET "CQSAM1" = :cqs,
                    "PAYAM1" = :payin,
                    "BNKAM1" = :bnk,
                    "NTEAM1" = :nte,
                    "CDTAM1" = :cdt
                WHERE CAST("YARAM1" AS INTEGER) = :yar
                  AND TRIM("CMPAM1") = :cmp AND TRIM("BRNAM1") = :brn
                  AND TRIM("DCDAM1") = :dcd AND TRIM("DNOAM1") = :dno
                  AND CAST("SEQAM1" AS INTEGER) = :seq
            """),
            {
                "cqs": cqs,
                "payin": payin,
                "bnk": bk_c,
                "nte": chq_no,
                "cdt": cdt_num,
                "yar": int(req.key.year_2d),
                "cmp": req.key.company_code.strip()[:2],
                "brn": req.key.branch_code.strip()[:2],
                "dcd": req.key.doc_code.strip()[:3],
                "dno": req.key.doc_no.strip(),
                "seq": int(req.key.seq_no),
            },
        )

        dno_clean = req.key.doc_no.strip()
        if dno_clean.isdigit():
            db.execute(
                text("""
                    UPDATE iszdta."BIKAM2"
                    SET "PAYAM2" = :payin,
                        "BNKAM2" = :bnk,
                        "NTEAM2" = :nte,
                        "CDTAM2" = :cdt
                    WHERE CAST("YARAM2" AS INTEGER) = :yar
                      AND TRIM("CMPAM2") = :cmp AND TRIM("BRNAM2") = :brn
                      AND TRIM("DCDAM2") = :dcd AND CAST("DNOAM2" AS INTEGER) = :dno
                      AND COALESCE(NULLIF(TRIM("STSAM2"), ''), 'A') = 'A'
                """),
                {
                    "payin": payin,
                    "bnk": bk_c,
                    "nte": chq_no,
                    "cdt": cdt_num,
                    "yar": int(req.key.year_2d),
                    "cmp": req.key.company_code.strip()[:2],
                    "brn": req.key.branch_code.strip()[:2],
                    "dcd": req.key.doc_code.strip()[:3],
                    "dno": int(dno_clean) % 1000000,
                },
            )

        db.commit()
    except HTTPException:
        db.rollback()
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"ไม่สามารถแก้ไขข้อมูลเช็คได้: {exc}")

    return {"success": True, "message": f"บันทึกการแก้ไขข้อมูลเช็คเลขที่ {chq_no} เรียบร้อยแล้ว"}


@router.post("/reverse")
def reverse_arm220_deposit(
    req: Arm220ReverseRequest,
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """ยกเลิกการนำฝากเช็คเข้าบัญชี (คืนสถานะเช็คเป็นเช็คในมือ และปรับรายการบัญชี 990 เป็นยกเลิก)"""
    row = _fetch_bikam1_by_key(db, req.key)
    if not row:
        _raise_err("ไม่พบรายการเช็ครับที่ระบุ", "cheque_no")
    if (row["CQSAM1"] or "").strip() != "P":
        _raise_err("เช็คฉบับนี้ยังไม่ได้นำฝากเข้าบัญชี ไม่สามารถยกเลิกการนำฝากได้")

    cmp_c = (row["CMPAM1"] or "").strip()[:2]
    brn_c = (row["BRNAM1"] or "").strip()[:2]
    dep_c = (row["DEPAM1"] or "00").strip()[:2]
    dcd = (row["DCDAM1"] or "").strip()[:3]
    dno_str = (row["DNOAM1"] or "").strip()
    dno_int = int(dno_str) % 1000000 if dno_str.isdigit() else 0
    cno = (row["CNOAM1"] or "").strip()[:7]
    amt = float(row["AMTAM1"] or 0)
    chq_no = (row["NTEAM1"] or "").strip()

    try:
        db.execute(
            text("""
                UPDATE iszdta."BIKAM1"
                SET "CQSAM1" = 'O',
                    "PRCAM1" = 'U',
                    "CDTAM1" = CASE WHEN COALESCE("SDTAM1", 0) > 0 THEN "SDTAM1" ELSE "CDTAM1" END
                WHERE CAST("YARAM1" AS INTEGER) = :yar
                  AND TRIM("CMPAM1") = :cmp AND TRIM("BRNAM1") = :brn
                  AND TRIM("DCDAM1") = :dcd AND TRIM("DNOAM1") = :dno
                  AND CAST("SEQAM1" AS INTEGER) = :seq
            """),
            {
                "yar": int(req.key.year_2d),
                "cmp": cmp_c,
                "brn": brn_c,
                "dcd": dcd,
                "dno": dno_str,
                "seq": int(req.key.seq_no),
            },
        )

        db.execute(
            text("""
                UPDATE iszdta."BIKAM3"
                SET "UNCAM3" = COALESCE("UNCAM3", 0) + :amt,
                    "MRCAM3" = COALESCE("MRCAM3", 0) - :amt
                WHERE TRIM("CNOAM3") = :cno AND TRIM("ACCAM3") = :acc
            """),
            {"amt": amt, "cno": cno, "acc": f"{cmp_c}{dep_c}"},
        )

        if dno_int > 0:
            db.execute(
                text("""
                    UPDATE iszdta."BIKRT2"
                    SET "STSRT2" = 'I'
                    WHERE TRIM("CMPRT2") = :cmp AND TRIM("BRNRT2") = :brn
                      AND TRIM("DCDRT2") = :dcd AND CAST("DNORT2" AS INTEGER) = :dno
                      AND TRIM(COALESCE("PTPRT2", '')) = 'U'
                """),
                {"cmp": cmp_c, "brn": brn_c, "dcd": dcd, "dno": dno_int},
            )

        for tbl, sfx in (("GSKGT1", "GT1"), ("GSKGMM", "GMM")):
            db.execute(
                text(f"""
                    UPDATE iszdta."{tbl}"
                    SET "STS{sfx}" = 'I'
                    WHERE TRIM("CMP{sfx}") = :cmp AND TRIM("BRN{sfx}") = :brn
                      AND TRIM("DCD{sfx}") = '990'
                      AND TRIM(COALESCE("CHQ{sfx}", '')) = :chq
                      AND TRIM(COALESCE("RNO{sfx}", '')) = :rno
                """),
                {"cmp": cmp_c, "brn": brn_c, "chq": chq_no, "rno": dno_str[:15]},
            )

        db.commit()
    except HTTPException:
        db.rollback()
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"ไม่สามารถยกเลิกการนำฝากเช็คได้: {exc}")

    return {"success": True, "message": f"ยกเลิกการนำฝากเช็คเลขที่ {chq_no} เรียบร้อยแล้ว"}
