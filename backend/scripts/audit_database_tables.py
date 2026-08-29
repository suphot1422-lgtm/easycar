import os
import sys
import glob

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
from sqlalchemy import text
from app.database import engine

def main():
    print("=" * 110)
    print("DATABASE AUDIT FOR ALL AS/400 MODULES (PostgreSQL iszdta schema vs as400/iszdta)")
    print("=" * 110)
    
    # 1. Check CSV files in as400/iszdta/
    as400_iszdta_path = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "as400", "iszdta"))
    csv_files = glob.glob(os.path.join(as400_iszdta_path, "*.csv"))
    schema_files = glob.glob(os.path.join(as400_iszdta_path, "*.schema.json"))
    
    csv_tables = {os.path.splitext(os.path.basename(f))[0].lower(): os.path.getsize(f) for f in csv_files}
    schema_tables = {os.path.splitext(os.path.splitext(os.path.basename(f))[0])[0].lower() for f in schema_files}
    
    print(f"AS/400 Source CSV Files found in as400/iszdta/: {len(csv_files)}")
    print(f"AS/400 Schema JSON Files found in as400/iszdta/: {len(schema_files)}")
    print("-" * 110)

    # 2. Check PostgreSQL iszdta schema tables and row counts
    with engine.connect().execution_options(isolation_level="AUTOCOMMIT") as conn:
        res = conn.execute(text("""
            SELECT table_name 
            FROM information_schema.tables 
            WHERE table_schema = 'iszdta'
            ORDER BY table_name;
        """))
        pg_tables = [r[0].lower() for r in res.fetchall()]
        print(f"PostgreSQL tables in 'iszdta' schema: {len(pg_tables)}")
        print("-" * 110)
        
        table_counts = {}
        for t in pg_tables:
            try:
                cnt = conn.execute(text(f'SELECT count(*) FROM iszdta."{t}"')).scalar()
                table_counts[t] = cnt
            except Exception as e:
                table_counts[t] = f"ERR: {type(e).__name__}"
        
        # Print table stats
        print(f"{'TABLE NAME':<25} | {'PG STATUS / ROWS':<20} | {'CSV SIZE (bytes)':<20} | {'SCHEMA JSON':<12}")
        print("-" * 110)
        
        all_unique_tables = sorted(set(pg_tables) | set(csv_tables.keys()) | schema_tables)
        for t in all_unique_tables:
            pg_cnt = table_counts.get(t, "MISSING IN PG")
            csv_sz = csv_tables.get(t, "NO CSV")
            has_sch = "YES" if t in schema_tables else "NO"
            print(f"{t.upper():<25} | {str(pg_cnt):<20} | {str(csv_sz):<20} | {has_sch:<12}")

if __name__ == "__main__":
    main()
