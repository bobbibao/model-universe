import { Command } from '@nestjs/cqrs';
import type { ItemType } from '../../../../domain/products/item-type.policy.js';
import type { IEditor } from '../../../../domain/products/product.entity.js';
import type { IModelIdentity, IProductSheet } from '../../../../domain/products/product-sheet.js';

export interface INewProductCondition {
  readonly itemType: ItemType;
  readonly conditionNodeIds: readonly number[];
  readonly sellingPriceVnd: number;
  readonly importPriceVnd: number;
  /** The SKU of the other product with a suffix, when left out. */
  readonly sku?: string | undefined;
  /** Its own pictures; without a main one it shows those of the other product. */
  readonly imageUrl?: string | undefined;
  readonly sheet: Omit<IProductSheet, keyof IModelIdentity | 'imageUrl' | 'isFeatured' | 'sku'>;
}

/** The model of a product in another condition, as a hidden product of its own. Answers with its id. */
export class AddProductConditionCommand extends Command<number> {
  constructor(
    readonly productId: number,
    readonly condition: INewProductCondition,
    readonly editor: IEditor,
  ) {
    super();
  }
}
