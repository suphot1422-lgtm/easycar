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

from app.api.car_sales.crm_approval_posting import (
    cancel_car_sale_approval,
    post_car_sale_approval,
)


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


def preview_next_approval_no_from_biknb1(
    db: Session, cmp_code: str, brn_code: str, doc_date_int: int
) -> int:
    """Read-only preview of next monthly approval number from iszdta."BIKNB1" (DCDNB1 = '115')."""
    s = str(int(doc_date_int)).zfill(6)
    yy = int(s[0:2])
    mm = int(s[2:4])
    if mm < 1 or mm > 12:
        mm = datetime.datetime.now().month
    col = f"N{mm:02d}NB1"
    row = db.execute(text(f"""
        SELECT "{col}" FROM iszdta."BIKNB1"
        WHERE TRIM("CMPNB1") = :cmp
          AND TRIM("BRNNB1") = :brn
          AND TRIM("DCDNB1") = '115'
          AND "YARNB1" = :yar
        LIMIT 1
    """), {"cmp": cmp_code.strip(), "brn": brn_code.strip(), "yar": yy}).fetchone()
    if row:
        return int(row[0] or (mm * 10000)) + 1
    return mm * 10000 + 1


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
    """List Car Sales Orders from iszdta.BIKOM5 (SEQOM5 = 0, DCDOM5 = '102') for CRM290C."""
    conditions = ['o."SEQOM5" = 0', "TRIM(o.\"DCDOM5\") = '102'"]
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
            COALESCE(o."QO1OM5", 1) AS qty_car,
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
            COALESCE(o."EPDOM5", o."EDTOM5", 0) AS delivery_date,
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

        raw_rej = (r["reject_code"] or "").strip()
        clean_rej = "" if raw_rej in ("", "N") else raw_rej
        items.append({
            **dict(r),
            "reject_code": clean_rej,
            "reject_reason": "" if not clean_rej else (r["reject_reason"] or ""),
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


def get_order_detail(
    db: Session,
    order_no: int,
    order_year: Optional[int] = None,
    company_code: Optional[str] = None,
    branch_code: Optional[str] = None,
    approval_date: Optional[str] = None,
) -> Dict[str, Any]:
    """Fetch full order detail from BIKOM5, accessories, deposits (BIKAM4/5), expenses (BIKEXP), stock (BIKIM1)."""
    key_conds = ['o."ORDOM5" = :ord', 'o."SEQOM5" = 0', 'TRIM(o."DCDOM5") = \'102\'']
    key_params: Dict[str, Any] = {"ord": order_no}
    if order_year is not None:
        key_conds.append('o."YAROM5" = :yar')
        key_params["yar"] = int(order_year)
    if company_code:
        key_conds.append('TRIM(o."CMPOM5") = :cmp')
        key_params["cmp"] = company_code.strip()
    if branch_code:
        key_conds.append('TRIM(o."BRNOM5") = :brn')
        key_params["brn"] = branch_code.strip()
    row = db.execute(text(f"""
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
            COALESCE(o."QO1OM5", 1) AS qty_car,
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
            COALESCE(o."EPDOM5", o."EDTOM5", 0) AS delivery_date,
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
        WHERE {' AND '.join(key_conds)}
        ORDER BY o."YAROM5" DESC
        LIMIT 1
    """), key_params).mappings().fetchone()

    if not row:
        raise HTTPException(status_code=404, detail=f"ไม่พบใบสั่งจองรถยนต์เลขที่ {order_no}")

    # Accessories (SCRDA01 / SF1DSP: SEQOM5 > 0)
    acc_rows = db.execute(text("""
        SELECT
            o."SEQOM5" AS seq_no,
            TRIM(o."FPDOM5") AS item_code,
            COALESCE(TRIM(p."TN1PM1"), TRIM(o."FPDOM5"), '') AS item_name,
            COALESCE(o."FQ1OM5", 0) AS qty1,
            COALESCE(o."FQ2OM5", 0) AS qty2,
            COALESCE(o."FU1OM5", 0) AS unit_cost1,
            COALESCE(o."FU2OM5", 0) AS unit_cost2,
            COALESCE(o."FDSOM5", 0) AS disc_pct,
            COALESCE(o."FPAOM5", 0) AS disc_amt,
            TRIM(COALESCE(o."FWHOM5", '')) AS warehouse,
            TRIM(COALESCE(o."STSOM5", 'A')) AS status
        FROM iszdta."BIKOM5" o
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(o."FPDOM5") = TRIM(p."ITNPM1")
        WHERE o."YAROM5" = :yar AND TRIM(o."CMPOM5") = :cmp AND TRIM(o."BRNOM5") = :brn
          AND TRIM(o."DCDOM5") = '102' AND o."ORDOM5" = :ord AND o."SEQOM5" > 0
        ORDER BY o."SEQOM5"
    """), {"yar": int(row["order_year"]), "cmp": row["company_code"], "brn": row["branch_code"], "ord": order_no}).mappings().all()

    accessories = []
    for a in acc_rows:
        q1 = float(a["qty1"] or 0)
        q2 = float(a["qty2"] or 0)
        u1 = float(a["unit_cost1"] or 0)
        u2 = float(a["unit_cost2"] or 0)
        disc_pct = float(a["disc_pct"] or 0)
        disc_amt = float(a["disc_amt"] or 0)
        gross = q1 * u1 + q2 * u2
        total_amt = round(gross - (gross * disc_pct / 100.0), 2) if disc_amt == 0 else round(gross - disc_amt, 2)
        accessories.append({
            "seq_no": int(a["seq_no"]),
            "item_code": a["item_code"],
            "item_name": a["item_name"],
            "qty1": q1,
            "qty2": q2,
            "unit_price1": u1,
            "unit_price2": u2,
            "quantity": q1,
            "unit_price": u1,
            "total_amount": total_amt,
            "is_free": u1 == 0 and u2 == 0,
            "warehouse": a["warehouse"],
            "status": a["status"],
        })

    # Expenses (IDFSFL / PRCSFL: BIKEXP with CIDCDE='ET')
    exp_rows = db.execute(text("""
        SELECT
            e."SEQEXP" AS seq_no,
            TRIM(e."CDCEXP") AS code,
            COALESCE(TRIM(c."TNMCDE"), TRIM(e."CDCEXP")) AS name,
            COALESCE(e."AMTEXP", 0) AS amount,
            TRIM(COALESCE(e."TP1EXP", '')) AS tp1,
            TRIM(COALESCE(e."TP2EXP", '')) AS tp2,
            TRIM(COALESCE(e."DCREXP", '')) AS dcr
        FROM iszdta."BIKEXP" e
        LEFT JOIN iszdta."BIKCDE" c ON TRIM(c."CIDCDE") = 'ET' AND TRIM(c."CNOCDE") = TRIM(e."CDCEXP")
        WHERE e."YAREXP" = :yar AND TRIM(e."CMPEXP") = :cmp AND TRIM(e."BRNEXP") = :brn
          AND TRIM(e."DCDEXP") = '102' AND e."ORDEXP" = :ord
        ORDER BY e."SEQEXP"
    """), {"yar": int(row["order_year"]), "ord": order_no, "cmp": row["company_code"], "brn": row["branch_code"]}).mappings().all()
    bikexp_items = [
        {
            "seq_no": int(e["seq_no"] or 0),
            "code": e["code"] or "",
            "name": e["name"] or "",
            "amount": float(e["amount"] or 0),
            "payer_name": "ลูกค้า" if e["tp1"] == "1" else ("บริษัท" if e["tp1"] == "2" else "TMT"),
            "receiver_name": "บริษัท" if e["tp2"] == "1" else "ไฟแนนซ์",
            "dc_flag": e["dcr"] or "",
        }
        for e in exp_rows
    ]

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

    raw_rej = (row["reject_code"] or "").strip()
    clean_rej = "" if raw_rej in ("", "N") else raw_rej
    net_val = float(row["net_amount"] or 0)
    dwn_val = float(row["down_payment"] or 0)
    qty_car = float(row["qty_car"] or 1)
    unit_p = float(row["unit_price"] or 0)
    sale_type = (row["sale_type"] or "").strip()
    finance_amt = max(0.0, round(net_val - dwn_val, 2)) if sale_type == "F" else 0.0
    today_yymmdd = int(datetime.datetime.now().strftime("%y%m%d"))
    app_dt_preview = parse_date_to_yymmdd(approval_date) if approval_date else None
    next_app_no = preview_next_approval_no_from_biknb1(
        db, row["company_code"], row["branch_code"], app_dt_preview or today_yymmdd
    )

    return {
        **dict(row),
        "reject_code": clean_rej,
        "reject_reason": "" if not clean_rej else (row["reject_reason"] or ""),
        "order_year": int(row["order_year"] or 0),
        "order_no": int(row["order_no"]),
        "order_date": int(row["order_date"] or 0),
        "order_date_formatted": format_as400_date(row["order_date"]),
        "sale_price": round(qty_car * unit_p, 2),
        "unit_price": unit_p,
        "min_unit_price": float(row["min_unit_price"] or 0),
        "discount_pct": float(row["discount_pct"] or 0),
        "discount_amount": float(row["discount_amount"] or 0),
        "net_amount": net_val,
        "tax_amount": float(row["tax_amount"] or 0),
        "down_payment": dwn_val,
        "finance_amount": finance_amt,
        "commission1": float(row["commission1"] or 0),
        "commission2": float(row["commission2"] or 0),
        "next_approval_no": next_app_no,
        "default_note1": "แถมทะเบียน ประกันภัยชั้น 1",
        "default_note2": "อุปกรณ์ตกแต่งมูลค่า",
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
        "bikexp_items": bikexp_items,
        "expenses": [{"code": e["code"], "name": e["name"], "amount": e["amount"], "dcr": e["dc_flag"]} for e in bikexp_items],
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
    order_year: Optional[int] = None,
    company_code: Optional[str] = None,
    branch_code: Optional[str] = None,
    commit: bool = True,
) -> Dict[str, Any]:
    """AS/400 CRM290 RTN003/RTN004 via shared full approval posting service."""
    app_flag = (approved or "Y").strip().upper()
    rej = (reject_code or "").strip()
    if app_flag == "N" and rej:
        rs_ok = db.execute(text("""
            SELECT 1 FROM iszdta."BIKCDE"
            WHERE TRIM("CIDCDE") = 'RS' AND TRIM("CNOCDE") = :rej LIMIT 1
        """), {"rej": rej}).fetchone()
        if not rs_ok:
            raise HTTPException(status_code=400, detail=f"ไม่พบรหัสเหตุผล '{rej}' ในระบบ")
    app_yymmdd = parse_date_to_yymmdd(approve_date) or int(datetime.datetime.now().strftime("%y%m%d"))
    return post_car_sale_approval(
        db=db, order_no=order_no, app_flag=app_flag, rej_code=rej,
        approval_date=app_yymmdd, approved_by=approved_by,
        note1=note1, note2=note2, note3=note3,
        order_year=order_year, company_code=company_code, branch_code=branch_code,
        check_min_price=True, queue_print=True, commit=commit,
    )


def release_order(
    db: Session,
    order_no: int,
    release_date: Optional[str] = None,
    note1: str = "",
    note2: str = "",
    note3: str = "",
    released_by: str = "Admin",
    order_year: Optional[int] = None,
    company_code: Optional[str] = None,
    branch_code: Optional[str] = None,
    commit: bool = True,
) -> Dict[str, Any]:
    """AS/400 CRM290 RTN006 -> FLGOM5 via shared cancel posting service."""
    rel_yymmdd = parse_date_to_yymmdd(release_date) or int(datetime.datetime.now().strftime("%y%m%d"))
    return cancel_car_sale_approval(
        db=db, order_no=order_no, release_date=rel_yymmdd,
        cancelled_by=released_by, note1=note1, note2=note2, note3=note3,
        order_year=order_year, company_code=company_code, branch_code=branch_code,
        require_approved=True, require_after_app_date=True, commit=commit,
    )


def batch_approve_orders(
    db: Session,
    order_nos: List[int],
    items: Optional[List[Dict[str, Any]]] = None,
    approved: str = "Y",
    reject_code: str = "",
    approve_date: Optional[str] = None,
    note1: str = "",
    note2: str = "",
    note3: str = "",
    approved_by: str = "Admin",
) -> Dict[str, Any]:
    targets = items if items else [{"order_no": n} for n in (order_nos or [])]
    if not targets:
        raise HTTPException(status_code=400, detail="กรุณาเลือกใบสั่งจองรถยนต์อย่างน้อย 1 รายการ")
    results = []
    for t in targets:
        results.append(
            approve_order(
                db, int(t["order_no"]), approved=approved, reject_code=reject_code,
                approve_date=approve_date, note1=note1, note2=note2, note3=note3,
                approved_by=approved_by,
                order_year=t.get("order_year"),
                company_code=t.get("company_code"),
                branch_code=t.get("branch_code"),
                commit=False,
            )
        )
    db.commit()
    return {
        "success": True, "count": len(results), "results": results,
        "message": f"ดำเนินการอนุมัติพิเศษใบสั่งจองรถยนต์จำนวน {len(results)} รายการ เรียบร้อยแล้ว",
    }


def batch_release_orders(
    db: Session,
    order_nos: List[int],
    items: Optional[List[Dict[str, Any]]] = None,
    release_date: Optional[str] = None,
    note1: str = "",
    note2: str = "",
    note3: str = "",
    released_by: str = "Admin",
) -> Dict[str, Any]:
    targets = items if items else [{"order_no": n} for n in (order_nos or [])]
    if not targets:
        raise HTTPException(status_code=400, detail="กรุณาเลือกใบสั่งจองรถยนต์อย่างน้อย 1 รายการ")
    results = []
    for t in targets:
        results.append(
            release_order(
                db, int(t["order_no"]), release_date=release_date,
                note1=note1, note2=note2, note3=note3,
                released_by=released_by,
                order_year=t.get("order_year"),
                company_code=t.get("company_code"),
                branch_code=t.get("branch_code"),
                commit=False,
            )
        )
    db.commit()
    return {
        "success": True, "count": len(results), "results": results,
        "message": f"ปล่อยการอนุมัติใบสั่งจองรถยนต์จำนวน {len(results)} รายการ เรียบร้อยแล้ว",
    }
