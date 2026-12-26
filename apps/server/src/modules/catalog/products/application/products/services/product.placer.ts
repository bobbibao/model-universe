import { Inject, Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { ConflictError, InvalidRequestError } from '#common/domain/errors.js';
import { ConditionsFacade } from '../../../../conditions/index.js';
import type { ItemType } from '../../../domain/products/item-type.policy.js';
import type { Product } from '../../../domain/products/product.entity.js';
import { type ICatalogPlace, identityOf, type IModelIdentity } from '../../../domain/products/product-sheet.js';
import { type IProductRepository, PRODUCT_REPOSITORY } from '../ports/product.repository.interface.js';

/** What an editor chose; what is left out stays as it is. */
export interface IPlaceChoice {
  readonly modelFamilyId?: number | undefined;
  readonly itemType?: ItemType | undefined;
  readonly conditionNodeIds?: readonly number[] | undefined;
}

/** Finds the place of a product of the shop in the catalog. Each combination of conditions is one product. */
@Injectable()
export class ProductPlacer {
  constructor(
    @Inject(PRODUCT_REPOSITORY) private readonly products: IProductRepository,
    private readonly conditions: ConditionsFacade,
  ) {}

  /** Take it before the lock of any product: everybody changes the catalog in this order. */
  lock(transaction: ITransaction): Promise<void> {
    return this.conditions.lock(transaction);
  }

  async place(
    choice: IPlaceChoice,
    identity: IModelIdentity,
    current: Product | null,
    transaction: ITransaction,
  ): Promise<ICatalogPlace> {
    const itemType = choice.itemType ?? current?.props.itemType ?? 'new';
    const { nodeIds } = await this.conditions.choose(
      {
        nodeIds: choice.conditionNodeIds ?? current?.props.conditionNodeIds ?? [],
        itemType,
        ...(current?.props.itemType === itemType && { previous: current.props.conditionNodeIds }),
      },
      transaction,
    );
    const modelFamilyId = await this.familyOf(
      choice.modelFamilyId ?? current?.props.modelFamilyId ?? null,
      identity,
      transaction,
    );
    const combinationKey = this.conditions.combinationKey({
      partnerId: null,
      modelFamilyId,
      itemType,
      conditionNodeIds: nodeIds,
    });
    const existingId = await this.products.findIdByCombination(combinationKey, transaction);
    if (existingId !== null && existingId !== current?.props.id)
      throw new ConflictError(`Product ${existingId} already has this combination: take the goods in there.`, {
        reason: 'COMBINATION_EXISTS',
      });
    return { modelFamilyId, itemType, conditionNodeIds: nodeIds, combinationKey };
  }

  async assertSkuFree(sku: string, transaction: ITransaction, ownId?: number): Promise<void> {
    const takenBy = await this.products.findIdBySku(sku, transaction);
    if (takenBy !== null && takenBy !== ownId)
      throw new ConflictError('Another product has this SKU.', { reason: 'SKU_TAKEN' });
  }

  /** Nobody may delete a condition a product ever had. */
  remember({ props: { id, conditionNodeIds } }: Product, transaction: ITransaction): Promise<void> {
    return this.conditions.remember(conditionNodeIds, { type: 'product', id }, transaction);
  }

  private async familyOf(id: number | null, identity: IModelIdentity, transaction: ITransaction): Promise<number> {
    if (id === null) {
      const { name, brandName, modelCode, scale } = identity;
      const family = { partnerId: null, name, brandName, modelCode, scale, identity: identityOf(identity) };
      return (await this.conditions.familyOf(family, transaction)).id;
    }
    const family = await this.conditions.findFamily(id, transaction);
    if (family?.partnerId !== null)
      throw new InvalidRequestError('Choose a model of the shop.', { reason: 'MODEL_UNKNOWN' });
    return family.id;
  }
}
