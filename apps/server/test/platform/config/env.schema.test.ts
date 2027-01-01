import { describe, expect, it } from 'vitest';
import { configSchema, envSchema } from '#platform/config/env.schema.js';

const valid = {
  DATABASE_URL: 'postgres://user:secret@localhost:5432/shop',
  REDIS_URL: 'redis://localhost:6379',
  SHOP_PUBLIC_URL: 'https://shop.example/',
};

describe('envSchema', () => {
  it('fills the defaults, turns numbers into numbers and treats empty secrets as unset', () => {
    expect(envSchema.parse({ ...valid, PORT: '4000', PAYOS_API_KEY: '' })).toMatchObject({
      PORT: 4000,
      SHOP_PUBLIC_URL: 'https://shop.example',
      PAYOS_LINK_MINUTES: 30,
      PAYOS_API_KEY: undefined,
      DISABLE_BACKGROUND_JOBS: false,
      REFUND_PAYOUT_WAY: 'manual',
      REFUND_TO_SOURCE_AUTO: false,
    });
  });

  it.each([
    ['off', false],
    ['OFF', false],
    ['false', false],
    ['0', false],
    ['on', true],
  ])('reads the switch of automatic refunds: %s', (REFUND_TO_SOURCE_AUTO, isOn) => {
    expect(envSchema.parse({ ...valid, REFUND_TO_SOURCE_AUTO }).REFUND_TO_SOURCE_AUTO).toBe(isOn);
  });

  it('finds the admin site in the shop until it has an address of its own', () => {
    expect(configSchema.parse({ ...valid, ADMIN_PUBLIC_URL: '' }).ADMIN_PUBLIC_URL).toBe('https://shop.example');
    const ADMIN_PUBLIC_URL = 'https://admin.example/';
    expect(configSchema.parse({ ...valid, ADMIN_PUBLIC_URL }).ADMIN_PUBLIC_URL).toBe('https://admin.example');
  });

  it('simulates marketing until somebody asks for the real accounts', () => {
    const modes = { META_ADS_MODE: '', TIKTOK_ADS_MODE: 'live', META_GRAPH_API_VERSION: '' };
    expect(envSchema.parse({ ...valid, ...modes })).toMatchObject({
      FACEBOOK_PAGE_MODE: 'fake',
      META_ADS_MODE: 'fake',
      TIKTOK_ADS_MODE: 'live',
      META_GRAPH_API_VERSION: 'v24.0',
    });
  });

  it.each([
    ['an unknown way to advertise', { META_ADS_MODE: 'test' }],
    ['a missing database', { DATABASE_URL: undefined }],
    ['a wrong port', { PORT: 'http' }],
    ['a QR that lives too long', { PAYOS_LINK_MINUTES: '1441' }],
    ['a part of the Google credentials', { GOOGLE_CLIENT_ID: 'id' }],
    ['a part of the payOS credentials', { PAYOS_CLIENT_ID: 'id' }],
    ['a part of the receiving account', { SHOP_BANK_NAME: 'bank' }],
    ['a part of the payout credentials', { PAYOS_PAYOUT_API_KEY: 'key' }],
    ['a part of the file storage', { R2_ENDPOINT: 'https://account.r2.cloudflarestorage.com' }],
    ['an unknown way to pay refunds', { REFUND_PAYOUT_WAY: 'bank' }],
    ['an unclear switch', { REFUND_TO_SOURCE_AUTO: 'maybe' }],
    ['a short signing key', { BANK_EVENT_SIGNING_SECRET: 'x'.repeat(31) }],
  ])('refuses %s', (_, wrong) => {
    expect(envSchema.safeParse({ ...valid, ...wrong }).success).toBe(false);
  });
});
