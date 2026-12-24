import { Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { ConflictError, InvalidRequestError } from '#common/domain/errors.js';
import { PricingFacade } from '../../../../catalog/pricing/index.js';
import { type ISaleItem, ProductsFacade } from '../../../../catalog/products/index.js';
import { LoyaltyFacade } from '../../../../customers/loyalty/index.js';
import type { IHoldRequest } from '../commands/create-hold/create-hold.command.js';
import { canBeHeld } from './holdable.js';

/** The largest amount the database keeps for a hold. */
const MAX_TOTAL_VND = 2_147_483_647;

export interface IHoldOffer {
  readonly item: ISaleItem;
  readonly unitPriceVnd: number;
  readonly merchandiseVnd: number;
  readonly benefits: Awaited<ReturnType<LoyaltyFacade['quote']>>;
  readonly totalVnd: number;
}

/** What it costs to hold these goods now. */
@Injectable()
export class HoldOffers {
  constructor(
    private readonly products: ProductsFacade,
    private readonly pricing: PricingFacade,
    private readonly loyalty: LoyaltyFacade,
  ) {}

  /** For the page. A voucher that does not fit comes back with its refusal. */
  async quote(customerUserId: number, request: IHoldRequest): Promise<IHoldOffer> {
    const item = (await this.products.findSaleItems([request.productId])).get(request.productId);
    return this.offer(customerUserId, request, item);
  }

  /** For a new hold: the product and the voucher stay locked until the transaction ends. */
  async lock(customerUserId: number, request: IHoldRequest, transaction: ITransaction): Promise<IHoldOffer> {
    const item = (await this.products.lockSaleItems([request.productId], transaction)).get(request.productId);
    if (item && !canBeHeld(item))
      throw new ConflictError('Only goods on sale whose ownership was verified can be held.', {
        reason: 'PRODUCT_NOT_HOLDABLE',
      });
    return this.offer(customerUserId, request, item, transaction);
  }

  private async offer(
    customerUserId: number,
    { quantity, couponCode }: IHoldRequest,
    item: ISaleItem | undefined,
    transaction?: ITransaction,
  ): Promise<IHoldOffer> {
    if (!item?.isSellable || item.stock < quantity)
      throw new ConflictError('There are not enough of these goods in stock.', { reason: 'OUT_OF_STOCK' });
    const price = (await this.pricing.salePrices([item], transaction && { transaction })).get(item.id);
    if (!price) throw new ConflictError('These goods have no price.', { reason: 'PRODUCT_NOT_HOLDABLE' });
    const lines = [{ item, price, quantity }];
    const cart = { customerUserId, lines, couponCode, freeshipCode: null, shippingFeeVnd: 0 };
    const benefits = await (transaction ? this.loyalty.lock(cart, transaction) : this.loyalty.quote(cart));
    const merchandiseVnd = price.salePriceVnd * quantity;
    const totalVnd = merchandiseVnd - benefits.discountVnd;
    if (totalVnd < 1 || totalVnd > MAX_TOTAL_VND)
      throw new InvalidRequestError('This amount cannot be held.', { reason: 'HOLD_AMOUNT' });
    return { item, unitPriceVnd: price.salePriceVnd, merchandiseVnd, benefits, totalVnd };
  }
}
