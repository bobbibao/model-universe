import type { ITransaction } from '#common/application/unit-of-work.interface.js';

/** What customers review: a model, whichever of its conditions they bought. */
export interface IListing {
  readonly id: number;
  readonly slug: string;
  readonly name: string;
  readonly brandName: string;
  readonly imageUrl: string;
  readonly scale: string | null;
  readonly categoryId: number | null;
  readonly listPriceVnd: number;
  readonly isSellable: boolean;
  /** The products that are sold under it, itself included. */
  readonly unitIds: readonly number[];
}

export interface IListingRating {
  /** The average with one decimal; 0 without a review. */
  readonly rating: number;
  readonly reviewCount: number;
}

export interface IListingRepository {
  /** By the id of any of its products; an unknown id is missing. */
  findOf(productIds: readonly number[]): Promise<ReadonlyMap<number, IListing>>;
  saveRating(listingId: number, rating: IListingRating, transaction: ITransaction): Promise<void>;
}

export const LISTING_REPOSITORY = Symbol('LISTING_REPOSITORY');
