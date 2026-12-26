import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { type IProductShelf, PRODUCT_SHELF } from '../../ports/product.shelf.interface.js';
import { ProductCards } from '../../../search/services/product-cards.js';
import { type IShelfPage, ListShelfQuery } from './list-shelf.query.js';

@QueryHandler(ListShelfQuery)
export class ListShelfHandler implements IQueryHandler<ListShelfQuery> {
  constructor(
    @Inject(PRODUCT_SHELF) private readonly shelf: IProductShelf,
    private readonly cards: ProductCards,
  ) {}

  async execute({ filter, sort, page }: ListShelfQuery): Promise<IShelfPage> {
    const [found, summary] = await Promise.all([this.shelf.list(filter, sort, page), this.shelf.summarize(filter)]);
    return { ...found, items: [...(await this.cards.forStaff(found.items)).values()], summary };
  }
}
