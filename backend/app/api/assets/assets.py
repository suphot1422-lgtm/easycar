"""
Fixed Assets (Assets) API Router
Blueprint: AS/400 Library ISZLIB/GLSRC
  - GLM190C: Record Initial / Outstanding Accumulated Depreciation (BIKAS1 / BIKAS2)
  - GLM310C: Asset Transfer Between Branches
  - GLM320C: Asset Write-Off / Damage
  - GLM330C: Asset Disposal / Sale
  - GLM340C: Asset Donation
  - GLR530C: Fixed Asset Register Report (ทะเบียนทรัพย์สิน)
  - GLR520C: Summary of Accumulated Depreciation Report (สรุปค่าเสื่อมสะสม)
  - GLR510C: Detail Depreciation Schedule Report (รายละเอียดค่าเสื่อมสะสม 12 งวด)
  - GLR540C: Asset Movement Analysis Report (ประเภทเคลื่อนไหวทรัพย์สิน)
  - GLR560C: Gain/Loss on Asset Sale Report (ผลกำไร/ขาดทุน การขายทรัพย์สิน)
  - GLP610C: Monthly Asset Depreciation Posting to General Ledger
Database: PostgreSQL schema iszdta (BIKAS1, BIKAS2, BIKAS9, GSKAC1, GSKORG, BIKCDE)
"""
from datetime import datetime
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.database import get_db
from app.api.assets.assets_common import (
    RCD_PURCHASE_BF,
    RCD_SALE,
    RCD_WRITE_OFF,
    RCD_TRANSFER,
    RCD_DONATION,
    load_company_names,
    load_branch_names,
    load_department_names,
    load_asset_group_names,
    load_doc_type_names,
    make_asset_code,
    parse_asset_code,
    format_as400_date,
    parse_date_to_as400,
)

router = APIRouter()




# ─── Pydantic Request Models ──────────────────────────────────────────────────
class AssetDepreciationEntryRequest(BaseModel):
    company_code: str = "99"
    branch_code: str = "00"
    dept_code: str = "03"
    group_code: str = "23"
    type_code: str = "RBAA"
    serial_no: int = 1
    accumulated_depreciation: float
    memo: Optional[str] = ""
    status: Optional[str] = "A"


class GLM190EntryRequest(BaseModel):
    company_code: str = "99"
    branch_code: str = "00"
    doc_no: Optional[str] = ""
    doc_date: str = "26/09/26"
    status: str = "A"
    branch: str = "00"
    dept_code: str = "03"
    account_code: str = "2500000"
    group_code: str = "25"
    type_code: str = "RYAD"
    serial_no: int = 1
    serial_name: Optional[str] = ""
    dep_type: str = "101"
    vendor_no: Optional[str] = ""
    start_date: str = "26/09/26"
    years: int = 5
    end_date: Optional[str] = ""
    cost: float = 0.0
    salvage_value: float = 1.0
    acc_dep: float = 0.0
    acc_dep_date: Optional[str] = ""
    desc1: Optional[str] = ""
    desc2: Optional[str] = ""


class AssetTransferRequest(BaseModel):
    company_code: str = "99"
    asset_code: str
    from_branch: str
    to_branch: str
    from_dept: str
    to_dept: str
    transfer_date: str = "26/09/26"
    remark: Optional[str] = ""


class AssetWriteOffRequest(BaseModel):
    company_code: str = "99"
    asset_code: str
    write_off_date: str = "26/09/26"
    reason: str = "เสียหายไม่สามารถใช้งานได้"
    approved_by: Optional[str] = "ADMIN"


class AssetSaleRequest(BaseModel):
    company_code: str = "99"
    asset_code: str
    sale_date: str = "26/09/26"
    sale_price: float
    customer_code: Optional[str] = ""
    invoice_no: Optional[str] = ""


class AssetDonationRequest(BaseModel):
    company_code: str = "99"
    asset_code: str
    donation_date: str = "26/09/26"
    donee_name: str
    tax_benefit: Optional[str] = ""
    remark: Optional[str] = ""


# ─── 0. KPIs Summary ──────────────────────────────────────────────────────────
@router.get("/kpis")
def get_assets_kpis(company_code: str = "99", db: Session = Depends(get_db)):
    """
    Get live Fixed Assets summary statistics from BIKAS1
    """
    sql = text("""
        SELECT 
            COUNT(*) AS total_count,
            COALESCE(SUM("CSTAS1"), 0) AS total_cost,
            COALESCE(SUM("ADPAS1"), 0) AS total_prior_dep,
            COALESCE(SUM("TATAS1"), 0) AS total_current_dep,
            COALESCE(SUM(COALESCE("ADPAS1", 0) + COALESCE("TATAS1", 0)), 0) AS total_acc_dep,
            COALESCE(SUM("SALAS1"), 0) AS total_salvage
        FROM iszdta."BIKAS1"
        WHERE "CMPAS1" = :cmp
    """)
    row = db.execute(sql, {"cmp": company_code}).mappings().fetchone()
    cost = float(row["total_cost"] if row else 0)
    prior_dep = float(row["total_prior_dep"] if row else 0)
    current_dep = float(row["total_current_dep"] if row else 0)
    acc_dep = float(row["total_acc_dep"] if row else 0)
    salvage = float(row["total_salvage"] if row else 0)
    net_book_value = cost - acc_dep

    company_names = load_company_names(db)
    group_names = load_asset_group_names(db)

    # Group statistics
    g_sql = text("""
        SELECT 
            "ASBAS1" AS grp,
            COUNT(*) AS cnt,
            COALESCE(SUM("CSTAS1"), 0) AS cost,
            COALESCE(SUM(COALESCE("ADPAS1", 0) + COALESCE("TATAS1", 0)), 0) AS dep
        FROM iszdta."BIKAS1"
        WHERE "CMPAS1" = :cmp
        GROUP BY "ASBAS1"
        ORDER BY "ASBAS1"
    """)
    g_rows = db.execute(g_sql, {"cmp": company_code}).mappings().fetchall()
    groups = []
    for g in g_rows:
        grp_code = str(g["grp"] or "").strip()
        c = float(g["cost"] or 0)
        d = float(g["dep"] or 0)
        groups.append({
            "group_code": grp_code,
            "group_name": group_names.get(grp_code, f"หมวดทรัพย์สิน {grp_code}"),
            "count": int(g["cnt"]),
            "cost": round(c, 2),
            "accumulated_depreciation": round(d, 2),
            "net_book_value": round(c - d, 2),
        })

    return {
        "company_code": company_code,
        "company_name": company_names.get(company_code, f"บริษัท {company_code}"),
        "total_assets": int(row["total_count"] if row else 0),
        "total_cost": round(cost, 2),
        "total_prior_depreciation": round(prior_dep, 2),
        "total_current_depreciation": round(current_dep, 2),
        "total_accumulated_depreciation": round(acc_dep, 2),
        "total_net_book_value": round(net_book_value, 2),
        "total_salvage": round(salvage, 2),
        "groups": groups,
    }


# ─── 1. Fixed Asset Items List (Master Register) ──────────────────────────────
@router.get("/items")
def get_asset_items(
    company_code: str = "99",
    group_code: Optional[str] = None,
    branch_code: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = 1000,
    db: Session = Depends(get_db)
):
    """
    Get list of Fixed Assets from BIKAS1 with dynamic Thai name from PD1AS1
    """
    where_clauses = ['a1."CMPAS1" = :cmp']
    params: Dict[str, Any] = {"cmp": company_code, "limit": limit}

    if group_code:
        where_clauses.append('a1."ASBAS1" = :grp')
        params["grp"] = group_code

    if branch_code:
        where_clauses.append('a1."BRNAS1" = :brn')
        params["brn"] = branch_code

    if search:
        s = f"%{search.strip().lower()}%"
        where_clauses.append(
            '(LOWER(a1."PD1AS1") LIKE :s OR LOWER(a1."ASTAS1") LIKE :s OR LOWER(a1."BARAS1") LIKE :s)'
        )
        params["s"] = s

    where_sql = " AND ".join(where_clauses)

    sql = text(f"""
        SELECT 
            a1."CMPAS1" AS company_code,
            a1."BRNAS1" AS branch_code,
            a1."DEPAS1" AS dept_code,
            a1."ASBAS1" AS group_code,
            a1."ASTAS1" AS type_code,
            a1."SERAS1" AS serial_no,
            COALESCE(NULLIF(TRIM(a1."PD1AS1"), ''), NULLIF(TRIM(a2."TNMAS2"), ''), a1."ASTAS1") AS asset_name,
            COALESCE(a1."CSTAS1", 0) AS cost,
            COALESCE(a1."ADPAS1", 0) AS prior_dep,
            COALESCE(a1."TATAS1", 0) AS current_year_dep,
            (COALESCE(a1."ADPAS1", 0) + COALESCE(a1."TATAS1", 0)) AS acc_dep,
            (COALESCE(a1."CSTAS1", 0) - (COALESCE(a1."ADPAS1", 0) + COALESCE(a1."TATAS1", 0))) AS net_book_value,
            COALESCE(a1."SALAS1", 0) AS salvage_value,
            a1."ADTAS1" AS acc_dep_date,
            a1."STDAS1" AS start_date,
            a1."ENDAS1" AS end_date,
            a1."BARAS1" AS barcode,
            a1."VNOAS1" AS vendor_no,
            COALESCE(NULLIF(TRIM(a1."STSAS1"), ''), 'A') AS status
        FROM iszdta."BIKAS1" a1
        LEFT JOIN LATERAL (
            SELECT "TNMAS2"
            FROM iszdta."BIKAS2" a2
            WHERE a2."CMPAS2" = a1."CMPAS1"
              AND a2."ASBAS2" = a1."ASBAS1"
              AND a2."ASTAS2" = a1."ASTAS1"
              AND a2."SERAS2" = a1."SERAS1"
            ORDER BY a2."RDVAS2" DESC
            LIMIT 1
        ) a2 ON TRUE
        WHERE {where_sql}
        ORDER BY a1."ASBAS1" ASC, a1."ASTAS1" ASC, a1."SERAS1" ASC
        LIMIT :limit
    """)
    rows = db.execute(sql, params).mappings().fetchall()
    company_names = load_company_names(db)
    branch_names = load_branch_names(db, company_code)
    dept_names = load_department_names(db, company_code)
    group_names = load_asset_group_names(db)

    items = []
    for r in rows:
        grp = str(r["group_code"] or "").strip()
        typ = str(r["type_code"] or "").strip()
        ser = int(r["serial_no"] or 0)
        code = make_asset_code(grp, typ, ser)
        brn = str(r["branch_code"] or "").strip()
        dept = str(r["dept_code"] or "").strip()

        items.append({
            "asset_code": code,
            "company_code": str(r["company_code"] or "").strip(),
            "company_name": company_names.get(str(r["company_code"] or "").strip(), ""),
            "branch_code": brn,
            "branch_name": branch_names.get(brn, f"สาขา {brn}"),
            "dept_code": dept,
            "dept_name": dept_names.get(dept, f"แผนก {dept}"),
            "group_code": grp,
            "group_name": group_names.get(grp, f"หมวด {grp}"),
            "type_code": typ,
            "serial_no": ser,
            "asset_name": str(r["asset_name"] or code).strip(),
            "cost": float(r["cost"] or 0),
            "prior_depreciation": float(r["prior_dep"] or 0),
            "current_year_depreciation": float(r["current_year_dep"] or 0),
            "accumulated_depreciation": float(r["acc_dep"] or 0),
            "net_book_value": float(r["net_book_value"] or 0),
            "salvage_value": float(r["salvage_value"] or 0),
            "acc_dep_date": format_as400_date(r["acc_dep_date"]),
            "start_date": format_as400_date(r["start_date"]),
            "end_date": format_as400_date(r["end_date"]),
            "raw_start_date": int(r["start_date"] or 0),
            "raw_end_date": int(r["end_date"] or 0),
            "barcode": str(r["barcode"] or "").strip(),
            "vendor_no": str(r["vendor_no"] or "").strip(),
            "status": str(r["status"] or "A").strip(),
        })

    return {
        "company_code": company_code,
        "company_name": company_names.get(company_code, f"บริษัท {company_code}"),
        "total": len(items),
        "items": items,
    }


# ─── Master Lookups for Prompt Dialogs (F4 SFLDEP, SFLACC, SFLAST, SFLVNO) ─────
@router.get("/lookups")
def get_asset_lookups(company_code: str = "99", db: Session = Depends(get_db)):
    """
    Lookups for departments (GSKORG), accounts (GSKAC1), vendors (BIKVM1), asset subcodes (BIKCDE)
    """
    # 1. Departments from GSKORG
    deps_sql = text("""
        SELECT DISTINCT 
            TRIM("DEPORG") AS code,
            TRIM("TNMORG") AS name
        FROM iszdta."GSKORG"
        WHERE "CMPORG" = :cmp AND "DEPORG" IS NOT NULL AND TRIM("DEPORG") != ''
        ORDER BY code
    """)
    deps = [dict(r) for r in db.execute(deps_sql, {"cmp": company_code}).mappings().fetchall()]

    # 2. Accounts from GSKAC1 (Non-current / Fixed Asset Accounts)
    accs_sql = text("""
        SELECT 
            TRIM(CONCAT("AGPAC1", COALESCE("ASGAC1", ''), COALESCE("ATPAC1", ''), COALESCE("ARNAC1", ''))) AS code,
            TRIM("TNMAC1") AS name
        FROM iszdta."GSKAC1"
        WHERE "CMPAC1" = :cmp
          AND "AGPAC1" = '2'
          AND "TNMAC1" IS NOT NULL AND TRIM("TNMAC1") != ''
        ORDER BY code
    """)
    accounts = [dict(r) for r in db.execute(accs_sql, {"cmp": company_code}).mappings().fetchall()]

    # 3. Vendors from BIKVM1
    vends_sql = text("""
        SELECT 
            TRIM("VNOVM1") AS code,
            TRIM("TNMVM1") AS name
        FROM iszdta."BIKVM1"
        WHERE "VNOVM1" IS NOT NULL AND TRIM("VNOVM1") != ''
        ORDER BY code
        LIMIT 300
    """)
    vendors = [dict(r) for r in db.execute(vends_sql).mappings().fetchall()]

    # 4. Asset Categories & Sub-codes from BIKCDE
    types_sql = text("""
        SELECT 
            TRIM("CIDCDE") AS group_code,
            TRIM("CNOCDE") AS type_code,
            TRIM("TNMCDE") AS name,
            COALESCE("VA1CDE", 0) AS next_serial
        FROM iszdta."BIKCDE"
        WHERE "CIDCDE" IN ('21', '22', '23', '24', '25', '26', '32')
          AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
        ORDER BY group_code, type_code
    """)
    asset_types = [dict(r) for r in db.execute(types_sql).mappings().fetchall()]

    now = datetime.now()
    next_doc_no = f"66{str(now.month).zfill(2)}{str(now.day).zfill(2)}"
    company_names = load_company_names(db)
    branch_names = load_branch_names(db, company_code)
    group_names = load_asset_group_names(db)

    return {
        "company_code": company_code,
        "companies": [{"code": k, "name": v} for k, v in company_names.items()],
        "branches": [{"code": k, "name": v} for k, v in branch_names.items() if k != "99"],
        "asset_groups": [{"code": k, "name": v} for k, v in group_names.items()],
        "departments": deps,
        "accounts": accounts,
        "vendors": vendors,
        "asset_types": asset_types,
        "next_doc_no": next_doc_no,
    }


# ─── 2. GLM190C: Get Balance Forward Records (Code 603) ───────────────────────
@router.get("/glm190/records")
def get_glm190_records(
    company_code: str = "99",
    group_code: Optional[str] = None,
    search: Optional[str] = None,
    page: int = 1,
    limit: int = 10,
    db: Session = Depends(get_db)
):
    """
    Get Balance Forward Fixed Asset Records (AS/400 GLM190: RCDAS1 = '603')
    """
    where_clauses = ['a1."CMPAS1" = :cmp', 'a1."RCDAS1" = \'603\'']
    params: Dict[str, Any] = {"cmp": company_code}

    if group_code:
        where_clauses.append('a1."ASBAS1" = :grp')
        params["grp"] = group_code

    if search:
        s = f"%{search.strip().lower()}%"
        where_clauses.append(
            '(LOWER(a1."PD1AS1") LIKE :s OR LOWER(a1."ASTAS1") LIKE :s OR LOWER(a1."RNOAS1") LIKE :s OR LOWER(a1."BARAS1") LIKE :s)'
        )
        params["s"] = s

    where_sql = " AND ".join(where_clauses)

    count_sql = text(f'SELECT COUNT(*) FROM iszdta."BIKAS1" a1 WHERE {where_sql}')
    total_count = db.execute(count_sql, params).scalar() or 0

    offset = (page - 1) * limit
    params["limit"] = limit
    params["offset"] = offset

    sql = text(f"""
        SELECT 
            a1."CMPAS1" AS company_code,
            a1."BRNAS1" AS branch_code,
            a1."DEPAS1" AS dept_code,
            TRIM(d."TNMORG") AS dept_name,
            TRIM(a1."RNOAS1") AS doc_no,
            a1."RDVAS1" AS doc_date,
            a1."ASBAS1" AS group_code,
            a1."ASTAS1" AS type_code,
            a1."SERAS1" AS serial_no,
            CONCAT(a1."ASBAS1", '-', a1."ASTAS1", '-', LPAD(CAST(a1."SERAS1" AS VARCHAR), 4, '0')) AS asset_code,
            COALESCE(NULLIF(TRIM(a1."PD1AS1"), ''), a1."ASTAS1") AS asset_name,
            COALESCE(a1."CSTAS1", 0) AS cost,
            COALESCE(a1."ADPAS1", 0) AS prior_dep,
            COALESCE(a1."TATAS1", 0) AS current_year_dep,
            (COALESCE(a1."ADPAS1", 0) + COALESCE(a1."TATAS1", 0)) AS acc_dep,
            (COALESCE(a1."CSTAS1", 0) - (COALESCE(a1."ADPAS1", 0) + COALESCE(a1."TATAS1", 0))) AS net_book_value,
            COALESCE(a1."SALAS1", 0) AS salvage_value,
            a1."ADTAS1" AS acc_dep_date,
            a1."STDAS1" AS start_date,
            a1."ENDAS1" AS end_date,
            a1."YARAS1" AS years,
            a1."TYPAS1" AS dep_type,
            TRIM(a1."VNOAS1") AS vendor_no,
            TRIM(v."TNMVM1") AS vendor_name,
            TRIM(a1."BARAS1") AS barcode,
            TRIM(a1."PD1AS1") AS desc1,
            TRIM(a1."PD2AS1") AS desc2,
            COALESCE(NULLIF(TRIM(a1."STSAS1"), ''), 'A') AS status
        FROM iszdta."BIKAS1" a1
        LEFT JOIN iszdta."GSKORG" d
            ON d."CMPORG" = a1."CMPAS1" AND d."DEPORG" = a1."DEPAS1"
        LEFT JOIN iszdta."BIKVM1" v
            ON v."VNOVM1" = a1."VNOAS1"
        WHERE {where_sql}
        ORDER BY (CASE WHEN TRIM(a1."ASBAS1") ~ '^[0-9]' THEN 2 ELSE 1 END), TRIM(a1."ASBAS1") ASC, (CASE WHEN TRIM(a1."ASTAS1") ~ '^[0-9]' THEN 2 ELSE 1 END), TRIM(a1."ASTAS1") ASC, a1."SERAS1" ASC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(sql, params).mappings().fetchall()
    company_names = load_company_names(db)
    group_names = load_asset_group_names(db)

    items = []
    for r in rows:
        grp = str(r["group_code"] or "").strip()
        typ = str(r["type_code"] or "").strip()
        ser = int(r["serial_no"] or 0)
        code = f"{grp}-{typ}-{ser:04d}"
        cost_val = float(r["cost"] or 0)
        prior_val = float(r["prior_dep"] or 0)
        cur_val = float(r["current_year_dep"] or 0)
        acc_dep_val = prior_val + cur_val
        nbv_val = cost_val - acc_dep_val

        items.append({
            "asset_code": code,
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
            "cost": cost_val,
            "prior_dep": prior_val,
            "current_year_dep": cur_val,
            "acc_dep": acc_dep_val,
            "acc_dep_date": format_as400_date(r["acc_dep_date"]),
            "net_book_value": nbv_val,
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

    return {
        "company_code": company_code,
        "company_name": company_names.get(company_code, f"บริษัท {company_code}"),
        "total": total_count,
        "page": page,
        "limit": limit,
        "items": items,
    }


# ─── 3. GLM190C: Save/Update Balance Forward Asset (BIKAS1 & BIKAS2) ───────────
@router.post("/glm190/save")
def save_glm190_entry(req: GLM190EntryRequest, db: Session = Depends(get_db)):
    """
    Save or Update Balance Forward Fixed Asset into BIKAS1 and BIKAS2 per AS/400 GLM190.src
    """
    doc_date_num = parse_date_to_as400(req.doc_date)
    start_date_num = parse_date_to_as400(req.start_date)

    if req.end_date:
        end_date_num = parse_date_to_as400(req.end_date)
    else:
        sy = start_date_num // 10000
        smd = start_date_num % 10000
        end_date_num = (sy + req.years) * 10000 + smd

    acc_dep_date_num = parse_date_to_as400(req.acc_dep_date) if req.acc_dep_date else start_date_num

    doc_no = (req.doc_no or "").strip()
    if not doc_no or doc_no.upper() == "NEW":
        doc_no = f"66{str(doc_date_num)[2:]}"

    # Generate Barcode per AS/400 format: BTYP$ + BDEP$ + BMAT$ + '-' + BSER$ + '-' + BMON$
    btyp = (req.group_code[:2] + req.type_code[:2]).ljust(4)[:4]
    bdep = req.dept_code.zfill(2)[:2]
    bmat = req.type_code[2:4] if len(req.type_code) >= 4 else "AA"
    bser = f"{req.serial_no:04d}"
    bmon = f"{str(doc_date_num)[2:4]}{str(doc_date_num)[:2]}"  # MMYY
    barcode = f"{btyp}{bdep}{bmat}-{bser}-{bmon}".ljust(20)

    # 1. Update/Insert BIKAS2 (code 603)
    check_as2 = text("""
        SELECT COUNT(*) FROM iszdta."BIKAS2"
        WHERE "CMPAS2" = :cmp AND "BRNAS2" = :brn AND "RCDAS2" = '603' AND "RNOAS2" = :doc_no AND "RSQAS2" = 1
    """)
    as2_exists = (db.execute(check_as2, {"cmp": req.company_code, "brn": req.branch_code, "doc_no": doc_no}).scalar() or 0) > 0

    if as2_exists:
        upd_as2 = text("""
            UPDATE iszdta."BIKAS2"
            SET "DEPAS2" = :dep,
                "RDVAS2" = :doc_date,
                "VNOAS2" = :vno,
                "ASBAS2" = :grp,
                "ASTAS2" = :typ,
                "SERAS2" = :ser,
                "BARAS2" = :bar,
                "STDAS2" = :std,
                "ENDAS2" = :end,
                "YARAS2" = :yrs,
                "TYPAS2" = :tde,
                "CSTAS2" = :cst,
                "ADPAS2" = :adp,
                "ADTAS2" = :adt,
                "SALAS2" = :sal,
                "PD1AS2" = :pd1,
                "PD2AS2" = :pd2,
                "STSAS2" = :sts
            WHERE "CMPAS2" = :cmp AND "BRNAS2" = :brn AND "RCDAS2" = '603' AND "RNOAS2" = :doc_no AND "RSQAS2" = 1
        """)
        db.execute(upd_as2, {
            "cmp": req.company_code, "brn": req.branch_code, "doc_no": doc_no,
            "dep": req.dept_code, "doc_date": doc_date_num, "vno": req.vendor_no,
            "grp": req.group_code, "typ": req.type_code, "ser": req.serial_no,
            "bar": barcode, "std": start_date_num, "end": end_date_num,
            "yrs": req.years, "tde": req.dep_type, "cst": req.cost,
            "adp": req.acc_dep, "adt": acc_dep_date_num, "sal": req.salvage_value,
            "pd1": req.desc1 or req.serial_name, "pd2": req.desc2, "sts": req.status,
        })
    else:
        ins_as2 = text("""
            INSERT INTO iszdta."BIKAS2" (
                "CMPAS2", "BRNAS2", "DEPAS2", "RCDAS2", "RNOAS2", "RSQAS2", "RDVAS2",
                "VNOAS2", "ASBAS2", "ASTAS2", "SERAS2", "BARAS2", "STDAS2", "ENDAS2",
                "YARAS2", "TYPAS2", "CSTAS2", "ADPAS2", "ADTAS2", "SALAS2",
                "PD1AS2", "PD2AS2", "STSAS2", "AMPAS2", "TNMAS2"
            ) VALUES (
                :cmp, :brn, :dep, '603', :doc_no, 1, :doc_date,
                :vno, :grp, :typ, :ser, :bar, :std, :end,
                :yrs, :tde, :cst, :adp, :adt, :sal,
                :pd1, :pd2, :sts, 'RC', :tnm
            )
        """)
        db.execute(ins_as2, {
            "cmp": req.company_code, "brn": req.branch_code, "dep": req.dept_code,
            "doc_no": doc_no, "doc_date": doc_date_num, "vno": req.vendor_no,
            "grp": req.group_code, "typ": req.type_code, "ser": req.serial_no,
            "bar": barcode, "std": start_date_num, "end": end_date_num,
            "yrs": req.years, "tde": req.dep_type, "cst": req.cost,
            "adp": req.acc_dep, "adt": acc_dep_date_num, "sal": req.salvage_value,
            "pd1": req.desc1 or req.serial_name, "pd2": req.desc2, "sts": req.status,
            "tnm": req.serial_name or req.desc1 or "",
        })

    # 2. Update/Insert BIKAS1
    check_as1 = text("""
        SELECT COUNT(*) FROM iszdta."BIKAS1"
        WHERE "CMPAS1" = :cmp AND "BRNAS1" = :brn AND "ASBAS1" = :grp AND "ASTAS1" = :typ AND "SERAS1" = :ser
    """)
    as1_exists = (db.execute(check_as1, {
        "cmp": req.company_code, "brn": req.branch_code, "grp": req.group_code, "typ": req.type_code, "ser": req.serial_no
    }).scalar() or 0) > 0

    if as1_exists:
        upd_as1 = text("""
            UPDATE iszdta."BIKAS1"
            SET "DEPAS1" = :dep,
                "STDAS1" = :std,
                "ENDAS1" = :end,
                "YARAS1" = :yrs,
                "TYPAS1" = :tde,
                "CSTAS1" = :cst,
                "ADPAS1" = :adp,
                "ADTAS1" = :adt,
                "SALAS1" = :sal,
                "PD1AS1" = :pd1,
                "PD2AS1" = :pd2,
                "RCDAS1" = '603',
                "RNOAS1" = :doc_no,
                "RDVAS1" = :doc_date,
                "VNOAS1" = :vno,
                "BARAS1" = :bar,
                "STSAS1" = :sts
            WHERE "CMPAS1" = :cmp AND "BRNAS1" = :brn AND "ASBAS1" = :grp AND "ASTAS1" = :typ AND "SERAS1" = :ser
        """)
        db.execute(upd_as1, {
            "cmp": req.company_code, "brn": req.branch_code, "grp": req.group_code, "typ": req.type_code, "ser": req.serial_no,
            "dep": req.dept_code, "std": start_date_num, "end": end_date_num, "yrs": req.years,
            "tde": req.dep_type, "cst": req.cost, "adp": req.acc_dep, "adt": acc_dep_date_num,
            "sal": req.salvage_value, "pd1": req.desc1 or req.serial_name, "pd2": req.desc2,
            "doc_no": doc_no, "doc_date": doc_date_num, "vno": req.vendor_no, "bar": barcode, "sts": req.status,
        })
    else:
        ins_as1 = text("""
            INSERT INTO iszdta."BIKAS1" (
                "CMPAS1", "BRNAS1", "DEPAS1", "ASBAS1", "ASTAS1", "SERAS1",
                "STDAS1", "ENDAS1", "YARAS1", "TYPAS1", "CSTAS1", "ADPAS1", "ADTAS1",
                "SALAS1", "PD1AS1", "PD2AS1", "RCDAS1", "RNOAS1", "RSQAS1", "RDVAS1",
                "VNOAS1", "BARAS1", "STSAS1"
            ) VALUES (
                :cmp, :brn, :dep, :grp, :typ, :ser,
                :std, :end, :yrs, :tde, :cst, :adp, :adt,
                :sal, :pd1, :pd2, '603', :doc_no, 1, :doc_date,
                :vno, :bar, :sts
            )
        """)
        db.execute(ins_as1, {
            "cmp": req.company_code, "brn": req.branch_code, "dep": req.dept_code,
            "grp": req.group_code, "typ": req.type_code, "ser": req.serial_no,
            "std": start_date_num, "end": end_date_num, "yrs": req.years, "tde": req.dep_type,
            "cst": req.cost, "adp": req.acc_dep, "adt": acc_dep_date_num, "sal": req.salvage_value,
            "pd1": req.desc1 or req.serial_name, "pd2": req.desc2, "doc_no": doc_no,
            "doc_date": doc_date_num, "vno": req.vendor_no, "bar": barcode, "sts": req.status,
        })

    # 3. Update BIKCDE serial counter if greater
    upd_cde = text("""
        UPDATE iszdta."BIKCDE"
        SET "VA1CDE" = :ser
        WHERE "CIDCDE" = :grp AND "CNOCDE" = :typ AND COALESCE("VA1CDE", 0) < :ser
    """)
    db.execute(upd_cde, {"grp": req.group_code, "typ": req.type_code.ljust(5)[:5], "ser": req.serial_no})

    db.commit()

    asset_code = f"{req.group_code}-{req.type_code}-{req.serial_no:04d}"
    return {
        "status": "success",
        "message": f"บันทึกข้อมูลทะเบียนทรัพย์สินและยอดยกมา {asset_code} (เลขที่ {doc_no}) เรียบร้อยแล้ว",
        "asset_code": asset_code,
        "doc_no": doc_no,
        "barcode": barcode.strip(),
    }


# ─── 4. Legacy depreciation-entry endpoint (Preserved for backwards compat) ────
@router.post("/depreciation-entry")
def record_initial_depreciation(req: AssetDepreciationEntryRequest, db: Session = Depends(get_db)):
    """
    GLM190C: Record or adjust initial/outstanding accumulated depreciation in BIKAS1
    """
    update_sql = text("""
        UPDATE iszdta."BIKAS1"
        SET 
            "ADPAS1" = :adp,
            "STSAS1" = :sts
        WHERE "CMPAS1" = :cmp
          AND "BRNAS1" = :brn
          AND "DEPAS1" = :dep
          AND "ASBAS1" = :asb
          AND "ASTAS1" = :ast
          AND "SERAS1" = :ser
    """)
    res = db.execute(update_sql, {
        "adp": req.accumulated_depreciation,
        "sts": req.status or "A",
        "cmp": req.company_code,
        "brn": req.branch_code,
        "dep": req.dept_code,
        "asb": req.group_code,
        "ast": req.type_code,
        "ser": req.serial_no,
    })
    db.commit()

    asset_code = f"{req.group_code}-{req.type_code}-{req.serial_no:04d}"
    return {
        "status": "success",
        "message": f"บันทึกยอดค่าเสื่อมสะสมคงค้างสำหรับรหัสทรัพย์สิน {asset_code} จำนวน {req.accumulated_depreciation:,.2f} บาท เรียบร้อยแล้ว",
        "rows_affected": res.rowcount,
        "data": req.model_dump(),
    }


# ─── 3. GLM310C: Asset Transfer Between Branches ──────────────────────────────
@router.post("/transfer")
def transfer_asset(req: AssetTransferRequest, db: Session = Depends(get_db)):
    """
    GLM310C: Record asset transfer between branches/departments and log in BIKAS2
    """
    grp, typ, ser = parse_asset_code(req.asset_code)
    doc_date = parse_date_to_as400(req.transfer_date)

    # Fetch existing asset snapshot before updating branch/dept
    cur_sql = text("""
        SELECT COALESCE("CSTAS1", 0) AS cst,
               COALESCE("ADPAS1", 0) + COALESCE("TATAS1", 0) AS acc_dep
        FROM iszdta."BIKAS1"
        WHERE "CMPAS1" = :cmp AND "ASBAS1" = :grp AND "ASTAS1" = :typ AND "SERAS1" = :ser
        LIMIT 1
    """)
    cur_row = db.execute(cur_sql, {"cmp": req.company_code, "grp": grp, "typ": typ, "ser": ser}).mappings().fetchone()
    cst_val = float(cur_row["cst"] if cur_row else 0)
    dep_val = float(cur_row["acc_dep"] if cur_row else 0)

    # 1. Update BIKAS1 to new branch & dept
    upd_sql = text("""
        UPDATE iszdta."BIKAS1"
        SET "BRNAS1" = :to_brn,
            "DEPAS1" = :to_dep
        WHERE "CMPAS1" = :cmp
          AND "ASBAS1" = :grp
          AND "ASTAS1" = :typ
          AND "SERAS1" = :ser
    """)
    db.execute(upd_sql, {
        "to_brn": req.to_branch,
        "to_dep": req.to_dept,
        "cmp": req.company_code,
        "grp": grp,
        "typ": typ,
        "ser": ser,
    })

    # 2. Insert transaction history into BIKAS2 (RCDAS2 = '607')
    doc_no = f"TR{doc_date // 100}-" + str(ser).zfill(3)
    ins_sql = text("""
        INSERT INTO iszdta."BIKAS2" (
            "CMPAS2", "BRNAS2", "DEPAS2", "RCDAS2", "RNOAS2", "RSQAS2", "RDVAS2",
            "ASBAS2", "ASTAS2", "SERAS2", "CSTAS2", "ADPAS2", "TNMAS2", "PD2AS2", "STSAS2"
        ) VALUES (
            :cmp, :from_brn, :from_dep, :rcd, :doc_no, 1, :doc_date,
            :grp, :typ, :ser, :cst, :adp, :desc, :remark, 'A'
        )
    """)
    desc = f"โอนย้ายจากสาขา {req.from_branch} แผนก {req.from_dept} ไปยัง {req.to_branch}/{req.to_dept}"
    db.execute(ins_sql, {
        "cmp": req.company_code,
        "from_brn": req.from_branch,
        "from_dep": req.from_dept,
        "rcd": RCD_TRANSFER,
        "doc_no": doc_no[:15],
        "doc_date": doc_date,
        "grp": grp,
        "typ": typ,
        "ser": ser,
        "cst": cst_val,
        "adp": dep_val,
        "desc": desc[:40],
        "remark": (req.remark or "")[:50],
    })
    db.commit()

    return {
        "status": "success",
        "doc_no": doc_no,
        "message": f"โอนย้ายทรัพย์สิน {req.asset_code} จากสาขา {req.from_branch} ไปยังสาขา {req.to_branch} เรียบร้อยแล้ว",
        "data": req.model_dump(),
    }


# ─── 4. GLM320C: Asset Write-Off / Damage ────────────────────────────────────
@router.post("/write-off")
def write_off_asset(req: AssetWriteOffRequest, db: Session = Depends(get_db)):
    """
    GLM320C: Record asset write-off / damage in BIKAS2 and set STSAS1 = 'D'
    """
    grp, typ, ser = parse_asset_code(req.asset_code)
    doc_date = parse_date_to_as400(req.write_off_date)

    cur_sql = text("""
        SELECT "BRNAS1" AS brn, "DEPAS1" AS dep,
               COALESCE("CSTAS1", 0) AS cst,
               COALESCE("ADPAS1", 0) + COALESCE("TATAS1", 0) AS acc_dep
        FROM iszdta."BIKAS1"
        WHERE "CMPAS1" = :cmp AND "ASBAS1" = :grp AND "ASTAS1" = :typ AND "SERAS1" = :ser
        LIMIT 1
    """)
    cur_row = db.execute(cur_sql, {"cmp": req.company_code, "grp": grp, "typ": typ, "ser": ser}).mappings().fetchone()
    brn_val = str(cur_row["brn"] if cur_row else "00").strip() or "00"
    dep_val = str(cur_row["dep"] if cur_row else "00").strip() or "00"
    cst_val = float(cur_row["cst"] if cur_row else 0)
    adp_val = float(cur_row["acc_dep"] if cur_row else 0)

    # 1. Update BIKAS1 status to 'D' (Damaged / Disposed)
    upd_sql = text("""
        UPDATE iszdta."BIKAS1"
        SET "STSAS1" = 'D'
        WHERE "CMPAS1" = :cmp
          AND "ASBAS1" = :grp
          AND "ASTAS1" = :typ
          AND "SERAS1" = :ser
    """)
    db.execute(upd_sql, {"cmp": req.company_code, "grp": grp, "typ": typ, "ser": ser})

    # 2. Insert transaction history into BIKAS2 (RCDAS2 = '605')
    doc_no = f"WO{doc_date // 100}-" + str(ser).zfill(3)
    ins_sql = text("""
        INSERT INTO iszdta."BIKAS2" (
            "CMPAS2", "BRNAS2", "DEPAS2", "RCDAS2", "RNOAS2", "RSQAS2", "RDVAS2",
            "ASBAS2", "ASTAS2", "SERAS2", "CSTAS2", "ADPAS2", "TNMAS2", "PD2AS2", "STSAS2"
        ) VALUES (
            :cmp, :brn, :dep, :rcd, :doc_no, 1, :doc_date,
            :grp, :typ, :ser, :cst, :adp, :desc, :reason, 'D'
        )
    """)
    desc = f"ตัดชำรุดเสียหาย อนุมัติโดย {req.approved_by or 'ADMIN'}"
    db.execute(ins_sql, {
        "cmp": req.company_code,
        "brn": brn_val,
        "dep": dep_val,
        "rcd": RCD_WRITE_OFF,
        "doc_no": doc_no[:15],
        "doc_date": doc_date,
        "grp": grp,
        "typ": typ,
        "ser": ser,
        "cst": cst_val,
        "adp": adp_val,
        "desc": desc[:40],
        "reason": (req.reason or "")[:50],
    })
    db.commit()

    return {
        "status": "success",
        "doc_no": doc_no,
        "message": f"ตัดจำหน่ายทรัพย์สินเสียหาย {req.asset_code} (เหตุผล: {req.reason}) เรียบร้อยแล้ว",
        "data": req.model_dump(),
    }


# ─── 5. GLM330C: Asset Sale / Disposal ────────────────────────────────────────
@router.post("/sale")
def record_asset_sale(req: AssetSaleRequest, db: Session = Depends(get_db)):
    """
    GLM330C: Record asset sale, compute gain/loss, set STSAS1 = 'S' and insert BIKAS2
    """
    grp, typ, ser = parse_asset_code(req.asset_code)
    doc_date = parse_date_to_as400(req.sale_date)

    cur_sql = text("""
        SELECT "BRNAS1" AS brn, "DEPAS1" AS dep,
               COALESCE("CSTAS1", 0) AS cst,
               COALESCE("ADPAS1", 0) + COALESCE("TATAS1", 0) AS acc_dep
        FROM iszdta."BIKAS1"
        WHERE "CMPAS1" = :cmp AND "ASBAS1" = :grp AND "ASTAS1" = :typ AND "SERAS1" = :ser
        LIMIT 1
    """)
    cur_row = db.execute(cur_sql, {"cmp": req.company_code, "grp": grp, "typ": typ, "ser": ser}).mappings().fetchone()
    brn_val = str(cur_row["brn"] if cur_row else "00").strip() or "00"
    dep_val = str(cur_row["dep"] if cur_row else "00").strip() or "00"
    cst_val = float(cur_row["cst"] if cur_row else 0)
    adp_val = float(cur_row["acc_dep"] if cur_row else 0)

    # 1. Update BIKAS1 status to 'S' (Sold)
    upd_sql = text("""
        UPDATE iszdta."BIKAS1"
        SET "STSAS1" = 'S'
        WHERE "CMPAS1" = :cmp
          AND "ASBAS1" = :grp
          AND "ASTAS1" = :typ
          AND "SERAS1" = :ser
    """)
    db.execute(upd_sql, {"cmp": req.company_code, "grp": grp, "typ": typ, "ser": ser})

    # 2. Insert transaction history into BIKAS2 (RCDAS2 = '604')
    doc_no = (req.invoice_no or f"SL{doc_date // 100}-" + str(ser).zfill(3))[:15]
    ins_sql = text("""
        INSERT INTO iszdta."BIKAS2" (
            "CMPAS2", "BRNAS2", "DEPAS2", "RCDAS2", "RNOAS2", "RSQAS2", "RDVAS2",
            "ASBAS2", "ASTAS2", "SERAS2", "CSTAS2", "ADPAS2", "SALAS2", "TNMAS2", "PD2AS2", "STSAS2"
        ) VALUES (
            :cmp, :brn, :dep, :rcd, :doc_no, 1, :doc_date,
            :grp, :typ, :ser, :cst, :adp, :price, :desc, :cust, 'S'
        )
    """)
    desc = f"ขายทรัพย์สิน เลขที่ใบกำกับ {doc_no}"
    db.execute(ins_sql, {
        "cmp": req.company_code,
        "brn": brn_val,
        "dep": dep_val,
        "rcd": RCD_SALE,
        "doc_no": doc_no,
        "doc_date": doc_date,
        "grp": grp,
        "typ": typ,
        "ser": ser,
        "cst": cst_val,
        "adp": adp_val,
        "price": req.sale_price,
        "desc": desc[:40],
        "cust": (req.customer_code or "")[:50],
    })
    db.commit()

    return {
        "status": "success",
        "doc_no": doc_no,
        "message": f"บันทึกการขายทรัพย์สิน {req.asset_code} ในราคา {req.sale_price:,.2f} บาท เรียบร้อยแล้ว",
        "data": req.model_dump(),
    }


# ─── 6. GLM340C: Asset Donation ───────────────────────────────────────────────
@router.post("/donation")
def record_asset_donation(req: AssetDonationRequest, db: Session = Depends(get_db)):
    """
    GLM340C: Record asset donation in BIKAS2 and set STSAS1 = 'N'
    """
    grp, typ, ser = parse_asset_code(req.asset_code)
    doc_date = parse_date_to_as400(req.donation_date)

    cur_sql = text("""
        SELECT "BRNAS1" AS brn, "DEPAS1" AS dep,
               COALESCE("CSTAS1", 0) AS cst,
               COALESCE("ADPAS1", 0) + COALESCE("TATAS1", 0) AS acc_dep
        FROM iszdta."BIKAS1"
        WHERE "CMPAS1" = :cmp AND "ASBAS1" = :grp AND "ASTAS1" = :typ AND "SERAS1" = :ser
        LIMIT 1
    """)
    cur_row = db.execute(cur_sql, {"cmp": req.company_code, "grp": grp, "typ": typ, "ser": ser}).mappings().fetchone()
    brn_val = str(cur_row["brn"] if cur_row else "00").strip() or "00"
    dep_val = str(cur_row["dep"] if cur_row else "00").strip() or "00"
    cst_val = float(cur_row["cst"] if cur_row else 0)
    adp_val = float(cur_row["acc_dep"] if cur_row else 0)

    # 1. Update BIKAS1 status to 'N' (Donated)
    upd_sql = text("""
        UPDATE iszdta."BIKAS1"
        SET "STSAS1" = 'N'
        WHERE "CMPAS1" = :cmp
          AND "ASBAS1" = :grp
          AND "ASTAS1" = :typ
          AND "SERAS1" = :ser
    """)
    db.execute(upd_sql, {"cmp": req.company_code, "grp": grp, "typ": typ, "ser": ser})

    # 2. Insert transaction history into BIKAS2 (RCDAS2 = '609')
    doc_no = f"DN{doc_date // 100}-" + str(ser).zfill(3)
    ins_sql = text("""
        INSERT INTO iszdta."BIKAS2" (
            "CMPAS2", "BRNAS2", "DEPAS2", "RCDAS2", "RNOAS2", "RSQAS2", "RDVAS2",
            "ASBAS2", "ASTAS2", "SERAS2", "CSTAS2", "ADPAS2", "TNMAS2", "PD2AS2", "STSAS2"
        ) VALUES (
            :cmp, :brn, :dep, :rcd, :doc_no, 1, :doc_date,
            :grp, :typ, :ser, :cst, :adp, :donee, :remark, 'N'
        )
    """)
    db.execute(ins_sql, {
        "cmp": req.company_code,
        "brn": brn_val,
        "dep": dep_val,
        "rcd": RCD_DONATION,
        "doc_no": doc_no[:15],
        "doc_date": doc_date,
        "grp": grp,
        "typ": typ,
        "ser": ser,
        "cst": cst_val,
        "adp": adp_val,
        "donee": (f"บริจาคให้ {req.donee_name}")[:40],
        "remark": (f"{req.tax_benefit or ''} {req.remark or ''}").strip()[:50],
    })
    db.commit()

    return {
        "status": "success",
        "doc_no": doc_no,
        "message": f"บันทึกการบริจาคทรัพย์สิน {req.asset_code} ให้แก่ {req.donee_name} เรียบร้อยแล้ว",
        "data": req.model_dump(),
    }


# ─── 7. Live Recent Transactions History (from BIKAS2) ────────────────────────
@router.get("/transactions")
def get_recent_transactions(
    company_code: str = "99",
    rcd_type: Optional[str] = None,
    limit: int = 50,
    db: Session = Depends(get_db)
):
    """
    Get recent transaction history from BIKAS2 joined with BIKAS1
    """
    where_sql = 'a2."CMPAS2" = :cmp'
    params: Dict[str, Any] = {"cmp": company_code, "limit": limit}

    if rcd_type:
        where_sql += ' AND a2."RCDAS2" = :rcd'
        params["rcd"] = rcd_type

    sql = text(f"""
        SELECT 
            a2."CMPAS2" AS company_code,
            a2."RCDAS2" AS rcd_type,
            a2."RNOAS2" AS doc_no,
            a2."RDVAS2" AS doc_date,
            a2."ASBAS2" AS group_code,
            a2."ASTAS2" AS type_code,
            a2."SERAS2" AS serial_no,
            COALESCE(NULLIF(TRIM(a2."TNMAS2"), ''), NULLIF(TRIM(a1."PD1AS1"), ''), a2."ASTAS2") AS asset_name,
            COALESCE(NULLIF(a2."CSTAS2", 0), a1."CSTAS1", 0) AS cost,
            COALESCE(NULLIF(a2."ADPAS2", 0), COALESCE(a1."ADPAS1", 0) + COALESCE(a1."TATAS1", 0), 0) AS acc_dep,
            COALESCE(a2."SALAS2", 0) AS sale_price,
            a2."BRNAS2" AS from_branch,
            a2."DEPAS2" AS from_dept,
            a2."PD2AS2" AS remark,
            COALESCE(a2."STSAS2", a1."STSAS1", 'A') AS status
        FROM iszdta."BIKAS2" a2
        LEFT JOIN iszdta."BIKAS1" a1
            ON a2."CMPAS2" = a1."CMPAS1"
            AND a2."ASBAS2" = a1."ASBAS1"
            AND a2."ASTAS2" = a1."ASTAS1"
            AND a2."SERAS2" = a1."SERAS1"
        WHERE {where_sql}
        ORDER BY a2."RDVAS2" DESC, a2."RNOAS2" DESC
        LIMIT :limit
    """)
    rows = db.execute(sql, params).mappings().fetchall()

    results = []
    for r in rows:
        grp = str(r["group_code"] or "").strip()
        typ = str(r["type_code"] or "").strip()
        ser = int(r["serial_no"] or 0)
        c = float(r["cost"] or 0)
        d = float(r["acc_dep"] or 0)
        sp = float(r["sale_price"] or 0)
        nbv = max(0.0, c - d)
        gl = sp - nbv if sp > 0 else 0.0

        results.append({
            "doc_no": str(r["doc_no"] or "").strip(),
            "date": format_as400_date(r["doc_date"]),
            "raw_date": int(r["doc_date"] or 0),
            "asset_code": make_asset_code(grp, typ, ser),
            "asset_name": str(r["asset_name"] or "").strip(),
            "group_code": grp,
            "cost": round(c, 2),
            "acc_dep": round(d, 2),
            "book_value": round(nbv, 2),
            "sale_price": round(sp, 2),
            "gain_loss": round(gl, 2),
            "gain_loss_type": "กำไรจากการขาย" if gl > 0 else "ขาดทุนจากการขาย" if gl < 0 else "เท่าทุน",
            "from_branch": str(r["from_branch"] or "00").strip(),
            "from_dept": str(r["from_dept"] or "00").strip(),
            "remark": str(r["remark"] or "").strip(),
            "status": str(r["status"] or "A").strip(),
            "rcd_type": str(r["rcd_type"] or "").strip(),
        })

    return {
        "company_code": company_code,
        "total": len(results),
        "items": results,
    }


# ─── 8. GLR530C: Fixed Asset Register Report (ทะเบียนทรัพย์สิน) ─────────────────
@router.get("/reports/register")
def report_asset_register(
    company_code: str = "99",
    group_code: Optional[str] = None,
    branch_code: Optional[str] = None,
    limit: int = 1000,
    db: Session = Depends(get_db)
):
    """
    GLR530C: Asset Register Report with cost, accumulated depreciation, and net book value
    """
    return get_asset_items(
        company_code=company_code,
        group_code=group_code,
        branch_code=branch_code,
        limit=limit,
        db=db
    )


# ─── 9. GLR520C: Summary of Accumulated Depreciation (สรุปค่าเสื่อมสะสม) ───────
@router.get("/reports/depreciation-summary")
def report_depreciation_summary(company_code: str = "99", db: Session = Depends(get_db)):
    """
    GLR520C: Summary of accumulated depreciation grouped by asset group and department
    """
    sql = text("""
        SELECT 
            "ASBAS1" AS grp,
            "DEPAS1" AS dept,
            COUNT(*) AS cnt,
            COALESCE(SUM("CSTAS1"), 0) AS cost,
            COALESCE(SUM("ADPAS1"), 0) AS prior_dep,
            COALESCE(SUM("TATAS1"), 0) AS current_dep,
            COALESCE(SUM(COALESCE("ADPAS1", 0) + COALESCE("TATAS1", 0)), 0) AS total_dep,
            COALESCE(SUM("SALAS1"), 0) AS salvage
        FROM iszdta."BIKAS1"
        WHERE "CMPAS1" = :cmp
        GROUP BY "ASBAS1", "DEPAS1"
        ORDER BY "ASBAS1", "DEPAS1"
    """)
    rows = db.execute(sql, {"cmp": company_code}).mappings().fetchall()
    company_names = load_company_names(db)
    group_names = load_asset_group_names(db)
    dept_names = load_department_names(db, company_code)

    items = []
    for r in rows:
        grp = str(r["grp"] or "").strip()
        dept = str(r["dept"] or "").strip()
        c = float(r["cost"] or 0)
        p = float(r["prior_dep"] or 0)
        cur_dep = float(r["current_dep"] or 0)
        t = float(r["total_dep"] or 0)
        items.append({
            "group_code": grp,
            "group_name": group_names.get(grp, f"หมวด {grp}"),
            "dept_code": dept,
            "dept_name": dept_names.get(dept, f"แผนก {dept}"),
            "count": int(r["cnt"]),
            "cost": round(c, 2),
            "prior_depreciation": round(p, 2),
            "current_depreciation": round(cur_dep, 2),
            "total_depreciation": round(t, 2),
            "net_book_value": round(c - t, 2),
        })

    return {
        "company_code": company_code,
        "company_name": company_names.get(company_code, f"บริษัท {company_code}"),
        "total": len(items),
        "items": items,
    }


# ─── 10. GLR510C: Detail Depreciation Schedule Report (รายละเอียดค่าเสื่อมสะสม) ──
@router.get("/reports/depreciation-detail")
def report_depreciation_detail(
    company_code: str = "99",
    group_code: Optional[str] = None,
    limit: int = 1000,
    db: Session = Depends(get_db)
):
    """
    GLR510C: Monthly depreciation schedule (A01AS1 to A12AS1) per asset
    """
    where_sql = 'a1."CMPAS1" = :cmp'
    params: Dict[str, Any] = {"cmp": company_code, "limit": limit}
    if group_code:
        where_sql += ' AND a1."ASBAS1" = :grp'
        params["grp"] = group_code

    sql = text(f"""
        SELECT 
            a1."ASBAS1" AS group_code,
            a1."ASTAS1" AS type_code,
            a1."SERAS1" AS serial_no,
            COALESCE(NULLIF(TRIM(a1."PD1AS1"), ''), NULLIF(TRIM(a2."TNMAS2"), ''), a1."ASTAS1") AS asset_name,
            COALESCE(a1."CSTAS1", 0) AS cost,
            COALESCE(a1."A01AS1", 0) AS m01,
            COALESCE(a1."A02AS1", 0) AS m02,
            COALESCE(a1."A03AS1", 0) AS m03,
            COALESCE(a1."A04AS1", 0) AS m04,
            COALESCE(a1."A05AS1", 0) AS m05,
            COALESCE(a1."A06AS1", 0) AS m06,
            COALESCE(a1."A07AS1", 0) AS m07,
            COALESCE(a1."A08AS1", 0) AS m08,
            COALESCE(a1."A09AS1", 0) AS m09,
            COALESCE(a1."A10AS1", 0) AS m10,
            COALESCE(a1."A11AS1", 0) AS m11,
            COALESCE(a1."A12AS1", 0) AS m12,
            COALESCE(a1."TATAS1", 0) AS total_dep
        FROM iszdta."BIKAS1" a1
        LEFT JOIN LATERAL (
            SELECT "TNMAS2"
            FROM iszdta."BIKAS2" a2
            WHERE a2."CMPAS2" = a1."CMPAS1"
              AND a2."ASBAS2" = a1."ASBAS1"
              AND a2."ASTAS2" = a1."ASTAS1"
              AND a2."SERAS2" = a1."SERAS1"
            ORDER BY a2."RDVAS2" DESC
            LIMIT 1
        ) a2 ON TRUE
        WHERE {where_sql}
        ORDER BY a1."ASBAS1", a1."ASTAS1", a1."SERAS1"
        LIMIT :limit
    """)
    rows = db.execute(sql, params).mappings().fetchall()
    company_names = load_company_names(db)
    group_names = load_asset_group_names(db)

    items = []
    for r in rows:
        grp = str(r["group_code"] or "").strip()
        typ = str(r["type_code"] or "").strip()
        ser = int(r["serial_no"] or 0)
        items.append({
            "asset_code": make_asset_code(grp, typ, ser),
            "group_code": grp,
            "group_name": group_names.get(grp, f"หมวด {grp}"),
            "asset_name": str(r["asset_name"] or typ).strip(),
            "cost": float(r["cost"] or 0),
            "m01": float(r["m01"] or 0),
            "m02": float(r["m02"] or 0),
            "m03": float(r["m03"] or 0),
            "m04": float(r["m04"] or 0),
            "m05": float(r["m05"] or 0),
            "m06": float(r["m06"] or 0),
            "m07": float(r["m07"] or 0),
            "m08": float(r["m08"] or 0),
            "m09": float(r["m09"] or 0),
            "m10": float(r["m10"] or 0),
            "m11": float(r["m11"] or 0),
            "m12": float(r["m12"] or 0),
            "total_depreciation": float(r["total_dep"] or 0),
        })

    return {
        "company_code": company_code,
        "company_name": company_names.get(company_code, f"บริษัท {company_code}"),
        "total": len(items),
        "items": items,
    }


# ─── 11. GLR540C: Asset Movement Analysis Report (ประเภทเคลื่อนไหวทรัพย์สิน) ────
@router.get("/reports/movements")
def report_asset_movements(
    company_code: str = "99",
    movement_type: Optional[str] = None,
    db: Session = Depends(get_db)
):
    """
    GLR540C: Asset Movement Analysis (Transfers, Write-offs, Sales, Donations)
    from BIKAS2 joined with BIKAS1
    """
    sql = text("""
        SELECT 
            a2."RNOAS2" AS doc_no,
            a2."RDVAS2" AS doc_date,
            a2."ASBAS2" AS group_code,
            a2."ASTAS2" AS type_code,
            a2."SERAS2" AS serial_no,
            COALESCE(NULLIF(TRIM(a2."PD1AS2"), ''), NULLIF(TRIM(a1."PD1AS1"), ''), NULLIF(TRIM(a2."TNMAS2"), ''), a2."ASTAS2") AS asset_name,
            a2."RCDAS2" AS rcd_type,
            a2."BRNAS2" AS from_branch,
            a2."DEPAS2" AS from_dept,
            a2."PD2AS2" AS to_location,
            COALESCE(NULLIF(a2."CSTAS2", 0), a1."CSTAS1", 0) AS cost,
            COALESCE(NULLIF(a2."ADPAS2", 0), COALESCE(a1."ADPAS1", 0) + COALESCE(a1."TATAS1", 0), 0) AS acc_dep,
            COALESCE(a2."STSAS2", a1."STSAS1", 'A') AS status
        FROM iszdta."BIKAS2" a2
        LEFT JOIN iszdta."BIKAS1" a1
            ON a2."CMPAS2" = a1."CMPAS1"
            AND a2."ASBAS2" = a1."ASBAS1"
            AND a2."ASTAS2" = a1."ASTAS1"
            AND a2."SERAS2" = a1."SERAS1"
        WHERE a2."CMPAS2" = :cmp
        ORDER BY a2."RDVAS2" DESC, a2."RNOAS2" DESC
    """)
    rows = db.execute(sql, {"cmp": company_code}).mappings().fetchall()
    company_names = load_company_names(db)
    branch_names = load_branch_names(db, company_code)
    type_labels = load_doc_type_names(db)

    movements = []
    for r in rows:
        grp = str(r["group_code"] or "").strip()
        typ = str(r["type_code"] or "").strip()
        ser = int(r["serial_no"] or 0)
        rcd = str(r["rcd_type"] or "").strip()
        c = float(r["cost"] or 0)
        d = float(r["acc_dep"] or 0)
        m_label = type_labels.get(rcd, f"เคลื่อนไหวประเภท {rcd}")

        if movement_type and m_label != movement_type:
            continue

        brn_code = str(r["from_branch"] or "").strip()
        movements.append({
            "doc_no": str(r["doc_no"] or "").strip(),
            "date": format_as400_date(r["doc_date"]),
            "asset_code": make_asset_code(grp, typ, ser),
            "asset_name": str(r["asset_name"] or "").strip(),
            "movement_type": m_label,
            "from_location": f"{brn_code}-{branch_names.get(brn_code, '')}" if brn_code else "-",
            "to_location": str(r["to_location"] or "-").strip(),
            "cost": round(c, 2),
            "book_value": round(max(0.0, c - d), 2),
            "status": str(r["status"] or "A").strip(),
        })

    return {
        "company_code": company_code,
        "company_name": company_names.get(company_code, f"บริษัท {company_code}"),
        "total": len(movements),
        "items": movements,
    }


# ─── 12. GLR560C: Gain/Loss on Asset Sale (ผลกำไร/ขาดทุน การขายทรัพย์สิน) ──────
@router.get("/reports/gain-loss")
def report_gain_loss_on_sale(company_code: str = "99", db: Session = Depends(get_db)):
    """
    GLR560C: Gain/Loss calculation on asset sales from BIKAS2
    """
    sql = text("""
        SELECT 
            a2."ASBAS2" AS group_code,
            a2."ASTAS2" AS type_code,
            a2."SERAS2" AS serial_no,
            COALESCE(NULLIF(TRIM(a2."PD1AS2"), ''), NULLIF(TRIM(a1."PD1AS1"), ''), NULLIF(TRIM(a2."TNMAS2"), ''), a2."ASTAS2") AS asset_name,
            a2."RDVAS2" AS sale_date,
            COALESCE(NULLIF(a2."CSTAS2", 0), a1."CSTAS1", 0) AS cost,
            COALESCE(NULLIF(a2."ADPAS2", 0), COALESCE(a1."ADPAS1", 0) + COALESCE(a1."TATAS1", 0), 0) AS acc_dep,
            COALESCE(a2."SALAS2", 0) AS sale_price
        FROM iszdta."BIKAS2" a2
        LEFT JOIN iszdta."BIKAS1" a1
            ON a2."CMPAS2" = a1."CMPAS1"
            AND a2."ASBAS2" = a1."ASBAS1"
            AND a2."ASTAS2" = a1."ASTAS1"
            AND a2."SERAS2" = a1."SERAS1"
        WHERE a2."CMPAS2" = :cmp AND (a2."RCDAS2" = :rcd_sale OR a2."STSAS2" = 'S')
        ORDER BY a2."RDVAS2" DESC
    """)
    rows = db.execute(sql, {"cmp": company_code, "rcd_sale": RCD_SALE}).mappings().fetchall()
    company_names = load_company_names(db)

    sales = []
    tot_gain = 0.0
    tot_loss = 0.0

    for r in rows:
        grp = str(r["group_code"] or "").strip()
        typ = str(r["type_code"] or "").strip()
        ser = int(r["serial_no"] or 0)
        c = float(r["cost"] or 0)
        d = float(r["acc_dep"] or 0)
        sp = float(r["sale_price"] or 0)
        nbv = max(0.0, c - d)
        gl = sp - nbv

        if gl > 0:
            tot_gain += gl
            gtype = "กำไรจากการขาย"
        elif gl < 0:
            tot_loss += abs(gl)
            gtype = "ขาดทุนจากการขาย"
        else:
            gtype = "เท่าทุน"

        sales.append({
            "asset_code": make_asset_code(grp, typ, ser),
            "asset_name": str(r["asset_name"] or "").strip(),
            "sale_date": format_as400_date(r["sale_date"]),
            "cost": round(c, 2),
            "acc_dep": round(d, 2),
            "book_value": round(nbv, 2),
            "sale_price": round(sp, 2),
            "gain_loss": round(gl, 2),
            "gain_loss_type": gtype,
        })

    return {
        "company_code": company_code,
        "company_name": company_names.get(company_code, f"บริษัท {company_code}"),
        "total": len(sales),
        "total_gain": round(tot_gain, 2),
        "total_loss": round(tot_loss, 2),
        "net_gain_loss": round(tot_gain - tot_loss, 2),
        "items": sales,
    }


# ─── 13. GLP610C: Monthly Asset Depreciation Posting to GL ────────────────────
@router.post("/monthly-posting")
def post_monthly_depreciation(
    period: int = Query(1, ge=1, le=12),
    company_code: str = "99",
    db: Session = Depends(get_db)
):
    """
    GLP610C: Calculate and post monthly asset depreciation from BIKAS1 for the selected period
    """
    col_name = f"A{period:02d}AS1"
    sql = text(f"""
        SELECT 
            "ASBAS1" AS grp,
            COUNT(*) AS asset_count,
            COALESCE(SUM("{col_name}"), 0) AS dep_amt,
            COALESCE(SUM("CSTAS1"), 0) AS total_cost
        FROM iszdta."BIKAS1"
        WHERE "CMPAS1" = :cmp AND COALESCE(NULLIF(TRIM("STSAS1"), ''), 'A') = 'A'
        GROUP BY "ASBAS1"
        ORDER BY "ASBAS1"
    """)
    rows = db.execute(sql, {"cmp": company_code}).mappings().fetchall()
    company_names = load_company_names(db)
    group_names = load_asset_group_names(db)

    cnt = sum(int(r["asset_count"] or 0) for r in rows)
    cost = sum(float(r["total_cost"] or 0) for r in rows)
    dep_amt = sum(float(r["dep_amt"] or 0) for r in rows)

    voucher_lines = []
    seq = 1
    for r in rows:
        grp = str(r["grp"] or "").strip()
        grp_dep = round(float(r["dep_amt"] or 0), 2)
        if grp_dep <= 0:
            continue
        grp_label = group_names.get(grp, f"หมวด {grp}")
        voucher_lines.append({
            "seq": seq,
            "account_code": grp,
            "account_name": f"ค่าเสื่อมราคา - {grp_label}",
            "debit": grp_dep,
            "credit": 0.0,
        })
        seq += 1

    voucher_lines.append({
        "seq": seq,
        "account_code": "รวม",
        "account_name": "ค่าเสื่อมราคาสะสม - สินทรัพย์ถาวร",
        "debit": 0.0,
        "credit": round(sum(line["debit"] for line in voucher_lines), 2),
    })

    return {
        "status": "success",
        "is_preview_only": True,
        "company_code": company_code,
        "company_name": company_names.get(company_code, f"บริษัท {company_code}"),
        "period": period,
        "period_label": f"งวดที่ {period:02d}/26",
        "total_active_assets": cnt,
        "total_cost": round(cost, 2),
        "total_depreciation_amount": round(dep_amt, 2),
        "voucher_no": f"รอดำเนินการ (งวด {period:02d})",
        "voucher_lines": voucher_lines,
        "message": f"คำนวณยอดสรุปค่าเสื่อมราคาทรัพย์สินตามหมวดประจำงวดที่ {period} ({dep_amt:,.2f} บาท) เรียบร้อยแล้ว (โหมดตรวจสอบยอด ยังไม่ผ่านรายการลงสมุดรายวันแยกประเภทจริง)",
    }
