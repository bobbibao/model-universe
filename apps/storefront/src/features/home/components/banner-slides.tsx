import { MEMBER_TIERS } from '@mu/domain';
import { formatVnd, type IBannerSlide } from '@mu/ui';
import type { ProductCardView } from '@/features/catalog/data';
import type { SaleEvent } from '@/features/sales/data';
import type { Locale } from '@/i18n/config';
import { textsFor } from '@/i18n/texts';
import { FREESHIP_TIERS } from '@/lib/shipping-offers';
import { bannerPhotos } from '../data';

const FreeshipSteps = ({ locale }: { readonly locale: Locale }) => {
  const t = textsFor(locale, 'homeOffers');
  return (
    <ul className="flex w-full max-w-xs flex-col gap-2 text-sm">
      {FREESHIP_TIERS.map(({ code, minOrderVnd, maxShippingVnd }) => (
        <li key={code} className="flex justify-between gap-4 border-b border-ivory-line pb-2">
          <span className="text-muted">{t('fromOrder', { amount: formatVnd(minOrderVnd, locale) })}</span>
          <strong className="font-semibold text-brand">−{formatVnd(maxShippingVnd, locale)}</strong>
        </li>
      ))}
    </ul>
  );
};

const TierNames = ({ locale }: { readonly locale: Locale }) => {
  const t = textsFor(locale, 'tiers');
  return (
    <ol className="flex flex-wrap gap-2 text-sm">
      {MEMBER_TIERS.map(({ name }) => (
        <li key={name} className="rounded-full border border-ivory-line bg-paper px-3 py-1 font-medium text-navy-950">
          {t(name)}
        </li>
      ))}
    </ol>
  );
};

/** What the shop sells, then its offers, each with products somebody can buy now. */
export const bannerSlides = (
  locale: Locale,
  featured: readonly ProductCardView[],
  sale: SaleEvent | undefined,
): readonly IBannerSlide[] => {
  const tHome = textsFor(locale, 'home');
  const t = textsFor(locale, 'homeOffers');
  const mostFreeVnd = Math.max(...FREESHIP_TIERS.map(({ maxShippingVnd }) => maxShippingVnd));
  const salePhotos = bannerPhotos(sale?.products ?? []);

  return [
    {
      ...{ id: 'shop', tone: 'light', headingLevel: 'h1' },
      title: tHome('heroTitle'),
      description: tHome('heroLead'),
      primaryAction: { label: tHome('heroPrimary'), href: '/cua-hang', iconName: 'arrow' },
      secondaryAction: { label: tHome('heroSecondary'), href: '/uu-dai' },
      photos: bannerPhotos(featured),
    },
    ...(sale
      ? [
          {
            ...{ id: 'sale', tone: 'sale' as const, kicker: t('flashSale'), kickerIconName: 'bolt' as const },
            title: sale.title,
            description: t('flashUpTo', { percent: sale.maximumPercent }),
            countdownEndsAt: sale.endsAt,
            countdownLabel: t('endsIn'),
            primaryAction: {
              ...{ label: t('shopNow'), iconName: 'arrow' as const },
              href: `/su-kien/${String(sale.id)}`,
            },
            photos: salePhotos.length > 0 ? salePhotos : bannerPhotos(featured),
          },
        ]
      : []),
    {
      ...{ id: 'vouchers', kicker: t('vouchersKicker'), kickerIconName: 'ticket' },
      title: t('vouchersTitle'),
      description: t('vouchersText'),
      primaryAction: { label: t('collect'), href: '/uu-dai#vouchers', iconName: 'arrow' },
      photos: bannerPhotos(featured, 3),
    },
    {
      ...{ id: 'freeship', kicker: t('freeshipKicker'), kickerIconName: 'truck' },
      title: t('freeshipTitle', { amount: formatVnd(mostFreeVnd, locale) }),
      extraContent: <FreeshipSteps locale={locale} />,
      primaryAction: { label: t('seeCodes'), href: '/uu-dai#vouchers', iconName: 'arrow' },
      photos: bannerPhotos(featured, 6),
    },
    {
      ...{ id: 'membership', kicker: t('memberKicker'), kickerIconName: 'crown' },
      title: t('memberTitle'),
      description: t('memberText'),
      extraContent: <TierNames locale={locale} />,
      primaryAction: { label: t('memberCta'), href: '/services/loyalty', iconName: 'arrow' },
      photos: bannerPhotos(featured, 9),
    },
  ];
};
