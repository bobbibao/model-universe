import { Query } from '@nestjs/cqrs';
import type { IPeriod } from '#common/domain/period.js';
import type { IDaySpins, IPrizeWins } from '../../wheel.repository.interface.js';

export interface IWheelStatistics extends Pick<IPeriod, 'from' | 'to'> {
  readonly players: number;
  readonly prizes: readonly IPrizeWins[];
  /** Every day of the period. */
  readonly days: readonly IDaySpins[];
}

export class GetWheelStatisticsQuery extends Query<IWheelStatistics> {
  constructor(readonly period: IPeriod) {
    super();
  }
}
