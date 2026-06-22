"""
AS400 ISZDTA -> PostgreSQL Migration (RESUME from last checkpoint)
READ-ONLY from AS400 (SELECT only) - ไม่แตะ AS400 เลย นอกจาก SELECT
Skips tables already in iszdta schema
"""
import sys
import os
import csv
import json
import pyodbc
import psycopg2
import psycopg2.extras
from datetime import datetime, date
from decimal import Decimal

sys.stdout.reconfigure(encoding='utf-8')

# ─── AS400 Connection (READ-ONLY) ─────────────────────────────────────────
AS400_HOST     = "192.168.2.11"
AS400_USER     = "QUSER"
AS400_PASSWORD = "QUSER"
AS400_LIBRARY  = "ISZDTA"
AS400_DRIVER   = "IBM i Access ODBC Driver"

# ─── PostgreSQL ────────────────────────────────────────────────────────────
PG_URL = "postgresql://opsoft:opsoft123@localhost:5432/opsoft_db"

# ─── Output folder ────────────────────────────────────────────────────────
OUTPUT_DIR = r"c:\opSoft\as400\iszdta"
os.makedirs(OUTPUT_DIR, exist_ok=True)

LOG_FILE = os.path.join(OUTPUT_DIR, "migrate_resume_log.txt")

def log(msg):
    ts = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    line = f"[{ts}] {msg}"
    print(line)
    with open(LOG_FILE, "a", encoding="utf-8") as f:
        f.write(line + "\n")

def get_as400_conn():
    conn_str = (
        f"DRIVER={{{AS400_DRIVER}}};"
        f"SYSTEM={AS400_HOST};"
        f"UID={AS400_USER};"
        f"PWD={AS400_PASSWORD};"
        f"DBQ={AS400_LIBRARY};"
        f"READONLY=1;"
    )
    return pyodbc.connect(conn_str, timeout=30)

def get_pg_conn():
    return psycopg2.connect(PG_URL)

def get_all_tables(as400_conn):
    cursor = as400_conn.cursor()
    cursor.execute(f"""
        SELECT TABLE_NAME
        FROM QSYS2.SYSTABLES
        WHERE TABLE_SCHEMA = '{AS400_LIBRARY}'
          AND TABLE_TYPE = 'P'
        ORDER BY TABLE_NAME
    """)
    return [row[0] for row in cursor.fetchall()]

def get_already_migrated(pg_conn):
    cur = pg_conn.cursor()
    cur.execute("SELECT table_name FROM information_schema.tables WHERE table_schema = 'iszdta'")
    return set(r[0] for r in cur.fetchall())

def get_table_columns(as400_conn, table_name):
    cursor = as400_conn.cursor()
    cursor.execute(f"""
        SELECT COLUMN_NAME, DATA_TYPE, LENGTH, NUMERIC_SCALE, IS_NULLABLE
        FROM QSYS2.SYSCOLUMNS
        WHERE TABLE_SCHEMA = '{AS400_LIBRARY}'
          AND TABLE_NAME = '{table_name}'
        ORDER BY ORDINAL_POSITION
    """)
    return cursor.fetchall()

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

def safe_val(v):
    if v is None:
        return None
    if isinstance(v, (datetime, date)):
        return str(v)
    if isinstance(v, Decimal):
        return float(v)
    if isinstance(v, bytes):
        return v.decode("utf-8", errors="replace").strip()
    if isinstance(v, str):
        return v.strip()
    return v

def export_table(as400_conn, table_name):
    csv_path    = os.path.join(OUTPUT_DIR, f"{table_name}.csv")
    schema_path = os.path.join(OUTPUT_DIR, f"{table_name}.schema.json")
    try:
        columns = get_table_columns(as400_conn, table_name)
        if not columns:
            return 0, []

        schema_info = [
            {"column_name": c[0], "data_type": c[1],
             "length": c[2], "scale": c[3], "nullable": c[4],
             "pg_type": map_type(c[1], c[2], c[3])}
            for c in columns
        ]
        with open(schema_path, "w", encoding="utf-8") as f:
            json.dump(schema_info, f, ensure_ascii=False, indent=2)

        cursor = as400_conn.cursor()
        cursor.execute(f'SELECT * FROM {AS400_LIBRARY}.{table_name}')
        col_names = [c[0] for c in columns]
        row_count = 0
        with open(csv_path, "w", newline="", encoding="utf-8") as f:
            writer = csv.writer(f)
            writer.writerow(col_names)
            for row in cursor:
                writer.writerow([safe_val(v) for v in row])
                row_count += 1

        return row_count, schema_info
    except Exception as e:
        log(f"  [EXPORT ERROR] {table_name}: {e}")
        return -1, []

def create_pg_table(pg_conn, table_name):
    schema_path = os.path.join(OUTPUT_DIR, f"{table_name}.schema.json")
    if not os.path.exists(schema_path):
        return False
    with open(schema_path, encoding="utf-8") as f:
        cols = json.load(f)
    col_defs = ", ".join(f'"{c["column_name"]}" {c["pg_type"]}' for c in cols)
    cursor = pg_conn.cursor()
    try:
        cursor.execute(f'DROP TABLE IF EXISTS iszdta."{table_name}";')
        cursor.execute(f'CREATE TABLE iszdta."{table_name}" ({col_defs});')
        pg_conn.commit()
        return True
    except Exception as e:
        log(f"  [PG DDL ERROR] {table_name}: {e}")
        pg_conn.rollback()
        return False

def import_csv_to_pg(pg_conn, table_name):
    csv_path    = os.path.join(OUTPUT_DIR, f"{table_name}.csv")
    schema_path = os.path.join(OUTPUT_DIR, f"{table_name}.schema.json")
    if not os.path.exists(csv_path) or not os.path.exists(schema_path):
        return 0
    with open(schema_path, encoding="utf-8") as f:
        cols = json.load(f)
    col_names = [c["column_name"] for c in cols]

    with open(csv_path, encoding="utf-8") as f:
        reader = csv.reader(f)
        next(reader)
        rows = [[None if v == "" else v for v in row] for row in reader]

    if not rows:
        return 0

    cols_sql = ", ".join(f'"{c}"' for c in col_names)
    ph = ", ".join(["%s"] * len(col_names))
    sql = f'INSERT INTO iszdta."{table_name}" ({cols_sql}) VALUES ({ph}) ON CONFLICT DO NOTHING'
    cursor = pg_conn.cursor()
    psycopg2.extras.execute_batch(cursor, sql, rows, page_size=1000)
    pg_conn.commit()
    return len(rows)

def main():
    log("=" * 65)
    log(f"ISZDTA MIGRATION RESUME  |  AS400 {AS400_HOST} -> PostgreSQL")
    log(f"Output: {OUTPUT_DIR}")
    log("=" * 65)

    log("Connecting AS400 (READ-ONLY)...")
    as400_conn = get_as400_conn()
    log("AS400 OK")

    log("Connecting PostgreSQL...")
    pg_conn = get_pg_conn()
    pg_cursor = pg_conn.cursor()
    pg_cursor.execute("CREATE SCHEMA IF NOT EXISTS iszdta;")
    pg_conn.commit()

    # Get already migrated tables
    already_done = get_already_migrated(pg_conn)
    log(f"Already migrated: {len(already_done)} tables (will skip)")

    tables = get_all_tables(as400_conn)
    total = len(tables)
    log(f"Total in ISZDTA: {total} tables")

    # Filter out already done
    pending = [t for t in tables if t not in already_done]
    log(f"Pending: {len(pending)} tables to migrate\n")

    success, empty, errors = [], [], []

    for i, table_name in enumerate(pending, 1):
        log(f"[{i:>4}/{len(pending)}] {table_name}")

        row_count, schema_info = export_table(as400_conn, table_name)

        if row_count < 0:
            errors.append(table_name)
            continue

        ok = create_pg_table(pg_conn, table_name)
        if not ok:
            errors.append(table_name)
            continue

        if row_count > 0:
            try:
                imported = import_csv_to_pg(pg_conn, table_name)
                log(f"         -> {imported:,} rows  iszdta.\"{table_name}\"")
                success.append((table_name, imported))
            except Exception as e:
                log(f"  [IMPORT ERROR] {table_name}: {e}")
                pg_conn.rollback()
                errors.append(table_name)
        else:
            log(f"         -> 0 rows (empty, structure only)")
            empty.append(table_name)
            success.append((table_name, 0))

    as400_conn.close()
    pg_conn.close()

    total_rows = sum(r for _, r in success)
    log("\n" + "=" * 65)
    log("MIGRATION RESUME COMPLETE")
    log(f"  Tables Success : {len(success)}")
    log(f"  Tables Empty   : {len(empty)}")
    log(f"  Tables Error   : {len(errors)}")
    log(f"  Total Rows     : {total_rows:,}")
    if errors:
        log(f"  Error tables   : {', '.join(errors[:30])}")
    log(f"\nCSV files : {OUTPUT_DIR}")
    log(f"Log file  : {LOG_FILE}")
    log("=" * 65)

if __name__ == "__main__":
    main()
