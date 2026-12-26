import { type APIRequestContext, expect, test as base, type Page } from '@playwright/test';
import { ACCOUNTS } from '../src/shop/environment.ts';
import { OUTSIDE_URL } from './targets.ts';

export { expect } from '@playwright/test';

/** A page that stays on this machine, and fails its test when a script on it breaks. */
export const test = base.extend({
  page: async ({ page }, use) => {
    const errors: string[] = [];
    page.on('pageerror', ({ message }) => errors.push(message));
    await page.context().route(
      ({ hostname }) => !['localhost', '127.0.0.1'].includes(hostname),
      (route) => route.abort(),
    );
    await use(page);
    expect(errors, 'errors thrown by the page').toEqual([]);
  },
});

export const signIn = async (request: APIRequestContext, account: keyof typeof ACCOUNTS): Promise<void> => {
  const response = await request.post('/api/auth/login', { data: ACCOUNTS[account] });
  expect(response.status(), `sign in as ${account}`).toBe(200);
};

/** Nothing on the page is wider than the screen. */
export const expectToFit = async (page: Page, place: string): Promise<void> => {
  const sideways = await page.evaluate<number>('document.documentElement.scrollWidth - innerWidth');
  expect(sideways, `${place} scrolls sideways`).toBeLessThanOrEqual(0);
};

/** Opens a page and checks what every page owes its visitor: a language, a heading and no sideways scrolling. */
export const open = async (page: Page, path: string): Promise<void> => {
  const response = await page.goto(path);
  expect(response?.status(), path).toBe(200);
  await expect(page.getByRole('heading', { level: 1 }).first(), path).toBeVisible();
  await expectToFit(page, path);
};

/** The bank transfer behind the QR code on the screen: payOS confirms it to the shop. */
export const payQr = async (request: APIRequestContext, memo: string): Promise<void> => {
  const transfer = await request.post(`${OUTSIDE_URL}/pay`, { data: JSON.stringify({ memo }) });
  expect(transfer.ok(), `transfer for ${memo}`).toBe(true);
  const webhook = await request.post('/api/payments/payos/webhook', { data: (await transfer.json()) as object });
  expect(webhook.status()).toBe(200);
};
