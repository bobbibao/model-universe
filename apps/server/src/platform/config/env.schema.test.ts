import { describe, expect, it } from 'vitest';
import { envSchema } from './env.schema.js';

const valid = { DATABASE_URL: 'postgres://user:secret@localhost:5432/shop' };

describe('envSchema', () => {
  it('fills the defaults and turns numbers into numbers', () => {
    expect(envSchema.parse({ ...valid, PORT: '4000' })).toMatchObject({ PORT: 4000, DATABASE_POOL_MAX: 10 });
  });

  it('refuses a missing database and a wrong port', () => {
    expect(envSchema.safeParse({}).success).toBe(false);
    expect(envSchema.safeParse({ ...valid, PORT: 'http' }).success).toBe(false);
  });
});
