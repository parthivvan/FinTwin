import { test, expect } from '@playwright/test';

test.use({ reducedMotion: 'reduce' });

test('guest comparison follows the URL without starting a session', async ({ page }) => {
  await page.goto('/');
  const help = page.locator('.hz-copy').getByRole('button', { name: 'How it works' });
  await help.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toContainText('Demo household');
  await page.keyboard.press('Escape');
  await expect(help).toBeFocused();
  await page.getByRole('button', { name: 'Try a scenario', exact: true }).click();
  await expect(page.locator('#hz-comparison')).toBeFocused();
  await page.getByRole('button', { name: 'I buy a home' }).click();
  await expect(page.getByLabel('Scenario', { exact: true })).toHaveValue('home');
  await page.getByRole('button', { name: '24 months' }).click();
  await expect(page.locator('.hz-impact')).toContainText('over 24 months');
  const total = await page.locator('.hz-impact b').textContent();
  await page.getByRole('link', { name: 'Open dashboard' }).click();
  await expect(page).toHaveURL(/dashboard\?scenario=home&horizon=24/);
  await page.reload();
  await expect(page.getByLabel('Scenario', { exact: true })).toHaveValue('home');
  await expect(page.locator('.hz-impact b')).toHaveText(total);
  await page.getByRole('link', { name: 'All scenarios' }).click();
  await expect(page.locator('.hz-impact b')).toHaveText(total);
  await page.getByRole('button', { name: '36 months' }).click();
  await expect(page.locator('.hz-impact')).toContainText('over 36 months');
  await page.goBack();
  await expect(page.getByRole('button', { name: '24 months' })).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => localStorage.getItem('fintwinai:token'))).toBeNull();
});

test('historical statements leave the forecast intact', async ({ page }) => {
  await page.goto('/dashboard?scenario=vehicle&horizon=12');
  const amounts = page.locator('.hz-metrics strong');
  await expect(amounts).toHaveText(['₹1,15,000', '₹70,000', '₹45,000']);
  await expect(page.locator('.hz-ring strong')).toHaveText('39.1%');
  await page.getByLabel('Statement month').selectOption('2024-05');
  await expect(amounts).toHaveText(['₹1,10,000', '₹66,500', '₹43,500']);
  await expect(page.locator('.hz-parts b')).toHaveText(['₹43,500', '₹33,000', '₹28,000', '₹5,500']);
  await expect(page.locator('.hz-legend strong')).toHaveText(['₹4,81,822', '₹4,07,795']);
  await expect(page.locator('.hz-impact b')).toHaveText('₹74,027 less saved');
  await expect(page.getByRole('status')).toContainText('June 2024');
});

test('all nine shortcut values agree with summaries and monthly rows', async ({ page }) => {
  await page.goto('/dashboard');
  test.setTimeout(90000);
  for (const horizon of [6, 12, 24]) {
    await page.getByRole('button', { name: horizon + ' months' }).click();
    await expect(page.locator('.hz-impact')).toContainText('over ' + horizon + ' months');
    for (const shortcut of await page.locator('.hz-shortcuts button').all()) {
      await shortcut.click();
      await expect(shortcut).toHaveAttribute('aria-pressed', 'true');
      const [a, b] = await page.locator('.hz-legend strong').allTextContents();
      const delta = (await page.locator('.hz-impact b').textContent()).split(' ')[0];
      await expect(shortcut).toContainText(delta + ' less in ' + horizon + ' months');
      await page.getByRole('button', { name: 'Monthly data' }).click();
      const table = page.getByRole('region', { name: 'Monthly comparison' });
      expect(await table.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
      await expect(page.locator('tbody tr')).toHaveCount(horizon + 1);
      await expect(page.locator('tbody tr').first().locator('td')).toHaveText(['₹0', '₹0', '₹0']);
      await expect(page.locator('tbody tr').last().locator('td')).toHaveText([a, b, '-' + delta]);
      await page.getByRole('button', { name: 'Close', exact: true }).click();
    }
  }
});

for (const empty of [true, false]) {
  test('preserves a signed-in ' + (empty ? 'empty account' : 'zero-income record'), async ({ page }) => {
    const months = empty
      ? []
      : [
          {
            month: '2026-01',
            activeIncome: 0,
            passiveIncome: 0,
            moneySpent: 500,
            emiMonthly: 0,
            miscellaneousCharges: 0,
          },
        ];
    await page.route('**/health', (r) => r.abort());
    await page.route('**/conversations**', (r) => r.abort());
    await page.addInitScript((records) => {
      const email = 'sample@example.test';
      localStorage.setItem('fintwinai:user', JSON.stringify({ name: 'Sample', email }));
      localStorage.setItem('fintwinai:owner', email);
      localStorage.setItem('fintwinai:token', 'test-session');
      localStorage.setItem('fintwinai:' + email + ':fintwinai:months', JSON.stringify(records));
    }, months);
    await page.goto('/');
    await page.getByRole('link', { name: 'Open dashboard' }).click();
    // Both routes offer a demo. Wait for the lazy dashboard route before interacting.
    await expect(page.getByRole('heading', { name: 'Your cash flow' })).toBeVisible();
    if (empty) {
      await expect(page.getByRole('link', { name: 'Add records' })).toBeVisible();
      await page.getByRole('button', { name: 'Preview demo' }).click();
      await expect(page.locator('.hz-heading')).toContainText('Demo household');
    } else {
      await expect(page.locator('.hz-metrics strong')).toHaveText(['₹0', '₹500', '-₹500']);
      await expect(page.locator('.hz-ring')).toContainText('Unavailable');
      await expect(page.locator('.hz-parts')).toContainText('Spending exceeded income by ₹500');
      await expect(page.locator('.hz-impact')).toContainText('less saved');
      await page.goto('/scenarios?scenario=baseline&horizon=6');
      await expect(page.locator('.hz-impact')).toContainText('No change');
    }
    expect(
      await page.evaluate(() => [
        localStorage.getItem('fintwinai:token'),
        JSON.parse(localStorage.getItem('fintwinai:sample@example.test:fintwinai:months')),
      ]),
    ).toEqual(['test-session', months]);
  });
}
