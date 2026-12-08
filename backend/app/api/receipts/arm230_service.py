"""
ARM230C Service Engine — บันทึกรับเงิน โดยใบรับเงิน/เครดิตโน๊ต ล่วงหน้า
Blueprint: IBM AS/400 ISZLIB/CUSSRC ARM230C, ARM230S, ARM230 (28/28 Subroutines)
Database: PostgreSQL schema iszdta ONLY (BIKAM1, BIKAM2, BIKAM3, BIKRT2, BIKCM1, BIKMAS, BIKCDE, BIKCM3)
"""
import datetime
from decimal import Decimal, ROUND_HALF_UP
from typing import Any, Dict, List, Optional, Tuple
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.shared.customer_master import (
    fetch_master_customers,
    format_customer_code_hyphen,
    resolve_master_customer,
)
from app.database import get_db

router = APIRouter()

ADVANCE_DOC_CODES = ("151", "152", "153", "154", "155", "171", "175")
INVOICE_DOC_CODES = ("112", "115", "125")

DOC_NAME_TH: Dict[str, str] = {
    "112": "ใบส่งสินค้า",
    "115": "เอกสารอนุมัติขายรถยนต์",
    "125": "ใบกำกับภาษีอะไหล่และบริการ",
    "132": "ปรับปรุงยอดรับล่วงหน้าเกิน",
    "151": "ลดหนี้-ปรับราคาขาย",
    "152": "ลดหนี้-ลูกหนี้การค้า",
    "153": "ลดหนี้-ลูกหนี้ส่งคืนสินค้า",
    "154": "ลดหนี้-ยกเลิกใบส่งของ",
    "155": "รับชำระเช็คคืน",
    "159": "ลดหนี้ปิดยอดคงเหลือ",
    "171": "ใบรับเงินล่วงหน้า",
    "172": "ส่วนลดเงินสดปิดยอด",
    "175": "เอกสารรับเช็คล่วงหน้า",
}

CHQ_TYPE_TH: Dict[str, str] = {
    "1": "เงินสด",
    "2": "เช็ค",
    "3": "เช็คลงวันที่ล่วงหน้า",
    "4": "เงินโอน",
}

PAY_IN_TH: Dict[str, str] = {
    "L": "ในเขตสำนักหักบัญชี",
    "U": "ต่างจังหวัด",
}


class Arm230AdvanceKey(BaseModel):
    year_2d: int
    doc_code: str
    advance_no: str
    seq_no: int = 0


class Arm230AllocationInput(BaseModel):
    year_2d: int
    doc_code: str
    invoice_no: str
    seq_no: int = 0
    dept_code: str
    apply_amount: float


class Arm230SettleRequest(BaseModel):
    company_code: str = "99"
    branch_code: str = "00"
    customer_code: str
    settle_date: str
    product_car: str = "Y"
    receipt_type: str = "N"
    settlement_mode: str = "NORMAL"  # NORMAL | F1_ADV_OVER | F2_CN_BAL | F3_CN_DISC
    advance: Arm230AdvanceKey
    allocations: List[Arm230AllocationInput] = Field(default_factory=list)
    remark: Optional[str] = ""


def _d2(val: Any) -> Decimal:
    return Decimal(str(val or 0)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def _fmt_dmy(num_date: Optional[Any]) -> str:
    if num_date is None or str(num_date).strip() in ("", "0"):
        return ""
    val = int(num_date)
    if val == 0:
        return ""
    s = str(val).zfill(6)
    if len(s) == 6:
        return f"{s[4:6]}/{s[2:4]}/{s[0:2]}"
    if len(s) == 8:
        return f"{s[6:8]}/{s[4:6]}/{s[2:4]}"
    return str(val)


def _parse_dmy(d_str: Optional[Any], label: str = "วันที่ตัดยอด") -> Tuple[int, int, int, int, datetime.date]:
    if d_str is None or str(d_str).strip() == "":
        raise HTTPException(status_code=400, detail=f"กรุณาระบุ{label}ให้ถูกต้อง (วว/ดด/ปป)")
    s = str(d_str).strip().replace("-", "/").replace(".", "/")
    if s.isdigit() and len(s) == 6:
        dd, mm, yyyy = int(s[0:2]), int(s[2:4]), 2000 + int(s[4:6])
    else:
        parts = s.split("/")
        if len(parts) != 3 or not all(p.isdigit() for p in parts):
            raise HTTPException(status_code=400, detail=f"รูปแบบ{label}ไม่ถูกต้อง กรุณาระบุเป็น วว/ดด/ปป")
        if len(parts[0]) == 4:
            yyyy, mm, dd = int(parts[0]), int(parts[1]), int(parts[2])
        else:
            dd, mm = int(parts[0]), int(parts[1])
            yr = int(parts[2])
            yyyy = (2000 + yr) if len(parts[2]) == 2 else ((yr - 543) if yr >= 2400 else yr)
    if mm < 1 or mm > 12:
        raise HTTPException(status_code=400, detail=f"เดือนของ{label}ไม่ถูกต้อง (ต้องอยู่ระหว่าง 01 ถึง 12)")
    try:
        dt = datetime.date(yyyy, mm, dd)
    except ValueError:
        raise HTTPException(status_code=400, detail=f"{label}ไม่มีอยู่จริงในปฏิทิน กรุณาตรวจสอบอีกครั้ง")
    yy = int(str(dt.year)[-2:])
    ymd = int(f"{yy:02d}{dt.month:02d}{dt.day:02d}")
    return yy, dt.month, dt.day, ymd, dt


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


def _advance_dno_int(advance_no: str) -> int:
    digits = "".join(ch for ch in str(advance_no or "") if ch.isdigit())
    return int(digits[-6:]) if digits else 0


def _doc_label(dcd: str, fallback: str = "") -> str:
    code = (dcd or "").strip()
    return DOC_NAME_TH.get(code) or (fallback or "").strip() or f"เอกสาร {code}"


def _validate_company_branch(db: Session, company_code: str, branch_code: str) -> Tuple[str, str]:
    cmp = (company_code or "").strip()[:2]
    brn = (branch_code or "").strip()[:2]
    has_cmp = db.execute(
        text(
            'SELECT 1 FROM iszdta."BIKCDE" '
            'WHERE TRIM(COALESCE("FMTCDE", \'1\')) = \'1\' AND TRIM("CIDCDE") = \'CM\' '
            'AND TRIM("CNOCDE") = :c AND COALESCE(NULLIF(TRIM("STSCDE"), \'\'), \'A\') != \'I\' LIMIT 1'
        ),
        {"c": cmp},
    ).scalar()
    if not cmp or not has_cmp:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสบริษัท {cmp} ในระบบ")

    has_brn = db.execute(
        text(
            'SELECT 1 FROM iszdta."BIKCDE" '
            'WHERE TRIM(COALESCE("FMTCDE", \'1\')) = \'1\' AND TRIM("CIDCDE") = \'BN\' '
            'AND TRIM("CNOCDE") = :bn AND COALESCE(NULLIF(TRIM("STSCDE"), \'\'), \'A\') != \'I\' LIMIT 1'
        ),
        {"bn": f"{cmp}{brn}"},
    ).scalar()
    if not brn or not has_brn:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสสาขา {brn} ของบริษัท {cmp} ในระบบ")
    return cmp, brn


def _validate_department(db: Session, dept_code: str) -> str:
    dep = (dept_code or "").strip()[:2]
    has_dep = db.execute(
        text(
            'SELECT 1 FROM iszdta."BIKCDE" '
            'WHERE TRIM(COALESCE("FMTCDE", \'1\')) = \'1\' AND TRIM("CIDCDE") = \'DP\' '
            'AND TRIM("CNOCDE") = :dep AND COALESCE(NULLIF(TRIM("STSCDE"), \'\'), \'A\') != \'I\' LIMIT 1'
        ),
        {"dep": dep},
    ).scalar()
    if not dep or not has_dep:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสแผนก {dep} นี้ในระบบ")
    return dep


def _validate_doc_code(db: Session, doc_code: str) -> str:
    dcd = (doc_code or "").strip()[:3]
    has_dc = db.execute(
        text(
            'SELECT 1 FROM iszdta."BIKCDE" '
            'WHERE TRIM(COALESCE("FMTCDE", \'1\')) = \'1\' AND TRIM("CIDCDE") = \'DC\' '
            'AND TRIM("CNOCDE") = :dcd AND COALESCE(NULLIF(TRIM("STSCDE"), \'\'), \'A\') != \'I\' LIMIT 1'
        ),
        {"dcd": dcd},
    ).scalar()
    if not dcd or not has_dc:
        raise HTTPException(status_code=400, detail=f"กรุณาระบุรหัสประเภทเอกสาร {dcd} ให้ถูกต้อง")
    return dcd


def _get_company_print_header(db: Session, cmp: str, brn: str) -> Dict[str, str]:
    cm3 = db.execute(
        text(
            'SELECT TRIM(COALESCE("TNMCM3", \'\')) AS tnm, '
            'TRIM(COALESCE("ENMCM3", \'\')) AS enm, '
            'TRIM(COALESCE("TA1CM3", \'\')) AS ta1, '
            'TRIM(COALESCE("TA2CM3", \'\')) AS ta2 '
            'FROM iszdta."BIKCM3" '
            'WHERE TRIM("CMPCM3") = :cmp AND TRIM("BRNCM3") = :brn LIMIT 1'
        ),
        {"cmp": cmp, "brn": brn},
    ).mappings().first()
    suffix_map = {"00": "สำนักงานใหญ่", "01": "สาขาที่ 00001", "02": "สาขาที่ 00002"}
    suffix = suffix_map.get(brn, f"สาขา {brn}")
    if cm3:
        tnm = f"{cm3['tnm']} {suffix}".strip()
        ta1 = cm3["ta1"] or ""
        addr = f"เลขที่ {ta1}".strip() if ta1 else ""
        if cm3["ta2"]:
            addr = f"{addr} {cm3['ta2']}".strip()
        return {"company_name_th": tnm, "company_name_en": cm3["enm"] or "", "company_address": addr}
    return {"company_name_th": f"บริษัท {cmp} {suffix}", "company_name_en": "", "company_address": ""}


def _build_customer_map(db: Session) -> Dict[str, Dict[str, str]]:
    items, _ = fetch_master_customers(db, limit=5000, include_credit=False)
    out: Dict[str, Dict[str, str]] = {}
    for c in items:
        code = (c.get("customer_code") or "").strip()
        if code:
            out[code] = {
                "customer_name": c.get("customer_name") or code,
                "address1": c.get("address1") or "",
                "address2": c.get("address2") or "",
                "address": c.get("address") or "",
                "customer_group_label": c.get("customer_group_label") or "",
            }
    return out


def _build_dept_map(db: Session) -> Dict[str, str]:
    rows = db.execute(
        text(
            'SELECT TRIM("CNOCDE") AS code, TRIM(COALESCE("TNMCDE", \'\')) AS name '
            'FROM iszdta."BIKCDE" '
            'WHERE TRIM(COALESCE("FMTCDE", \'1\')) = \'1\' AND TRIM("CIDCDE") = \'DP\' '
            'AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != \'\''
        )
    ).mappings().all()
    return {r["code"]: r["name"] or r["code"] for r in rows}


@router.get("/lookups")
def arm230_lookups(db: Session = Depends(get_db)):
    """ดึงข้อมูลตัวเลือกพื้นฐานจากตารางรหัสกลาง"""
    cmps = db.execute(
        text(
            'SELECT TRIM("CNOCDE") AS code, TRIM(COALESCE("TNMCDE", \'\')) AS name '
            'FROM iszdta."BIKCDE" '
            'WHERE TRIM(COALESCE("FMTCDE", \'1\')) = \'1\' AND TRIM("CIDCDE") = \'CM\' '
            'AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != \'\' '
            'AND COALESCE(NULLIF(TRIM("STSCDE"), \'\'), \'A\') != \'I\' '
            'ORDER BY TRIM("CNOCDE")'
        )
    ).mappings().all()
    brns = db.execute(
        text(
            'SELECT TRIM("CNOCDE") AS full_code, TRIM(COALESCE("TNMCDE", \'\')) AS name '
            'FROM iszdta."BIKCDE" '
            'WHERE TRIM(COALESCE("FMTCDE", \'1\')) = \'1\' AND TRIM("CIDCDE") = \'BN\' '
            'AND "CNOCDE" IS NOT NULL AND LENGTH(TRIM("CNOCDE")) >= 4 '
            'AND COALESCE(NULLIF(TRIM("STSCDE"), \'\'), \'A\') != \'I\' '
            'ORDER BY TRIM("CNOCDE")'
        )
    ).mappings().all()
    depts = db.execute(
        text(
            'SELECT TRIM("CNOCDE") AS code, TRIM(COALESCE("TNMCDE", \'\')) AS name '
            'FROM iszdta."BIKCDE" '
            'WHERE TRIM(COALESCE("FMTCDE", \'1\')) = \'1\' AND TRIM("CIDCDE") = \'DP\' '
            'AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != \'\' '
            'AND COALESCE(NULLIF(TRIM("STSCDE"), \'\'), \'A\') != \'I\' '
            'ORDER BY TRIM("CNOCDE")'
        )
    ).mappings().all()
    banks = db.execute(
        text(
            'SELECT TRIM("CNOCDE") AS code, TRIM(COALESCE("TNMCDE", \'\')) AS name '
            'FROM iszdta."BIKCDE" '
            'WHERE TRIM(COALESCE("FMTCDE", \'1\')) = \'1\' AND TRIM("CIDCDE") = \'BK\' '
            'AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != \'\' '
            'AND COALESCE(NULLIF(TRIM("STSCDE"), \'\'), \'A\') != \'I\' '
            'ORDER BY TRIM("CNOCDE")'
        )
    ).mappings().all()
    return {
        "companies": [{"code": r["code"], "name": r["name"]} for r in cmps],
        "branches": [
            {"company_code": r["full_code"][:2], "code": r["full_code"][2:4], "name": r["name"]}
            for r in brns
        ],
        "departments": [{"code": r["code"], "name": r["name"]} for r in depts],
        "banks": [{"code": r["code"], "name": r["name"]} for r in banks],
        "advance_doc_types": [
            {"code": c, "name": DOC_NAME_TH[c]} for c in ADVANCE_DOC_CODES
        ],
        "invoice_doc_types": [
            {"code": c, "name": DOC_NAME_TH[c]} for c in INVOICE_DOC_CODES
        ],
    }


@router.get("/customers")
def arm230_customers(
    search: Optional[str] = Query(None),
    customer_group: Optional[str] = Query("ALL"),
    company_code: Optional[str] = Query("99"),
    limit: int = Query(500, ge=1, le=2000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    items, total = fetch_master_customers(
        db,
        search=search,
        customer_group=customer_group,
        company_code=company_code,
        limit=limit,
        offset=offset,
        include_credit=False,
    )
    return {"items": items, "total": total}


@router.get("/customers/{customer_code}")
def arm230_customer_detail(customer_code: str, db: Session = Depends(get_db)):
    cust = resolve_master_customer(db, customer_code)
    if not cust:
        raise HTTPException(status_code=404, detail="ไม่พบข้อมูลลูกหนี้ที่ระบุในระบบ")
    return {
        "customer_code": cust["cno"],
        "customer_code_formatted": format_customer_code_hyphen(cust["cno"]),
        "customer_name": cust["tnm"],
        "eng_name": cust["enm"],
        "address1": cust["ta1"],
        "address2": cust["ta2"],
        "address": f"{cust['ta1']} {cust['ta2']}".strip(),
    }


@router.get("/list")
def arm230_list(
    company_code: str = Query("ALL"),
    branch_code: str = Query("ALL"),
    doc_code: str = Query("ALL"),
    status: str = Query("ALL"),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    customer_code: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=2000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """รายการใบรับเงินล่วงหน้า/เครดิตโน๊ต และยอดคงเหลือรอนำไปตัด"""
    conds = ['TRIM(a."DCDAM1") IN (\'151\',\'152\',\'153\',\'154\',\'155\',\'171\',\'175\')']
    params: Dict[str, Any] = {}

    if company_code and company_code.upper() != "ALL":
        conds.append('TRIM(a."CMPAM1") = :cmp')
        params["cmp"] = company_code.strip()[:2]
    if branch_code and branch_code.upper() != "ALL":
        conds.append('TRIM(a."BRNAM1") = :brn')
        params["brn"] = branch_code.strip()[:2]
    if doc_code and doc_code.upper() != "ALL":
        conds.append('TRIM(a."DCDAM1") = :dcd')
        params["dcd"] = doc_code.strip()[:3]

    c_filter = (customer_code or "").replace("-", "").strip()
    if c_filter:
        conds.append('TRIM(a."CNOAM1") = :cno')
        params["cno"] = c_filter[:7]

    f_ymd = _parse_filter_dmy_to_ymd(date_from)
    t_ymd = _parse_filter_dmy_to_ymd(date_to)
    if f_ymd:
        conds.append('COALESCE(a."IDTAM1", 0) >= :f_ymd')
        params["f_ymd"] = f_ymd
    if t_ymd:
        conds.append('COALESCE(a."IDTAM1", 0) <= :t_ymd')
        params["t_ymd"] = t_ymd

    where_sql = " AND ".join(conds)
    rows = db.execute(
        text(f"""
            SELECT
                COALESCE(a."YARAM1", 0) AS year_2d,
                TRIM(COALESCE(a."CMPAM1", '')) AS company_code,
                TRIM(COALESCE(a."BRNAM1", '')) AS branch_code,
                TRIM(COALESCE(a."CNOAM1", '')) AS customer_code,
                TRIM(COALESCE(a."DEPAM1", '')) AS dept_code,
                TRIM(COALESCE(a."DCDAM1", '')) AS doc_code,
                TRIM(COALESCE(a."DNOAM1", '')) AS advance_no,
                COALESCE(a."SEQAM1", 0) AS seq_no,
                COALESCE(a."IDTAM1", 0) AS receipt_date_num,
                COALESCE(a."AMTAM1", 0) AS amount,
                COALESCE(a."BALAM1", 0) AS balance,
                TRIM(COALESCE(a."CYTAM1", 'BHT')) AS currency_code,
                COALESCE(a."CYRAM1", 1) AS currency_rate,
                TRIM(COALESCE(a."NTYAM1", '')) AS chq_type,
                TRIM(COALESCE(a."BNKAM1", '')) AS bank_code,
                TRIM(COALESCE(a."NTEAM1", '')) AS cheque_no,
                COALESCE(a."CDTAM1", 0) AS cheque_date_num,
                TRIM(COALESCE(a."PAYAM1", '')) AS pay_in_type,
                TRIM(COALESCE(a."PRCAM1", 'U')) AS process_flag,
                TRIM(COALESCE(a."STSAM1", 'A')) AS raw_status
            FROM iszdta."BIKAM1" a
            WHERE {where_sql}
            ORDER BY COALESCE(a."IDTAM1", 0) DESC, TRIM(a."DCDAM1") ASC, TRIM(a."DNOAM1") DESC, COALESCE(a."SEQAM1", 0) ASC
        """),
        params,
    ).mappings().all()

    cust_map = _build_customer_map(db)
    dept_map = _build_dept_map(db)

    # Aggregate allocation counts & settled totals from BIKAM2
    alloc_rows = db.execute(
        text("""
            SELECT
                TRIM(COALESCE("CMPAM2", '')) AS cmp,
                TRIM(COALESCE("BRNAM2", '')) AS brn,
                TRIM(COALESCE("CNOAM2", '')) AS cno,
                TRIM(COALESCE("DCDAM2", '')) AS dcd,
                COALESCE("DNOAM2", 0) AS dno_int,
                COUNT(*) AS cnt,
                COALESCE(SUM(COALESCE("AMTAM2", 0)), 0) AS sum_amt,
                MAX(COALESCE("IDTAM2", 0)) AS last_idt
            FROM iszdta."BIKAM2"
            WHERE COALESCE(NULLIF(TRIM("STSAM2"), ''), 'A') = 'A'
              AND TRIM(COALESCE("DCDAM2", '')) IN ('151','152','153','154','155','171','175')
            GROUP BY 1, 2, 3, 4, 5
        """)
    ).mappings().all()
    alloc_map: Dict[Tuple[str, str, str, str, int], Dict[str, Any]] = {}
    for ar in alloc_rows:
        alloc_map[(ar["cmp"], ar["brn"], ar["cno"], ar["dcd"], int(ar["dno_int"]))] = {
            "cnt": int(ar["cnt"] or 0),
            "sum_amt": _d2(ar["sum_amt"]),
            "last_idt": int(ar["last_idt"] or 0),
        }

    st_filter = (status or "ALL").strip().upper()
    q = (search or "").strip().lower()
    q_nodash = q.replace("-", "")

    filtered: List[Dict[str, Any]] = []
    total_amount = Decimal("0.00")
    total_settled = Decimal("0.00")
    total_balance = Decimal("0.00")

    for r in rows:
        cno = r["customer_code"]
        c_info = cust_map.get(cno) or {}
        cname = c_info.get("customer_name") or cno
        cno_fmt = format_customer_code_hyphen(cno)
        amt = _d2(r["amount"])
        bal = _d2(r["balance"])
        settled = _d2(max(Decimal("0.00"), amt - bal))
        raw_st = r["raw_status"] or "A"
        prc = r["process_flag"] or "U"

        if raw_st == "I":
            st_code, st_label = "CANCELLED", "ยกเลิก"
        elif bal <= Decimal("0.00") or prc == "P":
            st_code, st_label = "SETTLED", "ตัดครบแล้ว"
        elif bal < amt:
            st_code, st_label = "PARTIAL", "ตัดบางส่วน"
        else:
            st_code, st_label = "OPEN", "รอตัดยอด"

        if st_filter != "ALL" and st_code != st_filter:
            continue

        dno_int = _advance_dno_int(r["advance_no"])
        am2_stat = alloc_map.get((r["company_code"], r["branch_code"], cno, r["doc_code"], dno_int), {})
        doc_name = _doc_label(r["doc_code"])
        dept_code = r["dept_code"]
        dept_name = dept_map.get(dept_code, dept_code)

        if q:
            hay = (
                f"{r['advance_no']} {r['doc_code']} {doc_name} {cno} {cno_fmt} "
                f"{cname} {r['cheque_no']} {r['bank_code']} {dept_name}"
            ).lower()
            if q not in hay and q_nodash not in hay:
                continue

        if st_code != "CANCELLED":
            total_amount += amt
            total_settled += settled
            total_balance += bal

        filtered.append({
            "year_2d": int(r["year_2d"]),
            "company_code": r["company_code"],
            "branch_code": r["branch_code"],
            "customer_code": cno,
            "customer_code_formatted": cno_fmt,
            "customer_name": cname,
            "dept_code": dept_code,
            "dept_name": dept_name,
            "doc_code": r["doc_code"],
            "doc_name": doc_name,
            "advance_no": r["advance_no"],
            "advance_dno_int": dno_int,
            "seq_no": int(r["seq_no"]),
            "receipt_date_num": int(r["receipt_date_num"]),
            "receipt_date": _fmt_dmy(r["receipt_date_num"]),
            "amount": float(amt),
            "settled_amount": float(settled),
            "balance": float(bal),
            "currency_code": r["currency_code"] or "BHT",
            "currency_rate": float(r["currency_rate"] or 1),
            "chq_type": r["chq_type"],
            "chq_type_name": CHQ_TYPE_TH.get(r["chq_type"], r["chq_type"] or "-"),
            "bank_code": r["bank_code"],
            "cheque_no": r["cheque_no"],
            "cheque_date": _fmt_dmy(r["cheque_date_num"]),
            "pay_in_type": r["pay_in_type"],
            "process_flag": prc,
            "raw_status": raw_st,
            "status_code": st_code,
            "status_label": st_label,
            "allocation_count": am2_stat.get("cnt", 0),
            "last_settled_date": _fmt_dmy(am2_stat.get("last_idt", 0)),
        })

    total = len(filtered)
    paged = filtered[offset : offset + limit]
    return {
        "items": paged,
        "total": total,
        "total_amount": float(total_amount),
        "total_settled": float(total_settled),
        "total_balance": float(total_balance),
    }


@router.get("/customer-advances")
def arm230_customer_advances(
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    customer_code: str = Query(...),
    doc_code: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """ดึงรายการใบรับเงินล่วงหน้า/เครดิตโน๊ต ที่มียอดคงเหลือของลูกหนี้ (SUBR02 / SCRDA1)"""
    cmp, brn = _validate_company_branch(db, company_code, branch_code)
    cust = resolve_master_customer(db, customer_code)
    if not cust:
        raise HTTPException(status_code=404, detail="ไม่พบข้อมูลลูกหนี้ที่ระบุในระบบ")
    cno = cust["cno"]

    conds = [
        'TRIM("CMPAM1") = :cmp',
        'TRIM("BRNAM1") = :brn',
        'TRIM("CNOAM1") = :cno',
        'COALESCE(NULLIF(TRIM("STSAM1"), \'\'), \'A\') = \'A\'',
        'COALESCE(NULLIF(TRIM("PRCAM1"), \'\'), \'U\') != \'P\'',
        'COALESCE("BALAM1", 0) > 0',
        'TRIM("DCDAM1") IN (\'151\',\'152\',\'153\',\'154\',\'155\',\'171\',\'175\')',
    ]
    params: Dict[str, Any] = {"cmp": cmp, "brn": brn, "cno": cno}
    if doc_code and doc_code.upper() != "ALL":
        conds.append('TRIM("DCDAM1") = :dcd')
        params["dcd"] = doc_code.strip()[:3]

    rows = db.execute(
        text(f"""
            SELECT
                COALESCE("YARAM1", 0) AS year_2d,
                TRIM(COALESCE("CMPAM1", '')) AS company_code,
                TRIM(COALESCE("BRNAM1", '')) AS branch_code,
                TRIM(COALESCE("CNOAM1", '')) AS customer_code,
                TRIM(COALESCE("DEPAM1", '')) AS dept_code,
                TRIM(COALESCE("DCDAM1", '')) AS doc_code,
                TRIM(COALESCE("DNOAM1", '')) AS advance_no,
                COALESCE("SEQAM1", 0) AS seq_no,
                COALESCE("IDTAM1", 0) AS receipt_date_num,
                COALESCE("AMTAM1", 0) AS amount,
                COALESCE("BALAM1", 0) AS balance,
                TRIM(COALESCE("CYTAM1", 'BHT')) AS currency_code,
                COALESCE("CYRAM1", 1) AS currency_rate,
                TRIM(COALESCE("NTYAM1", '')) AS chq_type,
                TRIM(COALESCE("BNKAM1", '')) AS bank_code,
                TRIM(COALESCE("NTEAM1", '')) AS cheque_no,
                COALESCE("CDTAM1", 0) AS cheque_date_num,
                TRIM(COALESCE("PAYAM1", '')) AS pay_in_type
            FROM iszdta."BIKAM1"
            WHERE {" AND ".join(conds)}
            ORDER BY TRIM("DEPAM1") ASC, TRIM("DCDAM1") ASC, COALESCE("IDTAM1", 0) DESC, TRIM("DNOAM1") ASC, COALESCE("SEQAM1", 0) ASC
        """),
        params,
    ).mappings().all()

    dept_map = _build_dept_map(db)
    items: List[Dict[str, Any]] = []
    total_bal = Decimal("0.00")

    for r in rows:
        dno_int = _advance_dno_int(r["advance_no"])
        rrc_row = db.execute(
            text("""
                SELECT TRIM(COALESCE("RRCRT2", '')) AS rrc
                FROM iszdta."BIKRT2"
                WHERE TRIM("CMPRT2") = :cmp
                  AND TRIM("BRNRT2") = :brn
                  AND "YARRT2" = :yar
                  AND TRIM("DCDRT2") IN (:dcd, '171')
                  AND "DNORT2" = :dno_int
                  AND COALESCE("RRCRT2", '') != ''
                ORDER BY "SEQRT2" ASC
                LIMIT 1
            """),
            {"cmp": cmp, "brn": brn, "yar": int(r["year_2d"]), "dcd": r["doc_code"], "dno_int": dno_int},
        ).mappings().first()
        amt = _d2(r["amount"])
        bal = _d2(r["balance"])
        total_bal += bal
        items.append({
            "year_2d": int(r["year_2d"]),
            "company_code": cmp,
            "branch_code": brn,
            "customer_code": cno,
            "customer_code_formatted": format_customer_code_hyphen(cno),
            "customer_name": cust["tnm"],
            "dept_code": r["dept_code"],
            "dept_name": dept_map.get(r["dept_code"], r["dept_code"]),
            "doc_code": r["doc_code"],
            "doc_name": _doc_label(r["doc_code"]),
            "advance_no": r["advance_no"],
            "advance_dno_int": dno_int,
            "seq_no": int(r["seq_no"]),
            "receipt_date_num": int(r["receipt_date_num"]),
            "receipt_date": _fmt_dmy(r["receipt_date_num"]),
            "chq_type": r["chq_type"],
            "chq_type_name": CHQ_TYPE_TH.get(r["chq_type"], r["chq_type"] or "-"),
            "bank_code": r["bank_code"],
            "cheque_no": r["cheque_no"],
            "cheque_date": _fmt_dmy(r["cheque_date_num"]),
            "pay_in_type": r["pay_in_type"],
            "orig_receipt_no": (rrc_row["rrc"] if rrc_row else "") or "",
            "amount": float(amt),
            "balance": float(bal),
            "currency_code": r["currency_code"] or "BHT",
            "currency_rate": float(r["currency_rate"] or 1),
        })

    return {
        "customer": {
            "customer_code": cno,
            "customer_code_formatted": format_customer_code_hyphen(cno),
            "customer_name": cust["tnm"],
            "address1": cust["ta1"],
            "address2": cust["ta2"],
            "address": f"{cust['ta1']} {cust['ta2']}".strip(),
        },
        "items": items,
        "total": len(items),
        "total_balance": float(total_bal),
    }


@router.get("/customer-invoices")
def arm230_customer_invoices(
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    customer_code: str = Query(...),
    sales_type: str = Query("ALL"),  # ALL | CREDIT | CASH | 112 | 115 | 125
    db: Session = Depends(get_db),
):
    """ดึงใบกำกับภาษีค้างชำระของลูกหนี้ที่จะนำไปตัดยอด (DSPPAY / SCRDA2)"""
    cmp, brn = _validate_company_branch(db, company_code, branch_code)
    cust = resolve_master_customer(db, customer_code)
    if not cust:
        raise HTTPException(status_code=404, detail="ไม่พบข้อมูลลูกหนี้ที่ระบุในระบบ")
    cno = cust["cno"]

    st = (sales_type or "ALL").strip().upper()
    if st == "CASH" or st == "112":
        doc_filter = "TRIM(\"DCDAM1\") = '112'"
    elif st == "CREDIT":
        doc_filter = "TRIM(\"DCDAM1\") IN ('115', '125')"
    elif st in ("115", "125"):
        doc_filter = f"TRIM(\"DCDAM1\") = '{st}'"
    else:
        doc_filter = "TRIM(\"DCDAM1\") IN ('112', '115', '125')"

    rows = db.execute(
        text(f"""
            SELECT
                COALESCE("YARAM1", 0) AS year_2d,
                TRIM(COALESCE("CMPAM1", '')) AS company_code,
                TRIM(COALESCE("BRNAM1", '')) AS branch_code,
                TRIM(COALESCE("CNOAM1", '')) AS customer_code,
                TRIM(COALESCE("DEPAM1", '')) AS dept_code,
                TRIM(COALESCE("DCDAM1", '')) AS doc_code,
                TRIM(COALESCE("DNOAM1", '')) AS invoice_no,
                COALESCE("SEQAM1", 0) AS seq_no,
                COALESCE("IDTAM1", 0) AS invoice_date_num,
                COALESCE("DDTAM1", 0) AS due_date_num,
                TRIM(COALESCE("CYTAM1", 'BHT')) AS currency_code,
                COALESCE("CYRAM1", 1) AS currency_rate,
                COALESCE("AMTAM1", 0) AS amount,
                COALESCE("BALAM1", 0) AS balance
            FROM iszdta."BIKAM1"
            WHERE TRIM("CMPAM1") = :cmp
              AND TRIM("BRNAM1") = :brn
              AND TRIM("CNOAM1") = :cno
              AND COALESCE(NULLIF(TRIM("STSAM1"), ''), 'A') = 'A'
              AND COALESCE("SEQAM1", 0) = 0
              AND COALESCE("BALAM1", 0) > 0
              AND {doc_filter}
            ORDER BY TRIM("DEPAM1") ASC, COALESCE("IDTAM1", 0) DESC, TRIM("DNOAM1") ASC
        """),
        {"cmp": cmp, "brn": brn, "cno": cno},
    ).mappings().all()

    dept_map = _build_dept_map(db)
    items: List[Dict[str, Any]] = []
    total_bal = Decimal("0.00")

    for r in rows:
        amt = _d2(r["amount"])
        bal = _d2(r["balance"])
        total_bal += bal
        am2_cnt = int(
            db.execute(
                text("""
                    SELECT COUNT(*) FROM iszdta."BIKAM2"
                    WHERE TRIM("CMPAM2") = :cmp AND TRIM("BRNAM2") = :brn
                      AND "YARAM2" = :yar AND TRIM("RDCAM2") = :rdc AND TRIM("RDNAM2") = :rdn
                """),
                {"cmp": cmp, "brn": brn, "yar": int(r["year_2d"]), "rdc": r["doc_code"], "rdn": r["invoice_no"]},
            ).scalar()
            or 0
        )
        items.append({
            "year_2d": int(r["year_2d"]),
            "company_code": cmp,
            "branch_code": brn,
            "customer_code": cno,
            "dept_code": r["dept_code"],
            "dept_name": dept_map.get(r["dept_code"], r["dept_code"]),
            "doc_code": r["doc_code"],
            "doc_name": _doc_label(r["doc_code"]),
            "invoice_no": r["invoice_no"],
            "seq_no": int(r["seq_no"]),
            "invoice_date_num": int(r["invoice_date_num"]),
            "invoice_date": _fmt_dmy(r["invoice_date_num"]),
            "due_date": _fmt_dmy(r["due_date_num"]),
            "currency_code": r["currency_code"] or "BHT",
            "currency_rate": float(r["currency_rate"] or 1),
            "amount": float(amt),
            "balance": float(bal),
            "existing_am2_count": am2_cnt,
        })

    return {"items": items, "total": len(items), "total_balance": float(total_bal)}


def _build_advance_detail(
    db: Session,
    year_2d: int,
    company_code: str,
    branch_code: str,
    doc_code: str,
    advance_no: str,
    seq_no: int = 0,
) -> Dict[str, Any]:
    cmp = (company_code or "").strip()[:2]
    brn = (branch_code or "").strip()[:2]
    dcd = (doc_code or "").strip()[:3]
    adv_no = (advance_no or "").strip()

    adv = db.execute(
        text("""
            SELECT
                COALESCE("YARAM1", 0) AS year_2d,
                TRIM(COALESCE("CMPAM1", '')) AS company_code,
                TRIM(COALESCE("BRNAM1", '')) AS branch_code,
                TRIM(COALESCE("CNOAM1", '')) AS customer_code,
                TRIM(COALESCE("DEPAM1", '')) AS dept_code,
                TRIM(COALESCE("DCDAM1", '')) AS doc_code,
                TRIM(COALESCE("DNOAM1", '')) AS advance_no,
                COALESCE("SEQAM1", 0) AS seq_no,
                COALESCE("IDTAM1", 0) AS receipt_date_num,
                COALESCE("AMTAM1", 0) AS amount,
                COALESCE("BALAM1", 0) AS balance,
                TRIM(COALESCE("CYTAM1", 'BHT')) AS currency_code,
                COALESCE("CYRAM1", 1) AS currency_rate,
                TRIM(COALESCE("NTYAM1", '')) AS chq_type,
                TRIM(COALESCE("BNKAM1", '')) AS bank_code,
                TRIM(COALESCE("NTEAM1", '')) AS cheque_no,
                COALESCE("CDTAM1", 0) AS cheque_date_num,
                TRIM(COALESCE("PAYAM1", '')) AS pay_in_type,
                TRIM(COALESCE("PRCAM1", 'U')) AS process_flag,
                TRIM(COALESCE("STSAM1", 'A')) AS raw_status
            FROM iszdta."BIKAM1"
            WHERE "YARAM1" = :yar
              AND TRIM("CMPAM1") = :cmp
              AND TRIM("BRNAM1") = :brn
              AND TRIM("DCDAM1") = :dcd
              AND TRIM("DNOAM1") = :adv_no
              AND COALESCE("SEQAM1", 0) = :seq
            LIMIT 1
        """),
        {"yar": year_2d, "cmp": cmp, "brn": brn, "dcd": dcd, "adv_no": adv_no, "seq": seq_no},
    ).mappings().first()
    if not adv:
        raise HTTPException(status_code=404, detail="ไม่พบข้อมูลใบรับเงินล่วงหน้าหรือเครดิตโน๊ตที่ระบุ")

    cno = adv["customer_code"]
    cust = resolve_master_customer(db, cno)
    dept_map = _build_dept_map(db)
    dno_int = _advance_dno_int(adv_no)

    alloc_rows = db.execute(
        text("""
            SELECT
                COALESCE(m."YARAM2", 0) AS year_2d,
                TRIM(COALESCE(m."DCDAM2", '')) AS apply_doc_code,
                COALESCE(m."DNOAM2", 0) AS apply_doc_no,
                COALESCE(m."SEQAM2", 0) AS seq_no,
                TRIM(COALESCE(m."RDCAM2", '')) AS invoice_doc_code,
                TRIM(COALESCE(m."RDNAM2", '')) AS invoice_no,
                COALESCE(m."RSQAM2", 0) AS invoice_seq,
                COALESCE(m."RDTAM2", 0) AS invoice_date_num,
                COALESCE(m."IDTAM2", 0) AS applied_date_num,
                TRIM(COALESCE(m."DEPAM2", '')) AS dept_code,
                COALESCE(m."AMTAM2", 0) AS applied_amount,
                COALESCE(m."ACYAM2", 0) AS applied_currency_amount,
                TRIM(COALESCE(m."BNKAM2", '')) AS bank_code,
                TRIM(COALESCE(m."NTEAM2", '')) AS cheque_no,
                TRIM(COALESCE(m."STSAM2", 'A')) AS status,
                COALESCE((
                    SELECT TRIM(COALESCE(r."NARRT2", ''))
                    FROM iszdta."BIKRT2" r
                    WHERE r."YARRT2" = m."YARAM2"
                      AND TRIM(r."CMPRT2") = TRIM(m."CMPAM2")
                      AND TRIM(r."BRNRT2") = TRIM(m."BRNAM2")
                      AND TRIM(r."DCDRT2") = TRIM(m."DCDAM2")
                      AND r."DNORT2" = m."DNOAM2"
                      AND r."SEQRT2" = m."SEQAM2"
                    LIMIT 1
                ), '') AS remark
            FROM iszdta."BIKAM2" m
            WHERE TRIM(m."CMPAM2") = :cmp
              AND TRIM(m."BRNAM2") = :brn
              AND TRIM(m."CNOAM2") = :cno
              AND m."DNOAM2" = :dno_int
              AND TRIM(m."DCDAM2") IN (:dcd, '132', '159', '172')
            ORDER BY COALESCE(m."IDTAM2", 0) DESC, COALESCE(m."SEQAM2", 0) ASC, COALESCE(m."RSQAM2", 0) ASC
        """),
        {"cmp": cmp, "brn": brn, "cno": cno, "dno_int": dno_int, "dcd": dcd},
    ).mappings().all()

    amt = _d2(adv["amount"])
    bal = _d2(adv["balance"])
    settled = _d2(max(Decimal("0.00"), amt - bal))
    raw_st = adv["raw_status"] or "A"
    prc = adv["process_flag"] or "U"
    if raw_st == "I":
        st_code, st_label = "CANCELLED", "ยกเลิก"
    elif bal <= Decimal("0.00") or prc == "P":
        st_code, st_label = "SETTLED", "ตัดครบแล้ว"
    elif bal < amt:
        st_code, st_label = "PARTIAL", "ตัดบางส่วน"
    else:
        st_code, st_label = "OPEN", "รอตัดยอด"

    allocations = [
        {
            "year_2d": int(ar["year_2d"]),
            "apply_doc_code": ar["apply_doc_code"],
            "apply_doc_name": _doc_label(ar["apply_doc_code"]),
            "apply_doc_no": int(ar["apply_doc_no"]),
            "seq_no": int(ar["seq_no"]),
            "invoice_doc_code": ar["invoice_doc_code"],
            "invoice_doc_name": _doc_label(ar["invoice_doc_code"]),
            "invoice_no": ar["invoice_no"],
            "invoice_seq": int(ar["invoice_seq"]),
            "invoice_date": _fmt_dmy(ar["invoice_date_num"]),
            "applied_date": _fmt_dmy(ar["applied_date_num"]),
            "dept_code": ar["dept_code"],
            "dept_name": dept_map.get(ar["dept_code"], ar["dept_code"]),
            "applied_amount": float(_d2(ar["applied_amount"])),
            "bank_code": ar["bank_code"],
            "cheque_no": ar["cheque_no"],
            "status": ar["status"],
            "remark": ar["remark"],
        }
        for ar in alloc_rows
    ]

    return {
        "year_2d": int(adv["year_2d"]),
        "company_code": cmp,
        "branch_code": brn,
        "customer_code": cno,
        "customer_code_formatted": format_customer_code_hyphen(cno),
        "customer_name": cust["tnm"] if cust else cno,
        "address1": cust["ta1"] if cust else "",
        "address2": cust["ta2"] if cust else "",
        "dept_code": adv["dept_code"],
        "dept_name": dept_map.get(adv["dept_code"], adv["dept_code"]),
        "doc_code": dcd,
        "doc_name": _doc_label(dcd),
        "advance_no": adv["advance_no"],
        "advance_dno_int": dno_int,
        "seq_no": int(adv["seq_no"]),
        "receipt_date": _fmt_dmy(adv["receipt_date_num"]),
        "amount": float(amt),
        "settled_amount": float(settled),
        "balance": float(bal),
        "chq_type": adv["chq_type"],
        "chq_type_name": CHQ_TYPE_TH.get(adv["chq_type"], adv["chq_type"] or "-"),
        "bank_code": adv["bank_code"],
        "cheque_no": adv["cheque_no"],
        "cheque_date": _fmt_dmy(adv["cheque_date_num"]),
        "pay_in_type": adv["pay_in_type"],
        "status_code": st_code,
        "status_label": st_label,
        "company_header": _get_company_print_header(db, cmp, brn),
        "allocations": allocations,
    }


@router.get("/detail")
def arm230_detail(
    year_2d: int = Query(...),
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    doc_code: str = Query(...),
    advance_no: str = Query(...),
    seq_no: int = Query(0),
    db: Session = Depends(get_db),
):
    """ดึงรายละเอียดใบรับเงินล่วงหน้า/เครดิตโน๊ต และประวัติการตัดยอด"""
    return _build_advance_detail(db, year_2d, company_code, branch_code, doc_code, advance_no, seq_no)


def _insert_bikam2_and_bikrt2_row(
    db: Session,
    *,
    settle_year: int,
    settle_ymd: int,
    cmp: str,
    brn: str,
    cno: str,
    inv_row: Dict[str, Any],
    adv_row: Dict[str, Any],
    cust: Dict[str, str],
    dcd_to_write: str,
    adv_dno_int: int,
    amt_bht: Decimal,
    amt_cur: Decimal,
    wrate: Decimal,
    ptprt2: str,
    remark: str,
    is_secondary_172: bool = False,
) -> Tuple[int, int]:
    """Insert 1 row into BIKAM2 and BIKRT2 with collision-free PK sequences."""
    inv_dcd = (inv_row["DCDAM1"] or "").strip()[:3]
    inv_no = (inv_row["DNOAM1"] or "").strip()[:30]
    inv_seq = int(inv_row["SEQAM1"] or 0)
    inv_dep = (inv_row["DEPAM1"] or "").strip()[:2]
    inv_idt = int(inv_row["IDTAM1"] or 0)
    adv_idt = int(adv_row["IDTAM1"] or 0)
    chq_dt = int(adv_row["CDTAM1"] or 0)

    next_rsq_am2 = int(
        db.execute(
            text("""
                SELECT COALESCE(MAX("RSQAM2"), 0) + 1
                FROM iszdta."BIKAM2"
                WHERE TRIM("CMPAM2") = :cmp
                  AND TRIM("BRNAM2") = :brn
                  AND "YARAM2" = :yar
                  AND TRIM("RDCAM2") = :rdc
                  AND TRIM("RDNAM2") = :rdn
            """),
            {"cmp": cmp, "brn": brn, "yar": settle_year, "rdc": inv_dcd, "rdn": inv_no},
        ).scalar()
        or 1
    )

    next_seq_am2 = int(
        db.execute(
            text("""
                SELECT COALESCE(MAX("SEQAM2"), 0) + 1
                FROM iszdta."BIKAM2"
                WHERE "YARAM2" = :yar
                  AND TRIM("CMPAM2") = :cmp
                  AND TRIM("BRNAM2") = :brn
                  AND TRIM("DCDAM2") = :dcd
                  AND "DNOAM2" = :dno
            """),
            {"yar": settle_year, "cmp": cmp, "brn": brn, "dcd": dcd_to_write, "dno": adv_dno_int},
        ).scalar()
        or 1
    )

    next_seq_rt2 = int(
        db.execute(
            text("""
                SELECT COALESCE(MAX("SEQRT2"), 0) + 1
                FROM iszdta."BIKRT2"
                WHERE "YARRT2" = :yar
                  AND TRIM("CMPRT2") = :cmp
                  AND TRIM("BRNRT2") = :brn
                  AND TRIM("DCDRT2") = :dcd
                  AND "DNORT2" = :dno
            """),
            {"yar": settle_year, "cmp": cmp, "brn": brn, "dcd": dcd_to_write, "dno": adv_dno_int},
        ).scalar()
        or 1
    )

    idt_am2 = adv_idt if is_secondary_172 else settle_ymd
    ddt_am2 = chq_dt if is_secondary_172 else 0

    db.execute(
        text("""
            INSERT INTO iszdta."BIKAM2" (
                "STSAM2", "YARAM2", "CNOAM2", "CMPAM2",
                "RDTAM2", "RDCAM2", "RDNAM2", "RSQAM2",
                "BRNAM2", "DEPAM2", "PRTAM2", "IDTAM2",
                "DCDAM2", "DNOAM2", "SEQAM2", "ATPAM2",
                "ACYAM2", "AMTAM2",
                "REGAM2", "AREAM2", "SUBAM2", "AMPAM2", "CTPAM2", "DTLAM2",
                "CDTAM2", "PAYAM2", "BNKAM2", "NTEAM2", "NTPAM2",
                "ABBAM2", "DDTAM2"
            ) VALUES (
                'A', :yar, :cno, :cmp,
                :rdt, :rdc, :rdn, :rsq,
                :brn, :dep, 'Y', :idt,
                :dcd, :dno, :seq, 'C',
                :acy, :amt,
                :reg, :are, :sub, :amp, :ctp, :dtl,
                :cdt, :pay, :bnk, :nte, :ntp,
                '', :ddt
            )
        """),
        {
            "yar": settle_year,
            "cno": cno[:7],
            "cmp": cmp[:2],
            "rdt": inv_idt,
            "rdc": inv_dcd,
            "rdn": inv_no,
            "rsq": next_rsq_am2,
            "brn": brn[:2],
            "dep": inv_dep,
            "idt": idt_am2,
            "dcd": dcd_to_write[:3],
            "dno": adv_dno_int,
            "seq": next_seq_am2,
            "acy": amt_cur,
            "amt": amt_bht,
            "reg": (cust.get("reg") or "")[:1],
            "are": (cust.get("are") or "")[:1],
            "sub": (cust.get("sub") or "")[:1],
            "amp": (cust.get("amp") or "")[:2],
            "ctp": (cust.get("ctp") or "")[:2],
            "dtl": (cust.get("cps") or "")[:4],
            "cdt": chq_dt,
            "pay": (adv_row["PAYAM1"] or "")[:1],
            "bnk": (adv_row["BNKAM1"] or "")[:3],
            "nte": (adv_row["NTEAM1"] or "")[:8],
            "ntp": (adv_row["NTYAM1"] or "")[:1],
            "ddt": ddt_am2,
        },
    )

    db.execute(
        text("""
            INSERT INTO iszdta."BIKRT2" (
                "STSRT2", "YARRT2", "CMPRT2", "BRNRT2", "CNORT2",
                "RDCRT2", "RDNRT2", "RSQRT2", "RDTRT2", "DEPRT2",
                "PTPRT2", "IDTRT2", "DCDRT2", "DNORT2", "SEQRT2",
                "CYTRT2", "CYRRT2", "ATPRT2", "CATRT2", "AMTRT2",
                "REGRT2", "ARERT2", "SUBRT2", "AMPRT2", "CTPRT2", "CPSRT2",
                "DDTRT2", "PINRT2", "BAKRT2", "NOTRT2", "NTYRT2",
                "TGLRT2", "TCFRT2", "NARRT2"
            ) VALUES (
                'A', :yar, :cmp, :brn, :cno,
                :rdc, :rdn, :rsq, :rdt, :dep,
                :ptp, :idt, :dcd, :dno, :seq,
                :cyt, :cyr, 'C', :cat, :amt,
                :reg, :are, :sub, :amp, :ctp, :cps,
                :ddt, :pin, :bak, :not_no, :nty,
                'N', 'N', :nar
            )
        """),
        {
            "yar": settle_year,
            "cmp": cmp[:2],
            "brn": brn[:2],
            "cno": cno[:7],
            "rdc": inv_dcd,
            "rdn": inv_no,
            "rsq": inv_seq,
            "rdt": inv_idt,
            "dep": inv_dep,
            "ptp": ptprt2,
            "idt": settle_ymd,
            "dcd": dcd_to_write[:3],
            "dno": adv_dno_int,
            "seq": next_seq_rt2,
            "cyt": (inv_row["CYTAM1"] or "BHT")[:3],
            "cyr": wrate,
            "cat": amt_cur,
            "amt": amt_bht,
            "reg": (cust.get("reg") or "")[:1],
            "are": (cust.get("are") or "")[:1],
            "sub": (cust.get("sub") or "")[:1],
            "amp": (cust.get("amp") or "")[:2],
            "ctp": (cust.get("ctp") or "")[:2],
            "cps": (cust.get("cps") or "")[:3],
            "ddt": chq_dt,
            "pin": (adv_row["PAYAM1"] or "")[:1],
            "bak": (adv_row["BNKAM1"] or "")[:3],
            "not_no": (adv_row["NTEAM1"] or "")[:8],
            "nty": (adv_row["NTYAM1"] or "")[:1],
            "nar": (remark or "")[:60],
        },
    )
    return next_rsq_am2, next_seq_rt2


@router.post("/settle")
def arm230_settle(req: Arm230SettleRequest, db: Session = Depends(get_db)):
    """บันทึกจับคู่ตัดยอดใบรับเงินล่วงหน้า/เครดิตโน๊ต กับใบกำกับภาษี (Atomic FOR UPDATE)"""
    cmp, brn = _validate_company_branch(db, req.company_code, req.branch_code)
    cust = resolve_master_customer(db, req.customer_code)
    if not cust:
        raise HTTPException(status_code=400, detail="ไม่พบข้อมูลลูกหนี้ที่ระบุในระบบ")
    cno = cust["cno"]

    settle_yy, _, _, settle_ymd, _ = _parse_dmy(req.settle_date, "วันที่ตัดยอด")
    mode = (req.settlement_mode or "NORMAL").strip().upper()
    if mode not in ("NORMAL", "F1_ADV_OVER", "F2_CN_BAL", "F3_CN_DISC"):
        raise HTTPException(status_code=400, detail="รูปแบบการปิดยอดไม่ถูกต้อง")

    adv_dcd = _validate_doc_code(db, req.advance.doc_code)
    adv_no = (req.advance.advance_no or "").strip()
    if not adv_no:
        raise HTTPException(status_code=400, detail="กรุณาระบุเลขที่ใบรับเงินล่วงหน้าหรือเครดิตโน๊ต")
    adv_dno_int = _advance_dno_int(adv_no)
    if adv_dno_int <= 0:
        raise HTTPException(status_code=400, detail="เลขที่ใบรับเงินล่วงหน้าหรือเครดิตโน๊ตไม่ถูกต้อง")

    if not req.allocations:
        raise HTTPException(status_code=400, detail="กรุณาเลือกรายการใบกำกับภาษีที่ต้องการตัดยอดอย่างน้อย 1 รายการ")
    if mode != "NORMAL" and len(req.allocations) != 1:
        raise HTTPException(status_code=400, detail="โหมดปิดยอดส่วนต่างพิเศษรองรับการตัดยอดครั้งละ 1 ใบกำกับภาษีเท่านั้น")

    try:
        adv_row = db.execute(
            text("""
                SELECT * FROM iszdta."BIKAM1"
                WHERE "YARAM1" = :yar AND TRIM("CMPAM1") = :cmp AND TRIM("BRNAM1") = :brn
                  AND TRIM("CNOAM1") = :cno AND TRIM("DCDAM1") = :dcd AND TRIM("DNOAM1") = :dno
                  AND COALESCE("SEQAM1", 0) = :seq
                FOR UPDATE
            """),
            {"yar": req.advance.year_2d, "cmp": cmp, "brn": brn, "cno": cno, "dcd": adv_dcd, "dno": adv_no, "seq": req.advance.seq_no},
        ).mappings().first()
        if not adv_row or (adv_row["STSAM1"] or "A").strip() != "A":
            raise HTTPException(status_code=400, detail="ไม่พบข้อมูลใบรับเงินล่วงหน้าหรือเครดิตโน๊ตในระบบ")

        adv_bal_before = _d2(adv_row["BALAM1"])
        if adv_bal_before <= Decimal("0.00"):
            raise HTTPException(status_code=400, detail="ใบรับเงินล่วงหน้า/เครดิตโน๊ตนี้มียอดคงเหลือเป็น 0 ไม่สามารถตัดยอดได้")

        adv_rate = Decimal(str(adv_row["CYRAM1"] or 1))
        adv_dep = (adv_row["DEPAM1"] or "").strip()[:2]
        ptprt2 = "C" if (req.receipt_type or "N").strip().upper() == "Y" else "P"
        total_apply = Decimal("0.00")
        created_rows: List[Dict[str, Any]] = []

        for line in req.allocations:
            dep = _validate_department(db, line.dept_code)
            wpayat = _d2(line.apply_amount)
            if wpayat <= Decimal("0.00"):
                raise HTTPException(status_code=400, detail=f"จำนวนเงินตัดยอดของใบกำกับ {line.invoice_no} ต้องมากกว่า 0")
            total_apply += wpayat

            inv_row = db.execute(
                text("""
                    SELECT * FROM iszdta."BIKAM1"
                    WHERE "YARAM1" = :yar AND TRIM("CMPAM1") = :cmp AND TRIM("BRNAM1") = :brn
                      AND TRIM("CNOAM1") = :cno AND TRIM("DEPAM1") = :dep
                      AND TRIM("DCDAM1") = :dcd AND TRIM("DNOAM1") = :dno
                      AND COALESCE("SEQAM1", 0) = :seq
                    FOR UPDATE
                """),
                {"yar": line.year_2d, "cmp": cmp, "brn": brn, "cno": cno, "dep": dep, "dcd": line.doc_code.strip()[:3], "dno": line.invoice_no.strip(), "seq": line.seq_no},
            ).mappings().first()
            if not inv_row or (inv_row["STSAM1"] or "A").strip() != "A":
                raise HTTPException(status_code=400, detail=f"ไม่พบใบกำกับภาษีเลขที่ {line.invoice_no} หรือเอกสารไม่มีสถานะปกติ")

            watrec = _d2(inv_row["BALAM1"])
            if watrec <= Decimal("0.00"):
                raise HTTPException(status_code=400, detail=f"ใบกำกับภาษีเลขที่ {line.invoice_no} ไม่มียอดค้างชำระแล้ว")

            if mode == "NORMAL" and wpayat > watrec:
                raise HTTPException(status_code=400, detail=f"จำนวนเงินตัดยอดใบกำกับ {line.invoice_no} เกินยอดค้างชำระ ({watrec:,.2f} บาท)")
            if mode == "F1_ADV_OVER" and wpayat <= watrec:
                raise HTTPException(status_code=400, detail="การปรับยอดรับล่วงหน้าเกิน ใช้ได้เมื่อยอดตัดมากกว่ายอดค้างใบกำกับเท่านั้น")
            if mode in ("F2_CN_BAL", "F3_CN_DISC") and wpayat >= watrec:
                raise HTTPException(status_code=400, detail="การออกลดหนี้/ส่วนลดปิดยอด ใช้ได้เมื่อยอดตัดน้อยกว่ายอดค้างใบกำกับเท่านั้น")

            wrate = Decimal(str(inv_row["CYRAM1"] or 1))
            watcur = (wpayat * wrate).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
            watrem = Decimal("0.00")
            if mode == "F1_ADV_OVER":
                watrem = _d2(wpayat - watrec)
            elif mode in ("F2_CN_BAL", "F3_CN_DISC"):
                watrem = _d2(watrec - wpayat)

            rsq1, seq_rt1 = _insert_bikam2_and_bikrt2_row(
                db, settle_year=settle_yy, settle_ymd=settle_ymd, cmp=cmp, brn=brn, cno=cno,
                inv_row=dict(inv_row), adv_row=dict(adv_row), cust=cust, dcd_to_write=adv_dcd,
                adv_dno_int=adv_dno_int, amt_bht=wpayat, amt_cur=watcur, wrate=wrate,
                ptprt2=ptprt2, remark=req.remark or "",
            )
            created_rows.append({"invoice_no": line.invoice_no.strip(), "doc_code": adv_dcd, "rsqam2": rsq1, "seqrt2": seq_rt1, "amount": float(wpayat)})

            if mode != "NORMAL" and watrem > Decimal("0.00"):
                extra_dcd = "132" if mode == "F1_ADV_OVER" else ("159" if mode == "F2_CN_BAL" else "172")
                rsq2, seq_rt2 = _insert_bikam2_and_bikrt2_row(
                    db, settle_year=settle_yy, settle_ymd=settle_ymd, cmp=cmp, brn=brn, cno=cno,
                    inv_row=dict(inv_row), adv_row=dict(adv_row), cust=cust, dcd_to_write=extra_dcd,
                    adv_dno_int=adv_dno_int, amt_bht=watrem, amt_cur=watcur, wrate=wrate,
                    ptprt2=ptprt2, remark=req.remark or "", is_secondary_172=(extra_dcd == "172"),
                )
                created_rows.append({"invoice_no": line.invoice_no.strip(), "doc_code": extra_dcd, "rsqam2": rsq2, "seqrt2": seq_rt2, "amount": float(watrem)})

            # UPDAM3: 1) ปรับยอดลูกหนี้ตามแผนกใบกำกับ (F1->MDNAM3, F2/F3->MCNAM3) 2) ลด ARCAM3 แผนกใบรับล่วงหน้า
            wntp = (adv_row["NTYAM1"] or "").strip()
            if mode == "F1_ADV_OVER" and wntp in ("1", "2", "3", "4"):
                db.execute(
                    text('UPDATE iszdta."BIKAM3" SET "MDNAM3" = COALESCE("MDNAM3", 0) + :rem WHERE TRIM("CNOAM3") = :cno AND TRIM("ACCAM3") = :acc'),
                    {"rem": watrem, "cno": cno, "acc": f"{cmp}{dep}"},
                )
            elif mode in ("F2_CN_BAL", "F3_CN_DISC") and wntp in ("1", "2", "3", "4"):
                db.execute(
                    text('UPDATE iszdta."BIKAM3" SET "MCNAM3" = COALESCE("MCNAM3", 0) + :rem WHERE TRIM("CNOAM3") = :cno AND TRIM("ACCAM3") = :acc'),
                    {"rem": watrem, "cno": cno, "acc": f"{cmp}{dep}"},
                )
            if adv_dep:
                db.execute(
                    text('UPDATE iszdta."BIKAM3" SET "ARCAM3" = COALESCE("ARCAM3", 0) - :amt WHERE TRIM("CNOAM3") = :cno AND TRIM("ACCAM3") = :acc'),
                    {"amt": wpayat, "cno": cno, "acc": f"{cmp}{adv_dep}"},
                )

            # UPDAM1: หักยอดคงเหลือใบกำกับภาษี (หรือปิดเป็น 0 เมื่อใช้โหมดพิเศษ F1/F2/F3)
            new_inv_bal = Decimal("0.00") if mode != "NORMAL" else max(Decimal("0.00"), _d2(watrec - wpayat))
            new_inv_bcy = Decimal("0.00") if mode != "NORMAL" else max(Decimal("0.00"), _d2(_d2(inv_row["BCYAM1"]) - watcur))
            inv_prc = "P" if new_inv_bal == Decimal("0.00") else (inv_row["PRCAM1"] or "U")
            db.execute(
                text("""
                    UPDATE iszdta."BIKAM1"
                    SET "BALAM1" = :bal, "BCYAM1" = :bcy, "PRCAM1" = :prc
                    WHERE "YARAM1" = :yar AND TRIM("CMPAM1") = :cmp AND TRIM("BRNAM1") = :brn
                      AND TRIM("CNOAM1") = :cno AND TRIM("DEPAM1") = :dep
                      AND TRIM("DCDAM1") = :dcd AND TRIM("DNOAM1") = :dno AND COALESCE("SEQAM1", 0) = :seq
                """),
                {"bal": new_inv_bal, "bcy": new_inv_bcy, "prc": inv_prc, "yar": line.year_2d, "cmp": cmp, "brn": brn, "cno": cno, "dep": dep, "dcd": line.doc_code.strip()[:3], "dno": line.invoice_no.strip(), "seq": line.seq_no},
            )

        if total_apply > adv_bal_before:
            raise HTTPException(status_code=400, detail=f"จำนวนเงินที่ตัดยอดรวม ({total_apply:,.2f}) เกินยอดคงเหลือของใบรับเงินล่วงหน้า ({adv_bal_before:,.2f})")

        # UPDADV: หักยอดคงเหลือใบรับเงินล่วงหน้า (คง 'U' เมื่อยังเหลือยอด, ตั้ง 'P'/'N' เมื่อหมด)
        new_adv_bal = max(Decimal("0.00"), _d2(adv_bal_before - total_apply))
        total_adv_cur = (total_apply * adv_rate).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        new_adv_bcy = max(Decimal("0.00"), _d2(_d2(adv_row["BCYAM1"]) - total_adv_cur))
        new_adv_prc = "P" if new_adv_bal == Decimal("0.00") else "U"
        new_adv_prt = "N" if new_adv_bal == Decimal("0.00") else (adv_row["PRTAM1"] or "Y")

        db.execute(
            text("""
                UPDATE iszdta."BIKAM1"
                SET "BALAM1" = :bal, "BCYAM1" = :bcy, "PRCAM1" = :prc, "PRTAM1" = :prt
                WHERE "YARAM1" = :yar AND TRIM("CMPAM1") = :cmp AND TRIM("BRNAM1") = :brn
                  AND TRIM("CNOAM1") = :cno AND TRIM("DCDAM1") = :dcd AND TRIM("DNOAM1") = :dno
                  AND COALESCE("SEQAM1", 0) = :seq
            """),
            {"bal": new_adv_bal, "bcy": new_adv_bcy, "prc": new_adv_prc, "prt": new_adv_prt, "yar": req.advance.year_2d, "cmp": cmp, "brn": brn, "cno": cno, "dcd": adv_dcd, "dno": adv_no, "seq": req.advance.seq_no},
        )
        db.commit()
    except HTTPException:
        db.rollback()
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"ไม่สามารถบันทึกการตัดยอดได้: {str(exc)}")

    detail = _build_advance_detail(db, req.advance.year_2d, cmp, brn, adv_dcd, adv_no, req.advance.seq_no)
    return {
        "success": True,
        "message": f"บันทึกตัดยอดเงินรับล่วงหน้าเรียบร้อยแล้ว ({len(req.allocations)} ใบกำกับภาษี รวม {float(total_apply):,.2f} บาท)",
        "advance_balance_before": float(adv_bal_before),
        "advance_balance_after": float(new_adv_bal),
        "total_applied": float(total_apply),
        "created_rows": created_rows,
        "detail": detail,
    }
