import type { ITransaction } from '#common/application/unit-of-work.interface.js';

export interface IReturnEvidence {
  readonly id: number;
  readonly originalName: string;
  readonly mimeType: string;
}

/** The private photos and videos a customer sent with a return. */
export interface IReturnEvidenceStore {
  /** Ties files this customer uploaded for a return to it; `NotFoundError` for any other file. */
  attach(
    fileIds: readonly number[],
    returnId: number,
    customerUserId: number,
    transaction: ITransaction,
  ): Promise<IReturnEvidence[]>;
  /** The oldest first. */
  list(returnId: number): Promise<IReturnEvidence[]>;
}

export const RETURN_EVIDENCE_STORE = Symbol('RETURN_EVIDENCE_STORE');
