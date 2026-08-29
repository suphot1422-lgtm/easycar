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
            SELECT column_name 
            FROM information_schema.columns 
            WHERE table_schema = 'iszdta' AND table_name = 'BIKOM1'
            ORDER BY ordinal_position
        """)).fetchall()
        print(f"BIKOM1 columns ({len(res)}):")
        print([r[0] for r in res])

if __name__ == "__main__":
    main()
