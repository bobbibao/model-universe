import { Query } from '@nestjs/cqrs';
import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import type { IShelfFilter, IShelfSort, IShelfSummary } from '../../ports/product.shelf.interface.js';
import type { IAdminProductCard } from '../../../search/queries/product-card.view.js';

export interface IShelfPage extends IPage<IAdminProductCard> {
  readonly summary: IShelfSummary;
}

/** Every product, for staff. */
export class ListShelfQuery extends Query<IShelfPage> {
  constructor(
    readonly filter: IShelfFilter,
    readonly sort: IShelfSort,
    readonly page: IPageRequest,
  ) {
    super();
  }
}
