"""
sync_paq110_tables.py
=====================
Extracts 8 Purchase Analysis tables from AS/400 (Library: ISZDTA1) in READ-ONLY mode,
saves them to PC as CSV + schema JSON in c:/opSoft/as400/iszdta/,
and updates PostgreSQL (opsoft_db, schema iszdta).

Target Tables (from AS/400 screen):
  1. BIKMP1 - Yearly Purchase Analysis Master File
  2. BIKMP2 - Monthly Purchase Analysis Master File
  3. BIKMP3 - Product Purchase Movement Master File
  4. BIKMP4 - Yearly Purchase Analysis Master File
  5. BIKPW1 - Yearly Purchase Analysis By Vendor A
  6. BIKPW2 - Yearly Purchase Analysis By Item Cod
  7. BIKPW3 - Yearly Purchase Analysis By Vendor &
  8. BIKPW4 - Yearly Purchase Analysis By Serial N

CRITICAL RULE:
  AS/400 is STRICTLY READ-ONLY (SELECT queries only, READONLY=1 in ODBC connection string).
  Source library is ISZDTA1 only.
"""

import sys
import os
import csv
import json
from datetime import datetime, date
from decimal import Decimal
import pyodbc
import psycopg2
import psycopg2.extras

sys.stdout.reconfigure(encoding="utf-8")

# ── Config ─────────────────────────────────────────────────────────────────
AS400_HOST     = "192.168.2.11"
AS400_USER     = "QUSER"
AS400_PASSWORD = "QUSER"
AS400_LIBRARY  = "ISZDTA1"
AS400_DRIVER   = "IBM i Access ODBC Driver"

PG_URL = "postgresql://opsoft:opsoft123@localhost:5432/opsoft_db"
OUTPUT_DIR = r"c:\opSoft\as400\iszdta"
os.makedirs(OUTPUT_DIR, exist_ok=True)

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

def log(msg):
    ts = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    print(f"[{ts}] {msg}")

def safe_val_for_csv(v):
    if v is None:
        return ""
    if isinstance(v, (datetime, date)):
        return str(v)
    if isinstance(v, Decimal):
        return str(v)
    if isinstance(v, bytes):
        return v.decode("utf-8", errors="replace").strip()
    if isinstance(v, str):
        return v.strip()
    return str(v)

def safe_val_for_pg(v):
    if v is None:
        return None
    if isinstance(v, (datetime, date)):
        return v
    if isinstance(v, Decimal):
        return v
    if isinstance(v, bytes):
        s = v.decode("utf-8", errors="replace").strip()
        return s if s != "" else None
    if isinstance(v, str):
        s = v.strip()
        return s if s != "" else None
    return v

def map_type(data_type, length, scale):
    dt = (data_type or "").strip().upper()
    if dt in ("CHAR", "CHARACTER"):
        return f"CHAR({length})" if length else "TEXT"
    elif dt in ("VARCHAR", "CHARACTER VARYING"):
        return f"VARCHAR({length})" if length else "TEXT"
    elif dt in ("DECIMAL", "NUMERIC", "PACKED DECIMAL", "ZONED"):
        if scale and int(scale) > 0:
            return f"NUMERIC({length},{scale})"
        return f"NUMERIC({length})"
    elif dt in ("INTEGER", "INT"):
        return "INTEGER"
    elif dt == "SMALLINT":
        return "SMALLINT"
    elif dt == "BIGINT":
        return "BIGINT"
    elif dt in ("FLOAT", "DOUBLE", "REAL"):
        return "DOUBLE PRECISION"
    elif dt == "DATE":
        return "DATE"
    elif dt == "TIME":
        return "TIME"
    elif dt == "TIMESTAMP":
        return "TIMESTAMP"
    return "TEXT"

def main():
    log("=" * 70)
    log(f"EXTRACT & SYNC TO POSTGRESQL (READ-ONLY from AS/400)")
    log(f"AS/400 Host   : {AS400_HOST}")
    log(f"AS/400 Library: {AS400_LIBRARY} (READ-ONLY = 1)")
    log(f"Local Path    : {OUTPUT_DIR}")
    log(f"Target DB     : PostgreSQL {PG_URL} (Schema: iszdta)")
    log(f"Tables ({len(TABLES)}): {', '.join(TABLES)}")
    log("=" * 70)

    # 1. Connect to AS/400 in strict READ-ONLY mode
    as400_conn_str = (
        f"DRIVER={{{AS400_DRIVER}}};"
        f"SYSTEM={AS400_HOST};"
        f"UID={AS400_USER};"
        f"PWD={AS400_PASSWORD};"
        f"DBQ={AS400_LIBRARY};"
        f"READONLY=1;"
    )
    log("Connecting to AS/400 (READ-ONLY)...")
    as400_conn = pyodbc.connect(as400_conn_str, timeout=30)
    log("  ✓ AS/400 connected successfully (READONLY=1)")

    # 2. Connect to PostgreSQL
    log("Connecting to PostgreSQL...")
    pg_conn = psycopg2.connect(PG_URL)
    log("  ✓ PostgreSQL connected successfully")

    as400_cur = as400_conn.cursor()
    pg_cur = pg_conn.cursor()

    summary = []

    for tbl in TABLES:
        log("-" * 60)
        log(f"Processing table: {tbl}")

        # A. Fetch column schema from AS/400
        as400_cur.execute(f"""
            SELECT COLUMN_NAME, DATA_TYPE, LENGTH, NUMERIC_SCALE, IS_NULLABLE
            FROM QSYS2.SYSCOLUMNS
            WHERE TABLE_SCHEMA = '{AS400_LIBRARY}'
              AND TABLE_NAME = '{tbl}'
            ORDER BY ORDINAL_POSITION
        """)
        cols = as400_cur.fetchall()
        if not cols:
            log(f"  [ERROR] No columns found in {AS400_LIBRARY}.{tbl}")
            continue

        col_names = [c[0] for c in cols]
        schema_info = [
            {
                "column_name": c[0],
                "data_type": c[1],
                "length": c[2],
                "scale": c[3],
                "nullable": c[4],
                "pg_type": map_type(c[1], c[2], c[3]),
            }
            for c in cols
        ]

        # Save schema json to PC
        schema_path = os.path.join(OUTPUT_DIR, f"{tbl}.schema.json")
        with open(schema_path, "w", encoding="utf-8") as f:
            json.dump(schema_info, f, ensure_ascii=False, indent=2)
        log(f"  ✓ Saved schema: {tbl}.schema.json ({len(col_names)} columns)")

        # B. Fetch all rows from AS/400 (READ-ONLY SELECT)
        as400_cur.execute(f"SELECT * FROM {AS400_LIBRARY}.{tbl}")
        raw_rows = as400_cur.fetchall()
        row_count = len(raw_rows)
        log(f"  ✓ Fetched {row_count} rows from AS/400 ({AS400_LIBRARY}.{tbl})")

        # C. Save CSV to PC
        csv_path = os.path.join(OUTPUT_DIR, f"{tbl}.csv")
        with open(csv_path, "w", newline="", encoding="utf-8") as f:
            writer = csv.writer(f)
            writer.writerow(col_names)
            for row in raw_rows:
                writer.writerow([safe_val_for_csv(v) for v in row])
        file_size_kb = os.path.getsize(csv_path) / 1024.0
        log(f"  ✓ Saved CSV: {tbl}.csv ({file_size_kb:.1f} KB)")

        # D. Update PostgreSQL: Truncate and reload
        log(f"  Updating PostgreSQL table iszdta.\"{tbl}\"...")
        pg_cur.execute(f'TRUNCATE TABLE iszdta."{tbl}"')

        if row_count > 0:
            pg_rows = [[safe_val_for_pg(v) for v in row] for row in raw_rows]
            cols_sql = ", ".join(f'"{c}"' for c in col_names)
            ph = ", ".join(["%s"] * len(col_names))
            insert_sql = f'INSERT INTO iszdta."{tbl}" ({cols_sql}) VALUES ({ph})'
            psycopg2.extras.execute_batch(pg_cur, insert_sql, pg_rows, page_size=500)

        pg_conn.commit()

        # E. Verify PostgreSQL count
        pg_cur.execute(f'SELECT COUNT(*) FROM iszdta."{tbl}"')
        pg_count = pg_cur.fetchone()[0]
        log(f"  ✓ PostgreSQL iszdta.\"{tbl}\" count: {pg_count} rows (AS400: {row_count})")

        match = "OK" if pg_count == row_count else "MISMATCH"
        summary.append({
            "table": tbl,
            "as400_rows": row_count,
            "pg_rows": pg_count,
            "status": match,
            "csv_size_kb": f"{file_size_kb:.1f} KB"
        })

    as400_cur.close()
    as400_conn.close()
    pg_cur.close()
    pg_conn.close()

    log("=" * 70)
    log("MIGRATION & SYNC SUMMARY:")
    for s in summary:
        log(f"  {s['table']:<8}: {s['as400_rows']:>5} AS400 rows -> {s['pg_rows']:>5} PG rows [{s['status']}] (CSV: {s['csv_size_kb']})")
    log("=" * 70)
    log("All operations completed successfully!")

if __name__ == "__main__":
    main()

