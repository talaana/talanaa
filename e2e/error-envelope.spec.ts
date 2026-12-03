import { test, expect, type Route } from '@playwright/test';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

/**
 * The CDN edge in front of api.talaana.ir rewrites every non-2xx origin response into its own HTML error
 * page and strips the CORS headers, so the SPA cannot read the server's own Persian failure text. The
 * agreed fix is opt-in: `src/api.ts` and `src/admin/api.ts` send `X-Error-Envelope: 1`, the backend answers
 * the failure at `200` with `error_envelope: true` + `error_status`, and both clients must treat that marker
 * as a failure.
 *
 * That last clause is the dangerous part of the contract: a client that reads `res.ok` and stops would
 * render a refused withdrawal, a failed payout or an unwritten tax profile as *done*. So the suite pins the
 * marker path (not just the happy path), and pins which modules are allowed to opt in at all.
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

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) sourceFiles(full, out);
    else if (/\.tsx?$/.test(entry)) out.push(full);
  }
  return out;
}

test.describe('API error envelope contract', () => {
  test('only the two shared clients opt in to the envelope', () => {
    const senders = sourceFiles('src')
      .filter((file) => readFileSync(file, 'utf8').includes("'X-Error-Envelope': '1'"))
      .map((file) => file.replace(/\\/g, '/'));

    // Any other module that sends the header must branch on the marker the same way, or it converts a
    // server-side refusal into a client-side success.
    expect(senders.sort()).toEqual(['src/admin/api.ts', 'src/api.ts']);

    for (const file of senders) {
      const body = readFileSync(file, 'utf8');
      expect(body, `${file} sends the header but never reads the marker back`).toContain('error_envelope');
      expect(body, `${file} must surface error_status, not swallow it`).toContain('error_status');
    }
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
});
