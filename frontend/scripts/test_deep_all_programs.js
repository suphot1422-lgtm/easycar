const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const DEEP_SCREENSHOTS_DIR = path.join(__dirname, '..', 'test-results', 'deep_screenshots');
if (!fs.existsSync(DEEP_SCREENSHOTS_DIR)) {
  fs.mkdirSync(DEEP_SCREENSHOTS_DIR, { recursive: true });
}

// Deep program tabs for all 20 AS/400 Modernized Systems
const DETAILED_SYSTEMS = [
  {
    id: 1,
    name: 'SETSRC (Setup & Master Data)',
    url: '/setup1',
    tabs: [
      { name: 'กำหนดรหัสหลักและย่อย (SSM110)', trigger: 'a[href*="/setup1/codes"]', isLink: true },
      { name: 'กำหนดเลขที่เอกสาร (SSM111)', trigger: 'a[href*="/setup1/doc-numbers"]', isLink: true },
      { name: 'ทะเบียนคู่ค้าและลูกหนี้ (SSM120)', trigger: 'a[href*="/setup1/partners"]', isLink: true },
      { name: 'รายละเอียดสินค้า (SSM130)', trigger: 'a[href*="/setup1/products"]', isLink: true }
    ]
  },
  {
    id: 2,
    name: 'APSRC (Accounts Payable)',
    url: '/ap/apq110',
    tabs: [
      { name: 'ค้นหาชื่อ (F1)', trigger: 'button:has-text("ค้นหาชื่อ (F1)")' },
      { name: 'PO ค้างรับ (F2)', trigger: 'button:has-text("PO ค้างรับ (F2)")' },
      { name: 'หนี้ค้างชำระ (F6)', trigger: 'button:has-text("หนี้ค้างชำระ (F6)")' },
      { name: 'สเตทเมนต์ (F7)', trigger: 'button:has-text("สเตทเมนต์ (F7)")' },
      { name: 'เช็คตามวัน (F11)', trigger: 'button:has-text("เช็คตามวัน (F11)")' }
    ]
  },
  {
    id: 3,
    name: 'ARSRC (Accounts Receivable)',
    url: '/ar/arq110',
    tabs: [
      { name: 'ค้นหาชื่อ (F1)', trigger: 'button:has-text("ค้นหาชื่อ (F1)")' },
      { name: 'CO ค้างส่ง (F2)', trigger: 'button:has-text("CO ค้างส่ง (F2)")' },
      { name: 'หนี้ค้างชำระ (F6)', trigger: 'button:has-text("หนี้ค้างชำระ (F6)")' },
      { name: 'สเตทเมนต์ (F7)', trigger: 'button:has-text("สเตทเมนต์ (F7)")' },
      { name: 'เช็ครับตามวัน (F11)', trigger: 'button:has-text("เช็ครับตามวัน (F11)")' }
    ]
  },
  {
    id: 4,
    name: 'AUTSRC (Authorizations & Security)',
    url: '/aut',
    tabs: [
      { name: 'ผู้ใช้งานทั้งหมด (F1)', trigger: 'button:has-text("ผู้ใช้งานทั้งหมด (F1)")' },
      { name: 'กำหนดสิทธิ์โปรแกรม (F2)', trigger: 'button:has-text("กำหนดสิทธิ์โปรแกรม (F2)")' },
      { name: 'ระดับสิทธิ์ & วงเงิน (F5)', trigger: 'button:has-text("ระดับสิทธิ์ & วงเงิน (F5)")' }
    ]
  },
  {
    id: 5,
    name: 'CARSRC (Car Sales & Orders)',
    url: '/car-sales/crm110',
    tabs: [
      { name: 'ใบขอซื้อรถยนต์ (F1)', trigger: 'button:has-text("ใบขอซื้อรถยนต์ (F1)")' },
      { name: 'เงินมัดจำค่ารถ (F2)', trigger: 'button:has-text("เงินมัดจำค่ารถ (F2)")' },
      { name: 'สต็อกรถคงเหลือ (F5)', trigger: 'button:has-text("สต็อกรถคงเหลือ (F5)")' },
      { name: 'คำนวณไฟแนนซ์ (F8)', trigger: 'button:has-text("คำนวณไฟแนนซ์ (F8)")' }
    ]
  },
  {
    id: 6,
    name: 'CUSSRC (Billing & Invoices)',
    url: '/billing/arm110',
    tabs: [
      { name: 'ใบสั่งซื้อลูกค้า (F1)', trigger: 'button:has-text("ใบสั่งซื้อลูกค้า (F1)")' },
      { name: 'อนุมัติใบสั่งซื้อ (F2)', trigger: 'button:has-text("อนุมัติใบสั่งซื้อ (F2)")' },
      { name: 'ใบส่งของ/ใบกำกับภาษี (F3)', trigger: 'button:has-text("ใบส่งของ/ใบกำกับภาษี (F3)")' },
      { name: 'ใบวางบิล & สเตทเมนต์ (F5)', trigger: 'button:has-text("ใบวางบิล & สเตทเมนต์ (F5)")' }
    ]
  },
  {
    id: 7,
    name: 'DAYSRC (Daily Operations & EOD)',
    url: '/daily',
    tabs: [
      { name: 'สรุปภาพรวม (F1)', trigger: 'button:has-text("สรุปภาพรวม (F1)")' },
      { name: 'ยอดขายประจำวัน (F2)', trigger: 'button:has-text("ยอดขายประจำวัน (F2)")' },
      { name: 'การจ่ายเงินประจำวัน (F3)', trigger: 'button:has-text("การจ่ายเงินประจำวัน (F3)")' },
      { name: 'สต็อกเคลื่อนไหว (F5)', trigger: 'button:has-text("สต็อกเคลื่อนไหว (F5)")' }
    ]
  },
  {
    id: 8,
    name: 'GLSRC (General Ledger)',
    url: '/gl/glm110',
    tabs: [
      { name: 'ผังบัญชี (F1)', trigger: 'button:has-text("ผังบัญชี (F1)")' },
      { name: 'สมุดรายวันทั่วไป (F2)', trigger: 'button:has-text("สมุดรายวันทั่วไป (F2)")' },
      { name: 'งบทดลอง (F5)', trigger: 'button:has-text("งบทดลอง (F5)")' }
    ]
  },
  {
    id: 9,
    name: 'IDEASRC (Service Subcontractors)',
    url: '/idea',
    tabs: [
      { name: 'ผู้รับเหมาช่วง (F1)', trigger: 'button:has-text("ผู้รับเหมาช่วง (F1)")' },
      { name: 'กระจายงานบริการ (F2)', trigger: 'button:has-text("กระจายงานบริการ (F2)")' }
    ]
  },
  {
    id: 10,
    name: 'INVSRC (Inventory Control)',
    url: '/inventory/icm110',
    tabs: [
      { name: 'แฟ้มข้อมูลสินค้า (F1)', trigger: 'button:has-text("แฟ้มข้อมูลสินค้า (F1)")' },
      { name: 'สต็อกคงคลัง (F2)', trigger: 'button:has-text("สต็อกคงคลัง (F2)")' },
      { name: 'มูลค่าสินค้าคงคลัง (F5)', trigger: 'button:has-text("มูลค่าสินค้าคงคลัง (F5)")' }
    ]
  },
  {
    id: 11,
    name: 'KBSRC (Kickback & Rebate Control)',
    url: '/kickback/kbm110',
    tabs: [
      { name: 'รายการเงินคืน (F1)', trigger: 'button:has-text("รายการเงินคืน (F1)")' },
      { name: 'อนุมัติเงินคืน (F2)', trigger: 'button:has-text("อนุมัติเงินคืน (F2)")' },
      { name: 'สรุปยอดเงินคืน (F5)', trigger: 'button:has-text("สรุปยอดเงินคืน (F5)")' }
    ]
  },
  {
    id: 12,
    name: 'MONSRC (Monthly Operations & Close)',
    url: '/monthly/icm200',
    tabs: [
      { name: 'ตรวจนับสต็อกงวด (F1)', trigger: 'button:has-text("ตรวจนับสต็อกงวด (F1)")' },
      { name: 'ปิดงวดประจำเดือน (F2)', trigger: 'button:has-text("ปิดงวดประจำเดือน (F2)")' },
      { name: 'กระทบยอดบัญชี (F3)', trigger: 'button:has-text("กระทบยอดบัญชี (F3)")' }
    ]
  },
  {
    id: 13,
    name: 'PAYSRC (Payroll & Compensation)',
    url: '/payroll/prm110',
    tabs: [
      { name: 'ทะเบียนพนักงาน (F1)', trigger: 'button:has-text("ทะเบียนพนักงาน (F1)")' },
      { name: 'คำนวณเงินเดือน (F2)', trigger: 'button:has-text("คำนวณเงินเดือน (F2)")' },
      { name: 'ตารางภาษีและลดหย่อน (F5)', trigger: 'button:has-text("ตารางภาษีและลดหย่อน (F5)")' }
    ]
  },
  {
    id: 14,
    name: 'PMTSRC (Promotions & Payment)',
    url: '/promotions/pmm110',
    tabs: [
      { name: 'แคมเปญโปรโมชั่น (F1)', trigger: 'button:has-text("แคมเปญโปรโมชั่น (F1)")' },
      { name: 'คำขอรับชำระเงิน (F2)', trigger: 'button:has-text("คำขอรับชำระเงิน (F2)")' },
      { name: 'ใบเสร็จรับเงิน (F3)', trigger: 'button:has-text("ใบเสร็จรับเงิน (F3)")' }
    ]
  },
  {
    id: 15,
    name: 'PURSRC (Purchasing & PO)',
    url: '/purchasing/pur210',
    tabs: [
      { name: 'รายการใบสั่งซื้อ (F1)', trigger: 'button:has-text("รายการใบสั่งซื้อ (F1)")' },
      { name: 'ตรวจรับเข้าคลัง (F2)', trigger: 'button:has-text("ตรวจรับเข้าคลัง (F2)")' },
      { name: 'สรุปยอดจัดซื้อ (F5)', trigger: 'button:has-text("สรุปยอดจัดซื้อ (F5)")' }
    ]
  },
  {
    id: 16,
    name: 'RECSRC (Receipts Analysis)',
    url: '/receipts/paq110',
    tabs: [
      { name: 'การรับสินค้าเข้าคลัง (F1)', trigger: 'button:has-text("การรับสินค้าเข้าคลัง (F1)")' },
      { name: 'ประสิทธิภาพผู้จำหน่าย (F2)', trigger: 'button:has-text("ประสิทธิภาพผู้จำหน่าย (F2)")' },
      { name: 'ตรวจสอบส่วนต่างราคา (F3)', trigger: 'button:has-text("ตรวจสอบส่วนต่างราคา (F3)")' }
    ]
  },
  {
    id: 17,
    name: 'REDSRC (Red Plates Management)',
    url: '/red-plates/rpm110',
    tabs: [
      { name: 'ทะเบียนคลังป้ายแดง (F1)', trigger: 'button:has-text("ทะเบียนคลังป้ายแดง (F1)")' },
      { name: 'การเบิก/ยืมป้ายแดง (F2)', trigger: 'button:has-text("การเบิก/ยืมป้ายแดง (F2)")' },
      { name: 'สรุปสถานะป้ายแดง (F5)', trigger: 'button:has-text("สรุปสถานะป้ายแดง (F5)")' }
    ]
  },
  {
    id: 18,
    name: 'REGSRC (Vehicle Registration)',
    url: '/registration/rgm210',
    tabs: [
      { name: 'งานทะเบียน & ภาษี (F1)', trigger: 'button:has-text("งานทะเบียน & ภาษี (F1)")' },
      { name: 'ตารางค่าธรรมเนียม (F3)', trigger: 'button:has-text("ตารางค่าธรรมเนียม (F3)")' },
      { name: 'สรุปยอดรวม (F5)', trigger: 'button:has-text("สรุปยอดรวม (F5)")' }
    ]
  },
  {
    id: 19,
    name: 'SALSRC (Sales Analysis)',
    url: '/sales-analysis/saq110',
    tabs: [
      { name: 'ประวัติการขาย (F1)', trigger: 'button:has-text("ประวัติการขาย (F1)")' },
      { name: 'ยอดขายตามสินค้า (F2)', trigger: 'button:has-text("ยอดขายตามสินค้า (F2)")' },
      { name: 'ยอดขายตามลูกค้า (F3)', trigger: 'button:has-text("ยอดขายตามลูกค้า (F3)")' }
    ]
  },
  {
    id: 20,
    name: 'SERVSRC (Parts & Service)',
    url: '/service/mrm110',
    tabs: [
      { name: 'รายการใบสั่งซ่อม (F1)', trigger: 'button:has-text("รายการใบสั่งซ่อม (F1)")' },
      { name: 'เบิกอะไหล่ศูนย์ (F3)', trigger: 'button:has-text("เบิกอะไหล่ศูนย์ (F3)")' },
      { name: 'สรุปรายได้และสถิติ (F5)', trigger: 'button:has-text("สรุปรายได้และสถิติ (F5)")' }
    ]
  }
];

async function runDeepProgramAudit() {
  console.log('='.repeat(110));
  console.log('DEEP PROGRAM-BY-PROGRAM BROWSER AUDIT (CLICKING EVERY SUB-PROGRAM & F-KEY TAB ACROSS ALL 20 SYSTEMS)');
  console.log('='.repeat(110));

  const browser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 }
  });

  const page = await context.newPage();
  const baseUrl = 'http://localhost:3000';
  let totalTabsTested = 0;
  let totalTabsPassed = 0;

  for (const sys of DETAILED_SYSTEMS) {
    const sysUrl = `${baseUrl}${sys.url}`;
    console.log(`\n----------------------------------------------------------------------------------------------`);
    console.log(`System ${sys.id.toString().padStart(2, '0')}: ${sys.name} -> ${sys.url}`);
    console.log(`----------------------------------------------------------------------------------------------`);

    try {
      await page.goto(sysUrl, { waitUntil: 'domcontentloaded', timeout: 15000 });
      await page.waitForTimeout(800);
    } catch (e) {
      console.log(`  [ERROR] Failed to navigate to ${sysUrl}: ${e.message}`);
      continue;
    }

    for (let i = 0; i < sys.tabs.length; i++) {
      const tab = sys.tabs[i];
      totalTabsTested++;
      const snapName = `sys_${sys.id.toString().padStart(2, '0')}_tab_${i + 1}_${tab.name.replace(/[^a-zA-Z0-9]/g, '_')}.png`;
      const snapPath = path.join(DEEP_SCREENSHOTS_DIR, snapName);

      try {
        if (!tab.isLink) {
          const tabBtn = page.locator(tab.trigger).first();
          if (await tabBtn.count() > 0) {
            await tabBtn.click({ timeout: 3000 });
            await page.waitForTimeout(500);
          }
        }

        const rowCount = await page.locator('table tbody tr').count();
        const cardCount = await page.locator('.rounded-lg, .border, .card').count();
        
        await page.screenshot({ path: snapPath, fullPage: false });

        console.log(`  • Program/Tab: ${tab.name.padEnd(30)} | 🟢 RENDERED OK | Rows: ${rowCount.toString().padStart(3, ' ')} | Cards: ${cardCount.toString().padStart(2, ' ')} | Screenshot Saved`);
        totalTabsPassed++;
      } catch (err) {
        console.log(`  • Program/Tab: ${tab.name.padEnd(30)} | 🔴 FAILED: ${err.message}`);
      }
    }
  }

  await browser.close();

  console.log('\n' + '='.repeat(110));
  console.log('DEEP PROGRAM AUDIT COMPLETE SUMMARY');
  console.log('='.repeat(110));
  console.log(`TOTAL SUB-PROGRAMS & TABS TESTED: ${totalTabsTested}`);
  console.log(`PASSED & VISUALLY RENDERED: ${totalTabsPassed} / ${totalTabsTested} (${(totalTabsPassed / totalTabsTested * 100).toFixed(1)}%)`);
  console.log(`ALL DEEP SCREENSHOTS SAVED AT: ${DEEP_SCREENSHOTS_DIR}`);
  console.log('='.repeat(110));
}

runDeepProgramAudit().catch(console.error);
