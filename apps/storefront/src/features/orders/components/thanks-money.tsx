'use client';

import { useTranslations } from 'next-intl';
import { useShopFormat } from '@/lib/use-shop-format';
import type { Order } from '../utils/order';
import type { ShownPrices } from '../utils/order-prices';
import { useSavingNames } from '../hooks/use-saving-names';

interface IRowProps {
  readonly label: string;
  readonly value: string;
  readonly className?: string;
}

const Row = ({ label, value, className }: IRowProps) => (
  <div className={className}>
    <dt>{label}</dt>
    <dd>{value}</dd>
  </div>
);

const Saving = ({ saving }: { readonly saving: { readonly label: string; readonly amountVnd: number } | null }) => {
  const { money } = useShopFormat();
  return saving && <Row className="is-saving" label={saving.label} value={`-${money(saving.amountVnd)}`} />;
};

export interface IThanksMoneyProps {
  readonly order: Order;
  readonly prices: ShownPrices;
}

/** How the total comes about, what is paid and what is left for the delivery. */
export const ThanksMoney = ({ order, prices }: IThanksMoneyProps) => {
  const t = useTranslations('checkout.thanks');
  const tBenefits = useTranslations('checkout.orderBenefits');
  const { money } = useShopFormat();
  const { totalVnd, prepaidVnd, upfrontDueVnd, shippingFeeVnd, fulfillmentMethod } = order;
  const { voucher, rank, freeship } = useSavingNames(prices);
  const balanceVnd = Math.max(0, totalVnd - Math.max(prepaidVnd, upfrontDueVnd));
  const isVisit = fulfillmentMethod === 'DIRECT_MEETING';
  return (
    <section className="thanks-card">
      <h2>{t('paymentTitle')}</h2>
      <dl className="thanks-money">
        <Row label={t('subtotal')} value={money(prices.subtotalVnd)} />
        <Saving saving={voucher} />
        <Saving saving={rank} />
        <Row label={t('shipping')} value={shippingFeeVnd > 0 ? money(shippingFeeVnd) : t('free')} />
        <Saving saving={freeship} />
        <Row className="is-total" label={t('total')} value={money(totalVnd)} />
        {prepaidVnd < upfrontDueVnd && (
          <Row className="is-upfront" label={tBenefits('upfront')} value={money(upfrontDueVnd)} />
        )}
        <Row className="is-paid" label={t('paid')} value={money(prepaidVnd)} />
        <Row
          className="is-balance"
          label={t(isVisit ? 'balanceAtShop' : 'balanceOnDelivery')}
          value={balanceVnd > 0 ? money(balanceVnd) : t('nothing')}
        />
      </dl>
      {prices.earnedPoints > 0 && (
        <p className="thanks-points">{tBenefits('points', { points: prices.earnedPoints })}</p>
      )}
    </section>
  );
};
