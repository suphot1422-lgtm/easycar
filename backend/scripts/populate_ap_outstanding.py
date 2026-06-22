import sys
import os
from datetime import date, datetime
from sqlalchemy import text
from sqlalchemy.orm import Session

# Add parent directory to path to enable app imports
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
sys.path.insert(0, "c:/opSoft/backend")

from app.database import engine, Base
from app.models import SetupApOutstanding

def parse_as400_date(v):
    if not v or v == 0:
        return None
    try:
        s = str(int(v)).strip()
        if not s or s == "0":
            return None
        if len(s) == 5:
            s = s.zfill(6)
        if len(s) == 6:
            yy = int(s[0:2])
            mm = int(s[2:4])
            dd = int(s[4:6])
            yyyy = 2000 + yy if yy < 50 else 1900 + yy
            d = date(yyyy, mm, dd)
            return datetime(d.year, d.month, d.day)
        elif len(s) == 8:
            d = date(int(s[0:4]), int(s[4:6]), int(s[6:8]))
            return datetime(d.year, d.month, d.day)
    except Exception:
        pass
    return None

def clean(v):
    if v is None:
        return None
    if isinstance(v, str):
        return v.strip() or None
    return v

def populate():
    print("Ensuring PostgreSQL schema and tables exist...")
    # This will create iszdta.setup_ap_outstanding if it doesn't exist
    Base.metadata.create_all(bind=engine)
    
    db_session = Session(engine)
    
    try:
        print("\nClearing existing iszdta.setup_ap_outstanding records...")
        db_session.query(SetupApOutstanding).delete()
        db_session.commit()
        
        print("Caching vendors and customers for fast lookup...")
        # 1. Load vendors
        vendors = {}
        res_v = db_session.execute(text('SELECT vend_no, vend_name_th FROM iszdta.vendors'))
        for r in res_v:
            if r[0] and r[1]:
                vendors[r[0].strip()] = r[1].strip()
        print(f"  Loaded {len(vendors)} vendors.")
        
        # 2. Load customers
        customers = {}
        res_c = db_session.execute(text('SELECT "CNOCM1", "TNMCM1" FROM iszdta."BIKCM1"'))
        for r in res_c:
            if r[0] and r[1]:
                customers[r[0].strip()] = r[1].strip()
                
        res_cy = db_session.execute(text('SELECT "CNOCMX", "TNMCMX" FROM iszdta."BIKCMY"'))
        for r in res_cy:
            if r[0] and r[1]:
                customers[r[0].strip()] = r[1].strip()
        print(f"  Loaded {len(customers)} customers.")

        def resolve_name(cno):
            if not cno:
                return "—"
            cno_s = cno.strip()
            
            # Case 1: Vendor match prefixing '9' to last 4 digits
            v_key = "9" + cno_s[-4:]
            if v_key in vendors:
                return vendors[v_key]
                
            # Case 2: Customer match prefixing '2' to last 6 digits
            c_key1 = "2" + cno_s[-6:]
            if c_key1 in customers:
                return customers[c_key1]
                
            # Case 3: Customer match replacing first '1' with '2'
            c_key2 = cno_s.replace("1", "2", 1)
            if c_key2 in customers:
                return customers[c_key2]
                
            # Case 4: Suffix matches on last 4 digits
            suffix4 = cno_s[-4:]
            if suffix4 in vendors:
                return vendors[suffix4]
            if suffix4 in customers:
                return customers[suffix4]
                
            # Case 5: Exact string matches in dictionary
            if cno_s in vendors:
                return vendors[cno_s]
            if cno_s in customers:
                return customers[cno_s]
                
            return "—"

        print("\nQuerying active outstanding records from iszdta.BIKAM4...")
        query = text("""
            SELECT 
                "CMPAM4" AS company,
                "BRNAM4" AS branch,
                "CNOAM4" AS vend_no,
                "DNOAM4" AS doc_no,
                "IDTAM4" AS doc_date_raw,
                "DDTAM4" AS due_date_raw,
                "DCDAM4" AS doc_type,
                "AMTAM4" AS orig_amt,
                "BALAM4" AS balance,
                "CYTAM4" AS currency,
                "STSAM4" AS status
            FROM iszdta."BIKAM4"
            WHERE "BALAM4" > 0
        """)
        
        res = db_session.execute(query)
        rows = res.fetchall()
        print(f"Found {len(rows)} active outstanding records in raw BIKAM4 table.")
        
        records_to_insert = []
        seen_keys = set()
        duplicate_count = 0
        
        for idx, row in enumerate(rows, 1):
            r = row._mapping
            company = clean(r["company"]) or "99"
            branch = clean(r["branch"]) or "00"
            vend_no = clean(r["vend_no"])
            
            # Format doc_no from numeric
            doc_no_raw = r["doc_no"]
            doc_no = str(int(doc_no_raw)).strip() if doc_no_raw is not None else None
            
            if not vend_no or not doc_no:
                continue
                
            # Composite primary key uniqueness check
            key = (company, branch, vend_no, doc_no)
            if key in seen_keys:
                duplicate_count += 1
                continue
            seen_keys.add(key)
            
            vend_name = resolve_name(vend_no)
            doc_date = parse_as400_date(r["doc_date_raw"])
            
            due_date_raw = r["due_date_raw"]
            due_date = parse_as400_date(due_date_raw) if due_date_raw and due_date_raw > 0 else doc_date
            
            doc_type = clean(r["doc_type"])
            orig_amt = float(r["orig_amt"]) if r["orig_amt"] is not None else 0.0
            balance = float(r["balance"]) if r["balance"] is not None else 0.0
            paid_amt = max(0.0, orig_amt - balance)
            currency = clean(r["currency"]) or "THB"
            status = clean(r["status"]) or "A"
            if status not in ("A", "I"):
                status = "A"
                
            obj = SetupApOutstanding(
                company=company,
                branch=branch,
                vend_no=vend_no,
                doc_no=doc_no,
                vend_name=vend_name,
                doc_date=doc_date,
                due_date=due_date,
                doc_type=doc_type,
                orig_amt=orig_amt,
                paid_amt=paid_amt,
                balance=balance,
                currency=currency,
                status=status,
                created_by="AS400_MIGRATE"
            )
            records_to_insert.append(obj)
            
        print(f"Filtered to {len(records_to_insert)} unique outstanding records (skipped {duplicate_count} duplicate PKs).")
        
        # Batch insert
        batch_size = 2000
        for i in range(0, len(records_to_insert), batch_size):
            batch = records_to_insert[i:i+batch_size]
            db_session.add_all(batch)
            db_session.commit()
            print(f"  [OK] Inserted {min(i+batch_size, len(records_to_insert))} records...")
            
        print("AP Outstanding data population completed successfully!")
        
    except Exception as e:
        print("AP Outstanding population failed:", e)
        db_session.rollback()
    finally:
        db_session.close()

if __name__ == "__main__":
    populate()
