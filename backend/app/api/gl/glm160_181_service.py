"""
GL Account Linking Services (Phase 2A) & Shared Phase 2 F4 Lookups:
- Shared Lookups: Customers (BIKCM1), Vendors (BIKVM1), Items (BIKPM1),
  Doc Codes (BIKCDE 'DC'), Branches (GSKORG L2), Departments (GSKORG L3)
- GLM160: Customer-to-GL Account Linking (GSKCM2)
- GLM170: Vendor-to-GL Account Linking (GSKVM2)
- GLM180: Purchase Item-to-GL Account Linking (GSKPM3)
- GLM181: Sales Item-to-GL Account Linking (GSKPM5)
"""
from typing import Any, Dict, Optional, Tuple
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.gl.gl_common import (
    company_exists,
    ebcdic_order_expr,
    get_account_row,
    make_compact_account_code,
    make_full_account_code,
    normalize_status,
    parse_account_parts,
    status_text,
    validate_status,
)


# ─── Shared Linking Validators ────────────────────────────────────────────────
def validate_linking_company(db: Session, company_code: Optional[str]) -> str:
    cmp_c = (company_code or "").strip().upper()
    if not cmp_c:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสบริษัท")
    if len(cmp_c) > 2:
        raise HTTPException(status_code=400, detail="รหัสบริษัทต้องไม่เกิน 2 ตัวอักษร")
    if company_exists(db, cmp_c):
        return cmp_c
    cnt = db.execute(
        text(
            """
            SELECT COUNT(*) FROM iszdta."BIKCDE"
            WHERE TRIM(COALESCE("FMTCDE", '')) = '1'
              AND TRIM(COALESCE("CIDCDE", '')) = 'CM'
              AND TRIM(COALESCE("CNOCDE", '')) = :cmp
            """
        ),
        {"cmp": cmp_c},
    ).scalar() or 0
    if cnt <= 0:
        raise HTTPException(
            status_code=400,
            detail=f"ไม่พบข้อมูลบริษัทรหัส {cmp_c} ในระบบ",
        )
    return cmp_c


def validate_level(raw_level: Any) -> int:
    try:
        lvl = int(str(raw_level).strip())
    except (TypeError, ValueError):
        raise HTTPException(
            status_code=400,
            detail="ลำดับความสำคัญต้องเป็นตัวเลขจำนวนเต็ม (1 - 999)",
        )
    if lvl < 1 or lvl > 999:
        raise HTTPException(
            status_code=400,
            detail="ลำดับความสำคัญต้องอยู่ระหว่าง 1 ถึง 999",
        )
    return lvl


def validate_range_pair(
    from_raw: Optional[str],
    to_raw: Optional[str],
    max_len: int,
    label: str,
) -> Tuple[str, str]:
    f_val = (from_raw or "").strip()
    t_val = (to_raw or "").strip()
    if not f_val:
        raise HTTPException(status_code=400, detail=f"กรุณาระบุ{label}เริ่มต้น")
    if not t_val:
        raise HTTPException(status_code=400, detail=f"กรุณาระบุ{label}สิ้นสุด")
    if len(f_val) > max_len:
        raise HTTPException(
            status_code=400,
            detail=f"{label}เริ่มต้นต้องไม่เกิน {max_len} ตัวอักษร",
        )
    if len(t_val) > max_len:
        raise HTTPException(
            status_code=400,
            detail=f"{label}สิ้นสุดต้องไม่เกิน {max_len} ตัวอักษร",
        )
    if t_val < f_val:
        raise HTTPException(
            status_code=400,
            detail=f"{label}สิ้นสุด ({t_val}) ต้องมากกว่าหรือเท่ากับ{label}เริ่มต้น ({f_val})",
        )
    return f_val, t_val


def validate_gl_account(
    db: Session,
    cmp_c: str,
    raw_code: Optional[str],
    label: str = "รหัสบัญชี",
    required: bool = True,
) -> Tuple[str, Optional[Dict[str, Any]]]:
    clean = (raw_code or "").strip().upper()
    if not clean:
        if required:
            raise HTTPException(status_code=400, detail=f"กรุณาระบุ{label}")
        return "", None
    compact_no_dash = clean.replace("-", "")
    if len(compact_no_dash) > 7:
        raise HTTPException(
            status_code=400,
            detail=f"{label}ต้องไม่เกิน 7 ตัวอักษร",
        )
    agp, asg, atp, arn = parse_account_parts(clean)
    agp, asg, atp, arn = agp.upper(), asg.upper(), atp.upper(), arn.upper()
    if not agp:
        raise HTTPException(status_code=400, detail=f"รูปแบบ{label}ไม่ถูกต้อง")
    acc_row = get_account_row(db, cmp_c, agp, asg, atp, arn)
    if not acc_row:
        full_c = make_full_account_code(agp, asg, atp, arn) or clean
        raise HTTPException(
            status_code=400,
            detail=f"ไม่พบ{label} {full_c} ในผังบัญชีของบริษัทรหัส {cmp_c}",
        )
    compact = make_compact_account_code(agp, asg, atp, arn)
    return compact, acc_row


def _next_level_for_table(
    db: Session,
    table_name: str,
    cmp_col: str,
    lvl_col: str,
    cmp_c: str,
) -> int:
    if cmp_c and cmp_c != "ALL":
        max_lvl = db.execute(
            text(
                f'SELECT COALESCE(MAX("{lvl_col}"), 0) FROM iszdta."{table_name}" '
                f'WHERE TRIM(COALESCE("{cmp_col}", \'\')) = :cmp'
            ),
            {"cmp": cmp_c},
        ).scalar() or 0
    else:
        max_lvl = db.execute(
            text(f'SELECT COALESCE(MAX("{lvl_col}"), 0) FROM iszdta."{table_name}"')
        ).scalar() or 0
    nxt = int(max_lvl) + 1
    return min(nxt, 999)


def _acc_join_expr(alias: str) -> str:
    return (
        f'(COALESCE(TRIM({alias}."AGPAC1"), \'\') || COALESCE(TRIM({alias}."ASGAC1"), \'\') || '
        f'COALESCE(TRIM({alias}."ATPAC1"), \'\') || COALESCE(TRIM({alias}."ARNAC1"), \'\'))'
    )


def _key_exists_cmp_lvl(
    db: Session,
    table_name: str,
    cmp_col: str,
    lvl_col: str,
    cmp_c: str,
    level: int,
) -> bool:
    cnt = db.execute(
        text(
            f'SELECT COUNT(*) FROM iszdta."{table_name}" '
            f'WHERE TRIM(COALESCE("{cmp_col}", \'\')) = :cmp AND "{lvl_col}" = :lvl'
        ),
        {"cmp": cmp_c, "lvl": level},
    ).scalar() or 0
    return cnt > 0


# ─── Shared Phase 2 F4 Lookups ────────────────────────────────────────────────
def lookup_customers(
    db: Session,
    search: Optional[str] = None,
    limit: int = 200,
) -> Dict[str, Any]:
    conds = ['COALESCE(TRIM("CNOCM1"), \'\') != \'\'']
    params: Dict[str, Any] = {"limit": limit}
    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        conds.append(
            '(TRIM(COALESCE("CNOCM1", \'\')) ILIKE :s '
            'OR TRIM(COALESCE("TNMCM1", \'\')) ILIKE :s '
            'OR TRIM(COALESCE("ENMCM1", \'\')) ILIKE :s)'
        )
    order_sql = ebcdic_order_expr('"CNOCM1"')
    rows = db.execute(
        text(
            f"""
            SELECT
                COALESCE(NULLIF(TRIM("STSCM1"), ''), 'A') AS status,
                TRIM(COALESCE("CNOCM1", '')) AS code,
                TRIM(COALESCE("TNMCM1", '')) AS thai_name,
                TRIM(COALESCE("ENMCM1", '')) AS eng_name
            FROM iszdta."BIKCM1"
            WHERE {" AND ".join(conds)}
            ORDER BY {order_sql}
            LIMIT :limit
            """
        ),
        params,
    ).mappings().fetchall()
    items = []
    for r in rows:
        st = normalize_status(r["status"])
        tnm, enm = r["thai_name"] or "", r["eng_name"] or ""
        items.append(
            {
                "code": r["code"],
                "thai_name": tnm,
                "eng_name": enm,
                "display_name": tnm or enm or r["code"],
                "status": st,
                "status_text": status_text(st),
            }
        )
    return {"items": items}


def lookup_vendors(
    db: Session,
    search: Optional[str] = None,
    limit: int = 200,
) -> Dict[str, Any]:
    conds = ['COALESCE(TRIM("VNOVM1"), \'\') != \'\'']
    params: Dict[str, Any] = {"limit": limit}
    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        conds.append(
            '(TRIM(COALESCE("VNOVM1", \'\')) ILIKE :s '
            'OR TRIM(COALESCE("TNMVM1", \'\')) ILIKE :s '
            'OR TRIM(COALESCE("ENMVM1", \'\')) ILIKE :s)'
        )
    order_sql = ebcdic_order_expr('"VNOVM1"')
    rows = db.execute(
        text(
            f"""
            SELECT
                COALESCE(NULLIF(TRIM("STSVM1"), ''), 'A') AS status,
                TRIM(COALESCE("VNOVM1", '')) AS code,
                TRIM(COALESCE("TNMVM1", '')) AS thai_name,
                TRIM(COALESCE("ENMVM1", '')) AS eng_name
            FROM iszdta."BIKVM1"
            WHERE {" AND ".join(conds)}
            ORDER BY {order_sql}
            LIMIT :limit
            """
        ),
        params,
    ).mappings().fetchall()
    items = []
    for r in rows:
        st = normalize_status(r["status"])
        tnm, enm = r["thai_name"] or "", r["eng_name"] or ""
        items.append(
            {
                "code": r["code"],
                "thai_name": tnm,
                "eng_name": enm,
                "display_name": tnm or enm or r["code"],
                "status": st,
                "status_text": status_text(st),
            }
        )
    return {"items": items}


def lookup_items(
    db: Session,
    search: Optional[str] = None,
    limit: int = 200,
) -> Dict[str, Any]:
    conds = ['COALESCE(TRIM("ITNPM1"), \'\') != \'\'']
    params: Dict[str, Any] = {"limit": limit}
    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        conds.append(
            '(TRIM(COALESCE("ITNPM1", \'\')) ILIKE :s '
            'OR TRIM(COALESCE("TN1PM1", \'\')) ILIKE :s '
            'OR TRIM(COALESCE("TN2PM1", \'\')) ILIKE :s '
            'OR TRIM(COALESCE("EN1PM1", \'\')) ILIKE :s '
            'OR TRIM(COALESCE("EN2PM1", \'\')) ILIKE :s)'
        )
    order_sql = ebcdic_order_expr('"ITNPM1"')
    rows = db.execute(
        text(
            f"""
            SELECT
                COALESCE(NULLIF(TRIM("STSPM1"), ''), 'A') AS status,
                TRIM(COALESCE("ITNPM1", '')) AS code,
                TRIM(COALESCE("TN1PM1", '')) AS tn1,
                TRIM(COALESCE("TN2PM1", '')) AS tn2,
                TRIM(COALESCE("EN1PM1", '')) AS en1,
                TRIM(COALESCE("EN2PM1", '')) AS en2
            FROM iszdta."BIKPM1"
            WHERE {" AND ".join(conds)}
            ORDER BY {order_sql}
            LIMIT :limit
            """
        ),
        params,
    ).mappings().fetchall()
    items = []
    for r in rows:
        st = normalize_status(r["status"])
        tnm = " ".join(p for p in (r["tn1"], r["tn2"]) if p)
        enm = " ".join(p for p in (r["en1"], r["en2"]) if p)
        items.append(
            {
                "code": r["code"],
                "thai_name": tnm,
                "eng_name": enm,
                "display_name": tnm or enm or r["code"],
                "status": st,
                "status_text": status_text(st),
            }
        )
    return {"items": items}


def lookup_doc_codes(
    db: Session,
    search: Optional[str] = None,
    limit: int = 200,
) -> Dict[str, Any]:
    conds = [
        "TRIM(COALESCE(\"FMTCDE\", '')) = '1'",
        "TRIM(COALESCE(\"CIDCDE\", '')) = 'DC'",
        "COALESCE(TRIM(\"CNOCDE\"), '') != ''",
    ]
    params: Dict[str, Any] = {"limit": limit}
    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        conds.append(
            '(TRIM(COALESCE("CNOCDE", \'\')) ILIKE :s '
            'OR TRIM(COALESCE("TNMCDE", \'\')) ILIKE :s '
            'OR TRIM(COALESCE("ENMCDE", \'\')) ILIKE :s '
            'OR TRIM(COALESCE("ABBCDE", \'\')) ILIKE :s)'
        )
    order_sql = ebcdic_order_expr('"CNOCDE"')
    rows = db.execute(
        text(
            f"""
            SELECT
                COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') AS status,
                TRIM(COALESCE("CNOCDE", '')) AS code,
                TRIM(COALESCE("TNMCDE", '')) AS thai_name,
                TRIM(COALESCE("ENMCDE", '')) AS eng_name,
                TRIM(COALESCE("ABBCDE", '')) AS short_name
            FROM iszdta."BIKCDE"
            WHERE {" AND ".join(conds)}
            ORDER BY {order_sql}
            LIMIT :limit
            """
        ),
        params,
    ).mappings().fetchall()
    items = []
    for r in rows:
        st = normalize_status(r["status"])
        tnm, enm = r["thai_name"] or "", r["eng_name"] or ""
        items.append(
            {
                "code": r["code"],
                "thai_name": tnm,
                "eng_name": enm,
                "short_name": r["short_name"] or "",
                "display_name": tnm or enm or r["code"],
                "status": st,
                "status_text": status_text(st),
            }
        )
    return {"items": items}


def lookup_branches(
    db: Session,
    company_code: str = "99",
    search: Optional[str] = None,
) -> Dict[str, Any]:
    cmp_c = (company_code or "99").strip().upper()
    conds = [
        "TRIM(COALESCE(\"CMPORG\", '')) = :cmp",
        "COALESCE(TRIM(\"DIVORG\"), '') != ''",
        "COALESCE(TRIM(\"DEPORG\"), '') = ''",
        "COALESCE(TRIM(\"SECORG\"), '') = ''",
    ]
    params: Dict[str, Any] = {"cmp": cmp_c}
    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        conds.append(
            '(TRIM(COALESCE("DIVORG", \'\')) ILIKE :s '
            'OR TRIM(COALESCE("TNMORG", \'\')) ILIKE :s '
            'OR TRIM(COALESCE("ENMORG", \'\')) ILIKE :s)'
        )
    order_sql = ebcdic_order_expr('"DIVORG"')
    rows = db.execute(
        text(
            f"""
            SELECT
                COALESCE(NULLIF(TRIM("STSORG"), ''), 'A') AS status,
                TRIM(COALESCE("DIVORG", '')) AS code,
                TRIM(COALESCE("TNMORG", '')) AS thai_name,
                TRIM(COALESCE("ENMORG", '')) AS eng_name
            FROM iszdta."GSKORG"
            WHERE {" AND ".join(conds)}
            ORDER BY {order_sql}
            """
        ),
        params,
    ).mappings().fetchall()
    items = []
    for r in rows:
        st = normalize_status(r["status"])
        tnm, enm = r["thai_name"] or "", r["eng_name"] or ""
        items.append(
            {
                "code": r["code"],
                "thai_name": tnm,
                "eng_name": enm,
                "name": tnm or enm or r["code"],
                "status": st,
                "status_text": status_text(st),
            }
        )
    return {"items": items}


def lookup_departments(
    db: Session,
    company_code: str = "99",
    branch_code: Optional[str] = None,
    search: Optional[str] = None,
) -> Dict[str, Any]:
    cmp_c = (company_code or "99").strip().upper()
    conds = [
        "TRIM(COALESCE(\"CMPORG\", '')) = :cmp",
        "COALESCE(TRIM(\"DIVORG\"), '') != ''",
        "COALESCE(TRIM(\"DEPORG\"), '') != ''",
        "COALESCE(TRIM(\"SECORG\"), '') = ''",
    ]
    params: Dict[str, Any] = {"cmp": cmp_c}
    has_branch_filter = bool(
        branch_code and branch_code.strip() and branch_code.strip().upper() != "ALL"
    )
    if has_branch_filter:
        conds.append("TRIM(COALESCE(\"DIVORG\", '')) = :brn")
        params["brn"] = branch_code.strip().upper()
    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        conds.append(
            '(TRIM(COALESCE("DEPORG", \'\')) ILIKE :s '
            'OR TRIM(COALESCE("DIVORG", \'\')) ILIKE :s '
            'OR TRIM(COALESCE("TNMORG", \'\')) ILIKE :s '
            'OR TRIM(COALESCE("ENMORG", \'\')) ILIKE :s)'
        )
    order_cols = (
        [ebcdic_order_expr('"DIVORG"'), ebcdic_order_expr('"DEPORG"')]
        if has_branch_filter
        else [ebcdic_order_expr('"DEPORG"'), ebcdic_order_expr('"DIVORG"')]
    )
    order_sql = ", ".join(order_cols)
    rows = db.execute(
        text(
            f"""
            SELECT
                COALESCE(NULLIF(TRIM("STSORG"), ''), 'A') AS status,
                TRIM(COALESCE("DIVORG", '')) AS div_code,
                TRIM(COALESCE("DEPORG", '')) AS code,
                TRIM(COALESCE("TNMORG", '')) AS thai_name,
                TRIM(COALESCE("ENMORG", '')) AS eng_name
            FROM iszdta."GSKORG"
            WHERE {" AND ".join(conds)}
            ORDER BY {order_sql}
            """
        ),
        params,
    ).mappings().fetchall()
    if has_branch_filter:
        items = []
        for r in rows:
            st = normalize_status(r["status"])
            tnm, enm = r["thai_name"] or "", r["eng_name"] or ""
            items.append(
                {
                    "code": r["code"],
                    "div_code": r["div_code"],
                    "prefix_code": f"{r['div_code']}{r['code']}",
                    "thai_name": tnm,
                    "eng_name": enm,
                    "name": tnm or enm or r["code"],
                    "status": st,
                    "status_text": status_text(st),
                }
            )
        return {"items": items}

    # When branch_code is omitted/ALL, deduplicate by department code (DEPORG)
    # so dropdowns never display repeated ambiguous department entries.
    grouped: Dict[str, Dict[str, Any]] = {}
    order_keys = []
    for r in rows:
        dep_code = r["code"]
        st = normalize_status(r["status"])
        tnm, enm = r["thai_name"] or "", r["eng_name"] or ""
        lbl = tnm or enm or dep_code
        if dep_code not in grouped:
            order_keys.append(dep_code)
            grouped[dep_code] = {
                "code": dep_code,
                "div_code": "",
                "branch_codes": [r["div_code"]] if r["div_code"] else [],
                "prefix_code": dep_code,
                "thai_names": [tnm] if tnm else [],
                "eng_names": [enm] if enm else [],
                "names": [lbl],
                "status": st,
            }
        else:
            entry = grouped[dep_code]
            if r["div_code"] and r["div_code"] not in entry["branch_codes"]:
                entry["branch_codes"].append(r["div_code"])
            if tnm and tnm not in entry["thai_names"]:
                entry["thai_names"].append(tnm)
            if enm and enm not in entry["eng_names"]:
                entry["eng_names"].append(enm)
            if lbl and lbl not in entry["names"]:
                entry["names"].append(lbl)
            if st == "A":
                entry["status"] = "A"

    items = []
    for dep_code in order_keys:
        entry = grouped[dep_code]
        st = entry["status"]
        thai_joined = " / ".join(entry["thai_names"])
        eng_joined = " / ".join(entry["eng_names"])
        name_joined = " / ".join(entry["names"])
        items.append(
            {
                "code": dep_code,
                "div_code": entry["div_code"],
                "branch_codes": entry["branch_codes"],
                "prefix_code": entry["prefix_code"],
                "thai_name": thai_joined,
                "eng_name": eng_joined,
                "name": name_joined or dep_code,
                "status": st,
                "status_text": status_text(st),
            }
        )
    return {"items": items}


# ─── GLM160: Customer-to-GL Account Linking (GSKCM2) ─────────────────────────
def list_customer_links(
    db: Session,
    company_code: str = "99",
    status: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = 2000,
    offset: int = 0,
) -> Dict[str, Any]:
    cmp_c = (company_code or "99").strip().upper()
    conds = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}
    if cmp_c and cmp_c != "ALL":
        conds.append("TRIM(COALESCE(t.\"CMPCM2\", '')) = :cmp")
        params["cmp"] = cmp_c
    if status and status.strip() and status.strip().upper() != "ALL":
        st = validate_status(status)
        conds.append("COALESCE(NULLIF(TRIM(t.\"STSCM2\"), ''), 'A') = :st")
        params["st"] = st
    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        conds.append(
            """(
                CAST(t."LVLCM2" AS TEXT) ILIKE :s
                OR TRIM(COALESCE(t."FCNCM2", '')) ILIKE :s
                OR TRIM(COALESCE(t."TCNCM2", '')) ILIKE :s
                OR TRIM(COALESCE(t."ACCCM2", '')) ILIKE :s
                OR TRIM(COALESCE(t."AADCM2", '')) ILIKE :s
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
        FROM iszdta."GSKCM2" t
        LEFT JOIN iszdta."GSKAC1" a1
            ON TRIM(COALESCE(t."CMPCM2", '')) = TRIM(COALESCE(a1."CMPAC1", ''))
           AND TRIM(COALESCE(t."ACCCM2", '')) = {a1_expr}
        LEFT JOIN iszdta."GSKAC1" a2
            ON TRIM(COALESCE(t."CMPCM2", '')) = TRIM(COALESCE(a2."CMPAC1", ''))
           AND TRIM(COALESCE(t."AADCM2", '')) = {a2_expr}
    """
    total = db.execute(text(f"SELECT COUNT(*) {join_sql} WHERE {where_sql}"), params).scalar() or 0
    next_level = _next_level_for_table(db, "GSKCM2", "CMPCM2", "LVLCM2", cmp_c)

    rows = db.execute(
        text(
            f"""
            SELECT
                COALESCE(NULLIF(TRIM(t."STSCM2"), ''), 'A') AS status,
                TRIM(COALESCE(t."CMPCM2", '')) AS company_code,
                t."LVLCM2" AS level,
                TRIM(COALESCE(t."FCNCM2", '')) AS from_code,
                TRIM(COALESCE(t."TCNCM2", '')) AS to_code,
                TRIM(COALESCE(t."ACCCM2", '')) AS acc1_code,
                TRIM(COALESCE(a1."TNMAC1", '')) AS acc1_tnm,
                TRIM(COALESCE(a1."ENMAC1", '')) AS acc1_enm,
                TRIM(COALESCE(t."AADCM2", '')) AS acc2_code,
                TRIM(COALESCE(a2."TNMAC1", '')) AS acc2_tnm,
                TRIM(COALESCE(a2."ENMAC1", '')) AS acc2_enm
            {join_sql}
            WHERE {where_sql}
            ORDER BY t."CMPCM2" ASC, t."LVLCM2" ASC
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
                "from_code": r["from_code"],
                "to_code": r["to_code"],
                "acc1_code": r["acc1_code"],
                "acc1_name": r["acc1_tnm"] or r["acc1_enm"] or "",
                "acc2_code": r["acc2_code"],
                "acc2_name": r["acc2_tnm"] or r["acc2_enm"] or "",
            }
        )
    return {"total": int(total), "next_level": next_level, "items": items}


def create_customer_link(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    cmp_c = validate_linking_company(db, payload.get("company_code"))
    lvl = validate_level(payload.get("level"))
    st = validate_status(payload.get("status"))
    f_code, t_code = validate_range_pair(
        payload.get("from_code"), payload.get("to_code"), 7, "รหัสลูกหนี้"
    )
    acc1, _ = validate_gl_account(db, cmp_c, payload.get("acc1_code"), "รหัสบัญชีลูกหนี้", True)
    acc2, _ = validate_gl_account(db, cmp_c, payload.get("acc2_code"), "รหัสบัญชีรับล่วงหน้า/ลดหนี้", True)

    if _key_exists_cmp_lvl(db, "GSKCM2", "CMPCM2", "LVLCM2", cmp_c, lvl):
        raise HTTPException(
            status_code=400,
            detail=f"ข้อมูลการเชื่อมบัญชีลูกหนี้ลำดับที่ {lvl} ของบริษัทรหัส {cmp_c} มีอยู่ในระบบแล้ว",
        )

    db.execute(
        text(
            """
            INSERT INTO iszdta."GSKCM2" (
                "STSCM2", "CMPCM2", "LVLCM2", "FCNCM2", "TCNCM2", "ACCCM2", "AADCM2", "DCRCM2"
            ) VALUES (
                :sts, :cmp, :lvl, :fcn, :tcn, :acc1, :acc2, ''
            )
            """
        ),
        {"sts": st, "cmp": cmp_c, "lvl": lvl, "fcn": f_code, "tcn": t_code, "acc1": acc1, "acc2": acc2},
    )
    db.commit()
    return {"status": "success", "message": "เพิ่มข้อมูลการเชื่อมบัญชีลูกหนี้เรียบร้อยแล้ว"}


def update_customer_link(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    cmp_c = validate_linking_company(db, payload.get("company_code"))
    lvl = validate_level(payload.get("level"))
    st = validate_status(payload.get("status"))
    f_code, t_code = validate_range_pair(
        payload.get("from_code"), payload.get("to_code"), 7, "รหัสลูกหนี้"
    )
    acc1, _ = validate_gl_account(db, cmp_c, payload.get("acc1_code"), "รหัสบัญชีลูกหนี้", True)
    acc2, _ = validate_gl_account(db, cmp_c, payload.get("acc2_code"), "รหัสบัญชีรับล่วงหน้า/ลดหนี้", True)

    if not _key_exists_cmp_lvl(db, "GSKCM2", "CMPCM2", "LVLCM2", cmp_c, lvl):
        raise HTTPException(
            status_code=404,
            detail=f"ไม่พบข้อมูลการเชื่อมบัญชีลูกหนี้ลำดับที่ {lvl} ของบริษัทรหัส {cmp_c}",
        )

    db.execute(
        text(
            """
            UPDATE iszdta."GSKCM2"
            SET "STSCM2" = :sts,
                "FCNCM2" = :fcn,
                "TCNCM2" = :tcn,
                "ACCCM2" = :acc1,
                "AADCM2" = :acc2
            WHERE TRIM(COALESCE("CMPCM2", '')) = :cmp
              AND "LVLCM2" = :lvl
            """
        ),
        {"sts": st, "cmp": cmp_c, "lvl": lvl, "fcn": f_code, "tcn": t_code, "acc1": acc1, "acc2": acc2},
    )
    db.commit()
    return {"status": "success", "message": "แก้ไขข้อมูลการเชื่อมบัญชีลูกหนี้เรียบร้อยแล้ว"}


# ─── GLM170: Vendor-to-GL Account Linking (GSKVM2) ───────────────────────────
def list_vendor_links(
    db: Session,
    company_code: str = "99",
    status: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = 2000,
    offset: int = 0,
) -> Dict[str, Any]:
    cmp_c = (company_code or "99").strip().upper()
    conds = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}
    if cmp_c and cmp_c != "ALL":
        conds.append("TRIM(COALESCE(t.\"CMPVM2\", '')) = :cmp")
        params["cmp"] = cmp_c
    if status and status.strip() and status.strip().upper() != "ALL":
        st = validate_status(status)
        conds.append("COALESCE(NULLIF(TRIM(t.\"STSVM2\"), ''), 'A') = :st")
        params["st"] = st
    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        conds.append(
            """(
                CAST(t."LVLVM2" AS TEXT) ILIKE :s
                OR TRIM(COALESCE(t."FVDVM2", '')) ILIKE :s
                OR TRIM(COALESCE(t."TVDVM2", '')) ILIKE :s
                OR TRIM(COALESCE(t."ACCVM2", '')) ILIKE :s
                OR TRIM(COALESCE(t."AADVM2", '')) ILIKE :s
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
        FROM iszdta."GSKVM2" t
        LEFT JOIN iszdta."GSKAC1" a1
            ON TRIM(COALESCE(t."CMPVM2", '')) = TRIM(COALESCE(a1."CMPAC1", ''))
           AND TRIM(COALESCE(t."ACCVM2", '')) = {a1_expr}
        LEFT JOIN iszdta."GSKAC1" a2
            ON TRIM(COALESCE(t."CMPVM2", '')) = TRIM(COALESCE(a2."CMPAC1", ''))
           AND TRIM(COALESCE(t."AADVM2", '')) = {a2_expr}
    """
    total = db.execute(text(f"SELECT COUNT(*) {join_sql} WHERE {where_sql}"), params).scalar() or 0
    next_level = _next_level_for_table(db, "GSKVM2", "CMPVM2", "LVLVM2", cmp_c)

    rows = db.execute(
        text(
            f"""
            SELECT
                COALESCE(NULLIF(TRIM(t."STSVM2"), ''), 'A') AS status,
                TRIM(COALESCE(t."CMPVM2", '')) AS company_code,
                t."LVLVM2" AS level,
                TRIM(COALESCE(t."FVDVM2", '')) AS from_code,
                TRIM(COALESCE(t."TVDVM2", '')) AS to_code,
                TRIM(COALESCE(t."ACCVM2", '')) AS acc1_code,
                TRIM(COALESCE(a1."TNMAC1", '')) AS acc1_tnm,
                TRIM(COALESCE(a1."ENMAC1", '')) AS acc1_enm,
                TRIM(COALESCE(t."AADVM2", '')) AS acc2_code,
                TRIM(COALESCE(a2."TNMAC1", '')) AS acc2_tnm,
                TRIM(COALESCE(a2."ENMAC1", '')) AS acc2_enm
            {join_sql}
            WHERE {where_sql}
            ORDER BY t."CMPVM2" ASC, t."LVLVM2" ASC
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
                "from_code": r["from_code"],
                "to_code": r["to_code"],
                "acc1_code": r["acc1_code"],
                "acc1_name": r["acc1_tnm"] or r["acc1_enm"] or "",
                "acc2_code": r["acc2_code"],
                "acc2_name": r["acc2_tnm"] or r["acc2_enm"] or "",
            }
        )
    return {"total": int(total), "next_level": next_level, "items": items}


def create_vendor_link(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    cmp_c = validate_linking_company(db, payload.get("company_code"))
    lvl = validate_level(payload.get("level"))
    st = validate_status(payload.get("status"))
    f_code, t_code = validate_range_pair(
        payload.get("from_code"), payload.get("to_code"), 5, "รหัสเจ้าหนี้"
    )
    acc1, _ = validate_gl_account(db, cmp_c, payload.get("acc1_code"), "รหัสบัญชีเจ้าหนี้", True)
    acc2, _ = validate_gl_account(db, cmp_c, payload.get("acc2_code"), "รหัสบัญชีจ่ายล่วงหน้า/ลดหนี้", True)

    if _key_exists_cmp_lvl(db, "GSKVM2", "CMPVM2", "LVLVM2", cmp_c, lvl):
        raise HTTPException(
            status_code=400,
            detail=f"ข้อมูลการเชื่อมบัญชีเจ้าหนี้ลำดับที่ {lvl} ของบริษัทรหัส {cmp_c} มีอยู่ในระบบแล้ว",
        )

    db.execute(
        text(
            """
            INSERT INTO iszdta."GSKVM2" (
                "STSVM2", "CMPVM2", "LVLVM2", "FVDVM2", "TVDVM2", "ACCVM2", "AADVM2", "DCRVM2"
            ) VALUES (
                :sts, :cmp, :lvl, :fvd, :tvd, :acc1, :acc2, ''
            )
            """
        ),
        {"sts": st, "cmp": cmp_c, "lvl": lvl, "fvd": f_code, "tvd": t_code, "acc1": acc1, "acc2": acc2},
    )
    db.commit()
    return {"status": "success", "message": "เพิ่มข้อมูลการเชื่อมบัญชีเจ้าหนี้เรียบร้อยแล้ว"}


def update_vendor_link(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    cmp_c = validate_linking_company(db, payload.get("company_code"))
    lvl = validate_level(payload.get("level"))
    st = validate_status(payload.get("status"))
    f_code, t_code = validate_range_pair(
        payload.get("from_code"), payload.get("to_code"), 5, "รหัสเจ้าหนี้"
    )
    acc1, _ = validate_gl_account(db, cmp_c, payload.get("acc1_code"), "รหัสบัญชีเจ้าหนี้", True)
    acc2, _ = validate_gl_account(db, cmp_c, payload.get("acc2_code"), "รหัสบัญชีจ่ายล่วงหน้า/ลดหนี้", True)

    if not _key_exists_cmp_lvl(db, "GSKVM2", "CMPVM2", "LVLVM2", cmp_c, lvl):
        raise HTTPException(
            status_code=404,
            detail=f"ไม่พบข้อมูลการเชื่อมบัญชีเจ้าหนี้ลำดับที่ {lvl} ของบริษัทรหัส {cmp_c}",
        )

    db.execute(
        text(
            """
            UPDATE iszdta."GSKVM2"
            SET "STSVM2" = :sts,
                "FVDVM2" = :fvd,
                "TVDVM2" = :tvd,
                "ACCVM2" = :acc1,
                "AADVM2" = :acc2
            WHERE TRIM(COALESCE("CMPVM2", '')) = :cmp
              AND "LVLVM2" = :lvl
            """
        ),
        {"sts": st, "cmp": cmp_c, "lvl": lvl, "fvd": f_code, "tvd": t_code, "acc1": acc1, "acc2": acc2},
    )
    db.commit()
    return {"status": "success", "message": "แก้ไขข้อมูลการเชื่อมบัญชีเจ้าหนี้เรียบร้อยแล้ว"}


# ─── GLM180: Purchase Item-to-GL Account Linking (GSKPM3) ────────────────────
def list_purchase_links(
    db: Session,
    company_code: str = "99",
    status: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = 5000,
    offset: int = 0,
) -> Dict[str, Any]:
    cmp_c = (company_code or "99").strip().upper()
    conds = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}
    if cmp_c and cmp_c != "ALL":
        conds.append("TRIM(COALESCE(t.\"CMPPM3\", '')) = :cmp")
        params["cmp"] = cmp_c
    if status and status.strip() and status.strip().upper() != "ALL":
        st = validate_status(status)
        conds.append("COALESCE(NULLIF(TRIM(t.\"STSPM3\"), ''), 'A') = :st")
        params["st"] = st
    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        conds.append(
            """(
                CAST(t."LVLPM3" AS TEXT) ILIKE :s
                OR TRIM(COALESCE(t."FVNPM3", '')) ILIKE :s
                OR TRIM(COALESCE(t."TVNPM3", '')) ILIKE :s
                OR TRIM(COALESCE(t."FTNPM3", '')) ILIKE :s
                OR TRIM(COALESCE(t."TTNPM3", '')) ILIKE :s
                OR TRIM(COALESCE(t."ACCPM3", '')) ILIKE :s
                OR TRIM(COALESCE(a1."TNMAC1", '')) ILIKE :s
                OR TRIM(COALESCE(a1."ENMAC1", '')) ILIKE :s
            )"""
        )

    where_sql = " AND ".join(conds)
    a1_expr = _acc_join_expr("a1")
    join_sql = f"""
        FROM iszdta."GSKPM3" t
        LEFT JOIN iszdta."GSKAC1" a1
            ON TRIM(COALESCE(t."CMPPM3", '')) = TRIM(COALESCE(a1."CMPAC1", ''))
           AND TRIM(COALESCE(t."ACCPM3", '')) = {a1_expr}
    """
    total = db.execute(text(f"SELECT COUNT(*) {join_sql} WHERE {where_sql}"), params).scalar() or 0
    next_level = _next_level_for_table(db, "GSKPM3", "CMPPM3", "LVLPM3", cmp_c)

    rows = db.execute(
        text(
            f"""
            SELECT
                COALESCE(NULLIF(TRIM(t."STSPM3"), ''), 'A') AS status,
                TRIM(COALESCE(t."CMPPM3", '')) AS company_code,
                t."LVLPM3" AS level,
                TRIM(COALESCE(t."FVNPM3", '')) AS from_partner,
                TRIM(COALESCE(t."TVNPM3", '')) AS to_partner,
                TRIM(COALESCE(t."FTNPM3", '')) AS from_item,
                TRIM(COALESCE(t."TTNPM3", '')) AS to_item,
                TRIM(COALESCE(t."ACCPM3", '')) AS acc1_code,
                TRIM(COALESCE(a1."TNMAC1", '')) AS acc1_tnm,
                TRIM(COALESCE(a1."ENMAC1", '')) AS acc1_enm
            {join_sql}
            WHERE {where_sql}
            ORDER BY t."CMPPM3" ASC, t."LVLPM3" ASC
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
                "from_partner": r["from_partner"],
                "to_partner": r["to_partner"],
                "from_item": r["from_item"],
                "to_item": r["to_item"],
                "acc1_code": r["acc1_code"],
                "acc1_name": r["acc1_tnm"] or r["acc1_enm"] or "",
            }
        )
    return {"total": int(total), "next_level": next_level, "items": items}


def create_purchase_link(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    cmp_c = validate_linking_company(db, payload.get("company_code"))
    lvl = validate_level(payload.get("level"))
    st = validate_status(payload.get("status"))
    f_vnd, t_vnd = validate_range_pair(
        payload.get("from_partner"), payload.get("to_partner"), 5, "รหัสเจ้าหนี้"
    )
    f_itm, t_itm = validate_range_pair(
        payload.get("from_item"), payload.get("to_item"), 20, "รหัสสินค้า"
    )
    acc1, _ = validate_gl_account(db, cmp_c, payload.get("acc1_code"), "รหัสบัญชีจัดซื้อ", True)

    if _key_exists_cmp_lvl(db, "GSKPM3", "CMPPM3", "LVLPM3", cmp_c, lvl):
        raise HTTPException(
            status_code=400,
            detail=f"ข้อมูลการเชื่อมสินค้าจัดซื้อลำดับที่ {lvl} ของบริษัทรหัส {cmp_c} มีอยู่ในระบบแล้ว",
        )

    db.execute(
        text(
            """
            INSERT INTO iszdta."GSKPM3" (
                "STSPM3", "CMPPM3", "LVLPM3", "FVNPM3", "TVNPM3",
                "FTNPM3", "TTNPM3", "ACCPM3", "ACNPM3"
            ) VALUES (
                :sts, :cmp, :lvl, :fvn, :tvn, :ftn, :ttn, :acc1, :acc1
            )
            """
        ),
        {
            "sts": st,
            "cmp": cmp_c,
            "lvl": lvl,
            "fvn": f_vnd,
            "tvn": t_vnd,
            "ftn": f_itm,
            "ttn": t_itm,
            "acc1": acc1,
        },
    )
    db.commit()
    return {"status": "success", "message": "เพิ่มข้อมูลการเชื่อมสินค้าจัดซื้อกับบัญชีเรียบร้อยแล้ว"}


def update_purchase_link(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    cmp_c = validate_linking_company(db, payload.get("company_code"))
    lvl = validate_level(payload.get("level"))
    st = validate_status(payload.get("status"))
    f_vnd, t_vnd = validate_range_pair(
        payload.get("from_partner"), payload.get("to_partner"), 5, "รหัสเจ้าหนี้"
    )
    f_itm, t_itm = validate_range_pair(
        payload.get("from_item"), payload.get("to_item"), 20, "รหัสสินค้า"
    )
    acc1, _ = validate_gl_account(db, cmp_c, payload.get("acc1_code"), "รหัสบัญชีจัดซื้อ", True)

    if not _key_exists_cmp_lvl(db, "GSKPM3", "CMPPM3", "LVLPM3", cmp_c, lvl):
        raise HTTPException(
            status_code=404,
            detail=f"ไม่พบข้อมูลการเชื่อมสินค้าจัดซื้อลำดับที่ {lvl} ของบริษัทรหัส {cmp_c}",
        )

    db.execute(
        text(
            """
            UPDATE iszdta."GSKPM3"
            SET "STSPM3" = :sts,
                "FVNPM3" = :fvn,
                "TVNPM3" = :tvn,
                "FTNPM3" = :ftn,
                "TTNPM3" = :ttn,
                "ACCPM3" = :acc1,
                "ACNPM3" = :acc1
            WHERE TRIM(COALESCE("CMPPM3", '')) = :cmp
              AND "LVLPM3" = :lvl
            """
        ),
        {
            "sts": st,
            "cmp": cmp_c,
            "lvl": lvl,
            "fvn": f_vnd,
            "tvn": t_vnd,
            "ftn": f_itm,
            "ttn": t_itm,
            "acc1": acc1,
        },
    )
    db.commit()
    return {"status": "success", "message": "แก้ไขข้อมูลการเชื่อมสินค้าจัดซื้อกับบัญชีเรียบร้อยแล้ว"}


# ─── GLM181 & GLM161: Sales / Kickback Item-to-GL Account Linking ─────────────
def _list_cust_item_links(
    db: Session,
    table_name: str,
    suffix: str,
    company_code: str = "99",
    status: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = 2000,
    offset: int = 0,
) -> Dict[str, Any]:
    cmp_c = (company_code or "99").strip().upper()
    conds = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}
    if cmp_c and cmp_c != "ALL":
        conds.append(f'TRIM(COALESCE(t."CMP{suffix}", \'\')) = :cmp')
        params["cmp"] = cmp_c
    if status and status.strip() and status.strip().upper() != "ALL":
        st = validate_status(status)
        conds.append(f'COALESCE(NULLIF(TRIM(t."STS{suffix}"), \'\'), \'A\') = :st')
        params["st"] = st
    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        conds.append(
            f"""(
                CAST(t."LVL{suffix}" AS TEXT) ILIKE :s
                OR TRIM(COALESCE(t."FVN{suffix}", '')) ILIKE :s
                OR TRIM(COALESCE(t."TVN{suffix}", '')) ILIKE :s
                OR TRIM(COALESCE(t."FTN{suffix}", '')) ILIKE :s
                OR TRIM(COALESCE(t."TTN{suffix}", '')) ILIKE :s
                OR TRIM(COALESCE(t."ACC{suffix}", '')) ILIKE :s
                OR TRIM(COALESCE(t."ACN{suffix}", '')) ILIKE :s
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
        FROM iszdta."{table_name}" t
        LEFT JOIN iszdta."GSKAC1" a1
            ON TRIM(COALESCE(t."CMP{suffix}", '')) = TRIM(COALESCE(a1."CMPAC1", ''))
           AND TRIM(COALESCE(t."ACC{suffix}", '')) = {a1_expr}
        LEFT JOIN iszdta."GSKAC1" a2
            ON TRIM(COALESCE(t."CMP{suffix}", '')) = TRIM(COALESCE(a2."CMPAC1", ''))
           AND TRIM(COALESCE(t."ACN{suffix}", '')) != ''
           AND TRIM(COALESCE(t."ACN{suffix}", '')) = {a2_expr}
    """
    total = db.execute(text(f"SELECT COUNT(*) {join_sql} WHERE {where_sql}"), params).scalar() or 0
    next_level = _next_level_for_table(db, table_name, f"CMP{suffix}", f"LVL{suffix}", cmp_c)

    rows = db.execute(
        text(
            f"""
            SELECT
                COALESCE(NULLIF(TRIM(t."STS{suffix}"), ''), 'A') AS status,
                TRIM(COALESCE(t."CMP{suffix}", '')) AS company_code,
                t."LVL{suffix}" AS level,
                TRIM(COALESCE(t."FVN{suffix}", '')) AS from_partner,
                TRIM(COALESCE(t."TVN{suffix}", '')) AS to_partner,
                TRIM(COALESCE(t."FTN{suffix}", '')) AS from_item,
                TRIM(COALESCE(t."TTN{suffix}", '')) AS to_item,
                TRIM(COALESCE(t."ACC{suffix}", '')) AS acc1_code,
                TRIM(COALESCE(a1."TNMAC1", '')) AS acc1_tnm,
                TRIM(COALESCE(a1."ENMAC1", '')) AS acc1_enm,
                TRIM(COALESCE(t."ACN{suffix}", '')) AS acc2_code,
                TRIM(COALESCE(a2."TNMAC1", '')) AS acc2_tnm,
                TRIM(COALESCE(a2."ENMAC1", '')) AS acc2_enm
            {join_sql}
            WHERE {where_sql}
            ORDER BY t."CMP{suffix}" ASC, t."LVL{suffix}" ASC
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
                "from_partner": r["from_partner"],
                "to_partner": r["to_partner"],
                "from_item": r["from_item"],
                "to_item": r["to_item"],
                "acc1_code": r["acc1_code"],
                "acc1_name": r["acc1_tnm"] or r["acc1_enm"] or "",
                "acc2_code": r["acc2_code"],
                "acc2_name": r["acc2_tnm"] or r["acc2_enm"] or "",
            }
        )
    return {"total": int(total), "next_level": next_level, "items": items}


def _save_cust_item_link(
    db: Session,
    table_name: str,
    suffix: str,
    label_th: str,
    payload: Dict[str, Any],
    is_update: bool,
) -> Dict[str, Any]:
    cmp_c = validate_linking_company(db, payload.get("company_code"))
    lvl = validate_level(payload.get("level"))
    st = validate_status(payload.get("status"))
    f_cus, t_cus = validate_range_pair(
        payload.get("from_partner"), payload.get("to_partner"), 7, "รหัสลูกหนี้"
    )
    f_itm, t_itm = validate_range_pair(
        payload.get("from_item"), payload.get("to_item"), 20, "รหัสสินค้า"
    )
    acc1, _ = validate_gl_account(db, cmp_c, payload.get("acc1_code"), "รหัสบัญชีหลัก", True)
    acc2, _ = validate_gl_account(db, cmp_c, payload.get("acc2_code"), "รหัสบัญชีรอง", False)

    exists = _key_exists_cmp_lvl(db, table_name, f"CMP{suffix}", f"LVL{suffix}", cmp_c, lvl)
    if not is_update and exists:
        raise HTTPException(
            status_code=400,
            detail=f"ข้อมูล{label_th}ลำดับที่ {lvl} ของบริษัทรหัส {cmp_c} มีอยู่ในระบบแล้ว",
        )
    if is_update and not exists:
        raise HTTPException(
            status_code=404,
            detail=f"ไม่พบข้อมูล{label_th}ลำดับที่ {lvl} ของบริษัทรหัส {cmp_c}",
        )

    sql_params = {
        "sts": st,
        "cmp": cmp_c,
        "lvl": lvl,
        "fvn": f_cus,
        "tvn": t_cus,
        "ftn": f_itm,
        "ttn": t_itm,
        "acc1": acc1,
        "acc2": acc2 or None,
    }
    if not is_update:
        db.execute(
            text(
                f"""
                INSERT INTO iszdta."{table_name}" (
                    "STS{suffix}", "CMP{suffix}", "LVL{suffix}", "FVN{suffix}", "TVN{suffix}",
                    "FTN{suffix}", "TTN{suffix}", "ACC{suffix}", "ACN{suffix}"
                ) VALUES (
                    :sts, :cmp, :lvl, :fvn, :tvn, :ftn, :ttn, :acc1, :acc2
                )
                """
            ),
            sql_params,
        )
    else:
        db.execute(
            text(
                f"""
                UPDATE iszdta."{table_name}"
                SET "STS{suffix}" = :sts,
                    "FVN{suffix}" = :fvn,
                    "TVN{suffix}" = :tvn,
                    "FTN{suffix}" = :ftn,
                    "TTN{suffix}" = :ttn,
                    "ACC{suffix}" = :acc1,
                    "ACN{suffix}" = :acc2
                WHERE TRIM(COALESCE("CMP{suffix}", '')) = :cmp
                  AND "LVL{suffix}" = :lvl
                """
            ),
            sql_params,
        )
    db.commit()
    action_lbl = "แก้ไข" if is_update else "เพิ่ม"
    return {"status": "success", "message": f"{action_lbl}ข้อมูล{label_th}เรียบร้อยแล้ว"}


def list_sales_links(
    db: Session,
    company_code: str = "99",
    status: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = 2000,
    offset: int = 0,
) -> Dict[str, Any]:
    return _list_cust_item_links(db, "GSKPM5", "PM5", company_code, status, search, limit, offset)


def create_sales_link(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    return _save_cust_item_link(db, "GSKPM5", "PM5", "การเชื่อมสินค้าขายกับบัญชี", payload, False)


def update_sales_link(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    return _save_cust_item_link(db, "GSKPM5", "PM5", "การเชื่อมสินค้าขายกับบัญชี", payload, True)


def list_kickback_links(
    db: Session,
    company_code: str = "99",
    status: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = 2000,
    offset: int = 0,
) -> Dict[str, Any]:
    return _list_cust_item_links(db, "GSKCM3", "CM3", company_code, status, search, limit, offset)


def create_kickback_link(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    return _save_cust_item_link(db, "GSKCM3", "CM3", "การเชื่อมรหัสลูกหนี้/เงินจ่ายคืน", payload, False)


def update_kickback_link(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    return _save_cust_item_link(db, "GSKCM3", "CM3", "การเชื่อมรหัสลูกหนี้/เงินจ่ายคืน", payload, True)
