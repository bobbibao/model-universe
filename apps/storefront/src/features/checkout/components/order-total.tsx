'use client';

import { useTranslations } from 'next-intl';
import { useShopFormat } from '@/lib/use-shop-format';
import { type PaymentPlan, shownTotalVnd } from '../checkout';
import type { PricedBag } from '../use-priced-bag';
import { AmountList, type IAmountRow } from './amount-list';

export interface IOrderTotalProps {
  readonly bag: PricedBag;
  readonly delivery: 'carrier' | 'pickup' | 'by-hand' | 'unknown';
  /** `undefined` for a guest, who chooses it later. */
  readonly plan?: PaymentPlan;
}

/** What the bag costs, line by line as the server answered it. */
export const OrderTotal = ({ bag, delivery, plan }: IOrderTotalProps) => {
  const t = useTranslations('checkout');
  const tTiers = useTranslations('tiers');
  const { locale, money } = useShopFormat();
  const { quote, offer, offerError, shippingFeeVnd, isAsking } = bag;
  if (!quote) return <p className="text-sm text-muted">{t('asking')}</p>;

  const goodsCount = quote.lines.reduce((sum, { status, quantity }) => sum + (status === 'OK' ? quantity : 0), 0);
  const tier = quote.rank?.code ?? '';
  const savings: readonly (IAmountRow & { readonly amountVnd: number })[] = [
    { key: 'coupon', label: t('coupon', { code: quote.couponCode ?? '' }), amountVnd: quote.voucherDiscountVnd },
    {
      key: 'rank',
      label: t('rank', { tier: tTiers.has(tier) ? tTiers(tier) : tier }),
      amountVnd: quote.rankDiscountVnd,
    },
    {
      key: 'freeship',
      label: t('freeship', { code: quote.freeshipCode ?? '' }),
      amountVnd: quote.shippingDiscountVnd,
    },
  ].map((row) => ({ ...row, value: `−${money(row.amountVnd)}`, tone: 'saving' }));
  const [coupon, rank, freeship] = savings;
  const shown = (row: (typeof savings)[number] | undefined): readonly IAmountRow[] =>
    row && row.amountVnd > 0 ? [row] : [];

  const shippingValue = {
    carrier: offer ? money(shippingFeeVnd) : t(offerError === undefined ? 'asking' : 'shippingUnknown'),
    pickup: t('free'),
    'by-hand': t('shippingByHand'),
    unknown: t('shippingUnknown'),
  }[delivery];

  const totalVnd = shownTotalVnd(quote, delivery === 'carrier' ? shippingFeeVnd : 0);
  const upfrontVnd = plan === 'full' ? totalVnd : quote.depositVnd;

  return (
    <div aria-busy={isAsking} className={isAsking ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
      <AmountList
        rows={[
          { key: 'goods', label: t('goods', { count: goodsCount }), value: money(quote.subtotalVnd) },
          ...shown(coupon),
          ...shown(rank),
          {
            key: 'shipping',
            label:
              delivery === 'carrier' && offer?.carrier
                ? t('shippingBy', { carrier: offer.carrier.carrierName })
                : t('shipping'),
            value: shippingValue,
          },
          ...shown(freeship),
          {
            key: 'total',
            label: t('total'),
            value: money(totalVnd),
            tone: 'total',
          },
          ...(plan === undefined ? [] : [{ key: 'upfront', label: t('payFirst'), value: money(upfrontVnd) }]),
        ]}
      />
      {quote.earnedPoints > 0 ? (
        <p className="mt-3 text-sm text-muted">{t('points', { points: quote.earnedPoints.toLocaleString(locale) })}</p>
      ) : null}
    </div>
  );
};
