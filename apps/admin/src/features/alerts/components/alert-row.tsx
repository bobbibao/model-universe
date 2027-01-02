import { Badge, Button } from '@mu/ui';
import { useState } from 'react';
import { Link, useOutletContext } from 'react-router';
import { orderPath } from '../../orders/utils/order';
import type { IAdminSession } from '../../session/utils/session';
import { type ShopAlert, TOPICS } from '../utils/alert';
import { alertActionOf, alertLookOf } from '../utils/open-alerts';
import { MessageStates } from './message-states';
import { NoticeRow } from './notice-list';

interface IAlertRowProps {
  readonly alert: ShopAlert;
  /** The list holds open and settled ones together. */
  readonly hasState: boolean;
  /** The message that is being sent again. */
  readonly busyDeliveryId: number | undefined;
  readonly isSettling: boolean;
  /** Something on the page is being written. */
  readonly isBusy: boolean;
  readonly onRetry: (deliveryId: number) => void;
  readonly onSettle: () => void;
}

/** One alert: what happened, the button to the page where it is handled, and whether it is over. */
export const AlertRow = ({
  alert,
  hasState,
  busyDeliveryId,
  isSettling,
  isBusy,
  onRetry,
  onSettle,
}: IAlertRowProps) => {
  const session = useOutletContext<IAdminSession>();
  // The list marks it as seen at once; the dot stays as long as somebody looks at it.
  const [isNew] = useState(!alert.isSeen);
  const { title, content, createdAt, kind, topic, orderId, status, resolvedByUserId, deliveries } = alert;
  const { iconName, className } = alertLookOf(kind);
  const action = alertActionOf(alert, session);
  const isOpen = status === 'open';
  return (
    <NoticeRow
      iconName={iconName}
      iconClassName={className}
      title={title}
      isNew={isOpen && isNew}
      badge={
        isOpen ? (
          hasState && <Badge tone="warning">Cần xử lý</Badge>
        ) : (
          <Badge tone="success">{resolvedByUserId === null ? 'Tự đóng khi việc xong' : 'Đã xử lý'}</Badge>
        )
      }
      topic={TOPICS.find(({ value }) => value === topic)?.label}
      createdAt={createdAt}
      content={content}
      actions={
        action || isOpen ? (
          <>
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
          </>
        ) : undefined
      }
    >
      <MessageStates
        isCompact
        messages={deliveries}
        noticeAt={createdAt}
        busyId={busyDeliveryId}
        isDisabled={isBusy}
        onRetry={onRetry}
      />
    </NoticeRow>
  );
};
