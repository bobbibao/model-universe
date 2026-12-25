import { Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { InvalidRequestError } from '#common/domain/errors.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import { CatalogLock } from './services/catalog.lock.js';
import {
  combinationKey,
  type ConditionNodes,
  conditionPath,
  type ICombination,
  isInBranch,
  type ItemType,
  normalizeConditions,
} from './policies/condition-tree.policy.js';
import { ConditionTreeService } from './services/condition-tree.service.js';
import type { IConditionType } from './policies/condition-type.js';
import { ConditionTypesService } from './services/condition-types.service.js';
import { ConditionUsageModel } from './models/condition-usage.model.js';
import { type IModelFamily, type INewModelFamily, ModelFamiliesService } from './services/model-families.service.js';
import type { IProductConditions } from './interfaces/product-conditions.interface.js';
import { ProductConditionsRegistry } from './services/product-conditions.registry.js';

/** What a product or a unit somebody offers can be: its model, its condition and what identifies it. */
@Injectable()
export class ConditionsFacade {
  constructor(
    private readonly tree: ConditionTreeService,
    private readonly types: ConditionTypesService,
    private readonly families: ModelFamiliesService,
    private readonly catalogLock: CatalogLock,
    private readonly registry: ProductConditionsRegistry,
  ) {}

  /** `products` calls this at startup: it knows the conditions, not the other way round. */
  readProductsFrom(products: IProductConditions): void {
    this.registry.register(products);
  }

  /** Take it before giving a product its conditions: they do not change until the transaction ends. */
  lock(transaction: ITransaction): Promise<void> {
    return this.catalogLock.take(transaction);
  }

  nodes(transaction?: ITransaction): Promise<ConditionNodes> {
    return this.tree.nodes(transaction);
  }

  /** These conditions and everything below them; an unknown one is refused. */
  async withBranchesBelow(nodeIds: readonly number[]): Promise<number[]> {
    const nodes = await this.nodes();
    if (nodeIds.some((id) => !nodes.has(id))) throw new InvalidRequestError('A condition does not exist.');
    return [...nodes.keys()].filter((id) => nodeIds.some((branchId) => isInBranch(id, branchId, nodes)));
  }

  /** The kinds of condition in display order, retired ones included. */
  listTypes(): Promise<IConditionType[]> {
    return this.types.list();
  }

  /** Each condition with everything above it: "Hộp / Hộp bị hư / Móp hộp". */
  labelsOf(nodeIds: readonly number[], nodes: ConditionNodes): string[] {
    return nodeIds.map((id) => conditionPath(id, nodes));
  }

  /** Checks a choice and answers it in the form a product keeps. `previous`: what the product already has. */
  async choose(
    choice: {
      readonly nodeIds: readonly number[];
      readonly itemType: ItemType;
      readonly previous?: readonly number[];
    },
    transaction?: ITransaction,
  ): Promise<{ readonly nodeIds: number[]; readonly labels: string[] }> {
    const nodes = await this.nodes(transaction);
    const nodeIds = normalizeConditions(choice.nodeIds, nodes, choice.itemType, choice.previous);
    return { nodeIds, labels: this.labelsOf(nodeIds, nodes) };
  }

  /** Two products with the same key are the same product. */
  combinationKey(combination: ICombination): string {
    return combinationKey(combination);
  }

  /** From now on nobody can delete these conditions. Safe to repeat. */
  async remember(
    nodeIds: readonly number[],
    { type: entityType, id: entityId }: { readonly type: 'buyback' | 'pawn' | 'product'; readonly id: number },
    transaction: ITransaction,
  ): Promise<void> {
    await ConditionUsageModel.bulkCreate(
      nodeIds.map((nodeId) => ({ nodeId, entityType, entityId })),
      { ignoreDuplicates: true, transaction: toSequelizeTransaction(transaction) },
    );
  }

  /** The type a product may be saved with: one in use, or the one it already has. */
  async findUsableType(
    key: string,
    { current, transaction }: { readonly current?: string; readonly transaction?: ITransaction } = {},
  ): Promise<IConditionType | null> {
    const types = await this.types.list(transaction);
    return types.find((type) => type.key === key && (type.isActive || key === current)) ?? null;
  }

  findFamily(id: number, transaction?: ITransaction): Promise<IModelFamily | null> {
    return this.families.find(id, transaction);
  }

  /** The family of this model; the first product of a model adds it. */
  familyOf(family: INewModelFamily, transaction: ITransaction): Promise<IModelFamily> {
    return this.families.findOrAdd(family, transaction);
  }

  /** The name and what else its products have in common changed; the family stays the same one. */
  renameFamily(id: number, family: Omit<INewModelFamily, 'partnerId'>, transaction: ITransaction): Promise<void> {
    return this.families.rename(id, family, transaction);
  }
}
