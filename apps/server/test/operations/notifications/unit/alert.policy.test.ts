import { expect, it } from 'vitest';
import { pageOf, productIdOf } from '#modules/operations/notifications/domain/alert.policy.js';

it.each([
  ['catalog_issue:42', 42],
  ['catalog_issue:abc', null],
  ['new_order:42', null],
])('reads the product of the alert %s', (dedupeKey, productId) => {
  expect(productIdOf({ dedupeKey })).toBe(productId);
});

it.each([
  ['order:7:placed-alert', 7, null, 'orders/7'],
  ['shipment:3:weight:900', 7, null, 'orders/7'],
  ['order:7:refund-due', 7, null, 'orders/7'],
  ['money:5:requested', 7, null, 'finance/refunds'],
  ['return:4:requested', 7, null, 'returns/4'],
  ['hold:4:paid:FT1', null, null, 'reservations/4'],
  ['partner:4:applied:1', null, null, 'partners/4'],
  ['partner-listing:4:review:2', null, null, 'partner-listings/4'],
  ['partner-guarantee:9:accepted', null, 'partner-listings/4', 'partner-listings/4'],
  ['buyback:4:submitted', null, null, 'buyback/4'],
  ['pawn:4:condition:submitted', null, null, 'pawn/4'],
  ['contact:4', null, null, 'contacts'],
  ['point-claim:4:e1', null, null, 'loyalty/claims/4'],
  ['review:4:posted', null, 'products/6', 'products/6'],
  ['catalog_issue:6', null, null, 'products/6'],
  ['promotion-reconciliation:2026-12-01', null, null, 'pricing/reconciliation'],
  ['system_error:abc', null, null, 'incidents'],
  ['checkout_session:4:payment-problem:FT1', null, null, 'finance'],
  ['something-new:x', null, null, 'alerts'],
])('opens the alert %s where its work is done', (dedupeKey, orderId, page, expected) => {
  expect(pageOf({ dedupeKey, orderId, page })).toBe(expected);
});
