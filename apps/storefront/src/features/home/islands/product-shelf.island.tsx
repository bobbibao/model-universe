'use client';

import { type IBannerLinkRenderProps, SlidingShelf } from '@mu/ui';
import { ShopProductCardIsland } from '@/features/catalog/islands/shop-product-card.island';
import type { IShopProductCardData } from '@/features/catalog/product-card';
import type { Locale } from '@/i18n/config';
import { Link } from '@/i18n/navigation';

const MAX_RANK = 10;

export interface IProductShelfIslandProps {
  readonly locale: Locale;
  readonly title: string;
  readonly note: string;
  readonly moreLabel: string;
  readonly moreHref: string;
  readonly products: readonly IShopProductCardData[];
  /** The first ones carry their place. */
  readonly isRanked?: boolean | undefined;
}

export const renderShelfLink = ({ href, className, title, children }: IBannerLinkRenderProps) => (
  <Link href={href} className={className} title={title}>
    {children}
  </Link>
);

/** A row of products that slides by itself. Without products there is none. */
export const ProductShelfIsland = ({ locale, products, isRanked = false, ...texts }: IProductShelfIslandProps) =>
  products.length === 0 ? null : (
    <SlidingShelf
      {...texts}
      renderLink={renderShelfLink}
      autoplayMs={4200}
      locale={locale}
      isLoop={products.length > 4}
      className="mu-wrap pt-14"
      itemKeys={products.map(({ id }) => id)}
      items={products.map((product, index) => (
        <ShopProductCardIsland
          key={product.id}
          product={product}
          locale={locale}
          variant="rail"
          rank={isRanked && index < MAX_RANK ? index + 1 : undefined}
        />
      ))}
    />
  );
