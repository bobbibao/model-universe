import { Command } from '@nestjs/cqrs';
import type { IListingContent } from '../../../../domain/listings/listing.entity.js';

export interface IListingEdit {
  readonly content: IListingContent;
  readonly photoIds: readonly number[];
  readonly expectedVersion: number;
  /** The stock the seller saw; needed only to change it. */
  readonly expectedStock?: number | undefined;
}

/** The seller corrects a listing; it is a draft again, whatever was approved before. */
export class EditListingCommand extends Command<void> {
  constructor(
    readonly listingId: number,
    readonly sellerUserId: number,
    readonly edit: IListingEdit,
  ) {
    super();
  }
}
