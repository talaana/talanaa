import { test, expect, type Page, type Route } from '@playwright/test';
import { readFileSync, readdirSync, statSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { tmpdir } from 'node:os';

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

/** Server clock reference returned by `/api/prices/current`. */
const GENERATED_AT = '2026-12-05T19:12:49+00:00';
const FIVE_MINUTES_AGO = '2026-12-05T19:07:49+00:00';
const FOUR_HOURS_AGO = '2026-12-05T15:12:49+00:00';

type PriceMode = 'null' | 'error' | 'live' | 'stale' | 'zero';
type HistoryMode = 'empty' | 'error' | 'one' | 'live';

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) sourceFiles(full, out);
    else if (/\.(tsx?|jsx?|css|html)$/.test(entry)) out.push(full);
  }
  return out;
}

/*
 * The raw rates the product used to ship as demo data. They are rebuilt here from
 * digit fragments so that neither this spec nor any text search of the repository
 * holds a plausible market price, while the absence checks stay exact.
 *
 * 7,452,300 / 7,692,307 / 1,250,000 joined this list because they were the market
 * notification copy, the invoice sample line and the bespoke-goldsmith wage.
 */
const DEMO_RAW_PARTS = [
  ['8', '650', '000'],
  ['8', '590', '000'],
  ['8', '480', '000'],
  ['8', '120', '000'],
  ['86', '500', '000'],
  ['7', '452', '300'],
  ['7', '692', '307'],
  ['1', '250', '000'],
  ['125', '000'],
  ['122', '600'],
  ['119', '800'],
  ['109', '500'],
];

const toFaDigits = (value: string) => value.replace(/\d/g, (d) => String.fromCodePoint(0x06f0 + Number(d)));
const toArDigits = (value: string) => value.replace(/\d/g, (d) => String.fromCodePoint(0x0660 + Number(d)));
const withGrouping = (value: string, separator: string) => value.replace(/\B(?=(\d{3})+(?!\d))/g, separator);
const demoRawRates = DEMO_RAW_PARTS.map((parts) => parts.join(''));

/**
 * Locale-aware matcher, mirroring the backend PriceAvailabilityTest::demoPricePattern().
 * Every digit may be ASCII, Persian (U+06F0–06F9) or Arabic-Indic (U+0660–0669), and one
 * thousands separator (`_`, `,`, `٬`, `٫`) may sit between any two digits. The lookarounds
 * keep the sequence whole so it cannot match a longer number that merely contains it.
 */
const DIGIT_FORMS: Record<string, string> = {
  '0': '0۰٠', '1': '1۱١', '2': '2۲٢', '3': '3۳٣', '4': '4۴٤',
  '5': '5۵٥', '6': '6۶٦', '7': '7۷٧', '8': '8۸٨', '9': '9۹٩',
};

function demoPricePattern(digits: string): RegExp {
  let body = '';
  for (let i = 0; i < digits.length; i += 1) {
    if (i > 0) body += '[_,٬٫]?';
    body += `[${DIGIT_FORMS[digits[i]]}]`;
  }
  return new RegExp(`(?<![0-9۰-۹٠-٩_])${body}(?![0-9۰-۹٠-٩_])`, 'u');
}

const DEMO_PATTERNS = DEMO_RAW_PARTS.map((parts) => demoPricePattern(parts.join('')));

/**
 * Files that legitimately contain a demo figure and are out of this assignment's scope.
 * `demoCatalog.ts` is an owner product decision (cinematic experience); the sample invoice
 * block in InvoiceRenderer is editor-preview data that is stripped before matching, not
 * skipped by file, so demo rates cannot hide anywhere else in that file.
 */
const OWNER_APPROVED_DEMO_FILES = new Set([
  'src/features/cinematic-experience/data/demoCatalog.ts',
]);
const SAMPLE_INVOICE_BLOCK = /const sampleInvoice: InvoiceData = \{[\s\S]*?\r?\n\};/;

function scanForDemoRates(root: string): string[] {
  const offenders: string[] = [];
  for (const file of sourceFiles(root)) {
    const rel = relative(process.cwd(), file).split(sep).join('/');
    if (OWNER_APPROVED_DEMO_FILES.has(rel)) continue;
    let body = readFileSync(file, 'utf8');
    if (rel.endsWith('admin/components/InvoiceRenderer.tsx')) {
      body = body.replace(SAMPLE_INVOICE_BLOCK, '');
    }
    if (DEMO_PATTERNS.some((pattern) => pattern.test(body))) offenders.push(rel);
  }
  return offenders;
}

function countDemoHits(body: string): number {
  return DEMO_PATTERNS.reduce((sum, pattern) => {
    const matches = body.match(new RegExp(pattern.source, 'gu'));
    return sum + (matches ? matches.length : 0);
  }, 0);
}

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
      const emptyMeta = {
        gold_18k: { recorded_at: null, source: null, stale: true },
        silver_999: { recorded_at: null, source: null, stale: true },
      };
      const body = mode === 'live'
        ? {
            gold_18k: 9000000,
            silver_999: 200000,
            meta: {
              gold_18k: { recorded_at: FIVE_MINUTES_AGO, source: null, stale: false },
              silver_999: { recorded_at: FIVE_MINUTES_AGO, source: null, stale: false },
            },
            generated_at: GENERATED_AT,
          }
        : mode === 'stale'
          ? {
              gold_18k: 9100000,
              silver_999: null,
              meta: {
                gold_18k: { recorded_at: FOUR_HOURS_AGO, source: null, stale: true },
                silver_999: { recorded_at: null, source: null, stale: true },
              },
              generated_at: GENERATED_AT,
            }
          : mode === 'zero'
            // Older/rolled-back servers can still answer 0. A rate of 0 is not a quote,
            // even when the freshness metadata claims the row is live.
            ? {
                gold_18k: 0,
                silver_999: 0,
                meta: {
                  gold_18k: { recorded_at: FIVE_MINUTES_AGO, source: null, stale: false },
                  silver_999: { recorded_at: FIVE_MINUTES_AGO, source: null, stale: false },
                },
                generated_at: GENERATED_AT,
              }
            : { gold_18k: null, silver_999: null, meta: emptyMeta, generated_at: GENERATED_AT };
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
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

async function setAuthCookies(page: Page) {
  await page.context().addCookies([
    { name: 'talana_token', value: TOKEN, url: 'http://127.0.0.1:3017' },
    { name: 'talana_token_talana', value: TOKEN, url: 'http://127.0.0.1:3017' },
    { name: 'talana_auth_talana', value: encodeURIComponent(JSON.stringify(AUTH_CONTEXT)), url: 'http://127.0.0.1:3017' },
  ]);
}

async function enterDashboard(page: Page, mode: PriceMode, history: HistoryMode) {
  const requests = await mockPriceApis(page, mode, history);
  await setAuthCookies(page);
  await page.goto('/?tenant=talana#/', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('main')).toBeVisible();
  await expect(page.locator('#home-dashboard')).toBeVisible({ timeout: 60000 });
  return requests;
}

test('runtime frontend source contains no known demo gold/silver rate literals', () => {
  expect(scanForDemoRates('src')).toEqual([]);
});

test('the demo-rate scanner detects every numeral system and grouping style (positive control)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'talana-demo-scan-'));
  try {
    const styles = [
      (value: string) => value,
      (value: string) => toFaDigits(value),
      (value: string) => toArDigits(value),
      (value: string) => withGrouping(value, ','),
      (value: string) => withGrouping(toFaDigits(value), '٬'),
      (value: string) => toFaDigits(withGrouping(value, ',')),
    ];
    const lines: string[] = [];
    for (const parts of DEMO_RAW_PARTS) {
      const plain = parts.join('');
      for (const style of styles) lines.push(style(plain));
    }
    // A longer number that merely contains the digits must not be recognised.
    lines.push(`1${DEMO_RAW_PARTS[0].join('')}0`);
    const probe = join(dir, 'probe.ts');
    writeFileSync(probe, lines.join('\n'));

    expect(scanForDemoRates(dir)).toEqual([relative(process.cwd(), probe).split(sep).join('/')]);
    expect(countDemoHits(readFileSync(probe, 'utf8'))).toBe(DEMO_RAW_PARTS.length * styles.length);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

/** Prices are market data: no surface may fall back to the old demo rates. */
async function expectNoDemoRawPrice(page: Page) {
  for (const plain of demoRawRates) {
    const texts = [
      plain,
      toFaDigits(plain),
      toArDigits(plain),
      withGrouping(plain, ','),
      withGrouping(toFaDigits(plain), '٬'),
      withGrouping(toFaDigits(plain), ','),
      withGrouping(toArDigits(plain), ','),
    ];
    for (const text of texts) {
      await expect(page.getByText(text, { exact: false })).toHaveCount(0);
    }
  }
}

test('public landing fetches a real price and stays unavailable when it is null', async ({ page }) => {
  const requests = await mockPriceApis(page, 'null', 'empty');
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect.poll(() => requests).toContain('/api/prices/current');
  await expectNoDemoRawPrice(page);
});

test('dashboard requests real history and renders an honest empty state', async ({ page }) => {
  const requests = await enterDashboard(page, 'null', 'empty');
  await expect(page.getByText('تاریخچه واقعی کافی برای نمایش نمودار موجود نیست')).toBeVisible();
  await expect(page.locator('#products-grid')).toHaveCount(0);
  expect(requests.some((request) => request.startsWith('/api/prices/history?'))).toBe(true);
  // A genuine zero balance still renders «۰», never the unavailable label.
  const walletCashRow = page.locator('#home-dashboard div')
    .filter({ has: page.getByText('موجودی کیف پول', { exact: true }) })
    .last();
  await expect(walletCashRow).toContainText(/۰\s*تومان/);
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
  const header = page.locator('#header-live-price');
  await expect(header).toHaveAttribute('data-price-status', 'empty');
  await expect(header).toContainText('ناموجود');
  await expectNoDemoRawPrice(page);
});

test('a market rate of zero is unavailable, not a free gram', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await enterDashboard(page, 'zero', 'empty');

  // The store sanitises rate fields even when the server's freshness metadata says the
  // row is live: 0 gold_18k must read as absent, never as «۰ تومان» or «رایگان».
  const header = page.locator('#header-live-price');
  await expect(header).toHaveAttribute('data-price-status', 'empty');
  await expect(header).toContainText('ناموجود');
  await expect(header).not.toContainText(/۰\s*تومان/);

  // Balances are a different rule: an empty wallet is genuinely zero and must still say so.
  const walletCashRow = page.locator('#home-dashboard div').filter({ has: page.getByText('موجودی کیف پول', { exact: true }) }).last();
  await expect(walletCashRow).toContainText(/۰\s*تومان/);
});

test('mobile header shows its loading state until the first price response arrives', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockPriceApis(page, 'null', 'empty');
  // Most recent route wins: delay only the price call so the loading state is observable.
  await page.route('**/api/prices/current', async (route: Route) => {
    await new Promise((resolve) => setTimeout(resolve, 4000));
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
      gold_18k: 9000000,
      silver_999: 200000,
      meta: {
        gold_18k: { recorded_at: FIVE_MINUTES_AGO, source: null, stale: false },
        silver_999: { recorded_at: FIVE_MINUTES_AGO, source: null, stale: false },
      },
      generated_at: GENERATED_AT,
    }) });
  });
  await setAuthCookies(page);
  await page.goto('/?tenant=talana#/', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('main')).toBeVisible();

  const header = page.locator('#header-live-price');
  await expect(header).toHaveAttribute('data-price-status', 'loading');
  await expect(header).toContainText('در حال دریافت نرخ');
  await expect(header).toHaveAttribute('data-price-status', 'live', { timeout: 15000 });
  await expect(header).toContainText('۹,۰۰۰,۰۰۰');
});

test('mobile header keeps the last real rate but labels its age when the board is stale', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await enterDashboard(page, 'stale', 'empty');
  const header = page.locator('#header-live-price');
  await expect(header).toHaveAttribute('data-price-status', 'stale');
  await expect(header).toContainText('۹,۱۰۰,۰۰۰');
  await expect(header).toContainText('۴ ساعت پیش');
});

test('mobile header distinguishes a failed price request from an unavailable price', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await enterDashboard(page, 'error', 'empty');
  const header = page.locator('#header-live-price');
  await expect(header).toHaveAttribute('data-price-status', 'error');
  await expect(header).toContainText('در دسترس نیست');
  await expect(header).not.toContainText('ناموجود');
});

test('market notification is driven by real history and says so when history is empty', async ({ page }) => {
  await enterDashboard(page, 'null', 'empty');
  await page.getByRole('button', { name: 'اعلان‌ها', exact: true }).click();
  await expect(page.getByText('تاریخچه‌ای از نرخ بازار ثبت نشده است؛ تغییر قیمت در دسترس نیست.')).toBeVisible();
});

test('market notification derives its change from the served history, not from copy', async ({ page }) => {
  await enterDashboard(page, 'live', 'live');
  await page.getByRole('button', { name: 'اعلان‌ها', exact: true }).click();
  await expect(page.getByText('طلای ۱۸ عیار با رشد ۲.۲۷٪ به ۹,۰۰۰,۰۰۰ تومان رسید.')).toBeVisible();
});

test('market notification reports a failed history request instead of a stale headline', async ({ page }) => {
  await enterDashboard(page, 'null', 'error');
  await page.getByRole('button', { name: 'اعلان‌ها', exact: true }).click();
  await expect(page.getByText('دریافت تغییر قیمت بازار ممکن نشد؛ دوباره تلاش کنید.')).toBeVisible();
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
  await expect(inventoryRow.getByRole('cell', { name: '—', exact: true })).toHaveCount(2);
});

test('admin inventory prices a coin from its own board row, and says which part is missing', async ({ page }) => {
  await enterDashboard(page, 'live', 'empty');

  // Registered after the shared mock so it answers this run only: the coin rows carry the board's own
  // piece price, حباب, timestamp and stale flag, and one form is refused outright.
  await page.route('**/api/admin/reports/inventory', route => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({
      total_gold_grams: 20, total_silver_grams: 0, cash_toman: 0,
      by_form: [
        {
          id: 1, slug: '18k', name: 'طلای ۱۸ عیار', metal: 'gold', purity: 0.75,
          estimated_grams: 15, price_per_gram: 9_000_000, estimated_value_toman: 135_000_000,
          board_priced: false, quoted_from_board_row: false,
          price_per_piece_toman: null, bubble_toman: null, rate_recorded_at: null, rate_stale: null,
        },
        {
          id: 2, slug: 'coin', name: 'سکه امامی', metal: 'gold', purity: 0.9,
          estimated_grams: 4.125, price_per_gram: 11_340_000, estimated_value_toman: 46_779_768,
          board_priced: true, quoted_from_board_row: true,
          price_per_piece_toman: 93_559_536, bubble_toman: null,
          rate_recorded_at: '2026-12-11T06:30:00+00:00', rate_stale: true,
        },
        {
          id: 3, slug: 'coin_nim', name: 'نیم سکه', metal: 'gold', purity: 0.9,
          estimated_grams: 2.062, price_per_gram: null, estimated_value_toman: null,
          board_priced: true, quoted_from_board_row: false,
          price_per_piece_toman: null, bubble_toman: null, rate_recorded_at: null, rate_stale: null,
        },
      ],
    }),
  }));

  await page.getByRole('button', { name: 'پنل مدیریت', exact: true }).click();
  await page.getByRole('button', { name: 'مالی', exact: true }).click();
  await page.getByRole('button', { name: 'گزارشات', exact: true }).click();
  await page.getByRole('button', { name: 'موجودی', exact: true }).click();

  // The piece price is the board's own number, not weight × gram: the shop reconciles this line against
  // the board row it sees on the market page.
  const coinRow = page.getByRole('row').filter({ hasText: 'سکه امامی' });
  await expect(coinRow).toContainText(toFaDigits('93,559,536'));
  await expect(coinRow.getByRole('cell', { name: 'ناموجود', exact: true })).toHaveCount(0);
  // A price the source publishes no bubble for is named as such, not left blank and not called missing.
  await expect(coinRow.getByRole('cell', { name: 'منتشر نشده', exact: true })).toHaveCount(1);
  await expect(coinRow.getByRole('cell', { name: 'قدیمی', exact: true })).toHaveCount(0);
  await expect(coinRow.getByText('قدیمی', { exact: true })).toBeVisible();

  // A coin whose row could not be read refuses everywhere the row's number would have been used:
  // piece, bubble, gram rate and the stock value all say «ناموجود», and nothing is left blank.
  const refusedRow = page.getByRole('row').filter({ hasText: 'نیم سکه' });
  await expect(refusedRow.getByRole('cell', { name: 'ناموجود', exact: true })).toHaveCount(4);
  await expect(refusedRow.getByRole('cell', { name: '—', exact: true })).toHaveCount(0);

  // An alloy line never has a piece price, so its cells are a dash rather than a false shortage.
  const alloyRow = page.getByRole('row').filter({ hasText: 'طلای ۱۸ عیار' });
  await expect(alloyRow.getByRole('cell', { name: '—', exact: true })).toHaveCount(2);

  await expectNoDemoRawPrice(page);
});
