import os
import sys

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
from sqlalchemy import text
from app.database import engine

def main():
    if sys.platform == "win32":
        sys.stdout.reconfigure(encoding="utf-8")
        
    with engine.connect() as conn:
        res = conn.execute(text("""
            SELECT table_name 
            FROM information_schema.tables 
            WHERE table_schema = 'iszdta'
            ORDER BY table_name;
        """))
        raw_tables = [r[0] for r in res.fetchall()]
        print(f"Total tables in iszdta schema: {len(raw_tables)}")
        
        # Build map with lowercase key
        table_map = {}
        for t in raw_tables:
            try:
                cnt = conn.execute(text(f'SELECT count(*) FROM iszdta."{t}"')).scalar()
                table_map[t.lower()] = (t, cnt)
            except Exception as e:
                table_map[t.lower()] = (t, -1)
                
        # Also check public schema tables if any
        res_pub = conn.execute(text("""
            SELECT table_name 
            FROM information_schema.tables 
            WHERE table_schema = 'public'
            ORDER BY table_name;
        """))
        pub_tables = [r[0] for r in res_pub.fetchall()]
        print(f"Total tables in public schema: {len(pub_tables)}")
        
        print("\nAll iszdta tables with row counts:")
        for k in sorted(table_map.keys()):
            exact_name, cnt = table_map[k]
            if cnt > 0:
                print(f"  {exact_name:<25} : {cnt:>8} rows  [HAS DATA]")
            elif cnt == 0:
                print(f"  {exact_name:<25} : {cnt:>8} rows  [EMPTY 0]")
            else:
                print(f"  {exact_name:<25} : ERROR")

if __name__ == "__main__":
    main()
