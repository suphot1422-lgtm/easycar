"""
FastAPI router for Setup1 sub-modules:
SSM160 (Sales Targets), SSM170 (Opening Inventory), SSM180 (Frame Numbers),
SSM200/210 (AR Outstanding/Payment), SSM220/230 (AP Outstanding/Payment),
SSM250 (Input Tax Outstanding)
"""
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.schemas.setup1 import (
    SetupSalesTargetCreate, SetupSalesTargetUpdate, SetupSalesTargetResponse, SetupSalesTargetListResponse,
    SetupCustomerSalesTargetCreate, SetupCustomerSalesTargetUpdate, SetupCustomerSalesTargetResponse, SetupCustomerSalesTargetListResponse,
    SetupOpeningInventoryCreate, SetupOpeningInventoryUpdate, SetupOpeningInventoryResponse, SetupOpeningInventoryListResponse,
    SetupFrameNumberCreate, SetupFrameNumberUpdate, SetupFrameNumberResponse, SetupFrameNumberListResponse,
    SetupArOutstandingCreate, SetupArOutstandingUpdate, SetupArOutstandingResponse, SetupArOutstandingListResponse,
    SetupArPaymentCreate, SetupArPaymentUpdate, SetupArPaymentResponse, SetupArPaymentListResponse,
    SetupApOutstandingCreate, SetupApOutstandingUpdate,
    SetupApPaymentCreate, SetupApPaymentUpdate,
    SetupInputTaxOutstandingCreate, SetupInputTaxOutstandingUpdate, SetupInputTaxOutstandingResponse, SetupInputTaxOutstandingListResponse,
    SetupReservationSearchResponse, SetupReservationSearchListResponse,
    ApOutstandingResponse, ApOutstandingListResponse, ApPaymentCreateRequest, ApPaymentResponse,
    SetupLookupListResponse,
)
from app.services.setup1 import (
    get_all_sales_targets, get_sales_target, create_sales_target, update_sales_target, delete_sales_target,
    get_all_customer_sales_targets, get_customer_sales_target, create_customer_sales_target, update_customer_sales_target, delete_customer_sales_target,
    get_all_opening_inventory, get_opening_inventory, create_opening_inventory, update_opening_inventory, delete_opening_inventory,
    get_all_frame_numbers, get_frame_number, create_frame_number, update_frame_number, delete_frame_number,
    get_all_ar_outstanding, get_ar_outstanding, create_ar_outstanding, update_ar_outstanding, delete_ar_outstanding,
    get_ar_outstanding_summary,
    get_all_ar_payments, get_ar_payment, create_ar_payment, update_ar_payment, delete_ar_payment,
    get_all_input_tax_outstanding, get_input_tax_outstanding, create_input_tax_outstanding, update_input_tax_outstanding, delete_input_tax_outstanding,
    get_all_reserved_chassis, withdraw_chassis_reservation,
    get_ap_outstanding_list, create_ap_payment,
    get_ap_outstanding, create_ap_outstanding, update_ap_outstanding, delete_ap_outstanding,
    lookup_products, lookup_customers, lookup_vendors,
    lookup_companies, lookup_warehouses, lookup_banks, lookup_colors, lookup_chassis,
)

router = APIRouter(prefix="/setup1", tags=["Setup1"])


# ── Fast Autocomplete Lookups (BIKPM1, BIKCM1, BIKCDE, BIKSTY) ────────────────

@router.get("/lookup/companies", response_model=SetupLookupListResponse, summary="ค้นหารหัสและชื่อบริษัท (BIKCDE CM)")
def search_companies(
    search: str | None = Query(None, description="ค้นหารหัสหรือชื่อบริษัท"),
    limit: int = Query(50, ge=1, le=100),
    db: Session = Depends(get_db),
):
    items = lookup_companies(db, search=search, limit=limit)
    return {"items": items}


@router.get("/lookup/warehouses", response_model=SetupLookupListResponse, summary="ค้นหารหัสและชื่อคลังสินค้า (BIKCDE WH)")
def search_warehouses(
    search: str | None = Query(None, description="ค้นหารหัสหรือชื่อคลังสินค้า"),
    limit: int = Query(50, ge=1, le=100),
    db: Session = Depends(get_db),
):
    items = lookup_warehouses(db, search=search, limit=limit)
    return {"items": items}


@router.get("/lookup/banks", response_model=SetupLookupListResponse, summary="ค้นหารหัสและชื่อธนาคาร (BIKCDE BK)")
def search_banks(
    search: str | None = Query(None, description="ค้นหารหัสหรือชื่อธนาคาร"),
    limit: int = Query(50, ge=1, le=100),
    db: Session = Depends(get_db),
):
    items = lookup_banks(db, search=search, limit=limit)
    return {"items": items}



@router.get("/lookup/products", response_model=SetupLookupListResponse, summary="ค้นหารหัสและชื่อสินค้า (BIKPM1)")
def search_products(
    search: str | None = Query(None, description="ค้นหารหัสหรือชื่อสินค้า"),
    limit: int = Query(30, ge=1, le=100),
    db: Session = Depends(get_db),
):
    items = lookup_products(db, search=search, limit=limit)
    return {"items": items}


@router.get("/lookup/colors", response_model=SetupLookupListResponse, summary="ค้นหารหัสและชื่อสี (BIKCDE IC)")
def search_colors(
    search: str | None = Query(None, description="ค้นหารหัสหรือชื่อสี"),
    limit: int = Query(50, ge=1, le=100),
    db: Session = Depends(get_db),
):
    items = lookup_colors(db, search=search, limit=limit)
    return {"items": items}


@router.get("/lookup/chassis", response_model=SetupLookupListResponse, summary="ค้นหาหมายเลขตัวถัง (BIKSTY SERSTY)")
def search_chassis(
    search: str | None = Query(None, description="ค้นหาหมายเลขตัวถัง"),
    limit: int = Query(50, ge=1, le=100),
    db: Session = Depends(get_db),
):
    items = lookup_chassis(db, search=search, limit=limit)
    return {"items": items}


@router.get("/lookup/customers", response_model=SetupLookupListResponse, summary="ค้นหารหัสและชื่อลูกค้า (BIKCM1)")
def search_customers(
    search: str | None = Query(None, description="ค้นหารหัสหรือชื่อลูกค้า"),
    limit: int = Query(30, ge=1, le=100),
    db: Session = Depends(get_db),
):
    items = lookup_customers(db, search=search, limit=limit)
    return {"items": items}


@router.get("/lookup/vendors", response_model=SetupLookupListResponse, summary="ค้นหารหัสและชื่อเจ้าหนี้ (BIKVM1)")
def search_vendors(
    search: str | None = Query(None, description="ค้นหารหัสหรือชื่อเจ้าหนี้"),
    limit: int = Query(30, ge=1, le=100),
    db: Session = Depends(get_db),
):
    items = lookup_vendors(db, search=search, limit=limit)
    return {"items": items}



# ── SSM160: Sales Targets ────────────────────────────────────────────────────

@router.get("/sales-targets", response_model=SetupSalesTargetListResponse, summary="SSM160 — รายการเป้าหมายขาย")
def list_sales_targets(
    company: str | None = Query(None),
    branch: str | None = Query(None),
    year: int | None = Query(None),
    search: str | None = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=500),
    db: Session = Depends(get_db),
):
    total, items = get_all_sales_targets(db, company=company, branch=branch, year=year, search=search, page=page, page_size=page_size)
    return {"total": total, "page": page, "page_size": page_size, "items": items}


@router.post("/sales-targets", response_model=SetupSalesTargetResponse, status_code=status.HTTP_201_CREATED, summary="เพิ่มเป้าหมายขาย")
def add_sales_target(data: SetupSalesTargetCreate, db: Session = Depends(get_db)):
    existing = get_sales_target(db, data.company, data.branch, data.year, data.product_type)
    if existing:
        raise HTTPException(status_code=409, detail="Sales target already exists for this company/branch/year/product_type")
    return create_sales_target(db, data)


@router.put("/sales-targets/{company}/{branch}/{year}/{product_type}", response_model=SetupSalesTargetResponse, summary="แก้ไขเป้าหมายขาย")
def edit_sales_target(company: str, branch: str, year: int, product_type: str, data: SetupSalesTargetUpdate, db: Session = Depends(get_db)):
    obj = update_sales_target(db, company, branch, year, product_type, data)
    if not obj:
        raise HTTPException(status_code=404, detail="Sales target not found")
    return obj


@router.delete("/sales-targets/{company}/{branch}/{year}/{product_type}", status_code=status.HTTP_204_NO_CONTENT, summary="ลบเป้าหมายขาย")
def remove_sales_target(company: str, branch: str, year: int, product_type: str, db: Session = Depends(get_db)):
    if not delete_sales_target(db, company, branch, year, product_type):
        raise HTTPException(status_code=404, detail="Sales target not found")


# ── SSM160: Customer Sales Targets ───────────────────────────────────────────

@router.get("/customer-sales-targets", response_model=SetupCustomerSalesTargetListResponse, summary="SSM160 — รายการเป้าหมายขายลูกค้า")
def list_customer_sales_targets(
    company: str | None = Query(None),
    branch: str | None = Query(None),
    year: int | None = Query(None),
    search: str | None = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=500),
    db: Session = Depends(get_db),
):
    total, items = get_all_customer_sales_targets(db, company=company, branch=branch, year=year, search=search, page=page, page_size=page_size)
    return {"total": total, "page": page, "page_size": page_size, "items": items}


@router.post("/customer-sales-targets", response_model=SetupCustomerSalesTargetResponse, status_code=status.HTTP_201_CREATED, summary="เพิ่มเป้าหมายขายลูกค้า")
def add_customer_sales_target(data: SetupCustomerSalesTargetCreate, db: Session = Depends(get_db)):
    existing = get_customer_sales_target(db, data.company, data.branch, data.year, data.product_type, data.customer_no)
    if existing:
        raise HTTPException(status_code=409, detail="Customer sales target already exists for this company/branch/year/product_type/customer_no")
    return create_customer_sales_target(db, data)


@router.put("/customer-sales-targets/{company}/{branch}/{year}/{product_type}/{customer_no}", response_model=SetupCustomerSalesTargetResponse, summary="แก้ไขเป้าหมายขายลูกค้า")
def edit_customer_sales_target(company: str, branch: str, year: int, product_type: str, customer_no: str, data: SetupCustomerSalesTargetUpdate, db: Session = Depends(get_db)):
    obj = update_customer_sales_target(db, company, branch, year, product_type, customer_no, data)
    if not obj:
        raise HTTPException(status_code=404, detail="Customer sales target not found")
    return obj


@router.delete("/customer-sales-targets/{company}/{branch}/{year}/{product_type}/{customer_no}", status_code=status.HTTP_204_NO_CONTENT, summary="ลบเป้าหมายขายลูกค้า")
def remove_customer_sales_target(company: str, branch: str, year: int, product_type: str, customer_no: str, db: Session = Depends(get_db)):
    if not delete_customer_sales_target(db, company, branch, year, product_type, customer_no):
        raise HTTPException(status_code=404, detail="Customer sales target not found")


# ── SSM170: Opening Inventory ────────────────────────────────────────────────

@router.get("/opening-inventory", response_model=SetupOpeningInventoryListResponse, summary="SSM170 — รายการสินค้าคงคลังต้นงวด")
def list_opening_inventory(
    company: str | None = Query(None),
    branch: str | None = Query(None),
    year: int | None = Query(None),
    whs_code: str | None = Query(None),
    search: str | None = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=500),
    db: Session = Depends(get_db),
):
    total, items = get_all_opening_inventory(db, company=company, branch=branch, year=year, whs_code=whs_code, search=search, page=page, page_size=page_size)
    return {"total": total, "page": page, "page_size": page_size, "items": items}


@router.post("/opening-inventory", response_model=SetupOpeningInventoryResponse, status_code=status.HTTP_201_CREATED, summary="เพิ่มสินค้าคงคลังต้นงวด")
def add_opening_inventory(data: SetupOpeningInventoryCreate, db: Session = Depends(get_db)):
    existing = get_opening_inventory(db, data.company, data.branch, data.year, data.whs_code, data.item_no)
    if existing:
        raise HTTPException(status_code=409, detail="Opening inventory record already exists")
    return create_opening_inventory(db, data)


@router.put("/opening-inventory/{company}/{branch}/{year}/{whs_code}/{item_no}", response_model=SetupOpeningInventoryResponse, summary="แก้ไขสินค้าคงคลังต้นงวด")
def edit_opening_inventory(company: str, branch: str, year: int, whs_code: str, item_no: str, data: SetupOpeningInventoryUpdate, db: Session = Depends(get_db)):
    obj = update_opening_inventory(db, company, branch, year, whs_code, item_no, data)
    if not obj:
        raise HTTPException(status_code=404, detail="Opening inventory record not found")
    return obj


@router.delete("/opening-inventory/{company}/{branch}/{year}/{whs_code}/{item_no}", status_code=status.HTTP_204_NO_CONTENT, summary="ลบสินค้าคงคลังต้นงวด")
def remove_opening_inventory(company: str, branch: str, year: int, whs_code: str, item_no: str, db: Session = Depends(get_db)):
    if not delete_opening_inventory(db, company, branch, year, whs_code, item_no):
        raise HTTPException(status_code=404, detail="Opening inventory record not found")


# ── SSM180: Frame Numbers ────────────────────────────────────────────────────

@router.get("/frame-numbers", response_model=SetupFrameNumberListResponse, summary="SSM180 — รายการ Frame Number")
def list_frame_numbers(
    company: str | None = Query(None),
    branch: str | None = Query(None),
    allocated: str | None = Query(None),
    sold: str | None = Query(None),
    search: str | None = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=500),
    db: Session = Depends(get_db),
):
    total, items = get_all_frame_numbers(db, company=company, branch=branch, allocated=allocated, sold=sold, search=search, page=page, page_size=page_size)
    return {"total": total, "page": page, "page_size": page_size, "items": items}


@router.post("/frame-numbers", response_model=SetupFrameNumberResponse, status_code=status.HTTP_201_CREATED, summary="เพิ่ม Frame Number")
def add_frame_number(data: SetupFrameNumberCreate, db: Session = Depends(get_db)):
    existing = get_frame_number(db, data.company, data.branch, data.frame_no)
    if existing:
        raise HTTPException(status_code=409, detail=f"Frame number '{data.frame_no}' already exists")
    return create_frame_number(db, data)


@router.put("/frame-numbers/{company}/{branch}/{frame_no}", response_model=SetupFrameNumberResponse, summary="แก้ไข Frame Number")
def edit_frame_number(company: str, branch: str, frame_no: str, data: SetupFrameNumberUpdate, db: Session = Depends(get_db)):
    obj = update_frame_number(db, company, branch, frame_no, data)
    if not obj:
        raise HTTPException(status_code=404, detail="Frame number not found")
    return obj


@router.delete("/frame-numbers/{company}/{branch}/{frame_no}", status_code=status.HTTP_204_NO_CONTENT, summary="ลบ Frame Number")
def remove_frame_number(company: str, branch: str, frame_no: str, db: Session = Depends(get_db)):
    if not delete_frame_number(db, company, branch, frame_no):
        raise HTTPException(status_code=404, detail="Frame number not found")


# ── SSM200: AR Outstanding ───────────────────────────────────────────────────

@router.get("/ar-outstanding/summary", summary="SSM200 — สรุปยอดค้างชำระตามประเภทเอกสาร/ลูกค้า (115, 125, 127)")
def ar_outstanding_summary(
    company: str | None = Query(None),
    branch: str | None = Query(None),
    year: int | None = Query(None),
    db: Session = Depends(get_db),
):
    return get_ar_outstanding_summary(db, company=company, branch=branch, year=year)


@router.get("/ar-outstanding", response_model=SetupArOutstandingListResponse, summary="SSM200 — ยอดค้างชำระลูกหนี้ยกมา")
def list_ar_outstanding(
    company: str | None = Query(None),
    branch: str | None = Query(None),
    year: int | None = Query(None),
    doc_type: str | None = Query(None),
    min_balance: float | None = Query(None),
    non_zero_balance: bool = Query(False),
    search: str | None = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=500),
    db: Session = Depends(get_db),
):
    total, items = get_all_ar_outstanding(
        db,
        company=company,
        branch=branch,
        year=year,
        doc_type=doc_type,
        min_balance=min_balance,
        non_zero_balance=non_zero_balance,
        search=search,
        page=page,
        page_size=page_size,
    )
    return {"total": total, "page": page, "page_size": page_size, "items": items}


@router.post("/ar-outstanding", response_model=SetupArOutstandingResponse, status_code=status.HTTP_201_CREATED, summary="เพิ่มยอดค้างชำระลูกหนี้")
def add_ar_outstanding(data: SetupArOutstandingCreate, db: Session = Depends(get_db)):
    existing = get_ar_outstanding(db, data.company, data.branch, data.cust_no, data.doc_no)
    if existing:
        raise HTTPException(status_code=409, detail="AR outstanding record already exists")
    return create_ar_outstanding(db, data)


@router.put("/ar-outstanding/{company}/{branch}/{cust_no}/{doc_no}", response_model=SetupArOutstandingResponse, summary="แก้ไขยอดค้างชำระลูกหนี้")
def edit_ar_outstanding(company: str, branch: str, cust_no: str, doc_no: str, data: SetupArOutstandingUpdate, db: Session = Depends(get_db)):
    obj = update_ar_outstanding(db, company, branch, cust_no, doc_no, data)
    if not obj:
        raise HTTPException(status_code=404, detail="AR outstanding record not found")
    return obj


@router.delete("/ar-outstanding/{company}/{branch}/{cust_no}/{doc_no}", status_code=status.HTTP_204_NO_CONTENT, summary="ลบยอดค้างชำระลูกหนี้")
def remove_ar_outstanding(company: str, branch: str, cust_no: str, doc_no: str, db: Session = Depends(get_db)):
    if not delete_ar_outstanding(db, company, branch, cust_no, doc_no):
        raise HTTPException(status_code=404, detail="AR outstanding record not found")


# ── SSM210: AR Payments ──────────────────────────────────────────────────────

@router.get("/ar-payments", response_model=SetupArPaymentListResponse, summary="SSM210 — การชำระลูกหนี้")
def list_ar_payments(
    company: str | None = Query(None),
    branch: str | None = Query(None),
    cust_no: str | None = Query(None),
    search: str | None = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=500),
    db: Session = Depends(get_db),
):
    total, items = get_all_ar_payments(db, company=company, branch=branch, cust_no=cust_no, search=search, page=page, page_size=page_size)
    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "items": [SetupArPaymentResponse.from_model(x) for x in items]
    }


@router.post("/ar-payments", response_model=SetupArPaymentResponse, status_code=status.HTTP_201_CREATED, summary="บันทึกการชำระลูกหนี้")
def add_ar_payment(data: SetupArPaymentCreate, db: Session = Depends(get_db)):
    obj = create_ar_payment(db, data)
    return SetupArPaymentResponse.from_model(obj)


@router.put("/ar-payments/{id}", response_model=SetupArPaymentResponse, summary="แก้ไขการชำระลูกหนี้")
def edit_ar_payment(id: int, data: SetupArPaymentUpdate, db: Session = Depends(get_db)):
    obj = update_ar_payment(db, id, data)
    if not obj:
        raise HTTPException(status_code=404, detail="AR payment not found")
    return obj


@router.delete("/ar-payments/{id}", status_code=status.HTTP_204_NO_CONTENT, summary="ลบการชำระลูกหนี้")
def remove_ar_payment(id: int, db: Session = Depends(get_db)):
    if not delete_ar_payment(db, id):
        raise HTTPException(status_code=404, detail="AR payment not found")


# ── SSM220/SSM230: AP Outstanding (BIKYM1) + AP Payment ──────────────────────

@router.get("/ap-outstanding", response_model=ApOutstandingListResponse,
            summary="SSM220/230 — ยอดค้างชำระเจ้าหนี้ (BIKYM1)")
def list_ap_outstanding(
    company: str = Query(...),
    branch: str = Query(...),
    vend_no: str | None = Query(None),
    doc_type: str | None = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=500),
    db: Session = Depends(get_db),
):
    """SFLDSP equivalent for SSM230 SCRN02 — AP invoices with outstanding balance."""
    total, items = get_ap_outstanding_list(
        db, company=company, branch=branch, vend_no=vend_no, doc_type=doc_type, page=page, page_size=page_size
    )
    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "items": [
            {
                "company":    r.company,
                "branch":     r.branch,
                "year_as400": r.year_as400,
                "vend_no":    r.vend_no.strip() if r.vend_no else "",
                "doc_type":   r.doc_type.strip() if r.doc_type else "",
                "doc_no":     r.doc_no.strip() if r.doc_no else "",
                "seq":        r.seq,
                "status":     r.status,
                "proc_flag":  r.proc_flag,
                "dep_code":   r.dep_code,
                "acc_type":   r.acc_type,
                "doc_date_n": r.doc_date_n,
                "due_date_n": r.due_date_n,
                "doc_date":   r.doc_date,
                "due_date":   r.due_date,
                "orig_amt":   float(r.orig_amt or 0),
                "balance":    float(r.balance or 0),
                "po_no":      r.po_no,
                "chassis_no": r.serial_no.strip() if r.serial_no else "",
                "vtp_code":   r.vtp_code.strip() if r.vtp_code else "",
            }
            for r in items
        ],
    }


@router.post("/ap-outstanding", status_code=status.HTTP_201_CREATED, summary="SSM220 — เพิ่มยอดค้างชำระเจ้าหนี้ (BIKYM1)")
def add_ap_outstanding(data: SetupApOutstandingCreate, db: Session = Depends(get_db)):
    existing = get_ap_outstanding(db, data.company, data.branch, data.vend_no, data.doc_no)
    if existing:
        raise HTTPException(status_code=409, detail="มีข้อมูลยอดค้างชำระเจ้าหนี้สำหรับเอกสารนี้อยู่แล้ว")
    return create_ap_outstanding(db, data)


@router.put("/ap-outstanding/{company}/{branch}/{vend_no}/{doc_no}", summary="SSM220 — แก้ไขยอดค้างชำระเจ้าหนี้ (BIKYM1)")
def edit_ap_outstanding(company: str, branch: str, vend_no: str, doc_no: str, data: SetupApOutstandingUpdate, db: Session = Depends(get_db)):
    obj = update_ap_outstanding(db, company, branch, vend_no, doc_no, data)
    if not obj:
        raise HTTPException(status_code=404, detail="ไม่พบข้อมูลยอดค้างชำระเจ้าหนี้")
    return obj


@router.delete("/ap-outstanding/{company}/{branch}/{vend_no}/{doc_no}", status_code=status.HTTP_204_NO_CONTENT, summary="SSM220 — ลบยอดค้างชำระเจ้าหนี้ (BIKYM1)")
def remove_ap_outstanding(company: str, branch: str, vend_no: str, doc_no: str, db: Session = Depends(get_db)):
    if not delete_ap_outstanding(db, company, branch, vend_no, doc_no):
        raise HTTPException(status_code=404, detail="ไม่พบข้อมูลยอดค้างชำระเจ้าหนี้")


@router.post("/ap-payments", response_model=ApPaymentResponse, status_code=status.HTTP_201_CREATED,
             summary="SSM230 — บันทึกจ่ายชำระเจ้าหนี้ (BIKYM2+BIKST2+BIKYM1+BIKYM3)")
def save_ap_payment_entry(
    data: ApPaymentCreateRequest,
    db: Session = Depends(get_db),
):
    """
    SSM230 RTN004 — บันทึกจ่ายชำระเจ้าหนี้ → เขียน 3 ตาราง พร้อมกัน:
    - BIKYM2 (AP Payment Detail)
    - BIKST2 (AP Payment Summary)
    - Update BIKYM1 (AP Outstanding balance)
    - Update BIKYM3 (AP Ledger Balance)
    """
    try:
        result = create_ap_payment(db, data)
        return result
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Internal error: {str(e)}")


# ── SSM250: Input Tax Outstanding ────────────────────────────────────────────

@router.get("/input-tax-outstanding", response_model=SetupInputTaxOutstandingListResponse, summary="SSM250 — ยอดค้างภาษีซื้อ")
def list_input_tax_outstanding(
    company: str | None = Query(None),
    branch: str | None = Query(None),
    claimed: str | None = Query(None, description="Y=ใช้สิทธิ์แล้ว, N=ยังไม่ใช้สิทธิ์"),
    search: str | None = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=500),
    db: Session = Depends(get_db),
):
    total, items = get_all_input_tax_outstanding(db, company=company, branch=branch, claimed=claimed, search=search, page=page, page_size=page_size)
    return {"total": total, "page": page, "page_size": page_size, "items": items}


@router.post("/input-tax-outstanding", response_model=SetupInputTaxOutstandingResponse, status_code=status.HTTP_201_CREATED, summary="เพิ่มยอดค้างภาษีซื้อ")
def add_input_tax_outstanding(data: SetupInputTaxOutstandingCreate, db: Session = Depends(get_db)):
    existing = get_input_tax_outstanding(db, data.company, data.branch, data.vend_no, data.doc_no)
    if existing:
        raise HTTPException(status_code=409, detail="Input tax outstanding record already exists")
    return create_input_tax_outstanding(db, data)


@router.put("/input-tax-outstanding/{company}/{branch}/{vend_no}/{doc_no}", response_model=SetupInputTaxOutstandingResponse, summary="แก้ไขยอดค้างภาษีซื้อ")
def edit_input_tax_outstanding(company: str, branch: str, vend_no: str, doc_no: str, data: SetupInputTaxOutstandingUpdate, db: Session = Depends(get_db)):
    obj = update_input_tax_outstanding(db, company, branch, vend_no, doc_no, data)
    if not obj:
        raise HTTPException(status_code=404, detail="Input tax outstanding record not found")
    return obj


@router.delete("/input-tax-outstanding/{company}/{branch}/{vend_no}/{doc_no}", status_code=status.HTTP_204_NO_CONTENT, summary="ลบยอดค้างภาษีซื้อ")
def remove_input_tax_outstanding(company: str, branch: str, vend_no: str, doc_no: str, db: Session = Depends(get_db)):
    if not delete_input_tax_outstanding(db, company, branch, vend_no, doc_no):
        raise HTTPException(status_code=404, detail="Input tax outstanding record not found")


# ── SSM260: Withdraw Reservation Setup ────────────────────────────────────────

@router.get("/ssm260/search", response_model=SetupReservationSearchListResponse, summary="SSM260 — ค้นหารถยนต์ที่จองไว้")
def list_reserved_chassis(
    search: str | None = Query(None),
    db: Session = Depends(get_db),
):
    items = get_all_reserved_chassis(db, search=search)
    # Map to schema fields
    mapped_items = [
        {
            "frame_no": r.frame_no,
            "cust_no": r.cust_no,
            "cust_name_en": r.cust_name,
            "cust_name_th": r.cust_name_th,
            "eng_desc_en": r.model_name,
            "eng_desc_th": r.model_name_th,
            "status": r.status,
            "seq": r.reg_plate,
            "acc": r.acc_code,
        }
        for r in items
    ]
    return {"total": len(mapped_items), "items": mapped_items}


@router.post("/ssm260/withdraw/{frame_no}", response_model=SetupReservationSearchResponse, summary="SSM260 — ถอนการจองรถยนต์")
def withdraw_reservation(
    frame_no: str,
    db: Session = Depends(get_db),
):
    obj = withdraw_chassis_reservation(db, frame_no)
    if not obj:
        raise HTTPException(status_code=404, detail="Chassis record not found")
    return {
        "frame_no": obj.frame_no,
        "cust_no": obj.cust_no,
        "cust_name_en": obj.cust_name,
        "cust_name_th": obj.cust_name_th,
        "eng_desc_en": obj.model_name,
        "eng_desc_th": obj.model_name_th,
        "status": obj.status,
        "seq": obj.reg_plate,
        "acc": obj.acc_code,
    }
