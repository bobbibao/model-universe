import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { IMarketplacePolicy } from '../../domain/guarantee.policy.js';

/** What staff need to recognise and reach a customer. */
export interface ICustomerContact {
  readonly id: number;
  readonly name: string;
  readonly email: string;
  readonly phone: string | null;
}

/** The few facts marketplace needs from modules that own them. */
export interface IShopRecords {
  findCustomer(userId: number): Promise<ICustomerContact | null>;
  /** The version the owner approved last. */
  findPolicy(transaction?: ITransaction): Promise<IMarketplacePolicy | null>;
}

export const SHOP_RECORDS = Symbol('SHOP_RECORDS');
