import psycopg2
from decimal import Decimal

PG_DSN = "postgresql://opsoft:opsoft123@localhost:5432/opsoft_db"

def populate():
    print("Connecting to PostgreSQL...")
    conn = psycopg2.connect(PG_DSN)
    cur = conn.cursor()
    
    print("Truncating iszdta.setup_opening_inventory...")
    cur.execute('TRUNCATE TABLE iszdta.setup_opening_inventory')
    
    # Query BIKIM1 and join with setup_products to fetch name and unit
    query = """
        SELECT 
            TRIM(b."CMPIM1") AS company,
            TRIM(COALESCE(b."BRDIM1", '00')) AS branch,
            TRIM(COALESCE(b."WHSIM1", 'MAIN')) AS whs_code,
            TRIM(b."ITNIM1") AS item_no,
            p."thai_name_line1" AS item_name,
            p."unit_name_th1" AS unit,
            b."QT1IM1" AS qty,
            b."CT1IM1" AS unit_cost,
            b."STSIM1" AS status
        FROM iszdta."BIKIM1" b
        LEFT JOIN iszdta."setup_products" p 
          ON TRIM(p."item_no") = TRIM(b."ITNIM1") 
         AND TRIM(p."company") = TRIM(b."CMPIM1")
        WHERE b."STSIM1" <> 'I'
    """
    
    print("Fetching data from iszdta.BIKIM1...")
    cur.execute(query)
    rows = cur.fetchall()
    print(f"Found {len(rows)} records in BIKIM1.")
    
    inserted = 0
    # Current BE Year is 2569 (2026)
    year = 2569
    
    for r in rows:
        company, branch, whs_code, item_no, item_name, unit, qty, unit_cost, status = r
        
        # Clean branch code (ensure it's not empty string)
        if not branch:
            branch = '00'
        if not whs_code:
            whs_code = 'MAIN'
            
        qty = float(qty) if qty is not None else 0.0
        unit_cost = float(unit_cost) if unit_cost is not None else 0.0
        total_amt = qty * unit_cost
        
        # Fallbacks for product info if setup_products doesn't have it
        if not item_name:
            item_name = item_no
        if not unit:
            unit = 'คัน' if len(item_no) <= 10 else 'ชิ้น' # vehicle vs spare parts heuristic
            
        cur.execute("""
            INSERT INTO iszdta.setup_opening_inventory
                (company, branch, year, whs_code, item_no, item_name, unit, qty, unit_cost, total_amt, status, created_by)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, 'AS400_MIGRATE')
            ON CONFLICT (company, branch, year, whs_code, item_no) DO UPDATE SET
                qty = EXCLUDED.qty,
                unit_cost = EXCLUDED.unit_cost,
                total_amt = EXCLUDED.total_amt,
                modified_by = 'AS400_MIGRATE'
        """, (company, branch, year, whs_code, item_no, item_name, unit, qty, unit_cost, total_amt, status))
        inserted += 1
        
    conn.commit()
    print(f"Successfully populated {inserted} records into iszdta.setup_opening_inventory!")
    conn.close()

if __name__ == "__main__":
    populate()
