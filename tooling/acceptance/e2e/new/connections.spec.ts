import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { type AddressInfo } from 'node:net';
import { type APIRequestContext } from '@playwright/test';
import { z } from 'zod';
import { ACCOUNTS } from '../../src/shop/environment.ts';
import { expect, test } from '../test.ts';
import { codeOfApp, continueAs } from './admin-session.ts';
import { closeNews } from './desk.ts';
import { STORE_URL } from './targets.ts';

const CLIENT_ID = 'https://claude.ai/oauth/claude-code-client-metadata';
const RESOURCE = `${STORE_URL}/api/mcp/admin`;
const tokenSchema = z.object({ access_token: z.string() });
const answerSchema = z.object({
  result: z.object({
    structuredContent: z.looseObject({}).optional(),
    content: z.array(z.object({ text: z.string() })).default([]),
  }),
});
const settingsSchema = z.object({
  answer: z.object({ settings: z.array(z.object({ key: z.string(), version: z.int(), value: z.unknown() })) }),
});
const productsSchema = z.object({
  products: z.array(z.object({ id: z.int(), name: z.string(), sellingPriceVnd: z.int().nullable() })),
});

/** Claude Code as the shop sees it: it waits on this machine for the answer of the browser. */
const startApplication = async () => {
  const answers: URL[] = [];
  const server = createServer((request, response) => {
    answers.push(new URL(request.url ?? '/', 'http://localhost'));
    response.end('Back in Claude Code');
  });
  await once(server.listen(0, 'localhost'), 'listening');
  const returnAddress = `http://localhost:${(server.address() as AddressInfo).port}/callback`;
  const verifier = randomBytes(32).toString('base64url');
  const signIn = new URLSearchParams({
    ...{ client_id: CLIENT_ID, redirect_uri: returnAddress, response_type: 'code', resource: RESOURCE },
    ...{
      scope: 'products:read products:write orders:read ai:read ai:write customers:read',
      state: 'of-claude-code',
      code_challenge_method: 'S256',
    },
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
  });
  const exchange = async (request: APIRequestContext): Promise<string> => {
    const code = answers.at(-1)?.searchParams.get('code') ?? '';
    const form = { grant_type: 'authorization_code', code, code_verifier: verifier, client_id: CLIENT_ID };
    const answer = await request.post('/api/oauth/token', { form: { ...form, redirect_uri: returnAddress } });
    return tokenSchema.parse(await answer.json()).access_token;
  };
  return { address: `/api/oauth/authorize?${signIn.toString()}`, returnAddress, exchange, stop: () => server.close() };
};

const useTool = (request: APIRequestContext, token: string, name = 'get_connection', input: object = {}) =>
  request.post('/api/mcp/admin', {
    headers: {
      ...{ accept: 'application/json, text/event-stream', authorization: `Bearer ${token}` },
      'mcp-protocol-version': '2025-06-18',
    },
    data: { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: input } },
  });

const answerOf = async (request: APIRequestContext, token: string, name: string, input: object): Promise<unknown> => {
  const answer = await useTool(request, token, name, input);
  // An event stream with one message.
  const [, message = ''] = /^data: (.*)$/m.exec(await answer.text()) ?? [];
  const { structuredContent, content } = answerSchema.parse(JSON.parse(message)).result;
  return structuredContent ?? JSON.parse(content[0]?.text ?? 'null');
};

/** A change that needs a code, and changes nothing: the shop keeps the settings it has. */
const prepareSettings = async (request: APIRequestContext, token: string): Promise<string> => {
  const read = await answerOf(request, token, 'read_shop', { operation: 'AdminAgentSettings.get' });
  const goal = settingsSchema.parse(read).answer.settings.find(({ key }) => key === 'growth.goal');
  const input = { change: { key: 'growth.goal', value: goal?.value }, expectedVersion: goal?.version };
  const prepared = await answerOf(request, token, 'prepare_change', { operation: 'AdminAgentSettings.change', input });
  return z.object({ changeId: z.uuid() }).parse(prepared).changeId;
};

/** Proposes a price for a product that has one, and says for which. A product has one open proposal at a time. */
const proposePrice = async (request: APIRequestContext, token: string, ofWidth: number): Promise<string> => {
  const contentOf = (name: string, input: object) => answerOf(request, token, name, input);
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
  const door = page.getByRole('switch', { name: /Mở cho ứng dụng kết nối/ });
  await expect(door).toBeVisible();
  // Both widths share one shop.
  if (!(await door.isChecked())) await door.click();
  await expect(page.getByText(RESOURCE)).toBeVisible();

  const application = await startApplication();
  await page.goto(application.address);
  await expect(page.getByRole('heading', { name: 'Cho Claude Code kết nối với cửa hàng?' })).toBeVisible();
  const { host } = new URL(application.returnAddress);
  await expect(page.getByText(host)).toBeVisible();
  const orderRights = page.getByRole('group', { name: 'Đơn hàng, giao hàng và trả hàng' });
  await expect(orderRights.getByRole('checkbox', { name: 'Xem' })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Xem dữ liệu cá nhân của khách và đối tác' })).not.toBeChecked();
  await page.getByLabel(/Mật khẩu của bạn/).fill(ACCOUNTS.admin.password);
  await page.getByRole('button', { name: 'Cho phép', exact: true }).click();
  await expect(page.getByText('Back in Claude Code')).toBeVisible();

  const token = await application.exchange(request);
  application.stop();
  const answer = await useTool(request, token);
  expect(answer.status()).toBe(200);
  expect(await answer.text()).toContain('Claude Code');
  const account = { operation: 'AdminAccount.list', input: { perPage: 1 } };
  expect(await (await useTool(request, token, 'read_shop', account)).text()).toContain('it lacks shop:read');
  const orders = { operation: 'AdminOrder.list', input: { perPage: 1 } };
  expect(await (await useTool(request, token, 'read_shop', orders)).text()).not.toContain('isError');

  const product = await proposePrice(request, token, project.name === 'phone' ? 0 : 1);
  await page.goto('/admin/ai/connections/proposals');
  const proposal = page.getByRole('row').filter({ hasText: product });
  await expect(proposal).toContainText('Kiểm thử đề xuất giá');
  // Both widths share one shop, so the price stays as it is.
  await proposal.getByRole('button', { name: /^Từ chối/ }).click();
  await expect(proposal).toBeHidden();

  const changeId = await prepareSettings(request, token);
  const asked = z.object({ link: z.url() }).parse(await answerOf(request, token, 'confirm_change', { changeId }));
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
    expect(await (await useTool(request, token, 'confirm_change', { changeId })).text()).not.toContain('isError');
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
  await expect(connection).toBeHidden();
  expect((await useTool(request, token)).status()).toBe(401);
});
