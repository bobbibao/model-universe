import { expect, it } from 'vitest';
import {
  contactFromCheckout,
  contactFromOrder,
  type ICheckoutContact,
  type IContact,
  normalizePhone,
} from '#modules/customers/identity/domain/accounts/contact.policy.js';

it.each([
  ['+84 933 000 111', '0933000111'],
  ['0933.000-111', '0933000111'],
  ['8493300011', '8493300011'],
  [null, ''],
])('writes the phone number %s as %s', (typed, phone) => {
  expect(normalizePhone(typed)).toBe(phone);
});

it.each<[string, ICheckoutContact, IContact]>([
  ['a phone number of nine digits', { phone: '093300011' }, { phone: '093300011' }],
  ['no phone number of eight digits', { phone: '09330001' }, {}],
  ['no phone number of twelve digits', { phone: '093300011122' }, {}],
  [
    'an address without its empty parts',
    { street: ' 5 Nguyễn Huệ ', ward: '', district: null, city: 'TP HCM' },
    { address: '5 Nguyễn Huệ, TP HCM' },
  ],
  ['no address without a city', { street: '5 Nguyễn Huệ', ward: 'Bến Nghé' }, {}],
  ['no address with a street of three letters', { street: ' 5 N ', city: 'TP HCM' }, {}],
  [
    'at most 200 characters of a part',
    { street: 'a'.repeat(300), city: 'Huế' },
    { address: `${'a'.repeat(200)}, Huế` },
  ],
  ['nothing from an empty form', {}, {}],
])('takes from the checkout %s', (_, typed, contact) => {
  expect(contactFromCheckout(typed)).toEqual(contact);
});

it('takes the address of an order only when the customer receives goods there', () => {
  const order = { phone: '0933 000 111', address: '5 Nguyễn Huệ', ward: null, district: 'Quận 1', city: 'TP HCM' };
  expect(contactFromOrder({ ...order, isDeliveryAddress: true })).toEqual({
    phone: '0933000111',
    address: '5 Nguyễn Huệ, Quận 1, TP HCM',
  });
  expect(contactFromOrder({ ...order, isDeliveryAddress: false })).toEqual({ phone: '0933000111' });
  expect(contactFromOrder({ ...order, phone: '12', isDeliveryAddress: false })).toEqual({});
});
