"""
GLP210C Service — ขั้นตอนของการห้ามแก้ไขข้อมูล (ล้างแฟ้มรายการประจำวัน & กำหนดวันห้ามแก้ไข)
- อ่าน/อัปเดตวันห้ามแก้ไขข้อมูลจาก BIKCDE (FMTCDE='1', CIDCDE='DA', CNOCDE='409', VA1CDE=DDMMYY)
- แสดงรายการใบสำคัญค้างในแฟ้มรายวัน (GSKGT1) และล้างแฟ้มรายวันโดยคงข้อมูลใน GSKGMM ไว้ครบถ้วน
"""
from datetime import date
from typing import Any, Dict, List, Optional, Tuple
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.api.gl.gl_common import (
    list_companies,
    normalize_status,
    status_text,
    yymmdd_to_ddmmyy,
)


def _s(v: Any) -> str:
    return str(v or "").strip()


def _f(v: Any) -> float:
    try:
        return float(v or 0)
    except Exception:
        return 0.0


def _ddmmyy_int_to_parts(raw_val: Any) -> Tuple[str, int]:
    """Convert numeric DDMMYY (e.g. 20626 -> '020626') to ('02/06/26', 260602)."""
    try:
        iv = int(_f(raw_val))
    except Exception:
        return ("", 0)
    if iv <= 0:
        return ("", 0)
    s = str(iv).zfill(6)
    if len(s) != 6:
        return ("", 0)
    dd, mm, yy = int(s[0:2]), int(s[2:4]), int(s[4:6])
    dmy = f"{dd:02d}/{mm:02d}/{yy:02d}"
    yymmdd = yy * 10000 + mm * 100 + dd
    return (dmy, yymmdd)


def _parse_lock_date(date_str: str) -> Tuple[str, int, int]:
    """Validate DD/MM/YY (or DD/MM/YYYY) and return (DD/MM/YY, ddmmyy_int, yymmdd_int)."""
    raw = _s(date_str).replace("-", "/")
    parts = raw.split("/")
    if len(parts) != 3:
        raise HTTPException(
            status_code=400,
            detail="รูปแบบวันที่ไม่ถูกต้อง กรุณาระบุในรูปแบบ วัน/เดือน/ปี (เช่น 02/06/26)",
        )
    try:
        dd = int(parts[0])
        mm = int(parts[1])
        yy_raw = int(parts[2])
    except ValueError:
        raise HTTPException(
            status_code=400,
            detail="วันที่ไม่ถูกต้อง กรุณาระบุตัวเลขในรูปแบบ วัน/เดือน/ปี (เช่น 02/06/26)",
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
            detail=f"วันที่ ({raw}) ไม่ใช่วันที่ที่ถูกต้องตามปฏิทิน",
        )
    yy2 = yy_full % 100
    dmy = f"{dd:02d}/{mm:02d}/{yy2:02d}"
    ddmmyy_int = dd * 10000 + mm * 100 + yy2
    yymmdd_int = yy2 * 10000 + mm * 100 + dd
    return (dmy, ddmmyy_int, yymmdd_int)


def _load_doc_code_names(db: Session) -> Dict[str, str]:
    rows = db.execute(
        text(
            'SELECT TRIM("CNOCDE") AS code, TRIM(COALESCE("TNMCDE", \'\')) AS name '
            'FROM iszdta."BIKCDE" '
            'WHERE TRIM("CIDCDE") = \'DC\' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != \'\''
        )
    ).mappings().fetchall()
    return {r["code"]: r["name"] for r in rows}


def get_glp210c_status(
    db: Session, company_code: Optional[str] = None
) -> Dict[str, Any]:
    lock_row = db.execute(
        text(
            'SELECT COALESCE(NULLIF(TRIM("STSCDE"), \'\'), \'A\') AS status, '
            'TRIM(COALESCE("TNMCDE", \'\')) AS description, '
            'COALESCE("VA1CDE", 0) AS val1 '
            'FROM iszdta."BIKCDE" '
            'WHERE TRIM(COALESCE("FMTCDE", \'\')) = \'1\' '
            '  AND TRIM(COALESCE("CIDCDE", \'\')) = \'DA\' '
            '  AND TRIM(COALESCE("CNOCDE", \'\')) = \'409\' '
            'LIMIT 1'
        )
    ).mappings().fetchone()

    if lock_row:
        lock_dmy, lock_yymmdd = _ddmmyy_int_to_parts(lock_row["val1"])
        lock_st = normalize_status(lock_row["status"])
        lock_desc = lock_row["description"] or "ระบบบัญชี"
    else:
        lock_dmy, lock_yymmdd = ("", 0)
        lock_st = "A"
        lock_desc = "ระบบบัญชี"

    cmp_clean = _s(company_code)
    where_sql = ""
    params: Dict[str, Any] = {}
    if cmp_clean and cmp_clean.upper() != "ALL":
        where_sql = 'WHERE TRIM(COALESCE("CMPGT1", \'\')) = :cmp'
        params["cmp"] = cmp_clean

    rows = db.execute(
        text(
            f"""
            SELECT
                TRIM(COALESCE("CMPGT1", '')) AS company_code,
                TRIM(COALESCE("BRNGT1", '')) AS branch_code,
                TRIM(COALESCE("DCDGT1", '')) AS doc_code,
                CAST(COALESCE("DNOGT1", 0) AS INTEGER) AS doc_no,
                MAX(COALESCE("DDTGT1", 0)) AS doc_date,
                MAX(COALESCE("BNOGT1", 0)) AS batch_no,
                COUNT(*) AS line_count,
                COALESCE(SUM(CASE WHEN TRIM(COALESCE("DCRGT1", '')) = 'D' THEN COALESCE("AMTGT1", 0) ELSE 0 END), 0) AS total_debit,
                COALESCE(SUM(CASE WHEN TRIM(COALESCE("DCRGT1", '')) = 'C' THEN COALESCE("AMTGT1", 0) ELSE 0 END), 0) AS total_credit,
                SUM(CASE WHEN COALESCE(NULLIF(TRIM("STSGT1"), ''), 'A') != 'I' THEN 1 ELSE 0 END) AS active_lines
            FROM iszdta."GSKGT1"
            {where_sql}
            GROUP BY
                TRIM(COALESCE("CMPGT1", '')),
                TRIM(COALESCE("BRNGT1", '')),
                TRIM(COALESCE("DCDGT1", '')),
                CAST(COALESCE("DNOGT1", 0) AS INTEGER)
            ORDER BY
                MAX(COALESCE("DDTGT1", 0)) DESC,
                TRIM(COALESCE("CMPGT1", '')) ASC,
                TRIM(COALESCE("BRNGT1", '')) ASC,
                TRIM(COALESCE("DCDGT1", '')) ASC,
                CAST(COALESCE("DNOGT1", 0) AS INTEGER) DESC
            """
        ),
        params,
    ).mappings().fetchall()

    doc_names = _load_doc_code_names(db)
    vouchers: List[Dict[str, Any]] = []
    pending_line_count = 0
    pending_debit = 0.0
    pending_credit = 0.0

    for r in rows:
        dno = int(r["doc_no"] or 0)
        dcd = r["doc_code"]
        lc = int(r["line_count"] or 0)
        dr = round(_f(r["total_debit"]), 2)
        cr = round(_f(r["total_credit"]), 2)
        st = "A" if int(r["active_lines"] or 0) > 0 else "I"
        pending_line_count += lc
        pending_debit += dr
        pending_credit += cr
        vouchers.append(
            {
                "company_code": r["company_code"],
                "branch_code": r["branch_code"],
                "doc_code": dcd,
                "doc_name": doc_names.get(dcd, f"เอกสาร {dcd}" if dcd else "-"),
                "doc_no": dno,
                "doc_no_formatted": f"{dno:06d}" if dno > 0 else "-",
                "doc_date_formatted": yymmdd_to_ddmmyy(r["doc_date"]) or "-",
                "batch_no": int(_f(r["batch_no"])),
                "line_count": lc,
                "total_debit": dr,
                "total_credit": cr,
                "status": st,
                "status_text": status_text(st),
            }
        )

    return {
        "lock_date_dmy": lock_dmy,
        "lock_date_yymmdd": lock_yymmdd,
        "lock_status": lock_st,
        "lock_status_text": status_text(lock_st),
        "lock_description": lock_desc,
        "pending_voucher_count": len(vouchers),
        "pending_line_count": pending_line_count,
        "pending_debit": round(pending_debit, 2),
        "pending_credit": round(pending_credit, 2),
        "companies": list_companies(db)["items"],
        "vouchers": vouchers,
    }


def update_glp210c_lock_date(db: Session, lock_date: str) -> Dict[str, Any]:
    dmy, ddmmyy_int, yymmdd_int = _parse_lock_date(lock_date)
    try:
        res = db.execute(
            text(
                'UPDATE iszdta."BIKCDE" '
                'SET "VA1CDE" = :val1, "STSCDE" = \'A\' '
                'WHERE TRIM(COALESCE("FMTCDE", \'\')) = \'1\' '
                '  AND TRIM(COALESCE("CIDCDE", \'\')) = \'DA\' '
                '  AND TRIM(COALESCE("CNOCDE", \'\')) = \'409\''
            ),
            {"val1": ddmmyy_int},
        )
        if (res.rowcount or 0) == 0:
            db.execute(
                text(
                    'INSERT INTO iszdta."BIKCDE" '
                    '("STSCDE", "FMTCDE", "CIDCDE", "CNOCDE", "ENMCDE", "TNMCDE", "VA1CDE", "VA2CDE") '
                    "VALUES ('A', '1', 'DA', '409', 'Lock Date - Account', 'ระบบบัญชี', :val1, 0)"
                ),
                {"val1": ddmmyy_int},
            )
        db.commit()
        return {
            "success": True,
            "lock_date_dmy": dmy,
            "lock_date_yymmdd": yymmdd_int,
            "lock_status": "A",
            "lock_status_text": "ปกติ",
            "message": f"บันทึกวันที่ห้ามแก้ไขข้อมูล ({dmy}) เรียบร้อยแล้ว",
        }
    except HTTPException:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="ไม่สามารถบันทึกวันที่ห้ามแก้ไขข้อมูลได้ กรุณาลองใหม่อีกครั้ง",
        )


def clear_glp210c_daily(
    db: Session, company_code: Optional[str] = None
) -> Dict[str, Any]:
    """
    Delete pending daily rows from GSKGT1 (leaving GSKGMM intact so vouchers become read-only).
    """
    cmp_clean = _s(company_code)
    try:
        if cmp_clean and cmp_clean.upper() != "ALL":
            res = db.execute(
                text(
                    'DELETE FROM iszdta."GSKGT1" '
                    'WHERE TRIM(COALESCE("CMPGT1", \'\')) = :cmp'
                ),
                {"cmp": cmp_clean},
            )
            scope_text = f"บริษัท {cmp_clean}"
        else:
            res = db.execute(text('DELETE FROM iszdta."GSKGT1"'))
            scope_text = "ทุกบริษัท"

        deleted_lines = int(res.rowcount or 0)
        db.commit()
        return {
            "success": True,
            "deleted_lines": deleted_lines,
            "company_code": cmp_clean or "ALL",
            "message": (
                f"ล้างแฟ้มรายการประจำวัน ({scope_text}) เรียบร้อยแล้ว "
                f"จำนวน {deleted_lines:,} รายการ (ข้อมูลบัญชีแยกประเภทหลักยังคงเดิม)"
            ),
        }
    except HTTPException:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="ไม่สามารถล้างแฟ้มรายการประจำวันได้ กรุณาลองใหม่อีกครั้ง",
        )
