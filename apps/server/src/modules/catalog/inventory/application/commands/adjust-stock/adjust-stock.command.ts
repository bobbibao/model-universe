import { Command } from '@nestjs/cqrs';
import type { AdjustmentReason, IStockCorrection } from '../../../domain/stock-adjustment.policy.js';
import type { IAdjustedStock, ICountedProduct } from '../../services/stock.adjuster.js';

export interface IStockAdjustmentResult {
  readonly adjusted: readonly IAdjustedStock[];
  /** Products that already had the counted stock. */
  readonly skippedCount: number;
}

/** All products or none. */
export class AdjustStockCommand extends Command<IStockAdjustmentResult> {
  constructor(
    /** Each product once. */
    readonly items: readonly ICountedProduct[],
    readonly correction: IStockCorrection,
    readonly why: { readonly reason: AdjustmentReason; readonly note: string | null },
    readonly adjustedByUserId: number,
  ) {
    super();
  }
}
