import sys
import os

# Add parent to path
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

from sqlalchemy.orm import Session
from app.database import engine, Base
from app.models import SetupRedPlate

def seed():
    # Make sure tables are created
    Base.metadata.create_all(bind=engine)
    
    plates = [
        {
            "company": "99",
            "branch": "9900",
            "plate_no": "ก-9999",
            "province": "ภูเก็ต",
            "region": "ใต้",
            "book_no": "BK-26-001",
            "plate_status": "ปกติ",
            "available": "Y",
            "memo": "ป้ายแดงฝ่ายขายเกาะแก้ว",
            "status": "A",
            "created_by": "SEED"
        },
        {
            "company": "99",
            "branch": "9901",
            "plate_no": "ก-1234",
            "province": "ภูเก็ต",
            "region": "ใต้",
            "book_no": "BK-26-002",
            "plate_status": "ปกติ",
            "available": "N",
            "memo": "เบิกใช้งานชั่วคราวลูกค้าออกรถใหม่",
            "status": "A",
            "created_by": "SEED"
        },
        {
            "company": "99",
            "branch": "9902",
            "plate_no": "ก-5678",
            "province": "พังงา",
            "region": "ใต้",
            "book_no": "BK-26-003",
            "plate_status": "ส่งเคลมชำรุด",
            "available": "N",
            "memo": "ป้ายชำรุดรอส่งกรมการขนส่งทางบก",
            "status": "I",
            "created_by": "SEED"
        }
    ]
    
    with Session(engine) as db:
        # Clear existing
        db.query(SetupRedPlate).delete()
        db.commit()
        
        # Insert
        print("Seeding red plates...")
        for p in plates:
            db.add(SetupRedPlate(**p))
        db.commit()
        print(f"SUCCESS: Seeded {len(plates)} red plates into database!")

if __name__ == "__main__":
    seed()
