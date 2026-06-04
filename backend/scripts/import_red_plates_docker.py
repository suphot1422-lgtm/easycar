import sys
import os
import firebirdsql
from datetime import datetime
from sqlalchemy.orm import Session

# Add parent to path
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

from app.database import engine, Base
from app.models import SetupRedPlate

def import_red_plates():
    # Ensure tables exist
    Base.metadata.create_all(bind=engine)
    
    try:
        # 1. Connect to Firebird
        con = firebirdsql.connect(
            host='temp-firebird',
            database='/database.fdb',
            user='SYSDBA',
            password='masterkey',
            charset='tis620'
        )
        print("Connected to Firebird database.")
        cur = con.cursor()
        
        # 2. Fetch all Red Plates
        print("Fetching legacy red plates (MT_ERPRM1)...")
        cur.execute("SELECT * FROM MT_ERPRM1")
        cols = [col[0] for col in cur.description]
        legacy_rows = cur.fetchall()
        print(f"Found {len(legacy_rows)} red plates.")
        
        items_to_insert = []
        for row in legacy_rows:
            data = dict(zip(cols, row))
            
            # Helper to safely convert to string and strip
            def clean_str(val) -> str:
                if val is None:
                    return ""
                return str(val).strip()
                
            comp = clean_str(data.get('CMPRM1'))
            brn = clean_str(data.get('BRNRM1'))
            
            # Combined plate_no (Prefix + Running Number, e.g. "สท 1031")
            reg = clean_str(data.get('REGRM1'))
            rgn = clean_str(data.get('RGNRM1'))
            plate_no = f"{reg} {rgn}".strip()
            
            if not comp or not plate_no:
                continue
                
            legacy_status = clean_str(data.get('STSRM1'))
            status_val = "I" if legacy_status in ("2", "I") else "A"
            
            avl = clean_str(data.get('AVLRM1')).upper()
            if not avl:
                avl = "Y"
            elif avl not in ("Y", "N"):
                avl = "Y"
            
            province = clean_str(data.get('PRVRM1'))
            region = rgn # Keep running number here as well (from RGNRM1)
            book_no = clean_str(data.get('PDTRM1'))
            plate_status = clean_str(data.get('PATRM1'))
            memo = clean_str(data.get('NARRM1'))
            
            # UTF-8 clean utility
            def clean_utf8(val: str) -> str:
                if not val:
                    return ""
                return val.encode('utf-8', errors='ignore').decode('utf-8')
                
            item = {
                "company": clean_utf8(comp),
                "branch": clean_utf8(brn),
                "plate_no": clean_utf8(plate_no),
                "province": clean_utf8(province),
                "region": clean_utf8(region),
                "book_no": clean_utf8(book_no),
                "plate_status": clean_utf8(plate_status),
                "available": avl,
                "memo": clean_utf8(memo),
                "status": status_val,
                "created_by": "IMPORT"
            }
            
            items_to_insert.append(item)
            
        con.close()
        
        # 3. Insert into PostgreSQL
        with Session(engine) as db:
            print("\nClearing existing PostgreSQL setup_red_plates records...")
            db.query(SetupRedPlate).delete()
            db.commit()
            
            print(f"Inserting {len(items_to_insert)} red plates into PostgreSQL...")
            for item in items_to_insert:
                db.add(SetupRedPlate(**item))
                
            db.commit()
            print("Red plates database migration completed successfully!")
            
    except Exception as e:
        print("Migration failed:", e)

if __name__ == "__main__":
    import_red_plates()
