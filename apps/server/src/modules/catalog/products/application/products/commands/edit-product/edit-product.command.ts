import { Command } from '@nestjs/cqrs';
import type { IEditor, IProductChanges } from '../../../../domain/products/product.entity.js';
import type { IPlaceChoice } from '../../services/product.placer.js';

/** The stock and the cost change through `inventory` only. */
export class EditProductCommand extends Command<void> {
  constructor(
    readonly productId: number,
    readonly changes: IProductChanges & { readonly place: IPlaceChoice },
    readonly editor: IEditor,
  ) {
    super();
  }
}
