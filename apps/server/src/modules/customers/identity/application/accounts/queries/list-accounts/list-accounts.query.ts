import { Query } from '@nestjs/cqrs';
import type { IAccountProps } from '../../../../domain/accounts/account.entity.js';
import type { IAccountFilter, IAccountPageRequest, IPage } from '../../ports/account-directory.interface.js';
import type { ICustomerPurchases } from '../../ports/purchase-source.interface.js';

/** Customers only: `new` in the last 30 days, `purchased` at least one delivered order, `repeat` at least two. */
export const CUSTOMER_SEGMENTS = ['new', 'purchased', 'repeat'] as const;
export type CustomerSegment = (typeof CUSTOMER_SEGMENTS)[number];

export interface IListedAccount extends IAccountProps, Pick<ICustomerPurchases, 'lastDeliveredAt'> {
  /** `null` when the server does not know, never instead of 0. */
  readonly completedOrders: number | null;
}

export class ListAccountsQuery extends Query<IPage<IListedAccount>> {
  constructor(
    readonly filter: Pick<IAccountFilter, 'search' | 'roles' | 'isActive'>,
    readonly page: IAccountPageRequest,
    readonly segment?: CustomerSegment | undefined,
  ) {
    super();
  }
}
