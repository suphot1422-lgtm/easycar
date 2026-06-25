import psycopg2

PG_DSN = "postgresql://opsoft:opsoft123@localhost:5432/opsoft_db"
conn = psycopg2.connect(PG_DSN)
cur = conn.cursor()

try:
    cur.execute("""
        SELECT table_name 
        FROM information_schema.tables 
        WHERE table_schema = 'iszdta' 
        ORDER BY table_name
    """)
    tables = [row[0] for row in cur.fetchall()]
    print("Tables in iszdta:")
    for t in tables:
        if t.startswith("BIK") or "tax" in t.lower() or "vend" in t.lower() or "cust" in t.lower():
            print("  ", t)
except Exception as e:
    print("Error:", e)
finally:
    conn.close()
