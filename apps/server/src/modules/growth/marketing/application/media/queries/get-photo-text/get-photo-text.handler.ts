import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { shortPrice } from '../../../../domain/media/photo-text.js';
import { PhotoProductFinder, photosOf } from '../../services/photo-product.finder.js';
import { GetPhotoTextQuery, type IPhotoTextView } from './get-photo-text.query.js';

@QueryHandler(GetPhotoTextQuery)
export class GetPhotoTextHandler implements IQueryHandler<GetPhotoTextQuery> {
  constructor(private readonly products: PhotoProductFinder) {}

  async execute({ productId }: GetPhotoTextQuery): Promise<IPhotoTextView> {
    const product = await this.products.get(productId);
    return { ...product.photoText, priceText: shortPrice(product.priceVnd), photos: photosOf(product) };
  }
}
