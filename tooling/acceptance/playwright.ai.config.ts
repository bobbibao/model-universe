import { defineConfig } from '@playwright/test';
import { SHOP_URL } from './e2e/ai/targets.ts';
import today from './playwright.config.ts';

/**
 * The AI of the shop and of the admin site, pressed like a person does, on the shop that `pnpm dev` started:
 *
 *   LLM_PROFILE=scripted pnpm dev --reset     # answers written beforehand, as on GitHub
 *   GOOGLE_API_KEY=… pnpm dev --reset         # or a real model; AI_ANSWER_SECONDS gives a slow one more time
 *   pnpm --filter @mu/acceptance ai
 *
 * The flows ask for what they need and check what the shop did, not the words of a model.
 */
export default defineConfig(today, {
  testDir: 'e2e/ai',
  testIgnore: [],
  globalSetup: './e2e/ai/admin-session.ts',
  timeout: 420_000,
  // One model answers them all.
  workers: process.env.CI ? 2 : 1,
  use: { baseURL: SHOP_URL },
  projects: [
    ...(today.projects ?? []).map((width) => ({ ...width, testIgnore: 'inbox.spec.ts' })),
    {
      name: 'approval',
      testMatch: 'inbox.spec.ts',
      dependencies: ['phone', 'desktop'],
      use: { viewport: { width: 1440, height: 900 } },
    },
  ],
});
