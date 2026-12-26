import { Command } from '@nestjs/cqrs';
import type { AdjustmentReason, IStockCorrection } from '../../../../domain/stock/stock-adjustment.policy.js';

export interface IStockAdjustmentResult {
  readonly adjusted: readonly { readonly productId: number; readonly stockBefore: number; readonly stock: number }[];
  /** Products that already had the counted stock. */
  readonly skippedCount: number;
}

/** All products or none. */
export class AdjustStockCommand extends Command<IStockAdjustmentResult> {
  constructor(
    /** Each product once, with the stock the admin saw. */
    readonly items: readonly { readonly productId: number; readonly expectedStock: number }[],
    readonly correction: IStockCorrection,
    readonly why: { readonly reason: AdjustmentReason; readonly note: string | null },
    readonly adjustedByUserId: number,
  ) {
    super();
  }
}
