import { Injectable } from '@nestjs/common';
import { type IPhotographedProduct, ProductsFacade } from '../../../../../catalog/products/index.js';
import type {
  IPhotoProduct,
  IPhotoTextRepository,
} from '../../../application/media/ports/photo-text.repository.interface.js';
import { defaultPhotoText, type IPhotoText } from '../../../domain/media/photo-text.js';
import { readPhotoText, writePhotoText } from './photo-text.schema.js';
import { ProductPhotoTextModel } from './product-photo-text.model.js';

@Injectable()
export class SequelizePhotoTextRepository implements IPhotoTextRepository {
  constructor(private readonly products: ProductsFacade) {}

  async find(productId: number): Promise<IPhotoProduct | null> {
    const [product] = await this.withTexts(await this.products.listPhotographed({ ids: [productId] }));
    return product ?? null;
  }

  async listBySkus(skus: readonly string[]): Promise<IPhotoProduct[]> {
    return skus.length ? this.withTexts(await this.products.listPhotographed({ skus })) : [];
  }

  async save(productId: number, photoText: IPhotoText): Promise<void> {
    await ProductPhotoTextModel.upsert({ productId, content: writePhotoText(photoText) });
  }

  private async withTexts(products: readonly IPhotographedProduct[]): Promise<IPhotoProduct[]> {
    const rows = await ProductPhotoTextModel.findAll({ where: { productId: products.map(({ id }) => id) } });
    const stored = new Map(rows.map(({ productId, content }) => [productId, content]));
    return products.map(({ id, sku, listPriceVnd: priceVnd, imageUrl, images, itemType }) => ({
      ...{ id, sku, priceVnd, imageUrl, images },
      photoText: readPhotoText(stored.get(id)) ?? defaultPhotoText(itemType === 'new'),
    }));
  }
}
