import { Injectable } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type {
  IMarketedProduct,
  IMarketingAsset,
  IMarketingRecords,
} from '../../../application/shared/ports/marketing-records.interface.js';
import type { IMarketingState } from '../../../domain/agent/agent-write.policy.js';
import type { AdPlatformName } from '../../../domain/shared/capability.js';
import { type IPhotographedProduct, ProductsFacade } from '../../../../../catalog/products/index.js';
import { MarketingAssetModel } from '../media/marketing-asset.model.js';

type Replacements = Readonly<Record<string, unknown>>;

// The rules look at no post older than a month.
const POSTS = `
  SELECT ref, coalesce(published_at, scheduled_at, created_at) AS at
    FROM marketing.marketing_post
   WHERE status NOT IN ('removed', 'failed')
     AND coalesce(published_at, scheduled_at, created_at) > CAST(:now AS timestamptz) - interval '31 days'`;

/** The shop's own, for customers to see. */
const isOwnListed = ({ partnerId, isListed }: IPhotographedProduct) => partnerId === null && isListed;

const toAsset = ({ id, kind, title, url }: MarketingAssetModel): IMarketingAsset => ({
  id: id as number,
  kind,
  title,
  url,
});

@Injectable()
export class SequelizeMarketingRecords implements IMarketingRecords {
  constructor(
    private readonly sequelize: Sequelize,
    private readonly products: ProductsFacade,
  ) {}

  async serialize(transaction: ITransaction): Promise<void> {
    await this.sequelize.query(`SELECT pg_advisory_xact_lock(hashtext('marketing_writes'))`, {
      transaction: toSequelizeTransaction(transaction),
    });
  }

  async readState(skus: readonly string[], now: Date, transaction: ITransaction) {
    const select = <T extends object>(sql: string, replacements: Replacements = {}) =>
      this.select<T>(sql, replacements, transaction);
    const products = await this.products.listPhotographed({ skus }, transaction);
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
      knownSkus: new Set(products.filter(isOwnListed).map(({ sku }) => sku)),
      measuredPlatforms: new Set(measured.map(({ platform }) => platform)),
    };
  }

  async listProducts(skus?: readonly string[], transaction?: ITransaction): Promise<IMarketedProduct[]> {
    const products = await this.products.listPhotographed({ skus, isSellable: true }, transaction);
    return products.map(({ id, sku, name, imageUrl, listPriceVnd, images }) => ({
      id,
      sku,
      name,
      imageUrl,
      listPriceVnd,
      images,
    }));
  }

  async findPhotoUrl(sku: string, transaction: ITransaction): Promise<string | null> {
    const [product] = (await this.products.listPhotographed({ skus: [sku] }, transaction)).filter(isOwnListed);
    return product ? (product.images[0]?.url ?? product.imageUrl) : null;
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
