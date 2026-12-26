import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { ConflictError } from '#common/domain/errors.js';
import { buybackOfferedEvent } from '#events/trade-in.events.js';
import type { Buyback } from '../../../../domain/buybacks/buyback.entity.js';
import { referencePriceVnd } from '../../../../domain/valuation/catalog-price.policy.js';
import { TradeProductsFacade } from '../../../../../../catalog/products/index.js';
import { EVIDENCE_STORE, type IEvidenceStore } from '../../../shared/ports/evidence.store.interface.js';
import { BuybackChanger } from '../../services/buyback.changer.js';
import { OfferFinalPriceCommand } from './offer-final-price.command.js';

@CommandHandler(OfferFinalPriceCommand)
export class OfferFinalPriceHandler implements ICommandHandler<OfferFinalPriceCommand> {
  constructor(
    @Inject(EVIDENCE_STORE) private readonly evidence: IEvidenceStore,
    private readonly products: TradeProductsFacade,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
    private readonly changer: BuybackChanger,
  ) {}

  execute({ change, input }: OfferFinalPriceCommand): Promise<void> {
    const { inspectionEvidenceIds, ...offerInput } = input;
    return this.changer.change(change, async (buyback, transaction) => {
      buyback.assertInspected();
      const { id: requestId, userId: customerUserId, tradeProductId, preliminaryOffer, estimate } = buyback.props;
      await this.keepRecording(requestId, inspectionEvidenceIds, change.actorUserId, transaction);
      const details = buyback.offerFinal({
        ...offerInput,
        isPriceApprovedNow: await this.isPriceApprovedNow(buyback, transaction),
        tradeItem: tradeProductId === null ? null : await this.products.find(tradeProductId, transaction),
      });
      const { offer, comparison } = details;
      const { newIssueCount, resolvedIssueCount, deductionDifferenceVnd } = comparison;
      const offered = buybackOfferedEvent.of({
        requestId,
        customerUserId,
        version: buyback.props.version,
        stage: 'final',
        amountVnd: offer.amountVnd,
        earlierVnd: preliminaryOffer?.amountVnd ?? estimate?.estimateVnd ?? null,
        newIssueCount,
        resolvedIssueCount,
        deductionDifferenceVnd,
      });
      await this.events.publish([offered], { transaction });
      return { action: 'final_offer', details };
    });
  }

  private async keepRecording(
    entityId: number,
    evidenceIds: readonly number[],
    adminUserId: number,
    transaction: ITransaction,
  ): Promise<void> {
    const subject = { purpose: 'buyback_inspection', entityId } as const;
    if (evidenceIds.length > 0) await this.evidence.bind(evidenceIds, adminUserId, subject, transaction);
    else if ((await this.evidence.list(subject, undefined, transaction)).length === 0)
      throw new ConflictError('Attach the recording of the inspection before the final offer.', {
        reason: 'INSPECTION_EVIDENCE_REQUIRED',
      });
  }

  /** S was approved after the first quote, and is still the amount that was quoted. */
  private async isPriceApprovedNow(buyback: Buyback, transaction: ITransaction): Promise<boolean> {
    const { referenceProductId, referenceCondition, conditionCase, estimate } = buyback.props;
    if (referenceProductId === null) return false;
    const product = await this.products.find(referenceProductId, transaction);
    if (!product?.priceApprovedAt) return false;
    const currentVnd = referencePriceVnd(product, referenceCondition);
    const quotedVnd = conditionCase?.salePriceVnd ?? estimate?.referencePriceVnd ?? null;
    return product.condition === 'new' && quotedVnd !== null && currentVnd === quotedVnd;
  }
}
