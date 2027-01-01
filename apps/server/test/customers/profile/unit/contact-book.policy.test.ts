import { describe, expect, it } from 'vitest';
import { contactBook, type ISeenContact } from '#modules/customers/profile/policies/contact-book.policy.js';

const day = (number: number) => new Date(Date.UTC(2026, 0, number));
const place = { address: '12 Lê Lợi', ward: 'Bến Nghé', district: null, city: 'TP.HCM' };
const order = (changes: Partial<ISeenContact> = {}): ISeenContact => ({
  source: 'order',
  at: day(2),
  name: 'Trần Lan',
  phone: '0901 234 567',
  ...place,
  ...changes,
});

describe('the contacts of a customer', () => {
  it('are listed once however they were written, the most used first', () => {
    const { phones, addresses } = contactBook([
      { source: 'profile', at: day(9), phone: '0988888888', address: '1 Hai Bà Trưng' },
      order(),
      order({ at: day(5), phone: '+84901234567', name: 'Trần An', address: '12 LÊ LỢI' }),
      order({ source: 'address_book', at: day(1), name: ' ' }),
    ]);
    expect(phones).toEqual([
      {
        value: '0901234567',
        sources: ['order', 'address_book'],
        uses: 3,
        lastAt: day(5),
        names: ['Trần Lan', 'Trần An'],
      },
      { value: '0988888888', sources: ['profile'], uses: 1, lastAt: day(9), names: [] },
    ]);
    expect(addresses).toEqual([
      { value: '12 Lê Lợi, Bến Nghé, TP.HCM', sources: ['order', 'address_book'], uses: 3, lastAt: day(5) },
      { value: '1 Hai Bà Trưng', sources: ['profile'], uses: 1, lastAt: day(9) },
    ]);
  });

  it('leave out a showroom, a number that is too short and what is missing', () => {
    const { phones, addresses } = contactBook([
      order({ isDeliveryAddress: false }),
      { source: 'contact', at: day(1), phone: '123' },
      { source: 'hold', at: day(1), name: 'Lan' },
    ]);
    expect(phones.map(({ value }) => value)).toEqual(['0901234567']);
    expect(addresses).toEqual([]);
  });
});
