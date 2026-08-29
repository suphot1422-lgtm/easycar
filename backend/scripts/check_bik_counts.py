import os
import sys

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
from sqlalchemy import text
from app.database import engine

def main():
    if sys.platform == "win32":
        sys.stdout.reconfigure(encoding="utf-8")
        
    with engine.connect() as conn:
        print("Checking tables related to CAR (BIKOM*, BIKRM*, BIKAM*, BIKST*, BIKPM*):")
        res = conn.execute(text("""
            SELECT table_name 
            FROM information_schema.tables 
            WHERE table_schema = 'iszdta'
            ORDER BY table_name;
        """))
        all_tables = [r[0] for r in res.fetchall()]
        
        for t in all_tables:
            if any(t.startswith(prefix) for prefix in ["BIKOM", "BIKRM", "BIKAM", "BIKST", "BIKPM", "BIKCM", "BIKVM", "BIKMP", "BIKSV"]):
                cnt = conn.execute(text(f'SELECT count(*) FROM iszdta."{t}"')).scalar()
                print(f"  {t:<15}: {cnt:>8} rows")

if __name__ == "__main__":
    main()
