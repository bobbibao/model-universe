import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { Listing, ListingStatus } from '../../../domain/listings/listing.entity.js';

/** What happened to a listing, by whom. Append-only. */
export interface INewListingEvent {
  readonly listingId: number;
  readonly partnerId: number;
  readonly actorUserId: number;
  readonly version: number;
  readonly action: string;
  readonly details: Readonly<Record<string, unknown>>;
}

export interface IListingEvent extends INewListingEvent {
  readonly id: number;
  readonly createdAt: Date;
}

export interface IListingPage {
  readonly listings: readonly Listing[];
  readonly count: number;
}

export interface IListingFilter {
  /** Left out: the listings of every seller, those that wait for a review first. */
  readonly partnerId?: number | undefined;
  readonly offset: number;
  readonly limit: number;
}

/** Products that belong to a seller. The shop's own products do not exist here. */
export interface IListingRepository {
  nextId(transaction: ITransaction): Promise<number>;
  /** `galleryUrls`: every picture but the cover, in order. */
  add(listing: Listing, galleryUrls: readonly string[], transaction: ITransaction): Promise<void>;
  find(id: number, transaction?: ITransaction): Promise<Listing | null>;
  findByRequestKey(partnerId: number, requestKey: string, transaction: ITransaction): Promise<Listing | null>;
  lockById(id: number, transaction: ITransaction): Promise<Listing | null>;
  /** In the order of their ids, so that two transactions never wait for each other. */
  lockByPartner(partnerId: number, transaction: ITransaction, status?: ListingStatus): Promise<Listing[]>;
  save(listing: Listing, transaction: ITransaction): Promise<void>;
  replaceGallery(id: number, galleryUrls: readonly string[], transaction: ITransaction): Promise<void>;
  listGallery(id: number): Promise<string[]>;
  /** Listings of the seller that are not hidden. */
  countOpen(partnerId: number, transaction: ITransaction, exceptId?: number): Promise<number>;
  list(filter: IListingFilter): Promise<IListingPage>;
  countByStatus(partnerIds: readonly number[]): Promise<Record<number, Partial<Record<ListingStatus, number>>>>;
  addEvent(event: INewListingEvent, transaction: ITransaction): Promise<void>;
  /** The oldest first. */
  listEvents(listingId: number): Promise<IListingEvent[]>;
  wasPublished(id: number, transaction: ITransaction): Promise<boolean>;
}

export const LISTING_REPOSITORY = Symbol('LISTING_REPOSITORY');
