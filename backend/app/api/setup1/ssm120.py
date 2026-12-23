"""
SSM120 / SSM140 — Customer & Vendor Master Router
Maps directly to IBM AS/400 Blueprint:
  - SSM120: Customer Master & A/R Info (iszdta."BIKCM1", iszdta."BIKCMX", iszdta."BIKAM3")
  - SSM140: Vendor Master & A/P Info   (iszdta."BIKVM1", iszdta."BIKVM3", iszdta."BIKVMP", iszdta."BIKYM3")
  - BIKCDE: Code lookups (AT = Department/Acct Type, BA = Bank, PT = Income Type, VT = Vendor Type, CT = Customer Type)
"""
from typing import Any, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import text
from sqlalchemy.orm import Session
from pydantic import BaseModel, Field

from app.database import get_db

router = APIRouter(prefix="/api/v1/ssm120", tags=["SSM120 / SSM140 — Customer & Vendor Master"])

# ─────────────────────────────────────────────────
# Lookups Schemas
# ─────────────────────────────────────────────────
class CodeItem(BaseModel):
    code: str
    name: str

class IncomeTypeItem(BaseModel):
    code: str
    name: str
    tax_rate: float = 0.0

class LookupsResponse(BaseModel):
    departments: list[CodeItem]     # CID = 'AT'
    banks: list[CodeItem]           # CID = 'BA'
    income_types: list[IncomeTypeItem] # CID = 'PT' (with VA2CDE Value-2 tax rate)
    vendor_types: list[CodeItem]    # CID = 'VT'
    customer_types: list[CodeItem]  # CID = 'CT'
    workplaces: list[CodeItem]      # CID = 'CQ' (00 - สำนักงานใหญ่, 01 - สาขา)
    regions: list[CodeItem]         # CID = 'RG' (1 - ในจังหวัดระยอง, 2 - จังหวัดอื่น ๆ)
    areas: list[CodeItem]           # CID = 'AR' (เขตการซื้อ/ขาย)
    sub_areas: list[CodeItem]       # CID = 'SA' (11 - ประเทศไทย, 12 - ฮ่องกง, ...)
    amphurs: list[CodeItem]         # CID = 'AC' (01 - ระยอง, 02 - ชลบุรี, 03 - กทม.)
    detailers: list[CodeItem]       # CID = 'DT' (1001 - ฝ่ายการตลาด)
    currencies: list[CodeItem]      # CID = 'CU' (BHT - บาท)
    contact_persons: list[CodeItem] # CID = 'CP' (1001 - อำนาจ)


# ─────────────────────────────────────────────────
# Department A/P & A/R Account Schemas (F1 Screen SCRN04)
# ─────────────────────────────────────────────────
class DepartmentAccountRow(BaseModel):
    account_type: str               # ACCYM3 / ACCAM3 (4 chars)
    department_name: str = ""       # from BIKCDE CID='AT'
    credit_term: int = 0            # CRTYM3 / CRTAM3 (days)
    credit_limit: float = 0.0       # CRLYM3 / CRLAM3 (baht)
    status: str = "A"               # STSYM3 / STSAM3 (A/I)

class DepartmentAccountSave(BaseModel):
    account_type: str = Field(..., max_length=4)
    credit_term: int = Field(0, ge=0)
    credit_limit: float = Field(0.0, ge=0)
    status: str = Field("A", max_length=1)


# ─────────────────────────────────────────────────
# Vendor Schemas (SSM140 — BIKVM1 + BIKVM3 + BIKVMP)
# ─────────────────────────────────────────────────
class VendorRow(BaseModel):
    vendor_code: str                # VNOVM1 (PK, 5 chars)
    status: str = "A"               # STSVM1 (A/I)
    
    # 1. Vendor & Cheque Info
    thai_name: str = ""             # TNMVM1 (50 chars)
    cheque_name: str = ""           # ENMVM1 (35 chars)
    cheque_addr1: str = ""          # TA1VM1 (50 chars)
    cheque_addr2: str = ""          # TA2VM1 (50 chars)
    cheque_addr3: str = ""          # TA3VM1 (50 chars)
    
    # 2. ภ.ง.ด. / Company Info (BIKVMP)
    company_prefix: str = ""        # PREVM1 (14 chars)
    company_name: str = ""          # BIKVMP.TNMVM1 (50 chars)
    tax_addr1: str = ""             # BIKVMP.TA1VM1 (50 chars)
    tax_addr2: str = ""             # BIKVMP.TA2VM1 (50 chars)
    tax_addr3: str = ""             # BIKVMP.TA3VM1 (50 chars)
    
    # 3. Tax, Banking, WHT Info (BIKVM3 & BIKVM1)
    vendor_type: str = ""           # VTPVM1 (2 chars)
    vendor_type_name: str = ""      # from BIKCDE CID='VT'
    zip_code: str = ""              # ZIPVM1 (5 chars)
    workplace: str = ""             # CPSVM1 (2 chars, e.g. '00')
    branch_no: str = ""             # CP1VM3 (5 chars, e.g. '00000')
    tax_no: str = ""                # TAXVM3 (13 chars)
    bank_code: str = ""             # BNKVM3 (3 chars)
    bank_name: str = ""             # from BIKCDE CID='BA'
    bank_no: str = ""               # BNOVM3 (15 chars)
    beneficiary_charge: str = "N"   # BNFVM3 (1 char: Y/N)
    income_type: str = ""           # TPIVM3 (2 chars)
    income_type_name: str = ""      # from BIKCDE CID='PT'
    wht_rate: float = 0.0           # VPCVM3 (numeric, e.g. 1.00, 3.00)
    
    # A/P Accounts count (from BIKYM3)
    ap_accounts_count: int = 0

    model_config = {"from_attributes": True}


class VendorSave(BaseModel):
    vendor_code: str = Field(..., max_length=5)
    status: str = Field("A", max_length=1)
    
    # 1. Cheque Info
    thai_name: str = Field("", max_length=50)
    cheque_name: str = Field("", max_length=35)
    cheque_addr1: str = Field("", max_length=50)
    cheque_addr2: str = Field("", max_length=50)
    cheque_addr3: str = Field("", max_length=50)
    
    # 2. ภ.ง.ด. Info
    company_prefix: str = Field("", max_length=14)
    company_name: str = Field("", max_length=50)
    tax_addr1: str = Field("", max_length=50)
    tax_addr2: str = Field("", max_length=50)
    tax_addr3: str = Field("", max_length=50)
    
    # 3. Tax, Banking & WHT
    vendor_type: str = Field("", max_length=2)
    zip_code: str = Field("", max_length=5)
    workplace: str = Field("00", max_length=2)
    branch_no: str = Field("00000", max_length=5)
    tax_no: str = Field("", max_length=13)
    bank_code: str = Field("", max_length=3)
    bank_no: str = Field("", max_length=15)
    beneficiary_charge: str = Field("N", max_length=1)
    income_type: str = Field("", max_length=2)
    wht_rate: float = Field(0.0, ge=0)


class VendorListResponse(BaseModel):
    items: list[VendorRow]
    total: int
    page: int
    page_size: int


# ─────────────────────────────────────────────────
# Customer Schemas (SSM120 — BIKCM1 + BIKCMX)
# ─────────────────────────────────────────────────
class CustomerRow(BaseModel):
    cust_no: str                    # CNOCM1 (PK, 7 chars)
    status: str = "A"               # STSCM1 (A/I)
    
    # Main Customer Info & Address
    cust_name_th: str = ""          # TNMCM1 (50 chars)
    cust_name_en: str = ""          # ENMCM1 (35 chars)
    addr1: str = ""                 # TA1CM1 (50 chars)
    addr2: str = ""                 # TA2CM1 (50 chars)
    addr3: str = ""                 # TA2CMX (50 chars from BIKCMX)
    
    # Sales & Region
    region_code: str = ""           # REGCM1 (1 char)
    area_code: str = ""             # ARECM1 (1 char)
    sub_area_code: str = ""         # SUBCM1 (1 char)
    amphur_code: str = ""           # AMPCM1 (2 chars)
    cust_type: str = ""             # CTPCM1 (2 chars)
    cust_type_name: str = ""        # from BIKCDE CID='CT'
    detail_code: str = ""           # DTLCM1 (4 chars)
    salesman_code: str = ""         # CPSCM1 (4 chars)
    contact_person: str = ""        # CPSCM1 (4 chars)
    currency: str = "BHT"           # CURCM1 (3 chars)
    ship_to: str = ""               # SHPCM1 (7 chars)
    shipped_per: str = "L"          # SPRCM1 (1 char, L-Land, S-Sea, A-Air)
    start_date: int = 0             # SDTCM1 (numeric)
    
    # Tax & Workplace info (BIKCMX)
    workplace: str = "00"           # CUSCMX (10 chars, e.g. '00')
    branch_no: str = "00000"        # BRNCMX (5 chars, e.g. '00000')
    tax_id: str = ""                # TAXCMX (20 chars)
    ps_code: str = ""               # PSCCMX (15 chars)
    tel: str = ""                   # TELCMX (15 chars)
    income_type: str = ""           # TPICMX (2 chars)
    income_type_name: str = ""      # from BIKCDE CID='PT'
    wht_rate: float = 0.0           # VPCCMX (numeric, e.g. 1.00, 3.00)
    
    # A/R Accounts count (from BIKAM3)
    ar_accounts_count: int = 0

    model_config = {"from_attributes": True}


class CustomerSave(BaseModel):
    cust_no: str = Field(..., max_length=7)
    status: str = Field("A", max_length=1)
    cust_name_th: str = Field("", max_length=50)
    cust_name_en: str = Field("", max_length=35)
    addr1: str = Field("", max_length=50)
    addr2: str = Field("", max_length=50)
    addr3: str = Field("", max_length=50)
    region_code: str = Field("", max_length=1)
    area_code: str = Field("", max_length=1)
    sub_area_code: str = Field("", max_length=1)
    amphur_code: str = Field("", max_length=2)
    cust_type: str = Field("", max_length=2)
    detail_code: str = Field("", max_length=4)
    salesman_code: str = Field("", max_length=4)
    contact_person: str = Field("", max_length=4)
    currency: str = Field("BHT", max_length=3)
    ship_to: str = Field("", max_length=7)
    shipped_per: str = Field("L", max_length=1)
    start_date: int = Field(0)
    
    # Tax info
    workplace: str = Field("00", max_length=10)
    branch_no: str = Field("00000", max_length=5)
    tax_id: str = Field("", max_length=20)
    ps_code: str = Field("", max_length=15)
    tel: str = Field("", max_length=15)
    income_type: str = Field("", max_length=2)
    wht_rate: float = Field(0.0, ge=0)


class CustomerListResponse(BaseModel):
    items: list[CustomerRow]
    total: int
    page: int
    page_size: int


# ─────────────────────────────────────────────────
# LOOKUPS ENDPOINT
# ─────────────────────────────────────────────────
@router.get("/lookups", response_model=LookupsResponse)
def get_lookups(db: Session = Depends(get_db)):
    """Fetch dropdown lookups from BIKCDE for departments, banks, income types, workplaces, regions, etc."""
    sql = text('''
        SELECT TRIM("CIDCDE") as cid, TRIM("CNOCDE") as cno, TRIM("TNMCDE") as tnm, COALESCE("VA2CDE", 0.0) as va2
        FROM iszdta."BIKCDE"
        WHERE "CIDCDE" IN ('AT', 'BA', 'PT', 'VT', 'CT', 'CQ', 'RG', 'AR', 'SA', 'AC', 'DT', 'CU', 'CP')
          AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
        ORDER BY "CIDCDE", "CNOCDE"
    ''')
    rows = db.execute(sql).fetchall()
    
    dept_map: dict[str, str] = {}
    bank_map: dict[str, str] = {}
    income_map: dict[str, tuple[str, float]] = {}
    vt_map: dict[str, str] = {}
    ct_map: dict[str, str] = {}
    workplace_map: dict[str, str] = {}
    region_map: dict[str, str] = {}
    area_map: dict[str, str] = {}
    sub_area_map: dict[str, str] = {}
    amphur_map: dict[str, str] = {}
    detailer_map: dict[str, str] = {}
    currency_map: dict[str, str] = {}
    contact_person_map: dict[str, str] = {}
    
    for r in rows:
        cid, cno, tnm = r[0], r[1], r[2] or ""
        va2 = float(r[3] or 0.0)
        if cid == 'AT':
            dept_map[cno] = tnm
        elif cid == 'BA':
            bank_map[cno] = tnm
        elif cid == 'PT':
            income_map[cno] = (tnm, va2)
        elif cid == 'VT':
            vt_map[cno] = tnm
        elif cid == 'CT':
            ct_map[cno] = tnm
        elif cid == 'CQ':
            workplace_map[cno] = tnm
        elif cid == 'RG':
            region_map[cno] = tnm
        elif cid == 'AR':
            area_map[cno] = tnm
        elif cid == 'SA':
            sub_area_map[cno] = tnm
        elif cid == 'AC':
            amphur_map[cno] = tnm
        elif cid == 'DT':
            detailer_map[cno] = tnm
        elif cid == 'CU':
            currency_map[cno] = tnm
        elif cid == 'CP':
            contact_person_map[cno] = tnm
            
    from app.api.shared.salesman_master import fetch_master_salesmen
    paymas_salesmen = fetch_master_salesmen(db, limit=600)
    detailer_items = [CodeItem(code=s["code"], name=s["name"]) for s in paymas_salesmen] or [
        CodeItem(code=k, name=v) for k, v in detailer_map.items()
    ]
    return {
        "departments": [CodeItem(code=k, name=v) for k, v in dept_map.items()],
        "banks": [CodeItem(code=k, name=v) for k, v in bank_map.items()],
        "income_types": [IncomeTypeItem(code=k, name=v[0], tax_rate=v[1]) for k, v in income_map.items()],
        "vendor_types": [CodeItem(code=k, name=v) for k, v in vt_map.items()],
        "customer_types": [CodeItem(code=k, name=v) for k, v in ct_map.items()],
        "workplaces": [CodeItem(code=k, name=v) for k, v in workplace_map.items()],
        "regions": [CodeItem(code=k, name=v) for k, v in region_map.items()],
        "areas": [CodeItem(code=k, name=v) for k, v in area_map.items()],
        "sub_areas": [CodeItem(code=k, name=v) for k, v in sub_area_map.items()],
        "amphurs": [CodeItem(code=k, name=v) for k, v in amphur_map.items()],
        "detailers": detailer_items,
        "currencies": [CodeItem(code=k, name=v) for k, v in currency_map.items()],
        "contact_persons": [CodeItem(code=k, name=v) for k, v in contact_person_map.items()],
    }


# ─────────────────────────────────────────────────
# VENDOR (เจ้าหนี้ — SSM140)
# ─────────────────────────────────────────────────
def _v_to_row(r) -> VendorRow:
    # r has columns from BIKVM1, BIKVM3, BIKVMP, lookups
    raw_vpc = float(r.VPCVM3) if hasattr(r, "VPCVM3") and r.VPCVM3 is not None else 0.0
    pt_rate = float(r.PT_RATE) if hasattr(r, "PT_RATE") and r.PT_RATE is not None else 0.0
    rate = raw_vpc if raw_vpc > 0 else pt_rate

    return VendorRow(
        vendor_code=(r.VNOVM1 or "").strip(),
        status=(r.STSVM1 or "A").strip(),
        thai_name=(r.TNMVM1 or "").strip(),
        cheque_name=(r.ENMVM1 or "").strip(),
        cheque_addr1=(r.TA1VM1 or "").strip(),
        cheque_addr2=(r.TA2VM1 or "").strip(),
        cheque_addr3=(r.TA3VM1 or "").strip(),
        company_prefix=(r.PREVM1 or "").strip() if hasattr(r, "PREVM1") and r.PREVM1 else "",
        company_name=(r.P_TNM or "").strip() if hasattr(r, "P_TNM") and r.P_TNM else (r.TNMVM1 or "").strip(),
        tax_addr1=(r.P_TA1 or "").strip() if hasattr(r, "P_TA1") and r.P_TA1 else (r.TA1VM1 or "").strip(),
        tax_addr2=(r.P_TA2 or "").strip() if hasattr(r, "P_TA2") and r.P_TA2 else (r.TA2VM1 or "").strip(),
        tax_addr3=(r.P_TA3 or "").strip() if hasattr(r, "P_TA3") and r.P_TA3 else (r.TA3VM1 or "").strip(),
        vendor_type=(r.VTPVM1 or "").strip(),
        vendor_type_name=(r.VT_NAME or "").strip() if hasattr(r, "VT_NAME") and r.VT_NAME else "",
        zip_code=(r.ZIPVM1 or "").strip(),
        workplace=(r.CPSVM1 or "00").strip(),
        branch_no=(r.CP1VM3 or "00000").strip() if hasattr(r, "CP1VM3") and r.CP1VM3 else "00000",
        tax_no=(r.TAXVM3 or "").strip() if hasattr(r, "TAXVM3") and r.TAXVM3 else "",
        bank_code=(r.BNKVM3 or "").strip() if hasattr(r, "BNKVM3") and r.BNKVM3 else "",
        bank_name=(r.BA_NAME or "").strip() if hasattr(r, "BA_NAME") and r.BA_NAME else "",
        bank_no=(r.BNOVM3 or "").strip() if hasattr(r, "BNOVM3") and r.BNOVM3 else "",
        beneficiary_charge=(r.BNFVM3 or "N").strip() if hasattr(r, "BNFVM3") and r.BNFVM3 else "N",
        income_type=(r.TPIVM3 or "").strip() if hasattr(r, "TPIVM3") and r.TPIVM3 else "",
        income_type_name=(r.PT_NAME or "").strip() if hasattr(r, "PT_NAME") and r.PT_NAME else "",
        wht_rate=rate,
        ap_accounts_count=int(r.AP_CNT or 0) if hasattr(r, "AP_CNT") and r.AP_CNT else 0,
    )


@router.get("/vendors", response_model=VendorListResponse)
def list_vendors(
    search: str | None = Query(None, description="ค้นหารหัส/ชื่อ/เลขผู้เสียภาษี/ที่อยู่"),
    status: str | None = Query(None, description="กรองตามสถานะ A/I"),
    sort: str = Query("asc", description="Sort order: asc or desc"),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=500),
    db: Session = Depends(get_db),
):
    where_parts = ["1=1"]
    params: dict[str, Any] = {}

    if isinstance(search, str) and search.strip():
        q = f"%{search.strip()}%"
        where_parts.append("""(
            TRIM(v."VNOVM1") ILIKE :search OR
            TRIM(v."TNMVM1") ILIKE :search OR
            TRIM(v."ENMVM1") ILIKE :search OR
            TRIM(m3."TAXVM3") ILIKE :search OR
            TRIM(v."TA1VM1") ILIKE :search
        )""")
        params["search"] = q

    if isinstance(status, str) and status.strip():
        where_parts.append('TRIM(v."STSVM1") = :status')
        params["status"] = status.strip()

    where_sql = " AND ".join(where_parts)
    offset = (page - 1) * page_size

    total_sql = text(f'''
        SELECT COUNT(*)
        FROM iszdta."BIKVM1" v
        LEFT JOIN iszdta."BIKVM3" m3 ON TRIM(m3."VNOVM3") = TRIM(v."VNOVM1")
        WHERE {where_sql}
    ''')
    total = db.execute(total_sql, params).scalar() or 0

    data_sql = text(f'''
        SELECT 
            v."STSVM1", v."VNOVM1", v."ENMVM1", v."TNMVM1", 
            v."TA1VM1", v."TA2VM1", v."TA3VM1", v."ZIPVM1", 
            v."VTPVM1", v."CPSVM1",
            p."PREVM1", p."TNMVM1" as "P_TNM", 
            p."TA1VM1" as "P_TA1", p."TA2VM1" as "P_TA2", p."TA3VM1" as "P_TA3",
            m3."TAXVM3", m3."CP1VM3", m3."BNKVM3", m3."BNOVM3", 
            m3."BNFVM3", m3."TPIVM3", m3."VPCVM3",
            vt."TNMCDE" as "VT_NAME",
            ba."TNMCDE" as "BA_NAME",
            pt."TNMCDE" as "PT_NAME",
            pt."VA2CDE" as "PT_RATE",
            (SELECT COUNT(*) FROM iszdta."BIKYM3" y WHERE TRIM(y."VNOYM3") = TRIM(v."VNOVM1")) as "AP_CNT"
        FROM iszdta."BIKVM1" v
        LEFT JOIN iszdta."BIKVMP" p ON TRIM(p."VNOVM1") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKVM3" m3 ON TRIM(m3."VNOVM3") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKCDE" vt ON vt."CIDCDE" = 'VT' AND TRIM(vt."CNOCDE") = TRIM(v."VTPVM1")
        LEFT JOIN iszdta."BIKCDE" ba ON ba."CIDCDE" = 'BA' AND TRIM(ba."CNOCDE") = TRIM(m3."BNKVM3")
        LEFT JOIN iszdta."BIKCDE" pt ON pt."CIDCDE" = 'PT' AND TRIM(pt."CNOCDE") = TRIM(m3."TPIVM3")
        WHERE {where_sql}
        ORDER BY 
          (CASE WHEN TRIM(v."VNOVM1") ~ '^[0-9]' THEN 2 ELSE 1 END),
          (CASE WHEN TRIM(v."VNOVM1") ~ '^[0-9]+$' THEN LPAD(TRIM(v."VNOVM1"), 10, '0') ELSE TRIM(v."VNOVM1") END) ASC
        LIMIT :limit OFFSET :offset
    ''')
    rows = db.execute(data_sql, {**params, "limit": page_size, "offset": offset}).fetchall()

    return {
        "items": [_v_to_row(r) for r in rows],
        "total": total,
        "page": page,
        "page_size": page_size,
    }


@router.get("/vendors/{vendor_code}", response_model=VendorRow)
def get_vendor(vendor_code: str, db: Session = Depends(get_db)):
    code = vendor_code.strip()
    sql = text('''
        SELECT 
            v."STSVM1", v."VNOVM1", v."ENMVM1", v."TNMVM1", 
            v."TA1VM1", v."TA2VM1", v."TA3VM1", v."ZIPVM1", 
            v."VTPVM1", v."CPSVM1",
            p."PREVM1", p."TNMVM1" as "P_TNM", 
            p."TA1VM1" as "P_TA1", p."TA2VM1" as "P_TA2", p."TA3VM1" as "P_TA3",
            m3."TAXVM3", m3."CP1VM3", m3."BNKVM3", m3."BNOVM3", 
            m3."BNFVM3", m3."TPIVM3", m3."VPCVM3",
            vt."TNMCDE" as "VT_NAME",
            ba."TNMCDE" as "BA_NAME",
            pt."TNMCDE" as "PT_NAME",
            pt."VA2CDE" as "PT_RATE",
            (SELECT COUNT(*) FROM iszdta."BIKYM3" y WHERE TRIM(y."VNOYM3") = TRIM(v."VNOVM1")) as "AP_CNT"
        FROM iszdta."BIKVM1" v
        LEFT JOIN iszdta."BIKVMP" p ON TRIM(p."VNOVM1") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKVM3" m3 ON TRIM(m3."VNOVM3") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKCDE" vt ON vt."CIDCDE" = 'VT' AND TRIM(vt."CNOCDE") = TRIM(v."VTPVM1")
        LEFT JOIN iszdta."BIKCDE" ba ON ba."CIDCDE" = 'BA' AND TRIM(ba."CNOCDE") = TRIM(m3."BNKVM3")
        LEFT JOIN iszdta."BIKCDE" pt ON pt."CIDCDE" = 'PT' AND TRIM(pt."CNOCDE") = TRIM(m3."TPIVM3")
        WHERE TRIM(v."VNOVM1") = :code
        LIMIT 1
    ''')
    row = db.execute(sql, {"code": code}).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail=f"ไม่พบข้อมูลเจ้าหนี้รหัส {code}")
    return _v_to_row(row)


@router.post("/vendors", response_model=VendorRow, status_code=status.HTTP_201_CREATED)
def create_vendor(body: VendorSave, db: Session = Depends(get_db)):
    code = body.vendor_code.strip()
    chk = db.execute(text('SELECT 1 FROM iszdta."BIKVM1" WHERE TRIM("VNOVM1") = :code'), {"code": code}).fetchone()
    if chk:
        raise HTTPException(status_code=409, detail=f"มีเจ้าหนี้รหัส {code} อยู่แล้วในระบบ")

    # 1. Insert into BIKVM1
    db.execute(text('''
        INSERT INTO iszdta."BIKVM1"
          ("STSVM1", "VNOVM1", "ENMVM1", "TNMVM1", "TA1VM1", "TA2VM1", "TA3VM1",
           "ZIPVM1", "VTPVM1", "CPSVM1")
        VALUES
          (:sts, :vno, :enm, :tnm, :ta1, :ta2, :ta3,
           :zip, :vtp, :cps)
    '''), {
        "sts": body.status, "vno": code.ljust(5),
        "enm": body.cheque_name.ljust(35), "tnm": body.thai_name.ljust(50),
        "ta1": body.cheque_addr1.ljust(50), "ta2": body.cheque_addr2.ljust(50), "ta3": body.cheque_addr3.ljust(50),
        "zip": body.zip_code.ljust(5), "vtp": body.vendor_type.ljust(2),
        "cps": body.workplace.ljust(4),
    })

    # 2. Insert into BIKVM3
    db.execute(text('''
        INSERT INTO iszdta."BIKVM3"
          ("STSVM3", "VNOVM3", "TAXVM3", "CP1VM3", "BNKVM3", "BNOVM3", "BNFVM3", "TPIVM3", "VPCVM3")
        VALUES
          (:sts, :vno, :tax, :cp1, :bnk, :bno, :bnf, :tpi, :vpc)
    '''), {
        "sts": body.status, "vno": code.ljust(5),
        "tax": body.tax_no.ljust(13), "cp1": body.branch_no.ljust(5),
        "bnk": body.bank_code.ljust(3), "bno": body.bank_no.ljust(15),
        "bnf": body.beneficiary_charge.ljust(1), "tpi": body.income_type.ljust(2),
        "vpc": body.wht_rate,
    })

    # 3. Upsert into BIKVMP (if company info provided)
    if body.company_name or body.company_prefix:
        db.execute(text('''
            INSERT INTO iszdta."BIKVMP"
              ("STSVM1", "VNOVM1", "PREVM1", "TNMVM1", "TA1VM1", "TA2VM1", "TA3VM1")
            VALUES
              (:sts, :vno, :pre, :tnm, :ta1, :ta2, :ta3)
        '''), {
            "sts": body.status, "vno": code.ljust(5),
            "pre": body.company_prefix.ljust(14),
            "tnm": body.company_name.ljust(50),
            "ta1": (body.tax_addr1 or body.cheque_addr1).ljust(50),
            "ta2": (body.tax_addr2 or body.cheque_addr2).ljust(50),
            "ta3": (body.tax_addr3 or body.cheque_addr3).ljust(50),
        })

    db.commit()
    return get_vendor(code, db)


@router.put("/vendors/{vendor_code}", response_model=VendorRow)
def update_vendor(vendor_code: str, body: VendorSave, db: Session = Depends(get_db)):
    code = vendor_code.strip()
    chk = db.execute(text('SELECT 1 FROM iszdta."BIKVM1" WHERE TRIM("VNOVM1") = :code'), {"code": code}).fetchone()
    if not chk:
        raise HTTPException(status_code=404, detail=f"ไม่พบข้อมูลเจ้าหนี้รหัส {code}")

    # 1. Update BIKVM1
    db.execute(text('''
        UPDATE iszdta."BIKVM1"
        SET "STSVM1" = :sts,
            "TNMVM1" = :tnm,
            "ENMVM1" = :enm,
            "TA1VM1" = :ta1,
            "TA2VM1" = :ta2,
            "TA3VM1" = :ta3,
            "ZIPVM1" = :zip,
            "VTPVM1" = :vtp,
            "CPSVM1" = :cps
        WHERE TRIM("VNOVM1") = :code
    '''), {
        "code": code,
        "sts": body.status,
        "tnm": body.thai_name.ljust(50),
        "enm": body.cheque_name.ljust(35),
        "ta1": body.cheque_addr1.ljust(50),
        "ta2": body.cheque_addr2.ljust(50),
        "ta3": body.cheque_addr3.ljust(50),
        "zip": body.zip_code.ljust(5),
        "vtp": body.vendor_type.ljust(2),
        "cps": body.workplace.ljust(4),
    })

    # 2. Upsert BIKVM3
    chk_m3 = db.execute(text('SELECT 1 FROM iszdta."BIKVM3" WHERE TRIM("VNOVM3") = :code'), {"code": code}).fetchone()
    if chk_m3:
        db.execute(text('''
            UPDATE iszdta."BIKVM3"
            SET "STSVM3" = :sts,
                "TAXVM3" = :tax,
                "CP1VM3" = :cp1,
                "BNKVM3" = :bnk,
                "BNOVM3" = :bno,
                "BNFVM3" = :bnf,
                "TPIVM3" = :tpi,
                "VPCVM3" = :vpc
            WHERE TRIM("VNOVM3") = :code
        '''), {
            "code": code,
            "sts": body.status,
            "tax": body.tax_no.ljust(13),
            "cp1": body.branch_no.ljust(5),
            "bnk": body.bank_code.ljust(3),
            "bno": body.bank_no.ljust(15),
            "bnf": body.beneficiary_charge.ljust(1),
            "tpi": body.income_type.ljust(2),
            "vpc": body.wht_rate,
        })
    else:
        db.execute(text('''
            INSERT INTO iszdta."BIKVM3"
              ("STSVM3", "VNOVM3", "TAXVM3", "CP1VM3", "BNKVM3", "BNOVM3", "BNFVM3", "TPIVM3", "VPCVM3")
            VALUES
              (:sts, :vno, :tax, :cp1, :bnk, :bno, :bnf, :tpi, :vpc)
        '''), {
            "sts": body.status, "vno": code.ljust(5),
            "tax": body.tax_no.ljust(13), "cp1": body.branch_no.ljust(5),
            "bnk": body.bank_code.ljust(3), "bno": body.bank_no.ljust(15),
            "bnf": body.beneficiary_charge.ljust(1), "tpi": body.income_type.ljust(2),
            "vpc": body.wht_rate,
        })

    # 3. Upsert BIKVMP
    chk_p = db.execute(text('SELECT 1 FROM iszdta."BIKVMP" WHERE TRIM("VNOVM1") = :code'), {"code": code}).fetchone()
    if chk_p:
        db.execute(text('''
            UPDATE iszdta."BIKVMP"
            SET "STSVM1" = :sts,
                "PREVM1" = :pre,
                "TNMVM1" = :tnm,
                "TA1VM1" = :ta1,
                "TA2VM1" = :ta2,
                "TA3VM1" = :ta3
            WHERE TRIM("VNOVM1") = :code
        '''), {
            "code": code,
            "sts": body.status,
            "pre": body.company_prefix.ljust(14),
            "tnm": (body.company_name or body.thai_name).ljust(50),
            "ta1": (body.tax_addr1 or body.cheque_addr1).ljust(50),
            "ta2": (body.tax_addr2 or body.cheque_addr2).ljust(50),
            "ta3": (body.tax_addr3 or body.cheque_addr3).ljust(50),
        })
    elif body.company_name or body.company_prefix or body.tax_addr1:
        db.execute(text('''
            INSERT INTO iszdta."BIKVMP"
              ("STSVM1", "VNOVM1", "PREVM1", "TNMVM1", "TA1VM1", "TA2VM1", "TA3VM1")
            VALUES
              (:sts, :vno, :pre, :tnm, :ta1, :ta2, :ta3)
        '''), {
            "sts": body.status, "vno": code.ljust(5),
            "pre": body.company_prefix.ljust(14),
            "tnm": (body.company_name or body.thai_name).ljust(50),
            "ta1": (body.tax_addr1 or body.cheque_addr1).ljust(50),
            "ta2": (body.tax_addr2 or body.cheque_addr2).ljust(50),
            "ta3": (body.tax_addr3 or body.cheque_addr3).ljust(50),
        })

    db.commit()
    return get_vendor(code, db)


@router.delete("/vendors/{vendor_code}", status_code=status.HTTP_204_NO_CONTENT)
def delete_vendor(vendor_code: str, db: Session = Depends(get_db)):
    code = vendor_code.strip()
    result = db.execute(text('DELETE FROM iszdta."BIKVM1" WHERE TRIM("VNOVM1") = :code'), {"code": code})
    if result.rowcount == 0:
        raise HTTPException(status_code=404, detail=f"ไม่พบข้อมูลเจ้าหนี้รหัส {code}")
    db.execute(text('DELETE FROM iszdta."BIKVM3" WHERE TRIM("VNOVM3") = :code'), {"code": code})
    db.execute(text('DELETE FROM iszdta."BIKVMP" WHERE TRIM("VNOVM1") = :code'), {"code": code})
    db.execute(text('DELETE FROM iszdta."BIKYM3" WHERE TRIM("VNOYM3") = :code'), {"code": code})
    db.commit()


# ─────────────────────────────────────────────────
# VENDOR A/P ACCOUNTS & CREDIT TERMS (F1 — SCRN04)
# ─────────────────────────────────────────────────
@router.get("/vendors/{vendor_code}/ap-accounts", response_model=list[DepartmentAccountRow])
def list_vendor_ap_accounts(vendor_code: str, db: Session = Depends(get_db)):
    code = vendor_code.strip()
    sql = text('''
        SELECT y."ACCYM3", c."TNMCDE", y."CRTYM3", y."CRLYM3", y."STSYM3"
        FROM iszdta."BIKYM3" y
        LEFT JOIN iszdta."BIKCDE" c ON c."CIDCDE" = 'AT' AND TRIM(c."CNOCDE") = TRIM(y."ACCYM3")
        WHERE TRIM(y."VNOYM3") = :code
        ORDER BY 
          (CASE WHEN TRIM(y."ACCYM3") ~ '^[0-9]' THEN 2 ELSE 1 END),
          (CASE WHEN TRIM(y."ACCYM3") ~ '^[0-9]+$' THEN LPAD(TRIM(y."ACCYM3"), 10, '0') ELSE TRIM(y."ACCYM3") END) ASC
    ''')
    rows = db.execute(sql, {"code": code}).fetchall()
    return [
        DepartmentAccountRow(
            account_type=(r[0] or "").strip(),
            department_name=(r[1] or "").strip(),
            credit_term=int(r[2] or 0),
            credit_limit=float(r[3] or 0.0),
            status=(r[4] or "A").strip(),
        )
        for r in rows
    ]


@router.post("/vendors/{vendor_code}/ap-accounts", response_model=DepartmentAccountRow, status_code=status.HTTP_201_CREATED)
def save_vendor_ap_account(vendor_code: str, body: DepartmentAccountSave, db: Session = Depends(get_db)):
    code = vendor_code.strip()
    acc = body.account_type.strip()
    
    try:
        # Check if vendor exists
        v = db.execute(text('SELECT "STSVM1", "REGVM1", "AREVM1", "SUBVM1", "AMPVM1", "VTPVM1", "CPSVM1" FROM iszdta."BIKVM1" WHERE TRIM("VNOVM1") = :code'), {"code": code}).fetchone()
        if not v:
            raise HTTPException(status_code=404, detail=f"ไม่พบข้อมูลเจ้าหนี้รหัส {code}")

        chk = db.execute(text('''
            SELECT 1 FROM iszdta."BIKYM3" WHERE TRIM("VNOYM3") = :code AND TRIM("ACCYM3") = :acc
        '''), {"code": code, "acc": acc}).fetchone()

        if chk:
            db.execute(text('''
                UPDATE iszdta."BIKYM3"
                SET "STSYM3" = :sts, "CRTYM3" = :crt, "CRLYM3" = :crl
                WHERE TRIM("VNOYM3") = :code AND TRIM("ACCYM3") = :acc
            '''), {"code": code, "acc": acc, "sts": body.status, "crt": body.credit_term, "crl": body.credit_limit})
        else:
            # Check if CNOYM3 exists in BIKYM3 table
            has_cno = db.execute(text('''
                SELECT 1 FROM information_schema.columns 
                WHERE table_schema = 'iszdta' AND table_name = 'BIKYM3' AND column_name = 'CNOYM3'
            ''')).fetchone()

            if has_cno:
                db.execute(text('''
                    INSERT INTO iszdta."BIKYM3"
                      ("STSYM3", "VNOYM3", "CNOYM3", "ACCYM3", "CRTYM3", "CRLYM3", "REGYM3", "AREYM3", "SUBYM3", "AMPYM3", "VTPYM3", "CPSYM3")
                    VALUES
                      (:sts, :vno, :cno, :acc, :crt, :crl, :reg, :are, :sub, :amp, :vtp, :cps)
                '''), {
                    "sts": body.status, "vno": code.ljust(5), "cno": code.ljust(5), "acc": acc.ljust(4),
                    "crt": body.credit_term, "crl": body.credit_limit,
                    "reg": getattr(v, "REGVM1", " ") or " ", "are": getattr(v, "AREVM1", " ") or " ", "sub": getattr(v, "SUBVM1", " ") or " ",
                    "amp": getattr(v, "AMPVM1", "  ") or "  ", "vtp": getattr(v, "VTPVM1", "  ") or "  ", "cps": getattr(v, "CPSVM1", "    ") or "    ",
                })
            else:
                db.execute(text('''
                    INSERT INTO iszdta."BIKYM3"
                      ("STSYM3", "VNOYM3", "ACCYM3", "CRTYM3", "CRLYM3", "REGYM3", "AREYM3", "SUBYM3", "AMPYM3", "VTPYM3", "CPSYM3")
                    VALUES
                      (:sts, :vno, :acc, :crt, :crl, :reg, :are, :sub, :amp, :vtp, :cps)
                '''), {
                    "sts": body.status, "vno": code.ljust(5), "acc": acc.ljust(4),
                    "crt": body.credit_term, "crl": body.credit_limit,
                    "reg": getattr(v, "REGVM1", " ") or " ", "are": getattr(v, "AREVM1", " ") or " ", "sub": getattr(v, "SUBVM1", " ") or " ",
                    "amp": getattr(v, "AMPVM1", "  ") or "  ", "vtp": getattr(v, "VTPVM1", "  ") or "  ", "cps": getattr(v, "CPSVM1", "    ") or "    ",
                })
        db.commit()

        dept_name = db.execute(text('''
            SELECT TRIM("TNMCDE") FROM iszdta."BIKCDE" WHERE "CIDCDE" = 'AT' AND TRIM("CNOCDE") = :acc LIMIT 1
        '''), {"acc": acc}).scalar() or ""

        return DepartmentAccountRow(
            account_type=acc,
            department_name=dept_name,
            credit_term=body.credit_term,
            credit_limit=body.credit_limit,
            status=body.status,
        )
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"เกิดข้อผิดพลาดในการบันทึกแผนก: {str(e)}")


@router.delete("/vendors/{vendor_code}/ap-accounts/{account_type}", status_code=status.HTTP_204_NO_CONTENT)
def delete_vendor_ap_account(vendor_code: str, account_type: str, db: Session = Depends(get_db)):
    code = vendor_code.strip()
    acc = account_type.strip()
    try:
        result = db.execute(text('''
            DELETE FROM iszdta."BIKYM3" WHERE TRIM("VNOYM3") = :code AND TRIM("ACCYM3") = :acc
        '''), {"code": code, "acc": acc})
        if result.rowcount == 0:
            raise HTTPException(status_code=404, detail="ไม่พบข้อมูลแผนกของเจ้าหนี้นี้")
        db.commit()
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"เกิดข้อผิดพลาดในการลบแผนก: {str(e)}")


# ─────────────────────────────────────────────────
# CUSTOMER (ลูกหนี้ — SSM120)
# ─────────────────────────────────────────────────
_bikcmx_wht_ensured = False


def _ensure_bikcmx_wht_columns(db: Session) -> None:
    global _bikcmx_wht_ensured
    if _bikcmx_wht_ensured:
        return
    db.execute(text('ALTER TABLE iszdta."BIKCMX" ADD COLUMN IF NOT EXISTS "TPICMX" character(2) DEFAULT \'\''))
    db.execute(text('ALTER TABLE iszdta."BIKCMX" ADD COLUMN IF NOT EXISTS "VPCCMX" numeric(5, 2) DEFAULT 0'))
    db.commit()
    _bikcmx_wht_ensured = True


def _c_to_row(r) -> CustomerRow:
    raw_vpc = float(r.VPCCMX) if hasattr(r, "VPCCMX") and r.VPCCMX is not None else 0.0
    pt_rate = float(r.PT_RATE) if hasattr(r, "PT_RATE") and r.PT_RATE is not None else 0.0
    rate = raw_vpc if raw_vpc > 0 else pt_rate
    return CustomerRow(
        cust_no=(r.CNOCM1 or "").strip(),
        status=(r.STSCM1 or "A").strip(),
        cust_name_th=(r.TNMCM1 or "").strip(),
        cust_name_en=(r.ENMCM1 or "").strip(),
        addr1=(r.TA1CM1 or "").strip(),
        addr2=(r.TA2CM1 or "").strip(),
        addr3=(r.TA2CMX or "").strip() if hasattr(r, "TA2CMX") and r.TA2CMX else "",
        region_code=(r.REGCM1 or "").strip(),
        area_code=(r.ARECM1 or "").strip(),
        sub_area_code=(r.SUBCM1 or "").strip(),
        amphur_code=(r.AMPCM1 or "").strip(),
        cust_type=(r.CTPCM1 or "").strip(),
        cust_type_name=(r.CT_NAME or "").strip() if hasattr(r, "CT_NAME") and r.CT_NAME else "",
        detail_code=(r.DTLCM1 or "").strip(),
        salesman_code=(r.CPSCM1 or "").strip(),
        contact_person=(r.CPSCM1 or "").strip(),
        currency=(r.CURCM1 or "BHT").strip() if (r.CURCM1 and r.CURCM1.strip()) else "BHT",
        ship_to=(r.SHPCM1 or "").strip() if hasattr(r, "SHPCM1") and r.SHPCM1 else "",
        shipped_per=(r.SPRCM1 or "L").strip() if hasattr(r, "SPRCM1") and r.SPRCM1 else "L",
        start_date=int(r.SDTCM1 or 0),
        workplace=(r.CUSCMX or "00").strip() if hasattr(r, "CUSCMX") and r.CUSCMX else "00",
        branch_no=(r.BRNCMX or "00000").strip() if hasattr(r, "BRNCMX") and r.BRNCMX else "00000",
        tax_id=(r.TAXCMX or "").strip() if hasattr(r, "TAXCMX") and r.TAXCMX else "",
        ps_code=(r.PSCCMX or "").strip() if hasattr(r, "PSCCMX") and r.PSCCMX else "",
        tel=(r.TELCMX or "").strip() if hasattr(r, "TELCMX") and r.TELCMX else "",
        income_type=(r.TPICMX or "").strip() if hasattr(r, "TPICMX") and r.TPICMX else "",
        income_type_name=(r.PT_NAME or "").strip() if hasattr(r, "PT_NAME") and r.PT_NAME else "",
        wht_rate=rate,
        ar_accounts_count=int(r.AR_CNT or 0) if hasattr(r, "AR_CNT") and r.AR_CNT else 0,
    )


@router.get("/customers", response_model=CustomerListResponse)
def list_customers(
    search: str | None = Query(None, description="ค้นหารหัส/ชื่อ/เลขผู้เสียภาษี/ที่อยู่"),
    status: str | None = Query(None, description="กรองตามสถานะ A/I"),
    sort: str = Query("asc", description="Sort order: asc or desc"),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=500),
    db: Session = Depends(get_db),
):
    _ensure_bikcmx_wht_columns(db)
    where_parts = ["1=1"]
    params: dict[str, Any] = {}

    if isinstance(search, str) and search.strip():
        q = f"%{search.strip()}%"
        where_parts.append("""(
            TRIM(c."CNOCM1") ILIKE :search OR
            TRIM(c."TNMCM1") ILIKE :search OR
            TRIM(c."ENMCM1") ILIKE :search OR
            TRIM(x."TAXCMX") ILIKE :search OR
            TRIM(c."TA1CM1") ILIKE :search
        )""")
        params["search"] = q

    if isinstance(status, str) and status.strip():
        where_parts.append('TRIM(c."STSCM1") = :status')
        params["status"] = status.strip()

    where_sql = " AND ".join(where_parts)
    offset = (page - 1) * page_size

    total_sql = text(f'''
        SELECT COUNT(*)
        FROM iszdta."BIKCM1" c
        LEFT JOIN iszdta."BIKCMX" x ON TRIM(x."CNOCMX") = TRIM(c."CNOCM1")
        WHERE {where_sql}
    ''')
    total = db.execute(total_sql, params).scalar() or 0

    sort_dir = "DESC" if (sort or "asc").strip().lower() == "desc" else "ASC"
    order_prefix = (
        "(CASE WHEN TRIM(c.\"CNOCM1\") ~ '^[0-9]' THEN 1 ELSE 2 END)"
        if sort_dir == "DESC"
        else "(CASE WHEN TRIM(c.\"CNOCM1\") ~ '^[0-9]' THEN 2 ELSE 1 END)"
    )

    data_sql = text(f'''
        SELECT 
            c."STSCM1", c."CNOCM1", c."ENMCM1", c."TNMCM1", c."TA1CM1", c."TA2CM1",
            c."REGCM1", c."ARECM1", c."SUBCM1", c."AMPCM1", c."CTPCM1", c."DTLCM1",
            c."CPSCM1", c."CURCM1", c."SHPCM1", c."SPRCM1", c."SDTCM1",
            x."TA2CMX", x."CUSCMX", x."BRNCMX", x."TAXCMX", x."PSCCMX", x."TELCMX",
            x."TPICMX", x."VPCCMX",
            ct."TNMCDE" as "CT_NAME",
            pt."TNMCDE" as "PT_NAME", COALESCE(pt."VA2CDE", 0.0) as "PT_RATE",
            (SELECT COUNT(*) FROM iszdta."BIKAM3" a WHERE TRIM(a."CNOAM3") = TRIM(c."CNOCM1")) as "AR_CNT"
        FROM iszdta."BIKCM1" c
        LEFT JOIN iszdta."BIKCMX" x ON TRIM(x."CNOCMX") = TRIM(c."CNOCM1")
        LEFT JOIN iszdta."BIKCDE" ct ON ct."CIDCDE" = 'CT' AND TRIM(ct."CNOCDE") = TRIM(c."CTPCM1")
        LEFT JOIN iszdta."BIKCDE" pt ON pt."CIDCDE" = 'PT' AND TRIM(pt."CNOCDE") = TRIM(x."TPICMX")
        WHERE {where_sql}
        ORDER BY 
          {order_prefix},
          (CASE WHEN TRIM(c."CNOCM1") ~ '^[0-9]+$' THEN LPAD(TRIM(c."CNOCM1"), 10, '0') ELSE TRIM(c."CNOCM1") END) {sort_dir}
        LIMIT :limit OFFSET :offset
    ''')
    rows = db.execute(data_sql, {**params, "limit": page_size, "offset": offset}).fetchall()

    return {
        "items": [_c_to_row(r) for r in rows],
        "total": total,
        "page": page,
        "page_size": page_size,
    }


@router.get("/customers/{cust_no}", response_model=CustomerRow)
def get_customer(cust_no: str, db: Session = Depends(get_db)):
    _ensure_bikcmx_wht_columns(db)
    code = cust_no.strip()
    sql = text('''
        SELECT 
            c."STSCM1", c."CNOCM1", c."ENMCM1", c."TNMCM1", c."TA1CM1", c."TA2CM1",
            c."REGCM1", c."ARECM1", c."SUBCM1", c."AMPCM1", c."CTPCM1", c."DTLCM1",
            c."CPSCM1", c."CURCM1", c."SHPCM1", c."SPRCM1", c."SDTCM1",
            x."TA2CMX", x."CUSCMX", x."BRNCMX", x."TAXCMX", x."PSCCMX", x."TELCMX",
            x."TPICMX", x."VPCCMX",
            ct."TNMCDE" as "CT_NAME",
            pt."TNMCDE" as "PT_NAME", COALESCE(pt."VA2CDE", 0.0) as "PT_RATE",
            (SELECT COUNT(*) FROM iszdta."BIKAM3" a WHERE TRIM(a."CNOAM3") = TRIM(c."CNOCM1")) as "AR_CNT"
        FROM iszdta."BIKCM1" c
        LEFT JOIN iszdta."BIKCMX" x ON TRIM(x."CNOCMX") = TRIM(c."CNOCM1")
        LEFT JOIN iszdta."BIKCDE" ct ON ct."CIDCDE" = 'CT' AND TRIM(ct."CNOCDE") = TRIM(c."CTPCM1")
        LEFT JOIN iszdta."BIKCDE" pt ON pt."CIDCDE" = 'PT' AND TRIM(pt."CNOCDE") = TRIM(x."TPICMX")
        WHERE TRIM(c."CNOCM1") = :code
        LIMIT 1
    ''')
    row = db.execute(sql, {"code": code}).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail=f"ไม่พบข้อมูลลูกหนี้รหัส {code}")
    return _c_to_row(row)


@router.post("/customers", response_model=CustomerRow, status_code=status.HTTP_201_CREATED)
def create_customer(body: CustomerSave, db: Session = Depends(get_db)):
    _ensure_bikcmx_wht_columns(db)
    code = body.cust_no.strip()
    chk = db.execute(text('SELECT 1 FROM iszdta."BIKCM1" WHERE TRIM("CNOCM1") = :code'), {"code": code}).fetchone()
    if chk:
        raise HTTPException(status_code=409, detail=f"มีลูกหนี้รหัส {code} อยู่แล้วในระบบ")

    # 1. Insert into BIKCM1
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
        "cps": (body.contact_person or body.salesman_code).ljust(4),
        "cur": (body.currency or "BHT").ljust(3),
        "shp": (body.ship_to or "").ljust(7),
        "spr": (body.shipped_per or "L").ljust(1),
        "sdt": body.start_date,
    })

    # 2. Insert into BIKCMX
    db.execute(text('''
        INSERT INTO iszdta."BIKCMX"
          ("STSCMX", "CNOCMX", "TNMCMX", "TA1CMX", "TA2CMX", "CUSCMX", "BRNCMX", "TAXCMX", "PSCCMX", "TELCMX", "TPICMX", "VPCCMX")
        VALUES
          (:sts, :cno, :tnm, :ta1, :ta2, :cus, :brn, :tax, :psc, :tel, :tpi, :vpc)
    '''), {
        "sts": body.status, "cno": code.ljust(7),
        "tnm": body.cust_name_th.ljust(50),
        "ta1": body.addr1.ljust(50), "ta2": body.addr3.ljust(50),
        "cus": body.workplace.ljust(10), "brn": body.branch_no.ljust(5),
        "tax": body.tax_id.ljust(20), "psc": body.ps_code.ljust(15),
        "tel": body.tel.ljust(15), "tpi": (body.income_type or "").ljust(2),
        "vpc": body.wht_rate,
    })

    db.commit()
    return get_customer(code, db)


@router.put("/customers/{cust_no}", response_model=CustomerRow)
def update_customer(cust_no: str, body: CustomerSave, db: Session = Depends(get_db)):
    _ensure_bikcmx_wht_columns(db)
    code = cust_no.strip()
    chk = db.execute(text('SELECT 1 FROM iszdta."BIKCM1" WHERE TRIM("CNOCM1") = :code'), {"code": code}).fetchone()
    if not chk:
        raise HTTPException(status_code=404, detail=f"ไม่พบข้อมูลลูกหนี้รหัส {code}")

    # 1. Update BIKCM1
    db.execute(text('''
        UPDATE iszdta."BIKCM1"
        SET "STSCM1" = :sts,
            "TNMCM1" = :tnm,
            "ENMCM1" = :enm,
            "TA1CM1" = :ta1,
            "TA2CM1" = :ta2,
            "REGCM1" = :reg,
            "ARECM1" = :are,
            "SUBCM1" = :sub,
            "AMPCM1" = :amp,
            "CTPCM1" = :ctp,
            "DTLCM1" = :dtl,
            "CPSCM1" = :cps,
            "CURCM1" = :cur,
            "SHPCM1" = :shp,
            "SPRCM1" = :spr,
            "SDTCM1" = :sdt
        WHERE TRIM("CNOCM1") = :code
    '''), {
        "code": code,
        "sts": body.status,
        "tnm": body.cust_name_th.ljust(50),
        "enm": body.cust_name_en.ljust(35),
        "ta1": body.addr1.ljust(50),
        "ta2": body.addr2.ljust(50),
        "reg": body.region_code.ljust(1),
        "are": body.area_code.ljust(1),
        "sub": body.sub_area_code.ljust(1),
        "amp": body.amphur_code.ljust(2),
        "ctp": body.cust_type.ljust(2),
        "dtl": body.detail_code.ljust(4),
        "cps": (body.contact_person or body.salesman_code).ljust(4),
        "cur": (body.currency or "BHT").ljust(3),
        "shp": (body.ship_to or "").ljust(7),
        "spr": (body.shipped_per or "L").ljust(1),
        "sdt": body.start_date,
    })

    # 2. Upsert BIKCMX
    chk_x = db.execute(text('SELECT 1 FROM iszdta."BIKCMX" WHERE TRIM("CNOCMX") = :code'), {"code": code}).fetchone()
    if chk_x:
        db.execute(text('''
            UPDATE iszdta."BIKCMX"
            SET "STSCMX" = :sts,
                "TNMCMX" = :tnm,
                "TA1CMX" = :ta1,
                "TA2CMX" = :ta2,
                "CUSCMX" = :cus,
                "BRNCMX" = :brn,
                "TAXCMX" = :tax,
                "PSCCMX" = :psc,
                "TELCMX" = :tel,
                "TPICMX" = :tpi,
                "VPCCMX" = :vpc
            WHERE TRIM("CNOCMX") = :code
        '''), {
            "code": code,
            "sts": body.status,
            "tnm": body.cust_name_th.ljust(50),
            "ta1": body.addr1.ljust(50),
            "ta2": body.addr3.ljust(50),
            "cus": body.workplace.ljust(10),
            "brn": body.branch_no.ljust(5),
            "tax": body.tax_id.ljust(20),
            "psc": body.ps_code.ljust(15),
            "tel": body.tel.ljust(15),
            "tpi": (body.income_type or "").ljust(2),
            "vpc": body.wht_rate,
        })
    else:
        db.execute(text('''
            INSERT INTO iszdta."BIKCMX"
              ("STSCMX", "CNOCMX", "TNMCMX", "TA1CMX", "TA2CMX", "CUSCMX", "BRNCMX", "TAXCMX", "PSCCMX", "TELCMX", "TPICMX", "VPCCMX")
            VALUES
              (:sts, :cno, :tnm, :ta1, :ta2, :cus, :brn, :tax, :psc, :tel, :tpi, :vpc)
        '''), {
            "sts": body.status, "cno": code.ljust(7),
            "tnm": body.cust_name_th.ljust(50),
            "ta1": body.addr1.ljust(50), "ta2": body.addr3.ljust(50),
            "cus": body.workplace.ljust(10), "brn": body.branch_no.ljust(5),
            "tax": body.tax_id.ljust(20), "psc": body.ps_code.ljust(15),
            "tel": body.tel.ljust(15), "tpi": (body.income_type or "").ljust(2),
            "vpc": body.wht_rate,
        })

    db.commit()
    return get_customer(code, db)



@router.delete("/customers/{cust_no}", status_code=status.HTTP_204_NO_CONTENT)
def delete_customer(cust_no: str, db: Session = Depends(get_db)):
    code = cust_no.strip()
    result = db.execute(text('DELETE FROM iszdta."BIKCM1" WHERE TRIM("CNOCM1") = :code'), {"code": code})
    if result.rowcount == 0:
        raise HTTPException(status_code=404, detail=f"ไม่พบข้อมูลลูกหนี้รหัส {code}")
    db.execute(text('DELETE FROM iszdta."BIKCMX" WHERE TRIM("CNOCMX") = :code'), {"code": code})
    db.execute(text('DELETE FROM iszdta."BIKAM3" WHERE TRIM("CNOAM3") = :code'), {"code": code})
    db.commit()


# ─────────────────────────────────────────────────
# CUSTOMER A/R ACCOUNTS & CREDIT TERMS (F1)
# ─────────────────────────────────────────────────
@router.get("/customers/{cust_no}/ar-accounts", response_model=list[DepartmentAccountRow])
def list_customer_ar_accounts(cust_no: str, db: Session = Depends(get_db)):
    code = cust_no.strip()
    sql = text('''
        SELECT a."ACCAM3", c."TNMCDE", a."CRTAM3", a."CRLAM3", a."STSAM3"
        FROM iszdta."BIKAM3" a
        LEFT JOIN iszdta."BIKCDE" c ON c."CIDCDE" = 'AT' AND TRIM(c."CNOCDE") = TRIM(a."ACCAM3")
        WHERE TRIM(a."CNOAM3") = :code
        ORDER BY 
          (CASE WHEN TRIM(a."ACCAM3") ~ '^[0-9]' THEN 2 ELSE 1 END),
          (CASE WHEN TRIM(a."ACCAM3") ~ '^[0-9]+$' THEN LPAD(TRIM(a."ACCAM3"), 10, '0') ELSE TRIM(a."ACCAM3") END) ASC
    ''')
    rows = db.execute(sql, {"code": code}).fetchall()
    return [
        DepartmentAccountRow(
            account_type=(r[0] or "").strip(),
            department_name=(r[1] or "").strip(),
            credit_term=int(r[2] or 0),
            credit_limit=float(r[3] or 0.0),
            status=(r[4] or "A").strip(),
        )
        for r in rows
    ]


@router.post("/customers/{cust_no}/ar-accounts", response_model=DepartmentAccountRow, status_code=status.HTTP_201_CREATED)
def save_customer_ar_account(cust_no: str, body: DepartmentAccountSave, db: Session = Depends(get_db)):
    code = cust_no.strip()
    acc = body.account_type.strip()
    try:
        c = db.execute(text('SELECT "STSCM1", "REGCM1", "ARECM1", "SUBCM1", "AMPCM1", "CTPCM1", "DTLCM1" FROM iszdta."BIKCM1" WHERE TRIM("CNOCM1") = :code'), {"code": code}).fetchone()
        if not c:
            raise HTTPException(status_code=404, detail=f"ไม่พบข้อมูลลูกหนี้รหัส {code}")

        chk = db.execute(text('''
            SELECT 1 FROM iszdta."BIKAM3" WHERE TRIM("CNOAM3") = :code AND TRIM("ACCAM3") = :acc
        '''), {"code": code, "acc": acc}).fetchone()

        if chk:
            db.execute(text('''
                UPDATE iszdta."BIKAM3"
                SET "STSAM3" = :sts, "CRTAM3" = :crt, "CRLAM3" = :crl
                WHERE TRIM("CNOAM3") = :code AND TRIM("ACCAM3") = :acc
            '''), {"code": code, "acc": acc, "sts": body.status, "crt": body.credit_term, "crl": body.credit_limit})
        else:
            db.execute(text('''
                INSERT INTO iszdta."BIKAM3"
                  ("STSAM3", "CNOAM3", "ACCAM3", "CRTAM3", "CRLAM3", "REGAM3", "AREAM3", "SUBAM3", "AMPAM3", "CTPAM3", "DTLAM3")
                VALUES
                  (:sts, :cno, :acc, :crt, :crl, :reg, :are, :sub, :amp, :ctp, :dtl)
            '''), {
                "sts": body.status, "cno": code.ljust(7), "acc": acc.ljust(4),
                "crt": body.credit_term, "crl": body.credit_limit,
                "reg": getattr(c, "REGCM1", " ") or " ", "are": getattr(c, "ARECM1", " ") or " ", "sub": getattr(c, "SUBCM1", " ") or " ",
                "amp": getattr(c, "AMPCM1", "  ") or "  ", "ctp": getattr(c, "CTPCM1", "  ") or "  ", "dtl": getattr(c, "DTLCM1", "    ") or "    ",
            })
        db.commit()

        dept_name = db.execute(text('''
            SELECT TRIM("TNMCDE") FROM iszdta."BIKCDE" WHERE "CIDCDE" = 'AT' AND TRIM("CNOCDE") = :acc LIMIT 1
        '''), {"acc": acc}).scalar() or ""

        return DepartmentAccountRow(
            account_type=acc,
            department_name=dept_name,
            credit_term=body.credit_term,
            credit_limit=body.credit_limit,
            status=body.status,
        )
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"เกิดข้อผิดพลาดในการบันทึกแผนก: {str(e)}")


@router.delete("/customers/{cust_no}/ar-accounts/{account_type}", status_code=status.HTTP_204_NO_CONTENT)
def delete_customer_ar_account(cust_no: str, account_type: str, db: Session = Depends(get_db)):
    code = cust_no.strip()
    acc = account_type.strip()
    try:
        result = db.execute(text('''
            DELETE FROM iszdta."BIKAM3" WHERE TRIM("CNOAM3") = :code AND TRIM("ACCAM3") = :acc
        '''), {"code": code, "acc": acc})
        if result.rowcount == 0:
            raise HTTPException(status_code=404, detail="ไม่พบข้อมูลแผนกของลูกหนี้นี้")
        db.commit()
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"เกิดข้อผิดพลาดในการลบแผนก: {str(e)}")
