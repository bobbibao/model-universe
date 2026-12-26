import { Query } from '@nestjs/cqrs';
import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import type { IShelfFilter, IShelfSummary } from '../../ports/product.shelf.interface.js';
import type { IAdminProductCard } from '../../../search/queries/product-card.view.js';

export interface IShelfModelPage extends IPage<{ readonly products: readonly IAdminProductCard[] }> {
  readonly summary: IShelfSummary;
}

/** The same products, those of one model together; `total` counts models. */
export class ListShelfByModelQuery extends Query<IShelfModelPage> {
  constructor(
    readonly filter: IShelfFilter,
    readonly page: IPageRequest,
  ) {
    super();
  }
}
