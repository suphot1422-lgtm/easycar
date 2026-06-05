import sys
import os

# Add parent to path
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

from sqlalchemy.orm import Session
from app.database import engine, Base
from app.models import SetupDocumentNumber

def seed():
    # Make sure tables are created
    Base.metadata.create_all(bind=engine)
    
    docs = [
        {
            "company": "99",
            "branch": "9900",
            "doc_code": "IV",
            "year": 2026,
            "prefix1": "IV-",
            "prefix2": "26-",
            "status": "A",
            "n01": 15,
            "n02": 24,
            "n03": 5,
            "n04": 0,
            "n05": 12,
            "n06": 45,
            "n07": 0,
            "n08": 0,
            "n09": 10,
            "n10": 0,
            "n11": 0,
            "n12": 3,
            "created_by": "SEED"
        },
        {
            "company": "99",
            "branch": "9901",
            "doc_code": "PO",
            "year": 2026,
            "prefix1": "PO-",
            "prefix2": "26-",
            "status": "A",
            "n01": 120,
            "n02": 140,
            "n03": 150,
            "n04": 200,
            "n05": 180,
            "n06": 210,
            "n07": 90,
            "n08": 110,
            "n09": 115,
            "n10": 130,
            "n11": 140,
            "n12": 150,
            "created_by": "SEED"
        }
    ]
    
    with Session(engine) as db:
        # Clear existing
        db.query(SetupDocumentNumber).delete()
        db.commit()
        
        # Insert
        print("Seeding document numbers...")
        for d in docs:
            db.add(SetupDocumentNumber(**d))
        db.commit()
        print(f"SUCCESS: Seeded {len(docs)} document numbers into database!")

if __name__ == "__main__":
    seed()
