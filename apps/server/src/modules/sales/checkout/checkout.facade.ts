import { Injectable } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ExpireCheckoutsCommand } from './application/checkout/commands/expire-checkouts/expire-checkouts.command.js';
import { type ICartView, QuoteCartQuery } from './application/cart/queries/quote-cart/quote-cart.query.js';
import type { ICart } from './application/cart/services/cart.pricer.js';

/** What other modules and the worker may ask of checkout. */
@Injectable()
export class CheckoutFacade {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  /** What this cart costs now, without a code or a delivery; `null` is a guest. Changes nothing. */
  quote(items: ICart['items'], customerUserId: number | null): Promise<ICartView> {
    const cart = { items, customerUserId, couponCode: null, freeshipCode: null, shippingFeeVnd: 0 };
    return this.queryBus.execute(new QuoteCartQuery(cart, false));
  }

  /** The minute job: gives back the stock of unpaid checkouts whose time is over. */
  expireOverdue(): Promise<void> {
    return this.commandBus.execute(new ExpireCheckoutsCommand());
  }
}
