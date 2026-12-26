import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { ConditionsFacade } from '../../../../../conditions/index.js';
import { type IProductShelf, type IShelfStats, PRODUCT_SHELF } from '../../ports/product.shelf.interface.js';
import { GetShelfStatsQuery } from './get-shelf-stats.query.js';

@QueryHandler(GetShelfStatsQuery)
export class GetShelfStatsHandler implements IQueryHandler<GetShelfStatsQuery> {
  constructor(
    @Inject(PRODUCT_SHELF) private readonly shelf: IProductShelf,
    private readonly conditions: ConditionsFacade,
  ) {}

  async execute(): Promise<IShelfStats> {
    const [stats, types] = await Promise.all([this.shelf.stats(), this.conditions.listTypes()]);
    const ranks = new Map(types.map(({ key }, index) => [key, index]));
    const rankOf = (condition: string) => ranks.get(condition) ?? types.length;
    return { ...stats, conditions: stats.conditions.toSorted((a, b) => rankOf(a.condition) - rankOf(b.condition)) };
  }
}
