import urllib.request
import json

for ep in ['/api/v1/billing/orders', '/api/v1/billing/invoices', '/api/v1/billing/statements']:
    try:
        with urllib.request.urlopen('http://127.0.0.1:8000' + ep) as r:
            d = json.loads(r.read().decode())
            print(f"Local {ep:<30} -> 200 OK | total = {d.get('total', len(d.get('items', [])))} rows")
    except Exception as e:
        print(f"Local {ep:<30} -> ERROR: {e}")
