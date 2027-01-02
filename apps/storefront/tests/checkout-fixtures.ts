import type { CartQuote, CheckoutSession } from '@/features/checkout/utils/checkout';
import type { Order, Shipment } from '@/features/orders/utils/order';
import type { ReturnSummary } from '@/features/returns/utils/return';
import { ACCOUNT } from './visitor-api';

const product = (id: number, name: string, salePriceVnd: number) => ({
  ...{ id, slug: `product-${String(id)}`, name, brandName: 'Bandai', imageUrl: '/uploads/a.webp', partnerId: null },
  ...{ listPriceVnd: salePriceVnd, salePriceVnd, discountPercent: 0, discountEndsAt: null, saleEventId: null },
  ...{ condition: 'new', itemType: 'new', modelFamilyId: null, conditionNodeIds: [], conditionLabels: [] },
});

export const quoteOf = (values: Partial<CartQuote> = {}): CartQuote => ({
  quote: { id: 'made-up-quote', expiresAt: '2030-01-01T00:00:00.000Z' },
  lines: [
    {
      ...{ productId: 3, quantity: 2, status: 'OK', availableStock: 5, lineTotalVnd: 1_000_000 },
      product: product(3, 'HG Aerial', 500_000),
    },
  ],
  gifts: [],
  ...{ subtotalVnd: 1_000_000, benefitSubtotalVnd: 1_000_000, discountVnd: 100_000, totalVnd: 900_000 },
  ...{ depositVnd: 90_000, isOnlinePayment: true },
  ...{ couponCode: 'MEMBER', voucherDiscountVnd: 100_000, voucherRefusal: null },
  ...{ rank: null, rankDiscountVnd: 0, rankRefusal: null },
  ...{ freeshipCode: 'SHIP30', shippingDiscountVnd: 30_000, freeshipRefusal: null },
  ...{ earnedPoints: 22, itemCount: 2, hasIssues: false },
  ...values,
});

export const sessionOf = (values: Partial<CheckoutSession> = {}): CheckoutSession => ({
  ...{
    id: 8,
    status: 'OPEN',
    orderId: null,
    paymentPlan: 'deposit',
    carrierName: 'GHN',
    isPickup: false,
    underpaid: null,
  },
  ...{ subtotalVnd: 1_000_000, discountVnd: 100_000, shippingFeeVnd: 37_000, shippingDiscountVnd: 30_000 },
  ...{ totalVnd: 907_000, upfrontDueVnd: 90_000, depositDueVnd: 90_000, balanceVnd: 817_000 },
  ...{ expiresAt: '2026-12-24T03:30:00.000Z', serverTime: '2026-12-24T03:00:00.000Z' },
  payment: {
    ...{ qrCode: 'made-up-qr', bankBin: '970416', accountNumber: '0000000000', accountName: 'SHOP EXAMPLE' },
    ...{ amountVnd: 90_000, description: 'MUC8', checkoutUrl: 'https://pay.example/8' },
    ...{ expiresAt: '2026-12-24T03:30:00.000Z', serverTime: '2026-12-24T03:00:00.000Z' },
  },
  ...values,
});

export const orderOf = (values: Partial<Order> = {}): Order => ({
  ...{ id: 21, userId: 7, status: 'PROCESSING', salesChannel: 'WEBSITE', directSale: null, returnWindowHours: 24 },
  items: [
    {
      ...{ id: 1, productId: 3, productName: 'HG Aerial', imageUrl: '/uploads/a.webp', quantity: 2 },
      ...{ unitPriceVnd: 500_000, modelSnapshot: null },
    },
  ],
  gifts: [],
  ...{ subtotalVnd: 1_000_000, discountVnd: 100_000, shippingFeeVnd: 37_000, shippingDiscountVnd: 30_000 },
  ...{ totalVnd: 907_000, estimatedShippingFeeVnd: 0, shippingFeePayer: null, couponCode: null, freeshipCode: null },
  ...{ benefitSnapshot: null, paymentStatus: 'PENDING', paymentPlan: 'deposit', paymentSource: null },
  ...{ paymentDueAt: '2026-12-25T03:00:00.000Z', prepaidVnd: 90_000, upfrontDueVnd: 90_000 },
  ...{ requiresCollectionConfirmation: false, fulfillmentMethod: 'COURIER_COD', meeting: null, handoverCode: null },
  ...{ recipientName: 'An Nguyễn', phone: '0900000001', address: '1 Đường Thử', ward: 'Phường Bến Nghé' },
  delivery: null,
  ...{ district: null, city: 'Thành phố Hồ Chí Minh', provinceCode: null, districtCode: null, communeCode: null },
  ...{ latitude: null, longitude: null, note: null, confirmedAt: null, deliveredAt: null },
  ...{ cancelReason: null, cancelNote: null, cancelledBy: null, cancelledAt: null, cancelRequest: null },
  ...{ cancellationFeeVnd: 0, createdAt: '2026-12-24T03:00:00.000Z', updatedAt: '2026-12-24T03:00:00.000Z' },
  transfers: [{ id: 1, kind: 'receipt', amountVnd: 90_000, createdAt: '2026-12-24T03:05:00.000Z' }],
  ...{ outstandingVnd: 817_000, refundableVnd: 0, refunds: [], isRefundedToSource: false },
  ...values,
});

export const shipmentOf = (values: Partial<Shipment> = {}): Shipment => ({
  ...{ id: 1, parcelIndex: 1, parcelCount: 1, status: 'IN_TRANSIT', carrierName: 'GHN', trackingCode: 'TEST1' },
  ...{ trackingUrl: null, codAmountVnd: 817_000, createdAt: '2026-12-24T04:00:00.000Z' },
  history: [
    { at: '2026-12-24T04:00:00.000Z', status: 'AWAITING_PICKUP', reason: null },
    { at: '2026-12-24T05:00:00.000Z', status: 'PICKED_UP', reason: null },
    { at: '2026-12-24T06:00:00.000Z', status: 'IN_TRANSIT', reason: null },
  ],
  ...values,
});

export const CANCEL_REQUEST: NonNullable<Order['cancelRequest']> = {
  reason: 'duplicate_order',
  note: null,
  requestedAt: '2026-12-24T03:10:00.000Z',
  status: 'PENDING',
  decidedAt: null,
  decisionNote: null,
};

/** What the page of the orders asks for when the customer has just this one. */
export const ordersOf = (order: Order) => ({
  'GET /api/v1/auth/me': { body: { user: ACCOUNT } },
  'GET /api/v1/checkout/sessions': { body: [] },
  'GET /api/v1/orders/summary': { body: { all: 1, to_pay: 0, to_ship: 1, shipping: 0, returns: 0 } },
  'GET /api/v1/orders': { body: { items: [order], page: 1, perPage: 5, total: 1 } },
  'GET /api/v1/orders/21': { body: order },
  'GET /api/v1/orders/21/shipments': { body: [] },
  'GET /api/v1/returns/orders/21': { body: { refusal: 'not_delivered', deadline: null, lines: [], returns: [] } },
  'GET /api/v1/reviews/pending': { body: [] },
  'GET /api/v1/reviews/mine': { body: [] },
});

export const returnOf = (values: Partial<ReturnSummary> = {}): ReturnSummary => ({
  ...{ id: 5, orderId: 21, status: 'REQUESTED', customerNote: null, adminNote: null, receivedAt: null },
  ...{ processedAt: null, resolutionVersion: 0, resolutionStatus: null, resolutionTerms: null },
  ...{ code: null, stage: 'waiting', confirmedAt: null, isOpenedByShop: false, evidenceRequest: null },
  createdAt: '2026-12-26T03:00:00.000Z',
  lines: [
    {
      ...{ id: 9, orderItemId: 1, productId: 3, productName: 'HG Aerial', imageUrl: '/uploads/a.webp' },
      ...{ unitPriceVnd: 500_000, quantity: 1, reason: 'defective', condition: null, refundAmountVnd: null },
      restockedAt: null,
    },
  ],
  ...values,
});
