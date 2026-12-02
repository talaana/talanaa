import { expect, test, type Page } from '@playwright/test';

const networkError = 'ارتباط با سرور برقرار نشد. اتصال اینترنت خود را بررسی کنید و دوباره تلاش کنید.';

async function seedAdmin(page: Page, permissions: string[] = []) {
  await page.context().addCookies([
    { name: 'talana_token', value: 'synthetic-admin-token', url: 'http://127.0.0.1:3017' },
  ]);
  await page.route('**/api/admin/dashboard/permissions', route =>
    route.fulfill({
      json: {
        permissions,
        is_superadmin: false,
        tenant: { id: 1, name: 'فروشگاه آزمایشی', type: 'marketplace' },
      },
    }),
  );
}

test('dashboard stats failure is localized and retry restores the metrics', async ({ page }) => {
  await seedAdmin(page);
  let attempts = 0;
  await page.route('**/api/admin/dashboard/stats', route => {
    attempts += 1;
    if (attempts === 1) return route.abort('failed');
    return route.fulfill({
      json: { total_users: 12, total_products: 4, total_transactions: 7, total_revenue: 250000000 },
    });
  });

  await page.goto('/#/tenant/dashboard');
  await expect(page.getByRole('alert')).toContainText(networkError);
  await page.getByRole('button', { name: 'تلاش دوباره' }).click();

  await expect(page.getByRole('heading', { name: 'داشبورد مدیریت' })).toBeVisible();
  await expect(page.getByText('کل کاربران')).toBeVisible();
  await expect(page.getByText('۱۲', { exact: true })).toBeVisible();
  expect(attempts).toBe(2);
});

test('product table sorts by keyboard and creates with no tax override', async ({ page }) => {
  await seedAdmin(page, ['admin.products']);
  const product = {
    id: 1,
    title: 'انگشتر طلا',
    category_id: 1,
    seller_id: null,
    weight: 2.5,
    wage_percentage: 8,
    tax_percentage: null,
    effective_tax_percentage: 10,
    metal: 'gold',
    is_active: true,
    calculated_price: { final_price: 1000000 },
    description: null,
    category: { id: 1, name: 'انگشتر' },
  };
  await page.route('**/api/admin/categories**', route =>
    route.fulfill({ json: [{ id: 1, name: 'انگشتر' }] }),
  );
  await page.route('**/api/admin/products**', async route => {
    if (route.request().method() === 'GET') return route.fulfill({ json: { data: [product] } });
    return route.fulfill({ json: { ...product, id: 2 } });
  });

  await page.goto('/#/tenant/products');
  await expect(page.getByRole('table', { name: 'فهرست محصولات فروشگاه' })).toBeVisible();

  const sortButton = page.getByRole('button', { name: 'نام', exact: true });
  const descendingRequest = page.waitForRequest(request =>
    request.url().includes('/api/admin/products') && request.url().includes('direction=desc'),
  );
  await sortButton.focus();
  await page.keyboard.press('Enter');
  await descendingRequest;
  await expect(page.getByRole('columnheader', { name: 'نام', exact: true })).toHaveAttribute('aria-sort', 'descending');

  await page.getByRole('button', { name: 'محصول جدید', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'محصول جدید' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('textbox', { name: 'نام محصول' }).fill('انگشتر تازه');
  await dialog.getByRole('spinbutton', { name: 'وزن (گرم)' }).fill('3.25');
  await expect(dialog.getByRole('spinbutton', { name: 'مالیات (%)' })).toHaveValue('');

  const createRequest = page.waitForRequest(request =>
    request.url().includes('/api/admin/products') && request.method() === 'POST',
  );
  await dialog.getByRole('button', { name: 'ایجاد', exact: true }).click();
  expect((await createRequest).postDataJSON().tax_percentage).toBeNull();
  await expect(dialog).toBeHidden();
});

test('orders failure offers retry and recovers into an accessible table', async ({ page }) => {
  await seedAdmin(page, ['admin.orders']);
  let attempts = 0;
  await page.route('**/api/admin/orders**', route => {
    attempts += 1;
    if (attempts === 1) return route.abort('failed');
    return route.fulfill({
      json: {
        data: [{
          id: 3,
          type: 'sale',
          title: 'فروش انگشتر',
          date: '2026-11-24T10:00:00Z',
          status: 'completed',
          amount_toman: 1000000,
          weight_grams: 2,
          invoice_id: 9,
          user: { id: 2, name: 'سارا احمدی', phone: '09120000000' },
        }],
      },
    });
  });

  await page.goto('/#/tenant/orders');
  await expect(page.getByRole('alert')).toContainText(networkError);
  await page.getByRole('button', { name: 'تلاش دوباره' }).click();

  await expect(page.getByRole('table', { name: 'فهرست سفارشات مشتریان' })).toBeVisible();
  await expect(page.getByText('فروش انگشتر')).toBeVisible();
  await expect(page.getByText('تکمیل شده')).toBeVisible();
  expect(attempts).toBe(2);
});

test('user editing keeps bound fields and role state accessible', async ({ page }) => {
  await seedAdmin(page, ['admin.users', 'admin.roles']);
  let currentName = 'سارا احمدی';
  const user = {
    id: 2,
    name: currentName,
    phone: '09120000000',
    tenant_id: 1,
    tenant: { id: 1, name: 'فروشگاه آزمایشی' },
    roles: [{ id: 1, name: 'مدیر فروشگاه' }],
  };
  await page.route('**/api/admin/users**', async route => {
    if (route.request().method() === 'GET') return route.fulfill({ json: { data: [{ ...user, name: currentName }] } });
    currentName = route.request().postDataJSON().name;
    return route.fulfill({ json: { ...user, name: currentName } });
  });
  await page.route('**/api/admin/roles', route =>
    route.fulfill({ json: [{ id: 1, name: 'مدیر فروشگاه' }] }),
  );

  await page.goto('/#/tenant/users');
  await page.getByRole('button', { name: 'ویرایش کاربر سارا احمدی' }).click();
  const nameField = page.getByRole('textbox', { name: 'نام کاربر' });
  await expect(nameField).toHaveValue('سارا احمدی');
  await expect(page.getByRole('button', { name: 'مدیر فروشگاه' })).toHaveAttribute('aria-pressed', 'true');
  await nameField.fill('سارا رضایی');
  await page.getByRole('button', { name: 'ذخیره تغییرات' }).click();

  await expect(page.getByRole('button', { name: 'ویرایش کاربر سارا رضایی' })).toBeVisible();
});
