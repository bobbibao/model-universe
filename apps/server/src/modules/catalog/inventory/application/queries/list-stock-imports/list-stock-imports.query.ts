import { Query } from '@nestjs/cqrs';
import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import type { IStockImportView } from '../stock-import.view.js';

/** The newest first. */
export class ListStockImportsQuery extends Query<IPage<IStockImportView>> {
  constructor(
    readonly page: IPageRequest,
    readonly supplierId?: number,
    readonly productId?: number,
  ) {
    super();
  }
}
