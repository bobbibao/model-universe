import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SignedIn } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import { CancelOwnOrderCommand } from '../../application/commands/cancel-own-order/cancel-own-order.command.js';
import { GetOwnOrderQuery } from '../../application/queries/get-own-order/get-own-order.query.js';
import type { IOrderView } from '../../application/queries/order.view.js';
import { type CancelOrderDto, cancelOrderSchema, orderResponseSchema } from '../dto/order.dto.js';

@ApiTags('orders')
@SignedIn()
@Controller({ path: 'orders', version: '1' })
export class OrderController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get(':orderId')
  @ApiOperation({ summary: 'One of my orders' })
  @ApiOkResponse({ standardSchema: orderResponseSchema })
  get(@Param('orderId', { schema: idSchema }) id: number, @CurrentActor() { userId }: IActor): Promise<IOrderView> {
    return this.queryBus.execute(new GetOwnOrderQuery(id, userId));
  }

  @Put(':orderId/cancel')
  @ApiOperation({ summary: 'Cancel my order: at once when nothing was paid and no waybill exists, else ask the shop' })
  @ApiOkResponse({ standardSchema: orderResponseSchema })
  async cancel(
    @Param('orderId', { schema: idSchema }) id: number,
    @Body({ schema: cancelOrderSchema }) stated: CancelOrderDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<IOrderView> {
    await this.commandBus.execute(new CancelOwnOrderCommand(id, userId, stated));
    return this.queryBus.execute(new GetOwnOrderQuery(id, userId));
  }
}
