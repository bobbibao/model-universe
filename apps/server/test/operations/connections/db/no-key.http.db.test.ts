import { afterAll, beforeAll, expect, it } from 'vitest';
import { type ConnectionsTestbed, createConnectionsTestbed } from '../connections-testbed.js';

let bed: ConnectionsTestbed;
beforeAll(async () => {
  bed = await createConnectionsTestbed({ isOn: false, key: '' });
});
afterAll(() => bed.app.close());

it('starts without a key, and says so when the owner wants to turn connections on', async () => {
  const { body } = await bed.http().get('/api/v1/admin/connections').set(bed.owner).expect(200);
  expect(body).toMatchObject({ isOn: false, isConfigured: false });
  const refused = await bed.turn(true);
  expect([refused.status, (refused.body as { reason: string }).reason]).toEqual([503, 'CONNECTIONS_NOT_CONFIGURED']);
  await bed.http().get('/.well-known/oauth-authorization-server').expect(404);
});
