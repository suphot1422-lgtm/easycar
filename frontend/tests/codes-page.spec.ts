import { test, expect } from '@playwright/test';

test.describe('Codes Page E2E Tests', () => {
  test.beforeEach(async ({ page }) => {
    // Navigate to codes page
    await page.goto('/codes');
  });

  test('should display the main codes table', async ({ page }) => {
    // Check if the page title is present
    await expect(page.locator('h2', { hasText: 'ค้นหา - กำหนดรหัสเริ่มต้นระบบ' })).toBeVisible();

    // Check if the table header is visible
    await expect(page.locator('table th', { hasText: 'รหัสหลัก' }).first()).toBeVisible();
    await expect(page.locator('table th', { hasText: 'คำอธิบายภาษาไทย' }).first()).toBeVisible();
  });

  test('should open Add Main Code dialog when clicking the add button', async ({ page }) => {
    // Click the "เพิ่มรหัสหลัก" button
    await page.click('button:has-text("เพิ่มรหัสหลัก")');

    // Wait for dialog to open
    const dialog = page.locator('[role="dialog"]');
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('h2', { hasText: 'เพิ่มรหัสหลักใหม่' })).toBeVisible();
    
    // Check form fields
    await expect(dialog.locator('input[placeholder="เช่น AT, BK, BN"]')).toBeVisible();

    // Close the dialog
    await dialog.locator('button:has-text("ยกเลิก")').click();
    await expect(dialog).toBeHidden();
  });

  test('should navigate to sub codes page on double-click and back to main codes', async ({ page }) => {
    // Wait for the table rows to load
    const tableBody = page.locator('table tbody');
    await expect(tableBody).toBeVisible();
    
    const firstRow = tableBody.locator('tr').first();
    await expect(firstRow).toBeVisible();

    // Double click the first row to transition to sub codes
    await firstRow.dblclick();

    // The sub code panel read-only card title should be visible
    await expect(page.locator('span', { hasText: 'กำหนดรหัสเริ่มต้นระบบ (รหัสย่อย)' })).toBeVisible();

    // Check if the "กลับหน้าเดิม" button is visible and click it
    const backButton = page.locator('button:has-text("กลับหน้าเดิม")');
    await expect(backButton).toBeVisible();
    await backButton.click();

    // We should be back at the main codes page
    await expect(page.locator('h2', { hasText: 'ค้นหา - กำหนดรหัสเริ่มต้นระบบ' })).toBeVisible();
  });
});

