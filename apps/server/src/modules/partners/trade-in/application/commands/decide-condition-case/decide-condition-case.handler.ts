import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError, InvalidRequestError } from '#common/domain/errors.js';
import { conditionCaseDecidedEvent } from '#events/trade-in.events.js';
import type { Buyback, ICaseDecision } from '../../../domain/buyback.entity.js';
import { catalogPrices } from '../../../domain/catalog-price.policy.js';
import {
  combinationKey,
  conditionPath,
  type IConditionCase,
  type ItemType,
  normalizeConditions,
} from '../../../domain/condition-case.policy.js';
import type { Pawn } from '../../../domain/pawn.entity.js';
import { CATALOG, type ICatalog, type ICatalogProduct } from '../../ports/catalog.interface.js';
import { BuybackChanger } from '../../services/buyback.changer.js';
import { PawnChanger } from '../../services/pawn.changer.js';
import type { IRequestChanger } from '../../services/request-change.interface.js';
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
    @Inject(CATALOG) private readonly catalog: ICatalog,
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
      await this.catalog.lockIdentities(transaction);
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
      await this.catalog.rememberConditions(proposed.conditionNodeIds, user, transaction);
      if (decision.result === 'resolved')
        await this.catalog.rememberConditions(decision.conditionCase.conditionNodeIds, user, transaction);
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
    const nodes = await this.catalog.conditionNodes(transaction);
    const itemType = approved.itemTypeKey ?? proposed.itemTypeKey;
    const conditionNodeIds = normalizeConditions(
      approved.conditionNodeIds ?? proposed.conditionNodeIds,
      nodes,
      itemType,
    );
    const base = await this.findBase(approved.baseProductId, transaction);
    const familyId = approved.modelFamilyId ?? base?.modelFamilyId ?? proposed.modelFamilyId;
    const family = familyId === null ? null : await this.catalog.findFamily(familyId, transaction);
    if (!family) throw new InvalidRequestError('Choose a model of the catalog, or add the model there first.');
    if (family.modelCode !== modelCode)
      throw new ConflictError('The model code is not that of the unit the customer sends.');

    const combination = { modelFamilyId: family.id, itemType, conditionNodeIds };
    const product =
      (await this.findExisting(combination, approved.salePriceVnd, transaction)) ??
      (await this.addVariant(combination, base, approved, approvedByUserId, transaction));
    await this.catalog.rememberConditions(conditionNodeIds, { type: 'product', id: product.id }, transaction);
    const now = new Date();
    return {
      modelFamilyId: family.id,
      itemTypeKey: itemType,
      conditionNodeIds,
      labels: conditionNodeIds.map((id) => conditionPath(id, nodes)),
      otherCondition: '',
      productId: product.id,
      salePriceVnd: product.sellingPriceVnd,
      approvedAt: (product.priceApprovedAt ?? now).toISOString(),
      capturedAt: now.toISOString(),
    };
  }

  private async findBase(productId: number | undefined, transaction: ITransaction): Promise<ICatalogProduct | null> {
    const product = productId === undefined ? null : await this.catalog.findProduct(productId, transaction);
    return product?.partnerId === null ? product : null;
  }

  /** The product that has these conditions already. Its price is changed in the catalog, never here. */
  private async findExisting(
    { modelFamilyId, itemType, conditionNodeIds }: ICombination,
    salePriceVnd: number | undefined,
    transaction: ITransaction,
  ): Promise<ICatalogProduct | null> {
    const key = combinationKey(modelFamilyId, itemType, conditionNodeIds);
    const product = await this.catalog.findByCombination(key, transaction);
    if (!product) return null;
    if (!product.isAvailable || product.needsReview || !product.priceApprovedAt || !product.isServiceReference)
      throw new ConflictError('Approve the price and the state of this product in the catalog first.');
    if (salePriceVnd !== undefined && salePriceVnd !== product.sellingPriceVnd)
      throw new ConflictError('This combination has a price already. Change it at the product when it is wrong.');
    return product;
  }

  private async addVariant(
    { modelFamilyId, itemType, conditionNodeIds }: ICombination,
    chosenBase: ICatalogProduct | null,
    { salePriceVnd = null }: { readonly salePriceVnd?: number | null | undefined },
    approvedByUserId: number,
    transaction: ITransaction,
  ): Promise<ICatalogProduct> {
    const base = chosenBase ?? (await this.catalog.findFirstOfFamily(modelFamilyId, transaction));
    if (!base) throw new InvalidRequestError('The model has no product to start from.');
    return this.catalog.addVariant(
      {
        modelFamilyId,
        baseProductId: base.id,
        itemType,
        conditionNodeIds,
        combinationKey: combinationKey(modelFamilyId, itemType, conditionNodeIds),
        prices: catalogPrices(salePriceVnd),
        approvedByUserId,
      },
      transaction,
    );
  }
}
