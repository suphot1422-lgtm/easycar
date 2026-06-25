import sys
sys.path.append("c:/opSoft/backend")
from app.database import SessionLocal
from app.models import SetupFrameNumber
from sqlalchemy import text

db = SessionLocal()
try:
    # 1. Row count
    cnt = db.query(SetupFrameNumber).count()
    print("Total rows in BIKSTY:", cnt)
    
    # 2. Count of rows with cust_no set
    reserved_cnt = db.query(SetupFrameNumber).filter(
        SetupFrameNumber.cust_no != None,
        SetupFrameNumber.cust_no != ""
    ).count()
    print("Reserved chassis count:", reserved_cnt)
    
    # 3. Print first 5 reserved rows
    reserved = db.query(SetupFrameNumber).filter(
        SetupFrameNumber.cust_no != None,
        SetupFrameNumber.cust_no != ""
    ).limit(5).all()
    for idx, r in enumerate(reserved):
        print(f"Row {idx+1}: frame_no={r.frame_no}, cust_no={r.cust_no}, cust_name={r.cust_name_th}, status={r.status}")

    # 4. Print raw columns of first row
    raw = db.execute(text("SELECT * FROM iszdta.\"BIKSTY\" LIMIT 1")).fetchone()
    print("Raw first row keys & values:", raw)
except Exception as e:
    print("Error:", e)
finally:
    db.close()
