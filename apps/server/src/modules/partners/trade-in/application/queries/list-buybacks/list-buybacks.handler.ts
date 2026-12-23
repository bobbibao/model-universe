import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { BUYBACK_REPOSITORY, type IBuybackRepository } from '../../ports/buyback.repository.interface.js';
import { type IBuybackSummary, toBuybackSummary } from '../buyback.view.js';
import { ListBuybacksQuery } from './list-buybacks.query.js';

@QueryHandler(ListBuybacksQuery)
export class ListBuybacksHandler implements IQueryHandler<ListBuybacksQuery> {
  constructor(@Inject(BUYBACK_REPOSITORY) private readonly buybacks: IBuybackRepository) {}

  async execute({ ownerUserId }: ListBuybacksQuery): Promise<IBuybackSummary[]> {
    return (await this.buybacks.list(ownerUserId)).map(toBuybackSummary);
  }
}
