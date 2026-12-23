import { Inject, Injectable } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { CancelOverdueOrdersCommand } from './application/commands/cancel-overdue-orders/cancel-overdue-orders.command.js';
import { type IOrderRepository, ORDER_REPOSITORY } from './application/ports/order.repository.interface.js';
import type { IOrder } from './domain/order.entity.js';

const DELIVERED_LIMIT = 50;

/** What other modules may ask of orders. They follow its changes through `orders.*.v1` events. */
@Injectable()
export class OrdersFacade {
  constructor(
    @Inject(ORDER_REPOSITORY) private readonly orders: IOrderRepository,
    private readonly commandBus: CommandBus,
  ) {}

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
