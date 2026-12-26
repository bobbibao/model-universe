import { Body, Controller, Get, HttpCode, Param, Post, Req } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { SignedIn } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import { CancelCheckoutCommand } from '../../application/checkout/commands/cancel-checkout/cancel-checkout.command.js';
import { OpenCheckoutCommand } from '../../application/checkout/commands/open-checkout/open-checkout.command.js';
import { PlaceOrderCommand } from '../../application/checkout/commands/place-order/place-order.command.js';
import type { ICheckoutView } from '../../application/checkout/queries/checkout.view.js';
import { GetCheckoutQuery } from '../../application/checkout/queries/get-checkout/get-checkout.query.js';
import { ListOpenCheckoutsQuery } from '../../application/checkout/queries/list-open-checkouts/list-open-checkouts.query.js';
import { readVisit } from '../visit.cookies.js';
import {
  checkoutResponseSchema,
  checkoutsResponseSchema,
  type OpenCheckoutDto,
  openCheckoutSchema,
  placedOrderResponseSchema,
  type PlaceOrderDto,
  placeOrderSchema,
  toCheckoutRequest,
} from '../dto/checkout.dto.js';

/** The customer's own checkouts; someone else's is a 404. */
@ApiTags('checkout')
@SignedIn()
@Controller({ version: '1' })
export class CheckoutController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Post('checkout/sessions')
  @ApiOperation({ summary: 'Hold the goods and open the QR payment; the order exists once it is paid' })
  @ApiCreatedResponse({ standardSchema: checkoutResponseSchema })
  async open(
    @Body({ schema: openCheckoutSchema }) dto: OpenCheckoutDto,
    @CurrentActor() { userId }: IActor,
    @Req() request: Request,
  ): Promise<ICheckoutView> {
    const { quoteId, locale } = dto;
    const options = { quoteId, locale, visit: readVisit(request) };
    const id = await this.commandBus.execute(
      new OpenCheckoutCommand(userId, dto.requestKey, toCheckoutRequest(dto), options),
    );
    return this.queryBus.execute(new GetCheckoutQuery(id, userId));
  }

  @Get('checkout/sessions')
  @ApiOperation({ summary: 'The checkouts that still wait for their payment' })
  @ApiOkResponse({ standardSchema: checkoutsResponseSchema })
  listOpen(@CurrentActor() { userId }: IActor): Promise<ICheckoutView[]> {
    return this.queryBus.execute(new ListOpenCheckoutsQuery(userId));
  }

  @Get('checkout/sessions/:sessionId')
  @ApiOperation({ summary: 'Is it paid? The QR page asks every few seconds' })
  @ApiOkResponse({ standardSchema: checkoutResponseSchema })
  get(
    @Param('sessionId', { schema: idSchema }) id: number,
    @CurrentActor() { userId }: IActor,
  ): Promise<ICheckoutView> {
    return this.queryBus.execute(new GetCheckoutQuery(id, userId));
  }

  @Post('checkout/sessions/:sessionId/cancel')
  @HttpCode(200)
  @ApiOperation({ summary: 'Give up an unpaid checkout and its goods' })
  @ApiOkResponse({ standardSchema: checkoutResponseSchema })
  async cancel(
    @Param('sessionId', { schema: idSchema }) id: number,
    @CurrentActor() { userId }: IActor,
  ): Promise<ICheckoutView> {
    await this.commandBus.execute(new CancelCheckoutCommand(id, userId));
    return this.queryBus.execute(new GetCheckoutQuery(id, userId));
  }

  @Post('orders')
  @ApiOperation({ summary: 'Place an order that waits for a bank transfer made by hand' })
  @ApiCreatedResponse({ standardSchema: placedOrderResponseSchema })
  async placeOrder(
    @Body({ schema: placeOrderSchema }) dto: PlaceOrderDto,
    @CurrentActor() { userId }: IActor,
    @Req() request: Request,
  ): Promise<{ orderId: number }> {
    const options = { quoteId: dto.quoteId, visit: readVisit(request) };
    const orderId = await this.commandBus.execute(
      new PlaceOrderCommand(userId, dto.requestKey, toCheckoutRequest(dto), options),
    );
    return { orderId };
  }
}
