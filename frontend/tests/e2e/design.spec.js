import { test, expect } from '@playwright/test';

test.use({ colorScheme: 'light', reducedMotion: 'reduce' });

test('projection controls and theme persist across navigation', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '24 months', exact: true }).click();
  await expect(page.getByText(/saved over 24 months/)).toBeVisible();

  await page.getByRole('button', { name: 'Switch to dark mode' }).click();
  await page.goto('/auth');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('button', { name: 'Show password' }).click();
  await expect(page.locator('#auth-password')).toHaveAttribute('type', 'text');
  await page.getByRole('button', { name: 'Hide password' }).click();
  await expect(page.locator('#auth-password')).toHaveAttribute('type', 'password');
});

test('workspace navigation adapts to width and short landscape screens', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/decision');
  await page.locator('.top-pages').waitFor();
  await expect(page.locator('.bank-rail,.bank-bottom')).toHaveCount(0);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.getByRole('button', { name: 'Navigation', exact: true }).click();
  await page.locator('.bank-popup').getByText('Scenarios').click();
  await expect(page.locator('.scenarios-page')).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.setViewportSize({ width: 844, height: 390 });
  await page.getByRole('button', { name: 'Navigation' }).click();
  await page.locator('.bank-popup').getByText('Coach').click();
  const send = page.locator('.ask-twin-action-btn[type=submit]');
  await send.scrollIntoViewIfNeeded();
  await expect(send).toBeInViewport({ ratio: 0.95 });
});
