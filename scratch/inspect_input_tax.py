import psycopg2

PG_DSN = "postgresql://opsoft:opsoft123@localhost:5432/opsoft_db"
conn = psycopg2.connect(PG_DSN)
cur = conn.cursor()

try:
    cur.execute('SELECT COUNT(*) FROM iszdta.setup_input_tax_outstanding')
    count = cur.fetchone()[0]
    print("Row count of iszdta.setup_input_tax_outstanding:", count)
    
    cur.execute('SELECT * FROM iszdta.setup_input_tax_outstanding LIMIT 5')
    columns = [desc[0] for desc in cur.description]
    rows = cur.fetchall()
    print("Columns:", columns)
    for row in rows:
        print(dict(zip(columns, row)))
except Exception as e:
    print("Error:", e)
finally:
    conn.close()
