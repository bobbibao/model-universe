import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { IncludedGifts } from '@/components/product/included-gifts';
import { ProductImage } from '@/components/product/product-image';
import { ShowroomCard } from '@/features/checkout/components/showroom-card';
import { useShowroom } from '@/features/checkout/hooks/use-delivery-facts';
import { useSession } from '@/features/session/components/session-provider';
import { Link } from '@/i18n/navigation';
import { useShopFormat } from '@/hooks/use-shop-format';
import { OrderLinePrice } from './order-line-price';
import { OrderProgress } from './order-progress';
import { ThanksBanner } from './thanks-banner';
import { ThanksMoney } from './thanks-money';
import { TransferInstructions } from './transfer-instructions';
import { UnboxingNotice } from './unboxing-notice';
import { type IOrderView, placeOf } from '../utils/order';
import { type ShownPrices, shownPricesOf } from '../utils/order-prices';
import { useOrderPayment } from '../hooks/use-order-payment';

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

const Items = ({ order: { items, gifts }, prices }: IPlacedOrderProps & { readonly prices: ShownPrices }) => {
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
      <IncludedGifts gifts={gifts} size="compact" className="thanks-gifts" />
    </section>
  );
};

export interface IPlacedOrderPanelProps extends IPlacedOrderProps {
  /** What the payment page said when it sent the customer back. */
  readonly outcome: string | undefined;
  readonly onPaid: () => Promise<void>;
}

const OUTCOMES: Readonly<Record<string, 'cancelled' | 'pending'>> = { cancel: 'cancelled', return: 'pending' };

/** A placed order: what happens next, how to pay what is due, where it goes and what it costs. */
export const PlacedOrderPanel = ({ order, outcome, onPaid }: IPlacedOrderPanelProps) => {
  const t = useTranslations('checkout');
  const tCheckoutPayment = useTranslations('checkoutPayment');
  const tCommon = useTranslations('common');
  const tPayment = useTranslations('fulfillment.payment');
  const { account } = useSession();
  const { payment, problem, hasFailed, isChecking, checkProblem, isOpening, reload, check, openLink } =
    useOrderPayment(order);
  const prices = shownPricesOf(order);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [hasRefreshFailed, setHasRefreshFailed] = useState(false);
  const hasChecked = useRef(false);
  const refreshing = useRef(false);
  const isMounted = useRef(true);

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  const refreshOrder = useCallback(async (): Promise<void> => {
    if (refreshing.current) return;
    refreshing.current = true;
    setIsRefreshing(true);
    setHasRefreshFailed(false);
    try {
      await onPaid();
    } catch {
      // The owner reports the refresh error; if the order stayed stale, the customer can retry here.
    } finally {
      refreshing.current = false;
      if (isMounted.current) {
        setIsRefreshing(false);
        setHasRefreshFailed(true);
      }
    }
  }, [onPaid]);

  const recheck = useCallback(async (): Promise<void> => {
    if (await check()) await refreshOrder();
  }, [check, refreshOrder]);

  useEffect(() => {
    hasChecked.current = false;
    setHasRefreshFailed(false);
  }, [order.id]);

  useEffect(() => {
    // Back from the payment page, the bank confirmation may not have arrived yet, or arrived after reading the order.
    if (!payment || hasChecked.current) return;
    hasChecked.current = true;
    if (payment.paid) {
      void refreshOrder();
      return;
    }
    void recheck();
  }, [payment, recheck, refreshOrder]);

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
      {hasFailed && !payment && (
        <div className="thanks-status" role="alert">
          <p>{problem ?? tCommon('error')}</p>
          <button
            type="button"
            className="mu-button"
            onClick={() => {
              void reload();
            }}
          >
            {tCommon('retry')}
          </button>
        </div>
      )}
      {payment?.paid && (
        <div className="thanks-status" role={hasRefreshFailed ? 'alert' : 'status'}>
          <p>{tCheckoutPayment(hasRefreshFailed ? 'orderPaidRefreshFailed' : 'orderPaid')}</p>
          {hasRefreshFailed && (
            <button
              type="button"
              className="mu-button"
              disabled={isRefreshing}
              onClick={() => {
                void refreshOrder();
              }}
            >
              {tCommon('retry')}
            </button>
          )}
        </div>
      )}
      {payment && !payment.paid && checkProblem !== undefined && (
        <div className="thanks-status" role="alert">
          <p className="text-danger">{checkProblem}</p>
          <button
            type="button"
            className="mu-button"
            disabled={isChecking}
            onClick={() => {
              void recheck();
            }}
          >
            {tCommon('retry')}
          </button>
          {payment.onlinePayment && (
            <button
              type="button"
              className="mu-button-secondary"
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
      {payment && !payment.paid && checkProblem === undefined && (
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
      {order.fulfillmentMethod !== 'DIRECT_MEETING' && order.status !== 'CANCELLED' && <UnboxingNotice order={order} />}
      <div className="thanks-grid">
        <div className="thanks-main">
          <section className="thanks-card">
            <OrderProgress order={order} shipments={order.shipments} />
          </section>
          <Destination order={order} />
          <Items order={order} prices={prices} />
          {payment && !payment.paid && !payment.onlinePayment && (
            <TransferInstructions order={order} payment={payment} />
          )}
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
