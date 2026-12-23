import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { IMarketplacePolicy } from '../../domain/guarantee.policy.js';
import type { ListingCondition } from '../../domain/listing.entity.js';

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
  hasCategory(id: number, transaction: ITransaction): Promise<boolean>;
  /** Whether the shop sells products in this condition at the moment. */
  isConditionOffered(condition: ListingCondition, transaction: ITransaction): Promise<boolean>;
  /** Whether any of these products was ever ordered, whatever became of the order. */
  hasSales(listingIds: readonly number[], transaction: ITransaction): Promise<boolean>;
}

export const SHOP_RECORDS = Symbol('SHOP_RECORDS');
