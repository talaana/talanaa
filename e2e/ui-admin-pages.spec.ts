import { expect, test, type Page } from '@playwright/test';

const origin = 'http://127.0.0.1:3017';
const screenshots = 'e2e-screenshots/talana-ui';

const electronicInvoice = {
  id: 1,
  electronic_invoice_id: 44,
  invoice_id: 9,
  invoice_number: 'INV-1001',
  contact_name: 'سارا احمدی',
  status: 'accepted',
  total_amount: 1000000,
  vat_amount: 90000,
  submission_id: 'sub-1',
  reference_number: 'ref-1',
  receipt_code: 'receipt-1',
  submitted_at: '2026-11-24T10:00:00Z',
  accepted_at: '2026-11-24T10:01:00Z',
};

async function seedAdmin(page: Page, isSuperadmin = false) {
  await page.context().addCookies([
    { name: 'talana_token', value: 'synthetic-admin-token', url: origin },
  ]);
  await page.route('**/api/admin/dashboard/permissions', route =>
    route.fulfill({
      json: {
        permissions: ['compliance.view'],
        is_superadmin: isSuperadmin,
        tenant: { id: 1, name: 'فروشگاه آزمایشی', type: 'store' },
      },
    }),
  );
  await page.route('**/api/admin/dashboard/stats', route =>
    route.fulfill({
      json: { total_users: 1, total_products: 0, total_transactions: 0, total_revenue: 0 },
    }),
  );
  await page.route('**/api/admin/contacts**', route =>
    route.fulfill({ json: { data: [] } }),
  );
  await page.route('**/api/admin/tenants**', route =>
    route.fulfill({ json: { data: [] } }),
  );
  await page.route('**/api/admin/roles**', route =>
    route.fulfill({ json: [] }),
  );
  await page.route('**/api/admin/permissions**', route =>
    route.fulfill({ json: {} }),
  );
  await page.route('**/api/admin/categories**', route =>
    route.fulfill({ json: [] }),
  );
  await page.route('**/api/admin/branches**', route =>
    route.fulfill({ json: [] }),
  );
  await page.route('**/api/admin/users**', route =>
    route.fulfill({ json: { data: [] } }),
  );
  await page.route('**/api/sellers**', route =>
    route.fulfill({
      json: [{
        id: 3,
        name: 'گالری زرین',
        slug: 'zarrin',
        rating: 4.8,
        city: 'تهران',
        logo: '',
        banner: '',
        description: 'طلا و جواهر',
        products_count: 12,
      }],
    }),
  );
  await page.route('**/api/admin/invoices**', route =>
    route.fulfill({ json: { data: [] } }),
  );
  await page.route('**/api/admin/bills**', route =>
    route.fulfill({
      json: { data: [], additional: { total_payable: 0, total_receivable: 0 } },
    }),
  );
  await page.route('**/api/admin/payment-accounts**', route =>
    route.fulfill({ json: [] }),
  );
  await page.route('**/api/admin/reports/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/balance-sheet')) {
      return route.fulfill({
        json: {
          assets: {
            gold_grams: 125.5,
            gold_value_toman: 999999999999999,
            silver_grams: 500,
            silver_value_toman: 45000000000,
            cash_toman: 999999999999999,
            total_assets_toman: 999999999999999,
          },
          rates: { gold_18k_per_gram: 7000000, silver_999_per_gram: 90000 },
          trading: {
            total_purchases_toman: 250000000000,
            total_sales_toman: 320000000000,
            total_profit_toman: 70000000000,
            total_transactions: 12,
          },
        },
      });
    }
    if (path.endsWith('/profit-loss')) {
      return route.fulfill({
        json: {
          period: { from: '', to: '' },
          summary: { total_income_toman: 320000000000, total_expense_toman: 250000000000, net_toman: 70000000000 },
          by_type: [{ type: 'sale', total_toman: 320000000000, transactions: 7 }],
        },
      });
    }
    if (path.endsWith('/inventory')) {
      return route.fulfill({
        json: { total_gold_grams: 125.5, total_silver_grams: 500, cash_toman: 999999999999999, by_form: [] },
      });
    }
    return route.fulfill({ json: { accounting_entries: [] } });
  });
  await page.route('**/api/admin/invoice-templates**', route =>
    route.fulfill({ json: [] }),
  );
  await page.route('**/api/admin/ai-settings**', route =>
    route.fulfill({ json: { settings: [], data: [] } }),
  );
  await page.route('**/api/admin/ai-settings/own**', route =>
    route.fulfill({
      json: { settings: { mode: 'chatgpt_oauth', enabled: true }, chatgpt_connected: false },
    }),
  );
  await page.route('**/api/admin/tax/electronic-invoices**', route =>
    route.fulfill({
      json: {
        data: {
          data: [electronicInvoice],
          total: 1,
          current_page: 1,
          last_page: 1,
        },
      },
    }),
  );
  await page.route('**/api/admin/compliance/**', route =>
    route.fulfill({ json: [] }),
  );
  await page.route('**/api/admin/compliance/contacts**', route =>
    route.fulfill({ json: { contacts: [] } }),
  );
  await page.route('**/api/admin/compliance/settings**', route =>
    route.fulfill({
      json: {
        settings: {
          identification_threshold: '10000000',
          cash_threshold: '20000000',
          velocity_daily_limit: '5',
          enforce_kyc_block: true,
        },
      },
    }),
  );
}

async function expectRootContained(page: Page) {
  const sizes = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth,
  }));
  expect(sizes.content).toBeLessThanOrEqual(sizes.viewport);
}

const smokePages = [
  { route: 'bills', heading: 'اسناد مالی' },
  { route: 'invoices', heading: 'فاکتورها' },
  { route: 'payment-accounts', heading: 'حساب‌های پرداخت' },
  { route: 'categories', heading: 'دسته‌بندی‌ها' },
  { route: 'branches', heading: 'شعب فروشگاه' },
  { route: 'roles', heading: 'رول‌ها و دسترسی‌ها' },
  { route: 'reports', heading: 'گزارشات مالی' },
  { route: 'invoice-templates', heading: 'قالب‌های فاکتور' },
  { route: 'tenant-ai-settings', heading: 'تنظیمات هوش مصنوعی' },
  { route: 'compliance', heading: 'انطباق و احراز هویت (AML/KYC)' },
];

for (const item of smokePages) {
  test(`${item.route} renders without page-level mobile overflow`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await seedAdmin(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/#/tenant/${item.route}`);
    await expect(page.getByRole('heading', { name: item.heading, exact: true })).toBeVisible();
    await expectRootContained(page);
    expect(errors).toEqual([]);
    await page.screenshot({ path: `${screenshots}/admin-${item.route}-mobile.png`, fullPage: true });
  });
}

test('superadmin pages render on desktop without page-level overflow', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await seedAdmin(page, true);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/#/superadmin/tenants');
  await expect(page.getByRole('heading', { name: 'مدیریت فروشگاه‌ها', exact: true })).toBeVisible();
  await expectRootContained(page);
  await page.screenshot({ path: `${screenshots}/admin-tenants-desktop.png`, fullPage: true });

  await page.goto('/#/superadmin/invoice-templates');
  await expect(page.getByRole('heading', { name: 'قالب‌های سیستمی فاکتور', exact: true })).toBeVisible();
  await expectRootContained(page);
  await page.screenshot({ path: `${screenshots}/admin-invoice-templates-desktop.png`, fullPage: true });

  await page.goto('/#/superadmin/ai-settings');
  await expect(page.getByRole('heading', { name: 'تنظیمات هوش مصنوعی', exact: true })).toBeVisible();
  await expectRootContained(page);
  await page.screenshot({ path: `${screenshots}/admin-ai-settings-desktop.png`, fullPage: true });
  expect(errors).toEqual([]);
});

test('seller directory renders active marketplace sellers', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await seedAdmin(page, true);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/superadmin/sellers');
  await expect(page.getByRole('heading', { name: 'فروشندگان بازارچه', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'گالری زرین', exact: true })).toBeVisible();
  await expect(page.getByText('تهران', { exact: true })).toBeVisible();
  await expect(page.getByText('۱۲ محصول', { exact: true })).toBeVisible();
  await page.getByRole('searchbox', { name: 'جستجوی فروشنده' }).fill('زرین');
  await expect(page.getByRole('heading', { name: 'گالری زرین', exact: true })).toBeVisible();
  await page.getByRole('searchbox', { name: 'جستجوی فروشنده' }).fill('ناموجود');
  await expect(page.getByText('فروشندگی پیدا نشد', { exact: true })).toBeVisible();
  await expectRootContained(page);
  await page.screenshot({ path: `${screenshots}/admin-sellers-mobile.png`, fullPage: true });
  expect(errors).toEqual([]);
});

test('wallet displays an actual large cash value without clipping it', async ({ page }) => {
  await seedAdmin(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/api/admin/users**', route =>
    route.fulfill({ json: { data: [{ id: 7, name: 'سارا احمدی', phone: '09120000000' }] } }),
  );
  await page.route('**/api/admin/wallet/7**', route =>
    route.fulfill({
      json: {
        user: { id: 7, name: 'سارا احمدی', phone: '09120000000' },
        gold_grams: 12.5,
        silver_grams: 100,
        cash_toman: 999999999999999,
      },
    }),
  );

  await page.goto('/#/tenant/wallet');
  await page.getByRole('button', { name: /سارا احمدی/ }).click();
  const cashValue = page.getByText('نقدی', { exact: true }).locator('..').locator('[data-numeric="true"]');
  await expect(cashValue).toBeVisible();
  await expect(cashValue).toContainText('۹۹۹,۹۹۹,۹۹۹,۹۹۹,۹۹۹');
  await expect.poll(() => cashValue.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  await expect(cashValue).toHaveCSS('text-overflow', 'clip');
  await expectRootContained(page);
  await page.screenshot({ path: `${screenshots}/admin-wallet-large-value-mobile.png`, fullPage: true });
});

test('electronic invoices render real rows without duplicate-key errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await seedAdmin(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/tenant/tax-dashboard');
  await page.getByRole('tab', { name: 'فاکتورهای الکترونیکی' }).click();
  await expect(page.getByRole('cell', { name: 'INV-۱۰۰۱', exact: true })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'سارا احمدی', exact: true })).toBeVisible();
  await expectRootContained(page);
  await page.screenshot({ path: `${screenshots}/admin-tax-electronic-mobile.png`, fullPage: true });
  expect(errors).toEqual([]);
});
