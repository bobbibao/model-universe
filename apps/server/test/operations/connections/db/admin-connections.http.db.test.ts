import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connectionAllowedEvent } from '#events/connections.events.js';
import { SCOPES_OF } from '#modules/operations/connections/index.js';
import { AnnounceConnectionAllowedHandler } from '#modules/operations/notifications/application/announcements/operations/announce-connection-allowed.handler.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { type ConnectionsTestbed, createConnectionsTestbed, RESOURCE, SHOP } from '../connections-testbed.js';

const URL = '/api/v1/admin/connections';
interface IList {
  readonly switches: { readonly name: string; readonly isOn: boolean; readonly version: number }[];
  readonly connections: { readonly id: number; readonly application: string; readonly lastUsedAt: string | null }[];
}

let bed: ConnectionsTestbed;
beforeAll(async () => {
  bed = await createConnectionsTestbed({ isOn: false });
});
afterAll(() => bed.app.close());

const list = async (who = bed.owner) => (await bed.http().get(URL).set(who).expect(200)).body as IList;
const admin = async () => signedInAs({ userId: await bed.addUser(), role: 'ADMIN', hasStepUp: true });
const auditOf = (action: string) =>
  bed.readRows(
    `SELECT actor_user_id AS "userId", diff FROM audit.audit_event WHERE action = :action ORDER BY id DESC LIMIT 1`,
    { action },
  );

describe('while connections are off, as they are at first', () => {
  const ADDRESSES = [
    ['get', '/.well-known/oauth-authorization-server'],
    ['get', '/.well-known/oauth-protected-resource'],
    ['get', '/.well-known/oauth-protected-resource/api/mcp/admin'],
    ['get', '/api/oauth/authorize?client_id=x'],
    ['get', '/api/oauth/authorize/abcdefghijklmnopqrstu'],
    ['get', '/api/oauth/jwks'],
    ['post', '/api/oauth/token'],
    ['post', '/api/oauth/revoke'],
    ['post', '/api/mcp/admin'],
    ['get', '/api/mcp/admin'],
    // Express takes these for the same.
    ['post', '/api/MCP/admin/'],
    ['post', '/api/OAuth/token/'],
    ['get', '/.well-known/OAuth-protected-resource/'],
  ] as const;

  it.each(ADDRESSES)('has nothing at %s %s', async (method, address) => {
    const answer = await bed.http()[method](address);
    expect(answer.status).toBe(404);
    expect(answer.text).not.toMatch(/oauth|mcp/i);
  });

  it('answers at each of them once they are on, and tokens end with the switch', async () => {
    expect(await list()).toMatchObject({
      ...{ isConfigured: true, address: RESOURCE, customerCount: 0 },
      switches: ['admin', 'shop', 'shop-bridge'].map((name) => ({ name, isOn: false, version: 0 })),
    });
    expect((await bed.turn(true)).status).toBe(204);
    for (const [method, address] of ADDRESSES) expect((await bed.http()[method](address)).status).not.toBe(404);

    const { access_token: token, refresh_token: refreshToken } = await bed.connect();
    expect(await bed.statusWith(token)).toBe(200);
    await bed.turn(false);
    expect(await bed.statusWith(token)).toBe(404);
    expect((await bed.refresh(refreshToken)).status).toBe(404);
    expect(await auditOf('connections.switch')).toEqual([
      { userId: bed.ownerId, diff: { name: 'admin', isOn: false } },
    ]);
    // The public endpoint is another thing.
    expect((await bed.http().post('/api/mcp')).status).not.toBe(404);
    await bed.turn(true);
  });
});

it('names only addresses of the shop, whatever host is asked', async () => {
  for (const host of ['shop.example', 'admin.shop.example', 'evil.example']) {
    const ask = async (path: string) => (await bed.http().get(path).set('Host', host).expect(200)).body as object;
    expect(await ask('/.well-known/oauth-protected-resource/api/mcp/admin')).toMatchObject({
      ...{ resource: RESOURCE, authorization_servers: [SHOP], scopes_supported: [...SCOPES_OF.admin] },
    });
    expect(await ask('/.well-known/oauth-authorization-server')).toMatchObject({
      ...{ issuer: SHOP, authorization_endpoint: `${SHOP}/api/oauth/authorize` },
      ...{ token_endpoint: `${SHOP}/api/oauth/token`, revocation_endpoint: `${SHOP}/api/oauth/revoke` },
      ...{ code_challenge_methods_supported: ['S256'], client_id_metadata_document_supported: true },
    });
    expect(await ask('/.well-known/oauth-authorization-server')).not.toHaveProperty('registration_endpoint');
  }
});

it('is turned on and off by the owner only, and not over the change of somebody else', async () => {
  const { version } = (await list()).switches[0]!;
  const change = async (who: Record<string, string>, expectedVersion = version) =>
    bed.http().put(`${URL}/switch`).set(who).send({ name: 'admin', isOn: true, expectedVersion });
  expect((await change(await admin())).status).toBe(403);
  expect((await change(bed.owner, version - 1)).body).toMatchObject({ reason: 'SETTINGS_CHANGED' });
});

it('shows an admin their own connections and the owner all, and lets them withdraw no others', async () => {
  const [first, second] = [await admin(), await admin()];
  const { access_token: token } = await bed.connect({ actor: first });
  const { access_token: other } = await bed.connect({ actor: second });
  const [mine] = (await list(first)).connections;
  const [theirs] = (await list(second)).connections;
  expect((await list(first)).connections).toHaveLength(1);
  expect(mine).toMatchObject({
    ...{ application: 'Claude Code', returnHost: 'localhost:3118', allowedBy: 'Mới Người' },
    scopes: ['products:read', 'products:write', 'orders:read'],
  });
  expect((await list()).connections.map(({ id }) => id)).toEqual(expect.arrayContaining([mine!.id, theirs!.id]));

  const withdraw = (id: number, who: Record<string, string>) => bed.http().delete(`${URL}/${id}`).set(who);
  expect((await withdraw(theirs!.id, first)).body).toMatchObject({ reason: 'CONNECTION_ENDED' });
  expect(await bed.statusWith(other)).toBe(200);
  await withdraw(mine!.id, first).expect(204);
  expect(await bed.statusWith(token)).toBe(401);
  await withdraw(theirs!.id, bed.owner).expect(204);
  expect(await bed.statusWith(other)).toBe(401);
  expect(await auditOf('connections.withdraw')).toMatchObject([{ userId: bed.ownerId }]);
  await withdraw(theirs!.id, bed.owner).expect(404);
});

it('tells the admins of every new connection', async () => {
  await bed.connect({ scopes: ['products:read'] });
  const [message] = await bed.readRows<{ payload: object; topic: string }>(
    'SELECT topic, payload FROM outbox.messages ORDER BY created_at DESC LIMIT 1',
  );
  expect(message).toMatchObject({
    topic: 'connections.ConnectionAllowed.v1',
    payload: { userId: bed.ownerId, application: 'Claude Code', scopes: ['products:read'] },
  });
  const event = connectionAllowedEvent.of({
    ...{ connectionId: 77, userId: bed.ownerId, audience: 'admin', application: 'Claude', returnHost: 'claude.ai' },
    scopes: ['products:read', 'products:write'],
  });
  await bed.app.get(AnnounceConnectionAllowedHandler, { strict: false }).handle({
    ...{ id: randomUUID(), occurredAt: new Date(), type: connectionAllowedEvent.type },
    payload: event.payload,
  });
  const notices = await bed.readRows<{ row: string }>('SELECT n::text AS row FROM notifications.admin_notification n');
  expect(notices.map(({ row }) => row).join()).toMatch(/Claude vừa được kết nối.*claude\.ai.*xem và thay đổi/s);
});

it('says when a connection was last used', async () => {
  const actor = await admin();
  const { access_token: token } = await bed.connect({ actor });
  await bed.statusWith(token);
  const [connection] = (await list(actor)).connections;
  expect(Date.now() - Date.parse(connection!.lastUsedAt!)).toBeLessThan(60_000);
});

it('is not for staff or strangers', async () => {
  const staff = signedInAs({ userId: await bed.addUser('STAFF'), role: 'STAFF', scopes: ['ai', 'shop'] });
  await bed.http().get(URL).set(staff).expect(403);
  await bed.http().delete(`${URL}/1`).set(staff).expect(403);
  await bed.http().get(URL).expect(401);
  await bed.http().put(`${URL}/switch`).send({ name: 'admin', isOn: true, expectedVersion: 0 }).expect(401);
  await bed.http().get(`${URL}/requests/abcdefghijklmnopqrstu`).set(staff).expect(403);
  await bed.http().get(`${URL}/requests/abcdefghijklmnopqrstu`).expect(401);
});
