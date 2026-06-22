import psycopg2
from datetime import datetime, date

PG_DSN = "postgresql://opsoft:opsoft123@localhost:5432/opsoft_db"

def parse_as400_date(v):
    if not v:
        return None
    try:
        s = str(int(v)).strip()
        if len(s) == 6:  # YYMMDD
            yy = int(s[0:2])
            mm = int(s[2:4])
            dd = int(s[4:6])
            yyyy = 2000 + yy if yy < 50 else 1900 + yy
            return date(yyyy, mm, dd)
        elif len(s) == 8: # YYYYMMDD
            return date(int(s[0:4]), int(s[4:6]), int(s[6:8]))
    except Exception:
        return None
    return None

def populate():
    print("Connecting to PostgreSQL...")
    conn = psycopg2.connect(PG_DSN)
    cur = conn.cursor()
    
    print("Truncating iszdta.setup_frame_numbers...")
    cur.execute('TRUNCATE TABLE iszdta.setup_frame_numbers')
    
    # Query BIKIM2 and join with setup_products and BIKCDE
    query = """
        SELECT 
            TRIM(b."CMPIM2") AS company,
            TRIM(COALESCE(b."BRNIM2", '00')) AS branch,
            TRIM(b."SERIM2") AS frame_no,
            TRIM(b."ITNIM2") AS item_no,
            p."thai_name_line1" AS model_name,
            TRIM(b."COLIM2") AS color_code,
            c."TNMCDE" AS color_name,
            b."IDTIM2" AS receive_date_int,
            b."STSIM2" AS status
        FROM iszdta."BIKIM2" b
        LEFT JOIN iszdta."setup_products" p 
          ON TRIM(p."item_no") = TRIM(b."ITNIM2") 
         AND TRIM(p."company") = TRIM(b."CMPIM2")
        LEFT JOIN iszdta."BIKCDE" c 
          ON TRIM(c."CIDCDE") = 'IC' 
         AND TRIM(c."CNOCDE") = TRIM(b."COLIM2")
        WHERE b."STSIM2" <> 'I'
          AND b."SERIM2" IS NOT NULL
          AND TRIM(b."SERIM2") <> ''
    """
    
    print("Fetching data from iszdta.BIKIM2...")
    cur.execute(query)
    rows = cur.fetchall()
    print(f"Found {len(rows)} frame number records in BIKIM2.")
    
    inserted = 0
    for r in rows:
        company, branch, frame_no, item_no, model_name, color_code, color_name, receive_date_int, status = r
        
        # Clean inputs
        if not branch:
            branch = '00'
            
        rec_date = parse_as400_date(receive_date_int)
        
        # Check if color name is empty, format with color code
        if color_code and not color_name:
            color_name = f"Color {color_code}"
            
        cur.execute("""
            INSERT INTO iszdta.setup_frame_numbers
                (company, branch, frame_no, item_no, model_name, color_code, color_name, receive_date, allocated, sold, status, created_by)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, 'N', 'N', %s, 'AS400_MIGRATE')
            ON CONFLICT (company, branch, frame_no) DO UPDATE SET
                item_no = EXCLUDED.item_no,
                model_name = EXCLUDED.model_name,
                color_code = EXCLUDED.color_code,
                color_name = EXCLUDED.color_name,
                receive_date = EXCLUDED.receive_date,
                modified_by = 'AS400_MIGRATE'
        """, (company, branch, frame_no, item_no, model_name, color_code, color_name, rec_date, status))
        inserted += 1
        
    conn.commit()
    print(f"Successfully populated {inserted} records into iszdta.setup_frame_numbers!")
    conn.close()

if __name__ == "__main__":
    populate()
