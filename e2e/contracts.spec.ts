import { test as base, expect, type Page, type Request } from '@playwright/test';

const tenant = {
  id: 917, slug: 'fixture-store', name: 'فروشگاه آزمایشی', type: 'store',
  domain: null, logo: null, brand_color: '#ca8a04', silver_tab_color: null, settings: {},
};
const token = 'synthetic-browser-token-not-a-real-credential';
const phone = '09000000000';
const currentPassword = 'Synthetic-current-001!';
const newPassword = 'Synthetic-new-002!';
const permissions = ['admin.access', 'products.manage'];
const authContext = {
  type: 'user', role: 'admin', roles: ['admin'], permissions, is_superadmin: false,
};
const user = { id: 917, name: 'کاربر آزمایشی', phone };
const originalDescription = 'توضیحات محصول که باید هنگام تغییر نام حفظ شود.';

interface ProductFixture {
  id: number;
  title: string;
  category_id: number;
  seller_id: null;
  metal: 'gold';
  /** `decimal:4` reaches the browser as a string; a seeded fixture may still be a number. */
  weight: number | string;
  wage_percentage: number;
  tax_percentage: number;
  is_active: boolean;
  description?: string | null;
  calculated_price?: { final_price?: number | null; raw_gold?: number } | null;
}

// R77: this is what `AgentTemplateController::index()` really serializes — the `agent_templates` row with its
// `template_agents` and `template_rooms` children. The plan's `schema_version`/`skills`/`presets`/`requirements`/
// `outcomes`/`setup_minutes`/`is_default` and the room `purpose` are OpenMausBot *package* fields the server has
// never emitted, and its `release` — a real column, which the page renders and `validateTemplate` requires to be
// semver — was missing. A fixture may not prove a document shape the backend cannot produce.
interface AgentTemplateFixture {
  id: number; tenant_id: number | null; package_id: string; name: string; tagline: string; summary: string;
  category: string; release: string; status: 'draft' | 'published' | 'archived'; leader_agent_key: string | null;
  created_by: number | null; created_at: string; updated_at: string;
  agents: { key: string; name: string; title: string | null; description: string | null; soul: string | null;
    color: string; mascot_expression: string | null; sort_order: number; playbooks: never[] }[];
  rooms: { key: string; name: string; bulletin: string | null; members: string[]; responder_kind: string;
    responder_agent_key: string | null; sort_order: number }[];
}

interface AgentTeamFixture {
  id: number; tenant_id: number; tenant_slug: string; tenant_name: string; package_id: string;
  template_name: string | null; status: 'provisioning' | 'ready' | 'failed' | 'offboarded'; bots: number;
  last_error: string | null; updated_at: string | null;
}

interface PersonFixture { id: number; name: string; phone: string | null; email: string | null }

/** What `GET /api/admin/users` answers for one store: `paginate(20)`'s pages in order, plus the two flat keys the
 *  people modal follows. `total`/`lastPage` stay null when the rows themselves should decide. */
interface PeopleFixture { pages: PersonFixture[][]; total: number | null; lastPage: number | null }

/** The three stores the panel is offered: 917 is the session's own store, 918 the underscore slug (R46) with a
 *  retryable failed row, 919 the corrupt legacy row the slug guard exists for. */
const stores = [
  { id: tenant.id, name: tenant.name, slug: tenant.slug, type: 'store', users_count: 2 },
  { id: 918, name: 'طلافروشی زیرخط', slug: 'gold_shop', type: 'store', users_count: 1 },
  { id: 919, name: 'طلافروشی قدیمی', slug: 'gold shop', type: 'store', users_count: 1 },
];

function agentTemplate(overrides: Partial<AgentTemplateFixture> = {}): AgentTemplateFixture {
  return {
    id: 71, tenant_id: null, package_id: 'talana-gold-team', name: 'تیم طلای طلانا',
    tagline: 'قیمت، فاکتور و انبار', summary: 'هفت متخصص برای یک صنف.', category: 'gold', release: '1.0.0',
    status: 'published', leader_agent_key: 'gold-valuator', created_by: null,
    created_at: '2026-11-09T10:00:00+03:30', updated_at: '2026-11-09T10:00:00+03:30',
    agents: [{ key: 'gold-valuator', name: 'ارزیاب طلا', title: 'ارزیاب', description: null,
      soul: 'فقط وزن و عیار را می‌گوید.', color: 'yellow', mascot_expression: null, sort_order: 0, playbooks: [] }],
    rooms: [{ key: 'checkout', name: 'پیشخوان', bulletin: null, members: ['gold-valuator'],
      responder_kind: 'agent', responder_agent_key: 'gold-valuator', sort_order: 0 }],
    ...overrides,
  };
}

function agentTeam(overrides: Partial<AgentTeamFixture> = {}): AgentTeamFixture {
  return {
    id: 2, tenant_id: tenant.id, tenant_slug: tenant.slug, tenant_name: tenant.name,
    package_id: 'talana-gold-team', template_name: 'تیم طلای طلانا', status: 'ready', bots: 1,
    last_error: null, updated_at: '2026-11-09T10:05:00+03:30',
    ...overrides,
  };
}

const through = (from: number, to: number): number[] => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const personRows = (ids: number[]): PersonFixture[] => ids.map((id) => ({
  id, name: `کاربر ${id}`, phone: `0935${String(1000000 + id)}`, email: null,
}));
const crowd = (count: number): PersonFixture[][] => {
  const rows = personRows(through(1, count));
  const pages: PersonFixture[][] = [];
  for (let start = 0; start < rows.length; start += 20) pages.push(rows.slice(start, start + 20));
  return pages;
};

function product(overrides: Partial<ProductFixture> = {}): ProductFixture {
  return {
    id: 71, title: 'محصول آزمایشی', category_id: 7, seller_id: null,
    metal: 'gold', weight: 2.5, wage_percentage: 8, tax_percentage: 9,
    is_active: true, description: originalDescription,
    calculated_price: { final_price: 12345678, raw_gold: 10000000 },
    ...overrides,
  };
}

interface ApiFixture {
  products: ProductFixture[];
  loginRequests: Request[];
  passwordRequests: Request[];
  productUpdates: Request[];
  expectedHttpErrors: number;
  superadmin: boolean;
  agentTemplates: AgentTemplateFixture[];
  agentTeams: AgentTeamFixture[];
  people: PeopleFixture;
  /** The arm a removal answers in: 200 complete, 422 bad slug, 502/503 half-states (R65). */
  revokeAnswer: { status: number; body: Record<string, unknown> };
  provisionRequests: Request[];
  pairingRequests: Request[];
  revokeRequests: Request[];
  templateUpdates: Request[];
  usersRequests: Request[];
  /** R89: every agent-plane request, so "this viewer asked for nothing" is a number, not a hope. */
  agentRequests: Request[];
  dialogMessages: string[];
}

const test = base.extend<{ apiFixture: ApiFixture }>({
  apiFixture: [async ({ context, baseURL }, use) => {
    const fixture: ApiFixture = {
      products: [product()], loginRequests: [], passwordRequests: [], productUpdates: [], expectedHttpErrors: 0,
      superadmin: false,
      agentTemplates: [agentTemplate()],
      agentTeams: [
        agentTeam({ id: 1, tenant_id: 918, tenant_slug: 'gold_shop', tenant_name: 'طلافروشی زیرخط', status: 'failed', bots: 0, last_error: 'بات هیچ ایجنتی برای این تیم نساخت.', updated_at: '2026-11-09T10:00:00+03:30' }),
        agentTeam({ id: 2 }),
      ],
      people: {
        pages: [[{ id: 42, name: 'علی رضایی', phone: '09350000002', email: null }, { id: 43, name: 'مریم نادری', phone: null, email: 'm@example.invalid' }]],
        total: null, lastPage: null,
      },
      revokeAnswer: { status: 200, body: { address: `u42@t-${tenant.slug}.talana.local`, revoked: 2, detached: true, session_ids: ['s1', 's2'] } },
      provisionRequests: [], pairingRequests: [], revokeRequests: [], templateUpdates: [], usersRequests: [],
      agentRequests: [], dialogMessages: [],
    };
    const errors: string[] = [];
    const unexpectedRequests: string[] = [];
    const blocked = new Set<string>();
    // R89: the old `Set` could only ever swallow a 422, so the 502 and 503 arms this suite now intends pushed into
    // `errors` and failed the run for a reason that had nothing to do with the product. Record the status per URL.
    const expectedErrors = new Map<string, number>();
    const expectError = (request: Request, status: number) => { expectedErrors.set(request.url(), status); };
    context.on('page', page => {
      page.on('pageerror', error => errors.push(error.message));
      page.on('console', message => {
        if (message.type() !== 'error') return;
        const url = message.location().url;
        if (blocked.has(url) && message.text().startsWith('Failed to load resource:')) return;
        const expected = expectedErrors.get(url);
        if (expected !== undefined && message.text().startsWith(`Failed to load resource: the server responded with a status of ${expected}`)) {
          fixture.expectedHttpErrors++;
          return;
        }
        errors.push(message.text());
      });
    });
    await context.routeWebSocket('**/*', socket => {
      if (new URL(socket.url()).origin === baseURL?.replace(/^http/, 'ws')) socket.connectToServer();
      else socket.close();
    });
    await context.route('**/*', async route => {
      const request = route.request();
      const url = new URL(request.url());
      // Only this dedicated Vite origin may reach the network, never backend :8000 or remote fonts.
      if (url.origin !== baseURL) {
        blocked.add(request.url());
        if (request.resourceType() === 'stylesheet') {
          return route.fulfill({ contentType: 'text/css', body: '' });
        }
        return route.abort('blockedbyclient');
      }
      if (!url.pathname.startsWith('/api/')) return route.continue();

      const endpoint = `${request.method()} ${url.pathname}`;
      const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
      if (endpoint === 'GET /api/tenants/resolve') {
        return json({ found: url.searchParams.get('slug') === tenant.slug, tenant });
      }
      if (endpoint === 'POST /api/auth/login') {
        fixture.loginRequests.push(request);
        return json({ token, user, ...authContext });
      }
      // Market prices are public data and are fetched before a session is resolved.
      if (endpoint === 'GET /api/prices/current') {
        return json({ gold_18k: 9000000, silver_999: 200000 });
      }
      if (endpoint === 'GET /api/prices/history') {
        return json([{ date: '2026-12-03', price: 9000000 }]);
      }
      // R82: a real superadmin has no tenant context — `AdminPanel.tsx:65` calls `setAdminTenant(null)` and
      // `api.ts:44-45` then sends no `X-Tenant` header — so the gate may tolerate a missing header only while the
      // fixture says the session is superadmin. `fixture.superadmin` defaults to false, which keeps the stricter
      // gate for the F006/F007 store-admin sessions, and invents no superadmin-with-a-tenant pairing.
      const tenantHeader = request.headers()['x-tenant'];
      const tenantHeaderOk = tenantHeader === String(tenant.id) || (fixture.superadmin && tenantHeader === undefined);
      if (request.headers()['authorization'] !== `Bearer ${token}` || !tenantHeaderOk) {
        unexpectedRequests.push(`Missing synthetic auth/tenant headers: ${endpoint}`);
        return json({ message: 'Synthetic authentication required' }, 401);
      }
      switch (endpoint) {
        case 'GET /api/auth/profile': return json({ user, ...authContext });
        case 'GET /api/auth/permissions': return json(authContext);
        case 'GET /api/transactions': return json({ data: [] });
        case 'GET /api/categories':
        case 'GET /api/banners': return json([]);
        // R82: `tenant: null` on the superadmin branch is the honest shape; R81: this is the endpoint the panel
        // really reads `is_superadmin` from (`AdminPanel.tsx:56` -> `api.ts:98`).
        case 'GET /api/admin/dashboard/permissions': return json({ ...authContext, is_superadmin: fixture.superadmin, tenant: fixture.superadmin ? null : tenant });
        case 'GET /api/admin/dashboard/stats':
          return json({ total_users: 1, total_tenants: 1, total_transactions: 0, total_revenue: 0 });
        case 'GET /api/admin/categories': return json({ data: [{ id: 7, name: 'دسته آزمایشی', metal: 'gold' }] });
        case 'GET /api/admin/products': return json({ data: fixture.products });
        case 'GET /api/admin/tenants':
          // `gold_shop` proves the guard does not tighten past the bot's own rule: Talana creates underscore
          // slugs all the time and they must stay provisionable. `gold shop` is the corrupt legacy row the
          // guard exists for — a space is something ENTRY refuses to store, so no request may be sent for it.
          return json(stores);
        case 'GET /api/admin/users': {
          fixture.usersRequests.push(request);
          const wanted = Math.max(1, Number(url.searchParams.get('page') || 1));
          const flat = fixture.people.pages.flat();
          const total = fixture.people.total ?? flat.length;
          // R85: `UserController::index` ends in `paginate(20)` and honours no `per_page`, so the answer carries the
          // flat paginator keys the modal follows (R64) — there is no `meta` wrapper in it. `?tenant_id=` is ignored
          // on purpose: the store the list belongs to is settled server-side, and no test reads two at once.
          const lastPage = fixture.people.lastPage ?? Math.max(1, Math.ceil(total / 20));
          return json({
            data: fixture.people.pages[wanted - 1] ?? [], total, last_page: lastPage, per_page: 20,
            current_page: Math.min(wanted, lastPage),
          });
        }
        case 'GET /api/admin/agent-templates':
          fixture.agentRequests.push(request);
          // R77/R85: a bare array, because `index()` answers `response()->json($templates)`.
          return json(fixture.agentTemplates);
        case 'GET /api/admin/agent-templates/71':
          fixture.agentRequests.push(request);
          return json({ template: fixture.agentTemplates[0] });
        case 'POST /api/admin/agent-templates/71/publish':
          fixture.agentRequests.push(request);
          return json({ template: fixture.agentTemplates[0] });
        case 'PUT /api/admin/agent-templates/71': {
          fixture.agentRequests.push(request);
          fixture.templateUpdates.push(request);
          const body = request.postDataJSON();
          // R88: a write changes what the reads answer, or a reload-after-save proves nothing but the mock's hope.
          fixture.agentTemplates = [{ ...fixture.agentTemplates[0], ...body } as AgentTemplateFixture];
          return json({ template: fixture.agentTemplates[0] });
        }
        case 'GET /api/admin/agent-teams':
          fixture.agentRequests.push(request);
          return json({
            teams: fixture.agentTeams,
            templates: fixture.agentTemplates.filter((template) => template.status === 'published')
              .map((template) => ({ id: template.id, package_id: template.package_id, name: template.name, tagline: template.tagline })),
          });
        case 'PUT /api/auth/password': {
          fixture.passwordRequests.push(request);
          const body = request.postDataJSON();
          // Mirror the confirmed validation before checking the current password.
          if (body.new_password_confirmation !== body.new_password) {
            expectError(request, 422);
            return json({ message: 'The new password field confirmation does not match.' }, 422);
          }
          if (body.current_password !== currentPassword) {
            expectError(request, 422);
            return json({ message: 'رمز عبور فعلی اشتباه است.' }, 422);
          }
          return json({ message: 'رمز عبور با موفقیت تغییر کرد.' });
        }
        default: {
          const match = url.pathname.match(/^\/api\/admin\/products\/(\d+)$/);
          if (request.method() === 'PUT' && match) {
            fixture.productUpdates.push(request);
            const id = Number(match[1]);
            fixture.products = fixture.products.map(p => p.id === id ? { ...p, ...request.postDataJSON() } : p);
            return json(fixture.products.find(p => p.id === id));
          }
          // Ordering matters: `pairing` is a POST to `…/agent-teams/pairing`, which the generic `agent-teams`
          // pattern below would also match, so it is dispatched first.
          const agentMatch = url.pathname.match(/^\/api\/admin\/tenants\/(\d+)\/(agent-teams|agent-access\/revoke-person)$/);
          const pairingMatch = url.pathname.match(/^\/api\/admin\/tenants\/(\d+)\/agent-teams\/pairing$/);
          if (request.method() === 'POST' && pairingMatch) {
            fixture.pairingRequests.push(request);
            fixture.agentRequests.push(request);
            return json({ id: 'p1', code: 'K7QF-3MBP', inviteUrl: 'openmaus://pair?t=synthetic', expiresAt: Date.now() + 600_000, address: `u42@t-${tenant.slug}.talana.local` });
          }
          if (request.method() === 'POST' && agentMatch && agentMatch[2] === 'agent-teams') {
            fixture.provisionRequests.push(request);
            fixture.agentRequests.push(request);
            const tenantId = Number(agentMatch[1]);
            const packageId = request.postDataJSON().package_id;
            const store = stores.find((row) => row.id === tenantId) ?? stores[0];
            // R88: mirroring `openRow()` (firstOrNew) plus `provision()` writing `status = 'ready'`, a retry reuses
            // the store's row of that package instead of adding a second one. Appending would leave the card
            // reporting `failed · بات هیچ ایجنتی برای این تیم نساخت.` next to a `ready` badge of the same package —
            // a state the backend cannot produce, and one the shelf test would then be proving nothing about.
            let row = fixture.agentTeams.find((team) => team.tenant_id === tenantId && team.package_id === packageId);
            if (row) {
              row.status = 'ready'; row.bots = 1; row.last_error = null; row.updated_at = '2026-11-09T11:00:00+03:30';
            } else {
              row = agentTeam({ id: fixture.agentTeams.length + 1, tenant_id: store.id, tenant_slug: store.slug, tenant_name: store.name, package_id: packageId });
              fixture.agentTeams.push(row);
            }
            return json({ team: { id: row.id, tenant_id: tenantId, package_id: packageId, status: 'ready', bot_ids: { 'gold-valuator': 'b1' } } }, 201);
          }
          if (request.method() === 'POST' && agentMatch && agentMatch[2] === 'agent-access/revoke-person') {
            fixture.revokeRequests.push(request);
            fixture.agentRequests.push(request);
            const { status, body } = fixture.revokeAnswer;
            if (status !== 200) expectError(request, status);
            return json(body, status);
          }
          const offboardMatch = url.pathname.match(/^\/api\/admin\/tenants\/(\d+)\/agent-teams\/([^/]+)$/);
          if (request.method() === 'DELETE' && offboardMatch) {
            fixture.agentRequests.push(request);
            return json({ team: { id: 2, tenant_id: Number(offboardMatch[1]), package_id: offboardMatch[2], status: 'offboarded' } });
          }
          unexpectedRequests.push(endpoint);
          return json({ message: 'No synthetic fixture for this API request' }, 500);
        }
      }
    });
    await use(fixture);
    expect(unexpectedRequests, 'All API requests must use explicit synthetic fixtures').toEqual([]);
    expect(errors, 'Unexpected browser console errors').toEqual([]);
  }, { auto: true }],
});

async function login(page: Page, fixture: ApiFixture) {
  await page.goto('/?tenant=fixture-store#/login');
  await expect(page.getByRole('heading', { name: tenant.name })).toBeVisible();
  await page.getByPlaceholder('۰۹۱۲۳۴۵۶۷۸۹').fill(phone);
  await page.locator('input[type="password"]').fill(currentPassword);
  await page.getByRole('button', { name: `ورود به ${tenant.name}`, exact: true }).click();
  await expect(page.getByRole('button', { name: 'پروفایل', exact: true })).toBeVisible();
  expect(fixture.loginRequests).toHaveLength(1);
  expect(fixture.loginRequests[0].postDataJSON()).toEqual({ phone, password: currentPassword, tenant_slug: tenant.slug });
  const cookies = await page.context().cookies();
  expect(cookies.find(cookie => cookie.name === `talana_token_${tenant.slug}`)?.value).toBe(token);
  const storedContext = cookies.find(cookie => cookie.name === `talana_auth_${tenant.slug}`)?.value;
  expect(JSON.parse(decodeURIComponent(storedContext!))).toEqual(authContext);
}

async function openPasswordForm(page: Page, fixture: ApiFixture) {
  await login(page, fixture);
  await page.getByRole('button', { name: 'پروفایل', exact: true }).click();
  await page.getByText('رمز عبور و امنیت ورود دو مرحله‌ای', { exact: true }).click();
  await expect(page.locator('input[type="password"]')).toHaveCount(3);
}

async function fillPasswordForm(page: Page, current = currentPassword, confirmation = newPassword) {
  const fields = page.locator('input[type="password"]');
  await fields.nth(0).fill(current);
  await fields.nth(1).fill(newPassword);
  await fields.nth(2).fill(confirmation);
}

async function openProducts(page: Page, fixture: ApiFixture) {
  await login(page, fixture);
  await page.getByRole('button', { name: 'پنل مدیریت', exact: true }).click();
  await expect(page).toHaveURL(/#\/(?:admin|tenant|superadmin)\/dashboard$/);
  await expect(page.getByRole('heading', { name: 'داشبورد مدیریت' })).toBeVisible();
  await page.getByRole('button', { name: 'محصولات', exact: true }).click();
  await page.getByRole('button', { name: 'همه محصولات', exact: true }).click();
  await expect(page.getByRole('table')).toBeVisible();
}

async function editProduct(page: Page, title = 'محصول آزمایشی') {
  // Existing edit icon has no accessible name; scope it to the selected product row.
  await page.getByRole('row').filter({ hasText: title }).getByRole('button').first().click();
  await expect(page.getByRole('heading', { name: 'ویرایش محصول' })).toBeVisible();
}

function expectedUpdate(title: string, description: string | null, weight: number = 2.5) {
  return { title, category_id: 7, metal: 'gold', weight, wage_percentage: 8, tax_percentage: 9, description, is_active: true };
}

/** Every destructive action here hides behind a dialog, and Playwright's default dismiss answers `confirm()` with
 *  `false`, so the dialogs are accepted and kept: their order is itself an assertion (R80). */
function acceptDialogs(page: Page, fixture: ApiFixture) {
  page.on('dialog', async (dialog) => {
    fixture.dialogMessages.push(dialog.message());
    await dialog.accept();
  });
}

async function openSuperadminPanel(page: Page, fixture: ApiFixture) {
  fixture.superadmin = true;
  acceptDialogs(page, fixture);
  await login(page, fixture);
  await page.getByRole('button', { name: 'پنل مدیریت', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'داشبورد مدیریت' })).toBeVisible();
}

async function openAgentSection(page: Page, label: 'قالب تیم ایجنت' | 'تیم فروشگاه‌ها') {
  const item = page.getByRole('button', { name: label, exact: true });
  // The group is an accordion, so a second click on its button closes it again: only click it when the sub-items are
  // not on screen yet. Visiting both agent pages in one run is what makes this matter.
  if (!(await item.count())) await page.getByRole('button', { name: 'تیم هوش مصنوعی', exact: true }).click();
  await item.click();
}

/** A store card, found by the slug it prints under its name. */
const card = (page: Page, slug: string) => page.locator('main div.bg-white').filter({ hasText: slug });

/** The people and pairing modals both mount after the store cards, and a card's own offboard button reads
 *  «خارج کردن» too, so a page-wide locator cannot tell a removal from an offboarding. */
const modal = (page: Page) => page.locator('div.fixed.inset-0');
const revokeButtons = (page: Page) => modal(page).getByRole('button', { name: 'خارج کردن', exact: true });
const pairButtons = (page: Page) => modal(page).getByRole('button', { name: 'کد جفت‌شدن', exact: true });

test.describe('Agent tenancy panel contract', () => {
  test('the group opens both pages without borrowing the products accordion', async ({ page, apiFixture }) => {
    await openSuperadminPanel(page, apiFixture);
    await openAgentSection(page, 'قالب تیم ایجنت');
    // R78: the h1 the page really renders (`AgentTemplates.tsx:183`), not the plan's «تیم‌های ایجنت».
    await expect(page.getByRole('heading', { name: 'قالب تیم‌های هوش مصنوعی' })).toBeVisible();
    await expect(page.getByText('تیم طلای طلانا')).toBeVisible();
    // Opening the agents group opened the agents group and nothing else.
    await expect(page.getByRole('button', { name: 'قالب فاکتور', exact: true })).toHaveCount(0);

    await openAgentSection(page, 'تیم فروشگاه‌ها');
    await expect(page.getByRole('heading', { name: 'تیم ایجنت فروشگاه‌ها' })).toBeVisible();
    await expect(page.getByText('ناموفق')).toBeVisible();
    await expect(page.getByText('بات هیچ ایجنتی برای این تیم نساخت.')).toBeVisible();
    // The corrupt legacy slug is explained by the panel's own guard, not by a team row: Task 11 answers 422
    // before any row exists, so a `failed` team carrying a slug error would be a state the backend cannot produce.
    await expect(page.getByText('اسلاگ این فروشگاه نشانی ایجنت نمی‌سازد')).toBeVisible();

    // The products accordion never opened, which is what the ternary fix in Task 17 is for.
    await expect(page.getByRole('button', { name: 'همه محصولات' })).toHaveCount(0);
  });

  test('provisioning posts the package id once, with an idempotency key', async ({ page, apiFixture }) => {
    await openSuperadminPanel(page, apiFixture);
    await openAgentSection(page, 'تیم فروشگاه‌ها');

    // R79: the underscore store, not the session's own store — 917 already holds a `ready` row of the only published
    // template, so its shelf is empty, `choice` is '' and «ساخت تیم» cannot be clicked at all. 918's row is `failed`,
    // which leaves the door open, and it is R46's underscore arm in the same breath.
    const underscore = card(page, 'gold_shop');
    await expect(underscore.getByRole('button', { name: 'ساخت تیم', exact: true })).toBeEnabled();
    await underscore.getByRole('button', { name: 'ساخت تیم', exact: true }).click();
    await expect.poll(() => apiFixture.provisionRequests.length).toBe(1);
    expect(apiFixture.provisionRequests[0].postDataJSON()).toEqual({ package_id: 'talana-gold-team' });
    expect(apiFixture.provisionRequests[0].headers()['idempotency-key']).toMatch(/^tax-[a-z0-9]+-[a-z0-9]+$/);
    expect(apiFixture.provisionRequests[0].url()).toContain('/api/admin/tenants/918/agent-teams');

    // R67: the build that just succeeded took its template off the shelf, so the box now says so and the value it
    // would POST and the option it shows are one expression again.
    await expect(underscore.locator('select')).toHaveValue('');
    await expect(underscore.locator('select')).toHaveText('قالب آماده‌ای نیست');
    await expect(underscore.getByRole('button', { name: 'ساخت تیم', exact: true })).toBeDisabled();

    // A space is something ENTRY refuses to store, so the guard greys the button out instead of sending it.
    const legacy = card(page, 'gold shop');
    await expect(legacy.getByRole('button', { name: 'ساخت تیم', exact: true })).toBeDisabled();
    await legacy.getByRole('button', { name: 'ساخت تیم', exact: true }).click({ force: true });
    expect(apiFixture.provisionRequests).toHaveLength(1);
  });

  test('a pairing code is minted for one person and shown to the operator', async ({ page, apiFixture }) => {
    await openSuperadminPanel(page, apiFixture);
    await openAgentSection(page, 'تیم فروشگاه‌ها');
    await page.getByRole('button', { name: 'دسترسی نفرات', exact: true }).click();
    await expect(page.getByText('علی رضایی')).toBeVisible();
    await pairButtons(page).first().click();
    await expect.poll(() => apiFixture.pairingRequests.length).toBe(1);
    expect(apiFixture.pairingRequests[0].postDataJSON()).toEqual({ package_id: 'talana-gold-team', user_id: 42 });
    // No vault on this route, so no key either: a replayed credential is the thing R48's answer cannot afford.
    expect(apiFixture.pairingRequests[0].headers()['idempotency-key']).toBeUndefined();
    await expect(page.getByText('K7QF-3MBP', { exact: true })).toBeVisible();
    await expect(page.getByText('u42@t-fixture-store.talana.local', { exact: true })).toBeVisible();
    // R92: capping the card must not move a dialog that fits. The people list is still mounted behind this one, so
    // the locator names the overlay that carries the code; the two gaps are then compared, not eyeballed.
    const pairingCard = modal(page).filter({ hasText: 'K7QF-3MBP' }).locator('div.rounded-2xl');
    const box = await pairingCard.boundingBox();
    const viewport = page.viewportSize();
    expect(box).not.toBeNull();
    expect(viewport).not.toBeNull();
    expect(Math.abs(box!.y - (viewport!.height - box!.y - box!.height))).toBeLessThanOrEqual(2);
  });

  test('removing a person asks once and reports the sessions revoked', async ({ page, apiFixture }) => {
    await openSuperadminPanel(page, apiFixture);
    await openAgentSection(page, 'تیم فروشگاه‌ها');
    await page.getByRole('button', { name: 'دسترسی نفرات', exact: true }).click();
    await revokeButtons(page).first().click();
    await expect.poll(() => apiFixture.revokeRequests.length).toBe(1);
    expect(apiFixture.revokeRequests[0].postDataJSON()).toEqual({ user_id: 42 });
    expect(apiFixture.revokeRequests[0].headers()['idempotency-key']).toBeUndefined();
    // R80: two dialogs in order — the confirm names the person, the alert carries the answer's own report and no name.
    await expect.poll(() => apiFixture.dialogMessages.length).toBe(2);
    expect(apiFixture.dialogMessages[0]).toContain('علی رضایی');
    expect(apiFixture.dialogMessages.at(-1)).toContain('۲ نشست باطل شد');
    expect(apiFixture.dialogMessages.join('\n')).toContain('نشست');
    // R72: the arm that completed drops its row.
    await expect(revokeButtons(page)).toHaveCount(1);
  });

  test('saving a template edit posts the whole document the exporter reads', async ({ page, apiFixture }) => {
    await openSuperadminPanel(page, apiFixture);
    await openAgentSection(page, 'قالب تیم ایجنت');
    await page.getByRole('button', { name: 'ویرایش', exact: true }).click();
    // The plan's `getByPlaceholder('یک جمله‌ای که مشتری می‌خواند')` is not a placeholder the page renders; the tagline
    // is the field whose label is «شعار کوتاه» (`AgentTemplates.tsx:261-263`).
    await page.getByLabel('شعار کوتاه').fill('قیمت، فاکتور، انبار');
    await page.getByRole('button', { name: 'ذخیره', exact: true }).click();
    await expect.poll(() => apiFixture.templateUpdates.length).toBe(1);
    const body = apiFixture.templateUpdates[0].postDataJSON();
    expect(body).toMatchObject({
      id: 71, package_id: 'talana-gold-team', name: 'تیم طلای طلانا', release: '1.0.0',
      status: 'published', leader_agent_key: 'gold-valuator',
    });
    expect(body.rooms[0].members).toEqual(['gold-valuator']);
    expect(body.rooms[0]).not.toHaveProperty('membersText');
    await expect.poll(() => apiFixture.agentTemplates[0].tagline).toBe('قیمت، فاکتور، انبار');
    await expect(page.getByText('قیمت، فاکتور، انبار')).toBeVisible();
  });

  test('a 21-person store is read in two pages with the boundary row once', async ({ page, apiFixture }) => {
    // R64 (the flat keys drive the follow), R68 (a row that comes back on both pages is one person) and R74 (a
    // complete list says nothing about being incomplete) — and only this shape proves the three together.
    apiFixture.people = { pages: [personRows(through(1, 20)), personRows([20, 21])], total: 21, lastPage: 2 };
    await openSuperadminPanel(page, apiFixture);
    await openAgentSection(page, 'تیم فروشگاه‌ها');
    await page.getByRole('button', { name: 'دسترسی نفرات', exact: true }).click();
    await expect.poll(() => apiFixture.usersRequests.length).toBe(2);
    expect(apiFixture.usersRequests[1].url()).toContain('tenant_id=917&page=2');
    await expect(pairButtons(page)).toHaveCount(21);
    await expect(page.getByText('نفر خوانده شد')).toHaveCount(0);
  });

  test('a 101-person store stops at five pages and says what it read', async ({ page, apiFixture }) => {
    apiFixture.people = { pages: crowd(101), total: 101, lastPage: 6 };
    await openSuperadminPanel(page, apiFixture);
    await openAgentSection(page, 'تیم فروشگاه‌ها');
    await page.getByRole('button', { name: 'دسترسی نفرات', exact: true }).click();
    // `Math.min(lastPage, 5)` is the bound (R44), so page 6 is never asked for.
    await expect.poll(() => apiFixture.usersRequests.length).toBe(5);
    await expect(pairButtons(page)).toHaveCount(100);
    const note = page.getByText('نفر خوانده شد');
    await expect(note).toHaveText('فهرست کامل نیست: ۱۰۰ از ۱۰۱ نفر خوانده شد');
    // R75a: the amber line must not send the operator to the «کاربران» page for a tail that page cannot show either.
    await expect(note).not.toContainText('کاربران');
  });

  test('a completed removal on the truncated store drops its row and moves both counts', async ({ page, apiFixture }) => {
    apiFixture.people = { pages: crowd(101), total: 101, lastPage: 6 };
    apiFixture.revokeAnswer = { status: 200, body: { address: 'u1@t-fixture-store.talana.local', revoked: 0, detached: true, session_ids: [] } };
    await openSuperadminPanel(page, apiFixture);
    await openAgentSection(page, 'تیم فروشگاه‌ها');
    await page.getByRole('button', { name: 'دسترسی نفرات', exact: true }).click();
    await expect.poll(() => apiFixture.usersRequests.length).toBe(5);
    // R92: row 1 of a 100-row list has to be reachable. The overlay used to centre a card with no max-height and no
    // scroll container, so its head sat above the viewport and nothing could be clicked there; the first row is now
    // the point, and the identity below is what proves the click landed on the person the operator sees.
    await revokeButtons(page).first().click();
    await expect.poll(() => apiFixture.revokeRequests.length).toBe(1);
    expect(apiFixture.revokeRequests[0].postDataJSON()).toEqual({ user_id: 1 });
    await expect.poll(() => apiFixture.dialogMessages.length).toBe(2);
    // R86: the count rides in Persian digits, the file's own convention for a count inside an RTL sentence.
    expect(apiFixture.dialogMessages.at(-1)).toContain('۰ نشست باطل شد');
    // R72 + R75b: the row goes, and both counts move by one together — the unread tail itself did not shrink.
    await expect(revokeButtons(page)).toHaveCount(99);
    await expect(modal(page).getByText('کاربر 1', { exact: true })).toHaveCount(0);
    await expect(page.getByText('نفر خوانده شد')).toHaveText('فهرست کامل نیست: ۹۹ از ۱۰۰ نفر خوانده شد');
  });

  test('a 422 bad slug says nothing was cut and asks for no retry', async ({ page, apiFixture }) => {
    // R87: the people button gates on `readyTeam()` only, never on `usableSlug`, so a space-slug store that really
    // does hold a ready row can still reach a removal — which is the arm where Task 11 refuses before the bot is ever
    // called. R65: an answer carrying no session claim may state neither a count nor a re-run.
    apiFixture.agentTeams = [...apiFixture.agentTeams, agentTeam({ id: 3, tenant_id: 919, tenant_slug: 'gold shop', tenant_name: 'طلافروشی قدیمی' })];
    apiFixture.revokeAnswer = { status: 422, body: { message: 'اسلاگ این فروشگاه نشانی ایجنت نمی‌سازد.', detached: false } };
    await openSuperadminPanel(page, apiFixture);
    await openAgentSection(page, 'تیم فروشگاه‌ها');
    await card(page, 'gold shop').getByRole('button', { name: 'دسترسی نفرات', exact: true }).click();
    await revokeButtons(page).first().click();
    await expect.poll(() => apiFixture.revokeRequests.length).toBe(1);
    expect(apiFixture.revokeRequests[0].url()).toContain('/api/admin/tenants/919/agent-access/revoke-person');
    await expect.poll(() => apiFixture.dialogMessages.length).toBe(2);
    const answer = apiFixture.dialogMessages.at(-1)!;
    expect(answer).toContain('اسلاگ این فروشگاه نشانی ایجنت نمی‌سازد.');
    expect(answer).toContain('هیچ عضویتی قطع نشد');
    expect(answer).not.toContain('نشست');
    expect(answer).not.toContain('دوباره بزنید');
    // Nothing was cut, so the person stays where the operator can act on it again.
    await expect(revokeButtons(page)).toHaveCount(2);
    await expect.poll(() => apiFixture.expectedHttpErrors).toBe(1);
  });

  test('a 502 keeps the count it reported and the retry it asks for', async ({ page, apiFixture }) => {
    apiFixture.revokeAnswer = { status: 502, body: { message: 'بات این درخواست را انجام نداد.', detached: true, revoked: 1, session_ids: ['s1'] } };
    await openSuperadminPanel(page, apiFixture);
    await openAgentSection(page, 'تیم فروشگاه‌ها');
    await page.getByRole('button', { name: 'دسترسی نفرات', exact: true }).click();
    await revokeButtons(page).first().click();
    await expect.poll(() => apiFixture.revokeRequests.length).toBe(1);
    await expect.poll(() => apiFixture.dialogMessages.length).toBe(2);
    // R47: the half-state's counts come out of `e.body`, they do not drown under the server's single line.
    const answer = apiFixture.dialogMessages.at(-1)!;
    expect(answer).toContain('بات این درخواست را انجام نداد.');
    expect(answer).toContain('۱ نشست باطل شد');
    expect(answer).toContain('دوباره بزنید');
    await expect(revokeButtons(page)).toHaveCount(2);
    await expect.poll(() => apiFixture.expectedHttpErrors).toBe(1);
  });

  test('a 503 reports zero revoked sessions and keeps the row', async ({ page, apiFixture }) => {
    apiFixture.revokeAnswer = { status: 503, body: { message: 'بات در دسترس نیست.', detached: true, revoked: 0, session_ids: [] } };
    await openSuperadminPanel(page, apiFixture);
    await openAgentSection(page, 'تیم فروشگاه‌ها');
    await page.getByRole('button', { name: 'دسترسی نفرات', exact: true }).click();
    await revokeButtons(page).first().click();
    await expect.poll(() => apiFixture.revokeRequests.length).toBe(1);
    await expect.poll(() => apiFixture.dialogMessages.length).toBe(2);
    // Same arm as the 502 by R65's gate (`Array.isArray(session_ids)`), so the zero has to be said out loud: a
    // `detached: true` with no count reads as "signed out of everything" when sessions are still alive.
    const answer = apiFixture.dialogMessages.at(-1)!;
    expect(answer).toContain('بات در دسترس نیست.');
    expect(answer).toContain('۰ نشست باطل شد');
    expect(answer).toContain('دوباره بزنید');
    await expect(revokeButtons(page)).toHaveCount(2);
    await expect.poll(() => apiFixture.expectedHttpErrors).toBe(1);
  });

  test('room members typed with commas survive the keystrokes and the save', async ({ page, apiFixture }) => {
    await openSuperadminPanel(page, apiFixture);
    await openAgentSection(page, 'قالب تیم ایجنت');
    await page.getByRole('button', { name: 'ویرایش', exact: true }).click();
    const members = page.getByPlaceholder('عضوها، با کاما');
    // R53: the box starts from the stored array joined with ', ' and parses only at save.
    await expect(members).toHaveValue('gold-valuator');
    await members.fill('');
    await members.pressSequentially('gold-valuator, invoice-clerk', { delay: 20 });
    await expect(members).toHaveValue('gold-valuator, invoice-clerk');
    await page.getByRole('button', { name: 'ذخیره', exact: true }).click();
    await expect.poll(() => apiFixture.templateUpdates.length).toBe(1);
    expect(apiFixture.templateUpdates[0].postDataJSON().rooms[0].members).toEqual(['gold-valuator', 'invoice-clerk']);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByText('در حال بارگذاری پنل مدیریت...')).toBeHidden({ timeout: 15000 });
    await openAgentSection(page, 'قالب تیم ایجنت');
    await page.getByRole('button', { name: 'ویرایش', exact: true }).click();
    await expect(page.getByPlaceholder('عضوها، با کاما')).toHaveValue('gold-valuator, invoice-clerk');
  });

  test('a store admin deep-linked to either page asks the agent plane for nothing', async ({ page, apiFixture }) => {
    acceptDialogs(page, apiFixture);
    await login(page, apiFixture);
    await page.getByRole('button', { name: 'پنل مدیریت', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'داشبورد مدیریت' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'تیم هوش مصنوعی', exact: true })).toHaveCount(0);

    await page.evaluate(() => { window.location.hash = '#/admin/agent-templates'; });
    await expect(page.getByText('دسترسی محدود', { exact: true })).toBeVisible();
    await expect(page.getByText('فقط سوپرادمین می‌تواند قالب تیم‌های هوش مصنوعی را ببیند.')).toBeVisible();

    await page.evaluate(() => { window.location.hash = '#/admin/agent-provisioning'; });
    await expect(page.getByText('دسترسی محدود', { exact: true })).toBeVisible();
    await expect(page.getByText('فقط سوپرادمین می‌تواند تیم‌های ایجنت را مدیریت کند.')).toBeVisible();

    // R71/R76: the guard decides the render before the load runs, so neither page reached the agent plane at all —
    // and no 403 answer arrived as an alert ahead of the card that says why nothing is here.
    expect(apiFixture.agentRequests).toHaveLength(0);
    expect(apiFixture.dialogMessages).toEqual([]);
  });
});

test.describe('F006 password contract through the profile UI', () => {
  test('sends exact confirmed body and returns to the profile on success', async ({ page, apiFixture }) => {
    await openPasswordForm(page, apiFixture);
    await fillPasswordForm(page);
    await page.getByRole('button', { name: 'ذخیره رمز عبور جدید' }).click();
    await expect.poll(() => apiFixture.passwordRequests.length).toBe(1);
    expect(apiFixture.passwordRequests[0].postDataJSON()).toEqual({
      current_password: currentPassword, new_password: newPassword, new_password_confirmation: newPassword,
    });
    await expect(page.getByText('رمز عبور با موفقیت تغییر کرد.', { exact: true })).toBeVisible();
    await expect(page.getByText('پروفایل کاربری طلانا', { exact: true })).toBeVisible();
    await page.getByText('رمز عبور و امنیت ورود دو مرحله‌ای', { exact: true }).click();
    for (const field of await page.locator('input[type="password"]').all()) await expect(field).toHaveValue('');
    expect(apiFixture.expectedHttpErrors).toBe(0);
  });

  test('keeps the form and displays the wrong-current-password error', async ({ page, apiFixture }) => {
    await openPasswordForm(page, apiFixture);
    await fillPasswordForm(page, 'Synthetic-wrong-current!');
    await page.getByRole('button', { name: 'ذخیره رمز عبور جدید' }).click();
    await expect.poll(() => apiFixture.passwordRequests.length).toBe(1);
    expect(apiFixture.passwordRequests[0].postDataJSON()).toEqual({
      current_password: 'Synthetic-wrong-current!', new_password: newPassword, new_password_confirmation: newPassword,
    });
    await expect(page.getByText('رمز عبور فعلی اشتباه است.', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'ذخیره رمز عبور جدید' })).toBeVisible();
    await expect(page.locator('input[type="password"]').first()).toHaveValue('Synthetic-wrong-current!');
    await expect(page.getByText('رمز عبور با موفقیت تغییر کرد.', { exact: true })).toHaveCount(0);
    await expect.poll(() => apiFixture.expectedHttpErrors).toBe(1);
  });

  test('retains local confirmation validation without making a request', async ({ page, apiFixture }) => {
    await openPasswordForm(page, apiFixture);
    await fillPasswordForm(page, currentPassword, 'Synthetic-mismatch!');
    await page.getByRole('button', { name: 'ذخیره رمز عبور جدید' }).click();
    await expect(page.getByText('رمز جدید با تکرار آن مطابقت ندارد.', { exact: true })).toBeVisible();
    expect(apiFixture.passwordRequests).toHaveLength(0);
  });
});

test.describe('F007 product contracts through the admin UI', () => {
  test('displays the server final_price rather than NaN or a recalculation', async ({ page, apiFixture }) => {
    await openProducts(page, apiFixture);
    const row = page.getByRole('row').filter({ hasText: 'محصول آزمایشی' });
    await expect(row.getByRole('cell').nth(4)).toHaveText('۱۲,۳۴۵,۶۷۸');
    await expect(page.getByRole('table')).not.toContainText('NaN');
  });

  test('renders zero and handles absent, null, and incomplete price objects', async ({ page, apiFixture }) => {
    apiFixture.products = [
      product({ id: 1, title: 'قیمت صفر', calculated_price: { final_price: 0 } }),
      product({ id: 2, title: 'قیمت ناموجود', calculated_price: undefined }),
      product({ id: 3, title: 'قیمت تهی', calculated_price: null }),
      product({ id: 4, title: 'قیمت ناقص', calculated_price: {} }),
      product({ id: 5, title: 'قیمت نهایی تهی', calculated_price: { final_price: null } }),
    ];
    await openProducts(page, apiFixture);
    const cells = page.locator('tbody tr td:nth-child(5)');
    // Stale until now: `formatToman` answers an absent price with «ناموجود» instead of a dash, so a
    // missing rate cannot be read as a free one. The real zero below still prints «۰».
    await expect(cells).toHaveText(['۰', 'ناموجود', 'ناموجود', 'ناموجود', 'ناموجود']);
    await expect(page.getByRole('table')).not.toContainText('NaN');
  });

  test('preserves an existing description when only the title is changed', async ({ page, apiFixture }) => {
    await openProducts(page, apiFixture);
    await editProduct(page);
    await expect(page.locator('form textarea')).toHaveValue(originalDescription);
    await page.locator('form input').first().fill('نام جدید محصول');
    await page.getByRole('button', { name: 'بروزرسانی', exact: true }).click();
    await expect.poll(() => apiFixture.productUpdates.length).toBe(1);
    expect(apiFixture.productUpdates[0].postDataJSON()).toEqual(expectedUpdate('نام جدید محصول', originalDescription));
    await expect(page.getByRole('heading', { name: 'ویرایش محصول' })).toHaveCount(0);
    await editProduct(page, 'نام جدید محصول');
    await expect(page.locator('form textarea')).toHaveValue(originalDescription);
  });

  test('sends null when an existing description is explicitly cleared', async ({ page, apiFixture }) => {
    await openProducts(page, apiFixture);
    await editProduct(page);
    await expect(page.locator('form textarea')).toHaveValue(originalDescription);
    await page.locator('form textarea').fill('');
    await page.getByRole('button', { name: 'بروزرسانی', exact: true }).click();
    await expect.poll(() => apiFixture.productUpdates.length).toBe(1);
    expect(apiFixture.productUpdates[0].postDataJSON()).toEqual(expectedUpdate('محصول آزمایشی', null));
    await expect(page.getByRole('heading', { name: 'ویرایش محصول' })).toHaveCount(0);
    await editProduct(page);
    await expect(page.locator('form textarea')).toHaveValue('');
  });

  test('opens a nullable description as an empty editable field', async ({ page, apiFixture }) => {
    apiFixture.products = [product({ description: null })];
    await openProducts(page, apiFixture);
    await editProduct(page);
    await expect(page.locator('form textarea')).toHaveValue('');
    await page.locator('form input').first().fill('محصول بدون توضیح');
    await page.getByRole('button', { name: 'بروزرسانی', exact: true }).click();
    await expect.poll(() => apiFixture.productUpdates.length).toBe(1);
    expect(apiFixture.productUpdates[0].postDataJSON()).toEqual(expectedUpdate('محصول بدون توضیح', null));
  });

  /**
   * A coin's legal weight is 8.2504 g and the till divides the board's per-piece quote by this number,
   * so the figure has to survive list → form → payload intact. While the column carried two decimals the
   * same coin settled roughly 13,000 تومان under the price the shop paid for it, on a normal-looking receipt.
   */
  test('carries a coin legal weight to four decimals from the list through the update', async ({ page, apiFixture }) => {
    apiFixture.products = [product({ id: 88, title: 'سکه تمام بهاری', weight: '8.2504' })];
    await openProducts(page, apiFixture);

    await expect(page.getByRole('row').filter({ hasText: 'سکه تمام بهاری' }).getByRole('cell').nth(2)).toHaveText('۸٫۲۵۰۴');

    await editProduct(page, 'سکه تمام بهاری');
    const weightInput = page.locator('form input[type="number"]').first();
    await expect(weightInput).toHaveValue('8.2504');
    await expect(weightInput).toHaveAttribute('step', '0.0001');
    await expect(page.getByText('تا ۴ رقم اعشار', { exact: false })).toBeVisible();

    // Untouched submit: a form that re-reads its own weight through two decimals would quietly put the
    // residual back while every number on screen still looked right.
    await page.getByRole('button', { name: 'بروزرسانی', exact: true }).click();
    await expect.poll(() => apiFixture.productUpdates.length).toBe(1);
    expect(apiFixture.productUpdates[0].postDataJSON()).toEqual(
      expectedUpdate('سکه تمام بهاری', originalDescription, 8.2504),
    );
    await expect(page.getByRole('row').filter({ hasText: 'سکه تمام بهاری' }).getByRole('cell').nth(2)).toHaveText('۸٫۲۵۰۴');
  });
});
