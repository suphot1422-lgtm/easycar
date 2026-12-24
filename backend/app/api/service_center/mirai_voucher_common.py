"""
Shared helpers for Mirai Voucher Maintenance (MRM210, MRM220, MRM230, MRM240).
Uses PostgreSQL `iszdta` schema exclusively.
"""
from datetime import date
import math
from typing import Any, Dict, List, Optional, Tuple

from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.service_center.service_common import (
    check_gl_411_lock,
    now_hhmmss,
    parse_dmy_components,
    s,
    today_ymd6,
)

MAX_NUM_9_2 = 9_999_999.99
MAX_NUM_11_2 = 999_999_999.99


def normalize_year2(raw_year: Any) -> int:
    try:
        y = int(raw_year)
    except (TypeError, ValueError):
        return 0
    if y >= 2400:
        return (y - 543) % 100
    if y >= 1900:
        return y % 100
    if y >= 43:
        return (2000 + (y - 43)) % 100
    return y


def parse_required_ymd8(raw: Any, label: str = "วันที่เอกสาร") -> int:
    """Strictly parse calendar date to YYYYMMDD int (CE); reject empty or invalid dates."""
    txt = s(raw)
    if not txt:
        raise HTTPException(status_code=400, detail=f"กรุณาระบุ{label}")
    comps = parse_dmy_components(txt)
    if not comps:
        raise HTTPException(status_code=400, detail=f"รูปแบบ{label}ไม่ถูกต้อง")
    yr4, mo, dy = comps
    try:
        date(yr4, mo, dy)
    except ValueError:
        raise HTTPException(status_code=400, detail=f"{label}ไม่มีอยู่จริงในปฏิทิน")
    return yr4 * 10000 + mo * 100 + dy


def parse_optional_ymd8(raw: Any, label: str = "วันที่") -> Optional[int]:
    txt = s(raw)
    if not txt:
        return None
    return parse_required_ymd8(txt, label)


def validate_finite_amount(raw: Any, label: str, max_abs: float) -> float:
    try:
        val = float(raw) if raw is not None and raw != "" else 0.0
    except (TypeError, ValueError):
        raise HTTPException(status_code=400, detail=f"{label}ต้องเป็นตัวเลขที่ถูกต้อง")
    if not math.isfinite(val):
        raise HTTPException(status_code=400, detail=f"{label}ต้องเป็นตัวเลขที่ถูกต้อง")
    val = round(val, 2)
    if abs(val) > max_abs:
        lim = f"{max_abs:,.2f}"
        raise HTTPException(
            status_code=400,
            detail=f"{label}เกินขอบเขตที่ระบบรองรับ (สูงสุด ±{lim} บาท)",
        )
    return val


def validate_num_9_2(raw: Any, label: str) -> float:
    return validate_finite_amount(raw, label, MAX_NUM_9_2)


def validate_num_11_2(raw: Any, label: str) -> float:
    return validate_finite_amount(raw, label, MAX_NUM_11_2)


def validate_company_branch(db: Session, cmp_code: str, brn_code: str) -> Tuple[str, str]:
    """Validate Company (CM) and Branch (BN) against iszdta.BIKCDE."""
    cmp_c = s(cmp_code)
    brn_c = s(brn_code)
    if not cmp_c or cmp_c.upper() == "ALL":
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสบริษัทให้ถูกต้อง")
    if not brn_c or brn_c.upper() == "ALL":
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสสาขาให้ถูกต้อง")

    cm_ok = db.execute(
        text("""
            SELECT 1 FROM iszdta."BIKCDE"
            WHERE TRIM("FMTCDE") = '1'
              AND TRIM("CIDCDE") = 'CM'
              AND TRIM("CNOCDE") = :cmp
            LIMIT 1
        """),
        {"cmp": cmp_c},
    ).fetchone()
    if not cm_ok:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสบริษัท {cmp_c} ในระบบ")

    bn_ok = db.execute(
        text("""
            SELECT 1 FROM iszdta."BIKCDE"
            WHERE TRIM("FMTCDE") = '1'
              AND TRIM("CIDCDE") = 'BN'
              AND TRIM("CNOCDE") = :cb
            LIMIT 1
        """),
        {"cb": f"{cmp_c}{brn_c}"},
    ).fetchone()
    if not bn_ok:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสสาขา {brn_c} ภายใต้บริษัท {cmp_c}")

    return cmp_c, brn_c


def normalize_status_filter(status: Optional[str]) -> str:
    st = s(status).upper()
    if st in ("A", "I"):
        return st
    return "ALL"


def normalize_status_value(raw: Any) -> str:
    st = s(raw).upper() or "A"
    if st not in ("A", "I"):
        raise HTTPException(status_code=400, detail="สถานะเอกสารต้องเป็น ปกติ หรือ ยกเลิก เท่านั้น")
    return st


def resolve_save_mode(payload: Dict[str, Any]) -> str:
    """Resolve create/update mode safely to avoid accidental duplicate or silent overwrite."""
    mode = s(payload.get("mode")).lower()
    if mode in ("create", "update"):
        return mode
    has_orig = any(payload.get(k) not in (None, "") for k in ("orig_year", "orig_doc_no", "orig_seq"))
    return "update" if has_orig else "upsert"


def safe_opt_int(val: Any) -> Optional[int]:
    if val is None or val == "":
        return None
    try:
        return int(val)
    except (TypeError, ValueError):
        return None


def gl_lock_for_ymd8(db: Session, cmp_code: str, brn_code: str, ymd8: int, vat_flag: str) -> bool:
    if not cmp_code or not brn_code or cmp_code.upper() == "ALL" or brn_code.upper() == "ALL":
        return False
    if ymd8 <= 0:
        return False
    yr4 = ymd8 // 10000
    mo = (ymd8 // 100) % 100
    if not (1 <= mo <= 12):
        return False
    return check_gl_411_lock(db, cmp_code, brn_code, yr4, mo, vat_flag)


def gl_lock_for_filter(db: Session, cmp_code: str, brn_code: str, date_str: Optional[str], vat_flag: str) -> bool:
    if not cmp_code or not brn_code or cmp_code.upper() == "ALL" or brn_code.upper() == "ALL":
        return False
    comps = parse_dmy_components(s(date_str)) if date_str else None
    if not comps:
        return False
    return check_gl_411_lock(db, cmp_code, brn_code, comps[0], comps[1], vat_flag)


def audit_stamps(payload: Dict[str, Any]) -> Tuple[str, int, int]:
    return (s(payload.get("user_id")) or "ADMIN")[:10], today_ymd6(), now_hhmmss()


def filter_items_by_search(items: List[Dict[str, Any]], search: Optional[str]) -> List[Dict[str, Any]]:
    q_low = s(search).lower()
    if not q_low:
        return items
    return [
        x for x in items
        if q_low in f"{x.get('doc_no','')} {x.get('party_code','')} {x.get('party_name','')} {x.get('ref_no','')}".lower()
    ]


def build_summary(
    items: List[Dict[str, Any]],
    *,
    include_cost: bool = False,
    include_service_costs: bool = False,
) -> Dict[str, Any]:
    active = [x for x in items if x.get("status") == "A"]
    summary: Dict[str, Any] = {
        "active_count": len(active),
        "before_vat": round(sum(float(x.get("before_vat", 0)) for x in active), 2),
        "vat_amt": round(sum(float(x.get("vat_amt", 0)) for x in active), 2),
        "total_amt": round(sum(float(x.get("total_amt", 0)) for x in active), 2),
        "cost_amt": round(sum(float(x.get("cost_amt", 0)) for x in active), 2) if include_cost else 0.0,
    }
    if include_service_costs:
        summary["parts_cost"] = round(sum(float(x.get("parts_cost", 0)) for x in active), 2)
        summary["acc_cost"] = round(sum(float(x.get("acc_cost", 0)) for x in active), 2)
    return summary
