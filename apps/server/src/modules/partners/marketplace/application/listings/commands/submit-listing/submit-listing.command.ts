import { Command } from '@nestjs/cqrs';

/** The seller asks an admin to check a finished draft. */
export class SubmitListingCommand extends Command<void> {
  constructor(
    readonly listingId: number,
    readonly sellerUserId: number,
    readonly expectedVersion: number,
  ) {
    super();
  }
}
