from sqlalchemy.orm import Session
from sqlalchemy import select, func, or_
from app.models import SetupProduct
from app.schemas.products import SetupProductCreate, SetupProductUpdate
from app.services.setup1 import safe_setattr

def get_all_products(
    db: Session,
    search: str | None = None,
    company: str | None = None,
    item_class: str | None = None,
    page: int = 1,
    page_size: int = 50,
) -> tuple[int, list[SetupProduct]]:
    stmt = select(SetupProduct)

    if search:
        stmt = stmt.where(
            or_(
                SetupProduct.item_no.ilike(f"%{search}%"),
                SetupProduct.thai_name_line1.ilike(f"%{search}%"),
                SetupProduct.thai_name_line2.ilike(f"%{search}%"),
                SetupProduct.eng_name_line1.ilike(f"%{search}%"),
                SetupProduct.eng_name_line2.ilike(f"%{search}%"),
            )
        )
    if company:
        stmt = stmt.where(SetupProduct.company == company)
    if item_class:
        stmt = stmt.where(SetupProduct.item_class == item_class)

    count_stmt = select(func.count()).select_from(stmt.subquery())
    total = db.scalar(count_stmt) or 0

    stmt = stmt.order_by(SetupProduct.company, SetupProduct.item_class, SetupProduct.item_no)
    stmt = stmt.offset((page - 1) * page_size).limit(page_size)

    items = list(db.scalars(stmt).all())
    return total, items

def get_product(db: Session, company: str, item_no: str) -> SetupProduct | None:
    return db.get(SetupProduct, (company, item_no))

def create_product(db: Session, data: SetupProductCreate, user: str = "SYSTEM") -> SetupProduct:
    obj = SetupProduct(
        **data.model_dump(),
        created_by=user,
    )
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj

def update_product(
    db: Session, company: str, item_no: str, data: SetupProductUpdate, user: str = "SYSTEM"
) -> SetupProduct | None:
    obj = db.get(SetupProduct, (company, item_no))
    if not obj:
        return None
    for key, value in data.model_dump(exclude_unset=True).items():
        safe_setattr(obj, key, value)
    obj.modified_by = user
    db.commit()
    db.refresh(obj)
    return obj

def delete_product(db: Session, company: str, item_no: str) -> bool:
    obj = db.get(SetupProduct, (company, item_no))
    if not obj:
        return False
    db.delete(obj)
    db.commit()
    return True
