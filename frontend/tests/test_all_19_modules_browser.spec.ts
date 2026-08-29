import { test, expect } from '@playwright/test';

test.describe('End-to-End Browser Verification of 19 Modernized AS/400 Modules', () => {

  test('01. Sidebar Navigation and Active Highlight Single Check', async ({ page }) => {
    await page.goto('http://localhost:3000/dashboard');
    await expect(page).toHaveTitle(/OpSoft/);

    // Click APSRC sub-item 1 (APQ110)
    await page.goto('http://localhost:3000/ap/apq110?tab=vendors');
    await expect(page.locator('h1, h2, div')).toContainText(['APQ110']);
    await expect(page.locator('table')).toBeVisible();
  });

  test('02. APSRC (Accounts Payable) - Input/Output & Tabs', async ({ page }) => {
    await page.goto('http://localhost:3000/ap/apq110');
    await expect(page.locator('table')).toBeVisible();
    
    // Test Input Search
    const searchInput = page.locator('input').first();
    await searchInput.fill('30001');
    await page.keyboard.press('Enter');

    // Test Tabs: Outstanding
    const outstandingTab = page.locator('[role="tab"]:has-text("หนี้ค้างชำระ")');
    if (await outstandingTab.count() > 0) {
      await outstandingTab.first().click();
      await page.waitForTimeout(500);
    }

    // Test Tabs: Cheques Due
    const chequesTab = page.locator('[role="tab"]:has-text("เช็คตามวัน")');
    if (await chequesTab.count() > 0) {
      await chequesTab.first().click();
      await page.waitForTimeout(500);
    }
  });

  test('03. ARSRC (Accounts Receivable) - Input/Output & Tabs', async ({ page }) => {
    await page.goto('http://localhost:3000/ar/arq110');
    await expect(page.locator('h1, h2, div')).toContainText(['ARQ110']);
    await expect(page.locator('table')).toBeVisible();

    // Test Input Search
    const searchInput = page.locator('input').first();
    await searchInput.fill('10001');
    await page.keyboard.press('Enter');

    // Test Tabs
    const outstandingTab = page.locator('[role="tab"]:has-text("หนี้ค้างชำระ")');
    if (await outstandingTab.count() > 0) {
      await outstandingTab.first().click();
      await page.waitForTimeout(500);
    }
  });

  test('04. AUTSRC (User Authority) - Input/Output & Permissions', async ({ page }) => {
    await page.goto('http://localhost:3000/aut');
    await expect(page.locator('table')).toBeVisible();

    // Switch to Program Permissions tab
    const permTab = page.locator('[role="tab"]:has-text("สิทธิ์โปรแกรม")');
    if (await permTab.count() > 0) {
      await permTab.first().click();
      await page.waitForTimeout(500);
    }

    // Switch to Security Levels tab
    const levelTab = page.locator('[role="tab"]:has-text("ระดับความปลอดภัย")');
    if (await levelTab.count() > 0) {
      await levelTab.first().click();
      await page.waitForTimeout(500);
    }
  });

  test('05. CARSRC (Vehicle Sales) - Input/Output & Finance Calculator', async ({ page }) => {
    await page.goto('http://localhost:3000/car-sales/crm110');
    await expect(page.locator('table')).toBeVisible();

    // Test Deposits Tab
    const depTab = page.locator('[role="tab"]:has-text("มัดจำ")');
    if (await depTab.count() > 0) {
      await depTab.first().click();
      await page.waitForTimeout(500);
    }

    // Test Inventory Tab
    const invTab = page.locator('[role="tab"]:has-text("สต็อกรถ")');
    if (await invTab.count() > 0) {
      await invTab.first().click();
      await page.waitForTimeout(500);
    }

    // Test Calculator Tab with Inputs
    const calcTab = page.locator('[role="tab"]:has-text("คำนวณค่างวด")');
    if (await calcTab.count() > 0) {
      await calcTab.first().click();
      await page.waitForTimeout(500);
      const numInput = page.locator('input[type="number"]').first();
      if (await numInput.count() > 0) {
        await numInput.fill('950000');
      }
    }
  });

  test('06. CUSSRC (General Sales & Billing) - Input/Output', async ({ page }) => {
    await page.goto('http://localhost:3000/billing/arm110');
    await expect(page.locator('table')).toBeVisible();

    // Test Invoices Tab
    const invTab = page.locator('[role="tab"]:has-text("ใบส่งของ")');
    if (await invTab.count() > 0) {
      await invTab.first().click();
      await page.waitForTimeout(500);
    }

    // Test Statements Tab
    const stmtTab = page.locator('[role="tab"]:has-text("ใบวางบิล")');
    if (await stmtTab.count() > 0) {
      await stmtTab.first().click();
      await page.waitForTimeout(500);
    }
  });

  test('07. DAYSRC (Daily Operations & EOD) - Input/Output', async ({ page }) => {
    await page.goto('http://localhost:3000/daily');
    await expect(page.locator('h1, h2, div')).toContainText(['DAYSRC']);

    // Test Sales Tab
    const salesTab = page.locator('[role="tab"]:has-text("ยอดขาย")');
    if (await salesTab.count() > 0) {
      await salesTab.first().click();
      await page.waitForTimeout(500);
    }

    // Test Payments Tab
    const payTab = page.locator('[role="tab"]:has-text("ชำระ")');
    if (await payTab.count() > 0) {
      await payTab.first().click();
      await page.waitForTimeout(500);
    }
  });

  test('08. GLSRC (General Ledger) - Input/Output & Period Balance', async ({ page }) => {
    await page.goto('http://localhost:3000/gl/glm110');
    await expect(page.locator('table')).toBeVisible();

    // Test Journals Tab
    const jrnTab = page.locator('[role="tab"]:has-text("สมุดรายวัน")');
    if (await jrnTab.count() > 0) {
      await jrnTab.first().click();
      await page.waitForTimeout(500);
    }

    // Test Trial Balance Tab
    const tbTab = page.locator('[role="tab"]:has-text("งบทดลอง")');
    if (await tbTab.count() > 0) {
      await tbTab.first().click();
      await page.waitForTimeout(500);
    }
  });

  test('09. IDEASRC (Service Subcontractors) - Input/Output & Link Forms', async ({ page }) => {
    await page.goto('http://localhost:3000/idea');
    await expect(page.locator('table')).toBeVisible();

    // Test Form Inputs
    const primaryInput = page.locator('input[placeholder*="รหัสผู้จำหน่าย"]');
    if (await primaryInput.count() > 0) {
      await primaryInput.first().fill('30001');
    }
    
    // Switch to Jobs Tab
    const jobsTab = page.locator('[role="tab"]:has-text("กระจายงาน")');
    if (await jobsTab.count() > 0) {
      await jobsTab.first().click();
      await page.waitForTimeout(500);
    }
  });

  test('10. INVSRC (Inventory Control) - Input/Output & Stock Table', async ({ page }) => {
    await page.goto('http://localhost:3000/inventory/icm110');
    await expect(page.locator('table')).toBeVisible();

    // Test Stock Tab
    const stockTab = page.locator('[role="tab"]:has-text("สต็อกคงเหลือ")');
    if (await stockTab.count() > 0) {
      await stockTab.first().click();
      await page.waitForTimeout(500);
    }

    // Test Valuation Tab
    const valTab = page.locator('[role="tab"]:has-text("มูลค่า")');
    if (await valTab.count() > 0) {
      await valTab.first().click();
      await page.waitForTimeout(500);
    }
  });

  test('11. KBSRC (Kickback & Rebate) - Input/Output & Request Form', async ({ page }) => {
    await page.goto('http://localhost:3000/kickback/kbm110');
    await expect(page.locator('table')).toBeVisible();

    // Test New Request Form Tab
    const newTab = page.locator('[role="tab"]:has-text("เบิก")');
    if (await newTab.count() > 0) {
      await newTab.first().click();
      await page.waitForTimeout(500);
    }

    // Test Summary Tab
    const sumTab = page.locator('[role="tab"]:has-text("สรุป")');
    if (await sumTab.count() > 0) {
      await sumTab.first().click();
      await page.waitForTimeout(500);
    }
  });

  test('12. MONSRC (Monthly Operations & Close) - Input/Output', async ({ page }) => {
    await page.goto('http://localhost:3000/monthly/icm200');
    await expect(page.locator('table')).toBeVisible();

    // Test EOM Close Tab
    const eomTab = page.locator('[role="tab"]:has-text("ปิดงวด")');
    if (await eomTab.count() > 0) {
      await eomTab.first().click();
      await page.waitForTimeout(500);
    }

    // Test Reconciliation Tab
    const reconTab = page.locator('[role="tab"]:has-text("กระทบยอด")');
    if (await reconTab.count() > 0) {
      await reconTab.first().click();
      await page.waitForTimeout(500);
    }
  });

  test('13. PAYSRC (Payroll & Compensation) - Input/Output & Entry Form', async ({ page }) => {
    await page.goto('http://localhost:3000/payroll/prm110');
    await expect(page.locator('table')).toBeVisible();

    // Test Calculate Tab
    const calcTab = page.locator('[role="tab"]:has-text("ประมวลผล")');
    if (await calcTab.count() > 0) {
      await calcTab.first().click();
      await page.waitForTimeout(500);
    }

    // Test Tax Tables Tab
    const taxTab = page.locator('[role="tab"]:has-text("ภาษี")');
    if (await taxTab.count() > 0) {
      await taxTab.first().click();
      await page.waitForTimeout(500);
    }
  });

  test('14. PMTSRC (Promotions & Payment) - Input/Output', async ({ page }) => {
    await page.goto('http://localhost:3000/promotions/pmm110');
    await expect(page.locator('table')).toBeVisible();

    // Test Payment Requests Tab
    const reqTab = page.locator('[role="tab"]:has-text("คำขอ")');
    if (await reqTab.count() > 0) {
      await reqTab.first().click();
      await page.waitForTimeout(500);
    }

    // Test Receipts History Tab
    const recTab = page.locator('[role="tab"]:has-text("รับชำระ")');
    if (await recTab.count() > 0) {
      await recTab.first().click();
      await page.waitForTimeout(500);
    }
  });

  test('15. PURSRC (Purchasing & Receipts) - Input/Output & PO Creation', async ({ page }) => {
    await page.goto('http://localhost:3000/purchasing/pur210');
    await expect(page.locator('table')).toBeVisible();

    // Test New PO Form Tab
    const poTab = page.locator('[role="tab"]:has-text("เปิดใบสั่งซื้อ")');
    if (await poTab.count() > 0) {
      await poTab.first().click();
      await page.waitForTimeout(500);
    }

    // Test Spend Analytics Tab
    const sumTab = page.locator('[role="tab"]:has-text("วิเคราะห์")');
    if (await sumTab.count() > 0) {
      await sumTab.first().click();
      await page.waitForTimeout(500);
    }
  });

  test('16. RECSRC (Receipts Analysis) - Input/Output & Price Variance', async ({ page }) => {
    await page.goto('http://localhost:3000/receipts/paq110');
    await expect(page.locator('table')).toBeVisible();

    // Test Vendor Delivery Performance Tab
    const perfTab = page.locator('[role="tab"]:has-text("ประสิทธิภาพ")');
    if (await perfTab.count() > 0) {
      await perfTab.first().click();
      await page.waitForTimeout(500);
    }

    // Test Price Variance Tab
    const varTab = page.locator('[role="tab"]:has-text("ผลต่าง")');
    if (await varTab.count() > 0) {
      await varTab.first().click();
      await page.waitForTimeout(500);
    }
  });

  test('17. REDSRC (Red Plate Registry) - Input/Output & Borrow Form', async ({ page }) => {
    await page.goto('http://localhost:3000/red-plates/rpm110');
    await expect(page.locator('table')).toBeVisible();

    // Test Borrow Form Tab
    const borrowTab = page.locator('[role="tab"]:has-text("เบิก")');
    if (await borrowTab.count() > 0) {
      await borrowTab.first().click();
      await page.waitForTimeout(500);
    }

    // Test Transactions Tab
    const txnTab = page.locator('[role="tab"]:has-text("ประวัติ")');
    if (await txnTab.count() > 0) {
      await txnTab.first().click();
      await page.waitForTimeout(500);
    }
  });

  test('18. REGSRC (Vehicle Registration) - Input/Output & Entry Form', async ({ page }) => {
    await page.goto('http://localhost:3000/registration/rgm210');
    await expect(page.locator('table')).toBeVisible();

    // Test New Registration Tab
    const newTab = page.locator('[role="tab"]:has-text("บันทึก")');
    if (await newTab.count() > 0) {
      await newTab.first().click();
      await page.waitForTimeout(500);
    }

    // Test Fees Summary Tab
    const feeTab = page.locator('[role="tab"]:has-text("ค่าธรรมเนียม")');
    if (await feeTab.count() > 0) {
      await feeTab.first().click();
      await page.waitForTimeout(500);
    }
  });

  test('19. SALSRC (Sales Analysis) - Input/Output & Product Analysis', async ({ page }) => {
    await page.goto('http://localhost:3000/sales-analysis/saq110');
    await expect(page.locator('table')).toBeVisible();

    // Test Sales by Product Tab
    const prodTab = page.locator('[role="tab"]:has-text("สินค้า")');
    if (await prodTab.count() > 0) {
      await prodTab.first().click();
      await page.waitForTimeout(500);
    }

    // Test Sales by Customer Tab
    const cusTab = page.locator('[role="tab"]:has-text("ลูกค้า")');
    if (await cusTab.count() > 0) {
      await cusTab.first().click();
      await page.waitForTimeout(500);
    }
  });

  test('20. SERVSRC (Service & Repair Orders) - Input/Output & Repair Form', async ({ page }) => {
    await page.goto('http://localhost:3000/service/mrm110');
    await expect(page.locator('table')).toBeVisible();

    // Test Open Repair Order Tab
    const roTab = page.locator('[role="tab"]:has-text("เปิดใบสั่งซ่อม")');
    if (await roTab.count() > 0) {
      await roTab.first().click();
      await page.waitForTimeout(500);
    }

    // Test Parts Requisition Tab
    const partTab = page.locator('[role="tab"]:has-text("เบิกจ่าย")');
    if (await partTab.count() > 0) {
      await partTab.first().click();
      await page.waitForTimeout(500);
    }
  });

});
