'use client';

import { earnedPoints } from '@mu/domain';
import { Icon, type IconName, useCountdown } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { FREESHIP_TIERS } from '@/lib/shipping-offers';
import { useShopFormat } from '@/lib/use-shop-format';
import type { ProductCardView } from '../data';

interface IOffer {
  readonly iconName: IconName;
  readonly title: string;
  readonly text: string;
}

const SaleClock = ({ endsAt }: { readonly endsAt: string }) => {
  const t = useTranslations('product');
  const countdown = useCountdown(endsAt);
  if (!countdown) return null;
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-control bg-navy-950 px-4 py-2.5 text-sm text-white">
      <Icon name="bolt" size={16} className="text-gold" />
      {t('saleEndsIn')}
      <strong className="font-semibold tabular-nums">
        {countdown.days > 0 ? t('daysAndClock', { days: countdown.days, clock: countdown.clock }) : countdown.clock}
      </strong>
    </p>
  );
};

/** What somebody who buys one of this product at the shop gets beside it. */
export const ProductOffers = ({ product }: { readonly product: ProductCardView }) => {
  const t = useTranslations('product');
  const { money } = useShopFormat();
  const { salePriceVnd: paidVnd, listPriceVnd, discountEndsAt } = product;
  const reached = FREESHIP_TIERS.findLast(({ minOrderVnd }) => paidVnd >= minOrderVnd);
  const [firstTier] = FREESHIP_TIERS;
  const points = earnedPoints(paidVnd);

  const offers: IOffer[] = [];
  if (reached)
    offers.push({
      iconName: 'truck',
      title: t('freeshipTitle', { amount: money(reached.maxShippingVnd) }),
      text: t('freeshipText', { code: reached.code, amount: money(reached.minOrderVnd) }),
    });
  else if (firstTier)
    offers.push({
      iconName: 'truck',
      title: t('freeshipLater'),
      text: t('freeshipLaterText', { amount: money(firstTier.minOrderVnd) }),
    });
  if (points > 0) offers.push({ iconName: 'coin', title: t('pointsTitle', { points }), text: t('pointsText') });

  return (
    <>
      {paidVnd < listPriceVnd && discountEndsAt !== null ? <SaleClock endsAt={discountEndsAt} /> : null}
      {product.partnerId === null ? (
        <ul aria-label={t('offers')} className="flex flex-col gap-2.5 text-sm">
          {offers.map(({ iconName, title, text }) => (
            <li key={iconName} className="flex gap-3">
              <Icon name={iconName} size={18} className="mt-0.5 shrink-0 text-brand" />
              <p className="text-muted">
                <strong className="block font-semibold text-ink">{title}</strong>
                {text}
              </p>
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
};
