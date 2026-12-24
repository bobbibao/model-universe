'use client';

import { type IProductCardLinkProps, ProductCard } from '@mu/ui';
import type { Locale } from '@/i18n/config';
import { Link } from '@/i18n/navigation';
import type { ProductCardView } from '../data';
import { toProductCardData } from '../product-card';

const renderCardLink = ({ href, className, 'aria-label': ariaLabel, children }: IProductCardLinkProps) => (
  <Link href={href} className={className} aria-label={ariaLabel}>
    {children}
  </Link>
);

export interface IProductGridProps {
  readonly locale: Locale;
  readonly products: readonly ProductCardView[];
}

export const ProductGrid = ({ locale, products }: IProductGridProps) => (
  <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
    {products.map((product) => (
      <ProductCard key={product.id} product={toProductCardData(product)} locale={locale} renderLink={renderCardLink} />
    ))}
  </div>
);
