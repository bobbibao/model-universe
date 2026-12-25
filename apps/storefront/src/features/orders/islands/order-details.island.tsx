'use client';

import { useTranslations } from 'next-intl';
import { useShopFormat } from '@/lib/use-shop-format';
import { useShownTime } from '@/lib/use-shown-time';
import { OrderAmounts } from '../components/order-amounts';
import { OrderContact } from '../components/order-contact';
import { type IOrderView, type Prepayment, prepaymentsOf } from '../order';
import type { ShownPrices } from '../order-prices';
import { OrderPaymentIsland } from './order-payment.island';
import { OrderVisitIsland } from './order-visit.island';
import { ShipmentTrackingIsland } from './shipment-tracking.island';

interface IOrderProps {
  readonly order: IOrderView;
  readonly onChanged: () => Promise<void>;
}

/** The timeline of a delivery names the payments itself; a visit lists them here. */
const Prepayments = ({ prepayments }: { readonly prepayments: readonly Prepayment[] }) => {
  const t = useTranslations('fulfillment.order');
  const { money } = useShopFormat();
  const { dateTime } = useShownTime();
  return (
    <div className="text-sm">
      <h4 className="font-semibold">{t('paymentHistory')}</h4>
      <ul className="mu-note">
        {prepayments.map(({ id, kind, amountVnd, createdAt }) => (
          <li key={id}>
            {t(`prepaymentKind.${kind}`)} · {money(amountVnd)} · {dateTime(createdAt)}
          </li>
        ))}
      </ul>
    </div>
  );
};

/** How the order reaches its customer. */
const Fulfillment = ({ order, onChanged }: IOrderProps) => {
  const t = useTranslations('fulfillment');
  const { fulfillmentMethod: method, shipments, status } = order;
  const prepayments = prepaymentsOf(order);
  if (method === null) return null;
  return (
    <section className="space-y-4 rounded-md border border-stroke p-4 dark:border-store-card">
      <h3 className="font-semibold">
        {t('order.methodLabel')}: {t(`method.${method}`)}
      </h3>
      {method === 'DIRECT_MEETING' && (
        <>
          <OrderVisitIsland order={order} onChanged={onChanged} />
          {prepayments.length > 0 && <Prepayments prepayments={prepayments} />}
        </>
      )}
      {method === 'COURIER_COD' && (status !== 'CANCELLED' || shipments.length > 0) && (
        <ShipmentTrackingIsland order={order} onChanged={onChanged} />
      )}
    </section>
  );
};

export interface IOrderDetailsIslandProps extends IOrderProps {
  readonly prices: ShownPrices;
}

/** Everything about one order that its card leaves out. */
export const OrderDetailsIsland = ({ order, prices, onChanged }: IOrderDetailsIslandProps) => (
  <div className="space-y-6">
    <OrderPaymentIsland order={order} onPaid={onChanged} />
    <Fulfillment order={order} onChanged={onChanged} />
    <div className="grid gap-6 md:grid-cols-2">
      <OrderContact order={order} />
      <OrderAmounts order={order} prices={prices} />
    </div>
  </div>
);
