import { Command } from '@nestjs/cqrs';
import type { IEditor } from '../../../../domain/products/product.entity.js';
import type { IProductRequest } from '../../product.adder.js';

/** Answers with its id. It has no stock until goods are taken in; what staff add waits for an admin. */
export class AddProductCommand extends Command<number> {
  constructor(
    readonly product: IProductRequest,
    readonly editor: IEditor,
  ) {
    super();
  }
}
