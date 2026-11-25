import type { MarketingDraftInput, MarketingOptions } from './types/admin-marketing';

export const selectedSkus = (input: MarketingDraftInput) => input.skus ?? (input.sku ? [input.sku] : []);
export const selectedMediaKeys = (input: MarketingDraftInput) =>
  input.mediaKeys ?? (input.assetId ? [`asset:${input.assetId}`] : input.sku ? [`product:${input.sku}`] : []);

export interface MarketingMediaOption {
  key: string;
  title: string;
  url: string;
  kind: 'image' | 'video';
  sku?: string;
}

// A product photo as the post will carry it: the server draws the product's posting text on it (admin only).
export const postedPhotoUrl = (productId: number, src: string, version = '') =>
  `/api/admin/products/${productId}/social-image?src=${encodeURIComponent(src)}&v=${encodeURIComponent(version)}`;

export function marketingMediaOptions(options: MarketingOptions | undefined, skus: string[]): MarketingMediaOption[] {
  return [
    ...(options?.products ?? [])
      .filter((product) => skus.includes(product.sku))
      .flatMap((product) => [
        ...(product.imageUrl
          ? [
              {
                key: `product:${product.sku}`,
                title: product.name,
                url: postedPhotoUrl(product.id, product.imageUrl, product.socialVersion),
                kind: 'image' as const,
                sku: product.sku,
              },
            ]
          : []),
        ...(product.images ?? [])
          .filter((image) => image.url !== product.imageUrl)
          .map((image) => ({
            key: `image:${image.id}`,
            title: product.name,
            url: postedPhotoUrl(product.id, image.url, product.socialVersion),
            kind: 'image' as const,
            sku: product.sku,
          })),
      ]),
    ...(options?.assets ?? []).map((asset) => ({
      key: `asset:${asset.id}`,
      title: asset.title,
      url: asset.url,
      kind: asset.kind,
    })),
  ];
}
