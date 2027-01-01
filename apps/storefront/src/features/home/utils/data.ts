import type { ProductCardView } from '@/features/catalog/utils/data';
import { isDrop, type Promotions, type Voucher } from '@/features/promotions/utils/promotions';

const PHOTOS = 3;
const MAX_VOUCHERS = 10;
const LEAD = 3;

export interface IBannerProduct extends Pick<ProductCardView, 'id' | 'imageUrl' | 'name' | 'slug'> {
  readonly stock: number;
}

export interface IBannerPhoto {
  readonly id: number;
  readonly name: string;
  readonly href: string;
  readonly imageUrl: string;
}

const toPhoto = ({ id, name, slug, imageUrl }: IBannerProduct): IBannerPhoto => ({
  ...{ id, name, imageUrl, href: `/san-pham/${slug}` },
});

const isRealPhoto = ({ imageUrl, stock }: IBannerProduct): boolean =>
  imageUrl.trim() !== '' && !imageUrl.includes('placehold.co') && stock > 0;

/** What the first banner shows: only photos the shop took itself, that of the fourth product as the large one. */
export const shopPhotos = (
  products: readonly IBannerProduct[],
  mediaUrl: string | undefined,
): readonly IBannerPhoto[] => {
  const isShopPhoto = (url: string): boolean => mediaUrl !== undefined && url.startsWith(`${mediaUrl}/`);
  const own = products.filter(({ imageUrl, stock }) => isShopPhoto(imageUrl) && stock > 0);
  const fourth = products[LEAD];
  const lead = fourth && isShopPhoto(fourth.imageUrl) && fourth.stock > 0 ? fourth : own[0];
  const others = own.filter((product) => product !== lead);
  return [...(lead ? [lead] : []), ...others].slice(0, PHOTOS).map(toPhoto);
};

/** Three products for each banner, starting further down the list for each. Only what a customer can buy is shown. */
export const bannerPhotos = (products: readonly IBannerProduct[], offset = 0): readonly IBannerPhoto[] => {
  const shown = products.filter(isRealPhoto);
  return Array.from({ length: Math.min(PHOTOS, shown.length) }, (_, index) => shown[(offset + index) % shown.length])
    .filter((product) => product !== undefined)
    .map(toPhoto);
};

/** The products of the sale that runs; without any, some that a customer can buy. */
export const salePhotos = (
  onSale: readonly IBannerProduct[],
  products: readonly IBannerProduct[],
): readonly IBannerPhoto[] => {
  const shown = onSale.filter(isRealPhoto);
  return shown.length > 0 ? shown.slice(0, PHOTOS).map(toPhoto) : bannerPhotos(products);
};

/** The codes everybody can type, then the ones to save that are not all gone. */
export const vouchersOfToday = ({ standing, drops }: Promotions): readonly Voucher[] =>
  [...standing, ...drops].filter((voucher) => !isDrop(voucher) || voucher.remaining !== 0).slice(0, MAX_VOUCHERS);
