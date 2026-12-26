import { ConflictError } from '#common/domain/errors.js';

/** What an admin asks for: these units are in the condition of the other product. */
export interface IStockTransfer {
  readonly fromProductId: number;
  readonly toProductId: number;
  readonly quantity: number;
  readonly reason: string;
}

export interface INewStockTransfer extends IStockTransfer {
  /** The units keep what they cost. */
  readonly unitCostVnd: number;
  readonly transferredByUserId: number;
  /** Sent again with the same key, the units move once. */
  readonly requestKey: string;
}

export const assertSameTransfer = (known: IStockTransfer, asked: IStockTransfer): void => {
  const isSame =
    known.fromProductId === asked.fromProductId &&
    known.toProductId === asked.toProductId &&
    known.quantity === asked.quantity &&
    known.reason === asked.reason;
  if (!isSame) throw new ConflictError('This key was used for another transfer.', { reason: 'REQUEST_KEY_REUSED' });
};
