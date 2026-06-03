import sys
import os
import fdb
from datetime import datetime
from sqlalchemy.orm import Session

# Add parent to path
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
sys.path.insert(0, "c:/opSoft/backend")

from app.database import engine, Base
from app.models import SetupProduct

fdb.load_api(r"C:\Program Files\Firebird\Firebird_2_5\bin\fbclient.dll")

def import_products():
    # Ensure tables exist
    Base.metadata.create_all(bind=engine)
    
    try:
        # 1. Connect to Firebird
        con = fdb.connect(
            dsn='localhost:c:/opSoft/database/ERP_DB.FDB',
            user='SYSDBA',
            password='masterkey',
            charset='TIS620'
        )
        print("Connected to Firebird database.")
        cur = con.cursor()
        
        # 2. Fetch all Products
        print("Fetching legacy products (MT_ERPPM1)...")
        cur.execute("SELECT * FROM MT_ERPPM1")
        cols = [col[0] for col in cur.description]
        legacy_products = cur.fetchall()
        print(f"Found {len(legacy_products)} products.")
        
        products_to_insert = []
        for p_row in legacy_products:
            p_data = dict(zip(cols, p_row))
            
            item_no = p_data['ITNPM1'].strip() if p_data['ITNPM1'] else ""
            if not item_no:
                continue
                
            # Map columns to SetupProduct fields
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

            product = {
                "company": "99", # fallback company
                "item_no": item_no,
                "thai_name_line1": p_data['TNMPM1'].strip() if p_data['TNMPM1'] else "",
                "thai_name_line2": "",
                "eng_name_line1": p_data['ENMPM1'].strip() if p_data['ENMPM1'] else "",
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
                "lot_calculation_method": "1", # default FIFO
                "update_stock": p_data['STKPM1'].strip() if p_data['STKPM1'] and p_data['STKPM1'].strip() in ('Y', 'N') else "Y",
                
                "status": p_data['STSPM1'].strip() if p_data['STSPM1'] else "A",
                "created_by": "IMPORT"
            }
            
            # Clean up cal_depreciation if it's not Y/N
            if product['cal_depreciation'] not in ('Y', 'N'):
                product['cal_depreciation'] = 'N'
                
            # Clean up TIS620/Windows-874 encoding garbage in text fields if any
            for text_field in ['thai_name_line1', 'unit_name_th1', 'unit_name_th2']:
                val = product[text_field]
                if val:
                    # Let's replace raw invalid characters that might crash frontend
                    product[text_field] = val.encode('utf-8', errors='ignore').decode('utf-8')

            products_to_insert.append(product)
            
        con.close()
        
        # 3. Insert into PostgreSQL
        with Session(engine) as db:
            print("\nClearing existing PostgreSQL setup_products records...")
            db.query(SetupProduct).delete()
            db.commit()
            
            print(f"Inserting {len(products_to_insert)} products into PostgreSQL...")
            for p in products_to_insert:
                db.add(SetupProduct(**p))
                
            db.commit()
            print("Product database migration completed successfully!")
            
    except Exception as e:
        print("Migration failed:", e)

if __name__ == "__main__":
    import_products()
