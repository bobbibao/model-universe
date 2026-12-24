import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { MailModule } from '#platform/mail/mail.module.js';
import { IdentityModule } from '../../customers/identity/index.js';
import { OrdersModule } from '../../sales/orders/index.js';
import { RefundsModule } from '../../sales/refunds/index.js';
import { ShippingModule } from '../../sales/shipping/index.js';
import { AdminAlertModel } from './admin-alert.model.js';
import { AdminNoticeModel } from './admin-notice.model.js';
import { AdminNotificationsController } from './admin-notifications.controller.js';
import { Announcer } from './announcer.js';
import { CHAT_NOTIFIER } from './chat-notifier.interface.js';
import { CustomerNoticeModel } from './customer-notice.model.js';
import { DeliveriesService } from './deliveries.service.js';
import { DeliveryModel } from './delivery.model.js';
import { AnnounceAdsStoppedHandler } from './event-handlers/announce-ads-stopped.handler.js';
import { AnnounceIncidentHandler } from './event-handlers/announce-incident.handler.js';
import { AnnounceMeetingChangeHandler } from './event-handlers/announce-meeting-change.handler.js';
import { AnnounceMeetingConfirmedHandler } from './event-handlers/announce-meeting-confirmed.handler.js';
import { AnnounceOrderHandedOverHandler } from './event-handlers/announce-order-handed-over.handler.js';
import { AnnounceOrderCancellationRejectedHandler } from './event-handlers/announce-order-cancellation-rejected.handler.js';
import { AnnounceOrderCancellationRequestedHandler } from './event-handlers/announce-order-cancellation-requested.handler.js';
import { AnnounceOrderCancelledHandler } from './event-handlers/announce-order-cancelled.handler.js';
import { AnnounceOrderDeliveredHandler } from './event-handlers/announce-order-delivered.handler.js';
import { AnnounceOrderPlacedHandler } from './event-handlers/announce-order-placed.handler.js';
import { AnnounceOrderShippedHandler } from './event-handlers/announce-order-shipped.handler.js';
import { AnnounceParcelHeavierHandler } from './event-handlers/announce-parcel-heavier.handler.js';
import { AnnouncePaymentConfirmedHandler } from './event-handlers/announce-payment-confirmed.handler.js';
import { AnnouncePaymentProblemHandler } from './event-handlers/announce-payment-problem.handler.js';
import { AnnouncePointsEarnedHandler } from './event-handlers/announce-points-earned.handler.js';
import { AnnouncePromotionProblemsHandler } from './event-handlers/announce-promotion-problems.handler.js';
import { AnnounceRefundCompletedHandler } from './event-handlers/announce-refund-completed.handler.js';
import { AnnounceRefundDecidedHandler } from './event-handlers/announce-refund-decided.handler.js';
import { AnnounceRefundNeedsAttentionHandler } from './event-handlers/announce-refund-needs-attention.handler.js';
import { AnnounceRefundRequestedHandler } from './event-handlers/announce-refund-requested.handler.js';
import { AnnounceShipmentMovedHandler } from './event-handlers/announce-shipment-moved.handler.js';
import { AnnounceWaybillBookedHandler } from './event-handlers/announce-waybill-booked.handler.js';
import { AnnounceWaybillFailedHandler } from './event-handlers/announce-waybill-failed.handler.js';
import { InboxService } from './inbox.service.js';
import { NoticesController } from './notices.controller.js';
import { NoticesService } from './notices.service.js';
import { NotificationsFacade } from './notifications.facade.js';
import { RemindersService } from './reminders.service.js';
import { TelegramGroupModel } from './telegram-group.model.js';
import { TelegramGroupsService } from './telegram-groups.service.js';
import { TelegramNotifier } from './telegram.notifier.js';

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
      TelegramGroupModel,
    ]),
  ],
  controllers: [NoticesController, AdminNotificationsController],
  providers: [
    { provide: CHAT_NOTIFIER, useClass: TelegramNotifier },
    AnnounceAdsStoppedHandler,
    AnnounceIncidentHandler,
    AnnounceMeetingChangeHandler,
    AnnounceMeetingConfirmedHandler,
    AnnounceOrderHandedOverHandler,
    AnnounceOrderCancellationRejectedHandler,
    AnnounceOrderCancellationRequestedHandler,
    AnnounceOrderCancelledHandler,
    AnnounceOrderDeliveredHandler,
    AnnounceOrderPlacedHandler,
    AnnounceOrderShippedHandler,
    AnnounceParcelHeavierHandler,
    AnnouncePaymentConfirmedHandler,
    AnnouncePaymentProblemHandler,
    AnnouncePointsEarnedHandler,
    AnnouncePromotionProblemsHandler,
    AnnounceRefundCompletedHandler,
    AnnounceRefundDecidedHandler,
    AnnounceRefundNeedsAttentionHandler,
    AnnounceRefundRequestedHandler,
    AnnounceShipmentMovedHandler,
    AnnounceWaybillBookedHandler,
    AnnounceWaybillFailedHandler,
    Announcer,
    DeliveriesService,
    InboxService,
    NoticesService,
    NotificationsFacade,
    RemindersService,
    TelegramGroupsService,
  ],
  exports: [NotificationsFacade],
})
export class NotificationsModule {}
