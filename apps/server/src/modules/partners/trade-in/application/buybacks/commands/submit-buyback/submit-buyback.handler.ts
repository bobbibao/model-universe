import { createHash } from 'node:crypto';
import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { tradeInRequestedEvent } from '#events/trade-in.events.js';
import { estimateBuyback } from '../../../../domain/buybacks/buyback-price.policy.js';
import { Buyback, type ITradeItem } from '../../../../domain/buybacks/buyback.entity.js';
import { BUYBACK_REPOSITORY, type IBuybackRepository } from '../../ports/buyback.repository.interface.js';
import { ConditionsFacade } from '../../../../../../catalog/conditions/index.js';
import { ConditionCaseResolver } from '../../../condition-cases/services/condition-case.resolver.js';
import { TradeItemFinder } from '../../../valuation/services/trade-item.finder.js';
import { UnitPhotosBinder } from '../../../units/services/unit-photos.binder.js';
import { SubmitBuybackCommand } from './submit-buyback.command.js';

/** Photos of a unit, and one more when the customer names an issue. */
const MIN_PHOTOS_WITH_ISSUES = 4;

@CommandHandler(SubmitBuybackCommand)
export class SubmitBuybackHandler implements ICommandHandler<SubmitBuybackCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(BUYBACK_REPOSITORY) private readonly buybacks: IBuybackRepository,
    private readonly conditions: ConditionsFacade,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
    private readonly resolver: ConditionCaseResolver,
    private readonly tradeItems: TradeItemFinder,
    private readonly photos: UnitPhotosBinder,
  ) {}

  execute({ userId, requestKey, input }: SubmitBuybackCommand): Promise<number> {
    const requestDigest = createHash('sha256').update(JSON.stringify(input)).digest('hex');
    const key = { userId, requestKey, requestDigest };
    return this.unitOfWork.run(async (transaction) => {
      const known = await this.buybacks.findByKey(userId, requestKey, transaction);
      if (known) {
        known.assertSameRequest(key);
        return known.props.id;
      }
      const { asset, declaredIssues, hasSeriousDamage, evidenceIds } = input;
      const { isConditionMatched, ...unit } = await this.resolver.resolve(input, transaction);
      const { conditionCase } = unit;
      const estimate = estimateBuyback(conditionCase?.salePriceVnd ?? null, declaredIssues, {
        hasSeriousDamage,
        isApproved: Boolean(conditionCase?.approvedAt),
        isConditionMatched,
      });
      const tradeItem = await this.findTradeItem(input.tradeProductId, transaction);
      const id = await this.buybacks.nextId(transaction);
      const { photos, hasVideo } = await this.photos.bind(
        evidenceIds,
        userId,
        { service: 'buyback', entityId: id },
        transaction,
      );
      const missingEvidence = [
        ...(hasVideo ? [] : ['Video quay toàn bộ sản phẩm, part và phụ kiện.']),
        ...(declaredIssues.length > 0 && photos.length < MIN_PHOTOS_WITH_ISSUES
          ? ['Ảnh cận cảnh các lỗi đã khai báo.']
          : []),
      ];
      const submission = { ...key, ...unit, asset, declaredIssues, estimate };
      const buyback = Buyback.submit(id, submission, { missingEvidence, tradeItem }, new Date());
      await this.buybacks.add(buyback, transaction);
      if (conditionCase)
        await this.conditions.remember(conditionCase.conditionNodeIds, { type: 'buyback', id }, transaction);
      await this.announce(buyback, missingEvidence, transaction);
      return id;
    });
  }

  private async findTradeItem(productId: number | undefined, transaction: ITransaction): Promise<ITradeItem | null> {
    return productId === undefined ? null : this.tradeItems.lock(productId, transaction);
  }

  private async announce(
    { props }: Buyback,
    missingEvidence: readonly string[],
    transaction: ITransaction,
  ): Promise<void> {
    const { id, userId, version, asset, conditionCase, conditionCaseStatus, declaredIssues, estimate } = props;
    const { tradeQuote, tradeProductId } = props;
    const details = { version, asset, conditionCase, declaredIssues, estimate, missingEvidence, tradeQuote };
    await this.buybacks.addEvent({ requestId: id, actorUserId: userId, action: 'submitted', details }, transaction);
    const requested = tradeInRequestedEvent.of({
      service: 'buyback',
      requestId: id,
      customerUserId: userId,
      version,
      modelName: asset.name,
      needsConditionDecision: conditionCaseStatus === 'pending',
      tradeProductId,
      isEvidenceMissing: missingEvidence.length > 0,
    });
    await this.events.publish([requested], { transaction });
  }
}
