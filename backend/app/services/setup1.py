"""
CRUD service layer for Setup1 sub-modules:
SSM160 (Sales Targets), SSM170 (Opening Inventory), SSM180 (Frame Numbers),
SSM200/210 (AR Outstanding/Payment), SSM220/230 (AP Outstanding/Payment),
SSM250 (Input Tax Outstanding)
"""
from __future__ import annotations
from decimal import Decimal
from sqlalchemy.orm import Session
from sqlalchemy import select, func, or_, cast, String, case, text
from sqlalchemy.exc import IntegrityError
from fastapi import HTTPException, status
from app.models import (
    SetupSalesTarget, SetupCustomerSalesTarget, SetupOpeningInventory, SetupFrameNumber,
    SetupArOutstanding, SetupArPayment, ArReceipt,
    SetupApOutstanding, SetupApPaymentDetail, SetupApPaymentSummary, SetupApLedger,
    SetupInputTaxOutstanding,
)
from app.schemas.setup1 import (
    SetupSalesTargetCreate, SetupSalesTargetUpdate,
    SetupCustomerSalesTargetCreate, SetupCustomerSalesTargetUpdate,
    SetupOpeningInventoryCreate, SetupOpeningInventoryUpdate,
    SetupFrameNumberCreate, SetupFrameNumberUpdate,
    SetupArOutstandingCreate, SetupArOutstandingUpdate,
    SetupArPaymentCreate, SetupArPaymentUpdate,
    SetupApOutstandingCreate, SetupApOutstandingUpdate,
    SetupApPaymentCreate, SetupApPaymentUpdate,
    SetupInputTaxOutstandingCreate, SetupInputTaxOutstandingUpdate,
    ApPaymentCreateRequest,
)


def safe_setattr(obj: object, key: str, value: object) -> bool:
    """Safely set attribute on model instance, ignoring read-only properties without setter."""
    cls_attr = getattr(obj.__class__, key, None)
    if isinstance(cls_attr, property):
        if cls_attr.fset is None:
            return False
        try:
            setattr(obj, key, value)
            return True
        except Exception:
            return False
    if hasattr(obj.__class__, key) or key in getattr(obj, "__dict__", {}):
        try:
            setattr(obj, key, value)
            return True
        except (AttributeError, TypeError):
            return False
    return False


# ── SSM160: Sales Targets ─────────────────────────────────────────────────────

def get_all_sales_targets(
    db: Session,
    company: str | None = None,
    branch: str | None = None,
    year: int | None = None,
    search: str | None = None,
    page: int = 1,
    page_size: int = 50,
) -> tuple[int, list[SetupSalesTarget]]:
    stmt = select(SetupSalesTarget)
    if company:
        stmt = stmt.where(SetupSalesTarget.company == company)
    if branch:
        stmt = stmt.where(SetupSalesTarget.branch == branch)
    if search:
        stmt = stmt.where(
            SetupSalesTarget.product_type.ilike(f"%{search}%")
        )
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    # AS/400 EBCDIC Collation (letters before digits)
    stmt = stmt.order_by(
        SetupSalesTarget.company,
        case((SetupSalesTarget.product_type.op("~")("^[0-9]"), 2), else_=1),
        SetupSalesTarget.product_type.asc(),
    )
    stmt = stmt.offset((page - 1) * page_size).limit(page_size)
    items = list(db.scalars(stmt).all())

    # Enrich product names from BIKPM1
    if items:
        p_types = [i.product_type.strip() for i in items if i.product_type]
        if p_types:
            pm1_rows = db.execute(
                text('SELECT TRIM("ITNPM1"), "TN1PM1" FROM iszdta."BIKPM1" WHERE TRIM("ITNPM1") IN :nos'),
                {"nos": tuple(p_types)},
            ).fetchall()
            pm1_map = {r[0]: (r[1].strip() if r[1] else "") for r in pm1_rows}
            for itm in items:
                k = (itm.product_type or "").strip()
                p_name = pm1_map.get(k, "")
                itm.product_name = p_name
                if not itm.description:
                    itm.description = p_name

    return total, items


def get_sales_target(db: Session, company: str, branch: str, year: int, product_type: str) -> SetupSalesTarget | None:
    return db.get(SetupSalesTarget, (company, branch, product_type))


def create_sales_target(db: Session, data: SetupSalesTargetCreate, user: str = "SYSTEM") -> SetupSalesTarget:
    obj = SetupSalesTarget(**data.model_dump(), created_by=user)
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


def update_sales_target(
    db: Session, company: str, branch: str, year: int, product_type: str,
    data: SetupSalesTargetUpdate, user: str = "SYSTEM"
) -> SetupSalesTarget | None:
    obj = db.get(SetupSalesTarget, (company, branch, product_type))
    if not obj:
        return None
    for key, value in data.model_dump(exclude_unset=True).items():
        safe_setattr(obj, key, value)
    obj.modified_by = user
    db.commit()
    db.refresh(obj)
    return obj


def delete_sales_target(db: Session, company: str, branch: str, year: int, product_type: str) -> bool:
    obj = db.get(SetupSalesTarget, (company, branch, product_type))
    if not obj:
        return False
    db.delete(obj)
    db.commit()
    return True


# ── SSM160: Customer Sales Targets ───────────────────────────────────────────

def get_all_customer_sales_targets(
    db: Session,
    company: str | None = None,
    branch: str | None = None,
    year: int | None = None,
    search: str | None = None,
    page: int = 1,
    page_size: int = 50,
) -> tuple[int, list[SetupCustomerSalesTarget]]:
    stmt = select(SetupCustomerSalesTarget)
    if company:
        stmt = stmt.where(SetupCustomerSalesTarget.company == company)
    if branch:
        stmt = stmt.where(SetupCustomerSalesTarget.branch == branch)
    if search:
        stmt = stmt.where(
            or_(
                SetupCustomerSalesTarget.product_type.ilike(f"%{search}%"),
                SetupCustomerSalesTarget.customer_no.ilike(f"%{search}%"),
            )
        )
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    # AS/400 EBCDIC Collation
    stmt = stmt.order_by(
        SetupCustomerSalesTarget.company,
        case((SetupCustomerSalesTarget.product_type.op("~")("^[0-9]"), 2), else_=1),
        SetupCustomerSalesTarget.product_type.asc(),
        case((SetupCustomerSalesTarget.customer_no.op("~")("^[0-9]"), 2), else_=1),
        SetupCustomerSalesTarget.customer_no.asc(),
    )
    stmt = stmt.offset((page - 1) * page_size).limit(page_size)
    items = list(db.scalars(stmt).all())

    # Enrich customer names from BIKCM1 and product names from BIKPM1
    if items:
        c_nos = [i.customer_no.strip() for i in items if i.customer_no]
        p_types = [i.product_type.strip() for i in items if i.product_type]
        cm1_map = {}
        pm1_map = {}
        if c_nos:
            cm1_rows = db.execute(
                text('SELECT TRIM("CNOCM1"), "TNMCM1" FROM iszdta."BIKCM1" WHERE TRIM("CNOCM1") IN :nos'),
                {"nos": tuple(c_nos)},
            ).fetchall()
            cm1_map = {r[0]: (r[1].strip() if r[1] else "") for r in cm1_rows}
        if p_types:
            pm1_rows = db.execute(
                text('SELECT TRIM("ITNPM1"), "TN1PM1" FROM iszdta."BIKPM1" WHERE TRIM("ITNPM1") IN :nos'),
                {"nos": tuple(p_types)},
            ).fetchall()
            pm1_map = {r[0]: (r[1].strip() if r[1] else "") for r in pm1_rows}
        for itm in items:
            c_key = (itm.customer_no or "").strip()
            p_key = (itm.product_type or "").strip()
            itm.customer_name = cm1_map.get(c_key, "")
            itm.product_name = pm1_map.get(p_key, "")
            if not itm.description:
                itm.description = itm.customer_name

    return total, items


def lookup_products(db: Session, search: str | None = None, limit: int = 30) -> list[dict]:
    """Fast autocomplete search for products from BIKPM1 (Item No + Thai Name + Units + Costs) with relevance priority."""
    from app.utils.unit_conversion import calc_level2_unit, effective_cvt
    query_sql = '''
        SELECT 
            TRIM("ITNPM1") AS code, 
            TRIM(COALESCE("TN1PM1", '')) AS name,
            TRIM(COALESCE("UT1PM1", '')) AS unit,
            TRIM(COALESCE("UT2PM1", '')) AS unit2,
            COALESCE("UC1PM1", 0) AS uc1,
            COALESCE("UC2PM1", 0) AS uc2,
            COALESCE("AC1PM1", 0) AS ac1,
            COALESCE("AC2PM1", 0) AS ac2,
            COALESCE("UP1PM1", 0) AS up1,
            COALESCE("UP2PM1", 0) AS up2,
            GREATEST(1, COALESCE("CVTPM1", 1)) AS cvt
        FROM iszdta."BIKPM1"
    '''
    params: dict = {}
    if search and search.strip():
        s = search.strip()
        query_sql += '''
            WHERE "ITNPM1" ILIKE :s OR "TN1PM1" ILIKE :s
            ORDER BY 
                (CASE 
                    WHEN UPPER(TRIM("ITNPM1")) = UPPER(:exact) THEN 1
                    WHEN UPPER(TRIM("ITNPM1")) LIKE UPPER(:prefix) THEN 2
                    WHEN UPPER(TRIM("ITNPM1")) LIKE UPPER(:s) THEN 3
                    WHEN UPPER(TRIM(COALESCE("TN1PM1", ''))) LIKE UPPER(:prefix) THEN 4
                    ELSE 5
                END),
                (CASE WHEN TRIM("ITNPM1") ~ '^[0-9]' THEN 2 ELSE 1 END),
                (CASE WHEN TRIM("ITNPM1") ~ '^[0-9]+$' THEN LPAD(TRIM("ITNPM1"), 20, '0') ELSE TRIM("ITNPM1") END) ASC
        '''
        params["s"] = f"%{s}%"
        params["exact"] = s
        params["prefix"] = f"{s}%"
    else:
        query_sql += '''
            ORDER BY (CASE WHEN TRIM("ITNPM1") ~ '^[0-9]' THEN 2 ELSE 1 END),
                     (CASE WHEN TRIM("ITNPM1") ~ '^[0-9]+$' THEN LPAD(TRIM("ITNPM1"), 20, '0') ELSE TRIM("ITNPM1") END) ASC
        '''

    query_sql += ' LIMIT :limit'
    params["limit"] = limit
    rows = db.execute(text(query_sql), params).fetchall()
    results = []
    for r in rows:
        cvt = effective_cvt(r[10])
        c1 = round(float(r[4]) if float(r[4]) > 0 else float(r[6]), 2)
        c2 = round(float(r[5]) if float(r[5]) > 0 else float(r[7]), 3)
        if cvt > 1 and c1 > 0 and c2 == 0:
            c2 = calc_level2_unit(c1, cvt)
        p1 = round(float(r[8]), 2)
        p2 = round(float(r[9]), 3)
        if cvt > 1 and p1 > 0 and p2 == 0:
            p2 = calc_level2_unit(p1, cvt)
        results.append({
            "code": r[0],
            "name": r[1],
            "unit": r[2],
            "unit2": r[3],
            "conv_qty": cvt,
            "cost1": c1,
            "cost2": c2,
            "price1": p1,
            "price2": p2,
        })
    return results


def lookup_companies(db: Session, search: str | None = None, limit: int = 50) -> list[dict]:
    """Lookup companies from BIKCDE where CIDCDE = 'CM'."""
    query_sql = '''
        SELECT TRIM("CNOCDE") AS code, TRIM(COALESCE("TNMCDE", '')) AS name
        FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'CM' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
    '''
    params: dict = {}
    if search and search.strip():
        s = search.strip()
        query_sql += '''
            AND ("CNOCDE" ILIKE :s OR "TNMCDE" ILIKE :s)
            ORDER BY 
                (CASE 
                    WHEN UPPER(TRIM("CNOCDE")) = UPPER(:exact) THEN 1
                    WHEN UPPER(TRIM("CNOCDE")) LIKE UPPER(:prefix) THEN 2
                    ELSE 3
                END),
                (CASE WHEN TRIM("CNOCDE") ~ '^[0-9]' THEN 2 ELSE 1 END),
                (CASE WHEN TRIM("CNOCDE") ~ '^[0-9]+$' THEN LPAD(TRIM("CNOCDE"), 10, '0') ELSE TRIM("CNOCDE") END) ASC
        '''
        params["s"] = f"%{s}%"
        params["exact"] = s
        params["prefix"] = f"{s}%"
    else:
        query_sql += '''
            ORDER BY (CASE WHEN TRIM("CNOCDE") ~ '^[0-9]' THEN 2 ELSE 1 END),
                     (CASE WHEN TRIM("CNOCDE") ~ '^[0-9]+$' THEN LPAD(TRIM("CNOCDE"), 10, '0') ELSE TRIM("CNOCDE") END) ASC
        '''
    query_sql += ' LIMIT :limit'
    params["limit"] = limit
    rows = db.execute(text(query_sql), params).fetchall()
    return [{"code": r[0], "name": r[1]} for r in rows]


def lookup_warehouses(db: Session, search: str | None = None, limit: int = 50) -> list[dict]:
    """Lookup warehouses from BIKCDE where CIDCDE = 'WH'."""
    query_sql = '''
        SELECT TRIM("CNOCDE") AS code, TRIM(COALESCE("TNMCDE", '')) AS name
        FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'WH' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
    '''
    params: dict = {}
    if search and search.strip():
        s = search.strip()
        query_sql += '''
            AND ("CNOCDE" ILIKE :s OR "TNMCDE" ILIKE :s)
            ORDER BY 
                (CASE 
                    WHEN UPPER(TRIM("CNOCDE")) = UPPER(:exact) THEN 1
                    WHEN UPPER(TRIM("CNOCDE")) LIKE UPPER(:prefix) THEN 2
                    ELSE 3
                END),
                (CASE WHEN TRIM("CNOCDE") ~ '^[0-9]' THEN 2 ELSE 1 END),
                (CASE WHEN TRIM("CNOCDE") ~ '^[0-9]+$' THEN LPAD(TRIM("CNOCDE"), 10, '0') ELSE TRIM("CNOCDE") END) ASC
        '''
        params["s"] = f"%{s}%"
        params["exact"] = s
        params["prefix"] = f"{s}%"
    else:
        query_sql += '''
            ORDER BY (CASE WHEN TRIM("CNOCDE") ~ '^[0-9]' THEN 2 ELSE 1 END),
                     (CASE WHEN TRIM("CNOCDE") ~ '^[0-9]+$' THEN LPAD(TRIM("CNOCDE"), 10, '0') ELSE TRIM("CNOCDE") END) ASC
        '''
    query_sql += ' LIMIT :limit'
    params["limit"] = limit
    rows = db.execute(text(query_sql), params).fetchall()
    return [{"code": r[0], "name": r[1]} for r in rows]


def lookup_banks(db: Session, search: str | None = None, limit: int = 50) -> list[dict]:
    """Lookup banks from BIKCDE where CIDCDE = 'BK'."""
    query_sql = '''
        SELECT TRIM("CNOCDE") AS code, TRIM(COALESCE("TNMCDE", '')) AS name
        FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'BK' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
    '''
    params: dict = {}
    if search and search.strip():
        s = search.strip()
        query_sql += '''
            AND ("CNOCDE" ILIKE :s OR "TNMCDE" ILIKE :s)
            ORDER BY 
                (CASE 
                    WHEN UPPER(TRIM("CNOCDE")) = UPPER(:exact) THEN 1
                    WHEN UPPER(TRIM("CNOCDE")) LIKE UPPER(:prefix) THEN 2
                    ELSE 3
                END),
                (CASE WHEN TRIM("CNOCDE") ~ '^[0-9]' THEN 2 ELSE 1 END),
                (CASE WHEN TRIM("CNOCDE") ~ '^[0-9]+$' THEN LPAD(TRIM("CNOCDE"), 10, '0') ELSE TRIM("CNOCDE") END) ASC
        '''
        params["s"] = f"%{s}%"
        params["exact"] = s
        params["prefix"] = f"{s}%"
    else:
        query_sql += '''
            ORDER BY (CASE WHEN TRIM("CNOCDE") ~ '^[0-9]' THEN 2 ELSE 1 END),
                     (CASE WHEN TRIM("CNOCDE") ~ '^[0-9]+$' THEN LPAD(TRIM("CNOCDE"), 10, '0') ELSE TRIM("CNOCDE") END) ASC
        '''
    query_sql += ' LIMIT :limit'
    params["limit"] = limit
    rows = db.execute(text(query_sql), params).fetchall()
    return [{"code": r[0], "name": r[1]} for r in rows]



def lookup_colors(db: Session, search: str | None = None, limit: int = 50) -> list[dict]:
    """Lookup colors from BIKCDE where CIDCDE = 'IC'."""
    query_sql = '''
        SELECT TRIM("CNOCDE") AS code, TRIM(COALESCE("TNMCDE", '')) AS name
        FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'IC' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
    '''
    params: dict = {}
    if search and search.strip():
        s = search.strip()
        query_sql += '''
            AND ("CNOCDE" ILIKE :s OR "TNMCDE" ILIKE :s)
            ORDER BY 
                (CASE 
                    WHEN UPPER(TRIM("CNOCDE")) = UPPER(:exact) THEN 1
                    WHEN UPPER(TRIM("CNOCDE")) LIKE UPPER(:prefix) THEN 2
                    ELSE 3
                END),
                (CASE WHEN TRIM("CNOCDE") ~ '^[0-9]' THEN 2 ELSE 1 END),
                (CASE WHEN TRIM("CNOCDE") ~ '^[0-9]+$' THEN LPAD(TRIM("CNOCDE"), 10, '0') ELSE TRIM("CNOCDE") END) ASC
        '''
        params["s"] = f"%{s}%"
        params["exact"] = s
        params["prefix"] = f"{s}%"
    else:
        query_sql += '''
            ORDER BY (CASE WHEN TRIM("CNOCDE") ~ '^[0-9]' THEN 2 ELSE 1 END),
                     (CASE WHEN TRIM("CNOCDE") ~ '^[0-9]+$' THEN LPAD(TRIM("CNOCDE"), 10, '0') ELSE TRIM("CNOCDE") END) ASC
        '''
    query_sql += ' LIMIT :limit'
    params["limit"] = limit
    rows = db.execute(text(query_sql), params).fetchall()
    return [{"code": r[0], "name": r[1]} for r in rows]


def lookup_chassis(db: Session, search: str | None = None, limit: int = 50) -> list[dict]:
    """Lookup chassis/frame numbers from BIKSTY (SERSTY + TCUSTY)."""
    query_sql = '''
        SELECT TRIM("SERSTY") AS code, TRIM(COALESCE("TCUSTY", '')) AS name
        FROM iszdta."BIKSTY"
        WHERE "SERSTY" IS NOT NULL AND TRIM("SERSTY") != ''
    '''
    params: dict = {}
    if search and search.strip():
        s = search.strip()
        query_sql += '''
            AND ("SERSTY" ILIKE :s OR "TCUSTY" ILIKE :s)
            ORDER BY 
                (CASE 
                    WHEN UPPER(TRIM("SERSTY")) = UPPER(:exact) THEN 1
                    WHEN UPPER(TRIM("SERSTY")) LIKE UPPER(:prefix) THEN 2
                    ELSE 3
                END),
                "SERSTY" ASC
        '''
        params["s"] = f"%{s}%"
        params["exact"] = s
        params["prefix"] = f"{s}%"
    else:
        query_sql += ' ORDER BY "SERSTY" ASC'

    query_sql += ' LIMIT :limit'
    params["limit"] = limit
    rows = db.execute(text(query_sql), params).fetchall()
    return [{"code": r[0], "name": r[1]} for r in rows]


def lookup_customers(db: Session, search: str | None = None, limit: int = 30) -> list[dict]:
    """Autocomplete search for customers from BIKMAS (บุคคลธรรมดา 1-xxxxxx) + BIKCM1 (นิติบุคคล 2-xxxxxx)."""
    from app.api.shared.customer_master import fetch_master_customers

    rows, _ = fetch_master_customers(
        db,
        search=search,
        customer_group="ALL",
        limit=limit,
        offset=0,
        include_credit=False,
    )
    return [{"code": r["customer_code"], "name": r["customer_name"]} for r in rows]


def lookup_vendors(db: Session, search: str | None = None, limit: int = 30) -> list[dict]:
    """Fast autocomplete search for vendors from BIKVM1 (Vendor No + Vendor Name) with relevance priority."""
    query_sql = '''
        SELECT TRIM("VNOVM1") AS code, TRIM(COALESCE("TNMVM1", '')) AS name
        FROM iszdta."BIKVM1"
    '''
    params: dict = {}
    if search and search.strip():
        s = search.strip()
        query_sql += '''
            WHERE "VNOVM1" ILIKE :s OR "TNMVM1" ILIKE :s
            ORDER BY 
                (CASE 
                    WHEN UPPER(TRIM("VNOVM1")) = UPPER(:exact) THEN 1
                    WHEN UPPER(TRIM("VNOVM1")) LIKE UPPER(:prefix) THEN 2
                    WHEN UPPER(TRIM("VNOVM1")) LIKE UPPER(:s) THEN 3
                    WHEN UPPER(TRIM(COALESCE("TNMVM1", ''))) LIKE UPPER(:prefix) THEN 4
                    ELSE 5
                END),
                (CASE WHEN TRIM("VNOVM1") ~ '^[0-9]' THEN 2 ELSE 1 END),
                (CASE WHEN TRIM("VNOVM1") ~ '^[0-9]+$' THEN LPAD(TRIM("VNOVM1"), 20, '0') ELSE TRIM("VNOVM1") END) ASC
        '''
        params["s"] = f"%{s}%"
        params["exact"] = s
        params["prefix"] = f"{s}%"
    else:
        query_sql += '''
            ORDER BY (CASE WHEN TRIM("VNOVM1") ~ '^[0-9]' THEN 2 ELSE 1 END),
                     (CASE WHEN TRIM("VNOVM1") ~ '^[0-9]+$' THEN LPAD(TRIM("VNOVM1"), 20, '0') ELSE TRIM("VNOVM1") END) ASC
        '''
    query_sql += ' LIMIT :limit'
    params["limit"] = limit
    rows = db.execute(text(query_sql), params).fetchall()
    return [{"code": r[0], "name": r[1]} for r in rows]



def get_customer_sales_target(db: Session, company: str, branch: str, year: int, product_type: str, customer_no: str) -> SetupCustomerSalesTarget | None:
    return db.get(SetupCustomerSalesTarget, (company, branch, product_type, customer_no))


def create_customer_sales_target(db: Session, data: SetupCustomerSalesTargetCreate, user: str = "SYSTEM") -> SetupCustomerSalesTarget:
    obj = SetupCustomerSalesTarget(**data.model_dump(), created_by=user)
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


def update_customer_sales_target(
    db: Session, company: str, branch: str, year: int, product_type: str, customer_no: str,
    data: SetupCustomerSalesTargetUpdate, user: str = "SYSTEM"
) -> SetupCustomerSalesTarget | None:
    obj = db.get(SetupCustomerSalesTarget, (company, branch, product_type, customer_no))
    if not obj:
        return None
    for key, value in data.model_dump(exclude_unset=True).items():
        safe_setattr(obj, key, value)
    obj.modified_by = user
    db.commit()
    db.refresh(obj)
    return obj


def delete_customer_sales_target(db: Session, company: str, branch: str, year: int, product_type: str, customer_no: str) -> bool:
    obj = db.get(SetupCustomerSalesTarget, (company, branch, product_type, customer_no))
    if not obj:
        return False
    db.delete(obj)
    db.commit()
    return True



# ── SSM170: Opening Inventory / Stock On-Hand (AS/400 BIKIM1) ─────────────────

def get_all_opening_inventory(
    db: Session,
    company: str | None = None,
    branch: str | None = None,
    year: int | None = None,
    whs_code: str | None = None,
    search: str | None = None,
    page: int = 1,
    page_size: int = 50,
) -> tuple[int, list[SetupOpeningInventory]]:
    stmt = select(SetupOpeningInventory)
    if company:
        stmt = stmt.where(SetupOpeningInventory.company == company)
    if whs_code:
        stmt = stmt.where(SetupOpeningInventory.whs_code == whs_code)
    if search:
        stmt = stmt.where(
            or_(
                SetupOpeningInventory.item_no.ilike(f"%{search}%"),
                SetupOpeningInventory.whs_code.ilike(f"%{search}%"),
                SetupOpeningInventory.frame_no.ilike(f"%{search}%"),
            )
        )
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    # AS/400 EBCDIC Collation
    stmt = stmt.order_by(
        case((SetupOpeningInventory.item_no.op("~")("^[0-9]"), 2), else_=1),
        SetupOpeningInventory.item_no.asc(),
        SetupOpeningInventory.whs_code.asc(),
    )
    stmt = stmt.offset((page - 1) * page_size).limit(page_size)
    items = list(db.scalars(stmt).all())

    # Enrich item names and units from BIKPM1
    if items:
        item_nos = [i.item_no.strip() for i in items if i.item_no]
        if item_nos:
            pm1_rows = db.execute(
                text('SELECT TRIM("ITNPM1"), "TN1PM1", "UT1PM1", "UT2PM1" FROM iszdta."BIKPM1" WHERE TRIM("ITNPM1") IN :nos'),
                {"nos": tuple(item_nos)},
            ).fetchall()
            pm1_map = {r[0]: (r[1].strip() if r[1] else "", r[2].strip() if r[2] else "", r[3].strip() if r[3] else "") for r in pm1_rows}
            for itm in items:
                k = (itm.item_no or "").strip()
                if k in pm1_map:
                    itm.item_name = pm1_map[k][0]
                    itm.unit = pm1_map[k][1]
                    itm.unit2 = pm1_map[k][2]

    return total, items


def get_opening_inventory(
    db: Session, company: str, branch: str, year: int, whs_code: str, item_no: str
) -> SetupOpeningInventory | None:
    return db.scalars(
        select(SetupOpeningInventory)
        .where(
            SetupOpeningInventory.company == company,
            SetupOpeningInventory.whs_code == whs_code,
            SetupOpeningInventory.item_no == item_no,
        )
    ).first()


def create_opening_inventory(db: Session, data: SetupOpeningInventoryCreate, user: str = "SYSTEM") -> SetupOpeningInventory:
    from app.utils.unit_conversion import add_dual_qty, effective_cvt
    cvt_val = db.execute(
        text('SELECT GREATEST(1, COALESCE("CVTPM1", 1)) FROM iszdta."BIKPM1" WHERE TRIM("ITNPM1") = :itn LIMIT 1'),
        {"itn": (data.item_no or "").strip()},
    ).scalar()
    cvt = effective_cvt(cvt_val)
    raw_q1 = data.qty1 if (data.qty1 and data.qty1 > 0) else data.qty
    qty1_val, qty2_val = add_dual_qty(0, 0, raw_q1, data.qty2 or 0, cvt)
    cost1_val = round(float(data.cost1 if (data.cost1 and data.cost1 > 0) else (data.total_amt or (data.unit_cost * qty1_val))), 2)
    obj = SetupOpeningInventory(
        company=data.company,
        whs_code=data.whs_code,
        item_no=data.item_no,
        color_code=data.color_code or "",
        frame_no=data.frame_no or "",
        status=data.status or "A",
        qty1=qty1_val,
        qty2=qty2_val,
        cost1=cost1_val,
        cost2=round(float(data.cost2 or 0), 2) if cvt > 1 else 0.0,
    )
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


def update_opening_inventory(
    db: Session, company: str, branch: str, year: int, whs_code: str, item_no: str,
    data: SetupOpeningInventoryUpdate, user: str = "SYSTEM"
) -> SetupOpeningInventory | None:
    from app.utils.unit_conversion import add_dual_qty, effective_cvt
    obj = get_opening_inventory(db, company, branch, year, whs_code, item_no)
    if not obj:
        return None
    cvt_val = db.execute(
        text('SELECT GREATEST(1, COALESCE("CVTPM1", 1)) FROM iszdta."BIKPM1" WHERE TRIM("ITNPM1") = :itn LIMIT 1'),
        {"itn": (item_no or "").strip()},
    ).scalar()
    cvt = effective_cvt(cvt_val)
    d = data.model_dump(exclude_unset=True)
    if "status" in d and d["status"]:
        obj.status = d["status"]
    q1_new = d.get("qty1") if d.get("qty1") is not None else d.get("qty", obj.qty1)
    q2_new = d.get("qty2") if d.get("qty2") is not None else obj.qty2
    nq1, nq2 = add_dual_qty(0, 0, q1_new, q2_new, cvt)
    obj.qty1 = nq1
    obj.qty2 = nq2
    if "cost1" in d and d["cost1"] is not None:
        obj.cost1 = round(float(d["cost1"]), 2)
    elif "total_amt" in d and d["total_amt"] is not None:
        obj.cost1 = round(float(d["total_amt"]), 2)
    elif "unit_cost" in d and d["unit_cost"] is not None:
        obj.cost1 = round(float(d["unit_cost"]) * float(obj.qty1 or 1), 2)
    if "cost2" in d and d["cost2"] is not None:
        obj.cost2 = round(float(d["cost2"]), 2) if cvt > 1 else 0.0
    db.commit()
    db.refresh(obj)
    return obj


def delete_opening_inventory(
    db: Session, company: str, branch: str, year: int, whs_code: str, item_no: str
) -> bool:
    obj = get_opening_inventory(db, company, branch, year, whs_code, item_no)
    if not obj:
        return False
    db.delete(obj)
    db.commit()
    return True


# ── SSM180: Frame Numbers (AS/400 BIKSTY) ──────────────────────────────────────

def get_all_frame_numbers(
    db: Session,
    company: str | None = None,
    branch: str | None = None,
    allocated: str | None = None,
    sold: str | None = None,
    search: str | None = None,
    page: int = 1,
    page_size: int = 50,
) -> tuple[int, list[SetupFrameNumber]]:
    stmt = select(SetupFrameNumber)
    if search:
        stmt = stmt.where(
            or_(
                SetupFrameNumber.frame_no.ilike(f"%{search}%"),
                SetupFrameNumber.engine_no.ilike(f"%{search}%"),
                SetupFrameNumber.model_name.ilike(f"%{search}%"),
                SetupFrameNumber.model_name_th.ilike(f"%{search}%"),
                SetupFrameNumber.cust_no.ilike(f"%{search}%"),
                SetupFrameNumber.cust_name.ilike(f"%{search}%"),
                SetupFrameNumber.cust_name_th.ilike(f"%{search}%"),
            )
        )
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    # AS/400 EBCDIC Collation
    stmt = stmt.order_by(
        case((SetupFrameNumber.frame_no.op("~")("^[0-9]"), 2), else_=1),
        SetupFrameNumber.frame_no.asc(),
    )
    stmt = stmt.offset((page - 1) * page_size).limit(page_size)
    return total, list(db.scalars(stmt).all())


def get_frame_number(db: Session, company: str, branch: str, frame_no: str) -> SetupFrameNumber | None:
    return db.get(SetupFrameNumber, frame_no)


def create_frame_number(db: Session, data: SetupFrameNumberCreate, user: str = "SYSTEM") -> SetupFrameNumber:
    obj = SetupFrameNumber(
        frame_no=data.frame_no,
        status=data.status or "A",
        engine_no=data.engine_no or data.reg_plate,
        model_name=data.model_name,
        model_name_th=data.model_name_th,
        cust_name=data.cust_name,
        cust_name_th=data.cust_name_th,
        cust_no=data.cust_no,
        acc_code=data.acc_code,
    )
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


def update_frame_number(
    db: Session, company: str, branch: str, frame_no: str,
    data: SetupFrameNumberUpdate, user: str = "SYSTEM"
) -> SetupFrameNumber | None:
    obj = db.get(SetupFrameNumber, frame_no)
    if not obj:
        return None
    d = data.model_dump(exclude_unset=True)
    if "engine_no" in d:
        obj.engine_no = d["engine_no"]
    elif "reg_plate" in d and d["reg_plate"]:
        obj.engine_no = d["reg_plate"]
    if "status" in d and d["status"]:
        obj.status = d["status"]
    if "model_name" in d:
        obj.model_name = d["model_name"]
    if "model_name_th" in d:
        obj.model_name_th = d["model_name_th"]
    if "cust_name" in d:
        obj.cust_name = d["cust_name"]
    if "cust_name_th" in d:
        obj.cust_name_th = d["cust_name_th"]
    if "cust_no" in d:
        obj.cust_no = d["cust_no"]
    if "acc_code" in d:
        obj.acc_code = d["acc_code"]
    db.commit()
    db.refresh(obj)
    return obj


def delete_frame_number(db: Session, company: str, branch: str, frame_no: str) -> bool:
    obj = db.get(SetupFrameNumber, frame_no)
    if not obj:
        return False
    db.delete(obj)
    db.commit()
    return True


# ── SSM200: AR Outstanding (AS/400 BIKAM1) ────────────────────────────────────

def get_all_ar_outstanding(
    db: Session,
    company: str | None = None,
    branch: str | None = None,
    year: int | None = None,
    doc_type: str | None = None,
    min_balance: float | None = None,
    non_zero_balance: bool = False,
    search: str | None = None,
    page: int = 1,
    page_size: int = 50,
) -> tuple[int, list[SetupArOutstanding]]:
    stmt = select(SetupArOutstanding)
    if company:
        stmt = stmt.where(SetupArOutstanding.company == company)
    if branch:
        stmt = stmt.where(SetupArOutstanding.branch == branch)
    if year is not None:
        y = year % 100 if year > 99 else year
        stmt = stmt.where(SetupArOutstanding.year_as400 == y)
    if doc_type:
        if "," in doc_type:
            types = [t.strip() for t in doc_type.split(",") if t.strip()]
            stmt = stmt.where(SetupArOutstanding.doc_type.in_(types))
        else:
            stmt = stmt.where(SetupArOutstanding.doc_type == doc_type)
    if non_zero_balance:
        stmt = stmt.where(SetupArOutstanding.balance != 0)
    elif min_balance is not None:
        stmt = stmt.where(SetupArOutstanding.balance > min_balance)
    if search:
        stmt = stmt.where(
            or_(
                SetupArOutstanding.cust_no.ilike(f"%{search}%"),
                SetupArOutstanding.doc_no.ilike(f"%{search}%"),
                SetupArOutstanding.dep_code.ilike(f"%{search}%"),
            )
        )
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    # AS/400 EBCDIC Collation
    stmt = stmt.order_by(
        case((SetupArOutstanding.cust_no.op("~")("^[0-9]"), 2), else_=1),
        SetupArOutstanding.cust_no.asc(),
        case((SetupArOutstanding.doc_no.op("~")("^[0-9]"), 2), else_=1),
        SetupArOutstanding.doc_no.asc(),
    )
    stmt = stmt.offset((page - 1) * page_size).limit(page_size)
    items = list(db.scalars(stmt).all())

    # Enrich customer name from BIKCM1
    if items:
        cust_nos = [i.cust_no.strip() for i in items if i.cust_no]
        if cust_nos:
            cm1_rows = db.execute(
                text('SELECT TRIM("CNOCM1"), "TNMCM1" FROM iszdta."BIKCM1" WHERE TRIM("CNOCM1") IN :nos'),
                {"nos": tuple(cust_nos)},
            ).fetchall()
            cm1_map = {r[0]: (r[1].strip() if r[1] else "") for r in cm1_rows}
            for itm in items:
                k = (itm.cust_no or "").strip()
                if k in cm1_map:
                    itm.cust_name = cm1_map[k]

    return total, items


def get_ar_outstanding_summary(
    db: Session,
    company: str | None = None,
    branch: str | None = None,
    year: int | None = None,
) -> dict:
    stmt = select(
        SetupArOutstanding.doc_type,
        func.count().label("count"),
        func.coalesce(func.sum(SetupArOutstanding.balance), 0).label("balance"),
        func.coalesce(func.sum(SetupArOutstanding.orig_amt), 0).label("orig_amt"),
    ).group_by(SetupArOutstanding.doc_type)
    if company:
        stmt = stmt.where(SetupArOutstanding.company == company)
    if branch:
        stmt = stmt.where(SetupArOutstanding.branch == branch)
    if year is not None:
        y = year % 100 if year > 99 else year
        stmt = stmt.where(SetupArOutstanding.year_as400 == y)
    rows = db.execute(stmt).all()
    by_type: dict = {}
    total_count = 0
    total_balance = 0.0
    for r in rows:
        dt = (r[0] or "").strip()
        cnt = int(r[1])
        bal = float(r[2])
        orig = float(r[3])
        by_type[dt] = {"count": cnt, "balance": bal, "orig_amt": orig}
        total_count += cnt
        total_balance += bal
    return {
        "total": {"count": total_count, "balance": total_balance},
        "by_type": by_type,
    }


def get_ar_outstanding(db: Session, company: str, branch: str, cust_no: str, doc_no: str) -> SetupArOutstanding | None:
    return db.scalars(
        select(SetupArOutstanding)
        .where(
            SetupArOutstanding.company == company,
            SetupArOutstanding.branch == branch,
            SetupArOutstanding.cust_no == cust_no,
            SetupArOutstanding.doc_no == doc_no,
        )
    ).first()


def create_ar_outstanding(db: Session, data: SetupArOutstandingCreate, user: str = "SYSTEM") -> SetupArOutstanding:
    d_type = (data.doc_type or "").strip()
    if not d_type:
        if data.cust_type == "1":
            d_type = "115"
        elif data.cust_type == "2":
            d_type = "125"
        elif data.cust_type == "3":
            d_type = "127"
        else:
            d_type = "125"

    obj = SetupArOutstanding(
        company=data.company,
        branch=data.branch,
        year_as400=26,
        cust_no=data.cust_no,
        doc_type=d_type,
        doc_no=data.doc_no,
        seq=0,
        status=data.status or "A",
        orig_amt=data.orig_amt or 0,
        balance=data.balance or 0,
        currency=data.currency or "THB",
        exchange_rate=data.exchange_rate or 1.0,
        cust_type=data.cust_type or "1",
        dep_code=data.dep_code,
        ship_no=data.ship_no,
        sales_order=data.sales_order or 0,
        serial_no=data.serial_no,
        doc_date_n=int(data.doc_date.strftime("%d%m%y")) if data.doc_date else None,
        due_date_n=int(data.due_date.strftime("%d%m%y")) if data.due_date else None,
    )
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


def update_ar_outstanding(
    db: Session, company: str, branch: str, cust_no: str, doc_no: str,
    data: SetupArOutstandingUpdate, user: str = "SYSTEM"
) -> SetupArOutstanding | None:
    obj = get_ar_outstanding(db, company, branch, cust_no, doc_no)
    if not obj:
        return None
    d = data.model_dump(exclude_unset=True)
    for key, value in d.items():
        safe_setattr(obj, key, value)
    if "doc_date" in d and d["doc_date"]:
        val = d["doc_date"]
        yy = val.year % 100
        obj.doc_date_n = yy * 10000 + val.month * 100 + val.day
    if "due_date" in d and d["due_date"]:
        val = d["due_date"]
        yy = val.year % 100
        obj.due_date_n = yy * 10000 + val.month * 100 + val.day
    db.commit()
    db.refresh(obj)
    return obj


def delete_ar_outstanding(db: Session, company: str, branch: str, cust_no: str, doc_no: str) -> bool:
    obj = get_ar_outstanding(db, company, branch, cust_no, doc_no)
    if not obj:
        return False
    db.delete(obj)
    db.commit()
    return True


# ── SSM210: AR Payment + Receipt ─────────────────────────────────────────────

def _sno_to_atp(sno: str) -> str:
    """
    SSM210 rule: SNO#1 (doc detail type) → ATPAM2/ATPRT2
      01,02,03 → 'D' (Debit — เพิ่มยอดหนี้)
      04,05,06 → 'C' (Credit — ลดยอดหนี้ = รับชำระ)
    """
    return "D" if sno in ("01", "02", "03") else "C"


def get_all_ar_payments(
    db: Session,
    company: str | None = None,
    branch: str | None = None,
    cust_no: str | None = None,
    search: str | None = None,
    page: int = 1,
    page_size: int = 50,
) -> tuple[int, list[SetupArPayment]]:
    stmt = select(SetupArPayment)
    if company:
        stmt = stmt.where(SetupArPayment.company == company)
    if branch:
        stmt = stmt.where(SetupArPayment.branch == branch)
    if cust_no:
        stmt = stmt.where(SetupArPayment.cust_no == cust_no)
    if search:
        stmt = stmt.where(
            or_(
                SetupArPayment.cust_no.ilike(f"%{search}%"),
                cast(SetupArPayment.pay_doc_no_n, String).ilike(f"%{search}%"),  # receipt doc no
                SetupArPayment.note.ilike(f"%{search}%"),
            )
        )
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    # id is a property; order by actual PK columns
    stmt = stmt.order_by(
        SetupArPayment.year_as400.desc(),
        SetupArPayment.pay_doc_no_n,
        SetupArPayment.seq,
    )
    stmt = stmt.offset((page - 1) * page_size).limit(page_size)
    return total, list(db.scalars(stmt).all())


def get_ar_payment(db: Session, id: int) -> SetupArPayment | None:
    # BIKAM2 has composite PK only; no integer id
    return None


def create_ar_payment(
    db: Session,
    data: SetupArPaymentCreate,
    user: str = "SYSTEM",
) -> SetupArPayment:
    """
    SSM210 Business Logic — Post A/R Detail Record To Master File

    Replicates 4 subroutines in 1 transaction:
      1. UPDAM1  → UPDATE iszdta.BIKAM1  (balance +/-, PRCAM1, FLGAM1)
      2. WRTAM2  → INSERT/UPDATE iszdta.BIKAM2  (payment detail)
      3. WRTRT2  → INSERT/UPDATE iszdta.BIKRT2  (receipt master)
      4. UPDAM3  → UPDATE iszdta.BIKAM3 skipped (read-only migrated data)

    doc_detail_type: '01'-'06' maps ATPAM2/ATPRT2 to D or C.
    """
    sno = data.doc_detail_type or "04"   # default = รับเงินจากการขาย
    atp = _sno_to_atp(sno)               # 'D' or 'C'
    amount = Decimal(str(data.pay_amt or 0))

    # ─────────────────────────────────────────────────────────────────
    # STEP 1: UPDAM1 — ค้น invoice จาก BIKAM1 แล้ว UPDATE ยอดคงเหลือ
    # ตาม AS/400: KAM12 CHAIN RAM12 (KYARAM/KCMPAM/KBRNAM/KDCDAM/KDNOAM/KSEQAM)
    # ใช้ query แทน db.get() เพื่อรับมือ DNOAM1 ที่มี leading space ต่างกัน
    # ─────────────────────────────────────────────────────────────────
    if not (data.inv_doc_type and data.inv_doc_no):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="กรุณาระบุเอกสารใบกำกับภาษีที่ต้องการตัดยอด (inv_doc_type และ inv_doc_no)"
        )

    invoice: SetupArOutstanding | None = None
    inv_doc_no_stripped = (data.inv_doc_no or "").strip()
    invoice = db.scalars(
        select(SetupArOutstanding).where(
            SetupArOutstanding.company    == data.company,
            SetupArOutstanding.branch     == data.branch,
            SetupArOutstanding.year_as400 == (data.inv_year if data.inv_year is not None else year_as400),
            SetupArOutstanding.doc_type   == data.inv_doc_type,
            func.trim(SetupArOutstanding.doc_no) == inv_doc_no_stripped,
        )
    ).first()

    # ถ้าหาไม่เจอ และมี inv_cust_no ลองค้นอีกครั้ง
    if invoice is None and data.inv_cust_no:
        invoice = db.scalars(
            select(SetupArOutstanding).where(
                SetupArOutstanding.company    == data.company,
                SetupArOutstanding.branch     == data.branch,
                SetupArOutstanding.cust_no    == data.inv_cust_no,
                SetupArOutstanding.doc_type   == data.inv_doc_type,
                func.trim(SetupArOutstanding.doc_no) == inv_doc_no_stripped,
            )
        ).first()

    if invoice is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"ไม่พบข้อมูลใบกำกับภาษีประเภท {data.inv_doc_type} เลขที่ {data.inv_doc_no} ใน BIKAM1"
        )

    if invoice is not None:
        bal    = Decimal(str(invoice.balance or 0))
        bal_cy = Decimal(str(invoice.bal_cy or 0))
        if atp == "D":     # Debit — เพิ่มยอดหนี้ (01/02/03)
            bal    += amount
            bal_cy += amount
        else:              # Credit — ลดยอดหนี้ = รับชำระ (04/05/06)
            bal    -= amount
            bal_cy -= amount
        invoice.balance   = float(bal)
        invoice.bal_cy    = float(bal_cy)
        invoice.mod_flag  = "Y"                     # FLGAM1 = 'Y'
        invoice.proc_flag = "P" if bal <= 0 else "U"  # PRCAM1: P=Paid U=Unpaid

    # ─────────────────────────────────────────────────────────────────
    # STEP 2: WRTAM2 — บันทึก BIKAM2 (payment detail)
    # ─────────────────────────────────────────────────────────────────
    # วันที่ชำระ → AS/400 YYMMDD numeric (SDTE = SYY*10000 + SMM*100 + SDD)
    pay_date_n: int = 0
    if data.pay_date:
        d = data.pay_date
        yy = d.year % 100
        pay_date_n = yy * 10000 + d.month * 100 + d.day

    # YARAM2 = year from payment date (2-digit)
    year_as400 = (data.pay_date.year % 100) if data.pay_date else 0

    # DNOAM2 = DECIMAL(6,0) — ต้องเป็น numeric
    pay_doc_no_n = int(data.pay_doc_no or 0) if data.pay_doc_no else 0

    # Lookup existing BIKAM2 by composite PK: (CMPAM2, BRNAM2, YARAM2, RDCAM2, RDNAM2, RSQAM2)
    inv_doc_type_key = (data.inv_doc_type or "").strip()
    inv_doc_no_key = (data.inv_doc_no or "").ljust(30)[:30]
    inv_seq_key = data.inv_seq or 0
    am2_pk = (
        data.company,
        data.branch,
        year_as400,
        inv_doc_type_key,
        inv_doc_no_key,
        inv_seq_key,
    )
    existing_am2 = db.get(SetupArPayment, am2_pk)

    # Fields copied from BIKAM1 → BIKAM2 (WRTAM2 subroutine)
    # ตาม AS/400 source บรรทัด 1309-1349:
    #   CNOAM2←CNOAM1, RDTAM2←IDTAM1, RDCAM2←DCDAM1, RDNAM2←DNOAM1, RSQAM2←SEQAM1
    #   PRTAM2←PRTAM1, DEPAM2←DEPAM1, REGAM2←REGAM1, AREAM2←AREAM1, SUBAM2←SUBAM1
    #   AMPAM2←AMPAM1, CTPAM2←CTPAM1, DTLAM2←DTLAM1, BILAM2←BILAM1, CDTAM2←CDTAM1
    #   PAYAM2←PAYAM1, BNKAM2←BNKAM1, NTEAM2←NTEAM1, NTPAM2←NTYAM1, ABBAM2←ABBAM1
    #   DDTAM2←DDTAM1, SERAM2←SERAM1
    # RDCAM2 (inv_doc_type) is NOT NULL — ต้องมีค่าเสมอ
    def _am2_fields_from_inv(inv: SetupArOutstanding | None) -> dict:
        # หาก invoice ไม่พบ ให้ใช้ข้อมูลจาก data payload แทน
        # เพื่อป้องกัน NOT NULL violation บน RDCAM2
        if inv is None:
            return {
                "inv_doc_type": (data.inv_doc_type or "").strip() or "",  # RDCAM2 — NOT NULL
                "inv_doc_no":   (data.inv_doc_no or "").ljust(30)[:30],   # RDNAM2
                "inv_seq":      data.inv_seq or 0,                         # RSQAM2
            }
        return {
            "cust_no":      inv.cust_no,
            "dep_code":     inv.dep_code,
            "part_type":    inv.part_type,
            "inv_doc_type": (inv.doc_type or ""),            # RDCAM2 ← DCDAM1
            "inv_doc_no":   (inv.doc_no or "").ljust(30)[:30],  # RDNAM2 ← DNOAM1 (MOVEL)
            "inv_seq":      inv.seq,                          # RSQAM2 ← SEQAM1
            "receipt_date_n": inv.doc_date_n,                 # RDTAM2 ← IDTAM1
            "reg_code":     inv.reg_code,
            "area_code":    inv.area_code,
            "sub_code":     inv.sub_code,
            "amp_code":     inv.amp_code,
            "ctp_code":     inv.ctp_code,
            "dtl_code":     inv.dtl_code,
            "bil_code":     inv.bil_code,
            "cdt_date_n":   inv.cdt_date_n,
            "pay_method":   inv.pay_method,
            "bank_code":    inv.bank_code,
            "note":         inv.note,
            "note_type":    inv.note_type,
            "abb_code":     inv.abb_code,
            "due_date_n":   inv.due_date_n,
            "cheque_no":    inv.serial_no,   # SERAM2 ← SERAM1 (SetupArPayment.cheque_no)
        }

    inv_fields = _am2_fields_from_inv(invoice)

    if existing_am2:
        # N51 branch — UPDATE
        existing_am2.status     = "A"
        existing_am2.acc_type   = atp
        existing_am2.pay_amt    = float(amount)
        existing_am2.adj_amt    = float(amount)
        existing_am2.pay_date_n = pay_date_n
        for k, v in inv_fields.items():
            safe_setattr(existing_am2, k, v)
        ar_payment = existing_am2
    else:
        # 51 branch — WRITE (new)
        ar_payment = SetupArPayment(
            company      = data.company,
            branch       = data.branch,
            year_as400   = year_as400,
            inv_doc_type = inv_doc_type_key,
            inv_doc_no   = inv_doc_no_key,
            inv_seq      = inv_seq_key,
            pay_doc_type = data.pay_doc_type or "",
            pay_doc_no_n = pay_doc_no_n,
            seq          = data.seq or 0,
            status       = "A",
            acc_type     = atp,
            pay_amt      = float(amount),
            adj_amt      = float(amount),
            pay_date_n   = pay_date_n,
            cust_no      = inv_fields.get("cust_no") or data.cust_no,
            **{k: v for k, v in inv_fields.items() if k not in ("cust_no", "inv_doc_type", "inv_doc_no", "inv_seq")},
        )
        db.add(ar_payment)

    # ─────────────────────────────────────────────────────────────────
    # STEP 3: WRTRT2 — บันทึก BIKRT2 (receipt master) — same PK as BIKAM2
    # NOTE: field names differ: PINRT2←PAYAM1, BAKRT2←BNKAM1, NOTRT2←NTEAM1
    # ─────────────────────────────────────────────────────────────────
    # Fields copied from BIKAM1 → BIKRT2 (WRTRT2 subroutine)
    # ตาม AS/400 source บรรทัด 1368-1408:
    #   CNORT2←CNOAM1, RDTRT2←IDTAM1, RDCRT2←DCDAM1, RDNRT2←DNOAM1, RSQRT2←SEQAM1
    #   DEPRT2←DEPAM1, REGRT2←REGAM1, ARERT2←AREAM1, SUBRT2←SUBAM1
    #   AMPRT2←AMPAM1, CTPRT2←CTPAM1
    #   PINRT2←PAYAM1 (ชื่อต่างจาก BIKAM2!), BAKRT2←BNKAM1, NOTRT2←NTEAM1, NTYRT2←NTYAM1
    #   DDTRT2←DDTAM1
    #   DTLAM1/BILAM1/CDTAM1/ABBAM1/SERAM1 ถูก comment out ใน AS/400 — ไม่คัดลอก
    def _rt2_fields_from_inv(inv: SetupArOutstanding | None) -> dict:
        if inv is None:
            # ต้องมี inv_doc_type เพื่อป้องกัน NOT NULL บน RDCRT2 (ถ้ามี constraint)
            return {
                "inv_doc_type": (data.inv_doc_type or "").strip() or "",
                "inv_doc_no":   (data.inv_doc_no or "").ljust(30)[:30],
                "inv_seq":      data.inv_seq or 0,
            }
        return {
            "cust_no":      inv.cust_no,
            "dep_code":     inv.dep_code,
            "inv_doc_type": (inv.doc_type or ""),            # RDCRT2 ← DCDAM1
            "inv_doc_no":   (inv.doc_no or "").ljust(30)[:30],  # RDNRT2 ← DNOAM1 (MOVEL)
            "inv_seq":      inv.seq,                          # RSQRT2 ← SEQAM1
            "inv_date_n":   inv.doc_date_n,                   # RDTRT2 ← IDTAM1
            "reg_code":     inv.reg_code,
            "area_code":    inv.area_code,
            "sub_code":     inv.sub_code,
            "amp_code":     inv.amp_code,
            "ctp_code":     inv.ctp_code,
            "due_date_n":   inv.due_date_n,
            "pay_method":   inv.pay_method,   # PAYAM1 → PINRT2
            "bank_code":    inv.bank_code,    # BNKAM1 → BAKRT2
            "note":         inv.note,         # NTEAM1 → NOTRT2
            "note_type":    inv.note_type,
            # DTLAM1/BILAM1/CDTAM1/ABBAM1/SERAM1 NOT copied to RT2 (commented out in AS/400 source)
        }

    rt2_fields = _rt2_fields_from_inv(invoice)
    rt2_pk = (
        year_as400,
        data.company,
        data.branch,
        data.pay_doc_type or "",
        pay_doc_no_n,
        data.seq or 0,
    )
    existing_rt2 = db.get(ArReceipt, rt2_pk)

    if existing_rt2:
        # N51 branch — UPDATE
        existing_rt2.status     = "A"
        existing_rt2.acc_type   = atp
        existing_rt2.pay_amt    = float(amount)
        existing_rt2.pay_date_n = pay_date_n
        for k, v in rt2_fields.items():
            safe_setattr(existing_rt2, k, v)
    else:
        # 51 branch — WRITE (new)
        receipt = ArReceipt(
            year_as400   = year_as400,
            company      = data.company,
            branch       = data.branch,
            pay_doc_type = data.pay_doc_type or "",
            pay_doc_no_n = pay_doc_no_n,
            seq          = data.seq or 0,
            status       = "A",
            acc_type     = atp,
            pay_amt      = float(amount),
            pay_date_n   = pay_date_n,
            cust_no      = rt2_fields.get("cust_no") or data.cust_no,
            **{k: v for k, v in rt2_fields.items() if k != "cust_no"},
        )
        db.add(receipt)

    # STEP 4: UPDAM3 skipped — BIKAM3 accumulated totals ไม่อยู่ใน scope Setup module

    try:
        db.commit()
    except IntegrityError as e:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"ไม่สามารถบันทึกได้เนื่องจากข้อมูลซ้ำซ้อน: {e.orig if hasattr(e, 'orig') else str(e)}"
        )
    db.refresh(ar_payment)
    return ar_payment


def update_ar_payment(
    db: Session, id: int, data: SetupArPaymentUpdate, user: str = "SYSTEM"
) -> SetupArPayment | None:
    # BIKAM2 uses composite PK; simple int-id update not supported
    return None


def delete_ar_payment(db: Session, id: int) -> bool:
    return False




# ── SSM220: AP Outstanding ────────────────────────────────────────────────────

def get_all_ap_outstanding(
    db: Session,
    company: str | None = None,
    branch: str | None = None,
    year: int | None = None,
    vend_no: str | None = None,
    search: str | None = None,
    page: int = 1,
    page_size: int = 50,
) -> tuple[int, list[SetupApOutstanding]]:
    stmt = select(SetupApOutstanding)
    if company:
        stmt = stmt.where(SetupApOutstanding.company == company)
    if branch:
        stmt = stmt.where(SetupApOutstanding.branch == branch)
    if year:
        # year_as400 is 2-digit AS/400 year (e.g. 68 for 2568)
        # Convert Thai year to Western year if input is BE
        query_year = year
        if query_year > 50:
            query_year -= 43
        stmt = stmt.where(SetupApOutstanding.year_as400 == query_year)
    if vend_no:
        stmt = stmt.where(SetupApOutstanding.vend_no.ilike(f"%{vend_no}%"))
    if search:
        stmt = stmt.where(
            SetupApOutstanding.vend_no.ilike(f"%{search}%")
        )
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    stmt = stmt.order_by(SetupApOutstanding.vend_no, SetupApOutstanding.doc_no)
    stmt = stmt.offset((page - 1) * page_size).limit(page_size)
    return total, list(db.scalars(stmt).all())


def get_ap_outstanding(db: Session, company: str, branch: str, vend_no: str, doc_no: str) -> SetupApOutstanding | None:
    return db.scalars(
        select(SetupApOutstanding)
        .where(
            SetupApOutstanding.company == company,
            SetupApOutstanding.branch == branch,
            func.trim(SetupApOutstanding.vend_no) == vend_no.strip(),
            func.trim(SetupApOutstanding.doc_no) == doc_no.strip(),
        )
    ).first()


def create_ap_outstanding(db: Session, data: SetupApOutstandingCreate, user: str = "SYSTEM") -> SetupApOutstanding:
    d = data.model_dump()
    d.pop("vend_name", None)
    if "chassis_no" in d:
        chassis = d.pop("chassis_no")
        if chassis:
            d["serial_no"] = chassis
    if not d.get("year_as400"):
        if d.get("doc_date"):
            d["year_as400"] = d["doc_date"].year % 100
        else:
            d["year_as400"] = datetime.now().year % 100
    if d.get("seq") is None:
        d["seq"] = 0
    if d.get("doc_date"):
        val = d["doc_date"]
        yy = val.year % 100
        d["doc_date_n"] = yy * 10000 + val.month * 100 + val.day
    if d.get("due_date"):
        val = d["due_date"]
        yy = val.year % 100
        d["due_date_n"] = yy * 10000 + val.month * 100 + val.day
    d["proc_flag"] = "U"
    d["status"] = d.get("status") or "A"
    d["currency"] = "THB"
    d.pop("doc_date", None)
    d.pop("due_date", None)
    obj = SetupApOutstanding(**d)
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


def update_ap_outstanding(
    db: Session, company: str, branch: str, vend_no: str, doc_no: str,
    data: SetupApOutstandingUpdate, user: str = "SYSTEM"
) -> SetupApOutstanding | None:
    obj = get_ap_outstanding(db, company, branch, vend_no, doc_no)
    if not obj:
        return None
    d = data.model_dump(exclude_unset=True)
    d.pop("vend_name", None)
    if "chassis_no" in d:
        chassis = d.pop("chassis_no")
        obj.serial_no = chassis
    for key, value in d.items():
        if key in ("doc_date", "due_date"):
            continue
        safe_setattr(obj, key, value)
    if "doc_date" in d and d["doc_date"]:
        val = d["doc_date"]
        yy = val.year % 100
        obj.doc_date_n = yy * 10000 + val.month * 100 + val.day
    if "due_date" in d and d["due_date"]:
        val = d["due_date"]
        yy = val.year % 100
        obj.due_date_n = yy * 10000 + val.month * 100 + val.day
    db.commit()
    db.refresh(obj)
    return obj


def delete_ap_outstanding(db: Session, company: str, branch: str, vend_no: str, doc_no: str) -> bool:
    obj = get_ap_outstanding(db, company, branch, vend_no, doc_no)
    if not obj:
        return False
    db.delete(obj)
    db.commit()
    return True


# ── SSM230: AP Payment ────────────────────────────────────────────────────────

def get_all_ap_payments(
    db: Session,
    company: str | None = None,
    branch: str | None = None,
    vend_no: str | None = None,
    search: str | None = None,
    page: int = 1,
    page_size: int = 50,
) -> tuple[int, list[SetupApPayment]]:
    stmt = select(SetupApPayment)
    if company:
        stmt = stmt.where(SetupApPayment.company == company)
    if branch:
        stmt = stmt.where(SetupApPayment.branch == branch)
    if vend_no:
        stmt = stmt.where(SetupApPayment.vend_no == vend_no)
    if search:
        # doc_no, pay_doc_no are properties; filter on actual columns only
        stmt = stmt.where(SetupApPayment.vend_no.ilike(f"%{search}%"))
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    # id is a property; order by actual columns
    stmt = stmt.order_by(SetupApPayment.year_as400.desc(), SetupApPayment.pay_doc_no_n.desc(), SetupApPayment.seq)
    stmt = stmt.offset((page - 1) * page_size).limit(page_size)
    return total, list(db.scalars(stmt).all())


def parse_ap_payment_id(id_str: str) -> tuple[str, int, str, int, int] | None:
    try:
        parts = id_str.split("-")
        if len(parts) == 5:
            # company, year_as400, doc_type, doc_no_n, seq
            return parts[0], int(parts[1]), parts[2], int(parts[3]), int(parts[4])
    except Exception:
        pass
    return None


def get_ap_payment(db: Session, id_str: str) -> SetupApPayment | None:
    parsed = parse_ap_payment_id(id_str)
    if not parsed:
        return None
    company, year_as400, doc_type, doc_no_n, seq = parsed
    return db.scalars(
        select(SetupApPayment)
        .where(
            SetupApPayment.company == company,
            SetupApPayment.year_as400 == year_as400,
            SetupApPayment.pay_doc_type == doc_type,
            SetupApPayment.pay_doc_no_n == doc_no_n,
            SetupApPayment.seq == seq
        )
    ).first()


def create_ap_payment(
    db: Session,
    data: SetupApPaymentCreate,
    user: str = "SYSTEM",
) -> SetupApPayment:
    """
    SSM230 Business Logic — Post A/P Detail Record To Master File
    Replicates 3 updates:
      1. UPDATE iszdta.BIKYM1 (balance, status)
      2. INSERT/UPDATE iszdta.BIKYM2 (payment detail)
      3. INSERT/UPDATE iszdta.BIKST2 (voucher master)
    """
    amount = Decimal(str(data.pay_amt or 0))

    # ─────────────────────────────────────────────────────────────────
    # STEP 1: UPDYM1 — ค้น invoice จาก BIKYM1 แล้ว UPDATE ยอดคงเหลือ
    # ─────────────────────────────────────────────────────────────────
    invoice: SetupApOutstanding | None = None
    if (data.inv_company and data.inv_branch and data.inv_year is not None
            and data.inv_doc_type and data.inv_doc_no and data.inv_seq is not None):
        invoice = db.scalars(
            select(SetupApOutstanding)
            .where(
                SetupApOutstanding.company == data.inv_company,
                SetupApOutstanding.branch == data.inv_branch,
                SetupApOutstanding.year_as400 == data.inv_year,
                SetupApOutstanding.vend_no == (data.inv_vend_no or ""),
                SetupApOutstanding.doc_type == data.inv_doc_type,
                SetupApOutstanding.doc_no == data.inv_doc_no,
                SetupApOutstanding.seq == data.inv_seq
            )
        ).first()

    if invoice is not None:
        bal = Decimal(str(invoice.balance or 0))
        # Credit/Payment: ลดยอดหนี้คงเหลือ
        bal -= amount
        invoice.balance = float(bal)
        invoice.status = "P" if bal <= 0 else "A"  # P=Paid/Close, A=Active

    # ─────────────────────────────────────────────────────────────────
    # STEP 2: WRTYM2 — บันทึก BIKYM2 (payment detail allocation)
    # ─────────────────────────────────────────────────────────────────
    pay_date_n: int = 0
    if data.pay_date:
        d = data.pay_date
        yy = d.year % 100
        pay_date_n = yy * 10000 + d.month * 100 + d.day

    year_as400 = (data.pay_date.year % 100) if data.pay_date else 0
    pay_doc_no_n = int(data.pay_doc_no or 0) if data.pay_doc_no else 0

    cheque_date_n = 0
    if data.cheque_date:
        cd = data.cheque_date
        cyy = cd.year % 100
        cheque_date_n = cyy * 10000 + cd.month * 100 + cd.day

    # Lookup existing BIKYM2 by composite PK
    existing_ym2 = db.scalars(
        select(SetupApPayment)
        .where(
            SetupApPayment.company == data.company,
            SetupApPayment.branch == data.branch,
            SetupApPayment.year_as400 == year_as400,
            SetupApPayment.pay_doc_type == data.pay_doc_type,
            SetupApPayment.pay_doc_no_n == pay_doc_no_n,
            SetupApPayment.seq == data.seq
        )
    ).first()

    # Fields copied from BIKYM1 → BIKYM2
    def _ym2_fields_from_inv(inv: SetupApOutstanding | None) -> dict:
        if inv is None:
            return {}
        return {
            "inv_doc_type": inv.doc_type,
            "inv_doc_no":   inv.doc_no,
            "inv_seq":      inv.seq,
            "inv_date_n":   inv.doc_date_n,
            "due_date_n":   inv.due_date_n,
            "dep_code":     inv.dep_code,
            "vtp_code":     inv.vtp_code,
        }

    inv_fields = _ym2_fields_from_inv(invoice)

    if existing_ym2:
        # Update
        existing_ym2.status       = "A"
        existing_ym2.acc_type     = "C" # Credit
        existing_ym2.pay_amt      = float(amount)
        existing_ym2.adj_amt      = float(amount)
        existing_ym2.pay_date_n   = pay_date_n
        existing_ym2.pay_method   = data.pay_method
        existing_ym2.bank_code    = data.bank_code
        existing_ym2.note         = data.note
        existing_ym2.cqd_date_n   = cheque_date_n
        for k, v in inv_fields.items():
            safe_setattr(existing_ym2, k, v)
        ap_payment = existing_ym2
    else:
        # Write (new)
        ap_payment = SetupApPayment(
            year_as400   = year_as400,
            company      = data.company,
            branch       = data.branch,
            pay_doc_type = data.pay_doc_type,
            pay_doc_no_n = pay_doc_no_n,
            seq          = data.seq,
            status       = "A",
            acc_type     = "C",
            pay_amt      = float(amount),
            adj_amt      = float(amount),
            pay_date_n   = pay_date_n,
            vend_no      = data.vend_no or (invoice.vend_no if invoice else None),
            pay_method   = data.pay_method,
            bank_code    = data.bank_code,
            note         = data.note,
            cqd_date_n   = cheque_date_n,
            **inv_fields
        )
        db.add(ap_payment)

    # ─────────────────────────────────────────────────────────────────
    # STEP 3: WRTST2 — บันทึก BIKST2 (payment header voucher master)
    # ─────────────────────────────────────────────────────────────────
    existing_st2 = db.scalars(
        select(SetupApPaymentHeader)
        .where(
            SetupApPaymentHeader.company == data.company,
            SetupApPaymentHeader.branch == data.branch,
            SetupApPaymentHeader.pay_doc_type == data.pay_doc_type,
            SetupApPaymentHeader.pay_doc_no_n == pay_doc_no_n,
            SetupApPaymentHeader.seq == data.seq
        )
    ).first()

    st2_fields = {
        "status":     "A",
        "acc_type":   "C",
        "vend_no":    data.vend_no or (invoice.vend_no if invoice else None),
        "pay_date_n": pay_date_n,
        "pay_amt":    float(amount),
        "pay_method": data.pay_method,
        "bank_code":  data.bank_code,
        "note":       data.note,
        "cheque_date_n": cheque_date_n,
        "chassis_no": invoice.chassis_no if invoice else None,
        "vtp_code":   invoice.vtp_code if invoice else None,
        "dep_code":   invoice.dep_code if invoice else None,
    }

    if existing_st2:
        for k, v in st2_fields.items():
            safe_setattr(existing_st2, k, v)
    else:
        st2_header = SetupApPaymentHeader(
            company      = data.company,
            branch       = data.branch,
            pay_doc_type = data.pay_doc_type,
            pay_doc_no_n = pay_doc_no_n,
            seq          = data.seq,
            **st2_fields
        )
        db.add(st2_header)

    # ─────────────────────────────────────────────────────────────────
    # STEP 4: PREPAYMENT / ADVANCE — ถ้าไม่มีการเลือก invoice
    # ─────────────────────────────────────────────────────────────────
    if invoice is None and amount > 0:
        # สร้างเป็นเอกสารค้างชำระติดลบใน BIKYM1 (Prepayment)
        # เช็คว่ามี record prepayment นี้หรือยัง
        prepayment_no = f"ADV-{data.pay_doc_no}"
        existing_prepayment = db.scalars(
            select(SetupApOutstanding)
            .where(
                SetupApOutstanding.company == data.company,
                SetupApOutstanding.branch == data.branch,
                SetupApOutstanding.year_as400 == year_as400,
                SetupApOutstanding.vend_no == (data.vend_no or ""),
                SetupApOutstanding.doc_type == data.pay_doc_type,
                SetupApOutstanding.doc_no == prepayment_no
            )
        ).first()

        if not existing_prepayment:
            new_prepay = SetupApOutstanding(
                company      = data.company,
                branch       = data.branch,
                year_as400   = year_as400,
                vend_no      = data.vend_no or "",
                doc_type     = data.pay_doc_type,
                doc_no       = prepayment_no,
                seq          = 0,
                status       = "A",
                orig_amt     = float(-amount),
                balance      = float(-amount),
                doc_date_n   = pay_date_n,
                due_date_n   = pay_date_n,
                created_by   = user
            )
            db.add(new_prepay)

    db.commit()
    db.refresh(ap_payment)
    return ap_payment


def update_ap_payment(
    db: Session, id_str: str, data: SetupApPaymentUpdate, user: str = "SYSTEM"
) -> SetupApPayment | None:
    obj = get_ap_payment(db, id_str)
    if not obj:
        return None
    for key, value in data.model_dump(exclude_unset=True).items():
        safe_setattr(obj, key, value)
    obj.modified_by = user
    db.commit()
    db.refresh(obj)
    return obj


def delete_ap_payment(db: Session, id_str: str) -> bool:
    obj = get_ap_payment(db, id_str)
    if not obj:
        return False
    db.delete(obj)
    db.commit()
    return True


# ── SSM250: Input Tax Outstanding ─────────────────────────────────────────────

def get_all_input_tax_outstanding(
    db: Session,
    company: str | None = None,
    branch: str | None = None,
    claimed: str | None = None,
    search: str | None = None,
    page: int = 1,
    page_size: int = 50,
) -> tuple[int, list[SetupInputTaxOutstanding]]:
    stmt = select(SetupInputTaxOutstanding)
    if company:
        stmt = stmt.where(SetupInputTaxOutstanding.company == company)
    if branch:
        stmt = stmt.where(SetupInputTaxOutstanding.branch == branch)
    # claimed is a @property (always 'N'), not a DB column; skip filter
    if search:
        stmt = stmt.where(
            or_(
                # vend_name, doc_no are properties; filter on actual columns
                SetupInputTaxOutstanding.vend_no.ilike(f"%{search}%"),
                SetupInputTaxOutstanding.tax_inv_no.ilike(f"%{search}%"),
            )
        )
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    # doc_date, doc_no are properties; order by actual columns doc_date_n, doc_no_n
    stmt = stmt.order_by(SetupInputTaxOutstanding.doc_date_n.desc(), SetupInputTaxOutstanding.doc_no_n)
    stmt = stmt.offset((page - 1) * page_size).limit(page_size)
    return total, list(db.scalars(stmt).all())


def get_input_tax_outstanding(
    db: Session, company: str, branch: str, vend_no: str, doc_no: str
) -> SetupInputTaxOutstanding | None:
    stmt = select(SetupInputTaxOutstanding).where(
        SetupInputTaxOutstanding.company == company,
        SetupInputTaxOutstanding.branch == branch,
    )
    if vend_no and vend_no.strip():
        stmt = stmt.where(SetupInputTaxOutstanding.vend_no == vend_no.strip())
    clean_doc = doc_no.strip()
    try:
        dno_int = int(clean_doc)
        stmt = stmt.where(
            or_(
                SetupInputTaxOutstanding.doc_no_n == dno_int,
                SetupInputTaxOutstanding.tax_inv_no == clean_doc,
            )
        )
    except ValueError:
        stmt = stmt.where(SetupInputTaxOutstanding.tax_inv_no == clean_doc)
    return db.scalar(stmt)


def create_input_tax_outstanding(
    db: Session, data: SetupInputTaxOutstandingCreate, user: str = "SYSTEM"
) -> SetupInputTaxOutstanding:
    obj = SetupInputTaxOutstanding(**data.model_dump(), created_by=user)
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


def update_input_tax_outstanding(
    db: Session, company: str, branch: str, vend_no: str, doc_no: str,
    data: SetupInputTaxOutstandingUpdate, user: str = "SYSTEM"
) -> SetupInputTaxOutstanding | None:
    obj = get_input_tax_outstanding(db, company, branch, vend_no, doc_no)
    if not obj:
        return None
    for key, value in data.model_dump(exclude_unset=True).items():
        safe_setattr(obj, key, value)
    obj.modified_by = user
    db.commit()
    db.refresh(obj)
    return obj


def delete_input_tax_outstanding(
    db: Session, company: str, branch: str, vend_no: str, doc_no: str
) -> bool:
    obj = get_input_tax_outstanding(db, company, branch, vend_no, doc_no)
    if not obj:
        return False
    db.delete(obj)
    db.commit()
    return True


# ── SSM260: Withdraw Reservation Setup ────────────────────────────────────────

def get_all_reserved_chassis(
    db: Session, search: str | None = None
) -> list[SetupFrameNumber]:
    # Query BIKSTY where CNOSTY (cust_no) is not empty/null
    query = db.query(SetupFrameNumber).filter(
        SetupFrameNumber.cust_no != None,
        SetupFrameNumber.cust_no != ""
    )
    if search:
        query = query.filter(
            or_(
                SetupFrameNumber.frame_no.ilike(f"%{search}%"),
                SetupFrameNumber.cust_no.ilike(f"%{search}%"),
                SetupFrameNumber.cust_name.ilike(f"%{search}%"),
                SetupFrameNumber.cust_name_th.ilike(f"%{search}%")
            )
        )
    return query.order_by(SetupFrameNumber.frame_no).all()


def withdraw_chassis_reservation(
    db: Session, frame_no: str, user: str = "SYSTEM"
) -> SetupFrameNumber | None:
    obj = db.get(SetupFrameNumber, frame_no)
    if not obj:
        return None
    # Release reservation: clear customer fields
    obj.cust_no = ""
    obj.cust_name = ""
    obj.cust_name_th = ""
    db.commit()
    db.refresh(obj)
    return obj


# ── SSM230: AP Outstanding (BIKYM1) ──────────────────────────────────────────────

def get_ap_outstanding_list(
    db: Session,
    company: str,
    branch: str,
    vend_no: str | None = None,
    doc_type: str | None = None,
    page: int = 1,
    page_size: int = 50,
) -> tuple[int, list[SetupApOutstanding]]:
    """SFLDSP equivalent for SSM230 SCRN02 — AP invoices with outstanding balance."""
    stmt = (
        select(SetupApOutstanding)
        .where(
            SetupApOutstanding.company == company,
            SetupApOutstanding.branch == branch,
            SetupApOutstanding.status == "A",
            SetupApOutstanding.balance > 0,
        )
    )
    if vend_no:
        stmt = stmt.where(func.trim(SetupApOutstanding.vend_no) == vend_no.strip())
    if doc_type:
        stmt = stmt.where(func.trim(SetupApOutstanding.doc_type) == doc_type.strip())
    else:
        stmt = stmt.where(func.trim(SetupApOutstanding.doc_type) == "602")

    count_stmt = select(func.count()).select_from(stmt.subquery())
    total: int = db.scalar(count_stmt) or 0
    stmt = stmt.order_by(SetupApOutstanding.year_as400, SetupApOutstanding.vend_no, SetupApOutstanding.doc_no)
    stmt = stmt.offset((page - 1) * page_size).limit(page_size)
    return total, list(db.scalars(stmt).all())


def _year_from_date_n_ap(dt_n: int | None) -> int:
    if not dt_n:
        return 0
    return int(str(int(dt_n)).zfill(6)[0:2])


def create_ap_payment(
    db: Session,
    data: "ApPaymentCreateRequest",
    user: str = "SYSTEM",
) -> dict:
    """
    SSM230 RTN004 — Atomic write: UPDYM1 + WRTYM2 + WRTST2 + UPDYM3.
    บันทึกจ่ายชำระเจ้าหนี้ → เขียน 3 ตาราง พร้อมกัน (BIKYM2, BIKST2, update BIKYM1+BIKYM3).
    """
    company       = data.company
    branch        = data.branch
    vend_no       = data.vend_no.strip()
    doc_type      = data.doc_type
    doc_no_n      = data.doc_no_n
    pay_date_n    = data.pay_date_n
    adjust_amt    = Decimal(str(data.adjust_amt))
    seq           = data.seq
    pay_type      = data.pay_type or ""
    pin_type      = data.pin_type or ""
    bank_code     = data.bank_code or ""
    cheque_no     = data.cheque_no or ""
    cheque_date_n = data.cheque_date_n or 0
    detail_type   = data.detail_type or "04"
    acc_type      = "D" if detail_type in ("01", "02", "03") else "C"

    # ── UPDYM1: update AP outstanding balance ─────────────────────────────
    inv = db.get(
        SetupApOutstanding,
        (company, branch, data.inv_year_as400, vend_no, data.inv_doc_type, data.inv_doc_no, data.inv_seq)
    )
    if not inv:
        raise ValueError(f"AP invoice not found: {data.inv_doc_no}")

    bal_before = float(inv.balance)
    if acc_type == "D":
        inv.balance = float(inv.balance) + float(adjust_amt)
        inv.bcy_amt = float(inv.bcy_amt) + float(adjust_amt)
    else:
        inv.balance = float(inv.balance) - float(adjust_amt)
        inv.bcy_amt = float(inv.bcy_amt) - float(adjust_amt)
    inv.flag      = "Y"
    inv.proc_flag = "P" if inv.balance <= 0 else "U"

    # ── WRTYM2: write payment detail to BIKYM2 ────────────────────────────
    pay_year = _year_from_date_n_ap(pay_date_n)
    existing_ym2 = db.get(SetupApPaymentDetail, (pay_year, company, branch, doc_type, doc_no_n, seq))
    ym2_data = dict(
        year_as400=pay_year, company=company, branch=branch, doc_type=doc_type,
        doc_no_n=doc_no_n, seq=seq, status="A", acc_type=acc_type,
        vend_no=vend_no, dep_code=inv.dep_code,
        inv_doc_type="602", inv_doc_no=inv.doc_no, inv_seq=inv.seq, inv_date_n=inv.doc_date_n,
        doc_date_n=pay_date_n, due_date_n=cheque_date_n,
        pay_amt=float(adjust_amt), accy_amt=float(adjust_amt),
        reg_code=inv.reg_code, area_code=inv.area_code, sub_code=inv.sub_code,
        amp_code=inv.amp_code, vtp_code=str(inv.year_as400).zfill(2), cps_code=inv.cps_code,
        pin_type=pin_type, bank_code=bank_code, cheque_no=cheque_no,
        pay_type=pay_type, abb_code="CHQ", cqd_date_n=cheque_date_n,
    )
    if existing_ym2:
        for k, v in ym2_data.items():
            safe_setattr(existing_ym2, k, v)
    else:
        db.add(SetupApPaymentDetail(**ym2_data))

    # ── WRTST2: write payment summary to BIKST2 ──────────────────────────
    existing_st2 = db.get(SetupApPaymentSummary, (company, branch, doc_type, doc_no_n, seq))
    st2_data = dict(
        company=company, branch=branch, doc_type=doc_type, doc_no_n=doc_no_n,
        seq=seq, status="A", acc_type=acc_type, vend_no=vend_no, dep_code=inv.dep_code,
        doc_date_n=pay_date_n, pay_amt=float(adjust_amt),
        pay_type=pay_type, bank_code=bank_code, cheque_no=cheque_no,
        ntp_type=pin_type, cqd_date_n=cheque_date_n,
        reg_code=inv.reg_code, area_code=inv.area_code, sub_code=inv.sub_code,
        amp_code=inv.amp_code, vtp_code=inv.vtp_code, cps_code=inv.cps_code,
        crt_code=inv.crt_code, due_date_n=cheque_date_n, ref_date_n=0,
        inv_doc_type=inv.doc_type, inv_doc_no=inv.doc_no, inv_year=inv.doc_date_n,
        abb_code=inv.abb_code,
    )
    if existing_st2:
        for k, v in st2_data.items():
            safe_setattr(existing_st2, k, v)
    else:
        db.add(SetupApPaymentSummary(**st2_data))

    # ── UPDYM3: update AP ledger balance in BIKYM3 ────────────────────────
    acc_key = (inv.dep_code or "").strip()[:2].ljust(2) + company
    ledger = db.get(SetupApLedger, (vend_no, acc_key))
    if ledger:
        if acc_type == "D":
            ledger.mdny_amt = float(ledger.mdny_amt) + float(adjust_amt)
        else:
            ledger.mcny_amt = float(ledger.mcny_amt) + float(adjust_amt)

    db.commit()

    return {
        "id":             f"{pay_year}-{company}-{branch}-{doc_type}-{doc_no_n}-{seq}",
        "vend_no":        vend_no,
        "doc_type":       doc_type,
        "doc_no_n":       doc_no_n,
        "seq":            seq,
        "pay_amt":        float(adjust_amt),
        "bal_before":     bal_before,
        "bal_after":      float(inv.balance),
        "inv_doc_no":     inv.doc_no,
        "inv_doc_type":   inv.doc_type,
        "bikym2_written": True,
        "bikst2_written": True,
        "bikym1_updated": True,
    }
