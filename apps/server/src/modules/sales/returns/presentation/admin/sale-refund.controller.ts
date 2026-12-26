import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import { RefundSaleCommand } from '../../application/commands/refund-sale/refund-sale.command.js';
import type { ISaleRefund } from '../../application/ports/sale-refund.repository.interface.js';
import {
  type ISaleRefundsView,
  ListSaleRefundsQuery,
} from '../../application/queries/list-sale-refunds/list-sale-refunds.query.js';
import {
  type RefundSaleDto,
  refundSaleSchema,
  saleRefundResponseSchema,
  saleRefundsResponseSchema,
} from '../dto/return.dto.js';

@ApiTags('returns')
@Controller({ path: 'admin/orders/:orderId/sale-refunds', version: '1' })
export class SaleRefundController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get()
  @RequirePermission('returns:manage')
  @ApiOperation({ summary: 'What went back of a delivered order, and how much still can' })
  @ApiOkResponse({ standardSchema: saleRefundsResponseSchema })
  list(@Param('orderId', { schema: idSchema }) orderId: number): Promise<ISaleRefundsView> {
    return this.queryBus.execute(new ListSaleRefundsQuery(orderId));
  }

  @Post()
  @HttpCode(200)
  @RequirePermission('returns:manage')
  @ApiOperation({ summary: 'Record money that already went back for a delivered order' })
  @ApiOkResponse({ standardSchema: saleRefundResponseSchema })
  record(
    @Param('orderId', { schema: idSchema }) orderId: number,
    @Body({ schema: refundSaleSchema }) refund: RefundSaleDto,
    @CurrentActor() { userId: actorUserId }: IActor,
  ): Promise<ISaleRefund> {
    const { externalReference, merchandiseVnd, shippingVnd, reason, lineRefunds = null } = refund;
    return this.commandBus.execute(
      new RefundSaleCommand({
        orderId,
        actorUserId,
        externalReference,
        merchandiseVnd,
        shippingVnd,
        reason,
        lineRefunds,
      }),
    );
  }
}
