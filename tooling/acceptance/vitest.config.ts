import { defineConfig } from 'vitest/config';

/** The `e2e` folder belongs to Playwright. */
export default defineConfig({ test: { include: ['tests/**/*.test.ts'] } });
