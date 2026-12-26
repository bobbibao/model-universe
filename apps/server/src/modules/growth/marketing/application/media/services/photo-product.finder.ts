import { Inject, Injectable } from '@nestjs/common';
import { NotFoundError } from '#common/domain/errors.js';
import {
  type IPhotoProduct,
  type IPhotoTextRepository,
  PHOTO_TEXT_REPOSITORY,
} from '../ports/photo-text.repository.interface.js';

export const photosOf = ({ imageUrl, images }: IPhotoProduct): string[] => [
  ...new Set([imageUrl, ...images.map(({ url }) => url)].filter(Boolean)),
];

@Injectable()
export class PhotoProductFinder {
  constructor(@Inject(PHOTO_TEXT_REPOSITORY) private readonly products: IPhotoTextRepository) {}

  async get(productId: number): Promise<IPhotoProduct> {
    const product = await this.products.find(productId);
    if (!product) throw new NotFoundError('The product was not found.');
    return product;
  }

  /** The product, when the photo is one of its own. */
  async getWithPhoto(productId: number, photoUrl: string): Promise<IPhotoProduct> {
    const product = await this.get(productId);
    if (!photosOf(product).includes(photoUrl)) throw new NotFoundError('The product does not have this photo.');
    return product;
  }
}
