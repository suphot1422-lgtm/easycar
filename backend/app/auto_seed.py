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

        # Check actual columns & nullability in DB table
        try:
            col_rows = conn.execute(text(f"""
                SELECT column_name, is_nullable FROM information_schema.columns
                WHERE table_schema = 'iszdta' AND table_name = '{table}'
            """)).fetchall()
            db_cols = {row[0].upper() for row in col_rows}
            not_null_cols = {row[0].upper() for row in col_rows if str(row[1]).upper() == "NO"}
        except Exception:
            db_cols = set()
            not_null_cols = set()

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
        f'INSERT INTO iszdta."{table}" ({insert_cols}) VALUES ({placeholders}) ON CONFLICT DO NOTHING'
    )

    batch = []
    for row in rows:
        record = {}
        for col in col_names:
            val = row.get(col) or row.get(col.upper()) or row.get(col.lower()) or ""
            val = str(val).strip() if val is not None else ""
            
            # Robust type conversion (AS/400 CHAR columns use "" not NULL so ORM PKs succeed)
            ptype = col_types.get(col, "")
            is_num = any(num_t in ptype for num_t in ["INT", "NUMERIC", "DECIMAL", "FLOAT", "DOUBLE", "REAL"])
            is_str = any(str_t in ptype for str_t in ["CHAR", "TEXT"])
            if val == "":
                if is_str:
                    record[col] = ""
                elif is_num and col.upper() in not_null_cols:
                    record[col] = 0
                else:
                    record[col] = None
            elif is_num:
                try:
                    if "INT" in ptype or ("," not in ptype and "FLOAT" not in ptype and "DOUBLE" not in ptype and "REAL" not in ptype):
                        record[col] = int(float(val))
                    else:
                        record[col] = float(val)
                except (ValueError, TypeError):
                    record[col] = 0 if col.upper() in not_null_cols else None
            else:
                record[col] = val
        if has_cno_in_bikym3:
            record["CNOYM3"] = record.get("VNOYM3") or ""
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
    try:
        with engine.begin() as conn:
            conn.execute(text("""
                DO $$
                BEGIN
                    IF EXISTS (
                        SELECT 1 FROM information_schema.columns
                        WHERE table_schema = 'iszdta' AND table_name = 'BIKYM1'
                          AND column_name = 'INVYM1' AND data_type = 'character varying'
                          AND COALESCE(character_maximum_length, 0) < 15
                    ) THEN
                        ALTER TABLE iszdta."BIKYM1" ALTER COLUMN "INVYM1" TYPE VARCHAR(15);
                    END IF;
                END $$;
            """))
    except Exception as e:
        print(f"[auto_seed] Error widening BIKYM1.INVYM1: {e}")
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

    _seed_setup_products_from_bikpm1(engine)
    _seed_vendors_from_bikvm1(engine)
    print(f"[auto_seed] Completed check for {len(all_table_names)} tables.")


def _seed_setup_products_from_bikpm1(engine: Engine) -> None:
    """Populate iszdta.setup_products from iszdta.BIKPM1 ONLY if setup_products is empty."""
    try:
        with engine.begin() as conn:
            existing = conn.execute(text("SELECT COUNT(*) FROM iszdta.setup_products")).scalar()
            if existing and existing > 0:
                return
            bikpm1_count = conn.execute(text('SELECT COUNT(*) FROM iszdta."BIKPM1"')).scalar()
            if not bikpm1_count:
                return
            res = conn.execute(text("""
                INSERT INTO iszdta.setup_products (
                    company, item_no,
                    thai_name_line1, thai_name_line2, eng_name_line1, eng_name_line2,
                    unit_name_th1, unit_name_th2, unit_name_th3,
                    unit_name_en1, unit_name_en2, unit_name_en3,
                    conv_qty1, conv_qty2,
                    std_cost1, std_cost2, std_cost3,
                    avg_cost1, avg_cost2, avg_cost3,
                    price1, price2, price3,
                    crit_stock1, crit_stock2, crit_stock3,
                    def_whs, pct_commission, discount_code, bom_level,
                    cal_depreciation, depreciation_years,
                    item_class, sub_item_class, item_series, acc_code,
                    lot_process, lot_calculation_method, update_stock,
                    brand_code, cylinder_capacity, insurance_code,
                    insurance_amount1, insurance_amount2, abb_code,
                    frame_format, model_group, item_type, image_url, status, created_by
                )
                SELECT
                    '99',
                    LEFT(TRIM("ITNPM1"), 20),
                    LEFT(TRIM(COALESCE("TN1PM1", '')), 100),
                    LEFT(TRIM(COALESCE("TN2PM1", '')), 100),
                    LEFT(TRIM(COALESCE("EN1PM1", '')), 80),
                    LEFT(TRIM(COALESCE("EN2PM1", '')), 80),
                    LEFT(TRIM(COALESCE("UT1PM1", '')), 10),
                    LEFT(TRIM(COALESCE("UT2PM1", '')), 10),
                    '',
                    LEFT(TRIM(COALESCE("UE1PM1", '')), 10),
                    LEFT(TRIM(COALESCE("UE2PM1", '')), 10),
                    '',
                    COALESCE("CVTPM1", 1)::DOUBLE PRECISION,
                    1.0,
                    COALESCE("UC1PM1", 0)::DOUBLE PRECISION,
                    COALESCE("UC2PM1", 0)::DOUBLE PRECISION,
                    0.0,
                    COALESCE("AC1PM1", 0)::DOUBLE PRECISION,
                    COALESCE("AC2PM1", 0)::DOUBLE PRECISION,
                    0.0,
                    COALESCE("UP1PM1", 0)::DOUBLE PRECISION,
                    COALESCE("UP2PM1", 0)::DOUBLE PRECISION,
                    0.0,
                    COALESCE("CT1PM1", 0)::INTEGER,
                    COALESCE("CT2PM1", 0)::INTEGER,
                    0,
                    LEFT(TRIM(COALESCE("WHSPM1", '')), 3),
                    COALESCE("PSCPM1", 0)::DOUBLE PRECISION,
                    CASE WHEN COALESCE("PWRPM1", 0) > 0
                         THEN LEFT(TRIM(CAST("PWRPM1"::INTEGER AS TEXT)), 3)
                         ELSE '' END,
                    COALESCE("LVLPM1", 0)::INTEGER,
                    COALESCE(NULLIF(LEFT(TRIM(COALESCE("GEAPM1", '')), 1), ''), 'N'),
                    COALESCE("LVLPM1", 0)::INTEGER,
                    LEFT(TRIM(COALESCE("ITCPM1", '')), 2),
                    '',
                    LEFT(TRIM(COALESCE("SRSPM1", '')), 3),
                    '',
                    COALESCE(NULLIF(LEFT(TRIM(COALESCE("LOTPM1", '')), 1), ''), 'N'),
                    '1',
                    COALESCE(NULLIF(LEFT(TRIM(COALESCE("STKPM1", '')), 1), ''), 'Y'),
                    LEFT(TRIM(COALESCE("BRDPM1", '')), 10),
                    COALESCE("CASPM1", 0)::INTEGER,
                    COALESCE("CT1PM1", 0)::INTEGER,
                    COALESCE("AC1PM1", 0)::DOUBLE PRECISION,
                    COALESCE("AC2PM1", 0)::DOUBLE PRECISION,
                    LEFT(TRIM(COALESCE("CHSPM1", '')), 10),
                    '',
                    '',
                    CASE WHEN TRIM(COALESCE("ITCPM1", '')) IN ('1','2','3','4','5','6','7','8','9')
                         THEN 'V' ELSE 'S' END,
                    '',
                    COALESCE(NULLIF(LEFT(TRIM(COALESCE("STSPM1", '')), 1), ''), 'A'),
                    'AS400_AUTO_SEED'
                FROM iszdta."BIKPM1"
                WHERE TRIM(COALESCE("ITNPM1", '')) != ''
                ON CONFLICT (company, item_no) DO NOTHING
            """))
            print(f"[auto_seed] setup_products: populated {res.rowcount or 0} rows from BIKPM1")
    except Exception as e:
        print(f"[auto_seed] Error populating setup_products from BIKPM1: {e}")


def _seed_vendors_from_bikvm1(engine: Engine) -> None:
    """Populate iszdta.vendors from iszdta.BIKVM1+BIKVM3+BIKVMP ONLY if vendors is empty."""
    try:
        with engine.begin() as conn:
            existing = conn.execute(text("SELECT COUNT(*) FROM iszdta.vendors")).scalar()
            if existing and existing > 0:
                return
            bikvm1_count = conn.execute(text('SELECT COUNT(*) FROM iszdta."BIKVM1"')).scalar()
            if not bikvm1_count:
                return
            res = conn.execute(text("""
                INSERT INTO iszdta.vendors (
                    vend_no, status, vend_name_en, vend_name_th, pre_name,
                    addr1, addr2, addr3, region_code, area_code, sub_area_code,
                    amphur_code, zip_code, vend_type, contact1, order_type,
                    start_date_raw, tax_id, tax_type, type_income, type_income2,
                    pct_tax, contact2, bank_code, bank_acc_no, beneficiary_chg
                )
                SELECT
                    LEFT(TRIM(m1."VNOVM1"), 5),
                    NULLIF(LEFT(TRIM(COALESCE(m1."STSVM1", '')), 1), ''),
                    NULLIF(LEFT(TRIM(COALESCE(m1."ENMVM1", '')), 35), ''),
                    NULLIF(LEFT(TRIM(COALESCE(m1."TNMVM1", '')), 50), ''),
                    NULLIF(LEFT(TRIM(COALESCE(mp."PREVM1", '')), 14), ''),
                    NULLIF(LEFT(TRIM(COALESCE(m1."TA1VM1", '')), 50), ''),
                    NULLIF(LEFT(TRIM(COALESCE(m1."TA2VM1", '')), 50), ''),
                    NULLIF(LEFT(TRIM(COALESCE(m1."TA3VM1", '')), 50), ''),
                    NULLIF(LEFT(TRIM(COALESCE(m1."REGVM1", '')), 1), ''),
                    NULLIF(LEFT(TRIM(COALESCE(m1."AREVM1", '')), 1), ''),
                    NULLIF(LEFT(TRIM(COALESCE(m1."SUBVM1", '')), 1), ''),
                    NULLIF(LEFT(TRIM(COALESCE(m1."AMPVM1", '')), 2), ''),
                    NULLIF(LEFT(TRIM(COALESCE(m1."ZIPVM1", '')), 5), ''),
                    NULLIF(LEFT(TRIM(COALESCE(m1."VTPVM1", '')), 2), ''),
                    NULLIF(LEFT(TRIM(COALESCE(m1."CPSVM1", '')), 4), ''),
                    NULLIF(LEFT(TRIM(COALESCE(m1."OTPVM1", '')), 1), ''),
                    m1."SDTVM1"::INTEGER,
                    NULLIF(LEFT(TRIM(COALESCE(m3."TAXVM3", '')), 13), ''),
                    NULLIF(LEFT(TRIM(COALESCE(m3."TTXVM3", '')), 1), ''),
                    NULLIF(LEFT(TRIM(COALESCE(m3."TPIVM3", '')), 2), ''),
                    NULLIF(LEFT(TRIM(COALESCE(m3."TP1VM3", '')), 2), ''),
                    m3."VPCVM3",
                    NULLIF(LEFT(TRIM(COALESCE(m3."CP2VM3", '')), 5), ''),
                    NULLIF(LEFT(TRIM(COALESCE(m3."BNKVM3", '')), 3), ''),
                    NULLIF(LEFT(TRIM(COALESCE(m3."BNOVM3", '')), 15), ''),
                    NULLIF(LEFT(TRIM(COALESCE(m3."BNFVM3", '')), 1), '')
                FROM iszdta."BIKVM1" m1
                LEFT JOIN iszdta."BIKVM3" m3 ON TRIM(m1."VNOVM1") = TRIM(m3."VNOVM3")
                LEFT JOIN iszdta."BIKVMP" mp ON TRIM(m1."VNOVM1") = TRIM(mp."VNOVM1")
                WHERE TRIM(COALESCE(m1."VNOVM1", '')) != ''
                ON CONFLICT (vend_no) DO NOTHING
            """))
            print(f"[auto_seed] vendors: populated {res.rowcount or 0} rows from BIKVM1")
    except Exception as e:
        print(f"[auto_seed] Error populating vendors from BIKVM1: {e}")
