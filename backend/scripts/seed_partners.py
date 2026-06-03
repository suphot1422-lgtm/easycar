import sys
import os
from datetime import datetime

# Add parent to path
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

from sqlalchemy.orm import Session
from app.database import engine, Base
from app.models import SetupVendor, SetupCustomer

def seed():
    # Make sure tables are created in PostgreSQL
    print("Ensuring tables setup_vendors and setup_customers are created...")
    Base.metadata.create_all(bind=engine)
    
    vendors = [
        {
            "company": "99",
            "branch": "9900",
            "vend_no": "VM-001",
            "vend_name_th": "บริษัท ตรีเพชรอีซูซุเซลส์ จำกัด",
            "vend_name_en": "Tri Petch Isuzu Sales Co., Ltd.",
            "addr1_line1": "1088 ถนนวิภาวดีรังสิต",
            "addr1_line2": "แขวงจตุจักร เขตจตุจักร กรุงเทพมหานคร",
            "zip_code1": "10900",
            "tel_no1": "02-966-2111",
            "addr2_line1": "1088 ถนนวิภาวดีรังสิต",
            "addr2_line2": "แขวงจตุจักร เขตจตุจักร กรุงเทพมหานคร",
            "zip_code2": "10900",
            "tel_no2": "02-966-2111",
            "vend_type": "001",
            "contact_person1": "คุณวิชัย",
            "tax_id": "0105517006854",
            "withholding_tax_type": "2", # ภงด 53
            "type_income": "01",
            "pct_tax": 3.0,
            "bank_code": "BBL",
            "bank_acc_no": "101-3-45678-9",
            "head_office": "Y",
            "branch_no": "00000",
            "acc_code": "211100",
            "start_date": datetime(2025, 1, 1),
            "status": "A",
            "created_by": "SEED"
        },
        {
            "company": "99",
            "branch": "9900",
            "vend_no": "VM-002",
            "vend_name_th": "บริษัท 3เอ็ม ประเทศไทย จำกัด",
            "vend_name_en": "3M Thailand Co., Ltd.",
            "addr1_line1": "159 ถนนอโศกมนตรี ชั้น 12 อาคารเสริมมิตรทาวเวอร์",
            "addr1_line2": "แขวงคลองเตยเหนือ เขตวัฒนา กรุงเทพมหานคร",
            "zip_code1": "10110",
            "tel_no1": "02-260-8577",
            "vend_type": "002",
            "contact_person1": "คุณสมคิด",
            "tax_id": "0105510001091",
            "withholding_tax_type": "2", # ภงด 53
            "type_income": "02",
            "pct_tax": 3.0,
            "bank_code": "KBANK",
            "bank_acc_no": "001-2-99887-7",
            "head_office": "Y",
            "branch_no": "00000",
            "acc_code": "211200",
            "start_date": datetime(2025, 1, 1),
            "status": "A",
            "created_by": "SEED"
        }
    ]

    customers = [
        {
            "company": "99",
            "branch": "9901",
            "cust_no": "CM-001",
            "cust_name_th": "บริษัท อันดามัน คาร์เร้นท์ จำกัด",
            "cust_name_en": "Andaman Car Rent Co., Ltd.",
            # Address 1 (Tax)
            "addr1_th_line1": "45/12 ถนนเทพกระษัตรี ตำบลเกาะแก้ว",
            "addr1_th_line2": "อำเภอเมือง ภูเก็ต",
            "addr1_en_line1": "45/12 Thepkrasattri Rd, Koh Kaew",
            "addr1_en_line2": "Mueang, Phuket",
            "zip_code1": "83000",
            "tel_no1": "076-239-444",
            # Address 2 (Delivery)
            "addr2_th_line1": "45/12 ถนนเทพกระษัตรี ตำบลเกาะแก้ว",
            "addr2_th_line2": "อำเภอเมือง ภูเก็ต",
            "zip_code2": "83000",
            "tel_no2": "076-239-444",
            "cust_type": "101",
            "salesman_code": "SL-005",
            "contact_person": "คุณพรทิพย์",
            "currency_type": "THB",
            "tax_id": "0835560001234",
            "head_office": "Y",
            "branch_no": "00000",
            "acc_code": "113100",
            "start_date": datetime(2025, 1, 1),
            "status": "A",
            "created_by": "SEED"
        },
        {
            "company": "99",
            "branch": "9902",
            "cust_no": "CM-002",
            "cust_name_th": "บริษัท วีไอพี โลจิสติกส์ แอนด์ ทรานสปอร์ต จำกัด",
            "cust_name_en": "VIP Logistics & Transport Co., Ltd.",
            # Address 1 (Tax)
            "addr1_th_line1": "99 ถนนอนุภาษภูเก็ตการ ตำบลตลาดใหญ่",
            "addr1_th_line2": "อำเภอเมือง ภูเก็ต",
            "addr1_en_line1": "99 Anuphasphuketkarn Rd, Talad Yai",
            "addr1_en_line2": "Mueang, Phuket",
            "zip_code1": "83000",
            "tel_no1": "076-355-667",
            "cust_type": "102",
            "salesman_code": "SL-008",
            "contact_person": "คุณมานพ",
            "currency_type": "THB",
            "tax_id": "0835562009876",
            "head_office": "N",
            "branch_no": "00002",
            "acc_code": "113100",
            "start_date": datetime(2025, 1, 1),
            "status": "A",
            "created_by": "SEED"
        }
    ]

    with Session(engine) as db:
        # Clear existing
        print("Clearing existing setup_vendors and setup_customers records...")
        db.query(SetupVendor).delete()
        db.query(SetupCustomer).delete()
        db.commit()

        # Seed Vendors
        print("Seeding vendors...")
        for v in vendors:
            db.add(SetupVendor(**v))
        
        # Seed Customers
        print("Seeding customers...")
        for c in customers:
            db.add(SetupCustomer(**c))
            
        db.commit()
        print(f"SUCCESS: Seeded {len(vendors)} vendors and {len(customers)} customers successfully!")

if __name__ == "__main__":
    seed()
