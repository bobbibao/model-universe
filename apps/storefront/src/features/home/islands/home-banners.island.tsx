'use client';

import { BannerCarousel, type IBannerSlide } from '@mu/ui';
import type { Locale } from '@/i18n/config';
import { renderShelfLink } from './product-shelf.island';

export interface IHomeBannersIslandProps {
  readonly locale: Locale;
  readonly label: string;
  readonly slides: readonly IBannerSlide[];
}

export const HomeBannersIsland = ({ locale, label, slides }: IHomeBannersIslandProps) => (
  <section className="mu-wrap pt-6 pb-2">
    <BannerCarousel
      slides={slides}
      label={label}
      autoplayMs={6000}
      isLoop
      locale={locale}
      renderLink={renderShelfLink}
    />
  </section>
);
