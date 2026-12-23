import { Query } from '@nestjs/cqrs';
import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import type { IPriceCounts, IProductPrices } from '../../../../products/index.js';
import type { ICostProfileRecord } from '../../../domain/unit-cost.js';

/** `pending`: costs wait for another admin. The others are the counts of the summary. */
export const PRICE_FILTERS = ['pending', 'mismatched', 'sellingPriceUnapproved', 'soldAtSellingPrice'] as const;

interface IProductPricesView extends IProductPrices {
  /** What profit is computed with; 0 when the shop does not know it. */
  readonly unitCostVnd: number;
  /** The list price is not the one that follows from the selling price. */
  readonly isMismatched: boolean;
  /** The latest versions, the newest first. */
  readonly costs: readonly ICostProfileRecord[];
}

export interface IProductPricesPage extends IPage<IProductPricesView> {
  readonly summary: IPriceCounts & { readonly pending: number };
}

/** The shop's own products by id, for the pricing page of the admin. */
export class ListProductPricesQuery extends Query<IProductPricesPage> {
  constructor(
    readonly page: IPageRequest,
    readonly text?: string,
    readonly filter?: (typeof PRICE_FILTERS)[number],
  ) {
    super();
  }
}
