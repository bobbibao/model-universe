import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import { ProductsFacade } from '../../../../products/index.js';
import { assertMayApprove, type ICostProfileRecord } from '../../../domain/unit-cost.js';
import { COST_PROFILE_REPOSITORY, type ICostProfileRepository } from '../../ports/cost-profile.repository.interface.js';
import { ApproveCostsCommand } from './approve-costs.command.js';

@CommandHandler(ApproveCostsCommand)
export class ApproveCostsHandler implements ICommandHandler<ApproveCostsCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(COST_PROFILE_REPOSITORY) private readonly costProfiles: ICostProfileRepository,
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
    private readonly products: ProductsFacade,
  ) {}

  execute({ costProfileId, userId }: ApproveCostsCommand): Promise<ICostProfileRecord> {
    return this.unitOfWork.run(async (transaction) => {
      const draft = await this.costProfiles.lock(costProfileId, transaction);
      if (!draft) throw new NotFoundError('The costs were not found.');
      assertMayApprove(draft, userId);
      // Two versions of one product are approved one after the other.
      await this.products.lockPrices(draft.productId, transaction);
      const approved = await this.costProfiles.approve(draft, userId, transaction);
      await this.auditLog.record(
        {
          actorUserId: userId,
          action: 'pricing.approveCosts',
          entityType: 'cost_profile',
          entityId: draft.id,
          details: { productId: draft.productId, version: draft.version },
        },
        transaction,
      );
      return approved;
    });
  }
}
