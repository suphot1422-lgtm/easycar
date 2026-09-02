import urllib.request
import sys

if sys.platform == "win32":
    sys.stdout.reconfigure(encoding="utf-8")

for name, url in [
    ('FastAPI Backend (/api/v1/codes)', 'http://127.0.0.1:8000/api/v1/codes'),
    ('Next.js Frontend (/)', 'http://localhost:3000'),
    ('CAR Sales (/car-sales/crm110)', 'http://localhost:3000/car-sales/crm110'),
    ('Billing (/billing/arm110)', 'http://localhost:3000/billing/arm110')
]:
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=5) as r:
            print(f"[ONLINE] {name:<35} -> HTTP {r.status} OK")
    except Exception as e:
        print(f"[OFFLINE] {name:<35} -> Error: {e}")
