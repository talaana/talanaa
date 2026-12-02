import { expect, test, type Page } from '@playwright/test';
import { clearCookie, writeCookie } from '../src/lib/cookiePolicy';

const networkError = 'ارتباط با سرور برقرار نشد. اتصال اینترنت خود را بررسی کنید و دوباره تلاش کنید.';

async function seedAdmin(page: Page) {
  await page.context().addCookies([
    { name: 'talana_token', value: 'synthetic-admin-token', url: 'http://127.0.0.1:3017' },
  ]);
}

async function mockAdminSuccess(page: Page) {
  await page.route('**/api/admin/dashboard/permissions', route =>
    route.fulfill({
      json: { permissions: [], is_superadmin: false, tenant: null },
    }),
  );
  await page.route('**/api/admin/dashboard/stats', route =>
    route.fulfill({
      json: { total_users: 0, total_products: 0, total_transactions: 0, total_revenue: 0 },
    }),
  );
}

test('auth cookie writes add Secure only on HTTPS', () => {
  const writes: string[] = [];
  const target = {
    get cookie() { return ''; },
    set cookie(value: string) { writes.push(value); },
  };

  writeCookie(target, 'talana_token', 'a b', 30, 'https:');
  expect(writes[0]).toMatch(/^talana_token=a%20b; expires=.+; path=\/; SameSite=Lax; Secure$/);

  clearCookie(target, 'talana_token', 'https:');
  expect(writes[1]).toBe('talana_token=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; SameSite=Lax; Secure');

  writes.length = 0;
  writeCookie(target, 'talana_token', 'local', 30, 'http:');
  expect(writes[0]).toMatch(/^talana_token=local; expires=.+; path=\/; SameSite=Lax$/);
  expect(writes[0]).not.toContain('Secure');
});

test('login exposes bound field names without publishing demo credentials', async ({ page }) => {
  await page.goto('/#/login');

  await expect(page.getByRole('textbox', { name: 'شماره موبایل' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'رمز عبور', exact: true })).toHaveAttribute('type', 'password');
  await expect(page.getByText(/demo:/i)).toHaveCount(0);
  await expect(page.getByText(/کد تست:/)).toHaveCount(0);

  await page.getByRole('button', { name: 'کد یکبار مصرف' }).click();
  await page.route('**/api/auth/otp/request', route =>
    route.fulfill({ json: { sent: true } }),
  );
  await page.getByRole('textbox', { name: 'شماره موبایل' }).fill('09123456789');
  await page.getByRole('button', { name: 'دریافت کد تأیید' }).click();

  await expect(page.getByRole('textbox', { name: 'کد تأیید ۶ رقمی' })).toBeVisible();
  await expect(page.getByText(/کد تست:/)).toHaveCount(0);
});

test('Persian typography loads locally when Google Fonts is unavailable', async ({ page }) => {
  const externalFontRequests: string[] = [];
  await page.route(/https:\/\/fonts\.(googleapis|gstatic)\.com\//, route => {
    externalFontRequests.push(route.request().url());
    return route.abort('failed');
  });

  await page.goto('/#/login');
  await expect(page.getByRole('heading', { name: 'ورود به طلانا', level: 2 })).toBeVisible();

  const localFontLoaded = await page.evaluate(async () => {
    await document.fonts.ready;
    return Array.from(document.fonts).some(face =>
      face.family.includes('Vazirmatn') && face.status === 'loaded',
    );
  });

  expect(localFontLoaded).toBe(true);
  expect(externalFontRequests).toEqual([]);
});

test('login replaces a browser network failure with an actionable Persian alert', async ({ page }) => {
  await page.route('**/api/auth/login', route => route.abort('failed'));
  await page.goto('/#/login');

  await page.locator('input[placeholder="۰۹۱۲۳۴۵۶۷۸۹"]').fill('09123456789');
  await page.getByRole('textbox', { name: 'رمز عبور', exact: true }).fill('incorrect-password');
  await page.getByRole('button', { name: 'ورود به طلانا' }).click();

  await expect(page.getByRole('alert')).toContainText(networkError);
  await expect(page.getByRole('alert')).not.toContainText('Failed to fetch');
});

test('admin failure state offers retry and recovers into the dashboard', async ({ page }) => {
  await seedAdmin(page);
  await mockAdminSuccess(page);
  let permissionAttempts = 0;
  await page.route('**/api/admin/dashboard/permissions', route => {
    permissionAttempts += 1;
    if (permissionAttempts === 1) return route.abort('failed');
    return route.fulfill({ json: { permissions: [], is_superadmin: false, tenant: null } });
  });

  await page.goto('/#/admin/dashboard');

  await expect(page.getByRole('alert')).toContainText(networkError);
  await page.getByRole('button', { name: 'تلاش دوباره' }).click();
  await expect(page.getByRole('heading', { name: 'داشبورد مدیریت' })).toBeVisible();
  expect(permissionAttempts).toBe(2);
});

test('mobile admin menu is a named dialog and restores focus after Escape', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seedAdmin(page);
  await mockAdminSuccess(page);
  await page.goto('/#/admin/dashboard');
  await expect(page.getByRole('heading', { name: 'داشبورد مدیریت' })).toBeVisible();

  const opener = page.getByRole('button', { name: 'باز کردن منو' });
  await opener.click();
  const dialog = page.getByRole('dialog', { name: 'منو مدیریت' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: /^داشبورد/ })).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
});
