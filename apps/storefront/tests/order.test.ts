import { describe, expect, it } from 'vitest';
import { meetingOf, parcelsOf, stateOf, stepsOf } from '@/features/orders/order';
import { CANCEL_REQUEST, orderOf, shipmentOf } from './checkout-fixtures';

const VISIT = { address: '9 Đường Mẫu', city: 'Thành phố Hồ Chí Minh', date: '2026-12-26', slot: '09-12', note: null };
const MEETING = {
  ...{ status: 'WAITING_FOR_APPOINTMENT', requested: VISIT, changeRequest: null, confirmedAddress: null },
  ...{ confirmedAt: null, handoverAt: null, history: [{ at: '2026-12-24T03:00:00.000Z', action: 'requested' }] },
};

describe('where an order is', () => {
  it.each([
    ['toPay', { prepaidVnd: 0 }],
    ['preparing', {}],
    ['awaitingHandover', { fulfillmentMethod: 'DIRECT_MEETING' }],
    ['cancelRequested', { cancelRequest: CANCEL_REQUEST }],
    ['shipping', { status: 'SHIPPED' }],
    ['delivered', { status: 'DELIVERED' }],
    ['cancelled', { status: 'CANCELLED', prepaidVnd: 0 }],
  ] as const)('is %s', (state, values) => {
    expect(stateOf(orderOf(values))).toBe(state);
  });
});

describe('the way of an order', () => {
  const doneOf = (...order: Parameters<typeof stepsOf>) => stepsOf(...order).map(({ key, isDone }) => [key, isDone]);

  it('goes from the deposit to the carrier and the door', () => {
    expect(doneOf(orderOf({ status: 'SHIPPED' }), [shipmentOf()])).toEqual([
      ['placed', true],
      ['deposited', true],
      ['shipping', true],
      ['delivered', false],
    ]);
    expect(stepsOf(orderOf({ status: 'SHIPPED' }), [shipmentOf()])[2]?.at).toBe('2026-12-24T05:00:00.000Z');
  });

  it('has no payment before the door when nothing was asked upfront', () => {
    const order = orderOf({ paymentPlan: null, prepaidVnd: 0, transfers: [] });
    expect(doneOf(order, []).map(([key]) => key)).toEqual(['placed', 'shipping', 'delivered']);
  });

  it('leads to the shop for who comes for the goods', () => {
    const order = orderOf({ fulfillmentMethod: 'DIRECT_MEETING', meeting: MEETING, paymentStatus: 'PAID' });
    expect(doneOf(order, [])).toEqual([
      ['placed', true],
      ['paid', true],
      ['appointment', false],
      ['handedOver', false],
    ]);
  });

  it('ends with the cancellation', () => {
    const order = orderOf({ status: 'CANCELLED', cancelledAt: '2026-12-24T07:00:00.000Z' });
    expect(doneOf(order, []).map(([key]) => key)).toEqual(['placed', 'deposited', 'cancelled']);
  });
});

it('shows no visit it cannot read', () => {
  expect(meetingOf(orderOf({ meeting: MEETING }))?.requested.date).toBe('2026-12-26');
  expect(meetingOf(orderOf({ meeting: { status: 'SOMETHING_NEW' } }))).toBeNull();
});

it('shows the newest waybill of each parcel', () => {
  const shipments = [
    shipmentOf({ id: 1, parcelIndex: 1, status: 'CANCELLED' }),
    shipmentOf({ id: 4, parcelIndex: 1 }),
    shipmentOf({ id: 3, parcelIndex: 2 }),
    shipmentOf({ id: 2, parcelIndex: 1 }),
  ];
  expect(parcelsOf(shipments).map(({ id }) => id)).toEqual([4, 3]);
});
