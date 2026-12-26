import { createHash } from 'node:crypto';
import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError, InvalidRequestError } from '#common/domain/errors.js';
import { StockFacade } from '../../../../../../catalog/inventory/index.js';
import { PricingFacade } from '../../../../../../catalog/pricing/index.js';
import { IdentityFacade } from '../../../../../../customers/identity/index.js';
import { OrdersFacade } from '../../../../../orders/index.js';
import { PaymentsFacade } from '../../../../../payments/index.js';
import { type IDirectSaleRequest, saleRecipient, saleTotalVnd } from '../../../../domain/direct-sales/direct-sale.js';
import {
  CHECKOUT_SESSION_REPOSITORY,
  type ICheckoutSessionRepository,
} from '../../../checkout/ports/checkout-session.repository.interface.js';
import { CartPricer, type IOrderableLine, isOrderable } from '../../../cart/services/cart.pricer.js';
import { toOrderLine } from '../../../checkout/services/order-line.js';
import { SellDirectlyCommand } from './sell-directly.command.js';

interface ISoldGoods {
  readonly lines: readonly IOrderableLine[];
  readonly costs: ReadonlyMap<number, number>;
  readonly totalVnd: number;
}

/** One transaction: the order, its stock and its money. Locks the person, the transfer and then the products. */
/** The same goods in another order are the same sale. */
const digestOf = (request: IDirectSaleRequest): string => {
  const items = request.items.toSorted((one, other) => one.productId - other.productId);
  return createHash('sha256')
    .update(JSON.stringify({ ...request, items }))
    .digest('hex');
};

@CommandHandler(SellDirectlyCommand)
export class SellDirectlyHandler implements ICommandHandler<SellDirectlyCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(CHECKOUT_SESSION_REPOSITORY) private readonly sessions: ICheckoutSessionRepository,
    private readonly identity: IdentityFacade,
    private readonly pricer: CartPricer,
    private readonly pricing: PricingFacade,
    private readonly stock: StockFacade,
    private readonly orders: OrdersFacade,
    private readonly payments: PaymentsFacade,
  ) {}

  async execute({ staffUserId, requestKey, request }: SellDirectlyCommand): Promise<number> {
    const saleKey = `${staffUserId}:${requestKey}`;
    const saleDigest = digestOf(request);
    const earlier = await this.findEarlier(saleKey, saleDigest);
    if (earlier !== null) return earlier;
    const { customerUserId } = request;
    if (customerUserId !== null && !(await this.identity.isActiveCustomer(customerUserId)))
      throw new InvalidRequestError('This customer account is not active.', { reason: 'CUSTOMER_NOT_ACTIVE' });

    return this.unitOfWork.run(async (transaction) => {
      await this.sessions.lockPerson(staffUserId, transaction);
      // The same sale, sent twice at once, waited for the lock.
      const made = await this.findEarlier(saleKey, saleDigest, transaction);
      if (made !== null) return made;
      if (request.payment) await this.reserveReference(request.payment.externalReference, transaction);
      const goods = await this.lockGoods(request, transaction);
      const orderId = await this.place({ staffUserId, saleKey, saleDigest }, request, goods, transaction);
      await this.recordMoney(orderId, staffUserId, request, goods.totalVnd, transaction);
      return orderId;
    });
  }

  private async findEarlier(saleKey: string, digest: string, transaction?: ITransaction): Promise<number | null> {
    const earlier = await this.orders.findSale(saleKey, transaction);
    if (!earlier) return null;
    if (earlier.checkoutDigest !== digest)
      throw new ConflictError('This reference was already used for a different sale.', {
        reason: 'REQUEST_KEY_REUSED',
      });
    return earlier.orderId;
  }

  private async reserveReference(externalReference: string, transaction: ITransaction): Promise<void> {
    await this.payments.lockReference(externalReference, transaction);
    if (await this.payments.isRecorded(externalReference, transaction))
      throw new ConflictError('This reference belongs to another payment.', { reason: 'PAYMENT_REFERENCE_REUSED' });
  }

  private async lockGoods(
    { items, expectedTotalVnd }: IDirectSaleRequest,
    transaction: ITransaction,
  ): Promise<ISoldGoods> {
    const found = await this.pricer.lockLines(items, transaction);
    const lines = found.filter(isOrderable).filter(({ item }) => item.partnerId === null);
    if (lines.length < found.length)
      throw new ConflictError('Some goods are out of stock or cannot be sold by the shop. Load them again.', {
        reason: 'GOODS_NOT_AVAILABLE',
      });
    const costs = await this.pricing.unitCosts(
      lines.map(({ item }) => item),
      transaction,
    );
    const priced = lines.map(({ productId, quantity, price: { salePriceVnd } }) => ({
      productId,
      quantity,
      salePriceVnd,
      unitCostVnd: costs.get(productId) ?? 0,
    }));
    return { lines, costs, totalVnd: saleTotalVnd(priced, expectedTotalVnd) };
  }

  private async place(
    origin: { readonly staffUserId: number; readonly saleKey: string; readonly saleDigest: string },
    request: IDirectSaleRequest,
    { lines, costs, totalVnd }: ISoldGoods,
    transaction: ITransaction,
  ): Promise<number> {
    const { channel, fulfillment, customerUserId, note, payment } = request;
    const recipient = saleRecipient(request);
    const orderId = await this.orders.placeSale(
      {
        ...origin,
        channel,
        fulfillment,
        payment: payment?.method ?? 'UNPAID',
        customerUserId,
        recipient,
        note,
        totalVnd,
        lines: lines.map((line) => {
          const sold = toOrderLine(line);
          return { ...sold, snapshot: { ...sold.snapshot, unitCostVnd: costs.get(line.productId) ?? 0 } };
        }),
      },
      transaction,
    );
    await this.stock.take(lines, { type: 'order', id: orderId }, transaction);
    await this.stock.recordSold(lines, transaction);
    if (customerUserId !== null) {
      const contact = { ...recipient, ward: null, district: null, isDeliveryAddress: fulfillment === 'DELIVERY' };
      await this.identity.learnFromOrder(customerUserId, contact, transaction);
    }
    return orderId;
  }

  /** Goods handed over are paid like cash on delivery; money ahead of a delivery can still go back. */
  private async recordMoney(
    orderId: number,
    staffUserId: number,
    { fulfillment, payment }: IDirectSaleRequest,
    amountVnd: number,
    transaction: ITransaction,
  ): Promise<void> {
    if (!payment) return;
    const { method, externalReference } = payment;
    const reason = `${method === 'CASH' ? 'Tiền mặt' : 'Chuyển khoản'} đã kiểm tra thực nhận; đơn bán trực tiếp.`;
    const money = { amountVnd, externalReference, reason };
    if (fulfillment === 'HANDOVER') {
      await this.payments.recordCollection(orderId, money, staffUserId, transaction);
      return;
    }
    await this.orders.receiveUpfront(orderId, amountVnd, transaction);
    await this.payments.recordTransferredDeposit({ ...money, orderId, actorUserId: staffUserId }, transaction);
  }
}
