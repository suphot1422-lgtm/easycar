import sys
import os

# Add parent directory to path to enable app imports
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
sys.path.insert(0, "c:/opSoft/backend")

from sqlalchemy import text
from sqlalchemy.orm import Session
from app.database import engine, Base
from app.models.iszdta_vendors import IszdtaVendor

def populate_vendors():
    print("Ensuring PostgreSQL schema and tables exist...")
    Base.metadata.create_all(bind=engine)
    
    db_session = Session(engine)
    
    try:
        print("\nClearing existing iszdta.vendors records...")
        db_session.query(IszdtaVendor).delete()
        db_session.commit()
        
        print("Querying raw AS/400 vendor data from BIKVM1, BIKVM3, BIKVMP...")
        query = text("""
            SELECT 
                m1."VNOVM1" AS vend_no,
                m1."STSVM1" AS status,
                m1."ENMVM1" AS vend_name_en,
                m1."TNMVM1" AS vend_name_th,
                mp."PREVM1" AS pre_name,
                m1."TA1VM1" AS addr1,
                m1."TA2VM1" AS addr2,
                m1."TA3VM1" AS addr3,
                m1."REGVM1" AS region_code,
                m1."AREVM1" AS area_code,
                m1."SUBVM1" AS sub_area_code,
                m1."AMPVM1" AS amphur_code,
                m1."ZIPVM1" AS zip_code,
                m1."VTPVM1" AS vend_type,
                m1."CPSVM1" AS contact1,
                m1."OTPVM1" AS order_type,
                m1."SDTVM1" AS start_date_raw,
                m3."TAXVM3" AS tax_id,
                m3."TTXVM3" AS tax_type,
                m3."TPIVM3" AS type_income,
                m3."TP1VM3" AS type_income2,
                m3."VPCVM3" AS pct_tax,
                m3."CP2VM3" AS contact2,
                m3."BNKVM3" AS bank_code,
                m3."BNOVM3" AS bank_acc_no,
                m3."BNFVM3" AS beneficiary_chg
            FROM iszdta."BIKVM1" m1
            LEFT JOIN iszdta."BIKVM3" m3 ON m1."VNOVM1" = m3."VNOVM3"
            LEFT JOIN iszdta."BIKVMP" mp ON m1."VNOVM1" = mp."VNOVM1"
            ORDER BY m1."VNOVM1"
        """)
        
        results = db_session.execute(query).mappings().all()
        print(f"Found {len(results)} vendor records to process.")
        
        vendors_to_insert = []
        for r in results:
            # Clean string fields by stripping whitespace, convert empty strings to None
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
            if not cleaned["vend_no"]:
                continue
                
            vendor = IszdtaVendor(**cleaned)
            vendors_to_insert.append(vendor)
            
        print(f"Inserting {len(vendors_to_insert)} records into iszdta.vendors...")
        
        # Batch insert
        batch_size = 500
        for i in range(0, len(vendors_to_insert), batch_size):
            batch = vendors_to_insert[i:i + batch_size]
            db_session.add_all(batch)
            db_session.commit()
            print(f"  [OK] Inserted {min(i + batch_size, len(vendors_to_insert))} records...")
            
        print("\nSUCCESS: All vendors populated successfully!")
        
    except Exception as e:
        print("Vendor population failed:", e)
        db_session.rollback()
    finally:
        db_session.close()

if __name__ == "__main__":
    populate_vendors()
