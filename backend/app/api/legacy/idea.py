"""
Ideas & Subcontractor Service Management (IDEA) API Router
Blueprint: AS/400 Library ISZLIB/IDEASRC (IDM110, IDP110, IDP120, IDP130, IDP140, IDR110)
Database: PostgreSQL schema iszdta (BIKVM4, BIKVM1)
"""
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.database import get_db

router = APIRouter()


class SubcontractorCreateRequest(BaseModel):
    primary_vendor: str
    sub_vendor: str
    service_type: str = "P"  # P: Parts, S: Service


# ─── 1. IDM110: List Subcontractors & Associated Vendors ─────────────────────
@router.get("/subcontractors")
def list_subcontractors(
    search: Optional[str] = Query(None, description="Search by Vendor Code or Name"),
    service_type: Optional[str] = Query(None, description="P or S"),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Subcontractor Associations & Service Linkages (IDM110 - BIKVM4 + BIKVM1)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if service_type:
        conditions.append('v4."TYPVM4" = :st')
        params["st"] = service_type.strip().upper()

    if search:
        s = f"%{search.strip()}%"
        conditions.append("""
            (v4."VN1VM4" ILIKE :s 
             OR v4."VN2VM4" ILIKE :s 
             OR v1."TNMVM1" ILIKE :s 
             OR v2."TNMVM1" ILIKE :s)
        """)
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f"""
        SELECT COUNT(*) 
        FROM iszdta."BIKVM4" v4
        LEFT JOIN iszdta."BIKVM1" v1 ON TRIM(v4."VN1VM4") = TRIM(v1."VNOVM1")
        LEFT JOIN iszdta."BIKVM1" v2 ON TRIM(v4."VN2VM4") = TRIM(v2."VNOVM1")
        WHERE {where_clause}
    """)
    total = db.execute(sql_count, params).scalar() or 0

    sql = text(f"""
        SELECT 
            v4."STSVM4" AS status,
            TRIM(v4."VN1VM4") AS primary_vendor,
            TRIM(v1."TNMVM1") AS primary_vendor_name,
            TRIM(v4."VN2VM4") AS sub_vendor,
            TRIM(v2."TNMVM1") AS sub_vendor_name,
            TRIM(v4."TYPVM4") AS service_type
        FROM iszdta."BIKVM4" v4
        LEFT JOIN iszdta."BIKVM1" v1 ON TRIM(v4."VN1VM4") = TRIM(v1."VNOVM1")
        LEFT JOIN iszdta."BIKVM1" v2 ON TRIM(v4."VN2VM4") = TRIM(v2."VNOVM1")
        WHERE {where_clause}
        ORDER BY v4."VN1VM4" ASC, v4."VN2VM4" ASC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []

    for r in rows:
        item = dict(r)
        item["primary_vendor_name"] = item.get("primary_vendor_name") or f"Vendor {item['primary_vendor']}"
        item["sub_vendor_name"] = item.get("sub_vendor_name") or f"Subcontractor {item['sub_vendor']}"
        item["service_type_desc"] = "Parts (อะไหล่/ชิ้นส่วน)" if item["service_type"] == "P" else "Service (งานบริการ/ซ่อม)"
        items.append(item)

    return {
        "total": total,
        "items": items,
        "limit": limit,
        "offset": offset,
    }


# ─── 2. IDM110: Add New Subcontractor Association ────────────────────────────
@router.post("/subcontractors")
def add_subcontractor_association(req: SubcontractorCreateRequest, db: Session = Depends(get_db)):
    """
    Create Subcontractor Association (IDM110)
    """
    p_ven = req.primary_vendor.strip().upper()
    s_ven = req.sub_vendor.strip().upper()
    s_type = req.service_type.strip().upper()

    sql_check = text("""
        SELECT COUNT(*) FROM iszdta."BIKVM4"
        WHERE TRIM("VN1VM4") = :pv AND TRIM("VN2VM4") = :sv
    """)
    cnt = db.execute(sql_check, {"pv": p_ven, "sv": s_ven}).scalar() or 0
    if cnt > 0:
        raise HTTPException(status_code=400, detail=f"Association between {p_ven} and {s_ven} already exists")

    sql_insert = text("""
        INSERT INTO iszdta."BIKVM4" ("STSVM4", "VN1VM4", "VN2VM4", "TYPVM4")
        VALUES ('A', :pv, :sv, :st)
    """)
    db.execute(sql_insert, {"pv": p_ven, "sv": s_ven, "st": s_type})
    db.commit()

    return {"message": f"Successfully linked primary vendor {p_ven} to subcontractor {s_ven}", "service_type": s_type}


# ─── 3. IDM110: Remove Subcontractor Association ─────────────────────────────
@router.delete("/subcontractors/{primary_vendor}/{sub_vendor}")
def delete_subcontractor_association(primary_vendor: str, sub_vendor: str, db: Session = Depends(get_db)):
    """
    Remove Subcontractor Association (IDM110)
    """
    sql_delete = text("""
        DELETE FROM iszdta."BIKVM4"
        WHERE TRIM("VN1VM4") = :pv AND TRIM("VN2VM4") = :sv
    """)
    res = db.execute(sql_delete, {"pv": primary_vendor.strip().upper(), "sv": sub_vendor.strip().upper()})
    db.commit()

    if res.rowcount == 0:
        raise HTTPException(status_code=404, detail="Association not found")

    return {"message": f"Successfully deleted association between {primary_vendor} and {sub_vendor}"}


# ─── 4. IDP110: Service Dispatch Jobs Overview ───────────────────────────────
@router.get("/jobs")
def get_service_dispatch_jobs(db: Session = Depends(get_db)):
    """
    Service Dispatch & Subcontractor Jobs Summary (IDP110)
    """
    sql = text("""
        SELECT 
            "TYPVM4" AS service_type,
            COUNT(*) AS total_links,
            COUNT(DISTINCT "VN1VM4") AS total_primary_vendors,
            COUNT(DISTINCT "VN2VM4") AS total_subcontractors
        FROM iszdta."BIKVM4"
        GROUP BY "TYPVM4"
    """)
    rows = db.execute(sql).mappings().fetchall()
    summary = [dict(r) for r in rows]

    return {
        "status": "ACTIVE",
        "service_dispatch_summary": summary,
    }
