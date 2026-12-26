import { Inject, Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { Listing } from '../../../domain/listings/listing.entity.js';
import { type IListingRepository, LISTING_REPOSITORY } from '../ports/listing.repository.interface.js';

interface IListingChange {
  readonly actorUserId: number;
  readonly action: string;
  readonly details: Readonly<Record<string, unknown>>;
}

/** Every change of a listing is stored together with who made it and why. */
@Injectable()
export class ListingRecorder {
  constructor(@Inject(LISTING_REPOSITORY) private readonly listings: IListingRepository) {}

  async save(listing: Listing, change: IListingChange, transaction: ITransaction): Promise<void> {
    await this.listings.save(listing, transaction);
    await this.note(listing, change, transaction);
  }

  async note({ props }: Listing, change: IListingChange, transaction: ITransaction): Promise<void> {
    const { id: listingId, partnerId, version } = props;
    await this.listings.addEvent({ ...change, listingId, partnerId, version }, transaction);
  }

  /** The seller may not sell for now or for good: what is on sale disappears, nothing is deleted. */
  async hidePublished(partnerId: number, change: IListingChange, transaction: ITransaction): Promise<void> {
    for (const listing of await this.listings.lockByPartner(partnerId, transaction, 'published')) {
      listing.hide();
      await this.save(listing, change, transaction);
    }
  }
}
