import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import { BookWaybillCommand } from '../../application/shipments/commands/book-waybill/book-waybill.command.js';
import { CancelWaybillCommand } from '../../application/shipments/commands/cancel-waybill/cancel-waybill.command.js';
import { CorrectShipmentCommand } from '../../application/shipments/commands/correct-shipment/correct-shipment.command.js';
import { RefreshTrackingCommand } from '../../application/shipments/commands/refresh-tracking/refresh-tracking.command.js';
import { ReplanPackagesCommand } from '../../application/packing/commands/replan-packages/replan-packages.command.js';
import { GetOrderDeliveryQuery } from '../../application/shipments/queries/get-order-delivery/get-order-delivery.query.js';
import { QuoteWaybillQuery } from '../../application/quotes/queries/quote-waybill/quote-waybill.query.js';
import type { IOrderDeliveryView } from '../../application/shipments/queries/shipment.view.js';
import type { ICarrierQuote } from '../../domain/quotes/carrier-quote.js';
import {
  type BookWaybillDto,
  bookWaybillSchema,
  type CancelWaybillDto,
  cancelWaybillSchema,
  carrierQuotesResponseSchema,
  type CorrectShipmentDto,
  correctShipmentSchema,
  orderDeliveryResponseSchema,
  type QuoteWaybillDto,
  quoteWaybillSchema,
  type ReplanPackagesDto,
  replanPackagesSchema,
} from '../dto/shipment.dto.js';

/** Every change answers with the delivery of the order as it is now. */
@ApiTags('shipping')
@Controller({ path: 'admin/orders/:orderId', version: '1' })
export class OrderShipmentController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get('shipments')
  @RequirePermission('shipping:read')
  @ApiOperation({ summary: 'How an order is packed, its waybills and where the parcels are' })
  @ApiOkResponse({ standardSchema: orderDeliveryResponseSchema })
  get(@Param('orderId', { schema: idSchema }) orderId: number): Promise<IOrderDeliveryView> {
    return this.queryBus.execute(new GetOrderDeliveryQuery(orderId));
  }

  @Post('shipments/quote')
  @HttpCode(200)
  @RequirePermission('shipping:process')
  @ApiOperation({ summary: 'What each carrier takes for one parcel now' })
  @ApiOkResponse({ standardSchema: carrierQuotesResponseSchema })
  quote(
    @Param('orderId', { schema: idSchema }) orderId: number,
    @Body({ schema: quoteWaybillSchema }) { parcelIndex, package: measured }: QuoteWaybillDto,
  ): Promise<ICarrierQuote[]> {
    return this.queryBus.execute(new QuoteWaybillQuery(orderId, parcelIndex, measured));
  }

  @Post('shipments')
  @HttpCode(200)
  @RequirePermission('shipping:process')
  @ApiOperation({ summary: 'Get a waybill for one parcel; confirms the order when nobody did' })
  @ApiOkResponse({ standardSchema: orderDeliveryResponseSchema })
  async book(
    @Param('orderId', { schema: idSchema }) orderId: number,
    @Body({ schema: bookWaybillSchema }) { package: measured, ...wish }: BookWaybillDto,
    @CurrentActor() { userId: staffUserId }: IActor,
  ): Promise<IOrderDeliveryView> {
    await this.commandBus.execute(new BookWaybillCommand({ ...wish, measured, orderId, staffUserId }));
    return this.get(orderId);
  }

  @Post('shipments/refresh')
  @HttpCode(200)
  @RequirePermission('shipping:process')
  @ApiOperation({ summary: 'Ask the carriers where the parcels are, at most once a minute' })
  @ApiOkResponse({ standardSchema: orderDeliveryResponseSchema })
  async refresh(@Param('orderId', { schema: idSchema }) orderId: number): Promise<IOrderDeliveryView> {
    await this.commandBus.execute(new RefreshTrackingCommand(orderId, null));
    return this.get(orderId);
  }

  @Post('shipments/:shipmentId/cancel')
  @HttpCode(200)
  @RequirePermission('shipping:manage')
  @ApiOperation({ summary: 'Cancel a waybill with its carrier while the parcel is at the shop' })
  @ApiOkResponse({ standardSchema: orderDeliveryResponseSchema })
  async cancel(
    @Param('orderId', { schema: idSchema }) orderId: number,
    @Param('shipmentId', { schema: idSchema }) shipmentId: number,
    @Body({ schema: cancelWaybillSchema }) { reason }: CancelWaybillDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<IOrderDeliveryView> {
    await this.commandBus.execute(new CancelWaybillCommand(orderId, shipmentId, reason, userId));
    return this.get(orderId);
  }

  @Post('shipments/:shipmentId/status')
  @HttpCode(200)
  @RequirePermission('shipping:manage')
  @ApiOperation({ summary: 'Correct the status of a parcel; a real waybill needs a reason' })
  @ApiOkResponse({ standardSchema: orderDeliveryResponseSchema })
  async correct(
    @Param('orderId', { schema: idSchema }) orderId: number,
    @Param('shipmentId', { schema: idSchema }) shipmentId: number,
    @Body({ schema: correctShipmentSchema }) { status, reason }: CorrectShipmentDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<IOrderDeliveryView> {
    await this.commandBus.execute(new CorrectShipmentCommand(orderId, shipmentId, status, reason, userId));
    return this.get(orderId);
  }

  @Post('package-plan')
  @HttpCode(200)
  @RequirePermission('shipping:process')
  @ApiOperation({ summary: 'Pack an order another way, before it has a waybill' })
  @ApiOkResponse({ standardSchema: orderDeliveryResponseSchema })
  async replan(
    @Param('orderId', { schema: idSchema }) orderId: number,
    @Body({ schema: replanPackagesSchema }) choice: ReplanPackagesDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<IOrderDeliveryView> {
    await this.commandBus.execute(new ReplanPackagesCommand(orderId, choice, userId));
    return this.get(orderId);
  }
}
