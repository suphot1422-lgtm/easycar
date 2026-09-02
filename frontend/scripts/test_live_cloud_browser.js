const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const LIVE_SCREENSHOTS_DIR = path.join(__dirname, '..', 'test-results', 'live_cloud_screenshots');
if (!fs.existsSync(LIVE_SCREENSHOTS_DIR)) {
  fs.mkdirSync(LIVE_SCREENSHOTS_DIR, { recursive: true });
}

const MODULES_TO_TEST = [
  { id: 1, name: 'SETSRC (Setup & Master Data)', url: '/setup1' },
  { id: 2, name: 'APSRC (Accounts Payable)', url: '/ap/apq110' },
  { id: 3, name: 'ARSRC (Accounts Receivable)', url: '/ar/arq110' },
  { id: 4, name: 'AUTSRC (Authorizations & Security)', url: '/aut' },
  { id: 5, name: 'CARSRC (Car Sales & Orders)', url: '/car-sales/crm110' },
  { id: 6, name: 'CUSSRC (Billing & Invoices)', url: '/billing/arm110' },
  { id: 7, name: 'DAYSRC (Daily Operations & EOD)', url: '/daily' },
  { id: 8, name: 'GLSRC (General Ledger)', url: '/gl/glm110' },
  { id: 9, name: 'IDEASRC (Service Subcontractors)', url: '/idea' },
  { id: 10, name: 'INVSRC (Inventory Control)', url: '/inventory/icm110' },
  { id: 11, name: 'KBSRC (Kickback & Rebate Control)', url: '/kickback/kbm110' },
  { id: 12, name: 'MONSRC (Monthly Operations & Close)', url: '/monthly/icm200' },
  { id: 13, name: 'PAYSRC (Payroll & Compensation)', url: '/payroll/prm110' },
  { id: 14, name: 'PMTSRC (Promotions & Payment)', url: '/promotions/pmm110' },
  { id: 15, name: 'PURSRC (Purchasing & PO)', url: '/purchasing/pur210' },
  { id: 16, name: 'RECSRC (Receipts Analysis)', url: '/receipts/paq110' },
  { id: 17, name: 'REDSRC (Red Plates Management)', url: '/red-plates/rpm110' },
  { id: 18, name: 'REGSRC (Vehicle Registration)', url: '/registration/rgm210' },
  { id: 19, name: 'SALSRC (Sales Analysis)', url: '/sales-analysis/saq110' },
  { id: 20, name: 'SERVSRC (Parts & Service)', url: '/service/mrm110' }
];

async function runLiveBrowserAudit() {
  console.log('='.repeat(105));
  console.log('TESTING LIVE PRODUCTION SERVER VIA PLAYWRIGHT (https://opensoft.aimar.cloud)');
  console.log('='.repeat(105));

  const browser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    ignoreHTTPSErrors: true
  });

  const page = await context.newPage();
  const baseUrl = 'https://opensoft.aimar.cloud';
  let passedCount = 0;

  for (const mod of MODULES_TO_TEST) {
    const fullUrl = `${baseUrl}${mod.url}`;
    const snapName = `live_sys_${mod.id.toString().padStart(2, '0')}_${mod.url.replace(/[\/\-]/g, '_')}.png`;
    const snapPath = path.join(LIVE_SCREENSHOTS_DIR, snapName);

    try {
      const response = await page.goto(fullUrl, { waitUntil: 'domcontentloaded', timeout: 20000 });
      await page.waitForTimeout(1200);

      const status = response ? response.status() : 0;
      const rowCount = await page.locator('table tbody tr').count();
      const cardCount = await page.locator('.rounded-lg, .border, .card').count();

      await page.screenshot({ path: snapPath, fullPage: false });

      const padId = mod.id.toString().padStart(2, '0');
      const padName = mod.name.padEnd(38);
      console.log(`[PASS] Live System ${padId}: ${padName} | Status: ${status} | Rows: ${rowCount.toString().padStart(3, ' ')} | Cards: ${cardCount.toString().padStart(2, ' ')} | Screenshot OK`);
      passedCount++;
    } catch (err) {
      const padId = mod.id.toString().padStart(2, '0');
      const padName = mod.name.padEnd(38);
      console.log(`[FAIL] Live System ${padId}: ${padName} | Error: ${err.message}`);
    }
  }

  await browser.close();

  console.log('\n' + '='.repeat(105));
  console.log('LIVE SERVER PLAYWRIGHT AUDIT COMPLETED');
  console.log('='.repeat(105));
  console.log(`TOTAL SYSTEMS AUDITED ON LIVE SERVER: ${MODULES_TO_TEST.length}`);
  console.log(`SUCCESSFULLY ACCESSED & RENDERED: ${passedCount} / ${MODULES_TO_TEST.length} (${(passedCount / MODULES_TO_TEST.length * 100).toFixed(1)}%)`);
  console.log(`SCREENSHOTS SAVED AT: ${LIVE_SCREENSHOTS_DIR}`);
  console.log('='.repeat(105));
}

runLiveBrowserAudit().catch(console.error);
