import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UnauthorizedError } from '#common/domain/errors.js';
import { Public, PublicOrSignedIn } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { OptionalActor } from '#platform/auth/current-actor.decorator.js';
import { type ICartView, QuoteCartQuery } from '../../application/cart/queries/quote-cart/quote-cart.query.js';
import {
  type IDeliveryOffer,
  QuoteDeliveryQuery,
} from '../../application/cart/queries/quote-delivery/quote-delivery.query.js';
import {
  cartResponseSchema,
  deliveryResponseSchema,
  type QuoteCartDto,
  quoteCartSchema,
  type QuoteDeliveryDto,
  quoteDeliverySchema,
} from '../dto/cart.dto.js';
import { LimitRequests } from '#platform/http/request-limit.decorator.js';

@ApiTags('checkout')
@Controller({ path: 'cart', version: '1' })
export class CartController {
  constructor(private readonly queryBus: QueryBus) {}

  /** Asks the carriers, unlike `quote`. */
  @Post('delivery')
  @LimitRequests({ name: 'cart-delivery', max: 300 })
  @HttpCode(200)
  @Public()
  @ApiOperation({ summary: 'What each carrier takes to bring this cart to an address' })
  @ApiOkResponse({ standardSchema: deliveryResponseSchema })
  delivery(@Body({ schema: quoteDeliverySchema }) { items, address }: QuoteDeliveryDto): Promise<IDeliveryOffer> {
    return this.queryBus.execute(new QuoteDeliveryQuery(items, address));
  }

  @Post('quote')
  @LimitRequests({ name: 'cart-quote', max: 3000 })
  @HttpCode(200)
  @PublicOrSignedIn()
  @ApiOperation({ summary: 'What this cart costs now; codes need a signed-in customer' })
  @ApiOkResponse({ standardSchema: cartResponseSchema })
  quote(
    @Body({ schema: quoteCartSchema }) { isCourierDelivery, ...cart }: QuoteCartDto,
    @OptionalActor() actor: IActor | null,
  ): Promise<ICartView> {
    if (!actor && (cart.couponCode || cart.freeshipCode)) throw new UnauthorizedError('Sign in to use a code.');
    return this.queryBus.execute(
      new QuoteCartQuery({ ...cart, customerUserId: actor?.userId ?? null }, isCourierDelivery),
    );
  }
}
