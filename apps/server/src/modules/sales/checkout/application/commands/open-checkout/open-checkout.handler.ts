import { isDeepStrictEqual } from 'node:util';
import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError, UnavailableError } from '#common/domain/errors.js';
import { StockFacade } from '../../../../../catalog/inventory/index.js';
import { LoyaltyFacade } from '../../../../../customers/loyalty/index.js';
import { GiftsFacade } from '../../../../gifts/index.js';
import { PaymentsFacade } from '../../../../payments/index.js';
import type { CheckoutSession } from '../../../domain/checkout-session.entity.js';
import { CHECKOUT_OPTIONS, type ICheckoutOptions } from '../../ports/checkout-options.interface.js';
import {
  CHECKOUT_SESSION_REPOSITORY,
  type ICheckoutSessionRepository,
} from '../../ports/checkout-session.repository.interface.js';
import { CheckoutCloser } from '../../services/checkout.closer.js';
import { CheckoutRefresher } from '../../services/checkout.refresher.js';
import { DeliveryPlanner, type IPlannedDelivery } from '../../services/delivery.planner.js';
import { OrderMaker } from '../../services/order.maker.js';
import { OpenCheckoutCommand } from './open-checkout.command.js';

const MINUTE_MS = 60_000;

@CommandHandler(OpenCheckoutCommand)
export class OpenCheckoutHandler implements ICommandHandler<OpenCheckoutCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(CHECKOUT_SESSION_REPOSITORY) private readonly sessions: ICheckoutSessionRepository,
    @Inject(CHECKOUT_OPTIONS) private readonly options: ICheckoutOptions,
    private readonly payments: PaymentsFacade,
    private readonly stock: StockFacade,
    private readonly gifts: GiftsFacade,
    private readonly loyalty: LoyaltyFacade,
    private readonly planner: DeliveryPlanner,
    private readonly maker: OrderMaker,
    private readonly refresher: CheckoutRefresher,
    private readonly closer: CheckoutCloser,
  ) {}

  async execute(command: OpenCheckoutCommand): Promise<number> {
    if (!this.payments.isOnline)
      throw new UnavailableError('Online payment is not configured.', { reason: 'PAYMENT_UNAVAILABLE' });
    const { customerUserId, options } = command;
    const earlier = await this.findEarlier(command);
    if (earlier !== null) return earlier;
    // One whose time is over makes room; one that can still be paid is never replaced.
    for (const open of await this.sessions.listOpen(customerUserId)) await this.refresher.refresh(open);

    const planned = await this.planner.plan(command.request);
    const { id, isNew } = await this.unitOfWork.run((transaction) => this.hold(command, planned, transaction));
    if (!isNew) return id;
    try {
      await this.payments.openLink({ type: 'checkout_session', id }, customerUserId, options.locale);
    } catch (error) {
      await this.closer.close(id, 'CANCELLED', 'payment link unavailable');
      throw error;
    }
    return id;
  }

  /** Prices, stock and vouchers are checked, and the goods, gifts and codes are taken, in one transaction. */
  private async hold(
    command: OpenCheckoutCommand,
    { quote, ...plan }: IPlannedDelivery,
    transaction: ITransaction,
  ): Promise<{ readonly id: number; readonly isNew: boolean }> {
    const { customerUserId, requestKey, request, options } = command;
    await this.sessions.lockPerson(customerUserId, transaction);
    const earlier = await this.findEarlier(command, transaction);
    if (earlier !== null) return { id: earlier, isNew: false };
    if ((await this.sessions.listOpen(customerUserId, transaction)).length > 0)
      throw new ConflictError('Resume or cancel your existing checkout.', { reason: 'CHECKOUT_PENDING' });

    const { attribution, hasMarketingConsent } = options.visit;
    const draft = { customerUserId, request, plan, shippingQuote: quote };
    const { lines, benefits, gifts, totals } = await this.maker.check(draft, transaction, options.quoteId);
    const id = await this.sessions.nextId(transaction);
    await this.stock.take(lines, { type: 'checkout_session', id }, transaction);
    await this.gifts.take(gifts, transaction);
    await this.loyalty.reserve(benefits, { type: 'checkout', id }, transaction);
    const { couponCode, voucherDiscountVnd, freeshipCode, shippingDiscountVnd } = benefits;
    const session = {
      ...totals,
      customerUserId,
      requestKey,
      request,
      plan,
      shippingQuote: quote,
      attribution: attribution && { ...attribution },
      hasMarketingConsent,
      expiresAt: new Date(Date.now() + this.options.sessionMinutes * MINUTE_MS),
      heldItems: lines.map(({ productId, quantity }) => ({ productId, quantity })),
      heldGifts: gifts,
      heldCodes: { couponCode, voucherDiscountVnd, freeshipCode, shippingDiscountVnd },
    };
    await this.sessions.add(id, session, transaction);
    return { id, isNew: true };
  }

  private async findEarlier(
    { customerUserId, requestKey, request }: OpenCheckoutCommand,
    transaction?: ITransaction,
  ): Promise<number | null> {
    const earlier = await this.sessions.findByRequestKey(customerUserId, requestKey, transaction);
    if (!earlier) return null;
    assertSameRequest(earlier, request);
    return earlier.props.id;
  }
}

const assertSameRequest = ({ props }: CheckoutSession, request: OpenCheckoutCommand['request']): void => {
  if (!isDeepStrictEqual(props.request, request))
    throw new ConflictError('This checkout reference was already used for a different request.', {
      reason: 'REQUEST_KEY_REUSED',
    });
};
