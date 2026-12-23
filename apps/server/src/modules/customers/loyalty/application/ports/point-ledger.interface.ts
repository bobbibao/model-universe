import type { ITransaction } from '#common/application/unit-of-work.interface.js';

export interface IPointLedger {
  /** Every point the member ever earned, less those of returned goods; the tier follows them. */
  lifetimePoints(userId: number, transaction?: ITransaction): Promise<number>;
}

export const POINT_LEDGER = Symbol('POINT_LEDGER');
