import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { InvalidRequestError } from '#common/domain/errors.js';
import type { Pawn } from '../../../../domain/pawns/pawn.entity.js';
import { EVIDENCE_STORE, type IEvidenceStore } from '../../../shared/ports/evidence.store.interface.js';
import { type IPawnRepository, PAWN_REPOSITORY } from '../../ports/pawn.repository.interface.js';
import { PawnChanger } from '../../services/pawn.changer.js';
import { DecideDisposalCommand } from './decide-disposal.command.js';

@CommandHandler(DecideDisposalCommand)
export class DecideDisposalHandler implements ICommandHandler<DecideDisposalCommand> {
  constructor(
    @Inject(EVIDENCE_STORE) private readonly evidence: IEvidenceStore,
    @Inject(PAWN_REPOSITORY) private readonly pawns: IPawnRepository,
    private readonly changer: PawnChanger,
  ) {}

  execute({ change, decision }: DecideDisposalCommand): Promise<void> {
    return this.changer.change(change, async (pawn, transaction) => {
      pawn.assertDisposed();
      if (decision.decision === 'withdraw')
        return { action: 'disposal_withdrawn', details: pawn.withdrawDisposal(decision.reason) };
      const { evidenceIds, isAccrualAcknowledged, payoutAccount } = decision;
      const signatureEvidenceIds = await this.bindSignatures(pawn, evidenceIds, transaction);
      const details = pawn.acceptDisposal({ signatureEvidenceIds, isAccrualAcknowledged, payoutAccount });
      return { action: 'disposal_accepted', details };
    });
  }

  /** A signature under an earlier statement does not count for this one. */
  private async bindSignatures(
    { props: { id: entityId, userId } }: Pawn,
    evidenceIds: readonly number[],
    transaction: ITransaction,
  ): Promise<number[]> {
    const subject = { purpose: 'pawn_settlement', entityId } as const;
    const files = await this.evidence.bind(evidenceIds, userId, subject, transaction);
    const earlierIds = await this.pawns.listSignatureIds(entityId, transaction);
    const earlier = new Set((await this.evidence.listByIds(earlierIds, transaction)).map(({ sha256 }) => sha256));
    if (files.some(({ sha256 }) => earlier.has(sha256)))
      throw new InvalidRequestError('Upload new scans of the signed current statement.');
    return files.map(({ id }) => id);
  }
}
