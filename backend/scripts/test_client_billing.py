import os
import sys
if sys.platform == "win32":
    sys.stdout.reconfigure(encoding="utf-8")

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from starlette.testclient import TestClient
from app.main import app

client = TestClient(app)

for ep in ['/api/v1/billing/orders', '/api/v1/billing/invoices', '/api/v1/billing/statements']:
    r = client.get(ep)
    print(f"{ep:<30} -> Status: {r.status_code} | {r.text[:100]}")
