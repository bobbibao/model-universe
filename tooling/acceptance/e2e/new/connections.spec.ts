import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { type AddressInfo } from 'node:net';
import { type APIRequestContext } from '@playwright/test';
import { z } from 'zod';
import { ACCOUNTS } from '../../src/shop/environment.ts';
import { expect, test } from '../test.ts';
import { continueAs } from './admin-session.ts';
import { closeNews } from './desk.ts';
import { STORE_URL } from './targets.ts';

const CLIENT_ID = 'https://claude.ai/oauth/claude-code-client-metadata';
const RESOURCE = `${STORE_URL}/api/mcp/admin`;
const tokenSchema = z.object({ access_token: z.string() });
const answerSchema = z.object({ result: z.object({ structuredContent: z.looseObject({}) }) });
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
      scope: 'products:read products:write orders:read customers:read',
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

/** Proposes a price for a product that has one, and says for which. A product has one open proposal at a time. */
const proposePrice = async (request: APIRequestContext, token: string, ofWidth: number): Promise<string> => {
  const contentOf = async (name: string, input: object): Promise<unknown> => {
    const answer = await useTool(request, token, name, input);
    // An event stream with one message.
    const [, message = ''] = /^data: (.*)$/m.exec(await answer.text()) ?? [];
    return answerSchema.parse(JSON.parse(message)).result.structuredContent;
  };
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
  await expect(page.getByRole('checkbox', { name: 'Xem đơn hàng, giao hàng và trả hàng' })).toBeChecked();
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

  await page.goto('/admin/ai/connections');
  const connection = page.getByRole('row').filter({ hasText: host });
  await expect(connection).toContainText('Xem sản phẩm, đơn hàng; sửa sản phẩm');
  await connection.getByRole('button', { name: /^Rút quyền của Claude Code/ }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Rút quyền' }).click();
  await expect(connection).toBeHidden();
  expect((await useTool(request, token)).status()).toBe(401);
});
