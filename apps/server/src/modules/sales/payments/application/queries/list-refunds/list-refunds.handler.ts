import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { type IRefundRepository, REFUND_REPOSITORY } from '../../ports/refund.repository.interface.js';
import { toRefundView } from '../../views/refund.view.js';
import { type IRefundPage, ListRefundsQuery } from './list-refunds.query.js';

const PAGE_SIZE = 100;

@QueryHandler(ListRefundsQuery)
export class ListRefundsHandler implements IQueryHandler<ListRefundsQuery> {
  constructor(@Inject(REFUND_REPOSITORY) private readonly refunds: IRefundRepository) {}

  async execute({ before }: ListRefundsQuery): Promise<IRefundPage> {
    const found = await this.refunds.list({ before, limit: PAGE_SIZE + 1 });
    const refunds = found.slice(0, PAGE_SIZE).map(toRefundView);
    return { refunds, nextBefore: found.length > PAGE_SIZE ? (refunds.at(-1)?.id ?? null) : null };
  }
}
