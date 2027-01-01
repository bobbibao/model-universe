import type { IGivenGift } from '#common/domain/given-gift.js';
import { Inject, Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { ConflictError, InvalidRequestError } from '#common/domain/errors.js';
import { StockFacade } from '../../../../catalog/inventory/index.js';
import { IdentityFacade } from '../../../../customers/identity/index.js';
import { LoyaltyFacade } from '../../../../customers/loyalty/index.js';
import { GiftsFacade } from '../../../gifts/index.js';
import { type INewOrder, OrdersFacade } from '../../../orders/index.js';
import type { IShippingQuote } from '../../../shipping/index.js';
import { subtotalVnd } from '../../domain/cart.js';
import type { ICheckoutRequest, IDeliveryPlan } from '../../domain/checkout-request.js';
import { type IOrderTotals, orderTotals } from '../../domain/order-totals.js';
import { CHECKOUT_OPTIONS, type ICheckoutOptions } from '../ports/checkout-options.interface.js';
import { CartPricer, type IOrderableLine, type IPricedCart, isOrderable, quoteContent } from './cart.pricer.js';
import { DeliveryPlanner } from './delivery.planner.js';
import { toOrderLine } from './order-line.js';
import { QuoteSigner } from './quote.signer.js';

const HOUR_MS = 3_600_000;

export interface IOrderDraft {
  readonly customerUserId: number;
  readonly request: ICheckoutRequest;
  readonly plan: IDeliveryPlan;
  readonly shippingQuote: Pick<IShippingQuote, 'feeVnd'> | null;
  /** Already taken for this customer; left out, the order takes what there is for its goods. */
  readonly heldGifts?: readonly IGivenGift[] | undefined;
  /** When the customer agreed to the price; left out, the prices and codes of now count. */
  readonly pricedAt?: Date;
}

interface ICheckedCart {
  readonly lines: readonly IOrderableLine[];
  readonly benefits: IPricedCart['benefits'];
  readonly gifts: readonly IGivenGift[];
  readonly totals: IOrderTotals;
}

/** Checks a cart against the locked products and vouchers, and makes the order of it. */
@Injectable()
export class OrderMaker {
  constructor(
    @Inject(CHECKOUT_OPTIONS) private readonly options: ICheckoutOptions,
    private readonly pricer: CartPricer,
    private readonly signer: QuoteSigner,
    private readonly planner: DeliveryPlanner,
    private readonly orders: OrdersFacade,
    private readonly stock: StockFacade,
    private readonly loyalty: LoyaltyFacade,
    private readonly gifts: GiftsFacade,
    private readonly identity: IdentityFacade,
  ) {}

  /**
   * What the order costs now. Its products and vouchers stay locked until the transaction ends. Throws when anything
   * cannot be bought or is not what the customer confirmed.
   */
  async check(draft: IOrderDraft, transaction: ITransaction, quoteId: string | null = null): Promise<ICheckedCart> {
    const { customerUserId, request, plan, shippingQuote, pricedAt = new Date() } = draft;
    if (request.items.length === 0) throw new InvalidRequestError('The bag is empty.', { reason: 'CART_EMPTY' });
    const shippingFeeVnd = shippingQuote?.feeVnd ?? 0;
    const lines = (await this.pricer.lockLines(request.items, transaction, pricedAt)).map((line) => {
      if (line.item?.partnerId != null)
        throw new ConflictError('Goods of a partner are sold through the marketplace.', {
          reason: 'MARKETPLACE_CHECKOUT_REQUIRED',
        });
      if (!isOrderable(line))
        throw new InvalidRequestError(
          `${line.item?.name ?? `Product ${line.productId}`} cannot be bought in this quantity. Check the bag.`,
          { reason: 'CART_INVALID' },
        );
      return line;
    });
    const benefits = await this.loyalty.lock(
      { ...request, customerUserId, lines, shippingFeeVnd, at: pricedAt },
      transaction,
    );
    const gifts = draft.heldGifts ?? (await this.gifts.lockFor(lines, transaction));
    if (quoteId !== null) this.signer.assertCurrent(quoteId, quoteContent(customerUserId, { lines, benefits, gifts }));
    const { discountVnd, shippingDiscountVnd } = benefits;
    const amounts = { subtotalVnd: subtotalVnd(lines), discountVnd, shippingFeeVnd, shippingDiscountVnd };
    return { lines, benefits, gifts, totals: orderTotals(amounts, request, this.planner.codLimitVnd(plan)) };
  }

  /** The order, with its stock taken and its vouchers used. Answers with its id. */
  async make(
    draft: IOrderDraft,
    origin: Pick<INewOrder, 'attribution' | 'hasMarketingConsent' | 'checkoutKey' | 'checkoutDigest'>,
    transaction: ITransaction,
    quoteId: string | null = null,
  ): Promise<number> {
    const { customerUserId, request, plan, shippingQuote } = draft;
    const { lines, benefits, gifts, totals } = await this.check(draft, transaction, quoteId);
    const { subtotalVnd: goodsVnd, discountVnd, shippingFeeVnd, shippingDiscountVnd, totalVnd, upfrontDueVnd } = totals;
    const orderId = await this.orders.place(
      {
        ...origin,
        ...this.planner.meetingOf(request, plan, customerUserId),
        customerUserId,
        subtotalVnd: goodsVnd,
        discountVnd,
        shippingFeeVnd,
        shippingDiscountVnd,
        totalVnd,
        upfrontDueVnd,
        paymentPlan: request.paymentPlan,
        paymentDueAt: new Date(Date.now() + this.options.orderPaymentHours * HOUR_MS),
        couponCode: benefits.couponCode,
        freeshipCode: benefits.freeshipCode,
        benefitSnapshot: benefits.snapshot,
        fulfillmentMethod: request.fulfillmentMethod,
        shippingQuote,
        recipient: plan.recipient,
        area: plan.area,
        note: request.shipping.note,
        lines: lines.map(toOrderLine),
        gifts,
      },
      transaction,
    );
    await this.stock.take(lines, { type: 'order', id: orderId }, transaction);
    await this.stock.recordSold(lines, transaction);
    await this.loyalty.reserve(benefits, { type: 'order', id: orderId }, transaction);
    if (!draft.heldGifts) await this.gifts.take(gifts, transaction);
    const contact = { ...plan.recipient, isDeliveryAddress: plan.meetingPlace === null };
    await this.identity.learnFromOrder(customerUserId, contact, transaction);
    return orderId;
  }
}
