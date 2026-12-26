import { Query } from '@nestjs/cqrs';
import type { AdPlatformName } from '../../../../domain/shared/capability.js';
import type { IGrowthFigures } from '../../ports/marketing-overview.interface.js';

export interface IGrowthScorecard extends Omit<IGrowthFigures, 'daysDone' | 'daysInMonth' | 'platforms'> {
  /** What the target asks for until yesterday, when every day brings the same. */
  readonly paceVnd: number | null;
  readonly platforms: readonly {
    readonly platform: AdPlatformName;
    readonly spendVnd: number;
    readonly conversionValueVnd: number;
    /** Revenue for each dong spent; `null` when nothing was spent. */
    readonly returnOnSpend: number | null;
  }[];
}

export class GetScorecardQuery extends Query<IGrowthScorecard> {}
