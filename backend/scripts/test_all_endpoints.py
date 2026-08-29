import urllib.request
import json

endpoints = [
    ("1. SETSRC", "/api/v1/ssm120/vendors"),
    ("2. APSRC", "/api/v1/ap/vendors"),
    ("3. ARSRC", "/api/v1/ar/customers"),
    ("4. AUTSRC", "/api/v1/aut/users"),
    ("5. CARSRC (CRM110)", "/api/v1/car/orders"),
    ("5. CARSRC (Deposits)", "/api/v1/car/deposits"),
    ("5. CARSRC (Inventory)", "/api/v1/car/inventory"),
    ("6. CUSSRC (Billing)", "/api/v1/billing/orders"),
    ("7. DAYSRC (Daily)", "/api/v1/daily/summary"),
    ("8. GLSRC (Accounts)", "/api/v1/gl/accounts"),
    ("8. GLSRC (Journals)", "/api/v1/gl/journals"),
    ("9. IDEASRC", "/api/v1/idea/subcontractors"),
    ("10. INVSRC (Items)", "/api/v1/inv/items"),
    ("11. KBSRC", "/api/v1/kb/records"),
    ("12. MONSRC (Audit)", "/api/v1/monthly/audit"),
    ("13. PAYSRC (Employees)", "/api/v1/payroll/employees"),
    ("13. PAYSRC (Pay Tables)", "/api/v1/payroll/pay-tables"),
    ("14. PMTSRC (Promos)", "/api/v1/pmt/promotions"),
    ("15. PURSRC (Orders)", "/api/v1/purchasing/orders"),
    ("16. RECSRC (Analysis)", "/api/v1/rec/analysis"),
    ("17. REDSRC (Plates)", "/api/v1/red/plates"),
    ("18. REGSRC (Registration)", "/api/v1/reg/registrations"),
    ("19. SALSRC (Analysis)", "/api/v1/sal/analysis"),
    ("20. SERVSRC (Repair Jobs)", "/api/v1/serv/jobs"),
]

print("=" * 105)
print(f"{'MODULE':<25} | {'ENDPOINT':<32} | {'STATUS':<10} | {'ROW COUNT / RESULT':<25}")
print("=" * 105)

for mod, ep in endpoints:
    url = f"http://127.0.0.1:8000{ep}"
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=5) as resp:
            data = json.loads(resp.read().decode())
            if isinstance(data, dict):
                total = data.get("total", len(data.get("items", [])))
                res_str = f"total = {total:,} rows"
            elif isinstance(data, list):
                res_str = f"total = {len(data):,} items"
            else:
                res_str = str(data)[:25]
            print(f"{mod:<25} | {ep:<32} | 200 OK     | {res_str:<25}")
    except Exception as e:
        print(f"{mod:<25} | {ep:<32} | ERROR      | {str(e)[:25]}")
