"""
Service layer for RGM110C — Registration Initial Code & Rate Setup (iszdta.PAYCDE).
"""
from typing import Any, Dict, List, Optional
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.api.registration.reg_common import buddhist_ymd_now, f, fmt_ymd, i, s


def _lookup_valid_branch(db: Session, branch_code: str) -> Dict[str, str]:
    brn = branch_code.strip()
    if not brn:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสสาขา")
    row = db.execute(
        text("""
            SELECT TRIM(COALESCE("TNMCDE", '')), TRIM(COALESCE("ENMCDE", ''))
            FROM iszdta."BIKCDE"
            WHERE TRIM(COALESCE("FMTCDE", '')) = '1'
              AND TRIM(COALESCE("CIDCDE", '')) = 'BN'
              AND TRIM(COALESCE("CNOCDE", '')) = :cno
            LIMIT 1
        """),
        {"cno": f"99{brn}"},
    ).fetchone()
    if not row:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสสาขา {brn} ในทะเบียนสาขาหลัก")
    return {"branch_code": brn, "thai_name": s(row[0]), "eng_name": s(row[1])}


def list_branch_headers(db: Session) -> Dict[str, Any]:
    """List branch header rows (CDEFMT=' ', CDECNO=' ', CDESEQ=0) and valid BIKCDE branches."""
    counts = {
        s(r[0]): i(r[1])
        for r in db.execute(text("""
            SELECT TRIM("CDECID"), COUNT(*)
            FROM iszdta."PAYCDE"
            WHERE TRIM(COALESCE("CDEFMT", '')) = '1'
              AND COALESCE("CDESEQ", 0) = 0
            GROUP BY TRIM("CDECID")
        """)).fetchall()
    }
    headers = []
    for r in db.execute(text("""
        SELECT TRIM("CDECID") AS brn,
               TRIM(COALESCE("CDETNM", '')) AS tnm,
               TRIM(COALESCE("CDEENM", '')) AS enm,
               "CDEUPD" AS upd
        FROM iszdta."PAYCDE"
        WHERE TRIM(COALESCE("CDEFMT", '')) = ''
          AND TRIM(COALESCE("CDECNO", '')) = ''
          AND COALESCE("CDESEQ", 0) = 0
        ORDER BY TRIM("CDECID") ASC
    """)).mappings().fetchall():
        brn = s(r["brn"])
        headers.append({
            "branch_code": brn,
            "thai_name": s(r["tnm"]),
            "eng_name": s(r["enm"]),
            "rate_count": counts.get(brn, 0),
            "updated_date": fmt_ymd(r["upd"]),
        })

    available = []
    for r in db.execute(text("""
        SELECT TRIM("CNOCDE") AS cno,
               TRIM(COALESCE("TNMCDE", '')) AS tnm,
               TRIM(COALESCE("ENMCDE", '')) AS enm
        FROM iszdta."BIKCDE"
        WHERE TRIM(COALESCE("FMTCDE", '')) = '1'
          AND TRIM(COALESCE("CIDCDE", '')) = 'BN'
          AND TRIM(COALESCE("CNOCDE", '')) LIKE '99%'
        ORDER BY TRIM("CNOCDE") ASC
    """)).mappings().fetchall():
        cno = s(r["cno"])
        if len(cno) >= 4:
            available.append({
                "branch_code": cno[2:4],
                "thai_name": s(r["tnm"]),
                "eng_name": s(r["enm"]),
            })

    return {"items": headers, "available_branches": available, "total": len(headers)}


def upsert_branch_header(db: Session, branch_code: str, username: str = "ADMIN") -> Dict[str, Any]:
    """Create or refresh a branch header row in PAYCDE."""
    info = _lookup_valid_branch(db, branch_code)
    brn = info["branch_code"]
    upd_ymd, upd_time = buddhist_ymd_now()
    usr = (username or "ADMIN").strip()[:10] or "ADMIN"

    exists = db.execute(
        text("""
            SELECT COUNT(*) FROM iszdta."PAYCDE"
            WHERE TRIM(COALESCE("CDEFMT", '')) = ''
              AND TRIM("CDECID") = :brn
              AND TRIM(COALESCE("CDECNO", '')) = ''
              AND COALESCE("CDESEQ", 0) = 0
        """),
        {"brn": brn},
    ).scalar() or 0

    if exists > 0:
        db.execute(
            text("""
                UPDATE iszdta."PAYCDE"
                SET "CDESTS" = 'A', "CDETNM" = :tnm, "CDEENM" = :enm,
                    "CDEUPD" = :upd, "CDEUPT" = :upt, "CDEUSR" = :usr
                WHERE TRIM(COALESCE("CDEFMT", '')) = ''
                  AND TRIM("CDECID") = :brn
                  AND TRIM(COALESCE("CDECNO", '')) = ''
                  AND COALESCE("CDESEQ", 0) = 0
            """),
            {"tnm": info["thai_name"][:40], "enm": info["eng_name"][:35], "upd": upd_ymd, "upt": upd_time, "usr": usr, "brn": brn},
        )
    else:
        db.execute(
            text("""
                INSERT INTO iszdta."PAYCDE" (
                    "CDESTS", "CDEFMT", "CDECID", "CDECNO", "CDESEQ",
                    "CDEENM", "CDETNM", "CDEVA1", "CDEVA2", "CDEPCT",
                    "CDEOPT", "CDEUPD", "CDEUPT", "CDEUSR"
                ) VALUES (
                    'A', ' ', :brn, ' ', 0,
                    :enm, :tnm, 0, 0, 0,
                    ' ', :upd, :upt, :usr
                )
            """),
            {"brn": brn[:3], "enm": info["eng_name"][:35], "tnm": info["thai_name"][:40], "upd": upd_ymd, "upt": upd_time, "usr": usr},
        )
    db.commit()
    return {"success": True, "branch": info, "message": f"บันทึกข้อมูลสาขา {brn} เรียบร้อยแล้ว"}


def delete_branch_header(db: Session, branch_code: str) -> Dict[str, Any]:
    """Hard delete branch header if no detail rate rows remain."""
    brn = branch_code.strip()
    child_cnt = db.execute(
        text("""
            SELECT COUNT(*) FROM iszdta."PAYCDE"
            WHERE TRIM(COALESCE("CDEFMT", '')) = '1'
              AND TRIM("CDECID") = :brn
        """),
        {"brn": brn},
    ).scalar() or 0
    if child_cnt > 0:
        raise HTTPException(
            status_code=400,
            detail="ไม่สามารถลบรหัสสาขานี้ได้ เนื่องจากยังมีรายการอัตราค่าทะเบียนผูกอยู่",
        )
    res = db.execute(
        text("""
            DELETE FROM iszdta."PAYCDE"
            WHERE TRIM(COALESCE("CDEFMT", '')) = ''
              AND TRIM("CDECID") = :brn
              AND TRIM(COALESCE("CDECNO", '')) = ''
              AND COALESCE("CDESEQ", 0) = 0
        """),
        {"brn": brn},
    )
    db.commit()
    if res.rowcount == 0:
        raise HTTPException(status_code=404, detail=f"ไม่พบรหัสสาขา {brn}")
    return {"success": True, "message": f"ลบรหัสสาขา {brn} เรียบร้อยแล้ว"}


def search_products(db: Session, q: Optional[str] = None, limit: int = 50) -> Dict[str, Any]:
    """F4 Product lookup from iszdta.BIKPM1."""
    conditions = ["TRIM(COALESCE(\"ITNPM1\", '')) != ''"]
    params: Dict[str, Any] = {"limit": limit}
    if q and q.strip():
        params["q"] = f"%{q.strip()}%"
        conditions.append('("ITNPM1" ILIKE :q OR "TN1PM1" ILIKE :q OR "EN1PM1" ILIKE :q)')
    where_sql = " AND ".join(conditions)
    rows = db.execute(
        text(f"""
            SELECT TRIM("ITNPM1") AS code,
                   TRIM(COALESCE("TN1PM1", '')) AS tnm,
                   TRIM(COALESCE("EN1PM1", '')) AS enm
            FROM iszdta."BIKPM1"
            WHERE {where_sql}
            ORDER BY TRIM("ITNPM1") ASC
            LIMIT :limit
        """),
        params,
    ).mappings().fetchall()
    items = [{"product_code": s(r["code"]), "thai_name": s(r["tnm"]), "eng_name": s(r["enm"])} for r in rows]
    return {"items": items, "total": len(items)}


def list_branch_rates(db: Session, branch_code: str, search: Optional[str] = None) -> Dict[str, Any]:
    """List detail rate items (CDEFMT='1', CDESEQ=0) for a specific branch."""
    brn = branch_code.strip()
    conditions = [
        'TRIM(COALESCE("CDEFMT", \'\')) = \'1\'',
        'TRIM("CDECID") = :brn',
        'COALESCE("CDESEQ", 0) = 0',
    ]
    params: Dict[str, Any] = {"brn": brn}
    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        conditions.append('("CDECNO" ILIKE :s OR "CDEENM" ILIKE :s OR "CDETNM" ILIKE :s)')
    where_sql = " AND ".join(conditions)

    rows = db.execute(
        text(f"""
            SELECT TRIM("CDECNO") AS code_no,
                   TRIM("CDECID") AS branch_code,
                   TRIM(COALESCE("CDEENM", '')) AS product_code,
                   TRIM(COALESCE("CDETNM", '')) AS thai_name,
                   COALESCE("CDEVA2", 0) AS expense_reg,
                   COALESCE("CDEPCT", 0) AS expense_other,
                   COALESCE("CDEVA1", 0) AS income_reg,
                   "CDEUPD" AS upd
            FROM iszdta."PAYCDE"
            WHERE {where_sql}
            ORDER BY
                (CASE WHEN TRIM("CDECNO") ~ '^[0-9]+$' THEN 0 ELSE 1 END),
                (CASE WHEN TRIM("CDECNO") ~ '^[0-9]+$' THEN CAST(TRIM("CDECNO") AS INTEGER) ELSE 999999 END),
                TRIM("CDECNO") ASC
        """),
        params,
    ).mappings().fetchall()

    items = [
        {
            "code_no": s(r["code_no"]),
            "branch_code": s(r["branch_code"]),
            "product_code": s(r["product_code"]),
            "thai_name": s(r["thai_name"]),
            "expense_reg": f(r["expense_reg"]),
            "expense_other": f(r["expense_other"]),
            "income_reg": f(r["income_reg"]),
            "updated_date": fmt_ymd(r["upd"]),
        }
        for r in rows
    ]
    return {"items": items, "total": len(items), "branch_code": brn}


def save_branch_rate(
    db: Session,
    branch_code: str,
    code_no: Optional[str],
    product_code: str,
    expense_reg: float,
    expense_other: float,
    income_reg: float,
    username: str = "ADMIN",
) -> Dict[str, Any]:
    """Insert or update detail rate item for branch using composite key (CDEFMT='1', CDECID, CDECNO, CDESEQ=0)."""
    brn = branch_code.strip()
    _lookup_valid_branch(db, brn)
    usr = (username or "ADMIN").strip()[:10] or "ADMIN"

    prod_code = (product_code or "").strip()
    if not prod_code:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสสินค้า / รุ่นรถ")
    prod_row = db.execute(
        text('SELECT TRIM(COALESCE("TN1PM1", \'\')) FROM iszdta."BIKPM1" WHERE TRIM("ITNPM1") = :p LIMIT 1'),
        {"p": prod_code},
    ).fetchone()
    if not prod_row:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสสินค้า {prod_code} ในระบบ")
    thai_name = s(prod_row[0]) or prod_code

    if expense_reg < 0 or income_reg < 0 or expense_other < 0:
        raise HTTPException(status_code=400, detail="จำนวนเงินต้องไม่ติดลบ")
    if expense_reg > 999999999.99 or income_reg > 999999999.99:
        raise HTTPException(status_code=400, detail="จำนวนเงินต้องไม่เกิน 999,999,999.99 บาท")
    if expense_other > 999.99:
        raise HTTPException(status_code=400, detail="ค่าใช้จ่ายอื่นๆ ต้องไม่เกิน 999.99 บาท")

    # Ensure branch header exists
    hdr_cnt = db.execute(
        text("""
            SELECT COUNT(*) FROM iszdta."PAYCDE"
            WHERE TRIM(COALESCE("CDEFMT", '')) = ''
              AND TRIM("CDECID") = :brn
              AND TRIM(COALESCE("CDECNO", '')) = ''
              AND COALESCE("CDESEQ", 0) = 0
        """),
        {"brn": brn},
    ).scalar() or 0
    if hdr_cnt == 0:
        upsert_branch_header(db, brn)

    cno = (code_no or "").strip()
    upd_ymd, upd_time = buddhist_ymd_now()

    if not cno:
        max_num = db.execute(
            text("""
                SELECT COALESCE(MAX(CAST(TRIM("CDECNO") AS INTEGER)), 0)
                FROM iszdta."PAYCDE"
                WHERE TRIM(COALESCE("CDEFMT", '')) = '1'
                  AND TRIM("CDECID") = :brn
                  AND TRIM("CDECNO") ~ '^[0-9]+$'
            """),
            {"brn": brn},
        ).scalar() or 0
        cno = str(int(max_num) + 1)

    cno = cno[:5]
    exists = db.execute(
        text("""
            SELECT COUNT(*) FROM iszdta."PAYCDE"
            WHERE TRIM(COALESCE("CDEFMT", '')) = '1'
              AND TRIM("CDECID") = :brn
              AND TRIM("CDECNO") = :cno
              AND COALESCE("CDESEQ", 0) = 0
        """),
        {"brn": brn, "cno": cno},
    ).scalar() or 0

    if exists > 0:
        db.execute(
            text("""
                UPDATE iszdta."PAYCDE"
                SET "CDESTS" = 'A', "CDEENM" = :enm, "CDETNM" = :tnm,
                    "CDEVA1" = :va1, "CDEVA2" = :va2, "CDEPCT" = :pct,
                    "CDEUPD" = :upd, "CDEUPT" = :upt, "CDEUSR" = :usr
                WHERE TRIM(COALESCE("CDEFMT", '')) = '1'
                  AND TRIM("CDECID") = :brn
                  AND TRIM("CDECNO") = :cno
                  AND COALESCE("CDESEQ", 0) = 0
            """),
            {
                "enm": prod_code[:35], "tnm": thai_name[:40],
                "va1": income_reg, "va2": expense_reg, "pct": expense_other,
                "upd": upd_ymd, "upt": upd_time, "usr": usr, "brn": brn, "cno": cno,
            },
        )
        msg = f"แก้ไขรายการรหัส {cno} สาขา {brn} เรียบร้อยแล้ว"
    else:
        db.execute(
            text("""
                INSERT INTO iszdta."PAYCDE" (
                    "CDESTS", "CDEFMT", "CDECID", "CDECNO", "CDESEQ",
                    "CDEENM", "CDETNM", "CDEVA1", "CDEVA2", "CDEPCT",
                    "CDEOPT", "CDEUPD", "CDEUPT", "CDEUSR"
                ) VALUES (
                    'A', '1', :brn, :cno, 0,
                    :enm, :tnm, :va1, :va2, :pct,
                    ' ', :upd, :upt, :usr
                )
            """),
            {
                "brn": brn[:3], "cno": cno,
                "enm": prod_code[:35], "tnm": thai_name[:40],
                "va1": income_reg, "va2": expense_reg, "pct": expense_other,
                "upd": upd_ymd, "upt": upd_time, "usr": usr,
            },
        )
        msg = f"เพิ่มรายการรหัส {cno} สาขา {brn} เรียบร้อยแล้ว"

    db.commit()
    return {"success": True, "code_no": cno, "message": msg}


def delete_branch_rate(db: Session, branch_code: str, code_no: str) -> Dict[str, Any]:
    """Hard delete a detail rate row by composite key."""
    res = db.execute(
        text("""
            DELETE FROM iszdta."PAYCDE"
            WHERE TRIM(COALESCE("CDEFMT", '')) = '1'
              AND TRIM("CDECID") = :brn
              AND TRIM("CDECNO") = :cno
              AND COALESCE("CDESEQ", 0) = 0
        """),
        {"brn": branch_code.strip(), "cno": code_no.strip()},
    )
    db.commit()
    if res.rowcount == 0:
        raise HTTPException(status_code=404, detail=f"ไม่พบรหัส {code_no} ในสาขา {branch_code}")
    return {"success": True, "message": f"ลบรหัส {code_no} เรียบร้อยแล้ว"}


def list_flat_rates(
    db: Session,
    search: Optional[str] = None,
    branch_code: Optional[str] = None,
    limit: int = 500,
    offset: int = 0,
) -> Dict[str, Any]:
    """Clean read-only listing of PAYCDE detail rows (CDEFMT='1', no auto-seed)."""
    conditions = ['TRIM(COALESCE("CDEFMT", \'\')) = \'1\'']
    params: Dict[str, Any] = {"limit": limit, "offset": offset}
    if branch_code and branch_code != "ALL":
        conditions.append('TRIM("CDECID") = :brn')
        params["brn"] = branch_code.strip()
    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        conditions.append('("CDECNO" ILIKE :s OR "CDETNM" ILIKE :s OR "CDEENM" ILIKE :s)')
    where_sql = " AND ".join(conditions)
    rows = db.execute(
        text(f"""
            SELECT TRIM("CDECID") AS branch_code, TRIM("CDECNO") AS code_no,
                   TRIM(COALESCE("CDEENM", '')) AS product_code,
                   TRIM(COALESCE("CDETNM", '')) AS thai_name,
                   COALESCE("CDEVA2", 0) AS expense_reg,
                   COALESCE("CDEPCT", 0) AS expense_other,
                   COALESCE("CDEVA1", 0) AS income_reg
            FROM iszdta."PAYCDE"
            WHERE {where_sql}
            ORDER BY TRIM("CDECID") ASC,
                (CASE WHEN TRIM("CDECNO") ~ '^[0-9]+$' THEN 0 ELSE 1 END),
                (CASE WHEN TRIM("CDECNO") ~ '^[0-9]+$' THEN CAST(TRIM("CDECNO") AS INTEGER) ELSE 999999 END),
                TRIM("CDECNO") ASC
            LIMIT :limit OFFSET :offset
        """),
        params,
    ).mappings().fetchall()
    items = [
        {
            "branch_code": s(r["branch_code"]),
            "code_no": s(r["code_no"]),
            "product_code": s(r["product_code"]),
            "thai_name": s(r["thai_name"]),
            "expense_reg": f(r["expense_reg"]),
            "expense_other": f(r["expense_other"]),
            "income_reg": f(r["income_reg"]),
        }
        for r in rows
    ]
    return {"items": items, "total": len(items)}
