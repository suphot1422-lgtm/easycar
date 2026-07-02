"""
Migrate BIKCM3 (Company Master) and BIKOM3 (AP Payment) 
from local CSV files to deployed PostgreSQL at 72.61.148.36

Run: poetry run python scripts/migrate_bikcm3_bikom3.py
"""
import os, sys, csv, json
from pathlib import Path

# ── Database connections ────────────────────────────────────────────────────
LOCAL_DB  = "postgresql+psycopg2://opsoft:opsoft123@localhost:5432/opsoft_db"
REMOTE_DB = "postgresql+psycopg2://opsoft:opsoft@72.61.148.36:5432/opsoft_db"

CSV_DIR = Path(r"c:\opSoft\as400\iszdta")

# ── Helper ─────────────────────────────────────────────────────────────────
def read_csv(table: str) -> list[dict]:
    path = CSV_DIR / f"{table}.csv"
    with open(path, encoding="utf-8", errors="replace") as f:
        reader = csv.DictReader(f)
        return list(reader)

def read_schema(table: str) -> list[dict]:
    path = CSV_DIR / f"{table}.schema.json"
    with open(path, encoding="utf-8") as f:
        return json.load(f)

def migrate_table(src_engine, dst_engine, table: str):
    from sqlalchemy import text, inspect

    schema_cols = read_schema(table)
    col_defs = ", ".join(f'"{c["column_name"]}" {c["pg_type"]}' for c in schema_cols)
    
    print(f"\n{'='*60}")
    print(f"Migrating iszdta.\"{table}\"")

    # Create table on destination if not exists
    ddl = f'''
        CREATE SCHEMA IF NOT EXISTS iszdta;
        CREATE TABLE IF NOT EXISTS iszdta."{table}" (
            {col_defs}
        );
    '''
    with dst_engine.begin() as conn:
        conn.execute(text(ddl))
        print(f"  Table created/verified on destination")

    # Read CSV rows
    rows = read_csv(table)
    print(f"  CSV has {len(rows)} rows")

    if not rows:
        print("  No data to migrate.")
        return

    col_names = [c["column_name"] for c in schema_cols]
    
    # Truncate destination table and insert
    with dst_engine.begin() as conn:
        conn.execute(text(f'TRUNCATE TABLE iszdta."{table}"'))
        
        insert_cols = ", ".join(f'"{c}"' for c in col_names)
        placeholders = ", ".join(f":{c}" for c in col_names)
        insert_sql = f'INSERT INTO iszdta."{table}" ({insert_cols}) VALUES ({placeholders})'
        
        batch = []
        for row in rows:
            # Map CSV keys to schema columns (case-insensitive match)
            record = {}
            for col in col_names:
                # Try exact match, then upper, then lower
                val = row.get(col) or row.get(col.upper()) or row.get(col.lower()) or None
                # Convert empty string to None for non-char types
                record[col] = val if val != "" else None
            batch.append(record)
        
        conn.execute(text(insert_sql), batch)
        print(f"  Inserted {len(batch)} rows into destination")

    print(f"  Done: {table}")


def main():
    from sqlalchemy import create_engine
    
    print("OpSoft Migration: BIKCM3 + BIKOM3")
    print(f"Destination: {REMOTE_DB}")
    
    dst_engine = create_engine(REMOTE_DB, connect_args={"connect_timeout": 15})
    
    # Test connection
    try:
        with dst_engine.connect() as conn:
            conn.execute(__import__("sqlalchemy").text("SELECT 1"))
        print("Connected to destination DB OK")
    except Exception as e:
        print(f"CANNOT connect to destination DB: {e}")
        print("\nTrying local DB as destination (for testing)...")
        dst_engine = create_engine(LOCAL_DB)

    # Also need source (just for reference - we use CSV instead)
    src_engine = None  # Not needed, using CSV

    for table in ["BIKCM3", "BIKOM3"]:
        try:
            migrate_table(src_engine, dst_engine, table)
        except Exception as e:
            print(f"ERROR migrating {table}: {e}")
            import traceback; traceback.print_exc()

    print("\n\nMigration complete!")


if __name__ == "__main__":
    main()
