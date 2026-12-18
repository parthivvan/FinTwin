import { test, expect } from '@playwright/test';

test.describe('FinTwinAI Landing Page', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  test('loads landing page with hero section', async ({ page }) => {
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.getByText('Explore with example numbers')).toBeVisible();
  });

  test('has working navigation to auth page', async ({ page }) => {

    await page.click('button:has-text("Sign In"):visible');
    await expect(page).toHaveURL(/.*login/);
  });

  test('has working navigation to demo', async ({ page }) => {
    await page.click('button:has-text("Explore demo")');
    await expect(page).toHaveURL(/.*dashboard/);
  });
});

test.describe('Authentication Flow', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
  });

  test('shows login form', async ({ page }) => {
    await expect(page.locator('input[type="email"]')).toBeVisible();
    await expect(page.locator('input[type="password"]')).toBeVisible();
    await expect(page.locator('button[type=submit]:has-text("Sign in")')).toBeVisible();
  });

  test('shows register form when toggled', async ({ page }) => {
    await page.click('button:has-text("Create Account")');
    await expect(page.locator('#auth-name')).toBeVisible();
    await expect(page.locator('button[type=submit]:has-text("Create account")')).toBeVisible();
  });
});

test.describe('Dashboard Page', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.click('button:has-text("Explore six months")');
    await expect(page).toHaveURL(/.*dashboard/);
  });

  test('loads dashboard with summary cards', async ({ page }) => {
    await expect(page.getByRole('heading', { name: 'Your cash flow', exact: true })).toBeVisible();
    await page.getByText('More forecast views').click();
    await expect(page.locator('text=Projected Expenses').first()).toBeVisible();
    await expect(page.locator('text=Estimated income').first()).toBeVisible();
    await expect(page.getByRole('button', { name: /Projected Savings/ })).toBeVisible();
    await expect(page.locator('text=Cumulative cash flow').first()).toBeVisible();
  });

  test('can switch forecast views', async ({ page }) => {
    await page.getByText('More forecast views').click();
    await page.click('button:has-text("Estimated income")');
    await expect(page.locator('button:has-text("Estimated income")')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });
});

test.describe('Chat Page', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/chat');
  });

  test('shows chat interface', async ({ page }) => {
    await expect(page.locator('text=FinTwin').first()).toBeVisible();
    await expect(page.locator('[placeholder*="expenses"]')).toBeVisible();
  });

  test('can send a question', async ({ page }) => {
    await page.fill('[placeholder*="expenses"]', 'What are my projected expenses?');
    await page.click('button:has-text("Ask Twin")');
    await expect(page.locator('text=What are my projected expenses?').first()).toBeVisible();
  });
});
