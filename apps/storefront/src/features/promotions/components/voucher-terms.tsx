'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { Link } from '@/i18n/navigation';
import { useShopFormat } from '@/lib/use-shop-format';
import type { Voucher } from '../promotions';

const ProductNames = ({ products }: { readonly products: NonNullable<Voucher['onlyProducts']> }) => {
  const t = useTranslations('voucherTerms');
  return (
    <ul className="mt-1 list-disc pl-5">
      {products.items.map(({ id, name }) => (
        <li key={id}>
          <Link href={`/shop/product/${String(id)}`} className="wrap-anywhere text-brand hover:underline">
            {name}
          </Link>
        </li>
      ))}
      {products.more > 0 ? <li>{t('moreProducts', { count: products.more })}</li> : null}
    </ul>
  );
};

/** Every condition of a code that the checkout checks, in the order a customer looks at them. */
export const VoucherTerms = ({ voucher }: { readonly voucher: Voucher }) => {
  const t = useTranslations('voucherTerms');
  const tTiers = useTranslations('tiers');
  const { money, time } = useShopFormat();
  const { benefitType, discountPercent, fixedAmountVnd, maxDiscountVnd, maxShippingVnd, minOrderVnd } = voucher;
  const { onlyProducts, excludedProducts, cartType, minTier, usesLeft, isPersonal, startsAt, expiresAt } = voucher;
  const isShipping = benefitType === 'freeship';

  const benefit = (): string => {
    if (isShipping) return t('freeship', { amount: money(maxShippingVnd ?? 0) });
    if (fixedAmountVnd > 0) return t('fixed', { amount: money(fixedAmountVnd) });
    if (maxDiscountVnd === null) return t('percent', { percent: discountPercent });
    return t('percentCapped', { percent: discountPercent, amount: money(maxDiscountVnd) });
  };

  const rows: readonly (readonly [label: string, body: ReactNode] | null)[] = [
    [t('benefitLabel'), benefit()],
    [t('minimumLabel'), minOrderVnd > 0 ? t('minimum', { amount: money(minOrderVnd) }) : t('noMinimum')],
    onlyProducts && [
      t('onlyLabel'),
      onlyProducts.items.length > 0 ? (
        <>
          {t('only')}
          <ProductNames products={onlyProducts} />
        </>
      ) : (
        t('onlySelected')
      ),
    ],
    excludedProducts && [
      t('excludedLabel'),
      <>
        {t('excluded')}
        <ProductNames products={excludedProducts} />
      </>,
    ],
    cartType === 'any' ? null : [t('cartLabel'), t(cartType === 'single' ? 'cartSingle' : 'cartBasket')],
    [t('productsLabel'), t('partner')],
    minTier && [t('tierLabel'), t('tier', { tier: tTiers(minTier) })],
    [t('validityLabel'), t('validity', { from: time(startsAt), to: time(expiresAt) })],
    isPersonal
      ? [t('usesLabel'), t('personal')]
      : usesLeft === null
        ? null
        : [t('usesLabel'), t('usesLeft', { count: usesLeft })],
    voucher.isClaimRequired ? [t('claimLabel'), t('claim')] : null,
    [t('combineLabel'), t(isShipping ? 'combineFreeship' : 'combineDiscount')],
    isShipping ? null : [t('saleLabel'), t('sale')],
  ];

  return (
    <div className="space-y-4 text-sm leading-6">
      {voucher.description === null ? null : <p className="text-ink">{voucher.description}</p>}
      <dl className="divide-y divide-ivory-line">
        {rows.map((row) =>
          row ? (
            <div key={row[0]} className="py-2.5 first:pt-0 sm:grid sm:grid-cols-[10rem_1fr] sm:gap-4">
              <dt className="text-muted">{row[0]}</dt>
              <dd className="min-w-0 font-medium wrap-anywhere text-ink">{row[1]}</dd>
            </div>
          ) : null,
        )}
      </dl>
    </div>
  );
};
