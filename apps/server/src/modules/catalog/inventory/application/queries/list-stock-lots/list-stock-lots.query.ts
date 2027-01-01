import { Query } from '@nestjs/cqrs';
import type { IStockLotBalance } from '../../ports/stock-lot.repository.interface.js';

export class ListStockLotsQuery extends Query<readonly IStockLotBalance[]> {
  constructor(readonly productId: number) {
    super();
  }
}
