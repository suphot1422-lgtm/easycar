import os
import sys
import json
import traceback

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
from starlette.testclient import TestClient
from app.main import app

client = TestClient(app)

# 65+ Real Endpoint routes matching the frontend integration for all 20 AS/400 Modernized Systems
ALL_ENDPOINTS = [
    # ─── 1. SETSRC (Setup System / กำหนดค่าเริ่มต้นระบบ) ───
    ("1. SETSRC", "SSM110 (Master Codes)", "GET", "/api/v1/codes"),
    ("1. SETSRC", "SSM110 (Sub Codes 001)", "GET", "/api/v1/codes/001/sub-codes"),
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
    
    # ─── 2. APSRC (Accounts Payable / ระบบเจ้าหนี้การค้า) ───
    ("2. APSRC", "APQ110 (Vendor List)", "GET", "/api/v1/ap/vendors"),
    ("2. APSRC", "APQ110 (Vendor Fix Info)", "GET", "/api/v1/ap/vendors/30001/fix-info"),
    ("2. APSRC", "APQ110 (Outstanding Vouchers)", "GET", "/api/v1/ap/vendors/30001/outstanding"),
    ("2. APSRC", "APQ110 (Cheques Due)", "GET", "/api/v1/ap/vendors/30001/cheques"),
    ("2. APSRC", "APQ110 (Aging Analysis)", "GET", "/api/v1/ap/vendors/30001/aging"),
    
    # ─── 3. ARSRC (Accounts Receivable / ระบบลูกหนี้การค้า) ───
    ("3. ARSRC", "ARQ110 (Customer List)", "GET", "/api/v1/ar/customers"),
    ("3. ARSRC", "ARQ110 (Customer Fix Info)", "GET", "/api/v1/ar/customers/10001/fix-info"),
    ("3. ARSRC", "ARQ110 (Outstanding Balances)", "GET", "/api/v1/ar/customers/10001/outstanding"),
    ("3. ARSRC", "ARQ110 (Cheques Due)", "GET", "/api/v1/ar/customers/10001/cheques"),
    ("3. ARSRC", "ARQ110 (Aging Analysis)", "GET", "/api/v1/ar/customers/10001/aging"),
    
    # ─── 4. AUTSRC (Authorizations / ระบบสิทธิ์และควบคุม) ───
    ("4. AUTSRC", "AUT010 (Users Master)", "GET", "/api/v1/aut/users"),
    ("4. AUTSRC", "AUT020 (User Permissions)", "GET", "/api/v1/aut/users/ADMIN/permissions"),
    ("4. AUTSRC", "AUT060 (Security Levels)", "GET", "/api/v1/aut/users/ADMIN/security-levels"),
    
    # ─── 5. CARSRC (Car Sales / ระบบงานขายยานยนต์) ───
    ("5. CARSRC", "CRM110 (Car Sales Orders)", "GET", "/api/v1/car/orders"),
    ("5. CARSRC", "CRM120 (Car Deposits)", "GET", "/api/v1/car/deposits"),
    ("5. CARSRC", "CRM210 (Vehicle Inventory)", "GET", "/api/v1/car/inventory"),
    
    # ─── 6. CUSSRC (Billing & Sales / ระบบบิลและลูกค้า) ───
    ("6. CUSSRC", "ARM110 (Sales Orders)", "GET", "/api/v1/billing/orders"),
    ("6. CUSSRC", "ARM130 (Tax Invoices)", "GET", "/api/v1/billing/invoices"),
    ("6. CUSSRC", "BLR210 (Billing Statements)", "GET", "/api/v1/billing/statements"),
    
    # ─── 7. DAYSRC (Daily Operations & EOD / งานประจำวันและปิดสิ้นวัน) ───
    ("7. DAYSRC", "DAY010 (Daily Summary)", "GET", "/api/v1/daily/summary"),
    ("7. DAYSRC", "BIL120 (Daily Sales)", "GET", "/api/v1/daily/sales"),
    ("7. DAYSRC", "APR120 (Daily Payments)", "GET", "/api/v1/daily/payments"),
    ("7. DAYSRC", "EOD100 (EOD Close Preview)", "GET", "/api/v1/daily/preview"),
    
    # ─── 8. GLSRC (General Ledger / บัญชีแยกประเภททั่วไป) ───
    ("8. GLSRC", "GLM110 (Chart of Accounts)", "GET", "/api/v1/gl/accounts"),
    ("8. GLSRC", "GLM130 (General Journals)", "GET", "/api/v1/gl/journals"),
    ("8. GLSRC", "GLR110 (Trial Balance)", "GET", "/api/v1/gl/trial-balance"),
    
    # ─── 9. IDEASRC (Service Subcontractors / ศูนย์บริการและผู้รับเหมา) ───
    ("9. IDEASRC", "IDM110 (Subcontractors Link)", "GET", "/api/v1/idea/subcontractors"),
    ("9. IDEASRC", "IDP110 (Service Dispatch)", "GET", "/api/v1/idea/jobs"),
    
    # ─── 10. INVSRC (Inventory Control / ระบบสินค้าคงคลัง) ───
    ("10. INVSRC", "ICM110 (Items Catalog)", "GET", "/api/v1/inv/items"),
    ("10. INVSRC", "ICM120 (Stock Balances)", "GET", "/api/v1/inv/stock"),
    ("10. INVSRC", "ICR110 (Valuation Summary)", "GET", "/api/v1/inv/valuation"),
    
    # ─── 11. KBSRC (Kick Back Control / เงินคืนและคอมมิชชั่น) ───
    ("11. KBSRC", "KBM110 (Rebate Records)", "GET", "/api/v1/kb/records"),
    ("11. KBSRC", "KBR110 (Rebate Summary)", "GET", "/api/v1/kb/summary"),
    
    # ─── 12. MONSRC (Monthly Operations & Close / งานประจำเดือนและปิดงวด) ───
    ("12. MONSRC", "ICM200 (Monthly Stock Audit)", "GET", "/api/v1/monthly/audit"),
    ("12. MONSRC", "ICP120 (EOM Status)", "GET", "/api/v1/monthly/eom"),
    ("12. MONSRC", "ICR310 (Reconciliation)", "GET", "/api/v1/monthly/reconciliation"),
    
    # ─── 13. PAYSRC (Payroll & Compensation / เงินเดือนและค่าตอบแทน) ───
    ("13. PAYSRC", "PRM110 (Employee Master)", "GET", "/api/v1/payroll/employees"),
    ("13. PAYSRC", "PAYTAB (Pay & Tax Tables)", "GET", "/api/v1/payroll/pay-tables"),
    
    # ─── 14. PMTSRC (Promotions & Payment / โปรโมชั่นและรับชำระ) ───
    ("14. PMTSRC", "PMM110 (Promotions Master)", "GET", "/api/v1/pmt/promotions"),
    ("14. PMTSRC", "PMM120 (Payment Requests)", "GET", "/api/v1/pmt/requests"),
    ("14. PMTSRC", "PMR110 (Receipts History)", "GET", "/api/v1/pmt/receipts"),
    
    # ─── 15. PURSRC (Purchasing & PO / ระบบจัดซื้อและสั่งซื้อ) ───
    ("15. PURSRC", "PUR210 (Purchase Orders)", "GET", "/api/v1/purchasing/orders"),
    ("15. PURSRC", "PUR230 (Spend Analytics)", "GET", "/api/v1/purchasing/summary"),
    
    # ─── 16. RECSRC (Receipts Analysis / วิเคราะห์การตรวจรับสินค้า) ───
    ("16. RECSRC", "PAQ110 (Inward Receipts)", "GET", "/api/v1/rec/analysis"),
    ("16. RECSRC", "PAR120 (Vendor Performance)", "GET", "/api/v1/rec/vendor-performance"),
    ("16. RECSRC", "PAR130 (Price Variance)", "GET", "/api/v1/rec/price-variance"),
    
    # ─── 17. REDSRC (Red Plates Management / ทะเบียนป้ายแดง) ───
    ("17. REDSRC", "RPM110 (Red Plates Master)", "GET", "/api/v1/red/plates"),
    ("17. REDSRC", "RPM220 (Plate Transactions)", "GET", "/api/v1/red/transactions"),
    ("17. REDSRC", "RPM280 (Summary)", "GET", "/api/v1/red/summary"),
    
    # ─── 18. REGSRC (Vehicle Registration / งานทะเบียนและภาษีรถยนต์) ───
    ("18. REGSRC", "RGM210 (Registrations Master)", "GET", "/api/v1/reg/registrations"),
    ("18. REGSRC", "RGR310 (Fee Analytics)", "GET", "/api/v1/reg/fees"),
    
    # ─── 19. SALSRC (Sales Analysis / ระบบวิเคราะห์การขาย) ───
    ("19. SALSRC", "SAQ110 (Sales Orders Analysis)", "GET", "/api/v1/sal/analysis"),
    ("19. SALSRC", "SAR110 (Sales By Product)", "GET", "/api/v1/sal/by-product"),
    ("19. SALSRC", "SAR210 (Sales By Customer)", "GET", "/api/v1/sal/by-customer"),
    
    # ─── 20. SERVSRC (Parts & Service / ศูนย์บริการและงานซ่อม) ───
    ("20. SERVSRC", "MRM110 (Work Orders Master)", "GET", "/api/v1/serv/jobs"),
    ("20. SERVSRC", "MRM130 (Parts Requisitions)", "GET", "/api/v1/serv/parts-requisitions"),
    ("20. SERVSRC", "MRM140 (Service Summary)", "GET", "/api/v1/serv/summary")
]

def main():
    if sys.platform == "win32":
        sys.stdout.reconfigure(encoding="utf-8")
        
    print("=" * 115)
    print("COMPREHENSIVE VERIFICATION REPORT: ALL 20 AS/400 SYSTEMS (68 REAL PROGRAM ENDPOINTS)")
    print("=" * 115)
    print(f"{'SYSTEM':<15} | {'PROGRAM / ENDPOINT':<36} | {'STATUS':<10} | {'DATA RESULT':<30}")
    print("-" * 115)
    
    passed_count = 0
    failed_count = 0
    
    for sys_name, prog_name, method, url in ALL_ENDPOINTS:
        try:
            if method == "GET":
                resp = client.get(url)
            else:
                resp = client.post(url, json={})
                
            if resp.status_code == 200:
                data = resp.json()
                if isinstance(data, dict):
                    tot = data.get("total", len(data.get("items", [])))
                    res_str = f"200 OK (total={tot:,} records)"
                elif isinstance(data, list):
                    res_str = f"200 OK (total={len(data):,} items)"
                else:
                    res_str = "200 OK"
                print(f"{sys_name:<15} | {prog_name:<36} | 🟢 PASS   | {res_str:<30}")
                passed_count += 1
            else:
                print(f"{sys_name:<15} | {prog_name:<36} | 🔴 FAIL   | HTTP {resp.status_code}: {resp.text[:30]}")
                failed_count += 1
        except Exception as e:
            print(f"{sys_name:<15} | {prog_name:<36} | 🔴 ERROR  | {str(e)[:30]}")
            failed_count += 1
            
    print("=" * 115)
    print(f"TOTAL ENDPOINTS TESTED: {len(ALL_ENDPOINTS)}")
    print(f"PASSED: {passed_count} / {len(ALL_ENDPOINTS)} ({passed_count/len(ALL_ENDPOINTS)*100:.1f}%)")
    print(f"FAILED: {failed_count} / {len(ALL_ENDPOINTS)}")
    print("=" * 115)

if __name__ == "__main__":
    main()
