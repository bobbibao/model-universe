import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { memberBalances } from '../../../../domain/points/member-balances.js';
import { type IPointLedger, POINT_LEDGER } from '../../../points/ports/point-ledger.interface.js';
import { GetRecentRewardsQuery, type IRecentRewardsView } from './get-recent-rewards.query.js';

const RECENT_MS = 14 * 86_400_000;
const MAX_REWARDS = 10;

@QueryHandler(GetRecentRewardsQuery)
export class GetRecentRewardsHandler implements IQueryHandler<GetRecentRewardsQuery> {
  constructor(@Inject(POINT_LEDGER) private readonly ledger: IPointLedger) {}

  async execute({ userId }: GetRecentRewardsQuery): Promise<IRecentRewardsView> {
    const [totals, [latest], gained] = await Promise.all([
      this.ledger.totals(userId),
      this.ledger.listLatest(userId, 1),
      this.ledger.listGained(userId, new Date(Date.now() - RECENT_MS), MAX_REWARDS),
    ]);
    return {
      balance: memberBalances(totals).available,
      latestId: latest?.id ?? 0,
      rewards: gained.map(({ id, balanceDelta: points, kind, reason }) => ({ id, points, kind, reason })),
    };
  }
}
