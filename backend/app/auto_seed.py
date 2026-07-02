"""
auto_seed.py — Auto-create and populate BIKCM3 and BIKOM3 tables
from embedded CSV data when the deployed backend starts.

Called from app/main.py lifespan on startup.
"""
from __future__ import annotations
import csv, io, json, os
from pathlib import Path
from sqlalchemy import text
from sqlalchemy.engine import Engine

# CSV data files are baked into the Docker image at /app/seed_data/
SEED_DIR = Path(__file__).parent / "seed_data"


def _seed_table(engine: Engine, table: str) -> None:
    schema_file = SEED_DIR / f"{table}.schema.json"
    csv_file    = SEED_DIR / f"{table}.csv"

    if not schema_file.exists() or not csv_file.exists():
        print(f"[seed] Skipping {table}: seed files not found")
        return

    with open(schema_file, encoding="utf-8") as f:
        schema_cols = json.load(f)

    col_defs = ", ".join(
        f'"{c["column_name"]}" {c["pg_type"]}' for c in schema_cols
    )
    col_names = [c["column_name"] for c in schema_cols]

    ddl = f'''
        CREATE SCHEMA IF NOT EXISTS iszdta;
        CREATE TABLE IF NOT EXISTS iszdta."{table}" (
            {col_defs}
        );
    '''

    with engine.begin() as conn:
        conn.execute(text(ddl))

        # Check if table already has data
        existing = conn.execute(
            text(f'SELECT COUNT(*) FROM iszdta."{table}"')
        ).scalar()
        if existing and existing > 0:
            print(f"[seed] {table}: already has {existing} rows, skipping")
            return

    # Load CSV and insert
    with open(csv_file, encoding="utf-8", errors="replace") as f:
        reader = csv.DictReader(f)
        rows = list(reader)

    if not rows:
        print(f"[seed] {table}: CSV is empty")
        return

    insert_cols  = ", ".join(f'"{c}"' for c in col_names)
    placeholders = ", ".join(f":{c}" for c in col_names)
    insert_sql   = (
        f'INSERT INTO iszdta."{table}" ({insert_cols}) VALUES ({placeholders})'
    )

    batch = []
    for row in rows:
        record = {}
        for col in col_names:
            val = row.get(col) or row.get(col.upper()) or row.get(col.lower()) or ""
            record[col] = val if val != "" else None
        batch.append(record)

    with engine.begin() as conn:
        conn.execute(text(insert_sql), batch)

    print(f"[seed] {table}: inserted {len(batch)} rows")


def seed_missing_tables(engine: Engine) -> None:
    """Seed BIKCM3 and BIKOM3 if not yet populated."""
    for table in ["BIKCM3", "BIKOM3"]:
        try:
            _seed_table(engine, table)
        except Exception as e:
            print(f"[seed] ERROR seeding {table}: {e}")
