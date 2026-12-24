import type { ITransaction } from '#common/application/unit-of-work.interface.js';

export interface ICustomerName {
  readonly id: number;
  readonly email: string;
  readonly firstName: string;
  readonly lastName: string;
}

/** What orders read of modules that have no facade for it yet. */
export interface IShopRecords {
  findEmail(userId: number, transaction?: ITransaction): Promise<string | null>;
  listCustomers(userIds: readonly number[]): Promise<ICustomerName[]>;
}

export const SHOP_RECORDS = Symbol('SHOP_RECORDS');
