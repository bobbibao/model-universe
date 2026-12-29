import { expect, expectToFit, test } from '../test.ts';
import { startApplication } from './connected-application.ts';
import { letCustomersIn, signInAtConsent } from './customer-connection.ts';

test('a customer lets Claude Code into the account and shows it out again', async ({ browser, page, request }, {
  project,
}) => {
  await letCustomersIn(browser, project);

  // The application sends a guest: the shop asks them to sign in first, and brings them back to the question.
  const application = await startApplication(
    '/api/mcp/account',
    'my-orders:read my-orders:write my-points:read my-account:read my-account:write',
  );
  await signInAtConsent(page, application, project.name);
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
  // An open dialog hides the page behind it from this search, so the list counts only once the dialog is gone.
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(connection).toBeHidden();
  expect((await application.useTool(request, 'my_orders')).status()).toBe(401);
});
