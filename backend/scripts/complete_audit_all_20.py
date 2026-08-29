import os
import sys
import json
import traceback

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
from starlette.testclient import TestClient
from app.main import app

client = TestClient(app)

# Comprehensive audit list of all 20 systems & primary program endpoints
SYSTEMS_AUDIT = [
    # ─── 1. SETSRC ───
    ("1. SETSRC", "SSM110 (Master Codes)", "GET", "/api/v1/codes"),
    ("1. SETSRC", "SSM111 (Document Numbers)", "GET", "/api/v1/ssm111"),
    ("1. SETSRC", "SSM120 (Vendor Master)", "GET", "/api/v1/ssm120/vendors"),
    ("1. SETSRC", "SSM120 (Customer Master)", "GET", "/api/v1/ssm120/customers"),
    ("1. SETSRC", "SSM130 (Product Master)", "GET", "/api/v1/ssm130/products"),
    ("1. SETSRC", "SSR110 (Report Master Codes)", "GET", "/api/v1/reports/ssr110"),
    ("1. SETSRC", "SSR120 (Report Customer List)", "GET", "/api/v1/reports/ssr120"),
    ("1. SETSRC", "SSR130 (Report Product List)", "GET", "/api/v1/reports/ssr130"),
    ("1. SETSRC", "SSR140 (Report Vendor List)", "GET", "/api/v1/reports/ssr140"),
    ("1. SETSRC", "SSR150 (Report Inventory Stock)", "GET", "/api/v1/reports/ssr150"),
    ("1. SETSRC", "SSR170 (Report Opening Value)", "GET", "/api/v1/reports/ssr170"),
    ("1. SETSRC", "SSR210 (Report AR Movement)", "GET", "/api/v1/reports/ssr210"),
    ("1. SETSRC", "SSR230 (Report AP Movement)", "GET", "/api/v1/reports/ssr230"),
    
    # ─── 2. APSRC ───
    ("2. APSRC", "APQ110 (Vendor Search/List)", "GET", "/api/v1/ap/vendors"),
    ("2. APSRC", "APQ110 (Vendor Fix Information)", "GET", "/api/v1/ap/vendors/30001/fix-info"),
    ("2. APSRC", "APQ110 (A/P Outstanding)", "GET", "/api/v1/ap/vendors/30001/outstanding"),
    ("2. APSRC", "APQ110 (A/P Statement)", "GET", "/api/v1/ap/vendors/30001/statement"),
    ("2. APSRC", "APQ110 (P.O. Outstanding)", "GET", "/api/v1/ap/vendors/30001/po-outstanding"),
    ("2. APSRC", "APQ110 (Aging Analysis)", "GET", "/api/v1/ap/vendors/30001/aging"),
    
    # ─── 3. ARSRC ───
    ("3. ARSRC", "ARQ110 (Customer Search/List)", "GET", "/api/v1/ar/customers"),
    ("3. ARSRC", "ARQ110 (Customer Fix Info)", "GET", "/api/v1/ar/customers/2406030/fix-info"),
    ("3. ARSRC", "ARQ110 (A/R Outstanding)", "GET", "/api/v1/ar/customers/2406030/outstanding"),
    ("3. ARSRC", "ARQ110 (A/R Statement)", "GET", "/api/v1/ar/customers/2406030/statement"),
    ("3. ARSRC", "ARQ110 (C.O. Outstanding)", "GET", "/api/v1/ar/customers/2406030/co-outstanding"),
    ("3. ARSRC", "ARQ110 (Aging Analysis)", "GET", "/api/v1/ar/customers/2406030/aging"),
    
    # ─── 4. AUTSRC ───
    ("4. AUTSRC", "AUT010 (User Master List)", "GET", "/api/v1/aut/users"),
    ("4. AUTSRC", "AUT020 (User Permissions)", "GET", "/api/v1/aut/users/ADMIN/permissions"),
    ("4. AUTSRC", "AUT050 (Authorize Levels & Limits)", "GET", "/api/v1/aut/users/ADMIN/levels"),
    
    # ─── 5. CARSRC ───
    ("5. CARSRC", "CRM110 (Car Sales Orders)", "GET", "/api/v1/car/orders"),
    ("5. CARSRC", "CRM120 (Car Deposit Receipts)", "GET", "/api/v1/car/deposits"),
    ("5. CARSRC", "CRM210 (Vehicle Stock Inventory)", "GET", "/api/v1/car/inventory"),
    ("5. CARSRC", "CRM310 (Finance Calculator)", "POST", "/api/v1/car/finance-calculate", {"car_price": 800000, "down_payment": 160000, "interest_rate": 2.59, "terms_months": 60}),
    
    # ─── 6. CUSSRC ───
    ("6. CUSSRC", "ARM110 (Customer Sales Orders)", "GET", "/api/v1/billing/orders"),
    ("6. CUSSRC", "ARM130 (Tax Invoices)", "GET", "/api/v1/billing/invoices"),
    ("6. CUSSRC", "BLR210 (Billing Statements)", "GET", "/api/v1/billing/statements"),
    
    # ─── 7. DAYSRC ───
    ("7. DAYSRC", "DAY010 (Daily Operations Summary)", "GET", "/api/v1/daily/summary"),
    ("7. DAYSRC", "BIL120 (Daily Sales Transactions)", "GET", "/api/v1/daily/sales"),
    ("7. DAYSRC", "APR120 (Daily AP Payments)", "GET", "/api/v1/daily/payments"),
    ("7. DAYSRC", "ICR110 (Daily Inventory Movement)", "GET", "/api/v1/daily/inventory-movement"),
    ("7. DAYSRC", "EOD100 (Daily Close Processing)", "POST", "/api/v1/daily/close-day", {"user_id": "ADMIN"}),
    
    # ─── 8. GLSRC ───
    ("8. GLSRC", "GLM110 (Chart of Accounts Master)", "GET", "/api/v1/gl/accounts"),
    ("8. GLSRC", "GLM130 (General Journals List)", "GET", "/api/v1/gl/journals"),
    ("8. GLSRC", "GLR110 (Trial Balance)", "GET", "/api/v1/gl/trial-balance"),
    
    # ─── 9. IDEASRC ───
    ("9. IDEASRC", "IDM110 (Subcontractor List)", "GET", "/api/v1/idea/subcontractors"),
    ("9. IDEASRC", "IDP110 (Service Job Dispatch)", "GET", "/api/v1/idea/jobs"),
    
    # ─── 10. INVSRC ───
    ("10. INVSRC", "ICM110 (Inventory Items Catalog)", "GET", "/api/v1/inv/items"),
    ("10. INVSRC", "ICM120 (Stock Balances & Serial)", "GET", "/api/v1/inv/stock"),
    ("10. INVSRC", "ICQ110 (Inventory Valuation Summary)", "GET", "/api/v1/inv/summary"),
    
    # ─── 11. KBSRC ───
    ("11. KBSRC", "KBM110 (Rebate & Kickback Records)", "GET", "/api/v1/kb/records"),
    ("11. KBSRC", "KBR110 (Rebate Summary by Partner)", "GET", "/api/v1/kb/summary"),
    
    # ─── 12. MONSRC ───
    ("12. MONSRC", "ICM200 (Monthly Stock Count Audit)", "GET", "/api/v1/monthly/audit"),
    ("12. MONSRC", "ICP120 (EOM Processing Status)", "GET", "/api/v1/monthly/status"),
    ("12. MONSRC", "ICR310 (GL vs Inventory Reconciliation)", "GET", "/api/v1/monthly/reconciliation"),
    
    # ─── 13. PAYSRC ───
    ("13. PAYSRC", "PRM110 (Employees Master List)", "GET", "/api/v1/payroll/employees"),
    ("13. PAYSRC", "PAYTAB (Tax & Allowance Tables)", "GET", "/api/v1/payroll/pay-tables"),
    ("13. PAYSRC", "PRC201 (Payroll Calculation Batch)", "POST", "/api/v1/payroll/calculate", {"period_year": 2026, "period_month": 1, "overtime_rate": 1.5}),
    
    # ─── 14. PMTSRC ───
    ("14. PMTSRC", "PMM110 (Campaigns & Promotions)", "GET", "/api/v1/pmt/promotions"),
    ("14. PMTSRC", "PMR110 (Receipts & Payment History)", "GET", "/api/v1/pmt/receipts"),
    
    # ─── 15. PURSRC ───
    ("15. PURSRC", "PUR210 (Purchase Orders List)", "GET", "/api/v1/purchasing/orders"),
    ("15. PURSRC", "PUR230 (Spend Analytics Summary)", "GET", "/api/v1/purchasing/summary"),
    
    # ─── 16. RECSRC ───
    ("16. RECSRC", "PAQ110 (Inward Goods Receipts)", "GET", "/api/v1/rec/analysis"),
    ("16. RECSRC", "PAR120 (Vendor Delivery Performance)", "GET", "/api/v1/rec/vendor-performance"),
    ("16. RECSRC", "PAR130 (Purchase Price Variance)", "GET", "/api/v1/rec/price-variance"),
    
    # ─── 17. REDSRC ───
    ("17. REDSRC", "RPM110 (Red Plates Inventory)", "GET", "/api/v1/red/plates"),
    ("17. REDSRC", "RPM220 (Plate Issue & Return History)", "GET", "/api/v1/red/transactions"),
    ("17. REDSRC", "RPM280 (Red Plates Status Summary)", "GET", "/api/v1/red/summary"),
    
    # ─── 18. REGSRC ───
    ("18. REGSRC", "RGM210 (Vehicle Registration List)", "GET", "/api/v1/reg/registrations"),
    ("18. REGSRC", "RGR310 (Registration Fees Summary)", "GET", "/api/v1/reg/summary"),
    ("18. REGSRC", "BIKEXP (Expense Breakdown)", "GET", "/api/v1/reg/expenses"),
    
    # ─── 19. SALSRC ───
    ("19. SALSRC", "SAQ110 (Sales Orders Analysis)", "GET", "/api/v1/sal/analysis"),
    ("19. SALSRC", "SAR110 (Sales By Product Category)", "GET", "/api/v1/sal/by-product"),
    ("19. SALSRC", "SAR210 (Sales By Customer & Margin)", "GET", "/api/v1/sal/by-customer"),
    
    # ─── 20. SERVSRC ───
    ("20. SERVSRC", "MRM110 (Service Work Orders)", "GET", "/api/v1/serv/jobs"),
    ("20. SERVSRC", "MRM130 (Service Parts Requisitions)", "GET", "/api/v1/serv/parts-requisitions"),
    ("20. SERVSRC", "MRM140 (Service Revenue Summary)", "GET", "/api/v1/serv/summary"),
]

def main():
    if sys.platform == "win32":
        sys.stdout.reconfigure(encoding="utf-8")
        
    print("=" * 115)
    print("100% COMPLETE PROGRAM-BY-PROGRAM AUDIT FOR ALL 20 AS/400 SYSTEMS")
    print("=" * 115)
    print(f"{'SYSTEM':<15} | {'PROGRAM / ENDPOINT':<40} | {'STATUS':<10} | {'DATA RESULT / ROWS':<25}")
    print("-" * 115)
    
    passed = 0
    failed = 0
    
    for item in SYSTEMS_AUDIT:
        sys_name = item[0]
        prog_name = item[1]
        method = item[2]
        url = item[3]
        payload = item[4] if len(item) > 4 else None
        
        try:
            if method == "GET":
                res = client.get(url)
            else:
                res = client.post(url, json=payload or {})
                
            if res.status_code == 200:
                data = res.json()
                if isinstance(data, dict):
                    cnt = data.get("total", data.get("count", len(data.get("items", []))))
                    res_str = f"200 OK ({cnt:,} รายการ)" if isinstance(cnt, int) else "200 OK (สำเร็จ)"
                elif isinstance(data, list):
                    res_str = f"200 OK ({len(data):,} รายการ)"
                else:
                    res_str = "200 OK"
                print(f"{sys_name:<15} | {prog_name:<40} | 🟢 PASS   | {res_str:<25}")
                passed += 1
            else:
                print(f"{sys_name:<15} | {prog_name:<40} | 🔴 FAIL   | HTTP {res.status_code}: {res.text[:25]}")
                failed += 1
        except Exception as e:
            print(f"{sys_name:<15} | {prog_name:<40} | 🔴 ERROR  | {str(e)[:25]}")
            failed += 1
            
    print("=" * 115)
    print(f"AUDIT SUMMARY: {passed} / {len(SYSTEMS_AUDIT)} PASSED ({passed/len(SYSTEMS_AUDIT)*100:.1f}%)")
    print("=" * 115)

if __name__ == "__main__":
    main()
