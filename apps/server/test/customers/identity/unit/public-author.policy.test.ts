import { expect, it } from 'vitest';
import { publicAuthor } from '#modules/customers/identity/domain/accounts/public-author.policy.js';

it.each([
  ['Cường', 'Trần Văn', 'Cường T.'],
  ['văn cường', 'TRẦN', 'Cường T.'],
  ['Cường', '', 'Cường'],
  ['', 'Trần', 'Trần'],
  [' ', '', 'Khách hàng'],
])('shows "%s" of the family "%s" as "%s"', (firstName, lastName, name) => {
  expect(publicAuthor({ firstName, lastName, avatar: null })).toEqual({ name, avatar: null });
});
