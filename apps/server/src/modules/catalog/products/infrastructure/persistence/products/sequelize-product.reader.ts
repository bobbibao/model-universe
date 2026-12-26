import { Injectable } from '@nestjs/common';
import type { IProductExtras, IProductReader } from '../../../application/products/ports/product.reader.interface.js';
import type { IProductSourceView } from '../../../application/products/queries/product.view.js';
import type { Product } from '../../../domain/products/product.entity.js';
import { ProductSourceModel } from './product-source.model.js';
import { ProductModel } from './product.model.js';
import { toProduct } from './sequelize-product.repository.js';

const toSource = (row: ProductSourceModel): IProductSourceView => ({
  catalogKey: row.catalogKey,
  manufacturerSku: row.manufacturerSku,
  variantName: row.variantName,
  productType: row.productType,
  imageStatus: row.imageStatus,
  imageSourceUrl: row.imageSourceUrl,
  imageSearchUrl: row.imageSearchUrl,
  retailerSku: row.retailerSku,
  verification: row.verification,
  sourceUrl: row.sourceUrl,
  priceSource: row.priceSource,
  notes: row.notes,
});

@Injectable()
export class SequelizeProductReader implements IProductReader {
  async findExtras(productId: number): Promise<IProductExtras> {
    const row = await ProductModel.findByPk(productId, { attributes: ['slug', 'sold'], rejectOnEmpty: true });
    const source = await ProductSourceModel.findOne({ where: { productId } });
    return { slug: row.slug, sold: row.sold, source: source && toSource(source) };
  }

  async listOfModel(product: Product): Promise<Product[]> {
    const { modelFamilyId, partnerId } = product.props;
    if (modelFamilyId === null) return [product];
    const rows = await ProductModel.findAll({
      where: { modelFamilyId, partnerId },
      order: [
        ['itemTypeKey', 'ASC'],
        ['id', 'ASC'],
      ],
    });
    return rows.map((row) => toProduct(row, []));
  }
}
