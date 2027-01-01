import { Command } from '@nestjs/cqrs';
import type { ItemType } from '../../../../domain/products/item-type.policy.js';
import type { IBulkEdit } from '../../../../domain/products/product.entity.js';

export interface IBulkChanges extends Omit<IBulkEdit, 'place'> {
  readonly itemType?: ItemType | undefined;
  readonly conditionNodeIds?: readonly number[] | undefined;
}

export interface IBulkResult {
  readonly selectedCount: number;
  /** The others already were as asked. */
  readonly updatedCount: number;
}

/** All products or none. */
export class EditProductsInBulkCommand extends Command<IBulkResult> {
  constructor(
    /** Each product once, with the time of its last change the admin saw. */
    readonly items: readonly { readonly productId: number; readonly expectedUpdatedAt: Date }[],
    readonly changes: IBulkChanges,
    readonly editedByUserId: number,
  ) {
    super();
  }
}
