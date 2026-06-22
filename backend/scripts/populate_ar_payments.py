import sys
import os
from datetime import date, datetime
from sqlalchemy import text
from sqlalchemy.orm import Session

# Add parent directory to path to enable app imports
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
sys.path.insert(0, "c:/opSoft/backend")

from app.database import engine, Base
from app.models import SetupArPayment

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
    # This will create iszdta.setup_ar_payments if it doesn't exist
    Base.metadata.create_all(bind=engine)
    
    db_session = Session(engine)
    
    try:
        print("\nClearing existing iszdta.setup_ar_payments records...")
        db_session.query(SetupArPayment).delete()
        db_session.commit()
        
        print("Querying payment records from iszdta.BIKAM2 joined with outstanding invoices...")
        query = text("""
            SELECT 
                m2."CMPAM2" AS company,
                m2."BRNAM2" AS branch,
                m2."CNOAM2" AS cust_no,
                o.doc_no AS doc_no,
                m2."RDNAM2" AS pay_doc_no,
                m2."RDTAM2" AS pay_date_raw,
                m2."PAYAM2" AS pay_method_raw,
                m2."AMTAM2" AS pay_amt_raw,
                m2."BNKAM2" AS bank_code_raw,
                m2."NTEAM2" AS cheque_no_raw,
                m2."STSAM2" AS status_raw
            FROM iszdta."BIKAM2" m2
            JOIN iszdta.setup_ar_outstanding o 
              ON m2."CNOAM2" = o.cust_no 
             AND TRIM(BOTH FROM m2."DNOAM2"::text) = o.doc_no
            WHERE m2."ATPAM2" = 'C'
        """)
        
        res = db_session.execute(query)
        rows = res.fetchall()
        print(f"Found {len(rows)} payment records matching outstanding invoices in BIKAM2.")
        
        records_to_insert = []
        for idx, row in enumerate(rows, 1):
            r = row._mapping
            company = clean(r["company"]) or "99"
            branch = clean(r["branch"]) or "00"
            cust_no = clean(r["cust_no"])
            doc_no = clean(r["doc_no"])
            
            if not cust_no or not doc_no:
                continue
                
            pay_doc_no = clean(r["pay_doc_no"])
            pay_date = parse_as400_date(r["pay_date_raw"])
            pay_amt = abs(float(r["pay_amt_raw"])) if r["pay_amt_raw"] is not None else 0.0
            bank_code = clean(r["bank_code_raw"])
            cheque_no = clean(r["cheque_no_raw"])
            
            # Determine payment method
            if bank_code or cheque_no:
                pay_method = "CHEQUE"
            elif clean(r["pay_method_raw"]) == "L":
                pay_method = "TRANSFER"
            else:
                pay_method = "CASH"
                
            status = clean(r["status_raw"]) or "A"
            if status not in ("A", "I"):
                status = "A"
                
            obj = SetupArPayment(
                company=company,
                branch=branch,
                cust_no=cust_no,
                doc_no=doc_no,
                pay_doc_no=pay_doc_no,
                pay_date=pay_date,
                pay_method=pay_method,
                pay_amt=pay_amt,
                bank_code=bank_code,
                cheque_no=cheque_no,
                note=None,
                status=status,
                created_by="AS400_MIGRATE"
            )
            records_to_insert.append(obj)
            
        print(f"Prepared {len(records_to_insert)} payment records for insertion.")
        
        # Batch insert
        batch_size = 2000
        for i in range(0, len(records_to_insert), batch_size):
            batch = records_to_insert[i:i+batch_size]
            db_session.add_all(batch)
            db_session.commit()
            print(f"  [OK] Inserted {min(i+batch_size, len(records_to_insert))} records...")
            
        print("Payment data population completed successfully!")
        
    except Exception as e:
        print("Payment population failed:", e)
        db_session.rollback()
    finally:
        db_session.close()

if __name__ == "__main__":
    populate()
