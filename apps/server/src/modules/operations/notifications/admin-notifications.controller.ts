import { Controller, Get, Param, Put, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { IPage } from '#common/application/page.interface.js';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import { DeliveriesService } from './deliveries.service.js';
import { InboxService } from './inbox.service.js';
import {
  type AdminNoticeDto,
  adminNoticePageResponseSchema,
  type AlertDto,
  alertPageResponseSchema,
  alertResponseSchema,
  type DeliveryDto,
  deliveryPageResponseSchema,
  deliveryResponseSchema,
  type ListAlertsDto,
  listAlertsSchema,
  type ListDeliveriesDto,
  listDeliveriesSchema,
  type LiveAlertsDto,
  type LiveAlertsResponseDto,
  liveAlertsResponseSchema,
  liveAlertsSchema,
  type OrderMessagesDto,
  orderMessagesResponseSchema,
  type PageQueryDto,
  pageQuerySchema,
} from './notification.dto.js';

/** Staff read the alerts; an admin settles them and follows the messages, which name customers. */
@ApiTags('notifications')
@Controller({ path: 'admin/notifications', version: '1' })
export class AdminNotificationsController {
  constructor(
    private readonly inbox: InboxService,
    private readonly deliveries: DeliveriesService,
  ) {}

  @Get('alerts')
  @RequirePermission('notifications:read')
  @ApiOperation({ summary: 'What staff have to look at, the latest first, and whether its messages went out' })
  @ApiOkResponse({ standardSchema: alertPageResponseSchema })
  listAlerts(@Query({ schema: listAlertsSchema }) filter: ListAlertsDto): Promise<IPage<AlertDto>> {
    return this.inbox.listAlerts(filter);
  }

  @Get('alerts/live')
  @RequirePermission('notifications:read')
  @ApiOperation({ summary: 'New alerts about orders since the one the page showed last' })
  @ApiOkResponse({ standardSchema: liveAlertsResponseSchema })
  listLiveAlerts(@Query({ schema: liveAlertsSchema }) { after }: LiveAlertsDto): Promise<LiveAlertsResponseDto> {
    return this.inbox.listLiveAlerts(after);
  }

  @Put('alerts/:alertId/resolution')
  @RequirePermission('notifications:manage')
  @ApiOperation({ summary: 'Somebody took care of the alert' })
  @ApiOkResponse({ standardSchema: alertResponseSchema })
  resolve(
    @Param('alertId', { schema: idSchema }) alertId: number,
    @CurrentActor() { userId }: IActor,
  ): Promise<AlertDto> {
    return this.inbox.resolveAlert(alertId, userId);
  }

  @Get('orders/:orderId')
  @RequirePermission('notifications:read')
  @ApiOperation({ summary: 'What staff and the customer heard about an order' })
  @ApiOkResponse({ standardSchema: orderMessagesResponseSchema })
  listOfOrder(@Param('orderId', { schema: idSchema }) orderId: number): Promise<OrderMessagesDto> {
    return this.inbox.listOfOrder(orderId);
  }

  @Get('notices')
  @RequirePermission('notifications:manage')
  @ApiOperation({ summary: 'What the agent and the ads did, also when nobody got a message about it' })
  @ApiOkResponse({ standardSchema: adminNoticePageResponseSchema })
  listNotices(@Query({ schema: pageQuerySchema }) page: PageQueryDto): Promise<IPage<AdminNoticeDto>> {
    return this.inbox.listAdminNotices(page);
  }

  @Get('deliveries')
  @RequirePermission('notifications:manage')
  @ApiOperation({ summary: 'Emails and Telegram messages, for example those that failed' })
  @ApiOkResponse({ standardSchema: deliveryPageResponseSchema })
  listDeliveries(@Query({ schema: listDeliveriesSchema }) filter: ListDeliveriesDto): Promise<IPage<DeliveryDto>> {
    return this.deliveries.list(filter);
  }

  @Put('deliveries/:deliveryId/retry')
  @RequirePermission('notifications:manage')
  @ApiOperation({ summary: 'Send a message again that did not go out' })
  @ApiOkResponse({ standardSchema: deliveryResponseSchema })
  retry(
    @Param('deliveryId', { schema: idSchema }) deliveryId: number,
    @CurrentActor() { userId }: IActor,
  ): Promise<DeliveryDto> {
    return this.deliveries.retry(deliveryId, userId);
  }
}
