'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { Link } from '@/i18n/navigation';
import { useShopFormat } from '@/lib/use-shop-format';
import type { Voucher } from '../utils/promotions';

/** One small line icon for each condition, so that the list can be scanned without reading every label. */
const TERM_ICONS = {
  minimum: 'M4 7h16M4 12h10M4 17h6',
  only: 'M5 12l4 4 10-10',
  excluded: 'M6 6l12 12M18 6 6 18',
  cart: 'M3 4h2l2.2 11h10.6L20 8H6.2M9 20h.01M17 20h.01',
  partner: 'M16 11a4 4 0 1 0-8 0M3 21a9 9 0 0 1 18 0',
  tier: 'M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.5 6.7 19.4l1.2-6L3.4 9.3l6-.7z',
  validity: 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z',
  uses: 'M4 6h16v4a2 2 0 0 0 0 4v4H4v-4a2 2 0 0 0 0-4z',
  claim: 'M6 3h12v18l-6-4-6 4z',
  combine: 'M8 8h12v12H8zM4 16V4h12',
  sale: 'M20 12l-8 8-9-9V3h8zM7.5 7.5h.01',
  price:
    'M12 3v18M16.5 7.5C16 6 14.4 5 12 5c-2.8 0-4.5 1.3-4.5 3.2 0 4.3 9 2.3 9 6.6 0 2-1.8 3.2-4.5 3.2-2.5 0-4.2-1.1-4.7-2.8',
} as const;

export type TermKey = keyof typeof TERM_ICONS;
type Terms = Pick<
  Voucher,
  | 'benefitType'
  | 'cartType'
  | 'description'
  | 'discountPercent'
  | 'excludedProducts'
  | 'expiresAt'
  | 'fixedAmountVnd'
  | 'isClaimRequired'
  | 'isPersonal'
  | 'maxDiscountVnd'
  | 'maxShippingVnd'
  | 'minOrderVnd'
  | 'minTier'
  | 'onlyProducts'
  | 'source'
  | 'startsAt'
  | 'usesLeft'
>;

interface ITermRow {
  readonly key: TermKey;
  readonly label: string;
  readonly body: ReactNode;
}

const ProductNames = ({ products }: { readonly products: NonNullable<Voucher['onlyProducts']> }) => {
  const t = useTranslations('voucherTerms');
  return (
    <ul className="terms-products">
      {products.items.map(({ id, name }) => (
        <li key={id}>
          <Link href={`/shop/product/${String(id)}`}>{name}</Link>
        </li>
      ))}
      {products.more > 0 && <li className="is-more">{t('moreProducts', { count: products.more })}</li>}
    </ul>
  );
};

/** Every condition the checkout checks, in the order a customer looks at them. */
const useTermRows = (terms: Terms): readonly ITermRow[] => {
  const t = useTranslations('voucherTerms');
  const tTiers = useTranslations('tiers');
  const { money, locale } = useShopFormat();
  const { onlyProducts, excludedProducts, cartType, minTier, usesLeft, minOrderVnd } = terms;
  const time = (at: string): string =>
    new Date(at).toLocaleString(locale === 'en' ? 'en-GB' : 'vi-VN', {
      ...{ hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' },
      timeZone: 'Asia/Ho_Chi_Minh',
    });

  const rows: readonly (ITermRow | null)[] = [
    {
      ...{ key: 'minimum', label: t('minimumLabel') },
      body: minOrderVnd > 0 ? t('minimum', { amount: money(minOrderVnd) }) : t('noMinimum'),
    },
    onlyProducts && {
      ...{ key: 'only', label: t('onlyLabel') },
      body:
        onlyProducts.items.length > 0
          ? [t('only'), <ProductNames key="names" products={onlyProducts} />]
          : t('onlySelected'),
    },
    excludedProducts && excludedProducts.items.length > 0
      ? {
          ...{ key: 'excluded', label: t('excludedLabel') },
          body: [t('excluded'), <ProductNames key="names" products={excludedProducts} />],
        }
      : null,
    cartType === 'any'
      ? null
      : { key: 'cart', label: t('cartLabel'), body: t(cartType === 'single' ? 'cartSingle' : 'cartBasket') },
    { key: 'partner', label: t('productsLabel'), body: t('partner') },
    minTier && { key: 'tier', label: t('tierLabel'), body: t('tier', { tier: tTiers(minTier) }) },
    {
      ...{ key: 'validity', label: t('validityLabel') },
      body: t('validity', { from: time(terms.startsAt), to: time(terms.expiresAt) }),
    },
    terms.isPersonal
      ? { key: 'uses', label: t('usesLabel'), body: t('personal') }
      : usesLeft === null
        ? null
        : { key: 'uses', label: t('usesLabel'), body: t('usesLeft', { count: usesLeft }) },
    terms.isClaimRequired ? { key: 'claim', label: t('claimLabel'), body: t('claim') } : null,
    {
      ...{ key: 'combine', label: t('combineLabel') },
      body: t(terms.benefitType === 'freeship' ? 'combineFreeship' : 'combineDiscount'),
    },
    // The codes of a campaign have approved limits of their own.
    terms.benefitType === 'freeship' || terms.source === 'agent'
      ? null
      : { key: 'sale', label: t('saleLabel'), body: t('sale') },
  ];
  return rows.filter((row) => row !== null);
};

const useBenefitText = ({
  benefitType,
  maxShippingVnd,
  fixedAmountVnd,
  maxDiscountVnd,
  discountPercent: percent,
}: Terms): string => {
  const t = useTranslations('voucherTerms');
  const { money } = useShopFormat();
  if (benefitType === 'freeship') return t('freeship', { amount: money(maxShippingVnd ?? 0) });
  if (fixedAmountVnd > 0) return t('fixed', { amount: money(fixedAmountVnd) });
  return maxDiscountVnd ? t('percentCapped', { percent, amount: money(maxDiscountVnd) }) : t('percent', { percent });
};

export interface IVoucherTermsListProps {
  readonly terms: Terms;
  /** Why the code does not fit this bag. */
  readonly reason?: string | null;
  /** The condition the bag does not meet: it stands first. */
  readonly failing?: TermKey | null;
}

/** What a voucher gives, then each condition as a short line with its icon. */
export const VoucherTermsList = ({ terms, reason = null, failing = null }: IVoucherTermsListProps) => {
  const t = useTranslations('voucherTerms');
  const benefit = useBenefitText(terms);
  const conditions = useTermRows(terms);
  const all: readonly ITermRow[] =
    failing === 'price' ? [{ key: 'price', label: t('priceLabel'), body: t('price') }, ...conditions] : conditions;
  const failed = all.find(({ key }) => key === failing);
  const rows = failed ? [failed, ...all.filter((row) => row !== failed)] : all;

  return (
    <div className="voucher-terms-list">
      <p className={`terms-benefit is-${terms.benefitType}`}>
        <small>{t('benefitLabel')}</small>
        <strong>{benefit}</strong>
      </p>
      {reason && !failed && (
        <p className="terms-reason" role="note">
          <strong>{t('whyNot')}</strong>
          <span>{reason}</span>
        </p>
      )}
      {terms.description && <p className="terms-description">{terms.description}</p>}
      <dl>
        {rows.map(({ key, label, body }) => {
          const isFailing = key === failed?.key && Boolean(reason);
          return (
            <div key={key} className={isFailing ? 'is-failing' : undefined}>
              <dt>
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d={TERM_ICONS[key]} />
                </svg>
                {label}
                {isFailing && <em>{t('failing')}</em>}
              </dt>
              <dd>
                {body}
                {isFailing && <span className="terms-failing-reason">{reason}</span>}
              </dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
};
