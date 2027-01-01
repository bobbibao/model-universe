import { randomBytes } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { expect, it } from 'vitest';
import { SecretCipher } from '#modules/customers/identity/infrastructure/crypto/secret.cipher.js';
import type { Env } from '#platform/config/env.schema.js';

const cipherWith = (key?: string) => new SecretCipher(new ConfigService<Env, true>({ SECOND_FACTOR_KEY: key }));
const newKey = () => randomBytes(32).toString('base64');

it('opens a secret only with the same key, in the same place and unchanged', () => {
  const cipher = cipherWith(newKey());
  const stored = cipher.encrypt('of the app', 'person:1');
  expect(stored).not.toBe(cipher.encrypt('of the app', 'person:1'));
  expect(cipher.decrypt(stored, 'person:1')).toBe('of the app');
  expect(() => cipher.decrypt(stored, 'person:2')).toThrow();
  expect(() => cipherWith(newKey()).decrypt(stored, 'person:1')).toThrow();
  const changed = Buffer.from(stored, 'base64');
  changed[changed.length - 1]! ^= 1;
  expect(() => cipher.decrypt(changed.toString('base64'), 'person:1')).toThrow();
});

it('refuses to work without a key', () => {
  expect(() => cipherWith().encrypt('of the app', 'person:1')).toThrow(
    expect.objectContaining({ reason: 'SECOND_FACTOR_NOT_CONFIGURED' }),
  );
});
