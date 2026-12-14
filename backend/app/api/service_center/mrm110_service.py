"""
MRM110 / MRM120 Service — โอนย้ายรหัส เจ้าหนี้/ลูกหนี้ (Mirai <-> OBSS Mapping)
- Vendor Mapping: iszdta."BIKVM5" (VN1VM5, TYPVM5 -> VN2VM5 in BIKVM1)
- Customer Mapping: iszdta."BIKCM4" (CS1CM4, TYPCM4 -> CS2CM4 in BIKCM1)
"""
from typing import Any, Dict, List, Optional
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.service_center.service_common import s


def list_vendor_mappings(
    db: Session,
    *,
    mapping_type: Optional[str] = None,
    status: Optional[str] = None,
    search: Optional[str] = None,
) -> Dict[str, Any]:
    where = ["1=1"]
    params: Dict[str, Any] = {}
    if mapping_type and mapping_type.upper() in ("P", "S"):
        where.append('TRIM(COALESCE(m."TYPVM5", \'\')) = :typ')
        params["typ"] = mapping_type.upper()
    if status and status.upper() in ("A", "I"):
        if status.upper() == "A":
            where.append("COALESCE(NULLIF(TRIM(m.\"STSVM5\"), ''), 'A') = 'A'")
        else:
            where.append('TRIM(COALESCE(m."STSVM5", \'\')) = \'I\'')
    if s(search):
        where.append("""(
            UPPER(TRIM(COALESCE(m."VN1VM5",''))) LIKE :q
            OR UPPER(TRIM(COALESCE(m."VN2VM5",''))) LIKE :q
            OR UPPER(TRIM(COALESCE(v."TNMVM1",''))) LIKE :q
        )""")
        params["q"] = f"%{s(search).upper()}%"

    rows = db.execute(
        text(f"""
            SELECT COALESCE(NULLIF(TRIM(m."STSVM5"), ''), 'A') AS status,
                   TRIM(COALESCE(m."TYPVM5", '')) AS mapping_type,
                   TRIM(COALESCE(m."VN1VM5", '')) AS mirai_code,
                   TRIM(COALESCE(m."VN2VM5", '')) AS obss_code,
                   TRIM(COALESCE(v."TNMVM1", COALESCE(v."ENMVM1", ''))) AS obss_name
            FROM iszdta."BIKVM5" m
            LEFT JOIN iszdta."BIKVM1" v ON TRIM(v."VNOVM1") = TRIM(m."VN2VM5")
            WHERE {' AND '.join(where)}
            ORDER BY TRIM(COALESCE(m."TYPVM5",'')), TRIM(COALESCE(m."VN1VM5",''))
        """),
        params,
    ).mappings().all()

    items = [
        {
            "status": s(r["status"]) or "A",
            "mapping_type": s(r["mapping_type"]) or "P",
            "mapping_type_label": "อะไหล่" if s(r["mapping_type"]) == "P" else "บริการ",
            "mirai_code": s(r["mirai_code"]),
            "obss_code": s(r["obss_code"]),
            "obss_name": s(r["obss_name"]),
        }
        for r in rows
    ]
    return {"total": len(items), "items": items}


def upsert_vendor_mapping(
    db: Session,
    *,
    mapping_type: str,
    mirai_code: str,
    obss_code: str,
    status: str = "A",
) -> Dict[str, Any]:
    typ = s(mapping_type).upper()
    if typ not in ("P", "S"):
        raise HTTPException(status_code=400, detail="กรุณาระบุประเภทให้ถูกต้อง (อะไหล่ หรือ บริการ)")
    m_code = s(mirai_code)
    o_code = s(obss_code)
    sts = s(status).upper() or "A"
    if not m_code:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสผู้จำหน่ายต้นทาง")
    if not o_code:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสเจ้าหนี้ในระบบบัญชี")
    if sts not in ("A", "I"):
        raise HTTPException(status_code=400, detail="สถานะต้องเป็น ปกติ หรือ ยกเลิก เท่านั้น")

    v_row = db.execute(
        text('SELECT TRIM(COALESCE("TNMVM1", COALESCE("ENMVM1", \'\'))) FROM iszdta."BIKVM1" WHERE TRIM("VNOVM1") = :v LIMIT 1'),
        {"v": o_code},
    ).fetchone()
    if not v_row:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสเจ้าหนี้ {o_code} ในทะเบียนเจ้าหนี้หลัก")

    exists = db.execute(
        text('SELECT 1 FROM iszdta."BIKVM5" WHERE TRIM("VN1VM5") = :m AND TRIM("TYPVM5") = :t LIMIT 1'),
        {"m": m_code, "t": typ},
    ).fetchone()
    if exists:
        db.execute(
            text("""
                UPDATE iszdta."BIKVM5"
                SET "STSVM5" = :sts, "VN2VM5" = :o
                WHERE TRIM("VN1VM5") = :m AND TRIM("TYPVM5") = :t
            """),
            {"sts": sts, "o": o_code[:5], "m": m_code[:10], "t": typ},
        )
    else:
        db.execute(
            text('INSERT INTO iszdta."BIKVM5" ("STSVM5","VN1VM5","VN2VM5","TYPVM5") VALUES (:sts,:m,:o,:t)'),
            {"sts": sts, "m": m_code[:10], "o": o_code[:5], "t": typ},
        )
    db.commit()
    return {"ok": True, "mirai_code": m_code, "obss_code": o_code, "obss_name": s(v_row[0]), "status": sts}


def search_obss_vendors(db: Session, search: Optional[str] = None, limit: int = 100) -> Dict[str, Any]:
    q = f"%{s(search).upper()}%"
    where = """WHERE (UPPER(TRIM("VNOVM1")) LIKE :q OR UPPER(TRIM(COALESCE("TNMVM1",''))) LIKE :q)""" if s(search) else ""
    rows = db.execute(
        text(f"""
            SELECT TRIM("VNOVM1") AS code, TRIM(COALESCE("TNMVM1", COALESCE("ENMVM1",''))) AS name,
                   TRIM(COALESCE("TA1VM1",'')) AS addr1
            FROM iszdta."BIKVM1"
            {where}
            ORDER BY TRIM("VNOVM1")
            LIMIT :limit
        """),
        {"q": q, "limit": limit},
    ).mappings().all()
    return {"items": [dict(r) for r in rows]}


def list_customer_mappings(
    db: Session,
    *,
    mapping_type: Optional[str] = None,
    status: Optional[str] = None,
    search: Optional[str] = None,
) -> Dict[str, Any]:
    where = ["1=1"]
    params: Dict[str, Any] = {}
    if mapping_type and mapping_type.upper() in ("P", "S"):
        where.append('TRIM(COALESCE(m."TYPCM4", \'\')) = :typ')
        params["typ"] = mapping_type.upper()
    if status and status.upper() in ("A", "I"):
        if status.upper() == "A":
            where.append("COALESCE(NULLIF(TRIM(m.\"STSCM4\"), ''), 'A') = 'A'")
        else:
            where.append('TRIM(COALESCE(m."STSCM4", \'\')) = \'I\'')
    if s(search):
        where.append("""(
            UPPER(TRIM(COALESCE(m."CS1CM4",''))) LIKE :q
            OR UPPER(TRIM(COALESCE(m."CS2CM4",''))) LIKE :q
            OR UPPER(TRIM(COALESCE(c."TNMCM1",''))) LIKE :q
        )""")
        params["q"] = f"%{s(search).upper()}%"

    rows = db.execute(
        text(f"""
            SELECT COALESCE(NULLIF(TRIM(m."STSCM4"), ''), 'A') AS status,
                   TRIM(COALESCE(m."TYPCM4", '')) AS mapping_type,
                   TRIM(COALESCE(m."CS1CM4", '')) AS mirai_code,
                   TRIM(COALESCE(m."CS2CM4", '')) AS obss_code,
                   TRIM(COALESCE(c."TNMCM1", COALESCE(c."ENMCM1", ''))) AS obss_name
            FROM iszdta."BIKCM4" m
            LEFT JOIN iszdta."BIKCM1" c ON TRIM(c."CNOCM1") = TRIM(m."CS2CM4")
            WHERE {' AND '.join(where)}
            ORDER BY TRIM(COALESCE(m."TYPCM4",'')), TRIM(COALESCE(m."CS1CM4",''))
        """),
        params,
    ).mappings().all()

    items = [
        {
            "status": s(r["status"]) or "A",
            "mapping_type": s(r["mapping_type"]) or "P",
            "mapping_type_label": "อะไหล่" if s(r["mapping_type"]) == "P" else "บริการ",
            "mirai_code": s(r["mirai_code"]),
            "obss_code": s(r["obss_code"]),
            "obss_name": s(r["obss_name"]),
        }
        for r in rows
    ]
    return {"total": len(items), "items": items}


def upsert_customer_mapping(
    db: Session,
    *,
    mapping_type: str,
    mirai_code: str,
    obss_code: str,
    status: str = "A",
) -> Dict[str, Any]:
    typ = s(mapping_type).upper()
    if typ not in ("P", "S"):
        raise HTTPException(status_code=400, detail="กรุณาระบุประเภทให้ถูกต้อง (อะไหล่ หรือ บริการ)")
    m_code = s(mirai_code)
    o_code = s(obss_code)
    sts = s(status).upper() or "A"
    if not m_code:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสลูกค้าต้นทาง")
    if not o_code:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสลูกหนี้ในระบบบัญชี")
    if sts not in ("A", "I"):
        raise HTTPException(status_code=400, detail="สถานะต้องเป็น ปกติ หรือ ยกเลิก เท่านั้น")

    c_row = db.execute(
        text('SELECT TRIM(COALESCE("TNMCM1", COALESCE("ENMCM1", \'\'))) FROM iszdta."BIKCM1" WHERE TRIM("CNOCM1") = :c LIMIT 1'),
        {"c": o_code},
    ).fetchone()
    if not c_row:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสลูกหนี้ {o_code} ในทะเบียนลูกหนี้หลัก")

    exists = db.execute(
        text('SELECT 1 FROM iszdta."BIKCM4" WHERE TRIM("CS1CM4") = :m AND TRIM("TYPCM4") = :t LIMIT 1'),
        {"m": m_code, "t": typ},
    ).fetchone()
    if exists:
        db.execute(
            text("""
                UPDATE iszdta."BIKCM4"
                SET "STSCM4" = :sts, "CS2CM4" = :o
                WHERE TRIM("CS1CM4") = :m AND TRIM("TYPCM4") = :t
            """),
            {"sts": sts, "o": o_code[:7], "m": m_code[:14], "t": typ},
        )
    else:
        db.execute(
            text('INSERT INTO iszdta."BIKCM4" ("STSCM4","CS1CM4","CS2CM4","TYPCM4") VALUES (:sts,:m,:o,:t)'),
            {"sts": sts, "m": m_code[:14], "o": o_code[:7], "t": typ},
        )
    db.commit()
    return {"ok": True, "mirai_code": m_code, "obss_code": o_code, "obss_name": s(c_row[0]), "status": sts}


def search_obss_customers(db: Session, search: Optional[str] = None, limit: int = 100) -> Dict[str, Any]:
    q = f"%{s(search).upper()}%"
    where = """WHERE (UPPER(TRIM("CNOCM1")) LIKE :q OR UPPER(TRIM(COALESCE("TNMCM1",''))) LIKE :q)""" if s(search) else ""
    rows = db.execute(
        text(f"""
            SELECT TRIM("CNOCM1") AS code, TRIM(COALESCE("TNMCM1", COALESCE("ENMCM1",''))) AS name,
                   TRIM(COALESCE("TA1CM1",'')) AS addr1, TRIM(COALESCE("TA2CM1",'')) AS addr2
            FROM iszdta."BIKCM1"
            {where}
            ORDER BY TRIM("CNOCM1")
            LIMIT :limit
        """),
        {"q": q, "limit": limit},
    ).mappings().all()
    return {"items": [dict(r) for r in rows]}
