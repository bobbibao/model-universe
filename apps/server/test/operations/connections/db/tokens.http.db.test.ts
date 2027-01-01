import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { ConnectionsFacade } from '#modules/operations/connections/index.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { CLAUDE, type ConnectionsTestbed, createConnectionsTestbed, RESOURCE } from '../connections-testbed.js';

let bed: ConnectionsTestbed;
beforeAll(async () => {
  bed = await createConnectionsTestbed();
});
afterAll(() => bed.app.close());
beforeEach(() => vi.useRealTimers());

const ADDRESS = '198.51.100.1';
const DAY_MS = 86_400_000;
/** Only the clock: the database and the network go on. */
const goForward = (ms: number) => vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + ms });

it('opens nothing without a token, with one of somebody else, or with the cookie of the admin site', async () => {
  const refused = await bed.callTool(undefined);
  expect(refused.status).toBe(401);
  expect(refused.get('WWW-Authenticate')).toContain(
    'resource_metadata="https://shop.example/.well-known/oauth-protected-resource/api/mcp/admin"',
  );
  expect(await bed.statusWith('made-up')).toBe(401);
  expect((await bed.callTool(undefined, 'get_connection', { headers: bed.owner })).status).toBe(401);

  // And a token is worth nothing in the rest of the shop.
  const { access_token: token } = await bed.connect();
  const headers = { Authorization: `Bearer ${token}` };
  await bed.http().get('/api/v1/admin/connections').set(headers).expect(401);
  await bed.http().get('/api/v1/admin/products').set(headers).expect(401);
});

it('refuses a token for another address, and a tool the token is not for', async () => {
  const { access_token: token } = await bed.connect();
  await bed.sequelize.query(
    `UPDATE connections.oauth_record SET payload = jsonb_set(payload, '{aud}', '"https://shop.example/api/mcp"')
      WHERE kind = 'AccessToken' AND expires_at = (SELECT max(expires_at) FROM connections.oauth_record WHERE kind = 'AccessToken')`,
  );
  expect(await bed.statusWith(token)).toBe(401);

  const onlyWrites = await bed.connect({ scopes: ['products:write'] });
  const refused = await bed.callTool(onlyWrites.access_token, 'list_shop_products');
  expect(refused.status).toBe(403);
  expect(refused.get('WWW-Authenticate')).toMatch(/insufficient_scope.*products:read/);
});

it('gives a code away once; a second time ends what the first one gave', async () => {
  const { access_token: token, code, verifier } = await bed.connect();
  expect(await bed.statusWith(token)).toBe(200);
  expect(await bed.exchange(code, verifier)).toMatchObject({ status: 400, error: 'invalid_grant' });
  expect(await bed.statusWith(token)).toBe(401);
});

it('refuses a code with another verifier, application or address to return to', async () => {
  const ask = async () => {
    const browser = bed.openBrowser();
    const { requestId, verifier } = await browser.ask();
    const back = await browser.goBack(await browser.allow(requestId));
    return { code: back.searchParams.get('code')!, verifier };
  };
  const first = await ask();
  expect(await bed.exchange(first.code, 'w'.repeat(43))).toMatchObject({ status: 400, error: 'invalid_grant' });
  const second = await ask();
  expect(await bed.exchange(second.code, second.verifier, CLAUDE)).toMatchObject({ error: 'invalid_grant' });
  const third = await ask();
  const elsewhere = { redirect_uri: 'http://localhost:4000/callback' };
  expect(await bed.exchange(third.code, third.verifier, undefined, elsewhere)).toMatchObject({
    error: 'invalid_grant',
  });
});

it('gives a new pair for a refresh token, and ends the connection when an old one comes back', async () => {
  const first = await bed.connect();
  const second = await bed.refresh(first.refresh_token);
  expect(second).toMatchObject({ status: 200, expires_in: 900 });
  expect(second.refresh_token).not.toBe(first.refresh_token);
  expect(await bed.statusWith(second.access_token)).toBe(200);

  expect(await bed.refresh(first.refresh_token)).toMatchObject({ status: 400, error: 'invalid_grant' });
  expect(await bed.statusWith(second.access_token)).toBe(401);
  expect(await bed.refresh(second.refresh_token)).toMatchObject({ error: 'invalid_grant' });
  const [last] = await bed.readRows(`SELECT end_reason FROM connections.connection ORDER BY id DESC LIMIT 1`);
  expect(last).toEqual({ end_reason: 'revoked' });
});

it('gives one new pair to two requests with the same refresh token', async () => {
  const { refresh_token: token } = await bed.connect();
  const answers = await Promise.all([bed.refresh(token), bed.refresh(token)]);
  expect(answers.filter(({ status }) => status === 200).length).toBeLessThanOrEqual(1);
});

it('ends an access token after 15 minutes, an unused connection after 30 days and any after 90', async () => {
  const { access_token: token, refresh_token: first } = await bed.connect();
  goForward(16 * 60_000);
  expect(await bed.statusWith(token)).toBe(401);
  let { refresh_token: refreshToken } = await bed.refresh(first);
  for (let day = 25; day < 90; day += 25) {
    goForward(25 * DAY_MS);
    const next = await bed.refresh(refreshToken);
    expect([day, next.status]).toEqual([day, 200]);
    refreshToken = next.refresh_token;
  }
  goForward(16 * DAY_MS);
  expect(await bed.refresh(refreshToken)).toMatchObject({ status: 400, error: 'invalid_grant' });
  vi.useRealTimers();

  const unused = await bed.connect();
  goForward(31 * DAY_MS);
  expect((await bed.refresh(unused.refresh_token)).status).toBe(400);
});

it.each([
  ['the role', `role = 'STAFF'`],
  ['the password', 'session_version = session_version + 1'],
  ['the account', 'is_active = false'],
])('ends the access of an admin at once who loses %s', async (_, change) => {
  const userId = await bed.addUser();
  const actor = signedInAs({ userId, role: 'ADMIN', hasStepUp: true });
  const { access_token: token, refresh_token: refreshToken } = await bed.connect({ actor });
  expect(await bed.statusWith(token)).toBe(200);
  await bed.sequelize.query(`UPDATE identity."user" SET ${change} WHERE id = ${userId}`);
  expect(await bed.statusWith(token)).toBe(401);
  expect((await bed.refresh(refreshToken)).status).toBe(400);
});

it('ends the connection when the application gives its token back', async () => {
  const { access_token: token, refresh_token: refreshToken } = await bed.connect();
  await bed
    .http()
    .post('/api/oauth/revoke')
    .type('form')
    .send({ token: refreshToken, client_id: 'https://claude.ai/oauth/claude-code-client-metadata' })
    .expect(200);
  expect(await bed.statusWith(token)).toBe(401);
});

it('keeps no code, token or verifier as it is, in no table', async () => {
  const { access_token: token, refresh_token: refreshToken, code, verifier } = await bed.connect();
  const rows = await bed.readRows<{ row: string }>(`
    SELECT r::text AS row FROM connections.oauth_record r UNION ALL SELECT c::text FROM connections.connection c
    UNION ALL SELECT a::text FROM audit.audit_event a UNION ALL SELECT o::text FROM outbox.messages o`);
  const everything = rows.map(({ row }) => row).join('\n');
  expect(everything).toContain(RESOURCE);
  for (const secret of [token, refreshToken, code, verifier]) expect(everything).not.toContain(secret);
});

it('lets one address try only so many tokens and sign-ins', async () => {
  const limits = [
    { path: '/api/oauth/token', method: 'post', max: 300 },
    { path: '/api/oauth/authorize', method: 'get', max: 60 },
  ] as const;
  for (const { path, method, max } of limits) {
    const tryOnce = async (_: unknown, index: number) => {
      const client = bed.http();
      const answer = await client[method](path).set('X-Forwarded-For', index === max ? '198.51.100.2' : ADDRESS);
      return answer.status;
    };
    const statuses = await Promise.all(Array.from({ length: max }, tryOnce));
    expect(statuses).not.toContain(429);
    expect(await tryOnce(null, 0)).toBe(429);
    expect(await tryOnce(null, max)).not.toBe(429);
  }
});

it('deletes ended codes and tokens with the job of the worker', async () => {
  const { refresh_token: refreshToken } = await bed.connect();
  await bed.sequelize.query(
    `UPDATE connections.oauth_record SET expires_at = now() - interval '1 second' WHERE kind <> 'RefreshToken'
      AND kind <> 'Grant'`,
  );
  await bed.app.get(ConnectionsFacade).removeEndedRecords();
  const kinds = await bed.readRows<{ kind: string }>(
    'SELECT DISTINCT kind FROM connections.oauth_record ORDER BY kind',
  );
  expect(kinds.map(({ kind }) => kind)).toEqual(['Grant', 'RefreshToken']);
  expect((await bed.refresh(refreshToken)).status).toBe(200);
});
