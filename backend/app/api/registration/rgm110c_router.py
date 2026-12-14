"""
Router for RGM110C — Registration Initial Code & Rate Setup.
"""
from typing import Optional
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session
from app.database import get_db
from app.api.registration import rgm110c_service as svc

router = APIRouter()


class BranchHeaderCreateRequest(BaseModel):
    branch_code: str


class BranchRateSaveRequest(BaseModel):
    code_no: Optional[str] = None
    product_code: str
    expense_reg: float = 0.0
    expense_other: float = 0.0
    income_reg: float = 0.0


@router.get("/rgm110c/branches")
def get_rgm110c_branches(db: Session = Depends(get_db)):
    return svc.list_branch_headers(db)


@router.post("/rgm110c/branches")
def post_rgm110c_branch(req: BranchHeaderCreateRequest, db: Session = Depends(get_db)):
    return svc.upsert_branch_header(db, req.branch_code)


@router.delete("/rgm110c/branches/{branch_code}")
def delete_rgm110c_branch(branch_code: str, db: Session = Depends(get_db)):
    return svc.delete_branch_header(db, branch_code)


@router.get("/rgm110c/products")
def get_rgm110c_products(
    q: Optional[str] = Query(None),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    return svc.search_products(db, q=q, limit=limit)


@router.get("/rgm110c/branches/{branch_code}/rates")
def get_rgm110c_branch_rates(
    branch_code: str,
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return svc.list_branch_rates(db, branch_code=branch_code, search=search)


@router.post("/rgm110c/branches/{branch_code}/rates")
def post_rgm110c_branch_rate(
    branch_code: str,
    req: BranchRateSaveRequest,
    db: Session = Depends(get_db),
):
    return svc.save_branch_rate(
        db=db,
        branch_code=branch_code,
        code_no=req.code_no,
        product_code=req.product_code,
        expense_reg=req.expense_reg,
        expense_other=req.expense_other,
        income_reg=req.income_reg,
    )


@router.delete("/rgm110c/branches/{branch_code}/rates/{code_no}")
def delete_rgm110c_branch_rate(
    branch_code: str,
    code_no: str,
    db: Session = Depends(get_db),
):
    return svc.delete_branch_rate(db, branch_code=branch_code, code_no=code_no)


@router.get("/rates")
def get_flat_rates(
    search: Optional[str] = Query(None),
    branch_code: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    return svc.list_flat_rates(db, search=search, branch_code=branch_code, limit=limit, offset=offset)
