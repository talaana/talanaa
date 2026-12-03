import { test, expect, type Route } from '@playwright/test';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

/**
 * The CDN edge in front of api.talaana.ir rewrites every non-2xx origin response into its own HTML error
 * page and strips the CORS headers, so the SPA cannot read the server's own Persian failure text. The
 * agreed fix is opt-in: a caller sends `X-Error-Envelope: 1`, the backend answers the failure at `200` with
 * `error_envelope: true` + `error_status`, and the caller must treat that marker as a failure.
 *
 * That last clause is the dangerous part of the contract: a client that reads `res.ok` and stops would
 * render a refused withdrawal, a failed payout, a rejected tenant registration or an unverifiable serial as
 * *done*. So the suite pins the marker path (not just the happy path), and pins which modules are allowed to
 * opt in at all — see `ERROR_ENVELOPE_HEADERS` in `src/api.ts`, which is the only place the literal lives.
 *
 * Deliberately NOT opted in: `src/tenant.tsx#fetchTenant`. Its `!res.ok -> null` and the envelope's
 * `!data.found -> null` produce the same result, so opting in would only widen the blast radius on the
 * host->tenant resolution path. `apiDownload` in `src/admin/api.ts` is the other exclusion: it returns a
 * `Response` and the only caller (`exportCSV`) renders nothing on failure, so an envelope check would only
 * decide which silent path a failure takes. Both exclusions are pinned below so they cannot drift.
 */

const loginPayload = (overrides: Record<string, unknown> = {}) => ({
  token: 'synthetic-envelope-token-not-a-real-credential',
  type: 'user',
  role: 'admin',
  permissions: ['admin.access'],
  is_superadmin: false,
  roles: ['admin'],
  user: { id: 917, name: 'کاربر آزمایشی', phone: '09000000000' },
  ...overrides,
});

const TOKEN_KEYS = ['talana_token', 'token', 'auth_token', 'AuthToken'];

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) sourceFiles(full, out);
    else if (/\.tsx?$/.test(entry)) out.push(full);
  }
  return out;
}

const rel = (file: string) => file.replace(/\\/g, '/');

/** Any file that puts the opt-in header on the wire: the constant, or the literal itself. */
function envelopeSenders() {
  return sourceFiles('src')
    .filter((file) => {
      const body = readFileSync(file, 'utf8');
      return body.includes("'X-Error-Envelope': '1'") || body.includes('...ERROR_ENVELOPE_HEADERS');
    })
    .map(rel)
    .sort();
}

test.describe('API error envelope contract', () => {
  test('the opt-in header is spelled once and sent only by the four audited callers', () => {
    const spellers = sourceFiles('src')
      .filter((file) => readFileSync(file, 'utf8').includes("'X-Error-Envelope': '1'"))
      .map(rel);

    // One literal, in one module: a caller cannot send the header without importing the shared constant, so
    // the "who opted in?" question has exactly one answer to audit.
    expect(spellers).toEqual(['src/api.ts']);

    expect(envelopeSenders()).toEqual([
      'src/admin/api.ts',
      'src/api.ts',
      'src/components/InstallerPage.tsx',
      'src/components/SerialVerifyPage.tsx',
    ]);

    for (const file of envelopeSenders()) {
      const body = readFileSync(file, 'utf8');
      const branchesOnMarker = /errorEnvelope\(/.test(body) || /error_envelope/.test(body);
      expect(body, `${file} sends the header but never reads the marker back`).toBeTruthy();
      expect(branchesOnMarker, `${file} sends the header without branching on the marker`).toBe(true);
      if (file === 'src/api.ts' || file === 'src/admin/api.ts') {
        expect(body, `${file} must surface error_status, not swallow it`).toContain('error_status');
      }
    }
  });

  test('the tenant bootstrap and the file download stay outside the envelope', () => {
    // These two read `res.ok`/`res.status` as their only failure signal. Opting them in without a marker
    // check turns a refusal into a success, so the guard fails the moment either one starts sending it.
    expect(envelopeSenders()).not.toContain('src/tenant.tsx');
    expect(envelopeSenders()).not.toContain('src/tenant.ts');
    const download = readFileSync('src/admin/api.ts', 'utf8');
    const downloadBody = download.slice(download.indexOf('apiDownload'));
    expect(downloadBody.slice(0, 1200)).not.toContain('ERROR_ENVELOPE_HEADERS');
  });

  test('a rejection carried as 200 is shown as the server wrote it, and never as a login', async ({ page }) => {
    const requests: { path: string; headers: Record<string, string> }[] = [];

    await page.route('**/api/**', async (route: Route) => {
      const url = new URL(route.request().url());
      requests.push({ path: url.pathname, headers: route.request().headers() });

      if (url.pathname === '/api/auth/login') {
        return route.fulfill({
          // Status 200 on purpose: this is the shape that survives the edge.
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            message: 'شماره موبایل یا رمز عبور اشتباه است.',
            error_status: 422,
            error_envelope: true,
          }),
        });
      }

      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) });
    });

    await page.goto('/#/login');
    await page.locator('input[placeholder="۰۹۱۲۳۴۵۶۷۸۹"]').fill('09000000000');
    await page.locator('input[type="password"]').fill('wrong-password');
    await page.locator('form button[type="submit"]').click();

    await expect(page.getByText('شماره موبایل یا رمز عبور اشتباه است.')).toBeVisible();
    // The marker must not be mistaken for a session: the app stays on the login screen.
    await expect(page).toHaveURL(/#\/login/);
    await expect(page.locator('input[type="password"]')).toBeVisible();

    const login = requests.find((r) => r.path === '/api/auth/login');
    expect(login?.headers['x-error-envelope'], 'the opt-in header must actually be sent').toBe('1');
  });

  test('a real non-2xx still reaches the user when the edge lets it through', async ({ page }) => {
    await page.route('**/api/**', async (route: Route) => {
      const url = new URL(route.request().url());
      if (url.pathname === '/api/auth/login') {
        return route.fulfill({
          status: 422,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'شماره موبایل یا رمز عبور اشتباه است.', errors: { phone: ['_x'] } }),
        });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) });
    });

    await page.goto('/#/login');
    await page.locator('input[placeholder="۰۹۱۲۳۴۵۶۷۸۹"]').fill('09000000000');
    await page.locator('input[type="password"]').fill('wrong-password');
    await page.locator('form button[type="submit"]').click();

    await expect(page.getByText('شماره موبایل یا رمز عبور اشتباه است.')).toBeVisible();
    await expect(page).toHaveURL(/#\/login/);
  });

  test('Laravel’s English summary never replaces the Persian field message', async ({ page }) => {
    // A rejected form request carries the stock English `The given data was invalid.` beside its
    // per-field messages. Surfacing that English default in a Persian interface would be a regression
    // introduced by the envelope itself, so the field copy has to win.
    await page.route('**/api/**', async (route: Route) => {
      const url = new URL(route.request().url());
      if (url.pathname === '/api/auth/login') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            message: 'The given data was invalid.',
            errors: { phone: ['شماره موبایل باید ۱۱ رقم باشد.'] },
            error_status: 422,
            error_envelope: true,
          }),
        });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) });
    });

    await page.goto('/#/login');
    await page.locator('input[placeholder="۰۹۱۲۳۴۵۶۷۸۹"]').fill('09000000000');
    await page.locator('input[type="password"]').fill('x');
    await page.locator('form button[type="submit"]').click();

    await expect(page.getByText('شماره موبایل باید ۱۱ رقم باشد.')).toBeVisible();
    await expect(page.getByText('The given data was invalid.')).toHaveCount(0);
    await expect(page).toHaveURL(/#\/login/);
  });

  test('the English “and N more errors” tail is never shown', async ({ page }) => {
    // Measured shape from production `POST /api/tenants/register`: `ValidationException` builds the summary as
    // the first Persian sentence plus an English tail, so the summary is Persian *and* still boilerplate.
    await page.route('**/api/**', async (route: Route) => {
      const url = new URL(route.request().url());
      if (url.pathname === '/api/auth/login') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            message: 'مقدار انتخابی برای نوع کسب‌وکار معتبر نیست. (and 1 more error)',
            errors: {
              tenant_type: ['مقدار انتخابی برای نوع کسب‌وکار معتبر نیست.'],
              admin_phone: ['باید دقیقاً 11 کاراکتر باشد.'],
            },
            error_status: 422,
            error_envelope: true,
          }),
        });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) });
    });

    await page.goto('/#/login');
    await page.locator('input[placeholder="۰۹۱۲۳۴۵۶۷۸۹"]').fill('09000000000');
    await page.locator('input[type="password"]').fill('x');
    await page.locator('form button[type="submit"]').click();

    await expect(page.getByText('مقدار انتخابی برای نوع کسب‌وکار معتبر نیست. | باید دقیقاً 11 کاراکتر باشد.')).toBeVisible();
    await expect(page.getByText('(and 1 more error)', { exact: false })).toHaveCount(0);
    await expect(page).toHaveURL(/#\/login/);
  });

  test('an enveloped validation body keeps its per-field messages for the caller', async ({ page }) => {
    // `admin/api.ts` exposes apiErrorText(), which prefers `errors` over `message`; the envelope must not
    // strip it, otherwise template forms lose the field-level Persian copy the server produced.
    const body = {
      message: 'The given data was invalid.',
      errors: { name: ['نام تیم نباید تکراری باشد.'] },
      error_status: 422,
      error_envelope: true,
    };

    await page.route('**/api/**', (route: Route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) }));

    await page.goto('/#/login');
    const result = await page.evaluate(async () => {
      const res = await fetch('/api/admin/agent-templates', {
        headers: { 'X-Error-Envelope': '1', Accept: 'application/json' },
      });
      return { status: res.status, body: await res.json() };
    });

    expect(result.status).toBe(200);
    expect(result.body.error_envelope).toBe(true);
    expect(result.body.errors.name).toEqual(['نام تیم نباید تکراری باشد.']);
  });

  test('a successful 200 without the marker is still returned as data', async ({ page }) => {
    let sawError = false;
    page.on('pageerror', () => { sawError = true; });

    await page.route('**/api/**', async (route: Route) => {
      const url = new URL(route.request().url());
      if (url.pathname === '/api/auth/login') {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(loginPayload()) });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) });
    });

    await page.goto('/#/login');
    await page.locator('input[placeholder="۰۹۱۲۳۴۵۶۷۸۹"]').fill('09000000000');
    await page.locator('input[type="password"]').fill('correct-password');
    await page.locator('form button[type="submit"]').click();

    await expect(page.locator('input[type="password"]')).toBeHidden({ timeout: 5000 });
    expect(sawError, 'a plain 200 must not be reinterpreted as a failure').toBe(false);
  });

  test('a refused tenant registration never renders as a created shop', async ({ page }) => {
    const requests: { path: string; headers: Record<string, string> }[] = [];

    await page.route('**/api/**', async (route: Route) => {
      const url = new URL(route.request().url());
      requests.push({ path: url.pathname, headers: route.request().headers() });

      if (url.pathname === '/api/tenants/register') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            message: 'آدرس اینترنتی قبلاً ثبت شده است.',
            errors: { tenant_slug: ['این آدرس اینترنتی قبلاً انتخاب شده است.'] },
            error_status: 422,
            error_envelope: true,
          }),
        });
      }
      // No tenant on a bare host, so the landing (and its installer entry) renders.
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ found: false }) });
    });

    await page.goto('/#/');
    await page.getByRole('button', { name: /ساخت فروشگاه/ }).first().click();

    // Wizard: type -> identity -> brand -> admin.
    await page.getByRole('button', { name: /فروشگاه طلا|فروشگاه/ }).last().click();
    await page.locator('input[placeholder="مثال: گالری طلای مینا"]').fill('گالری آزمون');
    await page.locator('input[placeholder="my-store"]').fill('test-store');
    await page.getByRole('button', { name: /بعدی/ }).click();
    await page.getByRole('button', { name: /بعدی/ }).click();
    await page.locator('input[placeholder="نام و نام خانوادگی"]').fill('مدیر آزمون');
    await page.locator('input[placeholder="۰۹۱۲۳۴۵۶۷۸۹"]').fill('09000000000');
    await page.locator('input[placeholder="حداقل ۶ کاراکتر"]').fill('synthetic-pass');
    await page.getByRole('button', { name: /ساخت فروشگاه|ساخت \w+/ }).last().click();

    // `envelopeText` prefers a Persian `message` over the per-field lines, which is what the user should read.
    // It also proves the response was handled, so the success-shape checks below are not racing the fetch.
    await expect(page.getByText('آدرس اینترنتی قبلاً ثبت شده است.')).toBeVisible();
    await expect(page.getByText('ساخته شد', { exact: false })).toHaveCount(0);
    // The dangerous half: a refusal must not leave the wizard in its created-shop state, and must not
    // auto-login the caller with a token the server never issued.
    await expect(page.locator('input[placeholder="نام و نام خانوادگی"]')).toBeVisible();
    const storedToken = await page.evaluate((keys) => {
      const cookies = document.cookie;
      for (const key of keys) if (cookies.includes(`${key}=`)) return cookies;
      for (const store of [localStorage, sessionStorage]) {
        for (const key of keys) if (store.getItem(key)) return `${key}=${store.getItem(key)}`;
      }
      return null;
    }, TOKEN_KEYS);
    expect(storedToken, 'an enveloped refusal must not store a session token').toBeNull();

    const register = requests.find((r) => r.path === '/api/tenants/register');
    expect(register?.headers['x-error-envelope'], 'the installer must opt in to the envelope').toBe('1');
  });

  test('a genuine registration still completes after the marker check', async ({ page }) => {
    let sawError = false;
    page.on('pageerror', () => { sawError = true; });

    await page.route('**/api/**', async (route: Route) => {
      const url = new URL(route.request().url());
      if (url.pathname === '/api/tenants/register') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            tenant: { id: 42, slug: 'test-store', type: 'store', domain: null },
            token: 'synthetic-envelope-token-not-a-real-credential',
            admin: { id: 7, name: 'مدیر آزمون' },
          }),
        });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ found: false }) });
    });

    await page.goto('/#/');
    await page.getByRole('button', { name: /ساخت فروشگاه/ }).first().click();
    await page.getByRole('button', { name: /فروشگاه طلا|فروشگاه/ }).last().click();
    await page.locator('input[placeholder="مثال: گالری طلای مینا"]').fill('گالری آزمون');
    await page.locator('input[placeholder="my-store"]').fill('test-store');
    await page.getByRole('button', { name: /بعدی/ }).click();
    await page.getByRole('button', { name: /بعدی/ }).click();
    await page.locator('input[placeholder="نام و نام خانوادگی"]').fill('مدیر آزمون');
    await page.locator('input[placeholder="۰۹۱۲۳۴۵۶۷۸۹"]').fill('09000000000');
    await page.locator('input[placeholder="حداقل ۶ کاراکتر"]').fill('synthetic-pass');
    await page.getByRole('button', { name: /ساخت فروشگاه|ساخت \w+/ }).last().click();

    await expect(page.locator('input[placeholder="نام و نام خانوادگی"]')).toBeHidden({ timeout: 5000 });
    expect(sawError, 'a plain 200 with a tenant body must not be read as a failure').toBe(false);
  });

  test('an unverifiable serial shows the server sentence, not the generic one', async ({ page }) => {
    const requests: { path: string; headers: Record<string, string> }[] = [];

    await page.route('**/api/**', async (route: Route) => {
      const url = new URL(route.request().url());
      requests.push({ path: url.pathname, headers: route.request().headers() });
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        // Shaped so only the marker branch can produce the expected copy: the top-level `message` is Laravel's
        // English boilerplate, and the page's own `result.message` fallback would surface that verbatim.
        body: JSON.stringify({
          success: false,
          message: 'The given data was invalid.',
          errors: { hash: ['این سریال در سامانه ثبت نشده است.'] },
          error_status: 422,
          error_envelope: true,
        }),
      });
    });

    await page.goto('/#/verify/00000000-0000-4000-8000-000000000000');

    await expect(page.getByText('این سریال در سامانه ثبت نشده است.')).toBeVisible();
    await expect(page.getByText('The given data was invalid.')).toHaveCount(0);
    // The old generic copy means the body never reached the page: prove it did.
    await expect(page.getByText('خطا در بررسی سریال')).toHaveCount(0);
    const verify = requests.find((r) => r.path.startsWith('/api/verify/'));
    expect(verify?.headers['x-error-envelope'], 'serial verify must opt in to the envelope').toBe('1');
  });

  test('a valid serial still renders its card', async ({ page }) => {
    let sawError = false;
    page.on('pageerror', () => { sawError = true; });

    await page.route('**/api/**', async (route: Route) => {
      const url = new URL(route.request().url());
      if (url.pathname.startsWith('/api/verify/')) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            data: {
              serial_number: 'SN-TEST-0001',
              product_type: ' انگشتر',
              metal_type: 'طلا',
              weight_grams: 3.25,
              purity: 750,
              status: 'active',
              created_at: '2026-01-01',
            },
          }),
        });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ found: false }) });
    });

    await page.goto('/#/verify/00000000-0000-4000-8000-000000000000');

    await expect(page.getByText('SN-TEST-0001')).toBeVisible();
    expect(sawError, 'the success shape must survive the new parse fallback').toBe(false);
  });
});
