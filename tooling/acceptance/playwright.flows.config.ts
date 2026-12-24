import { defineConfig } from '@playwright/test';
import { STORE_URL } from './e2e/flows/targets.ts';
import today from './playwright.config.ts';

/** The flows of the new shop, against the one that `pnpm new-shop` just started. */
export default defineConfig(today, {
  testDir: 'e2e/flows',
  testIgnore: [],
  globalSetup: './e2e/flows/made-up-shop.ts',
  use: { baseURL: STORE_URL },
});
