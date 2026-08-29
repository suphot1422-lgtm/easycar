import os
import sys

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
from sqlalchemy import text
from app.database import engine

def main():
    if sys.platform == "win32":
        sys.stdout.reconfigure(encoding="utf-8")
        
    with engine.connect() as conn:
        print("1. Vendors (BIKVM1):")
        res = conn.execute(text('SELECT "VNOVM1", "TNMVM1" FROM iszdta."BIKVM1" LIMIT 3')).fetchall()
        for r in res:
            print(f"   - {r[0]}: {r[1]}")
            
        print("\n2. Customers (BIKCM1):")
        res = conn.execute(text('SELECT "CNOCM1", "TNMCM1" FROM iszdta."BIKCM1" LIMIT 3')).fetchall()
        for r in res:
            print(f"   - {r[0]}: {r[1]}")
            
        print("\n3. Car Orders (BIKOM5):")
        res = conn.execute(text('SELECT "ORDOM5", "CNOOM5", "PRDOM5" FROM iszdta."BIKOM5" LIMIT 3')).fetchall()
        for r in res:
            print(f"   - {r[0]}: CNO={r[1]}, PRD={r[2]}")

if __name__ == "__main__":
    main()
