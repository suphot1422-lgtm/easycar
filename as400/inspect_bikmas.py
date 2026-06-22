import psycopg2

PG_DSN = "postgresql://opsoft:opsoft123@localhost:5432/opsoft_db"
conn = psycopg2.connect(PG_DSN)
cur = conn.cursor()

try:
    cur.execute("SELECT * FROM iszdta.\"BIKMAS\" LIMIT 3")
    rows = cur.fetchall()
    print("BIKMAS rows count:", len(rows))
    for row in rows:
        print(row)
except Exception as e:
    print("Error:", e)

conn.close()
