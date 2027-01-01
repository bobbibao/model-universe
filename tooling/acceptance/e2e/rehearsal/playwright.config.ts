import { defineConfig } from '@playwright/test';
import base from '../../playwright.config.ts';

// Without `globalSetup`, which fills an empty shop: this one has old records already.
const { projects = [], use = {}, timeout = 0, expect = {} } = base;

/** For infra/rehearse.sh. */
export default defineConfig({
  projects,
  use,
  timeout,
  expect,
  testDir: '.',
  outputDir: '../../.artifacts/rehearsal',
  reporter: 'list',
  workers: 1,
});
