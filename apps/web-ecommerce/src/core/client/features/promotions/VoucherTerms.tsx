'use client';

import { useLocale, useTranslations } from 'next-intl';
import Link from '@/i18n/navigation';
import Modal from '@/components/Modal/Modal';
import { formatVND } from '@/shared/server/utils/utils';
import type { VoucherTerms, VoucherTermsProduct } from '@/shared/voucher-terms';

// The line of the terms the cart fails (VoucherService.reasonTerm): highlighted with the reason next to it.
export type FailingTerm = 'minimum' | 'cart' | 'scope' | 'partner' | 'tier' | 'validity' | 'uses' | 'sale' | 'price';

// One small line icon per condition, so the list can be scanned without reading every label.
const TERM_ICONS: Record<string, string> = {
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
};

// The details of one voucher ("Chi tiết"): the benefit as a headline, then each condition the checkout enforces as a
// short line with its icon, in the order a customer checks them. When the code does not apply to this cart, the
// condition it fails is marked "Chưa đạt" with the reason beside it, and moved to the top.
export function VoucherTermsList({
  terms,
  reason,
  failing,
}: {
  terms: VoucherTerms;
  reason?: string | null;
  failing?: FailingTerm | string | null;
}) {
  const t = useTranslations('voucherTerms'),
    tiers = useTranslations('tiers'),
    locale = useLocale();
  const money = (value: number) => formatVND(value, locale);
  const when = (value: string) =>
    new Date(value).toLocaleString(locale === 'en' ? 'en-GB' : 'vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  const freeship = terms.benefitType === 'freeship';
  const benefit = freeship
    ? t('freeship', { amount: money(terms.maxShippingVnd ?? 0) })
    : terms.fixedAmountVnd
      ? t('fixed', { amount: money(terms.fixedAmountVnd) })
      : terms.maxDiscountVnd
        ? t('percentCapped', { percent: terms.discountPercent, amount: money(terms.maxDiscountVnd) })
        : t('percent', { percent: terms.discountPercent });
  const productList = (items: VoucherTermsProduct[], more: number) => (
    <ul className="terms-products">
      {items.map((item) => (
        <li key={item.id}>
          <Link href={`/shop/product/${item.id}`}>{item.name}</Link>
        </li>
      ))}
      {more > 0 && <li className="is-more">{t('moreProducts', { count: more })}</li>}
    </ul>
  );
  const rows: { key: string; label: string; body: React.ReactNode }[] = [
    {
      key: 'minimum',
      label: t('minimumLabel'),
      body: terms.minOrderVnd > 0 ? t('minimum', { amount: money(terms.minOrderVnd) }) : t('noMinimum'),
    },
  ];
  if (terms.onlyProducts)
    rows.push({
      key: 'only',
      label: t('onlyLabel'),
      body: terms.onlyProducts.length ? (
        <>
          {t('only')}
          {productList(terms.onlyProducts, terms.moreOnly)}
        </>
      ) : (
        t('onlySelected')
      ),
    });
  if (terms.excludedProducts?.length)
    rows.push({
      key: 'excluded',
      label: t('excludedLabel'),
      body: (
        <>
          {t('excluded')}
          {productList(terms.excludedProducts, terms.moreExcluded)}
        </>
      ),
    });
  if (terms.cartType !== 'any')
    rows.push({
      key: 'cart',
      label: t('cartLabel'),
      body: t(terms.cartType === 'single' ? 'cartSingle' : 'cartBasket'),
    });
  rows.push({ key: 'partner', label: t('productsLabel'), body: t('partner') });
  if (terms.minTier) rows.push({ key: 'tier', label: t('tierLabel'), body: t('tier', { tier: tiers(terms.minTier) }) });
  rows.push({
    key: 'validity',
    label: t('validityLabel'),
    body: t('validity', { from: when(terms.startsAt), to: when(terms.expiresAt) }),
  });
  if (terms.personal) rows.push({ key: 'uses', label: t('usesLabel'), body: t('personal') });
  else if (terms.usesLeft !== null)
    rows.push({ key: 'uses', label: t('usesLabel'), body: t('usesLeft', { count: terms.usesLeft }) });
  if (terms.requiresClaim) rows.push({ key: 'claim', label: t('claimLabel'), body: t('claim') });
  rows.push({ key: 'combine', label: t('combineLabel'), body: t(freeship ? 'combineFreeship' : 'combineDiscount') });
  if (terms.profitChecked || failing === 'sale') rows.push({ key: 'sale', label: t('saleLabel'), body: t('sale') });
  if (failing === 'price') rows.unshift({ key: 'price', label: t('priceLabel'), body: t('price') });
  // "scope" is the product list the code limits itself to (or excludes); otherwise the shop-products rule.
  const failingKey =
    failing === 'scope'
      ? terms.onlyProducts
        ? 'only'
        : terms.excludedProducts?.length
          ? 'excluded'
          : 'partner'
      : failing;
  const failed = rows.findIndex((row) => row.key === failingKey);
  if (failed > 0) rows.unshift(...rows.splice(failed, 1));

  return (
    <div className="voucher-terms-list">
      <p className={`terms-benefit is-${freeship ? 'freeship' : 'discount'}`}>
        <small>{t('benefitLabel')}</small>
        <strong>{benefit}</strong>
      </p>
      {reason && failed < 0 && (
        <p className="terms-reason" role="note">
          <strong>{t('whyNot')}</strong>
          <span>{reason}</span>
        </p>
      )}
      {terms.description && <p className="terms-description">{terms.description}</p>}
      <dl>
        {rows.map((row) => {
          const isFailing = row.key === failingKey && !!reason;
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
                  <path d={TERM_ICONS[row.key] ?? TERM_ICONS.minimum} />
                </svg>
                {row.label}
                {isFailing && <em>{t('failing')}</em>}
              </dt>
              <dd>
                {row.body}
                {isFailing && <span className="terms-failing-reason">{reason}</span>}
              </dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}

export function VoucherTermsModal({
  open,
  title,
  code,
  terms,
  reason,
  failing,
  onClose,
}: {
  open: boolean;
  title: string;
  code: string | null;
  terms: VoucherTerms | null;
  reason?: string | null;
  failing?: string | null;
  onClose: () => void;
}) {
  const t = useTranslations('voucherTerms');
  return (
    <Modal open={open && !!terms} variant="sheet" title={t('title', { name: title })} onClose={onClose}>
      {code && <p className="terms-code">{t('code', { code })}</p>}
      {terms && <VoucherTermsList terms={terms} reason={reason} failing={failing} />}
    </Modal>
  );
}
