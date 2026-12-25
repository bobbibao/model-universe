'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { useShopFormat } from '@/lib/use-shop-format';
import { type DeliveryMethod, isMemberCode, tierOfBenefit } from '../utils/checkout';
import type { PricedBag } from '../hooks/use-priced-bag';
import { SummaryGroup, SummaryRow } from './summary-group';

const HUNDRED = 100;

/** What the vouchers take off this order, of the goods and of the fee. */
export const savedOf = ({ quote, shippingFeeVnd }: PricedBag) => {
  const vnd = (quote?.discountVnd ?? 0) + (quote?.shippingDiscountVnd ?? 0);
  return { vnd, percent: Math.round((vnd * HUNDRED) / Math.max(1, (quote?.subtotalVnd ?? 0) + shippingFeeVnd)) };
};

export interface ICartTotalsProps {
  readonly bag: PricedBag;
  readonly method: DeliveryMethod;
  readonly totalVnd: number;
  /** `null` for a guest, who chooses later how to pay. */
  readonly upfrontVnd: number | null;
  readonly action: ReactNode;
}

const GoodsRows = ({ bag: { quote } }: Pick<ICartTotalsProps, 'bag'>) => {
  const t = useTranslations('checkout');
  const tTiers = useTranslations('tiers');
  const { money } = useShopFormat();
  if (!quote) return null;
  const { couponCode, discountVnd, rank, rankDiscountVnd, subtotalVnd, voucherDiscountVnd } = quote;
  const codeLabel = isMemberCode(couponCode)
    ? t('benefits.member')
    : `${t('benefits.voucher')} ${couponCode ?? ''}`.trim();
  return (
    <>
      <SummaryGroup label={t('goods')} value={money(subtotalVnd - discountVnd)}>
        {discountVnd > 0 && (
          <>
            <SummaryRow label={t('originalPrice')} value={money(subtotalVnd)} />
            {voucherDiscountVnd > 0 && (
              <SummaryRow label={codeLabel} value={`-${money(voucherDiscountVnd)}`} isSaving />
            )}
            {rankDiscountVnd > 0 && rank && (
              <SummaryRow
                label={t('benefits.rank', { tier: tTiers(tierOfBenefit(rank.code)) })}
                value={`-${money(rankDiscountVnd)}`}
                isSaving
              />
            )}
          </>
        )}
      </SummaryGroup>
      {quote.lines.some(({ product }) => product !== null && product.partnerId !== null) && (
        <p className="cart-summary-note">{t('shopBenefitsOnly', { amount: money(quote.benefitSubtotalVnd) })}</p>
      )}
    </>
  );
};

const ShippingRows = ({ bag, method }: Pick<ICartTotalsProps, 'bag' | 'method'>) => {
  const t = useTranslations('checkout');
  const tFulfillment = useTranslations('fulfillment');
  const { money } = useShopFormat();
  const { quote, offer, isFeeAsked } = bag;
  const discountVnd = quote?.shippingDiscountVnd ?? 0;
  const value = (): string => {
    if (method === 'DIRECT_MEETING') return tFulfillment('meetingFree');
    if (offer) return money(offer.feeVnd - discountVnd);
    return tFulfillment(isFeeAsked ? 'feeQuoting' : 'feeNeedsAddress');
  };
  return (
    <SummaryGroup label={t('shippingFee')} value={value()}>
      {discountVnd > 0 && offer && (
        <>
          <SummaryRow label={t('shippingLine')} value={money(offer.feeVnd)} />
          <SummaryRow label={t('benefits.freeship')} value={`-${money(discountVnd)}`} isSaving />
        </>
      )}
    </SummaryGroup>
  );
};

/** What the order costs, line by line as the server answered it, and what of it is paid now. */
export const CartTotals = ({ bag, method, totalVnd, upfrontVnd, action }: ICartTotalsProps) => {
  const t = useTranslations('checkout');
  const { money } = useShopFormat();
  const saved = savedOf(bag);
  const points = bag.quote?.earnedPoints ?? 0;
  const balanceVnd = totalVnd - (upfrontVnd ?? 0);

  return (
    <div className="cart-totals">
      <h2 className="cart-totals-title">{t('summaryTitle')}</h2>
      <div className="cart-summary-lines">
        <GoodsRows bag={bag} />
        <ShippingRows bag={bag} method={method} />
      </div>
      <div className="cart-summary-total">
        <span>{t('total')}</span>
        <strong>{money(totalVnd)}</strong>
        {(saved.vnd > 0 || points > 0) && (
          <small>
            {saved.vnd > 0 && <b>{t('savedPercent', { amount: money(saved.vnd), percent: saved.percent })}</b>}
            {saved.vnd > 0 && points > 0 && ' · '}
            {points > 0 && t('pointsLine', { points })}
          </small>
        )}
      </div>
      {upfrontVnd !== null && (
        <dl className="cart-pay-split">
          <div>
            <dt>{t('payment.transferNow')}</dt>
            <dd>{money(upfrontVnd)}</dd>
          </div>
          <div>
            <dt>{t(method === 'COURIER_COD' ? 'payment.codLater' : 'payment.payAtShop')}</dt>
            <dd>{balanceVnd > 0 ? money(balanceVnd) : t('payment.nothingLater')}</dd>
          </div>
        </dl>
      )}
      {action}
      <p className="cart-checkout-note" role="status">
        {t(bag.isAsking ? 'quotePending' : 'reviewNote')}
      </p>
    </div>
  );
};
