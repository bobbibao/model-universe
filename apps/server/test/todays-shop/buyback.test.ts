import { buybackPriceVnd, listPriceVnd as listPrice, memberPriceVnd } from '@mu/domain';
import * as fc from 'fast-check';
import { expect, it } from 'vitest';
import {
  compareInspection,
  estimateBuyback,
  ISSUE_TYPES,
} from '#modules/partners/trade-in/domain/buyback-price.policy.js';
import { buybackRules, prices, salePrices } from './rules.js';

const RULES = [
  'buyback-margin-2026-10-26',
  'buyback-condition-combination-2026-10-27',
  'buyback-tiers-2026-10-26',
  'buyback-17',
  'buyback-5.0',
];
const priceVnd = fc.oneof(fc.integer({ min: 1, max: 7_000_000 }), fc.integer({ min: 1, max: 1_000_000_000 }));
const issues = fc.array(
  fc.record({
    type: fc.constantFrom(...ISSUE_TYPES),
    quantity: fc.integer({ min: 1, max: 50 }),
    description: fc.constant(''),
  }),
  { maxLength: 5 },
);

it('a buyback has its price of today for every amount, issue and rule a request was quoted with', async () => {
  await fc.assert(
    fc.property(
      fc.option(priceVnd),
      issues,
      fc.record({ isApproved: fc.boolean(), hasSeriousDamage: fc.boolean(), isConditionMatched: fc.boolean() }),
      fc.option(
        fc.record({
          ruleVersion: fc.constantFrom(...RULES),
          baseDeductionVnd: fc.option(fc.integer({ min: 0, max: 600_000 })),
        }),
      ),
      (sellingPriceVnd, declared, facts, quoted) => {
        expect(estimateBuyback(sellingPriceVnd, declared, { ...facts, quoted })).toEqual(
          buybackRules.estimateBuyback(sellingPriceVnd, declared, {
            approved: facts.isApproved,
            seriousDamage: facts.hasSeriousDamage,
            conditionMatched: facts.isConditionMatched,
            quoted,
          }),
        );
      },
    ),
    { numRuns: 2000 },
  );
});

it('an inspection counts and costs the same as today', async () => {
  await fc.assert(
    fc.property(issues, issues, fc.constantFrom(0, 50_000), (declared, inspected, deductionVnd) => {
      expect(compareInspection(declared, inspected, deductionVnd)).toEqual(
        buybackRules.compareInspection(declared, inspected, deductionVnd),
      );
    }),
  );
});

it('the prices of a new product follow from its selling price as today', async () => {
  await fc.assert(
    fc.property(priceVnd, (sellingPriceVnd) => {
      const { referenceMemberVnd, listPriceVnd, buybackPriceVnd: buyback } = salePrices.catalogPricing(sellingPriceVnd);
      expect([sellingPriceVnd, listPrice(sellingPriceVnd), buybackPriceVnd(sellingPriceVnd)]).toEqual([
        referenceMemberVnd,
        listPriceVnd,
        buyback,
      ]);
      expect(memberPriceVnd(listPriceVnd)).toBe(sellingPriceVnd);
      expect(memberPriceVnd(sellingPriceVnd)).toBe(prices.memberPrice(sellingPriceVnd));
    }),
    { numRuns: 1000 },
  );
});
