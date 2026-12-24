import { defineConfig } from '@playwright/test';
import base from '../../playwright.config.ts';

// `globalSetup` opens an empty shop; this one has old records already.
const { globalSetup: _openShop, ...settings } = base;

/** For infra/rehearse.sh. */
export default defineConfig({
  ...settings,
  testDir: '.',
  outputDir: '../../.artifacts/rehearsal',
  reporter: 'list',
  workers: 1,
});
