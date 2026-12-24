import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { MailModule } from '#platform/mail/mail.module.js';
import { IdentityModule } from '../../customers/identity/index.js';
import { OrdersModule } from '../../sales/orders/index.js';
import { RefundsModule } from '../../sales/refunds/index.js';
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
import { AnnounceOrderCancellationRejectedHandler } from './event-handlers/announce-order-cancellation-rejected.handler.js';
import { AnnounceOrderCancellationRequestedHandler } from './event-handlers/announce-order-cancellation-requested.handler.js';
import { AnnounceOrderCancelledHandler } from './event-handlers/announce-order-cancelled.handler.js';
import { AnnounceOrderPlacedHandler } from './event-handlers/announce-order-placed.handler.js';
import { AnnouncePointsEarnedHandler } from './event-handlers/announce-points-earned.handler.js';
import { AnnouncePromotionProblemsHandler } from './event-handlers/announce-promotion-problems.handler.js';
import { InboxService } from './inbox.service.js';
import { NoticesController } from './notices.controller.js';
import { NoticesService } from './notices.service.js';
import { NotificationsFacade } from './notifications.facade.js';
import { TelegramGroupModel } from './telegram-group.model.js';
import { TelegramGroupsService } from './telegram-groups.service.js';
import { TelegramNotifier } from './telegram.notifier.js';

@Module({
  imports: [
    IdentityModule,
    MailModule,
    OrdersModule,
    RefundsModule,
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
    AnnounceOrderCancellationRejectedHandler,
    AnnounceOrderCancellationRequestedHandler,
    AnnounceOrderCancelledHandler,
    AnnounceOrderPlacedHandler,
    AnnouncePointsEarnedHandler,
    AnnouncePromotionProblemsHandler,
    Announcer,
    DeliveriesService,
    InboxService,
    NoticesService,
    NotificationsFacade,
    TelegramGroupsService,
  ],
  exports: [NotificationsFacade],
})
export class NotificationsModule {}
