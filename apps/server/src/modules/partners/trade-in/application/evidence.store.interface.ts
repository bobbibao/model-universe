import type { ITransaction } from '#common/application/unit-of-work.interface.js';

/** `buyback`, `pawn`: from the customer. `buyback_inspection`: the recording staff made. */
export type TradeInEvidencePurpose = 'buyback' | 'buyback_inspection' | 'pawn' | 'pawn_settlement';

/** A private photo, video or paper. Never where it is kept. */
export interface IEvidenceFile {
  readonly id: number;
  readonly originalName: string;
  readonly mimeType: string;
  readonly purpose: TradeInEvidencePurpose;
  readonly sizeBytes: number;
  readonly sha256: string;
  readonly createdAt: Date;
}

export interface IEvidenceSubject {
  readonly purpose: TradeInEvidencePurpose;
  /** The buyback request or pawn contract. */
  readonly entityId: number;
}

export interface IEvidenceStore {
  /** Ties files this person uploaded for the purpose to the record; `NotFoundError` for any other file. */
  bind(
    ids: readonly number[],
    ownerUserId: number,
    subject: IEvidenceSubject,
    transaction: ITransaction,
  ): Promise<IEvidenceFile[]>;
  /** The oldest first. `ownerUserId`: only what this person uploaded. */
  list(subject: IEvidenceSubject, ownerUserId?: number, transaction?: ITransaction): Promise<IEvidenceFile[]>;
  listByIds(ids: readonly number[], transaction: ITransaction): Promise<IEvidenceFile[]>;
}

export const EVIDENCE_STORE = Symbol('EVIDENCE_STORE');
