import { Injectable } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { IPhotoProduct, IPhotoTextRepository } from '../../application/ports/photo-text.repository.interface.js';
import { defaultPhotoText, type IPhotoText } from '../../domain/photo-text.js';
import { readPhotoText, writePhotoText } from './photo-text.schema.js';

const PRODUCTS = `
  SELECT product.id, product.sku, product.price_vnd AS "priceVnd", product.image_url AS "imageUrl",
         product.item_type_key <> 'preowned' AS "isNew", product.social_overlay AS stored,
         (SELECT coalesce(jsonb_agg(jsonb_build_object('id', image.id, 'url', image.url)
                                    ORDER BY image.sort_order, image.id), '[]')
            FROM products.product_image image WHERE image.product_id = product.id) AS images
    FROM products.product product`;

type ProductRow = Omit<IPhotoProduct, 'photoText'> & { readonly isNew: boolean; readonly stored: unknown };

const toProduct = ({ isNew, stored, ...product }: ProductRow): IPhotoProduct => ({
  ...product,
  photoText: readPhotoText(stored) ?? defaultPhotoText(isNew),
});

/** The text is a column of the product, which only marketing reads and writes. */
@Injectable()
export class SequelizePhotoTextRepository implements IPhotoTextRepository {
  constructor(private readonly sequelize: Sequelize) {}

  async find(productId: number): Promise<IPhotoProduct | null> {
    const [product] = await this.select('product.id = :productId', { productId });
    return product ?? null;
  }

  async listBySkus(skus: readonly string[]): Promise<IPhotoProduct[]> {
    return skus.length ? this.select('product.sku IN (:skus)', { skus: [...skus] }) : [];
  }

  async save(productId: number, photoText: IPhotoText): Promise<void> {
    await this.sequelize.query(
      'UPDATE products.product SET social_overlay = :photoText, updated_at = now() WHERE id = :productId',
      { replacements: { productId, photoText: JSON.stringify(writePhotoText(photoText)) } },
    );
  }

  private async select(where: string, replacements: Record<string, unknown>): Promise<IPhotoProduct[]> {
    const rows = await this.sequelize.query<ProductRow>(`${PRODUCTS} WHERE ${where}`, {
      type: QueryTypes.SELECT,
      replacements,
    });
    return rows.map(toProduct);
  }
}
