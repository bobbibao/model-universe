import type { IPhotoText } from '../../../domain/media/photo-text.js';

/** A product, with the text for its photos: the saved one, or the one every product starts with. */
export interface IPhotoProduct {
  readonly id: number;
  readonly sku: string;
  readonly priceVnd: number;
  readonly imageUrl: string;
  /** In the order of the shop. */
  readonly images: readonly { readonly id: number; readonly url: string }[];
  readonly photoText: IPhotoText;
}

export interface IPhotoTextRepository {
  find(productId: number): Promise<IPhotoProduct | null>;
  listBySkus(skus: readonly string[]): Promise<IPhotoProduct[]>;
  save(productId: number, photoText: IPhotoText): Promise<void>;
}

export const PHOTO_TEXT_REPOSITORY = Symbol('PHOTO_TEXT_REPOSITORY');
