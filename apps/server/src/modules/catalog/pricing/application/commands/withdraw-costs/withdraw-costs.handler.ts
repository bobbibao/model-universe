import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import { assertMayWithdraw, type ICostProfileRecord } from '../../../domain/unit-cost.js';
import { COST_PROFILE_REPOSITORY, type ICostProfileRepository } from '../../ports/cost-profile.repository.interface.js';
import { WithdrawCostsCommand } from './withdraw-costs.command.js';

@CommandHandler(WithdrawCostsCommand)
export class WithdrawCostsHandler implements ICommandHandler<WithdrawCostsCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(COST_PROFILE_REPOSITORY) private readonly costProfiles: ICostProfileRepository,
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
  ) {}

  execute({ costProfileId, userId }: WithdrawCostsCommand): Promise<ICostProfileRecord> {
    return this.unitOfWork.run(async (transaction) => {
      const draft = await this.costProfiles.lock(costProfileId, transaction);
      if (!draft) throw new NotFoundError('The costs were not found.');
      if (draft.status === 'RETIRED') return draft;
      assertMayWithdraw(draft);
      const retired = await this.costProfiles.retire(draft.id, userId, transaction);
      await this.auditLog.record(
        {
          actorUserId: userId,
          action: 'pricing.withdrawCosts',
          entityType: 'cost_profile',
          entityId: draft.id,
          details: { productId: draft.productId, version: draft.version },
        },
        transaction,
      );
      return retired;
    });
  }
}
