import { Body, Controller, Get, HttpCode, type MessageEvent, Param, Put, Query, Sse } from '@nestjs/common';
import { ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import type { Observable } from 'rxjs';
import type { IPage } from '#common/application/page.interface.js';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { permissionRefusal } from '#platform/auth/permissions.js';
import { idSchema } from '#platform/http/request.schema.js';
import { DeliveriesService, type IDeliveryView } from '../../application/deliveries/deliveries.service.js';
import {
  type IAdminNoticeView,
  type IAlertPage,
  type IAlertView,
  InboxService,
  type ILiveAlerts,
  type IOrderMessages,
} from '../../application/notices/inbox.service.js';
import { LiveNoticesService } from '../../application/notices/live-notices.service.js';
import {
  adminNoticePageResponseSchema,
  alertPageResponseSchema,
  alertResponseSchema,
  deliveryPageResponseSchema,
  deliveryResponseSchema,
  type ListAlertsDto,
  listAlertsSchema,
  type ListDeliveriesDto,
  listDeliveriesSchema,
  liveAlertsResponseSchema,
  type LiveDto,
  liveSchema,
  liveStaffNewsSchema,
  type MarkSeenDto,
  markSeenSchema,
  orderMessagesResponseSchema,
  type PageQueryDto,
  pageQuerySchema,
} from '../dto/notification.dto.js';

/** The addresses of customers and admins. */
const maySeeRecipients = (actor: IActor): boolean => permissionRefusal(actor, 'notifications:manage') === null;

/** Staff read the alerts; an admin settles them and follows the messages, which name customers. */
@ApiTags('notifications')
@Controller({ path: 'admin/notifications', version: '1' })
export class AdminNotificationsController {
  constructor(
    private readonly inbox: InboxService,
    private readonly deliveries: DeliveriesService,
    private readonly live: LiveNoticesService,
  ) {}

  @Get('alerts')
  @RequirePermission('notifications:read')
  @ApiOperation({ summary: 'What staff have to look at, the latest first, and whether its messages went out' })
  @ApiOkResponse({ standardSchema: alertPageResponseSchema })
  listAlerts(
    @Query({ schema: listAlertsSchema }) filter: ListAlertsDto,
    @CurrentActor() actor: IActor,
  ): Promise<IAlertPage> {
    return this.inbox.listAlerts(filter, { userId: actor.userId, canSeeRecipients: maySeeRecipients(actor) });
  }

  @Get('alerts/live')
  @RequirePermission('notifications:read')
  @ApiOperation({ summary: 'New alerts about orders since the one the page showed last' })
  @ApiOkResponse({ standardSchema: liveAlertsResponseSchema })
  listLiveAlerts(@Query({ schema: liveSchema }) { after }: LiveDto): Promise<ILiveAlerts> {
    return this.inbox.listLiveAlerts(after);
  }

  @Sse('alerts/stream')
  @RequirePermission('notifications:read')
  @ApiOperation({ summary: 'What this person has not seen yet and how much is open, again whenever it changes' })
  @ApiProduces('text/event-stream')
  @ApiOkResponse({ standardSchema: liveStaffNewsSchema })
  streamAlerts(@CurrentActor() { userId }: IActor): Observable<MessageEvent> {
    return this.live.stream({
      inbox: 'staff',
      userId,
      read: () => this.inbox.readStaffNews(userId),
      recheckMs: 60_000,
    });
  }

  @Put('alerts/seen')
  @HttpCode(204)
  @RequirePermission('notifications:read')
  @ApiOperation({ summary: 'This person looked at these alerts, or at all up to one; their work still waits' })
  @ApiNoContentResponse()
  markSeen(@Body({ schema: markSeenSchema }) seen: MarkSeenDto, @CurrentActor() { userId }: IActor): Promise<void> {
    return this.inbox.markSeen(userId, seen);
  }

  @Put('alerts/:alertId/resolution')
  @RequirePermission('notifications:manage')
  @ApiOperation({ summary: 'Somebody took care of the alert' })
  @ApiOkResponse({ standardSchema: alertResponseSchema })
  resolve(
    @Param('alertId', { schema: idSchema }) alertId: number,
    @CurrentActor() { userId }: IActor,
  ): Promise<IAlertView> {
    return this.inbox.resolveAlert(alertId, userId);
  }

  @Get('orders/:orderId')
  @RequirePermission('notifications:read')
  @ApiOperation({ summary: 'What staff and the customer heard about an order' })
  @ApiOkResponse({ standardSchema: orderMessagesResponseSchema })
  listOfOrder(
    @Param('orderId', { schema: idSchema }) orderId: number,
    @CurrentActor() actor: IActor,
  ): Promise<IOrderMessages> {
    return this.inbox.listOfOrder(orderId, maySeeRecipients(actor));
  }

  @Get('notices')
  @RequirePermission('notifications:manage')
  @ApiOperation({ summary: 'What the agent and the ads did, also when nobody got a message about it' })
  @ApiOkResponse({ standardSchema: adminNoticePageResponseSchema })
  listNotices(@Query({ schema: pageQuerySchema }) page: PageQueryDto): Promise<IPage<IAdminNoticeView>> {
    return this.inbox.listAdminNotices(page);
  }

  @Get('deliveries')
  @RequirePermission('notifications:manage')
  @ApiOperation({ summary: 'Emails and Telegram messages, for example those that failed' })
  @ApiOkResponse({ standardSchema: deliveryPageResponseSchema })
  listDeliveries(@Query({ schema: listDeliveriesSchema }) filter: ListDeliveriesDto): Promise<IPage<IDeliveryView>> {
    return this.deliveries.list(filter);
  }

  @Put('deliveries/:deliveryId/retry')
  @RequirePermission('notifications:manage')
  @ApiOperation({ summary: 'Send a message again that did not go out' })
  @ApiOkResponse({ standardSchema: deliveryResponseSchema })
  retry(
    @Param('deliveryId', { schema: idSchema }) deliveryId: number,
    @CurrentActor() { userId }: IActor,
  ): Promise<IDeliveryView> {
    return this.deliveries.retry(deliveryId, userId);
  }
}
