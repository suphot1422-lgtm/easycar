import psycopg2

PG_DSN = "postgresql://opsoft:opsoft123@localhost:5432/opsoft_db"
conn = psycopg2.connect(PG_DSN)
cur = conn.cursor()

try:
    cur.execute("SELECT * FROM iszdta.\"BIKIM1\" LIMIT 3")
    rows = cur.fetchall()
    print("BIKIM1 rows count:", len(rows))
    
    # Get column names
    cur.execute("SELECT column_name FROM information_schema.columns WHERE table_schema = 'iszdta' AND table_name = 'BIKIM1'")
    cols = [r[0] for r in cur.fetchall()]
    
    for row in rows:
        print(dict(zip(cols, row)))
except Exception as e:
    print("Error:", e)

conn.close()
