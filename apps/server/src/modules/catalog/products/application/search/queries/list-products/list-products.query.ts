import { Query } from '@nestjs/cqrs';
import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import type { IProductFilter, ShopSort } from '../../ports/product.catalog.interface.js';
import type { IProductCard } from '../product-card.view.js';

export interface IProductSearch extends Omit<IProductFilter, 'categoryId'> {
  readonly categorySlug?: string | undefined;
}

/** What customers can buy or will find sold out. */
export class ListProductsQuery extends Query<IPage<IProductCard>> {
  constructor(
    readonly search: IProductSearch,
    readonly page: IPageRequest,
    /** Left out: the best matches of a text first, or else the newest. */
    readonly sort?: ShopSort,
  ) {
    super();
  }
}
