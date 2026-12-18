"""
GL Master Services (Phase 1A):
- GLM110: Maintain Coding Table File (BIKCDE: Category Headers FMTCDE='' & Details FMTCDE='1')
- GLM120: Maintain Organization Chart Master File (GSKORG: 4-level hierarchy)
- GLM130: Maintain Account Code Master File (GSKAC1 + GSKAC2 L3 dual-write)
"""
from typing import Any, Dict, Optional
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.gl.gl_common import (
    ACC_LEVEL_LABELS,
    ACT_CODE_LABELS,
    LEGACY_ACCOUNT_TYPE_GROUPS,
    ORG_LEVEL_LABELS,
    STT_CODE_LABELS,
    company_exists,
    ebcdic_order_expr,
    get_account_category,
    get_account_row,
    make_compact_account_code,
    make_full_account_code,
    normalize_status,
    org_unit_exists,
    parse_account_parts,
    status_text,
    validate_status,
)


def _parse_numeric_field(
    raw: Any,
    field_label: str,
    max_abs: float,
    as_int: bool = False,
) -> float:
    if raw is None or (isinstance(raw, str) and raw.strip() == ""):
        return 0 if as_int else 0.0
    try:
        val = float(str(raw).strip().replace(",", ""))
    except (TypeError, ValueError):
        raise HTTPException(status_code=400, detail=f"{field_label}ต้องเป็นตัวเลขเท่านั้น")
    if abs(val) > max_abs:
        raise HTTPException(
            status_code=400,
            detail=f"{field_label}มีค่าเกินขอบเขตที่ระบบรองรับ (ไม่เกิน {max_abs:,.4f})"
            if not as_int
            else f"{field_label}มีค่าเกินขอบเขตที่ระบบรองรับ (ไม่เกิน {int(max_abs):,})",
        )
    return int(round(val)) if as_int else round(val, 4)


# ─── GLM110: Coding Table File (BIKCDE) ──────────────────────────────────────
def list_code_categories(
    db: Session,
    search: Optional[str] = None,
    status: Optional[str] = None,
) -> Dict[str, Any]:
    conds = ['("FMTCDE" IS NULL OR TRIM("FMTCDE") = \'\')', 'COALESCE(TRIM("CIDCDE"), \'\') != \'\'']
    params: Dict[str, Any] = {}

    if status and status.strip() and status.strip().upper() != "ALL":
        st = validate_status(status)
        conds.append("COALESCE(NULLIF(TRIM(h.\"STSCDE\"), ''), 'A') = :st")
        params["st"] = st

    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        conds.append(
            """(
                TRIM(COALESCE(h."CIDCDE", '')) ILIKE :s
                OR TRIM(COALESCE(h."TNMCDE", '')) ILIKE :s
                OR TRIM(COALESCE(h."ENMCDE", '')) ILIKE :s
                OR TRIM(COALESCE(h."ABBCDE", '')) ILIKE :s
            )"""
        )

    where_sql = " AND ".join(conds)
    order_sql = ebcdic_order_expr('h."CIDCDE"')
    rows = db.execute(
        text(
            f"""
            SELECT
                COALESCE(NULLIF(TRIM(h."STSCDE"), ''), 'A') AS status,
                TRIM(COALESCE(h."CIDCDE", '')) AS code_id,
                TRIM(COALESCE(h."TNMCDE", '')) AS thai_name,
                TRIM(COALESCE(h."ENMCDE", '')) AS eng_name,
                TRIM(COALESCE(h."ABBCDE", '')) AS short_name,
                COALESCE(d.detail_count, 0) AS detail_count
            FROM iszdta."BIKCDE" h
            LEFT JOIN (
                SELECT TRIM(COALESCE("CIDCDE", '')) AS cid, COUNT(*) AS detail_count
                FROM iszdta."BIKCDE"
                WHERE TRIM(COALESCE("FMTCDE", '')) = '1'
                GROUP BY TRIM(COALESCE("CIDCDE", ''))
            ) d ON TRIM(COALESCE(h."CIDCDE", '')) = d.cid
            WHERE {where_sql}
            ORDER BY {order_sql}
            """
        ),
        params,
    ).mappings().fetchall()

    items = []
    for r in rows:
        st = normalize_status(r["status"])
        items.append(
            {
                "status": st,
                "status_text": status_text(st),
                "code_id": r["code_id"],
                "thai_name": r["thai_name"],
                "eng_name": r["eng_name"],
                "short_name": r["short_name"],
                "detail_count": int(r["detail_count"] or 0),
            }
        )
    return {"total": len(items), "items": items}


def _validate_category_fields(
    code_id: str,
    thai_name: str,
    eng_name: Optional[str],
    short_name: Optional[str],
    status: Optional[str],
) -> Dict[str, Any]:
    cid = (code_id or "").strip().upper()
    tnm = (thai_name or "").strip()
    enm = (eng_name or "").strip()
    abb = (short_name or "").strip()
    st = validate_status(status)

    if not cid:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสหมวด")
    if len(cid) > 2:
        raise HTTPException(status_code=400, detail="รหัสหมวดต้องไม่เกิน 2 ตัวอักษร")
    if not tnm:
        raise HTTPException(status_code=400, detail="กรุณาระบุชื่อหมวดภาษาไทย")
    if len(tnm) > 30:
        raise HTTPException(status_code=400, detail="ชื่อหมวดภาษาไทยต้องไม่เกิน 30 ตัวอักษร")
    if len(enm) > 25:
        raise HTTPException(status_code=400, detail="ชื่อหมวดภาษาอังกฤษต้องไม่เกิน 25 ตัวอักษร")
    if len(abb) > 3:
        raise HTTPException(status_code=400, detail="ชื่อย่อต้องไม่เกิน 3 ตัวอักษร")
    return {"cid": cid, "tnm": tnm, "enm": enm, "abb": abb, "sts": st}


def create_code_category(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    data = _validate_category_fields(
        payload.get("code_id", ""),
        payload.get("thai_name", ""),
        payload.get("eng_name"),
        payload.get("short_name"),
        payload.get("status"),
    )
    exists = db.execute(
        text(
            """
            SELECT COUNT(*) FROM iszdta."BIKCDE"
            WHERE ("FMTCDE" IS NULL OR TRIM("FMTCDE") = '')
              AND TRIM(COALESCE("CIDCDE", '')) = :cid
            """
        ),
        {"cid": data["cid"]},
    ).scalar() or 0
    if exists > 0:
        raise HTTPException(status_code=400, detail=f"รหัสหมวด {data['cid']} มีอยู่ในระบบแล้ว")

    db.execute(
        text(
            """
            INSERT INTO iszdta."BIKCDE" (
                "STSCDE", "FMTCDE", "CIDCDE", "CNOCDE",
                "TNMCDE", "ENMCDE", "ABBCDE", "VA1CDE", "VA2CDE"
            ) VALUES (
                :sts, '', :cid, '', :tnm, :enm, :abb, 0, 0
            )
            """
        ),
        data,
    )
    db.commit()
    return {
        "status": "success",
        "message": f"เพิ่มรหัสหมวด {data['cid']} เรียบร้อยแล้ว",
        "item": {
            "status": data["sts"],
            "status_text": status_text(data["sts"]),
            "code_id": data["cid"],
            "thai_name": data["tnm"],
            "eng_name": data["enm"],
            "short_name": data["abb"],
            "detail_count": 0,
        },
    }


def update_code_category(db: Session, code_id: str, payload: Dict[str, Any]) -> Dict[str, Any]:
    data = _validate_category_fields(
        code_id,
        payload.get("thai_name", ""),
        payload.get("eng_name"),
        payload.get("short_name"),
        payload.get("status"),
    )
    exists = db.execute(
        text(
            """
            SELECT COUNT(*) FROM iszdta."BIKCDE"
            WHERE ("FMTCDE" IS NULL OR TRIM("FMTCDE") = '')
              AND TRIM(COALESCE("CIDCDE", '')) = :cid
            """
        ),
        {"cid": data["cid"]},
    ).scalar() or 0
    if exists == 0:
        raise HTTPException(status_code=404, detail=f"ไม่พบรหัสหมวด {data['cid']} ในระบบ")

    db.execute(
        text(
            """
            UPDATE iszdta."BIKCDE"
            SET "STSCDE" = :sts,
                "TNMCDE" = :tnm,
                "ENMCDE" = :enm,
                "ABBCDE" = :abb
            WHERE ("FMTCDE" IS NULL OR TRIM("FMTCDE") = '')
              AND TRIM(COALESCE("CIDCDE", '')) = :cid
            """
        ),
        data,
    )
    db.commit()
    return {
        "status": "success",
        "message": f"แก้ไขรหัสหมวด {data['cid']} เรียบร้อยแล้ว",
    }


def list_codes(
    db: Session,
    code_id: Optional[str] = None,
    search: Optional[str] = None,
    status: Optional[str] = None,
    limit: int = 2000,
    offset: int = 0,
) -> Dict[str, Any]:
    conds = ["TRIM(COALESCE(\"FMTCDE\", '')) = '1'"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if code_id and code_id.strip() and code_id.strip().upper() != "ALL":
        conds.append('TRIM(COALESCE("CIDCDE", \'\')) = :cid')
        params["cid"] = code_id.strip().upper()

    if status and status.strip() and status.strip().upper() != "ALL":
        st = validate_status(status)
        conds.append("COALESCE(NULLIF(TRIM(\"STSCDE\"), ''), 'A') = :st")
        params["st"] = st

    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        conds.append(
            """(
                TRIM(COALESCE("CIDCDE", '')) ILIKE :s
                OR TRIM(COALESCE("CNOCDE", '')) ILIKE :s
                OR TRIM(COALESCE("TNMCDE", '')) ILIKE :s
                OR TRIM(COALESCE("ENMCDE", '')) ILIKE :s
                OR TRIM(COALESCE("ABBCDE", '')) ILIKE :s
            )"""
        )

    where_sql = " AND ".join(conds)
    total = db.execute(
        text(f'SELECT COUNT(*) FROM iszdta."BIKCDE" WHERE {where_sql}'),
        params,
    ).scalar() or 0

    order_sql = ", ".join([ebcdic_order_expr('"CIDCDE"'), ebcdic_order_expr('"CNOCDE"')])
    rows = db.execute(
        text(
            f"""
            SELECT
                COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') AS status,
                TRIM(COALESCE("CIDCDE", '')) AS code_id,
                TRIM(COALESCE("CNOCDE", '')) AS code_no,
                TRIM(COALESCE("TNMCDE", '')) AS thai_name,
                TRIM(COALESCE("ENMCDE", '')) AS eng_name,
                TRIM(COALESCE("ABBCDE", '')) AS short_name,
                "VA1CDE" AS val1,
                "VA2CDE" AS val2
            FROM iszdta."BIKCDE"
            WHERE {where_sql}
            ORDER BY {order_sql}
            LIMIT :limit OFFSET :offset
            """
        ),
        params,
    ).mappings().fetchall()

    items = []
    for r in rows:
        st = normalize_status(r["status"])
        v1 = int(r["val1"]) if r["val1"] is not None else 0
        v2 = float(r["val2"]) if r["val2"] is not None else 0.0
        items.append(
            {
                "status": st,
                "status_text": status_text(st),
                "code_id": r["code_id"],
                "code_no": r["code_no"],
                "thai_name": r["thai_name"],
                "eng_name": r["eng_name"],
                "short_name": r["short_name"],
                "val1": v1,
                "val2": v2,
            }
        )
    return {"total": int(total), "limit": limit, "offset": offset, "items": items}


def _validate_detail_code_fields(
    code_id: str,
    code_no: str,
    thai_name: str,
    eng_name: Optional[str],
    short_name: Optional[str],
    val1: Any,
    val2: Any,
    status: Optional[str],
) -> Dict[str, Any]:
    cid = (code_id or "").strip().upper()
    cno = (code_no or "").strip().upper()
    tnm = (thai_name or "").strip()
    enm = (eng_name or "").strip()
    abb = (short_name or "").strip()
    st = validate_status(status)

    if not cid:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสหมวด")
    if len(cid) > 2:
        raise HTTPException(status_code=400, detail="รหัสหมวดต้องไม่เกิน 2 ตัวอักษร")
    if not cno:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสย่อย")
    if len(cno) > 5:
        raise HTTPException(status_code=400, detail="รหัสย่อยต้องไม่เกิน 5 ตัวอักษร")
    if not tnm:
        raise HTTPException(status_code=400, detail="กรุณาระบุชื่อภาษาไทย")
    if len(tnm) > 30:
        raise HTTPException(status_code=400, detail="ชื่อภาษาไทยต้องไม่เกิน 30 ตัวอักษร")
    if len(enm) > 25:
        raise HTTPException(status_code=400, detail="ชื่อภาษาอังกฤษต้องไม่เกิน 25 ตัวอักษร")
    if len(abb) > 3:
        raise HTTPException(status_code=400, detail="ชื่อย่อต้องไม่เกิน 3 ตัวอักษร")

    v1 = _parse_numeric_field(val1, "ค่าตัวเลข 1", 9999999, as_int=True)
    v2 = _parse_numeric_field(val2, "ค่าตัวเลข 2", 999.9999, as_int=False)
    return {"cid": cid, "cno": cno, "tnm": tnm, "enm": enm, "abb": abb, "v1": v1, "v2": v2, "sts": st}


def create_code(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    data = _validate_detail_code_fields(
        payload.get("code_id", ""),
        payload.get("code_no", ""),
        payload.get("thai_name", ""),
        payload.get("eng_name"),
        payload.get("short_name"),
        payload.get("val1"),
        payload.get("val2"),
        payload.get("status"),
    )
    exists = db.execute(
        text(
            """
            SELECT COUNT(*) FROM iszdta."BIKCDE"
            WHERE TRIM(COALESCE("FMTCDE", '')) = '1'
              AND TRIM(COALESCE("CIDCDE", '')) = :cid
              AND TRIM(COALESCE("CNOCDE", '')) = :cno
            """
        ),
        {"cid": data["cid"], "cno": data["cno"]},
    ).scalar() or 0
    if exists > 0:
        raise HTTPException(status_code=400, detail=f"รหัส {data['cid']} / {data['cno']} มีอยู่ในระบบแล้ว")

    db.execute(
        text(
            """
            INSERT INTO iszdta."BIKCDE" (
                "STSCDE", "FMTCDE", "CIDCDE", "CNOCDE",
                "TNMCDE", "ENMCDE", "ABBCDE", "VA1CDE", "VA2CDE"
            ) VALUES (
                :sts, '1', :cid, :cno, :tnm, :enm, :abb, :v1, :v2
            )
            """
        ),
        data,
    )
    db.commit()
    return {
        "status": "success",
        "message": f"เพิ่มรหัส {data['cid']} / {data['cno']} เรียบร้อยแล้ว",
    }


def update_code(db: Session, code_id: str, code_no: str, payload: Dict[str, Any]) -> Dict[str, Any]:
    data = _validate_detail_code_fields(
        code_id,
        code_no,
        payload.get("thai_name", ""),
        payload.get("eng_name"),
        payload.get("short_name"),
        payload.get("val1"),
        payload.get("val2"),
        payload.get("status"),
    )
    exists = db.execute(
        text(
            """
            SELECT COUNT(*) FROM iszdta."BIKCDE"
            WHERE TRIM(COALESCE("FMTCDE", '')) = '1'
              AND TRIM(COALESCE("CIDCDE", '')) = :cid
              AND TRIM(COALESCE("CNOCDE", '')) = :cno
            """
        ),
        {"cid": data["cid"], "cno": data["cno"]},
    ).scalar() or 0
    if exists == 0:
        raise HTTPException(status_code=404, detail=f"ไม่พบรหัส {data['cid']} / {data['cno']} ในระบบ")

    db.execute(
        text(
            """
            UPDATE iszdta."BIKCDE"
            SET "STSCDE" = :sts,
                "TNMCDE" = :tnm,
                "ENMCDE" = :enm,
                "ABBCDE" = :abb,
                "VA1CDE" = :v1,
                "VA2CDE" = :v2
            WHERE TRIM(COALESCE("FMTCDE", '')) = '1'
              AND TRIM(COALESCE("CIDCDE", '')) = :cid
              AND TRIM(COALESCE("CNOCDE", '')) = :cno
            """
        ),
        data,
    )
    db.commit()
    return {
        "status": "success",
        "message": f"แก้ไขรหัส {data['cid']} / {data['cno']} เรียบร้อยแล้ว",
    }


# ─── GLM120: Organization Chart Master File (GSKORG) ─────────────────────────
def _org_level(div_code: str, dep_code: str, sec_code: str) -> int:
    if not div_code:
        return 1
    if not dep_code:
        return 2
    if not sec_code:
        return 3
    return 4


def list_org_chart(
    db: Session,
    company_code: Optional[str] = None,
    level: Optional[int] = None,
    status: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = 2000,
    offset: int = 0,
) -> Dict[str, Any]:
    conds = ['COALESCE(TRIM("CMPORG"), \'\') != \'\'']
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if company_code and company_code.strip() and company_code.strip().upper() != "ALL":
        conds.append('TRIM(COALESCE("CMPORG", \'\')) = :cmp')
        params["cmp"] = company_code.strip()

    if level is not None:
        if level == 1:
            conds.append("COALESCE(TRIM(\"DIVORG\"), '') = '' AND COALESCE(TRIM(\"DEPORG\"), '') = '' AND COALESCE(TRIM(\"SECORG\"), '') = ''")
        elif level == 2:
            conds.append("COALESCE(TRIM(\"DIVORG\"), '') != '' AND COALESCE(TRIM(\"DEPORG\"), '') = '' AND COALESCE(TRIM(\"SECORG\"), '') = ''")
        elif level == 3:
            conds.append("COALESCE(TRIM(\"DIVORG\"), '') != '' AND COALESCE(TRIM(\"DEPORG\"), '') != '' AND COALESCE(TRIM(\"SECORG\"), '') = ''")
        elif level == 4:
            conds.append("COALESCE(TRIM(\"DIVORG\"), '') != '' AND COALESCE(TRIM(\"DEPORG\"), '') != '' AND COALESCE(TRIM(\"SECORG\"), '') != ''")
        else:
            raise HTTPException(status_code=400, detail="ระดับหน่วยงานต้องอยู่ระหว่าง 1 ถึง 4")

    if status and status.strip() and status.strip().upper() != "ALL":
        st = validate_status(status)
        conds.append("COALESCE(NULLIF(TRIM(\"STSORG\"), ''), 'A') = :st")
        params["st"] = st

    if search and search.strip():
        raw = search.strip()
        params["s"] = f"%{raw}%"
        params["s_clean"] = f"%{raw.replace('-', '')}%"
        conds.append(
            """(
                (COALESCE(TRIM("CMPORG"), '') || COALESCE(TRIM("DIVORG"), '') ||
                 COALESCE(TRIM("DEPORG"), '') || COALESCE(TRIM("SECORG"), '')) ILIKE :s_clean
                OR (COALESCE(TRIM("DIVORG"), '') || COALESCE(TRIM("DEPORG"), '') || COALESCE(TRIM("SECORG"), '')) ILIKE :s_clean
                OR TRIM(COALESCE("TNMORG", '')) ILIKE :s
                OR TRIM(COALESCE("ENMORG", '')) ILIKE :s
            )"""
        )

    where_sql = " AND ".join(conds)
    total = db.execute(
        text(f'SELECT COUNT(*) FROM iszdta."GSKORG" WHERE {where_sql}'),
        params,
    ).scalar() or 0

    order_sql = ", ".join(
        [
            ebcdic_order_expr('"CMPORG"'),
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
                COALESCE(TRIM("CMPORG"), '') AS company_code,
                COALESCE(TRIM("DIVORG"), '') AS div_code,
                COALESCE(TRIM("DEPORG"), '') AS dep_code,
                COALESCE(TRIM("SECORG"), '') AS sec_code,
                TRIM(COALESCE("TNMORG", '')) AS thai_name,
                TRIM(COALESCE("ENMORG", '')) AS eng_name
            FROM iszdta."GSKORG"
            WHERE {where_sql}
            ORDER BY {order_sql}
            LIMIT :limit OFFSET :offset
            """
        ),
        params,
    ).mappings().fetchall()

    items = []
    for r in rows:
        st = normalize_status(r["status"])
        div_c = r["div_code"]
        dep_c = r["dep_code"]
        sec_c = r["sec_code"]
        lvl = _org_level(div_c, dep_c, sec_c)
        pfx = f"{div_c}{dep_c}{sec_c}"
        tnm = r["thai_name"]
        enm = r["eng_name"]
        items.append(
            {
                "status": st,
                "status_text": status_text(st),
                "company_code": r["company_code"],
                "div_code": div_c,
                "dep_code": dep_c,
                "sec_code": sec_c,
                "division_code": div_c,
                "department_code": dep_c,
                "section_code": sec_c,
                "prefix_code": pfx,
                "level": lvl,
                "level_label": ORG_LEVEL_LABELS[lvl],
                "thai_name": tnm,
                "eng_name": enm,
                "display_name": tnm or enm or pfx or r["company_code"],
            }
        )
    return {"total": int(total), "limit": limit, "offset": offset, "items": items}


def _validate_org_payload(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    cmp_c = (payload.get("company_code") or "").strip().upper()
    div_c = (payload.get("div_code") if payload.get("div_code") is not None else payload.get("division_code") or "").strip().upper()
    dep_c = (payload.get("dep_code") if payload.get("dep_code") is not None else payload.get("department_code") or "").strip().upper()
    sec_c = (payload.get("sec_code") if payload.get("sec_code") is not None else payload.get("section_code") or "").strip().upper()
    tnm = (payload.get("thai_name") or "").strip()
    enm = (payload.get("eng_name") or "").strip()
    st = validate_status(payload.get("status"))

    if not cmp_c:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสบริษัท")
    for label, val in (("รหัสบริษัท", cmp_c), ("รหัสสาขา", div_c), ("รหัสฝ่าย/แผนก", dep_c), ("รหัสหน่วยงานย่อย", sec_c)):
        if len(val) > 2:
            raise HTTPException(status_code=400, detail=f"{label}ต้องไม่เกิน 2 ตัวอักษร")
    if not tnm:
        raise HTTPException(status_code=400, detail="กรุณาระบุชื่อหน่วยงานภาษาไทย")
    if len(tnm) > 40:
        raise HTTPException(status_code=400, detail="ชื่อหน่วยงานภาษาไทยต้องไม่เกิน 40 ตัวอักษร")
    if len(enm) > 35:
        raise HTTPException(status_code=400, detail="ชื่อหน่วยงานภาษาอังกฤษต้องไม่เกิน 35 ตัวอักษร")

    if sec_c and (not dep_c or not div_c):
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสสาขาและรหัสฝ่าย/แผนกก่อนระบุรหัสหน่วยงานย่อย")
    if dep_c and not div_c:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสสาขาก่อนระบุรหัสฝ่าย/แผนก")

    lvl = _org_level(div_c, dep_c, sec_c)
    if lvl >= 2 and not org_unit_exists(db, cmp_c, "", "", ""):
        raise HTTPException(status_code=400, detail=f"ไม่พบข้อมูลบริษัทรหัส {cmp_c} กรุณาสร้างข้อมูลบริษัทก่อน")
    if lvl >= 3 and not org_unit_exists(db, cmp_c, div_c, "", ""):
        raise HTTPException(status_code=400, detail=f"ไม่พบข้อมูลสาขารหัส {div_c} ในบริษัทรหัส {cmp_c} กรุณาสร้างข้อมูลสาขาก่อน")
    if lvl == 4 and not org_unit_exists(db, cmp_c, div_c, dep_c, ""):
        raise HTTPException(status_code=400, detail=f"ไม่พบข้อมูลฝ่าย/แผนกรหัส {div_c}-{dep_c} ในบริษัทรหัส {cmp_c} กรุณาสร้างข้อมูลฝ่าย/แผนกก่อน")

    return {"cmp": cmp_c, "div": div_c, "dep": dep_c, "sec": sec_c, "tnm": tnm, "enm": enm, "sts": st, "level": lvl}


def create_org_unit(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    data = _validate_org_payload(db, payload)
    if org_unit_exists(db, data["cmp"], data["div"], data["dep"], data["sec"]):
        code_disp = "-".join([p for p in (data["cmp"], data["div"], data["dep"], data["sec"]) if p])
        raise HTTPException(status_code=400, detail=f"รหัสหน่วยงาน {code_disp} มีอยู่ในระบบแล้ว")

    db.execute(
        text(
            """
            INSERT INTO iszdta."GSKORG" (
                "STSORG", "CMPORG", "DIVORG", "DEPORG", "SECORG", "TNMORG", "ENMORG"
            ) VALUES (
                :sts, :cmp, :div, :dep, :sec, :tnm, :enm
            )
            """
        ),
        data,
    )
    db.commit()
    return {"status": "success", "message": "เพิ่มข้อมูลผังองค์กรเรียบร้อยแล้ว"}


def update_org_unit(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    data = _validate_org_payload(db, payload)
    if not org_unit_exists(db, data["cmp"], data["div"], data["dep"], data["sec"]):
        code_disp = "-".join([p for p in (data["cmp"], data["div"], data["dep"], data["sec"]) if p])
        raise HTTPException(status_code=404, detail=f"ไม่พบข้อมูลหน่วยงานรหัส {code_disp} ในระบบ")

    db.execute(
        text(
            """
            UPDATE iszdta."GSKORG"
            SET "STSORG" = :sts,
                "TNMORG" = :tnm,
                "ENMORG" = :enm
            WHERE TRIM(COALESCE("CMPORG", '')) = :cmp
              AND COALESCE(TRIM("DIVORG"), '') = :div
              AND COALESCE(TRIM("DEPORG"), '') = :dep
              AND COALESCE(TRIM("SECORG"), '') = :sec
            """
        ),
        data,
    )
    db.commit()
    return {"status": "success", "message": "แก้ไขข้อมูลผังองค์กรเรียบร้อยแล้ว"}


# ─── GLM130: Account Code Master File (GSKAC1 + GSKAC2) ──────────────────────
def _account_level(asg: str, atp: str, arn: str) -> int:
    if not asg:
        return 1
    if not atp:
        return 2
    if not arn:
        return 3
    return 4


def list_accounts(
    db: Session,
    company_code: Optional[str] = "99",
    acc_grp: Optional[str] = None,
    account_type: Optional[str] = None,
    act_code: Optional[str] = None,
    stt_code: Optional[str] = None,
    level: Optional[int] = None,
    status: Optional[str] = None,
    search: Optional[str] = None,
    start_account: Optional[str] = None,
    only_6_digits: bool = False,
    limit: int = 5000,
    offset: int = 0,
) -> Dict[str, Any]:
    conds = ['COALESCE(TRIM("AGPAC1"), \'\') != \'\'']
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if company_code and company_code.strip() and company_code.strip().upper() != "ALL":
        conds.append('TRIM(COALESCE("CMPAC1", \'\')) = :cmp')
        params["cmp"] = company_code.strip()

    if acc_grp and acc_grp.strip() and acc_grp.strip().upper() != "ALL":
        conds.append('TRIM(COALESCE("AGPAC1", \'\')) = :agp')
        params["agp"] = acc_grp.strip().upper()

    if account_type and account_type.strip() and account_type.strip().upper() != "ALL":
        at_key = account_type.strip().upper()
        if at_key in LEGACY_ACCOUNT_TYPE_GROUPS:
            grps = LEGACY_ACCOUNT_TYPE_GROUPS[at_key]
            placeholders = ", ".join(f":lt_{i}" for i in range(len(grps)))
            conds.append(f'TRIM(COALESCE("AGPAC1", \'\')) IN ({placeholders})')
            for i, g in enumerate(grps):
                params[f"lt_{i}"] = g
        else:
            conds.append('TRIM(COALESCE("AGPAC1", \'\')) = :lt_single')
            params["lt_single"] = at_key

    if act_code and act_code.strip() and act_code.strip().upper() != "ALL":
        conds.append('TRIM(COALESCE("ACTAC1", \'\')) = :act')
        params["act"] = act_code.strip().upper()

    if stt_code and stt_code.strip() and stt_code.strip().upper() != "ALL":
        conds.append('TRIM(COALESCE("STTAC1", \'\')) = :stt')
        params["stt"] = stt_code.strip().upper()

    if level is not None:
        if level == 1:
            conds.append("COALESCE(TRIM(\"ASGAC1\"), '') = '' AND COALESCE(TRIM(\"ATPAC1\"), '') = '' AND COALESCE(TRIM(\"ARNAC1\"), '') = ''")
        elif level == 2:
            conds.append("COALESCE(TRIM(\"ASGAC1\"), '') != '' AND COALESCE(TRIM(\"ATPAC1\"), '') = '' AND COALESCE(TRIM(\"ARNAC1\"), '') = ''")
        elif level == 3:
            conds.append("COALESCE(TRIM(\"ASGAC1\"), '') != '' AND COALESCE(TRIM(\"ATPAC1\"), '') != '' AND COALESCE(TRIM(\"ARNAC1\"), '') = ''")
        elif level == 4:
            conds.append("COALESCE(TRIM(\"ASGAC1\"), '') != '' AND COALESCE(TRIM(\"ATPAC1\"), '') != '' AND COALESCE(TRIM(\"ARNAC1\"), '') != ''")
        else:
            raise HTTPException(status_code=400, detail="ระดับผังบัญชีต้องอยู่ระหว่าง 1 ถึง 4")

    if status and status.strip() and status.strip().upper() != "ALL":
        st = validate_status(status)
        conds.append("COALESCE(NULLIF(TRIM(\"STSAC1\"), ''), 'A') = :st")
        params["st"] = st

    if only_6_digits:
        conds.append(
            """LENGTH(
                COALESCE(TRIM("AGPAC1"), '') || COALESCE(TRIM("ASGAC1"), '') ||
                COALESCE(TRIM("ATPAC1"), '') || COALESCE(TRIM("ARNAC1"), '')
            ) = 6"""
        )

    if start_account and start_account.strip():
        grp, subgrp, typ, run = parse_account_parts(start_account.strip())
        if grp:
            conds.append('TRIM(COALESCE("AGPAC1", \'\')) = :acc_grp')
            params["acc_grp"] = grp
        if subgrp:
            conds.append('TRIM(COALESCE("ASGAC1", \'\')) = :acc_subgrp')
            params["acc_subgrp"] = subgrp
        if typ:
            if len(typ) >= 2:
                conds.append('TRIM(COALESCE("ATPAC1", \'\')) = :acc_typ')
                params["acc_typ"] = typ
            else:
                conds.append('TRIM(COALESCE("ATPAC1", \'\')) LIKE :acc_typ')
                params["acc_typ"] = f"{typ}%"
        if run:
            if len(run) >= 2:
                conds.append('TRIM(COALESCE("ARNAC1", \'\')) = :acc_run')
                params["acc_run"] = run
            else:
                conds.append('TRIM(COALESCE("ARNAC1", \'\')) LIKE :acc_run')
                params["acc_run"] = f"{run}%"

    if search and search.strip():
        raw = search.strip()
        params["s"] = f"%{raw}%"
        params["s_compact"] = f"%{raw.replace('-', '')}%"
        conds.append(
            """(
                (COALESCE(TRIM("AGPAC1"), '') || '-' || COALESCE(TRIM("ASGAC1"), '') || '-' ||
                 COALESCE(TRIM("ATPAC1"), '') || '-' || COALESCE(TRIM("ARNAC1"), '')) ILIKE :s
                OR (COALESCE(TRIM("AGPAC1"), '') || COALESCE(TRIM("ASGAC1"), '') ||
                    COALESCE(TRIM("ATPAC1"), '') || COALESCE(TRIM("ARNAC1"), '')) ILIKE :s_compact
                OR TRIM(COALESCE("TNMAC1", '')) ILIKE :s
                OR TRIM(COALESCE("ENMAC1", '')) ILIKE :s
            )"""
        )

    where_sql = " AND ".join(conds)
    total = db.execute(
        text(f'SELECT COUNT(*) FROM iszdta."GSKAC1" WHERE {where_sql}'),
        params,
    ).scalar() or 0

    order_sql = ", ".join(
        [
            ebcdic_order_expr('"CMPAC1"'),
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
                COALESCE(TRIM("CMPAC1"), '') AS company_code,
                COALESCE(TRIM("AGPAC1"), '') AS acc_grp,
                COALESCE(TRIM("ASGAC1"), '') AS acc_subgrp,
                COALESCE(TRIM("ATPAC1"), '') AS acc_type_code,
                COALESCE(TRIM("ARNAC1"), '') AS acc_running,
                TRIM(COALESCE("TNMAC1", '')) AS thai_name,
                TRIM(COALESCE("ENMAC1", '')) AS eng_name,
                TRIM(COALESCE("ACTAC1", 'R')) AS act_code,
                TRIM(COALESCE("STTAC1", 'B')) AS stt_code
            FROM iszdta."GSKAC1"
            WHERE {where_sql}
            ORDER BY {order_sql}
            LIMIT :limit OFFSET :offset
            """
        ),
        params,
    ).mappings().fetchall()

    items = []
    for r in rows:
        st = normalize_status(r["status"])
        agp = r["acc_grp"]
        asg = r["acc_subgrp"]
        atp = r["acc_type_code"]
        arn = r["acc_running"]
        lvl = _account_level(asg, atp, arn)
        compact = make_compact_account_code(agp, asg, atp, arn)
        full_code = make_full_account_code(agp, asg, atp, arn)
        act_c = (r["act_code"] or "R").upper()
        stt_c = (r["stt_code"] or "B").upper()
        cat = get_account_category(agp, stt_c)
        tnm = r["thai_name"]
        enm = r["eng_name"]
        items.append(
            {
                "status": st,
                "status_text": status_text(st),
                "rc_code": st,
                "company_code": r["company_code"],
                "acc_grp": agp,
                "acc_subgrp": asg,
                "acc_type_code": atp,
                "acc_running": arn,
                "account_code": compact,
                "compact_account_code": compact,
                "full_account_code": full_code,
                "level": lvl,
                "level_label": ACC_LEVEL_LABELS[lvl],
                "thai_name": tnm,
                "eng_name": enm,
                "display_name": tnm or enm or full_code,
                "act_code": act_c,
                "act_label": ACT_CODE_LABELS.get(act_c, act_c),
                "ac_code": act_c,
                "raw_account_type": act_c,
                "stt_code": stt_c,
                "stt_label": STT_CODE_LABELS.get(stt_c, stt_c),
                "st_code": stt_c,
                "status_type": stt_c,
                "category_code": cat["code"],
                "category_label": cat["label"],
                "category_name": cat["name"],
                "category_color": cat["color"],
                "account_type": cat["code"],
                "is_posting_account": bool(arn),
            }
        )
    return {"total": int(total), "limit": limit, "offset": offset, "items": items}


def _validate_account_payload(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    cmp_c = (payload.get("company_code") or "").strip().upper()
    agp = (payload.get("acc_grp") or "").strip().upper()
    asg = (payload.get("acc_subgrp") or "").strip().upper()
    atp = (payload.get("acc_type_code") or "").strip().upper()
    arn = (payload.get("acc_running") or "").strip().upper()
    tnm = (payload.get("thai_name") or "").strip()
    enm = (payload.get("eng_name") or "").strip()
    act_c = (payload.get("act_code") or "").strip().upper()
    stt_c = (payload.get("stt_code") or "").strip().upper()
    st = validate_status(payload.get("status"))

    if not cmp_c:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสบริษัท")
    if len(cmp_c) > 2:
        raise HTTPException(status_code=400, detail="รหัสบริษัทต้องไม่เกิน 2 ตัวอักษร")
    if not company_exists(db, cmp_c):
        raise HTTPException(status_code=400, detail=f"ไม่พบข้อมูลบริษัทรหัส {cmp_c} ในแผนผังองค์กร")

    if not agp:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสหมวดบัญชี")
    if len(agp) > 1:
        raise HTTPException(status_code=400, detail="รหัสหมวดบัญชีต้องไม่เกิน 1 ตัวอักษร")
    if len(asg) > 1:
        raise HTTPException(status_code=400, detail="รหัสหมวดย่อยต้องไม่เกิน 1 ตัวอักษร")
    if len(atp) > 2:
        raise HTTPException(status_code=400, detail="รหัสประเภทบัญชีต้องไม่เกิน 2 ตัวอักษร")
    if len(arn) > 3:
        raise HTTPException(status_code=400, detail="รหัสลำดับบัญชีย่อยต้องไม่เกิน 3 ตัวอักษร")

    if arn and (not atp or not asg):
        raise HTTPException(status_code=400, detail="กรุณาระบุหมวดย่อยและประเภทบัญชีก่อนระบุรหัสบัญชีย่อย")
    if atp and not asg:
        raise HTTPException(status_code=400, detail="กรุณาระบุหมวดย่อยก่อนระบุประเภทบัญชี")

    if act_c not in ACT_CODE_LABELS:
        raise HTTPException(
            status_code=400,
            detail="ประเภทบัญชีต้องเป็น R (บัญชีจริง), S (บัญชีจำลอง), C (บัญชีคงที่) หรือ U (บัญชีพัก)",
        )
    if stt_c not in STT_CODE_LABELS:
        raise HTTPException(
            status_code=400,
            detail="ประเภทงบการเงินต้องเป็น B (งบดุล) หรือ P (งบกำไรขาดทุน)",
        )
    if not tnm:
        raise HTTPException(status_code=400, detail="กรุณาระบุชื่อบัญชีภาษาไทย")
    if len(tnm) > 40:
        raise HTTPException(status_code=400, detail="ชื่อบัญชีภาษาไทยต้องไม่เกิน 40 ตัวอักษร")
    if len(enm) > 40:
        raise HTTPException(status_code=400, detail="ชื่อบัญชีภาษาอังกฤษต้องไม่เกิน 40 ตัวอักษร")

    lvl = _account_level(asg, atp, arn)
    if lvl >= 2 and not get_account_row(db, cmp_c, agp, "", "", ""):
        raise HTTPException(status_code=400, detail=f"ไม่พบหมวดบัญชีรหัส {agp} ในบริษัทรหัส {cmp_c} กรุณาสร้างหมวดบัญชีก่อน")
    if lvl >= 3 and not get_account_row(db, cmp_c, agp, asg, "", ""):
        raise HTTPException(status_code=400, detail=f"ไม่พบหมวดย่อยรหัส {agp}-{asg} ในบริษัทรหัส {cmp_c} กรุณาสร้างหมวดย่อยก่อน")
    if lvl == 4 and not get_account_row(db, cmp_c, agp, asg, atp, ""):
        raise HTTPException(status_code=400, detail=f"ไม่พบประเภทบัญชีรหัส {agp}-{asg}-{atp} ในบริษัทรหัส {cmp_c} กรุณาสร้างประเภทบัญชีก่อน")

    return {
        "cmp": cmp_c,
        "agp": agp,
        "asg": asg,
        "atp": atp,
        "arn": arn,
        "tnm": tnm,
        "enm": enm,
        "act": act_c,
        "stt": stt_c,
        "sts": st,
        "level": lvl,
    }


def _upsert_gskac2_l3(db: Session, data: Dict[str, Any]) -> None:
    """Dual-write L3 Account Type record into GSKAC2 inside the caller's transaction."""
    if not data["atp"] or data["arn"]:
        return
    exists2 = db.execute(
        text(
            """
            SELECT COUNT(*) FROM iszdta."GSKAC2"
            WHERE TRIM(COALESCE("CMPAC2", '')) = :cmp
              AND COALESCE(TRIM("AGPAC2"), '') = :agp
              AND COALESCE(TRIM("ASGAC2"), '') = :asg
              AND COALESCE(TRIM("ATPAC2"), '') = :atp
            """
        ),
        data,
    ).scalar() or 0
    if exists2 > 0:
        db.execute(
            text(
                """
                UPDATE iszdta."GSKAC2"
                SET "STSAC2" = :sts,
                    "TNMAC2" = :tnm,
                    "ENMAC2" = :enm,
                    "ACTAC2" = :act,
                    "STTAC2" = :stt
                WHERE TRIM(COALESCE("CMPAC2", '')) = :cmp
                  AND COALESCE(TRIM("AGPAC2"), '') = :agp
                  AND COALESCE(TRIM("ASGAC2"), '') = :asg
                  AND COALESCE(TRIM("ATPAC2"), '') = :atp
                """
            ),
            data,
        )
    else:
        db.execute(
            text(
                """
                INSERT INTO iszdta."GSKAC2" (
                    "STSAC2", "CMPAC2", "AGPAC2", "ASGAC2", "ATPAC2",
                    "ENMAC2", "TNMAC2", "ACTAC2", "STTAC2"
                ) VALUES (
                    :sts, :cmp, :agp, :asg, :atp, :enm, :tnm, :act, :stt
                )
                """
            ),
            data,
        )


def create_account(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    data = _validate_account_payload(db, payload)
    full_code = make_full_account_code(data["agp"], data["asg"], data["atp"], data["arn"])
    if get_account_row(db, data["cmp"], data["agp"], data["asg"], data["atp"], data["arn"]):
        raise HTTPException(status_code=400, detail=f"รหัสบัญชี {full_code} ของบริษัทรหัส {data['cmp']} มีอยู่ในระบบแล้ว")

    try:
        db.execute(
            text(
                """
                INSERT INTO iszdta."GSKAC1" (
                    "STSAC1", "CMPAC1", "AGPAC1", "ASGAC1", "ATPAC1", "ARNAC1",
                    "ENMAC1", "TNMAC1", "ACTAC1", "STTAC1"
                ) VALUES (
                    :sts, :cmp, :agp, :asg, :atp, :arn, :enm, :tnm, :act, :stt
                )
                """
            ),
            data,
        )
        _upsert_gskac2_l3(db, data)
        db.commit()
    except HTTPException:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise

    return {
        "status": "success",
        "message": f"เพิ่มรหัสบัญชี {full_code} เรียบร้อยแล้ว",
        "full_account_code": full_code,
    }


def update_account(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    data = _validate_account_payload(db, payload)
    full_code = make_full_account_code(data["agp"], data["asg"], data["atp"], data["arn"])
    if not get_account_row(db, data["cmp"], data["agp"], data["asg"], data["atp"], data["arn"]):
        raise HTTPException(status_code=404, detail=f"ไม่พบรหัสบัญชี {full_code} ของบริษัทรหัส {data['cmp']} ในระบบ")

    try:
        db.execute(
            text(
                """
                UPDATE iszdta."GSKAC1"
                SET "STSAC1" = :sts,
                    "TNMAC1" = :tnm,
                    "ENMAC1" = :enm,
                    "ACTAC1" = :act,
                    "STTAC1" = :stt
                WHERE TRIM(COALESCE("CMPAC1", '')) = :cmp
                  AND COALESCE(TRIM("AGPAC1"), '') = :agp
                  AND COALESCE(TRIM("ASGAC1"), '') = :asg
                  AND COALESCE(TRIM("ATPAC1"), '') = :atp
                  AND COALESCE(TRIM("ARNAC1"), '') = :arn
                """
            ),
            data,
        )
        _upsert_gskac2_l3(db, data)
        db.commit()
    except HTTPException:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise

    return {
        "status": "success",
        "message": f"แก้ไขรหัสบัญชี {full_code} เรียบร้อยแล้ว",
        "full_account_code": full_code,
    }
