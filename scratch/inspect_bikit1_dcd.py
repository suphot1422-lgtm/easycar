import psycopg2

PG_DSN = "postgresql://opsoft:opsoft123@localhost:5432/opsoft_db"
conn = psycopg2.connect(PG_DSN)
cur = conn.cursor()

try:
    cur.execute('SELECT "DCDIT1", COUNT(*) FROM iszdta."BIKIT1" GROUP BY "DCDIT1"')
    rows = cur.fetchall()
    print("Document Codes in BIKIT1:")
    for r in rows:
        print(f"  Code: {r[0]}, Count: {r[1]}")
except Exception as e:
    print("Error:", e)
finally:
    conn.close()
