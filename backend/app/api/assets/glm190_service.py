"""
GLM190C Business Logic Service
Replicates AS/400 GLM190 (RCPTNM, DUEDTE, CALAS2, CALAS1, CALSAL) against PostgreSQL iszdta schema.
"""
from datetime import datetime
from decimal import Decimal, ROUND_HALF_UP
from typing import Any, Dict, List, Optional, Tuple
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.api.assets.assets_common import (
    RCD_PURCHASE_BF,
    load_company_names,
    load_branch_names,
    load_asset_group_names,
    format_as400_date,
    parse_date_to_as400,
)

NDM = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]


def _split_yymmdd(yymmdd: int) -> Tuple[int, int, int]:
    val = int(yymmdd or 0)
    return val // 10000, (val % 10000) // 100, val % 100


def _join_yymmdd(yy: int, mm: int, dd: int) -> int:
    return (yy % 100) * 10000 + mm * 100 + dd


def _is_valid_yymmdd(yymmdd: int) -> bool:
    yy, mm, dd = _split_yymmdd(yymmdd)
    if mm < 1 or mm > 12 or dd < 1:
        return False
    max_d = NDM[mm] + (1 if mm == 2 and yy % 4 == 0 else 0)
    return dd <= max_d


def add_one_day_yymmdd(yymmdd: int) -> int:
    yy, mm, dd = _split_yymmdd(yymmdd)
    dd += 1
    max_d = NDM[mm] + (1 if mm == 2 and yy % 4 == 0 else 0)
    if dd > max_d:
        dd = 1
        mm += 1
    if mm > 12:
        mm = 1
        yy += 1
    return _join_yymmdd(yy, mm, dd)


def sub_one_day_yymmdd(yymmdd: int) -> int:
    yy, mm, dd = _split_yymmdd(yymmdd)
    dd -= 1
    if dd <= 0:
        mm -= 1
        if mm <= 0:
            yy = (yy - 1) % 100
            mm = 12
        dd = NDM[mm] + (1 if mm == 2 and yy % 4 == 0 else 0)
    return _join_yymmdd(yy, mm, dd)


def compute_end_date_yymmdd(start_yymmdd: int, years: int) -> int:
    if years <= 0:
        return start_yymmdd
    yy, mm, dd = _split_yymmdd(start_yymmdd)
    end_yy = yy + years
    max_d = NDM[mm] + (1 if mm == 2 and end_yy % 4 == 0 else 0)
    if dd > max_d:
        dd = max_d
    return sub_one_day_yymmdd(_join_yymmdd(end_yy, mm, dd))


def count_days_duedte(std_yymmdd: int, end_yymmdd: int) -> Tuple[int, int]:
    """Replicates AS/400 DUEDTE (L2133-2173): returns (wdays, wmont)."""
    if end_yymmdd < std_yymmdd:
        return 0, 0
    yy1, mm1, dd1 = _split_yymmdd(std_yymmdd)
    yy2, mm2, dd2 = _split_yymmdd(end_yymmdd)
    if yy1 == yy2 and mm1 == mm2:
        return max(1, dd2 - dd1 + 1), 1

    wdays = NDM[mm1] - dd1 + 1
    if mm1 == 2 and yy1 % 4 == 0:
        wdays += 1
    wmont = 0
    while (yy1 < yy2) or (yy1 == yy2 and mm1 < mm2):
        mm1 += 1
        wmont += 1
        if mm1 > 12:
            mm1 = 1
            yy1 += 1
        if yy1 == yy2 and mm1 == mm2:
            wdays += dd2
            break
        wdays += NDM[mm1]
        if mm1 == 2 and yy1 % 4 == 0:
            wdays += 1
    return wdays, wmont


def expected_asset_prefix(company_code: str, branch_code: str) -> Optional[str]:
    cmp_c = (company_code or "").strip()
    brn_c = (branch_code or "").strip()
    if cmp_c == "77":
        return {"00": "RB", "01": "PB"}.get(brn_c)
    return {"00": "RY", "01": "PD", "02": "BP"}.get(brn_c)


def build_barcode(group_code: str, type_code: str, dept_code: str, serial_no: int, start_date_num: int) -> str:
    btyp = (group_code[:2] + type_code[:2]).ljust(4)[:4]
    bdep = dept_code.zfill(2)[:2]
    bmat = (type_code[2:4] if len(type_code) >= 4 else "").ljust(2)[:2]
    bser = f"{serial_no:04d}"
    _, mm, _ = _split_yymmdd(start_date_num)
    yy = (start_date_num // 10000) % 100
    return f"{btyp}{bdep}{bmat}-{bser}-{mm:02d}{yy:02d}".ljust(20)


def _d2(val: Decimal) -> Decimal:
    return val.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def _d3(val: Decimal) -> Decimal:
    return val.quantize(Decimal("0.001"), rounding=ROUND_HALF_UP)


def compute_depreciation_schedule(
    cost: float,
    acc_dep: float,
    salvage_value: float,
    acc_dep_date_num: int,
    end_date_num: int,
    years: int,
) -> Dict[str, Any]:
    """Replicates AS/400 CALAS1 + CALSAL (L978-1181) exact daily/monthly rounding."""
    std_as2 = add_one_day_yymmdd(acc_dep_date_num)
    end_as2 = end_date_num
    cst_d = _d2(Decimal(str(cost)))
    adp_d = _d2(Decimal(str(acc_dep)))
    sal_d = _d2(Decimal(str(salvage_value)))

    if years > 0:
        wdays, wmont = count_days_duedte(std_as2, end_as2)
        wdamt = _d3((cst_d - adp_d) / Decimal(wdays)) if wdays > 0 else Decimal("0.000")
    else:
        wdays, wmont = 1, 0
        wdamt = Decimal("0.000")

    rows: List[Dict[str, Any]] = []
    wnum = 1
    wnum1 = 0
    wnum2 = 0
    as1_tat = Decimal("0.00")
    cur_std = std_as2
    first_pass = True

    while wnum2 < wdays:
        if wnum == 1:
            row_std = std_as2
            yy_s, _, _ = _split_yymmdd(row_std)
            row_end = _join_yymmdd(yy_s, 12, 31) if years > 0 else 999999
            if years > 0 and row_end > end_as2:
                row_end = end_as2
        else:
            yy_p, _, _ = _split_yymmdd(cur_std)
            row_std = _join_yymmdd(yy_p + 1, 1, 1)
            wdif = wmont - wnum1
            if wdif >= 12:
                row_end = _join_yymmdd(yy_p + 1, 12, 31)
            else:
                row_end = end_as2
        cur_std = row_std

        wyy, wm, s_dd = _split_yymmdd(row_std)
        months = [Decimal("0.00")] * 12
        last_active_idx = 0

        if years > 0:
            while wm <= 12:
                if first_pass:
                    wwdd = NDM[wm] - s_dd + 1
                else:
                    wwdd = NDM[wm]
                if wm == 2 and wyy % 4 == 0:
                    wwdd += 1
                if wnum2 + wwdd >= wdays:
                    _, _, e_dd = _split_yymmdd(row_end)
                    wwdd = e_dd
                amt_m = _d2(Decimal(wwdd) * wdamt)
                months[wm - 1] = amt_m
                last_active_idx = wm - 1
                wm += 1
                wnum1 += 1
                wnum2 += wwdd
                first_pass = False
                if wnum2 >= wdays:
                    break
        else:
            wnum2 = wdays

        tatas1 = _d2(sum(months))
        as1_tat = _d2(as1_tat + tatas1)
        if wnum2 >= wdays and years > 0:
            adj = _d2((as1_tat + adp_d) - cst_d + sal_d)
            if months[last_active_idx] == Decimal("0.00") and last_active_idx > 0:
                last_active_idx -= 1
            months[last_active_idx] = _d2(months[last_active_idx] - adj)
            tatas1 = _d2(tatas1 - adj)
            as1_tat = _d2(as1_tat - adj)

        rows.append({
            "ypsas1": wnum,
            "stdas1": row_std,
            "endas1": row_end,
            "start_date_fmt": format_as400_date(row_std),
            "end_date_fmt": format_as400_date(row_end) if row_end != 999999 else "99/99/99",
            "months": [float(m) for m in months],
            "tatas1": float(tatas1),
            "is_calsal": False,
        })
        wnum += 1

    if years > 0:
        rows.append({
            "ypsas1": wnum,
            "stdas1": add_one_day_yymmdd(end_as2),
            "endas1": 999999,
            "start_date_fmt": format_as400_date(add_one_day_yymmdd(end_as2)),
            "end_date_fmt": "99/99/99",
            "months": [0.0] * 12,
            "tatas1": 0.0,
            "is_calsal": True,
        })

    return {
        "stdas2": std_as2,
        "endas2": end_as2,
        "wdays": wdays,
        "daily_rate": float(wdamt),
        "total_scheduled_dep": float(_d2(sum(Decimal(str(r["tatas1"])) for r in rows))),
        "rows": rows,
    }


def _raise_err(msg: str, field: Optional[str] = None) -> None:
    raise HTTPException(status_code=400, detail={"message": msg, "field": field})


def validate_and_normalize_glm190(db: Session, req: Any, require_existing: bool = False) -> Dict[str, Any]:
    """Replicates AS/400 RCPTNM (L551-758) validations."""
    cmp_c = (req.company_code or "").strip()
    brn_c = (req.branch or req.branch_code or "").strip()
    dep_c = (req.dept_code or "").strip()
    acc_c = (req.account_code or "").strip()
    typ_c = (req.type_code or "").strip()
    dep_type = (req.dep_type or "").strip()
    vno_c = (req.vendor_no or "").strip()
    desc1 = (req.desc1 or req.serial_name or "").strip()
    desc2 = (req.desc2 or "").strip()
    sts = (req.status or "A").strip() or "A"

    brn_names = load_branch_names(db, cmp_c)
    if not brn_c or brn_c not in brn_names:
        _raise_err("ไม่พบรหัสสาขาในระบบของบริษัทที่เลือก", "branch")

    dep_row = db.execute(text("""
        SELECT TRIM("TNMORG") AS name FROM iszdta."GSKORG"
        WHERE "CMPORG" = :cmp AND "DIVORG" = :brn AND "DEPORG" = :dep
          AND ("SECORG" IS NULL OR TRIM("SECORG") = '')
        LIMIT 1
    """), {"cmp": cmp_c, "brn": brn_c, "dep": dep_c}).mappings().fetchone()
    if not dep_c or not dep_row:
        _raise_err("ไม่พบรหัสแผนกในสาขาที่เลือก", "dept_code")

    if len(acc_c) < 6:
        _raise_err("กรุณาระบุรหัสผังบัญชีแยกประเภทให้ครบถ้วน", "account_code")
    acc_padded = acc_c.ljust(7)
    acc_row = db.execute(text("""
        SELECT TRIM("TNMAC1") AS name FROM iszdta."GSKAC1"
        WHERE "CMPAC1" = :cmp AND "AGPAC1" = :agp AND "ASGAC1" = :asg
          AND "ATPAC1" = :atp AND TRIM("ARNAC1") = :arn
        LIMIT 1
    """), {
        "cmp": cmp_c,
        "agp": acc_padded[0],
        "asg": acc_padded[1],
        "atp": acc_padded[2:4],
        "arn": acc_padded[4:7].strip(),
    }).mappings().fetchone()
    if not acc_row:
        _raise_err("ไม่พบรหัสผังบัญชีแยกประเภทในบริษัทนี้", "account_code")

    grp_c = acc_c[:2]
    cde_row = db.execute(text("""
        SELECT TRIM("TNMCDE") AS name, COALESCE("VA1CDE", 0) AS next_serial
        FROM iszdta."BIKCDE"
        WHERE TRIM("CIDCDE") = :grp AND TRIM("CNOCDE") = :typ
        LIMIT 1
    """), {"grp": grp_c, "typ": typ_c}).mappings().fetchone()
    if not typ_c or not cde_row:
        _raise_err("ไม่พบรหัสประเภทย่อยทรัพย์สินในหมวดบัญชีนี้", "type_code")

    exp_prefix = expected_asset_prefix(cmp_c, brn_c)
    if exp_prefix and typ_c[:2] != exp_prefix:
        _raise_err(f"รหัสประเภทย่อยของสาขา {brn_c} ต้องขึ้นต้นด้วย {exp_prefix}", "type_code")

    de_row = db.execute(text("""
        SELECT TRIM("TNMCDE") AS name FROM iszdta."BIKCDE"
        WHERE TRIM("CIDCDE") = 'DE' AND TRIM("CNOCDE") = :dt LIMIT 1
    """), {"dt": dep_type}).mappings().fetchone()
    if not dep_type or not de_row:
        _raise_err("ไม่พบรหัสวิธีการคิดค่าเสื่อมราคา", "dep_type")

    start_num = parse_date_to_as400(req.start_date)
    if not _is_valid_yymmdd(start_num) or (start_num // 10000) >= 50:
        _raise_err("วันที่รับทรัพย์สินไม่ถูกต้อง", "start_date")

    cost = float(req.cost or 0)
    if cost <= 0:
        _raise_err("กรุณากรอกราคาทุนทรัพย์สินให้มากกว่า 0 บาท", "cost")

    years = int(req.years or 0)
    acc_dep = float(req.acc_dep or 0)
    salvage = float(req.salvage_value or 0)
    acc_dep_date_num = parse_date_to_as400(req.acc_dep_date) if (req.acc_dep_date or "").strip() else 0

    if dep_type == "100":
        years = 0
        acc_dep = 0.0
        end_num = start_num
        acc_dep_date_num = acc_dep_date_num or sub_one_day_yymmdd(start_num)
        salvage = cost
    else:
        if years <= 0:
            _raise_err("กรุณาระบุจำนวนปีอายุการใช้งานให้มากกว่า 0 ปี", "years")
        end_num = compute_end_date_yymmdd(start_num, years)
        if acc_dep == 0 and acc_dep_date_num == 0:
            acc_dep_date_num = sub_one_day_yymmdd(start_num)
        elif acc_dep_date_num == 0:
            acc_dep_date_num = start_num
        if not _is_valid_yymmdd(acc_dep_date_num):
            _raise_err("วันที่คำนวณค่าเสื่อมสะสมยกมาไม่ถูกต้อง", "acc_dep_date")
        if salvage <= 0:
            salvage = 1.0
        if acc_dep >= cost:
            _raise_err("ค่าเสื่อมสะสมยกมาต้องน้อยกว่าราคาทุนทรัพย์สิน", "acc_dep")

    if vno_c:
        v_row = db.execute(text('SELECT 1 FROM iszdta."BIKVM1" WHERE TRIM("VNOVM1") = :vno LIMIT 1'), {"vno": vno_c}).fetchone()
        if not v_row:
            _raise_err("ไม่พบรหัสผู้ขายในทะเบียนเจ้าหนี้/ผู้ขาย", "vendor_no")

    if not desc1:
        _raise_err("กรุณากรอกชื่อ/รายละเอียดทรัพย์สิน บรรทัดที่ 1", "desc1")

    return {
        "company_code": cmp_c,
        "branch_code": brn_c,
        "dept_code": dep_c,
        "dept_name": str(dep_row["name"] or ""),
        "account_code": acc_c,
        "account_name": str(acc_row["name"] or ""),
        "group_code": grp_c,
        "type_code": typ_c,
        "type_name": str(cde_row["name"] or ""),
        "next_serial_preview": int(cde_row["next_serial"] or 0) + 1,
        "dep_type": dep_type,
        "vendor_no": vno_c,
        "start_date_num": start_num,
        "end_date_num": end_num,
        "acc_dep_date_num": acc_dep_date_num,
        "years": years,
        "cost": cost,
        "salvage_value": salvage,
        "acc_dep": acc_dep,
        "desc1": desc1,
        "desc2": desc2,
        "status": sts,
        "doc_date_num": parse_date_to_as400(req.doc_date),
    }


def peek_next_glm190_doc_no(db: Session, company_code: str) -> str:
    row = db.execute(text("""
        SELECT COALESCE("N01NB1", 0) AS cur
        FROM iszdta."BIKNB1"
        WHERE "YARNB1" = 0 AND "CMPNB1" = :cmp
          AND ("BRNNB1" IS NULL OR TRIM("BRNNB1") = '')
          AND TRIM("DCDNB1") = 'AST'
        LIMIT 1
    """), {"cmp": company_code}).mappings().fetchone()
    nxt = int(row["cur"] if row else 0) + 1
    return str(nxt).zfill(6)


def allocate_next_glm190_doc_no(db: Session, company_code: str) -> str:
    upd = db.execute(text("""
        UPDATE iszdta."BIKNB1"
        SET "N01NB1" = COALESCE("N01NB1", 0) + 1
        WHERE "YARNB1" = 0 AND "CMPNB1" = :cmp
          AND ("BRNNB1" IS NULL OR TRIM("BRNNB1") = '')
          AND TRIM("DCDNB1") = 'AST'
        RETURNING "N01NB1"
    """), {"cmp": company_code}).fetchone()
    if upd:
        return str(int(upd[0])).zfill(6)
    db.execute(text("""
        INSERT INTO iszdta."BIKNB1" ("YARNB1", "CMPNB1", "BRNNB1", "DCDNB1", "N01NB1")
        VALUES (0, :cmp, NULL, 'AST', 1)
    """), {"cmp": company_code})
    return "000001"


def get_glm190_lookups(db: Session, company_code: str = "99", branch_code: Optional[str] = None) -> Dict[str, Any]:
    dep_sql = """
        SELECT DISTINCT TRIM("DEPORG") AS code, TRIM("TNMORG") AS name
        FROM iszdta."GSKORG"
        WHERE "CMPORG" = :cmp AND "DEPORG" IS NOT NULL AND TRIM("DEPORG") != ''
          AND ("SECORG" IS NULL OR TRIM("SECORG") = '')
    """
    dep_params: Dict[str, Any] = {"cmp": company_code}
    if branch_code:
        dep_sql += ' AND "DIVORG" = :brn'
        dep_params["brn"] = branch_code
    dep_sql += " ORDER BY code"
    deps = [dict(r) for r in db.execute(text(dep_sql), dep_params).mappings().fetchall()]

    accs_sql = text("""
        SELECT CONCAT(TRIM("AGPAC1"), TRIM("ASGAC1"), LPAD(TRIM("ATPAC1"), 2, '0'), LPAD(TRIM("ARNAC1"), 2, '0')) AS code,
               TRIM("TNMAC1") AS name
        FROM iszdta."GSKAC1"
        WHERE "CMPAC1" = :cmp
          AND ("AGPAC1" = '2' OR ("AGPAC1" = '3' AND "ASGAC1" = '2'))
          AND "ASGAC1" IS NOT NULL AND TRIM("ASGAC1") != ''
          AND "ATPAC1" IS NOT NULL AND TRIM("ATPAC1") != ''
          AND "ARNAC1" IS NOT NULL AND TRIM("ARNAC1") != ''
          AND "TNMAC1" IS NOT NULL AND TRIM("TNMAC1") != ''
        ORDER BY code
    """)
    accounts = [dict(r) for r in db.execute(accs_sql, {"cmp": company_code}).mappings().fetchall()]

    vendors = [dict(r) for r in db.execute(text("""
        SELECT TRIM("VNOVM1") AS code, TRIM("TNMVM1") AS name
        FROM iszdta."BIKVM1"
        WHERE "VNOVM1" IS NOT NULL AND TRIM("VNOVM1") != ''
        ORDER BY code
    """)).mappings().fetchall()]

    asset_types = [dict(r) for r in db.execute(text("""
        SELECT TRIM("CIDCDE") AS group_code, TRIM("CNOCDE") AS type_code,
               TRIM("TNMCDE") AS name, COALESCE("VA1CDE", 0) AS next_serial
        FROM iszdta."BIKCDE"
        WHERE TRIM("CIDCDE") IN ('21', '22', '23', '24', '25', '26', '27', '28', '32')
          AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
        ORDER BY group_code, type_code
    """)).mappings().fetchall()]

    dep_types = [dict(r) for r in db.execute(text("""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name
        FROM iszdta."BIKCDE"
        WHERE TRIM("CIDCDE") = 'DE' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
        ORDER BY code
    """)).mappings().fetchall()]

    company_names = load_company_names(db)
    branch_names = load_branch_names(db, company_code)
    group_names = load_asset_group_names(db)

    return {
        "company_code": company_code,
        "expected_prefix": expected_asset_prefix(company_code, branch_code or "00"),
        "companies": [{"code": k, "name": v} for k, v in company_names.items()],
        "branches": [{"code": k, "name": v} for k, v in branch_names.items() if k != "99"],
        "asset_groups": [{"code": k, "name": v} for k, v in group_names.items()],
        "departments": deps,
        "accounts": accounts,
        "vendors": vendors,
        "dep_types": dep_types,
        "asset_types": asset_types,
        "next_doc_no": peek_next_glm190_doc_no(db, company_code),
    }


def _resolve_acc_dep_date(adt_val: Any, start_val: Any, dep_type: Any) -> str:
    """Return ADTAS2/ADTAS1 formatted date, or compute AS/400 GLM190 brought-forward date when 0."""
    adt_num = int(adt_val or 0)
    if adt_num > 0:
        return format_as400_date(adt_num)
    start_num = int(start_val or 0)
    if start_num <= 0:
        return ""
    if str(dep_type or "").strip() == "100":
        return format_as400_date(start_num)
    return format_as400_date(sub_one_day_yymmdd(start_num))


def list_glm190_records(
    db: Session,
    company_code: str = "99",
    branch_code: Optional[str] = None,
    group_code: Optional[str] = None,
    search: Optional[str] = None,
    page: int = 1,
    limit: int = 10,
) -> Dict[str, Any]:
    where_clauses = ['a1."CMPAS1" = :cmp', 'a1."RCDAS1" = :rcd']
    params: Dict[str, Any] = {"cmp": company_code, "rcd": RCD_PURCHASE_BF}
    if branch_code:
        where_clauses.append('a1."BRNAS1" = :brn')
        params["brn"] = branch_code
    if group_code:
        where_clauses.append('a1."ASBAS1" = :grp')
        params["grp"] = group_code
    if search:
        s = f"%{search.strip().lower()}%"
        where_clauses.append('(LOWER(a1."PD1AS1") LIKE :s OR LOWER(a1."ASTAS1") LIKE :s OR LOWER(a1."RNOAS1") LIKE :s OR LOWER(a1."BARAS1") LIKE :s)')
        params["s"] = s
    where_sql = " AND ".join(where_clauses)

    distinct_cte = f"""
        WITH dedup AS (
            SELECT DISTINCT ON (a1."CMPAS1", a1."BRNAS1", a1."ASBAS1", a1."ASTAS1", a1."SERAS1")
                a1.*
            FROM iszdta."BIKAS1" a1
            WHERE {where_sql}
            ORDER BY a1."CMPAS1", a1."BRNAS1", a1."ASBAS1", a1."ASTAS1", a1."SERAS1", a1."YPSAS1" DESC
        )
    """
    total_count = db.execute(text(distinct_cte + " SELECT COUNT(*) FROM dedup"), params).scalar() or 0
    params["limit"] = limit
    params["offset"] = (page - 1) * limit

    rows = db.execute(text(distinct_cte + """
        SELECT a1."CMPAS1" AS company_code, a1."BRNAS1" AS branch_code, a1."DEPAS1" AS dept_code,
               TRIM(d."TNMORG") AS dept_name, TRIM(a1."RNOAS1") AS doc_no, a1."RDVAS1" AS doc_date,
               a1."ASBAS1" AS group_code, a1."ASTAS1" AS type_code, a1."SERAS1" AS serial_no,
               COALESCE(NULLIF(TRIM(a1."PD1AS1"), ''), a1."ASTAS1") AS asset_name,
               COALESCE(a1."CSTAS1", 0) AS cost,
               COALESCE(a2."ADPAS2", a1."ADPAS1", 0) AS prior_dep,
               COALESCE(a1."TATAS1", 0) AS current_year_dep,
               (COALESCE(a2."ADPAS2", a1."ADPAS1", 0) + COALESCE(a1."TATAS1", 0)) AS acc_dep,
               (COALESCE(a1."CSTAS1", 0) - (COALESCE(a2."ADPAS2", a1."ADPAS1", 0) + COALESCE(a1."TATAS1", 0))) AS net_book_value,
               COALESCE(a1."SALAS1", 0) AS salvage_value,
               COALESCE(NULLIF(a2."ADTAS2", 0), a1."ADTAS1", 0) AS acc_dep_date,
               a1."SDTAS1" AS start_date, a1."EDTAS1" AS end_date, a1."YARAS1" AS years,
               a1."TYPAS1" AS dep_type, TRIM(a1."VNOAS1") AS vendor_no, TRIM(v."TNMVM1") AS vendor_name,
               TRIM(a1."BARAS1") AS barcode, TRIM(a1."PD1AS1") AS desc1, TRIM(a1."PD2AS1") AS desc2,
               COALESCE(NULLIF(TRIM(a1."STSAS1"), ''), 'A') AS status
        FROM dedup a1
        LEFT JOIN LATERAL (
            SELECT a2."ADPAS2", a2."ADTAS2"
            FROM iszdta."BIKAS2" a2
            WHERE a2."CMPAS2" = a1."CMPAS1"
              AND a2."BRNAS2" = a1."BRNAS1"
              AND a2."ASBAS2" = a1."ASBAS1"
              AND a2."ASTAS2" = a1."ASTAS1"
              AND a2."SERAS2" = a1."SERAS1"
              AND a2."RCDAS2" = a1."RCDAS1"
            ORDER BY a2."RSQAS2" ASC
            LIMIT 1
        ) a2 ON TRUE
        LEFT JOIN iszdta."GSKORG" d
            ON d."CMPORG" = a1."CMPAS1" AND d."DIVORG" = a1."BRNAS1" AND d."DEPORG" = a1."DEPAS1" AND (d."SECORG" IS NULL OR TRIM(d."SECORG") = '')
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(v."VNOVM1") = TRIM(a1."VNOAS1")
        ORDER BY (CASE WHEN COALESCE(a1."RDVAS1", 0) = 0 THEN 0
                       WHEN a1."RDVAS1" >= 500000 THEN 19000000 + a1."RDVAS1"
                       ELSE 20000000 + a1."RDVAS1" END) DESC,
                 (CASE WHEN COALESCE(a1."SDTAS1", 0) = 0 THEN 0
                       WHEN a1."SDTAS1" >= 500000 THEN 19000000 + a1."SDTAS1"
                       ELSE 20000000 + a1."SDTAS1" END) DESC,
                 a1."SERAS1" DESC
        LIMIT :limit OFFSET :offset
    """), params).mappings().fetchall()

    company_names = load_company_names(db)
    group_names = load_asset_group_names(db)
    items = []
    for r in rows:
        grp, typ, ser = str(r["group_code"] or "").strip(), str(r["type_code"] or "").strip(), int(r["serial_no"] or 0)
        items.append({
            "asset_code": f"{grp}-{typ}-{ser:04d}",
            "company_code": str(r["company_code"] or "").strip(),
            "company_name": company_names.get(str(r["company_code"] or "").strip(), ""),
            "branch_code": str(r["branch_code"] or "").strip(),
            "dept_code": str(r["dept_code"] or "").strip(),
            "dept_name": str(r["dept_name"] or "").strip() or f"แผนก {r['dept_code']}",
            "doc_no": str(r["doc_no"] or "").strip(),
            "doc_date": format_as400_date(r["doc_date"]),
            "group_code": grp,
            "group_name": group_names.get(grp, f"หมวด {grp}"),
            "type_code": typ,
            "serial_no": ser,
            "asset_name": str(r["asset_name"] or "").strip(),
            "cost": float(r["cost"] or 0),
            "prior_dep": float(r["prior_dep"] or 0),
            "current_year_dep": float(r["current_year_dep"] or 0),
            "acc_dep": float(r["acc_dep"] or 0),
            "acc_dep_date": _resolve_acc_dep_date(r["acc_dep_date"], r["start_date"], r["dep_type"]),
            "net_book_value": float(r["net_book_value"] or 0),
            "salvage_value": float(r["salvage_value"] or 1.0),
            "start_date": format_as400_date(r["start_date"]),
            "end_date": format_as400_date(r["end_date"]),
            "years": int(r["years"] or 0),
            "dep_type": str(r["dep_type"] or "101").strip(),
            "vendor_no": str(r["vendor_no"] or "").strip(),
            "vendor_name": str(r["vendor_name"] or "").strip(),
            "barcode": str(r["barcode"] or "").strip(),
            "desc1": str(r["desc1"] or "").strip(),
            "desc2": str(r["desc2"] or "").strip(),
            "status": str(r["status"] or "A").strip(),
        })
    return {"company_code": company_code, "company_name": company_names.get(company_code, f"บริษัท {company_code}"), "total": total_count, "page": page, "limit": limit, "items": items}


def get_glm190_detail(
    db: Session,
    company_code: str,
    branch_code: str,
    group_code: str,
    type_code: str,
    serial_no: int,
    doc_no: Optional[str] = None,
) -> Dict[str, Any]:
    as2 = db.execute(text("""
        SELECT a2.*, TRIM(v."TNMVM1") AS vendor_name
        FROM iszdta."BIKAS2" a2
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(v."VNOVM1") = TRIM(a2."VNOAS2")
        WHERE a2."CMPAS2" = :cmp AND a2."BRNAS2" = :brn AND a2."RCDAS2" = :rcd
          AND a2."ASBAS2" = :grp AND a2."ASTAS2" = :typ AND a2."SERAS2" = :ser
        ORDER BY a2."RSQAS2" ASC
        LIMIT 1
    """), {
        "cmp": company_code,
        "brn": branch_code,
        "rcd": RCD_PURCHASE_BF,
        "grp": group_code,
        "typ": type_code,
        "ser": serial_no,
    }).mappings().fetchone()
    if not as2 and doc_no:
        as2 = db.execute(text("""
            SELECT a2.*, TRIM(v."TNMVM1") AS vendor_name
            FROM iszdta."BIKAS2" a2
            LEFT JOIN iszdta."BIKVM1" v ON TRIM(v."VNOVM1") = TRIM(a2."VNOAS2")
            WHERE a2."CMPAS2" = :cmp AND a2."BRNAS2" = :brn AND a2."RCDAS2" = :rcd AND TRIM(a2."RNOAS2") = :doc_no
            LIMIT 1
        """), {"cmp": company_code, "brn": branch_code, "rcd": RCD_PURCHASE_BF, "doc_no": doc_no.strip()}).mappings().fetchone()

    sched_rows = db.execute(text("""
        SELECT "YPSAS1", "STDAS1", "ENDAS1", "A01AS1", "A02AS1", "A03AS1", "A04AS1",
               "A05AS1", "A06AS1", "A07AS1", "A08AS1", "A09AS1", "A10AS1", "A11AS1", "A12AS1",
               "TATAS1", "CSTAS1", "ADPAS1", "ADTAS1", "SALAS1", "SDTAS1", "EDTAS1",
               "DEPAS1", "YARAS1", "TYPAS1", "VNOAS1", "BARAS1", "PD1AS1", "PD2AS1", "RNOAS1", "RDVAS1", "STSAS1"
        FROM iszdta."BIKAS1"
        WHERE "CMPAS1" = :cmp AND "BRNAS1" = :brn AND "ASBAS1" = :grp AND "ASTAS1" = :typ AND "SERAS1" = :ser
        ORDER BY "YPSAS1" ASC
    """), {"cmp": company_code, "brn": branch_code, "grp": group_code, "typ": type_code, "ser": serial_no}).mappings().fetchall()

    schedule = []
    for r in sched_rows:
        end_i = int(r["ENDAS1"] or 0)
        schedule.append({
            "ypsas1": int(r["YPSAS1"] or 0),
            "stdas1": int(r["STDAS1"] or 0),
            "endas1": end_i,
            "start_date_fmt": format_as400_date(r["STDAS1"]),
            "end_date_fmt": "99/99/99" if end_i == 999999 else format_as400_date(end_i),
            "months": [float(r[f"A{m:02d}AS1"] or 0) for m in range(1, 13)],
            "tatas1": float(r["TATAS1"] or 0),
            "is_calsal": end_i == 999999 and float(r["TATAS1"] or 0) == 0,
        })

    header: Dict[str, Any] = {}
    if as2:
        acc_code = f"{str(as2['AGPAS2'] or '').strip()}{str(as2['ASGAS2'] or '').strip()}{str(as2['ATPAS2'] or '').strip()}{str(as2['ARNAS2'] or '').strip()}"
        header = {
            "in_bikas2": True,
            "doc_no": str(as2["RNOAS2"] or "").strip(),
            "doc_date": format_as400_date(as2["RDVAS2"]),
            "status": str(as2["STSAS2"] or "A").strip(),
            "branch": str(as2["BRNAS2"] or branch_code).strip(),
            "dept_code": str(as2["DEPAS2"] or "").strip(),
            "account_code": acc_code,
            "account_name": str(as2["TNMAS2"] or "").strip(),
            "group_code": str(as2["ASBAS2"] or group_code).strip(),
            "type_code": str(as2["ASTAS2"] or type_code).strip(),
            "serial_no": int(as2["SERAS2"] or serial_no),
            "dep_type": str(as2["TYPAS2"] or "101").strip(),
            "vendor_no": str(as2["VNOAS2"] or "").strip(),
            "vendor_name": str(as2["vendor_name"] or "").strip(),
            "start_date": format_as400_date(as2["RDVAS2"]),
            "end_date": format_as400_date(as2["ENDAS2"]),
            "years": int(as2["YARAS2"] or 0),
            "cost": float(as2["CSTAS2"] or 0),
            "salvage_value": float(as2["SALAS2"] or 1.0),
            "acc_dep": float(as2["ADPAS2"] or 0),
            "acc_dep_date": _resolve_acc_dep_date(as2["ADTAS2"], as2["STDAS2"] or as2["RDVAS2"], as2["TYPAS2"]),
            "desc1": str(as2["PD1AS2"] or "").strip(),
            "desc2": str(as2["PD2AS2"] or "").strip(),
            "barcode": str(as2["BARAS2"] or "").strip(),
        }
    elif sched_rows:
        first = sched_rows[0]
        header = {
            "in_bikas2": False,
            "doc_no": str(first["RNOAS1"] or "").strip(),
            "doc_date": format_as400_date(first["RDVAS1"]),
            "status": str(first["STSAS1"] or "A").strip() or "A",
            "branch": branch_code,
            "dept_code": str(first["DEPAS1"] or "").strip(),
            "account_code": "",
            "account_name": "",
            "group_code": group_code,
            "type_code": type_code,
            "serial_no": serial_no,
            "dep_type": str(first["TYPAS1"] or "101").strip(),
            "vendor_no": str(first["VNOAS1"] or "").strip(),
            "vendor_name": "",
            "start_date": format_as400_date(first["SDTAS1"] or first["RDVAS1"]),
            "end_date": format_as400_date(first["EDTAS1"] or first["ENDAS1"]),
            "years": int(first["YARAS1"] or 0),
            "cost": float(first["CSTAS1"] or 0),
            "salvage_value": float(first["SALAS1"] or 1.0),
            "acc_dep": float(first["ADPAS1"] or 0),
            "acc_dep_date": _resolve_acc_dep_date(first["ADTAS1"], first["SDTAS1"] or first["RDVAS1"], first["TYPAS1"]),
            "desc1": str(first["PD1AS1"] or "").strip(),
            "desc2": str(first["PD2AS1"] or "").strip(),
            "barcode": str(first["BARAS1"] or "").strip(),
        }
    return {"header": header, "schedule": schedule}


def preview_glm190_entry(db: Session, req: Any) -> Dict[str, Any]:
    v = validate_and_normalize_glm190(db, req)
    serial_no = int(req.serial_no or 0) or v["next_serial_preview"]
    sched = compute_depreciation_schedule(
        v["cost"], v["acc_dep"], v["salvage_value"], v["acc_dep_date_num"], v["end_date_num"], v["years"]
    )
    barcode = build_barcode(v["group_code"], v["type_code"], v["dept_code"], serial_no, v["start_date_num"])
    return {
        "normalized": {
            **v,
            "serial_no": serial_no,
            "end_date": format_as400_date(v["end_date_num"]),
            "acc_dep_date": format_as400_date(v["acc_dep_date_num"]),
            "barcode": barcode.strip(),
        },
        "schedule": sched,
    }


def save_glm190_entry(db: Session, req: Any) -> Dict[str, Any]:
    v = validate_and_normalize_glm190(db, req)
    doc_no = (req.doc_no or "").strip()
    is_edit = bool(getattr(req, "is_edit", False))

    orig_brn = (getattr(req, "orig_branch_code", None) or v["branch_code"]).strip()
    orig_grp = (getattr(req, "orig_group_code", None) or v["group_code"]).strip()
    orig_typ = (getattr(req, "orig_type_code", None) or v["type_code"]).strip()
    orig_ser = int(getattr(req, "orig_serial_no", None) or req.serial_no or 0)

    existing_as2 = None
    if doc_no and doc_no.upper() != "NEW":
        existing_as2 = db.execute(text("""
            SELECT "CMPAS2", "BRNAS2", "ASBAS2", "ASTAS2", "SERAS2", TRIM("RNOAS2") AS rno
            FROM iszdta."BIKAS2"
            WHERE "CMPAS2" = :cmp AND "BRNAS2" = :brn AND "RCDAS2" = :rcd AND TRIM("RNOAS2") = :doc_no AND "RSQAS2" = 1
            LIMIT 1
        """), {"cmp": v["company_code"], "brn": orig_brn, "rcd": RCD_PURCHASE_BF, "doc_no": doc_no}).mappings().fetchone()

    existing_as1 = None
    if is_edit and orig_ser > 0:
        existing_as1 = db.execute(text("""
            SELECT "CMPAS1", "BRNAS1", "ASBAS1", "ASTAS1", "SERAS1", TRIM("RNOAS1") AS rno
            FROM iszdta."BIKAS1"
            WHERE "CMPAS1" = :cmp AND "BRNAS1" = :brn AND "ASBAS1" = :grp AND "ASTAS1" = :typ AND "SERAS1" = :ser
            ORDER BY "YPSAS1" DESC
            LIMIT 1
        """), {"cmp": v["company_code"], "brn": orig_brn, "grp": orig_grp, "typ": orig_typ, "ser": orig_ser}).mappings().fetchone()
        if not existing_as2:
            existing_as2 = db.execute(text("""
                SELECT "CMPAS2", "BRNAS2", "ASBAS2", "ASTAS2", "SERAS2", TRIM("RNOAS2") AS rno
                FROM iszdta."BIKAS2"
                WHERE "CMPAS2" = :cmp AND "BRNAS2" = :brn AND "ASBAS2" = :grp AND "ASTAS2" = :typ AND "SERAS2" = :ser
                  AND "RCDAS2" = :rcd
                LIMIT 1
            """), {"cmp": v["company_code"], "brn": orig_brn, "grp": orig_grp, "typ": orig_typ, "ser": orig_ser, "rcd": RCD_PURCHASE_BF}).mappings().fetchone()

    if existing_as2 or existing_as1:
        if existing_as1:
            db.execute(text("""
                DELETE FROM iszdta."BIKAS1"
                WHERE "CMPAS1" = :cmp AND "BRNAS1" = :brn AND "ASBAS1" = :grp AND "ASTAS1" = :typ AND "SERAS1" = :ser
            """), {"cmp": existing_as1["CMPAS1"], "brn": existing_as1["BRNAS1"], "grp": existing_as1["ASBAS1"], "typ": existing_as1["ASTAS1"], "ser": existing_as1["SERAS1"]})
        if existing_as2:
            db.execute(text("""
                DELETE FROM iszdta."BIKAS1"
                WHERE "CMPAS1" = :cmp AND "BRNAS1" = :brn AND "ASBAS1" = :grp AND "ASTAS1" = :typ AND "SERAS1" = :ser
            """), {"cmp": existing_as2["CMPAS2"], "brn": existing_as2["BRNAS2"], "grp": existing_as2["ASBAS2"], "typ": existing_as2["ASTAS2"], "ser": existing_as2["SERAS2"]})
            db.execute(text("""
                DELETE FROM iszdta."BIKAS2"
                WHERE "CMPAS2" = :cmp AND "BRNAS2" = :brn AND "RCDAS2" = :rcd
                  AND (("ASBAS2" = :grp AND "ASTAS2" = :typ AND "SERAS2" = :ser) OR TRIM("RNOAS2") = :doc_no)
            """), {
                "cmp": existing_as2["CMPAS2"], "brn": existing_as2["BRNAS2"], "rcd": RCD_PURCHASE_BF,
                "grp": existing_as2["ASBAS2"], "typ": existing_as2["ASTAS2"], "ser": existing_as2["SERAS2"],
                "doc_no": existing_as2["rno"] or doc_no,
            })

        if not doc_no or doc_no.upper() == "NEW":
            doc_no = (existing_as2["rno"] if existing_as2 else "") or (existing_as1["rno"] if existing_as1 else "") or allocate_next_glm190_doc_no(db, v["company_code"])

        same_group_type = (v["group_code"] == orig_grp and v["type_code"] == orig_typ)
        if same_group_type and (orig_ser > 0 or existing_as2):
            serial_no = int(orig_ser or (existing_as2["SERAS2"] if existing_as2 else 0) or req.serial_no or 1)
        else:
            upd_cde = db.execute(text("""
                UPDATE iszdta."BIKCDE"
                SET "VA1CDE" = COALESCE("VA1CDE", 0) + 1
                WHERE TRIM("CIDCDE") = :grp AND TRIM("CNOCDE") = :typ
                RETURNING "VA1CDE"
            """), {"grp": v["group_code"], "typ": v["type_code"]}).fetchone()
            serial_no = int(upd_cde[0]) if upd_cde else (int(req.serial_no or 0) or 1)
    else:
        if not doc_no or doc_no.upper() == "NEW" or not is_edit:
            doc_no = allocate_next_glm190_doc_no(db, v["company_code"])
        upd_cde = db.execute(text("""
            UPDATE iszdta."BIKCDE"
            SET "VA1CDE" = COALESCE("VA1CDE", 0) + 1
            WHERE TRIM("CIDCDE") = :grp AND TRIM("CNOCDE") = :typ
            RETURNING "VA1CDE"
        """), {"grp": v["group_code"], "typ": v["type_code"]}).fetchone()
        serial_no = int(upd_cde[0]) if upd_cde else (int(req.serial_no or 0) or 1)

    barcode = build_barcode(v["group_code"], v["type_code"], v["dept_code"], serial_no, v["start_date_num"])
    sched = compute_depreciation_schedule(
        v["cost"], v["acc_dep"], v["salvage_value"], v["acc_dep_date_num"], v["end_date_num"], v["years"]
    )
    acc = v["account_code"].ljust(7)
    db.execute(text("""
        INSERT INTO iszdta."BIKAS2" (
            "STSAS2", "CMPAS2", "BRNAS2", "DEPAS2", "RCDAS2", "RNOAS2", "RSQAS2", "RDVAS2",
            "VNOAS2", "AMPAS2", "AGPAS2", "ASGAS2", "ATPAS2", "ARNAS2", "TNMAS2",
            "RDTAS2", "ASBAS2", "ASTAS2", "SERAS2", "BARAS2", "STDAS2", "ENDAS2", "FDTAS2",
            "NDYAS2", "AVRAS2", "YARAS2", "TYPAS2", "CSTAS2", "ADPAS2", "ADTAS2", "SALAS2",
            "PD1AS2", "PD2AS2", "VUPAS2", "ABBAS2"
        ) VALUES (
            :sts, :cmp, :brn, :dep, :rcd, :doc_no, 1, :rdv,
            :vno, 'RC', :agp, :asg, :atp, :arn, :tnm,
            :rdv, :grp, :typ, :ser, :bar, :std, :end, :end,
            :ndy, :avr, :yrs, :tde, :cst, :adp, :adt, :sal,
            :pd1, :pd2, 'N', :abb
        )
    """), {
        "sts": v["status"], "cmp": v["company_code"], "brn": v["branch_code"], "dep": v["dept_code"],
        "rcd": RCD_PURCHASE_BF, "doc_no": doc_no, "rdv": v["start_date_num"], "vno": v["vendor_no"],
        "agp": acc[0], "asg": acc[1], "atp": acc[2:4], "arn": acc[4:7], "tnm": v["account_name"][:40],
        "grp": v["group_code"], "typ": v["type_code"], "ser": serial_no, "bar": barcode,
        "std": sched["stdas2"], "end": sched["endas2"], "ndy": sched["wdays"], "avr": sched["daily_rate"],
        "yrs": v["years"], "tde": v["dep_type"], "cst": v["cost"], "adp": v["acc_dep"], "adt": v["acc_dep_date_num"],
        "sal": v["salvage_value"], "pd1": v["desc1"][:50], "pd2": v["desc2"][:50], "abb": v["branch_code"],
    })

    for row in sched["rows"]:
        m = row["months"]
        db.execute(text("""
            INSERT INTO iszdta."BIKAS1" (
                "STSAS1", "CMPAS1", "BRNAS1", "DEPAS1", "ASBAS1", "ASTAS1", "SERAS1", "YPSAS1",
                "STDAS1", "ENDAS1", "YARAS1", "TYPAS1", "CSTAS1", "ADPAS1", "ADTAS1", "SALAS1",
                "PD1AS1", "PD2AS1", "RCDAS1", "RNOAS1", "RSQAS1", "RDVAS1",
                "A01AS1", "A02AS1", "A03AS1", "A04AS1", "A05AS1", "A06AS1",
                "A07AS1", "A08AS1", "A09AS1", "A10AS1", "A11AS1", "A12AS1",
                "TATAS1", "SDTAS1", "EDTAS1", "VNOAS1", "BARAS1"
            ) VALUES (
                :sts, :cmp, :brn, :dep, :grp, :typ, :ser, :yps,
                :std, :end, :yrs, :tde, :cst, :adp, :adt, :sal,
                :pd1, :pd2, :rcd, :doc_no, 1, :rdv,
                :m01, :m02, :m03, :m04, :m05, :m06,
                :m07, :m08, :m09, :m10, :m11, :m12,
                :tat, :sdt, :edt, :vno, :bar
            )
        """), {
            "sts": v["status"], "cmp": v["company_code"], "brn": v["branch_code"], "dep": v["dept_code"],
            "grp": v["group_code"], "typ": v["type_code"], "ser": serial_no, "yps": row["ypsas1"],
            "std": row["stdas1"], "end": row["endas1"], "yrs": v["years"], "tde": v["dep_type"],
            "cst": v["cost"], "adp": v["acc_dep"], "adt": v["acc_dep_date_num"], "sal": v["salvage_value"],
            "pd1": v["desc1"][:50], "pd2": v["desc2"][:50], "rcd": RCD_PURCHASE_BF, "doc_no": doc_no, "rdv": v["start_date_num"],
            "m01": m[0], "m02": m[1], "m03": m[2], "m04": m[3], "m05": m[4], "m06": m[5],
            "m07": m[6], "m08": m[7], "m09": m[8], "m10": m[9], "m11": m[10], "m12": m[11],
            "tat": row["tatas1"], "sdt": sched["stdas2"], "edt": sched["endas2"], "vno": v["vendor_no"], "bar": barcode,
        })

    db.commit()
    asset_code = f"{v['group_code']}-{v['type_code']}-{serial_no:04d}"
    return {
        "status": "success",
        "message": f"บันทึกข้อมูลทะเบียนทรัพย์สินและตารางค่าเสื่อมราคา {asset_code} (เลขที่ {doc_no}) เรียบร้อยแล้ว",
        "asset_code": asset_code,
        "doc_no": doc_no,
        "serial_no": serial_no,
        "barcode": barcode.strip(),
        "schedule_rows_count": len(sched["rows"]),
        "schedule": sched,
    }
