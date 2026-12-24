import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UnauthorizedError } from '#common/domain/errors.js';
import { PublicOrSignedIn } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { OptionalActor } from '#platform/auth/current-actor.decorator.js';
import { type ICartView, QuoteCartQuery } from '../../application/queries/quote-cart/quote-cart.query.js';
import { cartResponseSchema, type QuoteCartDto, quoteCartSchema } from '../dto/cart.dto.js';

@ApiTags('checkout')
@Controller({ path: 'cart', version: '1' })
export class CartController {
  constructor(private readonly queryBus: QueryBus) {}

  @Post('quote')
  @HttpCode(200)
  @PublicOrSignedIn()
  @ApiOperation({ summary: 'What this cart costs now; codes need a signed-in customer' })
  @ApiOkResponse({ standardSchema: cartResponseSchema })
  quote(
    @Body({ schema: quoteCartSchema }) cart: QuoteCartDto,
    @OptionalActor() actor: IActor | null,
  ): Promise<ICartView> {
    if (!actor && (cart.couponCode || cart.freeshipCode)) throw new UnauthorizedError('Sign in to use a code.');
    return this.queryBus.execute(new QuoteCartQuery({ ...cart, customerUserId: actor?.userId ?? null }));
  }
}
