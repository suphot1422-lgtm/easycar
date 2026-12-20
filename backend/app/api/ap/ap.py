"""
Accounts Payable (AP) API Router
Blueprint: AS/400 Library ISZLIB/APSRC (APQ110 Inquiry A/P Information By Vendor)
Database: PostgreSQL schema iszdta (BIKVM1, BIKYM1, BIKOM3, BIKPM1, BIKCDE, BIKSTY)
"""
from collections import defaultdict
from datetime import datetime
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import text, bindparam
from sqlalchemy.orm import Session
from app.database import get_db

router = APIRouter()


def format_as400_date(num_date: Optional[int]) -> str:
    """Format YYMMDD or YYYYMMDD to DD/MM/YY string (AS/400 2-digit year standard)"""
    if not num_date or num_date == 0:
        return ""
    s = str(int(num_date)).zfill(6)
    if len(s) == 6:
        yy, mm, dd = s[0:2], s[2:4], s[4:6]
        return f"{dd}/{mm}/{yy}"
    elif len(s) == 8:
        yyyy, mm, dd = s[0:4], s[4:6], s[6:8]
        return f"{dd}/{mm}/{yyyy[-2:]}"
    return str(num_date)


def parse_date_to_as400(date_str: Optional[Any]) -> Optional[int]:
    """Parse DD/MM/YY, DD/MM/YYYY, YYYY-MM-DD, or YYMMDD into integer YYMMDD"""
    if not isinstance(date_str, str) or not date_str.strip():
        return None
    s = date_str.strip().replace("-", "/")
    parts = s.split("/")
    if len(parts) == 3:
        if len(parts[0]) == 4:  # YYYY/MM/DD
            yyyy, mm, dd = parts[0], parts[1].zfill(2), parts[2].zfill(2)
            return int(f"{yyyy[-2:]}{mm}{dd}")
        else:  # DD/MM/YY or DD/MM/YYYY
            dd, mm, y = parts[0].zfill(2), parts[1].zfill(2), parts[2]
            if len(y) == 4:
                y = y[-2:]
            return int(f"{y.zfill(2)}{mm}{dd}")
    clean = s.replace("/", "").replace(".", "")
    if clean.isdigit() and len(clean) == 6:
        return int(clean)
    return None



# ─── Lookup: Chassis / Frame Numbers (BIKSTY) ─────────────────────────────────
@router.get("/lookup/chassis", summary="ค้นหาข้อมูลเลขคัสซี / ตัวถัง (BIKSTY)")
def lookup_ap_chassis(
    search: Optional[str] = Query(None, description="คำค้นหาเลขคัสซี/ลูกค้า/เครื่อง"),
    limit: int = Query(100, ge=1, le=200),
    db: Session = Depends(get_db),
):
    """
    Lookup Vehicle Chassis / Frame Numbers from AS/400 BIKSTY
    """
    query_sql = '''
        SELECT 
            TRIM("SERSTY") AS chassis_no,
            TRIM(COALESCE(NULLIF("TCUSTY", ''), "TATSTY", '')) AS customer_name,
            TRIM(COALESCE("SNOSTY", '')) AS engine_no,
            TRIM(COALESCE("STSSTY", 'A')) AS status
        FROM iszdta."BIKSTY"
        WHERE "SERSTY" IS NOT NULL AND TRIM("SERSTY") != ''
    '''
    params: Dict[str, Any] = {"limit": limit}
    if search and search.strip():
        s = f"%{search.strip()}%"
        query_sql += '''
            AND (
                "SERSTY" ILIKE :s 
                OR "TCUSTY" ILIKE :s 
                OR "TATSTY" ILIKE :s 
                OR "SNOSTY" ILIKE :s
            )
        '''
        params["s"] = s
    query_sql += ' ORDER BY "SERSTY" ASC LIMIT :limit'

    rows = db.execute(text(query_sql), params).fetchall()
    return [
        {
            "chassis_no": r[0],
            "customer_name": r[1],
            "engine_no": r[2],
            "status": r[3],
        }
        for r in rows
    ]


# ─── 1. F1: Search Vendors / List Vendors (BIKVM1) ─────────────────────────────
@router.get("/vendors")
def list_vendors(
    search: Optional[str] = Query(None, description="Search by code, Thai name, English name"),
    vendor_type: Optional[str] = Query(None, description="Filter by Vendor Type"),
    frame: Optional[str] = Query(None, description="Filter by Chassis / Frame No"),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    Inquiry Vendor List (F1 - Search Name / SCRDA01)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if search:
        s = f"%{search.strip()}%"
        conditions.append(
            '("VNOVM1" ILIKE :s OR "TNMVM1" ILIKE :s OR "ENMVM1" ILIKE :s OR "TA1VM1" ILIKE :s)'
        )
        params["s"] = s

    if vendor_type:
        conditions.append('"VTPVM1" = :vtp')
        params["vtp"] = vendor_type.strip()

    if frame and frame.strip():
        f = f"%{frame.strip()}%"
        conditions.append("""
            ("VNOVM1" IN (
                SELECT DISTINCT TRIM("VNOOM3") FROM iszdta."BIKOM3" WHERE "SEROM3" ILIKE :f
            ) OR "VNOVM1" IN (
                SELECT DISTINCT TRIM("VNOOM4") FROM iszdta."BIKOM4" WHERE "SEROM4" ILIKE :f
            ))
        """)
        params["f"] = f

    where_clause = " AND ".join(conditions)

    sql_count = text(f'SELECT COUNT(*) FROM iszdta."BIKVM1" WHERE {where_clause}')
    total = db.execute(sql_count, params).scalar() or 0

    sql = text(f"""
        SELECT 
            "STSVM1" AS status,
            TRIM("VNOVM1") AS vendor_code,
            TRIM("ENMVM1") AS eng_name,
            TRIM("TNMVM1") AS thai_name,
            TRIM("TA1VM1") AS address1,
            TRIM("TA2VM1") AS address2,
            TRIM("TA3VM1") AS address3,
            TRIM("REGVM1") AS region_code,
            TRIM("AREVM1") AS area_code,
            TRIM("SUBVM1") AS sub_area_code,
            TRIM("AMPVM1") AS amphur_code,
            TRIM("ZIPVM1") AS zip_code,
            TRIM("VTPVM1") AS vendor_type,
            TRIM("CPSVM1") AS contact_person,
            TRIM("OTPVM1") AS order_type,
            "SDTVM1" AS start_date
        FROM iszdta."BIKVM1"
        WHERE {where_clause}
        ORDER BY "VNOVM1" ASC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    for r in rows:
        item = dict(r)
        item["start_date_formatted"] = format_as400_date(item["start_date"])
        # Format full address
        addr_parts = [item["address1"], item["address2"], item["address3"]]
        item["full_address"] = " ".join([p for p in addr_parts if p])
        items.append(item)

    return {
        "total": total,
        "items": items,
        "limit": limit,
        "offset": offset,
    }


# ─── 2. F5: Vendor Fix Information Details (SCRN02) ───────────────────────────
@router.get("/vendors/{vdno}/fix-info")
def get_vendor_fix_info(vdno: str, db: Session = Depends(get_db)):
    """
    A/P Fix Information (F5 - SCRN02)
    """
    code = vdno.strip().upper()
    sql = text("""
        SELECT 
            "STSVM1" AS status,
            TRIM("VNOVM1") AS vendor_code,
            TRIM("ENMVM1") AS eng_name,
            TRIM("TNMVM1") AS thai_name,
            TRIM("TA1VM1") AS address1,
            TRIM("TA2VM1") AS address2,
            TRIM("TA3VM1") AS address3,
            TRIM("REGVM1") AS region_code,
            TRIM("AREVM1") AS area_code,
            TRIM("SUBVM1") AS sub_area_code,
            TRIM("AMPVM1") AS amphur_code,
            TRIM("ZIPVM1") AS zip_code,
            TRIM("VTPVM1") AS vendor_type,
            TRIM("CPSVM1") AS contact_person,
            TRIM("OTPVM1") AS order_type,
            "SDTVM1" AS start_date
        FROM iszdta."BIKVM1"
        WHERE TRIM("VNOVM1") = :code
        LIMIT 1
    """)
    row = db.execute(sql, {"code": code}).mappings().fetchone()
    if not row:
        raise HTTPException(status_code=404, detail=f"Vendor {code} not found")

    data = dict(row)
    data["start_date_formatted"] = format_as400_date(data["start_date"])

    # Lookup Region Name from BIKCDE
    if data["region_code"]:
        r_sql = text('SELECT TRIM("TNMCDE") FROM iszdta."BIKCDE" WHERE "CIDCDE" = \'RG\' AND TRIM("CNOCDE") = :c')
        r_name = db.execute(r_sql, {"c": data["region_code"]}).scalar()
        data["region_name"] = r_name or ""
    else:
        data["region_name"] = ""

    # Lookup Area Name
    if data["area_code"]:
        a_sql = text('SELECT TRIM("TNMCDE") FROM iszdta."BIKCDE" WHERE "CIDCDE" = \'AR\' AND TRIM("CNOCDE") = :c')
        a_name = db.execute(a_sql, {"c": data["area_code"]}).scalar()
        data["area_name"] = a_name or ""
    else:
        data["area_name"] = ""

    # Lookup Vendor Type Name
    if data["vendor_type"]:
        v_sql = text('SELECT TRIM("TNMCDE") FROM iszdta."BIKCDE" WHERE "CIDCDE" = \'VT\' AND TRIM("CNOCDE") = :c')
        v_name = db.execute(v_sql, {"c": data["vendor_type"]}).scalar()
        data["vendor_type_name"] = v_name or ""
    else:
        data["vendor_type_name"] = ""

    # Order type full text
    order_type_map = {
        "P": "Phone",
        "T": "Telex",
        "S": "Salesman",
        "L": "Letter",
    }
    data["order_type_desc"] = order_type_map.get(data["order_type"], data["order_type"])

    return data


# ─── 3. F6: A/P Outstanding (SCRDA04) ──────────────────────────────────────────
@router.get("/vendors/{vdno}/outstanding")
def get_ap_outstanding(
    vdno: str,
    account_type: Optional[str] = Query(None),
    company: Optional[str] = Query(None),
    branch: Optional[str] = Query(None),
    dept: Optional[str] = Query(None),
    status: Optional[str] = Query("OUTSTANDING", description="Filter status: OUTSTANDING (ยอดคงค้าง > 0), ALL (ทั้งหมด), RECEIVED/PAID (ชำระแล้ว)"),
    doc_no: Optional[str] = Query(None, description="Document No. filter"),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    from_date: Optional[int] = Query(None),
    to_date: Optional[int] = Query(None),
    db: Session = Depends(get_db),
):
    """
    A/P Outstanding List (F6 - SCRDA04)
    Computes real-time outstanding balance by subtracting actual payments from BIKYM2.
    """
    code = vdno.strip().upper()
    conditions = ['TRIM(ym."VNOYM1") = :code', "COALESCE(TRIM(ym.\"STSYM1\"), 'A') != 'I'"]
    params: Dict[str, Any] = {"code": code}

    if isinstance(company, str) and company.strip() and company.strip() != "ALL":
        conditions.append('TRIM(ym."CMPYM1") = :company')
        params["company"] = company.strip()
    if isinstance(branch, str) and branch.strip() and branch.strip() != "ALL":
        conditions.append('TRIM(ym."BRNYM1") = :branch')
        params["branch"] = branch.strip()
    if isinstance(dept, str) and dept.strip() and dept.strip() != "ALL":
        conditions.append('TRIM(ym."DEPYM1") = :dept')
        params["dept"] = dept.strip()

    if account_type and account_type.strip():
        if len(account_type.strip()) == 4:
            conditions.append('(TRIM(COALESCE(ym."CMPYM1", \'\')) || TRIM(COALESCE(ym."DEPYM1", \'\'))) = :acct')
        else:
            conditions.append('TRIM(ym."ABBYM1") = :acct')
        params["acct"] = account_type.strip()

    if doc_no and doc_no.strip():
        clean_doc = doc_no.strip()
        conditions.append('(TRIM(ym."DNOYM1") ILIKE :doc_no OR TRIM(ym."NTEYM1") ILIKE :doc_no OR CAST(ym."POYM1" AS TEXT) ILIKE :doc_no)')
        params["doc_no"] = f"%{clean_doc}%"

    d_from = from_date
    if not d_from and date_from:
        d_from = parse_date_to_as400(date_from)
    if d_from:
        conditions.append('ym."IDTYM1" >= :from_date')
        params["from_date"] = d_from

    d_to = to_date
    if not d_to and date_to:
        d_to = parse_date_to_as400(date_to)
    if d_to:
        conditions.append('ym."IDTYM1" <= :to_date')
        params["to_date"] = d_to

    # Status filter logic — preserve negative balance for Credit Notes (e.g. DCDYM1=251)
    bal_expr = (
        'CASE WHEN ym."BALYM1" = 0 THEN 0 '
        'WHEN COALESCE(ym."AMTYM1", 0) < 0 THEN LEAST(0, COALESCE(ym."AMTYM1", 0) - COALESCE(ym2.total_paid, 0)) '
        'ELSE GREATEST(0, COALESCE(ym."AMTYM1", 0) - COALESCE(ym2.total_paid, 0)) END'
    )
    status_mode = (status or "OUTSTANDING").strip().upper()
    if status_mode in ("OUTSTANDING", "UNPAID"):
        conditions.append(f'({bal_expr} != 0)')
    elif status_mode in ("PAID", "RECEIVED"):
        conditions.append(f'({bal_expr} = 0)')
    # If "ALL", no balance filter applied

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            ym."STSYM1" AS status,
            TRIM(ym."VNOYM1") AS vendor_code,
            TRIM(COALESCE(ym."CMPYM1", '')) || TRIM(COALESCE(ym."DEPYM1", '')) AS account_type,
            TRIM(ym."DEPYM1") AS dept_code,
            COALESCE(NULLIF(TRIM(dp."TNMCDE"), ''), TRIM(ym."DEPYM1")) AS dept_name,
            TRIM(ym."DCDYM1") AS doc_code,
            COALESCE(NULLIF(TRIM(cde."ABBCDE"), ''), TRIM(ym."DCDYM1")) AS doc_code_abbr,
            TRIM(ym."DNOYM1") AS doc_no,
            ym."IDTYM1" AS doc_date,
            ym."POYM1" AS po_no,
            CASE 
                WHEN TRIM(ym."DCDYM1") = '175' THEN TRIM(ym."BNKYM1")
                WHEN pt."DNOPT1" IS NOT NULL THEN 'REC'
                ELSE COALESCE(TRIM(ym."BNKYM1"), '-')
            END AS receipt_type,
            CASE 
                WHEN TRIM(ym."DCDYM1") = '175' THEN TRIM(ym."NTEYM1")
                WHEN pt."DNOPT1" IS NOT NULL THEN LPAD(TRIM(CAST(CAST(pt."DNOPT1" AS BIGINT) AS TEXT)), 6, '0')
                ELSE COALESCE(TRIM(ym."NTEYM1"), '-')
            END AS receipt_no,
            CASE 
                WHEN TRIM(ym."DCDYM1") = '175' THEN ym."CQDYM1"
                WHEN pt."DNOPT1" IS NOT NULL THEN COALESCE(NULLIF(pt."RDTPT1", 0), NULLIF(pt."RDVPT1", 0), ym."IDTYM1")
                ELSE ym."DDTYM1"
            END AS receipt_date,
            TRIM(ym."CQPYM1") AS payment_type,
            TRIM(ym."BNKYM1") AS bank_code,
            TRIM(ym."NTEYM1") AS cheque_no,
            ym."CQDYM1" AS cheque_due_date,
            ym."DDTYM1" AS doc_due_date,
            COALESCE(ym."AMTYM1", 0) AS doc_amount,
            COALESCE(ym2.total_paid, 0) AS paid_amount,
            {bal_expr} AS balance_amount
        FROM iszdta."BIKYM1" ym
        LEFT JOIN LATERAL (
            SELECT c."ABBCDE" FROM iszdta."BIKCDE" c
            WHERE TRIM(c."CIDCDE") = 'DC' AND TRIM(c."CNOCDE") = TRIM(ym."DCDYM1")
            LIMIT 1
        ) cde ON TRUE
        LEFT JOIN LATERAL (
            SELECT d."TNMCDE" FROM iszdta."BIKCDE" d
            WHERE TRIM(d."CIDCDE") = 'DP' AND TRIM(d."CNOCDE") = TRIM(ym."DEPYM1")
            LIMIT 1
        ) dp ON TRUE
        LEFT JOIN (
            SELECT 
                TRIM(ym2."RDNYM2") AS ref_doc_no,
                TRIM(ym2."VNOYM2") AS vendor_code,
                SUM(CASE WHEN TRIM(COALESCE(ym2."ATPYM2", 'C')) = 'D' AND TRIM(COALESCE(ym2."DCDYM2", '')) LIKE '23%' THEN -COALESCE(ym2."AMTYM2", 0) ELSE COALESCE(ym2."AMTYM2", 0) END) AS total_paid
            FROM iszdta."BIKYM2" ym2
            WHERE COALESCE(ym2."STSYM2", 'A') != 'I'
            GROUP BY TRIM(ym2."RDNYM2"), TRIM(ym2."VNOYM2")
        ) ym2 ON ym2.ref_doc_no = TRIM(ym."DNOYM1") AND ym2.vendor_code = TRIM(ym."VNOYM1")
        LEFT JOIN LATERAL (
            SELECT pt."DNOPT1", pt."DDTPT1", pt."RDTPT1", pt."RDVPT1"
            FROM iszdta."BIKPT1" pt
            WHERE TRIM(pt."CMPPT1") = TRIM(ym."CMPYM1")
              AND TRIM(pt."BRNPT1") = TRIM(ym."BRNYM1")
              AND TRIM(pt."VNOPT1") = TRIM(ym."VNOYM1")
              AND TRIM(pt."RNOPT1") = TRIM(ym."DNOYM1")
              AND COALESCE(TRIM(pt."STSPT1"), 'A') != 'I'
            ORDER BY pt."DNOPT1" ASC, pt."SEQPT1" ASC
            LIMIT 1
        ) pt ON TRUE
        WHERE {where_clause}
        ORDER BY ym."IDTYM1" ASC, ym."DNOYM1" ASC
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    total_doc_amount = 0.0
    total_balance_amount = 0.0

    for r in rows:
        item = dict(r)
        if item.get("receipt_no"):
            item["receipt_no"] = str(item["receipt_no"]).lstrip("(")
        item["dept_code"] = item.get("dept_code") or ""
        item["dept_name"] = item.get("dept_name") or ""
        item["doc_date_formatted"] = format_as400_date(item["doc_date"])
        item["cheque_due_date_formatted"] = format_as400_date(item["cheque_due_date"])
        item["doc_due_date_formatted"] = format_as400_date(item["doc_due_date"])
        item["receipt_date_formatted"] = format_as400_date(item.get("receipt_date"))
        item["doc_amount"] = float(item["doc_amount"])
        item["paid_amount"] = float(item.get("paid_amount") or 0)
        item["balance_amount"] = float(item["balance_amount"])
        total_doc_amount += item["doc_amount"]
        total_balance_amount += item["balance_amount"]
        items.append(item)

    return {
        "vendor_code": code,
        "count": len(items),
        "total_doc_amount": round(total_doc_amount, 2),
        "total_balance_amount": round(total_balance_amount, 2),
        "items": items,
    }


# ─── 4. F7: A/P Statement (SCRDA05) ────────────────────────────────────────────
@router.get("/vendors/{vdno}/statement")
def get_ap_statement(
    vdno: str,
    doc_no: Optional[str] = Query(None, description="Document No. filter"),
    date_from: Optional[str] = Query(None, description="Start date (DD/MM/YY or DD/MM/YYYY)"),
    date_to: Optional[str] = Query(None, description="End date (DD/MM/YY or DD/MM/YYYY)"),
    from_date: Optional[int] = Query(None, description="Start date (YYMMDD numeric)"),
    to_date: Optional[int] = Query(None, description="End date (YYMMDD numeric)"),
    account_type: Optional[str] = Query(None, description="Account Type (CMP+DEP e.g. 9901)"),
    company: Optional[str] = Query(None),
    branch: Optional[str] = Query(None),
    dept: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """
    A/P Statement (F7 - SCRDA05)
    Merges BIKYM1 (Invoices) and BIKYM2 (Payments) matching AS/400 APQ110 SCRDA05.
    """
    code = vdno.strip().upper()

    # 1. Fetch Invoices from BIKYM1
    conditions_ym1 = ['TRIM(ym1."VNOYM1") = :code', "COALESCE(TRIM(ym1.\"STSYM1\"), 'A') != 'I'"]
    params_ym1: Dict[str, Any] = {"code": code}

    conditions_ym2 = ['TRIM(ym2."VNOYM2") = :code', 'COALESCE(ym2."STSYM2", \'A\') != \'I\'']
    params_ym2: Dict[str, Any] = {"code": code}

    if isinstance(company, str) and company.strip() and company.strip() != "ALL":
        conditions_ym1.append('TRIM(ym1."CMPYM1") = :company')
        conditions_ym2.append('TRIM(ym2."CMPYM2") = :company')
        params_ym1["company"] = company.strip()
        params_ym2["company"] = company.strip()
    if isinstance(branch, str) and branch.strip() and branch.strip() != "ALL":
        conditions_ym1.append('TRIM(ym1."BRNYM1") = :branch')
        conditions_ym2.append('TRIM(ym2."BRNYM2") = :branch')
        params_ym1["branch"] = branch.strip()
        params_ym2["branch"] = branch.strip()
    if isinstance(dept, str) and dept.strip() and dept.strip() != "ALL":
        conditions_ym1.append('TRIM(ym1."DEPYM1") = :dept')
        conditions_ym2.append('TRIM(ym2."DEPYM2") = :dept')
        params_ym1["dept"] = dept.strip()
        params_ym2["dept"] = dept.strip()

    d_from = from_date
    if not d_from and date_from:
        d_from = parse_date_to_as400(date_from)
    if d_from:
        conditions_ym1.append('ym1."IDTYM1" >= :from_date')
        conditions_ym2.append('ym2."IDTYM2" >= :from_date')
        params_ym1["from_date"] = d_from
        params_ym2["from_date"] = d_from

    d_to = to_date
    if not d_to and date_to:
        d_to = parse_date_to_as400(date_to)
    if d_to:
        conditions_ym1.append('ym1."IDTYM1" <= :to_date')
        conditions_ym2.append('ym2."IDTYM2" <= :to_date')
        params_ym1["to_date"] = d_to
        params_ym2["to_date"] = d_to

    if account_type and account_type.strip():
        conditions_ym1.append('(TRIM(COALESCE(ym1."CMPYM1", \'\')) || TRIM(COALESCE(ym1."DEPYM1", \'\'))) = :account_type')
        conditions_ym2.append('(TRIM(COALESCE(ym2."CMPYM2", \'\')) || TRIM(COALESCE(ym2."DEPYM2", \'\'))) = :account_type')
        params_ym1["account_type"] = account_type.strip()
        params_ym2["account_type"] = account_type.strip()

    clean_doc = doc_no.strip() if doc_no else ""
    if clean_doc:
        conditions_ym1.append("""(
            TRIM(ym1."DNOYM1") ILIKE :doc_no
            OR EXISTS (
                SELECT 1 FROM iszdta."BIKYM2" py
                WHERE py."VNOYM2" = ym1."VNOYM1"
                  AND TRIM(py."RDNYM2") = TRIM(ym1."DNOYM1")
                  AND (
                      CAST(py."DNOYM2" AS TEXT) ILIKE :doc_no
                      OR LPAD(CAST(COALESCE(py."DNOYM2", 0) AS BIGINT)::TEXT, 6, '0') ILIKE :doc_no
                      OR TRIM(py."NTEYM2") ILIKE :doc_no
                  )
            )
        )""")
        params_ym1["doc_no"] = f"%{clean_doc}%"

        conditions_ym2.append("""(
            TRIM(ym2."RDNYM2") ILIKE :doc_no
            OR CAST(ym2."DNOYM2" AS TEXT) ILIKE :doc_no
            OR LPAD(CAST(COALESCE(ym2."DNOYM2", 0) AS BIGINT)::TEXT, 6, '0') ILIKE :doc_no
            OR TRIM(ym2."NTEYM2") ILIKE :doc_no
        )""")
        params_ym2["doc_no"] = f"%{clean_doc}%"

    where_ym1 = " AND ".join(conditions_ym1)

    sql_ym1 = text(f"""
        SELECT 
            ym1."STSYM1" AS status,
            TRIM(ym1."VNOYM1") AS vendor_code,
            TRIM(COALESCE(ym1."CMPYM1", '')) || TRIM(COALESCE(ym1."DEPYM1", '')) AS account_type,
            TRIM(ym1."DEPYM1") AS dept_code,
            COALESCE(NULLIF(TRIM(dp."TNMCDE"), ''), TRIM(ym1."DEPYM1")) AS dept_name,
            COALESCE(NULLIF(TRIM(cde."ABBCDE"), ''), 'INV') AS doc_code,
            TRIM(ym1."DNOYM1") AS doc_no,
            ym1."IDTYM1" AS doc_date,
            ym1."POYM1" AS po_no,
            TRIM(COALESCE(ym1."CQPYM1", '')) AS payment_type,
            CASE 
                WHEN pt."DNOPT1" IS NOT NULL THEN 'REC'
                ELSE TRIM(COALESCE(ym1."BNKYM1", ''))
            END AS bank_code,
            CASE 
                WHEN pt."DNOPT1" IS NOT NULL THEN '(' || TRIM(CAST(pt."DNOPT1" AS TEXT))
                ELSE TRIM(COALESCE(ym1."NTEYM1", ''))
            END AS cheque_no,
            ym1."CQDYM1" AS cheque_due_date,
            ym1."DDTYM1" AS doc_due_date,
            COALESCE(ym1."AMTYM1", 0) AS dr_cr_amount,
            COALESCE(ym1."BALYM1", 0) AS balance_amount,
            ym1."CMPYM1" AS company,
            ym1."BRNYM1" AS branch,
            ym1."DEPYM1" AS dept
        FROM iszdta."BIKYM1" ym1
        LEFT JOIN LATERAL (
            SELECT c."ABBCDE" FROM iszdta."BIKCDE" c
            WHERE TRIM(c."CIDCDE") = 'DC' AND TRIM(c."CNOCDE") = TRIM(ym1."DCDYM1")
            LIMIT 1
        ) cde ON TRUE
        LEFT JOIN LATERAL (
            SELECT d."TNMCDE" FROM iszdta."BIKCDE" d
            WHERE TRIM(d."CIDCDE") = 'DP' AND TRIM(d."CNOCDE") = TRIM(ym1."DEPYM1")
            LIMIT 1
        ) dp ON TRUE
        LEFT JOIN LATERAL (
            SELECT pt."DNOPT1"
            FROM iszdta."BIKPT1" pt
            WHERE TRIM(pt."CMPPT1") = TRIM(ym1."CMPYM1")
              AND TRIM(pt."BRNPT1") = TRIM(ym1."BRNYM1")
              AND TRIM(pt."VNOPT1") = TRIM(ym1."VNOYM1")
              AND TRIM(pt."RNOPT1") = TRIM(ym1."DNOYM1")
              AND TRIM(pt."RCDPT1") = '602'
              AND COALESCE(TRIM(pt."STSPT1"), 'A') != 'I'
            ORDER BY pt."DNOPT1" ASC, pt."SEQPT1" ASC
            LIMIT 1
        ) pt ON TRUE
        WHERE {where_ym1}
        ORDER BY ym1."IDTYM1" ASC, ym1."DNOYM1" ASC
    """)

    # 2. Fetch Payments from BIKYM2
    where_ym2 = " AND ".join(conditions_ym2)

    sql_ym2 = text(f"""
        SELECT 
            ym2."STSYM2" AS status,
            TRIM(ym2."VNOYM2") AS vendor_code,
            TRIM(COALESCE(ym2."CMPYM2", '')) || TRIM(COALESCE(ym2."DEPYM2", '')) AS account_type,
            TRIM(ym2."DEPYM2") AS dept_code,
            COALESCE(NULLIF(TRIM(dp."TNMCDE"), ''), TRIM(ym2."DEPYM2")) AS dept_name,
            COALESCE(
                NULLIF(TRIM(cde."ABBCDE"), ''),
                CASE
                    WHEN TRIM(COALESCE(ym2."DCDYM2", '')) LIKE '25%' THEN 'CN'
                    WHEN TRIM(COALESCE(ym2."DCDYM2", '')) LIKE '23%' THEN 'DN'
                    ELSE 'PAY'
                END
            ) AS doc_code,
            CAST(ym2."DNOYM2" AS TEXT) AS doc_no,
            ym2."IDTYM2" AS doc_date,
            0 AS po_no,
            TRIM(COALESCE(ym2."CPSYM2", '')) AS payment_type,
            TRIM(COALESCE(ym2."BNKYM2", '')) AS bank_code,
            TRIM(COALESCE(ym2."NTEYM2", '')) AS cheque_no,
            COALESCE(NULLIF(ym2."CQDYM2", 0), ym2."RDTYM2", ym2."DDTYM2", ym2."IDTYM2") AS cheque_due_date,
            COALESCE(NULLIF(ym2."DDTYM2", 0), ym2."IDTYM2") AS doc_due_date,
            COALESCE(ym2."AMTYM2", 0) AS payment_amount,
            TRIM(COALESCE(ym2."RDNYM2", '')) AS ref_doc_no,
            TRIM(COALESCE(ym2."RDCYM2", '')) AS ref_doc_code,
            TRIM(COALESCE(ym2."DCDYM2", '')) AS raw_doc_code,
            ym2."ATPYM2" AS debit_credit,
            ym2."SEQYM2" AS seq_no,
            COALESCE(rt3.approval_no, rt1.approval_no, 0) AS approval_no,
            COALESCE(NULLIF(rt3.approval_date, 0), NULLIF(rt3_hdr.approval_date, 0)) AS approval_date
        FROM iszdta."BIKYM2" ym2
        LEFT JOIN LATERAL (
            SELECT c."ABBCDE" FROM iszdta."BIKCDE" c
            WHERE TRIM(c."CIDCDE") = 'DC' AND TRIM(c."CNOCDE") = TRIM(ym2."DCDYM2")
            LIMIT 1
        ) cde ON TRUE
        LEFT JOIN LATERAL (
            SELECT d."TNMCDE" FROM iszdta."BIKCDE" d
            WHERE TRIM(d."CIDCDE") = 'DP' AND TRIM(d."CNOCDE") = TRIM(ym2."DEPYM2")
            LIMIT 1
        ) dp ON TRUE
        LEFT JOIN LATERAL (
            SELECT rt3."DNORT3" AS approval_no, rt3."IDTRT3" AS approval_date
            FROM iszdta."BIKRT3" rt3
            WHERE rt3."RGDRT3" = ym2."DNOYM2"
              AND TRIM(rt3."RDNRT3") = TRIM(ym2."RDNYM2")
              AND COALESCE(TRIM(rt3."STSRT3"), 'A') != 'I'
            ORDER BY rt3."IDTRT3" DESC NULLS LAST
            LIMIT 1
        ) rt3 ON TRUE
        LEFT JOIN LATERAL (
            SELECT rt1."RSDRT1" AS approval_no
            FROM iszdta."BIKRT1" rt1
            WHERE rt1."DNORT1" = ym2."DNOYM2"
              AND COALESCE(TRIM(rt1."STSRT1"), 'A') != 'I'
              AND COALESCE(rt1."RSDRT1", 0) > 0
            LIMIT 1
        ) rt1 ON TRUE
        LEFT JOIN LATERAL (
            SELECT hdr."IDTRT3" AS approval_date
            FROM iszdta."BIKRT3" hdr
            WHERE hdr."DNORT3" = COALESCE(rt3.approval_no, rt1.approval_no)
              AND hdr."DCDRT3" IN ('176', '177')
              AND COALESCE(TRIM(hdr."STSRT3"), 'A') != 'I'
            ORDER BY hdr."IDTRT3" DESC NULLS LAST
            LIMIT 1
        ) rt3_hdr ON TRUE
        WHERE {where_ym2}
        ORDER BY ym2."IDTYM2" ASC, ym2."DNOYM2" ASC, ym2."SEQYM2" ASC
    """)

    rows_ym1 = [dict(r) for r in db.execute(sql_ym1, params_ym1).mappings().fetchall()]
    raw_ym2 = [dict(r) for r in db.execute(sql_ym2, params_ym2).mappings().fetchall()]

    # Consolidate split BIKYM2 lines (e.g. net payment + WHT + discount) of the same voucher & invoice into 1 row
    merged_ym2: Dict[tuple, Dict[str, Any]] = {}
    for pay in raw_ym2:
        m_key = (
            str(pay.get("doc_no") or "").strip(),
            str(pay.get("doc_code") or "").strip(),
            str(pay.get("ref_doc_no") or "").strip(),
            pay.get("doc_date"),
            str(pay.get("debit_credit") or "").strip().upper(),
            str(pay.get("dept_code") or "").strip(),
        )
        if m_key in merged_ym2:
            existing = merged_ym2[m_key]
            existing["payment_amount"] = round(
                float(existing.get("payment_amount") or 0) + float(pay.get("payment_amount") or 0), 2
            )
            if not existing.get("approval_no") and pay.get("approval_no"):
                existing["approval_no"] = pay.get("approval_no")
                existing["approval_date"] = pay.get("approval_date")
            if not existing.get("bank_code") and pay.get("bank_code"):
                existing["bank_code"] = pay.get("bank_code")
            if not existing.get("cheque_no") and pay.get("cheque_no"):
                existing["cheque_no"] = pay.get("cheque_no")
        else:
            merged_ym2[m_key] = pay
    rows_ym2 = list(merged_ym2.values())

    payments_by_ref: Dict[str, List[Dict[str, Any]]] = defaultdict(list)
    unmatched_payments: List[Dict[str, Any]] = []

    for pay in rows_ym2:
        ref_no = pay.get("ref_doc_no", "")
        if ref_no:
            payments_by_ref[ref_no].append(pay)
        else:
            unmatched_payments.append(pay)

    items = []
    running_balance = 0.0

    for inv in rows_ym1:
        inv_no = inv["doc_no"]
        inv_amt = float(inv["dr_cr_amount"])
        inv_bal = float(inv["balance_amount"])
        has_matched_pays = inv_no in payments_by_ref and len(payments_by_ref[inv_no]) > 0

        inv_formatted = {
            "status": inv.get("status") or "A",
            "vendor_code": inv.get("vendor_code") or code,
            "account_type": inv.get("account_type") or "",
            "dept_code": inv.get("dept_code") or "",
            "dept_name": inv.get("dept_name") or "",
            "doc_code": inv.get("doc_code") or "INV",
            "doc_no": inv_no,
            "doc_date": inv.get("doc_date"),
            "doc_date_formatted": format_as400_date(inv.get("doc_date")),
            "approval_no": "",
            "approval_date_formatted": "",
            "po_no": inv.get("po_no") or 0,
            "payment_type": inv.get("payment_type"),
            "bank_code": "",
            "cheque_no": "",
            "cheque_due_date_formatted": "",
            "dr_cr_amount": inv_amt,
            "doc_amount": inv_amt,
            "paid_amount": None,
            "balance_amount": None if has_matched_pays else inv_bal,
        }
        running_balance += inv_amt
        inv_formatted["running_balance"] = round(running_balance, 2)
        items.append(inv_formatted)

        # Append matching payments immediately under this invoice (AS/400 APQ110 SCRDA05)
        if has_matched_pays:
            matched_pays = payments_by_ref.pop(inv_no)
            rem_bal = inv_amt
            for idx_p, pay in enumerate(matched_pays):
                p_amt = float(pay["payment_amount"])
                is_debit = (
                    str(pay.get("debit_credit") or "").strip().upper() == "D"
                    or str(pay.get("raw_doc_code") or "").strip().startswith("23")
                )

                if is_debit:
                    # AS/400 APQ110 line 2627: ATPYM2 == 'D' -> ADD AMTYM2 to WDR (Increases balance)
                    rem_bal = rem_bal + p_amt
                    running_balance += p_amt
                else:
                    # Payments and Credit Notes subtract from balance
                    rem_bal = max(0.0, rem_bal - p_amt)
                    running_balance -= p_amt

                is_last_pay = (idx_p == len(matched_pays) - 1)
                final_bal = 0.0 if (inv_bal == 0.0 and not is_debit or (is_last_pay and rem_bal == 0.0 and not is_debit)) else rem_bal
                p_doc = str(pay.get("doc_no") or "").strip()
                if p_doc.isdigit() and len(p_doc) < 6:
                    p_doc = p_doc.zfill(6)
                app_no_raw = int(pay.get("approval_no") or 0)
                app_no_str = str(app_no_raw).zfill(6) if app_no_raw > 0 else ""
                app_dt_str = format_as400_date(pay.get("approval_date")) if pay.get("approval_date") else ""
                pay_formatted = {
                    "status": pay.get("status") or "A",
                    "vendor_code": pay.get("vendor_code") or code,
                    "account_type": "",
                    "dept_code": pay.get("dept_code") or inv.get("dept_code") or "",
                    "dept_name": pay.get("dept_name") or inv.get("dept_name") or "",
                    "doc_code": pay.get("doc_code") or ("DN" if is_debit else "PAY"),
                    "doc_no": p_doc,
                    "doc_date": pay.get("doc_date"),
                    "doc_date_formatted": format_as400_date(pay.get("doc_date")),
                    "approval_no": app_no_str,
                    "approval_date_formatted": app_dt_str,
                    "po_no": 0,
                    "payment_type": pay.get("payment_type"),
                    "bank_code": pay.get("bank_code"),
                    "cheque_no": pay.get("cheque_no"),
                    "cheque_due_date_formatted": format_as400_date(pay.get("cheque_due_date")),
                    "dr_cr_amount": p_amt if is_debit else -p_amt,
                    "doc_amount": None,
                    "paid_amount": p_amt,
                    "is_debit_note": is_debit,
                    "balance_amount": round(final_bal, 2),
                    "running_balance": round(running_balance, 2),
                }
                items.append(pay_formatted)

    # Any leftover payments not matching an invoice in BIKYM1
    remaining_pays = unmatched_payments
    for pays in payments_by_ref.values():
        remaining_pays.extend(pays)
    remaining_pays.sort(key=lambda x: (x.get("doc_date") or 0, x.get("doc_no") or ""))

    for pay in remaining_pays:
        p_amt = float(pay["payment_amount"])
        is_debit = (
            str(pay.get("debit_credit") or "").strip().upper() == "D"
            or str(pay.get("raw_doc_code") or "").strip().startswith("23")
        )
        if is_debit:
            running_balance += p_amt
        else:
            running_balance -= p_amt

        p_doc = str(pay.get("doc_no") or "").strip()
        if p_doc.isdigit() and len(p_doc) < 6:
            p_doc = p_doc.zfill(6)
        app_no_raw = int(pay.get("approval_no") or 0)
        app_no_str = str(app_no_raw).zfill(6) if app_no_raw > 0 else ""
        app_dt_str = format_as400_date(pay.get("approval_date")) if pay.get("approval_date") else ""
        pay_formatted = {
            "status": pay.get("status") or "A",
            "vendor_code": pay.get("vendor_code") or code,
            "account_type": "",
            "dept_code": pay.get("dept_code") or "",
            "dept_name": pay.get("dept_name") or "",
            "doc_code": pay.get("doc_code") or ("DN" if is_debit else "PAY"),
            "doc_no": p_doc,
            "doc_date": pay.get("doc_date"),
            "doc_date_formatted": format_as400_date(pay.get("doc_date")),
            "approval_no": app_no_str,
            "approval_date_formatted": app_dt_str,
            "po_no": 0,
            "payment_type": pay.get("payment_type"),
            "bank_code": pay.get("bank_code"),
            "cheque_no": pay.get("cheque_no"),
            "cheque_due_date_formatted": format_as400_date(pay.get("cheque_due_date")),
            "dr_cr_amount": p_amt if is_debit else -p_amt,
            "doc_amount": None,
            "paid_amount": p_amt,
            "is_debit_note": is_debit,
            "balance_amount": 0.0,
            "running_balance": round(running_balance, 2),
        }
        items.append(pay_formatted)

    return {
        "vendor_code": code,
        "count": len(items),
        "total_dr_cr": round(sum(i["dr_cr_amount"] for i in items), 2),
        "ending_balance": round(running_balance, 2),
        "items": items,
    }


# ─── 5. F2: P.O. Outstanding (SCRDA02) ─────────────────────────────────────────
@router.get("/po/outstanding")
@router.get("/vendors/{vdno}/po-outstanding")
def get_po_outstanding(
    vdno: Optional[str] = None,
    vendor: Optional[str] = Query(None),
    po_no: Optional[int] = Query(None),
    doc_code: Optional[str] = Query(None),
    account_type: Optional[str] = Query(None),
    company: Optional[str] = Query(None),
    branch: Optional[str] = Query(None),
    dept: Optional[str] = Query(None),
    car_flag: Optional[str] = Query(None),
    frame: Optional[str] = Query(None),
    receipt_status: Optional[str] = Query("ALL", description="ALL, OUTSTANDING, RECEIVED"),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """
    P.O. Outstanding & Status List (F2 - SCRDA02)
    Unified across BIKOT3 (PO Header) and BIKOM3 (PO Line Items)
    Supports receipt status filter (ALL, OUTSTANDING, RECEIVED), Doc Code (501-504), and Date Range (date_from, date_to).
    """
    target_vendor = (vdno or (vendor if isinstance(vendor, str) else "") or "").strip().upper()
    conditions = ["1=1"]
    params: Dict[str, Any] = {}

    if target_vendor and target_vendor != "ALL":
        conditions.append('TRIM(item.vendor_code) = :vendor')
        params["vendor"] = target_vendor

    if isinstance(po_no, int):
        conditions.append('item.po_no = :po_no')
        params["po_no"] = po_no

    if isinstance(doc_code, str) and doc_code.strip() and doc_code.strip() != "ALL":
        conditions.append('TRIM(item.doc_code) = :doc_code')
        params["doc_code"] = doc_code.strip()

    if isinstance(company, str) and company.strip() and company != "ALL":
        conditions.append('TRIM(item.company_code) = :cmp')
        params["cmp"] = company.strip()

    if isinstance(branch, str) and branch.strip() and branch != "ALL":
        conditions.append('TRIM(item.branch_code) = :branch')
        params["branch"] = branch.strip()

    if isinstance(dept, str) and dept.strip() and dept != "ALL":
        conditions.append('TRIM(item.dept_code) = :dep')
        params["dep"] = dept.strip()

    if isinstance(account_type, str) and account_type.strip() and account_type != "ALL":
        conditions.append('(TRIM(item.account_type) = :acct OR TRIM(item.dept_code) = :acct)')
        params["acct"] = account_type.strip()

    if isinstance(frame, str) and frame.strip():
        conditions.append('item.serial_no ILIKE :frame')
        params["frame"] = f"%{frame.strip()}%"

    # Date range filters (AS/400 YYMMDD)
    if isinstance(date_from, str) and date_from.strip():
        df_num = parse_date_to_as400(date_from)
        if df_num:
            conditions.append('item.po_date >= :df_num')
            params["df_num"] = df_num

    if isinstance(date_to, str) and date_to.strip():
        dt_num = parse_date_to_as400(date_to)
        if dt_num:
            conditions.append('item.po_date <= :dt_num')
            params["dt_num"] = dt_num

    # Receipt status filter: ALL (default), OUTSTANDING (ค้างรับ), RECEIVED (รับแล้ว)
    status_mode = (receipt_status or "ALL").strip().upper()
    if status_mode == "OUTSTANDING":
        conditions.append('(item.balance_qty1 > 0 OR item.balance_qty2 > 0)')
    elif status_mode == "RECEIVED":
        conditions.append('(item.balance_qty1 <= 0 AND item.balance_qty2 <= 0 AND (item.po_qty1 > 0 OR item.rec_qty1 > 0))')

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        WITH po_base AS (
            SELECT 
                COALESCE(NULLIF(TRIM(om3."DCDOM3"), ''), TRIM(ot3."DCDOT3"), '') AS doc_code,
                COALESCE(NULLIF(TRIM(om3."CMPOM3"), ''), TRIM(ot3."CMPOT3"), '') || COALESCE(NULLIF(TRIM(om3."DEPOM3"), ''), TRIM(ot3."DEPOT3"), '') AS account_type,
                COALESCE(NULLIF(TRIM(om3."CMPOM3"), ''), TRIM(ot3."CMPOT3"), '') AS company_code,
                COALESCE(NULLIF(TRIM(om3."BRNOM3"), ''), TRIM(ot3."BRNOT3"), '') AS branch_code,
                COALESCE(NULLIF(TRIM(om3."DEPOM3"), ''), TRIM(ot3."DEPOT3"), '') AS dept_code,
                COALESCE(om3."ORDOM3", ot3."ORDOT3") AS po_no,
                COALESCE(om3."SEQOM3", ot3."SEQOT3") AS seq_no,
                COALESCE(om3."ODTOM3", ot3."ODTOT3") AS po_date,
                COALESCE(NULLIF(TRIM(om3."VNOOM3"), ''), TRIM(ot3."VNOOT3"), '') AS vendor_code,
                COALESCE(NULLIF(TRIM(om3."SEROM3"), ''), TRIM(ot3."SEROT3"), '') AS serial_no,
                COALESCE(NULLIF(TRIM(om3."PRDOM3"), ''), TRIM(ot3."PRDOT3"), '') AS product_code,
                COALESCE(om3."QO1OM3", ot3."QO1OT3", 0) AS po_qty1,
                COALESCE(om3."QO2OM3", ot3."QO2OT3", 0) AS po_qty2,
                COALESCE(om3."QR1OM3", ot3."QR1OT3", 0) AS legacy_bal1,
                COALESCE(om3."QR2OM3", ot3."QR2OT3", 0) AS legacy_bal2,
                COALESCE(om3."UC1OM3", ot3."UC1OT3", 0) AS unit_cost1
            FROM iszdta."BIKOM3" om3
            FULL OUTER JOIN iszdta."BIKOT3" ot3 
              ON om3."CMPOM3" = ot3."CMPOT3"
             AND om3."BRNOM3" = ot3."BRNOT3"
             AND om3."DCDOM3" = ot3."DCDOT3"
             AND om3."ORDOM3" = ot3."ORDOT3"
             AND om3."SEQOM3" = ot3."SEQOT3"
            WHERE COALESCE(NULLIF(TRIM(om3."STSOM3"), ''), NULLIF(TRIM(ot3."STSOT3"), ''), 'A') NOT IN ('I', 'C')
        ),
        rec_summary AS (
            SELECT 
                TRIM(m4."CMPOM4") AS cmp,
                TRIM(m4."BRNOM4") AS brn,
                TRIM(m4."RDCOM4") AS doc_code,
                m4."RDNOM4" AS po_no,
                m4."RSEOM4" AS seq_no,
                SUM(COALESCE(m4."QR1OM4", 0)) AS tot_rec1,
                SUM(COALESCE(m4."QR2OM4", 0)) AS tot_rec2
            FROM iszdta."BIKOM4" m4
            WHERE COALESCE(TRIM(m4."STSOM4"), 'A') NOT IN ('I', 'C')
            GROUP BY TRIM(m4."CMPOM4"), TRIM(m4."BRNOM4"), TRIM(m4."RDCOM4"), m4."RDNOM4", m4."RSEOM4"
        ),
        po_items AS (
            SELECT 
                po.doc_code,
                po.account_type,
                po.company_code,
                po.branch_code,
                po.dept_code,
                po.po_no,
                po.seq_no,
                po.po_date,
                po.vendor_code,
                po.serial_no,
                po.product_code,
                po.po_qty1,
                po.po_qty2,
                COALESCE(rec.tot_rec1, 0) AS rec_qty1,
                COALESCE(rec.tot_rec2, 0) AS rec_qty2,
                CASE 
                    WHEN COALESCE(rec.tot_rec1, 0) > 0 THEN GREATEST(0, po.po_qty1 - rec.tot_rec1)
                    ELSE GREATEST(0, LEAST(po.po_qty1, po.legacy_bal1))
                END AS balance_qty1,
                CASE 
                    WHEN COALESCE(rec.tot_rec2, 0) > 0 THEN GREATEST(0, po.po_qty2 - rec.tot_rec2)
                    ELSE GREATEST(0, LEAST(po.po_qty2, po.legacy_bal2))
                END AS balance_qty2,
                po.unit_cost1
            FROM po_base po
            LEFT JOIN rec_summary rec
              ON rec.cmp = po.company_code
             AND rec.brn = po.branch_code
             AND (rec.doc_code = '' OR rec.doc_code = po.doc_code)
             AND rec.po_no = po.po_no
             AND rec.seq_no = po.seq_no
        )
        SELECT 
            item.doc_code,
            item.account_type,
            item.company_code,
            item.branch_code,
            item.dept_code,
            item.po_no,
            item.seq_no,
            item.po_date,
            item.vendor_code,
            item.serial_no,
            item.product_code,
            COALESCE(NULLIF(TRIM(pm."TN1PM1"), ''), NULLIF(TRIM(pm."EN1PM1"), ''), NULLIF(TRIM(om5."NT1OM5"), ''), '') AS product_name,
            item.po_qty1,
            item.po_qty2,
            item.rec_qty1,
            item.rec_qty2,
            item.balance_qty1,
            item.balance_qty2,
            item.unit_cost1
        FROM po_items item
        LEFT JOIN iszdta."BIKPM1" pm ON TRIM(pm."ITNPM1") = TRIM(item.product_code)
        LEFT JOIN (
            SELECT DISTINCT ON (TRIM("FPDOM5")) TRIM("FPDOM5") AS fpd, TRIM("NT1OM5") AS "NT1OM5" 
            FROM iszdta."BIKOM5" 
            WHERE TRIM("NT1OM5") != ''
        ) om5 ON om5.fpd = TRIM(item.product_code)
        WHERE {where_clause}
        ORDER BY item.po_date ASC, item.po_no ASC, item.seq_no ASC
        LIMIT 500
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    for r in rows:
        item = dict(r)
        item["doc_code"] = str(item.get("doc_code") or "501").strip()
        item["po_no_formatted"] = str(int(item["po_no"] or 0)).zfill(6)
        item["po_date_formatted"] = format_as400_date(item["po_date"])
        p_code = str(item.get("product_code") or "").strip()
        p_name = str(item.get("product_name") or "").strip()
        item["product_code"] = p_code
        item["product_name"] = p_name
        item["product_display"] = f"{p_code} - {p_name}" if (p_name and p_name != p_code) else p_code
        item["unit_cost1"] = float(item["unit_cost1"] or 0)
        item["po_qty1"] = int(item["po_qty1"] or 0)
        item["po_qty2"] = int(item["po_qty2"] or 0)
        item["rec_qty1"] = int(item["rec_qty1"] or 0)
        item["rec_qty2"] = int(item["rec_qty2"] or 0)
        item["balance_qty1"] = int(item["balance_qty1"] or 0)
        item["balance_qty2"] = int(item["balance_qty2"] or 0)
        items.append(item)

    return {
        "vendor_code": target_vendor,
        "count": len(items),
        "items": items,
    }




# ─── 6. F3: P.O. Statement (SCRDA03) ───────────────────────────────────────────
@router.get("/po/statement")
@router.get("/vendors/{vdno}/po-statement")
def get_po_statement(
    vdno: Optional[str] = None,
    vendor: Optional[str] = Query(None),
    po_no: Optional[str] = Query(None),
    year: Optional[str] = Query(None),
    account_type: Optional[str] = Query(None),
    company: Optional[str] = Query(None),
    branch: Optional[str] = Query(None),
    dept: Optional[str] = Query(None),
    doc_code: Optional[str] = Query(None),
    frame: Optional[str] = Query(None),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """
    P.O. Statement History (F3 - SCRDA03)
    Shows purchase order items (ORD) interleaved with their goods receipts (REC from BIKOM4).
    """
    target_vendor = (vdno or (vendor if isinstance(vendor, str) else "") or "").strip().upper()
    conditions = ["1=1"]
    params: Dict[str, Any] = {}

    has_po_filter = bool(po_no is not None and str(po_no).strip())

    if target_vendor and target_vendor != "ALL":
        conditions.append('TRIM(item.vendor_code) = :vendor')
        params["vendor"] = target_vendor

    if has_po_filter:
        po_str = str(po_no).strip().lstrip("0")
        if po_str.isdigit():
            conditions.append('item.po_no = :po_no')
            params["po_no"] = int(po_str)
        elif str(po_no).strip().isdigit():
            conditions.append('item.po_no = :po_no')
            params["po_no"] = int(str(po_no).strip())
        else:
            conditions.append('CAST(item.po_no AS TEXT) ILIKE :po_txt')
            params["po_txt"] = f"%{str(po_no).strip()}%"

    # In AS/400, doc_code, company, and branch must ALWAYS be respected even when a specific P.O. is filtered
    if isinstance(doc_code, str) and doc_code.strip() and doc_code.strip() != "ALL":
        conditions.append('TRIM(item.doc_code) = :doc_code')
        params["doc_code"] = doc_code.strip()

    if isinstance(company, str) and company.strip() and company != "ALL":
        conditions.append('TRIM(item.company_code) = :company')
        params["company"] = company.strip()

    if isinstance(branch, str) and branch.strip() and branch != "ALL":
        conditions.append('TRIM(item.branch_code) = :branch')
        params["branch"] = branch.strip()

    if not has_po_filter:
        if year is not None and str(year).strip() and str(year).strip() != "ALL":
            conditions.append("CAST(item.po_date AS TEXT) LIKE :yr_prefix")
            params["yr_prefix"] = f"{str(year).strip()}%"

        if isinstance(dept, str) and dept.strip() and dept != "ALL":
            conditions.append('TRIM(item.dept_code) = :dept')
            params["dept"] = dept.strip()

        if isinstance(account_type, str) and account_type.strip() and account_type != "ALL":
            conditions.append('(TRIM(item.account_type) = :acct OR TRIM(item.dept_code) = :acct)')
            params["acct"] = account_type.strip()

        if isinstance(frame, str) and frame.strip():
            conditions.append('item.serial_no ILIKE :frame')
            params["frame"] = f"%{frame.strip()}%"

        d_from = parse_date_to_as400(date_from)
        if d_from is not None:
            conditions.append('item.po_date >= :d_from')
            params["d_from"] = d_from

        d_to = parse_date_to_as400(date_to)
        if d_to is not None:
            conditions.append('item.po_date <= :d_to')
            params["d_to"] = d_to

    where_clause = " AND ".join(conditions)

    sql_po = text(f"""
        WITH po_items AS (
            SELECT 
                COALESCE(NULLIF(TRIM(om3."DCDOM3"), ''), TRIM(ot3."DCDOT3"), '') AS doc_code,
                COALESCE(NULLIF(TRIM(om3."CMPOM3"), ''), TRIM(ot3."CMPOT3"), '') || COALESCE(NULLIF(TRIM(om3."DEPOM3"), ''), TRIM(ot3."DEPOT3"), '') AS account_type,
                COALESCE(NULLIF(TRIM(om3."CMPOM3"), ''), TRIM(ot3."CMPOT3"), '') AS company_code,
                COALESCE(NULLIF(TRIM(om3."BRNOM3"), ''), TRIM(ot3."BRNOT3"), '') AS branch_code,
                COALESCE(NULLIF(TRIM(om3."DEPOM3"), ''), TRIM(ot3."DEPOT3"), '') AS dept_code,
                COALESCE(om3."ORDOM3", ot3."ORDOT3") AS po_no,
                COALESCE(om3."SEQOM3", ot3."SEQOT3") AS seq_no,
                COALESCE(om3."ODTOM3", ot3."ODTOT3") AS po_date,
                COALESCE(NULLIF(TRIM(om3."VNOOM3"), ''), TRIM(ot3."VNOOT3"), '') AS vendor_code,
                COALESCE(NULLIF(TRIM(om3."SEROM3"), ''), TRIM(ot3."SEROT3"), '') AS serial_no,
                COALESCE(NULLIF(TRIM(om3."PRDOM3"), ''), TRIM(ot3."PRDOT3"), '') AS product_code,
                COALESCE(om3."QO1OM3", ot3."QO1OT3", 0) AS po_qty1,
                COALESCE(om3."QO2OM3", ot3."QO2OT3", 0) AS po_qty2,
                (COALESCE(om3."QO1OM3", ot3."QO1OT3", 0) - COALESCE(om3."QR1OM3", ot3."QR1OT3", 0)) AS rec_qty1,
                (COALESCE(om3."QO2OM3", ot3."QO2OT3", 0) - COALESCE(om3."QR2OM3", ot3."QR2OT3", 0)) AS rec_qty2,
                COALESCE(om3."QR1OM3", ot3."QR1OT3", 0) AS balance_qty1,
                COALESCE(om3."QR2OM3", ot3."QR2OT3", 0) AS balance_qty2,
                COALESCE(om3."UC1OM3", ot3."UC1OT3", 0) AS unit_price
            FROM iszdta."BIKOM3" om3
            LEFT JOIN iszdta."BIKOT3" ot3 
              ON om3."CMPOM3" = ot3."CMPOT3"
             AND om3."BRNOM3" = ot3."BRNOT3"
             AND om3."DCDOM3" = ot3."DCDOT3"
             AND om3."ORDOM3" = ot3."ORDOT3"
             AND om3."SEQOM3" = ot3."SEQOT3"
            WHERE COALESCE(NULLIF(TRIM(om3."STSOM3"), ''), NULLIF(TRIM(ot3."STSOT3"), ''), 'A') NOT IN ('I', 'C')
        )
        SELECT 
            item.doc_code,
            item.account_type,
            item.company_code,
            item.branch_code,
            item.dept_code,
            item.po_no AS doc_po_no,
            item.seq_no,
            item.po_date AS doc_date,
            item.vendor_code,
            item.serial_no,
            item.product_code,
            COALESCE(NULLIF(TRIM(pm."TN1PM1"), ''), NULLIF(TRIM(pm."EN1PM1"), ''), NULLIF(TRIM(om5."NT1OM5"), ''), '') AS product_name,
            item.po_qty1 AS qty1,
            item.po_qty2 AS qty2,
            item.rec_qty1 AS received_qty1,
            item.rec_qty2 AS received_qty2,
            item.balance_qty1,
            item.balance_qty2,
            item.unit_price
        FROM po_items item
        LEFT JOIN iszdta."BIKPM1" pm ON TRIM(pm."ITNPM1") = TRIM(item.product_code)
        LEFT JOIN (
            SELECT DISTINCT ON (TRIM("FPDOM5")) TRIM("FPDOM5") AS fpd, TRIM("NT1OM5") AS "NT1OM5" 
            FROM iszdta."BIKOM5" 
            WHERE TRIM("NT1OM5") != ''
        ) om5 ON om5.fpd = TRIM(item.product_code)
        WHERE {where_clause}
        ORDER BY item.po_date ASC, item.po_no ASC, item.seq_no ASC
        LIMIT 500
    """)

    po_rows = [dict(r) for r in db.execute(sql_po, params).mappings().fetchall()]

    if not po_rows:
        return {
            "vendor_code": target_vendor,
            "count": 0,
            "items": [],
        }

    po_nos = list({int(r["doc_po_no"]) for r in po_rows if r.get("doc_po_no") is not None})
    rec_rows = []
    if po_nos:
        sql_rec = text("""
            SELECT 
                TRIM(m4."CMPOM4" || COALESCE(m4."DEPOM4", '')) AS account_type,
                TRIM(m4."CMPOM4") AS company_code,
                TRIM(m4."BRNOM4") AS branch_code,
                TRIM(m4."DCDOM4") AS doc_code,
                m4."DNOOM4" AS doc_no,
                m4."SEQOM4" AS receipt_seq_no,
                m4."DODOM4" AS doc_date,
                m4."RDNOM4" AS ref_po_no,
                m4."RSEOM4" AS ref_seq_no,
                TRIM(m4."RDCOM4") AS ref_doc_code,
                TRIM(m4."RCDOM4") AS ref_code,
                TRIM(m4."RNOOM4") AS invoice_no,
                TRIM(m4."VNOOM4") AS vendor_code,
                TRIM(m4."SEROM4") AS serial_no,
                TRIM(m4."PRDOM4") AS product_code,
                COALESCE(NULLIF(TRIM(pm."TN1PM1"), ''), NULLIF(TRIM(pm."EN1PM1"), ''), NULLIF(TRIM(om5."NT1OM5"), ''), '') AS product_name,
                COALESCE(m4."QR1OM4", 0) AS qty1,
                COALESCE(m4."QR2OM4", 0) AS qty2,
                COALESCE(m4."UC1OM4", 0) AS unit_price
            FROM iszdta."BIKOM4" m4
            LEFT JOIN iszdta."BIKPM1" pm ON TRIM(pm."ITNPM1") = TRIM(m4."PRDOM4")
            LEFT JOIN (
                SELECT DISTINCT ON (TRIM("FPDOM5")) TRIM("FPDOM5") AS fpd, TRIM("NT1OM5") AS "NT1OM5" 
                FROM iszdta."BIKOM5" 
                WHERE TRIM("NT1OM5") != ''
            ) om5 ON om5.fpd = TRIM(m4."PRDOM4")
            WHERE m4."RDNOM4" IN :po_nos
              AND COALESCE(TRIM(m4."STSOM4"), 'A') NOT IN ('I', 'C')
            ORDER BY m4."RDNOM4" ASC, m4."RSEOM4" ASC, m4."DODOM4" ASC, m4."DNOOM4" ASC
        """).bindparams(bindparam("po_nos", expanding=True))
        rec_rows = [dict(r) for r in db.execute(sql_rec, {"po_nos": po_nos}).mappings().fetchall()]

    items = []
    matched_rec_indices = set()

    for po in po_rows:
        po_no_val = int(po["doc_po_no"])
        seq_val = int(po["seq_no"]) if po.get("seq_no") is not None else None
        ordered_qty = float(po["qty1"])
        po_unit_price = float(po.get("unit_price") or 0)
        p_code = str(po.get("product_code") or "").strip()
        p_name = str(po.get("product_name") or "").strip()
        p_ser = str(po.get("serial_no") or "").strip()
        po_dcd = str(po.get("doc_code") or "").strip()
        p_display = f"{p_code} - {p_name}" if (p_name and p_name != p_code) else p_code

        # 1. แถวใบสั่งซื้อ (ORD)
        ord_row = {
            "row_type": "ORD",
            "doc_label": "ใบสั่งซื้อ",
            "account_type": po["account_type"],
            "doc_code": "ORD",
            "order_type": po["doc_code"],
            "doc_po_no": po_no_val,
            "po_no_formatted": str(po_no_val).zfill(6),
            "ref_po_no": po_no_val,
            "seq_no": seq_val,
            "doc_date": po["doc_date"],
            "doc_date_formatted": format_as400_date(po["doc_date"]),
            "vendor_code": po.get("vendor_code") or "",
            "serial_no": p_ser,
            "product_code": p_code,
            "product_name": p_name,
            "product_display": p_display,
            "invoice_no": "",
            "order_qty": ordered_qty,
            "received_qty": None,
            "balance_qty": None,
            "unit_price": po_unit_price,
            # Backwards compatibility:
            "qty1": int(ordered_qty),
            "qty2": int(po.get("qty2") or 0),
            "received_qty1": None,
            "received_qty2": None,
            "balance_qty1": None,
            "balance_qty2": None,
        }
        items.append(ord_row)

        # Match receipts for this specific PO item strictly using AS/400 relationship:
        # m4.RDNOM4 == m3.ORDOM3 and m4.RSEOM4 == m3.SEQOM3 (with product and serial verification)
        matching_recs = []
        for r_idx, r in enumerate(rec_rows):
            if r_idx in matched_rec_indices:
                continue
            if int(r["ref_po_no"]) != po_no_val:
                continue
            if r.get("company_code") and po.get("company_code") and r["company_code"] != po["company_code"]:
                continue
            if r.get("branch_code") and po.get("branch_code") and r["branch_code"] != po["branch_code"]:
                continue

            r_code = str(r.get("product_code") or "").strip()
            r_ser = str(r.get("serial_no") or "").strip()
            r_seq = int(r["ref_seq_no"]) if r.get("ref_seq_no") is not None else None
            r_ref_dcd = str(r.get("ref_doc_code") or "").strip()

            # If ref_doc_code exists and doesn't match po doc_code, skip
            if r_ref_dcd and po_dcd and r_ref_dcd != po_dcd:
                continue

            # If both have product code, they MUST match
            if p_code and r_code and p_code != r_code:
                continue
            # If both have chassis/serial, they MUST match
            if p_ser and r_ser and p_ser != r_ser:
                continue

            seq_match = bool(seq_val is not None and r_seq is not None and seq_val == r_seq)
            prd_match = bool(p_code and r_code and p_code == r_code)
            ser_match = bool(p_ser and r_ser and p_ser == r_ser)

            # If sequence exists on both (standard AS/400 RSEOM4 == SEQOM3), it is authoritative
            if seq_val is not None and r_seq is not None:
                if seq_match:
                    matching_recs.append(r)
                    matched_rec_indices.add(r_idx)
            elif prd_match or ser_match:
                matching_recs.append(r)
                matched_rec_indices.add(r_idx)

        running_bal = ordered_qty
        running_bal2 = float(po.get("qty2") or 0)
        if not matching_recs:
            # Per AS/400 APQ110 MVE4L3/MVE4L1 (*IN99 = '0'): when no active receipt exists, show full pending balance on the ORD row
            ord_row["balance_qty"] = ordered_qty
            ord_row["balance_qty1"] = int(ordered_qty)
            ord_row["balance_qty2"] = int(running_bal2) if running_bal2 > 0 else None
        for rec in matching_recs:
            inv = rec.get("invoice_no") or ""
            rec_qty = float(rec["qty1"])
            rec_qty2 = float(rec.get("qty2") or 0)
            running_bal = max(0.0, running_bal - rec_qty)
            running_bal2 = max(0.0, running_bal2 - rec_qty2)
            rec_unit_price = float(rec.get("unit_price") or po_unit_price)
            rec_p_code = str(rec.get("product_code") or p_code).strip()
            rec_p_name = str(rec.get("product_name") or p_name).strip()
            rec_p_display = f"{rec_p_code} - {rec_p_name}" if (rec_p_name and rec_p_name != rec_p_code) else rec_p_code

            # 2. แถวใบรับสินค้า (REC) ที่รับสินค้าตัวนี้
            items.append({
                "row_type": "REC",
                "doc_label": "ใบรับ",
                "account_type": rec["account_type"],
                "doc_code": "REC",
                "order_type": rec["doc_code"],
                "doc_po_no": int(rec["doc_no"]),
                "po_no_formatted": str(int(rec["doc_no"])).zfill(6),
                "ref_po_no": po_no_val,
                "seq_no": rec.get("receipt_seq_no") or rec.get("ref_seq_no"),
                "ref_seq_no": rec.get("ref_seq_no"),
                "receipt_seq_no": rec.get("receipt_seq_no"),
                "doc_date": rec["doc_date"],
                "doc_date_formatted": format_as400_date(rec["doc_date"]),
                "vendor_code": rec.get("vendor_code") or po.get("vendor_code") or "",
                "serial_no": rec.get("serial_no") or p_ser or "",
                "product_code": rec_p_code,
                "product_name": rec_p_name,
                "product_display": rec_p_display,
                "invoice_no": inv,
                "order_qty": None,
                "received_qty": rec_qty,
                "balance_qty": running_bal,
                "unit_price": rec_unit_price,
                # Backwards compatibility:
                "qty1": 0,
                "qty2": 0,
                "received_qty1": int(rec_qty),
                "received_qty2": int(rec_qty2),
                "balance_qty1": int(running_bal),
                "balance_qty2": int(running_bal2) if running_bal2 > 0 or float(po.get("qty2") or 0) > 0 else None,
            })

    return {
        "vendor_code": target_vendor,
        "count": len(items),
        "items": items,
    }


# ─── F4: P.O. Statement By Style / Chassis Balance (SCRDA07) ──────────────────
@router.get("/po/chassis-balance")
def get_po_chassis_balance(
    frame: Optional[str] = Query(None, description="Chassis / Frame / Serial"),
    vendor: Optional[str] = Query(None),
    po_no: Optional[int] = Query(None),
    account_type: Optional[str] = Query(None),
    branch: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """
    P.O. Statement By Style / Chassis Balance (F4 - SCRDA07)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {}

    if isinstance(frame, str) and frame.strip():
        conditions.append('TRIM(o."SEROM3") ILIKE :frame')
        params["frame"] = f"%{frame.strip()}%"

    if isinstance(vendor, str) and vendor.strip() and vendor != "ALL":
        conditions.append('TRIM(o."VNOOM3") = :vendor')
        params["vendor"] = vendor.strip().upper()

    if isinstance(po_no, int):
        conditions.append('o."ORDOM3" = :po_no')
        params["po_no"] = po_no

    if isinstance(account_type, str) and account_type.strip() and account_type != "ALL":
        conditions.append('TRIM(o."CMPOM3" || o."DEPOM3") = :acct OR TRIM(o."DEPOM3") = :acct')
        params["acct"] = account_type.strip()

    if isinstance(branch, str) and branch.strip() and branch != "ALL":
        conditions.append('TRIM(o."BRNOM3") = :branch')
        params["branch"] = branch.strip()

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            TRIM(o."CMPOM3" || o."DEPOM3") AS account_type,
            TRIM(o."DCDOM3") AS doc_code,
            o."ORDOM3" AS doc_po_no,
            o."ODTOM3" AS doc_date,
            TRIM(o."VNOOM3") AS vendor_code,
            TRIM(o."PRDOM3") AS product_code,
            COALESCE(o."QO1OM3", 0) AS po_qty1,
            COALESCE(o."QO2OM3", 0) AS po_qty2,
            (COALESCE(o."QO1OM3", 0) - COALESCE(o."QR1OM3", 0)) AS balance_qty1,
            (COALESCE(o."QO2OM3", 0) - COALESCE(o."QR2OM3", 0)) AS balance_qty2,
            TRIM(o."SEROM3") AS frame_no,
            TRIM(COALESCE(s."SNOSTY", s."TATSTY", '')) AS style_name
        FROM iszdta."BIKOM3" o
        LEFT JOIN iszdta."BIKSTY" s ON TRIM(s."SERSTY") = TRIM(o."SEROM3")
        WHERE {where_clause}
        ORDER BY o."ODTOM3" DESC, o."ORDOM3" DESC
        LIMIT 200
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    found_style = ""
    for r in rows:
        item = dict(r)
        item["doc_date_formatted"] = format_as400_date(item["doc_date"])
        if item.get("style_name") and not found_style:
            found_style = item["style_name"]
        items.append(item)

    return {
        "frame_no": frame or "",
        "style_name": found_style,
        "count": len(items),
        "items": items,
    }


# ─── F10: P.O. By Serial / Chassis Amount (SCRDA08) ───────────────────────────
@router.get("/po/chassis-amount")
def get_po_chassis_amount(
    frame: Optional[str] = Query(None, description="Chassis / Frame / Serial"),
    vendor: Optional[str] = Query(None),
    po_no: Optional[int] = Query(None),
    account_type: Optional[str] = Query(None),
    branch: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """
    P.O. By Serial Amount & Cost (F10 - SCRDA08)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {}

    if isinstance(frame, str) and frame.strip():
        conditions.append('TRIM(o."SEROM3") ILIKE :frame')
        params["frame"] = f"%{frame.strip()}%"

    if isinstance(vendor, str) and vendor.strip() and vendor != "ALL":
        conditions.append('TRIM(o."VNOOM3") = :vendor')
        params["vendor"] = vendor.strip().upper()

    if isinstance(po_no, int):
        conditions.append('o."ORDOM3" = :po_no')
        params["po_no"] = po_no

    if isinstance(account_type, str) and account_type.strip() and account_type != "ALL":
        conditions.append('TRIM(o."CMPOM3" || o."DEPOM3") = :acct OR TRIM(o."DEPOM3") = :acct')
        params["acct"] = account_type.strip()

    if isinstance(branch, str) and branch.strip() and branch != "ALL":
        conditions.append('TRIM(o."BRNOM3") = :branch')
        params["branch"] = branch.strip()

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            TRIM(o."DCDOM3") AS doc_code,
            o."ORDOM3" AS doc_po_no,
            o."ODTOM3" AS doc_date,
            TRIM(COALESCE(p."TN1PM1", o."PRDOM3")) AS product_name,
            COALESCE(o."QO1OM3", 0) AS po_qty1,
            COALESCE(o."QO2OM3", 0) AS po_qty2,
            COALESCE(o."UC1OM3", 0) AS unit_cost,
            ROUND((COALESCE(o."QO1OM3", 0) * COALESCE(o."UC1OM3", 0)), 2) AS amount,
            (COALESCE(o."QO1OM3", 0) - COALESCE(o."QR1OM3", 0)) AS balance_qty1,
            (COALESCE(o."QO2OM3", 0) - COALESCE(o."QR2OM3", 0)) AS balance_qty2,
            TRIM(o."SEROM3") AS frame_no,
            TRIM(COALESCE(s."SNOSTY", s."TATSTY", '')) AS style_name
        FROM iszdta."BIKOM3" o
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(p."ITNPM1") = TRIM(o."PRDOM3")
        LEFT JOIN iszdta."BIKSTY" s ON TRIM(s."SERSTY") = TRIM(o."SEROM3")
        WHERE {where_clause}
        ORDER BY o."ODTOM3" DESC, o."ORDOM3" DESC
        LIMIT 200
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    found_style = ""
    total_amount = 0.0
    for r in rows:
        item = dict(r)
        item["doc_date_formatted"] = format_as400_date(item["doc_date"])
        item["unit_cost"] = float(item["unit_cost"])
        item["amount"] = float(item["amount"])
        total_amount += item["amount"]
        if item.get("style_name") and not found_style:
            found_style = item["style_name"]
        items.append(item)

    return {
        "frame_no": frame or "",
        "style_name": found_style,
        "count": len(items),
        "total_amount": round(total_amount, 2),
        "items": items,
    }


# ─── 7. F8: A/P Summary (SCRN03) ───────────────────────────────────────────────
@router.get("/vendors/{vdno}/summary")
def get_ap_summary(vdno: str, db: Session = Depends(get_db)):
    """
    A/P Summary by Vendor (F8 - SCRN03)
    """
    code = vdno.strip().upper()

    # Vendor info
    v_sql = text('SELECT TRIM("TNMVM1") AS name FROM iszdta."BIKVM1" WHERE TRIM("VNOVM1") = :code')
    v_name = db.execute(v_sql, {"code": code}).scalar() or ""

    # Aggregate amounts from BIKYM3 (AS/400 APQ110 SCRN03 master source)
    sql_ym3 = text("""
        SELECT 
            COALESCE(SUM("BFIYM3"), 0) AS balance_forward,
            COALESCE(SUM("MINYM3"), 0) AS mtd_receipt_voucher,
            COALESCE(SUM("MPYYM3"), 0) AS mtd_payment,
            COALESCE(SUM("MDNYM3"), 0) AS mtd_debit_note,
            COALESCE(SUM("MCNYM3"), 0) AS mtd_credit_note,
            COALESCE(SUM("MAJYM3"), 0) AS mtd_adjustment,
            COALESCE(SUM("PDCYM3"), 0) AS post_date_cheque_bal,
            COALESCE(SUM("UNCYM3"), 0) AS unclear_cheque_bal,
            COALESCE(SUM("CQRYM3"), 0) AS cheque_return_bal,
            COALESCE(SUM("ADNYM3"), 0) AS advance_debit_note,
            COALESCE(SUM("ACNYM3"), 0) AS advance_credit_note,
            COALESCE(SUM("APYYM3"), 0) AS advance_payment_bal,
            COALESCE(SUM("YPYYM3"), 0) AS ytd_po,
            COALESCE(SUM("YPCYM3"), 0) AS ytd_payment,
            COALESCE(SUM("BFIYM3" + "MINYM3" - "MPYYM3" + "MDNYM3" - "MCNYM3" + "PDCYM3" + "UNCYM3" + "CQRYM3" - "ACNYM3" - "APYYM3"), 0) AS total_balance
        FROM iszdta."BIKYM3"
        WHERE TRIM("VNOYM3") = :code
    """)
    row_ym3 = db.execute(sql_ym3, {"code": code}).mappings().fetchone()

    res = {}
    if row_ym3 and any(float(v) != 0 for v in row_ym3.values()):
        for k, v in row_ym3.items():
            res[k] = float(v)
    else:
        # Fallback to BIKYM1 subledger if BIKYM3 has no record
        sql = text("""
            SELECT 
                0.0 AS balance_forward,
                COALESCE(SUM(CASE WHEN "DCDYM1" = 'RCV' THEN "AMTYM1" ELSE 0 END), 0) AS mtd_receipt_voucher,
                COALESCE(SUM(CASE WHEN "DCDYM1" = 'PAY' THEN "AMTYM1" ELSE 0 END), 0) AS mtd_payment,
                COALESCE(SUM(CASE WHEN "DCDYM1" = 'DRN' THEN "AMTYM1" ELSE 0 END), 0) AS mtd_debit_note,
                COALESCE(SUM(CASE WHEN "DCDYM1" = 'CRN' THEN "AMTYM1" ELSE 0 END), 0) AS mtd_credit_note,
                COALESCE(SUM(CASE WHEN "DCDYM1" = 'ADJ' THEN "AMTYM1" ELSE 0 END), 0) AS mtd_adjustment,
                COALESCE(SUM(CASE WHEN "CQSYM1" = 'P' THEN "BALYM1" ELSE 0 END), 0) AS post_date_cheque_bal,
                COALESCE(SUM(CASE WHEN "CQSYM1" = 'U' THEN "BALYM1" ELSE 0 END), 0) AS unclear_cheque_bal,
                COALESCE(SUM(CASE WHEN "CQSYM1" = 'R' THEN "BALYM1" ELSE 0 END), 0) AS cheque_return_bal,
                0.0 AS advance_debit_note,
                0.0 AS advance_credit_note,
                0.0 AS advance_payment_bal,
                0.0 AS ytd_po,
                0.0 AS ytd_payment,
                COALESCE(SUM("BALYM1"), 0) AS total_balance
            FROM iszdta."BIKYM1"
            WHERE TRIM("VNOYM1") = :code AND COALESCE(TRIM("STSYM1"), 'A') != 'I'
        """)
        row = db.execute(sql, {"code": code}).mappings().fetchone()
        for k, v in (dict(row) if row else {}).items():
            res[k] = float(v)

    res["vendor_code"] = code
    res["vendor_name"] = v_name
    return res


# ─── 8. F9: Age By Vendor (SCRN04) ─────────────────────────────────────────────
@router.get("/vendors/{vdno}/aging")
def get_ap_aging(
    vdno: str,
    as_of_date: Optional[str] = Query(None, description="As of date DD/MM/YY or YYMMDD"),
    period: int = Query(30, ge=1, le=90, description="Period days (default 30)"),
    account_type: Optional[str] = Query(None),
    branch: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """
    A/P Aging Buckets (F9 - SCRN04)
    Buckets: 1-30, 31-60, 61-90, Over 91 (Not Yet Due vs Over Due)
    """
    code = vdno.strip().upper()

    v_sql = text('SELECT TRIM("TNMVM1") AS name FROM iszdta."BIKVM1" WHERE TRIM("VNOVM1") = :code')
    v_name = db.execute(v_sql, {"code": code}).scalar() or ""

    conditions = ['TRIM("VNOYM1") = :code', '"BALYM1" != 0', "COALESCE(TRIM(\"STSYM1\"), 'A') != 'I'"]
    params: Dict[str, Any] = {"code": code}

    if isinstance(account_type, str) and account_type.strip() and account_type != "ALL":
        conditions.append('(TRIM("ABBYM1") = :acct OR (TRIM(COALESCE("CMPYM1", \'\')) || TRIM(COALESCE("DEPYM1", \'\'))) = :acct)')
        params["acct"] = account_type.strip()

    if isinstance(branch, str) and branch.strip() and branch != "ALL":
        conditions.append('TRIM("BRNYM1") = :branch')
        params["branch"] = branch.strip()

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            TRIM("DCDYM1") AS doc_code,
            "DDTYM1" AS due_date,
            "IDTYM1" AS doc_date,
            "CQDYM1" AS chq_due_date,
            COALESCE("BALYM1", 0) AS balance_amount,
            TRIM(COALESCE("CQSYM1", '')) AS cheque_status
        FROM iszdta."BIKYM1"
        WHERE {where_clause}
    """)

    rows = db.execute(sql, params).mappings().fetchall()

    # Also fetch cheques from BIKYM2 matching F11 (Cheques by Due Date)
    cond_ym2 = [
        'TRIM("VNOYM2") = :code',
        '"NTEYM2" IS NOT NULL AND TRIM("NTEYM2") != \'\'',
        "COALESCE(TRIM(\"STSYM2\"), 'A') != 'I'",
    ]
    if isinstance(account_type, str) and account_type.strip() and account_type != "ALL":
        cond_ym2.append('(TRIM(COALESCE("CMPYM2", \'\')) || TRIM(COALESCE("DEPYM2", \'\'))) = :acct')
    if isinstance(branch, str) and branch.strip() and branch != "ALL":
        cond_ym2.append('TRIM("BRNYM2") = :branch')

    sql_chq_ym2 = text(f"""
        SELECT
            COALESCE(NULLIF("CQDYM2", 0), "IDTYM2", "RDTYM2", "DDTYM2") AS chq_due_date,
            COALESCE("AMTYM2", 0) AS cheque_amount
        FROM iszdta."BIKYM2"
        WHERE {" AND ".join(cond_ym2)}
    """)
    chq_rows_ym2 = db.execute(sql_chq_ym2, params).mappings().fetchall()

    # Determine reference date
    period_days = period if isinstance(period, int) and period > 0 else 30
    ref_dt = datetime.now().date()
    parsed_as_of = parse_date_to_as400(as_of_date)
    if parsed_as_of:
        s_date = str(parsed_as_of).zfill(6)
        yy, mm, dd = int(s_date[0:2]), int(s_date[2:4]), int(s_date[4:6])
        full_year = 2000 + yy if yy < 80 else 1900 + yy
        try:
            ref_dt = datetime(full_year, mm, dd).date()
        except Exception:
            pass

    # Dynamic Bucket Labels according to AS/400 SCRN04: 1-N, (N+1)-2N, (2N+1)-3N, Over (3N+1)
    bucket_labels = [
        f"1 - {period_days}",
        f"{period_days + 1} - {2 * period_days}",
        f"{2 * period_days + 1} - {3 * period_days}",
        f"Over {3 * period_days + 1}",
    ]

    rcv_nyd = [0.0, 0.0, 0.0, 0.0]
    rcv_ovd = [0.0, 0.0, 0.0, 0.0]
    chq_nyd = [0.0, 0.0, 0.0, 0.0]
    chq_ovd = [0.0, 0.0, 0.0, 0.0]

    def num_to_date(val: Optional[int]) -> Optional[datetime.date]:
        if not val or val == 0:
            return None
        s = str(int(val)).zfill(6)
        y_val, m_val, d_val = int(s[0:2]), int(s[2:4]), int(s[4:6])
        if m_val < 1 or m_val > 12 or d_val < 1 or d_val > 31:
            return None
        yr = 2000 + y_val if y_val < 80 else 1900 + y_val
        try:
            return datetime(yr, m_val, d_val).date()
        except Exception:
            return None

    def add_to_bucket(is_cheque_item: bool, amt_val: float, target_dt: datetime.date):
        diff = (target_dt - ref_dt).days
        if diff >= 0:
            idx = 0 if diff == 0 else min(3, max(0, (diff - 1) // period_days))
            if is_cheque_item:
                chq_nyd[idx] += amt_val
            else:
                rcv_nyd[idx] += amt_val
        else:
            over_days = abs(diff)
            idx = min(3, max(0, (over_days - 1) // period_days))
            if is_cheque_item:
                chq_ovd[idx] += amt_val
            else:
                rcv_ovd[idx] += amt_val

    for r in rows:
        amt = float(r["balance_amount"])
        chq_sts = str(r["cheque_status"] or "").strip().upper()
        is_cheque = (str(r["doc_code"] or "").strip() == "175") or (chq_sts in ("P", "U", "R"))
        due_num = r["chq_due_date"] if is_cheque and r["chq_due_date"] else (r["due_date"] or r["doc_date"])
        target_date = num_to_date(due_num) or ref_dt
        add_to_bucket(is_cheque, amt, target_date)

    for cr in chq_rows_ym2:
        amt = float(cr["cheque_amount"])
        target_date = num_to_date(cr["chq_due_date"]) or ref_dt
        add_to_bucket(True, amt, target_date)

    return {
        "vendor_code": code,
        "vendor_name": v_name,
        "as_of_date": ref_dt.strftime("%d/%m/%y"),
        "period": period_days,
        "bucket_labels": bucket_labels,
        "receipt_voucher": {
            "not_yet_due": [round(x, 2) for x in rcv_nyd],
            "over_due": [round(x, 2) for x in rcv_ovd],
            "total_not_yet_due": round(sum(rcv_nyd), 2),
            "total_over_due": round(sum(rcv_ovd), 2),
        },
        "cheque": {
            "not_yet_due": [round(x, 2) for x in chq_nyd],
            "over_due": [round(x, 2) for x in chq_ovd],
            "total_not_yet_due": round(sum(chq_nyd), 2),
            "total_over_due": round(sum(chq_ovd), 2),
        },
        "grand_total": round(sum(rcv_nyd) + sum(rcv_ovd) + sum(chq_nyd) + sum(chq_ovd), 2),
    }


# ─── 9. F11: Cheque By Due Date (SCRDA06) ─────────────────────────────────────
@router.get("/cheques-by-due")
def get_cheques_by_due_date(
    vendor: Optional[str] = Query(None),
    bank_code: Optional[str] = Query(None),
    from_date: Optional[str] = Query(None, description="Due date from DD/MM/YY or YYMMDD"),
    to_date: Optional[str] = Query(None, description="Due date to DD/MM/YY or YYMMDD"),
    account_type: Optional[str] = Query(None),
    company: Optional[str] = Query(None),
    branch: Optional[str] = Query(None),
    limit: int = Query(200, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    Cheques by Due Date (F11 - SCRDA06)
    Unifies cheques from BIKYM2 (Disbursement / Payments) and BIKYM1 (Invoices / Direct charges).
    """
    safe_limit = limit if isinstance(limit, int) else 200
    safe_offset = offset if isinstance(offset, int) else 0

    cond_ym2 = ["ym2.\"NTEYM2\" IS NOT NULL AND TRIM(ym2.\"NTEYM2\") != ''", "COALESCE(ym2.\"STSYM2\", 'A') != 'I'"]
    cond_ym1 = ["ym1.\"NTEYM1\" IS NOT NULL AND TRIM(ym1.\"NTEYM1\") != ''", "COALESCE(ym1.\"STSYM1\", 'A') != 'I'"]
    params: Dict[str, Any] = {"limit": safe_limit, "offset": safe_offset}

    if isinstance(vendor, str) and vendor.strip() and vendor.strip().upper() != "ALL":
        cond_ym2.append('TRIM(ym2."VNOYM2") = :vendor')
        cond_ym1.append('TRIM(ym1."VNOYM1") = :vendor')
        params["vendor"] = vendor.strip().upper()

    if isinstance(company, str) and company.strip() and company.strip() != "ALL":
        cond_ym2.append('TRIM(ym2."CMPYM2") = :company')
        cond_ym1.append('TRIM(ym1."CMPYM1") = :company')
        params["company"] = company.strip()

    if isinstance(branch, str) and branch.strip() and branch.strip() != "ALL":
        cond_ym2.append('TRIM(ym2."BRNYM2") = :branch')
        cond_ym1.append('TRIM(ym1."BRNYM1") = :branch')
        params["branch"] = branch.strip()

    if isinstance(bank_code, str) and bank_code.strip() and bank_code.strip() != "ALL":
        cond_ym2.append('TRIM(ym2."BNKYM2") = :bank')
        cond_ym1.append('TRIM(ym1."BNKYM1") = :bank')
        params["bank"] = bank_code.strip()

    if isinstance(account_type, str) and account_type.strip() and account_type.strip() != "ALL":
        cond_ym2.append('(TRIM(COALESCE(ym2."CMPYM2", \'\')) || TRIM(COALESCE(ym2."DEPYM2", \'\'))) = :acct')
        cond_ym1.append('(TRIM(COALESCE(ym1."CMPYM1", \'\')) || TRIM(COALESCE(ym1."DEPYM1", \'\'))) = :acct')
        params["acct"] = account_type.strip()

    f_date = parse_date_to_as400(from_date if isinstance(from_date, str) else None)
    if f_date:
        cond_ym2.append('COALESCE(NULLIF(ym2."CQDYM2", 0), ym2."IDTYM2", ym2."RDTYM2", ym2."DDTYM2") >= :from_date')
        cond_ym1.append('COALESCE(NULLIF(ym1."CQDYM1", 0), ym1."DDTYM1", ym1."IDTYM1") >= :from_date')
        params["from_date"] = f_date

    t_date = parse_date_to_as400(to_date if isinstance(to_date, str) else None)
    if t_date:
        cond_ym2.append('COALESCE(NULLIF(ym2."CQDYM2", 0), ym2."IDTYM2", ym2."RDTYM2", ym2."DDTYM2") <= :to_date')
        cond_ym1.append('COALESCE(NULLIF(ym1."CQDYM1", 0), ym1."DDTYM1", ym1."IDTYM1") <= :to_date')
        params["to_date"] = t_date

    where_ym2 = " AND ".join(cond_ym2)
    where_ym1 = " AND ".join(cond_ym1)

    cte = f"""
        WITH all_cheques AS (
            -- 1. Cheques from BIKYM2 (Disbursement / Payments)
            SELECT 
                COALESCE(NULLIF(ym2."CQDYM2", 0), ym2."IDTYM2", ym2."RDTYM2", ym2."DDTYM2") AS due_date,
                COALESCE(ym2."ATPYM2", 'P') AS process_code,
                COALESCE(ym2."STSYM2", 'A') AS status_code,
                COALESCE(ym2."CPSYM2", ym2."PINYM2", '') AS payment_type,
                TRIM(COALESCE(ym2."BNKYM2", '')) AS bank_code,
                TRIM(COALESCE(ym2."NTEYM2", '')) AS cheque_no,
                COALESCE(NULLIF(TRIM(cde2."ABBCDE"), ''), 'PAY') AS doc_code,
                LPAD(CAST(ym2."DNOYM2" AS TEXT), 6, '0') AS doc_no,
                ym2."IDTYM2" AS doc_date,
                TRIM(COALESCE(ym2."CMPYM2", '')) || TRIM(COALESCE(ym2."DEPYM2", '')) AS account_type,
                TRIM(ym2."CMPYM2") AS company,
                TRIM(ym2."BRNYM2") AS branch,
                TRIM(ym2."VNOYM2") AS vendor_code,
                COALESCE(ym2."AMTYM2", 0) AS cheque_amount,
                ym2."SEQYM2" AS seq_no
            FROM iszdta."BIKYM2" ym2
            LEFT JOIN iszdta."BIKCDE" cde2 
                ON cde2."CIDCDE" = 'DC' AND TRIM(cde2."CNOCDE") = TRIM(ym2."DCDYM2")
            WHERE {where_ym2}

            UNION ALL

            -- 2. Cheques from BIKYM1 (Invoices / Direct charges with cheques)
            SELECT 
                COALESCE(NULLIF(ym1."CQDYM1", 0), ym1."DDTYM1", ym1."IDTYM1") AS due_date,
                COALESCE(ym1."PRCYM1", 'P') AS process_code,
                COALESCE(ym1."CQSYM1", ym1."STSYM1", 'A') AS status_code,
                COALESCE(ym1."PINYM1", ym1."CQPYM1", '') AS payment_type,
                TRIM(COALESCE(ym1."BNKYM1", '')) AS bank_code,
                TRIM(COALESCE(ym1."NTEYM1", '')) AS cheque_no,
                COALESCE(NULLIF(TRIM(cde1."ABBCDE"), ''), 'INV') AS doc_code,
                TRIM(ym1."DNOYM1") AS doc_no,
                ym1."IDTYM1" AS doc_date,
                TRIM(COALESCE(ym1."CMPYM1", '')) || TRIM(COALESCE(ym1."DEPYM1", '')) AS account_type,
                TRIM(ym1."CMPYM1") AS company,
                TRIM(ym1."BRNYM1") AS branch,
                TRIM(ym1."VNOYM1") AS vendor_code,
                COALESCE(ym1."AMTYM1", 0) AS cheque_amount,
                1 AS seq_no
            FROM iszdta."BIKYM1" ym1
            LEFT JOIN iszdta."BIKCDE" cde1 
                ON cde1."CIDCDE" = 'DC' AND TRIM(cde1."CNOCDE") = TRIM(ym1."DCDYM1")
            WHERE {where_ym1}
        )
    """

    sql_count = text(f"{cte} SELECT COUNT(*), COALESCE(SUM(cheque_amount), 0) FROM all_cheques")
    res_count = db.execute(sql_count, params).fetchone()
    total = res_count[0] if res_count else 0
    total_amount = float(res_count[1]) if res_count else 0.0

    sql_data = text(f"""
        {cte}
        SELECT * FROM all_cheques
        ORDER BY due_date ASC, doc_no ASC, seq_no ASC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql_data, params).mappings().fetchall()
    items = []
    for r in rows:
        item = dict(r)
        item["due_date_formatted"] = format_as400_date(item["due_date"])
        item["doc_date_formatted"] = format_as400_date(item["doc_date"])
        item["cheque_amount"] = float(item["cheque_amount"])
        items.append(item)

    return {
        "total": total,
        "total_amount": round(total_amount, 2),
        "items": items,
        "limit": safe_limit,
        "offset": safe_offset,
    }


# ─── Lookups for Accounts Payable Reports ─────────────────────────────────────
@router.get("/lookups/companies")
def get_ap_companies(db: Session = Depends(get_db)):
    sql = text("""
        SELECT DISTINCT TRIM("CMPYM1") as code,
               COALESCE((SELECT TRIM("TNMCDE") FROM iszdta."BIKCDE" WHERE "CIDCDE" = 'CP' AND TRIM("CNOCDE") = TRIM(y."CMPYM1") LIMIT 1),
                        'บริษัท ' || TRIM("CMPYM1")) as name
        FROM iszdta."BIKYM1" y
        WHERE "CMPYM1" IS NOT NULL AND TRIM("CMPYM1") != ''
        ORDER BY code ASC
    """)
    rows = db.execute(sql).mappings().fetchall()
    return [dict(r) for r in rows]


@router.get("/lookups/branches")
def get_ap_branches(db: Session = Depends(get_db)):
    sql = text("""
        SELECT DISTINCT TRIM("BRNYM1") as code,
               COALESCE((SELECT TRIM("TNMCDE") FROM iszdta."BIKCDE" WHERE "CIDCDE" = 'BR' AND TRIM("CNOCDE") = TRIM(y."BRNYM1") LIMIT 1),
                        'สาขา ' || TRIM("BRNYM1")) as name
        FROM iszdta."BIKYM1" y
        WHERE "BRNYM1" IS NOT NULL AND TRIM("BRNYM1") != ''
        ORDER BY code ASC
    """)
    rows = db.execute(sql).mappings().fetchall()
    return [dict(r) for r in rows]


@router.get("/lookups/vendor-types")
def get_ap_vendor_types(db: Session = Depends(get_db)):
    sql = text("""
        SELECT DISTINCT TRIM("CNOCDE") as code, TRIM("TNMCDE") as name
        FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'VT' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
        ORDER BY code ASC
    """)
    rows = db.execute(sql).mappings().fetchall()
    return [dict(r) for r in rows]


# ─── 10. APR310C: รายงานเจ้าหนี้คงค้าง (Listing A/P Outstanding Vendor) ───────────────
@router.get("/reports/apr310c")
def get_apr310c_report(
    company_code: Optional[str] = Query(None, description="Company Code"),
    branch_code: Optional[str] = Query(None, description="Branch Code"),
    date_from: Optional[str] = Query(None, description="From date DD/MM/YY or YYMMDD"),
    date_to: Optional[str] = Query(None, description="To date DD/MM/YY or YYMMDD"),
    vendor_from: Optional[str] = Query(None, description="Vendor code from"),
    vendor_to: Optional[str] = Query(None, description="Vendor code to"),
    vendor_type: Optional[str] = Query(None, description="Vendor type code"),
    balance_only: bool = Query(True, description="Only non-zero balance (AS/400 BAL# = 1)"),
    sort_by: str = Query("1", description="1: due_date, 2: doc_date, 3: vendor_code, 4: doc_no"),
    search: Optional[str] = Query(None, description="Search keyword"),
    limit: int = Query(500, ge=1, le=2000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    conditions = ["1=1", "COALESCE(TRIM(y.\"STSYM1\"), 'A') != 'I'"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if company_code and company_code != "ALL":
        conditions.append('TRIM(y."CMPYM1") = :company')
        params["company"] = company_code.strip()

    if branch_code and branch_code != "ALL":
        conditions.append('TRIM(y."BRNYM1") = :branch')
        params["branch"] = branch_code.strip()

    if balance_only:
        conditions.append('COALESCE(y."BALYM1", 0) != 0')

    d_from = parse_date_to_as400(date_from)
    if d_from:
        conditions.append('y."IDTYM1" >= :date_from')
        params["date_from"] = d_from

    d_to = parse_date_to_as400(date_to)
    if d_to:
        conditions.append('y."IDTYM1" <= :date_to')
        params["date_to"] = d_to

    if vendor_from:
        conditions.append('TRIM(y."VNOYM1") >= :v_from')
        params["v_from"] = vendor_from.strip()

    if vendor_to:
        conditions.append('TRIM(y."VNOYM1") <= :v_to')
        params["v_to"] = vendor_to.strip()

    if vendor_type and vendor_type != "ALL":
        conditions.append('TRIM(y."VTPYM1") = :vtp')
        params["vtp"] = vendor_type.strip()

    if search:
        s = f"%{search.strip()}%"
        conditions.append(
            '(TRIM(y."VNOYM1") ILIKE :s OR TRIM(v."TNMVM1") ILIKE :s OR TRIM(c."TNMCM1") ILIKE :s OR TRIM(y."DNOYM1") ILIKE :s)'
        )
        params["s"] = s

    where_clause = " AND ".join(conditions)

    # Sort options according to AS/400 APR310S
    # 1: Due Date, 2: Doc Date, 3: Vendor Code, 4: Doc No
    if sort_by == "1":
        order_clause = 'y."DDTYM1" ASC, y."VNOYM1" ASC, y."DNOYM1" ASC'
    elif sort_by == "2":
        order_clause = 'y."IDTYM1" ASC, y."DNOYM1" ASC'
    elif sort_by == "3":
        order_clause = 'y."VNOYM1" ASC, y."DDTYM1" ASC'
    elif sort_by == "4":
        order_clause = 'y."DNOYM1" ASC'
    else:
        order_clause = 'y."DDTYM1" ASC, y."VNOYM1" ASC'

    # Summary Totals
    sql_tot = text(f"""
        SELECT 
            COUNT(*) AS total_count,
            COALESCE(SUM(y."AMTYM1"), 0) AS total_amount,
            COALESCE(SUM(y."BALYM1"), 0) AS total_balance
        FROM iszdta."BIKYM1" y
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(v."VNOVM1") = TRIM(y."VNOYM1")
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(c."CNOCM1") = TRIM(y."VNOYM1")
        WHERE {where_clause}
    """)
    tot_row = db.execute(sql_tot, params).mappings().fetchone()
    total_count = tot_row["total_count"] if tot_row else 0
    grand_amount = float(tot_row["total_amount"] if tot_row else 0)
    grand_balance = float(tot_row["total_balance"] if tot_row else 0)
    grand_paid = round(grand_amount - grand_balance, 2)

    # Main List
    sql = text(f"""
        SELECT 
            COALESCE(y."STSYM1", 'A') AS status,
            y."CMPYM1" AS company_code,
            y."BRNYM1" AS branch_code,
            TRIM(y."VNOYM1") AS vendor_code,
            COALESCE(TRIM(v."TNMVM1"), TRIM(c."TNMCM1"), TRIM(y."VNOYM1")) AS vendor_name,
            TRIM(y."DCDYM1") AS doc_code,
            TRIM(y."DNOYM1") AS doc_no,
            y."IDTYM1" AS doc_date,
            y."DDTYM1" AS due_date,
            COALESCE(y."AMTYM1", 0) AS doc_amount,
            COALESCE(y."BALYM1", 0) AS balance_amount,
            (COALESCE(y."AMTYM1", 0) - COALESCE(y."BALYM1", 0)) AS paid_amount,
            TRIM(y."VTPYM1") AS vendor_type,
            TRIM(y."DEPYM1") AS dept_code
        FROM iszdta."BIKYM1" y
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(v."VNOVM1") = TRIM(y."VNOYM1")
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(c."CNOCM1") = TRIM(y."VNOYM1")
        WHERE {where_clause}
        ORDER BY {order_clause}
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    for r in rows:
        item = dict(r)
        item["doc_date_formatted"] = format_as400_date(item["doc_date"])
        item["due_date_formatted"] = format_as400_date(item["due_date"])
        item["doc_amount"] = float(item["doc_amount"])
        item["balance_amount"] = float(item["balance_amount"])
        item["paid_amount"] = float(item["paid_amount"])
        items.append(item)

    return {
        "total": total_count,
        "total_amount": round(grand_amount, 2),
        "total_paid": grand_paid,
        "total_balance": round(grand_balance, 2),
        "items": items,
        "limit": limit,
        "offset": offset,
    }


# ─── 11. APR320C: รายงานเช็คลงวันที่ล่วงหน้าคงค้าง (Outstanding Post-dated Cheques) ──
@router.get("/reports/apr320c")
def get_apr320c_report(
    company_code: Optional[str] = Query(None),
    branch_code: Optional[str] = Query(None),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    bank_code: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=2000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    conditions = ['"NTEYM1" IS NOT NULL AND TRIM("NTEYM1") != \'\'']
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if company_code and company_code != "ALL":
        conditions.append('TRIM(y."CMPYM1") = :company')
        params["company"] = company_code.strip()

    if branch_code and branch_code != "ALL":
        conditions.append('TRIM(y."BRNYM1") = :branch')
        params["branch"] = branch_code.strip()

    if bank_code and bank_code != "ALL":
        conditions.append('TRIM(y."BNKYM1") = :bank')
        params["bank"] = bank_code.strip()

    d_from = parse_date_to_as400(date_from)
    if d_from:
        conditions.append('y."CQDYM1" >= :date_from')
        params["date_from"] = d_from

    d_to = parse_date_to_as400(date_to)
    if d_to:
        conditions.append('y."CQDYM1" <= :date_to')
        params["date_to"] = d_to

    if search:
        s = f"%{search.strip()}%"
        conditions.append(
            '(TRIM(y."NTEYM1") ILIKE :s OR TRIM(y."VNOYM1") ILIKE :s OR TRIM(v."TNMVM1") ILIKE :s OR TRIM(y."DNOYM1") ILIKE :s)'
        )
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_tot = text(f"""
        SELECT 
            COUNT(*) AS total_count,
            COALESCE(SUM(y."AMTYM1"), 0) AS total_amount
        FROM iszdta."BIKYM1" y
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(v."VNOVM1") = TRIM(y."VNOYM1")
        WHERE {where_clause}
    """)
    tot_row = db.execute(sql_tot, params).mappings().fetchone()
    total_count = tot_row["total_count"] if tot_row else 0
    grand_amount = float(tot_row["total_amount"] if tot_row else 0)

    sql = text(f"""
        SELECT 
            COALESCE(y."STSYM1", 'A') AS status,
            y."CMPYM1" AS company_code,
            y."BRNYM1" AS branch_code,
            TRIM(y."BNKYM1") AS bank_code,
            TRIM(y."NTEYM1") AS cheque_no,
            y."CQDYM1" AS cheque_date,
            TRIM(y."VNOYM1") AS vendor_code,
            COALESCE(TRIM(v."TNMVM1"), TRIM(y."VNOYM1")) AS vendor_name,
            TRIM(y."DCDYM1") AS doc_code,
            TRIM(y."DNOYM1") AS doc_no,
            y."IDTYM1" AS doc_date,
            y."DDTYM1" AS due_date,
            COALESCE(y."AMTYM1", 0) AS cheque_amount,
            COALESCE(y."BALYM1", 0) AS balance_amount
        FROM iszdta."BIKYM1" y
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(v."VNOVM1") = TRIM(y."VNOYM1")
        WHERE {where_clause}
        ORDER BY y."CQDYM1" ASC, y."NTEYM1" ASC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    for r in rows:
        item = dict(r)
        item["cheque_date_formatted"] = format_as400_date(item["cheque_date"])
        item["doc_date_formatted"] = format_as400_date(item["doc_date"])
        item["due_date_formatted"] = format_as400_date(item["due_date"])
        item["cheque_amount"] = float(item["cheque_amount"])
        item["balance_amount"] = float(item["balance_amount"])
        items.append(item)

    return {
        "total": total_count,
        "total_amount": round(grand_amount, 2),
        "items": items,
        "limit": limit,
        "offset": offset,
    }


# ─── 12. APR330C: รายงานวิเคราะห์อายุเจ้าหนี้ (A/P Aging Analysis) ─────────────────
@router.get("/reports/apr330c")
def get_apr330c_report(
    company_code: Optional[str] = Query(None),
    branch_code: Optional[str] = Query(None),
    vendor_from: Optional[str] = Query(None),
    vendor_to: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=2000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    conditions = ['COALESCE(y."BALYM1", 0) != 0']
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if company_code and company_code != "ALL":
        conditions.append('TRIM(y."CMPYM1") = :company')
        params["company"] = company_code.strip()

    if branch_code and branch_code != "ALL":
        conditions.append('TRIM(y."BRNYM1") = :branch')
        params["branch"] = branch_code.strip()

    if vendor_from:
        conditions.append('TRIM(y."VNOYM1") >= :v_from')
        params["v_from"] = vendor_from.strip()

    if vendor_to:
        conditions.append('TRIM(y."VNOYM1") <= :v_to')
        params["v_to"] = vendor_to.strip()

    if search:
        s = f"%{search.strip()}%"
        conditions.append('(TRIM(y."VNOYM1") ILIKE :s OR TRIM(v."TNMVM1") ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            TRIM(y."VNOYM1") AS vendor_code,
            COALESCE(TRIM(v."TNMVM1"), TRIM(c."TNMCM1"), TRIM(y."VNOYM1")) AS vendor_name,
            COUNT(*) AS doc_count,
            COALESCE(SUM(y."BALYM1"), 0) AS total_balance,
            COALESCE(SUM(CASE WHEN y."DDTYM1" >= 260101 THEN y."BALYM1" ELSE 0 END), 0) AS current_amount,
            COALESCE(SUM(CASE WHEN y."DDTYM1" BETWEEN 251201 AND 251231 THEN y."BALYM1" ELSE 0 END), 0) AS days_1_30,
            COALESCE(SUM(CASE WHEN y."DDTYM1" BETWEEN 251101 AND 251130 THEN y."BALYM1" ELSE 0 END), 0) AS days_31_60,
            COALESCE(SUM(CASE WHEN y."DDTYM1" BETWEEN 251001 AND 251031 THEN y."BALYM1" ELSE 0 END), 0) AS days_61_90,
            COALESCE(SUM(CASE WHEN y."DDTYM1" < 251001 THEN y."BALYM1" ELSE 0 END), 0) AS over_90
        FROM iszdta."BIKYM1" y
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(v."VNOVM1") = TRIM(y."VNOYM1")
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(c."CNOCM1") = TRIM(y."VNOYM1")
        WHERE {where_clause}
        GROUP BY y."VNOYM1", v."TNMVM1", c."TNMCM1"
        ORDER BY total_balance DESC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    grand_total = 0.0
    tot_cur = 0.0
    tot_30 = 0.0
    tot_60 = 0.0
    tot_90 = 0.0
    tot_over = 0.0

    for r in rows:
        item = dict(r)
        item["total_balance"] = float(item["total_balance"])
        item["current_amount"] = float(item["current_amount"])
        item["days_1_30"] = float(item["days_1_30"])
        item["days_31_60"] = float(item["days_31_60"])
        item["days_61_90"] = float(item["days_61_90"])
        item["over_90"] = float(item["over_90"])

        grand_total += item["total_balance"]
        tot_cur += item["current_amount"]
        tot_30 += item["days_1_30"]
        tot_60 += item["days_31_60"]
        tot_90 += item["days_61_90"]
        tot_over += item["over_90"]
        items.append(item)

    return {
        "total": len(items),
        "grand_total": round(grand_total, 2),
        "total_current": round(tot_cur, 2),
        "total_days_1_30": round(tot_30, 2),
        "total_days_31_60": round(tot_60, 2),
        "total_days_61_90": round(tot_90, 2),
        "total_over_90": round(tot_over, 2),
        "items": items,
        "limit": limit,
        "offset": offset,
    }


# ─── 13. APR370C / APR380C: ใบอนุมัติการจ่ายเงิน (Approval Vouchers) ──────────────
@router.get("/reports/apr370c")
@router.get("/reports/apr380c")
def get_apr370c_report(
    company_code: Optional[str] = Query(None),
    branch_code: Optional[str] = Query(None),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=2000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    conditions = ["1=1", "COALESCE(TRIM(r.\"STSRT1\"), 'A') != 'I'"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if company_code and company_code != "ALL":
        conditions.append('TRIM(r."CMPRT1") = :company')
        params["company"] = company_code.strip()

    if branch_code and branch_code != "ALL":
        conditions.append('TRIM(r."BRNRT1") = :branch')
        params["branch"] = branch_code.strip()

    d_from = parse_date_to_as400(date_from)
    if d_from:
        conditions.append('r."RDTRT1" >= :date_from')
        params["date_from"] = d_from

    d_to = parse_date_to_as400(date_to)
    if d_to:
        conditions.append('r."RDTRT1" <= :date_to')
        params["date_to"] = d_to

    if search:
        s = f"%{search.strip()}%"
        conditions.append(
            '(TRIM(r."RDNRT1") ILIKE :s OR TRIM(r."VNORT1") ILIKE :s OR TRIM(v."TNMVM1") ILIKE :s)'
        )
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_tot = text(f"""
        SELECT COUNT(*) AS total_count, COALESCE(SUM(r."AMTRT1"), 0) AS total_amount
        FROM iszdta."BIKRT1" r
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(v."VNOVM1") = TRIM(r."VNORT1")
        WHERE {where_clause}
    """)
    tot_row = db.execute(sql_tot, params).mappings().fetchone()
    total_count = tot_row["total_count"] if tot_row else 0
    grand_amount = float(tot_row["total_amount"] if tot_row else 0)

    sql = text(f"""
        SELECT 
            COALESCE(r."STSRT1", 'A') AS status,
            r."CMPRT1" AS company_code,
            r."BRNRT1" AS branch_code,
            TRIM(r."RDCRT1") AS doc_code,
            TRIM(r."RDNRT1") AS voucher_no,
            r."RDTRT1" AS voucher_date,
            TRIM(r."VNORT1") AS vendor_code,
            COALESCE(TRIM(v."TNMVM1"), TRIM(r."VNORT1")) AS vendor_name,
            TRIM(r."DEPRT1") AS dept_code,
            COALESCE(r."AMTRT1", 0) AS voucher_amount
        FROM iszdta."BIKRT1" r
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(v."VNOVM1") = TRIM(r."VNORT1")
        WHERE {where_clause}
        ORDER BY r."RDTRT1" DESC, r."RDNRT1" DESC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    for r in rows:
        item = dict(r)
        item["voucher_date_formatted"] = format_as400_date(item["voucher_date"])
        item["voucher_amount"] = float(item["voucher_amount"])
        items.append(item)

    return {
        "total": total_count,
        "total_amount": round(grand_amount, 2),
        "items": items,
        "limit": limit,
        "offset": offset,
    }


# ─── 14. APR340C: รายละเอียดวิเคราะห์อายุเจ้าหนี้รายใบกำกับ (Detailed A/P Aging) ──
@router.get("/reports/apr340c")
def get_apr340c_report(
    company_code: Optional[str] = Query(None),
    branch_code: Optional[str] = Query(None),
    as_date: Optional[str] = Query(None),
    vendor_from: Optional[str] = Query(None),
    vendor_to: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=2000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    conditions = ['COALESCE(y."BALYM1", 0) != 0']
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if company_code and company_code != "ALL":
        conditions.append('TRIM(y."CMPYM1") = :company')
        params["company"] = company_code.strip()

    if branch_code and branch_code != "ALL":
        conditions.append('TRIM(y."BRNYM1") = :branch')
        params["branch"] = branch_code.strip()

    if vendor_from:
        conditions.append('TRIM(y."VNOYM1") >= :v_from')
        params["v_from"] = vendor_from.strip()

    if vendor_to:
        conditions.append('TRIM(y."VNOYM1") <= :v_to')
        params["v_to"] = vendor_to.strip()

    if search:
        s = f"%{search.strip()}%"
        conditions.append(
            '(TRIM(y."VNOYM1") ILIKE :s OR TRIM(v."TNMVM1") ILIKE :s OR TRIM(y."DNOYM1") ILIKE :s)'
        )
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            TRIM(y."VNOYM1") AS vendor_code,
            COALESCE(TRIM(v."TNMVM1"), TRIM(c."TNMCM1"), TRIM(y."VNOYM1")) AS vendor_name,
            TRIM(y."DCDYM1") AS doc_code,
            TRIM(y."DNOYM1") AS doc_no,
            y."IDTYM1" AS doc_date,
            y."DDTYM1" AS due_date,
            COALESCE(y."AMTYM1", 0) AS doc_amount,
            COALESCE(y."BALYM1", 0) AS balance_amount,
            CASE WHEN y."DDTYM1" >= 260101 THEN COALESCE(y."BALYM1", 0) ELSE 0 END AS current_amount,
            CASE WHEN y."DDTYM1" BETWEEN 251201 AND 251231 THEN COALESCE(y."BALYM1", 0) ELSE 0 END AS days_1_30,
            CASE WHEN y."DDTYM1" BETWEEN 251101 AND 251130 THEN COALESCE(y."BALYM1", 0) ELSE 0 END AS days_31_60,
            CASE WHEN y."DDTYM1" BETWEEN 251001 AND 251031 THEN COALESCE(y."BALYM1", 0) ELSE 0 END AS days_61_90,
            CASE WHEN y."DDTYM1" < 251001 THEN COALESCE(y."BALYM1", 0) ELSE 0 END AS over_90
        FROM iszdta."BIKYM1" y
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(v."VNOVM1") = TRIM(y."VNOYM1")
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(c."CNOCM1") = TRIM(y."VNOYM1")
        WHERE {where_clause}
        ORDER BY y."VNOYM1" ASC, y."DDTYM1" ASC, y."DNOYM1" ASC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    grand_total = 0.0
    tot_cur = 0.0
    tot_30 = 0.0
    tot_60 = 0.0
    tot_90 = 0.0
    tot_over = 0.0

    for r in rows:
        item = dict(r)
        item["doc_date_formatted"] = format_as400_date(item["doc_date"])
        item["due_date_formatted"] = format_as400_date(item["due_date"])
        item["doc_amount"] = float(item["doc_amount"])
        item["balance_amount"] = float(item["balance_amount"])
        item["current_amount"] = float(item["current_amount"])
        item["days_1_30"] = float(item["days_1_30"])
        item["days_31_60"] = float(item["days_31_60"])
        item["days_61_90"] = float(item["days_61_90"])
        item["over_90"] = float(item["over_90"])

        grand_total += item["balance_amount"]
        tot_cur += item["current_amount"]
        tot_30 += item["days_1_30"]
        tot_60 += item["days_31_60"]
        tot_90 += item["days_61_90"]
        tot_over += item["over_90"]
        items.append(item)

    return {
        "total": len(items),
        "grand_total": round(grand_total, 2),
        "total_current": round(tot_cur, 2),
        "total_days_1_30": round(tot_30, 2),
        "total_days_31_60": round(tot_60, 2),
        "total_days_61_90": round(tot_90, 2),
        "total_over_90": round(tot_over, 2),
        "items": items,
        "limit": limit,
        "offset": offset,
    }


# ─── 15. APR350C: รายละเอียดความเคลื่อนไหวเจ้าหนี้ (A/P Statement By Vendor) ───────
@router.get("/reports/apr350c")
def get_apr350c_report(
    company_code: Optional[str] = Query(None),
    branch_code: Optional[str] = Query(None),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    vendor_from: Optional[str] = Query(None),
    vendor_to: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=2000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    conditions = ["1=1", "COALESCE(TRIM(y.\"STSYM1\"), 'A') != 'I'"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if company_code and company_code != "ALL":
        conditions.append('TRIM(y."CMPYM1") = :company')
        params["company"] = company_code.strip()

    if branch_code and branch_code != "ALL":
        conditions.append('TRIM(y."BRNYM1") = :branch')
        params["branch"] = branch_code.strip()

    d_from = parse_date_to_as400(date_from)
    if d_from:
        conditions.append('y."IDTYM1" >= :date_from')
        params["date_from"] = d_from

    d_to = parse_date_to_as400(date_to)
    if d_to:
        conditions.append('y."IDTYM1" <= :date_to')
        params["date_to"] = d_to

    if vendor_from:
        conditions.append('TRIM(y."VNOYM1") >= :v_from')
        params["v_from"] = vendor_from.strip()

    if vendor_to:
        conditions.append('TRIM(y."VNOYM1") <= :v_to')
        params["v_to"] = vendor_to.strip()

    if search:
        s = f"%{search.strip()}%"
        conditions.append(
            '(TRIM(y."VNOYM1") ILIKE :s OR TRIM(v."TNMVM1") ILIKE :s OR TRIM(y."DNOYM1") ILIKE :s)'
        )
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            TRIM(y."VNOYM1") AS vendor_code,
            COALESCE(TRIM(v."TNMVM1"), TRIM(c."TNMCM1"), TRIM(y."VNOYM1")) AS vendor_name,
            'INV' AS trans_type,
            TRIM(y."DCDYM1") AS doc_code,
            TRIM(y."DNOYM1") AS doc_no,
            y."IDTYM1" AS doc_date,
            y."DDTYM1" AS due_date,
            COALESCE(y."POYM1", 0) AS po_no,
            COALESCE(y."AMTYM1", 0) AS debit_amount,
            0.0 AS credit_amount,
            COALESCE(y."BALYM1", 0) AS balance_amount,
            TRIM(y."DEPYM1") AS dept_code
        FROM iszdta."BIKYM1" y
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(v."VNOVM1") = TRIM(y."VNOYM1")
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(c."CNOCM1") = TRIM(y."VNOYM1")
        WHERE {where_clause}
        ORDER BY y."VNOYM1" ASC, y."IDTYM1" DESC, y."DNOYM1" DESC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    tot_debit = 0.0
    tot_credit = 0.0
    tot_balance = 0.0

    for r in rows:
        item = dict(r)
        item["doc_date_formatted"] = format_as400_date(item["doc_date"])
        item["due_date_formatted"] = format_as400_date(item["due_date"])
        item["debit_amount"] = float(item["debit_amount"])
        item["credit_amount"] = float(item["credit_amount"])
        item["balance_amount"] = float(item["balance_amount"])

        tot_debit += item["debit_amount"]
        tot_credit += item["credit_amount"]
        tot_balance += item["balance_amount"]
        items.append(item)

    return {
        "total": len(items),
        "total_debit": round(tot_debit, 2),
        "total_credit": round(tot_credit, 2),
        "total_balance": round(tot_balance, 2),
        "items": items,
        "limit": limit,
        "offset": offset,
    }


# ─── 16. APR360C: สรุปความเคลื่อนไหวเจ้าหนี้ (A/P Summary Control Sheet) ─────────
@router.get("/reports/apr360c")
def get_apr360c_report(
    vendor_from: Optional[str] = Query(None),
    vendor_to: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=2000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    conditions = ["(COALESCE(y.\"BFIYM3\", 0) != 0 OR COALESCE(y.\"MINYM3\", 0) != 0 OR COALESCE(y.\"MPYYM3\", 0) != 0 OR COALESCE(y.\"PDCYM3\", 0) != 0)"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if vendor_from:
        conditions.append('TRIM(y."VNOYM3") >= :v_from')
        params["v_from"] = vendor_from.strip()

    if vendor_to:
        conditions.append('TRIM(y."VNOYM3") <= :v_to')
        params["v_to"] = vendor_to.strip()

    if search:
        s = f"%{search.strip()}%"
        conditions.append('(TRIM(y."VNOYM3") ILIKE :s OR TRIM(v."TNMVM1") ILIKE :s)')
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql = text(f"""
        SELECT 
            TRIM(y."VNOYM3") AS vendor_code,
            COALESCE(TRIM(v."TNMVM1"), TRIM(c."TNMCM1"), TRIM(y."VNOYM3")) AS vendor_name,
            TRIM(y."ACCYM3") AS account_type,
            COALESCE(y."BFIYM3", 0) AS bf_invoice,
            COALESCE(y."MINYM3", 0) AS mtd_invoice,
            COALESCE(y."MPYYM3", 0) AS mtd_payment,
            COALESCE(y."MDNYM3", 0) AS mtd_debit_note,
            COALESCE(y."MCNYM3", 0) AS mtd_credit_note,
            COALESCE(y."MCHYM3", 0) AS mtd_cash_pay,
            COALESCE(y."PDCYM3", 0) AS pdc_balance,
            COALESCE(y."UNCYM3", 0) AS unclear_balance,
            COALESCE(y."CQRYM3", 0) AS cheque_ret_balance,
            COALESCE(y."ACNYM3", 0) AS advance_cn,
            COALESCE(y."APYYM3", 0) AS advance_pay,
            (COALESCE(y."BFIYM3", 0) + COALESCE(y."MINYM3", 0) - COALESCE(y."MPYYM3", 0) + 
             COALESCE(y."MDNYM3", 0) - COALESCE(y."MCNYM3", 0) - COALESCE(y."MCHYM3", 0) + 
             COALESCE(y."PDCYM3", 0) + COALESCE(y."UNCYM3", 0) + COALESCE(y."CQRYM3", 0) - 
             COALESCE(y."ACNYM3", 0) - COALESCE(y."APYYM3", 0)) AS net_balance
        FROM iszdta."BIKYM3" y
        LEFT JOIN iszdta."BIKVM1" v ON TRIM(v."VNOVM1") = TRIM(y."VNOYM3")
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(c."CNOCM1") = TRIM(y."VNOYM3")
        WHERE {where_clause}
        ORDER BY y."VNOYM3" ASC, y."ACCYM3" ASC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    tot_bf = 0.0
    tot_inv = 0.0
    tot_pay = 0.0
    tot_pdc = 0.0
    tot_net = 0.0

    for r in rows:
        item = dict(r)
        item["bf_invoice"] = float(item["bf_invoice"])
        item["mtd_invoice"] = float(item["mtd_invoice"])
        item["mtd_payment"] = float(item["mtd_payment"])
        item["mtd_debit_note"] = float(item["mtd_debit_note"])
        item["mtd_credit_note"] = float(item["mtd_credit_note"])
        item["mtd_cash_pay"] = float(item["mtd_cash_pay"])
        item["pdc_balance"] = float(item["pdc_balance"])
        item["unclear_balance"] = float(item["unclear_balance"])
        item["cheque_ret_balance"] = float(item["cheque_ret_balance"])
        item["advance_cn"] = float(item["advance_cn"])
        item["advance_pay"] = float(item["advance_pay"])
        item["net_balance"] = float(item["net_balance"])

        tot_bf += item["bf_invoice"]
        tot_inv += item["mtd_invoice"]
        tot_pay += item["mtd_payment"]
        tot_pdc += item["pdc_balance"]
        tot_net += item["net_balance"]
        items.append(item)

    return {
        "total": len(items),
        "total_bf": round(tot_bf, 2),
        "total_invoice": round(tot_inv, 2),
        "total_payment": round(tot_pay, 2),
        "total_pdc": round(tot_pdc, 2),
        "total_net": round(tot_net, 2),
        "items": items,
        "limit": limit,
        "offset": offset,
    }

