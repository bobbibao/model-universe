import { expect, it } from 'vitest';
import { QuoteHoldHandler } from '#modules/sales/reservations/application/queries/quote-hold/quote-hold.handler.js';
import { QuoteHoldQuery } from '#modules/sales/reservations/application/queries/quote-hold/quote-hold.query.js';
import { HOLD_RULE_VERSION } from '#modules/sales/reservations/domain/hold-terms.js';

const offer = {
  item: { isSellable: true, partnerId: null, ownershipVerifiedAt: new Date() },
  merchandiseVnd: 1_000_000,
  benefits: { discountVnd: 0, voucherRefusal: null },
  totalVnd: 1_000_000,
};
const canBeHeldWith = async (policy: object | null) => {
  const handler = new QuoteHoldHandler(
    { quote: () => Promise.resolve(offer) } as never,
    { findLatest: () => Promise.resolve(policy) } as never,
  );
  return (await handler.execute(new QuoteHoldQuery(1, { productId: 1, quantity: 1, couponCode: null }))).canBeHeld;
};

it('offers a hold only under the rule the owner approved', async () => {
  expect(await canBeHeldWith({ settings: { ruleVersion: HOLD_RULE_VERSION } })).toBe(true);
  expect(await canBeHeldWith({ settings: { ruleVersion: 'an older rule' } })).toBe(false);
  expect(await canBeHeldWith(null)).toBe(false);
});
