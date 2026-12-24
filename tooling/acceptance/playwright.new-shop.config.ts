import { defineConfig } from '@playwright/test';
import { STORE_URL } from './e2e/new-shop/targets.ts';
import today from './playwright.config.ts';

/** The flows of the new shop, against the one that `pnpm new-shop` just started. */
export default defineConfig(today, {
  testDir: 'e2e/new-shop',
  testIgnore: [],
  globalSetup: './e2e/new-shop/made-up-shop.ts',
  use: { baseURL: STORE_URL },
});
