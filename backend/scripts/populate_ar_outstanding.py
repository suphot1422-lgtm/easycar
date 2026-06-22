import sys
import os
from datetime import date, datetime
from sqlalchemy import text
from sqlalchemy.orm import Session

# Add parent directory to path to enable app imports
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
sys.path.insert(0, "c:/opSoft/backend")

from app.database import engine, Base
from app.models import SetupArOutstanding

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
    # This will create iszdta.setup_ar_outstanding if it doesn't exist
    Base.metadata.create_all(bind=engine)
    
    db_session = Session(engine)
    
    try:
        print("\nClearing existing iszdta.setup_ar_outstanding records...")
        db_session.query(SetupArOutstanding).delete()
        db_session.commit()
        
        print("Querying active records from iszdta.BIKAM1...")
        query = text("""
            SELECT 
                a."CMPAM1" AS company,
                a."BRNAM1" AS branch,
                a."CNOAM1" AS cust_no,
                a."DNOAM1" AS doc_no,
                c."TNMCMX" AS cust_name,
                a."IDTAM1" AS doc_date_raw,
                a."CDTAM1" AS due_date_raw,
                a."DCDAM1" AS doc_type,
                a."AMTAM1" AS orig_amt,
                a."BALAM1" AS balance,
                a."CYTAM1" AS currency,
                a."STSAM1" AS status
            FROM iszdta."BIKAM1" a
            LEFT JOIN iszdta."BIKCMY" c ON a."CNOAM1" = c."CNOCMX"
            WHERE a."BALAM1" > 0
        """)
        
        res = db_session.execute(query)
        rows = res.fetchall()
        print(f"Found {len(rows)} active outstanding records in raw BIKAM1 table.")
        
        records_to_insert = []
        seen_keys = set()
        duplicate_count = 0
        
        for idx, row in enumerate(rows, 1):
            r = row._mapping
            company = clean(r["company"]) or "99"
            branch = clean(r["branch"]) or "00"
            cust_no = clean(r["cust_no"])
            doc_no = clean(r["doc_no"])
            
            if not cust_no or not doc_no:
                continue
                
            # Composite primary key uniqueness check
            key = (company, branch, cust_no, doc_no)
            if key in seen_keys:
                duplicate_count += 1
                continue
            seen_keys.add(key)
            
            cust_name = clean(r["cust_name"])
            doc_date = parse_as400_date(r["doc_date_raw"])
            due_date = parse_as400_date(r["due_date_raw"])
            doc_type = clean(r["doc_type"])
            orig_amt = float(r["orig_amt"]) if r["orig_amt"] is not None else 0.0
            balance = float(r["balance"]) if r["balance"] is not None else 0.0
            paid_amt = max(0.0, orig_amt - balance)
            currency = clean(r["currency"]) or "THB"
            status = clean(r["status"]) or "A"
            
            obj = SetupArOutstanding(
                company=company,
                branch=branch,
                cust_no=cust_no,
                doc_no=doc_no,
                cust_name=cust_name,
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
            
        print("Data population completed successfully!")
        
    except Exception as e:
        print("Population failed:", e)
        db_session.rollback()
    finally:
        db_session.close()

if __name__ == "__main__":
    populate()
