import { defineConfig } from '@playwright/test';
import { STORE_URL } from './e2e/new/targets.ts';
import today from './playwright.config.ts';

/** The flows of the new shop and its admin site, on a shop that starts for this run and is gone after it. */
export default defineConfig(today, {
  testDir: 'e2e/new',
  testIgnore: [],
  globalSetup: './e2e/new/made-up-shop.ts',
  use: { baseURL: STORE_URL },
  // With an address, the flows fill the shop that somebody just started there.
  ...(process.env.STORE_URL
    ? {}
    : {
        webServer: {
          command: 'node src/shop/start-new-shop.ts',
          url: `${STORE_URL}/api/health/ready`,
          reuseExistingServer: false,
          timeout: 120_000,
          stdout: 'pipe',
          gracefulShutdown: { signal: 'SIGTERM', timeout: 10_000 },
        },
      }),
});
