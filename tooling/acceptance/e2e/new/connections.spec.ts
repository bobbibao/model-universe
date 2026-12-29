import { createHash, randomBytes } from 'node:crypto';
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
    ...{ scope: 'products:read products:write', state: 'of-claude-code', code_challenge_method: 'S256' },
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

const useTool = (request: APIRequestContext, token: string) =>
  request.post('/api/mcp/admin', {
    headers: {
      ...{ accept: 'application/json, text/event-stream', authorization: `Bearer ${token}` },
      'mcp-protocol-version': '2025-06-18',
    },
    data: { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'get_connection', arguments: {} } },
  });

test('the owner lets Claude Code in and shows it out again', async ({ context, page, request }) => {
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
  await page.getByLabel(/Mật khẩu của bạn/).fill(ACCOUNTS.admin.password);
  await page.getByRole('button', { name: 'Cho phép', exact: true }).click();
  await expect(page.getByText('Back in Claude Code')).toBeVisible();

  const token = await application.exchange(request);
  application.stop();
  const answer = await useTool(request, token);
  expect(answer.status()).toBe(200);
  expect(await answer.text()).toContain('Claude Code');

  await page.goto('/admin/ai/connections');
  const connection = page.getByRole('row').filter({ hasText: host });
  await expect(connection).toContainText('Xem và sửa sản phẩm');
  await connection.getByRole('button', { name: /^Rút quyền của Claude Code/ }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Rút quyền' }).click();
  await expect(connection).toBeHidden();
  expect((await useTool(request, token)).status()).toBe(401);
});
