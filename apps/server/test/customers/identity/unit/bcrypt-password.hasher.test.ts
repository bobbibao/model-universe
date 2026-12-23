import { expect, it } from 'vitest';
import { BcryptPasswordHasher } from '#modules/customers/identity/infrastructure/bcrypt/bcrypt-password.hasher.js';

/** Written by bcryptjs 2.4.3, the library of apps/web-ecommerce. */
const HASH_OF_TODAY = '$2a$10$CFzQLz.KmXhSnVUmgAfBK.0NBDHZQWBjKiME39jVrig8ppd7drqK2';
const hasher = new BcryptPasswordHasher();

it('accepts the passwords people have today', async () => {
  expect(await hasher.verify('Mat-khau-cu-1', HASH_OF_TODAY)).toBe(true);
  expect(await hasher.verify('mat-khau-cu-1', HASH_OF_TODAY)).toBe(false);
});

it('refuses any password of an account that does not exist', async () => {
  expect(await hasher.verify('Mat-khau-cu-1', undefined)).toBe(false);
  expect(await hasher.verify('', undefined)).toBe(false);
});
