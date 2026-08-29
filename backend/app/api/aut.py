"""
Authorizations & Security (AUT) API Router
Blueprint: AS/400 Library ISZLIB/AUTSRC (AUT010, AUT020, AUT030, AUT040, AUT050, AUT060, AUTM01)
Database: PostgreSQL schema iszdta (BIKSEC, BIKAUT, BIKPAS, BIKSBN, BIKCDE)
"""
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.database import get_db

router = APIRouter()


# ─── Pydantic Models ─────────────────────────────────────────────────────────
class PermissionGrantRequest(BaseModel):
    programs: List[str]  # list of program codes
    branches: Optional[List[str]] = None


class LevelLimitItem(BaseModel):
    level: str  # '1'=Special, '2'=Special/Expense, '3'=Normal
    company_code: str
    branch_code: str
    department_code: str
    expense_type: Optional[str] = None
    approval_amount: float
    start_date: Optional[int] = None


class CopyUserRequest(BaseModel):
    from_user: str
    to_user: str


# ─── 1. List Users & Summary (BIKSEC + BIKPAS) ───────────────────────────────
@router.get("/users")
def list_users(
    search: Optional[str] = Query(None, description="Search by user ID"),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List distinct users with their authorized systems and approval levels
    """
    params: Dict[str, Any] = {"limit": limit, "offset": offset}
    where_sec = "1=1"
    if search:
        where_sec = 'TRIM("USRSEC") ILIKE :s'
        params["s"] = f"%{search.strip()}%"

    sql = text(f"""
        SELECT 
            TRIM("USRSEC") AS user_id,
            COUNT(DISTINCT "PGMSEC") AS authorized_programs_count,
            COUNT(DISTINCT "SYSSEC") AS authorized_systems_count
        FROM iszdta."BIKSEC"
        WHERE {where_sec}
        GROUP BY TRIM("USRSEC")
        ORDER BY TRIM("USRSEC") ASC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []

    for r in rows:
        uid = r["user_id"]
        # Check approval level in BIKPAS
        lvl_sql = text("""
            SELECT "LVLPAS" AS level, COALESCE("AMTPAS", 0) AS max_amount
            FROM iszdta."BIKPAS"
            WHERE TRIM("USRPAS") = :u
            ORDER BY "AMTPAS" DESC LIMIT 1
        """)
        lvl_row = db.execute(lvl_sql, {"u": uid}).mappings().fetchone()

        items.append({
            "user_id": uid,
            "programs_count": r["authorized_programs_count"],
            "systems_count": r["authorized_systems_count"],
            "auth_level": lvl_row["level"] if lvl_row else "Normal",
            "max_approval_amount": float(lvl_row["max_amount"]) if lvl_row else 0.0,
        })

    count_sql = text(f'SELECT COUNT(DISTINCT TRIM("USRSEC")) FROM iszdta."BIKSEC" WHERE {where_sec}')
    total = db.execute(count_sql, params).scalar() or 0

    return {
        "total": total,
        "items": items,
        "limit": limit,
        "offset": offset,
    }


# ─── 2. Get User Permissions (AUT020 - BIKSEC + BIKAUT) ──────────────────────
@router.get("/users/{user_id}/permissions")
def get_user_permissions(user_id: str, db: Session = Depends(get_db)):
    """
    Get detailed program & system authorizations for a specific user (AUT020)
    """
    uid = user_id.strip().upper()

    # Get granted programs
    sql_sec = text("""
        SELECT TRIM("PGMSEC") AS program_code, TRIM("SYSSEC") AS system_code
        FROM iszdta."BIKSEC"
        WHERE TRIM("USRSEC") = :u
    """)
    granted_rows = db.execute(sql_sec, {"u": uid}).mappings().fetchall()
    granted_programs = {r["program_code"]: r["system_code"] for r in granted_rows}

    # Get all available systems and programs from BIKAUT
    sql_aut = text("""
        SELECT 
            TRIM("SYSAUT") AS system_code,
            TRIM("SNMAUT") AS system_name,
            TRIM("PGMAUT") AS program_code,
            TRIM("PNMAUT") AS program_name
        FROM iszdta."BIKAUT"
        ORDER BY "SYSAUT" ASC, "PGMAUT" ASC
    """)
    aut_rows = db.execute(sql_aut).mappings().fetchall()

    systems_dict: Dict[str, Any] = {}
    for r in aut_rows:
        sys_code = r["system_code"]
        if sys_code not in systems_dict:
            systems_dict[sys_code] = {
                "system_code": sys_code,
                "system_name": r["system_name"],
                "programs": []
            }
        pgm_code = r["program_code"]
        systems_dict[sys_code]["programs"].append({
            "program_code": pgm_code,
            "program_name": r["program_name"],
            "is_granted": pgm_code in granted_programs,
        })

    # Get branches from BIKSBN
    sql_sbn = text('SELECT TRIM("BRNSBN") AS branch FROM iszdta."BIKSBN" WHERE TRIM("USRSBN") = :u')
    branches = [r[0] for r in db.execute(sql_sbn, {"u": uid}).fetchall()]

    return {
        "user_id": uid,
        "granted_count": len(granted_programs),
        "branches": branches,
        "systems": list(systems_dict.values()),
    }


# ─── 3. Save User Permissions (AUT020) ───────────────────────────────────────
@router.post("/users/{user_id}/permissions")
def save_user_permissions(
    user_id: str,
    req: PermissionGrantRequest,
    db: Session = Depends(get_db),
):
    """
    Update / Grant program permissions for user (AUT020)
    """
    uid = user_id.strip().upper()

    # Clear existing permissions
    db.execute(text('DELETE FROM iszdta."BIKSEC" WHERE TRIM("USRSEC") = :u'), {"u": uid})

    # Insert new permissions
    for pgm in req.programs:
        # Lookup system code from BIKAUT
        sys_code = db.execute(
            text('SELECT TRIM("SYSAUT") FROM iszdta."BIKAUT" WHERE TRIM("PGMAUT") = :p LIMIT 1'),
            {"p": pgm.strip().upper()}
        ).scalar() or "GEN"

        db.execute(text("""
            INSERT INTO iszdta."BIKSEC" ("USRSEC", "PGMSEC", "SYSSEC")
            VALUES (:u, :p, :s)
        """), {"u": uid, "p": pgm.strip().upper(), "s": sys_code})

    # Update branches if provided
    if req.branches is not None:
        db.execute(text('DELETE FROM iszdta."BIKSBN" WHERE TRIM("USRSBN") = :u'), {"u": uid})
        for brn in req.branches:
            db.execute(text("""
                INSERT INTO iszdta."BIKSBN" ("USRSBN", "BRNSBN")
                VALUES (:u, :b)
            """), {"u": uid, "b": brn.strip()})

    db.commit()
    return {"message": f"Successfully updated permissions for user {uid}", "programs_count": len(req.programs)}


# ─── 4. Get User Authorize Levels & Limits (AUT050 - BIKPAS) ─────────────────
@router.get("/users/{user_id}/levels")
def get_user_levels(user_id: str, db: Session = Depends(get_db)):
    """
    Maintain Authorize Level and Approval Limits (AUT050)
    Levels: 1=Special, 2=Special/Expense Type, 3=Normal
    """
    uid = user_id.strip().upper()
    sql = text("""
        SELECT 
            "STSPAS" AS status,
            TRIM("USRPAS") AS user_id,
            TRIM("LVLPAS") AS level,
            TRIM("CMPPAS") AS company_code,
            TRIM("BRNPAS") AS branch_code,
            TRIM("DEPPAS") AS department_code,
            TRIM("EXPPAS") AS expense_type,
            COALESCE("AMTPAS", 0) AS approval_amount,
            "SDTPAS" AS start_date
        FROM iszdta."BIKPAS"
        WHERE TRIM("USRPAS") = :u
        ORDER BY "LVLPAS" ASC, "AMTPAS" DESC
    """)
    rows = db.execute(sql, {"u": uid}).mappings().fetchall()
    items = []
    for r in rows:
        item = dict(r)
        item["approval_amount"] = float(item["approval_amount"])
        items.append(item)

    return {
        "user_id": uid,
        "count": len(items),
        "items": items,
    }


# ─── 5. Save User Authorize Level (AUT050) ───────────────────────────────────
@router.post("/users/{user_id}/levels")
def save_user_level(
    user_id: str,
    item: LevelLimitItem,
    db: Session = Depends(get_db),
):
    """
    Add or Update Authorize Level & Limit (AUT050)
    """
    uid = user_id.strip().upper()
    db.execute(text("""
        INSERT INTO iszdta."BIKPAS" (
            "STSPAS", "FMTPAS", "USRPAS", "LVLPAS", 
            "CMPPAS", "BRNPAS", "DEPPAS", "EXPPAS", 
            "AMTPAS", "SDTPAS"
        ) VALUES (
            'A', 'PAS', :u, :lvl, 
            :cmp, :brn, :dep, :exp, 
            :amt, :sdt
        )
    """), {
        "u": uid,
        "lvl": item.level,
        "cmp": item.company_code,
        "brn": item.branch_code,
        "dep": item.department_code,
        "exp": item.expense_type or "",
        "amt": item.approval_amount,
        "sdt": item.start_date or 0,
    })
    db.commit()
    return {"message": f"Successfully added level {item.level} for user {uid}"}


# ─── 6. Copy User Authorizations (AUT060) ────────────────────────────────────
@router.post("/copy-user")
def copy_user_permissions(req: CopyUserRequest, db: Session = Depends(get_db)):
    """
    Copy all program permissions from one user to another (AUT060)
    """
    from_u = req.from_user.strip().upper()
    to_u = req.to_user.strip().upper()

    # Check from_user exists
    check_sql = text('SELECT COUNT(*) FROM iszdta."BIKSEC" WHERE TRIM("USRSEC") = :u')
    cnt = db.execute(check_sql, {"u": from_u}).scalar() or 0
    if cnt == 0:
        raise HTTPException(status_code=404, detail=f"Source user {from_u} not found")

    # Clear destination user permissions
    db.execute(text('DELETE FROM iszdta."BIKSEC" WHERE TRIM("USRSEC") = :u'), {"u": to_u})

    # Copy BIKSEC
    copy_sec = text("""
        INSERT INTO iszdta."BIKSEC" ("USRSEC", "PGMSEC", "SYSSEC")
        SELECT :to_u, "PGMSEC", "SYSSEC"
        FROM iszdta."BIKSEC"
        WHERE TRIM("USRSEC") = :from_u
    """)
    db.execute(copy_sec, {"to_u": to_u, "from_u": from_u})

    # Copy BIKSBN
    db.execute(text('DELETE FROM iszdta."BIKSBN" WHERE TRIM("USRSBN") = :u'), {"u": to_u})
    copy_sbn = text("""
        INSERT INTO iszdta."BIKSBN" ("USRSBN", "BRNSBN")
        SELECT :to_u, "BRNSBN"
        FROM iszdta."BIKSBN"
        WHERE TRIM("USRSBN") = :from_u
    """)
    db.execute(copy_sbn, {"to_u": to_u, "from_u": from_u})

    db.commit()
    return {"message": f"Successfully copied permissions from {from_u} to {to_u}"}


# ─── 7. List All Systems & Modules (AUTM01 - BIKAUT) ─────────────────────────
@router.get("/systems")
def list_systems(db: Session = Depends(get_db)):
    """
    List all registered systems and programs in the ERP (AUTM01)
    """
    sql = text("""
        SELECT 
            TRIM("SYSAUT") AS system_code,
            TRIM("SNMAUT") AS system_name,
            COUNT(DISTINCT "PGMAUT") AS program_count
        FROM iszdta."BIKAUT"
        GROUP BY TRIM("SYSAUT"), TRIM("SNMAUT")
        ORDER BY TRIM("SYSAUT") ASC
    """)
    rows = db.execute(sql).mappings().fetchall()
    return {"systems": [dict(r) for r in rows]}
