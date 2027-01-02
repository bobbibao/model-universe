import { randomUUID } from 'node:crypto';
import type { Type } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import type { IDomainEvent } from '#common/application/events/domain-event.interface.js';
import type { IEventHandler } from '#common/application/events/event-handler.interface.js';
import { contactReceivedEvent, productRestockedEvent, reviewPostedEvent } from '#events/engagement.events.js';
import { AnnounceContactReceivedHandler } from '#modules/operations/notifications/application/announcements/customers/announce-contact-received.handler.js';
import { AnnounceReviewPostedHandler } from '#modules/operations/notifications/application/announcements/customers/announce-review-posted.handler.js';
import { AnnounceProductRestockedHandler } from '#modules/operations/notifications/application/announcements/customers/announce-product-restocked.handler.js';
import { AnnounceClaimChangedHandler } from '#modules/operations/notifications/application/announcements/customers/announce-claim-changed.handler.js';
import { claimChangedEvent, voucherExpiringEvent } from '#events/loyalty.events.js';
import {
  guaranteeAcceptedEvent,
  guaranteeTransferRecordedEvent,
  listingModeratedEvent,
  listingSubmittedEvent,
  listingWithdrawnEvent,
  partnerDecidedEvent,
  partnerReviewRequestedEvent,
} from '#events/marketplace.events.js';
import {
  reservationChangedEvent,
  reservationDeadlineNearEvent,
  reservationPaidEvent,
  reservationPaymentUnallocatedEvent,
} from '#events/reservations.events.js';
import {
  complaintConfirmedEvent,
  evidenceAddedEvent,
  evidenceRequestedEvent,
  returnReceivedEvent,
  returnRejectedEvent,
  returnRequestedEvent,
  supportAnsweredEvent,
  supportCompletedEvent,
  supportOfferedEvent,
} from '#events/returns.events.js';
import {
  buybackEvidenceRequestedEvent,
  buybackOfferedEvent,
  buybackReceivedEvent,
  conditionCaseDecidedEvent,
  pawnChangedEvent,
  pawnDueEvent,
  tradeInEvidenceAddedEvent,
  tradeInRequestedEvent,
} from '#events/trade-in.events.js';
import { AnnounceBuybackEvidenceRequestedHandler } from '#modules/operations/notifications/application/announcements/trade-in/announce-buyback-evidence-requested.handler.js';
import { AnnounceBuybackOfferedHandler } from '#modules/operations/notifications/application/announcements/trade-in/announce-buyback-offered.handler.js';
import { AnnounceBuybackReceivedHandler } from '#modules/operations/notifications/application/announcements/trade-in/announce-buyback-received.handler.js';
import { AnnounceConditionDecidedHandler } from '#modules/operations/notifications/application/announcements/trade-in/announce-condition-decided.handler.js';
import { AnnounceGuaranteeAcceptedHandler } from '#modules/operations/notifications/application/announcements/partners/announce-guarantee-accepted.handler.js';
import { AnnounceGuaranteeTransferHandler } from '#modules/operations/notifications/application/announcements/partners/announce-guarantee-transfer.handler.js';
import { AnnounceListingModeratedHandler } from '#modules/operations/notifications/application/announcements/partners/announce-listing-moderated.handler.js';
import { AnnounceListingSubmittedHandler } from '#modules/operations/notifications/application/announcements/partners/announce-listing-submitted.handler.js';
import { AnnounceListingWithdrawnHandler } from '#modules/operations/notifications/application/announcements/partners/announce-listing-withdrawn.handler.js';
import { AnnouncePartnerDecidedHandler } from '#modules/operations/notifications/application/announcements/partners/announce-partner-decided.handler.js';
import { AnnouncePartnerReviewHandler } from '#modules/operations/notifications/application/announcements/partners/announce-partner-review.handler.js';
import { AnnouncePawnChangedHandler } from '#modules/operations/notifications/application/announcements/trade-in/announce-pawn-changed.handler.js';
import { AnnouncePawnDueHandler } from '#modules/operations/notifications/application/announcements/trade-in/announce-pawn-due.handler.js';
import { AnnounceReservationChangedHandler } from '#modules/operations/notifications/application/announcements/reservations/announce-reservation-changed.handler.js';
import { AnnounceReservationDeadlineHandler } from '#modules/operations/notifications/application/announcements/reservations/announce-reservation-deadline.handler.js';
import { AnnounceReservationPaidHandler } from '#modules/operations/notifications/application/announcements/reservations/announce-reservation-paid.handler.js';
import { AnnounceReservationPaymentUnallocatedHandler } from '#modules/operations/notifications/application/announcements/reservations/announce-reservation-payment-unallocated.handler.js';
import { AnnounceComplaintConfirmedHandler } from '#modules/operations/notifications/application/announcements/returns/announce-complaint-confirmed.handler.js';
import { AnnounceEvidenceAddedHandler } from '#modules/operations/notifications/application/announcements/returns/announce-evidence-added.handler.js';
import { AnnounceEvidenceRequestedHandler } from '#modules/operations/notifications/application/announcements/returns/announce-evidence-requested.handler.js';
import { AnnounceReturnReceivedHandler } from '#modules/operations/notifications/application/announcements/returns/announce-return-received.handler.js';
import { AnnounceReturnRejectedHandler } from '#modules/operations/notifications/application/announcements/returns/announce-return-rejected.handler.js';
import { AnnounceReturnRequestedHandler } from '#modules/operations/notifications/application/announcements/returns/announce-return-requested.handler.js';
import { AnnounceSupportAnsweredHandler } from '#modules/operations/notifications/application/announcements/returns/announce-support-answered.handler.js';
import { AnnounceSupportCompletedHandler } from '#modules/operations/notifications/application/announcements/returns/announce-support-completed.handler.js';
import { AnnounceSupportOfferedHandler } from '#modules/operations/notifications/application/announcements/returns/announce-support-offered.handler.js';
import { AnnounceTradeInEvidenceHandler } from '#modules/operations/notifications/application/announcements/trade-in/announce-trade-in-evidence.handler.js';
import { AnnounceTradeInRequestedHandler } from '#modules/operations/notifications/application/announcements/trade-in/announce-trade-in-requested.handler.js';
import { AnnounceVoucherExpiringHandler } from '#modules/operations/notifications/application/announcements/customers/announce-voucher-expiring.handler.js';
import { addOrder } from '#test/fakes/order-rows.js';
import { addProduct } from '#test/fakes/product-rows.js';
import { startApi } from '#test/support/test-apps.js';

const AT = '2026-12-30T02:00:00.000Z';
let app: Awaited<ReturnType<typeof startApi>>;
let sequelize: Sequelize;
let orderId: number;
beforeAll(async () => {
  app = await startApi();
  sequelize = app.get(Sequelize);
  await sequelize.query(
    `INSERT INTO identity."user" (id, email, password_hash, first_name, last_name, role, is_active, created_at, updated_at)
     VALUES (1, 'khach@test.example', '-', 'Lan', 'Trần', 'USER', true, now(), now())`,
  );
  orderId = (await addOrder(sequelize, [await addProduct(sequelize)])).id;
});
afterAll(() => app.close());
beforeEach(() =>
  sequelize.query(
    `TRUNCATE notifications.notification_delivery, notifications.commerce_notification, notifications.admin_alert,
              notifications.admin_alert_seen RESTART IDENTITY`,
  ),
);

interface ICase {
  readonly handler: Type<IEventHandler<never>>;
  readonly event: { readonly type: string; readonly payload: unknown };
  readonly customer: object | null;
  readonly alert: object | null;
}
const cases = (): ICase[] => [
  {
    handler: AnnounceContactReceivedHandler,
    event: contactReceivedEvent.of({ messageId: 3, senderName: 'Minh' }),
    customer: null,
    alert: { kind: 'contact_received', title: 'Tin nhắn liên hệ mới #3' },
  },
  {
    handler: AnnounceReviewPostedHandler,
    event: reviewPostedEvent.of({
      reviewId: 5,
      listingId: 9,
      productName: 'Zaku',
      rating: 3,
      title: 'Đẹp',
      content: null,
      mediaCount: 2,
    }),
    customer: null,
    alert: { kind: 'review_posted', title: '★★★☆☆ Đánh giá mới · Zaku' },
  },
  {
    handler: AnnounceProductRestockedHandler,
    event: productRestockedEvent.of({
      subscriptionId: 2,
      cycle: 1,
      userId: 1,
      productId: 9,
      productName: 'Zaku',
      slug: 'zaku',
      stock: 4,
    }),
    customer: { kind: 'restock', entityId: 9, details: { productName: 'Zaku', observedStock: 4 } },
    alert: null,
  },
  {
    handler: AnnounceReservationChangedHandler,
    event: reservationChangedEvent.of({ reservationId: 3, customerUserId: 1, eventId: 6, action: 'extended' }),
    customer: { kind: 'reservation_update', entityId: 3 },
    alert: null,
  },
  {
    handler: AnnounceReservationPaidHandler,
    event: reservationPaidEvent.of({
      reservationId: 3,
      customerUserId: 1,
      productName: 'RX-78',
      amountVnd: 200_000,
      paidVnd: 200_000,
      totalVnd: 1_000_000,
      isHeld: true,
      expiresAt: AT,
      externalReference: 'FT1',
    }),
    customer: { kind: 'reservation_confirmed', details: { confirmedPaidVnd: 200_000, remainingVnd: 800_000 } },
    alert: { kind: 'reservation_placed', title: 'Khách cọc giữ hàng #3 · 200.000 ₫' },
  },
  {
    handler: AnnounceReservationPaymentUnallocatedHandler,
    event: reservationPaymentUnallocatedEvent.of({
      reservationId: 3,
      customerUserId: 1,
      amountVnd: 50_000,
      externalReference: 'FT2',
    }),
    customer: null,
    alert: { kind: 'payment_problem', title: 'Cọc giữ hàng #3 cần đối soát' },
  },
  {
    handler: AnnounceReservationDeadlineHandler,
    event: reservationDeadlineNearEvent.of({
      reservationId: 3,
      customerUserId: 1,
      days: 3,
      expiresAt: AT,
      remainingVnd: 800_000,
    }),
    customer: { kind: 'reservation_deadline', details: { hours: 72, remainingVnd: 800_000 } },
    alert: null,
  },
  {
    handler: AnnounceTradeInRequestedHandler,
    event: tradeInRequestedEvent.of({
      service: 'buyback',
      requestId: 4,
      customerUserId: 1,
      version: 2,
      modelName: 'Zaku',
      needsConditionDecision: false,
      tradeProductId: 9,
      isEvidenceMissing: true,
    }),
    customer: null,
    alert: {
      kind: 'buyback_requested',
      title: 'Yêu cầu đổi máy mới #4',
      content: expect.stringContaining('Thiếu bằng chứng') as string,
    },
  },
  {
    handler: AnnounceTradeInRequestedHandler,
    event: tradeInRequestedEvent.of({
      service: 'pawn',
      requestId: 4,
      customerUserId: 1,
      version: 2,
      modelName: 'Zaku',
      needsConditionDecision: true,
      tradeProductId: null,
      isEvidenceMissing: false,
    }),
    customer: { kind: 'pawn_update', entityId: 4 },
    alert: { kind: 'service_condition_proposal', title: 'Khách đề xuất tình trạng cầm mới #4' },
  },
  {
    handler: AnnounceTradeInEvidenceHandler,
    event: tradeInEvidenceAddedEvent.of({ service: 'pawn', requestId: 4, customerUserId: 1, version: 2 }),
    customer: null,
    alert: { kind: 'service_condition_proposal', content: 'Yêu cầu cầm đồ: #4' },
  },
  {
    handler: AnnounceConditionDecidedHandler,
    event: conditionCaseDecidedEvent.of({
      service: 'buyback',
      requestId: 4,
      customerUserId: 1,
      version: 2,
      result: 'needs_evidence',
      note: 'Chụp rõ hộp',
    }),
    customer: { kind: 'buyback_condition_case', details: { status: 'needs_evidence', message: 'Chụp rõ hộp' } },
    alert: null,
  },
  {
    handler: AnnounceBuybackEvidenceRequestedHandler,
    event: buybackEvidenceRequestedEvent.of({
      requestId: 4,
      customerUserId: 1,
      version: 2,
      evidenceRequest: 'Quay video hộp',
    }),
    customer: { kind: 'buyback_need_evidence', details: { code: 'TM4', request: 'Quay video hộp' } },
    alert: null,
  },
  {
    handler: AnnounceBuybackReceivedHandler,
    event: buybackReceivedEvent.of({
      requestId: 4,
      customerUserId: 1,
      version: 2,
      modelName: 'Zaku',
      expectedVnd: null,
    }),
    customer: { kind: 'buyback_received', details: { code: 'TM4' } },
    alert: null,
  },
  {
    handler: AnnounceBuybackOfferedHandler,
    event: buybackOfferedEvent.of({
      requestId: 4,
      customerUserId: 1,
      version: 2,
      stage: 'preliminary',
      amountVnd: 500_000,
      earlierVnd: null,
      newIssueCount: 0,
      resolvedIssueCount: 0,
      deductionDifferenceVnd: 0,
    }),
    customer: { kind: 'buyback_preliminary_quote', details: { amountVnd: 500_000 } },
    alert: null,
  },
  {
    handler: AnnounceBuybackOfferedHandler,
    event: buybackOfferedEvent.of({
      requestId: 4,
      customerUserId: 1,
      version: 2,
      stage: 'final',
      amountVnd: 500_000,
      earlierVnd: 500_000,
      newIssueCount: 0,
      resolvedIssueCount: 0,
      deductionDifferenceVnd: 0,
    }),
    customer: { kind: 'buyback_final_quote', details: { amountVnd: 500_000 } },
    alert: null,
  },
  {
    handler: AnnounceBuybackOfferedHandler,
    event: buybackOfferedEvent.of({
      requestId: 4,
      customerUserId: 1,
      version: 2,
      stage: 'final',
      amountVnd: 450_000,
      earlierVnd: 500_000,
      newIssueCount: 1,
      resolvedIssueCount: 0,
      deductionDifferenceVnd: 50_000,
    }),
    customer: {
      kind: 'buyback_final_quote_adjusted',
      details: { amountVnd: 450_000, estimateVnd: 500_000, deductionDifferenceVnd: 50_000 },
    },
    alert: null,
  },
  {
    handler: AnnouncePawnChangedHandler,
    event: pawnChangedEvent.of({ requestId: 4, customerUserId: 1, version: 2, action: 'quote' }),
    customer: { kind: 'pawn_update', entityId: 4 },
    alert: null,
  },
  {
    handler: AnnouncePawnDueHandler,
    event: pawnDueEvent.of({ requestId: 4, customerUserId: 1, version: 2, dueAt: AT, stage: 'ten_days_left' }),
    customer: { kind: 'pawn_due', details: { days: 10, dueAt: AT } },
    alert: null,
  },
  {
    handler: AnnouncePawnDueHandler,
    event: pawnDueEvent.of({ requestId: 4, customerUserId: 1, version: 2, dueAt: AT, stage: 'grace' }),
    customer: { kind: 'pawn_overdue', details: { stage: 'DUE_GRACE' } },
    alert: null,
  },
  {
    handler: AnnouncePartnerReviewHandler,
    event: partnerReviewRequestedEvent.of({ partnerId: 7, version: 1, subject: 'application' }),
    customer: null,
    alert: { kind: 'partner_listing_submitted', title: 'Đăng ký người bán ký gửi mới #7' },
  },
  {
    handler: AnnouncePartnerReviewHandler,
    event: partnerReviewRequestedEvent.of({ partnerId: 7, version: 1, subject: 'bank_change' }),
    customer: null,
    alert: { kind: 'partner_listing_submitted', title: 'Người bán #7 xin đổi tài khoản nhận tiền' },
  },
  {
    handler: AnnouncePartnerDecidedHandler,
    event: partnerDecidedEvent.of({
      partnerId: 7,
      sellerUserId: 1,
      version: 1,
      decision: 'suspend',
      status: 'suspended',
      reason: 'Giao chậm',
    }),
    customer: { kind: 'partner_update', details: { action: 'suspend', reason: 'Giao chậm' } },
    alert: null,
  },
  {
    handler: AnnounceListingSubmittedHandler,
    event: listingSubmittedEvent.of({ listingId: 5, partnerId: 7, version: 1, name: 'Gouf', priceVnd: 900_000 }),
    customer: null,
    alert: { title: 'Tin ký gửi chờ duyệt #5', content: expect.stringContaining('900.000 ₫') as string },
  },
  {
    handler: AnnounceListingWithdrawnHandler,
    event: listingWithdrawnEvent.of({ listingId: 5, partnerId: 7, version: 1, name: 'Gouf' }),
    customer: null,
    alert: { title: 'Người bán rút tin #5 còn ký quỹ' },
  },
  {
    handler: AnnounceListingModeratedHandler,
    event: listingModeratedEvent.of({
      listingId: 5,
      partnerId: 7,
      version: 1,
      name: 'Gouf',
      sellerUserId: 1,
      decision: 'reject',
      reason: 'Ảnh mờ',
    }),
    customer: { kind: 'partner_listing_update', details: { action: 'reject', productName: 'Gouf', reason: 'Ảnh mờ' } },
    alert: null,
  },
  {
    handler: AnnounceGuaranteeAcceptedHandler,
    event: guaranteeAcceptedEvent.of({
      guaranteeId: 8,
      listingId: 5,
      sellerUserId: 1,
      amountVnd: 300_000,
      transferMemo: 'KQ8',
    }),
    customer: null,
    alert: { title: 'Người bán chấp nhận ký quỹ · tin #5', content: expect.stringContaining('KQ8') as string },
  },
  {
    handler: AnnounceGuaranteeTransferHandler,
    event: guaranteeTransferRecordedEvent.of({
      guaranteeId: 8,
      listingId: 5,
      sellerUserId: 1,
      amountVnd: 300_000,
      kind: 'refund',
      externalReference: 'FT3',
    }),
    customer: { kind: 'partner_listing_update', details: { action: 'guarantee_refunded', amountVnd: 300_000 } },
    alert: null,
  },
  {
    handler: AnnounceReturnRequestedHandler,
    event: returnRequestedEvent.of({
      returnId: 2,
      orderId,
      customerUserId: 1,
      items: [{ productName: 'Dom', quantity: 1, reason: 'wrong_item' }],
    }),
    customer: { kind: 'complaint_received', details: { returnId: 2 } },
    alert: {
      kind: 'return_requested',
      content: expect.stringContaining('1 × Dom (sai mô hình hoặc phiên bản)') as string,
    },
  },
  {
    handler: AnnounceComplaintConfirmedHandler,
    event: complaintConfirmedEvent.of({ returnId: 2, orderId, customerUserId: 1, isOpenedByShop: false }),
    customer: { kind: 'complaint_confirmed', details: { code: 'KN2' } },
    alert: null,
  },
  {
    handler: AnnounceEvidenceRequestedHandler,
    event: evidenceRequestedEvent.of({ returnId: 2, orderId, customerUserId: 1, note: 'Quay lại hộp', dueAt: AT }),
    customer: { kind: 'complaint_evidence_requested', details: { request: 'Quay lại hộp', dueAt: AT } },
    alert: null,
  },
  {
    handler: AnnounceEvidenceAddedHandler,
    event: evidenceAddedEvent.of({ returnId: 2, orderId, customerUserId: 1, hasNote: true, addedAt: AT }),
    customer: null,
    alert: { kind: 'return_requested', title: expect.stringMatching(/^Khách đã gửi thêm bằng chứng/) as string },
  },
  {
    handler: AnnounceReturnReceivedHandler,
    event: returnReceivedEvent.of({ returnId: 2, orderId, customerUserId: 1, proposedRefundVnd: 400_000, note: null }),
    customer: { kind: 'order_return_received', details: { proposedRefundVnd: 400_000 } },
    alert: null,
  },
  {
    handler: AnnounceReturnRejectedHandler,
    event: returnRejectedEvent.of({ returnId: 2, orderId, customerUserId: 1, note: 'Quá hạn' }),
    customer: { kind: 'order_return_rejected', details: { reason: 'Quá hạn' } },
    alert: null,
  },
  {
    handler: AnnounceSupportOfferedHandler,
    event: supportOfferedEvent.of({
      returnId: 2,
      orderId,
      customerUserId: 1,
      version: 1,
      outcome: 'partial_refund',
      refundVnd: 100_000,
    }),
    customer: { kind: 'order_support_offered', details: { outcome: 'partial_refund', amountVnd: 100_000 } },
    alert: null,
  },
  {
    handler: AnnounceSupportCompletedHandler,
    event: supportCompletedEvent.of({
      returnId: 2,
      orderId,
      customerUserId: 1,
      version: 1,
      outcome: 'partial_refund',
      refundVnd: 100_000,
    }),
    customer: { kind: 'order_support_resolved', details: { amountVnd: 100_000 } },
    alert: null,
  },
  {
    handler: AnnounceSupportAnsweredHandler,
    event: supportAnsweredEvent.of({
      returnId: 2,
      orderId,
      customerUserId: 1,
      version: 1,
      outcome: 'partial_refund',
      refundVnd: 100_000,
      decision: 'rejected',
      hasNote: true,
    }),
    customer: null,
    alert: { kind: 'return_requested', title: 'Khách từ chối phương án cho khiếu nại KN2' },
  },
  {
    handler: AnnounceClaimChangedHandler,
    event: claimChangedEvent.of({ userId: 1, claimId: 42, status: 'approved', points: 45, tier: 'GOLD' }),
    customer: {
      kind: 'loyalty_claim',
      details: { reason: 'Tích điểm đơn hàng cũ #42 · Shop đã xác nhận và cộng 45 điểm. Bạn đã lên hạng GOLD.' },
    },
    alert: null,
  },
  {
    handler: AnnounceVoucherExpiringHandler,
    event: voucherExpiringEvent.of({
      couponId: 6,
      userId: 1,
      code: 'MU50',
      hours: 24,
      expiresAt: AT,
      discountPercent: 10,
      fixedAmountVnd: 0,
      maxDiscountVnd: 50_000,
      maxShippingVnd: null,
    }),
    customer: {
      kind: 'voucher_expiring',
      details: { code: 'MU50', hours: 24, description: 'Giảm 10%, tối đa 50.000 ₫' },
    },
    alert: null,
  },
];
const rows = (sql: string) => sequelize.query<object>(sql, { type: QueryTypes.SELECT });
const send = async ({ handler, event }: ICase): Promise<void> => {
  const sent = { id: randomUUID(), occurredAt: new Date(), ...event } as IDomainEvent<never>;
  await app.get(handler).handle(sent);
  // The queue delivers an event twice, and a module may publish it again.
  await app.get(handler).handle(sent);
};

it('tells the customer and staff about every step of a service, once', async () => {
  for (const step of cases()) {
    await sequelize.query(
      'TRUNCATE notifications.commerce_notification, notifications.admin_alert, notifications.admin_alert_seen',
    );
    await send(step);
    const { type } = step.event;
    const customers = await rows(
      'SELECT user_id AS "userId", kind, entity_id AS "entityId", details FROM notifications.commerce_notification',
    );
    expect(customers, type).toMatchObject(step.customer ? [{ userId: 1, ...step.customer }] : []);
    const alerts = await rows('SELECT kind, title, content FROM notifications.admin_alert');
    expect(alerts, type).toMatchObject(step.alert ? [step.alert] : []);
  }
});

it('leaves out the steps that have a notice of their own', async () => {
  const hold = { reservationId: 3, customerUserId: 1, eventId: 6, action: 'payment_confirmed' };
  const pawn = { requestId: 4, customerUserId: 1, version: 2, action: 'condition_case_resolved' };
  const none = { customer: null, alert: null };
  await send({ handler: AnnounceReservationChangedHandler, event: reservationChangedEvent.of(hold), ...none });
  await send({ handler: AnnouncePawnChangedHandler, event: pawnChangedEvent.of(pawn), ...none });
  expect(await rows('SELECT id FROM notifications.commerce_notification')).toEqual([]);
});

it('escapes what people wrote in the email', async () => {
  const [step] = cases().filter(({ handler }) => handler === AnnounceListingModeratedHandler);
  if (!step) throw new Error('No case.');
  const payload = { ...(step.event.payload as object), reason: '<a href="https://bad.example">Bấm</a>' };
  await send({ ...step, event: { ...step.event, payload } });
  expect(await rows("SELECT body FROM notifications.notification_delivery WHERE channel = 'email'")).toEqual([
    { body: expect.stringContaining('&lt;a href=') as string },
  ]);
});
