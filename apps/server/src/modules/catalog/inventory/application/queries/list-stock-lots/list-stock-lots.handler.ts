import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { NotFoundError } from '#common/domain/errors.js';
import { ProductsFacade } from '../../../../products/index.js';
import { type IStockLotRepository, STOCK_LOT_REPOSITORY } from '../../ports/stock-lot.repository.interface.js';
import { ListStockLotsQuery } from './list-stock-lots.query.js';

@QueryHandler(ListStockLotsQuery)
export class ListStockLotsHandler implements IQueryHandler<ListStockLotsQuery> {
  constructor(
    @Inject(STOCK_LOT_REPOSITORY) private readonly lots: IStockLotRepository,
    private readonly products: ProductsFacade,
  ) {}

  async execute({ productId }: ListStockLotsQuery) {
    const product = (await this.products.findSaleItems([productId])).get(productId);
    if (product?.partnerId !== null) throw new NotFoundError('Shop product not found.');
    return this.lots.listBalances(productId);
  }
}
