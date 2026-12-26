import { Command } from '@nestjs/cqrs';
import type { IListingContent } from '../../../../domain/listings/listing.entity.js';

/** A seller writes a new listing, as a draft nobody else sees. Answers with its id. Safe to repeat. */
export class CreateListingCommand extends Command<number> {
  constructor(
    readonly sellerUserId: number,
    readonly requestKey: string,
    readonly content: IListingContent,
    readonly photoIds: readonly number[],
  ) {
    super();
  }
}
