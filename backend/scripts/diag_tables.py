import os
import sys

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
from sqlalchemy import text
from app.database import engine

def main():
    with engine.connect() as conn:
        res = conn.execute(text("""
            SELECT table_name 
            FROM information_schema.tables 
            WHERE table_schema = 'iszdta'
            ORDER BY table_name;
        """))
        raw_tables = [r[0] for r in res.fetchall()]
        print(f"Total raw tables in iszdta: {len(raw_tables)}")
        
        results = []
        for t in raw_tables:
            try:
                cnt = conn.execute(text(f'SELECT count(*) FROM iszdta."{t}"')).scalar()
                results.append((t, cnt, "OK"))
            except Exception as e:
                results.append((t, 0, f"ERR: {e}"))
        
        print("\n--- TABLES WITH DATA (> 0 rows) ---")
        with_data = [r for r in results if r[1] > 0]
        for t, cnt, st in sorted(with_data, key=lambda x: x[0]):
            print(f"  {t:<30}: {cnt:>8} rows")
            
        print(f"\nTotal tables with data: {len(with_data)} / {len(raw_tables)}")
        
        print("\n--- TABLES WITH 0 ROWS ---")
        empty = [r for r in results if r[1] == 0 and r[2] == "OK"]
        for t, cnt, st in sorted(empty, key=lambda x: x[0]):
            print(f"  {t:<30}: {cnt:>8} rows")
            
        print(f"\nTotal empty tables: {len(empty)} / {len(raw_tables)}")

if __name__ == "__main__":
    main()
