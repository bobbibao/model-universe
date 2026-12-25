import { Injectable } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type {
  IMarketedProduct,
  IMarketingAsset,
  IMarketingRecords,
} from '../../application/ports/marketing-records.interface.js';
import type { IMarketingState } from '../../domain/agent-write.policy.js';
import type { AdPlatformName } from '../../domain/capability.js';
import { MarketingAssetModel } from './marketing-asset.model.js';

type Replacements = Readonly<Record<string, unknown>>;

// The rules look at no post older than a month.
const POSTS = `
  SELECT ref, coalesce(published_at, scheduled_at, created_at) AS at
    FROM marketing.marketing_post
   WHERE status NOT IN ('removed', 'failed')
     AND coalesce(published_at, scheduled_at, created_at) > CAST(:now AS timestamptz) - interval '31 days'`;

const OWN_PRODUCT = `NOT is_archived AND listing_status = 'published' AND partner_id IS NULL`;

// The photos come in the order of the shop.
const PRODUCTS = `
  SELECT product.id, product.sku, product.name, product.image_url AS "imageUrl", product.price_vnd AS "listPriceVnd",
         (SELECT coalesce(jsonb_agg(jsonb_build_object('id', image.id, 'url', image.url)
                                    ORDER BY image.sort_order, image.id), '[]')
            FROM products.product_image image WHERE image.product_id = product.id) AS images
    FROM products.product product
   WHERE NOT product.is_archived AND product.inventory_status = 'available'
     AND product.listing_status = 'published' AND product.catalog_canonical_id IS NULL
     AND (:isWhole OR product.sku IN (:skus))
   ORDER BY product.name, product.id`;

const PHOTO = `
  SELECT coalesce((SELECT image.url FROM products.product_image image WHERE image.product_id = product.id
                    ORDER BY image.sort_order, image.id LIMIT 1), product.image_url) AS url
    FROM products.product product WHERE sku = :sku AND ${OWN_PRODUCT}`;

const toAsset = ({ id, kind, title, url }: MarketingAssetModel): IMarketingAsset => ({
  id: id as number,
  kind,
  title,
  url,
});

/** `IN ()` is no SQL. */
const listOf = (skus: readonly string[]) => (skus.length ? [...skus] : ['']);

/** Also reads, and never writes, the products with all their photos in the one query a post needs. */
@Injectable()
export class SequelizeMarketingRecords implements IMarketingRecords {
  constructor(private readonly sequelize: Sequelize) {}

  async serialize(transaction: ITransaction): Promise<void> {
    await this.sequelize.query(`SELECT pg_advisory_xact_lock(hashtext('marketing_writes'))`, {
      transaction: toSequelizeTransaction(transaction),
    });
  }

  async readState(skus: readonly string[], now: Date, transaction: ITransaction) {
    const select = <T extends object>(sql: string, replacements: Replacements = {}) =>
      this.select<T>(sql, replacements, transaction);
    const products = await select<{ sku: string }>(
      `SELECT sku FROM products.product WHERE sku IN (:skus) AND ${OWN_PRODUCT}`,
      { skus: listOf(skus) },
    );
    const measured = await select<{ platform: AdPlatformName }>(
      `SELECT DISTINCT substr(capability, 5) AS platform FROM marketing.marketing_outcome WHERE capability LIKE 'ads\\_%'`,
    );
    return {
      campaigns: await select<IMarketingState['campaigns'][number]>(
        'SELECT ref, budget_vnd AS "budgetVnd", status FROM marketing.marketing_campaign',
      ),
      ads: await select<IMarketingState['ads'][number]>(
        `SELECT ref, campaign_ref AS "campaignRef", platform, status, daily_budget_vnd AS "dailyBudgetVnd",
                total_budget_vnd AS "totalBudgetVnd", coalesce(ends_at, created_at) AS "endsAt"
           FROM marketing.ad_campaign`,
      ),
      posts: await select<IMarketingState['posts'][number]>(POSTS, { now }),
      assets: await select<IMarketingState['assets'][number]>('SELECT id, kind FROM marketing.marketing_asset'),
      knownSkus: new Set(products.map(({ sku }) => sku)),
      measuredPlatforms: new Set(measured.map(({ platform }) => platform)),
    };
  }

  listProducts(skus?: readonly string[], transaction?: ITransaction): Promise<IMarketedProduct[]> {
    return this.select(PRODUCTS, { isWhole: skus === undefined, skus: listOf(skus ?? []) }, transaction);
  }

  async findPhotoUrl(sku: string, transaction: ITransaction): Promise<string | null> {
    const [photo] = await this.select<{ url: string }>(PHOTO, { sku }, transaction);
    return photo?.url ?? null;
  }

  async listAssets(): Promise<IMarketingAsset[]> {
    return (await MarketingAssetModel.findAll({ order: [['id', 'DESC']] })).map(toAsset);
  }

  async findAsset(id: number, transaction?: ITransaction): Promise<IMarketingAsset | null> {
    const row = await MarketingAssetModel.findByPk(id, {
      transaction: transaction ? toSequelizeTransaction(transaction) : null,
    });
    return row && toAsset(row);
  }

  async addAsset(asset: Omit<IMarketingAsset, 'id'>, uploadedByUserId: number): Promise<IMarketingAsset> {
    return toAsset(await MarketingAssetModel.create({ ...asset, uploadedByUserId }));
  }

  private select<T extends object>(sql: string, replacements: Replacements, transaction?: ITransaction): Promise<T[]> {
    return this.sequelize.query<T>(sql, {
      replacements,
      type: QueryTypes.SELECT,
      transaction: transaction ? toSequelizeTransaction(transaction) : null,
    });
  }
}
