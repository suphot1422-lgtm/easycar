import os
import sys
import json
import csv
from pathlib import Path

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
from sqlalchemy import text
from app.database import engine

SEED_DIR = Path(__file__).parent.parent / "app" / "seed_data"

def test_seeding_table(table_name):
    schema_file = SEED_DIR / f"{table_name}.schema.json"
    csv_file = SEED_DIR / f"{table_name}.csv"
    
    if not schema_file.exists() or not csv_file.exists():
        print(f"[{table_name}] Files missing")
        return
        
    with open(schema_file, encoding="utf-8") as f:
        schema_cols = json.load(f)
        
    col_defs = ", ".join(f'"{c["column_name"]}" {c["pg_type"]}' for c in schema_cols)
    col_names = [c["column_name"] for c in schema_cols]
    col_types = {c["column_name"]: c["pg_type"].upper() for c in schema_cols}
    
    with engine.begin() as conn:
        conn.execute(text(f'DROP TABLE IF EXISTS iszdta."TEST_{table_name}"'))
        conn.execute(text(f'CREATE TABLE iszdta."TEST_{table_name}" ({col_defs})'))
        
    with open(csv_file, encoding="utf-8", errors="replace") as f:
        reader = csv.DictReader(f)
        rows = list(reader)
        
    insert_cols = ", ".join(f'"{c}"' for c in col_names)
    placeholders = ", ".join(f":{c}" for c in col_names)
    insert_sql = f'INSERT INTO iszdta."TEST_{table_name}" ({insert_cols}) VALUES ({placeholders})'
    
    batch = []
    for row in rows:
        record = {}
        for col in col_names:
            val = row.get(col) or row.get(col.upper()) or row.get(col.lower()) or ""
            val = str(val).strip() if val is not None else ""
            
            # Check type
            ptype = col_types.get(col, "")
            if val == "":
                record[col] = None
            elif any(num_t in ptype for num_t in ["INT", "NUMERIC", "DECIMAL", "FLOAT", "DOUBLE", "REAL"]):
                try:
                    if "INT" in ptype:
                        record[col] = int(float(val))
                    else:
                        record[col] = float(val)
                except ValueError:
                    record[col] = None
            else:
                record[col] = val
        batch.append(record)
        
    try:
        with engine.begin() as conn:
            chunk_size = 500
            for i in range(0, len(batch), chunk_size):
                conn.execute(text(insert_sql), batch[i:i + chunk_size])
        print(f"[{table_name}] SUCCESS: Inserted {len(batch)} rows")
    except Exception as e:
        print(f"[{table_name}] FAILED: {e}")
        
    with engine.begin() as conn:
        conn.execute(text(f'DROP TABLE IF EXISTS iszdta."TEST_{table_name}"'))

tables_to_test = [
    "BIKOM1", "BIKOM3", "BIKSEC", "BIKPAS", "BIKIM1", "BIKPV1", "BIKAM1", "BIKAM5", "BIKAM6", "BIKAM7", "BIKEXP", "BIKST3"
]

for t in tables_to_test:
    test_seeding_table(t)
