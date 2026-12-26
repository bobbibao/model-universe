import { describe, expect, it } from 'vitest';
import {
  CLOSED_LINK_STATUSES,
  generateProviderOrderCode,
  PaymentLink,
} from '#modules/sales/payments/domain/payment-link.entity.js';

const newLink = () =>
  PaymentLink.create({
    id: 1,
    payable: { type: 'order', id: 7 },
    providerOrderCode: 17_000_000_000_001,
    amountVnd: 200_000,
    expiresAt: new Date(),
  });
const details = {
  providerLinkId: 'link',
  checkoutUrl: 'https://pay.payos.vn/web/link',
  qrCode: null,
  bankBin: null,
  accountNumber: null,
  accountName: null,
};

describe('PaymentLink', () => {
  it('starts pending, without a QR', () => {
    expect(newLink().props).toMatchObject({ status: 'PENDING', details: null, paidAt: null, externalReference: null });
  });

  it.each([0, -1, 1.5, Number.NaN])('refuses the amount %d', (amountVnd) => {
    expect(() => PaymentLink.create({ ...newLink().props, amountVnd })).toThrow(RangeError);
  });

  it('never changes once it is paid', () => {
    const link = newLink();
    link.confirm(200_000, 'PAYOS-FT1', new Date());
    const paid = link.props;
    link.confirm(900_000, 'PAYOS-FT2', new Date());
    link.close('CANCELLED');
    link.attachDetails(details);
    link.changeProviderOrderCode(2);
    expect(paid).toMatchObject({ status: 'PAID', externalReference: 'PAYOS-FT1' });
    expect(link.props).toBe(paid);
  });

  it('can still be completed after too little money', () => {
    const link = newLink();
    link.confirm(150_000, 'PAYOS-FT1', new Date());
    expect(link.props.status).toBe('UNDERPAID');
    link.close('EXPIRED');
    expect(link.props.status).toBe('UNDERPAID');
    link.confirm(200_000, 'PAYOS-FT1', new Date());
    expect(link.isPaid).toBe(true);
  });

  it('leaves a link of the old shop that a person has to check as it is', () => {
    const { props } = newLink();
    const link = PaymentLink.restore({ ...props, status: 'RECONCILIATION' });
    link.confirm(200_000, 'PAYOS-FT1', new Date());
    link.close('EXPIRED');
    expect(link.props).toEqual({ ...props, status: 'RECONCILIATION' });
    expect([link.isOpen, link.isPaid]).toEqual([false, false]);
  });

  it.each(CLOSED_LINK_STATUSES)('takes money that arrives after it was closed as %s', (status) => {
    const link = newLink();
    link.close(status);
    expect(link.isOpen).toBe(false);
    link.confirm(200_000, 'PAYOS-FT1', new Date());
    expect(link.isPaid).toBe(true);
  });
});

describe('the payOS order code', () => {
  const now = new Date('2026-12-01T00:00:00Z');

  it('starts with the current second and stays below the payOS limit', () => {
    expect(Math.floor(generateProviderOrderCode(123_456, 2, now) / 10_000)).toBe(now.getTime() / 1000);
    expect(generateProviderOrderCode(9999, 0, new Date('2286-01-01T00:00:00Z'))).toBeLessThan(Number.MAX_SAFE_INTEGER);
  });

  it('differs for every link and every attempt of the same second', () => {
    const links = Array.from({ length: 10_000 }, (_, id) => generateProviderOrderCode(id, 0, now));
    expect(new Set(links).size).toBe(10_000);
    expect(new Set([0, 1, 2].map((attempt) => generateProviderOrderCode(7, attempt, now))).size).toBe(3);
  });
});
