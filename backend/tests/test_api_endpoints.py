from fastapi.testclient import TestClient
from sqlalchemy.orm import Session
from app.models import SetupProduct, SetupCode, SetupDocumentNumber, SetupCompanyTax


def test_health_check(client: TestClient):
    """Test health check route returns database connected status"""
    response = client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok"
    assert data["db_connected"] is True


def test_product_crud_endpoints(client: TestClient, db_session: Session):
    """Test full CRUD operations on /products API endpoints"""
    # 1. Read empty list
    response = client.get("/api/v1/products/")
    assert response.status_code == 200
    assert response.json()["total"] == 0

    # 2. Create Product
    product_payload = {
        "company": "99",
        "item_no": "TEST-PROD-99",
        "thai_name_line1": "สินค้าดีเลิศ",
        "thai_name_line2": "บรรทัดสอง",
        "eng_name_line1": "Excellent Item",
        "eng_name_line2": "Line Two",
        "unit_name_th1": "กล่อง",
        "unit_name_th2": "ชิ้น",
        "unit_name_th3": "มิล",
        "unit_name_en1": "Box",
        "unit_name_en2": "Pcs",
        "unit_name_en3": "Ml",
        "conv_qty1": 12.5,
        "conv_qty2": 1.0,
        "std_cost1": 120.0,
        "std_cost2": 10.0,
        "std_cost3": 0.0,
        "avg_cost1": 115.0,
        "avg_cost2": 9.5,
        "avg_cost3": 0.0,
        "price1": 200.0,
        "price2": 18.0,
        "price3": 0.0,
        "crit_stock1": 10,
        "crit_stock2": 0,
        "crit_stock3": 0,
        "def_whs": "W02",
        "pct_commission": 2.5,
        "discount_code": "D01",
        "bom_level": 1,
        "cal_depreciation": "N",
        "depreciation_years": 0,
        "item_class": "IC",
        "sub_item_class": "SI",
        "item_series": "SER",
        "acc_code": "A100",
        "lot_process": "N",
        "lot_calculation_method": "1",
        "update_stock": "Y",
        "status": "A"
    }
    
    response = client.post("/api/v1/products/", json=product_payload)
    assert response.status_code == 201
    created_data = response.json()
    assert created_data["item_no"] == "TEST-PROD-99"
    assert created_data["thai_name_line1"] == "สินค้าดีเลิศ"

    # 3. Read specific product
    response = client.get("/api/v1/products/99/TEST-PROD-99")
    assert response.status_code == 200
    assert response.json()["thai_name_line1"] == "สินค้าดีเลิศ"

    # 4. Update Product
    update_payload = {
        "thai_name_line1": "สินค้าดีเลิศ (ปรับปรุง)",
        "price1": 210.00
    }
    response = client.put("/api/v1/products/99/TEST-PROD-99", json=update_payload)
    assert response.status_code == 200
    updated_data = response.json()
    assert updated_data["thai_name_line1"] == "สินค้าดีเลิศ (ปรับปรุง)"
    assert updated_data["price1"] == 210.00

    # 5. Delete Product
    response = client.delete("/api/v1/products/99/TEST-PROD-99")
    assert response.status_code == 204

    # 6. Verify Deleted
    response = client.get("/api/v1/products/99/TEST-PROD-99")
    assert response.status_code == 404


def test_company_tax_crud_endpoints(client: TestClient, db_session: Session):
    """Test full CRUD operations on /company-tax API endpoints"""
    # 1. Read empty list
    response = client.get("/api/v1/company-tax/")
    assert response.status_code == 200
    assert response.json()["total"] == 0

    # 2. Create Company Tax Registry
    payload = {
        "company": "99",
        "branch": "9900",
        "company_name_th": "บริษัท แอดวานซ์ ออโต้ เทรดดิ้ง จำกัด",
        "company_name_en": "Advance Auto Trading Co., Ltd.",
        "tax_addr1": "เลขที่ 99/9 หมู่ 1 ถนนเฉลิมพระเกียรติ ร.9",
        "tax_addr2": "ตำบลรัษฎา อำเภอเมืองภูเก็ต จังหวัดภูเก็ต 83000",
        "tax_id": "0105560123456",
        "status": "A"
    }
    response = client.post("/api/v1/company-tax/", json=payload)
    assert response.status_code == 201
    created_data = response.json()
    assert created_data["company"] == "99"
    assert created_data["branch"] == "9900"
    assert created_data["company_name_th"] == "บริษัท แอดวานซ์ ออโต้ เทรดดิ้ง จำกัด"

    # 3. Read specific registry
    response = client.get("/api/v1/company-tax/99/9900")
    assert response.status_code == 200
    assert response.json()["company_name_th"] == "บริษัท แอดวานซ์ ออโต้ เทรดดิ้ง จำกัด"

    # 4. Update Registry
    update_payload = {
        "company_name_th": "บริษัท แอดวานซ์ ออโต้ เทรดดิ้ง จำกัด (มหาชน)",
        "tax_id": "0105560999999"
    }
    response = client.put("/api/v1/company-tax/99/9900", json=update_payload)
    assert response.status_code == 200
    updated_data = response.json()
    assert updated_data["company_name_th"] == "บริษัท แอดวานซ์ ออโต้ เทรดดิ้ง จำกัด (มหาชน)"
    assert updated_data["tax_id"] == "0105560999999"

    # 5. Delete Registry
    response = client.delete("/api/v1/company-tax/99/9900")
    assert response.status_code == 204

    # 6. Verify Deleted
    response = client.get("/api/v1/company-tax/99/9900")
    assert response.status_code == 404


def test_sales_targets_crud_endpoints(client: TestClient, db_session: Session):
    """Test full CRUD operations on /setup1/sales-targets API endpoints"""
    response = client.get("/api/v1/setup1/sales-targets")
    assert response.status_code == 200
    initial_total = response.json()["total"]

    # Create
    payload = {
        "company": "99",
        "branch": "01",
        "year": 2568,
        "product_type": "MOTO-X",
        "description": "รถจักรยานยนต์ทดสอบ",
        "qty01": 10,
        "qty02": 20,
        "amt01": 100000.0,
        "amt02": 200000.0,
        "status": "A"
    }
    response = client.post("/api/v1/setup1/sales-targets", json=payload)
    assert response.status_code == 201
    created_data = response.json()
    assert created_data["company"] == "99"
    assert created_data["branch"] == "01"
    assert created_data["year"] == 2568
    assert created_data["product_type"] == "MOTO-X"

    # List verify
    response = client.get("/api/v1/setup1/sales-targets")
    assert response.status_code == 200
    assert response.json()["total"] == initial_total + 1

    # Update
    update_payload = {
        "description": "รถจักรยานยนต์ทดสอบ ปรับปรุง",
        "qty01": 12
    }
    response = client.put("/api/v1/setup1/sales-targets/99/01/2568/MOTO-X", json=update_payload)
    assert response.status_code == 200
    updated_data = response.json()
    assert updated_data["description"] == "รถจักรยานยนต์ทดสอบ ปรับปรุง"
    assert updated_data["qty01"] == 12

    # Delete
    response = client.delete("/api/v1/setup1/sales-targets/99/01/2568/MOTO-X")
    assert response.status_code == 204

    # List verify delete
    response = client.get("/api/v1/setup1/sales-targets")
    assert response.status_code == 200
    assert response.json()["total"] == initial_total


