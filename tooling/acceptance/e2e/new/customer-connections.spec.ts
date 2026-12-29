import { type Browser, type BrowserContextOptions } from '@playwright/test';
import { ACCOUNTS } from '../../src/shop/environment.ts';
import { expect, expectToFit, test } from '../test.ts';
import { continueAs } from './admin-session.ts';
import { startApplication } from './connected-application.ts';
import { closeNews } from './desk.ts';
import { customerOf } from './made-up-shop.ts';

const SWITCHES = [/Khách kết nối ứng dụng của họ/, /Khách làm được mọi việc như trên web/];

/** Both widths share one shop, so another flow may turn them on at the same moment. */
const letCustomersIn = async (browser: Browser, options: BrowserContextOptions): Promise<void> => {
  const context = await browser.newContext(options);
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

test('a customer lets Claude Code into the account and shows it out again', async ({
  browser,
  page,
  request,
}, info) => {
  const { baseURL, locale } = info.project.use;
  await letCustomersIn(browser, { ...(baseURL && { baseURL }), ...(locale && { locale }) });

  // The application sends a guest: the shop asks them to sign in first, and brings them back to the question.
  const application = await startApplication(
    '/api/mcp/account',
    'my-orders:read my-orders:write my-points:read my-account:read my-account:write',
  );
  await page.goto(application.signInAddress);
  const { email, password } = ACCOUNTS[customerOf(info.project.name)];
  const form = page.getByRole('main');
  await form.getByLabel(/^Email/).fill(email);
  await form.getByLabel(/^Mật khẩu/).fill(password);
  await form.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Cho Claude Code kết nối với tài khoản của bạn?' })).toBeVisible();
  await expect(page.getByText(application.host)).toBeVisible();
  await expectToFit(page, 'consent');
  await page
    .getByRole('group', { name: /^Hồ sơ, địa chỉ/ })
    .getByRole('checkbox', { name: 'Thay đổi' })
    .uncheck();
  await page.getByRole('button', { name: 'Cho phép', exact: true }).click();
  await expect(page.getByText('Back in Claude Code')).toBeVisible();
  await application.finish(request);

  expect(await application.answerOf(request, 'my_orders')).toMatchObject({ answer: { orders: { page: 1 } } });
  const wish = { operation: 'Wishlist.add', input: { productId: 1 }, idempotencyKey: crypto.randomUUID() };
  expect(await (await application.useTool(request, 'change_shop', wish)).text()).toContain('it lacks my-account:write');
  const admin = { operation: 'AdminOrder.list', input: {} };
  expect(await (await application.useTool(request, 'read_shop', admin)).text()).toContain('There is no operation');

  await page.goto('/vi/account/connections');
  const connection = page.getByRole('listitem').filter({ hasText: application.host });
  await expect(connection).toContainText('Chỉ xem: Hồ sơ');
  await expectToFit(page, 'connections');
  await connection.getByRole('button', { name: 'Ngắt kết nối Claude Code' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Ngắt kết nối' }).click();
  await expect(connection).toBeHidden();
  expect((await application.useTool(request, 'my_orders')).status()).toBe(401);
});
