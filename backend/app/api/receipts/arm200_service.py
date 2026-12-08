"""
ARM200C / ARR410P Service Engine — ออกใบวางบิล อ้างอิงใบกำกับภาษี
Blueprint: IBM AS/400 ISZLIB/CUSSRC ARM200C, ARM200S, ARM200 (27/27 Subroutines), ARR410P
Database: PostgreSQL schema iszdta ONLY (BIKRTX, BIKAM1, BIKNB1, BIKCM1, BIKMAS, BIKCM3, BIKCDE, BIKCMX, ARMASTER, LCPSDHMX, ASEAREPX)
Document Code: '125' (ใบวางบิล)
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


class Arm200InvoiceLineInput(BaseModel):
    ref_doc_code: str = "115"
    invoice_no: str
    ref_seq: int = 0
    invoice_date_num: Optional[int] = None
    dept_code: Optional[str] = ""
    reg_no: Optional[str] = ""
    whrep_no: Optional[str] = ""
    po_no: Optional[str] = ""
    custm_ref: Optional[str] = ""


class Arm200SaveRequest(BaseModel):
    company_code: str = "99"
    branch_code: str = "00"
    customer_code: str
    to_customer_code: Optional[str] = ""
    billing_date: str
    items: List[Arm200InvoiceLineInput] = Field(default_factory=list)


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


def _parse_dmy(d_str: Optional[Any], label: str = "วันที่วางบิล") -> Tuple[int, int, int, int, datetime.date]:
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


def _billing_prefix(company_code: str, branch_code: str) -> str:
    cmp = (company_code or "").strip()
    brn = (branch_code or "").strip()
    if cmp == "77":
        return {"00": "BPRY-", "01": "BPPD-"}.get(brn, f"BP{brn}-")
    return {"00": "RY-", "01": "PD-", "02": "BP-"}.get(brn, f"{brn}-")


def _format_billing_display_no(company_code: str, branch_code: str, year_2d: int, doc_no: int) -> str:
    prefix = _billing_prefix(company_code, branch_code)
    return f"{prefix}{int(year_2d):02d}/{str(int(doc_no)).zfill(6)}"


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


def _validate_billing_date(db: Session, date_str: str) -> Tuple[int, int, int, int, datetime.date]:
    """AS/400 ARM200 RTN002 (MSG# 0099, 0304, 0337)"""
    yy, mm, dd, ymd, dt = _parse_dmy(date_str, "วันที่วางบิล")
    va1 = db.execute(
        text(
            'SELECT "VA1CDE" FROM iszdta."BIKCDE" '
            'WHERE TRIM(COALESCE("FMTCDE", \'1\')) = \'1\' AND TRIM("CIDCDE") = \'DA\' '
            'AND TRIM("CNOCDE") = \'125\' LIMIT 1'
        )
    ).scalar()
    if va1 and int(va1) > 0:
        dmy_s = str(int(va1)).zfill(6)
        lock_ymd = int(f"{dmy_s[4:6]}{dmy_s[2:4]}{dmy_s[0:2]}")
        if ymd < lock_ymd:
            lock_disp = f"{dmy_s[0:2]}/{dmy_s[2:4]}/{dmy_s[4:6]}"
            raise HTTPException(
                status_code=400,
                detail=f"วันที่วางบิลอยู่ในงวดที่ปิดการบันทึกข้อมูลแล้ว (ต้องตั้งแต่วันที่ {lock_disp} เป็นต้นไป)",
            )
    if dt > datetime.date.today():
        raise HTTPException(status_code=400, detail="ไม่สามารถระบุวันที่วางบิลล่วงหน้าเกินวันปัจจุบันได้")
    return yy, mm, dd, ymd, dt


def _preview_next_billing_no(db: Session, year_2d: int, month: int, cmp: str, brn: str) -> int:
    col = f"N{int(month):02d}NB1"
    row = db.execute(
        text(
            f'SELECT "{col}" AS seq_val FROM iszdta."BIKNB1" '
            'WHERE "YARNB1" = :yar AND TRIM("CMPNB1") = :cmp '
            'AND TRIM("BRNNB1") = :brn AND TRIM("DCDNB1") = \'125\' LIMIT 1'
        ),
        {"yar": year_2d, "cmp": cmp, "brn": brn},
    ).mappings().first()
    if not row:
        raise HTTPException(
            status_code=400,
            detail=f"ไม่พบข้อมูลการตั้งค่าเลขที่เอกสารใบวางบิลของงวดปี {year_2d:02d} ในระบบ",
        )
    return int(row["seq_val"] or 0) + 1


def _allocate_next_billing_no(db: Session, year_2d: int, month: int, cmp: str, brn: str) -> int:
    """AS/400 ARM200 ADDVOU via BIKNB1 (N01NB1..N12NB1) with FOR UPDATE — NEVER SELECT MAX + 1."""
    col = f"N{int(month):02d}NB1"
    row = db.execute(
        text(
            f'SELECT "{col}" AS seq_val FROM iszdta."BIKNB1" '
            'WHERE "YARNB1" = :yar AND TRIM("CMPNB1") = :cmp '
            'AND TRIM("BRNNB1") = :brn AND TRIM("DCDNB1") = \'125\' '
            'FOR UPDATE'
        ),
        {"yar": year_2d, "cmp": cmp, "brn": brn},
    ).mappings().first()
    if not row:
        raise HTTPException(
            status_code=400,
            detail=f"ไม่พบข้อมูลการตั้งค่าเลขที่เอกสารใบวางบิลของงวดปี {year_2d:02d} ในระบบ",
        )
    next_no = int(row["seq_val"] or 0) + 1
    db.execute(
        text(
            f'UPDATE iszdta."BIKNB1" SET "{col}" = :nxt '
            'WHERE "YARNB1" = :yar AND TRIM("CMPNB1") = :cmp '
            'AND TRIM("BRNNB1") = :brn AND TRIM("DCDNB1") = \'125\''
        ),
        {"nxt": next_no, "yar": year_2d, "cmp": cmp, "brn": brn},
    )
    return next_no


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
        enm = cm3["enm"] or ""
        ta1 = cm3["ta1"] or ""
        addr = f"เลขที่ {ta1}".strip() if ta1 else ""
        if cm3["ta2"]:
            addr = f"{addr} {cm3['ta2']}".strip()
        return {"company_name_th": tnm, "company_name_en": enm, "company_address": addr}
    return {
        "company_name_th": f"บริษัท {cmp} {suffix}",
        "company_name_en": "",
        "company_address": "",
    }


def _resolve_print_customer(
    db: Session, cnortx: str, rrcrtx: str, first_rdnrtx: str
) -> Dict[str, str]:
    """AS/400 ARM200 RTNPRT 3-tier customer resolution: BIKCMX -> ARMASTER -> customer_master."""
    cno = (cnortx or "").strip()
    rrc = (rrcrtx or "").strip()
    rdn = (first_rdnrtx or "").strip()
    custm_display = rrc

    if rrc and not rdn.startswith("112"):
        cmx = db.execute(
            text(
                'SELECT TRIM(COALESCE("TNMCMX", \'\')) AS tnm, '
                'TRIM(COALESCE("TA1CMX", \'\')) AS ta1, '
                'TRIM(COALESCE("TA2CMX", \'\')) AS ta2 '
                'FROM iszdta."BIKCMX" '
                'WHERE COALESCE(NULLIF(TRIM("STSCMX"), \'\'), \'A\') != \'I\' '
                'AND (TRIM("PSCCMX") = :rrc OR TRIM("CUSCMX") = :rrc OR TRIM("CNOCMX") = :rrc) '
                'LIMIT 1'
            ),
            {"rrc": rrc},
        ).mappings().first()
        if cmx and (cmx["tnm"] or cmx["ta1"]):
            return {
                "customer_name": cmx["tnm"] or cno,
                "address1": cmx["ta1"] or "",
                "address2": cmx["ta2"] or "",
                "cust_ref": custm_display,
            }

        arm = db.execute(
            text(
                'SELECT TRIM(COALESCE("ARTYPE", \'\')) AS artp, '
                'TRIM(COALESCE("ARNAME", \'\')) AS arnm, '
                'COALESCE("ARADRS", \'\') AS arad '
                'FROM iszdta."ARMASTER" '
                'WHERE TRIM("ARCDE2") = :rrc OR TRIM("ARCDE1") = :rrc LIMIT 1'
            ),
            {"rrc": rrc},
        ).mappings().first()
        if arm and arm["arnm"]:
            full_name = f"{arm['artp']} {arm['arnm']}".strip()
            adrs = arm["arad"] or ""
            return {
                "customer_name": full_name,
                "address1": adrs[:50].strip(),
                "address2": adrs[50:180].strip(),
                "cust_ref": custm_display,
            }

    master = resolve_master_customer(db, cno)
    if master:
        return {
            "customer_name": master["tnm"] or cno,
            "address1": master["ta1"] or "",
            "address2": master["ta2"] or "",
            "cust_ref": custm_display or cno,
        }
    return {"customer_name": cno, "address1": "", "address2": "", "cust_ref": custm_display or cno}


def _resolve_ref_po(db: Session, dep: str, rdtrtx: int, cmp: str, brn: str, rdnrtx: str) -> str:
    """AS/400 ARM200 RTNPRT L1744-1765: lookup CJINVN (dept 02) or EAREPN (dept 03)."""
    yr = int(int(rdtrtx or 0) // 10000)
    rdn = (rdnrtx or "").strip()
    if dep == "02":
        val = db.execute(
            text(
                'SELECT TRIM(COALESCE("CJINVN", \'\')) FROM iszdta."LCPSDHMX" '
                'WHERE "CJYEAR" = :yr AND TRIM("CJDEPT") = :cmp AND TRIM("CJBRCD") = :brn '
                'AND TRIM("CJDOCD") = \'171\' AND TRIM("CJDNNO") = :rdn AND "CJDSEQ" = 1 LIMIT 1'
            ),
            {"yr": yr, "cmp": cmp, "brn": brn, "rdn": rdn},
        ).scalar()
        return (val or "").strip()
    if dep == "03":
        val = db.execute(
            text(
                'SELECT TRIM(COALESCE("EAREPN", \'\')) FROM iszdta."ASEAREPX" '
                'WHERE "EAYEAR" = :yr AND TRIM("EADYCD") = :cmp AND TRIM("EAC8CD") = :brn '
                'AND TRIM("EADOCD") = \'171\' AND TRIM("EADNNO") = :rdn AND "EADSEQ" = 1 LIMIT 1'
            ),
            {"yr": yr, "cmp": cmp, "brn": brn, "rdn": rdn},
        ).scalar()
        return (val or "").strip()
    return ""


def _build_customer_name_map(db: Session) -> Dict[str, str]:
    rows, _ = fetch_master_customers(db, customer_group="ALL", limit=5000, offset=0, include_credit=False)
    return {r["customer_code"]: r["customer_name"] for r in rows}


@router.get("/lookups")
def get_arm200_lookups(db: Session = Depends(get_db)):
    companies = db.execute(
        text(
            'SELECT TRIM("CNOCDE") AS code, TRIM(COALESCE("TNMCDE", \'\')) AS name '
            'FROM iszdta."BIKCDE" '
            'WHERE TRIM(COALESCE("FMTCDE", \'1\')) = \'1\' AND TRIM("CIDCDE") = \'CM\' '
            'AND TRIM("CNOCDE") != \'\' AND COALESCE(NULLIF(TRIM("STSCDE"), \'\'), \'A\') != \'I\' '
            'ORDER BY TRIM("CNOCDE") ASC'
        )
    ).mappings().all()

    branches = db.execute(
        text(
            'SELECT SUBSTRING(TRIM("CNOCDE"), 1, 2) AS company_code, '
            'SUBSTRING(TRIM("CNOCDE"), 3, 2) AS code, '
            'TRIM(COALESCE("TNMCDE", \'\')) AS name '
            'FROM iszdta."BIKCDE" '
            'WHERE TRIM(COALESCE("FMTCDE", \'1\')) = \'1\' AND TRIM("CIDCDE") = \'BN\' '
            'AND LENGTH(TRIM("CNOCDE")) >= 4 AND COALESCE(NULLIF(TRIM("STSCDE"), \'\'), \'A\') != \'I\' '
            'ORDER BY TRIM("CNOCDE") ASC'
        )
    ).mappings().all()

    departments = db.execute(
        text(
            'SELECT TRIM("CNOCDE") AS code, TRIM(COALESCE("TNMCDE", \'\')) AS name '
            'FROM iszdta."BIKCDE" '
            'WHERE TRIM(COALESCE("FMTCDE", \'1\')) = \'1\' AND TRIM("CIDCDE") = \'DP\' '
            'AND TRIM("CNOCDE") != \'\' AND COALESCE(NULLIF(TRIM("STSCDE"), \'\'), \'A\') != \'I\' '
            'ORDER BY TRIM("CNOCDE") ASC'
        )
    ).mappings().all()

    return {
        "companies": [dict(r) for r in companies],
        "branches": [dict(r) for r in branches],
        "departments": [dict(r) for r in departments],
    }


@router.get("/customers")
def get_arm200_customers(
    search: Optional[str] = Query(None),
    customer_group: Optional[str] = Query("ALL"),
    limit: int = Query(200, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    rows, total = fetch_master_customers(
        db,
        search=search,
        customer_group=customer_group,
        limit=limit,
        offset=offset,
        include_credit=True,
    )
    return {"items": rows, "total": total, "count": len(rows)}


@router.get("/billing-notes")
def list_arm200_billing_notes(
    company_code: Optional[str] = Query(None),
    branch_code: Optional[str] = Query(None),
    department: Optional[str] = Query(None),
    status: Optional[str] = Query("ALL"),
    customer_code: Optional[str] = Query(None),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=2000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    conditions = ['TRIM("DCDRTX") = \'125\'']
    params: Dict[str, Any] = {}

    if company_code and company_code.strip() != "ALL":
        conditions.append('TRIM("CMPRTX") = :cmp')
        params["cmp"] = company_code.strip()[:2]
    if branch_code and branch_code.strip() != "ALL":
        conditions.append('TRIM("BRNRTX") = :brn')
        params["brn"] = branch_code.strip()[:2]
    if department and department.strip() != "ALL":
        conditions.append('TRIM("DEPRTX") = :dep')
        params["dep"] = department.strip()[:2]
    if customer_code and customer_code.strip():
        clean_cno = customer_code.replace("-", "").strip()
        conditions.append('TRIM("CNORTX") ILIKE :cno')
        params["cno"] = f"%{clean_cno}%"

    f_ymd = _parse_filter_dmy_to_ymd(from_date)
    if f_ymd:
        conditions.append('"IDTRTX" >= :f_ymd')
        params["f_ymd"] = f_ymd
    t_ymd = _parse_filter_dmy_to_ymd(to_date)
    if t_ymd:
        conditions.append('"IDTRTX" <= :t_ymd')
        params["t_ymd"] = t_ymd

    where_sql = " AND ".join(conditions)
    sql = text(
        f"""
        WITH grouped AS (
            SELECT
                x."YARRTX" AS year_2d,
                TRIM(x."CMPRTX") AS company_code,
                TRIM(x."BRNRTX") AS branch_code,
                TRIM(x."DCDRTX") AS doc_code,
                x."DNORTX" AS billing_no,
                MAX(TRIM(x."CNORTX")) AS customer_code,
                MAX(x."IDTRTX") AS billing_date_num,
                STRING_AGG(DISTINCT NULLIF(TRIM(x."DEPRTX"), ''), ',') AS departments,
                STRING_AGG(DISTINCT TRIM(x."RDNRTX"), ', ') FILTER (WHERE COALESCE(NULLIF(TRIM(x."STSRTX"), ''), 'A') = 'A') AS active_invoices,
                STRING_AGG(DISTINCT TRIM(x."RDNRTX"), ', ') AS all_invoices,
                STRING_AGG(DISTINCT NULLIF(TRIM(x."RNORTX"), ''), ', ') AS reg_nos,
                COALESCE(SUM(x."AMTRTX") FILTER (WHERE COALESCE(NULLIF(TRIM(x."STSRTX"), ''), 'A') = 'A'), 0) AS active_amount,
                COALESCE(SUM(x."AMTRTX"), 0) AS raw_amount,
                COUNT(*) FILTER (WHERE COALESCE(NULLIF(TRIM(x."STSRTX"), ''), 'A') = 'A') AS active_count,
                COUNT(*) AS raw_count,
                MAX(CASE WHEN COALESCE(NULLIF(TRIM(x."STSRTX"), ''), 'A') = 'A' THEN 1 ELSE 0 END) AS has_active,
                MAX(CASE WHEN COALESCE(TRIM(x."PRTRTX"), 'N') = 'Y' THEN 1 ELSE 0 END) AS is_printed,
                MAX(CASE WHEN COALESCE(NULLIF(TRIM(x."STSRTX"), ''), 'A') = 'A'
                          AND a."DNOAM1" IS NOT NULL
                          AND a."AMTAM1" != a."BALAM1" THEN 1 ELSE 0 END) AS has_paid,
                MAX(CASE WHEN COALESCE(NULLIF(TRIM(x."STSRTX"), ''), 'A') = 'A'
                          AND a."DNOAM1" IS NULL THEN 1 ELSE 0 END) AS missing_am1
            FROM iszdta."BIKRTX" x
            LEFT JOIN iszdta."BIKAM1" a
              ON a."YARAM1" = FLOOR(COALESCE(x."RDTRTX", 0) / 10000)
             AND TRIM(a."CMPAM1") = TRIM(x."CMPRTX")
             AND TRIM(a."BRNAM1") = TRIM(x."BRNRTX")
             AND TRIM(a."DCDAM1") = TRIM(x."RDCRTX")
             AND TRIM(a."DNOAM1") = TRIM(x."RDNRTX")
             AND a."SEQAM1" = COALESCE(x."RSQRTX", 0)
            WHERE {where_sql}
            GROUP BY x."YARRTX", TRIM(x."CMPRTX"), TRIM(x."BRNRTX"), TRIM(x."DCDRTX"), x."DNORTX"
        )
        SELECT * FROM grouped
        ORDER BY year_2d DESC, billing_date_num DESC, billing_no DESC, branch_code ASC
        """
    )
    rows = db.execute(sql, params).mappings().all()
    cust_map = _build_customer_name_map(db)

    st_filter = (status or "ALL").strip().upper()
    q_text = (search or "").strip().lower()
    q_nodash = q_text.replace("-", "")

    filtered: List[Dict[str, Any]] = []
    for r in rows:
        has_active = int(r["has_active"] or 0) == 1
        has_paid = int(r["has_paid"] or 0) == 1
        missing_am1 = int(r["missing_am1"] or 0) == 1
        if not has_active:
            doc_status = "I"
            payment_status = "CANCELLED"
            is_editable = False
            is_cancellable = False
        elif has_paid:
            doc_status = "A"
            payment_status = "PAID"
            is_editable = False
            is_cancellable = False
        else:
            doc_status = "A"
            payment_status = "ACTIVE"
            is_editable = not missing_am1
            is_cancellable = not missing_am1

        if st_filter == "A" and not (doc_status == "A" and payment_status == "ACTIVE"):
            continue
        if st_filter == "PAID" and payment_status != "PAID":
            continue
        if st_filter == "I" and doc_status != "I":
            continue

        cno = (r["customer_code"] or "").strip()
        cname = cust_map.get(cno) or (resolve_master_customer(db, cno) or {}).get("tnm") or cno
        year_2d = int(r["year_2d"] or 0)
        dno = int(r["billing_no"] or 0)
        disp_no = _format_billing_display_no(r["company_code"], r["branch_code"], year_2d, dno)
        ref_invs = (r["active_invoices"] if has_active else r["all_invoices"]) or ""
        total_amt = float(_d2(r["active_amount"] if has_active else r["raw_amount"]))
        items_cnt = int(r["active_count"] if has_active else r["raw_count"])

        if q_text:
            hay = f"{dno} {str(dno).zfill(6)} {disp_no} {cno} {format_customer_code_hyphen(cno)} {cname} {ref_invs} {r['reg_nos'] or ''}".lower()
            if q_text not in hay and q_nodash not in hay.replace("-", ""):
                continue

        filtered.append({
            "year_2d": year_2d,
            "company_code": r["company_code"],
            "branch_code": r["branch_code"],
            "doc_code": r["doc_code"],
            "billing_no": dno,
            "billing_no_formatted": str(dno).zfill(6),
            "display_no": disp_no,
            "customer_code": cno,
            "customer_code_formatted": format_customer_code_hyphen(cno),
            "customer_name": cname,
            "billing_date": _fmt_dmy(r["billing_date_num"]),
            "billing_date_num": int(r["billing_date_num"] or 0),
            "department": (r["departments"] or "").split(",")[0] if r["departments"] else "",
            "departments": r["departments"] or "",
            "items_count": items_cnt,
            "ref_invoices": ref_invs,
            "total_amount": total_amt,
            "status": doc_status,
            "payment_status": payment_status,
            "is_printed": int(r["is_printed"] or 0) == 1,
            "is_editable": is_editable,
            "is_cancellable": is_cancellable,
        })

    total_count = len(filtered)
    total_amount_sum = float(sum((_d2(x["total_amount"]) for x in filtered), Decimal("0.00")))
    paged = filtered[offset : offset + limit]
    return {
        "items": paged,
        "total": total_count,
        "total_amount": total_amount_sum,
        "limit": limit,
        "offset": offset,
    }


@router.get("/next-doc-no")
def get_arm200_next_doc_no(
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    billing_date: str = Query(...),
    db: Session = Depends(get_db),
):
    cmp, brn = _validate_company_branch(db, company_code, branch_code)
    yy, mm, _, _, _ = _validate_billing_date(db, billing_date)
    next_no = _preview_next_billing_no(db, yy, mm, cmp, brn)
    return {
        "year_2d": yy,
        "next_no": next_no,
        "next_no_formatted": str(next_no).zfill(6),
        "display_no": _format_billing_display_no(cmp, brn, yy, next_no),
    }


@router.get("/pending-invoices")
def get_arm200_pending_invoices(
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    customer_code: str = Query(...),
    exclude_year: Optional[int] = Query(None),
    exclude_billing_no: Optional[int] = Query(None),
    db: Session = Depends(get_db),
):
    cmp, brn = _validate_company_branch(db, company_code, branch_code)
    cno = (customer_code or "").replace("-", "").strip()[:7]
    cust = resolve_master_customer(db, cno)
    if not cust:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสลูกหนี้ {cno} ในทะเบียนลูกหนี้")
    cno = cust["cno"]

    sql = text(
        """
        SELECT
            a."YARAM1" AS fiscal_year,
            TRIM(a."CMPAM1") AS company_code,
            TRIM(a."BRNAM1") AS branch_code,
            TRIM(a."CNOAM1") AS customer_code,
            TRIM(a."DCDAM1") AS ref_doc_code,
            TRIM(a."DNOAM1") AS invoice_no,
            a."SEQAM1" AS ref_seq,
            a."IDTAM1" AS invoice_date_num,
            TRIM(COALESCE(a."DEPAM1", '')) AS dept_code,
            TRIM(COALESCE(a."CYTAM1", 'BHT')) AS currency_code,
            COALESCE(a."CRTAM1", 0) AS credit_days,
            COALESCE(a."AMTAM1", 0) AS invoice_amount,
            COALESCE(a."BALAM1", 0) AS balance_amount,
            TRIM(COALESCE(a."PAYAM1", '')) AS pay_flag,
            TRIM(COALESCE(ea."EACUST", '')) AS eacust,
            TRIM(COALESCE(ea."EAREPN", '')) AS earepn,
            TRIM(COALESCE(cj."CJINVN", '')) AS cjinvn
        FROM iszdta."BIKAM1" a
        LEFT JOIN iszdta."ASEAREPX" ea
          ON ea."EAYEAR" = a."YARAM1" AND TRIM(ea."EADYCD") = TRIM(a."CMPAM1")
         AND TRIM(ea."EAC8CD") = TRIM(a."BRNAM1") AND TRIM(ea."EADOCD") = '171'
         AND TRIM(ea."EADNNO") = TRIM(a."DNOAM1") AND ea."EADSEQ" = 1
        LEFT JOIN iszdta."LCPSDHMX" cj
          ON cj."CJYEAR" = a."YARAM1" AND TRIM(cj."CJDEPT") = TRIM(a."CMPAM1")
         AND TRIM(cj."CJBRCD") = TRIM(a."BRNAM1") AND TRIM(cj."CJDOCD") = '171'
         AND TRIM(cj."CJDNNO") = TRIM(a."DNOAM1") AND cj."CJDSEQ" = 1
        WHERE TRIM(a."CMPAM1") = :cmp
          AND TRIM(a."BRNAM1") = :brn
          AND TRIM(a."CNOAM1") = :cno
          AND COALESCE(a."SEQAM1", 0) = 0
          AND COALESCE(NULLIF(TRIM(a."STSAM1"), ''), 'A') != 'I'
          AND COALESCE(a."BALAM1", 0) != 0
          AND COALESCE(TRIM(a."PAYAM1"), '') != 'P'
        ORDER BY a."IDTAM1" ASC, TRIM(a."DNOAM1") ASC
        """
    )
    rows = db.execute(sql, {"cmp": cmp, "brn": brn, "cno": cno}).mappings().all()

    items: List[Dict[str, Any]] = []
    for r in rows:
        inv_amt = float(_d2(r["invoice_amount"]))
        bal_amt = float(_d2(r["balance_amount"]))
        dep = r["dept_code"]
        ref_po = r["cjinvn"] if dep == "02" else (r["earepn"] if dep == "03" else "")
        items.append({
            "fiscal_year": int(r["fiscal_year"] or 0),
            "company_code": r["company_code"],
            "branch_code": r["branch_code"],
            "customer_code": r["customer_code"],
            "ref_doc_code": r["ref_doc_code"],
            "invoice_no": r["invoice_no"],
            "ref_seq": int(r["ref_seq"] or 0),
            "invoice_date_num": int(r["invoice_date_num"] or 0),
            "invoice_date": _fmt_dmy(r["invoice_date_num"]),
            "dept_code": dep,
            "currency_code": r["currency_code"] or "BHT",
            "credit_days": int(r["credit_days"] or 0),
            "invoice_amount": inv_amt,
            "balance_amount": bal_amt,
            "bill_amount": bal_amt,
            "paid_diff_amount": float(_d2(Decimal(str(inv_amt)) - Decimal(str(bal_amt)))),
            "reg_no": "",
            "whrep_no": "",
            "po_no": "",
            "ref_po_no": ref_po or "",
            "custm_ref": (r["eacust"] or cno)[:12],
            "selected": False,
        })

    return {
        "customer": {
            "customer_code": cust["cno"],
            "customer_code_formatted": format_customer_code_hyphen(cust["cno"]),
            "customer_name": cust["tnm"],
            "address1": cust["ta1"],
            "address2": cust["ta2"],
        },
        "invoices": items,
        "count": len(items),
    }


@router.get("/billing-notes/{year_2d}/{company_code}/{branch_code}/{billing_no}")
def get_arm200_billing_note_detail(
    year_2d: int,
    company_code: str,
    branch_code: str,
    billing_no: int,
    db: Session = Depends(get_db),
):
    cmp = company_code.strip()[:2]
    brn = branch_code.strip()[:2]
    rows = db.execute(
        text(
            """
            SELECT
                COALESCE(NULLIF(TRIM(x."STSRTX"), ''), 'A') AS status,
                x."YARRTX" AS year_2d,
                TRIM(x."CMPRTX") AS company_code,
                TRIM(x."BRNRTX") AS branch_code,
                TRIM(x."CNORTX") AS customer_code,
                x."IDTRTX" AS billing_date_num,
                TRIM(x."DCDRTX") AS doc_code,
                x."DNORTX" AS billing_no,
                x."SEQRTX" AS seq_no,
                TRIM(x."RDCRTX") AS ref_doc_code,
                TRIM(x."RDNRTX") AS invoice_no,
                COALESCE(x."RSQRTX", 0) AS ref_seq,
                COALESCE(x."RDTRTX", 0) AS invoice_date_num,
                TRIM(COALESCE(x."RRCRTX", '')) AS custm_ref,
                TRIM(COALESCE(x."DEPRTX", '')) AS dept_code,
                COALESCE(TRIM(x."PRTRTX"), 'N') AS print_flag,
                COALESCE(x."AMTRTX", 0) AS bill_amount,
                TRIM(COALESCE(x."RNORTX", '')) AS reg_no,
                TRIM(COALESCE(x."REPRTX", '')) AS whrep_no,
                TRIM(COALESCE(x."POORTX", '')) AS po_no,
                a."AMTAM1" AS am1_amt,
                a."BALAM1" AS am1_bal,
                TRIM(COALESCE(a."CYTAM1", 'BHT')) AS currency_code,
                COALESCE(a."CRTAM1", 0) AS credit_days
            FROM iszdta."BIKRTX" x
            LEFT JOIN iszdta."BIKAM1" a
              ON a."YARAM1" = FLOOR(COALESCE(x."RDTRTX", 0) / 10000)
             AND TRIM(a."CMPAM1") = TRIM(x."CMPRTX")
             AND TRIM(a."BRNAM1") = TRIM(x."BRNRTX")
             AND TRIM(a."DCDAM1") = TRIM(x."RDCRTX")
             AND TRIM(a."DNOAM1") = TRIM(x."RDNRTX")
             AND a."SEQAM1" = COALESCE(x."RSQRTX", 0)
            WHERE x."YARRTX" = :yar
              AND TRIM(x."CMPRTX") = :cmp
              AND TRIM(x."BRNRTX") = :brn
              AND TRIM(x."DCDRTX") = '125'
              AND x."DNORTX" = :dno
            ORDER BY x."SEQRTX" ASC
            """
        ),
        {"yar": year_2d, "cmp": cmp, "brn": brn, "dno": billing_no},
    ).mappings().all()

    if not rows:
        raise HTTPException(status_code=404, detail=f"ไม่พบใบวางบิลเลขที่ {billing_no} ในระบบ")

    active_rows = [r for r in rows if r["status"] == "A"]
    target_rows = active_rows if active_rows else rows
    first = target_rows[0]

    has_active = len(active_rows) > 0
    has_paid = any(
        r["am1_amt"] is not None and _d2(r["am1_amt"]) != _d2(r["am1_bal"])
        for r in active_rows
    )
    missing_am1 = any(r["am1_amt"] is None for r in active_rows)
    if not has_active:
        doc_status = "I"
        payment_status = "CANCELLED"
    elif has_paid:
        doc_status = "A"
        payment_status = "PAID"
    else:
        doc_status = "A"
        payment_status = "ACTIVE"

    is_editable = has_active and not has_paid and not missing_am1
    is_cancellable = is_editable

    cno = first["customer_code"]
    master_cust = resolve_master_customer(db, cno) or {}
    print_cust = _resolve_print_customer(db, cno, first["custm_ref"], first["invoice_no"])
    company_hdr = _get_company_print_header(db, cmp, brn)

    items: List[Dict[str, Any]] = []
    total_amt = Decimal("0.00")
    for idx, r in enumerate(target_rows, start=1):
        amt_d = _d2(r["bill_amount"])
        total_amt += amt_d
        inv_amt_d = _d2(r["am1_amt"]) if r["am1_amt"] is not None else amt_d
        bal_amt_d = _d2(r["am1_bal"]) if r["am1_bal"] is not None else amt_d
        dep = r["dept_code"]
        ref_po = _resolve_ref_po(db, dep, int(r["invoice_date_num"] or 0), cmp, brn, r["invoice_no"])
        items.append({
            "line_no": idx,
            "seq_no": int(r["seq_no"] or idx),
            "fiscal_year": int(int(r["invoice_date_num"] or 0) // 10000),
            "ref_doc_code": r["ref_doc_code"],
            "invoice_no": r["invoice_no"],
            "ref_seq": int(r["ref_seq"] or 0),
            "invoice_date_num": int(r["invoice_date_num"] or 0),
            "invoice_date": _fmt_dmy(r["invoice_date_num"]),
            "dept_code": dep,
            "currency_code": r["currency_code"] or "BHT",
            "credit_days": int(r["credit_days"] or 0),
            "invoice_amount": float(inv_amt_d),
            "balance_amount": float(bal_amt_d),
            "bill_amount": float(amt_d),
            "paid_diff_amount": float(_d2(inv_amt_d - bal_amt_d)),
            "reg_no": r["reg_no"],
            "whrep_no": r["whrep_no"],
            "po_no": r["po_no"],
            "ref_po_no": ref_po,
            "custm_ref": r["custm_ref"] or cno,
            "status": r["status"],
        })

    return {
        "year_2d": int(year_2d),
        "company_code": cmp,
        "branch_code": brn,
        "doc_code": "125",
        "billing_no": int(billing_no),
        "billing_no_formatted": str(int(billing_no)).zfill(6),
        "display_no": _format_billing_display_no(cmp, brn, int(year_2d), int(billing_no)),
        "billing_date": _fmt_dmy(first["billing_date_num"]),
        "billing_date_num": int(first["billing_date_num"] or 0),
        "customer_code": cno,
        "customer_code_formatted": format_customer_code_hyphen(cno),
        "customer_name": master_cust.get("tnm") or print_cust["customer_name"],
        "address1": master_cust.get("ta1") or print_cust["address1"],
        "address2": master_cust.get("ta2") or print_cust["address2"],
        "company_header": company_hdr,
        "customer_print": print_cust,
        "status": doc_status,
        "payment_status": payment_status,
        "is_printed": any(r["print_flag"] == "Y" for r in target_rows),
        "is_editable": is_editable,
        "is_cancellable": is_cancellable,
        "items_count": len(items),
        "total_amount": float(_d2(total_amt)),
        "items": items,
    }


def _fetch_and_validate_selected_invoices(
    db: Session,
    cmp: str,
    brn: str,
    expected_customer_code: str,
    items: List[Arm200InvoiceLineInput],
    allowed_locked_keys: Optional[set] = None,
) -> List[Dict[str, Any]]:
    if not items:
        raise HTTPException(status_code=400, detail="กรุณาเลือกรายการใบกำกับภาษีอย่างน้อย 1 รายการ")

    resolved: List[Dict[str, Any]] = []
    seen_keys = set()
    allowed_set = allowed_locked_keys or set()

    for idx, item in enumerate(items, start=1):
        inv_no = (item.invoice_no or "").strip()[:30]
        rdc = (item.ref_doc_code or "").strip()[:3]
        seq = int(item.ref_seq or 0)
        if not inv_no or not rdc:
            raise HTTPException(status_code=400, detail=f"ข้อมูลใบกำกับภาษีแถวที่ {idx} ไม่ครบถ้วน")
        if not (item.custm_ref or "").strip():
            raise HTTPException(status_code=400, detail=f"กรุณาระบุรหัสอ้างอิงลูกค้าสำหรับใบกำกับ {inv_no}")

        params: Dict[str, Any] = {"cmp": cmp, "brn": brn, "cno": expected_customer_code, "dcd": rdc, "dno": inv_no, "seq": seq}
        yr_cond = ""
        if item.invoice_date_num and int(item.invoice_date_num) > 0:
            yr_cond = ' AND "YARAM1" = :yar'
            params["yar"] = int(int(item.invoice_date_num) // 10000)

        am1 = db.execute(
            text(
                'SELECT "YARAM1", TRIM("CMPAM1") AS cmp, TRIM("BRNAM1") AS brn, '
                'TRIM("CNOAM1") AS cno, TRIM("DCDAM1") AS dcd, TRIM("DNOAM1") AS dno, '
                'COALESCE("SEQAM1", 0) AS seq, "IDTAM1", TRIM(COALESCE("DEPAM1", \'\')) AS dep, '
                '"AMTAM1", "BALAM1", TRIM(COALESCE("PAYAM1", \'\')) AS pay, '
                'COALESCE(NULLIF(TRIM("STSAM1"), \'\'), \'A\') AS sts '
                'FROM iszdta."BIKAM1" '
                f'WHERE TRIM("CMPAM1") = :cmp AND TRIM("BRNAM1") = :brn '
                'AND TRIM("CNOAM1") = :cno AND TRIM("DCDAM1") = :dcd '
                f'AND TRIM("DNOAM1") = :dno AND COALESCE("SEQAM1", 0) = :seq {yr_cond} '
                'ORDER BY "YARAM1" DESC LIMIT 1 FOR UPDATE'
            ),
            params,
        ).mappings().first()

        if not am1 or am1["sts"] == "I":
            raise HTTPException(status_code=400, detail=f"ไม่พบข้อมูลใบกำกับภาษี {inv_no} ในทะเบียนลูกหนี้")

        k = (int(am1["YARAM1"]), am1["cmp"], am1["brn"], am1["dcd"], am1["dno"], int(am1["seq"]))
        if k in seen_keys:
            raise HTTPException(status_code=400, detail=f"พบรายการใบกำกับภาษี {inv_no} ซ้ำกันในคำขอ")
        seen_keys.add(k)

        if am1["pay"] == "P" and k not in allowed_set:
            raise HTTPException(status_code=400, detail=f"ใบกำกับภาษี {inv_no} ถูกนำไปออกใบวางบิลแล้ว")
        if _d2(am1["BALAM1"]) == Decimal("0.00"):
            raise HTTPException(status_code=400, detail=f"ใบกำกับภาษี {inv_no} ไม่มียอดคงเหลือสำหรับวางบิล")

        resolved.append({
            "am1": am1,
            "reg_no": (item.reg_no or "").strip()[:10],
            "whrep_no": (item.whrep_no or "").strip()[:15],
            "po_no": (item.po_no or "").strip()[:15],
            "custm_ref": (item.custm_ref or "").strip()[:12],
        })
    return resolved


def _insert_bikrtx_and_lock_am1(
    db: Session,
    year_2d: int,
    cmp: str,
    brn: str,
    billing_no: int,
    idt_ymd: int,
    target_customer_code: str,
    resolved_lines: List[Dict[str, Any]],
    update_am1_customer: bool = False,
) -> Decimal:
    max_seq = db.execute(
        text(
            'SELECT COALESCE(MAX("SEQRTX"), 0) FROM iszdta."BIKRTX" '
            'WHERE "YARRTX" = :yar AND TRIM("CMPRTX") = :cmp AND TRIM("BRNRTX") = :brn '
            'AND TRIM("DCDRTX") = \'125\' AND "DNORTX" = :dno'
        ),
        {"yar": year_2d, "cmp": cmp, "brn": brn, "dno": billing_no},
    ).scalar()
    next_seq = int(max_seq or 0) + 1
    total_amt = Decimal("0.00")

    for line in resolved_lines:
        am1 = line["am1"]
        amt_d = _d2(am1["BALAM1"])
        total_amt += amt_d
        db.execute(
            text(
                'INSERT INTO iszdta."BIKRTX" ('
                '  "STSRTX", "YARRTX", "CMPRTX", "BRNRTX", "CNORTX", "IDTRTX",'
                '  "DCDRTX", "DNORTX", "SEQRTX", "RDCRTX", "RDNRTX", "RSQRTX",'
                '  "RDTRTX", "RRCRTX", "DEPRTX", "PRTRTX", "PRCRTX", "ATPRTX",'
                '  "CATRTX", "AMTRTX", "FLGRTX", "DDTRTX", "RNORTX", "REPRTX", "POORTX", "ABBRTX"'
                ') VALUES ('
                '  \'A\', :yar, :cmp, :brn, :cno, :idt,'
                '  \'125\', :dno, :seq, :rdc, :rdn, :rsq,'
                '  :rdt, :rrc, :dep, \'Y\', \'U\', \'C\','
                '  :cat, :amt, \'N\', 0, :rno, :rep, :poo, \'\''
                ')'
            ),
            {
                "yar": year_2d,
                "cmp": cmp,
                "brn": brn,
                "cno": target_customer_code,
                "idt": idt_ymd,
                "dno": billing_no,
                "seq": next_seq,
                "rdc": am1["dcd"],
                "rdn": am1["dno"],
                "rsq": int(am1["seq"]),
                "rdt": int(am1["IDTAM1"] or 0),
                "rrc": line["custm_ref"],
                "dep": am1["dep"][:2],
                "cat": amt_d,
                "amt": amt_d,
                "rno": line["reg_no"],
                "rep": line["whrep_no"],
                "poo": line["po_no"],
            },
        )
        next_seq += 1

        if update_am1_customer:
            db.execute(
                text(
                    'UPDATE iszdta."BIKAM1" SET "PAYAM1" = \'P\', "CNOAM1" = :to_cno '
                    'WHERE "YARAM1" = :yar AND TRIM("CMPAM1") = :cmp AND TRIM("BRNAM1") = :brn '
                    'AND TRIM("DCDAM1") = :dcd AND TRIM("DNOAM1") = :dno AND COALESCE("SEQAM1", 0) = :seq'
                ),
                {
                    "to_cno": target_customer_code,
                    "yar": int(am1["YARAM1"]),
                    "cmp": am1["cmp"],
                    "brn": am1["brn"],
                    "dcd": am1["dcd"],
                    "dno": am1["dno"],
                    "seq": int(am1["seq"]),
                },
            )
        else:
            db.execute(
                text(
                    'UPDATE iszdta."BIKAM1" SET "PAYAM1" = \'P\' '
                    'WHERE "YARAM1" = :yar AND TRIM("CMPAM1") = :cmp AND TRIM("BRNAM1") = :brn '
                    'AND TRIM("DCDAM1") = :dcd AND TRIM("DNOAM1") = :dno AND COALESCE("SEQAM1", 0) = :seq'
                ),
                {
                    "yar": int(am1["YARAM1"]),
                    "cmp": am1["cmp"],
                    "brn": am1["brn"],
                    "dcd": am1["dcd"],
                    "dno": am1["dno"],
                    "seq": int(am1["seq"]),
                },
            )
    return _d2(total_amt)


def _load_active_rtx_and_check_unpaid(
    db: Session, year_2d: int, cmp: str, brn: str, billing_no: int
) -> Tuple[List[Any], set]:
    rtx_rows = db.execute(
        text(
            'SELECT "SEQRTX", TRIM("CNORTX") AS cno, "IDTRTX", '
            'TRIM("RDCRTX") AS rdc, TRIM("RDNRTX") AS rdn, '
            'COALESCE("RSQRTX", 0) AS rsq, COALESCE("RDTRTX", 0) AS rdt '
            'FROM iszdta."BIKRTX" '
            'WHERE "YARRTX" = :yar AND TRIM("CMPRTX") = :cmp AND TRIM("BRNRTX") = :brn '
            'AND TRIM("DCDRTX") = \'125\' AND "DNORTX" = :dno '
            'AND COALESCE(NULLIF(TRIM("STSRTX"), \'\'), \'A\') = \'A\' '
            'ORDER BY "SEQRTX" ASC FOR UPDATE'
        ),
        {"yar": year_2d, "cmp": cmp, "brn": brn, "dno": billing_no},
    ).mappings().all()

    if not rtx_rows:
        raise HTTPException(status_code=404, detail=f"ไม่พบใบวางบิลเลขที่ {billing_no} ที่ใช้งานอยู่")

    locked_keys = set()
    for r in rtx_rows:
        rdt_yr = int(int(r["rdt"] or 0) // 10000)
        am1 = db.execute(
            text(
                'SELECT "YARAM1", "AMTAM1", "BALAM1" FROM iszdta."BIKAM1" '
                'WHERE "YARAM1" = :yar AND TRIM("CMPAM1") = :cmp AND TRIM("BRNAM1") = :brn '
                'AND TRIM("DCDAM1") = :dcd AND TRIM("DNOAM1") = :dno '
                'AND COALESCE("SEQAM1", 0) = :seq LIMIT 1 FOR UPDATE'
            ),
            {"yar": rdt_yr, "cmp": cmp, "brn": brn, "dcd": r["rdc"], "dno": r["rdn"], "seq": int(r["rsq"])},
        ).mappings().first()
        if not am1:
            raise HTTPException(status_code=400, detail="ไม่พบข้อมูลใบกำกับภาษีอ้างอิงในทะเบียนลูกหนี้")
        if _d2(am1["AMTAM1"]) != _d2(am1["BALAM1"]):
            raise HTTPException(
                status_code=400,
                detail="ใบวางบิลนี้มีการรับชำระเงินแล้ว ไม่สามารถแก้ไข เพิ่มรายการ หรือยกเลิกได้",
            )
        locked_keys.add((int(am1["YARAM1"]), cmp, brn, r["rdc"], r["rdn"], int(r["rsq"])))
    return rtx_rows, locked_keys


def _revert_rtx_and_release_am1(db: Session, year_2d: int, cmp: str, brn: str, billing_no: int, rtx_rows: List[Any]) -> None:
    """AS/400 ARM200 RETRTX: release PAYAM1=' ' on BIKAM1 and mark BIKRTX STSRTX='I'."""
    for r in rtx_rows:
        rdt_yr = int(int(r["rdt"] or 0) // 10000)
        db.execute(
            text(
                'UPDATE iszdta."BIKAM1" SET "PAYAM1" = \' \' '
                'WHERE "YARAM1" = :yar AND TRIM("CMPAM1") = :cmp AND TRIM("BRNAM1") = :brn '
                'AND TRIM("DCDAM1") = :dcd AND TRIM("DNOAM1") = :dno AND COALESCE("SEQAM1", 0) = :seq'
            ),
            {"yar": rdt_yr, "cmp": cmp, "brn": brn, "dcd": r["rdc"], "dno": r["rdn"], "seq": int(r["rsq"])},
        )
    db.execute(
        text(
            'UPDATE iszdta."BIKRTX" SET "STSRTX" = \'I\' '
            'WHERE "YARRTX" = :yar AND TRIM("CMPRTX") = :cmp AND TRIM("BRNRTX") = :brn '
            'AND TRIM("DCDRTX") = \'125\' AND "DNORTX" = :dno '
            'AND COALESCE(NULLIF(TRIM("STSRTX"), \'\'), \'A\') = \'A\''
        ),
        {"yar": year_2d, "cmp": cmp, "brn": brn, "dno": billing_no},
    )


@router.post("/billing-notes")
def create_arm200_billing_note(req: Arm200SaveRequest, db: Session = Depends(get_db)):
    cmp, brn = _validate_company_branch(db, req.company_code, req.branch_code)
    yy, mm, _, ymd, _ = _validate_billing_date(db, req.billing_date)

    src_cno = (req.customer_code or "").replace("-", "").strip()[:7]
    src_cust = resolve_master_customer(db, src_cno)
    if not src_cust:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสลูกหนี้ {src_cno} ในทะเบียนลูกหนี้")
    src_cno = src_cust["cno"]

    to_cno_raw = (req.to_customer_code or "").replace("-", "").strip()[:7]
    target_cno = src_cno
    update_am1_cno = False
    if to_cno_raw:
        to_cust = resolve_master_customer(db, to_cno_raw)
        if not to_cust:
            raise HTTPException(status_code=400, detail=f"ไม่พบรหัสลูกหนี้ปลายทาง {to_cno_raw} ในทะเบียนลูกหนี้")
        target_cno = to_cust["cno"]
        update_am1_cno = True

    try:
        resolved = _fetch_and_validate_selected_invoices(db, cmp, brn, src_cno, req.items)
        new_dno = _allocate_next_billing_no(db, yy, mm, cmp, brn)
        total_amt = _insert_bikrtx_and_lock_am1(
            db, yy, cmp, brn, new_dno, ymd, target_cno, resolved, update_am1_customer=update_am1_cno
        )
        db.commit()
    except HTTPException:
        db.rollback()
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"ไม่สามารถบันทึกใบวางบิลได้: {exc}")

    return {
        "success": True,
        "year_2d": yy,
        "company_code": cmp,
        "branch_code": brn,
        "billing_no": new_dno,
        "billing_no_formatted": str(new_dno).zfill(6),
        "display_no": _format_billing_display_no(cmp, brn, yy, new_dno),
        "items_count": len(resolved),
        "total_amount": float(total_amt),
        "message": f"ออกใบวางบิลเลขที่ {_format_billing_display_no(cmp, brn, yy, new_dno)} สำเร็จ",
    }


@router.put("/billing-notes/{year_2d}/{company_code}/{branch_code}/{billing_no}")
def update_arm200_billing_note(
    year_2d: int,
    company_code: str,
    branch_code: str,
    billing_no: int,
    req: Arm200SaveRequest,
    db: Session = Depends(get_db),
):
    if (req.to_customer_code or "").strip():
        raise HTTPException(status_code=400, detail="ไม่สามารถโอนเปลี่ยนรหัสลูกหนี้ในโหมดแก้ไขใบวางบิลได้")
    cmp, brn = _validate_company_branch(db, company_code, branch_code)
    try:
        rtx_rows, locked_keys = _load_active_rtx_and_check_unpaid(db, year_2d, cmp, brn, billing_no)
        orig_cno = rtx_rows[0]["cno"]
        orig_idt = int(rtx_rows[0]["IDTRTX"] or 0)
        resolved = _fetch_and_validate_selected_invoices(
            db, cmp, brn, orig_cno, req.items, allowed_locked_keys=locked_keys
        )
        _revert_rtx_and_release_am1(db, year_2d, cmp, brn, billing_no, rtx_rows)
        total_amt = _insert_bikrtx_and_lock_am1(
            db, year_2d, cmp, brn, billing_no, orig_idt, orig_cno, resolved, update_am1_customer=False
        )
        db.commit()
    except HTTPException:
        db.rollback()
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"ไม่สามารถแก้ไขใบวางบิลได้: {exc}")

    return {
        "success": True,
        "year_2d": year_2d,
        "company_code": cmp,
        "branch_code": brn,
        "billing_no": billing_no,
        "display_no": _format_billing_display_no(cmp, brn, year_2d, billing_no),
        "items_count": len(resolved),
        "total_amount": float(total_amt),
        "message": f"แก้ไขใบวางบิลเลขที่ {_format_billing_display_no(cmp, brn, year_2d, billing_no)} สำเร็จ",
    }


@router.post("/billing-notes/{year_2d}/{company_code}/{branch_code}/{billing_no}/append")
def append_arm200_billing_note(
    year_2d: int,
    company_code: str,
    branch_code: str,
    billing_no: int,
    req: Arm200SaveRequest,
    db: Session = Depends(get_db),
):
    if (req.to_customer_code or "").strip():
        raise HTTPException(status_code=400, detail="ไม่สามารถโอนเปลี่ยนรหัสลูกหนี้ในโหมดเพิ่มรายการได้")
    cmp, brn = _validate_company_branch(db, company_code, branch_code)
    try:
        rtx_rows, _ = _load_active_rtx_and_check_unpaid(db, year_2d, cmp, brn, billing_no)
        orig_cno = rtx_rows[0]["cno"]
        orig_idt = int(rtx_rows[0]["IDTRTX"] or 0)
        resolved = _fetch_and_validate_selected_invoices(db, cmp, brn, orig_cno, req.items)
        added_amt = _insert_bikrtx_and_lock_am1(
            db, year_2d, cmp, brn, billing_no, orig_idt, orig_cno, resolved, update_am1_customer=False
        )
        db.commit()
    except HTTPException:
        db.rollback()
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"ไม่สามารถเพิ่มรายการเข้าใบวางบิลได้: {exc}")

    return {
        "success": True,
        "year_2d": year_2d,
        "company_code": cmp,
        "branch_code": brn,
        "billing_no": billing_no,
        "display_no": _format_billing_display_no(cmp, brn, year_2d, billing_no),
        "added_count": len(resolved),
        "added_amount": float(added_amt),
        "message": f"เพิ่มรายการเข้าใบวางบิลเลขที่ {_format_billing_display_no(cmp, brn, year_2d, billing_no)} สำเร็จ",
    }


@router.post("/billing-notes/{year_2d}/{company_code}/{branch_code}/{billing_no}/cancel")
def cancel_arm200_billing_note(
    year_2d: int,
    company_code: str,
    branch_code: str,
    billing_no: int,
    db: Session = Depends(get_db),
):
    cmp, brn = _validate_company_branch(db, company_code, branch_code)
    try:
        rtx_rows, _ = _load_active_rtx_and_check_unpaid(db, year_2d, cmp, brn, billing_no)
        _revert_rtx_and_release_am1(db, year_2d, cmp, brn, billing_no, rtx_rows)
        db.commit()
    except HTTPException:
        db.rollback()
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"ไม่สามารถยกเลิกใบวางบิลได้: {exc}")

    return {
        "success": True,
        "message": f"ยกเลิกใบวางบิลเลขที่ {_format_billing_display_no(cmp, brn, year_2d, billing_no)} และคืนสถานะใบกำกับภาษีสำเร็จ",
    }


@router.post("/billing-notes/{year_2d}/{company_code}/{branch_code}/{billing_no}/mark-printed")
def mark_arm200_printed(
    year_2d: int,
    company_code: str,
    branch_code: str,
    billing_no: int,
    db: Session = Depends(get_db),
):
    cmp = company_code.strip()[:2]
    brn = branch_code.strip()[:2]
    db.execute(
        text(
            'UPDATE iszdta."BIKRTX" SET "PRTRTX" = \'Y\' '
            'WHERE "YARRTX" = :yar AND TRIM("CMPRTX") = :cmp AND TRIM("BRNRTX") = :brn '
            'AND TRIM("DCDRTX") = \'125\' AND "DNORTX" = :dno '
            'AND COALESCE(NULLIF(TRIM("STSRTX"), \'\'), \'A\') = \'A\''
        ),
        {"yar": year_2d, "cmp": cmp, "brn": brn, "dno": billing_no},
    )
    db.commit()
    return {"success": True}
