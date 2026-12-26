import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { IListingPhoto, INewListingPhoto } from '../../../domain/listings/listing-photo.js';

export interface IListingPhotoRepository {
  add(photos: readonly INewListingPhoto[], transaction: ITransaction): Promise<IListingPhoto[]>;
  /** Those of these photos the person uploaded, in the order of `ids`. */
  listOwned(ids: readonly number[], ownerUserId: number, transaction: ITransaction): Promise<IListingPhoto[]>;
  /** In the order of `urls`. */
  listByUrl(urls: readonly string[]): Promise<IListingPhoto[]>;
}

export const LISTING_PHOTO_REPOSITORY = Symbol('LISTING_PHOTO_REPOSITORY');
