import { Inject, Injectable } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import { orderConfirmedEvent, orderPlacedEvent } from '#events/orders.events.js';
import { CancelOverdueOrdersCommand } from './application/commands/cancel-overdue-orders/cancel-overdue-orders.command.js';
import {
  type IOrderRepository,
  type IPlacedOrder,
  ORDER_REPOSITORY,
} from './application/ports/order.repository.interface.js';
import type { INewOrder } from './domain/new-order.js';
import type { IOrder } from './domain/order.entity.js';

const DELIVERED_LIMIT = 50;

/** What other modules may ask of orders. They follow its changes through `orders.*.v1` events. */
@Injectable()
export class OrdersFacade {
  constructor(
    @Inject(ORDER_REPOSITORY) private readonly orders: IOrderRepository,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
    private readonly commandBus: CommandBus,
  ) {}

  /**
   * Adds an order in the transaction of the module that checked it, took its stock and locked its vouchers. Answers with
   * its id.
   */
  async place(order: INewOrder, transaction: ITransaction): Promise<number> {
    const orderId = await this.orders.add(order, transaction);
    const { customerUserId } = order;
    await this.events.publish([orderPlacedEvent.of({ orderId, customerUserId })], { transaction });
    return orderId;
  }

  /** Verified upfront money, in the transaction that placed the order; `receivedVnd` is everything so far. */
  async receiveUpfront(orderId: number, receivedVnd: number, transaction: ITransaction): Promise<void> {
    const [order] = await this.orders.lock([orderId], transaction);
    if (!order) throw new NotFoundError('The requested record was not found.');
    order.receiveUpfront(receivedVnd);
    await this.orders.savePayment(order, transaction);
  }

  /** Staff already accepted the goods of this order, in the transaction that placed it; its waybill can be made. */
  async confirm(orderId: number, staffUserId: number, transaction: ITransaction): Promise<void> {
    const [order] = await this.orders.lock([orderId], transaction);
    if (!order) throw new NotFoundError('The requested record was not found.');
    if (!order.confirm(staffUserId, new Date())) return;
    await this.orders.saveProgress(order, transaction);
    await this.events.publish([orderConfirmedEvent.of({ orderId })], { transaction });
  }

  /** The order an earlier request of this customer with the same key placed. */
  findPlaced(customerUserId: number, checkoutKey: string, transaction?: ITransaction): Promise<IPlacedOrder | null> {
    return this.orders.findPlaced(customerUserId, checkoutKey, transaction);
  }

  async find(orderId: number, transaction?: ITransaction): Promise<IOrder | null> {
    return (await this.orders.find(orderId, transaction))?.props ?? null;
  }

  /** The order this line belongs to. */
  async findByLine(lineId: number, transaction?: ITransaction): Promise<IOrder | null> {
    const orderId = (await this.orders.orderIdsOf([lineId], transaction)).get(lineId);
    return orderId === undefined ? null : this.find(orderId, transaction);
  }

  /**
   * By order id; nobody else changes these orders until the transaction ends. Take this lock before the lock on a
   * return, a hold or a contract.
   */
  async lock(orderIds: readonly number[], transaction: ITransaction): Promise<ReadonlyMap<number, IOrder>> {
    const orders = await this.orders.lock(orderIds, transaction);
    return new Map(orders.map(({ props }) => [props.id, props]));
  }

  /** The same for the orders of these lines. */
  async lockByLines(lineIds: readonly number[], transaction: ITransaction): Promise<ReadonlyMap<number, IOrder>> {
    const orderIds = await this.orders.orderIdsOf(lineIds, transaction);
    return this.lock([...new Set(orderIds.values())], transaction);
  }

  /** The lines that sold this product, the newest first. */
  listLineIds(productId: number): Promise<number[]> {
    return this.orders.listLineIds(productId);
  }

  /** Whether any of these products was ever ordered, whatever became of the order. */
  hasSales(productIds: readonly number[], transaction?: ITransaction): Promise<boolean> {
    return this.orders.hasSales(productIds, transaction);
  }

  /** What the customer received since then: the latest 50 orders, the newest first. */
  async listDelivered(customerUserId: number, since: Date): Promise<IOrder[]> {
    return (await this.orders.listDelivered(customerUserId, since, DELIVERED_LIMIT)).map(({ props }) => props);
  }

  /** The minute job: unpaid orders past their deadline, and cancellation requests nobody answered. */
  cancelOverdue(): Promise<void> {
    return this.commandBus.execute(new CancelOverdueOrdersCommand());
  }
}
