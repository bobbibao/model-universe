import { ShopProductCard } from './shop-product-card';
import type { ProductCardView } from '../utils/data';
import { toProductCardData } from '../utils/product-card';

const GRID = 'catalog-product-grid grid grid-cols-2 gap-3 sm:gap-6 md:grid-cols-3 lg:grid-cols-4';

export const ProductGrid = ({ products }: { readonly products: readonly ProductCardView[] }) => (
  <div className={GRID}>
    {products.map((product, index) => (
      <ShopProductCard key={product.id} product={toProductCardData(product)} isPriority={index === 0} />
    ))}
  </div>
);

/** Keeps the place of the products that are on their way. */
export const ProductGridSkeleton = ({ count }: { readonly count: number }) => (
  <div className={GRID} aria-hidden="true">
    {Array.from({ length: count }, (_, index) => (
      <div key={index} className="catalog-product-skeleton">
        <div className="catalog-skeleton-photo" />
        <div className="catalog-skeleton-copy">
          <span />
          <span />
          <span />
        </div>
      </div>
    ))}
  </div>
);
