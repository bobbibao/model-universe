// The live shop keeps its own copy of these rules until cutover: a rule changed on one side only fails here.
// Delete this file together with apps/web-ecommerce.
import * as fc from 'fast-check';
import { expect, it } from 'vitest';
import * as legacyAllocation from '../../../apps/web-ecommerce/src/shared/money-allocation.js';
import * as legacyPayment from '../../../apps/web-ecommerce/src/shared/payment.js';
import * as legacyPricing from '../../../apps/web-ecommerce/src/shared/pricing.js';
import { toSlug } from '../../../apps/web-ecommerce/src/shared/client/utils/toSlug.js';
import * as domain from '../src/index.js';
import { allocationLines, vnd } from './arbitraries.js';

const outcome = (run: () => unknown) => {
  try {
    return { value: run() };
  } catch (error) {
    return { error: (error as Error).message };
  }
};

/** Mostly real amounts, sometimes negative, fractional, unsafe or not a number. */
const anyAmount = fc.oneof({ weight: 4, arbitrary: vnd }, fc.integer(), fc.double());
const anyLines = fc.oneof(
  allocationLines,
  fc.array(fc.record({ id: fc.oneof(fc.integer({ min: -1, max: 4 }), fc.double()), valueVnd: anyAmount }), {
    maxLength: 5,
  }),
);

it('allocates like the shop does today, and refuses the same input with the same error', async () => {
  await fc.assert(
    fc.property(fc.oneof(anyAmount, fc.integer({ min: 0, max: 12 })), anyLines, (totalVnd, lines) => {
      expect(outcome(() => domain.allocateVnd(totalVnd, lines))).toEqual(
        outcome(() => legacyAllocation.allocateVnd(totalVnd, [...lines])),
      );
    }),
    { numRuns: 1000 },
  );
});

it('asks for the same deposit and upfront amounts as the shop does today', async () => {
  expect(domain.PAYMENT_PLANS).toEqual(legacyPayment.PAYMENT_PLANS);
  expect(domain.MIN_DEPOSIT_PERCENT).toBe(legacyPayment.MIN_DEPOSIT_PERCENT);
  const plan = fc.constantFrom(...domain.PAYMENT_PLANS);
  const offered = fc.oneof(fc.constant(undefined), vnd, fc.anything());
  await fc.assert(
    fc.property(plan, anyAmount, offered, anyAmount, anyAmount, (chosen, totalVnd, depositVnd, basisVnd, floorVnd) => {
      expect(domain.minimumDepositVnd(totalVnd)).toBe(legacyPayment.minimumDepositVnd(totalVnd));
      expect(domain.depositDueVnd(totalVnd, basisVnd, floorVnd)).toBe(
        legacyPayment.depositDueVnd(totalVnd, basisVnd, floorVnd),
      );
      expect(domain.depositDueVnd(totalVnd)).toBe(legacyPayment.depositDueVnd(totalVnd));
      expect(domain.upfrontDueVnd(chosen, totalVnd, depositVnd, basisVnd, floorVnd)).toBe(
        legacyPayment.upfrontDueVnd(chosen, totalVnd, depositVnd, basisVnd, floorVnd),
      );
    }),
    { numRuns: 1000 },
  );
});

it('recognizes the same plans and writes the same transfer memo', async () => {
  await fc.assert(
    fc.property(fc.oneof(fc.constantFrom('deposit', 'full', 'cod'), fc.anything()), fc.nat(), (value, orderId) => {
      expect(domain.isPaymentPlan(value)).toBe(legacyPayment.isPaymentPlan(value));
      expect(domain.transferMemo(orderId)).toBe(legacyPayment.transferMemo(orderId));
    }),
  );
});

/** `safeSalePercent` of the shop, whose own file needs a library this package does not have. */
const isSafeInShop = (listVnd: number, unitCostVnd: number, percent: number) =>
  percent >= 1 &&
  percent <= legacyPricing.VOUCHER_MAX_PERCENT &&
  legacyPricing.evaluateVoucher({ discountPercent: percent, profitGuard: true }, [
    { productId: 1, sku: 'SALE', unitPriceVnd: listVnd, unitCostVnd, quantity: 1 },
  ]).eligible;

it('prices and limits sales like the shop does today', async () => {
  const price = fc.integer({ min: 0, max: 5_000_000 });
  await fc.assert(
    fc.property(vnd, price, price, fc.integer({ min: -1, max: 27 }), (amountVnd, listVnd, costVnd, percent) => {
      expect(domain.listPriceVnd(amountVnd)).toBe(legacyPricing.webListPrice(amountVnd));
      expect(domain.memberPriceVnd(amountVnd)).toBe(legacyPricing.memberPrice(amountVnd));
      expect(domain.isSafeSalePercent(listVnd, costVnd, percent)).toBe(isSafeInShop(listVnd, costVnd, percent));
    }),
    { numRuns: 5000 },
  );
});

it('writes web addresses like the shop does today', async () => {
  const letters = fc.constantFrom(...'Đđaáàảãạăắâấeêếiíoôơớuưứyý 1/-—·★AB'.split(''));
  await fc.assert(
    fc.property(fc.oneof(fc.string({ unit: letters }), fc.string({ unit: 'grapheme' })), (text) => {
      expect(domain.slugify(text)).toBe(toSlug(text));
    }),
    { numRuns: 2000 },
  );
});
