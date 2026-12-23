import { ConflictError } from '#common/domain/errors.js';

export const MAX_STOCK = 100_000;

/** Why an admin corrects the stock without a receipt or an order. */
export const ADJUSTMENT_REASONS = [
  'count',
  'damaged',
  'lost',
  'found',
  'display_or_gift',
  'entry_error',
  'other',
] as const;
export type AdjustmentReason = (typeof ADJUSTMENT_REASONS)[number];

/** `set`: what was counted. `add`: so many more, or fewer when negative. */
export interface IStockCorrection {
  readonly mode: 'add' | 'set';
  readonly value: number;
}

export interface INewStockAdjustment {
  readonly productId: number;
  readonly stockBefore: number;
  readonly stockAfter: number;
  readonly reason: AdjustmentReason;
  readonly note: string | null;
  readonly adjustedByUserId: number;
}

export interface IStockAdjustment extends INewStockAdjustment {
  readonly id: number;
  readonly createdAt: Date;
}

interface IAdjustedProduct {
  readonly sku: string;
  readonly partnerId: number | null;
  readonly stock: number;
}

/** The stock after the correction. `expectedStock` is what the admin saw when they decided. */
export const correctedStock = (
  { sku, partnerId, stock }: IAdjustedProduct,
  expectedStock: number,
  { mode, value }: IStockCorrection,
): number => {
  if (partnerId !== null)
    throw new ConflictError(`${sku} belongs to a partner, who manages its stock.`, { reason: 'STOCK_PARTNER_OWNED' });
  if (stock !== expectedStock)
    throw new ConflictError(`The stock of ${sku} changed. Reload it before you correct it.`, {
      reason: 'STOCK_CHANGED',
    });
  const corrected = mode === 'set' ? value : stock + value;
  if (corrected < 0 || corrected > MAX_STOCK)
    throw new ConflictError(`${sku} would end at ${corrected}; the stock stays between 0 and ${MAX_STOCK}.`, {
      reason: 'STOCK_RANGE',
    });
  return corrected;
};
