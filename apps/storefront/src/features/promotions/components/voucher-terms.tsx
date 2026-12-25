'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { Modal } from '@/components/modal';
import { Link } from '@/i18n/navigation';
import { useShopFormat } from '@/lib/use-shop-format';
import type { Voucher } from '../promotions';

/** The condition of the code that a bag does not meet. */
export type FailingTerm = 'minimum' | 'cart' | 'scope' | 'partner' | 'tier' | 'validity' | 'uses' | 'sale' | 'price';

/** What the terms of a code are made of; a code saved by a member has them too. */
export type VoucherConditions = Omit<Voucher, 'id' | 'code' | 'title'>;

const ICONS = {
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

interface ITerm {
  readonly key: keyof typeof ICONS;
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
      {products.more > 0 ? <li className="is-more">{t('moreProducts', { count: products.more })}</li> : null}
    </ul>
  );
};

const useBenefit = (): ((terms: VoucherConditions) => string) => {
  const t = useTranslations('voucherTerms');
  const { money } = useShopFormat();
  return ({ benefitType, maxShippingVnd, fixedAmountVnd, maxDiscountVnd, discountPercent }) => {
    if (benefitType === 'freeship') return t('freeship', { amount: money(maxShippingVnd ?? 0) });
    if (fixedAmountVnd > 0) return t('fixed', { amount: money(fixedAmountVnd) });
    if (maxDiscountVnd === null) return t('percent', { percent: discountPercent });
    return t('percentCapped', { percent: discountPercent, amount: money(maxDiscountVnd) });
  };
};

/** Every condition that the checkout checks, in the order a customer looks at them. */
const useTerms = (terms: VoucherConditions, failing: FailingTerm | undefined): readonly ITerm[] => {
  const t = useTranslations('voucherTerms');
  const tTiers = useTranslations('tiers');
  const { money, time } = useShopFormat();
  const { minOrderVnd, onlyProducts, excludedProducts, cartType, minTier, usesLeft, isPersonal } = terms;
  const isShipping = terms.benefitType === 'freeship';
  // Codes of a campaign follow rules of their own.
  const isProfitChecked = !isShipping && terms.source !== 'agent';
  const rows: readonly (ITerm | false | null)[] = [
    failing === 'price' && { key: 'price', label: t('priceLabel'), body: t('price') },
    {
      key: 'minimum',
      label: t('minimumLabel'),
      body: minOrderVnd > 0 ? t('minimum', { amount: money(minOrderVnd) }) : t('noMinimum'),
    },
    onlyProducts && {
      key: 'only',
      label: t('onlyLabel'),
      body:
        onlyProducts.items.length > 0 ? (
          <>
            {t('only')}
            <ProductNames products={onlyProducts} />
          </>
        ) : (
          t('onlySelected')
        ),
    },
    excludedProducts !== null &&
      excludedProducts.items.length > 0 && {
        key: 'excluded',
        label: t('excludedLabel'),
        body: (
          <>
            {t('excluded')}
            <ProductNames products={excludedProducts} />
          </>
        ),
      },
    cartType !== 'any' && {
      key: 'cart',
      label: t('cartLabel'),
      body: t(cartType === 'single' ? 'cartSingle' : 'cartBasket'),
    },
    { key: 'partner', label: t('productsLabel'), body: t('partner') },
    minTier && { key: 'tier', label: t('tierLabel'), body: t('tier', { tier: tTiers(minTier) }) },
    {
      key: 'validity',
      label: t('validityLabel'),
      body: t('validity', { from: time(terms.startsAt), to: time(terms.expiresAt) }),
    },
    (isPersonal || usesLeft !== null) && {
      key: 'uses',
      label: t('usesLabel'),
      body: isPersonal ? t('personal') : t('usesLeft', { count: usesLeft ?? 0 }),
    },
    terms.isClaimRequired && { key: 'claim', label: t('claimLabel'), body: t('claim') },
    { key: 'combine', label: t('combineLabel'), body: t(isShipping ? 'combineFreeship' : 'combineDiscount') },
    (isProfitChecked || failing === 'sale') && { key: 'sale', label: t('saleLabel'), body: t('sale') },
  ];
  return rows.filter((row) => row !== null && row !== false);
};

/** The products a code is for, or not for; otherwise the rule that it is for goods of the shop. */
const failingKeyOf = (
  failing: FailingTerm | undefined,
  { onlyProducts, excludedProducts }: VoucherConditions,
): ITerm['key'] | undefined => {
  if (failing !== 'scope') return failing;
  if (onlyProducts) return 'only';
  return excludedProducts && excludedProducts.items.length > 0 ? 'excluded' : 'partner';
};

export interface IVoucherTermsProps {
  readonly terms: VoucherConditions;
  /** Why the code does not work for this bag, and which condition is not met. */
  readonly reason?: string | undefined;
  readonly failing?: FailingTerm | undefined;
}

/** What a code gives, then its conditions; the one a bag does not meet comes first. */
export const VoucherTerms = ({ terms, reason, failing }: IVoucherTermsProps) => {
  const t = useTranslations('voucherTerms');
  const benefitOf = useBenefit();
  const rows = useTerms(terms, failing);
  const failingKey = failingKeyOf(failing, terms);
  const failed = rows.find(({ key }) => key === failingKey);
  const ordered = failed ? [failed, ...rows.filter((row) => row !== failed)] : rows;

  return (
    <div className="voucher-terms-list">
      <p className={`terms-benefit is-${terms.benefitType === 'freeship' ? 'freeship' : 'discount'}`}>
        <small>{t('benefitLabel')}</small>
        <strong>{benefitOf(terms)}</strong>
      </p>
      {reason && !failed ? (
        <p className="terms-reason" role="note">
          <strong>{t('whyNot')}</strong>
          <span>{reason}</span>
        </p>
      ) : null}
      {terms.description ? <p className="terms-description">{terms.description}</p> : null}
      <dl>
        {ordered.map((row) => {
          const isFailing = row === failed && Boolean(reason);
          return (
            <div key={row.key} className={isFailing ? 'is-failing' : undefined}>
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
                  <path d={ICONS[row.key]} />
                </svg>
                {row.label}
                {isFailing ? <em>{t('failing')}</em> : null}
              </dt>
              <dd>
                {row.body}
                {isFailing ? <span className="terms-failing-reason">{reason}</span> : null}
              </dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
};

export interface IVoucherTermsModalProps extends IVoucherTermsProps {
  readonly isOpen: boolean;
  readonly title: string;
  readonly code: string | null;
  readonly onClose: () => void;
}

export const VoucherTermsModal = ({ isOpen, title, code, onClose, ...terms }: IVoucherTermsModalProps) => {
  const t = useTranslations('voucherTerms');
  return (
    <Modal isOpen={isOpen} variant="sheet" title={t('title', { name: title })} onClose={onClose}>
      {code === null ? null : <p className="terms-code">{t('code', { code })}</p>}
      <VoucherTerms {...terms} />
    </Modal>
  );
};
