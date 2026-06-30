"""
CRUD service layer for Setup1 sub-modules:
SSM160 (Sales Targets), SSM170 (Opening Inventory), SSM180 (Frame Numbers),
SSM200/210 (AR Outstanding/Payment), SSM220/230 (AP Outstanding/Payment),
SSM250 (Input Tax Outstanding)
"""
from sqlalchemy.orm import Session
from sqlalchemy import select, func, or_
from app.models import (
    SetupSalesTarget, SetupCustomerSalesTarget, SetupOpeningInventory, SetupFrameNumber,
    SetupArOutstanding, SetupArPayment,
    SetupApOutstanding, SetupApPayment,
    SetupInputTaxOutstanding,
)
from app.schemas.setup1 import (
    SetupSalesTargetCreate, SetupSalesTargetUpdate,
    SetupCustomerSalesTargetCreate, SetupCustomerSalesTargetUpdate,
    SetupOpeningInventoryCreate, SetupOpeningInventoryUpdate,
    SetupFrameNumberCreate, SetupFrameNumberUpdate,
    SetupArOutstandingCreate, SetupArOutstandingUpdate,
    SetupArPaymentCreate, SetupArPaymentUpdate,
    SetupApOutstandingCreate, SetupApOutstandingUpdate,
    SetupApPaymentCreate, SetupApPaymentUpdate,
    SetupInputTaxOutstandingCreate, SetupInputTaxOutstandingUpdate,
)


# ── SSM160: Sales Targets ─────────────────────────────────────────────────────

def get_all_sales_targets(
    db: Session,
    company: str | None = None,
    branch: str | None = None,
    year: int | None = None,
    search: str | None = None,
    page: int = 1,
    page_size: int = 50,
) -> tuple[int, list[SetupSalesTarget]]:
    stmt = select(SetupSalesTarget)
    if company:
        stmt = stmt.where(SetupSalesTarget.company == company)
    if branch:
        stmt = stmt.where(SetupSalesTarget.branch == branch)
    # NOTE: BIKBG1 has no year column; year filter skipped
    if search:
        stmt = stmt.where(
            SetupSalesTarget.product_type.ilike(f"%{search}%")
        )
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    stmt = stmt.order_by(SetupSalesTarget.company, SetupSalesTarget.product_type)
    stmt = stmt.offset((page - 1) * page_size).limit(page_size)
    return total, list(db.scalars(stmt).all())


def get_sales_target(db: Session, company: str, branch: str, year: int, product_type: str) -> SetupSalesTarget | None:
    return db.get(SetupSalesTarget, (company, branch, product_type))


def create_sales_target(db: Session, data: SetupSalesTargetCreate, user: str = "SYSTEM") -> SetupSalesTarget:
    obj = SetupSalesTarget(**data.model_dump(), created_by=user)
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


def update_sales_target(
    db: Session, company: str, branch: str, year: int, product_type: str,
    data: SetupSalesTargetUpdate, user: str = "SYSTEM"
) -> SetupSalesTarget | None:
    obj = db.get(SetupSalesTarget, (company, branch, product_type))
    if not obj:
        return None
    for key, value in data.model_dump(exclude_unset=True).items():
        setattr(obj, key, value)
    obj.modified_by = user
    db.commit()
    db.refresh(obj)
    return obj


def delete_sales_target(db: Session, company: str, branch: str, year: int, product_type: str) -> bool:
    obj = db.get(SetupSalesTarget, (company, branch, product_type))
    if not obj:
        return False
    db.delete(obj)
    db.commit()
    return True


# ── SSM160: Customer Sales Targets ───────────────────────────────────────────

def get_all_customer_sales_targets(
    db: Session,
    company: str | None = None,
    branch: str | None = None,
    year: int | None = None,
    search: str | None = None,
    page: int = 1,
    page_size: int = 50,
) -> tuple[int, list[SetupCustomerSalesTarget]]:
    stmt = select(SetupCustomerSalesTarget)
    if company:
        stmt = stmt.where(SetupCustomerSalesTarget.company == company)
    if branch:
        stmt = stmt.where(SetupCustomerSalesTarget.branch == branch)
    # Year filter skipped since BIKBG2 has no year column (virtual 2568)
    if search:
        stmt = stmt.where(
            or_(
                SetupCustomerSalesTarget.product_type.ilike(f"%{search}%"),
                SetupCustomerSalesTarget.customer_no.ilike(f"%{search}%"),
            )
        )
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    stmt = stmt.order_by(SetupCustomerSalesTarget.company, SetupCustomerSalesTarget.product_type, SetupCustomerSalesTarget.customer_no)
    stmt = stmt.offset((page - 1) * page_size).limit(page_size)
    return total, list(db.scalars(stmt).all())


def get_customer_sales_target(db: Session, company: str, branch: str, year: int, product_type: str, customer_no: str) -> SetupCustomerSalesTarget | None:
    return db.get(SetupCustomerSalesTarget, (company, branch, product_type, customer_no))


def create_customer_sales_target(db: Session, data: SetupCustomerSalesTargetCreate, user: str = "SYSTEM") -> SetupCustomerSalesTarget:
    obj = SetupCustomerSalesTarget(**data.model_dump(), created_by=user)
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


def update_customer_sales_target(
    db: Session, company: str, branch: str, year: int, product_type: str, customer_no: str,
    data: SetupCustomerSalesTargetUpdate, user: str = "SYSTEM"
) -> SetupCustomerSalesTarget | None:
    obj = db.get(SetupCustomerSalesTarget, (company, branch, product_type, customer_no))
    if not obj:
        return None
    for key, value in data.model_dump(exclude_unset=True).items():
        setattr(obj, key, value)
    obj.modified_by = user
    db.commit()
    db.refresh(obj)
    return obj


def delete_customer_sales_target(db: Session, company: str, branch: str, year: int, product_type: str, customer_no: str) -> bool:
    obj = db.get(SetupCustomerSalesTarget, (company, branch, product_type, customer_no))
    if not obj:
        return False
    db.delete(obj)
    db.commit()
    return True



# ── SSM170: Opening Inventory ─────────────────────────────────────────────────

def get_all_opening_inventory(
    db: Session,
    company: str | None = None,
    branch: str | None = None,
    year: int | None = None,
    whs_code: str | None = None,
    search: str | None = None,
    page: int = 1,
    page_size: int = 50,
) -> tuple[int, list[SetupOpeningInventory]]:
    stmt = select(SetupOpeningInventory)
    if company:
        stmt = stmt.where(SetupOpeningInventory.company == company)
    if branch:
        stmt = stmt.where(SetupOpeningInventory.branch == branch)
    if year:
        stmt = stmt.where(SetupOpeningInventory.year == year)
    if whs_code:
        stmt = stmt.where(SetupOpeningInventory.whs_code == whs_code)
    if search:
        stmt = stmt.where(
            or_(
                SetupOpeningInventory.item_no.ilike(f"%{search}%"),
                SetupOpeningInventory.item_name.ilike(f"%{search}%"),
            )
        )
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    stmt = stmt.order_by(SetupOpeningInventory.item_no)
    stmt = stmt.offset((page - 1) * page_size).limit(page_size)
    return total, list(db.scalars(stmt).all())


def get_opening_inventory(
    db: Session, company: str, branch: str, year: int, whs_code: str, item_no: str
) -> SetupOpeningInventory | None:
    return db.get(SetupOpeningInventory, (company, branch, year, whs_code, item_no))


def create_opening_inventory(db: Session, data: SetupOpeningInventoryCreate, user: str = "SYSTEM") -> SetupOpeningInventory:
    obj = SetupOpeningInventory(**data.model_dump(), created_by=user)
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


def update_opening_inventory(
    db: Session, company: str, branch: str, year: int, whs_code: str, item_no: str,
    data: SetupOpeningInventoryUpdate, user: str = "SYSTEM"
) -> SetupOpeningInventory | None:
    obj = db.get(SetupOpeningInventory, (company, branch, year, whs_code, item_no))
    if not obj:
        return None
    for key, value in data.model_dump(exclude_unset=True).items():
        setattr(obj, key, value)
    obj.modified_by = user
    db.commit()
    db.refresh(obj)
    return obj


def delete_opening_inventory(
    db: Session, company: str, branch: str, year: int, whs_code: str, item_no: str
) -> bool:
    obj = db.get(SetupOpeningInventory, (company, branch, year, whs_code, item_no))
    if not obj:
        return False
    db.delete(obj)
    db.commit()
    return True


# ── SSM180: Frame Numbers (AS/400 BIKSTY) ──────────────────────────────────────

def get_all_frame_numbers(
    db: Session,
    company: str | None = None,   # synthetic; no column in BIKSTY
    branch: str | None = None,    # synthetic; no column in BIKSTY
    allocated: str | None = None, # synthetic; always 'N'
    sold: str | None = None,      # synthetic; always 'N'
    search: str | None = None,
    page: int = 1,
    page_size: int = 50,
) -> tuple[int, list[SetupFrameNumber]]:
    stmt = select(SetupFrameNumber)
    # company/branch/allocated/sold are synthetic properties — skip filter
    if search:
        stmt = stmt.where(
            or_(
                SetupFrameNumber.frame_no.ilike(f"%{search}%"),
                SetupFrameNumber.model_name.ilike(f"%{search}%"),
                SetupFrameNumber.model_name_th.ilike(f"%{search}%"),
                SetupFrameNumber.cust_no.ilike(f"%{search}%"),
                SetupFrameNumber.cust_name.ilike(f"%{search}%"),
                SetupFrameNumber.cust_name_th.ilike(f"%{search}%"),
                SetupFrameNumber.reg_plate.ilike(f"%{search}%"),
            )
        )
    if db.scalar(select(func.count()).select_from(SetupFrameNumber)) is not None:
        total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    else:
        total = 0
    stmt = stmt.order_by(SetupFrameNumber.frame_no)
    stmt = stmt.offset((page - 1) * page_size).limit(page_size)
    return total, list(db.scalars(stmt).all())


def get_frame_number(db: Session, company: str, branch: str, frame_no: str) -> SetupFrameNumber | None:
    # BIKSTY PK = frame_no only (SERSTY)
    return db.get(SetupFrameNumber, frame_no)


def create_frame_number(db: Session, data: SetupFrameNumberCreate, user: str = "SYSTEM") -> SetupFrameNumber:
    # Only map actual BIKSTY columns; skip synthetic fields
    obj = SetupFrameNumber(
        frame_no=data.frame_no,
        status=data.status,
        model_name=data.model_name,
        model_name_th=data.model_name_th,
        cust_name=data.cust_name,
        cust_name_th=data.cust_name_th,
        cust_no=data.cust_no,
        acc_code=data.acc_code,
        reg_plate=data.reg_plate,
    )
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


def update_frame_number(
    db: Session, company: str, branch: str, frame_no: str,
    data: SetupFrameNumberUpdate, user: str = "SYSTEM"
) -> SetupFrameNumber | None:
    obj = db.get(SetupFrameNumber, frame_no)  # PK = frame_no only
    if not obj:
        return None
    for key, value in data.model_dump(exclude_unset=True).items():
        if hasattr(SetupFrameNumber, key) and not isinstance(
            getattr(SetupFrameNumber, key, None), property
        ):
            setattr(obj, key, value)
    db.commit()
    db.refresh(obj)
    return obj


def delete_frame_number(db: Session, company: str, branch: str, frame_no: str) -> bool:
    obj = db.get(SetupFrameNumber, frame_no)  # PK = frame_no only
    if not obj:
        return False
    db.delete(obj)
    db.commit()
    return True


# ── SSM200: AR Outstanding ────────────────────────────────────────────────────

def get_all_ar_outstanding(
    db: Session,
    company: str | None = None,
    branch: str | None = None,
    search: str | None = None,
    page: int = 1,
    page_size: int = 50,
) -> tuple[int, list[SetupArOutstanding]]:
    stmt = select(SetupArOutstanding)
    if company:
        stmt = stmt.where(SetupArOutstanding.company == company)
    if branch:
        stmt = stmt.where(SetupArOutstanding.branch == branch)
    if search:
        stmt = stmt.where(
            or_(
                # cust_name is a property; filter on actual columns only
                SetupArOutstanding.cust_no.ilike(f"%{search}%"),
                SetupArOutstanding.doc_no.ilike(f"%{search}%"),
            )
        )
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    stmt = stmt.order_by(SetupArOutstanding.cust_no, SetupArOutstanding.doc_no)
    stmt = stmt.offset((page - 1) * page_size).limit(page_size)
    return total, list(db.scalars(stmt).all())


def get_ar_outstanding(db: Session, company: str, branch: str, cust_no: str, doc_no: str) -> SetupArOutstanding | None:
    return db.get(SetupArOutstanding, (company, branch, cust_no, doc_no))


def create_ar_outstanding(db: Session, data: SetupArOutstandingCreate, user: str = "SYSTEM") -> SetupArOutstanding:
    obj = SetupArOutstanding(**data.model_dump(), created_by=user)
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


def update_ar_outstanding(
    db: Session, company: str, branch: str, cust_no: str, doc_no: str,
    data: SetupArOutstandingUpdate, user: str = "SYSTEM"
) -> SetupArOutstanding | None:
    obj = db.get(SetupArOutstanding, (company, branch, cust_no, doc_no))
    if not obj:
        return None
    for key, value in data.model_dump(exclude_unset=True).items():
        setattr(obj, key, value)
    obj.modified_by = user
    db.commit()
    db.refresh(obj)
    return obj


def delete_ar_outstanding(db: Session, company: str, branch: str, cust_no: str, doc_no: str) -> bool:
    obj = db.get(SetupArOutstanding, (company, branch, cust_no, doc_no))
    if not obj:
        return False
    db.delete(obj)
    db.commit()
    return True


# ── SSM210: AR Payment (AS/400 BIKAM2) ──────────────────────────────────────

def get_all_ar_payments(
    db: Session,
    company: str | None = None,
    branch: str | None = None,
    cust_no: str | None = None,
    search: str | None = None,
    page: int = 1,
    page_size: int = 50,
) -> tuple[int, list[SetupArPayment]]:
    stmt = select(SetupArPayment)
    if company:
        stmt = stmt.where(SetupArPayment.company == company)
    if branch:
        stmt = stmt.where(SetupArPayment.branch == branch)
    if cust_no:
        stmt = stmt.where(SetupArPayment.cust_no == cust_no)
    if search:
        stmt = stmt.where(
            or_(
                SetupArPayment.cust_no.ilike(f"%{search}%"),
                SetupArPayment.pay_doc_no_n.ilike(f"%{search}%"),  # receipt doc no
                SetupArPayment.cheque_no.ilike(f"%{search}%"),
            )
        )
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    # id is a property; order by actual PK columns
    stmt = stmt.order_by(
        SetupArPayment.year_as400.desc(),
        SetupArPayment.pay_doc_no_n,
        SetupArPayment.seq,
    )
    stmt = stmt.offset((page - 1) * page_size).limit(page_size)
    return total, list(db.scalars(stmt).all())


def get_ar_payment(db: Session, id: int) -> SetupArPayment | None:
    # BIKAM2 has no integer id; this function kept for API compatibility
    # In practice lookup is by composite PK via direct get
    return None


def create_ar_payment(db: Session, data: SetupArPaymentCreate, user: str = "SYSTEM") -> SetupArPayment:
    rec_date_n = 0
    if data.pay_date:
        rec_date_n = int(data.pay_date.strftime("%y%m%d"))

    # Only map actual BIKAM2 columns
    obj = SetupArPayment(
        company=data.company,
        branch=data.branch,
        year_as400=data.year_as400,
        doc_type=data.doc_type,
        pay_doc_no_n=data.doc_no,
        seq=data.seq,
        cust_no=data.cust_no,
        rec_date_n=rec_date_n,
        pay_method=data.pay_method,
        pay_amt=data.pay_amt,
        adj_amt=data.adj_amt,
        bank_code=data.bank_code,
        cheque_no=data.cheque_no,
        note=data.note,
        orig_doc_type=data.orig_doc_type,
        orig_doc_no_n=data.orig_doc_no_n,
        orig_seq=data.orig_seq,
        status=data.status or "A",
    )
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


def update_ar_payment(
    db: Session, id: int, data: SetupArPaymentUpdate, user: str = "SYSTEM"
) -> SetupArPayment | None:
    # BIKAM2 is AS/400 migrated data; no simple integer id; update not supported
    return None


def delete_ar_payment(db: Session, id: int) -> bool:
    # BIKAM2 is AS/400 migrated data; no simple integer id; delete not supported
    return False


# ── SSM220: AP Outstanding ────────────────────────────────────────────────────

def get_all_ap_outstanding(
    db: Session,
    company: str | None = None,
    branch: str | None = None,
    search: str | None = None,
    page: int = 1,
    page_size: int = 50,
) -> tuple[int, list[SetupApOutstanding]]:
    stmt = select(SetupApOutstanding)
    if company:
        stmt = stmt.where(SetupApOutstanding.company == company)
    if branch:
        stmt = stmt.where(SetupApOutstanding.branch == branch)
    if search:
        stmt = stmt.where(
            # vend_name, doc_no are properties; filter on actual columns
            SetupApOutstanding.vend_no.ilike(f"%{search}%")
        )
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    # doc_no is a property over doc_no_n; order by vend_no and actual numeric doc_no_n
    stmt = stmt.order_by(SetupApOutstanding.vend_no, SetupApOutstanding.doc_no_n)
    stmt = stmt.offset((page - 1) * page_size).limit(page_size)
    return total, list(db.scalars(stmt).all())


def get_ap_outstanding(db: Session, company: str, branch: str, vend_no: str, doc_no: str) -> SetupApOutstanding | None:
    return db.get(SetupApOutstanding, (company, branch, vend_no, doc_no))


def create_ap_outstanding(db: Session, data: SetupApOutstandingCreate, user: str = "SYSTEM") -> SetupApOutstanding:
    obj = SetupApOutstanding(**data.model_dump(), created_by=user)
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


def update_ap_outstanding(
    db: Session, company: str, branch: str, vend_no: str, doc_no: str,
    data: SetupApOutstandingUpdate, user: str = "SYSTEM"
) -> SetupApOutstanding | None:
    obj = db.get(SetupApOutstanding, (company, branch, vend_no, doc_no))
    if not obj:
        return None
    for key, value in data.model_dump(exclude_unset=True).items():
        setattr(obj, key, value)
    obj.modified_by = user
    db.commit()
    db.refresh(obj)
    return obj


def delete_ap_outstanding(db: Session, company: str, branch: str, vend_no: str, doc_no: str) -> bool:
    obj = db.get(SetupApOutstanding, (company, branch, vend_no, doc_no))
    if not obj:
        return False
    db.delete(obj)
    db.commit()
    return True


# ── SSM230: AP Payment ────────────────────────────────────────────────────────

def get_all_ap_payments(
    db: Session,
    company: str | None = None,
    branch: str | None = None,
    vend_no: str | None = None,
    search: str | None = None,
    page: int = 1,
    page_size: int = 50,
) -> tuple[int, list[SetupApPayment]]:
    stmt = select(SetupApPayment)
    if company:
        stmt = stmt.where(SetupApPayment.company == company)
    if branch:
        stmt = stmt.where(SetupApPayment.branch == branch)
    if vend_no:
        stmt = stmt.where(SetupApPayment.vend_no == vend_no)
    if search:
        # doc_no, pay_doc_no are properties; filter on actual columns only
        stmt = stmt.where(SetupApPayment.vend_no.ilike(f"%{search}%"))
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    # id is a property; order by actual columns
    stmt = stmt.order_by(SetupApPayment.year_as400.desc(), SetupApPayment.doc_no_n.desc(), SetupApPayment.seq)
    stmt = stmt.offset((page - 1) * page_size).limit(page_size)
    return total, list(db.scalars(stmt).all())


def get_ap_payment(db: Session, id: int) -> SetupApPayment | None:
    return db.get(SetupApPayment, id)


def create_ap_payment(db: Session, data: SetupApPaymentCreate, user: str = "SYSTEM") -> SetupApPayment:
    obj = SetupApPayment(**data.model_dump(), created_by=user)
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


def update_ap_payment(
    db: Session, id: int, data: SetupApPaymentUpdate, user: str = "SYSTEM"
) -> SetupApPayment | None:
    obj = db.get(SetupApPayment, id)
    if not obj:
        return None
    for key, value in data.model_dump(exclude_unset=True).items():
        setattr(obj, key, value)
    obj.modified_by = user
    db.commit()
    db.refresh(obj)
    return obj


def delete_ap_payment(db: Session, id: int) -> bool:
    obj = db.get(SetupApPayment, id)
    if not obj:
        return False
    db.delete(obj)
    db.commit()
    return True


# ── SSM250: Input Tax Outstanding ─────────────────────────────────────────────

def get_all_input_tax_outstanding(
    db: Session,
    company: str | None = None,
    branch: str | None = None,
    claimed: str | None = None,
    search: str | None = None,
    page: int = 1,
    page_size: int = 50,
) -> tuple[int, list[SetupInputTaxOutstanding]]:
    stmt = select(SetupInputTaxOutstanding)
    if company:
        stmt = stmt.where(SetupInputTaxOutstanding.company == company)
    if branch:
        stmt = stmt.where(SetupInputTaxOutstanding.branch == branch)
    # claimed is a @property (always 'N'), not a DB column; skip filter
    if search:
        stmt = stmt.where(
            or_(
                # vend_name, doc_no are properties; filter on actual columns
                SetupInputTaxOutstanding.vend_no.ilike(f"%{search}%"),
                SetupInputTaxOutstanding.tax_inv_no.ilike(f"%{search}%"),
            )
        )
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    # doc_date, doc_no are properties; order by actual columns doc_date_n, doc_no_n
    stmt = stmt.order_by(SetupInputTaxOutstanding.doc_date_n.desc(), SetupInputTaxOutstanding.doc_no_n)
    stmt = stmt.offset((page - 1) * page_size).limit(page_size)
    return total, list(db.scalars(stmt).all())


def get_input_tax_outstanding(
    db: Session, company: str, branch: str, vend_no: str, doc_no: str
) -> SetupInputTaxOutstanding | None:
    return db.get(SetupInputTaxOutstanding, (company, branch, vend_no, doc_no))


def create_input_tax_outstanding(
    db: Session, data: SetupInputTaxOutstandingCreate, user: str = "SYSTEM"
) -> SetupInputTaxOutstanding:
    obj = SetupInputTaxOutstanding(**data.model_dump(), created_by=user)
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


def update_input_tax_outstanding(
    db: Session, company: str, branch: str, vend_no: str, doc_no: str,
    data: SetupInputTaxOutstandingUpdate, user: str = "SYSTEM"
) -> SetupInputTaxOutstanding | None:
    obj = db.get(SetupInputTaxOutstanding, (company, branch, vend_no, doc_no))
    if not obj:
        return None
    for key, value in data.model_dump(exclude_unset=True).items():
        setattr(obj, key, value)
    obj.modified_by = user
    db.commit()
    db.refresh(obj)
    return obj


def delete_input_tax_outstanding(
    db: Session, company: str, branch: str, vend_no: str, doc_no: str
) -> bool:
    obj = db.get(SetupInputTaxOutstanding, (company, branch, vend_no, doc_no))
    if not obj:
        return False
    db.delete(obj)
    db.commit()
    return True


# ── SSM260: Withdraw Reservation Setup ────────────────────────────────────────

def get_all_reserved_chassis(
    db: Session, search: str | None = None
) -> list[SetupFrameNumber]:
    # Query BIKSTY where CNOSTY (cust_no) is not empty/null
    query = db.query(SetupFrameNumber).filter(
        SetupFrameNumber.cust_no != None,
        SetupFrameNumber.cust_no != ""
    )
    if search:
        query = query.filter(
            or_(
                SetupFrameNumber.frame_no.ilike(f"%{search}%"),
                SetupFrameNumber.cust_no.ilike(f"%{search}%"),
                SetupFrameNumber.cust_name.ilike(f"%{search}%"),
                SetupFrameNumber.cust_name_th.ilike(f"%{search}%")
            )
        )
    return query.order_by(SetupFrameNumber.frame_no).all()


def withdraw_chassis_reservation(
    db: Session, frame_no: str, user: str = "SYSTEM"
) -> SetupFrameNumber | None:
    obj = db.get(SetupFrameNumber, frame_no)
    if not obj:
        return None
    # Release reservation: clear customer fields
    obj.cust_no = ""
    obj.cust_name = ""
    obj.cust_name_th = ""
    db.commit()
    db.refresh(obj)
    return obj

