import sys
import os
import fdb
from datetime import datetime
from sqlalchemy.orm import Session

# Add parent to path
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
sys.path.insert(0, "c:/opSoft/backend")

from app.database import engine, Base
from app.models import SetupDocumentNumber

fdb.load_api(r"C:\Program Files\Firebird\Firebird_2_5\bin\fbclient.dll")

def import_doc_numbers():
    # Ensure tables exist
    Base.metadata.create_all(bind=engine)
    
    try:
        # 1. Connect to Firebird
        con = fdb.connect(
            dsn='localhost:c:/opSoft/database/ERP_DB.FDB',
            user='SYSDBA',
            password='masterkey',
            charset='TIS620'
        )
        print("Connected to Firebird database.")
        cur = con.cursor()
        
        # 2. Fetch all Document Numbers
        print("Fetching legacy document numbers (CT_ERPNB1)...")
        cur.execute("SELECT * FROM CT_ERPNB1")
        cols = [col[0] for col in cur.description]
        legacy_rows = cur.fetchall()
        print(f"Found {len(legacy_rows)} document running configs.")
        
        items_to_insert = []
        for row in legacy_rows:
            data = dict(zip(cols, row))
            
            comp = data['CMPNB1'].strip() if data['CMPNB1'] else ""
            brn = data['BRNNB1'].strip() if data['BRNNB1'] else ""
            doc_cde = data['DCDNB1'].strip() if data['DCDNB1'] else ""
            yr = int(data['YARNB1']) if data.get('YARNB1') is not None else 0
            
            if not comp or not doc_cde or not yr:
                continue
                
            legacy_status = data['STSNB1'].strip() if data['STSNB1'] else "A"
            status_val = "I" if legacy_status in ("2", "I") else "A"
            
            item = {
                "company": comp,
                "branch": brn,
                "doc_code": doc_cde,
                "year": yr,
                "prefix1": data['PR1NB1'].strip() if data['PR1NB1'] else "",
                "prefix2": data['PR2NB1'].strip() if data['PR2NB1'] else "",
                "status": status_val,
                "n01": int(data['N01NB1']) if data.get('N01NB1') is not None else 0,
                "n02": int(data['N02NB1']) if data.get('N02NB1') is not None else 0,
                "n03": int(data['N03NB1']) if data.get('N03NB1') is not None else 0,
                "n04": int(data['N04NB1']) if data.get('N04NB1') is not None else 0,
                "n05": int(data['N05NB1']) if data.get('N05NB1') is not None else 0,
                "n06": int(data['N06NB1']) if data.get('N06NB1') is not None else 0,
                "n07": int(data['N07NB1']) if data.get('N07NB1') is not None else 0,
                "n08": int(data['N08NB1']) if data.get('N08NB1') is not None else 0,
                "n09": int(data['N09NB1']) if data.get('N09NB1') is not None else 0,
                "n10": int(data['N10NB1']) if data.get('N10NB1') is not None else 0,
                "n11": int(data['N11NB1']) if data.get('N11NB1') is not None else 0,
                "n12": int(data['N12NB1']) if data.get('N12NB1') is not None else 0,
                "created_by": "IMPORT"
            }
            
            items_to_insert.append(item)
            
        con.close()
        
        # 3. Insert into PostgreSQL
        with Session(engine) as db:
            print("\nClearing existing PostgreSQL setup_document_numbers records...")
            db.query(SetupDocumentNumber).delete()
            db.commit()
            
            print(f"Inserting {len(items_to_insert)} document running configs into PostgreSQL...")
            for item in items_to_insert:
                db.add(SetupDocumentNumber(**item))
                
            db.commit()
            print("Document running configs migration completed successfully!")
            
    except Exception as e:
        print("Migration failed:", e)

if __name__ == "__main__":
    import_doc_numbers()
