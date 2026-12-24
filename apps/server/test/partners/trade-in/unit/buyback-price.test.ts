import { buybackPriceVnd } from '@mu/domain';
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  compareInspection,
  countIssues,
  estimateBuyback,
  ISSUE_TYPES,
} from '#modules/partners/trade-in/domain/buyback-price.policy.js';
import { catalogPrices, memberPriceVnd } from '#modules/partners/trade-in/domain/catalog-price.policy.js';
import { buybackRules, prices, salePrices } from '#test/partners/trade-in/todays-shop.js';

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

describe('the price of a buyback', () => {
  it.each([
    [500_000, 350_000],
    [500_001, 400_001],
    [1_150_000, 920_000],
    [1_150_001, 954_501],
    [2_500_000, 2_075_000],
  ])('of a unit the shop sells for %i is %i', (sellingPriceVnd, expectedVnd) => {
    expect(buybackPriceVnd(sellingPriceVnd)).toBe(expectedVnd);
  });

  it('is the price of today for every amount, issue and rule a request was quoted with', async () => {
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

  it('leaves a unit to an admin that is cheap, damaged, has issues or has no approved price', () => {
    const missingBox = [{ type: 'missing_box', quantity: 1 }] as const;
    expect(estimateBuyback(100_000, [], { isApproved: true })).toMatchObject({ manualReview: 'price_too_low' });
    expect(estimateBuyback(2_000_000, missingBox, { isApproved: true })).toMatchObject({
      estimateVnd: null,
      manualReview: 'issues_declared',
    });
    expect(estimateBuyback(2_000_000, [], { isApproved: true, hasSeriousDamage: true })).toMatchObject({
      manualReview: 'serious_damage',
    });
    expect(estimateBuyback(2_000_000, [])).toMatchObject({ manualReview: 'reference_not_approved' });
    expect(estimateBuyback(null, [])).toMatchObject({ manualReview: 'no_reference_price' });
  });
});

describe('an inspection', () => {
  it('compares what was found with what was declared, as today', async () => {
    await fc.assert(
      fc.property(issues, issues, fc.constantFrom(0, 50_000), (declared, inspected, deductionVnd) => {
        expect(compareInspection(declared, inspected, deductionVnd)).toEqual(
          buybackRules.compareInspection(declared, inspected, deductionVnd),
        );
      }),
    );
  });

  it('counts an issue of the whole model once', () => {
    const boxTwice = [
      { type: 'missing_box', quantity: 1 },
      { type: 'missing_box', quantity: 1 },
      { type: 'broken_part', quantity: 3 },
    ] as const;
    expect(countIssues(boxTwice)).toBe(4);
  });
});

describe('the prices of a new product', () => {
  it('follow from its selling price as today', async () => {
    await fc.assert(
      fc.property(priceVnd, (sellingPriceVnd) => {
        const {
          referenceMemberVnd,
          listPriceVnd,
          buybackPriceVnd: buyback,
        } = salePrices.catalogPricing(sellingPriceVnd);
        expect(catalogPrices(sellingPriceVnd)).toEqual({
          sellingPriceVnd: referenceMemberVnd,
          listPriceVnd,
          buybackPriceVnd: buyback,
        });
        expect(memberPriceVnd(listPriceVnd)).toBe(sellingPriceVnd);
        expect(memberPriceVnd(sellingPriceVnd)).toBe(prices.memberPrice(sellingPriceVnd));
      }),
      { numRuns: 1000 },
    );
  });

  it.each([null, 0, 1_000_000_001])('refuses a selling price of %s', (sellingPriceVnd) => {
    expect(() => catalogPrices(sellingPriceVnd)).toThrow('between 1 and 1,000,000,000');
  });
});
