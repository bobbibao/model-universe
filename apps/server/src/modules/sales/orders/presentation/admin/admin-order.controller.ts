import { Body, Controller, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { IPage } from '#common/application/page.interface.js';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { permissionRefusal } from '#platform/auth/permissions.js';
import { idSchema } from '#platform/http/request.schema.js';
import { CancelOrderCommand } from '../../application/commands/cancel-order/cancel-order.command.js';
import { ChangeOrderStatusCommand } from '../../application/commands/change-order-status/change-order-status.command.js';
import {
  ConfirmOrdersCommand,
  type IConfirmedOrders,
} from '../../application/commands/confirm-orders/confirm-orders.command.js';
import { RejectCancellationCommand } from '../../application/commands/reject-cancellation/reject-cancellation.command.js';
import { GetOrderStatsQuery } from '../../application/queries/get-order-stats/get-order-stats.query.js';
import { ListOrdersQuery } from '../../application/queries/list-orders/list-orders.query.js';
import type { IOrderStats } from '../../application/ports/order.reader.interface.js';
import { GetOrderQuery } from '../../application/queries/get-order/get-order.query.js';
import type { IAdminOrderDetailView, IAdminOrderRowView } from '../../application/queries/order.view.js';
import {
  adminOrderPageResponseSchema,
  adminOrderResponseSchema,
  listOrdersSchema,
  type ListOrdersDto,
  orderStatsResponseSchema,
  type ChangeStatusDto,
  changeStatusSchema,
  confirmedOrdersResponseSchema,
  type ConfirmOrdersDto,
  confirmOrdersSchema,
  type RejectCancellationDto,
  rejectCancellationSchema,
} from '../dto/order.dto.js';

@ApiTags('orders')
@Controller({ path: 'admin/orders', version: '1' })
export class AdminOrderController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get()
  @RequirePermission('orders:read')
  @ApiOperation({ summary: 'Orders, searched, filtered and sorted' })
  @ApiOkResponse({ standardSchema: adminOrderPageResponseSchema })
  list(@Query({ schema: listOrdersSchema }) query: ListOrdersDto): Promise<IPage<IAdminOrderRowView>> {
    const { q, status, channel, ...rest } = query;
    return this.queryBus.execute(
      new ListOrdersQuery({
        ...rest,
        search: q,
        statuses: status && [status].flat(),
        channels: channel && [channel].flat(),
      }),
    );
  }

  @Get('stats')
  @RequirePermission('orders:read')
  @ApiOperation({ summary: 'How many orders wait for staff, and what customers still owe' })
  @ApiOkResponse({ standardSchema: orderStatsResponseSchema })
  stats(): Promise<IOrderStats> {
    return this.queryBus.execute(new GetOrderStatsQuery());
  }

  @Get(':orderId')
  @RequirePermission('orders:read')
  @ApiOperation({ summary: 'One order with its recipient, lines and transfers' })
  @ApiOkResponse({ standardSchema: adminOrderResponseSchema })
  get(@Param('orderId', { schema: idSchema }) id: number): Promise<IAdminOrderDetailView> {
    return this.queryBus.execute(new GetOrderQuery(id));
  }

  @Post('confirm')
  @HttpCode(200)
  @RequirePermission('orders:process')
  @ApiOperation({ summary: 'Accept orders; says which were refused and why' })
  @ApiOkResponse({ standardSchema: confirmedOrdersResponseSchema })
  confirm(
    @Body({ schema: confirmOrdersSchema }) { orderIds }: ConfirmOrdersDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<IConfirmedOrders> {
    return this.commandBus.execute(new ConfirmOrdersCommand(orderIds, userId));
  }

  @Put(':orderId/status')
  @RequirePermission('orders:process')
  @ApiOperation({ summary: 'Move on an order without a delivery workflow, or cancel any order (admins only)' })
  @ApiOkResponse({ standardSchema: adminOrderResponseSchema })
  async changeStatus(
    @Param('orderId', { schema: idSchema }) id: number,
    @Body({ schema: changeStatusSchema }) change: ChangeStatusDto,
    @CurrentActor() actor: IActor,
  ): Promise<IAdminOrderDetailView> {
    if (change.status === 'CANCELLED') {
      const refusal = permissionRefusal(actor, 'orders:cancel');
      if (refusal) throw refusal;
      await this.commandBus.execute(new CancelOrderCommand(id, actor.userId, change));
    } else await this.commandBus.execute(new ChangeOrderStatusCommand(id, change.status, actor.userId));
    return this.queryBus.execute(new GetOrderQuery(id));
  }

  @Post(':orderId/cancel-request/reject')
  @HttpCode(200)
  @RequirePermission('orders:cancel')
  @ApiOperation({ summary: 'Turn down the cancellation a customer asked for, and tell them why' })
  @ApiOkResponse({ standardSchema: adminOrderResponseSchema })
  async rejectCancellation(
    @Param('orderId', { schema: idSchema }) id: number,
    @Body({ schema: rejectCancellationSchema }) { note }: RejectCancellationDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<IAdminOrderDetailView> {
    await this.commandBus.execute(new RejectCancellationCommand(id, userId, note));
    return this.queryBus.execute(new GetOrderQuery(id));
  }
}
