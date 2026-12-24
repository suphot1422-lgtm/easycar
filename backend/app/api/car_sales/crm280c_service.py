"""
CRM280C Service — บันทึก/แก้ไข รับเงินอื่นๆ (AS/400 CRM280 & CRM281 Blueprint)
Tables: iszdta."BIKRT4" (176/171), "BIKNB1" (421), "GSKGT1", "GSKGMM", "BIKYM1" (99909/602),
        "BIKCDE", "BIKCM1", "BIKMAS", "BIKAM3", "BIKOM5", "BIKPM1"
"""
from datetime import datetime
from typing import Any, Dict, List, Optional
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session


BRANCH_CASH_BANK_MAP = {
    "99": "SBH",
    "00": "SUR",
    "01": "SB1",
    "02": "SB2",
    "03": "SB3",
    "04": "SB4",
    "05": "SB5",
    "06": "SB6",
    "07": "SB7",
    "08": "SB8",
    "09": "SK9",
}

PAY_CATEGORY_TYPE_MAP = {
    "1": "27",  # รับเงินอื่นๆ ทั่วไป
    "2": "26",  # รับเงินค่าจอง / อ้างใบสั่งจอง
    "3": "28",  # รับเงินจากลูกค้า / พนักงาน
}

PAYMENT_METHOD_LABELS = {
    "1": "สด",
    "2": "โอน",
    "3": "เช็ค",
    "4": "บัตรเครดิต",
}

SERVICE_TYPE_DEFAULTS = {
    "1": "ค่าล้างรถ",
    "2": "ค่าแคมเปญ",
    "3": "ค่าจดทะเบียน",
}


def parse_date_to_yymmdd(date_str: Optional[str]) -> int:
    if not date_str:
        now = datetime.now()
        return int(f"{now.year % 100:02d}{now.month:02d}{now.day:02d}")
    s = str(date_str).strip()
    if s.isdigit() and len(s) == 6:
        return int(s)
    if "/" in s:
        parts = s.split("/")
        if len(parts) == 3:
            d, m, y = int(parts[0]), int(parts[1]), int(parts[2])
            if y >= 2400:
                y -= 543
            return (y % 100) * 10000 + m * 100 + d
    if "-" in s:
        parts = s.split("-")
        if len(parts) == 3:
            y, m, d = int(parts[0]), int(parts[1]), int(parts[2])
            if y >= 2400:
                y -= 543
            return (y % 100) * 10000 + m * 100 + d
    raise HTTPException(status_code=400, detail="รูปแบบวันที่ไม่ถูกต้อง")


def format_yymmdd(num: Optional[int]) -> str:
    if not num:
        return ""
    s = str(int(num)).zfill(6)
    return f"{s[4:6]}/{s[2:4]}/{s[0:2]}"


def ddmmyy_to_yymmdd(num: int) -> int:
    s = str(int(num)).zfill(6)
    return int(f"{s[4:6]}{s[2:4]}{s[0:2]}")


def _ym1_doc_no(year_2d: int, doc_no: int) -> str:
    return f"{int(year_2d):02d}/421-{int(doc_no):06d}"


def _safe_gl_int(val: Any) -> int:
    if val is None:
        return 0
    s = str(val).strip()
    if not s:
        return 0
    try:
        return int(float(s))
    except (ValueError, TypeError):
        digits = "".join(ch for ch in s if ch.isdigit())
        return int(digits) if digits else 0


def _resolve_credit_gl_account(
    db: Session, cmp_c: str, cust_type: str, cust_code: str, explicit_acc: str = ""
) -> str:
    if cust_code == "2994499":
        return "923240"
    if cust_code == "2995599":
        return "931300"
    exp = (explicit_acc or "").strip()
    if exp:
        ok = db.execute(text("""
            SELECT 1 FROM iszdta."GSKAC1"
            WHERE TRIM("CMPAC1") = :cmp
              AND CONCAT(TRIM("AGPAC1"), TRIM("ASGAC1"), TRIM("ATPAC1"), TRIM("ARNAC1")) = :acc
            LIMIT 1
        """), {"cmp": cmp_c, "acc": exp}).fetchone()
        if not ok:
            raise HTTPException(status_code=400, detail=f"ไม่พบรหัสบัญชีเครดิต '{exp}' ในผังบัญชีบริษัท {cmp_c}")
        return exp
    if cust_type == "2" and cust_code:
        row = db.execute(text("""
            SELECT TRIM("ACCCM2") AS acc FROM iszdta."GSKCM2"
            WHERE TRIM("CMPCM2") = :cmp AND ("STSCM2" IS NULL OR TRIM("STSCM2") IN ('', 'A'))
              AND :cno >= TRIM("FCNCM2") AND :cno <= TRIM("TCNCM2")
            ORDER BY "LVLCM2" ASC LIMIT 1
        """), {"cmp": cmp_c, "cno": cust_code}).mappings().fetchone()
        if row and row["acc"]:
            return row["acc"]
    raise HTTPException(
        status_code=400,
        detail="ไม่พบผังบัญชีเครดิตสำหรับรายการนี้ กรุณาระบุรหัสบัญชีเครดิตหรือตั้งค่าผังบัญชี",
    )


def _get_dc421_abb(db: Session) -> str:
    row = db.execute(text("""
        SELECT TRIM(COALESCE("ABBCDE", '')) FROM iszdta."BIKCDE"
        WHERE TRIM("FMTCDE") = '1' AND TRIM("CIDCDE") = 'DC' AND TRIM("CNOCDE") = '421'
        LIMIT 1
    """)).fetchone()
    return (row[0] or "")[:3] if row else ""


def get_lookups(db: Session, company_code: str = "99") -> Dict[str, Any]:
    companies = db.execute(text("""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name
        FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'CM' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") <> ''
          AND ("STSCDE" IS NULL OR TRIM("STSCDE") <> 'I')
        ORDER BY TRIM("CNOCDE")
    """)).mappings().all()

    branches = db.execute(text("""
        SELECT SUBSTRING(TRIM("CNOCDE"), 1, 2) AS company_code,
               SUBSTRING(TRIM("CNOCDE"), 3, 2) AS code,
               TRIM("TNMCDE") AS name
        FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'BN' AND "CNOCDE" IS NOT NULL AND LENGTH(TRIM("CNOCDE")) >= 4
          AND ("STSCDE" IS NULL OR TRIM("STSCDE") <> 'I')
        ORDER BY TRIM("CNOCDE")
    """)).mappings().all()

    banks = db.execute(text("""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name,
               COALESCE("VA1CDE", 0) AS gl_account_raw
        FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'BK' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") <> ''
          AND ("STSCDE" IS NULL OR TRIM("STSCDE") <> 'I')
        ORDER BY TRIM("CNOCDE")
    """)).mappings().all()

    lock_row = db.execute(text("""
        SELECT COALESCE("VA1CDE", 0) AS lock_dmy
        FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'DA' AND TRIM("CNOCDE") = '421'
        LIMIT 1
    """)).mappings().fetchone()
    lock_date = ""
    if lock_row and int(lock_row["lock_dmy"] or 0) > 0:
        lock_date = format_yymmdd(ddmmyy_to_yymmdd(int(lock_row["lock_dmy"])))

    return {
        "companies": [dict(r) for r in companies],
        "branches": [dict(r) for r in branches],
        "banks": [
            {"code": r["code"], "name": r["name"], "gl_account": _safe_gl_int(r["gl_account_raw"])}
            for r in banks
        ],
        "lock_date": lock_date,
    }


def lookup_employees(
    db: Session, company_code: str, branch_code: str, search: str = "", limit: int = 30
) -> List[Dict[str, Any]]:
    q = f"%{search.strip()}%"
    rows = db.execute(text("""
        SELECT TRIM(m."ETYMAS") || LPAD(CAST(m."EPNMAS" AS TEXT), 6, '0') AS code,
               TRIM(COALESCE(p."TNMCDE", '')) || TRIM(COALESCE(m."FNMMAS", '')) || ' ' || TRIM(COALESCE(m."LNMMAS", '')) AS name,
               TRIM(COALESCE(m."AD1MAS", '')) AS address1,
               TRIM(COALESCE(m."AD2MAS", '')) AS address2,
               TRIM(COALESCE(m."DIVMAS", '')) AS branch_code
        FROM iszdta."BIKMAS" m
        LEFT JOIN iszdta."BIKCDE" p ON p."CIDCDE" = 'PE' AND TRIM(p."CNOCDE") = TRIM(m."PREMAS")
        WHERE (m."STSMAS" IS NULL OR TRIM(m."STSMAS") <> 'I')
          AND (:brn = '' OR TRIM(m."DIVMAS") = :brn)
          AND (:s = '%%' OR (TRIM(m."ETYMAS") || LPAD(CAST(m."EPNMAS" AS TEXT), 6, '0')) ILIKE :s
               OR m."FNMMAS" ILIKE :s OR m."LNMMAS" ILIKE :s)
        ORDER BY m."ETYMAS", m."EPNMAS"
        LIMIT :limit
    """), {"brn": branch_code.strip(), "s": q, "limit": limit}).mappings().all()
    return [dict(r) for r in rows]


def lookup_customers(
    db: Session, search: str = "", category: str = "ALL", limit: int = 30
) -> List[Dict[str, Any]]:
    q = f"%{search.strip()}%"
    cat_cond = ""
    if category in ("1", "2"):
        cat_cond = "AND LEFT(TRIM(c.\"CNOCM1\"), 1) = :cat"
    rows = db.execute(text(f"""
        SELECT TRIM(c."CNOCM1") AS code,
               TRIM(COALESCE(c."TNMCM1", '')) AS name,
               TRIM(COALESCE(c."TA1CM1", '')) AS address1,
               TRIM(COALESCE(c."TA2CM1", '')) AS address2,
               COALESCE(a."CRLAM3", 0) AS credit_days
        FROM iszdta."BIKCM1" c
        LEFT JOIN iszdta."BIKAM3" a ON TRIM(a."CNOAM3") = TRIM(c."CNOCM1") AND TRIM(a."ACCAM3") = '0000'
        WHERE (c."STSCM1" IS NULL OR TRIM(c."STSCM1") <> 'I')
          {cat_cond}
          AND (:s = '%%' OR TRIM(c."CNOCM1") ILIKE :s OR c."TNMCM1" ILIKE :s)
        ORDER BY TRIM(c."CNOCM1")
        LIMIT :limit
    """), {"cat": category, "s": q, "limit": limit}).mappings().all()
    return [dict(r) for r in rows]


def lookup_booking_orders(
    db: Session, company_code: str = "99", branch_code: str = "00", search: str = "", limit: int = 30
) -> List[Dict[str, Any]]:
    q = f"%{search.strip()}%"
    rows = db.execute(text("""
        SELECT o."YAROM5" AS order_year,
               o."ORDOM5" AS order_no,
               o."ODTOM5" AS order_date_raw,
               TRIM(o."CNOOM5") AS customer_code,
               COALESCE(
                   NULLIF(TRIM(c."TNMCM1"), ''),
                   NULLIF(TRIM(CONCAT(COALESCE(p."TNMCDE", ''), m."FNMMAS", ' ', m."LNMMAS")), ''),
                   TRIM(o."CNOOM5")
               ) AS customer_name,
               TRIM(COALESCE(c."TA1CM1", m."AD1MAS", '')) AS customer_address,
               TRIM(COALESCE(o."STYOM5", '')) AS chassis_no,
               TRIM(COALESCE(o."SEROM5", o."STYOM5", '')) AS frame_no,
               TRIM(COALESCE(o."PRDOM5", '')) AS model_code,
               TRIM(COALESCE(pm."TN1PM1", '')) AS model_name
        FROM iszdta."BIKOM5" o
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(o."CNOOM5") = TRIM(c."CNOCM1")
        LEFT JOIN iszdta."BIKMAS" m ON TRIM(o."CNOOM5") = TRIM(m."ETYMAS") || LPAD(CAST(m."EPNMAS" AS TEXT), 6, '0')
        LEFT JOIN iszdta."BIKCDE" p ON p."CIDCDE" = 'PE' AND TRIM(p."CNOCDE") = TRIM(m."PREMAS")
        LEFT JOIN iszdta."BIKPM1" pm ON TRIM(o."PRDOM5") = TRIM(pm."ITNPM1")
        WHERE o."DCDOM5" = '102' AND o."SEQOM5" = 0
          AND (o."STSOM5" IS NULL OR TRIM(o."STSOM5") <> 'I')
          AND (:brn = '' OR TRIM(o."BRNOM5") = :brn)
          AND (:s = '%%' OR CAST(o."ORDOM5" AS TEXT) ILIKE :s OR o."CNOOM5" ILIKE :s
               OR o."STYOM5" ILIKE :s OR c."TNMCM1" ILIKE :s)
        ORDER BY o."YAROM5" DESC, o."ORDOM5" DESC
        LIMIT :limit
    """), {"brn": branch_code.strip(), "s": q, "limit": limit}).mappings().all()

    result = []
    for r in rows:
        d = dict(r)
        d["order_date"] = format_yymmdd(d.get("order_date_raw"))
        result.append(d)
    return result


def get_next_doc_no(db: Session, company_code: str, branch_code: str, receipt_date: Optional[str]) -> int:
    rec_date_num = parse_date_to_yymmdd(receipt_date)
    s = str(rec_date_num).zfill(6)
    year_2d = int(s[:2])
    month = int(s[2:4])
    if month < 1 or month > 12:
        raise HTTPException(status_code=400, detail="เดือนในวันที่เอกสารไม่ถูกต้อง")

    col_name = f"N{month:02d}NB1"
    row = db.execute(text(f"""
        SELECT "{col_name}" AS cur_no
        FROM iszdta."BIKNB1"
        WHERE "CMPNB1" = :cmp AND "BRNNB1" = :brn AND "DCDNB1" = '421' AND "YARNB1" = :yar
        LIMIT 1
    """), {"cmp": company_code, "brn": branch_code, "yar": year_2d}).mappings().fetchone()

    if row and row["cur_no"] is not None:
        return int(row["cur_no"]) + 1
    return month * 10000 + 1


def _allocate_doc_no(db: Session, company_code: str, branch_code: str, year_2d: int, month: int) -> int:
    col_name = f"N{month:02d}NB1"
    row = db.execute(text(f"""
        SELECT "{col_name}" AS cur_no
        FROM iszdta."BIKNB1"
        WHERE "CMPNB1" = :cmp AND "BRNNB1" = :brn AND "DCDNB1" = '421' AND "YARNB1" = :yar
        FOR UPDATE
    """), {"cmp": company_code, "brn": branch_code, "yar": year_2d}).mappings().fetchone()

    if row:
        new_no = int(row["cur_no"] or (month * 10000)) + 1
        db.execute(text(f"""
            UPDATE iszdta."BIKNB1"
            SET "{col_name}" = :new_no
            WHERE "CMPNB1" = :cmp AND "BRNNB1" = :brn AND "DCDNB1" = '421' AND "YARNB1" = :yar
        """), {"new_no": new_no, "cmp": company_code, "brn": branch_code, "yar": year_2d})
        return new_no

    new_no = month * 10000 + 1
    cols = ", ".join([f'"N{m:02d}NB1"' for m in range(1, 13)])
    vals = ", ".join([str(new_no if m == month else m * 10000) for m in range(1, 13)])
    db.execute(text(f"""
        INSERT INTO iszdta."BIKNB1" ("STSNB1", "CMPNB1", "BRNNB1", "DCDNB1", "YARNB1", {cols})
        VALUES ('A', :cmp, :brn, '421', :yar, {vals})
    """), {"cmp": company_code, "brn": branch_code, "yar": year_2d})
    return new_no


def list_other_receipts(
    db: Session,
    company_code: Optional[str] = None,
    branch_code: Optional[str] = None,
    from_date: Optional[str] = None,
    to_date: Optional[str] = None,
    payment_type: str = "ALL",
    status: str = "ALL",
    action_filter: str = "ALL",
    search: Optional[str] = None,
    page: int = 1,
    limit: int = 10,
) -> Dict[str, Any]:
    offset = (page - 1) * limit
    conditions = ['r."DCDRT4" = \'176\'']
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if company_code and company_code != "ALL":
        conditions.append('TRIM(r."CMPRT4") = :cmp')
        params["cmp"] = company_code.strip()

    if branch_code and branch_code != "ALL":
        conditions.append('TRIM(r."BRNRT4") = :brn')
        params["brn"] = branch_code.strip()

    if status and status.upper() == "A":
        conditions.append('(r."STSRT4" IS NULL OR TRIM(r."STSRT4") NOT IN (\'C\', \'I\', \'X\'))')
    elif status and status.upper() == "C":
        conditions.append('TRIM(r."STSRT4") IN (\'C\', \'I\', \'X\')')

    if payment_type and payment_type.upper() != "ALL":
        conditions.append('TRIM(r."NTYRT4") = :ptype')
        params["ptype"] = payment_type.strip()

    if from_date:
        conditions.append('r."IDTRT4" >= :from_date')
        params["from_date"] = parse_date_to_yymmdd(from_date)

    if to_date:
        conditions.append('r."IDTRT4" <= :to_date')
        params["to_date"] = parse_date_to_yymmdd(to_date)

    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        conditions.append("""
            (CAST(r."DNORT4" AS TEXT) ILIKE :s
             OR r."CNORT4" ILIKE :s
             OR r."REFRT4" ILIKE :s
             OR r."NARRT4" ILIKE :s
             OR r."NOTRT4" ILIKE :s
             OR CAST(r."RDNRT4" AS TEXT) ILIKE :s
             OR c."TNMCM1" ILIKE :s
             OR o."SEROM5" ILIKE :s
             OR b."TNMCDE" ILIKE :s)
        """)

    ym1_join = """
        LEFT JOIN iszdta."BIKYM1" y ON y."VNOYM1" = '99909' AND y."DCDYM1" = '602'
            AND y."CMPYM1" = r."CMPRT4" AND y."BRNYM1" = r."BRNRT4"
            AND TRIM(y."DNOYM1") = LPAD(CAST(r."YARRT4" AS TEXT), 2, '0') || '/421-' || LPAD(CAST(r."DNORT4" AS TEXT), 6, '0')
    """
    editable_expr = """
        ((r."STSRT4" IS NULL OR TRIM(r."STSRT4") NOT IN ('C', 'I', 'X'))
         AND (y."DNOYM1" IS NULL OR (COALESCE(y."AVBYM1", 0) = COALESCE(y."AMTYM1", 0)
              AND COALESCE(y."BALYM1", 0) = COALESCE(y."AMTYM1", 0))))
    """
    if action_filter == "EDITABLE":
        conditions.append(editable_expr)
    elif action_filter == "VIEW_ONLY":
        conditions.append(f"NOT ({editable_expr})")

    where_clause = " AND ".join(conditions)

    joins = f"""
        FROM iszdta."BIKRT4" r
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(r."CNORT4") = TRIM(c."CNOCM1")
        LEFT JOIN iszdta."BIKMAS" m ON TRIM(r."CNORT4") = TRIM(m."ETYMAS") || LPAD(CAST(m."EPNMAS" AS TEXT), 6, '0')
        LEFT JOIN iszdta."BIKCDE" p ON p."CIDCDE" = 'PE' AND TRIM(p."CNOCDE") = TRIM(m."PREMAS")
        LEFT JOIN iszdta."BIKOM5" o ON o."ORDOM5" = r."RDNRT4" AND o."SEQOM5" = 0
            AND TRIM(o."CMPOM5") = TRIM(r."CMPRT4") AND TRIM(o."BRNOM5") = TRIM(r."BRNRT4")
            AND TRIM(o."DCDOM5") = '102'
        LEFT JOIN iszdta."BIKPM1" pm ON TRIM(o."PRDOM5") = TRIM(pm."ITNPM1")
        LEFT JOIN iszdta."BIKCDE" b ON b."CIDCDE" = 'BK' AND TRIM(b."CNOCDE") = TRIM(r."BAKRT4")
        {ym1_join}
    """

    stats = db.execute(text(f"""
        SELECT COUNT(*) AS total_count,
               COUNT(*) FILTER (WHERE r."STSRT4" IS NULL OR TRIM(r."STSRT4") NOT IN ('C', 'I', 'X')) AS active_count,
               COUNT(*) FILTER (WHERE TRIM(r."STSRT4") IN ('C', 'I', 'X')) AS cancelled_count,
               COALESCE(SUM(r."AMTRT4") FILTER (WHERE r."STSRT4" IS NULL OR TRIM(r."STSRT4") NOT IN ('C', 'I', 'X')), 0) AS total_amount
        {joins}
        WHERE {where_clause}
    """), params).mappings().fetchone()

    rows = db.execute(text(f"""
        SELECT r."DNORT4" AS doc_no,
               r."YARRT4" AS doc_year,
               r."IDTRT4" AS receipt_date_raw,
               TRIM(r."CMPRT4") AS company_code,
               TRIM(r."BRNRT4") AS branch_code,
               TRIM(r."CNORT4") AS customer_code,
               COALESCE(
                   NULLIF(TRIM(c."TNMCM1"), ''),
                   NULLIF(TRIM(CONCAT(COALESCE(p."TNMCDE", ''), m."FNMMAS", ' ', m."LNMMAS")), ''),
                   NULLIF(TRIM(r."REFRT4"), ''),
                   TRIM(r."CNORT4")
               ) AS customer_name,
               r."RDNRT4" AS booking_order_no,
               TRIM(COALESCE(r."RDCRT4", '')) AS order_year_code,
               TRIM(COALESCE(o."SEROM5", '')) AS chassis_no,
               TRIM(COALESCE(o."PRDOM5", '')) AS model_code,
               TRIM(COALESCE(pm."TN1PM1", '')) AS model_name,
               COALESCE(r."AMTRT4", 0) AS amount,
               COALESCE(TRIM(r."NTYRT4"), '1') AS payment_type,
               TRIM(COALESCE(r."BAKRT4", '')) AS bank_code,
               TRIM(COALESCE(b."TNMCDE", '')) AS bank_name,
               TRIM(COALESCE(r."NOTRT4", '')) AS cheque_no,
               r."DDTRT4" AS cheque_date_raw,
               COALESCE(NULLIF(TRIM(r."PINRT4"), ''), 'L') AS clearing_type,
               COALESCE(NULLIF(TRIM(r."TCFRT4"), ''), '1') AS pay_category,
               TRIM(COALESCE(r."NARRT4", '')) AS narration,
               CASE WHEN TRIM(r."STSRT4") IN ('C', 'I', 'X') THEN 'C' ELSE 'A' END AS status,
               ({editable_expr}) AS is_editable
        {joins}
        WHERE {where_clause}
        ORDER BY r."IDTRT4" DESC, r."DNORT4" DESC
        LIMIT :limit OFFSET :offset
    """), params).mappings().all()

    total_count = int(stats["total_count"] or 0) if stats else 0
    items = []
    for r in rows:
        pt = r["payment_type"] or "1"
        st = r["status"]
        editable = bool(r["is_editable"])
        items.append({
            "doc_no": int(r["doc_no"]),
            "doc_year": int(r["doc_year"] or 0),
            "receipt_date": format_yymmdd(r["receipt_date_raw"]),
            "receipt_date_raw": int(r["receipt_date_raw"] or 0),
            "company_code": r["company_code"] or "99",
            "branch_code": r["branch_code"] or "00",
            "customer_code": r["customer_code"] or "",
            "customer_name": r["customer_name"] or "",
            "booking_order_no": int(r["booking_order_no"]) if r["booking_order_no"] else None,
            "order_year_code": r["order_year_code"] or "",
            "chassis_no": r["chassis_no"] or "",
            "model_code": r["model_code"] or "",
            "model_name": r["model_name"] or "",
            "amount": float(r["amount"] or 0),
            "payment_type": pt,
            "payment_type_name": PAYMENT_METHOD_LABELS.get(pt, "อื่นๆ"),
            "bank_code": r["bank_code"] or "",
            "bank_name": r["bank_name"] or "",
            "cheque_no": r["cheque_no"] or "",
            "cheque_date": format_yymmdd(r["cheque_date_raw"]),
            "clearing_type": r["clearing_type"] or "L",
            "clearing_type_name": "ในเขต" if (r["clearing_type"] or "L") == "L" else "นอกเขต",
            "pay_category": r["pay_category"] or "1",
            "narration": r["narration"] or "",
            "status": st,
            "status_name": "ยกเลิก" if st == "C" else "ปกติ",
            "is_editable": editable,
            "is_cancellable": editable,
        })

    return {
        "items": items,
        "total_count": total_count,
        "active_count": int(stats["active_count"] or 0) if stats else 0,
        "cancelled_count": int(stats["cancelled_count"] or 0) if stats else 0,
        "total_amount": float(stats["total_amount"] or 0) if stats else 0.0,
        "page": page,
        "limit": limit,
        "total_pages": (total_count + limit - 1) // limit if total_count > 0 else 1,
    }


def _is_ym1_locked(db: Session, year_2d: int, company_code: str, branch_code: str, doc_no: int) -> bool:
    dno_ym1 = _ym1_doc_no(year_2d, doc_no)
    row = db.execute(text("""
        SELECT COALESCE("AMTYM1", 0) AS amt, COALESCE("BALYM1", 0) AS bal, COALESCE("AVBYM1", 0) AS avb
        FROM iszdta."BIKYM1"
        WHERE "VNOYM1" = '99909' AND "DCDYM1" = '602'
          AND "CMPYM1" = :cmp AND "BRNYM1" = :brn AND TRIM("DNOYM1") = :dno
        LIMIT 1
    """), {"cmp": company_code, "brn": branch_code, "dno": dno_ym1}).mappings().fetchone()
    if not row:
        return False
    return float(row["avb"]) != float(row["amt"]) or float(row["bal"]) != float(row["amt"])


def get_other_receipt_detail(
    db: Session, doc_no: int, year_2d: Optional[int] = None,
    company_code: Optional[str] = None, branch_code: Optional[str] = None
) -> Dict[str, Any]:
    conds = ['r."DCDRT4" = \'176\'', 'r."DNORT4" = :doc_no']
    params: Dict[str, Any] = {"doc_no": doc_no}
    if year_2d is not None:
        conds.append('r."YARRT4" = :yar')
        params["yar"] = year_2d
    if company_code:
        conds.append('TRIM(r."CMPRT4") = :cmp')
        params["cmp"] = company_code.strip()
    if branch_code:
        conds.append('TRIM(r."BRNRT4") = :brn')
        params["brn"] = branch_code.strip()

    r = db.execute(text(f"""
        SELECT r."DNORT4" AS doc_no,
               r."YARRT4" AS doc_year,
               r."IDTRT4" AS receipt_date_raw,
               TRIM(r."CMPRT4") AS company_code,
               TRIM(r."BRNRT4") AS branch_code,
               TRIM(COALESCE(brn."TNMCDE", '')) AS branch_name,
               TRIM(COALESCE(cmp."TNMCDE", '')) AS company_name,
               TRIM(r."CNORT4") AS customer_code,
               COALESCE(
                   NULLIF(TRIM(c."TNMCM1"), ''),
                   NULLIF(TRIM(CONCAT(COALESCE(p."TNMCDE", ''), m."FNMMAS", ' ', m."LNMMAS")), ''),
                   NULLIF(TRIM(r."REFRT4"), ''),
                   TRIM(r."CNORT4")
               ) AS customer_name,
               COALESCE(TRIM(c."TA1CM1"), TRIM(m."AD1MAS"), '') AS customer_address1,
               COALESCE(TRIM(c."TA2CM1"), TRIM(m."AD2MAS"), '') AS customer_address2,
               r."RDNRT4" AS booking_order_no,
               TRIM(COALESCE(r."RDCRT4", '')) AS order_year_code,
               TRIM(COALESCE(o."SEROM5", '')) AS chassis_no,
               TRIM(COALESCE(o."STYOM5", '')) AS engine_no,
               TRIM(COALESCE(o."PRDOM5", '')) AS model_code,
               TRIM(COALESCE(pm."TN1PM1", '')) AS model_name,
               TRIM(COALESCE(col."TNMCDE", '')) AS color_name,
               COALESCE(r."AMTRT4", 0) AS amount,
               COALESCE(TRIM(r."NTYRT4"), '1') AS payment_type,
               TRIM(COALESCE(r."BAKRT4", '')) AS bank_code,
               TRIM(COALESCE(b."TNMCDE", '')) AS bank_name,
               TRIM(COALESCE(r."NOTRT4", '')) AS cheque_no,
               r."DDTRT4" AS cheque_date_raw,
               COALESCE(NULLIF(TRIM(r."PINRT4"), ''), 'L') AS clearing_type,
               COALESCE(NULLIF(TRIM(r."TCFRT4"), ''), '1') AS pay_category,
               TRIM(COALESCE(r."NARRT4", '')) AS narration,
               CASE WHEN TRIM(r."STSRT4") IN ('C', 'I', 'X') THEN 'C' ELSE 'A' END AS status
        FROM iszdta."BIKRT4" r
        LEFT JOIN iszdta."BIKCDE" cmp ON cmp."CIDCDE" = 'CM' AND TRIM(cmp."CNOCDE") = TRIM(r."CMPRT4")
        LEFT JOIN iszdta."BIKCDE" brn ON brn."CIDCDE" = 'BN' AND TRIM(brn."CNOCDE") = TRIM(r."CMPRT4") || TRIM(r."BRNRT4")
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(r."CNORT4") = TRIM(c."CNOCM1")
        LEFT JOIN iszdta."BIKMAS" m ON TRIM(r."CNORT4") = TRIM(m."ETYMAS") || LPAD(CAST(m."EPNMAS" AS TEXT), 6, '0')
        LEFT JOIN iszdta."BIKCDE" p ON p."CIDCDE" = 'PE' AND TRIM(p."CNOCDE") = TRIM(m."PREMAS")
        LEFT JOIN iszdta."BIKOM5" o ON o."ORDOM5" = r."RDNRT4" AND o."SEQOM5" = 0
            AND TRIM(o."CMPOM5") = TRIM(r."CMPRT4") AND TRIM(o."BRNOM5") = TRIM(r."BRNRT4")
            AND TRIM(o."DCDOM5") = '102'
        LEFT JOIN iszdta."BIKPM1" pm ON TRIM(o."PRDOM5") = TRIM(pm."ITNPM1")
        LEFT JOIN iszdta."BIKCDE" col ON col."CIDCDE" = 'IC' AND TRIM(col."CNOCDE") = TRIM(o."COLOM5")
        LEFT JOIN iszdta."BIKCDE" b ON b."CIDCDE" = 'BK' AND TRIM(b."CNOCDE") = TRIM(r."BAKRT4")
        WHERE {" AND ".join(conds)}
        ORDER BY r."YARRT4" DESC
        LIMIT 1
    """), params).mappings().fetchone()

    if not r:
        raise HTTPException(status_code=404, detail=f"ไม่พบข้อมูลใบรับเงินอื่นๆ เลขที่ {doc_no}")

    yar = int(r["doc_year"] or 0)
    cmp_c = r["company_code"] or "99"
    brn_c = r["branch_code"] or "00"
    st = r["status"]
    locked = _is_ym1_locked(db, yar, cmp_c, brn_c, doc_no)
    editable = (st == "A") and (not locked)

    gl_rows = db.execute(text("""
        SELECT g."SEQGT1" AS seq,
               TRIM(g."PFXGT1") || '-' || TRIM(g."AGPGT1") || TRIM(g."ASGGT1") || TRIM(g."ATPGT1") || TRIM(g."ARNGT1") AS account_code,
               TRIM(COALESCE(g."DCRGT1", 'D')) AS dcr,
               COALESCE(g."AMTGT1", 0) AS amount,
               TRIM(COALESCE(g."NARGT1", '')) AS narration,
               TRIM(COALESCE(g."CHQGT1", '')) AS cheque_no
        FROM iszdta."GSKGT1" g
        WHERE g."YARGT1" = :yar AND g."CMPGT1" = :cmp AND g."BRNGT1" = :brn
          AND g."DCDGT1" = '421' AND g."DNOGT1" = :dno
        ORDER BY g."SEQGT1"
    """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": doc_no}).mappings().all()

    pt = r["payment_type"] or "1"
    return {
        "doc_no": int(r["doc_no"]),
        "doc_year": yar,
        "receipt_date": format_yymmdd(r["receipt_date_raw"]),
        "receipt_date_raw": int(r["receipt_date_raw"] or 0),
        "company_code": cmp_c,
        "company_name": r["company_name"] or "",
        "branch_code": brn_c,
        "branch_name": r["branch_name"] or "",
        "customer_code": r["customer_code"] or "",
        "customer_name": r["customer_name"] or "",
        "customer_address1": r["customer_address1"] or "",
        "customer_address2": r["customer_address2"] or "",
        "booking_order_no": int(r["booking_order_no"]) if r["booking_order_no"] else None,
        "order_year_code": r["order_year_code"] or "",
        "chassis_no": r["chassis_no"] or "",
        "engine_no": r["engine_no"] or "",
        "model_code": r["model_code"] or "",
        "model_name": r["model_name"] or "",
        "color_name": r["color_name"] or "",
        "amount": float(r["amount"] or 0),
        "payment_type": pt,
        "payment_type_name": PAYMENT_METHOD_LABELS.get(pt, "อื่นๆ"),
        "bank_code": r["bank_code"] or "",
        "bank_name": r["bank_name"] or "",
        "cheque_no": r["cheque_no"] or "",
        "cheque_date": format_yymmdd(r["cheque_date_raw"]),
        "clearing_type": r["clearing_type"] or "L",
        "clearing_type_name": "ในเขต" if (r["clearing_type"] or "L") == "L" else "นอกเขต",
        "pay_category": r["pay_category"] or "1",
        "narration": r["narration"] or "",
        "status": st,
        "status_name": "ยกเลิก" if st == "C" else "ปกติ",
        "is_editable": editable,
        "is_cancellable": editable,
        "is_locked_ym1": locked,
        "gl_entries": [dict(g) for g in gl_rows],
    }


def _validate_and_prepare(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    cmp_c = (payload.get("company_code") or "99").strip()
    brn_c = (payload.get("branch_code") or "00").strip()
    rec_date_num = parse_date_to_yymmdd(payload.get("receipt_date"))
    s_date = str(rec_date_num).zfill(6)
    year_2d = int(s_date[:2])
    month = int(s_date[2:4])
    if month < 1 or month > 12:
        raise HTTPException(status_code=400, detail="วันที่รับเงินไม่ถูกต้อง")

    lock_row = db.execute(text("""
        SELECT COALESCE("VA1CDE", 0) AS lock_dmy
        FROM iszdta."BIKCDE" WHERE "CIDCDE" = 'DA' AND TRIM("CNOCDE") = '421' LIMIT 1
    """)).mappings().fetchone()
    if lock_row and int(lock_row["lock_dmy"] or 0) > 0:
        lock_yymmdd = ddmmyy_to_yymmdd(int(lock_row["lock_dmy"]))
        if rec_date_num < lock_yymmdd:
            raise HTTPException(
                status_code=400,
                detail=f"วันที่รับเงินต้องไม่น้อยกว่าวันที่ปิดงวดระบบ ({format_yymmdd(lock_yymmdd)})",
            )

    pay_cat = (payload.get("pay_category") or "1").strip()
    if pay_cat not in ("1", "2", "3"):
        pay_cat = "1"

    cust_code = (payload.get("customer_code") or "").strip()
    if pay_cat == "1" and not cust_code:
        cust_code = "2994499"
    elif pay_cat == "2" and not cust_code:
        cust_code = "2995599"
    if not cust_code:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสผู้จ่าย / ลูกค้า")

    cust_name = (payload.get("customer_name") or "").strip()
    if not cust_name:
        raise HTTPException(status_code=400, detail="กรุณาระบุชื่อผู้จ่าย / ลูกค้า")

    amount = float(payload.get("amount") or 0)
    if amount <= 0:
        raise HTTPException(status_code=400, detail="จำนวนเงินต้องมากกว่า 0")

    pt = (payload.get("payment_type") or "1").strip()
    if pt not in ("1", "2", "3", "4"):
        raise HTTPException(status_code=400, detail="วิธีการรับเงินไม่ถูกต้อง")

    bank_code = (payload.get("bank_code") or "").strip()
    cheque_no = (payload.get("cheque_no") or "").strip()
    cheque_date_str = (payload.get("cheque_date") or "").strip()
    clearing_type = (payload.get("clearing_type") or "").strip()

    if pt == "1":
        if not bank_code:
            bank_code = BRANCH_CASH_BANK_MAP.get(brn_c, "SUR")
        cheque_no = ""
        cheque_date_num = 0
        clearing_type = ""
    elif pt in ("2", "3"):
        if not bank_code:
            raise HTTPException(status_code=400, detail="กรุณาระบุรหัสธนาคาร")
        if not cheque_no:
            raise HTTPException(status_code=400, detail="กรุณาระบุเลขที่เช็ค / เลขที่อ้างอิง")
        if not cheque_date_str:
            raise HTTPException(status_code=400, detail="กรุณาระบุวันที่เช็ค / วันครบกำหนด")
        cheque_date_num = parse_date_to_yymmdd(cheque_date_str)
        if clearing_type not in ("L", "U"):
            raise HTTPException(status_code=400, detail="กรุณาระบุประเภทเคลียริ่ง (ในเขต / นอกเขต)")
    else:
        if not bank_code:
            raise HTTPException(status_code=400, detail="กรุณาระบุรหัสธนาคาร")
        cheque_no = ""
        cheque_date_num = 0
        clearing_type = ""

    bk_exists = db.execute(text("""
        SELECT COALESCE("VA1CDE", 0) AS gl_acc_raw
        FROM iszdta."BIKCDE" WHERE "CIDCDE" = 'BK' AND TRIM("CNOCDE") = :bk LIMIT 1
    """), {"bk": bank_code}).mappings().fetchone()
    if not bk_exists:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสธนาคาร {bank_code} ในระบบ")

    bank_gl_acc = str(_safe_gl_int(bk_exists["gl_acc_raw"])).zfill(6)
    cust_type = str(payload.get("customer_type") or "2").strip()
    credit_gl_acc = _resolve_credit_gl_account(
        db, cmp_c, cust_type, cust_code[:7], str(payload.get("credit_account_code") or "")
    )

    order_no = int(payload.get("order_no") or 0)
    order_year_raw = payload.get("order_year")
    order_year_int = int(order_year_raw) if order_year_raw else year_2d
    chassis_no = ""
    if pay_cat == "2" and order_no > 0:
        om5 = db.execute(text("""
            SELECT TRIM(COALESCE("STYOM5", '')) AS sty
            FROM iszdta."BIKOM5"
            WHERE "YAROM5" = :yar AND TRIM("CMPOM5") = '99' AND TRIM("BRNOM5") = :brn
              AND TRIM("DCDOM5") = '102' AND "ORDOM5" = :ord AND "SEQOM5" = 0
              AND ("STSOM5" IS NULL OR TRIM("STSOM5") <> 'I')
            LIMIT 1
        """), {"yar": order_year_int, "brn": brn_c, "ord": order_no}).mappings().fetchone()
        if not om5:
            raise HTTPException(status_code=400, detail="ไม่พบเลขที่ใบคำขอซื้อรถยนต์")
        chassis_no = om5["sty"] or ""

    service_type_desc = (payload.get("service_type_desc") or "").strip() or SERVICE_TYPE_DEFAULTS.get(pay_cat, "")
    narr = (payload.get("narration") or "").strip()
    if not narr:
        if pay_cat == "2":
            narr = " ".join(p for p in (chassis_no, service_type_desc, cust_name) if p).strip()
        elif service_type_desc and service_type_desc != cust_name:
            narr = f"{service_type_desc} {cust_name}".strip()
        else:
            narr = (service_type_desc or cust_name).strip()

    return {
        "cmp": cmp_c,
        "brn": brn_c,
        "rec_date_num": rec_date_num,
        "year_2d": year_2d,
        "month": month,
        "pay_cat": pay_cat,
        "typ": PAY_CATEGORY_TYPE_MAP.get(pay_cat, "27"),
        "cust_code": cust_code[:7],
        "cust_name": cust_name,
        "order_year": str(order_year_int)[:3],
        "order_no": order_no,
        "amount": amount,
        "pt": pt,
        "bank_code": bank_code[:3],
        "bank_gl_acc": bank_gl_acc,
        "credit_gl_acc": credit_gl_acc,
        "cheque_no": cheque_no[:8],
        "cheque_date_num": cheque_date_num,
        "clearing_type": clearing_type[:1],
        "narr": narr[:60],
        "user_id": (payload.get("user_id") or "WEBUSER")[:10],
    }


def _write_gl_and_ym1(db: Session, doc_no: int, p: Dict[str, Any]) -> None:
    now = datetime.now()
    udt = int(f"{now.year % 100:02d}{now.month:02d}{now.day:02d}")
    tim = int(now.strftime("%H%M%S"))
    pfx = f"{p['brn']}01"

    # Delete across all periods so cross-month receipt date edits leave no orphan GL rows
    db.execute(text("""
        DELETE FROM iszdta."GSKGT1"
        WHERE "YARGT1" = :yar AND "CMPGT1" = :cmp AND "BRNGT1" = :brn
          AND "DCDGT1" = '421' AND "DNOGT1" = :dno
    """), {"yar": p["year_2d"], "cmp": p["cmp"], "brn": p["brn"], "dno": doc_no})

    db.execute(text("""
        DELETE FROM iszdta."GSKGMM"
        WHERE "YARGMM" = :yar AND "CMPGMM" = :cmp AND "BRNGMM" = :brn
          AND "DCDGMM" = '421' AND "DNOGMM" = :dno
    """), {"yar": p["year_2d"], "cmp": p["cmp"], "brn": p["brn"], "dno": doc_no})

    cr_acc = p["credit_gl_acc"]
    gl_lines = [
        (1, "D", p["bank_gl_acc"]),
        (2, "C", cr_acc),
    ]
    for seq, dcr, acc in gl_lines:
        acc_s = acc.ljust(6, "0")
        gl_params = {
            "yar": p["year_2d"], "cmp": p["cmp"], "brn": p["brn"], "prd": p["month"],
            "dno": doc_no, "seq": seq, "ddt": p["rec_date_num"], "nar": p["narr"],
            "rvc": p["cust_code"], "pfx": pfx,
            "agp": acc_s[0], "asg": acc_s[1], "atp": acc_s[2:4], "arn": acc_s[4:6],
            "dcr": dcr, "amt": p["amount"], "chq": p["cheque_no"], "usr": p["user_id"],
            "udt": udt, "tim": tim,
        }
        db.execute(text("""
            INSERT INTO iszdta."GSKGT1" (
                "STSGT1", "YARGT1", "CMPGT1", "BRNGT1", "PRDGT1", "DCDGT1", "DNOGT1", "SEQGT1",
                "BATGT1", "DDTGT1", "NARGT1", "RVCGT1", "RCDGT1", "RNOGT1", "RSQGT1", "RDTGT1",
                "PFXGT1", "AGPGT1", "ASGGT1", "ATPGT1", "ARNGT1", "DCRGT1", "AMTGT1",
                "CHQGT1", "BNOGT1", "LNKGT1", "USRGT1", "UDTGT1", "TIMGT1"
            ) VALUES (
                'A', :yar, :cmp, :brn, :prd, '421', :dno, :seq,
                0, :ddt, :nar, :rvc, '', '', 0, 0,
                :pfx, :agp, :asg, :atp, :arn, :dcr, :amt,
                :chq, 0, 'N', :usr, :udt, :tim
            )
        """), gl_params)
        db.execute(text("""
            INSERT INTO iszdta."GSKGMM" (
                "STSGMM", "YARGMM", "CMPGMM", "BRNGMM", "PRDGMM", "DCDGMM", "DNOGMM", "SEQGMM",
                "BATGMM", "DDTGMM", "NARGMM", "RVCGMM", "RCDGMM", "RNOGMM", "RSQGMM", "RDTGMM",
                "PFXGMM", "AGPGMM", "ASGGMM", "ATPGMM", "ARNGMM", "DCRGMM", "AMTGMM",
                "CHQGMM", "BNOGMM", "LNKGMM", "USRGMM", "UDTGMM", "TIMGMM"
            ) VALUES (
                'A', :yar, :cmp, :brn, :prd, '421', :dno, :seq,
                0, :ddt, :nar, :rvc, '', '', 0, 0,
                :pfx, :agp, :asg, :atp, :arn, :dcr, :amt,
                :chq, 0, 'N', :usr, :udt, :tim
            )
        """), gl_params)

    dno_ym1 = _ym1_doc_no(p["year_2d"], doc_no)
    db.execute(text("""
        DELETE FROM iszdta."BIKYM1"
        WHERE "VNOYM1" = '99909' AND "DCDYM1" = '602'
          AND "CMPYM1" = :cmp AND "BRNYM1" = :brn AND TRIM("DNOYM1") = :dno
    """), {"cmp": p["cmp"], "brn": p["brn"], "dno": dno_ym1})

    abb_421 = _get_dc421_abb(db)
    db.execute(text("""
        INSERT INTO iszdta."BIKYM1" (
            "STSYM1", "YARYM1", "CMPYM1", "BRNYM1", "VNOYM1", "DCDYM1", "DNOYM1", "SEQYM1",
            "DEPYM1", "IDTYM1", "PRTYM1", "PRCYM1", "ATPYM1", "CYTYM1", "CYRYM1",
            "FLGYM1", "DDTYM1", "ABBYM1", "ACYYM1", "BCYYM1", "AVCYM1", "BALYM1",
            "AMTYM1", "AVBYM1", "PINYM1", "BNKYM1", "NTEYM1", "NTPYM1", "CDTYM1"
        ) VALUES (
            'A', :yar, :cmp, :brn, '99909', '602', :dno, 0,
            '01', :idt, 'Y', 'U', 'D', 'BHT', 1,
            'N', :ddt, :abb, :amt, :amt, :amt, :amt,
            :amt, :amt, :pin, :bnk, :nte, :ntp, :ddt
        )
    """), {
        "yar": p["year_2d"], "cmp": p["cmp"], "brn": p["brn"], "dno": dno_ym1,
        "idt": p["rec_date_num"], "ddt": p["cheque_date_num"], "abb": abb_421, "amt": p["amount"],
        "pin": p["clearing_type"], "bnk": p["bank_code"], "nte": p["cheque_no"], "ntp": p["pt"],
    })


def _insert_rt4(db: Session, dcd: str, doc_no: int, p: Dict[str, Any]) -> None:
    db.execute(text("""
        INSERT INTO iszdta."BIKRT4" (
            "STSRT4", "YARRT4", "CMPRT4", "BRNRT4", "CNORT4",
            "RDCRT4", "RDNRT4", "RSQRT4", "RDTRT4", "DEPRT4",
            "PTPRT4", "IDTRT4", "DCDRT4", "DNORT4", "SEQRT4",
            "CYTRT4", "CYRRT4", "TYPRT4", "ATPRT4", "CATRT4",
            "AMTRT4", "CTPRT4", "CPSRT4", "DDTRT4", "PINRT4",
            "BAKRT4", "NOTRT4", "NTYRT4", "TGLRT4", "RGCRT4",
            "RGDRT4", "RGSRT4", "RADRT4", "TCFRT4", "PTYRT4",
            "REFRT4", "NARRT4"
        ) VALUES (
            'A', :yar, :cmp, :brn, :cno,
            :rdc, :rdn, 0, :rec_date, '01',
            'P', :rec_date, :dcd, :dno, 1,
            'BHT', 1.0000, :typ, 'C', :amt,
            :amt, '', '', :cq_date, :pin,
            :bak, :cq_no, :nty, 'N', '421',
            :dno, 1, '', :tcf, '2',
            :ref, :narr
        )
    """), {
        "yar": p["year_2d"], "cmp": p["cmp"], "brn": p["brn"], "cno": p["cust_code"],
        "rdc": p["order_year"], "rdn": p["order_no"], "rec_date": p["rec_date_num"],
        "dcd": dcd, "dno": doc_no, "typ": p["typ"], "amt": p["amount"],
        "cq_date": p["cheque_date_num"], "pin": p["clearing_type"], "bak": p["bank_code"],
        "cq_no": p["cheque_no"], "nty": p["pt"], "tcf": p["pay_cat"],
        "ref": p["cust_name"][:20], "narr": p["narr"],
    })


def create_other_receipt(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    p = _validate_and_prepare(db, payload)
    doc_no = _allocate_doc_no(db, p["cmp"], p["brn"], p["year_2d"], p["month"])

    exists = db.execute(text("""
        SELECT 1 FROM iszdta."BIKRT4"
        WHERE "YARRT4" = :yar AND "CMPRT4" = :cmp AND "BRNRT4" = :brn
          AND "DCDRT4" = '176' AND "DNORT4" = :dno
    """), {"yar": p["year_2d"], "cmp": p["cmp"], "brn": p["brn"], "dno": doc_no}).scalar()
    if exists:
        raise HTTPException(status_code=400, detail=f"เลขที่ใบรับเงิน {doc_no} มีอยู่ในระบบแล้ว")

    _insert_rt4(db, "176", doc_no, p)
    _insert_rt4(db, "171", doc_no, p)
    _write_gl_and_ym1(db, doc_no, p)
    db.commit()
    return {"success": True, "message": f"บันทึกใบรับเงินอื่นๆ เลขที่ {doc_no} สำเร็จ", "doc_no": doc_no}


def update_other_receipt(db: Session, doc_no: int, payload: Dict[str, Any]) -> Dict[str, Any]:
    p = _validate_and_prepare(db, payload)
    req_year = payload.get("doc_year")
    conds = ['"DCDRT4" = \'176\'', 'TRIM("CMPRT4") = :cmp', 'TRIM("BRNRT4") = :brn', '"DNORT4" = :dno']
    params_ex: Dict[str, Any] = {"cmp": p["cmp"], "brn": p["brn"], "dno": doc_no}
    if req_year is not None:
        conds.append('"YARRT4" = :yar')
        params_ex["yar"] = int(req_year)
    rows = db.execute(text(f"""
        SELECT "STSRT4", "YARRT4" FROM iszdta."BIKRT4"
        WHERE {" AND ".join(conds)}
        ORDER BY "YARRT4" DESC LIMIT 2
    """), params_ex).mappings().fetchall()
    if not rows:
        raise HTTPException(status_code=404, detail=f"ไม่พบข้อมูลใบรับเงินอื่นๆ เลขที่ {doc_no}")
    if len(rows) > 1 and req_year is None:
        raise HTTPException(status_code=400, detail=f"พบเลขที่ใบรับเงิน {doc_no} ซ้ำหลายปี กรุณาระบุปีเอกสาร (doc_year)")
    existing = rows[0]
    if (existing["STSRT4"] or "").strip() in ("C", "I", "X"):
        raise HTTPException(status_code=400, detail=f"ใบรับเงินเลขที่ {doc_no} ถูกยกเลิกแล้ว ไม่สามารถแก้ไขได้")

    yar = int(existing["YARRT4"] or p["year_2d"])
    if _is_ym1_locked(db, yar, p["cmp"], p["brn"], doc_no):
        raise HTTPException(status_code=400, detail="เอกสารนี้ถูกนำไปตั้งเบิกหรือตัดจ่ายแล้ว ไม่สามารถแก้ไขได้")

    p["year_2d"] = yar
    for dcd in ("176", "171"):
        res = db.execute(text("""
            UPDATE iszdta."BIKRT4" SET
                "CNORT4" = :cno, "RDCRT4" = :rdc, "RDNRT4" = :rdn,
                "IDTRT4" = :rec_date, "RDTRT4" = :rec_date, "TYPRT4" = :typ,
                "AMTRT4" = :amt, "CATRT4" = :amt, "DDTRT4" = :cq_date,
                "PINRT4" = :pin, "BAKRT4" = :bak, "NOTRT4" = :cq_no,
                "NTYRT4" = :nty, "TCFRT4" = :tcf, "REFRT4" = :ref, "NARRT4" = :narr
            WHERE "YARRT4" = :yar AND "CMPRT4" = :cmp AND "BRNRT4" = :brn
              AND "DCDRT4" = :dcd AND "DNORT4" = :dno
        """), {
            "cno": p["cust_code"], "rdc": p["order_year"], "rdn": p["order_no"],
            "rec_date": p["rec_date_num"], "typ": p["typ"], "amt": p["amount"],
            "cq_date": p["cheque_date_num"], "pin": p["clearing_type"], "bak": p["bank_code"],
            "cq_no": p["cheque_no"], "nty": p["pt"], "tcf": p["pay_cat"],
            "ref": p["cust_name"][:20], "narr": p["narr"],
            "yar": yar, "cmp": p["cmp"], "brn": p["brn"], "dcd": dcd, "dno": doc_no,
        })
        if res.rowcount == 0 and dcd == "171":
            _insert_rt4(db, "171", doc_no, p)

    _write_gl_and_ym1(db, doc_no, p)
    db.commit()
    return {"success": True, "message": f"แก้ไขใบรับเงินอื่นๆ เลขที่ {doc_no} สำเร็จ", "doc_no": doc_no}


def cancel_other_receipt(
    db: Session, doc_no: int, year_2d: Optional[int] = None,
    company_code: Optional[str] = None, branch_code: Optional[str] = None
) -> Dict[str, Any]:
    conds = ['"DCDRT4" = \'176\'', '"DNORT4" = :dno']
    params: Dict[str, Any] = {"dno": doc_no}
    if year_2d is not None:
        conds.append('"YARRT4" = :yar')
        params["yar"] = year_2d
    if company_code:
        conds.append('TRIM("CMPRT4") = :cmp')
        params["cmp"] = company_code.strip()
    if branch_code:
        conds.append('TRIM("BRNRT4") = :brn')
        params["brn"] = branch_code.strip()

    row = db.execute(text(f"""
        SELECT "STSRT4", "YARRT4", TRIM("CMPRT4") AS cmp, TRIM("BRNRT4") AS brn, "IDTRT4"
        FROM iszdta."BIKRT4" WHERE {" AND ".join(conds)}
        ORDER BY "YARRT4" DESC LIMIT 1
    """), params).mappings().fetchone()
    if not row:
        raise HTTPException(status_code=404, detail=f"ไม่พบข้อมูลใบรับเงินอื่นๆ เลขที่ {doc_no}")
    if (row["STSRT4"] or "").strip() in ("C", "I", "X"):
        raise HTTPException(status_code=400, detail=f"ใบรับเงินเลขที่ {doc_no} ถูกยกเลิกไปแล้ว")

    yar = int(row["YARRT4"] or 0)
    cmp_c = row["cmp"] or "99"
    brn_c = row["brn"] or "00"
    if _is_ym1_locked(db, yar, cmp_c, brn_c, doc_no):
        raise HTTPException(status_code=400, detail="เอกสารนี้ถูกนำไปตั้งเบิกหรือตัดจ่ายแล้ว ไม่สามารถยกเลิกได้")

    dno_ym1 = _ym1_doc_no(yar, doc_no)
    db.execute(text("""
        DELETE FROM iszdta."BIKYM1"
        WHERE "VNOYM1" = '99909' AND "DCDYM1" = '602'
          AND "CMPYM1" = :cmp AND "BRNYM1" = :brn AND TRIM("DNOYM1") = :dno
    """), {"cmp": cmp_c, "brn": brn_c, "dno": dno_ym1})

    db.execute(text("""
        DELETE FROM iszdta."GSKGT1"
        WHERE "YARGT1" = :yar AND "CMPGT1" = :cmp AND "BRNGT1" = :brn
          AND "DCDGT1" = '421' AND "DNOGT1" = :dno
    """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": doc_no})

    db.execute(text("""
        DELETE FROM iszdta."GSKGMM"
        WHERE "YARGMM" = :yar AND "CMPGMM" = :cmp AND "BRNGMM" = :brn
          AND "DCDGMM" = '421' AND "DNOGMM" = :dno
    """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": doc_no})

    db.execute(text("""
        UPDATE iszdta."BIKRT4" SET "STSRT4" = 'I'
        WHERE "YARRT4" = :yar AND "CMPRT4" = :cmp AND "BRNRT4" = :brn
          AND "DCDRT4" IN ('176', '171') AND "DNORT4" = :dno
    """), {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": doc_no})

    db.commit()
    return {"success": True, "message": f"ยกเลิกใบรับเงินอื่นๆ เลขที่ {doc_no} เรียบร้อยแล้ว"}
