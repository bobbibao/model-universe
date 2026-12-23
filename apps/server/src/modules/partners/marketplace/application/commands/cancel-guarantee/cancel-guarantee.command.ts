import { Command } from '@nestjs/cqrs';

/** The seller withdraws terms they accepted and did not pay. Safe to repeat. */
export class CancelGuaranteeCommand extends Command<void> {
  constructor(
    readonly listingId: number,
    readonly sellerUserId: number,
    readonly guaranteeId: number,
  ) {
    super();
  }
}
