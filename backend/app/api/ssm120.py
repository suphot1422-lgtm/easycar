"""
SSM120 / SSM140 — Customer & Vendor Master Router
Maps directly to AS/400 physical files:
  - iszdta."BIKCM1": Customer Master (SSM120 — ลูกหนี้)
  - iszdta."BIKVM1": Vendor Master   (SSM140 — เจ้าหนี้)
"""
from typing import Any, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import text
from sqlalchemy.orm import Session
from pydantic import BaseModel, Field

from app.database import get_db

router = APIRouter(prefix="/api/v1/ssm120", tags=["SSM120 / SSM140 — Customer & Vendor Master"])

# ─────────────────────────────────────────────────
# Customer Schemas (BIKCM1 — AS/400 SSM120)
# ─────────────────────────────────────────────────
class CustomerRow(BaseModel):
    status: str = "A"               # STSCM1 (A/I)
    cust_no: str                    # CNOCM1 (PK, 7 chars)
    cust_name_th: str = ""          # TNMCM1 (50 chars)
    cust_name_en: str = ""          # ENMCM1 (35 chars)
    addr1: str = ""                 # TA1CM1 (50 chars)
    addr2: str = ""                 # TA2CM1 (50 chars)
    region_code: str = ""           # REGCM1 (1 char)
    area_code: str = ""             # ARECM1 (1 char)
    sub_area_code: str = ""         # SUBCM1 (1 char)
    amphur_code: str = ""           # AMPCM1 (2 chars)
    cust_type: str = ""             # CTPCM1 (2 chars)
    detail_code: str = ""           # DTLCM1 (4 chars)
    salesman_code: str = ""         # CPSCM1 (4 chars)
    currency: str = ""              # CURCM1 (3 chars)
    ship_to: str = ""               # SHPCM1 (7 chars)
    special_price: str = ""         # SPRCM1 (1 char)
    start_date: int = 0             # SDTCM1 (numeric)

    model_config = {"from_attributes": True}


class CustomerCreate(BaseModel):
    cust_no: str = Field(..., max_length=7)
    status: str = Field("A", max_length=1)
    cust_name_th: str = Field("", max_length=50)
    cust_name_en: str = Field("", max_length=35)
    addr1: str = Field("", max_length=50)
    addr2: str = Field("", max_length=50)
    region_code: str = Field("", max_length=1)
    area_code: str = Field("", max_length=1)
    sub_area_code: str = Field("", max_length=1)
    amphur_code: str = Field("", max_length=2)
    cust_type: str = Field("", max_length=2)
    detail_code: str = Field("", max_length=4)
    salesman_code: str = Field("", max_length=4)
    currency: str = Field("", max_length=3)
    ship_to: str = Field("", max_length=7)
    special_price: str = Field("", max_length=1)
    start_date: int = Field(0)


class CustomerUpdate(BaseModel):
    status: Optional[str] = Field(None, max_length=1)
    cust_name_th: Optional[str] = Field(None, max_length=50)
    cust_name_en: Optional[str] = Field(None, max_length=35)
    addr1: Optional[str] = Field(None, max_length=50)
    addr2: Optional[str] = Field(None, max_length=50)
    region_code: Optional[str] = Field(None, max_length=1)
    area_code: Optional[str] = Field(None, max_length=1)
    sub_area_code: Optional[str] = Field(None, max_length=1)
    amphur_code: Optional[str] = Field(None, max_length=2)
    cust_type: Optional[str] = Field(None, max_length=2)
    detail_code: Optional[str] = Field(None, max_length=4)
    salesman_code: Optional[str] = Field(None, max_length=4)
    currency: Optional[str] = Field(None, max_length=3)
    ship_to: Optional[str] = Field(None, max_length=7)
    special_price: Optional[str] = Field(None, max_length=1)
    start_date: Optional[int] = None


class CustomerListResponse(BaseModel):
    items: list[CustomerRow]
    total: int
    page: int
    page_size: int


# ─────────────────────────────────────────────────
# Vendor Schemas (BIKVM1 — AS/400 SSM140)
# ─────────────────────────────────────────────────
class VendorRow(BaseModel):
    status: str = "A"               # STSVM1 (A/I)
    vendor_code: str                # VNOVM1 (PK, 5 chars)
    thai_name: str = ""             # TNMVM1 (50 chars)
    eng_name: str = ""              # ENMVM1 (35 chars)
    addr1: str = ""                 # TA1VM1 (50 chars)
    addr2: str = ""                 # TA2VM1 (50 chars)
    addr3: str = ""                 # TA3VM1 (50 chars)
    region: str = ""                # REGVM1 (1 char)
    area: str = ""                  # AREVM1 (1 char)
    sub_area: str = ""              # SUBVM1 (1 char)
    amphur: str = ""                # AMPVM1 (2 chars)
    zip_code: str = ""              # ZIPVM1 (5 chars)
    vendor_type: str = ""           # VTPVM1 (2 chars)
    order_type: str = ""            # OTPVM1 (1 char)
    contact_code: str = ""          # CPSVM1 (4 chars)
    start_date: int = 0             # SDTVM1 (numeric)

    model_config = {"from_attributes": True}


class VendorCreate(BaseModel):
    vendor_code: str = Field(..., max_length=5)
    status: str = Field("A", max_length=1)
    thai_name: str = Field("", max_length=50)
    eng_name: str = Field("", max_length=35)
    addr1: str = Field("", max_length=50)
    addr2: str = Field("", max_length=50)
    addr3: str = Field("", max_length=50)
    region: str = Field("", max_length=1)
    area: str = Field("", max_length=1)
    sub_area: str = Field("", max_length=1)
    amphur: str = Field("", max_length=2)
    zip_code: str = Field("", max_length=5)
    vendor_type: str = Field("", max_length=2)
    order_type: str = Field("P", max_length=1)
    contact_code: str = Field("", max_length=4)
    start_date: int = Field(0)


class VendorUpdate(BaseModel):
    status: Optional[str] = Field(None, max_length=1)
    thai_name: Optional[str] = Field(None, max_length=50)
    eng_name: Optional[str] = Field(None, max_length=35)
    addr1: Optional[str] = Field(None, max_length=50)
    addr2: Optional[str] = Field(None, max_length=50)
    addr3: Optional[str] = Field(None, max_length=50)
    region: Optional[str] = Field(None, max_length=1)
    area: Optional[str] = Field(None, max_length=1)
    sub_area: Optional[str] = Field(None, max_length=1)
    amphur: Optional[str] = Field(None, max_length=2)
    zip_code: Optional[str] = Field(None, max_length=5)
    vendor_type: Optional[str] = Field(None, max_length=2)
    order_type: Optional[str] = Field(None, max_length=1)
    contact_code: Optional[str] = Field(None, max_length=4)
    start_date: Optional[int] = None


class VendorListResponse(BaseModel):
    items: list[VendorRow]
    total: int
    page: int
    page_size: int


# ─────────────────────────────────────────────────
# Helper Mappers
# ─────────────────────────────────────────────────
def _cm_to_dict(row) -> dict:
    return {
        "status":        (row.STSCM1 or "A").strip(),
        "cust_no":       (row.CNOCM1 or "").strip(),
        "cust_name_th":  (row.TNMCM1 or "").strip(),
        "cust_name_en":  (row.ENMCM1 or "").strip(),
        "addr1":         (row.TA1CM1 or "").strip(),
        "addr2":         (row.TA2CM1 or "").strip(),
        "region_code":   (row.REGCM1 or "").strip(),
        "area_code":     (row.ARECM1 or "").strip(),
        "sub_area_code": (row.SUBCM1 or "").strip(),
        "amphur_code":   (row.AMPCM1 or "").strip(),
        "cust_type":     (row.CTPCM1 or "").strip(),
        "detail_code":   (row.DTLCM1 or "").strip(),
        "salesman_code": (row.CPSCM1 or "").strip(),
        "currency":      (row.CURCM1 or "").strip(),
        "ship_to":       (row.SHPCM1 or "").strip(),
        "special_price": (row.SPRCM1 or "").strip(),
        "start_date":    int(row.SDTCM1 or 0),
    }

def _vm_to_dict(row) -> dict:
    return {
        "status":        (row.STSVM1 or "A").strip(),
        "vendor_code":   (row.VNOVM1 or "").strip(),
        "thai_name":     (row.TNMVM1 or "").strip(),
        "eng_name":      (row.ENMVM1 or "").strip(),
        "addr1":         (row.TA1VM1 or "").strip(),
        "addr2":         (row.TA2VM1 or "").strip(),
        "addr3":         (row.TA3VM1 or "").strip(),
        "region":        (row.REGVM1 or "").strip(),
        "area":          (row.AREVM1 or "").strip(),
        "sub_area":      (row.SUBVM1 or "").strip(),
        "amphur":        (row.AMPVM1 or "").strip(),
        "zip_code":      (row.ZIPVM1 or "").strip(),
        "vendor_type":   (row.VTPVM1 or "").strip(),
        "order_type":    (row.OTPVM1 or "").strip(),
        "contact_code":  (row.CPSVM1 or "").strip(),
        "start_date":    int(row.SDTVM1 or 0),
    }


# ─────────────────────────────────────────────────
# CUSTOMER (ลูกหนี้ — SSM120) endpoints — iszdta."BIKCM1"
# ─────────────────────────────────────────────────

@router.get("/customers", response_model=CustomerListResponse)
def list_customers(
    search: str | None = Query(None, description="ค้นหารหัส/ชื่อ/ที่อยู่ลูกค้า"),
    status: str | None = Query(None, description="กรองตามสถานะ A/I"),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=500),
    db: Session = Depends(get_db),
):
    where_parts = ["1=1"]
    params: dict[str, Any] = {}

    if isinstance(search, str) and search.strip():
        q = f"%{search.strip()}%"
        where_parts.append("""(
            TRIM("CNOCM1") ILIKE :search OR
            TRIM("TNMCM1") ILIKE :search OR
            TRIM("ENMCM1") ILIKE :search OR
            TRIM("TA1CM1") ILIKE :search OR
            TRIM("TA2CM1") ILIKE :search
        )""")
        params["search"] = q

    if isinstance(status, str) and status.strip():
        where_parts.append('TRIM("STSCM1") = :status')
        params["status"] = status.strip()

    where_sql = " AND ".join(where_parts)
    offset = (page - 1) * page_size

    total_sql = text(f'SELECT COUNT(*) FROM iszdta."BIKCM1" WHERE {where_sql}')
    total = db.execute(total_sql, params).scalar() or 0

    data_sql = text(f'''
        SELECT "STSCM1", "CNOCM1", "ENMCM1", "TNMCM1", "TA1CM1", "TA2CM1",
               "REGCM1", "ARECM1", "SUBCM1", "AMPCM1", "CTPCM1", "DTLCM1",
               "CPSCM1", "CURCM1", "SHPCM1", "SPRCM1", "SDTCM1"
        FROM iszdta."BIKCM1"
        WHERE {where_sql}
        ORDER BY 
          (CASE WHEN TRIM("CNOCM1") ~ '^[0-9]' THEN 2 ELSE 1 END),
          (CASE WHEN TRIM("CNOCM1") ~ '^[0-9]+$' THEN LPAD(TRIM("CNOCM1"), 10, '0') ELSE TRIM("CNOCM1") END) ASC
        LIMIT :limit OFFSET :offset
    ''')
    rows = db.execute(data_sql, {**params, "limit": page_size, "offset": offset}).fetchall()

    return {
        "items": [CustomerRow(**_cm_to_dict(r)) for r in rows],
        "total": total,
        "page": page,
        "page_size": page_size,
    }


@router.get("/customers/{cust_no}", response_model=CustomerRow)
def get_customer(cust_no: str, db: Session = Depends(get_db)):
    sql = text('''
        SELECT "STSCM1", "CNOCM1", "ENMCM1", "TNMCM1", "TA1CM1", "TA2CM1",
               "REGCM1", "ARECM1", "SUBCM1", "AMPCM1", "CTPCM1", "DTLCM1",
               "CPSCM1", "CURCM1", "SHPCM1", "SPRCM1", "SDTCM1"
        FROM iszdta."BIKCM1"
        WHERE TRIM("CNOCM1") = :code
        LIMIT 1
    ''')
    row = db.execute(sql, {"code": cust_no.strip()}).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail=f"ไม่พบข้อมูลลูกหนี้รหัส {cust_no}")
    return CustomerRow(**_cm_to_dict(row))


@router.post("/customers", response_model=CustomerRow, status_code=status.HTTP_201_CREATED)
def create_customer(body: CustomerCreate, db: Session = Depends(get_db)):
    code = body.cust_no.strip()
    chk = db.execute(text('SELECT 1 FROM iszdta."BIKCM1" WHERE TRIM("CNOCM1") = :code'), {"code": code}).fetchone()
    if chk:
        raise HTTPException(status_code=409, detail=f"มีลูกหนี้รหัส {code} อยู่แล้วในระบบ")

    db.execute(text('''
        INSERT INTO iszdta."BIKCM1"
          ("STSCM1", "CNOCM1", "ENMCM1", "TNMCM1", "TA1CM1", "TA2CM1",
           "REGCM1", "ARECM1", "SUBCM1", "AMPCM1", "CTPCM1", "DTLCM1",
           "CPSCM1", "CURCM1", "SHPCM1", "SPRCM1", "SDTCM1")
        VALUES
          (:sts, :cno, :enm, :tnm, :ta1, :ta2,
           :reg, :are, :sub, :amp, :ctp, :dtl,
           :cps, :cur, :shp, :spr, :sdt)
    '''), {
        "sts": body.status, "cno": code.ljust(7),
        "enm": body.cust_name_en.ljust(35), "tnm": body.cust_name_th.ljust(50),
        "ta1": body.addr1.ljust(50), "ta2": body.addr2.ljust(50),
        "reg": body.region_code.ljust(1), "are": body.area_code.ljust(1),
        "sub": body.sub_area_code.ljust(1), "amp": body.amphur_code.ljust(2),
        "ctp": body.cust_type.ljust(2), "dtl": body.detail_code.ljust(4),
        "cps": body.salesman_code.ljust(4), "cur": body.currency.ljust(3),
        "shp": body.ship_to.ljust(7), "spr": body.special_price.ljust(1),
        "sdt": body.start_date
    })
    db.commit()
    return get_customer(code, db)


@router.put("/customers/{cust_no}", response_model=CustomerRow)
def update_customer(cust_no: str, body: CustomerUpdate, db: Session = Depends(get_db)):
    code = cust_no.strip()
    chk = db.execute(text('SELECT 1 FROM iszdta."BIKCM1" WHERE TRIM("CNOCM1") = :code'), {"code": code}).fetchone()
    if not chk:
        raise HTTPException(status_code=404, detail=f"ไม่พบข้อมูลลูกหนี้รหัส {code}")

    field_map = {
        "status": ("STSCM1", 1),
        "cust_name_th": ("TNMCM1", 50),
        "cust_name_en": ("ENMCM1", 35),
        "addr1": ("TA1CM1", 50),
        "addr2": ("TA2CM1", 50),
        "region_code": ("REGCM1", 1),
        "area_code": ("ARECM1", 1),
        "sub_area_code": ("SUBCM1", 1),
        "amphur_code": ("AMPCM1", 2),
        "cust_type": ("CTPCM1", 2),
        "detail_code": ("DTLCM1", 4),
        "salesman_code": ("CPSCM1", 4),
        "currency": ("CURCM1", 3),
        "ship_to": ("SHPCM1", 7),
        "special_price": ("SPRCM1", 1),
    }

    sets = []
    params: dict[str, Any] = {"code": code}

    for key, (col, length) in field_map.items():
        val = getattr(body, key)
        if val is not None:
            sets.append(f'"{col}" = :{key}')
            params[key] = str(val).ljust(length)

    if body.start_date is not None:
        sets.append('"SDTCM1" = :start_date')
        params["start_date"] = body.start_date

    if sets:
        db.execute(text(f'UPDATE iszdta."BIKCM1" SET {", ".join(sets)} WHERE TRIM("CNOCM1") = :code'), params)
        db.commit()

    return get_customer(code, db)


@router.delete("/customers/{cust_no}", status_code=status.HTTP_204_NO_CONTENT)
def delete_customer(cust_no: str, db: Session = Depends(get_db)):
    code = cust_no.strip()
    result = db.execute(text('DELETE FROM iszdta."BIKCM1" WHERE TRIM("CNOCM1") = :code'), {"code": code})
    if result.rowcount == 0:
        raise HTTPException(status_code=404, detail=f"ไม่พบข้อมูลลูกหนี้รหัส {code}")
    db.commit()


# ─────────────────────────────────────────────────
# VENDOR (เจ้าหนี้ — SSM140) endpoints — iszdta."BIKVM1"
# ─────────────────────────────────────────────────

@router.get("/vendors", response_model=VendorListResponse)
def list_vendors(
    search: str | None = Query(None, description="ค้นหารหัส/ชื่อ/ที่อยู่เจ้าหนี้"),
    status: str | None = Query(None, description="กรองตามสถานะ A/I"),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=500),
    db: Session = Depends(get_db),
):
    where_parts = ["1=1"]
    params: dict[str, Any] = {}

    if isinstance(search, str) and search.strip():
        q = f"%{search.strip()}%"
        where_parts.append("""(
            TRIM("VNOVM1") ILIKE :search OR
            TRIM("TNMVM1") ILIKE :search OR
            TRIM("ENMVM1") ILIKE :search OR
            TRIM("TA1VM1") ILIKE :search OR
            TRIM("TA2VM1") ILIKE :search
        )""")
        params["search"] = q

    if isinstance(status, str) and status.strip():
        where_parts.append('TRIM("STSVM1") = :status')
        params["status"] = status.strip()

    where_sql = " AND ".join(where_parts)
    offset = (page - 1) * page_size

    total_sql = text(f'SELECT COUNT(*) FROM iszdta."BIKVM1" WHERE {where_sql}')
    total = db.execute(total_sql, params).scalar() or 0

    data_sql = text(f'''
        SELECT "STSVM1", "VNOVM1", "ENMVM1", "TNMVM1", "TA1VM1", "TA2VM1", "TA3VM1",
               "REGVM1", "AREVM1", "SUBVM1", "AMPVM1", "ZIPVM1", "VTPVM1", "CPSVM1",
               "OTPVM1", "SDTVM1"
        FROM iszdta."BIKVM1"
        WHERE {where_sql}
        ORDER BY 
          (CASE WHEN TRIM("VNOVM1") ~ '^[0-9]' THEN 2 ELSE 1 END),
          (CASE WHEN TRIM("VNOVM1") ~ '^[0-9]+$' THEN LPAD(TRIM("VNOVM1"), 10, '0') ELSE TRIM("VNOVM1") END) ASC
        LIMIT :limit OFFSET :offset
    ''')
    rows = db.execute(data_sql, {**params, "limit": page_size, "offset": offset}).fetchall()

    return {
        "items": [VendorRow(**_vm_to_dict(r)) for r in rows],
        "total": total,
        "page": page,
        "page_size": page_size,
    }


@router.get("/vendors/{vendor_code}", response_model=VendorRow)
def get_vendor(vendor_code: str, db: Session = Depends(get_db)):
    code = vendor_code.strip()
    sql = text('''
        SELECT "STSVM1", "VNOVM1", "ENMVM1", "TNMVM1", "TA1VM1", "TA2VM1", "TA3VM1",
               "REGVM1", "AREVM1", "SUBVM1", "AMPVM1", "ZIPVM1", "VTPVM1", "CPSVM1",
               "OTPVM1", "SDTVM1"
        FROM iszdta."BIKVM1"
        WHERE TRIM("VNOVM1") = :code
        LIMIT 1
    ''')
    row = db.execute(sql, {"code": code}).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail=f"ไม่พบข้อมูลเจ้าหนี้รหัส {code}")
    return VendorRow(**_vm_to_dict(row))


@router.post("/vendors", response_model=VendorRow, status_code=status.HTTP_201_CREATED)
def create_vendor(body: VendorCreate, db: Session = Depends(get_db)):
    code = body.vendor_code.strip()
    chk = db.execute(text('SELECT 1 FROM iszdta."BIKVM1" WHERE TRIM("VNOVM1") = :code'), {"code": code}).fetchone()
    if chk:
        raise HTTPException(status_code=409, detail=f"มีเจ้าหนี้รหัส {code} อยู่แล้วในระบบ")

    db.execute(text('''
        INSERT INTO iszdta."BIKVM1"
          ("STSVM1", "VNOVM1", "ENMVM1", "TNMVM1", "TA1VM1", "TA2VM1", "TA3VM1",
           "REGVM1", "AREVM1", "SUBVM1", "AMPVM1", "ZIPVM1", "VTPVM1", "CPSVM1",
           "OTPVM1", "SDTVM1")
        VALUES
          (:sts, :vno, :enm, :tnm, :ta1, :ta2, :ta3,
           :reg, :are, :sub, :amp, :zip, :vtp, :cps,
           :otp, :sdt)
    '''), {
        "sts": body.status, "vno": code.ljust(5),
        "enm": body.eng_name.ljust(35), "tnm": body.thai_name.ljust(50),
        "ta1": body.addr1.ljust(50), "ta2": body.addr2.ljust(50), "ta3": body.addr3.ljust(50),
        "reg": body.region.ljust(1), "are": body.area.ljust(1),
        "sub": body.sub_area.ljust(1), "amp": body.amphur.ljust(2),
        "zip": body.zip_code.ljust(5), "vtp": body.vendor_type.ljust(2),
        "cps": body.contact_code.ljust(4), "otp": body.order_type.ljust(1),
        "sdt": body.start_date
    })
    db.commit()
    return get_vendor(code, db)


@router.put("/vendors/{vendor_code}", response_model=VendorRow)
def update_vendor(vendor_code: str, body: VendorUpdate, db: Session = Depends(get_db)):
    code = vendor_code.strip()
    chk = db.execute(text('SELECT 1 FROM iszdta."BIKVM1" WHERE TRIM("VNOVM1") = :code'), {"code": code}).fetchone()
    if not chk:
        raise HTTPException(status_code=404, detail=f"ไม่พบข้อมูลเจ้าหนี้รหัส {code}")

    field_map = {
        "status": ("STSVM1", 1),
        "thai_name": ("TNMVM1", 50),
        "eng_name": ("ENMVM1", 35),
        "addr1": ("TA1VM1", 50),
        "addr2": ("TA2VM1", 50),
        "addr3": ("TA3VM1", 50),
        "region": ("REGVM1", 1),
        "area": ("AREVM1", 1),
        "sub_area": ("SUBVM1", 1),
        "amphur": ("AMPVM1", 2),
        "zip_code": ("ZIPVM1", 5),
        "vendor_type": ("VTPVM1", 2),
        "order_type": ("OTPVM1", 1),
        "contact_code": ("CPSVM1", 4),
    }

    sets = []
    params: dict[str, Any] = {"code": code}

    for key, (col, length) in field_map.items():
        val = getattr(body, key)
        if val is not None:
            sets.append(f'"{col}" = :{key}')
            params[key] = str(val).ljust(length)

    if body.start_date is not None:
        sets.append('"SDTVM1" = :start_date')
        params["start_date"] = body.start_date

    if sets:
        db.execute(text(f'UPDATE iszdta."BIKVM1" SET {", ".join(sets)} WHERE TRIM("VNOVM1") = :code'), params)
        db.commit()

    return get_vendor(code, db)


@router.delete("/vendors/{vendor_code}", status_code=status.HTTP_204_NO_CONTENT)
def delete_vendor(vendor_code: str, db: Session = Depends(get_db)):
    code = vendor_code.strip()
    result = db.execute(text('DELETE FROM iszdta."BIKVM1" WHERE TRIM("VNOVM1") = :code'), {"code": code})
    if result.rowcount == 0:
        raise HTTPException(status_code=404, detail=f"ไม่พบข้อมูลเจ้าหนี้รหัส {code}")
    db.commit()
