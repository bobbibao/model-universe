import { listPriceVnd } from '@mu/domain';
import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { ProductsFacade } from '../../../../products/index.js';
import { unitCostVnd } from '../../../domain/unit-cost.js';
import { COST_PROFILE_REPOSITORY, type ICostProfileRepository } from '../../ports/cost-profile.repository.interface.js';
import { type IPriceRepository, PRICE_REPOSITORY } from '../../ports/price.repository.interface.js';
import { type IProductPricesPage, ListProductPricesQuery } from './list-product-prices.query.js';

const SHOWN_VERSIONS = 5;

@QueryHandler(ListProductPricesQuery)
export class ListProductPricesHandler implements IQueryHandler<ListProductPricesQuery> {
  constructor(
    @Inject(COST_PROFILE_REPOSITORY) private readonly costProfiles: ICostProfileRepository,
    @Inject(PRICE_REPOSITORY) private readonly prices: IPriceRepository,
    private readonly products: ProductsFacade,
  ) {}

  async execute({ page, text, filter }: ListProductPricesQuery): Promise<IProductPricesPage> {
    const withDraft = await this.costProfiles.productsWithDraft();
    const [found, counts, { total: pending }] = await Promise.all([
      this.products.searchPrices({
        ...page,
        text,
        ...(filter === 'pending' ? { ids: withDraft } : { only: filter }),
      }),
      this.products.countPrices(),
      this.products.searchPrices({ page: 1, perPage: 1, ids: withDraft }),
    ]);
    const ids = found.items.map(({ id }) => id);
    const [versions, approved] = await Promise.all([
      this.costProfiles.listLatest(ids, SHOWN_VERSIONS),
      this.prices.approvedCosts(ids),
    ]);
    return {
      ...found,
      summary: { ...counts, pending },
      items: found.items.map((product) => ({
        ...product,
        unitCostVnd: unitCostVnd(product.importPriceVnd, approved.get(product.id)),
        isMismatched: !!product.sellingPriceVnd && product.listPriceVnd !== listPriceVnd(product.sellingPriceVnd),
        costs: versions.get(product.id) ?? [],
      })),
    };
  }
}
