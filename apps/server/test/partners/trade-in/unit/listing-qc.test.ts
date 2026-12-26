import { expect, it } from 'vitest';
import {
  combineChecks,
  failedChecks,
  type IListingReview,
  isReviewValid,
  LISTING_CHECKS,
} from '#modules/partners/trade-in/domain/units/listing-qc.js';

const system = { QC01: true, QC02: true, QC06: true, QC07: true, QC08: true, QC10: true, QC16: true };

it('a reviewer cannot tick what the server knows itself', () => {
  expect(failedChecks(combineChecks(LISTING_CHECKS, system))).toEqual([]);
  expect(failedChecks(combineChecks(LISTING_CHECKS, { ...system, QC07: false, QC10: false }))).toEqual([
    'QC07',
    'QC10',
  ]);
});

it('a review stands for one product as it was, until it is made void', () => {
  const review: IListingReview = {
    id: 1,
    buybackRequestId: 1,
    productId: 5,
    checks: combineChecks(LISTING_CHECKS, system),
    result: 'passed',
    notes: '',
    reviewerUserId: 9,
    reviewedAt: new Date(),
    listingDigest: 'digest',
    invalidatedAt: null,
    invalidatedReason: null,
  };
  expect(isReviewValid(review, 5, 'digest')).toBe(true);
  expect(isReviewValid(null, 5, 'digest')).toBe(false);
  expect(isReviewValid(review, 6, 'digest')).toBe(false);
  expect(isReviewValid(review, 5, 'changed')).toBe(false);
  expect(isReviewValid({ ...review, result: 'failed' }, 5, 'digest')).toBe(false);
  expect(isReviewValid({ ...review, invalidatedAt: new Date() }, 5, 'digest')).toBe(false);
});
