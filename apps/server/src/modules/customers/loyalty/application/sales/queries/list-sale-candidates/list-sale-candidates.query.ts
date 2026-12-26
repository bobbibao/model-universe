import { Query } from '@nestjs/cqrs';
import type { ISaleGoods } from '../../../../domain/sales/sale-campaign.policy.js';

export interface ISaleCandidate extends ISaleGoods {
  readonly name: string;
  readonly imageUrl: string;
  readonly scale: string | null;
  /** 0 when no discount keeps the profit floor. */
  readonly maximumPercent: number;
}

/** What an admin can put on sale; the goods that lie longest come first. */
export class ListSaleCandidatesQuery extends Query<ISaleCandidate[]> {}
