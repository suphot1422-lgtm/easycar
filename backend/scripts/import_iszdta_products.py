import sys
import os
import csv
import fdb
from sqlalchemy.orm import Session

# Add parent directory to path to enable app imports
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
sys.path.insert(0, "c:/opSoft/backend")

from app.database import engine, Base
from app.models import SetupProduct  # Maps to the new IszdtaProduct under iszdta schema

fdb.load_api(r"C:\Program Files\Firebird\Firebird_2_5\bin\fbclient.dll")

def import_iszdta_products():
    print("Ensuring PostgreSQL schema and tables exist...")
    Base.metadata.create_all(bind=engine)
    
    db_session = Session(engine)
    
    try:
        print("\nClearing existing iszdta.setup_products records...")
        db_session.query(SetupProduct).delete()
        db_session.commit()
        
        products_to_insert = []
        
        # 1. Import Vehicles from BIKACC.csv
        bikacc_path = r"c:\opSoft\as400\iszdta\BIKACC.csv"
        print(f"\nImporting vehicles from {bikacc_path}...")
        if os.path.exists(bikacc_path):
            with open(bikacc_path, "r", encoding="utf-8-sig") as f:
                reader = csv.reader(f)
                header = next(reader)  # F1, F2, F3, F4, F5, F6
                
                vehicle_count = 0
                for row in reader:
                    if not row or len(row) < 6:
                        continue
                    item_no = row[0].strip()
                    frame_fmt = row[1].strip()
                    cost = 0.0
                    price = 0.0
                    try:
                        cost = float(row[3].strip())
                    except ValueError:
                        pass
                    try:
                        price = float(row[4].strip())
                    except ValueError:
                        pass
                    item_name = row[5].strip()
                    
                    if not item_no:
                        continue
                        
                    vehicle = {
                        "company": "99",
                        "item_no": item_no,
                        "thai_name_line1": item_name,
                        "thai_name_line2": "",
                        "eng_name_line1": item_name,
                        "eng_name_line2": "",
                        "unit_name_th1": "คัน",
                        "unit_name_th2": "",
                        "unit_name_th3": "",
                        "unit_name_en1": "UNIT",
                        "unit_name_en2": "",
                        "unit_name_en3": "",
                        "conv_qty1": 1.0,
                        "conv_qty2": 1.0,
                        "std_cost1": cost,
                        "std_cost2": 0.0,
                        "std_cost3": 0.0,
                        "avg_cost1": cost,
                        "avg_cost2": 0.0,
                        "avg_cost3": 0.0,
                        "price1": price,
                        "price2": 0.0,
                        "price3": 0.0,
                        "crit_stock1": 0,
                        "crit_stock2": 0,
                        "crit_stock3": 0,
                        "def_whs": "001",
                        "pct_commission": 0.0,
                        "discount_code": "",
                        "bom_level": 0,
                        "cal_depreciation": "N",
                        "depreciation_years": 0,
                        "item_class": "1",  # default car group
                        "sub_item_class": "",
                        "item_series": "",
                        "acc_code": "",
                        "lot_process": "N",
                        "lot_calculation_method": "1",
                        "update_stock": "Y",
                        "frame_format": frame_fmt,
                        "model_group": "",
                        "item_type": "V",  # Vehicle
                        "status": "A",
                        "created_by": "AS400_MIGRATE"
                    }
                    products_to_insert.append(vehicle)
                    vehicle_count += 1
                print(f"Loaded {vehicle_count} vehicles from BIKACC.csv.")
        else:
            print(f"Warning: {bikacc_path} not found.")

        # 2. Import Spare Parts from Firebird MT_ERPPM1
        print("\nConnecting to Firebird database to load spare parts...")
        try:
            con = fdb.connect(
                dsn='localhost:c:/opSoft/database/ERP_DB.FDB',
                user='SYSDBA',
                password='masterkey',
                charset='TIS620'
            )
            cur = con.cursor()
            print("Fetching legacy spare parts (MT_ERPPM1)...")
            cur.execute("SELECT * FROM MT_ERPPM1")
            cols = [col[0] for col in cur.description]
            legacy_products = cur.fetchall()
            print(f"Found {len(legacy_products)} items in MT_ERPPM1.")
            
            spare_part_count = 0
            for p_row in legacy_products:
                p_data = dict(zip(cols, p_row))
                item_no = p_data['ITNPM1'].strip() if p_data['ITNPM1'] else ""
                if not item_no:
                    continue
                    
                # Clean strings
                thai_name = p_data['TNMPM1'].strip() if p_data['TNMPM1'] else ""
                eng_name = p_data['ENMPM1'].strip() if p_data['ENMPM1'] else ""
                
                sub_itm = p_data['SRSPM1'].strip() if p_data['SRSPM1'] else ""
                if len(sub_itm) > 2:
                    sub_itm = sub_itm[:2]

                itm_cls = p_data['ITCPM1'].strip() if p_data['ITCPM1'] else ""
                if len(itm_cls) > 2:
                    itm_cls = itm_cls[:2]

                itm_srs = str(p_data['PWRPM1']).strip() if p_data.get('PWRPM1') is not None else ""
                if len(itm_srs) > 3:
                    itm_srs = itm_srs[:3]

                disc_cde = str(p_data['DPCPM1']).strip() if p_data.get('DPCPM1') is not None else ""
                if len(disc_cde) > 3:
                    disc_cde = disc_cde[:3]

                whs = p_data['WHSPM1'].strip() if p_data['WHSPM1'] else ""
                if len(whs) > 3:
                    whs = whs[:3]

                spare_part = {
                    "company": "99",
                    "item_no": item_no,
                    "thai_name_line1": thai_name.encode('utf-8', errors='ignore').decode('utf-8'),
                    "thai_name_line2": "",
                    "eng_name_line1": eng_name.encode('utf-8', errors='ignore').decode('utf-8'),
                    "eng_name_line2": "",
                    
                    "unit_name_th1": p_data['UT1PM1'].strip() if p_data['UT1PM1'] else "",
                    "unit_name_th2": p_data['UT2PM1'].strip() if p_data['UT2PM1'] else "",
                    "unit_name_th3": "",
                    "unit_name_en1": p_data['UE1PM1'].strip() if p_data['UE1PM1'] else "",
                    "unit_name_en2": p_data['UE2PM1'].strip() if p_data['UE2PM1'] else "",
                    "unit_name_en3": "",
                    
                    "conv_qty1": float(p_data['CVTPM1']) if p_data.get('CVTPM1') is not None else 1.0,
                    "conv_qty2": 1.0,
                    
                    "std_cost1": float(p_data['UC1PM1']) if p_data.get('UC1PM1') is not None else 0.0,
                    "std_cost2": float(p_data['UC2PM1']) if p_data.get('UC2PM1') is not None else 0.0,
                    "std_cost3": 0.0,
                    
                    "avg_cost1": float(p_data['UF1PM1']) if p_data.get('UF1PM1') is not None else 0.0,
                    "avg_cost2": float(p_data['UF2PM1']) if p_data.get('UF2PM1') is not None else 0.0,
                    "avg_cost3": 0.0,
                    
                    "price1": float(p_data['UP1PM1']) if p_data.get('UP1PM1') is not None else 0.0,
                    "price2": float(p_data['UP2PM1']) if p_data.get('UP2PM1') is not None else 0.0,
                    "price3": 0.0,
                    
                    "crit_stock1": int(p_data['FAMPM1']) if p_data.get('FAMPM1') is not None else 0,
                    "crit_stock2": 0,
                    "crit_stock3": 0,
                    "def_whs": whs,
                    
                    "pct_commission": 0.0,
                    "discount_code": disc_cde,
                    "bom_level": 0,
                    "cal_depreciation": p_data['GEAPM1'].strip() if p_data['GEAPM1'] else "N",
                    "depreciation_years": int(p_data['CASPM1']) if p_data.get('CASPM1') is not None else 0,
                    
                    "item_class": itm_cls,
                    "sub_item_class": sub_itm,
                    "item_series": itm_srs,
                    "acc_code": p_data['ACCPM1'].strip() if p_data['ACCPM1'] else "",
                    
                    "lot_process": p_data['ITSPM1'].strip() if p_data['ITSPM1'] and p_data['ITSPM1'].strip() in ('Y', 'N') else "N",
                    "lot_calculation_method": "1",
                    "update_stock": p_data['STKPM1'].strip() if p_data['STKPM1'] and p_data['STKPM1'].strip() in ('Y', 'N') else "Y",
                    
                    "frame_format": "",
                    "model_group": "",
                    "item_type": "S",  # Spare part
                    "status": p_data['STSPM1'].strip() if p_data['STSPM1'] else "A",
                    "created_by": "AS400_MIGRATE"
                }
                
                if spare_part['cal_depreciation'] not in ('Y', 'N'):
                    spare_part['cal_depreciation'] = 'N'
                    
                products_to_insert.append(spare_part)
                spare_part_count += 1
                
            con.close()
            print(f"Loaded {spare_part_count} spare parts from Firebird MT_ERPPM1.")
        except Exception as fbx:
            print(f"Could not connect to Firebird or fetch legacy spare parts: {fbx}")

        # 3. Batch insert into PostgreSQL setup_products under iszdta schema
        print(f"\nInserting {len(products_to_insert)} products/materials into iszdta.setup_products...")
        
        # We can write objects in batches
        batch = []
        batch_size = 1000
        for i, p in enumerate(products_to_insert, 1):
            batch.append(SetupProduct(**p))
            if len(batch) >= batch_size:
                db_session.add_all(batch)
                db_session.commit()
                print(f"  [OK] Inserted {i} records...")
                batch = []
        if batch:
            db_session.add_all(batch)
            db_session.commit()
            print(f"  [OK] Inserted all {len(products_to_insert)} records successfully!")
            
    except Exception as e:
        print("Product import failed:", e)
        db_session.rollback()
    finally:
        db_session.close()

if __name__ == "__main__":
    import_iszdta_products()
