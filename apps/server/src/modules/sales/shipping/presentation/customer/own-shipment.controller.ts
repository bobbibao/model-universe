import { Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SignedIn } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import { RefreshTrackingCommand } from '../../application/shipments/commands/refresh-tracking/refresh-tracking.command.js';
import { GetOwnShipmentsQuery } from '../../application/shipments/queries/get-own-shipments/get-own-shipments.query.js';
import type { IOwnShipmentView } from '../../application/shipments/queries/shipment.view.js';
import { ownShipmentsResponseSchema } from '../dto/shipment.dto.js';

@ApiTags('shipping')
@SignedIn()
@Controller({ path: 'orders/:orderId/shipments', version: '1' })
export class OwnShipmentController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get()
  @ApiOperation({ summary: 'The parcels of my order and where they are' })
  @ApiOkResponse({ standardSchema: ownShipmentsResponseSchema })
  list(
    @Param('orderId', { schema: idSchema }) orderId: number,
    @CurrentActor() { userId }: IActor,
  ): Promise<IOwnShipmentView[]> {
    return this.queryBus.execute(new GetOwnShipmentsQuery(orderId, userId));
  }

  @Post('refresh')
  @HttpCode(200)
  @ApiOperation({ summary: 'Ask the carriers where my parcels are, at most once a minute' })
  @ApiOkResponse({ standardSchema: ownShipmentsResponseSchema })
  async refresh(
    @Param('orderId', { schema: idSchema }) orderId: number,
    @CurrentActor() { userId }: IActor,
  ): Promise<IOwnShipmentView[]> {
    await this.commandBus.execute(new RefreshTrackingCommand(orderId, userId));
    return this.queryBus.execute(new GetOwnShipmentsQuery(orderId, userId));
  }
}
