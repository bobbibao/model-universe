'use client';

import { useTranslations } from 'next-intl';
import { DeliveryEta } from '@/components/delivery-eta';
import { LineIcon } from '@/components/line-icon';
import { OrderReturnsIsland } from '@/features/returns/islands/order-returns.island';
import { useShopFormat } from '@/lib/use-shop-format';
import { useShownTime } from '@/lib/use-shown-time';
import { OrderCardItems, type ReviewChance } from '../components/order-card-items';
import { OrderNotices } from '../components/order-notices';
import { OrderProgress } from '../components/order-progress';
import {
  arrivalOf,
  canCancel,
  type IOrderView,
  liveShipmentsOf,
  meetingOf,
  needsCancelRequest,
  orderCode,
  type OrderState,
  returnStateOf,
  stateOf,
} from '../order';
import { type ShownPrices, shownPricesOf } from '../order-prices';
import { OrderDetailsIsland } from './order-details.island';
import { OrderRefundsIsland } from './order-refunds.island';

interface IOrderProps {
  readonly order: IOrderView;
  readonly state: OrderState;
}

const CardHeader = ({ order, state }: IOrderProps) => {
  const t = useTranslations('purchases');
  const { dateTime } = useShownTime();
  const returnState = returnStateOf(order);
  return (
    <header className="order-card-header">
      <span id={`order-${String(order.id)}`}>
        <strong>{t('orderCode', { code: orderCode(order.id) })}</strong>
        <small>{dateTime(order.createdAt)}</small>
      </span>
      <span className={`order-state is-${returnState === null ? state : 'return'}`}>
        {returnState === null ? t(`state.${state}`) : t(`returnState.${returnState}`)}
      </span>
    </header>
  );
};

/** What happens next, in one line. */
const useNextText = ({ order, state }: IOrderProps): string | null => {
  const t = useTranslations('purchases');
  const { dateTime } = useShownTime();
  if (state === 'toPay')
    return order.paymentDueAt === null ? t('toPayNote') : t('payBy', { time: dateTime(order.paymentDueAt) });
  const shipment = liveShipmentsOf(order.shipments).at(-1);
  if (shipment) return `${shipment.carrierName ?? ''} · ${t(`shipment.${shipment.status}`)}`;
  const visit = meetingOf(order)?.status;
  return visit === undefined || visit === 'CANCELLED' || state === 'cancelled' ? null : t(`meeting.${visit}`);
};

const CardTotal = ({ order }: Pick<IOrderProps, 'order'>) => {
  const t = useTranslations('purchases');
  const { money } = useShopFormat();
  const { status, paymentStatus, prepaidVnd, totalVnd } = order;
  const isSplit = paymentStatus !== 'PAID' && prepaidVnd > 0;
  return (
    <div className="order-card-total">
      {status !== 'CANCELLED' && paymentStatus === 'PAID' && <small>{t('paidInFull')}</small>}
      {status !== 'CANCELLED' && isSplit && (
        <small>{t('paidSplit', { paid: money(prepaidVnd), rest: money(Math.max(0, totalVnd - prepaidVnd)) })}</small>
      )}
      <span>
        {t('total')} <strong>{money(totalVnd)}</strong>
      </span>
    </div>
  );
};

interface IActionsProps extends IOrderProps {
  readonly isOpen: boolean;
  readonly onToggle: (isOpen: boolean) => void;
  readonly onBuyAgain: () => void;
  readonly onCancel: () => void;
}

const CardActions = ({ order, state, isOpen, onToggle, onBuyAgain, onCancel }: IActionsProps) => {
  const t = useTranslations('purchases.actions');
  const tCancellation = useTranslations('cancellation');
  const isTracked = state === 'awaitingPickup' || state === 'shipping';
  return (
    <footer className="order-card-actions">
      {state === 'toPay' && (
        <button
          type="button"
          className="mu-button"
          onClick={() => {
            onToggle(true);
          }}
        >
          {t('pay')}
        </button>
      )}
      {(state === 'delivered' || state === 'cancelled') && (
        <button type="button" className="mu-button" onClick={onBuyAgain}>
          {t('buyAgain')}
        </button>
      )}
      {canCancel(order) && (
        <button type="button" className="order-card-cancel" onClick={onCancel}>
          {tCancellation(needsCancelRequest(order) ? 'requestButton' : 'button')}
        </button>
      )}
      <button
        type="button"
        className="order-card-toggle"
        aria-expanded={isOpen}
        onClick={() => {
          onToggle(!isOpen);
        }}
      >
        {t(isOpen ? 'hideDetail' : isTracked ? 'track' : 'detail')}
      </button>
    </footer>
  );
};

interface IDetailProps extends Pick<IOrderProps, 'order'> {
  readonly prices: ShownPrices;
  readonly onChanged: () => Promise<void>;
}

const CardDetail = ({ order, prices, onChanged }: IDetailProps) => (
  <div className="order-card-detail">
    <OrderProgress order={order} shipments={order.shipments} />
    <OrderNotices order={order} />
    <OrderDetailsIsland order={order} prices={prices} onChanged={onChanged} />
    {order.status === 'CANCELLED' && order.prepaidVnd > 0 && <OrderRefundsIsland order={order} onChanged={onChanged} />}
    {order.status === 'DELIVERED' && <OrderReturnsIsland order={order} onChanged={onChanged} />}
  </div>
);

export interface IOrderCardIslandProps extends Omit<IActionsProps, 'state'> {
  /** The last day to review what arrived. */
  readonly reviewBy: string | null;
  readonly chanceOf: (productId: number) => ReviewChance;
  readonly onReview: (productId: number) => void;
  readonly onChanged: () => Promise<void>;
}

/** One order: its goods, its total, what happens next and what the customer can do now. */
export const OrderCardIsland = ({ reviewBy, chanceOf, onReview, onChanged, ...actions }: IOrderCardIslandProps) => {
  const t = useTranslations('reviewRewards');
  const { order, isOpen } = actions;
  const state = stateOf(order);
  const next = useNextText({ order, state });
  const arrival = state === 'toPay' ? null : arrivalOf(order, order.shipments);
  const prices = shownPricesOf(order);
  return (
    <article className={`order-card is-${state}`} aria-labelledby={`order-${String(order.id)}`}>
      <CardHeader order={order} state={state} />
      {next !== null && (
        <p className="order-card-next">
          <LineIcon name="truck" size={16} />
          {next}
        </p>
      )}
      {arrival && <DeliveryEta {...arrival} className="order-card-eta" />}
      {state === 'delivered' && reviewBy !== null && (
        <p className="order-card-review-by">{t('reviewBy', { date: reviewBy })}</p>
      )}
      <OrderCardItems
        items={order.items}
        prices={prices}
        chanceOf={state === 'delivered' ? chanceOf : undefined}
        onReview={onReview}
      />
      <CardTotal order={order} />
      <CardActions {...actions} state={state} />
      {isOpen && <CardDetail order={order} prices={prices} onChanged={onChanged} />}
    </article>
  );
};
