import { describe, expect, it } from 'vitest';
import { envSchema } from './env.schema.js';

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
    });
  });

  it.each([
    ['a missing database', { DATABASE_URL: undefined }],
    ['a wrong port', { PORT: 'http' }],
    ['a QR that lives too long', { PAYOS_LINK_MINUTES: '1441' }],
    ['a part of the payOS credentials', { PAYOS_CLIENT_ID: 'id' }],
    ['a short signing key', { BANK_EVENT_SIGNING_SECRET: 'x'.repeat(31) }],
  ])('refuses %s', (_, wrong) => {
    expect(envSchema.safeParse({ ...valid, ...wrong }).success).toBe(false);
  });
});
