import psycopg2

PG_DSN = "postgresql://opsoft:opsoft123@localhost:5432/opsoft_db"
conn = psycopg2.connect(PG_DSN)
cur = conn.cursor()

# Get all tables in iszdta schema
cur.execute("SELECT table_name FROM information_schema.tables WHERE table_schema = 'iszdta' ORDER BY table_name")
tables = [r[0] for r in cur.fetchall()]

print(f"Total tables in iszdta: {len(tables)}")
for t in tables:
    cur.execute(f'SELECT COUNT(*) FROM iszdta."{t}"')
    count = cur.fetchone()[0]
    if count > 0 or t in ['BIKAM1', 'BIKAM2', 'BIKOM1', 'BIKOM3', 'BIKCM1', 'BIKCMX', 'BIKCMY']:
        print(f"  {t:<15} {count:>10,}")

conn.close()
