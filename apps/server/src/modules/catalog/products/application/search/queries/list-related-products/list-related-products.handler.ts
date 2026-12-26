import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { NotFoundError } from '#common/domain/errors.js';
import { oneOfEachModel, rankRelated } from '../../../../domain/search/related-products.policy.js';
import { type IProductCatalog, PRODUCT_CATALOG } from '../../ports/product.catalog.interface.js';
import { ProductCards } from '../../services/product-cards.js';
import type { IProductCard } from '../product-card.view.js';
import { type IRelatedProductView, ListRelatedProductsQuery } from './list-related-products.query.js';

const toCompared = (card: IProductCard) => ({ ...card, card, categoryId: card.category?.id ?? null });

@QueryHandler(ListRelatedProductsQuery)
export class ListRelatedProductsHandler implements IQueryHandler<ListRelatedProductsQuery> {
  constructor(
    @Inject(PRODUCT_CATALOG) private readonly catalog: IProductCatalog,
    private readonly cards: ProductCards,
  ) {}

  async execute({ key }: ListRelatedProductsQuery): Promise<IRelatedProductView[]> {
    const product = await this.catalog.find(key);
    if (!product) throw new NotFoundError('The product was not found.');
    const [source, ...candidates] = (await this.cards.of([product, ...(await this.catalog.listSimilar(product))])).map(
      toCompared,
    );
    if (!source) return [];
    return rankRelated(source, oneOfEachModel(source, candidates)).map(({ product: { card }, reason }) => ({
      product: card,
      reason,
    }));
  }
}
