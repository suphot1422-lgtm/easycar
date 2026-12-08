"""
ARM240C Service Engine — ทำการเปลี่ยนหรือแลกเช็ค / ใบแจ้งหนี้เช็คคืน (รหัสเอกสาร 135)
Blueprint: IBM AS/400 ISZLIB/CUSSRC ARM240C, ARM240S, ARM240 (22/22 Subroutines)
Database: PostgreSQL schema iszdta ONLY (BIKAM1, BIKAM3, BIKRT2, BIKCM1, BIKMAS, BIKCDE, BIKCM3, BIKNB1)
"""
import datetime
from decimal import Decimal, ROUND_HALF_UP
from typing import Any, Dict, List, Optional, Tuple
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.shared.customer_master import (
    fetch_master_customers,
    format_customer_code_hyphen,
    resolve_master_customer,
)
from app.database import get_db

router = APIRouter()


class Arm240RefCheque(BaseModel):
    company_code: str = "99"
    doc_code: str = "175"
    doc_no: str
    seq_no: int = 1
    cheque_no: str = ""
    bank_code: str = ""
    cheque_date: str = ""
    cheque_due_date: str = ""
    amount: float = 0.0


class Arm240SaveRequest(BaseModel):
    company_code: str = "99"
    branch_code: str = "00"
    dn_no: Optional[str] = ""
    activity: str = "A"
    return_date: str
    customer_code: str
    department_code: str = "01"
    pay_in_type: str = "L"
    cheque_no: str = ""
    bank_code: str = ""
    cheque_due_date: str
    amount: float = 0.0
    link_original_cheque: bool = True
    ref_cheque: Optional[Arm240RefCheque] = None


def _err(message: str, field: str, status_code: int = 400) -> HTTPException:
    return HTTPException(status_code=status_code, detail={"message": message, "field": field})


def _d2(val: Any) -> Decimal:
    return Decimal(str(val or 0)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def _fmt_dmy(num_date: Optional[Any]) -> str:
    if num_date is None or str(num_date).strip() in ("", "0"):
        return ""
    try:
        val = int(num_date)
    except Exception:
        return ""
    if val <= 0:
        return ""
    s = str(val).zfill(6)
    if len(s) == 6:
        return f"{s[4:6]}/{s[2:4]}/{s[0:2]}"
    if len(s) == 8:
        return f"{s[6:8]}/{s[4:6]}/{s[2:4]}"
    return str(val)


def _parse_dmy(d_str: Optional[Any], label: str, field_name: str) -> Tuple[int, int, int, int]:
    """แปลงและตรวจสอบวันที่ตามตรรกะ CNVDTE + CHKDTE ใน ARM240"""
    if d_str is None or str(d_str).strip() == "":
        raise _err(f"กรุณาระบุ{label}ให้ถูกต้อง (วว/ดด/ปป)", field_name)
    s = str(d_str).strip().replace("-", "/").replace(".", "/")
    if s.isdigit() and len(s) == 6:
        dd, mm, yyyy = int(s[0:2]), int(s[2:4]), 2000 + int(s[4:6])
    else:
        parts = s.split("/")
        if len(parts) != 3 or not all(p.isdigit() for p in parts):
            raise _err(f"รูปแบบ{label}ไม่ถูกต้อง กรุณาระบุเป็น วว/ดด/ปป", field_name)
        if len(parts[0]) == 4:
            yyyy, mm, dd = int(parts[0]), int(parts[1]), int(parts[2])
        else:
            dd, mm = int(parts[0]), int(parts[1])
            yr = int(parts[2])
            yyyy = (2000 + yr) if len(parts[2]) == 2 else ((yr - 543) if yr >= 2400 else yr)
    if mm < 1 or mm > 12:
        raise _err(f"{label}ไม่ถูกต้อง (เดือนต้องอยู่ระหว่าง 01 ถึง 12)", field_name)
    try:
        dt = datetime.date(yyyy, mm, dd)
    except ValueError:
        raise _err(f"{label}ไม่มีอยู่จริงในปฏิทิน กรุณาตรวจสอบอีกครั้ง", field_name)
    yy = int(str(dt.year)[-2:])
    ymd = int(f"{yy:02d}{dt.month:02d}{dt.day:02d}")
    return yy, dt.month, dt.day, ymd


def _parse_filter_dmy_to_ymd(d_str: Optional[str]) -> Optional[int]:
    if not d_str or not str(d_str).strip():
        return None
    s = str(d_str).strip().replace("-", "/").replace(".", "/")
    parts = s.split("/")
    if len(parts) == 3 and all(p.isdigit() for p in parts):
        if len(parts[0]) == 4:
            return int(f"{parts[0][-2:]}{int(parts[1]):02d}{int(parts[2]):02d}")
        yr = int(parts[2])
        yy = yr if len(parts[2]) == 2 else ((yr - 543) % 100 if yr >= 2400 else yr % 100)
        return int(f"{yy:02d}{int(parts[1]):02d}{int(parts[0]):02d}")
    if s.isdigit() and len(s) == 6:
        return int(s)
    return None


def _customer_name_sql(alias: str = "m", cno_col: str = "CNOAM1") -> str:
    return f"""
        COALESCE(
            NULLIF(TRIM(c."TNMCM1"), ''),
            NULLIF(TRIM(c."ENMCM1"), ''),
            (
                SELECT NULLIF(TRIM(
                    COALESCE(TRIM(pe."TNMCDE"), '') || ' ' ||
                    COALESCE(TRIM(mas."FNMMAS"), '') || ' ' ||
                    COALESCE(TRIM(mas."LNMMAS"), '')
                ), '')
                FROM iszdta."BIKMAS" mas
                LEFT JOIN iszdta."BIKCDE" pe
                  ON TRIM(pe."CIDCDE") = 'PE' AND TRIM(pe."CNOCDE") = TRIM(mas."PREMAS")
                WHERE TRIM(COALESCE(NULLIF(TRIM(mas."ETYMAS"), ''), '1')) || LPAD(CAST(CAST(mas."EPNMAS" AS BIGINT) AS TEXT), 6, '0')
                      = TRIM({alias}."{cno_col}")
                LIMIT 1
            ),
            TRIM({alias}."{cno_col}")
        )
    """


def _load_company_header(db: Session, cmp: str, brn: str) -> Dict[str, str]:
    row = db.execute(
        text("""
            SELECT TRIM(COALESCE("TNMCM3", '')) AS tnm,
                   TRIM(COALESCE("ENMCM3", '')) AS enm,
                   TRIM(COALESCE("TA1CM3", '')) AS ta1,
                   TRIM(COALESCE("TA2CM3", '')) AS ta2
            FROM iszdta."BIKCM3"
            WHERE TRIM("CMPCM3") = :cmp AND TRIM("BRNCM3") = :brn
            LIMIT 1
        """),
        {"cmp": cmp, "brn": brn},
    ).mappings().first()
    if not row:
        row = db.execute(
            text("""
                SELECT TRIM(COALESCE("TNMCM3", '')) AS tnm,
                       TRIM(COALESCE("ENMCM3", '')) AS enm,
                       TRIM(COALESCE("TA1CM3", '')) AS ta1,
                       TRIM(COALESCE("TA2CM3", '')) AS ta2
                FROM iszdta."BIKCM3"
                WHERE TRIM("CMPCM3") = :cmp
                ORDER BY TRIM("BRNCM3") ASC
                LIMIT 1
            """),
            {"cmp": cmp},
        ).mappings().first()
    if not row:
        return {"company_name_th": "", "company_name_en": "", "address1": "", "address2": ""}
    return {
        "company_name_th": row["tnm"],
        "company_name_en": row["enm"],
        "address1": row["ta1"],
        "address2": row["ta2"],
    }


def _validate_bikcde(db: Session, cid: str, code: str, err_msg: str, field_name: str) -> str:
    val = (code or "").strip()
    if not val:
        raise _err(err_msg, field_name)
    row = db.execute(
        text("""
            SELECT TRIM("CNOCDE") AS cno, TRIM(COALESCE("TNMCDE", '')) AS tnm
            FROM iszdta."BIKCDE"
            WHERE "FMTCDE" = '1'
              AND TRIM("CIDCDE") = :cid
              AND TRIM("CNOCDE") = :cno
              AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') != 'I'
            LIMIT 1
        """),
        {"cid": cid, "cno": val},
    ).mappings().first()
    if not row:
        raise _err(err_msg, field_name)
    return row["tnm"]


def _allocate_biknb1_135(db: Session, cmp: str, brn: str, yy: int, mm: int) -> str:
    """รันเลขที่เอกสาร 135 รายเดือนผ่านตารางคุมเลข BIKNB1 เท่านั้น (ห้ามใช้ SELECT MAX + 1)"""
    month_col = f"N{mm:02d}NB1"
    row = db.execute(
        text(f"""
            SELECT ctid, TRIM("BRNNB1") AS brn, COALESCE("{month_col}", 0) AS cur_val
            FROM iszdta."BIKNB1"
            WHERE TRIM("CMPNB1") = :cmp AND TRIM("BRNNB1") = :brn
              AND TRIM("DCDNB1") = '135' AND "YARNB1" = :yy
            LIMIT 1 FOR UPDATE
        """),
        {"cmp": cmp, "brn": brn, "yy": yy},
    ).mappings().first()
    if not row:
        row = db.execute(
            text(f"""
                SELECT ctid, TRIM("BRNNB1") AS brn, COALESCE("{month_col}", 0) AS cur_val
                FROM iszdta."BIKNB1"
                WHERE TRIM("CMPNB1") = :cmp AND TRIM("BRNNB1") = '00'
                  AND TRIM("DCDNB1") = '135' AND "YARNB1" = :yy
                LIMIT 1 FOR UPDATE
            """),
            {"cmp": cmp, "yy": yy},
        ).mappings().first()
    if not row:
        db.execute(
            text("""
                INSERT INTO iszdta."BIKNB1" (
                    "STSNB1", "CMPNB1", "BRNNB1", "DCDNB1", "YARNB1",
                    "N01NB1", "N02NB1", "N03NB1", "N04NB1", "N05NB1", "N06NB1",
                    "N07NB1", "N08NB1", "N09NB1", "N10NB1", "N11NB1", "N12NB1"
                ) VALUES (
                    'A', :cmp, :brn, '135', :yy,
                    10000, 20000, 30000, 40000, 50000, 60000,
                    70000, 80000, 90000, 100000, 110000, 120000
                )
            """),
            {"cmp": cmp, "brn": brn, "yy": yy},
        )
        cur_val = mm * 10000
        target_ctid = db.execute(
            text("""
                SELECT ctid FROM iszdta."BIKNB1"
                WHERE TRIM("CMPNB1") = :cmp AND TRIM("BRNNB1") = :brn
                  AND TRIM("DCDNB1") = '135' AND "YARNB1" = :yy
                LIMIT 1 FOR UPDATE
            """),
            {"cmp": cmp, "brn": brn, "yy": yy},
        ).scalar()
    else:
        cur_val = int(row["cur_val"] or 0)
        target_ctid = row["ctid"]

    next_num = (mm * 10000 + 1) if cur_val <= 0 else (cur_val + 1)
    db.execute(
        text(f'UPDATE iszdta."BIKNB1" SET "{month_col}" = :nxt WHERE ctid = :ctid'),
        {"nxt": next_num, "ctid": target_ctid},
    )
    return str(next_num).zfill(6)


@router.get("/lookups")
def get_arm240_lookups(db: Session = Depends(get_db)):
    companies = db.execute(text("""
        SELECT TRIM("CNOCDE") AS code, TRIM(COALESCE("TNMCDE", "ENMCDE", '')) AS name
        FROM iszdta."BIKCDE"
        WHERE "FMTCDE" = '1' AND TRIM("CIDCDE") = 'CM'
          AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') != 'I'
        ORDER BY TRIM("CNOCDE") ASC
    """)).mappings().all()
    branches = db.execute(text("""
        SELECT TRIM("CMPCM3") AS company_code, TRIM("BRNCM3") AS code,
               TRIM(COALESCE("TNMCM3", "ENMCM3", '')) AS name
        FROM iszdta."BIKCM3"
        WHERE COALESCE(NULLIF(TRIM("STSCM3"), ''), 'A') != 'I'
        ORDER BY TRIM("CMPCM3") ASC, TRIM("BRNCM3") ASC
    """)).mappings().all()
    departments = db.execute(text("""
        SELECT TRIM("CNOCDE") AS code, TRIM(COALESCE("TNMCDE", "ENMCDE", '')) AS name
        FROM iszdta."BIKCDE"
        WHERE "FMTCDE" = '1' AND TRIM("CIDCDE") = 'DP'
          AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') != 'I'
        ORDER BY TRIM("CNOCDE") ASC
    """)).mappings().all()
    banks = db.execute(text("""
        SELECT TRIM("CNOCDE") AS code, TRIM(COALESCE("TNMCDE", "ENMCDE", '')) AS name
        FROM iszdta."BIKCDE"
        WHERE "FMTCDE" = '1' AND TRIM("CIDCDE") = 'BK'
          AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') != 'I'
        ORDER BY TRIM("CNOCDE") ASC
    """)).mappings().all()
    doc_row = db.execute(text("""
        SELECT TRIM(COALESCE("TNMCDE", '')) AS name
        FROM iszdta."BIKCDE"
        WHERE "FMTCDE" = '1' AND TRIM("CIDCDE") = 'DC' AND TRIM("CNOCDE") = '135'
        LIMIT 1
    """)).mappings().first()
    return {
        "companies": [dict(r) for r in companies],
        "branches": [dict(r) for r in branches],
        "departments": [dict(r) for r in departments],
        "banks": [dict(r) for r in banks],
        "doc_code": "135",
        "doc_name": doc_row["name"] if doc_row else "เช็คคืน",
        "payin_types": [
            {"code": "L", "name": "เช็คในเขต"},
            {"code": "U", "name": "เช็คต่างจังหวัด"},
        ],
    }


@router.get("/customers")
def search_arm240_customers(
    search: Optional[str] = Query(None),
    customer_group: Optional[str] = Query("ALL"),
    company_code: Optional[str] = Query("99"),
    limit: int = Query(300, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    items, total = fetch_master_customers(
        db=db,
        search=search,
        customer_group=customer_group,
        company_code=company_code or "99",
        limit=limit,
        offset=offset,
    )
    return {"items": items, "total": total}


@router.get("/cheques")
def list_arm240_cheques(
    company_code: Optional[str] = Query("ALL"),
    branch_code: Optional[str] = Query("ALL"),
    bank_code: Optional[str] = Query("ALL"),
    status: Optional[str] = Query("ALL"),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    customer_code: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """รายการเช็ครับในระบบ BIKAM1 สำหรับเลือกทำรายการเปลี่ยนหรือแลกเช็ค"""
    conds = [
        'm."NTEAM1" IS NOT NULL',
        'TRIM(m."NTEAM1") != \'\'',
        'TRIM(COALESCE(m."DCDAM1", \'\')) != \'135\'',
    ]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if company_code and company_code != "ALL":
        conds.append('TRIM(m."CMPAM1") = :cmp')
        params["cmp"] = company_code.strip()
    if branch_code and branch_code != "ALL":
        conds.append('TRIM(m."BRNAM1") = :brn')
        params["brn"] = branch_code.strip()
    if bank_code and bank_code != "ALL":
        conds.append('TRIM(m."BNKAM1") = :bnk')
        params["bnk"] = bank_code.strip()
    if customer_code and customer_code.strip():
        conds.append('TRIM(m."CNOAM1") = :cno')
        params["cno"] = customer_code.replace("-", "").strip()

    st = (status or "ALL").upper().strip()
    if st == "PENDING":
        conds.append('COALESCE(NULLIF(TRIM(m."STSAM1"), \'\'), \'A\') = \'A\' AND COALESCE(TRIM(m."CQSAM1"), \'\') IN (\'\', \'E\', \'O\')')
    elif st == "EXCHANGED":
        conds.append('COALESCE(NULLIF(TRIM(m."STSAM1"), \'\'), \'A\') = \'A\' AND TRIM(COALESCE(m."CQSAM1", \'\')) IN (\'R\', \'H\')')
    elif st == "DEPOSITED":
        conds.append('COALESCE(NULLIF(TRIM(m."STSAM1"), \'\'), \'A\') = \'A\' AND TRIM(COALESCE(m."CQSAM1", \'\')) IN (\'P\', \'D\')')
    elif st == "CANCELLED":
        conds.append('TRIM(COALESCE(m."STSAM1", \'\')) = \'I\'')

    f_ymd = _parse_filter_dmy_to_ymd(from_date)
    t_ymd = _parse_filter_dmy_to_ymd(to_date)
    if f_ymd is not None:
        conds.append('COALESCE(NULLIF(m."CDTAM1", 0), m."DDTAM1", 0) >= :f_ymd')
        params["f_ymd"] = f_ymd
    if t_ymd is not None:
        conds.append('COALESCE(NULLIF(m."CDTAM1", 0), m."DDTAM1", 0) <= :t_ymd')
        params["t_ymd"] = t_ymd

    cust_sql = _customer_name_sql("m", "CNOAM1")
    if search and search.strip():
        params["q"] = f"%{search.strip()}%"
        conds.append(f"""(
            TRIM(m."DNOAM1") ILIKE :q OR TRIM(m."NTEAM1") ILIKE :q OR
            TRIM(m."CNOAM1") ILIKE :q OR TRIM(COALESCE(m."BNKAM1", '')) ILIKE :q OR
            {cust_sql} ILIKE :q
        )""")

    where_sql = " AND ".join(conds)
    totals = db.execute(
        text(f"""
            SELECT COUNT(*) AS cnt, COALESCE(SUM(m."AMTAM1"), 0) AS sum_amt
            FROM iszdta."BIKAM1" m
            LEFT JOIN iszdta."BIKCM1" c ON TRIM(m."CNOAM1") = TRIM(c."CNOCM1")
            WHERE {where_sql}
        """),
        params,
    ).mappings().first()

    rows = db.execute(
        text(f"""
            SELECT
                TRIM(COALESCE(m."CMPAM1", '')) AS company_code,
                TRIM(COALESCE(m."BRNAM1", '')) AS branch_code,
                TRIM(COALESCE(m."DCDAM1", '')) AS doc_code,
                TRIM(COALESCE(m."DNOAM1", '')) AS doc_no,
                COALESCE(m."SEQAM1", 1) AS seq_no,
                COALESCE(m."CDTAM1", 0) AS cheque_date_raw,
                COALESCE(m."IDTAM1", 0) AS doc_date_raw,
                COALESCE(m."DDTAM1", 0) AS due_date_raw,
                TRIM(COALESCE(m."CNOAM1", '')) AS customer_code,
                {cust_sql} AS customer_name,
                TRIM(COALESCE(m."DEPAM1", '')) AS department_code,
                TRIM(COALESCE(dp."TNMCDE", '')) AS department_name,
                TRIM(COALESCE(m."PAYAM1", 'L')) AS pay_in_type,
                TRIM(COALESCE(m."NTEAM1", '')) AS cheque_no,
                TRIM(COALESCE(m."BNKAM1", '')) AS bank_code,
                TRIM(COALESCE(bk."TNMCDE", '')) AS bank_name,
                COALESCE(m."AMTAM1", 0) AS amount,
                COALESCE(m."BALAM1", 0) AS balance,
                TRIM(COALESCE(m."CQSAM1", '')) AS cqs_status,
                TRIM(COALESCE(m."STSAM1", 'A')) AS rec_status,
                (
                    SELECT TRIM(d."DNOAM1")
                    FROM iszdta."BIKAM1" d
                    WHERE TRIM(d."CMPAM1") = TRIM(m."CMPAM1")
                      AND TRIM(d."DCDAM1") = '135'
                      AND d."STSAM1" = 'A'
                      AND (
                          TRIM(d."NTEAM1") = TRIM(m."NTEAM1")
                          OR EXISTS (
                              SELECT 1 FROM iszdta."BIKRT2" r
                              WHERE TRIM(r."CMPRT2") = TRIM(d."CMPAM1")
                                AND TRIM(r."DCDRT2") = '135'
                                AND r."STSRT2" = 'A'
                                AND TRIM(r."RDCRT2") = TRIM(m."DCDAM1")
                                AND TRIM(r."RDNRT2") = TRIM(m."DNOAM1")
                                AND COALESCE(r."RSQRT2", 0) = COALESCE(m."SEQAM1", 1)
                          )
                      )
                    ORDER BY d."CDTAM1" DESC, d."SEQAM1" ASC
                    LIMIT 1
                ) AS linked_dn_no
            FROM iszdta."BIKAM1" m
            LEFT JOIN iszdta."BIKCM1" c ON TRIM(m."CNOAM1") = TRIM(c."CNOCM1")
            LEFT JOIN iszdta."BIKCDE" bk ON bk."FMTCDE" = '1' AND TRIM(bk."CIDCDE") = 'BK' AND TRIM(bk."CNOCDE") = TRIM(m."BNKAM1")
            LEFT JOIN iszdta."BIKCDE" dp ON dp."FMTCDE" = '1' AND TRIM(dp."CIDCDE") = 'DP' AND TRIM(dp."CNOCDE") = TRIM(m."DEPAM1")
            WHERE {where_sql}
            ORDER BY COALESCE(NULLIF(m."CDTAM1", 0), m."DDTAM1", 0) DESC, TRIM(m."DNOAM1") DESC, m."SEQAM1" ASC
            LIMIT :limit OFFSET :offset
        """),
        params,
    ).mappings().all()

    items: List[Dict[str, Any]] = []
    for r in rows:
        rec_st = r["rec_status"] or "A"
        cqs = r["cqs_status"] or ""
        if rec_st == "I":
            st_code, st_label, can_ex = "CANCELLED", "ยกเลิก", False
        elif cqs in ("P", "D"):
            st_code, st_label, can_ex = "DEPOSITED", "นำฝากแล้ว", False
        elif cqs in ("R", "H"):
            st_code, st_label, can_ex = "EXCHANGED", "เปลี่ยน/แลกเช็คแล้ว", False
        else:
            st_code, st_label, can_ex = "PENDING", "เช็ครอฝาก", True

        items.append({
            "company_code": r["company_code"],
            "branch_code": r["branch_code"],
            "doc_code": r["doc_code"],
            "doc_no": r["doc_no"],
            "seq_no": int(r["seq_no"] or 1),
            "cheque_date": _fmt_dmy(r["cheque_date_raw"] or r["doc_date_raw"]),
            "cheque_due_date": _fmt_dmy(r["due_date_raw"] or r["cheque_date_raw"]),
            "customer_code": r["customer_code"],
            "customer_code_formatted": format_customer_code_hyphen(r["customer_code"]),
            "customer_name": r["customer_name"],
            "department_code": r["department_code"],
            "department_name": r["department_name"],
            "pay_in_type": r["pay_in_type"] if r["pay_in_type"] in ("L", "U") else "L",
            "pay_in_type_label": "เช็คในเขต" if r["pay_in_type"] != "U" else "เช็คต่างจังหวัด",
            "cheque_no": r["cheque_no"],
            "bank_code": r["bank_code"],
            "bank_name": r["bank_name"],
            "amount": float(_d2(r["amount"])),
            "balance": float(_d2(r["balance"])),
            "status_code": st_code,
            "status_label": st_label,
            "can_exchange": can_ex,
            "linked_dn_no": r["linked_dn_no"] or "",
        })

    return {
        "items": items,
        "total": int(totals["cnt"] if totals else 0),
        "total_amount": float(_d2(totals["sum_amt"] if totals else 0)),
    }


@router.get("/documents")
def list_arm240_documents(
    company_code: Optional[str] = Query("ALL"),
    branch_code: Optional[str] = Query("ALL"),
    bank_code: Optional[str] = Query("ALL"),
    department_code: Optional[str] = Query("ALL"),
    status: Optional[str] = Query("ALL"),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    customer_code: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """รายการเอกสารใบแจ้งหนี้เช็คคืน / เปลี่ยนเช็ค (รหัสเอกสาร 135)"""
    conds = ['TRIM(COALESCE(m."DCDAM1", \'\')) = \'135\'']
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if company_code and company_code != "ALL":
        conds.append('TRIM(m."CMPAM1") = :cmp')
        params["cmp"] = company_code.strip()
    if branch_code and branch_code != "ALL":
        conds.append('TRIM(m."BRNAM1") = :brn')
        params["brn"] = branch_code.strip()
    if bank_code and bank_code != "ALL":
        conds.append('TRIM(m."BNKAM1") = :bnk')
        params["bnk"] = bank_code.strip()
    if department_code and department_code != "ALL":
        conds.append('TRIM(m."DEPAM1") = :dep')
        params["dep"] = department_code.strip()
    if customer_code and customer_code.strip():
        conds.append('TRIM(m."CNOAM1") = :cno')
        params["cno"] = customer_code.replace("-", "").strip()

    st = (status or "ALL").upper().strip()
    if st in ("A", "I"):
        conds.append('TRIM(COALESCE(m."STSAM1", \'A\')) = :st')
        params["st"] = st

    f_ymd = _parse_filter_dmy_to_ymd(from_date)
    t_ymd = _parse_filter_dmy_to_ymd(to_date)
    if f_ymd is not None:
        conds.append('COALESCE(m."CDTAM1", 0) >= :f_ymd')
        params["f_ymd"] = f_ymd
    if t_ymd is not None:
        conds.append('COALESCE(m."CDTAM1", 0) <= :t_ymd')
        params["t_ymd"] = t_ymd

    cust_sql = _customer_name_sql("m", "CNOAM1")
    if search and search.strip():
        params["q"] = f"%{search.strip()}%"
        conds.append(f"""(
            TRIM(m."DNOAM1") ILIKE :q OR TRIM(m."NTEAM1") ILIKE :q OR
            TRIM(m."CNOAM1") ILIKE :q OR TRIM(COALESCE(m."BNKAM1", '')) ILIKE :q OR
            {cust_sql} ILIKE :q
        )""")

    where_sql = " AND ".join(conds)
    totals = db.execute(
        text(f"""
            SELECT COUNT(*) AS cnt, COALESCE(SUM(m."AMTAM1"), 0) AS sum_amt
            FROM iszdta."BIKAM1" m
            LEFT JOIN iszdta."BIKCM1" c ON TRIM(m."CNOAM1") = TRIM(c."CNOCM1")
            WHERE {where_sql}
        """),
        params,
    ).mappings().first()

    rows = db.execute(
        text(f"""
            SELECT
                TRIM(COALESCE(m."CMPAM1", '99')) AS company_code,
                TRIM(COALESCE(m."BRNAM1", '00')) AS branch_code,
                TRIM(COALESCE(m."DNOAM1", '')) AS dn_no,
                COALESCE(m."SEQAM1", 1) AS seq_no,
                COALESCE(m."CDTAM1", 0) AS return_date_raw,
                TRIM(COALESCE(m."CNOAM1", '')) AS customer_code,
                {cust_sql} AS customer_name,
                TRIM(COALESCE(m."DEPAM1", '')) AS department_code,
                TRIM(COALESCE(dp."TNMCDE", '')) AS department_name,
                TRIM(COALESCE(m."PAYAM1", 'L')) AS pay_in_type,
                TRIM(COALESCE(m."NTEAM1", '')) AS cheque_no,
                TRIM(COALESCE(m."BNKAM1", '')) AS bank_code,
                TRIM(COALESCE(bk."TNMCDE", '')) AS bank_name,
                COALESCE(m."DDTAM1", 0) AS cheque_due_date_raw,
                COALESCE(m."AMTAM1", 0) AS amount,
                COALESCE(m."BALAM1", 0) AS balance,
                TRIM(COALESCE(m."STSAM1", 'A')) AS raw_status
            FROM iszdta."BIKAM1" m
            LEFT JOIN iszdta."BIKCM1" c ON TRIM(m."CNOAM1") = TRIM(c."CNOCM1")
            LEFT JOIN iszdta."BIKCDE" bk ON bk."FMTCDE" = '1' AND TRIM(bk."CIDCDE") = 'BK' AND TRIM(bk."CNOCDE") = TRIM(m."BNKAM1")
            LEFT JOIN iszdta."BIKCDE" dp ON dp."FMTCDE" = '1' AND TRIM(dp."CIDCDE") = 'DP' AND TRIM(dp."CNOCDE") = TRIM(m."DEPAM1")
            WHERE {where_sql}
            ORDER BY COALESCE(m."CDTAM1", 0) DESC, TRIM(m."DNOAM1") DESC, m."SEQAM1" ASC
            LIMIT :limit OFFSET :offset
        """),
        params,
    ).mappings().all()

    items: List[Dict[str, Any]] = []
    for r in rows:
        raw_st = r["raw_status"] or "A"
        pay_tp = r["pay_in_type"] if r["pay_in_type"] in ("L", "U") else "L"
        items.append({
            "company_code": r["company_code"],
            "branch_code": r["branch_code"],
            "dn_no": r["dn_no"],
            "seq_no": int(r["seq_no"] or 1),
            "return_date": _fmt_dmy(r["return_date_raw"]),
            "customer_code": r["customer_code"],
            "customer_code_formatted": format_customer_code_hyphen(r["customer_code"]),
            "customer_name": r["customer_name"],
            "department_code": r["department_code"],
            "department_name": r["department_name"],
            "pay_in_type": pay_tp,
            "pay_in_type_label": "เช็คในเขต" if pay_tp == "L" else "เช็คต่างจังหวัด",
            "cheque_no": r["cheque_no"],
            "bank_code": r["bank_code"],
            "bank_name": r["bank_name"],
            "cheque_due_date": _fmt_dmy(r["cheque_due_date_raw"]),
            "amount": float(_d2(r["amount"])),
            "balance": float(_d2(r["balance"])),
            "raw_status": raw_st,
            "status_label": "ใช้งาน" if raw_st == "A" else "ยกเลิก",
            "is_active": raw_st == "A",
        })

    return {
        "items": items,
        "total": int(totals["cnt"] if totals else 0),
        "total_amount": float(_d2(totals["sum_amt"] if totals else 0)),
    }


@router.get("/documents/{dn_no}")
def get_arm240_document_detail(
    dn_no: str,
    company_code: str = Query("99"),
    db: Session = Depends(get_db),
):
    """ดึงรายละเอียดเอกสารเดี่ยวตามตรรกะ SUBR01 / MVED01"""
    dno = dn_no.strip().zfill(6) if dn_no.strip().isdigit() else dn_no.strip()
    cmp = (company_code or "99").strip()
    row = db.execute(
        text("""
            SELECT
                TRIM(COALESCE(m."CMPAM1", '99')) AS company_code,
                TRIM(COALESCE(m."BRNAM1", '00')) AS branch_code,
                TRIM(COALESCE(m."DNOAM1", '')) AS dn_no,
                COALESCE(m."SEQAM1", 1) AS seq_no,
                COALESCE(m."CDTAM1", 0) AS return_date_raw,
                TRIM(COALESCE(m."CNOAM1", '')) AS customer_code,
                TRIM(COALESCE(m."DEPAM1", '')) AS department_code,
                TRIM(COALESCE(dp."TNMCDE", '')) AS department_name,
                TRIM(COALESCE(m."PAYAM1", 'L')) AS pay_in_type,
                TRIM(COALESCE(m."NTEAM1", '')) AS cheque_no,
                TRIM(COALESCE(m."BNKAM1", '')) AS bank_code,
                TRIM(COALESCE(bk."TNMCDE", '')) AS bank_name,
                COALESCE(m."DDTAM1", 0) AS cheque_due_date_raw,
                COALESCE(m."AMTAM1", 0) AS amount,
                COALESCE(m."BALAM1", 0) AS balance,
                TRIM(COALESCE(m."STSAM1", 'A')) AS raw_status
            FROM iszdta."BIKAM1" m
            LEFT JOIN iszdta."BIKCDE" bk ON bk."FMTCDE" = '1' AND TRIM(bk."CIDCDE") = 'BK' AND TRIM(bk."CNOCDE") = TRIM(m."BNKAM1")
            LEFT JOIN iszdta."BIKCDE" dp ON dp."FMTCDE" = '1' AND TRIM(dp."CIDCDE") = 'DP' AND TRIM(dp."CNOCDE") = TRIM(m."DEPAM1")
            WHERE TRIM(m."DCDAM1") = '135'
              AND TRIM(m."CMPAM1") = :cmp
              AND (TRIM(m."DNOAM1") = :dno OR TRIM(m."DNOAM1") = :raw_dno)
            ORDER BY CASE WHEN m."STSAM1" = 'A' THEN 0 ELSE 1 END, m."SEQAM1" ASC
            LIMIT 1
        """),
        {"cmp": cmp, "dno": dno, "raw_dno": dn_no.strip()},
    ).mappings().first()
    if not row:
        raise _err(f"ไม่พบเอกสารเลขที่ {dn_no.strip()} ในระบบ", "dn_no", 404)

    cust = resolve_master_customer(db, row["customer_code"])
    raw_st = row["raw_status"] or "A"
    pay_tp = row["pay_in_type"] if row["pay_in_type"] in ("L", "U") else "L"
    return {
        "company_code": row["company_code"],
        "branch_code": row["branch_code"],
        "dn_no": row["dn_no"],
        "seq_no": int(row["seq_no"] or 1),
        "activity": raw_st,
        "status_label": "ใช้งาน" if raw_st == "A" else "ยกเลิก",
        "is_active": raw_st == "A",
        "return_date": _fmt_dmy(row["return_date_raw"]),
        "customer_code": row["customer_code"],
        "customer_code_formatted": format_customer_code_hyphen(row["customer_code"]),
        "customer_name": cust["tnm"] if cust else row["customer_code"],
        "customer_eng_name": cust["enm"] if cust else "",
        "customer_address1": cust["ta1"] if cust else "",
        "customer_address2": cust["ta2"] if cust else "",
        "department_code": row["department_code"],
        "department_name": row["department_name"],
        "pay_in_type": pay_tp,
        "pay_in_type_label": "เช็คในเขต" if pay_tp == "L" else "เช็คต่างจังหวัด",
        "cheque_no": row["cheque_no"],
        "bank_code": row["bank_code"],
        "bank_name": row["bank_name"],
        "cheque_due_date": _fmt_dmy(row["cheque_due_date_raw"]),
        "amount": float(_d2(row["balance"] if raw_st == "A" else row["amount"])),
        "company_header": _load_company_header(db, row["company_code"], row["branch_code"]),
    }


def _run_rtnval(db: Session, cmp: str, dno: str, dn_int: int) -> Dict[str, Any]:
    """SUBR: RTNVAL (RTNAM1 + RTNRT2 + RTNAM3) — คืนค่าและปรับสถานะรายการเดิมเป็น 'I'"""
    w_amt = Decimal("0.00")
    w_cno = ""
    w_cmp = ""
    w_dep = ""
    old_chk = ""

    am1_row = db.execute(
        text("""
            SELECT ctid, COALESCE("BALAM1", 0) AS bal,
                   TRIM(COALESCE("CNOAM1", '')) AS cno,
                   TRIM(COALESCE("CMPAM1", '')) AS cmp,
                   TRIM(COALESCE("DEPAM1", '')) AS dep,
                   TRIM(COALESCE("NTEAM1", '')) AS chk
            FROM iszdta."BIKAM1"
            WHERE TRIM("CMPAM1") = :cmp AND TRIM("DCDAM1") = '135'
              AND TRIM("DNOAM1") = :dno AND "STSAM1" = 'A'
            ORDER BY "SEQAM1" ASC
            LIMIT 1 FOR UPDATE
        """),
        {"cmp": cmp, "dno": dno},
    ).mappings().first()
    if am1_row:
        w_amt = _d2(am1_row["bal"])
        w_cno = am1_row["cno"]
        w_cmp = am1_row["cmp"]
        w_dep = am1_row["dep"]
        old_chk = am1_row["chk"]
        db.execute(
            text('UPDATE iszdta."BIKAM1" SET "STSAM1" = \'I\' WHERE ctid = :ctid'),
            {"ctid": am1_row["ctid"]},
        )

    rt2_row = db.execute(
        text("""
            SELECT ctid,
                   TRIM(COALESCE("RDCRT2", '')) AS rdcd,
                   TRIM(COALESCE("RDNRT2", '')) AS rdno,
                   COALESCE("RSQRT2", 0) AS rseq
            FROM iszdta."BIKRT2"
            WHERE TRIM("CMPRT2") = :cmp AND TRIM("DCDRT2") = '135'
              AND "DNORT2" = :dn_int AND "STSRT2" = 'A'
            ORDER BY "SEQRT2" ASC
            LIMIT 1 FOR UPDATE
        """),
        {"cmp": cmp, "dn_int": dn_int},
    ).mappings().first()
    if rt2_row is not None:
        db.execute(
            text('UPDATE iszdta."BIKRT2" SET "STSRT2" = \'I\' WHERE ctid = :ctid'),
            {"ctid": rt2_row["ctid"]},
        )

    if w_cno and w_amt != Decimal("0.00"):
        w_acc = f"{w_cmp[:2]}{w_dep[:2]}"
        am3_ctid = db.execute(
            text("""
                SELECT ctid FROM iszdta."BIKAM3"
                WHERE TRIM("CNOAM3") = :cno AND TRIM("ACCAM3") = :acc
                LIMIT 1 FOR UPDATE
            """),
            {"cno": w_cno, "acc": w_acc},
        ).scalar()
        if am3_ctid is not None:
            db.execute(
                text('UPDATE iszdta."BIKAM3" SET "CQRAM3" = COALESCE("CQRAM3", 0) - :amt WHERE ctid = :ctid'),
                {"amt": w_amt, "ctid": am3_ctid},
            )

    return {
        "found": am1_row is not None,
        "old_chk": old_chk,
        "ref_doc_code": rt2_row["rdcd"] if rt2_row else "",
        "ref_doc_no": rt2_row["rdno"] if rt2_row else "",
        "ref_seq_no": int(rt2_row["rseq"] or 0) if rt2_row else 0,
    }


def _restore_original_cheque(
    db: Session, cmp: str, rtn_info: Dict[str, Any], fallback_chk: str = ""
) -> None:
    rdcd = (rtn_info.get("ref_doc_code") or "").strip()
    rdno = (rtn_info.get("ref_doc_no") or "").strip()
    rseq = int(rtn_info.get("ref_seq_no") or 0)
    if rdcd and rdno:
        db.execute(
            text("""
                UPDATE iszdta."BIKAM1"
                SET "CQSAM1" = 'E', "PRCAM1" = 'U'
                WHERE TRIM("CMPAM1") = :cmp AND TRIM("DCDAM1") = :rdcd
                  AND TRIM("DNOAM1") = :rdno AND "SEQAM1" = :rseq AND "CQSAM1" = 'R'
            """),
            {"cmp": cmp, "rdcd": rdcd, "rdno": rdno, "rseq": rseq or 1},
        )
        return
    chk = (rtn_info.get("old_chk") or fallback_chk or "").strip()
    if chk:
        db.execute(
            text("""
                UPDATE iszdta."BIKAM1"
                SET "CQSAM1" = 'E', "PRCAM1" = 'U'
                WHERE TRIM("CMPAM1") = :cmp AND TRIM("DCDAM1") != '135'
                  AND TRIM("NTEAM1") = :chk AND "CQSAM1" = 'R'
            """),
            {"cmp": cmp, "chk": chk},
        )


def _run_updval(
    db: Session,
    cmp: str,
    brn: str,
    dno: str,
    dn_int: int,
    yy: int,
    return_ymd: int,
    due_ymd: int,
    cno: str,
    dep: str,
    pay: str,
    chk: str,
    bnk: str,
    amt: Decimal,
    cust: Dict[str, str],
    ref_doc_code: str = "",
    ref_doc_no: str = "",
    ref_seq_no: int = 0,
) -> None:
    """SUBR: UPDVAL (UPDAM1 + UPDRT2 + UPDAM3)"""
    reg = (cust.get("reg") or "")[:1]
    are = (cust.get("are") or "")[:1]
    sub = (cust.get("sub") or "")[:1]
    amp = (cust.get("amp") or "")[:2]
    ctp = (cust.get("ctp") or "")[:2]
    cps = (cust.get("cps") or "")[:3]

    # 1. UPDAM1
    seq = 1
    while seq <= 999:
        slot = db.execute(
            text("""
                SELECT ctid, "STSAM1" FROM iszdta."BIKAM1"
                WHERE TRIM("CMPAM1") = :cmp AND TRIM("DCDAM1") = '135'
                  AND TRIM("DNOAM1") = :dno AND "SEQAM1" = :seq
                LIMIT 1 FOR UPDATE
            """),
            {"cmp": cmp, "dno": dno, "seq": seq},
        ).mappings().first()
        if not slot or slot["STSAM1"] == "I":
            am1_params = {
                "yar": yy, "cno": cno, "cmp": cmp, "cdt": return_ymd, "dno": dno,
                "seq": seq, "brn": brn, "dep": dep, "amt": amt, "reg": reg, "are": are,
                "sub": sub, "amp": amp, "ctp": ctp, "dtl": cps, "bnk": bnk, "chk": chk,
                "pay": pay, "due": due_ymd,
            }
            if not slot:
                db.execute(
                    text("""
                        INSERT INTO iszdta."BIKAM1" (
                            "STSAM1", "YARAM1", "CNOAM1", "CMPAM1", "IDTAM1", "DCDAM1", "DNOAM1",
                            "SEQAM1", "BRNAM1", "DEPAM1", "PRTAM1", "PRCAM1", "CQPAM1", "CQSAM1",
                            "ATPAM1", "CYTAM1", "CYRAM1", "ACYAM1", "BCYAM1", "AMTAM1", "BALAM1",
                            "REGAM1", "AREAM1", "SUBAM1", "AMPAM1", "CTPAM1", "DTLAM1", "CDTAM1",
                            "BNKAM1", "NTEAM1", "PAYAM1", "NTYAM1", "DDTAM1"
                        ) VALUES (
                            'A', :yar, :cno, :cmp, :cdt, '135', :dno,
                            :seq, :brn, :dep, 'N', 'U', 'U', 'P',
                            'C', '', 0, 0, 0, :amt, :amt,
                            :reg, :are, :sub, :amp, :ctp, :dtl, :cdt,
                            :bnk, :chk, :pay, '3', :due
                        )
                    """),
                    am1_params,
                )
            else:
                am1_params["ctid"] = slot["ctid"]
                db.execute(
                    text("""
                        UPDATE iszdta."BIKAM1" SET
                            "STSAM1" = 'A', "YARAM1" = :yar, "CNOAM1" = :cno, "IDTAM1" = :cdt,
                            "CDTAM1" = :cdt, "BRNAM1" = :brn, "DEPAM1" = :dep, "PRTAM1" = 'N',
                            "PRCAM1" = 'U', "CQPAM1" = 'U', "CQSAM1" = 'P', "ATPAM1" = 'C',
                            "CYTAM1" = '', "CYRAM1" = 0, "ACYAM1" = 0, "BCYAM1" = 0,
                            "AMTAM1" = :amt, "BALAM1" = :amt, "REGAM1" = :reg, "AREAM1" = :are,
                            "SUBAM1" = :sub, "AMPAM1" = :amp, "CTPAM1" = :ctp, "DTLAM1" = :dtl,
                            "BNKAM1" = :bnk, "NTEAM1" = :chk, "PAYAM1" = :pay, "NTYAM1" = '3',
                            "DDTAM1" = :due
                        WHERE ctid = :ctid
                    """),
                    am1_params,
                )
            break
        seq += 1

    # 2. UPDRT2
    seq2 = 1
    while seq2 <= 9999:
        slot2 = db.execute(
            text("""
                SELECT ctid, "STSRT2" FROM iszdta."BIKRT2"
                WHERE TRIM("CMPRT2") = :cmp AND TRIM("DCDRT2") = '135'
                  AND "DNORT2" = :dn_int AND "SEQRT2" = :seq
                LIMIT 1 FOR UPDATE
            """),
            {"cmp": cmp, "dn_int": dn_int, "seq": seq2},
        ).mappings().first()
        if not slot2 or slot2["STSRT2"] == "I":
            rt2_params = {
                "yar": yy, "cmp": cmp, "brn": brn, "cno": cno, "dep": dep, "idt": return_ymd,
                "dn_int": dn_int, "seq": seq2, "amt": amt, "reg": reg, "are": are, "sub": sub,
                "amp": amp, "ctp": ctp, "cps": cps, "ddt": due_ymd, "pin": pay, "bak": bnk,
                "not_no": chk, "rdcd": ref_doc_code[:3], "rdno": ref_doc_no[:30], "rseq": ref_seq_no,
            }
            if not slot2:
                db.execute(
                    text("""
                        INSERT INTO iszdta."BIKRT2" (
                            "STSRT2", "YARRT2", "CMPRT2", "BRNRT2", "CNORT2", "DEPRT2", "IDTRT2",
                            "DCDRT2", "DNORT2", "SEQRT2", "CYTRT2", "CYRRT2", "ATPRT2", "CATRT2", "AMTRT2",
                            "REGRT2", "ARERT2", "SUBRT2", "AMPRT2", "CTPRT2", "CPSRT2",
                            "DDTRT2", "PINRT2", "BAKRT2", "NOTRT2", "NTYRT2",
                            "RDCRT2", "RDNRT2", "RSQRT2"
                        ) VALUES (
                            'A', :yar, :cmp, :brn, :cno, :dep, :idt,
                            '135', :dn_int, :seq, 'BHT', 1, 'D', :amt, :amt,
                            :reg, :are, :sub, :amp, :ctp, :cps,
                            :ddt, :pin, :bak, :not_no, '3',
                            :rdcd, :rdno, :rseq
                        )
                    """),
                    rt2_params,
                )
            else:
                rt2_params["ctid"] = slot2["ctid"]
                db.execute(
                    text("""
                        UPDATE iszdta."BIKRT2" SET
                            "STSRT2" = 'A', "YARRT2" = :yar, "BRNRT2" = :brn, "CNORT2" = :cno,
                            "DEPRT2" = :dep, "IDTRT2" = :idt, "CYTRT2" = 'BHT', "CYRRT2" = 1,
                            "ATPRT2" = 'D', "CATRT2" = :amt, "AMTRT2" = :amt,
                            "REGRT2" = :reg, "ARERT2" = :are, "SUBRT2" = :sub, "AMPRT2" = :amp,
                            "CTPRT2" = :ctp, "CPSRT2" = :cps, "DDTRT2" = :ddt, "PINRT2" = :pin,
                            "BAKRT2" = :bak, "NOTRT2" = :not_no, "NTYRT2" = '3',
                            "RDCRT2" = :rdcd, "RDNRT2" = :rdno, "RSQRT2" = :rseq
                        WHERE ctid = :ctid
                    """),
                    rt2_params,
                )
            break
        seq2 += 1

    # 3. UPDAM3
    acc_new = f"{cmp[:2]}{dep[:2]}"
    am3_ctid = db.execute(
        text("""
            SELECT ctid FROM iszdta."BIKAM3"
            WHERE TRIM("CNOAM3") = :cno AND TRIM("ACCAM3") = :acc
            LIMIT 1 FOR UPDATE
        """),
        {"cno": cno, "acc": acc_new},
    ).scalar()
    if am3_ctid is not None:
        db.execute(
            text('UPDATE iszdta."BIKAM3" SET "CQRAM3" = COALESCE("CQRAM3", 0) + :amt WHERE ctid = :ctid'),
            {"amt": amt, "ctid": am3_ctid},
        )


@router.post("/documents")
def save_arm240_document(req: Arm240SaveRequest, db: Session = Depends(get_db)):
    """
    บันทึก/แก้ไข/ยกเลิกใบแจ้งหนี้เช็คคืน / เปลี่ยนเช็ค (รหัสเอกสาร 135)
    ตรงตาม ARM240.src (SUBR02 Validation + SUBR03 RTNVAL/UPDVAL Atomic Transaction)
    """
    cmp = (req.company_code or "").strip()[:2]
    brn = (req.branch_code or "00").strip()[:2] or "00"
    _validate_bikcde(db, "CM", cmp, "ไม่พบรหัสบริษัทที่ระบุในฐานข้อมูลระบบ", "company_code")

    activity = (req.activity or "A").strip().upper()[:1]
    if activity not in ("A", "I"):
        raise _err("สถานะรายการไม่ถูกต้อง กรุณาเลือก ใช้งาน หรือ ยกเลิก เท่านั้น", "activity")

    yy, mm, _, return_ymd = _parse_dmy(req.return_date, "วันที่ทำรายการ", "return_date")

    raw_cno = (req.customer_code or "").replace("-", "").strip()
    if not raw_cno:
        raise _err("กรุณาระบุรหัสลูกหนี้", "customer_code")
    cust = resolve_master_customer(db, raw_cno)
    if not cust:
        raise _err("ไม่พบรหัสลูกหนี้ที่ระบุในทะเบียนลูกหนี้", "customer_code")
    cno = cust["cno"][:7]

    dep = (req.department_code or "").strip()[:2]
    _validate_bikcde(db, "DP", dep, "ไม่พบรหัสแผนกที่ระบุในข้อมูลตั้งต้นระบบ", "department_code")

    pay = (req.pay_in_type or "").strip().upper()[:1]
    if pay not in ("L", "U"):
        raise _err("ประเภทพื้นที่นำฝากไม่ถูกต้อง กรุณาเลือก เช็คในเขต หรือ เช็คต่างจังหวัด", "pay_in_type")

    bnk = (req.bank_code or "").strip()[:3]
    _validate_bikcde(db, "BK", bnk, "ไม่พบรหัสธนาคารที่ระบุในข้อมูลตั้งต้นระบบ", "bank_code")

    _, _, _, due_ymd = _parse_dmy(req.cheque_due_date, "วันที่ครบกำหนดเช็ค", "cheque_due_date")

    chk = (req.cheque_no or "").strip()[:8]
    if activity == "A" and not chk:
        raise _err("กรุณาระบุเลขที่เช็ค (สูงสุด 8 ตัวอักษร)", "cheque_no")

    amt = _d2(req.amount)
    if activity == "A" and amt <= Decimal("0.00"):
        raise _err("จำนวนเงินตามเช็คต้องมากกว่า 0.00 บาท", "amount")

    raw_dno = (req.dn_no or "").strip()
    if raw_dno:
        if not raw_dno.isdigit() or len(raw_dno) > 6 or int(raw_dno) <= 0:
            raise _err("เลขที่เอกสารต้องเป็นตัวเลข 1 ถึง 6 หลัก", "dn_no")
        dno = raw_dno.zfill(6)
    else:
        if activity == "I":
            raise _err("กรุณาระบุเลขที่เอกสารที่ต้องการยกเลิก", "dn_no")
        dno = _allocate_biknb1_135(db, cmp, brn, yy, mm)
    dn_int = int(dno)

    orig_ctid = None
    if activity == "A" and req.ref_cheque and req.link_original_cheque and req.ref_cheque.doc_no:
        orig_row = db.execute(
            text("""
                SELECT ctid, COALESCE(NULLIF(TRIM("STSAM1"), ''), 'A') AS sts,
                       TRIM(COALESCE("CQSAM1", '')) AS cqs
                FROM iszdta."BIKAM1"
                WHERE TRIM("CMPAM1") = :ocmp AND TRIM("DCDAM1") = :odcd
                  AND TRIM("DNOAM1") = :odno AND "SEQAM1" = :oseq
                LIMIT 1 FOR UPDATE
            """),
            {
                "ocmp": (req.ref_cheque.company_code or cmp).strip(),
                "odcd": (req.ref_cheque.doc_code or "").strip(),
                "odno": req.ref_cheque.doc_no.strip(),
                "oseq": int(req.ref_cheque.seq_no or 1),
            },
        ).mappings().first()
        if orig_row:
            if orig_row["sts"] != "A":
                raise _err("ไม่สามารถทำรายการได้ เนื่องจากเช็ครับเดิมถูกยกเลิกแล้ว", "cheque_no")
            if orig_row["cqs"] in ("P", "D"):
                raise _err("ไม่สามารถทำรายการได้ เนื่องจากเช็ครับเดิมถูกนำฝากเข้าบัญชีแล้ว", "cheque_no")
            if orig_row["cqs"] in ("R", "H"):
                raise _err("เช็ครับใบนี้ถูกเปลี่ยนหรือแลกเช็คไปแล้ว", "cheque_no")
            orig_ctid = orig_row["ctid"]

    try:
        rtn_info = _run_rtnval(db, cmp, dno, dn_int)
        if activity == "A":
            ref_dcd = (req.ref_cheque.doc_code if req.ref_cheque and req.link_original_cheque else rtn_info.get("ref_doc_code")) or ""
            ref_dno = (req.ref_cheque.doc_no if req.ref_cheque and req.link_original_cheque else rtn_info.get("ref_doc_no")) or ""
            ref_seq = (req.ref_cheque.seq_no if req.ref_cheque and req.link_original_cheque else rtn_info.get("ref_seq_no")) or 0
            _run_updval(
                db=db, cmp=cmp, brn=brn, dno=dno, dn_int=dn_int, yy=yy,
                return_ymd=return_ymd, due_ymd=due_ymd, cno=cno, dep=dep,
                pay=pay, chk=chk, bnk=bnk, amt=amt, cust=cust,
                ref_doc_code=ref_dcd.strip(), ref_doc_no=ref_dno.strip(), ref_seq_no=int(ref_seq or 0),
            )
            if orig_ctid is not None:
                db.execute(
                    text('UPDATE iszdta."BIKAM1" SET "CQSAM1" = \'R\', "PRCAM1" = \'R\' WHERE ctid = :ctid'),
                    {"ctid": orig_ctid},
                )
            msg = f"บันทึกข้อมูลรายการเปลี่ยนหรือแลกเช็คเลขที่ {dno} เรียบร้อยแล้ว"
        else:
            if not rtn_info["found"]:
                raise _err(f"ไม่พบเอกสารเลขที่ {dno} สถานะใช้งานสำหรับยกเลิก", "dn_no", 404)
            _restore_original_cheque(db, cmp, rtn_info, chk)
            msg = f"ยกเลิกเอกสารเลขที่ {dno} และคืนยอดเรียบร้อยแล้ว"

        db.commit()
    except HTTPException:
        db.rollback()
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail={"message": f"เกิดข้อผิดพลาดในการบันทึกข้อมูล: {exc}", "field": ""})

    return {"success": True, "message": msg, "dn_no": dno, "company_code": cmp, "activity": activity}


@router.post("/documents/{dn_no}/cancel")
def cancel_arm240_document(
    dn_no: str,
    company_code: str = Query("99"),
    db: Session = Depends(get_db),
):
    """ยกเลิกเอกสาร 135 ตามตรรกะ RTNVAL และคืนสถานะเช็ครับเดิม"""
    dno = dn_no.strip().zfill(6) if dn_no.strip().isdigit() else dn_no.strip()
    if not dno.isdigit():
        raise _err("เลขที่เอกสารไม่ถูกต้อง", "dn_no")
    cmp = (company_code or "99").strip()[:2]
    try:
        rtn_info = _run_rtnval(db, cmp, dno, int(dno))
        if not rtn_info["found"]:
            raise _err(f"ไม่พบเอกสารเลขที่ {dno} สถานะใช้งานสำหรับยกเลิก", "dn_no", 404)
        _restore_original_cheque(db, cmp, rtn_info)
        db.commit()
    except HTTPException:
        db.rollback()
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail={"message": f"เกิดข้อผิดพลาดในการยกเลิกเอกสาร: {exc}", "field": ""})
    return {"success": True, "message": f"ยกเลิกเอกสารเลขที่ {dno} เรียบร้อยแล้ว", "dn_no": dno, "activity": "I"}
