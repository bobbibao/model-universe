import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { newCustomerSince, REPEAT_ORDERS } from '../../../../domain/accounts/customer.policy.js';
import { ACCOUNT_DIRECTORY, type IAccountDirectory } from '../../ports/account-directory.interface.js';
import { PurchaseRegistry } from '../../services/purchase.registry.js';
import { GetAccountStatsQuery, type IAccountStats } from './get-account-stats.query.js';

const CUSTOMERS = { roles: ['USER'] } as const;

@QueryHandler(GetAccountStatsQuery)
export class GetAccountStatsHandler implements IQueryHandler<GetAccountStatsQuery> {
  constructor(
    @Inject(ACCOUNT_DIRECTORY) private readonly directory: IAccountDirectory,
    private readonly purchases: PurchaseRegistry,
  ) {}

  async execute(): Promise<IAccountStats> {
    const [total, new30Days, buyers] = await Promise.all([
      this.directory.count(CUSTOMERS),
      this.directory.count({ ...CUSTOMERS, createdSince: newCustomerSince(new Date()) }),
      this.purchases.isAvailable ? this.countBuyers() : { purchased: null, repeat: null },
    ]);
    return { total, new30Days, ...buyers };
  }

  /** A batch at a time: staff who bought something are no customers, and only this module knows who is. */
  private async countBuyers(): Promise<Pick<IAccountStats, 'purchased' | 'repeat'>> {
    let purchased = 0;
    let repeat = 0;
    for await (const buyers of this.purchases.buyers(1)) {
      const repeating = buyers.filter(({ completedOrders }) => completedOrders >= REPEAT_ORDERS);
      purchased += await this.directory.count({ ...CUSTOMERS, ids: buyers.map(({ userId }) => userId) });
      repeat += await this.directory.count({ ...CUSTOMERS, ids: repeating.map(({ userId }) => userId) });
    }
    return { purchased, repeat };
  }
}
