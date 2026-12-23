import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ProductsFacade } from '../../../../products/index.js';
import type { ICostProfileRecord } from '../../../domain/unit-cost.js';
import { COST_PROFILE_REPOSITORY, type ICostProfileRepository } from '../../ports/cost-profile.repository.interface.js';
import { ProposeCostsCommand } from './propose-costs.command.js';

@CommandHandler(ProposeCostsCommand)
export class ProposeCostsHandler implements ICommandHandler<ProposeCostsCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(COST_PROFILE_REPOSITORY) private readonly costProfiles: ICostProfileRepository,
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
    private readonly products: ProductsFacade,
  ) {}

  execute({ proposal }: ProposeCostsCommand): Promise<ICostProfileRecord> {
    return this.unitOfWork.run(async (transaction) => {
      await this.products.lockPrices(proposal.productId, transaction);
      const draft = await this.costProfiles.add(proposal, transaction);
      const { productId, costs, reason, proposedByUserId: actorUserId } = proposal;
      await this.auditLog.record(
        {
          actorUserId,
          action: 'pricing.proposeCosts',
          entityType: 'cost_profile',
          entityId: draft.id,
          details: { productId, version: draft.version, reason, ...costs },
        },
        transaction,
      );
      return draft;
    });
  }
}
