import type { Response } from 'supertest';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import {
  ACCOUNT_RESOURCE,
  CLAUDE_CODE,
  type ConnectionsTestbed,
  createConnectionsTestbed,
} from '../connections-testbed.js';

// An admin site with an address of its own: everything of its applications is there, and the shop knows nothing of it.
const HOST = 'admin.example';
const RESOURCE = `https://${HOST}/api/mcp/admin`;

let bed: ConnectionsTestbed;
beforeAll(async () => {
  vi.stubEnv('ADMIN_PUBLIC_URL', `https://${HOST}`);
  bed = await createConnectionsTestbed();
  await bed.turn(true, 'shop');
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await bed.app.close();
});

const metadata = (host: string, name: string) => bed.http().get(`/.well-known/${name}`).set('Host', host);
const exchange = (host: string, code: string, verifier: string): Promise<Response> =>
  bed
    .http()
    .post('/api/oauth/token')
    .set('Host', host)
    .type('form')
    .send({ grant_type: 'authorization_code', code, code_verifier: verifier, client_id: CLAUDE_CODE.clientId })
    .send({ redirect_uri: CLAUDE_CODE.returnAddress, resource: RESOURCE })
    .then((answer) => answer);

it('tells each application where to sign in', async () => {
  const issuerAt = async (host: string) =>
    ((await metadata(host, 'oauth-authorization-server')).body as { issuer: string }).issuer;
  expect(await issuerAt(HOST)).toBe(`https://${HOST}`);
  expect(await issuerAt('shop.example')).toBe('https://shop.example');
  const admin = await metadata(HOST, 'oauth-protected-resource/api/mcp/admin');
  expect(admin.body).toMatchObject({ resource: RESOURCE, authorization_servers: [`https://${HOST}`] });
  const account = await metadata('shop.example', 'oauth-protected-resource/api/mcp/account');
  expect(account.body).toMatchObject({ resource: ACCOUNT_RESOURCE, authorization_servers: ['https://shop.example'] });
});

it('signs an admin in at the admin site from the first page to the token', async () => {
  const browser = bed.openBrowser(HOST);
  const { location, requestId, verifier } = await browser.ask(CLAUDE_CODE, { resource: RESOURCE });
  expect(location).toBe(`https://${HOST}/admin/ai/connections/allow/${requestId}`);
  const back = await browser.goBack(await browser.allow(requestId));
  const { status, body } = await exchange(HOST, back.searchParams.get('code')!, verifier);
  expect(status).toBe(200);
  const answer = await bed.callTool((body as { access_token: string }).access_token);
  expect(answer.status).toBe(200);
});

it('lets nobody into the admin site by way of the shop', async () => {
  const { location } = await bed.openBrowser('shop.example').ask(CLAUDE_CODE, { resource: RESOURCE });
  expect(location).toContain('error=invalid_target');
});
