import type { Order, OrderRow } from '../src/features/orders/utils/order';
import type { Refund, RefundPage } from '../src/features/refunds/utils/refund';
import type { ReturnCase } from '../src/features/returns/utils/return';

const AT = '2026-12-24T03:00:00.000Z';

const base: Omit<Order, 'transfers' | 'refundableVnd'> = {
  ...{ id: 21, userId: 7, status: 'PROCESSING', salesChannel: 'WEBSITE', directSale: null, createdByUserId: null },
  gifts: [],
  items: [
    {
      ...{ id: 1, productId: 3, productName: 'HG Aerial', imageUrl: '/uploads/a.webp', quantity: 2 },
      ...{ unitPriceVnd: 500_000, modelSnapshot: null },
    },
  ],
  ...{ subtotalVnd: 1_000_000, discountVnd: 100_000, shippingFeeVnd: 37_000, shippingDiscountVnd: 30_000 },
  ...{ totalVnd: 907_000, estimatedShippingFeeVnd: 0, shippingFeePayer: null, couponCode: null, freeshipCode: null },
  ...{ benefitSnapshot: null, shippingQuote: null, paymentStatus: 'PENDING', paymentPlan: 'deposit' },
  ...{ paymentSource: null, paymentDueAt: AT, prepaidVnd: 90_000, upfrontDueVnd: 90_000 },
  ...{ requiresCollectionConfirmation: false, fulfillmentMethod: 'COURIER_COD', meeting: null, handoverCode: null },
  ...{ recipientName: 'An Nguyễn', phone: '0900000001', address: '1 Đường Thử', ward: 'Phường Bến Nghé' },
  ...{ district: null, city: 'Thành phố Hồ Chí Minh', provinceCode: null, districtCode: null, communeCode: null },
  ...{
    latitude: null,
    longitude: null,
    note: null,
    confirmedAt: null,
    confirmedByUserId: null,
    deliveredAt: null,
    returnWindowHours: 24,
  },
  ...{ cancelReason: null, cancelNote: null, cancelledBy: null, cancelledAt: null, cancelRequest: null },
  ...{ cancellationFeeVnd: 0, outstandingVnd: 817_000, createdAt: AT, updatedAt: AT },
};

export const orderOf = (values: Partial<Order> = {}): Order => ({
  ...base,
  items: [...base.items],
  ...{ refundableVnd: 0, transfers: [] },
  ...values,
});

export const orderRow = (id: number, values: Partial<OrderRow> = {}): OrderRow => ({
  ...{ ...base, items: [...base.items], id, customer: null },
  ...values,
});

export const CANCEL_REQUEST: NonNullable<Order['cancelRequest']> = {
  ...{ reason: 'duplicate_order', note: null, requestedAt: AT, status: 'PENDING' },
  ...{ decidedAt: null, decidedByUserId: null, decisionNote: null },
};

const WISH = { address: '9 Đường Mẫu', city: 'Thành phố Hồ Chí Minh', date: '2026-12-26', slot: '15-18', note: null };
export const meetingOf = (status: string, values: object = {}) => ({
  ...{ status, requested: WISH, changeRequest: null, confirmedAddress: null, confirmedAt: null, history: [] },
  ...values,
});

export const refundOf = (values: Partial<Refund> = {}): Refund => ({
  ...{ id: 4, version: 2, status: 'requested', purpose: 'purchase_refund', entityId: 21, amountVnd: 90_000 },
  ...{ reason: 'Khách hủy đơn', account: { bank: '970416', number: '0000111122', holder: 'AN NGUYEN' } },
  ...{ accountHash: 'made-up', requestedByUserId: 8, approvedByUserId: null, externalReference: null },
  ...{ createdAt: AT, completedAt: null, isAutomatic: false, paidFrom: null, payout: null },
  history: [{ action: 'requested', at: AT, by: 8 }],
  ...values,
});
export const refundPage = (refund: Refund, values: Partial<RefundPage> = {}): RefundPage => ({
  ...{ refunds: [refund], nextBefore: null, isManual: false, isPayoutEnabled: true, isAutomatic: false },
  ...values,
});

export const returnOf = (values: Partial<ReturnCase> = {}): ReturnCase => ({
  ...{ id: 5, orderId: 21, status: 'REQUESTED', customerNote: 'Hộp bị móp', adminNote: null, receivedAt: null },
  ...{ processedAt: null, resolutionVersion: 0, resolutionStatus: null, resolutionTerms: null, createdAt: AT },
  ...{ code: 'KN5', stage: 'confirmed', confirmedAt: AT, isOpenedByShop: false, evidenceRequest: null },
  lines: [
    {
      ...{ id: 9, orderItemId: 1, productId: 3, productName: 'HG Aerial', imageUrl: '/uploads/a.webp', quantity: 1 },
      ...{
        unitPriceVnd: 500_000,
        reason: 'shipping_damage',
        condition: null,
        refundAmountVnd: null,
        restockedAt: null,
      },
    },
  ],
  ...{ evidence: [{ id: 40, originalName: 'mo-hang.mp4', mimeType: 'video/mp4' }], events: [] },
  customer: { id: 7, name: 'An Nguyễn', email: 'khach@shop.example', phone: '0900000001' },
  order: { totalVnd: 907_000, deliveredAt: AT, createdAt: AT },
  refundLimits: { orderVnd: 900_000, lines: [{ lineId: 9, maxVnd: 450_000 }] },
  ...values,
});
