import { randomUUID } from 'node:crypto';
import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { InvalidRequestError } from '#common/domain/errors.js';
import { tradeInEvidenceAddedEvent } from '#events/trade-in.events.js';
import { parsePawnPolicy } from '../../../domain/pawn-interest.policy.js';
import type { IGovernanceRecord, Pawn } from '../../../domain/pawn.entity.js';
import { CATALOG, type ICatalog } from '../../ports/catalog.interface.js';
import { EVIDENCE_STORE, type IEvidenceStore } from '../../ports/evidence.store.interface.js';
import { type IPawnRepository, PAWN_REPOSITORY } from '../../ports/pawn.repository.interface.js';
import { type IShopRecords, SHOP_RECORDS } from '../../ports/shop-records.interface.js';
import { PawnChanger } from '../../services/pawn.changer.js';
import type { IStepNote } from '../../services/request-change.interface.js';
import { type IPawnQuoteInput, type PawnStep, TakePawnStepCommand } from './take-pawn-step.command.js';

type StepOf<TAction extends PawnStep['action']> = Extract<PawnStep, { readonly action: TAction }>;
type Details = IStepNote['details'];

interface IStepContext {
  readonly actorUserId: number;
  readonly now: Date;
  readonly transaction: ITransaction;
}

@CommandHandler(TakePawnStepCommand)
export class TakePawnStepHandler implements ICommandHandler<TakePawnStepCommand> {
  constructor(
    @Inject(PAWN_REPOSITORY) private readonly pawns: IPawnRepository,
    @Inject(EVIDENCE_STORE) private readonly evidence: IEvidenceStore,
    @Inject(SHOP_RECORDS) private readonly records: IShopRecords,
    @Inject(CATALOG) private readonly catalog: ICatalog,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
    private readonly changer: PawnChanger,
  ) {}

  execute({ change, step }: TakePawnStepCommand): Promise<void> {
    const { actorUserId } = change;
    return this.changer.change(change, async (pawn, transaction) => {
      const details = await this.take(pawn, step, { actorUserId, now: new Date(), transaction });
      return { action: step.action, details };
    });
  }

  private async take(pawn: Pawn, step: PawnStep, context: IStepContext): Promise<Details> {
    const { now, transaction } = context;
    switch (step.action) {
      case 'accept':
        return pawn.accept(step.isDisposalAccepted);
      case 'attach_contract':
        return this.attachContract(pawn, step.evidenceIds, transaction);
      case 'request_extension':
        return pawn.requestExtension(
          { id: randomUUID(), proposedDueAt: step.proposedDueAt, reason: step.reason },
          await this.paymentsOf(pawn, transaction),
          now,
        );
      case 'raise_dispute':
      case 'mark_dispute':
        return this.dispute(pawn, step.reason, context);
      case 'cancel':
        return pawn.cancel(step.reason);
      case 'condition_evidence_added':
        return this.addCaseEvidence(pawn, step.evidenceIds, context);
      case 'quote':
        return pawn.quote(await this.termsOf(step, transaction));
      case 'confirm_contract':
        return pawn.confirmContract(step.contractReference);
      case 'receive_asset':
        return pawn.receiveAsset(step.custodyReference, step.inspection, now);
      case 'extension_decision':
        return pawn.decideExtension(step.isAccepted, step.reason, await this.paymentsOf(pawn, transaction), now);
      case 'handback':
        return pawn.handBack(step.reason, pawn.balance(await this.paymentsOf(pawn, transaction), now), now);
      case 'verify_documents':
        return pawn.verifyDocuments(await this.prove(pawn, step, context));
      case 'resolve_dispute':
        return pawn.resolveDispute(await this.prove(pawn, step, context));
      case 'title_transfer':
        return pawn.transferTitle(await this.prove(pawn, step, context));
      case 'record_notice':
        return this.recordNotice(pawn, step, context);
      case 'compliance_disposal':
        return pawn.approveDisposal('compliance', await this.approve(pawn, step.reference, context), now);
      case 'finance_disposal':
        return pawn.approveDisposal('finance', await this.approve(pawn, step.reference, context), now);
      case 'dispose': {
        const { reason, disposalReference } = step;
        const settlement = pawn.balance(await this.paymentsOf(pawn, transaction), now);
        return pawn.dispose({ reason, disposalReference }, settlement, now);
      }
    }
  }

  private paymentsOf({ props: { id } }: Pawn, transaction: ITransaction) {
    return this.pawns.listPayments(id, transaction);
  }

  /** The scans of the signed agreement are new files, not the photos of the unit. */
  private async attachContract(
    pawn: Pawn,
    evidenceIds: readonly number[],
    transaction: ITransaction,
  ): Promise<Details> {
    const { id: entityId, userId } = pawn.props;
    const subject = { purpose: 'pawn', entityId } as const;
    const known = await this.evidence.list(subject, userId, transaction);
    if (known.some(({ id }) => evidenceIds.includes(id)))
      throw new InvalidRequestError('Upload scans of the signed agreement itself.');
    const files = await this.evidence.bind(evidenceIds, userId, subject, transaction);
    return pawn.attachContract(files.map(({ id }) => id));
  }

  /** The rules the owner approved last; the contract keeps them for ever. */
  private async termsOf(input: IPawnQuoteInput, transaction: ITransaction): Promise<Parameters<Pawn['quote']>[0]> {
    const approved = await this.records.findPolicy('pawn', transaction);
    const policy = parsePawnPolicy(approved?.settings);
    const { appraisalVnd, principalVnd, termDays, contractText, disposalAfterGrace } = input;
    const terms = { appraisalVnd, principalVnd, termDays, contractText, disposalAfterGrace };
    return { ...terms, policyVersion: approved?.version ?? 0, policy };
  }

  /** Somebody else may own the unit, so nobody can buy it for now. */
  private async dispute(pawn: Pawn, reason: string, { actorUserId, now, transaction }: IStepContext): Promise<Details> {
    const details = pawn.raiseDispute({ by: actorUserId, at: now.toISOString(), reason });
    const { productId } = pawn.props;
    if (productId !== null) await this.catalog.quarantine(productId, transaction);
    return details;
  }

  private async addCaseEvidence(
    pawn: Pawn,
    evidenceIds: readonly number[],
    { transaction }: IStepContext,
  ): Promise<Details> {
    const { id: requestId, userId: customerUserId } = pawn.props;
    await this.evidence.bind(evidenceIds, customerUserId, { purpose: 'pawn', entityId: requestId }, transaction);
    const details = pawn.addCaseEvidence(evidenceIds);
    const { version } = pawn.props;
    const added = tradeInEvidenceAddedEvent.of({ service: 'pawn', requestId, customerUserId, version });
    await this.events.publish([added], { transaction });
    return details;
  }

  private async recordNotice(pawn: Pawn, step: StepOf<'record_notice'>, context: IStepContext): Promise<Details> {
    const { servedAt, eligibleAt } = step;
    if (servedAt > context.now || eligibleAt < servedAt)
      throw new InvalidRequestError('A notice was served in the past, and its waiting period ends after that.');
    const { by, reference, evidenceIds } = await this.prove(pawn, step, context);
    return pawn.recordNotice({
      by,
      reference,
      ...(evidenceIds && { evidenceIds }),
      servedAt: servedAt.toISOString(),
      eligibleAt: eligibleAt.toISOString(),
    });
  }

  private async prove(
    { props: { id: entityId } }: Pawn,
    { reference, evidenceIds }: { readonly reference: string; readonly evidenceIds: readonly number[] },
    { actorUserId, now, transaction }: IStepContext,
  ): Promise<IGovernanceRecord> {
    const files = await this.evidence.bind(evidenceIds, actorUserId, { purpose: 'pawn', entityId }, transaction);
    return { by: actorUserId, at: now.toISOString(), reference, evidenceIds: files.map(({ id }) => id) };
  }

  private async approve(
    pawn: Pawn,
    reference: string,
    { actorUserId, now, transaction }: IStepContext,
  ): Promise<IGovernanceRecord> {
    const settlement = pawn.balance(await this.paymentsOf(pawn, transaction), now);
    return { by: actorUserId, at: now.toISOString(), reference, settlement };
  }
}
