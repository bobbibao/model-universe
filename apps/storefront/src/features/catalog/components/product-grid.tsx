import type { Locale } from '@/i18n/config';
import type { ProductCardView } from '../data';
import { ShopProductCardIsland } from '../islands/shop-product-card.island';
import { toProductCardData } from '../product-card';

export interface IProductGridProps {
  readonly locale: Locale;
  readonly products: readonly ProductCardView[];
}

export const ProductGrid = ({ locale, products }: IProductGridProps) => (
  <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
    {products.map((product) => (
      <ShopProductCardIsland key={product.id} product={toProductCardData(product)} locale={locale} />
    ))}
  </div>
);
