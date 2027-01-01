import { expect, it } from 'vitest';
import type { PaymentProblemDetectedPayload } from '#events/payments.events.js';
import {
  orderDeliveredNotice,
  orderShippedNotice,
} from '#modules/operations/notifications/application/announcements/orders/order-messages.js';
import {
  depositAlert,
  depositNotice,
  paymentProblemAlert,
} from '#modules/operations/notifications/application/announcements/payments/payment-messages.js';
import {
  refundNotice,
  refundProblemAlert,
} from '#modules/operations/notifications/application/announcements/refunds/refund-messages.js';
import {
  parcelHeavierAlert,
  parcelMovedAlert,
  parcelMovedNotice,
  waybillFailedAlert,
  waybillNotice,
} from '#modules/operations/notifications/application/announcements/shipping/shipment-messages.js';
import type { IOrderDelivery } from '#modules/sales/orders/index.js';
import { order } from '#test/fakes/order.js';

const SHOP = 'https://shop.example';
const delivery = {
  address: '12 Lê Lợi',
  ward: 'Bến Nghé',
  district: null,
  city: 'TP. Hồ Chí Minh',
  meeting: { requested: { date: '2026-12-30', slot: '09-12' } },
} as unknown as IOrderDelivery;
const parcel = {
  orderId: 7,
  parcelIndex: 1,
  parcelCount: 2,
  carrierName: 'GHN',
  trackingUrl: 'https://track.example/G1',
  trackingCode: 'G1',
  shippingFeeVnd: 30_000,
  codAmountVnd: 800_000,
  productNames: ['RX-78-2'],
};
const refund = {
  refundId: 3,
  purpose: 'purchase_refund',
  entityId: 7,
  amountVnd: 200_000,
  customerUserId: 1,
  sourceAccount: 'VCB ****1234',
} as const;
const payment: PaymentProblemDetectedPayload = {
  payable: { type: 'order', id: 7 },
  problem: 'overpaid',
  transferredVnd: 1_100_000,
  expectedVnd: 1_000_000,
  unappliedVnd: 100_000,
  externalReference: 'FT1',
};

it('tells what is paid and what the courier still collects', () => {
  const paid = order({ fulfillmentMethod: 'COURIER_COD', prepaidVnd: 200_000 }).props;
  expect(depositAlert(paid, delivery)).toMatchObject({ kind: 'cod_order_deposited', dedupeKey: 'order:7:deposited' });
  expect(depositAlert(paid, delivery).lines).toContain('COD sản phẩm dự kiến: 800.000 ₫');
  expect(depositNotice(paid, delivery, SHOP)).toMatchObject({
    kind: 'order_cod_deposit',
    details: { confirmedPaidVnd: 200_000, remainingVnd: 800_000 },
  });
});

it('asks to film the opening of a parcel: after the payment and when it arrives, not for goods handed over', () => {
  const FILM = 'quay video khi mở hàng';
  const { props } = order({ fulfillmentMethod: 'COURIER_COD', prepaidVnd: 200_000, returnWindowHours: 24 });
  const met = order({ fulfillmentMethod: 'DIRECT_MEETING', prepaidVnd: 200_000 }).props;
  const moved = (status: 'IN_TRANSIT' | 'OUT_FOR_DELIVERY' | 'DELIVERED') =>
    parcelMovedNotice(props, parcel, { eventId: 'e', status, reason: null }, SHOP);
  const asking = [
    depositNotice(props, delivery, SHOP),
    orderShippedNotice(props, SHOP),
    moved('OUT_FOR_DELIVERY'),
    moved('DELIVERED'),
    orderDeliveredNotice(props, SHOP),
  ];
  for (const { kind, email } of asking) {
    expect(email?.html, kind).toContain(FILM);
    expect(email?.html, kind).toContain('báo shop trong 24 giờ sau khi nhận');
  }
  for (const { kind, email } of [
    moved('IN_TRANSIT'),
    depositNotice(met, delivery, SHOP),
    orderDeliveredNotice(met, SHOP),
  ])
    expect(email?.html, kind).not.toContain(FILM);
});

it('repeats the time and place a customer wished for', () => {
  const paid = order({ fulfillmentMethod: 'DIRECT_MEETING', prepaidVnd: 200_000 }).props;
  expect(depositAlert(paid, delivery).lines).toEqual(
    expect.arrayContaining([
      'Địa điểm GDTT đề xuất: 12 Lê Lợi, Bến Nghé, TP. Hồ Chí Minh',
      'Thời gian mong muốn: 2026-12-30 (09h–12h)',
    ]),
  );
});

it('says how much of a transfer goes back to the customer', () => {
  const textOf = (changes: Partial<PaymentProblemDetectedPayload>) =>
    paymentProblemAlert({ ...payment, ...changes }).lines[1];
  expect(textOf({})).toBe(
    'Khách chuyển dư 100.000 ₫ so với số còn phải trả (đã ghi nhận 1.000.000 ₫). Cần hoàn phần dư cho khách.',
  );
  expect(textOf({ problem: 'underpaid', transferredVnd: 50_000 })).toBe(
    'Khách chuyển 50.000 ₫, thiếu so với 1.000.000 ₫.',
  );
  expect(textOf({ problem: 'not_applicable', reason: 'ALREADY_PAID' })).toBe(
    'Không ghi nhận được 100.000 ₫ (mã FT1): khoản này đã được thanh toán trước đó.',
  );
  expect(paymentProblemAlert({ ...payment, payable: { type: 'checkout_session', id: 4 } })).toMatchObject({
    orderId: null,
    lines: ['Phiên thanh toán: MUC4', expect.any(String), 'Kiểm tra và hoàn tiền nếu cần.'],
  });
});

it('never calls a payout that failed a rejected refund', () => {
  const failed = refundNotice(refund, 'payout_failed', SHOP);
  expect(failed.details).toMatchObject({ payoutFailed: true, amountVnd: 200_000, orderCode: 'MU7' });
  expect(failed.email?.subject).toBe('Chuyển tiền hoàn chưa thành công, shop sẽ chuyển lại · #3');
  expect(failed.email?.html).toContain('VCB ****1234');
  const unconfirmed = refundProblemAlert(refund, { problem: 'payout_unconfirmed', detail: 'timeout' }, 'e1');
  expect(unconfirmed.lines.join(' ')).toContain('không tạo lệnh mới');
});

it('names the parcel, its carrier and what to pay', () => {
  const { props } = order();
  const { email } = waybillNotice(props, parcel, 9, SHOP);
  expect(email?.subject).toBe('Đơn #MU7 đã có mã vận đơn GHN G1');
  expect(email?.html).toMatch(/800\.000[^]*https:\/\/track\.example\/G1/);
  const { email: prepaid } = waybillNotice(props, { ...parcel, codAmountVnd: 0, trackingUrl: null }, 9, SHOP);
  expect(prepaid?.html).toMatch(/Không thu thêm[^]*order-history/);
});

it('tells staff about a failed delivery as a problem and about the rest as progress', () => {
  const { props } = order();
  const moved = (status: 'DELIVERED' | 'DELIVERY_FAILED', reason: string | null = null) =>
    parcelMovedAlert(props, parcel, { eventId: 'e', status, reason });
  expect(moved('DELIVERED')).toMatchObject({ kind: 'shipment_progress', title: 'Giao hàng thành công · MU7' });
  expect(moved('DELIVERY_FAILED', 'Khách hẹn lại')).toMatchObject({ kind: 'delivery_failed' });
  expect(moved('DELIVERY_FAILED').lines).toContain('Lý do: Không rõ');
  const move = { eventId: 'e', status: 'DELIVERY_FAILED', reason: '<b>vắng nhà</b>' } as const;
  expect(parcelMovedNotice(props, parcel, move, SHOP).email?.html).toContain('&lt;b&gt;vắng nhà');
});

it('warns that a waybill may exist when the carrier did not answer', () => {
  const failure = { orderId: 7, requestKey: 'k', reason: 'timeout' };
  expect(waybillFailedAlert({ ...failure, isUnanswered: true }).lines[2]).toContain('tra cứu ở hãng');
  expect(waybillFailedAlert({ ...failure, isUnanswered: false }).lines[2]).toContain('Cần nhân viên kiểm tra');
  const weighed = { shipmentId: 9, bookedWeightGram: 500, carrierWeightGram: 900 };
  expect(parcelHeavierAlert(parcel, weighed).lines).toEqual([
    'Mã đơn: MU7 · Kiện 1/2',
    'Hãng tính: 900 g · Kế hoạch đóng gói: 500 g',
    'Kiểm tra kích thước đóng gói của: RX-78-2',
  ]);
});
