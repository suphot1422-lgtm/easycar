"""
import_paq110_csv_to_pg.py
===========================
Imports PAQ110 CSV files from as400/iszdta/ into PostgreSQL (iszdta schema).
Works on any machine/server without requiring AS/400 ODBC connection.
"""

import os
import sys
import csv
import json

try:
    import psycopg2
    import psycopg2.extras
    USE_PSYCOPG2 = True
except ImportError:
    import psycopg
    USE_PSYCOPG2 = False

sys.stdout.reconfigure(encoding="utf-8")

PG_URL = os.getenv("DATABASE_URL", "postgresql://opsoft:opsoft123@localhost:5432/opsoft_db")
if "+psycopg2" in PG_URL:
    PG_URL = PG_URL.replace("postgresql+psycopg2://", "postgresql://")

BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CSV_DIR = os.path.join(BASE_DIR, "as400", "iszdta")

TABLES = [
    "BIKMP1",
    "BIKMP2",
    "BIKMP3",
    "BIKMP4",
    "BIKPW1",
    "BIKPW2",
    "BIKPW3",
    "BIKPW4",
]

def main():
    print(f"Connecting to PostgreSQL: {PG_URL}")
    if USE_PSYCOPG2:
        conn = psycopg2.connect(PG_URL)
    else:
        conn = psycopg.connect(PG_URL)
    cur = conn.cursor()

    for tbl in TABLES:
        csv_file = os.path.join(CSV_DIR, f"{tbl}.csv")
        if not os.path.exists(csv_file):
            print(f"  [SKIP] {csv_file} not found")
            continue

        with open(csv_file, mode="r", encoding="utf-8") as f:
            reader = csv.reader(f)
            headers = next(reader)
            rows = [[None if val == "" else val for val in r] for r in reader]

        print(f"Importing {tbl}: {len(rows)} rows from CSV...")
        cur.execute(f'TRUNCATE TABLE iszdta."{tbl}"')

        if rows:
            cols_sql = ", ".join(f'"{h}"' for h in headers)
            ph = ", ".join(["%s"] * len(headers))
            sql = f'INSERT INTO iszdta."{tbl}" ({cols_sql}) VALUES ({ph})'
            if USE_PSYCOPG2:
                psycopg2.extras.execute_batch(cur, sql, rows, page_size=500)
            else:
                cur.executemany(sql, rows)

        conn.commit()

        cur.execute(f'SELECT COUNT(*) FROM iszdta."{tbl}"')
        cnt = cur.fetchone()[0]
        print(f"  ✓ iszdta.\"{tbl}\" updated: {cnt} rows in DB")

    cur.close()
    conn.close()
    print("All PAQ110 tables imported to PostgreSQL successfully!")

if __name__ == "__main__":
    main()
