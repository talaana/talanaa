import { expect, test, type Page } from '@playwright/test';

// Browser-level guard for the App-level superadmin gate (src/App.tsx applyHostRouting).
// The helper-call assertions in host-surface.spec.ts can never see the redirect: every
// localhost host is the dev escape hatch, so the resolver returns null there. This spec
// rewrites marketplace-host requests to local Vite and proves the SPA actually leaves the
// page for SUPERADMIN_ORIGIN — and stays put on localhost. Nothing here touches the real
// network: both hosts are intercepted locally, and unmapped hostnames resolve to ~NOTFOUND.

const ALIAS = 'talaana.ir'; // marketplace landing base per src/host.ts §۵ — alias host only
const LOCAL_ORIGIN = 'http://127.0.0.1:3017';

async function gotoAppDocument(page: Page, url: string): Promise<void> {
  await page.goto(url, { waitUntil: 'commit' });
}

test('the App gate redirects #/superadmin off a marketplace host, and not off localhost', async ({ playwright }) => {
  test.setTimeout(60_000);

  const browser = await playwright.chromium.launch({
    args: [
      '--host-resolver-rules=' +
        `MAP ${ALIAS} 127.0.0.1, MAP *.localhost 127.0.0.1, MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost`,
      '--no-proxy-server',
    ],
  });
  try {
    const context = await browser.newContext({ ignoreHTTPSErrors: true });
    let appDocumentStatus = 0;

    await context.route(`http://${ALIAS}:3017/**`, async route => {
      const localUrl = route.request().url().replace(`http://${ALIAS}:3017`, LOCAL_ORIGIN);
      const response = await route.fetch({ url: localUrl });
      if (route.request().resourceType() === 'document') appDocumentStatus = response.status();
      await route.fulfill({ response });
    });

    // No egress: the platform origin is served from the test itself, so landing on it can
    // only mean the SPA navigated there.
    await context.route('https://sa.zaraasan.ir/**', route =>
      route.fulfill({
        status: 200,
        contentType: 'text/html',
        body: '<html><body>GATE-LANDED</body></html>',
      }),
    );

    const page = await context.newPage();
    let appRootRendered = false;
    await page.exposeFunction('__recordTalanaRootRender', () => {
      appRootRendered = true;
    });
    await page.addInitScript(() => {
      const observer = new MutationObserver(() => {
        if (document.querySelector('#root')?.childElementCount) {
          void (window as unknown as { __recordTalanaRootRender: () => Promise<void> }).__recordTalanaRootRender();
          observer.disconnect();
        }
      });
      observer.observe(document, { childList: true, subtree: true });
    });

    // Positive half: on the aliased marketplace host the SPA must leave for the platform.
    // The gate replaces this navigation before the original goto promise settles.
    void page.goto(`http://${ALIAS}:3017/#/superadmin/tenants`, { waitUntil: 'commit' }).catch(() => undefined);
    await expect(page).toHaveURL('https://sa.zaraasan.ir/#/superadmin/tenants', { timeout: 15_000 });
    await expect(page.locator('body')).toContainText('GATE-LANDED');
    expect(appDocumentStatus).toBe(200);
    await expect.poll(() => appRootRendered).toBe(true);

    // Negative half kills the "always redirect" mutant. Waiting for the token-less landing
    // at #/login witnesses that the SPA really booted on the dev host, so "stayed put"
    // cannot be satisfied by a page that never ran; an unconditional gate would have
    // navigated this page to the intercepted platform origin instead.
    await gotoAppDocument(page, 'http://talana.localhost:3017/#/superadmin/tenants');
    await expect(page).toHaveURL('http://talana.localhost:3017/#/login', { timeout: 15_000 });
  } finally {
    await browser.close();
  }
});
