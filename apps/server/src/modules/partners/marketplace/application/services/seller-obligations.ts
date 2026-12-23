import { Inject, Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { ConflictError } from '#common/domain/errors.js';
import { GUARANTEE_REPOSITORY, type IGuaranteeRepository } from '../ports/guarantee.repository.interface.js';
import { type IListingRepository, LISTING_REPOSITORY } from '../ports/listing.repository.interface.js';
import { type IShopRecords, SHOP_RECORDS } from '../ports/shop-records.interface.js';

const obligationsOpen = (message: string) => new ConflictError(message, { reason: 'PARTNER_OBLIGATIONS_OPEN' });

/** Money between the shop and a seller that must be settled before their account changes or closes. */
@Injectable()
export class SellerObligations {
  constructor(
    @Inject(LISTING_REPOSITORY) private readonly listings: IListingRepository,
    @Inject(GUARANTEE_REPOSITORY) private readonly guarantees: IGuaranteeRepository,
    @Inject(SHOP_RECORDS) private readonly records: IShopRecords,
  ) {}

  /** The caller holds the lock on the profile. */
  async assertNone(partnerId: number, transaction: ITransaction): Promise<void> {
    const listingIds = (await this.listings.lockByPartner(partnerId, transaction)).map(({ props }) => props.id);
    if (await this.hasOpenGuarantee(listingIds, transaction))
      throw obligationsOpen('Resolve accepted or held guarantees before changing the bank or closing the account.');
    // A sale needs its own settlement first; it is never assumed to be settled.
    if (await this.records.hasSales(listingIds, transaction))
      throw obligationsOpen('Reconcile existing seller sales before changing the bank or closing the account.');
  }

  /** Accepted and not paid counts too: the seller must withdraw it first. */
  async hasOpenGuarantee(listingIds: readonly number[], transaction: ITransaction): Promise<boolean> {
    return (await this.guarantees.list(listingIds, transaction)).some(({ isOpen }) => isOpen);
  }
}
