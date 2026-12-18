import { test, expect } from '@playwright/test';

for (const width of [360, 768, 1440]) {
  for (const theme of ['light', 'dark']) {
    test('Workspace widths ' + width + ' ' + theme, async ({ page }) => {
      test.setTimeout(120000);
      await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
      await page.setViewportSize({ width, height: 900 });
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      for (const route of [
        '/',
        '/auth',
        '/login',
        'register',
        'recovery',
        '/dashboard',
        '/decision',
        '/records',
        '/scenarios',
        '/agents',
        '/chat',
        '/privacy',
        '/terms',
      ]) {
        await test.step(route, async () => {
          if (route === 'register') await page.locator('.account-modes button').last().click();
          else if (route === 'recovery') {
            await page.locator('.account-modes button').first().click();
            await page.locator('.forgot').click();
          } else if (route === '/dashboard') {
            await page.locator('.account-example button').click();
            await expect(page.locator('.hz-metrics')).toBeVisible();
          } else await page.goto(route);
          await expect(page.locator('main h1,main .chat-studio-page').first()).toBeVisible({
            timeout: 15000,
          });
          await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
          await page.evaluate(() => document.fonts.ready);
          expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
          await expect(page.getByRole('heading', { name: 'Something went wrong' })).toHaveCount(0);
        });
      }
      expect(errors).toEqual([]);
    });
  }
}
