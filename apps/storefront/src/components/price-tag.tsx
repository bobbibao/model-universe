'use client';

import { formatVnd } from '@mu/ui';
import { memberPriceVnd } from '@mu/domain';
import { useLocale, useTranslations } from 'next-intl';

const MEMBER_PERCENT = 10;

/** `1.880.000 ₫` in two parts, because the currency is set smaller. */
const inParts = (priceVnd: number, locale: string): { readonly amount: string; readonly currency: string } => {
  const text = formatVnd(priceVnd, locale === 'en' ? 'en' : 'vi');
  const match = /^(.*?)\s*(₫|VND|đ)$/u.exec(text);
  return match ? { amount: match[1] ?? text, currency: '₫' } : { amount: text, currency: '' };
};

/** 1234 is `1,2k`, as marketplaces print what was sold. */
export const compactCount = (value: number, locale: string): string =>
  value < 1000
    ? String(value)
    : `${(Math.floor(value / 100) / 10).toLocaleString(locale === 'en' ? 'en-GB' : 'vi-VN')}k`;

export interface IPriceTagProps {
  readonly listPriceVnd: number;
  readonly salePriceVnd: number;
  readonly discountPercent: number;
  /** Goods of the shop itself: every member pays 10% less with the free member code. */
  readonly hasMemberPrice?: boolean;
  readonly hasDiscountBadge?: boolean;
  readonly size?: 'card' | 'detail';
  readonly className?: string;
}

/** What the customer pays first and largest, as a member or in a sale, then the price without it. */
export const PriceTag = ({
  listPriceVnd,
  salePriceVnd,
  discountPercent,
  hasMemberPrice = false,
  hasDiscountBadge = true,
  size = 'card',
  className = '',
}: IPriceTagProps) => {
  const t = useTranslations('priceTag');
  const locale = useLocale();
  const isSale = discountPercent > 0 && salePriceVnd < listPriceVnd;
  const isMember = hasMemberPrice && !isSale;
  const isDeal = isSale || isMember;
  const paidVnd = isSale ? salePriceVnd : isMember ? memberPriceVnd(listPriceVnd) : listPriceVnd;
  const paid = inParts(paidVnd, locale);
  const money = (amountVnd: number): string => formatVnd(amountVnd, locale === 'en' ? 'en' : 'vi');

  return (
    <span
      className={`price-tag is-${size}${isSale ? ' is-sale' : ''}${isMember ? ' is-member' : ''}${isDeal ? ' is-deal' : ''} ${className}`}
      title={isMember ? t('memberHint') : undefined}
    >
      {isDeal ? <span className="price-tag-label">{t(isMember ? 'member' : 'sale')}</span> : null}
      <span className="price-tag-row">
        <span className="price-tag-now">
          {paid.amount}
          <small>{paid.currency}</small>
        </span>
        {isDeal && (isMember || hasDiscountBadge) ? (
          <span className="price-tag-off">-{isSale ? Math.round(discountPercent) : MEMBER_PERCENT}%</span>
        ) : null}
      </span>
      {isDeal ? (
        <span className="price-tag-list">
          <small>{t('list')}</small>
          <s className="price-tag-was">{money(listPriceVnd)}</s>
          {size === 'detail' ? (
            <span className="price-tag-save">
              {t('save')} {money(listPriceVnd - paidVnd)}
            </span>
          ) : null}
        </span>
      ) : null}
    </span>
  );
};
