"""
CRUD service layer for setup codes (main codes & sub codes).
Implements all database operations with SQLAlchemy 2.0.
"""
import re
from sqlalchemy.orm import Session
from sqlalchemy import select, func, or_, case
from app.models import SetupCode, MainCodeCategory
from app.schemas import (
    SubCodeCreate, SubCodeUpdate,
    MainCodeCategoryCreate, MainCodeCategoryUpdate,
)


# ─────────────────── Helpers ───────────────────

def as400_sort_key(code: str | None):
    """
    AS/400 Natural Collation:
    1. Letters (A-Z) sort before Numbers (0-9).
    2. Numbers are compared naturally by numeric value (e.g. 3, 7, 8, 9 < 10, 11, 12).
    """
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


def safe_setattr(obj: object, key: str, value: object) -> bool:
    """Safely set attribute on model instance, ignoring read-only properties without setter."""
    cls_attr = getattr(obj.__class__, key, None)
    if isinstance(cls_attr, property):
        if cls_attr.fset is None:
            return False
        try:
            setattr(obj, key, value)
            return True
        except Exception:
            return False
    if hasattr(obj.__class__, key) or key in getattr(obj, "__dict__", {}):
        try:
            setattr(obj, key, value)
            return True
        except (AttributeError, TypeError):
            return False
    return False


# ─────────────────── Main Code Category CRUD ───────────────────

def get_all_main_codes(
    db: Session,
    search: str | None = None,
) -> list[MainCodeCategory]:
    # Select only main code headers (where FMTCDE is null/blank)
    stmt = select(MainCodeCategory).where(
        or_(
            MainCodeCategory.fmt_code == None,
            MainCodeCategory.fmt_code == "",
            MainCodeCategory.fmt_code == " "
        )
    )
    # AS/400 Natural EBCDIC sorting: Letters before Numbers, Numbers in natural order
    stmt = stmt.order_by(
        case((func.trim(MainCodeCategory.main_code).op("~")("^[0-9]"), 2), else_=1).asc(),
        case(
            (func.trim(MainCodeCategory.main_code).op("~")("^[0-9]+$"), func.lpad(func.trim(MainCodeCategory.main_code), 10, "0")),
            else_=func.trim(MainCodeCategory.main_code)
        ).asc()
    )
    
    if search:
        stmt = stmt.where(
            or_(
                MainCodeCategory.main_code.ilike(f"%{search}%"),
                MainCodeCategory.thai_name.ilike(f"%{search}%"),
                MainCodeCategory.eng_name.ilike(f"%{search}%"),
            )
        )
    items = list(db.scalars(stmt).all())
    items.sort(key=lambda item: as400_sort_key(item.main_code))
    for item in items:
        # Dynamically count sub codes
        sub_count = db.scalar(
            select(func.count()).where(
                SetupCode.main_code == item.main_code,
                SetupCode.fmt_code == "1",
                SetupCode.status == "A",
            )
        ) or 0
        item.sub_count = sub_count
    return items


def get_main_code(db: Session, main_code: str) -> MainCodeCategory | None:
    stmt = select(MainCodeCategory).where(
        MainCodeCategory.main_code == main_code,
        or_(
            MainCodeCategory.fmt_code == None,
            MainCodeCategory.fmt_code == "",
            MainCodeCategory.fmt_code == " "
        )
    )
    item = db.scalar(stmt)
    if item:
        # Dynamically count sub codes
        sub_count = db.scalar(
            select(func.count()).where(
                SetupCode.main_code == main_code,
                SetupCode.fmt_code == "1",
                SetupCode.status == "A",
            )
        ) or 0
        item.sub_count = sub_count
    return item


def create_main_code(db: Session, data: MainCodeCategoryCreate) -> MainCodeCategory:
    # Inserts a header row into BIKCDE
    obj = MainCodeCategory(
        main_code=data.main_code,
        sub_code_dummy=" ",
        thai_name=data.thai_name,
        eng_name=data.eng_name,
        fmt_code=" ",
        status=data.status or "A",
    )
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


def update_main_code(db: Session, main_code: str, data: MainCodeCategoryUpdate) -> MainCodeCategory | None:
    obj = get_main_code(db, main_code)
    if not obj:
        return None
    for key, value in data.model_dump(exclude_unset=True).items():
        safe_setattr(obj, key, value)
    db.commit()
    db.refresh(obj)
    return obj


def delete_main_code(db: Session, main_code: str) -> bool:
    obj = get_main_code(db, main_code)
    if not obj:
        return False
    # Cascade delete all associated sub codes from BIKCDE
    db.query(SetupCode).filter(
        SetupCode.main_code == main_code,
        SetupCode.fmt_code == "1"
    ).delete()
    db.delete(obj)
    db.commit()
    return True


def refresh_main_code_count(db: Session, main_code: str) -> None:
    pass


# ─────────────────── Sub Code CRUD ───────────────────

def get_sub_codes(
    db: Session,
    main_code: str,
    search: str | None = None,
    status: str | None = None,
    page: int = 1,
    page_size: int = 50,
) -> tuple[int, list[SetupCode]]:
    stmt = select(SetupCode).where(
        SetupCode.main_code == main_code,
        SetupCode.fmt_code == "1"
    )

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

    # AS/400 Natural EBCDIC sorting: Letters before Numbers, Numbers in natural order
    stmt = stmt.order_by(
        case((func.trim(SetupCode.sub_code).op("~")("^[0-9]"), 2), else_=1).asc(),
        case(
            (func.trim(SetupCode.sub_code).op("~")("^[0-9]+$"), func.lpad(func.trim(SetupCode.sub_code), 10, "0")),
            else_=func.trim(SetupCode.sub_code)
        ).asc()
    )
    stmt = stmt.offset((page - 1) * page_size).limit(page_size)

    items = list(db.scalars(stmt).all())
    items.sort(key=lambda s: as400_sort_key(s.sub_code))
    return total, items


def get_sub_code(db: Session, main_code: str, sub_code: str) -> SetupCode | None:
    obj = db.get(SetupCode, (main_code, sub_code))
    if obj and obj.fmt_code == "1":
        return obj
    return None


def create_sub_code(db: Session, main_code: str, data: SubCodeCreate, user: str = "SYSTEM") -> SetupCode:
    obj = SetupCode(
        main_code=main_code,
        fmt_code="1",
        **data.model_dump(),
    )
    obj.created_by = user
    db.add(obj)
    db.commit()
    db.refresh(obj)
    refresh_main_code_count(db, main_code)
    return obj


def update_sub_code(
    db: Session, main_code: str, sub_code: str, data: SubCodeUpdate, user: str = "SYSTEM"
) -> SetupCode | None:
    obj = get_sub_code(db, main_code, sub_code)
    if not obj:
        return None
    for key, value in data.model_dump(exclude_unset=True).items():
        safe_setattr(obj, key, value)
    obj.modified_by = user
    db.commit()
    db.refresh(obj)
    refresh_main_code_count(db, main_code)
    return obj


def delete_sub_code(db: Session, main_code: str, sub_code: str) -> bool:
    obj = get_sub_code(db, main_code, sub_code)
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
            SetupDocumentNumber.doc_code.ilike(f"%{search}%")
        )
    if company and company != "ALL":
        stmt = stmt.where(SetupDocumentNumber.company == company)
    if branch and branch != "ALL":
        if branch == "9900":
            stmt = stmt.where(or_(SetupDocumentNumber.branch == None, SetupDocumentNumber.branch == "", SetupDocumentNumber.branch == "9900"))
        else:
            stmt = stmt.where(SetupDocumentNumber.branch == branch)

    count_stmt = select(func.count()).select_from(stmt.subquery())
    total = db.scalar(count_stmt) or 0

    stmt = stmt.order_by(
        SetupDocumentNumber.company,
        SetupDocumentNumber.branch,
        SetupDocumentNumber.doc_code,
        SetupDocumentNumber._year.desc()
    )
    stmt = stmt.offset((page - 1) * page_size).limit(page_size)

    items = list(db.scalars(stmt).all())
    return total, items


def get_doc_number(
    db: Session, company: str, branch: str, doc_code: str, year: int
) -> SetupDocumentNumber | None:
    as400_year = year - 2000 if year >= 2000 else year
    stmt = select(SetupDocumentNumber).where(
        SetupDocumentNumber.company == company.strip().upper(),
        SetupDocumentNumber.doc_code == doc_code.strip().upper(),
        SetupDocumentNumber._year == as400_year
    )
    b_clean = branch.strip() if branch else ""
    if not b_clean or b_clean in ("9900", "ALL"):
        stmt = stmt.where(or_(SetupDocumentNumber.branch == None, SetupDocumentNumber.branch == "", SetupDocumentNumber.branch == "9900"))
    else:
        stmt = stmt.where(SetupDocumentNumber.branch == b_clean)
    return db.scalar(stmt)


def create_doc_number(
    db: Session, data: SetupDocumentNumberCreate, user: str = "SYSTEM"
) -> SetupDocumentNumber:
    year_val = data.year
    as400_year = year_val - 2000 if year_val >= 2000 else year_val
    br = data.branch.strip() if data.branch else None
    if br == "9900":
        br = None
    obj = SetupDocumentNumber(
        company=data.company.strip().upper(),
        branch=br,
        doc_code=data.doc_code.strip().upper(),
        _year=as400_year,
        status=data.status,
        n01=data.n01,
        n02=data.n02,
        n03=data.n03,
        n04=data.n04,
        n05=data.n05,
        n06=data.n06,
        n07=data.n07,
        n08=data.n08,
        n09=data.n09,
        n10=data.n10,
        n11=data.n11,
        n12=data.n12,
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
    obj = get_doc_number(db, company, branch, doc_code, year)
    if not obj:
        return None
    for key, value in data.model_dump(exclude_unset=True).items():
        safe_setattr(obj, key, value)
    db.commit()
    db.refresh(obj)
    return obj


def delete_doc_number(
    db: Session, company: str, branch: str, doc_code: str, year: int
) -> bool:
    obj = get_doc_number(db, company, branch, doc_code, year)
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
        safe_setattr(obj, key, value)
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
        safe_setattr(obj, key, value)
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



