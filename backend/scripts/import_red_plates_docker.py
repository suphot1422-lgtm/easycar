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
            
            comp = data['CMPRM1'].strip() if data['CMPRM1'] else ""
            brn = data['BRNRM1'].strip() if data['BRNRM1'] else ""
            plate_no = data['REGRM1'].strip() if data['REGRM1'] else ""
            
            if not comp or not plate_no:
                continue
                
            legacy_status = data['STSRM1'].strip() if data['STSRM1'] else "A"
            status_val = "I" if legacy_status in ("2", "I") else "A"
            
            # available field AVLRM1 (can be Y/N, check status and map)
            avl = data['AVLRM1'].strip().upper() if data['AVLRM1'] else "Y"
            if avl not in ("Y", "N"):
                avl = "Y"
            
            # Decode/clean string fields (Thai encoding is tis620, connection decode takes care of it, but ensure utf-8 strings)
            province = data['PRVRM1'].strip() if data['PRVRM1'] else ""
            region = data['RGNRM1'].strip() if data['RGNRM1'] else ""
            book_no = data['PDTRM1'].strip() if data['PDTRM1'] else ""
            plate_status = data['PATRM1'].strip() if data['PATRM1'] else ""
            memo = data['NARRM1'].strip() if data['NARRM1'] else ""
            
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
            # We can use bulk insert or simple add since there are only 1,472 records
            for item in items_to_insert:
                db.add(SetupRedPlate(**item))
                
            db.commit()
            print("Red plates database migration completed successfully!")
            
    except Exception as e:
        print("Migration failed:", e)

if __name__ == "__main__":
    import_red_plates()
