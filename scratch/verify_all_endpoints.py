import urllib.request
import json

endpoints = {
    "Option 1: codes/main": "http://localhost:8000/api/v1/iszdta/codes/main",
    "Option 2: ssm111": "http://localhost:8000/api/v1/ssm111",
    "Option 3 (Vendors): ssm120/vendors": "http://localhost:8000/api/v1/ssm120/vendors",
    "Option 3 (Customers): ssm120/customers": "http://localhost:8000/api/v1/ssm120/customers",
    "Option 4 (Products): ssm130/products": "http://localhost:8000/api/v1/ssm130/products",
    "Option 5: sales-targets": "http://localhost:8000/api/v1/setup1/sales-targets",
    "Option 6: opening-inventory": "http://localhost:8000/api/v1/setup1/opening-inventory",
    "Option 7: frame-numbers": "http://localhost:8000/api/v1/setup1/frame-numbers",
    "Option 8: ar-outstanding": "http://localhost:8000/api/v1/setup1/ar-outstanding",
    "Option 9: ar-payments": "http://localhost:8000/api/v1/setup1/ar-payments",
    "Option 10: ap-outstanding": "http://localhost:8000/api/v1/setup1/ap-outstanding",
    "Option 11: ap-payments": "http://localhost:8000/api/v1/setup1/ap-payments",
    "Option 12: input-tax-outstanding": "http://localhost:8000/api/v1/setup1/input-tax-outstanding",
    "Option 14: ssm260/search": "http://localhost:8000/api/v1/setup1/ssm260/search",
    "Option 22 (Report SSR110)": "http://localhost:8000/api/v1/reports/ssr110"
}

print("Starting endpoint verification...")
all_ok = True
for name, url in endpoints.items():
    try:
        req = urllib.request.Request(url)
        with urllib.request.urlopen(req, timeout=5) as response:
            status = response.getcode()
            body = response.read().decode('utf-8')
            data = json.loads(body)
            # Check length/structure of returned JSON
            count = len(data.get("items", [])) if "items" in data else len(data)
            print(f"[OK] {name:<30} -> Status: {status}, items/keys found: {count}")
    except Exception as e:
        print(f"[FAIL] {name:<30} -> Error: {e}")
        all_ok = False

if all_ok:
    print("\nAll endpoints are responding correctly!")
else:
    print("\nSome endpoints failed.")
