import { afterAll, beforeAll, expect, it } from 'vitest';
import { CHATGPT } from '../chatgpt.js';
import { type ConnectionsTestbed, createConnectionsTestbed } from '../connections-testbed.js';

let bed: ConnectionsTestbed;
beforeAll(async () => {
  bed = await createConnectionsTestbed();
});
afterAll(() => bed.app.close());

it('does not know a ChatGPT whose document names other keys, and does not read them', async () => {
  const elsewhere = 'https://chatgpt.com.evil.example/jwks.json';
  bed.web.changesOfChatgpt = { jwks_uri: elsewhere };
  const { answer, location } = await bed.openBrowser().ask(CHATGPT);
  expect(answer.status).toBe(400);
  expect(location).toBe('');
  expect(bed.web.asked).toEqual([CHATGPT.clientId]);
});
