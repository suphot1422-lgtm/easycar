import sys
import os
from datetime import date, datetime
from sqlalchemy import text
from sqlalchemy.orm import Session

# Add parent directory to path to enable app imports
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
sys.path.insert(0, "c:/opSoft/backend")

from app.database import engine, Base
from app.models import SetupInputTaxOutstanding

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
    # This will create iszdta.setup_input_tax_outstanding if it doesn't exist
    Base.metadata.create_all(bind=engine)
    
    db_session = Session(engine)
    
    try:
        print("\nClearing existing iszdta.setup_input_tax_outstanding records...")
        db_session.query(SetupInputTaxOutstanding).delete()
        db_session.commit()
        
        print("Caching vendors for fast lookup...")
        vendors = {}
        res_v = db_session.execute(text('SELECT vend_no, vend_name_th FROM iszdta.vendors'))
        for r in res_v:
            if r[0] and r[1]:
                vendors[r[0].strip()] = r[1].strip()
        print(f"  Loaded {len(vendors)} vendors.")
        
        def resolve_name(cno):
            if not cno:
                return "—"
            cno_s = cno.strip()
            
            # Match vendor using similar rules as AP outstanding
            v_key = "9" + cno_s[-4:]
            if v_key in vendors:
                return vendors[v_key]
                
            suffix4 = cno_s[-4:]
            if suffix4 in vendors:
                return vendors[suffix4]
                
            if cno_s in vendors:
                return vendors[cno_s]
                
            return "—"

        print("\nQuerying active outstanding input tax records from iszdta.BIKAM6...")
        query = text("""
            SELECT 
                "CMPAM6" AS company,
                "BRNAM6" AS branch,
                "CNOAM6" AS vend_no,
                "DNOAM6" AS doc_no_raw,
                "RDNAM6" AS tax_inv_no_raw,
                "IDTAM6" AS doc_date_raw,
                "RDTAM6" AS claim_date_raw,
                "ARGAM6" AS base_amt,
                "AOTAM6" AS tax_amt,
                "ABLAM6" AS total_amt,
                "FLGAM6" AS claimed,
                "RCDAM6" AS acc_code,
                "STSAM6" AS status
            FROM iszdta."BIKAM6"
            WHERE "ABLAM6" > 0
        """)
        
        res = db_session.execute(query)
        rows = res.fetchall()
        print(f"Found {len(rows)} active records in raw BIKAM6 table.")
        
        records_to_insert = []
        seen_keys = set()
        duplicate_count = 0
        
        for idx, row in enumerate(rows, 1):
            r = row._mapping
            company = clean(r["company"]) or "99"
            branch = clean(r["branch"]) or "00"
            vend_no = clean(r["vend_no"])
            
            # Format doc_no from numeric
            doc_no_raw = r["doc_no_raw"]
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
            claim_date = parse_as400_date(r["claim_date_raw"])
            
            # Format tax_inv_no
            tax_inv_no_raw = r["tax_inv_no_raw"]
            tax_inv_no = str(int(tax_inv_no_raw)).strip() if tax_inv_no_raw is not None else None
            
            base_amt = float(r["base_amt"]) if r["base_amt"] is not None else 0.0
            tax_amt = float(r["tax_amt"]) if r["tax_amt"] is not None else 0.0
            total_amt = float(r["total_amt"]) if r["total_amt"] is not None else 0.0
            
            tax_pct = 7.0
            if base_amt > 0.0:
                tax_pct = round((tax_amt / base_amt) * 100.0, 1)
                
            claimed = clean(r["claimed"]) or "N"
            if claimed not in ("Y", "N"):
                claimed = "N"
                
            acc_code = clean(r["acc_code"])
            status = clean(r["status"]) or "A"
            if status not in ("A", "I"):
                status = "A"
                
            obj = SetupInputTaxOutstanding(
                company=company,
                branch=branch,
                vend_no=vend_no,
                doc_no=doc_no,
                vend_name=vend_name,
                tax_inv_no=tax_inv_no,
                doc_date=doc_date,
                base_amt=base_amt,
                tax_amt=tax_amt,
                total_amt=total_amt,
                tax_pct=tax_pct,
                claimed=claimed,
                claim_date=claim_date,
                acc_code=acc_code,
                status=status,
                created_by="AS400_MIGRATE"
            )
            records_to_insert.append(obj)
            
        print(f"Filtered to {len(records_to_insert)} unique records (skipped {duplicate_count} duplicate PKs).")
        
        # Batch insert
        batch_size = 2000
        for i in range(0, len(records_to_insert), batch_size):
            batch = records_to_insert[i:i+batch_size]
            db_session.add_all(batch)
            db_session.commit()
            print(f"  [OK] Inserted {min(i+batch_size, len(records_to_insert))} records...")
            
        print("Input Tax Outstanding data population completed successfully!")
        
    except Exception as e:
        print("Input Tax Outstanding population failed:", e)
        db_session.rollback()
    finally:
        db_session.close()

if __name__ == "__main__":
    populate()
