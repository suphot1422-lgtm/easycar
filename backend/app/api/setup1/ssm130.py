"""
SSM130 — Product & Spare Parts Master Router
Manages iszdta.setup_products and syncs with AS/400 iszdta."BIKPM1"
100% AS/400 SCRN03 / BIKPM1 parity.
"""
import os
import shutil
import uuid
import base64
from typing import Any, Optional
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import FileResponse
from sqlalchemy import select, func, or_, text
from sqlalchemy.orm import Session
from pydantic import BaseModel, Field

from app.database import get_db
from app.models.iszdta_products import IszdtaProduct
from app.services.setup1 import safe_setattr
from app.utils.unit_conversion import calc_level2_unit, effective_cvt

router = APIRouter(prefix="/api/v1/ssm130", tags=["SSM130 — Product Master"])

# Directory to store uploaded product images
UPLOAD_DIR = os.path.join(os.getcwd(), "uploads", "products")
os.makedirs(UPLOAD_DIR, exist_ok=True)

# ─────────────────────────────────────────────────
# Schemas
# ─────────────────────────────────────────────────

class ProductRow(BaseModel):
    company: str
    item_no: str
    thai_name_line1: Optional[str] = ""
    thai_name_line2: Optional[str] = ""
    eng_name_line1: Optional[str] = ""
    eng_name_line2: Optional[str] = ""
    
    unit_name_th1: Optional[str] = ""
    unit_name_th2: Optional[str] = ""
    unit_name_th3: Optional[str] = ""
    unit_name_en1: Optional[str] = ""
    unit_name_en2: Optional[str] = ""
    unit_name_en3: Optional[str] = ""
    
    conv_qty1: Optional[float] = 1.0
    conv_qty2: Optional[float] = 1.0
    
    std_cost1: Optional[float] = 0.0
    std_cost2: Optional[float] = 0.0
    std_cost3: Optional[float] = 0.0
    
    avg_cost1: Optional[float] = 0.0
    avg_cost2: Optional[float] = 0.0
    avg_cost3: Optional[float] = 0.0
    
    price1: Optional[float] = 0.0
    price2: Optional[float] = 0.0
    price3: Optional[float] = 0.0
    
    crit_stock1: Optional[int] = 0
    crit_stock2: Optional[int] = 0
    crit_stock3: Optional[int] = 0
    def_whs: Optional[str] = ""
    
    pct_commission: Optional[float] = 0.0
    discount_code: Optional[str] = ""
    bom_level: Optional[int] = 0
    cal_depreciation: Optional[str] = "N"
    depreciation_years: Optional[int] = 0
    
    item_class: Optional[str] = ""
    sub_item_class: Optional[str] = ""
    item_series: Optional[str] = ""
    acc_code: Optional[str] = ""
    
    lot_process: Optional[str] = "N"
    lot_calculation_method: Optional[str] = "1"
    update_stock: Optional[str] = "Y"
    
    frame_format: Optional[str] = ""
    model_group: Optional[str] = ""
    item_type: Optional[str] = "S" # V=Vehicle, S=Spare part
    status: Optional[str] = "A"

    # AS/400 BIKPM1 specific columns
    brand_code: Optional[str] = ""
    cylinder_capacity: Optional[int] = 0
    insurance_code: Optional[int] = 0
    insurance_amount1: Optional[float] = 0.0
    insurance_amount2: Optional[float] = 0.0
    abb_code: Optional[str] = ""
    image_url: Optional[str] = ""

    # Enriched lookup descriptions
    class_name: Optional[str] = ""
    brand_name: Optional[str] = ""
    series_name: Optional[str] = ""
    cust_name: Optional[str] = ""
    has_transactions: Optional[bool] = False
    
    model_config = {"from_attributes": True}


class ProductCreate(BaseModel):
    company: str = Field(..., max_length=20)
    item_no: str = Field(..., max_length=20)
    thai_name_line1: Optional[str] = Field("", max_length=100)
    thai_name_line2: Optional[str] = Field("", max_length=100)
    eng_name_line1: Optional[str] = Field("", max_length=80)
    eng_name_line2: Optional[str] = Field("", max_length=80)
    
    unit_name_th1: Optional[str] = Field("", max_length=10)
    unit_name_th2: Optional[str] = Field("", max_length=10)
    unit_name_th3: Optional[str] = Field("", max_length=10)
    unit_name_en1: Optional[str] = Field("", max_length=10)
    unit_name_en2: Optional[str] = Field("", max_length=10)
    unit_name_en3: Optional[str] = Field("", max_length=10)
    
    conv_qty1: float = 1.0
    conv_qty2: float = 1.0
    
    std_cost1: float = 0.0
    std_cost2: float = 0.0
    std_cost3: float = 0.0
    
    avg_cost1: float = 0.0
    avg_cost2: float = 0.0
    avg_cost3: float = 0.0
    
    price1: float = 0.0
    price2: float = 0.0
    price3: float = 0.0
    
    crit_stock1: int = 0
    crit_stock2: int = 0
    crit_stock3: int = 0
    def_whs: Optional[str] = Field("", max_length=3)
    
    pct_commission: float = 0.0
    discount_code: Optional[str] = Field("", max_length=3)
    bom_level: int = 0
    cal_depreciation: str = Field("N", pattern="^[YN]$")
    depreciation_years: int = 0
    
    item_class: Optional[str] = Field("", max_length=2)
    sub_item_class: Optional[str] = Field("", max_length=2)
    item_series: Optional[str] = Field("", max_length=3)
    acc_code: Optional[str] = Field("", max_length=7)
    
    lot_process: str = Field("N", pattern="^[YN]$")
    lot_calculation_method: str = Field("1", pattern="^[123]$")
    update_stock: str = Field("Y", pattern="^[YN]$")
    
    brand_code: Optional[str] = Field("", max_length=10)
    cylinder_capacity: int = 0
    insurance_code: int = 0
    insurance_amount1: float = 0.0
    insurance_amount2: float = 0.0
    abb_code: Optional[str] = Field("", max_length=10)
    image_url: Optional[str] = Field("", max_length=255)

    frame_format: Optional[str] = Field("", max_length=50)
    model_group: Optional[str] = Field("", max_length=10)
    item_type: str = Field("S", pattern="^[VSX]$")
    status: str = Field("A", pattern="^[AI]$")


class ProductUpdate(BaseModel):
    thai_name_line1: Optional[str] = Field(None, max_length=100)
    thai_name_line2: Optional[str] = Field(None, max_length=100)
    eng_name_line1: Optional[str] = Field(None, max_length=80)
    eng_name_line2: Optional[str] = Field(None, max_length=80)
    
    unit_name_th1: Optional[str] = Field(None, max_length=10)
    unit_name_th2: Optional[str] = Field(None, max_length=10)
    unit_name_th3: Optional[str] = Field(None, max_length=10)
    unit_name_en1: Optional[str] = Field(None, max_length=10)
    unit_name_en2: Optional[str] = Field(None, max_length=10)
    unit_name_en3: Optional[str] = Field(None, max_length=10)
    
    conv_qty1: Optional[float] = None
    conv_qty2: Optional[float] = None
    
    std_cost1: Optional[float] = None
    std_cost2: Optional[float] = None
    std_cost3: Optional[float] = None
    
    avg_cost1: Optional[float] = None
    avg_cost2: Optional[float] = None
    avg_cost3: Optional[float] = None
    
    price1: Optional[float] = None
    price2: Optional[float] = None
    price3: Optional[float] = None
    
    crit_stock1: Optional[int] = None
    crit_stock2: Optional[int] = None
    crit_stock3: Optional[int] = None
    def_whs: Optional[str] = Field(None, max_length=3)
    
    pct_commission: Optional[float] = None
    discount_code: Optional[str] = Field(None, max_length=3)
    bom_level: Optional[int] = None
    cal_depreciation: Optional[str] = Field(None, pattern="^[YN]$")
    depreciation_years: Optional[int] = None
    
    item_class: Optional[str] = Field(None, max_length=2)
    sub_item_class: Optional[str] = Field(None, max_length=2)
    item_series: Optional[str] = Field(None, max_length=3)
    acc_code: Optional[str] = Field(None, max_length=7)
    
    lot_process: Optional[str] = Field(None, pattern="^[YN]$")
    lot_calculation_method: Optional[str] = Field(None, pattern="^[123]$")
    update_stock: Optional[str] = Field(None, pattern="^[YN]$")

    brand_code: Optional[str] = Field(None, max_length=10)
    cylinder_capacity: Optional[int] = None
    insurance_code: Optional[int] = None
    insurance_amount1: Optional[float] = None
    insurance_amount2: Optional[float] = None
    abb_code: Optional[str] = Field(None, max_length=10)
    image_url: Optional[str] = Field(None, max_length=255)
    
    frame_format: Optional[str] = Field(None, max_length=50)
    model_group: Optional[str] = Field(None, max_length=10)
    item_type: Optional[str] = Field(None, pattern="^[VSX]$")
    status: Optional[str] = Field(None, pattern="^[AI]$")


class ProductListResponse(BaseModel):
    total: int
    page: int
    page_size: int
    items: list[ProductRow]


# ─────────────────────────────────────────────────
# Helper to check transactions
# ─────────────────────────────────────────────────
def check_product_has_transactions(db: Session, item_no: str) -> bool:
    clean_itn = (item_no or "").strip()
    if not clean_itn:
        return False
    # Check BIKOM4 (PO lines)
    if db.execute(text('SELECT 1 FROM iszdta."BIKOM4" WHERE UPPER(TRIM("PRDOM4")) = UPPER(:itn) LIMIT 1'), {"itn": clean_itn}).scalar():
        return True
    # Check BIKMP3 (Receipt lines)
    if db.execute(text('SELECT 1 FROM iszdta."BIKMP3" WHERE UPPER(TRIM("PRDMP3")) = UPPER(:itn) LIMIT 1'), {"itn": clean_itn}).scalar():
        return True
    # Check BIKIM1 (Stock balance)
    if db.execute(text('SELECT 1 FROM iszdta."BIKIM1" WHERE UPPER(TRIM("ITNIM1")) = UPPER(:itn) AND (COALESCE("QT1IM1", 0) != 0 OR COALESCE("QT2IM1", 0) != 0) LIMIT 1'), {"itn": clean_itn}).scalar():
        return True
    return False


# ─────────────────────────────────────────────────
# Helper to enrich lookups
# ─────────────────────────────────────────────────
def enrich_products(items: list[IszdtaProduct], db: Session) -> list[dict]:
    if not items:
        return []

    # Get lookups caches
    it_rows = db.execute(text("""
        SELECT TRIM("CNOCDE") as code, TRIM("TNMCDE") as name
        FROM iszdta."BIKCDE" WHERE "CIDCDE" = 'IT'
    """)).all()
    it_map = {r[0]: r[1] for r in it_rows}

    bd_rows = db.execute(text("""
        SELECT TRIM("CNOCDE") as code, TRIM("TNMCDE") as name
        FROM iszdta."BIKCDE" WHERE "CIDCDE" = 'BD'
    """)).all()
    bd_map = {r[0]: r[1] for r in bd_rows}

    if_rows = db.execute(text("""
        SELECT TRIM("CNOCDE") as code, TRIM("TNMCDE") as name
        FROM iszdta."BIKCDE" WHERE "CIDCDE" = 'IF'
    """)).all()
    if_map = {r[0]: r[1] for r in if_rows}

    # Insurers
    cust_codes = []
    for p in items:
        try:
            if p.insurance_code and int(float(p.insurance_code)) > 0:
                cust_codes.append(str(int(float(p.insurance_code))))
        except (ValueError, TypeError):
            pass
    cust_map = {}
    if cust_codes:
        c_rows = db.execute(text("""
            SELECT TRIM("CNOCM1"), TRIM("TNMCM1") FROM iszdta."BIKCM1"
            WHERE TRIM("CNOCM1") = ANY(:c_codes)
               OR LPAD(TRIM("CNOCM1"), 7, '0') = ANY(:c_codes)
        """), {"c_codes": cust_codes}).all()
        cust_map = {r[0]: r[1] for r in c_rows}

    # Batch check transactions
    item_nos = [p.item_no.strip() for p in items if p.item_no]
    tx_item_set = set()
    if item_nos:
        po_rows = db.execute(text('SELECT DISTINCT UPPER(TRIM("PRDOM4")) FROM iszdta."BIKOM4" WHERE UPPER(TRIM("PRDOM4")) = ANY(:itns)'), {"itns": item_nos}).all()
        for r in po_rows:
            tx_item_set.add(r[0])
        rc_rows = db.execute(text('SELECT DISTINCT UPPER(TRIM("PRDMP3")) FROM iszdta."BIKMP3" WHERE UPPER(TRIM("PRDMP3")) = ANY(:itns)'), {"itns": item_nos}).all()
        for r in rc_rows:
            tx_item_set.add(r[0])
        im_rows = db.execute(text('SELECT DISTINCT UPPER(TRIM("ITNIM1")) FROM iszdta."BIKIM1" WHERE UPPER(TRIM("ITNIM1")) = ANY(:itns) AND (COALESCE("QT1IM1", 0) != 0 OR COALESCE("QT2IM1", 0) != 0)'), {"itns": item_nos}).all()
        for r in im_rows:
            tx_item_set.add(r[0])

    results = []
    for p in items:
        d = {c.name: getattr(p, c.name) for c in p.__table__.columns}
        cvt = effective_cvt(p.conv_qty1)
        d["conv_qty1"] = float(cvt)
        d["conv_qty2"] = float(p.conv_qty2 or 1.0)
        d["std_cost1"] = round(float(p.std_cost1 or 0.0), 2)
        sc2 = round(float(p.std_cost2 or 0.0), 3)
        if cvt > 1 and d["std_cost1"] > 0 and sc2 == 0:
            sc2 = calc_level2_unit(d["std_cost1"], cvt)
        d["std_cost2"] = sc2
        d["std_cost3"] = float(p.std_cost3 or 0.0)
        d["avg_cost1"] = float(p.avg_cost1 or 0.0)
        d["avg_cost2"] = float(p.avg_cost2 or 0.0)
        d["avg_cost3"] = float(p.avg_cost3 or 0.0)
        d["price1"] = round(float(p.price1 or 0.0), 2)
        pr2 = round(float(p.price2 or 0.0), 3)
        if cvt > 1 and d["price1"] > 0 and pr2 == 0:
            pr2 = calc_level2_unit(d["price1"], cvt)
        d["price2"] = pr2
        d["price3"] = float(p.price3 or 0.0)
        d["crit_stock1"] = int(p.crit_stock1 or 0)
        d["crit_stock2"] = int(p.crit_stock2 or 0)
        d["crit_stock3"] = int(p.crit_stock3 or 0)
        d["cylinder_capacity"] = int(p.cylinder_capacity or 0)
        d["insurance_code"] = int(p.insurance_code or 0)
        d["insurance_amount1"] = float(p.insurance_amount1 or 0.0)
        d["insurance_amount2"] = float(p.insurance_amount2 or 0.0)
        d["pct_commission"] = float(p.pct_commission or 0.0)
        d["bom_level"] = int(p.bom_level or 0)
        d["depreciation_years"] = int(p.depreciation_years or 0)
        d["item_type"] = p.item_type or "S"
        d["status"] = p.status or "A"

        itc = (p.item_class or "").strip()
        brd = (p.brand_code or "").strip()
        srs = (p.item_series or "").strip()
        series_lookup_key = f"{brd}{srs}"

        d["class_name"] = it_map.get(itc, "")
        d["brand_name"] = bd_map.get(brd, "")
        d["series_name"] = if_map.get(series_lookup_key, if_map.get(srs, ""))
        
        ins_code_str = str(int(p.insurance_code or 0))
        d["cust_name"] = cust_map.get(ins_code_str, "")
        d["image_url"] = getattr(p, "image_url", "") or ""
        d["has_transactions"] = p.item_no.strip().upper() in tx_item_set
        results.append(d)
    return results


# ─────────────────────────────────────────────────
# Endpoints
# ─────────────────────────────────────────────────

@router.get("/lookups", summary="ดึงตารางรหัสอ้างอิง หมวด, ยี่ห้อ, รุ่น, ประกันภัย")
def get_lookups(db: Session = Depends(get_db)):
    classes = db.execute(text("""
        SELECT TRIM("CNOCDE") as code, TRIM("TNMCDE") as name
        FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'IT' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
        ORDER BY (CASE WHEN TRIM("CNOCDE") ~ '^[0-9]' THEN 2 ELSE 1 END),
                 (CASE WHEN TRIM("CNOCDE") ~ '^[0-9]+$' THEN LPAD(TRIM("CNOCDE"), 10, '0') ELSE TRIM("CNOCDE") END) ASC
    """)).mappings().all()

    brands = db.execute(text("""
        SELECT TRIM("CNOCDE") as code, TRIM("TNMCDE") as name
        FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'BD' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
        ORDER BY (CASE WHEN TRIM("CNOCDE") ~ '^[0-9]' THEN 2 ELSE 1 END),
                 (CASE WHEN TRIM("CNOCDE") ~ '^[0-9]+$' THEN LPAD(TRIM("CNOCDE"), 10, '0') ELSE TRIM("CNOCDE") END) ASC
    """)).mappings().all()

    series = db.execute(text("""
        SELECT TRIM("CNOCDE") as full_code,
               SUBSTRING(TRIM("CNOCDE") FROM 1 FOR 2) as brand,
               SUBSTRING(TRIM("CNOCDE") FROM 3) as code,
               TRIM("TNMCDE") as name
        FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'IF' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
        ORDER BY "CNOCDE" ASC
    """)).mappings().all()

    insurers = db.execute(text("""
        SELECT TRIM("CNOCM1") as code, TRIM("TNMCM1") as name
        FROM iszdta."BIKCM1"
        WHERE "CNOCM1" IS NOT NULL AND TRIM("CNOCM1") != '' AND TRIM("CNOCM1") != '0'
          AND "TNMCM1" IS NOT NULL AND TRIM("TNMCM1") != ''
        ORDER BY "CNOCM1" ASC
        LIMIT 200
    """)).mappings().all()

    return {
        "classes": [dict(c) for c in classes],
        "brands": [dict(b) for b in brands],
        "series": [dict(s) for s in series],
        "insurers": [dict(i) for i in insurers],
    }


@router.get("/products", response_model=ProductListResponse, summary="รายการสินค้าทั้งหมด")
def list_products(
    search: str | None = Query(None, description="ค้นหารหัส/ชื่อสินค้า"),
    item_no: str | None = Query(None, description="ค้นหารหัสสินค้า"),
    item_name: str | None = Query(None, description="ค้นหาชื่อสินค้า"),
    company: str | None = Query("99", description="รหัสบริษัท (ค่าเริ่มต้น 99)"),
    item_type: str | None = Query(None, description="V=Vehicle, S=Spare parts"),
    status: str | None = Query(None, description="A=Active, I=Inactive"),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=500),
    db: Session = Depends(get_db),
):
    stmt = select(IszdtaProduct)

    if company and company.strip():
        stmt = stmt.where(IszdtaProduct.company == company.strip())

    if item_no and item_no.strip():
        code_term = f"%{item_no.strip()}%"
        stmt = stmt.where(IszdtaProduct.item_no.ilike(code_term))
    if item_name and item_name.strip():
        name_term = f"%{item_name.strip()}%"
        stmt = stmt.where(
            or_(
                IszdtaProduct.thai_name_line1.ilike(name_term),
                IszdtaProduct.thai_name_line2.ilike(name_term),
                IszdtaProduct.eng_name_line1.ilike(name_term),
                IszdtaProduct.eng_name_line2.ilike(name_term),
            )
        )
    if search and search.strip() and not item_no and not item_name:
        search_term = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                IszdtaProduct.item_no.ilike(search_term),
                IszdtaProduct.thai_name_line1.ilike(search_term),
                IszdtaProduct.thai_name_line2.ilike(search_term),
                IszdtaProduct.eng_name_line1.ilike(search_term),
                IszdtaProduct.eng_name_line2.ilike(search_term),
            )
        )
    if item_type:
        it = item_type.strip().upper()
        if it == "X":
            stmt = stmt.where(
                or_(
                    IszdtaProduct.item_type == "X",
                    func.trim(IszdtaProduct.item_class) == "X"
                )
            )
        elif it == "S":
            stmt = stmt.where(
                IszdtaProduct.item_type == "S",
                or_(
                    IszdtaProduct.item_class.is_(None),
                    func.trim(IszdtaProduct.item_class) != "X"
                )
            )
        else:
            stmt = stmt.where(IszdtaProduct.item_type == it)
    if status:
        stmt = stmt.where(IszdtaProduct.status == status.strip().upper())

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    
    # AS/400 Collation with search relevance priority:
    # 1. Exact match
    # 2. Starts with search term
    # 3. Contains search term (followed by natural AS/400 sorting)
    if item_no and item_no.strip():
        clean_code = item_no.strip()
        order_clause = text("""
            (CASE 
                WHEN UPPER(TRIM(iszdta.setup_products.item_no)) = UPPER(:code_param) THEN 1
                WHEN UPPER(TRIM(iszdta.setup_products.item_no)) LIKE UPPER(:code_param) || '%' THEN 2
                ELSE 3 
            END),
            (CASE WHEN TRIM(iszdta.setup_products.item_no) ~ '^[0-9]' THEN 2 ELSE 1 END),
            (CASE WHEN TRIM(iszdta.setup_products.item_no) ~ '^[0-9]+$' THEN LPAD(TRIM(iszdta.setup_products.item_no), 20, '0') ELSE TRIM(iszdta.setup_products.item_no) END) ASC
        """).bindparams(code_param=clean_code)
    elif item_name and item_name.strip():
        clean_name = item_name.strip()
        order_clause = text("""
            (CASE 
                WHEN UPPER(TRIM(iszdta.setup_products.thai_name_line1)) LIKE UPPER(:name_param) || '%' THEN 1
                WHEN UPPER(TRIM(iszdta.setup_products.eng_name_line1)) LIKE UPPER(:name_param) || '%' THEN 2
                ELSE 3 
            END),
            (CASE WHEN TRIM(iszdta.setup_products.item_no) ~ '^[0-9]' THEN 2 ELSE 1 END),
            (CASE WHEN TRIM(iszdta.setup_products.item_no) ~ '^[0-9]+$' THEN LPAD(TRIM(iszdta.setup_products.item_no), 20, '0') ELSE TRIM(iszdta.setup_products.item_no) END) ASC
        """).bindparams(name_param=clean_name)
    else:
        order_clause = text("""
            (CASE WHEN TRIM(iszdta.setup_products.item_no) ~ '^[0-9]' THEN 2 ELSE 1 END),
            (CASE WHEN TRIM(iszdta.setup_products.item_no) ~ '^[0-9]+$' THEN LPAD(TRIM(iszdta.setup_products.item_no), 20, '0') ELSE TRIM(iszdta.setup_products.item_no) END) ASC
        """)
    stmt = stmt.order_by(order_clause)
    stmt = stmt.offset((page - 1) * page_size).limit(page_size)
    items = list(db.scalars(stmt).all())
    enriched_items = enrich_products(items, db)

    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "items": enriched_items,
    }


@router.get("/products/{company}/{item_no}", response_model=ProductRow, summary="ดูรายละเอียดสินค้า")
def get_product(company: str, item_no: str, db: Session = Depends(get_db)):
    obj = db.get(IszdtaProduct, (company.strip(), item_no.strip()))
    if not obj:
        raise HTTPException(
            status_code=404,
            detail=f"ไม่พบสินค้ารหัส {item_no} ในบริษัท {company}"
        )
    enriched = enrich_products([obj], db)
    return enriched[0]


def sync_to_bikpm1(db: Session, obj: IszdtaProduct):
    """Sync values back to AS/400 iszdta.BIKPM1 table if it exists."""
    try:
        db.execute(text("""
            UPDATE iszdta."BIKPM1"
            SET "EN1PM1" = :en1, "EN2PM1" = :en2, "TN1PM1" = :tn1, "TN2PM1" = :tn2,
                "UT1PM1" = :ut1, "UT2PM1" = :ut2, "UE1PM1" = :ue1, "UE2PM1" = :ue2,
                "CVTPM1" = :cvt, "WHSPM1" = :whs, "CHSPM1" = :chs, "LOTPM1" = :lot,
                "UC1PM1" = :uc1, "UC2PM1" = :uc2, "AC1PM1" = :ac1, "AC2PM1" = :ac2,
                "CT1PM1" = :ct1, "UP1PM1" = :up1, "UP2PM1" = :up2, "LVLPM1" = :lvl,
                "STKPM1" = :stk, "ITCPM1" = :itc, "BRDPM1" = :brd, "SRSPM1" = :srs,
                "GEAPM1" = :gea, "CASPM1" = :cas, "PWRPM1" = :pwr, "STSPM1" = :sts
            WHERE TRIM("ITNPM1") = :item_no
        """), {
            "en1": obj.eng_name_line1 or "",
            "en2": obj.eng_name_line2 or "",
            "tn1": obj.thai_name_line1 or "",
            "tn2": obj.thai_name_line2 or "",
            "ut1": obj.unit_name_th1 or "",
            "ut2": obj.unit_name_th2 or "",
            "ue1": obj.unit_name_en1 or "",
            "ue2": obj.unit_name_en2 or "",
            "cvt": obj.conv_qty1 or 1,
            "whs": obj.def_whs or "",
            "chs": obj.abb_code or "",
            "lot": obj.lot_process or "N",
            "uc1": obj.std_cost1 or 0,
            "uc2": obj.std_cost2 or 0,
            "ac1": obj.insurance_amount1 or 0,
            "ac2": obj.insurance_amount2 or 0,
            "ct1": int(obj.insurance_code or 0),
            "up1": obj.price1 or 0,
            "up2": obj.price2 or 0,
            "lvl": obj.depreciation_years or 0,
            "stk": obj.update_stock or "Y",
            "itc": obj.item_class or "",
            "brd": obj.brand_code or "",
            "srs": obj.item_series or "",
            "gea": obj.cal_depreciation or "N",
            "cas": obj.cylinder_capacity or 0,
            "pwr": int(float(obj.discount_code or 0)) if (obj.discount_code or "").isdigit() else 0,
            "sts": obj.status or "A",
            "item_no": obj.item_no.strip(),
        })
    except Exception as e:
        print(f"Warning: Failed to sync BIKPM1: {e}")


@router.post("/products", response_model=ProductRow, status_code=status.HTTP_201_CREATED, summary="เพิ่มสินค้าใหม่")
def create_product(data: ProductCreate, db: Session = Depends(get_db)):
    company_cleaned = data.company.strip()
    item_no_cleaned = data.item_no.strip()
    
    if data.conv_qty1 <= 0:
        raise HTTPException(
            status_code=400,
            detail="อัตราแปลงหน่วย (Convt Qty.) ต้องเป็นจำนวนเต็มบวกตั้งแต่ 1 ขึ้นไปเสมอ"
        )
    
    existing = db.get(IszdtaProduct, (company_cleaned, item_no_cleaned))
    if existing:
        raise HTTPException(
            status_code=409,
            detail=f"มีสินค้ารหัส {item_no_cleaned} ในบริษัท {company_cleaned} อยู่แล้ว"
        )
        
    obj = IszdtaProduct(**data.model_dump())
    obj.company = company_cleaned
    obj.item_no = item_no_cleaned
    cvt = effective_cvt(obj.conv_qty1)
    obj.conv_qty1 = cvt
    obj.price1 = round(float(obj.price1 or 0), 2)
    obj.std_cost1 = round(float(obj.std_cost1 or 0), 2)
    obj.price2 = round(float(obj.price2 or 0), 3)
    obj.std_cost2 = round(float(obj.std_cost2 or 0), 3)
    obj.insurance_amount1 = round(float(obj.insurance_amount1 or 0), 2)
    obj.insurance_amount2 = round(float(obj.insurance_amount2 or 0), 2)
    if cvt > 1:
        if obj.price1 > 0 and obj.price2 == 0:
            obj.price2 = calc_level2_unit(obj.price1, cvt)
        if obj.std_cost1 > 0 and obj.std_cost2 == 0:
            obj.std_cost2 = calc_level2_unit(obj.std_cost1, cvt)
    obj.created_by = "SSM130"
    
    db.add(obj)
    sync_to_bikpm1(db, obj)
    db.commit()
    db.refresh(obj)
    enriched = enrich_products([obj], db)
    return enriched[0]


@router.put("/products/{company}/{item_no}", response_model=ProductRow, summary="แก้ไขสินค้า")
def update_product(company: str, item_no: str, data: ProductUpdate, db: Session = Depends(get_db)):
    obj = db.get(IszdtaProduct, (company.strip(), item_no.strip()))
    if not obj:
        raise HTTPException(
            status_code=404,
            detail=f"ไม่พบสินค้ารหัส {item_no} เพื่อทำการแก้ไข"
        )

    if data.conv_qty1 is not None:
        if data.conv_qty1 <= 0:
            raise HTTPException(
                status_code=400,
                detail="อัตราแปลงหน่วย (Convt Qty.) ต้องเป็นจำนวนเต็มบวกตั้งแต่ 1 ขึ้นไปเสมอ"
            )
        current_cvt = float(obj.conv_qty1 or 1.0)
        new_cvt = float(data.conv_qty1)
        if current_cvt != new_cvt:
            has_tx = check_product_has_transactions(db, obj.item_no)
            if has_tx:
                raise HTTPException(
                    status_code=400,
                    detail=f"ไม่สามารถเปลี่ยนอัตราแปลงหน่วยของสินค้า '{item_no}' ได้ เนื่องจากมีรายการสต็อกหรือเอกสารในระบบแล้ว เพื่อป้องกันสต็อกและบัญชีย้อนหลังผิดพลาด กรุณาสร้างรหัสสินค้าใหม่"
                )
        
    for k, v in data.model_dump(exclude_unset=True).items():
        safe_setattr(obj, k, v)

    cvt = effective_cvt(obj.conv_qty1)
    obj.conv_qty1 = cvt
    obj.price1 = round(float(obj.price1 or 0), 2)
    obj.std_cost1 = round(float(obj.std_cost1 or 0), 2)
    obj.price2 = round(float(obj.price2 or 0), 3)
    obj.std_cost2 = round(float(obj.std_cost2 or 0), 3)
    obj.insurance_amount1 = round(float(obj.insurance_amount1 or 0), 2)
    obj.insurance_amount2 = round(float(obj.insurance_amount2 or 0), 2)
    if cvt > 1:
        if obj.price1 > 0 and obj.price2 == 0:
            obj.price2 = calc_level2_unit(obj.price1, cvt)
        if obj.std_cost1 > 0 and obj.std_cost2 == 0:
            obj.std_cost2 = calc_level2_unit(obj.std_cost1, cvt)

    obj.modified_by = "SSM130"
    sync_to_bikpm1(db, obj)
    db.commit()
    db.refresh(obj)
    enriched = enrich_products([obj], db)
    return enriched[0]


@router.delete("/products/{company}/{item_no}", status_code=status.HTTP_204_NO_CONTENT, summary="ลบสินค้า")
def delete_product(company: str, item_no: str, db: Session = Depends(get_db)):
    obj = db.get(IszdtaProduct, (company.strip(), item_no.strip()))
    if not obj:
        raise HTTPException(
            status_code=404,
            detail=f"ไม่พบสินค้ารหัส {item_no} เพื่อลบข้อมูล"
        )
        
    db.delete(obj)
    db.commit()


class ImageUploadRequest(BaseModel):
    item_no: Optional[str] = ""
    filename: Optional[str] = "image.jpg"
    data_base64: str


@router.post("/upload-image", summary="อัปโหลดรูปภาพสินค้า")
async def upload_product_image(payload: ImageUploadRequest):
    """
    รับไฟล์รูปภาพสินค้าในรูปแบบ Base64 แล้วบันทึกลงใน uploads/products/
    ส่งกลับ relative URL สำหรับนำไปจัดเก็บในฟิลด์ image_url
    """
    ext = os.path.splitext(payload.filename or "")[1].lower()
    if not ext or ext not in [".jpg", ".jpeg", ".png", ".webp", ".gif"]:
        ext = ".jpg"

    data_str = payload.data_base64 or ""
    if "," in data_str:
        header, data_str = data_str.split(",", 1)
        if "image/png" in header:
            ext = ".png"
        elif "image/webp" in header:
            ext = ".webp"
        elif "image/jpeg" in header or "image/jpg" in header:
            ext = ".jpg"

    try:
        file_bytes = base64.b64decode(data_str)
    except Exception:
        raise HTTPException(
            status_code=400,
            detail="รูปแบบข้อมูลรูปภาพไม่ถูกต้อง (Base64 decode error)"
        )

    os.makedirs(UPLOAD_DIR, exist_ok=True)
    clean_code = (payload.item_no or "prod").strip().replace("/", "_").replace("\\", "_").replace(" ", "_")
    safe_filename = f"{clean_code}_{uuid.uuid4().hex[:8]}{ext}"
    file_path = os.path.join(UPLOAD_DIR, safe_filename)

    with open(file_path, "wb") as f:
        f.write(file_bytes)

    image_url = f"/api/v1/ssm130/images/{safe_filename}"
    return {
        "success": True,
        "image_url": image_url,
        "filename": safe_filename,
    }


@router.get("/images/{filename}", summary="ดึงรูปภาพสินค้า")
async def get_product_image(filename: str):
    """
    ดึงไฟล์รูปภาพจาก uploads/products/
    """
    safe_filename = os.path.basename(filename)
    file_path = os.path.join(UPLOAD_DIR, safe_filename)
    if not os.path.exists(file_path):
        raise HTTPException(status_code=404, detail="ไม่พบรูปภาพ")
    return FileResponse(file_path)

