import { test, expect } from '@playwright/test';

test.describe('OpSoft Premium ERP Business Workflow E2E Tests', () => {
  test('should navigate across main modules and verify high-density dashboard layouts', async ({ page }) => {
    // 1. Visit Home/Dashboard
    await page.goto('/dashboard');
    await expect(page.locator('h2', { hasText: 'ศูนย์รวมแอปพลิเคชัน & ตั้งค่าระบบเริ่มต้น' }).first()).toBeVisible();

    // Verify presence of business KPI stats cards
    const statsCard = page.locator('.card, [class*="border"]').first();
    await expect(statsCard).toBeVisible();

    // 2. Navigate to Product Master (Items)
    await page.goto('/items');
    await expect(page.locator('h2', { hasText: 'รหัสสินค้า / อะไหล่ / พัสดุ' }).first()).toBeVisible();
    
    // Check if high-density table is present
    await expect(page.locator('table')).toBeVisible();
    await expect(page.locator('table th', { hasText: 'รหัสสินค้า' }).first()).toBeVisible();

    // 3. Navigate to Customer Master (Debtors)
    await page.goto('/debtors');
    await expect(page.locator('h2', { hasText: 'รหัสลูกค้า / ลูกหนี้การค้า' }).first()).toBeVisible();
    await expect(page.locator('table th', { hasText: 'รหัสลูกค้า' }).first()).toBeVisible();

    // 4. Navigate to Vendor Master (Creditors)
    await page.goto('/creditors');
    await expect(page.locator('h2', { hasText: 'รหัสคู่ค้า / เจ้าหนี้การค้า' }).first()).toBeVisible();
    await expect(page.locator('table th', { hasText: 'รหัสเจ้าหนี้' }).first()).toBeVisible();

    // 5. Navigate to Document Running Numbers page
    await page.goto('/doc-numbers');
    await expect(page.locator('h2', { hasText: 'ตั้งค่าเลขที่เอกสาร' }).first()).toBeVisible();
    await expect(page.locator('table th', { hasText: 'ประเภทเอกสาร' }).first()).toBeVisible();

    // 6. Navigate to Red Plates Registry
    await page.goto('/red-plates');
    await expect(page.locator('h2', { hasText: 'ทะเบียนป้ายแดง' }).first()).toBeVisible();
    await expect(page.locator('table th', { hasText: 'เลขทะเบียนป้ายแดง' }).first()).toBeVisible();

    // 7. Navigate to Company Tax Registry
    await page.goto('/company-tax');
    await expect(page.locator('h2', { hasText: 'รหัสและชื่อที่อยู่บริษัท ตามทะเบียนผู้เสียภาษี' }).first()).toBeVisible();
    await expect(page.locator('table th', { hasText: 'ชื่อบริษัทภาษาไทย (ชื่อสาขา)' }).first()).toBeVisible();
  });
});


