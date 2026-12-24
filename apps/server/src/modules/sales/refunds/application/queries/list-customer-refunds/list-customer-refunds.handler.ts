import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { isRefusedByProvider } from '../../../domain/payout.js';
import { type IRefundRepository, REFUND_REPOSITORY } from '../../ports/refund.repository.interface.js';
import { type ICustomerRefund, ListCustomerRefundsQuery } from './list-customer-refunds.query.js';

@QueryHandler(ListCustomerRefundsQuery)
export class ListCustomerRefundsHandler implements IQueryHandler<ListCustomerRefundsQuery> {
  constructor(@Inject(REFUND_REPOSITORY) private readonly refunds: IRefundRepository) {}

  async execute({ purpose, entityIds }: ListCustomerRefundsQuery): Promise<ICustomerRefund[]> {
    return (await this.refunds.listOf(purpose, entityIds)).map(({ props }) => ({
      id: props.id,
      entityId: props.entityId,
      status: props.status,
      amountVnd: props.amountVnd,
      createdAt: props.createdAt,
      completedAt: props.completedAt,
      paidFrom: props.paidFrom && {
        bankName: props.paidFrom.bankName,
        maskedAccount: props.paidFrom.maskedAccount,
      },
      isPayoutFailed: props.status === 'rejected' && props.payout !== null && isRefusedByProvider(props.payout.state),
    }));
  }
}
