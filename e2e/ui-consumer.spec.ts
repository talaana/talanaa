import { expect, test, type Page } from '@playwright/test';
import { noHorizontalOverflow, shot, appTab } from './live/support/helpers';

const networkError = 'ارتباط با سرور برقرار نشد. اتصال اینترنت خود را بررسی کنید و دوباره تلاش کنید.';

const product = {
  id: 1,
  title: 'انگشتر طلای آب‌شده',
  category: { slug: 'rings', name: 'انگشتر' },
  seller: { name: 'گالری طلا', rating: '4.8', city: 'تهران' },
  weight: '2.5',
  wage_percentage: 8,
  tax_percentage: null,
  effective_tax_percentage: 10,
  metal: 'gold',
  is_active: true,
  is_featured: true,
  is_second_hand: false,
  image: '/assets/images.jpg',
  description: 'انگشتر دست‌ساز طلای ۱۸ عیار',
};

const silverProduct = {
  ...product,
  id: 2,
  title: 'انگشتر سیلور',
  metal: 'silver',
};

const customProduct = {
  ...product,
  id: 3,
  title: 'طراحی سفارشی پلاک طلا',
  is_custom: true,
};

async function seedConsumer(page: Page) {
  await page.context().addCookies([
    { name: 'talana_token', value: 'synthetic-consumer-token', url: 'http://127.0.0.1:3017' },
    { name: 'talana_token_talana', value: 'synthetic-consumer-token', url: 'http://127.0.0.1:3017' },
  ]);
  await page.route('**/api/tenants/resolve**', route =>
    route.fulfill({
      json: {
        found: true,
        tenant: {
          id: 1,
          slug: 'talana',
          name: 'طلانا',
          type: 'marketplace',
          logo: null,
          brand_color: null,
          silver_tab_color: null,
          domain: null,
        },
      },
    }),
  );
  await page.route('**/api/auth/profile', route =>
    route.fulfill({
      json: {
        user: {
          id: 2,
          name: 'سارا احمدی',
          phone: '09123456789',
          wallet: { gold_grams: 12.5, silver_grams: 4, cash_toman: 500000000 },
        },
      },
    }),
  );
  await page.route('**/api/auth/permissions', route =>
    route.fulfill({ json: { permissions: [], is_superadmin: false, roles: [] } }),
  );
  await page.route('**/api/prices/current', route =>
    route.fulfill({ json: { gold_18k: 8650000, silver_999: 125000 } }),
  );
  await page.route('**/api/categories', route =>
    route.fulfill({ json: [{ id: 1, slug: 'rings', name: 'انگشتر', icon: 'ring' }] }),
  );
  await page.route('**/api/sellers', route => route.fulfill({ json: [] }));
  await page.route('**/api/transactions**', async route => {
    if (route.request().method() === 'GET') return route.fulfill({ json: { data: [] } });
    return route.fulfill({
      json: {
        data: { id: 9 },
        wallet: { gold_grams: 10, silver_grams: 4, cash_toman: 470000000 },
      },
    });
  });
}

test.describe('Consumer marketplace UI', () => {
  test('home controls, keyboard product opening, and purchase payload work end to end', async ({ page }, info) => {
    await seedConsumer(page);
    await page.route('**/api/products**', route => route.fulfill({ json: { data: [product] } }));
    await page.goto('/?tenant=talana');

    await expect(page.locator('#home-dashboard')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'موجودی حساب' })).toBeAttached();
    const balances = page.getByRole('button', { name: 'مخفی کردن مبالغ' });
    await balances.click();
    await expect(page.getByRole('button', { name: 'نمایش مبالغ' })).toHaveAttribute('aria-pressed', 'false');
    await shot(page, info, 'talana-ui', 'consumer-home-desktop');

    await page.getByRole('navigation', { name: 'ناوبری اصلی' }).getByRole('button', { name: 'ویترین', exact: true }).click();
    const productButton = page.getByRole('button', { name: /^انگشتر طلای آب‌شده،/ });
    await expect(productButton).toBeVisible();
    await page.locator('#products-grid h4').first().click();
    await expect(page.getByRole('heading', { name: 'انگشتر طلای آب‌شده', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'بازگشت به ویترین' }).click();
    await productButton.focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(productButton).toBeFocused();
    await expect.poll(() => productButton.evaluate(element => getComputedStyle(element).boxShadow)).toContain('inset');
    await shot(page, info, 'talana-ui', 'consumer-product-keyboard-focus');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'انگشتر طلای آب‌شده', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'فرمول رسمی صنف طلا و جواهر' })).toBeVisible();

    const purchaseRequest = page.waitForRequest(request =>
      request.url().includes('/api/transactions') && request.method() === 'POST',
    );
    await page.getByRole('button', { name: /^پرداخت آنلاین نقدی فاکتور/ }).click();
    const payload = (await purchaseRequest).postDataJSON();
    expect(payload.type).toBe('buy_product');
    expect(payload.title).toBe('خرید انگشتر طلای آب‌شده');
    expect(payload.weight_grams).toBe(2.5);
    expect(payload.metal).toBe('gold');
    expect(payload.product_id).toBe(1);
    expect(payload.amount_toman).toBeGreaterThan(0);
    await expect(page.getByRole('dialog', { name: 'عملیات موفقیت‌آمیز بود' })).toBeVisible();
    await shot(page, info, 'talana-ui', 'consumer-purchase-success-desktop');
  });

  test('failed purchase keeps the invoice open and retry succeeds after server confirmation', async ({ page }) => {
    await seedConsumer(page);
    let attempts = 0;
    const idempotencyKeys: string[] = [];
    const nativeDialogs: string[] = [];
    page.on('dialog', async dialog => {
      nativeDialogs.push(dialog.message());
      await dialog.dismiss();
    });
    await page.route('**/api/products**', route => route.fulfill({ json: { data: [product] } }));
    await page.route('**/api/transactions**', async route => {
      if (route.request().method() === 'GET') return route.fulfill({ json: { data: [] } });
      attempts += 1;
      idempotencyKeys.push(route.request().headers()['idempotency-key']);
      if (attempts === 1) {
        return route.fulfill({ status: 409, json: { message: 'تراکنش روی سرور ثبت نشد.' } });
      }
      return route.fulfill({
        json: { data: { id: 9 }, wallet: { gold_grams: 10, silver_grams: 4, cash_toman: 470000000 } },
      });
    });
    await page.goto('/?tenant=talana');
    await page.getByRole('navigation', { name: 'ناوبری اصلی' }).getByRole('button', { name: 'ویترین', exact: true }).click();
    await page.getByRole('button', { name: /^انگشتر طلای آب‌شده،/ }).click();

    await page.getByRole('button', { name: /^پرداخت آنلاین نقدی فاکتور/ }).click();
    await expect(page.getByRole('alert')).toContainText('تراکنش روی سرور ثبت نشد.');
    await expect(page.getByRole('heading', { name: 'جزئیات و ساخت فاکتور رسمی' })).toBeVisible();
    await expect(page.getByRole('dialog', { name: 'عملیات موفقیت‌آمیز بود' })).toHaveCount(0);
    expect(nativeDialogs).toEqual([]);

    await page.getByRole('button', { name: /^پرداخت آنلاین نقدی فاکتور/ }).click();
    await expect(page.getByRole('dialog', { name: 'عملیات موفقیت‌آمیز بود' })).toBeVisible();
    expect(attempts).toBe(2);
    expect(idempotencyKeys[0]).toMatch(/^[A-Za-z0-9._~-]{8,128}$/);
    expect(idempotencyKeys[1]).toBe(idempotencyKeys[0]);
    expect(nativeDialogs).toEqual([]);
  });

  test('silver product identity and price stay fixed when the global metal changes', async ({ page }) => {
    await seedConsumer(page);
    await page.route('**/api/products**', route => {
      const metal = new URL(route.request().url()).searchParams.get('metal');
      return route.fulfill({ json: { data: [metal === 'silver' ? silverProduct : product] } });
    });
    await page.goto('/?tenant=talana');
    await page.getByRole('navigation', { name: 'ناوبری اصلی' }).getByRole('button', { name: 'ویترین', exact: true }).click();
    await page.getByRole('button', { name: 'نقره', exact: true }).filter({ visible: true }).first().click();
    await page.getByRole('button', { name: /^انگشتر سیلور،/ }).click();

    const invoice = page.locator('#product-detail-page');
    const invoiceAmount = (await invoice.locator('[data-numeric="true"]').last().innerText()).replace('تومان', '').trim();
    await expect(invoice.getByText('نقره ۹۹۹', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'طلا', exact: true }).filter({ visible: true }).first().click();
    await expect(page.getByRole('heading', { name: 'انگشتر سیلور', exact: true })).toBeVisible();
    await expect(invoice.getByText('نقره ۹۹۹', { exact: true })).toBeVisible();
    await expect(invoice.locator('[data-numeric="true"]').last()).toContainText(invoiceAmount);

    const purchaseRequest = page.waitForRequest(request =>
      request.url().includes('/api/transactions') && request.method() === 'POST',
    );
    await page.getByRole('button', { name: /^پرداخت آنلاین نقدی فاکتور/ }).click();
    const payload = (await purchaseRequest).postDataJSON();
    expect(payload.metal).toBe('silver');
    expect(payload.product_id).toBe(2);
    await expect(page.getByRole('dialog', { name: 'عملیات موفقیت‌آمیز بود' })).toBeVisible();
  });

  test('custom order rejects invalid weights without creating a paid transaction', async ({ page }) => {
    await seedConsumer(page);
    await page.route('**/api/products**', route => route.fulfill({ json: { data: [customProduct] } }));
    let designAttempts = 0;
    let paymentAttempts = 0;
    await page.route('**/api/custom-designs**', route => {
      designAttempts += 1;
      return route.fulfill({ json: { data: { id: 11 } } });
    });
    await page.route('**/api/transactions**', route => {
      if (route.request().method() === 'GET') return route.fulfill({ json: { data: [] } });
      paymentAttempts += 1;
      return route.fulfill({ json: { data: { id: 9 }, wallet: { gold_grams: 10, silver_grams: 4, cash_toman: 470000000 } } });
    });
    await page.goto('/?tenant=talana');
    await page.getByRole('navigation', { name: 'ناوبری اصلی' }).getByRole('button', { name: 'ویترین', exact: true }).click();
    await page.getByRole('button', { name: /سفارش پلاک با اسم دلخواه/ }).click();
    const dialog = page.getByRole('dialog', { name: /سفارش طراحی اختصاصی پلاک/ });
    await dialog.getByLabel('اسم دلخواه برای طراحی (فارسی یا انگلیسی):').fill('سارا');

    for (const weight of ['-1', '0', 'NaN', 'Infinity']) {
      await dialog.getByLabel('وزن طلای حدودی مد نظر (گرم):').fill(weight);
      await dialog.getByRole('button', { name: 'ثبت درخواست طراحی' }).click();
      await expect(dialog.getByRole('alert')).toContainText('وزن باید عددی بزرگ‌تر از صفر باشد.');
      await expect(dialog).toBeVisible();
    }
    expect(designAttempts).toBe(0);
    expect(paymentAttempts).toBe(0);
  });

  test('custom order stays open while pending and keeps one error context on failure', async ({ page }) => {
    await seedConsumer(page);
    await page.route('**/api/products**', route => route.fulfill({ json: { data: [customProduct] } }));
    let releaseFirstRequest: (() => void) | undefined;
    const firstRequestGate = new Promise<void>(resolve => { releaseFirstRequest = resolve; });
    let attempts = 0;
    let paymentAttempts = 0;
    const idempotencyKeys: string[] = [];
    const payloads: any[] = [];
    await page.route('**/api/transactions**', route => {
      if (route.request().method() === 'GET') return route.fulfill({ json: { data: [] } });
      paymentAttempts += 1;
      return route.fulfill({ json: { data: { id: 9 } } });
    });
    await page.route('**/api/custom-designs**', async route => {
      attempts += 1;
      payloads.push(route.request().postDataJSON());
      idempotencyKeys.push(route.request().headers()['idempotency-key']);
      if (attempts === 1) {
        await firstRequestGate;
        return route.fulfill({ status: 409, json: { message: 'ثبت سفارش اختصاصی انجام نشد.' } });
      }
      return route.fulfill({ json: { message: 'درخواست طراحی ثبت شد.', quotation: { id: 11, type: 'custom_design', status: 'draft' } } });
    });
    await page.goto('/?tenant=talana');
    await page.getByRole('navigation', { name: 'ناوبری اصلی' }).getByRole('button', { name: 'ویترین', exact: true }).click();
    await page.getByRole('button', { name: /سفارش پلاک با اسم دلخواه/ }).click();
    const dialog = page.getByRole('dialog', { name: /سفارش طراحی اختصاصی پلاک/ });
    await dialog.getByLabel('اسم دلخواه برای طراحی (فارسی یا انگلیسی):').fill('سارا');
    await dialog.getByLabel('توضیحات فونت یا طرح پیشنهادی (اختیاری):').fill('قاب گل');
    await dialog.getByRole('button', { name: 'ثبت درخواست طراحی' }).click();

    await expect(dialog.getByRole('button', { name: 'ثبت درخواست طراحی' })).toBeDisabled();
    await expect(dialog.getByRole('button', { name: 'بستن' })).toBeDisabled();
    await expect(page.getByRole('navigation', { name: 'ناوبری اصلی' }).getByRole('button', { name: 'خرید و فروش', exact: true })).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(1);
    releaseFirstRequest?.();

    await expect(dialog.getByRole('alert')).toContainText('ثبت سفارش اختصاصی انجام نشد.');
    await expect(page.getByRole('dialog')).toHaveCount(1);
    await expect(dialog.getByLabel('اسم دلخواه برای طراحی (فارسی یا انگلیسی):')).toHaveValue('سارا');
    await expect(dialog.getByLabel('توضیحات فونت یا طرح پیشنهادی (اختیاری):')).toHaveValue('قاب گل');

    await dialog.getByRole('button', { name: 'ثبت درخواست طراحی' }).click();
    await expect(page.getByRole('dialog', { name: 'عملیات موفقیت‌آمیز بود' })).toBeVisible();
    expect(attempts).toBe(2);
    expect(paymentAttempts).toBe(0);
    expect(payloads[0]).toMatchObject({ product_id: 3, metal: 'gold', design_name: 'سارا', weight_grams: 3.5, design_details: 'قاب گل' });
    expect(idempotencyKeys[0]).toMatch(/^[A-Za-z0-9._~-]{8,128}$/);
    expect(idempotencyKeys[1]).toBe(idempotencyKeys[0]);
  });

  test('custom order is unavailable without a matching catalog product', async ({ page }) => {
    await seedConsumer(page);
    await page.route('**/api/products**', route => {
      const metal = new URL(route.request().url()).searchParams.get('metal');
      return route.fulfill({ json: { data: metal === 'silver' ? [] : [customProduct] } });
    });
    await page.goto('/?tenant=talana');
    await page.getByRole('navigation', { name: 'ناوبری اصلی' }).getByRole('button', { name: 'ویترین', exact: true }).click();
    await page.getByRole('button', { name: 'نقره', exact: true }).filter({ visible: true }).first().click();
    await page.getByRole('button', { name: /سفارش پلاک با اسم دلخواه/ }).click();
    const dialog = page.getByRole('dialog', { name: /سفارش طراحی اختصاصی پلاک/ });
    await expect(dialog).toContainText('در حال حاضر طرح سفارشی نقره‌ای در دسترس نیست.');
    await expect(dialog.getByRole('button', { name: 'ثبت درخواست طراحی' })).toHaveCount(0);
  });

  test('zargar service creates a draft request and blocks navigation while pending', async ({ page }) => {
    await seedConsumer(page);
    await page.route('**/api/products**', route => route.fulfill({ json: { data: [customProduct] } }));
    let releaseFirstRequest: (() => void) | undefined;
    const firstRequestGate = new Promise<void>(resolve => { releaseFirstRequest = resolve; });
    let attempts = 0;
    let paymentAttempts = 0;
    const idempotencyKeys: string[] = [];
    const payloads: any[] = [];
    await page.route('**/api/transactions**', route => {
      if (route.request().method() === 'GET') return route.fulfill({ json: { data: [] } });
      paymentAttempts += 1;
      return route.fulfill({ json: { data: { id: 9 } } });
    });
    await page.route('**/api/custom-designs**', async route => {
      attempts += 1;
      payloads.push(route.request().postDataJSON());
      idempotencyKeys.push(route.request().headers()['idempotency-key']);
      if (attempts === 1) {
        await firstRequestGate;
        return route.fulfill({ status: 409, json: { message: 'ثبت درخواست طراحی انجام نشد.' } });
      }
      return route.fulfill({ json: { message: 'درخواست طراحی ثبت شد.', quotation: { id: 12, type: 'custom_design', status: 'draft' } } });
    });
    await page.goto('/?tenant=talana');
    await appTab(page, 'خدمات');
    await page.getByRole('button', { name: /^طرح زرگر/ }).click();
    await page.getByRole('button', { name: 'پلاک اسم', exact: true }).click();
    await page.getByLabel('وزن تقریبی (گرم)').fill('3.5');
    await page.getByRole('button', { name: 'ادامه', exact: true }).click();
    await page.getByLabel('طرح یا اسم مورد نظر').fill('مهسا');
    await page.getByRole('button', { name: 'نسخ', exact: true }).click();
    await page.getByRole('button', { name: 'ثبت درخواست طراحی', exact: true }).click();

    await expect(page.getByRole('button', { name: 'ثبت درخواست طراحی', exact: true })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'بازگشت', exact: true })).toBeDisabled();
    await expect(page.getByRole('navigation', { name: 'ناوبری اصلی' }).getByRole('button', { name: 'خرید و فروش', exact: true })).toBeDisabled();
    releaseFirstRequest?.();
    await expect(page.getByRole('alert')).toContainText('ثبت درخواست طراحی انجام نشد.');
    await expect(page.getByLabel('طرح یا اسم مورد نظر')).toHaveValue('مهسا');

    await page.getByRole('button', { name: 'ثبت درخواست طراحی', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'درخواست طراحی ثبت شد' })).toBeVisible();
    expect(attempts).toBe(2);
    expect(paymentAttempts).toBe(0);
    expect(payloads[0]).toMatchObject({ product_id: 3, metal: 'gold', design_name: 'مهسا', weight_grams: 3.5, design_font: 'naskh' });
    expect(idempotencyKeys[0]).toMatch(/^[A-Za-z0-9._~-]{8,128}$/);
    expect(idempotencyKeys[1]).toBe(idempotencyKeys[0]);
  });

  test('pending purchase blocks same-tick duplicates and navigation away from the invoice', async ({ page }) => {
    await seedConsumer(page);
    await page.route('**/api/products**', route => route.fulfill({ json: { data: [product] } }));
    let releaseRequest: (() => void) | undefined;
    const requestGate = new Promise<void>(resolve => { releaseRequest = resolve; });
    let attempts = 0;
    await page.route('**/api/transactions**', async route => {
      if (route.request().method() === 'GET') return route.fulfill({ json: { data: [] } });
      attempts += 1;
      await requestGate;
      return route.fulfill({ json: { data: { id: 12 }, wallet: { gold_grams: 10, silver_grams: 4, cash_toman: 470000000 } } });
    });
    await page.goto('/?tenant=talana');
    await page.getByRole('navigation', { name: 'ناوبری اصلی' }).getByRole('button', { name: 'ویترین', exact: true }).click();
    await page.getByRole('button', { name: /^انگشتر طلای آب‌شده،/ }).click();
    const payButton = page.getByRole('button', { name: /^پرداخت آنلاین نقدی فاکتور/ });
    await payButton.evaluate((button: HTMLButtonElement) => { button.click(); button.click(); });
    await expect.poll(() => attempts).toBe(1);
    await expect(payButton).toBeDisabled();

    const tradeNavigation = page.getByRole('navigation', { name: 'ناوبری اصلی' }).getByRole('button', { name: 'خرید و فروش', exact: true });
    await expect(tradeNavigation).toBeDisabled();
    await tradeNavigation.evaluate((button: HTMLButtonElement) => button.click());
    await expect(page.getByRole('heading', { name: 'جزئیات و ساخت فاکتور رسمی' })).toBeVisible();
    expect(attempts).toBe(1);
    releaseRequest?.();
    await expect(page.getByRole('dialog', { name: 'عملیات موفقیت‌آمیز بود' })).toBeVisible();
  });

  test('marketplace failure is localized and retry restores the product grid', async ({ page }) => {
    await seedConsumer(page);
    let attempts = 0;
    await page.route('**/api/products**', route => {
      attempts += 1;
      if (attempts === 1) return route.abort('failed');
      return route.fulfill({ json: { data: [product] } });
    });
    await page.goto('/?tenant=talana');
    await page.getByRole('navigation', { name: 'ناوبری اصلی' }).getByRole('button', { name: 'ویترین', exact: true }).click();

    await expect(page.getByRole('alert')).toContainText(networkError);
    await page.getByRole('button', { name: 'تلاش دوباره' }).click();
    await expect(page.getByRole('button', { name: /^انگشتر طلای آب‌شده،/ })).toBeVisible();
    expect(attempts).toBe(2);
  });

  test('investment trade waits for confirmation, blocks duplicates, and preserves failed inputs', async ({ page }, info) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await seedConsumer(page);
    let attempts = 0;
    let releaseFirstRequest: (() => void) | undefined;
    const firstRequestGate = new Promise<void>(resolve => { releaseFirstRequest = resolve; });
    const nativeDialogs: string[] = [];
    const idempotencyKeys: string[] = [];
    const submittedMetals: string[] = [];
    page.on('dialog', async dialog => {
      nativeDialogs.push(dialog.message());
      await dialog.dismiss();
    });
    await page.route('**/api/transactions**', async route => {
      if (route.request().method() === 'GET') return route.fulfill({ json: { data: [] } });
      attempts += 1;
      idempotencyKeys.push(route.request().headers()['idempotency-key']);
      submittedMetals.push(route.request().postDataJSON().metal);
      if (attempts === 1) {
        await firstRequestGate;
        return route.fulfill({ status: 409, json: { message: 'ثبت معامله روی سرور انجام نشد.' } });
      }
      return route.fulfill({
        json: { data: { id: 10 }, wallet: { gold_grams: 13.5, silver_grams: 4, cash_toman: 490000000 } },
      });
    });
    await page.goto('/?tenant=talana');
    await appTab(page, 'خرید و فروش');
    await expect(page.locator('#investment-view')).toBeVisible();
    await page.getByRole('button', { name: '۱ میلیون', exact: true }).click();
    await expect(page.locator('#input-trade-toman')).toHaveValue('۱,۰۰۰,۰۰۰');
    const gramsBeforeFailure = await page.locator('#input-trade-grams').inputValue();
    expect(await noHorizontalOverflow(page)).toBe(0);
    await shot(page, info, 'talana-ui', 'consumer-investment-mobile');

    await page.locator('#btn-trade-submit').click();
    await expect(page.locator('#btn-trade-submit')).toBeDisabled();
    await expect(page.locator('#btn-trade-submit')).toHaveAttribute('aria-busy', 'true');
    await expect(page.locator('#input-trade-grams')).toBeDisabled();
    const silverSwitch = page.locator('#metal-switcher').getByRole('button', { name: 'نقره', exact: true });
    await expect(silverSwitch).toBeDisabled();
    await silverSwitch.evaluate((button: HTMLButtonElement) => button.click());
    await expect(page.locator('#metal-switcher').getByRole('button', { name: 'طلا', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await page.locator('#gold-trade-card form').evaluate((form: HTMLFormElement) => form.requestSubmit());
    await expect.poll(() => attempts).toBe(1);
    releaseFirstRequest?.();

    const errorDialog = page.getByRole('dialog', { name: 'خطا در عملیات' });
    await expect(errorDialog).toBeVisible();
    await expect(errorDialog).toContainText('ثبت معامله روی سرور انجام نشد.');
    await expect(page.getByRole('dialog', { name: 'عملیات موفقیت‌آمیز بود' })).toHaveCount(0);
    await page.locator('#btn-status-modal-close').click();
    await expect(page.locator('#input-trade-toman')).toHaveValue('۱,۰۰۰,۰۰۰');
    await expect(page.locator('#input-trade-grams')).toHaveValue(gramsBeforeFailure);

    await page.locator('#btn-trade-submit').click();
    await expect(page.getByRole('dialog', { name: 'عملیات موفقیت‌آمیز بود' })).toBeVisible();
    await expect(page.locator('#input-trade-toman')).toHaveValue('');
    await expect(page.locator('#input-trade-grams')).toHaveValue('');
    expect(attempts).toBe(2);
    expect(submittedMetals).toEqual(['gold', 'gold']);
    expect(idempotencyKeys[0]).toMatch(/^[A-Za-z0-9._~-]{8,128}$/);
    expect(idempotencyKeys[1]).toBe(idempotencyKeys[0]);
    expect(nativeDialogs).toEqual([]);
  });

  test('mobile home and marketplace fit the viewport with reachable bottom navigation', async ({ page }, info) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await seedConsumer(page);
    await page.route('**/api/products**', route => route.fulfill({ json: { data: [product] } }));
    await page.goto('/?tenant=talana');

    await expect(page.locator('#home-dashboard')).toBeVisible();
    expect(await noHorizontalOverflow(page)).toBe(0);
    await shot(page, info, 'talana-ui', 'consumer-home-mobile');

    await page.locator('nav.lg\\:hidden.fixed.bottom-0').getByRole('button', { name: 'ویترین', exact: true }).click();
    await expect(page.getByRole('button', { name: /^انگشتر طلای آب‌شده،/ })).toBeVisible();
    expect(await noHorizontalOverflow(page)).toBe(0);
    const bottomNav = page.locator('nav.lg\\:hidden.fixed.bottom-0');
    await page.locator('#products-grid').evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect.poll(async () => {
      const card = await page.getByRole('button', { name: /^انگشتر طلای آب‌شده،/ }).boundingBox();
      const nav = await bottomNav.boundingBox();
      return card && nav ? nav.y - (card.y + card.height) : -1;
    }).toBeGreaterThanOrEqual(0);
    await shot(page, info, 'talana-ui', 'consumer-marketplace-mobile');
  });
});
