import { createServer } from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

const contentTypes: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

test('production service worker installs, migrates caches, and serves the shell offline', async ({ browser }) => {
  test.setTimeout(60_000);
  const root = fileURLToPath(new URL('../dist', import.meta.url));
  expect(fs.existsSync(path.join(root, 'index.html')), 'Run npm run build before the service-worker test.').toBe(true);

  const server = createServer((request, response) => {
    const pathname = decodeURIComponent(new URL(request.url ?? '/', 'http://127.0.0.1').pathname);
    const file = pathname.endsWith('/')
      ? path.resolve(root, `.${pathname}`, 'index.html')
      : path.resolve(root, `.${pathname}`);

    if (!file.startsWith(root + path.sep)) {
      response.writeHead(403).end();
      return;
    }

    fs.readFile(file, (error, data) => {
      if (error) {
        response.writeHead(404).end();
        return;
      }
      response.writeHead(200, { 'content-type': contentTypes[path.extname(file)] ?? 'application/octet-stream' });
      response.end(data);
    });
  });

  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Static test server did not bind a TCP port.');
  const origin = `http://127.0.0.1:${address.port}`;
  const context = await browser.newContext({ serviceWorkers: 'allow' });

  try {
    const page = await context.newPage();
    const pageErrors: string[] = [];
    page.on('pageerror', error => pageErrors.push(error.message));

    await page.goto(`${origin}/#/login`, { waitUntil: 'networkidle' });
    await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)), { timeout: 15_000 }).toBe(true);
    await page.reload({ waitUntil: 'networkidle' });

    const initialCaches = await page.evaluate(() => caches.keys());
    const shellCache = initialCaches.find(name => name.startsWith('talana-shell-'));
    expect(shellCache).toBeDefined();
    const precachedPaths = await page.evaluate(async cacheName => {
      const cache = await caches.open(cacheName);
      return (await cache.keys()).map(request => new URL(request.url).pathname);
    }, shellCache);
    expect(precachedPaths).toEqual(expect.arrayContaining([
      '/',
      '/manifest.json',
      '/talana_logo.png',
      '/fonts/vazirmatn-arabic.woff2',
      '/fonts/vazirmatn-latin.woff2',
      '/assets/gold.png',
      '/assets/silver.png',
    ]));
    expect(precachedPaths.some(pathname => pathname.startsWith('/assets/') && pathname.endsWith('.js'))).toBe(true);

    await page.evaluate(async () => {
      await caches.open('talana-shell-obsolete');
      const registration = await navigator.serviceWorker.ready;
      await registration.unregister();
    });
    await page.reload({ waitUntil: 'networkidle' });
    await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)), { timeout: 15_000 }).toBe(true);
    await expect.poll(() => page.evaluate(() => caches.keys().then(names => names.includes('talana-shell-obsolete')))).toBe(false);

    await context.setOffline(true);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'ورود به طلانا', level: 2 })).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('#app-skeleton')).toHaveCount(0, { timeout: 15_000 });
    expect(pageErrors).toEqual([]);
  } finally {
    await context.close();
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
});
