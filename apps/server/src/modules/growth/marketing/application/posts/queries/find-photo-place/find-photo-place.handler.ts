import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import type { IPoint } from '../../../../domain/posts/photo-text.js';
import { PhotoProductFinder } from '../../photo-product.finder.js';
import { PostedPhotos } from '../../posted-photos.js';
import { FindPhotoPlaceQuery } from './find-photo-place.query.js';

@QueryHandler(FindPhotoPlaceQuery)
export class FindPhotoPlaceHandler implements IQueryHandler<FindPhotoPlaceQuery> {
  constructor(
    private readonly products: PhotoProductFinder,
    private readonly photos: PostedPhotos,
  ) {}

  async execute({ productId, photoUrl, text }: FindPhotoPlaceQuery): Promise<IPoint> {
    return this.photos.findPlace(await this.products.getWithPhoto(productId, photoUrl), text, photoUrl);
  }
}
