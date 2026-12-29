import { type Browser, type FullProject, type Page } from '@playwright/test';
import { ACCOUNTS } from '../../src/shop/environment.ts';
import { expect } from '../test.ts';
import { continueAs } from './admin-session.ts';
import { type ConnectedApplication } from './connected-application.ts';
import { closeNews } from './desk.ts';
import { customerOf } from './made-up-shop.ts';

const SWITCHES = [/Khách kết nối ứng dụng của họ/, /Khách làm được mọi việc như trên web/];

/** Both widths share one shop, so another flow may turn them on at the same moment. */
export const letCustomersIn = async (browser: Browser, { use: { baseURL, locale } }: FullProject): Promise<void> => {
  const context = await browser.newContext({ ...(baseURL && { baseURL }), ...(locale && { locale }) });
  await continueAs(context, 'admin');
  const page = await context.newPage();
  await closeNews(page);
  await expect(async () => {
    await page.goto('/admin/ai/connections');
    for (const name of SWITCHES) {
      const door = page.getByRole('switch', { name });
      if (!(await door.isChecked())) await door.click();
      await expect(door).toBeChecked({ timeout: 3000 });
    }
  }).toPass({ timeout: 40_000 });
  await context.close();
};

/** The application sends a guest: the shop asks the customer of this width to sign in, and brings them to the question. */
export const signInAtConsent = async (
  page: Page,
  { signInAddress }: ConnectedApplication,
  width: string,
): Promise<void> => {
  await page.goto(signInAddress);
  const { email, password } = ACCOUNTS[customerOf(width)];
  const form = page.getByRole('main');
  await form.getByLabel(/^Email/).fill(email);
  await form.getByLabel(/^Mật khẩu/).fill(password);
  await form.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Cho Claude Code kết nối với tài khoản của bạn?' })).toBeVisible();
};
