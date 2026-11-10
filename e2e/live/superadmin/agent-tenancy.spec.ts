import { test, expect } from '@playwright/test';
import { authFile, openAdmin, adminNav, adminAgentNav, shot, noHorizontalOverflow, isMobile, openDrawer, closeDrawer } from '../support/helpers';

const SECTION = 'superadmin';

test.use({ storageState: authFile('superadmin') });

test.describe('Agent tenancy in the super-admin panel', () => {
  test('the group reaches both pages and the seeded company really is there', async ({ page }, info) => {
    await openAdmin(page, null);
    await adminNav(page, 'تیم هوش مصنوعی');
    const nav = isMobile(page) ? await openDrawer(page) : page.locator('aside');
    for (const label of ['قالب تیم ایجنت', 'تیم فروشگاه‌ها']) {
      await expect(nav.getByRole('button', { name: label, exact: true })).toBeVisible();
    }
    if (isMobile(page)) await closeDrawer(page);

    await adminNav(page, 'قالب تیم ایجنت');
    // R91: the h1 the page really renders is `قالب تیم‌های هوش مصنوعی` (`AgentTemplates.tsx:183`).
    await expect(page.getByRole('heading', { name: 'قالب تیم‌های هوش مصنوعی' })).toBeVisible();
    // The name comes from the seeder, so this asserts the page is reading the database and not a fixture.
    await expect(page.getByText('تیم طلای طلانا', { exact: true }).first()).toBeVisible();
    await shot(page, info, SECTION, isMobile(page) ? '20-agent-templates-mobile' : '20-agent-templates');
    expect(await noHorizontalOverflow(page)).toBe(0);

    await adminNav(page, 'تیم فروشگاه‌ها');
    await expect(page.getByRole('heading', { name: 'تیم ایجنت فروشگاه‌ها' })).toBeVisible();
    await shot(page, info, SECTION, isMobile(page) ? '21-agent-provisioning-mobile' : '21-agent-provisioning');
    expect(await noHorizontalOverflow(page)).toBe(0);
  });

  test('a template edit survives a reload', async ({ page }, info) => {
    await openAdmin(page, null);
    await adminAgentNav(page, 'قالب تیم ایجنت');
    await page.getByRole('button', { name: 'ویرایش', exact: true }).first().click();
    const tagline = `قیمت و فاکتور — ${Date.now()}`;
    // R91: no such placeholder is rendered; the tagline box is the field labelled «شعار کوتاه»
    // (`AgentTemplates.tsx:261-263`, a wrapping `<label>`, so `getByLabel` is its real accessible name).
    await page.getByLabel('شعار کوتاه').fill(tagline);
    await page.getByRole('button', { name: 'ذخیره', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'قالب تیم‌های هوش مصنوعی' })).toBeVisible();

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByText('در حال بارگذاری پنل مدیریت...')).toBeHidden({ timeout: 15000 });
    await adminAgentNav(page, 'قالب تیم ایجنت');
    await expect(page.getByText(tagline, { exact: true }).first()).toBeVisible();
    await shot(page, info, SECTION, '22-agent-template-saved');
  });

  // The provision round-trip needs a bot the local backend can reach; Task 20 does the same thing on production.
  test.skip(process.env.LIVE_AGENT_BOT !== '1', 'set LIVE_AGENT_BOT=1 with TALANA_BOT_URL pointed at a running local bot');

  test('provisioning a store reaches ready and mints a working pairing code', async ({ page }, info) => {
    page.on('dialog', (dialog) => dialog.accept());
    await openAdmin(page, null);
    await adminAgentNav(page, 'تیم فروشگاه‌ها');
    const card = page.locator('main div.bg-white').filter({ hasText: 'pars-gold' }).first();
    await expect(card).toBeVisible();
    await card.getByRole('button', { name: 'ساخت تیم', exact: true }).click();
    // The status badge is one span reading `«قالب»: آماده` (`AgentProvisioning.tsx:230-232`), so an exact text match
    // on «آماده» alone can never hit it — and a bare substring match would also land on the emptied shelf's
    // «قالب آماده‌ای نیست» option. The separator is what makes this one element.
    await expect(card.getByText(': آماده')).toBeVisible({ timeout: 60000 });
    await shot(page, info, SECTION, '23-agent-team-ready');

    await card.getByRole('button', { name: 'دسترسی نفرات', exact: true }).click();
    await page.getByRole('button', { name: 'کد جفت‌شدن', exact: true }).first().click();
    await expect(page.getByText(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/).first()).toBeVisible();
    await shot(page, info, SECTION, '24-agent-pairing-code');
  });
});
