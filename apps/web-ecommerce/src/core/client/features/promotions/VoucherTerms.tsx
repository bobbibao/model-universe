'use client';

import { useLocale, useTranslations } from 'next-intl';
import Link from '@/i18n/navigation';
import Modal from '@/components/Modal/Modal';
import { formatVND } from '@/shared/server/utils/utils';
import type { VoucherTerms, VoucherTermsProduct } from '@/shared/voucher-terms';

// The details of one voucher ("Chi tiết"): why it does not apply to this cart (when it does not), the campaign text, then
// every condition the checkout enforces, in the order a customer checks them.
export function VoucherTermsList({ terms, reason }: { terms: VoucherTerms; reason?: string | null }) {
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
    { key: 'benefit', label: t('benefitLabel'), body: benefit },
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
  if (terms.profitChecked) rows.push({ key: 'sale', label: t('saleLabel'), body: t('sale') });

  return (
    <div className="voucher-terms-list">
      {reason && (
        <p className="terms-reason" role="note">
          <strong>{t('whyNot')}</strong>
          <span>{reason}</span>
        </p>
      )}
      {terms.description && <p className="terms-description">{terms.description}</p>}
      <dl>
        {rows.map((row) => (
          <div key={row.key}>
            <dt>{row.label}</dt>
            <dd>{row.body}</dd>
          </div>
        ))}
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
  onClose,
}: {
  open: boolean;
  title: string;
  code: string | null;
  terms: VoucherTerms | null;
  reason?: string | null;
  onClose: () => void;
}) {
  const t = useTranslations('voucherTerms');
  return (
    <Modal open={open && !!terms} variant="sheet" title={t('title', { name: title })} onClose={onClose}>
      {code && <p className="terms-code">{t('code', { code })}</p>}
      {terms && <VoucherTermsList terms={terms} reason={reason} />}
    </Modal>
  );
}
