'use client';

import { useTranslations } from 'next-intl';
import { useEffect } from 'react';
import { ProductImage } from '@/components/product-image';
import { ShowroomCard } from '@/features/checkout/components/showroom-card';
import { useShowroom } from '@/features/checkout/use-delivery-facts';
import { useSession } from '@/features/session/islands/session-provider.island';
import { Link } from '@/i18n/navigation';
import { useShopFormat } from '@/lib/use-shop-format';
import { OrderLinePrice } from '../components/order-line-price';
import { OrderProgress } from '../components/order-progress';
import { ThanksBanner } from '../components/thanks-banner';
import { ThanksMoney } from '../components/thanks-money';
import { TransferInstructions } from '../components/transfer-instructions';
import { type IOrderView, placeOf } from '../order';
import { type ShownPrices, shownPricesOf } from '../order-prices';
import { useOrderPayment } from '../use-order-payment';

interface IPlacedOrderProps {
  readonly order: IOrderView;
}

const Destination = ({ order }: IPlacedOrderProps) => {
  const t = useTranslations('checkout.thanks');
  const isVisit = order.fulfillmentMethod === 'DIRECT_MEETING';
  const showroom = useShowroom(isVisit);
  return (
    <section className="thanks-card">
      <h2>{t(isVisit ? 'collectTitle' : 'deliveryTitle')}</h2>
      {showroom ? (
        <ShowroomCard showroom={showroom} />
      ) : (
        <div className="thanks-address">
          <strong>
            {order.recipientName} · {order.phone}
          </strong>
          <span>{placeOf(order)}</span>
          {order.delivery && (
            <small>
              {order.delivery.carrierName}
              {order.delivery.parcelCount > 1 ? ` · ${t('parcels', { count: order.delivery.parcelCount })}` : ''}
            </small>
          )}
        </div>
      )}
    </section>
  );
};

const Items = ({ order: { items }, prices }: IPlacedOrderProps & { readonly prices: ShownPrices }) => {
  const t = useTranslations('checkout.thanks');
  const { money } = useShopFormat();
  return (
    <section className="thanks-card">
      <h2>{t('itemsTitle', { count: items.reduce((sum, { quantity }) => sum + quantity, 0) })}</h2>
      <ul className="thanks-items">
        {items.map(({ id, imageUrl, productName, quantity }, index) => {
          const line = prices.lines[index];
          return (
            <li key={id}>
              <span className="thanks-thumb">
                <ProductImage src={imageUrl} alt={productName} sizes="56px" className="object-contain" />
              </span>
              <span className="thanks-item-name">
                <strong>{productName}</strong>
                <small>
                  {quantity} × {money(line?.unitVnd ?? 0)}
                </small>
              </span>
              {line && <OrderLinePrice line={line} />}
            </li>
          );
        })}
      </ul>
    </section>
  );
};

export interface IPlacedOrderIslandProps extends IPlacedOrderProps {
  /** What the payment page said when it sent the customer back. */
  readonly outcome: string | undefined;
  readonly onPaid: () => Promise<void>;
}

const OUTCOMES: Readonly<Record<string, 'cancelled' | 'pending'>> = { cancel: 'cancelled', return: 'pending' };

/** A placed order: what happens next, how to pay what is due, where it goes and what it costs. */
export const PlacedOrderIsland = ({ order, outcome, onPaid }: IPlacedOrderIslandProps) => {
  const t = useTranslations('checkout');
  const tPayment = useTranslations('fulfillment.payment');
  const { account } = useSession();
  const { payment, isOpening, check, openLink } = useOrderPayment(order);
  const prices = shownPricesOf(order);
  const isDue = payment !== undefined;

  useEffect(() => {
    // Back from the payment page, the message of the bank may not have arrived yet.
    if (isDue)
      check()
        .then((isPaid) => (isPaid ? onPaid() : undefined))
        .catch(() => undefined);
    // Once.
  }, [isDue]);

  const payNow = async (): Promise<void> => {
    const link = await openLink();
    if (link) globalThis.location.assign(link.checkoutUrl);
  };

  return (
    <>
      <ThanksBanner
        order={order}
        firstName={account?.firstName ?? order.recipientName.split(' ').findLast(Boolean) ?? ''}
      />
      {payment && !payment.paid && (
        <div className="thanks-status" role="status">
          <p>{tPayment(OUTCOMES[outcome ?? ''] ?? 'due')}</p>
          {payment.onlinePayment && (
            <button
              type="button"
              className="mu-button"
              disabled={isOpening}
              onClick={() => {
                void payNow();
              }}
            >
              {tPayment('payNow')}
            </button>
          )}
        </div>
      )}
      <div className="thanks-grid">
        <div className="thanks-main">
          <section className="thanks-card">
            <OrderProgress order={order} shipments={order.shipments} />
          </section>
          <Destination order={order} />
          <Items order={order} prices={prices} />
          {payment && !payment.onlinePayment && <TransferInstructions order={order} payment={payment} />}
        </div>
        <aside className="thanks-side">
          <ThanksMoney order={order} prices={prices} />
          <div className="thanks-actions">
            <Link href="/order-history" className="mu-button">
              {t('history')}
            </Link>
            <Link href="/cua-hang" className="mu-button-secondary">
              {t('continue')}
            </Link>
          </div>
          <p className="thanks-help">
            {t(order.fulfillmentMethod === 'DIRECT_MEETING' ? 'thanks.helpInPerson' : 'thanks.help')}
          </p>
        </aside>
      </div>
    </>
  );
};
