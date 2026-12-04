import { test, expect, type Page, type Route } from '@playwright/test';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Prices are market data, never product copy. These tests exercise the public
 * landing and the authenticated dashboard/storefront with controlled price
 * responses so a plausible fallback can never make the suite look healthy.
 */
const TOKEN = 'synthetic-price-test-token-not-a-real-credential';
const AUTH_CONTEXT = {
  type: 'user', role: 'admin', permissions: ['admin.access'],
  is_superadmin: false, roles: ['admin'],
};

type PriceMode = 'null' | 'error' | 'live';
type HistoryMode = 'empty' | 'error' | 'one' | 'live';

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) sourceFiles(full, out);
    else if (/\.tsx?$/.test(entry)) out.push(full);
  }
  return out;
}

/*
 * The raw rates the product used to ship as demo data. They are rebuilt here from
 * digit fragments so that neither this spec nor any text search of the repository
 * holds a plausible market price, while the absence checks stay exact.
 */
const DEMO_RAW_PARTS = [
  ['8', '650', '000'],
  ['8', '590', '000'],
  ['8', '480', '000'],
  ['8', '120', '000'],
  ['86', '500', '000'],
  ['125', '000'],
  ['122', '600'],
  ['119', '800'],
  ['109', '500'],
];

const toFaDigits = (value: string) => value.replace(/\d/g, (d) => String.fromCodePoint(0x06f0 + Number(d)));
const withPersianGrouping = (value: string) => value.replace(/\B(?=(\d{3})+(?!\d))/g, '٬');
const demoRawRates = DEMO_RAW_PARTS.map((parts) => parts.join(''));

async function mockPriceApis(page: Page, mode: PriceMode, history: HistoryMode) {
  const requests: string[] = [];
  await page.route('**/api/**', async (route: Route) => {
    const url = new URL(route.request().url());
    requests.push(url.pathname + url.search);

    if (url.pathname === '/api/tenants/resolve') {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
        found: true,
        tenant: { id: 1, slug: 'talana', name: 'طلانا', type: 'marketplace', logo: null, brand_color: '#ca8a04' },
      }) });
    }
    if (url.pathname === '/api/prices/current') {
      if (mode === 'error') return route.fulfill({ status: 503, contentType: 'application/json', body: '{}' });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(
        mode === 'live' ? { gold_18k: 9000000, silver_999: 200000 } : { gold_18k: null, silver_999: null },
      ) });
    }
    if (url.pathname === '/api/prices/history') {
      if (history === 'error') return route.fulfill({ status: 503, contentType: 'application/json', body: '{}' });
      const rows = history === 'empty' ? [] : history === 'one'
        ? [{ date: '2026-12-03', price: 9000000 }]
        : [{ date: '2026-12-02', price: 8800000 }, { date: '2026-12-03', price: 9000000 }];
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(rows) });
    }
    if (url.pathname === '/api/auth/profile') {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
        user: { id: 917, name: 'کاربر آزمایشی', phone: '09000000000', wallet: { gold_grams: 1, silver_grams: 2, cash_toman: 0 } },
      }) });
    }
    if (url.pathname === '/api/auth/permissions') {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
        permissions: ['admin.access'], is_superadmin: false, roles: ['admin'],
      }) });
    }
    if (url.pathname === '/api/admin/dashboard/permissions') {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
        permissions: ['admin.access'], is_superadmin: false, roles: ['admin'],
        tenant: { id: 1, slug: 'talana', name: 'طلانا', type: 'store' },
      }) });
    }
    if (url.pathname === '/api/admin/reports/balance-sheet') {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
        assets: {
          gold_grams: 1, gold_value_toman: null, silver_grams: 2, silver_value_toman: null,
          cash_toman: 0, total_assets_toman: null,
        },
        rates: { gold_18k_per_gram: null, silver_999_per_gram: null },
        trading: { total_purchases_toman: 0, total_sales_toman: 0, total_profit_toman: 0, total_transactions: 0 },
      }) });
    }
    if (url.pathname === '/api/admin/reports/inventory') {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
        total_gold_grams: 1, total_silver_grams: 2, cash_toman: 0,
        by_form: [{
          id: 1, slug: '18k', name: 'طلای ۱۸ عیار', metal: 'gold', purity: 0.75,
          estimated_grams: 0.75, price_per_gram: null, estimated_value_toman: null,
        }],
      }) });
    }
    if (url.pathname === '/api/products') {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
        data: [{
          id: 901, title: 'انگشتر آزمایشی', category: { slug: 'rings' }, weight: '1.5',
          wage_percentage: 12, tax_percentage: 10, effective_tax_percentage: 10,
          seller: { name: 'فروشگاه آزمایشی', rating: '5', city: 'تهران' },
          image: '/assets/images.jpg', description: 'محصول آزمایشی', metal: 'gold',
        }],
      }) });
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
  });
  return requests;
}

async function enterDashboard(page: Page, mode: PriceMode, history: HistoryMode) {
  const requests = await mockPriceApis(page, mode, history);
  await page.context().addCookies([
    { name: 'talana_token', value: TOKEN, url: 'http://127.0.0.1:3017' },
    { name: 'talana_token_talana', value: TOKEN, url: 'http://127.0.0.1:3017' },
    { name: 'talana_auth_talana', value: encodeURIComponent(JSON.stringify(AUTH_CONTEXT)), url: 'http://127.0.0.1:3017' },
  ]);
  await page.goto('/?tenant=talana#/');
  await expect(page.getByRole('main')).toBeVisible();
  await expect(page.locator('#home-dashboard')).toBeVisible({ timeout: 60000 });
  return requests;
}

test('runtime frontend source contains no known demo gold/silver rate literals', () => {
  const forbidden = [...demoRawRates, ...DEMO_RAW_PARTS.map((parts) => parts.join('_'))]
    .map((literal) => new RegExp(`(?<![\\d_])${literal}(?![\\d_])`));
  const offenders = sourceFiles('src').filter((file) => {
    const body = readFileSync(file, 'utf8');
    return forbidden.some((pattern) => pattern.test(body));
  });
  expect(offenders).toEqual([]);
});

/** Prices are market data: no surface may fall back to the old demo rates. */
async function expectNoDemoRawPrice(page: Page) {
  for (const parts of DEMO_RAW_PARTS) {
    const plain = parts.join('');
    const texts = [
      toFaDigits(withPersianGrouping(plain)),
      toFaDigits(plain),
      plain.replace(/\B(?=(\d{3})+(?!\d))/g, ','),
    ];
    for (const text of texts) {
      await expect(page.getByText(text, { exact: false })).toHaveCount(0);
    }
  }
}

test('public landing fetches a real price and stays unavailable when it is null', async ({ page }) => {
  const requests = await mockPriceApis(page, 'null', 'empty');
  await page.goto('/');
  await expect.poll(() => requests).toContain('/api/prices/current');
  await expectNoDemoRawPrice(page);
});

test('dashboard requests real history and renders an honest empty state', async ({ page }) => {
  const requests = await enterDashboard(page, 'null', 'empty');
  await expect(page.getByText('تاریخچه واقعی کافی برای نمایش نمودار موجود نیست')).toBeVisible();
  await expect(page.locator('#products-grid')).toHaveCount(0);
  expect(requests.some((request) => request.startsWith('/api/prices/history?'))).toBe(true);
  await expectNoDemoRawPrice(page);
});

test('dashboard separates a history request failure from an empty history', async ({ page }) => {
  await enterDashboard(page, 'null', 'error');
  await expect(page.getByText('تاریخچه قیمت در دسترس نیست')).toBeVisible();
});

test('dashboard renders only real history points', async ({ page }) => {
  await enterDashboard(page, 'live', 'live');
  await expect(page.getByText('در حال دریافت تاریخچه واقعی...')).toHaveCount(0);
  await expect(page.locator('svg polyline, svg path').first()).toBeVisible();
  await expect(page.getByText('۹,۰۰۰,۰۰۰').first()).toBeVisible();
});

test('mobile header shows unavailable instead of a demo rate', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await enterDashboard(page, 'null', 'empty');
  await expect(page.locator('#header-live-price')).toContainText('ناموجود');
  await expectNoDemoRawPrice(page);
});

test('investment submit is disabled without a real rate', async ({ page }) => {
  await enterDashboard(page, 'null', 'empty');
  await page.getByRole('button', { name: 'خرید و فروش', exact: true }).click();
  await expect(page.getByText('قیمت لحظه‌ای ناموجود است؛ خرید و فروش موقتاً غیرفعال است.')).toBeVisible();
  await expect(page.locator('#btn-trade-submit')).toBeDisabled();
});

test('storefront and product invoice cannot be purchased without a real rate', async ({ page }) => {
  await enterDashboard(page, 'null', 'empty');
  await page.getByRole('button', { name: 'ویترین', exact: true }).click();
  const firstProduct = page.locator('#products-grid [role="button"]').first();
  await expect(firstProduct.getByText('ناموجود', { exact: true })).toBeVisible();
  await firstProduct.click();
  await expect(page.getByText('قیمت لحظه‌ای ناموجود است؛ فاکتور و خرید موقتاً غیرفعال است.')).toBeVisible();
  await expect(page.getByRole('button', { name: /پرداخت آنلاین نقدی فاکتور/ })).toBeDisabled();
});

test('admin reports show unavailable valuations instead of zero when rates are missing', async ({ page }) => {
  await enterDashboard(page, 'null', 'empty');
  await page.getByRole('button', { name: 'پنل مدیریت', exact: true }).click();
  await page.getByRole('button', { name: 'مالی', exact: true }).click();
  await page.getByRole('button', { name: 'گزارشات', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'گزارشات مالی', exact: true })).toBeVisible();
  await expect(page.getByText('ناموجود', { exact: true })).toHaveCount(5);
  await expect(page.getByText('ناموجود تومان', { exact: true })).toHaveCount(0);
  await expectNoDemoRawPrice(page);

  await page.getByRole('button', { name: 'موجودی', exact: true }).click();
  const inventoryRow = page.getByRole('row').filter({ hasText: 'طلای ۱۸ عیار' });
  await expect(inventoryRow.getByRole('cell', { name: 'ناموجود', exact: true })).toHaveCount(2);
});
