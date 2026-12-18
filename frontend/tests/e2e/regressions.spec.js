import { test, expect } from '@playwright/test';

test('a previously opened decision does not take over the Coach or hide tablet drawers', async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem('fintwinai:active-decision', 'demo');
    localStorage.setItem('fintwin:hide_left', 'false');
    localStorage.setItem('fintwin:hide_right', 'false');
  });
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto('/chat');
  await expect(page.locator('.chat-history-sidebar')).toHaveCount(0);
  await expect(page.locator('.try-question-action-card')).toHaveCount(3);
  await expect(page.locator('.chat-charts-sidebar')).toHaveCount(0);
  await page.locator('.try-question-action-card').first().click();
  await expect(page.locator('.ask-fintwin-textarea')).toBeFocused();
  await expect(page.locator('.chat-message-bubble')).toHaveCount(0);
  await page.getByRole('button', { name: 'Toggle conversations' }).click();
  await page.getByRole('button', { name: 'Close conversations' }).click();
  await page.locator('.telemetry-toggle-btn').click();
  await page.getByRole('button', { name: 'Close telemetry' }).click();
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.locator('.chat-history-sidebar')).toHaveCount(0);
  await page.keyboard.press('Control+b');
  await expect(page.locator('.chat-history-sidebar')).toBeVisible();
});

test('a duplicate month cannot silently replace a record', async ({ page }) => {
  await page.goto('/login');
  await page.locator('.account-example button').click();
  await expect(page.locator('.hz-metrics')).toBeVisible();
  await page.goto('/records');
  await page.locator('.add-record-btn').click();
  await page.locator('#month-picker').fill('2024-06');
  await expect(page.locator('[form="record-form"]')).toBeDisabled();
  await expect(page.locator('#record-form [role="alert"]')).toBeVisible();
  await page.locator('#month-picker').fill('2024-07');
  await expect(page.locator('[form="record-form"]')).toBeEnabled();
});

test('a direct policy link scrolls to and focuses its section', async ({ page }) => {
  await page.goto('/privacy#topic-4');
  await expect(page.locator('#topic-4')).toBeFocused();
  await expect(page.locator('#topic-4 h2')).toBeInViewport();
});

test('short landscape screens keep the Coach conversation and send button in view', async ({ page }) => {
  await page.route('**/health', route => route.fulfill({ json: { status: 'offline' } }));
  await page.goto('/chat');
  for (const [width, height] of [[568, 320], [844, 390], [1024, 480], [320, 568]]) {
    await page.setViewportSize({ width, height });
    await expect(page.locator('.chat-messages-stream')).toBeInViewport();
    await expect(page.locator('.ask-twin-action-btn[type=submit]')).toBeInViewport({ ratio: 0.99 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
});
