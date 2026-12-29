import { afterAll, beforeAll, expect, it } from 'vitest';
import { CONNECTION_SCOPES } from '#modules/operations/connections/index.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import {
  CLAUDE,
  CLAUDE_CODE,
  type ConnectionsTestbed,
  createConnectionsTestbed,
  SHOP,
} from '../connections-testbed.js';

let bed: ConnectionsTestbed;
beforeAll(async () => {
  bed = await createConnectionsTestbed();
});
afterAll(() => bed.app.close());

it('goes from the application to the consent page and back, always at the address of the shop', async () => {
  for (const host of ['shop.example', 'admin.shop.example']) {
    const browser = bed.openBrowser(host);
    const { answer, location, requestId, verifier } = await browser.ask();
    expect([answer.status, location]).toEqual([303, `${SHOP}/admin/ai/connections/allow/${requestId}`]);
    expect((await browser.look(requestId)).body).toEqual({
      ...{ application: 'Claude Code', returnHost: 'localhost:3118', isOnOwnComputer: true },
      scopes: [...CONNECTION_SCOPES],
    });

    const allowed = await browser.allow(requestId);
    expect((allowed.body as { continueTo: string }).continueTo).toBe(`${SHOP}/api/oauth/authorize/${requestId}`);
    const back = await browser.goBack(allowed);
    expect(`${back.origin}${back.pathname}`).toBe(CLAUDE_CODE.returnAddress);
    expect(Object.fromEntries(back.searchParams)).toMatchObject({ state: 'of the application', iss: SHOP });

    const tokens = await bed.exchange(back.searchParams.get('code')!, verifier);
    expect(tokens).toMatchObject({ status: 200, expires_in: 900, scope: 'products:read products:write orders:read' });
    expect(await bed.statusWith(tokens.access_token)).toBe(200);
  }
});

it('says what the application may do, and gives a token only that much', async () => {
  const { status, scope } = await bed.connect({ application: CLAUDE, scopes: ['products:read'] });
  expect([status, scope]).toEqual([200, 'products:read']);

  const browser = bed.openBrowser();
  const { requestId } = await browser.ask(CLAUDE, { scope: 'products:read' });
  expect((await browser.look(requestId)).body).toMatchObject({ returnHost: 'claude.ai', isOnOwnComputer: false });
  expect((await browser.allow(requestId)).body).toMatchObject({ reason: 'CONNECTION_SCOPES' });
});

it('asks again for every new connection, in the same browser too', async () => {
  const { browser } = await bed.connect();
  const again = await browser.ask();
  expect(again.location).toContain('/admin/ai/connections/allow/');
  const silent = await browser.ask(CLAUDE_CODE, { prompt: 'none' });
  expect(new URL(silent.location).searchParams.get('error')).toMatch(/required/);
});

it('ignores a scope it does not know, and gives no identity of the person', async () => {
  const answerTo = async (scope: string) => {
    const browser = bed.openBrowser();
    const { requestId, verifier } = await browser.ask(CLAUDE_CODE, { scope, prompt: 'consent' });
    const { searchParams } = await browser.goBack(await browser.allow(requestId, ['products:read']));
    return { code: searchParams.get('code'), error: searchParams.get('error'), verifier };
  };
  const { code, verifier } = await answerTo('offline_access email products:read');
  const { access_token: token, ...tokens } = await bed.exchange(code!, verifier);
  expect(await bed.statusWith(token)).toBe(200);
  expect(tokens).not.toHaveProperty('id_token');
  expect(await answerTo('openid products:read')).toMatchObject({ code: null, error: 'access_denied' });
});

it('sends the application away when the person refuses', async () => {
  const browser = bed.openBrowser();
  const { requestId } = await browser.ask();
  const refused = await browser.send('post', `/api/v1/admin/connections/requests/${requestId}/refuse`);
  const back = await browser.goBack(refused);
  expect([back.searchParams.get('error'), back.searchParams.get('code')]).toEqual(['access_denied', null]);
});

it('refuses who is not on the list, another address to return to, and a sign-in without PKCE', async () => {
  const browser = bed.openBrowser();
  const asked = bed.web.asked.length;
  const strangers = [
    { client_id: 'https://claude.ai.example/oauth/claude-code-client-metadata' },
    { client_id: 'https://claude.ai/oauth/other-metadata' },
    { client_id: 'https://169.254.169.254/latest/meta-data' },
  ];
  for (const stranger of strangers) {
    const { answer } = await browser.ask(CLAUDE_CODE, stranger);
    expect([answer.status, answer.type]).toEqual([400, 'text/html']);
  }
  expect(bed.web.asked).toHaveLength(asked);

  const elsewhere = ['http://localhost:3118/other', 'http://evil.example/callback', 'https://localhost:3118/callback'];
  for (const redirect_uri of elsewhere) {
    const { answer } = await browser.ask(CLAUDE_CODE, { redirect_uri });
    expect([answer.status, answer.get('Location')]).toEqual([400, undefined]);
  }
  const web = await browser.ask(CLAUDE, { redirect_uri: 'https://claude.ai/api/mcp/other' });
  expect(web.answer.status).toBe(400);

  const errorOf = async (changes: Record<string, string | undefined>) =>
    new URL((await browser.ask(CLAUDE_CODE, changes)).location).searchParams.get('error');
  expect(await errorOf({ code_challenge: undefined, code_challenge_method: undefined })).toBe('invalid_request');
  expect(await errorOf({ code_challenge_method: 'plain' })).toBe('invalid_request');
  expect(await errorOf({ resource: `${SHOP}/api/mcp` })).toBe('invalid_target');
});

it('answers a request only in the browser that brought it, and only for an admin who gave the password again', async () => {
  const browser = bed.openBrowser();
  const { requestId } = await browser.ask();
  const other = bed.openBrowser();
  expect((await other.look(requestId)).body).toMatchObject({ reason: 'CONNECTION_REQUEST_ENDED' });
  expect((await other.allow(requestId)).status).toBe(404);

  const staffId = await bed.addUser('STAFF');
  const people = [
    { who: {}, status: 401 },
    { who: signedInAs({ userId: staffId, role: 'STAFF', scopes: ['ai', 'shop'], hasStepUp: true }), status: 403 },
    { who: signedInAs({ userId: bed.ownerId, role: 'ADMIN', isOwner: true }), status: 403 },
    // Says admin, but the account is none any more.
    { who: signedInAs({ userId: staffId, role: 'ADMIN', hasStepUp: true }), status: 403 },
  ];
  for (const { who, status } of people) {
    const person = bed.openBrowser('shop.example', who);
    for (const [name, value] of browser.cookies) person.cookies.set(name, value);
    expect((await person.allow(requestId)).status).toBe(status);
  }
  expect((await browser.allow(requestId)).status).toBe(200);
});

it('makes one connection of a button that is pressed twice', async () => {
  const browser = bed.openBrowser();
  const { requestId } = await browser.ask();
  const answers = await Promise.all([browser.allow(requestId), browser.allow(requestId)]);
  expect(answers.map(({ status }) => status)).toEqual([200, 200]);
  expect((await browser.allow(requestId)).status).toBe(200);
  const [entries] = await bed.readRows<{ count: number }>(
    `SELECT count(*)::int AS count FROM audit.audit_event WHERE action = 'connections.allow'
      AND entity_id = (SELECT max(id)::text FROM connections.connection)`,
  );
  expect(entries).toEqual({ count: 1 });
});
