import { describe, expect, it } from 'vitest';
import {
  arrivalOf,
  canCancel,
  canComplain,
  type IOrderView,
  meetingOf,
  parcelsOf,
  returnStateOf,
  stateOf,
  stepsOf,
} from '@/features/orders/utils/order';
import { shownPricesOf } from '@/features/orders/utils/order-prices';
import { CANCEL_REQUEST, orderOf, returnOf, shipmentOf } from './checkout-fixtures';

const VISIT = { address: '9 Đường Mẫu', city: 'Thành phố Hồ Chí Minh', date: '2026-12-26', slot: '09-12', note: null };
const MEETING = {
  ...{ status: 'WAITING_FOR_APPOINTMENT', requested: VISIT, changeRequest: null, confirmedAddress: null },
  ...{ confirmedAt: null, handoverAt: null, history: [{ at: '2026-12-24T03:00:00.000Z', action: 'requested' }] },
};

const viewOf = ({ shipments = [], returns = [], ...values }: Partial<IOrderView> = {}): IOrderView => ({
  ...orderOf(values),
  shipments,
  returns,
});

describe('when an order comes', () => {
  const delivery = { carrierName: 'GHN', estimatedDelivery: 'Khoảng 2 - 3 ngày', parcelCount: 1 };

  it('counts from the pickup, and from today before it', () => {
    const order = orderOf({ delivery });
    expect(arrivalOf(order, [])).toEqual({ estimate: delivery.estimatedDelivery, from: null });
    expect(arrivalOf(order, [shipmentOf()])?.from).toBe('2026-12-24T05:00:00.000Z');
  });

  it('says nothing when it came, came back or no carrier named a day', () => {
    expect(arrivalOf(orderOf({ delivery, status: 'DELIVERED' }), [])).toBeNull();
    expect(arrivalOf(orderOf({ delivery }), [shipmentOf({ status: 'RETURNED' })])).toBeNull();
    expect(arrivalOf(orderOf({ delivery: { ...delivery, estimatedDelivery: null } }), [])).toBeNull();
    expect(arrivalOf(orderOf(), [])).toBeNull();
  });
});

describe('where an order is', () => {
  it.each([
    ['toPay', { prepaidVnd: 0 }],
    ['preparing', {}],
    ['awaitingPickup', { shipments: [shipmentOf({ status: 'AWAITING_PICKUP' })] }],
    ['awaitingHandover', { fulfillmentMethod: 'DIRECT_MEETING' }],
    ['cancelRequested', { cancelRequest: CANCEL_REQUEST }],
    ['shipping', { status: 'SHIPPED' }],
    ['delivered', { status: 'DELIVERED' }],
    ['cancelled', { status: 'CANCELLED', prepaidVnd: 0 }],
  ] as const)('is %s', (state, values) => {
    expect(stateOf(viewOf(values))).toBe(state);
  });

  it('says how far its newest complaint got', () => {
    const older = returnOf({ id: 4, stage: 'rejected' });
    expect(returnStateOf({ returns: [] })).toBeNull();
    expect(returnStateOf({ returns: [older, returnOf({ stage: 'offered' })] })).toBe('offered');
  });

  it('takes a complaint while its time runs, about what nobody complained of yet', () => {
    const now = Date.parse('2026-12-26T03:00:00.000Z');
    const arrived = { status: 'DELIVERED', deliveredAt: '2026-12-25T03:00:01.000Z', returnWindowHours: 24 } as const;
    const isTaken = (values: Parameters<typeof viewOf>[0] = {}) => canComplain(viewOf({ ...arrived, ...values }), now);
    const [item] = viewOf().items;
    const about = (quantity: number) => returnOf().lines.map((line) => ({ ...line, orderItemId: item!.id, quantity }));
    expect(isTaken()).toBe(true);
    expect(isTaken({ status: 'SHIPPED', deliveredAt: null })).toBe(false);
    expect(isTaken({ deliveredAt: '2026-12-25T03:00:00.000Z' })).toBe(false);
    expect(isTaken({ returns: [returnOf({ lines: about(item!.quantity) })] })).toBe(false);
    expect(isTaken({ returns: [returnOf({ stage: 'rejected', lines: about(item!.quantity) })] })).toBe(true);
  });

  it('can be cancelled until the carrier has it', () => {
    expect(canCancel(viewOf({ shipments: [shipmentOf({ status: 'CREATED' })] }))).toBe(true);
    expect(canCancel(viewOf({ shipments: [shipmentOf({ status: 'PICKED_UP' })] }))).toBe(false);
    expect(canCancel(viewOf({ cancelRequest: CANCEL_REQUEST }))).toBe(false);
  });
});

describe('the way of an order', () => {
  const PAID_AT = '2026-12-24T03:05:00.000Z';
  const PLACED_AT = '2026-12-24T03:00:00.000Z';

  it('goes from the deposit to the carrier and the door', () => {
    expect(stepsOf(orderOf({ status: 'SHIPPED' }), [shipmentOf()])).toEqual([
      { key: 'placed', at: PLACED_AT },
      { key: 'deposited', at: PAID_AT },
      { key: 'shipping', at: '2026-12-24T05:00:00.000Z' },
      { key: 'delivered', at: null },
    ]);
  });

  it('has no payment before the door when nothing was asked upfront', () => {
    const order = orderOf({ paymentPlan: null, prepaidVnd: 0, transfers: [] });
    expect(stepsOf(order, []).map(({ key }) => key)).toEqual(['placed', 'shipping', 'delivered']);
  });

  it('leads to the shop for who comes for the goods', () => {
    const order = orderOf({ fulfillmentMethod: 'DIRECT_MEETING', meeting: MEETING, paymentStatus: 'PAID' });
    expect(stepsOf(order, [])).toEqual([
      { key: 'placed', at: PLACED_AT },
      { key: 'paid', at: PAID_AT },
      { key: 'appointment', at: null },
      { key: 'handedOver', at: null },
    ]);
  });

  it('ends with the cancellation', () => {
    const order = orderOf({ status: 'CANCELLED', cancelledAt: '2026-12-24T07:00:00.000Z' });
    expect(stepsOf(order, []).map(({ key }) => key)).toEqual(['placed', 'deposited', 'cancelled']);
  });
});

describe('the prices of an order', () => {
  const freeship = { couponCode: 'SHIP30', shippingDiscountVnd: 30_000 };

  it('show the member price in each item, not as a code', () => {
    const voucher = { source: 'member', couponCode: 'MEMBER-7', discountVnd: 100_000, discountPercent: 10 };
    const prices = shownPricesOf(orderOf({ benefitSnapshot: { voucher, freeship, eligibleProductIds: [3] } }));
    expect(prices.lines).toEqual([{ unitVnd: 450_000, lineVnd: 900_000, listLineVnd: 1_000_000 }]);
    expect(prices).toMatchObject({
      ...{ subtotalVnd: 900_000, voucher: null, freeship: { name: 'SHIP30', amountVnd: 30_000 } },
    });
  });

  it('name any other code with what it took off', () => {
    const voucher = { source: 'shop', couponCode: 'SALE10', discountVnd: 100_000 };
    const prices = shownPricesOf(orderOf({ benefitSnapshot: { voucher, rank: { tier: 'GOLD', discountVnd: 5000 } } }));
    expect(prices).toMatchObject({
      ...{ subtotalVnd: 1_000_000, voucher: { name: 'SALE10', amountVnd: 100_000 } },
      rank: { tier: 'GOLD', amountVnd: 5000 },
    });
  });

  it('keep the discount of an order from before the vouchers', () => {
    const prices = shownPricesOf(orderOf({ couponCode: 'OLD', shippingDiscountVnd: 0 }));
    expect(prices).toMatchObject({ voucher: { name: 'OLD', amountVnd: 100_000 }, freeship: null, earnedPoints: 0 });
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
