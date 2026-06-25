import psycopg2

PG_DSN = "postgresql://opsoft:opsoft123@localhost:5432/opsoft_db"
conn = psycopg2.connect(PG_DSN)
cur = conn.cursor()

# Get all column names containing keywords
keywords = ['res', 'book', 'canc', 'with', 'จอง', 'ถอน']

cur.execute("""
    SELECT table_name, column_name, data_type 
    FROM information_schema.columns 
    WHERE table_schema = 'iszdta'
""")
cols = cur.fetchall()

found = []
for t, c, dt in cols:
    for kw in keywords:
        if kw in c.lower():
            found.append((t, c, dt))
            break

print(f"{'Table':<15} | {'Column':<15} | {'Type':<10}")
print("-" * 45)
for t, c, dt in sorted(set(found)):
    print(f"{t:<15} | {c:<15} | {dt:<10}")

conn.close()
