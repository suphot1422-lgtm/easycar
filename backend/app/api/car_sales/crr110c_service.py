"""
CARSRC Customer Master Reports Service (CRR110C, CRR120C, CRR130C)
- CRR110C: รายงานรายละเอียดประวัติลูกค้า (BIKMAS + BIKECI + BIKCDE)
- CRR120C: รายงานรายละเอียดประวัติผู้ค้ำประกัน (BIKMS1 + BIKEC1/BIKECI + BIKCDE)
- CRR130C: รายงานสถานะลูกค้า แยกตามประเภท (BIKMAS + BIKECI + BIKCDE, L1 Break by STAMAS)
"""
from typing import Any, Dict, List, Optional
from sqlalchemy import text
from sqlalchemy.orm import Session


SEX_MAP = {"M": "ชาย", "F": "หญิง"}
MARITAL_MAP = {"S": "โสด", "M": "สมรส", "D": "หย่าร้าง", "W": "หม้าย"}


def _s(val: Any) -> str:
    return str(val).strip() if val is not None else ""


def _f(val: Any) -> float:
    try:
        return float(val) if val is not None else 0.0
    except (TypeError, ValueError):
        return 0.0


def _parse_cust_no(raw: Optional[str]) -> Optional[int]:
    """Parse customer/guarantor code input like '35000', '035000', or '1-035000' -> integer."""
    if not raw:
        return None
    cleaned = raw.strip()
    if "-" in cleaned:
        cleaned = cleaned.split("-")[-1].strip()
    digits = "".join(ch for ch in cleaned if ch.isdigit())
    if not digits:
        return None
    try:
        return int(digits)
    except ValueError:
        return None


def _format_birth_date(val: Any) -> str:
    if val is None:
        return ""
    try:
        n = int(val)
    except (TypeError, ValueError):
        return ""
    if n <= 0:
        return ""
    s = f"{n:08d}"
    yyyy, mm, dd = s[0:4], s[4:6], s[6:8]
    if mm == "00" and dd == "00":
        return f"พ.ศ. {yyyy}"
    return f"{dd}/{mm}/{yyyy}"


def _format_cust_code(ety: str, epn: Any) -> str:
    try:
        num = int(epn) if epn is not None else 0
    except (TypeError, ValueError):
        num = 0
    prefix = ety.strip() or "1"
    return f"{prefix}-{num:06d}"


def get_customer_report_options(db: Session) -> Dict[str, Any]:
    """Load BIKCDE lookups for Company (CM), Branch (BN), and Customer Status Type (ST)."""
    cmp_rows = db.execute(
        text("""
            SELECT TRIM("CNOCDE") AS code, TRIM(COALESCE("TNMCDE", '')) AS name
            FROM iszdta."BIKCDE"
            WHERE TRIM("FMTCDE") = '1' AND TRIM("CIDCDE") = 'CM'
            ORDER BY TRIM("CNOCDE")
        """)
    ).fetchall()

    brn_rows = db.execute(
        text("""
            SELECT TRIM("CNOCDE") AS full_code, TRIM(COALESCE("TNMCDE", '')) AS name
            FROM iszdta."BIKCDE"
            WHERE TRIM("FMTCDE") = '1' AND TRIM("CIDCDE") = 'BN'
            ORDER BY TRIM("CNOCDE")
        """)
    ).fetchall()

    st_rows = db.execute(
        text("""
            SELECT TRIM("CNOCDE") AS code, TRIM(COALESCE("TNMCDE", '')) AS name
            FROM iszdta."BIKCDE"
            WHERE TRIM("FMTCDE") = '1' AND TRIM("CIDCDE") = 'ST'
            ORDER BY TRIM("CNOCDE")
        """)
    ).fetchall()

    branches = []
    for r in brn_rows:
        fc = _s(r[0])
        if len(fc) >= 4:
            branches.append({"company_code": fc[:2], "code": fc[2:4], "name": _s(r[1])})
        elif fc:
            branches.append({"company_code": "", "code": fc, "name": _s(r[1])})

    return {
        "companies": [{"code": _s(r[0]), "name": _s(r[1])} for r in cmp_rows],
        "branches": branches,
        "status_types": [{"code": _s(r[0]), "name": _s(r[1])} for r in st_rows],
    }


def _load_code_map(db: Session, cid: str) -> Dict[str, str]:
    rows = db.execute(
        text("""
            SELECT TRIM("CNOCDE"), TRIM(COALESCE("TNMCDE", ''))
            FROM iszdta."BIKCDE"
            WHERE TRIM("FMTCDE") = '1' AND TRIM("CIDCDE") = :cid
        """),
        {"cid": cid},
    ).fetchall()
    return {_s(r[0]): _s(r[1]) for r in rows}


def _query_master_report(
    db: Session,
    *,
    mode: str,
    company_code: Optional[str] = "99",
    branch_code: Optional[str] = None,
    cust_from: Optional[str] = None,
    cust_to: Optional[str] = None,
    status_type: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = 2000,
) -> Dict[str, Any]:
    """
    Shared engine for CRR110C (customer), CRR120C (guarantor), CRR130C (customer by status).
    Follows exact AS/400 filtering and print fields from CRR110.src, CRR120.src, CRR130.src.
    """
    is_guarantor = mode == "CRR120C"
    tbl = "BIKMS1" if is_guarantor else "BIKMAS"
    sfx = "MS1" if is_guarantor else "MAS"

    cmp_map = _load_code_map(db, "CM")
    brn_map = _load_code_map(db, "BN")
    pre_map = _load_code_map(db, "PE")
    cr_map = _load_code_map(db, "CR")
    st_map = _load_code_map(db, "ST")

    where_clauses: List[str] = []
    params: Dict[str, Any] = {"limit": limit}

    eff_cmp = _s(company_code)
    if eff_cmp and eff_cmp.upper() != "ALL":
        where_clauses.append(f'TRIM(COALESCE(m."CMP{sfx}", \'\')) = :cmp')
        params["cmp"] = eff_cmp

    eff_brn = _s(branch_code)
    if eff_brn and eff_brn.upper() != "ALL":
        where_clauses.append(f'TRIM(COALESCE(m."DIV{sfx}", \'\')) = :brn')
        params["brn"] = eff_brn

    n_from = _parse_cust_no(cust_from)
    if n_from is not None:
        where_clauses.append(f'COALESCE(m."EPN{sfx}", 0) >= :n_from')
        params["n_from"] = n_from

    n_to = _parse_cust_no(cust_to)
    if n_to is not None:
        where_clauses.append(f'COALESCE(m."EPN{sfx}", 0) <= :n_to')
        params["n_to"] = n_to

    if mode == "CRR130C":
        eff_st = _s(status_type)
        if eff_st and eff_st.upper() != "ALL":
            if eff_st == "__EMPTY__":
                where_clauses.append('TRIM(COALESCE(m."STAMAS", \'\')) = \'\'')
            else:
                where_clauses.append('TRIM(COALESCE(m."STAMAS", \'\')) = :st')
                params["st"] = eff_st

    if is_guarantor:
        card_joins = """
            LEFT JOIN iszdta."BIKEC1" c1_1
              ON TRIM(COALESCE(c1_1."CMPEC1", '')) = TRIM(COALESCE(m."CMPMS1", ''))
             AND TRIM(COALESCE(c1_1."DIVEC1", '')) = TRIM(COALESCE(m."DIVMS1", ''))
             AND TRIM(COALESCE(c1_1."ETYEC1", '')) = TRIM(COALESCE(m."ETYMS1", ''))
             AND COALESCE(c1_1."EPNEC1", 0) = COALESCE(m."EPNMS1", 0)
             AND TRIM(COALESCE(c1_1."CDCEC1", '')) = '001'
            LEFT JOIN iszdta."BIKEC1" c1_2
              ON TRIM(COALESCE(c1_2."CMPEC1", '')) = TRIM(COALESCE(m."CMPMS1", ''))
             AND TRIM(COALESCE(c1_2."DIVEC1", '')) = TRIM(COALESCE(m."DIVMS1", ''))
             AND TRIM(COALESCE(c1_2."ETYEC1", '')) = TRIM(COALESCE(m."ETYMS1", ''))
             AND COALESCE(c1_2."EPNEC1", 0) = COALESCE(m."EPNMS1", 0)
             AND TRIM(COALESCE(c1_2."CDCEC1", '')) = '002'
            LEFT JOIN iszdta."BIKECI" e1
              ON TRIM(COALESCE(e1."CMPECI", '')) = TRIM(COALESCE(m."CMPMS1", ''))
             AND TRIM(COALESCE(e1."DIVECI", '')) = TRIM(COALESCE(m."DIVMS1", ''))
             AND TRIM(COALESCE(e1."ETYECI", '')) = TRIM(COALESCE(m."ETYMS1", ''))
             AND COALESCE(e1."EPNECI", 0) = COALESCE(m."EPNMS1", 0)
             AND TRIM(COALESCE(e1."CDCECI", '')) = '001'
             AND NOT EXISTS (
                 SELECT 1 FROM iszdta."BIKMAS" cx
                 WHERE TRIM(COALESCE(cx."CMPMAS", '')) = TRIM(COALESCE(m."CMPMS1", ''))
                   AND TRIM(COALESCE(cx."DIVMAS", '')) = TRIM(COALESCE(m."DIVMS1", ''))
                   AND TRIM(COALESCE(cx."ETYMAS", '')) = TRIM(COALESCE(m."ETYMS1", ''))
                   AND COALESCE(cx."EPNMAS", 0) = COALESCE(m."EPNMS1", 0)
             )
            LEFT JOIN iszdta."BIKECI" e2
              ON TRIM(COALESCE(e2."CMPECI", '')) = TRIM(COALESCE(m."CMPMS1", ''))
             AND TRIM(COALESCE(e2."DIVECI", '')) = TRIM(COALESCE(m."DIVMS1", ''))
             AND TRIM(COALESCE(e2."ETYECI", '')) = TRIM(COALESCE(m."ETYMS1", ''))
             AND COALESCE(e2."EPNECI", 0) = COALESCE(m."EPNMS1", 0)
             AND TRIM(COALESCE(e2."CDCECI", '')) = '002'
             AND NOT EXISTS (
                 SELECT 1 FROM iszdta."BIKMAS" cx
                 WHERE TRIM(COALESCE(cx."CMPMAS", '')) = TRIM(COALESCE(m."CMPMS1", ''))
                   AND TRIM(COALESCE(cx."DIVMAS", '')) = TRIM(COALESCE(m."DIVMS1", ''))
                   AND TRIM(COALESCE(cx."ETYMAS", '')) = TRIM(COALESCE(m."ETYMS1", ''))
                   AND COALESCE(cx."EPNMAS", 0) = COALESCE(m."EPNMS1", 0)
             )
        """
        id_cols = """
            COALESCE(NULLIF(TRIM(COALESCE(c1_1."CDNEC1", '')), ''), TRIM(COALESCE(e1."CDNECI", ''))) AS id_no_1,
            COALESCE(NULLIF(TRIM(COALESCE(c1_2."CDNEC1", '')), ''), TRIM(COALESCE(e2."CDNECI", ''))) AS id_no_2
        """
    else:
        card_joins = """
            LEFT JOIN iszdta."BIKECI" e1
              ON TRIM(COALESCE(e1."CMPECI", '')) = TRIM(COALESCE(m."CMPMAS", ''))
             AND TRIM(COALESCE(e1."DIVECI", '')) = TRIM(COALESCE(m."DIVMAS", ''))
             AND TRIM(COALESCE(e1."ETYECI", '')) = TRIM(COALESCE(m."ETYMAS", ''))
             AND COALESCE(e1."EPNECI", 0) = COALESCE(m."EPNMAS", 0)
             AND TRIM(COALESCE(e1."CDCECI", '')) = '001'
            LEFT JOIN iszdta."BIKECI" e2
              ON TRIM(COALESCE(e2."CMPECI", '')) = TRIM(COALESCE(m."CMPMAS", ''))
             AND TRIM(COALESCE(e2."DIVECI", '')) = TRIM(COALESCE(m."DIVMAS", ''))
             AND TRIM(COALESCE(e2."ETYECI", '')) = TRIM(COALESCE(m."ETYMAS", ''))
             AND COALESCE(e2."EPNECI", 0) = COALESCE(m."EPNMAS", 0)
             AND TRIM(COALESCE(e2."CDCECI", '')) = '002'
        """
        id_cols = """
            TRIM(COALESCE(e1."CDNECI", '')) AS id_no_1,
            TRIM(COALESCE(e2."CDNECI", '')) AS id_no_2
        """

    status_col = "'' AS sta_code" if is_guarantor else 'TRIM(COALESCE(m."STAMAS", \'\')) AS sta_code'
    where_sql = ("WHERE " + " AND ".join(where_clauses)) if where_clauses else ""

    if mode == "CRR130C":
        order_sql = f'ORDER BY TRIM(COALESCE(m."CMP{sfx}", \'\')), TRIM(COALESCE(m."DIV{sfx}", \'\')), TRIM(COALESCE(m."STAMAS", \'\')), TRIM(COALESCE(m."ETY{sfx}", \'\')), COALESCE(m."EPN{sfx}", 0)'
    else:
        order_sql = f'ORDER BY TRIM(COALESCE(m."CMP{sfx}", \'\')), TRIM(COALESCE(m."DIV{sfx}", \'\')), TRIM(COALESCE(m."ETY{sfx}", \'\')), COALESCE(m."EPN{sfx}", 0)'

    sql = f"""
        SELECT
            TRIM(COALESCE(m."CMP{sfx}", '')) AS cmp_code,
            TRIM(COALESCE(m."DIV{sfx}", '')) AS div_code,
            TRIM(COALESCE(m."ETY{sfx}", '')) AS ety_code,
            COALESCE(m."EPN{sfx}", 0) AS epn_no,
            TRIM(COALESCE(m."PRE{sfx}", '')) AS pre_code,
            TRIM(COALESCE(m."FNM{sfx}", '')) AS first_name,
            TRIM(COALESCE(m."LNM{sfx}", '')) AS last_name,
            TRIM(COALESCE(m."SEX{sfx}", '')) AS sex_code,
            TRIM(COALESCE(m."SSM{sfx}", '')) AS marital_code,
            m."BRN{sfx}" AS birth_raw,
            TRIM(COALESCE(m."AD1{sfx}", '')) AS address_1,
            TRIM(COALESCE(m."AD2{sfx}", '')) AS address_2,
            TRIM(COALESCE(m."ZIP{sfx}", '')) AS zip_code,
            TRIM(COALESCE(m."PHN{sfx}", '')) AS phone,
            COALESCE(m."SAL{sfx}", 0) AS salary,
            COALESCE(m."OTH{sfx}", 0) AS other_income,
            COALESCE(m."EXP{sfx}", 0) AS expense,
            TRIM(COALESCE(m."CPW{sfx}", '')) AS couple_work,
            COALESCE(m."CIN{sfx}", 0) AS couple_income,
            COALESCE(NULLIF(TRIM(m."STS{sfx}"), ''), 'A') AS record_status,
            {status_col},
            {id_cols}
        FROM iszdta."{tbl}" m
        {card_joins}
        {where_sql}
        {order_sql}
        LIMIT :limit
    """

    rows = db.execute(text(sql), params).mappings().all()

    card1_name = cr_map.get("001", "บัตรประจำตัวประชาชน")
    card2_name = cr_map.get("002", "บัตรประจำตัวผู้เสียภาษี")
    q_lower = _s(search).lower()

    items: List[Dict[str, Any]] = []
    status_summary: Dict[str, Dict[str, Any]] = {}

    for r in rows:
        cmp_c = _s(r["cmp_code"])
        div_c = _s(r["div_code"])
        ety_c = _s(r["ety_code"])
        epn_n = int(r["epn_no"] or 0)
        cust_code = _format_cust_code(ety_c, epn_n)
        pre_name = pre_map.get(_s(r["pre_code"]), "")
        full_name = " ".join(p for p in [pre_name, _s(r["first_name"]), _s(r["last_name"])] if p)
        id_no_1 = _s(r["id_no_1"])
        id_no_2 = _s(r["id_no_2"])
        sta_c = _s(r["sta_code"])
        sta_name = st_map.get(sta_c, "ไม่ระบุสถานะ" if not sta_c else sta_c)

        item = {
            "company_code": cmp_c,
            "company_name": cmp_map.get(cmp_c, ""),
            "branch_code": div_c,
            "branch_name": brn_map.get(f"{cmp_c}{div_c}", ""),
            "customer_code": cust_code,
            "customer_no": epn_n,
            "customer_name": full_name,
            "sex_code": _s(r["sex_code"]),
            "sex_label": SEX_MAP.get(_s(r["sex_code"]), _s(r["sex_code"]) or "-"),
            "marital_code": _s(r["marital_code"]),
            "marital_label": MARITAL_MAP.get(_s(r["marital_code"]), _s(r["marital_code"]) or "-"),
            "birth_date": _format_birth_date(r["birth_raw"]),
            "address_1": _s(r["address_1"]),
            "address_2": _s(r["address_2"]),
            "zip_code": _s(r["zip_code"]),
            "phone": _s(r["phone"]),
            "salary": _f(r["salary"]),
            "other_income": _f(r["other_income"]),
            "expense": _f(r["expense"]),
            "couple_work": _s(r["couple_work"]),
            "couple_work_label": "ทำงาน" if _s(r["couple_work"]) == "Y" else ("ไม่ทำงาน" if _s(r["couple_work"]) == "N" else "-"),
            "couple_income": _f(r["couple_income"]),
            "id_card_1_name": card1_name if id_no_1 else "",
            "id_card_1_no": id_no_1,
            "id_card_2_name": card2_name if id_no_2 else "",
            "id_card_2_no": id_no_2,
            "record_status": "I" if _s(r["record_status"]).upper() == "I" else "A",
            "status_type_code": sta_c,
            "status_type_name": sta_name,
        }

        if q_lower:
            haystack = " ".join([
                item["customer_code"], str(epn_n), item["customer_name"],
                item["address_1"], item["address_2"], item["phone"],
                item["id_card_1_no"], item["id_card_2_no"], item["status_type_name"],
            ]).lower()
            if q_lower not in haystack:
                continue

        items.append(item)

        if mode == "CRR130C":
            sk = sta_c or "__EMPTY__"
            if sk not in status_summary:
                status_summary[sk] = {"code": sta_c, "name": sta_name, "count": 0}
            status_summary[sk]["count"] += 1

    return {
        "total": len(items),
        "items": items,
        "summary": {
            "total_records": len(items),
            "total_salary": round(sum(x["salary"] for x in items), 2),
            "total_other_income": round(sum(x["other_income"] for x in items), 2),
            "total_expense": round(sum(x["expense"] for x in items), 2),
            "total_couple_income": round(sum(x["couple_income"] for x in items), 2),
            "status_groups": list(status_summary.values()) if mode == "CRR130C" else [],
        },
    }


def list_crr110_customers(db: Session, **kwargs) -> Dict[str, Any]:
    return _query_master_report(db, mode="CRR110C", **kwargs)


def list_crr120_guarantors(db: Session, **kwargs) -> Dict[str, Any]:
    return _query_master_report(db, mode="CRR120C", **kwargs)


def list_crr130_customer_status(db: Session, **kwargs) -> Dict[str, Any]:
    return _query_master_report(db, mode="CRR130C", **kwargs)
