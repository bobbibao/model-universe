import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { Claim, IClaim } from '../../domain/claim.entity.js';

export type NewClaim = Pick<IClaim, 'userId' | 'transactionReference' | 'transactionDate' | 'claimedVnd' | 'note'>;

/** A private photo the member uploaded. Never where it is kept. */
export interface IClaimEvidence {
  readonly id: number;
  readonly originalName: string;
  readonly mimeType: string;
  readonly sizeBytes: number;
  readonly createdAt: Date;
}

export interface IClaimRepository {
  /** With its photos; `NotFoundError` for a photo that is not the member's, or belongs to another claim. */
  add(claim: NewClaim, evidenceIds: readonly number[], transaction: ITransaction): Promise<Claim>;
  find(id: number): Promise<Claim | null>;
  findByReference(userId: number, transactionReference: string, transaction: ITransaction): Promise<Claim | null>;
  /** Nobody else changes it until the transaction ends. */
  lock(id: number, transaction: ITransaction): Promise<Claim | null>;
  /** Whether a claim got points for it. Nobody else can approve one until the transaction ends. */
  lockVerifiedReference(verifiedReference: string, transaction: ITransaction): Promise<boolean>;
  save(claim: Claim, transaction: ITransaction): Promise<void>;
  /** The latest first. */
  listOf(userId: number, limit: number): Promise<Claim[]>;
  /** The oldest first. */
  listSubmitted(): Promise<Claim[]>;
  listEvidence(claim: Pick<IClaim, 'id' | 'userId'>): Promise<IClaimEvidence[]>;
}

export const CLAIM_REPOSITORY = Symbol('CLAIM_REPOSITORY');
