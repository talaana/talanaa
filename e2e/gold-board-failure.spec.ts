import { test, expect, type Page, type Route } from '@playwright/test';

/**
 * `/api/gold-board` has three failure shapes, and the page must tell them apart:
 *   503 — upstream feed unavailable ("در دسترس نیست")
 *   500 — building the board threw (`catch (Throwable)`, "خطای داخلی")
 *   a failed *refresh* after a good read — keep the numbers but label them as old
 *
 * The 500 arm is the interesting one: a generic "network error" or, worse, an empty
 * board with zeros would present a build fault as live market data.
 */
const TOKEN = 'synthetic-board-failure-token-not-a-real-credential';
const AUTH_CONTEXT = { type: 'user', role: 'admin', permissions: ['admin.access'], is_superadmin: false, roles: ['admin'] };

const OUNCE = 2_650.5;
const GRAM_18K_RIAL = 90_000_000;
const MESGHAL_RIAL = 390_000_000;
const USD_RIAL = 1_000_000;

function source(name: string) {
  return {
    name,
    available: true,
    stale: false,
    stale_reason: null,
    served_from: 'synthetic',
    fetched_at: '2026-12-05T19:10:00+00:00',
    recorded_at: '2026-12-05T19:05:00+00:00',
    age_seconds: 300,
  };
}

const BOARD = {
  prices: {
    ounce_usd: OUNCE,
    usd_rate: { rial: USD_RIAL * 10, toman: USD_RIAL },
    gram_18k: { rial: GRAM_18K_RIAL, toman: GRAM_18K_RIAL / 10 },
    mesghal_17k: { rial: MESGHAL_RIAL, toman: MESGHAL_RIAL / 10 },
    coins: [
      { key: 'sekeb', label: 'سکه تمام', rial: 480_000_000, toman: 48_000_000,
        recorded_at: '2026-12-05T19:05:00+00:00', age_seconds: 300, stale: false, bubble: null },
    ],
  },
  recorded_at: '2026-12-05T19:05:00+00:00',
  fetched_at: '2026-12-05T19:10:00+00:00',
  age_seconds: 300,
  oldest_age_seconds: 300,
  fx_age_seconds: 300,
  coins_age_seconds: 300,
  data_state: 'live',
  stale: false,
  stale_reasons: [],
  unit_note: 'همه قیمت‌ها به تومان است.',
  sources: {
    ounce: source('tgju ounce'),
    fx: source('tgju fx'),
    coins: source('tgju coins'),
    fx_cross_check: { name: 'cross check', available: true, recorded_at: '2026-12-05T19:05:00+00:00' },
    reference_board: null,
  },
  market_status: null,
  fx_premium_percent: { gram_18k: null, mesghal_17k: null, baseline: 'نرخ آزاد' },
  implied_calculation_dollar: { rial_from_gram_18k: null, rial_from_mesghal_17k: null, free_market_quoted_rial: USD_RIAL },
  bubble_availability: {
    gram_18k: { available: false, reason: 'حباب گرم منتشر نمی‌شود.' },
    mesghal_17k: { available: false, reason: 'حباب مثقال منتشر نمی‌شود.' },
  },
  bubbles: { coins: {} },
};

const HISTORY = {
  range: '24h',
  bucket_seconds: 300,
  from: '2026-12-04T19:00:00+00:00',
  to: '2026-12-05T19:00:00+00:00',
  count: 2,
  source_count: 2,
  stale: false,
  unit_note: 'ریال خام، تومان نمایش',
  series: [
    { key: 'gram_18k', label: 'گرم ۱۸ عیار', unit: 'rial', points: [
      { t: '2026-12-04T19:00:00+00:00', first: 89_000_000, last: 89_000_000, avg: 89_000_000, samples: 1 },
      { t: '2026-12-05T10:00:00+00:00', first: 90_000_000, last: 90_000_000, avg: 90_000_000, samples: 1 },
    ] },
  ],
};

type BoardMode = 'ok' | '500' | '503';
type HistoryMode = 'ok' | '500' | '503';

async function mockApis(page: Page) {
  const state: { board: BoardMode; history: HistoryMode } = { board: 'ok', history: 'ok' };
  await page.route('**/api/**', async (route: Route) => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/tenants/resolve') {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
        found: true,
        tenant: { id: 1, slug: 'talana', name: 'طلانا', type: 'marketplace', logo: null, brand_color: '#ca8a04' },
      }) });
    }
    if (url.pathname === '/api/gold-board') {
      if (state.board !== 'ok') {
        return route.fulfill({ status: state.board === '500' ? 500 : 503, contentType: 'application/json', body: '{}' });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(BOARD) });
    }
    if (url.pathname === '/api/gold-board/history') {
      if (state.history !== 'ok') {
        return route.fulfill({ status: state.history === '500' ? 500 : 503, contentType: 'application/json', body: '{}' });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(HISTORY) });
    }
    if (url.pathname === '/api/prices/current') {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
        gold_18k: null, silver_999: null,
        meta: {
          gold_18k: { recorded_at: null, source: null, stale: true },
          silver_999: { recorded_at: null, source: null, stale: true },
        },
        generated_at: '2026-12-05T19:12:49+00:00',
      }) });
    }
    if (url.pathname === '/api/auth/profile') {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
        user: { id: 917, name: 'کاربر آزمایشی', phone: '09000000000', wallet: { gold_grams: 0, silver_grams: 0, cash_toman: 0 } },
      }) });
    }
    if (url.pathname === '/api/auth/permissions') {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
        permissions: ['admin.access'], is_superadmin: false, roles: ['admin'],
      }) });
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
  });
  return state;
}

async function openBoard(page: Page) {
  const state = await mockApis(page);
  await page.context().addCookies([
    { name: 'talana_token', value: TOKEN, url: 'http://127.0.0.1:3017' },
    { name: 'talana_token_talana', value: TOKEN, url: 'http://127.0.0.1:3017' },
    { name: 'talana_auth_talana', value: encodeURIComponent(JSON.stringify(AUTH_CONTEXT)), url: 'http://127.0.0.1:3017' },
  ]);
  await page.goto('/?tenant=talana#/gold-board', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: 'تابلوی قیمت طلا' })).toBeVisible({ timeout: 60000 });
  return state;
}

test('an initial 500 shows only the honest error and no stale-looking numbers', async ({ page }) => {
  const state = await mockApis(page);
  state.board = '500';
  await page.context().addCookies([
    { name: 'talana_token', value: TOKEN, url: 'http://127.0.0.1:3017' },
    { name: 'talana_token_talana', value: TOKEN, url: 'http://127.0.0.1:3017' },
  ]);
  await page.goto('/?tenant=talana#/gold-board', { waitUntil: 'domcontentloaded' });

  await expect(page.getByText('خطای داخلی در ساخت تابلوی قیمت. لطفاً بعداً دوباره تلاش کنید.')).toBeVisible({ timeout: 60000 });
  await expect(page.getByText('زنده', { exact: true })).toHaveCount(0);
  // Board-only label (the chart's series buttons reuse the metal names): no prices may render.
  await expect(page.getByText('مثقال ۱۷ (مظنه)', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('table')).toHaveCount(0);
});

test('a 503 on the board keeps the outage copy', async ({ page }) => {
  const state = await mockApis(page);
  state.board = '503';
  await page.context().addCookies([
    { name: 'talana_token', value: TOKEN, url: 'http://127.0.0.1:3017' },
    { name: 'talana_token_talana', value: TOKEN, url: 'http://127.0.0.1:3017' },
  ]);
  await page.goto('/?tenant=talana#/gold-board', { waitUntil: 'domcontentloaded' });

  await expect(page.getByText('تابلوی قیمت در حال حاضر در دسترس نیست.')).toBeVisible({ timeout: 60000 });
  await expect(page.getByText('خطای داخلی در ساخت تابلوی قیمت. لطفاً بعداً دوباره تلاش کنید.')).toHaveCount(0);
});

test('a failed refresh after a good read keeps the numbers but marks them as the last successful read', async ({ page }) => {
  const state = await openBoard(page);
  await expect(page.getByText('زنده', { exact: true })).toBeVisible();

  state.board = '500';
  await page.getByRole('button', { name: 'به‌روزرسانی' }).click();

  // The last good numbers stay, but the chip must not keep claiming «زنده».
  await expect(page.getByText('از آخرین خوانش موفق', { exact: true })).toBeVisible();
  await expect(page.getByText('زنده', { exact: true })).toHaveCount(0);
  await expect(page.getByText('آخرین تلاش برای به‌روزرسانی ناموفق بود؛ اعداد زیر از آخرین خوانش موفق هستند.')).toBeVisible();
  // The banner must keep saying *why* (500 ≠ 503), not just that it failed.
  await expect(page.getByText('خطای داخلی در ساخت تابلوی قیمت. لطفاً بعداً دوباره تلاش کنید.')).toBeVisible();
  await expect(page.getByText('تابلوی قیمت در حال حاضر در دسترس نیست.')).toHaveCount(0);
  await expect(page.getByText('مثقال ۱۷ (مظنه)', { exact: true })).toBeVisible();
});

test('a 500 on history is an internal error and the previous line is not redrawn as current', async ({ page }) => {
  const state = await openBoard(page);
  // First read succeeds: the chart is drawn.
  await expect(page.locator('svg polyline').first()).toBeVisible();

  state.history = '500';
  // Switching the range triggers a reload of the history endpoint.
  await page.getByRole('button', { name: '۷ روز' }).click();

  await expect(page.getByText('خطای داخلی در ساخت تاریخچه تابلوی قیمت. لطفاً بعداً دوباره تلاش کنید.')).toBeVisible();
  await expect(page.getByText('تاریخچه تابلوی قیمت در حال حاضر در دسترس نیست.')).toHaveCount(0);
  await expect(page.locator('svg polyline')).toHaveCount(0);
});
