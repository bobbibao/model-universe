import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { type IRefundRepository, REFUND_REPOSITORY } from '../../ports/refund.repository.interface.js';
import { type IRefundView, toRefundView } from '../refund.view.js';
import { ListRefundsOfRecordQuery } from './list-refunds-of-record.query.js';

@QueryHandler(ListRefundsOfRecordQuery)
export class ListRefundsOfRecordHandler implements IQueryHandler<ListRefundsOfRecordQuery> {
  constructor(@Inject(REFUND_REPOSITORY) private readonly refunds: IRefundRepository) {}

  async execute({ purpose, entityId }: ListRefundsOfRecordQuery): Promise<IRefundView[]> {
    return (await this.refunds.listOf(purpose, [entityId])).map(toRefundView);
  }
}
