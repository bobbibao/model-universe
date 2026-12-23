import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { maskAccountNumber } from '../../../domain/bank-account.js';
import { REFUND_TO_SOURCE_POLICY } from '../../../domain/refund-to-source.policy.js';
import { type IRefundRepository, REFUND_REPOSITORY } from '../../ports/refund.repository.interface.js';
import { SourceRefundPlanner } from '../../services/source-refund.planner.js';
import { type IRefundToSourcePreview, PreviewRefundToSourceQuery } from './preview-refund-to-source.query.js';

@QueryHandler(PreviewRefundToSourceQuery)
export class PreviewRefundToSourceHandler implements IQueryHandler<PreviewRefundToSourceQuery> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(REFUND_REPOSITORY) private readonly refunds: IRefundRepository,
    private readonly planner: SourceRefundPlanner,
  ) {}

  execute({ purpose, entityId }: PreviewRefundToSourceQuery): Promise<IRefundToSourcePreview> {
    return this.unitOfWork.run(async (transaction) => {
      const plan = await this.planner.plan(purpose, entityId, new Date(), transaction);
      const { amountVnd } = plan;
      const { perRefundCapVnd } = REFUND_TO_SOURCE_POLICY;
      const earlier = await this.refunds.listStatuses(purpose, entityId, transaction);
      const isTaken = earlier.some((status) => status !== 'rejected');
      if (isTaken || !plan.isPossible) {
        const obstacle = isTaken || plan.isPossible ? 'existing_refund' : plan.reason;
        return { amountVnd, obstacle, account: null, isAutomatic: false, perRefundCapVnd, dailyLeftVnd: null };
      }
      const { bankName, accountName, accountNumber } = plan.account;
      return {
        amountVnd,
        obstacle: null,
        account: { bankName, accountName, maskedAccount: maskAccountNumber(accountNumber) },
        isAutomatic: plan.autoApproval !== null,
        perRefundCapVnd,
        dailyLeftVnd: plan.dailyLeftVnd,
      };
    });
  }
}
