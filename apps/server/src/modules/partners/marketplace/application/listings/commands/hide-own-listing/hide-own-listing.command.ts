import { Command } from '@nestjs/cqrs';

/** The seller takes a listing back. */
export class HideOwnListingCommand extends Command<void> {
  constructor(
    readonly listingId: number,
    readonly sellerUserId: number,
    readonly expectedVersion: number,
  ) {
    super();
  }
}
