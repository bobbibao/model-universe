import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { type IProductShelf, PRODUCT_SHELF } from '../../ports/product.shelf.interface.js';
import { ProductCards } from '../../../search/services/product-cards.js';
import { type IShelfModelPage, ListShelfByModelQuery } from './list-shelf-by-model.query.js';

@QueryHandler(ListShelfByModelQuery)
export class ListShelfByModelHandler implements IQueryHandler<ListShelfByModelQuery> {
  constructor(
    @Inject(PRODUCT_SHELF) private readonly shelf: IProductShelf,
    private readonly cards: ProductCards,
  ) {}

  async execute({ filter, page }: ListShelfByModelQuery): Promise<IShelfModelPage> {
    const [found, summary] = await Promise.all([this.shelf.listByModel(filter, page), this.shelf.summarize(filter)]);
    const cards = await this.cards.forStaff(found.items.flat());
    const items = found.items.map((products) => ({ products: products.flatMap(({ id }) => cards.get(id) ?? []) }));
    return { ...found, items, summary };
  }
}
