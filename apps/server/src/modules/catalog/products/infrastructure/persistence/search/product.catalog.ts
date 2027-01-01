import { Injectable } from '@nestjs/common';
import { literal, Op, type OrderItem, QueryTypes, type WhereOptions } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import type {
  ICatalogProduct,
  IFilterChoices,
  IPricedCombination,
  IProductCatalog,
  IProductFilter,
  ShopSort,
} from '../../../application/search/product.catalog.interface.js';
import type { IRankedProduct } from '../../../domain/search/search-ranking.policy.js';
import { matchesFilter, toCatalogProduct } from './catalog-product.js';
import { ProductImageModel } from '../products/product-image.model.js';
import { ProductModel } from '../products/product.model.js';

const MAX_SIMILAR = 72;
const MAX_COMBINATIONS = 100;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** `isSellable` in SQL, of models only: loose parts have lists of their own. */
const SELLABLE = {
  kind: 'model',
  isArchived: false,
  inventoryStatus: 'available',
  listingStatus: 'published',
  catalogCanonicalId: null,
} as const;

const SORTS: Readonly<Record<ShopSort, [string, 'ASC' | 'DESC']>> = {
  newest: ['createdAt', 'DESC'],
  price_asc: ['priceVnd', 'ASC'],
  price_desc: ['priceVnd', 'DESC'],
  name: ['name', 'ASC'],
  best_selling: ['sold', 'DESC'],
  rating: ['rating', 'DESC'],
};

const sellable = (filter: IProductFilter): WhereOptions => ({ [Op.and]: [SELLABLE, ...matchesFilter(filter)] });

@Injectable()
export class ProductCatalog implements IProductCatalog {
  constructor(private readonly sequelize: Sequelize) {}

  async list(filter: IProductFilter, sort: ShopSort, page: IPageRequest): Promise<IPage<ICatalogProduct>> {
    const { rows, count } = await ProductModel.findAndCountAll({
      where: sellable(filter),
      order: [SORTS[sort], ['id', 'DESC']],
      limit: page.perPage,
      offset: (page.page - 1) * page.perPage,
    });
    return { ...page, items: rows.map(toCatalogProduct), total: count };
  }

  async listToRank(filter: IProductFilter): Promise<IRankedProduct[]> {
    const attributes = ['id', 'name', 'brandName', 'modelCode', 'sku', 'stock', 'sold', 'assemblyState'];
    // Raw rows: thousands of models would take longer than the query.
    const rows = await ProductModel.findAll({ attributes, where: sellable(filter), raw: true });
    return rows.map(({ id, name, brandName, modelCode, sku, stock, sold, assemblyState }) => ({
      ...{ id: id as number, name, brandName, modelCode, sku, stock, sold, assemblyState },
    }));
  }

  async listByIds(ids: readonly number[]): Promise<ICatalogProduct[]> {
    if (!ids.length) return [];
    const rows = await ProductModel.findAll({ where: { ...SELLABLE, id: { [Op.in]: [...ids] } } });
    const products = new Map(rows.map((row) => [row.id as number, toCatalogProduct(row)]));
    return ids.flatMap((id) => products.get(id) ?? []);
  }

  async choices(): Promise<IFilterChoices> {
    const [choices] = await this.sequelize.query<IFilterChoices>(
      `SELECT coalesce(array_agg(DISTINCT brand_name ORDER BY brand_name), '{}') AS "brandNames",
              coalesce(array_agg(DISTINCT scale) FILTER (WHERE scale IS NOT NULL), '{}') AS scales,
              coalesce(min(price_vnd), 0) AS "minListPriceVnd", coalesce(max(price_vnd), 0) AS "maxListPriceVnd"
       FROM products.product
       WHERE kind = 'model' AND NOT is_archived AND inventory_status = 'available' AND listing_status = 'published'
         AND catalog_canonical_id IS NULL`,
      { type: QueryTypes.SELECT },
    );
    if (!choices) throw new Error('The products could not be read.');
    return choices;
  }

  async find(key: number | string): Promise<ICatalogProduct | null> {
    const found = await ProductModel.findOne({
      attributes: ['id', 'catalogCanonicalId'],
      where: typeof key === 'number' ? { id: key } : { [UUID.test(key) ? 'uuid' : 'slug']: key.toLowerCase() },
    });
    if (!found) return null;
    const row = await ProductModel.findOne({
      where: { ...SELLABLE, id: found.catalogCanonicalId ?? (found.id as number) },
    });
    return row && toCatalogProduct(row);
  }

  async listOfModel({ id, modelFamilyId, partnerId }: ICatalogProduct): Promise<ICatalogProduct[]> {
    const ofModel =
      modelFamilyId === null ? { [Op.or]: [{ id }, { parentProductId: id }] } : { modelFamilyId, partnerId };
    const rows = await ProductModel.findAll({ where: { [Op.and]: [SELLABLE, ofModel] }, order: [['id', 'ASC']] });
    return rows.map(toCatalogProduct);
  }

  async galleriesOf(productIds: readonly number[]): Promise<ReadonlyMap<number, readonly string[]>> {
    const rows = await ProductImageModel.findAll({
      where: { productId: { [Op.in]: [...productIds] } },
      order: [
        ['sortOrder', 'ASC'],
        ['id', 'ASC'],
      ],
    });
    const galleries = new Map<number, string[]>(productIds.map((id) => [id, []]));
    for (const { productId, url } of rows) galleries.get(productId)?.push(url);
    return galleries;
  }

  async listSimilar({ id, categoryId, brandName, scale }: ICatalogProduct): Promise<ICatalogProduct[]> {
    const pointsFor = (column: string, value: number | string | null, points: number) =>
      value === null ? '0' : `CASE WHEN ${column} = ${this.sequelize.escape(value)} THEN ${points} ELSE 0 END`;
    const likeness: OrderItem = [
      literal(
        `(${pointsFor('category_id', categoryId, 40)} + ${pointsFor('brand_name', brandName, 25)}
          + ${pointsFor('scale', scale, 18)})`,
      ),
      'DESC',
    ];
    const rows = await ProductModel.findAll({
      where: { ...SELLABLE, stock: { [Op.gt]: 0 }, id: { [Op.ne]: id } },
      order: [likeness, ['sold', 'DESC'], ['id', 'ASC']],
      limit: MAX_SIMILAR,
    });
    return rows.map(toCatalogProduct);
  }

  async listCombinations(modelFamilyId: number): Promise<IPricedCombination[]> {
    const rows = await ProductModel.findAll({
      where: {
        modelFamilyId,
        partnerId: null,
        catalogCanonicalId: null,
        catalogReviewRequired: false,
        serviceReferenceEnabled: true,
        inventoryStatus: 'available',
        targetPriceApprovedAt: { [Op.ne]: null },
        pricingReferenceMemberVnd: { [Op.gt]: 0 },
        combinationKey: { [Op.ne]: null },
      },
      order: [
        ['itemTypeKey', 'ASC'],
        ['id', 'ASC'],
      ],
      limit: MAX_COMBINATIONS,
    });
    return rows.map((row) => ({
      productId: row.id as number,
      itemType: row.itemTypeKey,
      conditionNodeIds: row.conditionNodeIds,
      sellingPriceVnd: row.pricingReferenceMemberVnd ?? 0,
    }));
  }
}
