'use client';

import { type IFreeShippingTier, MEMBER_TIERS } from '@mu/domain';
import { useCountdown } from '@mu/ui';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { Carousel } from '@/components/layout/carousel';
import { ProductImage } from '@/components/product/product-image';
import { PromoIcon, type PromoIconName } from '@/components/icons/promo-icon';
import { Link } from '@/i18n/navigation';
import { useShopFormat } from '@/hooks/use-shop-format';
import type { IBannerPhoto } from '../utils/data';

const AUTOPLAY_MS = 6000;

/** One large photo and two beside it; fewer fill the same frame. Each leads to its product. */
const Collage = ({
  photos,
  isFirst = false,
}: {
  readonly photos: readonly IBannerPhoto[];
  readonly isFirst?: boolean;
}) =>
  photos.length === 0 ? null : (
    <div className="banner-collage" data-count={photos.length}>
      {photos.map(({ id, name, href, imageUrl }, index) => (
        <Link key={id} href={href} className={`banner-photo is-${String(index)}`} title={name}>
          <ProductImage
            src={imageUrl}
            alt={name}
            priority={isFirst && index === 0}
            sizes={index === 0 ? '(min-width: 1024px) 26vw, 60vw' : '(min-width: 1024px) 14vw, 30vw'}
            className="object-cover"
          />
        </Link>
      ))}
    </div>
  );

interface ISlideProps {
  readonly href: string;
  readonly tone: string;
  readonly icon: PromoIconName;
  readonly kicker: string;
  readonly title: string;
  readonly action: string;
  readonly photos: readonly IBannerPhoto[];
  readonly children: ReactNode;
}

const Slide = ({ href, tone, icon, kicker, title, action, photos, children }: ISlideProps) => (
  <div className={`home-banner ${tone}`}>
    <Link href={href} className="banner-copy">
      <span className="banner-kicker">
        <PromoIcon name={icon} size={16} />
        {kicker}
      </span>
      <h2>{title}</h2>
      {children}
      <span className="banner-cta">
        {action} <PromoIcon name="arrow" size={16} />
      </span>
    </Link>
    <Collage photos={photos} />
  </div>
);

/** What the shop sells and the two ways in; its title is the one of the page. */
const ShopSlide = ({ photos }: Pick<ISlideProps, 'photos'>) => {
  const t = useTranslations('home');
  return (
    <div className="home-banner is-shop">
      <div className="banner-copy">
        <h1>{t('heroTitle')}</h1>
        <p>{t('heroLead')}</p>
        <span className="banner-actions">
          <Link href="/cua-hang" className="banner-cta">
            {t('heroPrimary')} <PromoIcon name="arrow" size={16} />
          </Link>
          <Link href="/uu-dai" className="banner-cta is-secondary">
            {t('heroSecondary')}
          </Link>
        </span>
      </div>
      <Collage photos={photos} isFirst />
    </div>
  );
};

const Clock = ({ endsAt, label }: { readonly endsAt: string; readonly label: string }) => {
  const t = useTranslations('homePromotions');
  const countdown = useCountdown(endsAt);
  if (!countdown) return null;
  return (
    <span className="banner-clock">
      <small>{label}</small>
      {countdown.days > 0 ? <b>{t('days', { count: countdown.days })}</b> : null}
      {countdown.clock.split(':').map((part, index) => (
        <b key={index}>{part}</b>
      ))}
    </span>
  );
};

const FreeshipSteps = ({ tiers }: { readonly tiers: readonly IFreeShippingTier[] }) => {
  const t = useTranslations('homePromotions');
  const { money } = useShopFormat();
  return (
    <ul className="banner-steps">
      {tiers.map(({ code, minOrderVnd, maxShippingVnd }) => (
        <li key={code}>
          <span>{t('fromOrder', { amount: money(minOrderVnd) })}</span>
          <b>−{money(maxShippingVnd)}</b>
        </li>
      ))}
    </ul>
  );
};

const TierNames = () => {
  const t = useTranslations('tiers');
  return (
    <ol className="banner-tiers">
      {MEMBER_TIERS.map(({ name }) => (
        <li key={name} className={`tier-${name.toLowerCase()}`}>
          {t(name)}
        </li>
      ))}
    </ol>
  );
};

interface IBannerSale {
  readonly href: string;
  readonly title: string;
  readonly maximumPercent: number;
  readonly endsAt: string;
}

export interface IHomeBannersProps {
  /** The sale that runs now. */
  readonly sale: IBannerSale | undefined;
  /** The codes for everybody; without one there is no slide about them. */
  readonly freeShipping: readonly IFreeShippingTier[];
  readonly photos: Readonly<Record<'shop' | 'sale' | 'vouchers' | 'freeship' | 'member', readonly IBannerPhoto[]>>;
}

/** What the shop sells, then the sale, the vouchers, free shipping and the membership, each with real products. */
export const HomeBanners = ({ sale, freeShipping, photos }: IHomeBannersProps) => {
  const t = useTranslations('homePromotions');
  const { money } = useShopFormat();
  return (
    <Carousel label={t('bannerLabel')} className="home-banner-carousel" autoplayMs={AUTOPLAY_MS} isLoop>
      <ShopSlide photos={photos.shop} />
      {sale ? (
        <Slide
          {...{ tone: 'is-sale', icon: 'bolt', kicker: t('flashSale'), title: sale.title, action: t('shopNow') }}
          href={sale.href}
          photos={photos.sale}
        >
          <p>{t('flashUpTo', { percent: sale.maximumPercent })}</p>
          <Clock endsAt={sale.endsAt} label={t('endsIn')} />
        </Slide>
      ) : null}
      <Slide
        {...{ tone: 'is-vouchers', icon: 'ticket', kicker: t('vouchersKicker'), title: t('vouchersTitle') }}
        action={t('collect')}
        href="/uu-dai#vouchers"
        photos={photos.vouchers}
      >
        <p>{t('vouchersText')}</p>
      </Slide>
      {freeShipping.length > 0 ? (
        <Slide
          {...{ tone: 'is-ship', icon: 'truck', kicker: t('freeshipKicker'), action: t('seeCodes') }}
          title={t('freeshipTitle', {
            amount: money(Math.max(...freeShipping.map(({ maxShippingVnd }) => maxShippingVnd))),
          })}
          href="/uu-dai#vouchers"
          photos={photos.freeship}
        >
          <FreeshipSteps tiers={freeShipping} />
        </Slide>
      ) : null}
      <Slide
        {...{ tone: 'is-member', icon: 'crown', kicker: t('memberKicker'), title: t('memberTitle') }}
        action={t('memberCta')}
        href="/services/loyalty"
        photos={photos.member}
      >
        <p>{t('memberText')}</p>
        <TierNames />
      </Slide>
    </Carousel>
  );
};
