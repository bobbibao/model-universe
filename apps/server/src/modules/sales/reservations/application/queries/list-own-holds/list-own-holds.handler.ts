import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { HOLD_REPOSITORY, type IHoldRepository } from '../../ports/hold.repository.interface.js';
import { type IHoldView, toHoldView } from '../hold.view.js';
import { ListOwnHoldsQuery } from './list-own-holds.query.js';

@QueryHandler(ListOwnHoldsQuery)
export class ListOwnHoldsHandler implements IQueryHandler<ListOwnHoldsQuery> {
  constructor(@Inject(HOLD_REPOSITORY) private readonly holds: IHoldRepository) {}

  async execute({ customerUserId }: ListOwnHoldsQuery): Promise<IHoldView[]> {
    const now = new Date();
    return (await this.holds.list(customerUserId)).map((hold) => toHoldView(hold, now));
  }
}
