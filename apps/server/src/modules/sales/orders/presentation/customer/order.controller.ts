import { Body, Controller, Get, Param, Put, Query } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { IPage } from '#common/application/page.interface.js';
import { SignedIn } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import { CancelOwnOrderCommand } from '../../application/commands/cancel-own-order/cancel-own-order.command.js';
import {
  CountOwnOrdersQuery,
  type OrderCounts,
} from '../../application/queries/count-own-orders/count-own-orders.query.js';
import { ListOwnOrdersQuery } from '../../application/queries/list-own-orders/list-own-orders.query.js';
import { GetOwnOrderQuery } from '../../application/queries/get-own-order/get-own-order.query.js';
import type { IOwnOrderView } from '../../application/queries/order.view.js';
import {
  type CancelOrderDto,
  cancelOrderSchema,
  listOwnOrdersSchema,
  type ListOwnOrdersDto,
  orderCountsResponseSchema,
  ownOrderPageResponseSchema,
  ownOrderResponseSchema,
} from '../dto/order.dto.js';

@ApiTags('orders')
@SignedIn()
@Controller({ path: 'orders', version: '1' })
export class OrderController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get()
  @ApiOperation({ summary: 'My orders, the latest first' })
  @ApiOkResponse({ standardSchema: ownOrderPageResponseSchema })
  list(
    @Query({ schema: listOwnOrdersSchema }) { tab, ...page }: ListOwnOrdersDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<IPage<IOwnOrderView>> {
    return this.queryBus.execute(new ListOwnOrdersQuery(userId, tab, page));
  }

  @Get('summary')
  @ApiOperation({ summary: 'How many of my orders each tab holds; `returns` counts only those still open' })
  @ApiOkResponse({ standardSchema: orderCountsResponseSchema })
  count(@CurrentActor() { userId }: IActor): Promise<OrderCounts> {
    return this.queryBus.execute(new CountOwnOrdersQuery(userId));
  }

  @Get(':orderId')
  @ApiOperation({ summary: 'One of my orders' })
  @ApiOkResponse({ standardSchema: ownOrderResponseSchema })
  get(@Param('orderId', { schema: idSchema }) id: number, @CurrentActor() { userId }: IActor): Promise<IOwnOrderView> {
    return this.queryBus.execute(new GetOwnOrderQuery(id, userId));
  }

  @Put(':orderId/cancel')
  @ApiOperation({ summary: 'Cancel my order: at once when nothing was paid and no waybill exists, else ask the shop' })
  @ApiOkResponse({ standardSchema: ownOrderResponseSchema })
  async cancel(
    @Param('orderId', { schema: idSchema }) id: number,
    @Body({ schema: cancelOrderSchema }) stated: CancelOrderDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<IOwnOrderView> {
    await this.commandBus.execute(new CancelOwnOrderCommand(id, userId, stated));
    return this.queryBus.execute(new GetOwnOrderQuery(id, userId));
  }
}
