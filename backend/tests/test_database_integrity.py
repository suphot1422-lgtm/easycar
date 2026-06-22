from datetime import datetime
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
import pytest

from app.models import (
    SetupCode,
    MainCodeCategory,
    SetupProduct,
    SetupVendor,
    SetupCustomer,
    SetupRedPlate,
    SetupDocumentNumber,
    SetupCompanyTax,
    SetupSalesTarget
)


def test_create_and_query_setup_code(db_session: Session):
    """Test standard SetupCode insertion and retrieval"""
    code = SetupCode(
        main_code="BN",
        sub_code="01",
        thai_name="สาขาสำนักงานใหญ่",
        eng_name="Head Office Branch",
        abbreviation="HQ",
        status="A",
        created_by="TEST"
    )
    db_session.add(code)
    db_session.commit()

    # Query back
    queried = db_session.query(SetupCode).filter_by(main_code="BN", sub_code="01").first()
    assert queried is not None
    assert queried.thai_name == "สาขาสำนักงานใหญ่"
    assert queried.eng_name == "Head Office Branch"
    assert queried.abbreviation == "HQ"
    assert queried.status == "A"


def test_setup_code_uniqueness(db_session: Session):
    """Test that primary key main_code + sub_code constraint is enforced"""
    code1 = SetupCode(
        main_code="BN",
        sub_code="01",
        thai_name="สาขาสำนักงานใหญ่",
        status="A"
    )
    db_session.add(code1)
    db_session.commit()

    code2 = SetupCode(
        main_code="BN",
        sub_code="01",
        thai_name="สาขาสำนักงานย่อย",
        status="A"
    )
    db_session.add(code2)
    with pytest.raises(IntegrityError):
        db_session.commit()


def test_create_setup_product(db_session: Session):
    """Test product creation with various field mappings"""
    product = SetupProduct(
        company="99",
        item_no="PROD-001",
        thai_name_line1="สินค้าทดสอบชนิดดี",
        eng_name_line1="Premium Test Item",
        unit_name_th1="กล่อง",
        unit_name_en1="Box",
        conv_qty1=10.0,
        std_cost1=150.00,
        price1=250.00,
        crit_stock1=5,
        def_whs="W01",
        lot_process="N",
        update_stock="Y",
        status="A",
        created_by="TEST"
    )
    db_session.add(product)
    db_session.commit()

    # Query
    db_prod = db_session.query(SetupProduct).filter_by(company="99", item_no="PROD-001").first()
    assert db_prod is not None
    assert db_prod.thai_name_line1 == "สินค้าทดสอบชนิดดี"
    assert db_prod.std_cost1 == 150.00
    assert db_prod.price1 == 250.00
    assert db_prod.def_whs == "W01"
    assert db_prod.lot_process == "N"
    assert db_prod.update_stock == "Y"


def test_create_setup_customer_and_vendor(db_session: Session):
    """Test customer and vendor master registration"""
    customer = SetupCustomer(
        company="99",
        branch="00000",
        cust_no="CUST01",
        cust_name_th="บริษัท ทดสอบ จำกัด",
        cust_name_en="Test Company Ltd.",
        tax_id="0105560000000",
        head_office="Y",
        branch_no="00000",
        status="A",
        created_by="TEST"
    )
    vendor = SetupVendor(
        company="99",
        branch="00000",
        vend_no="VEND01",
        vend_name_th="บริษัท จัดส่ง จำกัด",
        vend_name_en="Supplier Express Ltd.",
        tax_id="0105560000001",
        head_office="Y",
        branch_no="00000",
        status="A",
        created_by="TEST"
    )
    db_session.add(customer)
    db_session.add(vendor)
    db_session.commit()

    db_cust = db_session.query(SetupCustomer).filter_by(company="99", cust_no="CUST01").first()
    db_vend = db_session.query(SetupVendor).filter_by(company="99", vend_no="VEND01").first()
    
    assert db_cust is not None
    assert db_cust.cust_name_th == "บริษัท ทดสอบ จำกัด"
    assert db_cust.tax_id == "0105560000000"

    assert db_vend is not None
    assert db_vend.vend_name_th == "บริษัท จัดส่ง จำกัด"
    assert db_vend.tax_id == "0105560000001"


def test_create_setup_document_numbers(db_session: Session):
    """Test setup document number running config"""
    doc_num = SetupDocumentNumber(
        company="99",
        branch="00000",
        doc_code="IV",
        year=2026,
        status="A",
        n01=10,
        n02=20,
        n03=30,
        n04=40,
        n05=50,
        n06=60,
        n07=70,
        n08=80,
        n09=90,
        n10=100,
        n11=110,
        n12=120,
        created_by="TEST"
    )
    db_session.add(doc_num)
    db_session.commit()

    db_doc = db_session.query(SetupDocumentNumber).filter_by(company="99", doc_code="IV", year=2026).first()
    assert db_doc is not None
    assert db_doc.n01 == 10
    assert db_doc.n06 == 60
    assert db_doc.n12 == 120


def test_create_and_query_company_tax(db_session: Session):
    """Test standard SetupCompanyTax creation and retrieval"""
    comp_tax = SetupCompanyTax(
        company="99",
        branch="9900",
        company_name_th="บริษัท ทดสอบ จำกัด",
        company_name_en="Test Company Ltd.",
        tax_addr1="123 ถนนวิเศษ",
        tax_addr2="ตำบลรัษฎา ภูเก็ต",
        tax_id="0105560123456",
        status="A",
        created_by="TEST"
    )
    db_session.add(comp_tax)
    db_session.commit()

    db_res = db_session.query(SetupCompanyTax).filter_by(company="99", branch="9900").first()
    assert db_res is not None
    assert db_res.company_name_th == "บริษัท ทดสอบ จำกัด"
    assert db_res.tax_id == "0105560123456"
    assert db_res.status == "A"


def test_create_and_query_sales_target(db_session: Session):
    """Test standard SetupSalesTarget mapping and CRUD operations"""
    target = SetupSalesTarget(
        company="99",
        branch="01",
        year=2568,
        product_type="MOTO-X",
        description="รถจักรยานยนต์ทดสอบ",
        qty01=10,
        qty02=15,
        amt01=500000.0,
        amt02=750000.0,
        status="A",
        created_by="TEST"
    )
    db_session.add(target)
    db_session.commit()

    db_res = db_session.query(SetupSalesTarget).filter_by(company="99", branch="01", year=2568, product_type="MOTO-X").first()
    assert db_res is not None
    assert db_res.description == "รถจักรยานยนต์ทดสอบ"
    assert db_res.qty01 == 10
    assert db_res.qty02 == 15
    assert db_res.amt01 == 500000.0
    assert db_res.amt02 == 750000.0
    assert db_res.status == "A"

