import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import { ADJUSTMENT_REASONS, StockFacade } from '../../../../../catalog/inventory/index.js';
import { ProductChangesFacade } from '../../../../../catalog/products/index.js';
import type { IProposalProps } from '../../../domain/proposal.entity.js';
import { type IProposalRepository, PROPOSAL_REPOSITORY } from '../../ports/proposal.repository.interface.js';
import { DecideProposalCommand } from './decide-proposal.command.js';

@CommandHandler(DecideProposalCommand)
export class DecideProposalHandler implements ICommandHandler<DecideProposalCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(PROPOSAL_REPOSITORY) private readonly proposals: IProposalRepository,
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
    private readonly products: ProductChangesFacade,
    private readonly stocks: StockFacade,
  ) {}

  execute({ proposalId, decision, userId }: DecideProposalCommand): Promise<void> {
    return this.unitOfWork.run(async (transaction) => {
      const proposal = await this.proposals.lock({ id: proposalId }, transaction);
      if (!proposal) throw new NotFoundError('The proposal was not found.');
      proposal.end(decision, userId, new Date());
      if (decision === 'approved') await this.carryOut(proposal.props, userId, transaction);
      await this.proposals.save(proposal, transaction);
      const { productId, change } = proposal.props;
      await this.auditLog.record(
        {
          ...{ actorUserId: userId, action: `adminMcp.${decision}`, entityType: 'product', entityId: productId },
          details: { proposalId, kind: change.kind, before: change.before, after: change.after },
        },
        transaction,
      );
    });
  }

  /** The rules look at the product again: what changed since the proposal refuses it. */
  private async carryOut({ productId, change, why }: IProposalProps, userId: number, transaction: ITransaction) {
    if (change.kind === 'stock') {
      const count = { productId, stock: change.after.stock, expectedStock: change.before.stock };
      const reason = ADJUSTMENT_REASONS.find((known) => known === change.stockReason) ?? 'other';
      await this.stocks.correct({ ...count, reason, note: why, adjustedByUserId: userId }, transaction);
      return;
    }
    const { sellingPriceVnd } = change.after;
    await this.products.changePrice(productId, { sellingPriceVnd, expected: change.before }, userId, transaction);
  }
}
