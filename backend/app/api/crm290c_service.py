"""
CRM290C Service — บันทึกการปล่อยอนุมัติขายรถยนต์ ที่ไม่ผ่านเงื่อนไข
Blueprint: AS/400 ISZLIB/CARSRC (CRM290, CRM290C)
Tables: iszdta.BIKOM5, BIKOT5, BIKNB1, BIKCDE, BIKIM1, BIKIM2, BIKIT1, BIKST3, BIKAM1, BIKAM2, BIKAM4, BIKAM5, BIKYM1, BIKSV1, BIKPV1, GSKGT1, GSKGMM, BIKSPP
"""
import datetime
from typing import Any, Dict, List, Optional, Tuple
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session


def format_as400_date(num_date: Optional[Any]) -> str:
    """Format YYMMDD or YYYYMMDD numeric date to DD/MM/YY."""
    if not num_date or int(num_date or 0) == 0:
        return ""
    s = str(int(num_date)).zfill(6)
    if len(s) == 6:
        return f"{s[4:6]}/{s[2:4]}/{s[0:2]}"
    if len(s) == 8:
        return f"{s[6:8]}/{s[4:6]}/{s[2:4]}"
    return str(num_date)


def parse_date_to_yymmdd(date_str: Optional[str]) -> Optional[int]:
    """Parse DD/MM/YY, DD/MM/YYYY, YYYY-MM-DD, or YYMMDD into integer YYMMDD."""
    if not date_str:
        return None
    s = str(date_str).strip()
    if not s:
        return None
    if s.isdigit() and len(s) == 6:
        return int(s)
    if "/" in s:
        parts = s.split("/")
        if len(parts) == 3:
            dd, mm, yy = parts[0].zfill(2), parts[1].zfill(2), parts[2]
            if len(yy) == 4:
                y_int = int(yy)
                if y_int > 2400:
                    y_int -= 543
                yy = str(y_int)[-2:]
            return int(f"{yy.zfill(2)}{mm}{dd}")
    if "-" in s:
        parts = s.split("-")
        if len(parts) == 3 and len(parts[0]) == 4:
            yy, mm, dd = parts[0][2:4], parts[1].zfill(2), parts[2][:2].zfill(2)
            return int(f"{yy}{mm}{dd}")
    return None


def parse_yymmdd_to_ddmmyy_int(yymmdd: int) -> int:
    s = str(yymmdd).zfill(6)
    return int(f"{s[4:6]}{s[2:4]}{s[0:2]}")


def get_lock_date_yymmdd(db: Session) -> Optional[int]:
    """AS/400 RTN002: Check BIKCDE FMTCDE='1', CIDCDE='DA', CNOCDE='102' (VA1CDE DDMMYY -> YYMMDD)."""
    row = db.execute(text("""
        SELECT "VA1CDE" FROM iszdta."BIKCDE"
        WHERE "FMTCDE" = '1' AND "CIDCDE" = 'DA' AND TRIM("CNOCDE") = '102'
        LIMIT 1
    """)).fetchone()
    if not row or not row[0]:
        return None
    va1 = int(row[0])
    s = str(va1).zfill(6)
    # VA1CDE is DDMMYY (e.g. 160626 -> 260616)
    return int(f"{s[4:6]}{s[2:4]}{s[0:2]}")


def next_approval_no_from_biknb1(
    db: Session, cmp_code: str, brn_code: str, month: int, year_2d: int
) -> int:
    """
    AS/400 ADDVOU: Lock and increment monthly running number in iszdta."BIKNB1"
    for DCDNB1 = '115' using column N01NB1..N12NB1. Never uses SELECT MAX + 1.
    """
    if month < 1 or month > 12:
        raise HTTPException(status_code=400, detail="งวดเดือนไม่ถูกต้อง (ต้องอยู่ระหว่าง 01 ถึง 12)")
    col = f"N{month:02d}NB1"
    row = db.execute(text(f"""
        SELECT "{col}" FROM iszdta."BIKNB1"
        WHERE TRIM("CMPNB1") = :cmp
          AND TRIM("BRNNB1") = :brn
          AND TRIM("DCDNB1") = '115'
          AND "YARNB1" = :yar
        FOR UPDATE
    """), {"cmp": cmp_code.strip(), "brn": brn_code.strip(), "yar": year_2d}).fetchone()

    if row is None:
        next_no = month * 10000 + 1
        cols_vals = {f"N{m:02d}NB1": (next_no if m == month else m * 10000) for m in range(1, 13)}
        db.execute(text("""
            INSERT INTO iszdta."BIKNB1" (
                "STSNB1", "CMPNB1", "BRNNB1", "DCDNB1", "YARNB1",
                "N01NB1", "N02NB1", "N03NB1", "N04NB1", "N05NB1", "N06NB1",
                "N07NB1", "N08NB1", "N09NB1", "N10NB1", "N11NB1", "N12NB1"
            ) VALUES (
                'A', :cmp, :brn, '115', :yar,
                :N01NB1, :N02NB1, :N03NB1, :N04NB1, :N05NB1, :N06NB1,
                :N07NB1, :N08NB1, :N09NB1, :N10NB1, :N11NB1, :N12NB1
            )
        """), {"cmp": cmp_code.strip(), "brn": brn_code.strip(), "yar": year_2d, **cols_vals})
        return next_no

    curr_val = int(row[0] or (month * 10000))
    next_no = curr_val + 1
    db.execute(text(f"""
        UPDATE iszdta."BIKNB1"
        SET "{col}" = :next_no
        WHERE TRIM("CMPNB1") = :cmp
          AND TRIM("BRNNB1") = :brn
          AND TRIM("DCDNB1") = '115'
          AND "YARNB1" = :yar
    """), {"next_no": next_no, "cmp": cmp_code.strip(), "brn": brn_code.strip(), "yar": year_2d})
    return next_no


def get_master_options(db: Session) -> Dict[str, Any]:
    """Fetch companies (CM), branches (BN), reject reasons (RS), lock date (DA/102)."""
    cm_rows = db.execute(text("""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name
        FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'CM' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
          AND ("STSCDE" IS NULL OR "STSCDE" = 'A')
        ORDER BY TRIM("CNOCDE")
    """)).mappings().all()

    bn_rows = db.execute(text("""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name
        FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'BN' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
          AND ("STSCDE" IS NULL OR "STSCDE" = 'A')
        ORDER BY TRIM("CNOCDE")
    """)).mappings().all()

    rs_rows = db.execute(text("""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name
        FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'RS' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
          AND ("STSCDE" IS NULL OR "STSCDE" = 'A')
        ORDER BY TRIM("CNOCDE")
    """)).mappings().all()

    lock_yymmdd = get_lock_date_yymmdd(db)
    now = datetime.datetime.now()
    return {
        "companies": [{"code": r["code"], "name": r["name"]} for r in cm_rows],
        "branches": [
            {
                "company_code": r["code"][:2],
                "code": r["code"][2:4] if len(r["code"]) >= 4 else r["code"],
                "full_code": r["code"],
                "name": r["name"],
            }
            for r in bn_rows
        ],
        "reject_reasons": [{"code": r["code"], "name": r["name"]} for r in rs_rows],
        "lock_date_formatted": format_as400_date(lock_yymmdd) if lock_yymmdd else "",
        "lock_date_yymmdd": lock_yymmdd,
        "current_period": now.strftime("%m%y"),
    }


def _check_release_blocked(db: Session, cmp_code: str, brn_code: str, app_no: int, sale_type: str, chassis_no: str, app_date: int) -> Optional[str]:
    """
    AS/400 RTN002 *IN04:
    - If Finance ('F'): check BIKAM1 (DCDAM1='115', STSAM1='A') if PRTAM1='N' or AMTAM1 != BALAM1 -> blocked (0332)
    - If Cash ('S'): check BIKAM2 (RDNAM2 = app_no) -> if settled -> blocked (0332)
    """
    if not app_no or app_no <= 0:
        return None
    if sale_type == "F":
        am1 = db.execute(text("""
            SELECT "PRTAM1", COALESCE("AMTAM1", 0) AS amt, COALESCE("BALAM1", 0) AS bal
            FROM iszdta."BIKAM1"
            WHERE TRIM("CMPAM1") = :cmp AND TRIM("BRNAM1") = :brn
              AND TRIM("DCDAM1") = '115'
              AND ("STSAM1" IS NULL OR "STSAM1" = 'A')
              AND (TRIM("DNOAM1") = :app_str OR (TRIM("SERAM1") = :ser AND "YARAM1" = :yar))
            LIMIT 1
        """), {
            "cmp": cmp_code, "brn": brn_code, "app_str": str(app_no),
            "ser": chassis_no, "yar": int(str(app_date).zfill(6)[:2]) if app_date else 0,
        }).mappings().fetchone()
        if am1:
            if (am1["PRTAM1"] or "").strip() == "N" or float(am1["amt"]) != float(am1["bal"]):
                return "เอกสารตั้งหนี้ถูกชำระหรือตัดยอดแล้ว ไม่สามารถปล่อยอนุมัติได้"
    elif sale_type == "S":
        am2 = db.execute(text("""
            SELECT 1 FROM iszdta."BIKAM2"
            WHERE TRIM("CMPAM2") = :cmp AND TRIM("BRNAM2") = :brn
              AND TRIM("RDNAM2") = :app_str
              AND ("STSAM2" IS NULL OR "STSAM2" = 'A')
            LIMIT 1
        """), {"cmp": cmp_code, "brn": brn_code, "app_str": str(app_no)}).fetchone()
        if am2:
            return "มีการรับชำระเงินขายสดแล้ว ไม่สามารถปล่อยอนุมัติได้"
    return None


def list_orders(
    db: Session,
    search: Optional[str] = None,
    doc_status: str = "ALL",
    action_mode: str = "ALL",
    approval_status: str = "ALL",
    company_code: str = "99",
    branch_code: str = "ALL",
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    page: int = 1,
    limit: int = 100,
) -> Dict[str, Any]:
    """List Car Sales Orders from iszdta.BIKOM5 (SEQOM5 = 0) for CRM290C."""
    conditions = ['o."SEQOM5" = 0']
    params: Dict[str, Any] = {}

    if company_code and company_code != "ALL":
        conditions.append('TRIM(o."CMPOM5") = :cmp')
        params["cmp"] = company_code.strip()

    if branch_code and branch_code != "ALL":
        conditions.append('TRIM(o."BRNOM5") = :brn')
        params["brn"] = branch_code.strip()

    if doc_status == "A":
        conditions.append('(o."STSOM5" IS NULL OR o."STSOM5" IN (\'A\', \' \'))')
    elif doc_status == "C":
        conditions.append('o."STSOM5" IN (\'C\', \'I\')')

    if approval_status == "Y":
        conditions.append('TRIM(o."APPOM5") = \'Y\'')
    elif approval_status == "N":
        conditions.append('(o."APPOM5" IS NULL OR TRIM(o."APPOM5") != \'Y\')')

    if action_mode == "RELEASE":
        conditions.append('(o."STSOM5" IS NULL OR o."STSOM5" IN (\'A\', \' \')) AND TRIM(o."APPOM5") = \'Y\'')
    elif action_mode == "APPROVE":
        conditions.append('(o."STSOM5" IS NULL OR o."STSOM5" IN (\'A\', \' \')) AND (o."APPOM5" IS NULL OR TRIM(o."APPOM5") != \'Y\')')

    f_num = parse_date_to_yymmdd(date_from)
    if f_num is not None:
        conditions.append('o."ODTOM5" >= :date_from')
        params["date_from"] = f_num

    t_num = parse_date_to_yymmdd(date_to)
    if t_num is not None:
        conditions.append('o."ODTOM5" <= :date_to')
        params["date_to"] = t_num

    if search and search.strip():
        s = f"%{search.strip()}%"
        conditions.append("""
            (CAST(o."ORDOM5" AS TEXT) ILIKE :s
             OR LPAD(CAST(o."ORDOM5" AS TEXT), 6, '0') ILIKE :s
             OR CAST(COALESCE(o."APNOM5", 0) AS TEXT) ILIKE :s
             OR o."CNOOM5" ILIKE :s
             OR o."PRDOM5" ILIKE :s
             OR o."SEROM5" ILIKE :s
             OR o."STYOM5" ILIKE :s
             OR COALESCE(c."TNMCM1", '') ILIKE :s
             OR COALESCE(p."TN1PM1", '') ILIKE :s
             OR COALESCE(sm."MASFNM", '') ILIKE :s
             OR COALESCE(sm."MASLNM", '') ILIKE :s)
        """)
        params["s"] = s

    where_sql = " AND ".join(conditions)
    rows = db.execute(text(f"""
        SELECT
            COALESCE(NULLIF(TRIM(o."STSOM5"), ''), 'A') AS status,
            o."YAROM5" AS order_year,
            o."ORDOM5" AS order_no,
            o."ODTOM5" AS order_date,
            TRIM(o."CMPOM5") AS company_code,
            TRIM(o."BRNOM5") AS branch_code,
            TRIM(o."DEPOM5") AS department_code,
            TRIM(o."CNOOM5") AS customer_code,
            COALESCE(
                NULLIF(TRIM(c."TNMCM1"), ''),
                NULLIF(TRIM(CONCAT(
                    CASE WHEN m."PREMAS" = '1' THEN 'นาย' WHEN m."PREMAS" = '2' THEN 'นาง' WHEN m."PREMAS" = '3' THEN 'น.ส.' ELSE '' END,
                    m."FNMMAS", ' ', m."LNMMAS"
                )), ''),
                TRIM(o."CNOOM5")
            ) AS customer_name,
            TRIM(o."PRDOM5") AS model_code,
            COALESCE(TRIM(p."TN1PM1"), TRIM(o."PRDOM5")) AS model_name,
            TRIM(o."COLOM5") AS color_code,
            COALESCE(TRIM(col."TNMCDE"), '') AS color_name,
            TRIM(o."SEROM5") AS chassis_no,
            TRIM(o."STYOM5") AS engine_no,
            TRIM(o."WHSOM5") AS warehouse,
            COALESCE(o."UP1OM5", 0) AS unit_price,
            COALESCE(o."PDCOM5", 0) AS discount_pct,
            COALESCE(o."PDAOM5", 0) AS discount_amount,
            COALESCE(o."NETOM5", 0) AS net_amount,
            COALESCE(o."TAXOM5", 0) AS tax_amount,
            COALESCE(o."DWTOM5", 0) AS down_payment,
            TRIM(o."STPOM5") AS sale_type,
            TRIM(o."FCDOM5") AS finance_code,
            COALESCE(TRIM(fin."TNMCM1"), '') AS finance_name,
            COALESCE(o."NLEOM5", 0) AS terms_months,
            COALESCE(o."RATOM5", 0) AS interest_rate,
            COALESCE(o."PMMOM5", 0) AS monthly_payment,
            COALESCE(o."SMNOM5", 0) AS salesman_code,
            TRIM(CONCAT(COALESCE(sm."MASFNM", ''), ' ', COALESCE(sm."MASLNM", ''))) AS salesman_name,
            COALESCE(o."EDTOM5", 0) AS delivery_date,
            TRIM(COALESCE(o."APPOM5", 'N')) AS app_flag,
            COALESCE(o."APDOM5", 0) AS approved_date,
            COALESCE(o."APNOM5", 0) AS approval_no,
            TRIM(COALESCE(o."REJOM5", '')) AS reject_code,
            COALESCE(TRIM(rs."TNMCDE"), '') AS reject_reason,
            TRIM(COALESCE(o."USROM5", '')) AS approved_by,
            TRIM(COALESCE(o."NT1OM5", '')) AS note1,
            TRIM(COALESCE(o."NT2OM5", '')) AS note2,
            TRIM(COALESCE(o."NT3OM5", '')) AS note3,
            (SELECT COUNT(*) FROM iszdta."BIKOM5" sub WHERE sub."ORDOM5" = o."ORDOM5" AND sub."SEQOM5" > 0) AS accessories_count
        FROM iszdta."BIKOM5" o
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(o."CNOOM5") = TRIM(c."CNOCM1")
        LEFT JOIN iszdta."BIKMAS" m ON m."EPNMAS" = CAST(NULLIF(REGEXP_REPLACE(SUBSTRING(TRIM(o."CNOOM5"), 2), '[^0-9]', '', 'g'), '') AS NUMERIC)
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(o."PRDOM5") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKCDE" col ON col."CIDCDE" = 'IC' AND TRIM(col."CNOCDE") = TRIM(o."COLOM5")
        LEFT JOIN iszdta."BIKCM1" fin ON TRIM(o."FCDOM5") = TRIM(fin."CNOCM1")
        LEFT JOIN iszdta."BIKCDE" rs ON rs."CIDCDE" = 'RS' AND TRIM(rs."CNOCDE") = TRIM(o."REJOM5")
        LEFT JOIN iszdta."PAYMAS" sm ON o."SMNOM5" = sm."MASEPN"
        WHERE {where_sql}
        ORDER BY o."ODTOM5" DESC, o."ORDOM5" DESC
    """), params).mappings().all()

    items: List[Dict[str, Any]] = []
    approved_cnt = 0
    pending_cnt = 0
    total_net = 0.0

    for r in rows:
        is_app = (r["app_flag"] == "Y")
        is_active = r["status"] in ("A", "", None)
        app_no = int(r["approval_no"] or 0)
        block_reason = None
        if is_app and is_active:
            block_reason = _check_release_blocked(
                db, r["company_code"], r["branch_code"], app_no, r["sale_type"], r["chassis_no"], int(r["approved_date"] or 0)
            )
        can_approve = is_active and not is_app
        can_release = is_active and is_app and (block_reason is None)

        if is_app:
            approved_cnt += 1
        else:
            pending_cnt += 1
        total_net += float(r["net_amount"] or 0)

        items.append({
            **dict(r),
            "order_year": int(r["order_year"] or 0),
            "order_no": int(r["order_no"]),
            "order_date": int(r["order_date"] or 0),
            "order_date_formatted": format_as400_date(r["order_date"]),
            "unit_price": float(r["unit_price"] or 0),
            "discount_pct": float(r["discount_pct"] or 0),
            "discount_amount": float(r["discount_amount"] or 0),
            "net_amount": float(r["net_amount"] or 0),
            "tax_amount": float(r["tax_amount"] or 0),
            "down_payment": float(r["down_payment"] or 0),
            "interest_rate": float(r["interest_rate"] or 0),
            "monthly_payment": float(r["monthly_payment"] or 0),
            "salesman_code": int(r["salesman_code"] or 0),
            "terms_months": int(r["terms_months"] or 0),
            "delivery_date": int(r["delivery_date"] or 0),
            "delivery_date_formatted": format_as400_date(r["delivery_date"]),
            "is_approved": is_app,
            "approved_date": int(r["approved_date"] or 0),
            "approved_date_formatted": format_as400_date(r["approved_date"]),
            "approval_no": app_no,
            "can_approve": can_approve,
            "can_release": can_release,
            "release_block_reason": block_reason,
            "accessories_count": int(r["accessories_count"] or 0),
        })

    total = len(items)
    offset = max(0, (page - 1) * limit)
    return {
        "items": items[offset: offset + limit],
        "total": total,
        "approved_count": approved_cnt,
        "pending_count": pending_cnt,
        "total_net_amount": total_net,
        "page": page,
        "limit": limit,
    }


def get_order_detail(db: Session, order_no: int) -> Dict[str, Any]:
    """Fetch full order detail from BIKOM5, accessories, deposits (BIKAM4/5), expenses (BIKEXP), stock (BIKIM1)."""
    row = db.execute(text("""
        SELECT
            COALESCE(NULLIF(TRIM(o."STSOM5"), ''), 'A') AS status,
            o."YAROM5" AS order_year,
            o."ORDOM5" AS order_no,
            o."ODTOM5" AS order_date,
            TRIM(o."CMPOM5") AS company_code,
            TRIM(o."BRNOM5") AS branch_code,
            TRIM(o."DEPOM5") AS department_code,
            TRIM(o."CNOOM5") AS customer_code,
            COALESCE(
                NULLIF(TRIM(c."TNMCM1"), ''),
                NULLIF(TRIM(CONCAT(
                    CASE WHEN m."PREMAS" = '1' THEN 'นาย' WHEN m."PREMAS" = '2' THEN 'นาง' WHEN m."PREMAS" = '3' THEN 'น.ส.' ELSE '' END,
                    m."FNMMAS", ' ', m."LNMMAS"
                )), ''),
                TRIM(o."CNOOM5")
            ) AS customer_name,
            COALESCE(TRIM(c."TA1CM1"), TRIM(m."AD1MAS"), '') AS customer_address1,
            COALESCE(TRIM(c."TA2CM1"), TRIM(m."AD2MAS"), '') AS customer_address2,
            COALESCE(TRIM(m."PHNMAS"), '') AS customer_phone,
            TRIM(o."PRDOM5") AS model_code,
            COALESCE(TRIM(p."TN1PM1"), TRIM(o."PRDOM5")) AS model_name,
            COALESCE(TRIM(p."STKPM1"), 'Y') AS stock_control,
            COALESCE(p."UP1PM1", 0) AS min_unit_price,
            TRIM(o."COLOM5") AS color_code,
            COALESCE(TRIM(col."TNMCDE"), '') AS color_name,
            TRIM(o."SEROM5") AS chassis_no,
            TRIM(o."STYOM5") AS engine_no,
            TRIM(o."WHSOM5") AS warehouse,
            COALESCE(TRIM(wh."TNMCDE"), '') AS warehouse_name,
            COALESCE(o."UP1OM5", 0) AS unit_price,
            COALESCE(o."PDCOM5", 0) AS discount_pct,
            COALESCE(o."PDAOM5", 0) AS discount_amount,
            COALESCE(o."NETOM5", 0) AS net_amount,
            COALESCE(o."TAXOM5", 0) AS tax_amount,
            COALESCE(o."DWTOM5", 0) AS down_payment,
            COALESCE(o."PPYOM5", 0) AS finance_amount,
            TRIM(o."STPOM5") AS sale_type,
            TRIM(o."FCDOM5") AS finance_code,
            COALESCE(TRIM(fin."TNMCM1"), '') AS finance_name,
            COALESCE(o."NLEOM5", 0) AS terms_months,
            COALESCE(o."RATOM5", 0) AS interest_rate,
            COALESCE(o."PMMOM5", 0) AS monthly_payment,
            COALESCE(o."SMNOM5", 0) AS salesman_code,
            TRIM(CONCAT(COALESCE(sm."MASFNM", ''), ' ', COALESCE(sm."MASLNM", ''))) AS salesman_name,
            COALESCE(o."EDTOM5", 0) AS delivery_date,
            TRIM(COALESCE(o."APPOM5", 'N')) AS app_flag,
            COALESCE(o."APDOM5", 0) AS approved_date,
            COALESCE(o."APNOM5", 0) AS approval_no,
            TRIM(COALESCE(o."REJOM5", '')) AS reject_code,
            COALESCE(TRIM(rs."TNMCDE"), '') AS reject_reason,
            TRIM(COALESCE(o."USROM5", '')) AS approved_by,
            TRIM(COALESCE(o."NT1OM5", '')) AS note1,
            TRIM(COALESCE(o."NT2OM5", '')) AS note2,
            TRIM(COALESCE(o."NT3OM5", '')) AS note3,
            TRIM(COALESCE(o."NT4OM5", '')) AS note4,
            COALESCE(o."CM1OM5", 0) AS commission1,
            COALESCE(o."CM2OM5", 0) AS commission2
        FROM iszdta."BIKOM5" o
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(o."CNOOM5") = TRIM(c."CNOCM1")
        LEFT JOIN iszdta."BIKMAS" m ON m."EPNMAS" = CAST(NULLIF(REGEXP_REPLACE(SUBSTRING(TRIM(o."CNOOM5"), 2), '[^0-9]', '', 'g'), '') AS NUMERIC)
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(o."PRDOM5") = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKCDE" col ON col."CIDCDE" = 'IC' AND TRIM(col."CNOCDE") = TRIM(o."COLOM5")
        LEFT JOIN iszdta."BIKCDE" wh ON wh."CIDCDE" = 'WH' AND TRIM(wh."CNOCDE") = TRIM(o."WHSOM5")
        LEFT JOIN iszdta."BIKCM1" fin ON TRIM(o."FCDOM5") = TRIM(fin."CNOCM1")
        LEFT JOIN iszdta."BIKCDE" rs ON rs."CIDCDE" = 'RS' AND TRIM(rs."CNOCDE") = TRIM(o."REJOM5")
        LEFT JOIN iszdta."PAYMAS" sm ON o."SMNOM5" = sm."MASEPN"
        WHERE o."ORDOM5" = :ord AND o."SEQOM5" = 0
        LIMIT 1
    """), {"ord": order_no}).mappings().fetchone()

    if not row:
        raise HTTPException(status_code=404, detail=f"ไม่พบใบสั่งจองรถยนต์เลขที่ {order_no}")

    # Accessories (SCRDA02: SEQOM5 > 0)
    acc_rows = db.execute(text("""
        SELECT
            o."SEQOM5" AS seq_no,
            TRIM(o."FPDOM5") AS item_code,
            COALESCE(TRIM(p."TN1PM1"), TRIM(o."FPDOM5"), '') AS item_name,
            COALESCE(o."FQ1OM5", 0) AS qty1,
            COALESCE(o."FQ2OM5", 0) AS qty2,
            COALESCE(o."FU1OM5", 0) AS unit_cost1,
            COALESCE(o."FU2OM5", 0) AS unit_cost2,
            TRIM(COALESCE(o."FWHOM5", '')) AS warehouse,
            TRIM(COALESCE(o."STSOM5", 'A')) AS status
        FROM iszdta."BIKOM5" o
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(o."FPDOM5") = TRIM(p."ITNPM1")
        WHERE o."ORDOM5" = :ord AND o."SEQOM5" > 0
        ORDER BY o."SEQOM5"
    """), {"ord": order_no}).mappings().all()

    accessories = [
        {
            "seq_no": int(a["seq_no"]),
            "item_code": a["item_code"],
            "item_name": a["item_name"],
            "quantity": float(a["qty1"] or 0),
            "unit_price": float(a["unit_cost1"] or 0),
            "total_amount": float(a["qty1"] or 0) * float(a["unit_cost1"] or 0) + float(a["qty2"] or 0) * float(a["unit_cost2"] or 0),
            "is_free": float(a["unit_cost1"] or 0) == 0 and float(a["unit_cost2"] or 0) == 0,
            "warehouse": a["warehouse"],
            "status": a["status"],
        }
        for a in acc_rows
    ]

    # Expenses (IDSSFL: BIKEXP)
    exp_rows = db.execute(text("""
        SELECT
            TRIM(e."CDCEXP") AS code,
            COALESCE(TRIM(c."TNMCDE"), TRIM(e."CDCEXP")) AS name,
            COALESCE(e."AMTEXP", 0) AS amount,
            TRIM(COALESCE(e."DCREXP", '')) AS dcr
        FROM iszdta."BIKEXP" e
        LEFT JOIN iszdta."BIKCDE" c ON c."CIDCDE" = 'EC' AND TRIM(c."CNOCDE") = TRIM(e."CDCEXP")
        WHERE e."ORDEXP" = :ord AND TRIM(e."CMPEXP") = :cmp AND TRIM(e."BRNEXP") = :brn
        ORDER BY e."SEQEXP"
    """), {"ord": order_no, "cmp": row["company_code"], "brn": row["branch_code"]}).mappings().all()

    # Deposits / AR advances (BIKAM4)
    dep_rows = db.execute(text("""
        SELECT
            CAST("DNOAM4" AS TEXT) AS doc_no,
            "IDTAM4" AS doc_date,
            COALESCE("AMTAM4", 0) AS amount,
            COALESCE("BALAM4", 0) AS balance,
            "SEQAM4" AS seq_no
        FROM iszdta."BIKAM4"
        WHERE TRIM("CMPAM4") = :cmp AND TRIM("BRNAM4") = :brn
          AND "DNOAM4" = :ord
        ORDER BY "SEQAM4"
    """), {"ord": order_no, "cmp": row["company_code"], "brn": row["branch_code"]}).mappings().all()

    # Stock check (BIKIM1)
    im1 = db.execute(text("""
        SELECT COALESCE("QT1IM1", 0) AS qt1, COALESCE("QT2IM1", 0) AS qt2
        FROM iszdta."BIKIM1"
        WHERE TRIM("CMPIM1") = :cmp AND TRIM("ITNIM1") = :prd
          AND TRIM("COLIM1") = :col AND TRIM("SERIM1") = :ser AND TRIM("WHSIM1") = :whs
        LIMIT 1
    """), {
        "cmp": row["company_code"], "prd": row["model_code"],
        "col": row["color_code"], "ser": row["chassis_no"], "whs": row["warehouse"],
    }).mappings().fetchone()

    is_app = (row["app_flag"] == "Y")
    is_active = row["status"] in ("A", "", None)
    app_no = int(row["approval_no"] or 0)
    block_reason = None
    if is_app and is_active:
        block_reason = _check_release_blocked(
            db, row["company_code"], row["branch_code"], app_no, row["sale_type"], row["chassis_no"], int(row["approved_date"] or 0)
        )

    return {
        **dict(row),
        "order_year": int(row["order_year"] or 0),
        "order_no": int(row["order_no"]),
        "order_date": int(row["order_date"] or 0),
        "order_date_formatted": format_as400_date(row["order_date"]),
        "unit_price": float(row["unit_price"] or 0),
        "min_unit_price": float(row["min_unit_price"] or 0),
        "discount_pct": float(row["discount_pct"] or 0),
        "discount_amount": float(row["discount_amount"] or 0),
        "net_amount": float(row["net_amount"] or 0),
        "tax_amount": float(row["tax_amount"] or 0),
        "down_payment": float(row["down_payment"] or 0),
        "finance_amount": float(row["finance_amount"] or 0),
        "interest_rate": float(row["interest_rate"] or 0),
        "monthly_payment": float(row["monthly_payment"] or 0),
        "salesman_code": int(row["salesman_code"] or 0),
        "terms_months": int(row["terms_months"] or 0),
        "delivery_date": int(row["delivery_date"] or 0),
        "delivery_date_formatted": format_as400_date(row["delivery_date"]),
        "is_approved": is_app,
        "approved_date": int(row["approved_date"] or 0),
        "approved_date_formatted": format_as400_date(row["approved_date"]),
        "approval_no": app_no,
        "can_approve": is_active and not is_app,
        "can_release": is_active and is_app and (block_reason is None),
        "release_block_reason": block_reason,
        "stock_available": float(im1["qt1"] or 0) + float(im1["qt2"] or 0) if im1 else 0.0,
        "accessories": accessories,
        "accessories_count": len(accessories),
        "expenses": [{"code": e["code"], "name": e["name"], "amount": float(e["amount"]), "dcr": e["dcr"]} for e in exp_rows],
        "deposits": [
            {
                "deposit_doc_no": d["doc_no"],
                "deposit_date_formatted": format_as400_date(d["doc_date"]),
                "deposit_amount": float(d["amount"]),
                "balance_amount": float(d["balance"]),
                "seq_no": int(d["seq_no"] or 0),
            }
            for d in dep_rows
        ],
    }


def approve_order(
    db: Session,
    order_no: int,
    approved: str = "Y",
    reject_code: str = "",
    approve_date: Optional[str] = None,
    note1: str = "",
    note2: str = "",
    note3: str = "",
    approved_by: str = "Admin",
    commit: bool = True,
) -> Dict[str, Any]:
    """AS/400 CRM290 RTN003/RTN004/CHK04/ADDVOU/UPDSF1/UPDINV/UPDAM1."""
    row = db.execute(text("""
        SELECT o."YAROM5", TRIM(o."CMPOM5") AS cmp, TRIM(o."BRNOM5") AS brn,
               TRIM(o."DEPOM5") AS dep, TRIM(o."CNOOM5") AS cno,
               TRIM(o."PRDOM5") AS prd, TRIM(o."COLOM5") AS col,
               TRIM(o."SEROM5") AS ser, TRIM(o."WHSOM5") AS whs,
               TRIM(o."STPOM5") AS stp, TRIM(o."FCDOM5") AS fcd,
               COALESCE(o."UP1OM5", 0) AS up1, COALESCE(o."UP2OM5", 0) AS up2,
               COALESCE(o."QO1OM5", 0) AS qo1, COALESCE(o."QO2OM5", 0) AS qo2,
               COALESCE(o."NETOM5", 0) AS net, COALESCE(o."DWTOM5", 0) AS dwt,
               COALESCE(o."CRTOM5", 0) AS crt, COALESCE(o."SMNOM5", 0) AS smn,
               TRIM(COALESCE(o."APPOM5", 'N')) AS app_flag,
               TRIM(COALESCE(o."STSOM5", 'A')) AS sts,
               COALESCE(p."STKPM1", 'Y') AS stk_ctrl,
               COALESCE(p."UP1PM1", 0) AS min_up1,
               TRIM(COALESCE(p."ITCPM1", '')) AS itc_pm1
        FROM iszdta."BIKOM5" o
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(o."PRDOM5") = TRIM(p."ITNPM1")
        WHERE o."ORDOM5" = :ord AND o."SEQOM5" = 0
        LIMIT 1
    """), {"ord": order_no}).mappings().fetchone()

    if not row:
        raise HTTPException(status_code=404, detail=f"ไม่พบใบสั่งจองรถยนต์เลขที่ {order_no}")
    if row["app_flag"] == "Y":
        raise HTTPException(status_code=400, detail=f"ใบสั่งจองเลขที่ {order_no} ได้รับการอนุมัติแล้ว")

    app_flag = (approved or "Y").strip().upper()
    if app_flag not in ("Y", "N"):
        raise HTTPException(status_code=400, detail="สถานะการอนุมัติต้องเป็น Y (อนุมัติ) หรือ N (ไม่อนุมัติ)")

    rej = (reject_code or "").strip()
    if app_flag == "Y" and rej:
        raise HTTPException(status_code=400, detail="กรณีอนุมัติ (Y) ห้ามระบุรหัสเหตุผลไม่อนุมัติ")
    if app_flag == "N":
        if not rej:
            raise HTTPException(status_code=400, detail="กรณีไม่อนุมัติ (N) กรุณาระบุรหัสเหตุผล")
        rs_ok = db.execute(text("""
            SELECT 1 FROM iszdta."BIKCDE"
            WHERE "CIDCDE" = 'RS' AND TRIM("CNOCDE") = :rej LIMIT 1
        """), {"rej": rej}).fetchone()
        if not rs_ok:
            raise HTTPException(status_code=400, detail=f"ไม่พบรหัสเหตุผล '{rej}' ในระบบ")

    app_yymmdd = parse_date_to_yymmdd(approve_date) or int(datetime.datetime.now().strftime("%y%m%d"))
    lock_yymmdd = get_lock_date_yymmdd(db)
    if lock_yymmdd and app_yymmdd < lock_yymmdd:
        raise HTTPException(
            status_code=400,
            detail=f"วันที่อนุมัติ ({format_as400_date(app_yymmdd)}) น้อยกว่าวันที่ปิดงวดระบบ ({format_as400_date(lock_yymmdd)})",
        )

    # CHK04: Minimum price check (UP1OM5 >= UP1PM1)
    if app_flag == "Y" and row["stk_ctrl"] == "Y" and float(row["min_up1"]) > 0 and row["itc_pm1"] not in ("2", "3"):
        if float(row["up1"]) < float(row["min_up1"]):
            raise HTTPException(
                status_code=400,
                detail=f"ราคาขาย ({float(row['up1']):,.2f}) ต่ำกว่าราคามาตรฐานขั้นต่ำ ({float(row['min_up1']):,.2f})",
            )

    s_dt = str(app_yymmdd).zfill(6)
    yy, mm = int(s_dt[0:2]), int(s_dt[2:4])
    app_no = next_approval_no_from_biknb1(db, row["cmp"], row["brn"], mm, yy)

    n1, n2, n3 = (note1 or "")[:30], (note2 or "")[:30], (note3 or "")[:30]
    usr = (approved_by or "Admin")[:10]

    if app_flag == "Y":
        # UPDINV: Deduct stock from BIKIM1 if available and record BIKIM2
        im1_rows = db.execute(text("""
            SELECT TRIM("ITNIM1") AS itn, TRIM("COLIM1") AS col, TRIM("SERIM1") AS ser,
                   TRIM("WHSIM1") AS whs, COALESCE("QT1IM1", 0) AS qt1, COALESCE("QT2IM1", 0) AS qt2,
                   COALESCE("CT1IM1", 0) AS ct1, COALESCE("CT2IM1", 0) AS ct2
            FROM iszdta."BIKIM1"
            WHERE TRIM("CMPIM1") = :cmp AND TRIM("SERIM1") = :ser
              AND TRIM("WHSIM1") NOT IN ('GD1', 'GD2')
              AND (COALESCE("QT1IM1", 0) > 0 OR COALESCE("QT2IM1", 0) > 0)
        """), {"cmp": row["cmp"], "ser": row["ser"]}).mappings().all()

        for seq_idx, im1 in enumerate(im1_rows, start=1):
            db.execute(text("""
                UPDATE iszdta."BIKIM1"
                SET "QT1IM1" = 0, "QT2IM1" = 0, "CT1IM1" = 0, "CT2IM1" = 0
                WHERE TRIM("CMPIM1") = :cmp AND TRIM("ITNIM1") = :itn
                  AND TRIM("COLIM1") = :col AND TRIM("SERIM1") = :ser AND TRIM("WHSIM1") = :whs
            """), {"cmp": row["cmp"], "itn": im1["itn"], "col": im1["col"], "ser": im1["ser"], "whs": im1["whs"]})

            db.execute(text("""
                INSERT INTO iszdta."BIKIM2" (
                    "STSIM2", "CMPIM2", "BRNIM2", "ITNIM2", "COLIM2", "SERIM2",
                    "IDTIM2", "MOVIM2", "DCDIM2", "DNOIM2", "SEQIM2", "DEPIM2",
                    "FWHIM2", "TWHIM2", "QT1IM2", "QT2IM2", "CT1IM2", "CT2IM2",
                    "UP1IM2", "UP2IM2", "CNOIM2"
                ) VALUES (
                    'A', :cmp, :brn, :itn, :col, :ser,
                    :idt, '21', '115', :dno, :seq, :dep,
                    :whs, '', :qt1, :qt2, :ct1, :ct2,
                    :up1, :up2, :cno
                )
            """), {
                "cmp": row["cmp"], "brn": row["brn"], "itn": im1["itn"], "col": im1["col"],
                "ser": im1["ser"], "idt": app_yymmdd, "dno": app_no, "seq": seq_idx,
                "dep": row["dep"], "whs": im1["whs"], "qt1": im1["qt1"], "qt2": im1["qt2"],
                "ct1": im1["ct1"], "ct2": im1["ct2"], "up1": row["up1"], "up2": row["up2"],
                "cno": row["cno"],
            })

        # UPDAM1: Write AR Invoice in BIKAM1 if not exists
        ar_cno = row["cno"] if row["stp"] == "S" else (row["fcd"] or row["cno"])
        ar_amt = max(0.0, float(row["net"]) - float(row["dwt"]))
        if ar_amt > 0:
            am1_exists = db.execute(text("""
                SELECT 1 FROM iszdta."BIKAM1"
                WHERE "YARAM1" = :yar AND TRIM("CMPAM1") = :cmp AND TRIM("BRNAM1") = :brn
                  AND TRIM("DCDAM1") = '115' AND TRIM("DNOAM1") = :dno AND "SEQAM1" = 0
                LIMIT 1
            """), {"yar": yy, "cmp": row["cmp"], "brn": row["brn"], "dno": str(app_no)}).fetchone()
            if not am1_exists:
                db.execute(text("""
                    INSERT INTO iszdta."BIKAM1" (
                        "STSAM1", "YARAM1", "CNOAM1", "CMPAM1", "IDTAM1", "DCDAM1",
                        "DNOAM1", "SEQAM1", "BRNAM1", "DEPAM1", "PRTAM1", "PRCAM1",
                        "ATPAM1", "CYTAM1", "CYRAM1", "ACYAM1", "AMTAM1", "BCYAM1",
                        "BALAM1", "ORDAM1", "SERAM1"
                    ) VALUES (
                        'A', :yar, :cno, :cmp, :idt, '115',
                        :dno, 0, :brn, :dep, 'Y', 'U',
                        'D', 'BHT', 1, :amt, :amt, :amt,
                        :amt, :ord, :ser
                    )
                """), {
                    "yar": yy, "cno": ar_cno, "cmp": row["cmp"], "idt": app_yymmdd,
                    "dno": str(app_no), "brn": row["brn"], "dep": row["dep"],
                    "amt": ar_amt, "ord": str(order_no), "ser": row["ser"],
                })

        # WRUSPP: Queue for printing
        db.execute(text("""
            DELETE FROM iszdta."BIKSPP"
            WHERE TRIM("CMPSPP") = :cmp AND TRIM("BRNSPP") = :brn AND TRIM("DCDSPP") = '115' AND "ORDSPP" = :ord
        """), {"cmp": row["cmp"], "brn": row["brn"], "ord": order_no})
        db.execute(text("""
            INSERT INTO iszdta."BIKSPP" ("CMPSPP", "BRNSPP", "DCDSPP", "ORDSPP", "DTESPP", "TIMSPP", "USRSPP", "STSSPP")
            VALUES (:cmp, :brn, '115', :ord, :dte, :tim, :usr, 'A')
        """), {
            "cmp": row["cmp"], "brn": row["brn"], "ord": order_no,
            "dte": app_yymmdd, "tim": int(datetime.datetime.now().strftime("%H%M%S")), "usr": usr,
        })

    # UPDSF1: Update BIKOM5 & sync BIKOT5
    db.execute(text("""
        UPDATE iszdta."BIKOM5"
        SET "APPOM5" = :app, "APNOM5" = :apn, "APDOM5" = :apd, "REJOM5" = :rej,
            "USROM5" = :usr, "NT1OM5" = :n1, "NT2OM5" = :n2, "NT3OM5" = :n3
        WHERE "ORDOM5" = :ord
    """), {"app": app_flag, "apn": app_no, "apd": app_yymmdd, "rej": rej, "usr": usr, "n1": n1, "n2": n2, "n3": n3, "ord": order_no})

    db.execute(text("""
        UPDATE iszdta."BIKOT5"
        SET "APPOT5" = :app, "APNOT5" = :apn, "APDOT5" = :apd, "REJOT5" = :rej,
            "USROT5" = :usr, "NT1OT5" = :n1, "NT2OT5" = :n2, "NT3OT5" = :n3
        WHERE "ORDOT5" = :ord
    """), {"app": app_flag, "apn": app_no, "apd": app_yymmdd, "rej": rej, "usr": usr, "n1": n1, "n2": n2, "n3": n3, "ord": order_no})

    if commit:
        db.commit()

    return {
        "success": True,
        "order_no": order_no,
        "approval_no": app_no,
        "approved": app_flag,
        "approval_date": format_as400_date(app_yymmdd),
        "approved_by": usr,
        "message": f"อนุมัติพิเศษใบสั่งจองรถยนต์เลขที่ {order_no} (เลขที่อนุมัติ {app_no}) เรียบร้อยแล้ว"
        if app_flag == "Y"
        else f"บันทึกไม่อนุมัติใบสั่งจองรถยนต์เลขที่ {order_no} เรียบร้อยแล้ว",
    }


def release_order(
    db: Session,
    order_no: int,
    release_date: Optional[str] = None,
    note1: str = "",
    note2: str = "",
    note3: str = "",
    released_by: str = "Admin",
    commit: bool = True,
) -> Dict[str, Any]:
    """AS/400 CRM290 RTN006 -> FLGOM5 (RETSTK, RETAM1, RETYM1, RETGT1, RETGMM, reset BIKOM5)."""
    row = db.execute(text("""
        SELECT TRIM("CMPOM5") AS cmp, TRIM("BRNOM5") AS brn,
               TRIM("SEROM5") AS ser, TRIM("STPOM5") AS stp,
               TRIM(COALESCE("APPOM5", 'N')) AS app_flag,
               COALESCE("APNOM5", 0) AS app_no,
               COALESCE("APDOM5", 0) AS app_date
        FROM iszdta."BIKOM5"
        WHERE "ORDOM5" = :ord AND "SEQOM5" = 0
        LIMIT 1
    """), {"ord": order_no}).mappings().fetchone()

    if not row:
        raise HTTPException(status_code=404, detail=f"ไม่พบใบสั่งจองรถยนต์เลขที่ {order_no}")
    if row["app_flag"] != "Y":
        raise HTTPException(status_code=400, detail=f"ใบสั่งจองเลขที่ {order_no} ยังไม่ได้รับการอนุมัติ ไม่สามารถปล่อยอนุมัติได้")

    rel_yymmdd = parse_date_to_yymmdd(release_date) or int(datetime.datetime.now().strftime("%y%m%d"))
    lock_yymmdd = get_lock_date_yymmdd(db)
    if lock_yymmdd and rel_yymmdd < lock_yymmdd:
        raise HTTPException(
            status_code=400,
            detail=f"วันที่ทำรายการ ({format_as400_date(rel_yymmdd)}) น้อยกว่าวันที่ปิดงวดระบบ ({format_as400_date(lock_yymmdd)})",
        )

    app_date = int(row["app_date"] or 0)
    if app_date > 0 and rel_yymmdd < app_date:
        raise HTTPException(
            status_code=400,
            detail=f"วันที่ปล่อยอนุมัติ ({format_as400_date(rel_yymmdd)}) ต้องไม่น้อยกว่าวันที่อนุมัติ ({format_as400_date(app_date)})",
        )

    app_no = int(row["app_no"] or 0)
    blocked = _check_release_blocked(db, row["cmp"], row["brn"], app_no, row["stp"], row["ser"], app_date)
    if blocked:
        raise HTTPException(status_code=400, detail=f"ใบสั่งจอง {order_no}: {blocked}")

    if app_no > 0:
        # RETSTK: Restore stock from BIKIM2 -> BIKIM1, and deactivate BIKIM2, BIKIT1, BIKST3
        im2_rows = db.execute(text("""
            SELECT TRIM("ITNIM2") AS itn, TRIM("COLIM2") AS col, TRIM("SERIM2") AS ser,
                   TRIM("FWHIM2") AS fwh, COALESCE("QT1IM2", 0) AS qt1, COALESCE("QT2IM2", 0) AS qt2,
                   COALESCE("CT1IM2", 0) AS ct1, COALESCE("CT2IM2", 0) AS ct2
            FROM iszdta."BIKIM2"
            WHERE TRIM("CMPIM2") = :cmp AND TRIM("BRNIM2") = :brn
              AND TRIM("DCDIM2") = '115' AND "DNOIM2" = :apn AND "STSIM2" = 'A'
        """), {"cmp": row["cmp"], "brn": row["brn"], "apn": app_no}).mappings().all()

        for im2 in im2_rows:
            db.execute(text("""
                UPDATE iszdta."BIKIM1"
                SET "QT1IM1" = COALESCE("QT1IM1", 0) + :qt1,
                    "QT2IM1" = COALESCE("QT2IM1", 0) + :qt2,
                    "CT1IM1" = COALESCE("CT1IM1", 0) + :ct1,
                    "CT2IM1" = COALESCE("CT2IM1", 0) + :ct2
                WHERE TRIM("CMPIM1") = :cmp AND TRIM("ITNIM1") = :itn
                  AND TRIM("COLIM1") = :col AND TRIM("SERIM1") = :ser AND TRIM("WHSIM1") = :whs
            """), {
                "qt1": im2["qt1"], "qt2": im2["qt2"], "ct1": im2["ct1"], "ct2": im2["ct2"],
                "cmp": row["cmp"], "itn": im2["itn"], "col": im2["col"], "ser": im2["ser"], "whs": im2["fwh"],
            })

        db.execute(text("""
            UPDATE iszdta."BIKIM2" SET "STSIM2" = 'I'
            WHERE TRIM("CMPIM2") = :cmp AND TRIM("BRNIM2") = :brn AND TRIM("DCDIM2") = '115' AND "DNOIM2" = :apn AND "STSIM2" = 'A'
        """), {"cmp": row["cmp"], "brn": row["brn"], "apn": app_no})

        db.execute(text("""
            UPDATE iszdta."BIKIT1" SET "STSIT1" = 'I'
            WHERE TRIM("CMPIT1") = :cmp AND TRIM("BRNIT1") = :brn AND TRIM("DCDIT1") = '115' AND "DNOIT1" = :apn AND "STSIT1" = 'A'
        """), {"cmp": row["cmp"], "brn": row["brn"], "apn": app_no})

        db.execute(text("""
            UPDATE iszdta."BIKST3" SET "STSST3" = 'I'
            WHERE TRIM("CMPST3") = :cmp AND TRIM("BRNST3") = :brn AND TRIM("DCDST3") = '115' AND "DNOST3" = :apn AND "STSST3" = 'A'
        """), {"cmp": row["cmp"], "brn": row["brn"], "apn": app_no})

        # RETAM1
        db.execute(text("""
            UPDATE iszdta."BIKAM1" SET "STSAM1" = 'I'
            WHERE TRIM("CMPAM1") = :cmp AND TRIM("BRNAM1") = :brn AND TRIM("DCDAM1") = '115' AND TRIM("DNOAM1") = :apn_str AND "STSAM1" = 'A'
        """), {"cmp": row["cmp"], "brn": row["brn"], "apn_str": str(app_no)})

        # RETYM1 (115, 602 416/apn, BIKSV1, BIKPV1)
        db.execute(text("""
            UPDATE iszdta."BIKYM1" SET "STSYM1" = 'I'
            WHERE TRIM("CMPYM1") = :cmp AND TRIM("BRNYM1") = :brn
              AND ((TRIM("DCDYM1") = '115' AND TRIM("DNOYM1") = :apn_str)
                   OR (TRIM("DCDYM1") = '602' AND TRIM("DNOYM1") = :ref_416))
              AND "STSYM1" = 'A'
        """), {"cmp": row["cmp"], "brn": row["brn"], "apn_str": str(app_no), "ref_416": f"416/{app_no}"})

        db.execute(text("""
            UPDATE iszdta."BIKSV1" SET "STSSV1" = 'I'
            WHERE TRIM("CMPSV1") = :cmp AND TRIM("BRNSV1") = :brn
              AND TRIM("RCDSV1") IN ('115', '151')
              AND TRIM("RNOSV1") IN (:ref_416, :ref_151)
              AND "STSSV1" = 'A'
        """), {"cmp": row["cmp"], "brn": row["brn"], "ref_416": f"416/{app_no}", "ref_151": f"151/{app_no}"})

        db.execute(text("""
            UPDATE iszdta."BIKPV1" SET "STSPV1" = 'I'
            WHERE TRIM("CMPPV1") = :cmp AND TRIM("BRNPV1") = :brn
              AND TRIM("RCDPV1") = '600' AND TRIM("RNOPV1") = :ref_416 AND "STSPV1" = 'A'
        """), {"cmp": row["cmp"], "brn": row["brn"], "ref_416": f"416/{app_no}"})

        # RETGT1 & RETGMM
        db.execute(text("""
            UPDATE iszdta."GSKGT1" SET "STSGT1" = 'I'
            WHERE TRIM("CMPGT1") = :cmp AND TRIM("BRNGT1") = :brn AND TRIM("DCDGT1") = '416' AND "DNOGT1" = :apn AND "STSGT1" = 'A'
        """), {"cmp": row["cmp"], "brn": row["brn"], "apn": app_no})

        db.execute(text("""
            UPDATE iszdta."GSKGMM" SET "STSGMM" = 'I'
            WHERE TRIM("CMPGMM") = :cmp AND TRIM("BRNGMM") = :brn AND TRIM("DCDGMM") = '416' AND "DNOGMM" = :apn AND "STSGMM" = 'A'
        """), {"cmp": row["cmp"], "brn": row["brn"], "apn": app_no})

    n1, n2, n3 = (note1 or "")[:30], (note2 or "")[:30], (note3 or "")[:30]
    usr = (released_by or "Admin")[:10]

    db.execute(text("""
        UPDATE iszdta."BIKOM5"
        SET "APPOM5" = 'N', "APNOM5" = 0, "APDOM5" = 0, "REJOM5" = '',
            "USROM5" = :usr, "NT1OM5" = :n1, "NT2OM5" = :n2, "NT3OM5" = :n3
        WHERE "ORDOM5" = :ord
    """), {"usr": usr, "n1": n1, "n2": n2, "n3": n3, "ord": order_no})

    db.execute(text("""
        UPDATE iszdta."BIKOT5"
        SET "APPOT5" = 'N', "APNOT5" = 0, "APDOT5" = 0, "REJOT5" = '',
            "USROT5" = :usr, "NT1OT5" = :n1, "NT2OT5" = :n2, "NT3OT5" = :n3
        WHERE "ORDOT5" = :ord
    """), {"usr": usr, "n1": n1, "n2": n2, "n3": n3, "ord": order_no})

    if commit:
        db.commit()

    return {
        "success": True,
        "order_no": order_no,
        "released_by": usr,
        "release_date": format_as400_date(rel_yymmdd),
        "message": f"ปล่อยการอนุมัติใบสั่งจองรถยนต์เลขที่ {order_no} เรียบร้อยแล้ว (สามารถนำกลับไปแก้ไขข้อมูลได้)",
    }


def batch_approve_orders(
    db: Session,
    order_nos: List[int],
    approved: str = "Y",
    reject_code: str = "",
    approve_date: Optional[str] = None,
    note1: str = "",
    note2: str = "",
    note3: str = "",
    approved_by: str = "Admin",
) -> Dict[str, Any]:
    if not order_nos:
        raise HTTPException(status_code=400, detail="กรุณาเลือกใบสั่งจองรถยนต์อย่างน้อย 1 รายการ")
    results = []
    for ord_no in order_nos:
        results.append(
            approve_order(
                db, ord_no, approved=approved, reject_code=reject_code,
                approve_date=approve_date, note1=note1, note2=note2, note3=note3,
                approved_by=approved_by, commit=False,
            )
        )
    db.commit()
    return {
        "success": True,
        "count": len(results),
        "results": results,
        "message": f"ดำเนินการอนุมัติพิเศษใบสั่งจองรถยนต์จำนวน {len(results)} รายการ เรียบร้อยแล้ว",
    }


def batch_release_orders(
    db: Session,
    order_nos: List[int],
    release_date: Optional[str] = None,
    note1: str = "",
    note2: str = "",
    note3: str = "",
    released_by: str = "Admin",
) -> Dict[str, Any]:
    if not order_nos:
        raise HTTPException(status_code=400, detail="กรุณาเลือกใบสั่งจองรถยนต์อย่างน้อย 1 รายการ")
    results = []
    for ord_no in order_nos:
        results.append(
            release_order(
                db, ord_no, release_date=release_date,
                note1=note1, note2=note2, note3=note3,
                released_by=released_by, commit=False,
            )
        )
    db.commit()
    return {
        "success": True,
        "count": len(results),
        "results": results,
        "message": f"ปล่อยการอนุมัติใบสั่งจองรถยนต์จำนวน {len(results)} รายการ เรียบร้อยแล้ว",
    }
