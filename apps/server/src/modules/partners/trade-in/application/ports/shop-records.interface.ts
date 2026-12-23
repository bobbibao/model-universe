import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { ISaleRecords } from '../../domain/pawn-disposal.policy.js';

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

/** What trade-in reads of modules that have no facade yet, or one that does not answer this. */
export interface IShopRecords {
  findCustomer(userId: number): Promise<ICustomerContact | null>;
  findPolicy(name: 'buyback' | 'pawn', transaction: ITransaction): Promise<IApprovedPolicy | null>;
  /** What payments and returns know about an order, for the proceeds of a disposal. */
  findSaleRecords(orderId: number, transaction?: ITransaction): Promise<ISaleRecords>;
}

export const SHOP_RECORDS = Symbol('SHOP_RECORDS');
