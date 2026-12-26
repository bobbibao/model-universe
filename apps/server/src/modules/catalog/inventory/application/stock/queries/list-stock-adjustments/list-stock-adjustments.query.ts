import { Query } from '@nestjs/cqrs';
import type { IStockAdjustment } from '../../../../domain/stock/stock-adjustment.policy.js';

export interface IStockAdjustmentView extends Omit<IStockAdjustment, 'productId'> {
  readonly adjustedByName: string | null;
}

/** The latest corrections of a product, the newest first. */
export class ListStockAdjustmentsQuery extends Query<IStockAdjustmentView[]> {
  constructor(readonly productId: number) {
    super();
  }
}
