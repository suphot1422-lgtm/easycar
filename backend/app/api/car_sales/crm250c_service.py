"""
CRM250C Service — บันทึก/แก้ไข ใบติดตั้ง/ใบสั่งซื้อ อุปกรณ์ตกแต่ง
Blueprint: AS/400 CARSRC(CRM250, CRM250C, CRM250S, CRM251, CRM251P, CRM252P)
Tables: iszdta.BIKOM5, iszdta.BIKOM3, iszdta.BIKOT3, iszdta.BIKNB1,
        iszdta.BIKVM1, iszdta.BIKCM1, iszdta.BIKPM1, iszdta.BIKMAS, iszdta.BIKCDE
"""
from typing import Any, Dict, List, Optional
import datetime
from decimal import Decimal
from fastapi import HTTPException
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session


def fmt_date(num_date: Optional[Any]) -> str:
    """Format AS/400 YYMMDD or YYYYMMDD to DD/MM/YY."""
    if not num_date or int(num_date) == 0:
        return ""
    s = str(int(num_date)).zfill(6)
    if len(s) == 6:
        return f"{s[4:6]}/{s[2:4]}/{s[0:2]}"
    if len(s) == 8:
        return f"{s[6:8]}/{s[4:6]}/{s[2:4]}"
    return str(num_date)


def parse_date_yymmdd(d_str: Optional[Any]) -> int:
    """Parse DD/MM/YY, DD/MM/YYYY, or YYYY-MM-DD to AS/400 numeric YYMMDD."""
    if d_str is None or str(d_str).strip() == "":
        raise HTTPException(status_code=400, detail="กรุณาระบุวันที่เอกสาร")
    if isinstance(d_str, (int, float, Decimal)):
        n = int(d_str)
        s_n = str(n).zfill(6)
        if len(s_n) != 6:
            raise HTTPException(status_code=400, detail=f"รูปแบบวันที่ไม่ถูกต้อง: {d_str}")
        yy, mm, dd = int(s_n[0:2]), int(s_n[2:4]), int(s_n[4:6])
        try:
            datetime.date(2000 + yy, mm, dd)
        except ValueError:
            raise HTTPException(status_code=400, detail=f"วันที่ไม่ถูกต้อง: {d_str}")
        return n
    s = str(d_str).strip().replace("-", "/").replace(".", "/")
    if s.isdigit() and len(s) == 6:
        yy, mm, dd = int(s[0:2]), int(s[2:4]), int(s[4:6])
        try:
            datetime.date(2000 + yy, mm, dd)
        except ValueError:
            raise HTTPException(status_code=400, detail=f"วันที่ไม่ถูกต้อง: {d_str}")
        return int(s)
    parts = s.split("/")
    if len(parts) == 3 and all(p.isdigit() for p in parts):
        if len(parts[0]) == 4:
            yr, mm, dd = int(parts[0]), int(parts[1]), int(parts[2])
        else:
            dd, mm, yr = int(parts[0]), int(parts[1]), int(parts[2])
        if yr > 2400:
            yr -= 543
        full_yr = yr if yr >= 100 else 2000 + yr
        try:
            datetime.date(full_yr, mm, dd)
        except ValueError:
            raise HTTPException(status_code=400, detail=f"วันที่ไม่ถูกต้อง: {d_str}")
        return (full_yr % 100) * 10000 + mm * 100 + dd
    raise HTTPException(status_code=400, detail=f"รูปแบบวันที่ไม่ถูกต้อง: {d_str}")


def issue_type_to_dcd(issue_type: str) -> str:
    t = (issue_type or "1").strip()
    if t == "2":
        return "502"
    if t == "3":
        return "504"
    return "503"


def dcd_to_issue_type(dcd: str) -> str:
    d = (dcd or "").strip()
    if d == "502":
        return "2"
    if d == "504":
        return "3"
    return "1"


def dcd_to_name(dcd: str) -> str:
    d = (dcd or "").strip()
    if d == "503":
        return "ใบสั่งซื้ออุปกรณ์ตกแต่ง"
    if d == "502":
        return "ใบสั่งติดตั้งอุปกรณ์ตกแต่ง"
    if d == "504":
        return "ใบสั่งของแถม TIS"
    return "ใบสั่งซื้อ/ติดตั้ง"


def dcd_to_eng_title(dcd: str) -> str:
    d = (dcd or "").strip()
    if d == "503":
        return "PURCHASE ORDER"
    if d == "502":
        return "INSTALLATION ORDER"
    if d == "504":
        return "CAMPAIGN TIS ORDER"
    return "ACCESSORY ORDER"


class Crm250LineInput(BaseModel):
    booking_seq: int
    item_code: str
    qty1: float = 0
    qty2: float = 0
    unit_cost1: float = 0
    unit_cost2: float = 0
    vat_flag: str = "Y"
    chassis_no: str = ""
    engine_no: str = ""
    color_code: str = ""
    booking_date: int = 0


class Crm250OrderPayload(BaseModel):
    company_code: str = "99"
    branch_code: str = "00"
    issue_type: str = "1"  # 1=503, 2=502, 3=504
    doc_date: str
    booking_year: int
    booking_order_no: int
    vendor_code: str
    vat_flag: str = "Y"
    items: List[Crm250LineInput]


class Crm250CancelPayload(BaseModel):
    reason: Optional[str] = None


def next_biknb1_doc_no(db: Session, company: str, branch: str, doc_code: str, doc_yymmdd: int) -> int:
    """Generate next 6-digit doc no from iszdta.BIKNB1 monthly column (N01NB1..N12NB1)."""
    s = str(doc_yymmdd).zfill(6)
    yar = int(s[0:2])
    mm = int(s[2:4])
    if mm < 1 or mm > 12:
        raise HTTPException(status_code=400, detail="เดือนของวันที่เอกสารไม่ถูกต้อง")
    col = f"N{mm:02d}NB1"

    row = db.execute(text(f"""
        SELECT COALESCE("{col}", 0) AS cur_no
        FROM iszdta."BIKNB1"
        WHERE TRIM("CMPNB1") = :cmp
          AND TRIM("BRNNB1") = :brn
          AND TRIM("DCDNB1") = :dcd
          AND "YARNB1" = :yar
        FOR UPDATE
    """), {"cmp": company.strip(), "brn": branch.strip(), "dcd": doc_code.strip(), "yar": yar}).mappings().first()

    if not row:
        raise HTTPException(
            status_code=400,
            detail=f"ไม่พบข้อมูลเลขที่รันเอกสารอัตโนมัติสำหรับบริษัท {company} สาขา {branch} ประเภท {doc_code} ปี {yar}",
        )

    cur_no = int(row["cur_no"] or 0)
    if cur_no == 0:
        next_no = mm * 10000 + 1
    else:
        next_no = cur_no + 1

    db.execute(text(f"""
        UPDATE iszdta."BIKNB1"
        SET "{col}" = :nxt
        WHERE TRIM("CMPNB1") = :cmp
          AND TRIM("BRNNB1") = :brn
          AND TRIM("DCDNB1") = :dcd
          AND "YARNB1" = :yar
    """), {"nxt": next_no, "cmp": company.strip(), "brn": branch.strip(), "dcd": doc_code.strip(), "yar": yar})
    return next_no


def validate_doc_date_rules(db: Session, doc_yymmdd: int) -> None:
    """CRM250 RTN002 date checks: lock date (BIKCDE DA/501) and not future date."""
    s = str(doc_yymmdd).zfill(6)
    mm = int(s[2:4])
    if mm < 1 or mm > 12:
        raise HTTPException(status_code=400, detail="วันที่เอกสารไม่ถูกต้อง กรุณาตรวจสอบเดือน")

    today_yymmdd = int(datetime.datetime.now().strftime("%y%m%d"))
    if doc_yymmdd > today_yymmdd:
        raise HTTPException(status_code=400, detail="วันที่เอกสารต้องไม่เกินวันที่ปัจจุบัน")

    lock_row = db.execute(text("""
        SELECT "VA1CDE" FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'DA' AND TRIM("CNOCDE") = '501'
        LIMIT 1
    """)).mappings().first()
    if lock_row and lock_row["VA1CDE"]:
        lock_dmy = int(lock_row["VA1CDE"])
        ls = str(lock_dmy).zfill(6)
        lock_yymmdd = int(f"{ls[4:6]}{ls[2:4]}{ls[0:2]}")
        if doc_yymmdd < lock_yymmdd:
            raise HTTPException(
                status_code=400,
                detail=f"วันที่เอกสาร ({fmt_date(doc_yymmdd)}) น้อยกว่าวันที่ปิดงวดระบบ ({fmt_date(lock_yymmdd)})",
            )


def resolve_customer_info(db: Session, cmp_code: str, brn_code: str, cno: str) -> Dict[str, str]:
    """Resolve customer name & addresses per CRM250 RTN002 (BIKMAS if '1*', BIKCM1 if '2*')."""
    cno_s = (cno or "").strip()
    if not cno_s:
        return {"name": "", "addr1": "", "addr2": "", "tax_id": "", "branch_name": ""}

    if cno_s.startswith("1"):
        try:
            epn = int(cno_s[1:]) if len(cno_s) > 1 else int(cno_s)
        except ValueError:
            epn = 0
        row = db.execute(text("""
            SELECT COALESCE(TRIM(p."TNMCDE"), '') AS pre,
                   COALESCE(TRIM(m."FNMMAS"), '') AS fnm,
                   COALESCE(TRIM(m."LNMMAS"), '') AS lnm,
                   COALESCE(TRIM(m."AD1MAS"), '') AS ad1,
                   COALESCE(TRIM(m."AD2MAS"), '') AS ad2
            FROM iszdta."BIKMAS" m
            LEFT JOIN iszdta."BIKCDE" p
              ON p."CIDCDE" = 'PE' AND TRIM(p."CNOCDE") = TRIM(m."PREMAS")
            WHERE TRIM(m."CMPMAS") = :cmp AND TRIM(m."DIVMAS") = :brn
              AND TRIM(m."ETYMAS") = '1' AND m."EPNMAS" = :epn
            LIMIT 1
        """), {"cmp": cmp_code.strip(), "brn": brn_code.strip(), "epn": epn}).mappings().first()
        if row:
            full_name = f"{row['pre']} {row['fnm']} {row['lnm']}".strip()
            return {"name": full_name, "addr1": row["ad1"], "addr2": row["ad2"], "tax_id": "", "branch_name": ""}

    row_cm = db.execute(text("""
        SELECT COALESCE(TRIM(c."TNMCM1"), '') AS tnm,
               COALESCE(TRIM(c."TA1CM1"), '') AS ta1,
               COALESCE(TRIM(c."TA2CM1"), '') AS ta2
        FROM iszdta."BIKCM1" c
        WHERE TRIM(c."CNOCM1") = :cno
        LIMIT 1
    """), {"cno": cno_s}).mappings().first()
    if row_cm:
        return {"name": row_cm["tnm"], "addr1": row_cm["ta1"], "addr2": row_cm["ta2"], "tax_id": "", "branch_name": ""}
    return {"name": cno_s, "addr1": "", "addr2": "", "tax_id": "", "branch_name": ""}


def get_companies_lookup(db: Session) -> List[Dict[str, str]]:
    rows = db.execute(text("""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name
        FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'CM' AND COALESCE(TRIM("CNOCDE"), '') != ''
          AND COALESCE("STSCDE", 'A') = 'A'
        ORDER BY "CNOCDE" ASC
    """)).mappings().fetchall()
    return [{"code": r["code"], "name": r["name"]} for r in rows]


def get_branches_lookup(db: Session, company_code: Optional[str] = None) -> List[Dict[str, str]]:
    params: Dict[str, Any] = {}
    cmp_filter = ""
    if company_code and company_code.strip() != "ALL":
        cmp_filter = 'AND SUBSTR(TRIM("CNOCDE"), 1, 2) = :cmp'
        params["cmp"] = company_code.strip()
    rows = db.execute(text(f"""
        SELECT SUBSTR(TRIM("CNOCDE"), 3, 2) AS code,
               SUBSTR(TRIM("CNOCDE"), 1, 2) AS company_code,
               TRIM("TNMCDE") AS name
        FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'BN' AND LENGTH(TRIM(COALESCE("CNOCDE", ''))) >= 4
          AND COALESCE("STSCDE", 'A') = 'A'
          {cmp_filter}
        ORDER BY "CNOCDE" ASC
    """), params).mappings().fetchall()
    return [{"code": r["code"], "company_code": r["company_code"], "name": r["name"]} for r in rows]


def get_departments_lookup(db: Session) -> List[Dict[str, str]]:
    rows = db.execute(text("""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name
        FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'DP' AND COALESCE(TRIM("CNOCDE"), '') != ''
          AND COALESCE("STSCDE", 'A') = 'A'
        ORDER BY "CNOCDE" ASC
    """)).mappings().fetchall()
    return [{"code": r["code"], "name": r["name"]} for r in rows]


def get_vendors_lookup(db: Session, search: Optional[str] = None, limit: int = 80) -> List[Dict[str, str]]:
    conds = ["COALESCE(\"STSVM1\", 'A') = 'A'"]
    params: Dict[str, Any] = {"limit": limit}
    if search and search.strip():
        conds.append('("VNOVM1" ILIKE :s OR "TNMVM1" ILIKE :s OR "TA1VM1" ILIKE :s)')
        params["s"] = f"%{search.strip()}%"
    rows = db.execute(text(f"""
        SELECT TRIM("VNOVM1") AS code,
               TRIM(COALESCE("TNMVM1", '')) AS name,
               TRIM(COALESCE("TA1VM1", '')) AS addr1,
               TRIM(COALESCE("TA2VM1", '')) AS addr2,
               TRIM(COALESCE("CPSVM1", '')) AS contact
        FROM iszdta."BIKVM1"
        WHERE {' AND '.join(conds)}
        ORDER BY "VNOVM1" ASC
        LIMIT :limit
    """), params).mappings().fetchall()
    return [dict(r) for r in rows]


def get_bookings_lookup(
    db: Session,
    company_code: str = "99",
    branch_code: str = "00",
    issue_type: str = "1",
    search: Optional[str] = None,
    limit: int = 80,
) -> List[Dict[str, Any]]:
    """Lookup booking orders (BIKOM5 DCDOM5='102', SEQOM5=0) with chassis & pending accessory items."""
    brd_map = {"1": "11", "2": "12", "3": "14"}
    brd = brd_map.get((issue_type or "1").strip(), "11")
    conds = [
        'h."DCDOM5" = \'102\'',
        'h."SEQOM5" = 0',
        'TRIM(h."CMPOM5") = :cmp',
        'TRIM(h."BRNOM5") = :brn',
        'COALESCE(TRIM(h."SEROM5"), \'\') != \'\'',
    ]
    params: Dict[str, Any] = {"cmp": company_code.strip(), "brn": branch_code.strip(), "brd": brd, "limit": limit}
    if search and search.strip():
        conds.append("""(
            CAST(h."ORDOM5" AS TEXT) ILIKE :s
            OR h."CNOOM5" ILIKE :s
            OR c."TNMCM1" ILIKE :s
            OR h."SEROM5" ILIKE :s
            OR h."PRDOM5" ILIKE :s
        )""")
        params["s"] = f"%{search.strip()}%"

    rows = db.execute(text(f"""
        SELECT h."YAROM5" AS booking_year,
               TRIM(h."CMPOM5") AS company_code,
               TRIM(h."BRNOM5") AS branch_code,
               h."ORDOM5" AS booking_order_no,
               h."ODTOM5" AS booking_date,
               TRIM(COALESCE(h."DEPOM5", '')) AS department_code,
               TRIM(COALESCE(h."CNOOM5", '')) AS customer_code,
               COALESCE(TRIM(c."TNMCM1"), TRIM(h."CNOOM5")) AS customer_name,
               COALESCE(TRIM(c."TA1CM1"), '') AS customer_addr1,
               COALESCE(TRIM(c."TA2CM1"), '') AS customer_addr2,
               TRIM(COALESCE(h."PRDOM5", '')) AS model_code,
               COALESCE(TRIM(pm."TN1PM1"), TRIM(h."PRDOM5")) AS model_name,
               TRIM(COALESCE(h."COLOM5", '')) AS color_code,
               COALESCE(TRIM(col."TNMCDE"), TRIM(h."COLOM5")) AS color_name,
               TRIM(COALESCE(h."SEROM5", '')) AS chassis_no,
               TRIM(COALESCE(h."STYOM5", '')) AS engine_no,
               (
                   SELECT COUNT(*)
                   FROM iszdta."BIKOM5" d
                   LEFT JOIN iszdta."BIKPM1" dp ON TRIM(d."FPDOM5") = TRIM(dp."ITNPM1")
                   WHERE d."YAROM5" = h."YAROM5"
                     AND d."CMPOM5" = h."CMPOM5"
                     AND d."BRNOM5" = h."BRNOM5"
                     AND d."DCDOM5" = '102'
                     AND d."ORDOM5" = h."ORDOM5"
                     AND d."SEQOM5" > 0
                     AND d."PRTOM5" = 'Y'
                     AND (dp."BRDPM1" IS NULL OR TRIM(dp."BRDPM1") = :brd)
               ) AS pending_count
        FROM iszdta."BIKOM5" h
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(h."CNOOM5") = TRIM(c."CNOCM1")
        LEFT JOIN iszdta."BIKPM1" pm ON TRIM(h."PRDOM5") = TRIM(pm."ITNPM1")
        LEFT JOIN iszdta."BIKCDE" col ON col."CIDCDE" = 'IC' AND TRIM(col."CNOCDE") = TRIM(h."COLOM5")
        WHERE {' AND '.join(conds)}
        ORDER BY (
            SELECT COUNT(*)
            FROM iszdta."BIKOM5" d
            LEFT JOIN iszdta."BIKPM1" dp ON TRIM(d."FPDOM5") = TRIM(dp."ITNPM1")
            WHERE d."YAROM5" = h."YAROM5"
              AND d."CMPOM5" = h."CMPOM5"
              AND d."BRNOM5" = h."BRNOM5"
              AND d."DCDOM5" = '102'
              AND d."ORDOM5" = h."ORDOM5"
              AND d."SEQOM5" > 0
              AND d."PRTOM5" = 'Y'
              AND (dp."BRDPM1" IS NULL OR TRIM(dp."BRDPM1") = :brd)
        ) DESC, h."ODTOM5" DESC, h."ORDOM5" DESC
        LIMIT :limit
    """), params).mappings().fetchall()

    results = []
    for r in rows:
        item = dict(r)
        item["booking_year"] = int(item["booking_year"] or 0)
        item["booking_order_no"] = int(item["booking_order_no"] or 0)
        item["booking_date"] = int(item["booking_date"] or 0)
        item["booking_date_formatted"] = fmt_date(item["booking_date"])
        item["pending_count"] = int(item["pending_count"] or 0)
        if item["customer_code"].startswith("1"):
            cust = resolve_customer_info(db, item["company_code"], item["branch_code"], item["customer_code"])
            if cust["name"]:
                item["customer_name"] = cust["name"]
                item["customer_addr1"] = cust["addr1"]
                item["customer_addr2"] = cust["addr2"]
        results.append(item)
    return results


def get_booking_pending_items(
    db: Session,
    booking_year: int,
    company_code: str,
    branch_code: str,
    booking_order_no: int,
    issue_type: str = "1",
) -> Dict[str, Any]:
    """Fetch booking header + pending accessory lines (CRM250 RTN002 + RTN003)."""
    hdr = db.execute(text("""
        SELECT h."YAROM5" AS booking_year,
               TRIM(h."CMPOM5") AS company_code,
               TRIM(h."BRNOM5") AS branch_code,
               h."ORDOM5" AS booking_order_no,
               h."ODTOM5" AS booking_date,
               TRIM(COALESCE(h."DEPOM5", '')) AS department_code,
               TRIM(COALESCE(h."CNOOM5", '')) AS customer_code,
               TRIM(COALESCE(h."PRDOM5", '')) AS model_code,
               COALESCE(TRIM(pm."TN1PM1"), TRIM(h."PRDOM5")) AS model_name,
               TRIM(COALESCE(h."COLOM5", '')) AS color_code,
               COALESCE(TRIM(col."TNMCDE"), TRIM(h."COLOM5")) AS color_name,
               TRIM(COALESCE(h."SEROM5", '')) AS chassis_no,
               TRIM(COALESCE(h."STYOM5", '')) AS engine_no
        FROM iszdta."BIKOM5" h
        LEFT JOIN iszdta."BIKPM1" pm ON TRIM(h."PRDOM5") = TRIM(pm."ITNPM1")
        LEFT JOIN iszdta."BIKCDE" col ON col."CIDCDE" = 'IC' AND TRIM(col."CNOCDE") = TRIM(h."COLOM5")
        WHERE h."YAROM5" = :yar AND TRIM(h."CMPOM5") = :cmp AND TRIM(h."BRNOM5") = :brn
          AND h."DCDOM5" = '102' AND h."ORDOM5" = :ord AND h."SEQOM5" = 0
        LIMIT 1
    """), {"yar": booking_year, "cmp": company_code.strip(), "brn": branch_code.strip(), "ord": booking_order_no}).mappings().first()

    if not hdr:
        raise HTTPException(status_code=404, detail=f"ไม่พบใบสั่งจองเลขที่ {booking_order_no}")

    header = dict(hdr)
    if not header["chassis_no"]:
        raise HTTPException(status_code=400, detail=f"ใบสั่งจองเลขที่ {booking_order_no} ยังไม่มีเลขตัวถัง/คัสซี")

    cust = resolve_customer_info(db, company_code, branch_code, header["customer_code"])
    header["customer_name"] = cust["name"]
    header["customer_addr1"] = cust["addr1"]
    header["customer_addr2"] = cust["addr2"]
    header["booking_date_formatted"] = fmt_date(header["booking_date"])

    brd_map = {"1": "11", "2": "12", "3": "14"}
    brd = brd_map.get((issue_type or "1").strip(), "11")
    default_vat = "N" if (issue_type or "1").strip() == "1" else "Y"

    rows = db.execute(text("""
        SELECT d."SEQOM5" AS booking_seq,
               TRIM(COALESCE(d."FPDOM5", '')) AS item_code,
               COALESCE(TRIM(pm."TN1PM1"), TRIM(d."FPDOM5")) AS item_name,
               COALESCE(TRIM(pm."BRDPM1"), '') AS brand_code,
               COALESCE(d."FQ1OM5", 0) AS qty1,
               COALESCE(d."FQ2OM5", 0) AS qty2,
               COALESCE(TRIM(pm."UT1PM1"), 'ชุด') AS unit1,
               COALESCE(TRIM(pm."UT2PM1"), '') AS unit2,
               COALESCE(pm."UC1PM1", 0) AS unit_cost1,
               COALESCE(pm."UC2PM1", 0) AS unit_cost2,
               COALESCE(d."ODTOM5", 0) AS booking_date,
               TRIM(COALESCE(d."SEROM5", '')) AS chassis_no,
               TRIM(COALESCE(d."STYOM5", '')) AS engine_no,
               TRIM(COALESCE(d."FCLOM5", '')) AS color_code,
               COALESCE(TRIM(col."TNMCDE"), '') AS color_name
        FROM iszdta."BIKOM5" d
        LEFT JOIN iszdta."BIKPM1" pm ON TRIM(d."FPDOM5") = TRIM(pm."ITNPM1")
        LEFT JOIN iszdta."BIKCDE" col ON col."CIDCDE" = 'IC' AND TRIM(col."CNOCDE") = TRIM(d."FCLOM5")
        WHERE d."YAROM5" = :yar AND TRIM(d."CMPOM5") = :cmp AND TRIM(d."BRNOM5") = :brn
          AND d."DCDOM5" = '102' AND d."ORDOM5" = :ord AND d."SEQOM5" > 0
          AND d."PRTOM5" = 'Y'
          AND (pm."BRDPM1" IS NULL OR TRIM(pm."BRDPM1") = :brd)
        ORDER BY d."SEQOM5" ASC
    """), {"yar": booking_year, "cmp": company_code.strip(), "brn": branch_code.strip(), "ord": booking_order_no, "brd": brd}).mappings().fetchall()

    items = []
    for r in rows:
        it = dict(r)
        q1 = float(it["qty1"] or 0)
        q2 = float(it["qty2"] or 0)
        u1 = float(it["unit_cost1"] or 0)
        u2 = float(it["unit_cost2"] or 0)
        it["qty1"] = q1
        it["qty2"] = q2
        it["unit_cost1"] = u1
        it["unit_cost2"] = u2
        it["line_amount"] = round(q1 * u1 + q2 * u2, 2)
        it["vat_flag"] = default_vat
        items.append(it)

    return {"header": header, "items": items}


def list_crm250_orders(
    db: Session,
    company_code: str = "ALL",
    branch_code: str = "ALL",
    department_code: str = "ALL",
    doc_type: str = "ALL",
    status: str = "ALL",
    action_mode: str = "ALL",
    from_date: Optional[str] = None,
    to_date: Optional[str] = None,
    search: Optional[str] = None,
    page: int = 1,
    limit: int = 10,
) -> Dict[str, Any]:
    """Screen 1 List: 1 row per document in BIKOM3 (DCDOM3 IN 502,503,504)."""
    conds = ['m."DCDOM3" IN (\'502\', \'503\', \'504\')']
    params: Dict[str, Any] = {}

    if company_code and company_code != "ALL":
        conds.append('TRIM(m."CMPOM3") = :cmp')
        params["cmp"] = company_code.strip()
    if branch_code and branch_code != "ALL":
        conds.append('TRIM(m."BRNOM3") = :brn')
        params["brn"] = branch_code.strip()
    if department_code and department_code != "ALL":
        conds.append('TRIM(m."DEPOM3") = :dep')
        params["dep"] = department_code.strip()
    if doc_type and doc_type != "ALL":
        conds.append('TRIM(m."DCDOM3") = :dcd')
        params["dcd"] = doc_type.strip()
    if status and status != "ALL":
        conds.append('COALESCE(m."STSOM3", \'A\') = :sts')
        params["sts"] = status.strip().upper()
    if from_date and from_date.strip():
        conds.append('m."ODTOM3" >= :fdate')
        params["fdate"] = parse_date_yymmdd(from_date)
    if to_date and to_date.strip():
        conds.append('m."ODTOM3" <= :tdate')
        params["tdate"] = parse_date_yymmdd(to_date)
    if search and search.strip():
        conds.append("""(
            CAST(m."ORDOM3" AS TEXT) ILIKE :s
            OR CAST(m."INVOM3" AS TEXT) ILIKE :s
            OR m."VNOOM3" ILIKE :s
            OR v."TNMVM1" ILIKE :s
            OR m."SEROM3" ILIKE :s
            OR m."DS1OM3" ILIKE :s
        )""")
        params["s"] = f"%{search.strip()}%"

    having_conds = ["1=1"]
    if action_mode == "EDITABLE":
        having_conds.append("""(
            MAX(COALESCE(m."STSOM3", 'A')) = 'A'
            AND NOT (TRIM(m."DCDOM3") IN ('503', '504') AND BOOL_OR(COALESCE(m."APPOM3", 'N') = 'Y'))
            AND NOT (TRIM(m."DCDOM3") IN ('502', '504') AND BOOL_OR(COALESCE(m."QO1OM3", 0) != COALESCE(m."QR1OM3", 0) OR COALESCE(m."QO2OM3", 0) != COALESCE(m."QR2OM3", 0)))
        )""")
    elif action_mode == "VIEW_ONLY":
        having_conds.append("""(
            MAX(COALESCE(m."STSOM3", 'A')) != 'A'
            OR (TRIM(m."DCDOM3") IN ('503', '504') AND BOOL_OR(COALESCE(m."APPOM3", 'N') = 'Y'))
            OR (TRIM(m."DCDOM3") IN ('502', '504') AND BOOL_OR(COALESCE(m."QO1OM3", 0) != COALESCE(m."QR1OM3", 0) OR COALESCE(m."QO2OM3", 0) != COALESCE(m."QR2OM3", 0)))
        )""")

    base_sql = f"""
        SELECT
            m."YAROM3" AS doc_year,
            TRIM(m."CMPOM3") AS company_code,
            TRIM(m."BRNOM3") AS branch_code,
            TRIM(m."DCDOM3") AS doc_code,
            m."ORDOM3" AS doc_no,
            MAX(m."ODTOM3") AS doc_date,
            MAX(COALESCE(m."STSOM3", 'A')) AS status,
            MAX(TRIM(COALESCE(m."DEPOM3", ''))) AS department_code,
            MAX(TRIM(COALESCE(dep."TNMCDE", ''))) AS department_name,
            MAX(TRIM(COALESCE(m."VNOOM3", ''))) AS vendor_code,
            MAX(TRIM(COALESCE(v."TNMVM1", ''))) AS vendor_name,
            MAX(COALESCE(m."INVOM3", 0)) AS booking_order_no,
            MAX(COALESCE(m."RDTOM3", 0)) AS booking_date,
            MAX(TRIM(COALESCE(m."SEROM3", ''))) AS chassis_no,
            MAX(TRIM(COALESCE(m."DS1OM3", ''))) AS customer_name,
            MAX(COALESCE(m."RECOM3", 'N')) AS vat_flag,
            COUNT(*) AS item_count,
            BOOL_OR(COALESCE(m."APPOM3", 'N') = 'Y') AS is_approved,
            BOOL_OR(COALESCE(m."QO1OM3", 0) != COALESCE(m."QR1OM3", 0) OR COALESCE(m."QO2OM3", 0) != COALESCE(m."QR2OM3", 0)) AS is_received,
            SUM(COALESCE(m."QO1OM3", 0) * COALESCE(m."UC1OM3", 0) + COALESCE(m."QO2OM3", 0) * COALESCE(m."UC2OM3", 0)) AS subtotal
        FROM iszdta."BIKOM3" m
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(m."VNOOM3") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKCDE" dep ON dep."CIDCDE" = 'DP' AND TRIM(dep."CNOCDE") = TRIM(m."DEPOM3")
        WHERE {' AND '.join(conds)}
        GROUP BY m."YAROM3", TRIM(m."CMPOM3"), TRIM(m."BRNOM3"), TRIM(m."DCDOM3"), m."ORDOM3"
        HAVING {' AND '.join(having_conds)}
    """

    totals = db.execute(text(f"""
        SELECT COUNT(*) AS total_count,
               COALESCE(SUM(CASE WHEN t.vat_flag = 'Y' THEN ROUND(t.subtotal * 1.07, 2) ELSE ROUND(t.subtotal, 2) END), 0) AS total_amount
        FROM ({base_sql}) t
    """), params).mappings().first()

    offset = max(0, (page - 1) * limit)
    rows = db.execute(text(f"""
        {base_sql}
        ORDER BY MAX(m."ODTOM3") DESC, m."ORDOM3" DESC
        LIMIT :limit OFFSET :offset
    """), {**params, "limit": limit, "offset": offset}).mappings().fetchall()

    items = []
    for r in rows:
        it = dict(r)
        st = (it["status"] or "A").strip()
        dcd = (it["doc_code"] or "").strip()
        is_app = bool(it["is_approved"])
        is_rec = bool(it["is_received"])
        editable = (st == "A") and not (dcd in ("503", "504") and is_app) and not (dcd in ("502", "504") and is_rec)
        sub = float(it["subtotal"] or 0)
        vat = round(sub * 0.07, 2) if (it["vat_flag"] or "N") == "Y" else 0.0
        it["doc_year"] = int(it["doc_year"] or 0)
        it["doc_no"] = int(it["doc_no"] or 0)
        it["doc_date"] = int(it["doc_date"] or 0)
        it["doc_date_formatted"] = fmt_date(it["doc_date"])
        it["booking_order_no"] = int(it["booking_order_no"] or 0)
        it["doc_type_name"] = dcd_to_name(dcd)
        it["subtotal"] = round(sub, 2)
        it["vat_amount"] = vat
        it["grand_total"] = round(sub + vat, 2)
        it["is_editable"] = editable
        it["is_cancellable"] = editable
        it["lock_reason"] = "ยกเลิกแล้ว" if st != "A" else ("อนุมัติแล้ว" if is_app else ("รับเข้า/ตัดยอดแล้ว" if is_rec else ""))
        items.append(it)

    return {
        "total": int(totals["total_count"] or 0) if totals else 0,
        "total_amount": round(float(totals["total_amount"] or 0), 2) if totals else 0.0,
        "page": page,
        "limit": limit,
        "items": items,
    }


def get_crm250_order_detail(
    db: Session,
    year: int,
    company_code: str,
    branch_code: str,
    doc_code: str,
    doc_no: int,
) -> Dict[str, Any]:
    """Get full CRM250 order detail from BIKOM3 for Edit/View/Print (CRM251P)."""
    rows = db.execute(text("""
        SELECT m.*,
               COALESCE(TRIM(pm."TN1PM1"), TRIM(m."PRDOM3")) AS item_name,
               COALESCE(TRIM(pm."UT1PM1"), 'ชุด') AS unit1,
               COALESCE(TRIM(pm."UT2PM1"), '') AS unit2,
               COALESCE(TRIM(v."TNMVM1"), '') AS vendor_name,
               COALESCE(TRIM(v."TA1VM1"), '') AS vendor_addr1,
               COALESCE(TRIM(v."TA2VM1"), '') AS vendor_addr2,
               COALESCE(TRIM(col."TNMCDE"), TRIM(m."COLOM3")) AS color_name,
               COALESCE(TRIM(dep."TNMCDE"), '') AS department_name,
               COALESCE(TRIM(cmp."TNMCDE"), '') AS company_name,
               COALESCE(TRIM(brn."TNMCDE"), '') AS branch_name
        FROM iszdta."BIKOM3" m
        LEFT JOIN iszdta."BIKPM1" pm ON TRIM(m."PRDOM3") = TRIM(pm."ITNPM1")
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(m."VNOOM3") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKCDE" col ON col."CIDCDE" = 'IC' AND TRIM(col."CNOCDE") = TRIM(m."COLOM3")
        LEFT JOIN iszdta."BIKCDE" dep ON dep."CIDCDE" = 'DP' AND TRIM(dep."CNOCDE") = TRIM(m."DEPOM3")
        LEFT JOIN iszdta."BIKCDE" cmp ON cmp."CIDCDE" = 'CM' AND TRIM(cmp."CNOCDE") = TRIM(m."CMPOM3")
        LEFT JOIN iszdta."BIKCDE" brn ON brn."CIDCDE" = 'BN' AND TRIM(brn."CNOCDE") = (TRIM(m."CMPOM3") || TRIM(m."BRNOM3"))
        WHERE m."YAROM3" = :yar AND TRIM(m."CMPOM3") = :cmp AND TRIM(m."BRNOM3") = :brn
          AND TRIM(m."DCDOM3") = :dcd AND m."ORDOM3" = :ord
        ORDER BY CASE WHEN COALESCE(m."STSOM3", 'A') = 'A' THEN 0 ELSE 1 END, m."SEQOM3" ASC
    """), {"yar": year, "cmp": company_code.strip(), "brn": branch_code.strip(), "dcd": doc_code.strip(), "ord": doc_no}).mappings().fetchall()

    if not rows:
        raise HTTPException(status_code=404, detail=f"ไม่พบเอกสารเลขที่ {doc_no} ปี {year}")

    active_rows = [r for r in rows if (r["STSOM3"] or "A").strip() == "A"]
    use_rows = active_rows if active_rows else rows
    first = dict(use_rows[0])

    booking_no = int(first.get("INVOM3") or 0)
    rdt = int(first.get("RDTOM3") or 0)
    booking_year = int(str(rdt).zfill(6)[0:2]) if rdt > 0 else year

    car_info = db.execute(text("""
        SELECT TRIM(COALESCE(h."CNOOM5", '')) AS customer_code,
               TRIM(COALESCE(h."PRDOM5", '')) AS model_code,
               COALESCE(TRIM(pm."TN1PM1"), TRIM(h."PRDOM5")) AS model_name,
               TRIM(COALESCE(h."COLOM5", '')) AS color_code,
               COALESCE(TRIM(col."TNMCDE"), TRIM(h."COLOM5")) AS color_name,
               TRIM(COALESCE(h."SEROM5", '')) AS chassis_no,
               TRIM(COALESCE(h."STYOM5", '')) AS engine_no,
               COALESCE(h."SMNOM5", 0) AS salesman_code
        FROM iszdta."BIKOM5" h
        LEFT JOIN iszdta."BIKPM1" pm ON TRIM(h."PRDOM5") = TRIM(pm."ITNPM1")
        LEFT JOIN iszdta."BIKCDE" col ON col."CIDCDE" = 'IC' AND TRIM(col."CNOCDE") = TRIM(h."COLOM5")
        WHERE h."YAROM5" = :byar AND TRIM(h."CMPOM5") = :cmp AND TRIM(h."BRNOM5") = :brn
          AND h."DCDOM5" = '102' AND h."ORDOM5" = :ord AND h."SEQOM5" = 0
        LIMIT 1
    """), {"byar": booking_year, "cmp": company_code.strip(), "brn": branch_code.strip(), "ord": booking_no}).mappings().first()

    salesman_name = ""
    if car_info and int(car_info["salesman_code"] or 0) > 0:
        sm = db.execute(text("""
            SELECT COALESCE(TRIM(p."TNMCDE"), '') AS pre,
                   COALESCE(TRIM(m."FNMMAS"), '') AS fnm,
                   COALESCE(TRIM(m."LNMMAS"), '') AS lnm
            FROM iszdta."BIKMAS" m
            LEFT JOIN iszdta."BIKCDE" p ON p."CIDCDE" = 'PE' AND TRIM(p."CNOCDE") = TRIM(m."PREMAS")
            WHERE TRIM(m."CMPMAS") = :cmp AND TRIM(m."DIVMAS") = :brn AND TRIM(m."ETYMAS") = '1' AND m."EPNMAS" = :epn
            LIMIT 1
        """), {"cmp": company_code.strip(), "brn": branch_code.strip(), "epn": int(car_info["salesman_code"])}).mappings().first()
        if sm:
            salesman_name = f"{sm['pre']}{sm['fnm']} {sm['lnm']}".strip()

    items = []
    subtotal = 0.0
    is_app = False
    is_rec = False
    for r in use_rows:
        q1 = float(r["QO1OM3"] or 0)
        q2 = float(r["QO2OM3"] or 0)
        qr1 = float(r["QR1OM3"] or 0)
        qr2 = float(r["QR2OM3"] or 0)
        u1 = float(r["UC1OM3"] or 0)
        u2 = float(r["UC2OM3"] or 0)
        amt = round(q1 * u1 + q2 * u2, 2)
        subtotal += amt
        if (r["APPOM3"] or "N").strip() == "Y":
            is_app = True
        if q1 != qr1 or q2 != qr2:
            is_rec = True
        items.append({
            "seq": int(r["SEQOM3"] or 0),
            "booking_seq": int(r["ROROM3"] or 0),
            "item_code": (r["PRDOM3"] or "").strip(),
            "item_name": (r["item_name"] or "").strip(),
            "color_code": (r["COLOM3"] or "").strip(),
            "color_name": (r["color_name"] or "").strip(),
            "qty1": q1,
            "qty2": q2,
            "qr1": qr1,
            "qr2": qr2,
            "unit1": (r["unit1"] or "ชุด").strip(),
            "unit2": (r["unit2"] or "").strip(),
            "unit_cost1": u1,
            "unit_cost2": u2,
            "line_amount": amt,
            "vat_flag": (r["RECOM3"] or "N").strip(),
            "chassis_no": (r["SEROM3"] or "").strip(),
            "engine_no": (r["STYOM3"] or "").strip(),
            "booking_date": int(r["RDTOM3"] or 0),
            "is_locked": (q1 != qr1 or q2 != qr2 or (r["APPOM3"] or "N").strip() == "Y"),
        })

    st = (first.get("STSOM3") or "A").strip()
    dcd = (first.get("DCDOM3") or "").strip()
    vat_flag = (first.get("RECOM3") or "N").strip()
    vat_amount = round(subtotal * 0.07, 2) if vat_flag == "Y" else 0.0
    grand_total = round(subtotal + vat_amount, 2)
    editable = (st == "A") and not (dcd in ("503", "504") and is_app) and not (dcd in ("502", "504") and is_rec)

    return {
        "doc_year": int(first["YAROM3"] or 0),
        "company_code": (first["CMPOM3"] or "").strip(),
        "company_name": (first["company_name"] or "").strip(),
        "branch_code": (first["BRNOM3"] or "").strip(),
        "branch_name": (first["branch_name"] or "").strip(),
        "department_code": (first["DEPOM3"] or "").strip(),
        "department_name": (first["department_name"] or "").strip(),
        "doc_code": dcd,
        "issue_type": dcd_to_issue_type(dcd),
        "doc_type_name": dcd_to_name(dcd),
        "doc_type_eng": dcd_to_eng_title(dcd),
        "doc_no": int(first["ORDOM3"] or 0),
        "doc_date": int(first["ODTOM3"] or 0),
        "doc_date_formatted": fmt_date(first["ODTOM3"]),
        "status": st,
        "is_editable": editable,
        "is_cancellable": editable,
        "is_approved": is_app,
        "is_received": is_rec,
        "vendor_code": (first["VNOOM3"] or "").strip(),
        "vendor_name": (first["vendor_name"] or "").strip(),
        "vendor_addr1": (first["vendor_addr1"] or "").strip(),
        "vendor_addr2": (first["vendor_addr2"] or "").strip(),
        "warehouse_code": (first["TWHOM3"] or "").strip(),
        "credit_days": int(first["CRTOM3"] or 30),
        "vat_flag": vat_flag,
        "booking_year": booking_year,
        "booking_order_no": booking_no,
        "booking_date_formatted": fmt_date(rdt),
        "customer_code": (car_info["customer_code"] if car_info else ""),
        "customer_name": (first["DS1OM3"] or "").strip(),
        "customer_addr1": (first["DS2OM3"] or "").strip(),
        "customer_addr2": (first["DS3OM3"] or "").strip(),
        "model_code": (car_info["model_code"] if car_info else ""),
        "model_name": (car_info["model_name"] if car_info else ""),
        "color_code": (car_info["color_code"] if car_info else (first["COLOM3"] or "").strip()),
        "color_name": (car_info["color_name"] if car_info else (first["color_name"] or "").strip()),
        "chassis_no": (car_info["chassis_no"] if car_info else (first["SEROM3"] or "").strip()),
        "engine_no": (car_info["engine_no"] if car_info else (first["STYOM3"] or "").strip()),
        "salesman_name": salesman_name,
        "subtotal": round(subtotal, 2),
        "vat_amount": vat_amount,
        "grand_total": grand_total,
        "items": items,
    }


def _insert_om3_and_ot3_rows(
    db: Session,
    *,
    doc_year: int,
    company_code: str,
    branch_code: str,
    doc_code: str,
    doc_no: int,
    doc_date: int,
    dep_code: str,
    vendor_code: str,
    issue_type: str,
    vat_flag: str,
    booking_year: int,
    booking_order_no: int,
    cust_name: str,
    cust_addr1: str,
    cust_addr2: str,
    items: List[Crm250LineInput],
    user_id: str = "WEBSYS",
) -> None:
    """Write identical lines to BIKOM3 and BIKOT3 and mark BIKOM5.PRTOM5 = 'N' (CRM250 UPDOM3/UPDOT3/UPDOM5)."""
    max_seq_row = db.execute(text("""
        SELECT COALESCE(MAX("SEQOM3"), 0) AS mx
        FROM iszdta."BIKOM3"
        WHERE "YAROM3" = :yar AND TRIM("CMPOM3") = :cmp AND TRIM("BRNOM3") = :brn
          AND TRIM("DCDOM3") = :dcd AND "ORDOM3" = :ord
    """), {"yar": doc_year, "cmp": company_code, "brn": branch_code, "dcd": doc_code, "ord": doc_no}).mappings().first()
    seq = int((max_seq_row and max_seq_row["mx"]) or 0) + 1
    twh = f"W{branch_code[:2]}"

    for it in items:
        if (it.unit_cost1 or 0) <= 0 and (it.unit_cost2 or 0) <= 0:
            raise HTTPException(status_code=400, detail=f"กรุณาระบุราคาต่อหน่วยของรายการ {it.item_code} ให้มากกว่า 0")
        row_vat = (it.vat_flag or vat_flag or "Y").strip().upper()
        if doc_code == "503" and row_vat not in ("Y", "N"):
            row_vat = "N"

        params = {
            "sts": "A", "yar": doc_year, "cmp": company_code[:2], "brn": branch_code[:2],
            "dcd": doc_code, "ord": doc_no, "seq": seq, "odt": doc_date,
            "dep": dep_code[:2], "vno": vendor_code[:5], "crt": 30, "ror": it.booking_seq,
            "ser": it.chassis_no[:20], "prc": "U", "prd": it.item_code[:20],
            "col": it.color_code[:4], "sty": it.engine_no[:20], "sbn": branch_code[:2],
            "qo1": it.qty1, "qo2": it.qty2, "qr1": it.qty1, "qr2": it.qty2,
            "cyt": "BHT", "cyr": 1, "uc1": it.unit_cost1, "uc2": it.unit_cost2,
            "twh": twh[:3], "ds1": cust_name[:30], "ds2": cust_addr1[:30], "ds3": cust_addr2[:30],
            "app": "N", "ort": "P", "prt": "Y", "fre": issue_type[:1], "apr": "Y",
            "inv": booking_order_no, "rec": row_vat[:1], "rdt": it.booking_date, "usr": (user_id or "WEBSYS")[:10],
        }
        for tbl, pfx in [("BIKOM3", "OM3"), ("BIKOT3", "OT3")]:
            cols = [
                f'"STS{pfx}"', f'"YAR{pfx}"', f'"CMP{pfx}"', f'"BRN{pfx}"', f'"DCD{pfx}"',
                f'"ORD{pfx}"', f'"SEQ{pfx}"', f'"ODT{pfx}"', f'"DEP{pfx}"', f'"VNO{pfx}"',
                f'"CRT{pfx}"', f'"ROR{pfx}"', f'"SER{pfx}"', f'"PRC{pfx}"', f'"PRD{pfx}"',
                f'"COL{pfx}"', f'"STY{pfx}"', f'"SBN{pfx}"', f'"QO1{pfx}"', f'"QO2{pfx}"',
                f'"QR1{pfx}"', f'"QR2{pfx}"', f'"CYT{pfx}"', f'"CYR{pfx}"', f'"UC1{pfx}"',
                f'"UC2{pfx}"', f'"TWH{pfx}"', f'"DS1{pfx}"', f'"DS2{pfx}"', f'"DS3{pfx}"',
                f'"APP{pfx}"', f'"ORT{pfx}"', f'"PRT{pfx}"', f'"FRE{pfx}"', f'"APR{pfx}"',
                f'"INV{pfx}"', f'"REC{pfx}"', f'"RDT{pfx}"', f'"USR{pfx}"',
            ]
            vals = [
                ":sts", ":yar", ":cmp", ":brn", ":dcd", ":ord", ":seq", ":odt", ":dep", ":vno",
                ":crt", ":ror", ":ser", ":prc", ":prd", ":col", ":sty", ":sbn", ":qo1", ":qo2",
                ":qr1", ":qr2", ":cyt", ":cyr", ":uc1", ":uc2", ":twh", ":ds1", ":ds2", ":ds3",
                ":app", ":ort", ":prt", ":fre", ":apr", ":inv", ":rec", ":rdt", ":usr",
            ]
            db.execute(text(f'INSERT INTO iszdta."{tbl}" ({", ".join(cols)}) VALUES ({", ".join(vals)})'), params)

        if it.item_code.strip() != "COM-FIN.":
            db.execute(text("""
                UPDATE iszdta."BIKOM5"
                SET "PRTOM5" = 'N'
                WHERE "YAROM5" = :byar AND TRIM("CMPOM5") = :cmp AND TRIM("BRNOM5") = :brn
                  AND "DCDOM5" = '102' AND "ORDOM5" = :bord AND "SEQOM5" = :bseq
            """), {"byar": booking_year, "cmp": company_code[:2], "brn": branch_code[:2], "bord": booking_order_no, "bseq": it.booking_seq})
        seq += 1


def create_crm250_order(db: Session, payload: Crm250OrderPayload, user_id: str = "WEBSYS") -> Dict[str, Any]:
    """Create new CRM250 order: validate, BIKNB1 monthly numbering, write BIKOM3+BIKOT3, update BIKOM5."""
    if not payload.items:
        raise HTTPException(status_code=400, detail="กรุณาเลือกรายการอุปกรณ์อย่างน้อย 1 รายการ")
    doc_yymmdd = parse_date_yymmdd(payload.doc_date)
    validate_doc_date_rules(db, doc_yymmdd)

    vnd = db.execute(text('SELECT TRIM("VNOVM1") AS vno FROM iszdta."BIKVM1" WHERE TRIM("VNOVM1") = :vno LIMIT 1'),
                     {"vno": payload.vendor_code.strip()}).mappings().first()
    if not vnd:
        raise HTTPException(status_code=400, detail="ไม่พบรหัสผู้จำหน่าย/ร้านค้าในระบบ กรุณาตรวจสอบ")

    bk = get_booking_pending_items(
        db, payload.booking_year, payload.company_code, payload.branch_code, payload.booking_order_no, payload.issue_type
    )["header"]

    dcd = issue_type_to_dcd(payload.issue_type)
    doc_year = int(str(doc_yymmdd).zfill(6)[0:2])
    new_doc_no = next_biknb1_doc_no(db, payload.company_code, payload.branch_code, dcd, doc_yymmdd)

    _insert_om3_and_ot3_rows(
        db,
        doc_year=doc_year,
        company_code=payload.company_code.strip(),
        branch_code=payload.branch_code.strip(),
        doc_code=dcd,
        doc_no=new_doc_no,
        doc_date=doc_yymmdd,
        dep_code=bk["department_code"],
        vendor_code=payload.vendor_code.strip(),
        issue_type=payload.issue_type.strip(),
        vat_flag=payload.vat_flag.strip(),
        booking_year=payload.booking_year,
        booking_order_no=payload.booking_order_no,
        cust_name=bk["customer_name"],
        cust_addr1=bk["customer_addr1"],
        cust_addr2=bk["customer_addr2"],
        items=payload.items,
        user_id=user_id,
    )
    db.commit()
    return {
        "success": True,
        "doc_year": doc_year,
        "doc_code": dcd,
        "doc_no": new_doc_no,
        "message": f"บันทึก{dcd_to_name(dcd)} เลขที่ {new_doc_no} เรียบร้อยแล้ว",
    }


def _restore_and_inactivate_existing(
    db: Session, year: int, company_code: str, branch_code: str, doc_code: str, doc_no: int, user_id: str = "WEBSYS"
) -> List[Dict[str, Any]]:
    """CRM250 RETOM3 + RETOT3: restore BIKOM5.PRTOM5='Y' and set BIKOM3/BIKOT3 STS='I'."""
    usr = (user_id or "WEBSYS")[:10]
    old_rows = db.execute(text("""
        SELECT "INVOM3", "RDTOM3", "ROROM3", "STSOM3", "APPOM3", "QO1OM3", "QR1OM3", "QO2OM3", "QR2OM3"
        FROM iszdta."BIKOM3"
        WHERE "YAROM3" = :yar AND TRIM("CMPOM3") = :cmp AND TRIM("BRNOM3") = :brn
          AND TRIM("DCDOM3") = :dcd AND "ORDOM3" = :ord AND COALESCE(NULLIF(TRIM("STSOM3"), ''), 'A') = 'A'
    """), {"yar": year, "cmp": company_code, "brn": branch_code, "dcd": doc_code, "ord": doc_no}).mappings().fetchall()

    if not old_rows:
        raise HTTPException(status_code=404, detail=f"ไม่พบเอกสารเลขที่ {doc_no} หรือเอกสารถูกยกเลิกไปแล้ว")

    for r in old_rows:
        if doc_code in ("503", "504") and (r["APPOM3"] or "N").strip() == "Y":
            raise HTTPException(status_code=400, detail="เอกสารนี้อนุมัติแล้ว ไม่สามารถแก้ไขหรือยกเลิกได้")
        if doc_code in ("502", "504") and (float(r["QO1OM3"] or 0) != float(r["QR1OM3"] or 0) or float(r["QO2OM3"] or 0) != float(r["QR2OM3"] or 0)):
            raise HTTPException(status_code=400, detail="เอกสารนี้มีการรับเข้า/ตัดยอดแล้ว ไม่สามารถแก้ไขหรือยกเลิกได้")

    for r in old_rows:
        rdt = int(r["RDTOM3"] or 0)
        byar = int(str(rdt).zfill(6)[0:2]) if rdt > 0 else year
        db.execute(text("""
            UPDATE iszdta."BIKOM5"
            SET "PRTOM5" = 'Y'
            WHERE "YAROM5" = :byar AND TRIM("CMPOM5") = :cmp AND TRIM("BRNOM5") = :brn
              AND "DCDOM5" = '102' AND "ORDOM5" = :bord AND "SEQOM5" = :bseq
        """), {"byar": byar, "cmp": company_code, "brn": branch_code, "bord": int(r["INVOM3"] or 0), "bseq": int(r["ROROM3"] or 0)})

    db.execute(text("""
        UPDATE iszdta."BIKOM3" SET "STSOM3" = 'I', "USROM3" = :usr
        WHERE "YAROM3" = :yar AND TRIM("CMPOM3") = :cmp AND TRIM("BRNOM3") = :brn
          AND TRIM("DCDOM3") = :dcd AND "ORDOM3" = :ord AND COALESCE(NULLIF(TRIM("STSOM3"), ''), 'A') = 'A'
    """), {"yar": year, "cmp": company_code, "brn": branch_code, "dcd": doc_code, "ord": doc_no, "usr": usr})

    db.execute(text("""
        UPDATE iszdta."BIKOT3" SET "STSOT3" = 'I', "USROT3" = :usr
        WHERE "YAROT3" = :yar AND TRIM("CMPOT3") = :cmp AND TRIM("BRNOT3") = :brn
          AND TRIM("DCDOT3") = :dcd AND "ORDOT3" = :ord AND COALESCE(NULLIF(TRIM("STSOT3"), ''), 'A') = 'A'
    """), {"yar": year, "cmp": company_code, "brn": branch_code, "dcd": doc_code, "ord": doc_no, "usr": usr})
    return [dict(r) for r in old_rows]


def update_crm250_order(
    db: Session, year: int, company_code: str, branch_code: str, doc_code: str, doc_no: int,
    payload: Crm250OrderPayload, user_id: str = "WEBSYS",
) -> Dict[str, Any]:
    """Update existing CRM250 order per RTN003 (RETOM3/RETOT3 -> UPDOM3/UPDOT3/UPDOM5)."""
    if not payload.items:
        raise HTTPException(status_code=400, detail="กรุณาเลือกรายการอุปกรณ์อย่างน้อย 1 รายการ")
    doc_yymmdd = parse_date_yymmdd(payload.doc_date)
    validate_doc_date_rules(db, doc_yymmdd)

    vnd = db.execute(text('SELECT TRIM("VNOVM1") AS vno FROM iszdta."BIKVM1" WHERE TRIM("VNOVM1") = :vno LIMIT 1'),
                     {"vno": payload.vendor_code.strip()}).mappings().first()
    if not vnd:
        raise HTTPException(status_code=400, detail="ไม่พบรหัสผู้จำหน่าย/ร้านค้าในระบบ กรุณาตรวจสอบ")

    _restore_and_inactivate_existing(
        db, year, company_code.strip(), branch_code.strip(), doc_code.strip(), doc_no, user_id=user_id,
    )
    bk = get_booking_pending_items(
        db, payload.booking_year, company_code.strip(), branch_code.strip(), payload.booking_order_no, payload.issue_type
    )["header"]

    _insert_om3_and_ot3_rows(
        db,
        doc_year=year,
        company_code=company_code.strip(),
        branch_code=branch_code.strip(),
        doc_code=doc_code.strip(),
        doc_no=doc_no,
        doc_date=doc_yymmdd,
        dep_code=bk["department_code"],
        vendor_code=payload.vendor_code.strip(),
        issue_type=payload.issue_type.strip(),
        vat_flag=payload.vat_flag.strip(),
        booking_year=payload.booking_year,
        booking_order_no=payload.booking_order_no,
        cust_name=bk["customer_name"],
        cust_addr1=bk["customer_addr1"],
        cust_addr2=bk["customer_addr2"],
        items=payload.items,
        user_id=user_id,
    )
    db.commit()
    return {
        "success": True,
        "doc_year": year,
        "doc_code": doc_code.strip(),
        "doc_no": doc_no,
        "message": f"แก้ไข{dcd_to_name(doc_code)} เลขที่ {doc_no} เรียบร้อยแล้ว",
    }


def cancel_crm250_order(
    db: Session, year: int, company_code: str, branch_code: str, doc_code: str, doc_no: int,
    user_id: str = "WEBSYS",
) -> Dict[str, Any]:
    """Cancel CRM250 order (RETOM3/RETOT3 -> STS='I' & restore BIKOM5.PRTOM5='Y')."""
    _restore_and_inactivate_existing(
        db, year, company_code.strip(), branch_code.strip(), doc_code.strip(), doc_no, user_id=user_id,
    )
    db.commit()
    return {
        "success": True,
        "doc_no": doc_no,
        "status": "I",
        "message": f"ยกเลิก{dcd_to_name(doc_code)} เลขที่ {doc_no} เรียบร้อยแล้ว",
    }
