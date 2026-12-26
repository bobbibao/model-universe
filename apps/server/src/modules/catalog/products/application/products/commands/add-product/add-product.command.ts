import { Command } from '@nestjs/cqrs';
import type { IEditor, INewProduct } from '../../../../domain/products/product.entity.js';
import type { IPlaceChoice } from '../../services/product.placer.js';

export interface IProductRequest extends Pick<
  INewProduct,
  'importPriceVnd' | 'isArchived' | 'sellingPriceVnd' | 'sheet'
> {
  readonly place: IPlaceChoice;
}

/** Answers with its id. It has no stock until goods are taken in; what staff add waits for an admin. */
export class AddProductCommand extends Command<number> {
  constructor(
    readonly product: IProductRequest,
    readonly editor: IEditor,
  ) {
    super();
  }
}
