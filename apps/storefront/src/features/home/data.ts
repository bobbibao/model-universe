import type { ProductCardView } from '@/features/catalog/data';
import { isDrop, type Promotions, type Voucher } from '@/features/promotions/promotions';

const PHOTOS = 3;
const MAX_VOUCHERS = 10;

export interface IBannerProduct extends Pick<ProductCardView, 'id' | 'imageUrl' | 'name' | 'slug'> {
  readonly stock: number;
}

/** Three products for each banner, starting further down the list for each. Only what a customer can buy is shown. */
export const bannerPhotos = (products: readonly IBannerProduct[], offset = 0) => {
  const shown = products.filter(({ imageUrl, stock }) => imageUrl !== '' && stock > 0);
  return Array.from({ length: Math.min(PHOTOS, shown.length) }, (_, index) => shown[(offset + index) % shown.length])
    .filter((product) => product !== undefined)
    .map(({ id, imageUrl, name, slug }) => ({
      ...{ id: String(id), src: imageUrl, alt: name, title: name },
      href: `/san-pham/${slug}`,
    }));
};

/** The codes everybody can type, then the ones to save that are not all gone. */
export const vouchersOfToday = ({ standing, drops }: Promotions): readonly Voucher[] =>
  [...standing, ...drops].filter((voucher) => !isDrop(voucher) || voucher.remaining !== 0).slice(0, MAX_VOUCHERS);
