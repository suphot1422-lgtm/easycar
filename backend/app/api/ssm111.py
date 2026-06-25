"""
SSM111 — Document Running Numbers (BIKNB1)
Maintain running numbers for each document type, company, branch, and year.
Maps to iszdta.BIKNB1 (migrated from AS/400 BIKNB1).

Table structure:
  STSNB1 CHAR(1)    — Status (A/I)
  CMPNB1 CHAR(2)    — Company code
  BRNNB1 CHAR(2)    — Branch code
  DCDNB1 CHAR(3)    — Document code (prefix)
  YARNB1 NUMERIC(2) — Year (2-digit Buddhist Era last 2 digits, e.g. 26 = 2569)
  N01NB1..N12NB1 NUMERIC(6) — Running numbers for months 01–12
"""
from typing import Any
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import text, func, select, or_, and_
from sqlalchemy.orm import Session
from pydantic import BaseModel, Field
from app.database import get_db

router = APIRouter(prefix="/api/v1/ssm111", tags=["SSM111 — Document Numbers"])

# ─────────────────────────────────────────────────
# Pydantic Schemas
# ─────────────────────────────────────────────────

class DocNumberRow(BaseModel):
    """Single BIKNB1 row — ตรงตาม AS/400 fields"""
    status: str            # STSNB1
    company: str           # CMPNB1
    branch: str            # BRNNB1
    doc_code: str          # DCDNB1
    year: int              # YARNB1
    n01: int = 0           # N01NB1 ม.ค.
    n02: int = 0           # N02NB1 ก.พ.
    n03: int = 0           # N03NB1 มี.ค.
    n04: int = 0           # N04NB1 เม.ย.
    n05: int = 0           # N05NB1 พ.ค.
    n06: int = 0           # N06NB1 มิ.ย.
    n07: int = 0           # N07NB1 ก.ค.
    n08: int = 0           # N08NB1 ส.ค.
    n09: int = 0           # N09NB1 ก.ย.
    n10: int = 0           # N10NB1 ต.ค.
    n11: int = 0           # N11NB1 พ.ย.
    n12: int = 0           # N12NB1 ธ.ค.

    model_config = {"from_attributes": True}


class DocNumberCreate(BaseModel):
    status: str = "A"
    company: str = Field(..., max_length=2)
    branch: str = Field("", max_length=2)
    doc_code: str = Field(..., max_length=3)
    year: int = Field(..., ge=0, le=99)
    n01: int = 0; n02: int = 0; n03: int = 0; n04: int = 0
    n05: int = 0; n06: int = 0; n07: int = 0; n08: int = 0
    n09: int = 0; n10: int = 0; n11: int = 0; n12: int = 0


class DocNumberUpdate(BaseModel):
    status: str | None = None
    n01: int | None = None; n02: int | None = None
    n03: int | None = None; n04: int | None = None
    n05: int | None = None; n06: int | None = None
    n07: int | None = None; n08: int | None = None
    n09: int | None = None; n10: int | None = None
    n11: int | None = None; n12: int | None = None


class DocNumberListResponse(BaseModel):
    items: list[DocNumberRow]
    total: int
    page: int
    page_size: int


# ─────────────────────────────────────────────────
# Helper
# ─────────────────────────────────────────────────

def _row_to_dict(row) -> dict:
    return {
        "status":   (row.STSNB1 or "").strip(),
        "company":  (row.CMPNB1 or "").strip(),
        "branch":   (row.BRNNB1 or "").strip(),
        "doc_code": (row.DCDNB1 or "").strip(),
        "year":     int(row.YARNB1 or 0),
        "n01": int(row.N01NB1 or 0), "n02": int(row.N02NB1 or 0),
        "n03": int(row.N03NB1 or 0), "n04": int(row.N04NB1 or 0),
        "n05": int(row.N05NB1 or 0), "n06": int(row.N06NB1 or 0),
        "n07": int(row.N07NB1 or 0), "n08": int(row.N08NB1 or 0),
        "n09": int(row.N09NB1 or 0), "n10": int(row.N10NB1 or 0),
        "n11": int(row.N11NB1 or 0), "n12": int(row.N12NB1 or 0),
    }


# ─────────────────────────────────────────────────
# GET /api/v1/ssm111 — รายการทั้งหมด (Subfile)
# ─────────────────────────────────────────────────

@router.get("", response_model=DocNumberListResponse)
def list_doc_numbers(
    search: str | None = Query(None),
    company: str | None = Query(None),
    year: int | None = Query(None),
    status: str | None = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
):
    """
    ดึงรายการ Running Numbers ทั้งหมด (BIKNB1 Subfile)
    Filter: search (doc_code/company), company, year, status
    """
    where_parts = ["1=1"]
    params: dict[str, Any] = {}

    if search:
        where_parts.append("(TRIM(\"DCDNB1\") ILIKE :search OR TRIM(\"CMPNB1\") ILIKE :search OR TRIM(\"BRNNB1\") ILIKE :search)")
        params["search"] = f"%{search}%"
    if company:
        where_parts.append("TRIM(\"CMPNB1\") = :company")
        params["company"] = company.strip()
    if year is not None:
        where_parts.append("\"YARNB1\" = :year")
        params["year"] = year
    if status:
        where_parts.append("TRIM(\"STSNB1\") = :status")
        params["status"] = status.strip()

    where_sql = " AND ".join(where_parts)
    offset = (page - 1) * page_size

    count_sql = text(f'SELECT COUNT(*) FROM iszdta."BIKNB1" WHERE {where_sql}')
    total = db.execute(count_sql, params).scalar() or 0

    data_sql = text(f'''
        SELECT "STSNB1","CMPNB1","BRNNB1","DCDNB1","YARNB1",
               "N01NB1","N02NB1","N03NB1","N04NB1","N05NB1","N06NB1",
               "N07NB1","N08NB1","N09NB1","N10NB1","N11NB1","N12NB1"
        FROM iszdta."BIKNB1"
        WHERE {where_sql}
        ORDER BY "CMPNB1","BRNNB1","DCDNB1","YARNB1"
        LIMIT :limit OFFSET :offset
    ''')
    rows = db.execute(data_sql, {**params, "limit": page_size, "offset": offset}).fetchall()

    return {
        "items": [DocNumberRow(**_row_to_dict(r)) for r in rows],
        "total": total,
        "page": page,
        "page_size": page_size,
    }


# ─────────────────────────────────────────────────
# GET /api/v1/ssm111/{company}/{branch}/{doc_code}/{year} — ดูรายการเดียว
# ─────────────────────────────────────────────────

@router.get("/{company}/{branch}/{doc_code}/{year}", response_model=DocNumberRow)
def get_doc_number(company: str, branch: str, doc_code: str, year: int, db: Session = Depends(get_db)):
    sql = text('''
        SELECT "STSNB1","CMPNB1","BRNNB1","DCDNB1","YARNB1",
               "N01NB1","N02NB1","N03NB1","N04NB1","N05NB1","N06NB1",
               "N07NB1","N08NB1","N09NB1","N10NB1","N11NB1","N12NB1"
        FROM iszdta."BIKNB1"
        WHERE TRIM("CMPNB1")=:cmp AND TRIM("BRNNB1")=:brn
          AND TRIM("DCDNB1")=:dcd AND "YARNB1"=:yr
        LIMIT 1
    ''')
    row = db.execute(sql, {"cmp": company.strip(), "brn": branch.strip(), "dcd": doc_code.strip(), "yr": year}).fetchone()
    if not row:
        raise HTTPException(404, f"ไม่พบ {company}/{branch}/{doc_code}/{year}")
    return DocNumberRow(**_row_to_dict(row))


# ─────────────────────────────────────────────────
# POST /api/v1/ssm111 — เพิ่มรายการ
# ─────────────────────────────────────────────────

@router.post("", response_model=DocNumberRow, status_code=201)
def create_doc_number(body: DocNumberCreate, db: Session = Depends(get_db)):
    # ตรวจซ้ำ
    chk = db.execute(text('''
        SELECT 1 FROM iszdta."BIKNB1"
        WHERE TRIM("CMPNB1")=:cmp AND TRIM("BRNNB1")=:brn
          AND TRIM("DCDNB1")=:dcd AND "YARNB1"=:yr
    '''), {"cmp": body.company.strip(), "brn": body.branch.strip(),
           "dcd": body.doc_code.strip(), "yr": body.year}).fetchone()
    if chk:
        raise HTTPException(409, f"มีข้อมูล {body.company}/{body.branch}/{body.doc_code}/{body.year} อยู่แล้ว")

    db.execute(text('''
        INSERT INTO iszdta."BIKNB1"
          ("STSNB1","CMPNB1","BRNNB1","DCDNB1","YARNB1",
           "N01NB1","N02NB1","N03NB1","N04NB1","N05NB1","N06NB1",
           "N07NB1","N08NB1","N09NB1","N10NB1","N11NB1","N12NB1")
        VALUES
          (:sts,:cmp,:brn,:dcd,:yr,
           :n01,:n02,:n03,:n04,:n05,:n06,
           :n07,:n08,:n09,:n10,:n11,:n12)
    '''), {
        "sts": body.status, "cmp": body.company.ljust(2), "brn": body.branch.ljust(2),
        "dcd": body.doc_code.ljust(3), "yr": body.year,
        "n01": body.n01, "n02": body.n02, "n03": body.n03, "n04": body.n04,
        "n05": body.n05, "n06": body.n06, "n07": body.n07, "n08": body.n08,
        "n09": body.n09, "n10": body.n10, "n11": body.n11, "n12": body.n12,
    })
    db.commit()
    return get_doc_number(body.company, body.branch, body.doc_code, body.year, db)


# ─────────────────────────────────────────────────
# PUT /api/v1/ssm111/{company}/{branch}/{doc_code}/{year} — แก้ไข
# ─────────────────────────────────────────────────

@router.put("/{company}/{branch}/{doc_code}/{year}", response_model=DocNumberRow)
def update_doc_number(company: str, branch: str, doc_code: str, year: int,
                      body: DocNumberUpdate, db: Session = Depends(get_db)):
    sets = []
    params: dict[str, Any] = {
        "cmp": company.strip(), "brn": branch.strip(),
        "dcd": doc_code.strip(), "yr": year
    }
    if body.status is not None:
        sets.append('"STSNB1"=:sts'); params["sts"] = body.status
    for i, field in enumerate(["n01","n02","n03","n04","n05","n06","n07","n08","n09","n10","n11","n12"], 1):
        val = getattr(body, field)
        if val is not None:
            col = f"N{i:02d}NB1"
            sets.append(f'"{col}"=:{field}')
            params[field] = val
    if not sets:
        raise HTTPException(400, "ไม่มีข้อมูลที่ต้องการแก้ไข")

    db.execute(text(f'''
        UPDATE iszdta."BIKNB1"
        SET {", ".join(sets)}
        WHERE TRIM("CMPNB1")=:cmp AND TRIM("BRNNB1")=:brn
          AND TRIM("DCDNB1")=:dcd AND "YARNB1"=:yr
    '''), params)
    db.commit()
    return get_doc_number(company, branch, doc_code, year, db)


# ─────────────────────────────────────────────────
# DELETE /api/v1/ssm111/{company}/{branch}/{doc_code}/{year} — ลบ
# ─────────────────────────────────────────────────

@router.delete("/{company}/{branch}/{doc_code}/{year}", status_code=204)
def delete_doc_number(company: str, branch: str, doc_code: str, year: int, db: Session = Depends(get_db)):
    result = db.execute(text('''
        DELETE FROM iszdta."BIKNB1"
        WHERE TRIM("CMPNB1")=:cmp AND TRIM("BRNNB1")=:brn
          AND TRIM("DCDNB1")=:dcd AND "YARNB1"=:yr
    '''), {"cmp": company.strip(), "brn": branch.strip(), "dcd": doc_code.strip(), "yr": year})
    if result.rowcount == 0:
        raise HTTPException(404, "ไม่พบข้อมูลที่ต้องการลบ")
    db.commit()
