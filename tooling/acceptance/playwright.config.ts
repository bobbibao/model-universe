import { defineConfig } from '@playwright/test';
import { SERVER, STORE_URL } from './e2e/targets.ts';

const executablePath = process.env.E2E_CHROMIUM_PATH;

/** Both widths share one shop, and each flow uses products and records of its own width. */
export default defineConfig({
  // The pages of the new shop are other pages, so they have flows of their own.
  testDir: SERVER === 'new' ? 'e2e/new' : 'e2e',
  // The flows of a customer open a shop of their own: playwright.flows.config.ts.
  testIgnore: SERVER === 'new' ? [] : ['new/**', 'flows/**'],
  outputDir: '.artifacts/e2e',
  globalSetup: './e2e/open-shop.ts',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  workers: 2,
  retries: 0,
  reporter: [['list'], ['html', { outputFolder: '.artifacts/e2e-html', open: 'never' }]],
  use: {
    baseURL: STORE_URL,
    locale: 'vi-VN',
    timezoneId: 'Asia/Ho_Chi_Minh',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    // The installed Chrome by default, or the given binary, as in apps/web-ecommerce/e2e.
    ...(executablePath ? { launchOptions: { executablePath } } : { channel: 'chrome' }),
  },
  projects: [
    { name: 'phone', use: { viewport: { width: 390, height: 844 }, hasTouch: true } },
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
  ],
});
