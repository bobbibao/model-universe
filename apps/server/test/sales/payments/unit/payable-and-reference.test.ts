import { describe, expect, it } from 'vitest';
import {
  equivalentReferences,
  EXTERNAL_REFERENCE_PATTERN,
  providerReference,
} from '#modules/sales/payments/domain/external-reference.js';
import { paymentLabel, paymentMemo, returnPath } from '#modules/sales/payments/domain/payable.js';

describe('payable types', () => {
  it('names an order and a checkout session as the customer sees them today', () => {
    const order = { type: 'order', id: 42 } as const;
    const session = { type: 'checkout_session', id: 42 } as const;
    expect([paymentMemo(order), paymentLabel(order)]).toEqual(['MU42', 'Đơn hàng MU42']);
    expect([paymentMemo(session), paymentLabel(session)]).toEqual(['MUC42', 'Thanh toán MUC42']);
    expect(returnPath(order, 'vi', 'return')).toBe('/vi/thank-you?orderId=42&payment=return');
    expect(returnPath(session, 'en', 'cancel')).toBe('/en/thank-you?session=42&payment=cancel');
  });

  it('keeps the memo within the 9 characters banks accept', () => {
    expect(paymentMemo({ type: 'checkout_session', id: 2_147_483_647 })).toHaveLength(9);
  });
});

describe('external references', () => {
  it('writes a payOS reference in the form of the ledger', () => {
    expect(providerReference('ft 26/123-ab', 1)).toBe('PAYOS-FT26123-AB');
    expect(providerReference('x'.repeat(200), 1)).toHaveLength(128);
    expect(providerReference(undefined, 17)).toBe('PAYOS-LINK17');
    expect(providerReference('', 17)).toBe('PAYOS-LINK17');
    expect(providerReference('FT26123456', 1)).toMatch(EXTERNAL_REFERENCE_PATTERN);
  });

  it('knows a transfer by its bank reference, with or without the payOS prefix', () => {
    expect(equivalentReferences('FT26123456')).toEqual(equivalentReferences('PAYOS-FT26123456'));
  });
});
