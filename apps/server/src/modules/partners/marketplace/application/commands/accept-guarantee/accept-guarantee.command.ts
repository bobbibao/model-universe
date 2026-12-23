import { Command } from '@nestjs/cqrs';

/** The quote as the seller read it. */
export interface IAcceptedQuote {
  readonly listingVersion: number;
  readonly policyVersion: number;
  readonly requiredVnd: number;
}

/** The seller agrees to leave a guarantee for an approved listing. No money moves yet. Safe to repeat. */
export class AcceptGuaranteeCommand extends Command<void> {
  constructor(
    readonly listingId: number,
    readonly sellerUserId: number,
    readonly quote: IAcceptedQuote,
  ) {
    super();
  }
}
