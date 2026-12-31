import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { addDays } from '#common/domain/business-day.js';
import { type IWheelRepository, WHEEL_REPOSITORY } from '../../wheel.repository.interface.js';
import { GetWheelStatisticsQuery, type IWheelStatistics } from './get-wheel-statistics.query.js';

@QueryHandler(GetWheelStatisticsQuery)
export class GetWheelStatisticsHandler implements IQueryHandler<GetWheelStatisticsQuery> {
  constructor(@Inject(WHEEL_REPOSITORY) private readonly wheel: IWheelRepository) {}

  async execute({ period }: GetWheelStatisticsQuery): Promise<IWheelStatistics> {
    const [players, prizes, played] = await Promise.all([
      this.wheel.countPlayers(period),
      this.wheel.listWins(period),
      this.wheel.listDays(period),
    ]);
    const spinsOf = new Map(played.map(({ day, spins }) => [day, spins]));
    const days = Array.from({ length: period.days }, (_, index) => {
      const day = addDays(period.from, index);
      return { day, spins: spinsOf.get(day) ?? 0 };
    });
    return { from: period.from, to: period.to, players, prizes, days };
  }
}
