import type { ITransaction } from '#common/application/unit-of-work.interface.js';

export type PartnerEvidencePurpose = 'partner_verification' | 'partner_bank';

/** A private file: an identity document or the proof of a bank account. Never where it is kept. */
export interface IEvidenceFile {
  readonly id: number;
  readonly ownerUserId: number;
  readonly originalName: string;
  readonly mimeType: string;
  readonly sizeBytes: number;
  readonly sha256: string;
  readonly createdAt: Date;
}

export interface IEvidenceStore {
  /** Ties files the person uploaded for this purpose to the profile; `NotFoundError` for any other file. */
  bind(
    ids: readonly number[],
    ownerUserId: number,
    purpose: PartnerEvidencePurpose,
    partnerId: number,
    transaction: ITransaction,
  ): Promise<void>;
  /** The oldest first. */
  list(ownerUserId: number, purpose: PartnerEvidencePurpose, partnerId: number): Promise<IEvidenceFile[]>;
}

export const EVIDENCE_STORE = Symbol('EVIDENCE_STORE');
