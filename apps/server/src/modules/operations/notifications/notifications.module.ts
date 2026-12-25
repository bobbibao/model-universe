import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SequelizeModule } from '@nestjs/sequelize';
import type { Env } from '#platform/config/env.schema.js';
import { MailModule } from '#platform/mail/mail.module.js';
import { IdentityModule } from '../../customers/identity/index.js';
import { OrdersModule } from '../../sales/orders/index.js';
import { RefundsModule } from '../../sales/refunds/index.js';
import { ShippingModule } from '../../sales/shipping/index.js';
import { AnnounceAdsStoppedHandler } from './application/event-handlers/announce-ads-stopped.handler.js';
import { AnnounceBuybackEvidenceRequestedHandler } from './application/event-handlers/announce-buyback-evidence-requested.handler.js';
import { AnnounceBuybackOfferedHandler } from './application/event-handlers/announce-buyback-offered.handler.js';
import { AnnounceBuybackReceivedHandler } from './application/event-handlers/announce-buyback-received.handler.js';
import { AnnounceConditionDecidedHandler } from './application/event-handlers/announce-condition-decided.handler.js';
import { AnnounceContactReceivedHandler } from './application/event-handlers/announce-contact-received.handler.js';
import { AnnounceGuaranteeAcceptedHandler } from './application/event-handlers/announce-guarantee-accepted.handler.js';
import { AnnounceGuaranteeTransferHandler } from './application/event-handlers/announce-guarantee-transfer.handler.js';
import { AnnounceIncidentHandler } from './application/event-handlers/announce-incident.handler.js';
import { AnnounceListingModeratedHandler } from './application/event-handlers/announce-listing-moderated.handler.js';
import { AnnounceListingSubmittedHandler } from './application/event-handlers/announce-listing-submitted.handler.js';
import { AnnounceListingWithdrawnHandler } from './application/event-handlers/announce-listing-withdrawn.handler.js';
import { AnnounceMeetingChangeHandler } from './application/event-handlers/announce-meeting-change.handler.js';
import { AnnounceMeetingConfirmedHandler } from './application/event-handlers/announce-meeting-confirmed.handler.js';
import { AnnounceOrderCancellationRejectedHandler } from './application/event-handlers/announce-order-cancellation-rejected.handler.js';
import { AnnounceOrderCancellationRequestedHandler } from './application/event-handlers/announce-order-cancellation-requested.handler.js';
import { AnnounceOrderCancelledHandler } from './application/event-handlers/announce-order-cancelled.handler.js';
import { AnnounceOrderDeliveredHandler } from './application/event-handlers/announce-order-delivered.handler.js';
import { AnnounceOrderHandedOverHandler } from './application/event-handlers/announce-order-handed-over.handler.js';
import { AnnounceOrderPlacedHandler } from './application/event-handlers/announce-order-placed.handler.js';
import { AnnounceOrderShippedHandler } from './application/event-handlers/announce-order-shipped.handler.js';
import { AnnounceParcelHeavierHandler } from './application/event-handlers/announce-parcel-heavier.handler.js';
import { AnnouncePartnerDecidedHandler } from './application/event-handlers/announce-partner-decided.handler.js';
import { AnnouncePartnerReviewHandler } from './application/event-handlers/announce-partner-review.handler.js';
import { AnnouncePawnChangedHandler } from './application/event-handlers/announce-pawn-changed.handler.js';
import { AnnouncePawnDueHandler } from './application/event-handlers/announce-pawn-due.handler.js';
import { AnnouncePaymentConfirmedHandler } from './application/event-handlers/announce-payment-confirmed.handler.js';
import { AnnouncePaymentProblemHandler } from './application/event-handlers/announce-payment-problem.handler.js';
import { AnnouncePointsEarnedHandler } from './application/event-handlers/announce-points-earned.handler.js';
import { AnnounceProductRestockedHandler } from './application/event-handlers/announce-product-restocked.handler.js';
import { AnnouncePromotionProblemsHandler } from './application/event-handlers/announce-promotion-problems.handler.js';
import { AnnounceRefundCompletedHandler } from './application/event-handlers/announce-refund-completed.handler.js';
import { AnnounceRefundDecidedHandler } from './application/event-handlers/announce-refund-decided.handler.js';
import { AnnounceRefundNeedsAttentionHandler } from './application/event-handlers/announce-refund-needs-attention.handler.js';
import { AnnounceRefundRequestedHandler } from './application/event-handlers/announce-refund-requested.handler.js';
import { AnnounceReservationChangedHandler } from './application/event-handlers/announce-reservation-changed.handler.js';
import { AnnounceReservationDeadlineHandler } from './application/event-handlers/announce-reservation-deadline.handler.js';
import { AnnounceReservationPaidHandler } from './application/event-handlers/announce-reservation-paid.handler.js';
import { AnnounceReservationPaymentUnallocatedHandler } from './application/event-handlers/announce-reservation-payment-unallocated.handler.js';
import { AnnounceReturnReceivedHandler } from './application/event-handlers/announce-return-received.handler.js';
import { AnnounceReturnRejectedHandler } from './application/event-handlers/announce-return-rejected.handler.js';
import { AnnounceReturnRequestedHandler } from './application/event-handlers/announce-return-requested.handler.js';
import { AnnounceReviewPostedHandler } from './application/event-handlers/announce-review-posted.handler.js';
import { AnnounceShipmentMovedHandler } from './application/event-handlers/announce-shipment-moved.handler.js';
import { AnnounceSupportAnsweredHandler } from './application/event-handlers/announce-support-answered.handler.js';
import { AnnounceSupportCompletedHandler } from './application/event-handlers/announce-support-completed.handler.js';
import { AnnounceSupportOfferedHandler } from './application/event-handlers/announce-support-offered.handler.js';
import { AnnounceTradeInEvidenceHandler } from './application/event-handlers/announce-trade-in-evidence.handler.js';
import { AnnounceTradeInRequestedHandler } from './application/event-handlers/announce-trade-in-requested.handler.js';
import { AnnounceVoucherExpiringHandler } from './application/event-handlers/announce-voucher-expiring.handler.js';
import { AnnounceWaybillBookedHandler } from './application/event-handlers/announce-waybill-booked.handler.js';
import { AnnounceWaybillFailedHandler } from './application/event-handlers/announce-waybill-failed.handler.js';
import { ADMIN_ALERT_REPOSITORY } from './application/ports/admin-alert.repository.interface.js';
import { ADMIN_NOTICE_REPOSITORY } from './application/ports/admin-notice.repository.interface.js';
import { CHAT_NOTIFIER } from './application/ports/chat-notifier.interface.js';
import { CUSTOMER_NOTICE_REPOSITORY } from './application/ports/customer-notice.repository.interface.js';
import { DELIVERY_REPOSITORY } from './application/ports/delivery.repository.interface.js';
import { NOTICE_PREFERENCE_REPOSITORY } from './application/ports/notice-preference.repository.interface.js';
import { type INotificationOptions, NOTIFICATION_OPTIONS } from './application/ports/notification-options.interface.js';
import { PUSH_SENDER } from './application/ports/push-sender.interface.js';
import { PUSH_SUBSCRIPTION_REPOSITORY } from './application/ports/push-subscription.repository.interface.js';
import { TELEGRAM_GROUP_REPOSITORY } from './application/ports/telegram-group.repository.interface.js';
import { Announcer } from './application/services/announcer.js';
import { DeliveriesService } from './application/services/deliveries.service.js';
import { InboxService } from './application/services/inbox.service.js';
import { LiveNoticesService } from './application/services/live-notices.service.js';
import { NoticesService } from './application/services/notices.service.js';
import { PreferencesService } from './application/services/preferences.service.js';
import { RemindersService } from './application/services/reminders.service.js';
import { TelegramGroupsService } from './application/services/telegram-groups.service.js';
import { AdminAlertModel } from './infrastructure/persistence/admin-alert.model.js';
import { AdminNoticeModel } from './infrastructure/persistence/admin-notice.model.js';
import { CustomerNoticeModel } from './infrastructure/persistence/customer-notice.model.js';
import { DeliveryModel } from './infrastructure/persistence/delivery.model.js';
import { NoticePreferenceModel } from './infrastructure/persistence/notice-preference.model.js';
import { PushSubscriptionModel } from './infrastructure/persistence/push-subscription.model.js';
import { SequelizeAdminAlertRepository } from './infrastructure/persistence/sequelize-admin-alert.repository.js';
import { SequelizeAdminNoticeRepository } from './infrastructure/persistence/sequelize-admin-notice.repository.js';
import { SequelizeCustomerNoticeRepository } from './infrastructure/persistence/sequelize-customer-notice.repository.js';
import { SequelizeDeliveryRepository } from './infrastructure/persistence/sequelize-delivery.repository.js';
import { SequelizeNoticePreferenceRepository } from './infrastructure/persistence/sequelize-notice-preference.repository.js';
import { SequelizePushSubscriptionRepository } from './infrastructure/persistence/sequelize-push-subscription.repository.js';
import { SequelizeTelegramGroupRepository } from './infrastructure/persistence/sequelize-telegram-group.repository.js';
import { TelegramGroupModel } from './infrastructure/persistence/telegram-group.model.js';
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
    { provide: ADMIN_ALERT_REPOSITORY, useClass: SequelizeAdminAlertRepository },
    { provide: ADMIN_NOTICE_REPOSITORY, useClass: SequelizeAdminNoticeRepository },
    { provide: CUSTOMER_NOTICE_REPOSITORY, useClass: SequelizeCustomerNoticeRepository },
    { provide: DELIVERY_REPOSITORY, useClass: SequelizeDeliveryRepository },
    { provide: NOTICE_PREFERENCE_REPOSITORY, useClass: SequelizeNoticePreferenceRepository },
    { provide: PUSH_SUBSCRIPTION_REPOSITORY, useClass: SequelizePushSubscriptionRepository },
    { provide: TELEGRAM_GROUP_REPOSITORY, useClass: SequelizeTelegramGroupRepository },
    {
      provide: NOTIFICATION_OPTIONS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): INotificationOptions => ({
        shopUrl: config.get('SHOP_PUBLIC_URL', { infer: true }),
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
    TelegramGroupsService,
  ],
  exports: [NotificationsFacade],
})
export class NotificationsModule {}
