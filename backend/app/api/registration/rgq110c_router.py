"""
FastAPI Router for RGQ110C (สอบถามข้อมูล สถานะข้อมูลการจดทะเบียน)
"""
from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from app.database import get_db
from .reg_common import load_bikcde_map
from .rgq110c_service import search_rgq110_status

router = APIRouter(prefix="/rgq110c", tags=["RGQ110C Registration Inquiry"])


@router.get("/options")
def rgq110c_options(db: Session = Depends(get_db)):
    cm_map = load_bikcde_map(db, "CM")
    bn_map = load_bikcde_map(db, "BN")
    branches = [
        {"company_code": fc[:2], "code": fc[2:4], "name": v["tnm"]}
        for fc, v in sorted(bn_map.items())
        if len(fc) >= 4 and fc[:2] == "88" and v["tnm"]
    ]
    cmp_name = cm_map.get("88", {}).get("tnm") or "บัญชีผู้บริหาร"
    return {"branches": branches, "company_code": "88", "company_name": cmp_name}


@router.get("/search")
def rgq110c_search(
    chassis_suffix: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    branch_code: str = Query("ALL"),
    payer_type: str = Query("ALL"),
    limit: int = Query(200, ge=1, le=500),
    db: Session = Depends(get_db),
):
    return search_rgq110_status(
        db,
        chassis_suffix=chassis_suffix,
        search=search,
        branch_code=branch_code,
        payer_type=payer_type,
        limit=limit,
    )
