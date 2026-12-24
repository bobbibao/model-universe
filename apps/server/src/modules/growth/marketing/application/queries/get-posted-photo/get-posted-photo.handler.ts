import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { PhotoProductFinder } from '../../services/photo-product.finder.js';
import { PostedPhotos } from '../../services/posted-photos.js';
import { GetPostedPhotoQuery } from './get-posted-photo.query.js';

@QueryHandler(GetPostedPhotoQuery)
export class GetPostedPhotoHandler implements IQueryHandler<GetPostedPhotoQuery> {
  constructor(
    private readonly products: PhotoProductFinder,
    private readonly photos: PostedPhotos,
  ) {}

  async execute({ productId, photoUrl }: GetPostedPhotoQuery): Promise<string> {
    return this.photos.addressOf(await this.products.getWithPhoto(productId, photoUrl), photoUrl);
  }
}
