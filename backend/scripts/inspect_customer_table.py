import sys
import os
sys.path.insert(0, "c:/opSoft/backend")

from sqlalchemy import text
from app.database import engine, Base
from sqlalchemy.orm import Session

def main():
    with engine.connect() as conn:
        print("Connected to PostgreSQL!")
        res = conn.execute(text("""
            SELECT column_name, data_type, character_maximum_length
            FROM information_schema.columns
            WHERE table_schema = 'iszdta' AND table_name = 'BIKCMY'
            ORDER BY ordinal_position
        """))
        print("\nColumns of iszdta.BIKCMY:")
        for r in res:
            print(f"  {r[0]} ({r[1]} {r[2] or ''})")
            
if __name__ == "__main__":
    main()
