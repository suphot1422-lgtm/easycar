import sys
import os
from sqlalchemy.orm import Session
from sqlalchemy import text

# Add parent directory to path to enable app imports
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
sys.path.insert(0, "c:/opSoft/backend")

from app.database import engine, Base
from app.models import SetupProduct  # Maps to IszdtaProduct under iszdta schema

def populate_products_from_bikpm1():
    print("Ensuring tables and schema exist...")
    Base.metadata.create_all(bind=engine)
    
    db_session = Session(engine)
    
    try:
        # Delete existing spare parts (item_type = 'S')
        print("Clearing existing spare parts from iszdta.setup_products...")
        db_session.query(SetupProduct).filter(SetupProduct.item_type == 'S').delete()
        db_session.commit()
        
        # Read from raw BIKPM1
        print("Reading records from iszdta.BIKPM1...")
        raw_rows = db_session.execute(text('''
            SELECT "STSPM1", "ITNPM1", "EN1PM1", "EN2PM1", "TN1PM1", "TN2PM1",
                   "UT1PM1", "UT2PM1", "UE1PM1", "UE2PM1", "CVTPM1", "WHSPM1",
                   "PSCPM1", "PDCPM1", "UC1PM1", "UC2PM1", "AC1PM1", "AC2PM1",
                   "UP1PM1", "UP2PM1", "CHSPM1", "CT1PM1", "CT2PM1", "LVLPM1",
                   "ITCPM1", "BRDPM1", "SRSPM1", "GEAPM1", "CASPM1", "PWRPM1",
                   "LOTPM1", "STKPM1"
            FROM iszdta."BIKPM1"
        ''')).fetchall()
        
        print(f"Found {len(raw_rows)} records in BIKPM1.")
        
        products_to_insert = []
        for r in raw_rows:
            # Helper function to clean text columns
            def clean(val):
                if val is None:
                    return ""
                return str(val).strip()
            
            # Helper to convert float
            def to_float(val):
                if val is None:
                    return 0.0
                try:
                    return float(val)
                except ValueError:
                    return 0.0
            
            # Helper to convert int
            def to_int(val):
                if val is None:
                    return 0
                try:
                    return int(val)
                except ValueError:
                    return 0
            
            item_no = clean(r.ITNPM1)
            if not item_no:
                continue
                
            spare_part = {
                "company": "99",
                "item_no": item_no,
                "thai_name_line1": clean(r.TN1PM1),
                "thai_name_line2": clean(r.TN2PM1),
                "eng_name_line1": clean(r.EN1PM1),
                "eng_name_line2": clean(r.EN2PM1),
                
                "unit_name_th1": clean(r.UT1PM1)[:10],
                "unit_name_th2": clean(r.UT2PM1)[:10],
                "unit_name_th3": "",
                "unit_name_en1": clean(r.UE1PM1)[:10],
                "unit_name_en2": clean(r.UE2PM1)[:10],
                "unit_name_en3": "",
                
                "conv_qty1": to_float(r.CVTPM1) if r.CVTPM1 is not None else 1.0,
                "conv_qty2": 1.0,
                
                "std_cost1": to_float(r.UC1PM1),
                "std_cost2": to_float(r.UC2PM1),
                "std_cost3": 0.0,
                
                "avg_cost1": to_float(r.AC1PM1),
                "avg_cost2": to_float(r.AC2PM1),
                "avg_cost3": 0.0,
                
                "price1": to_float(r.UP1PM1),
                "price2": to_float(r.UP2PM1),
                "price3": 0.0,
                
                "crit_stock1": to_int(r.PSCPM1),
                "crit_stock2": 0,
                "crit_stock3": 0,
                "def_whs": clean(r.WHSPM1)[:3],
                
                "pct_commission": 0.0,
                "discount_code": clean(r.PDCPM1)[:3],
                "bom_level": 0,
                "cal_depreciation": clean(r.GEAPM1)[:1] if clean(r.GEAPM1) in ('Y', 'N') else "N",
                "depreciation_years": to_int(r.CASPM1),
                
                "item_class": clean(r.ITCPM1)[:2],
                "sub_item_class": clean(r.SRSPM1)[:2],
                "item_series": clean(r.CHSPM1)[:3],
                "acc_code": "",
                
                "lot_process": clean(r.LOTPM1)[:1] if clean(r.LOTPM1) in ('Y', 'N') else "N",
                "lot_calculation_method": "1",
                "update_stock": clean(r.STKPM1)[:1] if clean(r.STKPM1) in ('Y', 'N') else "Y",
                
                "frame_format": "",
                "model_group": "",
                "item_type": "S",  # Spare part
                "status": clean(r.STSPM1)[:1] if clean(r.STSPM1) else "A",
                "created_by": "AS400_MIGRATE"
            }
            
            products_to_insert.append(SetupProduct(**spare_part))
            
        print(f"Prepared {len(products_to_insert)} spare parts for insertion.")
        
        # Batch insert into setup_products
        batch_size = 500
        for i in range(0, len(products_to_insert), batch_size):
            batch = products_to_insert[i:i+batch_size]
            db_session.add_all(batch)
            db_session.commit()
            print(f"  Inserted {min(i + batch_size, len(products_to_insert))} / {len(products_to_insert)} records.")
            
        print("Successfully populated spare parts from BIKPM1!")
        
    except Exception as e:
        print("Failed to populate products:", e)
        db_session.rollback()
    finally:
        db_session.close()

if __name__ == "__main__":
    populate_products_from_bikpm1()
