import { Command } from '@nestjs/cqrs';
import type { IClaim, IClaimReview } from '../../../../domain/rewards/claim.entity.js';

export type ClaimDecision =
  | { readonly decision: 'rejected' }
  | { readonly decision: 'checking' | 'needs_evidence' }
  | { readonly decision: 'corrected'; readonly recognizedVnd: number; readonly requestKey: string }
  | { readonly decision: 'approved'; readonly recognizedVnd: number; readonly verifiedReference: string };

/** An admin gives points for an old purchase, or refuses. One purchase gives points once in the whole shop. */
export class ReviewClaimCommand extends Command<IClaim> {
  constructor(
    readonly claimId: number,
    readonly review: IClaimReview,
    readonly outcome: ClaimDecision,
  ) {
    super();
  }
}
