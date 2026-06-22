import sys
import os
from datetime import date, datetime
from sqlalchemy import text
from sqlalchemy.orm import Session

# Add parent directory to path to enable app imports
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
sys.path.insert(0, "c:/opSoft/backend")

from app.database import engine, Base
from app.models import SetupApPayment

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
    # This will create iszdta.setup_ap_payments if it doesn't exist
    Base.metadata.create_all(bind=engine)
    
    db_session = Session(engine)
    
    try:
        print("\nClearing existing iszdta.setup_ap_payments records...")
        db_session.query(SetupApPayment).delete()
        db_session.commit()
        
        print("Querying payment records from iszdta.BIKAM5 joined with outstanding invoices...")
        query = text("""
            SELECT 
                m5."CMPAM5" AS company,
                m5."BRNAM5" AS branch,
                m5."CNOAM5" AS vend_no,
                o.doc_no AS doc_no,
                m5."RDNAM5" AS pay_doc_no,
                m5."RDTAM5" AS pay_date_raw,
                m5."PAYAM5" AS pay_method_raw,
                m5."AMTAM5" AS pay_amt_raw,
                m5."BNKAM5" AS bank_code_raw,
                m5."NTEAM5" AS cheque_no_raw,
                m5."STSAM5" AS status_raw
            FROM iszdta."BIKAM5" m5
            JOIN iszdta.setup_ap_outstanding o 
              ON m5."CNOAM5" = o.vend_no 
             AND TRIM(BOTH FROM m5."DNOAM5"::text) = o.doc_no
            WHERE m5."ATPAM5" = 'C'
        """)
        
        res = db_session.execute(query)
        rows = res.fetchall()
        print(f"Found {len(rows)} payment records matching outstanding invoices in BIKAM5.")
        
        records_to_insert = []
        for idx, row in enumerate(rows, 1):
            r = row._mapping
            company = clean(r["company"]) or "99"
            branch = clean(r["branch"]) or "00"
            vend_no = clean(r["vend_no"])
            doc_no = clean(r["doc_no"])
            
            if not vend_no or not doc_no:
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
                
            obj = SetupApPayment(
                company=company,
                branch=branch,
                vend_no=vend_no,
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
