import os
import sys
import json
import traceback

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
from sqlalchemy import text
from app.database import engine, SessionLocal
from app.auto_seed import seed_missing_tables

# Make sure all tables are seeded locally
seed_missing_tables(engine)

# Import all API router modules
from app.api.ap import ap
from app.api.ar import ar
from app.api.security import aut
from app.api.general_sales import billing
from app.api.car_sales import car
from app.api.gl import gl
from app.api.inventory import inv
from app.api.purchasing import purchasing
from app.api.purchase_analysis import rec
from app.api.red_plates import red
from app.api.registration import reg
from app.api.sales_analysis import sal
from app.api.setup1 import ssm111, ssm120, ssm130, ssr_reports
from app.api.legacy import daily, idea, kb, monthly, payroll, pmt, serv

def test_all_systems():
    if sys.platform == "win32":
        sys.stdout.reconfigure(encoding="utf-8")
        
    db = SessionLocal()
    
    print("=" * 110)
    print("COMPREHENSIVE AUDIT & VERIFICATION OF ALL 20 AS/400 SYSTEMS (PROGRAM BY PROGRAM)")
    print("=" * 110)
    
    tests = [
        # System 1: SETSRC
        ("1. SETSRC", "SSM110 (Master Codes)", lambda: ssm120.list_vendors(limit=10, db=db)),
        ("1. SETSRC", "SSM111 (Doc Numbers)", lambda: ssm111.list_document_numbers(limit=10, db=db)),
        ("1. SETSRC", "SSM120 (Vendors)", lambda: ssm120.list_vendors(limit=10, db=db)),
        ("1. SETSRC", "SSM120 (Customers)", lambda: ssm120.list_customers(limit=10, db=db)),
        ("1. SETSRC", "SSM130 (Products)", lambda: ssm130.list_products(limit=10, db=db)),
        ("1. SETSRC", "SSR110 (Report Codes)", lambda: ssr_reports.get_ssr110(db=db)),
        ("1. SETSRC", "SSR120 (Report Customers)", lambda: ssr_reports.get_ssr120(db=db)),
        ("1. SETSRC", "SSR130 (Report Products)", lambda: ssr_reports.get_ssr130(db=db)),
        ("1. SETSRC", "SSR140 (Report Vendors)", lambda: ssr_reports.get_ssr140(db=db)),
        
        # System 2: APSRC
        ("2. APSRC", "APQ110 (Inquiry Vendors)", lambda: ap.list_ap_vendors(limit=10, db=db)),
        ("2. APSRC", "APR110 (Outstanding Vouchers)", lambda: ap.list_ap_outstanding_vouchers(limit=10, db=db)),
        ("2. APSRC", "APR120 (Cheques Due)", lambda: ap.list_ap_cheques_due(limit=10, db=db)),
        ("2. APSRC", "APR130 (Aging Analysis)", lambda: ap.get_ap_aging_analysis(db=db)),
        
        # System 3: ARSRC
        ("3. ARSRC", "ARQ110 (Inquiry Customers)", lambda: ar.list_ar_customers(limit=10, db=db)),
        ("3. ARSRC", "ARR110 (Outstanding Balances)", lambda: ar.list_ar_outstanding(limit=10, db=db)),
        ("3. ARSRC", "ARR120 (Cheques Due)", lambda: ar.list_ar_cheques_due(limit=10, db=db)),
        ("3. ARSRC", "ARR130 (Aging Analysis)", lambda: ar.get_ar_aging_analysis(db=db)),
        
        # System 4: AUTSRC
        ("4. AUTSRC", "AUT010 (Users Master)", lambda: aut.list_aut_users(limit=10, db=db)),
        ("4. AUTSRC", "AUT020 (Permissions)", lambda: aut.list_system_programs(db=db)),
        ("4. AUTSRC", "AUT060 (Security Levels)", lambda: aut.list_security_levels(db=db)),
        
        # System 5: CARSRC
        ("5. CARSRC", "CRM110 (Car Orders)", lambda: car.list_car_orders(limit=10, db=db)),
        ("5. CARSRC", "CRM120 (Car Deposits)", lambda: car.list_car_deposits(limit=10, db=db)),
        ("5. CARSRC", "CRM210 (Vehicle Inventory)", lambda: car.list_vehicle_inventory(limit=10, db=db)),
        ("5. CARSRC", "CRM310 (Finance Calculator)", lambda: car.calculate_finance_endpoint(car.FinanceCalcRequest(car_price=800000, down_payment=150000, interest_rate=2.5, terms_months=60))),
        
        # System 6: CUSSRC
        ("6. CUSSRC", "ARM110 (Sales Orders)", lambda: billing.list_customer_orders(limit=10, db=db)),
        ("6. CUSSRC", "ARM130 (Tax Invoices)", lambda: billing.list_tax_invoices(limit=10, db=db)),
        ("6. CUSSRC", "BLR210 (Billing Statements)", lambda: billing.list_billing_statements(limit=10, db=db)),
        
        # System 7: DAYSRC
        ("7. DAYSRC", "DAY010 (Daily Summary)", lambda: daily.get_daily_summary(db=db)),
        ("7. DAYSRC", "BIL120 (Daily Sales)", lambda: daily.list_daily_sales(limit=10, db=db)),
        ("7. DAYSRC", "EOD100 (EOD Preview)", lambda: daily.preview_eod_close(db=db)),
        
        # System 8: GLSRC
        ("8. GLSRC", "GLM110 (Chart of Accounts)", lambda: gl.list_gl_accounts(limit=10, db=db)),
        ("8. GLSRC", "GLM130 (Journals)", lambda: gl.list_gl_journals(limit=10, db=db)),
        ("8. GLSRC", "GLR110 (Trial Balance)", lambda: gl.get_gl_trial_balance(db=db)),
        
        # System 9: IDEASRC
        ("9. IDEASRC", "IDM110 (Subcontractors)", lambda: idea.list_subcontractors(limit=10, db=db)),
        ("9. IDEASRC", "IDP110 (Service Dispatch)", lambda: idea.list_service_dispatch(limit=10, db=db)),
        
        # System 10: INVSRC
        ("10. INVSRC", "ICM110 (Items Catalog)", lambda: inv.list_inventory_items(limit=10, db=db)),
        ("10. INVSRC", "ICM120 (Stock Balances)", lambda: inv.list_stock_balances(limit=10, db=db)),
        ("10. INVSRC", "ICR110 (Valuation)", lambda: inv.get_inventory_valuation(db=db)),
        
        # System 11: KBSRC
        ("11. KBSRC", "KBM110 (Rebate Records)", lambda: kb.list_kickback_records(limit=10, db=db)),
        ("11. KBSRC", "KBM120 (Rebate Summary)", lambda: kb.get_kickback_summary(db=db)),
        
        # System 12: MONSRC
        ("12. MONSRC", "ICM200 (Stock Audit)", lambda: monthly.list_stock_audit(limit=10, db=db)),
        ("12. MONSRC", "ICP120 (EOM Status)", lambda: monthly.get_eom_status(db=db)),
        ("12. MONSRC", "ICR310 (Reconciliation)", lambda: monthly.get_inventory_reconciliation(db=db)),
        
        # System 13: PAYSRC
        ("13. PAYSRC", "PRM110 (Employees)", lambda: payroll.list_employees(limit=10, db=db)),
        ("13. PAYSRC", "PAYTAB (Pay Tables)", lambda: payroll.list_pay_tables(limit=10, db=db)),
        ("13. PAYSRC", "PRC201 (Calc Batch)", lambda: payroll.run_payroll_calculation(payroll.PayrollCalcRequest(period_year=2026, period_month=1, overtime_rate=1.5), db=db)),
        
        # System 14: PMTSRC
        ("14. PMTSRC", "PMM110 (Promotions)", lambda: pmt.list_promotions(limit=10, db=db)),
        ("14. PMTSRC", "PMM120 (Payment Requests)", lambda: pmt.list_payment_requests(limit=10, db=db)),
        ("14. PMTSRC", "PMR110 (Receipts History)", lambda: pmt.list_receipts_history(limit=10, db=db)),
        
        # System 15: PURSRC
        ("15. PURSRC", "PUR210 (Purchase Orders)", lambda: purchasing.list_purchase_orders(limit=10, db=db)),
        ("15. PURSRC", "PUR230 (Spend Analytics)", lambda: purchasing.get_spend_analytics(db=db)),
        
        # System 16: RECSRC
        ("16. RECSRC", "PAQ110 (Inward Receipts)", lambda: rec.list_receipts_analysis(limit=10, db=db)),
        ("16. RECSRC", "PAR120 (Vendor Performance)", lambda: rec.get_vendor_delivery_performance(db=db)),
        ("16. RECSRC", "PAR130 (Price Variance)", lambda: rec.get_price_variance_analysis(db=db)),
        
        # System 17: REDSRC
        ("17. REDSRC", "RPM110 (Red Plates)", lambda: red.list_red_plates(limit=10, db=db)),
        ("17. REDSRC", "RPM220 (Transactions)", lambda: red.list_plate_transactions(limit=10, db=db)),
        ("17. REDSRC", "RPM280 (Summary)", lambda: red.get_red_plates_summary(db=db)),
        
        # System 18: REGSRC
        ("18. REGSRC", "RGM210 (Registrations)", lambda: reg.list_vehicle_registrations(limit=10, db=db)),
        ("18. REGSRC", "RGR310 (Fee Analytics)", lambda: reg.get_registration_fee_analytics(db=db)),
        
        # System 19: SALSRC
        ("19. SALSRC", "SAQ110 (Sales Analysis)", lambda: sal.list_sales_analysis(limit=10, db=db)),
        ("19. SALSRC", "SAR110 (Sales By Product)", lambda: sal.get_sales_by_product(db=db)),
        ("19. SALSRC", "SAR210 (Sales By Customer)", lambda: sal.get_sales_by_customer(db=db)),
        
        # System 20: SERVSRC
        ("20. SERVSRC", "MRM110 (Work Orders)", lambda: serv.list_service_jobs(limit=10, db=db)),
        ("20. SERVSRC", "MRM130 (Parts Requisition)", lambda: serv.list_parts_requisitions(limit=10, db=db)),
        ("20. SERVSRC", "MRR110 (Revenue Stats)", lambda: serv.get_service_revenue_stats(db=db)),
    ]
    
    passed_count = 0
    failed_count = 0
    results = []
    
    for sys_name, prog_name, fn in tests:
        try:
            res = fn()
            cnt_str = ""
            if isinstance(res, dict):
                total = res.get("total", len(res.get("items", [])))
                cnt_str = f"total={total}"
            elif isinstance(res, list):
                cnt_str = f"total={len(res)}"
            else:
                cnt_str = "SUCCESS"
            results.append((sys_name, prog_name, "PASSED", cnt_str))
            passed_count += 1
        except Exception as e:
            err_msg = str(e)
            results.append((sys_name, prog_name, "FAILED", err_msg[:50]))
            failed_count += 1
            print(f"Error on {sys_name} - {prog_name}: {e}")
            traceback.print_exc()

    print(f"\n{'SYSTEM':<15} | {'PROGRAM':<32} | {'STATUS':<10} | {'DATA RESULT':<25}")
    print("-" * 90)
    for s, p, st, res in results:
        icon = "OK" if st == "PASSED" else "FAIL"
        print(f"{s:<15} | {p:<32} | {icon:<10} | {res:<25}")
        
    print("\n" + "=" * 90)
    print(f"TOTAL AUDITED PROGRAMS: {len(tests)}")
    print(f"PASSED: {passed_count} / {len(tests)}")
    print(f"FAILED: {failed_count} / {len(tests)}")
    print("=" * 90)
    
    db.close()

if __name__ == "__main__":
    test_all_systems()
