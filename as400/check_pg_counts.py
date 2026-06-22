"""Check row counts and schemas for SSM-related AS/400 tables in PostgreSQL"""
import psycopg2

PG_DSN = "postgresql://opsoft:opsoft123@localhost:5432/opsoft_db"

tables = {
    'BIKBG1':  'SSM160 - เป้าหมายขาย',
    'BIKKB3':  'SSM170 - Opening Inventory',
    'BIKKREF': 'SSM180 - Frame Numbers',
    'ARMASTER':'SSM200 - AR Outstanding',
    'BIKAM1':  'SSM210 - AR Payments',
    'BIKOM1':  'SSM220 - AP Outstanding',
    'BIKOM3':  'SSM230 - AP Payments',
    'BIKIT1':  'SSM250 - Input Tax',
    'BIKIT2':  'SSM250 - Input Tax 2',
    'BIKNB1':  'SSM111 - Document Numbers',
}

conn = psycopg2.connect(PG_DSN)
cur = conn.cursor()

print(f"\n{'Table':<12} {'Rows':>10}  Description")
print("-" * 60)

for tbl, desc in tables.items():
    try:
        cur.execute(f'SELECT COUNT(*) FROM iszdta."{tbl}"')
        count = cur.fetchone()[0]
        print(f"  {tbl:<12} {count:>10,}  {desc}")
    except Exception as e:
        print(f"  {tbl:<12} {'ERROR':>10}  {e}")
        conn.rollback()

conn.close()
print("\nDone.")
