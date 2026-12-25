'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { Carousel } from '@/components/carousel';
import { PromoIcon } from '@/components/promo-icon';
import { ShopProductCardIsland } from '@/features/catalog/islands/shop-product-card.island';
import type { IShopProductCardData } from '@/features/catalog/product-card';
import { Link } from '@/i18n/navigation';
import '../product-card-hover.css';

const MAX_RANK = 10;
const LOOPS_FROM = 6;

export interface IProductShelfIslandProps {
  readonly title: string;
  readonly note?: string | undefined;
  readonly tone?: 'hot' | 'new' | 'deal' | 'plain';
  readonly moreHref?: string | undefined;
  readonly products: readonly IShopProductCardData[];
  /** The first ones carry their place. */
  readonly isRanked?: boolean | undefined;
  readonly aside?: ReactNode;
}

/** A row of products that slides by itself. Without products there is none. */
export const ProductShelfIsland = ({
  title,
  note,
  tone = 'plain',
  moreHref,
  products,
  isRanked = false,
  aside,
}: IProductShelfIslandProps) => {
  const t = useTranslations('productTile');
  if (products.length === 0) return null;
  return (
    <section className={`product-rail mu-wrap is-${tone}`}>
      <header className="product-rail-head">
        <div>
          <h2>{title}</h2>
          {note ? <p>{note}</p> : null}
        </div>
        {aside}
        {moreHref ? (
          <Link href={moreHref} className="product-rail-more">
            {t('seeAll')} <PromoIcon name="arrow" size={14} />
          </Link>
        ) : null}
      </header>
      <Carousel
        label={title}
        className="product-rail-carousel"
        autoplayMs={4200}
        hasDots={false}
        isLoop={products.length >= LOOPS_FROM}
      >
        {products.map((product, index) => {
          const isPlaced = isRanked && index < MAX_RANK;
          return (
            <div key={product.id} className={`product-rail-item${isPlaced ? ' is-ranked' : ''}`}>
              {isPlaced ? <span className="rail-rank">{String(index + 1).padStart(2, '0')}</span> : null}
              <ShopProductCardIsland product={product} />
            </div>
          );
        })}
      </Carousel>
    </section>
  );
};
