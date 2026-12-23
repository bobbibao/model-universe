import { Body, Controller, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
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
import { GetOrderQuery } from '../../application/queries/get-order/get-order.query.js';
import type { IAdminOrderView } from '../../application/queries/order.view.js';
import {
  adminOrderResponseSchema,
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

  @Get(':orderId')
  @RequirePermission('orders:read')
  @ApiOperation({ summary: 'One order' })
  @ApiOkResponse({ standardSchema: adminOrderResponseSchema })
  get(@Param('orderId', { schema: idSchema }) id: number): Promise<IAdminOrderView> {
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
  ): Promise<IAdminOrderView> {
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
  ): Promise<IAdminOrderView> {
    await this.commandBus.execute(new RejectCancellationCommand(id, userId, note));
    return this.queryBus.execute(new GetOrderQuery(id));
  }
}
