"""
AS/400 ISZDTA1 → PostgreSQL Migration Script
=============================================
- AS/400: READ-ONLY (SELECT only, no writes to AS/400)
- Source Library: ISZDTA1
- Target: CSV files in as400/iszdta/ + PostgreSQL schema 'iszdta'
- Features:
  * Resume from last checkpoint (skips already-exported tables)
  * Batch insert for performance
  * Generates as400_schema.txt (layout reference)
  * Progress bar and ETA
"""
import sys
import os
import csv
import json
import time
import datetime
import pyodbc
import psycopg2
import psycopg2.extras

sys.stdout.reconfigure(encoding='utf-8')

# ─── CONFIG ──────────────────────────────────────────────────────────────────
AS400_HOST      = "192.168.2.11"
AS400_USER      = "QUSER"
AS400_PASSWORD  = "QUSER"
AS400_LIBRARY   = "ISZDTA1"    # target library

PG_DSN          = "postgresql://opsoft:opsoft123@localhost:5432/opsoft_db"
PG_SCHEMA       = "iszdta"

OUTPUT_DIR      = os.path.join(os.path.dirname(__file__), "iszdta")
LOG_FILE        = os.path.join(OUTPUT_DIR, "migrate_log.txt")
SCHEMA_FILE     = os.path.join(os.path.dirname(__file__), "..", "as400_schema.txt")
BATCH_SIZE      = 5000  # rows per insert batch

DRIVERS_TO_TRY = [
    "IBM i Access ODBC Driver",
    "iSeries Access ODBC Driver",
    "Client Access ODBC Driver (32-bit)",
]
# ─────────────────────────────────────────────────────────────────────────────


def log(msg, f=None):
    ts = datetime.datetime.now().strftime("[%Y-%m-%d %H:%M:%S]")
    line = f"{ts} {msg}"
    print(line)
    if f:
        f.write(line + "\n")
        f.flush()


def connect_as400():
    for driver in DRIVERS_TO_TRY:
        conn_str = (
            f"DRIVER={{{driver}}};"
            f"SYSTEM={AS400_HOST};"
            f"UID={AS400_USER};"
            f"PWD={AS400_PASSWORD};"
            f"DBQ={AS400_LIBRARY};"
            f"LANGUAGEID=THA;"
            f"CCSID=838;"
            f"READONLY=1;"          # READ-ONLY flag
        )
        try:
            conn = pyodbc.connect(conn_str, timeout=30)
            return conn, driver
        except pyodbc.Error:
            continue
    raise RuntimeError("Cannot connect to AS/400 — check VPN/driver installation")


def connect_pg():
    return psycopg2.connect(PG_DSN)


def get_as400_tables(as400_conn):
    """List all Physical tables (PF) in the library — READ-ONLY SELECT"""
    cur = as400_conn.cursor()
    cur.execute(f"""
        SELECT TABLE_NAME
        FROM QSYS2.SYSTABLES
        WHERE TABLE_SCHEMA = '{AS400_LIBRARY}'
          AND TABLE_TYPE   = 'P'
        ORDER BY TABLE_NAME
    """)
    return [row[0] for row in cur.fetchall()]


def get_as400_columns(as400_conn, table_name):
    """Get column definitions from AS/400 — READ-ONLY"""
    cur = as400_conn.cursor()
    cur.execute(f"""
        SELECT COLUMN_NAME, DATA_TYPE, LENGTH, NUMERIC_SCALE, IS_NULLABLE
        FROM QSYS2.SYSCOLUMNS
        WHERE TABLE_SCHEMA = '{AS400_LIBRARY}'
          AND TABLE_NAME   = '{table_name}'
        ORDER BY ORDINAL_POSITION
    """)
    cols = []
    for row in cur.fetchall():
        col_name, data_type, length, scale, nullable = row
        data_type = (data_type or "").strip()
        # Map AS/400 types → PostgreSQL types
        if data_type in ("CHAR", "CHARACTER"):
            pg_type = f"CHAR({length})"
        elif data_type in ("VARCHAR", "VARCHARACTER"):
            pg_type = f"VARCHAR({length})"
        elif data_type in ("DECIMAL", "NUMERIC", "ZONED"):
            if scale and int(scale) > 0:
                pg_type = f"NUMERIC({length},{scale})"
            else:
                pg_type = f"NUMERIC({length})"
        elif data_type in ("INTEGER", "INT"):
            pg_type = "INTEGER"
        elif data_type in ("BIGINT",):
            pg_type = "BIGINT"
        elif data_type in ("SMALLINT",):
            pg_type = "SMALLINT"
        elif data_type in ("FLOAT", "REAL", "DOUBLE"):
            pg_type = "DOUBLE PRECISION"
        elif data_type in ("DATE",):
            pg_type = "DATE"
        elif data_type in ("TIME",):
            pg_type = "TIME"
        elif data_type in ("TIMESTAMP",):
            pg_type = "TIMESTAMP"
        else:
            pg_type = f"TEXT"  # fallback

        cols.append({
            "column_name": col_name,
            "data_type":   data_type,
            "length":      length,
            "scale":       scale,
            "nullable":    nullable,
            "pg_type":     pg_type,
        })
    return cols


def already_done(table_name):
    """Check if CSV already exists and has data"""
    csv_path = os.path.join(OUTPUT_DIR, f"{table_name}.csv")
    schema_path = os.path.join(OUTPUT_DIR, f"{table_name}.schema.json")
    return os.path.exists(csv_path) and os.path.exists(schema_path)


def export_table_to_csv(as400_conn, table_name, columns):
    """SELECT all rows from AS/400 (READ-ONLY) → save CSV"""
    csv_path = os.path.join(OUTPUT_DIR, f"{table_name}.csv")
    col_names = [c["column_name"] for c in columns]
    cur = as400_conn.cursor()

    # READ-ONLY SELECT — fallback to SELECT * if column list is too long (SQL0101)
    col_list = ", ".join(col_names)
    try:
        cur.execute(f'SELECT {col_list} FROM {AS400_LIBRARY}."{table_name}"')
    except Exception:
        # Column list too long — use SELECT * instead
        cur.execute(f'SELECT * FROM {AS400_LIBRARY}."{table_name}"')

    row_count = 0
    with open(csv_path, "w", newline="", encoding="utf-8-sig") as f:
        writer = csv.writer(f)
        writer.writerow(col_names)
        while True:
            rows = cur.fetchmany(BATCH_SIZE)
            if not rows:
                break
            for row in rows:
                writer.writerow([str(v).strip() if v is not None else "" for v in row])
                row_count += 1

    return csv_path, row_count


def import_csv_to_pg(pg_conn, table_name, columns, csv_path, row_count):
    """Create table in PostgreSQL and import from CSV"""
    col_defs = ", ".join(
        f'"{c["column_name"]}" {c["pg_type"]}' for c in columns
    )
    col_names_quoted = ", ".join(f'"{c["column_name"]}"' for c in columns)
    placeholders = ", ".join(["%s"] * len(columns))

    with pg_conn.cursor() as cur:
        # Create schema if not exists
        cur.execute(f'CREATE SCHEMA IF NOT EXISTS "{PG_SCHEMA}"')

        # Drop & recreate table
        cur.execute(f'DROP TABLE IF EXISTS "{PG_SCHEMA}"."{table_name}" CASCADE')
        cur.execute(f'CREATE TABLE "{PG_SCHEMA}"."{table_name}" ({col_defs})')
        pg_conn.commit()

        # Bulk import from CSV
        if row_count == 0:
            return 0

        imported = 0
        with open(csv_path, "r", encoding="utf-8-sig") as f:
            reader = csv.reader(f)
            next(reader)  # skip header
            batch = []
            for row in reader:
                # Convert empty string to None for numeric columns
                cleaned = []
                for i, val in enumerate(row):
                    col_type = columns[i]["data_type"].strip()
                    if val == "" and col_type in ("DECIMAL", "NUMERIC", "ZONED", "INTEGER", "BIGINT", "SMALLINT", "FLOAT"):
                        cleaned.append(None)
                    else:
                        cleaned.append(val if val != "" else None)
                batch.append(cleaned)
                if len(batch) >= BATCH_SIZE:
                    psycopg2.extras.execute_batch(
                        cur,
                        f'INSERT INTO "{PG_SCHEMA}"."{table_name}" ({col_names_quoted}) VALUES ({placeholders})',
                        batch,
                        page_size=BATCH_SIZE,
                    )
                    imported += len(batch)
                    batch = []
            if batch:
                psycopg2.extras.execute_batch(
                    cur,
                    f'INSERT INTO "{PG_SCHEMA}"."{table_name}" ({col_names_quoted}) VALUES ({placeholders})',
                    batch,
                    page_size=BATCH_SIZE,
                )
                imported += len(batch)
        pg_conn.commit()
        return imported


def generate_schema_layout(all_schemas):
    """Generate as400_schema.txt — layout reference file for all ISZDTA1 tables"""
    schema_path = os.path.normpath(SCHEMA_FILE)
    with open(schema_path, "w", encoding="utf-8") as f:
        f.write(f"AS/400 Library: {AS400_LIBRARY} — Schema Layout Reference\n")
        f.write(f"Generated: {datetime.datetime.now().strftime('%Y-%m-%d %H:%M:%S')}\n")
        f.write(f"Total Tables: {len(all_schemas)}\n")
        f.write("=" * 80 + "\n\n")

        for table_name, columns in sorted(all_schemas.items()):
            f.write(f"TABLE: {table_name}\n")
            f.write("-" * 60 + "\n")
            f.write(f"  {'COLUMN':<30} {'AS400 TYPE':<15} {'PG TYPE':<20} {'NULL'}\n")
            f.write(f"  {'-'*30} {'-'*15} {'-'*20} {'-'*4}\n")
            for c in columns:
                col_type = f"{c['data_type'].strip()}({c['length']})" if c['length'] else c['data_type'].strip()
                f.write(f"  {c['column_name']:<30} {col_type:<15} {c['pg_type']:<20} {c['nullable']}\n")
            f.write("\n")

    print(f"\n📄 Schema layout saved: {schema_path}")
    return schema_path


def main():
    os.makedirs(OUTPUT_DIR, exist_ok=True)

    with open(LOG_FILE, "a", encoding="utf-8") as logf:
        log("=" * 70, logf)
        log(f"ISZDTA1 FULL MIGRATION  |  AS400 {AS400_HOST} → PostgreSQL", logf)
        log(f"Library: {AS400_LIBRARY}  |  Output: {OUTPUT_DIR}", logf)
        log(f"PostgreSQL Schema: {PG_SCHEMA}", logf)
        log("=" * 70, logf)

        # ── Connect AS/400 (READ-ONLY) ───────────────────────────────────────
        log("Connecting to AS/400 (READ-ONLY)...", logf)
        try:
            as400_conn, driver_used = connect_as400()
            log(f"AS/400 connected OK  [{driver_used}]", logf)
        except RuntimeError as e:
            log(f"[ERROR] {e}", logf)
            sys.exit(1)

        # ── Connect PostgreSQL ───────────────────────────────────────────────
        log("Connecting to PostgreSQL...", logf)
        pg_conn = connect_pg()
        log(f"PostgreSQL connected  (schema: '{PG_SCHEMA}')", logf)

        # ── List tables ──────────────────────────────────────────────────────
        log(f"Listing tables in {AS400_LIBRARY}...", logf)
        tables = get_as400_tables(as400_conn)
        total = len(tables)
        log(f"Found {total} Physical tables in {AS400_LIBRARY}", logf)

        # ── Migrate each table ───────────────────────────────────────────────
        success, skipped, errors, empty = 0, 0, 0, 0
        all_schemas = {}

        for idx, table_name in enumerate(tables, start=1):
            prefix = f"[{idx:4d}/{total}] {table_name}"

            # Resume: skip if already done
            if already_done(table_name):
                # Load existing schema for layout file
                schema_path = os.path.join(OUTPUT_DIR, f"{table_name}.schema.json")
                with open(schema_path, "r", encoding="utf-8") as sf:
                    all_schemas[table_name] = json.load(sf)
                log(f"{prefix}  [SKIP - already exported]", logf)
                skipped += 1
                continue

            try:
                # Get column definitions (READ-ONLY query to AS/400)
                columns = get_as400_columns(as400_conn, table_name)
                if not columns:
                    log(f"{prefix}  [WARN - no columns found]", logf)
                    errors += 1
                    continue

                # Save schema JSON
                schema_json_path = os.path.join(OUTPUT_DIR, f"{table_name}.schema.json")
                with open(schema_json_path, "w", encoding="utf-8") as sf:
                    json.dump(columns, sf, indent=2, ensure_ascii=False)

                all_schemas[table_name] = columns

                # Export CSV from AS/400
                t_start = time.time()
                csv_path, row_count = export_table_to_csv(as400_conn, table_name, columns)
                elapsed = time.time() - t_start

                if row_count == 0:
                    log(f"{prefix}  → 0 rows (empty, structure created)  [{elapsed:.1f}s]", logf)
                    # Still create empty table in PG
                    import_csv_to_pg(pg_conn, table_name, columns, csv_path, 0)
                    empty += 1
                else:
                    # Import into PostgreSQL
                    imported = import_csv_to_pg(pg_conn, table_name, columns, csv_path, row_count)
                    log(f"{prefix}  → {imported:,} rows  [{elapsed:.1f}s]", logf)
                    success += 1

            except Exception as e:
                log(f"{prefix}  [ERROR] {e}", logf)
                errors += 1
                try:
                    pg_conn.rollback()
                except Exception:
                    pg_conn = connect_pg()  # reconnect if needed

        # ── Generate layout/schema reference file ────────────────────────────
        log("\nGenerating as400_schema.txt (layout reference)...", logf)
        layout_path = generate_schema_layout(all_schemas)
        log(f"Layout file: {layout_path}", logf)

        # ── Summary ──────────────────────────────────────────────────────────
        log("", logf)
        log("=" * 70, logf)
        log("MIGRATION COMPLETE", logf)
        log(f"  Success : {success} tables", logf)
        log(f"  Skipped : {skipped} tables (already done)", logf)
        log(f"  Empty   : {empty} tables (structure only)", logf)
        log(f"  Errors  : {errors} tables", logf)
        log(f"  Layout  : {layout_path}", logf)
        log("=" * 70, logf)

        as400_conn.close()
        pg_conn.close()


if __name__ == "__main__":
    main()
