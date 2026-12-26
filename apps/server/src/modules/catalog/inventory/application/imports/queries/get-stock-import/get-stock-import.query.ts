import { Query } from '@nestjs/cqrs';
import type { IStockImportView } from '../stock-import.view.js';

export class GetStockImportQuery extends Query<IStockImportView> {
  constructor(readonly stockImportId: number) {
    super();
  }
}
