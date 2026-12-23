import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { ISaleOrder } from '../../domain/pawn-disposal.policy.js';

/** Who staff call about a request. */
export interface ICustomerContact {
  readonly id: number;
  readonly name: string;
  readonly email: string;
  readonly phone: string | null;
}

/** The version of a set of rules the owner approved. */
export interface IApprovedPolicy {
  readonly version: number;
  readonly settings: Readonly<Record<string, unknown>>;
}

/** What trade-in reads of other modules that have no facade yet. */
export interface IShopRecords {
  findCustomer(userId: number): Promise<ICustomerContact | null>;
  findPolicy(name: 'buyback' | 'pawn', transaction: ITransaction): Promise<IApprovedPolicy | null>;
  /** Locks the orders of these lines. Everybody locks orders before contracts, as returns and refunds do. */
  lockSaleOrders(orderItemIds: readonly number[], transaction: ITransaction): Promise<void>;
  /** The order of this line, for the proceeds of a disposal. */
  findSaleOrder(orderItemId: number, transaction?: ITransaction): Promise<ISaleOrder | null>;
  /** The lines that sold this product, the newest first. */
  listSales(productId: number): Promise<number[]>;
}

export const SHOP_RECORDS = Symbol('SHOP_RECORDS');
