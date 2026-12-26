import { expect, it } from 'vitest';
import {
  isMailboxOfGoogle,
  safeRedirect,
} from '#modules/customers/identity/domain/google-sign-in/google-sign-in.policy.js';

it.each(['/', '/en/cart', '/vi/san-pham/gundam?mau=đỏ&next=https://shop.example#anh'])('keeps the path %s', (path) => {
  expect(safeRedirect(path, '/vi/')).toBe(path);
});

it.each([
  '',
  'en/cart',
  'https://evil.example',
  '//evil.example',
  '///evil.example',
  '/\\evil.example',
  '\\\\evil.example',
  '/\t/evil.example',
  '/\n/evil.example',
  ' //evil.example',
  '/vi/\r\nSet-Cookie: a=b',
  'javascript:alert(1)',
])('does not follow %j', (path) => {
  expect(safeRedirect(path, '/vi/')).toBe('/vi/');
});

it.each<[string, string | null, boolean]>([
  ['a@gmail.com', null, true],
  ['a@company.example', 'company.example', true],
  ['a@example.com', null, false],
  ['a@gmail.com.example', null, false],
  ['a@notgmail.com', null, false],
])('%s with the Workspace domain %s belongs to Google: %s', (email, workspaceDomain, isOfGoogle) => {
  expect(isMailboxOfGoogle(email, workspaceDomain)).toBe(isOfGoogle);
});
