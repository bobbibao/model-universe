import { useTranslations } from 'next-intl';
import { useShopFormat } from '@/hooks/use-shop-format';
import type { Order } from '../utils/order';
import type { ShownPrices } from '../utils/order-prices';
import { useSavingNames } from '../hooks/use-saving-names';

interface IRowProps {
  readonly label: string;
  readonly value: string;
  readonly isStrong?: boolean;
}

const Row = ({ label, value, isStrong = false }: IRowProps) => (
  <div className={`flex justify-between gap-4 py-2 ${isStrong ? 'border-t border-stroke text-lg font-bold' : ''}`}>
    <span className="mu-note !mt-0">{label}</span>
    <span className={isStrong ? 'text-brand-hover' : ''}>{value}</span>
  </div>
);

interface IOrderProps {
  readonly order: Order;
}

/** What the customer paid of the order and what is left. */
const PaidAmounts = ({ order }: IOrderProps) => {
  const t = useTranslations('checkout');
  const { money } = useShopFormat();
  const { totalVnd, prepaidVnd, upfrontDueVnd, paymentPlan, paymentStatus, directSale } = order;
  const restVnd = paymentStatus === 'PAID' ? 0 : Math.max(0, totalVnd - prepaidVnd);
  const received = t(prepaidVnd >= upfrontDueVnd ? 'payment.received' : 'payment.awaiting');
  return (
    <>
      {paymentPlan !== null && !directSale && (
        <Row
          label={t(paymentPlan === 'full' ? 'payment.fullDue' : 'payment.depositDue')}
          value={`${money(upfrontDueVnd)} · ${received}`}
        />
      )}
      {prepaidVnd > 0 && (
        <>
          <Row label={t('prepaid')} value={money(prepaidVnd)} />
          <Row label={t('codBalance')} value={money(restVnd)} />
        </>
      )}
    </>
  );
};

const refundTextOf = ({ transfers, refunds, isRefundedToSource }: Order) => {
  if (transfers.some(({ kind }) => kind === 'refund')) return 'refunded';
  // Without the account that paid, nothing moves until the customer names one.
  const isOnItsWay = isRefundedToSource || refunds.some(({ status }) => status !== 'rejected');
  return isOnItsWay ? 'refundPending' : 'refundNeedsAccount';
};

export interface IOrderAmountsProps extends IOrderProps {
  readonly prices: ShownPrices;
}

/** How the total comes about, and the money that went to and fro. */
export const OrderAmounts = ({ order, prices }: IOrderAmountsProps) => {
  const t = useTranslations('checkout');
  const { money } = useShopFormat();
  const { voucher, rank, freeship } = useSavingNames(prices);
  const { totalVnd, prepaidVnd, shippingFeeVnd, status } = order;
  const refundVnd = prepaidVnd - order.cancellationFeeVnd;
  const isCancelled = status === 'CANCELLED';
  return (
    <div>
      <Row label={t('subtotal')} value={money(prices.subtotalVnd)} />
      {voucher && <Row label={voucher.label} value={`-${money(voucher.amountVnd)}`} />}
      {rank && <Row label={rank.label} value={`-${money(rank.amountVnd)}`} />}
      <Row label={t('shippingFee')} value={shippingFeeVnd > 0 ? money(shippingFeeVnd) : t('free')} />
      {freeship && <Row label={freeship.label} value={`-${money(freeship.amountVnd)}`} />}
      {!voucher && !rank && !freeship && <Row label={t('discount')} value={t('noDiscount')} />}
      <Row label={t('total')} value={money(totalVnd)} isStrong />
      {prices.earnedPoints > 0 && !isCancelled && (
        <p className="mu-note">{t('orderBenefits.points', { points: prices.earnedPoints })}</p>
      )}
      {!isCancelled && <PaidAmounts order={order} />}
      {isCancelled && order.cancellationFeeVnd > 0 && (
        <Row label={t('cancellationFee')} value={money(order.cancellationFeeVnd)} />
      )}
      {isCancelled && prepaidVnd > 0 && (
        <Row
          label={t('refundLabel')}
          value={refundVnd > 0 ? `${money(refundVnd)} · ${t(refundTextOf(order))}` : money(0)}
        />
      )}
    </div>
  );
};
