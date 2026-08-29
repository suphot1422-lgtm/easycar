import urllib.request
import json
import ssl

ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE

urls = [
    ("Health Check", "https://opensoft.aimar.cloud/health"),
    ("CAR Orders (CRM110)", "https://opensoft.aimar.cloud/api/v1/car/orders"),
    ("AP Vendors (APQ110)", "https://opensoft.aimar.cloud/api/v1/ap/vendors"),
    ("AR Customers (ARQ110)", "https://opensoft.aimar.cloud/api/v1/ar/customers"),
    ("GL Accounts (GLM110)", "https://opensoft.aimar.cloud/api/v1/gl/accounts"),
    ("PUR Orders (PUR210)", "https://opensoft.aimar.cloud/api/v1/purchasing/orders"),
    ("RED Plates (RPM110)", "https://opensoft.aimar.cloud/api/v1/red/plates"),
    ("REG (RGM210)", "https://opensoft.aimar.cloud/api/v1/reg/registrations"),
    ("SERV Jobs (MRM110)", "https://opensoft.aimar.cloud/api/v1/serv/jobs"),
]

print("=" * 90)
print("TESTING LIVE SERVER: https://opensoft.aimar.cloud")
print("=" * 90)

for name, u in urls:
    try:
        req = urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, context=ctx, timeout=10) as resp:
            data = json.loads(resp.read().decode())
            if isinstance(data, dict):
                total = data.get("total", len(data.get("items", [])))
                items_cnt = len(data.get("items", []))
                print(f"{name:<25} | 200 OK | total = {total}, items in page = {items_cnt}")
            elif isinstance(data, list):
                print(f"{name:<25} | 200 OK | {len(data)} items")
            else:
                print(f"{name:<25} | 200 OK | {data}")
    except Exception as e:
        print(f"{name:<25} | ERROR  | {e}")
