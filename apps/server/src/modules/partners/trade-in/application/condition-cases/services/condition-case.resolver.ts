import { Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { InvalidRequestError, NotFoundError } from '#common/domain/errors.js';
import { referencePriceVnd } from '../../../domain/valuation/catalog-price.policy.js';
import type { IConditionCase, ItemType } from '../../../domain/condition-cases/condition-case.policy.js';
import { ConditionsFacade } from '../../../../../catalog/conditions/index.js';
import { type ITradeProduct, TradeProductsFacade } from '../../../../../catalog/products/index.js';

/** What the customer chose about their unit. */
export interface IUnitDescription {
  /** The product of the shop it is like. */
  readonly referenceProductId?: number | undefined;
  readonly referenceCondition?: ItemType | undefined;
  readonly modelFamilyId?: number | undefined;
  readonly itemTypeKey?: ItemType | undefined;
  readonly conditionNodeIds?: readonly number[] | undefined;
  readonly otherCondition?: string | undefined;
}

export interface IResolvedUnit {
  /** `null`: the customer named no product and no condition, so an admin prices the unit. */
  readonly conditionCase: IConditionCase | null;
  readonly conditionCaseStatus: 'pending' | 'resolved';
  readonly referenceProductId: number | null;
  readonly referenceCondition: ItemType;
  /** The customer described the unit, and the shop sells exactly that. */
  readonly isConditionMatched: boolean;
}

const hasOwnDescription = (unit: IUnitDescription): boolean =>
  Boolean(unit.modelFamilyId ?? unit.itemTypeKey ?? unit.otherCondition) || (unit.conditionNodeIds?.length ?? 0) > 0;

/** When S of this product was approved for buyback and pawn; `null` when it may not be used. */
const approvedAtOf = (product: ITradeProduct | null, priceVnd: number | null): Date | null =>
  product?.isServiceReference && product.isAvailable && priceVnd ? product.priceApprovedAt : null;

/** Finds the product of the shop a unit is priced as. */
@Injectable()
export class ConditionCaseResolver {
  constructor(
    private readonly conditions: ConditionsFacade,
    private readonly products: TradeProductsFacade,
  ) {}

  async resolve(unit: IUnitDescription, transaction: ITransaction): Promise<IResolvedUnit> {
    const { referenceProductId = null, referenceCondition = 'new' } = unit;
    if (referenceProductId !== null) {
      const reference = await this.products.find(referenceProductId, transaction);
      if (reference?.partnerId !== null) throw new NotFoundError('The product was not found in the catalog.');
    }
    const isDescribed = hasOwnDescription(unit);
    if (!isDescribed && referenceProductId === null)
      return {
        conditionCase: null,
        conditionCaseStatus: 'resolved',
        referenceProductId,
        referenceCondition,
        isConditionMatched: false,
      };
    const conditionCase = await this.describe(unit, transaction);
    const { approvedAt, productId, itemTypeKey, salePriceVnd } = conditionCase;
    const isResolved = approvedAt !== null || (!isDescribed && productId !== null);
    return {
      conditionCase,
      conditionCaseStatus: isResolved ? 'resolved' : 'pending',
      referenceProductId: productId ?? referenceProductId,
      referenceCondition: itemTypeKey,
      isConditionMatched: isDescribed && salePriceVnd !== null,
    };
  }

  /** The unit as the catalog knows it now, with its price. */
  async describe(unit: IUnitDescription, transaction?: ITransaction): Promise<IConditionCase> {
    const { referenceProductId, otherCondition = '' } = unit;
    const itemType = unit.itemTypeKey ?? unit.referenceCondition ?? 'new';
    const { nodeIds: conditionNodeIds, labels } = await this.conditions.choose(
      { nodeIds: unit.conditionNodeIds ?? [], itemType },
      transaction,
    );
    const reference = referenceProductId ? await this.products.find(referenceProductId, transaction) : null;
    const modelFamilyId = unit.modelFamilyId ?? reference?.modelFamilyId ?? null;
    if (modelFamilyId !== null && (await this.conditions.findFamily(modelFamilyId, transaction))?.partnerId !== null)
      throw new InvalidRequestError('This model is not in the catalog.');
    // A condition nobody defined yet has no product, so it has no price either.
    const product = otherCondition
      ? null
      : modelFamilyId === null
        ? reference
        : await this.findShopProduct(
            this.conditions.combinationKey({ partnerId: null, modelFamilyId, itemType, conditionNodeIds }),
            transaction,
          );
    // Without a model the unit is priced as the product it is like, but S of a new product is no price of a used unit.
    const isUsedUnitOfNewProduct = modelFamilyId === null && itemType === 'preowned' && product?.condition === 'new';
    const salePriceVnd = product && referencePriceVnd(product, isUsedUnitOfNewProduct ? 'preowned' : 'new');
    return {
      modelFamilyId,
      itemTypeKey: itemType,
      conditionNodeIds,
      labels,
      otherCondition,
      productId: product?.id ?? null,
      salePriceVnd,
      approvedAt: approvedAtOf(product, salePriceVnd)?.toISOString() ?? null,
      capturedAt: new Date().toISOString(),
    };
  }

  private async findShopProduct(key: string, transaction?: ITransaction): Promise<ITradeProduct | null> {
    const product = await this.products.findByCombination(key, transaction);
    return product?.partnerId === null && !product.needsReview ? product : null;
  }
}
