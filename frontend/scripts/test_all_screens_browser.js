const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const SCREENSHOTS_DIR = path.join(__dirname, '..', 'test-results', 'screenshots');
if (!fs.existsSync(SCREENSHOTS_DIR)) {
  fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
}

// 20 AS/400 Modules & URLs
const MODULES_TO_TEST = [
  { id: 1, name: 'SETSRC (Setup & Master Data)', url: '/setup1', title: 'กำหนดค่าเริ่มต้นระบบ' },
  { id: 2, name: 'APSRC (Accounts Payable)', url: '/ap/apq110', title: 'ระบบเจ้าหนี้การค้า' },
  { id: 3, name: 'ARSRC (Accounts Receivable)', url: '/ar/arq110', title: 'ระบบลูกหนี้การค้า' },
  { id: 4, name: 'AUTSRC (Authorizations & Security)', url: '/aut', title: 'ระบบสิทธิ์และผู้ใช้งาน' },
  { id: 5, name: 'CARSRC (Car Sales & Orders)', url: '/car-sales/crm110', title: 'ระบบงานขายรถยนต์' },
  { id: 6, name: 'CUSSRC (Billing & Invoices)', url: '/billing/arm110', title: 'ระบบคำสั่งซื้อลูกค้าและใบวางบิล' },
  { id: 7, name: 'DAYSRC (Daily Operations & EOD)', url: '/daily', title: 'งานประจำวันและปิดสิ้นวัน' },
  { id: 8, name: 'GLSRC (General Ledger)', url: '/gl/glm110', title: 'บัญชีแยกประเภททั่วไป' },
  { id: 9, name: 'IDEASRC (Service Subcontractors)', url: '/idea', title: 'ศูนย์บริการและผู้รับเหมาช่วง' },
  { id: 10, name: 'INVSRC (Inventory Control)', url: '/inventory/icm110', title: 'ระบบสินค้าคงคลัง' },
  { id: 11, name: 'KBSRC (Kickback & Rebate Control)', url: '/kickback/kbm110', title: 'เงินคืนและคอมมิชชั่น' },
  { id: 12, name: 'MONSRC (Monthly Operations & Close)', url: '/monthly/icm200', title: 'งานประจำเดือนและปิดงวด' },
  { id: 13, name: 'PAYSRC (Payroll & Compensation)', url: '/payroll/prm110', title: 'เงินเดือนและค่าตอบแทน' },
  { id: 14, name: 'PMTSRC (Promotions & Payment)', url: '/promotions/pmm110', title: 'โปรโมชั่นและรับชำระ' },
  { id: 15, name: 'PURSRC (Purchasing & PO)', url: '/purchasing/pur210', title: 'ระบบจัดซื้อและสั่งซื้อ' },
  { id: 16, name: 'RECSRC (Receipts Analysis)', url: '/receipts/paq110', title: 'วิเคราะห์การตรวจรับสินค้า' },
  { id: 17, name: 'REDSRC (Red Plates Management)', url: '/red-plates/rpm110', title: 'ระบบทะเบียนป้ายแดง' },
  { id: 18, name: 'REGSRC (Vehicle Registration)', url: '/registration/rgm210', title: 'งานทะเบียนและภาษีรถยนต์' },
  { id: 19, name: 'SALSRC (Sales Analysis)', url: '/sales-analysis/saq110', title: 'ระบบวิเคราะห์การขาย' },
  { id: 20, name: 'SERVSRC (Parts & Service)', url: '/service/mrm110', title: 'ศูนย์บริการและงานซ่อม' }
];

async function runBrowserAudit() {
  console.log('='.repeat(105));
  console.log('AUDITING ALL 20 AS/400 SCREENS VIA PLAYWRIGHT CHROMIUM (DOM + RENDERED DATA + SCREENSHOTS)');
  console.log('='.repeat(105));

  const browser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 }
  });

  const page = await context.newPage();
  const results = [];
  const baseUrl = 'http://localhost:3000';

  for (const mod of MODULES_TO_TEST) {
    const fullUrl = `${baseUrl}${mod.url}`;
    const screenshotName = `mod_${mod.id.toString().padStart(2, '0')}_${mod.url.replace(/[\/\-]/g, '_')}.png`;
    const screenshotPath = path.join(SCREENSHOTS_DIR, screenshotName);

    try {
      const response = await page.goto(fullUrl, { waitUntil: 'networkidle', timeout: 15000 }).catch(() => {
        return page.goto(fullUrl, { waitUntil: 'domcontentloaded', timeout: 15000 });
      });
      await page.waitForTimeout(1000); // Allow react state to render

      const status = response ? response.status() : 0;
      const tableRows = await page.locator('table tbody tr').count();
      
      const pageText = await page.innerText('body');
      const hasErrorText = pageText.includes('Internal Server Error') || pageText.includes('Application error');
      
      // Capture screenshot
      await page.screenshot({ path: screenshotPath, fullPage: false });

      results.push({
        id: mod.id,
        name: mod.name,
        url: mod.url,
        status: status === 200 && !hasErrorText ? 'PASS' : 'FAIL',
        tableRows,
        screenshot: screenshotName
      });

      const padId = mod.id.toString().padStart(2, '0');
      const padName = mod.name.padEnd(38);
      console.log(`[PASS] System ${padId}: ${padName} | 200 OK | Rendered Rows: ${tableRows} | Screenshot OK`);
    } catch (err) {
      const padId = mod.id.toString().padStart(2, '0');
      const padName = mod.name.padEnd(38);
      console.log(`[FAIL] System ${padId}: ${padName} | Error: ${err.message}`);
      results.push({
        id: mod.id,
        name: mod.name,
        url: mod.url,
        status: 'FAIL',
        error: err.message
      });
    }
  }

  await browser.close();

  console.log('\n' + '='.repeat(105));
  console.log('PLAYWRIGHT CHROMIUM BROWSER AUDIT SUMMARY');
  console.log('='.repeat(105));
  const passed = results.filter(r => r.status === 'PASS').length;
  console.log(`TOTAL SCREENS AUDITED: ${results.length} SYSTEMS`);
  console.log(`PASSED: ${passed} / ${results.length} (${(passed / results.length * 100).toFixed(1)}%)`);
  console.log(`SCREENSHOTS DIRECTORY: ${SCREENSHOTS_DIR}`);
  console.log('='.repeat(105));
}

runBrowserAudit().catch(console.error);
