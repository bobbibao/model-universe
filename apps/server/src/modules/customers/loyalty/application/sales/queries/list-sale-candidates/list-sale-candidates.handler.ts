import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { maximumPercent } from '../../../../domain/sales/sale-campaign.policy.js';
import { SaleGoodsReader } from '../../services/sale-goods.reader.js';
import { type ISaleCandidate, ListSaleCandidatesQuery } from './list-sale-candidates.query.js';

@QueryHandler(ListSaleCandidatesQuery)
export class ListSaleCandidatesHandler implements IQueryHandler<ListSaleCandidatesQuery> {
  constructor(private readonly goods: SaleGoodsReader) {}

  async execute(): Promise<ISaleCandidate[]> {
    const goods = await this.goods.list(new Date());
    return goods
      .map(({ item: { name, imageUrl, scale }, ...candidate }) => ({
        ...candidate,
        name,
        imageUrl,
        scale,
        maximumPercent: maximumPercent(candidate),
      }))
      .toSorted((a, b) => b.ageDays - a.ageDays || a.productId - b.productId);
  }
}
