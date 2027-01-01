import { randomBytes } from 'node:crypto';
import { expect, it } from 'vitest';
import { assertQuote, type IQuoteContent, signQuote } from '#modules/sales/checkout/domain/cart-quote.js';

const key = randomBytes(32);
const now = new Date('2026-12-05T03:00:00Z');
const later = (minutes: number) => new Date(now.getTime() + minutes * 60_000);
const content: IQuoteContent = {
  customerUserId: 1,
  items: [
    { productId: 2, quantity: 1, unitVnd: 900_000 },
    { productId: 5, quantity: 3, unitVnd: 100_000 },
  ],
  gifts: [{ giftId: 3, quantity: 1 }],
  couponCode: 'TET10',
  freeshipCode: null,
  voucherDiscountVnd: 90_000,
  rankDiscountVnd: 5_000,
  ruleVersion: 'v6.2',
  policyVersion: 4,
};
const { id, expiresAt } = signQuote(content, key, now);

it('is valid for thirty minutes, in whatever order the goods come', () => {
  expect(expiresAt).toEqual(later(30));
  expect(() => {
    assertQuote(id, content, key, later(29));
  }).not.toThrow();
  expect(() => {
    assertQuote(id, { ...content, items: content.items.toReversed() }, key, now);
  }).not.toThrow();
  expect(() => {
    assertQuote(id, content, key, later(30));
  }).toThrow(expect.objectContaining({ reason: 'QUOTE_EXPIRED' }));
});

it.each<[string, Partial<IQuoteContent>]>([
  ['customer', { customerUserId: 2 }],
  ['price', { items: content.items.map((item) => ({ ...item, unitVnd: item.unitVnd + 1 })) }],
  ['quantity', { items: content.items.map((item) => ({ ...item, quantity: item.quantity + 1 })) }],
  ['gift', { gifts: [] }],
  ['code', { couponCode: null }],
  ['free shipping', { freeshipCode: 'SHIP0' }],
  ['voucher discount', { voucherDiscountVnd: 80_000 }],
  ['rank discount', { rankDiscountVnd: 0 }],
  ['rules', { ruleVersion: 'v7' }],
  ['policy', { policyVersion: null }],
])('is refused when the %s changed', (_, change) => {
  expect(() => {
    assertQuote(id, { ...content, ...change }, key, now);
  }).toThrow(expect.objectContaining({ reason: 'PRICE_CHANGED' }));
});

it('is refused when somebody made it up, moved its end or signed it with another key', () => {
  const [end = '', digest = '', signature = ''] = id.split('.');
  const forged = [
    '',
    'a.b.c',
    `${Number(end) + 60_000}.${digest}.${signature}`,
    `${id}.more`,
    signQuote(content, randomBytes(32), now).id,
  ];
  for (const quote of forged)
    expect(() => {
      assertQuote(quote, content, key, now);
    }).toThrow(expect.objectContaining({ reason: 'QUOTE_INVALID' }));
});
