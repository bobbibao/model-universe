import { equivalentReferences } from '@mu/domain';
import { ConflictError } from '#common/domain/errors.js';

export interface IClaim {
  readonly id: number;
  readonly userId: number;
  readonly status: 'submitted' | 'checking' | 'needs_evidence' | 'approved' | 'rejected' | 'cancelled';
  /** Of the purchase, as the member typed it. */
  readonly transactionReference: string;
  readonly transactionDate: Date;
  readonly claimedVnd: number;
  readonly productName: string | null;
  readonly quantity: number | null;
  readonly channel: string | null;
  readonly orderCode: string | null;
  readonly transferCode: string | null;
  readonly trackingCode: string | null;
  readonly awardedPoints: number | null;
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

export const purchaseReferences = (
  claim: Pick<IClaim, 'transactionReference' | 'orderCode' | 'transferCode' | 'trackingCode'>,
): string[] =>
  [
    claim.orderCode,
    ...(claim.transferCode ? equivalentReferences(claim.transferCode) : []),
    claim.trackingCode,
    claim.transactionReference.startsWith('FILE:') ? null : claim.transactionReference,
  ].filter((value): value is string => value !== null);

export const websiteOrderIds = (references: readonly string[]): number[] =>
  references.flatMap((reference) => {
    const match = /^(?:MU|ORDER:|#)?(\d+)$/i.exec(reference);
    const id = Number(match?.[1]);
    return id > 0 && id <= 2147483647 ? [id] : [];
  });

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
    if (!['submitted', 'checking', 'needs_evidence'].includes(this.state.status))
      throw new ConflictError('The claim was reviewed already.', { reason: 'CLAIM_REVIEWED' });
  }

  requestReview(status: 'checking' | 'needs_evidence', review: IClaimReview, now: Date): void {
    this.assertOpen();
    if (this.state.status === status || this.state.status === 'needs_evidence')
      throw new ConflictError('This step was recorded already.');
    this.state = {
      ...this.state,
      status,
      reviewReason: review.reason,
      reviewedByUserId: review.staffUserId,
      reviewedAt: now,
    };
  }

  updateByMember(action: 'cancel' | 'supplement'): void {
    this.assertOpen();
    if (action === 'supplement' && this.state.status !== 'needs_evidence')
      throw new ConflictError('Additional evidence was not requested.');
    this.state = {
      ...this.state,
      status: action === 'cancel' ? 'cancelled' : 'submitted',
      reviewReason: null,
      reviewedByUserId: null,
      reviewedAt: null,
    };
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

  correct(review: IClaimReview, recognizedVnd: number, awardedPoints: number, now: Date): void {
    if (this.state.status !== 'approved' || this.state.awardedPoints === null)
      throw new ConflictError('Only credited claims can be corrected.');
    this.state = {
      ...this.state,
      recognizedVnd,
      awardedPoints,
      reviewReason: review.reason,
      reviewedByUserId: review.staffUserId,
      reviewedAt: now,
    };
  }

  approve(
    { staffUserId, reason }: IClaimReview,
    recognized: { readonly awardedPoints: number; readonly recognizedVnd: number; readonly verifiedReference: string },
    now: Date,
  ): void {
    this.assertOpen();
    if (this.state.status === 'needs_evidence') throw new ConflictError('Wait for the requested evidence.');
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
