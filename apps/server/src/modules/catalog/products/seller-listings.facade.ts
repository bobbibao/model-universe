import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { ISellerListing, SellerListingStatus } from './domain/products/seller-listing.js';

export interface ISellerListingFilter {
  /** Left out: the listings of every seller, those that wait for a review first. */
  readonly partnerId?: number | undefined;
  readonly offset: number;
  readonly limit: number;
}

/** Keeps the products that have a seller, for `partners/marketplace`. The shop's own products do not exist here. */
export abstract class SellerListingsFacade {
  abstract nextId(transaction: ITransaction): Promise<number>;
  /** `galleryUrls`: every picture but the cover, in order. */
  abstract add(listing: ISellerListing, galleryUrls: readonly string[], transaction: ITransaction): Promise<void>;
  abstract find(id: number, transaction?: ITransaction): Promise<ISellerListing | null>;
  abstract findByRequestKey(
    partnerId: number,
    requestKey: string,
    transaction: ITransaction,
  ): Promise<ISellerListing | null>;
  abstract lockById(id: number, transaction: ITransaction): Promise<ISellerListing | null>;
  /** In the order of their ids, so that two transactions never wait for each other. */
  abstract lockByPartner(
    partnerId: number,
    transaction: ITransaction,
    status?: SellerListingStatus,
  ): Promise<ISellerListing[]>;
  abstract save(listing: ISellerListing, transaction: ITransaction): Promise<void>;
  abstract replaceGallery(id: number, galleryUrls: readonly string[], transaction: ITransaction): Promise<void>;
  abstract listGallery(id: number): Promise<string[]>;
  /** Listings of the seller that are not hidden. */
  abstract countOpen(partnerId: number, transaction: ITransaction, exceptId?: number): Promise<number>;
  abstract list(filter: ISellerListingFilter): Promise<{ readonly listings: ISellerListing[]; readonly count: number }>;
  abstract countByStatus(
    partnerIds: readonly number[],
  ): Promise<Record<number, Partial<Record<SellerListingStatus, number>>>>;
}
