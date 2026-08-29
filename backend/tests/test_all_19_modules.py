"""
Comprehensive Integration & Endpoint Test Suite for all 19 AS/400 Modules.
Tests all endpoints of the 19 systems migrated from AS/400 against PostgreSQL iszdta schema.
"""
import pytest
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


class TestGroup1Security:
    """Group 1: AUTSRC - Authorizations & Security"""
    def test_aut_systems(self):
        res = client.get("/api/v1/aut/systems")
        assert res.status_code == 200, f"Error: {res.text}"
        data = res.json()
        assert isinstance(data, (list, dict))

    def test_aut_users(self):
        res = client.get("/api/v1/aut/users")
        assert res.status_code == 200, f"Error: {res.text}"
        data = res.json()
        assert isinstance(data, (list, dict))


class TestGroup2ProcurementInventory:
    """Group 2: PURSRC, RECSRC, INVSRC, KBSRC"""
    # 2. PURSRC
    def test_purchasing_orders(self):
        res = client.get("/api/v1/purchasing/orders")
        assert res.status_code == 200, f"Error: {res.text}"

    def test_purchasing_summary(self):
        res = client.get("/api/v1/purchasing/summary")
        assert res.status_code == 200, f"Error: {res.text}"

    # 3. RECSRC
    def test_receipts_analysis(self):
        res = client.get("/api/v1/rec/analysis")
        assert res.status_code == 200, f"Error: {res.text}"

    def test_receipts_price_variance(self):
        res = client.get("/api/v1/rec/price-variance")
        assert res.status_code == 200, f"Error: {res.text}"

    def test_receipts_summary(self):
        res = client.get("/api/v1/rec/summary")
        assert res.status_code == 200, f"Error: {res.text}"

    def test_receipts_vendor_performance(self):
        res = client.get("/api/v1/rec/vendor-performance")
        assert res.status_code == 200, f"Error: {res.text}"

    # 4. INVSRC
    def test_inventory_items(self):
        res = client.get("/api/v1/inv/items")
        assert res.status_code == 200, f"Error: {res.text}"

    def test_inventory_stock(self):
        res = client.get("/api/v1/inv/stock")
        assert res.status_code == 200, f"Error: {res.text}"

    def test_inventory_summary(self):
        res = client.get("/api/v1/inv/summary")
        assert res.status_code == 200, f"Error: {res.text}"

    # 5. KBSRC
    def test_kickback_records(self):
        res = client.get("/api/v1/kb/records")
        assert res.status_code == 200, f"Error: {res.text}"

    def test_kickback_summary(self):
        res = client.get("/api/v1/kb/summary")
        assert res.status_code == 200, f"Error: {res.text}"


class TestGroup3AccountsPayablePayroll:
    """Group 3: APSRC, PAYSRC"""
    # 6. APSRC
    def test_ap_vendors(self):
        res = client.get("/api/v1/ap/vendors")
        assert res.status_code == 200, f"Error: {res.text}"

    def test_ap_cheques_by_due(self):
        res = client.get("/api/v1/ap/cheques-by-due")
        assert res.status_code == 200, f"Error: {res.text}"

    # 7. PAYSRC
    def test_payroll_employees(self):
        res = client.get("/api/v1/payroll/employees")
        assert res.status_code == 200, f"Error: {res.text}"

    def test_payroll_pay_tables(self):
        res = client.get("/api/v1/payroll/pay-tables")
        assert res.status_code == 200, f"Error: {res.text}"

    def test_payroll_summary(self):
        res = client.get("/api/v1/payroll/summary")
        assert res.status_code == 200, f"Error: {res.text}"


class TestGroup4SalesVehicleManagement:
    """Group 4: CARSRC, REDSRC, REGSRC, PMTSRC, CUSSRC"""
    # 8. CARSRC
    def test_car_inventory(self):
        res = client.get("/api/v1/car/inventory")
        assert res.status_code == 200, f"Error: {res.text}"

    def test_car_orders(self):
        res = client.get("/api/v1/car/orders")
        assert res.status_code == 200, f"Error: {res.text}"

    def test_car_deposits(self):
        res = client.get("/api/v1/car/deposits")
        assert res.status_code == 200, f"Error: {res.text}"

    # 9. REDSRC
    def test_red_plates(self):
        res = client.get("/api/v1/red/plates")
        assert res.status_code == 200, f"Error: {res.text}"

    def test_red_summary(self):
        res = client.get("/api/v1/red/summary")
        assert res.status_code == 200, f"Error: {res.text}"

    def test_red_transactions(self):
        res = client.get("/api/v1/red/transactions")
        assert res.status_code == 200, f"Error: {res.text}"

    # 10. REGSRC
    def test_reg_registrations(self):
        res = client.get("/api/v1/reg/registrations")
        assert res.status_code == 200, f"Error: {res.text}"

    def test_reg_expenses(self):
        res = client.get("/api/v1/reg/expenses")
        assert res.status_code == 200, f"Error: {res.text}"

    def test_reg_summary(self):
        res = client.get("/api/v1/reg/summary")
        assert res.status_code == 200, f"Error: {res.text}"

    # 11. PMTSRC
    def test_pmt_promotions(self):
        res = client.get("/api/v1/pmt/promotions")
        assert res.status_code == 200, f"Error: {res.text}"

    def test_pmt_payment_requests(self):
        res = client.get("/api/v1/pmt/payment-requests")
        assert res.status_code == 200, f"Error: {res.text}"

    def test_pmt_receipts(self):
        res = client.get("/api/v1/pmt/receipts")
        assert res.status_code == 200, f"Error: {res.text}"

    def test_pmt_summary(self):
        res = client.get("/api/v1/pmt/summary")
        assert res.status_code == 200, f"Error: {res.text}"

    # 12. CUSSRC (Billing)
    def test_billing_invoices(self):
        res = client.get("/api/v1/billing/invoices")
        assert res.status_code == 200, f"Error: {res.text}"

    def test_billing_orders(self):
        res = client.get("/api/v1/billing/orders")
        assert res.status_code == 200, f"Error: {res.text}"

    def test_billing_statements(self):
        res = client.get("/api/v1/billing/statements")
        assert res.status_code == 200, f"Error: {res.text}"


class TestGroup5ReceivablesDailyOperations:
    """Group 5: ARSRC, DAYSRC"""
    # 13. ARSRC
    def test_ar_customers(self):
        res = client.get("/api/v1/ar/customers")
        assert res.status_code == 200, f"Error: {res.text}"

    def test_ar_cheques_by_due(self):
        res = client.get("/api/v1/ar/cheques-by-due")
        assert res.status_code == 200, f"Error: {res.text}"

    # 14. DAYSRC
    def test_daily_summary(self):
        res = client.get("/api/v1/daily/summary")
        assert res.status_code == 200, f"Error: {res.text}"

    def test_daily_sales(self):
        res = client.get("/api/v1/daily/sales")
        assert res.status_code == 200, f"Error: {res.text}"

    def test_daily_payments(self):
        res = client.get("/api/v1/daily/payments")
        assert res.status_code == 200, f"Error: {res.text}"

    def test_daily_inventory_movement(self):
        res = client.get("/api/v1/daily/inventory-movement")
        assert res.status_code == 200, f"Error: {res.text}"


class TestGroup6ServiceMaintenance:
    """Group 6: SERVSRC, IDEASRC"""
    # 15. SERVSRC
    def test_serv_jobs(self):
        res = client.get("/api/v1/serv/jobs")
        assert res.status_code == 200, f"Error: {res.text}"

    def test_serv_parts_requisitions(self):
        res = client.get("/api/v1/serv/parts-requisitions")
        assert res.status_code == 200, f"Error: {res.text}"

    def test_serv_summary(self):
        res = client.get("/api/v1/serv/summary")
        assert res.status_code == 200, f"Error: {res.text}"

    # 16. IDEASRC
    def test_idea_jobs(self):
        res = client.get("/api/v1/idea/jobs")
        assert res.status_code == 200, f"Error: {res.text}"

    def test_idea_subcontractors(self):
        res = client.get("/api/v1/idea/subcontractors")
        assert res.status_code == 200, f"Error: {res.text}"


class TestGroup7GeneralLedgerClosingAnalysis:
    """Group 7: GLSRC, MONSRC, SALSRC"""
    # 17. GLSRC
    def test_gl_accounts(self):
        res = client.get("/api/v1/gl/accounts")
        assert res.status_code == 200, f"Error: {res.text}"

    def test_gl_journals(self):
        res = client.get("/api/v1/gl/journals")
        assert res.status_code == 200, f"Error: {res.text}"

    def test_gl_trial_balance(self):
        res = client.get("/api/v1/gl/trial-balance")
        assert res.status_code == 200, f"Error: {res.text}"

    # 18. MONSRC
    def test_monthly_status(self):
        res = client.get("/api/v1/monthly/status")
        assert res.status_code == 200, f"Error: {res.text}"

    def test_monthly_audit(self):
        res = client.get("/api/v1/monthly/audit")
        assert res.status_code == 200, f"Error: {res.text}"

    def test_monthly_reconciliation(self):
        res = client.get("/api/v1/monthly/reconciliation")
        assert res.status_code == 200, f"Error: {res.text}"

    # 19. SALSRC
    def test_sal_summary(self):
        res = client.get("/api/v1/sal/summary")
        assert res.status_code == 200, f"Error: {res.text}"

    def test_sal_analysis(self):
        res = client.get("/api/v1/sal/analysis")
        assert res.status_code == 200, f"Error: {res.text}"

    def test_sal_by_customer(self):
        res = client.get("/api/v1/sal/by-customer")
        assert res.status_code == 200, f"Error: {res.text}"

    def test_sal_by_product(self):
        res = client.get("/api/v1/sal/by-product")
        assert res.status_code == 200, f"Error: {res.text}"
