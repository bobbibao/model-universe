import type { ITransaction } from '#common/application/unit-of-work.interface.js';

export interface IHoldPolicy {
  readonly version: number;
  readonly ruleVersion: string | null;
}

export interface ICustomer {
  readonly id: number;
  readonly name: string;
  readonly email: string;
  readonly phone: string | null;
}

/** What holds read of modules that have no facade for it yet: policies and identity. */
export interface IShopRecords {
  /** The latest approved policy for holds; `null` when the owner approved none. */
  findPolicy(transaction: ITransaction): Promise<IHoldPolicy | null>;
  /** By id. */
  listCustomers(userIds: readonly number[]): Promise<ReadonlyMap<number, ICustomer>>;
}

export const SHOP_RECORDS = Symbol('SHOP_RECORDS');
