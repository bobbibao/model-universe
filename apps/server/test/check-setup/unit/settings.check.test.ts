import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import webPush from 'web-push';
import type { ICheck } from '../../../src/check-setup/check.js';
import { agentKeysCheck, connectionsKeyCheck, shopKeysCheck } from '../../../src/check-setup/checks/keys.check.js';
import {
  bankAccountCheck,
  formCheck,
  ownerCheck,
  testOnlyCheck,
} from '../../../src/check-setup/checks/settings.check.js';
import { webPushCheck } from '../../../src/check-setup/checks/web-push.check.js';
import { readSettings } from '#platform/config/read-settings.js';

const valid = {
  DATABASE_URL: 'postgres://mu:secret@postgres:5432/shop',
  REDIS_URL: 'redis://:secret@redis:6379',
  SHOP_PUBLIC_URL: 'https://shop.example',
};
const look = (check: ICheck, variables: NodeJS.ProcessEnv = {}) => check.run(readSettings({ ...valid, ...variables }));
const key = () => randomBytes(32).toString('base64');
const secret = () => randomBytes(32).toString('hex');

describe('the form of the values', () => {
  it('accepts empty groups, as Compose passes them', async () => {
    expect(await look(formCheck, { PAYOS_CLIENT_ID: '', R2_ENDPOINT: '' })).toMatchObject({ state: 'ok' });
  });

  it('names every wrong value at once, without the value', async () => {
    const { state, message } = await look(formCheck, {
      DATABASE_URL: 'postgres://mu:a/b@postgres:5432/shop',
      SMTP_PORT: 'my-port',
      SUPERAI_ORDER_MODE: 'real',
      CART_QUOTE_KEY: 'too-short',
    });
    expect(state).toBe('wrong');
    for (const name of ['POSTGRES_PASSWORD', 'SMTP_PORT', 'SUPERAI_ORDER_MODE', 'CART_QUOTE_KEY'])
      expect(message).toContain(name);
    expect(message).not.toMatch(/a\/b|my-port|real|too-short/);
  });

  it('names a group that is half filled', async () => {
    const { state, message } = await look(formCheck, { PAYOS_CLIENT_ID: 'client' });
    expect(state).toBe('wrong');
    expect(message).toContain('nhóm của PAYOS_CLIENT_ID');
  });
});

it.each([
  [{}, 'ok', ''],
  [{ DISABLE_BACKGROUND_JOBS: 'true' }, 'wrong', 'DISABLE_BACKGROUND_JOBS'],
  [{ SHOP_PUBLIC_URL: 'http://localhost:8080' }, 'wrong', 'localhost'],
  [{ SHOP_PUBLIC_URL: 'http://127.0.0.1:8080' }, 'wrong', 'localhost'],
])('names what is only for tests: %o', async (variables, state, word) => {
  const finding = await look(testOnlyCheck, variables);
  expect(finding.state).toBe(state);
  expect(finding.message).toContain(word);
});

it('wants an owner, and a real bank account or none', async () => {
  expect((await look(ownerCheck)).state).toBe('wrong');
  expect((await look(ownerCheck, { ADMIN_EMAIL: 'a@b.example' })).state).toBe('notice');
  expect((await look(ownerCheck, { ADMIN_EMAIL: 'a@b.example', ADMIN_PASSWORD: 'x' })).state).toBe('ok');
  const account = { SHOP_BANK_NAME: 'Bank', SHOP_BANK_ACCOUNT: '1' };
  expect((await look(bankAccountCheck)).state).toBe('empty');
  expect((await look(bankAccountCheck, account)).message).toContain('SHOP_BANK_HOLDER');
  expect((await look(bankAccountCheck, { ...account, SHOP_BANK_HOLDER: 'DEMO SHOP' })).state).toBe('wrong');
  expect((await look(bankAccountCheck, { ...account, SHOP_BANK_HOLDER: 'SHOP' })).state).toBe('ok');
});

describe('keys', () => {
  it('needs both keys of the shop, and different ones', async () => {
    const [first, second] = [key(), key()];
    expect((await look(shopKeysCheck)).state).toBe('wrong');
    expect((await look(shopKeysCheck, { SECOND_FACTOR_KEY: first })).message).toContain('CART_QUOTE_KEY');
    expect((await look(shopKeysCheck, { SECOND_FACTOR_KEY: first, CART_QUOTE_KEY: first })).state).toBe('wrong');
    expect((await look(shopKeysCheck, { SECOND_FACTOR_KEY: first, CART_QUOTE_KEY: second })).state).toBe('ok');
  });

  it('needs no key for connections, or one of its own', async () => {
    const [first, second] = [key(), key()];
    expect((await look(connectionsKeyCheck)).state).toBe('empty');
    expect((await look(connectionsKeyCheck, { CONNECTIONS_KEY: first })).state).toBe('ok');
    const both = { SECOND_FACTOR_KEY: second, CONNECTIONS_KEY: first };
    expect((await look(connectionsKeyCheck, both)).state).toBe('ok');
    expect((await look(connectionsKeyCheck, { ...both, CONNECTIONS_KEY: second })).state).toBe('wrong');
  });

  it('needs three long and different keys for the agent, or none', async () => {
    const keys = { AGENT_ACTOR_SECRET: secret(), AGENT_API_TOKEN: secret(), AGENT_APPROVAL_SECRET: secret() };
    const agentUrl = { AGENT_SERVER_URL: 'http://agent:2026' };
    expect((await look(agentKeysCheck)).state).toBe('empty');
    expect((await look(agentKeysCheck, agentUrl)).state).toBe('wrong');
    expect((await look(agentKeysCheck, { ...agentUrl, ...keys })).state).toBe('ok');
    const { state, message } = await look(agentKeysCheck, { ...keys, AGENT_API_TOKEN: 'short-key' });
    expect([state, message.includes('AGENT_API_TOKEN'), message.includes('short-key')]).toEqual(['wrong', true, false]);
    const repeated = await look(agentKeysCheck, { ...keys, AGENT_API_TOKEN: keys.AGENT_ACTOR_SECRET });
    expect(repeated.message).toContain('AGENT_ACTOR_SECRET, AGENT_API_TOKEN');
  });

  it('knows whether the keys of Web Push belong together', async () => {
    const [pair, other] = [webPush.generateVAPIDKeys(), webPush.generateVAPIDKeys()];
    const push = (VAPID_PUBLIC_KEY: string, VAPID_PRIVATE_KEY: string) =>
      look(webPushCheck, { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY });
    expect((await push(pair.publicKey, pair.privateKey)).state).toBe('ok');
    expect((await push(other.publicKey, pair.privateKey)).state).toBe('wrong');
  });
});
