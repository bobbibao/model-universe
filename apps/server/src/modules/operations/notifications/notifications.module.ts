import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SequelizeModule } from '@nestjs/sequelize';
import type { Env } from '#platform/config/env.schema.js';
import { MailModule } from '#platform/mail/mail.module.js';
import { IdentityModule } from '../../customers/identity/index.js';
import { OrdersModule } from '../../sales/orders/index.js';
import { RefundsModule } from '../../sales/refunds/index.js';
import { ShippingModule } from '../../sales/shipping/index.js';
import { AnnounceConnectionAllowedHandler } from './application/announcements/operations/announce-connection-allowed.handler.js';
import { AnnounceAdsStoppedHandler } from './application/announcements/operations/announce-ads-stopped.handler.js';
import { AnnounceBuybackEvidenceRequestedHandler } from './application/announcements/trade-in/announce-buyback-evidence-requested.handler.js';
import { AnnounceBuybackOfferedHandler } from './application/announcements/trade-in/announce-buyback-offered.handler.js';
import { AnnounceBuybackReceivedHandler } from './application/announcements/trade-in/announce-buyback-received.handler.js';
import { AnnounceConditionDecidedHandler } from './application/announcements/trade-in/announce-condition-decided.handler.js';
import { AnnounceContactReceivedHandler } from './application/announcements/customers/announce-contact-received.handler.js';
import { AnnounceGuaranteeAcceptedHandler } from './application/announcements/partners/announce-guarantee-accepted.handler.js';
import { AnnounceGuaranteeTransferHandler } from './application/announcements/partners/announce-guarantee-transfer.handler.js';
import { AnnounceIncidentHandler } from './application/announcements/operations/announce-incident.handler.js';
import { AnnounceListingModeratedHandler } from './application/announcements/partners/announce-listing-moderated.handler.js';
import { AnnounceListingSubmittedHandler } from './application/announcements/partners/announce-listing-submitted.handler.js';
import { AnnounceListingWithdrawnHandler } from './application/announcements/partners/announce-listing-withdrawn.handler.js';
import { AnnounceMeetingChangeHandler } from './application/announcements/meetings/announce-meeting-change.handler.js';
import { AnnounceMeetingConfirmedHandler } from './application/announcements/meetings/announce-meeting-confirmed.handler.js';
import { AnnounceOrderCancellationRejectedHandler } from './application/announcements/orders/announce-order-cancellation-rejected.handler.js';
import { AnnounceOrderCancellationRequestedHandler } from './application/announcements/orders/announce-order-cancellation-requested.handler.js';
import { AnnounceOrderCancelledHandler } from './application/announcements/orders/announce-order-cancelled.handler.js';
import { AnnounceOrderDeliveredHandler } from './application/announcements/shipping/announce-order-delivered.handler.js';
import { AnnounceOrderHandedOverHandler } from './application/announcements/shipping/announce-order-handed-over.handler.js';
import { AnnounceOrderPlacedHandler } from './application/announcements/orders/announce-order-placed.handler.js';
import { AnnounceOrderShippedHandler } from './application/announcements/shipping/announce-order-shipped.handler.js';
import { AnnounceParcelHeavierHandler } from './application/announcements/shipping/announce-parcel-heavier.handler.js';
import { AnnouncePartnerDecidedHandler } from './application/announcements/partners/announce-partner-decided.handler.js';
import { AnnouncePartnerReviewHandler } from './application/announcements/partners/announce-partner-review.handler.js';
import { AnnouncePawnChangedHandler } from './application/announcements/trade-in/announce-pawn-changed.handler.js';
import { AnnouncePawnDueHandler } from './application/announcements/trade-in/announce-pawn-due.handler.js';
import { AnnouncePaymentConfirmedHandler } from './application/announcements/payments/announce-payment-confirmed.handler.js';
import { AnnouncePaymentProblemHandler } from './application/announcements/payments/announce-payment-problem.handler.js';
import { AnnounceClaimChangedHandler } from './application/announcements/customers/announce-claim-changed.handler.js';
import { AnnouncePointsEarnedHandler } from './application/announcements/customers/announce-points-earned.handler.js';
import { AnnounceProductRestockedHandler } from './application/announcements/customers/announce-product-restocked.handler.js';
import { AnnouncePromotionProblemsHandler } from './application/announcements/customers/announce-promotion-problems.handler.js';
import { AnnounceRefundCompletedHandler } from './application/announcements/refunds/announce-refund-completed.handler.js';
import { AnnounceRefundDecidedHandler } from './application/announcements/refunds/announce-refund-decided.handler.js';
import { AnnounceRefundNeedsAttentionHandler } from './application/announcements/refunds/announce-refund-needs-attention.handler.js';
import { AnnounceRefundRequestedHandler } from './application/announcements/refunds/announce-refund-requested.handler.js';
import { AnnounceReservationChangedHandler } from './application/announcements/reservations/announce-reservation-changed.handler.js';
import { AnnounceReservationDeadlineHandler } from './application/announcements/reservations/announce-reservation-deadline.handler.js';
import { AnnounceReservationPaidHandler } from './application/announcements/reservations/announce-reservation-paid.handler.js';
import { AnnounceReservationPaymentUnallocatedHandler } from './application/announcements/reservations/announce-reservation-payment-unallocated.handler.js';
import { AnnounceComplaintConfirmedHandler } from './application/announcements/returns/announce-complaint-confirmed.handler.js';
import { AnnounceEvidenceAddedHandler } from './application/announcements/returns/announce-evidence-added.handler.js';
import { AnnounceEvidenceRequestedHandler } from './application/announcements/returns/announce-evidence-requested.handler.js';
import { AnnounceReturnReceivedHandler } from './application/announcements/returns/announce-return-received.handler.js';
import { AnnounceReturnRejectedHandler } from './application/announcements/returns/announce-return-rejected.handler.js';
import { AnnounceReturnRequestedHandler } from './application/announcements/returns/announce-return-requested.handler.js';
import { AnnounceReviewPostedHandler } from './application/announcements/customers/announce-review-posted.handler.js';
import { AnnounceShipmentMovedHandler } from './application/announcements/shipping/announce-shipment-moved.handler.js';
import { AnnounceSupportAnsweredHandler } from './application/announcements/returns/announce-support-answered.handler.js';
import { AnnounceSupportCompletedHandler } from './application/announcements/returns/announce-support-completed.handler.js';
import { AnnounceSupportOfferedHandler } from './application/announcements/returns/announce-support-offered.handler.js';
import { AnnounceTradeInEvidenceHandler } from './application/announcements/trade-in/announce-trade-in-evidence.handler.js';
import { AnnounceTradeInRequestedHandler } from './application/announcements/trade-in/announce-trade-in-requested.handler.js';
import { AnnounceVoucherExpiringHandler } from './application/announcements/customers/announce-voucher-expiring.handler.js';
import { AnnounceWaybillBookedHandler } from './application/announcements/shipping/announce-waybill-booked.handler.js';
import { AnnounceWaybillFailedHandler } from './application/announcements/shipping/announce-waybill-failed.handler.js';
import { ADMIN_ALERT_REPOSITORY } from './application/notices/admin-alert.repository.interface.js';
import { ADMIN_NOTICE_REPOSITORY } from './application/notices/admin-notice.repository.interface.js';
import { CHAT_NOTIFIER } from './application/deliveries/chat-notifier.interface.js';
import { CUSTOMER_NOTICE_REPOSITORY } from './application/notices/customer-notice.repository.interface.js';
import { DELIVERY_REPOSITORY } from './application/deliveries/delivery.repository.interface.js';
import { NOTICE_PREFERENCE_REPOSITORY } from './application/notices/notice-preference.repository.interface.js';
import {
  type INotificationOptions,
  NOTIFICATION_OPTIONS,
} from './application/announcements/notification-options.interface.js';
import { PUSH_SENDER } from './application/deliveries/push-sender.interface.js';
import { PUSH_SUBSCRIPTION_REPOSITORY } from './application/deliveries/push-subscription.repository.interface.js';
import { TELEGRAM_GROUP_REPOSITORY } from './application/deliveries/telegram-group.repository.interface.js';
import { Announcer } from './application/announcements/announcer.js';
import { DeliveriesService } from './application/deliveries/deliveries.service.js';
import { SystemReadersService } from './application/notices/system-readers.service.js';
import { InboxService } from './application/notices/inbox.service.js';
import { LiveNoticesService } from './application/notices/live-notices.service.js';
import { NoticesService } from './application/notices/notices.service.js';
import { PreferencesService } from './application/notices/preferences.service.js';
import { RemindersService } from './application/announcements/reminders.service.js';
import { TelegramGroupsService } from './application/deliveries/telegram-groups.service.js';
import { AdminAlertModel } from './infrastructure/persistence/notices/admin-alert.model.js';
import { AdminNoticeModel } from './infrastructure/persistence/notices/admin-notice.model.js';
import { CustomerNoticeModel } from './infrastructure/persistence/notices/customer-notice.model.js';
import { DeliveryModel } from './infrastructure/persistence/deliveries/delivery.model.js';
import { NoticePreferenceModel } from './infrastructure/persistence/notices/notice-preference.model.js';
import { PushSubscriptionModel } from './infrastructure/persistence/deliveries/push-subscription.model.js';
import { AdminAlertRepository } from './infrastructure/persistence/notices/admin-alert.repository.js';
import { AdminNoticeRepository } from './infrastructure/persistence/notices/admin-notice.repository.js';
import { CustomerNoticeRepository } from './infrastructure/persistence/notices/customer-notice.repository.js';
import { DeliveryRepository } from './infrastructure/persistence/deliveries/delivery.repository.js';
import { NoticePreferenceRepository } from './infrastructure/persistence/notices/notice-preference.repository.js';
import { PushSubscriptionRepository } from './infrastructure/persistence/deliveries/push-subscription.repository.js';
import { TelegramGroupRepository } from './infrastructure/persistence/deliveries/telegram-group.repository.js';
import { TelegramGroupModel } from './infrastructure/persistence/deliveries/telegram-group.model.js';
import { CHAT_OF_TOPIC } from './infrastructure/telegram/telegram-chats.js';
import { TelegramNotifier } from './infrastructure/telegram/telegram.notifier.js';
import { WebPushSender } from './infrastructure/web-push/web-push.sender.js';
import { NotificationsFacade } from './notifications.facade.js';
import { AdminNotificationsController } from './presentation/admin/admin-notifications.controller.js';
import { NoticesController } from './presentation/customer/notices.controller.js';

@Module({
  imports: [
    IdentityModule,
    MailModule,
    OrdersModule,
    RefundsModule,
    ShippingModule,
    SequelizeModule.forFeature([
      AdminAlertModel,
      AdminNoticeModel,
      CustomerNoticeModel,
      DeliveryModel,
      NoticePreferenceModel,
      PushSubscriptionModel,
      TelegramGroupModel,
    ]),
  ],
  controllers: [NoticesController, AdminNotificationsController],
  providers: [
    { provide: CHAT_NOTIFIER, useClass: TelegramNotifier },
    { provide: PUSH_SENDER, useClass: WebPushSender },
    { provide: ADMIN_ALERT_REPOSITORY, useClass: AdminAlertRepository },
    { provide: ADMIN_NOTICE_REPOSITORY, useClass: AdminNoticeRepository },
    { provide: CUSTOMER_NOTICE_REPOSITORY, useClass: CustomerNoticeRepository },
    { provide: DELIVERY_REPOSITORY, useClass: DeliveryRepository },
    { provide: NOTICE_PREFERENCE_REPOSITORY, useClass: NoticePreferenceRepository },
    { provide: PUSH_SUBSCRIPTION_REPOSITORY, useClass: PushSubscriptionRepository },
    { provide: TELEGRAM_GROUP_REPOSITORY, useClass: TelegramGroupRepository },
    {
      provide: NOTIFICATION_OPTIONS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): INotificationOptions => ({
        shopUrl: config.get('SHOP_PUBLIC_URL', { infer: true }),
        adminUrl: config.get('ADMIN_PUBLIC_URL', { infer: true }),
        ownerEmail: config.get('ADMIN_EMAIL', { infer: true }),
        mainChatId: config.get('TELEGRAM_CHAT_ID', { infer: true }),
        chatIds: {
          orders: config.get(CHAT_OF_TOPIC.orders, { infer: true }),
          shipping: config.get(CHAT_OF_TOPIC.shipping, { infer: true }),
          payments: config.get(CHAT_OF_TOPIC.payments, { infer: true }),
          requests: config.get(CHAT_OF_TOPIC.requests, { infer: true }),
          system: config.get(CHAT_OF_TOPIC.system, { infer: true }),
        },
        redisUrl: config.get('REDIS_URL', { infer: true }),
      }),
    },
    AnnounceAdsStoppedHandler,
    AnnounceConnectionAllowedHandler,
    AnnounceBuybackEvidenceRequestedHandler,
    AnnounceBuybackOfferedHandler,
    AnnounceBuybackReceivedHandler,
    AnnounceConditionDecidedHandler,
    AnnounceGuaranteeAcceptedHandler,
    AnnounceGuaranteeTransferHandler,
    AnnounceIncidentHandler,
    AnnounceListingModeratedHandler,
    AnnounceContactReceivedHandler,
    AnnounceProductRestockedHandler,
    AnnounceReviewPostedHandler,
    AnnounceListingSubmittedHandler,
    AnnounceListingWithdrawnHandler,
    AnnounceMeetingChangeHandler,
    AnnounceMeetingConfirmedHandler,
    AnnounceOrderCancellationRejectedHandler,
    AnnounceOrderCancellationRequestedHandler,
    AnnounceOrderCancelledHandler,
    AnnounceOrderDeliveredHandler,
    AnnounceOrderHandedOverHandler,
    AnnounceOrderPlacedHandler,
    AnnounceOrderShippedHandler,
    AnnounceParcelHeavierHandler,
    AnnouncePartnerDecidedHandler,
    AnnouncePartnerReviewHandler,
    AnnouncePawnChangedHandler,
    AnnouncePawnDueHandler,
    AnnouncePaymentConfirmedHandler,
    AnnouncePaymentProblemHandler,
    AnnounceClaimChangedHandler,
    AnnouncePointsEarnedHandler,
    AnnouncePromotionProblemsHandler,
    AnnounceRefundCompletedHandler,
    AnnounceRefundDecidedHandler,
    AnnounceRefundNeedsAttentionHandler,
    AnnounceRefundRequestedHandler,
    AnnounceReservationChangedHandler,
    AnnounceReservationDeadlineHandler,
    AnnounceReservationPaidHandler,
    AnnounceReservationPaymentUnallocatedHandler,
    AnnounceComplaintConfirmedHandler,
    AnnounceEvidenceAddedHandler,
    AnnounceEvidenceRequestedHandler,
    AnnounceReturnReceivedHandler,
    AnnounceReturnRejectedHandler,
    AnnounceReturnRequestedHandler,
    AnnounceShipmentMovedHandler,
    AnnounceSupportAnsweredHandler,
    AnnounceSupportCompletedHandler,
    AnnounceSupportOfferedHandler,
    AnnounceTradeInEvidenceHandler,
    AnnounceTradeInRequestedHandler,
    AnnounceVoucherExpiringHandler,
    AnnounceWaybillBookedHandler,
    AnnounceWaybillFailedHandler,
    Announcer,
    DeliveriesService,
    InboxService,
    LiveNoticesService,
    NoticesService,
    NotificationsFacade,
    PreferencesService,
    RemindersService,
    SystemReadersService,
    TelegramGroupsService,
  ],
  exports: [NotificationsFacade],
})
export class NotificationsModule {}
