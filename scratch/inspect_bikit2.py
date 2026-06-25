import psycopg2

PG_DSN = "postgresql://opsoft:opsoft123@localhost:5432/opsoft_db"
conn = psycopg2.connect(PG_DSN)
cur = conn.cursor()

try:
    cur.execute('SELECT * FROM iszdta."BIKIT2" LIMIT 10')
    columns = [desc[0] for desc in cur.description]
    rows = cur.fetchall()
    print("Columns:", columns)
    for row in rows:
        print(dict(zip(columns, row)))
except Exception as e:
    print("Error:", e)
finally:
    conn.close()
