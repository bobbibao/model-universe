import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { Claim, IClaim } from '../../domain/rewards/claim.entity.js';

export type NewClaim = Pick<
  IClaim,
  | 'userId'
  | 'transactionReference'
  | 'transactionDate'
  | 'claimedVnd'
  | 'note'
  | 'productName'
  | 'quantity'
  | 'channel'
  | 'orderCode'
  | 'transferCode'
  | 'trackingCode'
>;

export interface IClaimRepository {
  add(claim: NewClaim, transaction: ITransaction): Promise<Claim>;
  find(id: number): Promise<Claim | null>;
  findByReference(userId: number, transactionReference: string, transaction: ITransaction): Promise<Claim | null>;
  /** Nobody else changes it until the transaction ends. */
  lock(id: number, transaction: ITransaction): Promise<Claim | null>;
  /** Whether a claim got points for it. Nobody else can approve one until the transaction ends. */
  lockVerifiedReference(references: readonly string[], transaction: ITransaction): Promise<boolean>;
  hasReward(references: readonly string[], transaction: ITransaction): Promise<boolean>;
  save(claim: Claim, transaction: ITransaction): Promise<void>;
  /** The latest first. */
  listOf(userId: number): Promise<Claim[]>;
  /** The oldest first. */
  listAll(): Promise<Claim[]>;
}

export const CLAIM_REPOSITORY = Symbol('CLAIM_REPOSITORY');
