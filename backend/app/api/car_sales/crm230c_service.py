"""
CRM230C Service — บันทึกการอนุมัติขายรถยนต์ (AS/400 CRM230 / CRM230S / CRM231S)
Business logic strictly mapped from AS/400 RPG source:
- CHK04: Pre-approval validation (APP#4, REJ#4, BIKIM1 stock, UP1PM1 price, BIKAM4/BIKAM5)
- ADDVOU: Monthly running number via iszdta."BIKNB1" (DCDNB1 = '115', N01NB1..N12NB1)
- UPDSF1 / UPDINV / UPDAM1 / UPDSV1 / UPDGT1: Update BIKOM5/BIKOT5, deduct BIKIM1, write BIKIM2/BIKIT1/BIKST3/BIKAM1/BIKSV1/GSKGT1/GSKGMM
- FLGOM5 / RETSTK / RETAM1 / RETYM1 / RETGT1 / RETGMM: Release/cancel approval & restore stock/void accounting docs
"""
import datetime
from typing import Optional, Dict, Any, List
from fastapi import HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import text

from app.api.car_sales.crm_approval_posting import (
    active_sql,
    cancel_car_sale_approval,
    get_lock_date_yymmdd,
    post_car_sale_approval,
)


def format_as400_date(val: Any) -> str:
    if not val:
        return "-"
    s = str(int(val)).zfill(6)
    if len(s) != 6 or s == "000000":
        return "-"
    yy, mm, dd = s[0:2], s[2:4], s[4:6]
    return f"{dd}/{mm}/{yy}"


def parse_date_to_as400(date_str: Optional[str]) -> Optional[int]:
    if not date_str:
        return None
    s = date_str.strip()
    if not s:
        return None
    if "/" in s:
        parts = s.split("/")
        if len(parts) == 3:
            dd, mm, yy = parts[0].zfill(2), parts[1].zfill(2), parts[2][-2:].zfill(2)
            return int(f"{yy}{mm}{dd}")
    if "-" in s:
        parts = s.split("-")
        if len(parts) == 3:
            yy, mm, dd = parts[0][-2:].zfill(2), parts[1].zfill(2), parts[2].zfill(2)
            return int(f"{yy}{mm}{dd}")
    digits = "".join(c for c in s if c.isdigit())
    if len(digits) == 6:
        return int(digits)
    return None


def get_today_yymmdd() -> int:
    return int(datetime.datetime.now().strftime("%y%m%d"))


def generate_next_doc_no_from_biknb1(
    db: Session,
    cmp_code: str,
    brn_code: str,
    dcd_code: str,
    doc_date_int: int,
) -> int:
    """
    AS/400 ADDVOU: Run monthly document number from iszdta."BIKNB1" (N01NB1..N12NB1).
    Never uses SELECT MAX + 1.
    """
    s = str(int(doc_date_int)).zfill(6)
    yy = int(s[0:2])
    mm = int(s[2:4])
    if mm < 1 or mm > 12:
        mm = datetime.datetime.now().month
    col_name = f"N{mm:02d}NB1"

    row = db.execute(text(f"""
        SELECT "{col_name}" AS cur_no
        FROM iszdta."BIKNB1"
        WHERE TRIM("CMPNB1") = :cmp
          AND TRIM("BRNNB1") = :brn
          AND TRIM("DCDNB1") = :dcd
          AND "YARNB1" = :yar
        FOR UPDATE
    """), {"cmp": cmp_code.strip(), "brn": brn_code.strip(), "dcd": dcd_code.strip(), "yar": yy}).mappings().fetchone()

    if row:
        cur_no = int(row["cur_no"] or (mm * 10000))
        next_no = cur_no + 1
        db.execute(text(f"""
            UPDATE iszdta."BIKNB1"
            SET "{col_name}" = :next_no
            WHERE TRIM("CMPNB1") = :cmp
              AND TRIM("BRNNB1") = :brn
              AND TRIM("DCDNB1") = :dcd
              AND "YARNB1" = :yar
        """), {"next_no": next_no, "cmp": cmp_code.strip(), "brn": brn_code.strip(), "dcd": dcd_code.strip(), "yar": yy})
        return next_no

    # Create BIKNB1 row for new year if missing
    next_no = mm * 10000 + 1
    vals = {f"N{m:02d}NB1": (next_no if m == mm else m * 10000) for m in range(1, 13)}
    db.execute(text("""
        INSERT INTO iszdta."BIKNB1" (
            "STSNB1", "CMPNB1", "BRNNB1", "DCDNB1", "YARNB1",
            "N01NB1", "N02NB1", "N03NB1", "N04NB1", "N05NB1", "N06NB1",
            "N07NB1", "N08NB1", "N09NB1", "N10NB1", "N11NB1", "N12NB1"
        ) VALUES (
            'A', :cmp, :brn, :dcd, :yar,
            :N01NB1, :N02NB1, :N03NB1, :N04NB1, :N05NB1, :N06NB1,
            :N07NB1, :N08NB1, :N09NB1, :N10NB1, :N11NB1, :N12NB1
        )
    """), {"cmp": cmp_code.strip(), "brn": brn_code.strip(), "dcd": dcd_code.strip(), "yar": yy, **vals})
    return next_no


def preview_next_doc_no_from_biknb1(
    db: Session,
    cmp_code: str,
    brn_code: str,
    dcd_code: str,
    doc_date_int: int,
) -> int:
    """Read-only preview of next monthly document number from iszdta."BIKNB1"."""
    s = str(int(doc_date_int)).zfill(6)
    yy = int(s[0:2])
    mm = int(s[2:4])
    if mm < 1 or mm > 12:
        mm = datetime.datetime.now().month
    col_name = f"N{mm:02d}NB1"

    row = db.execute(text(f"""
        SELECT "{col_name}" AS cur_no
        FROM iszdta."BIKNB1"
        WHERE TRIM("CMPNB1") = :cmp
          AND TRIM("BRNNB1") = :brn
          AND TRIM("DCDNB1") = :dcd
          AND "YARNB1" = :yar
        LIMIT 1
    """), {"cmp": cmp_code.strip(), "brn": brn_code.strip(), "dcd": dcd_code.strip(), "yar": yy}).mappings().fetchone()

    if row:
        return int(row["cur_no"] or (mm * 10000)) + 1
    return mm * 10000 + 1


def _customer_name_sql(alias: str = "o") -> str:
    return f"""
        COALESCE(
            NULLIF(TRIM(c."TNMCM1"), ''),
            (
                SELECT TRIM(REGEXP_REPLACE(
                    r."NARRT4",
                    '^.*?(นาย|นางสาว|น\\\\.ส\\\\.|นาง|บริษัท|หจก\\\\.|บจก\\\\.)',
                    '\\\\1'
                ))
                FROM iszdta."BIKRT4" r
                WHERE TRIM(r."CNORT4") = TRIM({alias}."CNOOT5")
                  AND r."NARRT4" IS NOT NULL AND TRIM(r."NARRT4") != ''
                LIMIT 1
            ),
            NULLIF(TRIM(CONCAT(
                CASE WHEN m."PREMAS" = '1' THEN 'นาย'
                     WHEN m."PREMAS" = '2' THEN 'นาง'
                     WHEN m."PREMAS" = '3' THEN 'น.ส.'
                     ELSE '' END,
                m."FNMMAS", ' ', m."LNMMAS"
            )), ''),
            TRIM({alias}."CNOOT5")
        )
    """


def get_lookups(db: Session) -> Dict[str, Any]:
    cmp_rows = db.execute(text("""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name
        FROM iszdta."BIKCDE"
        WHERE TRIM("CIDCDE") = 'CM' AND ("STSCDE" = 'A' OR "STSCDE" IS NULL)
        ORDER BY TRIM("CNOCDE")
    """)).mappings().fetchall()
    brn_rows = db.execute(text("""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name
        FROM iszdta."BIKCDE"
        WHERE TRIM("CIDCDE") = 'BN' AND ("STSCDE" = 'A' OR "STSCDE" IS NULL)
        ORDER BY TRIM("CNOCDE")
    """)).mappings().fetchall()
    return {
        "companies": [dict(r) for r in cmp_rows],
        "branches": [dict(r) for r in brn_rows],
    }


def get_reject_reasons(db: Session) -> List[Dict[str, Any]]:
    """AS/400 BIKCDE CIDCDE='RS' — รหัสเหตุผลการไม่อนุมัติ"""
    rows = db.execute(text("""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name
        FROM iszdta."BIKCDE"
        WHERE TRIM("CIDCDE") = 'RS' AND ("STSCDE" = 'A' OR "STSCDE" IS NULL)
        ORDER BY TRIM("CNOCDE")
    """)).mappings().fetchall()
    return [dict(r) for r in rows]


def list_orders(
    db: Session,
    company_code: str = "99",
    branch_code: str = "00",
    doc_status: str = "ALL",
    action_mode: str = "ALL",
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    search: Optional[str] = None,
    page: int = 1,
    limit: int = 10,
) -> Dict[str, Any]:
    offset = (page - 1) * limit
    conditions = ['o."SEQOT5" = 0']
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if company_code and company_code != "ALL":
        conditions.append('TRIM(o."CMPOT5") = :cmp')
        params["cmp"] = company_code.strip()

    if branch_code and branch_code != "ALL":
        conditions.append('TRIM(o."BRNOT5") = :brn')
        params["brn"] = branch_code.strip()

    # สถานะเอกสาร: ALL / A (ปกติ) / C (ยกเลิก)
    if doc_status and doc_status.upper() != "ALL":
        if doc_status.upper() == "A":
            conditions.append('(o."STSOT5" IS NULL OR TRIM(o."STSOT5") = \'A\' OR TRIM(o."STSOT5") = \'\')')
        elif doc_status.upper() in ("C", "I"):
            conditions.append('TRIM(o."STSOT5") IN (\'C\', \'I\')')

    # การจัดการ: ALL / PENDING (รออนุมัติ) / APPROVED (อนุมัติแล้ว) / REJECTED (ไม่อนุมัติ)
    if action_mode and action_mode.upper() != "ALL":
        mode = action_mode.upper()
        if mode == "PENDING":
            conditions.append('(COALESCE(TRIM(om."APPOM5"), TRIM(o."APPOT5"), \'\') != \'Y\')')
        elif mode == "APPROVED":
            conditions.append('(COALESCE(TRIM(om."APPOM5"), TRIM(o."APPOT5"), \'\') = \'Y\')')
        elif mode == "REJECTED":
            conditions.append('(COALESCE(TRIM(om."APPOM5"), TRIM(o."APPOT5"), \'\') = \'N\' AND COALESCE(TRIM(om."REJOM5"), TRIM(o."REJOT5"), \'\') NOT IN (\'\', \'N\'))')

    if date_from:
        num_from = parse_date_to_as400(date_from)
        if num_from is not None:
            conditions.append('o."ODTOT5" >= :date_from')
            params["date_from"] = num_from

    if date_to:
        num_to = parse_date_to_as400(date_to)
        if num_to is not None:
            conditions.append('o."ODTOT5" <= :date_to')
            params["date_to"] = num_to

    if search and search.strip():
        s = f"%{search.strip()}%"
        conditions.append("""
            (CAST(o."ORDOT5" AS TEXT) ILIKE :s
             OR LPAD(CAST(o."ORDOT5" AS TEXT), 6, '0') ILIKE :s
             OR CAST(COALESCE(om."APNOM5", 0) AS TEXT) ILIKE :s
             OR o."CNOOT5" ILIKE :s
             OR o."PRDOT5" ILIKE :s
             OR o."SEROT5" ILIKE :s
             OR o."STYOT5" ILIKE :s
             OR c."TNMCM1" ILIKE :s
             OR p."TN1PM1" ILIKE :s
             OR sm."MASFNM" ILIKE :s
             OR sm."MASLNM" ILIKE :s)
        """)
        params["s"] = s

    where_clause = " AND ".join(conditions)
    cust_name_expr = _customer_name_sql("o")

    stats_row = db.execute(text(f"""
        SELECT
            COUNT(*) AS total_count,
            COALESCE(SUM(CASE WHEN COALESCE(TRIM(om."APPOM5"), TRIM(o."APPOT5"), '') = 'Y' THEN 1 ELSE 0 END), 0) AS approved_count,
            COALESCE(SUM(CASE WHEN COALESCE(TRIM(om."APPOM5"), TRIM(o."APPOT5"), '') != 'Y' THEN 1 ELSE 0 END), 0) AS pending_count,
            COALESCE(SUM(o."NETOT5"), 0) AS total_net
        FROM iszdta."BIKOT5" o
        LEFT JOIN iszdta."BIKOM5" om ON om."ORDOM5" = o."ORDOT5" AND om."SEQOM5" = 0
            AND TRIM(om."CMPOM5") = TRIM(o."CMPOT5") AND TRIM(om."BRNOM5") = TRIM(o."BRNOT5")
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(o."CNOOT5") = TRIM(c."CNOCM1")
        LEFT JOIN iszdta."BIKMAS" m ON m."EPNMAS" = CAST(NULLIF(REGEXP_REPLACE(SUBSTRING(TRIM(o."CNOOT5"), 2), '[^0-9]', '', 'g'), '') AS NUMERIC)
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(o."PRDOT5") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."PAYMAS" sm ON o."SMNOT5" = sm."MASEPN"
        WHERE {where_clause}
    """), params).mappings().fetchone()

    rows = db.execute(text(f"""
        SELECT
            COALESCE(NULLIF(TRIM(o."STSOT5"), ''), 'A') AS status,
            o."YAROT5" AS order_year,
            o."ORDOT5" AS order_no,
            o."ODTOT5" AS order_date,
            TRIM(o."CMPOT5") AS company_code,
            TRIM(o."BRNOT5") AS branch_code,
            TRIM(o."DEPOT5") AS department_code,
            TRIM(o."CNOOT5") AS customer_code,
            {cust_name_expr} AS customer_name,
            TRIM(o."PRDOT5") AS model_code,
            COALESCE(TRIM(p."TN1PM1"), TRIM(o."PRDOT5")) AS model_name,
            TRIM(o."COLOT5") AS color_code,
            COALESCE(TRIM(col."TNMCDE"), '') AS color_name,
            TRIM(o."SEROT5") AS chassis_no,
            TRIM(o."STYOT5") AS engine_no,
            COALESCE(o."NETOT5", 0) AS net_amount,
            COALESCE(o."TAXOT5", 0) AS tax_amount,
            COALESCE(o."DWTOT5", 0) AS down_payment,
            TRIM(o."STPOT5") AS sale_type,
            TRIM(o."FCDOT5") AS finance_code,
            COALESCE(TRIM(fc."TNMCM1"), '') AS finance_name,
            o."SMNOT5" AS salesman_code,
            COALESCE(NULLIF(TRIM(sm."MASFNM") || ' ' || TRIM(sm."MASLNM"), ' '), '') AS salesman_name,
            COALESCE(NULLIF(TRIM(om."APPOM5"), ''), NULLIF(TRIM(o."APPOT5"), ''), 'N') AS app_flag,
            COALESCE(om."APDOM5", o."APDOT5", 0) AS approved_date,
            COALESCE(NULLIF(TRIM(om."USROM5"), ''), TRIM(o."USROT5"), '') AS approved_by,
            COALESCE(om."APNOM5", o."APNOT5", 0) AS approval_no,
            COALESCE(NULLIF(TRIM(om."REJOM5"), ''), TRIM(o."REJOT5"), '') AS reject_code,
            COALESCE(NULLIF(TRIM(om."PRTOM5"), ''), TRIM(o."PRTOT5"), 'N') AS print_status,
            TRIM(o."NT1OT5") AS note1,
            TRIM(o."NT2OT5") AS note2
        FROM iszdta."BIKOT5" o
        LEFT JOIN iszdta."BIKOM5" om ON om."ORDOM5" = o."ORDOT5" AND om."SEQOM5" = 0
            AND TRIM(om."CMPOM5") = TRIM(o."CMPOT5") AND TRIM(om."BRNOM5") = TRIM(o."BRNOT5")
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(o."CNOOT5") = TRIM(c."CNOCM1")
        LEFT JOIN iszdta."BIKMAS" m ON m."EPNMAS" = CAST(NULLIF(REGEXP_REPLACE(SUBSTRING(TRIM(o."CNOOT5"), 2), '[^0-9]', '', 'g'), '') AS NUMERIC)
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(o."PRDOT5") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKCDE" col ON col."CIDCDE" = 'IC' AND TRIM(col."CNOCDE") = TRIM(o."COLOT5")
        LEFT JOIN iszdta."BIKCM1" fc ON TRIM(o."FCDOT5") = TRIM(fc."CNOCM1")
        LEFT JOIN iszdta."PAYMAS" sm ON o."SMNOT5" = sm."MASEPN"
        WHERE {where_clause}
        ORDER BY o."ODTOT5" DESC, o."ORDOT5" DESC
        LIMIT :limit OFFSET :offset
    """), params).mappings().fetchall()

    items = []
    for r in rows:
        d = dict(r)
        d["order_no"] = int(d["order_no"] or 0)
        d["order_year"] = int(d["order_year"] or 0)
        d["order_date_formatted"] = format_as400_date(d.get("order_date"))
        d["approved_date_formatted"] = format_as400_date(d.get("approved_date"))
        d["net_amount"] = float(d.get("net_amount") or 0)
        d["tax_amount"] = float(d.get("tax_amount") or 0)
        d["down_payment"] = float(d.get("down_payment") or 0)
        d["approval_no"] = int(d.get("approval_no") or 0)
        raw_rej = (d.get("reject_code") or "").strip()
        d["reject_code"] = "" if raw_rej in ("", "N") else raw_rej
        d["is_approved"] = d.get("app_flag") == "Y"
        d["is_printed"] = d.get("print_status") == "Y"
        items.append(d)

    return {
        "items": items,
        "total": int(stats_row["total_count"] or 0) if stats_row else 0,
        "approved_count": int(stats_row["approved_count"] or 0) if stats_row else 0,
        "pending_count": int(stats_row["pending_count"] or 0) if stats_row else 0,
        "total_net_amount": float(stats_row["total_net"] or 0) if stats_row else 0.0,
        "page": page,
        "limit": limit,
    }


def validate_chk04(
    db: Session,
    order_no: int,
    app_flag: str = "Y",
    rej_code: str = "",
    approval_date_int: Optional[int] = None,
    order_year: Optional[int] = None,
    company_code: Optional[str] = None,
    branch_code: Optional[str] = None,
) -> Dict[str, Any]:
    """
    AS/400 CRM230 CHK04: Pre-approval validation checks.
    Returns {valid, errors, warnings, checks} in Thai without technical AS/400 names.
    """
    errors: List[str] = []
    warnings: List[str] = []
    checks: Dict[str, Any] = {
        "stock_ok": True,
        "stock_qty": 0,
        "price_ok": True,
        "std_price": 0.0,
        "order_price": 0.0,
        "down_payment_ok": True,
        "down_payment_pct": 100.0,
        "ar_balance_ok": True,
        "ar_balance": 0.0,
        "date_ok": True,
    }

    flag = (app_flag or "").strip().upper()
    rej = (rej_code or "").strip()

    if flag not in ("Y", "N"):
        errors.append("กรุณาระบุสถานะการอนุมัติเป็น อนุมัติ (Y) หรือ ไม่อนุมัติ (N)")
        return {"valid": False, "errors": errors, "warnings": warnings, "checks": checks}

    if flag == "Y" and rej:
        errors.append("ห้ามระบุรหัสเหตุผลไม่อนุมัติ เมื่อเลือกอนุมัติ")
    if flag == "N":
        if not rej:
            errors.append("กรุณาระบุรหัสเหตุผลที่ไม่อนุมัติ")
        else:
            cde = db.execute(text("""
                SELECT TRIM("TNMCDE") AS name
                FROM iszdta."BIKCDE"
                WHERE TRIM("CIDCDE") = 'RS' AND TRIM("CNOCDE") = :code
                LIMIT 1
            """), {"code": rej}).mappings().fetchone()
            if not cde:
                errors.append(f"ไม่พบรหัสเหตุผลที่ไม่อนุมัติ '{rej}' ในระบบ")

    key_conds = ['o."ORDOT5" = :ord', 'o."SEQOT5" = 0', 'TRIM(o."DCDOT5") = \'102\'']
    key_params: Dict[str, Any] = {"ord": order_no}
    if order_year is not None:
        key_conds.append('o."YAROT5" = :yar')
        key_params["yar"] = int(order_year)
    if company_code:
        key_conds.append('TRIM(o."CMPOT5") = :cmp')
        key_params["cmp"] = company_code.strip()
    if branch_code:
        key_conds.append('TRIM(o."BRNOT5") = :brn')
        key_params["brn"] = branch_code.strip()

    ord_row = db.execute(text(f"""
        SELECT
            COALESCE(NULLIF(TRIM(om."CMPOM5"), ''), TRIM(o."CMPOT5")) AS cmp,
            COALESCE(NULLIF(TRIM(om."BRNOM5"), ''), TRIM(o."BRNOT5")) AS brn,
            COALESCE(NULLIF(TRIM(om."STSOM5"), ''), TRIM(o."STSOT5"), 'A') AS sts,
            COALESCE(NULLIF(TRIM(om."PRDOM5"), ''), TRIM(o."PRDOT5")) AS prd,
            COALESCE(NULLIF(TRIM(om."COLOM5"), ''), TRIM(o."COLOT5")) AS col,
            COALESCE(NULLIF(TRIM(om."SEROM5"), ''), TRIM(o."SEROT5")) AS ser,
            COALESCE(NULLIF(TRIM(om."WHSOM5"), ''), TRIM(o."WHSOT5")) AS whs,
            COALESCE(om."QO1OM5", o."QO1OT5", 1) AS qo1,
            COALESCE(om."QO2OM5", o."QO2OT5", 0) AS qo2,
            COALESCE(om."UP1OM5", o."UP1OT5", 0) AS up1,
            COALESCE(om."DWTOM5", o."DWTOT5", 0) AS dwt,
            COALESCE(om."NETOM5", o."NETOT5", 0) AS net,
            COALESCE(NULLIF(TRIM(om."STPOM5"), ''), TRIM(o."STPOT5")) AS stp,
            COALESCE(NULLIF(TRIM(om."CNOOM5"), ''), TRIM(o."CNOOT5")) AS cno,
            COALESCE(om."YAROM5", o."YAROT5") AS yar,
            COALESCE(NULLIF(TRIM(om."DCDOM5"), ''), TRIM(o."DCDOT5"), '102') AS dcd,
            COALESCE(om."ODTOM5", o."ODTOT5", 0) AS odt
        FROM iszdta."BIKOT5" o
        LEFT JOIN iszdta."BIKOM5" om ON om."ORDOM5" = o."ORDOT5" AND om."SEQOM5" = 0
            AND om."YAROM5" = o."YAROT5" AND TRIM(om."DCDOM5") = TRIM(o."DCDOT5")
            AND TRIM(om."CMPOM5") = TRIM(o."CMPOT5") AND TRIM(om."BRNOM5") = TRIM(o."BRNOT5")
        WHERE {' AND '.join(key_conds)}
        ORDER BY o."YAROT5" DESC
        LIMIT 1
    """), key_params).mappings().fetchone()

    if not ord_row:
        errors.append(f"ไม่พบข้อมูลใบสั่งจองรถยนต์เลขที่ {order_no}")
        return {"valid": False, "errors": errors, "warnings": warnings, "checks": checks}

    if ord_row["sts"] in ("C", "I"):
        errors.append("ไม่สามารถอนุมัติเอกสารที่ถูกยกเลิกแล้วได้")
        return {"valid": False, "errors": errors, "warnings": warnings, "checks": checks}

    # Check lock date (BIKCDE DA/102)
    lock_dt = get_lock_date_yymmdd(db)
    if flag == "Y" and approval_date_int and lock_dt and approval_date_int < lock_dt:
        checks["date_ok"] = False
        errors.append("วันที่อนุมัติน้อยกว่าวันที่ปิดงวดระบบ")
        return {"valid": False, "errors": errors, "warnings": warnings, "checks": checks}

    if flag == "Y" and ord_row["sts"] == "A":
        stp = (ord_row["stp"] or "").strip().upper()
        cno = (ord_row["cno"] or "").strip()
        dwt = float(ord_row["dwt"] or 0)

        # 1) *IN65: ขายเงินสด + บุคคลธรรมดา เช็ค BIKAM4 SEQAM4 = 0
        if stp == "S" and cno.startswith("1"):
            am4_0 = db.execute(text("""
                SELECT COALESCE("BALAM4", 0) AS bal
                FROM iszdta."BIKAM4"
                WHERE "YARAM4" = :yar AND TRIM("CMPAM4") = :cmp AND TRIM("BRNAM4") = :brn
                  AND TRIM("DCDAM4") = :dcd AND "DNOAM4" = :ord AND "SEQAM4" = 0
                LIMIT 1
            """), {
                "yar": int(ord_row["yar"] or 0),
                "cmp": (ord_row["cmp"] or "").strip(),
                "brn": (ord_row["brn"] or "").strip(),
                "dcd": (ord_row["dcd"] or "102").strip(),
                "ord": order_no,
            }).mappings().fetchone()
            bal0 = float(am4_0["bal"] or 0) if am4_0 else 0.0
            if bal0 > 0:
                checks["ar_balance_ok"] = False
                checks["ar_balance"] = bal0
                return {
                    "valid": False,
                    "errors": [f"ขายเงินสด (บุคคลธรรมดา) มียอดค้างชำระค่ารถคงเหลือ {bal0:,.2f} บาท"],
                    "warnings": warnings,
                    "checks": checks,
                }

        # 2) *IN64: วันที่รับเงินมัดจำล่าสุด > วันที่อนุมัติ (BIKAM5)
        am5 = db.execute(text(f"""
            SELECT
                COALESCE(SUM(CASE WHEN TRIM("TYPAM5") IN ('01', '02') THEN "AMTAM5" ELSE 0 END), 0) AS dwn_paid,
                COALESCE(SUM(CASE WHEN TRIM("TYPAM5") = 'A5' THEN "AMTAM5" ELSE 0 END), 0) AS a5_amt,
                COALESCE(MAX("IDTAM5"), 0) AS max_idt
            FROM iszdta."BIKAM5"
            WHERE TRIM("CMPAM5") = :cmp AND TRIM("BRNAM5") = :brn
              AND TRIM("CNOAM5") = :cno
              AND TRIM("RDCAM5") = :dcd
              AND TRIM("RDNAM5") IN (:ord_str, :ord_pad)
              AND "RDTAM5" = :odt
              AND TRIM("DCDAM5") IN ('171', '172')
              AND {active_sql('"STSAM5"')}
        """), {
            "cmp": (ord_row["cmp"] or "").strip(),
            "brn": (ord_row["brn"] or "").strip(),
            "cno": cno,
            "dcd": (ord_row["dcd"] or "102").strip(),
            "ord_str": str(order_no),
            "ord_pad": str(order_no).zfill(6),
            "odt": int(ord_row["odt"] or 0),
        }).mappings().fetchone()

        if approval_date_int and am5 and int(am5["max_idt"] or 0) > approval_date_int:
            checks["date_ok"] = False
            return {
                "valid": False,
                "errors": ["วันที่รับเงินมัดจำล่าสุดมากกว่าวันที่อนุมัติ"],
                "warnings": warnings,
                "checks": checks,
            }

        pm1 = db.execute(text("""
            SELECT TRIM("STKPM1") AS stk, COALESCE("UP1PM1", 0) AS up1,
                   TRIM("ITCPM1") AS itc, COALESCE("CVTPM1", 1) AS cvt
            FROM iszdta."BIKPM1"
            WHERE TRIM("ITNPM1") = :prd
            LIMIT 1
        """), {"prd": (ord_row["prd"] or "").strip()}).mappings().fetchone()

        wcnv = int(pm1["cvt"] or 1) if pm1 and int(pm1["cvt"] or 0) > 0 else 1
        stk_flag = (pm1["stk"] or "").strip() if pm1 else ""
        std_up1 = float(pm1["up1"] or 0) if pm1 else 0.0
        itc = (pm1["itc"] or "").strip() if pm1 else ""
        ord_up1 = float(ord_row["up1"] or 0)
        checks["std_price"] = std_up1
        checks["order_price"] = ord_up1

        # 3) *IN56: ราคาขายต่ำกว่าราคามาตรฐาน
        if stk_flag == "Y" and std_up1 > 0 and itc not in ("2", "3") and ord_up1 < std_up1:
            checks["price_ok"] = False
            return {
                "valid": False,
                "errors": [f"ราคาขาย ({ord_up1:,.2f}) ต่ำกว่าราคามาตรฐาน ({std_up1:,.2f})"],
                "warnings": warnings,
                "checks": checks,
            }

        # 4) *IN58: รับเงินดาวน์ไม่ครบ (ขายไฟแนนซ์) — หยุดแจ้งเฉพาะเงินดาวน์ก่อนไปเช็คสต็อก
        dwn_paid = float(am5["dwn_paid"] or 0) if am5 else 0.0
        a5_amt = float(am5["a5_amt"] or 0) if am5 else 0.0
        checks["down_payment"] = dwt
        checks["down_paid"] = dwn_paid
        if stp == "F" and dwt > 0 and dwn_paid < dwt and not (a5_amt > dwt):
            shortfall = round(dwt - dwn_paid, 2)
            checks["down_payment_ok"] = False
            checks["ar_balance_ok"] = False
            checks["ar_balance"] = shortfall
            return {
                "valid": False,
                "errors": [
                    f"รับเงินดาวน์ไม่ครบตามเงื่อนไข (รับแล้ว {dwn_paid:,.2f} / เงินดาวน์ {dwt:,.2f} บาท ขาดอีก {shortfall:,.2f} บาท)"
                ],
                "warnings": warnings,
                "checks": checks,
            }
        checks["ar_balance_ok"] = True
        checks["ar_balance"] = 0.0

        # 5) *IN59: เช็คสต็อกรถยนต์ (BIKIM1) — รันหลังผ่านเงื่อนไขเงิน/เงินดาวน์แล้วเท่านั้น
        if stk_flag == "Y":
            im1 = db.execute(text("""
                SELECT COALESCE("QT1IM1", 0) AS qt1, COALESCE("QT2IM1", 0) AS qt2
                FROM iszdta."BIKIM1"
                WHERE TRIM("CMPIM1") = :cmp
                  AND TRIM("ITNIM1") = :prd
                  AND TRIM("COLIM1") = :col
                  AND TRIM("SERIM1") = :ser
                  AND TRIM("WHSIM1") = :whs
                LIMIT 1
            """), {
                "cmp": (ord_row["cmp"] or "").strip(),
                "prd": (ord_row["prd"] or "").strip(),
                "col": (ord_row["col"] or "").strip(),
                "ser": (ord_row["ser"] or "").strip(),
                "whs": (ord_row["whs"] or "").strip(),
            }).mappings().fetchone()

            if not im1:
                checks["stock_ok"] = False
                return {
                    "valid": False,
                    "errors": ["ไม่พบยอดสต็อกรถยนต์ตามเลขตัวถัง/คลังสินค้าที่ระบุ"],
                    "warnings": warnings,
                    "checks": checks,
                }
            tot_qty = int(im1["qt1"] or 0) * wcnv + int(im1["qt2"] or 0)
            ord_qty = int(ord_row["qo1"] or 0) * wcnv + int(ord_row["qo2"] or 0)
            rem_qty = tot_qty - ord_qty
            checks["stock_qty"] = tot_qty
            if rem_qty < 0:
                checks["stock_ok"] = False
                return {
                    "valid": False,
                    "errors": [f"จำนวนสต็อกคงเหลือไม่เพียงพอ (คงเหลือ {tot_qty} คัน)"],
                    "warnings": warnings,
                    "checks": checks,
                }

    return {
        "valid": True,
        "errors": [],
        "warnings": warnings,
        "checks": checks,
    }


def get_order_detail(
    db: Session,
    order_no: int,
    order_year: Optional[int] = None,
    company_code: Optional[str] = None,
    branch_code: Optional[str] = None,
    approval_date: Optional[str] = None,
) -> Dict[str, Any]:
    cust_name_expr = _customer_name_sql("o")
    key_conds = ['o."ORDOT5" = :ord', 'o."SEQOT5" = 0', 'TRIM(o."DCDOT5") = \'102\'']
    key_params: Dict[str, Any] = {"ord": order_no}
    if order_year is not None:
        key_conds.append('o."YAROT5" = :yar')
        key_params["yar"] = int(order_year)
    if company_code:
        key_conds.append('TRIM(o."CMPOT5") = :cmp')
        key_params["cmp"] = company_code.strip()
    if branch_code:
        key_conds.append('TRIM(o."BRNOT5") = :brn')
        key_params["brn"] = branch_code.strip()
    row = db.execute(text(f"""
        SELECT
            COALESCE(NULLIF(TRIM(o."STSOT5"), ''), 'A') AS status,
            o."YAROT5" AS order_year,
            o."ORDOT5" AS order_no,
            o."ODTOT5" AS order_date,
            TRIM(o."CMPOT5") AS company_code,
            TRIM(o."BRNOT5") AS branch_code,
            TRIM(o."DEPOT5") AS department_code,
            TRIM(o."CNOOT5") AS customer_code,
            {cust_name_expr} AS customer_name,
            COALESCE(TRIM(c."TA1CM1"), TRIM(m."AD1MAS"), '') AS customer_address1,
            COALESCE(TRIM(c."TA2CM1"), TRIM(m."AD2MAS"), '') AS customer_address2,
            COALESCE(TRIM(m."PHNMAS"), '') AS customer_phone,
            COALESCE(TRIM(e."CDNECI"), '') AS customer_tax_id,
            TRIM(o."PRDOT5") AS model_code,
            COALESCE(TRIM(p."TN1PM1"), TRIM(o."PRDOT5")) AS model_name,
            TRIM(o."COLOT5") AS color_code,
            COALESCE(TRIM(col."TNMCDE"), '') AS color_name,
            TRIM(o."SEROT5") AS chassis_no,
            TRIM(o."STYOT5") AS engine_no,
            TRIM(o."WHSOT5") AS warehouse,
            COALESCE(TRIM(wh."TNMCDE"), '') AS warehouse_name,
            COALESCE(o."QO1OT5", 1) AS qty_car,
            COALESCE(o."UP1OT5", 0) AS unit_price,
            COALESCE(o."PDCOT5", 0) AS discount_pct,
            COALESCE(o."PDAOT5", 0) AS discount_amount,
            COALESCE(o."NETOT5", 0) AS net_amount,
            COALESCE(o."TAXOT5", 0) AS tax_amount,
            COALESCE(o."DWTOT5", 0) AS down_payment,
            COALESCE(o."PPYOT5", 0) AS finance_amount,
            TRIM(o."STPOT5") AS sale_type,
            TRIM(o."FCDOT5") AS finance_code,
            COALESCE(TRIM(fc."TNMCM1"), '') AS finance_name,
            COALESCE(o."NLEOT5", 0) AS terms_months,
            COALESCE(o."RATOT5", 0) AS interest_rate,
            COALESCE(o."PMMOT5", 0) AS monthly_payment,
            COALESCE(o."CRTOT5", 0) AS credit_days,
            COALESCE(om."CM1OM5", o."CM1OT5", 0) AS commission1,
            COALESCE(om."CM2OM5", o."CM2OT5", 0) AS commission2,
            COALESCE(o."CM1OT5", 0) AS other_expenses,
            COALESCE(o."CM2OT5", 0) AS red_plate_deposit,
            COALESCE(om."CM3OM5", 0) AS reg_fee,
            COALESCE(om."CM4OM5", 0) AS booking_deposit,
            COALESCE(om."CM5OM5", 0) AS insurance_fee,
            o."SMNOT5" AS salesman_code,
            COALESCE(NULLIF(TRIM(sm."MASFNM") || ' ' || TRIM(sm."MASLNM"), ' '), '') AS salesman_name,
            COALESCE(om."EPDOM5", o."EPDOT5", 0) AS delivery_date,
            COALESCE(NULLIF(TRIM(om."APPOM5"), ''), NULLIF(TRIM(o."APPOT5"), ''), 'N') AS app_flag,
            COALESCE(om."APDOM5", o."APDOT5", 0) AS approved_date,
            COALESCE(NULLIF(TRIM(om."USROM5"), ''), TRIM(o."USROT5"), '') AS approved_by,
            COALESCE(om."APNOM5", o."APNOT5", 0) AS approval_no,
            COALESCE(NULLIF(TRIM(om."REJOM5"), ''), TRIM(o."REJOT5"), '') AS reject_code,
            COALESCE(NULLIF(TRIM(om."PRTOM5"), ''), TRIM(o."PRTOT5"), 'N') AS print_status,
            COALESCE(NULLIF(TRIM(om."NT1OM5"), ''), TRIM(o."NT1OT5"), '') AS note1,
            COALESCE(NULLIF(TRIM(om."NT2OM5"), ''), TRIM(o."NT2OT5"), '') AS note2,
            COALESCE(NULLIF(TRIM(om."NT3OM5"), ''), TRIM(o."NT3OT5"), '') AS note3
        FROM iszdta."BIKOT5" o
        LEFT JOIN iszdta."BIKOM5" om ON om."ORDOM5" = o."ORDOT5" AND om."SEQOM5" = 0
            AND om."YAROM5" = o."YAROT5" AND TRIM(om."DCDOM5") = TRIM(o."DCDOT5")
            AND TRIM(om."CMPOM5") = TRIM(o."CMPOT5") AND TRIM(om."BRNOM5") = TRIM(o."BRNOT5")
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(o."CNOOT5") = TRIM(c."CNOCM1")
        LEFT JOIN iszdta."BIKMAS" m ON m."EPNMAS" = CAST(NULLIF(REGEXP_REPLACE(SUBSTRING(TRIM(o."CNOOT5"), 2), '[^0-9]', '', 'g'), '') AS NUMERIC)
        LEFT JOIN iszdta."BIKECI" e ON e."EPNECI" = m."EPNMAS" AND (e."CDCECI" = '001' OR e."CDCECI" IS NULL)
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(o."PRDOT5") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKCDE" col ON col."CIDCDE" = 'IC' AND TRIM(col."CNOCDE") = TRIM(o."COLOT5")
        LEFT JOIN iszdta."BIKCDE" wh ON wh."CIDCDE" = 'WH' AND TRIM(wh."CNOCDE") = TRIM(o."WHSOT5")
        LEFT JOIN iszdta."BIKCM1" fc ON TRIM(o."FCDOT5") = TRIM(fc."CNOCM1")
        LEFT JOIN iszdta."PAYMAS" sm ON o."SMNOT5" = sm."MASEPN"
        WHERE {' AND '.join(key_conds)}
        ORDER BY o."YAROT5" DESC
        LIMIT 1
    """), key_params).mappings().fetchone()

    if not row:
        raise HTTPException(status_code=404, detail=f"ไม่พบข้อมูลใบสั่งจองรถยนต์เลขที่ {order_no}")

    data = dict(row)
    data["order_no"] = int(data["order_no"] or 0)
    data["order_year"] = int(data["order_year"] or 0)
    data["order_date_formatted"] = format_as400_date(data.get("order_date"))
    data["delivery_date_formatted"] = format_as400_date(data.get("delivery_date"))
    data["approved_date_formatted"] = format_as400_date(data.get("approved_date"))
    for k in ("unit_price", "discount_pct", "discount_amount", "net_amount", "tax_amount",
              "down_payment", "finance_amount", "monthly_payment", "interest_rate",
              "commission1", "commission2",
              "other_expenses", "red_plate_deposit", "reg_fee", "booking_deposit", "insurance_fee"):
        data[k] = float(data.get(k) or 0)
    qty_car = float(data.pop("qty_car", 1) or 1)
    data["sale_price"] = round(qty_car * data["unit_price"], 2)
    # AS/400 CRM230 HDR03 L967: NET# SUB DWAMT# BGAMT#
    data["finance_amount"] = (
        max(0.0, round(data["net_amount"] - data["down_payment"], 2))
        if (data.get("sale_type") or "").strip() == "F"
        else 0.0
    )
    raw_rej = (data.get("reject_code") or "").strip()
    data["reject_code"] = "" if raw_rej in ("", "N") else raw_rej
    app_dt_preview = parse_date_to_as400(approval_date) if approval_date else None
    data["next_approval_no"] = preview_next_doc_no_from_biknb1(
        db, data["company_code"], data["branch_code"], "115", app_dt_preview or get_today_yymmdd()
    )
    data["default_note1"] = "แถมทะเบียน ประกันภัยชั้น 1"
    data["default_note2"] = "อุปกรณ์ตกแต่งมูลค่า"
    data["terms_months"] = int(data.get("terms_months") or 0)
    data["credit_days"] = int(data.get("credit_days") or 0)
    data["approval_no"] = int(data.get("approval_no") or 0)
    data["is_approved"] = data.get("app_flag") == "Y"
    data["is_printed"] = data.get("print_status") == "Y"

    # Accessories (SCRDA01 / SF1DSP L1409-1425)
    acc_rows = db.execute(text("""
        SELECT "SEQOT5" AS seq_no, TRIM("FPDOT5") AS item_code,
               COALESCE(TRIM(pm."TN1PM1"), TRIM("FPDOT5")) AS item_name,
               COALESCE("FQ1OT5", 0) AS qty1, COALESCE("FQ2OT5", 0) AS qty2,
               COALESCE("FU1OT5", 0) AS unit_price1, COALESCE("FU2OT5", 0) AS unit_price2,
               COALESCE("FDSOT5", 0) AS disc_pct, COALESCE("FPAOT5", 0) AS disc_amt,
               TRIM("FGDOT5") AS is_free_raw,
               TRIM("FWHOT5") AS warehouse, COALESCE(TRIM("STSOT5"), 'A') AS status
        FROM iszdta."BIKOT5" a
        LEFT JOIN iszdta."BIKPM1" pm ON TRIM(a."FPDOT5") = TRIM(pm."ITNPM1")
        WHERE a."YAROT5" = :yar AND TRIM(a."CMPOT5") = :cmp AND TRIM(a."BRNOT5") = :brn
          AND TRIM(a."DCDOT5") = '102' AND a."ORDOT5" = :ord AND a."SEQOT5" > 0
        ORDER BY a."SEQOT5" ASC
    """), {"yar": data["order_year"], "cmp": data["company_code"], "brn": data["branch_code"], "ord": order_no}).mappings().fetchall()
    accessories = []
    for a in acc_rows:
        q1 = float(a["qty1"] or 0)
        q2 = float(a["qty2"] or 0)
        u1 = float(a["unit_price1"] or 0)
        u2 = float(a["unit_price2"] or 0)
        disc_pct = float(a["disc_pct"] or 0)
        disc_amt = float(a["disc_amt"] or 0)
        gross = q1 * u1 + q2 * u2
        total_amt = round(gross - (gross * disc_pct / 100.0), 2) if disc_amt == 0 else round(gross - disc_amt, 2)
        accessories.append({
            "seq_no": int(a["seq_no"] or 0),
            "item_code": a["item_code"] or "",
            "item_name": a["item_name"] or "",
            "qty1": q1,
            "qty2": q2,
            "unit_price1": u1,
            "unit_price2": u2,
            "total_amount": total_amt,
            "is_free": (a["is_free_raw"] or "") == "Y",
            "warehouse": a["warehouse"] or "",
            "status": a["status"] or "A",
        })
    data["accessories"] = accessories

    # Expenses & Other Income (IDFSFL / PRCSFL L1650-1672)
    exp_rows = db.execute(text("""
        SELECT e."SEQEXP" AS seq_no, TRIM(e."CDCEXP") AS code,
               COALESCE(TRIM(c."TNMCDE"), TRIM(e."CDCEXP")) AS name,
               COALESCE(e."AMTEXP", 0) AS amount,
               TRIM(COALESCE(e."TP1EXP", '')) AS tp1,
               TRIM(COALESCE(e."TP2EXP", '')) AS tp2,
               TRIM(COALESCE(e."DCREXP", '')) AS dc_flag
        FROM iszdta."BIKEXP" e
        LEFT JOIN iszdta."BIKCDE" c ON TRIM(c."CIDCDE") = 'ET' AND TRIM(c."CNOCDE") = TRIM(e."CDCEXP")
        WHERE e."YAREXP" = :yar AND TRIM(e."CMPEXP") = :cmp AND TRIM(e."BRNEXP") = :brn
          AND TRIM(e."DCDEXP") = '102' AND e."ORDEXP" = :ord
        ORDER BY e."SEQEXP" ASC
    """), {"yar": data["order_year"], "ord": order_no, "cmp": data["company_code"], "brn": data["branch_code"]}).mappings().fetchall()
    data["bikexp_items"] = [{
        "seq_no": int(r["seq_no"] or 0),
        "code": r["code"] or "",
        "name": r["name"] or "",
        "amount": float(r["amount"] or 0),
        "payer_name": "ลูกค้า" if r["tp1"] == "1" else ("บริษัท" if r["tp1"] == "2" else "TMT"),
        "receiver_name": "บริษัท" if r["tp2"] == "1" else "ไฟแนนซ์",
        "dc_flag": r["dc_flag"] or "",
    } for r in exp_rows]

    # Deposits / Advance Receipts (BIKAM5 DCDAM5 IN ('171','172'))
    dep_rows = db.execute(text(f"""
        SELECT "DNOAM5" AS doc_no, "IDTAM5" AS doc_date, COALESCE("AMTAM5", 0) AS amount,
               TRIM("TYPAM5") AS pay_type, TRIM("BNKAM5") AS bank_code,
               '' AS cheque_no, TRIM("NTEAM5") AS narration
        FROM iszdta."BIKAM5"
        WHERE TRIM("CMPAM5") = :cmp AND TRIM("BRNAM5") = :brn
          AND TRIM("CNOAM5") = :cno AND TRIM("RDNAM5") = :ord_str
          AND TRIM("DCDAM5") IN ('171', '172')
          AND {active_sql('"STSAM5"')}
        ORDER BY "IDTAM5" ASC, "DNOAM5" ASC
    """), {
        "cmp": data["company_code"],
        "brn": data["branch_code"],
        "cno": data["customer_code"],
        "ord_str": str(order_no),
    }).mappings().fetchall()
    data["deposits"] = [{
        "doc_no": int(r["doc_no"] or 0),
        "doc_date_formatted": format_as400_date(r["doc_date"]),
        "amount": float(r["amount"] or 0),
        "pay_type": r["pay_type"] or "",
        "bank_code": r["bank_code"] or "",
        "cheque_no": r["cheque_no"] or "",
        "narration": r["narration"] or "",
    } for r in dep_rows]

    # Linked GL & Accounting Docs when approved
    gl_rows = []
    if data["approval_no"] > 0:
        app_dt_int = int(data.get("approved_date") or 0)
        app_yar = int(str(app_dt_int).zfill(6)[:2]) if app_dt_int > 0 else data["order_year"]
        gl_rows = db.execute(text(f"""
            SELECT g."SEQGT1" AS seq_no, COALESCE(NULLIF(TRIM(g."STSGT1"), ''), 'A') AS status,
                   CONCAT(TRIM(g."AGPGT1"), TRIM(g."ASGGT1"), TRIM(g."ATPGT1"), TRIM(g."ARNGT1")) AS account_code,
                   COALESCE(TRIM(ac."TNMAC1"), '') AS account_name,
                   TRIM(g."DCRGT1") AS dc_flag,
                   COALESCE(g."AMTGT1", 0) AS amount,
                   TRIM(g."NARGT1") AS narration
            FROM iszdta."GSKGT1" g
            LEFT JOIN iszdta."GSKAC1" ac
              ON TRIM(ac."CMPAC1") = TRIM(g."CMPGT1")
             AND TRIM(ac."AGPAC1") = TRIM(g."AGPGT1")
             AND TRIM(ac."ASGAC1") = TRIM(g."ASGGT1")
             AND TRIM(ac."ATPAC1") = TRIM(g."ATPGT1")
             AND TRIM(ac."ARNAC1") = TRIM(g."ARNGT1")
            WHERE g."YARGT1" = :yar AND TRIM(g."CMPGT1") = :cmp AND TRIM(g."BRNGT1") = :brn
              AND TRIM(g."DCDGT1") = '416' AND g."DNOGT1" = :app_no
              AND {active_sql('g."STSGT1"')}
            ORDER BY g."SEQGT1" ASC
        """), {
            "yar": app_yar,
            "cmp": data["company_code"],
            "brn": data["branch_code"],
            "app_no": data["approval_no"],
        }).mappings().fetchall()
    data["gl_entries"] = [{
        "seq_no": int(r["seq_no"] or 0),
        "account_code": r["account_code"] or "",
        "account_name": r["account_name"] or "",
        "dc_flag": r["dc_flag"] or "D",
        "amount": float(r["amount"] or 0),
        "narration": r["narration"] or "",
    } for r in gl_rows]

    data["chk04"] = validate_chk04(
        db, order_no, "Y", "", get_today_yymmdd(),
        order_year=data["order_year"], company_code=data["company_code"], branch_code=data["branch_code"],
    )
    return data


def _insert_gl_line(
    db: Session,
    yar: int, prd: int, cmp_c: str, brn_c: str, dcd: str, dno: int, seq: int,
    ddt: int, nar: str, rvc: str, rcd: str, rno: str, rsq: int, pfx: str,
    agp: str, asg: str, atp: str, arn: str, dcr: str, amt: float, chq: str, usr: str,
) -> None:
    now = datetime.datetime.now()
    udt = int(now.strftime("%y%m%d"))
    tim = int(now.strftime("%H%M%S"))
    params = {
        "yar": yar, "prd": prd, "cmp": cmp_c, "brn": brn_c, "dcd": dcd, "dno": dno, "seq": seq,
        "ddt": ddt, "nar": nar[:40], "rvc": rvc[:7], "rcd": rcd, "rno": rno[:15], "rsq": rsq,
        "pfx": pfx[:4], "agp": agp, "asg": asg, "atp": atp, "arn": arn, "dcr": dcr,
        "amt": round(amt, 2), "chq": chq[:10], "usr": usr[:10], "udt": udt, "tim": tim,
    }
    db.execute(text("""
        INSERT INTO iszdta."GSKGT1" (
            "STSGT1", "YARGT1", "CMPGT1", "BRNGT1", "PRDGT1", "DCDGT1", "DNOGT1", "SEQGT1",
            "BATGT1", "DDTGT1", "NARGT1", "RVCGT1", "RCDGT1", "RNOGT1", "RSQGT1", "RDTGT1",
            "PFXGT1", "AGPGT1", "ASGGT1", "ATPGT1", "ARNGT1", "DCRGT1", "AMTGT1",
            "CHQGT1", "BNOGT1", "VATGT1", "LNKGT1", "USRGT1", "UDTGT1", "TIMGT1"
        ) VALUES (
            'A', :yar, :cmp, :brn, :prd, :dcd, :dno, :seq,
            0, :ddt, :nar, :rvc, :rcd, :rno, :rsq, :ddt,
            :pfx, :agp, :asg, :atp, :arn, :dcr, :amt,
            :chq, 0, 'N', 'N', :usr, :udt, :tim
        )
    """), params)
    db.execute(text("""
        INSERT INTO iszdta."GSKGMM" (
            "STSGMM", "YARGMM", "CMPGMM", "BRNGMM", "PRDGMM", "DCDGMM", "DNOGMM", "SEQGMM",
            "BATGMM", "NARGMM", "RVCGMM", "RCDGMM", "RNOGMM", "RSQGMM", "RDTGMM",
            "AGPGMM", "ASGGMM", "ATPGMM", "ARNGMM", "DDTGMM", "PFXGMM", "DCRGMM", "AMTGMM",
            "CHQGMM", "BNOGMM", "VATGMM", "LNKGMM", "USRGMM", "UDTGMM", "TIMGMM"
        ) VALUES (
            'A', :yar, :cmp, :brn, :prd, :dcd, :dno, :seq,
            0, :nar, :rvc, :rcd, :rno, :rsq, :ddt,
            :agp, :asg, :atp, :arn, :ddt, :pfx, :dcr, :amt,
            :chq, 0, 'N', 'N', :usr, :udt, :tim
        )
    """), params)


def approve_order(
    db: Session,
    order_no: int,
    app_flag: str = "Y",
    rej_code: str = "",
    approval_date: Optional[str] = None,
    approved_by: str = "Admin",
    note1: str = "",
    note2: str = "",
    note3: str = "",
    allow_override: bool = False,
    order_year: Optional[int] = None,
    company_code: Optional[str] = None,
    branch_code: Optional[str] = None,
) -> Dict[str, Any]:
    date_int = parse_date_to_as400(approval_date) if approval_date else get_today_yymmdd()
    if not date_int:
        raise HTTPException(status_code=400, detail="รูปแบบวันที่อนุมัติไม่ถูกต้อง")

    val = validate_chk04(
        db, order_no, app_flag, rej_code, date_int,
        order_year=order_year, company_code=company_code, branch_code=branch_code,
    )
    if not val["valid"]:
        raise HTTPException(status_code=400, detail=" / ".join(val["errors"]))

    return post_car_sale_approval(
        db=db,
        order_no=order_no,
        app_flag=app_flag,
        rej_code=rej_code,
        approval_date=date_int,
        approved_by=approved_by,
        note1=note1,
        note2=note2,
        note3=note3,
        order_year=order_year,
        company_code=company_code,
        branch_code=branch_code,
        check_min_price=False,
        queue_print=False,
        commit=True,
    )


def cancel_approval(
    db: Session,
    order_no: int,
    cancelled_by: str = "Admin",
    note1: str = "",
    note2: str = "",
    note3: str = "",
    order_year: Optional[int] = None,
    company_code: Optional[str] = None,
    branch_code: Optional[str] = None,
) -> Dict[str, Any]:
    return cancel_car_sale_approval(
        db=db,
        order_no=order_no,
        release_date=get_today_yymmdd(),
        cancelled_by=cancelled_by,
        note1=note1,
        note2=note2,
        note3=note3,
        order_year=order_year,
        company_code=company_code,
        branch_code=branch_code,
        require_approved=True,
        require_after_app_date=False,
        commit=True,
    )


def mark_printed(
    db: Session,
    order_no: int,
    order_year: Optional[int] = None,
    company_code: Optional[str] = None,
    branch_code: Optional[str] = None,
) -> Dict[str, Any]:
    conds_ot = ['"ORDOT5" = :ord', 'TRIM("DCDOT5") = \'102\'']
    conds_om = ['"ORDOM5" = :ord', 'TRIM("DCDOM5") = \'102\'']
    params: Dict[str, Any] = {"ord": order_no}
    if order_year is not None:
        conds_ot.append('"YAROT5" = :yar')
        conds_om.append('"YAROM5" = :yar')
        params["yar"] = int(order_year)
    if company_code:
        conds_ot.append('TRIM("CMPOT5") = :cmp')
        conds_om.append('TRIM("CMPOM5") = :cmp')
        params["cmp"] = company_code.strip()
    if branch_code:
        conds_ot.append('TRIM("BRNOT5") = :brn')
        conds_om.append('TRIM("BRNOM5") = :brn')
        params["brn"] = branch_code.strip()
    db.execute(text(f'UPDATE iszdta."BIKOT5" SET "PRTOT5" = \'Y\' WHERE {" AND ".join(conds_ot)}'), params)
    db.execute(text(f'UPDATE iszdta."BIKOM5" SET "PRTOM5" = \'Y\' WHERE {" AND ".join(conds_om)}'), params)
    db.commit()
    return {"success": True, "order_no": order_no, "is_printed": True}
