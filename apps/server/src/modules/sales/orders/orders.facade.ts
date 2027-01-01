import { Inject, Injectable } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import type { IPeriod } from '#common/domain/period.js';
import { orderConfirmedEvent, orderPlacedEvent } from '#events/orders.events.js';
import { CancelOverdueOrdersCommand } from './application/commands/cancel-overdue-orders/cancel-overdue-orders.command.js';
import {
  type IOrderRepository,
  type IPlacedOrder,
  ORDER_REPOSITORY,
} from './application/ports/order.repository.interface.js';
import {
  type IBoughtProduct,
  type IReadOrder,
  type IOrderDelivery,
  type IOrderReader,
  type IPurchaseFacts,
  ORDER_READER,
} from './application/ports/order.reader.interface.js';
import {
  type IBookedOrder,
  type IOrderBooksReader,
  ORDER_BOOKS_READER,
} from './application/ports/order-books.reader.interface.js';
import {
  type IOrderFigures,
  type IOrderFiguresFilter,
  type IOrderFiguresReader,
  ORDER_FIGURES_READER,
} from './application/ports/order-figures.reader.interface.js';
import type { IOrderReturns } from './application/ports/order-returns.interface.js';
import type { IWaybills } from './application/ports/waybills.interface.js';
import { GetOwnOrderQuery } from './application/queries/get-own-order/get-own-order.query.js';
import { ListOwnOrdersQuery } from './application/queries/list-own-orders/list-own-orders.query.js';
import type { IOwnOrderView } from './application/queries/order.view.js';
import { OrderMover } from './application/services/order.mover.js';
import { ReturnRegistry } from './application/services/return.registry.js';
import { WaybillRegistry } from './application/services/waybill.registry.js';
import type { INewOrder, INewSale } from './domain/new-order.js';
import type { IOrder, IOrderLine, Order } from './domain/order.entity.js';

const DELIVERED_LIMIT = 50;
const BOUGHT_ORDERS = 25;
const COMPARED_ORDERS = 300;

/** For a courier: what was bought and where it goes. */
export interface ICourierOrder {
  readonly order: IOrder;
  readonly delivery: IOrderDelivery;
}

/** What other modules may ask of orders. They follow its changes through `orders.*.v1` events. */
@Injectable()
export class OrdersFacade {
  constructor(
    @Inject(ORDER_REPOSITORY) private readonly orders: IOrderRepository,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
    @Inject(ORDER_READER) private readonly reader: IOrderReader,
    @Inject(ORDER_BOOKS_READER) private readonly books: IOrderBooksReader,
    @Inject(ORDER_FIGURES_READER) private readonly figures: IOrderFiguresReader,
    private readonly waybills: WaybillRegistry,
    private readonly returns: ReturnRegistry,
    private readonly mover: OrderMover,
  ) {}

  /** Shipping answers what became of the parcels of an order. */
  registerWaybills(source: IWaybills): void {
    this.waybills.register(source);
  }

  /** Returns answer which orders a customer returned something of. */
  registerReturns(source: IOrderReturns): void {
    this.returns.register(source);
  }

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

  /** The same for a direct sale. Nobody has to plan its parcels, so it is not announced; its payment is. */
  placeSale(sale: INewSale, transaction: ITransaction): Promise<number> {
    return this.orders.addSale(sale, transaction);
  }

  /** The order an earlier request with this key made. */
  findSale(saleKey: string, transaction?: ITransaction): Promise<IPlacedOrder | null> {
    return this.orders.findSale(saleKey, transaction);
  }

  /** Verified upfront money, in the transaction that placed the order; `receivedVnd` is everything so far. */
  async receiveUpfront(orderId: number, receivedVnd: number, transaction: ITransaction): Promise<void> {
    const order = await this.lockOne(orderId, transaction);
    order.receiveUpfront(receivedVnd);
    await this.orders.savePayment(order, transaction);
  }

  /** The order an earlier request of this customer with the same key placed. */
  findPlaced(customerUserId: number, checkoutKey: string, transaction?: ITransaction): Promise<IPlacedOrder | null> {
    return this.orders.findPlaced(customerUserId, checkoutKey, transaction);
  }

  async find(orderId: number, transaction?: ITransaction): Promise<IOrder | null> {
    return (await this.orders.find(orderId, transaction))?.props ?? null;
  }

  /** Where the order goes; `null` for an order that does not exist. */
  async findDelivery(orderId: number, transaction?: ITransaction): Promise<IOrderDelivery | null> {
    return (await this.reader.read(orderId, transaction))?.details ?? null;
  }

  /**
   * Courier orders in progress with their upfront money and no open cancellation request, confirmed or not, the oldest
   * first.
   */
  async listPaidForCourier(limit: number): Promise<ICourierOrder[]> {
    return (await this.reader.listPaidForCourier(limit)).map(toCourierOrder);
  }

  /** The same for orders on their way: a parcel left, and not all of them arrived. */
  async listOnTheirWay(limit: number): Promise<ICourierOrder[]> {
    return (await this.reader.listOnTheirWay(limit)).map(toCourierOrder);
  }

  /** As this customer sees them, the latest first. */
  listForCustomer(customerUserId: number, page: IPageRequest): Promise<IPage<IOwnOrderView>> {
    return this.queryBus.execute(new ListOwnOrdersQuery(customerUserId, 'all', page));
  }

  /** The same for one; somebody else's is "not found". */
  getForCustomer(orderId: number, customerUserId: number): Promise<IOwnOrderView> {
    return this.queryBus.execute(new GetOwnOrderQuery(orderId, customerUserId));
  }

  /** For the ad platforms: what was bought, and whether they may learn by whom. */
  findPurchase(orderId: number): Promise<IPurchaseFacts | null> {
    return this.reader.findPurchase(orderId);
  }

  /** For the books: orders placed in the period, the newest first, by number or a part of the recipient's name. */
  searchBooked(period: IPeriod, search: string, page: IPageRequest): Promise<IPage<IBookedOrder>> {
    return this.books.search(period, search, page);
  }

  /** The same for one; `null` for an order that does not exist. */
  findBooked(orderId: number): Promise<IBookedOrder | null> {
    return this.books.find(orderId);
  }

  /** Orders without anything of their customers, the newest first. */
  listFigures(filter: IOrderFiguresFilter, page: IPageRequest): Promise<IPage<IOrderFigures>> {
    return this.figures.list(filter, page);
  }

  /** The same for one; `null` for an order that does not exist. */
  findFigures(orderId: number): Promise<IOrderFigures | null> {
    return this.figures.find(orderId);
  }

  /** Units of orders that did not leave the shop yet, by product; one without any is missing. */
  unitsToShip(productIds: readonly number[]): Promise<ReadonlyMap<number, number>> {
    return this.figures.unitsToShip(productIds);
  }

  /** What was bought, by order. */
  listLines(orderIds: readonly number[]): Promise<ReadonlyMap<number, readonly IOrderLine[]>> {
    return this.reader.listLines(orderIds);
  }

  /** The gifts that go into the parcel, by order; an order without any is missing. */
  listGifts(orderIds: readonly number[]): Promise<ReadonlyMap<number, IOrder['gifts']>> {
    return this.reader.listGifts(orderIds);
  }

  /** Placed before then and still waiting for the shop to confirm them, the oldest first. */
  async listToConfirm(placedBefore: Date, limit: number): Promise<IOrder[]> {
    return (await this.orders.listToConfirm(placedBefore, limit)).map(({ props }) => props);
  }

  /** Confirmed courier orders with their upfront money and no open cancellation request, the oldest first. */
  listReadyToShip(limit: number): Promise<number[]> {
    return this.orders.listReadyToShip(limit);
  }

  /** Staff who make the waybill, or hand a held order over to delivery, confirm the order with it. */
  async confirm(orderId: number, staffUserId: number, transaction: ITransaction): Promise<void> {
    const order = await this.lockOne(orderId, transaction);
    if (!order.confirm(staffUserId, new Date())) return;
    await this.orders.saveProgress(order, transaction);
    await this.events.publish([orderConfirmedEvent.of({ orderId })], { transaction });
  }

  /** Its parcels left or all arrived, or the customer collected it. */
  async moveOn(
    orderId: number,
    status: 'SHIPPED' | 'DELIVERED',
    staffUserId: number | null,
    transaction: ITransaction,
  ): Promise<void> {
    const order = await this.lockOne(orderId, transaction);
    order.follow(status, staffUserId, new Date());
    await this.mover.save(order, transaction);
  }

  /** What became of the visit of a customer who collects the order. Lock the order first. */
  saveMeeting(orderId: number, meeting: Readonly<Record<string, unknown>>, transaction: ITransaction): Promise<void> {
    return this.orders.saveMeeting(orderId, meeting, transaction);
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

  /** Every order of a customer with where it went, the newest first, for staff. */
  listAllOfCustomer(customerUserId: number): Promise<IReadOrder[]> {
    return this.reader.listAllOfCustomer(customerUserId);
  }

  /** What the customer bought in the latest 25 orders that were not cancelled. */
  listBought(customerUserId: number): Promise<IBoughtProduct[]> {
    return this.reader.listBought(customerUserId, BOUGHT_ORDERS);
  }

  /** How many of each other product were bought in one order with any of these. */
  countBoughtWith(productIds: readonly number[]): Promise<ReadonlyMap<number, number>> {
    return this.reader.countBoughtWith(productIds, COMPARED_ORDERS);
  }

  /** The minute job: unpaid orders past their deadline, and cancellation requests nobody answered. */
  cancelOverdue(): Promise<void> {
    return this.commandBus.execute(new CancelOverdueOrdersCommand());
  }

  private async lockOne(orderId: number, transaction: ITransaction): Promise<Order> {
    const [order] = await this.orders.lock([orderId], transaction);
    if (!order) throw new NotFoundError('The requested record was not found.');
    return order;
  }
}

const toCourierOrder = ({ order, details }: IReadOrder): ICourierOrder => ({ order: order.props, delivery: details });
