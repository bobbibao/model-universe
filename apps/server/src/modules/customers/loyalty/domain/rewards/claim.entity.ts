import { ConflictError } from '#common/domain/errors.js';

export interface IClaim {
  readonly id: number;
  readonly userId: number;
  readonly status: 'submitted' | 'approved' | 'rejected';
  /** Of the purchase, as the member typed it. */
  readonly transactionReference: string;
  readonly transactionDate: Date;
  readonly claimedVnd: number;
  readonly note: string | null;
  /** What staff found: the goods money that gives points, and the reference that counts once in the whole shop. */
  readonly recognizedVnd: number | null;
  readonly verifiedReference: string | null;
  readonly reviewReason: string | null;
  readonly reviewedByUserId: number | null;
  readonly reviewedAt: Date | null;
  readonly createdAt: Date;
}

export interface IClaimReview {
  readonly staffUserId: number;
  readonly reason: string;
}

const RECORDED_PURCHASE = /^(ORDER|BUYBACK|PAWN|MARKETPLACE):/;

/** A member asks points for a purchase from before the shop recorded them. */
export class Claim {
  private constructor(private state: IClaim) {}

  static restore(props: IClaim): Claim {
    return new Claim(props);
  }

  get props(): IClaim {
    return this.state;
  }

  /** The member may send the same claim again, but not another one under the same reference. */
  assertSame(claimedVnd: number, transactionDate: Date): void {
    if (this.state.claimedVnd !== claimedVnd || this.state.transactionDate.getTime() !== transactionDate.getTime())
      throw new ConflictError('This reference belongs to a different claim.', { reason: 'CLAIM_REFERENCE_USED' });
  }

  assertOpen(): void {
    if (this.state.status !== 'submitted')
      throw new ConflictError('The claim was reviewed already.', { reason: 'CLAIM_REVIEWED' });
  }

  reject({ staffUserId, reason }: IClaimReview, now: Date): void {
    this.assertOpen();
    this.state = {
      ...this.state,
      status: 'rejected',
      reviewReason: reason,
      reviewedByUserId: staffUserId,
      reviewedAt: now,
    };
  }

  approve(
    { staffUserId, reason }: IClaimReview,
    recognized: { readonly recognizedVnd: number; readonly verifiedReference: string },
    now: Date,
  ): void {
    this.assertOpen();
    if (RECORDED_PURCHASE.test(recognized.verifiedReference))
      throw new ConflictError('A purchase the shop recorded gives points by itself.', { reason: 'PURCHASE_RECORDED' });
    this.state = {
      ...this.state,
      ...recognized,
      status: 'approved',
      reviewReason: reason,
      reviewedByUserId: staffUserId,
      reviewedAt: now,
    };
  }
}
