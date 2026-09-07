"""
SSM110 — รหัสหลัก / รหัสย่อย API
Queries iszdta."BIKCDE" directly — AS/400 source of truth.
READ-ONLY from AS/400 data. Do NOT query public schema setup_codes.
"""
import re
from fastapi import APIRouter, Depends, Query
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.database import get_db

router = APIRouter(prefix="/iszdta/codes", tags=["SSM110 - รหัสหลัก/รหัสย่อย (ISZDTA)"])


def _strip(val) -> str:
    """Strip trailing spaces from AS/400 CHAR fields."""
    return val.strip() if val else ""


def as400_sql_natural_order(col: str) -> str:
    """Returns SQL expression for AS/400 EBCDIC Natural sorting: Letters before Numbers, Numbers sorted numerically."""
    return f"""(CASE WHEN TRIM({col}) ~ '^[0-9]' THEN 2 ELSE 1 END),
(CASE WHEN TRIM({col}) ~ '^[0-9]+$' THEN LPAD(TRIM({col}), 10, '0') ELSE TRIM({col}) END) ASC"""


def as400_sort_key(code: str | None):
    """AS/400 Natural Collation: Letters before Numbers, Numbers in natural order."""
    if not code:
        return ()
    tokens = re.split(r'(\d+)', str(code).strip().upper())
    key = []
    for token in tokens:
        if not token:
            continue
        if token.isdigit():
            key.append((1, int(token), len(token)))
        else:
            key.append((0, token))
    return tuple(key)


# ─── Main Codes (FMTCDE) ──────────────────────────────────────────────────────

@router.get("/main", summary="รายการรหัสหลักทั้งหมด (BIKCDE)")
def list_main_codes(
    search: str | None = Query(None, description="ค้นหาด้วยรหัสหรือชื่อ"),
    db: Session = Depends(get_db),
):
    """
    ดึง distinct FMTCDE จาก iszdta.BIKCDE พร้อมนับจำนวนรหัสย่อย
    """
    sql = text(f"""
        SELECT
            TRIM("FMTCDE")          AS main_code,
            COUNT(*)                AS sub_count,
            MIN(TRIM("ENMCDE"))     AS sample_eng
        FROM iszdta."BIKCDE"
        WHERE TRIM("FMTCDE") != ''
        GROUP BY TRIM("FMTCDE")
        ORDER BY {as400_sql_natural_order('"FMTCDE"')}
    """)
    rows = db.execute(sql).fetchall()

    items = []
    for r in rows:
        main_code = _strip(r.main_code)
        if search and search.upper() not in main_code.upper():
            continue
        items.append({
            "main_code": main_code,
            "sub_count": r.sub_count,
            "sample_eng": _strip(r.sample_eng),
        })

    return {"total": len(items), "items": items}


# ─── Sub Codes (CIDCDE under FMTCDE) ─────────────────────────────────────────

@router.get("/main/{main_code}", summary="รายการรหัสย่อย ของรหัสหลัก (BIKCDE)")
def list_sub_codes(
    main_code: str,
    search: str | None = Query(None),
    status: str | None = Query(None, description="A=Active, I=Inactive"),
    page: int = Query(1, ge=1),
    page_size: int = Query(100, ge=1, le=500),
    db: Session = Depends(get_db),
):
    """
    ดึงรหัสย่อยทั้งหมดของ FMTCDE นั้นจาก iszdta.BIKCDE
    """
    offset = (page - 1) * page_size

    where_clauses = ['TRIM("FMTCDE") = :main_code']
    params: dict = {"main_code": main_code.strip().upper()}

    if status:
        where_clauses.append('TRIM("STSCDE") = :status')
        params["status"] = status.upper()

    where_sql = " AND ".join(where_clauses)

    # Count
    count_sql = text(f'SELECT COUNT(*) FROM iszdta."BIKCDE" WHERE {where_sql}')
    total = db.execute(count_sql, params).scalar()

    # Data
    data_sql = text(f"""
        SELECT
            TRIM("STSCDE")  AS status,
            TRIM("FMTCDE")  AS main_code,
            TRIM("CIDCDE")  AS sub_code,
            TRIM("CNOCDE")  AS seq_no,
            TRIM("ENMCDE")  AS eng_name,
            TRIM("TNMCDE")  AS thai_name,
            "VA1CDE"        AS value1,
            "VA2CDE"        AS value2,
            TRIM("ABBCDE")  AS abbreviation
        FROM iszdta."BIKCDE"
        WHERE {where_sql}
        ORDER BY {as400_sql_natural_order('"CIDCDE"')},
                 {as400_sql_natural_order('"CNOCDE"')}
        LIMIT :limit OFFSET :offset
    """)
    params["limit"] = page_size
    params["offset"] = offset
    rows = db.execute(data_sql, params).fetchall()

    items = []
    for r in rows:
        item = {
            "status":       _strip(r.status),
            "main_code":    _strip(r.main_code),
            "sub_code":     _strip(r.sub_code),
            "seq_no":       _strip(r.seq_no),
            "eng_name":     _strip(r.eng_name),
            "thai_name":    _strip(r.thai_name),
            "value1":       float(r.value1) if r.value1 is not None else 0,
            "value2":       float(r.value2) if r.value2 is not None else 0.0,
            "abbreviation": _strip(r.abbreviation),
        }
        # Filter by search
        if search:
            s = search.upper()
            if not any(s in str(v).upper() for v in [item["sub_code"], item["eng_name"], item["thai_name"]]):
                continue
        items.append(item)

    return {
        "main_code": main_code.upper(),
        "total": total,
        "page": page,
        "page_size": page_size,
        "items": items,
    }


@router.get("/main/{main_code}/sub/{sub_code}", summary="ดูรหัสย่อยเดี่ยว")
def get_sub_code(main_code: str, sub_code: str, db: Session = Depends(get_db)):
    sql = text("""
        SELECT
            TRIM("STSCDE")  AS status,
            TRIM("FMTCDE")  AS main_code,
            TRIM("CIDCDE")  AS sub_code,
            TRIM("CNOCDE")  AS seq_no,
            TRIM("ENMCDE")  AS eng_name,
            TRIM("TNMCDE")  AS thai_name,
            "VA1CDE"        AS value1,
            "VA2CDE"        AS value2,
            TRIM("ABBCDE")  AS abbreviation
        FROM iszdta."BIKCDE"
        WHERE TRIM("FMTCDE") = :main_code
          AND TRIM("CIDCDE") = :sub_code
        LIMIT 1
    """)
    row = db.execute(sql, {
        "main_code": main_code.strip().upper(),
        "sub_code":  sub_code.strip().upper(),
    }).fetchone()

    if not row:
        from fastapi import HTTPException
        raise HTTPException(status_code=404, detail=f"Sub code '{sub_code}' not found in main code '{main_code}'")

    return {
        "status":       _strip(row.status),
        "main_code":    _strip(row.main_code),
        "sub_code":     _strip(row.sub_code),
        "seq_no":       _strip(row.seq_no),
        "eng_name":     _strip(row.eng_name),
        "thai_name":    _strip(row.thai_name),
        "value1":       float(row.value1) if row.value1 is not None else 0,
        "value2":       float(row.value2) if row.value2 is not None else 0.0,
        "abbreviation": _strip(row.abbreviation),
    }


# ─── SSM110: CIDCDE-based endpoints (ตรงตาม AS/400 hierarchy) ────────────────
# CIDCDE = Coding I.D. (2 chars) = กลุ่มรหัสหลัก
# CNOCDE = Code No = รหัสย่อยภายในกลุ่ม

@router.get("/groups", summary="SSM110 - รายการ Coding I.D. ทั้งหมด (CIDCDE)")
def list_coding_ids(
    search: str | None = Query(None, description="ค้นหาด้วยรหัสหรือชื่อ"),
    db: Session = Depends(get_db),
):
    """
    ดึง distinct CIDCDE จาก iszdta.BIKCDE (header rows ที่ CNOCDE = '')
    ใช้โดย SSM110 หน้ารายการ SCRSD1
    """
    sql = text("""
        SELECT
            TRIM("CIDCDE")  AS cid,
            TRIM("ENMCDE")  AS eng_name,
            TRIM("TNMCDE")  AS thai_name,
            TRIM("ABBCDE")  AS abbreviation,
            TRIM("STSCDE")  AS status
        FROM iszdta."BIKCDE"
        WHERE TRIM("CIDCDE") != ''
          AND TRIM("CNOCDE") = ''
        ORDER BY {as400_sql_natural_order('"CIDCDE"')}
    """)
    rows = db.execute(sql).fetchall()

    items = []
    for r in rows:
        cid = _strip(r.cid)
        eng = _strip(r.eng_name)
        thai = _strip(r.thai_name)
        if search:
            s = search.upper()
            if s not in cid.upper() and s not in eng.upper() and s not in thai.upper():
                continue
        items.append({
            "cid":          cid,
            "eng_name":     eng,
            "thai_name":    thai,
            "abbreviation": _strip(r.abbreviation),
            "status":       _strip(r.status),
        })

    items.sort(key=lambda x: as400_sort_key(x["cid"]))
    return {"total": len(items), "items": items}


@router.get("/groups/{cid}", summary="SSM110 - รายการรหัสย่อย ของ Coding I.D. (SCRRCD subfile)")
def list_cid_sub_codes(
    cid: str,
    search: str | None = Query(None),
    status: str | None = Query(None, description="A=Active, I=Inactive"),
    page: int = Query(1, ge=1),
    page_size: int = Query(200, ge=1, le=500),
    db: Session = Depends(get_db),
):
    """
    ดึง Sub Codes ของ CIDCDE (rows ที่ CNOCDE != '')
    ใช้โดย SSM110 SCRRCD subfile (ตาราง Sub Codes ด้านขวา)
    """
    offset = (page - 1) * page_size
    cid_upper = cid.strip().upper()
    params: dict = {"cid": cid_upper}

    count_sql = text("""
        SELECT COUNT(*) FROM iszdta."BIKCDE"
        WHERE TRIM("CIDCDE") = :cid AND TRIM("CNOCDE") != ''
    """)
    total = db.execute(count_sql, params).scalar()

    data_sql = text("""
        SELECT
            TRIM("STSCDE")  AS status,
            TRIM("CIDCDE")  AS cid,
            TRIM("CNOCDE")  AS code_no,
            TRIM("ENMCDE")  AS eng_name,
            TRIM("TNMCDE")  AS thai_name,
            "VA1CDE"        AS value1,
            "VA2CDE"        AS value2,
            TRIM("ABBCDE")  AS abbreviation
        FROM iszdta."BIKCDE"
        WHERE TRIM("CIDCDE") = :cid AND TRIM("CNOCDE") != ''
        ORDER BY {as400_sql_natural_order('"CNOCDE"')}
        LIMIT :limit OFFSET :offset
    """)
    params["limit"] = page_size
    params["offset"] = offset
    rows = db.execute(data_sql, params).fetchall()

    items = []
    for r in rows:
        item = {
            "status":       _strip(r.status),
            "cid":          _strip(r.cid),
            "code_no":      _strip(r.code_no),
            "eng_name":     _strip(r.eng_name),
            "thai_name":    _strip(r.thai_name),
            "value1":       float(r.value1) if r.value1 is not None else 0,
            "value2":       float(r.value2) if r.value2 is not None else 0.0,
            "abbreviation": _strip(r.abbreviation),
        }
        if search:
            s = search.upper()
            if not any(s in str(v).upper() for v in [item["code_no"], item["eng_name"], item["thai_name"]]):
                continue
        items.append(item)

    items.sort(key=lambda x: as400_sort_key(x["code_no"]))
    return {
        "cid":       cid_upper,
        "total":     total,
        "page":      page,
        "page_size": page_size,
        "items":     items,
    }
