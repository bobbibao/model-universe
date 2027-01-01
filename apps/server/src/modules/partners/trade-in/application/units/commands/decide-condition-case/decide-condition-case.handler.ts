import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError, InvalidRequestError } from '#common/domain/errors.js';
import { conditionCaseDecidedEvent } from '#events/trade-in.events.js';
import type { Buyback, ICaseDecision } from '../../../../domain/buyback.entity.js';
import type { IConditionCase, ItemType } from '../../../../domain/condition-case.policy.js';
import type { Pawn } from '../../../../domain/pawn.entity.js';
import { ConditionsFacade } from '../../../../../../catalog/conditions/index.js';
import { type ITradeProduct, TradeProductsFacade } from '../../../../../../catalog/products/index.js';
import { BuybackChanger } from '../../../buybacks/buyback.changer.js';
import { PawnChanger } from '../../../pawns/pawn.changer.js';
import type { IRequestChanger } from '../../../request-change.interface.js';
import { DecideConditionCaseCommand, type IApprovedCase } from './decide-condition-case.command.js';

interface ICombination {
  readonly modelFamilyId: number;
  readonly itemType: ItemType;
  readonly conditionNodeIds: readonly number[];
}

/** Lock order: identities of the catalog, then the request. */
@CommandHandler(DecideConditionCaseCommand)
export class DecideConditionCaseHandler implements ICommandHandler<DecideConditionCaseCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    private readonly conditions: ConditionsFacade,
    private readonly products: TradeProductsFacade,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
    private readonly buybacks: BuybackChanger,
    private readonly pawns: PawnChanger,
  ) {}

  execute(command: DecideConditionCaseCommand): Promise<void> {
    return command.service === 'buyback' ? this.decide(command, this.buybacks) : this.decide(command, this.pawns);
  }

  private decide<TRequest extends Buyback | Pawn>(
    { service, change, review }: DecideConditionCaseCommand,
    changer: IRequestChanger<TRequest>,
  ): Promise<void> {
    const { requestId, expectedVersion, actorUserId } = change;
    return this.unitOfWork.run(async (transaction) => {
      await this.conditions.lock(transaction);
      const request = await changer.lock(change, transaction);
      request.assertVersion(expectedVersion);
      const { conditionCase: proposed, asset, userId: customerUserId } = request.props;
      if (!proposed) throw new ConflictError('The request has no condition to decide about.');

      const { note } = review;
      const decision: ICaseDecision =
        review.action === 'approve'
          ? {
              result: 'resolved',
              note,
              conditionCase: await this.approve(proposed, review, asset.modelCode, actorUserId, transaction),
            }
          : { result: review.action === 'reject' ? 'rejected' : 'needs_evidence', note };
      const details = request.decideCase(decision);
      await changer.record(request, actorUserId, { action: `condition_case_${decision.result}`, details }, transaction);

      const user = { type: service, id: requestId };
      await this.conditions.remember(proposed.conditionNodeIds, user, transaction);
      if (decision.result === 'resolved')
        await this.conditions.remember(decision.conditionCase.conditionNodeIds, user, transaction);
      const { version } = request.props;
      const decided = conditionCaseDecidedEvent.of({
        service,
        requestId,
        customerUserId,
        version,
        result: decision.result,
        note,
      });
      await this.events.publish([decided], { transaction });
    });
  }

  private async approve(
    proposed: IConditionCase,
    approved: IApprovedCase,
    modelCode: string,
    approvedByUserId: number,
    transaction: ITransaction,
  ): Promise<IConditionCase> {
    const itemType = approved.itemTypeKey ?? proposed.itemTypeKey;
    const { nodeIds: conditionNodeIds, labels } = await this.conditions.choose(
      { nodeIds: approved.conditionNodeIds ?? proposed.conditionNodeIds, itemType },
      transaction,
    );
    const base = await this.findBase(approved.baseProductId, transaction);
    const familyId = approved.modelFamilyId ?? base?.modelFamilyId ?? proposed.modelFamilyId;
    const family = familyId === null ? null : await this.conditions.findFamily(familyId, transaction);
    if (family?.partnerId !== null)
      throw new InvalidRequestError('Choose a model of the catalog, or add the model there first.', {
        reason: 'UNIT_MODEL_UNKNOWN',
      });
    if (family.modelCode !== modelCode)
      throw new ConflictError('The model code is not that of the unit the customer sends.', {
        reason: 'UNIT_MODEL_CODE',
      });

    const combination = { modelFamilyId: family.id, itemType, conditionNodeIds };
    const product =
      (await this.findExisting(combination, approved.salePriceVnd, transaction)) ??
      (await this.addVariant(combination, base, approved, approvedByUserId, transaction));
    await this.conditions.remember(conditionNodeIds, { type: 'product', id: product.id }, transaction);
    const now = new Date();
    return {
      modelFamilyId: family.id,
      itemTypeKey: itemType,
      conditionNodeIds,
      labels,
      otherCondition: '',
      productId: product.id,
      salePriceVnd: product.sellingPriceVnd,
      approvedAt: (product.priceApprovedAt ?? now).toISOString(),
      capturedAt: now.toISOString(),
    };
  }

  private async findBase(productId: number | undefined, transaction: ITransaction): Promise<ITradeProduct | null> {
    const product = productId === undefined ? null : await this.products.find(productId, transaction);
    return product?.partnerId === null ? product : null;
  }

  /** The product that has these conditions already. Its price is changed in the catalog, never here. */
  private async findExisting(
    { modelFamilyId, itemType, conditionNodeIds }: ICombination,
    salePriceVnd: number | undefined,
    transaction: ITransaction,
  ): Promise<ITradeProduct | null> {
    const key = this.conditions.combinationKey({ partnerId: null, modelFamilyId, itemType, conditionNodeIds });
    const product = await this.products.findByCombination(key, transaction);
    if (!product) return null;
    if (!product.isAvailable || product.needsReview || !product.priceApprovedAt || !product.isServiceReference)
      throw new ConflictError('Approve the price and the state of this product in the catalog first.', {
        reason: 'UNIT_PRODUCT_UNAPPROVED',
      });
    if (salePriceVnd !== undefined && salePriceVnd !== product.sellingPriceVnd)
      throw new ConflictError('This combination has a price already. Change it at the product when it is wrong.', {
        reason: 'UNIT_PRICE_EXISTS',
      });
    return product;
  }

  private async addVariant(
    { modelFamilyId, itemType, conditionNodeIds }: ICombination,
    chosenBase: ITradeProduct | null,
    { salePriceVnd }: Pick<IApprovedCase, 'salePriceVnd'>,
    approvedByUserId: number,
    transaction: ITransaction,
  ): Promise<ITradeProduct> {
    const base = chosenBase ?? (await this.products.findFirstOfModel(modelFamilyId, transaction));
    if (!base) throw new InvalidRequestError('The model has no product to start from.', { reason: 'UNIT_MODEL_EMPTY' });
    if (salePriceVnd === undefined)
      throw new InvalidRequestError('Enter the selling price S of this combination.', { reason: 'UNIT_PRICE_MISSING' });
    return this.products.addVariant(
      { modelFamilyId, base, itemType, conditionNodeIds, sellingPriceVnd: salePriceVnd, approvedByUserId },
      transaction,
    );
  }
}
