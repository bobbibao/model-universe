import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { DeliveryEta } from '@/components/product/delivery-eta';
import { IncludedGifts } from '@/components/product/included-gifts';
import { LineIcon } from '@/components/icons/line-icon';
import { OrderReturnsPanel } from '@/features/returns/components/order-returns-panel';
import { useShopFormat } from '@/hooks/use-shop-format';
import { useShownTime } from '@/hooks/use-shown-time';
import { OrderCardItems, type ReviewChance } from './order-card-items';
import { OrderNotices } from './order-notices';
import { OrderProgress } from './order-progress';
import {
  arrivalOf,
  canCancel,
  canComplain,
  type IOrderView,
  isUnboxingSoon,
  liveShipmentsOf,
  meetingOf,
  needsCancelRequest,
  orderCode,
  type OrderState,
  returnStateOf,
  stateOf,
} from '../utils/order';
import { type ShownPrices, shownPricesOf } from '../utils/order-prices';
import { OrderDetails } from './order-details';
import { OrderRefunds } from './order-refunds';
import { UnboxingNotice } from './unboxing-notice';

interface IOrderProps {
  readonly order: IOrderView;
  readonly state: OrderState;
}

const CardHeader = ({ order, state, heading: Heading }: IOrderProps & { readonly heading: 'h2' | 'h3' }) => {
  const t = useTranslations('purchases');
  const { dateTime } = useShownTime();
  const returnState = returnStateOf(order);
  return (
    <header className="order-card-header">
      <Heading id={`order-${String(order.id)}`} className="m-0 text-base font-normal">
        <strong>{t('orderCode', { code: orderCode(order.id) })}</strong>
        <small>{dateTime(order.createdAt)}</small>
      </Heading>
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
  readonly isBuyingAgain?: boolean;
  readonly onToggle: (isOpen: boolean) => void;
  readonly onBuyAgain: () => void;
  readonly onComplain: () => void;
  readonly onCancel: () => void;
}

const CardActions = ({
  order,
  state,
  isOpen,
  isBuyingAgain = false,
  onToggle,
  onBuyAgain,
  onComplain,
  onCancel,
}: IActionsProps) => {
  const t = useTranslations('purchases.actions');
  const tCommon = useTranslations('common');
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
        <button type="button" className="mu-button" disabled={isBuyingAgain} onClick={onBuyAgain}>
          {isBuyingAgain ? tCommon('processing') : t('buyAgain')}
        </button>
      )}
      {/* The open order asks the server, whose clock decides, and has the same button. */}
      {!isOpen && canComplain(order) && (
        <button type="button" className="mu-button mu-button-secondary" onClick={onComplain}>
          {t('complain')}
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
  readonly isComplaining: boolean;
  readonly onComplain: (isComplaining: boolean) => void;
  readonly onChanged: () => Promise<void>;
}

const CardDetail = ({ order, prices, isComplaining, onComplain, onChanged }: IDetailProps) => (
  <div className="order-card-detail">
    <OrderProgress order={order} shipments={order.shipments} />
    <OrderNotices order={order} />
    <OrderDetails order={order} prices={prices} onChanged={onChanged} />
    {order.status === 'CANCELLED' && order.prepaidVnd > 0 && <OrderRefunds order={order} onChanged={onChanged} />}
    {order.status === 'DELIVERED' && (
      <OrderReturnsPanel order={order} isAsking={isComplaining} onAsk={onComplain} onChanged={onChanged} />
    )}
  </div>
);

export interface IOrderCardProps extends Omit<IActionsProps, 'state' | 'onComplain'> {
  /** The last day to review what arrived. */
  readonly reviewBy: string | null;
  readonly heading?: 'h2' | 'h3';
  readonly chanceOf: (productId: number) => ReviewChance;
  readonly onReview: (productId: number) => void;
  readonly onChanged: () => Promise<void>;
}

/** One order: its goods, its total, what happens next and what the customer can do now. */
export const OrderCard = ({ reviewBy, heading = 'h2', chanceOf, onReview, onChanged, ...actions }: IOrderCardProps) => {
  const t = useTranslations('reviewRewards');
  const { order, isOpen } = actions;
  const [isComplaining, setIsComplaining] = useState(false);
  const complain = (): void => {
    setIsComplaining(true);
    if (!isOpen) actions.onToggle(true);
  };
  const state = stateOf(order);
  const next = useNextText({ order, state });
  const arrival = state === 'toPay' ? null : arrivalOf(order, order.shipments);
  const prices = shownPricesOf(order);
  return (
    <article className={`order-card is-${state}`} aria-labelledby={`order-${String(order.id)}`}>
      <CardHeader order={order} state={state} heading={heading} />
      {next !== null && (
        <p className="order-card-next">
          <LineIcon name="truck" size={16} />
          {next}
        </p>
      )}
      {isUnboxingSoon(order) && (
        <UnboxingNotice order={order} heading={heading === 'h3' ? 'h4' : 'h3'} onReport={complain} />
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
      <IncludedGifts
        gifts={order.gifts}
        size="compact"
        heading={heading === 'h3' ? 'h4' : 'h3'}
        className="order-card-gifts"
      />
      <CardTotal order={order} />
      <CardActions {...actions} state={state} onComplain={complain} />
      {isOpen && (
        <CardDetail
          order={order}
          prices={prices}
          isComplaining={isComplaining}
          onComplain={setIsComplaining}
          onChanged={onChanged}
        />
      )}
    </article>
  );
};
