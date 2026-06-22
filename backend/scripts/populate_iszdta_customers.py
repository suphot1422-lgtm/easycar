import sys
import os

# Add parent directory to path to enable app imports
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
sys.path.insert(0, "c:/opSoft/backend")

from sqlalchemy import text
from sqlalchemy.orm import Session
from app.database import engine, Base
from app.models import SetupCustomer

def populate_customers():
    print("Ensuring PostgreSQL schema and tables exist...")
    Base.metadata.create_all(bind=engine)
    
    db_session = Session(engine)
    
    try:
        print("\nClearing existing iszdta.BIKCMY records...")
        db_session.query(SetupCustomer).delete()
        db_session.commit()
        
        print("Querying and merging raw AS/400 customer data from BIKCM1 and BIKCMX...")
        query = text("""
            SELECT 
                m1."CNOCM1" AS cust_no,
                m1."TNMCM1" AS cust_name_th,
                m1."ENMCM1" AS cust_name_en,
                m1."TA1CM1" AS addr1_th_line1,
                m1."TA2CM1" AS addr1_th_line2,
                mx."CUSCMX" AS cust_type,
                mx."PSCCMX" AS salesman_code,
                mx."TAXCMX" AS tax_id,
                mx."BRNCMX" AS branch_code,
                mx."TELCMX" AS tel_no1,
                m1."STSCM1" AS status
            FROM iszdta."BIKCM1" m1
            LEFT JOIN iszdta."BIKCMX" mx ON m1."CNOCM1" = mx."CNOCMX"
            ORDER BY m1."CNOCM1"
        """)
        
        results = db_session.execute(query).mappings().all()
        print(f"Found {len(results)} customer records to process.")
        
        customers_to_insert = []
        for r in results:
            cleaned = {}
            for k, v in r.items():
                if isinstance(v, str):
                    val = v.strip()
                    cleaned[k] = val if val != "" else None
                elif v is not None:
                    cleaned[k] = v
                else:
                    cleaned[k] = None
            
            # Ensure keys are not null
            if not cleaned["cust_no"]:
                continue
                
            customer = SetupCustomer(
                company="99",  # default company
                branch=cleaned["branch_code"] or "9900",  # default branch if null
                cust_no=cleaned["cust_no"],
                cust_name_th=cleaned["cust_name_th"],
                cust_name_en=cleaned["cust_name_en"],
                addr1_th_line1=cleaned["addr1_th_line1"],
                addr1_th_line2=cleaned["addr1_th_line2"],
                cust_type=cleaned["cust_type"],
                salesman_code=cleaned["salesman_code"],
                tax_id=cleaned["tax_id"],
                branch_code=cleaned["branch_code"],
                tel_no1=cleaned["tel_no1"],
                status=cleaned["status"] or "A"
            )
            customers_to_insert.append(customer)
            
        print(f"Inserting {len(customers_to_insert)} records into iszdta.BIKCMY...")
        
        db_session.add_all(customers_to_insert)
        db_session.commit()
        
        print("\nSUCCESS: All customers populated successfully!")
        
    except Exception as e:
        print("Customer population failed:", e)
        db_session.rollback()
    finally:
        db_session.close()

if __name__ == "__main__":
    populate_customers()
