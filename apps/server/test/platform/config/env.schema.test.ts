import { describe, expect, it } from 'vitest';
import { envSchema } from '#platform/config/env.schema.js';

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
      REFUND_TO_SOURCE_AUTO: true,
    });
  });

  it.each(['off', 'OFF', 'false', '0'])('turns automatic refunds off with %s', (REFUND_TO_SOURCE_AUTO) => {
    expect(envSchema.parse({ ...valid, REFUND_TO_SOURCE_AUTO }).REFUND_TO_SOURCE_AUTO).toBe(false);
  });

  it.each([
    ['a missing database', { DATABASE_URL: undefined }],
    ['a wrong port', { PORT: 'http' }],
    ['a QR that lives too long', { PAYOS_LINK_MINUTES: '1441' }],
    ['a part of the Google credentials', { GOOGLE_CLIENT_ID: 'id' }],
    ['a part of the payOS credentials', { PAYOS_CLIENT_ID: 'id' }],
    ['a part of the payout credentials', { PAYOS_PAYOUT_API_KEY: 'key' }],
    ['an unclear switch', { REFUND_TO_SOURCE_AUTO: 'maybe' }],
    ['a short signing key', { BANK_EVENT_SIGNING_SECRET: 'x'.repeat(31) }],
  ])('refuses %s', (_, wrong) => {
    expect(envSchema.safeParse({ ...valid, ...wrong }).success).toBe(false);
  });
});
