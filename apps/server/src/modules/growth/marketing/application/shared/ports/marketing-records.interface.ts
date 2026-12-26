import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { IMarketingState } from '../../../domain/agent/agent-write.policy.js';

export interface IMarketingAsset {
  readonly id: number;
  readonly kind: 'image' | 'video';
  readonly title: string;
  readonly url: string;
}

/** A product that can be advertised, with its photos in the order of the shop. */
export interface IMarketedProduct {
  readonly id: number;
  readonly sku: string;
  readonly name: string;
  readonly imageUrl: string;
  readonly listPriceVnd: number;
  readonly images: readonly { readonly id: number; readonly url: string }[];
}

export interface IMarketingRecords {
  /** One write of marketing at a time until the transaction ends: two never pass a check against the same state. */
  serialize(transaction: ITransaction): Promise<void>;
  /** What the rules for the agent look at, without the budget and the settings. */
  readState(
    skus: readonly string[],
    now: Date,
    transaction: ITransaction,
  ): Promise<Pick<IMarketingState, 'campaigns' | 'ads' | 'posts' | 'assets' | 'knownSkus' | 'measuredPlatforms'>>;
  /** Shown in the shop, by name; with `skus` only those. */
  listProducts(skus?: readonly string[], transaction?: ITransaction): Promise<IMarketedProduct[]>;
  /** The first photo of a product the shop sells itself. */
  findPhotoUrl(sku: string, transaction: ITransaction): Promise<string | null>;
  listAssets(): Promise<IMarketingAsset[]>;
  findAsset(id: number, transaction?: ITransaction): Promise<IMarketingAsset | null>;
  addAsset(asset: Omit<IMarketingAsset, 'id'>, uploadedByUserId: number): Promise<IMarketingAsset>;
}

export const MARKETING_RECORDS = Symbol('MARKETING_RECORDS');
