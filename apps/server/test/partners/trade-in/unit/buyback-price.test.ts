import { buybackPriceVnd } from '@mu/domain';
import { describe, expect, it } from 'vitest';
import {
  compareInspection,
  countIssues,
  estimateBuyback,
} from '#modules/partners/trade-in/domain/buyback-price.policy.js';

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

  // What the shop offered before October 26th keeps the rule it was quoted with.
  it.each([
    [null, 1_660_000],
    ['buyback-margin-2026-10-26', 1_660_000],
    ['buyback-tiers-2026-10-26', 1_660_000],
    ['buyback-5.0', 1_900_000],
  ])('of a unit for 2,000,000 that was quoted by %s is %i', (ruleVersion, estimateVnd) => {
    const quoted = ruleVersion === null ? null : { ruleVersion, baseDeductionVnd: 100_000 };
    expect(estimateBuyback(2_000_000, [], { isApproved: true, quoted })).toMatchObject({ estimateVnd });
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
  it('takes money off for what was not declared', () => {
    const missingBox = { type: 'missing_box', quantity: 1 } as const;
    const brokenParts = { type: 'broken_part', quantity: 3 } as const;
    expect(compareInspection([missingBox], [missingBox, brokenParts], 50_000)).toEqual({
      declaredIssueCount: 1,
      inspectedIssueCount: 4,
      newIssueCount: 3,
      resolvedIssueCount: 0,
      initialDeductionVnd: 50_000,
      finalDeductionVnd: 200_000,
      deductionDifferenceVnd: 150_000,
    });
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
