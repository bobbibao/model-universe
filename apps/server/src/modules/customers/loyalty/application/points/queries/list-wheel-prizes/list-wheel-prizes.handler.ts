import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import type { IWheelPrize } from '../../../../domain/points/wheel.policy.js';
import { type IWheelRepository, WHEEL_REPOSITORY } from '../../wheel.repository.interface.js';
import { ListWheelPrizesQuery } from './list-wheel-prizes.query.js';

@QueryHandler(ListWheelPrizesQuery)
export class ListWheelPrizesHandler implements IQueryHandler<ListWheelPrizesQuery> {
  constructor(@Inject(WHEEL_REPOSITORY) private readonly wheel: IWheelRepository) {}

  execute(): Promise<IWheelPrize[]> {
    return this.wheel.list();
  }
}
