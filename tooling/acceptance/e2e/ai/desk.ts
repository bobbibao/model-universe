import { type Page } from '@playwright/test';
import { expect, test as base } from '../test.ts';
import { continueAsOwner } from './admin-session.ts';
import { ADMIN_URL } from './targets.ts';

/** `page` is the window of the owner. */
export const test = base.extend({
  page: async ({ page }, use) => {
    await continueAsOwner(page.context());
    await use(page);
  },
});

export const openAi = async (page: Page, path: string): Promise<void> => {
  await page.goto(`${ADMIN_URL}/admin/ai${path}`);
  await expect(page.getByRole('heading', { level: 1 }).first(), path).toBeVisible();
};
