"""
CRM260C Service — บันทึก/แก้ไข อนุมัติติดตั้งอุปกรณ์ตกแต่ง (AS/400 CRM260 / BIKOM3 DCDOM3='503')
"""
from datetime import datetime
from decimal import Decimal
from typing import Any, Dict, List, Optional
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session


DOC_CODE_INSTALL = "503"


def parse_as400_yymmdd(d_str: Optional[Any]) -> Optional[int]:
    if not d_str or str(d_str).strip() == "":
        return None
    if isinstance(d_str, (int, float, Decimal)):
        return int(d_str)
    s = str(d_str).strip().replace("-", "/").replace(".", "/")
    parts = s.split("/")
    if len(parts) == 3:
        if len(parts[0]) == 4:
            return int(f"{parts[0][2:4]}{parts[1].zfill(2)}{parts[2].zfill(2)}")
        return int(f"{parts[2][-2:]}{parts[1].zfill(2)}{parts[0].zfill(2)}")
    return None


def format_as400_yymmdd(val: Optional[Any]) -> str:
    if not val:
        return ""
    try:
        s = str(int(val)).zfill(6)
        return f"{s[4:6]}/{s[2:4]}/{s[0:2]}"
    except Exception:
        return str(val)


def format_vendor_code(vno: str) -> str:
    v = (vno or "").strip()
    if len(v) >= 2 and "-" not in v:
        return f"{v[0]}-{v[1:]}"
    return v


def get_lookups(db: Session, company_code: str = "99") -> Dict[str, Any]:
    companies = db.execute(
        text("""
            SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name
            FROM iszdta."BIKCDE"
            WHERE TRIM("CIDCDE") = 'CM' AND TRIM("CNOCDE") <> ''
            ORDER BY "CNOCDE" ASC
        """)
    ).mappings().fetchall()

    branches = db.execute(
        text("""
            SELECT
                SUBSTR(TRIM("CNOCDE"), 3, 2) AS code,
                TRIM("TNMCDE") AS name
            FROM iszdta."BIKCDE"
            WHERE TRIM("CIDCDE") = 'BN'
              AND LEFT(TRIM("CNOCDE"), 2) = :cmp
              AND LENGTH(TRIM("CNOCDE")) >= 4
            ORDER BY "CNOCDE" ASC
        """),
        {"cmp": company_code.strip()},
    ).mappings().fetchall()

    reject_reasons = db.execute(
        text("""
            SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name
            FROM iszdta."BIKCDE"
            WHERE TRIM("CIDCDE") = 'RS' AND TRIM("CNOCDE") <> ''
            ORDER BY "CNOCDE" ASC
        """)
    ).mappings().fetchall()

    return {
        "companies": [dict(r) for r in companies],
        "branches": [dict(r) for r in branches],
        "reject_reasons": [dict(r) for r in reject_reasons],
    }


def list_orders(
    db: Session,
    company_code: str = "99",
    branch_code: Optional[str] = None,
    from_date: Optional[str] = None,
    to_date: Optional[str] = None,
    status_filter: str = "ALL",
    action_filter: str = "ALL",
    search: Optional[str] = None,
    limit: int = 500,
    offset: int = 0,
) -> Dict[str, Any]:
    conditions = ['TRIM(o."DCDOM3") = :dcd']
    params: Dict[str, Any] = {"dcd": DOC_CODE_INSTALL, "limit": limit, "offset": offset}

    if company_code and company_code.strip().upper() != "ALL":
        conditions.append('TRIM(o."CMPOM3") = :cmp')
        params["cmp"] = company_code.strip()

    if branch_code and branch_code.strip().upper() != "ALL":
        conditions.append('TRIM(o."BRNOM3") = :brn')
        params["brn"] = branch_code.strip()

    f_dte = parse_as400_yymmdd(from_date)
    if f_dte:
        conditions.append('o."ODTOM3" >= :f_dte')
        params["f_dte"] = f_dte

    t_dte = parse_as400_yymmdd(to_date)
    if t_dte:
        conditions.append('o."ODTOM3" <= :t_dte')
        params["t_dte"] = t_dte

    st = (status_filter or "ALL").strip().upper()
    if st == "A":
        conditions.append('TRIM(COALESCE(o."STSOM3", \'A\')) = \'A\'')
    elif st == "I":
        conditions.append('TRIM(COALESCE(o."STSOM3", \'A\')) <> \'A\'')

    act = (action_filter or "ALL").strip().upper()
    if act == "APPROVABLE":
        conditions.append('TRIM(COALESCE(o."STSOM3", \'A\')) = \'A\' AND TRIM(COALESCE(o."APPOM3", \'N\')) <> \'Y\'')
    elif act == "APPROVED":
        conditions.append('TRIM(COALESCE(o."STSOM3", \'A\')) = \'A\' AND TRIM(COALESCE(o."APPOM3", \'N\')) = \'Y\'')
    elif act == "VIEW_ONLY":
        conditions.append('TRIM(COALESCE(o."STSOM3", \'A\')) <> \'A\'')

    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        conditions.append("""(
            CAST(o."ORDOM3" AS TEXT) ILIKE :s
            OR TRIM(o."VNOOM3") ILIKE :s
            OR TRIM(o."DS1OM3") ILIKE :s
            OR TRIM(COALESCE(v."TNMVM1", '')) ILIKE :s
            OR TRIM(o."SEROM3") ILIKE :s
            OR TRIM(o."STYOM3") ILIKE :s
        )""")

    where_sql = " AND ".join(conditions)

    sql = text(f"""
        SELECT
            o."YAROM3" AS year,
            TRIM(o."CMPOM3") AS company_code,
            TRIM(o."BRNOM3") AS branch_code,
            TRIM(o."DCDOM3") AS doc_code,
            o."ORDOM3" AS order_no,
            MAX(o."ODTOM3") AS order_date,
            MAX(TRIM(COALESCE(o."DEPOM3", ''))) AS department_code,
            MAX(TRIM(COALESCE(at_cde."TNMCDE", ''))) AS department_name,
            MAX(TRIM(COALESCE(o."VNOOM3", ''))) AS vendor_code,
            MAX(COALESCE(NULLIF(TRIM(o."DS1OM3"), ''), TRIM(v."TNMVM1"), '')) AS vendor_name,
            MAX(TRIM(COALESCE(o."SEROM3", ''))) AS chassis_no,
            MAX(COALESCE(NULLIF(TRIM(s."SNOSTY"), ''), TRIM(o."STYOM3"), '')) AS model_name,
            MAX(TRIM(COALESCE(o."STSOM3", 'A'))) AS status,
            MAX(TRIM(COALESCE(o."APPOM3", 'N'))) AS app_code,
            MAX(TRIM(COALESCE(o."REJOM3", ''))) AS rej_code,
            MAX(TRIM(COALESCE(rs_cde."TNMCDE", ''))) AS rej_name,
            MAX(TRIM(COALESCE(o."PRTOM3", 'N'))) AS prt_code,
            MAX(TRIM(COALESCE(o."CYTOM3", 'BHT'))) AS currency_code,
            COUNT(*) AS line_count,
            COALESCE(SUM(
                ROUND((COALESCE(o."QO1OM3", 0) * COALESCE(o."UC1OM3", 0)
                     + COALESCE(o."QO2OM3", 0) * COALESCE(o."UC2OM3", 0))::numeric, 2)
                * COALESCE(NULLIF(o."CYROM3", 0), 1)
            ), 0) AS total_amount
        FROM iszdta."BIKOM3" o
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(o."VNOOM3") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKSTY" s ON TRIM(o."SEROM3") = TRIM(s."SERSTY")
        LEFT JOIN iszdta."BIKCDE" at_cde
            ON TRIM(at_cde."CIDCDE") = 'AT'
           AND TRIM(at_cde."CNOCDE") = TRIM(o."CMPOM3") || TRIM(o."DEPOM3")
        LEFT JOIN iszdta."BIKCDE" rs_cde
            ON TRIM(rs_cde."CIDCDE") = 'RS'
           AND TRIM(rs_cde."CNOCDE") = TRIM(o."REJOM3")
        WHERE {where_sql}
        GROUP BY o."YAROM3", TRIM(o."CMPOM3"), TRIM(o."BRNOM3"), TRIM(o."DCDOM3"), o."ORDOM3"
        ORDER BY o."YAROM3" DESC, o."ORDOM3" DESC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items: List[Dict[str, Any]] = []
    grand_total = 0.0
    for r in rows:
        d = dict(r)
        d["year"] = int(d["year"] or 0)
        d["order_no"] = int(d["order_no"] or 0)
        d["order_date"] = int(d["order_date"] or 0)
        d["order_date_formatted"] = format_as400_yymmdd(d["order_date"])
        d["vendor_code_formatted"] = format_vendor_code(d["vendor_code"])
        d["line_count"] = int(d["line_count"] or 0)
        d["total_amount"] = round(float(d["total_amount"] or 0), 2)
        grand_total += d["total_amount"]

        is_active = d["status"] == "A"
        is_approved = d["app_code"] == "Y"
        d["is_approvable"] = is_active and not is_approved
        d["is_unapprovable"] = is_active and is_approved
        if not is_active:
            d["status_name"] = "ยกเลิก"
        elif is_approved:
            d["status_name"] = "อนุมัติแล้ว"
        elif d["rej_code"]:
            d["status_name"] = "ไม่อนุมัติ"
        else:
            d["status_name"] = "รออนุมัติ"
        items.append(d)

    return {
        "total": len(items),
        "total_amount": round(grand_total, 2),
        "items": items,
    }


def get_order_detail(
    db: Session,
    order_no: int,
    year: Optional[int] = None,
    company_code: Optional[str] = None,
    branch_code: Optional[str] = None,
) -> Dict[str, Any]:
    key_conds = ['TRIM(o."DCDOM3") = :dcd', 'o."ORDOM3" = :ord']
    params: Dict[str, Any] = {"dcd": DOC_CODE_INSTALL, "ord": order_no}
    if year is not None:
        key_conds.append('o."YAROM3" = :yar')
        params["yar"] = year
    if company_code:
        key_conds.append('TRIM(o."CMPOM3") = :cmp')
        params["cmp"] = company_code.strip()
    if branch_code:
        key_conds.append('TRIM(o."BRNOM3") = :brn')
        params["brn"] = branch_code.strip()

    key_sql = " AND ".join(key_conds)
    rows = db.execute(
        text(f"""
            SELECT
                o."YAROM3" AS year,
                TRIM(o."CMPOM3") AS company_code,
                TRIM(o."BRNOM3") AS branch_code,
                TRIM(o."DCDOM3") AS doc_code,
                o."ORDOM3" AS order_no,
                o."SEQOM3" AS seq,
                o."ODTOM3" AS order_date,
                TRIM(COALESCE(o."DEPOM3", '')) AS department_code,
                TRIM(COALESCE(o."VNOOM3", '')) AS vendor_code,
                TRIM(COALESCE(o."DS1OM3", '')) AS ds1,
                TRIM(COALESCE(o."DS2OM3", '')) AS ds2,
                TRIM(COALESCE(o."DS3OM3", '')) AS ds3,
                TRIM(COALESCE(o."NTEOM3", '')) AS nte,
                TRIM(COALESCE(o."SEROM3", '')) AS chassis_no,
                TRIM(COALESCE(o."STYOM3", '')) AS model_code,
                TRIM(COALESCE(s."SNOSTY", '')) AS sty_name,
                TRIM(COALESCE(s."TATSTY", '')) AS sty_thai_name,
                TRIM(COALESCE(o."PRDOM3", '')) AS item_code,
                TRIM(COALESCE(o."COLOM3", '')) AS color_code,
                TRIM(COALESCE(p."TN1PM1", '')) AS item_name,
                TRIM(COALESCE(p."UT1PM1", '')) AS unit1,
                TRIM(COALESCE(p."UT2PM1", '')) AS unit2,
                COALESCE(p."CVTPM1", 1) AS conv_rate,
                COALESCE(o."QO1OM3", 0) AS qty1,
                COALESCE(o."QO2OM3", 0) AS qty2,
                COALESCE(o."QR1OM3", 0) AS qty_rem1,
                COALESCE(o."QR2OM3", 0) AS qty_rem2,
                COALESCE(o."UC1OM3", 0) AS unit_price1,
                COALESCE(o."UC2OM3", 0) AS unit_price2,
                TRIM(COALESCE(o."CYTOM3", 'BHT')) AS currency_code,
                COALESCE(NULLIF(o."CYROM3", 0), 1) AS currency_rate,
                TRIM(COALESCE(o."TWHOM3", '')) AS warehouse_code,
                TRIM(COALESCE(o."STSOM3", 'A')) AS status,
                TRIM(COALESCE(o."APPOM3", 'N')) AS app_code,
                TRIM(COALESCE(o."REJOM3", '')) AS rej_code,
                TRIM(COALESCE(o."PRTOM3", 'N')) AS prt_code,
                TRIM(COALESCE(v."TNMVM1", '')) AS v_name,
                TRIM(COALESCE(v."TA1VM1", '')) AS v_addr1,
                TRIM(COALESCE(v."TA2VM1", '')) AS v_addr2,
                TRIM(COALESCE(cm_cde."TNMCDE", '')) AS company_name,
                TRIM(COALESCE(bn_cde."TNMCDE", '')) AS branch_name,
                TRIM(COALESCE(at_cde."TNMCDE", '')) AS department_name,
                TRIM(COALESCE(rs_cde."TNMCDE", '')) AS rej_name,
                i."QT1IM1" AS inv_qty1,
                i."QT2IM1" AS inv_qty2
            FROM iszdta."BIKOM3" o
            LEFT JOIN iszdta."BIKVM1" v ON TRIM(o."VNOOM3") = TRIM(v."VNOVM1")
            LEFT JOIN iszdta."BIKSTY" s ON TRIM(o."SEROM3") = TRIM(s."SERSTY")
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(o."PRDOM3") = TRIM(p."ITNPM1")
            LEFT JOIN iszdta."BIKIM1" i
                ON TRIM(o."CMPOM3") = TRIM(i."CMPIM1")
               AND TRIM(o."PRDOM3") = TRIM(i."ITNIM1")
               AND TRIM(o."COLOM3") = TRIM(i."COLIM1")
               AND TRIM(o."SEROM3") = TRIM(i."SERIM1")
               AND TRIM(o."TWHOM3") = TRIM(i."WHSIM1")
            LEFT JOIN iszdta."BIKCDE" cm_cde
                ON TRIM(cm_cde."CIDCDE") = 'CM' AND TRIM(cm_cde."CNOCDE") = TRIM(o."CMPOM3")
            LEFT JOIN iszdta."BIKCDE" bn_cde
                ON TRIM(bn_cde."CIDCDE") = 'BN'
               AND TRIM(bn_cde."CNOCDE") = TRIM(o."CMPOM3") || TRIM(o."BRNOM3")
            LEFT JOIN iszdta."BIKCDE" at_cde
                ON TRIM(at_cde."CIDCDE") = 'AT'
               AND TRIM(at_cde."CNOCDE") = TRIM(o."CMPOM3") || TRIM(o."DEPOM3")
            LEFT JOIN iszdta."BIKCDE" rs_cde
                ON TRIM(rs_cde."CIDCDE") = 'RS' AND TRIM(rs_cde."CNOCDE") = TRIM(o."REJOM3")
            WHERE {key_sql}
            ORDER BY o."YAROM3" DESC, o."SEQOM3" ASC
        """),
        params,
    ).mappings().fetchall()

    if not rows:
        raise HTTPException(status_code=404, detail=f"ไม่พบใบสั่งติดตั้งอุปกรณ์ตกแต่งเลขที่ {order_no}")

    first = rows[0]
    target_year = int(first["year"])
    target_cmp = first["company_code"]
    target_brn = first["branch_code"]
    doc_rows = [
        r for r in rows
        if int(r["year"]) == target_year and r["company_code"] == target_cmp and r["branch_code"] == target_brn
    ]

    items: List[Dict[str, Any]] = []
    subtotal = 0.0
    for r in doc_rows:
        q1 = float(r["qty1"] or 0)
        q2 = float(r["qty2"] or 0)
        qr1 = float(r["qty_rem1"] or 0)
        qr2 = float(r["qty_rem2"] or 0)
        u1 = float(r["unit_price1"] or 0)
        u2 = float(r["unit_price2"] or 0)
        line_amt = round(q1 * u1 + q2 * u2, 2)
        if r["status"] == "A":
            subtotal += line_amt

        cvt = float(r["conv_rate"] or 1) or 1.0
        req_base = qr1 * cvt + qr2
        has_inv = r["inv_qty1"] is not None or r["inv_qty2"] is not None
        inv1 = float(r["inv_qty1"] or 0)
        inv2 = float(r["inv_qty2"] or 0)
        inv_base = inv1 * cvt + inv2
        stock_ok = has_inv and (req_base <= inv_base)

        items.append({
            "seq": int(r["seq"] or 0),
            "item_code": r["item_code"],
            "item_name": r["item_name"] or r["item_code"],
            "color_code": r["color_code"],
            "unit1": r["unit1"],
            "unit2": r["unit2"],
            "qty1": q1,
            "qty2": q2,
            "qty_rem1": qr1,
            "qty_rem2": qr2,
            "unit_price1": u1,
            "unit_price2": u2,
            "line_amount": line_amt,
            "warehouse_code": r["warehouse_code"],
            "status": r["status"],
            "app_code": r["app_code"],
            "rej_code": r["rej_code"],
            "prt_code": r["prt_code"],
            "inv_qty1": inv1 if has_inv else None,
            "inv_qty2": inv2 if has_inv else None,
            "stock_ok": stock_ok,
        })

    cy_rate = float(first["currency_rate"] or 1) or 1.0
    total_amount = round(subtotal * cy_rate, 2)
    is_active = first["status"] == "A"
    is_approved = first["app_code"] == "Y"

    return {
        "year": target_year,
        "company_code": target_cmp,
        "company_name": first["company_name"],
        "branch_code": target_brn,
        "branch_name": first["branch_name"],
        "doc_code": first["doc_code"],
        "order_no": int(first["order_no"]),
        "order_date": int(first["order_date"] or 0),
        "order_date_formatted": format_as400_yymmdd(first["order_date"]),
        "department_code": first["department_code"],
        "department_name": first["department_name"],
        "vendor_code": first["vendor_code"],
        "vendor_code_formatted": format_vendor_code(first["vendor_code"]),
        "vendor_name": first["ds1"] or first["v_name"],
        "vendor_address1": first["ds2"] or first["v_addr1"],
        "vendor_address2": first["ds3"] or first["v_addr2"],
        "chassis_no": first["chassis_no"],
        "model_code": first["model_code"],
        "model_name": first["sty_name"] or first["sty_thai_name"] or first["model_code"],
        "currency_code": first["currency_code"],
        "currency_rate": cy_rate,
        "status": first["status"],
        "app_code": first["app_code"],
        "rej_code": first["rej_code"],
        "rej_name": first["rej_name"],
        "prt_code": first["prt_code"],
        "note1": first["nte"],
        "is_approvable": is_active and not is_approved,
        "is_unapprovable": is_active and is_approved,
        "subtotal": round(subtotal, 2),
        "total_amount": total_amount,
        "items": items,
    }


def approve_order(
    db: Session,
    order_no: int,
    approve_code: str,
    reject_reason: Optional[str] = None,
    note1: Optional[str] = None,
    year: Optional[int] = None,
    company_code: Optional[str] = None,
    branch_code: Optional[str] = None,
    user_id: str = "WEBSYS",
) -> Dict[str, Any]:
    app = (approve_code or "").strip().upper()
    if app not in ("Y", "N"):
        raise HTTPException(status_code=400, detail="รหัสอนุมัติต้องเป็น Y (อนุมัติ) หรือ N (ไม่อนุมัติ) เท่านั้น")

    rej = (reject_reason or "").strip()[:5]
    if app == "Y":
        rej = ""

    key_conds = ['TRIM("DCDOM3") = :dcd', '"ORDOM3" = :ord']
    params: Dict[str, Any] = {"dcd": DOC_CODE_INSTALL, "ord": order_no}
    if year is not None:
        key_conds.append('"YAROM3" = :yar')
        params["yar"] = year
    if company_code:
        key_conds.append('TRIM("CMPOM3") = :cmp')
        params["cmp"] = company_code.strip()
    if branch_code:
        key_conds.append('TRIM("BRNOM3") = :brn')
        params["brn"] = branch_code.strip()

    where_sql = " AND ".join(key_conds)
    rows = db.execute(
        text(f"""
            SELECT "YAROM3", TRIM("CMPOM3") AS cmp, TRIM("BRNOM3") AS brn,
                   COALESCE(NULLIF(TRIM("STSOM3"), ''), 'A') AS sts,
                   TRIM(COALESCE("APPOM3", 'N')) AS app
            FROM iszdta."BIKOM3"
            WHERE {where_sql}
            ORDER BY "YAROM3" DESC, "SEQOM3" ASC
        """),
        params,
    ).mappings().fetchall()

    if not rows:
        raise HTTPException(status_code=404, detail=f"ไม่พบใบสั่งติดตั้งอุปกรณ์ตกแต่งเลขที่ {order_no}")

    first = rows[0]
    if first["sts"] != "A":
        raise HTTPException(status_code=400, detail=f"เอกสารเลขที่ {order_no} ถูกยกเลิกแล้ว ไม่สามารถอนุมัติได้")
    if first["app"] == "Y":
        raise HTTPException(status_code=400, detail=f"เอกสารเลขที่ {order_no} อนุมัติไปแล้ว ไม่สามารถอนุมัติซ้ำได้")

    upd_params: Dict[str, Any] = {
        "dcd": DOC_CODE_INSTALL,
        "ord": order_no,
        "yar": int(first["YAROM3"]),
        "cmp": first["cmp"],
        "brn": first["brn"],
        "app": app,
        "rej": rej,
        "usr": (user_id or "WEBSYS").strip()[:10],
    }
    nte_clause = ""
    if note1 is not None:
        nte_clause = ', "NTEOM3" = :nte'
        upd_params["nte"] = note1.strip()[:40]

    db.execute(
        text(f"""
            UPDATE iszdta."BIKOM3"
            SET "APPOM3" = :app,
                "REJOM3" = :rej,
                "USROM3" = :usr
                {nte_clause}
            WHERE TRIM("DCDOM3") = :dcd
              AND "ORDOM3" = :ord
              AND "YAROM3" = :yar
              AND TRIM("CMPOM3") = :cmp
              AND TRIM("BRNOM3") = :brn
              AND COALESCE(NULLIF(TRIM("STSOM3"), ''), 'A') = 'A'
        """),
        upd_params,
    )
    db.commit()

    msg = (
        f"อนุมัติใบสั่งติดตั้งเลขที่ {order_no} เรียบร้อยแล้ว"
        if app == "Y"
        else f"บันทึกไม่อนุมัติ/รอตรวจสอบใบสั่งติดตั้งเลขที่ {order_no} เรียบร้อยแล้ว"
    )
    return {"success": True, "order_no": order_no, "app_code": app, "rej_code": rej, "message": msg}


def cancel_approval(
    db: Session,
    order_no: int,
    year: Optional[int] = None,
    company_code: Optional[str] = None,
    branch_code: Optional[str] = None,
    user_id: str = "WEBSYS",
) -> Dict[str, Any]:
    key_conds = ['TRIM("DCDOM3") = :dcd', '"ORDOM3" = :ord']
    params: Dict[str, Any] = {"dcd": DOC_CODE_INSTALL, "ord": order_no}
    if year is not None:
        key_conds.append('"YAROM3" = :yar')
        params["yar"] = year
    if company_code:
        key_conds.append('TRIM("CMPOM3") = :cmp')
        params["cmp"] = company_code.strip()
    if branch_code:
        key_conds.append('TRIM("BRNOM3") = :brn')
        params["brn"] = branch_code.strip()

    where_sql = " AND ".join(key_conds)
    rows = db.execute(
        text(f"""
            SELECT "YAROM3", TRIM("CMPOM3") AS cmp, TRIM("BRNOM3") AS brn,
                   COALESCE(NULLIF(TRIM("STSOM3"), ''), 'A') AS sts,
                   TRIM(COALESCE("APPOM3", 'N')) AS app
            FROM iszdta."BIKOM3"
            WHERE {where_sql}
            ORDER BY "YAROM3" DESC, "SEQOM3" ASC
        """),
        params,
    ).mappings().fetchall()

    if not rows:
        raise HTTPException(status_code=404, detail=f"ไม่พบใบสั่งติดตั้งอุปกรณ์ตกแต่งเลขที่ {order_no}")

    first = rows[0]
    if first["sts"] != "A":
        raise HTTPException(status_code=400, detail=f"เอกสารเลขที่ {order_no} ถูกยกเลิกไปแล้ว")
    if first["app"] != "Y":
        raise HTTPException(status_code=400, detail=f"เอกสารเลขที่ {order_no} ยังไม่ได้อนุมัติ ไม่สามารถยกเลิกการอนุมัติได้")

    db.execute(
        text("""
            UPDATE iszdta."BIKOM3"
            SET "APPOM3" = 'N',
                "REJOM3" = '',
                "USROM3" = :usr
            WHERE TRIM("DCDOM3") = :dcd
              AND "ORDOM3" = :ord
              AND "YAROM3" = :yar
              AND TRIM("CMPOM3") = :cmp
              AND TRIM("BRNOM3") = :brn
              AND COALESCE(NULLIF(TRIM("STSOM3"), ''), 'A') = 'A'
        """),
        {
            "dcd": DOC_CODE_INSTALL,
            "ord": order_no,
            "yar": int(first["YAROM3"]),
            "cmp": first["cmp"],
            "brn": first["brn"],
            "usr": (user_id or "WEBSYS").strip()[:10],
        },
    )
    db.commit()
    return {
        "success": True,
        "order_no": order_no,
        "app_code": "N",
        "message": f"ยกเลิกการอนุมัติใบสั่งติดตั้งเลขที่ {order_no} เรียบร้อยแล้ว",
    }


def reset_print_flag(
    db: Session,
    order_no: int,
    year: Optional[int] = None,
    company_code: Optional[str] = None,
    branch_code: Optional[str] = None,
    user_id: str = "WEBSYS",
) -> Dict[str, Any]:
    key_conds = ['TRIM("DCDOM3") = :dcd', '"ORDOM3" = :ord', 'COALESCE(NULLIF(TRIM("STSOM3"), \'\'), \'A\') = \'A\'']
    params: Dict[str, Any] = {
        "dcd": DOC_CODE_INSTALL,
        "ord": order_no,
        "usr": (user_id or "WEBSYS").strip()[:10],
    }
    if year is not None:
        key_conds.append('"YAROM3" = :yar')
        params["yar"] = year
    if company_code:
        key_conds.append('TRIM("CMPOM3") = :cmp')
        params["cmp"] = company_code.strip()
    if branch_code:
        key_conds.append('TRIM("BRNOM3") = :brn')
        params["brn"] = branch_code.strip()

    res = db.execute(
        text(f'UPDATE iszdta."BIKOM3" SET "PRTOM3" = \'N\', "USROM3" = :usr WHERE {" AND ".join(key_conds)}'),
        params,
    )
    db.commit()
    if res.rowcount == 0:
        raise HTTPException(status_code=404, detail=f"ไม่พบเอกสารที่สามารถรีเซ็ตสถานะการพิมพ์ได้ ({order_no})")
    return {"success": True, "order_no": order_no, "message": f"รีเซ็ตสถานะการพิมพ์ใบสั่งติดตั้งเลขที่ {order_no} เรียบร้อยแล้ว"}


def batch_approve_orders(
    db: Session,
    items: Optional[List[Dict[str, Any]]] = None,
    order_nos: Optional[List[int]] = None,
    approve_code: str = "Y",
    reject_reason: Optional[str] = None,
    user_id: str = "WEBSYS",
) -> Dict[str, Any]:
    targets: List[Dict[str, Any]] = []
    if items:
        targets = items
    elif order_nos:
        targets = [{"order_no": n, "year": None, "company_code": None, "branch_code": None} for n in order_nos]
    if not targets:
        raise HTTPException(status_code=400, detail="กรุณาเลือกรายการที่ต้องการดำเนินการ")
    app = (approve_code or "").strip().upper()
    if app not in ("Y", "N"):
        raise HTTPException(status_code=400, detail="รหัสอนุมัติไม่ถูกต้อง")

    processed = 0
    for t in targets:
        try:
            approve_order(
                db,
                order_no=int(t["order_no"]),
                approve_code=app,
                reject_reason=reject_reason,
                year=t.get("year"),
                company_code=t.get("company_code"),
                branch_code=t.get("branch_code"),
                user_id=user_id,
            )
            processed += 1
        except HTTPException:
            continue

    verb = "อนุมัติ" if app == "Y" else "บันทึกไม่อนุมัติ"
    return {
        "success": True,
        "count": processed,
        "message": f"{verb}ใบสั่งติดตั้งจำนวน {processed} รายการเรียบร้อยแล้ว",
    }
