import { Inject, Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { InvalidRequestError, NotFoundError } from '#common/domain/errors.js';
import type { IMediaChoice } from '../../../domain/agent/agent-write.js';
import type { IDraftContent } from '../../../domain/drafts/marketing-draft.js';
import { publicAddress } from '../../../domain/campaigns/tracked-link.js';
import { type IMarketingOptions, MARKETING_OPTIONS } from '../../shared/ports/marketing-options.interface.js';
import {
  type IMarketedProduct,
  type IMarketingRecords,
  MARKETING_RECORDS,
} from '../../shared/ports/marketing-records.interface.js';
import { type IPhotoTextRepository, PHOTO_TEXT_REPOSITORY } from '../ports/photo-text.repository.interface.js';
import { PostedPhotos } from './posted-photos.js';

const ASSET = 'asset:';
type Photos = Pick<IMarketedProduct, 'sku' | 'imageUrl' | 'images'>;

/** `product:<sku>` is the main photo of a product, `image:<id>` one of the others. */
const photoOf = <TProduct extends Photos>(key: string, products: readonly TProduct[]) => {
  for (const product of products) {
    if (key === `product:${product.sku}`) return { product, url: product.imageUrl };
    const image = product.images.find(({ id }) => key === `image:${id}`);
    if (image) return { product, url: image.url };
  }
  return undefined;
};

/** The full addresses of the pictures and videos a post or ad is sent with. */
@Injectable()
export class MarketingMediaFinder {
  constructor(
    @Inject(MARKETING_RECORDS) private readonly records: IMarketingRecords,
    @Inject(MARKETING_OPTIONS) private readonly options: IMarketingOptions,
    @Inject(PHOTO_TEXT_REPOSITORY) private readonly photoTexts: IPhotoTextRepository,
    private readonly photos: PostedPhotos,
  ) {}

  /** Draws the photo `find` will answer with. It takes a while, so it comes before the transaction. */
  async drawPhoto({ sku, assetId }: IMediaChoice): Promise<string | null> {
    if (sku === null || assetId !== null) return null;
    const [product] = await this.photoTexts.listBySkus([sku]);
    const photoUrl = product && (product.images[0]?.url ?? product.imageUrl);
    return photoUrl ? this.photos.addressOf(product, photoUrl) : null;
  }

  /** The same for the photos of a draft, by their keys. */
  async drawPhotosOf({ skus, mediaKeys }: IDraftContent): Promise<ReadonlyMap<string, string>> {
    const products = await this.photoTexts.listBySkus(skus);
    const drawn = new Map<string, string>();
    for (const key of mediaKeys) {
      const photo = photoOf(key, products);
      if (photo?.url) drawn.set(key, await this.photos.addressOf(photo.product, photo.url));
    }
    return drawn;
  }

  /** For the agent: an uploaded file, or the first photo of a product, `drawn` when that worked. */
  async find({ sku, assetId }: IMediaChoice, drawn: string | null, transaction: ITransaction): Promise<string | null> {
    if (assetId !== null) return this.address((await this.records.findAsset(assetId, transaction))?.url);
    const photoUrl = sku === null ? null : await this.records.findPhotoUrl(sku, transaction);
    return photoUrl === null ? null : (drawn ?? this.address(photoUrl));
  }

  /** For a draft: what was picked, in that order. Photos have to belong to its products, which are still for sale. */
  async listOfDraft(
    content: IDraftContent,
    drawn: ReadonlyMap<string, string>,
    transaction: ITransaction,
  ): Promise<string[]> {
    const { skus, mediaKeys, channel } = content;
    const products = skus.length ? await this.records.listProducts(skus, transaction) : [];
    if (products.length !== skus.length)
      throw new NotFoundError('A product is no longer for sale.', { reason: 'PRODUCT_NOT_FOUND' });
    const kind = channel === 'tiktok' ? 'video' : 'image';
    const urls: string[] = [];
    for (const key of mediaKeys) {
      const photo = photoOf(key, products);
      const url = photo
        ? (drawn.get(key) ?? this.address(photo.url))
        : this.address(await this.findAssetUrl(key, kind, transaction));
      if (!url)
        throw new InvalidRequestError('A picture or video does not fit, or belongs to another product.', {
          reason: 'MEDIA_INVALID',
        });
      urls.push(url);
    }
    return [...new Set(urls)];
  }

  private async findAssetUrl(key: string, kind: 'image' | 'video', transaction: ITransaction) {
    if (!key.startsWith(ASSET)) return undefined;
    const asset = await this.records.findAsset(Number(key.slice(ASSET.length)), transaction);
    return asset?.kind === kind ? asset.url : undefined;
  }

  private address(url: string | null | undefined): string | null {
    return url === null || url === undefined ? null : publicAddress(this.options.shopPublicUrl, url);
  }
}
