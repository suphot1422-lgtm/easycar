"""
CRUD service layer for setup codes (main codes & sub codes).
Implements all database operations with SQLAlchemy 2.0.
"""
from sqlalchemy.orm import Session
from sqlalchemy import select, func, or_
from app.models import SetupCode, MainCodeCategory
from app.schemas import (
    SubCodeCreate, SubCodeUpdate,
    MainCodeCategoryCreate, MainCodeCategoryUpdate,
)


# ─────────────────── Main Code Category CRUD ───────────────────

def get_all_main_codes(
    db: Session,
    search: str | None = None,
) -> list[MainCodeCategory]:
    stmt = select(MainCodeCategory).order_by(MainCodeCategory.main_code)
    if search:
        stmt = stmt.where(
            or_(
                MainCodeCategory.main_code.ilike(f"%{search}%"),
                MainCodeCategory.thai_name.ilike(f"%{search}%"),
                MainCodeCategory.eng_name.ilike(f"%{search}%"),
            )
        )
    return list(db.scalars(stmt).all())


def get_main_code(db: Session, main_code: str) -> MainCodeCategory | None:
    return db.get(MainCodeCategory, main_code)


def create_main_code(db: Session, data: MainCodeCategoryCreate) -> MainCodeCategory:
    obj = MainCodeCategory(**data.model_dump())
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


def update_main_code(db: Session, main_code: str, data: MainCodeCategoryUpdate) -> MainCodeCategory | None:
    obj = db.get(MainCodeCategory, main_code)
    if not obj:
        return None
    for key, value in data.model_dump(exclude_unset=True).items():
        setattr(obj, key, value)
    db.commit()
    db.refresh(obj)
    return obj


def delete_main_code(db: Session, main_code: str) -> bool:
    obj = db.get(MainCodeCategory, main_code)
    if not obj:
        return False
    # Cascade delete all associated sub codes
    db.query(SetupCode).filter(SetupCode.main_code == main_code).delete()
    db.delete(obj)
    db.commit()
    return True


def refresh_main_code_count(db: Session, main_code: str) -> None:
    """Update sub_count in MainCodeCategory after changes"""
    count = db.scalar(
        select(func.count()).where(
            SetupCode.main_code == main_code,
            SetupCode.status == "A",
        )
    ) or 0
    obj = db.get(MainCodeCategory, main_code)
    if obj:
        obj.sub_count = count
        db.commit()


# ─────────────────── Sub Code CRUD ───────────────────

def get_sub_codes(
    db: Session,
    main_code: str,
    search: str | None = None,
    status: str | None = None,
    page: int = 1,
    page_size: int = 50,
) -> tuple[int, list[SetupCode]]:
    stmt = select(SetupCode).where(SetupCode.main_code == main_code)

    if search:
        stmt = stmt.where(
            or_(
                SetupCode.sub_code.ilike(f"%{search}%"),
                SetupCode.thai_name.ilike(f"%{search}%"),
                SetupCode.eng_name.ilike(f"%{search}%"),
                SetupCode.abbreviation.ilike(f"%{search}%"),
            )
        )
    if status:
        stmt = stmt.where(SetupCode.status == status)

    count_stmt = select(func.count()).select_from(stmt.subquery())
    total = db.scalar(count_stmt) or 0

    stmt = stmt.order_by(SetupCode.sub_code)
    stmt = stmt.offset((page - 1) * page_size).limit(page_size)

    items = list(db.scalars(stmt).all())
    return total, items


def get_sub_code(db: Session, main_code: str, sub_code: str) -> SetupCode | None:
    return db.get(SetupCode, (main_code, sub_code))


def create_sub_code(db: Session, main_code: str, data: SubCodeCreate, user: str = "SYSTEM") -> SetupCode:
    obj = SetupCode(
        main_code=main_code,
        **data.model_dump(),
        created_by=user,
    )
    db.add(obj)
    db.commit()
    db.refresh(obj)
    refresh_main_code_count(db, main_code)
    return obj


def update_sub_code(
    db: Session, main_code: str, sub_code: str, data: SubCodeUpdate, user: str = "SYSTEM"
) -> SetupCode | None:
    obj = db.get(SetupCode, (main_code, sub_code))
    if not obj:
        return None
    for key, value in data.model_dump(exclude_unset=True).items():
        setattr(obj, key, value)
    obj.modified_by = user
    db.commit()
    db.refresh(obj)
    refresh_main_code_count(db, main_code)
    return obj


def delete_sub_code(db: Session, main_code: str, sub_code: str) -> bool:
    obj = db.get(SetupCode, (main_code, sub_code))
    if not obj:
        return False
    db.delete(obj)
    db.commit()
    refresh_main_code_count(db, main_code)
    return True


# ─────────────────── Setup Document Number CRUD ───────────────────
from app.models import SetupDocumentNumber
from app.schemas import SetupDocumentNumberCreate, SetupDocumentNumberUpdate

def get_all_doc_numbers(
    db: Session,
    search: str | None = None,
    company: str | None = None,
    branch: str | None = None,
    page: int = 1,
    page_size: int = 50,
) -> tuple[int, list[SetupDocumentNumber]]:
    stmt = select(SetupDocumentNumber)

    if search:
        stmt = stmt.where(
            or_(
                SetupDocumentNumber.doc_code.ilike(f"%{search}%"),
                SetupDocumentNumber.prefix1.ilike(f"%{search}%"),
                SetupDocumentNumber.prefix2.ilike(f"%{search}%"),
            )
        )
    if company:
        stmt = stmt.where(SetupDocumentNumber.company == company)
    if branch:
        stmt = stmt.where(SetupDocumentNumber.branch == branch)

    count_stmt = select(func.count()).select_from(stmt.subquery())
    total = db.scalar(count_stmt) or 0

    stmt = stmt.order_by(
        SetupDocumentNumber.company,
        SetupDocumentNumber.branch,
        SetupDocumentNumber.doc_code,
        SetupDocumentNumber.year.desc()
    )
    stmt = stmt.offset((page - 1) * page_size).limit(page_size)

    items = list(db.scalars(stmt).all())
    return total, items


def get_doc_number(
    db: Session, company: str, branch: str, doc_code: str, year: int
) -> SetupDocumentNumber | None:
    return db.get(SetupDocumentNumber, (company, branch, doc_code, year))


def create_doc_number(
    db: Session, data: SetupDocumentNumberCreate, user: str = "SYSTEM"
) -> SetupDocumentNumber:
    obj = SetupDocumentNumber(
        **data.model_dump(),
        created_by=user,
    )
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


def update_doc_number(
    db: Session,
    company: str,
    branch: str,
    doc_code: str,
    year: int,
    data: SetupDocumentNumberUpdate,
    user: str = "SYSTEM",
) -> SetupDocumentNumber | None:
    obj = db.get(SetupDocumentNumber, (company, branch, doc_code, year))
    if not obj:
        return None
    for key, value in data.model_dump(exclude_unset=True).items():
        setattr(obj, key, value)
    obj.modified_by = user
    db.commit()
    db.refresh(obj)
    return obj


def delete_doc_number(
    db: Session, company: str, branch: str, doc_code: str, year: int
) -> bool:
    obj = db.get(SetupDocumentNumber, (company, branch, doc_code, year))
    if not obj:
        return False
    db.delete(obj)
    db.commit()
    return True


# ─────────────────── Setup Red Plate CRUD ───────────────────
from app.models import SetupRedPlate
from app.schemas import SetupRedPlateCreate, SetupRedPlateUpdate

def get_all_red_plates(
    db: Session,
    search: str | None = None,
    company: str | None = None,
    branch: str | None = None,
    available: str | None = None,
    page: int = 1,
    page_size: int = 50,
) -> tuple[int, list[SetupRedPlate]]:
    stmt = select(SetupRedPlate)

    if search:
        stmt = stmt.where(
            or_(
                SetupRedPlate.plate_no.ilike(f"%{search}%"),
                SetupRedPlate.book_no.ilike(f"%{search}%"),
                SetupRedPlate.province.ilike(f"%{search}%"),
            )
        )
    if company:
        stmt = stmt.where(SetupRedPlate.company == company)
    if branch:
        stmt = stmt.where(SetupRedPlate.branch == branch)
    if available:
        stmt = stmt.where(SetupRedPlate.available == available)

    count_stmt = select(func.count()).select_from(stmt.subquery())
    total = db.scalar(count_stmt) or 0

    stmt = stmt.order_by(
        SetupRedPlate.company,
        SetupRedPlate.branch,
        SetupRedPlate.plate_no
    )
    stmt = stmt.offset((page - 1) * page_size).limit(page_size)

    items = list(db.scalars(stmt).all())
    return total, items


def get_red_plate(
    db: Session, company: str, branch: str, plate_no: str, province: str
) -> SetupRedPlate | None:
    return db.get(SetupRedPlate, (company, branch, plate_no, province))


def create_red_plate(
    db: Session, data: SetupRedPlateCreate, user: str = "SYSTEM"
) -> SetupRedPlate:
    obj = SetupRedPlate(
        **data.model_dump(),
        created_by=user,
    )
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


def update_red_plate(
    db: Session,
    company: str,
    branch: str,
    plate_no: str,
    province: str,
    data: SetupRedPlateUpdate,
    user: str = "SYSTEM",
) -> SetupRedPlate | None:
    obj = db.get(SetupRedPlate, (company, branch, plate_no, province))
    if not obj:
        return None
    for key, value in data.model_dump(exclude_unset=True).items():
        setattr(obj, key, value)
    obj.modified_by = user
    db.commit()
    db.refresh(obj)
    return obj


def delete_red_plate(
    db: Session, company: str, branch: str, plate_no: str, province: str
) -> bool:
    obj = db.get(SetupRedPlate, (company, branch, plate_no, province))
    if not obj:
        return False
    db.delete(obj)
    db.commit()
    return True


# ─────────────────── Setup Company Tax CRUD ───────────────────
from app.models import SetupCompanyTax
from app.schemas import SetupCompanyTaxCreate, SetupCompanyTaxUpdate

def get_all_company_taxes(
    db: Session,
    search: str | None = None,
    company: str | None = None,
    branch: str | None = None,
    page: int = 1,
    page_size: int = 50,
) -> tuple[int, list[SetupCompanyTax]]:
    stmt = select(SetupCompanyTax)

    if search:
        stmt = stmt.where(
            or_(
                SetupCompanyTax.company.ilike(f"%{search}%"),
                SetupCompanyTax.branch.ilike(f"%{search}%"),
                SetupCompanyTax.company_name_th.ilike(f"%{search}%"),
                SetupCompanyTax.company_name_en.ilike(f"%{search}%"),
                SetupCompanyTax.tax_id.ilike(f"%{search}%"),
            )
        )
    if company:
        stmt = stmt.where(SetupCompanyTax.company == company)
    if branch:
        stmt = stmt.where(SetupCompanyTax.branch == branch)

    count_stmt = select(func.count()).select_from(stmt.subquery())
    total = db.scalar(count_stmt) or 0

    stmt = stmt.order_by(
        SetupCompanyTax.company,
        SetupCompanyTax.branch
    )
    stmt = stmt.offset((page - 1) * page_size).limit(page_size)

    items = list(db.scalars(stmt).all())
    return total, items


def get_company_tax(
    db: Session, company: str, branch: str
) -> SetupCompanyTax | None:
    return db.get(SetupCompanyTax, (company, branch))


def create_company_tax(
    db: Session, data: SetupCompanyTaxCreate, user: str = "SYSTEM"
) -> SetupCompanyTax:
    obj = SetupCompanyTax(
        **data.model_dump(),
        created_by=user,
    )
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


def update_company_tax(
    db: Session,
    company: str,
    branch: str,
    data: SetupCompanyTaxUpdate,
    user: str = "SYSTEM",
) -> SetupCompanyTax | None:
    obj = db.get(SetupCompanyTax, (company, branch))
    if not obj:
        return None
    for key, value in data.model_dump(exclude_unset=True).items():
        setattr(obj, key, value)
    obj.modified_by = user
    db.commit()
    db.refresh(obj)
    return obj


def delete_company_tax(
    db: Session, company: str, branch: str
) -> bool:
    obj = db.get(SetupCompanyTax, (company, branch))
    if not obj:
        return False
    db.delete(obj)
    db.commit()
    return True



