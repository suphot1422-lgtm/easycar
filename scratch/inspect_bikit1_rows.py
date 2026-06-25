import psycopg2

PG_DSN = "postgresql://opsoft:opsoft123@localhost:5432/opsoft_db"
conn = psycopg2.connect(PG_DSN)
cur = conn.cursor()

try:
    for code in ['115', '611', '614']:
        print(f"\n--- Code {code} ---")
        cur.execute(f'SELECT * FROM iszdta."BIKIT1" WHERE "DCDIT1" = \'{code}\' LIMIT 2')
        columns = [desc[0] for desc in cur.description]
        rows = cur.fetchall()
        for row in rows:
            print(dict(zip(columns, row)))
except Exception as e:
    print("Error:", e)
finally:
    conn.close()
