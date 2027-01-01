import { Command } from '@nestjs/cqrs';
import type { ModerationAction } from '../../../../domain/listing.entity.js';

export interface IListingModeration {
  readonly action: ModerationAction;
  /** What the admin found; the seller reads it. */
  readonly reason: string;
  readonly expectedVersion: number;
}

/** An admin checked the photos and the description of a listing, puts it on sale or takes it down. */
export class ModerateListingCommand extends Command<void> {
  constructor(
    readonly listingId: number,
    readonly actorUserId: number,
    readonly moderation: IListingModeration,
  ) {
    super();
  }
}
