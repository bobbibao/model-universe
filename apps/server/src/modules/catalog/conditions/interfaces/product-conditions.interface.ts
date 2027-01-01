import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { ItemType } from '../policies/condition-tree.policy.js';

/** Conditions some products have now. */
export interface IConditionSelection {
  readonly itemType: ItemType;
  readonly nodeIds: readonly number[];
  readonly products: number;
}

/** What `products` tells about its products. */
export interface IProductConditions {
  /** Each combination once; products without conditions are left out. */
  listSelections(transaction?: ITransaction): Promise<IConditionSelection[]>;
  /** By the key of the condition type; a type without products is missing. */
  countByType(transaction?: ITransaction): Promise<ReadonlyMap<string, number>>;
  /** By model family: the picture of its first product customers can see. */
  picturesOf(modelFamilyIds: readonly number[]): Promise<ReadonlyMap<number, string>>;
}
