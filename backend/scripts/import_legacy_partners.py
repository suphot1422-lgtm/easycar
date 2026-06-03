import sys
import os
import fdb
from datetime import datetime
from sqlalchemy.orm import Session

# Add parent to path
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
sys.path.insert(0, "c:/opSoft/backend")

from app.database import engine, Base
from app.models import SetupVendor, SetupCustomer

fdb.load_api(r"C:\Program Files\Firebird\Firebird_2_5\bin\fbclient.dll")

def import_partners():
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
        
        # 2. Fetch all Vendors
        print("Fetching legacy vendors (MT_ERPVM1 & MT_ERPVMA)...")
        cur.execute("SELECT * FROM MT_ERPVM1")
        vendor_cols = [col[0] for col in cur.description]
        legacy_vendors = cur.fetchall()
        print(f"Found {len(legacy_vendors)} vendors.")
        
        vendors_to_insert = []
        for v_row in legacy_vendors:
            v_data = dict(zip(vendor_cols, v_row))
            vno = v_data['VNOVM1'].strip()
            
            # Fetch addresses for this vendor
            cur.execute("SELECT LNKVMA, TA1VMA, TA2VMA, ZIPVMA, TELVMA FROM MT_ERPVMA WHERE VNOVMA = ?", (v_data['VNOVM1'],))
            addr_cols = [col[0] for col in cur.description]
            addr_rows = cur.fetchall()
            
            addr_map = {}
            for a_row in addr_rows:
                a_data = dict(zip(addr_cols, a_row))
                lnk = a_data['LNKVMA'].strip() if a_data['LNKVMA'] else ""
                addr_map[lnk] = a_data
                
            a1 = addr_map.get('1', {})
            a2 = addr_map.get('2', {})
            a3 = addr_map.get('3', {})
            
            # Map to SetupVendor model
            vendor = {
                "company": "99", # standard fallback
                "branch": "9900", # default central branch
                "vend_no": vno,
                "vend_name_th": v_data['TNMVM1'].strip() if v_data['TNMVM1'] else "",
                "vend_name_en": v_data['ENMVM1'].strip() if v_data['ENMVM1'] else "",
                
                "addr1_line1": a1.get('TA1VMA', '').strip() if a1.get('TA1VMA') else "",
                "addr1_line2": a1.get('TA2VMA', '').strip() if a1.get('TA2VMA') else "",
                "addr1_line3": "",
                "zip_code1": a1.get('ZIPVMA', '').strip() if a1.get('ZIPVMA') else "",
                "tel_no1": a1.get('TELVMA', '').strip() if a1.get('TELVMA') else "",
                
                "addr2_line1": a2.get('TA1VMA', '').strip() if a2.get('TA1VMA') else "",
                "addr2_line2": a2.get('TA2VMA', '').strip() if a2.get('TA2VMA') else "",
                "addr2_line3": "",
                "zip_code2": a2.get('ZIPVMA', '').strip() if a2.get('ZIPVMA') else "",
                "tel_no2": a2.get('TELVMA', '').strip() if a2.get('TELVMA') else "",
                
                "addr3_line1": a3.get('TA1VMA', '').strip() if a3.get('TA1VMA') else "",
                "addr3_line2": a3.get('TA2VMA', '').strip() if a3.get('TA2VMA') else "",
                "addr3_line3": "",
                "zip_code3": a3.get('ZIPVMA', '').strip() if a3.get('ZIPVMA') else "",
                "tel_no3": a3.get('TELVMA', '').strip() if a3.get('TELVMA') else "",
                
                "vend_type": v_data['VTPVM1'].strip() if v_data['VTPVM1'] else "",
                "tax_id": v_data['TAXVM1'].strip() if v_data['TAXVM1'] else "",
                "withholding_tax_type": v_data['TTXVM1'].strip() if v_data['TTXVM1'] else "",
                "type_income": v_data['TPIVM1'].strip() if v_data['TPIVM1'] else "",
                "pct_tax": float(v_data['PctTax_SET4']) if 'PctTax_SET4' in v_data and v_data['PctTax_SET4'] else 3.0, # fallback
                "bank_code": v_data['VIAVM1'].strip() if v_data['VIAVM1'] else "", # mapped
                "bank_acc_no": "",
                "acc_code": v_data['ACCVM1'].strip() if v_data['ACCVM1'] else "",
                "status": v_data['STSVM1'].strip() if v_data['STSVM1'] else "A",
                "created_by": "IMPORT"
            }
            # Fix pct_tax if withholding tax type is 53 or 3
            if v_data.get('TTXVM1') == '53':
                vendor['withholding_tax_type'] = '2' # ภงด 53
            elif v_data.get('TTXVM1') == '3':
                vendor['withholding_tax_type'] = '1' # ภงด 3
                
            vendors_to_insert.append(vendor)

        # 3. Fetch all Customers
        print("\nFetching legacy customers (MT_ERPCSM & MT_ERPCSMA)...")
        cur.execute("SELECT * FROM MT_ERPCSM")
        customer_cols = [col[0] for col in cur.description]
        legacy_customers = cur.fetchall()
        print(f"Found {len(legacy_customers)} customers.")
        
        customers_to_insert = []
        for c_row in legacy_customers:
            c_data = dict(zip(customer_cols, c_row))
            cust_no = str(c_data['CCNCSM'])
            
            # Fetch addresses for this customer
            cur.execute("SELECT LNKCSM, TA1CSM, TA2CSM, ZIPCSM, TELCSM FROM MT_ERPCSMA WHERE CCNCSM = ?", (c_data['CCNCSM'],))
            addr_cols = [col[0] for col in cur.description]
            addr_rows = cur.fetchall()
            
            addr_map = {}
            for a_row in addr_rows:
                a_data = dict(zip(addr_cols, a_row))
                lnk = a_data['LNKCSM'].strip() if a_data['LNKCSM'] else ""
                addr_map[lnk] = a_data
                
            a1 = addr_map.get('1', {})
            a2 = addr_map.get('2', {})
            a3 = addr_map.get('3', {})
            
            # Combine names
            fnm = c_data['FNMCSM'].strip() if c_data['FNMCSM'] else ""
            lnm = c_data['LNMCSM'].strip() if c_data['LNMCSM'] else ""
            full_name_th = f"{fnm} {lnm}".strip()
            
            customer = {
                "company": c_data['CMPCSM'].strip() if c_data['CMPCSM'] else "99",
                "branch": "9901" if c_data['BRNCSM'] and c_data['BRNCSM'].strip() == "99" else (c_data['BRNCSM'].strip() if c_data['BRNCSM'] else "9901"),
                "cust_no": cust_no,
                "cust_name_th": full_name_th,
                "cust_name_en": "",
                
                "addr1_th_line1": a1.get('TA1CSM', '').strip() if a1.get('TA1CSM') else "",
                "addr1_th_line2": a1.get('TA2CSM', '').strip() if a1.get('TA2CSM') else "",
                "zip_code1": a1.get('ZIPCSM', '').strip() if a1.get('ZIPCSM') else "",
                "tel_no1": a1.get('TELCSM', '').strip() if a1.get('TELCSM') else "",
                
                "addr2_th_line1": a2.get('TA1CSM', '').strip() if a2.get('TA1CSM') else "",
                "addr2_th_line2": a2.get('TA2CSM', '').strip() if a2.get('TA2CSM') else "",
                "zip_code2": a2.get('ZIPCSM', '').strip() if a2.get('ZIPCSM') else "",
                "tel_no2": a2.get('TELCSM', '').strip() if a2.get('TELCSM') else "",
                
                "addr3_th_line1": a3.get('TA1CSM', '').strip() if a3.get('TA1CSM') else "",
                "addr3_th_line2": a3.get('TA2CSM', '').strip() if a3.get('TA2CSM') else "",
                "zip_code3": a3.get('ZIPCSM', '').strip() if a3.get('ZIPCSM') else "",
                "tel_no3": a3.get('TELCSM', '').strip() if a3.get('TELCSM') else "",
                
                "cust_type": c_data['RELCSM'].strip() if c_data['RELCSM'] else "",
                "salesman_code": str(int(c_data['SALCSM'])) if c_data['SALCSM'] else "",
                "tax_id": c_data['CIDCSM'].strip() if c_data['CIDCSM'] else "",
                "acc_code": "113100", # default AR control account
                "status": c_data['STSCSM'].strip() if c_data['STSCSM'] else "A",
                "created_by": "IMPORT"
            }
            
            customers_to_insert.append(customer)
            
        con.close()
        
        # 4. Insert into PostgreSQL
        with Session(engine) as db:
            print("\nClearing existing PostgreSQL setup_vendors and setup_customers records...")
            db.query(SetupVendor).delete()
            db.query(SetupCustomer).delete()
            db.commit()
            
            print(f"Inserting {len(vendors_to_insert)} vendors into PostgreSQL...")
            for v in vendors_to_insert:
                db.add(SetupVendor(**v))
                
            print(f"Inserting {len(customers_to_insert)} customers into PostgreSQL...")
            for c in customers_to_insert:
                db.add(SetupCustomer(**c))
                
            db.commit()
            print("Database migration completed successfully!")
            
    except Exception as e:
        print("Migration failed:", e)

if __name__ == "__main__":
    import_partners()
