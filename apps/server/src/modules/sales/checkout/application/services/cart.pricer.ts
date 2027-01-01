import type { IGivenGift } from '#common/domain/given-gift.js';
import { Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { LoyaltyFacade } from '../../../../customers/loyalty/index.js';
import { type ISalePrice, PricingFacade } from '../../../../catalog/pricing/index.js';
import { type ISaleItem, ProductsFacade } from '../../../../catalog/products/index.js';
import { GiftsFacade } from '../../../gifts/index.js';
import { cartLine, type ICartItem, type ICartLine, mergeCartItems } from '../../domain/cart.js';
import type { IQuoteContent } from '../../domain/cart-quote.js';

export interface ICart {
  /** `null` before sign-in. */
  readonly customerUserId: number | null;
  readonly items: readonly ICartItem[];
  readonly couponCode: string | null;
  readonly freeshipCode: string | null;
  readonly shippingFeeVnd: number;
}

export interface IPricedLine extends ICartLine {
  /** `null` for a product that does not exist. */
  readonly item: ISaleItem | null;
  readonly price: ISalePrice | null;
}

/** A line that can be bought. */
export interface IOrderableLine extends IPricedLine {
  readonly item: ISaleItem;
  readonly price: ISalePrice;
}

export interface IPricedCart {
  readonly lines: readonly IPricedLine[];
  readonly benefits: Awaited<ReturnType<LoyaltyFacade['quote']>>;
  readonly gifts: readonly IGivenGift[];
}

/** What a cart costs now, computed from the database. */
@Injectable()
export class CartPricer {
  constructor(
    private readonly products: ProductsFacade,
    private readonly pricing: PricingFacade,
    private readonly loyalty: LoyaltyFacade,
    private readonly gifts: GiftsFacade,
  ) {}

  async price(cart: ICart): Promise<IPricedCart> {
    const lines = await this.findLines(cart.items);
    const orderable = lines.filter(isOrderable);
    const [benefits, gifts] = await Promise.all([
      this.loyalty.quote({ ...cart, lines: orderable }),
      this.gifts.findFor(orderable.filter(({ item }) => item.partnerId === null)),
    ]);
    return { lines, benefits, gifts };
  }

  findLines(items: readonly ICartItem[]): Promise<IPricedLine[]> {
    return this.priceLines(mergeCartItems(items));
  }

  /** For an order, with the sales of `now`: until the transaction ends nobody else changes these products. */
  lockLines(items: readonly ICartItem[], transaction: ITransaction, now: Date): Promise<IPricedLine[]> {
    return this.priceLines(mergeCartItems(items), { transaction, now });
  }

  private async priceLines(
    items: readonly ICartItem[],
    order?: { readonly transaction: ITransaction; readonly now: Date },
  ): Promise<IPricedLine[]> {
    const ids = items.map(({ productId }) => productId);
    const products = await (order
      ? this.products.lockSaleItems(ids, order.transaction)
      : this.products.findSaleItems(ids));
    const prices = await this.pricing.salePrices([...products.values()], order);
    return items.map((cartItem) => {
      const item = products.get(cartItem.productId) ?? null;
      const price = prices.get(cartItem.productId) ?? null;
      return { ...cartLine(cartItem, item && price && { ...item, salePriceVnd: price.salePriceVnd }), item, price };
    });
  }
}

export const isOrderable = (line: IPricedLine): line is IOrderableLine =>
  line.status === 'OK' && line.item !== null && line.price !== null;

/** What a quote of this cart binds the shop to. */
export const quoteContent = (
  customerUserId: number | null,
  { lines, benefits, gifts }: IPricedCart,
): IQuoteContent => ({
  customerUserId,
  items: lines
    .filter(isOrderable)
    .map(({ productId, quantity, price }) => ({ productId, quantity, unitVnd: price.salePriceVnd })),
  gifts,
  couponCode: benefits.voucherRefusal ? null : benefits.couponCode,
  freeshipCode: benefits.freeshipRefusal ? null : benefits.freeshipCode,
  voucherDiscountVnd: benefits.voucherDiscountVnd,
  rankDiscountVnd: benefits.rankDiscountVnd,
  ruleVersion: benefits.ruleVersion,
  policyVersion: benefits.policyVersion,
});
