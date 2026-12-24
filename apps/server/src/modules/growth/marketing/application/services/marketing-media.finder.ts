import { Inject, Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { InvalidRequestError, NotFoundError } from '#common/domain/errors.js';
import type { IMediaChoice } from '../../domain/agent-write.js';
import type { IDraftContent } from '../../domain/marketing-draft.js';
import { publicAddress } from '../../domain/tracked-link.js';
import { type IMarketingOptions, MARKETING_OPTIONS } from '../ports/marketing-options.interface.js';
import {
  type IMarketedProduct,
  type IMarketingRecords,
  MARKETING_RECORDS,
} from '../ports/marketing-records.interface.js';

/** The full addresses of the pictures and videos a post or ad is sent with. */
@Injectable()
export class MarketingMediaFinder {
  constructor(
    @Inject(MARKETING_RECORDS) private readonly records: IMarketingRecords,
    @Inject(MARKETING_OPTIONS) private readonly options: IMarketingOptions,
  ) {}

  /** For the agent: an uploaded file, or the first photo of a product. */
  async find({ sku, assetId }: IMediaChoice, transaction: ITransaction): Promise<string | null> {
    if (assetId !== null) return this.address((await this.records.findAsset(assetId, transaction))?.url);
    return sku === null ? null : this.address(await this.records.findPhotoUrl(sku, transaction));
  }

  /** For a draft: what was picked, in that order. Photos have to belong to its products, which are still for sale. */
  async listOfDraft(content: IDraftContent, transaction: ITransaction): Promise<string[]> {
    const { skus, mediaKeys, channel } = content;
    const products = skus.length ? await this.records.listProducts(skus, transaction) : [];
    if (products.length !== skus.length)
      throw new NotFoundError('A product is no longer for sale.', { reason: 'PRODUCT_NOT_FOUND' });
    const kind = channel === 'tiktok' ? 'video' : 'image';
    const urls: string[] = [];
    for (const key of mediaKeys) {
      const url = this.address(await this.resolve(key, kind, products, transaction));
      if (!url)
        throw new InvalidRequestError('A picture or video does not fit, or belongs to another product.', {
          reason: 'MEDIA_INVALID',
        });
      urls.push(url);
    }
    return [...new Set(urls)];
  }

  private async resolve(
    key: string,
    kind: 'image' | 'video',
    products: readonly IMarketedProduct[],
    transaction: ITransaction,
  ): Promise<string | undefined> {
    const [type = '', ...rest] = key.split(':');
    const id = rest.join(':');
    if (type === 'product') return products.find(({ sku }) => sku === id)?.imageUrl;
    if (type === 'image') return products.flatMap(({ images }) => images).find((image) => image.id === Number(id))?.url;
    const asset = await this.records.findAsset(Number(id), transaction);
    return asset?.kind === kind ? asset.url : undefined;
  }

  private address(url: string | null | undefined): string | null {
    return url === null || url === undefined ? null : publicAddress(this.options.shopPublicUrl, url);
  }
}
