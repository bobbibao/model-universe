import { createHash } from 'node:crypto';
import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError } from '#common/domain/errors.js';
import { OrdersFacade } from '../../../../../orders/index.js';
import type { ICheckoutRequest } from '../../../../domain/checkout/checkout-request.js';
import {
  CHECKOUT_SESSION_REPOSITORY,
  type ICheckoutSessionRepository,
} from '../../ports/checkout-session.repository.interface.js';
import { DeliveryPlanner } from '../../../cart/services/delivery.planner.js';
import { OrderMaker } from '../../services/order.maker.js';
import { PlaceOrderCommand } from './place-order.command.js';

const digestOf = (request: ICheckoutRequest): string =>
  createHash('sha256').update(JSON.stringify(request)).digest('hex');

@CommandHandler(PlaceOrderCommand)
export class PlaceOrderHandler implements ICommandHandler<PlaceOrderCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(CHECKOUT_SESSION_REPOSITORY) private readonly sessions: ICheckoutSessionRepository,
    private readonly planner: DeliveryPlanner,
    private readonly maker: OrderMaker,
    private readonly orders: OrdersFacade,
  ) {}

  async execute(command: PlaceOrderCommand): Promise<number> {
    const { customerUserId, requestKey, request, options } = command;
    const checkoutDigest = digestOf(request);
    const earlier = await this.findEarlier(customerUserId, requestKey, checkoutDigest);
    if (earlier !== null) return earlier;
    const { quote, ...plan } = await this.planner.plan(request);
    return this.unitOfWork.run(async (transaction) => {
      await this.sessions.lockPerson(customerUserId, transaction);
      // The same request, sent twice at once, waited for the lock.
      const placed = await this.findEarlier(customerUserId, requestKey, checkoutDigest, transaction);
      if (placed !== null) return placed;
      return this.maker.make(
        { customerUserId, request, plan, shippingQuote: quote },
        { ...options.visit, checkoutKey: requestKey, checkoutDigest },
        transaction,
        options.quoteId,
      );
    });
  }

  private async findEarlier(
    customerUserId: number,
    requestKey: string,
    digest: string,
    transaction?: ITransaction,
  ): Promise<number | null> {
    const earlier = await this.orders.findPlaced(customerUserId, requestKey, transaction);
    if (!earlier) return null;
    if (earlier.checkoutDigest !== digest)
      throw new ConflictError('This checkout reference was already used for a different request.', {
        reason: 'REQUEST_KEY_REUSED',
      });
    return earlier.orderId;
  }
}
