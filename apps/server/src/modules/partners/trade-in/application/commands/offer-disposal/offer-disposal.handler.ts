import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { InvalidRequestError } from '#common/domain/errors.js';
import {
  DISPOSAL_RULE,
  type IDisposalCost,
  type IDisposalEntry,
  type IDisposalStatement,
} from '../../../domain/pawn-disposal.policy.js';
import { EVIDENCE_STORE, type IEvidenceStore } from '../../ports/evidence.store.interface.js';
import { type IPawnRepository, PAWN_REPOSITORY } from '../../ports/pawn.repository.interface.js';
import { type IShopRecords, SHOP_RECORDS } from '../../ports/shop-records.interface.js';
import { DisposalReader } from '../../services/disposal.reader.js';
import { PawnChanger } from '../../services/pawn.changer.js';
import { type IDisposalOfferInput, OfferDisposalCommand } from './offer-disposal.command.js';

/** Lock order: order of the sale, contract. */
@CommandHandler(OfferDisposalCommand)
export class OfferDisposalHandler implements ICommandHandler<OfferDisposalCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(PAWN_REPOSITORY) private readonly pawns: IPawnRepository,
    @Inject(EVIDENCE_STORE) private readonly evidence: IEvidenceStore,
    @Inject(SHOP_RECORDS) private readonly records: IShopRecords,
    private readonly disposals: DisposalReader,
    private readonly changer: PawnChanger,
  ) {}

  execute({ change, input }: OfferDisposalCommand): Promise<void> {
    const { requestId, actorUserId, expectedVersion } = change;
    const { orderItemId, agreementText } = input;
    return this.unitOfWork.run(async (transaction) => {
      await this.records.lockSaleOrders([orderItemId], transaction);
      const pawn = await this.changer.lock(change, transaction);
      pawn.assertDisposed();
      pawn.assertVersion(expectedVersion);
      const sale = await this.disposals.sale(pawn, orderItemId, transaction);
      const entries = await this.pawns.listDisposalEntries(requestId, transaction);
      const earlier = entries.findLast((entry) => entry.orderItemId === orderItemId);
      if (earlier && input.costs.length > 0)
        throw new InvalidRequestError('A correction of the proceeds cannot charge the costs again.');

      const costs = await this.proveCosts(input.costs, entries, change, transaction);
      const costsVnd = costs.reduce((sum, { amountVnd }) => sum + amountVnd, 0);
      if (costsVnd > sale.netProceedsVnd) throw new InvalidRequestError('The costs are more than the sale brought in.');
      const previousProceedsVnd = earlier?.statement?.netProceedsVnd ?? 0;
      const now = new Date();
      const amountVnd = sale.netProceedsVnd - previousProceedsVnd;
      const planned = this.disposals.plannedSale({ orderItemId, amountVnd, costsVnd }, now);
      const amounts = await this.disposals.amounts(pawn, [...entries, planned], now, transaction);
      const { interestVnd, principalAppliedVnd, interestAppliedVnd, remainingVnd, surplusVnd } = amounts;
      const statement: IDisposalStatement = {
        ...sale,
        previousProceedsVnd,
        costs,
        rule: DISPOSAL_RULE,
        status: 'offered',
        asOf: now.toISOString(),
        interestVnd,
        principalAppliedVnd,
        interestAppliedVnd,
        remainingVnd,
        surplusVnd,
        agreementText,
        signatureEvidenceIds: [],
        payoutAccount: null,
      };
      const details = pawn.offerDisposal(statement);
      await this.changer.record(pawn, actorUserId, { action: 'disposal_offered', details }, transaction);
    });
  }

  /** Every cost has a paper of its own that no statement counted before. */
  private async proveCosts(
    costs: IDisposalOfferInput['costs'],
    entries: readonly IDisposalEntry[],
    { requestId, actorUserId }: OfferDisposalCommand['change'],
    transaction: ITransaction,
  ): Promise<IDisposalCost[]> {
    if (costs.length === 0) return [];
    const subject = { purpose: 'pawn_settlement', entityId: requestId } as const;
    const evidenceIds = costs.map(({ evidenceId }) => evidenceId);
    if (new Set(evidenceIds).size !== costs.length)
      throw new InvalidRequestError('Each cost needs a paper of its own.');
    const files = await this.evidence.bind(evidenceIds, actorUserId, subject, transaction);
    const hashes = new Map(files.map(({ id, sha256 }) => [id, sha256]));
    const charged = entries.flatMap(({ statement }) => statement?.costs ?? []).map((cost) => cost.evidenceSha256);
    const all = [...hashes.values(), ...charged];
    if (new Set(hashes.values()).size !== costs.length || new Set(all).size !== all.length)
      throw new InvalidRequestError('This paper was charged before.');
    return costs.map((cost) => ({ ...cost, evidenceSha256: hashes.get(cost.evidenceId) ?? '' }));
  }
}
