import { Badge, Button, cn, formatDateTime, Icon } from '@mu/ui';
import { Link, useOutletContext } from 'react-router';
import { orderPath } from '../../orders/utils/order';
import type { IAdminSession } from '../../session/utils/session';
import { type ShopAlert, TOPICS } from '../utils/alert';
import { agoText, alertActionOf, alertLookOf } from '../utils/open-alerts';
import { MessageStates } from './message-states';

interface IAlertCardProps {
  readonly alert: ShopAlert;
  /** The message that is being sent again. */
  readonly busyDeliveryId: number | undefined;
  readonly isSettling: boolean;
  /** Something on the page is being written. */
  readonly isBusy: boolean;
  readonly onRetry: (deliveryId: number) => void;
  readonly onSettle: () => void;
}

/** One alert: what happened, the button to the page where it is handled, and whether it is over. */
export const AlertCard = ({ alert, busyDeliveryId, isSettling, isBusy, onRetry, onSettle }: IAlertCardProps) => {
  const session = useOutletContext<IAdminSession>();
  const { title, content, createdAt, kind, topic, orderId, status, resolvedByUserId, deliveries } = alert;
  const { iconName, className } = alertLookOf(kind);
  const action = alertActionOf(alert, session);
  const isOpen = status === 'open';
  return (
    <li className="flex gap-3 rounded-mist bg-mist-card p-4 text-mist-ink sm:gap-4 sm:p-5">
      <span className={cn('flex size-11 shrink-0 items-center justify-center rounded-full', className)}>
        <Icon name={iconName} size={20} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5">
          <h2 className="min-w-0 text-base leading-snug font-semibold break-words">{title}</h2>
          <Badge tone={isOpen ? 'warning' : 'success'}>
            {isOpen ? 'Cần xử lý' : resolvedByUserId === null ? 'Tự đóng khi việc xong' : 'Đã xử lý'}
          </Badge>
        </div>
        <p className="mt-1 text-xs text-mist-muted tabular-nums">
          {TOPICS.find(({ value }) => value === topic)?.label}
          {' · '}
          <time dateTime={createdAt} title={formatDateTime(createdAt)}>
            {agoText(createdAt)}
          </time>
        </p>
        <p className="mt-2 text-sm break-words whitespace-pre-line">{content}</p>
        <div className="mt-3 flex flex-wrap items-center gap-2.5">
          {action ? (
            <Button size="sm" variant={isOpen ? 'primary' : 'secondary'} asChild>
              <Link to={action.path}>{action.label}</Link>
            </Button>
          ) : null}
          {orderId !== null && action?.path !== orderPath(orderId) ? (
            <Button variant="secondary" size="sm" asChild>
              <Link to={orderPath(orderId)}>Mở đơn #{orderId}</Link>
            </Button>
          ) : null}
          {isOpen ? (
            <Button variant="secondary" size="sm" isLoading={isSettling} disabled={isBusy} onClick={onSettle}>
              Đánh dấu đã xử lý
            </Button>
          ) : null}
        </div>
        {deliveries.length > 0 ? (
          <div className="mt-4 border-t border-mist-line pt-3">
            <MessageStates messages={deliveries} busyId={busyDeliveryId} isDisabled={isBusy} onRetry={onRetry} />
          </div>
        ) : null}
      </div>
    </li>
  );
};
