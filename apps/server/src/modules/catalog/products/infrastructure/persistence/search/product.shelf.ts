import { Injectable } from '@nestjs/common';
import { literal, Op, QueryTypes, type WhereOptions } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import type { ICatalogProduct } from '../../../application/search/product.catalog.interface.js';
import type {
  IBrandStats,
  IProductShelf,
  IShelfFilter,
  IShelfSort,
  IShelfStats,
  IShelfSummary,
  SHELF_STATES,
} from '../../../application/search/product.shelf.interface.js';
import { matchesFilter, toCatalogProduct } from './catalog-product.js';
import { ProductModel } from '../products/product.model.js';

/** One value per model and seller; an older product without a family is a model of its own. */
const MODEL = `(coalesce(partner_id::text, 'shop') || ':' || coalesce('f' || model_family_id, 'p' || id))`;
/** What the units on the shelf were bought for; those of no lot count with the price of the latest receipt. */
const STOCK_COST = `(
  SELECT coalesce(sum(lot.units_left * lot.unit_cost_vnd::bigint), 0)
         + greatest(product.stock - coalesce(sum(lot.units_left), 0), 0) * product.import_price_vnd
    FROM inventory.stock_lot lot WHERE lot.product_id = product.id AND lot.units_left > 0)`;
const OWN_ON_SHELF = `FROM products.product WHERE kind = 'model' AND partner_id IS NULL AND catalog_canonical_id IS NULL AND NOT is_archived`;

const STATES: Readonly<Record<(typeof SHELF_STATES)[number], WhereOptions>> = {
  active: { isArchived: false },
  archived: { isArchived: true },
  featured: { isFeatured: true },
  held: { inventoryStatus: { [Op.ne]: 'available' } },
  review: { listingStatus: 'review', isArchived: true },
  unplaced: { [Op.or]: [{ modelFamilyId: null }, { catalogReviewRequired: true }] },
};
const COLUMNS: Readonly<Record<IShelfSort['by'], string>> = {
  id: 'id',
  name: 'name',
  listPriceVnd: 'priceVnd',
  stock: 'stock',
  sold: 'sold',
  createdAt: 'createdAt',
  receivedAt: 'productionDate',
};

const matches = ({ states, stockLevels, ...filter }: IShelfFilter): WhereOptions => ({
  [Op.and]: [
    { kind: 'model', catalogCanonicalId: null },
    ...matchesFilter(filter),
    ...(states.length ? [{ [Op.or]: states.map((state) => STATES[state]) }] : []),
    ...(stockLevels.length ? [{ stock: { [Op.in]: [...stockLevels] } }] : []),
  ],
});

const numbersOf = <T extends object>(row: T): T =>
  Object.fromEntries(
    Object.entries(row).map(([name, value]) => [
      name,
      name === 'brandName' || name === 'condition' ? (value as string) : Number(value),
    ]),
  ) as T;

@Injectable()
export class ProductShelf implements IProductShelf {
  constructor(private readonly sequelize: Sequelize) {}

  async list(filter: IShelfFilter, sort: IShelfSort, page: IPageRequest): Promise<IPage<ICatalogProduct>> {
    const { rows, count } = await ProductModel.findAndCountAll({
      where: matches(filter),
      order: [
        [COLUMNS[sort.by], sort.direction],
        ['id', 'DESC'],
      ],
      limit: page.perPage,
      offset: (page.page - 1) * page.perPage,
    });
    return { ...page, items: rows.map(toCatalogProduct), total: count };
  }

  async listByModel(filter: IShelfFilter, page: IPageRequest): Promise<IPage<readonly ICatalogProduct[]>> {
    const where = matches(filter);
    const models = await ProductModel.findAll({
      attributes: [[literal(MODEL), 'model']],
      where,
      group: ['model'],
      order: [[literal('max(id)'), 'DESC']],
      limit: page.perPage,
      offset: (page.page - 1) * page.perPage,
    });
    const [{ models: total }, rows] = await Promise.all([
      this.summarize(filter),
      models.length
        ? ProductModel.findAll({
            attributes: { include: [[literal(MODEL), 'model']] },
            where: {
              [Op.and]: [
                where,
                literal(
                  `${MODEL} IN (${models.map((row) => this.sequelize.escape(row.get('model') as string)).join(', ')})`,
                ),
              ],
            },
            order: [['id', 'DESC']],
          })
        : [],
    ]);
    const products = new Map<unknown, ICatalogProduct[]>();
    for (const row of rows) {
      const model = row.get('model');
      products.set(model, [...(products.get(model) ?? []), toCatalogProduct(row)]);
    }
    return { ...page, items: [...products.values()], total };
  }

  async summarize(filter: IShelfFilter): Promise<IShelfSummary> {
    const [counts, levels] = await Promise.all([
      ProductModel.findOne({
        attributes: [
          [literal(`count(DISTINCT ${MODEL})`), 'models'],
          [literal('count(*)'), 'products'],
          [literal('coalesce(sum(stock), 0)'), 'units'],
        ],
        where: matches(filter),
      }),
      ProductModel.findAll({
        attributes: ['stock'],
        where: matches({ ...filter, stockLevels: [] }),
        group: ['stock'],
        order: [['stock', 'ASC']],
      }),
    ]);
    return {
      models: Number(counts?.get('models')),
      products: Number(counts?.get('products')),
      stock: Number(counts?.get('units')),
      stockLevels: levels.map(({ stock }) => stock),
    };
  }

  async stats(): Promise<IShelfStats> {
    const amounts = `count(DISTINCT ${MODEL}) AS models, count(*) FILTER (WHERE stock > 0) AS "inStock",
      coalesce(sum(stock), 0) AS stock, coalesce(sum(${STOCK_COST}), 0) AS "costVnd",
      coalesce(sum(coalesce(pricing_reference_member_vnd, price_vnd)::bigint * stock), 0) AS "sellingValueVnd"`;
    const [totals, brands, conditions] = await Promise.all([
      this.select<IShelfStats['totals']>(
        `SELECT ${amounts}, count(*) AS products, count(DISTINCT lower(name)) AS names,
                count(DISTINCT brand_name) AS brands, count(*) FILTER (WHERE stock = 0) AS "outOfStock",
                coalesce(sum(price_vnd::bigint * stock), 0) AS "listValueVnd",
                count(*) FILTER (WHERE stock > 0 AND import_price_vnd = 0) AS "withoutCost",
                coalesce(round(avg(extract(epoch FROM now() - coalesce(production_date, created_at)) / 86400)
                  FILTER (WHERE stock > 0)), 0) AS "averageDaysInStock"
         ${OWN_ON_SHELF}`,
      ),
      this.select<IBrandStats>(
        `SELECT brand_name AS "brandName", ${amounts} ${OWN_ON_SHELF} GROUP BY brand_name ORDER BY brand_name`,
      ),
      this.select<IShelfStats['conditions'][number]>(
        `SELECT condition, count(*) AS products, count(*) FILTER (WHERE stock > 0) AS "inStock",
                coalesce(sum(stock), 0) AS stock
         ${OWN_ON_SHELF} GROUP BY condition ORDER BY condition`,
      ),
    ]);
    if (!totals[0]) throw new Error('The products could not be counted.');
    return { totals: totals[0], brands, conditions };
  }

  /** Counts and sums come as text: they may be larger than an integer. */
  private async select<T extends object>(sql: string): Promise<T[]> {
    return (await this.sequelize.query<T>(sql, { type: QueryTypes.SELECT })).map(numbersOf);
  }
}
