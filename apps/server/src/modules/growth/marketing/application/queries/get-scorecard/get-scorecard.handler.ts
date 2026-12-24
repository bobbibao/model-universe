import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { type IMarketingOverview, MARKETING_OVERVIEW } from '../../ports/marketing-overview.interface.js';
import { GetScorecardQuery, type IGrowthScorecard } from './get-scorecard.query.js';

@QueryHandler(GetScorecardQuery)
export class GetScorecardHandler implements IQueryHandler<GetScorecardQuery> {
  constructor(@Inject(MARKETING_OVERVIEW) private readonly overview: IMarketingOverview) {}

  async execute(): Promise<IGrowthScorecard> {
    const { daysDone, daysInMonth, platforms, ...figures } = await this.overview.readFigures();
    const { targetVnd } = figures;
    return {
      ...figures,
      paceVnd: targetVnd === null ? null : Math.round((targetVnd * daysDone) / daysInMonth),
      platforms: platforms.map((delivered) => ({
        ...delivered,
        returnOnSpend: delivered.spendVnd > 0 ? delivered.conversionValueVnd / delivered.spendVnd : null,
      })),
    };
  }
}
