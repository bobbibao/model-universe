import { describe, expect, it } from 'vitest';
import {
  CUSTOMER_CANCEL_REASONS,
  type ICancelRequest,
  rejectionNote,
  STAFF_CANCEL_REASONS,
  statedReason,
} from '#modules/sales/orders/domain/cancellation.policy.js';
import type { IOrder } from '#modules/sales/orders/domain/order.entity.js';
import { createdAt, order } from '#test/fakes/order.js';

const STAFF = 9;
const now = new Date('2026-12-05T03:00:00Z');
const paid = { prepaidVnd: 200_000 };
const request: ICancelRequest = {
  reason: 'wrong_item',
  note: null,
  requestedAt: createdAt,
  status: 'PENDING',
  decidedAt: null,
  decidedByUserId: null,
  decisionNote: null,
};
const cancellation = { reason: 'out_of_stock', note: 'Hết hàng', by: 'staff', at: now } as const;

describe('confirming', () => {
  it('needs the upfront payment, and changes nothing the second time', () => {
    expect(() => order().confirm(STAFF, now)).toThrow('has not arrived');
    const ready = order(paid);
    expect(ready.confirm(STAFF, now)).toBe(true);
    expect(ready.props).toMatchObject({ confirmedAt: now, confirmedByUserId: STAFF });
    expect(ready.confirm(1, createdAt)).toBe(false);
    expect(ready.props.confirmedByUserId).toBe(STAFF);
  });

  it('waits until a cancellation request is answered', () => {
    expect(() => order({ ...paid, cancelRequest: request }).confirm(STAFF, now)).toThrow('waits for an answer');
    expect(order({ ...paid, cancelRequest: { ...request, status: 'REJECTED' } }).confirm(STAFF, now)).toBe(true);
  });

  it('is refused for an order that is no longer in progress', () => {
    expect(() => order({ ...paid, status: 'CANCELLED' }).confirm(STAFF, now)).toThrow('no longer in progress');
  });
});

describe('moving on by hand', () => {
  it('ships after the upfront payment and confirms an order nobody confirmed', () => {
    expect(() => {
      order().moveOnByHand('SHIPPED', STAFF, now);
    }).toThrow('after its upfront payment');
    const shipped = order(paid);
    shipped.moveOnByHand('SHIPPED', STAFF, now);
    expect(shipped.props).toMatchObject({ status: 'SHIPPED', confirmedAt: now, deliveredAt: null });
  });

  it('leaves cash on delivery open until the shop has it', () => {
    const delivered = order({ ...paid, status: 'SHIPPED' });
    delivered.moveOnByHand('DELIVERED', STAFF, now);
    expect(delivered.props).toMatchObject({ status: 'DELIVERED', deliveredAt: now, paymentStatus: 'PENDING' });
    expect(delivered.isCompleted).toBe(false);
  });

  it('settles orders of before cash on delivery had to be confirmed', () => {
    const old = order({ status: 'SHIPPED', paymentPlan: null, requiresCollectionConfirmation: false });
    old.moveOnByHand('DELIVERED', STAFF, now);
    expect(old.isCompleted).toBe(true);
  });

  it.each<[string, Partial<IOrder>, 'SHIPPED' | 'DELIVERED', string]>([
    ['skipping the shipment', paid, 'DELIVERED', 'STATUS_NOT_ALLOWED'],
    ['shipping a cancelled order', { status: 'CANCELLED' }, 'SHIPPED', 'STATUS_NOT_ALLOWED'],
    ['an order with a waybill', { ...paid, fulfillmentMethod: 'COURIER_COD' }, 'SHIPPED', 'STATUS_AUTOMATIC'],
    ['an open cancellation request', { ...paid, cancelRequest: request }, 'SHIPPED', 'CANCEL_REQUEST_PENDING'],
  ])('is refused for %s', (_, facts, next, reason) => {
    expect(() => {
      order(facts).moveOnByHand(next, STAFF, now);
    }).toThrow(expect.objectContaining({ reason }));
  });
});

describe('cancelling', () => {
  it('keeps why, and accepts the request that asked for it', () => {
    const cancelled = order({ ...paid, cancelRequest: request });
    cancelled.cancel(cancellation, STAFF);
    expect(cancelled.props).toMatchObject({
      status: 'CANCELLED',
      cancellation,
      cancellationFeeVnd: 0,
      cancelRequest: { status: 'APPROVED', decidedAt: now, decidedByUserId: STAFF, decisionNote: 'Hết hàng' },
    });
  });

  it.each(['SHIPPED', 'DELIVERED', 'CANCELLED'] as const)('is refused once the order is %s', (status) => {
    expect(() => {
      order({ status }).cancel(cancellation, STAFF);
    }).toThrow(expect.objectContaining({ reason: 'STATUS_NOT_ALLOWED' }));
  });

  it.each([
    [{ status: 'SHIPPED' }, 'ORDER_IN_TRANSIT'],
    [{ status: 'DELIVERED' }, 'ORDER_NOT_CANCELLABLE'],
    [{ cancelRequest: request }, 'CANCEL_REQUEST_PENDING'],
  ] satisfies [Partial<IOrder>, string][])('tells a customer why not: %o', (facts, reason) => {
    expect(() => {
      order(facts).requestCancellation({ reason: 'other', note: 'Tôi đổi ý rồi' }, now);
    }).toThrow(expect.objectContaining({ reason }));
  });

  it('can be asked for again after a refusal, which is given once', () => {
    const asked = order(paid);
    asked.requestCancellation({ reason: 'wrong_item', note: null }, now);
    asked.rejectCancellation(STAFF, 'Hàng đã đóng gói xong', now);
    expect(asked.props.cancelRequest).toMatchObject({ status: 'REJECTED', decidedByUserId: STAFF });
    expect(() => {
      asked.rejectCancellation(STAFF, 'Hàng đã đóng gói xong', now);
    }).toThrow('No cancellation request');
    asked.requestCancellation({ reason: 'wrong_item', note: null }, now);
    expect(asked.props.cancelRequest).toMatchObject({ status: 'PENDING', decidedAt: null });
  });
});

describe('the reason', () => {
  it('is one of those for this person, with an explanation for "other"', () => {
    expect(statedReason({ reason: 'out_of_stock', note: '' }, STAFF_CANCEL_REASONS)).toEqual({
      reason: 'out_of_stock',
      note: null,
    });
    expect(statedReason({ reason: 'other', note: '0123456789' }, CUSTOMER_CANCEL_REASONS).note).toBe('0123456789');
    for (const refused of [
      { reason: 'out_of_stock' },
      { reason: '' },
      { reason: 'other', note: '012345678' },
      { reason: 'wrong_item', note: 'a'.repeat(501) },
    ])
      expect(() => statedReason(refused, CUSTOMER_CANCEL_REASONS)).toThrow(
        expect.objectContaining({ reason: 'CANCEL_REASON_REQUIRED' }),
      );
  });

  it('of a refusal has 10 to 500 characters', () => {
    expect(rejectionNote('0123456789')).toBe('0123456789');
    for (const note of ['012345678', 'a'.repeat(501)])
      expect(() => rejectionNote(note)).toThrow('Tell the customer why');
  });
});
