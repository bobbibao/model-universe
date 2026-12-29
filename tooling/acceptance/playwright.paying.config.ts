import { defineConfig } from '@playwright/test';
import flows from './playwright.flows.config.ts';

/** What customers pay with a QR code, on a shop of its own: the one of the other flows takes transfers by hand. */
process.env.PAYMENTS = 'payos';

export default defineConfig(flows, { testDir: 'e2e/paying', outputDir: '.artifacts/e2e-paying' });
