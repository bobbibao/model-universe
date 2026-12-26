import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import type { INewDomainEvent } from '#common/application/events/domain-event.interface.js';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { ConflictError } from '#common/domain/errors.js';
import {
  buybackEvidenceRequestedEvent,
  buybackOfferedEvent,
  buybackReceivedEvent,
  tradeInEvidenceAddedEvent,
} from '#events/trade-in.events.js';
import type { Buyback } from '../../../../domain/buybacks/buyback.entity.js';
import { EVIDENCE_STORE, type IEvidenceStore } from '../../../shared/ports/evidence.store.interface.js';
import { BuybackChanger } from '../../services/buyback.changer.js';
import type { IStepNote } from '../../../shared/services/request-change.interface.js';
import { type BuybackStep, TakeBuybackStepCommand } from './take-buyback-step.command.js';
import { PoliciesFacade } from '../../../../../../operations/policies/index.js';

@CommandHandler(TakeBuybackStepCommand)
export class TakeBuybackStepHandler implements ICommandHandler<TakeBuybackStepCommand> {
  constructor(
    @Inject(EVIDENCE_STORE) private readonly evidence: IEvidenceStore,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
    private readonly changer: BuybackChanger,
    private readonly policies: PoliciesFacade,
  ) {}

  execute({ change, step }: TakeBuybackStepCommand): Promise<void> {
    return this.changer.change(change, async (buyback, transaction) => {
      const details = await this.take(buyback, step, change.actorUserId, transaction);
      await this.events.publish(this.eventsOf(buyback, step), { transaction });
      return { action: step.action, details };
    });
  }

  private async take(
    buyback: Buyback,
    step: BuybackStep,
    actorUserId: number,
    transaction: ITransaction,
  ): Promise<IStepNote['details']> {
    switch (step.action) {
      case 'add_evidence': {
        const { id: entityId, userId } = buyback.props;
        await this.evidence.bind(step.evidenceIds, userId, { purpose: 'buyback', entityId }, transaction);
        return buyback.addEvidence(step.evidenceIds, step.note);
      }
      case 'send_item':
        return buyback.sendItem(step.inboundReference, await this.approvedPolicyVersion(transaction));
      case 'request_review':
        return buyback.requestReview(step.reason);
      case 'accept':
        return buyback.accept();
      case 'reject':
        return buyback.reject(step.reason);
      case 'cancel':
        return buyback.cancel(step.reason);
      case 'accept_return':
        return buyback.acceptReturn();
      case 'request_evidence':
        return buyback.requestEvidence(step.evidenceRequest);
      case 'preliminary_offer':
        return buyback.offerPreliminary(step.amountVnd, step.details);
      case 'received':
        return buyback.receive(step.inspection);
      case 'return_offer':
        return buyback.offerReturn(step.details);
      case 'return_dispatched':
        return buyback.dispatchReturn(step.tracking);
      case 'approve_trade_refund':
        return buyback.approveTradeRefund(actorUserId);
    }
  }

  private async approvedPolicyVersion(transaction: ITransaction): Promise<number> {
    const policy = await this.policies.findLatest('buyback', transaction);
    if (!policy)
      throw new ConflictError('The owner must approve the buyback policy first.', {
        reason: 'POLICY_APPROVAL_REQUIRED',
      });
    return policy.version;
  }

  private eventsOf({ props }: Buyback, step: BuybackStep): INewDomainEvent[] {
    const { id: requestId, userId: customerUserId, version, preliminaryOffer, estimate, asset } = props;
    const request = { requestId, customerUserId, version };
    switch (step.action) {
      case 'add_evidence':
        return [tradeInEvidenceAddedEvent.of({ service: 'buyback', ...request })];
      case 'request_evidence':
        return [buybackEvidenceRequestedEvent.of({ ...request, evidenceRequest: step.evidenceRequest })];
      case 'preliminary_offer':
        return preliminaryOffer
          ? [
              buybackOfferedEvent.of({
                ...request,
                stage: 'preliminary',
                amountVnd: preliminaryOffer.amountVnd,
                earlierVnd: null,
                newIssueCount: 0,
                resolvedIssueCount: 0,
                deductionDifferenceVnd: 0,
              }),
            ]
          : [];
      case 'received': {
        const expectedVnd = preliminaryOffer?.amountVnd ?? estimate?.estimateVnd ?? null;
        return [buybackReceivedEvent.of({ ...request, modelName: asset.name, expectedVnd })];
      }
      default:
        return [];
    }
  }
}
