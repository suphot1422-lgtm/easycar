import os
import sys
import urllib.request
import json
import ssl

if sys.platform == "win32":
    sys.stdout.reconfigure(encoding="utf-8")

ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE

BASE_URL = "https://opensoft.aimar.cloud"

ENDPOINTS = [
    ("1. SETSRC", "SSM110 (Master Codes)", "/api/v1/codes"),
    ("1. SETSRC", "SSM111 (Document Numbers)", "/api/v1/ssm111"),
    ("1. SETSRC", "SSM120 (Vendor Master)", "/api/v1/ssm120/vendors"),
    ("1. SETSRC", "SSM120 (Customer Master)", "/api/v1/ssm120/customers"),
    ("1. SETSRC", "SSM130 (Product Master)", "/api/v1/ssm130/products"),
    ("1. SETSRC", "SSR110 (Report Master Codes)", "/api/v1/reports/ssr110"),
    ("1. SETSRC", "SSR120 (Report Customer List)", "/api/v1/reports/ssr120"),
    ("1. SETSRC", "SSR130 (Report Product List)", "/api/v1/reports/ssr130"),
    ("1. SETSRC", "SSR140 (Report Vendor List)", "/api/v1/reports/ssr140"),
    ("1. SETSRC", "SSR150 (Report Inventory Stock)", "/api/v1/reports/ssr150"),
    ("1. SETSRC", "SSR170 (Report Opening Value)", "/api/v1/reports/ssr170"),
    ("1. SETSRC", "SSR210 (Report AR Movement)", "/api/v1/reports/ssr210"),
    ("1. SETSRC", "SSR230 (Report AP Movement)", "/api/v1/reports/ssr230"),
    ("2. APSRC", "APQ110 (Vendor Search/List)", "/api/v1/ap/vendors"),
    ("2. APSRC", "APQ110 (Vendor Fix Information)", "/api/v1/ap/vendors/30001/fix-info"),
    ("2. APSRC", "APQ110 (A/P Outstanding)", "/api/v1/ap/vendors/30001/outstanding"),
    ("2. APSRC", "APQ110 (A/P Statement)", "/api/v1/ap/vendors/30001/statement"),
    ("2. APSRC", "APQ110 (P.O. Outstanding)", "/api/v1/ap/vendors/30001/po-outstanding"),
    ("2. APSRC", "APQ110 (Aging Analysis)", "/api/v1/ap/vendors/30001/aging"),
    ("3. ARSRC", "ARQ110 (Customer Search/List)", "/api/v1/ar/customers"),
    ("3. ARSRC", "ARQ110 (Customer Fix Info)", "/api/v1/ar/customers/2406030/fix-info"),
    ("3. ARSRC", "ARQ110 (A/R Outstanding)", "/api/v1/ar/customers/2406030/outstanding"),
    ("3. ARSRC", "ARQ110 (A/R Statement)", "/api/v1/ar/customers/2406030/statement"),
    ("3. ARSRC", "ARQ110 (C.O. Outstanding)", "/api/v1/ar/customers/2406030/co-outstanding"),
    ("3. ARSRC", "ARQ110 (Aging Analysis)", "/api/v1/ar/customers/2406030/aging"),
    ("4. AUTSRC", "AUT010 (User Master List)", "/api/v1/aut/users"),
    ("4. AUTSRC", "AUT020 (User Permissions)", "/api/v1/aut/users/ADMIN/permissions"),
    ("4. AUTSRC", "AUT050 (Authorize Levels & Limits)", "/api/v1/aut/users/ADMIN/levels"),
    ("5. CARSRC", "CRM110 (Car Sales Orders)", "/api/v1/car/orders"),
    ("5. CARSRC", "CRM120 (Car Deposit Receipts)", "/api/v1/car/deposits"),
    ("5. CARSRC", "CRM210 (Vehicle Stock Inventory)", "/api/v1/car/inventory"),
    ("6. CUSSRC", "ARM110 (Customer Sales Orders)", "/api/v1/billing/orders"),
    ("6. CUSSRC", "ARM130 (Tax Invoices)", "/api/v1/billing/invoices"),
    ("6. CUSSRC", "BLR210 (Billing Statements)", "/api/v1/billing/statements"),
    ("7. DAYSRC", "DAY010 (Daily Operations Summary)", "/api/v1/daily/summary"),
    ("7. DAYSRC", "BIL120 (Daily Sales Transactions)", "/api/v1/daily/sales"),
    ("7. DAYSRC", "APR120 (Daily AP Payments)", "/api/v1/daily/payments"),
    ("7. DAYSRC", "ICR110 (Daily Inventory Movement)", "/api/v1/daily/inventory-movement"),
    ("8. GLSRC", "GLM110 (Chart of Accounts Master)", "/api/v1/gl/accounts"),
    ("8. GLSRC", "GLM130 (General Journals List)", "/api/v1/gl/journals"),
    ("8. GLSRC", "GLR110 (Trial Balance)", "/api/v1/gl/trial-balance"),
    ("9. IDEASRC", "IDM110 (Subcontractor List)", "/api/v1/idea/subcontractors"),
    ("9. IDEASRC", "IDP110 (Service Job Dispatch)", "/api/v1/idea/jobs"),
    ("10. INVSRC", "ICM110 (Inventory Items Catalog)", "/api/v1/inv/items"),
    ("10. INVSRC", "ICM120 (Stock Balances & Serial)", "/api/v1/inv/stock"),
    ("10. INVSRC", "ICQ110 (Inventory Valuation Summary)", "/api/v1/inv/summary"),
    ("11. KBSRC", "KBM110 (Rebate & Kickback Records)", "/api/v1/kb/records"),
    ("11. KBSRC", "KBR110 (Rebate Summary by Partner)", "/api/v1/kb/summary"),
    ("12. MONSRC", "ICM200 (Monthly Stock Count Audit)", "/api/v1/monthly/audit"),
    ("12. MONSRC", "ICP120 (EOM Processing Status)", "/api/v1/monthly/status"),
    ("12. MONSRC", "ICR310 (GL vs Inventory Reconciliation)", "/api/v1/monthly/reconciliation"),
    ("13. PAYSRC", "PRM110 (Employees Master List)", "/api/v1/payroll/employees"),
    ("13. PAYSRC", "PAYTAB (Tax & Allowance Tables)", "/api/v1/payroll/pay-tables"),
    ("14. PMTSRC", "PMM110 (Campaigns & Promotions)", "/api/v1/pmt/promotions"),
    ("14. PMTSRC", "PMR110 (Receipts & Payment History)", "/api/v1/pmt/receipts"),
    ("15. PURSRC", "PUR210 (Purchase Orders List)", "/api/v1/purchasing/orders"),
    ("15. PURSRC", "PUR230 (Spend Analytics Summary)", "/api/v1/purchasing/summary"),
    ("16. RECSRC", "PAQ110 (Inward Goods Receipts)", "/api/v1/rec/analysis"),
    ("16. RECSRC", "PAR120 (Vendor Delivery Performance)", "/api/v1/rec/vendor-performance"),
    ("16. RECSRC", "PAR130 (Purchase Price Variance)", "/api/v1/rec/price-variance"),
    ("17. REDSRC", "RPM110 (Red Plates Inventory)", "/api/v1/red/plates"),
    ("17. REDSRC", "RPM220 (Plate Issue & Return History)", "/api/v1/red/transactions"),
    ("17. REDSRC", "RPM280 (Red Plates Status Summary)", "/api/v1/red/summary"),
    ("18. REGSRC", "RGM210 (Vehicle Registration List)", "/api/v1/reg/registrations"),
    ("18. REGSRC", "RGR310 (Registration Fees Summary)", "/api/v1/reg/summary"),
    ("18. REGSRC", "BIKEXP (Expense Breakdown)", "/api/v1/reg/expenses"),
    ("19. SALSRC", "SAQ110 (Sales Orders Analysis)", "/api/v1/sal/analysis"),
    ("19. SALSRC", "SAR110 (Sales By Product Category)", "/api/v1/sal/by-product"),
    ("19. SALSRC", "SAR210 (Sales By Customer & Margin)", "/api/v1/sal/by-customer"),
    ("20. SERVSRC", "MRM110 (Service Work Orders)", "/api/v1/serv/jobs"),
    ("20. SERVSRC", "MRM130 (Service Parts Requisitions)", "/api/v1/serv/parts-requisitions"),
    ("20. SERVSRC", "MRM140 (Service Revenue Summary)", "/api/v1/serv/summary"),
]

def main():
    print("=" * 115)
    print("LIVE CLOUD SERVER AUDIT (https://opensoft.aimar.cloud) - ALL 20 SYSTEMS")
    print("=" * 115)
    print(f"{'SYSTEM':<15} | {'PROGRAM / ENDPOINT':<40} | {'STATUS':<10} | {'DATA RESULT / ROWS':<25}")
    print("-" * 115)
    
    passed = 0
    failed = 0
    
    for sys_name, prog_name, path in ENDPOINTS:
        url = f"{BASE_URL}{path}"
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(req, context=ctx, timeout=10) as resp:
                data = json.loads(resp.read().decode())
                if isinstance(data, dict):
                    cnt = data.get("total", data.get("count", len(data.get("items", []))))
                    res_str = f"200 OK ({cnt:,} รายการ)" if isinstance(cnt, int) else "200 OK (สำเร็จ)"
                elif isinstance(data, list):
                    res_str = f"200 OK ({len(data):,} รายการ)"
                else:
                    res_str = "200 OK"
                print(f"{sys_name:<15} | {prog_name:<40} | [PASS]     | {res_str:<25}")
                passed += 1
        except urllib.error.HTTPError as e:
            err_body = e.read().decode(errors="ignore")
            print(f"{sys_name:<15} | {prog_name:<40} | [FAIL]     | HTTP {e.code}: {err_body[:25]}")
            failed += 1
        except Exception as e:
            print(f"{sys_name:<15} | {prog_name:<40} | [ERROR]    | {str(e)[:25]}")
            failed += 1
            
    print("=" * 115)
    print(f"LIVE CLOUD SUMMARY: {passed} / {len(ENDPOINTS)} PASSED ({passed/len(ENDPOINTS)*100:.1f}%)")
    print("=" * 115)

if __name__ == "__main__":
    main()
