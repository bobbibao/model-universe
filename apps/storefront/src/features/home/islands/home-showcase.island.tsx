'use client';

import {
  BannerCarousel,
  ProductCard,
  SlidingShelf,
  type IBannerLinkRenderProps,
  type IBannerSlide,
  type IProductCardData,
  type IProductCardLinkProps,
} from '@mu/ui';
import type { Locale } from '@/i18n/config';
import { Link } from '@/i18n/navigation';

export interface IHomeShowcaseIslandProps {
  readonly locale: Locale;
  readonly bannerLabel: string;
  readonly slides: readonly IBannerSlide[];
  readonly bestSellersTitle: string;
  readonly bestSellersNote: string;
  readonly seeAllLabel: string;
  readonly products: readonly IProductCardData[];
}

export const HomeShowcaseIsland = ({
  locale,
  bannerLabel,
  slides,
  bestSellersTitle,
  bestSellersNote,
  seeAllLabel,
  products,
}: IHomeShowcaseIslandProps) => {
  const renderBannerLink = ({ href, className, title, children }: IBannerLinkRenderProps) => (
    <Link href={href} className={className} title={title}>
      {children}
    </Link>
  );

  const renderCardLink = ({ href, className, 'aria-label': ariaLabel, children }: IProductCardLinkProps) => (
    <Link href={href} className={className} aria-label={ariaLabel}>
      {children}
    </Link>
  );

  return (
    <>
      <section className="mu-wrap pt-6 pb-2">
        <BannerCarousel slides={slides} label={bannerLabel} autoplayMs={6000} isLoop renderLink={renderBannerLink} />
      </section>

      <SlidingShelf
        title={bestSellersTitle}
        note={bestSellersNote}
        moreLabel={seeAllLabel}
        moreHref="/cua-hang"
        renderLink={renderBannerLink}
        isRanked
        autoplayMs={4200}
        isLoop={products.length > 4}
        className="mu-wrap pt-14"
        itemKeys={products.map((item) => item.id)}
        items={products.map((item) => (
          <ProductCard key={item.id} product={item} locale={locale} variant="rail" renderLink={renderCardLink} />
        ))}
      />
    </>
  );
};
