import { Query } from '@nestjs/cqrs';
import type { ILedgerEntry } from '../../../../domain/points/ledger-entry.js';

export interface IRecentRewardsView {
  /** The points the member can spend. */
  readonly balance: number;
  /** Of the whole ledger of the member; 0 for none. */
  readonly latestId: number;
  readonly rewards: readonly (Pick<ILedgerEntry, 'id' | 'kind' | 'reason'> & { readonly points: number })[];
}

/** Points that came while the member was away, so that the shop can show them at the next visit. */
export class GetRecentRewardsQuery extends Query<IRecentRewardsView> {
  constructor(readonly userId: number) {
    super();
  }
}
