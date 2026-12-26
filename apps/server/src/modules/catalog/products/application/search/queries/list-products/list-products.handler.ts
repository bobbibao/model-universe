import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import type { IPage } from '#common/application/page.interface.js';
import { CategoriesService } from '../../../../../categories/index.js';
import { ConditionsFacade } from '../../../../../conditions/index.js';
import { rankBySearch } from '../../../../domain/search/search-ranking.policy.js';
import { type IProductCatalog, PRODUCT_CATALOG } from '../../ports/product.catalog.interface.js';
import { ProductCards } from '../../services/product-cards.js';
import type { IProductCard } from '../product-card.view.js';
import { ListProductsQuery } from './list-products.query.js';

@QueryHandler(ListProductsQuery)
export class ListProductsHandler implements IQueryHandler<ListProductsQuery> {
  constructor(
    @Inject(PRODUCT_CATALOG) private readonly catalog: IProductCatalog,
    private readonly categories: CategoriesService,
    private readonly conditions: ConditionsFacade,
    private readonly cards: ProductCards,
  ) {}

  async execute({ search, page, sort }: ListProductsQuery): Promise<IPage<IProductCard>> {
    const { categorySlug, conditionNodeIds = [], ...rest } = search;
    const categoryId = categorySlug === undefined ? undefined : await this.categoryIdOf(categorySlug);
    if (categoryId === null) return { ...page, items: [], total: 0 };
    const filter = {
      ...rest,
      categoryId,
      conditionNodeIds: conditionNodeIds.length ? await this.conditions.withBranchesBelow(conditionNodeIds) : [],
    };
    if (sort !== undefined || !rest.text) {
      const found = await this.catalog.list(filter, sort ?? 'newest', page);
      return { ...found, items: await this.cards.of(found.items) };
    }
    const ranked = rankBySearch(await this.catalog.listToRank(filter), rest.text);
    const start = (page.page - 1) * page.perPage;
    const products = await this.catalog.listByIds(ranked.slice(start, start + page.perPage).map(({ id }) => id));
    return { ...page, items: await this.cards.of(products), total: ranked.length };
  }

  private async categoryIdOf(slug: string): Promise<number | null> {
    const categories = await this.categories.byId();
    return [...categories.values()].find((category) => category.slug === slug)?.id ?? null;
  }
}
