import { defineConfig, devices } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const baseURL = 'http://127.0.0.1:3017';

export default defineConfig({
  testDir: './e2e',
  // `live` needs a deployed stack and `tax-proof` needs a backend this config deliberately hides: its
  // webServer points VITE_API_URL at the dev server and the launch rules below send every non-localhost
  // host to ~NOTFOUND, so those specs cannot pass here and only made `npm test` structurally red.
  // They keep their own runners: playwright.live.config.ts and playwright.tax-proof.config.ts.
  testIgnore: ['**/live/**', '**/tax-proof/**'],
  outputDir: fileURLToPath(new URL('../.audit/frontend-e2e-fixed', import.meta.url)),
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // The first page load compiles the Vite module graph on demand; 30s is not enough head-room
  // when the suite is cold, so each test gets a minute.
  timeout: 60_000,
  retries: process.env.CI ? 2 : 0,
  // One shared Vite dev server cannot serve a dozen parallel pages on Windows: cold module
  // graph requests exceed page.goto's load timeout. Two workers keeps runs deterministic.
  workers: process.env.CI ? 1 : 2,
  reporter: 'line',
  use: {
    baseURL,
    serviceWorkers: 'block',
    // Request routing cannot intercept speculative DNS/preconnects in index.html.
    launchOptions: {
      args: ['--host-resolver-rules=MAP *.localhost 127.0.0.1, MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost', '--no-proxy-server'],
    },
    trace: 'on-first-retry',
    screenshot: 'on',
    video: 'on',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    // The Vite API disables .env loading; strictPort is the CLI --strictPort equivalent.
    command: `node --input-type=module -e "import { createServer } from 'vite'; await (await createServer({ envFile: false, server: { host: '127.0.0.1', port: 3017, strictPort: true, allowedHosts: ['talaana.ir'] } })).listen();"`,
    env: { VITE_API_URL: `${baseURL}/api`, DISABLE_HMR: 'true' },
    url: baseURL,
    reuseExistingServer: true,
    timeout: 120000,
  },
});