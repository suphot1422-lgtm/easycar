import sys
import os

# Add parent to path
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

from sqlalchemy.orm import Session
from app.database import engine, Base
from app.models import SetupCompanyTax

def seed():
    # Make sure tables are created
    Base.metadata.create_all(bind=engine)
    
    companies = [
        {
            "company": "99",
            "branch": "9900",
            "company_name_th": "บริษัท แอดวานซ์ ออโต้ เทรดดิ้ง จำกัด (สำนักงานใหญ่)",
            "company_name_en": "Advance Auto Trading Co., Ltd. (Head Office)",
            "tax_addr1": "เลขที่ 99/9 หมู่ 1 ถนนเฉลิมพระเกียรติ ร.9",
            "tax_addr2": "ตำบลรัษฎา อำเภอเมืองภูเก็ต จังหวัดภูเก็ต 83000",
            "tax_id": "0105560123456",
            "status": "A",
            "created_by": "SEED"
        },
        {
            "company": "99",
            "branch": "9901",
            "company_name_th": "บริษัท แอดวานซ์ ออโต้ เทรดดิ้ง จำกัด (สาขาเกาะแก้ว)",
            "company_name_en": "Advance Auto Trading Co., Ltd. (Koh Kaew Branch)",
            "tax_addr1": "เลขที่ 123 หมู่ 2 ถนนเทพกระษัตรี ตำบลเกาะแก้ว",
            "tax_addr2": "อำเภอเมืองภูเก็ต จังหวัดภูเก็ต 83000",
            "tax_id": "0105560123456",
            "status": "A",
            "created_by": "SEED"
        },
        {
            "company": "99",
            "branch": "9902",
            "company_name_th": "บริษัท แอดวานซ์ ออโต้ เทรดดิ้ง จำกัด (สาขากะทู้)",
            "company_name_en": "Advance Auto Trading Co., Ltd. (Kathu Branch)",
            "tax_addr1": "เลขที่ 88/8 ถนนวิชิตสงคราม ตำบลกะทู้",
            "tax_addr2": "อำเภอกะทู้ จังหวัดภูเก็ต 83120",
            "tax_id": "0105560123456",
            "status": "I",
            "created_by": "SEED"
        }
    ]
    
    with Session(engine) as db:
        # Clear existing
        db.query(SetupCompanyTax).delete()
        db.commit()
        
        # Insert
        print("Seeding company tax records...")
        for c in companies:
            db.add(SetupCompanyTax(**c))
        db.commit()
        print(f"SUCCESS: Seeded {len(companies)} company tax records into database!")

if __name__ == "__main__":
    seed()
