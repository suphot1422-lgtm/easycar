import psycopg2

PG_DSN = "postgresql://opsoft:opsoft123@localhost:5432/opsoft_db"
conn = psycopg2.connect(PG_DSN)
cur = conn.cursor()

# Get all tables in iszdta schema
cur.execute("SELECT table_name FROM information_schema.tables WHERE table_schema='iszdta' ORDER BY table_name")
tables = [r[0] for r in cur.fetchall()]

print(f"{'Table Name':<20} | {'Row Count':>10}")
print("-" * 35)
for t in tables:
    try:
        cur.execute(f'SELECT COUNT(*) FROM iszdta."{t}"')
        count = cur.fetchone()[0]
        if count > 0:
            print(f"{t:<20} | {count:>10,}")
    except Exception as e:
        conn.rollback()

conn.close()
