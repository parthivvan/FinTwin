import { test, expect } from '@playwright/test';

test.use({ reducedMotion: 'reduce' });
async function tabTo(page, target, key = 'Tab') {
  for (let i = 0; i < 65; i++) {
    if (await target.evaluate((el) => document.activeElement === el)) return;
    await page.keyboard.press(key);
  }
  await expect(target).toBeFocused();
}

test('keyboard navigation reaches registration, recovery and login without submitting', async ({ page }) => {
  await page.goto('/');
  const signIn = page.locator('.bank-sign:visible');
  await signIn.waitFor();
  await tabTo(page, signIn);
  await page.keyboard.press('Enter');
  const mode = page.locator('.account-modes button').last();
  await mode.waitFor();
  await tabTo(page, mode);
  await page.keyboard.press('Enter');
  await tabTo(page, page.locator('#auth-name'));
  await page.keyboard.type('Example');
  await page.keyboard.press('Tab');
  await expect(page.locator('#auth-email')).toBeFocused();
  await page.keyboard.type('example@example.com');
  await page.keyboard.press('Tab');
  await expect(page.locator('#auth-password')).toBeFocused();
  await tabTo(page, page.locator('.account-modes button').first(), 'Shift+Tab');
  await page.keyboard.press('Enter');
  await tabTo(page, page.locator('.forgot'));
  await page.keyboard.press('Enter');
  await expect(page.getByText('Back to sign in')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#auth-password')).toBeVisible();
  await expect(page).toHaveURL(/login/);
});

test('demo charts switch views and Coach offers keyboard access to statement import', async ({ page }) => {
  await page.goto('/login');
  await page.locator('.account-example button').click();

  await expect(page.locator('.hz-metrics strong').last()).toContainText('45,000');
  await page.getByText('More forecast views').click();
  await page.getByTitle('Pie Breakdown').click();
  await expect(page.locator('.hz-details .recharts-pie-sector').first()).toBeVisible();
  await page.getByTitle('Line Chart').click();
  await expect(page.locator('.hz-details .recharts-line-curve').first()).toBeVisible();
  await page.goto('/chat');
  const ask = page.locator('.ask-fintwin-textarea');
  await ask.waitFor();
  await tabTo(page, ask);
  await page.keyboard.type('What changed?');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Space');
  await expect(ask).toHaveValue(/Include current market context/);
  await page.keyboard.press('Space');
  await expect(ask).toHaveValue('What changed?');
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Enter');
  await expect(page.locator('.statement-dropzone')).toBeFocused();
});

test('history range and allocation selection do not erase the dashboard forecast', async ({ page }) => {
  await page.goto('/login');
  await page.locator('.account-example button').click();
  await page.getByRole('link', { name: 'Ask Coach' }).first().click();
  await page.locator('.telemetry-toggle-btn').waitFor();
  if (await page.getByTitle('Show telemetry').isVisible()) await page.getByTitle('Show telemetry').click();
  await page.getByLabel('Telemetry history range').selectOption('all');
  await page.getByTitle('Pie chart').click();
  const spending = page.getByRole('button', { name: /Spending.*30.4%/ });
  await spending.focus();
  await page.keyboard.press('Enter');
  await expect(spending).toHaveAttribute('aria-pressed', 'true');
  if (await page.getByLabel('Close telemetry').isVisible()) await page.getByLabel('Close telemetry').click();
  if (await page.locator('.top-menu').isVisible()) await page.locator('.top-menu').click();
  await page.getByRole('button', { name: 'Dashboard', exact: true }).click();
  await page.getByText('More forecast views').click();
  await page.locator('.hz-details .hz-presets button').first().click();
  await expect(page.locator('.hz-details h3')).toContainText('12 months');
  await expect(page.locator('.recharts-bar-rectangle')).toHaveCount(12);
});

test('monthly record dialog stays above mobile navigation and restores focus', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('/records');
  const add = page.locator('.add-record-btn');
  await add.click();
  const dialog = page.getByRole('dialog', { name: 'Monthly record' });
  await expect(dialog).toBeVisible();
  await expect(page.locator('.bank-header')).toHaveAttribute('inert', '');
  await expect(dialog.getByText('Not entered')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Save month' })).toBeInViewport({ ratio: 1 });
  await dialog.getByLabel('Earned income (₹)').fill('72000');
  await expect(dialog.locator('.preview-stat-val').first()).toContainText('72,000');
  await page.keyboard.press('Escape');
  await expect(add).toBeFocused();
});
test('policy contents link to every named section', async ({ page }) => {
  for (const path of ['/terms', '/privacy']) {
    await page.goto(path);
    const links = page.locator('nav[aria-label=Contents] a[href^="#"]');
    await expect(links).toHaveCount(path === '/privacy' ? 5 : 6);
    for (const link of await links.all()) {
      const target = await link.getAttribute('href');
      await link.click();
      await expect(page.locator(target + ' h2')).toBeInViewport();
    }
  }
});

test('desktop hero and workspace content retain their columns beside navigation', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const plot = page.locator('.hz-plot');
  await expect(plot).toBeVisible();
  expect((await plot.boundingBox()).width).toBeGreaterThan(450);
  await page.goto('/login');
  await page.locator('.account-example button').click();
  const summary = page.locator('.hz-metrics');
  await expect(summary).toBeVisible();
  const chart = await page.locator('.hz-forecast').boundingBox();
  const split = await page.locator('.hz-split').boundingBox();
  expect(chart.x + chart.width).toBeLessThan(split.x);
  expect(chart.width).toBeGreaterThan(split.width * 1.8);
  await page.goto('/decision');
  await expect(page.locator('.top-pages')).toBeVisible();
  const nav = await page.locator('.app-top').boundingBox();
  await expect(page.locator('.decision-page')).toBeVisible();
  expect((await page.locator('.decision-page').boundingBox()).y).toBeGreaterThanOrEqual(nav.height);
});
