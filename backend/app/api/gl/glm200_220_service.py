"""
GL Account Linking Services (Phase 2B):
- GLM200: Inventory Movement-to-GL Account Linking (GSKPM4)
- GLM220: Movement-to-Posting Form Template Linking (GSKMDL)
"""
from typing import Any, Dict, List, Optional, Tuple
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.gl.gl_common import (
    company_exists,
    ebcdic_order_expr,
    get_account_row,
    load_prefix_name_map,
    make_compact_account_code,
    make_full_account_code,
    normalize_prefix,
    normalize_status,
    org_unit_exists,
    parse_account_parts,
    split_prefix,
    status_text,
    validate_status,
)
from app.api.gl.glm160_181_service import (
    _acc_join_expr,
    _key_exists_cmp_lvl,
    _next_level_for_table,
    validate_gl_account,
    validate_level,
    validate_linking_company,
    validate_range_pair,
)


# ─── GLM200: Inventory Movement-to-GL Account Linking (GSKPM4) ───────────────
def _validate_move_type(raw_val: Optional[str]) -> str:
    val = (raw_val or "").strip().upper()
    if not val:
        raise HTTPException(status_code=400, detail="กรุณาระบุประเภทการเคลื่อนไหวสินค้า")
    if len(val) > 3:
        raise HTTPException(
            status_code=400,
            detail="ประเภทการเคลื่อนไหวสินค้าต้องไม่เกิน 3 ตัวอักษร",
        )
    return val


def _list_move_types(db: Session, cmp_c: str) -> List[str]:
    order_sql = ebcdic_order_expr("mt")
    if cmp_c and cmp_c != "ALL":
        rows = db.execute(
            text(
                f"""
                SELECT mt FROM (
                    SELECT DISTINCT TRIM(COALESCE("TYPPM4", '')) AS mt
                    FROM iszdta."GSKPM4"
                    WHERE TRIM(COALESCE("CMPPM4", '')) = :cmp
                      AND COALESCE(TRIM("TYPPM4"), '') != ''
                ) sub
                ORDER BY {order_sql}
                """
            ),
            {"cmp": cmp_c},
        ).fetchall()
        if rows:
            return [r[0] for r in rows]
    rows = db.execute(
        text(
            f"""
            SELECT mt FROM (
                SELECT DISTINCT TRIM(COALESCE("TYPPM4", '')) AS mt
                FROM iszdta."GSKPM4"
                WHERE COALESCE(TRIM("TYPPM4"), '') != ''
            ) sub
            ORDER BY {order_sql}
            """
        )
    ).fetchall()
    return [r[0] for r in rows]


def list_inventory_links(
    db: Session,
    company_code: str = "99",
    move_type: Optional[str] = None,
    status: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = 2000,
    offset: int = 0,
) -> Dict[str, Any]:
    cmp_c = (company_code or "99").strip().upper()
    conds = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}
    if cmp_c and cmp_c != "ALL":
        conds.append("TRIM(COALESCE(t.\"CMPPM4\", '')) = :cmp")
        params["cmp"] = cmp_c
    if move_type and move_type.strip() and move_type.strip().upper() != "ALL":
        conds.append("TRIM(COALESCE(t.\"TYPPM4\", '')) = :mtype")
        params["mtype"] = move_type.strip().upper()
    if status and status.strip() and status.strip().upper() != "ALL":
        st = validate_status(status)
        conds.append("COALESCE(NULLIF(TRIM(t.\"STSPM4\"), ''), 'A') = :st")
        params["st"] = st
    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        conds.append(
            """(
                CAST(t."LVLPM4" AS TEXT) ILIKE :s
                OR TRIM(COALESCE(t."TYPPM4", '')) ILIKE :s
                OR TRIM(COALESCE(t."FTNPM4", '')) ILIKE :s
                OR TRIM(COALESCE(t."TTNPM4", '')) ILIKE :s
                OR TRIM(COALESCE(t."AC1PM4", '')) ILIKE :s
                OR TRIM(COALESCE(t."AC2PM4", '')) ILIKE :s
                OR TRIM(COALESCE(a1."TNMAC1", '')) ILIKE :s
                OR TRIM(COALESCE(a1."ENMAC1", '')) ILIKE :s
                OR TRIM(COALESCE(a2."TNMAC1", '')) ILIKE :s
                OR TRIM(COALESCE(a2."ENMAC1", '')) ILIKE :s
            )"""
        )

    where_sql = " AND ".join(conds)
    a1_expr = _acc_join_expr("a1")
    a2_expr = _acc_join_expr("a2")
    join_sql = f"""
        FROM iszdta."GSKPM4" t
        LEFT JOIN iszdta."GSKAC1" a1
            ON TRIM(COALESCE(t."CMPPM4", '')) = TRIM(COALESCE(a1."CMPAC1", ''))
           AND TRIM(COALESCE(t."AC1PM4", '')) = {a1_expr}
        LEFT JOIN iszdta."GSKAC1" a2
            ON TRIM(COALESCE(t."CMPPM4", '')) = TRIM(COALESCE(a2."CMPAC1", ''))
           AND TRIM(COALESCE(t."AC2PM4", '')) = {a2_expr}
    """
    total = db.execute(text(f"SELECT COUNT(*) {join_sql} WHERE {where_sql}"), params).scalar() or 0
    next_level = _next_level_for_table(db, "GSKPM4", "CMPPM4", "LVLPM4", cmp_c)
    move_types = _list_move_types(db, cmp_c)

    rows = db.execute(
        text(
            f"""
            SELECT
                COALESCE(NULLIF(TRIM(t."STSPM4"), ''), 'A') AS status,
                TRIM(COALESCE(t."CMPPM4", '')) AS company_code,
                t."LVLPM4" AS level,
                TRIM(COALESCE(t."TYPPM4", '')) AS move_type,
                TRIM(COALESCE(t."FTNPM4", '')) AS from_item,
                TRIM(COALESCE(t."TTNPM4", '')) AS to_item,
                TRIM(COALESCE(t."AC1PM4", '')) AS acc1_code,
                TRIM(COALESCE(a1."TNMAC1", '')) AS acc1_tnm,
                TRIM(COALESCE(a1."ENMAC1", '')) AS acc1_enm,
                TRIM(COALESCE(t."AC2PM4", '')) AS acc2_code,
                TRIM(COALESCE(a2."TNMAC1", '')) AS acc2_tnm,
                TRIM(COALESCE(a2."ENMAC1", '')) AS acc2_enm
            {join_sql}
            WHERE {where_sql}
            ORDER BY t."CMPPM4" ASC, t."LVLPM4" ASC
            LIMIT :limit OFFSET :offset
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
                "company_code": r["company_code"],
                "level": int(r["level"] or 0),
                "move_type": r["move_type"],
                "from_item": r["from_item"],
                "to_item": r["to_item"],
                "acc1_code": r["acc1_code"],
                "acc1_name": r["acc1_tnm"] or r["acc1_enm"] or "",
                "acc2_code": r["acc2_code"],
                "acc2_name": r["acc2_tnm"] or r["acc2_enm"] or "",
            }
        )
    return {
        "total": int(total),
        "next_level": next_level,
        "move_types": move_types,
        "items": items,
    }


def create_inventory_link(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    cmp_c = validate_linking_company(db, payload.get("company_code"))
    lvl = validate_level(payload.get("level"))
    st = validate_status(payload.get("status"))
    m_type = _validate_move_type(payload.get("move_type"))
    f_itm, t_itm = validate_range_pair(
        payload.get("from_item"), payload.get("to_item"), 20, "รหัสสินค้า"
    )
    acc1, _ = validate_gl_account(db, cmp_c, payload.get("acc1_code"), "รหัสบัญชีเดบิต", True)
    acc2, _ = validate_gl_account(db, cmp_c, payload.get("acc2_code"), "รหัสบัญชีเครดิต", True)

    if _key_exists_cmp_lvl(db, "GSKPM4", "CMPPM4", "LVLPM4", cmp_c, lvl):
        raise HTTPException(
            status_code=400,
            detail=f"ข้อมูลการเชื่อมสินค้าคงเหลือลำดับที่ {lvl} ของบริษัทรหัส {cmp_c} มีอยู่ในระบบแล้ว",
        )

    db.execute(
        text(
            """
            INSERT INTO iszdta."GSKPM4" (
                "STSPM4", "CMPPM4", "LVLPM4", "TYPPM4", "FTNPM4", "TTNPM4", "AC1PM4", "AC2PM4"
            ) VALUES (
                :sts, :cmp, :lvl, :mtype, :ftn, :ttn, :acc1, :acc2
            )
            """
        ),
        {
            "sts": st,
            "cmp": cmp_c,
            "lvl": lvl,
            "mtype": m_type,
            "ftn": f_itm,
            "ttn": t_itm,
            "acc1": acc1,
            "acc2": acc2,
        },
    )
    db.commit()
    return {"status": "success", "message": "เพิ่มข้อมูลการเชื่อมสินค้าคงเหลือกับบัญชีเรียบร้อยแล้ว"}


def update_inventory_link(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    cmp_c = validate_linking_company(db, payload.get("company_code"))
    lvl = validate_level(payload.get("level"))
    st = validate_status(payload.get("status"))
    m_type = _validate_move_type(payload.get("move_type"))
    f_itm, t_itm = validate_range_pair(
        payload.get("from_item"), payload.get("to_item"), 20, "รหัสสินค้า"
    )
    acc1, _ = validate_gl_account(db, cmp_c, payload.get("acc1_code"), "รหัสบัญชีเดบิต", True)
    acc2, _ = validate_gl_account(db, cmp_c, payload.get("acc2_code"), "รหัสบัญชีเครดิต", True)

    if not _key_exists_cmp_lvl(db, "GSKPM4", "CMPPM4", "LVLPM4", cmp_c, lvl):
        raise HTTPException(
            status_code=404,
            detail=f"ไม่พบข้อมูลการเชื่อมสินค้าคงเหลือลำดับที่ {lvl} ของบริษัทรหัส {cmp_c}",
        )

    db.execute(
        text(
            """
            UPDATE iszdta."GSKPM4"
            SET "STSPM4" = :sts,
                "TYPPM4" = :mtype,
                "FTNPM4" = :ftn,
                "TTNPM4" = :ttn,
                "AC1PM4" = :acc1,
                "AC2PM4" = :acc2
            WHERE TRIM(COALESCE("CMPPM4", '')) = :cmp
              AND "LVLPM4" = :lvl
            """
        ),
        {
            "sts": st,
            "cmp": cmp_c,
            "lvl": lvl,
            "mtype": m_type,
            "ftn": f_itm,
            "ttn": t_itm,
            "acc1": acc1,
            "acc2": acc2,
        },
    )
    db.commit()
    return {"status": "success", "message": "แก้ไขข้อมูลการเชื่อมสินค้าคงเหลือกับบัญชีเรียบร้อยแล้ว"}


# ─── GLM220: Movement-to-Posting Form Template Linking (GSKMDL) ──────────────
def _doc_code_exists(db: Session, doc_code: str) -> bool:
    cnt = db.execute(
        text(
            """
            SELECT COUNT(*) FROM iszdta."BIKCDE"
            WHERE TRIM(COALESCE("FMTCDE", '')) = '1'
              AND TRIM(COALESCE("CIDCDE", '')) = 'DC'
              AND TRIM(COALESCE("CNOCDE", '')) = :dcd
            """
        ),
        {"dcd": doc_code},
    ).scalar() or 0
    return cnt > 0


def _mdl_key_exists(
    db: Session,
    cmp_c: str,
    brn_c: str,
    dep_c: str,
    dcd_c: str,
    seq_no: int,
) -> bool:
    cnt = db.execute(
        text(
            """
            SELECT COUNT(*) FROM iszdta."GSKMDL"
            WHERE TRIM(COALESCE("CMPMDL", '')) = :cmp
              AND COALESCE(TRIM("BRNMDL"), '') = :brn
              AND COALESCE(TRIM("DEPMDL"), '') = :dep
              AND TRIM(COALESCE("DCDMDL", '')) = :dcd
              AND "SEQMDL" = :seq
            """
        ),
        {"cmp": cmp_c, "brn": brn_c, "dep": dep_c, "dcd": dcd_c, "seq": seq_no},
    ).scalar() or 0
    return cnt > 0


def _validate_posting_form_payload(
    db: Session,
    payload: Dict[str, Any],
) -> Tuple[str, str, str, str, int, str, str, str, str, str, str, str]:
    cmp_c = (payload.get("company_code") or "").strip().upper()
    if not cmp_c:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสบริษัท")
    if len(cmp_c) > 2:
        raise HTTPException(status_code=400, detail="รหัสบริษัทต้องไม่เกิน 2 ตัวอักษร")
    if not company_exists(db, cmp_c):
        raise HTTPException(
            status_code=400,
            detail=f"ไม่พบข้อมูลบริษัทรหัส {cmp_c} ในแผนผังองค์กร",
        )

    brn_c = (payload.get("branch_code") or "").strip().upper()
    if len(brn_c) > 2:
        raise HTTPException(status_code=400, detail="รหัสสาขาต้องไม่เกิน 2 ตัวอักษร")
    if brn_c and not org_unit_exists(db, cmp_c, brn_c, "", ""):
        raise HTTPException(
            status_code=400,
            detail=f"ไม่พบรหัสสาขา {brn_c} ในบริษัทรหัส {cmp_c}",
        )

    dep_c = (payload.get("dept_code") or "").strip().upper()
    if len(dep_c) > 2:
        raise HTTPException(status_code=400, detail="รหัสแผนกต้องไม่เกิน 2 ตัวอักษร")
    if dep_c:
        if not brn_c:
            raise HTTPException(status_code=400, detail="กรุณาระบุรหัสสาขาก่อนระบุรหัสแผนก")
        if not org_unit_exists(db, cmp_c, brn_c, dep_c, ""):
            raise HTTPException(
                status_code=400,
                detail=f"ไม่พบรหัสแผนก {dep_c} ภายใต้สาขา {brn_c} ของบริษัทรหัส {cmp_c}",
            )

    dcd_c = (payload.get("doc_code") or "").strip().upper()
    if not dcd_c:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสเอกสาร")
    if len(dcd_c) > 3:
        raise HTTPException(status_code=400, detail="รหัสเอกสารต้องไม่เกิน 3 ตัวอักษร")
    if not _doc_code_exists(db, dcd_c):
        raise HTTPException(
            status_code=400,
            detail=f"ไม่พบรหัสเอกสาร {dcd_c} ในตารางรหัสเอกสารของระบบ",
        )

    try:
        seq_no = int(str(payload.get("seq_no")).strip())
    except (TypeError, ValueError):
        raise HTTPException(
            status_code=400,
            detail="ลำดับรายการต้องเป็นตัวเลขจำนวนเต็ม (1 - 99)",
        )
    if seq_no < 1 or seq_no > 99:
        raise HTTPException(
            status_code=400,
            detail="ลำดับรายการต้องอยู่ระหว่าง 1 ถึง 99",
        )

    pfx = normalize_prefix(payload.get("prefix_code")).upper()
    if not pfx:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสหน่วยงาน/แผนก")
    if len(pfx) > 6:
        raise HTTPException(status_code=400, detail="รหัสหน่วยงาน/แผนกต้องไม่เกิน 6 ตัวอักษร")
    div_c, p_dep, p_sec = split_prefix(pfx)
    if not div_c or not org_unit_exists(db, cmp_c, div_c, p_dep, p_sec):
        raise HTTPException(
            status_code=400,
            detail=f"ไม่พบรหัสหน่วยงาน/แผนก {pfx} ในบริษัทรหัส {cmp_c}",
        )

    raw_acc = (payload.get("account_code") or "").strip().upper()
    if not raw_acc:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสบัญชี")
    if len(raw_acc.replace("-", "")) > 7:
        raise HTTPException(status_code=400, detail="รหัสบัญชีต้องไม่เกิน 7 ตัวอักษร")
    agp, asg, atp, arn = parse_account_parts(raw_acc)
    agp, asg, atp, arn = agp.upper(), asg.upper(), atp.upper(), arn.upper()
    if not agp or not get_account_row(db, cmp_c, agp, asg, atp, arn):
        full_c = make_full_account_code(agp, asg, atp, arn) or raw_acc
        raise HTTPException(
            status_code=400,
            detail=f"ไม่พบรหัสบัญชี {full_c} ในผังบัญชีของบริษัทรหัส {cmp_c}",
        )

    nar = (payload.get("narration") or "").strip()
    if len(nar) > 60:
        raise HTTPException(
            status_code=400,
            detail="คำอธิบายรายการต้องไม่เกิน 60 ตัวอักษร",
        )

    st = validate_status(payload.get("status"))
    return cmp_c, brn_c, dep_c, dcd_c, seq_no, pfx, agp, asg, atp, arn, nar, st


def list_posting_forms(
    db: Session,
    company_code: str = "99",
    branch_code: Optional[str] = None,
    dept_code: Optional[str] = None,
    doc_code: Optional[str] = None,
    status: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = 2000,
    offset: int = 0,
) -> Dict[str, Any]:
    cmp_c = (company_code or "99").strip().upper()
    conds = ["1=1"]
    key_conds = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}
    key_params: Dict[str, Any] = {}

    if cmp_c and cmp_c != "ALL":
        conds.append("TRIM(COALESCE(m.\"CMPMDL\", '')) = :cmp")
        key_conds.append("TRIM(COALESCE(\"CMPMDL\", '')) = :cmp")
        params["cmp"] = cmp_c
        key_params["cmp"] = cmp_c
    if branch_code and branch_code.strip() and branch_code.strip().upper() != "ALL":
        brn_c = branch_code.strip().upper()
        conds.append("COALESCE(TRIM(m.\"BRNMDL\"), '') = :brn")
        key_conds.append("COALESCE(TRIM(\"BRNMDL\"), '') = :brn")
        params["brn"] = brn_c
        key_params["brn"] = brn_c
    if dept_code and dept_code.strip() and dept_code.strip().upper() != "ALL":
        dep_c = dept_code.strip().upper()
        conds.append("COALESCE(TRIM(m.\"DEPMDL\"), '') = :dep")
        key_conds.append("COALESCE(TRIM(\"DEPMDL\"), '') = :dep")
        params["dep"] = dep_c
        key_params["dep"] = dep_c
    if doc_code and doc_code.strip() and doc_code.strip().upper() != "ALL":
        dcd_c = doc_code.strip().upper()
        conds.append("TRIM(COALESCE(m.\"DCDMDL\", '')) = :dcd")
        key_conds.append("TRIM(COALESCE(\"DCDMDL\", '')) = :dcd")
        params["dcd"] = dcd_c
        key_params["dcd"] = dcd_c
    if status and status.strip() and status.strip().upper() != "ALL":
        st = validate_status(status)
        conds.append("COALESCE(NULLIF(TRIM(m.\"STSMDL\"), ''), 'A') = :st")
        params["st"] = st
    if search and search.strip():
        raw = search.strip()
        params["s"] = f"%{raw}%"
        params["s_compact"] = f"%{raw.replace('-', '')}%"
        conds.append(
            """(
                CAST(m."SEQMDL" AS TEXT) ILIKE :s
                OR TRIM(COALESCE(m."DCDMDL", '')) ILIKE :s
                OR TRIM(COALESCE(dc."TNMCDE", '')) ILIKE :s
                OR TRIM(COALESCE(dc."ENMCDE", '')) ILIKE :s
                OR TRIM(COALESCE(m."PFXMDL", '')) ILIKE :s_compact
                OR (COALESCE(TRIM(m."AGPMDL"), '') || COALESCE(TRIM(m."ASGMDL"), '') ||
                    COALESCE(TRIM(m."ATPMDL"), '') || COALESCE(TRIM(m."ARNMDL"), '')) ILIKE :s_compact
                OR (COALESCE(TRIM(m."AGPMDL"), '') || '-' || COALESCE(TRIM(m."ASGMDL"), '') || '-' ||
                    COALESCE(TRIM(m."ATPMDL"), '') || '-' || COALESCE(TRIM(m."ARNMDL"), '')) ILIKE :s
                OR TRIM(COALESCE(a."TNMAC1", '')) ILIKE :s
                OR TRIM(COALESCE(a."ENMAC1", '')) ILIKE :s
                OR TRIM(COALESCE(m."NARMDL", '')) ILIKE :s
            )"""
        )

    where_sql = " AND ".join(conds)
    join_sql = """
        FROM iszdta."GSKMDL" m
        LEFT JOIN iszdta."GSKAC1" a
            ON TRIM(COALESCE(m."CMPMDL", '')) = TRIM(COALESCE(a."CMPAC1", ''))
           AND COALESCE(TRIM(m."AGPMDL"), '') = COALESCE(TRIM(a."AGPAC1"), '')
           AND COALESCE(TRIM(m."ASGMDL"), '') = COALESCE(TRIM(a."ASGAC1"), '')
           AND COALESCE(TRIM(m."ATPMDL"), '') = COALESCE(TRIM(a."ATPAC1"), '')
           AND COALESCE(TRIM(m."ARNMDL"), '') = COALESCE(TRIM(a."ARNAC1"), '')
        LEFT JOIN iszdta."BIKCDE" dc
            ON TRIM(COALESCE(dc."FMTCDE", '')) = '1'
           AND TRIM(COALESCE(dc."CIDCDE", '')) = 'DC'
           AND TRIM(COALESCE(dc."CNOCDE", '')) = TRIM(COALESCE(m."DCDMDL", ''))
    """
    total = db.execute(text(f"SELECT COUNT(*) {join_sql} WHERE {where_sql}"), params).scalar() or 0
    max_seq = db.execute(
        text(f'SELECT COALESCE(MAX("SEQMDL"), 0) FROM iszdta."GSKMDL" WHERE {" AND ".join(key_conds)}'),
        key_params,
    ).scalar() or 0
    next_seq = min(int(max_seq) + 1, 99)

    order_sql = ", ".join(
        [
            ebcdic_order_expr('m."CMPMDL"'),
            ebcdic_order_expr('m."BRNMDL"'),
            ebcdic_order_expr('m."DEPMDL"'),
            ebcdic_order_expr('m."DCDMDL"'),
            'm."SEQMDL" ASC',
        ]
    )
    rows = db.execute(
        text(
            f"""
            SELECT
                COALESCE(NULLIF(TRIM(m."STSMDL"), ''), 'A') AS status,
                TRIM(COALESCE(m."CMPMDL", '')) AS company_code,
                COALESCE(TRIM(m."BRNMDL"), '') AS branch_code,
                COALESCE(TRIM(m."DEPMDL"), '') AS dept_code,
                TRIM(COALESCE(m."DCDMDL", '')) AS doc_code,
                TRIM(COALESCE(dc."TNMCDE", '')) AS doc_tnm,
                TRIM(COALESCE(dc."ENMCDE", '')) AS doc_enm,
                m."SEQMDL" AS seq_no,
                TRIM(COALESCE(m."PFXMDL", '')) AS prefix_code,
                COALESCE(TRIM(m."AGPMDL"), '') AS agp,
                COALESCE(TRIM(m."ASGMDL"), '') AS asg,
                COALESCE(TRIM(m."ATPMDL"), '') AS atp,
                COALESCE(TRIM(m."ARNMDL"), '') AS arn,
                TRIM(COALESCE(a."TNMAC1", '')) AS acc_tnm,
                TRIM(COALESCE(a."ENMAC1", '')) AS acc_enm,
                TRIM(COALESCE(m."NARMDL", '')) AS narration
            {join_sql}
            WHERE {where_sql}
            ORDER BY {order_sql}
            LIMIT :limit OFFSET :offset
            """
        ),
        params,
    ).mappings().fetchall()

    pfx_cache: Dict[str, Dict[str, str]] = {}
    items = []
    for r in rows:
        st = normalize_status(r["status"])
        row_cmp = r["company_code"]
        if row_cmp not in pfx_cache:
            pfx_cache[row_cmp] = load_prefix_name_map(db, row_cmp)
        compact = make_compact_account_code(r["agp"], r["asg"], r["atp"], r["arn"])
        full_c = make_full_account_code(r["agp"], r["asg"], r["atp"], r["arn"])
        pfx = r["prefix_code"]
        items.append(
            {
                "status": st,
                "status_text": status_text(st),
                "company_code": row_cmp,
                "branch_code": r["branch_code"],
                "dept_code": r["dept_code"],
                "doc_code": r["doc_code"],
                "doc_name": r["doc_tnm"] or r["doc_enm"] or r["doc_code"],
                "seq_no": int(r["seq_no"] or 0),
                "prefix_code": pfx,
                "prefix_name": pfx_cache[row_cmp].get(pfx, ""),
                "account_code": compact,
                "full_account_code": full_c,
                "account_name": r["acc_tnm"] or r["acc_enm"] or "",
                "narration": r["narration"],
            }
        )
    return {"total": int(total), "next_seq": next_seq, "items": items}


def create_posting_form(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    (
        cmp_c, brn_c, dep_c, dcd_c, seq_no, pfx, agp, asg, atp, arn, nar, st
    ) = _validate_posting_form_payload(db, payload)

    if _mdl_key_exists(db, cmp_c, brn_c, dep_c, dcd_c, seq_no):
        raise HTTPException(
            status_code=400,
            detail=f"ข้อมูลแบบฟอร์มลงบัญชีเอกสาร {dcd_c} ลำดับที่ {seq_no} มีอยู่ในระบบแล้ว",
        )

    db.execute(
        text(
            """
            INSERT INTO iszdta."GSKMDL" (
                "STSMDL", "CMPMDL", "BRNMDL", "DEPMDL", "DCDMDL", "SEQMDL",
                "PFXMDL", "AGPMDL", "ASGMDL", "ATPMDL", "ARNMDL", "NARMDL"
            ) VALUES (
                :sts, :cmp, :brn, :dep, :dcd, :seq,
                :pfx, :agp, :asg, :atp, :arn, :nar
            )
            """
        ),
        {
            "sts": st,
            "cmp": cmp_c,
            "brn": brn_c or "",
            "dep": dep_c or "",
            "dcd": dcd_c,
            "seq": seq_no,
            "pfx": pfx,
            "agp": agp,
            "asg": asg,
            "atp": atp,
            "arn": arn,
            "nar": nar,
        },
    )
    db.commit()
    return {"status": "success", "message": "เพิ่มข้อมูลแบบฟอร์มลงบัญชีเรียบร้อยแล้ว"}


def update_posting_form(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    (
        cmp_c, brn_c, dep_c, dcd_c, seq_no, pfx, agp, asg, atp, arn, nar, st
    ) = _validate_posting_form_payload(db, payload)

    if not _mdl_key_exists(db, cmp_c, brn_c, dep_c, dcd_c, seq_no):
        raise HTTPException(
            status_code=404,
            detail=f"ไม่พบข้อมูลแบบฟอร์มลงบัญชีเอกสาร {dcd_c} ลำดับที่ {seq_no} ในระบบ",
        )

    db.execute(
        text(
            """
            UPDATE iszdta."GSKMDL"
            SET "STSMDL" = :sts,
                "PFXMDL" = :pfx,
                "AGPMDL" = :agp,
                "ASGMDL" = :asg,
                "ATPMDL" = :atp,
                "ARNMDL" = :arn,
                "NARMDL" = :nar
            WHERE TRIM(COALESCE("CMPMDL", '')) = :cmp
              AND COALESCE(TRIM("BRNMDL"), '') = :brn
              AND COALESCE(TRIM("DEPMDL"), '') = :dep
              AND TRIM(COALESCE("DCDMDL", '')) = :dcd
              AND "SEQMDL" = :seq
            """
        ),
        {
            "sts": st,
            "cmp": cmp_c,
            "brn": brn_c,
            "dep": dep_c,
            "dcd": dcd_c,
            "seq": seq_no,
            "pfx": pfx,
            "agp": agp,
            "asg": asg,
            "atp": atp,
            "arn": arn,
            "nar": nar,
        },
    )
    db.commit()
    return {"status": "success", "message": "แก้ไขข้อมูลแบบฟอร์มลงบัญชีเรียบร้อยแล้ว"}
