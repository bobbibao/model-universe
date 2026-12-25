import type { ProductCardView } from '@/features/catalog/data';
import { isDrop, type Promotions, type Voucher } from '@/features/promotions/promotions';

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

/** A photo of the shop itself, not a picture of the maker or another shop. */
const isShopPhoto = (url: string): boolean =>
  URL.canParse(url, 'https://shop.invalid') &&
  /^\/(?:mu-media\/)?(?:uploads|pictures)\//.test(new URL(url, 'https://shop.invalid').pathname);

/** What the first banner shows: photos of the shop only, the fourth product as the large one when it has one. */
export const shopPhotos = (products: readonly IBannerProduct[]): readonly IBannerPhoto[] => {
  const own = products.filter(({ imageUrl }) => isShopPhoto(imageUrl));
  const fourth = products[LEAD];
  const lead = fourth && isShopPhoto(fourth.imageUrl) ? fourth : own.find(({ stock }) => stock > 0);
  const others = own.filter((product) => product !== lead && product.stock > 0);
  return [...(lead ? [lead] : []), ...others].slice(0, PHOTOS).map(toPhoto);
};

/** Three products for each banner, starting further down the list for each. Only what a customer can buy is shown. */
export const bannerPhotos = (products: readonly IBannerProduct[], offset = 0): readonly IBannerPhoto[] => {
  const shown = products.filter(
    ({ imageUrl, stock }) => imageUrl !== '' && !imageUrl.includes('placehold.co') && stock > 0,
  );
  return Array.from({ length: Math.min(PHOTOS, shown.length) }, (_, index) => shown[(offset + index) % shown.length])
    .filter((product) => product !== undefined)
    .map(toPhoto);
};

/** The products of the sale that runs; without any, some that a customer can buy. */
export const salePhotos = (
  onSale: readonly IBannerProduct[],
  products: readonly IBannerProduct[],
): readonly IBannerPhoto[] => (onSale.length > 0 ? onSale.slice(0, PHOTOS).map(toPhoto) : bannerPhotos(products));

/** The codes everybody can type, then the ones to save that are not all gone. */
export const vouchersOfToday = ({ standing, drops }: Promotions): readonly Voucher[] =>
  [...standing, ...drops].filter((voucher) => !isDrop(voucher) || voucher.remaining !== 0).slice(0, MAX_VOUCHERS);
