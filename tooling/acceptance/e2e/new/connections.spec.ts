import { randomUUID } from 'node:crypto';
import { type APIRequestContext } from '@playwright/test';
import { z } from 'zod';
import { ACCOUNTS } from '../../src/shop/environment.ts';
import { expect, test } from '../test.ts';
import { codeOfApp, continueAs } from './admin-session.ts';
import { type ConnectedApplication, startApplication } from './connected-application.ts';
import { closeNews } from './desk.ts';

const settingsSchema = z.object({
  answer: z.object({ settings: z.array(z.object({ key: z.string(), version: z.int(), value: z.unknown() })) }),
});
const productsSchema = z.object({
  products: z.array(z.object({ id: z.int(), name: z.string(), sellingPriceVnd: z.int().nullable() })),
});

/** A change that needs a code, and changes nothing: the shop keeps the settings it has. */
const prepareSettings = async (request: APIRequestContext, application: ConnectedApplication): Promise<string> => {
  const read = await application.answerOf(request, 'read_assistant', { operation: 'AdminAgentSettings.get' });
  const goal = settingsSchema.parse(read).answer.settings.find(({ key }) => key === 'growth.goal');
  const input = { change: { key: 'growth.goal', value: goal?.value }, expectedVersion: goal?.version };
  const prepared = await application.answerOf(request, 'prepare_change', {
    operation: 'AdminAgentSettings.change',
    input,
  });
  return z.object({ changeId: z.uuid() }).parse(prepared).changeId;
};

/** Proposes a price for a product that has one, and says for which. A product has one open proposal at a time. */
const proposePrice = async (
  request: APIRequestContext,
  application: ConnectedApplication,
  ofWidth: number,
): Promise<string> => {
  const contentOf = (name: string, input: object) => application.answerOf(request, name, input);
  const { products } = productsSchema.parse(await contentOf('list_shop_products', { states: ['active'] }));
  const product = products.filter(({ sellingPriceVnd }) => sellingPriceVnd !== null).at(ofWidth);
  if (!product?.sellingPriceVnd) throw new Error('Too few products of the shop have a selling price.');
  const { id: productId, sellingPriceVnd } = product;
  await contentOf('propose_price', {
    ...{ idempotencyKey: randomUUID(), productId, why: 'Kiểm thử đề xuất giá' },
    ...{ sellingPriceVnd: sellingPriceVnd + 100_000, expectedSellingPriceVnd: sellingPriceVnd },
  });
  return product.name;
};

test('the owner lets Claude Code in and shows it out again', async ({ context, page, request }, { project }) => {
  await continueAs(context, 'admin');
  await closeNews(page);
  await page.goto('/admin/ai/connections');
  const door = page.getByRole('switch', { name: /Quản trị viên kết nối ứng dụng/ });
  await expect(door).toBeVisible();
  // Both widths share one shop.
  if (!(await door.isChecked())) await door.click();
  const application = await startApplication(
    '/api/mcp/admin',
    'products:read products:write orders:read ai:read ai:write customers:read',
  );
  await expect(page.getByText(application.resource)).toBeVisible();

  await page.goto(application.signInAddress);
  await expect(page.getByRole('heading', { name: 'Cho Claude Code kết nối với cửa hàng?' })).toBeVisible();
  const { host } = application;
  await expect(page.getByText(host)).toBeVisible();
  const orderRights = page.getByRole('group', { name: 'Đơn hàng, giao hàng và trả hàng' });
  await expect(orderRights.getByRole('checkbox', { name: 'Xem' })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Xem dữ liệu cá nhân của khách và đối tác' })).not.toBeChecked();
  await page.getByLabel(/Mật khẩu của bạn/).fill(ACCOUNTS.admin.password);
  await page.getByRole('button', { name: 'Cho phép', exact: true }).click();
  await expect(page.getByText('Back in Claude Code')).toBeVisible();

  await application.finish(request);
  const answer = await application.useTool(request, 'get_connection');
  expect(answer.status()).toBe(200);
  expect(await answer.text()).toContain('Claude Code');
  const account = { operation: 'AdminAccount.list', input: { perPage: 1 } };
  expect(await (await application.useTool(request, 'read_accounts', account)).text()).toContain('it lacks shop:read');
  const orders = { operation: 'AdminOrder.list', input: { perPage: 1 } };
  expect(await (await application.useTool(request, 'read_orders', orders)).text()).not.toContain('isError');

  const readOrders = async () => (await application.useTool(request, 'read_orders', orders)).text();
  await page.goto('/admin/ai/connections');
  await page
    .getByRole('row')
    .filter({ hasText: host })
    .getByRole('link', { name: /^Chỉnh quyền/ })
    .click();
  const seesOrders = page.getByRole('combobox', { name: 'Chỉ xem: Đơn hàng, giao hàng và trả hàng' });
  await seesOrders.click();
  await page.getByRole('option', { name: 'Chặn' }).click();
  await page.evaluate(() => scrollTo(0, 0));
  const shot = (await page.screenshot({ fullPage: true, type: 'jpeg', quality: 80 })).toString('base64');
  for (let at = 0; at < shot.length; at += 6000) console.log(`PIC ${project.name} ${shot.slice(at, at + 6000)}`);
  await page.getByRole('button', { name: 'Lưu' }).click();
  await expect(page.getByText('Đã lưu quyền của Claude Code.')).toBeVisible();
  expect(await readOrders()).toContain('it lacks orders:read');
  await seesOrders.click();
  await page.getByRole('option', { name: 'Cho phép' }).click();
  await page.getByLabel(/Mật khẩu của bạn/).fill(ACCOUNTS.admin.password);
  await page.getByRole('button', { name: 'Lưu' }).click();
  await expect(page.getByLabel(/Mật khẩu của bạn/)).toBeHidden();
  expect(await readOrders()).not.toContain('isError');

  const product = await proposePrice(request, application, project.name === 'phone' ? 0 : 1);
  await page.goto('/admin/ai/connections/proposals');
  const proposal = page.getByRole('row').filter({ hasText: product });
  await expect(proposal).toContainText('Kiểm thử đề xuất giá');
  // Both widths share one shop, so the price stays as it is.
  await proposal.getByRole('button', { name: /^Từ chối/ }).click();
  await expect(proposal).toBeHidden();

  const changeId = await prepareSettings(request, application);
  const waiting = await application.answerOf(request, 'confirm_assistant', { changeId });
  const asked = z.object({ link: z.url() }).parse(waiting);
  await page.goto(asked.link);
  await expect(page.getByRole('heading', { name: 'Claude Code cần bạn xác nhận' })).toBeVisible();
  await expect(page.getByText('Đổi giới hạn và quyền tự làm của trợ lý AI')).toBeVisible();
  // Both widths share one authenticator app, and each of its codes works once.
  if (project.name === 'phone') {
    await page.getByRole('button', { name: 'Từ chối' }).click();
    await expect(page.getByText(/Đã từ chối, không có gì thay đổi/)).toBeVisible();
  } else {
    await expect(async () => {
      await page.getByLabel(/Mã 6 số/).fill(await codeOfApp('admin'));
      await page.getByRole('button', { name: 'Xác nhận' }).click();
      await expect(page.getByText(/Đã làm xong/)).toBeVisible({ timeout: 5000 });
    }).toPass({ intervals: [15_000], timeout: 60_000 });
    const done = await application.useTool(request, 'confirm_assistant', { changeId });
    expect(await done.text()).not.toContain('isError');
  }

  await page.goto('/admin/ai/connections');
  const connection = page.getByRole('row').filter({ hasText: host });
  if (project.name !== 'phone')
    await expect(page.getByRole('region', { name: 'Ứng dụng đã làm gì' })).toContainText(
      'Đổi giới hạn và quyền tự làm',
    );
  await expect(connection).toContainText('Xem và thay đổi sản phẩm, AI; xem đơn hàng');
  await connection.getByRole('button', { name: /^Rút quyền của Claude Code/ }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Rút quyền' }).click();
  // An open dialog hides the page behind it from this search, so the list counts only once the dialog is gone.
  await expect(page.getByRole('alertdialog')).toBeHidden();
  await expect(connection).toBeHidden();
  expect((await application.useTool(request, 'get_connection')).status()).toBe(401);
});
