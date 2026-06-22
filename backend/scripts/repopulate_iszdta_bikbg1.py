import os
import csv
import json
import psycopg2
import psycopg2.extras

PG_DSN = "postgresql://opsoft:opsoft123@localhost:5432/opsoft_db"
PG_SCHEMA = "iszdta"
TABLE_NAME = "BIKBG1"

BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SCHEMA_PATH = os.path.join(BASE_DIR, "as400", "iszdta", f"{TABLE_NAME}.schema.json")
CSV_PATH = os.path.join(BASE_DIR, "as400", "iszdta", f"{TABLE_NAME}.csv")

def main():
    print(f"Reading schema definition from: {SCHEMA_PATH}")
    with open(SCHEMA_PATH, "r", encoding="utf-8") as f:
        columns = json.load(f)

    print(f"Reading CSV data from: {CSV_PATH}")
    with open(CSV_PATH, "r", encoding="utf-8-sig") as f:
        reader = csv.reader(f)
        header = next(reader)
        rows = list(reader)

    print(f"Connecting to PostgreSQL database...")
    conn = psycopg2.connect(PG_DSN)
    conn.set_client_encoding('utf8')
    
    col_defs = ", ".join(f'"{c["column_name"]}" {c["pg_type"]}' for c in columns)
    col_names_quoted = ", ".join(f'"{c["column_name"]}"' for c in columns)
    placeholders = ", ".join(["%s"] * len(columns))

    with conn.cursor() as cur:
        # Recreate schema/table
        print(f"Dropping and recreating table {PG_SCHEMA}.\"{TABLE_NAME}\"...")
        cur.execute(f'CREATE SCHEMA IF NOT EXISTS "{PG_SCHEMA}"')
        cur.execute(f'DROP TABLE IF EXISTS "{PG_SCHEMA}"."{TABLE_NAME}" CASCADE')
        cur.execute(f'CREATE TABLE "{PG_SCHEMA}"."{TABLE_NAME}" ({col_defs})')
        conn.commit()

        # Build import batch
        print(f"Importing {len(rows)} row(s) into {PG_SCHEMA}.\"{TABLE_NAME}\"...")
        batch = []
        for row in rows:
            cleaned = []
            for i, val in enumerate(row):
                col_type = columns[i]["data_type"].strip()
                if val == "" and col_type in ("DECIMAL", "NUMERIC", "ZONED", "INTEGER", "BIGINT", "SMALLINT", "FLOAT"):
                    cleaned.append(None)
                else:
                    cleaned.append(val if val != "" else None)
            batch.append(cleaned)

        if batch:
            psycopg2.extras.execute_batch(
                cur,
                f'INSERT INTO "{PG_SCHEMA}"."{TABLE_NAME}" ({col_names_quoted}) VALUES ({placeholders})',
                batch
            )
        conn.commit()
        print("OK Table repopulated successfully!")

    conn.close()

if __name__ == "__main__":
    main()
