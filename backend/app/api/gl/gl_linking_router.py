"""
GL Account Linking API Router (Phase 2: GLM160C–GLM220C + Shared Phase 2 F4 Lookups)
Mounted into `backend/app/api/gl/gl.py` via `router.include_router(gl_linking_router)`
so every route is exposed under both `/api/v1/gl/*` and `/api/gl/*`.
"""
from typing import Optional, Union
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database import get_db
from app.api.gl.glm160_181_service import (
    create_customer_link,
    create_kickback_link,
    create_purchase_link,
    create_sales_link,
    create_vendor_link,
    list_customer_links,
    list_kickback_links,
    list_purchase_links,
    list_sales_links,
    list_vendor_links,
    lookup_branches,
    lookup_customers,
    lookup_departments,
    lookup_doc_codes,
    lookup_items,
    lookup_vendors,
    update_customer_link,
    update_kickback_link,
    update_purchase_link,
    update_sales_link,
    update_vendor_link,
)
from app.api.gl.glm200_220_service import (
    create_inventory_link,
    create_posting_form,
    list_inventory_links,
    list_posting_forms,
    update_inventory_link,
    update_posting_form,
)

router = APIRouter()


# ─── Request Schemas ──────────────────────────────────────────────────────────
class CustomerVendorLinkPayload(BaseModel):
    company_code: str = "99"
    level: Union[int, str]
    from_code: str
    to_code: str
    acc1_code: str
    acc2_code: str
    status: Optional[str] = "A"


class PurchaseLinkPayload(BaseModel):
    company_code: str = "99"
    level: Union[int, str]
    from_partner: str
    to_partner: str
    from_item: str
    to_item: str
    acc1_code: str
    status: Optional[str] = "A"


class SalesLinkPayload(BaseModel):
    company_code: str = "99"
    level: Union[int, str]
    from_partner: str
    to_partner: str
    from_item: str
    to_item: str
    acc1_code: str
    acc2_code: Optional[str] = ""
    status: Optional[str] = "A"


class InventoryLinkPayload(BaseModel):
    company_code: str = "99"
    level: Union[int, str]
    move_type: str
    from_item: str
    to_item: str
    acc1_code: str
    acc2_code: str
    status: Optional[str] = "A"


class PostingFormPayload(BaseModel):
    company_code: str = "99"
    branch_code: Optional[str] = ""
    dept_code: Optional[str] = ""
    doc_code: str
    seq_no: Union[int, str]
    prefix_code: str
    account_code: str
    narration: Optional[str] = ""
    status: Optional[str] = "A"


# ─── 1. Shared Phase 2 F4 Lookups ────────────────────────────────────────────
@router.get("/lookups/customers")
def api_lookup_customers(
    search: Optional[str] = Query(None),
    limit: int = Query(200, ge=1, le=2000),
    db: Session = Depends(get_db),
):
    return lookup_customers(db, search=search, limit=limit)


@router.get("/lookups/vendors")
def api_lookup_vendors(
    search: Optional[str] = Query(None),
    limit: int = Query(200, ge=1, le=2000),
    db: Session = Depends(get_db),
):
    return lookup_vendors(db, search=search, limit=limit)


@router.get("/lookups/items")
def api_lookup_items(
    search: Optional[str] = Query(None),
    limit: int = Query(200, ge=1, le=2000),
    db: Session = Depends(get_db),
):
    return lookup_items(db, search=search, limit=limit)


@router.get("/lookups/doc-codes")
def api_lookup_doc_codes(
    search: Optional[str] = Query(None),
    limit: int = Query(200, ge=1, le=2000),
    db: Session = Depends(get_db),
):
    return lookup_doc_codes(db, search=search, limit=limit)


@router.get("/lookups/branches")
def api_lookup_branches(
    company_code: str = Query("99"),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return lookup_branches(db, company_code=company_code, search=search)


@router.get("/lookups/departments")
def api_lookup_departments(
    company_code: str = Query("99"),
    branch_code: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return lookup_departments(
        db,
        company_code=company_code,
        branch_code=branch_code,
        search=search,
    )


# ─── 2. GLM160: Customer-to-GL Account Linking (GSKCM2) ──────────────────────
@router.get("/linking/customers")
def api_list_customer_links(
    company_code: str = Query("99"),
    status: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(2000, ge=1, le=5000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    return list_customer_links(
        db,
        company_code=company_code,
        status=status,
        search=search,
        limit=limit,
        offset=offset,
    )


@router.post("/linking/customers")
def api_create_customer_link(
    payload: CustomerVendorLinkPayload,
    db: Session = Depends(get_db),
):
    return create_customer_link(db, payload.model_dump())


@router.put("/linking/customers")
def api_update_customer_link(
    payload: CustomerVendorLinkPayload,
    db: Session = Depends(get_db),
):
    return update_customer_link(db, payload.model_dump())


# ─── 3. GLM170: Vendor-to-GL Account Linking (GSKVM2) ────────────────────────
@router.get("/linking/vendors")
def api_list_vendor_links(
    company_code: str = Query("99"),
    status: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(2000, ge=1, le=5000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    return list_vendor_links(
        db,
        company_code=company_code,
        status=status,
        search=search,
        limit=limit,
        offset=offset,
    )


@router.post("/linking/vendors")
def api_create_vendor_link(
    payload: CustomerVendorLinkPayload,
    db: Session = Depends(get_db),
):
    return create_vendor_link(db, payload.model_dump())


@router.put("/linking/vendors")
def api_update_vendor_link(
    payload: CustomerVendorLinkPayload,
    db: Session = Depends(get_db),
):
    return update_vendor_link(db, payload.model_dump())


# ─── 4. GLM180: Purchase Item-to-GL Account Linking (GSKPM3) ─────────────────
@router.get("/linking/purchases")
def api_list_purchase_links(
    company_code: str = Query("99"),
    status: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(5000, ge=1, le=10000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    return list_purchase_links(
        db,
        company_code=company_code,
        status=status,
        search=search,
        limit=limit,
        offset=offset,
    )


@router.post("/linking/purchases")
def api_create_purchase_link(
    payload: PurchaseLinkPayload,
    db: Session = Depends(get_db),
):
    return create_purchase_link(db, payload.model_dump())


@router.put("/linking/purchases")
def api_update_purchase_link(
    payload: PurchaseLinkPayload,
    db: Session = Depends(get_db),
):
    return update_purchase_link(db, payload.model_dump())


# ─── 5. GLM181: Sales Item-to-GL Account Linking (GSKPM5) ────────────────────
@router.get("/linking/sales")
def api_list_sales_links(
    company_code: str = Query("99"),
    status: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(2000, ge=1, le=5000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    return list_sales_links(
        db,
        company_code=company_code,
        status=status,
        search=search,
        limit=limit,
        offset=offset,
    )


@router.post("/linking/sales")
def api_create_sales_link(
    payload: SalesLinkPayload,
    db: Session = Depends(get_db),
):
    return create_sales_link(db, payload.model_dump())


@router.put("/linking/sales")
def api_update_sales_link(
    payload: SalesLinkPayload,
    db: Session = Depends(get_db),
):
    return update_sales_link(db, payload.model_dump())


# ─── 5.1 GLM161: Customer / Kickback Item-to-GL Account Linking (GSKCM3) ──────
@router.get("/linking/kickback")
def api_list_kickback_links(
    company_code: str = Query("99"),
    status: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(2000, ge=1, le=5000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    return list_kickback_links(
        db,
        company_code=company_code,
        status=status,
        search=search,
        limit=limit,
        offset=offset,
    )


@router.post("/linking/kickback")
def api_create_kickback_link(
    payload: SalesLinkPayload,
    db: Session = Depends(get_db),
):
    return create_kickback_link(db, payload.model_dump())


@router.put("/linking/kickback")
def api_update_kickback_link(
    payload: SalesLinkPayload,
    db: Session = Depends(get_db),
):
    return update_kickback_link(db, payload.model_dump())


# ─── 6. GLM200: Inventory Movement-to-GL Account Linking (GSKPM4) ────────────
@router.get("/linking/inventory")
def api_list_inventory_links(
    company_code: str = Query("99"),
    move_type: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(2000, ge=1, le=5000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    return list_inventory_links(
        db,
        company_code=company_code,
        move_type=move_type,
        status=status,
        search=search,
        limit=limit,
        offset=offset,
    )


@router.post("/linking/inventory")
def api_create_inventory_link(
    payload: InventoryLinkPayload,
    db: Session = Depends(get_db),
):
    return create_inventory_link(db, payload.model_dump())


@router.put("/linking/inventory")
def api_update_inventory_link(
    payload: InventoryLinkPayload,
    db: Session = Depends(get_db),
):
    return update_inventory_link(db, payload.model_dump())


# ─── 7. GLM220: Movement-to-Posting Form Template Linking (GSKMDL) ───────────
@router.get("/linking/posting-forms")
def api_list_posting_forms(
    company_code: str = Query("99"),
    branch_code: Optional[str] = Query(None),
    dept_code: Optional[str] = Query(None),
    doc_code: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(2000, ge=1, le=5000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    return list_posting_forms(
        db,
        company_code=company_code,
        branch_code=branch_code,
        dept_code=dept_code,
        doc_code=doc_code,
        status=status,
        search=search,
        limit=limit,
        offset=offset,
    )


@router.post("/linking/posting-forms")
def api_create_posting_form(
    payload: PostingFormPayload,
    db: Session = Depends(get_db),
):
    return create_posting_form(db, payload.model_dump())


@router.put("/linking/posting-forms")
def api_update_posting_form(
    payload: PostingFormPayload,
    db: Session = Depends(get_db),
):
    return update_posting_form(db, payload.model_dump())
