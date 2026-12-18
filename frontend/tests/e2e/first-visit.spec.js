import { expect, test } from '@playwright/test';

test('a visitor can look up a loan term and return to navigation', async ({ page }) => {
  await page.goto('/chat');
  const trigger = page.locator('.top-more:visible, .top-menu:visible');
  await trigger.click();
  await page.getByRole('button', { name: 'Getting started' }).click();
  const guide = page.getByRole('dialog', { name: 'Getting started' });
  await guide.getByText('Loan payment (EMI)').click();
  await expect(guide.getByText(/how much you still owe/)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  await page.getByRole('link', { name: 'add a month of records' }).click();
  await expect(page.locator('.add-record-btn')).toBeVisible();
});

test('the demo keeps individual costs available alongside monthly totals', async ({ page }) => {
  await page.goto('/login');
  await page.locator('.account-example button').click();
  await page.waitForURL('**/dashboard*');
  await page.goto('/records');
  const month = page.locator('.ledger-table tbody tr').first();
  await month.locator('summary').click();
  await expect(month.getByText('Living costs')).toBeVisible();
  await expect(month.getByText('Still owed')).toBeVisible();
  await expect(month.locator('.delete-row-btn')).toBeVisible();
  await expect(page.locator('.ledger-table-container').evaluate(el => el.scrollWidth <= el.clientWidth + 1)).resolves.toBe(true);
});
