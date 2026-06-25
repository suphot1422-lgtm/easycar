import urllib.request
import urllib.parse
import json

frame = "MP1NPR75KRT103445"

print("--- Testing SSM260 Withdraw API ---")

# 1. Search before withdraw
try:
    with urllib.request.urlopen(f"http://localhost:8000/api/v1/setup1/ssm260/search?search={frame}") as res:
        data = json.loads(res.read().decode())
        items = data.get("items", [])
        if items:
            item = items[0]
            print(f"Before Withdraw: frame={item['frame_no']}, cust_no={item['cust_no']}, cust_name_th={item['cust_name_th']}")
        else:
            print(f"Chassis {frame} not found in search")
except Exception as e:
    print("Search before failed:", e)

# 2. Perform withdraw
try:
    req = urllib.request.Request(
        f"http://localhost:8000/api/v1/setup1/ssm260/withdraw/{frame}",
        method="POST"
    )
    with urllib.request.urlopen(req) as res:
        print("Withdraw Status:", res.status)
        item = json.loads(res.read().decode())
        print(f"Withdraw Response: frame={item['frame_no']}, cust_no={item['cust_no']!r}, cust_name_th={item['cust_name_th']!r}")
except Exception as e:
    print("Withdraw POST failed:", e)

# 3. Search after withdraw (should not appear in reserved list or have empty cust_no)
try:
    with urllib.request.urlopen(f"http://localhost:8000/api/v1/setup1/ssm260/search") as res:
        data = json.loads(res.read().decode())
        items = data.get("items", [])
        found = any(i['frame_no'].strip() == frame for i in items)
        print(f"After Withdraw: Is {frame} still in reserved list? {found}")
except Exception as e:
    print("Search after failed:", e)

# 4. Restore database state using direct DB connection
import sys
sys.path.append("c:/opSoft/backend")
from app.database import SessionLocal
from app.models import SetupFrameNumber

db = SessionLocal()
try:
    obj = db.get(SetupFrameNumber, frame)
    if obj:
        obj.cust_no = "2669598"
        obj.cust_name = "Ҫ ӡѴ"
        obj.cust_name_th = "Ҫ ӡѴ"
        db.commit()
        print(f"Database restored for {frame} successfully")
except Exception as e:
    print("Restore database failed:", e)
finally:
    db.close()
