import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { UnavailableError } from '#common/domain/errors.js';
import { newCustomerSince, REPEAT_ORDERS } from '../../../../domain/accounts/customer.policy.js';
import {
  ACCOUNT_DIRECTORY,
  type IAccountDirectory,
  type IAccountFilter,
  type IPage,
} from '../../ports/account-directory.interface.js';
import { PurchaseRegistry } from '../../services/purchase.registry.js';
import { type CustomerSegment, type IListedAccount, ListAccountsQuery } from './list-accounts.query.js';

/**
 * The orders are in another module, so a list of buyers in any order needs their ids here. Beyond this many the list
 * is refused instead of filling the memory or leaving someone out; then identity needs its own count of purchases.
 */
const MAX_LISTED_BUYERS = 20_000;

@QueryHandler(ListAccountsQuery)
export class ListAccountsHandler implements IQueryHandler<ListAccountsQuery> {
  constructor(
    @Inject(ACCOUNT_DIRECTORY) private readonly directory: IAccountDirectory,
    private readonly purchases: PurchaseRegistry,
  ) {}

  async execute({ filter, page, segment }: ListAccountsQuery): Promise<IPage<IListedAccount>> {
    const inSegment = segment ? await this.segmentFilter(segment) : {};
    const found = await this.directory.search({ ...filter, ...inSegment }, page);
    const purchases = await this.purchases.find(found.items.map(({ props }) => props.id));
    return {
      ...found,
      items: found.items.map(({ props }) => ({
        ...props,
        completedOrders: purchases && (purchases.get(props.id)?.completedOrders ?? 0),
        lastDeliveredAt: purchases?.get(props.id)?.lastDeliveredAt ?? null,
      })),
    };
  }

  private async segmentFilter(segment: CustomerSegment): Promise<IAccountFilter> {
    const roles = ['USER'] as const;
    if (segment === 'new') return { roles, createdSince: newCustomerSince(new Date()) };
    const ids: number[] = [];
    for await (const buyers of this.purchases.buyers(segment === 'repeat' ? REPEAT_ORDERS : 1)) {
      ids.push(...buyers.map(({ userId }) => userId));
      if (ids.length > MAX_LISTED_BUYERS)
        throw new UnavailableError('There are too many buyers to list them.', { reason: 'SEGMENT_TOO_LARGE' });
    }
    return { roles, ids };
  }
}
