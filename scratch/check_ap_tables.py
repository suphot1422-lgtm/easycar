import sys
sys.path.append('c:/opSoft/backend')
from app.database import SessionLocal
from sqlalchemy import text

db = SessionLocal()

print("Sample Date columns in BIKYM1:")
rows = db.execute(text('SELECT "IDTYM1", "DDTYM1", "DNOYM1" FROM iszdta."BIKYM1" WHERE "IDTYM1" > 0 LIMIT 5')).fetchall()
for r in rows:
    print(f"  IDTYM1: {r[0]} | DDTYM1: {r[1]} | DocNo: {r[2]}")

db.close()
