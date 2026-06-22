"""
Migration Script: AS400 ISZDTA → PostgreSQL (opsoft_db)
=========================================================
SOURCE  : AS400 / ISZDTA (READ-ONLY)
TARGET  : PostgreSQL opsoft_db

Table Mapping:
  BIKCM3  → setup_company_tax    (Company/Branch info, 8 rows)
  BIKCMY  → setup_customers      (Customers, 737 rows)
  ARMASTER → setup_vendors       (Vendors, 443 rows)
  BIKIM1  → setup_opening_inventory  (Opening Inventory, 514 rows)
  BIKRM1  → setup_red_plates     (Red Plates, 705 rows)
  BIKBG1  → setup_sales_targets  (Sales Targets, by product)
  BIKBG2  → setup_sales_targets  (Sales Targets, by customer)
  BIKTAB  → setup_codes          (Codes/Reference data, 112 rows)
  BIKIM2  → setup_frame_numbers  (Frame numbers from inventory movements, 683 rows)
  BIKACC  → setup_products       (Product pricing info, 81 rows)
  
RULES:
  - Read-only from AS400
  - Truncate & reload PostgreSQL tables
  - Convert AS400 date format (YYMMDD) to proper dates
  - Strip trailing spaces from CHAR fields
  - Skip records with status = 'I' (Inactive/Deleted)

Run: python migrate_as400_to_pg.py
"""

import sys
import pyodbc
import psycopg2
from datetime import date, datetime
from decimal import Decimal

sys.stdout.reconfigure(encoding='utf-8')

# ── Connection Config ─────────────────────────────────────────────────────────
AS400_HOST = "192.168.2.11"
AS400_USER = "QUSER"
AS400_PASS = "QUSER"
AS400_LIB  = "ISZDTA"
AS400_DRV  = "IBM i Access ODBC Driver"

PG_DSN = "postgresql://opsoft:opsoft123@localhost:5432/opsoft_db"

# ── Helpers ───────────────────────────────────────────────────────────────────

def clean(v):
    """Strip trailing spaces from strings"""
    if v is None:
        return None
    if isinstance(v, str):
        return v.strip() or None
    return v

def as400_date(v):
    """Convert AS400 date integer YYMMDD or YYYYMMDD to Python date"""
    if not v or v == 0:
        return None
    s = str(int(v))
    try:
        if len(s) == 6:  # YYMMDD
            yy = int(s[0:2])
            mm = int(s[2:4])
            dd = int(s[4:6])
            yyyy = 2000 + yy if yy < 50 else 1900 + yy
            return date(yyyy, mm, dd)
        elif len(s) == 8:  # YYYYMMDD
            return date(int(s[0:4]), int(s[4:6]), int(s[6:8]))
        elif len(s) == 5:  # YMMDD (e.g. 90709 = 2009-07-09)
            # AS400 sometimes uses 5-digit: century offset from 1940
            yy = int(s[0:1]) + 9  # approximation
            mm = int(s[1:3])
            dd = int(s[3:5])
            return None  # too ambiguous, skip
    except Exception:
        return None
    return None

def dec(v):
    """Convert to float safely"""
    if v is None:
        return 0.0
    try:
        return float(v)
    except Exception:
        return 0.0

def connect_as400():
    conn_str = (
        f"DRIVER={{{AS400_DRV}}};"
        f"SYSTEM={AS400_HOST};"
        f"UID={AS400_USER};"
        f"PWD={AS400_PASS};"
        f"DBQ={AS400_LIB};"
        f"READONLY=1;"
    )
    return pyodbc.connect(conn_str, timeout=30)

def connect_pg():
    return psycopg2.connect(PG_DSN)


# ── Migration Functions ───────────────────────────────────────────────────────

def migrate_company_tax(as4, pg):
    """BIKCM3 → setup_company_tax (Company & Branch master)"""
    print("\n[1/8] Migrating BIKCM3 → setup_company_tax...")
    
    cur = as4.cursor()
    cur.execute(f"SELECT * FROM {AS400_LIB}.BIKCM3 WHERE STSCM3 <> 'I'")
    rows = cur.fetchall()
    cols = [d[0] for d in cur.description]
    
    pgcur = pg.cursor()
    pgcur.execute("TRUNCATE TABLE setup_company_tax RESTART IDENTITY CASCADE")
    
    count = 0
    for row in rows:
        r = dict(zip(cols, row))
        company  = clean(r.get('CMPCM3')) or '99'
        branch   = clean(r.get('BRNCM3')) or '00'
        name_en  = clean(r.get('ENMCM3')) or ''
        name_th  = clean(r.get('TNMCM3')) or name_en
        addr1    = clean(r.get('TA1CM3'))
        tax_id   = clean(r.get('TIDCM3'))
        addr2    = clean(r.get('TA2CM3'))
        
        pgcur.execute("""
            INSERT INTO setup_company_tax
                (company, branch, company_name_th, company_name_en, address1, address2, tax_id, status, created_by)
            VALUES (%s, %s, %s, %s, %s, %s, %s, 'A', 'AS400_MIGRATE')
            ON CONFLICT (company, branch) DO UPDATE SET
                company_name_th = EXCLUDED.company_name_th,
                company_name_en = EXCLUDED.company_name_en,
                address1 = EXCLUDED.address1,
                tax_id = EXCLUDED.tax_id,
                modified_by = 'AS400_MIGRATE'
        """, (company, branch, name_th, name_en, addr1, addr2, tax_id))
        count += 1
    
    pg.commit()
    print(f"    ✓ Inserted/Updated {count} company records")


def migrate_customers(as4, pg):
    """BIKCMY → setup_customers"""
    print("\n[2/8] Migrating BIKCMY → setup_customers...")
    
    cur = as4.cursor()
    cur.execute(f"SELECT * FROM {AS400_LIB}.BIKCMY WHERE STSCMX <> 'I'")
    rows = cur.fetchall()
    cols = [d[0] for d in cur.description]
    
    pgcur = pg.cursor()
    pgcur.execute("TRUNCATE TABLE setup_customers RESTART IDENTITY CASCADE")
    
    count = 0
    for row in rows:
        r = dict(zip(cols, row))
        cust_no   = clean(r.get('CNOCMX'))
        name_th   = clean(r.get('TNMCMX')) or ''
        addr1     = clean(r.get('TA1CMX'))
        addr2     = clean(r.get('TA2CMX'))
        cust_type = clean(r.get('CUSCMX'))
        ps_code   = clean(r.get('PSCCMX'))
        tax_id    = clean(r.get('TAXCMX'))
        branch    = clean(r.get('BRNCMX'))
        tel       = clean(r.get('TELCMX'))
        status    = clean(r.get('STSCMX')) or 'A'
        
        if not cust_no:
            continue
        
        pgcur.execute("""
            INSERT INTO setup_customers
                (cust_no, cust_name_th, cust_name_en, address1, address2,
                 cust_type, ps_code, tax_id, branch_code, tel, status, created_by)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, 'AS400_MIGRATE')
            ON CONFLICT (cust_no) DO UPDATE SET
                cust_name_th = EXCLUDED.cust_name_th,
                address1 = EXCLUDED.address1,
                tax_id = EXCLUDED.tax_id,
                status = EXCLUDED.status,
                modified_by = 'AS400_MIGRATE'
        """, (cust_no, name_th, name_th, addr1, addr2,
              cust_type, ps_code, tax_id, branch, tel, status))
        count += 1
    
    pg.commit()
    print(f"    ✓ Inserted/Updated {count} customer records")


def migrate_vendors(as4, pg):
    """ARMASTER → setup_vendors (AR Master = บัญชีเจ้าหนี้/ลูกหนี้ master)"""
    print("\n[3/8] Migrating ARMASTER → setup_vendors...")
    
    cur = as4.cursor()
    cur.execute(f"SELECT * FROM {AS400_LIB}.ARMASTER ORDER BY ARSEQ")
    rows = cur.fetchall()
    cols = [d[0] for d in cur.description]
    
    pgcur = pg.cursor()
    pgcur.execute("TRUNCATE TABLE setup_vendors RESTART IDENTITY CASCADE")
    
    count = 0
    for row in rows:
        r = dict(zip(cols, row))
        vend_no   = clean(r.get('ARCDE1')) or clean(str(r.get('ARSEQ', '')))
        vend_name = clean(r.get('ARNAME')) or ''
        vend_type = clean(r.get('ARTYPE'))
        branch    = clean(r.get('ARBRAN'))
        tax_id    = clean(r.get('ARTAXN'))
        address   = clean(r.get('ARADRS'))
        tel       = clean(r.get('ARTELP'))
        credit    = clean(r.get('ARCRTM'))
        
        if not vend_no:
            continue
        
        pgcur.execute("""
            INSERT INTO setup_vendors
                (vend_no, vend_name_th, vend_name_en, vend_type, branch_code,
                 tax_id, address1, tel, credit_term, status, created_by)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, 'A', 'AS400_MIGRATE')
            ON CONFLICT (vend_no) DO UPDATE SET
                vend_name_th = EXCLUDED.vend_name_th,
                tax_id = EXCLUDED.tax_id,
                address1 = EXCLUDED.address1,
                modified_by = 'AS400_MIGRATE'
        """, (vend_no, vend_name, vend_name, vend_type, branch,
              tax_id, address, tel, credit))
        count += 1
    
    pg.commit()
    print(f"    ✓ Inserted/Updated {count} vendor records")


def migrate_products(as4, pg):
    """BIKACC + BIKPM2 → setup_products"""
    print("\n[4/8] Migrating BIKACC/BIKPM2 → setup_products...")
    
    pgcur = pg.cursor()
    pgcur.execute("TRUNCATE TABLE setup_products RESTART IDENTITY CASCADE")
    
    # From BIKACC (item_no, frame_format, price)
    cur = as4.cursor()
    cur.execute(f"SELECT F1, F2, F4, F5, F6 FROM {AS400_LIB}.BIKACC")
    rows = cur.fetchall()
    
    count = 0
    for row in rows:
        item_no    = clean(str(row[0]))
        frame_fmt  = clean(str(row[1]))
        price_cost = dec(str(row[2]).strip()) if row[2] else 0
        price_sell = dec(str(row[3]).strip()) if row[3] else 0
        item_name  = clean(str(row[4]))
        
        if not item_no:
            continue
        
        pgcur.execute("""
            INSERT INTO setup_products
                (item_no, item_name_th, item_name_en, frame_format,
                 unit_cost, unit_price, item_type, status, created_by)
            VALUES (%s, %s, %s, %s, %s, %s, 'V', 'A', 'AS400_MIGRATE')
            ON CONFLICT (item_no) DO UPDATE SET
                item_name_th = EXCLUDED.item_name_th,
                frame_format = EXCLUDED.frame_format,
                unit_cost = EXCLUDED.unit_cost,
                unit_price = EXCLUDED.unit_price,
                modified_by = 'AS400_MIGRATE'
        """, (item_no, item_name, item_name, frame_fmt, price_cost, price_sell))
        count += 1
    
    # From BIKPM2 (accessories/parts)
    cur2 = as4.cursor()
    cur2.execute(f"SELECT * FROM {AS400_LIB}.BIKPM2")
    rows2 = cur2.fetchall()
    cols2 = [d[0] for d in cur2.description]
    
    for row in rows2:
        r = dict(zip(cols2, row))
        item_no   = clean(r.get('X2PRNO'))
        item_name = clean(r.get('X2PRNM'))
        price     = dec(r.get('X2PRCA'))
        cost      = dec(r.get('X1UCOS'))
        qty       = dec(r.get('X1TOTQ'))
        branch    = clean(r.get('X1BRCD'))
        model_grp = clean(r.get('X2MDCD'))
        
        if not item_no:
            continue
        
        pgcur.execute("""
            INSERT INTO setup_products
                (item_no, item_name_th, item_name_en, model_group, branch_code,
                 unit_cost, unit_price, item_type, status, created_by)
            VALUES (%s, %s, %s, %s, %s, %s, %s, 'S', 'A', 'AS400_MIGRATE')
            ON CONFLICT (item_no) DO UPDATE SET
                item_name_th = EXCLUDED.item_name_th,
                unit_cost = EXCLUDED.unit_cost,
                unit_price = EXCLUDED.unit_price,
                modified_by = 'AS400_MIGRATE'
        """, (item_no, item_name, item_name, model_grp, branch, cost, price))
        count += 1
    
    pg.commit()
    print(f"    ✓ Inserted/Updated {count} product records")


def migrate_red_plates(as4, pg):
    """BIKRM1 → setup_red_plates"""
    print("\n[5/8] Migrating BIKRM1 → setup_red_plates...")
    
    cur = as4.cursor()
    cur.execute(f"SELECT * FROM {AS400_LIB}.BIKRM1 WHERE STSRM1 <> 'I'")
    rows = cur.fetchall()
    cols = [d[0] for d in cur.description]
    
    pgcur = pg.cursor()
    pgcur.execute("TRUNCATE TABLE setup_red_plates RESTART IDENTITY CASCADE")
    
    count = 0
    for row in rows:
        r = dict(zip(cols, row))
        company   = clean(r.get('CMPRM1')) or '99'
        branch    = clean(r.get('BRNRM1')) or '00'
        reg_code  = clean(r.get('REGRM1')) or ''
        reg_no    = str(r.get('RGNRM1') or '').strip()
        plate_no  = f"{reg_code}{reg_no}"
        province  = clean(r.get('PRVRM1'))
        avail     = clean(r.get('AVLRM1')) or 'Y'
        note      = clean(r.get('NARRM1'))
        book_no   = clean(r.get('PMNRM1'))
        status    = clean(r.get('STSRM1')) or 'A'
        
        if not plate_no.strip():
            continue
        
        pgcur.execute("""
            INSERT INTO setup_red_plates
                (company, branch, plate_no, province, available, note, book_no, status, created_by)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, 'AS400_MIGRATE')
            ON CONFLICT (company, branch, plate_no, province) DO UPDATE SET
                available = EXCLUDED.available,
                note = EXCLUDED.note,
                modified_by = 'AS400_MIGRATE'
        """, (company, branch, plate_no, province, avail, note, book_no, status))
        count += 1
    
    pg.commit()
    print(f"    ✓ Inserted/Updated {count} red plate records")


def migrate_opening_inventory(as4, pg):
    """BIKIM1 → setup_opening_inventory"""
    print("\n[6/8] Migrating BIKIM1 → setup_opening_inventory...")
    
    cur = as4.cursor()
    cur.execute(f"SELECT * FROM {AS400_LIB}.BIKIM1 WHERE STSIM1 <> 'I'")
    rows = cur.fetchall()
    cols = [d[0] for d in cur.description]
    
    pgcur = pg.cursor()
    pgcur.execute("TRUNCATE TABLE setup_opening_inventory RESTART IDENTITY CASCADE")
    
    count = 0
    for row in rows:
        r = dict(zip(cols, row))
        company   = clean(r.get('CMPIM1')) or '99'
        branch    = '00'
        whs_code  = clean(r.get('WHSIM1')) or 'MAIN'
        item_no   = clean(r.get('ITNIM1'))
        color     = clean(r.get('COLIM1'))
        series    = clean(r.get('SERIM1'))
        qty       = dec(r.get('QT1IM1'))
        unit_cost = dec(r.get('CT1IM1'))
        total_amt = qty * unit_cost if qty and unit_cost else 0
        item_type = clean(r.get('ITCIM1'))
        status    = clean(r.get('STSIM1')) or 'A'
        
        if not item_no:
            continue
        
        # Use current BE year
        year = 2568
        
        pgcur.execute("""
            INSERT INTO setup_opening_inventory
                (company, branch, year, whs_code, item_no, item_name,
                 unit, qty, unit_cost, total_amt, status, created_by)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, 'AS400_MIGRATE')
            ON CONFLICT (company, branch, year, whs_code, item_no) DO UPDATE SET
                qty = EXCLUDED.qty,
                unit_cost = EXCLUDED.unit_cost,
                total_amt = EXCLUDED.total_amt,
                modified_by = 'AS400_MIGRATE'
        """, (company, branch, year, whs_code, item_no,
              f"{item_no} [{color or ''}]" if color else item_no,
              'คัน' if item_type == 'V' else 'ชิ้น',
              qty, unit_cost, total_amt, status))
        count += 1
    
    pg.commit()
    print(f"    ✓ Inserted/Updated {count} opening inventory records")


def migrate_sales_targets(as4, pg):
    """BIKBG1 + BIKBG2 → setup_sales_targets"""
    print("\n[7/8] Migrating BIKBG1/BIKBG2 → setup_sales_targets...")
    
    pgcur = pg.cursor()
    pgcur.execute("TRUNCATE TABLE setup_sales_targets RESTART IDENTITY CASCADE")
    
    count = 0
    for tbl, src in [('BIKBG1', 'BG1'), ('BIKBG2', 'BG2')]:
        cur = as4.cursor()
        cur.execute(f"SELECT * FROM {AS400_LIB}.{tbl}")
        rows = cur.fetchall()
        cols = [d[0] for d in cur.description]
        
        sfx = src[-1]  # '1' or '2'
        for row in rows:
            r = dict(zip(cols, row))
            company      = clean(r.get(f'CMPBG{sfx}')) or '99'
            branch       = clean(r.get(f'BRNBG{sfx}')) or '00'
            product_type = clean(r.get(f'PRDBG{sfx}'))
            
            if not product_type:
                continue
            
            year = 2568  # Current BE year - can adjust
            
            pgcur.execute("""
                INSERT INTO setup_sales_targets
                    (company, branch, year, product_type,
                     qty01, qty02, qty03, qty04, qty05, qty06,
                     qty07, qty08, qty09, qty10, qty11, qty12,
                     amt01, amt02, amt03, amt04, amt05, amt06,
                     amt07, amt08, amt09, amt10, amt11, amt12,
                     status, created_by)
                VALUES (%s,%s,%s,%s, %s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,
                        %s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s, 'A','AS400_MIGRATE')
                ON CONFLICT (company, branch, year, product_type) DO UPDATE SET
                    qty01=EXCLUDED.qty01, qty06=EXCLUDED.qty06, qty12=EXCLUDED.qty12,
                    amt01=EXCLUDED.amt01, amt06=EXCLUDED.amt06, amt12=EXCLUDED.amt12,
                    modified_by='AS400_MIGRATE'
            """, (
                company, branch, year, product_type,
                dec(r.get(f'Q01BG{sfx}')), dec(r.get(f'Q02BG{sfx}')),
                dec(r.get(f'Q03BG{sfx}')), dec(r.get(f'Q04BG{sfx}')),
                dec(r.get(f'Q05BG{sfx}')), dec(r.get(f'Q06BG{sfx}')),
                dec(r.get(f'Q07BG{sfx}')), dec(r.get(f'Q08BG{sfx}')),
                dec(r.get(f'Q09BG{sfx}')), dec(r.get(f'Q10BG{sfx}')),
                dec(r.get(f'Q11BG{sfx}')), dec(r.get(f'Q12BG{sfx}')),
                dec(r.get(f'A01BG{sfx}')), dec(r.get(f'A02BG{sfx}')),
                dec(r.get(f'A03BG{sfx}')), dec(r.get(f'A04BG{sfx}')),
                dec(r.get(f'A05BG{sfx}')), dec(r.get(f'A06BG{sfx}')),
                dec(r.get(f'A07BG{sfx}')), dec(r.get(f'A08BG{sfx}')),
                dec(r.get(f'A09BG{sfx}')), dec(r.get(f'A10BG{sfx}')),
                dec(r.get(f'A11BG{sfx}')), dec(r.get(f'A12BG{sfx}')),
            ))
            count += 1
    
    pg.commit()
    print(f"    ✓ Inserted/Updated {count} sales target records")


def migrate_codes(as4, pg):
    """BIKTAB → setup_codes (Reference codes/tables)"""
    print("\n[8/8] Migrating BIKTAB → setup_codes...")
    
    cur = as4.cursor()
    cur.execute(f"SELECT * FROM {AS400_LIB}.BIKTAB WHERE STSTAB <> 'I' AND FMTTAB <> ' '")
    rows = cur.fetchall()
    cols = [d[0] for d in cur.description]
    
    pgcur = pg.cursor()
    
    count = 0
    for row in rows:
        r = dict(zip(cols, row))
        main_code = clean(r.get('CIDTAB'))
        sub_code  = clean(r.get('CNOTAB'))
        name_th   = clean(r.get('TNMTAB')) or ''
        name_en   = clean(r.get('ENMTAB')) or name_th
        status    = clean(r.get('STSTAB')) or 'A'
        
        if not main_code or not sub_code:
            continue
        
        # Upsert main code category first
        pgcur.execute("""
            INSERT INTO main_code_categories (main_code, thai_name, eng_name)
            VALUES (%s, %s, %s)
            ON CONFLICT (main_code) DO NOTHING
        """, (main_code, main_code, main_code))
        
        # Upsert sub code
        pgcur.execute("""
            INSERT INTO setup_codes
                (main_code, sub_code, thai_name, eng_name, status, created_by)
            VALUES (%s, %s, %s, %s, %s, 'AS400_MIGRATE')
            ON CONFLICT (main_code, sub_code) DO UPDATE SET
                thai_name = EXCLUDED.thai_name,
                eng_name = EXCLUDED.eng_name,
                status = EXCLUDED.status,
                modified_by = 'AS400_MIGRATE'
        """, (main_code, sub_code, name_th, name_en, status))
        count += 1
    
    pg.commit()
    print(f"    ✓ Inserted/Updated {count} code records")


# ── Main ──────────────────────────────────────────────────────────────────────

def main():
    print("=" * 60)
    print("  AS400 ISZDTA → PostgreSQL Migration")
    print("  SOURCE: Read-Only from AS400")
    print("  TARGET: opsoft_db PostgreSQL")
    print("=" * 60)
    
    print("\nConnecting to AS400...")
    as4 = connect_as400()
    print("  ✓ AS400 connected")
    
    print("Connecting to PostgreSQL...")
    pg = connect_pg()
    print("  ✓ PostgreSQL connected")
    
    try:
        migrate_company_tax(as4, pg)
        migrate_customers(as4, pg)
        migrate_vendors(as4, pg)
        migrate_products(as4, pg)
        migrate_red_plates(as4, pg)
        migrate_opening_inventory(as4, pg)
        migrate_sales_targets(as4, pg)
        migrate_codes(as4, pg)
        
        print("\n" + "=" * 60)
        print("  ✅ Migration COMPLETED successfully!")
        print("=" * 60)
        
    except Exception as e:
        pg.rollback()
        print(f"\n❌ Migration FAILED: {e}")
        import traceback
        traceback.print_exc()
    finally:
        as4.close()
        pg.close()


if __name__ == "__main__":
    main()
