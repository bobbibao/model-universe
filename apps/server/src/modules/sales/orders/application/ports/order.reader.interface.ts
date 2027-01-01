import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { ICustomerPurchases } from '../../../../customers/identity/index.js';
import type { IDirectSale } from '../../domain/new-order.js';
import type { IOrder, IOrderLine, Order, OrderStatus } from '../../domain/order.entity.js';

/** What people read about an order and no rule needs. */
export interface IOrderDetails {
  readonly salesChannel: 'WEBSITE' | 'COUNTER' | 'ASSISTED';
  readonly createdByUserId: number | null;
  readonly directSale: IDirectSale | null;
  readonly estimatedShippingFeeVnd: number;
  readonly shippingFeePayer: string | null;
  /** The carriers and the packing plan the fee was made from. */
  readonly shippingQuote: Readonly<Record<string, unknown>> | null;
  /** The handover in person and its history. */
  readonly meeting: Readonly<Record<string, unknown>> | null;
  readonly handoverCode: string | null;
  /** The voucher and rank benefit the order was placed with; what they earn the shop is for staff only. */
  readonly benefitSnapshot: Readonly<Record<string, unknown>> | null;
  readonly address: string;
  readonly ward: string | null;
  readonly district: string | null;
  readonly city: string;
  readonly provinceCode: string | null;
  readonly districtCode: string | null;
  readonly communeCode: string | null;
  readonly latitude: number | null;
  readonly longitude: number | null;
  readonly note: string | null;
  readonly updatedAt: Date;
}

/** Where an order goes and what its delivery was sold as. */
export type IOrderDelivery = Pick<
  IOrderDetails,
  | 'address'
  | 'ward'
  | 'district'
  | 'city'
  | 'provinceCode'
  | 'districtCode'
  | 'communeCode'
  | 'note'
  | 'shippingQuote'
  | 'meeting'
  | 'handoverCode'
>;

/** What an ad platform may hear of an order, as far as the customer agreed. */
export interface IPurchaseFacts extends Pick<IOrder, 'totalVnd' | 'phone'> {
  readonly placedAt: Date;
  /** The click on an ad that brought the customer. */
  readonly clickId: string | null;
  readonly clickIdType: string | null;
  readonly hasMarketingConsent: boolean;
  readonly lines: readonly Pick<IOrderLine, 'productId' | 'quantity' | 'unitPriceVnd'>[];
}

export interface IReadOrder {
  readonly order: Order;
  readonly details: IOrderDetails;
}

/** How a customer finds an order. `returns`: cancelled, or the customer asked to cancel or to return goods. */
export const ORDER_TABS = ['all', 'to_pay', 'to_ship', 'shipping', 'returns'] as const;
export type OrderTab = (typeof ORDER_TABS)[number];

/** What waits for staff: money, a confirmation, or an answer to a cancellation request. */
export const ORDER_ATTENTIONS = ['unpaid', 'to_confirm', 'cancellation'] as const;
export const ORDER_SORTS = ['id', 'totalVnd', 'status', 'createdAt', 'updatedAt'] as const;

export interface IOrderSearch extends IPageRequest {
  /** The number of an order, a name, a phone number or an email address, or a part of them. */
  readonly search?: string | undefined;
  readonly statuses?: readonly OrderStatus[] | undefined;
  readonly channels?: readonly IOrderDetails['salesChannel'][] | undefined;
  readonly attention?: (typeof ORDER_ATTENTIONS)[number] | undefined;
  readonly sort: (typeof ORDER_SORTS)[number];
  readonly direction: 'asc' | 'desc';
}

export interface IOrderStats {
  readonly processing: number;
  readonly toConfirm: number;
  readonly shipping: number;
  /** What customers still have to pay for orders that are not cancelled. */
  readonly receivableVnd: number;
  readonly unpaidOrders: number;
  readonly cancellationRequests: number;
}

/** An order of the tab `returns`. */
export interface ICancelledOrder {
  readonly id: number;
  /** What the customer paid and the shop does not keep; 0 while the order is not cancelled. */
  readonly owedVnd: number;
  readonly awaitsAnswer: boolean;
}

/** A product somebody ordered. */
export interface IBoughtProduct {
  readonly productId: number;
  readonly quantity: number;
  readonly unitPriceVnd: number;
  readonly orderedAt: Date;
}

export interface IOrderReader {
  findPurchase(orderId: number): Promise<IPurchaseFacts | null>;
  read(orderId: number, transaction?: ITransaction): Promise<IReadOrder | null>;
  /** Courier orders in progress with their upfront money and no open cancellation request, the oldest first. */
  listPaidForCourier(limit: number): Promise<IReadOrder[]>;
  /** The same for orders on their way: a parcel left, and not all of them arrived. */
  listOnTheirWay(limit: number): Promise<IReadOrder[]>;
  /** What was bought, by order. */
  listLines(orderIds: readonly number[]): Promise<ReadonlyMap<number, readonly IOrderLine[]>>;
  /** By order; one without gifts is missing. */
  listGifts(orderIds: readonly number[]): Promise<ReadonlyMap<number, IOrder['gifts']>>;
  /** `returnedOrderIds`: they belong to the tab `returns` too. */
  listOfCustomer(
    customerUserId: number,
    tab: OrderTab,
    page: IPageRequest,
    returnedOrderIds?: readonly number[],
  ): Promise<IPage<IReadOrder>>;
  /** Every order of a customer, the newest first. */
  listAllOfCustomer(customerUserId: number): Promise<IReadOrder[]>;
  countOfCustomer(customerUserId: number, tab: OrderTab): Promise<number>;
  listCancelled(customerUserId: number): Promise<ICancelledOrder[]>;
  search(search: IOrderSearch): Promise<IPage<IReadOrder>>;
  stats(): Promise<IOrderStats>;
  /** What the latest orders of a customer that were not cancelled hold. */
  listBought(customerUserId: number, orderLimit: number): Promise<IBoughtProduct[]>;
  /** How many of each other product the latest orders with one of these also hold. */
  countBoughtWith(productIds: readonly number[], orderLimit: number): Promise<ReadonlyMap<number, number>>;
  /** Delivered orders of these customers. */
  listPurchases(userIds: readonly number[]): Promise<ICustomerPurchases[]>;
  /** The next customers with at least `minOrders` delivered orders, in ascending order of the id. */
  listBuyers(request: {
    readonly minOrders: number;
    readonly afterUserId: number;
    readonly limit: number;
  }): Promise<Pick<ICustomerPurchases, 'userId' | 'completedOrders'>[]>;
}

export const ORDER_READER = Symbol('ORDER_READER');
