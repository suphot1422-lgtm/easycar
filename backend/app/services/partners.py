from sqlalchemy.orm import Session
from sqlalchemy import select, func, or_
from app.models import SetupVendor, SetupCustomer
from app.schemas.partners import (
    SetupVendorCreate, SetupVendorUpdate,
    SetupCustomerCreate, SetupCustomerUpdate
)
from app.services.setup1 import safe_setattr

# ─── Setup Vendor Services ────────────────────────────────────

def get_all_vendors(
    db: Session,
    search: str | None = None,
    company: str | None = None,
    branch: str | None = None,
    page: int = 1,
    page_size: int = 50,
) -> tuple[int, list[SetupVendor]]:
    stmt = select(SetupVendor)

    if search:
        stmt = stmt.where(
            or_(
                SetupVendor.vend_no.ilike(f"%{search}%"),
                SetupVendor.vend_name_th.ilike(f"%{search}%"),
                SetupVendor.vend_name_en.ilike(f"%{search}%"),
            )
        )
    if company:
        stmt = stmt.where(SetupVendor.company == company)
    if branch:
        stmt = stmt.where(SetupVendor.branch == branch)

    count_stmt = select(func.count()).select_from(stmt.subquery())
    total = db.scalar(count_stmt) or 0

    stmt = stmt.order_by(SetupVendor.company, SetupVendor.branch, SetupVendor.vend_no)
    stmt = stmt.offset((page - 1) * page_size).limit(page_size)

    items = list(db.scalars(stmt).all())
    return total, items

def get_vendor(db: Session, company: str, branch: str, vend_no: str) -> SetupVendor | None:
    return db.get(SetupVendor, (company, branch, vend_no))

def create_vendor(db: Session, data: SetupVendorCreate, user: str = "SYSTEM") -> SetupVendor:
    obj = SetupVendor(
        **data.model_dump(),
        created_by=user,
    )
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj

def update_vendor(
    db: Session, company: str, branch: str, vend_no: str, data: SetupVendorUpdate, user: str = "SYSTEM"
) -> SetupVendor | None:
    obj = db.get(SetupVendor, (company, branch, vend_no))
    if not obj:
        return None
    for key, value in data.model_dump(exclude_unset=True).items():
        safe_setattr(obj, key, value)
    obj.modified_by = user
    db.commit()
    db.refresh(obj)
    return obj

def delete_vendor(db: Session, company: str, branch: str, vend_no: str) -> bool:
    obj = db.get(SetupVendor, (company, branch, vend_no))
    if not obj:
        return False
    db.delete(obj)
    db.commit()
    return True


# ─── Setup Customer Services ──────────────────────────────────

def get_all_customers(
    db: Session,
    search: str | None = None,
    company: str | None = None,
    branch: str | None = None,
    page: int = 1,
    page_size: int = 50,
) -> tuple[int, list[SetupCustomer]]:
    stmt = select(SetupCustomer)

    if search:
        stmt = stmt.where(
            or_(
                SetupCustomer.cust_no.ilike(f"%{search}%"),
                SetupCustomer.cust_name_th.ilike(f"%{search}%"),
            )
        )
    if branch and branch != "ALL":
        stmt = stmt.where(SetupCustomer.branch_code.like(f"%{branch[-2:]}%"))

    count_stmt = select(func.count()).select_from(stmt.subquery())
    total = db.scalar(count_stmt) or 0

    stmt = stmt.order_by(SetupCustomer.cust_no)
    stmt = stmt.offset((page - 1) * page_size).limit(page_size)

    items = list(db.scalars(stmt).all())
    return total, items

def get_customer(db: Session, company: str, branch: str, cust_no: str) -> SetupCustomer | None:
    stmt = select(SetupCustomer).where(SetupCustomer.cust_no == cust_no)
    if branch:
        stmt = stmt.where(SetupCustomer.branch_code.like(f"%{branch[-2:]}%"))
    return db.scalar(stmt)

def create_customer(db: Session, data: SetupCustomerCreate, user: str = "SYSTEM") -> SetupCustomer:
    dump = data.model_dump()
    dump.pop("company", None)
    branch_val = dump.pop("branch", None)
    obj = SetupCustomer(
        **dump,
        created_by=user,
    )
    if branch_val:
        obj.branch_code = branch_val
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj

def update_customer(
    db: Session, company: str, branch: str, cust_no: str, data: SetupCustomerUpdate, user: str = "SYSTEM"
) -> SetupCustomer | None:
    obj = get_customer(db, company, branch, cust_no)
    if not obj:
        return None
    dump = data.model_dump(exclude_unset=True)
    dump.pop("company", None)
    branch_val = dump.pop("branch", None)
    for key, value in dump.items():
        safe_setattr(obj, key, value)
    if branch_val:
        obj.branch_code = branch_val
    obj.modified_by = user
    db.commit()
    db.refresh(obj)
    return obj

def delete_customer(db: Session, company: str, branch: str, cust_no: str) -> bool:
    obj = get_customer(db, company, branch, cust_no)
    if not obj:
        return False
    db.delete(obj)
    db.commit()
    return True
