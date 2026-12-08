"""
auto_seed.py — Robust Auto-create and populate AS/400 tables in schema iszdta
from embedded CSV data when the deployed backend starts in Docker/Coolify.

Called from app/main.py lifespan on startup.
"""
from __future__ import annotations
import csv
import json
import os
from pathlib import Path
from sqlalchemy import text
from sqlalchemy.engine import Engine

SEED_DIR = Path(__file__).parent / "seed_data"

# Prioritized list of essential tables for all 20 AS/400 modernized systems
PRIORITY_TABLES = [
    # 1. SETSRC (Master setup & codes)
    "BIKCDE", "BIKDTC", "BIKVM1", "BIKVM3", "BIKVM4", "BIKVM5", "BIKCM1", "BIKCM3", "BIKPM1", "BIKPM2",
    # 2. APSRC (Accounts Payable)
    "BIKYM1", "BIKYM2", "BIKYM3", "BIKYM4", "BIKYM5", "BIKMP3", "BIKPV1",
    # 3. ARSRC (Accounts Receivable)
    "GSKCSL", "BIKAM1", "BIKAM2", "BIKAM3", "BIKAM4", "BIKCMX", "BIKCMY",
    # 4. AUTSRC (Authorizations)
    "BIKSEC", "BIKPAS", "BIKSBN", "BIKAUT", "BIKAS9",
    # 5. CARSRC (Car Sales)
    "BIKOM1", "BIKOM2", "BIKOM5", "BIKAM5", "BIKRM1",
    # 6. CUSSRC (Billing & Invoices)
    "BIKOM3", "BIKOM4",
    # 7. DAYSRC (Daily Operations)
    "BIKPV1", "BIKIM1", "BIKOT1", "BIKRT4",
    # 8. GLSRC (General Ledger)
    "GSKAC1", "GSKAC2", "GSKGMM", "GSKGT1", "GSKGT2", "GSKORG", "GSKTYY", "GSKDTE", "GSKCM2", "GSKCM3",
    # 9. IDEASRC (Service Subcontractors)
    "BIKSV1",
    # 10. INVSRC (Inventory Control)
    "BIKPM3", "BIKPM4", "BIKPM5", "BIKST3", "BIKSTY", "BIKPMR",
    # 11. KBSRC (Kickback & Rebate)
    "BIKAM6",
    # 12. MONSRC (Monthly Operations & Audit)
    "GSKACM",
    # 13. PAYSRC (Payroll & Compensation)
    "PAYMAS", "PAYTAB", "PAYSAL", "PAYTRN",
    # 14. PMTSRC (Promotions)
    "BIKPMT",
    # 15. PURSRC (Purchasing & PO)
    "BIKPT1",
    # 16. RECSRC (Receipts Analysis)
    "BIKMP1",
    # 17. REDSRC (Red Plates Management)
    "BIKRM2", "BIKRM3",
    # 18. REGSRC (Vehicle Registration)
    "BIKAM7", "BIKEXP",
    # 19. SALSRC (Sales Analysis)
    "BIKMAS",
    # 20. SERVSRC (Parts & Service)
    "BIKSEV"
]


def _seed_table(engine: Engine, table: str) -> None:
    schema_file = SEED_DIR / f"{table}.schema.json"
    csv_file = SEED_DIR / f"{table}.csv"

    if not schema_file.exists():
        schema_file = SEED_DIR / f"{table.lower()}.schema.json"
    if not csv_file.exists():
        csv_file = SEED_DIR / f"{table.lower()}.csv"

    if not schema_file.exists() or not csv_file.exists():
        return

    with open(schema_file, encoding="utf-8") as f:
        schema_cols = json.load(f)

    col_defs = ", ".join(
        f'"{c["column_name"]}" {c["pg_type"]}' for c in schema_cols
    )
    col_names = [c["column_name"] for c in schema_cols]
    col_types = {c["column_name"]: c["pg_type"].upper() for c in schema_cols}

    ddl = f'''
        CREATE SCHEMA IF NOT EXISTS iszdta;
        CREATE TABLE IF NOT EXISTS iszdta."{table}" (
            {col_defs}
        );
    '''

    with engine.begin() as conn:
        conn.execute(text(ddl))

        # Check if table already has data
        try:
            existing = conn.execute(
                text(f'SELECT COUNT(*) FROM iszdta."{table}"')
            ).scalar()
            if existing and existing > 0:
                return
        except Exception:
            pass

        # Check actual columns in DB table
        try:
            db_cols = {row[0].upper() for row in conn.execute(text(f"""
                SELECT column_name FROM information_schema.columns
                WHERE table_schema = 'iszdta' AND table_name = '{table}'
            """)).fetchall()}
        except Exception:
            db_cols = set()

    # Load CSV and insert
    with open(csv_file, encoding="utf-8-sig", errors="replace") as f:
        reader = csv.DictReader(f)
        rows = list(reader)

    if not rows:
        return

    # Filter insert columns to only those that exist in the DB table
    target_cols = [c for c in col_names if c.upper() in db_cols] if db_cols else col_names
    has_cno_in_bikym3 = table == "BIKYM3" and "CNOYM3" in db_cols and "CNOYM3" not in target_cols
    if has_cno_in_bikym3:
        target_cols.append("CNOYM3")

    insert_cols = ", ".join(f'"{c}"' for c in target_cols)
    placeholders = ", ".join(f":{c}" for c in target_cols)
    insert_sql = (
        f'INSERT INTO iszdta."{table}" ({insert_cols}) VALUES ({placeholders})'
    )

    batch = []
    for row in rows:
        record = {}
        for col in col_names:
            val = row.get(col) or row.get(col.upper()) or row.get(col.lower()) or ""
            val = str(val).strip() if val is not None else ""
            
            # Robust type conversion
            ptype = col_types.get(col, "")
            if val == "":
                record[col] = None
            elif any(num_t in ptype for num_t in ["INT", "NUMERIC", "DECIMAL", "FLOAT", "DOUBLE", "REAL"]):
                try:
                    if "INT" in ptype:
                        record[col] = int(float(val))
                    else:
                        record[col] = float(val)
                except (ValueError, TypeError):
                    record[col] = None
            else:
                record[col] = val
        if has_cno_in_bikym3:
            record["CNOYM3"] = record.get("VNOYM3")
        batch.append(record)

    # Insert in chunks of 500
    chunk_size = 500
    with engine.begin() as conn:
        for i in range(0, len(batch), chunk_size):
            chunk = batch[i:i + chunk_size]
            conn.execute(text(insert_sql), chunk)

    print(f"[auto_seed] {table}: successfully initialized {len(batch)} rows")


def seed_missing_tables(engine: Engine) -> None:
    """Seed all available table CSVs if not yet populated."""
    print(f"[auto_seed] Checking and seeding all available database tables from {SEED_DIR}...")
    csv_files = list(SEED_DIR.glob("*.csv"))
    all_table_names = list(dict.fromkeys(PRIORITY_TABLES + [f.stem.upper() for f in csv_files]))

    seeded_count = 0
    for table in all_table_names:
        try:
            _seed_table(engine, table)
            seeded_count += 1
        except Exception as e:
            print(f"[auto_seed] Error seeding {table}: {e}")
    try:
        from app.api.shared.salesman_master import sync_paymas_and_widen_columns
        sync_paymas_and_widen_columns(engine)
    except Exception as e:
        print(f"[auto_seed] Error syncing PAYMAS / widening salesman columns: {e}")
    try:
        with engine.begin() as conn:
            r1 = conn.execute(text("""
                UPDATE iszdta."BIKPM1"
                SET "WHSPM1" = 'W00'
                WHERE TRIM(COALESCE("WHSPM1", '')) IN ('WOO', 'WO0', 'WO')
            """))
            r2 = conn.execute(text("""
                UPDATE iszdta."BIKPM1"
                SET "WHSPM1" = 'S00'
                WHERE TRIM(COALESCE("WHSPM1", '')) = 'SOO'
            """))
            fixed = (r1.rowcount or 0) + (r2.rowcount or 0)
            if fixed > 0:
                print(f"[auto_seed] Normalized {fixed} legacy BIKPM1.WHSPM1 typos (WOO/WO0/WO->W00, SOO->S00)")
    except Exception as e:
        print(f"[auto_seed] Error normalizing BIKPM1.WHSPM1: {e}")
    print(f"[auto_seed] Completed check for {len(all_table_names)} tables.")
